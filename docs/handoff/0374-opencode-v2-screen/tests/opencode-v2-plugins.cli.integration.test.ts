// 0374 AT-03 — 사용자의 1.x 플러그인이 2.x에서 돌지 않음을 플러그인 화면에 보인다. 실제 CLI와 앱의 처리기 · 화면으로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { join } from 'node:path'
import { load } from 'cheerio'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerExtensionCatalogHandlers } from '../../src/agent/app/handlers/extension-catalog'
import type { MutableExtensionControl } from '../../src/agent/app/extension-control'
import { invokeChannel } from '../../src/node/infra/ipc/test-transport.testfixture'
import { NativeResourceDetail } from '../../src/renderer/src/features/skills/components/customize/NativeResourceDetail'
import { CHANNELS } from '../../src/shared/ipc'
import type { NativeResource, NativeResources } from '../../src/shared/native-resources'
import {
  catalogWorlds,
  until,
  versions,
  type CatalogWorld
} from './opencode-v2-catalog.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.mock('../../src/agent/app/harnesses/registry', async () => {
  const { implementation } = await import('../../src/agent/adapters/opencode/v2')
  return { harnessModule: () => implementation }
})
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))
afterEach(() => vi.unstubAllEnvs())

const OLD = 'export const Old = async () => ({})'
const plugin = (id: string): string => `export default { id: '${id}', setup() { return {} } }`
const NEEDS_MIGRATION = '이전 필요 · OpenCode 2.x에서 실행되지 않음'

/** 살아 있는 대화의 목록 */
let live: NativeResource[] | undefined
beforeEach(() => {
  live = undefined
  registerExtensionCatalogHandlers(
    { global: () => ({}) } as unknown as MutableExtensionControl,
    undefined,
    undefined,
    async () => (live ? [{ sessionId: 's', items: live }] : [])
  )
})

/** 플러그인 화면에서 그 플러그인의 상세에 보이는 상태 */
async function shown(): Promise<Record<string, string>> {
  const { items } = (await invokeChannel(CHANNELS.extensionCatalog, {
    backend: 'opencode'
  })) as NativeResources
  const states = items.map((resource) => {
    const props = { entry: { backend: 'opencode' as const, resource } }
    const actions = { onToggle: () => undefined, onOpen: () => undefined }
    const $ = load(
      renderToStaticMarkup(createElement(NativeResourceDetail, { ...props, ...actions }))
    )
    return [resource.name, $('body').text().replace(resource.name, '').trim()]
  })
  return Object.fromEntries(states)
}

async function openWorld(world: () => Promise<CatalogWorld>): Promise<CatalogWorld> {
  const at = await world()
  vi.stubEnv('XDG_CONFIG_HOME', join(at.home, 'config'))
  vi.stubEnv('OPENCODE_CONFIG_DIR', '')
  await at.folder('home/config/opencode', {
    'legacy.js': OLD,
    'plugin/old.js': OLD,
    'plugins/mine.js': plugin('demo.mine'),
    'packed/index.js': plugin('demo.packed'),
    'packed/package.json': { name: 'packed', main: 'index.js' }
  })
  at.global({ plugin: ['./legacy.js'], plugins: ['./packed'] })
  return at
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 플러그인 화면',
  (version) => {
    const world = catalogWorlds(version)

    it('1.x 플러그인은 이전이 필요하다고 보이고, 2.x 플러그인은 켜진 것으로 보인다', async () => {
      const at = await openWorld(world)
      const c = at.open(await at.folder('프로젝트'))
      await c.send('하나')
      await c.idles(1)
      const items = async (): Promise<NativeResource[]> =>
        (await c.live.nativeResources!()).items ?? []
      await until(
        async () => (await items()).some(({ kind }) => kind === 'plugin'),
        '플러그인 목록'
      )
      live = await items()
      expect(await shown()).toEqual({
        'legacy.js': NEEDS_MIGRATION,
        'old.js': NEEDS_MIGRATION,
        'mine.js': '활성화',
        packed: '활성화'
      })
      await c.close()
      live = undefined
      // 대화가 없으면 서버의 답을 모른다. 설정만 보고 아는 것은 그대로 보인다.
      expect(await shown()).toMatchObject({
        'legacy.js': NEEDS_MIGRATION,
        'mine.js': expect.not.stringContaining(NEEDS_MIGRATION)
      })
    })
  }
)

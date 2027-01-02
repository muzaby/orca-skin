// 0374 IT-03 — 설정에서 읽은 플러그인과 서버가 알린 플러그인이 같은 것으로 이어져 화면의 상태가 된다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OpenCodeLists } from '../../src/agent/adapters/opencode/v2/catalog'
import type { OpenCodeClient } from '../../src/agent/adapters/opencode/v2/client'
import { registerExtensionCatalogHandlers } from '../../src/agent/app/handlers/extension-catalog'
import type { MutableExtensionControl } from '../../src/agent/app/extension-control'
import { invokeChannel } from '../../src/node/infra/ipc/test-transport.testfixture'
import { toggleConnection } from '../../src/renderer/src/features/skills/lib/connectionTone'
import { CHANNELS } from '../../src/shared/ipc'
import type { NativeResource, NativeResources } from '../../src/shared/native-resources'

vi.mock('../../src/agent/app/harnesses/registry', async () => {
  const { implementation } = await import('../../src/agent/adapters/opencode/v2')
  return { harnessModule: () => implementation }
})

/** 1.x 형식의 플러그인을 읽은 서버의 답(2.4.6 · 2.6.7 · 2.7.0) */
const OLD = 'Plugin must export a default definition with an id and an effect or setup function.'
let root: string
let live: { sessionId: string; items?: NativeResource[] }[]
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'oo-0374-')))
  vi.stubEnv('OPENCODE_CONFIG_DIR', root)
  live = []
  registerExtensionCatalogHandlers(
    { global: () => ({}) } as unknown as MutableExtensionControl,
    undefined,
    undefined,
    async () => live
  )
  for (const file of [
    'legacy.js',
    'tuple.js',
    'plugin/old.js',
    'plugins/mine.js',
    'packed/index.js'
  ])
    await mkdir(dirname(join(root, file)), { recursive: true }).then(() =>
      writeFile(join(root, file), '')
    )
  const plugin = [
    pathToFileURL(join(root, 'legacy.js')).href,
    ['./tuple.js', {}],
    'npm-plugin@1.0.0'
  ]
  await writeFile(
    join(root, 'opencode.json'),
    JSON.stringify({ plugin, plugins: ['./packed', { package: './broken' }] })
  )
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

/** 서버가 알린 목록. `오류`가 없으면 도는 것이다. */
async function reported(plugins: Record<string, string | undefined>): Promise<NativeResource[]> {
  const data = Object.entries(plugins).map(([name, error]) => ({
    source: name.includes('@')
      ? { type: 'package', target: name }
      : { type: 'local', path: join(root, name) },
    state: error ? { status: 'failed', error } : { status: 'active' }
  }))
  const client = { plugin: { list: async () => ({ data }) } } as unknown as OpenCodeClient
  return new OpenCodeLists(client, '/work').plugins()
}
/** 화면에 보이는 상태 */
async function shown(): Promise<Record<string, string>> {
  const request = { backend: 'opencode' }
  const { items } = (await invokeChannel(CHANNELS.extensionCatalog, request)) as NativeResources
  return Object.fromEntries(items.map((item) => [item.name, toggleConnection(item).status]))
}

it('대화가 없으면 설정에 파일로 적은 것만 이전이 필요하다고 안다', async () => {
  expect(await shown()).toEqual({
    'legacy.js': 'needs-migration',
    'tuple.js': 'needs-migration',
    'npm-plugin@1.0.0': 'disabled',
    packed: 'disabled',
    broken: 'disabled',
    'old.js': 'disabled',
    'mine.js': 'disabled'
  })
})

it('대화가 있으면 서버의 답을 보인다', async () => {
  const items = await reported({
    'npm-plugin@1.0.0': OLD,
    packed: undefined,
    broken: 'Plugin failed to load',
    'plugin/old.js': OLD,
    'plugins/mine.js': undefined
  })
  live = [{ sessionId: 's1', items }]
  const expected = {
    'legacy.js': 'needs-migration',
    'tuple.js': 'needs-migration',
    'npm-plugin@1.0.0': 'needs-migration',
    packed: 'enabled',
    broken: 'disabled',
    'old.js': 'needs-migration',
    'mine.js': 'enabled'
  }
  expect(await shown()).toEqual(expected)
  // 아직 목록을 받지 못한 대화가 있어도, 하나가 안 것은 보인다
  live = [...live, { sessionId: 's2' }]
  expect(await shown()).toMatchObject({ 'old.js': 'needs-migration' })
})

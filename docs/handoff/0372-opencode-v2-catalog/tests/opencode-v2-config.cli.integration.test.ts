// 0372 IT-02 — 앱이 읽은 설정을 실제 서버가 읽은 것과 대조한다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 화면은 대화가 없을 때 앞의 것을, 있을 때 뒤의 것을 보인다. 둘이 다르면 대화를 열 때 목록이 바뀐다.
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  configuredOpenCodeResources,
  openCodePlugin
} from '../../src/agent/adapters/opencode/v2/configured-resources'
import { openCodeMcpDefinitions } from '../../src/agent/adapters/opencode/v2/mcp'
import { OpenCodeServers } from '../../src/agent/adapters/opencode/v2/server'
import { catalogWorlds, versions } from './opencode-v2-catalog.testfixture'
import { CLIS } from './opencode-v2-channel.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

/** 시드로 정해지는 난수. 실패하면 시드로 다시 만든다. */
function random(seed: number): <T>(...values: T[]) => T {
  let state = seed
  return (...values) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return values[Math.floor((state / 2_147_483_648) * values.length)]
  }
}

const NAMES = ['a', 'b', 'c', 'd']
/** 1.x 형식과 2.x 형식과 잘못 적은 항목을 섞은 설정 하나 */
function document(pick: ReturnType<typeof random>, file: string): object {
  const target = (): object =>
    pick<object>(
      { type: 'local', command: ['node', file] },
      { type: 'remote', url: `http://127.0.0.1:1/${encodeURIComponent(file)}` },
      { type: 'local', command: 'text' },
      { type: 'remote' },
      { command: ['node'] },
      {}
    )
  const some = (toggles: object[]): object =>
    Object.fromEntries(
      NAMES.filter(() => pick(true, false)).map((name) => [
        name,
        { ...target(), ...pick(...toggles) }
      ])
    )
  const toggles = [{}, {}, { enabled: false }, { enabled: true }, { disabled: true }]
  return {
    mcp: { ...some(toggles), ...(pick(true, false) ? { servers: some(toggles) } : {}) },
    ...(pick(true, false) ? { plugin: [`one-${file}`, ['shared', { on: true }]] } : {}),
    ...(pick(true, false)
      ? { plugins: [`two-${file}`, '-opencode.tool.none', { package: `three-${file}` }] }
      : {})
  }
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s의 설정 읽기',
  (version) => {
    const world = catalogWorlds(version)

    it.each([1, 2, 3, 4])('앱이 서버와 같은 것을 읽는다(시드 %i)', async (seed) => {
      const pick = random(seed)
      const at = await world()
      const files = ['위', '위/opencode.jsonc', '위/.opencode', '위/작업', '위/작업/.opencode']
      const custom = pick(true, false)
      const own = join(at.root, 'custom.json')
      const env = {
        ...at.request(at.root).env,
        ...(custom ? { OPENCODE_CONFIG: own } : {}),
        ...(seed === 4 ? { OPENCODE_DISABLE_PROJECT_CONFIG: '1' } : {})
      }
      at.global(document(pick, 'global'))
      if (custom) await at.folder('.', { 'custom.json': document(pick, 'custom') })
      const cwds = await Promise.all(
        [1, 2, 3, 4, 5].map(async (index) => {
          for (const name of files) {
            if (!pick(true, true, false)) continue
            const file = name.endsWith('.jsonc') ? name : `${name}/opencode.json`
            await at.folder(`${index}`, { [file]: document(pick, `${index}-${name}`) })
          }
          return at.folder(`${index}/위/작업`)
        })
      )
      const servers = new OpenCodeServers({
        dataDirectory: join(at.root, 'app'),
        executablePath: () => CLIS[version],
        fetchImpl: fetch,
        mcp: {}
      })
      const { client, policy, folders } = await servers.acquire({ engine: '', env, cwd: at.root })
      const read = async (cwd: string): Promise<void> => {
        await folders.acquire(cwd)
        const entries = await client.config.get({ location: { directory: cwd } })
        const { all } = openCodeMcpDefinitions(entries, policy)
        const plugins = entries.flatMap((entry) =>
          entry.type === 'document' && entry.path ? (entry.info.plugins ?? []) : []
        )
        const specs = plugins.map((plugin) =>
          typeof plugin === 'string' ? plugin : plugin.package
        )
        const user = new Set(specs.filter((spec) => !spec.startsWith('-opencode.')))
        const items = await configuredOpenCodeResources(cwd, env)
        const shown = (kind: string): string[] =>
          items
            .filter((item) => item.kind === kind)
            .map(({ id, enabled }) => `${id} ${enabled}`)
            .sort()
        expect(shown('mcp')).toEqual(
          [...all].map(([name, { disabled }]) => `${name} ${disabled !== true}`).sort()
        )
        expect(shown('plugin')).toEqual(
          [...user].map((spec) => `${openCodePlugin(spec, 'configured').id} true`).sort()
        )
      }
      await Promise.all(cwds.map(read)).finally(() => servers.close())
    })
  }
)

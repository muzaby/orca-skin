// 0376 IT-02 — 앱의 설정이 바뀐 것이 실제 조립(AgentBootstrap)을 거쳐 Claude 어댑터까지 닿는 길. 가짜 CLI와 가짜 시계를
// 붙인다. 설계 턴이 썼다. 구현자가 고치지 않는다.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setHostEnvironment } from '../../../node/infra/host-environment'
import { installTestHostEnvironment } from '../../../node/infra/host-environment.testfixture'
import { FakeClaude, NEVER, timed } from '../../adapters/claude/mcp-cli.testfixture'
import type { AdapterRegistry } from '../../adapters/common/registry'

vi.mock('node:timers/promises', async () =>
  (await import('../../adapters/claude/mcp-cli.testfixture')).timersPromises()
)
vi.mock('../../../node/infra/net/net-fetch', () => ({ netFetch: vi.fn() }))
// 기다리는 동안 실제 파일을 읽으면 가짜 시계가 그만큼 앞서간다.
vi.mock('../../../node/adapters/common/git-root', async (original) => ({
  ...(await original<object>()),
  gitRootLineage: async (cwd: string) => ({ root: cwd, directories: [cwd] })
}))
const fake = vi.hoisted(() => ({ claude: undefined as unknown }))
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (request: never) => (fake.claude as FakeClaude).sdk.query(request),
  createSdkMcpServer: (options: never) =>
    (fake.claude as FakeClaude).sdk.createSdkMcpServer(options)
}))

import { loadClaudeSdk } from '../../adapters/claude/sdk'
import { AgentBootstrap } from './bootstrap'
import type { SettingsMirror } from './settings-mirror'

let claude: FakeClaude
let folder: string
beforeEach(async () => {
  installTestHostEnvironment()
  await loadClaudeSdk()
  vi.useFakeTimers()
  fake.claude = claude = new FakeClaude()
  claude.servers.a = { source: 'dynamic', takes: NEVER }
  folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'oo-0376-it2-')))
  mkdirSync(join(folder, 'project'))
  writeFileSync(
    join(folder, '.claude.json'),
    JSON.stringify({ mcpServers: { a: { command: 'a' } } })
  )
})
afterEach(() => {
  vi.useRealTimers()
  setHostEnvironment(null)
  rmSync(folder, { recursive: true, force: true })
})

it('MCP를 껐다 켜거나 확장을 다시 배포하면 늦던 것을 다시 기다린다', async () => {
  const host = new AgentBootstrap({ shell: {}, transport: {}, toShell: () => undefined } as never)
  const { mirror, registry } = host as unknown as {
    mirror: SettingsMirror
    registry: AdapterRegistry
  }
  const settings = (nativeExtensionRevision: number): object => ({
    nativeExtensionChoices: { claude: { 'mcp:a': true } },
    nativeExtensionRevision
  })
  mirror.applySnapshot(settings(1))
  const adapter = registry.get('claude')!
  /** 새 대화의 첫 질문이 기다린 시간(ms). CLI가 뜨는 시간은 뺀다. */
  const firstQuestion = async (): Promise<number> => {
    const turn = {
      sessionId: null,
      promptUuid: 'q1',
      text: '첫 질문',
      cwd: join(folder, 'project'),
      env: { CLAUDE_CONFIG_DIR: folder },
      extensions: { skills: [] }
    }
    const prepared = await adapter.prepareTurn!(turn, new AbortController().signal)
    const live = adapter.sendMessage({ ...turn, prepared })
    expect((await timed(live.submitInitial!())).value).toEqual({ kind: 'accepted' })
    live.close()
    const cli = claude.chats.at(-1)!
    return cli.received[0].at - cli.readyAt
  }
  expect(await firstQuestion()).toBeGreaterThanOrEqual(2_000)
  expect(await firstQuestion()).toBeLessThan(100)
  // 껐다 켜면 고른 값은 그대로이고 개정만 오른다.
  mirror.applyPatch({ settings: settings(3), changedKeys: ['nativeExtensionRevision'] })
  expect(await firstQuestion()).toBeGreaterThanOrEqual(2_000)
  expect(await firstQuestion()).toBeLessThan(100)
  Object.assign(host, { deployment: { revision: 1 } })
  expect(await firstQuestion()).toBeGreaterThanOrEqual(2_000)
})

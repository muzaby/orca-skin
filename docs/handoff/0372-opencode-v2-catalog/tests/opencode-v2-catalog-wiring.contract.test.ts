// 0372 IT-01 — 앱의 지시문과 MCP 선택이 OpenCode 2.x 어댑터에 닿고, 바뀐 목록이 화면으로 돌아오는 길
// (보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CHANNELS, type Settings } from '../../../shared/ipc'
import type { NativeResources } from '../../../shared/native-resources'
import type { ExtensionControl } from '../../../node/adapters/common/extension-control'
import type { ManagedMcpRuntime } from '../../../node/adapters/common/managed-mcp'
import { setHostEnvironment } from '../../../node/infra/host-environment'
import { installTestHostEnvironment } from '../../../node/infra/host-environment.testfixture'
import { fakeClient, type FakeClient } from '../../../node/infra/ipc/client.testfixture'
import {
  resetTestTransport,
  type TestTransport
} from '../../../node/infra/ipc/test-transport.testfixture'
import type { AdapterRegistry } from '../../adapters/common/registry'
import { until } from '../../adapters/opencode/v2/conversation.testfixture'
import { FakeOpenCode } from '../../adapters/opencode/v2/fake-server.testfixture'
import { FakeMcpServer, local } from '../../adapters/opencode/v2/mcp.testfixture'
import { ExtensionBuilder } from '../../features/extensions/common/builder'
import { fakeDataPort } from '../context.testfixture'
import { AgentBootstrap } from './bootstrap'
import type { SettingsMirror } from './settings-mirror'

type Options = { mcp?: { control?: ExtensionControl; managed?: ManagedMcpRuntime } }
const boundary = vi.hoisted(() => ({
  servers: undefined as unknown as (options: object) => object
}))
vi.mock('../../../node/infra/net/net-fetch', () => ({ netFetch: vi.fn() }))
vi.mock('../../adapters/opencode', async () => {
  const { implementation } = await import('../../adapters/opencode/v2')
  return {
    createOpenCodeAdapter: implementation.createAdapter,
    readUserOpenCodeSettings: implementation.readUserSettings,
    configuredOpenCodeResources: implementation.configuredResources,
    globalOpenCodeResources: implementation.globalResources,
    globalOpenCodeResourcePath: implementation.globalResourcePath,
    openCodeContextWindow: implementation.contextWindow,
    openCodeProjectResources: implementation.projectResources,
    openCodeGlobalConfigFiles: implementation.globalPluginFiles,
    openCodeGlobalPluginFingerprint: implementation.globalPluginFingerprint,
    invalidateOpenCodeDiscovery: implementation.invalidateDiscovery
  }
})
vi.mock('../../adapters/opencode/v2/server', async (original) => ({
  ...(await original<typeof import('../../adapters/opencode/v2/server')>()),
  OpenCodeServers: function (options: object) {
    return boundary.servers(options)
  }
}))

const CWD = process.platform === 'win32' ? 'C:\\work' : '/work'
let host: AgentBootstrap
let server: FakeOpenCode
let mcp: FakeMcpServer
let options: Options
let window: FakeClient
let transport: TestTransport
let reconciled: number
let changed: (() => void) | undefined

beforeEach(async () => {
  installTestHostEnvironment({ desktop: CWD })
  window = fakeClient(1)
  transport = resetTestTransport([window])
  server = new FakeOpenCode()
  mcp = new FakeMcpServer()
  mcp.global = { docs: local('docs') }
  reconciled = 0
  // 전역 설정에 적힌 MCP라야 앱에서 켜고 끌 수 있다
  const folder = join(process.env.XDG_CONFIG_HOME!, 'opencode')
  mkdirSync(folder, { recursive: true })
  writeFileSync(
    join(folder, 'opencode.json'),
    JSON.stringify({ mcp: { docs: { type: 'local', command: ['docs'] } } })
  )
  boundary.servers = (given) => {
    options = given as Options
    Object.defineProperty(mcp, 'choices', { get: () => options.mcp!.control!.global('opencode') })
    const folderMcp = mcp.open()
    return {
      ...server.servers,
      directory: CWD,
      acquire: async (input: Parameters<typeof server.servers.acquire>[0]) => {
        const lease = await server.servers.acquire(input)
        const acquire = async (): Promise<object> => ({
          ...(await lease.folders.acquire(CWD)),
          mcp: folderMcp
        })
        return { ...lease, folders: { acquire } }
      },
      reconcile: async () => {
        reconciled++
        await folderMcp.reconcile()
      },
      set changed(listener: () => void) {
        changed = listener
      }
    }
  }
  host = new AgentBootstrap({ shell: {}, transport: {}, toShell: () => undefined } as never)
  const inner = host as unknown as {
    mirror: SettingsMirror
    registry: AdapterRegistry
    register(): void
  }
  inner.mirror.applySnapshot({
    language: '한국어',
    accountInstructions: '간결하게',
    harnesses: { opencode: { instructions: '하네스 지침' } }
  })
  const data = fakeDataPort({
    query: {
      harnessEnvironments: () => [],
      harnessAppEnv: () => ({}),
      mcpResolution: () => ({ config: { mcpServers: {} }, values: {} }) as never,
      skills: () => [],
      nativeRecovery: () => undefined,
      workspacePaths: (ids) => ids.map((id) => [id, CWD]),
      getProject: () => undefined as never,
      getProjectContextForSession: () => null as never,
      getSessionById: () => undefined,
      managedExtensionCatalog: () => [],
      backgroundEvents: () => [],
      getTitleSource: () => null
    },
    write: {
      extensionsDeployed: () => undefined as never,
      ensurePathProject: (row) => row as never,
      updateSessionTitleAuto: () => true,
      setNativeExtensionChoice: (backend, key, enabled) => {
        const settings = inner.mirror.getAll()
        const before = settings.nativeExtensionChoices
        const nativeExtensionChoices = {
          ...before,
          [backend]: { ...before?.[backend], [key]: enabled }
        }
        inner.mirror.applyPatch({
          settings: { ...settings, nativeExtensionChoices } satisfies Settings,
          changedKeys: ['nativeExtensionChoices']
        })
        return undefined as never
      }
    }
  })
  const extensions = new ExtensionBuilder(
    { getProjectContextForSession: () => null, getProject: () => null } as never,
    () => [],
    () => inner.mirror.getAll(),
    '1.0.0'
  )
  Object.assign(host, { data, extensions })
  inner.register()
  await inner.registry.refreshInstallState('opencode')
})
afterEach(async () => {
  await host.shutdown()
  setHostEnvironment(null)
})

const scope = { backend: 'opencode' as const, cwd: CWD, projectId: null }
/** 입력란이 목록 하나를 읽는다. */
const read = (part: 'agents' | 'mcp'): Promise<unknown> =>
  transport.invoke(
    CHANNELS.composerCatalog,
    {
      owner: randomUUID(),
      scope: { ...scope, sessionId: null, providerKey: null, agentKind: 'code' },
      part
    },
    window
  )
/** 화면이 받은 목록에서 `docs`의 상태 */
const shown = (): (string | undefined)[] =>
  window.sent
    .filter(({ channel }) => channel === CHANNELS.sessionNativeResourcesChanged)
    .map(({ payload }) => {
      const { items } = (payload as { resources: NativeResources }).resources
      return items.find(({ kind, id }) => kind === 'mcp' && id === 'docs')?.status
    })

it('입력란의 목록 · 대화 · 제목이 같은 지시문으로 서버를 얻는다', async () => {
  expect(await read('agents')).toMatchObject({
    value: [{ name: 'build' }, { name: 'plan' }]
  })
  await transport.invoke(
    CHANNELS.chatSend,
    { sessionId: null, backend: 'opencode', projectId: null, cwd: CWD, text: '질문' },
    window
  )
  await until(() => server.calls.includes('session.generate'), '제목')
  const instructions = server.acquired.map((request) => request.instructions as string)
  expect(instructions).toHaveLength(3)
  expect(new Set(instructions).size).toBe(1)
  for (const text of ['# Orcinus orca', '한국어', '간결하게', '하네스 지침'])
    expect(instructions[0]).toContain(text)
})

it('앱에서 MCP를 끄면 열린 폴더에서 해제하고 화면의 목록이 바뀐다', async () => {
  const observation = { owner: 'panel', active: true }
  await transport.invoke(CHANNELS.sessionNativeResources, { ...scope, observation }, window)
  await read('mcp')
  await until(() => mcp.status().docs === 'connected', '연결')

  window.sent.length = 0
  await transport.invoke(
    CHANNELS.extensionSetEnabled,
    { backend: 'opencode', kind: 'mcp', id: 'docs', enabled: false },
    window
  )
  await until(() => shown().at(-1) === 'disabled', '목록')
  expect(mcp.status()).toEqual({ docs: 'disabled' })
  expect(reconciled).toBe(1)

  // 서버가 스스로 바꾼 것은 목록만 다시 보낸다
  mcp.servers.get('docs')!.status = 'failed'
  changed!()
  await until(() => shown().at(-1) === 'failed', '다시 보낸 목록')
  expect(reconciled).toBe(1)
})

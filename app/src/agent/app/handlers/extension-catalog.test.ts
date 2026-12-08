import { beforeEach, expect, it, vi } from 'vitest'
import type { NativeResources } from '../../../shared/native-resources'
import { CHANNELS } from '../../../shared/ipc'
const f = vi.hoisted(() => ({
  native: false,
  open: vi.fn(async () => ''),
  reveal: vi.fn(),
  mcpOpen: false,
  read: vi.fn(),
  path: vi.fn(async () => '/installed/plugin')
}))
vi.mock('electron-store', () => ({ default: class {} }))
vi.mock('../harnesses/registry', () => ({
  harnessModule: (backend: string) => ({
    globalResources: async () => {
      f.read(backend)
      return [
        {
          id: 'plugin-id',
          name: 'superpowers@market',
          kind: 'plugin',
          enabled: f.native,
          status: f.native ? 'configured' : 'disabled',
          canToggle: backend === 'claude',
          canOpen: true
        },
        {
          id: 'docs',
          name: 'docs',
          kind: 'mcp',
          enabled: true,
          status: 'configured',
          canToggle: backend === 'opencode',
          canOpen: f.mcpOpen
        }
      ]
    },
    globalResourcePath: f.path
  })
}))
import { fakeNativeChoices } from '../context.testfixture'
import { createSettingsMirror } from '../agent-host/settings-mirror'
import { registerExtensionCatalogHandlers } from './extension-catalog'
import { extensionControl } from '../extension-control'
import { installFakeShellServices } from '../../../node/infra/shell-services.testfixture'
import { invokeChannel } from '../../../node/infra/ipc/test-transport.testfixture'

// 폴더 열기는 셸 서비스로 간다(0324 EP-10).
installFakeShellServices({
  'external.openPath': f.open,
  'external.showItemInFolder': f.reveal
})

beforeEach(() => {
  f.native = false
  f.open.mockClear()
  f.reveal.mockClear()
  f.mcpOpen = false
  f.read.mockClear()
})
const invoke = async (channel: string, payload: unknown): Promise<NativeResources> =>
  (await invokeChannel(channel, payload)) as NativeResources

it('stores a preference only after durable write and keeps observations per session', async () => {
  const store = fakeNativeChoices()
  const save = vi.fn(async (backend: 'claude' | 'opencode', key: string, enabled: boolean) =>
    store.setNativeExtensionChoice(backend, key, enabled)
  )
  const changed = vi.fn()
  const control = extensionControl({
    get: () => store.getAll().nativeExtensionChoices,
    setChoice: save
  })
  registerExtensionCatalogHandlers(
    control,
    changed,
    async () => [],
    async () =>
      [true, false].map((enabled, i) => ({
        sessionId: `S${i}`,
        items: [
          {
            id: 'plugin-id',
            kind: 'plugin',
            name: 'superpowers@market',
            enabled,
            status: enabled ? 'enabled' : 'disabled',
            canToggle: true
          }
        ]
      }))
  )
  const request = { backend: 'claude', kind: 'plugin', id: 'plugin-id', enabled: false }
  save.mockRejectedValueOnce(new Error('disk full'))
  await expect(invoke(CHANNELS.extensionSetEnabled, request)).rejects.toThrow('disk full')
  expect(changed).not.toHaveBeenCalled()
  expect(control.global('claude')).toEqual({})
  await expect(invoke(CHANNELS.extensionSetEnabled, request)).resolves.toMatchObject({
    status: 'applied',
    resources: {
      items: expect.arrayContaining([
        expect.objectContaining({
          selected: false,
          pendingSessions: 1,
          observations: [
            { sessionId: 'S0', status: 'enabled' },
            { sessionId: 'S1', status: 'disabled' }
          ]
        })
      ])
    }
  })
  expect(changed).toHaveBeenCalledExactlyOnceWith('claude')
  expect(store.getAll().nativeExtensionChoices?.claude).toEqual({
    'plugin:superpowers@market': false
  })
  for (const [backend, kind, id] of [
    ['opencode', 'plugin', 'plugin-id'],
    ['claude', 'mcp', 'docs']
  ])
    await expect(
      invoke(CHANNELS.extensionSetEnabled, { backend, kind, id, enabled: true })
    ).rejects.toThrow('제어')
  expect(save).toHaveBeenCalledTimes(2)
  await invoke(CHANNELS.extensionOpen, { backend: 'claude', kind: 'plugin', id: 'plugin-id' })
  expect(f.open).toHaveBeenCalledWith('/installed/plugin')
})

it('retains saved native choices, discards project choices and rejects direct settings patches', async () => {
  // `projectMcpChoices` 는 스키마에서 사라진 구 키다 — 데이터 호스트가 보낸 사본에 남은 바이트가
  // 확장 선택을 막거나 지우면 안 되고, 에이전트의 직접 patch 로 사본이 바뀌어서도 안 된다
  // (사본은 쓰기 요청이 아니라 통지로만 바뀐다). 저장소가 구 키를 버리는 쪽은 데이터 시험이 본다.
  const legacy = {
    nativeExtensionChoices: { claude: { 'plugin:old': true } },
    projectMcpChoices: { '/A': { docs: false } },
    language: 'English'
  }
  const writes: unknown[] = []
  const settings = createSettingsMirror({ requestWrite: async (patch) => void writes.push(patch) })
  settings.applySnapshot(legacy)
  expect(settings.getAll().language).toBe('English')
  expect(settings.getAll()).not.toHaveProperty('projectMcpChoices')
  expect(
    extensionControl({
      get: () => settings.getAll().nativeExtensionChoices,
      setChoice: async () => undefined
    }).global('claude')
  ).toEqual({ 'plugin:old': true })
  await settings.patch({ nativeExtensionChoices: {} })
  await settings.patch({ projectMcpChoices: { '/B': { docs: true } } })
  expect(writes).toHaveLength(2)
  expect(settings.getAll().nativeExtensionChoices).toEqual(legacy.nativeExtensionChoices)
  expect(settings.getAll()).not.toHaveProperty('projectMcpChoices')
  expect(settings.getAll().language).toBe('English')
  expect(JSON.stringify(settings.getAll())).not.toContain('/B')
})

it('MCP 항목은 설정 파일을 탐색기에서 보여 주고 열지 않는다 (0324 EP-10)', async () => {
  f.mcpOpen = true
  registerExtensionCatalogHandlers(extensionControl())
  await invoke(CHANNELS.extensionOpen, { backend: 'claude', id: 'docs', kind: 'mcp' })
  expect(f.reveal).toHaveBeenCalledExactlyOnceWith('/installed/plugin')
  expect(f.open).not.toHaveBeenCalled()
})

it('projects connection state, selection precedence, and per-harness catalog choices (0333 E7 C1 · C3)', async () => {
  const store = fakeNativeChoices()
  store.setNativeExtensionChoice('claude', 'managed:user:saved-wins', false)
  store.setNativeExtensionChoice('claude', 'managed:user:locked', false)
  store.setNativeExtensionChoice('opencode', 'managed:user:saved-wins', true)
  const control = extensionControl({
    get: () => store.getAll().nativeExtensionChoices,
    setChoice: async (backend, key, enabled) =>
      store.setNativeExtensionChoice(backend, key, enabled)
  })
  let liveSessions: { sessionId: string; items?: NativeResources['items'] }[] = []
  registerExtensionCatalogHandlers(
    control,
    () => undefined,
    async () => [
      {
        id: 'managed:user:locked',
        name: 'locked',
        kind: 'mcp',
        origin: 'orcinus-orca',
        managedSource: { kind: 'user', sourceId: 'locked' },
        enabled: true,
        selected: true,
        status: 'configured',
        canToggle: false
      },
      {
        id: 'managed:user:saved-wins',
        name: 'saved-wins',
        kind: 'mcp',
        origin: 'orcinus-orca',
        managedSource: { kind: 'user', sourceId: 'saved-wins' },
        enabled: true,
        selected: true,
        status: 'configured',
        canToggle: true
      },
      {
        id: 'managed:user:item-selected',
        name: 'item-selected',
        kind: 'mcp',
        origin: 'orcinus-orca',
        managedSource: { kind: 'user', sourceId: 'item-selected' },
        enabled: true,
        selected: false,
        status: 'configured',
        canToggle: true
      },
      {
        id: 'managed:user:fallback-enabled',
        name: 'fallback-enabled',
        kind: 'mcp',
        origin: 'orcinus-orca',
        managedSource: { kind: 'user', sourceId: 'fallback-enabled' },
        enabled: true,
        status: 'configured',
        canToggle: true
      }
    ],
    async () => liveSessions
  )

  const disconnected = await invoke(CHANNELS.extensionCatalog, { backend: 'claude' })
  expect(disconnected.state).toBe('disconnected')
  const byId = (res: NativeResources, id: string): NativeResources['items'][number] | undefined =>
    res.items.find((item) => item.id === id)
  expect(byId(disconnected, 'managed:user:locked')?.selected).toBeUndefined()
  expect(byId(disconnected, 'managed:user:saved-wins')?.selected).toBe(false)
  expect(byId(disconnected, 'managed:user:item-selected')?.selected).toBe(false)
  expect(byId(disconnected, 'managed:user:fallback-enabled')?.selected).toBe(true)

  liveSessions = [{ sessionId: 'S0', items: [] }]
  const connected = await invoke(CHANNELS.extensionCatalog, { backend: 'opencode' })
  expect(connected.state).toBe('connected')
  expect(byId(connected, 'managed:user:saved-wins')?.selected).toBe(true)
})

it('matches kind, id, managedSource kind, and sourceId before saving a toggle (0333 E7 C2)', async () => {
  const store = fakeNativeChoices()
  const save = vi.fn(async (backend: 'claude' | 'opencode', key: string, enabled: boolean) =>
    store.setNativeExtensionChoice(backend, key, enabled)
  )
  const control = extensionControl({
    get: () => store.getAll().nativeExtensionChoices,
    setChoice: save
  })
  registerExtensionCatalogHandlers(
    control,
    () => undefined,
    async () => [
      {
        id: 'shared',
        name: 'shared-plugin',
        kind: 'plugin',
        enabled: true,
        status: 'configured',
        canToggle: false
      },
      {
        id: 'shared',
        name: 'shared-mcp',
        kind: 'mcp',
        enabled: true,
        status: 'configured',
        canToggle: true
      },
      {
        id: 'other-mcp',
        name: 'other-mcp',
        kind: 'mcp',
        enabled: true,
        status: 'configured',
        canToggle: true
      },
      {
        id: 'managed-row',
        name: 'managed-builtin',
        kind: 'mcp',
        origin: 'orcinus-orca',
        managedSource: { kind: 'builtin', sourceId: 'same' },
        enabled: true,
        status: 'configured',
        canToggle: true
      },
      {
        id: 'managed-row',
        name: 'managed-user-a',
        kind: 'mcp',
        origin: 'orcinus-orca',
        managedSource: { kind: 'user', sourceId: 'same' },
        enabled: true,
        status: 'configured',
        canToggle: true
      },
      {
        id: 'managed-row',
        name: 'managed-user-b',
        kind: 'mcp',
        origin: 'orcinus-orca',
        managedSource: { kind: 'user', sourceId: 'second' },
        enabled: true,
        status: 'configured',
        canToggle: true
      }
    ]
  )

  // Same id as preceding non-toggleable plugin; must match kind === 'mcp'.
  await invoke(CHANNELS.extensionSetEnabled, {
    backend: 'claude',
    kind: 'mcp',
    id: 'shared',
    enabled: false
  })
  // Second native mcp item; must match id === 'other-mcp', not first mcp 'shared'.
  await invoke(CHANNELS.extensionSetEnabled, {
    backend: 'claude',
    kind: 'mcp',
    id: 'other-mcp',
    enabled: false
  })
  // Same kind, id, and sourceId as preceding builtin row; must match managedSource.kind === 'user'.
  await invoke(CHANNELS.extensionSetEnabled, {
    backend: 'claude',
    kind: 'mcp',
    id: 'managed-row',
    managedSource: { kind: 'user', sourceId: 'same' },
    enabled: false
  })
  // Same kind, id, and managedSource.kind as preceding user row; must match sourceId === 'second'.
  await invoke(CHANNELS.extensionSetEnabled, {
    backend: 'claude',
    kind: 'mcp',
    id: 'managed-row',
    managedSource: { kind: 'user', sourceId: 'second' },
    enabled: false
  })

  expect(store.getAll().nativeExtensionChoices?.claude).toEqual({
    'mcp:shared-mcp': false,
    'mcp:other-mcp': false,
    'managed:user:same': false,
    'managed:user:second': false
  })
  await expect(
    invoke(CHANNELS.extensionSetEnabled, {
      backend: 'claude',
      kind: 'plugin',
      id: 'shared',
      enabled: false
    })
  ).rejects.toThrow('제어')
  expect(save).toHaveBeenCalledTimes(4)
})

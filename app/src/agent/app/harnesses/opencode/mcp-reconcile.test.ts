import { withDataPort } from '../../../../data/app/data-host/data-port.testfixture'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ChatActivitySnapshot, Settings } from '../../../../shared/ipc'
import { CHANNELS } from '../../../../shared/ipc'
import type { ProviderMessageBatch } from '../../../../node/adapters/common/types'
import { openCodeDiscovery } from '../../../../node/adapters/opencode/v1/discovery-cache'
import { managedMcpAlias } from '../../../adapters/opencode/v1/managed-mcp'
import type { PluginAuth } from '../../../../data/contracts/auth'
import type { GovernedLiveTurn } from '../../../../node/contracts/ports'
import { McpStore } from '../../../../data/features/extensions/common/mcp/store'
import { setRootLogger } from '../../../../node/infra/log/registry'
import type { SettingsStore } from '../../../../data/infra/settings-store'
import { createComposerPreparation } from '../../composer-preparation'
import type { AgentContext, RouterContext } from '../../context'
import { createPluginBinding } from '../../../../data/app/deployment/plugins'
import { extensionControl } from '../../extension-control'
import { registerExtensionCatalogHandlers } from '../../handlers/extension-catalog'
import { registerMcpHandlers } from '../../../../data/app/handlers/mcp'
import { createManagedMcp } from '../../../../data/app/managed-mcp'
import { retentionTransport } from '../../../../node/app/opencode-retention.testfixture'
import { OpenCodeMcpReconcile } from './mcp-reconcile'
import { OpenCodeWarmup } from './warmup'
import { memorySecrets } from '../../../../data/infra/config/memory-secrets.testfixture'
import { invokeChannel } from '../../../../node/infra/ipc/test-transport.testfixture'
const boundary = vi.hoisted(() => ({
  root: ''
}))
vi.mock('../../../../node/infra/config/paths', async (original) => ({
  ...(await original<typeof import('../../../../node/infra/config/paths')>()),
  ooConfigDir: () => boundary.root,
  mcpJsonPath: () => `${boundary.root}/mcp.json`
}))
vi.mock('../../../../data/infra/config/secret-store', () => ({
  SecretStore: class {
    get(): undefined {
      return undefined
    }
    has(): boolean {
      return false
    }
  }
}))
vi.mock('../../../../node/infra/config/oo-config', () => ({
  appEnv: () => ({}),
  secretEnvAllowlist: () => []
}))
// spawn env 주입점은 폐쇄망 포크가 채운다 — 채워지면 서버 env 가 달라져 프로세스 수 단언이
// 배포에 따라 갈린다. 이 테스트는 기본 주입점 없음을 자기 fixture 로 정한다(0294 D-007).
vi.mock('../../deployment/spawn-env', () => ({ SPAWN_ENV_INJECTOR: undefined }))
vi.mock('../registry', async (original) => {
  const { openCodeMainModule } = await import('./module')
  return {
    ...(await original<typeof import('../registry')>()),
    harnessModule: () => openCodeMainModule
  }
})

let f: ReturnType<typeof retentionTransport>,
  managed: ReturnType<typeof createManagedMcp>,
  reconcile: OpenCodeMcpReconcile
let preparation: ReturnType<typeof createComposerPreparation>,
  mcp: McpStore,
  cwd: string,
  peerCwd: string
let activity: ChatActivitySnapshot, saveFails: boolean
const alias = managedMcpAlias('user', 'user')
const call = (channel: string, payload: unknown): Promise<unknown> =>
  invokeChannel(channel, payload)
const toggled = (enabled: boolean): Promise<unknown> =>
  call(CHANNELS.mcpUpdate, { id: 'user', enabled })
async function nextTurn(
  iterator: AsyncIterator<ProviderMessageBatch>
): Promise<ProviderMessageBatch[]> {
  const batches: ProviderMessageBatch[] = []
  for (;;) {
    const result = await iterator.next()
    if (result.done) return batches
    batches.push(result.value)
    if (
      result.value.events.some((event) =>
        ['turn.ended', 'turn.aborted', 'error'].includes(event.type)
      )
    )
      return batches
  }
}
beforeEach(async () => {
  boundary.root = await mkdtemp(join(tmpdir(), 'orcinus-orca-retention-assembly-'))
  cwd = join(boundary.root, 'A')
  peerCwd = join(boundary.root, 'B')
  await mkdir(cwd)
  await mkdir(peerCwd)
  await mkdir(join(boundary.root, 'opencode'))
  await writeFile(
    join(boundary.root, 'opencode', 'opencode.json'),
    '{"mcp":{"native":{"type":"local","command":["native"]},"project":{"type":"local","command":["project"]}}}'
  )
  await writeFile(join(cwd, 'opencode.json'), '{"mcp":{"project":{"enabled":false}}}')
  vi.stubEnv('XDG_CONFIG_HOME', boundary.root)
  openCodeDiscovery.invalidate()
  let settings = { mcpEnabled: {}, mcpMeta: {}, nativeExtensionChoices: {} } as Settings
  saveFails = false
  const store = {
    getAll: () => settings,
    patch: (patch: Partial<Settings>) => {
      if (saveFails) throw new Error('save failed')
      return (settings = { ...settings, ...patch })
    }
  }
  mcp = new McpStore(store as unknown as SettingsStore, memorySecrets())
  await mcp.add({ name: 'user', transport: 'stdio', command: 'fixture-user', enabled: false })
  const plugin = createPluginBinding({
    auth: {
      authId: 'builtin',
      snapshot: () => ({ status: 'valid', credentialRevision: 11 })
    } as PluginAuth,
    server: {
      descriptor: {
        id: 'builtin-server',
        connectorId: 'builtin',
        executionScope: 'application',
        tools: []
      },
      implementations: []
    },
    registry: {
      add: () => {},
      remove: () => {}
    }
  })
  managed = createManagedMcp(mcp, [plugin])
  const control = extensionControl({
    get: () => settings.nativeExtensionChoices,
    setChoice: (backend, key, value) => {
      const choices = settings.nativeExtensionChoices
      store.patch({
        nativeExtensionChoices: { ...choices, [backend]: { ...choices?.[backend], [key]: value } }
      })
    }
  })
  f = retentionTransport(
    {
      snapshot: managed.source.snapshot,
      peek: managed.source.peek,
      acquire: (snapshot) => managed.mcpBridge.acquire(snapshot)
    },
    control
  )
  activity = {
    type: 'chat.activity',
    sessionId: 'peer',
    revision: 1,
    foreground: 'idle',
    transport: 'ready',
    queuedCount: 0,
    deliveryPendingCount: 0,
    backgroundTaskCount: 0,
    residualCount: 0
  }
  reconcile = new OpenCodeMcpReconcile({
    adapter: f.adapter,
    peers: () => [{ cwd, runtime: { responding: false } as GovernedLiveTurn, activity }],
    changed: async () => {}
  })
  const ctx = {
    registry: {
      availability: () => ({ id: 'opencode', installed: true, usable: true }),
      get: () => f.adapter
    },
    db: { getSessionById: () => undefined },
    getCwd: () => cwd,
    harnessSettings: {
      list: () => [
        { key: 'opencode-test', harnessId: 'opencode', modelProviderId: 'test', models: [] }
      ]
    },
    harnessRuntime: {
      resolve: async () => ({
        key: 'opencode-test',
        harnessId: 'opencode',
        modelProviderId: 'test',
        runtimeEnv: {},
        settings: {
          providerKey: 'opencode-test',
          provider: 'test',
          sourceRevision: 'one',
          settings: {}
        }
      })
    },
    runtimeModelCatalog: { merge: (value: unknown) => value, isReadOnly: () => false },
    mcp
  } as unknown as RouterContext
  preparation = createComposerPreparation(withDataPort(ctx) as unknown as AgentContext)
  managed.source.subscribe((_revision, kind) => {
    if (kind === 'definitions') {
      f.adapter.extensionsChanged()
      preparation.service.invalidate()
    } else reconcile.changed()
  })
  registerMcpHandlers({
    mcp,
    deployExtensions: async () => {
      managed.source.refresh()
    }
  })
  registerExtensionCatalogHandlers(control, () => reconcile.changed())
})
afterEach(async () => {
  reconcile?.close()
  preparation?.close()
  f?.adapter.close()
  await managed?.mcpBridge.close()
  setRootLogger(null)
  openCodeDiscovery.invalidate()
  vi.unstubAllEnvs()
  vi.useRealTimers()
  await rm(boundary.root, { recursive: true, force: true })
})

it('applies saved managed and native choices across idle peers with stable definitions and global precedence', async () => {
  const [a, b] = await Promise.all([
    f.adapter.client({}, undefined, cwd),
    f.adapter.client({}, undefined, peerCwd)
  ])
  a.activate?.()
  b.activate?.()
  await Promise.all([a.mcp(new AbortController().signal), b.mcp(new AbortController().signal)])
  expect(Object.values(f.configs[0].mcp as object).every((value) => value.enabled === false)).toBe(
    true
  )
  const definition = managed.source.snapshot().definitionRevision
  await toggled(true)
  await vi.waitFor(() => expect(f.status(cwd, alias)).toBe('connected'))
  await vi.waitFor(() => expect(f.status(peerCwd, alias)).toBe('connected'))
  expect(managed.source.snapshot().definitionRevision).toBe(definition)
  expect(f.children).toHaveLength(1)
  expect(
    (await a.mcp(new AbortController().signal)).find((item) => item.id === alias)
  ).toMatchObject({ origin: 'orcinus-orca', status: 'connected' })
  await call(CHANNELS.extensionSetEnabled, {
    backend: 'opencode',
    id: 'native',
    kind: 'mcp',
    enabled: false
  })
  await call(CHANNELS.extensionSetEnabled, {
    backend: 'opencode',
    id: 'project',
    kind: 'mcp',
    enabled: true
  })
  await vi.waitFor(() => expect(f.status(cwd, 'native')).toBe('disabled'))
  await vi.waitFor(() => expect(f.status(peerCwd, 'project')).toBe('connected'))
  await vi.waitFor(() => expect(f.status(cwd, 'project')).toBe('connected'))
  expect(await readFile(join(cwd, 'opencode.json'), 'utf8')).toBe(
    '{"mcp":{"project":{"enabled":false}}}'
  )
  const before = f.requests.length
  saveFails = true
  await expect(toggled(false)).rejects.toThrow('save failed')
  expect(f.requests).toHaveLength(before)
  await a.release()
  await b.release()
})

it('defers busy/background peers and admits queued input only after successful disconnection mutation', async () => {
  await toggled(true)
  const a = await f.adapter.client({}, undefined, cwd)
  a.activate?.()
  await a.mcp(new AbortController().signal)
  await vi.waitFor(() => expect(f.status(cwd, alias)).toBe('connected'))
  await a.mcpControl!.reconcileChoices()
  activity.foreground = 'streaming'
  activity.backgroundTaskCount = 1
  await toggled(false)
  expect(f.status(cwd, alias)).toBe('connected')
  expect(await a.mcpControl!.pending()).toBe(true)
  const live = f.adapter.sendMessage({
    sessionId: 's1',
    cwd,
    text: 'first',
    extensions: { skills: [], hooks: { normalized: {} }, managedMcp: managed.source.snapshot() }
  })
  const iterator = live.eventBatches[Symbol.asyncIterator]()
  const first = nextTurn(iterator)
  await vi.waitFor(() =>
    expect(f.requests.some((request) => request.path === '/config')).toBe(true)
  )
  expect(f.requests.some((request) => request.path.endsWith('/prompt_async'))).toBe(false)
  activity.foreground = 'idle'
  activity.backgroundTaskCount = 0
  activity.queuedCount = 2
  activity.deliveryPendingCount = 1
  activity.pendingSessionWakeup = true
  const unblock = f.holdMutation()
  await vi.waitFor(() =>
    expect(f.requests.some((request) => request.path === `/mcp/${alias}/disconnect`)).toBe(true)
  )
  expect(f.requests.some((request) => request.path.endsWith('/prompt_async'))).toBe(false)
  unblock()
  await vi.waitFor(() =>
    expect(f.requests.some((request) => request.path.endsWith('/prompt_async'))).toBe(true)
  )
  expect(f.status(cwd, alias)).toBe('disabled')
  f.finish()
  expect(
    (await first).flatMap((batch) => batch.events).some((event) => event.type === 'turn.ended')
  ).toBe(true)
  const prompts = f.requests.filter((request) => request.path.endsWith('/prompt_async')).length
  activity.queuedCount = 0
  activity.deliveryPendingCount = 0
  activity.pendingSessionWakeup = false
  await toggled(true)
  await vi.waitFor(() => expect(f.status(cwd, alias)).toBe('connected'))
  activity.foreground = 'streaming'
  await toggled(false)
  f.failMutation(true)
  activity.foreground = 'idle'
  // 0337 D-001: an unconfirmed disconnection no longer withholds the input — it is sent with
  // that server excluded, and the next input retries the same selection.
  const excludedTurn = nextTurn(iterator)
  expect(await live.pushTurn!({ text: 'sent without the server' })).toEqual({ kind: 'accepted' })
  expect(f.requests.filter((request) => request.path.endsWith('/prompt_async'))).toHaveLength(
    prompts + 1
  )
  expect(await a.mcpControl!.pending()).toBe(true)
  f.finish()
  await excludedTurn
  f.failMutation(false)
  const retried = nextTurn(iterator)
  expect(await live.pushTurn!({ text: 'explicit retry' })).toEqual({ kind: 'accepted' })
  expect(f.requests.filter((request) => request.path.endsWith('/prompt_async'))).toHaveLength(
    prompts + 2
  )
  f.finish()
  await retried
  expect(f.status(cwd, alias)).toBe('disabled')
  live.close()
  await iterator.return?.()
  await a.release()
})

it('serializes rapid off/on and keeps the newest choice after a delayed mutation', async () => {
  const a = await f.adapter.client({}, undefined, cwd)
  a.activate?.()
  await a.mcp(new AbortController().signal)
  await a.mcpControl!.reconcileChoices()
  const unblock = f.holdMutation()
  await toggled(true)
  await vi.waitFor(() =>
    expect(f.requests.some((request) => request.path === `/mcp/${alias}/connect`)).toBe(true)
  )
  await toggled(false)
  await toggled(true)
  unblock()
  await vi.waitFor(() => expect(f.status(cwd, alias)).toBe('connected'))
  await vi.waitFor(async () => expect(await a.mcpControl!.pending()).toBe(false))
  expect(f.children).toHaveLength(1)
  await a.release()
})

it('traces warmup navigation two sends toggle expiry and quit through the real assembly', async () => {
  const warmup = new OpenCodeWarmup({
    service: preparation.service,
    allowed: () => true,
    settings: () => ({ lastBackend: 'opencode', lastCwd: cwd }),
    cwd: () => cwd,
    installed: () => f.adapter.isInstalled()
  })
  warmup.update()
  await vi.waitFor(() =>
    expect(
      f.requests.filter((request) => ['/agent', '/provider'].includes(request.path))
    ).toHaveLength(2)
  )
  await vi.waitFor(() => expect(f.status(cwd, 'native')).toBe('connected'))
  const scope = {
    backend: 'opencode' as const,
    sessionId: null,
    cwd,
    projectId: null,
    providerKey: null,
    agentKind: 'code' as const
  }
  const owners = preparation.service.owners('catalog')
  const initial = await owners.read(1, { owner: 'nav', scope, part: 'models' }, () => {})
  await owners.release(1, 'nav')
  const reentry = await owners.read(1, { owner: 'return', scope, part: 'models' }, () => {})
  expect(reentry).toEqual(initial)
  expect(f.requests.filter((request) => request.path === '/provider')).toHaveLength(1)
  const live = f.adapter.sendMessage({
    sessionId: 's1',
    cwd,
    text: 'first',
    extensions: { skills: [], hooks: { normalized: {} }, managedMcp: managed.source.snapshot() }
  })
  const iterator = live.eventBatches[Symbol.asyncIterator](),
    first = nextTurn(iterator)
  await vi.waitFor(() =>
    expect(f.requests.filter((request) => request.path.endsWith('/prompt_async'))).toHaveLength(1)
  )
  f.finish()
  await first
  await toggled(true)
  await live.pushTurn!({ text: 'second' })
  f.finish()
  await nextTurn(iterator)
  expect(f.children).toHaveLength(1)
  expect(f.traces.filter((entry) => entry.event === 'managed-mcp.bridge.open')).toHaveLength(1)
  expect(f.requests.filter((request) => request.path === '/agent')).toHaveLength(1)
  live.close()
  await iterator.return?.()
  await owners.release(1, 'return')
  warmup.close()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  // Reattach then release while the fake clock owns the sole directory deadline.
  const lease = await f.adapter.client({}, undefined, cwd)
  await lease.release()
  await vi.advanceTimersByTimeAsync(89_999)
  expect(f.children[0].kill).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await vi.waitFor(() => expect(f.children[0].kill).toHaveBeenCalledOnce())
  await vi.waitFor(() =>
    expect(f.traces.filter((entry) => entry.event === 'managed-mcp.bridge.close')).toHaveLength(1)
  )
  const order = f.traces.map((entry) => entry.event)
  for (const kind of [
    'process.start-request',
    'process.spawn',
    'instance.idle',
    'instance.dispose',
    'instance.ack',
    'instance.event',
    'process.terminate-request',
    'process.exit'
  ])
    expect(order).toContain(`opencode.retention.${kind}`)
  expect(JSON.stringify(f.traces)).not.toContain(boundary.root)
  expect(JSON.stringify(f.traces)).not.toContain('secret-mutation')
  expect(f.traces).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ event: 'composer.owner.attach' }),
      expect.objectContaining({ event: 'composer.owner.detach' }),
      { event: 'composer.observation.cancelled', data: { reason: 'owner-left' } },
      expect.objectContaining({
        event: 'opencode.retention.slot.hit',
        data: expect.objectContaining({ part: 'models' })
      }),
      expect.objectContaining({
        event: 'opencode.retention.slot.http',
        data: expect.objectContaining({ part: 'mcp' })
      })
    ])
  )
  const next = await f.adapter.client({}, undefined, cwd)
  f.adapter.close()
  await next.release()
  expect(f.children.map((child) => child.kill.mock.calls.length)).toEqual([1, 1])
})

it('holds the first ordinary prompt until explicit global ON succeeds', async () => {
  await call(CHANNELS.extensionSetEnabled, {
    backend: 'opencode',
    kind: 'mcp',
    id: 'native',
    enabled: true
  })
  const unblock = f.holdMutation('native')
  const live = f.adapter.sendMessage({
    sessionId: 's1',
    cwd,
    text: 'first without mention',
    extensions: { skills: [], hooks: { normalized: {} }, managedMcp: managed.source.snapshot() }
  })
  const iterator = live.eventBatches[Symbol.asyncIterator]()
  const completed = nextTurn(iterator)
  await vi.waitFor(() =>
    expect(f.requests.some((entry) => entry.path === '/mcp/native/connect')).toBe(true)
  )
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await vi.advanceTimersByTimeAsync(3000)
  expect(f.requests.filter((entry) => entry.path.endsWith('/prompt_async'))).toHaveLength(0)
  unblock()
  await vi.waitFor(() =>
    expect(f.requests.filter((entry) => entry.path.endsWith('/prompt_async'))).toHaveLength(1)
  )
  expect(f.status(cwd, 'native')).toBe('connected')
  f.finish()
  expect(
    (await completed).flatMap((batch) => batch.events).some((event) => event.type === 'turn.ended')
  ).toBe(true)
  live.close()
  await iterator.return?.()
})

it.each(['failed', 'cancelled'] as const)(
  'waits for an explicitly mentioned global MCP and handles %s admission',
  async (outcome) => {
    const unblock = f.holdMutation('native')
    const live = f.adapter.sendMessage({
      sessionId: 's1',
      cwd,
      text: 'use @"native" now',
      extensions: { skills: [], hooks: { normalized: {} }, managedMcp: managed.source.snapshot() }
    })
    const iterator = live.eventBatches[Symbol.asyncIterator]()
    const completed = nextTurn(iterator)
    await vi.waitFor(() =>
      expect(f.requests.some((entry) => entry.path === '/mcp/native/connect')).toBe(true)
    )
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await vi.advanceTimersByTimeAsync(5000)
    expect(f.requests.filter((entry) => entry.path.endsWith('/prompt_async'))).toHaveLength(0)
    const prompts = (): number =>
      f.requests.filter((entry) => entry.path.endsWith('/prompt_async')).length
    if (outcome === 'cancelled') {
      await live.interrupt!()
    } else {
      // 0337 D-001: the failed mentioned server is excluded and the prompt is still sent.
      f.failMutation(true)
      unblock()
      for (let i = 0; i < 100 && prompts() === 0; i++) await vi.advanceTimersByTimeAsync(50)
      expect(prompts()).toBe(1)
      f.finish()
    }
    const events = (await completed).flatMap((batch) => batch.events.map((event) => event.type))
    if (outcome === 'cancelled') {
      expect(events).toContain('turn.aborted')
      expect(events).not.toContain('session.updated')
      unblock()
      await vi.advanceTimersByTimeAsync(2000)
      expect(prompts()).toBe(0)
    } else {
      expect(events).not.toContain('error')
      expect(prompts()).toBe(1)
    }
    live.close()
    await iterator.return?.()
  }
)

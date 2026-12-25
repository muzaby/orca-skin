import { describe, expect, it, vi, type Mock } from 'vitest'
import type { ChatActivitySnapshot } from '../../shared/ipc'
import type { NativeResources } from '../../shared/native-resources'
import type { ResolvedHarnessSettings } from '../adapters/common/harness-config'
import type { NativeHistoryResult } from '../../node/adapters/common/native-history'
import { AdapterRegistry } from '../adapters/common/registry'
import { fakeAcpAgent } from '../adapters/common/acp-connection.testfixture'
import type { TurnRequest } from '../adapters/common/turn'
import type { SessionAdapter } from '../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../node/contracts/ports'
import { SessionRuntime } from '../features/sessions/session-runtime'
import { RuntimeSupervisor } from '../features/sessions/supervisor'
import { resolveTurn } from './chat-turn/resolve-turn'
import type { AgentContext } from './context'
import { createNativeHistoryReader, nativeHistoryBusy } from './native-history'
import { passthroughRuntimeConfig } from './runtime-config.testfixture'
import { withFakeData } from './context.testfixture'
vi.mock('../../node/infra/config/oo-config', () => ({ appEnv: () => ({ APP_ENV: 'app' }) }))
vi.mock('../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

type FixtureContext = AgentContext & {
  db: { nativeHistory: { recovery?: (id: string) => unknown } }
}

// 운영 조립과 같은 모양 — 기록은 데이터 쪽(`refreshNativeHistory`)이 하고, 에이전트 쪽은 원본 읽기와 바쁨 판정을
// 준다. 데이터 쪽 갱신은 바쁘지 않을 때만 읽으며 그 판정은 데이터 시험(native-sync)이 갖는다 — 여기서는 에이전트가
// 데이터 호스트에 주는 두 값(읽기 결과·바쁨 판정)을 본다.
function createAgentRefresh(
  ctx: FixtureContext,
  runtime: {
    hasSession(id: string): boolean
    hasRuntime(id: string): boolean
    activity(id: string): ChatActivitySnapshot
  }
): {
  read: (sessionId: string) => Promise<NativeHistoryResult>
  isBusy: (sessionId: string) => boolean
} {
  return {
    read: createNativeHistoryReader(ctx),
    isBusy: (sessionId) =>
      runtime.hasSession(sessionId) ||
      runtime.hasRuntime(sessionId) ||
      nativeHistoryBusy(runtime.activity(sessionId))
  }
}

const idle: ChatActivitySnapshot = {
  sessionId: 's',
  revision: 1,
  foreground: 'idle',
  transport: 'ready',
  queuedCount: 0,
  deliveryPendingCount: 0,
  residualCount: 0,
  backgroundTaskCount: 0
}

function setup(backend: 'claude' | 'opencode'): {
  ctx: FixtureContext
  runtime: {
    hasSession: Mock<() => boolean>
    hasRuntime: Mock<() => boolean>
    activity: () => ChatActivitySnapshot
  }
  adapter: SessionAdapter
  read: Mock<() => Promise<NativeHistoryResult>>
  unused: SessionAdapter
  settings: ResolvedHarnessSettings
} {
  const read = vi.fn<() => Promise<NativeHistoryResult>>(async () => ({
    status: 'ready',
    snapshot: {
      sessionId: 's',
      cwd: '/actual/worktree',
      sourceKey: 'root',
      revision: 'r',
      messages: []
    }
  }))
  const adapter = {
    id: backend,
    agentSpawnEnv: () => ({ NATIVE_ROOT: 'custom-root' }),
    readHistory: read
  } as unknown as SessionAdapter
  const unused = {
    id: backend === 'claude' ? 'opencode' : 'claude',
    readHistory: vi.fn()
  } as unknown as SessionAdapter
  const meta = {
    id: 's',
    backend,
    agent_kind: 'code',
    cwd: '/actual/worktree',
    project_id: 'project',
    provider_key: `${backend}-custom`
  }
  const settings = {
    providerKey: meta.provider_key,
    provider: 'custom',
    sourceRevision: 'revision',
    settings: { model: 'custom-model' }
  }
  const ctx = withFakeData(
    {
      ...passthroughRuntimeConfig(),
      db: { getSessionById: () => meta, nativeHistory: {} },
      registry: new AdapterRegistry([adapter, unused], unused.id),
      harnessSettings: {
        list: () => [
          { key: meta.provider_key, harnessId: backend, modelProviderId: 'custom', models: [] }
        ]
      },
      harnessRuntime: {
        resolve: async () => ({
          key: meta.provider_key,
          harnessId: backend,
          modelProviderId: 'custom',
          settings,
          runtimeEnv: { PROVIDER_ENV: 'override' }
        })
      },
      getCwd: () => '/wrong-default',
      mcp: { resolver: () => () => undefined }
    },
    { query: { nativeHistoryPrevious: () => undefined } }
  ) as unknown as FixtureContext
  const runtime = {
    hasSession: vi.fn(() => false),
    hasRuntime: vi.fn(() => false),
    activity: () => idle
  }
  return { ctx, runtime, adapter, read, unused, settings }
}

describe('native history composition', () => {
  it('reads the replacement identity and masks its recovery input before refreshing the Orcinus orca snapshot', async () => {
    const f = setup('opencode')
    f.ctx.db.nativeHistory.recovery = () => ({
      native_id: 'replacement',
      archive_json: '[]',
      local_frontier: 0,
      fresh_start: 0,
      accepted: 1,
      prompt_id: 'first',
      prompt_text: 'visible'
    })
    f.read.mockResolvedValue({
      status: 'ready',
      snapshot: {
        sessionId: 'replacement',
        cwd: '/actual/worktree',
        sourceKey: 'new',
        revision: 'new',
        messages: [
          {
            id: 'first',
            role: 'user',
            createdAt: 1,
            parts: [{ type: 'text', text: 'archive and visible' }]
          }
        ]
      }
    })
    expect(await createAgentRefresh(f.ctx, f.runtime).read('s')).toMatchObject({
      status: 'ready',
      snapshot: {
        sessionId: 's',
        messages: [{ id: 'first', parts: [{ type: 'text', text: 'visible' }] }]
      }
    })
    expect(f.read).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 'replacement' }))
  })
  it.each(['claude', 'opencode'] as const)(
    'preserves the real idle %s runtime across navigation and uses the same channel',
    async (backend) => {
      const f = setup(backend)
      const resources: NativeResources = {
        state: 'connected',
        generation: `${backend}-live`,
        items: [
          {
            id: 'mcp',
            name: 'MCP',
            kind: 'mcp',
            enabled: false,
            canToggle: true,
            status: 'disabled'
          },
          {
            id: 'plugin',
            name: 'Plugin',
            kind: 'plugin',
            enabled: true,
            canToggle: true,
            status: 'connected'
          }
        ],
        commands: [
          { name: 'plugin:review', source: 'plugin', description: 'Review', argumentHint: '' }
        ]
      }
      let resolveRun: (() => void) | undefined
      const fake = fakeAcpAgent()
      const endTurn = (sessionId: string): void => {
        fake.client.update({
          sessionId,
          update: { sessionUpdate: 'state_update', state: 'running' }
        })
        fake.client.update({
          sessionId,
          update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
        })
      }
      const close = vi.fn(() => {
        resolveRun?.()
      })
      const pushTurn = vi.fn(async () => {
        endTurn('s')
        return { kind: 'accepted' as const }
      })
      const sendMessage = vi.fn((request: TurnRequest) => {
        queueMicrotask(() => endTurn(request.sessionId!))
        return {
          agent: fake.agent,
          providerGeneration: resources.generation,
          nativeResources: async () => resources,
          pushTurn,
          run: () =>
            new Promise<{ unbound: [] }>((resolve) => {
              resolveRun = () => resolve({ unbound: [] })
            }),
          close
        }
      })
      const execution = { id: backend, sendMessage } as unknown as RuntimeSessionAdapter
      const supervisor = new RuntimeSupervisor()
      const previous = new SessionRuntime(execution)
      const request = {
        sessionId: 's',
        text: 'first',
        cwd: '/actual/worktree',
        extensions: { skills: [] }
      }
      for await (const event of previous.send(request)) expect(event.type).toBe('session.state')
      supervisor.releaseRuntime('s', previous)
      expect(supervisor.peekRuntime('s')).toBe(previous)
      const refresh = createAgentRefresh(f.ctx, {
        hasSession: (id) => supervisor.hasSession(id),
        hasRuntime: (id) => !!supervisor.peekRuntime(id)?.providerGeneration,
        activity: () => idle
      })
      for (let visit = 0; visit < 3; visit++) {
        expect(refresh.isBusy('s')).toBe(true)
        expect(previous.providerGeneration).toBe(`${backend}-live`)
        expect(await previous.nativeResources()).toEqual(resources)
      }
      expect(close).not.toHaveBeenCalled()
      expect(previous.state).toBe('live')
      expect(supervisor.peekRuntime('s')).toBe(previous)
      const prepared = await resolveTurn(f.ctx, supervisor as never, f.adapter, {
        sessionId: 's',
        projectId: null,
        text: 'next input',
        agentKind: 'code'
      } as never)
      expect(prepared.ok).toBe(true)
      if (!prepared.ok) throw new Error('resume preparation failed')
      const next = supervisor.acquireRuntime('s', () => new SessionRuntime(execution))
      expect(next).toBe(previous)
      for await (const event of next.send({
        ...request,
        text: prepared.value.effectiveText,
        cwd: prepared.value.sessionMeta!.cwd!,
        env: prepared.value.resolved.prepared.env
      }))
        expect(event.type).toBe('session.state')
      expect(sendMessage).toHaveBeenCalledOnce()
      expect(pushTurn).toHaveBeenCalledExactlyOnceWith({ text: 'next input' })
      expect(prepared.value.resolved.prepared.env).toMatchObject({ PROVIDER_ENV: 'override' })
      expect(await next.nativeResources()).toEqual(resources)
      expect(f.read).not.toHaveBeenCalled()
      next.close()
      expect(refresh.isBusy('s')).toBe(false)
      expect(await refresh.read('s')).toMatchObject({ status: 'ready' })
      expect(f.read).toHaveBeenCalledOnce()
    }
  )

  it.each(['claude', 'opencode'] as const)(
    'uses stored %s backend, actual cwd and the execution configuration',
    async (backend) => {
      const f = setup(backend)
      const refresh = createAgentRefresh(f.ctx, f.runtime)
      expect(refresh.isBusy('s')).toBe(false)
      expect(await refresh.read('s')).toMatchObject({ status: 'ready' })
      expect(f.read).toHaveBeenCalledWith({
        sessionId: 's',
        cwd: '/actual/worktree',
        providerSettings: f.settings,
        env: expect.objectContaining({
          APP_ENV: 'app',
          PROVIDER_ENV: 'override',
          NATIVE_ROOT: 'custom-root'
        })
      })
      expect(f.unused.readHistory).not.toHaveBeenCalled()
      expect(f.runtime.hasRuntime).toHaveBeenCalledWith('s')
    }
  )
  it.each([
    { foreground: 'preparing' },
    { foreground: 'streaming' },
    { transport: 'listening' },
    { queuedCount: 1 },
    { deliveryPendingCount: 1 },
    { residualCount: 1 },
    { backgroundTaskCount: 1 },
    { pendingSessionWakeup: true },
    { sessionSchedules: [{ id: 'schedule' }] }
  ])('does not close or replace an occupied session: %j', async (patch) => {
    const f = setup('claude')
    f.runtime.activity = () => ({ ...idle, ...patch }) as ChatActivitySnapshot
    expect(nativeHistoryBusy(f.runtime.activity())).toBe(true)
    expect(createAgentRefresh(f.ctx, f.runtime).isBusy('s')).toBe(true)
    expect(f.read).not.toHaveBeenCalled()
  })
  it('protects a lease even if the projected activity is idle', async () => {
    const f = setup('claude')
    f.runtime.hasSession.mockReturnValue(true)
    expect(createAgentRefresh(f.ctx, f.runtime).isBusy('s')).toBe(true)
    expect(f.read).not.toHaveBeenCalled()
  })
  it.each(['missing', 'unavailable', 'migration-required', 'busy'] as const)(
    'checks native %s before cold resume with the same prepared input',
    async (status) => {
      const f = setup('claude')
      f.read.mockResolvedValue({ status, message: 'native unavailable' })
      const supervisor = { hasSession: () => false, peekRuntime: () => undefined }
      const result = await resolveTurn(f.ctx, supervisor as never, f.adapter, {
        sessionId: 's',
        projectId: null,
        text: 'only this new input',
        agentKind: 'code'
      } as never)
      expect(result.ok).toBe(status === 'busy')
      expect(f.read).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: 's',
          cwd: '/actual/worktree',
          providerSettings: f.settings
        })
      )
      if (result.ok) expect(result.value.effectiveText).toBe('only this new input')
    }
  )
  it('does not reread a warm runtime or a new session', async () => {
    const f = setup('claude')
    const supervisor = { hasSession: () => false, peekRuntime: () => ({}) }
    for (const sessionId of ['s', null]) {
      const result = await resolveTurn(f.ctx, supervisor as never, f.adapter, {
        sessionId,
        projectId: null,
        text: 'new input',
        agentKind: 'code'
      } as never)
      expect(result.ok).toBe(true)
    }
    expect(f.read).not.toHaveBeenCalled()
  })
})

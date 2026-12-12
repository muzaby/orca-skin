import { describe, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'
import { CHANNELS } from '../../shared/ipc'
import { PermissionModeController } from '../features/approvals/permission-mode-controller'
import { resolveAgentProfile } from '../../node/features/agents/profiles'
import { BackgroundController } from '../features/chat/background-controller'
import type { BackgroundEvent } from '../../shared/background-task'

const harness = vi.hoisted(() => ({
  requests: [] as Array<{
    request: {
      model?: string
      extensions: unknown
      onChannelFailed?: () => void
      onProviderEvent?: (event: BackgroundEvent) => void
    }
    kind?: string
  }>,
  errors: [] as unknown[],
  steps: [] as Array<'listen' | 'flush' | 'break'>,
  coordinatorRuns: 0,
  // 실행 뒤 훅 — 적체는 턴이 도는 동안 쌓인다(0350 D-010: 실행 전 적체는 첫 입력을 보류시킨다).
  afterRun: undefined as (() => void) | undefined
}))
const tempPath = vi.hoisted(() => ({ prepare: vi.fn(async () => '/tmp/orcinus-orca') }))
const workProfilePluginPath = resolve('resources/claude-plugins/work-profile')

// 이 suite는 전송 배선을 검사한다. 저장소 판정은 prepare-worktree/probe 테스트가 맡는다.
// 실제 폴더의 존재 여부와 무관하게 unit에서 git 프로세스를 띄우지 않는다(0298).
vi.mock('../infra/git/probe', async (original) => ({
  ...(await original<typeof import('../infra/git/probe')>()),
  probeRepo: vi.fn(async () => ({ kind: 'not-repo' as const }))
}))

vi.mock('../../node/features/chat/attachments', () => ({
  normalizeAttachments: async () => ({ attachmentTexts: [], attachmentImages: [] })
}))

vi.mock('../../node/infra/config/temp-path', () => ({
  prepareTemporaryFilesPath: tempPath.prepare
}))
vi.mock('../../node/infra/ipc/send', () => ({
  broadcastBackgroundEvent: vi.fn(),
  sendChatEvent: vi.fn((_owner: unknown, event: { type: string; error?: unknown }) => {
    if (event.type === 'error') harness.errors.push(event.error)
  })
}))
vi.mock('../features/chat/post-turn', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/chat/post-turn')>()),
  decidePostTurnStep: () => harness.steps.shift() ?? 'break',
  postTurnHoldsSession: (step: string) => step !== 'break'
}))

vi.mock('../features/chat/turn-coordinator', () => ({
  TurnCoordinator: class {
    async run(
      turn: { dbSessionId: string | null },
      request: { model?: string; extensions: unknown },
      options?: { kind?: string }
    ): Promise<void> {
      harness.requests.push({ request, kind: options?.kind })
      harness.coordinatorRuns += 1
      harness.afterRun?.()
      if (!turn.dbSessionId) turn.dbSessionId = 'session-1'
    }
  }
}))

import { registerChatHandlers } from './chat-turn'
import { passthroughRuntimeConfig } from './runtime-config.testfixture'
import { withFakeData } from './context.testfixture'
import { invokeChannel, resetTestTransport } from '../../node/infra/ipc/test-transport.testfixture'

function runtime(
  revision: number,
  model: string
): {
  channelAlive: boolean
  channelBusy: boolean
  hasUnframedBacklog: boolean
  spawnedProviderSettings: undefined
  spawnedModel: string
  spawnedRuntimeToolsRevision: number
  subscribeChannelActivity: ReturnType<typeof vi.fn>
  teardownChannel: ReturnType<typeof vi.fn>
  endListenFrame: ReturnType<typeof vi.fn>
  close: ReturnType<typeof vi.fn>
} {
  const value = {
    channelAlive: true,
    channelBusy: false,
    hasUnframedBacklog: false,
    spawnedProviderSettings: undefined,
    spawnedModel: model,
    spawnedRuntimeToolsRevision: revision,
    subscribeChannelActivity: vi.fn(() => vi.fn()),
    teardownChannel: vi.fn(),
    endListenFrame: vi.fn(),
    close: vi.fn()
  }
  value.teardownChannel.mockImplementation(() => {
    value.channelAlive = false
  })
  return value
}

function installHarness(options: {
  runtimeRevision: number
  extensionRevisions: number[]
  defaultModel: string
  selectedModel: string
  steps: Array<'listen' | 'flush' | 'break'>
  outputs?: boolean
}): {
  runtime: ReturnType<typeof runtime>
  built: unknown[]
  prepareOutputFiles: ReturnType<typeof vi.fn>
} {
  resetTestTransport()
  harness.requests.length = 0
  harness.errors.length = 0
  harness.steps = [...options.steps]
  harness.coordinatorRuns = 0
  harness.afterRun = undefined
  tempPath.prepare.mockClear()

  const selected = { alias: 'high', model: options.selectedModel, isDefault: false }
  const fallback = { alias: 'standard', model: options.defaultModel, isDefault: true }
  const built: unknown[] = []
  const prepareOutputFiles = vi.fn(async () => ({
    directory: '/tmp/orcinus-orca',
    capture: vi.fn()
  }))
  const turnRuntime = runtime(options.runtimeRevision, options.selectedModel)
  const extensions = {
    build: vi.fn(
      (
        _sessionId: string | null,
        _projectId: string | null,
        profile?: { agentInstructions?: string; agentProfileKey?: string }
      ) => {
        const revision = options.extensionRevisions.shift()
        const snapshot = {
          ...(profile?.agentProfileKey
            ? {
                agentProfileKey: profile.agentProfileKey,
                systemPromptAppend: profile.agentInstructions
              }
            : {}),
          skills: [],
          runtimeTools: { revision, servers: new Map() }
        }
        built.push(snapshot)
        return snapshot
      }
    )
  }
  const batch = { uuid: 'batch-1', ids: ['batch-1'], text: 'queued text', createdAt: 1 }
  const pendingMessages = {
    enqueue: vi.fn((_sessionId: string, payload: { text: string }) => ({
      id: 'initial-1',
      text: payload.text,
      createdAt: 1
    })),
    reserveItem: vi.fn(() => ({
      uuid: 'initial-1',
      ids: ['initial-1'],
      text: 'initial',
      createdAt: 1
    })),
    takeForRespawn: vi.fn(() => []),
    pending: vi.fn(() => []),
    hasSubmitted: vi.fn(() => false),
    orphanUnconfirmed: vi.fn(() => []),
    reserveHeld: vi.fn(() => batch),
    rekey: vi.fn(),
    confirm: vi.fn(),
    rollback: vi.fn(() => false),
    submittedUuids: vi.fn(() => []),
    cancel: vi.fn(),
    cancelAllHeld: vi.fn(() => []),
    dispose: vi.fn(),
    disposeAll: vi.fn()
  }
  const adapter = {
    id: 'claude',
    agentSpawnEnv: vi.fn(() => ({})),
    complete: async () => '',
    sendMessage: vi.fn(),
    classifyError: vi.fn((error: unknown) => error)
  }
  const supervisor = {
    hasSession: vi.fn(() => false),
    hasPending: vi.fn(() => false),
    startNew: vi.fn(),
    startResume: vi.fn(),
    acquireRuntime: vi.fn(() => turnRuntime),
    release: vi.fn(),
    releaseRuntime: vi.fn(),
    activeTurns: { begin: vi.fn(), confirm: vi.fn(), end: vi.fn() },
    promote: vi.fn(),
    getBySession: vi.fn(),
    getChainByKey: vi.fn(),
    acquireChain: vi.fn(({ logicalKey, owner, requestedProviderKey }) => ({
      acquired: true,
      lease: {
        kind: 'preparing',
        leaseId: 'lease-1',
        chainId: 'chain-1',
        admittedAt: 1,
        logicalKey,
        sessionId: null,
        owner,
        requestedProviderKey,
        controller: new AbortController(),
        activeChild: null,
        control: {
          taskIds: new Map(),
          subagentTypes: new Map(),
          stoppedSubagents: new Set(),
          blockedSubagents: new Set(),
          cancelled: false
        }
      }
    })),
    activateChain: vi.fn(() => true),
    releaseChain: vi.fn(),
    cancelChain: vi.fn(),
    discardRuntime: vi.fn()
  }

  registerChatHandlers({
    onHarnessExited: harnessExited,
    ctx: withFakeData({
      ...passthroughRuntimeConfig(),
      mockAdapter: null,
      debugMock: { enabled: false },
      registry: { getActive: () => adapter },
      harnessSettings: {
        list: () => [
          {
            key: 'team-a',
            harnessId: 'claude',
            modelProviderId: 'team',
            models: [selected, fallback]
          }
        ],
        resolve: async () => undefined
      },
      db: {
        getSessionById: vi.fn(),
        ensurePathProject: vi.fn((project: { id: string }) => project)
      },
      settings: { getAll: () => ({}) },
      mcp: { resolver: () => () => undefined },
      extensions,
      workProfilePluginPath,
      ensureExtensionsDeployedForTurn: async () => {},
      getCwd: () => '/workspace'
    }),
    supervisor,
    publisher: { publish: vi.fn() },
    approvals: { isSessionAllowed: vi.fn(), register: vi.fn() },
    persistence: { flushAskAnswers: vi.fn() },
    permissionModes: new PermissionModeController(),
    pendingMessages,
    backgroundTasks: {
      hasPending: vi.fn(() => false),
      count: vi.fn(() => 0),
      isAsyncLaunched: vi.fn(() => false)
    },
    activity: { setTransport: vi.fn(), setResidualAttempts: vi.fn(), clear: vi.fn() },
    isUpdateInstallPending: () => false,
    ...(options.outputs ? { prepareOutputFiles } : {})
  } as never)

  return { runtime: turnRuntime, built, prepareOutputFiles }
}

async function send(modelFamily = 'high', agentKind?: 'code' | 'work'): Promise<void> {
  await invokeChannel(CHANNELS.chatSend, {
    sessionId: null,
    projectId: null,
    text: 'initial',
    modelFamily,
    agentKind
  })
  expect(harness.errors, 'chat preparation and execution must not emit an error').toEqual([])
}

const harnessExited = vi.fn<(sessionId: string | null) => void>()

describe('registerChatHandlers runtime-tool continuation wiring (0158)', () => {
  // 0324 EP-11 — 실제 send 조립이 채널 오류를 `harness.exited` 원천으로 잇는다.
  it('routes the actual send request channel failure to the harness-exited sink', async () => {
    installHarness({
      runtimeRevision: 2,
      extensionRevisions: [2],
      defaultModel: 'sonnet',
      selectedModel: 'opus',
      steps: ['break']
    })
    harnessExited.mockClear()
    await send()
    harness.requests[0].request.onChannelFailed?.()
    expect(harnessExited).toHaveBeenCalledTimes(1)
  })
  it('VP-A1 routes the actual send request provider callback to the background controller', async () => {
    installHarness({
      runtimeRevision: 2,
      extensionRevisions: [2],
      defaultModel: 'sonnet',
      selectedModel: 'opus',
      steps: ['break']
    })
    const observe = vi.spyOn(BackgroundController.prototype, 'observe').mockImplementation(() => {})
    try {
      await send()
      const event: BackgroundEvent = {
        type: 'background.snapshot',
        sessionId: 'session-1',
        source: { generation: 'query-1', sequence: 1, receivedAt: 1, replay: false },
        tasks: [{ taskId: 'background-bash', taskType: 'local_bash' }]
      }
      harness.requests[0].request.onProviderEvent?.(event)
      expect(observe).toHaveBeenCalledWith(event)
    } finally {
      observe.mockRestore()
    }
  })
  it.each(['listen', 'flush'] as const)(
    'carries Work profile through the initial and automatic %s extension builds',
    async (step) => {
      const { runtime, built } = installHarness({
        runtimeRevision: 2,
        extensionRevisions: [2, 2],
        defaultModel: 'sonnet',
        selectedModel: 'opus',
        steps: [step, 'break']
      })
      Object.assign(runtime, { spawnedAgentProfileKey: resolveAgentProfile('work').key })
      await send('high', 'work')
      expect(built).toHaveLength(2)
      for (const extensions of built)
        expect(extensions).toMatchObject({
          agentProfileKey: resolveAgentProfile('work').key,
          systemPromptAppend: expect.stringContaining('deliverable')
        })
      expect(harness.requests).toHaveLength(2)
      expect(harness.requests.map(({ request }) => request.extensions)).toEqual(built)
      expect(harness.requests.map(({ request }) => request.model)).toEqual(['opus', 'opus'])
      expect(runtime.teardownChannel).not.toHaveBeenCalled()
    }
  )
  it.each(['work', 'code'] as const)(
    'enables output capture only for Work, preserving %s continuations',
    async (kind) => {
      const { prepareOutputFiles, runtime } = installHarness({
        runtimeRevision: 2,
        extensionRevisions: [2, 2],
        defaultModel: 'sonnet',
        selectedModel: 'opus',
        steps: ['listen', 'break'],
        outputs: true
      })
      Object.assign(runtime, { spawnedAgentProfileKey: resolveAgentProfile(kind).key })
      await send('high', kind)
      expect(tempPath.prepare).toHaveBeenCalledTimes(1)
      expect(prepareOutputFiles).toHaveBeenCalledTimes(kind === 'work' ? 1 : 0)
      expect(harness.requests).toHaveLength(2)
      for (const { request } of harness.requests) {
        if (kind === 'work')
          expect(request.extensions).toMatchObject({
            outputFiles: { directory: '/tmp/orcinus-orca', capture: expect.any(Function) },
            systemPromptAppend: expect.stringContaining(
              'Final ordinary output directory: /tmp/orcinus-orca'
            )
          })
        else expect(request.extensions).not.toHaveProperty('outputFiles')
      }
    }
  )
  it('respawns a stale persistent channel before its listen request and forwards that fresh snapshot', async () => {
    const { runtime, built } = installHarness({
      runtimeRevision: 1,
      extensionRevisions: [1, 2],
      defaultModel: 'sonnet',
      selectedModel: 'opus',
      steps: ['listen', 'break']
    })

    await send()

    expect(runtime.teardownChannel).toHaveBeenCalledTimes(1)
    expect(harness.requests[1]).toMatchObject({ kind: 'listen' })
    expect(harness.requests[1]?.request.extensions).toBe(built[1])
  })

  it('listens on the existing channel while its results await delivery across a tool revision', async () => {
    const { runtime, built } = installHarness({
      runtimeRevision: 1,
      extensionRevisions: [1, 2],
      defaultModel: 'sonnet',
      selectedModel: 'opus',
      steps: ['listen', 'break']
    })
    harness.afterRun = () => {
      runtime.hasUnframedBacklog = true
    }

    await send()

    expect(runtime.teardownChannel).not.toHaveBeenCalled()
    expect(harness.requests[1]).toMatchObject({ kind: 'listen' })
    expect(harness.requests[1]?.request.extensions).toBe(built[1])
  })

  it('keeps the non-default selected model on a flush continuation without an unnecessary respawn', async () => {
    const { runtime } = installHarness({
      runtimeRevision: 2,
      extensionRevisions: [2, 2],
      defaultModel: 'sonnet',
      selectedModel: 'opus',
      steps: ['flush', 'break']
    })

    await send()

    expect(runtime.teardownChannel).not.toHaveBeenCalled()
    expect(harness.requests[1]).toMatchObject({ kind: undefined })
    expect(harness.requests[1]?.request.model).toBe('opus')
  })
})

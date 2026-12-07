import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import { resolve } from 'node:path'

const workProfilePluginPath = resolve('resources/claude-plugins/work-profile')

const mocks = vi.hoisted(() => ({
  acquireTurnRuntime: vi.fn(),
  buildTurnContext: vi.fn(),
  buildTurnRequest: vi.fn(
    (...args: [unknown, unknown]) => args[1] as import('../../adapters/common/turn').TurnRequest
  ),
  sendChatEvent: vi.fn(),
  startNew: vi.fn(),
  startResume: vi.fn(),
  release: vi.fn(),
  // resume 턴의 세션행. `null` 이면 신규 세션 축이다. 0210 은 이 값이 `payload.cwd` 와 **다를 때**
  // 어느 쪽을 읽는지가 계약이라, 두 출처가 같은 값이면 그 계약을 구별할 수 없다.
  sessionMeta: {
    value: null as {
      cwd: string | null
      project_id: string | null
      provider_key: string | null
    } | null
  },
  // 0215 — 이 턴이 실제로 쓰는 SDK 모델 문자열. main 은 alias 를 갖지 않으므로 보정의 유일한 입력이다.
  resolvedModel: { value: undefined as string | undefined },
  permissionModel: { value: undefined as string | undefined },
  agentKind: { value: 'code' as 'code' | 'work' }
}))

// 이 suite는 전송 배선을 검사한다. 저장소 판정은 prepare-worktree/probe 테스트가 맡는다.
// 실제 폴더의 존재 여부와 무관하게 unit에서 git 프로세스를 띄우지 않는다(0298).
vi.mock('../../infra/git/probe', async (original) => ({
  ...(await original<typeof import('../../infra/git/probe')>()),
  probeRepo: vi.fn(async () => ({ kind: 'not-repo' as const }))
}))
vi.mock('../../../node/features/chat/attachments', () => ({
  normalizeAttachments: vi.fn(async () => ({}))
}))
vi.mock('./admission', () => ({
  admitChatSend: vi.fn(({ raw }) => ({ ok: true, data: raw })),
  attachmentFailure: vi.fn(),
  foreignPreparingLease: vi.fn(),
  leaseKeyFor: vi.fn(() => ({ provisionalKey: 'new:1', logicalKey: 'new:1' }))
}))
vi.mock('./resolve-turn', () => ({
  resolveTurnProvider: vi.fn(),
  resolveTurn: vi.fn(async (_ctx, _supervisor, _adapter, payload) => ({
    ok: true,
    value: {
      native: {},
      continuitySource: null,
      continuityMeta: null,
      continuityLang: null,
      resolved: {
        prepared: { providerSettings: { snapshot: true }, env: { SNAPSHOT: 'yes' } },
        providerKey: 'pk-b',
        permissionModel: mocks.permissionModel.value,
        model: mocks.resolvedModel.value
      },
      sessionMeta: mocks.sessionMeta.value,
      boundProjectId: null,
      effectiveText: payload.text
    }
  }))
}))
// `resolveTurnCwd` 는 **진짜**를 쓴다 — 0210 이 resume 준비 입력을 이 함수로 정하므로 stub 으로
// 대체하면 그 규칙이 하네스 안에서 사라진다. 조립부(`buildTurnContext`)만 spy 로 갈아 끼운다.
vi.mock('./turn-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./turn-context')>()),
  buildTurnContext: mocks.buildTurnContext
}))
vi.mock('./runtime-entry', () => ({ acquireTurnRuntime: mocks.acquireTurnRuntime }))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: mocks.sendChatEvent }))
vi.mock('../../../node/infra/log', () => ({
  getLogger: () => ({ child: () => ({ info: vi.fn() }) })
}))
// TurnRequest 조립(11단계)까지 도달시키려면 그 사이 8~10단계의 경계를 열어 둔다.
// 조립 자체는 production `send.ts` 가 하고, 여기서는 그 인자만 들여다본다.
vi.mock('./enqueue', () => ({
  enqueueTurnPrompt: vi.fn(() => ({
    preludes: [],
    mainBatch: { text: 'work', uuid: 'batch-1' },
    initialBatches: []
  }))
}))
vi.mock('./turn-request', () => ({ buildTurnRequest: mocks.buildTurnRequest }))
vi.mock('./approval', () => ({ createApprovalRequester: vi.fn(() => vi.fn()) }))
vi.mock('./post-turn', () => ({ runTurnWithContinuations: vi.fn(async () => undefined) }))
vi.mock('../chat-turn-continuation', () => ({ prepareAutomaticContinuation: vi.fn() }))
vi.mock('../../features/chat/turn-coordinator', () => ({
  TurnCoordinator: class {
    run = vi.fn()
  }
}))

import { handleChatSend } from './send'
import { resolveTurn } from './resolve-turn'
import { runTurnWithContinuations } from './post-turn'
import { prepareAutomaticContinuation } from '../chat-turn-continuation'
import type { NormalizedPermissionMode } from '../../../shared/permission-mode'
import { normalizeAttachments } from '../../../node/features/chat/attachments'
import { enqueueTurnPrompt } from './enqueue'
import { PermissionModeController } from '../../features/approvals/permission-mode-controller'
import { withDataPort } from '../../../data/app/data-host/data-port.testfixture'

// `WorktreeService.recoverMissingWorktree` 의 반환 union. 하네스 기본값을 갈아끼우려면 넓은
// 타입이어야 한다 — `{kind:'none'}` 으로 좁히면 `mockResolvedValue` 가 다른 갈래를 거부한다.
type Recovery =
  | { kind: 'none' }
  | { kind: 'recovered'; executionCwd: string; lostWorktreeRoot: string }
  | { kind: 'unrecoverable'; lostWorktreeRoot: string }

// Test-only structural fixture is intentionally inferred so its spies retain their precise signatures.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function makeHarness(sessionId?: string) {
  const controller = new AbortController()
  const turn = {
    controller: new AbortController(),
    cwd: '/managed/repo',
    extraDirs: ['/shared'],
    queueKey: 'new:1',
    dbSessionId: sessionId ?? null
  }
  mocks.buildTurnContext.mockImplementation((input) => {
    turn.controller = input.controller
    turn.cwd = input.payload.cwd
    // production `buildTurnContext` 는 `resolveTurnExtraDirs` 로 **항상 배열**을 만든다.
    // 여기서 undefined 를 그대로 흘리면 하네스가 계약보다 느슨해진다.
    turn.extraDirs = input.payload.extraDirs ?? []
    return turn
  })

  const supervisor = {
    getChainByKey: vi.fn(),
    acquireChain: vi.fn(() => ({
      acquired: true,
      lease: {
        admittedAt: 1,
        controller,
        control: {},
        chainId: 'chain-1',
        leaseId: 'lease-1'
      }
    })),
    startNew: mocks.startNew,
    startResume: mocks.startResume,
    release: mocks.release,
    releaseChain: vi.fn(),
    // resume 축은 신규 축보다 정리 경로가 길다 — 세션 id 가 있어야 도달하는 반납이 둘 더 있다.
    releaseRuntime: vi.fn()
  }
  const sender = fakeClient()
  const deps = {
    ctx: withDataPort({
      settings: { getAll: () => ({}) },
      db: {
        updateSessionProviderKey: vi.fn(),
        getProject: vi.fn(() => null),
        ensurePathProject: vi.fn((row: { id: string }) => row),
        getSessionById: () => ({
          cwd: null,
          project_id: null,
          ...mocks.sessionMeta.value,
          agent_kind: mocks.agentKind.value
        })
      },
      mockAdapter: null,
      debugMock: { enabled: false },
      registry: {
        getActive: () => ({
          id: 'adapter',
          agentSpawnEnv: vi.fn(() => ({})),
          complete: vi.fn(),
          classifyError: vi.fn((error) => error)
        })
      },
      getCwd: () => '/source/repo',
      ensureExtensionsDeployedForTurn: vi.fn(async () => undefined),
      workProfilePluginPath,
      extensions: { build: vi.fn(() => ({ skills: [], hooks: { normalized: {} } })) }
    }),
    supervisor,
    bus: {},
    approvals: {},
    persistence: {},
    permissionModes: {},
    // `orphanUnconfirmed` 는 `finalSessionId` 가 있을 때만 도달하는 정리 지점이라(`send.ts:420`)
    // 신규 세션 케이스만 있던 동안에는 부재가 드러나지 않았다.
    pendingMessages: {
      cancelAllHeld: vi.fn(() => []),
      rollback: vi.fn(),
      orphanUnconfirmed: vi.fn(() => [])
    },
    backgroundTasks: {},
    activity: {},
    isUpdateInstallPending: () => false,
    background: { observe: vi.fn() },
    listenRelease: new Map(),
    // 0210 — resume 턴은 준비 전에 worktree 소실을 먼저 판정한다. 기본값은 '살아 있다'.
    worktrees: {
      hasManagedWorktree: () => false,
      prepare: vi.fn(),
      recoverMissingWorktree: vi.fn(async (): Promise<Recovery> => ({ kind: 'none' }))
    }
  }

  return { deps, sender, supervisor, turn }
}

// 0215 VP-14 (SD-03 ↔ AT-14 · §10 EP-15) — haiku + `auto_classified` 는 main 에서도 보정된다.
//
// **두 지점이 같은 값을 읽는가**가 계약이다. controller 기록(`send.ts` 세션 SSOT 동기화)과
// TurnRequest 조립이 각각 `payload.permissionMode` 를 따로 읽으면 한쪽만 고쳐졌을 때
// "controller 는 편집 자동 수락, SDK 세션은 auto" 가 된다.
describe('handleChatSend — 지원하지 않는 권한 모드 보정 (AT-14)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.sessionMeta.value = null
    mocks.resolvedModel.value = undefined
    mocks.permissionModel.value = undefined
    mocks.agentKind.value = 'code'
    vi.mocked(normalizeAttachments).mockResolvedValue({
      attachmentTexts: [],
      attachmentImages: []
    })
    vi.mocked(enqueueTurnPrompt).mockReturnValue({
      preludes: [],
      mainBatch: { text: 'work', uuid: 'batch-1', ids: ['req-1'], createdAt: 1 },
      initialBatches: []
    })
  })

  const run = async (
    model: string | undefined,
    permissionMode: 'auto_classified' | 'plan' | undefined
  ): Promise<{
    setMode: (sessionId: string, mode: NormalizedPermissionMode) => void
    requestMode: unknown
    planApprovalMode: unknown
  }> => {
    const harness = makeHarness('session-1')
    let currentMode: NormalizedPermissionMode = 'default'
    const setMode = vi.fn((_sessionId: string, mode: NormalizedPermissionMode) => {
      currentMode = mode
    })
    harness.deps.permissionModes = { setMode, getCurrentMode: () => currentMode } as never
    mocks.resolvedModel.value = model
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
      extensions: { skills: [], hooks: { normalized: {} } }
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      sessionId: 'session-1',
      text: 'work',
      permissionMode,
      attachmentViews: []
    })
    const call = mocks.buildTurnRequest.mock.calls.at(-1)
    return {
      setMode,
      requestMode: (call?.[1] as { permissionMode?: unknown })?.permissionMode,
      planApprovalMode: (call?.[1] as { planApprovalMode?: unknown })?.planApprovalMode
    }
  }

  it('Work uses manual fallback and plan approval target even without a payload mode', async () => {
    mocks.agentKind.value = 'work'
    const result = await run('claude-sonnet-4-5', undefined)
    expect(result.requestMode).toBe('default')
    expect(result.planApprovalMode).toBe('default')
    expect(mocks.sendChatEvent).toHaveBeenCalledWith(expect.anything(), {
      type: 'session.updated',
      sessionId: 'session-1',
      patch: { permissionMode: 'default' }
    })
  })

  it('0249 VP-37 — 새 SDK init 보고를 실제 send의 세션 확정 후 controller와 renderer에 반영한다', async () => {
    const harness = makeHarness()
    const permissionModes = new PermissionModeController('default')
    harness.deps.permissionModes = permissionModes as never
    mocks.resolvedModel.value = 'claude-sonnet-4-6'
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    vi.mocked(runTurnWithContinuations).mockImplementationOnce(async () => {
      const fields = mocks.buildTurnRequest.mock.calls.at(-1)![1] as {
        onPermissionModeChanged: (sessionId: string, mode: NormalizedPermissionMode) => void
      }
      fields.onPermissionModeChanged('created', 'plan')
      expect(permissionModes.getCurrentMode('created')).toBe('default')
      expect(mocks.sendChatEvent).not.toHaveBeenCalledWith(expect.anything(), {
        type: 'session.updated',
        sessionId: 'created',
        patch: { permissionMode: 'plan' }
      })
      harness.turn.dbSessionId = 'created'
      const confirmed = harness.turn as typeof harness.turn & {
        onSessionConfirmed: (sessionId: string) => void
      }
      confirmed.onSessionConfirmed('created')
      expect(permissionModes.getCurrentMode('created')).toBe('plan')
      expect(mocks.sendChatEvent).toHaveBeenLastCalledWith(harness.sender, {
        type: 'session.updated',
        sessionId: 'created',
        patch: { permissionMode: 'plan' }
      })
    })
    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      permissionMode: 'accept_edits',
      attachmentViews: []
    })
  })
  it('Work restores hidden plan mode to manual; Code approval keeps accept_edits', async () => {
    mocks.agentKind.value = 'work'
    expect((await run('claude-sonnet-4-6', 'plan')).requestMode).toBe('default')
    mocks.agentKind.value = 'code'
    expect((await run('claude-sonnet-4-6', 'plan')).planApprovalMode).toBe('accept_edits')
  })
  it('automatic continuation rechecks the current selection and actual resolved model', async () => {
    mocks.agentKind.value = 'work'
    mocks.permissionModel.value = 'claude-sonnet-5-5'
    const { setMode } = await run('claude-sonnet-4-6', 'auto_classified')
    const next = vi.mocked(runTurnWithContinuations).mock.calls.at(-1)![0].prepareContinuation
    vi.mocked(prepareAutomaticContinuation).mockResolvedValue({
      model: 'claude-sonnet-4-5',
      extensions: { skills: [], hooks: { normalized: {} } },
      prepared: { envFingerprint: 'fresh', runtimeEnvFingerprint: 'fresh' },
      shouldRespawn: true
    })
    expect((await next('session-1')).permissionMode).toBe('default')
    expect(setMode).toHaveBeenLastCalledWith('session-1', 'default')
    setMode('session-1', 'bypass')
    expect((await next('session-1')).permissionMode).toBe('bypass')
    expect(prepareAutomaticContinuation).toHaveBeenLastCalledWith(
      expect.objectContaining({ fallbackPermissionModel: 'claude-sonnet-5-5' })
    )
    vi.mocked(prepareAutomaticContinuation).mockResolvedValue({
      model: 'haiku',
      permissionModel: 'claude-haiku-5-5',
      extensions: { skills: [], hooks: { normalized: {} } },
      prepared: { envFingerprint: 'fresh', runtimeEnvFingerprint: 'fresh' },
      shouldRespawn: true
    })
    setMode('session-1', 'auto_classified')
    expect((await next('session-1')).permissionMode).toBe('auto_classified')
    vi.mocked(prepareAutomaticContinuation).mockResolvedValue({
      model: 'claude-sonnet-5-5',
      extensions: { skills: [], hooks: { normalized: {} } },
      prepared: { envFingerprint: 'fresh', runtimeEnvFingerprint: 'fresh' },
      shouldRespawn: true
    })
    expect((await next('session-1')).permissionMode).toBe('auto_classified')
  })
  it('haiku 면 두 지점이 모두 accept_edits 를 읽는다', async () => {
    const { setMode, requestMode } = await run('claude-haiku-4-5', 'auto_classified')
    expect(setMode).toHaveBeenCalledWith('session-1', 'accept_edits')
    expect(requestMode).toBe('accept_edits')
  })

  it('비-haiku 는 두 지점이 모두 원래 모드를 읽는다 — 양성 짝', async () => {
    const { setMode, requestMode } = await run('claude-sonnet-4-6', 'auto_classified')
    expect(setMode).toHaveBeenCalledWith('session-1', 'auto_classified')
    expect(requestMode).toBe('auto_classified')
  })

  it('auto 가 아닌 모드는 haiku 에서도 그대로다', async () => {
    const { setMode, requestMode } = await run('claude-haiku-4-5', 'plan')
    expect(setMode).toHaveBeenCalledWith('session-1', 'plan')
    expect(requestMode).toBe('plan')
  })

  it('r4 모델 미해석은 자동을 강등한다', async () => {
    const { setMode, requestMode } = await run(undefined, 'auto_classified')
    expect(setMode).toHaveBeenCalledWith('session-1', 'accept_edits')
    expect(requestMode).toBe('accept_edits')
  })

  it.each(['medium', undefined] as const)(
    '0246 AC9 — carries effort %s into TurnRequest',
    async (effort) => {
      const harness = makeHarness('session-1')
      harness.deps.permissionModes = {
        setMode: vi.fn(),
        getCurrentMode: () => 'default'
      } as never
      mocks.acquireTurnRuntime.mockResolvedValue({
        ok: true,
        runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
        extensions: { skills: [], hooks: { normalized: {} } }
      })
      await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
        sessionId: 'session-1',
        text: 'work',
        attachmentViews: [],
        ...(effort ? { effort } : {})
      })
      const request = mocks.buildTurnRequest.mock.calls.at(-1)?.[1]
      expect(request).toBeDefined()
      if (effort) expect(request).toHaveProperty('effort', effort)
      else expect(request).not.toHaveProperty('effort')
    }
  )
})

describe('0304 resolved send', () => {
  afterEach(() => vi.restoreAllMocks())
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.sessionMeta.value = null
    mocks.agentKind.value = 'code'
    mocks.permissionModel.value = undefined
  })
  it('records resolved model before runtime and carries separate alias evidence', async () => {
    const sentAt = 1_794_326_400_123
    vi.spyOn(Date, 'now').mockReturnValue(sentAt)
    const h = makeHarness('session-1')
    mocks.sessionMeta.value = { cwd: null, project_id: null, provider_key: 'pk-a' }
    mocks.resolvedModel.value = 'haiku'
    mocks.permissionModel.value = 'claude-haiku-5-5'
    const setMode = vi.fn()
    h.deps.permissionModes = { setMode, getCurrentMode: () => 'auto_classified' } as never
    mocks.acquireTurnRuntime.mockImplementationOnce(async () => {
      expect(h.deps.ctx.db.updateSessionProviderKey).toHaveBeenCalledExactlyOnceWith(
        'session-1',
        'pk-b',
        sentAt,
        'haiku'
      )
      return {
        ok: true,
        runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
        extensions: { skills: [], hooks: { normalized: {} } }
      }
    })
    await handleChatSend(h.deps as never, { sender: h.sender } as never, {
      sessionId: 'session-1',
      text: 'work',
      modelFamily: 'selected-family',
      permissionMode: 'auto_classified',
      attachmentViews: []
    })
    expect(mocks.acquireTurnRuntime).toHaveBeenCalledTimes(1)
    expect(mocks.buildTurnRequest.mock.calls.at(-1)?.[1]).toMatchObject({
      model: 'haiku',
      permissionModel: 'claude-haiku-5-5',
      permissionMode: 'auto_classified'
    })
    expect(h.deps.ctx.db.updateSessionProviderKey).toHaveBeenCalledTimes(1)
    expect(setMode).toHaveBeenCalledWith('session-1', 'auto_classified')
    expect(mocks.sendChatEvent).toHaveBeenCalledWith(h.sender, {
      type: 'session.updated',
      sessionId: 'session-1',
      patch: { permissionMode: 'auto_classified' }
    })
  })
})

it.each(['new', 'no-model', 'resolution-failed'] as const)(
  '0304 does not record %s',
  async (reason) => {
    vi.clearAllMocks()
    mocks.resolvedModel.value = reason === 'no-model' ? undefined : 'haiku'
    mocks.permissionModel.value = undefined
    const h = makeHarness(reason === 'new' ? undefined : 'session-1')
    mocks.acquireTurnRuntime.mockResolvedValueOnce({
      ok: false,
      error: { category: 'stream_error', message: 'stop', retryable: false }
    })
    if (reason === 'resolution-failed')
      vi.mocked(resolveTurn).mockResolvedValueOnce({
        ok: false,
        error: { category: 'stream_error', message: 'resolution failed', retryable: false }
      })
    await handleChatSend(h.deps as never, { sender: h.sender } as never, {
      ...(reason === 'new' ? {} : { sessionId: 'session-1' }),
      text: 'work',
      attachmentViews: []
    })
    expect(h.deps.ctx.db.updateSessionProviderKey).not.toHaveBeenCalled()
    expect(mocks.acquireTurnRuntime).toHaveBeenCalledTimes(reason === 'resolution-failed' ? 0 : 1)
  }
)

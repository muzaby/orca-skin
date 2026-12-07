import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import type { DiffRequirementAnchor } from '../../../shared/ipc'

const mocks = vi.hoisted(() => ({
  acquireTurnRuntime: vi.fn(),
  buildTurnContext: vi.fn(),
  buildTurnRequest: vi.fn((...args: [unknown, unknown]) => ({ args })),
  sendChatEvent: vi.fn(),
  startNew: vi.fn(),
  startResume: vi.fn(),
  release: vi.fn(),
  // resume 턴의 세션행. `null` 이면 신규 세션 축이다. 0210 은 이 값이 `payload.cwd` 와 **다를 때**
  // 어느 쪽을 읽는지가 계약이라, 두 출처가 같은 값이면 그 계약을 구별할 수 없다.
  sessionMeta: {
    value: null as { cwd: string | null; project_id: string | null; provider_key: null } | null
  }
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
      continuitySource: payload.forkFrom ?? payload.handoffFrom ?? null,
      continuityMeta: null,
      continuityLang: 'ko',
      resolved: {
        prepared: { providerSettings: { snapshot: true }, env: { SNAPSHOT: 'yes' } }
      },
      sessionMeta: mocks.sessionMeta.value,
      boundProjectId: payload.projectId ?? null,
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
import { normalizeAttachments } from '../../../node/features/chat/attachments'
import { enqueueTurnPrompt } from './enqueue'
import { runTurnWithContinuations } from './post-turn'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import type { TurnRequest } from '../../adapters/common/turn'
import { withDataPort } from '../../../data/app/data-host/data-port.testfixture'

const requirement = (overrides: Partial<DiffRequirementAnchor> = {}): DiffRequirementAnchor => ({
  sessionId: 'session-1',
  baselineCommit: '3486398aecbc2b97e42d3dba1aae8d13b18d186c',
  filePath: 'app/src/agent/adapters/claude/adapter.ts',
  oldLine: 10,
  newLine: 14,
  hunkHeader: '@@ -10,2 +14,3 @@',
  contextBefore: ['before'],
  contextAfter: ['after'],
  comment: '요구사항',
  createdAt: 1_725_000_000_000,
  ...overrides
})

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
    abortContinuation: undefined as 'reception' | 'send-now' | undefined,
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
        ensurePathProject: vi.fn((row) => ({ ...row, cwd_key: row.cwdKey })),
        getSessionById: () => ({
          cwd: null,
          project_id: null,
          ...mocks.sessionMeta.value,
          agent_kind: 'code'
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
      extensions: { build: vi.fn(() => ({ skills: [], hooks: { normalized: {} } })) }
    }),
    supervisor,
    bus: {},
    approvals: {},
    persistence: {},
    permissionModes: { setMode: vi.fn() },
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
      hasManagedWorktree: vi.fn(() => false),
      prepare: vi.fn(),
      recoverMissingWorktree: vi.fn(async (): Promise<Recovery> => ({ kind: 'none' }))
    }
  }

  return { deps, sender, supervisor, turn }
}

describe('handleChatSend worktree production wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.sessionMeta.value = null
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

  it('확장 준비 await 중 취소한 최초 입력만 복원하고 이후 held 입력과 예약 수신을 보존한다', async () => {
    const harness = makeHarness('session-1')
    const queue = new PendingMessageQueue()
    const actualEnqueue = await vi.importActual<typeof import('./enqueue')>('./enqueue')
    vi.mocked(enqueueTurnPrompt).mockImplementationOnce(actualEnqueue.enqueueTurnPrompt)
    const runtime = { close: vi.fn(), channelAlive: true, hasSchedules: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    harness.deps.ctx.ensureExtensionsDeployedForTurn.mockImplementationOnce(async () => {
      // chatCancel의 응답만 중단하는 결과. 이미 submitting인 initial은 cancelAllHeld 대상이 아니다.
      harness.turn.controller.abort()
      harness.turn.abortContinuation = 'reception'
      queue.enqueue('new:1', { text: 'after stop' }, 2, 'later')
    })
    vi.mocked(runTurnWithContinuations).mockImplementationOnce(async () => {
      expect(queue.pending('new:1').map((item) => item.id)).toEqual(['later'])
      expect(queue.counts('new:1')).toMatchObject({ queuedCount: 1, deliveryPendingCount: 0 })
      expect(mocks.sendChatEvent).toHaveBeenCalledWith(harness.sender, {
        type: 'message.cancelled',
        sessionId: 'session-1',
        ids: ['cancelled']
      })
    })
    await handleChatSend(
      { ...harness.deps, pendingMessages: queue } as never,
      { sender: harness.sender } as never,
      {
        sessionId: 'session-1',
        text: 'cancel me',
        clientRequestId: 'cancelled',
        attachmentViews: []
      }
    )
    expect(runTurnWithContinuations).toHaveBeenCalledOnce()
    expect(queue.pending('new:1').map((item) => item.id)).toEqual(['later'])
    expect(runtime.close).not.toHaveBeenCalled()
    expect(mocks.sendChatEvent.mock.calls.map(([, event]) => event)).not.toContainEqual(
      expect.objectContaining({ type: 'error' })
    )
  })

  it('예약 뒤 준비가 실패하면 그 입력이 대기열에 예약으로도 대기로도 남지 않는다', async () => {
    const harness = makeHarness()
    const queue = new PendingMessageQueue()
    const actualEnqueue = await vi.importActual<typeof import('./enqueue')>('./enqueue')
    vi.mocked(enqueueTurnPrompt).mockImplementationOnce(actualEnqueue.enqueueTurnPrompt)
    const runtime = { close: vi.fn(), channelAlive: true, hasSchedules: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    harness.deps.ctx.ensureExtensionsDeployedForTurn.mockRejectedValueOnce(new Error('deploy'))
    await handleChatSend(
      { ...harness.deps, pendingMessages: queue } as never,
      { sender: harness.sender } as never,
      { text: 'fail me', clientRequestId: 'failed', attachmentViews: [] }
    )
    expect(runTurnWithContinuations).not.toHaveBeenCalled()
    expect(queue.counts('new:1')).toMatchObject({ queuedCount: 0, deliveryPendingCount: 0 })
    expect(mocks.sendChatEvent.mock.calls.map(([, event]) => event)).toContainEqual(
      expect.objectContaining({ type: 'error' })
    )
    expect(runtime.close).toHaveBeenCalledOnce()
  })

  it('준비 완료 전에는 context/runtime을 만들지 않고 managed cwd와 extraDirs를 runtime까지 전달한다', async () => {
    const harness = makeHarness()
    let finish!: (value: { kind: 'managed'; worktreeId: string; executionCwd: string }) => void
    harness.deps.worktrees.prepare.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    mocks.acquireTurnRuntime.mockResolvedValue({ ok: false, runtime: { close: vi.fn() } })

    const result = handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      worktreeIsolation: true,
      extraDirs: ['/shared'],
      attachmentViews: []
    })
    await vi.waitFor(() => expect(harness.deps.worktrees.prepare).toHaveBeenCalledOnce())

    expect(mocks.buildTurnContext).not.toHaveBeenCalled()
    expect(harness.deps.ctx.db.ensurePathProject).not.toHaveBeenCalled()
    expect(mocks.acquireTurnRuntime).not.toHaveBeenCalled()

    finish({ kind: 'managed', worktreeId: 'w1', executionCwd: '/managed/repo' })
    await result

    expect(harness.deps.ctx.db.ensurePathProject).toHaveBeenCalledWith(
      expect.objectContaining({ cwd: '/source/repo', name: 'repo' })
    )
    const projectId = harness.deps.ctx.db.ensurePathProject.mock.results[0]?.value.id
    expect(mocks.buildTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({ boundProjectId: projectId })
    )
    mocks.buildTurnContext.mock.calls[0]?.[0].onSessionConfirmed('confirmed')
    expect(mocks.sendChatEvent).toHaveBeenCalledWith(harness.sender, {
      type: 'session.updated',
      sessionId: 'confirmed',
      patch: { projectId, projectCreated: true }
    })
    mocks.sendChatEvent.mockClear()
    mocks.buildTurnContext.mock.calls[0]?.[0].onSessionConfirmed('confirmed')
    expect(mocks.sendChatEvent).toHaveBeenCalledWith(harness.sender, {
      type: 'session.updated',
      sessionId: 'confirmed',
      patch: { projectId }
    })

    expect(mocks.buildTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({
        titleSettings: { snapshot: true },
        titleEnv: { SNAPSHOT: 'yes' },
        payload: expect.objectContaining({ cwd: '/managed/repo', extraDirs: ['/shared'] })
      })
    )
    expect(mocks.acquireTurnRuntime).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ cwd: '/managed/repo', extraDirs: ['/shared'] }),
      expect.anything()
    )
  })

  it.each([
    ['forkFrom', false],
    ['forkFrom', true],
    ['handoffFrom', false],
    ['handoffFrom', true]
  ] as const)(
    'uses the native source for %s and the display parent for lineage (recovered=%s)',
    async (relation, recovered) => {
      const harness = makeHarness()
      const parentId = 'source-session'
      const nativeId = '43580eab-f05f-4bae-8c92-fd5ed339178e'
      const row = recovered
        ? {
            native_id: nativeId,
            archive_json: '[]',
            local_frontier: 0,
            fresh_start: 1,
            accepted: 1,
            prompt_id: null,
            prompt_text: null
          }
        : undefined
      const { buildTurnContext } =
        await vi.importActual<typeof import('./turn-context')>('./turn-context')
      const { buildTurnRequest } =
        await vi.importActual<typeof import('./turn-request')>('./turn-request')
      mocks.buildTurnContext.mockImplementationOnce(buildTurnContext)
      mocks.buildTurnRequest.mockImplementationOnce(buildTurnRequest as never)
      const readRecovery = vi.fn(() => row)
      Object.assign(harness.deps.ctx.db, { nativeHistory: { recovery: readRecovery } })
      mocks.acquireTurnRuntime.mockResolvedValue({
        ok: true,
        runtime: { close: vi.fn(), markAborted: vi.fn() },
        extensions: { skills: [], hooks: { normalized: {} } }
      })
      await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
        text: 'continue',
        [relation]: parentId,
        cwd: '/source/repo',
        attachmentViews: []
      })
      expect(
        mocks.sendChatEvent.mock.calls.map(([, e]) => e.error?.stack ?? e.error).filter(Boolean)
      ).toEqual([])
      expect(readRecovery).toHaveBeenCalledWith(parentId)
      const flow = vi.mocked(runTurnWithContinuations).mock.calls.at(-1)!
      expect(flow[1].lineage).toEqual({
        parentSessionId: parentId,
        relation: relation === 'forkFrom' ? 'fork' : 'handoff'
      })
      expect(flow[2].forkFrom).toBe(recovered ? nativeId : parentId)
    }
  )

  it.each(['forkFrom', 'handoffFrom'])(
    'keeps the source project for %s from an isolated cwd',
    async (relation) => {
      const harness = makeHarness()
      mocks.acquireTurnRuntime.mockResolvedValue({ ok: false, runtime: { close: vi.fn() } })
      await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
        text: 'continue',
        [relation]: 'source-session',
        projectId: 'original-project',
        cwd: '/managed/repo',
        attachmentViews: []
      })
      expect(harness.deps.ctx.db.ensurePathProject).not.toHaveBeenCalled()
      mocks.buildTurnContext.mock.calls[0]?.[0].onSessionConfirmed('continued')
      expect(mocks.sendChatEvent).toHaveBeenCalledWith(harness.sender, {
        type: 'session.updated',
        sessionId: 'continued',
        patch: { projectId: 'original-project' }
      })
      expect(mocks.buildTurnContext).toHaveBeenCalledWith(
        expect.objectContaining({
          boundProjectId: 'original-project',
          payload: expect.objectContaining({ cwd: '/managed/repo' })
        })
      )
    }
  )

  it('does not announce an existing path project as newly created', async () => {
    const harness = makeHarness()
    harness.deps.ctx.db.ensurePathProject.mockReturnValue({ id: 'existing-project' })
    mocks.acquireTurnRuntime.mockResolvedValue({ ok: false, runtime: { close: vi.fn() } })
    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      cwd: '/source/repo',
      attachmentViews: []
    })
    mocks.buildTurnContext.mock.calls[0]?.[0].onSessionConfirmed('confirmed')
    expect(mocks.sendChatEvent).toHaveBeenCalledWith(harness.sender, {
      type: 'session.updated',
      sessionId: 'confirmed',
      patch: { projectId: 'existing-project' }
    })
  })

  it('managed cwd와 extraDirs가 TurnRequest 조립까지 그대로 간다', async () => {
    const harness = makeHarness()
    harness.deps.worktrees.prepare.mockResolvedValue({
      kind: 'managed',
      worktreeId: 'w1',
      executionCwd: '/managed/repo'
    })
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      worktreeIsolation: true,
      extraDirs: ['/shared'],
      attachmentViews: []
    })

    // EP-08 3번째 좌표 — 여기서 source cwd 로 되돌아가면 worktree 는 만들어지고 Agent 는
    // 원본 checkout 에서 돈다. buildTurnContext 단언만으로는 이 홉이 잡히지 않는다.
    expect(mocks.buildTurnRequest).toHaveBeenCalledOnce()
    expect(mocks.buildTurnRequest.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ cwd: '/managed/repo', extraDirs: ['/shared'] })
    )
    const leaseController = harness.supervisor.acquireChain.mock.results[0].value.lease.controller
    const request = mocks.buildTurnRequest.mock.calls[0]?.[1] as Partial<TurnRequest> | undefined
    expect(request?.signal).toBe(harness.turn.controller.signal)
    expect(harness.turn.controller).not.toBe(leaseController)
    harness.turn.controller.abort()
    expect(leaseController.signal.aborted).toBe(false)
  })

  it('실행 중 턴을 시작한 창의 참조가 닫히면 런타임을 한 번 중단 표시하고 턴을 중단한다 (0324 AC49)', async () => {
    const harness = makeHarness()
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    let finish!: () => void
    vi.mocked(runTurnWithContinuations).mockImplementationOnce(
      () => new Promise<undefined>((resolve) => (finish = () => resolve(undefined)))
    )
    const running = handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      attachmentViews: []
    })
    await vi.waitFor(() => expect(runTurnWithContinuations).toHaveBeenCalledOnce())
    // 창 감시가 중단하는 것은 그 실행 체인의 lease 다.
    const leaseController: AbortController =
      harness.supervisor.acquireChain.mock.results[0].value.lease.controller
    const abort = vi.spyOn(leaseController, 'abort')
    // 턴이 도는 동안에는 손대지 않는다.
    expect(runtime.markAborted).not.toHaveBeenCalled()
    expect(leaseController.signal.aborted).toBe(false)

    harness.sender.close()

    expect(runtime.markAborted.mock.calls).toEqual([['user_cancelled']])
    expect(abort).toHaveBeenCalledOnce()
    expect(leaseController.signal.aborted).toBe(true)
    finish()
    await running
    // 끝난 턴은 창 감시를 푼다.
    expect(harness.sender.watchers()).toBe(0)
  })

  it('requirements 가 직접 send 에서 TurnRequest 조립까지 그대로 간다', async () => {
    const harness = makeHarness()
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    const requirements = [requirement()]
    vi.mocked(enqueueTurnPrompt).mockReturnValue({
      preludes: [],
      mainBatch: {
        text: 'work',
        uuid: 'batch-1',
        ids: ['req-1'],
        createdAt: 1,
        requirements
      },
      initialBatches: []
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      requirements,
      attachmentViews: []
    })

    expect(mocks.buildTurnRequest).toHaveBeenCalledOnce()
    expect(mocks.buildTurnRequest.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ requirements })
    )
  })

  it('turn-open 병합 배치가 prior held 구조 payload까지 TurnRequest에 실어 보낸다', async () => {
    const harness = makeHarness()
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    const heldText = { id: 't-held', name: 'held.txt', text: 'A' } as never
    const currentText = { id: 't-current', name: 'current.txt', text: 'B' } as never
    const heldImage = { id: 'i-held', name: 'held.png', data: 'AAA' } as never
    const currentImage = { id: 'i-current', name: 'current.png', data: 'BBB' } as never
    const r1 = requirement({ filePath: 'a.ts', comment: 'A requirement' })
    const r2 = requirement({ filePath: 'b.ts', comment: 'B requirement' })

    vi.mocked(normalizeAttachments).mockResolvedValue({
      attachmentTexts: [currentText],
      attachmentImages: [currentImage]
    })
    vi.mocked(enqueueTurnPrompt).mockReturnValue({
      preludes: [],
      mainBatch: {
        text: 'held\n\ncurrent',
        uuid: 'batch-merged',
        ids: ['held-1', 'current-1'],
        createdAt: 1,
        attachmentTexts: [heldText, currentText],
        attachmentImages: [heldImage, currentImage],
        requirements: [r1, r2]
      },
      initialBatches: []
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'current',
      requirements: [r2],
      attachmentViews: []
    })

    expect(mocks.buildTurnRequest).toHaveBeenCalledOnce()
    expect(mocks.buildTurnRequest.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        text: 'held\n\ncurrent',
        promptUuid: 'batch-merged',
        attachmentTexts: [heldText, currentText],
        attachmentImages: [heldImage, currentImage],
        requirements: [r1, r2]
      })
    )
  })

  it('turn이 계승한 extraDirs를 TurnRequest가 payload 대신 그대로 쓴다', async () => {
    const harness = makeHarness()
    harness.deps.worktrees.prepare.mockResolvedValue({
      kind: 'managed',
      worktreeId: 'w1',
      executionCwd: '/managed/repo'
    })
    // resume·continuity 는 payload 에 없는 참조 경로를 세션 메타에서 계승한다. 두 출처가
    // 같은 값이면 "어느 쪽을 읽는가" 를 구별할 수 없으므로 여기서만 갈라 둔다.
    mocks.buildTurnContext.mockImplementation((input) => ({
      controller: input.controller,
      cwd: input.payload.cwd,
      extraDirs: ['/inherited'],
      queueKey: 'new:1',
      dbSessionId: null
    }))
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      worktreeIsolation: true,
      attachmentViews: []
    })

    expect(mocks.buildTurnRequest.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ cwd: '/managed/repo', extraDirs: ['/inherited'] })
    )
  })

  it('준비가 거부되면 context·runtime·TurnRequest를 하나도 만들지 않는다', async () => {
    const harness = makeHarness()
    harness.deps.worktrees.prepare.mockResolvedValue({
      kind: 'rejected',
      reason: 'dirty',
      message: '커밋되지 않은 변경이 있습니다.'
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      worktreeIsolation: true,
      extraDirs: ['/shared'],
      attachmentViews: []
    })

    expect(mocks.buildTurnContext).not.toHaveBeenCalled()
    expect(mocks.acquireTurnRuntime).not.toHaveBeenCalled()
    expect(mocks.buildTurnRequest).not.toHaveBeenCalled()
    expect(mocks.startNew).not.toHaveBeenCalled()
    expect(mocks.sendChatEvent).toHaveBeenCalledWith(
      harness.sender,
      expect.objectContaining({ type: 'error' })
    )
  })

  it('격리 준비가 거부돼도 다음 비격리 send 는 그대로 진행한다 (AC14)', async () => {
    const rejected = makeHarness()
    rejected.deps.worktrees.prepare.mockResolvedValue({
      kind: 'rejected',
      reason: 'not-repo',
      message: 'Git 저장소가 아닙니다.'
    })
    await handleChatSend(rejected.deps as never, { sender: rejected.sender } as never, {
      text: 'work',
      worktreeIsolation: true,
      attachmentViews: []
    })
    expect(mocks.buildTurnRequest).not.toHaveBeenCalled()

    // 같은 앱에서 이어지는 다음 턴 — 격리를 끄면 준비를 부르지도 않고 끝까지 간다.
    const next = makeHarness()
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    await handleChatSend(next.deps as never, { sender: next.sender } as never, {
      text: 'plain',
      attachmentViews: []
    })

    expect(next.deps.worktrees.prepare).not.toHaveBeenCalled()
    expect(mocks.buildTurnRequest).toHaveBeenCalledOnce()
    expect(mocks.buildTurnRequest.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ cwd: '/source/repo' })
    )
  })

  it('runtime 인출 뒤 확보가 실패해도 그 핸들을 닫는다', async () => {
    const harness = makeHarness()
    harness.deps.worktrees.prepare.mockResolvedValue({
      kind: 'managed',
      worktreeId: 'w1',
      executionCwd: '/managed/repo'
    })
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    // 실제 acquireTurnRuntime 과 같은 형상 — 인출 즉시 공개하고 그 뒤에서 실패한다.
    mocks.acquireTurnRuntime.mockImplementation(
      async (deps: { onRuntimeAcquired?: (r: unknown) => void }) => {
        deps.onRuntimeAcquired?.(runtime)
        throw new Error('extensions unavailable')
      }
    )

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      worktreeIsolation: true,
      extraDirs: ['/shared'],
      attachmentViews: []
    })

    expect(runtime.close).toHaveBeenCalledOnce()
    expect(mocks.release).toHaveBeenCalledOnce()
  })

  it.each(['assemble', 'execute'] as const)(
    '%s 실패 뒤 owner listener와 turn/runtime/lease를 모두 회수한다',
    async (phase) => {
      const harness = makeHarness('session-1')
      const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
      mocks.acquireTurnRuntime.mockResolvedValue({
        ok: true,
        runtime,
        extensions: { skills: [], hooks: { normalized: {} } }
      })
      // 실패 지점의 감시 수 — 준비 감시는 풀리고 owner 감시 하나만 걸려 있어야 한다. 핸들러가
      // 오류를 잡으므로 값을 꺼내 두고 끝난 뒤 단언한다.
      let watchersAtFailure = -1
      const fail = (): never => {
        watchersAtFailure = harness.sender.watchers()
        throw new Error('request failed')
      }
      if (phase === 'assemble') mocks.buildTurnRequest.mockImplementationOnce(fail)
      else vi.mocked(runTurnWithContinuations).mockImplementationOnce(fail)

      await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
        sessionId: 'session-1',
        text: 'work',
        attachmentViews: []
      })

      expect(watchersAtFailure).toBe(1)
      expect(harness.sender.watchers()).toBe(0)
      expect(harness.supervisor.release).toHaveBeenCalledExactlyOnceWith(harness.turn)
      expect(harness.supervisor.releaseChain).toHaveBeenCalledExactlyOnceWith('lease-1')
      if (phase === 'assemble') {
        expect(runtime.close).toHaveBeenCalledOnce()
        expect(harness.supervisor.releaseRuntime).not.toHaveBeenCalled()
      } else {
        expect(harness.supervisor.releaseRuntime).toHaveBeenCalledExactlyOnceWith(
          'session-1',
          runtime
        )
        expect(runtime.close).not.toHaveBeenCalled()
      }
    }
  )

  it('준비 중에 창이 닫히면 체인을 중단하고 턴을 실행하지 않는다', async () => {
    const harness = makeHarness('session-1')
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    let watchersWhilePreparing = -1
    harness.deps.ctx.ensureExtensionsDeployedForTurn.mockImplementationOnce(async () => {
      watchersWhilePreparing = harness.sender.watchers()
      harness.sender.close()
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      sessionId: 'session-1',
      text: 'work',
      attachmentViews: []
    })

    expect(watchersWhilePreparing).toBe(1)
    expect(
      harness.supervisor.acquireChain.mock.results[0].value.lease.controller.signal.aborted
    ).toBe(true)
    expect(runTurnWithContinuations).not.toHaveBeenCalled()
    expect(harness.sender.watchers()).toBe(0)
  })

  it('준비 단계에서 끝난 요청도 창 감시를 남기지 않는다', async () => {
    const harness = makeHarness('session-1')
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    harness.deps.ctx.ensureExtensionsDeployedForTurn.mockImplementationOnce(async () => {
      harness.supervisor.acquireChain.mock.results[0].value.lease.controller.abort()
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      sessionId: 'session-1',
      text: 'work',
      attachmentViews: []
    })

    expect(runTurnWithContinuations).not.toHaveBeenCalled()
    expect(harness.sender.isClosed()).toBe(false)
    expect(harness.sender.watchers()).toBe(0)
  })

  it.each(['closed'] as const)(
    'owner %s는 실행을 중단하고 최종 반납 뒤 listener가 남지 않는다',
    async () => {
      const harness = makeHarness('session-1')
      const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
      mocks.acquireTurnRuntime.mockResolvedValue({
        ok: true,
        runtime,
        extensions: { skills: [], hooks: { normalized: {} } }
      })
      vi.mocked(runTurnWithContinuations).mockImplementationOnce(async () => {
        harness.sender.close()
        expect(
          harness.supervisor.acquireChain.mock.results[0].value.lease.controller.signal.aborted
        ).toBe(true)
      })

      await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
        sessionId: 'session-1',
        text: 'work',
        attachmentViews: []
      })

      expect(runtime.markAborted).toHaveBeenCalledExactlyOnceWith('user_cancelled')
      expect(harness.supervisor.releaseRuntime).toHaveBeenCalledExactlyOnceWith(
        'session-1',
        runtime
      )
      expect(harness.supervisor.releaseChain).toHaveBeenCalledOnce()
      expect(harness.sender.watchers()).toBe(0)
    }
  )

  it('정상 완료는 runtime을 idle 정책에 반납하고 owner listener를 회수한다', async () => {
    const harness = makeHarness('session-1')
    const runtime = { close: vi.fn(), channelAlive: true, markAborted: vi.fn() }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime,
      extensions: { skills: [], hooks: { normalized: {} } }
    })

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      sessionId: 'session-1',
      text: 'work',
      attachmentViews: []
    })

    expect(harness.supervisor.releaseRuntime).toHaveBeenCalledExactlyOnceWith('session-1', runtime)
    expect(harness.supervisor.release).toHaveBeenCalledExactlyOnceWith(harness.turn)
    expect(harness.supervisor.releaseChain).toHaveBeenCalledExactlyOnceWith('lease-1')
    expect(runtime.close).not.toHaveBeenCalled()
    expect(harness.sender.watchers()).toBe(0)
  })

  it.each([
    { label: 'new', sessionId: undefined },
    { label: 'resume', sessionId: 'session-1' }
  ])('runtime 확보가 실패해도 $label turn을 정확히 한 번 반납한다', async ({ sessionId }) => {
    const harness = makeHarness(sessionId)
    harness.deps.worktrees.prepare.mockResolvedValue({
      kind: 'managed',
      worktreeId: 'w1',
      executionCwd: '/managed/repo'
    })
    mocks.acquireTurnRuntime.mockRejectedValue(new Error('runtime unavailable'))

    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      worktreeIsolation: sessionId === undefined,
      ...(sessionId ? { sessionId } : {}),
      extraDirs: ['/shared'],
      attachmentViews: []
    })

    if (sessionId) {
      expect(mocks.startResume).toHaveBeenCalledOnce()
      expect(mocks.startNew).not.toHaveBeenCalled()
    } else {
      expect(mocks.startNew).toHaveBeenCalledOnce()
      expect(mocks.startResume).not.toHaveBeenCalled()
    }
    expect(mocks.release).toHaveBeenCalledOnce()
    expect(mocks.release).toHaveBeenCalledWith(harness.turn)
  })
})

// 0210 폴백의 **send 층 배선** — verify r2 D1·D2 가 연 자리다.
//
// `prepare-worktree.test.ts` 는 `prepareTurnWorktree` 안쪽(갈래 선택·통지 콜백 호출·respawn 전달)을,
// `worktree-recover.test.ts` 는 DB 두 쓰기를 잠근다. 그 둘 사이에 **send.ts 가 소유한 홉 셋**이
// 있고 r2 까지는 어느 것도 관측되지 않았다 — 지워도 스위트가 전건 green 이었다.
//
//  ① 판정 입력    `resolveTurnCwd` 로 확정한 세션행 경로 (payload.cwd 가 아니다)
//  ② 통지         `session.updated{patch.cwd}` 방출 (EP-17 세 번째 쓰기)
//  ③ 재조립 입력  `sessionMeta.cwd` 를 확정 경로로 덮기 (안 덮으면 죽은 경로가 되살아난다)
//
// 세 홉은 **세션행 cwd 와 payload.cwd 가 다를 때만** 구별된다. 하네스가 둘을 갈라 두는 이유다.
describe('handleChatSend — worktree 소실 폴백의 send 층 배선 (AC12 · AC17)', () => {
  const LOST = '/wt/repo-1234abcd/work-x'
  const SOURCE = '/source/repo'

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.sessionMeta.value = { cwd: LOST, project_id: null, provider_key: null }
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
      extensions: { skills: [], hooks: { normalized: {} } }
    })
  })

  async function resumeSend(
    harness: ReturnType<typeof makeHarness>,
    recovery: Recovery
  ): Promise<void> {
    harness.deps.worktrees.recoverMissingWorktree.mockResolvedValue(recovery)
    await handleChatSend(harness.deps as never, { sender: harness.sender } as never, {
      text: 'work',
      sessionId: 'session-1',
      // 세션행과 **다른** 값을 일부러 싣는다. 이 값을 읽는 구현은 소실을 지나친다.
      cwd: '/payload/elsewhere',
      attachmentViews: []
    })
  }

  it('① 소실 판정 입력이 세션행이 잠근 실행 경로다 — payload.cwd 가 아니다', async () => {
    const harness = makeHarness('session-1')

    await resumeSend(harness, { kind: 'recovered', executionCwd: SOURCE, lostWorktreeRoot: LOST })

    expect(harness.deps.worktrees.recoverMissingWorktree).toHaveBeenCalledWith({
      sessionId: 'session-1',
      executionCwd: LOST
    })
  })

  it('② 폴백이 session.updated 로 화면까지 나간다 — DB 두 쓰기 뒤의 세 번째 쓰기다', async () => {
    const harness = makeHarness('session-1')

    await resumeSend(harness, { kind: 'recovered', executionCwd: SOURCE, lostWorktreeRoot: LOST })

    expect(mocks.sendChatEvent).toHaveBeenCalledWith(harness.sender, {
      type: 'session.updated',
      sessionId: 'session-1',
      patch: { cwd: SOURCE, worktree: null }
    })
    // 폴백은 오류가 아니다 — 같은 턴에서 error 이벤트가 나가면 화면이 두 말을 한다(AC13).
    for (const [, event] of mocks.sendChatEvent.mock.calls as Array<[unknown, { type: string }]>)
      expect(event.type).not.toBe('error')
  })

  it('③ 재조립이 확정 경로를 쓴다 — 세션행 사본을 덮지 않으면 죽은 경로가 되살아난다', async () => {
    const harness = makeHarness('session-1')

    await resumeSend(harness, { kind: 'recovered', executionCwd: SOURCE, lostWorktreeRoot: LOST })

    // `buildTurnContext` 의 `resolveTurnCwd` 는 resume 에서 세션행을 우선한다. 사본이 옛 경로면
    // 조립 결과가 다시 LOST 가 되고, 그 값이 그대로 spawn 인자가 된다.
    expect(mocks.buildTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({ sessionMeta: expect.objectContaining({ cwd: SOURCE }) })
    )
    expect(mocks.buildTurnRequest.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ cwd: SOURCE })
    )
  })

  it('폴백 사실이 runtime 확보까지 간다 — 살아 있는 채널을 내리는 유일한 신호다 (AC14)', async () => {
    const harness = makeHarness('session-1')

    await resumeSend(harness, { kind: 'recovered', executionCwd: SOURCE, lostWorktreeRoot: LOST })

    expect(mocks.acquireTurnRuntime).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ executionCwdRecovered: true })
    )
  })

  it('worktree 가 살아 있으면 경로 폴백을 통지하지 않고 세션행 경로를 그대로 쓴다 (AC19)', async () => {
    const harness = makeHarness('session-1')

    await resumeSend(harness, { kind: 'none' })

    // 모든 send의 권한 정착 알림은 허용하되 경로 폴백/오류 이벤트가 섞이면 실패한다.
    expect(mocks.sendChatEvent.mock.calls.map(([, event]) => event)).toEqual([
      { type: 'session.updated', sessionId: 'session-1', patch: { permissionMode: 'accept_edits' } }
    ])
    expect(mocks.buildTurnContext).toHaveBeenCalledWith(
      expect.objectContaining({ sessionMeta: expect.objectContaining({ cwd: LOST }) })
    )
    expect(mocks.acquireTurnRuntime).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ executionCwdRecovered: false })
    )
  })

  it('원본까지 사라지면 오류로 접고 턴을 만들지 않는다', async () => {
    const harness = makeHarness('session-1')

    await resumeSend(harness, { kind: 'unrecoverable', lostWorktreeRoot: LOST })

    expect(mocks.buildTurnContext).not.toHaveBeenCalled()
    expect(mocks.buildTurnRequest).not.toHaveBeenCalled()
    expect(mocks.sendChatEvent).toHaveBeenCalledWith(
      harness.sender,
      expect.objectContaining({ type: 'error' })
    )
  })
})

it.each(['new-isolated', 'new-plain', 'resume-isolated', 'resume-recovered'] as const)(
  'E3 concurrency accounting project follows prepared isolation: %s',
  async (kind) => {
    vi.clearAllMocks()
    const resumed = kind.startsWith('resume')
    mocks.sessionMeta.value = resumed
      ? { cwd: '/source/repo', project_id: 'p1', provider_key: null }
      : null
    const h = makeHarness(resumed ? 'session-1' : undefined)
    h.deps.ctx.db.ensurePathProject.mockImplementation((row) => ({
      ...row,
      id: 'p1',
      cwd_key: row.cwdKey
    }))
    h.deps.worktrees.hasManagedWorktree.mockReturnValue(kind === 'resume-isolated')
    h.deps.worktrees.prepare.mockResolvedValue({
      kind: 'managed',
      worktreeId: 'w1',
      executionCwd: '/managed/repo',
      baseOid: 'a'.repeat(40),
      baseRef: 'main',
      display: { sourceCwd: '/source/repo', repoRoot: '/source/repo' }
    })
    if (kind === 'resume-recovered')
      h.deps.worktrees.recoverMissingWorktree.mockResolvedValue({
        kind: 'recovered',
        executionCwd: '/source/repo',
        lostWorktreeRoot: '/gone'
      })
    mocks.acquireTurnRuntime.mockResolvedValue({
      ok: true,
      runtime: { close: vi.fn(), channelAlive: true, markAborted: vi.fn() },
      extensions: { skills: [], hooks: { normalized: {} } }
    })
    await handleChatSend(h.deps as never, { sender: h.sender } as never, {
      text: 'work',
      projectId: 'p1',
      ...(resumed ? { sessionId: 'session-1' } : {}),
      worktreeIsolation: kind === 'new-isolated',
      attachmentViews: []
    })
    expect(runTurnWithContinuations).toHaveBeenCalledOnce()
    const expected = kind.endsWith('isolated') ? null : 'p1'
    expect(vi.mocked(runTurnWithContinuations).mock.calls[0][3]).toBe(expected)
    expect(expected === null || typeof expected === 'string').toBe(true)
  }
)

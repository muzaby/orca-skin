// chat:send 오케스트레이션 (0179 에서 892줄 단일 클로저에서 분해).
//
// 이 파일은 **순서**를 소유한다 — 판정(`admission.ts`)·조립(`turn-context.ts`·`turn-request.ts`·
// `continuation.ts`)·실행(`post-turn.ts`)은 각자의 모듈이 갖고, 여기서는 그것들을 이름 붙은
// 단계로 이어 붙이고 renderer 발신과 정리를 한다.
//
// **순서가 계약인 곳 3군데** (주석 옮겨쓰지 말고 이 이유를 지킬 것):
//  ① 첨부 정규화는 busy 판정보다 **앞** (0152 AC1) — 판정↔적재 사이에 await 가 생기면, 그 동안
//     진행 턴이 끝나 턴-후 루프가 `havePending:false` 로 break·release 해버려 뒤늦게 held 에
//     착지한 예약을 flush 할 주체가 사라진다.
//  ② lease CAS 직후 `leaderAdmittedAt` 고정 — 준비 중 후속 입력이 먼저 큐에 물질화돼도 최초
//     요청이 이 시각으로 정렬돼 사용자 입력 순서가 보존된다.
//  ③ `activeTurn`·`initialBatches` 는 **게터로** 넘긴다 — 자동 연속 턴과 finally 정리가 함께
//     보는 가변 상태라, 값으로 캡처하면 연속 턴에서 콜백이 옛 턴을 본다.

import type { ClientRef, RequestEvent } from '../../../node/contracts/client'
import { ifPresent } from '../../../shared/obj'
import {
  coerceAutoPermissionModeForModelName,
  DEFAULT_PERMISSION_MODE,
  planApprovedMode
} from '../../../shared/permission-mode'
import type { AttachmentView, ChatWaitPhase, WorktreeDisplay } from '../../../shared/ipc'
import { isBackend, supportsAgentKind } from '../../../shared/harness'
import { parseProviderKey } from '../../../node/infra/config/provider-key'
import type { SteerFlushBatch, TurnExtensions, TurnRequest } from '../../adapters/common/turn'
import type { SessionAdapter } from '../../../node/adapters/common/types'
import type { TurnContext } from '../../../node/contracts/turn'
import { normalizeAttachments } from '../../../node/features/chat/attachments'
import { sessionPatchEvent } from '../../contracts/session-facts'
import { TurnCoordinator } from '../../features/chat/turn-coordinator'
import { withHarnessInstructions } from '../../features/extensions/common/system-header'
import type { SessionRuntime } from '../../features/sessions/session-runtime'
import { getLogger } from '../../../node/infra/log'
import { sendChatEvent } from '../../../node/infra/ipc/send'
import { prepareAutomaticContinuation } from '../chat-turn-continuation'
import { admitChatSend, attachmentFailure, foreignPreparingLease, leaseKeyFor } from './admission'
import { buildTurnContext, resolveTurnCwd, sessionModelRecordFor } from './turn-context'
import { resolveTurn, resolveTurnProvider } from './resolve-turn'
import { acquireTurnRuntime } from './runtime-entry'
import { enqueueTurnPrompt, reserveOnBusySession } from './enqueue'
import { buildTurnRequest } from './turn-request'
import { createApprovalRequester } from './approval'
import { createPermissionModeObserver } from './permission-mode-observer'
import { runTurnWithContinuations } from './post-turn'
import type { ChatRuntimeDeps, NormalizedAttachments } from './deps'
import { makeClassifiedError } from '../../../node/infra/errors'
import { prepareTemporaryFilesPath } from '../../../node/infra/config/temp-path'
import { prepareTurnExecution } from './prepare-worktree'
import { resolveAgentKind, resolveAgentProfile } from '../../../node/features/agents/profiles'
import { bindStartingProject } from './project-binding'
import { workspaceLookup } from './workspace'
import { prepareAgentExtensionProfile } from '../harnesses/registry'

export async function handleChatSend(
  deps: ChatRuntimeDeps,
  event: RequestEvent,
  raw: unknown
): Promise<void> {
  const {
    ctx,
    supervisor,
    publisher,
    approvals,
    persistence,
    permissionModes,
    pendingMessages,
    backgroundTasks,
    activity
  } = deps

  // ── 1. 진입 게이트 (순수 판정 — admission.ts) ───────────────────────────────
  const rejectSend = (
    error: ReturnType<typeof makeClassifiedError>,
    sessionId?: string | null,
    clientRequestId?: string
  ): void =>
    sendChatEvent(event.sender, {
      type: 'prompt.cancelled',
      sessionId: sessionId ?? '',
      oo: { ids: clientRequestId ? [clientRequestId] : [], error }
    })

  let adapter: SessionAdapter | null =
    ctx.mockAdapter && ctx.debugMock.enabled ? ctx.mockAdapter : ctx.registry.getActive()
  const admission = admitChatSend({
    raw,
    updateInstallPending: deps.isUpdateInstallPending(),
    hasActiveAdapter: adapter != null
  })
  if (!admission.ok) {
    const rawId =
      raw &&
      typeof raw === 'object' &&
      typeof (raw as { clientRequestId?: unknown }).clientRequestId === 'string'
        ? (raw as { clientRequestId: string }).clientRequestId
        : undefined
    rejectSend(admission.error, undefined, rawId)
    return
  }
  const payload = admission.data
  const forkSource = payload.sessionId == null ? payload.forkFrom : undefined
  const boundId = payload.sessionId ?? forkSource ?? payload.handoffFrom
  const boundSession = boundId ? await ctx.data.query.getSessionById(boundId) : undefined
  const selectedBackend = boundSession?.backend ?? payload.backend ?? adapter?.id
  const backendMismatch =
    boundSession && payload.backend && payload.backend !== boundSession.backend
  if (
    backendMismatch ||
    (selectedBackend &&
      payload.providerKey &&
      parseProviderKey(payload.providerKey, [selectedBackend])?.adapter !== selectedBackend)
  ) {
    rejectSend(
      makeClassifiedError(
        'schema_validation_error',
        '이 대화의 하네스 또는 작업 종류를 변경할 수 없습니다. 새 대화에서 선택해 주세요.'
      ),
      payload.sessionId,
      payload.clientRequestId
    )
    return
  }
  if (
    !(ctx.mockAdapter && ctx.debugMock.enabled) &&
    selectedBackend &&
    selectedBackend !== adapter?.id
  ) {
    adapter = ctx.registry.get(selectedBackend)
  }
  if (!adapter) {
    rejectSend(
      makeClassifiedError('provider_connection_error', '선택한 하네스를 사용할 수 없습니다.'),
      payload.sessionId,
      payload.clientRequestId
    )
    return
  }
  // admitChatSend 가 hasActiveAdapter 를 이미 통과시켰다.
  const activeAdapter = adapter
  if (
    (payload.forkFrom || payload.handoffFrom) &&
    activeAdapter.describe?.().session.fork === false
  ) {
    rejectSend(
      makeClassifiedError(
        'capability_unsupported',
        '선택한 하네스는 대화 분기와 핸드오프를 지원하지 않습니다.'
      ),
      payload.sessionId,
      payload.clientRequestId
    )
    return
  }

  // ── 2. 첨부 정규화 (busy 판정 앞 — 위 ①) ──────────────────────────────────
  let normalizedAttachments: NormalizedAttachments
  try {
    normalizedAttachments = await normalizeAttachments(payload.attachments, {
      views: payload.attachmentViews
    })
    payload.attachmentViews = normalizedAttachments.attachmentViews ?? payload.attachmentViews
  } catch (err) {
    rejectSend(attachmentFailure(err), payload.sessionId, payload.clientRequestId)
    return
  }

  // ── 3. lease 획득 · busy 면 예약으로 수용 ──────────────────────────────────
  const { provisionalKey, logicalKey } = leaseKeyFor(payload)
  // 출생 속성 비교는 lease 획득과 busy 예약보다 앞, 둘 사이 await 없이 끝낸다 — 세션행은 데이터
  // 호스트에 물어 오므로 그 요청이 비교보다 앞이고, 답을 받은 뒤로는 await 가 없다.
  const sourceId = payload.sessionId ?? payload.forkFrom ?? payload.handoffFrom
  // 백그라운드 작업 기록도 함께 받는다 — 이 턴의 첫 관찰이 동기로 복원한다(0324).
  const [source] = await Promise.all([
    sourceId ? ctx.data.query.getSessionById(sourceId) : undefined,
    payload.sessionId && deps.prefetchBackgroundEvents
      ? deps.prefetchBackgroundEvents(payload.sessionId).catch((error: unknown) =>
          getLogger()
            .child('chat')
            .warn('chat.background.prefetch-failed', { message: String(error) })
        )
      : undefined
  ])
  if (sourceId && !source) {
    rejectSend(
      makeClassifiedError('schema_validation_error', '계속할 원본 대화를 찾을 수 없습니다.'),
      payload.sessionId,
      payload.clientRequestId
    )
    return
  }
  const existingLease = supervisor.getChainByKey(logicalKey)
  const identity = resolveAgentKind(
    payload.agentKind,
    source ? source.agent_kind : existingLease?.agentKind
  )
  if (
    !identity.ok ||
    (existingLease && existingLease.agentKind !== identity.kind) ||
    (source?.backend && source.backend !== activeAdapter.id) ||
    (existingLease?.backend && existingLease.backend !== activeAdapter.id) ||
    (isBackend(activeAdapter.id) &&
      identity.ok &&
      !supportsAgentKind(activeAdapter.id, identity.kind))
  ) {
    rejectSend(
      makeClassifiedError(
        'schema_validation_error',
        '대화의 작업 종류가 올바르지 않거나 시작 후 변경되었습니다. 새 대화에서 선택해 주세요.'
      ),
      payload.sessionId,
      payload.clientRequestId
    )
    return
  }
  const agentKind = identity.kind
  let outputFiles: TurnExtensions['outputFiles']
  const withOutputs = (baseExtensions: TurnExtensions): TurnExtensions => {
    const instructions = ctx.settings.getAll().harnesses?.[activeAdapter.id]?.instructions
    const { systemPromptParts } = baseExtensions
    const extensions = instructions
      ? {
          ...baseExtensions,
          systemPromptAppend: withHarnessInstructions(
            baseExtensions.systemPromptAppend,
            instructions
          ),
          ...(systemPromptParts && {
            systemPromptParts: {
              ...systemPromptParts,
              shared: withHarnessInstructions(systemPromptParts.shared, instructions)
            }
          })
        }
      : baseExtensions
    if (!outputFiles) return extensions
    const output = `\nFinal ordinary output directory: ${outputFiles.directory} (the Orcinus orca-specific orcinus-orca folder under the OS user temporary directory). Use this exact absolute path in file operations and final Markdown links.`
    const parts = extensions.systemPromptParts
    return {
      ...extensions,
      outputFiles,
      systemPromptAppend: `${extensions.systemPromptAppend ?? ''}${output}`,
      ...(parts && { systemPromptParts: { ...parts, session: `${parts.session}${output}` } })
    }
  }
  const acquired = supervisor.acquireChain({
    agentKind,
    backend: activeAdapter.id,
    logicalKey,
    sessionId: payload.sessionId,
    owner: event.sender,
    requestedProviderKey: payload.providerKey ?? null
  })
  const lease = acquired.lease
  if (!acquired.acquired) {
    // 같은 provisional key 의 재호출/후속 입력도 준비 중 lease 의 held 큐로 수용한다.
    // 다른 창의 키 충돌만 소유권 위반으로 거부한다.
    if (!payload.sessionId && lease.owner !== event.sender) {
      rejectSend(foreignPreparingLease(), payload.sessionId, payload.clientRequestId)
      return
    }
    reserveOnBusySession(
      { pendingMessages, listenRelease: deps.listenRelease },
      event,
      payload.sessionId ?? provisionalKey,
      payload.sessionId ?? undefined,
      lease,
      payload,
      normalizedAttachments
    )
    return
  }

  // lease CAS 직후의 논리 admission 시각 (위 ②).
  const leaderAdmittedAt = lease.admittedAt

  let leaderTurn: TurnContext<ClientRef> | null = null
  let leaderRuntime: SessionRuntime | null = null
  let releaseExtensions: void | (() => void) = undefined
  let cleanupDone = false
  let initialBatches: SteerFlushBatch[] = []
  let onOwnerGone: (() => void) | null = null
  let unlinkResponseAbort = (): void => {}
  const abortPreparing = (): void => lease.controller.abort()
  // 창이 닫히거나 문서가 새로 읽히면 준비를 멈춘다.
  let unwatchPreparing = event.sender.onClosed(abortPreparing)
  let unwatchOwner = (): void => {}
  const reportWaitPhase = (phase: ChatWaitPhase | null): void => {
    if (activeAdapter.reportsWaitPhases !== true) return
    activity?.setWaitPhase?.(provisionalKey, phase)
  }

  try {
    reportWaitPhase({ kind: 'preparing' })
    // ── 4·5. continuity 검증 + provider·env·메타·텍스트 해석 (resolve-turn.ts) ─
    const resolution = await resolveTurn(
      ctx,
      supervisor,
      activeAdapter,
      { ...payload, agentKind },
      JSON.stringify(normalizedAttachments) +
        (ctx.settings.getAll().harnesses?.[activeAdapter.id]?.instructions ?? ''),
      ...(activeAdapter.reportsWaitPhases === true
        ? [
            {
              onNativeHistory: (checking: boolean) =>
                reportWaitPhase(checking ? { kind: 'history' } : { kind: 'preparing' })
            }
          ]
        : [])
    )
    if (!resolution.ok) {
      rejectSend(resolution.error, payload.sessionId, payload.clientRequestId)
      return
    }
    const {
      continuitySource,
      continuityMeta,
      continuityLang,
      resolved,
      sessionMeta,
      boundProjectId: requestedProjectId,
      effectiveText,
      native
    } = resolution.value
    const forkNativeId = continuitySource
      ? ((await ctx.data.query.nativeRecovery(continuitySource))?.native_id ?? continuitySource)
      : undefined
    const modelRecord = sessionModelRecordFor({ sessionId: payload.sessionId, resolved })
    if (modelRecord) {
      await ctx.data.write.updateSessionProviderKey(
        modelRecord.id,
        modelRecord.providerKey,
        Date.now(),
        modelRecord.model
      )
    }
    let boundProjectId = requestedProjectId
    let projectCreated = false

    // resume 턴의 준비 입력은 **세션행이 잠근 경로**여야 한다 — `payload.cwd` 는 새 세션의
    // 요청값이라 그것으로 존재 확인을 하면 worktree 가 사라져도 다른 경로를 보고 지나간다.
    // 신규 턴은 기존과 같은 요청값·프로젝트 파생을 쓴다.
    const knownCwd = await workspaceLookup(ctx, [
      boundProjectId,
      sessionMeta?.project_id,
      continuityMeta?.project_id
    ])
    const requestedCwd = payload.cwd ?? knownCwd(boundProjectId)
    const preparedSourceCwd = payload.sessionId
      ? resolveTurnCwd(
          { sessionId: payload.sessionId, projectId: boundProjectId, cwd: payload.cwd ?? null },
          sessionMeta,
          knownCwd
        )
      : requestedCwd

    // 0211 — 격리 세션의 **표시 정본**. 준비가 성공한 순간 확정되고, 세션 id 가 확정되면
    // 그때 renderer 로 간다(아래 `onSessionConfirmed`). 실행 경로(`cwd`)와 다른 값이라
    // 둘을 한 자리에서 잡아 둔다: 이름은 원본, 동작은 실행 경로.
    let worktreeDisplay: WorktreeDisplay | null = null

    const preparedExecution = await prepareTurnExecution({
      worktree: {
        enabled: payload.worktreeIsolation === true,
        ...(payload.sessionId ? { sessionId: payload.sessionId } : {}),
        sourceCwd: preparedSourceCwd,
        ...(payload.worktreeBaseRef ? { baseRef: payload.worktreeBaseRef } : {}),
        firstPrompt: effectiveText,
        signal: lease.controller.signal,
        adapter: activeAdapter,
        providerSettings: resolved.prepared.providerSettings,
        env: resolved.prepared.env,
        worktrees: deps.worktrees,
        // 세 번째 쓰기(§13) — DB 두 쓰기가 끝난 뒤에만 화면을 옮긴다. 렌더러는 `patch.cwd` 로
        // 경로·브랜치·diff 를 원본으로 되돌린다. 버스가 아니라 forward 로 보낸다:
        // `HistoryWriter` 의 세션 확정 패치는 세션 **생성** 경로라 여기에 오면 안 된다.
        onRecovered: ({ sessionId, executionCwd }) =>
          publisher.publish({
            route: 'direct',
            owner: event.sender,
            turn: null,
            event: sessionPatchEvent(sessionId, { cwd: executionCwd, worktree: null })
          }),
        // 0211 — 준비 진행을 화면에 옮긴다. 이벤트에 `sessionId` 가 없다: 발급 전이라
        // renderer 가 `pendingNewChatKey` 로 라우팅한다(`prompt.queued` 와 같은 규칙).
        onProgress: (step) =>
          sendChatEvent(event.sender, { type: 'worktree.progress', sessionId: '', oo: { step } }),
        onManaged: (display) => {
          worktreeDisplay = display
        }
      },
      extraDirs: payload.extraDirs,
      buildTurn: async (executionCwd, extraDirs, sessionBaseline, sessionBaselineRef) => {
        let getCwd = knownCwd
        if (!payload.sessionId && !continuitySource) {
          const binding = await bindStartingProject(
            ctx.data,
            preparedSourceCwd,
            requestedProjectId,
            ctx.defaultCwd()
          )
          boundProjectId = binding.projectId
          projectCreated = binding.created
          // 방금 묶인 프로젝트의 폴더는 아직 물어 두지 않았다.
          getCwd = await workspaceLookup(ctx, [boundProjectId])
        }
        // ── 6. TurnContext 조립 ───────────────────────────────────────────
        // 응답 Stop과 세션 수명을 분리한다. 체인 폐기는 응답도 중단하지만,
        // 응답 하나의 중단이 다음 예약을 받을 체인까지 폐기하지는 않는다.
        const controller = new AbortController()
        const abortResponse = (): void => controller.abort()
        if (lease.controller.signal.aborted) abortResponse()
        else lease.controller.signal.addEventListener('abort', abortResponse, { once: true })
        unlinkResponseAbort = () =>
          lease.controller.signal.removeEventListener('abort', abortResponse)
        return buildTurnContext<ClientRef>({
          agentKind,
          controller,
          owner: event.sender,
          control: lease.control,
          titleAdapter: activeAdapter,
          // 0188 D-019: 제목 생성과 chat은 같은 prepared settings/env snapshot을 써야 한다.
          titleSettings: resolved.prepared.providerSettings,
          titleEnv: resolved.prepared.env,
          resolved,
          payload: {
            sessionId: payload.sessionId,
            cwd: executionCwd,
            ...(extraDirs !== undefined ? { extraDirs: [...extraDirs] } : {}),
            attachmentViews: payload.attachmentViews as AttachmentView[],
            ...(payload.forkFrom !== undefined ? { forkFrom: payload.forkFrom } : {}),
            ...(payload.handoffFrom !== undefined ? { handoffFrom: payload.handoffFrom } : {})
          },
          effectiveText,
          boundProjectId,
          sessionBaseline,
          sessionBaselineRef,
          // 폴백이 일어났으면 세션행 사본이 아직 옛 경로다 — `resolveTurnCwd` 는 resume 에서
          // 세션행을 우선하므로 여기서 확정된 실행 경로로 덮지 않으면 죽은 경로가 되살아난다.
          // 폴백이 없으면 두 값이 같아 무해하다(AC19).
          sessionMeta: sessionMeta ? { ...sessionMeta, cwd: executionCwd } : sessionMeta,
          continuityMeta,
          continuityLang,
          queueKey: provisionalKey,
          // 세션 id 가 서면 표시 정본을 보낸다. 0210 D-109 와 같은 자리·같은 wire —
          // 새 이벤트 없이 세션 확정 패치에 얹는다.
          onSessionConfirmed: (sessionId: string): void => {
            publisher.publish({
              route: 'direct',
              owner: event.sender,
              turn: null,
              event: sessionPatchEvent(sessionId, {
                projectId: boundProjectId,
                ...(projectCreated ? { projectCreated: true } : {}),
                ...(worktreeDisplay ? { worktree: worktreeDisplay } : {})
              })
            })
            projectCreated = false
          },
          getCwd
        })
      },
      acquireRuntime: async (turn, executionCwdRecovered) => {
        // ── 7. 런타임 확보 ─────────────────────────────────────────────
        if (payload.sessionId) {
          supervisor.startResume(payload.sessionId, turn)
          getLogger().child('session').info('session.resume.completed', {
            sessionId: payload.sessionId,
            provider: activeAdapter.id
          })
        } else supervisor.startNew(event.sender, turn)

        // start* 로 등록한 즉시 cleanup 핸들을 공개한다. 이 다음 await가 reject해도
        // 바깥 finally가 등록된 turn을 정확히 한 번 release해야 한다.
        leaderTurn = turn
        await prepareTemporaryFilesPath()
        if (agentKind === 'work' && deps.prepareOutputFiles)
          outputFiles = await deps.prepareOutputFiles(turn.cwd)
        const extensionProfile = await prepareAgentExtensionProfile(
          agentKind,
          ctx.workProfilePluginPath
        )
        const entry = await acquireTurnRuntime(
          {
            supervisor,
            lease,
            adapter: activeAdapter,
            buildExtensions: async () =>
              withOutputs(
                await ctx.extensions.build(
                  payload.sessionId,
                  payload.sessionId ? null : boundProjectId,
                  extensionProfile
                )
              ),
            // turn 과 같은 축 — 인출 즉시 공개해야 이 다음 await 가 reject 해도
            // 바깥 finally 가 핸들을 닫는다.
            onRuntimeAcquired: (acquired) => {
              leaderRuntime = acquired
            }
          },
          turn,
          {
            sessionId: payload.sessionId,
            resolved,
            sessionProviderKey: sessionMeta?.provider_key,
            executionCwdRecovered
          }
        )
        return entry
      }
    })
    if (preparedExecution.kind === 'rejected') {
      rejectSend(
        makeClassifiedError('schema_validation_error', preparedExecution.message),
        payload.sessionId,
        payload.clientRequestId
      )
      return
    }
    const { turn, entry } = preparedExecution
    const controller = lease.controller
    // 성공 경로에서도 명시해 이후 요청 조립과 cleanup의 정적 narrowing을 유지한다.
    leaderTurn = turn
    leaderRuntime = entry.runtime
    if (!entry.ok) return
    const { runtime, extensions } = entry

    // ── 8. 큐 적재 (enqueue.ts) ─────────────────────────────────────────────
    const queueKey = turn.queueKey!
    const enqueued = enqueueTurnPrompt({
      wc: event.sender,
      pendingMessages,
      queueKey,
      chainId: lease.chainId,
      channelAlive: runtime.channelAlive,
      sessionId: payload.sessionId,
      text: effectiveText,
      requirements: payload.requirements ?? [],
      attachments: normalizedAttachments,
      attachmentViews: payload.attachmentViews,
      admittedAt: leaderAdmittedAt,
      clientRequestId: payload.clientRequestId
    })
    const { preludes, mainBatch } = enqueued
    initialBatches = enqueued.initialBatches

    // ── 9. 확장 배포 보장 + owner 소멸 감시 교체 ────────────────────────────
    // plugin 배포는 query 호출 전 최신성을 멱등 보장한다. 활성/비활성 토글은 파일 삭제가
    // 아니라 런타임 options.skills 필터로 반영한다.
    releaseExtensions = await ctx.ensureExtensionsDeployedForTurn(activeAdapter.id)
    if (lease.controller.signal.aborted) return

    const wc = event.sender
    unwatchPreparing()
    unwatchPreparing = () => {}
    // 렌더러(owner) 소멸 시 진행 턴 정리 — idle "완전 멈춤"으로 잃는 자가치유(무응답 abort)를
    // 타이머가 아닌 이벤트로 대체한다. 여기는 abortTurn(turn) 이 아니라 runtime 을 직접 mark
    // 한다 — coordinator.run 이 turn.live=runtime 을 세우기 *전* 에 owner 가 사라질 수 있어,
    // 그 창에서도 런타임 상태(cancelled)를 확실히 남긴다.
    onOwnerGone = (): void => {
      runtime.markAborted('user_cancelled')
      controller.abort()
    }
    unwatchOwner = wc.onClosed(onOwnerGone)

    // ── 10. 가로축 구동체 + 승인 배선 (위 ③ — 활성 턴은 게터로) ─────────────
    const coordinator = new TurnCoordinator<ClientRef>({
      runtime,
      publisher,
      persist: persistence,
      registry: supervisor,
      classifyError: (err, phase) => activeAdapter.classifyError(err, phase),
      activeTurns: supervisor.activeTurns,
      pendingMessages,
      backgroundTasks,
      persistResponseBoundaries: (kind) => resolveAgentProfile(kind).persistResponseBoundaries
    })
    let activeTurn: TurnContext<ClientRef> = turn
    const getActiveTurn = (): TurnContext<ClientRef> => activeTurn

    const requestApproval = createApprovalRequester({
      wc,
      approvals,
      permissionModes,
      persistence,
      publisher,
      getActiveTurn
    })
    const permissionModeObserver = createPermissionModeObserver({
      wc,
      publisher,
      permissionModes,
      getActiveTurn
    })

    // 실제 해소된 모델과 세션 종류에서 요청 여부와 무관하게 실행 권한을 정착한다.
    const permissionMode = coerceAutoPermissionModeForModelName(
      payload.permissionMode ?? DEFAULT_PERMISSION_MODE,
      resolved.permissionModel ?? resolved.model,
      agentKind
    )
    const publishPermissionMode = (sessionId: string): void => {
      void permissionModes.setMode(sessionId, permissionMode)
      publisher.publish({
        route: 'direct',
        owner: wc,
        turn: null,
        event: sessionPatchEvent(sessionId, { permissionMode })
      })
    }
    if (payload.sessionId) publishPermissionMode(payload.sessionId)
    else {
      const onSessionConfirmed = turn.onSessionConfirmed
      let permissionPublished = false
      turn.onSessionConfirmed = (sessionId) => {
        onSessionConfirmed?.(sessionId)
        if (permissionPublished) return
        permissionPublished = true
        publishPermissionMode(sessionId)
        permissionModeObserver.confirm(sessionId)
      }
    }

    // ── 11. TurnRequest 조립 ────────────────────────────────────────────────
    const request: TurnRequest = buildTurnRequest(
      {
        wc,
        pendingMessages,
        activity,
        queueKey,
        getActiveTurn,
        getInitialBatches: () => initialBatches,
        onHarnessExited: deps.onHarnessExited
      },
      {
        sessionId: payload.sessionId,
        ...(native.nativeSessionId ? { nativeSessionId: native.nativeSessionId } : {}),
        ...(native.recoveryHistory !== undefined && payload.sessionId
          ? {
              recovery: {
                history: native.recoveryHistory,
                freshStart: native.recoveryFreshStart ?? false,
                onPrompt: (nativeMessageId: string) => {
                  void ctx.data.write
                    .nativeRecoveryPrompt(payload.sessionId!, nativeMessageId, mainBatch.text)
                    .catch((error: unknown) =>
                      getLogger()
                        .child('chat')
                        .warn('chat.native-recovery.prompt-failed', { message: String(error) })
                    )
                }
              }
            }
          : {}),
        ...(payload.harnessAgent ? { harnessAgent: payload.harnessAgent } : {}),
        ...(payload.modelVariant ? { modelVariant: payload.modelVariant } : {}),
        // 0064 continuity — 어댑터가 resume+forkSession 으로 어댑트해 새 session id 를 발급받는다.
        ...(forkNativeId ? { forkFrom: forkNativeId } : {}),
        // 0127 — 핸드오프 도착 턴 표식: 매퍼가 압축 경계 전의 승계 컨텍스트 usage 를 무효화한다.
        ...(payload.handoffFrom ? { handoff: true } : {}),
        // 본 프롬프트 = 큐에서 방금 flush 한 아이템 배치(0067 AC5). promptUuid=item id 가 echo
        // 상관키가 돼 커밋이 echo 관측 단일 경로로 흐른다(AC6).
        text: mainBatch.text,
        promptUuid: mainBatch.uuid,
        ...(preludes.length > 0 ? { preludes } : {}),
        cwd: turn.cwd,
        ...(turn.extraDirs.length > 0 ? { extraDirs: turn.extraDirs } : {}),
        signal: turn.controller.signal,
        extensions,
        ...(resolved.prepared.env ? { env: { ...resolved.prepared.env } } : {}),
        // 조립부가 계산한 값을 spawn 기록부로 나른다(0190) — `env` 는 얕은 복사지만
        // fingerprint 는 키를 정렬해 접으므로 두 값이 항상 일치한다.
        envFingerprint: resolved.prepared.envFingerprint,
        ...ifPresent('providerSettings', resolved.prepared.providerSettings),
        ...(resolved.model !== undefined ? { model: resolved.model } : {}),
        ...(resolved.modelOptions ? { modelOptions: resolved.modelOptions } : {}),
        ...(resolved.permissionModel !== undefined
          ? { permissionModel: resolved.permissionModel }
          : {}),
        requestApproval,
        onPermissionModeChanged: permissionModeObserver.report,
        onProviderEvent: (event) => deps.background.observe(event),
        permissionMode,
        planApprovalMode: planApprovedMode(agentKind),
        ...(payload.effort ? { effort: payload.effort } : {}),
        attachmentTexts: mainBatch.attachmentTexts ?? [],
        attachmentImages: mainBatch.attachmentImages ?? [],
        requirements: mainBatch.requirements ?? []
      }
    )

    // ── 12. 실행 + 자동 연속 턴 루프 ────────────────────────────────────────
    try {
      if (turn.controller.signal.aborted) {
        // 준비 await 중 Stop은 이미 예약한 submitting 배치를 cancelAllHeld로 회수할 수 없다.
        // SDK에 넘기기 전이므로 이 배치만 복원한다. 중단 뒤 새로 들어온 held 입력은 남긴다.
        const cancelledIds: string[] = []
        for (const batch of initialBatches) {
          if (!pendingMessages.rollback(queueKey, batch.uuid)) continue
          for (const id of batch.ids) {
            if (pendingMessages.cancel(queueKey, id)) cancelledIds.push(id)
          }
        }
        initialBatches = []
        if (turn.dbSessionId && cancelledIds.length > 0) {
          sendChatEvent(wc, {
            type: 'prompt.cancelled',
            sessionId: turn.dbSessionId,
            oo: { ids: cancelledIds }
          })
        }
      }
      await runTurnWithContinuations(
        {
          coordinator,
          runtime,
          lease,
          supervisor,
          activity,
          pendingMessages,
          backgroundTasks,
          listenRelease: deps.listenRelease,
          prepareContinuation: async (sessionId) => {
            const extensionProfile = await prepareAgentExtensionProfile(
              agentKind,
              ctx.workProfilePluginPath
            )
            const prepared = await prepareAutomaticContinuation({
              runtime,
              providerKey: getActiveTurn().providerKey,
              modelFamily: payload.modelFamily ?? null,
              fallbackModel: request.model,
              fallbackPermissionModel: request.permissionModel,
              extraDirs: getActiveTurn().extraDirs,
              resolveProvider: ({ providerKey, modelFamily }) =>
                resolveTurnProvider(ctx, {
                  adapter: activeAdapter,
                  agentKind,
                  sessionId,
                  providerKey,
                  modelFamily
                }),
              buildExtensions: async () =>
                withOutputs(await ctx.extensions.build(sessionId, null, extensionProfile))
            })
            const selected = permissionModes.getCurrentMode(sessionId)
            const settled = coerceAutoPermissionModeForModelName(
              selected,
              prepared.permissionModel ?? prepared.model,
              agentKind
            )
            if (settled !== selected) {
              void permissionModes.setMode(sessionId, settled)
              publisher.publish({
                route: 'direct',
                owner: wc,
                turn: null,
                event: sessionPatchEvent(sessionId, { permissionMode: settled })
              })
            }
            return { ...prepared, permissionMode: settled }
          },
          getActiveTurn,
          setActiveTurn: (next) => {
            activeTurn = next
          },
          setInitialBatches: (next) => {
            initialBatches = next
          },
          getInitialBatches: () => initialBatches
        },
        turn,
        request,
        preparedExecution.isolated ? null : boundProjectId
      )
    } finally {
      const finalSessionId = activeTurn.dbSessionId ?? turn.dbSessionId
      // 제출 수용 전 예외가 재시도 한도를 소진한 경우에만 submitting 예약을 held 로 복구한다.
      // 이미 submitted/confirmed/orphaned 인 배치는 rollback fence 가 거부하므로 이중 전달되지 않는다.
      request.rollbackInitialSubmission?.()
      // 시작 단계에서 보내지 못하고 held 로 돌아온 이 체인의 마지막 입력은 다음 전송에 몰래 섞지
      // 않는다 — 대기열에서 빼고 입력창으로 돌려준다(0301 D-017). cancel 은 held 만 지우므로
      // 확정·orphaned·submitted 배치는 그대로다. 세션 ID 전에는 renderer 에 알릴 키가 없다.
      const returnedIds: string[] = []
      for (const batch of initialBatches) {
        for (const id of batch.ids) {
          if (pendingMessages.cancel(finalSessionId ?? queueKey, id)) returnedIds.push(id)
        }
      }
      const returnKey = finalSessionId ?? payload.clientKey
      if (returnKey && returnedIds.length > 0) {
        sendChatEvent(wc, {
          type: 'prompt.cancelled',
          sessionId: returnKey,
          oo: { ids: returnedIds }
        })
      }
      if (finalSessionId) pendingMessages.orphanUnconfirmed(finalSessionId, lease.chainId)
      // turn 핸들 teardown(레지스트리 제거)과 runtime 수명은 분리한다 — Persistent 핸들은 정상
      // 종료 시 세션 키로 idle 보존되고, 그 외(에러·OneShot)는 즉시 close.
      supervisor.release(turn)
      supervisor.releaseRuntime(finalSessionId, runtime)
      supervisor.releaseChain(lease.leaseId)
      cleanupDone = true
    }
  } catch (err) {
    rejectSend(
      activeAdapter.classifyError(err, 'prepareTurn'),
      payload.sessionId,
      payload.clientRequestId
    )
  } finally {
    // 등록 뒤 요청 조립이 실패해 실행 try에 못 들어가도 체인 스코프에서 회수한다.
    releaseExtensions?.()
    unwatchOwner()
    unwatchPreparing()
    unlinkResponseAbort()
    activity?.setWaitPhase?.(leaderTurn?.dbSessionId ?? provisionalKey, null)
    if (!cleanupDone) {
      const key = leaderTurn?.dbSessionId ?? leaderTurn?.queueKey ?? provisionalKey
      for (const batch of initialBatches) {
        pendingMessages.rollback(key, batch.uuid)
      }
      const restored = pendingMessages.cancelAllHeld(key)
      const returnKey = payload.sessionId ?? payload.clientKey
      if (restored.length > 0 && returnKey) {
        sendChatEvent(event.sender, {
          type: 'prompt.cancelled',
          sessionId: returnKey,
          oo: { ids: restored.map((item) => item.id) }
        })
      }
      if (leaderTurn) supervisor.release(leaderTurn)
      if (leaderRuntime) leaderRuntime.close()
      supervisor.releaseChain(lease.leaseId)
    }
  }
}

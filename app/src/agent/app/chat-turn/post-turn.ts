// 턴 실행 + 턴-후 루프 (0179 에서 분해).
//
// 최초 턴을 돌리고, 끝나면 남은 일이 있는지 판정해 **자동 연속 턴**으로 잇는다(0067 AC7·0143).
// 세 스텝뿐이다 — `listen`(백그라운드 태스크를 기다리며 프레임만 소비) · `flush`(held 예약을
// 다음 프롬프트로) · `break`(종료). 판정 자체는 순수 모듈(`features/chat/post-turn`)이 갖고,
// 여기는 그 판정에 따른 실행·정착·신호만 한다.

import type { ClientRef } from '../../../node/contracts/client'
import type { SteerFlushBatch, TurnRequest } from '../../adapters/common/turn'
import type { TurnContext } from '../../../node/contracts/turn'
import type { TurnCoordinator } from '../../features/chat/turn-coordinator'
import type { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import type { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import {
  abortResumePolicy,
  decidePostTurnStep,
  holdsInitialInput,
  postTurnHoldsSession
} from '../../features/chat/post-turn'
import type { SessionRuntime } from '../../features/sessions/session-runtime'
import type { RuntimeSupervisor } from '../../features/sessions/supervisor'
import type { SessionChainLease } from '../../features/sessions/session-chain-lease'
import { getLogger } from '../../../node/infra/log'
import { buildFlushRequest, buildListenRequest, type ContinuationSettings } from './continuation'
import { makeContinuationTurn } from './turn-context'

interface PostTurnDeps {
  coordinator: TurnCoordinator<ClientRef>
  runtime: SessionRuntime
  lease: SessionChainLease<ClientRef>
  supervisor: RuntimeSupervisor<ClientRef>
  activity: SessionActivityProjector
  pendingMessages: PendingMessageQueue
  backgroundTasks: BackgroundTaskTracker
  /** 세션 키별 listen 프레임 릴리즈 밸브 — busy send 예약이 즉시 연속 턴으로 전환시킨다. */
  listenRelease: Map<string, () => void>
  prepareContinuation: (
    sessionId: string
  ) => Promise<ContinuationSettings & { shouldRespawn: boolean }>
  getActiveTurn: () => TurnContext<ClientRef>
  setActiveTurn: (turn: TurnContext<ClientRef>) => void
  setInitialBatches: (batches: SteerFlushBatch[]) => void
  /** 직전 턴이 연 입력 배치 — 실패로 held 에 되돌아간 자기 입력을 자동 재전송하지 않기 위해 본다. */
  getInitialBatches?: () => SteerFlushBatch[]
}

export async function runTurnWithContinuations(
  deps: PostTurnDeps,
  turn: TurnContext<ClientRef>,
  request: TurnRequest,
  sharedPathProjectId: string | null
): Promise<void> {
  const { coordinator, runtime, lease, supervisor, activity, pendingMessages, backgroundTasks } =
    deps

  // 체인 점유는 유지하되 유휴 수신과 실제 응답/배출을 나눈다. ready도 main admission에서는
  // held 예약 경로다. 공급자 pump에서 자동 응답이 시작되면 다음 post-turn까지 기다리지 않는다.
  let listenPhaseSessionId: string | null = null
  let receiving = false
  const mustDrain = (sessionId: string): boolean =>
    runtime.hasPendingMcpCalls ||
    (runtime.nativeInputChangePending && backgroundTasks.hasPending(sessionId))

  const syncTransport = (): void => {
    if (!listenPhaseSessionId) return
    const ready =
      receiving && runtime.channelAlive && !runtime.channelBusy && !runtime.hasUnframedBacklog
    activity.setTransport(listenPhaseSessionId, ready ? 'ready' : 'listening')
    if (
      receiving &&
      ready &&
      pendingMessages.pending(listenPhaseSessionId).length &&
      !mustDrain(listenPhaseSessionId)
    )
      runtime.endListenFrame()
  }
  const unsubscribeChannelActivity = runtime.subscribeChannelActivity(syncTransport)
  const beginListenPhase = (sessionId: string, isReceiving: boolean): void => {
    listenPhaseSessionId = sessionId
    receiving = isReceiving
    syncTransport()
  }
  const endListenPhase = (): void => {
    if (!listenPhaseSessionId) return
    const sessionId = listenPhaseSessionId
    listenPhaseSessionId = null
    activity.setTransport(sessionId, 'idle')
  }

  // 0350 — 채널이 응답 중이거나 적체가 있으면 첫 입력도 보류한다(D-002). 아래 루프가 그 구간을 먼저
  // 듣고 idle 뒤 flush 로 보낸다. 보류한 첫 입력은 실패로 되돌아온 입력(returnedInput)이 아니다.
  let heldInitial = holdsInitialInput({
    sessionId: turn.dbSessionId,
    channelAlive: runtime.channelAlive,
    channelBusy: runtime.channelBusy,
    hasBacklog: runtime.hasUnframedBacklog
  })
  try {
    // 준비 중 중단된 입력은 전송하지 않는다. 예약 유지 Stop이면 아래에서 새 수신 child를 연다.
    if (!turn.controller.signal.aborted) {
      if (heldInitial) request.rollbackInitialSubmission?.()
      else await coordinator.run(turn, request, { sharedPathProjectId })
    }
    // 자동 연속 턴(0067 AC7) — 응답 중 예약된 held 잔여를 턴 종료 뒤 즉시 다음 턴으로 잇는다.
    // 사용자 개입 없음. 체인 중단(lease controller abort)
    // 시에는 발동하지 않는다 — 중단 버튼이 held 를 이미 drain(draft 복원)했다.
    // 0136/0143 — held 가 없어도 미정착 백그라운드 태스크가 살아 있으면 listen 턴(입력 push
    // 없는 프레임 소비)으로 CLI 자동 턴(진행·task_notification·완료 알림 턴)을 라이브 배달한다.
    while (!lease.controller.signal.aborted && deps.getActiveTurn().dbSessionId) {
      const activeTurn = deps.getActiveTurn()
      const sessionId = activeTurn.dbSessionId!
      const resumePolicy = abortResumePolicy(activeTurn.abortContinuation)
      const resumeAborted = activeTurn.controller.signal.aborted && resumePolicy.resume
      if (activeTurn.controller.signal.aborted && !resumeAborted) break
      if (resumeAborted) delete activeTurn.abortContinuation
      // 다음 스텝 판정(순수, 0143) — pushTurn 은 "CLI 유휴 + 백로그 없음" 채널에서만.
      // 미확정 예약(0154) — pending() 은 held 만 반환하므로 "CLI 에 넘겨놓고 echo 를 기다리는
      // 중" 이라는 상태는 별도로 읽어야 한다. 이 입력이 없어서 턴 체인이 그 상태를 못 보고 끊겼다.
      const haveUnconfirmed = pendingMessages.hasSubmitted(sessionId)
      const pendingMessageCount = pendingMessages.pending(sessionId).length
      const taskCount = backgroundTasks.count(sessionId)
      // 판정 입력과 로그가 같은 값을 쓴다(0239 D-011) — `count` 는 표시용 live 집합이라 판정
      // (`hasPending`)과 다를 수 있다. 둘을 따로 적어 로그가 판정을 반증할 수 있게 한다.
      const haveTasks = backgroundTasks.hasPending(sessionId)
      const channelBusy = runtime.channelBusy
      const hasBacklog = runtime.hasUnframedBacklog
      // 실패한 턴이 held 로 되돌린 자기 입력(spawn·push 거부 → rollback)은 같은 체인에서 다시
      // 보내지 않는다 — 원래 오류로 끝내고 체인 종료 시 send.ts 가 입력창으로 돌려준다(0301 D-006·
      // D-017). 그대로 flush 하면
      // 같은 실패가 backoff 없이 반복된다. 사용자 Stop(예약 유지)은 아래 기존 경로가 판정한다.
      const heldIds = new Set(pendingMessages.pending(sessionId).map((item) => item.id))
      const returnedInput =
        !heldInitial &&
        !activeTurn.controller.signal.aborted &&
        (deps.getInitialBatches?.() ?? []).some((batch) => batch.ids.some((id) => heldIds.has(id)))
      let step = decidePostTurnStep({
        havePending: pendingMessageCount > 0,
        haveTasks: haveTasks || runtime.hasPendingMcpCalls,
        haveSchedules: runtime.hasSchedules,
        channelAlive: runtime.channelAlive,
        channelBusy: channelBusy || mustDrain(sessionId),
        hasBacklog,
        haveUnconfirmed
      })
      if (returnedInput) step = 'break'
      getLogger()
        .child('chat')
        .info('chat.postturn.step', {
          sessionId,
          step,
          havePending: pendingMessageCount > 0,
          haveTasks,
          haveUnconfirmed,
          channelBusy,
          hasBacklog,
          taskCount,
          pendingMessageCount
        })
      // 세션 점유 신호(0153 F1) — `listen` 뿐 아니라 `flush`(held 를 연속 턴으로 잇는 경로)도
      // main 은 busy 다. 구 구조는 listen 스텝에서만 신호를 보내 renderer 가 이 구간을 idle 로
      // 오판했고, 그 창의 send 가 낙관 커밋 경로를 타 **잔여보다 앞에** 렌더됐다. 판정은
      // post-turn 의 순수 함수가 소유한다.
      if (postTurnHoldsSession(step)) beginListenPhase(sessionId, step === 'listen')

      if (step === 'break') {
        // 턴 체인 종료(0151 AC7 → 0154 개정) — 확정 신호가 오지 않은 예약을 orphaned 로 내려
        // **관측 가능하게만** 한다. 폐기하지 않는다. push 된 배치는 `priority:'next'` 로 CLI
        // 큐에 살아 있고 CLI 는 다음 턴 프롬프트로 정상 픽업한다 — 재주입(이중 전달)도
        // 폐기(유실)도 답이 아니고 옳은 것은 **기다리는 것**이다. 회수는 CLI 큐가 실제로
        // 사라지는 시점(채널 사망 → takeForRespawn / 세션 폐기 → dispose)이 맡는다.
        const orphaned = pendingMessages.orphanUnconfirmed(sessionId, lease.chainId)
        if (orphaned.length > 0) {
          getLogger()
            .child('chat')
            .info('chat.steer.orphaned', { sessionId, count: orphaned.length })
        }
        break
      }

      // listen·flush 공통 — 연속 설정을 다시 읽고(0126) 그 await 중 들어온 중단을 정착한다.
      const prepareNext = async (): Promise<
        Awaited<ReturnType<PostTurnDeps['prepareContinuation']>> | 'continue' | 'break'
      > => {
        const continuation = await deps.prepareContinuation(sessionId)
        if (lease.controller.signal.aborted) return 'break'
        const preparedTurn = deps.getActiveTurn()
        if (
          preparedTurn.controller.signal.aborted &&
          (!resumeAborted || preparedTurn.abortContinuation !== undefined)
        ) {
          // 소모한 중단은 재개하되 await 중 새로 들어온 Stop은 새 정책으로 다시 정착한다.
          return abortResumePolicy(preparedTurn.abortContinuation).resume ? 'continue' : 'break'
        }
        // A fresh tool or provider configuration can replace an idle channel. A
        // listener still needs the original channel for work produced before that change.
        const listenHasWork =
          step === 'listen' &&
          (runtime.channelBusy ||
            runtime.hasUnframedBacklog ||
            backgroundTasks.hasPending(sessionId))
        if (continuation.shouldRespawn && !listenHasWork && !mustDrain(sessionId))
          runtime.teardownChannel()
        return continuation
      }

      let preparedContinuation: Awaited<ReturnType<PostTurnDeps['prepareContinuation']>> | undefined
      if (step === 'listen') {
        // 유예를 1라운드로 묶는다(0154) — listen 을 여는 김에 미확정 예약을 orphaned 로 강등한다.
        // 강등해도 늦은 echo 는 여전히 확정할 수 있고(confirm 의 open 술어가 orphaned 포함),
        // haveUnconfirmed 는 submitted 만 세므로 다음 평가에서 break 에 정상 도달한다.
        if (haveUnconfirmed) pendingMessages.orphanUnconfirmed(sessionId, lease.chainId)
        const continuation = await prepareNext()
        if (continuation === 'break') break
        if (continuation === 'continue') continue
        // The explicit interrupt may settle while settings are being prepared.
        // Do not open an idle listener after its terminal event was already drained:
        // a held send-now input would then wait forever for another provider event.
        if (
          pendingMessages.pending(sessionId).length > 0 &&
          runtime.channelAlive &&
          !runtime.channelBusy &&
          !runtime.hasUnframedBacklog &&
          !mustDrain(sessionId)
        ) {
          step = 'flush'
          if (continuation.shouldRespawn) runtime.teardownChannel()
          preparedContinuation = continuation
        } else {
          const listenTurn = makeContinuationTurn(deps.getActiveTurn())
          supervisor.startResume(sessionId, listenTurn)
          deps.setActiveTurn(listenTurn)
          const listenRequest = buildListenRequest({
            base: request,
            sessionId,
            signal: listenTurn.controller.signal,
            continuation
          })
          // busy send 릴리즈 밸브 — 예약(held) 적재 직후 listen 프레임을 닫아 즉시 전환(0136).
          // CLI 가 자동 턴 진행 중이면 no-op(0143 유예) — terminal 자연 마감 후 루프가 flush.
          deps.listenRelease.set(sessionId, () => {
            if (!mustDrain(sessionId)) runtime.endListenFrame()
          })
          try {
            await coordinator.run(listenTurn, listenRequest, {
              sharedPathProjectId,
              kind: 'listen'
            })
          } finally {
            deps.listenRelease.delete(sessionId)
            supervisor.release(listenTurn)
          }
          continue
        }
      }

      // flush — 0126: 연속 턴 settings 신선도 재판정. providerKey 는 원 턴 키로 고정(선택
      // 변경은 다음 사용자 send 부터, 0119)하고 settings blob 만 재해석한다. 내용이 다르면
      // teardown — 아래 channelAlive 분기가 채널-사망 경로(takeForRespawn)로 자연 전환된다.
      const continuation = preparedContinuation ?? (await prepareNext())
      if (continuation === 'break') break
      if (continuation === 'continue' || (runtime.channelAlive && mustDrain(sessionId))) continue
      let contPreludes: SteerFlushBatch[] = []
      let batch: SteerFlushBatch | undefined
      if (runtime.channelAlive) {
        // 채널 생존 — held 병합 단일 배치(D4 1버블)를 pushTurn 프롬프트로(0151 AC1 — 확정 신호가
        // echo 가 아니라 첫 모델 출력).
        batch = pendingMessages.reserveHeld(sessionId, undefined, lease.chainId)
      } else {
        // 채널 사망 — respawn 이월 전체를 회수해 마지막을 본 프롬프트, 앞을 프렐류드로.
        const leftovers = pendingMessages.takeForRespawn(sessionId, lease.chainId)
        batch = leftovers.pop()
        contPreludes = leftovers
      }
      if (!batch) break
      deps.setInitialBatches([...contPreludes, batch])
      heldInitial = false
      const contTurn = makeContinuationTurn(deps.getActiveTurn())
      supervisor.startResume(sessionId, contTurn)
      deps.setActiveTurn(contTurn)
      const contRequest = buildFlushRequest({
        base: request,
        sessionId,
        signal: contTurn.controller.signal,
        batch,
        preludes: contPreludes,
        continuation
      })
      try {
        await coordinator.run(contTurn, contRequest, { sharedPathProjectId })
      } finally {
        supervisor.release(contTurn)
      }
    }
  } finally {
    unsubscribeChannelActivity()
    // listen phase 종료 신호(0143) — 정상 종료·break·중단·throw 전 경로에서 renderer 의
    // listening 상태를 반드시 내린다.
    endListenPhase()
  }
}

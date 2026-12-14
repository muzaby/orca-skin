import { reportError } from '../../../node/infra/error-report'
// TurnCoordinator — §A 가로축(turn pipeline)의 1급 구동체. 한 SessionRuntime 의 NormalizedEvent
// 스트림을 소비(consume)하고, 턴-로컬 상태를 reduce 하며, 세션 발행기(publish)로 내보낸다.
// 저장 송신과 발행은 발행기 경로가 정한다. retry 정책·중단/실패 정착(settle)·terminal 합성도 여기서 소유한다.
// 권한은 canUseTool 재진입 콜백(request.requestApproval)으로 통과시킨다.
//
// 레이어: L1 lifecycle. L3(persist·publish·title)를 import 하지 않고 turn-sinks 인터페이스로
// 주입받아 의존을 하향으로 유지한다(src/AGENTS.md). 컴포지션 루트(ipc/chat/send.ts)가
// concrete 를 배선한다. 0050 까지 ipc/chat/send.ts:handleChatSend 에 인라인이던 가로축을 동작
// 보존(behavior-preserving)으로 추출했다 — 0051 §A staging P1, handoff 0052.

import { receivedMessageId, userMessageId } from '../../../shared/message-id'
import { randomUUID } from 'node:crypto'
import type { ActiveTurnRef, ClassifiedError, NormalizedEvent } from '../../../shared/ipc'
import { activeTurnRef } from './active-turn-ref'
import { isModelOutputEvent } from '../../shared/model-output'
import type { AgentKind } from '../../../shared/agent-kind'
import type { ResponseBoundary } from '../../../shared/response-boundary'
import { isResponseDisplayEvent, responseBoundaryOutcome } from './response-boundary'
import type { TurnRequest } from '../../adapters/common/turn'
import { wireLog } from '../../../node/infra/ipc/wire-log'
import { getLogger } from '../../../node/infra/log/registry'
import type { TurnContext } from '../../../node/contracts/turn'
import type { GovernedLiveTurn } from '../../../node/contracts/ports'
import { turnPolicyFor, type TurnKind } from './turn-policy'
import type { BackgroundTaskPort } from './background-tasks'
import type { BackgroundSessionState } from '../../../shared/background-task'
import {
  settleOpenToolRuns,
  settleOrphanToolRuns,
  settleSubagentTask,
  stopLiveSubagent
} from './settle'
import type { TurnPersistSink } from './turn-sinks'
import type { SessionPublisher, TurnEmit } from '../../contracts/session-publisher'
import type { PendingMessageQueue } from './pending-message-queue'

const MAX_RETRIES = 2
export const RETRY_BACKOFF_MS = [1_000, 2_000] as const

// retry backoff 대기 — 턴 abort 시 즉시 reject 해 무의미한 대기를 끊는다.
export function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Aborted'))
      return
    }
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new Error('Aborted'))
      },
      { once: true }
    )
  })
}

// 코디네이터가 구동하는 런타임 표면 — OneShotSessionRuntime 이 구조적으로 만족한다.
// send() 1회 = adapter attempt 1회. retry(외부 재시도)는 코디네이터가 소유한다.
// `interrupt` 는 ManagedRuntime 과 같은 이유로 좁힌다(0151) — 런타임 거버넌스의 중단은 "턴 중단
// 표시" 이고, SDK 영수증(still_queued)은 captureInterruptReceipt 위임으로 별도 전달된다.
export interface CoordinatorRuntime extends GovernedLiveTurn {
  // 사용자 메시지를 하네스 삽입으로 확정하는 런타임(0354 · ADR-022) — 확정 신호(`input.echo`)는 처리기의 삽입
  // 표지이고 첫 모델 출력으로는 확정하지 않는다. 없으면 지금 확정(어댑터 echo · 첫 모델 출력)이다.
  readonly confirmsByInsertion?: boolean
  confirmRuntimeToolSession?(sessionId: string): void
  send(req: TurnRequest): AsyncIterable<NormalizedEvent>
  // listen 턴(0136) — 입력을 push 하지 않고 살아있는 채널의 프레임만 열어 CLI 가 스스로 여는
  // 자동 턴(백그라운드 서브에이전트 진행·task_notification·완료 알림 턴)을 소비한다. 어댑터
  // 계약(TurnRequest)의 모드 플래그가 아니라 런타임의 1급 능력이다(0149) — 어댑터가 결코 읽지
  // 않는 `listen` 불리언을 TurnRequest 에 싣는 대신 별도 메서드로 분리한다.
  listen(req: TurnRequest): AsyncIterable<NormalizedEvent>
}

// 프로젝트별 active turn 회계 포트 — lifecycle ActiveTurnTracker 가 만족.
// RuntimeSupervisor 의 active+idle runtime cap count 와 섞지 않는다.
interface ActiveTurnGate {
  begin(token: object, projectId: string | null, ref: ActiveTurnRef): void
  confirm(token: object, sessionId: string): void
  end(token: object): void
}

// This map belongs to one runtime response. A native prompt can represent several local
// preludes as well as its real input; keep every association until the provider identifies it.
class ResponseInputs {
  private readonly inputs = new Map<string, Set<string>>()
  private readonly received = new Set<string>()
  private promptKey?: string
  lastCommittedKey?: string

  constructor(private readonly promptUuid?: string) {}

  committed(key: string, uuid?: string, nativeId?: string): void {
    this.lastCommittedKey = key
    if (uuid !== undefined && uuid === this.promptUuid) this.promptKey = key
    for (const id of [uuid, nativeId]) {
      if (!id) continue
      const keys = this.inputs.get(id) ?? new Set<string>()
      keys.add(key)
      this.inputs.set(id, keys)
    }
  }

  receivedInput(key: string, uuid?: string, nativeId?: string): void {
    this.received.add(key)
    this.committed(key, uuid, nativeId)
  }

  owner(ids: readonly string[]): string | undefined {
    const keys = new Set(ids.flatMap((id) => [...(this.inputs.get(id) ?? [])]))
    if (this.promptKey && keys.has(this.promptKey)) return this.promptKey
    // A steer or prelude does not take over the response opened by an app submit.
    const only = keys.size === 1 ? keys.values().next().value : undefined
    return !this.promptUuid || (only && this.received.has(only)) ? only : undefined
  }
}

export interface TurnCoordinatorDeps<W> {
  runtime: CoordinatorRuntime
  // 세션 이벤트 출구 — 턴 스트림은 `turn`, 그 밖의 창 이벤트는 `relay` 로 낸다(ADR-016).
  publisher: SessionPublisher<W>
  // persist 는 저장 경로에만 직접 쓴다: steer flush·Ask 답변 합성.
  persist: TurnPersistSink<W>
  // 세션 승격 포트 — 새 세션 첫 턴의 pending→세션 키 전환만 필요(전체 레지스트리 아님).
  // 구조적 타입으로 features/sessions 직접 참조를 끊는다(수직 슬라이스 경계, 0062).
  registry: { promote(turn: TurnContext<W>, sessionId: string): void }
  classifyError: (err: unknown, phase: string) => ClassifiedError
  activeTurns: ActiveTurnGate
  pendingMessages?: PendingMessageQueue
  // 세션별 미정착 백그라운드 서브에이전트 추적 포트(0136) — started/settled 를 이벤트 루프에서
  // 갱신하고, chat-turn 의 턴-후 루프가 listen 턴 개시 조건으로 조회한다.
  backgroundTasks: BackgroundTaskPort
  persistResponseBoundaries: (kind: AgentKind) => boolean
  clock?: () => number
  newId?: () => string
}

export class TurnCoordinator<W = unknown> {
  constructor(private readonly deps: TurnCoordinatorDeps<W>) {}

  // 스트리밍/합성 이벤트를 `turn` 경로로 발행한다. 저장 송신 예외는 그대로 전파돼 턴 실패
  // (catch → settle → error)로 이어진다 — persist 실패=턴 실패 현행 보존.
  private emit(turn: TurnContext<W>, ev: NormalizedEvent): void {
    this.deps.publisher.publish({ route: 'turn', turn, event: ev })
  }

  // settle(중단/실패 정착) 경로용 fault-isolated emit — 이미 에러 처리/종료 정리 중이라
  // 구독자 throw 를 격리해 정착 루프가 끊기지 않게 한다(shutdown 의 try/catch 와 동형).
  private readonly settleEmit: TurnEmit<W> = (turn, ev) => {
    try {
      this.emit(turn, ev)
    } catch (err) {
      reportError({
        event: 'chat.turn-event.emit-failed',
        scope: 'chat',
        title: 'eventDeliveryFailed',
        level: 'warn',
        error: err,
        data: {
          isolated: true,
          phase: 'settle',
          message: String(err)
        }
      })
    }
  }

  // 결과 없이 끝난 도구 정착(0239)은 스트리밍 이벤트와 같은 실패 의미를 갖는다 — 버스 critical
  // 구독자(history) throw 는 턴 실패로 전파되고 catch 경로가 남은 실행을 `failed` 로 정착한다.
  private readonly streamEmit: TurnEmit<W> = (turn, ev) => this.emit(turn, ev)

  // 보존 판정에 쓸 정본 상태. 세션 id 가 아직 없으면 물을 대상이 없어 `undefined` 다 — 선별은
  // 그때 백그라운드 여부를 모른다고 보고 부모 있는 실행을 남긴다. 정본 이벤트를 못 본 세션은
  // 빈 상태를 받는다.
  private canonicalBackground(turn: TurnContext<W>): BackgroundSessionState | undefined {
    const sessionId = turn.dbSessionId
    return sessionId ? this.deps.backgroundTasks.getState(sessionId) : undefined
  }

  cancelSteer(sessionId: string, id: string): boolean {
    const item = this.deps.pendingMessages?.cancel(sessionId, id)
    return item != null
  }

  // user echo(input.echo) 관측 → 해당 steer 배치를 소비로 표시한다. echo 는 CLI 가 stdin
  // 주입 입력을 자기 컨텍스트로 흡수(drain)한 순간의 유일한 정밀 신호(명세 §6.1, handoff 0060
  // D1) — 0060 의 경계 관찰 근사(최상위 tool.call.completed settle/telemetry)를 대체한다.
  // uuid(게이트 flush 시 실은 pending queue 배치 uuid, D3·D4) 매칭 1차, echo 의 uuid 미보존 대비
  // 병합 텍스트 폴백. 매칭 실패(초기 프롬프트 echo 등)는 무시 — 허위 커밋이 구조적으로 불가능하다.
  private markSteerConsumed(
    turn: TurnContext<W>,
    ev: { sessionId: string; uuid?: string; text: string; nativeMessageId?: string }
  ): void {
    const sessionId = turn.dbSessionId
    if (!sessionId || ev.sessionId !== sessionId) return
    // 0151 — 신호를 종류로 실어 보낸다. 큐가 origin(steer/turn-open)과 대조해 **짝이 맞는 배치만**
    // 확정하므로, 늦게 도착한 턴-시작 echo 가 무해한 것이 우연이 아니라 구조적 거부가 된다.
    // uuid 가 실려 오면 큐는 uuid 로만 판정한다(텍스트 동일 배치 오확정 차단).
    const confirmed = this.deps.pendingMessages?.confirm(sessionId, {
      kind: 'echo',
      ...(ev.uuid !== undefined ? { uuid: ev.uuid } : {}),
      text: ev.text
    })
    // Only a matched receipt proves identity; text fallback alone must not bind native IDs.
    if (ev.uuid && ev.nativeMessageId && confirmed?.some((batch) => batch.uuid === ev.uuid)) {
      ;(turn.nativeInputIds ??= new Map()).set(ev.uuid, ev.nativeMessageId)
    }
  }

  // 소비 확정 배치를 배치 단위로 커밋(persist∥forward) — echo 배치가 끝난 지점에서 호출된다.
  // 턴 프롬프트·프렐류드·steer 게이트 배치가 전부 이 단일 경로로 user row 영속 + renderer
  // 승격(message.committed)된다(0067 AC6). 미소비 pending 은 남긴다(D2: 모델이 못 본 텍스트를
  // committed 로 굳히지 않는다).
  private async commitConsumed(
    turn: TurnContext<W>,
    inputs: ResponseInputs,
    beforeCommit: () => void
  ): Promise<void> {
    const sessionId = turn.dbSessionId
    const { pendingMessages, persist } = this.deps
    if (!sessionId || !pendingMessages) return
    for (const batch of pendingMessages.drainConfirmed(sessionId)) {
      beforeCommit()
      const nativeMessageId = turn.nativeInputIds?.get(batch.uuid)
      turn.nativeInputIds?.delete(batch.uuid)
      const messageKey = userMessageId(batch.ids)
      const messageId = await persist.commitUserMessage?.(turn, {
        messageKey,
        text: batch.text,
        createdAt: batch.createdAt,
        ...(nativeMessageId ? { nativeMessageId } : {}),
        ...(batch.requirements ? { requirements: batch.requirements } : {}),
        ...(batch.attachmentViews ? { attachmentViews: batch.attachmentViews } : {})
      })
      if (messageId == null) continue
      inputs.committed(messageKey, batch.uuid, nativeMessageId)
      this.deps.publisher.publish({
        route: 'relay',
        turn,
        event: {
          type: 'message.committed',
          messageKey,
          sessionId,
          ids: batch.ids,
          text: batch.text,
          ...(batch.requirements ? { requirements: batch.requirements } : {}),
          ...(batch.attachmentViews ? { attachmentViews: batch.attachmentViews } : {}),
          messageId,
          createdAt: batch.createdAt
        }
      })
    }
  }

  async run(
    turn: TurnContext<W>,
    request: TurnRequest,
    opts: { sharedPathProjectId: string | null; kind?: TurnKind }
  ): Promise<void> {
    const { runtime, persist, registry, classifyError, activeTurns } = this.deps
    const { sharedPathProjectId } = opts
    // 턴 종류별 정책은 turn-policy 단일 지점이 소유한다 — 동시 턴 계상·입력 push.
    const kind: TurnKind = opts.kind ?? 'user'
    const policy = turnPolicyFor(kind)

    // chat 턴 경계(0124 카탈로그) — started/completed/failed/cancelled 메타만 기록(원문 금지).
    // correlationId 는 chat-turn 의 runWithLogContext 컨텍스트에서 자동 주입된다(AC4).
    const log = getLogger().child('chat')
    const turnStartedAt = Date.now()
    let lastUsage: { model?: string; inputTokens?: number; outputTokens?: number } | undefined
    const turnMeta = (): Record<string, unknown> => ({
      ...((turn.dbSessionId ?? request.sessionId)
        ? { sessionId: turn.dbSessionId ?? request.sessionId }
        : {}),
      durationMs: Date.now() - turnStartedAt
    })
    log.info('chat.turn.started', {
      ...(request.sessionId ? { sessionId: request.sessionId } : {}),
      ...(request.model !== undefined ? { model: request.model } : {}),
      // listen 턴(0136) — 입력 없는 백그라운드 소비 턴 관측 구분.
      ...(kind === 'listen' ? { listen: true } : {})
    })

    // 턴-시작 배치(프렐류드+프롬프트)는 **응답 시작 = 소비 증거**(0069, 사용자 확정) — 모델이
    // 출력을 냈다는 것은 턴을 연 입력을 이미 봤다는 뜻이다(CLI 는 턴 시작에 프렐류드+프롬프트를
    // coalesce 소비, 명세 C9). echo 를 기다리지 않으므로 user row 가 항상 첫 영속 어시스턴트
    // 파트보다 먼저 커밋된다(도구-first 턴의 재로드 정렬 창 소멸 — 0068 실측: echo 는 모델 출력
    // 시작 이후 도착). steer(mid-turn 게이트 flush)는 응답 진행이 소비 증거가 못 되므로(D2)
    // echo 가 유일한 신호로 유지된다. 늦게 도착하는 턴-시작 echo 는 consumed 배치 매칭 실패로
    // 무해(markConsumed 는 미소비만 매칭).
    const turnOpenUuids = [
      ...(request.preludes?.map((batch) => batch.uuid) ?? []),
      ...(request.promptUuid !== undefined ? [request.promptUuid] : [])
    ]
    let turnOpenConsumed = turnOpenUuids.length === 0
    // 삽입 확정(0354) — 세션 id 를 알기 전(새 세션의 첫 입력)에 온 확정 신호는 세션 확정 뒤에 적용한다.
    const byInsertion = runtime.confirmsByInsertion === true
    const earlyInsertions: Extract<NormalizedEvent, { type: 'input.echo' }>[] = []

    const inputs = new ResponseInputs(policy.pushesInput ? request.promptUuid : undefined)
    let publishedFailure = false
    const boundariesByUser = new Map<string, string>()
    const now = this.deps.clock ?? Date.now
    const publishFailure = async (
      event: Extract<NormalizedEvent, { type: 'error' }>,
      occurredAt: number
    ): Promise<void> => {
      // Neither a provider nor a cached event can supply the data host's receipt.
      const { responseInputIds, nativeMessageId, error, sessionId } = event
      const clean = { type: 'error' as const, error, ...(sessionId ? { sessionId } : {}) }
      const owner =
        sessionId && turn.dbSessionId === sessionId && !turn.controller.signal.aborted
          ? inputs.owner(responseInputIds ?? [])
          : undefined
      if (!owner || !persist.commitFailure) {
        this.emit(turn, clean)
        return
      }
      if (publishedFailure) return
      publishedFailure = true
      const receipt = await persist.commitFailure(
        turn,
        { ...clean, ...(nativeMessageId ? { nativeMessageId } : {}) },
        {
          ownerUserMessageKey: owner,
          occurredAt,
          failureId: (this.deps.newId ?? randomUUID)(),
          ...(boundariesByUser.has(owner)
            ? { responseBoundaryId: boundariesByUser.get(owner) }
            : {})
        }
      )
      if (receipt)
        this.emit(turn, { ...clean, messageKey: receipt.assistantMessageKey, failure: receipt })
    }

    let boundaryId: string | undefined
    let boundaryFailed = false
    let boundaryAborted = false
    let boundaryTerminal = false
    const closeBoundary = (
      forced?: Extract<ResponseBoundary, { phase: 'end' }>['outcome']
    ): void => {
      if (!boundaryId || !turn.dbSessionId) return
      const id = boundaryId
      boundaryId = undefined
      const outcome =
        forced ??
        responseBoundaryOutcome({
          aborted: boundaryAborted || turn.controller.signal.aborted,
          failed: boundaryFailed,
          terminal: boundaryTerminal
        })
      this.emit(turn, {
        type: 'response.boundary',
        sessionId: turn.dbSessionId,
        boundary: { phase: 'end', id, outcome }
      })
    }
    const closeBeforeUser = (): void => closeBoundary('unknown')
    const closeAfterFailure = (): void => {
      // 정착 중의 저장 오류는 원래 실행/저장 실패를 덮지 않는다.
      try {
        closeBoundary()
      } catch (err) {
        log.warn('chat.response-boundary.close-failed', { message: String(err) })
      }
    }

    let terminalForwarded = false
    const deliverAbortTerminal = (): void => {
      if (!turn.controller.signal.aborted || terminalForwarded || turn.abortAcknowledged) return
      settleOpenToolRuns(
        turn,
        this.settleEmit,
        'aborted',
        turn.dbSessionId ? this.deps.backgroundTasks.getState(turn.dbSessionId) : undefined
      )
      try {
        persist.finalizeTurn?.(turn)
      } catch (err) {
        // DB 마감 실패가 화면의 턴 종료까지 막지는 않는다. 미완성 기록은 부팅 시 복구한다.
        log.warn('chat.turn.finalize-failed', { message: String(err) })
      }
      this.deps.publisher.publish({
        route: 'relay',
        turn,
        event: {
          type: 'turn.aborted',
          ...(turn.dbSessionId ? { sessionId: turn.dbSessionId } : {}),
          reason: 'interrupted'
        }
      })
      turn.abortAcknowledged = true
      terminalForwarded = true
    }
    // 턴 signal과 장수명 채널 signal은 별개다. controller만 중단된 경로도 프레임을 닫는다.
    // abortTurn이 이미 런타임을 중단했다면 interrupt를 반복하지 않는다.
    const abortRuntime = (): void => {
      if (!runtime.cancelled) runtime.markAborted?.('user_cancelled')
    }
    turn.controller.signal.addEventListener('abort', abortRuntime, { once: true })
    try {
      if (turn.controller.signal.aborted) {
        deliverAbortTerminal()
        return
      }
      for (let attempt = 0; ; attempt += 1) {
        let eventsReceived = 0
        let sawTerminal = false
        let streamThrew = false
        try {
          // send() 가 query() 를 즉시 시작하므로 try 안에서 호출 — 동기 throw 도 동일 경로로 분류.
          turn.live = runtime
          const events = policy.pushesInput ? runtime.send(request) : runtime.listen(request)
          // listen 턴(0143)은 동시 턴 회계에 계상하지 않는다 — 백그라운드 대기는 사용자 관점의
          // "진행 중 작업" 이 아니라 수신 대기라, 프로젝트 동시 턴 경고를 오점화하지 않는다.
          if (policy.countsAsActive)
            activeTurns.begin(turn, sharedPathProjectId, activeTurnRef(turn))
          try {
            const observeStream = async function* (): AsyncIterable<NormalizedEvent> {
              try {
                yield* events
              } catch (error) {
                streamThrew = true
                throw error
              }
            }
            for await (const rawEv of observeStream()) {
              const coerced =
                rawEv.type === 'session.updated'
                  ? { ...rawEv, patch: { ...rawEv.patch, agentKind: turn.agentKind } }
                  : rawEv
              // settled background enrich(0143) — 정본이 실제 백그라운드로 본 태스크의 권위 정착에
              // background:true 를 실어 renderer 완료 통지·writer 영속(subagent_notice)의 권위
              // 신호로 삼는다. 판정은 정본 호출·작업 기록이다(`isAsyncLaunched`).
              //
              // **사용자가 중단한 태스크는 제외한다**(0143 결정, 0204 §10 EP-06): 자기 행위의 완료
              // 통지는 소음이다 — stoppedSubagents 를 직접 본다.
              const ev =
                coerced.type === 'subagent.task' &&
                coerced.phase === 'settled' &&
                !turn.stoppedSubagents.has(coerced.toolUseId) &&
                turn.dbSessionId &&
                this.deps.backgroundTasks.isAsyncLaunched(turn.dbSessionId, coerced.toolUseId)
                  ? { ...coerced, background: true }
                  : coerced
              if (
                ev.type === 'error' &&
                ev.sessionId &&
                turn.dbSessionId &&
                ev.sessionId !== turn.dbSessionId
              )
                continue
              const failureAt = ev.type === 'error' ? now() : 0
              eventsReceived += 1
              // 예약 상태는 채널 pump가 수신/종료 순서대로 activity에 전달한다. 지연된
              // 프레임의 원시 이벤트를 다시 relay하면 채널 종료 뒤 옛 예약이 되살아난다.
              if (ev.type === 'session.schedules') continue
              // input.echo — main 내부 steer 커밋 신호(renderer 미전달·미영속). 소비 표시만 하고
              // 다음 이벤트로 넘어간다. echo 는 drain 배치 동안 연속으로 오므로(명세 §6.2), 실제
              // flush 는 배치가 끝난 첫 비-echo 이벤트에서 일괄 수행된다(0059 요구 4 단일 버블 유지).
              if (ev.type === 'input.echo') {
                // input.echo 는 renderer 미전달이라 sendChatEvent 의 wire 기록(ipc.wire.event)에 안
                // 잡힌다 — echo↔어시스턴트 스트림 순서 실측(0068 AC7)을 위해 여기서 직접 남긴다.
                wireLog('input.echo', { uuid: ev.uuid, text: ev.text.slice(0, 80) })
                if (byInsertion && !turn.dbSessionId) earlyInsertions.push(ev)
                else this.markSteerConsumed(turn, ev)
                continue
              }
              // tool.call.retracted — main 내부 철회 신호(0239 EP-03 ④, renderer 미전달·미영속).
              // 지목된 id 중 아직 열린 것만 즉시 정착한다 — 폴백 재시도 동안 spinner 를 남기지 않는다.
              if (ev.type === 'tool.call.retracted') {
                settleOrphanToolRuns(turn, this.streamEmit, 'retracted', undefined, ev.toolRunIds)
                continue
              }
              // 공급자가 받은 예약/채널 프롬프트는 앱의 전송 큐와 별개다. 응답 앞에 같은
              // user 커밋 경로로 기록하고, origin을 원문과 함께 보존한다.
              if (ev.type === 'input.received') {
                if (!turn.dbSessionId || ev.sessionId !== turn.dbSessionId) continue
                await this.commitConsumed(turn, inputs, closeBeforeUser)
                closeBeforeUser()
                const createdAt = Date.now()
                const messageKey = receivedMessageId(
                  ev.uuid,
                  ev.nativeMessageId,
                  this.deps.newId ?? randomUUID
                )
                const messageId = await persist.commitUserMessage?.(turn, {
                  messageKey,
                  text: ev.text,
                  createdAt,
                  origin: ev.origin,
                  ...(ev.nativeMessageId ? { nativeMessageId: ev.nativeMessageId } : {})
                })
                if (messageId != null) {
                  inputs.receivedInput(messageKey, ev.uuid, ev.nativeMessageId)
                  this.deps.publisher.publish({
                    route: 'relay',
                    turn,
                    event: {
                      type: 'message.committed',
                      messageKey,
                      sessionId: ev.sessionId,
                      ids: [],
                      text: ev.text,
                      messageId,
                      createdAt,
                      origin: ev.origin
                    }
                  })
                }
                continue
              }
              // 턴-시작 배치 소비 판정(0069) — 첫 모델 출력 관측 시 프렐류드+프롬프트를 일괄
              // 소비 표시한다. 바로 아래 commitConsumed 가 같은 이벤트의 persist 전에 커밋한다.
              if (
                !turnOpenConsumed &&
                turn.dbSessionId &&
                'sessionId' in ev &&
                ev.sessionId === turn.dbSessionId &&
                isModelOutputEvent(ev) &&
                !('parentToolRunId' in ev && ev.parentToolRunId)
              ) {
                // 삽입 확정 런타임은 첫 모델 출력으로 확정하지 않는다(0354) — 응답 경계 판정만 남는다.
                if (!byInsertion)
                  this.deps.pendingMessages?.confirm(turn.dbSessionId, {
                    kind: 'model-output',
                    uuids: turnOpenUuids
                  })
                turnOpenConsumed = true
              }
              // echo 배치 종료 지점 — 소비 확정분을 이 이벤트의 persist *전에* flush 해 DB 정렬
              // [응답-전][steer user][응답-후] 를 보존한다(persistSteerUserMessage 가 진행 중
              // assistant 를 마감·리셋). telemetry 만 예외로 persist 후 flush — usage messageId
              // 링크·assistant 마감이 끝난 뒤여야 한다(0060).
              // 턴 terminal 직전 정착(0239 EP-02 ①②) — SDK 는 턴의 assistant·user 메시지를 모두 보낸
              // 뒤 result 를 보내므로, 이 시점에 결과가 없는 실행은 폐기된 것이다(D-004). history 가
              // assistant 를 마감하고 renderer 가 턴을 닫기 **전에**, steer 커밋이 새 메시지를 열기
              // **전에** 방출해야 결과가 원래 도구 카드와 같은 메시지에 짝지어진다.
              if (ev.type === 'telemetry' || ev.type === 'error') {
                settleOrphanToolRuns(
                  turn,
                  this.streamEmit,
                  'no_result',
                  this.canonicalBackground(turn)
                )
              }
              if (ev.type !== 'telemetry') await this.commitConsumed(turn, inputs, closeBeforeUser)
              if (
                this.deps.persistResponseBoundaries(turn.agentKind) &&
                turn.dbSessionId &&
                turnOpenConsumed &&
                !boundaryId &&
                isResponseDisplayEvent(ev)
              ) {
                boundaryId = randomUUID()
                if (inputs.lastCommittedKey)
                  boundariesByUser.set(inputs.lastCommittedKey, boundaryId)
                boundaryFailed = false
                boundaryAborted = false
                boundaryTerminal = false
                this.emit(turn, {
                  type: 'response.boundary',
                  sessionId: turn.dbSessionId,
                  boundary: { phase: 'begin', id: boundaryId }
                })
              }
              if (boundaryId) {
                if (ev.type === 'error') boundaryFailed = true
                if (ev.type === 'turn.aborted') boundaryAborted = true
                if (ev.type === 'telemetry') boundaryTerminal = true
              }
              if (ev.type === 'telemetry' || ev.type === 'error' || ev.type === 'turn.aborted') {
                sawTerminal = true
              }
              if (ev.type === 'telemetry' && ev.usage) {
                lastUsage = {
                  ...(ev.usage.model !== undefined ? { model: ev.usage.model } : {}),
                  ...(ev.usage.inputTokens !== undefined
                    ? { inputTokens: ev.usage.inputTokens }
                    : {}),
                  ...(ev.usage.outputTokens !== undefined
                    ? { outputTokens: ev.usage.outputTokens }
                    : {})
                }
              }
              // 단일 출구 — 발행기가 단계 순서(저장 송신→제목→세션 중계)를 지킨다. usage 가
              // history 의 reset 전에 messageId 를 읽고, title 이 relay 전에 트리거되는 순서 불변식은
              // bootstrap 의 등록 순서가 소유한다. promote 는 emit 반환 후(=relay 후) 실행 — 동기
              // publish 이라 "발행 후 새-채팅 pending 턴 승격" 순서가 자동 보존된다.
              // 핸드오프 자동 메시지 에코는 send 수리 직후(턴 시작 전)에 처리한다(0064 r4) —
              // SDK init 지연 시 압축 요약이 에코보다 먼저 렌더되는 역순을 구조적으로 차단.
              if (ev.type === 'error') await publishFailure(ev, failureAt)
              else this.emit(turn, ev)
              if (ev.type === 'telemetry' || ev.type === 'error' || ev.type === 'turn.aborted') {
                terminalForwarded = true
              }
              if (ev.type === 'session.updated') {
                // 세션 id 확정 — 새 세션의 pending queue 키(clientKey)를 실 id 로 재바인딩해
                // 이후 echo 매칭(markSteerConsumed = dbSessionId 키)이 성립하게 한다(0067 AC9).
                if (turn.queueKey && turn.queueKey !== ev.sessionId) {
                  this.deps.pendingMessages?.rekey(turn.queueKey, ev.sessionId)
                }
                registry.promote(turn, ev.sessionId)
                activeTurns.confirm(turn, ev.sessionId)
                runtime.confirmRuntimeToolSession?.(ev.sessionId)
                // 턴-국소 훅 (0211) — promote 와 같은 자리다. 여기가 세션 id 를 처음 아는
                // 지점이고, 무엇을 할지는 이 훅을 심은 컴포지션 루트가 안다.
                turn.onSessionConfirmed?.(ev.sessionId)
                // 세션 확정 전에 온 삽입 확정(0354) — 다음 이벤트의 커밋에서 사용자 메시지가 된다.
                for (const early of earlyInsertions.splice(0)) this.markSteerConsumed(turn, early)
              }
              // AskUserQuestion tool 호출 도착 → id 페어링 큐 적재 + 답변 매칭 시도(answers 는 SDK
              // 가 스트림으로 안 돌려주므로 합성). tool_use id 가 답변보다 먼저 올 수도 있다.
              if (ev.type === 'tool.call.started' && ev.toolName === 'AskUserQuestion') {
                turn.askPendingIds.push(ev.toolRunId)
                persist.flushAskAnswers(turn, turn.owner)
              }
              // 백그라운드 상태(대기·live 집합·레벨 신호)는 provider 경로가 정본 이벤트로만 만든다.
              // 여기서는 `subagent.task`·도구 결과로 그 상태를 짐작하지 않는다.
              // 서브에이전트(Task) task_id 매핑 — stopSubagent 가 toolUseId 로 찾는다. 이미 중단
              // 클릭된 서브에이전트면 도착 즉시 라이브 정지.
              if (ev.type === 'subagent.task' && ev.taskId) {
                turn.subagentTaskIds.set(ev.toolUseId, ev.taskId)
                if (turn.stoppedSubagents.has(ev.toolUseId)) {
                  void stopLiveSubagent(
                    turn.live,
                    ev.toolUseId,
                    ev.taskId,
                    // 정본이 백그라운드로 본 태스크만 backgroundTask 선행을 생략한다(0143).
                    turn.dbSessionId
                      ? this.deps.backgroundTasks.isAsyncLaunched(turn.dbSessionId, ev.toolUseId)
                      : false
                  )
                }
              }
              // subagent_type 매핑 — 재호출 차단(blockedSubagents)에 쓸 타입.
              if (ev.type === 'subagent.task' && ev.subagentType) {
                turn.subagentTypes.set(ev.toolUseId, ev.subagentType)
              }
              // settled(foreground/background 공통 권위 종료) → 부모 Task 와 열린 child 정착.
              if (ev.type === 'subagent.task' && ev.phase === 'settled') {
                settleSubagentTask(turn, this.settleEmit, ev)
              }
              // 열린 도구 추적 — 중단 시 합성 결과로 정착할 대상(settleOpenToolRuns).
              if (ev.type === 'tool.call.started') {
                turn.openToolRuns.set(
                  ev.toolRunId,
                  ev.parentToolRunId !== undefined ? { parentToolRunId: ev.parentToolRunId } : {}
                )
              } else if (ev.type === 'tool.call.completed') {
                turn.openToolRuns.delete(ev.toolRunId)
              }
              // telemetry(턴 종료)는 persist 이후에 소비 확정분을 flush — usage messageId 링크와
              // assistant 마감을 보존한다. 미소비 pending 은 여기서도 flush 하지 않는다(D2).
              if (ev.type === 'telemetry') await this.commitConsumed(turn, inputs, closeBeforeUser)
            }
          } finally {
            if (policy.countsAsActive) activeTurns.end(turn)
          }
          // 스트림이 terminal 없이 끝났고 abort 도 아니면 합성 telemetry 로 턴을 마감(버스 팬아웃).
          if (!sawTerminal && !turn.controller.signal.aborted) {
            const ev = {
              type: 'telemetry',
              sessionId: turn.dbSessionId ?? request.sessionId ?? ''
            } as const
            // terminal 없이 끝난 스트림도 같은 정착을 거친다(0239 EP-02 ③).
            settleOrphanToolRuns(turn, this.streamEmit, 'no_result', this.canonicalBackground(turn))
            this.emit(turn, ev)
            terminalForwarded = true
            // 스트림이 경계 없이 끝났어도 *소비 확정분* 은 flush 한다. 미소비 pending 은 큐에
            // 남긴다 — 모델이 못 본 텍스트를 committed 로 굳히지 않고 다음 chat:send 로 이월(D2).
            await this.commitConsumed(turn, inputs, closeBeforeUser)
          }
          deliverAbortTerminal()
          closeBoundary()
          if (turn.controller.signal.aborted) log.info('chat.turn.cancelled', turnMeta())
          else log.info('chat.turn.completed', { ...turnMeta(), ...lastUsage })
          return
        } catch (err) {
          if (turn.controller.signal.aborted) {
            deliverAbortTerminal()
            closeAfterFailure()
            log.info('chat.turn.cancelled', turnMeta())
            return
          }
          const failureAt = now()
          const error = classifyError(err, 'sendMessage')
          const staleSubmission =
            err instanceof Error && err.message.startsWith('submission_stale:')
          // 어댑터 소유 분류기(0016) — provider 는 어댑터가 자기 id 로 채운다. 표시용, 분기 미사용.
          const fail = async (): Promise<void> => {
            sawTerminal = true
            boundaryFailed = true
            settleOpenToolRuns(
              turn,
              this.settleEmit,
              'failed',
              turn.dbSessionId ? this.deps.backgroundTasks.getState(turn.dbSessionId) : undefined
            )
            // ClassifiedError 의 category/message 만 — 원문 cause 는 serializeError 경유(redaction 통과).
            log.error('chat.turn.failed', err, { ...turnMeta(), category: error.category })
            if (streamThrew) await this.commitConsumed(turn, inputs, closeBeforeUser)
            const event = {
              type: 'error' as const,
              ...(turn.dbSessionId ? { sessionId: turn.dbSessionId } : {}),
              error
            }
            if (streamThrew && request.promptUuid && inputs.owner([request.promptUuid])) {
              await publishFailure({ ...event, responseInputIds: [request.promptUuid] }, failureAt)
            } else {
              this.deps.publisher.publish({ route: 'relay', turn, event: event })
            }
            terminalForwarded = true
            closeAfterFailure()
          }
          // 입력을 보내는 턴은 같은 예약을 다시 보낼 수 있을 때만 재시도한다 — 예약이 되돌려졌거나
          // 다른 경로로 넘어갔으면 다음 spawn 이 `submission_stale` 로 원인을 가린다. 검사는 상태를
          // 바꾸지 않고(backoff 중 Stop 은 AS-IS 그대로), 재개방은 backoff 뒤 재전송 직전에 한다.
          if (
            error.retryable &&
            !staleSubmission &&
            eventsReceived === 0 &&
            attempt < MAX_RETRIES &&
            !turn.controller.signal.aborted &&
            (!policy.pushesInput || request.canReopenInitialSubmission?.() !== false)
          ) {
            log.warn('chat.turn.retrying', {
              ...turnMeta(),
              attempt: attempt + 1,
              maxRetries: MAX_RETRIES,
              category: error.category,
              message: error.message
            })
            this.deps.publisher.publish({
              route: 'relay',
              turn,
              event: {
                type: 'turn.retrying',
                ...(turn.dbSessionId ? { sessionId: turn.dbSessionId } : {}),
                attempt: attempt + 1,
                maxRetries: MAX_RETRIES,
                error
              }
            })
            try {
              await abortableDelay(RETRY_BACKOFF_MS[attempt] ?? 2_000, turn.controller.signal)
            } catch {
              deliverAbortTerminal()
              closeAfterFailure()
              return
            }
            if (policy.pushesInput && request.reopenInitialSubmission?.() === false) {
              await fail()
              return
            }
            continue
          }
          await fail()
          return
        }
      }
    } finally {
      turn.controller.signal.removeEventListener('abort', abortRuntime)
    }
  }
}

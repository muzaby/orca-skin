// 턴 저장 스트림의 보내는 끝 (0324 EP-15 · AR-13 · SD-07 · MD-09 · AC39·AC40·AC44 · 0362 ADR-027).
//
// 입력은 세션 이벤트다. 송신기는 메시지 묶음 키를 매기고(D-012 K1–K6), 저장 스트림으로 보내고, 같은 이벤트를 화면으로
// 중계한다(같은 객체 또는 이 송신기가 만든 화면 사본). 규칙:
// - 턴 이벤트: 보내고 기다리지 않는다. 화면 중계는 저장을 기다리지 않는다(D-039).
// - 산출물 참조를 싣는 이벤트(산출물 게시 · 도구 결과의 게시 영수증): DB 가 확인한 참조만 화면에 실을 수 있어
//   응답을 기다리고, 같은 세션의 뒤 중계는 그 뒤로 줄을 선다.
// - 질문 답: 턴 상태를 고치고 정착 중계를 한 뒤, 데이터 호스트에는 결과만 보낸다(MD-09).
// - 사용자 메시지 커밋: DB 가 만든 메시지 id 를 응답으로 받는다.
// - 백그라운드 기록: 응답(기록 완료) 뒤에만 공개한다.
// - 저장 실패 통지: 그 턴을 오류로 끝내고 이후 그 턴의 입력을 보내지 않는다.
// - 피어 포트 닫힘(데이터 호스트 사망): 활성 턴을 모두 오류로 끝낸다(AC44).
// - 계획 검토 입력: 권한 요청 사실에서 만들어 저장 스트림으로 보낸다(`persist`, 승인 배선이 부른다).

import type { TurnFailureReceipt } from '../../../shared/ipc'
import type { SessionEvent, ToolSettlement } from '../../../shared/session-events'
import type { BackgroundFact, ProviderRecord } from '../../../shared/background-task'
import { backgroundSessionEvent } from '../../../shared/background-session-event'
import { planReviewToolInput } from '../../../shared/plan-review-input'
import { segmentOf } from '../../../shared/session-segment'
import {
  acpOf,
  errorOf,
  isSyntheticEvent,
  subagentOf,
  toolFinalOf,
  toolStartOf,
  turnEndOf,
  usageOf,
  type SubagentFacts
} from '../../contracts/session-facts'
import { assistantMessageId } from '../../../shared/message-id'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { artifactReceiptId } from '../../../node/features/history/artifact-receipt'
import type { TurnPersistSink } from '../../features/chat/turn-sinks'
import type { PeerLink } from '../../../node/infra/ipc/peer-link'
import {
  TURN_BEGIN_FIELDS,
  TURN_LIVE_FIELDS,
  type TurnAskAnswer,
  type TurnBegin,
  type UserCommitResult
} from '../../../node/shared/peer-protocol'

export interface PersistenceSenderDeps {
  newId(): string
  link: Pick<PeerLink<'agent'>, 'notify' | 'request' | 'onClosed'>
  // 화면 중계(세션 이벤트) — 그 턴의 순서대로 부른다.
  sendEvent(owner: ClientRef, ev: SessionEvent): void
  // 저장이 실패한 턴·데이터 호스트를 잃은 턴을 끝낸다(런타임 취소 + 오류 이벤트 1).
  failTurn(turn: TurnContext<ClientRef>, message: string): void
}

export interface PersistenceSender extends TurnPersistSink<ClientRef> {
  // 발행기 `turn` 경로의 저장 송신 — 저장 스트림으로 보낸다. 같은 이벤트를 `relay` 가 중계한다.
  onTurnEvent(turn: TurnContext<ClientRef>, ev: SessionEvent): void
  // 세션 순서 중계 — 확인을 기다리는 이벤트가 있으면 그 뒤로 줄을 선다.
  relay(turn: TurnContext<ClientRef>, ev: SessionEvent): void
  // 백그라운드 사실은 세션 이벤트(`provider.event`), 원본 메시지는 저장 규약 기록(`provider.record`).
  persistProviderEvent(event: BackgroundFact | ProviderRecord, committed: () => void): void
  forgetProviderSession(sessionId: string): void
  // 데이터 호스트가 보낸 통지(`turn.persistFailed`).
  onNotify(method: string, payload: unknown): void
}

export const PERSIST_PEER_LOST = '데이터 호스트와의 연결이 끊겨 턴을 끝냈습니다.'

interface TurnState {
  key: string
  turn: TurnContext<ClientRef>
  live: Record<string, unknown>
  // 확인을 기다리는 산출물 이벤트 수 — 0 보다 크면 같은 세션의 뒤 중계가 줄을 선다.
  pending: number
  failed: boolean
  messageKey?: string
  currentUserKey?: string
  // 실행 중이 된 도구 호출 id → 그 호출이 쓰인 메시지 묶음 키(끝 상태 갱신의 소유 키).
  callKeys: Map<string, string>
  // 채널 세션의 지금 열린 Work 구간 id(running 의 `_meta`) — 그 구간의 첫 소유자 아닌 내용이 쓰인 메시지를 묶는다.
  segment?: string
  boundaryKeys: Map<string, string>
}

// 세션 하나의 중계 줄(0346 D-008) — 같은 세션의 어느 턴이든 확인을 기다리면 뒤 중계가 받은 순서대로 선다.
interface RelayLine {
  // 확인을 기다리는 이벤트가 있는 이 세션의 턴.
  waiting: Set<TurnState>
  queue: Array<{ turn: TurnContext<ClientRef>; screen: SessionEvent[] }>
}

function pick(turn: object, keys: readonly string[]): Record<string, unknown> {
  const source = turn as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of keys) if (source[key] !== undefined) out[key] = structuredClone(source[key])
  return out
}

function changed(previous: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)])
  for (const key of keys) {
    if (JSON.stringify(previous[key]) !== JSON.stringify(next[key])) return true
  }
  return false
}

const ooOf = (ev: SessionEvent): Record<string, unknown> =>
  (ev as { oo?: Record<string, unknown> }).oo ?? {}

function setOo(ev: SessionEvent, patch: Record<string, unknown>): void {
  ;(ev as { oo?: Record<string, unknown> }).oo = { ...ooOf(ev), ...patch }
}

// 칸 하나를 뺀 사본 — 저장 스트림과 화면이 같은 원천을 두되 서로 다른 칸을 싣게 한다.
function without(ev: SessionEvent, field: string): SessionEvent {
  const oo = { ...ooOf(ev) }
  delete oo[field]
  return { ...ev, oo } as SessionEvent
}

// 저장 스트림의 몫 — 하네스 갱신(ACP) · 세션 확정 패치 · 정착 · 산출물. 중계만 하는 세션 이벤트는 저장하지 않는다.
function storable(ev: SessionEvent): boolean {
  if (ev.acp !== undefined) return true
  const oo = ooOf(ev)
  return oo.patch !== undefined || oo.settled !== undefined || ev.type === 'artifact.published'
}

// 산출물 확인이 필요한 사건 — 산출물 게시(출력 파일 담기) · 도구 결과의 게시 영수증.
function needsConfirmation(ev: SessionEvent): boolean {
  if (ev.type === 'artifact.published') return true
  const settled = ooOf(ev).settled as ToolSettlement | undefined
  if (settled !== undefined) return artifactReceiptId(settled.result) !== null
  if (toolFinalOf(ev) !== undefined) {
    const update = acpOf(ev) as { rawOutput?: unknown } | undefined
    return artifactReceiptId(update?.rawOutput) !== null
  }
  return false
}

// 백그라운드 서브에이전트 완료 통지(0143 · 0149) — 저장 파트와 화면 알림의 공통 사실.
function noticeOf(
  ev: SessionEvent,
  facts: SubagentFacts,
  messageKey: string | undefined
): SessionEvent<'session.task'> {
  return {
    type: 'session.task',
    sessionId: ev.sessionId,
    oo: {
      ...(messageKey !== undefined ? { messageKey } : {}),
      notice: {
        toolCallId: facts.toolUseId,
        ...(facts.status !== undefined ? { status: facts.status } : {}),
        ...(facts.durationMs !== undefined ? { durationMs: facts.durationMs } : {}),
        ...(facts.summary !== undefined ? { summary: facts.summary } : {})
      }
    }
  } as SessionEvent<'session.task'>
}

export function createPersistenceSender(deps: PersistenceSenderDeps): PersistenceSender {
  let seq = 0
  const states = new WeakMap<TurnContext<ClientRef>, TurnState>()
  const byKey = new Map<string, TurnState>()
  const fresh = (): string => assistantMessageId(deps.newId())

  const stateOf = (turn: TurnContext<ClientRef>): TurnState => {
    let state = states.get(turn)
    if (state) return state
    const backend = (turn as { titleAdapter?: { id?: string } }).titleAdapter?.id ?? ''
    state = {
      key: `turn_${++seq}`,
      turn,
      live: pick(turn, TURN_LIVE_FIELDS),
      pending: 0,
      failed: false,
      callKeys: new Map(),
      boundaryKeys: new Map()
    }
    states.set(turn, state)
    byKey.set(state.key, state)
    const begin: TurnBegin = {
      turnKey: state.key,
      backend,
      fields: { ...pick(turn, TURN_BEGIN_FIELDS), ...state.live }
    }
    deps.link.notify('turn.begin', begin)
    return state
  }

  // 바뀐 도중 필드가 있으면 다음 입력에 싣는다.
  const envelope = (state: TurnState): { turnKey: string; fields?: Record<string, unknown> } => {
    const live = pick(state.turn, TURN_LIVE_FIELDS)
    if (!changed(state.live, live)) return { turnKey: state.key }
    state.live = live
    return { turnKey: state.key, fields: live }
  }

  const sessionLines = new Map<string, RelayLine>()
  const turnLines = new WeakMap<TurnContext<ClientRef>, RelayLine>()
  // 세션 id 를 알면 그 세션의 줄, 아직 모르면 그 턴만의 줄이다.
  const lineOf = (turn: TurnContext<ClientRef>): RelayLine => {
    const id = turn.dbSessionId
    let line = id ? sessionLines.get(id) : turnLines.get(turn)
    if (!line) {
      line = { waiting: new Set(), queue: [] }
      if (id) sessionLines.set(id, line)
      else turnLines.set(turn, line)
    }
    return line
  }

  // onTurnEvent 가 정한 화면 목록 — relay 가 같은 이벤트를 받을 때 쓴다(없으면 그 이벤트 자체).
  const stashed = new WeakMap<SessionEvent, SessionEvent[]>()

  const emitScreen = (owner: ClientRef, screen: readonly SessionEvent[]): void => {
    for (const se of screen) deps.sendEvent(owner, se)
  }

  // 기다리는 턴이 없으면 줄을 받은 순서대로 내보낸다.
  const drain = (line: RelayLine): void => {
    while (line.waiting.size === 0 && line.queue.length > 0) {
      const item = line.queue.shift()!
      emitScreen(item.turn.owner, item.screen)
    }
  }

  // 그 턴의 줄을 내보내고, 빈 세션 줄은 지운다.
  const release = (turn: TurnContext<ClientRef>): void => {
    const line = lineOf(turn)
    drain(line)
    if (line.waiting.size === 0 && line.queue.length === 0 && turn.dbSessionId) {
      sessionLines.delete(turn.dbSessionId)
    }
  }

  // 세션 id 가 정해지거나 바뀌면 그 턴의 기다림과 줄 선 이벤트를 새 줄 끝으로 옮긴다.
  // 호출자가 id 가 바뀐 때만 부르므로 옛 줄과 새 줄은 다르다. 옛 줄에 남은 다른 턴의 이벤트도 푼다.
  const rebind = (turn: TurnContext<ClientRef>, from: RelayLine): void => {
    const to = lineOf(turn)
    const state = states.get(turn)
    if (state && from.waiting.delete(state)) to.waiting.add(state)
    to.queue.push(...from.queue.filter((item) => item.turn === turn))
    from.queue = from.queue.filter((item) => item.turn !== turn)
    drain(from)
    release(turn)
  }

  const fail = (state: TurnState, message: string): void => {
    if (state.failed) return
    state.failed = true
    const line = lineOf(state.turn)
    line.waiting.delete(state)
    line.queue = line.queue.filter((item) => item.turn !== state.turn)
    byKey.delete(state.key)
    deps.failTurn(state.turn, message)
    release(state.turn)
  }

  const relay = (turn: TurnContext<ClientRef>, ev: SessionEvent): void => {
    const screen = stashed.get(ev) ?? [ev]
    stashed.delete(ev)
    if (screen.length === 0) return
    const state = states.get(turn)
    if (state?.failed) {
      // 실패한 턴은 줄을 서지 않는다 — 자기 확인이 남았으면 버리고, 아니면 바로 보낸다. 실패 사건은 저장이 이미 받았다.
      if (ooOf(ev).failure === undefined && state.pending === 0) emitScreen(turn.owner, screen)
      return
    }
    const line = lineOf(turn)
    if (line.waiting.size === 0 && line.queue.length === 0) emitScreen(turn.owner, screen)
    else line.queue.push({ turn, screen })
  }

  // 메시지 묶음 키(D-012 K1–K6) — 화면과 저장이 같은 키를 쓴다. 이미 키가 있는 이벤트는 그대로다.
  const keyEvent = (state: TurnState, ev: SessionEvent): void => {
    if (ooOf(ev).messageKey !== undefined) return
    const fallback = (): string => (state.messageKey ??= fresh())
    const acp = acpOf(ev)
    // 조각 · 생각 조각 — 지금 묶음 키(K1). 구간 경계 · 소유 키를 따지지 않는다.
    if (
      ev.type === 'session.message' &&
      (acp?.sessionUpdate === 'agent_message_chunk' || acp?.sessionUpdate === 'agent_thought_chunk')
    ) {
      setOo(ev, { messageKey: fallback() })
      return
    }
    let owner: string | undefined
    let startId: string | undefined
    let keyed = false
    if (acp?.sessionUpdate === 'tool_call_update') {
      keyed = true
      // 끝 상태는 시작한 묶음 키를 소유 키로 받는다(K2). 시작(K3)은 지금 묶음 키를 호출 id 에 묶는다.
      if (toolFinalOf(ev) !== undefined) owner = state.callKeys.get(acp.toolCallId)
      else if (toolStartOf(ev) !== undefined) startId = acp.toolCallId
    } else if (
      ev.type === 'session.message' &&
      (acp?.sessionUpdate === 'agent_message' || acp?.sessionUpdate === 'agent_thought')
    ) {
      keyed = true
    } else if (ev.type === 'session.task' && acp?.sessionUpdate === 'subagent_update') {
      keyed = true
    } else if (acp?.sessionUpdate === 'compaction_update') {
      keyed = true
    } else if (ev.type === 'session.state' && errorOf(ev) !== undefined) {
      keyed = true
    }
    if (!keyed) return
    const key = owner ?? fallback()
    if (startId !== undefined && !state.callKeys.has(startId)) state.callKeys.set(startId, key)
    setOo(ev, {
      messageKey: key,
      ...(owner !== undefined ? { messageKeySource: 'owner' as const } : {})
    })
    // 열린 Work 구간의 메시지는 그 구간의 첫 소유자 아닌 내용이 쓰인 메시지다(D-006 · H12).
    // 늦은 결과(소유 출처)는 옛 메시지라 묶지 않는다.
    if (
      state.segment !== undefined &&
      owner === undefined &&
      !state.boundaryKeys.has(state.segment)
    ) {
      state.boundaryKeys.set(state.segment, key)
    }
  }

  deps.link.onClosed(() => {
    for (const state of [...byKey.values()]) fail(state, PERSIST_PEER_LOST)
  })

  const onTurnEvent = (turn: TurnContext<ClientRef>, ev: SessionEvent): void => {
    // 세션 id 는 하네스가 준다 — 제목 생성·중계보다 먼저 실행 쪽 사본에 둔다(MD-09).
    if (
      ev.type === 'session.info' &&
      ev.oo?.patch !== undefined &&
      ev.sessionId !== '' &&
      turn.dbSessionId !== ev.sessionId
    ) {
      const from = lineOf(turn)
      turn.dbSessionId = ev.sessionId
      rebind(turn, from)
    }
    // 답을 이미 채운 질문 도구에 실제 결과가 늦게 오면 저장된 답으로 바꾼다 — 답을 아는 쪽은 실행 쪽
    // 턴 상태뿐이다(MD-09). 바꾸지 않으면 빈 결과가 저장된 답과 화면의 답을 덮는다.
    const finalTool = toolFinalOf(ev)
    if (finalTool !== undefined) {
      const answered = turn.askResolved.get(finalTool)
      if (answered)
        setOo(ev, {
          askAnswer: {
            answers: answered.answers,
            ...(answered.response !== undefined ? { response: answered.response } : {})
          }
        })
    }
    const settled = ooOf(ev).settled as ToolSettlement | undefined
    if (settled !== undefined) {
      const resolved = turn.askResolved.get(settled.toolCallId)
      if (resolved)
        setOo(ev, {
          settled: {
            ...settled,
            result: {
              answers: resolved.answers,
              ...(resolved.response !== undefined ? { response: resolved.response } : {})
            }
          }
        })
    }
    const state = stateOf(turn)
    // 저장이 이미 받은 실패 사건 · 실패한 턴의 입력은 다시 보내지 않는다(중계는 발행기가 한다).
    if (state.failed || ooOf(ev).failure !== undefined) return
    // 화면만 받는 오류 한 줄(주인 없는 실패 · 영수증 없는 실패)은 저장하지 않는다 — 저장 행은 영수증이 만든다.
    if (ooOf(ev).error !== undefined && acpOf(ev) === undefined) return
    keyEvent(state, ev)
    const acp = acpOf(ev)
    if (acp?.sessionUpdate === 'state_update') {
      if (acp.state === 'idle') delete state.segment
      else if (acp.state === 'running') {
        const segment = segmentOf(acp._meta)
        if (segment !== undefined) state.segment = segment
      }
    }
    const screen: SessionEvent[] = []
    const unconfirmed: SessionEvent[] = []
    let main: SessionEvent = ev
    // 백그라운드 서브에이전트 완료 — 통지 파트는 저장 사실 앞에 싣고, 화면에는 배경 표지를 붙인다.
    const sub = subagentOf(ev)
    if (sub !== undefined && sub.phase === 'settled' && ooOf(ev).background === true) {
      const notice = noticeOf(ev, sub, ooOf(ev).messageKey as string | undefined)
      unconfirmed.push(notice)
      screen.push(setBackground(notice))
      main = without(ev, 'background')
    }
    const end = turnEndOf(ev)
    const send = (event: SessionEvent): void => {
      deps.link.notify('turn.event', { ...envelope(state), event })
    }

    if (needsConfirmation(ev)) {
      // 어댑터 입력의 산출물 참조는 권위가 없다 — 저장 확인이 준 참조로 바꾼 뒤 화면에 싣는다.
      for (const event of unconfirmed) send(event)
      state.pending += 1
      lineOf(turn).waiting.add(state)
      stashed.set(ev, [...screen, ev])
      const request = deps.link.request('turn.artifactEvent', {
        ...envelope(state),
        event: without(ev, 'artifact')
      })
      void request
        .then(
          (artifact) => {
            if (artifact) setOo(ev, { artifact })
            else delete ooOf(ev).artifact
          },
          () => {
            delete ooOf(ev).artifact
          }
        )
        .finally(() => {
          state.pending -= 1
          if (state.pending === 0) lineOf(state.turn).waiting.delete(state)
          release(state.turn)
        })
      return
    }

    for (const event of unconfirmed) send(event)
    if (storable(main)) send(main)
    if (!isSyntheticEvent(ev)) screen.push(main)
    stashed.set(ev, screen)
    // 응답 끝 사용량과 정상 턴 끝은 다음 응답의 묶음 키를 새로 연다(K4). 오류 끝 직전 사용량도 여기 든다 —
    // 옛 telemetry 가 키를 비우던 순서와 같다(실패 파트는 자기 메시지를 갖는다). 오류 끝 · 중단 끝은 옛 묶음을 잇는다.
    const mainSession = !turn.dbSessionId || ev.sessionId === turn.dbSessionId
    const usageEnd = usageOf(ev) !== undefined && mainSession
    if (usageEnd || (end !== undefined && end !== 'cancelled' && errorOf(ev) === undefined))
      delete state.messageKey
  }

  return {
    onTurnEvent,
    relay,
    // 계획 검토 입력 — 권한 요청 사실(`oo.action`)에서 만든다. 턴 중계 줄과 같은 순서로 저장한다.
    persist(turn, ev) {
      const state = stateOf(turn)
      const action = ev.type === 'session.permission' ? ooOf(ev).action : undefined
      const review = action !== undefined ? planReviewToolInput(action as never) : undefined
      if (state.failed || !review) return
      const event: SessionEvent<'session.permission'> = {
        type: 'session.permission',
        sessionId: ev.sessionId || turn.dbSessionId || '',
        oo: { planReview: { toolCallId: review.toolUseId, input: review.input } }
      }
      deps.link.notify('turn.event', { ...envelope(state), event })
    },
    flushAskAnswers(turn) {
      const state = states.get(turn)
      const answers: TurnAskAnswer[] = []
      for (let answerIndex = 0; answerIndex < turn.pendingAskAnswers.length;) {
        const a = turn.pendingAskAnswers[answerIndex]!
        const pendingIndex = turn.askPendingIds.indexOf(a.toolUseId)
        if (pendingIndex < 0) {
          answerIndex += 1
          continue
        }
        const toolUseId = a.toolUseId
        turn.pendingAskAnswers.splice(answerIndex, 1)
        turn.askPendingIds.splice(pendingIndex, 1)
        const output = {
          answers: a.answers,
          ...(a.response !== undefined ? { response: a.response } : {})
        }
        turn.askResolved.set(toolUseId, a)
        const parentToolRunId = turn.openToolRuns.get(toolUseId)?.parentToolRunId
        // 답변이 채워진 Ask 는 더 이상 열린 실행이 아니다 — 중단 시 abort 결과로 덮지 않는다.
        turn.openToolRuns.delete(toolUseId)
        const ownerKey = state?.callKeys.get(toolUseId)
        const messageKey = ownerKey ?? state?.messageKey
        answers.push({
          toolUseId,
          output,
          ...(messageKey !== undefined ? { messageKey } : {}),
          ...(parentToolRunId ? { parentToolRunId } : {})
        })
        relay(turn, {
          type: 'session.tool',
          sessionId: turn.dbSessionId ?? '',
          oo: {
            settled: {
              toolCallId: toolUseId,
              result: output,
              isError: false,
              ...(parentToolRunId ? { parentToolRunId } : {})
            },
            ...(messageKey !== undefined ? { messageKey } : {}),
            ...(ownerKey !== undefined ? { messageKeySource: 'owner' as const } : {})
          }
        })
      }
      if (answers.length === 0) return
      const activeState = state ?? stateOf(turn)
      if (!activeState.failed) {
        deps.link.notify('turn.askAnswers', { ...envelope(activeState), answers })
      }
    },
    async commitFailure(turn, event, occurrence) {
      const state = stateOf(turn)
      if (state.failed || !turn.dbSessionId || turn.dbSessionId !== event.sessionId) return null
      const { ownerUserMessageKey } = occurrence
      const boundaryKey = occurrence.responseBoundaryId
        ? state.boundaryKeys.get(occurrence.responseBoundaryId)
        : undefined
      const assistantMessageKey =
        boundaryKey ??
        (state.currentUserKey === ownerUserMessageKey ? (state.messageKey ??= fresh()) : fresh())
      const failure: TurnFailureReceipt = {
        ...occurrence,
        assistantMessageKey
      }
      const failed: SessionEvent<'session.state'> = {
        type: 'session.state',
        sessionId: event.sessionId,
        oo: {
          messageKey: assistantMessageKey,
          error: event.oo?.error,
          failure,
          ...(event.oo?.nativeMessageId ? { nativeMessageId: event.oo.nativeMessageId } : {})
        }
      }
      const payload = { ...envelope(state), event: failed }
      const request = (): Promise<unknown> => deps.link.request('turn.failureEvent', payload)
      try {
        // The previous write can already be committed if only its reply was lost.
        const receipt = (await request().catch((error: unknown) => {
          if (state.failed) throw error
          return request()
        })) as TurnFailureReceipt | null
        if (state.failed) return null
        if (
          !receipt ||
          receipt.failureId !== failure.failureId ||
          receipt.occurredAt !== failure.occurredAt ||
          receipt.assistantMessageKey !== assistantMessageKey ||
          receipt.responseBoundaryId !== failure.responseBoundaryId ||
          receipt.ownerUserMessageKey !== ownerUserMessageKey
        )
          throw new Error('대화 실패 영수증을 확인할 수 없습니다.')
        return receipt
      } catch (error) {
        fail(state, error instanceof Error ? error.message : PERSIST_PEER_LOST)
        return null
      }
    },
    async commitUserMessage(turn, batch) {
      const state = stateOf(turn)
      if (state.failed) return null
      const result = (await deps.link.request('turn.commitUser', {
        ...envelope(state),
        batch
      })) as UserCommitResult | null
      if (result?.created) {
        delete state.messageKey
        state.currentUserKey = batch.messageKey
      }
      return result?.id ?? null
    },
    finalizeTurn(turn) {
      const state = states.get(turn)
      if (!state) return
      states.delete(turn)
      byKey.delete(state.key)
      if (!state.failed) deps.link.notify('turn.end', envelope(state))
    },
    persistProviderEvent(event, committed) {
      const sent =
        event.type === 'provider.message'
          ? deps.link.request('provider.record', event)
          : deps.link.request('provider.event', backgroundSessionEvent(event))
      void sent.then(
        () => committed(),
        () => undefined
      )
    },
    forgetProviderSession(sessionId) {
      deps.link.notify('provider.forget', { sessionId })
    },
    onNotify(method, payload) {
      if (method !== 'turn.persistFailed') return
      const { turnKey, message } = payload as { turnKey: string; message: string }
      const state = byKey.get(turnKey)
      if (state) fail(state, message)
    }
  }
}

// 화면 사본에만 배경 표지를 붙인다(저장 파트는 표지를 싣지 않는다).
function setBackground(ev: SessionEvent<'session.task'>): SessionEvent {
  return { ...ev, oo: { ...ooOf(ev), background: true } } as SessionEvent
}

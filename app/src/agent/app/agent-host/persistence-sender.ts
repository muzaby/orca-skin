// 턴 저장 스트림의 보내는 끝 (0324 EP-15 · AR-13 · SD-07 · MD-09 · AC39·AC40·AC44).
//
// 실행 쪽 코드가 부르던 저장 입력(`HistoryWriter` 의 메서드 자리 9곳)을 같은 모양으로 받아 피어 포트로
// 보낸다. 규칙(EP-15 규칙 칸):
// - 턴 이벤트·계획 검토 입력: 보내고 기다리지 않는다. 화면 중계는 저장을 기다리지 않는다(D-039).
// - 산출물 참조를 싣는 이벤트(도구 완료의 게시 영수증 · 출력 파일 담기): DB 가 확인한 참조만 화면에 실을
//   수 있어 응답을 기다리고, 같은 턴의 뒤 중계는 그 뒤로 줄을 선다(순서 보존 — 구현 보고 PLAN_GAP).
// - 질문 답: 실행 쪽 턴 상태(`openToolRuns`·`askPendingIds`·`pendingAskAnswers`)를 고치고
//   그 도구의 정착을 중계한 뒤, 데이터 호스트에는 결과만 보낸다(MD-09).
// - 사용자 메시지 커밋: DB 가 만든 메시지 id 를 응답으로 받는다.
// - 백그라운드 기록: 응답(기록 완료) 뒤에만 공개한다.
// - 저장 실패 통지: 그 턴을 오류로 끝내고 이후 그 턴의 입력을 보내지 않는다.
// - 피어 포트 닫힘(데이터 호스트 사망): 활성 턴을 모두 오류로 끝낸다. 기다리던 커밋은 실패한다(AC44).
//
// 세션 id 는 하네스가 준다 — 저장이 정하던 `turn.dbSessionId` 를 실행 쪽도 같은 이벤트에서 정한다.
//
// 저장 스트림의 페이로드는 세션 이벤트다(0359 · ADR-027). 조정자가 낸 이벤트를 받은 차례대로 저장과 창에 싣고, 여기서는
// 메시지 묶음 키만 매긴다 — 규칙은 `keyOf` 와 `onTurnEvent` 의 K1–K6 이다(0364). 저장 스트림 밖의 창 이벤트(relay · direct)는
// 만든 쪽이 세션 이벤트로 만들어 그대로 간다.

import type { TurnFailureReceipt } from '../../../shared/ipc'
import type { SessionEvent, SubagentNotice, ToolSettlement } from '../../../shared/session-events'
import { providerRecordPayload } from '../../../shared/background-fact-event'
import { planReviewToolInput } from '../../../shared/plan-review-input'
import { assistantMessageId } from '../../../shared/message-id'
import {
  acpOf,
  channelStateOf,
  failureOf,
  isChannelEvent,
  sessionPatchOf,
  toolFinalOf,
  usageOf
} from '../../contracts/session-facts'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { artifactReceiptId } from '../../../node/features/history/artifact-receipt'
import type { HistoryWriter } from '../../../data/features/history/writer'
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
  // 화면 중계(세션 이벤트, 0360) — 그 턴의 순서대로 부른다.
  sendEvent(owner: ClientRef, ev: SessionEvent): void
  // 저장이 실패한 턴·데이터 호스트를 잃은 턴을 끝낸다(런타임 취소 + 오류 이벤트 1).
  failTurn(turn: TurnContext<ClientRef>, message: string): void
}

export interface PersistenceSender extends TurnPersistSink<ClientRef> {
  // 버스 구독(critical) — 저장 스트림으로 보낸다.
  onTurnEvent(turn: TurnContext<ClientRef>, ev: SessionEvent): void
  // 버스 구독(격리) — 화면 중계. 확인을 기다리는 이벤트가 있으면 그 뒤로 줄을 선다.
  relay(turn: TurnContext<ClientRef>, ev: SessionEvent): void
  persistProviderEvent(
    event: Parameters<HistoryWriter['persistProviderEvent']>[0],
    committed: () => void
  ): void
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
  // 채널이 먼저 알린 세션 id — 새 세션은 세션 확정 패치보다 상태 갱신이 앞설 수 있다. 데이터 호스트가 그 갱신을 자기 세션의
  // 것으로 받도록 턴 필드에 싣는다. 실행 쪽 확정(`turn.dbSessionId`)은 패치가 한다.
  sessionId?: string
  // 지금 묶음의 키(K1). 없으면 다음 내용이 새로 만든다.
  messageKey?: string
  currentUserKey?: string
  // 도구 호출 → 처음 본 자리의 키(K2 · K3).
  callKeys: Map<string | undefined, string>
  // 채널 세션이 마지막으로 연 Work 구간 id(running 의 `_meta`) — 그 구간의 첫 저장 내용이 쓰인 메시지를 `boundaryKeys` 에 묶는다(K5).
  segment?: string
  boundaryKeys: Map<string | undefined, string>
}

// 세션 하나의 중계 줄(0346 D-008) — 같은 세션의 어느 턴이든 확인을 기다리면 뒤 중계가 받은 순서대로 선다.
interface RelayLine {
  // 확인을 기다리는 이벤트가 있는 이 세션의 턴.
  waiting: Set<TurnState>
  queue: Array<{ turn: TurnContext<ClientRef>; screen: SessionEvent }>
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

// DB 가 확인한 산출물만 창에 싣는 이벤트 — 담은 출력 파일과, 결과가 게시 영수증인 도구 완료다.
function needsConfirmation(ev: SessionEvent): boolean {
  if (ev.type === 'artifact.published') return true
  const final = toolFinalOf(ev)
  return final !== undefined && artifactReceiptId(final.rawOutput) !== null
}

// 메시지 묶음 키를 받는 이벤트의 묶음(0364 K1–K3 · K6).
interface Group {
  // 저장되는 내용인가 — 조각(chunk)과 하위 작업의 갱신은 파트가 되지 않는다.
  stored: boolean
  // 시작한 도구 호출 — 이 묶음을 그 호출의 자리로 남긴다(K3).
  starts?: string
  // 끝난 도구 호출 — 그 호출을 처음 본 묶음으로 간다(K2).
  ends?: string
}

// 조정자가 정한 사실 — 도구의 정착 · 백그라운드 완료 알림 · 저장한 실패의 영수증이다.
interface Decided {
  settled?: ToolSettlement
  notice?: SubagentNotice
  failure?: TurnFailureReceipt
}
const decidedOf = (ev: SessionEvent): Decided => ({ ...ev.oo }) as Decided

// 상태 · 사용량 · 설정 · 사용자 메시지 · 터미널 · 도구 내용 조각 · 합성 작업 표시는 키를 받지 않는다.
function groupOf(ev: SessionEvent): Group | undefined {
  const { settled, notice } = decidedOf(ev)
  if (settled) return { stored: true, ends: settled.toolCallId }
  if (notice) return { stored: true }
  const update = acpOf(ev)
  switch (update?.sessionUpdate) {
    case 'agent_message':
    case 'agent_thought':
    case 'compaction_update':
      return { stored: true }
    case 'agent_message_chunk':
    case 'agent_thought_chunk':
    case 'subagent_update':
      return { stored: false }
    case 'tool_call_update': {
      if (ev.type !== 'session.tool') return undefined
      const { toolCallId } = update
      return toolFinalOf(ev)
        ? { stored: true, ends: toolCallId }
        : { stored: true, starts: toolCallId }
    }
    default:
      return undefined
  }
}

export function createPersistenceSender(deps: PersistenceSenderDeps): PersistenceSender {
  let seq = 0
  const states = new WeakMap<TurnContext<ClientRef>, TurnState>()
  const byKey = new Map<string, TurnState>()

  const liveFieldsOf = (
    turn: TurnContext<ClientRef>,
    sessionId: string | undefined
  ): Record<string, unknown> => ({
    ...pick(turn, TURN_LIVE_FIELDS),
    dbSessionId: turn.dbSessionId ?? sessionId ?? null
  })

  const stateOf = (turn: TurnContext<ClientRef>, sessionId?: string): TurnState => {
    const known = states.get(turn)
    if (known) {
      known.sessionId ??= sessionId
      return known
    }
    const backend = (turn as { titleAdapter?: { id?: string } }).titleAdapter?.id ?? ''
    const state: TurnState = {
      key: `turn_${++seq}`,
      turn,
      live: liveFieldsOf(turn, sessionId),
      pending: 0,
      failed: false,
      sessionId,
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
    const live = liveFieldsOf(state.turn, state.sessionId)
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

  // 저장 단계가 만든 창 사본 — 같은 이벤트의 중계 단계가 가져간다.
  const screens = new WeakMap<SessionEvent, SessionEvent>()

  // 기다리는 턴이 없으면 줄을 받은 순서대로 내보낸다.
  const drain = (line: RelayLine): void => {
    while (line.waiting.size === 0 && line.queue.length > 0) {
      const item = line.queue.shift()!
      deps.sendEvent(item.turn.owner, item.screen)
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

  // 세션 없이 온 이벤트(어느 세션에도 묶이지 못한 실패 · 확정 전에 만든 것)는 그 턴의 세션으로 간다 — 창은 세션 id 로 받을
  // 곳을 고른다.
  const addressed = <E extends SessionEvent>(turn: TurnContext<ClientRef>, ev: E): E =>
    ev.sessionId ? ev : { ...ev, sessionId: turn.dbSessionId ?? '' }

  const relay = (turn: TurnContext<ClientRef>, ev: SessionEvent): void => {
    const screen = addressed(turn, screens.get(ev) ?? ev)
    screens.delete(ev)
    const state = states.get(turn)
    if (state?.failed) {
      // 실패한 턴은 줄을 서지 않는다 — 자기 확인이 남았으면 버리고, 아니면 바로 보낸다.
      if (!decidedOf(ev).failure && state.pending === 0) deps.sendEvent(turn.owner, screen)
      return
    }
    const line = lineOf(turn)
    line.queue.push({ turn, screen })
    drain(line)
  }

  const currentKey = (state: TurnState): string =>
    (state.messageKey ??= assistantMessageId(deps.newId()))

  // 메시지 묶음 키 — 창과 저장이 같은 키를 쓴다. 도구 결과는 그 호출을 처음 본 묶음(K2, 출처 `owner`), 나머지는 지금 묶음이다
  // (K1 · K6). 호출은 처음 본 자리의 키를 남기고(K3), 열린 구간은 첫 저장 내용의 메시지를 남긴다(K5 · H12) — 늦은 결과(소유
  // 출처)와 하위 세션의 내용은 구간을 열지 않는다.
  const keyOf = (
    state: TurnState,
    ev: SessionEvent
  ): { messageKey: string; owned: boolean } | undefined => {
    const group = groupOf(ev)
    if (!group) return undefined
    const { stored, starts, ends } = group
    const owner = state.callKeys.get(ends)
    const messageKey = owner ?? currentKey(state)
    if (starts !== undefined && !state.callKeys.has(starts)) state.callKeys.set(starts, messageKey)
    if (
      state.segment !== undefined &&
      stored &&
      owner === undefined &&
      isChannelEvent(ev) &&
      !state.boundaryKeys.has(state.segment)
    )
      state.boundaryKeys.set(state.segment, messageKey)
    return { messageKey, owned: owner !== undefined }
  }

  // 값이 있는 칸만 더한다. 더할 것이 없으면 받은 이벤트 그대로다.
  const withOo = (event: SessionEvent, extra: Record<string, unknown>): SessionEvent => {
    const added = Object.entries(extra).filter(([, value]) => value !== undefined)
    return added.length === 0
      ? event
      : ({ ...event, oo: { ...event.oo, ...Object.fromEntries(added) } } as SessionEvent)
  }

  deps.link.onClosed(() => {
    for (const state of [...byKey.values()]) fail(state, PERSIST_PEER_LOST)
  })

  return {
    onTurnEvent(turn, ev) {
      // 세션 id 는 하네스가 준다 — 제목 생성·중계보다 먼저 실행 쪽 사본에 둔다(MD-09).
      if (sessionPatchOf(ev) && turn.dbSessionId !== ev.sessionId) {
        const from = lineOf(turn)
        turn.dbSessionId = ev.sessionId
        rebind(turn, from)
      }
      const state = stateOf(turn, isChannelEvent(ev) ? ev.sessionId : undefined)
      if (state.failed) return
      const channel = channelStateOf(ev)
      // 구간 id 없는 running 은 백그라운드 목록만 바뀌었다는 되풀이다 — 열린 구간은 그대로다.
      if (channel?.state === 'running') state.segment = channel.segment ?? state.segment
      const key = keyOf(state, ev)
      // 답을 이미 채운 질문 도구에 실제 결과가 늦게 오면 저장된 답으로 바꾼다 — 답을 아는 쪽은 실행 쪽
      // 턴 상태뿐이다(MD-09). 바꾸지 않으면 빈 결과가 저장된 답과 화면의 답을 덮는다.
      const final = toolFinalOf(ev)
      const answered = final && turn.askResolved.get(final.toolCallId)
      const event = withOo(ev, {
        messageKey: key?.messageKey,
        askAnswer: answered && { answers: answered.answers, response: answered.response }
      })
      const screen = withOo(event, {
        messageKeySource: key?.owned ? 'owner' : undefined,
        background: decidedOf(ev).notice ? true : undefined
      })
      screens.set(ev, screen)
      // 묶음은 본문의 끝에서 닫힌다(K4) — 사용량(본문 다음, 끝 앞에 온다)과 실패가 아닌 응답의 끝이다. 끝 사유 없는 idle 과
      // 실패의 끝은 닫지 않는다: 사용량 없이 끊긴 실패는 쓰던 메시지에 남는다. 사용자 삽입은 `commitUserMessage` 가 닫는다.
      if (usageOf(ev) || (channel?.stopReason !== undefined && !failureOf(ev)))
        delete state.messageKey
      if (!needsConfirmation(ev)) {
        deps.link.notify('turn.event', { ...envelope(state), event })
        return
      }
      // 하네스가 말한 산출물 참조는 권위가 없다 — DB 가 확인한 참조를 채운 뒤 중계한다.
      state.pending += 1
      lineOf(turn).waiting.add(state)
      void deps.link
        .request('turn.artifactEvent', { ...envelope(state), event })
        .then(
          (artifact) => {
            if (artifact) (screen as { oo?: object }).oo = { ...screen.oo, artifact }
          },
          () => undefined
        )
        .finally(() => {
          state.pending -= 1
          if (state.pending === 0) lineOf(state.turn).waiting.delete(state)
          release(state.turn)
        })
    },
    relay,
    persist(turn, ev) {
      // 계획 검토 도구 입력 — 턴 이벤트와 같은 순서 큐로 간다.
      const state = stateOf(turn)
      const action = ev.oo?.action
      const review = action && planReviewToolInput(action)
      if (state.failed || !review) return
      const event: SessionEvent<'session.permission'> = {
        type: 'session.permission',
        sessionId: ev.sessionId,
        oo: { planReview: { toolCallId: review.toolUseId, input: review.input } }
      }
      deps.link.notify('turn.event', { ...envelope(state), event: addressed(turn, event) })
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
          sessionId: '',
          oo: {
            settled: { toolCallId: toolUseId, result: output, isError: false, parentToolRunId },
            messageKey,
            messageKeySource: ownerKey === undefined ? undefined : 'owner'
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
      // 실패는 그 구간의 내용이 쓰인 메시지에 붙는다(K5). 저장된 내용이 없는 구간은 데이터 호스트에도 구간 기록이 없으므로
      // 구간 id 를 싣지 않는다.
      const { responseBoundaryId, ...occurred } = occurrence
      const { ownerUserMessageKey } = occurred
      const boundaryKey = state.boundaryKeys.get(responseBoundaryId)
      const assistantMessageKey =
        boundaryKey ??
        (state.currentUserKey === ownerUserMessageKey
          ? currentKey(state)
          : assistantMessageId(deps.newId()))
      const failure: TurnFailureReceipt = {
        ...occurred,
        assistantMessageKey,
        ...(boundaryKey !== undefined ? { responseBoundaryId } : {})
      }
      const failed: SessionEvent<'session.state'> = {
        ...event,
        oo: { ...event.oo, messageKey: assistantMessageKey, failure }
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
      // 사실은 세션 이벤트로, 원본은 원본 기록으로 보낸다 — 기록 행은 같다(0363).
      void deps.link.request('provider.event', providerRecordPayload(event)).then(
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

// 턴 저장 스트림의 보내는 끝 (0324 EP-15 · AR-13 · SD-07 · MD-09 · AC39·AC40·AC44).
//
// 실행 쪽 코드가 부르던 저장 입력(`HistoryWriter` 의 메서드 자리 9곳)을 같은 모양으로 받아 피어 포트로
// 보낸다. 규칙(EP-15 규칙 칸):
// - 턴 이벤트·계획 검토 입력: 보내고 기다리지 않는다. 화면 중계는 저장을 기다리지 않는다(D-039).
// - 산출물 참조를 싣는 이벤트(도구 완료의 게시 영수증 · 출력 파일 담기): DB 가 확인한 참조만 화면에 실을
//   수 있어 응답을 기다리고, 같은 턴의 뒤 중계는 그 뒤로 줄을 선다(순서 보존 — 구현 보고 PLAN_GAP).
// - 질문 답: 실행 쪽 턴 상태(`openToolRuns`·`askPendingIds`·`pendingAskAnswers`)를 고치고
//   `tool.call.completed` 를 중계한 뒤, 데이터 호스트에는 결과만 보낸다(MD-09).
// - 사용자 메시지 커밋: DB 가 만든 메시지 id 를 응답으로 받는다.
// - 백그라운드 기록: 응답(기록 완료) 뒤에만 공개한다.
// - 저장 실패 통지: 그 턴을 오류로 끝내고 이후 그 턴의 입력을 보내지 않는다.
// - 피어 포트 닫힘(데이터 호스트 사망): 활성 턴을 모두 오류로 끝낸다. 기다리던 커밋은 실패한다(AC44).
//
// 세션 id 는 하네스가 준다 — 저장이 정하던 `turn.dbSessionId` 를 실행 쪽도 같은 이벤트에서 정한다.
//
// 저장 스트림의 페이로드는 세션 이벤트다(0359 · ADR-027). 화면으로 중계하는 옛 이벤트에 메시지 묶음 키를 매기고, 그 이벤트와
// 함께 처리기가 받은 ACP 갱신(`takeAcp` — 받은 차례 · 값 그대로)을 세션 이벤트로 싣는다. 갱신의 메시지 묶음 키는 그 원천
// 옛 이벤트의 키다(짝 장치 T-03). 처리기가 정한 사실(세션 확정 · 응답 구간 · 처리기 정착 · 담은 출력 · 정착 알림 · 계획
// 검토 입력 · 턴 실패)은 ACP 값 없는 세션 이벤트로 갱신보다 먼저 싣는다.

import type { NormalizedEvent, TurnFailureReceipt } from '../../../shared/ipc'
import type { AcpSessionUpdate, AcpSessionUpdateKind } from '../../../shared/acp/v2'
import type { SessionEvent, SessionEventType } from '../../../shared/session-events'
import type { BackgroundFact, ProviderMessageEvent } from '../../../shared/background-task'
import { backgroundSessionEvent } from '../../../shared/background-session-event'
import { planReviewToolInput } from '../../../shared/plan-review-input'
import { segmentOf } from '../../../shared/session-segment'
import type { AcpTaken } from '../../features/sessions/acp-received'
import {
  assistantMessageId,
  PART_EVENT_TYPES,
  type PartEventType
} from '../../../shared/message-id'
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
  // 화면 중계(세션 이벤트, 0360) — 그 턴의 순서대로 부른다.
  sendEvent(owner: ClientRef, ev: SessionEvent): void
  // 저장이 실패한 턴·데이터 호스트를 잃은 턴을 끝낸다(런타임 취소 + 오류 이벤트 1).
  failTurn(turn: TurnContext<ClientRef>, message: string): void
  // 이 이벤트와 함께 저장할, 그 턴의 처리기가 받은 ACP 갱신(0359 T-03). 없으면 갱신을 싣지 않는다.
  takeAcp?(turn: TurnContext<ClientRef>, ev: NormalizedEvent): readonly AcpTaken[]
}

export interface PersistenceSender extends TurnPersistSink<ClientRef> {
  // 버스 구독(critical) — 저장 스트림으로 보낸다.
  onTurnEvent(turn: TurnContext<ClientRef>, ev: NormalizedEvent): void
  // 버스 구독(격리) — 화면 중계. 확인을 기다리는 이벤트가 있으면 그 뒤로 줄을 선다.
  relay(turn: TurnContext<ClientRef>, ev: NormalizedEvent): void
  // 백그라운드 사실은 세션 이벤트(`provider.event`), 원본 메시지는 저장 규약 기록(`provider.record`).
  persistProviderEvent(event: BackgroundFact | ProviderMessageEvent, committed: () => void): void
  forgetProviderSession(sessionId: string): void
  // 데이터 호스트가 보낸 통지(`turn.persistFailed`).
  onNotify(method: string, payload: unknown): void
}

export const PERSIST_PEER_LOST = '데이터 호스트와의 연결이 끊겨 턴을 끝냈습니다.'

/** 저장 스트림 밖의 창 이벤트(relay · direct)를 창 세션 이벤트로 바꾼다(0360 §10-A · D-007). */
export function toScreenEvent(
  ev: NormalizedEvent,
  fallbackSessionId?: string
): SessionEvent | undefined {
  const sessionId =
    ('sessionId' in ev && ev.sessionId !== undefined ? ev.sessionId : fallbackSessionId) ?? ''
  const group = {
    ...('messageKey' in ev && ev.messageKey !== undefined ? { messageKey: ev.messageKey } : {}),
    ...('messageKeySource' in ev && ev.messageKeySource !== undefined
      ? { messageKeySource: ev.messageKeySource }
      : {})
  }
  switch (ev.type) {
    case 'message.committed':
      return {
        type: 'prompt.accepted',
        sessionId: ev.sessionId,
        oo: {
          ids: ev.ids,
          messageKey: ev.messageKey,
          rowId: ev.messageId,
          createdAt: ev.createdAt,
          text: ev.text,
          ...(ev.requirements ? { requirements: ev.requirements } : {}),
          ...(ev.attachmentViews ? { attachmentViews: ev.attachmentViews } : {}),
          ...(ev.origin ? { origin: ev.origin } : {})
        }
      }
    case 'message.queued':
      return {
        type: 'prompt.queued',
        sessionId,
        acp: [{ type: 'text', text: ev.text }],
        oo: {
          id: ev.id,
          createdAt: ev.createdAt,
          ...(ev.requirements ? { requirements: ev.requirements } : {}),
          ...(ev.attachmentViews ? { attachmentViews: ev.attachmentViews } : {})
        }
      }
    case 'message.cancelled':
      return { type: 'prompt.cancelled', sessionId: ev.sessionId, oo: { ids: ev.ids } }
    case 'turn.retrying':
      return {
        type: 'session.notice',
        sessionId,
        oo: { retry: { attempt: ev.attempt, maxRetries: ev.maxRetries, error: ev.error } }
      }
    case 'permission.requested':
      return {
        type: 'session.permission',
        sessionId,
        oo: { approvalId: ev.approvalId, origin: ev.origin, action: ev.action }
      }
    case 'permission.resolved':
      return {
        type: 'session.permission',
        sessionId,
        oo: { approvalId: ev.approvalId, resolution: ev.resolution }
      }
    case 'error':
      return {
        type: 'session.state',
        sessionId,
        oo: {
          ...group,
          error: ev.error,
          ...(ev.failure ? { failure: ev.failure } : {}),
          ...(ev.nativeMessageId ? { nativeMessageId: ev.nativeMessageId } : {})
        }
      }
    case 'tool.call.completed':
      return {
        type: 'session.tool',
        sessionId,
        oo: {
          ...group,
          settled: {
            toolCallId: ev.toolRunId,
            result: ev.result,
            isError: ev.isError,
            ...(ev.durationMs !== undefined ? { durationMs: ev.durationMs } : {}),
            ...(ev.parentToolRunId !== undefined ? { parentToolRunId: ev.parentToolRunId } : {}),
            ...(ev.subagentMeta !== undefined ? { subagentMeta: ev.subagentMeta } : {}),
            ...(ev.structuredOutput !== undefined ? { structuredOutput: ev.structuredOutput } : {}),
            ...(ev.nonExecution !== undefined ? { nonExecution: ev.nonExecution } : {})
          },
          ...(ev.artifact ? { artifact: ev.artifact } : {})
        }
      }
    case 'session.updated':
      return { type: 'session.info', sessionId: ev.sessionId, oo: { patch: ev.patch } }
    case 'artifact.published':
      return {
        type: 'artifact.published',
        sessionId: ev.sessionId,
        oo: { artifact: ev.artifact }
      }
    case 'worktree.preparing':
      return { type: 'worktree.progress', sessionId: '', oo: { step: ev.step } }
    case 'chat.activity': {
      const activity = { ...ev } as Record<string, unknown>
      delete activity.type
      return {
        type: 'session.activity',
        sessionId: ev.sessionId,
        oo: { activity: activity as Omit<typeof ev, 'type'> }
      }
    }
    default:
      return undefined
  }
}

interface TurnState {
  key: string
  turn: TurnContext<ClientRef>
  live: Record<string, unknown>
  // 확인을 기다리는 산출물 이벤트 수 — 0 보다 크면 같은 세션의 뒤 중계가 줄을 선다.
  pending: number
  failed: boolean
  messageKey?: string
  currentUserKey?: string
  callKeys: Map<string, string>
  // 채널 세션의 지금 열린 Work 구간 id(running 의 `_meta`) — 그 구간의 첫 키 붙은 내용이 쓰인 메시지를 `boundaryKeys` 에 묶는다.
  segment?: string
  boundaryKeys: Map<string, string>
}

// 세션 하나의 중계 줄(0346 D-008) — 같은 세션의 어느 턴이든 확인을 기다리면 뒤 중계가 받은 순서대로 선다.
interface RelayLine {
  // 확인을 기다리는 이벤트가 있는 이 세션의 턴.
  waiting: Set<TurnState>
  queue: Array<{ turn: TurnContext<ClientRef>; ev: NormalizedEvent; screen: SessionEvent[] }>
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

function needsConfirmation(ev: NormalizedEvent): boolean {
  if (ev.type === 'output.captured') return true
  if (ev.type === 'tool.call.completed') return artifactReceiptId(ev.result) !== null
  return false
}

type PartEvent = Extract<NormalizedEvent, { type: PartEventType }>

const partEventTypes = new Set<NormalizedEvent['type']>(PART_EVENT_TYPES)

function isPartEvent(ev: NormalizedEvent): ev is PartEvent {
  return partEventTypes.has(ev.type)
}

// ACP 갱신 종류 → 세션 이벤트(ADR-015 동봉 표). 백그라운드 합성 도구 호출(`task:<id>`)은 `session.task` 다.
const ACP_EVENT: Record<AcpSessionUpdateKind, SessionEventType> = {
  user_message: 'session.message',
  agent_message: 'session.message',
  agent_message_chunk: 'session.message',
  agent_thought: 'session.message',
  agent_thought_chunk: 'session.message',
  tool_call_update: 'session.tool',
  tool_call_content_chunk: 'session.tool',
  state_update: 'session.state',
  usage_update: 'session.state',
  subagent_update: 'session.task',
  terminal_update: 'session.task',
  terminal_output_chunk: 'session.task',
  session_info_update: 'session.info',
  config_option_update: 'session.info',
  compaction_update: 'session.compaction',
  compaction_summary_chunk: 'session.compaction',
  notice: 'session.notice'
}
const GROUPED = new Set<SessionEventType>([
  'session.message',
  'session.tool',
  'session.task',
  'session.compaction'
])
const FINAL_TOOL = new Set(['completed', 'failed', 'cancelled'])

export function sessionEventTypeOf(update: AcpSessionUpdate): SessionEventType {
  if (
    (update.sessionUpdate === 'tool_call_update' ||
      update.sessionUpdate === 'tool_call_content_chunk') &&
    update.toolCallId.startsWith('task:')
  )
    return 'session.task'
  return ACP_EVENT[update.sessionUpdate]
}

// 도구 완료 옛 이벤트의 짝 — 그 도구 호출의 끝 상태 갱신.
const ownToolUpdate = (
  taken: readonly AcpTaken[],
  ev: Extract<NormalizedEvent, { type: 'tool.call.completed' }>
): AcpTaken | undefined =>
  taken.find(({ notification: { update } }) => {
    if (update.sessionUpdate !== 'tool_call_update' || update.toolCallId !== ev.toolRunId)
      return false
    return update.status !== undefined && update.status !== null && FINAL_TOOL.has(update.status)
  })

function ownerKeyOf(state: TurnState, ev: PartEvent): string | undefined {
  if (ev.type === 'tool.call.completed') return state.callKeys.get(ev.toolRunId)
  if (ev.type === 'response.boundary' && ev.boundary.phase !== 'begin') {
    return state.boundaryKeys.get(ev.boundary.id)
  }
  return undefined
}

export function createPersistenceSender(deps: PersistenceSenderDeps): PersistenceSender {
  let seq = 0
  const states = new WeakMap<TurnContext<ClientRef>, TurnState>()
  const byKey = new Map<string, TurnState>()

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

  const stashed = new WeakMap<NormalizedEvent, SessionEvent[]>()

  const emitScreen = (
    owner: ClientRef,
    _ev: NormalizedEvent,
    screen: readonly SessionEvent[]
  ): void => {
    for (const se of screen) deps.sendEvent(owner, se)
  }

  // 기다리는 턴이 없으면 줄을 받은 순서대로 내보낸다.
  const drain = (line: RelayLine): void => {
    while (line.waiting.size === 0 && line.queue.length > 0) {
      const item = line.queue.shift()!
      emitScreen(item.turn.owner, item.ev, item.screen)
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

  const relay = (turn: TurnContext<ClientRef>, ev: NormalizedEvent): void => {
    const prebuilt = stashed.get(ev)
    if (prebuilt !== undefined) stashed.delete(ev)
    const screen =
      prebuilt ??
      (() => {
        const direct = toScreenEvent(ev, turn.dbSessionId ?? undefined)
        return direct ? [direct] : []
      })()
    const state = states.get(turn)
    if (state?.failed) {
      // 실패한 턴은 줄을 서지 않는다 — 자기 확인이 남았으면 버리고, 아니면 바로 보낸다.
      if (!(ev.type === 'error' && ev.failure) && state.pending === 0)
        emitScreen(turn.owner, ev, screen)
      return
    }
    const line = lineOf(turn)
    if (line.waiting.size === 0 && line.queue.length === 0) emitScreen(turn.owner, ev, screen)
    else line.queue.push({ turn, ev, screen })
  }

  // 메시지 묶음 키 — 화면 중계와 저장이 같은 키를 쓴다. 이미 매긴 이벤트는 그대로다.
  const keyEvent = (state: TurnState, ev: NormalizedEvent): void => {
    if (ev.type === 'message.delta' || ev.type === 'message.reasoning.delta') {
      ev.messageKey ??= state.messageKey ??= assistantMessageId(deps.newId())
    } else if (isPartEvent(ev)) {
      if (ev.messageKey === undefined) {
        const owner = ownerKeyOf(state, ev)
        ev.messageKey = owner ?? (state.messageKey ??= assistantMessageId(deps.newId()))
        if (owner !== undefined) ev.messageKeySource = 'owner'
      }
      if (ev.type === 'tool.call.started' && !state.callKeys.has(ev.toolRunId)) {
        state.callKeys.set(ev.toolRunId, ev.messageKey)
      }
      if (ev.type === 'response.boundary' && ev.boundary.phase === 'begin') {
        state.boundaryKeys.set(ev.boundary.id, ev.messageKey)
      }
      // 열린 Work 구간의 메시지는 그 구간의 첫 소유자 아닌 내용이 쓰이는 메시지다(D-006 · H12). 늦은 결과(소유 출처)는 옛 메시지라 묶지 않는다.
      if (state.segment !== undefined && ev.messageKeySource !== 'owner') {
        if (!state.boundaryKeys.has(state.segment))
          state.boundaryKeys.set(state.segment, ev.messageKey as string)
      }
    }
  }

  const withScreenOo = (event: SessionEvent, extra: Record<string, unknown>): SessionEvent =>
    Object.keys(extra).length === 0
      ? event
      : ({
          ...event,
          oo: { ...((event as { oo?: Record<string, unknown> }).oo ?? {}), ...extra }
        } as SessionEvent)

  // 처리기가 정한 사실 — ACP 값이 없는 세션 이벤트(갱신보다 먼저 싣는다).
  const processorFact = (
    turn: TurnContext<ClientRef>,
    ev: NormalizedEvent,
    paired: boolean
  ): { event: SessionEvent; screen: SessionEvent } | undefined => {
    const sessionId = turn.dbSessionId ?? ('sessionId' in ev ? (ev.sessionId ?? '') : '')
    const group =
      'messageKey' in ev && ev.messageKey !== undefined ? { messageKey: ev.messageKey } : {}
    const sourceExtra =
      'messageKeySource' in ev && ev.messageKeySource === 'owner'
        ? { messageKeySource: 'owner' as const }
        : {}
    switch (ev.type) {
      case 'session.updated': {
        const event: SessionEvent<'session.info'> = {
          type: 'session.info',
          sessionId: ev.sessionId,
          oo: { patch: ev.patch }
        }
        return { event, screen: event }
      }
      // Work 구간은 수명 기계의 상태 갱신이 싣는다(0360 D-006) — 조정자의 응답 구간 이벤트는 저장하지 않는다.
      case 'response.boundary':
        return undefined
      case 'tool.call.completed': {
        if (paired) return undefined
        const event: SessionEvent<'session.tool'> = {
          type: 'session.tool',
          sessionId,
          oo: {
            ...group,
            settled: {
              toolCallId: ev.toolRunId,
              result: ev.result,
              isError: ev.isError,
              ...(ev.durationMs !== undefined ? { durationMs: ev.durationMs } : {}),
              ...(ev.parentToolRunId !== undefined ? { parentToolRunId: ev.parentToolRunId } : {}),
              ...(ev.subagentMeta !== undefined ? { subagentMeta: ev.subagentMeta } : {}),
              ...(ev.structuredOutput !== undefined
                ? { structuredOutput: ev.structuredOutput }
                : {}),
              ...(ev.nonExecution !== undefined ? { nonExecution: ev.nonExecution } : {})
            }
          }
        }
        return { event, screen: withScreenOo(event, sourceExtra) }
      }
      case 'output.captured': {
        const event: SessionEvent<'artifact.published'> = {
          type: 'artifact.published',
          sessionId: ev.sessionId,
          oo: {
            ...group,
            ...(ev.toolRunId ? { toolCallId: ev.toolRunId } : {}),
            ...(ev.artifact?.publicationId ? { publicationId: ev.artifact.publicationId } : {})
          }
        }
        return { event, screen: withScreenOo(event, sourceExtra) }
      }
      case 'subagent.task': {
        if (ev.phase !== 'settled' || ev.background !== true) return undefined
        const event: SessionEvent<'session.task'> = {
          type: 'session.task',
          sessionId,
          oo: {
            ...group,
            notice: {
              toolCallId: ev.toolUseId,
              ...(ev.status !== undefined ? { status: ev.status } : {}),
              ...(ev.durationMs !== undefined ? { durationMs: ev.durationMs } : {}),
              ...(ev.summary !== undefined ? { summary: ev.summary } : {})
            }
          }
        }
        return { event, screen: withScreenOo(event, { ...sourceExtra, background: true }) }
      }
      default:
        return undefined
    }
  }

  // 처리기가 받은 갱신 → 세션 이벤트. ACP 값은 그대로 싣고, 메시지 묶음 키는 그 원천 옛 이벤트의 키다.
  const fromAcp = (
    turn: TurnContext<ClientRef>,
    state: TurnState,
    { notification, source }: AcpTaken
  ): { event: SessionEvent; screen: SessionEvent } => {
    const update = notification.update
    const type = sessionEventTypeOf(update)
    const oo: Record<string, unknown> = {}
    const screenExtra: Record<string, unknown> = {}
    if (source && GROUPED.has(type)) {
      keyEvent(state, source)
      if ('messageKey' in source && source.messageKey !== undefined)
        oo.messageKey = source.messageKey
      if ('messageKeySource' in source && source.messageKeySource === 'owner')
        screenExtra.messageKeySource = 'owner'
    }
    if (update.sessionUpdate === 'tool_call_update' && source?.type === 'tool.call.completed') {
      if (update.status === 'cancelled') oo.isError = source.isError
      const answered = turn.askResolved.get(update.toolCallId)
      if (answered)
        oo.askAnswer = {
          answers: answered.answers,
          ...(answered.response !== undefined ? { response: answered.response } : {})
        }
    }
    const event = {
      type,
      sessionId: notification.sessionId,
      acp: update,
      ...(Object.keys(oo).length > 0 ? { oo } : {})
    } as SessionEvent
    return { event, screen: withScreenOo(event, screenExtra) }
  }

  deps.link.onClosed(() => {
    for (const state of [...byKey.values()]) fail(state, PERSIST_PEER_LOST)
  })

  return {
    onTurnEvent(turn, ev) {
      // 세션 id 는 하네스가 준다 — 제목 생성·중계보다 먼저 실행 쪽 사본에 둔다(MD-09).
      if (ev.type === 'session.updated' && turn.dbSessionId !== ev.sessionId) {
        const from = lineOf(turn)
        turn.dbSessionId = ev.sessionId
        rebind(turn, from)
      }
      // 답을 이미 채운 질문 도구에 실제 결과가 늦게 오면 저장된 답으로 바꾼다 — 답을 아는 쪽은 실행 쪽
      // 턴 상태뿐이다(MD-09). 바꾸지 않으면 빈 결과가 저장된 답과 화면의 답을 덮는다.
      if (ev.type === 'tool.call.completed') {
        const resolved = turn.askResolved.get(ev.toolRunId)
        if (resolved) {
          ev.result = {
            answers: resolved.answers,
            ...(resolved.response !== undefined ? { response: resolved.response } : {})
          }
        }
      }
      const state = stateOf(turn)
      // Receipt-bearing errors were already written by the acknowledged request.
      if (state.failed || (ev.type === 'error' && ev.failure)) return
      keyEvent(state, ev)
      const taken = deps.takeAcp?.(turn, ev) ?? []
      for (const { notification } of taken) {
        const update = notification.update
        if (update.sessionUpdate !== 'state_update') continue
        if (update.state === 'idle') {
          delete state.segment
          continue
        }
        const segment = update.state === 'running' ? segmentOf(update._meta) : undefined
        if (segment === undefined) continue
        state.segment = segment
        if (isPartEvent(ev) && ev.messageKey !== undefined && ev.messageKeySource !== 'owner') {
          if (!state.boundaryKeys.has(segment)) state.boundaryKeys.set(segment, ev.messageKey)
        }
      }
      const own = ev.type === 'tool.call.completed' ? ownToolUpdate(taken, ev) : undefined
      const confirm = needsConfirmation(ev)
      const outgoing: Array<{ event: SessionEvent; screen: SessionEvent; confirm: boolean }> = []
      const fact = processorFact(turn, ev, own !== undefined)
      if (fact) outgoing.push({ ...fact, confirm: confirm && own === undefined })
      for (const record of taken)
        outgoing.push({ ...fromAcp(turn, state, record), confirm: confirm && record === own })
      const screenEvents = outgoing.map((item) => item.screen)
      if (ev.type === 'error') {
        const errEvent = toScreenEvent(ev, turn.dbSessionId ?? undefined)
        if (errEvent) screenEvents.push(errEvent)
      }
      stashed.set(ev, screenEvents)
      const confirmed = outgoing.find((item) => item.confirm)
      if (!confirmed) {
        if (ev.type === 'tool.call.completed') delete (ev as { artifact?: unknown }).artifact
        for (const { event } of outgoing)
          deps.link.notify('turn.event', { ...envelope(state), event })
        if (ev.type === 'telemetry') delete state.messageKey
        return
      }
      for (const { event } of outgoing.slice(0, outgoing.indexOf(confirmed)))
        deps.link.notify('turn.event', { ...envelope(state), event })
      // 어댑터 입력의 산출물 참조는 권위가 없다 — DB 가 확인한 참조로 바꾼 뒤 중계한다.
      state.pending += 1
      lineOf(turn).waiting.add(state)
      const request = deps.link.request('turn.artifactEvent', {
        ...envelope(state),
        event: confirmed.event
      })
      for (const { event } of outgoing.slice(outgoing.indexOf(confirmed) + 1))
        deps.link.notify('turn.event', { ...envelope(state), event })
      void request
        .then(
          (artifact) => {
            if (artifact) {
              ;(ev as { artifact?: unknown }).artifact = artifact
              const target = confirmed.screen as { oo?: Record<string, unknown> }
              target.oo = { ...(target.oo ?? {}), artifact }
            } else {
              delete (ev as { artifact?: unknown }).artifact
            }
          },
          () => {
            delete (ev as { artifact?: unknown }).artifact
          }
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
      const review = ev.type === 'permission.requested' ? planReviewToolInput(ev.action) : undefined
      if (state.failed || !review || ev.type !== 'permission.requested') return
      const event: SessionEvent<'session.permission'> = {
        type: 'session.permission',
        sessionId: ev.sessionId ?? turn.dbSessionId ?? '',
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
          type: 'tool.call.completed',
          sessionId: turn.dbSessionId ?? '',
          toolRunId: toolUseId,
          result: output,
          isError: false,
          ...(messageKey !== undefined ? { messageKey } : {}),
          ...(ownerKey !== undefined ? { messageKeySource: 'owner' as const } : {}),
          ...(parentToolRunId ? { parentToolRunId } : {})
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
        (state.currentUserKey === ownerUserMessageKey
          ? (state.messageKey ??= assistantMessageId(deps.newId()))
          : assistantMessageId(deps.newId()))
      const failure: TurnFailureReceipt = {
        ...occurrence,
        assistantMessageKey
      }
      const failed: SessionEvent<'session.state'> = {
        type: 'session.state',
        sessionId: event.sessionId ?? '',
        oo: {
          messageKey: assistantMessageKey,
          error: event.error,
          failure,
          ...(event.nativeMessageId ? { nativeMessageId: event.nativeMessageId } : {})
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

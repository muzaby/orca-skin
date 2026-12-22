// 세션 이벤트의 판독(0364) — 처리기가 ACP 갱신을 세션 이벤트로 감싸고, 처리기 · 조정자 · 송신기가 같은 술어로 사실을 읽는다.
//
// 세션 이벤트는 ACP 갱신(`acp`)과 Orcinus orca 칸(`oo`)으로 이루어진다(ADR-015). 여기는 상태를 갖지 않는 순수 함수만 둔다 —
// 읽기 규칙(`_meta` 키)은 `acp-oo-meta` 가, 구간 id 는 `session-segment` 가, 하위 세션 id 는 `acp-child-session` 이 정본이다.

import {
  errorOfMeta,
  failureOfMeta,
  isErrorOfMeta,
  isRetractedMeta,
  OO_NATIVE_MESSAGE_META,
  sessionPatchOfMeta,
  type SessionPatch
} from '../adapters/common/acp-oo-meta'
import { ACP_ORIGIN_META } from '../adapters/common/acp-port'
import { acpChildToolRun } from '../../shared/acp-child-session'
import type {
  AcpSessionUpdate,
  AcpSessionUpdateKind,
  AcpStateUpdate,
  AcpStopReason,
  AcpToolCallUpdate
} from '../../shared/acp/v2'
import type { ClassifiedError, ProviderReportedTelemetry } from '../../shared/ipc'
import type {
  SessionEvent,
  SessionEventType,
  SubagentNotice,
  ToolSettlement
} from '../../shared/session-events'
import type { ReceivedMessageOrigin } from '../../shared/session-schedules'
import { segmentOf } from '../../shared/session-segment'

/**
 * 넘긴 입력의 삽입 — 처리기가 요청 키와 하네스 메시지 id 를 잇는 자리다. 조정자가 예약을 확정하고 흡수한다(저장 · 창으로
 * 가지 않는다). 하네스가 스스로 넣은 입력은 `user_message` 갱신 그대로 온다.
 */
export interface PromptInserted {
  type: 'processor.inserted'
  sessionId: string
  text: string
  /** Orcinus orca 가 넘긴 입력의 요청 키. */
  uuid?: string
  /** 하네스가 삽입한 메시지 id. */
  nativeMessageId?: string
}

/** 처리기가 턴에 넘기는 사건 — 세션 이벤트와 삽입 표지. */
export type ProcessorEvent = SessionEvent | PromptInserted

// ── ACP 갱신 → 세션 이벤트 ──────────────────────────────────────────────────────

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

export function sessionEventTypeOf(update: AcpSessionUpdate): SessionEventType {
  return 'toolCallId' in update && update.toolCallId.startsWith('task:')
    ? 'session.task'
    : ACP_EVENT[update.sessionUpdate]
}

/** 처리기가 받은 갱신 → 세션 이벤트. ACP 값은 그대로 싣고, 세션 확정 패치와 실행 안 됨의 오류 여부만 `oo` 로 옮긴다. */
export function sessionEventOfAcp(sessionId: string, update: AcpSessionUpdate): SessionEvent {
  const event = { type: sessionEventTypeOf(update), sessionId, acp: update }
  const patch =
    update.sessionUpdate === 'session_info_update' ? sessionPatchOfMeta(update._meta) : undefined
  if (patch) return { ...event, oo: { patch } } as SessionEvent
  const isError =
    update.sessionUpdate === 'tool_call_update' && update.status === 'cancelled'
      ? isErrorOfMeta(update._meta)
      : undefined
  return (isError === undefined ? event : { ...event, oo: { isError } }) as SessionEvent
}

// ── 읽기 ────────────────────────────────────────────────────────────────────────

/** 이벤트의 ACP 갱신. 요청 값(권한 · prompt)과 삽입 표지는 갱신이 아니다. */
export function acpOf(event: ProcessorEvent): AcpSessionUpdate | undefined {
  const { acp } = event as { acp?: object }
  return acp && 'sessionUpdate' in acp ? (acp as AcpSessionUpdate) : undefined
}

/** 세션 확정 패치 — 하네스의 확정 갱신이나 앱이 정한 값(권한 모드 · 작업 폴더)에만 있다. 설정 갱신에는 없다. */
export function sessionPatchOf(event: ProcessorEvent): SessionPatch | undefined {
  return event.type === 'session.info' ? event.oo?.patch : undefined
}

type Meta = Record<string, unknown> | null | undefined
const metaOf = (update: AcpSessionUpdate | undefined): Meta =>
  (update as { _meta?: Meta } | undefined)?._meta

/** 채널 세션의 이벤트인가. 하위 세션(`subagent:<도구 호출>`)의 이벤트는 그 도구 호출 안의 일이다. */
export function isChannelEvent(event: ProcessorEvent): boolean {
  return acpChildToolRun(event.sessionId) === undefined
}

/** 채널 세션의 상태 갱신. 하위 세션의 상태는 그 작업의 상태라 턴을 움직이지 않는다. */
export function channelStateOf(
  event: ProcessorEvent
): { state: AcpStateUpdate['state']; stopReason?: AcpStopReason; segment?: string } | undefined {
  const update = acpOf(event)
  if (update?.sessionUpdate !== 'state_update' || !isChannelEvent(event)) return undefined
  const { state, stopReason } = update as {
    state: AcpStateUpdate['state']
    stopReason?: AcpStopReason | null
  }
  const segment = segmentOf(update._meta)
  return {
    state,
    ...(stopReason ? { stopReason } : {}),
    ...(segment !== undefined ? { segment } : {})
  }
}

export interface TurnFailure {
  error: ClassifiedError
  responseInputIds?: string[]
  nativeMessageId?: string
  /** 실패한 구간 — 그 실패를 싣는 idle 의 구간 id. */
  segment?: string
}

/**
 * 턴 실패 — 채널 세션 idle 의 `_meta` 분류가 정본이다. 끝 사유가 error 인데 분류가 없거나 모양이 다르면 끝 사유의 메시지로
 * `stream_error` 를 쓴다. 세션에 묶이지 못한 실패는 처리기가 `session.state` 의 `oo.error` 로 낸다.
 */
export function failureOf(event: ProcessorEvent): TurnFailure | undefined {
  if (event.type !== 'session.state' || !isChannelEvent(event)) return undefined
  const update = acpOf(event)
  if (!update) return event.oo?.error ? { error: event.oo.error } : undefined
  if (update.sessionUpdate !== 'state_update' || update.state !== 'idle') return undefined
  const error =
    errorOfMeta(update._meta) ??
    (update.stopReason === 'error'
      ? {
          category: 'stream_error' as const,
          message: update.error?.message ?? 'Provider failed',
          retryable: false
        }
      : undefined)
  if (!error) return undefined
  const segment = segmentOf(update._meta)
  return {
    error,
    ...failureOfMeta(update._meta),
    ...(segment !== undefined ? { segment } : {})
  }
}

/** 채널 세션의 사용량 — 그 응답의 본문이 끝났다는 신호다(내용 다음, 끝 앞에 온다). */
export function usageOf(event: ProcessorEvent): ProviderReportedTelemetry | undefined {
  const update = acpOf(event)
  return update?.sessionUpdate === 'usage_update' && isChannelEvent(event)
    ? (update._meta?.['com.orcinus-orca/usage'] as ProviderReportedTelemetry | undefined)
    : undefined
}

// 하네스 도구 호출의 갱신 — 백그라운드 합성 도구 호출(`session.task`)과 내용 조각은 아니다.
function toolCallOf(event: ProcessorEvent): AcpToolCallUpdate | undefined {
  const update = event.type === 'session.tool' ? acpOf(event) : undefined
  return update?.sessionUpdate === 'tool_call_update' ? update : undefined
}

export interface ToolStart {
  toolCallId: string
  name: string
  parentToolRunId?: string
}

/** 도구 호출의 시작(in_progress). */
export function toolStartOf(event: ProcessorEvent): ToolStart | undefined {
  const update = toolCallOf(event)
  if (update?.status !== 'in_progress') return undefined
  const parentToolRunId = acpChildToolRun(event.sessionId)
  return {
    toolCallId: update.toolCallId,
    name: update.name ?? '',
    ...(parentToolRunId !== undefined ? { parentToolRunId } : {})
  }
}

const FINAL = new Set<unknown>(['completed', 'failed', 'cancelled'])

/** 하네스가 낸 도구 호출의 끝. 철회는 끝이 아니다. */
export function toolFinalOf(event: ProcessorEvent): AcpToolCallUpdate | undefined {
  const update = toolCallOf(event)
  return update && FINAL.has(update.status) && !isRetractedMeta(update._meta) ? update : undefined
}

/** 하네스가 거둔 도구 호출(폴백 재시도) — 표지가 있는 갱신뿐이다. */
export function retractedToolOf(event: ProcessorEvent): string | undefined {
  const update = toolCallOf(event)
  return update && isRetractedMeta(update._meta) ? update.toolCallId : undefined
}

/** 하네스 작업(하위 에이전트 · 셸 · 그 밖)의 단계 — 띄운 도구 호출이 키다. */
export interface TaskFacts {
  toolUseId: string
  phase?: string
  taskId?: string
  subagentType?: string
  status?: SubagentNotice['status']
  summary?: string
  durationMs?: number
  toolUses?: number
}

/** 작업 갱신이 싣는 사실. 하위 에이전트는 그 하위 세션이 도구 호출을 말하고, 셸 · 그 밖의 작업은 사실이 직접 싣는다. */
export function taskOf(event: ProcessorEvent): TaskFacts | undefined {
  const update = event.type === 'session.task' ? acpOf(event) : undefined
  const task = metaOf(update)?.['com.orcinus-orca/task'] as TaskFacts | undefined
  if (!task) return undefined
  const { sessionId } = update as { sessionId?: string }
  return { ...task, toolUseId: acpChildToolRun(sessionId) ?? task.toolUseId }
}

export interface ReceivedInput {
  messageId: string
  text: string
  origin: ReceivedMessageOrigin
  nativeMessageId?: string
}

/** 하네스가 스스로 넣은 입력 — 출처가 붙은 `user_message`. 넘긴 입력의 삽입은 처리기가 `processor.inserted` 로 낸다. */
export function receivedInputOf(event: ProcessorEvent): ReceivedInput | undefined {
  const update = acpOf(event)
  if (update?.sessionUpdate !== 'user_message') return undefined
  const origin = update._meta?.[ACP_ORIGIN_META] as ReceivedMessageOrigin | undefined
  if (!origin) return undefined
  const nativeMessageId = update._meta?.[OO_NATIVE_MESSAGE_META] as string | undefined
  return {
    messageId: update.messageId,
    // 글이 아닌 블록은 빈 글로 읽는다.
    text: (update.content ?? []).map((block) => (block as { text?: string }).text).join(''),
    origin,
    ...(nativeMessageId !== undefined ? { nativeMessageId } : {})
  }
}

const MODEL_TEXT = new Set<unknown>([
  'agent_message_chunk',
  'agent_thought_chunk',
  'agent_message',
  'agent_thought'
])

/** 채널 세션의 모델 출력 — 첫 출력이 그 입력을 하네스가 받았다는 증거다(메시지 · 생각 · 도구 시작). */
export function isModelOutput(event: ProcessorEvent): boolean {
  return (
    isChannelEvent(event) &&
    (toolStartOf(event) !== undefined || MODEL_TEXT.has(acpOf(event)?.sessionUpdate))
  )
}

const QUIET = new Set<unknown>(['state_update', 'config_option_update', 'notice'])

/**
 * 받을 턴을 만들지 않는 갱신 — 상태 · 설정 · 알림 · 백그라운드 표시와 넘긴 입력의 되돌림이다. 턴 밖에서 오면 다음에 열리는
 * 턴이 앞에 싣고, 응답이 왔다는 증거로 세지 않는다. 작업 단계를 싣는 갱신은 정착할 것이 있으므로 조용하지 않다.
 */
export function isQuiet(event: ProcessorEvent): boolean {
  const update = acpOf(event)
  if (!update || taskOf(event)) return false
  if (update.sessionUpdate === 'user_message') return receivedInputOf(event) === undefined
  if (update.sessionUpdate === 'tool_call_content_chunk') return update.content.type === 'terminal'
  return (
    QUIET.has(update.sessionUpdate) ||
    (event.type === 'session.task' && update.sessionUpdate !== 'subagent_update')
  )
}

/** 하위 작업 · 백그라운드의 일 — 중단한 응답의 꼬리를 버리는 동안에도 받는다. */
export function isBackgroundScoped(event: ProcessorEvent): boolean {
  return (
    !isChannelEvent(event) ||
    event.type === 'session.task' ||
    acpOf(event)?.sessionUpdate === 'tool_call_content_chunk'
  )
}

// ── 처리기 · 조정자가 정한 사실 ─────────────────────────────────────────────────

/** 세션 확정 패치 — 포트 갱신 없이 앱이 정한 값(권한 모드 · 모델 · 작업 폴더). */
export function sessionPatchEvent(
  sessionId: string,
  patch: SessionPatch
): SessionEvent<'session.info'> {
  return { type: 'session.info', sessionId, oo: { patch } }
}

/** 합성 도구 정착 — 하네스가 내지 않은 결과라 ACP 값이 없다. */
export function toolSettlementEvent(
  sessionId: string,
  settled: ToolSettlement
): SessionEvent<'session.tool'> {
  return { type: 'session.tool', sessionId, oo: { settled } }
}

/** 하네스가 만든 산출물 파일 — 확장 갱신이라 ACP 값이 없다. 저장 쪽이 게시를 확인하고 산출물을 채운다. */
export function capturedOutputEvent(
  sessionId: string,
  captured: { toolCallId?: string | null; artifact?: { publicationId?: string } | null }
): SessionEvent<'artifact.published'> {
  const { toolCallId, artifact } = captured
  return {
    type: 'artifact.published',
    sessionId,
    oo: {
      ...(toolCallId ? { toolCallId } : {}),
      ...(artifact?.publicationId ? { publicationId: artifact.publicationId } : {})
    }
  }
}

/** 어느 세션에도 묶이지 못한 실패 — 세션 id 가 없어 ACP 갱신으로 낼 수 없다. */
export function unboundFailureEvent(error: ClassifiedError): SessionEvent<'session.state'> {
  return { type: 'session.state', sessionId: '', oo: { error } }
}

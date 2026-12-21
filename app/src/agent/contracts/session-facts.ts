// 세션 이벤트의 사실 술어(0362 D-006 · D-016 · D-012). 조정자 · 송신기 · 처리기가 같은 판정을 쓴다.
//
// 세션 이벤트는 ACP 갱신(`acp`)과 Orcinus orca 칸(`oo`)으로 이루어진다. 이 모듈은 그 둘에서 사실을 읽는 순수 함수만 둔다 —
// 이벤트를 만들거나 바꾸지 않는다(만드는 자리는 처리기 `sessionEventOfAcp` 와 조정자·송신기의 합성 사건 자리다).

import type { AcpSessionUpdate, AcpStopReason } from '../../shared/acp/v2'
import type { ClassifiedError } from '../../shared/ipc'
import { acpChildToolRun } from '../../shared/acp-child-session'
import type { SessionEvent, SessionPatch, ToolSettlement } from '../../shared/session-events'
import type { ReceivedMessageOrigin } from '../../shared/session-schedules'

/** 세션 이벤트의 ACP 갱신 몸통 — 권한 요청 같은 ACP 요청 값은 갱신이 아니다. */
export function acpOf(ev: SessionEvent): AcpSessionUpdate | undefined {
  const acp: unknown = ev.acp
  return typeof acp === 'object' && acp !== null && 'sessionUpdate' in acp
    ? (acp as AcpSessionUpdate)
    : undefined
}

/** 갱신의 `_meta` (없으면 undefined). */
export function metaOf(update: AcpSessionUpdate | undefined): Record<string, unknown> | undefined {
  if (!update || !('_meta' in update)) return undefined
  const meta = (update as { _meta?: unknown })._meta
  return typeof meta === 'object' && meta !== null ? (meta as Record<string, unknown>) : undefined
}

/** `com.orcinus-orca/<field>` 칸(갱신 `_meta` 의 Orcinus orca 값). */
export function ooMetaOf<T = unknown>(
  update: AcpSessionUpdate | undefined,
  field: string
): T | undefined {
  return metaOf(update)?.[`com.orcinus-orca/${field}`] as T | undefined
}

/** 턴의 끝 — 주 세션의 idle 상태 갱신이다. 하위 세션의 idle 은 그 작업의 끝이라 세지 않는다(ADR-019). */
export function turnEndOf(ev: SessionEvent): AcpStopReason | undefined {
  const update = acpOf(ev)
  if (update?.sessionUpdate !== 'state_update' || update.state !== 'idle') return undefined
  if (acpChildToolRun(ev.sessionId) !== undefined) return undefined
  return update.stopReason ?? undefined
}

/** 턴 실패 — 끝 사유 error 인 idle 의 오류 칸(D-005). 없으면 undefined. */
export function errorOf(ev: SessionEvent): ClassifiedError | undefined {
  const error = ev.oo && 'error' in ev.oo ? (ev.oo as { error?: ClassifiedError }).error : undefined
  return error
}

/** 주 세션의 사용량 갱신 — 턴이 끝나기 전에 온다(D-005 · `usage_update._meta.usage`). */
export function usageOf(ev: SessionEvent): Record<string, unknown> | undefined {
  const update = acpOf(ev)
  if (update?.sessionUpdate !== 'usage_update') return undefined
  const usage = ooMetaOf<Record<string, unknown>>(update, 'usage')
  return usage ?? undefined
}

/** 도구 호출 시작 — 실행 중(in_progress) 갱신이고 철회 표지가 없다. */
export function toolStartOf(
  ev: SessionEvent
): { toolCallId: string; name?: string; parentToolRunId?: string } | undefined {
  const update = acpOf(ev)
  if (update?.sessionUpdate !== 'tool_call_update' || update.status !== 'in_progress')
    return undefined
  if (ev.oo && 'retracted' in ev.oo) return undefined
  const name = (update as { name?: unknown }).name
  const parent = acpChildToolRun(ev.sessionId)
  return {
    toolCallId: update.toolCallId,
    ...(typeof name === 'string' ? { name } : {}),
    ...(parent !== undefined ? { parentToolRunId: parent } : {})
  }
}

/** 끝 상태 도구 갱신(completed · failed · cancelled)의 도구 호출 id — 짝 지을 실행 중 표 · 묶음 키의 자리(ACP 값). */
export function toolFinalOf(ev: SessionEvent): string | undefined {
  const update = acpOf(ev)
  if (update?.sessionUpdate !== 'tool_call_update') return undefined
  return update.status === 'completed' ||
    update.status === 'failed' ||
    update.status === 'cancelled'
    ? update.toolCallId
    : undefined
}

/** 처리기가 정한 도구 정착(끝 상태 갱신 · 합성 정착). */
export function toolSettledOf(ev: SessionEvent): ToolSettlement | undefined {
  return ev.oo && 'settled' in ev.oo ? (ev.oo as { settled?: ToolSettlement }).settled : undefined
}

/** 거둔(폴백 재시도) 도구 호출 — 철회 표지. */
export function retractedToolOf(ev: SessionEvent): string | undefined {
  if (!(ev.oo && 'retracted' in ev.oo)) return undefined
  const update = acpOf(ev)
  return update?.sessionUpdate === 'tool_call_update' ? update.toolCallId : undefined
}

/** 하위 서브에이전트 작업 갱신 — `_meta.task` 의 칸과 부모 도구 호출 id. */
export interface SubagentFacts {
  toolUseId: string
  taskId?: string
  subagentType?: string
  description?: string
  phase?: string
  status?: string
  summary?: string
  durationMs?: number
  toolUses?: number
  background?: true
}

export function subagentOf(ev: SessionEvent): SubagentFacts | undefined {
  const update = acpOf(ev)
  if (update?.sessionUpdate !== 'subagent_update') return undefined
  const task = ooMetaOf<Record<string, unknown>>(update, 'task')
  const childSession = (update as { sessionId?: unknown }).sessionId
  const toolUseId = typeof childSession === 'string' ? acpChildToolRun(childSession) : undefined
  if (toolUseId === undefined) return undefined
  const str = (value: unknown): string | undefined =>
    typeof value === 'string' ? value : undefined
  const num = (value: unknown): number | undefined =>
    typeof value === 'number' ? value : undefined
  return {
    toolUseId,
    ...(str(task?.taskId) !== undefined ? { taskId: str(task?.taskId) } : {}),
    ...(str(task?.subagentType) !== undefined ? { subagentType: str(task?.subagentType) } : {}),
    ...(str(task?.description) !== undefined ? { description: str(task?.description) } : {}),
    ...(str(task?.phase) !== undefined ? { phase: str(task?.phase) } : {}),
    ...(str(task?.status) !== undefined ? { status: str(task?.status) } : {}),
    ...(str(task?.summary) !== undefined ? { summary: str(task?.summary) } : {}),
    ...(num(task?.durationMs) !== undefined ? { durationMs: num(task?.durationMs) } : {}),
    ...(num(task?.toolUses) !== undefined ? { toolUses: num(task?.toolUses) } : {}),
    ...(task?.background === true ? { background: true as const } : {})
  }
}

/** 하네스가 받은 입력의 사실(D-014) — `user_message` 의 messageId · content · 출처. */
export interface ReceivedInputFacts {
  messageId: string
  text: string
  origin?: ReceivedMessageOrigin
}

export function receivedInputOf(ev: SessionEvent): ReceivedInputFacts | undefined {
  const update = acpOf(ev)
  if (update?.sessionUpdate !== 'user_message') return undefined
  const text = (update.content ?? [])
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
  const origin = ooMetaOf<ReceivedMessageOrigin>(update, 'origin')
  return {
    messageId: update.messageId,
    text,
    ...(origin !== undefined ? { origin } : {})
  }
}

// 응답 모델 출력(조정자가 첫 출력으로 입력을 확정하는 사건) — 메시지 조각 · 생각 · 완료 본문 · 도구 시작.
export function isModelOutput(ev: SessionEvent): boolean {
  const update = acpOf(ev)
  if (!update) return false
  switch (update.sessionUpdate) {
    case 'agent_message_chunk':
    case 'agent_thought_chunk':
    case 'agent_message':
    case 'agent_thought':
      return true
    case 'tool_call_update':
      return update.status === 'in_progress' && !(ev.oo && 'retracted' in ev.oo)
    default:
      return false
  }
}

/** 처리기 · 조정자가 정한 도구 정착 사건(ACP 값 없음) — 옛 `tool.call.completed` 합성 자리의 세션 이벤트. */
export function toolSettlementEvent(
  sessionId: string,
  settled: ToolSettlement
): SessionEvent<'session.tool'> {
  return { type: 'session.tool', sessionId, oo: { settled } }
}

/** 처리기 · 조정자가 정한 턴 끝 갱신(주 세션 idle · ACP 값 없이 끝 사유만) — 합성 terminal 자리. */
export function idleEndEvent(
  sessionId: string,
  stopReason: 'end_turn' | 'cancelled'
): SessionEvent<'session.state'> {
  const event: SessionEvent<'session.state'> = {
    type: 'session.state',
    sessionId,
    acp: { sessionUpdate: 'state_update', state: 'idle', stopReason }
  }
  SYNTHETIC.add(event)
  return event
}

// 조정자가 합성한 턴 끝 사건 표지 — 화면 중계는 하네스가 낸 끝만 싣는다(옛 합성 terminal 은 중계되지 않았다).
const SYNTHETIC = new WeakSet<object>()

export function isSyntheticEvent(ev: SessionEvent): boolean {
  return SYNTHETIC.has(ev)
}

/** 세션 확정 패치 사건 — 옛 `session.updated` 의 세션 이벤트 자리(`session.info` · `oo.patch`). */
export function sessionPatchEvent(
  sessionId: string,
  patch: SessionPatch
): SessionEvent<'session.info'> {
  return { type: 'session.info', sessionId, oo: { patch } }
}

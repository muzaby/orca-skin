// 대화 내용 → ACP v2 내용 갱신(ADR-019). 하네스를 모른다 — 두 채널이 어댑터 출력(NormalizedEvent)에서
// 같은 규칙으로 갱신을 만든다. 상태는 셋뿐이다: 열린 메시지 id · 소개한 하위 세션 · 도구 호출이 난 세션.
//
// 규칙:
// - 메시지·생각: 조각은 그 세션·종류의 열린 메시지 id 로 붙고, 완성 이벤트가 같은 id 로 내용을 정한 뒤 닫는다.
//   응답의 끝(사용량 · 오류 · 중단)에서 열린 id 를 버린다. id 는 이 대응이 만든다(하네스 id 는 `_meta`).
// - 도구 호출: toolCallId = toolRunId. 시작은 in_progress, 결과는 completed · failed(오류) · cancelled(실행 안 됨),
//   철회는 cancelled. 갱신은 그 도구가 난 세션으로 간다.
// - 하위 에이전트: 부모 도구 호출 X 안의 일은 하위 세션 `subagent:X` 의 갱신이다. 그 세션의 첫 갱신 전에 X 가 난
//   세션에 `subagent_update` 와 X 의 내용 조각 `{ type: 'session' }` 을 먼저 낸다(ACP 소개 규칙).
//   작업 단계(subagent.task)는 하위 세션의 `state_update` 와 부모 쪽 `subagent_update.state` 거울로 낸다.
// - ACP 필드가 없는 표시 값은 같은 이름의 `_meta["com.orcinus-orca/<필드>"]` 에 원형으로 싣는다.
// - 하네스 입력 삽입·끝·오류는 수명 기계가 낸다. 처리기·창이 만드는 이벤트는 포트 밖이다.

import { randomUUID } from 'node:crypto'
import {
  OO_OUTPUT_CAPTURED_UPDATE,
  OO_SCHEDULES_UPDATE,
  type OoAcpSessionUpdate
} from '../../../shared/acp/extensions'
import type {
  AcpMeta,
  AcpStateUpdate,
  AcpToolCallStatus,
  AcpToolKind
} from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import { ACP_INTERNAL_ERROR, type AcpLifecycleSignal } from './acp-port'

const META = 'com.orcinus-orca/'

/** 부모 도구 호출 id → 하위 세션 id. */
export const acpChildSession = (toolRunId: string): string => `subagent:${toolRunId}`

const TOOL_KINDS: Record<string, AcpToolKind> = {
  read: 'read',
  notebookread: 'read',
  edit: 'edit',
  multiedit: 'edit',
  write: 'edit',
  notebookedit: 'edit',
  patch: 'edit',
  grep: 'search',
  glob: 'search',
  ls: 'search',
  list: 'search',
  bash: 'execute',
  bashoutput: 'execute',
  webfetch: 'fetch',
  websearch: 'fetch',
  exitplanmode: 'switch_mode',
  enterplanmode: 'switch_mode'
}

/** 도구 이름 → ACP 도구 종류. 대소문자를 가리지 않고, 표에 없으면 other. */
export function acpToolKind(toolName: string): AcpToolKind {
  return TOOL_KINDS[toolName.toLowerCase()] ?? 'other'
}

const defined = (fields: Record<string, unknown>): [string, unknown][] =>
  Object.entries(fields).filter(([, value]) => value !== undefined)

/** 정의된 값만 `com.orcinus-orca/<이름>` 키로 담는다. 하나도 없으면 undefined. */
function meta(fields: Record<string, unknown>): AcpMeta | undefined {
  const entries = defined(fields)
  return entries.length ? Object.fromEntries(entries.map(([k, v]) => [META + k, v])) : undefined
}
const withMeta = <T extends object>(update: T, fields: Record<string, unknown>): T => {
  const value = meta(fields)
  return value ? { ...update, _meta: value } : update
}

/** 작업 단계 → 하위 세션 상태. started 는 running, 정착은 idle(완료 end_turn · 실패 error · 멈춤 cancelled). */
function taskState(
  event: Extract<NormalizedEvent, { type: 'subagent.task' }>
): AcpStateUpdate | undefined {
  if (event.phase === 'started') return { state: 'running' }
  if (event.phase !== 'settled' || !event.status) return undefined
  if (event.status === 'completed') return { state: 'idle', stopReason: 'end_turn' }
  if (event.status === 'stopped') return { state: 'idle', stopReason: 'cancelled' }
  return {
    state: 'idle',
    stopReason: 'error',
    error: { code: ACP_INTERNAL_ERROR, message: event.summary ?? 'subagent failed' }
  }
}

export interface AcpContent {
  /** 한 하네스 신호에서 나온 어댑터 출력 → 보낼 내용 신호(순서 그대로). */
  map(events: readonly NormalizedEvent[]): AcpLifecycleSignal[]
}

export function createAcpContent(newId: () => string = randomUUID): AcpContent {
  const open = new Map<string, string>()
  const announced = new Set<string>()
  const toolSession = new Map<string, string | undefined>()
  const toolTitle = new Map<string, string>()

  return {
    map(events) {
      const out: AcpLifecycleSignal[] = []
      const emit = (update: OoAcpSessionUpdate, session?: string): void => {
        out.push(session ? { kind: 'update', update, session } : { kind: 'update', update })
      }
      // 하위 세션 X 를 처음 쓰기 전에 X 가 난 세션에 소개한다. 반환값은 하위 세션 id.
      const child = (toolRunId: string, title?: string, fallback?: string): string => {
        const id = acpChildSession(toolRunId)
        if (announced.has(id)) return id
        announced.add(id)
        const parent = toolSession.get(toolRunId)
        const name = title ?? toolTitle.get(toolRunId) ?? fallback
        emit(
          { sessionUpdate: 'subagent_update', sessionId: id, ...(name ? { title: name } : {}) },
          parent
        )
        emit(
          {
            sessionUpdate: 'tool_call_content_chunk',
            toolCallId: toolRunId,
            content: { type: 'session', sessionId: id }
          },
          parent
        )
        return id
      }
      const scope = (parentToolRunId: string | undefined): string | undefined =>
        parentToolRunId ? child(parentToolRunId) : undefined
      const messageId = (kind: string, session: string | undefined): string => {
        const key = `${kind}:${session ?? ''}`
        let id = open.get(key)
        if (!id) {
          id = newId()
          open.set(key, id)
        }
        return id
      }
      const close = (kind: string, session: string | undefined): void => {
        open.delete(`${kind}:${session ?? ''}`)
      }

      for (const event of events) {
        switch (event.type) {
          case 'message.delta':
          case 'message.reasoning.delta': {
            const session = scope(event.parentToolRunId)
            const kind = event.type === 'message.delta' ? 'message' : 'thought'
            emit(
              {
                sessionUpdate: kind === 'message' ? 'agent_message_chunk' : 'agent_thought_chunk',
                messageId: messageId(kind, session),
                content: { type: 'text', text: event.delta.text }
              },
              session
            )
            break
          }
          case 'message.completed': {
            const session = scope(event.parentToolRunId)
            const id = messageId('message', session)
            close('message', session)
            emit(
              withMeta(
                {
                  sessionUpdate: 'agent_message' as const,
                  messageId: id,
                  content: [{ type: 'text' as const, text: event.message.text }]
                },
                { nativeMessageId: event.nativeMessageId }
              ),
              session
            )
            break
          }
          case 'message.reasoning': {
            const session = scope(event.parentToolRunId)
            const id = messageId('thought', session)
            close('thought', session)
            emit(
              withMeta(
                {
                  sessionUpdate: 'agent_thought' as const,
                  messageId: id,
                  content: [{ type: 'text' as const, text: event.text }]
                },
                { nativeMessageId: event.nativeMessageId, signature: event.signature }
              ),
              session
            )
            break
          }
          case 'tool.call.started': {
            const session = scope(event.parentToolRunId)
            toolSession.set(event.toolRunId, session)
            const description = (event.args as { description?: unknown } | null)?.description
            if (typeof description === 'string' && description.trim() !== '')
              toolTitle.set(event.toolRunId, description)
            emit(
              withMeta(
                {
                  sessionUpdate: 'tool_call_update' as const,
                  toolCallId: event.toolRunId,
                  title: event.toolName,
                  name: event.toolName,
                  kind: acpToolKind(event.toolName),
                  status: 'in_progress' as const,
                  rawInput: event.args
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  providerTool: event.providerTool,
                  editPreview: event.editPreview
                }
              ),
              session
            )
            break
          }
          case 'tool.call.completed': {
            const session = event.parentToolRunId
              ? scope(event.parentToolRunId)
              : toolSession.get(event.toolRunId)
            const status: AcpToolCallStatus = event.nonExecution
              ? 'cancelled'
              : event.isError
                ? 'failed'
                : 'completed'
            emit(
              withMeta(
                {
                  sessionUpdate: 'tool_call_update' as const,
                  toolCallId: event.toolRunId,
                  status,
                  rawOutput: event.result
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  durationMs: event.durationMs,
                  subagentMeta: event.subagentMeta,
                  structuredOutput: event.structuredOutput,
                  nonExecution: event.nonExecution
                }
              ),
              session
            )
            break
          }
          case 'tool.call.retracted':
            for (const toolRunId of event.toolRunIds)
              emit(
                { sessionUpdate: 'tool_call_update', toolCallId: toolRunId, status: 'cancelled' },
                toolSession.get(toolRunId)
              )
            break
          case 'subagent.task': {
            const id = child(event.toolUseId, event.description, event.subagentType)
            const parent = toolSession.get(event.toolUseId)
            const task = Object.fromEntries(
              defined({
                phase: event.phase,
                taskId: event.taskId,
                subagentType: event.subagentType,
                description: event.description,
                model: event.model,
                durationMs: event.durationMs,
                toolUses: event.toolUses,
                lastToolName: event.lastToolName,
                status: event.status,
                summary: event.summary,
                runState: event.runState,
                isBackgrounded: event.isBackgrounded,
                background: event.background
              })
            )
            const state = taskState(event)
            if (state) emit({ sessionUpdate: 'state_update', ...state }, id)
            emit(
              {
                sessionUpdate: 'subagent_update',
                sessionId: id,
                ...(state ? { state } : {}),
                _meta: { [META + 'task']: task }
              },
              parent
            )
            break
          }
          case 'telemetry':
            open.clear()
            if (event.usage)
              emit(
                withMeta(
                  {
                    sessionUpdate: 'usage_update' as const,
                    ...(event.usage.contextTokens !== undefined
                      ? { used: event.usage.contextTokens }
                      : {}),
                    ...(event.usage.contextWindow !== undefined
                      ? { size: event.usage.contextWindow }
                      : {}),
                    ...(event.usage.costUsd !== undefined
                      ? { cost: { amount: event.usage.costUsd, currency: 'USD' } }
                      : {})
                  },
                  { usage: event.usage }
                )
              )
            break
          case 'error':
          case 'turn.aborted':
            open.clear()
            break
          case 'session.compacted':
            emit(
              withMeta(
                {
                  sessionUpdate: 'compaction_update' as const,
                  compactionId: newId(),
                  status: 'completed' as const
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  trigger: event.trigger,
                  preTokens: event.preTokens,
                  postTokens: event.postTokens
                }
              )
            )
            break
          case 'session.schedules':
            emit({
              sessionUpdate: OO_SCHEDULES_UPDATE,
              schedules: event.schedules,
              ...(event.pendingWakeup !== undefined ? { pendingWakeup: event.pendingWakeup } : {})
            })
            break
          case 'output.captured':
            emit({
              sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE,
              ...(event.toolRunId ? { toolCallId: event.toolRunId } : {}),
              ...(event.artifact ? { artifact: event.artifact } : {})
            })
            break
          default:
            break
        }
      }
      return out
    }
  }
}

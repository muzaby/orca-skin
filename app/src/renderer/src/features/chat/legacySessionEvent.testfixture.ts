// 0360 이전 렌더러 단위·통합 시험 픽스처용 변환기 — 프로덕션 코드에서 import 금지(*.testfixture.ts).
// 옛 TestWireEvent 표본을 0360 §10-A 의 SessionEvent 모양으로 바꿔 기존 시험이 새 화면 수신기를
// 그대로 검증할 수 있게 한다.

import type { TestWireEvent } from '../../../../shared/test-wire-event.testfixture'
import type { SessionEvent } from '../../../../shared/session-events'
import { SEGMENT_META } from '../../../../shared/session-segment'
import { acpChildSession } from '../../../../shared/acp-child-session'

const OO_META = 'com.orcinus-orca/'

/** 이미 SessionEvent 면 그대로, 옛 TestWireEvent 면 대응하는 SessionEvent 로 바꾼다(시험 픽스처 전용). */
export function legacyToSessionEvent(ev: TestWireEvent | SessionEvent): SessionEvent {
  if (
    ev.type === 'session.message' ||
    ev.type === 'session.tool' ||
    ev.type === 'session.state' ||
    ev.type === 'session.permission' ||
    ev.type === 'session.task' ||
    ev.type === 'session.info' ||
    ev.type === 'session.compaction' ||
    ev.type === 'session.notice' ||
    ev.type === 'session.schedules' ||
    ev.type === 'session.activity' ||
    ev.type === 'prompt.queued' ||
    ev.type === 'prompt.accepted' ||
    ev.type === 'prompt.cancelled' ||
    ev.type === 'worktree.progress'
  ) {
    return ev
  }
  const baseSessionId = 'sessionId' in ev && ev.sessionId !== undefined ? ev.sessionId : ''
  const parentToolRunId =
    'parentToolRunId' in ev && typeof ev.parentToolRunId === 'string'
      ? ev.parentToolRunId
      : undefined
  const sessionId = parentToolRunId ? acpChildSession(parentToolRunId) : baseSessionId
  const group = {
    ...('messageKey' in ev && ev.messageKey !== undefined ? { messageKey: ev.messageKey } : {}),
    ...('messageKeySource' in ev && ev.messageKeySource !== undefined
      ? { messageKeySource: ev.messageKeySource }
      : {})
  }
  const ooGroup = Object.keys(group).length > 0 ? group : undefined

  switch (ev.type) {
    case 'message.delta':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_message_chunk',
          messageId: group.messageKey ?? 'm-delta',
          content: { type: 'text', text: ev.delta.text }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'message.reasoning.delta':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_thought_chunk',
          messageId: group.messageKey ?? 'm-thought',
          content: { type: 'text', text: ev.delta.text }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'message.completed':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_message',
          messageId: group.messageKey ?? 'm-done',
          content: [{ type: 'text', text: ev.message.text }]
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'message.reasoning':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_thought',
          messageId: group.messageKey ?? 'm-thought',
          content: [{ type: 'text', text: ev.text }],
          ...(ev.signature !== undefined
            ? { _meta: { [`${OO_META}signature`]: ev.signature } }
            : {})
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'tool.call.started':
      return {
        type: 'session.tool',
        sessionId,
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: ev.toolRunId,
          status: 'in_progress',
          name: ev.toolName,
          rawInput: ev.args,
          ...(ev.providerTool !== undefined || ev.editPreview !== undefined
            ? {
                _meta: {
                  ...(ev.providerTool !== undefined
                    ? { [`${OO_META}providerTool`]: ev.providerTool }
                    : {}),
                  ...(ev.editPreview !== undefined
                    ? { [`${OO_META}editPreview`]: ev.editPreview }
                    : {})
                }
              }
            : {})
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'tool.call.completed': {
      const meta: Record<string, unknown> = {}
      if (ev.durationMs !== undefined) meta[`${OO_META}durationMs`] = ev.durationMs
      if (ev.subagentMeta !== undefined) meta[`${OO_META}subagentMeta`] = ev.subagentMeta
      if (ev.structuredOutput !== undefined)
        meta[`${OO_META}structuredOutput`] = ev.structuredOutput
      if (ev.nonExecution !== undefined) meta[`${OO_META}nonExecution`] = ev.nonExecution
      const oo = {
        ...group,
        ...(ev.isError ? { isError: true } : {}),
        ...(ev.artifact ? { artifact: ev.artifact } : {})
      }
      return {
        type: 'session.tool',
        sessionId,
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: ev.toolRunId,
          status: ev.nonExecution ? 'cancelled' : ev.isError ? 'failed' : 'completed',
          rawOutput: ev.result,
          ...(Object.keys(meta).length > 0 ? { _meta: meta } : {})
        },
        ...(Object.keys(oo).length > 0 ? { oo } : {})
      }
    }
    case 'session.compacted':
      return {
        type: 'session.compaction',
        sessionId,
        acp: {
          sessionUpdate: 'compaction_update',
          compactionId: `c-${ev.trigger}-${ev.preTokens ?? 0}`,
          status: 'completed',
          _meta: {
            [`${OO_META}trigger`]: ev.trigger,
            ...(ev.preTokens !== undefined ? { [`${OO_META}preTokens`]: ev.preTokens } : {})
          }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'subagent.task':
      if (ev.phase === 'settled' && ev.background === true) {
        return {
          type: 'session.task',
          sessionId: baseSessionId,
          oo: {
            ...group,
            background: true,
            notice: {
              toolCallId: ev.toolUseId,
              ...(ev.status !== undefined ? { status: ev.status } : {}),
              ...(ev.durationMs !== undefined ? { durationMs: ev.durationMs } : {}),
              ...(ev.summary !== undefined ? { summary: ev.summary } : {})
            }
          }
        }
      }
      return {
        type: 'session.task',
        sessionId: baseSessionId,
        acp: {
          sessionUpdate: 'subagent_update',
          sessionId: acpChildSession(ev.toolUseId),
          _meta: {
            [`${OO_META}task`]: {
              phase: ev.phase,
              ...(ev.taskId !== undefined ? { taskId: ev.taskId } : {}),
              ...(ev.model !== undefined ? { model: ev.model } : {}),
              ...(ev.subagentType !== undefined ? { subagentType: ev.subagentType } : {}),
              ...(ev.durationMs !== undefined ? { durationMs: ev.durationMs } : {}),
              ...(ev.toolUses !== undefined ? { toolUses: ev.toolUses } : {}),
              ...(ev.lastToolName !== undefined ? { lastToolName: ev.lastToolName } : {}),
              ...(ev.status !== undefined ? { status: ev.status } : {}),
              ...(ev.runState !== undefined ? { runState: ev.runState } : {}),
              ...(ev.isBackgrounded !== undefined ? { isBackgrounded: ev.isBackgrounded } : {})
            }
          }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'telemetry':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        acp: {
          sessionUpdate: 'usage_update',
          used: ev.usage?.contextTokens ?? 0,
          size: ev.usage?.contextWindow ?? 0,
          ...(ev.usage ? { _meta: { [`${OO_META}usage`]: ev.usage } } : {})
        }
      }
    case 'turn.ended':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
      }
    case 'turn.aborted':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'cancelled' }
      }
    case 'error':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        oo: {
          ...group,
          error: ev.error,
          ...(ev.failure ? { failure: ev.failure } : {})
        }
      }
    case 'response.boundary':
      return ev.boundary.phase === 'begin'
        ? {
            type: 'session.state',
            sessionId: baseSessionId,
            acp: {
              sessionUpdate: 'state_update',
              state: 'running',
              _meta: { [SEGMENT_META]: ev.boundary.id }
            },
            ...(ooGroup ? { oo: ooGroup } : {})
          }
        : {
            type: 'session.state',
            sessionId: baseSessionId,
            acp: {
              sessionUpdate: 'state_update',
              state: 'idle',
              stopReason:
                ev.boundary.outcome === 'aborted'
                  ? 'cancelled'
                  : ev.boundary.outcome === 'failed'
                    ? 'error'
                    : 'end_turn',
              _meta: { [SEGMENT_META]: ev.boundary.id }
            },
            ...(ooGroup ? { oo: ooGroup } : {})
          }
    case 'session.updated':
      return {
        type: 'session.info',
        sessionId: ev.sessionId,
        oo: { patch: ev.patch }
      }
    case 'message.queued':
      return {
        type: 'prompt.queued',
        sessionId: baseSessionId,
        acp: [{ type: 'text', text: ev.text }],
        oo: {
          id: ev.id,
          createdAt: ev.createdAt,
          ...(ev.requirements ? { requirements: ev.requirements } : {}),
          ...(ev.attachmentViews ? { attachmentViews: ev.attachmentViews } : {})
        }
      }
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
    case 'message.cancelled':
      return {
        type: 'prompt.cancelled',
        sessionId: ev.sessionId,
        oo: { ids: ev.ids }
      }
    case 'turn.retrying':
      return {
        type: 'session.notice',
        sessionId: baseSessionId,
        oo: { retry: { attempt: ev.attempt, maxRetries: ev.maxRetries, error: ev.error } }
      }
    case 'permission.requested':
      return {
        type: 'session.permission',
        sessionId: baseSessionId,
        oo: { approvalId: ev.approvalId, origin: ev.origin, action: ev.action }
      }
    case 'permission.resolved':
      return {
        type: 'session.permission',
        sessionId: baseSessionId,
        oo: { approvalId: ev.approvalId, resolution: ev.resolution }
      }
    case 'output.captured':
      return {
        type: 'artifact.published',
        sessionId: ev.sessionId,
        oo: {
          ...group,
          ...(ev.toolRunId !== undefined ? { toolCallId: ev.toolRunId } : {}),
          ...(ev.artifact !== undefined ? { artifact: ev.artifact } : {}),
          ...(ev.responseId !== undefined ? { responseId: ev.responseId } : {})
        }
      }
    case 'input.received':
      return {
        type: 'prompt.accepted',
        sessionId: ev.sessionId,
        oo: {
          ids: [],
          messageKey: `i:n:${ev.nativeMessageId ?? ev.uuid ?? 'received'}`,
          rowId: 0,
          createdAt: 0,
          text: ev.text,
          ...(ev.origin ? { origin: ev.origin } : {})
        }
      }
    case 'artifact.published': {
      // 이미 SessionEvent 모양이면 그대로 반환
      if (!('artifact' in ev)) return ev as SessionEvent
      return {
        type: 'artifact.published',
        sessionId: ev.sessionId,
        oo: {
          artifact: ev.artifact
        }
      }
    }
    case 'worktree.preparing':
      return {
        type: 'worktree.progress',
        sessionId: baseSessionId,
        oo: { step: ev.step }
      }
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
      return {
        type: 'session.info',
        sessionId: baseSessionId
      }
  }
}

/**
 * 채널 세션 상태 갱신(0360 §10-A · D-003) — 진행은 `running`, 끝은 끝 사유가 있는 `idle` 하나다.
 * 턴의 시작·끝을 흉내 낼 때 쓴다(`legacyToSessionEvent` 로 옮길 옛 이벤트가 없다).
 */
export function channelStateEvent(
  sessionId: string,
  state: 'running' | 'requires_action' | 'idle',
  stopReason?: 'end_turn' | 'cancelled' | 'error'
): SessionEvent {
  return {
    type: 'session.state',
    sessionId,
    acp: {
      sessionUpdate: 'state_update',
      state,
      ...(stopReason !== undefined ? { stopReason } : {})
    }
  } as SessionEvent
}

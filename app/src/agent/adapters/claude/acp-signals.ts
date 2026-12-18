// Claude 하네스 신호 → ACP 수명 신호(ADR-017). 순수 대응 — SDK 메시지를 읽기만 한다.
//
// 실측(번들 CLI 2.1.337, 0347 plan §8 표 M): 넘긴 입력의 uuid 는 그 입력을 처음 소비한 main 프레임의
// `user_message_uuids` 에 실린다 — system/init·system/status(requesting)·첫 stream_event·첫 assistant·result.
// 실행 중에 넘긴 입력은 도구 라운드 사이에 접혀 다음 system/status 의 목록에 더해진다.

import type { AcpContentBlock, AcpError, AcpStopReason } from '../../../shared/acp/v2'
import { isRecord } from '../../../shared/obj'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'
import { ACP_INTERNAL_ERROR, type AcpLifecycleSignal } from '../common/acp-port'
import type { FailureMeta } from '../../../shared/acp-oo-meta'
import type { ClassifiedError } from '../../../shared/ipc'
import { makeClassifiedError } from '../../../node/infra/errors'
import { claudeResponseInputs } from './input-receipts'

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** main 프레임(하위 에이전트 프레임이 아닌 SDK 메시지)이면 그 레코드. */
function mainFrame(message: unknown): Record<string, unknown> | undefined {
  return isRecord(message) && message.parent_tool_use_id == null ? message : undefined
}

/** main 프레임이 알리는 입력 uuid — 종류와 무관하게 `user_message_uuids`(없으면 `user_message_uuid`)와 replay 사용자 메시지의 uuid. */
export function claudeInsertedIds(message: unknown): string[] {
  const frame = mainFrame(message) ?? {}
  const listed = Array.isArray(frame.user_message_uuids)
    ? frame.user_message_uuids
    : [frame.user_message_uuid]
  const replayed = frame.isReplay === true ? [frame.uuid] : []
  return [...new Set([...replayed, ...listed].filter(isText))]
}

/** main 프레임이 foreground 진행을 알리는가 — stream_event · assistant · 상태가 있는 system/status. */
export function claudeRunning(message: unknown): boolean {
  const frame = mainFrame(message)
  if (frame?.type === 'stream_event' || frame?.type === 'assistant') return true
  return frame?.subtype === 'status' && frame.status != null
}

/** main result 의 끝 — 중단(aborted*)은 cancelled, 최대 턴은 max_turn_requests, 실패는 error. */
export function claudeEnded(message: unknown):
  | {
      stopReason: AcpStopReason
      error?: AcpError
      classified?: ClassifiedError
      failure?: FailureMeta
    }
  | undefined {
  const frame = mainFrame(message)
  if (frame?.type !== 'result') return undefined
  if (String(frame.terminal_reason).startsWith('aborted')) return { stopReason: 'cancelled' }
  if (frame.subtype === 'error_max_turns') return { stopReason: 'max_turn_requests' }
  if (frame.is_error === true || frame.subtype !== 'success') {
    const errors = Array.isArray(frame.errors) ? frame.errors.filter(isText) : []
    const text = isText(frame.result)
      ? frame.result
      : errors.join('\n') || `Claude result failed (${String(frame.subtype)})`
    const responseInputIds = claudeResponseInputs(message)
    return {
      stopReason: 'error',
      error: { code: ACP_INTERNAL_ERROR, message: text },
      // 결과 오류의 분류 — 옛 경로와 같은 stream_error(제공자 claude) 다.
      classified: makeClassifiedError('stream_error', text, { provider: 'claude' }),
      ...(responseInputIds.length > 0 ? { failure: { responseInputIds } } : {})
    }
  }
  if (frame.stop_reason === 'max_tokens') return { stopReason: 'max_tokens' }
  if (frame.stop_reason === 'refusal') return { stopReason: 'refusal' }
  return { stopReason: 'end_turn' }
}

/** main 프레임의 API 재시도(system/api_retry) → notice. foreground 는 running 그대로다. */
export function claudeRetryNotice(message: unknown): AcpLifecycleSignal | undefined {
  const frame = mainFrame(message)
  if (frame?.type !== 'system' || frame.subtype !== 'api_retry') return undefined
  const status = typeof frame.error_status === 'number' ? ` (${frame.error_status})` : ''
  return {
    kind: 'update',
    update: {
      sessionUpdate: 'notice',
      severity: 'warning',
      title: `재시도 ${String(frame.attempt)}/${String(frame.max_retries)}`,
      description: `${String(frame.error)}${status}`
    }
  }
}

/** 하네스가 스스로 넣은 입력(UserPromptSubmit hook·wire 합성 메시지 — `ClaudeInputReceipts` 가 확정). */
export interface ClaudeReceivedInput {
  uuid: string
  text: string
  origin: ReceivedMessageOrigin
}

/** 채널 하나의 Claude 신호 대응. 넘긴 입력(uuid)만 프레임 목록으로 삽입을 판정한다. */
export class ClaudeAcpSignals {
  private readonly delivered = new Map<string, AcpContentBlock[] | undefined>()

  /** 하네스에 넘긴 입력. 이 uuid 가 main 프레임 목록에 처음 보일 때 삽입이다. */
  deliver(uuid: string, content?: AcpContentBlock[]): void {
    this.delivered.set(uuid, content)
  }

  /** UserPromptSubmit hook — 하네스가 입력을 받아 foreground 를 시작했다. */
  hook(): AcpLifecycleSignal[] {
    return [{ kind: 'running' }]
  }

  /** SDK 메시지 하나 → 신호. 순서: running → 재시도 알림 → 넘긴 입력의 삽입 → 하네스 입력의 삽입 → 끝(끝만 있으면 running 이 앞선다). */
  map(message: unknown, received: readonly ClaudeReceivedInput[] = []): AcpLifecycleSignal[] {
    const signals: AcpLifecycleSignal[] = claudeRunning(message) ? [{ kind: 'running' }] : []
    const notice = claudeRetryNotice(message)
    if (notice) signals.push(notice)
    for (const id of claudeInsertedIds(message).filter((id) => this.delivered.has(id))) {
      signals.push({ kind: 'inserted', messageId: id, content: this.delivered.get(id) })
      this.delivered.delete(id)
    }
    for (const { uuid, text, origin } of received)
      signals.push({ kind: 'inserted', messageId: uuid, content: [{ type: 'text', text }], origin })
    const ended = claudeEnded(message)
    if (ended) {
      // 끝은 열린 응답에만 든다 — 응답을 연 신호 없이 온 결과(예: 시작 전 실패)도 오류 끝을 잃지 않게 먼저 연다(D-008).
      if (!signals.some((signal) => signal.kind === 'running')) signals.unshift({ kind: 'running' })
      signals.push({ kind: 'ended', ...ended })
    }
    return signals
  }
}

// OpenCode 하네스 신호 → ACP 수명 신호(ADR-017). 순수 대응 — SSE 이벤트를 읽기만 한다.
//
// 실측(OpenCode 1.19.0, 0347 plan §8 표 M): 넘긴 prompt 는 그 messageID 의 사용자 메시지가 저장될 때
// (`message.updated` role user) 삽입된다 — promptAsync 응답(204)은 접수일 뿐이다. 실행 중에 넘긴
// prompt 도 바로 저장되고 다음 단계에 접힌다. foreground 는 `session.status` busy 로 시작하고
// idle(`session.status` idle · `session.idle`)로 끝난다. 끝의 이유는 그 구간 마지막 어시스턴트 메시지다.

import type { Event } from '@opencode-ai/sdk/v2'
import type { AcpContentBlock, AcpError, AcpStopReason } from '../../../../shared/acp/v2'
import type { ReceivedMessageOrigin } from '../../../../shared/session-schedules'
import { ACP_INTERNAL_ERROR, type AcpLifecycleSignal } from '../../common/acp-port'

type Failure = { name?: string; data?: unknown }
type Ending = { stopReason: AcpStopReason; error?: AcpError }

const BY_ERROR: Record<string, AcpStopReason> = {
  MessageAbortedError: 'cancelled',
  MessageOutputLengthError: 'max_tokens',
  ContentFilterError: 'refusal'
}
const BY_FINISH: Record<string, AcpStopReason> = {
  length: 'max_tokens',
  'content-filter': 'refusal'
}

/** 구간 끝의 이유 — 세션 중단 오류가 먼저, 다음은 마지막 어시스턴트 메시지의 오류·finish, 그다음 세션 오류. */
export function openCodeEnded(
  last: { finish?: string; error?: Failure } | undefined,
  sessionError?: Failure
): Ending {
  if (sessionError?.name === 'MessageAbortedError') return { stopReason: 'cancelled' }
  const error = last?.error ?? sessionError
  if (!error) return { stopReason: BY_FINISH[last?.finish ?? ''] ?? 'end_turn' }
  const named = BY_ERROR[error.name ?? '']
  if (named) return { stopReason: named }
  const data = error.data as { message?: unknown } | undefined
  const message =
    typeof data?.message === 'string' ? data.message : (error.name ?? 'OpenCode error')
  return { stopReason: 'error', error: { code: ACP_INTERNAL_ERROR, message } }
}

/** 하네스가 스스로 넣은 입력(합성 텍스트 조각 — `OpenCodeNativeInputs` 가 확정). */
export interface OpenCodeReceivedInput {
  uuid: string
  text: string
  origin: ReceivedMessageOrigin
  nativeMessageId?: string
}

/** 채널 하나(root 세션)의 OpenCode 신호 대응. 하위 세션 이벤트는 보지 않는다. */
export class OpenCodeAcpSignals {
  private readonly delivered = new Map<string, AcpContentBlock[] | undefined>()
  private last: { finish?: string; error?: Failure } | undefined
  private sessionError: Failure | undefined

  constructor(private readonly sessionId: string) {}

  /** 하네스에 넘긴 prompt 의 messageID. 이 id 의 사용자 메시지가 저장될 때 삽입이다. */
  deliver(messageId: string, content?: AcpContentBlock[]): void {
    this.delivered.set(messageId, content)
  }

  /** SSE 이벤트 하나 → 신호. 순서: 넘긴 prompt 의 삽입 → 하네스 입력의 삽입 → running → 재시도 알림 → 끝. */
  map(event: Event, received: readonly OpenCodeReceivedInput[] = []): AcpLifecycleSignal[] {
    if ((event.properties as { sessionID?: unknown }).sessionID !== this.sessionId) return []
    const signals: AcpLifecycleSignal[] = []
    if (event.type === 'message.updated') {
      const info = event.properties.info
      if (info.role === 'assistant') this.last = { finish: info.finish, error: info.error }
      else if (this.delivered.has(info.id)) {
        signals.push({ kind: 'inserted', messageId: info.id, content: this.delivered.get(info.id) })
        this.delivered.delete(info.id)
      }
    }
    for (const { uuid, text, origin, nativeMessageId } of received)
      signals.push({
        kind: 'inserted',
        messageId: uuid,
        content: [{ type: 'text', text }],
        origin,
        ...(nativeMessageId ? { nativeMessageId } : {})
      })
    if (event.type === 'session.error') this.sessionError = event.properties.error
    const status = event.type === 'session.status' ? event.properties.status : undefined
    // 앞 실행이 끝난 뒤(idle 뒤) 알린 오류는 새 실행의 끝 사유가 아니다(0364 D-068).
    if (status?.type === 'busy') this.sessionError = undefined
    if (status?.type === 'busy' || status?.type === 'retry') signals.push({ kind: 'running' })
    if (status?.type === 'retry')
      signals.push({
        kind: 'update',
        update: {
          sessionUpdate: 'notice',
          severity: 'warning',
          title: `재시도 ${status.attempt}`,
          description: status.message
        }
      })
    if (status?.type === 'idle' || event.type === 'session.idle') signals.push(this.ended())
    return signals
  }

  /** 지금 구간의 끝 — idle 이벤트, 또는 실패로 은퇴하는 채널이 idle 을 기다리지 않고 닫을 때. */
  ended(): AcpLifecycleSignal {
    const signal = { kind: 'ended' as const, ...openCodeEnded(this.last, this.sessionError) }
    this.last = undefined
    this.sessionError = undefined
    return signal
  }
}

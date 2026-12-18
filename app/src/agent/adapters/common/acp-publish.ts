// 사건 묶음 → ACP 발행(0362 D-003). 사설 `HarnessEvent` 를 ACP 갱신으로 바꿔 수명 기계에 넣는다.
//
// 사건 묶음만 내는 어댑터(mock · OpenCode 의 발행 경로)가 쓴다. Claude 는 메시지마다 수명 신호를 따로 정해
// `withAcpContent` 로 합친다. 끝 사건(`telemetry` · `error` · `turn.aborted`)은 수명 기계의 끝 신호가 된다 —
// 처리기는 그 idle 갱신으로 구간을 닫는다(D-008 · D-013).

import { ACP_INTERNAL_ERROR } from './acp-port'
import type { AcpContent } from './acp-content'
import type { AcpLifecycle } from './acp-lifecycle'
import type { HarnessEvent } from './harness-event'

export function publishHarnessAcp(
  lifecycle: AcpLifecycle,
  content: AcpContent,
  events: readonly HarnessEvent[]
): void {
  for (const signal of content.map(events)) lifecycle.apply(signal)
  const end = events.find(
    (event) => event.type === 'telemetry' || event.type === 'error' || event.type === 'turn.aborted'
  )
  if (end === undefined) return
  if (end.type === 'turn.aborted') {
    lifecycle.apply({ kind: 'ended', stopReason: 'cancelled' })
  } else if (end.type === 'error') {
    const failure = {
      ...(end.responseInputIds ? { responseInputIds: end.responseInputIds } : {}),
      ...(end.nativeMessageId ? { nativeMessageId: end.nativeMessageId } : {})
    }
    lifecycle.apply({
      kind: 'ended',
      stopReason: 'error',
      error: { code: ACP_INTERNAL_ERROR, message: end.error.message },
      classified: end.error,
      ...(Object.keys(failure).length > 0 ? { failure } : {})
    })
  } else {
    lifecycle.apply({ kind: 'ended', stopReason: 'end_turn' })
  }
}

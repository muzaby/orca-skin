// 처리기가 받은 ACP 갱신 한 건 → 세션 이벤트(0362 D-006 · D-016). 순수 함수다.
//
// 갱신의 ACP 값은 그대로 싣는다(`acp`). ACP 에 자리가 없어 `_meta` 로만 온 처리기 사실은 `oo` 칸으로 옮긴다:
// - 끝 사유 error 인 idle 의 오류 분류(D-005) → `oo.error` (분류가 없으면 `stream_error` 기본값) · 실패 소유 사실 → `oo.responseInputIds`·`oo.nativeMessageId`
// - 세션 확정 패치(D-005) → `oo.patch`
// - 거둔 도구 호출 표지(D-013) → `oo.retracted`
// - 실행되지 않은 도구 호출의 오류 여부 → `oo.isError` (끝 상태 결과는 ACP 갱신 자체가 싣는다)
// 메시지 묶음 키는 송신기가 ACP id 로 정한다(D-012) — 여기서 정하지 않는다.

import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import {
  errorOfMeta,
  failureOfMeta,
  isRetractedMeta,
  OO_IS_ERROR_META,
  sessionPatchOfMeta
} from '../../adapters/common/acp-oo-meta'
import type { ClassifiedError } from '../../../shared/ipc'
import { sessionEventTypeOf, type SessionEvent } from '../../../shared/session-events'

// 끝 사유 error 인 idle 의 분류 — 분류가 없으면 D-005 기본값(stream_error · 재시도 아님)이다.
function failureError(
  update: AcpSessionUpdate,
  meta: Record<string, unknown> | undefined
): ClassifiedError {
  const classified = errorOfMeta(meta)
  if (classified) return classified
  const raw = 'error' in update ? (update as { error?: unknown }).error : undefined
  const message =
    typeof raw === 'object' &&
    raw !== null &&
    typeof (raw as { message?: unknown }).message === 'string'
      ? (raw as { message: string }).message
      : 'Provider failed'
  return { category: 'stream_error', message, retryable: false } as ClassifiedError
}

export function sessionEventOfAcp(sessionId: string, update: AcpSessionUpdate): SessionEvent {
  const type = sessionEventTypeOf(update)
  const metaRecord = ('_meta' in update ? update._meta : undefined) as
    Record<string, unknown> | undefined
  const oo: Record<string, unknown> = {}
  if (
    update.sessionUpdate === 'state_update' &&
    update.state === 'idle' &&
    update.stopReason === 'error'
  ) {
    oo.error = failureError(update, metaRecord)
    const failure = failureOfMeta(metaRecord)
    if (failure?.responseInputIds) oo.responseInputIds = failure.responseInputIds
    if (failure?.nativeMessageId) oo.nativeMessageId = failure.nativeMessageId
  }
  if (update.sessionUpdate === 'session_info_update') {
    const patch = sessionPatchOfMeta(metaRecord)
    if (patch) oo.patch = patch
  }
  if (update.sessionUpdate === 'tool_call_update') {
    if (isRetractedMeta(metaRecord)) oo.retracted = true
    const isError = metaRecord?.[OO_IS_ERROR_META]
    if (update.status === 'cancelled' && typeof isError === 'boolean') oo.isError = isError
  }
  return (
    Object.keys(oo).length > 0
      ? { type, sessionId, acp: update, oo }
      : { type, sessionId, acp: update }
  ) as SessionEvent
}

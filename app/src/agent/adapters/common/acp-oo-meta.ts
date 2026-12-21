// ACP 에 자리가 없는 처리기 입력의 `_meta` 세 자리(0362 D-005 · D-013 · ADR-019 확장 규칙). 어댑터(수명 기계 · 하네스 신호)가
// 그 갱신의 `_meta` 에 싣고 처리기가 읽는다 — 키와 읽기 규칙의 SSOT 다.
// - idle 오류의 분류: 끝 사유 error 인 `state_update` 의 `_meta["com.orcinus-orca/error"]`
// - 세션 확정 패치: `session_info_update` 의 `_meta["com.orcinus-orca/session"]` · 거둔 도구 호출: cancelled `tool_call_update` 의 표지

import type { ClassifiedError } from '../../../shared/ipc'
import type { SessionPatch } from '../../../shared/session-events'

export const OO_ERROR_META = 'com.orcinus-orca/error'
export const OO_SESSION_META = 'com.orcinus-orca/session'

type Meta = Record<string, unknown> | null | undefined
// ACP 갱신(`sessionUpdate` 판별자 + `_meta`)의 모양. 초과 속성 검사가 리터럴 갱신을 막지 않도록 판별자를 적는다.
type WithMeta = { sessionUpdate?: unknown; _meta?: Record<string, unknown> | null }

type Carried<T> = T & { _meta: Record<string, unknown> }

function metaWith<T extends WithMeta>(update: T, key: string, value: unknown): Carried<T> {
  return { ...update, _meta: { ...(update._meta ?? {}), [key]: value } }
}

/** 오류 분류를 `_meta` 에 싣는다 — 원 오류(`cause`)는 싣지 않는다. */
export function withErrorMeta<T extends WithMeta>(update: T, error: ClassifiedError): Carried<T> {
  const { category, message, retryable, provider } = error
  const value = { category, message, retryable, ...(provider !== undefined ? { provider } : {}) }
  return metaWith(update, OO_ERROR_META, value)
}

/** `_meta` 의 오류 분류. 없거나 모양이 다르면 undefined. */
export function errorOfMeta(meta: Meta): ClassifiedError | undefined {
  const value = meta?.[OO_ERROR_META]
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const { category, message, retryable, provider } = value as Record<string, unknown>
  if (typeof category !== 'string' || category === '') return undefined
  if (typeof message !== 'string' || typeof retryable !== 'boolean') return undefined
  const error = {
    category,
    message,
    retryable,
    ...(typeof provider === 'string' ? { provider } : {})
  }
  return error as ClassifiedError
}

/** 세션 확정 패치를 `_meta` 에 싣는다. */
export function withSessionMeta<T extends WithMeta>(update: T, patch: SessionPatch): Carried<T> {
  return metaWith(update, OO_SESSION_META, patch)
}

/** `_meta` 의 세션 확정 패치. 없거나 객체가 아니면 undefined. */
export function sessionPatchOfMeta(meta: Meta): SessionPatch | undefined {
  const value = meta?.[OO_SESSION_META]
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return value as SessionPatch
}

export const OO_RETRACTED_META = 'com.orcinus-orca/retracted'
/** 실행되지 않은(cancelled) 도구 호출의 오류 여부 — 완료 갱신의 `_meta`(0362 · 처리기 `oo.isError`). */
export const OO_IS_ERROR_META = 'com.orcinus-orca/isError'

/** 하네스가 거둔(폴백 재시도) 도구 호출 — cancelled `tool_call_update` 에 표지를 싣는다(실행 안 됨과 가른다). */
export function withRetractedMeta<T extends WithMeta>(update: T): Carried<T> {
  return metaWith(update, OO_RETRACTED_META, true)
}

/** `_meta` 가 철회 표지를 싣는가. `true` 만 철회다. */
export function isRetractedMeta(meta: Meta): boolean {
  return meta?.[OO_RETRACTED_META] === true
}

/**
 * 실패 소유 사실 — 끝 사유 error 인 idle `state_update` 의 형제 `_meta["com.orcinus-orca/failure"]`(0362 · D-005 셋째 자리).
 * 실패 영수증이 붙을 사용자 메시지(`responseInputIds`)와 원 응답 id(`nativeMessageId`)는 하네스 수신 사실이라 ACP 에 자리가 없다.
 */
export const OO_FAILURE_META = 'com.orcinus-orca/failure'

export interface FailureMeta {
  responseInputIds?: string[]
  nativeMessageId?: string
}

export function withFailureMeta<T extends WithMeta>(update: T, failure: FailureMeta): Carried<T> {
  return metaWith(update, OO_FAILURE_META, failure)
}

/** `_meta` 의 실패 소유 사실. 없거나 빈 객체면 undefined. */
export function failureOfMeta(meta: Meta): FailureMeta | undefined {
  const value = meta?.[OO_FAILURE_META]
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const { responseInputIds, nativeMessageId } = value as Record<string, unknown>
  const ids = Array.isArray(responseInputIds)
    ? responseInputIds.filter((id): id is string => typeof id === 'string')
    : undefined
  const out: FailureMeta = {
    ...(ids !== undefined && ids.length > 0 ? { responseInputIds: ids } : {}),
    ...(typeof nativeMessageId === 'string' && nativeMessageId !== '' ? { nativeMessageId } : {})
  }
  return Object.keys(out).length > 0 ? out : undefined
}

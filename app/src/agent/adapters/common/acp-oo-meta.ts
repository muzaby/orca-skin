// ACP 에 자리가 없는 어댑터 사실의 `_meta` 자리(0362 · ADR-019 확장 규칙). 어댑터(수명 기계 · 내용 대응)가 그 갱신의
// `_meta` 에 싣고, 처리기가 읽는다 — 키와 읽기 규칙의 SSOT 다.
import type { ClassifiedError, SessionPatch } from '../../../shared/ipc'

export interface FailureMeta {
  responseInputIds?: string[]
  nativeMessageId?: string
}

export const OO_ERROR_META = 'com.orcinus-orca/error'
export const OO_FAILURE_META = 'com.orcinus-orca/failure'
export const OO_SESSION_META = 'com.orcinus-orca/session'
export const OO_RETRACTED_META = 'com.orcinus-orca/retracted'
export const OO_IS_ERROR_META = 'com.orcinus-orca/isError'
export const OO_NATIVE_MESSAGE_META = 'com.orcinus-orca/nativeMessageId'

type Meta = Record<string, unknown> | null | undefined
type WithMeta = { sessionUpdate?: unknown; _meta?: Record<string, unknown> | null }
type Carried<T> = T & { _meta: Record<string, unknown> }

function metaWith<T extends WithMeta>(update: T, key: string, value: unknown): Carried<T> {
  return { ...update, _meta: { ...update._meta, [key]: value } }
}
const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined

/** 분류된 실패의 자리 — 갱신 `_meta` 와 요청 거부의 `error.data` 가 같은 모양이다. 원 오류(`cause`)는 싣지 않는다. */
export function errorMeta(error: ClassifiedError): Record<string, unknown> {
  const { category, message, retryable, provider } = error
  return {
    [OO_ERROR_META]: {
      category,
      message,
      retryable,
      ...(provider !== undefined ? { provider } : {})
    }
  }
}
export function withErrorMeta<T extends WithMeta>(update: T, error: ClassifiedError): Carried<T> {
  return { ...update, _meta: { ...update._meta, ...errorMeta(error) } }
}
export function errorOfMeta(meta: Meta): ClassifiedError | undefined {
  const value = record(meta?.[OO_ERROR_META])
  if (!value) return undefined
  const { category, message, retryable, provider } = value
  if (typeof category !== 'string' || category === '') return undefined
  if (typeof message !== 'string' || typeof retryable !== 'boolean') return undefined
  return {
    category,
    message,
    retryable,
    ...(typeof provider === 'string' ? { provider } : {})
  } as ClassifiedError
}
export function withFailureMeta<T extends WithMeta>(update: T, failure: FailureMeta): Carried<T> {
  return metaWith(update, OO_FAILURE_META, failure)
}
export function failureOfMeta(meta: Meta): FailureMeta | undefined {
  const value = record(meta?.[OO_FAILURE_META])
  if (!value) return undefined
  const ids = Array.isArray(value.responseInputIds)
    ? value.responseInputIds.filter((id): id is string => typeof id === 'string')
    : undefined
  const out: FailureMeta = {
    ...(ids !== undefined && ids.length > 0 ? { responseInputIds: ids } : {}),
    ...(typeof value.nativeMessageId === 'string' && value.nativeMessageId !== ''
      ? { nativeMessageId: value.nativeMessageId }
      : {})
  }
  return Object.keys(out).length > 0 ? out : undefined
}
export function withSessionMeta<T extends WithMeta>(update: T, patch: SessionPatch): Carried<T> {
  return metaWith(update, OO_SESSION_META, patch)
}
export function sessionPatchOfMeta(meta: Meta): SessionPatch | undefined {
  return record(meta?.[OO_SESSION_META]) as SessionPatch | undefined
}
export function withRetractedMeta<T extends WithMeta>(update: T): Carried<T> {
  return metaWith(update, OO_RETRACTED_META, true)
}
export function isRetractedMeta(meta: Meta): boolean {
  return meta?.[OO_RETRACTED_META] === true
}
export function withIsErrorMeta<T extends WithMeta>(update: T, isError: boolean): Carried<T> {
  return metaWith(update, OO_IS_ERROR_META, isError)
}
export function isErrorOfMeta(meta: Meta): boolean | undefined {
  const value = meta?.[OO_IS_ERROR_META]
  return typeof value === 'boolean' ? value : undefined
}

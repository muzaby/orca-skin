// 0362 IT-01 — 어댑터 사실의 `_meta` 자리 다섯(키 · 값 모양 · 읽기 규칙). 처리기(0364)는 이 읽기로만 사실을 얻는다.
import { describe, expect, it } from 'vitest'
import {
  OO_ERROR_META,
  OO_FAILURE_META,
  OO_IS_ERROR_META,
  OO_RETRACTED_META,
  OO_SESSION_META,
  errorOfMeta,
  failureOfMeta,
  isErrorOfMeta,
  isRetractedMeta,
  sessionPatchOfMeta,
  withErrorMeta,
  withFailureMeta,
  withIsErrorMeta,
  withRetractedMeta,
  withSessionMeta
} from './acp-oo-meta'

const idle = {
  sessionUpdate: 'state_update' as const,
  state: 'idle' as const,
  stopReason: 'error' as const,
  _meta: { 'com.orcinus-orca/segment': 'g1' }
}

describe('0362 IT-01 `_meta` 자리', () => {
  it('키는 com.orcinus-orca/ 아래 다섯 이름이다', () => {
    expect([
      OO_ERROR_META,
      OO_FAILURE_META,
      OO_SESSION_META,
      OO_RETRACTED_META,
      OO_IS_ERROR_META
    ]).toEqual([
      'com.orcinus-orca/error',
      'com.orcinus-orca/failure',
      'com.orcinus-orca/session',
      'com.orcinus-orca/retracted',
      'com.orcinus-orca/isError'
    ])
  })

  it('오류 분류 — 원 오류(cause)는 싣지 않고, 있던 `_meta` 는 그대로 두며, 읽으면 같은 분류다', () => {
    const error = {
      category: 'auth_error' as const,
      message: '인증 만료',
      retryable: false,
      provider: 'opencode' as const,
      cause: new Error('raw')
    }
    const carried = withErrorMeta(idle, error)
    expect(carried._meta).toEqual({
      'com.orcinus-orca/segment': 'g1',
      'com.orcinus-orca/error': {
        category: 'auth_error',
        message: '인증 만료',
        retryable: false,
        provider: 'opencode'
      }
    })
    expect(JSON.parse(JSON.stringify(carried))).toEqual(carried)
    expect(errorOfMeta(carried._meta)).toEqual({
      category: 'auth_error',
      message: '인증 만료',
      retryable: false,
      provider: 'opencode'
    })
    const plain = withErrorMeta(idle, {
      category: 'stream_error',
      message: 'm',
      retryable: true
    })
    expect(errorOfMeta(plain._meta)).toEqual({
      category: 'stream_error',
      message: 'm',
      retryable: true
    })
    // provider 는 있을 때만 싣고 읽는다 — 값이 undefined 인 키도 남기지 않는다.
    expect(Object.hasOwn(plain._meta[OO_ERROR_META] as object, 'provider')).toBe(false)
    expect(Object.hasOwn(errorOfMeta(plain._meta)!, 'provider')).toBe(false)
    expect(
      errorOfMeta({
        [OO_ERROR_META]: { category: 'stream_error', message: 'm', retryable: true, provider: 7 }
      })
    ).toStrictEqual({ category: 'stream_error', message: 'm', retryable: true })
  })

  it('오류 분류 — 모양이 다르면 읽지 않는다', () => {
    for (const value of [
      undefined,
      null,
      'stream_error',
      [],
      { message: 'm', retryable: true },
      { category: '', message: 'm', retryable: true },
      { category: 'stream_error', retryable: true },
      { category: 'stream_error', message: 'm', retryable: 'yes' }
    ])
      expect(errorOfMeta({ [OO_ERROR_META]: value })).toBeUndefined()
    expect(errorOfMeta(undefined)).toBeUndefined()
    expect(errorOfMeta(null)).toBeUndefined()
  })

  it('실패 소유 — 응답 입력 id 와 native id 를 싣고, 비었거나 모양이 다르면 읽지 않는다', () => {
    const carried = withFailureMeta(idle, {
      responseInputIds: ['u1', 'u2'],
      nativeMessageId: 'm1'
    })
    expect(carried._meta[OO_FAILURE_META]).toEqual({
      responseInputIds: ['u1', 'u2'],
      nativeMessageId: 'm1'
    })
    expect(failureOfMeta(carried._meta)).toEqual({
      responseInputIds: ['u1', 'u2'],
      nativeMessageId: 'm1'
    })
    expect(failureOfMeta({ [OO_FAILURE_META]: { responseInputIds: ['u1'] } })).toEqual({
      responseInputIds: ['u1']
    })
    expect(failureOfMeta({ [OO_FAILURE_META]: { nativeMessageId: 'm1' } })).toEqual({
      nativeMessageId: 'm1'
    })
    for (const value of [undefined, {}, [], { responseInputIds: [] }, { nativeMessageId: '' }])
      expect(failureOfMeta({ [OO_FAILURE_META]: value })).toBeUndefined()
  })

  it('세션 패치 — 패치를 그대로 싣고 읽는다', () => {
    const patch = {
      backend: 'claude' as const,
      model: 'm',
      cwd: 'C:/w',
      worktree: null,
      agentTools: ['Read'],
      cliVersion: '2.0.0'
    }
    const carried = withSessionMeta({ sessionUpdate: 'session_info_update' as const }, patch)
    expect(carried).toEqual({
      sessionUpdate: 'session_info_update',
      _meta: { 'com.orcinus-orca/session': patch }
    })
    expect(sessionPatchOfMeta(carried._meta)).toEqual(patch)
    expect(sessionPatchOfMeta({})).toBeUndefined()
    for (const value of [undefined, null, 'x', 1, ['x']])
      expect(sessionPatchOfMeta({ [OO_SESSION_META]: value })).toBeUndefined()
  })

  it('철회 표지 — true 만 철회다', () => {
    const update = {
      sessionUpdate: 'tool_call_update' as const,
      toolCallId: 't1',
      status: 'cancelled' as const
    }
    const carried = withRetractedMeta(update)
    expect(carried).toEqual({
      ...update,
      _meta: { 'com.orcinus-orca/retracted': true }
    })
    expect(isRetractedMeta(carried._meta)).toBe(true)
    expect(isRetractedMeta({ [OO_RETRACTED_META]: 'true' })).toBe(false)
    expect(isRetractedMeta(undefined)).toBe(false)
  })

  it('실행 안 됨의 오류 여부 — 불리언만 읽는다', () => {
    const update = {
      sessionUpdate: 'tool_call_update' as const,
      toolCallId: 't1',
      status: 'cancelled' as const
    }
    expect(withIsErrorMeta(update, true)._meta).toEqual({
      'com.orcinus-orca/isError': true
    })
    expect(isErrorOfMeta(withIsErrorMeta(update, false)._meta)).toBe(false)
    expect(isErrorOfMeta(withIsErrorMeta(update, true)._meta)).toBe(true)
    expect(isErrorOfMeta({ [OO_IS_ERROR_META]: 'true' })).toBeUndefined()
    expect(isErrorOfMeta(undefined)).toBeUndefined()
  })
})

// 0362 IT-02 · AR-02 — ACP 에 자리가 없는 처리기 입력의 `_meta` 두 자리(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 처리기가 옛 이벤트 없이 ACP 만 받으므로(D-003), 옛 이벤트에만 있던 두 값을 어댑터가 ACP 갱신의 `_meta` 에 싣는다(D-005 ·
// ADR-019 확장 규칙): idle 오류의 분류(`ClassifiedError` — 원 오류 `cause` 는 싣지 않는다)는 끝 사유 error 인 `state_update` 에,
// 하네스가 아는 세션 확정 패치는 `session_info_update` 에. 다른 `_meta` 키(구간 id 등)는 그대로 남고 원본 갱신은 바뀌지 않는다.
// ΔV1(D-013): 하네스가 거둔(폴백 재시도) 도구 호출은 cancelled `tool_call_update` 의 `_meta["com.orcinus-orca/retracted"] = true` 로
// 실행 안 됨(cancelled)과 가른다 — `true` 만 철회다.

import { describe, expect, it } from 'vitest'
import {
  OO_ERROR_META,
  OO_RETRACTED_META,
  OO_SESSION_META,
  errorOfMeta,
  isRetractedMeta,
  sessionPatchOfMeta,
  withErrorMeta,
  withRetractedMeta,
  withSessionMeta
} from './acp-oo-meta'

describe('0362 IT-02 처리기 입력의 _meta 자리', () => {
  it('키는 확장 규칙의 이름이다', () => {
    expect(OO_ERROR_META).toBe('com.orcinus-orca/error')
    expect(OO_SESSION_META).toBe('com.orcinus-orca/session')
  })

  it('idle 오류 분류는 state_update 의 _meta 로 가서 그대로 읽힌다 — 원 오류는 싣지 않고 다른 _meta 는 남는다', () => {
    const idle = {
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'error',
      error: { code: -32603, message: 'boom' },
      _meta: { 'com.orcinus-orca/segment': 'g1' }
    }
    const error = {
      category: 'stream_error',
      message: 'boom',
      retryable: true,
      provider: 'claude',
      cause: new Error('원 오류')
    }
    const carried = withErrorMeta(idle, error as never)
    const classified = {
      category: 'stream_error',
      message: 'boom',
      retryable: true,
      provider: 'claude'
    }
    expect(carried._meta).toEqual({
      'com.orcinus-orca/segment': 'g1',
      'com.orcinus-orca/error': classified
    })
    expect(errorOfMeta(carried._meta)).toEqual(classified)
    expect(idle._meta).toEqual({ 'com.orcinus-orca/segment': 'g1' })
    const plain = withErrorMeta({ sessionUpdate: 'state_update' }, {
      category: 'auth_error',
      message: 'm',
      retryable: false
    } as never)
    expect(errorOfMeta(plain._meta)).toEqual({
      category: 'auth_error',
      message: 'm',
      retryable: false
    })
  })

  it('모양이 다른 오류 분류는 읽지 않는다', () => {
    const bad: unknown[] = [
      undefined,
      null,
      {},
      { [OO_ERROR_META]: 'boom' },
      { [OO_ERROR_META]: [] },
      { [OO_ERROR_META]: { category: '', message: 'm', retryable: true } },
      { [OO_ERROR_META]: { category: 'stream_error', retryable: true } },
      { [OO_ERROR_META]: { category: 'stream_error', message: 'm', retryable: 'yes' } }
    ]
    for (const meta of bad) expect(errorOfMeta(meta as never)).toBeUndefined()
  })

  it('세션 확정 패치는 session_info_update 의 _meta 로 가서 그대로 읽힌다', () => {
    const patch = {
      model: 'claude-opus-5-5',
      cwd: '/w',
      agentTools: ['Read'],
      cliVersion: '2.1.400'
    }
    const info = { sessionUpdate: 'session_info_update', _meta: { other: 1 } }
    const carried = withSessionMeta(info, patch)
    expect(carried._meta).toEqual({ other: 1, 'com.orcinus-orca/session': patch })
    expect(sessionPatchOfMeta(carried._meta)).toEqual(patch)
    for (const meta of [undefined, null, {}, { [OO_SESSION_META]: 'x' }, { [OO_SESSION_META]: [] }])
      expect(sessionPatchOfMeta(meta as never)).toBeUndefined()
  })

  it('거둔 도구 호출은 cancelled tool_call_update 의 _meta 표지로 싣고 true 만 철회로 읽는다(ΔV1)', () => {
    expect(OO_RETRACTED_META).toBe('com.orcinus-orca/retracted')
    const update = { sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'cancelled' }
    const carried = withRetractedMeta(update)
    expect(carried._meta).toEqual({ 'com.orcinus-orca/retracted': true })
    expect(isRetractedMeta(carried._meta)).toBe(true)
    expect(update).toEqual({
      sessionUpdate: 'tool_call_update',
      toolCallId: 't1',
      status: 'cancelled'
    })
    for (const meta of [
      undefined,
      null,
      {},
      { [OO_RETRACTED_META]: 'yes' },
      { [OO_RETRACTED_META]: false }
    ])
      expect(isRetractedMeta(meta as never)).toBe(false)
  })
})

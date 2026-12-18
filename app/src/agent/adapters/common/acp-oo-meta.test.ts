// 0362 UT · MD-01 — `acp-oo-meta.ts` 순수 규칙(구현자 작성). 보호 시험 IT-02 가 키 이름·왕복을 잠그고, 이 시험은
// 규칙 칸의 분기(provider 유무 · 모양 오류 칸 · 원본 불변 · 형제 `_meta` 보존 · 덮어쓰기)를 잠근다.

import { describe, expect, it } from 'vitest'
import type { ClassifiedError } from '../../../shared/ipc'
import { errorOfMeta, sessionPatchOfMeta, withErrorMeta, withSessionMeta } from './acp-oo-meta'

const base = { category: 'stream_error', message: 'm', retryable: true } as const

describe('withErrorMeta (MD-01)', () => {
  it('provider 가 없으면 값에 provider 키를 싣지 않는다', () => {
    const carried = withErrorMeta({ sessionUpdate: 'state_update' }, base as ClassifiedError)
    expect(carried._meta).toEqual({
      'com.orcinus-orca/error': { category: 'stream_error', message: 'm', retryable: true }
    })
    expect(Object.keys(carried._meta?.['com.orcinus-orca/error'] as object)).not.toContain(
      'provider'
    )
  })

  it('provider 가 있으면 값에 싣는다', () => {
    const carried = withErrorMeta({ sessionUpdate: 'state_update' }, {
      ...base,
      provider: 'opencode'
    } as ClassifiedError)
    expect(errorOfMeta(carried._meta)).toEqual({ ...base, provider: 'opencode' })
  })

  it('원본 갱신과 기존 _meta 를 바꾸지 않고 같은 키는 새 값으로 덮어쓴다', () => {
    const before = {
      sessionUpdate: 'state_update',
      _meta: {
        'com.orcinus-orca/segment': 'g1',
        'com.orcinus-orca/error': { category: 'old', message: 'x', retryable: false }
      }
    }
    const snapshot = JSON.parse(JSON.stringify(before))
    const carried = withErrorMeta(before, base as ClassifiedError)
    expect(before).toEqual(snapshot)
    expect(carried._meta).toEqual({
      'com.orcinus-orca/segment': 'g1',
      'com.orcinus-orca/error': { category: 'stream_error', message: 'm', retryable: true }
    })
  })
})

describe('errorOfMeta 모양 칸 (MD-01)', () => {
  it('provider 가 문자열이 아니면 분류는 읽되 provider 는 버린다', () => {
    const meta = { 'com.orcinus-orca/error': { ...base, provider: 7 } }
    expect(errorOfMeta(meta)).toEqual(base)
  })

  it('category 가 빈 문자열이면 읽지 않는다 — 빈 값과 없는 값을 구별한다', () => {
    expect(errorOfMeta({ 'com.orcinus-orca/error': { ...base, category: '' } })).toBeUndefined()
  })

  it('retryable 이 불리언이 아니면 읽지 않는다 — 기본값으로 메우지 않는다', () => {
    expect(
      errorOfMeta({ 'com.orcinus-orca/error': { ...base, retryable: 'true' } })
    ).toBeUndefined()
    expect(
      errorOfMeta({ 'com.orcinus-orca/error': { ...base, retryable: undefined } })
    ).toBeUndefined()
  })

  it('값이 null 이거나 category 가 없거나 문자열이 아니면 읽지 않는다 — 객체 검사 뒤 구조 분해가 던지지 않는다', () => {
    expect(errorOfMeta({ 'com.orcinus-orca/error': null })).toBeUndefined()
    expect(
      errorOfMeta({ 'com.orcinus-orca/error': { message: 'm', retryable: true } })
    ).toBeUndefined()
    expect(errorOfMeta({ 'com.orcinus-orca/error': { ...base, category: 5 } })).toBeUndefined()
  })

  it('형제 키(세션 패치)가 있어도 오류 자리만 읽는다', () => {
    const meta = { 'com.orcinus-orca/session': { model: 'x' } }
    expect(errorOfMeta(meta)).toBeUndefined()
  })
})

describe('세션 패치 _meta (MD-01)', () => {
  it('원본 session_info_update 를 바꾸지 않고 형제 _meta 를 남긴다', () => {
    const info = {
      sessionUpdate: 'session_info_update',
      _meta: { 'com.orcinus-orca/segment': 'g2' }
    }
    const carried = withSessionMeta(info, { model: 'm' } as never)
    expect(info._meta).toEqual({ 'com.orcinus-orca/segment': 'g2' })
    expect(carried._meta).toEqual({
      'com.orcinus-orca/segment': 'g2',
      'com.orcinus-orca/session': { model: 'm' }
    })
  })

  it('_meta 가 없는 갱신에도 싣는다', () => {
    const carried = withSessionMeta({ sessionUpdate: 'session_info_update' }, {
      model: 'm'
    } as never)
    expect(sessionPatchOfMeta(carried._meta)).toEqual({ model: 'm' })
  })

  it('배열 · 문자열 · null 은 패치로 읽지 않는다', () => {
    expect(sessionPatchOfMeta({ 'com.orcinus-orca/session': [] })).toBeUndefined()
    expect(sessionPatchOfMeta({ 'com.orcinus-orca/session': 'x' })).toBeUndefined()
    expect(sessionPatchOfMeta({ 'com.orcinus-orca/session': null })).toBeUndefined()
  })
})

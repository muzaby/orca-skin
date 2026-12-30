import { describe, expect, it } from 'vitest'
import { classifyOpenCodeError, OpenCodeChannelError, openCodeErrorTag } from './errors'

const api = (tag: string, fields: object = {}): Error =>
  Object.assign(new Error('secret'), { name: tag, _tag: tag, ...fields })
const FREE = "OpenCode's free tier can only be used from within OpenCode."

describe('오류 분류', () => {
  it.each<[string, unknown, boolean, string, RegExp]>([
    ['인증 실패', { type: 'provider.auth', status: 401 }, false, 'auth_error', /인증/],
    ['상태 코드 없는 인증 실패', { type: 'provider.auth' }, false, 'auth_error', /인증/],
    ['종류 없는 인증 실패', { status: 401 }, false, 'auth_error', /인증/],
    [
      '권한 없음',
      { type: 'provider.auth', status: 403 },
      false,
      'permission_denied',
      /권한과 계정/
    ],
    [
      '상태 코드가 다른 무료 모델 글',
      { status: 500, message: FREE },
      false,
      'stream_error',
      /실패/
    ],
    [
      '외부 앱에 막힌 무료 모델',
      { status: 403, message: FREE },
      false,
      'permission_denied',
      /무료 모델/
    ],
    [
      '응답 본문으로만 아는 무료 모델',
      { status: 403, message: 'secret', response: { body: FREE } },
      false,
      'permission_denied',
      /무료 모델/
    ],
    ['요청 한도', { status: 429 }, false, 'provider_connection_error', /429/],
    [
      '상태 코드 없는 요청 한도',
      { type: 'provider.rate-limit' },
      false,
      'provider_connection_error',
      /429/
    ],
    ['자동 요약 실패', { type: 'compaction.failed' }, false, 'stream_error', /컨텍스트 한도/],
    [
      '자동 요약이 실패한 답변의 잘못된 요청',
      { type: 'provider.invalid-request' },
      true,
      'stream_error',
      /컨텍스트 한도/
    ],
    ['잘못된 요청', { type: 'provider.invalid-request' }, false, 'stream_error', /응답이 실패/],
    ['자동 요약과 무관한 실패', { type: 'unknown' }, true, 'stream_error', /응답이 실패/],
    [
      '읽지 못한 첨부',
      api('InvalidRequestError', { field: 'files' }),
      false,
      'stream_error',
      /첨부/
    ],
    [
      '서버가 거절한 요청',
      api('InvalidRequestError', { kind: 'secret' }),
      false,
      'stream_error',
      /응답이 실패/
    ],
    [
      '끊긴 연결',
      Object.assign(new Error('Transport: secret'), { name: 'ClientError' }),
      false,
      'stream_error',
      /응답이 실패/
    ],
    ['없는 오류', undefined, false, 'stream_error', /응답이 실패/]
  ])('%s', (_name, error, overflow, category, message) => {
    const given = error && !(error instanceof Error) ? { message: 'secret', ...error } : error
    const result = classifyOpenCodeError(given, overflow)
    expect(result).toMatchObject({ category, provider: 'opencode', retryable: false })
    expect(result.message).toMatch(message)
    expect(JSON.stringify(result)).not.toContain('secret')
  })

  it('앱이 만든 오류는 그대로 보인다', () => {
    const denied = new OpenCodeChannelError('정책이 풀렸습니다.', 'permission_denied')
    expect(classifyOpenCodeError(denied)).toMatchObject({
      category: 'permission_denied',
      message: '정책이 풀렸습니다.'
    })
    for (const error of [new OpenCodeChannelError('없습니다.'), new Error('없습니다.')])
      expect(classifyOpenCodeError(error)).toMatchObject({
        category: 'provider_connection_error',
        message: '없습니다.'
      })
  })

  it('서버 API의 오류만 종류가 있다', () => {
    expect(openCodeErrorTag(api('SessionNotFoundError'))).toBe('SessionNotFoundError')
    expect(openCodeErrorTag(new Error('x'))).toBeUndefined()
    expect(openCodeErrorTag({ _tag: 'x' })).toBeUndefined()
  })
})

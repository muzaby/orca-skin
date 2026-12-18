import { describe, expect, it } from 'vitest'
import { ACP_INTERNAL_ERROR } from '../common/acp-port'
import {
  ClaudeAcpSignals,
  claudeEnded,
  claudeInsertedIds,
  claudeRetryNotice,
  claudeRunning
} from './acp-signals'

const result = (extra: Record<string, unknown>): Record<string, unknown> => ({
  type: 'result',
  subtype: 'success',
  is_error: false,
  terminal_reason: 'completed',
  stop_reason: 'end_turn',
  ...extra
})

describe('claudeInsertedIds — 표 C-삽입', () => {
  it('user_message_uuids 목록을 순서대로 낸다', () => {
    expect(
      claudeInsertedIds({ type: 'system', subtype: 'init', user_message_uuids: ['a', 'b'] })
    ).toEqual(['a', 'b'])
  })

  it('목록이 없으면 user_message_uuid 한 개를 낸다', () => {
    expect(claudeInsertedIds({ type: 'stream_event', user_message_uuid: 'a' })).toEqual(['a'])
  })

  it('replay 사용자 메시지는 uuid 로 알리고 목록과 중복을 합친다', () => {
    expect(
      claudeInsertedIds({ type: 'user', isReplay: true, uuid: 'a', user_message_uuids: ['a', 'b'] })
    ).toEqual(['a', 'b'])
  })

  it('빈 문자열·비문자열 원소는 무시한다', () => {
    expect(
      claudeInsertedIds({ type: 'assistant', user_message_uuids: ['', '  ', 3, null, 'c'] })
    ).toEqual(['c'])
  })

  it('replay 가 아닌 프레임의 uuid 는 삽입을 알리지 않는다 — 목록에 없는 replay uuid 만 알린다', () => {
    expect(claudeInsertedIds({ type: 'assistant', uuid: 'asst-1' })).toEqual([])
    expect(claudeInsertedIds({ type: 'user', isReplay: true, uuid: 'r1' })).toEqual(['r1'])
  })

  it('객체가 아닌 프레임은 삽입도 실행도 끝도 아니다', () => {
    expect(claudeInsertedIds(null)).toEqual([])
    expect(claudeRunning('x')).toBe(false)
    expect(claudeEnded(undefined)).toBeUndefined()
  })

  it('하위 에이전트 프레임은 삽입을 알리지 않는다', () => {
    expect(
      claudeInsertedIds({
        type: 'assistant',
        parent_tool_use_id: 'toolu_1',
        user_message_uuids: ['a']
      })
    ).toEqual([])
  })
})

describe('claudeRunning — 표 C-running', () => {
  it.each([
    ['stream_event', { type: 'stream_event' }, true],
    ['assistant', { type: 'assistant' }, true],
    ['status 있음', { type: 'system', subtype: 'status', status: 'requesting' }, true],
    ['status null', { type: 'system', subtype: 'status', status: null }, false],
    ['init', { type: 'system', subtype: 'init' }, false],
    ['result', { type: 'result' }, false],
    ['하위 에이전트 stream', { type: 'stream_event', parent_tool_use_id: 'x' }, false]
  ])('%s', (_name, frame, expected) => {
    expect(claudeRunning(frame)).toBe(expected)
  })
})

describe('claudeEnded — 표 C-끝', () => {
  it('aborted* 중단은 cancelled', () => {
    expect(
      claudeEnded(
        result({
          subtype: 'error_during_execution',
          is_error: true,
          terminal_reason: 'aborted_streaming'
        })
      )
    ).toEqual({
      stopReason: 'cancelled'
    })
  })

  it('error_max_turns 는 max_turn_requests', () => {
    expect(claudeEnded(result({ subtype: 'error_max_turns', is_error: true }))).toEqual({
      stopReason: 'max_turn_requests'
    })
  })

  it('실패는 error 와 -32603, result 글을 싣는다', () => {
    expect(
      claudeEnded(result({ subtype: 'error_during_execution', is_error: true, result: '깨짐' }))
    ).toEqual({
      stopReason: 'error',
      error: { code: ACP_INTERNAL_ERROR, message: '깨짐' },
      classified: expect.objectContaining({ category: 'stream_error', provider: 'claude' })
    })
  })

  it('is_error 가 false 여도 subtype 이 성공이 아니면 실패다', () => {
    expect(
      claudeEnded(result({ subtype: 'error_during_execution', is_error: false, result: 'x' }))
        ?.stopReason
    ).toBe('error')
  })

  it('글이 없으면 errors 줄을 잇고, 그것도 없으면 subtype 으로 쓴다', () => {
    expect(
      claudeEnded(result({ subtype: 'error_x', is_error: true, errors: ['a', 'b'] }))?.error
        ?.message
    ).toBe('a\nb')
    expect(claudeEnded(result({ subtype: 'error_x', is_error: true }))?.error?.message).toBe(
      'Claude result failed (error_x)'
    )
  })

  it('success 의 stop_reason 칸: max_tokens · refusal · 그 밖 end_turn', () => {
    expect(claudeEnded(result({ stop_reason: 'max_tokens' }))).toEqual({ stopReason: 'max_tokens' })
    expect(claudeEnded(result({ stop_reason: 'refusal' }))).toEqual({ stopReason: 'refusal' })
    expect(claudeEnded(result({ stop_reason: null }))).toEqual({ stopReason: 'end_turn' })
  })

  it('하위 에이전트 result 와 result 가 아닌 프레임은 끝이 아니다', () => {
    expect(claudeEnded(result({ parent_tool_use_id: 'x' }))).toBeUndefined()
    expect(claudeEnded({ type: 'assistant' })).toBeUndefined()
  })
})

describe('ClaudeAcpSignals.map — 순서와 넘긴 입력', () => {
  it('넘긴 입력만 삽입하고, 같은 프레임에서 넘긴 입력 → 하네스 입력 → 끝 순서로 낸다', () => {
    const s = new ClaudeAcpSignals()
    s.deliver('p1', [{ type: 'text', text: 'hi' }])
    const signals = s.map(
      {
        type: 'result',
        subtype: 'success',
        is_error: false,
        stop_reason: 'end_turn',
        user_message_uuids: ['p1', 'x']
      },
      [{ uuid: 'h1', text: 'hook', origin: 'hook' as never }]
    )
    // 응답을 연 신호가 없던 결과라 running 이 앞선다(끝은 열린 응답에만 든다 — D-008).
    expect(signals.map((x) => x.kind)).toEqual(['running', 'inserted', 'inserted', 'ended'])
    expect(signals[1]).toEqual({
      kind: 'inserted',
      messageId: 'p1',
      content: [{ type: 'text', text: 'hi' }]
    })
    expect(signals[2]).toMatchObject({ kind: 'inserted', messageId: 'h1' })
  })

  it('같은 uuid 는 처음 보일 때만 삽입한다', () => {
    const s = new ClaudeAcpSignals()
    s.deliver('p1')
    const first = s.map({
      type: 'system',
      subtype: 'status',
      status: 'requesting',
      user_message_uuids: ['p1']
    })
    const again = s.map({ type: 'assistant', user_message_uuids: ['p1'] })
    expect(first.filter((x) => x.kind === 'inserted')).toHaveLength(1)
    expect(again.filter((x) => x.kind === 'inserted')).toHaveLength(0)
  })

  it('넘기지 않은 uuid 는 삽입이 아니다', () => {
    expect(
      new ClaudeAcpSignals()
        .map({ type: 'assistant', user_message_uuids: ['zzz'] })
        .map((x) => x.kind)
    ).toEqual(['running'])
  })

  it('hook 은 running 신호다', () => {
    expect(new ClaudeAcpSignals().hook()).toEqual([{ kind: 'running' }])
  })
})

describe('claudeRetryNotice · map 재시도 알림 (표 C5)', () => {
  it('main system/api_retry 는 warning notice 로 매핑하고 error_status 숫자를 괄호로 붙인다', () => {
    expect(
      claudeRetryNotice({
        type: 'system',
        subtype: 'api_retry',
        attempt: 2,
        max_retries: 5,
        error: 'rate_limit',
        error_status: 429
      })
    ).toStrictEqual({
      kind: 'update',
      update: {
        sessionUpdate: 'notice',
        severity: 'warning',
        title: '재시도 2/5',
        description: 'rate_limit (429)'
      }
    })
  })

  it('error_status 가 null 이거나 숫자가 아니면 설명 뒤에 괄호를 붙이지 않는다', () => {
    expect(
      claudeRetryNotice({
        type: 'system',
        subtype: 'api_retry',
        attempt: 1,
        max_retries: 3,
        error: 'rate_limit',
        error_status: null
      })
    ).toStrictEqual({
      kind: 'update',
      update: {
        sessionUpdate: 'notice',
        severity: 'warning',
        title: '재시도 1/3',
        description: 'rate_limit'
      }
    })
  })

  it('하위 프레임·다른 subtype·system 이 아닌 type 은 notice 가 아니다', () => {
    expect(
      claudeRetryNotice({
        type: 'system',
        subtype: 'api_retry',
        parent_tool_use_id: 'tu-1',
        attempt: 1,
        max_retries: 3,
        error: 'rate_limit'
      })
    ).toBeUndefined()
    expect(
      claudeRetryNotice({ type: 'system', subtype: 'status', status: 'requesting' })
    ).toBeUndefined()
    expect(
      claudeRetryNotice({ type: 'assistant', subtype: 'api_retry', attempt: 1, max_retries: 3 })
    ).toBeUndefined()
    expect(claudeRetryNotice(null)).toBeUndefined()
  })

  it('map 은 재시도 notice 를 삽입 신호 앞에 둔다', () => {
    const s = new ClaudeAcpSignals()
    s.deliver('p1', [{ type: 'text', text: 'hi' }])
    const out = s.map({
      type: 'system',
      subtype: 'api_retry',
      attempt: 2,
      max_retries: 5,
      error: 'rate_limit',
      error_status: 429,
      user_message_uuids: ['p1']
    })
    expect(out.map((x) => x.kind)).toStrictEqual(['update', 'inserted'])
    expect(out[0]).toMatchObject({
      kind: 'update',
      update: { sessionUpdate: 'notice', title: '재시도 2/5' }
    })
  })
})

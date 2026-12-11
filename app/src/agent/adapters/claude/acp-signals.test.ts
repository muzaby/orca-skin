import { describe, expect, it } from 'vitest'
import { ACP_INTERNAL_ERROR } from '../common/acp-port'
import { ClaudeAcpSignals, claudeEnded, claudeInsertedIds, claudeRunning } from './acp-signals'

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
      error: { code: ACP_INTERNAL_ERROR, message: '깨짐' }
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
    expect(signals.map((x) => x.kind)).toEqual(['inserted', 'inserted', 'ended'])
    expect(signals[0]).toEqual({
      kind: 'inserted',
      messageId: 'p1',
      content: [{ type: 'text', text: 'hi' }]
    })
    expect(signals[1]).toMatchObject({ kind: 'inserted', messageId: 'h1' })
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

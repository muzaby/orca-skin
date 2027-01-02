// 0360 VP-07 · MD-01 · C4 · C5 · M2 · M3 — 화면 수신 규칙 순수부(sessionEventState · session-segment) 단위 시험.
// 0367 VP-07 · MD-01 — 이 창이 보낸 입력의 단계 규칙.

import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '../../../../../shared/session-events'
import { SEGMENT_META, segmentOf, segmentOutcome } from '../../../../../shared/session-segment'
import {
  acceptedIds,
  awaitsRunning,
  foregroundChange,
  segmentEdge,
  sendOutstanding,
  stageAfterActivity,
  type SendStage
} from './sessionEventState'

const stateEvent = (
  sessionId: string,
  state: 'running' | 'requires_action' | 'idle',
  extra: Record<string, unknown> = {}
): SessionEvent<'session.state'> => ({
  type: 'session.state',
  sessionId,
  acp: { sessionUpdate: 'state_update', state, ...extra } as never
})

describe('session-segment (C5 · M2)', () => {
  it('segmentOutcome: cancelled → aborted, error → failed, 그 밖 → ended', () => {
    expect(segmentOutcome('cancelled')).toBe('aborted')
    expect(segmentOutcome('error')).toBe('failed')
    expect(segmentOutcome('end_turn')).toBe('ended')
    expect(segmentOutcome('max_tokens')).toBe('ended')
    expect(segmentOutcome('max_turn_requests')).toBe('ended')
    expect(segmentOutcome('refusal')).toBe('ended')
  })

  it('segmentOf: 유효한 비빈 문자열만 반환하고 없거나 빈 값·비문자열은 undefined', () => {
    expect(segmentOf({ [SEGMENT_META]: 'seg-1' })).toBe('seg-1')
    expect(segmentOf({ [SEGMENT_META]: '' })).toBeUndefined()
    expect(segmentOf({ [SEGMENT_META]: 123 })).toBeUndefined()
    expect(segmentOf({})).toBeUndefined()
    expect(segmentOf(null)).toBeUndefined()
    expect(segmentOf(undefined)).toBeUndefined()
  })
})

describe('sessionEventState (C4 · M3)', () => {
  it('foregroundChange: 채널 세션 running·requires_action 은 begin, 끝 사유 있는 idle 은 end', () => {
    expect(foregroundChange(stateEvent('s1', 'running'), 's1')).toBe('begin')
    expect(foregroundChange(stateEvent('s1', 'requires_action'), 's1')).toBe('begin')
    expect(foregroundChange(stateEvent('s1', 'idle', { stopReason: 'end_turn' }), 's1')).toBe('end')
    expect(foregroundChange(stateEvent('s1', 'idle', { stopReason: 'cancelled' }), 's1')).toBe(
      'end'
    )
    expect(foregroundChange(stateEvent('s1', 'idle', { stopReason: 'error' }), 's1')).toBe('end')
  })

  it('foregroundChange: 끝 사유 없는 idle · 비idle 끝 사유 · 하위 세션 · 채널 미확정 · usage_update · 다른 이벤트는 null', () => {
    expect(foregroundChange(stateEvent('s1', 'idle'), 's1')).toBeNull()
    expect(
      foregroundChange(
        {
          type: 'session.state',
          sessionId: 's1',
          acp: { sessionUpdate: 'state_update', state: 'unknown', stopReason: 'end_turn' } as never
        },
        's1'
      )
    ).toBeNull()
    expect(foregroundChange(stateEvent('subagent:t1', 'running'), 's1')).toBeNull()
    expect(
      foregroundChange(stateEvent('subagent:t1', 'idle', { stopReason: 'end_turn' }), 's1')
    ).toBeNull()
    expect(foregroundChange(stateEvent('s1', 'running'), null)).toBeNull()
    expect(
      foregroundChange(
        {
          type: 'session.state',
          sessionId: 's1',
          acp: { sessionUpdate: 'usage_update', used: 1, size: 10 }
        },
        's1'
      )
    ).toBeNull()
    expect(
      foregroundChange(
        {
          type: 'session.message',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'agent_message',
            messageId: 'm1',
            content: [{ type: 'text', text: 'hi' }]
          }
        },
        's1'
      )
    ).toBeNull()
  })

  it('segmentEdge: 채널 세션 running(_meta) 은 begin, 끝 사유 있는 idle(_meta) 은 end(outcome)', () => {
    expect(
      segmentEdge(stateEvent('s1', 'running', { _meta: { [SEGMENT_META]: 'g1' } }), 's1')
    ).toEqual({ phase: 'begin', id: 'g1' })
    expect(
      segmentEdge(
        stateEvent('s1', 'idle', { stopReason: 'end_turn', _meta: { [SEGMENT_META]: 'g1' } }),
        's1'
      )
    ).toEqual({ phase: 'end', id: 'g1', outcome: 'ended' })
    expect(
      segmentEdge(
        stateEvent('s1', 'idle', { stopReason: 'cancelled', _meta: { [SEGMENT_META]: 'g2' } }),
        's1'
      )
    ).toEqual({ phase: 'end', id: 'g2', outcome: 'aborted' })
    expect(
      segmentEdge(
        stateEvent('s1', 'idle', { stopReason: 'error', _meta: { [SEGMENT_META]: 'g3' } }),
        's1'
      )
    ).toEqual({ phase: 'end', id: 'g3', outcome: 'failed' })
  })

  it('segmentEdge: 구간 id 없음 · requires_action(끝 사유 포함) · 끝 사유 없는 idle · 하위 세션 · 채널 미확정은 null', () => {
    expect(segmentEdge(stateEvent('s1', 'running'), 's1')).toBeNull()
    expect(
      segmentEdge(stateEvent('s1', 'requires_action', { _meta: { [SEGMENT_META]: 'g1' } }), 's1')
    ).toBeNull()
    expect(
      segmentEdge(
        stateEvent('s1', 'requires_action', {
          stopReason: 'end_turn',
          _meta: { [SEGMENT_META]: 'g1' }
        }),
        's1'
      )
    ).toBeNull()
    expect(
      segmentEdge(stateEvent('s1', 'idle', { _meta: { [SEGMENT_META]: 'g1' } }), 's1')
    ).toBeNull()
    expect(
      segmentEdge(stateEvent('subagent:t1', 'running', { _meta: { [SEGMENT_META]: 'g1' } }), 's1')
    ).toBeNull()
    expect(
      segmentEdge(stateEvent('s1', 'running', { _meta: { [SEGMENT_META]: 'g1' } }), null)
    ).toBeNull()
  })

  it('acceptedIds: prompt.accepted 는 oo.ids 를 돌려주고 나머지는 빈 목록', () => {
    expect(
      acceptedIds({
        type: 'prompt.accepted',
        sessionId: 's1',
        oo: { ids: ['c1', 'c2'], messageKey: 'u:1', rowId: 1, createdAt: 1, text: 'hi' }
      })
    ).toEqual(['c1', 'c2'])
    expect(acceptedIds({ type: 'prompt.cancelled', sessionId: 's1', oo: { ids: ['c1'] } })).toEqual(
      []
    )
    expect(acceptedIds(stateEvent('s1', 'running'))).toEqual([])
  })
})

describe('보낸 입력의 단계 (0367 MD-01)', () => {
  it.each<[SendStage, boolean]>([
    ['sent', true],
    ['taken', true],
    ['stopped', false],
    [null, false]
  ])('awaitsRunning(%s) → %s', (stage, expected) => {
    expect(awaitsRunning(stage)).toBe(expected)
  })

  it.each<[boolean, SendStage, boolean]>([
    [true, null, true],
    [true, 'stopped', true],
    [false, 'sent', true],
    [false, 'taken', true],
    [false, 'stopped', false],
    [false, null, false]
  ])('sendOutstanding(진행 %s · 단계 %s) → %s', (inflight, sendStage, expected) => {
    expect(sendOutstanding({ inflight, sendStage })).toBe(expected)
  })

  const PREPARING = { foreground: 'preparing', transport: 'idle' } as const
  const STREAMING = { foreground: 'streaming', transport: 'idle' } as const
  const EMPTY = { foreground: 'idle', transport: 'idle' } as const
  const LISTENING = { foreground: 'idle', transport: 'listening' } as const
  const READY = { foreground: 'idle', transport: 'ready' } as const

  it.each([
    // 에이전트가 받기 전 — 준비 시작만 단계를 옮긴다.
    ['sent', PREPARING, 'taken'],
    ['sent', STREAMING, 'sent'],
    ['sent', EMPTY, 'sent'],
    ['sent', LISTENING, 'sent'],
    // 받은 뒤 · 멈춘 뒤 — 일을 모두 놓았을 때만 풀린다.
    ['taken', EMPTY, 'released'],
    ['taken', PREPARING, 'taken'],
    ['taken', STREAMING, 'taken'],
    ['taken', LISTENING, 'taken'],
    ['taken', READY, 'taken'],
    ['stopped', EMPTY, 'released'],
    ['stopped', STREAMING, 'stopped'],
    ['stopped', LISTENING, 'stopped'],
    // 그 응답의 running 을 보았거나 보낸 것이 없다 — 점유는 아무것도 정하지 않는다.
    [null, EMPTY, null],
    [null, PREPARING, null]
  ] as const)('stageAfterActivity(%s, %o) → %s', (stage, activity, expected) => {
    expect(stageAfterActivity(stage, activity)).toBe(expected)
  })
})

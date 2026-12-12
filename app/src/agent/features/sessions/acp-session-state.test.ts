// 0350 UT-01 · MD-01 — 처리기 상태 추적기(표 U1, 구현자 작성). 칸 번호는 plan §10 표 U1 과 같다.

import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { createAcpSessionState } from './acp-session-state'

const stateUpdate = (
  state: 'idle' | 'running' | 'requires_action' | 'unknown'
): AcpUpdateSessionNotification => ({
  sessionId: 's1',
  update:
    state === 'idle'
      ? { sessionUpdate: 'state_update', state: 'idle' }
      : { sessionUpdate: 'state_update', state }
})

const userMessage = (messageId: string): AcpUpdateSessionNotification => ({
  sessionId: 's1',
  update: { sessionUpdate: 'user_message', messageId }
})

describe('0350 UT-01 처리기 상태 추적기(표 U1)', () => {
  it('칸 1 — 새 추적기는 idle 이고 끝난 구간이 0 이다', () => {
    const state = createAcpSessionState({ update: vi.fn() })
    expect(state.foreground).toBe('idle')
    expect(state.endedSegments).toBe(0)
  })

  it('칸 2 — running → requires_action → idle 은 상태를 따르고 끝난 구간 1 을 센다', () => {
    const state = createAcpSessionState({ update: vi.fn() })
    state.update(stateUpdate('running'))
    expect(state.foreground).toBe('running')
    state.update(stateUpdate('requires_action'))
    expect(state.foreground).toBe('requires_action')
    expect(state.endedSegments).toBe(0)
    state.update(stateUpdate('idle'))
    expect(state.foreground).toBe('idle')
    expect(state.endedSegments).toBe(1)
  })

  it('칸 3 — idle → idle 은 끝난 구간을 그대로 둔다', () => {
    const state = createAcpSessionState({ update: vi.fn() })
    state.update(stateUpdate('idle'))
    state.update(stateUpdate('idle'))
    expect(state.endedSegments).toBe(0)
    state.update(stateUpdate('running'))
    state.update(stateUpdate('idle'))
    expect(state.endedSegments).toBe(1)
    state.update(stateUpdate('idle'))
    expect(state.foreground).toBe('idle')
    expect(state.endedSegments).toBe(1)
  })

  it('칸 4 — unknown → idle 은 unknown 이었다가 끝난 구간 +1 이다', () => {
    const state = createAcpSessionState({ update: vi.fn() })
    state.update(stateUpdate('unknown'))
    expect(state.foreground).toBe('unknown')
    expect(state.endedSegments).toBe(0)
    state.update(stateUpdate('idle'))
    expect(state.foreground).toBe('idle')
    expect(state.endedSegments).toBe(1)
  })

  it('칸 5 — running 뒤 user_message 는 상태를 바꾸지 않는다', () => {
    const state = createAcpSessionState({ update: vi.fn() })
    state.update(stateUpdate('running'))
    state.update(userMessage('m1'))
    expect(state.foreground).toBe('running')
    expect(state.endedSegments).toBe(0)
  })

  it('칸 6 — 갱신 3개를 안쪽 client 가 같은 순서로 받는다', () => {
    const inner = { update: vi.fn() }
    const state = createAcpSessionState(inner)
    const sent = [stateUpdate('running'), userMessage('m1'), stateUpdate('idle')]
    for (const notification of sent) state.update(notification)
    expect(inner.update.mock.calls.map(([notification]) => notification)).toEqual(sent)
  })

  it('칸 7 — 안쪽 client 가 던져도 던지지 않고 상태는 바뀐다', () => {
    const state = createAcpSessionState({
      update: () => {
        throw new Error('그림자 기록 실패')
      }
    })
    expect(() => state.update(stateUpdate('running'))).not.toThrow()
    expect(state.foreground).toBe('running')
    expect(() => state.update(stateUpdate('idle'))).not.toThrow()
    expect(state.foreground).toBe('idle')
    expect(state.endedSegments).toBe(1)
  })

  it('칸 8 — running → idle → running → reset() 은 idle 이고 끝난 구간은 1 이다', () => {
    const state = createAcpSessionState({ update: vi.fn() })
    state.update(stateUpdate('running'))
    state.update(stateUpdate('idle'))
    state.update(stateUpdate('running'))
    state.reset()
    expect(state.foreground).toBe('idle')
    expect(state.endedSegments).toBe(1)
  })
})

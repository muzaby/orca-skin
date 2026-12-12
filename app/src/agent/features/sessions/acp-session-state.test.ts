import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { AcpClientPort } from '../../adapters/common/acp-port'
import { createAcpSessionState } from './acp-session-state'

// 0350 표 U1 — 처리기 상태 추적기(MD-01 · VP-05). 상태는 state_update 를 따르고, idle 이 아닌 상태에서
// idle 로 바뀔 때만 끝난 구간을 센다. 모든 갱신은 안쪽 client 로 넘기며 던지지 않는다.
const state = (
  foreground: 'idle' | 'running' | 'requires_action' | 'unknown'
): AcpUpdateSessionNotification =>
  ({
    sessionId: 's1',
    update: { sessionUpdate: 'state_update', state: foreground }
  }) as AcpUpdateSessionNotification

const userMessage = (): AcpUpdateSessionNotification =>
  ({
    sessionId: 's1',
    update: { sessionUpdate: 'user_message' }
  }) as unknown as AcpUpdateSessionNotification

const silentInner = (): AcpClientPort => ({ update: vi.fn() })

describe('createAcpSessionState — 표 U1 (VP-05)', () => {
  it('칸 1: 새 추적기는 idle 이고 끝난 구간이 0이다', () => {
    const tracker = createAcpSessionState(silentInner())
    expect(tracker.foreground).toBe('idle')
    expect(tracker.endedSegments).toBe(0)
  })

  it('칸 2: running → requires_action → idle 을 따르고 끝난 구간 1을 센다', () => {
    const tracker = createAcpSessionState(silentInner())
    tracker.update(state('running'))
    expect(tracker.foreground).toBe('running')
    tracker.update(state('requires_action'))
    expect(tracker.foreground).toBe('requires_action')
    expect(tracker.endedSegments).toBe(0)
    tracker.update(state('idle'))
    expect(tracker.foreground).toBe('idle')
    expect(tracker.endedSegments).toBe(1)
  })

  it('칸 3: idle → idle 은 끝난 구간 수를 바꾸지 않는다', () => {
    const tracker = createAcpSessionState(silentInner())
    tracker.update(state('idle'))
    tracker.update(state('idle'))
    expect(tracker.foreground).toBe('idle')
    expect(tracker.endedSegments).toBe(0)
  })

  it('칸 4: unknown → idle 은 unknown 을 거쳐 끝난 구간 +1 을 센다', () => {
    const tracker = createAcpSessionState(silentInner())
    tracker.update(state('unknown'))
    expect(tracker.foreground).toBe('unknown')
    expect(tracker.endedSegments).toBe(0)
    tracker.update(state('idle'))
    expect(tracker.endedSegments).toBe(1)
  })

  it('칸 5: running 뒤 user_message 는 상태를 바꾸지 않는다', () => {
    const tracker = createAcpSessionState(silentInner())
    tracker.update(state('running'))
    tracker.update(userMessage())
    expect(tracker.foreground).toBe('running')
    expect(tracker.endedSegments).toBe(0)
  })

  it('칸 6: 갱신 세 개를 안쪽 client 가 같은 순서로 받는다', () => {
    const inner = silentInner()
    const tracker = createAcpSessionState(inner)
    const a = state('running')
    const b = userMessage()
    const c = state('idle')
    tracker.update(a)
    tracker.update(b)
    tracker.update(c)
    expect(vi.mocked(inner.update).mock.calls.map(([notification]) => notification)).toEqual([
      a,
      b,
      c
    ])
  })

  it('칸 7: 안쪽 client 가 던져도 던지지 않고 상태는 바뀐다', () => {
    const inner: AcpClientPort = {
      update: () => {
        throw new Error('그림자 기록 실패')
      }
    }
    const tracker = createAcpSessionState(inner)
    expect(() => tracker.update(state('running'))).not.toThrow()
    expect(tracker.foreground).toBe('running')
    expect(() => tracker.update(state('idle'))).not.toThrow()
    expect(tracker.endedSegments).toBe(1)
  })

  it('칸 8: running → idle → running → reset() 은 idle 로 되돌리고 끝난 구간 1을 남긴다', () => {
    const tracker = createAcpSessionState(silentInner())
    tracker.update(state('running'))
    tracker.update(state('idle'))
    tracker.update(state('running'))
    tracker.reset()
    expect(tracker.foreground).toBe('idle')
    expect(tracker.endedSegments).toBe(1)
  })
})

import { describe, expect, it, vi } from 'vitest'
import {
  OO_SCHEDULES_UPDATE,
  type OoAcpExtensionNotification
} from '../../adapters/common/acp-extensions'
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

describe('createAcpSessionState — 하위 세션 제외·확장 전달 (표 C2 · VP-04)', () => {
  it('subagent_update 로 소개된 하위 세션의 state_update 는 앞일 상태·끝난 구간을 바꾸지 않고 안쪽으로는 넘긴다', () => {
    const inner = silentInner()
    const tracker = createAcpSessionState(inner)

    tracker.update(state('running'))
    tracker.update({
      sessionId: 's1',
      update: { sessionUpdate: 'subagent_update', sessionId: 'subagent:t1', title: '탐색' }
    })
    tracker.update({
      sessionId: 'subagent:t1',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
    expect(tracker.foreground).toBe('running')
    expect(tracker.endedSegments).toBe(0)

    // 채널 세션의 idle 이 와야 비로소 idle + 끝난 구간 1
    tracker.update(state('idle'))
    expect(tracker.foreground).toBe('idle')
    expect(tracker.endedSegments).toBe(1)

    // 채널 idle 상태에서도 하위 세션 running/idle 이 흔들지 못한다
    tracker.update({
      sessionId: 'subagent:t1',
      update: { sessionUpdate: 'state_update', state: 'running' }
    })
    expect(tracker.foreground).toBe('idle')
    expect(vi.mocked(inner.update)).toHaveBeenCalledTimes(5)
  })

  it('extension 은 안쪽 client.extension 으로 넘기고, 없거나 던져도 상태를 바꾸지 않고 삼킨다', () => {
    const ext = vi.fn()
    const tracker = createAcpSessionState({ update: vi.fn(), extension: ext })
    const note: OoAcpExtensionNotification = {
      sessionId: 's1',
      update: { sessionUpdate: OO_SCHEDULES_UPDATE, schedules: [] }
    }
    tracker.update(state('running'))
    tracker.extension?.(note)
    expect(ext).toHaveBeenCalledWith(note)
    expect(tracker.foreground).toBe('running')

    const noExt = createAcpSessionState({ update: vi.fn() })
    expect(() => noExt.extension?.(note)).not.toThrow()

    const failing = createAcpSessionState({
      update: vi.fn(),
      extension: () => {
        throw new Error('extension boom')
      }
    })
    expect(() => failing.extension?.(note)).not.toThrow()
  })
})

describe('createAcpSessionState — 설정 옵션 추적 (표 C4 · VP-07)', () => {
  const configNote = (
    sessionId: string,
    entries: Array<[string, string]>
  ): AcpUpdateSessionNotification => ({
    sessionId,
    update: {
      sessionUpdate: 'config_option_update',
      configOptions: entries.map(([configId, currentValue]) => ({
        configId,
        name: configId,
        type: 'select',
        currentValue,
        options: [{ value: currentValue, name: currentValue }]
      }))
    }
  })

  it('채널 세션의 config_option_update 는 지금 값과 configSession 을 갱신한다', () => {
    const tracker = createAcpSessionState(silentInner())
    expect(tracker.config.size).toBe(0)
    expect(tracker.configSession).toBeUndefined()

    tracker.update(
      configNote('main-sess', [
        ['model', 'sonnet'],
        ['effort', 'high']
      ])
    )
    expect(tracker.config.get('model')).toBe('sonnet')
    expect(tracker.config.get('effort')).toBe('high')
    expect(tracker.configSession).toBe('main-sess')
  })

  it('하위 세션의 config_option_update 는 무시한다', () => {
    const tracker = createAcpSessionState(silentInner())
    tracker.update(configNote('main-sess', [['model', 'sonnet']]))
    tracker.update({
      sessionId: 'main-sess',
      update: { sessionUpdate: 'subagent_update', sessionId: 'sub-1', title: 'sub' }
    })
    tracker.update(configNote('sub-1', [['model', 'haiku']]))
    expect(tracker.config.get('model')).toBe('sonnet')
    expect(tracker.configSession).toBe('main-sess')
  })

  it('reset() 은 config 와 configSession 을 비운다', () => {
    const tracker = createAcpSessionState(silentInner())
    tracker.update(configNote('main-sess', [['model', 'sonnet']]))
    tracker.reset()
    expect(tracker.config.size).toBe(0)
    expect(tracker.configSession).toBeUndefined()
  })
})

describe('createAcpSessionState — 삽입 관찰 (0354 표 C2 · VP-08)', () => {
  const insertionNote = (
    sessionId: string,
    messageId: string,
    origin?: boolean
  ): AcpUpdateSessionNotification => ({
    sessionId,
    update: {
      sessionUpdate: 'user_message',
      messageId,
      ...(origin ? { _meta: { 'com.orcinus-orca/origin': { kind: 'automatic' } } } : {})
    }
  })

  it('채널 세션의 출처 없는 user_message 는 onInserted(sessionId, messageId) 를 부른다', () => {
    const onInserted = vi.fn()
    const tracker = createAcpSessionState(silentInner(), { onInserted })
    tracker.update(insertionNote('s1', 'msg-1'))
    expect(onInserted).toHaveBeenCalledTimes(1)
    expect(onInserted).toHaveBeenCalledWith('s1', 'msg-1')
  })

  it('출처 _meta 가 있는 user_message(하네스 입력)는 관찰하지 않는다', () => {
    const onInserted = vi.fn()
    const tracker = createAcpSessionState(silentInner(), { onInserted })
    tracker.update(insertionNote('s1', 'msg-origin', true))
    expect(onInserted).not.toHaveBeenCalled()
  })

  it('subagent_update 로 소개된 하위 세션의 user_message 는 관찰하지 않는다', () => {
    const onInserted = vi.fn()
    const tracker = createAcpSessionState(silentInner(), { onInserted })
    tracker.update({
      sessionId: 's1',
      update: { sessionUpdate: 'subagent_update', sessionId: 'sub-1', title: '탐색' }
    })
    tracker.update(insertionNote('sub-1', 'msg-sub'))
    expect(onInserted).not.toHaveBeenCalled()
  })

  it('다른 갱신 종류(state_update · config_option_update)는 관찰하지 않는다', () => {
    const onInserted = vi.fn()
    const tracker = createAcpSessionState(silentInner(), { onInserted })
    tracker.update(state('running'))
    tracker.update({
      sessionId: 's1',
      update: { sessionUpdate: 'subagent_update', sessionId: 'sub-1', title: '탐색' }
    })
    tracker.update(state('idle'))
    expect(onInserted).not.toHaveBeenCalled()
  })

  it('관찰자 없이 만든 상태는 user_message 를 받아도 던지지 않는다', () => {
    const tracker = createAcpSessionState(silentInner())
    expect(() => tracker.update(insertionNote('s1', 'msg-no-observer'))).not.toThrow()
  })
})

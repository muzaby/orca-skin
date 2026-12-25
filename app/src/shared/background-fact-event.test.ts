// 0363 MD-02 — 백그라운드 사실 ↔ 세션 이벤트 · 기록 요청 페이로드 변환 규칙(구현자 UT).
import { describe, expect, it } from 'vitest'
import type { BackgroundFact, ProviderMessageRecord } from './background-task'
import {
  backgroundFactEvent,
  backgroundFactOf,
  providerRecordPayload,
  providerRecordValue
} from './background-fact-event'

const source = { generation: 'g1', sequence: 1, receivedAt: 1, replay: false }
const of = (type: BackgroundFact['type']): BackgroundFact =>
  ({ type, sessionId: 's1', source }) as unknown as BackgroundFact
const record: ProviderMessageRecord = { type: 'provider.message', sessionId: 's1', source, raw: {} }

describe('backgroundFactEvent', () => {
  it.each([
    ['background.task', 'session.task'],
    ['background.call', 'session.task'],
    ['background.control', 'session.task'],
    ['background.snapshot', 'session.state'],
    ['background.connection', 'session.state']
  ] as const)('%s → %s 의 oo.backgroundFact', (type, event) => {
    const fact = of(type)
    expect(backgroundFactEvent(fact)).toEqual({
      type: event,
      sessionId: 's1',
      oo: { backgroundFact: fact }
    })
    expect(backgroundFactOf(backgroundFactEvent(fact))).toBe(fact)
  })

  it('사실을 싣지 않은 세션 이벤트에서는 꺼낼 것이 없다', () => {
    expect(backgroundFactOf({ type: 'session.task', sessionId: 's1' })).toBeUndefined()
    expect(backgroundFactOf({ type: 'session.state', sessionId: 's1', oo: {} })).toBeUndefined()
  })
})

describe('기록 요청 페이로드', () => {
  it('사실은 사실 세션 이벤트로, 원본 기록은 그대로 싣고 되읽으면 같은 값이다', () => {
    const fact = of('background.call')
    expect(providerRecordPayload(fact)).toEqual(backgroundFactEvent(fact))
    expect(providerRecordPayload(record)).toBe(record)
    expect(providerRecordValue(providerRecordPayload(fact))).toBe(fact)
    expect(providerRecordValue(providerRecordPayload(record))).toBe(record)
  })

  it('사실을 싣지 않은 세션 이벤트 페이로드는 기록 값이 없다', () => {
    expect(providerRecordValue({ type: 'session.state', sessionId: 's1' })).toBeUndefined()
  })
})

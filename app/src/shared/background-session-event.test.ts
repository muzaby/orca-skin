import { describe, expect, it } from 'vitest'
import type { BackgroundFact } from './background-task'
import { backgroundFactOf, backgroundSessionEvent } from './background-session-event'
import type { SessionEvent } from './session-events'

const source = { generation: 'g', sequence: 1, receivedAt: 0, replay: false }
const facts = {
  task: {
    type: 'background.task',
    sessionId: 's',
    source,
    taskId: 't',
    phase: 'started',
    patch: { status: 'running' }
  },
  call: { type: 'background.call', sessionId: 's', source, toolUseId: 'u', phase: 'started' },
  control: {
    type: 'background.control',
    sessionId: 's',
    source,
    taskId: 't',
    state: 'requested'
  },
  snapshot: { type: 'background.snapshot', sessionId: 's', source, tasks: [] },
  connection: { type: 'background.connection', sessionId: 's', source, state: 'connected' }
} as const satisfies Record<string, BackgroundFact>

describe('0362 D-019 백그라운드 사실 ↔ 세션 이벤트', () => {
  it('task · call · control 은 session.task 의 oo.backgroundFact 로 싣는다', () => {
    for (const fact of [facts.task, facts.call, facts.control]) {
      expect(backgroundSessionEvent(fact)).toEqual({
        type: 'session.task',
        sessionId: 's',
        oo: { backgroundFact: fact }
      })
    }
  })

  it('snapshot · connection 은 session.state 의 oo.backgroundFact 로 싣는다', () => {
    for (const fact of [facts.snapshot, facts.connection]) {
      expect(backgroundSessionEvent(fact)).toEqual({
        type: 'session.state',
        sessionId: 's',
        oo: { backgroundFact: fact }
      })
    }
  })

  it('ACP 값(acp)을 싣지 않는다', () => {
    for (const fact of Object.values(facts)) {
      expect(backgroundSessionEvent(fact)).not.toHaveProperty('acp')
    }
  })

  it('세션 이벤트에서 사실을 되돌리면 원래 사실과 같다(다섯 종류 모두)', () => {
    for (const fact of Object.values(facts)) {
      expect(backgroundFactOf(backgroundSessionEvent(fact))).toBe(fact)
    }
  })

  it('백그라운드 칸이 없는 세션 이벤트는 사실이 없다', () => {
    const plain: SessionEvent = { type: 'session.info', sessionId: 's' }
    const bare: SessionEvent = { type: 'session.task', sessionId: 's' }
    expect(backgroundFactOf(plain)).toBeUndefined()
    expect(backgroundFactOf(bare)).toBeUndefined()
  })
})

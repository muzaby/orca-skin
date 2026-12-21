// 백그라운드 사실 ↔ 세션 이벤트 변환(0362 D-019). 사실 타입은 `background-task.ts`, 세션 이벤트 모양은
// `session-events.ts` 가 갖고, 두 선언을 잇는 자리는 여기 한 곳이다. 사실의 모양(기록 행)은 바꾸지 않는다.
import type { BackgroundFact } from './background-task'
import type { SessionEvent } from './session-events'

/** task · call · control 은 `session.task`, snapshot · connection 은 `session.state` 의 `oo.backgroundFact` 다. */
export type BackgroundSessionEvent = SessionEvent<'session.task'> | SessionEvent<'session.state'>

export function backgroundSessionEvent(fact: BackgroundFact): BackgroundSessionEvent {
  switch (fact.type) {
    case 'background.task':
    case 'background.call':
    case 'background.control':
      return { type: 'session.task', sessionId: fact.sessionId, oo: { backgroundFact: fact } }
    case 'background.snapshot':
    case 'background.connection':
      return { type: 'session.state', sessionId: fact.sessionId, oo: { backgroundFact: fact } }
  }
}

/** 세션 이벤트가 싣는 백그라운드 사실. 백그라운드 칸이 없는 세션 이벤트는 undefined 다. */
export function backgroundFactOf(event: SessionEvent): BackgroundFact | undefined {
  if (event.type !== 'session.task' && event.type !== 'session.state') return undefined
  return event.oo?.backgroundFact
}

// 백그라운드 사실과 세션 이벤트 사이의 변환 — 창 · 기록 페이로드는 세션 이벤트다(0363 · ADR-015).
//
// 작업 · 도구 호출 · 제어 사실은 `session.task`, 실시간 목록 · 연결 사실은 `session.state` 의 Orcinus orca 칸
// `backgroundFact` 에 기록 행 모양 그대로 싣는다. ACP 값은 싣지 않는다. 이벤트 세션은 사실의 세션이다.
import type { BackgroundFact, ProviderMessageRecord } from './background-task'
import type { SessionEvent } from './session-events'

/** 백그라운드 사실 하나를 실은 세션 이벤트. */
export type BackgroundFactEvent = SessionEvent<'session.task'> | SessionEvent<'session.state'>

export function backgroundFactEvent(fact: BackgroundFact): BackgroundFactEvent {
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

/** 세션 이벤트가 실은 백그라운드 사실 — 없으면 undefined. */
export function backgroundFactOf(event: BackgroundFactEvent): BackgroundFact | undefined {
  return event.oo?.backgroundFact
}

/** 기록 요청(`provider.event`)의 페이로드 — 사실은 그 사실을 실은 세션 이벤트, 원본은 원본 기록 그대로다. */
export type ProviderRecordPayload = BackgroundFactEvent | ProviderMessageRecord

export function providerRecordPayload(
  value: BackgroundFact | ProviderMessageRecord
): ProviderRecordPayload {
  return value.type === 'provider.message' ? value : backgroundFactEvent(value)
}

/** 기록 요청 페이로드가 실은 기록 행 값 — 사실을 싣지 않은 세션 이벤트면 undefined. */
export function providerRecordValue(
  payload: ProviderRecordPayload
): BackgroundFact | ProviderMessageRecord | undefined {
  return payload.type === 'provider.message' ? payload : backgroundFactOf(payload)
}

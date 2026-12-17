// 세션 발행기 계약 (0346 · ADR-016) — 에이전트 호스트가 세션 이벤트를 저장·제목·창으로 내는 단일 출구.
//
// 경로마다 지나는 단계가 정해져 있고 단계 순서는 발행기 하나가 갖는다(저장 송신 → 제목 → 세션 순서 중계).
// 창으로 가는 이벤트·채널은 그대로다 — 창 계약은 새 어휘로 옮기는 handoff 가 바꾼다(ADR-015).

import type { HarnessEvent } from '../adapters/common/harness-event'
import type { BackgroundSessionEvent } from '../../shared/background-session-event'

import type { TurnContext } from '../../node/contracts/turn'

export type PublishInput<W = unknown> =
  // 턴 스트림 이벤트(어댑터 · 정착 합성) — 저장 송신 → 제목 → 세션 순서 중계.
  | { route: 'turn'; turn: TurnContext<W>; event: HarnessEvent }
  // 저장하지 않는 그 턴의 창 이벤트(합성 종료·재시도·중단 · 사용자 행 커밋 · 승인 · 사용자 중단) — 세션 순서 중계.
  | { route: 'relay'; turn: TurnContext<W>; event: HarnessEvent }
  // 순서 줄을 거치지 않고 바로 보내는 창 이벤트 — 세션 범위 갱신은 turn null, 저장 실패 종료는 그 턴.
  | { route: 'direct'; owner: W; turn: TurnContext<W> | null; event: HarnessEvent }
  // 저장이 확인된 백그라운드 작업 이벤트 — 모든 창에 방송한다.
  | { route: 'background'; event: BackgroundSessionEvent }

export interface SessionPublisher<W = unknown> {
  // `turn` 경로의 저장 송신 예외는 호출자에게 그대로 간다(턴 실패). 다른 단계의 예외는 발행기가 보고한다.
  publish(input: PublishInput<W>): void
}

// 정착·종료 경로가 쓰는 턴 스트림 방출 콜백 — `turn` 경로로 발행한다.
export type TurnEmit<W = unknown> = (turn: TurnContext<W>, ev: HarnessEvent) => void

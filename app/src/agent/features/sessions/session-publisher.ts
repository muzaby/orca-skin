// 세션 발행기 (0346 · ADR-016) — 계약은 `contracts/session-publisher.ts`.
//
// 경로 → 단계:
// - turn: 저장 송신(critical — 던지면 그대로 전파) → 제목(격리) → 세션 순서 중계(격리)
// - relay: 세션 순서 중계(격리)
// - direct: 창 하나로 바로 보냄(격리)
// - background: 모든 창 방송(격리)
// 격리된 단계의 예외는 보고하고 다음 단계와 다음 발행을 계속한다.

import type { HarnessEvent } from '../../adapters/common/harness-event'
import type { BackgroundSessionEvent } from '../../../shared/background-session-event'

import type { TurnContext } from '../../../node/contracts/turn'
import type { PublishInput, SessionPublisher } from '../../contracts/session-publisher'

export type PublisherStage = 'title' | 'relay' | 'direct' | 'background'

export interface SessionPublisherDeps<W> {
  // 저장 송신 — 저장 스트림으로 보낸다. 던지면 그 턴의 실패다.
  persist(turn: TurnContext<W>, event: HarnessEvent): void
  // 제목 생성 트리거.
  title(turn: TurnContext<W>, event: HarnessEvent): void
  // 세션 순서 중계 — 같은 세션에서 확인을 기다리는 이벤트가 있으면 그 뒤로 줄을 선다.
  relay(turn: TurnContext<W>, event: HarnessEvent): void
  // 창 하나로 바로 보낸다.
  sendChat(owner: W, event: HarnessEvent): void
  // 모든 창에 방송한다.
  broadcastBackground(event: BackgroundSessionEvent): void
  // 격리된 단계가 던진 예외.
  reportStageError(stage: PublisherStage, error: unknown, input: PublishInput<W>): void
}

export function createSessionPublisher<W>(deps: SessionPublisherDeps<W>): SessionPublisher<W> {
  const isolated = (stage: PublisherStage, input: PublishInput<W>, run: () => void): void => {
    try {
      run()
    } catch (error) {
      deps.reportStageError(stage, error, input)
    }
  }
  return {
    publish(input) {
      switch (input.route) {
        case 'turn':
          deps.persist(input.turn, input.event)
          isolated('title', input, () => deps.title(input.turn, input.event))
          isolated('relay', input, () => deps.relay(input.turn, input.event))
          return
        case 'relay':
          isolated('relay', input, () => deps.relay(input.turn, input.event))
          return
        case 'direct':
          isolated('direct', input, () => deps.sendChat(input.owner, input.event))
          return
        case 'background':
          isolated('background', input, () => deps.broadcastBackground(input.event))
      }
    }
  }
}

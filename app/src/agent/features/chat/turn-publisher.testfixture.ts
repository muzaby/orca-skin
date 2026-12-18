// 0346 시험 흉내 — 옛 버스 구독자와 턴 sink 를 발행기 입력(표 A)의 경로로 옮긴 자리.
// 실제 발행기는 `features/sessions` 에 있고 `features/chat` 은 그 슬라이스를 import 하지 못하므로
// (수직 슬라이스 경계) 같은 경로 표를 여기서 흉내 낸다. 시험 단언은 옛 sink 스파이에서 그대로 읽는다.

import type { SessionEvent } from '../../../shared/session-events'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionPublisher } from '../../contracts/session-publisher'

interface SinkSpies<W> {
  forward(owner: W, ev: SessionEvent): void
  relay(turn: TurnContext<W>, ev: SessionEvent): void
}

// `turn` 경로: turnStages(저장 송신·제목 자리, 순서대로) → 중계 자리(forward).
// `relay` 경로: prompt.accepted(조정자 커밋 사실) 는 relay 스파이, 나머지는 forward 스파이(옛 코디네이터 호출과 같다).
// `forwardTurn: false` 면 턴 경로는 저장·제목 자리만 지난다(옛 버스 구독자가 중계까지 맡은 시험).
export function publisherOver<W>(
  sink: SinkSpies<W>,
  turnStages: Array<(turn: TurnContext<W>, ev: SessionEvent) => void> = [],
  options: { forwardTurn?: boolean } = {}
): SessionPublisher<W> {
  return {
    publish(input) {
      switch (input.route) {
        case 'turn':
          for (const stage of turnStages) stage(input.turn, input.event)
          if (options.forwardTurn !== false) sink.forward(input.turn.owner, input.event)
          return
        case 'relay':
          if (input.event.type === 'prompt.accepted') sink.relay(input.turn, input.event)
          else sink.forward(input.turn.owner, input.event)
          return
        case 'direct':
          sink.forward(input.owner, input.event)
          return
        case 'background':
          return
      }
    }
  }
}

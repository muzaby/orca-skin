// 0346 시험 흉내 — 발행기의 창 출구를 `sendChatEvent` 스파이로 잇는다(옛 버스는 턴 경로를 시험에서 비워 두었다).
// 턴 경로는 `onTurn` 에만 간다. 중계·직접 전송은 창 전송으로 간다. 백그라운드는 이 시험 범위 밖이다.

import type { HarnessEvent } from '../../adapters/common/harness-event'
import type { ClientRef } from '../../../node/contracts/client'

import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionPublisher } from '../../contracts/session-publisher'

export function sendingPublisher(
  send: (owner: ClientRef, ev: HarnessEvent) => void,
  onTurn?: (turn: TurnContext<ClientRef>, ev: HarnessEvent) => void
): SessionPublisher<ClientRef> {
  return {
    publish(input) {
      switch (input.route) {
        case 'turn':
          onTurn?.(input.turn, input.event)
          return
        case 'relay':
          send(input.turn.owner, input.event)
          return
        case 'direct':
          send(input.owner, input.event)
          return
        case 'background':
          return
      }
    }
  }
}

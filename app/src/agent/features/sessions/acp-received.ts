// 처리기가 받은 ACP 갱신의 짝 장치(0359 T-03 · ADR-027 — 4단계에서 지운다).
//
// 처리기 client 가 받은 `session/update` 를 받은 차례로 모으고, 조정자가 저장 스트림으로 내는 이벤트마다 그 이벤트의 갱신을
// 꺼내 준다. 짝은 내용 갱신의 원천 어댑터 출력(`acpSourceOf`)이고, 어댑터 출력에는 처리기가 받아 라우팅한 차례 번호가 붙는다.
//
// 꺼내는 규칙(`take`) — 받은 차례로 앞에서부터:
// - 짝 없는 갱신(수명 기계의 상태 전이 · 삽입 · 설정 · 백그라운드 목록)은 가져간다.
// - 짝이 이 이벤트(같은 차례 번호)면 가져간다 — 조정자가 복사해 낸 이벤트도 같은 번호다.
// - 짝이 앞 이벤트면 버린다 — 조정자가 흡수했거나 처리기가 버린 이벤트의 갱신이다.
// - 짝이 뒤 이벤트(아직 라우팅되지 않았거나 더 큰 번호)면 멈춘다 — 그 이벤트가 가져간다.
// 차례 번호가 없는 이벤트(조정자가 만든 이벤트)는 마지막으로 조정자에게 낸 이벤트의 번호로 꺼낸다.

import type { NormalizedEvent } from '../../../shared/ipc'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'

export interface AcpTaken {
  notification: AcpUpdateSessionNotification
  /** 내용 갱신의 원천 어댑터 출력. 수명 기계가 낸 갱신은 없다. */
  source?: NormalizedEvent
}

export interface AcpReceived {
  /** 처리기 client 가 받은 갱신(현재 채널만). */
  received(notification: AcpUpdateSessionNotification, source?: NormalizedEvent): void
  /** 처리기가 하네스 신호 묶음의 어댑터 출력을 받은 차례대로 라우팅했다. */
  routed(events: readonly NormalizedEvent[]): void
  /** 조정자에게 이 이벤트를 냈다. */
  delivered(event: NormalizedEvent): void
  /** 이 이벤트와 함께 저장할 갱신을 받은 차례로 꺼낸다. */
  take(event: NormalizedEvent): AcpTaken[]
  /** 채널을 내린다 — 라우팅되지 않을 원천의 갱신을 버린다. */
  retire(): void
}

export function createAcpReceived(): AcpReceived {
  const queue: AcpTaken[] = []
  const order = new WeakMap<NormalizedEvent, number>()
  let next = 0
  let last = -1
  return {
    received(notification, source) {
      queue.push(source ? { notification, source } : { notification })
    },
    routed(events) {
      for (const event of events) if (!order.has(event)) order.set(event, next++)
    },
    delivered(event) {
      const at = order.get(event)
      if (at !== undefined && at > last) last = at
    },
    take(event) {
      const at = order.get(event) ?? last
      const out: AcpTaken[] = []
      while (queue.length > 0) {
        const head = queue[0]!
        if (head.source === undefined) {
          out.push(queue.shift()!)
          continue
        }
        const of = order.get(head.source)
        if (of === undefined || of > at) break
        queue.shift()
        if (of === at) out.push(head)
      }
      return out
    },
    retire() {
      for (let index = queue.length - 1; index >= 0; index -= 1) {
        const source = queue[index]!.source
        if (source && !order.has(source)) queue.splice(index, 1)
      }
    }
  }
}

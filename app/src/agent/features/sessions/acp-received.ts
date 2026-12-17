// 처리기가 받은 ACP 갱신의 짝 장치(0362 D-006 · 0359 T-03 · ADR-027 — 4단계에서 지운다).
//
// SDK 연결은 메시지를 복제하므로(in-process `structuredClone`) 갱신 객체의 참조 동일성으로 원천을 찾을 수 없다. 대신
// 어댑터는 배치마다 보낸 갱신의 개수와 원천 자리(배치 `events` 의 번호)를 배치에 싣고, 처리기는 배달 경계 뒤에 그 개수만큼
// 받은 차례대로 꺼내 `attach` 한다 — 원천이 있으면 그 이벤트에, 없으면(수명 기계 · 백그라운드) 원천 없이.
//
// 꺼내는 규칙(`take`) — 붙은 차례대로 앞에서부터:
// - 원천 없는 갱신(수명 기계의 상태 전이 · 삽입 · 설정 · 백그라운드 목록)은 가져간다.
// - 원천이 이 이벤트면 가져간다.
// - 원천이 앞 이벤트면 버린다 — 조정자가 흡수했거나 처리기가 버린 이벤트의 갱신이다.
// - 원천이 뒤 이벤트(아직 라우팅되지 않았거나 더 큰 순서)면 멈춘다 — 그 이벤트가 가져간다.
// 순서 번호가 없는 이벤트(조정자가 만든 이벤트)는 마지막으로 전달한 이벤트의 번호로 꺼낸다.

import type { NormalizedEvent } from '../../../shared/ipc'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'

export interface AcpTaken {
  notification: AcpUpdateSessionNotification
  /** 내용 갱신의 원천 어댑터 출력. 수명 기계가 낸 갱신은 없다. */
  source?: NormalizedEvent
}

export interface AcpReceived {
  /** 처리기 client 가 받은 갱신 — 아직 어느 배치에도 붙지 않았다. */
  received(notification: AcpUpdateSessionNotification): void
  /**
   * 배치 하나를 라우팅했다. `owners` 개수만큼 받은 차례대로 꺼내, 각각을 `events` 의 원천 자리에 붙인다(-1 이면 원천 없음).
   * 배달 경계(`OO_ACP_FLUSH`) 뒤에 부른다 — 배치의 갱신은 모두 받은 상태다.
   */
  attach(events: readonly NormalizedEvent[], owners: readonly number[]): void
  /** 처리기가 이벤트를 조정자에게 낸 순서를 기록한다. */
  delivered(event: NormalizedEvent): void
  /** 이 이벤트와 함께 저장할 갱신을 붙은 차례로 꺼낸다. */
  take(event: NormalizedEvent): AcpTaken[]
  /** 채널을 내린다 — 붙지 않은 갱신과 붙은 갱신을 모두 버린다. */
  retire(): void
}

export function createAcpReceived(): AcpReceived {
  const pending: AcpUpdateSessionNotification[] = []
  const queue: AcpTaken[] = []
  const order = new WeakMap<NormalizedEvent, number>()
  let next = 0
  let last = -1
  return {
    received(notification) {
      pending.push(notification)
    },
    attach(events, owners) {
      for (const event of events) if (!order.has(event)) order.set(event, next++)
      for (const owner of owners) {
        const notification = pending.shift()
        if (notification === undefined) return
        const source = owner >= 0 && owner < events.length ? events[owner] : undefined
        queue.push(source ? { notification, source } : { notification })
      }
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
      pending.length = 0
      queue.length = 0
    }
  }
}

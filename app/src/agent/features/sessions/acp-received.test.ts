// 0359 VP-06 · MD-01 — 처리기 ACP 짝 꺼내기 규칙(§10-B U1~U7).

import { describe, expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import { createAcpReceived } from './acp-received'

const textUpdate = (text: string, sessionId = 's1'): AcpUpdateSessionNotification => ({
  sessionId,
  update: {
    sessionUpdate: 'agent_message_chunk',
    messageId: 'm1',
    content: { type: 'text', text }
  }
})

const stateUpdate = (
  state: 'running' | 'idle',
  sessionId = 's1'
): AcpUpdateSessionNotification => ({
  sessionId,
  update:
    state === 'running'
      ? { sessionUpdate: 'state_update', state: 'running' }
      : { sessionUpdate: 'state_update', state: 'idle' }
})

const delta = (text: string): NormalizedEvent => ({
  type: 'message.delta',
  sessionId: 's1',
  delta: { text }
})

const telemetry = (): NormalizedEvent => ({
  type: 'telemetry',
  sessionId: 's1',
  usage: { inputTokens: 10, outputTokens: 5 }
})

describe('createAcpReceived (0359 MD-01 U1~U7)', () => {
  it('U1: 짝 없는 갱신은 다음 이벤트가 받은 차례로 모두 가져가고 큐를 비운다', () => {
    const received = createAcpReceived()
    const u1 = stateUpdate('running')
    const u2 = stateUpdate('idle')
    const ev = delta('hi')
    received.received(u1)
    received.received(u2)
    received.routed([ev])
    received.delivered(ev)

    expect(received.take(ev)).toEqual([{ notification: u1 }, { notification: u2 }])
    expect(received.take(ev)).toEqual([])
  })

  it('U2: 짝이 이 이벤트(같은 차례 번호)면 내용 갱신 둘을 차례대로 가져간다', () => {
    const received = createAcpReceived()
    const ev = delta('ab')
    const u1 = textUpdate('a')
    const u2 = textUpdate('b')
    received.received(u1, ev)
    received.received(u2, ev)
    received.routed([ev])
    received.delivered(ev)

    expect(received.take(ev)).toEqual([
      { notification: u1, source: ev },
      { notification: u2, source: ev }
    ])
  })

  it('U3: 짝이 앞 이벤트(흡수·버림)면 버리고 현재 이벤트 짝만 가져간다', () => {
    const received = createAcpReceived()
    const absorbed = delta('absorbed')
    const tel = telemetry()
    const droppedUpdate = textUpdate('dropped')
    const telUpdate = textUpdate('usage')
    received.received(droppedUpdate, absorbed)
    received.received(telUpdate, tel)
    received.routed([absorbed, tel])
    // absorbed 는 조정자가 흡수해 take 하지 않고 tel 만 전달된다.
    received.delivered(tel)

    expect(received.take(tel)).toEqual([{ notification: telUpdate, source: tel }])
    expect(received.take(tel)).toEqual([])
  })

  it('U4: 짝이 뒤 이벤트(큰 번호 · 라우팅 전)면 멈추고 그 뒤 짝 없는 갱신도 남긴다', () => {
    const received = createAcpReceived()
    const tel = telemetry()
    const summary = delta('compacted')
    const unrouted = delta('later')
    const uTel = textUpdate('t')
    const uSummary = textUpdate('sum')
    const uIdle = stateUpdate('idle')
    const uUnrouted = textUpdate('future')

    received.received(uTel, tel)
    received.received(uSummary, summary)
    received.received(uIdle)
    received.received(uUnrouted, unrouted)
    received.routed([tel, summary])

    received.delivered(tel)
    expect(received.take(tel)).toEqual([{ notification: uTel, source: tel }])

    // summary 차례에 uSummary + 꼬리 uIdle 을 가져가고, 라우팅 전 unrouted 에서 멈춘다.
    received.delivered(summary)
    expect(received.take(summary)).toEqual([
      { notification: uSummary, source: summary },
      { notification: uIdle }
    ])

    // unrouted 가 라우팅된 뒤에야 꺼내진다.
    received.routed([unrouted])
    received.delivered(unrouted)
    expect(received.take(unrouted)).toEqual([{ notification: uUnrouted, source: unrouted }])
  })

  it('U5: 차례 번호 없는 이벤트(조정자 복사본·생성 이벤트)는 마지막으로 낸 이벤트의 번호로 꺼낸다', () => {
    const received = createAcpReceived()
    const first = delta('first')
    const second = delta('second')
    const uSecond = textUpdate('second-chunk')
    received.received(uSecond, second)
    received.routed([first, second])
    received.delivered(second)
    // 역순으로 앞 이벤트가 delivered 되어도 last 는 줄어들지 않는다.
    received.delivered(first)

    const copy = { ...second }
    expect(received.take(copy)).toEqual([{ notification: uSecond, source: second }])

    // order.get(event) 가 last 보다 작으면 last 가 아니라 자기 차례 번호로 꺼낸다(52-nullish1).
    const outOfOrder = createAcpReceived()
    const e1 = delta('e1')
    const e2 = delta('e2')
    const u1 = textUpdate('u1')
    const u2 = textUpdate('u2')
    outOfOrder.received(u1, e1)
    outOfOrder.received(u2, e2)
    outOfOrder.routed([e1, e2])
    outOfOrder.delivered(e2)
    expect(outOfOrder.take(e1)).toEqual([{ notification: u1, source: e1 }])
    expect(outOfOrder.take(e2)).toEqual([{ notification: u2, source: e2 }])

    // 아직 delivered 전(last = -1)에 차례 없는 이벤트를 내면 짝 있는 갱신은 건드리지 않는다.
    const fresh = createAcpReceived()
    const ev = delta('x')
    fresh.received(textUpdate('x'), ev)
    fresh.routed([ev])
    const synthetic: NormalizedEvent = {
      type: 'response.boundary',
      sessionId: 's1',
      boundary: { id: 'b1', phase: 'begin' }
    }
    expect(fresh.take(synthetic)).toEqual([])
    fresh.delivered(ev)
    expect(fresh.take(ev)).toHaveLength(1)
  })

  it('U6: retire() 는 라우팅되지 않을 원천의 갱신만 버리고 짝 없는 갱신과 라우팅된 갱신은 남긴다', () => {
    const received = createAcpReceived()
    const routedEv = delta('routed')
    const orphanEv = delta('orphan')
    const uRouted = textUpdate('r')
    const uOrphan = textUpdate('o')
    const uUnpaired = stateUpdate('idle')

    received.received(uRouted, routedEv)
    received.received(uOrphan, orphanEv)
    received.received(uUnpaired)
    received.routed([routedEv])

    received.retire()
    received.delivered(routedEv)

    expect(received.take(routedEv)).toEqual([
      { notification: uRouted, source: routedEv },
      { notification: uUnpaired }
    ])
  })

  it('U7: 이 이벤트의 짝 뒤 짝 없는 꼬리는 다음 짝 전까지 함께 가져간다', () => {
    const received = createAcpReceived()
    const tel = telemetry()
    const next = delta('next-turn')
    const uTel = textUpdate('usage')
    const uIdle = stateUpdate('idle')
    const uNext = textUpdate('next')

    received.received(uTel, tel)
    received.received(uIdle)
    received.received(uNext, next)
    received.routed([tel, next])
    received.delivered(tel)

    expect(received.take(tel)).toEqual([
      { notification: uTel, source: tel },
      { notification: uIdle }
    ])
    received.delivered(next)
    expect(received.take(next)).toEqual([{ notification: uNext, source: next }])
  })
})

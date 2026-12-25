// 0344 ST-01 · SD-01 — 세션 발행기 수명주기(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 발행기는 경로마다 한 전달 함수로 보내고(turn → turn.owner 창 · direct → owner 창 · background → 방송),
// 전달이 끝난 뒤 순번(1부터 1씩)을 붙여 같은 순서로 관찰자에게 알린다. 관찰 중 다시 발행하면 앞 이벤트를
// 모든 관찰자가 본 뒤에 관찰한다. 관찰자 예외는 보고만 하고, 전달 예외는 호출자에게 가되 관찰은 한다.

import { describe, expect, it } from 'vitest'
import type { BackgroundEvent } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { TurnContext } from '../../../node/contracts/turn'
import type { PublishedEvent, SessionPublisher } from '../../contracts/session-publisher'
import { createSessionPublisher } from './session-publisher'

type Owner = { name: string }

const ownerA: Owner = { name: 'A' }
const ownerB: Owner = { name: 'B' }
const turnA = {
  owner: ownerA,
  dbSessionId: 's-1'
} as unknown as TurnContext<Owner>

const updated = (sessionId: string): NormalizedEvent => ({
  type: 'session.updated',
  sessionId,
  patch: {}
})
const telemetry = (sessionId: string): NormalizedEvent => ({
  type: 'telemetry',
  sessionId
})
const background = (taskId: string): BackgroundEvent => ({
  type: 'background.task',
  sessionId: 's-1',
  taskId,
  phase: 'started',
  patch: {},
  source: { generation: 'g', sequence: 1, receivedAt: 1, replay: false }
})

interface Harness {
  log: string[]
  chat: Array<{ owner: Owner; event: NormalizedEvent }>
  broadcasts: BackgroundEvent[]
  reported: Array<{ error: unknown; published: PublishedEvent<Owner> }>
  publisher: SessionPublisher<Owner>
}

function harness(options: { sendThrows?: unknown } = {}): Harness {
  const log: string[] = []
  const chat: Harness['chat'] = []
  const broadcasts: BackgroundEvent[] = []
  const reported: Harness['reported'] = []
  const publisher = createSessionPublisher<Owner>({
    sendChat: (owner, event) => {
      log.push(`send:${owner.name}:${event.type}`)
      if (options.sendThrows !== undefined) throw options.sendThrows
      chat.push({ owner, event })
    },
    broadcastBackground: (event) => {
      log.push(`broadcast:${event.type}`)
      broadcasts.push(event)
    },
    reportObserverError: (error, published) => {
      log.push(`report:${published.seq}`)
      reported.push({ error, published })
    }
  })
  return { log, chat, broadcasts, reported, publisher }
}

describe('0344 ST-01 세션 발행기', () => {
  it('경로마다 전달 함수가 하나다 — turn 은 turn.owner, direct 는 owner(턴과 다른 창도), background 는 방송', () => {
    const h = harness()
    const a = telemetry('s-1')
    const b = updated('s-1')
    const c = background('t-1')
    h.publisher.publish({ route: 'turn', turn: turnA, event: a })
    h.publisher.publish({
      route: 'direct',
      owner: ownerB,
      turn: turnA,
      event: b
    })
    h.publisher.publish({ route: 'background', event: c })

    expect(h.chat).toHaveLength(2)
    expect(h.chat[0]!.owner).toBe(ownerA)
    expect(h.chat[0]!.event).toBe(a)
    expect(h.chat[1]!.owner).toBe(ownerB)
    expect(h.chat[1]!.event).toBe(b)
    expect(h.broadcasts).toEqual([c])
    expect(h.broadcasts[0]).toBe(c)
    expect(h.log).toEqual([
      'send:A:telemetry',
      'send:B:session.updated',
      'broadcast:background.task'
    ])
  })

  it('전달한 뒤에 관찰한다 — 관찰자는 같은 이벤트 객체와 경로·턴·창을 받고 순번은 1부터 1씩 는다', () => {
    const h = harness()
    const seen: PublishedEvent<Owner>[] = []
    h.publisher.observe((published) => {
      h.log.push(`observe:${published.seq}:${published.event.type}`)
      seen.push(published)
    })
    const a = telemetry('s-1')
    const b = updated('s-2')
    const c = background('t-1')
    h.publisher.publish({ route: 'turn', turn: turnA, event: a })
    h.publisher.publish({
      route: 'direct',
      owner: ownerB,
      turn: null,
      event: b
    })
    h.publisher.publish({ route: 'background', event: c })

    expect(h.log).toEqual([
      'send:A:telemetry',
      'observe:1:telemetry',
      'send:B:session.updated',
      'observe:2:session.updated',
      'broadcast:background.task',
      'observe:3:background.task'
    ])
    expect(seen.map((p) => p.seq)).toEqual([1, 2, 3])
    expect(seen[0]).toMatchObject({ route: 'turn', seq: 1 })
    expect(seen[0]!.route === 'turn' && seen[0]!.turn).toBe(turnA)
    expect(seen[0]!.event).toBe(a)
    expect(seen[1]).toMatchObject({ route: 'direct', turn: null, seq: 2 })
    expect(seen[1]!.route === 'direct' && seen[1]!.owner).toBe(ownerB)
    expect(seen[1]!.event).toBe(b)
    expect(seen[2]).toEqual({ route: 'background', event: c, seq: 3 })
    expect(seen[2]!.event).toBe(c)
    // 순번은 관찰 기록에만 있다 — 창으로 간 이벤트 객체는 바뀌지 않는다(ADR-012 결정 5).
    expect(a).toEqual(telemetry('s-1'))
    expect(b).toEqual(updated('s-2'))
    expect(c).toEqual(background('t-1'))
  })

  it('관찰 중 다시 발행하면 바로 전달하고, 관찰은 앞 이벤트를 모든 관찰자가 본 뒤에 순번 순서로 온다', () => {
    const h = harness()
    const first = telemetry('s-1')
    const nested = updated('s-1')
    h.publisher.observe((published) => {
      h.log.push(`one:${published.seq}`)
      if (published.event === first)
        h.publisher.publish({
          route: 'direct',
          owner: ownerA,
          turn: turnA,
          event: nested
        })
    })
    h.publisher.observe((published) => h.log.push(`two:${published.seq}`))

    h.publisher.publish({ route: 'turn', turn: turnA, event: first })

    expect(h.log).toEqual([
      'send:A:telemetry',
      'one:1',
      'send:A:session.updated',
      'two:1',
      'one:2',
      'two:2'
    ])
  })

  it('관찰자 예외는 보고만 한다 — 발행은 던지지 않고 다른 관찰자와 다음 발행이 계속된다', () => {
    const h = harness()
    const boom = new Error('observer boom')
    h.publisher.observe((published) => {
      if (published.seq === 1) throw boom
    })
    const seen: number[] = []
    h.publisher.observe((published) => seen.push(published.seq))

    expect(() =>
      h.publisher.publish({
        route: 'turn',
        turn: turnA,
        event: telemetry('s-1')
      })
    ).not.toThrow()
    h.publisher.publish({
      route: 'turn',
      turn: turnA,
      event: telemetry('s-1')
    })

    expect(seen).toEqual([1, 2])
    expect(h.reported).toHaveLength(1)
    expect(h.reported[0]!.error).toBe(boom)
    expect(h.reported[0]!.published.seq).toBe(1)
    expect(h.chat).toHaveLength(2)
  })

  it('전달 예외는 호출자에게 그대로 가고, 그 이벤트도 순번을 받아 관찰된다', () => {
    const failure = new Error('send boom')
    const h = harness({ sendThrows: failure })
    const seen: PublishedEvent<Owner>[] = []
    h.publisher.observe((published) => seen.push(published))
    const event = telemetry('s-1')

    expect(() => h.publisher.publish({ route: 'turn', turn: turnA, event })).toThrow(failure)
    expect(seen).toHaveLength(1)
    expect(seen[0]!.seq).toBe(1)
    expect(seen[0]!.event).toBe(event)
    expect(h.reported).toHaveLength(0)
  })

  it('해제한 관찰자는 그 뒤 발행을 받지 않고, 해제는 다른 관찰자를 지우지 않는다', () => {
    const h = harness()
    const one: number[] = []
    const two: number[] = []
    const off = h.publisher.observe((published) => one.push(published.seq))
    h.publisher.observe((published) => two.push(published.seq))

    h.publisher.publish({
      route: 'turn',
      turn: turnA,
      event: telemetry('s-1')
    })
    off()
    off()
    h.publisher.publish({
      route: 'turn',
      turn: turnA,
      event: telemetry('s-1')
    })

    expect(one).toEqual([1])
    expect(two).toEqual([1, 2])
  })
})

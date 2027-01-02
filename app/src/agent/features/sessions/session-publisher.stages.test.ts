// 0346 ST-01 · SD-01 — 세션 발행기의 단계 순서와 실패 격리(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 경로마다 지나는 단계와 순서(turn: 저장 송신 → 제목 → 세션 순서 중계 · relay: 중계 · direct: 바로 보냄 ·
// background: 방송), 저장 송신 예외의 전파, 나머지 단계 예외의 보고·계속을 흉내 의존으로 본다.

import { describe, expect, it } from 'vitest'
import type { TurnContext } from '../../../node/contracts/turn'
import type { PublishInput } from '../../contracts/session-publisher'
import { createSessionPublisher, type PublisherStage } from './session-publisher'

type Owner = { id: number }
type Turn = TurnContext<Owner>

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness(
  fail: Partial<
    Record<'persist' | 'title' | 'relay' | 'sendChat' | 'broadcastBackground', Error>
  > = {}
) {
  const calls: Array<[string, ...unknown[]]> = []
  const reports: Array<{ stage: PublisherStage; error: unknown; input: PublishInput<Owner> }> = []
  const step =
    (name: keyof typeof fail) =>
    (...args: unknown[]): void => {
      calls.push([name, ...args])
      const error = fail[name]
      if (error) throw error
    }
  const publisher = createSessionPublisher<Owner>({
    persist: step('persist'),
    title: step('title'),
    relay: step('relay'),
    sendChat: step('sendChat'),
    broadcastBackground: step('broadcastBackground'),
    reportStageError: (stage, error, input) => reports.push({ stage, error, input })
  })
  return { publisher, calls, reports, names: () => calls.map(([name]) => name) }
}

const owner: Owner = { id: 7 }
const turn = { owner, dbSessionId: 's1' } as unknown as Turn
// 0364(S-12): 턴 이벤트는 옛 이벤트가 아니라 세션 이벤트다.
const event = {
  type: 'session.message',
  sessionId: 's1',
  acp: {
    sessionUpdate: 'agent_message_chunk',
    messageId: 'm1',
    content: { type: 'text', text: 'a' }
  }
} as unknown as Extract<PublishInput, { route: 'turn' }>['event']
// 0363(S-12): 방송하는 백그라운드 통지는 사실을 실은 세션 이벤트다.
const background = {
  type: 'session.state',
  sessionId: 's1',
  oo: { backgroundFact: { type: 'background.snapshot', sessionId: 's1', tasks: [] } }
} as unknown as Extract<PublishInput, { route: 'background' }>['event']

describe('0346 ST-01 세션 발행기 단계', () => {
  it('turn 경로는 저장 송신 → 제목 → 세션 순서 중계를 같은 턴·이벤트로 차례대로 부른다', () => {
    const h = harness()
    h.publisher.publish({ route: 'turn', turn, event })
    expect(h.calls).toEqual([
      ['persist', turn, event],
      ['title', turn, event],
      ['relay', turn, event]
    ])
    expect(h.reports).toEqual([])
  })

  it('저장 송신이 던지면 발행이 같은 예외로 던지고 제목·중계는 부르지 않는다', () => {
    const boom = new Error('persist failed')
    const h = harness({ persist: boom })
    expect(() => h.publisher.publish({ route: 'turn', turn, event })).toThrow(boom)
    expect(h.names()).toEqual(['persist'])
    expect(h.reports).toEqual([])
  })

  it('제목이 던지면 보고하고 중계를 계속한다', () => {
    const boom = new Error('title failed')
    const h = harness({ title: boom })
    const input: PublishInput<Owner> = { route: 'turn', turn, event }
    expect(() => h.publisher.publish(input)).not.toThrow()
    expect(h.names()).toEqual(['persist', 'title', 'relay'])
    expect(h.reports).toEqual([{ stage: 'title', error: boom, input }])
  })

  it('turn 경로의 중계가 던지면 보고만 하고 발행은 던지지 않는다', () => {
    const boom = new Error('relay failed')
    const h = harness({ relay: boom })
    const input: PublishInput<Owner> = { route: 'turn', turn, event }
    expect(() => h.publisher.publish(input)).not.toThrow()
    expect(h.reports).toEqual([{ stage: 'relay', error: boom, input }])
  })

  it('relay 경로는 저장·제목 없이 세션 순서 중계만 부르고, 그 예외는 보고한다', () => {
    const h = harness()
    h.publisher.publish({ route: 'relay', turn, event })
    expect(h.calls).toEqual([['relay', turn, event]])
    const boom = new Error('relay failed')
    const failing = harness({ relay: boom })
    const input: PublishInput<Owner> = { route: 'relay', turn, event }
    expect(() => failing.publisher.publish(input)).not.toThrow()
    expect(failing.reports).toEqual([{ stage: 'relay', error: boom, input }])
  })

  it('direct 경로는 턴이 있어도 없어도 주어진 창으로 바로 보내고, 그 예외는 보고한다', () => {
    const other: Owner = { id: 9 }
    const h = harness()
    h.publisher.publish({ route: 'direct', owner: other, turn, event })
    h.publisher.publish({ route: 'direct', owner, turn: null, event })
    expect(h.calls).toEqual([
      ['sendChat', other, event],
      ['sendChat', owner, event]
    ])
    const boom = new Error('send failed')
    const failing = harness({ sendChat: boom })
    const input: PublishInput<Owner> = { route: 'direct', owner, turn: null, event }
    expect(() => failing.publisher.publish(input)).not.toThrow()
    expect(failing.reports).toEqual([{ stage: 'direct', error: boom, input }])
  })

  it('background 경로는 방송만 하고, 그 예외는 보고한다', () => {
    const h = harness()
    h.publisher.publish({ route: 'background', event: background })
    expect(h.calls).toEqual([['broadcastBackground', background]])
    const boom = new Error('broadcast failed')
    const failing = harness({ broadcastBackground: boom })
    const input: PublishInput<Owner> = { route: 'background', event: background }
    expect(() => failing.publisher.publish(input)).not.toThrow()
    expect(failing.reports).toEqual([{ stage: 'background', error: boom, input }])
  })
})

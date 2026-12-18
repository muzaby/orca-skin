// 0346 MD-01 — 저장 송신기 세션 중계 줄의 규칙 칸 ③·⑥ UT(구현자 작성, §10 규칙 칸 입력).
// 규칙 ①·②·④는 보호 시험 session-order.test.ts 가 잠그고, ⑤는 줄 정리라 관측 경로가 없어 동치 근거로 보고한다.

import { describe, expect, it } from 'vitest'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { SessionEvent } from '../../../shared/session-events'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { createPersistenceSender } from './persistence-sender'

type Turn = TurnContext<ClientRef>

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup() {
  const screen: SessionEvent[] = []
  const requests: Array<{ resolve(value: unknown): void }> = []
  const failed: string[] = []
  let nextId = 0
  const sender = createPersistenceSender({
    newId: () => String(++nextId),
    link: {
      notify: () => true,
      request: () => new Promise((resolve) => requests.push({ resolve })),
      onClosed: () => () => undefined
    },
    sendEvent: (_owner, ev) => screen.push(ev),
    takeAcp: (_turn, ev) =>
      ev.type === 'message.delta'
        ? [
            {
              notification: {
                sessionId: ev.sessionId,
                update: {
                  sessionUpdate: 'agent_message_chunk',
                  messageId: 'm1',
                  content: { type: 'text', text: ev.delta.text }
                }
              },
              source: ev
            }
          ]
        : [],
    failTurn: (turn, message) => {
      failed.push(message)
      screen.push({
        type: 'session.state',
        sessionId: turn.dbSessionId ?? '',
        oo: { error: { category: 'stream_error', message, retryable: false } }
      })
    }
  })
  const turnKeys: string[] = []
  return { sender, screen, requests, failed, turnKeys }
}

function turnOf(dbSessionId: string | null, id: number): Turn {
  return {
    owner: { id },
    controller: new AbortController(),
    titleAdapter: { id: 'claude' },
    agentKind: 'code',
    providerKey: 'key',
    isNewSession: false,
    pendingUserText: null,
    cwd: '/work',
    dbSessionId,
    currentAssistantMessageId: null,
    assistantText: '',
    openToolRuns: new Map(),
    askPendingIds: [],
    pendingAskAnswers: [],
    askResolved: new Map()
  } as unknown as Turn
}

const captured = (sessionId: string): NormalizedEvent =>
  ({ type: 'output.captured', sessionId, toolRunId: 'tool-art' }) as NormalizedEvent
const delta = (sessionId: string, text: string): NormalizedEvent =>
  ({ type: 'message.delta', sessionId, delta: { text } }) as NormalizedEvent
const text = (ev: SessionEvent): string => {
  if (ev.type === 'session.message' && ev.acp?.sessionUpdate === 'agent_message_chunk') {
    return ev.acp.content.type === 'text' ? ev.acp.content.text : ev.type
  }
  if (ev.type === 'session.state' && ev.oo?.error) return 'error'
  return ev.type
}
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('0346 MD-01 세션 중계 줄 규칙 칸', () => {
  const sendDelta = (
    h: ReturnType<typeof setup>,
    turn: Turn,
    sid: string,
    labelText: string
  ): void => {
    const ev = delta(sid, labelText)
    h.sender.onTurnEvent(turn, ev)
    h.sender.relay(turn, ev)
  }

  it('규칙 ③: 실패한 턴의 뒤 중계는 자기 확인이 남았으면 버리고, 없으면 바로 보낸다', () => {
    const h = setup()
    const a = turnOf('s1', 1)
    const b = turnOf('s1', 2)
    // 확인이 남은 실패 턴(A)의 뒤 중계는 버린다.
    h.sender.onTurnEvent(a, captured('s1'))
    h.sender.onTurnEvent(a, delta('s1', 'a-kept-out'))
    h.sender.onNotify('turn.persistFailed', { turnKey: 'turn_1', message: 'disk full' })
    sendDelta(h, a, 's1', 'a-after-fail')
    expect(h.screen.map(text)).toEqual(['error'])
    // 확인이 없는 실패 턴(B 는 확인 대상 없이 실패)의 뒤 중계는 바로 보낸다.
    h.sender.onTurnEvent(b, delta('s1', 'b-live'))
    h.sender.onNotify('turn.persistFailed', { turnKey: 'turn_2', message: 'disk full' })
    h.sender.relay(b, { type: 'session.updated', sessionId: 's1', patch: {} } as NormalizedEvent)
    expect(h.screen.map(text)).toEqual(['error', 'error', 'session.info'])
  })

  it('규칙 ⑥: 같은 턴의 확인이 둘이면 둘 다 끝나야 줄이 풀린다', async () => {
    const h = setup()
    const a = turnOf('s1', 1)
    const b = turnOf('s1', 1)
    h.sender.onTurnEvent(a, captured('s1'))
    h.sender.onTurnEvent(a, captured('s1'))
    sendDelta(h, b, 's1', 'b1')
    expect(h.screen).toEqual([])

    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen).toEqual([])

    h.requests[1]!.resolve(null)
    await settle()
    expect(h.screen.map(text)).toEqual(['b1'])
  })
})

describe('0346 MD-01 세션 중계 줄 규칙 칸 (ΔV1)', () => {
  const sendDelta = (
    h: ReturnType<typeof setup>,
    turn: Turn,
    sid: string,
    labelText: string
  ): void => {
    const ev = delta(sid, labelText)
    h.sender.onTurnEvent(turn, ev)
    h.sender.relay(turn, ev)
  }
  const plainError = (sessionId: string, message: string): NormalizedEvent =>
    ({
      type: 'error',
      sessionId,
      error: { category: 'stream_error', message, retryable: false }
    }) as NormalizedEvent
  const receiptError = (sessionId: string): NormalizedEvent =>
    ({
      ...plainError(sessionId, 'receipt'),
      failure: { kind: 'persist', message: 'receipt' }
    }) as unknown as NormalizedEvent
  const sessionUpdated = (sessionId: string): NormalizedEvent =>
    ({ type: 'session.updated', sessionId }) as unknown as NormalizedEvent
  const label = (ev: SessionEvent): string =>
    ev.type === 'session.state' && ev.oo?.error ? ev.oo.error.message : text(ev)

  it('규칙 ③′: 확인 없는 실패 턴의 오류는 바로 보내고, 영수증 오류는 버린다', () => {
    const h = setup()
    const a = turnOf('s1', 1)
    h.sender.onTurnEvent(a, delta('s1', 'before-fail'))
    h.sender.onNotify('turn.persistFailed', { turnKey: 'turn_1', message: 'disk full' })
    h.sender.relay(a, plainError('s1', 'plain'))
    h.sender.relay(a, receiptError('s1'))
    expect(h.screen.map(label)).toEqual(['disk full', 'plain'])
  })

  it('규칙 ④′: 세션을 옮긴 턴의 옛 줄에 남은 다른 턴 이벤트는 바로 풀린다', async () => {
    const h = setup()
    const a = turnOf('s1', 1)
    const b = turnOf('s1', 2)
    h.sender.onTurnEvent(a, captured('s1'))
    sendDelta(h, b, 's1', 'b1')
    expect(h.screen).toEqual([])
    h.sender.onTurnEvent(a, sessionUpdated('y'))
    expect(h.screen.map(text)).toEqual(['b1'])
    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(text)).toEqual(['b1'])
  })

  it('규칙 ④″: 확인 없는 턴이 세션을 정하면 그 세션의 다른 턴 중계는 막히지 않는다', () => {
    const h = setup()
    const a = turnOf(null, 1)
    const b = turnOf('s9', 2)
    h.sender.onTurnEvent(a, sessionUpdated('s9'))
    sendDelta(h, b, 's9', 'b')
    expect(h.screen.map(text)).toEqual(['b'])
  })

  it('규칙 ⑦: 세션 id 없는 이벤트는 턴의 세션 키를 바꾸지 않는다', async () => {
    const h = setup()
    const a = turnOf('s1', 1)
    const b = turnOf('s1', 2)
    h.sender.onTurnEvent(a, captured('s1'))
    h.sender.onTurnEvent(a, plainError('', 'no-session'))
    expect(a.dbSessionId).toBe('s1')
    sendDelta(h, b, 's1', 'b1')
    expect(h.screen).toEqual([])
    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(text)).toEqual(['b1'])
  })

  it('규칙 ⑧: 같은 id 의 session.updated 는 줄 선 이벤트를 잃지 않는다', async () => {
    const h = setup()
    const a = turnOf('s1', 1)
    h.sender.onTurnEvent(a, captured('s1'))
    sendDelta(h, a, 's1', 'a-rel')
    h.sender.onTurnEvent(a, sessionUpdated('s1'))
    expect(h.screen).toEqual([])
    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(text)).toEqual(['a-rel'])
  })
})

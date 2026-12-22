// 0346 AT-01 · R-01 — 세션 순서로 나가는 창 출력(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 실제 저장 송신기와 실제 세션 발행기를 조립(`bootstrap.ts`와 같은 모양)하고, 산출물 확인을 붙잡는 저장 링크로
// 본다. 같은 세션에서 확인을 기다리는 동안 그 세션의 뒤 이벤트(다음 턴의 스트림 · 저장하지 않는 창 이벤트)는
// 받은 순서대로 기다리고, 다른 세션과 순서 줄을 거치지 않는 이벤트는 바로 나간다. 저장 스트림은 기다리지 않는다.
//
// S-12 정정(설계 턴): 0359 는 저장 스트림의, 0360 은 창 중계의 페이로드를 세션 이벤트(`event` · `sendEvent`)로 바꿨다. 0364 는
// 들어오는 턴 이벤트도 세션 이벤트로 바꾼다 — ACP 갱신을 이벤트가 직접 실으므로 송신기가 갱신을 따로 받던 `takeAcp` 를 주입하지
// 않고, 기다리는 이벤트는 산출물 기록 `artifact.published` 다. 판정(순서·기다림·실패)은 그대로다. 창 세션 이벤트는 세션 id 가
// 있어야 하므로 세션 id 없는 턴 오류는 그 턴의 세션으로 간다(`s1:error`).

import { describe, expect, it } from 'vitest'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { PublishInput } from '../../contracts/session-publisher'
import { createSessionPublisher } from '../../features/sessions/session-publisher'
import { createPersistenceSender } from './persistence-sender'

type Turn = TurnContext<ClientRef>
type SenderDeps = Parameters<typeof createPersistenceSender>[0]
type TurnEvent = Extract<PublishInput<ClientRef>, { route: 'turn' }>['event']

// 세션 이벤트의 글 — 조각은 그 글, 오류는 `error`, 나머지는 이벤트 종류.
const label = (event: unknown): string => {
  const { type, sessionId, acp, oo } = event as {
    type: string
    sessionId: string
    acp?: { content?: { text?: string } }
    oo?: { error?: unknown }
  }
  return `${sessionId}:${acp?.content?.text ?? (oo?.error !== undefined ? 'error' : type)}`
}

// 저장 프레임의 글.
const stored = (payload: unknown): string | null => {
  const { event } = payload as { event?: unknown }
  return event ? label(event) : null
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup() {
  const peer: Array<[string, unknown]> = []
  const screen: unknown[] = []
  const requests: Array<{ resolve(value: unknown): void }> = []
  const failed: string[] = []
  let throwOn: string | null = null
  let nextId = 0
  const sender = createPersistenceSender({
    newId: () => String(++nextId),
    link: {
      notify(method, payload) {
        if (throwOn && stored(payload)?.endsWith(`:${throwOn}`))
          throw new Error('peer write failed')
        peer.push([method, payload])
        return true
      },
      request(method, payload) {
        peer.push([method, payload])
        return new Promise((resolve) => requests.push({ resolve }))
      },
      onClosed: () => () => undefined
    },
    sendEvent: (_owner, event) => screen.push(event),
    failTurn: (turn, message) => {
      failed.push(message)
      screen.push({
        type: 'session.state',
        sessionId: turn.dbSessionId ?? '',
        oo: { error: { category: 'stream_error', message, retryable: false } }
      })
    }
  } as SenderDeps)
  const publisher = createSessionPublisher<ClientRef>({
    persist: (turn, ev) => sender.onTurnEvent(turn, ev),
    title: () => undefined,
    relay: (turn, ev) => sender.relay(turn, ev),
    sendChat: (_owner, ev) => screen.push(ev),
    broadcastBackground: () => undefined,
    reportStageError: (stage, error) => {
      throw new Error(`unexpected ${stage} failure: ${String(error)}`)
    }
  })
  const turnKeys = (): string[] =>
    peer
      .filter(([method]) => method === 'turn.begin')
      .map(([, payload]) => (payload as { turnKey: string }).turnKey)
  return {
    sender,
    publisher,
    peer,
    screen,
    requests,
    failed,
    turnKeys,
    failNextPeerWrite: (text: string) => (throwOn = text)
  }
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

const delta = (sessionId: string, text: string): TurnEvent =>
  ({
    type: 'session.message',
    sessionId,
    acp: {
      sessionUpdate: 'agent_message_chunk',
      messageId: 'm1',
      content: { type: 'text', text }
    }
  }) as unknown as TurnEvent
const captured = (sessionId: string): TurnEvent =>
  ({
    type: 'artifact.published',
    sessionId,
    oo: { toolCallId: 'tool-art' }
  }) as unknown as TurnEvent
const retrying = (sessionId: string): TurnEvent =>
  ({
    type: 'session.notice',
    sessionId,
    oo: {
      retry: {
        attempt: 1,
        maxRetries: 3,
        error: { category: 'stream_error', message: 'busy', retryable: true }
      }
    }
  }) as unknown as TurnEvent
const updated = (sessionId: string): TurnEvent =>
  ({
    type: 'session.info',
    sessionId,
    oo: { patch: { permissionMode: 'plan' } }
  }) as unknown as TurnEvent
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('0346 AT-01 세션 순서', () => {
  it('확인을 기다리는 세션의 뒤 이벤트는 다음 턴·창 전용 이벤트까지 받은 순서대로 기다리고, 다른 세션은 막지 않는다', async () => {
    const h = setup()
    const a = turnOf('s1', 1)
    const b = turnOf('s1', 1)
    const c = turnOf('s2', 2)
    h.publisher.publish({ route: 'turn', turn: a, event: delta('s1', 'a1') })
    h.publisher.publish({ route: 'turn', turn: a, event: captured('s1') })
    h.publisher.publish({ route: 'turn', turn: a, event: delta('s1', 'a2') })
    h.publisher.publish({ route: 'relay', turn: a, event: retrying('s1') })
    h.publisher.publish({ route: 'turn', turn: b, event: delta('s1', 'b1') })
    h.publisher.publish({ route: 'turn', turn: c, event: delta('s2', 'c1') })
    h.publisher.publish({ route: 'direct', owner: a.owner, turn: null, event: updated('s1') })

    expect(h.screen.map(label)).toEqual(['s1:a1', 's2:c1', 's1:session.info'])
    // 저장 스트림은 확인을 기다리지 않는다 — 받은 순서대로 이미 나갔다.
    expect(
      h.peer
        .filter(([method]) => method !== 'turn.begin')
        .map(([method, payload]) => `${method}:${stored(payload)}`)
    ).toEqual([
      'turn.event:s1:a1',
      'turn.artifactEvent:s1:artifact.published',
      'turn.event:s1:a2',
      'turn.event:s1:b1',
      'turn.event:s2:c1'
    ])

    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(label)).toEqual([
      's1:a1',
      's2:c1',
      's1:session.info',
      's1:artifact.published',
      's1:a2',
      's1:session.notice',
      's1:b1'
    ])
  })

  it('기다리던 턴이 저장 실패로 끝나면 그 턴의 줄 선 이벤트는 버리고 같은 세션의 다음 턴은 바로 풀린다', async () => {
    const h = setup()
    const a = turnOf('s1', 1)
    const b = turnOf('s1', 1)
    h.publisher.publish({ route: 'turn', turn: a, event: captured('s1') })
    h.publisher.publish({ route: 'turn', turn: a, event: delta('s1', 'a2') })
    h.publisher.publish({ route: 'turn', turn: b, event: delta('s1', 'b1') })
    expect(h.screen).toEqual([])

    h.sender.onNotify('turn.persistFailed', { turnKey: h.turnKeys()[0], message: 'disk full' })
    expect(h.failed).toEqual(['disk full'])
    expect(h.screen.map(label)).toEqual(['s1:error', 's1:b1'])

    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(label)).toEqual(['s1:error', 's1:b1'])
  })

  it('세션 id 가 턴 도중 정해지면 그 턴의 기다림이 세션 줄로 옮겨 같은 세션의 다른 턴을 세운다', async () => {
    const h = setup()
    const a = turnOf(null, 1)
    const b = turnOf('s9', 1)
    h.publisher.publish({ route: 'turn', turn: a, event: captured('') })
    h.publisher.publish({ route: 'turn', turn: a, event: updated('s9') })
    h.publisher.publish({ route: 'turn', turn: b, event: delta('s9', 'b1') })
    expect(h.screen).toEqual([])

    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(label)).toEqual([':artifact.published', 's9:session.info', 's9:b1'])
  })

  it('세션을 옮긴 턴의 옛 세션 줄에 남은 다른 턴 이벤트는 바로 풀린다(ΔV1)', async () => {
    const h = setup()
    const a = turnOf('x', 1)
    const b = turnOf('x', 1)
    h.publisher.publish({ route: 'turn', turn: a, event: captured('x') })
    h.publisher.publish({ route: 'turn', turn: b, event: delta('x', 'b1') })
    h.publisher.publish({ route: 'turn', turn: a, event: updated('y') })
    expect(h.screen.map(label)).toEqual(['x:b1'])

    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(label)).toEqual(['x:b1', 'x:artifact.published', 'y:session.info'])
  })

  it('기다림이 없는 턴이 세션을 정해도 그 세션의 다른 턴을 막지 않는다(ΔV1)', () => {
    const h = setup()
    const a = turnOf(null, 1)
    const b = turnOf('s9', 1)
    h.publisher.publish({ route: 'turn', turn: a, event: updated('s9') })
    h.publisher.publish({ route: 'turn', turn: b, event: delta('s9', 'b1') })
    expect(h.screen.map(label)).toEqual(['s9:session.info', 's9:b1'])
  })

  it('세션 id 없는 이벤트는 턴의 세션 키를 바꾸지 않고, 같은 id 의 갱신은 줄 선 이벤트를 잃지 않는다(ΔV1)', async () => {
    const h = setup()
    const a = turnOf('s1', 1)
    const b = turnOf('s1', 1)
    h.publisher.publish({ route: 'turn', turn: a, event: captured('s1') })
    h.publisher.publish({
      route: 'turn',
      turn: a,
      event: {
        type: 'session.state',
        sessionId: '',
        oo: { error: { category: 'stream_error', message: 'x', retryable: false } }
      } as unknown as TurnEvent
    })
    h.publisher.publish({ route: 'turn', turn: b, event: delta('s1', 'b1') })
    h.publisher.publish({ route: 'turn', turn: a, event: updated('s1') })
    expect(h.screen).toEqual([])

    h.requests[0]!.resolve(null)
    await settle()
    expect(h.screen.map(label)).toEqual([
      's1:artifact.published',
      's1:error',
      's1:b1',
      's1:session.info'
    ])
  })

  it('turn 경로는 저장 송신이 먼저다 — 저장이 던지면 그 이벤트는 창으로 가지 않고 발행이 던진다', () => {
    const h = setup()
    const a = turnOf('s1', 1)
    h.failNextPeerWrite('lost')
    expect(() =>
      h.publisher.publish({ route: 'turn', turn: a, event: delta('s1', 'lost') })
    ).toThrow('peer write failed')
    h.publisher.publish({ route: 'turn', turn: a, event: delta('s1', 'kept') })
    expect(h.screen.map(label)).toEqual(['s1:kept'])
  })
})

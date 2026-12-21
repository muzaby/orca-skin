import { describe, expect, it, vi } from 'vitest'
import type { NormalizedEvent } from '../../../shared/ipc'
import { backgroundSessionEvent } from '../../../shared/background-session-event'
import { PRODUCT_SLUG } from '../../../shared/product'
import type { SessionEvent } from '../../../shared/session-events'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { createAcpContent } from '../../adapters/common/acp-content'
import type { AcpTaken } from '../../features/sessions/acp-received'
import { createPersistenceSender, PERSIST_PEER_LOST } from './persistence-sender'

type Turn = TurnContext<ClientRef>
interface Deferred {
  method: string
  payload: unknown
  resolve(value: unknown): void
  reject(error: Error): void
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup(
  onScreen?: (ev: NormalizedEvent) => void,
  takeAcp?: (turn: Turn, ev: NormalizedEvent) => readonly AcpTaken[]
) {
  // 피어로 나간 것과 화면으로 나간 것을 한 줄에 순서대로 적는다.
  const log: Array<[string, unknown]> = []
  const requests: Deferred[] = []
  const closed = new Set<() => void>()
  const failTurn = vi.fn()
  const content = createAcpContent()
  const defaultTakeAcp = (_turn: Turn, ev: NormalizedEvent): AcpTaken[] =>
    content
      .map([ev])
      .filter(
        (signal): signal is Extract<typeof signal, { kind: 'update' }> =>
          signal.kind === 'update' && !signal.update.sessionUpdate.startsWith('_com.orcinus-orca/')
      )
      .map((signal) => ({
        notification: {
          sessionId: signal.session ?? ('sessionId' in ev ? (ev.sessionId ?? '') : ''),
          update: signal.update as AcpTaken['notification']['update']
        },
        source: ev
      }))
  let nextId = 0
  const sender = createPersistenceSender({
    newId: () => String(++nextId),
    link: {
      notify(method, payload) {
        log.push([method, payload])
        return true
      },
      request(method, payload) {
        log.push([method, payload])
        return new Promise((resolve, reject) => {
          requests.push({ method, payload, resolve, reject })
        })
      },
      onClosed(listener) {
        closed.add(listener)
        return () => closed.delete(listener)
      }
    },
    sendEvent(owner, ev) {
      log.push(['screen', { owner, ev }])
      onScreen?.(ev as never)
    },
    takeAcp: takeAcp ?? defaultTakeAcp,
    failTurn
  })
  const peerClosed = (): void => {
    for (const listener of closed) listener()
    for (const request of requests.splice(0)) request.reject(new Error('closed'))
  }
  const methods = (): string[] => log.map(([method]) => method)
  const payloads = (method: string): Array<Record<string, unknown>> =>
    log.filter(([name]) => name === method).map(([, payload]) => payload as Record<string, unknown>)
  return { sender, log, requests, failTurn, peerClosed, methods, payloads }
}

function turnOf(overrides: Record<string, unknown> = {}): Turn {
  return {
    owner: { id: 7 },
    controller: new AbortController(),
    titleAdapter: { id: 'opencode' },
    agentKind: 'code',
    providerKey: 'key-1',
    isNewSession: true,
    pendingUserText: 'hello',
    cwd: '/work',
    dbSessionId: null,
    currentAssistantMessageId: null,
    assistantText: '',
    openToolRuns: new Map(),
    askPendingIds: [],
    pendingAskAnswers: [],
    askResolved: new Map(),
    ...overrides
  } as unknown as Turn
}

const delta = (text: string): NormalizedEvent =>
  ({ type: 'message.delta', sessionId: 's', delta: { text } }) as NormalizedEvent
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
// 화면 세션 이벤트의 식별 — 종류 · ACP 갱신 종류 · 도구 호출 번호 · 메시지 묶음 키(0360 §10-A 의 `acp`·`oo`).
interface ScreenView {
  type: string
  update?: string
  toolCallId?: string
  messageKey?: string
  messageKeySource?: string
}
function viewOf(ev: unknown): ScreenView {
  const e = ev as {
    type: string
    acp?: { sessionUpdate?: string; toolCallId?: string }
    oo?: Record<string, unknown>
  }
  const settled = e.oo?.settled as { toolCallId?: string } | undefined
  return {
    type: e.type,
    ...(e.acp?.sessionUpdate !== undefined ? { update: e.acp.sessionUpdate } : {}),
    ...((e.acp?.toolCallId ?? settled?.toolCallId)
      ? { toolCallId: e.acp?.toolCallId ?? settled?.toolCallId }
      : {}),
    ...(e.oo?.messageKey !== undefined ? { messageKey: e.oo.messageKey as string } : {}),
    ...(e.oo?.messageKeySource !== undefined
      ? { messageKeySource: e.oo.messageKeySource as string }
      : {})
  }
}
// 화면의 메시지 조각 — 처리기가 받은 텍스트 갱신(ACP)이 그대로 실린다(0360 §10-A). messageId 는 갱신마다 새로 나온다.
const chunk = (text: string): unknown => ({
  type: 'session.message',
  sessionId: 's',
  acp: expect.objectContaining({
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text }
  }),
  oo: { messageKey: expect.any(String) }
})

describe('턴 저장 스트림의 보내는 끝 (EP-15 규칙 칸)', () => {
  it('턴 이벤트 — 시작 1건 뒤 이벤트를 보내고, 응답을 기다리지 않고 화면으로 간다', () => {
    const h = setup()
    const turn = turnOf()
    const ev1 = delta('a')
    h.sender.onTurnEvent(turn, ev1)
    h.sender.relay(turn, ev1)
    const ev2 = delta('b')
    h.sender.onTurnEvent(turn, ev2)
    h.sender.relay(turn, ev2)
    // 응답을 하나도 주지 않았는데 화면 중계가 끝나 있다.
    expect(h.methods()).toEqual(['turn.begin', 'turn.event', 'screen', 'turn.event', 'screen'])
    expect(h.requests).toEqual([])
    const [begin] = h.payloads('turn.begin')
    expect(begin).toEqual({
      turnKey: expect.any(String),
      backend: 'opencode',
      fields: {
        pendingUserText: 'hello',
        agentKind: 'code',
        cwd: '/work',
        dbSessionId: null,
        providerKey: 'key-1',
        isNewSession: true
      }
    })
    expect(h.payloads('turn.event').map((p) => p.turnKey)).toEqual([begin!.turnKey, begin!.turnKey])
    expect(h.payloads('screen')[0]).toEqual({ owner: turn.owner, ev: chunk('a') })
  })

  it('세션 id 는 실행 쪽이 같은 이벤트에서 정하고, 바뀐 도중 필드는 다음 입력에만 실린다', () => {
    const h = setup()
    const turn = turnOf()
    h.sender.onTurnEvent(turn, delta('a'))
    h.sender.onTurnEvent(turn, {
      type: 'session.updated',
      sessionId: 'native-9',
      patch: {}
    } as NormalizedEvent)
    h.sender.onTurnEvent(turn, delta('b'))
    expect(turn.dbSessionId).toBe('native-9')
    expect(h.payloads('turn.event').map((p) => p.fields)).toEqual([
      undefined,
      { dbSessionId: 'native-9', providerKey: 'key-1', isNewSession: true },
      undefined
    ])
  })

  it('계획 검토 도구 입력 — 턴 이벤트와 같은 순서 큐로 간다', () => {
    const h = setup()
    const turn = turnOf()
    const review = {
      type: 'permission.requested',
      sessionId: 's',
      action: {
        kind: 'plan_review',
        input: { plan: 'p1' },
        providerRequest: { toolUseId: 'plan-1' }
      }
    } as unknown as NormalizedEvent
    h.sender.onTurnEvent(turn, delta('a'))
    h.sender.persist(turn, review)
    h.sender.onTurnEvent(turn, delta('b'))
    expect(h.payloads('turn.event').map((p) => p.event)).toMatchObject([
      {
        type: 'session.message',
        sessionId: 's',
        acp: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'a' } },
        oo: { messageKey: 'a:1' }
      },
      {
        type: 'session.permission',
        sessionId: 's',
        oo: { planReview: { toolCallId: 'plan-1', input: { plan: 'p1' } } }
      },
      {
        type: 'session.message',
        sessionId: 's',
        acp: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'b' } },
        oo: { messageKey: 'a:1' }
      }
    ])
  })

  it('질문 답 — 실행 쪽 턴 상태를 고치고 도구 완료를 중계한 뒤 결과만 보낸다(부모 도구 연결 포함)', () => {
    const h = setup()
    const answer = { toolUseId: 'ask-1', answers: { Q: 'A' }, response: 'free' }
    const other = { toolUseId: 'not-pending', answers: {} }
    const turn = turnOf({
      dbSessionId: 's',
      openToolRuns: new Map([['ask-1', { parentToolRunId: 'task-1' }]]),
      askPendingIds: ['ask-1'],
      pendingAskAnswers: [other, answer]
    })
    h.sender.flushAskAnswers(turn, turn.owner)
    expect(turn.askPendingIds).toEqual([])
    expect(turn.pendingAskAnswers).toEqual([other])
    expect(turn.openToolRuns.has('ask-1')).toBe(false)
    expect(turn.askResolved.get('ask-1')).toBe(answer)
    const output = { answers: { Q: 'A' }, response: 'free' }
    expect(h.methods()).toEqual(['screen', 'turn.begin', 'turn.askAnswers'])
    // 화면은 답을 채운 도구 완료를 처리기 정착 세션 이벤트로 받는다(§10-A · 0360).
    expect(h.payloads('screen')[0]).toEqual({
      owner: turn.owner,
      ev: {
        type: 'session.tool',
        sessionId: 's',
        oo: {
          settled: {
            toolCallId: 'ask-1',
            result: output,
            isError: false,
            parentToolRunId: 'task-1'
          }
        }
      }
    })
    expect(h.payloads('turn.askAnswers')[0]!.turnKey).toBe(h.payloads('turn.begin')[0]!.turnKey)
    expect(h.payloads('turn.askAnswers')[0]!.answers).toEqual([
      { toolUseId: 'ask-1', output, parentToolRunId: 'task-1' }
    ])
    // 기다리는 답이 없으면 아무것도 보내지 않는다.
    h.sender.flushAskAnswers(turn, turn.owner)
    expect(h.methods()).toHaveLength(3)
  })

  it('질문 답 — 답이 거꾸로 와도 도구 id 로 짝짓고 각자의 부모 도구를 싣는다', () => {
    const h = setup()
    const turn = turnOf({
      dbSessionId: 's',
      openToolRuns: new Map([
        ['ask-1', { parentToolRunId: 'parent-1' }],
        ['ask-2', { parentToolRunId: 'parent-2' }]
      ]),
      askPendingIds: ['ask-1', 'ask-2'],
      pendingAskAnswers: [
        { toolUseId: 'ask-2', answers: { Second: 'B' } },
        { toolUseId: 'ask-1', answers: { First: 'A' } }
      ]
    })
    h.sender.flushAskAnswers(turn, turn.owner)
    const expected = [
      { toolUseId: 'ask-2', output: { answers: { Second: 'B' } }, parentToolRunId: 'parent-2' },
      { toolUseId: 'ask-1', output: { answers: { First: 'A' } }, parentToolRunId: 'parent-1' }
    ]
    expect(h.payloads('turn.askAnswers')[0]!.answers).toEqual(expected)
    expect(
      h.payloads('screen').map(({ ev }) => {
        const settled = (ev as { oo: { settled: Record<string, unknown> } }).oo.settled
        return {
          toolUseId: settled.toolCallId,
          output: settled.result,
          parentToolRunId: settled.parentToolRunId
        }
      })
    ).toEqual(expected)
    expect(turn.askPendingIds).toEqual([])
    expect(turn.pendingAskAnswers).toEqual([])
  })

  it('답을 채운 질문 도구의 늦은 결과는 저장된 답으로 바뀌어 저장과 화면에 같이 간다', () => {
    const h = setup()
    const turn = turnOf({
      askResolved: new Map([['ask-1', { toolUseId: 'ask-1', answers: { Q: 'A' } }]])
    })
    const late = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'ask-1',
      result: '',
      isError: false
    } as NormalizedEvent
    h.sender.onTurnEvent(turn, late)
    h.sender.relay(turn, late)
    expect(
      (h.payloads('turn.event')[0]!.event as SessionEvent<'session.tool'>).oo?.askAnswer
    ).toEqual({
      answers: { Q: 'A' }
    })
    expect((h.payloads('screen')[0]!.ev as { oo: { askAnswer: unknown } }).oo.askAnswer).toEqual({
      answers: { Q: 'A' }
    })
  })

  it('사용자 메시지 커밋 — 응답의 메시지 id 를 돌려주고, 응답이 null 이면 null 이다', async () => {
    const h = setup()
    const turn = turnOf()
    const batch = { text: 'hi', createdAt: 5 }
    const first = h.sender.commitUserMessage!(turn, batch)
    expect(h.payloads('turn.commitUser')[0]).toMatchObject({ batch })
    h.requests[0]!.resolve({ id: 41, created: true })
    expect(await first).toBe(41)
    const second = h.sender.commitUserMessage!(turn, batch)
    h.requests[1]!.resolve(null)
    expect(await second).toBeNull()
  })

  it('턴 끝 — 끝 1건을 보내고 그 턴 상태를 버린다', () => {
    const h = setup()
    const turn = turnOf()
    h.sender.onTurnEvent(turn, delta('a'))
    h.sender.finalizeTurn!(turn)
    h.sender.finalizeTurn!(turn)
    expect(h.methods()).toEqual(['turn.begin', 'turn.event', 'turn.end'])
    // 시작한 적 없는 턴의 끝은 보내지 않는다.
    h.sender.finalizeTurn!(turnOf())
    expect(h.methods()).toHaveLength(3)
  })

  it('백그라운드 기록 — 응답 뒤에만 공개하고, 실패하면 공개하지 않는다', async () => {
    const h = setup()
    const committed = vi.fn()
    const event = { type: 'background.task', sessionId: 's' } as never
    h.sender.persistProviderEvent(event, committed)
    h.sender.persistProviderEvent(event, committed)
    await flush()
    expect(committed).not.toHaveBeenCalled()
    h.requests[0]!.resolve(true)
    await flush()
    expect(committed).toHaveBeenCalledOnce()
    h.requests[1]!.reject(new Error('gone'))
    await flush()
    expect(committed).toHaveBeenCalledOnce()
    // 사실은 세션 이벤트(`oo.backgroundFact`)로 간다(0362 D-019).
    expect(h.payloads('provider.event')).toEqual([
      backgroundSessionEvent(event as never),
      backgroundSessionEvent(event as never)
    ])
  })

  it('제공자 세션 잊기 — 그 세션 id 로 1건 보낸다', () => {
    const h = setup()
    h.sender.forgetProviderSession('native-3')
    expect(h.log).toEqual([['provider.forget', { sessionId: 'native-3' }]])
  })

  it('저장 실패 응답 — 그 턴만 취소 1·이후 그 턴의 저장 메시지 0', async () => {
    const h = setup()
    const bad = turnOf()
    const good = turnOf()
    h.sender.onTurnEvent(bad, delta('a'))
    h.sender.onTurnEvent(good, delta('a'))
    const [badKey, goodKey] = h.payloads('turn.begin').map((p) => p.turnKey as string)
    h.sender.onNotify('turn.persistFailed', { turnKey: badKey, message: 'disk full' })
    h.sender.onNotify('turn.persistFailed', { turnKey: badKey, message: 'again' })
    h.sender.onNotify('settings.patch', { turnKey: goodKey, message: 'ignored' })
    expect(h.failTurn.mock.calls).toEqual([[bad, 'disk full']])
    const before = h.log.length
    h.sender.onTurnEvent(bad, delta('b'))
    h.sender.persist(bad, delta('c'))
    bad.askPendingIds.push('q')
    bad.pendingAskAnswers.push({ toolUseId: 'q', answers: {} } as never)
    h.sender.flushAskAnswers(bad, bad.owner)
    expect(await h.sender.commitUserMessage!(bad, { text: 'x', createdAt: 1 })).toBeNull()
    h.sender.finalizeTurn!(bad)
    // 질문 답의 화면 중계 1건뿐이다 — 피어로 간 것은 0이다.
    expect(h.methods().slice(before)).toEqual(['screen'])
    h.sender.onTurnEvent(good, delta('b'))
    expect(h.payloads('turn.event').at(-1)!.turnKey).toBe(goodKey)
  })

  it('피어 포트 닫힘 — 활성 턴 둘을 각각 한 번 끝내고 기다리던 커밋은 실패한다 (AC44)', async () => {
    const h = setup()
    const first = turnOf()
    const second = turnOf()
    const done = turnOf()
    h.sender.onTurnEvent(first, delta('a'))
    h.sender.onTurnEvent(second, delta('a'))
    h.sender.onTurnEvent(done, delta('a'))
    h.sender.finalizeTurn!(done)
    const commit = h.sender.commitUserMessage!(first, { text: 'x', createdAt: 1 })
    const settled = vi.fn()
    void Promise.resolve(commit).then(settled, () => undefined)
    h.peerClosed()
    h.peerClosed()
    await expect(commit).rejects.toThrow('closed')
    expect(settled).not.toHaveBeenCalled()
    expect(h.failTurn.mock.calls).toEqual([
      [first, PERSIST_PEER_LOST],
      [second, PERSIST_PEER_LOST]
    ])
    const before = h.log.length
    h.sender.onTurnEvent(first, delta('b'))
    expect(h.log.length).toBe(before)
  })

  it('산출물 참조 이벤트 — 확인을 기다리고, 같은 턴의 뒤 중계는 그 뒤로 줄을 선다', async () => {
    const h = setup()
    const turn = turnOf()
    const other = turnOf()
    const captured = {
      type: 'output.captured',
      sessionId: 's',
      artifact: { id: 'from-adapter' }
    } as unknown as NormalizedEvent
    h.sender.onTurnEvent(turn, captured)
    h.sender.relay(turn, captured)
    const ev3 = delta('after')
    h.sender.onTurnEvent(turn, ev3)
    h.sender.relay(turn, ev3)
    // 다른 턴은 기다리지 않는다.
    const ev4 = delta('other')
    h.sender.onTurnEvent(other, ev4)
    h.sender.relay(other, ev4)
    expect(h.payloads('screen').map((p) => p.ev)).toEqual([chunk('other')])
    h.requests[0]!.resolve({ id: 'confirmed' })
    await flush()
    // 산출물 참조는 확인된 값으로 바뀌어 `artifact.published` 로 나가고, 뒤 중계는 그 뒤에 선다.
    expect(h.payloads('screen').map((p) => p.ev)).toEqual([
      chunk('other'),
      { type: 'artifact.published', sessionId: 's', oo: { artifact: { id: 'confirmed' } } },
      chunk('after')
    ])
    // 확인이 없으면 어댑터가 준 참조를 지운 채 중계한다.
    const next = { ...captured, artifact: { id: 'from-adapter' } } as unknown as NormalizedEvent
    h.sender.onTurnEvent(turn, next)
    h.sender.relay(turn, next)
    h.requests[1]!.resolve(null)
    await flush()
    const last = h.payloads('screen').at(-1)!.ev as { type: string; oo?: Record<string, unknown> }
    expect(last.type).toBe('artifact.published')
    expect(last.oo?.artifact).toBeUndefined()
  })

  it('게시 영수증이 붙은 도구 완료는 확인을 기다리고, 같은 턴의 뒤 중계는 그 뒤로 줄을 선다 (D-049)', async () => {
    const h = setup()
    const turn = turnOf()
    const receipt = JSON.stringify({
      type: `${PRODUCT_SLUG}.artifact.published`,
      version: 1,
      publicationId: 'pub-1'
    })
    const ev = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 't',
      result: receipt,
      isError: false
    } as unknown as NormalizedEvent
    h.sender.onTurnEvent(turn, ev)
    h.sender.relay(turn, ev)
    const ev5 = delta('after')
    h.sender.onTurnEvent(turn, ev5)
    h.sender.relay(turn, ev5)
    expect(h.requests).toHaveLength(1)
    expect(h.payloads('screen')).toEqual([])
    h.requests[0]!.resolve({ id: 'confirmed' })
    await flush()
    expect(h.payloads('screen').map((p) => p.ev)).toEqual([
      {
        type: 'session.tool',
        sessionId: 's',
        acp: expect.objectContaining({ sessionUpdate: 'tool_call_update', toolCallId: 't' }),
        oo: { messageKey: 'a:1', artifact: { id: 'confirmed' } }
      },
      chunk('after')
    ])
  })

  it('같은 턴의 두 산출물 확인 응답이 역순으로 와도 확인 전 참조를 중계하지 않는다', async () => {
    const h = setup()
    const turn = turnOf()
    for (const id of ['first', 'second']) {
      const captured = {
        type: 'output.captured',
        sessionId: 's',
        artifact: { id }
      } as unknown as NormalizedEvent
      h.sender.onTurnEvent(turn, captured)
      h.sender.relay(turn, captured)
    }
    const after = delta('after')
    h.sender.onTurnEvent(turn, after)
    h.sender.relay(turn, after)
    h.requests[1]!.resolve({ id: 'confirmed-second' })
    await flush()
    expect(h.payloads('screen')).toEqual([])
    h.requests[0]!.reject(new Error('first failed'))
    await flush()
    expect(h.payloads('screen').map((p) => p.ev)).toEqual([
      { type: 'artifact.published', sessionId: 's', oo: {} },
      { type: 'artifact.published', sessionId: 's', oo: { artifact: { id: 'confirmed-second' } } },
      chunk('after')
    ])
  })

  it('게시 영수증이 없는 도구 완료는 기다리지 않고 어댑터가 준 참조를 지운다', () => {
    const h = setup()
    const turn = turnOf()
    const ev = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 't',
      result: 'plain',
      isError: false,
      artifact: { id: 'from-adapter' }
    } as unknown as NormalizedEvent
    h.sender.onTurnEvent(turn, ev)
    expect(h.requests).toEqual([])
    expect(ev).not.toHaveProperty('artifact')
    expect(h.payloads('turn.event')[0]!.event).not.toHaveProperty('artifact')
  })
})

describe('0326 message identity', () => {
  it('k5/k23/k24 changes the key only after a successful new commit', async () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const batch = { text: 'new input', createdAt: 5, messageKey: 'u:new' }
    const emitDelta = (text: string): void => {
      const event = delta(text)
      h.sender.onTurnEvent(turn, event)
      h.sender.relay(turn, event)
    }

    emitDelta('first')
    const created = h.sender.commitUserMessage!(turn, batch)
    expect(h.payloads('turn.commitUser')[0]!.turnKey).toBe(h.payloads('turn.begin')[0]!.turnKey)
    emitDelta('before reply')
    h.requests[0]!.resolve({ id: 4, created: true })
    expect(await created).toBe(4)
    emitDelta('after new commit')

    const replayed = h.sender.commitUserMessage!(turn, batch)
    h.requests[1]!.resolve({ id: 4, created: false })
    expect(await replayed).toBe(4)
    const error: NormalizedEvent = {
      type: 'error',
      sessionId: 's',
      error: { category: 'stream_error', message: 'interrupted', retryable: false }
    }
    h.sender.onTurnEvent(turn, error)
    h.sender.relay(turn, error)

    const missing = h.sender.commitUserMessage!(turn, batch)
    h.requests[2]!.resolve(null)
    expect(await missing).toBeNull()
    emitDelta('after null')

    const rejected = h.sender.commitUserMessage!(turn, batch)
    h.requests[3]!.reject(new Error('closed'))
    await expect(rejected).rejects.toThrow('closed')
    emitDelta('after rejection')

    const peerEvents = h.payloads('turn.event').map(({ event }) => event as SessionEvent)
    expect(
      peerEvents.map((event) => (event.oo as { messageKey?: string } | undefined)?.messageKey)
    ).toEqual(['a:1', 'a:1', 'a:2', 'a:2', 'a:2'])
    expect(
      h.payloads('screen').map(({ ev }) => (ev as { oo?: { messageKey?: string } }).oo?.messageKey)
    ).toEqual(['a:1', 'a:1', 'a:2', 'a:2', 'a:2', 'a:2'])
  })

  it.each(['artifact-first', 'commit-first'] as const)(
    'k25 keeps question answers and the commit in stream order (%s)',
    async (order) => {
      const h = setup()
      const turn = turnOf({
        dbSessionId: 's',
        askPendingIds: ['question'],
        pendingAskAnswers: [{ toolUseId: 'question', answers: { Question: 'yes' } }]
      })
      const emit = (event: NormalizedEvent): void => {
        h.sender.onTurnEvent(turn, event)
        h.sender.relay(turn, event)
      }
      emit({
        type: 'tool.call.completed',
        sessionId: 's',
        toolRunId: 'publication',
        result: JSON.stringify({
          type: `${PRODUCT_SLUG}.artifact.published`,
          version: 1,
          publicationId: 'pub-1'
        }),
        isError: false
      })
      emit({
        type: 'tool.call.started',
        sessionId: 's',
        toolRunId: 'question',
        toolName: 'AskUserQuestion',
        args: {}
      })
      h.sender.flushAskAnswers(turn, turn.owner)
      const batch = { text: 'steer', createdAt: 5, messageKey: 'u:steer' }
      const commit = Promise.resolve(h.sender.commitUserMessage!(turn, batch)).then((id) => {
        h.sender.relay(turn, {
          type: 'message.committed',
          sessionId: 's',
          messageKey: batch.messageKey,
          ids: ['steer'],
          messageId: id!,
          text: batch.text,
          createdAt: batch.createdAt
        })
        emit(delta('after'))
      })

      if (order === 'artifact-first') {
        h.requests[0]!.resolve(null)
        await flush()
        h.requests[1]!.resolve({ id: 4, created: true })
        await commit
      } else {
        h.requests[1]!.resolve({ id: 4, created: true })
        await commit
        expect(h.payloads('screen')).toHaveLength(0)
        h.requests[0]!.resolve(null)
        await flush()
      }

      expect(h.payloads('turn.askAnswers')[0]?.answers).toMatchObject([{ messageKey: 'a:1' }])
      expect(h.payloads('screen').map(({ ev }) => viewOf(ev))).toMatchObject([
        { type: 'session.tool', toolCallId: 'publication', messageKey: 'a:1' },
        { type: 'session.tool', toolCallId: 'question', messageKey: 'a:1' },
        {
          type: 'session.tool',
          toolCallId: 'question',
          messageKey: 'a:1',
          messageKeySource: 'owner'
        },
        { type: 'prompt.accepted', messageKey: 'u:steer' },
        { type: 'session.message', messageKey: 'a:2' }
      ])
    }
  )

  // VP-03 exact coordinate test names
  it('part 를 만드는 8종에 원 소유 번호를 붙여 저장과 화면에 같이 보낸다', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const emit = (ev: NormalizedEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    const events: NormalizedEvent[] = [
      { type: 'message.reasoning', sessionId: 's', text: 'r' },
      { type: 'message.completed', sessionId: 's', message: { text: 't' } },
      { type: 'tool.call.started', sessionId: 's', toolRunId: 't1', toolName: 'Read', args: {} },
      {
        type: 'tool.call.completed',
        sessionId: 's',
        toolRunId: 't1',
        result: 'ok',
        isError: false
      },
      {
        type: 'response.boundary',
        sessionId: 's',
        boundary: { id: 'b1', phase: 'begin', kind: 'work' }
      } as NormalizedEvent,
      {
        type: 'subagent.task',
        sessionId: 's',
        toolUseId: 'sub1',
        phase: 'settled',
        background: true,
        status: 'completed'
      } as NormalizedEvent,
      {
        type: 'session.compacted',
        sessionId: 's',
        trigger: 'auto',
        preTokens: 100
      } as NormalizedEvent,
      {
        type: 'error',
        sessionId: 's',
        error: { category: 'stream_error', message: 'e', retryable: false }
      }
    ]
    for (const ev of events) emit(ev)
    const peerEvs = h
      .payloads('turn.event')
      .map((p) => p.event as SessionEvent)
      .filter((e) => e.type !== 'session.state' || e.oo?.error !== undefined)
    const screenEvs = h.payloads('screen').map((p) => viewOf(p.ev))
    expect(peerEvs.length).toBeGreaterThanOrEqual(7)
    expect(screenEvs.map((e) => e.type)).toEqual(
      expect.arrayContaining([
        'session.message',
        'session.tool',
        'session.task',
        'session.compaction',
        'session.state'
      ])
    )
    for (const peer of peerEvs) {
      expect((peer.oo as { messageKey?: string } | undefined)?.messageKey).toBe('a:1')
    }
    // 상태 갱신(`state_update`)은 메시지 묶음이 아니다 — 나머지 화면 이벤트는 모두 같은 번호다.
    for (const screen of screenEvs.filter((e) => e.update !== 'state_update')) {
      expect(screen.messageKey).toBe('a:1')
    }
  })

  it('확인을 기다리는 산출물 이벤트 뒤 줄 선 중계와 질문 답도 찍힌 번호와 순서를 지킨다', async () => {
    const h = setup()
    const turn = turnOf({
      dbSessionId: 's',
      askPendingIds: ['q1'],
      pendingAskAnswers: [{ toolUseId: 'q1', answers: { q: 'yes' } }]
    })
    const emit = (ev: NormalizedEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    emit({ type: 'tool.call.started', sessionId: 's', toolRunId: 'y', toolName: 'Write', args: {} })
    emit({
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'y',
      result: JSON.stringify({
        type: `${PRODUCT_SLUG}.artifact.published`,
        version: 1,
        publicationId: 'pub-y'
      }),
      isError: false
    })
    emit({
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 'q1',
      toolName: 'AskUserQuestion',
      args: {}
    })
    h.sender.flushAskAnswers(turn, turn.owner)
    expect(h.payloads('screen')).toHaveLength(1)
    h.requests[0]!.resolve({ publicationId: 'pub-y' })
    await flush()
    expect(h.payloads('screen').map((p) => viewOf(p.ev))).toMatchObject([
      { type: 'session.tool', toolCallId: 'y', messageKey: 'a:1' },
      { type: 'session.tool', toolCallId: 'y', messageKey: 'a:1' },
      { type: 'session.tool', toolCallId: 'q1', messageKey: 'a:1' },
      { type: 'session.tool', toolCallId: 'q1', messageKey: 'a:1', messageKeySource: 'owner' }
    ])
  })

  it('질문 답의 도구 완료는 화면 이벤트와 답마다 질문 호출의 번호를 싣는다', async () => {
    const h = setup()
    const turn = turnOf({
      dbSessionId: 's',
      askPendingIds: ['q-orig'],
      pendingAskAnswers: [{ toolUseId: 'q-orig', answers: { a: '1' } }]
    })
    h.sender.onTurnEvent(turn, {
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 'q-orig',
      toolName: 'AskUserQuestion',
      args: {}
    })
    h.sender.onTurnEvent(turn, { type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    h.sender.onTurnEvent(turn, delta('next'))
    h.sender.flushAskAnswers(turn, turn.owner)
    const askPayload = h.payloads('turn.askAnswers')[0] as {
      answers: Array<{ messageKey?: string }>
    }
    expect(askPayload.answers[0]?.messageKey).toBe('a:1')
    expect(viewOf(h.payloads('screen')[0]?.ev)).toMatchObject({
      type: 'session.tool',
      toolCallId: 'q-orig',
      messageKey: 'a:1',
      messageKeySource: 'owner'
    })
  })

  it('같은 번호의 완료 이벤트는 번호가 바뀐 첫 delta 보다 먼저 중계된다', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const emit = (ev: NormalizedEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    emit(delta('part-a'))
    emit({ type: 'message.completed', sessionId: 's', message: { text: 'part-a' } })
    emit({ type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    emit(delta('part-b'))
    const screen = h.payloads('screen').map((p) => viewOf(p.ev))
    const idxCompleted = screen.findIndex(
      (e) => e.update === 'agent_message' && e.messageKey === 'a:1'
    )
    const idxNextDelta = screen.findIndex(
      (e) => e.update === 'agent_message_chunk' && e.messageKey === 'a:2'
    )
    expect(idxCompleted).toBeGreaterThan(-1)
    expect(idxNextDelta).toBeGreaterThan(idxCompleted)
  })

  it('커밋 통지는 확인 대기 줄 뒤에 서고 두 응답 순서에서 창 순서가 같다', async () => {
    for (const order of ['artifact-first', 'commit-first'] as const) {
      const h = setup()
      const turn = turnOf({
        dbSessionId: 's',
        askPendingIds: ['q'],
        pendingAskAnswers: [{ toolUseId: 'q', answers: { Q: 'ok' } }]
      })
      const emit = (ev: NormalizedEvent): void => {
        h.sender.onTurnEvent(turn, ev)
        h.sender.relay(turn, ev)
      }
      emit({
        type: 'tool.call.completed',
        sessionId: 's',
        toolRunId: 'pub',
        result: JSON.stringify({
          type: `${PRODUCT_SLUG}.artifact.published`,
          version: 1,
          publicationId: 'p1'
        }),
        isError: false
      })
      emit({
        type: 'tool.call.started',
        sessionId: 's',
        toolRunId: 'q',
        toolName: 'AskUserQuestion',
        args: {}
      })
      h.sender.flushAskAnswers(turn, turn.owner)
      const commit = Promise.resolve(
        h.sender.commitUserMessage!(turn, { text: 'steer', createdAt: 2, messageKey: 'u:s1' })
      ).then((id) => {
        h.sender.relay(turn, {
          type: 'message.committed',
          sessionId: 's',
          messageKey: 'u:s1',
          ids: ['s1'],
          messageId: id!,
          text: 'steer',
          createdAt: 2
        })
        emit({ type: 'message.completed', sessionId: 's', message: { text: 'B' } })
      })
      if (order === 'artifact-first') {
        h.requests[0]!.resolve(null)
        await flush()
        h.requests[1]!.resolve({ id: 2, created: true })
        await commit
      } else {
        h.requests[1]!.resolve({ id: 2, created: true })
        await commit
        h.requests[0]!.resolve(null)
        await flush()
      }
      // 커밋 뒤의 응답 조각은 새 번호(a:2)다 — 사용자 메시지 커밋이 번호를 바꾼다(k5).
      expect(h.payloads('screen').map((p) => viewOf(p.ev))).toEqual([
        { type: 'session.tool', update: 'tool_call_update', toolCallId: 'pub', messageKey: 'a:1' },
        { type: 'session.tool', update: 'tool_call_update', toolCallId: 'q', messageKey: 'a:1' },
        { type: 'session.tool', toolCallId: 'q', messageKey: 'a:1', messageKeySource: 'owner' },
        { type: 'prompt.accepted', messageKey: 'u:s1' },
        { type: 'session.message', update: 'agent_message', messageKey: 'a:2' }
      ])
    }
    // Empty queue sends message.committed immediately
    const hEmpty = setup()
    const turnEmpty = turnOf({ dbSessionId: 's' })
    hEmpty.sender.relay(turnEmpty, {
      type: 'message.committed',
      sessionId: 's',
      messageKey: 'u:direct',
      ids: ['direct'],
      messageId: 1,
      text: 'hi',
      createdAt: 1
    })
    expect(hEmpty.payloads('screen')).toHaveLength(1)
  })

  // VP-04 explicit branch symbol tests: k1~k4, k6~k8, k12~k18, k20, k22
  it('k1 stamps each of the 8 part-producing event kinds and keeps the same key in one turn', () => {
    const kinds: NormalizedEvent[] = [
      { type: 'message.completed', sessionId: 's', message: { text: 'hi' } },
      { type: 'message.reasoning', sessionId: 's', text: 'r' },
      { type: 'tool.call.started', sessionId: 's', toolRunId: 'c1', toolName: 'Read', args: {} },
      {
        type: 'tool.call.completed',
        sessionId: 's',
        toolRunId: 'c1',
        result: 'ok',
        isError: false
      },
      {
        type: 'response.boundary',
        sessionId: 's',
        boundary: { id: 'rb1', phase: 'begin', kind: 'work' }
      } as NormalizedEvent,
      {
        type: 'subagent.task',
        sessionId: 's',
        toolUseId: 'st1',
        phase: 'settled',
        background: true,
        status: 'completed'
      } as NormalizedEvent,
      {
        type: 'session.compacted',
        sessionId: 's',
        trigger: 'auto',
        preTokens: 1
      } as NormalizedEvent,
      {
        type: 'error',
        sessionId: 's',
        error: { category: 'stream_error', message: 'err', retryable: false }
      }
    ]
    for (const first of kinds) {
      const h = setup()
      const turn = turnOf({ dbSessionId: 's' })
      const sent = [first, ...kinds].map((ev) => structuredClone(ev))
      for (const ev of sent) h.sender.onTurnEvent(turn, ev)
      const keys = sent.map((ev) => (ev as { messageKey?: string }).messageKey)
      expect(keys, first.type).toEqual(Array(1 + kinds.length).fill('a:1'))
      const peerKeys = h
        .payloads('turn.event')
        .map((p) => p.event as SessionEvent)
        .filter((e) => e.type !== 'session.state' || e.oo?.error !== undefined)
        .map((e) => (e.oo as { messageKey?: string } | undefined)?.messageKey)
      expect(peerKeys.length).toBeGreaterThanOrEqual(7)
      expect(peerKeys.every((k) => k === 'a:1')).toBe(true)
    }
  })

  it('k2 does not stamp non-part non-delta events', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const nonStamped: NormalizedEvent[] = [
      { type: 'telemetry', sessionId: 's' } as NormalizedEvent,
      { type: 'session.updated', sessionId: 's' } as NormalizedEvent,
      {
        type: 'permission.requested',
        sessionId: 's',
        requestId: 'p1',
        toolName: 'Bash',
        args: {}
      } as unknown as NormalizedEvent,
      { type: 'output.captured', sessionId: 's', toolRunId: 't1', output: {} } as NormalizedEvent
    ]
    for (const ev of nonStamped) h.sender.onTurnEvent(turn, ev)
    for (const ev of nonStamped) {
      expect((ev as { messageKey?: string }).messageKey).toBeUndefined()
    }
  })

  it('k3 issues independent keys for two concurrent turns', () => {
    const h = setup()
    const t1 = turnOf({ dbSessionId: 's1' })
    const t2 = turnOf({ dbSessionId: 's2' })
    const e1: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's1',
      message: { text: '1' }
    }
    const e2: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's2',
      message: { text: '2' }
    }
    h.sender.onTurnEvent(t1, e1)
    h.sender.onTurnEvent(t2, e2)
    expect(e1.messageKey).toBe('a:1')
    expect(e2.messageKey).toBe('a:2')
  })

  it('k4 preserves the stamped key across confirmation-queued artifact event and queued relays', async () => {
    const turn = turnOf({ dbSessionId: 's' })
    const artEv: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'art',
      result: JSON.stringify({
        type: `${PRODUCT_SLUG}.artifact.published`,
        version: 1,
        publicationId: 'p'
      }),
      isError: false
    }
    const followEv: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: 'after' }
    }
    const nested = delta('arrived during drain')
    // 산출물 확인이 풀려 줄이 내려갈 때(화면 첫 도구 완료) 그 사이에 새 델타가 도착한다.
    let arrived = false
    const h = setup((ev) => {
      if (!arrived && viewOf(ev).toolCallId === 'art') {
        arrived = true
        h.sender.onTurnEvent(turn, nested)
        h.sender.relay(turn, nested)
      }
    })
    h.sender.onTurnEvent(turn, artEv)
    h.sender.relay(turn, artEv)
    h.sender.onTurnEvent(turn, followEv)
    h.sender.relay(turn, followEv)
    h.requests[0]!.resolve(null)
    await flush()
    expect(h.payloads('screen').map((entry) => viewOf(entry.ev))).toEqual([
      { type: 'session.tool', update: 'tool_call_update', toolCallId: 'art', messageKey: 'a:1' },
      { type: 'session.message', update: 'agent_message', messageKey: 'a:1' },
      { type: 'session.message', update: 'agent_message_chunk', messageKey: 'a:1' }
    ])
  })

  it('drops queued relays if the turn fails while artifact confirmation is pending', async () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'art',
      result: JSON.stringify({
        type: `${PRODUCT_SLUG}.artifact.published`,
        version: 1,
        publicationId: 'p'
      }),
      isError: false
    })
    h.sender.relay(turn, delta('before failure'))
    h.sender.onNotify('turn.persistFailed', {
      turnKey: h.payloads('turn.begin')[0]!.turnKey,
      message: 'disk full'
    })
    h.sender.relay(turn, delta('after failure'))
    h.requests[0]!.resolve(null)
    await flush()
    expect(h.payloads('screen')).toEqual([])
  })

  it('k6 clears messageKey after telemetry', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const e1: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: '1' }
    }
    const e2: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: '2' }
    }
    h.sender.onTurnEvent(turn, e1)
    h.sender.onTurnEvent(turn, { type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    h.sender.onTurnEvent(turn, e2)
    expect(e1.messageKey).toBe('a:1')
    expect(e2.messageKey).toBe('a:2')
  })

  it('k7 creates fresh state and new key after finalizeTurn', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const e1: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: '1' }
    }
    const e2: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: '2' }
    }
    h.sender.onTurnEvent(turn, e1)
    h.sender.finalizeTurn!(turn)
    h.sender.onTurnEvent(turn, e2)
    expect(e1.messageKey).toBe('a:1')
    expect(e2.messageKey).toBe('a:2')
  })

  it('k8 stamps ask answers with call owner key or current key when not in callKeys', () => {
    const h = setup()
    const turn = turnOf({
      dbSessionId: 's',
      askPendingIds: ['q-unseen'],
      pendingAskAnswers: [{ toolUseId: 'q-unseen', answers: { x: '1' } }]
    })
    h.sender.onTurnEvent(turn, delta('hello'))
    h.sender.flushAskAnswers(turn, turn.owner)
    const askPayload = h.payloads('turn.askAnswers')[0] as {
      answers: Array<{ messageKey?: string }>
    }
    expect(askPayload.answers[0]?.messageKey).toBe('a:1')
    expect(viewOf(h.payloads('screen')[0]?.ev)).toEqual({
      type: 'session.tool',
      toolCallId: 'q-unseen',
      messageKey: 'a:1'
    })
  })

  it('k12 attaches late tool.call.completed after B opens back to A callKeys owner', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, {
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 'x',
      toolName: 'Bash',
      args: {}
    })
    h.sender.onTurnEvent(turn, { type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    const bEv: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: 'B' }
    }
    h.sender.onTurnEvent(turn, bEv)
    const lateX: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'x',
      result: 'done',
      isError: false
    }
    h.sender.onTurnEvent(turn, lateX)
    expect(bEv.messageKey).toBe('a:2')
    expect(lateX.messageKey).toBe('a:1')
    expect(lateX.messageKeySource).toBe('owner')
  })

  it('k13 attaches response.boundary end to begin messageKey even across a user commit', async () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const beginEv = {
      type: 'response.boundary',
      sessionId: 's',
      boundary: { id: 'rb-1', phase: 'begin', kind: 'work' }
    } as NormalizedEvent
    h.sender.onTurnEvent(turn, beginEv)
    const commit = h.sender.commitUserMessage!(turn, { text: 'u', createdAt: 1, messageKey: 'u:1' })
    h.requests[0]!.resolve({ id: 1, created: true })
    await commit
    const endEv = {
      type: 'response.boundary',
      sessionId: 's',
      boundary: { id: 'rb-1', phase: 'end', outcome: 'ended' }
    } as NormalizedEvent
    h.sender.onTurnEvent(turn, endEv)
    expect((beginEv as { messageKey?: string }).messageKey).toBe('a:1')
    expect((endEv as { messageKey?: string }).messageKey).toBe('a:1')
    expect((endEv as { messageKeySource?: string }).messageKeySource).toBe('owner')
  })

  it('k14 preserves an existing messageKey on an incoming event', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const preset: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: 'preset' },
      messageKey: 'a:preset'
    }
    h.sender.onTurnEvent(turn, preset)
    expect(preset.messageKey).toBe('a:preset')
  })

  it('k15 queues ask answer relay behind pending artifact confirmation in peer order', async () => {
    const h = setup()
    const turn = turnOf({
      dbSessionId: 's',
      askPendingIds: ['q15'],
      pendingAskAnswers: [{ toolUseId: 'q15', answers: { ok: '1' } }]
    })
    const art: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'art15',
      result: JSON.stringify({
        type: `${PRODUCT_SLUG}.artifact.published`,
        version: 1,
        publicationId: 'p15'
      }),
      isError: false
    }
    h.sender.onTurnEvent(turn, art)
    h.sender.relay(turn, art)
    h.sender.flushAskAnswers(turn, turn.owner)
    expect(h.payloads('screen')).toHaveLength(0)
    h.requests[0]!.resolve(null)
    await flush()
    expect(h.payloads('screen').map((p) => viewOf(p.ev).toolCallId)).toEqual(['art15', 'q15'])
  })

  it('k16 stamps tool.call.completed with unknown toolRunId using current messageKey without owner source', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const ev: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'unknown-call',
      result: 'ok',
      isError: false
    }
    const replay = structuredClone(ev)
    h.sender.onTurnEvent(turn, ev)
    expect(ev.messageKey).toBe('a:1')
    expect(ev.messageKeySource).toBeUndefined()
    h.sender.onTurnEvent(turn, { type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    h.sender.onTurnEvent(turn, replay)
    expect(replay.messageKey).toBe('a:2')
    expect(replay.messageKeySource).toBeUndefined()
  })

  it('k17 keeps first callKeys owner on duplicate tool.call.started after B opens', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, {
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 'dup',
      toolName: 'Bash',
      args: {}
    })
    h.sender.onTurnEvent(turn, { type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    h.sender.onTurnEvent(turn, {
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 'dup',
      toolName: 'Bash',
      args: { retry: true }
    })
    const res: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'dup',
      result: 'ok',
      isError: false
    }
    h.sender.onTurnEvent(turn, res)
    expect(res.messageKey).toBe('a:1')
    expect(res.messageKeySource).toBe('owner')
  })

  it('k18 stamps first text delta with a new key reused by message.completed and resets after telemetry', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const d1 = delta('a')
    const c1: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's',
      message: { text: 'a' }
    }
    const d2 = delta('b')
    h.sender.onTurnEvent(turn, d1)
    h.sender.onTurnEvent(turn, c1)
    h.sender.onTurnEvent(turn, { type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    h.sender.onTurnEvent(turn, d2)
    expect((d1 as { messageKey?: string }).messageKey).toBe('a:1')
    expect((c1 as { messageKey?: string }).messageKey).toBe('a:1')
    expect((d2 as { messageKey?: string }).messageKey).toBe('a:2')
  })

  it.each(['message.delta', 'message.reasoning.delta'] as const)(
    'preserves a preset %s key and stamps unkeyed deltas with the current message',
    (type) => {
      const h = setup()
      const turn = turnOf({ dbSessionId: 's' })
      const preset = { type, sessionId: 's', delta: { text: 'first' }, messageKey: 'a:upstream' }
      const local: NormalizedEvent = { type, sessionId: 's', delta: { text: 'second' } }
      const done: NormalizedEvent = {
        type: 'message.completed',
        sessionId: 's',
        message: { text: 'third' }
      }
      for (const ev of [preset, local, done]) h.sender.onTurnEvent(turn, ev)
      expect(
        h
          .payloads('turn.event')
          .map(({ event }) => (event as { oo?: { messageKey?: string } }).oo?.messageKey)
      ).toEqual(['a:upstream', 'a:1', 'a:1'])
      expect(done.messageKeySource).toBeUndefined()
    }
  )

  it('k20 sets messageKeySource=owner only for callKeys/boundaryKeys hits and preserves preset source', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, {
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 't-hit',
      toolName: 'Read',
      args: {}
    })
    const hit: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 't-hit',
      result: '1',
      isError: false
    }
    const miss: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 't-miss',
      result: '2',
      isError: false
    }
    const preset: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 't-hit',
      result: '3',
      isError: false,
      messageKey: 'a:fixed'
    }
    h.sender.onTurnEvent(turn, hit)
    h.sender.onTurnEvent(turn, miss)
    h.sender.onTurnEvent(turn, preset)
    expect(hit.messageKeySource).toBe('owner')
    expect(miss.messageKeySource).toBeUndefined()
    expect(preset.messageKey).toBe('a:fixed')
    expect(preset.messageKeySource).toBeUndefined()
  })

  it('k22 relays A completion before B first delta and handles aborted A without completion', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const emit = (ev: NormalizedEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    emit(delta('a'))
    emit({ type: 'message.completed', sessionId: 's', message: { text: 'a' } })
    emit({ type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    emit(delta('b-aborted'))
    emit({ type: 'telemetry', sessionId: 's' } as NormalizedEvent)
    emit(delta('c'))
    // 사용량 갱신이 없는 telemetry 는 화면 이벤트를 내지 않는다 — 키 경계만 세션 이벤트의 묶음 키로 남는다.
    expect(h.payloads('screen').map((p) => viewOf(p.ev))).toEqual([
      { type: 'session.message', update: 'agent_message_chunk', messageKey: 'a:1' },
      { type: 'session.message', update: 'agent_message', messageKey: 'a:1' },
      { type: 'session.message', update: 'agent_message_chunk', messageKey: 'a:2' },
      { type: 'session.message', update: 'agent_message_chunk', messageKey: 'a:3' }
    ])
  })
})

it.each(['lost-reply', 'rejected', 'mismatch'] as const)(
  'uses one occurrence until the canonical failure receipt or a single storage failure (%s)',
  async (outcome) => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const occurrence = {
      failureId: 'failure-fixed',
      occurredAt: 15,
      ownerUserMessageKey: 'u:question'
    }
    const event = {
      type: 'error',
      sessionId: 's',
      error: { category: 'stream_error', message: 'error', retryable: true }
    } as const
    const acknowledged = h.sender.commitFailure!(turn, event, occurrence)
    const payload = h.requests[0].payload as {
      event: SessionEvent<'session.state'>
    }
    const failure = payload.event.oo!.failure!
    expect(failure).toEqual({ ...occurrence, assistantMessageKey: 'a:1' })
    expect(h.payloads('screen')).toEqual([])
    if (outcome === 'lost-reply') {
      h.requests[0].reject(new Error('reply lost after commit'))
      await flush()
      expect(h.requests[1].payload).toEqual(h.requests[0].payload)
      h.requests[1].resolve(failure)
      expect(await acknowledged).toEqual(failure)
      expect(h.failTurn).not.toHaveBeenCalled()
    } else {
      h.requests[0].resolve(outcome === 'rejected' ? null : { ...failure, occurredAt: 16 })
      expect(await acknowledged).toBeNull()
      h.sender.onNotify('turn.persistFailed', { turnKey: 'turn_1', message: 'disk' })
      expect(h.failTurn).toHaveBeenCalledTimes(1)
      expect(h.payloads('screen')).toEqual([])
    }
  }
)

it('keeps the two session receipts and outbound event order independent during an artifact ACK', async () => {
  const h = setup()
  const turns = [turnOf({ dbSessionId: 'A' }), turnOf({ dbSessionId: 'B' })]
  const prior: NormalizedEvent = {
    type: 'output.captured',
    sessionId: 'A',
    artifact: { publicationId: 'pub-a' }
  } as NormalizedEvent
  h.sender.onTurnEvent(turns[0], prior)
  h.sender.relay(turns[0], prior)
  const commits = turns.map(async (turn) => {
    const sessionId = turn.dbSessionId!
    const ev = {
      type: 'error',
      sessionId,
      error: { category: 'stream_error', message: 'same', retryable: true }
    } as const
    const failure = await h.sender.commitFailure!(turn, ev, {
      failureId: 'failure-' + sessionId,
      ownerUserMessageKey: 'u:same',
      occurredAt: 12
    })
    expect(failure).toBeTruthy()
    h.sender.relay(turn, { ...ev, messageKey: failure!.assistantMessageKey, failure: failure! })
  })
  for (const index of [2, 1]) {
    const request = h.requests[index]
    const { event } = request.payload as { event: SessionEvent<'session.state'> }
    request.resolve(event.oo!.failure)
  }
  await Promise.all(commits)
  expect(h.payloads('screen').map((p) => p.ev)).toMatchObject([
    { sessionId: 'B', oo: { failure: { failureId: 'failure-B' } } }
  ])
  h.requests[0].resolve(null)
  await flush()
  expect(h.payloads('screen').map((p) => p.ev)).toMatchObject([
    { sessionId: 'B', oo: { failure: { failureId: 'failure-B' } } },
    { sessionId: 'A', type: 'artifact.published' },
    { sessionId: 'A', oo: { failure: { failureId: 'failure-A' } } }
  ])
})

describe('0359 MD-02 세션 이벤트 송신 (§10-C S1~S11)', () => {
  it('S6·S7: cancelled 에만 oo.isError 를 싣고, failed·completed 에는 싣지 않으며 askAnswer 와 원천 키·하위 세션을 보존한다', () => {
    const takenQueue: AcpTaken[][] = []
    const h = setup(undefined, () => takenQueue.shift() ?? [])
    const turn = turnOf({
      dbSessionId: 's-main',
      askResolved: new Map([
        ['ask-1', { toolUseId: 'ask-1', answers: { Q: 'A' }, response: 'note' }],
        ['ask-2', { toolUseId: 'ask-2', answers: { Q2: 'B' } }]
      ])
    })

    // 1) cancelled + isError: true
    const cancelErr: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's-main',
      toolRunId: 't-ce',
      result: 'denied',
      isError: true
    }
    takenQueue.push([
      {
        notification: {
          sessionId: 'subagent:p1',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 't-ce', status: 'cancelled' }
        },
        source: cancelErr
      }
    ])
    h.sender.onTurnEvent(turn, cancelErr)

    // 2) cancelled + isError: false
    const cancelOk: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's-main',
      toolRunId: 't-co',
      result: 'skipped',
      isError: false
    }
    takenQueue.push([
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 't-co', status: 'cancelled' }
        },
        source: cancelOk
      }
    ])
    h.sender.onTurnEvent(turn, cancelOk)

    // 3) failed + isError: true -> oo.isError 없어야 함(M5 킬)
    const failedEv: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's-main',
      toolRunId: 't-f',
      result: 'err',
      isError: true
    }
    takenQueue.push([
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 't-f', status: 'failed' }
        },
        source: failedEv
      }
    ])
    h.sender.onTurnEvent(turn, failedEv)

    // 4) askResolved (response 있음 + 없음)
    const ask1: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's-main',
      toolRunId: 'ask-1',
      result: '',
      isError: false
    }
    const ask2: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's-main',
      toolRunId: 'ask-2',
      result: '',
      isError: false
    }
    takenQueue.push([
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 'ask-1', status: 'completed' }
        },
        source: ask1
      }
    ])
    h.sender.onTurnEvent(turn, ask1)
    takenQueue.push([
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 'ask-2', status: 'completed' }
        },
        source: ask2
      }
    ])
    h.sender.onTurnEvent(turn, ask2)

    // 5) 짝 없는 state_update -> oo 필드 없음
    const tel: NormalizedEvent = { type: 'telemetry', sessionId: 's-main' } as NormalizedEvent
    takenQueue.push([
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
        }
      }
    ])
    h.sender.onTurnEvent(turn, tel)

    // 6) 원천 없는 tool_call_update(배경 작업) + 비그룹 session.info
    const infoSrc: NormalizedEvent = {
      type: 'session.updated',
      sessionId: 's-main',
      patch: {}
    } as NormalizedEvent
    takenQueue.push([
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'session_info_update', title: 't' }
        },
        source: infoSrc
      },
      {
        notification: {
          sessionId: 's-main',
          update: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'task:bg-1',
            status: 'completed'
          }
        }
      }
    ])
    h.sender.onTurnEvent(turn, infoSrc)

    const events = h.payloads('turn.event').map((p) => p.event as SessionEvent)
    expect(events[0]).toEqual({
      type: 'session.tool',
      sessionId: 'subagent:p1',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 't-ce', status: 'cancelled' },
      oo: { messageKey: 'a:1', isError: true }
    })
    expect(events[1]).toEqual({
      type: 'session.tool',
      sessionId: 's-main',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 't-co', status: 'cancelled' },
      oo: { messageKey: 'a:1', isError: false }
    })
    expect(events[2]).toEqual({
      type: 'session.tool',
      sessionId: 's-main',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 't-f', status: 'failed' },
      oo: { messageKey: 'a:1' }
    })
    expect(events[3]).toEqual({
      type: 'session.tool',
      sessionId: 's-main',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 'ask-1', status: 'completed' },
      oo: { messageKey: 'a:1', askAnswer: { answers: { Q: 'A' }, response: 'note' } }
    })
    expect(events[4]).toStrictEqual({
      type: 'session.tool',
      sessionId: 's-main',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 'ask-2', status: 'completed' },
      oo: { messageKey: 'a:1', askAnswer: { answers: { Q2: 'B' } } }
    })
    expect(events[5]).toEqual({
      type: 'session.state',
      sessionId: 's-main',
      acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
    expect(events[6]).toEqual({
      type: 'session.info',
      sessionId: 's-main',
      oo: { patch: {} }
    })
    expect(events[7]).toEqual({
      type: 'session.info',
      sessionId: 's-main',
      acp: { sessionUpdate: 'session_info_update', title: 't' }
    })
    expect(events[8]).toEqual({
      type: 'session.task',
      sessionId: 's-main',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 'task:bg-1', status: 'completed' }
    })

    // C3: 비그룹 타입(session.state)에는 source 가 있어도 messageKey 를 싣지 않고(379-and3),
    // messageKey: undefined 인 비그룹 원천에는 oo.messageKey 를 싣지 않으며(381-and3),
    // source 가 tool.call.completed 가 아니면 askAnswer 를 싣지 않는다(384-and3).
    const groupedSrc: NormalizedEvent = {
      type: 'message.completed',
      sessionId: 's-main',
      message: { text: 'hi' }
    }
    const undefKeySrc = {
      type: 'telemetry',
      sessionId: 's-main',
      messageKey: undefined
    } as unknown as NormalizedEvent
    const startedSrc: NormalizedEvent = {
      type: 'tool.call.started',
      sessionId: 's-main',
      toolRunId: 'ask-1',
      toolName: 'AskUserQuestion',
      args: {}
    }
    takenQueue.push([
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'state_update', state: 'running' }
        },
        source: groupedSrc
      },
      {
        notification: {
          sessionId: 's-main',
          update: {
            sessionUpdate: 'agent_message',
            messageId: 'm-undef',
            content: [{ type: 'text', text: 'x' }]
          }
        },
        source: undefKeySrc
      },
      {
        notification: {
          sessionId: 's-main',
          update: { sessionUpdate: 'tool_call_update', toolCallId: 'ask-1', status: 'in_progress' }
        },
        source: startedSrc
      }
    ])
    h.sender.onTurnEvent(turn, groupedSrc)
    const extra = h
      .payloads('turn.event')
      .slice(-3)
      .map((p) => p.event as SessionEvent)
    expect(extra[0]).toStrictEqual({
      type: 'session.state',
      sessionId: 's-main',
      acp: { sessionUpdate: 'state_update', state: 'running' }
    })
    expect(extra[1]).toStrictEqual({
      type: 'session.message',
      sessionId: 's-main',
      acp: {
        sessionUpdate: 'agent_message',
        messageId: 'm-undef',
        content: [{ type: 'text', text: 'x' }]
      }
    })
    expect(extra[2]).toStrictEqual({
      type: 'session.tool',
      sessionId: 's-main',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 'ask-1', status: 'in_progress' },
      oo: { messageKey: 'a:2' }
    })
  })

  it('S3·S8: 산출물 확인이 필요한 도구 완료 앞뒤 갱신은 turn.event 로, 그 한 이벤트만 turn.artifactEvent 로 보낸다', () => {
    const takenQueue: AcpTaken[][] = []
    const h = setup(undefined, () => takenQueue.shift() ?? [])
    const turn = turnOf({ dbSessionId: 's-main' })
    const receipt = JSON.stringify({
      type: `${PRODUCT_SLUG}.artifact.published`,
      version: 1,
      publicationId: 'pub-order'
    })
    const completed: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's-main',
      toolRunId: 'tool-pub',
      result: receipt,
      isError: false
    }
    const lead: AcpTaken = {
      notification: {
        sessionId: 's-main',
        update: { sessionUpdate: 'state_update', state: 'running' }
      }
    }
    const own: AcpTaken = {
      notification: {
        sessionId: 's-main',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tool-pub',
          status: 'completed',
          rawOutput: receipt
        }
      },
      source: completed
    }
    const tail: AcpTaken = {
      notification: {
        sessionId: 's-main',
        update: { sessionUpdate: 'state_update', state: 'idle' }
      }
    }
    takenQueue.push([lead, own, tail])
    h.sender.onTurnEvent(turn, completed)

    const turnKey = h.payloads('turn.begin')[0]!.turnKey
    expect(h.methods()).toEqual(['turn.begin', 'turn.event', 'turn.artifactEvent', 'turn.event'])
    expect(h.payloads('turn.event').map((p) => p.turnKey)).toEqual([turnKey, turnKey])
    expect(h.payloads('turn.event').map((p) => (p.event as SessionEvent).acp)).toEqual([
      lead.notification.update,
      tail.notification.update
    ])
    expect((h.requests[0]!.payload as { turnKey: string; event: SessionEvent }).turnKey).toBe(
      turnKey
    )
    expect((h.requests[0]!.payload as { event: SessionEvent }).event).toMatchObject({
      type: 'session.tool',
      acp: own.notification.update,
      oo: { messageKey: 'a:1' }
    })

    // S3: 짝 없는 도구 완료(처리기 정착) 영수증은 oo.settled 가 turn.artifactEvent 요청이 된다
    const settledOnly: NormalizedEvent = {
      type: 'tool.call.completed',
      sessionId: 's-main',
      toolRunId: 'tool-settled',
      result: receipt,
      isError: false
    }
    takenQueue.push([tail])
    h.sender.onTurnEvent(turn, settledOnly)
    expect((h.requests[1]!.payload as { event: SessionEvent<'session.tool'> }).event).toEqual({
      type: 'session.tool',
      sessionId: 's-main',
      oo: {
        messageKey: 'a:1',
        settled: { toolCallId: 'tool-settled', result: receipt, isError: false }
      }
    })

    // C4 (429-ternary1): output.captured 에 같은 toolRunId 의 tool_call_update 가 함께 와도
    // confirm 대상은 artifact.published 이다.
    const captured = {
      type: 'output.captured',
      sessionId: 's-main',
      toolRunId: 'tool-pub',
      artifact: { publicationId: 'pub-cap' }
    } as unknown as NormalizedEvent
    takenQueue.push([own])
    h.sender.onTurnEvent(turn, captured)
    expect((h.requests[2]!.payload as { event: SessionEvent }).event.type).toBe(
      'artifact.published'
    )

    // C4 (428-nullish2): takeAcp 를 생략한 송신기도 정상 동작한다.
    const bareLog: Array<[string, unknown]> = []
    const bare = createPersistenceSender({
      newId: () => '1',
      link: {
        notify: (method, payload) => {
          bareLog.push([method, payload])
          return true
        },
        request: () => Promise.resolve(null),
        onClosed: () => () => {}
      },
      sendEvent: () => {},
      failTurn: () => {}
    })
    bare.onTurnEvent(turnOf({ dbSessionId: 's-bare' }), {
      type: 'session.updated',
      sessionId: 's-bare',
      patch: {}
    } as NormalizedEvent)
    expect(bareLog.map(([m]) => m)).toEqual(['turn.begin', 'turn.event'])
  })

  it('S9·S11: 일반 승인 요청과 영수증 있는 오류는 보내지 않는다', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's-main' })
    h.sender.persist(turn, {
      type: 'permission.requested',
      sessionId: 's-main',
      requestId: 'r1',
      action: { kind: 'tool_approval', toolName: 'Bash', input: {} }
    } as unknown as NormalizedEvent)
    h.sender.onTurnEvent(turn, {
      type: 'error',
      sessionId: 's-main',
      error: { category: 'stream_error', message: 'boom', retryable: false },
      failure: {
        failureId: 'f1',
        ownerUserMessageKey: 'u:1',
        assistantMessageKey: 'a:1',
        occurredAt: 1
      }
    })
    expect(h.payloads('turn.event')).toEqual([])
  })
})

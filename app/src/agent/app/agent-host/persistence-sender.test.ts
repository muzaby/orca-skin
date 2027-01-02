import { describe, expect, it, vi } from 'vitest'
import { PRODUCT_SLUG } from '../../../shared/product'
import type { SessionEvent } from '../../../shared/session-events'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import {
  capturedOutputEvent,
  sessionEventOfAcp,
  sessionPatchEvent,
  toolSettlementEvent
} from '../../contracts/session-facts'
import { createPersistenceSender, PERSIST_PEER_LOST } from './persistence-sender'

type Turn = TurnContext<ClientRef>
interface Deferred {
  method: string
  payload: unknown
  resolve(value: unknown): void
  reject(error: Error): void
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup(onScreen?: (ev: SessionEvent) => void) {
  // 피어로 나간 것과 화면으로 나간 것을 한 줄에 순서대로 적는다.
  const log: Array<[string, unknown]> = []
  const requests: Deferred[] = []
  const closed = new Set<() => void>()
  const failTurn = vi.fn()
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
      onScreen?.(ev)
    },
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

const delta = (text: string, sessionId = 's'): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'agent_message_chunk',
    messageId: 'm-1',
    content: { type: 'text', text }
  })
const completedMsg = (text: string, sessionId = 's'): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'agent_message',
    messageId: 'm-1',
    content: [{ type: 'text', text }]
  })
const reasoningMsg = (text: string, sessionId = 's'): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'agent_thought',
    messageId: 'm-1',
    content: [{ type: 'text', text }]
  })
const toolStart = (toolCallId: string, name: string, sessionId = 's'): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    name,
    title: name,
    status: 'in_progress',
    rawInput: {}
  })
const toolDone = (
  toolCallId: string,
  rawOutput: unknown,
  status: 'completed' | 'failed' = 'completed',
  sessionId = 's'
): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status,
    rawOutput
  })
const usageEv = (sessionId = 's'): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'usage_update',
    used: 1,
    size: 2,
    _meta: { 'com.orcinus-orca/usage': { inputTokens: 1, outputTokens: 1 } }
  })
const idleEv = (sessionId = 's', stopReason: 'end_turn' | 'error' = 'end_turn'): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'state_update',
    state: 'idle',
    stopReason
  })
const keyOf = (ev: unknown): string | undefined =>
  (ev as { oo?: { messageKey?: string } } | undefined)?.oo?.messageKey
const sourceOf = (ev: unknown): string | undefined =>
  (ev as { oo?: { messageKeySource?: string } } | undefined)?.oo?.messageKeySource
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
        dbSessionId: 's',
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
    h.sender.onTurnEvent(turn, sessionPatchEvent('native-9', {}))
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
    const review: SessionEvent<'session.permission'> = {
      type: 'session.permission',
      sessionId: 's',
      oo: {
        action: {
          kind: 'plan_review',
          input: { plan: 'p1' },
          providerRequest: { toolUseId: 'plan-1' }
        }
      } as never
    }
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
    const late = toolDone('ask-1', '')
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
    // 사실은 그 사실을 실은 세션 이벤트로 간다(0363).
    const payload = { type: 'session.task', sessionId: 's', oo: { backgroundFact: event } }
    expect(h.payloads('provider.event')).toEqual([payload, payload])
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
    h.sender.persist(bad, delta('c') as never)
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
    const captured = capturedOutputEvent('s', { artifact: { publicationId: 'from-adapter' } })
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
      {
        type: 'artifact.published',
        sessionId: 's',
        oo: { publicationId: 'from-adapter', artifact: { id: 'confirmed' } }
      },
      chunk('after')
    ])
    // 확인이 없으면 어댑터가 준 참조 없이 중계한다.
    const next = capturedOutputEvent('s', { artifact: { publicationId: 'from-adapter' } })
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
    const ev = toolDone('t', receipt)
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
      const captured = capturedOutputEvent('s', { artifact: { publicationId: id } })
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
      { type: 'artifact.published', sessionId: 's', oo: { publicationId: 'first' } },
      {
        type: 'artifact.published',
        sessionId: 's',
        oo: { publicationId: 'second', artifact: { id: 'confirmed-second' } }
      },
      chunk('after')
    ])
  })

  it('게시 영수증이 없는 도구 완료는 기다리지 않고 바로 보낸다', () => {
    const h = setup()
    const turn = turnOf()
    const ev = toolDone('t', 'plain')
    h.sender.onTurnEvent(turn, ev)
    expect(h.requests).toEqual([])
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
    const error: SessionEvent<'session.state'> = {
      type: 'session.state',
      sessionId: 's',
      oo: { error: { category: 'stream_error', message: 'interrupted', retryable: false } }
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
    expect(peerEvents.map(keyOf)).toEqual(['a:1', 'a:1', 'a:2', undefined, 'a:2', 'a:2'])
    expect(h.payloads('screen').map(({ ev }) => keyOf(ev))).toEqual([
      'a:1',
      'a:1',
      'a:2',
      undefined,
      'a:2',
      'a:2'
    ])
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
      const emit = (event: SessionEvent): void => {
        h.sender.onTurnEvent(turn, event)
        h.sender.relay(turn, event)
      }
      emit(
        toolDone(
          'publication',
          JSON.stringify({
            type: `${PRODUCT_SLUG}.artifact.published`,
            version: 1,
            publicationId: 'pub-1'
          })
        )
      )
      emit(toolStart('question', 'AskUserQuestion'))
      h.sender.flushAskAnswers(turn, turn.owner)
      const batch = { text: 'steer', createdAt: 5, messageKey: 'u:steer' }
      const commit = Promise.resolve(h.sender.commitUserMessage!(turn, batch)).then((id) => {
        h.sender.relay(turn, {
          type: 'prompt.accepted',
          sessionId: 's',
          oo: {
            messageKey: batch.messageKey,
            ids: ['steer'],
            rowId: id!,
            text: batch.text,
            createdAt: batch.createdAt
          }
        } as SessionEvent)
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

  // VP-03 exact coordinate test names (adapted to 0364 K1-K6 groupOf)
  it('part 를 만드는 8종에 원 소유 번호를 붙여 저장과 화면에 같이 보낸다', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const emit = (ev: SessionEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    const events: SessionEvent[] = [
      reasoningMsg('r'),
      completedMsg('t'),
      toolStart('t1', 'Read'),
      toolDone('t1', 'ok'),
      {
        type: 'session.task',
        sessionId: 's',
        oo: { notice: { toolCallId: 'sub1', status: 'completed' } }
      },
      sessionEventOfAcp('s', { sessionUpdate: 'compaction_update', compactionId: 'c1' }),
      {
        type: 'session.state',
        sessionId: 's',
        oo: { error: { category: 'stream_error', message: 'e', retryable: false } }
      }
    ]
    for (const ev of events) emit(ev)
    const peerEvs = h
      .payloads('turn.event')
      .map((p) => p.event as SessionEvent)
      .filter((e) => e.type !== 'session.state')
    const screenEvs = h.payloads('screen').map((p) => viewOf(p.ev))
    expect(peerEvs).toHaveLength(6)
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
      expect(keyOf(peer)).toBe('a:1')
    }
    // 상태 갱신(`session.state`)은 메시지 묶음이 아니다 — 나머지 화면 이벤트는 모두 같은 번호다.
    for (const screen of screenEvs.filter((e) => e.type !== 'session.state')) {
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
    const emit = (ev: SessionEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    emit(toolStart('y', 'Write'))
    emit(
      toolDone(
        'y',
        JSON.stringify({
          type: `${PRODUCT_SLUG}.artifact.published`,
          version: 1,
          publicationId: 'pub-y'
        })
      )
    )
    emit(toolStart('q1', 'AskUserQuestion'))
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
    h.sender.onTurnEvent(turn, toolStart('q-orig', 'AskUserQuestion'))
    h.sender.onTurnEvent(turn, usageEv())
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
    const emit = (ev: SessionEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    emit(delta('part-a'))
    emit(completedMsg('part-a'))
    emit(usageEv())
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
      const emit = (ev: SessionEvent): void => {
        h.sender.onTurnEvent(turn, ev)
        h.sender.relay(turn, ev)
      }
      emit(
        toolDone(
          'pub',
          JSON.stringify({
            type: `${PRODUCT_SLUG}.artifact.published`,
            version: 1,
            publicationId: 'p1'
          })
        )
      )
      emit(toolStart('q', 'AskUserQuestion'))
      h.sender.flushAskAnswers(turn, turn.owner)
      const commit = Promise.resolve(
        h.sender.commitUserMessage!(turn, { text: 'steer', createdAt: 2, messageKey: 'u:s1' })
      ).then((id) => {
        h.sender.relay(turn, {
          type: 'prompt.accepted',
          sessionId: 's',
          oo: { messageKey: 'u:s1', ids: ['s1'], rowId: id!, text: 'steer', createdAt: 2 }
        })
        emit(completedMsg('B'))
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
      // 커밋 뒤의 응답 조각은 새 번호(a:2)다 — 사용자 메시지 커밋이 번호를 바꾼다(K4).
      expect(h.payloads('screen').map((p) => viewOf(p.ev))).toEqual([
        { type: 'session.tool', update: 'tool_call_update', toolCallId: 'pub', messageKey: 'a:1' },
        { type: 'session.tool', update: 'tool_call_update', toolCallId: 'q', messageKey: 'a:1' },
        { type: 'session.tool', toolCallId: 'q', messageKey: 'a:1', messageKeySource: 'owner' },
        { type: 'prompt.accepted', messageKey: 'u:s1' },
        { type: 'session.message', update: 'agent_message', messageKey: 'a:2' }
      ])
    }
    // Empty queue sends prompt.accepted immediately
    const hEmpty = setup()
    const turnEmpty = turnOf({ dbSessionId: 's' })
    hEmpty.sender.relay(turnEmpty, {
      type: 'prompt.accepted',
      sessionId: 's',
      oo: { messageKey: 'u:direct', ids: ['direct'], rowId: 1, text: 'hi', createdAt: 1 }
    })
    expect(hEmpty.payloads('screen')).toHaveLength(1)
  })

  // VP-04 explicit branch symbol tests: k1~k4, k6~k8, k12~k18, k20, k22
  it('k1 stamps each grouped event kind and keeps the same key in one turn', () => {
    const kinds: SessionEvent[] = [
      completedMsg('hi'),
      reasoningMsg('r'),
      toolStart('c1', 'Read'),
      toolDone('c1', 'ok'),
      {
        type: 'session.task',
        sessionId: 's',
        oo: { notice: { toolCallId: 'st1', status: 'completed' } }
      },
      sessionEventOfAcp('s', { sessionUpdate: 'compaction_update', compactionId: 'c-1' })
    ]
    for (const first of kinds) {
      const h = setup()
      const turn = turnOf({ dbSessionId: 's' })
      for (const ev of [first, ...kinds]) h.sender.onTurnEvent(turn, structuredClone(ev))
      const peerKeys = h.payloads('turn.event').map((p) => keyOf(p.event))
      expect(peerKeys).toEqual(Array(1 + kinds.length).fill('a:1'))
    }
  })

  it('k2 does not stamp non-part non-delta events', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const nonStamped: SessionEvent[] = [
      usageEv(),
      idleEv(),
      sessionPatchEvent('s', {}),
      sessionEventOfAcp('s', { sessionUpdate: 'config_option_update', configOptions: [] }),
      capturedOutputEvent('s', { toolCallId: 't1' })
    ]
    for (const ev of nonStamped) h.sender.onTurnEvent(turn, ev)
    for (const p of h.payloads('turn.event')) {
      expect(keyOf(p.event)).toBeUndefined()
    }
    expect(h.requests).toHaveLength(1)
    expect(keyOf((h.requests[0]!.payload as { event: SessionEvent }).event)).toBeUndefined()
  })

  it('k3 issues independent keys for two concurrent turns', () => {
    const h = setup()
    const t1 = turnOf({ dbSessionId: 's1' })
    const t2 = turnOf({ dbSessionId: 's2' })
    h.sender.onTurnEvent(t1, completedMsg('1', 's1'))
    h.sender.onTurnEvent(t2, completedMsg('2', 's2'))
    expect(h.payloads('turn.event').map((p) => keyOf(p.event))).toEqual(['a:1', 'a:2'])
  })

  it('k4 preserves the stamped key across confirmation-queued artifact event and queued relays', async () => {
    const turn = turnOf({ dbSessionId: 's' })
    const artEv = toolDone(
      'art',
      JSON.stringify({
        type: `${PRODUCT_SLUG}.artifact.published`,
        version: 1,
        publicationId: 'p'
      })
    )
    const followEv = completedMsg('after')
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
    h.sender.onTurnEvent(
      turn,
      toolDone(
        'art',
        JSON.stringify({
          type: `${PRODUCT_SLUG}.artifact.published`,
          version: 1,
          publicationId: 'p'
        })
      )
    )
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

  it('k6 clears messageKey after usage_update', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, completedMsg('1'))
    h.sender.onTurnEvent(turn, usageEv())
    h.sender.onTurnEvent(turn, completedMsg('2'))
    expect(h.payloads('turn.event').map((p) => keyOf(p.event))).toEqual(['a:1', undefined, 'a:2'])
  })

  it('k7 creates fresh state and new key after finalizeTurn', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, completedMsg('1'))
    h.sender.finalizeTurn!(turn)
    h.sender.onTurnEvent(turn, completedMsg('2'))
    expect(h.payloads('turn.event').map((p) => keyOf(p.event))).toEqual(['a:1', 'a:2'])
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

  it('k12 attaches late tool_call_update completed after B opens back to A callKeys owner', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, toolStart('x', 'Bash'))
    h.sender.onTurnEvent(turn, usageEv())
    h.sender.onTurnEvent(turn, completedMsg('B'))
    const lateX = toolDone('x', 'done')
    h.sender.onTurnEvent(turn, lateX)
    h.sender.relay(turn, lateX)
    const sent = h.payloads('turn.event').map((p) => p.event)
    expect(keyOf(sent[2])).toBe('a:2')
    expect(keyOf(sent[3])).toBe('a:1')
    expect(sourceOf(h.payloads('screen')[0]?.ev)).toBe('owner')
  })

  it('k13 tracks segment boundaryKeys across a user commit for commitFailure (0364 K5)', async () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(
      turn,
      sessionEventOfAcp('s', {
        sessionUpdate: 'state_update',
        state: 'running',
        _meta: { 'com.orcinus-orca/segment': 'rb-1' }
      })
    )
    h.sender.onTurnEvent(turn, completedMsg('partial'))
    const commit = h.sender.commitUserMessage!(turn, { text: 'u', createdAt: 1, messageKey: 'u:1' })
    h.requests[0]!.resolve({ id: 1, created: true })
    await commit
    const fail = h.sender.commitFailure!(
      turn,
      {
        type: 'session.state',
        sessionId: 's',
        oo: { error: { category: 'stream_error', message: 'e', retryable: false } }
      },
      {
        failureId: 'f-rb',
        occurredAt: 1,
        ownerUserMessageKey: 'u:1',
        responseBoundaryId: 'rb-1'
      }
    )
    const req = h.requests[1]!.payload as { event: SessionEvent<'session.state'> }
    h.requests[1]!.resolve(req.event.oo!.failure)
    expect(await fail).toMatchObject({ assistantMessageKey: 'a:1', responseBoundaryId: 'rb-1' })
  })

  it('k15 queues ask answer relay behind pending artifact confirmation in peer order', async () => {
    const h = setup()
    const turn = turnOf({
      dbSessionId: 's',
      askPendingIds: ['q15'],
      pendingAskAnswers: [{ toolUseId: 'q15', answers: { ok: '1' } }]
    })
    const art = toolDone(
      'art15',
      JSON.stringify({
        type: `${PRODUCT_SLUG}.artifact.published`,
        version: 1,
        publicationId: 'p15'
      })
    )
    h.sender.onTurnEvent(turn, art)
    h.sender.relay(turn, art)
    h.sender.flushAskAnswers(turn, turn.owner)
    expect(h.payloads('screen')).toHaveLength(0)
    h.requests[0]!.resolve(null)
    await flush()
    expect(h.payloads('screen').map((p) => viewOf(p.ev).toolCallId)).toEqual(['art15', 'q15'])
  })

  it('k16 stamps tool_call_update completed with unknown toolCallId using current messageKey without owner source', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const first = toolDone('unknown-call', 'ok')
    const replay = toolDone('unknown-call', 'ok')
    h.sender.onTurnEvent(turn, first)
    h.sender.relay(turn, first)
    h.sender.onTurnEvent(turn, usageEv())
    h.sender.onTurnEvent(turn, replay)
    h.sender.relay(turn, replay)
    expect(h.payloads('screen').map((p) => keyOf(p.ev))).toEqual(['a:1', 'a:2'])
    expect(h.payloads('screen').map((p) => sourceOf(p.ev))).toEqual([undefined, undefined])
  })

  it('k17 keeps first callKeys owner on duplicate tool_call_update in_progress after B opens', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, toolStart('dup', 'Bash'))
    h.sender.onTurnEvent(turn, usageEv())
    h.sender.onTurnEvent(turn, toolStart('dup', 'Bash'))
    const res = toolDone('dup', 'ok')
    h.sender.onTurnEvent(turn, res)
    h.sender.relay(turn, res)
    expect(keyOf(h.payloads('screen')[0]?.ev)).toBe('a:1')
    expect(sourceOf(h.payloads('screen')[0]?.ev)).toBe('owner')
  })

  it('k18 stamps first text delta with a new key reused by agent_message and resets after usage_update', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, delta('a'))
    h.sender.onTurnEvent(turn, completedMsg('a'))
    h.sender.onTurnEvent(turn, usageEv())
    h.sender.onTurnEvent(turn, delta('b'))
    expect(h.payloads('turn.event').map((p) => keyOf(p.event))).toEqual([
      'a:1',
      'a:1',
      undefined,
      'a:2'
    ])
  })

  it.each(['agent_message_chunk', 'agent_thought_chunk'] as const)(
    'stamps %s and following agent_message with the current message key',
    (sessionUpdate) => {
      const h = setup()
      const turn = turnOf({ dbSessionId: 's' })
      const chunkEv = sessionEventOfAcp('s', {
        sessionUpdate,
        messageId: 'm-1',
        content: { type: 'text', text: 'first' }
      })
      h.sender.onTurnEvent(turn, chunkEv)
      h.sender.onTurnEvent(turn, completedMsg('second'))
      expect(h.payloads('turn.event').map((p) => keyOf(p.event))).toEqual(['a:1', 'a:1'])
    }
  )

  it('k20 sets messageKeySource=owner only for callKeys hits', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    h.sender.onTurnEvent(turn, toolStart('t-hit', 'Read'))
    const hit = toolDone('t-hit', '1')
    const miss = toolDone('t-miss', '2')
    h.sender.onTurnEvent(turn, hit)
    h.sender.relay(turn, hit)
    h.sender.onTurnEvent(turn, miss)
    h.sender.relay(turn, miss)
    expect(sourceOf(h.payloads('screen')[0]?.ev)).toBe('owner')
    expect(sourceOf(h.payloads('screen')[1]?.ev)).toBeUndefined()
  })

  it('k22 relays A completion before B first delta and handles aborted A without completion', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's' })
    const emit = (ev: SessionEvent): void => {
      h.sender.onTurnEvent(turn, ev)
      h.sender.relay(turn, ev)
    }
    emit(delta('a'))
    emit(completedMsg('a'))
    emit(usageEv())
    emit(delta('b-aborted'))
    emit(usageEv())
    emit(delta('c'))
    expect(h.payloads('screen').map((p) => viewOf(p.ev))).toEqual([
      { type: 'session.message', update: 'agent_message_chunk', messageKey: 'a:1' },
      { type: 'session.message', update: 'agent_message', messageKey: 'a:1' },
      { type: 'session.state', update: 'usage_update' },
      { type: 'session.message', update: 'agent_message_chunk', messageKey: 'a:2' },
      { type: 'session.state', update: 'usage_update' },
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
    const event: SessionEvent<'session.state'> = {
      type: 'session.state',
      sessionId: 's',
      oo: { error: { category: 'stream_error', message: 'error', retryable: true } }
    }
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
  const prior = capturedOutputEvent('A', { artifact: { publicationId: 'pub-a' } })
  h.sender.onTurnEvent(turns[0], prior)
  h.sender.relay(turns[0], prior)
  const commits = turns.map(async (turn) => {
    const sessionId = turn.dbSessionId!
    const ev: SessionEvent<'session.state'> = {
      type: 'session.state',
      sessionId,
      oo: { error: { category: 'stream_error', message: 'same', retryable: true } }
    }
    const failure = await h.sender.commitFailure!(turn, ev, {
      failureId: 'failure-' + sessionId,
      ownerUserMessageKey: 'u:same',
      occurredAt: 12
    })
    expect(failure).toBeTruthy()
    h.sender.relay(turn, {
      type: 'session.state',
      sessionId,
      oo: { ...ev.oo, messageKey: failure!.assistantMessageKey, failure: failure! }
    })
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
  it('S6·S7: 받은 세션 이벤트의 oo.isError · 하위 세션 · askAnswer 를 그대로 보존하고 비그룹에는 키를 싣지 않는다', () => {
    const h = setup()
    const turn = turnOf({
      dbSessionId: 's-main',
      askResolved: new Map([
        ['ask-1', { toolUseId: 'ask-1', answers: { Q: 'A' }, response: 'note' }],
        ['ask-2', { toolUseId: 'ask-2', answers: { Q2: 'B' } }]
      ])
    })

    const cancelErr = sessionEventOfAcp('subagent:p1', {
      sessionUpdate: 'tool_call_update',
      toolCallId: 't-ce',
      status: 'cancelled',
      _meta: { 'com.orcinus-orca/isError': true }
    })
    const cancelOk = sessionEventOfAcp('s-main', {
      sessionUpdate: 'tool_call_update',
      toolCallId: 't-co',
      status: 'cancelled',
      _meta: { 'com.orcinus-orca/isError': false }
    })
    const failedEv = sessionEventOfAcp('s-main', {
      sessionUpdate: 'tool_call_update',
      toolCallId: 't-f',
      status: 'failed',
      _meta: { 'com.orcinus-orca/isError': true }
    })
    const ask1 = toolDone('ask-1', '', 'completed', 's-main')
    const ask2 = toolDone('ask-2', '', 'completed', 's-main')
    const idle = idleEv('s-main')
    const patch = sessionPatchEvent('s-main', {})
    const info = sessionEventOfAcp('s-main', {
      sessionUpdate: 'session_info_update',
      title: 't'
    })
    const bgTask = sessionEventOfAcp('s-main', {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task:bg-1',
      status: 'completed'
    })

    for (const ev of [cancelErr, cancelOk, failedEv, ask1, ask2, idle, patch, info, bgTask]) {
      h.sender.onTurnEvent(turn, ev)
    }

    const events = h.payloads('turn.event').map((p) => p.event as SessionEvent)
    expect(events[0]).toEqual({
      ...cancelErr,
      oo: { messageKey: 'a:1', isError: true }
    })
    expect(events[1]).toEqual({
      ...cancelOk,
      oo: { messageKey: 'a:1', isError: false }
    })
    expect(events[2]).toEqual({
      ...failedEv,
      oo: { messageKey: 'a:1' }
    })
    expect(events[3]).toEqual({
      ...ask1,
      oo: { messageKey: 'a:1', askAnswer: { answers: { Q: 'A' }, response: 'note' } }
    })
    expect(events[4]).toEqual({
      ...ask2,
      oo: { messageKey: 'a:1', askAnswer: { answers: { Q2: 'B' } } }
    })
    expect(events[5]).toEqual(idle)
    expect(events[6]).toEqual(patch)
    expect(events[7]).toEqual(info)
    expect(events[8]).toEqual(bgTask)
  })

  it('S3·S8: 산출물 확인이 필요한 도구 완료·정착·captured 만 turn.artifactEvent 로 보낸다', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's-main' })
    const receipt = JSON.stringify({
      type: `${PRODUCT_SLUG}.artifact.published`,
      version: 1,
      publicationId: 'pub-order'
    })
    const lead = sessionEventOfAcp('s-main', {
      sessionUpdate: 'state_update',
      state: 'running'
    })
    const own = toolDone('tool-pub', receipt, 'completed', 's-main')
    const tail = sessionEventOfAcp('s-main', {
      sessionUpdate: 'state_update',
      state: 'idle'
    })
    h.sender.onTurnEvent(turn, lead)
    h.sender.onTurnEvent(turn, own)
    h.sender.onTurnEvent(turn, tail)

    const turnKey = h.payloads('turn.begin')[0]!.turnKey
    expect(h.methods()).toEqual(['turn.begin', 'turn.event', 'turn.artifactEvent', 'turn.event'])
    expect(h.payloads('turn.event').map((p) => p.turnKey)).toEqual([turnKey, turnKey])
    expect(h.payloads('turn.event').map((p) => (p.event as SessionEvent).acp)).toEqual([
      lead.acp,
      tail.acp
    ])
    expect((h.requests[0]!.payload as { turnKey: string; event: SessionEvent }).turnKey).toBe(
      turnKey
    )
    expect((h.requests[0]!.payload as { event: SessionEvent }).event).toMatchObject({
      type: 'session.tool',
      acp: own.acp,
      oo: { messageKey: 'a:1' }
    })

    // S3: 순수 oo.settled (ACP tool_call_update 없음)는 needsConfirmation 대상이 아니라 turn.event 로 간다.
    const settledOnly = toolSettlementEvent('s-main', {
      toolCallId: 'tool-settled',
      result: receipt,
      isError: false
    })
    h.sender.onTurnEvent(turn, settledOnly)
    expect(h.requests).toHaveLength(1)
    expect(h.payloads('turn.event').at(-1)!.event as SessionEvent<'session.tool'>).toEqual({
      type: 'session.tool',
      sessionId: 's-main',
      oo: {
        messageKey: 'a:1',
        settled: { toolCallId: 'tool-settled', result: receipt, isError: false }
      }
    })

    // C4: artifact.published 도 확인 대상이다.
    const captured = capturedOutputEvent('s-main', {
      toolCallId: 'tool-pub',
      artifact: { publicationId: 'pub-cap' }
    })
    h.sender.onTurnEvent(turn, captured)
    expect((h.requests[1]!.payload as { event: SessionEvent }).event.type).toBe(
      'artifact.published'
    )
  })

  it('S9: 일반 승인 요청은 보내지 않는다', () => {
    const h = setup()
    const turn = turnOf({ dbSessionId: 's-main' })
    h.sender.persist(turn, {
      type: 'session.permission',
      sessionId: 's-main',
      oo: {
        requestId: 'r1',
        action: { kind: 'tool_approval', toolName: 'Bash', input: {} }
      }
    } as never)
    expect(h.payloads('turn.event')).toEqual([])
  })
})

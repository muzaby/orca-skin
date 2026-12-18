import type { TestWireEvent } from '../../../../../shared/test-wire-event.testfixture'
import type { LoadedMessage } from '../../../../../shared/ipc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { userMessageId } from '../../../../../shared/message-id'
import { chatReducer, initialChatState } from '../reducer/chatReducer'
import { ingestChatEvent, useChatStore } from './chatStore'
import { flushRaf, installChatStoreHarness } from './chatStore.testHarness'
import { channelStateEvent, legacyToSessionEvent } from '../legacySessionEvent.testfixture'

describe('VP-07 chatStore commit echo (r12)', () => {
  beforeEach(() => {
    installChatStoreHarness()
    const base = chatReducer(initialChatState, {
      type: 'APPEND_COMMITTED_USER_MESSAGE',
      text: 'first',
      clientId: 'a'
    })
    useChatStore.setState({
      activeKey: 's',
      sessions: {
        s: {
          session: { ...base, sessionId: 's' },
          live: { text: '', reasoning: '', reasoningVisible: false },
          pendingSteer: [
            { id: 'b', text: 'steer', createdAt: 2 },
            { id: 'c', text: 'later', createdAt: 3 }
          ],
          subagentMeta: {}
        }
      }
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('r12 independently publishes a pending-only cleanup and a transcript-only commit', () => {
    const initial = useChatStore.getState().sessions.s
    const event = {
      type: 'message.committed' as const,
      sessionId: 's',
      ids: ['b'],
      text: 'committed',
      messageId: 21,
      createdAt: 0,
      messageKey: 'u:a'
    }
    ingestChatEvent(legacyToSessionEvent(event))
    const cleaned = useChatStore.getState().sessions.s
    expect(cleaned.session).toBe(initial.session)
    expect(cleaned.pendingSteer).toEqual([initial.pendingSteer![1]])
    expect(cleaned.live).toBe(initial.live)
    const confirmed = { ...event, messageKey: 'u:fresh', ids: ['fresh'] }
    ingestChatEvent(legacyToSessionEvent(confirmed))
    const committed = useChatStore.getState().sessions.s
    expect(committed.pendingSteer).toBe(cleaned.pendingSteer)
    expect(committed.session.messages.at(-1)).toMatchObject({
      id: 'u:fresh',
      clientId: 'fresh',
      createdAt: 0
    })
    expect(committed.live).toBe(cleaned.live)
    ingestChatEvent(legacyToSessionEvent(confirmed))
    expect(useChatStore.getState().sessions.s).toBe(committed)
    const entry = { ...committed, pendingSteer: undefined }
    useChatStore.setState({ sessions: { s: entry } })
    ingestChatEvent(legacyToSessionEvent(confirmed))
    expect(useChatStore.getState().sessions.s).toBe(entry)
  })

  it('a mixed batch replaces the optimistic bubble and clears pending steer in one update', () => {
    const notifications = vi.fn()
    const unsub = useChatStore.subscribe(notifications)
    try {
      const event = {
        type: 'message.committed' as const,
        sessionId: 's',
        ids: ['a', 'b'],
        text: 'first\nsteer',
        messageId: 10,
        createdAt: 2,
        messageKey: userMessageId(['a', 'b'])
      }
      ingestChatEvent(legacyToSessionEvent(event))
      const entry = useChatStore.getState().sessions.s
      expect(notifications).toHaveBeenCalledTimes(1)
      expect(entry.session.messages.map((m) => m.id)).toEqual(['u:a,b'])
      expect(entry.session.messages[0].parts).toEqual([{ type: 'text', text: 'first\nsteer' }])
      expect(entry.pendingSteer?.map((item) => item.id)).toEqual(['c'])
      ingestChatEvent(legacyToSessionEvent(event))
      expect(useChatStore.getState().sessions.s).toBe(entry)
      expect(notifications).toHaveBeenCalledTimes(1)
    } finally {
      unsub()
    }
  })
})

it('keeps the live stream of B on a late first receipt for A and on redelivery, then resets it on B’s own terminal', () => {
  installChatStoreHarness()
  const user = (id: string): LoadedMessage => ({
    id,
    role: 'user' as const,
    parts: [],
    createdAt: 1
  })
  let session = chatReducer(initialChatState, {
    type: 'LOAD_SESSION',
    session: { id: 's', agentKind: 'code', backend: 'claude', title: null, messages: [user('u:a')] }
  })
  session = chatReducer(chatReducer(session, { type: 'BEGIN_TURN' }), {
    type: 'APPEND_COMMITTED_USER_MESSAGE',
    messageKey: 'u:b',
    text: 'B'
  })
  const live = { text: 'stream B', reasoning: 'detail', reasoningVisible: true }
  useChatStore.setState({ activeKey: 's', sessions: { s: { session, live, subagentMeta: {} } } })
  const event = (id: string): TestWireEvent => ({
    type: 'error' as const,
    sessionId: 's',
    messageKey: 'a:' + id,
    error: { category: 'stream_error' as const, message: 'fail', retryable: true },
    failure: {
      failureId: id,
      assistantMessageKey: 'a:' + id,
      ownerUserMessageKey: 'u:' + id,
      occurredAt: 7
    }
  })
  ingestChatEvent(legacyToSessionEvent(event('a')))
  ingestChatEvent(legacyToSessionEvent(event('a')))
  expect(useChatStore.getState().sessions.s.live).toBe(live)
  expect(useChatStore.getState().sessions.s.session.inflight).toBe(true)
  ingestChatEvent(legacyToSessionEvent(event('b')))
  // B 자신의 끝은 채널 세션 idle 하나다 — 실패 영수증은 턴을 닫지 않는다(D-003).
  ingestChatEvent(channelStateEvent('s', 'idle', 'error'))
  expect(useChatStore.getState().sessions.s.live.text).toBe('')
  expect(useChatStore.getState().sessions.s.session.inflight).toBe(false)
})

it.each(['late insertions', 'automatic completion', 'automatic delta'] as const)(
  'settles only the original input even when %s move the live turn boundary',
  (scenario) => {
    installChatStoreHarness()
    const users = ['first', 'second', 'third'].map((id): LoadedMessage => ({
      id: 'u:' + id,
      role: 'user',
      parts: [],
      createdAt: 1
    }))
    let session = chatReducer(initialChatState, {
      type: 'LOAD_SESSION',
      session: { id: 's', agentKind: 'code', backend: 'claude', title: null, messages: users }
    })
    if (scenario === 'late insertions') session = chatReducer(session, { type: 'BEGIN_TURN' })
    useChatStore.setState({
      activeKey: 's',
      sessions: {
        s: { session, live: { text: '', reasoning: '', reasoningVisible: false }, subagentMeta: {} }
      }
    })
    // 진행은 채널 세션 running 이 켠다(D-003) — 첫 출력·접수 확인은 턴을 열지 않는다.
    ingestChatEvent(channelStateEvent('s', 'running'))
    const receive = (id: string): void =>
      ingestChatEvent(
        legacyToSessionEvent({
          type: 'error',
          sessionId: 's',
          messageKey: 'a:' + id,
          error: { category: 'stream_error', message: 'fault', retryable: true },
          failure: {
            failureId: id,
            ownerUserMessageKey: id,
            assistantMessageKey: 'a:' + id,
            occurredAt: 10
          }
        })
      )
    const current = scenario === 'late insertions' ? 'u:active' : 'i:scheduled'
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.committed',
        sessionId: 's',
        messageKey: current,
        messageId: 100,
        ids: scenario === 'late insertions' ? ['active'] : [],
        text: 'input',
        createdAt: 10
      })
    )
    if (scenario === 'automatic completion') {
      ingestChatEvent(
        legacyToSessionEvent({
          type: 'message.completed',
          sessionId: 's',
          message: { text: 'working' },
          messageKey: 'a:partial'
        })
      )
    } else {
      ingestChatEvent(
        legacyToSessionEvent({
          type: 'message.delta',
          sessionId: 's',
          delta: { text: 'working' },
          messageKey: 'a:partial'
        })
      )
      flushRaf()
    }
    const state = (): typeof session => useChatStore.getState().sessions.s.session
    expect(state().inflight).toBe(true)
    const expectCurrentBoundary = (): void => {
      expect(state().openCodeTodoTurnStartIndex).toBe(
        state().messages.findIndex((message) => message.id === current)
      )
    }
    expectCurrentBoundary()
    if (scenario === 'late insertions') {
      // Each previously unseen receipt inserts one assistant before the active input.
      for (const owner of ['u:second', 'u:first', 'u:third']) {
        receive(owner)
        expect(state().inflight, owner).toBe(true)
        expect(useChatStore.getState().sessions.s.live.text).toBe('working')
        expectCurrentBoundary()
      }
    }
    receive(current)
    // 실패 영수증은 입력의 응답을 정리하지만 턴은 닫지 않는다 — 끝은 채널 세션 idle 하나다.
    expect(state().inflight).toBe(true)
    expect(state().messages.find((m) => m.id === 'a:' + current)?.parts).toHaveLength(1)
    ingestChatEvent(channelStateEvent('s', 'idle', 'error'))
    expect(state().inflight).toBe(false)
  }
)

it('publishes a receipt and its live reset atomically when a subscriber starts the next input', () => {
  installChatStoreHarness()
  const commit = (id: string): void =>
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.committed',
        sessionId: 's',
        messageKey: 'u:' + id,
        messageId: 100,
        ids: [id],
        text: 'input',
        createdAt: 10
      })
    )
  const stream = (id: string): void => {
    commit(id)
    ingestChatEvent(channelStateEvent('s', 'running'))
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.delta',
        sessionId: 's',
        delta: { text: id },
        messageKey: 'a:' + id
      })
    )
    flushRaf()
  }
  stream('first')
  const unsubscribe = useChatStore.subscribe((next, previous) => {
    if (previous.sessions.s.session.inflight && !next.sessions.s.session.inflight) stream('next')
  })
  try {
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'error',
        sessionId: 's',
        messageKey: 'a:first',
        error: { category: 'stream_error', message: 'fault', retryable: true },
        failure: {
          failureId: 'failure',
          ownerUserMessageKey: 'u:first',
          assistantMessageKey: 'a:first',
          occurredAt: 10
        }
      })
    )
    // 실패 영수증은 턴을 닫지 않는다(D-003) — 끝의 idle 이 구독자의 다음 입력을 같은 발행에서 연다.
    expect(useChatStore.getState().sessions.s.session.inflight).toBe(true)
    ingestChatEvent(channelStateEvent('s', 'idle', 'error'))
    expect(useChatStore.getState().sessions.s.session.inflight).toBe(true)
    expect(useChatStore.getState().sessions.s.live.text).toBe('next')
  } finally {
    unsubscribe()
  }
})

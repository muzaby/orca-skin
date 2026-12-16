import { childMessageForParentToolRunId } from '../lib/transcriptIndex.legacy.testfixture'
import { beforeEach, describe, expect, it } from 'vitest'
import { chatActions, ingestChatEvent, useChatStore } from './chatStore'
import { flushRaf, installChatStoreHarness } from './chatStore.testHarness'
import { initialChatState } from '../reducer/chatReducer'
import { partsText } from '../lib/parts'
import { channelStateEvent, legacyToSessionEvent } from '../legacySessionEvent.testfixture'

beforeEach(() => installChatStoreHarness({ inflight: true, turnStartedAt: 1 }))

describe('chat entry update boundaries', () => {
  it('preserves the root and does not notify for reducer no-ops', () => {
    const before = useChatStore.getState()
    let notifications = 0
    const unsubscribe = useChatStore.subscribe(() => notifications++)
    try {
      chatActions.setDiffComparison({ kind: 'all' })
      chatActions.removeDiffRequirement('missing')
      chatActions.selectDiffRequirement('missing')
      expect(useChatStore.getState()).toBe(before)
      expect(notifications).toBe(0)
    } finally {
      unsubscribe()
    }
  })

  it('publishes completed text and cleared live preview together while preserving other entries', () => {
    const other = {
      session: { ...initialChatState, sessionId: 'other' },
      live: { text: '', reasoning: '', reasoningVisible: false },
      subagentMeta: {}
    }
    useChatStore.setState((state) => ({ sessions: { ...state.sessions, other } }))
    ingestChatEvent(
      legacyToSessionEvent({ type: 'message.delta', sessionId: 's', delta: { text: 'partial' } })
    )
    flushRaf()
    const observed: { text: string; live: string }[] = []
    const unsubscribe = useChatStore.subscribe((state) => {
      const entry = state.sessions.s
      observed.push({ text: partsText(entry.session.messages[0].parts), live: entry.live.text })
    })
    try {
      ingestChatEvent(
        legacyToSessionEvent({
          type: 'message.completed',
          sessionId: 's',
          message: { text: 'complete' }
        })
      )
      expect(observed).toEqual([{ text: 'complete', live: '' }])
      expect(useChatStore.getState().sessions.other).toBe(other)
    } finally {
      unsubscribe()
    }
  })

  it('preserves the main preview when a child completes and exposes its text only in the child transcript', () => {
    const other = {
      session: { ...initialChatState, sessionId: 'other' },
      live: { text: 'other preview', reasoning: '', reasoningVisible: false },
      subagentMeta: {}
    }
    useChatStore.setState((state) => ({ sessions: { ...state.sessions, other } }))
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.delta',
        sessionId: 's',
        delta: { text: 'main preview' }
      })
    )
    flushRaf()
    const mainLive = useChatStore.getState().sessions.s.live
    // 하위 세션 이벤트는 그 도구 호출을 가진 채널 세션으로만 라우팅된다 — 부모 호출을 먼저 둔다.
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'tool.call.started',
        sessionId: 's',
        toolRunId: 'parent-task',
        toolName: 'Task',
        args: {}
      })
    )

    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.completed',
        sessionId: 's',
        parentToolRunId: 'parent-task',
        message: { text: 'child complete' }
      })
    )

    const state = useChatStore.getState()
    const entry = state.sessions.s
    expect(entry.live).toBe(mainLive)
    expect(entry.live.text).toBe('main preview')
    expect(entry.session.messages.flatMap((message) => message.parts)).toEqual([
      { type: 'tool_call', toolRunId: 'parent-task', toolName: 'Task', args: {} },
      { type: 'text', text: 'child complete', parentToolRunId: 'parent-task' }
    ])
    expect(entry.session.messages.map((message) => partsText(message.parts))).toEqual([''])
    const child = childMessageForParentToolRunId(entry.session.messages, 'parent-task')
    expect(child).not.toBeNull()
    expect(partsText(child!.parts)).toBe('child complete')
    expect(state.sessions.other).toBe(other)
  })

  it('commits remaining text before the idle end settles the turn, then advances and sends the queued draft', () => {
    const { chatSend } = installChatStoreHarness({
      sessionId: null,
      inflight: true,
      turnStartedAt: 1
    })
    useChatStore.setState((state) => ({
      sessions: { ...state.sessions, next: { ...state.sessions.s } },
      pendingNewChatKey: 's',
      newChatQueue: [{ key: 'next', payload: { sessionId: null, projectId: null, text: 'next' } }]
    }))
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.delta',
        sessionId: 'unissued',
        delta: { text: 'remaining' }
      })
    )
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.reasoning.delta',
        sessionId: 'unissued',
        delta: { text: 'thinking' }
      })
    )
    flushRaf()
    const order: string[] = []
    const unsubscribe = useChatStore.subscribe((state) => {
      const entry = state.sessions.s
      expect(partsText(entry.session.messages[0].parts)).toBe('remaining')
      expect(entry.session.inflight).toBe(false)
      expect(entry.live).toEqual({ text: '', reasoning: '', reasoningVisible: false })
      order.push(state.pendingNewChatKey === 's' ? 'settled' : 'gate')
    })
    chatSend.mockImplementation(() => {
      expect(useChatStore.getState().pendingNewChatKey).toBe('next')
      order.push('send')
      return Promise.resolve()
    })
    try {
      // 턴 끝은 채널 세션 idle 하나다 — 사용량(telemetry)은 턴을 닫지 않는다(H10).
      ingestChatEvent(channelStateEvent('unissued', 'idle', 'end_turn'))
      expect(order).toEqual(['settled', 'gate', 'send'])
      expect(chatSend).toHaveBeenCalledExactlyOnceWith({
        sessionId: null,
        projectId: null,
        text: 'next'
      })
    } finally {
      unsubscribe()
    }
  })
})

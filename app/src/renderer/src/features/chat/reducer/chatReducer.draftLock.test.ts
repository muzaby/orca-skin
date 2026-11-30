// 0337 AC10·AC11: a new draft whose first send fails before a session exists keeps the
// conversation (sendCount) and releases the harness lock. Continuity drafts and sessions keep it.
import { describe, expect, it } from 'vitest'
import { chatReducer, initialChatState, type ChatAction, type ChatState } from './chatReducer'

const failure: ChatAction = {
  type: 'RECV_EVENT',
  event: {
    type: 'error',
    sessionId: 'draft',
    error: {
      category: 'stream_error',
      message: 'ECONNREFUSED: Unable to connect.',
      retryable: false
    }
  }
}

function sent(base: ChatState): ChatState {
  let state = chatReducer(base, { type: 'BEGIN_TURN' })
  state = chatReducer(state, {
    type: 'APPEND_COMMITTED_USER_MESSAGE',
    text: 'hello',
    clientId: 'c1'
  } as ChatAction)
  return state
}

describe('draft harness lock after a failed first send', () => {
  it('keeps the attempt count, shows the error and releases the lock after error + cancelled bubble', () => {
    let state = sent(initialChatState)
    expect(state.agentKindLocked).toBe(true)
    state = chatReducer(state, failure)
    state = chatReducer(state, { type: 'DROP_UNCOMMITTED_USER', clientId: 'c1' })
    expect(state.messages).toHaveLength(0)
    expect(state.sendCount).toBe(1)
    expect(state.error?.message).toBe('ECONNREFUSED: Unable to connect.')
    expect(state.agentKindLocked).toBe(false)
  })

  it('releases the lock when the first send is cancelled before a session exists', () => {
    const state = chatReducer(sent(initialChatState), { type: 'CANCEL_CHAT' })
    expect(state.agentKindLocked).toBe(false)
  })

  it.each(['forkFrom', 'handoffFrom'] as const)(
    'keeps a %s continuity draft locked to its source harness',
    (marker) => {
      const draft = { ...initialChatState, [marker]: 'parent', agentKindLocked: true }
      const state = chatReducer(sent(draft), failure)
      expect(state.agentKindLocked).toBe(true)
    }
  )

  it('keeps a session locked when its turn ends', () => {
    const session = { ...initialChatState, sessionId: 's1', agentKindLocked: true }
    const state = chatReducer(sent(session), failure)
    expect(state.agentKindLocked).toBe(true)
  })
})

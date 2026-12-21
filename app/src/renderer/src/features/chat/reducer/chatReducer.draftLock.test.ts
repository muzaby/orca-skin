// 0337 AC10: a new draft whose first send fails before a session exists keeps the attempt
// count and the error, so `/new` stays in the conversation view. The kind/harness lock stays as
// 0224 decided (“SDK init 전 실패 — 초안은 종류 잠금 유지”); releasing it is 0337 D-006 (OPEN).
import { describe, expect, it } from 'vitest'
import { chatReducer, initialChatState, type ChatAction, type ChatState } from './chatReducer'
import { legacyToSessionEvent } from '../legacySessionEvent.testfixture'

const failure: ChatAction = {
  type: 'RECV_EVENT',
  event: legacyToSessionEvent({
    type: 'error',
    sessionId: 'draft',
    error: {
      category: 'stream_error',
      message: 'ECONNREFUSED: Unable to connect.',
      retryable: false
    }
  })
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

describe('a failed first send before a session exists', () => {
  it('keeps the attempt count and the error after the cancelled bubble is dropped', () => {
    let state = chatReducer(sent(initialChatState), failure)
    state = chatReducer(state, { type: 'DROP_UNCOMMITTED_USER', clientId: 'c1' })
    expect(state.messages).toHaveLength(0)
    expect(state.sendCount).toBe(1)
    expect(state.error?.message).toBe('ECONNREFUSED: Unable to connect.')
    expect(state.agentKindLocked).toBe(true)
  })
})

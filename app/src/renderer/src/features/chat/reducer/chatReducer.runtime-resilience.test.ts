import type { TestWireEvent } from '../../../../../shared/test-wire-event.testfixture'
import { describe, expect, it } from 'vitest'
import type { LoadedSession } from '../../../../../shared/ipc'
import { type ChatAction, type ChatState, chatReducer, initialChatState } from './chatReducer'
import { legacyToSessionEvent } from '../legacySessionEvent.testfixture'

const recv = (event: TestWireEvent): ChatAction => ({
  type: 'RECV_EVENT',
  event: legacyToSessionEvent(event)
})

// 0067 pending-first — 구 SEND_USER_MESSAGE 의 테스트 등가물(BEGIN_TURN + echo 커밋 승격).
const sendUser = (s: ChatState, text: string): ChatState =>
  chatReducer(chatReducer(s, { type: 'BEGIN_TURN' }), {
    type: 'APPEND_COMMITTED_USER_MESSAGE',
    text
  })

describe('chatReducer runtime resilience', () => {
  it('turn.aborted 는 에러 없이 inflight 와 승인 게이트를 종료한다', () => {
    // 턴 끝은 채널 세션(state.sessionId) 의 idle 상태 갱신이다(0360 D-003) — 채널 세션을 먼저 세운다.
    const started = { ...sendUser(initialChatState, 'hi'), sessionId: 's1' }
    const next = chatReducer(
      {
        ...started,
        pendingAsks: [
          {
            requestId: 'a1',
            questions: [{ question: 'q', header: 'h', options: [], multiSelect: false }]
          }
        ]
      },
      recv({ type: 'turn.aborted', sessionId: 's1', reason: 'user_cancelled' })
    )

    expect(next.inflight).toBe(false)
    expect(next.error).toBeUndefined()
    expect(next.pendingAsks).toEqual([])
  })

  it('LOAD_SESSION 은 incomplete 메시지 마커를 보존한다', () => {
    const session: LoadedSession = {
      agentKind: 'code',
      id: 's1',
      backend: 'claude',
      title: null,
      providerKey: null,
      messages: [
        {
          id: 'a:stale',
          role: 'assistant',
          createdAt: 1,
          incomplete: true,
          parts: [{ type: 'text', text: 'partial' }]
        }
      ]
    }

    const next = chatReducer(initialChatState, { type: 'LOAD_SESSION', session })
    expect(next.messages[0]).toMatchObject({ role: 'assistant', incomplete: true })
  })
})

it('turn.retrying 은 inflight 를 유지하며 retry 표시 상태를 세팅하고 턴이 끝나면 지운다', () => {
  // 턴 끝은 채널 세션(state.sessionId)의 idle 상태 갱신이다(0360 D-003).
  const started = { ...sendUser(initialChatState, 'hi'), sessionId: 's1' }
  const retrying = chatReducer(
    started,
    recv({
      type: 'turn.retrying',
      sessionId: 's1',
      attempt: 1,
      maxRetries: 2,
      error: { category: 'stream_error', message: 'retry', retryable: true }
    })
  )

  expect(retrying.inflight).toBe(true)
  expect(retrying.retry).toEqual({ attempt: 1, max: 2, category: 'stream_error' })

  const done = chatReducer(retrying, recv({ type: 'turn.ended', sessionId: 's1' }))
  expect(done.retry).toBeUndefined()
})

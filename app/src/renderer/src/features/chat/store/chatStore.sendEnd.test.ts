// 0367 VP-09 · MD-03 — 끝 갱신 없이 끝난 보내기의 마감(단위 시험): 남은 라이브 조각, 이어가기 초안, 새 대화 차례.

import { beforeEach, describe, expect, it } from 'vitest'
import type { Message } from '../reducer/chatReducer'
import { chatActions, ingestChatEvent, useChatStore, type SessionEntry } from './chatStore'
import { flushRaf, installChatStoreHarness, type ChatStoreHarness } from './chatStore.testHarness'

type Json = Record<string, unknown>
const ERROR = { category: 'stream_error', message: '실행 오류', retryable: false }

let harness: ChatStoreHarness
let revision = 0
beforeEach(() => {
  revision = 0
  harness = installChatStoreHarness()
})

const entry = (key = 's'): SessionEntry => useChatStore.getState().sessions[key]!
const ingest = (...events: Json[]): void => {
  for (const event of events) {
    ingestChatEvent({ sessionId: 's', ...event } as never)
    flushRaf()
  }
}
const activity = (
  foreground: 'idle' | 'preparing',
  sessionId = 's',
  transport: 'idle' | 'listening' = 'idle'
): Json => ({
  type: 'session.activity',
  sessionId,
  oo: {
    activity: {
      sessionId,
      revision: (revision += 1),
      foreground,
      transport,
      queuedCount: 0,
      deliveryPendingCount: 0,
      residualCount: 0,
      backgroundTaskCount: 0
    }
  }
})
const running = { type: 'session.state', acp: { sessionUpdate: 'state_update', state: 'running' } }
/** 확정되지 않은 답변 글이 화면에 남아 있다. */
const leaveLiveText = (): void =>
  useChatStore.setState((state) => ({
    sessions: {
      ...state.sessions,
      s: { ...state.sessions.s!, live: { ...state.sessions.s!.live, text: '남은 글' } }
    }
  }))
const sentMessage = (): Message => entry().session.messages.at(-1)!
/** 보낸 입력의 실패 영수증. */
const failed = (): Json => ({
  type: 'session.state',
  oo: {
    messageKey: 'a:f',
    error: ERROR,
    failure: {
      failureId: 'f',
      occurredAt: 1,
      ownerUserMessageKey: sentMessage().id,
      assistantMessageKey: 'a:f'
    }
  }
})

describe('남은 라이브 조각', () => {
  it.each<[string, () => Json[]]>([
    [
      '거절',
      () => [{ type: 'prompt.cancelled', oo: { ids: [sentMessage().clientId], error: ERROR } }]
    ],
    ['사유 없는 회수', () => [{ type: 'prompt.cancelled', oo: { ids: [sentMessage().clientId] } }]],
    ['running 없이 풀린 점유', () => [activity('preparing'), activity('idle')]],
    ['실패 영수증', () => [failed()]]
  ])('%s에 끝나면 비운다', (_label, events) => {
    chatActions.send('질문')
    leaveLiveText()
    ingest(...events())
    expect(entry().session.inflight).toBe(false)
    expect(entry().live.text).toBe('')
  })

  it('진행이 이어지면 그대로 둔다', () => {
    chatActions.send('질문')
    ingest(activity('preparing'), running)
    expect(chatActions.send('다음')).toBe(true)
    leaveLiveText()
    ingest(activity('idle'), failed(), {
      type: 'prompt.cancelled',
      oo: { ids: [entry().pendingSteer![0]!.id] }
    })
    expect(entry().session.inflight).toBe(true)
    expect(entry().live.text).toBe('남은 글')
  })
})

describe('이어가기 초안', () => {
  it('보내기와 같은 단계를 지난다 — 받은 뒤 점유가 풀리면 꺼지고 다음 새 대화가 나간다', () => {
    const user = (id: string): Message => ({
      id,
      role: 'user',
      createdAt: 1,
      parts: [{ type: 'text', text: id }]
    })
    useChatStore.setState((state) => ({
      sessions: {
        ...state.sessions,
        s: {
          ...state.sessions.s!,
          session: { ...state.sessions.s!.session, messages: [user('u:1'), user('u:2')] }
        }
      }
    }))
    expect(chatActions.startHandoff()).toBe(true)
    const draft = useChatStore.getState().pendingNewChatKey!
    expect(entry(draft).session).toMatchObject({ inflight: true, sendStage: 'sent' })
    chatActions.newChat()
    expect(chatActions.send('다음 새 대화')).toBe(true)
    expect(harness.chatSend).toHaveBeenCalledTimes(1)
    // 앞 대화의 끝 갱신은 이 초안의 것이 아니다.
    ingest(activity('preparing', draft), {
      type: 'session.state',
      sessionId: 'elsewhere',
      acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
    expect(entry(draft).session.inflight).toBe(true)
    expect(harness.chatSend).toHaveBeenCalledTimes(1)
    ingest(activity('idle', draft))
    expect(entry(draft).session.inflight).toBe(false)
    expect(harness.chatSend).toHaveBeenCalledTimes(2)
  })
})

describe('멈춤', () => {
  it('세션이 있는 대화의 멈춤은 에이전트에 닿고 그 보내기를 끝낸다', () => {
    chatActions.send('질문')
    chatActions.cancel()
    expect(window.oo.chat.cancel).toHaveBeenCalledWith('s')
    expect(entry().session).toMatchObject({ inflight: false, sendStage: 'stopped' })
  })
})

describe('새 대화의 차례', () => {
  beforeEach(() => {
    harness = installChatStoreHarness({ sessionId: null })
  })

  it('첫 메시지의 진행 중에는 같은 초안에서 또 보내지 않는다', () => {
    expect(chatActions.send('첫 메시지')).toBe(true)
    expect(chatActions.send('또 보내기')).toBe(false)
    expect(harness.chatSend).toHaveBeenCalledTimes(1)
  })

  it('세션 id 전에 멈춰도 첫 보내기가 끝날 때까지 같은 초안에서 또 보내지 않는다', () => {
    chatActions.send('첫 메시지')
    const draft = useChatStore.getState().pendingNewChatKey!
    chatActions.cancel()
    expect(entry(draft).session.inflight).toBe(false)
    expect(chatActions.send('또 보내기')).toBe(false)
    expect(useChatStore.getState().newChatQueue).toEqual([])
    ingest(activity('preparing', draft), activity('idle', draft))
    expect(chatActions.send('또 보내기')).toBe(true)
    expect(harness.chatSend.mock.calls.map(([payload]) => payload.clientKey)).toEqual([
      draft,
      draft
    ])
  })

  it('이 창에 없는 세션의 끝과 회수는 멈춘 새 대화의 차례를 넘기지 않는다', () => {
    chatActions.send('첫 메시지')
    chatActions.cancel()
    chatActions.newChat()
    expect(chatActions.send('다음 새 대화')).toBe(true)
    ingest(
      {
        type: 'session.state',
        sessionId: 'elsewhere',
        acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
      },
      { type: 'prompt.cancelled', sessionId: 'elsewhere', oo: { ids: ['다른 입력'] } }
    )
    expect(harness.chatSend).toHaveBeenCalledTimes(1)
  })

  it('답변 중이면 보내기 차례가 먼저 풀려도 또 보내지 않는다', () => {
    chatActions.send('첫 메시지')
    // 세션 id 를 모르는 채 답변이 시작되고 오류가 차례를 풀었다.
    ingest(
      { ...running, sessionId: 'unknown' },
      { type: 'session.state', sessionId: 'unknown', oo: { error: ERROR } }
    )
    const { activeKey, pendingNewChatKey } = useChatStore.getState()
    expect(pendingNewChatKey).toBeNull()
    expect(entry(activeKey).session).toMatchObject({ sessionId: null, inflight: true })
    expect(chatActions.send('또 보내기')).toBe(false)
  })

  it('멈춘 새 대화의 채널이 일을 놓은 뒤에 다음 새 대화가 나간다', () => {
    chatActions.send('첫 메시지')
    const draft = useChatStore.getState().pendingNewChatKey!
    ingest(activity('preparing', draft))
    chatActions.cancel()
    chatActions.newChat()
    expect(chatActions.send('다음 새 대화')).toBe(true)
    ingest(activity('preparing', draft), activity('idle', draft, 'listening'))
    expect(harness.chatSend).toHaveBeenCalledTimes(1)
    ingest(activity('idle', draft))
    expect(harness.chatSend).toHaveBeenCalledTimes(2)
  })
})

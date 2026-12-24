// 0367 ST-01 · SD-01 — 진행은 보낸 순간 켜지고, 무엇이 끄는지는 그 입력의 단계가 정한다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 실제 화면 store(`chatActions.send` · `chatActions.cancel` · `ingestChatEvent`)에 창 세션 이벤트를 넣고 진행 표시(`inflight`)를 본다.
// - 단계: 보냄(에이전트가 아직 받지 않았다) → 받음(준비를 시작했거나 대기열에 올렸다) → 답변 중(`running` 을 보았다).
// - `running` 을 본 진행은 끝 갱신(`idle` 끝 사유) 하나만 끈다. 그 전에는 거절 · 오류 · 실패 영수증도 끄고, 받은 뒤에는 빈
//   점유(foreground · transport 모두 idle)도 끈다 — `running` 이 오지 않는 길이 있기 때문이다.
// - `running` 전에 오는 끝 갱신은 앞 응답의 늦은 끝이다. 에이전트가 받기 전에 오는 빈 점유도 앞 응답의 것이다.
// - 이 창이 멈춘 뒤 늦은 `running` 이 켠 표시는 끝 갱신이나 빈 점유로 꺼진다.
// - 세션 id 전의 멈춤은 에이전트에 닿지 않는다(ΔV1) — 첫 보내기가 끝날 때까지 같은 초안에서 또 보내지 않고, 세션 id 가 오면
//   진행을 잇는다.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { initialChatState, type ChatState } from '../reducer/chatReducer'
import {
  chatActions,
  failedNewChatDraftKey,
  ingestChatEvent,
  onHostLifecycle,
  subscribeTurnEnd,
  useChatStore
} from './chatStore'
import { flushRaf, installChatStoreHarness } from './chatStore.testHarness'

type Json = Record<string, unknown>
const ERROR = { category: 'stream_error', message: '하네스 실행 오류', retryable: false }

afterEach(() => {
  vi.useRealTimers()
  useChatStore.setState({ sessions: {} } as never)
})

const current = (): ChatState => {
  const { sessions, activeKey } = useChatStore.getState()
  return sessions[activeKey]!.session
}
const on = (): boolean => current().inflight
/** 이 창이 마지막으로 보낸 메시지. */
const sent = (): ChatState['messages'][number] =>
  current().messages.findLast((message) => message.role === 'user')!
const ingest = (...events: Json[]): void => {
  for (const event of events) {
    ingestChatEvent({ sessionId: 's', ...event } as never)
    flushRaf()
  }
}

let revision = 0
const activity = (foreground: 'idle' | 'preparing', sessionId = 's'): Json => ({
  type: 'session.activity',
  sessionId,
  oo: {
    activity: {
      sessionId,
      revision: (revision += 1),
      foreground,
      transport: 'idle',
      queuedCount: 0,
      deliveryPendingCount: 0,
      residualCount: 0,
      backgroundTaskCount: 0
    }
  }
})
const state = (value: 'running' | 'idle', stopReason?: string): Json => ({
  type: 'session.state',
  acp: { sessionUpdate: 'state_update', state: value, ...(stopReason ? { stopReason } : {}) }
})
const queued = (): Json => ({
  type: 'prompt.queued',
  acp: [{ type: 'text', text: '질문' }],
  oo: { id: sent().clientId, createdAt: 1 }
})
const accepted = (): Json => ({
  type: 'prompt.accepted',
  acp: { messageId: 'native' },
  oo: { ids: [sent().clientId], messageKey: 'u:k', rowId: 1, createdAt: 1, text: '질문' }
})
const refused = (): Json => ({
  type: 'prompt.cancelled',
  oo: { ids: [sent().clientId], error: ERROR }
})
const receipt = (): Json => ({
  type: 'session.state',
  oo: {
    messageKey: 'a:f',
    error: ERROR,
    failure: {
      failureId: 'f',
      occurredAt: 1,
      ownerUserMessageKey: sent().id,
      assistantMessageKey: 'a:f'
    }
  }
})

/** 저장된 대화 하나를 보고 있다. */
function open(): void {
  revision = 0
  installChatStoreHarness()
}

describe('0367 ST-01 단계 × 들어온 것 → 진행 표시', () => {
  const STAGES = {
    보냄: () => [],
    받음: () => [activity('preparing')],
    '대기열에 오름': () => [queued()],
    '답변 중': () => [activity('preparing'), accepted(), state('running')]
  } satisfies Record<string, () => Json[]>
  const ARRIVALS = {
    '끝 갱신': () => ingest(state('idle', 'end_turn')),
    '빈 점유': () => ingest(activity('idle')),
    '턴 오류': () => ingest({ type: 'session.state', oo: { error: ERROR } }),
    '실패 영수증': () => ingest(receipt()),
    거절: () => ingest(refused()),
    '호스트 잃음': () => onHostLifecycle({ kind: 'exited', host: 'agent' } as never),
    중단: () => chatActions.cancel()
  } satisfies Record<string, () => void>
  // 켜져 있으면 true. 순서는 STAGES 와 같다: 보냄 · 받음 · 대기열에 오름 · 답변 중.
  const EXPECTED: Record<keyof typeof ARRIVALS, readonly boolean[]> = {
    '끝 갱신': [true, true, true, false],
    '빈 점유': [true, false, false, true],
    '턴 오류': [false, false, false, true],
    '실패 영수증': [false, false, false, true],
    거절: [false, false, false, true],
    '호스트 잃음': [false, false, false, false],
    중단: [false, false, false, false]
  }
  const rows = Object.keys(ARRIVALS).flatMap((arrival) =>
    Object.keys(STAGES).map((stage, index) => ({
      stage: stage as keyof typeof STAGES,
      arrival: arrival as keyof typeof ARRIVALS,
      progress: EXPECTED[arrival as keyof typeof ARRIVALS][index]!
    }))
  )

  it.each(rows)('$stage + $arrival → $progress', ({ stage, arrival, progress }) => {
    open()
    expect(chatActions.send('질문')).toBe(true)
    expect(on()).toBe(true)
    ingest(...STAGES[stage]())
    expect(on()).toBe(true)
    ARRIVALS[arrival]()
    expect(on()).toBe(progress)
  })
})

describe('0367 ST-01 보내기 수명', () => {
  it('시작 시각과 전송 앵커는 보낸 순간 한 번 선다 — running 이 다시 세우지 않는다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000)
    open()
    chatActions.send('질문')
    const { sendCount, turnStartedAt } = current()
    expect(turnStartedAt).toBe(1_000)
    expect(sendCount).toBe(initialChatState.sendCount + 1)
    vi.setSystemTime(9_000)
    ingest(activity('preparing'), accepted(), state('running'))
    expect(current()).toMatchObject({ inflight: true, turnStartedAt: 1_000, sendCount })
  })

  it('이 창이 보내지 않은 응답은 running 에서 켜진다', () => {
    open()
    ingest(activity('preparing'))
    expect(on()).toBe(false)
    ingest(state('running'))
    expect(on()).toBe(true)
    ingest(state('idle', 'end_turn'))
    expect(on()).toBe(false)
  })

  it('앞 응답의 늦은 끝도 세션 완료로 센다 — 방금 보낸 진행은 그대로다', () => {
    open()
    const done: string[] = []
    const unsubscribe = subscribeTurnEnd((sessionId) => done.push(sessionId))
    try {
      chatActions.send('질문')
      ingest(state('idle', 'end_turn'))
      expect(done).toEqual(['s'])
      expect(on()).toBe(true)
    } finally {
      unsubscribe()
    }
  })

  it('답변 중 대기 줄에 넣은 메시지를 거둬도 진행은 그대로다', () => {
    open()
    chatActions.send('질문')
    ingest(activity('preparing'), accepted(), state('running'))
    expect(chatActions.send('다음 질문')).toBe(true)
    const waiting = useChatStore.getState().sessions.s!.pendingSteer!
    expect(waiting).toHaveLength(1)
    ingest({ type: 'prompt.cancelled', oo: { ids: [waiting[0]!.id] } })
    expect(on()).toBe(true)
  })

  it.each([
    ['끝 갱신', () => state('idle', 'cancelled')],
    ['빈 점유', () => activity('idle')]
  ])('멈춘 뒤 늦은 running 이 켠 표시는 %s에 꺼진다', (_what, end) => {
    open()
    chatActions.send('질문')
    ingest(activity('preparing'), accepted())
    chatActions.cancel()
    expect(on()).toBe(false)
    ingest(state('running'))
    expect(on()).toBe(true)
    ingest(end())
    expect(on()).toBe(false)
  })

  it('멈춘 뒤 다시 보내면 앞 응답의 늦은 끝이 새 진행을 끄지 않는다', () => {
    open()
    chatActions.send('질문')
    ingest(activity('preparing'), accepted(), state('running'))
    chatActions.cancel()
    chatActions.send('다시')
    expect(on()).toBe(true)
    ingest(state('idle', 'cancelled'), activity('idle'))
    expect(on()).toBe(true)
    ingest(activity('preparing'), state('running'), state('idle', 'end_turn'))
    expect(on()).toBe(false)
  })
})

describe('0367 ST-01 새 대화', () => {
  /** 새 대화 하나를 보냈다 — 세션 id 는 아직 없다. */
  const start = (text: string): string => {
    chatActions.newChat()
    expect(chatActions.send(text)).toBe(true)
    return useChatStore.getState().activeKey
  }

  it('첫 메시지를 보낸 순간 켜지고, 거절되면 꺼지며 실패한 초안이 된다', () => {
    open()
    const key = start('첫 메시지')
    expect(on()).toBe(true)
    expect(failedNewChatDraftKey(useChatStore.getState())).toBeNull()
    ingest({ ...refused(), sessionId: '' })
    expect(on()).toBe(false)
    expect(failedNewChatDraftKey(useChatStore.getState())).toBe(key)
  })

  it('세션 id 를 받지 못하고 점유가 풀리면 꺼지고, 기다리던 다음 새 대화가 나간다', () => {
    revision = 0
    const { chatSend } = installChatStoreHarness()
    const first = start('첫 대화')
    const second = start('다음 대화')
    expect(chatSend).toHaveBeenCalledTimes(1)
    ingest(activity('preparing', first), activity('idle', first))
    const { sessions } = useChatStore.getState()
    expect(sessions[first]!.session.inflight).toBe(false)
    expect(sessions[second]!.session.inflight).toBe(true)
    expect(chatSend).toHaveBeenCalledTimes(2)
  })

  it('이 창에 없는 세션의 점유와 끝은 준비 중인 새 대화에 닿지 않는다', () => {
    open()
    const key = start('첫 메시지')
    ingest(activity('preparing', 'elsewhere'), activity('idle', 'elsewhere'))
    ingest({ ...state('idle', 'end_turn'), sessionId: 'elsewhere' })
    expect(on()).toBe(true)
    expect(useChatStore.getState().pendingNewChatKey).toBe(key)
  })
})

describe('0367 ST-01 세션 id 전에 멈춘 새 대화', () => {
  const named = (): Json => ({ type: 'session.info', sessionId: 'n1', oo: { patch: {} } })
  const failedDraft = (): string | null => failedNewChatDraftKey(useChatStore.getState())
  /** 새 대화의 첫 메시지를 보내고 세션 id 를 받기 전에 멈췄다. */
  const stopEarly = (): {
    key: string
    chatSend: ReturnType<typeof installChatStoreHarness>['chatSend']
  } => {
    revision = 0
    const { chatSend } = installChatStoreHarness()
    chatActions.newChat()
    expect(chatActions.send('첫 메시지')).toBe(true)
    const key = useChatStore.getState().activeKey
    ingest(activity('preparing', key))
    chatActions.cancel()
    expect(on()).toBe(false)
    return { key, chatSend }
  }

  it('첫 보내기가 끝나기 전에는 또 보내지 않고, 실패한 초안도 아니다', () => {
    const { key, chatSend } = stopEarly()
    expect(failedDraft()).toBeNull()
    expect(chatActions.send('다시')).toBe(false)
    expect(chatSend).toHaveBeenCalledTimes(1)
    expect(useChatStore.getState()).toMatchObject({
      activeKey: key,
      pendingNewChatKey: key,
      newChatQueue: []
    })
    expect(current().messages).toHaveLength(1)
  })

  it.each<[string, () => Json[]]>([
    ['점유', () => [activity('preparing', 'elsewhere'), activity('idle', 'elsewhere')]],
    ['끝', () => [{ ...state('idle', 'end_turn'), sessionId: 'elsewhere' }]],
    ['회수', () => [{ ...refused(), sessionId: 'elsewhere', oo: { ids: ['다른 입력'] } }]]
  ])('이 창에 없는 세션의 %s 은(는) 멈춘 새 대화에도 닿지 않는다', (_what, events) => {
    const { key, chatSend } = stopEarly()
    ingest(...events())
    expect(failedDraft()).toBeNull()
    expect(chatActions.send('다시')).toBe(false)
    ingest(named())
    expect(useChatStore.getState().activeKey).toBe('n1')
    expect(current()).toMatchObject({ sessionId: 'n1', inflight: true })
    expect(current().messages).toHaveLength(1)
    expect(chatSend.mock.calls.map(([payload]) => payload.clientKey)).toEqual([key])
  })

  it.each<[string, (key: string) => Json]>([
    ['점유가 풀리면', (key) => activity('idle', key)],
    ['거절되면', (key) => ({ ...refused(), sessionId: key })],
    ['턴 오류가 오면', (key) => ({ type: 'session.state', sessionId: key, oo: { error: ERROR } })]
  ])('%s 실패한 초안이 되고, 같은 초안에서 다시 보낸다', (_what, end) => {
    const { key, chatSend } = stopEarly()
    ingest(end(key))
    expect(on()).toBe(false)
    expect(failedDraft()).toBe(key)
    expect(chatActions.send('다시')).toBe(true)
    expect(on()).toBe(true)
    expect(useChatStore.getState().activeKey).toBe(key)
    expect(chatSend.mock.calls.map(([payload]) => payload.clientKey)).toEqual([key, key])
  })

  it('세션 id 를 받으면 보낸 순간부터 이어진 진행이다 — 다음 메시지는 그 대화의 대기 줄에 선다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000)
    const { chatSend } = stopEarly()
    const { sendCount } = current()
    vi.setSystemTime(9_000)
    ingest(named())
    expect(current()).toMatchObject({ sessionId: 'n1', inflight: true, turnStartedAt: 1_000 })
    expect(chatActions.send('다음')).toBe(true)
    expect(chatSend.mock.calls.at(-1)![0]).toMatchObject({ sessionId: 'n1' })
    expect(useChatStore.getState().sessions.n1!.pendingSteer).toHaveLength(1)
    expect(current().messages).toHaveLength(1)
    ingest({ ...state('running'), sessionId: 'n1' })
    expect(current()).toMatchObject({ inflight: true, turnStartedAt: 1_000, sendCount })
    ingest({ ...state('idle', 'end_turn'), sessionId: 'n1' })
    expect(on()).toBe(false)
  })

  it('이어진 진행도 에이전트가 답변 없이 일을 놓으면 꺼진다', () => {
    stopEarly()
    ingest(named())
    expect(on()).toBe(true)
    ingest(activity('idle', 'n1'))
    expect(on()).toBe(false)
  })

  it('세션 id 를 받은 뒤의 멈춤은 에이전트에 닿고, 다음 session.info 가 되돌리지 않는다', () => {
    stopEarly()
    const { cancel } = window.oo.chat
    expect(cancel).not.toHaveBeenCalled()
    ingest(named())
    chatActions.cancel()
    expect(cancel).toHaveBeenCalledWith('n1')
    ingest(named())
    expect(on()).toBe(false)
  })
})

// 0367 VP-08 · MD-02 — 보낸 입력의 단계(`sendStage`)와 진행 표시(`inflight`)가 함께 옮겨 가는 자리(단위 시험).

import { describe, expect, it } from 'vitest'
import type { LoadedSession } from '../../../../../shared/ipc'
import { userMessageId } from '../../../../../shared/message-id'
import type { SessionEvent } from '../../../../../shared/session-events'
import { awaitsRunning, sendOutstanding } from '../lib/sessionEventState'
import { chatReducer, initialChatState, type ChatState } from './chatReducer'

type Json = Record<string, unknown>
const ERROR = { category: 'stream_error', message: '실행 오류', retryable: false } as const
const recv = (state: ChatState, event: Json): ChatState =>
  chatReducer(state, {
    type: 'RECV_EVENT',
    event: { sessionId: 's', ...event } as unknown as SessionEvent
  })

const activity = (foreground: string, transport = 'idle', revision = 1): Json => ({
  type: 'session.activity',
  oo: {
    activity: {
      sessionId: 's',
      revision,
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
const idle = (stopReason: string): Json => ({
  type: 'session.state',
  acp: { sessionUpdate: 'state_update', state: 'idle', stopReason }
})
const failure = (owner: string): Json => ({
  type: 'session.state',
  oo: {
    messageKey: 'a:f',
    error: ERROR,
    failure: {
      failureId: 'f',
      occurredAt: 1,
      ownerUserMessageKey: owner,
      assistantMessageKey: 'a:f'
    }
  }
})

const KEY = userMessageId(['c1'])
/** 이 창이 'c1' 을 보낸 대화. 메인 승인과 하위 작업 승인이 하나씩 떠 있다. */
function sentChat(over: Partial<ChatState> = {}): ChatState {
  const started = chatReducer({ ...initialChatState, sessionId: 's' }, { type: 'BEGIN_TURN' })
  const state = chatReducer(started, {
    type: 'APPEND_COMMITTED_USER_MESSAGE',
    text: '질문',
    clientId: 'c1',
    pending: true
  })
  return {
    ...state,
    turnStartedAt: 1_000,
    worktreePrepareStep: 'worktree',
    retry: { attempt: 1, max: 3, category: 'stream_error' },
    pendingToolApprovals: [
      { approvalId: 'main', toolName: 'Bash', input: {} },
      {
        approvalId: 'child',
        toolName: 'Bash',
        input: {},
        providerRequest: { requestId: 'r', toolUseId: 't', agentId: 'a', generation: 'g' }
      }
    ] as unknown as ChatState['pendingToolApprovals'],
    ...over
  }
}
const approvals = (state: ChatState): string[] =>
  state.pendingToolApprovals.map((approval) => approval.approvalId)
/** 진행이 꺼진 뒤의 모양 — 턴에 묶인 값이 비고 하위 작업의 승인만 남는다. */
function expectOff(state: ChatState): void {
  expect(state).toMatchObject({
    inflight: false,
    sendStage: null,
    turnInputKeys: [],
    turnProviderKey: null,
    turnStartedAt: null,
    worktreePrepareStep: null
  })
  expect(state.retry).toBeUndefined()
  expect(approvals(state)).toEqual(['child'])
}
/** 진행과 턴에 묶인 값이 그대로다. */
function expectOn(state: ChatState, sendStage: ChatState['sendStage']): void {
  expect(state).toMatchObject({ inflight: true, sendStage, turnInputKeys: [KEY] })
  expect(state.turnStartedAt).toBe(1_000)
  expect(approvals(state)).toEqual(['main', 'child'])
}

describe('보내기', () => {
  it('BEGIN_TURN 은 진행을 켜고 앞 턴의 값을 지운다', () => {
    const before = sentChat({ sendStage: null, inflight: false, error: ERROR })
    const next = chatReducer(before, { type: 'BEGIN_TURN' })
    expect(next).toMatchObject({
      inflight: true,
      sendStage: 'sent',
      turnInputKeys: [],
      agentKindLocked: true,
      sendCount: before.sendCount + 1,
      openCodeTodoTurnStartIndex: before.messages.length,
      worktreePrepareStep: null
    })
    expect(next.turnStartedAt).toBeGreaterThan(1_000)
    expect(next.error).toBeUndefined()
    expect(next.retry).toBeUndefined()
  })

  it('보류 버블은 전송 앵커를 다시 올리지 않는다', () => {
    const started = chatReducer({ ...initialChatState, sessionId: 's' }, { type: 'BEGIN_TURN' })
    expect(sentChat().sendCount).toBe(started.sendCount)
  })
})

describe('에이전트가 받는 자리', () => {
  it('준비 시작과 대기열 등록이 단계를 옮긴다 — 진행이 꺼져 있으면 옮기지 않는다', () => {
    expectOn(recv(sentChat(), activity('preparing')), 'taken')
    expectOn(recv(sentChat(), { type: 'prompt.queued', oo: { id: 'c1' } }), 'taken')
    const off = { ...initialChatState, sessionId: 's' }
    expect(recv(off, { type: 'prompt.queued', oo: { id: 'c1' } })).toBe(off)
    expect(recv(off, activity('preparing'))).toMatchObject({ inflight: false, sendStage: null })
  })

  it('받기 전의 빈 점유는 그대로 두고, 받은 뒤의 빈 점유는 끈다', () => {
    expectOn(recv(sentChat(), activity('idle')), 'sent')
    const off = recv(sentChat({ sendStage: 'taken' }), activity('idle'))
    expectOff(off)
    expect(off.activity).toMatchObject({ foreground: 'idle', transport: 'idle', revision: 1 })
  })

  it('이미 본 점유는 아무것도 바꾸지 않는다', () => {
    const state = recv(sentChat(), activity('preparing', 'idle', 5))
    expect(recv(state, activity('idle', 'idle', 5))).toBe(state)
  })
})

describe('running', () => {
  it.each(['sent', 'taken'] as const)(
    '%s 의 응답이 시작되면 준비·재시도 안내만 걷는다',
    (stage) => {
      const before = sentChat({ sendStage: stage })
      const next = recv(before, running)
      expectOn(next, null)
      expect(next.sendCount).toBe(before.sendCount)
      expect(next.worktreePrepareStep).toBeNull()
      expect(next.retry).toBeUndefined()
    }
  )

  it.each([null, 'stopped'] as const)('꺼져 있으면 새로 켠다 — 단계(%s)는 그대로다', (stage) => {
    const before = { ...initialChatState, sessionId: 's', sendStage: stage, error: ERROR }
    const next = recv(before, running)
    expect(next).toMatchObject({ inflight: true, sendStage: stage, sendCount: 1 })
    expect(next.turnStartedAt).not.toBeNull()
    expect(next.error).toBeUndefined()
  })
})

describe('끝 갱신', () => {
  it.each(['sent', 'taken'] as const)('%s 에 온 끝은 앞 응답의 것이다', (stage) => {
    const before = sentChat({ sendStage: stage })
    const ended = recv(before, idle('end_turn'))
    expectOn(ended, stage)
    expect(ended.turnEndTick).toBe(before.turnEndTick + 1)
    expect(recv(before, idle('cancelled')).turnEndTick).toBe(before.turnEndTick)
  })

  it.each([null, 'stopped'] as const)('켜진 진행(단계 %s)을 끈다', (stage) => {
    const before = sentChat({ sendStage: stage })
    const ended = recv(before, idle('end_turn'))
    expectOff(ended)
    expect(ended.turnEndTick).toBe(before.turnEndTick + 1)
  })
})

describe('running 없이 끝나는 자리', () => {
  it('턴 오류 — 답변 중이면 오류만 남긴다', () => {
    const event = { type: 'session.state', oo: { error: ERROR } }
    const off = recv(sentChat(), event)
    expectOff(off)
    expect(off.error).toEqual(ERROR)
    const on = recv(sentChat({ sendStage: null }), event)
    expectOn(on, null)
    expect(on.error).toEqual(ERROR)
  })

  it('실패 영수증 — 이 입력의 것만, 답변 중이 아닐 때만 끈다', () => {
    expectOff(recv(sentChat(), failure(KEY)))
    expectOn(recv(sentChat(), failure('u:other')), 'sent')
    expectOn(recv(sentChat({ sendStage: null }), failure(KEY)), null)
  })

  it('회수 — 보낸 입력이 모두 사라졌을 때만 끈다', () => {
    const cancelled = (oo: Json = {}): Json => ({
      type: 'prompt.cancelled',
      oo: { ids: ['c1'], ...oo }
    })
    expectOff(recv(sentChat({ turnInputKeys: [] }), cancelled()))
    const refused = recv(sentChat({ turnInputKeys: [] }), cancelled({ error: ERROR }))
    expectOff(refused)
    expect(refused.error).toEqual(ERROR)
    // 사유 없는 회수는 앞서 온 오류를 지우지 않는다.
    expect(recv(sentChat({ turnInputKeys: [], error: ERROR }), cancelled()).error).toEqual(ERROR)
    const waiting = sentChat()
    expect(recv(waiting, cancelled())).toBe(waiting)
    const answering = sentChat({ sendStage: null, turnInputKeys: [] })
    expect(recv(answering, cancelled())).toBe(answering)
    expect(recv(answering, cancelled({ error: ERROR }))).toMatchObject({
      inflight: true,
      error: ERROR
    })
  })

  it('중단 — 꺼지고 멈춘 단계가 남는다', () => {
    const stopped = chatReducer(sentChat(), { type: 'CANCEL_CHAT' })
    expectOff({ ...stopped, sendStage: null })
    expect(stopped.sendStage).toBe('stopped')
  })
})

describe('세션 id 전의 멈춤', () => {
  const draft = (over: Partial<ChatState> = {}): ChatState => sentChat({ sessionId: null, ...over })
  const stop = (state: ChatState): ChatState => chatReducer(state, { type: 'HIDE_PROGRESS' })
  const queued = { type: 'prompt.queued', oo: { id: 'c1', createdAt: 1 } }
  const recalled = { type: 'prompt.cancelled', oo: { ids: ['c1'] } }

  it.each([
    ['sent', true, 'sent'],
    ['taken', true, 'taken'],
    // 답변이 이미 시작됐거나 멈춘 뒤 다시 켜진 진행이다.
    [null, true, 'taken'],
    ['stopped', true, 'taken'],
    // 끝난 보내기를 되살리지 않는다.
    [null, false, null],
    ['stopped', false, 'stopped']
  ] as const)('단계 %s · 진행 %s 은 표시만 끈다 → %s', (sendStage, inflight, after) => {
    const before = draft({ sendStage, inflight })
    const stopped = stop(before)
    expect(stopped).toEqual({ ...before, inflight: false, sendStage: after })
    expect(sendOutstanding(stopped)).toBe(sendOutstanding(before))
  })

  it.each<[string, Json]>([
    ['세션 id', { type: 'session.info', oo: { patch: {} } }],
    ['running', running],
    ['running 전의 끝', idle('cancelled')],
    ['대기열 등록', queued],
    ['준비 시작', activity('preparing')],
    ['빈 점유', activity('idle')],
    ['회수', recalled],
    ['오류', { type: 'session.state', oo: { error: ERROR } }],
    ['실패 영수증', failure(KEY)]
  ])('%s 이(가) 오면 멈추지 않은 초안과 같은 상태가 된다', (_name, event) => {
    for (const sendStage of ['sent', 'taken'] as const) {
      const kept = recv(draft({ sendStage }), event)
      const stopped = recv(stop(draft({ sendStage })), event)
      // 세션 id 나 running 이 오기 전까지 표시만 다르다.
      const hidden = kept.sessionId === null && awaitsRunning(kept.sendStage)
      expect(stopped).toMatchObject({
        inflight: hidden ? false : kept.inflight,
        sendStage: kept.sendStage,
        sessionId: kept.sessionId,
        turnInputKeys: kept.turnInputKeys,
        turnStartedAt: kept.turnStartedAt,
        sendCount: kept.sendCount,
        worktreePrepareStep: kept.worktreePrepareStep
      })
      expect([stopped.retry, stopped.error]).toEqual([kept.retry, kept.error])
    }
  })

  it('세션 id 가 오면 보낸 순간의 시작 시각으로 진행을 다시 켠다', () => {
    const resumed = recv(stop(draft()), { type: 'session.info', oo: { patch: {} } })
    expect(resumed.sessionId).toBe('s')
    expectOn(resumed, 'sent')
  })

  it('세션이 있는 대화의 멈춤은 session.info 가 되돌리지 않는다', () => {
    const stopped = chatReducer(sentChat(), { type: 'CANCEL_CHAT' })
    expect(recv(stopped, { type: 'session.info', oo: { patch: {} } })).toMatchObject({
      inflight: false,
      sendStage: 'stopped'
    })
  })
})

describe('이력을 불러올 때', () => {
  const session = (foreground: string, revision = 2): LoadedSession =>
    ({
      agentKind: 'code',
      id: 's',
      backend: 'claude',
      title: null,
      messages: [],
      activity: (activity(foreground, 'idle', revision).oo as Json).activity
    }) as unknown as LoadedSession

  it.each([
    ['preparing', true, 'taken'],
    ['streaming', true, null],
    ['idle', false, null]
  ] as const)('점유 %s → 진행 %s · 단계 %s', (foreground, inflight, sendStage) => {
    const loaded = chatReducer(initialChatState, {
      type: 'LOAD_SESSION',
      session: session(foreground)
    })
    expect(loaded).toMatchObject({ inflight, sendStage })
  })

  it('이 창이 더 새 점유를 보았으면 진행과 단계를 함께 지킨다', () => {
    const live = recv(sentChat(), activity('preparing', 'idle', 9))
    const loaded = chatReducer(live, { type: 'LOAD_SESSION', session: session('idle') })
    expect(loaded).toMatchObject({ inflight: true, sendStage: 'taken' })
  })
})

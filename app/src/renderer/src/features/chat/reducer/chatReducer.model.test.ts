import { describe, expect, it } from 'vitest'
import { type ChatAction, type ChatState, chatReducer, initialChatState } from './chatReducer'
import {
  channelStateEvent,
  legacyToSessionEvent,
  type LegacySessionEvent
} from '../legacySessionEvent.testfixture'

const recv = (event: LegacySessionEvent): ChatAction => ({
  type: 'RECV_EVENT',
  event: legacyToSessionEvent(event)
})

// 0119 — 진행 턴 provider 스냅샷(turnProviderKey): BEGIN_TURN 에서 고정, 턴 종료 4경로에서
// 초기화, SET_MODEL(선택 변경)로부터 보호. sendAdmission의 provider 게이트가 이 값을 비교한다.
describe('chatReducer turnProviderKey 스냅샷(0119)', () => {
  const withProvider: ChatState = {
    ...initialChatState,
    sessionId: 's1',
    backend: 'claude',
    providerKey: 'claude-anthropic',
    modelFamily: 'opus'
  }

  // 보낸 입력의 응답이 시작된 대화 — 끝 갱신은 running 뒤에만 온다.
  const running = (): ChatState =>
    chatReducer(chatReducer(withProvider, { type: 'BEGIN_TURN' }), {
      type: 'RECV_EVENT',
      event: channelStateEvent('s1', 'running')
    })

  it('BEGIN_TURN 은 현재 providerKey 를 스냅샷한다', () => {
    const next = chatReducer(withProvider, { type: 'BEGIN_TURN' })
    expect(next.inflight).toBe(true)
    expect(next.turnProviderKey).toBe('claude-anthropic')
  })

  it('SET_MODEL 은 providerKey 만 바꾸고 스냅샷은 건드리지 않는다', () => {
    const started = chatReducer(withProvider, { type: 'BEGIN_TURN' })
    const next = chatReducer(started, {
      type: 'SET_MODEL',
      providerKey: 'claude-zai',
      modelFamily: 'glm',
      modelAlias: null,
      adapter: 'claude'
    })
    expect(next.providerKey).toBe('claude-zai')
    expect(next.turnProviderKey).toBe('claude-anthropic')
  })

  // 0360 D-003: 턴 끝은 채널 세션 idle 상태 갱신 하나다. telemetry·실패 오류는 턴을 닫지 않는다.
  it.each<[string, LegacySessionEvent]>([
    ['turn.aborted', { type: 'turn.aborted', sessionId: 's1', reason: 'user_cancelled' }],
    ['turn.ended', { type: 'turn.ended', sessionId: 's1' } as LegacySessionEvent]
  ])('%s 는 스냅샷을 초기화한다', (_label, event) => {
    const next = chatReducer(running(), recv(event))
    expect(next.inflight).toBe(false)
    expect(next.turnProviderKey).toBeNull()
  })

  it.each<[string, LegacySessionEvent]>([
    ['telemetry', { type: 'telemetry', sessionId: 's1' }],
    [
      'error',
      {
        type: 'error',
        sessionId: 's1',
        error: { category: 'stream_error', message: 'x', retryable: true }
      }
    ]
  ])('%s 는 턴을 끝내지 않으므로 스냅샷을 유지한다(D-003)', (_label, event) => {
    const next = chatReducer(running(), recv(event))
    expect(next.inflight).toBe(true)
    expect(next.turnProviderKey).toBe('claude-anthropic')
  })

  it('CANCEL_CHAT 도 스냅샷을 초기화한다', () => {
    const started = chatReducer(withProvider, { type: 'BEGIN_TURN' })
    const next = chatReducer(started, { type: 'CANCEL_CHAT' })
    expect(next.inflight).toBe(false)
    expect(next.turnProviderKey).toBeNull()
  })
})

// 0122 r2 — 세션 한정 비용 총합(sessionCostUsd): LOAD_SESSION 이 turn_usage 세션 SUM 으로
// 시드하고, 턴 종료(telemetry.costUsd)마다 누산한다. 압축/컨텍스트 게이트와 무관.
describe('chatReducer sessionCostUsd 누산(0122 r2)', () => {
  it('telemetry.costUsd 를 턴마다 누산한다', () => {
    let s = chatReducer(
      initialChatState,
      recv({ type: 'telemetry', sessionId: 's1', usage: { costUsd: 0.5 } })
    )
    expect(s.sessionCostUsd).toBeCloseTo(0.5, 10)
    s = chatReducer(s, recv({ type: 'telemetry', sessionId: 's1', usage: { costUsd: 0.25 } }))
    expect(s.sessionCostUsd).toBeCloseTo(0.75, 10)
  })

  it('costUsd 없는 telemetry 는 누산값을 건드리지 않는다(미보고 시 undefined 유지)', () => {
    const untouched = chatReducer(initialChatState, recv({ type: 'telemetry', sessionId: 's1' }))
    expect(untouched.sessionCostUsd).toBeUndefined()

    const seeded = chatReducer(
      initialChatState,
      recv({ type: 'telemetry', sessionId: 's1', usage: { costUsd: 0.3 } })
    )
    const next = chatReducer(seeded, recv({ type: 'telemetry', sessionId: 's1', usage: {} }))
    expect(next.sessionCostUsd).toBeCloseTo(0.3, 10)
  })

  it('LOAD_SESSION 은 costUsd 로 시드하고 이후 telemetry 가 그 위에 누산한다', () => {
    const loaded = chatReducer(initialChatState, {
      type: 'LOAD_SESSION',
      session: {
        agentKind: 'code',
        id: 's1',
        backend: 'claude',
        title: 't',
        messages: [],
        costUsd: 1.2
      }
    })
    expect(loaded.sessionCostUsd).toBeCloseTo(1.2, 10)
    const next = chatReducer(
      loaded,
      recv({ type: 'telemetry', sessionId: 's1', usage: { costUsd: 0.05 } })
    )
    expect(next.sessionCostUsd).toBeCloseTo(1.25, 10)
  })

  it('costUsd 없는 LOAD_SESSION 은 undefined 로 시작한다', () => {
    const loaded = chatReducer(initialChatState, {
      type: 'LOAD_SESSION',
      session: { agentKind: 'code', id: 's1', backend: 'claude', title: 't', messages: [] }
    })
    expect(loaded.sessionCostUsd).toBeUndefined()
  })
})

it('restores the exact model on cold load but preserves a newer local choice during archive refresh', () => {
  const session = {
    id: 'saved-A',
    backend: 'claude' as const,
    agentKind: 'code' as const,
    title: 'A',
    providerKey: 'claude-team',
    modelFamily: 'claude-sonnet-4-6[1m]',
    messages: []
  }
  const loaded = chatReducer(initialChatState, { type: 'LOAD_SESSION', session })
  expect(loaded).toMatchObject({
    providerKey: 'claude-team',
    modelFamily: 'claude-sonnet-4-6[1m]',
    permissionMode: 'auto_classified'
  })
  const selected = chatReducer(loaded, {
    type: 'SET_MODEL',
    providerKey: 'claude-other',
    modelFamily: 'claude-opus-4-6',
    modelAlias: 'opus',
    adapter: 'claude'
  })
  const refreshed = chatReducer(selected, {
    type: 'LOAD_SESSION',
    session,
    preserveLocalState: true
  })
  expect(refreshed).toMatchObject({
    providerKey: 'claude-other',
    modelFamily: 'claude-opus-4-6',
    modelAlias: 'opus'
  })
})

it.each(['claude-sonnet-4-6', 'claude-opus-4-6[1m]', 'claude-haiku-5-5'])(
  'defaults %s to automatic approval after model hydration and preserves explicit choices',
  (modelFamily) => {
    const pick = (state: typeof initialChatState): typeof initialChatState =>
      chatReducer(state, {
        type: 'SET_MODEL',
        providerKey: 'claude-team',
        modelFamily,
        modelAlias: 'model',
        adapter: 'claude'
      })
    expect(pick(initialChatState).permissionMode).toBe('auto_classified')
    for (const mode of ['default', 'plan', 'bypass'] as const) {
      const manual = chatReducer(initialChatState, { type: 'SET_PERMISSION_MODE', mode })
      expect(pick(manual).permissionMode).toBe(mode)
    }
  }
)
it('keeps unsupported Claude and OpenCode defaults separate', () => {
  for (const modelFamily of ['claude-sonnet-4-5', 'custom-fast'])
    expect(
      chatReducer(initialChatState, {
        type: 'SET_MODEL',
        providerKey: 'c',
        modelFamily,
        modelAlias: 'model',
        adapter: 'claude'
      }).permissionMode
    ).toBe('accept_edits')
  expect(
    chatReducer(initialChatState, {
      type: 'SET_MODEL',
      providerKey: 'o',
      modelFamily: 'openai/gpt-5',
      modelAlias: 'gpt',
      adapter: 'opencode'
    }).permissionMode
  ).toBe(initialChatState.permissionMode)
})

it('0304 cached navigation keeps unsent chips; a fresh load restores the sent model', () => {
  const session = {
    id: 's',
    backend: 'claude' as const,
    agentKind: 'code' as const,
    title: 's',
    providerKey: 'pk-a',
    modelFamily: 'claude-sonnet-4-5',
    messages: []
  }
  const loaded = chatReducer(initialChatState, { type: 'LOAD_SESSION', session })
  const selected = chatReducer(loaded, {
    type: 'SET_MODEL',
    providerKey: 'pk-b',
    modelFamily: 'haiku',
    modelAlias: 'haiku',
    modelResolved: 'claude-haiku-5-5',
    adapter: 'claude'
  })
  const auto = chatReducer(selected, { type: 'SET_PERMISSION_MODE', mode: 'auto_classified' })
  expect(
    chatReducer(auto, { type: 'LOAD_SESSION', session, preserveLocalState: true })
  ).toMatchObject({
    providerKey: 'pk-b',
    modelFamily: 'haiku',
    modelAlias: 'haiku',
    modelResolved: 'claude-haiku-5-5',
    permissionMode: 'auto_classified'
  })
  expect(chatReducer(auto, { type: 'LOAD_SESSION', session })).toMatchObject({
    providerKey: 'pk-a',
    modelFamily: 'claude-sonnet-4-5',
    modelResolved: null,
    permissionMode: 'accept_edits'
  })
})
it('0304 agent-kind changes use resolved alias evidence', () => {
  const state = chatReducer(
    { ...initialChatState, agentKind: 'code' },
    {
      type: 'SET_MODEL',
      providerKey: 'pk-b',
      modelFamily: 'haiku',
      modelAlias: 'haiku',
      modelResolved: 'claude-haiku-5-5',
      adapter: 'claude'
    }
  )
  expect(chatReducer(state, { type: 'SET_AGENT_KIND', kind: 'work' }).permissionMode).toBe(
    'auto_classified'
  )
})

it.each([
  ['work', 'default'],
  ['code', 'accept_edits']
] as const)(
  '0304 clears stale alias evidence before later %s permission changes',
  (kind, fallback) => {
    const selected = chatReducer(
      { ...initialChatState, agentKind: kind },
      {
        type: 'SET_MODEL',
        providerKey: 'pk-b',
        modelFamily: 'haiku',
        modelAlias: 'haiku',
        modelResolved: 'claude-haiku-5-5',
        adapter: 'claude'
      }
    )
    const auto = chatReducer(selected, { type: 'SET_PERMISSION_MODE', mode: 'auto_classified' })
    expect(auto).toMatchObject({
      modelResolved: 'claude-haiku-5-5',
      permissionMode: 'auto_classified'
    })

    const withoutEvidence = chatReducer(auto, {
      type: 'SET_MODEL',
      providerKey: 'pk-b',
      modelFamily: 'sonnet',
      modelAlias: 'sonnet',
      adapter: 'claude'
    })
    expect(withoutEvidence).toMatchObject({
      modelFamily: 'sonnet',
      modelAlias: 'sonnet',
      modelResolved: null,
      permissionMode: fallback
    })
    expect(
      chatReducer(withoutEvidence, { type: 'SET_PERMISSION_MODE', mode: 'auto_classified' })
        .permissionMode
    ).toBe(fallback)
    expect(chatReducer(withoutEvidence, { type: 'SET_AGENT_KIND', kind }).permissionMode).toBe(
      fallback
    )
  }
)

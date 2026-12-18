// 0360 ST-01 · SD-01 — 화면의 진행·끝·버블 자리·Work 구간은 ACP 상태 갱신과 삽입 확인으로 정해진다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 실제 화면 store(`chatActions.send` · `ingestChatEvent`)에 창 세션 이벤트를 넣고 상태를 본다(plan §10-C H1~H12).
// - 보낸 직후: 대화에 '보내는 중' 사용자 메시지(`pending: true`)가 제자리에 바로 서고 진행 표시는 꺼져 있다(D-004).
// - `prompt.accepted` 가 그 메시지를 같은 자리에서 정식(`id` = 메시지 묶음 키, `pending` 없음)으로 바꾼다. `prompt.cancelled` 는
//   지운다.
// - 진행 = 채널 세션 running · requires_action, 끝 = 채널 세션 idle(끝 사유) 하나. 모델 출력 · 사용량 · 하위 세션 상태 · 끝 사유
//   없는 상태 갱신은 진행을 열거나 닫지 않는다(D-003).
// - Work: running 의 `_meta` 구간 id 로 구간이 열리고 같은 id 의 idle 끝 사유로 닫힌다 — 응답 중 삽입이 있어도 한 구간이다.
//   시작 조각은 구간의 첫 어시스턴트 메시지 앞, 끝 조각은 마지막 어시스턴트 메시지 끝에 선다. 실패 영수증은 같은 구간 id 를
//   가리키고 실패 파트는 한 번이다(D-005 · D-006).
// - ΔV3(R2): 끝 조각은 같은 id 의 시작 조각이 대화에 있고 끝 조각이 아직 없으면 쓴다 — 시작 조각이 이 창에서 생겼든 불러온
//   대화(`LOAD_SESSION`)에 있었든 같다. 이미 닫힌 구간의 다음 끝은 결과를 바꾸지 않는다(첫 끝이 결과).
// - ΔV3(R7): 보내는 중은 진행 표시가 아니지만 보내기 진행이다 — 새 대화의 첫 메시지가 삽입 전이면 실패 초안이 아니고,
//   거절되면 실패 초안이다.
// - ΔV3(R8): 세션 완료 표시(끝 구독)는 끝남으로 닫힌 idle 에서만 — 중단·실패는 완료가 아니다.
// - ΔV4(R7): 에이전트 호스트를 잃으면 보내는 중 메시지는 거절처럼 풀린다 — 버블이 지워지고 글이 입력창으로 돌아오며 오류가
//   보인다.

import { afterEach, describe, expect, it } from 'vitest'
import { chatReducer, initialChatState } from '../reducer/chatReducer'
import {
  chatActions,
  failedNewChatDraftKey,
  ingestChatEvent,
  onHostLifecycle,
  subscribeTurnEnd,
  useChatStore
} from './chatStore'
import { flushRaf, installChatStoreHarness } from './chatStore.testHarness'

const SEGMENT = 'com.orcinus-orca/segment'
type Json = Record<string, unknown>

function open(agentKind: 'code' | 'work' = 'code'): void {
  installChatStoreHarness()
  useChatStore.setState({
    sessions: {
      s1: {
        session: { ...initialChatState, sessionId: 's1', projectId: 'p1', agentKind, cwd: '/repo' },
        live: { text: '', reasoning: '', reasoningVisible: false },
        subagentMeta: {}
      }
    },
    activeKey: 's1'
  } as never)
}

// 진행 중인 대화를 이력에서 연다 — 화면이 세션을 불러올 때와 같은 `LOAD_SESSION` 을 지난다.
function openLoaded(loaded: Json[]): void {
  open('work')
  const entry = useChatStore.getState().sessions.s1!
  const session = chatReducer(entry.session, {
    type: 'LOAD_SESSION',
    session: { id: 's1', agentKind: 'work', backend: 'claude', title: null, messages: loaded }
  } as never)
  useChatStore.setState({ sessions: { s1: { ...entry, session } } } as never)
}

const ingest = (...events: Json[]): void => {
  for (const event of events) {
    ingestChatEvent(event as never)
    flushRaf()
  }
}

const session = (): Json => useChatStore.getState().sessions.s1!.session as unknown as Json
const messages = (): Array<{
  id: string
  role: string
  pending?: boolean
  clientId?: string
  parts: Json[]
}> => session().messages as never
type Msg = ReturnType<typeof messages>[number]
const inflight = (): boolean => session().inflight as boolean

const state = (
  value: 'running' | 'requires_action' | 'idle',
  extra: Json = {},
  sessionId = 's1'
): Json => ({
  type: 'session.state',
  sessionId,
  acp: { sessionUpdate: 'state_update', state: value, ...extra }
})
const running = (segment = 'g1'): Json => state('running', { _meta: { [SEGMENT]: segment } })
const idle = (stopReason: string, segment = 'g1', error?: Json): Json =>
  state('idle', { stopReason, ...(error ? { error } : {}), _meta: { [SEGMENT]: segment } })
const usage = (): Json => ({
  type: 'session.state',
  sessionId: 's1',
  acp: {
    sessionUpdate: 'usage_update',
    used: 10,
    size: 100,
    _meta: { 'com.orcinus-orca/usage': { inputTokens: 10, outputTokens: 5, contextTokens: 10 } }
  }
})
const answer = (messageKey: string, text: string, messageId = `m-${messageKey}`): Json => ({
  type: 'session.message',
  sessionId: 's1',
  acp: { sessionUpdate: 'agent_message', messageId, content: [{ type: 'text', text }] },
  oo: { messageKey }
})
const accepted = (ids: string[], messageKey: string, text: string): Json => ({
  type: 'prompt.accepted',
  sessionId: 's1',
  acp: { messageId: `ins-${messageKey}` },
  oo: { ids, messageKey, rowId: 7, createdAt: 1_000, text }
})

const sentId = (text: string): string => {
  const sent = messages().find((m) => m.role === 'user' && m.pending === true && textOf(m) === text)
  expect(sent, `보내는 중 메시지 '${text}'`).toBeDefined()
  return sent!.clientId!
}
const textOf = (message: { parts: Json[] }): string =>
  message.parts.flatMap((p) => (p.type === 'text' ? [String(p.text)] : [])).join('')
const boundaries = (): Array<{ message: string; boundary: Json }> =>
  messages().flatMap((m) =>
    m.parts.flatMap((p) =>
      p.type === 'response_boundary' ? [{ message: m.id, boundary: p.boundary as Json }] : []
    )
  )

afterEach(() => {
  useChatStore.setState({ sessions: {} } as never)
})

describe('0360 ST-01 화면 상태 전이', () => {
  it('보낸 직후 보내는 중 → 삽입 확인에 정식 버블 → running 에 진행 → idle 에 끝', () => {
    open()
    expect(chatActions.send('안녕')).toBe(true)
    expect(messages()).toHaveLength(1)
    const id = sentId('안녕')
    expect(inflight()).toBe(false)

    ingest(accepted([id], 'u:k1', '안녕'))
    expect(messages().map((m) => [m.id, m.role, m.pending ?? false, textOf(m)])).toEqual([
      ['u:k1', 'user', false, '안녕']
    ])
    expect(inflight()).toBe(false)

    ingest(running())
    expect(inflight()).toBe(true)
    ingest(answer('a:k2', '답'), usage())
    expect(inflight()).toBe(true)
    expect(messages().map((m) => [m.id, textOf(m)])).toEqual([
      ['u:k1', '안녕'],
      ['a:k2', '답']
    ])
    ingest(idle('end_turn'))
    expect(inflight()).toBe(false)
  })

  it('보낸 메시지가 거절되면 보내는 중 메시지가 사라진다', () => {
    open()
    chatActions.send('취소될 말')
    const id = sentId('취소될 말')
    ingest({ type: 'prompt.cancelled', sessionId: 's1', oo: { ids: [id] } })
    expect(messages()).toEqual([])
    expect(inflight()).toBe(false)
  })

  it('모델 출력 · 사용량 · 끝 사유 없는 상태 갱신 · 하위 세션 상태는 진행을 열거나 닫지 않는다', () => {
    open()
    ingest(answer('a:k1', '스스로'), usage(), state('idle'))
    expect(inflight()).toBe(false)
    ingest(running())
    expect(inflight()).toBe(true)
    ingest(
      state('running', {}, 'subagent:t1'),
      state('idle', { stopReason: 'end_turn' }, 'subagent:t1'),
      state('running')
    )
    expect(inflight()).toBe(true)
    ingest(state('requires_action'))
    expect(inflight()).toBe(true)
    ingest(state('running'), idle('cancelled'))
    expect(inflight()).toBe(false)
  })

  it('Work — 응답 중 삽입이 있어도 idle 까지 한 구간이고 버블은 삽입 차례에 선다', () => {
    open('work')
    chatActions.send('첫')
    ingest(accepted([sentId('첫')], 'u:k1', '첫'), running('g1'), answer('a:k2', 'A'))
    expect(chatActions.send('둘')).toBe(true)
    const queued = (): Array<{ id: string }> =>
      (useChatStore.getState().sessions.s1 as unknown as { pendingSteer?: Array<{ id: string }> })
        .pendingSteer ?? []
    const steer = queued()[0]?.id
    expect(steer, '응답 중에 보낸 메시지는 대기 줄에 있다').toBeDefined()
    expect(messages().some((m) => textOf(m) === '둘')).toBe(false)
    ingest(accepted([steer!], 'u:k3', '둘'), answer('a:k4', 'B'), usage(), idle('end_turn', 'g1'))
    expect(queued()).toEqual([])

    expect(messages().map((m) => [m.id, textOf(m)])).toEqual([
      ['u:k1', '첫'],
      ['a:k2', 'A'],
      ['u:k3', '둘'],
      ['a:k4', 'B']
    ])
    expect(boundaries()).toEqual([
      { message: 'a:k2', boundary: { phase: 'begin', id: 'g1' } },
      { message: 'a:k4', boundary: { phase: 'end', id: 'g1', outcome: 'ended' } }
    ])
    const first = messages()[1]!.parts
    expect(first[0]).toMatchObject({ type: 'response_boundary' })
    const last = messages()[3]!.parts
    expect(last.at(-1)).toMatchObject({ type: 'response_boundary' })
    expect(inflight()).toBe(false)
  })

  it('Work — 불러온 대화에서 열린 구간도 같은 id 의 idle 로 닫히고, 닫힌 구간의 다음 끝은 결과를 바꾸지 않는다(ΔV3)', () => {
    // 기록기가 구간의 첫 표시 내용 앞에 쓴 시작 조각이 이력에 있다 — 그 뒤 창이 대화를 열었다.
    openLoaded([
      { id: 'u:k1', role: 'user', createdAt: 1, parts: [{ type: 'text', text: '첫' }] },
      {
        id: 'a:k2',
        role: 'assistant',
        createdAt: 2,
        parts: [
          { type: 'response_boundary', boundary: { phase: 'begin', id: 'g1' } },
          { type: 'text', text: 'A' }
        ]
      }
    ])
    ingest(answer('a:k3', 'B'), idle('end_turn', 'g1'))
    const closed = [
      { message: 'a:k2', boundary: { phase: 'begin', id: 'g1' } },
      { message: 'a:k3', boundary: { phase: 'end', id: 'g1', outcome: 'ended' } }
    ]
    expect(boundaries()).toEqual(closed)
    ingest(idle('error', 'g1'))
    expect(boundaries()).toEqual(closed)
  })

  it('보내는 중은 보내기 진행이다 — 새 대화 첫 메시지는 삽입 전에 실패 초안이 아니고, 거절되면 실패 초안이다(R7 · ΔV3)', () => {
    installChatStoreHarness()
    chatActions.newChat()
    expect(chatActions.send('첫 메시지')).toBe(true)
    const key = useChatStore.getState().activeKey
    expect(key.startsWith('draft:')).toBe(true)
    const draft = (): Msg[] => useChatStore.getState().sessions[key]!.session.messages as never
    const sent = draft().find((m) => m.role === 'user' && m.pending === true)
    expect(sent, '보내는 중 메시지').toBeDefined()
    expect(failedNewChatDraftKey(useChatStore.getState())).toBeNull()

    const error = { category: 'stream_error', message: '보내지 못함', retryable: false }
    ingest({ type: 'prompt.cancelled', sessionId: '', oo: { ids: [sent!.clientId], error } })
    expect(draft().some((m) => m.pending === true)).toBe(false)
    expect(failedNewChatDraftKey(useChatStore.getState())).toBe(key)
  })

  it('호스트를 잃으면 보내는 중 메시지는 거절처럼 풀린다 — 버블이 지워지고 글이 입력창으로 돌아오며 오류가 보인다(R7 · ΔV4)', () => {
    open()
    expect(chatActions.send('보낼 말')).toBe(true)
    sentId('보낼 말')
    onHostLifecycle({ kind: 'exited', host: 'agent' } as never)
    expect(messages().some((m) => m.pending === true)).toBe(false)
    expect(useChatStore.getState().draftRestore).toMatchObject({ key: 's1', text: '보낼 말' })
    expect(session().error, '호스트를 잃은 오류').toBeTruthy()
  })

  it('세션 완료 표시는 끝남으로 닫힌 idle 에서만 — 중단·실패는 완료가 아니다(R8 · ΔV3)', () => {
    open()
    const done: string[] = []
    const stop = subscribeTurnEnd((sessionId) => done.push(sessionId))
    try {
      ingest(
        running('g1'),
        idle('cancelled', 'g1'),
        running('g2'),
        idle('error', 'g2', { code: -32603, message: '하네스 실행 오류' })
      )
      expect(done).toEqual([])
      ingest(running('g3'), idle('end_turn', 'g3'))
      expect(done).toEqual(['s1'])
    } finally {
      stop()
    }
  })

  it('Work — 실패로 끝난 구간은 실패 결과로 닫히고 영수증은 같은 구간 id 를 가리키며 실패 파트는 한 번이다', () => {
    open('work')
    const error = { category: 'stream_error', message: '하네스 실행 오류', retryable: false }
    ingest(
      running('g9'),
      answer('a:k1', '하다가'),
      idle('error', 'g9', { code: -32603, message: '하네스 실행 오류' }),
      {
        type: 'session.state',
        sessionId: 's1',
        oo: {
          messageKey: 'a:k2',
          error,
          failure: {
            failureId: 'f1',
            occurredAt: 5,
            ownerUserMessageKey: 'u:k0',
            assistantMessageKey: 'a:k2',
            responseBoundaryId: 'g9'
          }
        }
      }
    )
    expect(boundaries()).toEqual([
      { message: 'a:k1', boundary: { phase: 'begin', id: 'g9' } },
      { message: 'a:k1', boundary: { phase: 'end', id: 'g9', outcome: 'failed' } }
    ])
    const failures = messages().flatMap((m) => m.parts.filter((p) => p.type === 'error'))
    expect(failures).toHaveLength(1)
    expect(failures[0]).toMatchObject({ failure: { responseBoundaryId: 'g9', failureId: 'f1' } })
    expect(inflight()).toBe(false)
  })
})

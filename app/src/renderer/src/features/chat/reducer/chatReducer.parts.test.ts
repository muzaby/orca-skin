import {
  channelStateEvent,
  legacyToSessionEvent,
  type LegacySessionEvent
} from '../legacySessionEvent.testfixture'
import { describe, it, expect } from 'vitest'
import { chatReducer, initialChatState, type ChatState } from './chatReducer'
import { partsText, partsToolCalls, partsAttachments } from '../lib/parts'
import type { AttachmentView, LoadedSession } from '../../../../../shared/ipc'

const recv = (
  ev: LegacySessionEvent
): { type: 'RECV_EVENT'; event: ReturnType<typeof legacyToSessionEvent> } => ({
  type: 'RECV_EVENT',
  event: legacyToSessionEvent(ev)
})
const apply = (s: ChatState, evs: LegacySessionEvent[]): ChatState =>
  evs.reduce((acc, ev) => chatReducer(acc, recv(ev)), s)

// 0067 pending-first — 구 SEND_USER_MESSAGE(턴 시작+user 버블)의 테스트 등가물:
// BEGIN_TURN(턴 전이) + APPEND_COMMITTED_USER_MESSAGE(echo 커밋 승격).
const sendUser = (s: ChatState, text: string, attachmentViews?: AttachmentView[]): ChatState =>
  chatReducer(chatReducer(s, { type: 'BEGIN_TURN' }), {
    type: 'APPEND_COMMITTED_USER_MESSAGE',
    text,
    ...(attachmentViews ? { attachmentViews } : {})
  })

describe('chatReducer — AppMessagePart 모델', () => {
  it('커밋 user 메시지의 attachmentViews 가 attachment 파트로 들어간다 (0067 echo 커밋)', () => {
    const s = sendUser(initialChatState, '이거 봐', [
      { id: 'a1', name: 'pic.png', mimeType: 'image/png', kind: 'image' }
    ])
    const last = s.messages[s.messages.length - 1]
    expect(partsText(last.parts)).toBe('이거 봐')
    expect(partsAttachments(last.parts).map((a) => a.id)).toEqual(['a1'])
  })

  it('attachmentViews 가 없으면 attachment 파트가 생기지 않는다', () => {
    const s = sendUser(initialChatState, 'plain')
    const last = s.messages[s.messages.length - 1]
    expect(partsAttachments(last.parts)).toEqual([])
  })

  it('한 턴의 reasoning/tool/text 가 같은 assistant 메시지에 순서대로 누적된다', () => {
    const start = sendUser(initialChatState, '안녕')
    const s = apply(start, [
      {
        type: 'message.reasoning',
        sessionId: 's',
        text: '생각',
        signature: 'sig'
      },
      {
        type: 'tool.call.started',
        sessionId: 's',
        toolRunId: 't1',
        toolName: 'Bash',
        args: { command: 'ls' }
      },
      {
        type: 'tool.call.completed',
        sessionId: 's',
        toolRunId: 't1',
        result: 'ok',
        isError: false
      },
      {
        type: 'message.completed',
        sessionId: 's',
        message: { text: '완료' }
      }
    ])
    // user 1 + assistant 1
    expect(s.messages).toHaveLength(2)
    expect(partsText(s.messages[0].parts)).toBe('안녕')
    const a = s.messages[1]
    expect(a.role).toBe('assistant')
    expect(a.parts.filter((part) => part.type === 'reasoning')).toEqual([
      { type: 'reasoning', text: '생각', signature: 'sig' }
    ])
    expect(partsText(a.parts)).toBe('완료')
    expect(partsToolCalls(a.parts)).toEqual([
      {
        toolUseId: 't1',
        name: 'Bash',
        input: { command: 'ls' },
        result: { output: 'ok', isError: false }
      }
    ])
  })

  it('다음 user 메시지 후의 assistant 파트는 새 메시지에 묶인다', () => {
    let s = sendUser(initialChatState, 'q1')
    s = apply(s, [
      {
        type: 'message.completed',
        sessionId: 's',
        message: { text: 'a1' }
      }
    ])
    s = sendUser(s, 'q2')
    s = apply(s, [
      {
        type: 'message.completed',
        sessionId: 's',
        message: { text: 'a2' }
      }
    ])
    expect(s.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(partsText(s.messages[3].parts)).toBe('a2')
  })

  it('스트리밍 델타 2종은 reducer 무변경(no-op) — 라이브 버퍼는 chatStore live 슬라이스 소관', () => {
    const start = sendUser(initialChatState, 'q')
    const s = apply(start, [
      { type: 'message.delta', sessionId: 's', delta: { text: 'hel' } },
      {
        type: 'message.reasoning.delta',
        sessionId: 's',
        delta: { text: '생각' }
      }
    ])
    // 델타 프레임에 커밋 상태 identity 가 유지된다 → session 구독자 재렌더 0 (0008).
    expect(s).toBe(start)
  })

  it('message.completed 가 완성본을 text 파트로 커밋한다', () => {
    let s = sendUser(initialChatState, 'q')
    s = apply(s, [
      {
        type: 'message.completed',
        sessionId: 's',
        message: { text: 'hello' }
      }
    ])
    expect(partsText(s.messages[1].parts)).toBe('hello')
  })

  it('message.reasoning 완성 블록이 영속 reasoning 파트로 커밋된다', () => {
    let s = sendUser(initialChatState, 'q')
    s = apply(s, [
      {
        type: 'message.reasoning',
        sessionId: 's',
        text: '먼저 확인',
        signature: 'sig'
      }
    ])
    expect(s.messages[1].parts.filter((part) => part.type === 'reasoning')).toEqual([
      { type: 'reasoning', text: '먼저 확인', signature: 'sig' }
    ])
  })

  it('COMMIT_PENDING_TEXT 가 잔여 라이브 텍스트를 text 파트로 굳히고, 빈 텍스트는 no-op', () => {
    let s = sendUser(initialChatState, 'q')
    const noop = chatReducer(s, { type: 'COMMIT_PENDING_TEXT', text: '' })
    expect(noop).toBe(s)
    s = chatReducer(s, { type: 'COMMIT_PENDING_TEXT', text: '잘린 답변' })
    expect(s.messages).toHaveLength(2)
    expect(s.messages[1].role).toBe('assistant')
    expect(partsText(s.messages[1].parts)).toBe('잘린 답변')
  })

  it('BEGIN_TURN 이 sendCount 를 단조 증가시키고 NEW_CHAT 이 리셋한다', () => {
    let s = sendUser(initialChatState, 'q1')
    expect(s.sendCount).toBe(1)
    s = sendUser(s, 'q2')
    expect(s.sendCount).toBe(2)
    s = chatReducer(s, { type: 'NEW_CHAT' })
    expect(s.sendCount).toBe(0)
  })

  it('telemetry 가 lastTelemetry 를 저장하고 SEND 가 유지·교체한다', () => {
    let s = sendUser(initialChatState, 'q1')
    s = apply(s, [
      {
        type: 'telemetry',
        sessionId: 's',
        usage: {
          inputTokens: 100,
          outputTokens: 50,
          cacheReadTokens: 300,
          model: 'opus'
        }
      }
    ])
    expect(s.lastTelemetry).toEqual({
      inputTokens: 100,
      outputTokens: 50,
      cacheReadTokens: 300,
      model: 'opus'
    })

    // SEND 는 lastTelemetry 를 비우지 않는다 — 컨텍스트 도넛이 턴 진행 중에도 유지.
    const afterSend = sendUser(s, 'mid')
    expect(afterSend.lastTelemetry?.inputTokens).toBe(100)

    // 두 번째 턴 — lastTelemetry 교체
    s = sendUser(s, 'q2')
    s = apply(s, [
      {
        type: 'telemetry',
        sessionId: 's',
        usage: { inputTokens: 200, outputTokens: 80 }
      }
    ])
    expect(s.lastTelemetry?.inputTokens).toBe(200)
  })

  it('컨텍스트 0인 telemetry(/context 등)는 lastTelemetry 를 덮지 않는다 — 턴 종료는 채널 idle 로만(0360 D-003)', () => {
    // 턴 끝은 채널 세션(state.sessionId)의 idle 상태 갱신이다.
    let s = sendUser({ ...initialChatState, sessionId: 's' }, 'q1')
    s = apply(s, [
      {
        type: 'telemetry',
        sessionId: 's',
        usage: { inputTokens: 5000, cacheReadTokens: 12000, model: 'opus' }
      }
    ])
    expect(s.lastTelemetry?.inputTokens).toBe(5000)

    // 빈 컨텍스트 턴 — usage 가 출력만/없음 → 직전 도넛 값 보존, 단 inflight 은 false 로.
    s = sendUser(s, '/context')
    s = chatReducer(s, { type: 'RECV_EVENT', event: channelStateEvent('s', 'running') })
    s = apply(s, [{ type: 'telemetry', sessionId: 's', usage: { outputTokens: 10 } }])
    expect(s.lastTelemetry?.inputTokens).toBe(5000)
    expect(s.lastTelemetry?.cacheReadTokens).toBe(12000)
    expect(s.inflight).toBe(true)
    s = apply(s, [{ type: 'turn.ended', sessionId: 's' }])
    expect(s.inflight).toBe(false)

    // usage 자체가 없는 telemetry 도 보존(회귀 가드).
    s = sendUser(s, '/help')
    s = apply(s, [{ type: 'telemetry', sessionId: 's' }])
    expect(s.lastTelemetry?.inputTokens).toBe(5000)

    // 컨텍스트 있는 턴은 정상 교체.
    s = sendUser(s, 'q2')
    s = apply(s, [{ type: 'telemetry', sessionId: 's', usage: { inputTokens: 8000 } }])
    expect(s.lastTelemetry?.inputTokens).toBe(8000)
  })

  it('session.compacted 는 압축 전 lastTelemetry 를 지운다 — 도넛 고착 방지 (0065)', () => {
    let s = sendUser(initialChatState, 'q1')
    s = apply(s, [
      { type: 'telemetry', sessionId: 's', usage: { inputTokens: 100, cacheReadTokens: 150_000 } }
    ])
    expect(s.lastTelemetry?.cacheReadTokens).toBe(150_000)

    // /compact 턴 — 경계에서 압축 전 값 무효화. 이어지는 telemetry(요약 크기 근사)가 다시 채운다.
    s = sendUser(s, '/compact')
    s = apply(s, [{ type: 'session.compacted', sessionId: 's', trigger: 'manual' }])
    expect(s.lastTelemetry).toBeUndefined()
    s = apply(s, [{ type: 'telemetry', sessionId: 's', usage: { inputTokens: 350 } }])
    expect(s.lastTelemetry?.inputTokens).toBe(350)
    expect(s.lastTelemetry?.cacheReadTokens).toBeUndefined()
  })

  it('NEW_CHAT 은 telemetry 상태를 리셋한다', () => {
    let s = sendUser(initialChatState, 'q')
    s = apply(s, [
      {
        type: 'telemetry',
        sessionId: 's',
        usage: { inputTokens: 10, outputTokens: 5 }
      }
    ])
    s = chatReducer(s, { type: 'NEW_CHAT' })
    expect(s.lastTelemetry).toBeUndefined()
  })

  it('LOAD_SESSION 은 parts 를 그대로 싣는다', () => {
    const session: LoadedSession = {
      agentKind: 'code',
      id: 's1',
      backend: 'claude',
      title: 't',
      messages: [
        { id: 'u:question', role: 'user', createdAt: 1, parts: [{ type: 'text', text: '질문' }] },
        {
          id: 'a:2',
          role: 'assistant',
          createdAt: 2,
          parts: [
            { type: 'reasoning', text: '음' },
            { type: 'tool_call', toolRunId: 'x', toolName: 'Read', args: { path: 'a' } },
            { type: 'tool_result', toolRunId: 'x', result: 'data', isError: false },
            { type: 'text', text: '답변' }
          ]
        }
      ]
    }
    const s = chatReducer(initialChatState, { type: 'LOAD_SESSION', session })
    expect(s.sessionId).toBe('s1')
    expect(partsText(s.messages[1].parts)).toBe('답변')
    expect(partsToolCalls(s.messages[1].parts)).toEqual([
      {
        toolUseId: 'x',
        name: 'Read',
        input: { path: 'a' },
        result: { output: 'data', isError: false }
      }
    ])
  })

  it('LOAD_SESSION 은 복원된 마지막 턴 telemetry 를 싣는다(컨텍스트 도넛 유지)', () => {
    const session: LoadedSession = {
      agentKind: 'code',
      id: 's2',
      backend: 'claude',
      title: 't',
      messages: [{ id: 'u:q', role: 'user', createdAt: 1, parts: [{ type: 'text', text: 'q' }] }],
      lastTelemetry: { inputTokens: 1234, cacheReadTokens: 500, model: 'opus' }
    }
    const s = chatReducer(initialChatState, { type: 'LOAD_SESSION', session })
    expect(s.lastTelemetry?.inputTokens).toBe(1234)
    expect(s.lastTelemetry?.cacheReadTokens).toBe(500)
  })

  // (구 LOAD_SESSION_FROM_CACHE 케이스는 멀티세션 외피(handoff 0013)에서 액션 자체가
  // 폐기됨 — sessions Record 가 캐시를 흡수해 재진입은 activeKey 전환만으로 복원된다.)
})

it('routes a late numbered result to its owner and replaces a replay in place', () => {
  const initial = apply(initialChatState, [
    {
      type: 'tool.call.started',
      sessionId: 's',
      messageKey: 'a:1',
      toolRunId: 'read',
      toolName: 'Read',
      args: {}
    },
    {
      type: 'message.completed',
      sessionId: 's',
      messageKey: 'a:2',
      message: { text: 'next answer' }
    }
  ])
  const result = {
    type: 'tool.call.completed',
    sessionId: 's',
    messageKey: 'a:1',
    messageKeySource: 'owner',
    toolRunId: 'read',
    result: 'first',
    isError: false
  } as const
  const next = apply(initial, [result, { ...result, result: 'updated' }])
  expect(next.messages.map(({ id }) => id)).toEqual(['a:1', 'a:2'])
  expect(next.messages[0].parts).toMatchObject([
    { type: 'tool_call', toolRunId: 'read' },
    { type: 'tool_result', toolRunId: 'read', result: 'updated' }
  ])
  expect(next.messages[1]).toBe(initial.messages[1])
})

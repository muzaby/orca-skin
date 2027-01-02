// 0364 AT-03 · R-03 — 대화 본문은 진단 로그에 남지 않는다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 창 전송 함수(`sendChatEvent` · `broadcastChatEvent`)로 세션 이벤트를 보내고, 등록한 로그 출구가 받은 것을 본다.
// - 스트리밍 델타 두 종류는 어느 출구에도 가지 않는다(사용자 결정 2026-07-18).
// - 본문 제거를 선언한 출구(배포본 — 설정 `"debug": true`)는 사용자 입력 · 답 · 생각의 본문과 첨부 표시를 받지 않는다(사용자
//   결정 2026-07-22, 0144). 이벤트 종류 · 세션 · 메시지 id · 묶음 키 · 오류 · 사용량은 받는다.
// - 창에 가지 않는 삽입 표지(`processor.inserted`)의 기록도 같다 — 앱이 넘긴 입력의 앞부분을 싣기 때문이다.
// - 도구 입출력은 그 결정의 범위 밖이라 그대로 받는다.
// - 선언하지 않은 출구(개발 모드)는 델타를 뺀 이벤트를 보낸 그대로 받는다.
// - 창은 어느 쪽이든 원래 이벤트를 받는다.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SessionEvent } from '../../../shared/session-events'
import { fakeClient, type FakeClient } from './client.testfixture'
import { broadcastChatEvent, sendChatEvent } from './send'
import { setIpcTransport } from './transport'
import { setWireLog, setWireSink, wireLog } from './wire-log'

const BODY = '비밀 본문'
const block = { type: 'text' as const, text: BODY }
const view = { kind: 'file', name: BODY } as never

const DELTAS: SessionEvent[] = [
  {
    type: 'session.message',
    sessionId: 's1',
    acp: { sessionUpdate: 'agent_message_chunk', messageId: 'm1', content: block },
    oo: { messageKey: 'a:1' }
  },
  {
    type: 'session.message',
    sessionId: 's1',
    acp: { sessionUpdate: 'agent_thought_chunk', messageId: 'm1', content: block },
    oo: { messageKey: 'a:1' }
  }
]

// [창으로 간 이벤트, 본문 제거 출구가 받는 것]
const BODIES: Array<[SessionEvent, unknown]> = [
  [
    {
      type: 'session.message',
      sessionId: 's1',
      acp: { sessionUpdate: 'agent_message', messageId: 'm1', content: [block] },
      oo: { messageKey: 'a:1' }
    },
    {
      type: 'session.message',
      sessionId: 's1',
      acp: { sessionUpdate: 'agent_message', messageId: 'm1' },
      oo: { messageKey: 'a:1' }
    }
  ],
  [
    {
      type: 'session.message',
      sessionId: 's1',
      acp: { sessionUpdate: 'agent_thought', messageId: 'm2', content: [block] }
    },
    {
      type: 'session.message',
      sessionId: 's1',
      acp: { sessionUpdate: 'agent_thought', messageId: 'm2' }
    }
  ],
  [
    {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'user_message',
        messageId: 'm3',
        content: [block],
        _meta: { 'com.orcinus-orca/origin': { kind: 'scheduled' } }
      }
    },
    {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'user_message',
        messageId: 'm3',
        _meta: { 'com.orcinus-orca/origin': { kind: 'scheduled' } }
      }
    }
  ],
  [
    {
      type: 'prompt.queued',
      sessionId: 's1',
      acp: [block],
      oo: { id: 'q1', createdAt: 1, attachmentViews: [view] }
    },
    { type: 'prompt.queued', sessionId: 's1', oo: { id: 'q1', createdAt: 1 } }
  ],
  [
    {
      type: 'prompt.accepted',
      sessionId: 's1',
      oo: {
        ids: ['q1'],
        messageKey: 'u:1',
        rowId: 3,
        createdAt: 1,
        text: BODY,
        attachmentViews: [view]
      }
    },
    {
      type: 'prompt.accepted',
      sessionId: 's1',
      oo: { ids: ['q1'], messageKey: 'u:1', rowId: 3, createdAt: 1 }
    }
  ]
]

// 본문이 없거나 결정 범위 밖(도구 입출력)이라 그대로 남는다.
const KEPT: SessionEvent[] = [
  {
    type: 'session.tool',
    sessionId: 's1',
    acp: {
      sessionUpdate: 'tool_call_update',
      toolCallId: 't1',
      status: 'completed',
      rawInput: { command: 'ls' },
      content: [{ type: 'content', content: { type: 'text', text: '출력' } }]
    },
    oo: { messageKey: 'a:1' }
  },
  {
    type: 'session.state',
    sessionId: 's1',
    acp: { sessionUpdate: 'usage_update', used: 1, size: 2 }
  },
  {
    type: 'session.state',
    sessionId: 's1',
    acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'error' },
    oo: { error: { category: 'stream_error', message: '실패 이유', retryable: false } }
  }
]

let client: FakeClient
let logged: Array<[string, unknown]>

beforeEach(() => {
  client = fakeClient()
  logged = []
  setIpcTransport({
    handle: () => {},
    on: () => {},
    clients: () => [client],
    primaryClient: () => client
  })
})

afterEach(() => {
  setWireLog(false)
  setWireSink(null)
  setIpcTransport(null)
})

const listen = (redact?: boolean): void => {
  setWireSink((label, data) => logged.push([label, data]), redact ? { redact } : undefined)
  setWireLog(true)
}
const ways: Array<[string, (event: SessionEvent) => void]> = [
  ['소유 창 전송', (event) => sendChatEvent(client, event)],
  ['모든 창 방송', (event) => broadcastChatEvent(event)]
]

describe('0364 AT-03 진단 로그의 대화 본문', () => {
  for (const [name, send] of ways) {
    it(`${name} — 스트리밍 델타는 어느 출구에도 가지 않고 창에는 간다`, () => {
      for (const redact of [true, false]) {
        listen(redact)
        for (const event of DELTAS) send(event)
      }
      expect(logged).toEqual([])
      expect(client.sent.map((sent) => sent.payload)).toEqual([...DELTAS, ...DELTAS])
    })

    it(`${name} — 본문 제거 출구는 본문과 첨부 표시만 빠진 이벤트를 받는다`, () => {
      listen(true)
      for (const [event] of BODIES) send(event)
      for (const event of KEPT) send(event)
      expect(logged).toEqual([
        ...BODIES.map(([event, left]) => [event.type, left]),
        ...KEPT.map((event) => [event.type, event])
      ])
      expect(JSON.stringify(logged)).not.toContain(BODY)
      expect(client.sent.map((sent) => sent.payload)).toEqual([
        ...BODIES.map(([event]) => event),
        ...KEPT
      ])
    })
  }

  it('삽입 표지의 기록도 본문 제거 출구에서는 요청 키만 남는다', () => {
    const marker = { uuid: 'u1', text: BODY }
    for (const redact of [true, false]) {
      listen(redact)
      wireLog('processor.inserted', marker)
    }
    expect(logged).toEqual([
      ['processor.inserted', { uuid: 'u1' }],
      ['processor.inserted', marker]
    ])
  })

  it('선언하지 않은 출구는 델타를 뺀 이벤트를 보낸 그대로 받는다', () => {
    listen()
    const events = [...DELTAS, ...BODIES.map(([event]) => event), ...KEPT]
    for (const event of events) sendChatEvent(client, event)
    expect(logged).toEqual(events.slice(DELTAS.length).map((event) => [event.type, event]))
  })
})

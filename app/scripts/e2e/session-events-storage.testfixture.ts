// 0359 저장 대조 픽스처(보호 — 설계 턴 작성, 구현자 수정 불가).
//
// - SDK 흉내 대본: 시나리오마다 사용자 입력과 그 입력을 받은 하네스가 낼 SDK 메시지. 메시지 uuid 는 고정이라 기준
//   트리에서 뜬 골든과 같은 값이 다시 나온다.
// - 가짜 DB: 기록기·수신기가 부르는 `DbQueries` 메서드만 메모리에서 흉내 낸다. 모르는 메서드를 부르면 던진다 — 기록기는
//   지금 DB 메서드만 쓴다(DB 형식 그대로, 0359 D-004).
// - 피어 링크: 송신기가 보내는 프레임을 기록하고 구조화 복제(포트 경계와 같은 값 복사)를 거쳐 실제 수신기에 넣는다.
// - 안정화: 시각·uuid 처럼 실행마다 바뀌는 값을 처음 나온 차례의 이름으로 바꾼다.

import type { SessionEventType } from '../../src/shared/session-events'

type Json = Record<string, unknown>

// ── SDK 흉내 대본 ──────────────────────────────────────────────────────────────────────────

export const SESSION_ID = 's1'

export interface ScenarioTurn {
  /** 대기열 항목 id(사용자 메시지 키의 원천). */
  id: string
  text: string
  /** 이 입력을 받은 하네스가 차례로 내는 SDK 메시지. `uuid` 는 넘긴 입력의 uuid 다. */
  sdk(uuid: string): Json[]
}

export interface Scenario {
  agentKind: 'code' | 'work'
  turns: ScenarioTurn[]
}

const usage = { input_tokens: 10, output_tokens: 5 }
const init = (uuid: string, n: string): Json => ({
  type: 'system',
  subtype: 'init',
  session_id: SESSION_ID,
  model: 'm',
  uuid: `${n}-init`,
  user_message_uuids: [uuid]
})
const assistant = (n: string, content: Json[], extra: Json = {}): Json => ({
  type: 'assistant',
  session_id: SESSION_ID,
  parent_tool_use_id: null,
  uuid: `${n}-assistant`,
  ...extra,
  message: { id: `${n}-msg`, role: 'assistant', content }
})
const toolResult = (n: string, toolUseId: string, content: string, extra: Json = {}): Json => ({
  type: 'user',
  session_id: SESSION_ID,
  parent_tool_use_id: null,
  uuid: `${n}-user`,
  ...extra,
  message: {
    role: 'user',
    content: [{ type: 'tool_result', tool_use_id: toolUseId, content, is_error: false }]
  }
})
const result = (n: string, text: string, extra: Json = {}): Json => ({
  type: 'result',
  subtype: 'success',
  session_id: SESSION_ID,
  is_error: false,
  result: text,
  uuid: `${n}-result`,
  duration_ms: 1,
  num_turns: 1,
  total_cost_usd: 0.01,
  usage,
  ...extra
})
const text = (value: string): Json => ({ type: 'text', text: value })

const PROMPT_1 = 'b0000000-0000-4000-8000-000000000001'
const PROMPT_2 = 'b0000000-0000-4000-8000-000000000002'

export const SCENARIOS: Record<string, Scenario> = {
  // 새 세션 · 글 답 하나.
  text: {
    agentKind: 'code',
    turns: [
      {
        id: PROMPT_1,
        text: '첫 질문',
        sdk: (uuid) => [
          init(uuid, 'a1'),
          assistant('a2', [text('답입니다')]),
          result('a3', '답입니다')
        ]
      }
    ]
  },
  // 도구 호출과 결과 뒤 글 답.
  tool: {
    agentKind: 'code',
    turns: [
      {
        id: PROMPT_1,
        text: '파일을 읽어 줘',
        sdk: (uuid) => [
          init(uuid, 'b1'),
          assistant('b2', [
            text('읽겠습니다'),
            { type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: 'a.ts' } }
          ]),
          toolResult('b3', 'toolu_1', 'export const a = 1'),
          assistant('b4', [text('a 는 1 입니다')]),
          result('b5', 'a 는 1 입니다')
        ]
      }
    ]
  },
  // 생각 · 압축 경계 · 압축 뒤 글.
  thinking: {
    agentKind: 'code',
    turns: [
      {
        id: PROMPT_1,
        text: '생각해 줘',
        sdk: (uuid) => [
          init(uuid, 'c1'),
          assistant('c2', [
            { type: 'thinking', thinking: '음, 따져 보면', signature: 'sig-1' },
            text('생각한 답')
          ]),
          {
            type: 'system',
            subtype: 'compact_boundary',
            session_id: SESSION_ID,
            uuid: 'c3-compact',
            compact_metadata: { trigger: 'manual', pre_tokens: 1000, post_tokens: 100 }
          },
          assistant('c4', [text('압축 뒤 답')]),
          result('c5', '압축 뒤 답')
        ]
      }
    ]
  },
  // 하위 에이전트 — 부모 도구 호출 안의 글과 결과.
  subagent: {
    agentKind: 'code',
    turns: [
      {
        id: PROMPT_1,
        text: '하위 에이전트로 찾아 줘',
        sdk: (uuid) => [
          init(uuid, 'd1'),
          assistant('d2', [
            {
              type: 'tool_use',
              id: 'toolu_agent',
              name: 'Agent',
              input: { description: '찾기', prompt: '찾아라', subagent_type: 'general-purpose' }
            }
          ]),
          assistant('d3', [text('하위가 찾았다')], { parent_tool_use_id: 'toolu_agent' }),
          toolResult('d4', 'toolu_agent', '하위 결과'),
          assistant('d5', [text('찾은 결과입니다')]),
          result('d6', '찾은 결과입니다')
        ]
      }
    ]
  },
  // 턴 안 오류 — 실패 영수증 경로.
  error: {
    agentKind: 'code',
    turns: [
      {
        id: PROMPT_1,
        text: '오류가 날 질문',
        sdk: (uuid) => [
          init(uuid, 'e1'),
          assistant('e2', [text('하다가')]),
          result('e3', '', {
            subtype: 'error_during_execution',
            is_error: true,
            errors: ['하네스 실행 오류']
          })
        ]
      }
    ]
  },
  // Work 프로필 — 응답 구간 조각.
  work: {
    agentKind: 'work',
    turns: [
      {
        id: PROMPT_1,
        text: '작업해 줘',
        sdk: (uuid) => [
          init(uuid, 'f1'),
          assistant('f2', [text('작업한 답')]),
          result('f3', '작업한 답')
        ]
      }
    ]
  },
  // 이어지는 턴 — 둘째 입력은 첫 assistant 메시지가 삽입을 알린다.
  turns: {
    agentKind: 'code',
    turns: [
      {
        id: PROMPT_1,
        text: '하나',
        sdk: (uuid) => [init(uuid, 'g1'), assistant('g2', [text('첫 답')]), result('g3', '첫 답')]
      },
      {
        id: PROMPT_2,
        text: '둘',
        sdk: (uuid) => [
          assistant('g4', [text('둘째 답')], { user_message_uuids: [uuid] }),
          result('g5', '둘째 답')
        ]
      }
    ]
  }
}

// ── 가짜 DB ────────────────────────────────────────────────────────────────────────────────

interface PartRow {
  type: string
  toolRunId: string | null
  payload: unknown
}
interface MessageRow {
  id: number
  sessionId: string
  role: string
  content: string
  complete: number
  messageKey: string | null
  parts: PartRow[]
  native: string[]
}

export interface StorageSnapshot {
  sessions: Json[]
  messages: MessageRow[]
  failures: unknown[]
  artifacts: unknown[]
  background: unknown[]
  usage: unknown[]
}

export interface FakeStore {
  /** 수신기에 넣는 `DbQueries` — 모르는 메서드는 던진다. */
  readonly db: never
  /** 수신기 `usage()` 가 돌려주는 집계기 흉내 — 부를 때의 현재 어시스턴트 메시지와 사용량을 적는다. */
  readonly usage: { recordTurnUsage(turn: unknown, input: unknown): void }
  snapshot(): StorageSnapshot
}

const parse = (json: string): unknown => JSON.parse(json)

export function createFakeStore(): FakeStore {
  const sessions = new Map<string, Json>()
  const messages: MessageRow[] = []
  const failures: unknown[] = []
  const artifacts: unknown[] = []
  const background: unknown[] = []
  const usageCalls: unknown[] = []
  const byId = (id: number): MessageRow => {
    const row = messages.find((message) => message.id === id)
    if (!row) throw new Error(`가짜 DB: 없는 메시지 ${id}`)
    return row
  }
  const session = (id: string): Json => {
    const row = sessions.get(id)
    if (!row) throw new Error(`가짜 DB: 없는 세션 ${id}`)
    return row
  }
  const methods: Json = {
    insertSession(row: Json) {
      sessions.set(String(row.id), { ...row })
    },
    getSessionById(id: string) {
      const row = sessions.get(id)
      return row ? { ...row } : undefined
    },
    updateSessionPreview(id: string, preview: string) {
      session(id).preview = preview
    },
    updateSessionProviderKey(id: string, providerKey: string, _at: number, family: unknown) {
      Object.assign(session(id), { providerKey, modelFamily: family })
    },
    updateSessionTitle(id: string, title: string) {
      session(id).title = title
    },
    appendMessage(row: Json) {
      const id = messages.length + 1
      messages.push({
        id,
        sessionId: String(row.sessionId),
        role: String(row.role),
        content: String(row.content ?? ''),
        complete: row.complete === 0 ? 0 : 1,
        messageKey: (row.messageKey as string | undefined) ?? null,
        parts: [],
        native: []
      })
      return id
    },
    findMessageByKey(sessionId: string, key: string) {
      const row = messages.find((m) => m.sessionId === sessionId && m.messageKey === key)
      return row ? { id: row.id, role: row.role } : undefined
    },
    appendPart(row: {
      messageId: number
      type: string
      toolRunId: string | null
      payloadJson: string
    }) {
      const message = byId(row.messageId)
      message.parts.push({
        type: row.type,
        toolRunId: row.toolRunId,
        payload: parse(row.payloadJson)
      })
      return message.parts.length
    },
    updateMessageContent(id: number, content: string) {
      byId(id).content = content
    },
    appendMessageContent(id: number, value: string) {
      byId(id).content += value
    },
    markMessageComplete(id: number) {
      byId(id).complete = 1
    },
    upsertToolResultPartInSession(
      sessionId: string,
      messageId: number,
      toolRunId: string,
      payloadJson: string
    ) {
      for (const message of messages) {
        if (message.sessionId !== sessionId) continue
        const part = message.parts.find(
          (p) => p.type === 'tool_result' && p.toolRunId === toolRunId
        )
        if (part) {
          part.payload = parse(payloadJson)
          return
        }
      }
      byId(messageId).parts.push({ type: 'tool_result', toolRunId, payload: parse(payloadJson) })
    },
    updateToolCallInput(
      sessionId: string,
      messageId: number,
      toolRunId: string,
      toolName: string,
      input: unknown
    ) {
      const message = byId(messageId)
      if (message.sessionId !== sessionId) return
      for (const part of message.parts) {
        const payload = part.payload as Json
        if (
          part.type === 'tool_call' &&
          part.toolRunId === toolRunId &&
          payload.toolName === toolName
        )
          part.payload = { ...payload, args: input }
      }
    },
    commitUserWrite<T>(write: () => T): T {
      return write()
    },
    committedUserParts(id: number) {
      return byId(id).parts.map((part) => ({
        type: part.type,
        payload_json: JSON.stringify(part.payload)
      }))
    },
    commitTurnFailure(
      sessionId: string,
      failure: Json,
      error: unknown,
      active: boolean,
      nativeMessageId?: string
    ) {
      failures.push({ sessionId, failure, error, active, nativeMessageId: nativeMessageId ?? null })
      return { ...failure }
    },
    nativeHistory: {
      bind(messageId: number, nativeMessageId: string) {
        byId(messageId).native.push(nativeMessageId)
      },
      acceptRecovery: () => undefined,
      messageBindings(id: number) {
        return [...byId(id).native]
      }
    },
    background: {
      append(event: unknown) {
        background.push(event)
        return true
      }
    },
    artifacts: {
      linkOutput(...args: unknown[]) {
        artifacts.push({ method: 'linkOutput', args })
        return null
      },
      linkPublication(...args: unknown[]) {
        artifacts.push({ method: 'linkPublication', args })
        return null
      }
    }
  }
  const db = new Proxy(methods, {
    get(target, key) {
      if (typeof key === 'symbol') return undefined
      if (!(key in target)) throw new Error(`가짜 DB: 흉내 내지 않은 메서드 ${key}`)
      return target[key]
    }
  }) as never
  return {
    db,
    usage: {
      recordTurnUsage(turn, input) {
        const current = (turn as { currentAssistantMessageId?: number | null })
          .currentAssistantMessageId
        // 지금 길은 telemetry 이벤트, 새 길은 사용량 값을 넘긴다 — 같은 사용량을 적는다.
        const value =
          input && typeof input === 'object' && (input as Json).type === 'telemetry'
            ? (input as Json).usage
            : input
        usageCalls.push({ messageId: current ?? null, usage: value ?? null })
      }
    },
    snapshot: () =>
      structuredClone({
        sessions: [...sessions.values()],
        messages,
        failures,
        artifacts,
        background,
        usage: usageCalls
      })
  }
}

// ── 피어 링크 ──────────────────────────────────────────────────────────────────────────────

export interface PeerFrame {
  kind: 'notify' | 'request'
  method: string
  payload: Json
}

export interface ReceiverLike {
  notify(method: never, payload: unknown): void
  request(method: never, payload: unknown): unknown
}

/** 송신기가 보내는 프레임을 적고, 복제본을 받은 차례대로 실제 수신기에 넣는다. */
export function createPeerLink(receiver: ReceiverLike): {
  link: {
    notify(method: string, payload?: unknown): boolean
    request(method: string, payload?: unknown): Promise<unknown>
    onClosed(listener: () => void): () => void
  }
  frames: PeerFrame[]
} {
  const frames: PeerFrame[] = []
  return {
    frames,
    link: {
      notify(method, payload) {
        const copy = structuredClone(payload) as Json
        frames.push({ kind: 'notify', method, payload: structuredClone(copy) })
        receiver.notify(method as never, copy)
        return true
      },
      request(method, payload) {
        const copy = structuredClone(payload) as Json
        frames.push({ kind: 'request', method, payload: structuredClone(copy) })
        return Promise.resolve(receiver.request(method as never, copy)).then((answer) =>
          structuredClone(answer)
        )
      },
      onClosed: () => () => undefined
    }
  }
}

/** 이벤트를 싣는 저장 프레임 — 페이로드가 세션 이벤트(`event`)다(0359 AR-01). */
export const EVENT_METHODS: ReadonlySet<string> = new Set([
  'turn.event',
  'turn.artifactEvent',
  'turn.failureEvent'
])

export const SESSION_EVENT_TYPES: readonly SessionEventType[] = [
  'session.message',
  'session.tool',
  'session.state',
  'session.permission',
  'session.task',
  'session.info',
  'session.compaction',
  'session.notice',
  'session.schedules',
  'session.activity',
  'prompt.queued',
  'prompt.accepted',
  'prompt.cancelled',
  'artifact.published',
  'worktree.progress'
]

// ── 안정화 ─────────────────────────────────────────────────────────────────────────────────

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
const TIME_KEYS = new Set(['createdAt', 'occurredAt', 'updatedAt', 'at'])

/**
 * 실행마다 바뀌는 값(uuid · 시각)을 처음 나온 차례의 이름으로 바꾼다. 같은 값은 같은 이름이다. 객체 키는 이름 차례로
 * 걷는다 — 같은 행을 다른 키 차례로 만들어도 이름이 같게 붙는다.
 */
export function stable<T>(value: T): T {
  const names = new Map<string, string>()
  const name = (raw: string): string => {
    const key = raw.toLowerCase()
    let label = names.get(key)
    if (!label) {
      label = `<id${names.size + 1}>`
      names.set(key, label)
    }
    return label
  }
  const walk = (node: unknown, key?: string): unknown => {
    if (key !== undefined && TIME_KEYS.has(key) && typeof node === 'number') return '<t>'
    if (typeof node === 'string') return node.replace(UUID, name)
    if (Array.isArray(node)) return node.map((item) => walk(item))
    if (node && typeof node === 'object')
      return Object.fromEntries(
        Object.entries(node as Json)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, v]) => [k, walk(v, k)])
      )
    return node
  }
  return walk(value) as T
}

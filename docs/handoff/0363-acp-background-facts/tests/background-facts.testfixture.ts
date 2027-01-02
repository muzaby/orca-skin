// 0363 백그라운드 기록 대조 픽스처(보호 — 설계 턴 작성, 구현자 수정 불가).
//
// - SDK 흉내 대본: 백그라운드 셸 작업 하나가 뜨고 끝나는 턴. 메시지 uuid 는 고정이라 기준 트리에서 뜬 골든과 같은 값이
//   다시 나온다. 셸 도구 호출 · 작업 시작 · 실시간 목록 · 진행 · 끝 알림 · 해석 못 한 메시지(원본만)가 차례로 온다.
// - 가짜 기록 DB: 실제 기록 질의(`BackgroundTaskQueries`)가 부르는 SQL 문만 흉내 낸다. INSERT 의 매개변수가 곧 DB 에
//   남는 행이고, 같은 (세션 · 세대 · 키) 행은 다시 쓰지 않는다(`ON CONFLICT DO NOTHING`). 모르는 문이면 던진다.
// - 행 키 기준: 기준 트리의 행 키 규칙(원천 · 재생 표지를 뺀 사실 · 전달 신원 · 재생 표지의 정렬 JSON sha256)을 이 파일이
//   따로 갖는다 — 행 키가 바뀌면 이미 쌓인 기록과 중복 판정이 갈라진다(DB 형식 그대로).
// - 정규화: 세대 uuid · 시각 · 설치 환경 값(SDK 버전 · CLI 경로)을 처음 나온 차례의 이름으로 바꾼다. 직렬화된 문자열(패널
//   `seenEvents` 의 키) 안의 값도 같다 — 골든은 어느 체크아웃 · OS 에서도 같다.

import { createHash } from 'node:crypto'

type Json = Record<string, unknown>

// ── SDK 흉내 대본 ──────────────────────────────────────────────────────────────────────────

export const SESSION_ID = 's1'

export interface BackgroundTurn {
  /** 대기열 항목 id(사용자 메시지 키의 원천). */
  id: string
  text: string
  /** 이 입력을 받은 하네스가 차례로 내는 SDK 메시지. `uuid` 는 넘긴 입력의 uuid 다. */
  sdk(uuid: string): Json[]
}

export interface BackgroundScenario {
  agentKind: 'code' | 'work'
  turns: BackgroundTurn[]
}

const base = (n: string, extra: Json): Json => ({
  session_id: SESSION_ID,
  uuid: `bg-${n}`,
  ...extra
})

const PROMPT = 'c0000000-0000-4000-8000-000000000001'

export const BACKGROUND_SCENARIOS: Record<string, BackgroundScenario> = {
  // 셸 도구를 백그라운드로 띄우고, 작업이 진행되다 끝난 뒤 글 답으로 턴이 끝난다.
  shell: {
    agentKind: 'code',
    turns: [
      {
        id: PROMPT,
        text: '백그라운드로 돌려 줘',
        sdk: (uuid) => [
          base('init', {
            type: 'system',
            subtype: 'init',
            model: 'm',
            claude_code_version: '2.0.0',
            user_message_uuids: [uuid]
          }),
          base('call', {
            type: 'assistant',
            parent_tool_use_id: null,
            message: {
              id: 'bg-msg-1',
              role: 'assistant',
              content: [
                { type: 'text', text: '돌리겠습니다' },
                {
                  type: 'tool_use',
                  id: 'toolu_bg',
                  name: 'Bash',
                  input: { command: 'sleep 5 && echo done', run_in_background: true }
                }
              ]
            }
          }),
          base('returned', {
            type: 'user',
            parent_tool_use_id: null,
            tool_use_result: { backgroundTaskId: 'bash_1' },
            message: {
              role: 'user',
              content: [
                {
                  type: 'tool_result',
                  tool_use_id: 'toolu_bg',
                  content: 'Command running in background with ID: bash_1',
                  is_error: false
                }
              ]
            }
          }),
          base('started', {
            type: 'system',
            subtype: 'task_started',
            task_id: 'bash_1',
            tool_use_id: 'toolu_bg',
            task_type: 'local_bash',
            description: 'sleep 5 && echo done'
          }),
          base('snapshot', {
            type: 'system',
            subtype: 'background_tasks_changed',
            tasks: [
              { task_id: 'bash_1', task_type: 'local_bash', description: 'sleep 5 && echo done' }
            ]
          }),
          base('progress', {
            type: 'tool_progress',
            tool_use_id: 'toolu_bg',
            tool_name: 'Bash',
            task_id: 'bash_1',
            heartbeat: true,
            elapsed_time_seconds: 2
          }),
          base('malformed', {
            type: 'system',
            subtype: 'background_tasks_changed',
            tasks: 'not-a-list'
          }),
          base('done', {
            type: 'system',
            subtype: 'task_notification',
            task_id: 'bash_1',
            status: 'completed',
            summary: 'done',
            output_file: '/work/background/bash_1.txt'
          }),
          base('empty', { type: 'system', subtype: 'background_tasks_changed', tasks: [] }),
          base('answer', {
            type: 'assistant',
            parent_tool_use_id: null,
            message: {
              id: 'bg-msg-2',
              role: 'assistant',
              content: [{ type: 'text', text: '끝났습니다' }]
            }
          }),
          base('result', {
            type: 'result',
            subtype: 'success',
            is_error: false,
            result: '끝났습니다',
            duration_ms: 1,
            num_turns: 1,
            total_cost_usd: 0.01,
            usage: { input_tokens: 10, output_tokens: 5 }
          })
        ]
      }
    ]
  }
}

// ── 가짜 기록 DB ───────────────────────────────────────────────────────────────────────────

/** `background_task_events` 의 한 행 — INSERT 매개변수 이름 그대로다. */
export interface JournalRow {
  sessionId: string
  generation: string
  sequence: number
  receivedAt: number
  eventType: string
  eventKey: string
  payload: string
}

export interface FakeJournal {
  /** `new BackgroundTaskQueries(db)` 에 넣는 DB — 기록 질의가 준비하는 문만 흉내 낸다. */
  readonly db: never
  /** 쓰인 행(쓴 차례). 중복으로 거절된 행은 없다. */
  readonly rows: JournalRow[]
  /** 중복으로 거절된 INSERT 수. */
  rejected(): number
}

export function createJournal(): FakeJournal {
  const rows: JournalRow[] = []
  let rejected = 0
  const prepare = (sql: string): unknown => {
    const text = sql.replace(/\s+/g, ' ').trim()
    if (text.startsWith('INSERT INTO background_task_events')) {
      if (!text.includes('ON CONFLICT(session_id, generation, event_key) DO NOTHING'))
        throw new Error(`가짜 기록 DB: 중복 규칙이 다른 INSERT ${text}`)
      return {
        run(row: JournalRow) {
          const duplicate = rows.some(
            (prev) =>
              prev.sessionId === row.sessionId &&
              prev.generation === row.generation &&
              prev.eventKey === row.eventKey
          )
          if (duplicate) {
            rejected++
            return { changes: 0 }
          }
          rows.push({ ...row })
          return { changes: 1 }
        }
      }
    }
    if (text.startsWith('SELECT payload_json FROM background_task_events WHERE session_id = ?')) {
      const stateOnly = text.includes("event_type <> 'provider.message'")
      return {
        all(sessionId: string) {
          return rows
            .filter(
              (row) =>
                row.sessionId === sessionId && (!stateOnly || row.eventType !== 'provider.message')
            )
            .map((row) => ({ payload_json: row.payload }))
        }
      }
    }
    throw new Error(`가짜 기록 DB: 흉내 내지 않은 문 ${text}`)
  }
  return { db: { prepare } as never, rows, rejected: () => rejected }
}

// ── 행 키 기준 ─────────────────────────────────────────────────────────────────────────────

function canonical(value: unknown): string {
  const walk = (node: unknown): unknown => {
    if (typeof node !== 'object' || node === null) return node
    if (Array.isArray(node)) return node.map(walk)
    return Object.fromEntries(
      Object.keys(node)
        .sort()
        .map((key) => [key, walk((node as Json)[key])])
    )
  }
  return JSON.stringify(walk(value)) ?? 'null'
}

/** 기준 트리의 행 키 — 원천(`source`)을 빼고 전달 신원(uuid 가 있으면 uuid, 없으면 차례)과 재생 표지를 더한다. */
export function referenceKey(payload: Json): string {
  const { source, ...rest } = payload as Json & { source: Json }
  const identity = source.uuid ? { uuid: source.uuid } : { sequence: source.sequence }
  return createHash('sha256')
    .update(canonical({ ...rest, identity, replay: source.replay }))
    .digest('hex')
}

// ── 정규화 ─────────────────────────────────────────────────────────────────────────────────

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
const TIME_KEYS = new Set([
  'receivedAt',
  'firstSeenAt',
  'lastSeenAt',
  'updatedAt',
  'requestedAt',
  'createdAt',
  'at'
])
const ENV_KEYS = new Set(['sdkVersion', 'cliPath'])
// 직렬화된 문자열 안의 환경 값 — JSON 이스케이프째 읽는다(Windows 경로의 `\\`). 필드 차례는 중복 판정 키의 모양이라
// 그대로 둔다.
const ENV_FIELDS = new RegExp(String.raw`"(${[...ENV_KEYS].join('|')})":"(?:[^"\\]|\\.)*"`, 'g')

/** 실행마다 · 설치마다 바뀌는 값을 이름으로 바꾸고(맵 키 · 문자열 안의 값 포함) 키를 정렬한다. */
export function stableBackground<T>(value: T): T {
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
  // 환경 값을 먼저 지운다 — 설치 경로에 든 uuid 가 이름 차례를 밀지 않게 한다.
  const text = (raw: string): string => raw.replace(ENV_FIELDS, '"$1":"<env>"').replace(UUID, name)
  const walk = (node: unknown, key?: string): unknown => {
    if (key !== undefined && TIME_KEYS.has(key) && typeof node === 'number') return '<t>'
    if (key !== undefined && ENV_KEYS.has(key) && typeof node === 'string') return '<env>'
    if (typeof node === 'string') return text(node)
    if (Array.isArray(node)) return node.map((item) => walk(item))
    if (node && typeof node === 'object')
      return Object.fromEntries(
        Object.entries(node as Json)
          .map(([k, v]) => [text(k), walk(v, k)] as const)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      )
    return node
  }
  return walk(value) as T
}

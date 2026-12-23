// 0363 IT-01 · AR-02 — Claude 채널은 백그라운드 사실 · 하네스 원본 기록을 ACP 확장 알림으로 낸다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// SDK 는 흉내 query 다. 메시지마다 원본 기록 하나(`_com.orcinus-orca/provider_message`, 몸통 `record`)가 먼저, 그 메시지에서
// 해석한 사실(`_com.orcinus-orca/background_fact`, 몸통 `fact`)이 뒤에 받은 차례로 온다 — 재생 · 지난 응답의 result 도
// 원본 기록으로 건넌다. 알림 세션 = 값의 세션이고, 복구(네이티브 id ≠ 세션 id)면 둘 다 Orcinus orca 세션 id 다(0362
// D-007 · D-015 · D-019). 메시지의 값은 그 메시지의 ACP 갱신 뒤, 다음 메시지의 갱신 앞에 온다(0365 S-12 · D-073).
// 0366 S-12(설계 턴): 채널의 갱신을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import { describe, expect, it, vi } from 'vitest'

const { queryMock, messages } = vi.hoisted(() => {
  const messages: unknown[] = []
  return {
    messages,
    queryMock: vi.fn(() => ({
      async *[Symbol.asyncIterator]() {
        let i = 0
        for (;;) {
          if (i < messages.length) {
            yield messages[i++]
            continue
          }
          await new Promise(() => undefined)
        }
      },
      setPermissionMode: vi.fn(),
      interrupt: vi.fn(async () => undefined),
      setModel: vi.fn()
    }))
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import { sendPrepared } from './prepared.testfixture'
import { connectAcp } from '../common/acp-connection.testfixture'

const FACT = '_com.orcinus-orca/background_fact'
const RECORD = '_com.orcinus-orca/provider_message'

type Json = Record<string, unknown>
interface Note {
  sessionId: string
  update: Json & { sessionUpdate: string }
}

const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve))

function script(session: string): Json[] {
  const at = (uuid: string, extra: Json): Json => ({ session_id: session, uuid, ...extra })
  return [
    at('m-init', { type: 'system', subtype: 'init', model: 'm' }),
    at('m-call', {
      type: 'assistant',
      parent_tool_use_id: null,
      message: {
        id: 'msg-1',
        role: 'assistant',
        content: [
          {
            type: 'tool_use',
            id: 'toolu_bg',
            name: 'Bash',
            input: { command: 'sleep 1', run_in_background: true }
          }
        ]
      }
    }),
    at('m-returned', {
      type: 'user',
      parent_tool_use_id: null,
      tool_use_result: { backgroundTaskId: 'b1' },
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'toolu_bg', content: 'started b1' }]
      }
    }),
    at('m-started', {
      type: 'system',
      subtype: 'task_started',
      task_id: 'b1',
      tool_use_id: 'toolu_bg',
      task_type: 'local_bash',
      description: 'sleep 1'
    }),
    at('m-snapshot', {
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [{ task_id: 'b1', task_type: 'local_bash', description: 'sleep 1' }]
    }),
    at('m-malformed', { type: 'system', subtype: 'background_tasks_changed', tasks: 'x' }),
    at('m-replayed', {
      type: 'result',
      subtype: 'success',
      isReplay: true,
      is_error: false,
      result: 'earlier',
      duration_ms: 1,
      num_turns: 1,
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 1 }
    }),
    at('m-done', {
      type: 'system',
      subtype: 'task_notification',
      task_id: 'b1',
      status: 'completed',
      output_file: '/tmp/b1.out'
    })
  ]
}

async function run(
  request: { sessionId: string; nativeSessionId?: string },
  session: string
): Promise<{ notes: Note[]; order: string[] }> {
  messages.length = 0
  messages.push(...script(session))
  const notes: Note[] = []
  // 받은 차례 — 값은 그 원천 uuid, ACP 갱신은 종류와 상태.
  const order: string[] = []
  const live = connectAcp(
    await sendPrepared(new ClaudeAdapter(), {
      ...request,
      text: 'hello',
      cwd: '/tmp',
      extensions: { skills: [] }
    }),
    {
      update: (note) => {
        const update = note.update as unknown as Json
        order.push(
          `(${[update.sessionUpdate, update.status ?? update.state ?? ''].join(' ').trim()})`
        )
      },
      extension: (note) => {
        const update = note.update as unknown as Json
        const value = (update.fact ?? update.record) as Json | undefined
        if (value) order.push(String((value.source as Json).uuid))
        notes.push(structuredClone(note) as unknown as Note)
      }
    }
  )
  void live.run().catch(() => undefined)
  for (let i = 0; i < 30; i++) await flush()
  const seen = { notes: [...notes], order: [...order] }
  live.close()
  return seen
}

/** 사실 · 원본 기록 알림의 값 — 알림 세션 = 값의 세션이어야 한다. */
function entries(notes: Note[]): Json[] {
  return notes.flatMap((note) => {
    const kind = note.update.sessionUpdate
    if (kind !== FACT && kind !== RECORD) return []
    expect(Object.keys(note.update).sort()).toEqual(
      kind === FACT ? ['fact', 'sessionUpdate'] : ['record', 'sessionUpdate']
    )
    const entry = (kind === FACT ? note.update.fact : note.update.record) as Json
    expect(note.sessionId).toBe(entry.sessionId)
    expect(entry.type === 'provider.message').toBe(kind === RECORD)
    return [entry]
  })
}

const shape = (entry: Json): string =>
  [
    entry.type,
    entry.phase ?? entry.state ?? '',
    entry.taskId ?? entry.toolUseId ?? '',
    (entry.source as Json).uuid
  ].join(' ')

const EXPECTED = [
  'provider.message   m-init',
  'background.connection connected  m-init',
  'provider.message   m-call',
  'background.call started toolu_bg m-call',
  'provider.message   m-returned',
  'background.call returned toolu_bg m-returned',
  'provider.message   m-started',
  'background.task started b1 m-started',
  'provider.message   m-snapshot',
  'background.snapshot   m-snapshot',
  'provider.message   m-malformed',
  'provider.message   m-replayed',
  'provider.message   m-done',
  'background.task notification b1 m-done'
]

const ORDER = [
  '(config_option_update)',
  '(session_info_update)',
  'm-init',
  'm-init',
  '(state_update running)',
  '(tool_call_update in_progress)',
  'm-call',
  'm-call',
  '(tool_call_update completed)',
  'm-returned',
  'm-returned',
  'm-started',
  'm-started',
  '(terminal_update)',
  '(tool_call_content_chunk)',
  '(state_update running)',
  'm-snapshot',
  'm-snapshot',
  'm-malformed',
  'm-replayed',
  '(terminal_update)',
  '(terminal_update)',
  'm-done',
  'm-done'
]

describe('0363 IT-01 Claude 채널의 백그라운드 사실 · 원본 기록', () => {
  it('메시지마다 원본 기록 뒤 해석한 사실이 그 메시지의 ACP 갱신 뒤, 다음 메시지의 갱신 앞에 확장 알림으로 온다', async () => {
    const { notes, order } = await run({ sessionId: 's1' }, 's1')
    const seen = entries(notes)
    expect(seen.map(shape)).toEqual(EXPECTED)
    // 메시지마다 그 갱신 → 원본 기록 → 사실이고, 갱신 없는 메시지(깨진 목록 · 재생)는 값만 온다.
    expect(order).toEqual(ORDER)
    const sdk = script('s1')
    const records = seen.filter((entry) => entry.type === 'provider.message')
    expect(records.map((entry) => entry.raw)).toEqual(sdk)
    expect(records.map((entry) => (entry.source as Json).replay)).toEqual(
      sdk.map((message) => message.isReplay === true)
    )
    expect(records.find((entry) => (entry.source as Json).uuid === 'm-malformed')).toMatchObject({
      interpretationErrors: ['tasks must be an array']
    })
    // 한 채널은 한 세대이고, 원본과 그 사실은 같은 원천을 나눈다.
    const generations = new Set(seen.map((entry) => (entry.source as Json).generation))
    expect(generations.size).toBe(1)
    for (const entry of seen) {
      expect(entry.sessionId).toBe('s1')
      const owner = records.find(
        (record) => (record.source as Json).uuid === (entry.source as Json).uuid
      )
      expect(entry.source).toEqual(owner?.source)
    }
    expect(
      seen.find((entry) => entry.type === 'background.call' && entry.phase === 'returned')
    ).toMatchObject({ patch: { taskId: 'b1', mode: 'background' } })
  })

  it('복구(네이티브 id ≠ 세션 id)면 알림과 값의 세션은 Orcinus orca 세션 id 다', async () => {
    const { notes } = await run({ sessionId: 'oo-1', nativeSessionId: 'native-1' }, 'native-1')
    const seen = entries(notes)
    expect(seen.map(shape)).toEqual(EXPECTED)
    for (const note of notes.filter((n) => [FACT, RECORD].includes(n.update.sessionUpdate)))
      expect(note.sessionId).toBe('oo-1')
    for (const entry of seen) expect(entry.sessionId).toBe('oo-1')
    // 원본 기록의 원문은 하네스가 낸 그대로다(네이티브 id 포함).
    expect(seen.filter((entry) => entry.type === 'provider.message').map((e) => e.raw)).toEqual(
      script('native-1')
    )
  })
})

// 0356 IT-01 · AR-01 — Claude 채널의 백그라운드 갱신(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// SDK 는 흉내 query 다 — 메시지 차례는 설계 턴 실측(번들 CLI 의 백그라운드 셸: 목록 스냅숏이 task_started 보다 먼저)을
// 따른다. 셸 작업(local_bash)은 터미널(terminalId = task_id)이고 하위 세션이 아니다 · 목록에 넣기 전에 터미널을 알린다 ·
// 띄운 Bash 도구의 명령이 터미널 명령이고 그 도구 호출이 터미널을 가리킨다 · 끝은 exitStatus 를 한 번 알린 뒤 목록에서
// 뺀다. 에이전트 작업(local_agent)은 하위 세션 — 띄운 도구를 알기 전에는 목록에 넣지 않고, 소개한 뒤 넣는다. 그 밖의
// 작업은 합성 도구 호출(`task:<task_id>`)이고 ambient 작업은 목록에 넣지 않는다(ADR-024).
// 0366 S-12(설계 턴): 채널의 갱신을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'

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

const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve))
const S = 's1'
const system = (subtype: string, extra: Record<string, unknown>): Record<string, unknown> => ({
  type: 'system',
  subtype,
  session_id: S,
  uuid: `${subtype}-${String(extra.task_id ?? 'x')}-${Math.random()}`,
  ...extra
})
const toolUse = (
  id: string,
  name: string,
  input: Record<string, unknown>
): Record<string, unknown> => ({
  type: 'assistant',
  session_id: S,
  parent_tool_use_id: null,
  uuid: `a-${id}`,
  message: { id: `m-${id}`, role: 'assistant', content: [{ type: 'tool_use', id, name, input }] }
})
const toolResult = (id: string, text: string): Record<string, unknown> => ({
  type: 'user',
  session_id: S,
  parent_tool_use_id: null,
  uuid: `u-${id}`,
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text }] }
})

async function run(sequence: unknown[]): Promise<AcpUpdateSessionNotification[]> {
  messages.length = 0
  messages.push(system('init', { model: 'm' }), ...sequence)
  const notes: AcpUpdateSessionNotification[] = []
  const live = connectAcp(
    await sendPrepared(new ClaudeAdapter(), {
      sessionId: S,
      text: 'hello',
      cwd: '/tmp',
      extensions: { skills: [] }
    }),
    { update: (notification) => notes.push(notification) }
  )
  void live.run().catch(() => undefined)
  for (let i = 0; i < 20; i++) await flush()
  // 닫기 전까지의 갱신만 본다 — 닫으면 수명 기계가 idle(cancelled)로 끝낸다.
  const seen = [...notes]
  live.close()
  return seen
}

// 백그라운드 갱신만 차례대로 — 상태 갱신은 background 를 실은 것만, 하위 세션 갱신은 모두.
const background = (notes: AcpUpdateSessionNotification[]): unknown[] =>
  notes.flatMap((note): unknown[] => {
    const update = note.update
    if (update.sessionUpdate === 'state_update')
      return 'background' in update && update.background !== undefined
        ? [{ session: note.sessionId, background: update.background }]
        : []
    if (
      update.sessionUpdate === 'terminal_update' ||
      update.sessionUpdate === 'subagent_update' ||
      (update.sessionUpdate === 'tool_call_content_chunk' && update.content.type !== 'content') ||
      (update.sessionUpdate === 'tool_call_update' && update.toolCallId.startsWith('task:'))
    ) {
      // 0364(S-12): 터미널의 끝에 붙는 작업 사실(`_meta` 의 task 만 실은 갱신)은 0364 시험이 본다.
      if (
        update.sessionUpdate === 'terminal_update' &&
        update._meta?.['com.orcinus-orca/task'] !== undefined
      )
        return []
      // 0357(S-12): cancel 능력(capabilities)은 0357 시험이 본다 — 여기서는 갱신의 차례와 값만 본다.
      const { _meta, capabilities, ...rest } = update as typeof update & {
        _meta?: unknown
        capabilities?: unknown
      }
      void _meta
      void capabilities
      return [{ session: note.sessionId, ...rest }]
    }
    return []
  })

describe('0356 IT-01 Claude 채널의 백그라운드 갱신', () => {
  it('셸 작업 — 터미널을 알린 뒤 목록에 넣고, 명령·도구 호출 참조를 붙이고, 끝을 한 번 알린 뒤 뺀다(하위 세션 없음)', async () => {
    const command = 'node -e "setTimeout(()=>console.log(42),1500)"'
    const notes = await run([
      toolUse('toolu_1', 'Bash', {
        command,
        description: 'wait and print',
        run_in_background: true
      }),
      system('background_tasks_changed', {
        tasks: [{ task_id: 'b1', task_type: 'local_bash', description: 'wait and print' }]
      }),
      system('task_started', {
        task_id: 'b1',
        tool_use_id: 'toolu_1',
        description: 'wait and print',
        task_type: 'local_bash',
        is_backgrounded: true
      }),
      toolResult('toolu_1', 'Command running in background with ID: b1.'),
      system('task_updated', { task_id: 'b1', patch: { status: 'completed', end_time: 2 } }),
      system('task_notification', {
        task_id: 'b1',
        tool_use_id: 'toolu_1',
        status: 'completed',
        output_file: '/tmp/b1.output',
        summary: 'Background command "wait and print" completed (exit code 0)'
      }),
      system('background_tasks_changed', { tasks: [] })
    ])
    expect(background(notes)).toEqual([
      { session: S, sessionUpdate: 'terminal_update', terminalId: 'b1' },
      { session: S, background: [{ type: 'terminal', terminalId: 'b1' }] },
      { session: S, sessionUpdate: 'terminal_update', terminalId: 'b1', command },
      {
        session: S,
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 'toolu_1',
        content: { type: 'terminal', terminalId: 'b1' }
      },
      { session: S, sessionUpdate: 'terminal_update', terminalId: 'b1', exitStatus: {} },
      { session: S, background: [] }
    ])
    expect(notes.some((note) => note.sessionId === 'subagent:toolu_1')).toBe(false)
  })

  it('에이전트 작업 — 띄운 도구를 알기 전에는 목록에 넣지 않고, 하위 세션을 소개한 뒤 넣는다', async () => {
    const notes = await run([
      toolUse('toolu_agent', 'Agent', {
        description: 'Explore code',
        prompt: 'find it',
        subagent_type: 'general-purpose',
        run_in_background: true
      }),
      system('background_tasks_changed', {
        tasks: [{ task_id: 'a7', task_type: 'local_agent', description: 'Explore code' }]
      }),
      system('task_started', {
        task_id: 'a7',
        tool_use_id: 'toolu_agent',
        description: 'Explore code',
        task_type: 'local_agent',
        subagent_type: 'general-purpose',
        is_backgrounded: true
      })
    ])
    const seen = background(notes)
    const listed = seen.findIndex(
      (item) => (item as { background?: unknown[] }).background !== undefined
    )
    expect(listed).toBeGreaterThan(0)
    expect(seen[listed]).toEqual({
      session: S,
      background: [{ type: 'subagent', sessionId: 'subagent:toolu_agent' }]
    })
    const introduced = seen.findIndex(
      (item) =>
        (item as { sessionUpdate?: string; sessionId?: string }).sessionUpdate ===
          'subagent_update' && (item as { sessionId?: string }).sessionId === 'subagent:toolu_agent'
    )
    expect(introduced).toBeGreaterThanOrEqual(0)
    expect(introduced).toBeLessThan(listed)
    expect(
      seen.filter((item) => (item as { background?: unknown[] }).background !== undefined)
    ).toHaveLength(1)
  })

  it('그 밖의 작업은 합성 도구 호출로 알리고 끝 상태로 닫은 뒤 빼며, ambient 작업은 목록에 넣지 않는다', async () => {
    const notes = await run([
      system('background_tasks_changed', {
        tasks: [
          { task_id: 'w1', task_type: 'local_workflow', description: 'flow' },
          { task_id: 'm1', task_type: 'monitor', description: 'watch', ambient: true }
        ]
      }),
      system('task_notification', {
        task_id: 'w1',
        status: 'failed',
        output_file: '/tmp/w1.output',
        summary: 'Workflow failed'
      }),
      system('background_tasks_changed', {
        tasks: [{ task_id: 'm1', task_type: 'monitor', description: 'watch', ambient: true }]
      })
    ])
    expect(background(notes)).toEqual([
      {
        session: S,
        sessionUpdate: 'tool_call_update',
        toolCallId: 'task:w1',
        title: 'flow',
        kind: 'other',
        status: 'in_progress'
      },
      { session: S, background: [{ type: 'tool_call', toolCallId: 'task:w1' }] },
      { session: S, sessionUpdate: 'tool_call_update', toolCallId: 'task:w1', status: 'failed' },
      { session: S, background: [] }
    ])
  })
})

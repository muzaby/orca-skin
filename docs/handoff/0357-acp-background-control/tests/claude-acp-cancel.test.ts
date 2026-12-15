// 0357 IT-01 · AR-01 — Claude 채널의 작업 중지와 백그라운드로 보내기(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// SDK 는 흉내 query 다(0356 IT-01 의 실측 차례). Claude 는 작업을 하나씩 멈출 수 있어(SDK `stopTask`) 터미널 · 합성 도구
// 호출 · 하위 세션을 알릴 때 cancel 능력(`capabilities.cancel`)을 싣고, 끝(exitStatus · 끝 상태 · 하위 idle)에서 거둔다
// (`capabilities: null`). 포트의 `terminal/cancel` · `tool_call/cancel` 은 그 작업의 SDK `stopTask` 이고, 하위 세션의
// `session/cancel` 은 전경이면 먼저 백그라운드로 돌린 뒤 멈춘다. 모르는 · 끝난 대상은 -32602 로 거부한다. 확장 요청
// `_com.orcinus-orca/tool_call/background` 는 SDK `backgroundTasks` 이고 모르는 확장 메서드는 -32601 이다(ADR-025).

import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'

const { queryMock, messages, sdk } = vi.hoisted(() => {
  const messages: unknown[] = []
  const sdk = { stopTask: [] as string[], backgroundTasks: [] as string[] }
  return {
    messages,
    sdk,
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
      setModel: vi.fn(),
      stopTask: vi.fn(async (taskId: string) => {
        sdk.stopTask.push(taskId)
      }),
      backgroundTasks: vi.fn(async (toolUseId: string) => {
        sdk.backgroundTasks.push(toolUseId)
        return true
      })
    }))
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import { sendPrepared } from './prepared.testfixture'
import type { LiveTurn } from '../../../node/adapters/common/types'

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
  message: {
    id: `m-${id}`,
    role: 'assistant',
    content: [{ type: 'tool_use', id, name, input }]
  }
})
async function run(sequence: unknown[]): Promise<{
  notes: AcpUpdateSessionNotification[]
  acp: NonNullable<LiveTurn['acp']>
  close(): void
}> {
  messages.length = 0
  messages.push(system('init', { model: 'm' }), ...sequence)
  const notes: AcpUpdateSessionNotification[] = []
  const live = await sendPrepared(new ClaudeAdapter(), {
    sessionId: S,
    text: 'hello',
    cwd: '/tmp',
    extensions: { skills: [] },
    acpClient: { update: (notification) => notes.push(notification) }
  })
  void (async () => {
    for await (const _ of live.eventBatches) void _
  })().catch(() => undefined)
  for (let i = 0; i < 20; i++) await flush()
  sdk.stopTask.length = 0
  sdk.backgroundTasks.length = 0
  return { notes, acp: live.acp!, close: () => live.close() }
}

const cap = (
  notes: AcpUpdateSessionNotification[],
  test: (u: Record<string, unknown>) => boolean
): unknown[] =>
  notes.flatMap((note) => {
    const update = note.update as unknown as Record<string, unknown>
    return test(update) && 'capabilities' in update ? [update.capabilities] : []
  })
const shell = [
  toolUse('toolu_1', 'Bash', {
    command: 'sleep 30',
    description: 'sleep',
    run_in_background: true
  }),
  system('background_tasks_changed', {
    tasks: [{ task_id: 'b1', task_type: 'local_bash', description: 'sleep' }]
  }),
  system('task_started', {
    task_id: 'b1',
    tool_use_id: 'toolu_1',
    description: 'sleep',
    task_type: 'local_bash',
    is_backgrounded: true
  })
]

describe('0357 IT-01 Claude 채널의 작업 중지', () => {
  it('터미널 — 알릴 때 cancel 능력을 싣고, terminal/cancel 은 그 작업의 SDK stopTask, 끝나면 능력을 거두고 거부한다', async () => {
    const c = await run([...shell])
    expect(cap(c.notes, (u) => u.sessionUpdate === 'terminal_update')).toEqual([{ cancel: {} }])
    expect(await c.acp.cancelTerminal!({ sessionId: S, terminalId: 'b1' })).toEqual({})
    expect(sdk.stopTask).toEqual(['b1'])
    await expect(
      c.acp.cancelTerminal!({ sessionId: S, terminalId: 'nobody' })
    ).rejects.toMatchObject({
      error: { code: -32602 }
    })
    c.close()
    const done = await run([
      ...shell,
      system('task_notification', {
        task_id: 'b1',
        tool_use_id: 'toolu_1',
        status: 'stopped',
        output_file: '/tmp/b1',
        summary: 'stopped'
      }),
      system('background_tasks_changed', { tasks: [] })
    ])
    expect(cap(done.notes, (u) => u.sessionUpdate === 'terminal_update')).toEqual([
      { cancel: {} },
      null
    ])
    await expect(
      done.acp.cancelTerminal!({ sessionId: S, terminalId: 'b1' })
    ).rejects.toMatchObject({
      error: { code: -32602 }
    })
    expect(sdk.stopTask).toEqual([])
    done.close()
  })

  it('합성 도구 호출 — tool_call/cancel 은 그 작업의 SDK stopTask, 끝 상태에서 능력을 거둔다', async () => {
    const c = await run([
      system('background_tasks_changed', {
        tasks: [{ task_id: 'w1', task_type: 'local_workflow', description: 'flow' }]
      })
    ])
    expect(cap(c.notes, (u) => u.toolCallId === 'task:w1')).toEqual([{ cancel: {} }])
    expect(await c.acp.cancelToolCall!({ sessionId: S, toolCallId: 'task:w1' })).toEqual({})
    expect(sdk.stopTask).toEqual(['w1'])
    await expect(
      c.acp.cancelToolCall!({ sessionId: S, toolCallId: 'toolu_x' })
    ).rejects.toMatchObject({
      error: { code: -32602 }
    })
    c.close()
    const failed = await run([
      system('background_tasks_changed', {
        tasks: [{ task_id: 'w1', task_type: 'local_workflow', description: 'flow' }]
      }),
      system('task_notification', {
        task_id: 'w1',
        status: 'failed',
        output_file: '/tmp/w1',
        summary: 'Workflow failed'
      }),
      system('background_tasks_changed', { tasks: [] })
    ])
    expect(cap(failed.notes, (u) => u.toolCallId === 'task:w1')).toEqual([{ cancel: {} }, null])
    await expect(
      failed.acp.cancelToolCall!({ sessionId: S, toolCallId: 'task:w1' })
    ).rejects.toMatchObject({
      error: { code: -32602 }
    })
    expect(sdk.stopTask).toEqual([])
    failed.close()
  })

  it('하위 세션 — 전경이면 백그라운드로 돌린 뒤 멈추고, 백그라운드면 바로 멈춘다 · 끝난 하위 세션은 능력을 거둔다', async () => {
    const agent = (id: string, task: string, background: boolean): unknown[] => [
      toolUse(id, 'Agent', {
        description: 'Explore',
        prompt: 'p',
        subagent_type: 'general-purpose',
        run_in_background: background
      }),
      system('task_started', {
        task_id: task,
        tool_use_id: id,
        description: 'Explore',
        task_type: 'local_agent',
        subagent_type: 'general-purpose',
        is_backgrounded: background
      })
    ]
    const c = await run([...agent('toolu_fg', 'a1', false), ...agent('toolu_bg', 'a2', true)])
    // 도는 하위 세션은 능력을 한 번 알리고 거두지 않는다.
    expect(
      cap(
        c.notes,
        (u) => u.sessionUpdate === 'subagent_update' && u.sessionId === 'subagent:toolu_fg'
      )
    ).toEqual([{ cancel: {} }])
    await c.acp.cancel({ sessionId: 'subagent:nobody' })
    expect(sdk.backgroundTasks).toEqual([])
    expect(sdk.stopTask).toEqual([])
    await c.acp.cancel({ sessionId: 'subagent:toolu_fg' })
    expect(sdk.backgroundTasks).toEqual(['toolu_fg'])
    expect(sdk.stopTask).toEqual(['a1'])
    await c.acp.cancel({ sessionId: 'subagent:toolu_bg' })
    expect(sdk.backgroundTasks).toEqual(['toolu_fg'])
    expect(sdk.stopTask).toEqual(['a1', 'a2'])
    c.close()
    const settled = await run([
      ...agent('toolu_fg', 'a1', false),
      system('task_notification', {
        task_id: 'a1',
        tool_use_id: 'toolu_fg',
        status: 'completed',
        output_file: '/tmp/a1',
        summary: 'done'
      })
    ])
    expect(
      cap(
        settled.notes,
        (u) => u.sessionUpdate === 'subagent_update' && u.sessionId === 'subagent:toolu_fg'
      )
    ).toEqual([{ cancel: {} }, null])
    await settled.acp.cancel({ sessionId: 'subagent:toolu_fg' })
    expect(sdk.stopTask).toEqual([])
    settled.close()
  })

  it('백그라운드로 보내기 — 확장 요청은 SDK backgroundTasks, 모르는 확장 메서드는 -32601', async () => {
    const c = await run([])
    expect(
      await c.acp.extension!({
        method: '_com.orcinus-orca/tool_call/background',
        params: { sessionId: S, toolCallId: 'toolu_fg' }
      })
    ).toEqual({ backgrounded: true })
    expect(sdk.backgroundTasks).toEqual(['toolu_fg'])
    await expect(
      c.acp.extension!({
        method: '_com.orcinus-orca/unknown',
        params: { sessionId: S, toolCallId: 'x' }
      } as never)
    ).rejects.toMatchObject({ error: { code: -32601 } })
    c.close()
  })
})

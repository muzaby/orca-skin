// 0364 IT-02 · AR-01 — Claude 채널은 `run()` 한 번으로 끝까지 돌고, 한 일을 ACP 갱신으로만 낸다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// SDK 는 흉내 query 다. 어댑터 출력 묶음은 읽지 않는다 — 처리기가 보는 것은 `run()` 과 갱신뿐이다.
// - 응답을 닫는 idle 은 그 응답의 내용과 사용량 뒤에 온다. 본문 없이 끝난 응답도 시작과 끝이 있다.
// - 세션을 안 뒤의 실패는 갱신으로, 세션을 알기 전의 실패는 `run()` 의 결과(`unbound`)로 온다. 둘 다 거부가 아니다.
// - 하네스가 넣은 입력은 출처와 하네스 기록의 메시지 id 를 싣는다. 훅으로만 알린 입력은 기록의 id 가 없고, 답 없이 흐름이
//   끝나도 나간다.
// - 백그라운드 셸이 끝나면 그 터미널 갱신이, 그 밖의 백그라운드 작업이 끝나면 그 합성 도구 호출 갱신이 띄운 도구 호출과 결과를
//   싣는다. 알리지 않은 전경 셸은 싣지 않는다.
// 0366 S-12(설계 턴): 채널의 갱신을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'

type HookMatcher = {
  hooks: ((input: unknown, id: undefined, options: { signal: AbortSignal }) => unknown)[]
}
type QueryArgs = { options?: { hooks?: Record<string, HookMatcher[]> } }

const { queryMock, messages } = vi.hoisted(() => {
  const messages: unknown[] = []
  return {
    messages,
    queryMock: vi.fn((args: QueryArgs) => ({
      async *[Symbol.asyncIterator]() {
        for (const message of messages) {
          if (message instanceof Error) throw message
          const { hooked } = message as { hooked?: object }
          if (!hooked) {
            yield message
            continue
          }
          for (const { hooks } of args.options?.hooks?.UserPromptSubmit ?? [])
            for (const hook of hooks)
              await hook(
                { hook_event_name: 'UserPromptSubmit', session_id: 's1', ...hooked },
                undefined,
                { signal: new AbortController().signal }
              )
        }
      },
      setPermissionMode: vi.fn(),
      interrupt: vi.fn(async () => undefined),
      setModel: vi.fn(),
      close: vi.fn()
    }))
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import { sendPrepared } from './prepared.testfixture'
import { connectAcp } from '../common/acp-connection.testfixture'

const S = 's1'
const META = 'com.orcinus-orca/'
const system = (subtype: string, extra: object = {}): object => ({
  type: 'system',
  subtype,
  session_id: S,
  uuid: `${subtype}-${JSON.stringify(extra).length}`,
  ...extra
})
const init = system('init', { model: 'm' })
const answer = (text: string): object => ({
  type: 'assistant',
  session_id: S,
  parent_tool_use_id: null,
  uuid: 'native-answer',
  message: { id: 'msg-1', role: 'assistant', content: [{ type: 'text', text }] }
})
/** 하네스가 넣은 입력을 훅으로만 알린다 — 메시지로는 오지 않는다. */
const hooked = (prompt: string): object => ({ hooked: { prompt, source: 'schedule_wakeup' } })
const bash = (id: string, input: object): object => ({
  type: 'assistant',
  session_id: S,
  parent_tool_use_id: null,
  uuid: `a-${id}`,
  message: {
    id: `m-${id}`,
    role: 'assistant',
    content: [{ type: 'tool_use', id, name: 'Bash', input }]
  }
})
const toolResult = (id: string, text: string): object => ({
  type: 'user',
  session_id: S,
  parent_tool_use_id: null,
  uuid: `u-${id}`,
  message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text }] }
})
const result = (extra: object = {}): object => ({
  type: 'result',
  subtype: 'success',
  session_id: S,
  uuid: 'result-1',
  duration_ms: 1,
  is_error: false,
  num_turns: 1,
  result: '',
  usage: { input_tokens: 1, output_tokens: 1 },
  ...extra
})

const label = (update: AcpSessionUpdate): string =>
  update.sessionUpdate === 'state_update'
    ? `${update.state}${update.state === 'idle' ? `(${update.stopReason ?? '-'})` : ''}`
    : update.sessionUpdate === 'tool_call_update'
      ? `${update.toolCallId} ${update.status}`
      : update.sessionUpdate

async function run(
  sequence: unknown[],
  sessionId: string | null = S
): Promise<{ outcome: unknown; updates: AcpSessionUpdate[]; labels: string[] }> {
  messages.push(...sequence)
  const updates: AcpSessionUpdate[] = []
  const live = connectAcp(
    await sendPrepared(new ClaudeAdapter(), {
      sessionId,
      text: '질문',
      cwd: '/tmp',
      extensions: { skills: [] }
    }),
    { update: ({ update }) => void updates.push(update) }
  )
  const outcome = await live.run().then(
    (value) => value,
    (reason: unknown) => ({ rejected: reason })
  )
  // 설정 알림은 턴의 차례가 아니다.
  const labels = updates.map(label).filter((name) => name !== 'config_option_update')
  return { outcome, updates, labels }
}

beforeEach(() => void (messages.length = 0))

describe('0364 IT-02 Claude 채널의 실행', () => {
  it('내용과 사용량을 낸 다음 응답을 닫고, 흐름이 끝나면 풀린다', async () => {
    const { outcome, labels } = await run([init, answer('답'), result()])
    expect(labels).toEqual([
      'session_info_update',
      'running',
      'agent_message',
      'usage_update',
      'idle(end_turn)'
    ])
    expect(outcome).toEqual({ unbound: [] })
  })

  it('본문 없이 끝난 응답도 시작과 끝이 있다', async () => {
    const { labels } = await run([init, result()])
    expect(labels).toEqual(['session_info_update', 'running', 'usage_update', 'idle(end_turn)'])
  })

  it('실패로 끝난 응답은 사용량 다음의 끝에 분류된 오류를 싣는다', async () => {
    const { outcome, labels, updates } = await run([
      init,
      answer('하다가'),
      result({ subtype: 'error_during_execution', is_error: true, errors: ['끊김'] })
    ])
    expect(labels.slice(-2)).toEqual(['usage_update', 'idle(error)'])
    expect(updates.at(-1)).toMatchObject({
      _meta: { [`${META}error`]: { category: expect.any(String), message: expect.any(String) } }
    })
    expect(outcome).toEqual({ unbound: [] })
  })

  it('시작하지 못하고 실패한 응답은 빈 응답을 열지 않고 실패를 싣는 idle 하나로 끝난다', async () => {
    const { outcome, labels, updates } = await run([
      init,
      result({ subtype: 'error_during_execution', is_error: true, errors: ['끊김'] })
    ])
    expect(labels).toEqual(['session_info_update', 'usage_update', 'idle(-)'])
    expect(updates.at(-1)).toMatchObject({
      _meta: { [`${META}error`]: { category: expect.any(String), message: expect.any(String) } }
    })
    expect(outcome).toEqual({ unbound: [] })
  })

  it('세션을 안 뒤 흐름이 끊기면 그 응답의 끝이 실패를 싣고, 실행은 거부하지 않는다', async () => {
    const { outcome, labels, updates } = await run([
      init,
      answer('하다가'),
      new Error('파이프 끊김')
    ])
    expect(labels.at(-1)).toBe('idle(error)')
    expect(updates.at(-1)).toMatchObject({
      _meta: { [`${META}error`]: { message: expect.stringContaining('파이프 끊김') } }
    })
    expect(outcome).toEqual({ unbound: [] })
  })

  it('세션을 알기 전의 실패는 갱신 없이 실행의 결과로 온다', async () => {
    const { outcome, updates } = await run([new Error('못 띄움')], null)
    expect(updates.filter(({ sessionUpdate }) => sessionUpdate !== 'config_option_update')).toEqual(
      []
    )
    expect(outcome).toEqual({
      unbound: [expect.objectContaining({ message: expect.stringContaining('못 띄움') })]
    })
  })
})

describe('0364 IT-02 Claude 갱신이 싣는 사실', () => {
  it('하네스가 넣은 입력은 출처와 하네스 기록의 메시지 id 를 싣는다', async () => {
    const own = {
      type: 'user',
      session_id: S,
      parent_tool_use_id: null,
      uuid: 'native-own',
      origin: { kind: 'task-notification', subkind: 'scheduled-trigger' },
      message: { role: 'user', content: '예약 입력' }
    }
    const { updates } = await run([init, answer('답'), own, answer('자동 답'), result()])
    expect(updates.find(({ sessionUpdate }) => sessionUpdate === 'user_message')).toMatchObject({
      messageId: 'native-own',
      content: [{ type: 'text', text: '예약 입력' }],
      _meta: {
        [`${META}origin`]: { kind: 'scheduled' },
        [`${META}nativeMessageId`]: 'native-own'
      }
    })
  })

  it.each([
    ['닫히면', [], ['idle(cancelled)']],
    ['끊기면 실패보다 먼저', [new Error('파이프 끊김')], ['idle(error)']]
  ])('하네스가 넣은 입력을 알린 뒤 답 없이 흐름이 %s 그 입력을 낸다', async (_name, end, rest) => {
    const { labels, updates } = await run([init, answer('답'), hooked('예약 입력'), ...end])
    expect(labels).toEqual([
      'session_info_update',
      'running',
      'agent_message',
      'user_message',
      ...rest
    ])
    const own = updates.find(({ sessionUpdate }) => sessionUpdate === 'user_message')
    expect(own).toMatchObject({
      content: [{ type: 'text', text: '예약 입력' }],
      _meta: { [`${META}origin`]: { kind: 'scheduled' } }
    })
    expect(own?._meta).not.toHaveProperty([`${META}nativeMessageId`])
  })

  it.each([
    ['셸이 끝나면 그 터미널', 'local_bash', 'terminal_update:b1'],
    ['그 밖의 작업이 끝나면 그 합성 도구 호출', 'monitor', 'tool_call_update:task:b1']
  ])('백그라운드 %s 갱신이 띄운 도구 호출과 결과를 싣는다', async (_name, taskType, carrier) => {
    const { updates } = await run([
      init,
      bash('toolu_1', { command: 'sleep 1', run_in_background: true }),
      system('background_tasks_changed', {
        tasks: [{ task_id: 'b1', task_type: taskType, description: 'sleep' }]
      }),
      system('task_started', {
        task_id: 'b1',
        tool_use_id: 'toolu_1',
        description: 'sleep',
        task_type: taskType,
        is_backgrounded: true
      }),
      toolResult('toolu_1', 'Command running in background with ID: b1.'),
      system('task_notification', {
        task_id: 'b1',
        tool_use_id: 'toolu_1',
        status: 'completed',
        summary: '끝났다'
      }),
      result()
    ])
    const facts = updates.flatMap((update) => {
      const { sessionUpdate, terminalId, toolCallId, _meta } = update as {
        sessionUpdate: string
        terminalId?: string
        toolCallId?: string
        _meta?: Record<string, unknown>
      }
      const task = _meta?.[`${META}task`]
      return task ? [{ carrier: `${sessionUpdate}:${terminalId ?? toolCallId}`, task }] : []
    })
    expect(facts).toEqual([
      {
        carrier,
        task: expect.objectContaining({
          toolUseId: 'toolu_1',
          phase: 'settled',
          status: 'completed',
          summary: '끝났다'
        })
      }
    ])
  })

  it('알리지 않은 전경 셸의 작업 사실은 싣지 않는다 — 도구 호출의 결과가 끝이다', async () => {
    const { updates, labels } = await run([
      init,
      bash('toolu_2', { command: 'ls' }),
      system('task_started', {
        task_id: 'b2',
        tool_use_id: 'toolu_2',
        description: 'ls',
        task_type: 'local_bash'
      }),
      system('task_notification', {
        task_id: 'b2',
        tool_use_id: 'toolu_2',
        status: 'completed',
        summary: '끝났다'
      }),
      toolResult('toolu_2', 'a.txt'),
      result()
    ])
    expect(JSON.stringify(updates)).not.toContain(`${META}task`)
    expect(labels.filter((name) => name.startsWith('toolu_2'))).toEqual([
      'toolu_2 in_progress',
      'toolu_2 completed'
    ])
  })
})

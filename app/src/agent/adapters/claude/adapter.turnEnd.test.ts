// 0211 라운드 5 — D25·D26 / VP-72 · §10 EP-46 ①②.
//
// `turn-end-hook.test.ts` 는 **팩토리**(`makeTurnEndHook`)만 잰다. 그래서 어댑터가 그 조각을
// `query` 옵션에 싣지 않아도(D25), 신호를 이벤트로 비우지 않아도(D26) 전 스위트가 초록이었다 —
// 계기의 시작점과 이벤트가 되는 자리가 무관측이었다.
//
// 여기서는 **claude.ts 자신**을 돌린다. fake SDK 스트림이 세 가지를 준다.
//   ① `query` 가 받은 실제 `options.hooks` — `Stop` 매처가 실렸는가(EP-46 ①).
//   ② 스트림 도중 `Stop` 발화 → 다음 SDK 메시지의 배치에 `turn.ended` 가 실리는가(EP-46 ②).
//   ③ 마지막 메시지 뒤 발화 → 꼬리 드레인이 그것을 흘리지 않는가(같은 지점의 형제 경로).

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OO_OUTPUT_CAPTURED_UPDATE, OO_SCHEDULES_UPDATE } from '../common/acp-extensions'
import { ACP_ORIGIN_META } from '../common/acp-port'
import { OO_ERROR_META } from '../common/acp-oo-meta'
import { collectAcpTurn, type AcpUpdateBody } from '../common/acp-records.testfixture'

type HookCallback = (input: unknown, toolUseId: unknown, opts: unknown) => Promise<unknown>
type Step = Record<string, unknown> | (() => Promise<void>)

const h = vi.hoisted(() => {
  const state = {
    options: null as null | { hooks?: Record<string, { hooks: HookCallback[] }[]> },
    script: [] as Step[]
  }
  return {
    state,
    queryMock: vi.fn(
      (args: { options?: Record<string, unknown>; prompt?: AsyncIterable<unknown> }) => {
        state.options = (args.options ?? {}) as (typeof state)['options']
        return {
          async *[Symbol.asyncIterator]() {
            for (const step of state.script) {
              if (typeof step === 'function') {
                await step()
                continue
              }
              yield step
            }
          },
          setPermissionMode: vi.fn(),
          interrupt: vi.fn(),
          setModel: vi.fn()
        }
      }
    )
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: h.queryMock }))

import { ClaudeAdapter } from './adapter'
import type { TurnRequest } from '../common/turn'
import { sendPrepared } from './prepared.testfixture'

const INIT = { type: 'system', subtype: 'init', session_id: 's1', model: 'm' }
const ASSISTANT = {
  type: 'assistant',
  session_id: 's1',
  message: { content: [{ type: 'text', text: '안녕' }] }
}
const RESULT = {
  type: 'result',
  subtype: 'success',
  session_id: 's1',
  duration_ms: 10,
  is_error: false,
  num_turns: 1,
  usage: { input_tokens: 1, output_tokens: 1 }
}

const req = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hello',
  cwd: '/tmp',
  extensions: { skills: [] }
})

/** SDK처럼 병합된 Stop 콜백을 모두 발화한다. 계획 파일 셀 정리와 턴 종료가 공존한다. */
function stopCallback(): HookCallback {
  const matchers = h.state.options?.hooks?.Stop
  expect(
    matchers,
    'query options 에 Stop 매처가 없다 — 계기의 시작점이 배선되지 않았다'
  ).toBeDefined()
  expect(matchers).toHaveLength(2)
  return async (input, toolUseId, options) => {
    for (const matcher of matchers!) {
      for (const callback of matcher.hooks) await callback(input, toolUseId, options)
    }
  }
}

/** 한 턴을 끝까지 돌려 ACP 갱신 몸통을 받은 차례대로 모은다(0362 D-003 — 배치 순회를 대신한다). */
async function run(script: Step[], request = req()): Promise<readonly AcpUpdateBody[]> {
  h.state.script = script
  h.state.options = null
  const live = await sendPrepared(new ClaudeAdapter(), request)
  return (await collectAcpTurn(live)).updates
}

/** 결과물 확인 갱신만 — 받은 차례대로(출력 내용 갱신 `output_captured`). */
const outputsOf = (updates: readonly AcpUpdateBody[]): unknown[] =>
  updates.filter((u) => u.update.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE).map((u) => u.update)

const sessionUpdatesOf = (updates: readonly AcpUpdateBody[]): string[] =>
  updates.map((u) => u.update.sessionUpdate)
const schedulesOf = (updates: readonly AcpUpdateBody[]): unknown[] =>
  updates.filter((u) => u.update.sessionUpdate === OO_SCHEDULES_UPDATE).map((u) => u.update)
const inputsOf = (updates: readonly AcpUpdateBody[]): unknown[] =>
  updates.filter((u) => u.update.sessionUpdate === 'user_message').map((u) => u.update)
const idlesOf = (updates: readonly AcpUpdateBody[]): AcpUpdateBody[] =>
  updates.filter(
    (u) =>
      u.update.sessionUpdate === 'state_update' &&
      (u.update as { state?: unknown }).state === 'idle'
  ) as AcpUpdateBody[]

const fireStop =
  (input: unknown = {}) =>
  async (): Promise<void> => {
    await stopCallback()(input, undefined, {})
  }

const firePrompt = (prompt: string, source?: string) => async (): Promise<void> => {
  const callback = h.state.options?.hooks?.UserPromptSubmit?.[0]?.hooks[0]
  expect(callback, 'SDK가 숨기는 자동 입력을 받는 UserPromptSubmit hook').toBeDefined()
  await callback!(
    { hook_event_name: 'UserPromptSubmit', prompt, ...(source ? { source } : {}) },
    undefined,
    {}
  )
}

beforeEach(() => {
  h.queryMock.mockClear()
})

describe('ordinary output hook to response stream', () => {
  const outputStop = async (): Promise<void> => {
    for (const matcher of h.state.options?.hooks?.Stop ?? [])
      for (const hook of matcher.hooks)
        await hook(
          { hook_event_name: 'Stop', last_assistant_message: '[result](/tmp/result.md)' },
          undefined,
          {}
        )
  }
  const file = {
    publicationId: 'output-1',
    artifactFileId: 'file-1',
    title: 'Result',
    filename: 'result.md',
    kind: 'markdown' as const,
    category: 'file' as const,
    sizeBytes: 2,
    publishedAt: 1
  }
  const request = (): TurnRequest => ({
    ...req(),
    runtimeToolContext: {
      cwd: '/tmp',
      extraDirs: [],
      getSignal: () => new AbortController().signal,
      waitForSession: async () => 's1'
    },
    extensions: {
      ...req().extensions!,
      outputFiles: { directory: '/tmp', capture: vi.fn(async () => file) }
    }
  })
  it('drains Stop output after the response text and before its telemetry', async () => {
    const updates = await run([INIT, ASSISTANT, outputStop, RESULT], request())
    const sequence = updates.map((u) => u.update.sessionUpdate)
    const outputIndex = sequence.indexOf(OO_OUTPUT_CAPTURED_UPDATE)
    expect(outputIndex).toBeGreaterThan(sequence.indexOf('agent_message'))
    expect(outputIndex).toBeLessThan(sequence.indexOf('usage_update'))
    expect(updates[outputIndex].update).toEqual({
      sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE,
      artifact: file
    })
  })
  it('retains a Write identity while waiting for the final response', async () => {
    const write = async (): Promise<void> => {
      for (const matcher of h.state.options?.hooks?.PostToolUse ?? [])
        for (const hook of matcher.hooks)
          await hook(
            {
              hook_event_name: 'PostToolUse',
              tool_name: 'Write',
              tool_use_id: 'write-original',
              tool_input: { file_path: '/tmp/result.md', content: 'ok' },
              tool_response: {}
            },
            'write-original',
            {}
          )
    }
    const updates = await run([INIT, write, ASSISTANT, RESULT], request())
    expect(outputsOf(updates)).toEqual([
      { sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE, artifact: file, toolCallId: 'write-original' }
    ])
  })
  it('does not assign a Stop capture without a result boundary to another response', async () => {
    const updates = await run([INIT, ASSISTANT, outputStop], request())
    expect(outputsOf(updates)).toEqual([])
  })
  it('does not attach a late Stop after a result to the next persistent response', async () => {
    const current = request()
    const updates = await run([INIT, ASSISTANT, RESULT, outputStop, ASSISTANT, RESULT], current)
    expect(current.extensions?.outputFiles?.capture).toHaveBeenCalledOnce()
    expect(outputsOf(updates)).toEqual([])
  })
  it('does not let background child text reopen the main response scope', async () => {
    const updates = await run(
      [
        INIT,
        ASSISTANT,
        RESULT,
        { ...ASSISTANT, parent_tool_use_id: 'background-task' },
        outputStop,
        ASSISTANT,
        RESULT
      ],
      request()
    )
    expect(outputsOf(updates)).toEqual([])
  })
  it('retains a Stop that races consumption of the initial assistant message', async () => {
    const updates = await run([INIT, outputStop, ASSISTANT, RESULT], request())
    expect(outputsOf(updates)).toHaveLength(1)
  })
  it('drops a capture interrupted after its hook completed and before the result', async () => {
    const controller = new AbortController()
    const current = request()
    current.runtimeToolContext = {
      ...current.runtimeToolContext!,
      getSignal: () => controller.signal
    }
    const updates = await run(
      [INIT, ASSISTANT, outputStop, async () => controller.abort(), RESULT],
      current
    )
    expect(current.extensions?.outputFiles?.capture).toHaveBeenCalledOnce()
    expect(outputsOf(updates)).toEqual([])
  })
})

describe('claude.ts 턴 종료 배선 (D25·D26 · VP-72 · EP-46 ①②)', () => {
  it('`query` 옵션에 `Stop` 매처를 싣는다 — 다른 hook 조각과 병합돼도 남는다', async () => {
    await run([INIT])

    const hooks = h.state.options?.hooks ?? {}
    // 형제 조각(PreToolUse 격리 가드)이 함께 실린다 — `Stop` 만 있는 조각을 통째로 잃은
    // 변이와 hooks 자체가 빈 변이를 구분한다.
    expect(Object.keys(hooks)).toContain('Stop')
    expect(Object.keys(hooks)).toContain('PreToolUse')
    expect(hooks.Stop).toHaveLength(2)
    for (const matcher of hooks.Stop) expect(typeof matcher.hooks[0]).toBe('function')
  })

  // `turn.ended` 는 퇴역했다(plan 표 — 끝은 idle, ADR-015). 옛 "다음 배치의 turn.ended" 계기는 idle 갱신으로 옮긴다.
  it('스트림 도중 `Stop` 이 나도 턴 끝은 결과 뒤의 idle 갱신 한 번이다', async () => {
    const updates = await run([INIT, ASSISTANT, fireStop(), RESULT])

    expect(idlesOf(updates)).toMatchObject([{ sessionId: 's1', update: { state: 'idle' } }])
  })

  it('마지막 메시지 뒤에 발화해도 꼬리 드레인이 idle 을 두 번 내지 않는다', async () => {
    const updates = await run([INIT, RESULT, fireStop()])

    expect(idlesOf(updates)).toHaveLength(1)
    expect(sessionUpdatesOf(updates).at(-1)).toBe('state_update')
  })

  it('Stop 예약 스냅샷을 종료 전 telemetry보다 먼저 전달한다', async () => {
    const schedules = [
      { id: 'cron1', schedule: '*/5 * * * *', recurring: true, prompt: '빌드 확인' }
    ]
    const updates = await run([INIT, ASSISTANT, fireStop({ session_crons: schedules }), RESULT])
    const sequence = sessionUpdatesOf(updates)

    expect(schedulesOf(updates)).toEqual([
      { sessionUpdate: OO_SCHEDULES_UPDATE, schedules, pendingWakeup: false }
    ])
    expect(sequence.indexOf(OO_SCHEDULES_UPDATE)).toBeLessThan(sequence.indexOf('usage_update'))
    expect(sequence.at(-1)).toBe('state_update')
  })

  it('명시적인 빈 예약 배열은 목록을 비우고, 누락/잘못된 배열은 목록을 지우지 않는다', async () => {
    const updates = await run([
      INIT,
      fireStop({ session_crons: [] }),
      RESULT,
      fireStop(),
      fireStop({ session_crons: [{ id: 'legacy', interval: '* * * * *' }] }),
      fireStop({ session_crons: null }),
      RESULT
    ])
    expect(schedulesOf(updates)).toEqual([
      { sessionUpdate: OO_SCHEDULES_UPDATE, schedules: [], pendingWakeup: false }
    ])
  })

  it('마지막 SDK 메시지 이후의 Stop도 예약 스냅샷을 종료 뒤에 드레인한다', async () => {
    const schedules = [
      { id: 'loop1', schedule: '15 8 * * *', recurring: false, prompt: '/loop 확인' }
    ]
    const updates = await run([INIT, RESULT, fireStop({ session_crons: schedules })])

    expect(updates.at(-1)?.update).toEqual({
      sessionUpdate: OO_SCHEDULES_UPDATE,
      schedules,
      pendingWakeup: false
    })
    expect(idlesOf(updates)).toHaveLength(1)
  })

  it.each([
    { schedules: undefined, stop: false },
    { schedules: undefined, stop: true },
    { schedules: [], stop: true },
    {
      schedules: [{ id: 'loop1', schedule: '15 8 * * *', recurring: false, prompt: '/loop 확인' }],
      stop: true
    }
  ])(
    '첫 wakeup 영수증은 Stop 전에 전달되고 유효한 전체 스냅샷만 대기 플래그를 해제한다 (%s)',
    async ({ schedules, stop }) => {
      const script: Step[] = [
        INIT,
        {
          type: 'assistant',
          message: {
            content: [
              { type: 'tool_use', id: 'wake1', name: 'ScheduleWakeup', input: { delaySeconds: 60 } }
            ]
          }
        },
        {
          type: 'user',
          tool_use_result: {
            scheduledFor: 1_900_000_000_000,
            clampedDelaySeconds: 60,
            wasClamped: false
          },
          message: {
            content: [{ type: 'tool_result', tool_use_id: 'wake1', content: 'scheduled' }]
          }
        },
        ...(!stop
          ? []
          : schedules !== undefined
            ? [fireStop({ session_crons: schedules })]
            : [fireStop({ session_crons: [{}] })]),
        RESULT,
        {
          type: 'assistant',
          message: {
            content: [
              { type: 'tool_use', id: 'delete1', name: 'CronDelete', input: { id: 'missing' } }
            ]
          }
        },
        {
          type: 'user',
          tool_use_result: { id: 'missing' },
          message: {
            content: [{ type: 'tool_result', tool_use_id: 'delete1', content: 'deleted' }]
          }
        }
      ]
      const updates = await run(script)
      expect(schedulesOf(updates)).toEqual([
        { sessionUpdate: OO_SCHEDULES_UPDATE, schedules: [], pendingWakeup: true },
        ...(schedules !== undefined
          ? [{ sessionUpdate: OO_SCHEDULES_UPDATE, schedules, pendingWakeup: false }]
          : []),
        {
          sessionUpdate: OO_SCHEDULES_UPDATE,
          schedules: schedules ?? [],
          pendingWakeup: schedules === undefined
        }
      ])
    }
  )

  it.each([
    {
      name: 'ScheduleWakeup',
      input: { delaySeconds: 60 },
      output: { scheduledFor: 1_900_000_000_000 },
      terminal: true
    },
    {
      name: 'ScheduleWakeup',
      input: { delaySeconds: 60 },
      output: { scheduledFor: 1_900_000_000_000 },
      terminal: false
    },
    {
      name: 'CronCreate',
      input: { cron: '* * * * *', prompt: 'check' },
      output: { id: 'cron1', recurring: true },
      terminal: true
    },
    {
      name: 'CronCreate',
      input: { cron: '* * * * *', prompt: 'check' },
      output: { id: 'cron1', recurring: true },
      terminal: false
    }
  ])(
    'Stop callback이 $name 영수증 소비보다 앞서도 전체 목록이 마지막 정본이다 (terminal=$terminal)',
    async ({ name, input, output, terminal }) => {
      const updates = await run([
        INIT,
        {
          type: 'assistant',
          message: { content: [{ type: 'tool_use', id: 'pending1', name, input }] }
        },
        fireStop({ session_crons: [] }),
        {
          type: 'user',
          tool_use_result: output,
          message: {
            content: [{ type: 'tool_result', tool_use_id: 'pending1', content: 'scheduled' }]
          }
        },
        ...(terminal ? [RESULT] : [])
      ])
      const snapshots = schedulesOf(updates)
      expect(snapshots).toHaveLength(2)
      expect(snapshots.at(-1)).toEqual({
        sessionUpdate: OO_SCHEDULES_UPDATE,
        schedules: [],
        pendingWakeup: false
      })
      if (terminal) expect(sessionUpdatesOf(updates)).toContain('usage_update')
    }
  )

  it('Stop 스냅샷이 큐에 있는 채로 스트림이 실패해도 늦은 영수증 뒤에 정본을 적용하고 오류를 idle 에 싣는다', async () => {
    const updates = await run([
      INIT,
      {
        type: 'assistant',
        message: {
          content: [
            { type: 'tool_use', id: 'wake1', name: 'ScheduleWakeup', input: { delaySeconds: 60 } }
          ]
        }
      },
      fireStop({ session_crons: [] }),
      {
        type: 'user',
        tool_use_result: { scheduledFor: 1_900_000_000_000 },
        message: { content: [{ type: 'tool_result', tool_use_id: 'wake1', content: 'scheduled' }] }
      },
      async (): Promise<void> => {
        throw new Error('transport closed')
      }
    ])
    expect(schedulesOf(updates).at(-1)).toEqual({
      sessionUpdate: OO_SCHEDULES_UPDATE,
      schedules: [],
      pendingWakeup: false
    })
    expect(idlesOf(updates).at(-1)?.update._meta).toMatchObject({
      [OO_ERROR_META]: expect.anything()
    })
  })

  it('SDK가 user wire를 생략한 자동 입력도 첫 응답 전에 한 번 보존한다', async () => {
    const updates = await run([
      INIT,
      firePrompt('hello'),
      ASSISTANT,
      RESULT,
      firePrompt('정기 확인'),
      ASSISTANT,
      fireStop({ session_crons: [] }),
      RESULT
    ])
    const received = inputsOf(updates)
    // 첫 입력(hello)은 시작 입력이라 자동 수신이 아니다 — 자동 수신은 정기 확인 한 건이다.
    expect(received).toHaveLength(1)
    expect(received.at(-1)).toMatchObject({
      sessionUpdate: 'user_message',
      _meta: { [ACP_ORIGIN_META]: { kind: 'automatic' } }
    })
    expect(JSON.stringify(received.at(-1))).toContain('정기 확인')
  })

  it('hook와 실제 channel wire를 합쳐 출처가 있는 메시지 하나만 보존한다', async () => {
    const updates = await run([
      INIT,
      firePrompt('hello'),
      ASSISTANT,
      RESULT,
      firePrompt('CI failed'),
      {
        type: 'user',
        message: { content: 'CI failed' },
        origin: { kind: 'channel', server: 'CI' },
        isReplay: true,
        uuid: 'channel-1'
      },
      ASSISTANT,
      RESULT
    ])
    const received = inputsOf(updates).filter((u) => JSON.stringify(u).includes('CI failed'))
    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({
      messageId: 'channel-1',
      _meta: { [ACP_ORIGIN_META]: { kind: 'channel', label: 'CI', format: 'plain' } }
    })
  })

  it('initial/prelude/후속 실제 송신을 hook 자동수신에서 제외한다', async () => {
    h.state.script = [
      INIT,
      firePrompt('prelude\nhello'),
      ASSISTANT,
      RESULT,
      async () => {
        await live.pushTurn!({ ...req(), text: 'follow-up', promptUuid: 'follow' })
      },
      firePrompt('follow-up'),
      ASSISTANT,
      RESULT,
      firePrompt('follow-up'),
      ASSISTANT,
      RESULT
    ]
    const live = await sendPrepared(new ClaudeAdapter(), {
      ...req(),
      preludes: [{ ids: ['p'], text: 'prelude', uuid: 'p', createdAt: 1 }]
    })
    const { updates } = await collectAcpTurn(live)
    expect(JSON.stringify(updates)).not.toContain(OO_ERROR_META)
    // 같은 문자열이 다음에 외부에서 재발화한 한 건만 남는다.
    expect(inputsOf(updates).filter((u) => JSON.stringify(u).includes('follow-up'))).toHaveLength(1)
  })

  it('첫 모델 출력 전 provider 오류도 이미 수신한 자동 입력을 잃지 않는다', async () => {
    const updates = await run([
      INIT,
      firePrompt('외부 확인'),
      async () => {
        throw new Error('provider failed')
      }
    ])
    expect(inputsOf(updates)).toHaveLength(1)
    expect(idlesOf(updates).at(-1)?.update._meta).toMatchObject({
      [OO_ERROR_META]: expect.anything()
    })
  })

  it('records a provider reminder once before its response without adding another SDK prompt', async () => {
    const text = '<system-reminder>Review the completed task.</system-reminder>'
    h.state.script = [
      INIT,
      firePrompt('hello', 'sdk'),
      ASSISTANT,
      RESULT,
      firePrompt(text, 'system'),
      {
        type: 'user',
        session_id: 's1',
        uuid: 'reminder-1',
        parent_tool_use_id: null,
        isSynthetic: true,
        shouldQuery: false,
        origin: { kind: 'auto-continuation' },
        message: { content: text }
      },
      ASSISTANT,
      RESULT
    ]
    const live = await sendPrepared(new ClaudeAdapter(), req())
    const input = h.queryMock.mock.calls[0][0].prompt![Symbol.asyncIterator]()
    expect(await input.next()).toMatchObject({
      done: false,
      value: { type: 'user', message: { content: 'hello' } }
    })
    let updates: readonly AcpUpdateBody[]
    try {
      updates = (await collectAcpTurn(live)).updates
    } finally {
      live.close()
    }
    expect(inputsOf(updates)).toEqual([
      expect.objectContaining({
        sessionUpdate: 'user_message',
        messageId: 'reminder-1',
        _meta: { [ACP_ORIGIN_META]: { kind: 'automatic', format: 'system-reminder' } }
      })
    ])
    const sequence = sessionUpdatesOf(updates)
    expect(sequence.indexOf('agent_message', sequence.indexOf('user_message'))).toBeGreaterThan(
      sequence.indexOf('user_message')
    )
    expect(await input.next()).toEqual({ done: true, value: undefined })
    expect(h.queryMock).toHaveBeenCalledTimes(1)
  })
})

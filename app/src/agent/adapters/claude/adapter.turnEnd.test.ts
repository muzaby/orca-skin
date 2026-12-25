import { loadClaudeSdk } from './sdk'
// 0211 라운드 5 — D25·D26 / VP-72 · §10 EP-46 ①②.
//
// `turn-end-hook.test.ts` 는 **팩토리**(`makeTurnEndHook`)만 잰다. 그래서 어댑터가 그 조각을
// `query` 옵션에 싣지 않아도(D25), 신호를 이벤트로 비우지 않아도(D26) 전 스위트가 초록이었다 —
// 계기의 시작점과 이벤트가 되는 자리가 무관측이었다.
//
// 여기서는 **claude.ts 자신**을 돌린다. fake SDK 스트림이 세 가지를 준다.
//   ① `query` 가 받은 실제 `options.hooks` — `Stop` 매처가 실렸는가(EP-46 ①).
//   ② 스트림 도중 `Stop` 발화 → 예약 스냅샷·산출물 캡처가 `result` 의 `usage_update`·`state_update(idle)`
//      앞에 실리는가 (turn.ended 는 D-070 으로 별도 이벤트가 아닌 idle 전이로 통합됨).
//   ③ 마지막 메시지 뒤 발화 → 꼬리 드레인이 예약 스냅샷을 흘리지 않는가(같은 지점의 형제 경로).

import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  OO_OUTPUT_CAPTURED_UPDATE,
  OO_SCHEDULES_UPDATE,
  type OoAcpSessionUpdate
} from '../common/acp-extensions'
import { ACP_ORIGIN_META } from '../common/acp-port'

const NATIVE_MESSAGE_META = 'com.orcinus-orca/nativeMessageId'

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
import { connectAcp } from '../common/acp-connection.testfixture'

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

/** 한 턴을 끝까지 돌려 ACP 갱신·확장 알림을 순서대로 모은다. */
async function run(script: Step[], request = req()): Promise<OoAcpSessionUpdate[]> {
  h.state.script = script
  h.state.options = null
  const updates: OoAcpSessionUpdate[] = []
  const live = connectAcp(
    await sendPrepared(new ClaudeAdapter(), {
      ...request
    }),
    {
      update: ({ update }) => {
        if (update.sessionUpdate !== 'config_option_update') updates.push(update)
      },
      extension: ({ update }) => {
        updates.push(update)
      }
    }
  )
  await live.run()
  return updates
}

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

const originInputs = (
  updates: OoAcpSessionUpdate[]
): Extract<OoAcpSessionUpdate, { sessionUpdate: 'user_message' }>[] =>
  updates.filter(
    (update): update is Extract<OoAcpSessionUpdate, { sessionUpdate: 'user_message' }> =>
      update.sessionUpdate === 'user_message' &&
      Boolean(update._meta && ACP_ORIGIN_META in update._meta)
  )

const isErrorState = (update: OoAcpSessionUpdate): boolean =>
  update.sessionUpdate === 'state_update' &&
  update.state === 'idle' &&
  update.stopReason === 'error'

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
    const outputIndex = updates.findIndex(
      (event) => event.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE
    )
    expect(outputIndex).toBeGreaterThan(
      updates.findIndex((event) => event.sessionUpdate === 'agent_message')
    )
    expect(outputIndex).toBeLessThan(
      updates.findIndex((event) => event.sessionUpdate === 'usage_update')
    )
    expect(updates[outputIndex]).toEqual({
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
    expect(updates.filter((event) => event.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)).toEqual([
      {
        sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE,
        artifact: file,
        toolCallId: 'write-original'
      }
    ])
  })
  it('does not assign a Stop capture without a result boundary to another response', async () => {
    const updates = await run([INIT, ASSISTANT, outputStop], request())
    expect(updates.filter((event) => event.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)).toEqual([])
  })
  it('does not attach a late Stop after a result to the next persistent response', async () => {
    const current = request()
    const updates = await run([INIT, ASSISTANT, RESULT, outputStop, ASSISTANT, RESULT], current)
    expect(current.extensions?.outputFiles?.capture).toHaveBeenCalledOnce()
    expect(updates.filter((event) => event.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)).toEqual([])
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
    expect(updates.filter((event) => event.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)).toEqual([])
  })
  it('retains a Stop that races consumption of the initial assistant message', async () => {
    const updates = await run([INIT, outputStop, ASSISTANT, RESULT], request())
    expect(
      updates.filter((event) => event.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)
    ).toHaveLength(1)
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
    expect(updates.filter((event) => event.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)).toEqual([])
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

  it('스트림 도중 `Stop` 이 나면 `result` 에서 `usage_update` 와 `state_update(idle)` 로 닫힌다 (D-070)', async () => {
    const updates = await run([INIT, ASSISTANT, fireStop(), RESULT])
    const messageIndex = updates.findIndex((event) => event.sessionUpdate === 'agent_message')
    const usageIndex = updates.findIndex((event) => event.sessionUpdate === 'usage_update')
    const idleIndex = updates.findIndex(
      (event) => event.sessionUpdate === 'state_update' && event.state === 'idle'
    )

    expect(messageIndex).toBeGreaterThan(-1)
    expect(usageIndex).toBeGreaterThan(messageIndex)
    expect(idleIndex).toBeGreaterThan(usageIndex)
    expect(updates[idleIndex]).toMatchObject({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'end_turn'
    })
  })

  it('마지막 메시지 뒤에 발화해도 오류 없이 끝난다', async () => {
    const updates = await run([INIT, RESULT, fireStop()])

    expect(updates.some(isErrorState)).toBe(false)
    expect(
      updates.some((event) => event.sessionUpdate === 'state_update' && event.state === 'idle')
    ).toBe(true)
  })

  it('한 턴에 두 번 발화해도 오류 없이 `idle` 로 닫힌다', async () => {
    const updates = await run([INIT, fireStop(), fireStop(), RESULT])

    expect(updates.some(isErrorState)).toBe(false)
    expect(
      updates.filter((event) => event.sessionUpdate === 'state_update' && event.state === 'idle')
    ).toMatchObject([{ sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }])
  })

  it('Stop 예약 스냅샷을 종료의 usage_update 보다 먼저 전달한다', async () => {
    const schedules = [
      { id: 'cron1', schedule: '*/5 * * * *', recurring: true, prompt: '빌드 확인' }
    ]
    const updates = await run([INIT, ASSISTANT, fireStop({ session_crons: schedules }), RESULT])
    const scheduleIndex = updates.findIndex((event) => event.sessionUpdate === OO_SCHEDULES_UPDATE)
    const usageIndex = updates.findIndex((event) => event.sessionUpdate === 'usage_update')
    const idleIndex = updates.findIndex(
      (event) => event.sessionUpdate === 'state_update' && event.state === 'idle'
    )

    expect(scheduleIndex).toBeGreaterThan(-1)
    expect(updates[scheduleIndex]).toEqual({
      sessionUpdate: OO_SCHEDULES_UPDATE,
      schedules,
      pendingWakeup: false
    })
    expect(scheduleIndex).toBeLessThan(usageIndex)
    expect(usageIndex).toBeLessThan(idleIndex)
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
    expect(updates.filter((event) => event.sessionUpdate === OO_SCHEDULES_UPDATE)).toEqual([
      { sessionUpdate: OO_SCHEDULES_UPDATE, schedules: [], pendingWakeup: false }
    ])
  })

  it('마지막 SDK 메시지 이후의 Stop도 예약 스냅샷을 드레인한다', async () => {
    const schedules = [
      { id: 'loop1', schedule: '15 8 * * *', recurring: false, prompt: '/loop 확인' }
    ]
    const updates = await run([INIT, RESULT, fireStop({ session_crons: schedules })])
    expect(updates.at(-1)).toEqual({
      sessionUpdate: OO_SCHEDULES_UPDATE,
      schedules,
      pendingWakeup: false
    })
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
      const snapshots = updates.filter((event) => event.sessionUpdate === OO_SCHEDULES_UPDATE)
      expect(snapshots[0]).toEqual({
        sessionUpdate: OO_SCHEDULES_UPDATE,
        schedules: [],
        pendingWakeup: true
      })
      expect(snapshots).toEqual([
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
      const snapshots = updates.filter((event) => event.sessionUpdate === OO_SCHEDULES_UPDATE)
      expect(snapshots).toHaveLength(2)
      expect(snapshots.at(-1)).toEqual({
        sessionUpdate: OO_SCHEDULES_UPDATE,
        schedules: [],
        pendingWakeup: false
      })
      if (terminal) {
        const lastScheduleIndex = updates.lastIndexOf(snapshots.at(-1)!)
        const usageIndex = updates.findIndex((event) => event.sessionUpdate === 'usage_update')
        expect(lastScheduleIndex).toBeLessThan(usageIndex)
      }
    }
  )

  it('Stop 스냅샷이 큐에 있는 채로 스트림이 실패해도 늦은 영수증 뒤에 정본을 적용한다', async () => {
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
    const snapshots = updates.filter((event) => event.sessionUpdate === OO_SCHEDULES_UPDATE)
    expect(snapshots).toHaveLength(2)
    expect(snapshots[0]).toEqual({
      sessionUpdate: OO_SCHEDULES_UPDATE,
      schedules: [],
      pendingWakeup: true
    })
    expect(snapshots.at(-1)).toEqual({
      sessionUpdate: OO_SCHEDULES_UPDATE,
      schedules: [],
      pendingWakeup: false
    })
    expect(updates.some(isErrorState)).toBe(true)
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
    const received = originInputs(updates)
    expect(received).toHaveLength(1)
    expect(received[0]).toMatchObject({
      sessionUpdate: 'user_message',
      content: [{ type: 'text', text: '정기 확인' }],
      _meta: { [ACP_ORIGIN_META]: { kind: 'automatic' } }
    })
    const receivedIndex = updates.indexOf(received[0])
    expect(updates[receivedIndex + 1]?.sessionUpdate).toBe('agent_message')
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
    expect(originInputs(updates)).toEqual([
      {
        sessionUpdate: 'user_message',
        messageId: 'channel-1',
        content: [{ type: 'text', text: 'CI failed' }],
        _meta: {
          [ACP_ORIGIN_META]: { kind: 'channel', label: 'CI', format: 'plain' },
          [NATIVE_MESSAGE_META]: 'channel-1'
        }
      }
    ])
  })

  it('initial/prelude/후속 실제 송신을 hook 자동수신에서 제외한다', async () => {
    const updates: OoAcpSessionUpdate[] = []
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
    const live = connectAcp(
      await sendPrepared(new ClaudeAdapter(), {
        ...req(),
        preludes: [{ ids: ['p'], text: 'prelude', uuid: 'p', createdAt: 1 }]
      }),
      {
        update: ({ update }) => {
          if (update.sessionUpdate !== 'config_option_update') updates.push(update)
        },
        extension: ({ update }) => {
          updates.push(update)
        }
      }
    )
    await live.run()
    expect(updates.filter(isErrorState)).toEqual([])
    // 같은 문자열이 다음에 외부에서 재발화한 한 건만 남는다.
    expect(originInputs(updates)).toMatchObject([
      {
        sessionUpdate: 'user_message',
        content: [{ type: 'text', text: 'follow-up' }],
        _meta: { [ACP_ORIGIN_META]: { kind: 'automatic' } }
      }
    ])
  })

  it('첫 모델 출력 전 provider 오류도 이미 수신한 자동 입력을 잃지 않는다', async () => {
    const updates = await run([
      INIT,
      firePrompt('외부 확인'),
      async () => {
        throw new Error('provider failed')
      }
    ])
    const receivedIndex = updates.findIndex(
      (event) =>
        event.sessionUpdate === 'user_message' &&
        Boolean(event._meta && ACP_ORIGIN_META in event._meta)
    )
    const errorIndex = updates.findIndex(isErrorState)
    expect(receivedIndex).toBeGreaterThan(-1)
    expect(errorIndex).toBeGreaterThan(receivedIndex)
  })

  it('records a provider reminder once before its response without adding another SDK prompt', async () => {
    const text = '<system-reminder>Review the completed task.</system-reminder>'
    const updates: OoAcpSessionUpdate[] = []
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
    const live = connectAcp(
      await sendPrepared(new ClaudeAdapter(), {
        ...req()
      }),
      {
        update: ({ update }) => {
          if (update.sessionUpdate !== 'config_option_update') updates.push(update)
        },
        extension: ({ update }) => {
          updates.push(update)
        }
      }
    )
    const input = h.queryMock.mock.calls[0][0].prompt![Symbol.asyncIterator]()
    expect(await input.next()).toMatchObject({
      done: false,
      value: { type: 'user', message: { content: 'hello' } }
    })
    try {
      await live.run()
    } finally {
      live.close()
    }
    expect(originInputs(updates)).toEqual([
      {
        sessionUpdate: 'user_message',
        messageId: 'reminder-1',
        content: [{ type: 'text', text }],
        _meta: {
          [ACP_ORIGIN_META]: { kind: 'automatic', format: 'system-reminder' },
          [NATIVE_MESSAGE_META]: 'reminder-1'
        }
      }
    ])
    const receivedIndex = updates.findIndex(
      (event) =>
        event.sessionUpdate === 'user_message' &&
        Boolean(event._meta && ACP_ORIGIN_META in event._meta)
    )
    const nextNonProvider = updates
      .slice(receivedIndex + 1)
      .find((event) => event.sessionUpdate !== '_com.orcinus-orca/provider_message')
    expect(nextNonProvider?.sessionUpdate).toBe('agent_message')
    expect(await input.next()).toEqual({ done: true, value: undefined })
    expect(h.queryMock).toHaveBeenCalledTimes(1)
  })
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()

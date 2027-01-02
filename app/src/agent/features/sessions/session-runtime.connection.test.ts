// 0366 ST-01 ~ ST-04 · SD-01 ~ SD-04 — 처리기는 채널마다 SDK 연결 하나로 보내고 받는다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 흉내 채널은 SDK `agent()` 앱이다(공용 시험 도구). 처리기의 내부 모듈은 보지 않는다 — 채널이 받은 요청, 처리기가 낸 턴 이벤트,
// 위임 호출만 본다. 앞 보호 시험이 덮는 규칙(구간 · 설정 · 삽입 · 거부의 다음 길)은 다시 재지 않는다.
// - 연결: 채널을 띄울 때마다 하나다. `initialize` 는 form 을 알리고, 요청은 그 채널의 세션을 부른다. 채널이 낸 차례가 처리기가
//   받는 차례다 — 사용자 응답 요청도 앞에 낸 갱신 다음이다. 받는 쪽이 던져도 채널은 이어지고, 본문이 콘솔로 새지 않는다.
// - 내리기: 채널이 닫으며 낸 갱신 · 사실과 채널 종료 알림이 다음 채널보다 먼저이고, 그 채널을 쓰던 턴의 위임이 받는다. 버린
//   응답은 늦게 닿아도 다음 턴에 싣지 않는다. `retired()` 는 그것까지 받은 뒤에 풀린다.
// - 중단: 하네스가 멈추기를 기다리지 않는다. 채널이 중단을 받을 때까지 낸 것은 그 턴에 닿고, 남은 입력은 늦게 알린다. 먼저 끝난
//   턴 뒤에 시작한 턴은 건드리지 않는다. 채널이 없을 때 건 중단은 다음 입력을 막지 않는다.
// - 실패: 턴의 실패는 하나다. 관찰자가 실패한 채널은 그 실패로 끝나고, 그 뒤에 낸 것은 버린다.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  AcpPromptRequest,
  AcpPromptResponse,
  AcpRequestPermissionRequest,
  AcpSessionUpdate
} from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { fakeAcpAgent, type FakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import { acpPromptUnsentError } from '../../adapters/common/acp-port'
import type { InterruptReceipt, SteerFlushBatch, TurnRequest } from '../../adapters/common/turn'
import { SessionRuntime } from './session-runtime'

vi.mock('../../../node/infra/error-report', () => ({ reportError: vi.fn() }))
afterEach(() => vi.restoreAllMocks())

interface RuntimeEvent {
  type: string
  acp?: AcpSessionUpdate
  oo?: { error?: ClassifiedError }
}
interface Channel {
  index: number
  fake: FakeAcpAgent
  emit(...updates: object[]): void
  /** 하네스가 스스로 끝난다 — `unbound` 는 어느 세션에도 묶이지 못한 실패다. */
  finish(unbound?: ClassifiedError[]): void
  fail(reason: Error): void
}

const failure = (message: string): ClassifiedError => makeClassifiedError('stream_error', message)
const running: AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'running' }
const idle = (stopReason: 'end_turn' | 'cancelled' = 'end_turn'): AcpSessionUpdate => ({
  sessionUpdate: 'state_update',
  state: 'idle',
  stopReason
})
const failedEnd = (message: string): AcpSessionUpdate => ({
  sessionUpdate: 'state_update',
  state: 'idle',
  stopReason: 'error',
  error: { code: -32603, message },
  _meta: { 'com.orcinus-orca/error': failure(message) }
})
const text = (value: string): AcpSessionUpdate => ({
  sessionUpdate: 'agent_message',
  messageId: `m-${value}`,
  content: [{ type: 'text', text: value }]
})
/** 채널이 닫히며 끝난 백그라운드 셸. */
const shellEnded: AcpSessionUpdate = { sessionUpdate: 'terminal_update', terminalId: 'bg-1' }
const fact = (sequence: number): object => ({
  sessionUpdate: '_com.orcinus-orca/background_fact',
  fact: {
    type: 'background.snapshot',
    sessionId: 's1',
    source: {
      generation: 'g',
      sequence,
      receivedAt: sequence,
      replay: false,
      uuid: `fact-${sequence}`
    },
    tasks: []
  }
})
const schedules = {
  sessionUpdate: '_com.orcinus-orca/schedules',
  schedules: [{ id: 'cron-1', schedule: '0 9 * * *', recurring: true, prompt: '비밀 예약' }]
}
const permission: AcpRequestPermissionRequest = {
  sessionId: 's1',
  title: 'Write',
  options: [
    { optionId: 'allow_once', name: '허용', kind: 'allow_once' },
    { optionId: 'reject_once', name: '거부', kind: 'reject_once' }
  ],
  subject: {
    type: 'tool_call',
    toolCall: { toolCallId: 'tool-1', name: 'Write', rawInput: { file_path: 'a.ts' } }
  }
}
const never = (): Promise<never> => new Promise(() => undefined)
const batch = (uuid: string): SteerFlushBatch => ({
  uuid,
  ids: [uuid],
  text: uuid,
  createdAt: 1
})

function label({ type, acp, oo }: RuntimeEvent): string {
  if (acp?.sessionUpdate === 'agent_message')
    return acp.content?.[0]?.type === 'text' ? acp.content[0].text : 'agent_message'
  if (acp?.sessionUpdate === 'state_update')
    return acp.state === 'idle' ? `idle(${acp.stopReason ?? '-'})` : acp.state
  return acp?.sessionUpdate ?? (oo?.error ? `실패 ${oo.error.message}` : type)
}

interface Behaviour {
  prompt?(request: AcpPromptRequest, channel: Channel): Promise<AcpPromptResponse>
  cancel?(channel: Channel): Promise<InterruptReceipt | undefined>
  /** `session/close` 를 받은 순간 — 채널이 닫으며 내는 것. */
  closing?(channel: Channel): void
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness(behaviour: Behaviour = {}) {
  const log: string[] = []
  /** 채널이 받은 요청의 세션. */
  const sessions: string[] = []
  const channels: Channel[] = []
  const open = (): ReturnType<RuntimeSessionAdapter['sendMessage']> => {
    const index = channels.length + 1
    log.push(`열기 ${index}`)
    const run = Promise.withResolvers<{ unbound: readonly ClassifiedError[] }>()
    const fake = fakeAcpAgent({
      prompt: (request) => {
        log.push(`입력 ${index} ${request.idempotencyKey}`)
        sessions.push(`입력 ${request.sessionId}`)
        return behaviour.prompt?.(request, channel) ?? never()
      },
      cancel: async ({ sessionId }) => {
        sessions.push(`중단 ${sessionId}`)
        return behaviour.cancel?.(channel)
      },
      close: ({ sessionId }) => {
        log.push(`session/close ${index}`)
        sessions.push(`닫기 ${sessionId}`)
        behaviour.closing?.(channel)
      }
    })
    const channel: Channel = {
      index,
      fake,
      emit: (...updates) => {
        for (const update of updates)
          fake.client.update({ sessionId: 's1', update: update as AcpSessionUpdate })
      },
      finish: (unbound = []) => run.resolve({ unbound }),
      fail: run.reject
    }
    channels.push(channel)
    return {
      agent: fake.agent,
      run: () => run.promise,
      close: () => {
        log.push(`하네스 닫기 ${index}`)
        run.resolve({ unbound: [] })
      },
      setPermissionMode: async () => {},
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false
    }
  }
  const runtime = new SessionRuntime({
    id: 'claude',
    acpPrompt: true,
    complete: async () => '',
    sendMessage: open,
    classifyError: (error) => failure(String(error))
  })
  /** 턴 하나 — 이벤트를 받은 차례로 적고, 던진 오류는 마지막에 적는다. */
  const turn = async (patch: Partial<TurnRequest> = {}, seen: string[] = []): Promise<string[]> => {
    const request: TurnRequest = {
      sessionId: 's1',
      text: 'hi',
      cwd: '/w',
      extensions: { skills: [] },
      promptUuid: 'main',
      onProviderEvent: (value) => {
        const terminated = value.type === 'background.connection' && value.state === 'terminated'
        log.push(`${terminated ? '연결 종료' : '사실'} ${value.source.sequence}`)
      },
      onSessionSchedules: (_, items) => log.push(`예약 ${items.length}`),
      onChannelRetired: (token) => log.push(`채널 종료 ${token}`),
      ...patch
    }
    try {
      for await (const event of runtime.send(request)) seen.push(label(event as RuntimeEvent))
    } catch (error) {
      seen.push(`오류 ${(error as Error).message}`)
    }
    return seen
  }
  /** 턴을 시작하고, 채널이 그 입력에 바로 낸 것까지 처리기에 닿기를 기다린다. */
  const started = async (patch?: Partial<TurnRequest>): Promise<{ turn: Promise<string[]> }> => {
    const running = turn(patch)
    await vi.waitFor(() => expect(log).toContain(`입력 ${channels.length} main`))
    await channels.at(-1)!.fake.settled()
    return { turn: running }
  }
  return { runtime, log, sessions, channels, turn, started }
}

/** 입력마다 응답 하나 — 삽입은 알리지 않는다. */
const answering =
  (...updates: object[]): NonNullable<Behaviour['prompt']> =>
  (request, channel) => {
    if (request.idempotencyKey === 'main') channel.emit(running, ...updates, idle())
    return never()
  }

describe('0366 ST-01 채널의 연결', () => {
  it('채널마다 연결 하나다 — form 을 알리고, 입력은 보낸 차례로 닿으며, 내린 뒤의 턴만 새로 연결한다', async () => {
    const h = harness({ prompt: answering() })
    await h.turn({ preludes: [batch('앞 하나'), batch('앞 둘')] })
    await h.turn()
    h.runtime.teardownChannel()
    await h.turn()
    expect(h.log.filter((line) => /^(열기|입력)/.test(line))).toEqual([
      '열기 1',
      '입력 1 앞 하나',
      '입력 1 앞 둘',
      '입력 1 main',
      '입력 1 main',
      '열기 2',
      '입력 2 main'
    ])
    expect(h.channels.map(({ fake }) => fake.connections)).toEqual([1, 1])
    for (const { fake } of h.channels)
      expect(await fake.initialized).toMatchObject({
        protocolVersion: 2,
        capabilities: { elicitation: { form: {} } }
      })
    h.runtime.close()
  })

  it('입력 · 중단 · 닫기는 그 채널의 세션을 부른다', async () => {
    const h = harness({
      prompt: (_, channel) => {
        channel.emit(running)
        return never()
      }
    })
    const { turn } = await h.started()
    h.runtime.markAborted('user_cancelled')
    await turn
    h.runtime.close()
    await h.runtime.retired()
    expect(h.sessions).toEqual(['입력 s1', '중단 s1', '닫기 s1'])
  })

  it('채널이 낸 차례가 처리기가 받는 차례다 — 갱신 · 확장 알림 · 사용자 응답 요청', async () => {
    const seen: string[] = []
    const h = harness({
      prompt: (_, channel) => {
        channel.emit(running, text('가'), fact(1), text('나'))
        void channel.fake.client
          .requestPermission(permission)
          .then(() => channel.emit(text('라'), idle()))
        channel.emit(text('다'))
        return never()
      }
    })
    await h.turn(
      {
        onProviderEvent: () => seen.push('사실'),
        requestApproval: async (action) => {
          seen.push(`승인 ${action.kind === 'tool_approval' ? action.toolName : action.kind}`)
          return { behavior: 'allow' }
        }
      },
      seen
    )
    expect(seen).toEqual([
      'running',
      '가',
      '사실',
      '나',
      '승인 Write',
      '다',
      '라',
      'idle(end_turn)'
    ])
    h.runtime.close()
  })

  it('받는 쪽이 던져도 채널은 이어지고 뒤 갱신이 그 턴에 닿는다 — 본문은 콘솔로 새지 않는다', async () => {
    const consoled = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const h = harness({ prompt: answering(schedules, text('답')) })
    const turn = (): Promise<string[]> =>
      h.turn({
        onSessionSchedules: () => {
          throw new Error('저장 실패')
        }
      })
    expect(await turn()).toEqual(['running', '답', 'idle(end_turn)'])
    expect(await turn()).toEqual(['running', '답', 'idle(end_turn)'])
    expect(h.channels).toHaveLength(1)
    expect(consoled).not.toHaveBeenCalled()
    h.runtime.close()
  })
})

describe('0366 ST-02 채널 내리기', () => {
  it('내린 채널이 닫으며 낸 갱신 · 사실과 채널 종료 알림은 다음 채널을 띄우기 전에, 그 채널을 쓰던 턴에 온다', async () => {
    const h = harness({
      prompt: answering(fact(1)),
      closing: (channel) => {
        if (channel.index === 1) channel.emit(shellEnded, fact(2), idle('cancelled'))
      }
    })
    await h.turn()
    h.log.length = 0
    h.runtime.teardownChannel()
    const next: string[] = []
    // 내린 채널의 끝은 다음 턴이 앞에 싣는다.
    expect(
      await h.turn({
        onProviderEvent: ({ source }) => next.push(`사실 ${source.sequence}`),
        onChannelRetired: (token) => next.push(`채널 종료 ${token}`)
      })
    ).toEqual(['terminal_update', 'idle(cancelled)', 'running', 'idle(end_turn)'])
    expect(h.log).toEqual([
      '하네스 닫기 1',
      'session/close 1',
      '사실 2',
      '연결 종료 3',
      '채널 종료 1',
      '열기 2',
      '입력 2 main'
    ])
    expect(next).toEqual(['사실 1'])
    h.runtime.close()
  })

  it('멈추는 중인 채널은 다음 입력이 내린다 — 남은 답은 버리고, 늦은 끝이 새 턴의 상태를 바꾸지 않는다', async () => {
    const states: string[] = []
    const h = harness({
      prompt: (_, channel) => {
        if (channel.index === 1) channel.emit(running, text('부분'))
        else {
          states.push(h.runtime.state)
          channel.emit(running, idle())
        }
        return never()
      },
      closing: (channel) => {
        if (channel.index === 1) channel.emit(text('버린 꼬리'), idle('cancelled'))
      }
    })
    const { turn } = await h.started()
    h.runtime.markAborted('user_cancelled')
    expect(await turn).toEqual(['running', '부분'])
    expect(await h.turn()).toEqual(['idle(cancelled)', 'running', 'idle(end_turn)'])
    expect(states).toEqual(['busy'])
    h.runtime.close()
  })

  it('스스로 끝난 채널이 낸 자동 응답은 늦게 닿아도 다음 입력의 턴에 싣지 않는다 — 끝만 남는다', async () => {
    const h = harness({ prompt: answering() })
    await h.turn()
    const [channel] = h.channels
    channel.emit(running, text('자동 하나'))
    await channel.fake.settled()
    channel.emit(text('자동 둘'), idle('cancelled'))
    channel.finish()
    await Promise.resolve()
    // 처리기는 이미 채널을 내리는 중이고, 뒤의 둘은 아직 닿지 않았다.
    expect(h.log).toContain('하네스 닫기 1')
    expect(await h.turn()).toEqual(['idle(cancelled)', 'running', 'idle(end_turn)'])
    h.runtime.close()
  })

  it('retired() 는 채널이 닫으며 낸 사실과 종료 알림까지 받은 뒤에 풀리고, 채널이 없으면 바로 풀린다', async () => {
    const h = harness({
      prompt: answering(fact(1), schedules),
      closing: (channel) => channel.emit(fact(2))
    })
    await h.runtime.retired()
    await h.turn()
    h.log.length = 0
    h.runtime.close()
    // 하네스는 바로 닫는다 — 나머지는 채널이 닫기에 답한 뒤다.
    expect(h.log).toEqual(['하네스 닫기 1'])
    await h.runtime.retired()
    expect(h.log).toEqual([
      '하네스 닫기 1',
      'session/close 1',
      '사실 2',
      '연결 종료 3',
      '예약 0',
      '채널 종료 1'
    ])
  })
})

describe('0366 ST-03 턴 중단', () => {
  it.each([
    [
      '남은 입력을 안다',
      (settle: PromiseWithResolvers<InterruptReceipt | undefined>) =>
        settle.resolve({ stillQueued: ['u-9'] }),
      [{ stillQueued: ['u-9'] }]
    ],
    [
      '남은 입력을 모른다',
      (settle: PromiseWithResolvers<InterruptReceipt | undefined>) => settle.resolve(undefined),
      [undefined]
    ],
    [
      '멈추지 못했다',
      (settle: PromiseWithResolvers<InterruptReceipt | undefined>) =>
        settle.reject(new Error('interrupt failed')),
      []
    ]
  ])(
    '하네스가 멈추기를 기다리지 않고, 그때까지 낸 것을 받은 뒤 턴을 끝낸다 — %s',
    async (_, settle, receipts) => {
      const interrupted = Promise.withResolvers<InterruptReceipt | undefined>()
      const received: (InterruptReceipt | undefined)[] = []
      const h = harness({
        prompt: (_request, channel) => {
          channel.emit(running, text('부분'))
          return never()
        },
        cancel: (channel) => {
          channel.emit(text('꼬리'))
          return interrupted.promise
        }
      })
      const { turn } = await h.started({
        captureInterruptReceipt: () => (value) => received.push(value)
      })
      h.runtime.markAborted('user_cancelled')
      expect(await turn).toEqual(['running', '부분', '꼬리'])
      // 채널은 살아 있고, 멈추는 중인 응답이 끝날 때까지 응답 중이다.
      expect([h.runtime.channelAlive, h.runtime.channelBusy, received]).toEqual([true, true, []])
      settle(interrupted)
      await h.channels[0].fake.settled()
      h.channels[0].emit(idle('cancelled'))
      await h.channels[0].fake.settled()
      expect(received).toEqual(receipts)
      expect(h.runtime.channelBusy).toBe(false)
      expect(h.log).not.toContain('하네스 닫기 1')
      h.runtime.close()
    }
  )
})

describe('0366 ST-03 다른 턴에 걸리지 않는 중단', () => {
  it('중단한 턴이 먼저 끝나 바로 시작한 다음 턴은 그대로다', async () => {
    const h = harness({
      prompt: (_, channel) => {
        if (h.log.filter((line) => line === '입력 1 main').length === 1) channel.emit(running)
        else channel.emit(running, text('답'), idle())
        return never()
      },
      cancel: async (channel) => {
        channel.emit(idle('cancelled'))
        return undefined
      }
    })
    const { turn } = await h.started()
    h.runtime.markAborted('user_cancelled')
    expect(await turn).toEqual(['running', 'idle(cancelled)'])
    expect(await h.turn()).toEqual(['running', '답', 'idle(end_turn)'])
    expect(h.channels).toHaveLength(1)
    h.runtime.close()
  })

  it('띄우기 전 · 내려가는 중에 건 중단은 다음 입력을 막지 않는다', async () => {
    const h = harness({ prompt: answering() })
    h.runtime.markAborted('user_cancelled')
    expect(await h.turn()).toEqual(['running', 'idle(end_turn)'])
    h.runtime.teardownChannel()
    h.runtime.markAborted('user_cancelled')
    expect(await h.turn()).toEqual(['running', 'idle(end_turn)'])
    expect(h.channels).toHaveLength(2)
    h.runtime.close()
  })
})

describe('0366 ST-04 턴의 실패', () => {
  const unsent = acpPromptUnsentError('failed', -32603, '넘기지 못함')
  it.each<[string, (channel: Channel) => void, string[], number]>([
    [
      '세션에 묶이지 못한 실패가 먼저면 그것이다',
      (channel) => channel.finish([failure('세션 없음')]),
      ['실패 세션 없음'],
      0
    ],
    [
      '실패를 실은 끝이 먼저면 그것이다',
      (channel) => channel.emit(running, failedEnd('모델 실패')),
      ['running', 'idle(error)'],
      0
    ],
    [
      '하네스의 실행 오류가 먼저면 그것이다',
      (channel) => channel.fail(new Error('하네스 종료')),
      ['오류 하네스 종료'],
      0
    ],
    [
      '채널이 취소로 닫히기만 했으면 넘기지 못한 이유다',
      (channel) => {
        channel.emit(idle('cancelled'))
        channel.finish()
      },
      ['idle(cancelled)', '오류 넘기지 못함'],
      1
    ],
    [
      '돌던 응답이 취소로 닫혔어도 넘기지 못한 이유다',
      (channel) => {
        channel.emit(running, idle('cancelled'))
        channel.finish()
      },
      ['running', 'idle(cancelled)', '오류 넘기지 못함'],
      1
    ]
  ])('턴의 실패는 하나다 — %s', async (_, end, expected, reopened) => {
    const reopen = vi.fn(() => true)
    const h = harness({
      prompt: async (_request, channel) => {
        end(channel)
        throw unsent
      }
    })
    expect(await h.turn({ reopenInitialSubmission: reopen })).toEqual(expected)
    await h.runtime.retired()
    expect(reopen).toHaveBeenCalledTimes(reopened)
    h.runtime.close()
  })

  it.each<[string, Behaviour]>([
    [
      '도는 중',
      {
        prompt: (_, channel) => {
          channel.emit(running, fact(1), fact(2), text('뒤'), idle())
          return never()
        }
      }
    ],
    [
      '스스로 끝나 내리는 중',
      {
        prompt: (_, channel) => {
          channel.emit(running)
          channel.finish()
          return never()
        },
        closing: (channel) => channel.emit(fact(1), fact(2), text('뒤'))
      }
    ]
  ])(
    '관찰자가 실패한 채널은 그 실패로 끝나고 그 뒤에 낸 것은 버린다 — %s',
    async (_, behaviour) => {
      const h = harness(behaviour)
      const observed: string[] = []
      const events = await h.turn({
        onProviderEvent: (value) => {
          observed.push(`${value.type} ${value.source.sequence}`)
          if (value.type === 'background.snapshot') throw new Error('비밀 원문')
        }
      })
      await h.runtime.retired()
      expect(events).toEqual(['running', '오류 Provider event observation failed'])
      // 채널 종료 사실은 마지막으로 받은 사실의 다음 차례다.
      expect(observed).toEqual(['background.snapshot 1', 'background.connection 2'])
      expect(h.runtime.channelAlive).toBe(false)
    }
  )
})

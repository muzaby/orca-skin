// 0364 ST-01 · SD-01 — 처리기는 채널의 ACP 갱신만으로 턴 프레임을 만든다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 흉내 채널은 `run()` 과 ACP client 만 갖는다 — 어댑터 출력 묶음이 없다. 0350 · 0351 · 0354 보호 시험이 덮는 규칙(응답 중
// 판단 · 구간의 끝 · 하위 세션 · 삽입 표지)은 여기서 다시 재지 않고, 새로 정한 규칙만 본다(plan §3-2).
// - 답이 아닌 갱신(상태 · 설정 · 백그라운드 표시)은 수신 턴을 만들지 않고, 다음 프레임의 답 앞에 받은 차례대로 온다.
//   정착할 것이 있는 작업 갱신은 수신 턴을 만든다.
// - 백그라운드 목록만 알리는 idle 은 열린 구간을 끝내지 않는다.
// - 실패가 둘이면 첫 실패가 그 턴을 끝내고, 남은 실패(끝 사유 없는 idle)는 수신 턴 하나가 가져간다.
// - 중단한 응답을 버리는 동안에도 하위 세션 · 작업의 갱신과 그 응답의 끝은 버리지 않는다.
// - 채널 실행이 끝나며 돌려준 묶이지 못한 실패는 세션 없는 실패 이벤트로 그 프레임을 끝낸다. 실행의 거부는 프레임의 예외다.
// - 채널을 내리며 나온 끝은 다음 프레임 앞에 실리고, 버린 응답의 본문과 실패는 실리지 않는다. 자동 답이 쌓인 채 보낸 입력도
//   같다 — 그 채널을 내리고 새 채널에서 돈다.
// - 이어 쓰지 않는 채널은 구간의 끝에서 닫힌다. 내린 채널의 실행이 늦게 끝나도 새 채널은 그대로다.
// - 예약 알림은 채널이 살아 있는 동안의 예약으로 읽고 턴에 내지 않는다.
// 0366(S-12): 갱신은 SDK 연결로 닿는다 — `emit`·`child` 는 낸 것이 처리기에 닿은 뒤에 풀리고, `settle` 은 열린 채널마다 배달을
// 기다린다. 내린 채널의 끝과 예약 비우기는 채널이 닫기에 답한 뒤에 난다.

import { describe, expect, it } from 'vitest'
import { fakeAcpAgent, type FakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import type { TurnRequest } from '../../adapters/common/turn'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>
interface RuntimeEvent {
  type: string
  sessionId: string
  acp?: AcpSessionUpdate
  oo?: Record<string, unknown>
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const error = (message: string): ClassifiedError => makeClassifiedError('stream_error', message)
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
  _meta: { 'com.orcinus-orca/error': error(message) }
})
/** 응답이 끝난 뒤 남은 실패 — 끝 사유가 없다. */
const failureLeft = (message: string): AcpSessionUpdate => ({
  sessionUpdate: 'state_update',
  state: 'idle',
  _meta: { 'com.orcinus-orca/error': error(message) }
})
/** 백그라운드 목록이 바뀌어 지금 상태를 다시 알린다. */
const background: AcpSessionUpdate = {
  sessionUpdate: 'state_update',
  state: 'idle',
  background: []
}
const terminal: AcpSessionUpdate = { sessionUpdate: 'terminal_update', terminalId: 'bg-1' }
const text = (value: string): AcpSessionUpdate => ({
  sessionUpdate: 'agent_message',
  messageId: 'm1',
  content: [{ type: 'text', text: value }]
})
const config: AcpSessionUpdate = { sessionUpdate: 'config_option_update', configOptions: [] }
const usage: AcpSessionUpdate = { sessionUpdate: 'usage_update', used: 1, size: 2 }
/** 중단한 뒤에야 하네스가 넣은 그 입력. */
const insertedLate: AcpSessionUpdate = { sessionUpdate: 'user_message', messageId: 'u-late' }
const task: AcpSessionUpdate = {
  sessionUpdate: 'subagent_update',
  sessionId: 'subagent:tool-1',
  _meta: { 'com.orcinus-orca/task': { phase: 'settled', status: 'completed', summary: '끝' } }
}
const mcpCall = (status: 'in_progress' | 'completed'): AcpSessionUpdate => ({
  sessionUpdate: 'tool_call_update',
  toolCallId: 'mcp-1',
  status,
  ...(status === 'in_progress' ? { name: 'mcp__files__read', rawInput: {} } : {})
})
const retractedMcpCall: AcpSessionUpdate = {
  sessionUpdate: 'tool_call_update',
  toolCallId: 'mcp-1',
  status: 'cancelled',
  _meta: { 'com.orcinus-orca/retracted': true }
}

const request = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hi',
  cwd: '/w',
  extensions: { skills: [] }
})

function label({ acp, oo, type, sessionId }: RuntimeEvent): string {
  const scope = sessionId.startsWith('subagent:') ? 'child:' : ''
  if (acp?.sessionUpdate === 'agent_message')
    return `${scope}${acp.content?.[0]?.type === 'text' ? acp.content[0].text : ''}`
  if (acp?.sessionUpdate === 'state_update')
    return `${scope}${acp.state}${acp.state === 'idle' ? `(${acp.stopReason ?? '-'})` : ''}`
  if (acp) return `${scope}${acp.sessionUpdate}`
  return oo ? `${type}{${Object.keys(oo).join()}}` : type
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness(
  options: {
    lastWords?: AcpSessionUpdate[]
    oneshot?: boolean
    lingers?: boolean
    /** 포트 prompt 로 입력을 받는 채널 — 삽입 응답은 오지 않는다. */
    prompts?: boolean
  } = {}
) {
  const channels: {
    client: FakeAcpAgent['client']
    settled: FakeAcpAgent['settled']
    closed: boolean
    finish(unbound?: ClassifiedError[]): void
    fail(reason: unknown): void
  }[] = []
  const adapter = {
    id: 'claude',
    ...(options.prompts ? { acpPrompt: true } : {}),
    complete: async () => '',
    sendMessage: () => {
      const { agent, client, settled } = fakeAcpAgent(
        options.prompts ? { prompt: () => new Promise(() => undefined) } : {}
      )
      let finish!: (unbound?: ClassifiedError[]) => void
      let fail!: (reason: unknown) => void
      const ran = new Promise<{ unbound: ClassifiedError[] }>((resolve, reject) => {
        finish = (unbound = []) => resolve({ unbound })
        fail = reject
      })
      const channel = { client, settled, closed: false, finish, fail }
      channels.push(channel)
      return {
        agent,
        run: () => ran,
        // 채널을 내리면 수명 기계가 마지막 갱신을 낸다.
        close: () => {
          if (channel.closed) return
          channel.closed = true
          for (const update of options.lastWords ?? []) client.update({ sessionId: 's1', update })
          if (!options.lingers) finish()
        },
        ...(options.oneshot ? {} : { pushTurn: async () => ({ kind: 'accepted' }) }),
        setPermissionMode: async () => {},
        setModel: async () => {},
        stopTask: async () => {},
        backgroundTask: async () => false
      } as unknown as Channel
    },
    classifyError: (reason: unknown) => error(String(reason))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, options.oneshot ? 'oneshot' : 'persistent')
  const emit = (...updates: AcpSessionUpdate[]): Promise<void> => {
    const { client, settled } = channels.at(-1)!
    for (const update of updates) client.update({ sessionId: 's1', update })
    return settled()
  }
  const child = (update: AcpSessionUpdate): Promise<void> => {
    const { client, settled } = channels.at(-1)!
    client.update({ sessionId: 'subagent:tool-1', update })
    return settled()
  }
  const settle = async (): Promise<void> => {
    for (let index = 0; index < 4; index += 1) {
      for (const { settled } of channels) await settled()
      await tick()
    }
  }
  return { runtime, channels, emit, child, settle }
}

function consume(iterable: AsyncIterable<unknown>): {
  labels(): string[]
  events: RuntimeEvent[]
  done(): boolean
  finished: Promise<unknown>
} {
  const events: RuntimeEvent[] = []
  let done = false
  const finished = (async () => {
    try {
      for await (const event of iterable) events.push(event as RuntimeEvent)
      return undefined
    } catch (reason) {
      return reason
    } finally {
      done = true
    }
  })()
  return { labels: () => events.map(label), events, done: () => done, finished }
}

/** 첫 턴을 열어 답 하나로 끝낸다. */
async function warm(h: ReturnType<typeof harness>): Promise<void> {
  const first = consume(h.runtime.send(request()))
  await h.settle()
  await h.emit(running, text('첫 답'), usage, idle())
  await first.finished
  expect(h.runtime.state).toBe('live')
}

describe('0364 ST-01 답이 아닌 갱신', () => {
  it('상태 · 설정 · 백그라운드 표시는 수신 턴을 만들지 않고 다음 프레임의 답 앞에 차례대로 온다', async () => {
    const h = harness()
    await warm(h)
    await h.emit(config, background, terminal)
    await h.settle()
    expect(h.runtime.hasUnframedBacklog).toBe(false)
    const next = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('둘째 답'), idle())
    await next.finished
    expect(next.labels()).toEqual([
      'config_option_update',
      'idle(-)',
      'terminal_update',
      'running',
      '둘째 답',
      'idle(end_turn)'
    ])
    h.runtime.close()
  })

  it('정착할 것이 있는 작업 갱신은 수신 턴을 만든다', async () => {
    const h = harness()
    await warm(h)
    await h.emit(task)
    expect(h.runtime.hasUnframedBacklog).toBe(true)
    const listening = consume(h.runtime.listen(request()))
    await h.settle()
    expect(listening.labels()).toEqual(['subagent_update'])
    expect(listening.done()).toBe(false)
    h.runtime.endListenFrame()
    await listening.finished
    h.runtime.close()
  })

  it('백그라운드 목록만 알리는 idle 은 열린 구간을 끝내지 않는다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(background)
    await h.settle()
    expect(turn.done()).toBe(false)
    await h.emit(running, text('답'), idle())
    await turn.finished
    expect(turn.labels()).toEqual(['idle(-)', 'running', '답', 'idle(end_turn)'])
    h.runtime.close()
  })

  it('답이 오면 앞서 기다리던 것까지 수신 턴 하나가 가져간다', async () => {
    const h = harness()
    await warm(h)
    await h.emit(config, running, text('자동 답'), idle(), config)
    expect(h.runtime.hasUnframedBacklog).toBe(true)
    const auto = consume(h.runtime.listen(request()))
    await auto.finished
    expect(auto.labels()).toEqual(['config_option_update', 'running', '자동 답', 'idle(end_turn)'])
    expect(h.runtime.hasUnframedBacklog).toBe(false)
    h.runtime.close()
  })
})

describe('0364 ST-01 실패', () => {
  it('실패가 둘이면 첫 실패가 그 턴을 끝내고, 남은 실패는 수신 턴 하나가 가져간다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('하다가'), failedEnd('첫 실패'), failureLeft('둘째 실패'))
    expect(await turn.finished).toBeUndefined()
    expect(turn.labels()).toEqual(['running', '하다가', 'idle(error)'])
    expect(h.runtime.hasUnframedBacklog).toBe(true)
    const late = consume(h.runtime.listen(request()))
    expect(await late.finished).toBeUndefined()
    expect(late.labels()).toEqual(['idle(-)'])
    expect(h.runtime.hasUnframedBacklog).toBe(false)
    h.runtime.close()
  })

  it('실행이 돌려준 묶이지 못한 실패는 세션 없는 실패 이벤트로 프레임을 끝내고 채널을 내린다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    h.channels[0]!.finish([error('spawn died')])
    expect(await turn.finished).toBeUndefined()
    expect(turn.events).toEqual([
      { type: 'session.state', sessionId: '', oo: { error: error('spawn died') } }
    ])
    expect(h.runtime.channelAlive).toBe(false)
    h.runtime.close()
  })

  it('쉬는 채널의 거부는 채널만 내린다 — 다음 턴은 새 채널에서 돈다', async () => {
    const h = harness()
    await warm(h)
    h.channels[0]!.fail(new Error('idle crash'))
    await h.settle()
    expect(h.runtime.channelAlive).toBe(false)
    const next = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('둘째 답'), idle())
    expect(await next.finished).toBeUndefined()
    expect(h.channels).toHaveLength(2)
    expect(next.labels()).toEqual(['running', '둘째 답', 'idle(end_turn)'])
    h.runtime.close()
  })

  it('실행의 거부는 프레임의 예외이고, 먼저 온 갱신은 배달한다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    void h.emit(running, text('하다가'))
    h.channels[0]!.fail(new Error('pump crashed'))
    expect(await turn.finished).toEqual(new Error('pump crashed'))
    expect(turn.labels()).toEqual(['running', '하다가'])
    expect(h.runtime.channelAlive).toBe(false)
    h.runtime.close()
  })
})

describe('0364 ST-01 버리는 응답', () => {
  it('중단한 응답의 본문은 버리고, 하위 세션 · 작업 갱신과 그 응답의 끝은 다음 프레임 앞에 온다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('하다가'))
    await h.runtime.interrupt()
    await turn.finished
    expect(turn.labels()).toEqual(['running', '하다가'])
    await h.emit(text('버릴 꼬리'), insertedLate)
    await h.child(text('하위 글'))
    await h.emit(task, usage, idle('cancelled'))
    expect(h.runtime.channelBusy).toBe(false)
    expect(h.runtime.state).toBe('live')
    expect(h.runtime.hasUnframedBacklog).toBe(true)
    const next = consume(h.runtime.listen(request()))
    await h.settle()
    await h.emit(running, text('자동 답'), idle())
    await next.finished
    expect(next.labels()).toEqual([
      'child:하위 글',
      'subagent_update',
      'idle(cancelled)',
      'running',
      '자동 답',
      'idle(end_turn)'
    ])
    h.runtime.close()
  })

  it('버리는 동안 열린 수신 프레임은 하위 세션 갱신을 바로 받고, 그 응답의 끝을 싣고 닫힌다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('하다가'))
    await h.runtime.interrupt()
    await turn.finished
    const listening = consume(h.runtime.listen(request()))
    await h.settle()
    await h.child(text('하위 글'))
    await h.emit(text('버릴 꼬리'))
    await h.settle()
    expect(listening.labels()).toEqual(['child:하위 글'])
    expect(listening.done()).toBe(false)
    await h.emit(idle('cancelled'))
    await listening.finished
    expect(listening.labels()).toEqual(['child:하위 글', 'idle(cancelled)'])
    h.runtime.close()
  })

  it('버리는 응답이 끝나기 전에 보낸 입력은 새 채널에서 돈다 — 내린 채널의 끝만 앞에 오고 본문과 실패는 오지 않는다', async () => {
    const h = harness({
      lastWords: [text('마지막 글'), idle('cancelled'), failureLeft('남은 실패')]
    })
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('하다가'))
    await h.runtime.interrupt()
    await turn.finished
    const next = consume(h.runtime.send(request()))
    await h.settle()
    expect(h.channels).toHaveLength(2)
    expect(h.channels[0]!.closed).toBe(true)
    expect(h.runtime.hasUnframedBacklog).toBe(false)
    await h.emit(running, text('둘째 답'), idle())
    await next.finished
    expect(next.labels()).toEqual(['idle(cancelled)', 'running', '둘째 답', 'idle(end_turn)'])
    h.runtime.close()
  })

  it('자동 답이 쌓인 채 보낸 입력은 새 채널에서 돌고, 버린 자동 답은 그 끝만 앞에 온다', async () => {
    const h = harness()
    await warm(h)
    await h.emit(running, text('자동 답'), failedEnd('자동 답의 실패'), failureLeft('남은 실패'))
    const next = consume(h.runtime.send(request()))
    await h.settle()
    expect(h.channels).toHaveLength(2)
    expect(h.channels[0]!.closed).toBe(true)
    await h.emit(running, text('둘째 답'), idle())
    await next.finished
    expect(next.labels()).toEqual(['idle(error)', 'running', '둘째 답', 'idle(end_turn)'])
    expect(h.runtime.hasUnframedBacklog).toBe(false)
    h.runtime.close()
  })

  it('턴 밖에서 응답을 기다리던 삽입은 채널을 내리면 사라진다', async () => {
    const h = harness({ prompts: true })
    await warm(h)
    await h.emit(insertedLate)
    expect(h.runtime.hasUnframedBacklog).toBe(true)
    h.runtime.teardownChannel()
    expect(h.runtime.hasUnframedBacklog).toBe(false)
    const next = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('둘째 답'), idle())
    await next.finished
    expect(next.labels()).toEqual(['running', '둘째 답', 'idle(end_turn)'])
    h.runtime.close()
  })
})

describe('0364 ST-01 채널', () => {
  it('이어 쓰지 않는 채널은 구간의 끝에서 닫히고 다음 턴은 새 채널이다', async () => {
    const h = harness({ oneshot: true })
    for (const answer of ['하나', '둘']) {
      const turn = consume(h.runtime.send(request()))
      await h.settle()
      await h.emit(running, text(answer), usage, idle())
      expect(await turn.finished).toBeUndefined()
      expect(turn.labels()).toEqual(['running', answer, 'usage_update', 'idle(end_turn)'])
      expect(h.channels.at(-1)!.closed).toBe(true)
    }
    expect(h.channels).toHaveLength(2)
    h.runtime.close()
  })

  it.each<[string, (channel: ReturnType<typeof harness>['channels'][number]) => void]>([
    ['끝나도', (channel) => channel.finish([error('늦은 실패')])],
    ['거부돼도', (channel) => channel.fail(new Error('late crash'))]
  ])('내린 채널이 늦게 말하고 그 실행이 %s 새 채널의 턴은 그대로다', async (_name, end) => {
    const h = harness({ lingers: true })
    await warm(h)
    h.runtime.teardownChannel()
    const next = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running)
    h.channels[0]!.client.update({ sessionId: 's1', update: text('늦은 글') })
    end(h.channels[0]!)
    await h.settle()
    expect(next.done()).toBe(false)
    expect(h.runtime.channelAlive).toBe(true)
    await h.emit(text('둘째 답'), idle())
    expect(await next.finished).toBeUndefined()
    expect(next.labels()).toEqual(['running', '둘째 답', 'idle(end_turn)'])
    h.runtime.close()
  })

  it('예약 알림은 채널의 예약으로 읽고 턴에 내지 않으며, 채널을 내리면 비운다', async () => {
    const seen: unknown[][] = []
    const h = harness()
    const turn = consume(
      h.runtime.send({ ...request(), onSessionSchedules: (...args) => void seen.push(args) })
    )
    await h.settle()
    const notice = async (pendingWakeup: boolean, ...ids: string[]): Promise<void> => {
      h.channels[0]!.client.extension({
        sessionId: 's1',
        update: {
          sessionUpdate: '_com.orcinus-orca/schedules',
          schedules: ids.map((id) => ({ id })),
          pendingWakeup
        }
      } as never)
      await h.channels[0]!.settled()
    }
    await h.emit(running)
    await notice(false, 'cron-1')
    expect(h.runtime.hasSchedules).toBe(true)
    await notice(false)
    expect(h.runtime.hasSchedules).toBe(false)
    await notice(true)
    expect(h.runtime.hasSchedules).toBe(true)
    await h.emit(idle())
    await turn.finished
    expect(turn.labels()).toEqual(['running', 'idle(end_turn)'])
    h.runtime.close()
    await h.settle()
    expect(seen).toEqual([
      ['s1', [{ id: 'cron-1' }], false],
      ['s1', [], false],
      ['s1', [], true],
      ['s1', []]
    ])
    expect(h.runtime.hasSchedules).toBe(false)
  })

  it('담은 출력은 다른 갱신과 받은 차례대로 온다 — 출판 id 와 원래 도구만 싣는다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, text('쓰는 중'))
    h.channels[0]!.client.extension({
      sessionId: 's1',
      update: {
        sessionUpdate: '_com.orcinus-orca/output_captured',
        toolCallId: 'write-1',
        artifact: { publicationId: 'pub-1', title: '보고서.md' }
      }
    } as never)
    await h.emit(usage, idle())
    await turn.finished
    expect(turn.labels()).toEqual([
      'running',
      '쓰는 중',
      'artifact.published{toolCallId,publicationId}',
      'usage_update',
      'idle(end_turn)'
    ])
    expect(turn.events[2]).toEqual({
      type: 'artifact.published',
      sessionId: 's1',
      oo: { toolCallId: 'write-1', publicationId: 'pub-1' }
    })
    h.runtime.close()
  })

  it('끝나거나 거둔 MCP 도구는 기다리지 않는다', async () => {
    const h = harness()
    const turn = consume(h.runtime.send(request()))
    await h.settle()
    await h.emit(running, mcpCall('in_progress'))
    expect(h.runtime.hasPendingMcpCalls).toBe(true)
    await h.emit(mcpCall('completed'))
    expect(h.runtime.hasPendingMcpCalls).toBe(false)
    await h.emit(mcpCall('in_progress'), retractedMcpCall)
    expect(h.runtime.hasPendingMcpCalls).toBe(false)
    await h.emit(idle())
    await turn.finished
    h.runtime.close()
  })
})

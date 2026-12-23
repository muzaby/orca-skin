// 0350 ST-01 · SD-01 — 세션 처리기의 응답 중 판단과 구간의 끝은 포트 상태다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 흉내 채널은 하네스가 한 일을 ACP 갱신으로만 낸다(0364 S-12 — 옛 이벤트 묶음을 갱신으로 바꿨다. 재는 규칙은 같다). 응답 중
// 판단(`channelBusy`·`responding`) · 프레임·프레임 밖 적체·취소 잔여의 끝 · 수신 대기 해제 밸브가 갱신 종류가 아니라 포트의
// `state_update` 를 따르는지 본다.
// 0366(S-12): 갱신은 SDK 연결로 닿는다 — `emit` 은 낸 것이 처리기에 닿은 뒤에 풀린다.

import { describe, expect, it } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import type { TurnRequest } from '../../adapters/common/turn'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>
type RuntimeEvent = { type: string; acp?: AcpSessionUpdate }

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const settle = async (): Promise<void> => {
  for (let index = 0; index < 4; index += 1) await tick()
}

const running: AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'running' }
const requiresAction: AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'requires_action' }
const idle: AcpSessionUpdate = {
  sessionUpdate: 'state_update',
  state: 'idle',
  stopReason: 'end_turn'
}
const failed: AcpSessionUpdate = {
  sessionUpdate: 'state_update',
  state: 'idle',
  _meta: { 'com.orcinus-orca/error': makeClassifiedError('stream_error', 'boom') }
}
const usage: AcpSessionUpdate = {
  sessionUpdate: 'usage_update',
  used: 1,
  size: 1,
  _meta: { 'com.orcinus-orca/usage': { inputTokens: 1, outputTokens: 1 } }
}
const delta = (text: string): AcpSessionUpdate => ({
  sessionUpdate: 'agent_message_chunk',
  messageId: 'm1',
  content: { type: 'text', text }
})
const completed = (text: string): AcpSessionUpdate => ({
  sessionUpdate: 'agent_message',
  messageId: 'm1',
  content: [{ type: 'text', text }]
})

const request = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hi',
  cwd: '/w',
  extensions: { skills: [] }
})

function label(event: RuntimeEvent): string {
  const update = event.acp
  if (update?.sessionUpdate === 'agent_message_chunk')
    return `delta:${update.content.type === 'text' ? update.content.text : ''}`
  if (update?.sessionUpdate === 'agent_message')
    return `completed:${update.content?.[0]?.type === 'text' ? update.content[0].text : ''}`
  if (update?.sessionUpdate === 'state_update') return update.state
  return update?.sessionUpdate ?? event.type
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function channel() {
  const { agent, client, settled } = fakeAcpAgent()
  let finish!: () => void
  const closed = new Promise<void>((resolve) => {
    finish = resolve
  })
  const live = {
    agent,
    run: async () => {
      await closed
      return { unbound: [] }
    },
    close: () => finish(),
    pushTurn: async () => ({ kind: 'accepted' }),
    setPermissionMode: async () => {},
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  } as unknown as Channel
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: () => live,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter)
  return {
    runtime,
    /** 갱신을 차례로 내고, 채널이 열려 처리기에 닿기를 기다린다. */
    emit: async (...updates: AcpSessionUpdate[]): Promise<void> => {
      for (const update of updates) client.update({ sessionId: 's1', update })
      await settled()
    },
    /** 하위 세션의 갱신 — 채널 세션의 상태를 바꾸지 않는다. */
    emitChild: async (update: AcpSessionUpdate): Promise<void> => {
      client.update({ sessionId: 'subagent:tool-1', update })
      await settled()
    }
  }
}

function consume(iterable: AsyncIterable<unknown>): {
  events: RuntimeEvent[]
  done: () => boolean
  finished: Promise<void>
} {
  const events: RuntimeEvent[] = []
  let done = false
  const finished = (async () => {
    for await (const event of iterable) events.push(event as RuntimeEvent)
    done = true
  })()
  return { events, done: () => done, finished }
}

// 채널을 띄우고 첫 구간(running → idle)을 끝낸다.
async function warm(c: ReturnType<typeof channel>): Promise<void> {
  const first = consume(c.runtime.send(request()))
  await c.emit(running, delta('warm'), usage, idle)
  await first.finished
}

describe('0350 ST-01 응답 중 판단은 포트 상태다', () => {
  it('하네스가 running 을 알리면 이벤트가 없어도 응답 중이고, idle 을 알리면 아니다', async () => {
    const c = channel()
    await warm(c)
    expect(c.runtime.channelBusy).toBe(false)
    await c.emit(running)
    await settle()
    expect(c.runtime.channelBusy).toBe(true)
    expect(c.runtime.responding).toBe(true)
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    await c.emit(requiresAction)
    await settle()
    expect(c.runtime.channelBusy).toBe(true)
    await c.emit(idle)
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.responding).toBe(false)
    c.runtime.close()
  })

  it('응답 프레임이 열려 있으면 포트가 idle 이어도 responding 이고, 내용 없는 idle 이 그 프레임을 닫는다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    await settle()
    expect(c.runtime.responding).toBe(true)
    expect(c.runtime.channelBusy).toBe(false)
    await c.emit(running, delta('a'), idle)
    await turn.finished
    expect(turn.events.map(label)).toEqual(['running', 'delta:a', 'idle'])
    expect(c.runtime.responding).toBe(false)
    c.runtime.close()
  })

  it('listen 프레임은 응답이 아니다 — 열려 있거나 적체의 끝난 구간을 배달하는 동안에도 responding 이 아니다', async () => {
    const c = channel()
    await warm(c)
    await c.emit(running, delta('auto'), completed('auto done'), idle)
    await settle()
    const backlog = consume(c.runtime.listen(request()))
    expect(c.runtime.responding).toBe(false)
    await backlog.finished
    const listening = consume(c.runtime.listen(request()))
    await settle()
    expect(c.runtime.responding).toBe(false)
    c.runtime.endListenFrame()
    await listening.finished
    c.runtime.close()
  })

  it('구간이 끝난 뒤 도착한 하위 세션의 갱신은 응답 중으로 만들지 않는다', async () => {
    const c = channel()
    await warm(c)
    await c.emitChild(completed('child'))
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.responding).toBe(false)
    c.runtime.close()
  })
})

describe('0350 ST-01 구간의 끝은 포트 idle 이다', () => {
  it('포트가 running 인 동안 온 사용량은 프레임을 닫지 않고, 포트 idle 에서 닫는다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    await c.emit(running, delta('a'), usage, delta('b'))
    await settle()
    expect(turn.done()).toBe(false)
    await c.emit(completed('done'), idle)
    await turn.finished
    expect(turn.events.map(label)).toEqual([
      'running',
      'delta:a',
      'usage_update',
      'delta:b',
      'completed:done',
      'idle'
    ])
    c.runtime.close()
  })

  it('포트가 running 을 알린 적 없이 온 실패(running 전 실패)는 그 실패를 싣는 idle 이 구간을 끝낸다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    await c.emit({ sessionUpdate: 'session_info_update' })
    await settle()
    expect(turn.done()).toBe(false)
    await c.emit(failed)
    await turn.finished
    expect(turn.events.map(label)).toEqual(['session_info_update', 'idle'])
    expect(c.runtime.channelBusy).toBe(false)
    c.runtime.close()
  })

  it('프레임 밖 적체는 포트 idle 에서 구간을 끊는다 — listen 은 한 구간씩 가져간다', async () => {
    const c = channel()
    await warm(c)
    await c.emit(running, delta('auto1'), completed('auto1 done'), idle)
    await c.emit(running, delta('auto2'))
    await settle()
    expect(c.runtime.hasUnframedBacklog).toBe(true)
    const first = consume(c.runtime.listen(request()))
    await settle()
    expect(first.done()).toBe(true)
    expect(first.events.map(label)).toEqual([
      'running',
      'delta:auto1',
      'completed:auto1 done',
      'idle'
    ])
    const second = consume(c.runtime.listen(request()))
    await settle()
    expect(second.done()).toBe(false)
    await c.emit(usage, idle)
    await second.finished
    expect(second.events.map(label)).toEqual(['running', 'delta:auto2', 'usage_update', 'idle'])
    c.runtime.close()
  })

  it('취소한 응답의 잔여는 포트 idle 까지 버리고, 그동안 응답 중이다 — 그 idle 은 다음 프레임이 앞에 싣는다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    await c.emit(running, delta('answer'))
    await settle()
    await c.runtime.interrupt()
    await turn.finished
    await c.emit(delta('tail'), usage)
    await settle()
    expect(c.runtime.channelBusy).toBe(true)
    await c.emit(completed('late'), idle)
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    const next = consume(c.runtime.listen(request()))
    await c.emit(running, delta('next'), idle)
    await next.finished
    expect(next.events.map(label)).toEqual(['idle', 'running', 'delta:next', 'idle'])
    c.runtime.close()
  })
})

describe('0350 ST-01 취소 잔여', () => {
  it('running 전에 interrupt 해도 잔여 버림이 끝날 때까지 응답 중이고, 밸브와 다시 온 interrupt 도 그 상태를 풀지 않는다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    await settle()
    await c.runtime.interrupt()
    await turn.finished
    expect(c.runtime.channelBusy).toBe(true)
    const listening = consume(c.runtime.listen(request()))
    await settle()
    c.runtime.endListenFrame()
    await settle()
    expect(listening.done()).toBe(false)
    await c.runtime.interrupt()
    await listening.finished
    expect(c.runtime.channelBusy).toBe(true)
    // 본문 없이 끝난 응답 — 어댑터는 빈 구간(running 다음 idle)으로 알린다.
    await c.emit(running, idle)
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    c.runtime.close()
  })

  it('자동 구간을 듣던 listen 을 interrupt 하면 그 구간의 잔여는 포트 idle 까지 버린다', async () => {
    const c = channel()
    await warm(c)
    const listening = consume(c.runtime.listen(request()))
    await c.emit(running, delta('auto'))
    await settle()
    await c.runtime.interrupt()
    await listening.finished
    expect(listening.events.map(label)).toEqual(['running', 'delta:auto'])
    await c.emit(delta('auto tail'), usage, idle)
    await settle()
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    const next = consume(c.runtime.listen(request()))
    await c.emit(running, delta('next'), idle)
    await next.finished
    expect(next.events.map(label)).toEqual(['idle', 'running', 'delta:next', 'idle'])
    c.runtime.close()
  })
})

describe('0350 ST-01 수신 대기 해제 밸브', () => {
  it('포트가 running 이면 listen 프레임을 닫지 않고, idle 이면 닫는다', async () => {
    const c = channel()
    await warm(c)
    const listening = consume(c.runtime.listen(request()))
    await c.emit(running)
    await settle()
    c.runtime.endListenFrame()
    await settle()
    expect(listening.done()).toBe(false)
    await c.emit(usage, idle)
    await listening.finished
    const idleListen = consume(c.runtime.listen(request()))
    await settle()
    c.runtime.endListenFrame()
    await idleListen.finished
    expect(idleListen.events).toEqual([])
    c.runtime.close()
  })
})

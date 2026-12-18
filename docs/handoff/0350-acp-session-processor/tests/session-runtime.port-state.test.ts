// 0350 ST-01 · SD-01 — 세션 처리기의 응답 중 판단과 구간의 끝은 포트 상태다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 흉내 채널은 어댑터(0347·0348)처럼 배치의 상태 신호를 그 배치를 내기 전에 client 로 보낸다. 응답 중
// 판단(`channelBusy`·`responding`) · 프레임·프레임 밖 적체·취소 잔여의 끝 · 수신 대기 해제 밸브가 이벤트
// 종류가 아니라 포트의 `state_update` 를 따르는지 본다.

import { describe, expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { TurnRequest } from '../../adapters/common/turn'
import type { AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type State = 'idle' | 'running' | 'requires_action'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const settle = async (): Promise<void> => {
  for (let index = 0; index < 4; index += 1) await tick()
}

const stateUpdate = (state: State): AcpUpdateSessionNotification => ({
  sessionId: 's1',
  update:
    state === 'idle'
      ? { sessionUpdate: 'state_update', state: 'idle' }
      : state === 'running'
        ? { sessionUpdate: 'state_update', state: 'running' }
        : { sessionUpdate: 'state_update', state: 'requires_action' }
})
const delta = (text: string): NormalizedEvent => ({
  type: 'message.delta',
  sessionId: 's1',
  delta: { text }
})
const completed = (text: string): NormalizedEvent => ({
  type: 'message.completed',
  sessionId: 's1',
  message: { text }
})
const telemetry = (): NormalizedEvent => ({ type: 'telemetry', sessionId: 's1' }) as NormalizedEvent

const request = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hi',
  cwd: '/w',
  extensions: { skills: [] }
})

function label(event: NormalizedEvent): string {
  if (event.type === 'message.delta') return `delta:${event.delta.text}`
  if (event.type === 'message.completed') return `completed:${event.message.text}`
  return event.type
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function channel() {
  const queue: { states: State[]; batch: ProviderMessageBatch }[] = []
  let wake: (() => void) | null = null
  let closed = false
  let sequence = 0
  let client: AcpClientPort | undefined
  const live: LiveTurn = {
    eventBatches: (async function* () {
      while (true) {
        while (queue.length > 0) {
          const item = queue.shift()!
          for (const state of item.states) client?.update(stateUpdate(state))
          yield item.batch
        }
        if (closed) return
        await new Promise<void>((resolve) => {
          if (closed || queue.length > 0) resolve()
          else wake = resolve
        })
      }
    })(),
    close: () => {
      closed = true
      wake?.()
      wake = null
    },
    pushTurn: async () => ({ kind: 'accepted' }),
    setPermissionMode: async () => {},
    interrupt: async () => undefined,
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req: TurnRequest) => {
      client = req.acpClient
      return live
    },
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter)
  return {
    runtime,
    /** 상태 신호를 먼저 보내고 이벤트 배치를 낸다 — 이벤트 없이 상태만 보낼 수도 있다. */
    emit: (states: State[], ...events: NormalizedEvent[]): void => {
      queue.push({ states, batch: { sequence: sequence++, events } })
      wake?.()
      wake = null
    }
  }
}

function consume(iterable: AsyncIterable<NormalizedEvent>): {
  events: NormalizedEvent[]
  done: () => boolean
  finished: Promise<void>
} {
  const events: NormalizedEvent[] = []
  let done = false
  const finished = (async () => {
    for await (const event of iterable) events.push(event)
    done = true
  })()
  return { events, done: () => done, finished }
}

// 채널을 띄우고 첫 구간(running → idle)을 끝낸다.
async function warm(c: ReturnType<typeof channel>): Promise<void> {
  const first = consume(c.runtime.send(request()))
  c.emit(['running'], delta('warm'))
  c.emit(['idle'], telemetry())
  await first.finished
}

describe('0350 ST-01 응답 중 판단은 포트 상태다', () => {
  it('하네스가 running 을 알리면 이벤트가 없어도 응답 중이고, idle 을 알리면 아니다', async () => {
    const c = channel()
    await warm(c)
    expect(c.runtime.channelBusy).toBe(false)
    c.emit(['running'])
    await settle()
    expect(c.runtime.channelBusy).toBe(true)
    expect(c.runtime.responding).toBe(true)
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    c.emit(['requires_action'])
    await settle()
    expect(c.runtime.channelBusy).toBe(true)
    c.emit(['idle'])
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.responding).toBe(false)
    c.runtime.close()
  })

  it('응답 프레임이 열려 있으면 포트가 idle 이어도 responding 이고, 이벤트 없는 idle 배치가 그 프레임을 닫는다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    await settle()
    expect(c.runtime.responding).toBe(true)
    expect(c.runtime.channelBusy).toBe(false)
    c.emit(['running'], delta('a'))
    c.emit(['idle'])
    await turn.finished
    expect(turn.events.map(label)).toEqual(['delta:a'])
    expect(c.runtime.responding).toBe(false)
    c.runtime.close()
  })

  it('listen 프레임은 응답이 아니다 — 열려 있거나 적체의 끝난 구간을 배달하는 동안에도 responding 이 아니다', async () => {
    const c = channel()
    await warm(c)
    c.emit(['running'], delta('auto'))
    c.emit(['idle'], completed('auto done'))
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

  it('구간이 끝난 뒤 도착한 비-전경 이벤트는 응답 중으로 만들지 않는다', async () => {
    const c = channel()
    await warm(c)
    c.emit([], { type: 'turn.ended', sessionId: 's1' })
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.responding).toBe(false)
    c.runtime.close()
  })
})

describe('0350 ST-01 구간의 끝은 포트 idle 이다', () => {
  it('포트가 running 인 동안 온 끝 이벤트는 프레임을 닫지 않고, 포트 idle 의 배치에서 닫는다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    c.emit(['running'], delta('a'))
    c.emit([], telemetry())
    c.emit([], delta('b'))
    await settle()
    expect(turn.done()).toBe(false)
    c.emit(['idle'], completed('done'))
    await turn.finished
    expect(turn.events.map(label)).toEqual(['delta:a', 'telemetry', 'delta:b', 'completed:done'])
    c.runtime.close()
  })

  it('포트가 running 을 알린 적 없이 온 끝 이벤트(running 전 실패)는 그 자체로 구간을 끝낸다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    c.emit([], {
      type: 'session.updated',
      sessionId: 's1',
      patch: {}
    } as NormalizedEvent)
    await settle()
    expect(turn.done()).toBe(false)
    c.emit([], {
      type: 'error',
      sessionId: 's1',
      error: makeClassifiedError('stream_error', 'boom')
    })
    await turn.finished
    expect(turn.events.map(label)).toEqual(['session.updated', 'error'])
    expect(c.runtime.channelBusy).toBe(false)
    c.runtime.close()
  })

  it('프레임 밖 적체는 포트 idle 의 배치에서 구간을 끊는다 — listen 은 한 구간씩 가져간다', async () => {
    const c = channel()
    await warm(c)
    c.emit(['running'], delta('auto1'))
    c.emit(['idle'], completed('auto1 done'))
    c.emit(['running'], delta('auto2'))
    await settle()
    expect(c.runtime.hasUnframedBacklog).toBe(true)
    const first = consume(c.runtime.listen(request()))
    await settle()
    expect(first.done()).toBe(true)
    expect(first.events.map(label)).toEqual(['delta:auto1', 'completed:auto1 done'])
    const second = consume(c.runtime.listen(request()))
    await settle()
    expect(second.done()).toBe(false)
    c.emit(['idle'], telemetry())
    await second.finished
    expect(second.events.map(label)).toEqual(['delta:auto2', 'telemetry'])
    c.runtime.close()
  })

  it('취소한 응답의 잔여는 포트 idle 까지 버리고, 그동안 응답 중이다', async () => {
    const c = channel()
    const turn = consume(c.runtime.send(request()))
    c.emit(['running'], delta('answer'))
    await settle()
    await c.runtime.interrupt()
    await turn.finished
    c.emit([], delta('tail'), telemetry())
    await settle()
    expect(c.runtime.channelBusy).toBe(true)
    c.emit(['idle'], completed('late'))
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    const next = consume(c.runtime.listen(request()))
    c.emit(['running'], delta('next'))
    c.emit(['idle'], telemetry())
    await next.finished
    expect(next.events.map(label)).toEqual(['delta:next', 'telemetry'])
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
    c.emit([], { type: 'turn.aborted', sessionId: 's1', reason: 'user_cancelled' })
    await settle()
    expect(c.runtime.channelBusy).toBe(false)
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    c.runtime.close()
  })

  it('자동 구간을 듣던 listen 을 interrupt 하면 그 구간의 잔여는 포트 idle 까지 버린다', async () => {
    const c = channel()
    await warm(c)
    const listening = consume(c.runtime.listen(request()))
    c.emit(['running'], delta('auto'))
    await settle()
    await c.runtime.interrupt()
    await listening.finished
    expect(listening.events.map(label)).toEqual(['delta:auto'])
    c.emit([], delta('auto tail'))
    c.emit(['idle'], telemetry())
    await settle()
    expect(c.runtime.hasUnframedBacklog).toBe(false)
    const next = consume(c.runtime.listen(request()))
    c.emit(['running'], delta('next'))
    c.emit(['idle'], telemetry())
    await next.finished
    expect(next.events.map(label)).toEqual(['delta:next', 'telemetry'])
    c.runtime.close()
  })
})

describe('0350 ST-01 수신 대기 해제 밸브', () => {
  it('포트가 running 이면 listen 프레임을 닫지 않고, idle 이면 닫는다', async () => {
    const c = channel()
    await warm(c)
    const listening = consume(c.runtime.listen(request()))
    c.emit(['running'])
    await settle()
    c.runtime.endListenFrame()
    await settle()
    expect(listening.done()).toBe(false)
    c.emit(['idle'], telemetry())
    await listening.finished
    const idleListen = consume(c.runtime.listen(request()))
    await settle()
    c.runtime.endListenFrame()
    await idleListen.finished
    expect(idleListen.events).toEqual([])
    c.runtime.close()
  })
})

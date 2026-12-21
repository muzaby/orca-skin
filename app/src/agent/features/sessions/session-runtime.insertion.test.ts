// 0354 표 C1 · MD-01 · VP-08 — 처리기의 삽입 표지·대조 단위 시험(ST-01 밖 분기).
//
// 동시 prompt 역순 삽입, 짝 없는 삽입 해제, 키 없는 prompt, 채널 회수 후 옛 응답 격리,
// draining 중 삽입 버림, 처리기 prompt 없을 때 삽입(프레임 안·밖), echo 버림 시 원본 기록 보존,
// prompt 거부 시 나간 수 감소를 잠근다.

import type { BackgroundFact, ProviderMessageRecord } from '../../../shared/background-task'
import {
  OO_BACKGROUND_FACT_UPDATE,
  OO_PROVIDER_MESSAGE_UPDATE
} from '../../adapters/common/acp-extensions'
import { describe, expect, it, vi } from 'vitest'
import type { AcpPromptRequest, AcpPromptResponse } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { TurnRequest } from '../../adapters/common/turn'
import type { AcpAgentPort, AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

type Channel = {
  index: number
  insert(messageId: string, session?: string): void
  respond(events: NormalizedEvent[], provider?: (BackgroundFact | ProviderMessageRecord)[]): void
  close(): void
}

type PromptHandler = (
  request: AcpPromptRequest,
  channel: Channel
) => Promise<AcpPromptResponse> | undefined

const answer = (label: string): NormalizedEvent[] => [
  { type: 'message.delta', sessionId: 's1', delta: { text: label } },
  { type: 'telemetry', sessionId: 's1' }
]

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function createFixture(handler: PromptHandler) {
  let channels = 0
  const opened: Channel[] = []
  const open = (req: TurnRequest): LiveTurn => {
    const index = ++channels
    const client = req.acpClient as AcpClientPort
    let wake: (() => void) | null = null
    let ended = false
    const queue: ProviderMessageBatch[] = []
    const channel: Channel = {
      index,
      insert: (messageId, session = 's1') =>
        client.update({
          sessionId: session,
          update: { sessionUpdate: 'user_message', messageId }
        }),
      respond: (events, provider) => {
        // 어댑터처럼 그 묶음보다 먼저 ACP 확장으로 낸다(0363).
        for (const value of provider ?? [])
          client.extension?.({
            sessionId: value.sessionId,
            update:
              value.type === 'provider.message'
                ? { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: value }
                : { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: value }
          })
        queue.push({ sequence: queue.length, events })
        wake?.()
      },
      close: () => {
        ended = true
        wake?.()
      }
    }
    opened.push(channel)
    const acp: AcpAgentPort = {
      prompt: (request) => handler(request, channel) ?? new Promise(() => undefined),
      cancel: async () => {}
    }
    return {
      eventBatches: (async function* () {
        for (;;) {
          while (queue.length > 0) yield queue.shift()!
          if (ended) return
          await new Promise<void>((resolve) => {
            wake = resolve
          })
        }
      })(),
      close: () => channel.close(),
      pushTurn: async () => ({ kind: 'accepted' }),
      setPermissionMode: async () => {},
      interrupt: async () => undefined,
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false,
      acp
    }
  }
  const adapter = {
    id: 'claude',
    acpPrompt: true as const,
    complete: async () => '',
    sendMessage: open,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const makeReq = (patch: Partial<TurnRequest> = {}): TurnRequest => ({
    sessionId: 's1',
    text: 'main text',
    promptUuid: 'main',
    cwd: '/w',
    extensions: { skills: [] },
    ...patch
  })
  const send = async (patch: Partial<TurnRequest> = {}): Promise<NormalizedEvent[]> => {
    const events: NormalizedEvent[] = []
    for await (const ev of runtime.send(makeReq(patch))) events.push(ev)
    return events
  }
  const listen = async (patch: Partial<TurnRequest> = {}): Promise<NormalizedEvent[]> => {
    const events: NormalizedEvent[] = []
    for await (const ev of runtime.listen(makeReq({ text: '', promptUuid: undefined, ...patch })))
      events.push(ev)
    return events
  }
  return { runtime, opened, send, listen, makeReq }
}

describe('SessionRuntime 삽입 표지·대조 — 0354 표 C1 (VP-08)', () => {
  it('처리기 prompt 둘이 나가 있을 때 둘째의 삽입이 먼저 와도 각자 자리에 자기 배치로 풀린다', async () => {
    const responses = new Map<string, Deferred<AcpPromptResponse>>()
    let ch!: Channel
    const f = createFixture((req, channel) => {
      ch = channel
      const key = String(req.idempotencyKey)
      const d = deferred<AcpPromptResponse>()
      responses.set(key, d)
      if (responses.size === 2) {
        setTimeout(() => {
          void (async () => {
            // 둘째(main)가 먼저 삽입되고, 중간 배치 뒤에 첫째(p1)가 삽입된다.
            channel.insert('msg-second')
            channel.respond([{ type: 'message.delta', sessionId: 's1', delta: { text: 'mid' } }])
            await tick()
            channel.insert('msg-first')
            channel.respond(answer('done'))
            responses.get('p1')!.resolve({ messageId: 'msg-first' })
            responses.get('main')!.resolve({ messageId: 'msg-second' })
          })()
        }, 0)
      }
      return d.promise
    })

    const events = await f.send({
      preludes: [{ ids: ['p1'], uuid: 'p1', text: 'first text', createdAt: 1 }],
      text: 'second text',
      promptUuid: 'main'
    })
    expect(ch).toBeDefined()
    expect(events).toEqual([
      {
        type: 'input.echo',
        sessionId: 's1',
        text: 'second text',
        uuid: 'main',
        nativeMessageId: 'msg-second'
      },
      { type: 'message.delta', sessionId: 's1', delta: { text: 'mid' } },
      {
        type: 'input.echo',
        sessionId: 's1',
        text: 'first text',
        uuid: 'p1',
        nativeMessageId: 'msg-first'
      },
      ...answer('done')
    ])
  })

  it('짝 없는 삽입은 나간 처리기 prompt 들이 모두 끝나면 아무것도 내지 않고 프레임이 이어진다', async () => {
    const f = createFixture((_req, channel) => {
      const d = deferred<AcpPromptResponse>()
      setTimeout(() => {
        channel.insert('orphan-msg')
        channel.respond(answer('after-orphan'))
        // 응답 messageId 는 삽입된 id 와 다르다 — settled() 가 기다리던 표지를 푼다.
        d.resolve({ messageId: 'different-msg' })
      }, 0)
      return d.promise
    })

    const events = await f.send()
    expect(events).toEqual(answer('after-orphan'))
  })

  it('키(promptUuid)가 없는 prompt 는 uuid 속성이 없는 확정 신호를 낸다', async () => {
    const f = createFixture((_req, channel) => {
      const d = deferred<AcpPromptResponse>()
      setTimeout(() => {
        channel.insert('msg-nokey')
        channel.respond(answer('nokey'))
        d.resolve({ messageId: 'msg-nokey' })
      }, 0)
      return d.promise
    })

    const events = await f.send({ promptUuid: undefined, text: 'no key text' })
    const echo = events.find((e) => e.type === 'input.echo')
    expect(echo).toEqual({
      type: 'input.echo',
      sessionId: 's1',
      text: 'no key text',
      nativeMessageId: 'msg-nokey'
    })
    expect(echo).not.toHaveProperty('uuid')
  })

  it('채널을 내린 뒤 도착한 옛 채널의 prompt 응답은 새 채널 표지에 닿지 않는다', async () => {
    const oldResp = deferred<AcpPromptResponse>()
    const newResp = deferred<AcpPromptResponse>()
    const f = createFixture((_req, channel) => {
      if (channel.index === 1) {
        setTimeout(() => {
          channel.insert('shared-id')
          channel.respond([{ type: 'message.delta', sessionId: 's1', delta: { text: 'old' } }])
          setTimeout(() => f.runtime.teardownChannel(), 0)
        }, 0)
        return oldResp.promise
      }
      setTimeout(() => {
        // 옛 채널의 늦은 응답이 먼저 풀려도 새 채널의 InsertionCorrelation 에는 닿지 않는다.
        oldResp.resolve({ messageId: 'shared-id' })
        channel.insert('shared-id')
        channel.respond(answer('new'))
        setTimeout(() => newResp.resolve({ messageId: 'shared-id' }), 0)
      }, 0)
      return newResp.promise
    })

    const first = await f.send({ text: 'old text', promptUuid: 'old-key' })
    expect(first.map((e) => e.type)).toEqual(['message.delta'])

    const second = await f.send({ text: 'new text', promptUuid: 'new-key' })
    expect(second).toEqual([
      {
        type: 'input.echo',
        sessionId: 's1',
        text: 'new text',
        uuid: 'new-key',
        nativeMessageId: 'shared-id'
      },
      ...answer('new')
    ])
  })

  it('취소 잔여를 버리는(draining) 동안의 삽입은 표지도 적체도 남기지 않는다', async () => {
    const firstResp = deferred<AcpPromptResponse>()
    const f = createFixture((_req, channel) => {
      setTimeout(() => {
        channel.respond([{ type: 'message.delta', sessionId: 's1', delta: { text: 'first' } }])
      }, 0)
      return firstResp.promise
    })

    // 첫 이벤트를 받고 조기 이탈해 draining 상태로 진입한다.
    const iter = f.runtime.send(f.makeReq())[Symbol.asyncIterator]()
    const first = await iter.next()
    expect(first.value?.type).toBe('message.delta')
    await iter.return?.()

    // draining 중에 삽입과 응답이 와도 표지·적체가 생기지 않는다.
    const ch = f.opened[0]
    ch.insert('drained-msg')
    firstResp.resolve({ messageId: 'drained-msg' })
    await tick()
    expect(f.runtime.hasUnframedBacklog).toBe(false)

    // 잔여 terminal 로 draining 을 마친 뒤에도 적체가 없다.
    ch.respond([{ type: 'telemetry', sessionId: 's1' }])
    await tick()
    expect(f.runtime.hasUnframedBacklog).toBe(false)
  })

  it('처리기 prompt 가 없을 때의 삽입은 표지 없이 뒤 이벤트가 바로 오고 프레임 밖이면 적체도 없다', async () => {
    const f = createFixture((_req, channel) => {
      setTimeout(() => {
        channel.insert('msg-init')
        channel.respond(answer('init'))
      }, 0)
      return Promise.resolve({ messageId: 'msg-init' })
    })

    await f.send()
    await tick()
    const ch = f.opened[0]

    // 프레임 밖에서 처리기 prompt 없이 삽입이 와도 적체가 생기지 않는다.
    ch.insert('unsolicited-outside')
    await tick()
    expect(f.runtime.hasUnframedBacklog).toBe(false)

    // 열린 listen 프레임 안에서 처리기 prompt 없이 삽입이 와도 기다리지 않고 바로 뒤 이벤트가 온다.
    const listenPromise = f.listen()
    await tick()
    ch.insert('unsolicited-inside')
    ch.respond(answer('listen-reply'))
    expect(await listenPromise).toEqual(answer('listen-reply'))
  })

  it('포트 어댑터 배치에서 echo 를 버려도 같은 신호의 원본 기록은 그대로 관찰된다', async () => {
    const onProviderEvent = vi.fn()
    const f = createFixture((_req, channel) => {
      setTimeout(() => {
        channel.respond(
          [
            { type: 'input.echo', sessionId: 's1', text: 'adapter-echo', uuid: 'main' },
            ...answer('kept')
          ],
          [
            {
              type: 'provider.message',
              source: { generation: 'g1', sequence: 1, receivedAt: 1, replay: false },
              sessionId: 's1',
              raw: { type: 'assistant' }
            }
          ]
        )
      }, 0)
      return Promise.resolve({ messageId: 'never-inserted' })
    })

    const events = await f.send({ onProviderEvent })
    expect(events).toEqual(answer('kept'))
    expect(onProviderEvent).toHaveBeenCalledTimes(1)
  })

  it('prompt 가 거부되면 나간 수에서 빠져 기다리던 짝 없는 표지가 걸리지 않고 풀린다', async () => {
    const f = createFixture((_req, channel) => {
      const d = deferred<AcpPromptResponse>()
      setTimeout(() => {
        channel.insert('orphan-before-reject')
        channel.respond(answer('after-reject'))
        // 일반 오류(unsent 표지 없음)로 거부되면 프레임은 유지되고 settled() 가 표지를 푼다.
        d.reject(new Error('late prompt error'))
      }, 0)
      return d.promise
    })

    const events = await f.send()
    expect(events).toEqual(answer('after-reject'))
  })
})

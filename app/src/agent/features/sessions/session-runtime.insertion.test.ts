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
import type { AcpPromptRequest, AcpPromptResponse, AcpSessionUpdate } from '../../../shared/acp/v2'
import type { ProcessorEvent } from '../../contracts/session-facts'
import type { TurnRequest } from '../../adapters/common/turn'
import type { AcpAgentPort, AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveChannel } from '../../../node/adapters/common/types'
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
  respond(updates: AcpSessionUpdate[], provider?: (BackgroundFact | ProviderMessageRecord)[]): void
  close(): void
}

type PromptHandler = (
  request: AcpPromptRequest,
  channel: Channel
) => Promise<AcpPromptResponse> | undefined

const delta = (text: string): AcpSessionUpdate => ({
  sessionUpdate: 'agent_message_chunk',
  messageId: 'm1',
  content: { type: 'text', text }
})

const running: AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'running' }
const ended: AcpSessionUpdate = {
  sessionUpdate: 'state_update',
  state: 'idle',
  stopReason: 'end_turn'
}
const answer = (label: string): AcpSessionUpdate[] => [running, delta(label), ended]
const textOf = (events: ProcessorEvent[]): string[] =>
  events
    .filter((e) => e.type === 'session.message')
    .map((e) => {
      const u = e.acp as { sessionUpdate: string; content?: { text?: string } }
      return u.content?.text ?? ''
    })

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function createFixture(handler: PromptHandler) {
  let channels = 0
  const opened: Channel[] = []
  const open = (req: TurnRequest): LiveChannel => {
    const index = ++channels
    const client = req.acpClient as AcpClientPort
    let resolveRun: (() => void) | undefined
    const channel: Channel = {
      index,
      insert: (messageId, session = 's1') =>
        client.update({
          sessionId: session,
          update: { sessionUpdate: 'user_message', messageId }
        }),
      respond: (updates, provider) => {
        for (const value of provider ?? [])
          client.extension?.({
            sessionId: value.sessionId,
            update:
              value.type === 'provider.message'
                ? { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: value }
                : { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: value }
          })
        for (const update of updates) client.update({ sessionId: 's1', update })
      },
      close: () => {
        resolveRun?.()
      }
    }
    opened.push(channel)
    const acp: AcpAgentPort = {
      prompt: (request) => handler(request, channel) ?? new Promise(() => undefined),
      cancel: async () => {}
    }
    return {
      run: () =>
        new Promise<{ unbound: [] }>((resolve) => {
          resolveRun = () => resolve({ unbound: [] })
        }),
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
  const send = async (patch: Partial<TurnRequest> = {}): Promise<ProcessorEvent[]> => {
    const events: ProcessorEvent[] = []
    for await (const ev of runtime.send(makeReq(patch))) events.push(ev)
    return events
  }
  const listen = async (patch: Partial<TurnRequest> = {}): Promise<ProcessorEvent[]> => {
    const events: ProcessorEvent[] = []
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
            channel.insert('msg-second')
            channel.respond([delta('mid')])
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
    expect(
      events.map((e) =>
        e.type === 'processor.inserted'
          ? {
              type: e.type,
              sessionId: e.sessionId,
              text: e.text,
              uuid: e.uuid,
              nativeMessageId: e.nativeMessageId
            }
          : e.type === 'session.message'
            ? (e.acp as { sessionUpdate: string; content?: { text?: string } }).sessionUpdate ===
              'user_message'
              ? 'user_message'
              : (e.acp as { content?: { text?: string } }).content?.text
            : e.type
      )
    ).toEqual([
      {
        type: 'processor.inserted',
        sessionId: 's1',
        text: 'second text',
        uuid: 'main',
        nativeMessageId: 'msg-second'
      },
      'user_message',
      'mid',
      {
        type: 'processor.inserted',
        sessionId: 's1',
        text: 'first text',
        uuid: 'p1',
        nativeMessageId: 'msg-first'
      },
      'user_message',
      'session.state',
      'done',
      'session.state'
    ])
  })

  it('짝 없는 삽입은 나간 처리기 prompt 들이 모두 끝나면 아무것도 내지 않고 프레임이 이어진다', async () => {
    const f = createFixture((_req, channel) => {
      const d = deferred<AcpPromptResponse>()
      setTimeout(() => {
        channel.insert('orphan-msg')
        channel.respond(answer('after-orphan'))
        d.resolve({ messageId: 'different-msg' })
      }, 0)
      return d.promise
    })

    const events = await f.send()
    expect(events.some((e) => e.type === 'processor.inserted')).toBe(false)
    expect(textOf(events)).toEqual(['', 'after-orphan'])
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
    const echo = events.find((e) => e.type === 'processor.inserted')
    expect(echo).toEqual({
      type: 'processor.inserted',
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
          channel.respond([delta('old')])
          setTimeout(() => f.runtime.teardownChannel(), 0)
        }, 0)
        return oldResp.promise
      }
      setTimeout(() => {
        oldResp.resolve({ messageId: 'shared-id' })
        channel.insert('shared-id')
        channel.respond(answer('new'))
        setTimeout(() => newResp.resolve({ messageId: 'shared-id' }), 0)
      }, 0)
      return newResp.promise
    })

    const first = await f.send({ text: 'old text', promptUuid: 'old-key' })
    expect(first.some((e) => e.type === 'processor.inserted')).toBe(false)
    expect(textOf(first)).toEqual(['', 'old'])

    const second = await f.send({ text: 'new text', promptUuid: 'new-key' })
    expect(second.find((e) => e.type === 'processor.inserted')).toEqual({
      type: 'processor.inserted',
      sessionId: 's1',
      text: 'new text',
      uuid: 'new-key',
      nativeMessageId: 'shared-id'
    })
    expect(textOf(second)).toEqual(['', 'new'])
  })

  it('취소 잔여를 버리는(draining) 동안의 삽입은 표지도 적체도 남기지 않는다', async () => {
    const firstResp = deferred<AcpPromptResponse>()
    const f = createFixture((_req, channel) => {
      setTimeout(() => {
        channel.respond([running, delta('first')])
      }, 0)
      return firstResp.promise
    })

    const iter = f.runtime.send(f.makeReq())[Symbol.asyncIterator]()
    const first = await iter.next()
    expect(first.value?.type).toBe('session.state')
    await iter.return?.()

    const ch = f.opened[0]
    ch.insert('drained-msg')
    firstResp.resolve({ messageId: 'drained-msg' })
    await tick()
    expect(f.runtime.hasUnframedBacklog).toBe(false)

    ch.respond([ended])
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

    ch.insert('unsolicited-outside')
    await tick()
    expect(f.runtime.hasUnframedBacklog).toBe(false)

    const listenPromise = f.listen()
    await tick()
    ch.insert('unsolicited-inside')
    ch.respond(answer('listen-reply'))
    const listened = await listenPromise
    expect(listened.some((e) => e.type === 'processor.inserted')).toBe(false)
    expect(textOf(listened)).toEqual(['', '', 'listen-reply'])
  })

  it('포트 어댑터 배치에서 echo 를 버려도 같은 신호의 원본 기록은 그대로 관찰된다', async () => {
    const onProviderEvent = vi.fn()
    const f = createFixture((_req, channel) => {
      setTimeout(() => {
        channel.respond(
          [
            {
              sessionUpdate: 'user_message',
              messageId: 'adapter-echo',
              content: [{ type: 'text', text: 'adapter-echo' }]
            },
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
    expect(events.some((e) => e.type === 'processor.inserted')).toBe(false)
    expect(textOf(events)).toEqual(['', 'kept'])
    expect(onProviderEvent).toHaveBeenCalledTimes(1)
  })

  it('prompt 가 거부되면 나간 수에서 빠져 기다리던 짝 없는 표지가 걸리지 않고 풀린다', async () => {
    const f = createFixture((_req, channel) => {
      const d = deferred<AcpPromptResponse>()
      setTimeout(() => {
        channel.insert('orphan-before-reject')
        channel.respond(answer('after-reject'))
        d.reject(new Error('late prompt error'))
      }, 0)
      return d.promise
    })

    const events = await f.send()
    expect(events.some((e) => e.type === 'processor.inserted')).toBe(false)
    expect(textOf(events)).toEqual(['', 'after-reject'])
  })
})

// 0354 ST-01 · SD-01 — 처리기는 하네스 삽입으로 확정 신호를 낸다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 채널 세션의 `user_message`(출처 `_meta` 없음)를 받은 그 자리에 표지를 세우고, 그 messageId 의 prompt 응답으로 배치 키를
// 찾아 확정 신호(`input.echo` — uuid = 배치 키 · nativeMessageId = messageId)를 낸다(ACP 표준 대조 — 0353 D-002).
// 표지 뒤 이벤트는 표지가 풀릴 때까지 기다린다 — 응답이 늦어도 확정 신호가 그 삽입의 출력보다 앞이다. 하네스 입력(출처
// `_meta`)·하위 세션·처리기 prompt 가 없을 때의 삽입은 표지가 없다. 포트 어댑터가 스스로 낸 echo 는 확정 신호가 아니라
// 버린다. 포트 prompt 를 알리지 않는 어댑터는 지금 길(어댑터 echo 그대로)이다.

import { describe, expect, it } from 'vitest'
import type { AcpPromptRequest, AcpPromptResponse } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { TurnRequest } from '../../adapters/common/turn'
import {
  ACP_ORIGIN_META,
  type AcpAgentPort,
  type AcpClientPort
} from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

type Channel = {
  index: number
  /** 하네스 삽입 — 채널 세션 `user_message`(처리기 client 로). */
  insert(messageId: string, options?: { origin?: boolean; session?: string }): void
  respond(events: NormalizedEvent[]): void
  close(): void
}
type Behaviour = (
  request: AcpPromptRequest,
  channel: Channel
) => Promise<AcpPromptResponse> | undefined

const answer = (key: string): NormalizedEvent[] => [
  { type: 'message.delta', sessionId: 's1', delta: { text: `answer ${key}` } },
  { type: 'telemetry', sessionId: 's1' }
]

// 실제 수명 기계와 같은 차례 — 삽입(user_message) → 그 신호의 배치 → (늦게) prompt 응답.
const lifecycle: Behaviour = (request, channel) => {
  const messageId = `msg-${String(request.idempotencyKey)}`
  return new Promise((resolve) => {
    setTimeout(() => {
      channel.insert(messageId)
      if (request.idempotencyKey === 'main' || request.idempotencyKey === 'second')
        channel.respond(answer(String(request.idempotencyKey)))
      setTimeout(() => resolve({ messageId }), 5)
    }, 0)
  })
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture(options: { behaviour?: Behaviour; acpPrompt?: boolean } = {}) {
  const behaviour = options.behaviour ?? lifecycle
  let channels = 0
  const open = (req: TurnRequest): LiveTurn => {
    const index = ++channels
    const client = req.acpClient as AcpClientPort
    let wake: (() => void) | null = null
    let ended = false
    const queue: ProviderMessageBatch[] = []
    const channel: Channel = {
      index,
      insert: (messageId, opts = {}) =>
        client.update({
          sessionId: opts.session ?? 's1',
          update: {
            sessionUpdate: 'user_message',
            messageId,
            ...(opts.origin ? { _meta: { [ACP_ORIGIN_META]: { kind: 'automatic' } } } : {})
          }
        }),
      respond: (events) => {
        queue.push({ sequence: queue.length, events })
        wake?.()
      },
      close: () => {
        ended = true
        wake?.()
      }
    }
    const acp: AcpAgentPort = {
      prompt: (request) => behaviour(request, channel) ?? new Promise(() => undefined),
      cancel: async () => {}
    }
    // 지금 길(표지 없는 어댑터)은 스폰 입력에 어댑터 echo 와 응답을 낸다.
    if (options.acpPrompt === false)
      channel.respond([
        { type: 'input.echo', sessionId: 's1', text: 'main text', uuid: 'main' },
        ...answer('main')
      ])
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
    ...(options.acpPrompt === false ? {} : { acpPrompt: true as const }),
    complete: async () => '',
    sendMessage: open,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const request = (patch: Partial<TurnRequest> = {}): TurnRequest => ({
    sessionId: 's1',
    text: 'main text',
    promptUuid: 'main',
    cwd: '/w',
    extensions: { skills: [] },
    ...patch
  })
  const send = async (patch: Partial<TurnRequest> = {}): Promise<NormalizedEvent[]> => {
    const events: NormalizedEvent[] = []
    for await (const event of runtime.send(request(patch))) events.push(event)
    return events
  }
  return { runtime, send }
}

const echo = (uuid: string, messageId: string, text: string): NormalizedEvent => ({
  type: 'input.echo',
  sessionId: 's1',
  text,
  uuid,
  nativeMessageId: messageId
})

describe('0354 ST-01 처리기의 삽입 확정 신호', () => {
  it('삽입 자리에 확정 신호가 서고(응답이 늦어도 그 출력보다 앞), uuid = 배치 키 · nativeMessageId = 삽입 messageId 다', async () => {
    const f = fixture()
    const events = await f.send()
    expect(events).toEqual([echo('main', 'msg-main', 'main text'), ...answer('main')])
    expect(f.runtime.confirmsByInsertion).toBe(true)
  })

  it('이어지는 턴과 묶음(프렐류드 + 본 prompt)은 배치마다 자기 확정 신호를 차례로 낸다', async () => {
    const f = fixture()
    const first = await f.send({
      preludes: [{ ids: ['p1'], uuid: 'p1', text: '앞 입력', createdAt: 1 }]
    })
    expect(first.filter((event) => event.type === 'input.echo')).toEqual([
      echo('p1', 'msg-p1', '앞 입력'),
      echo('main', 'msg-main', 'main text')
    ])
    expect(first.at(-1)).toEqual({ type: 'telemetry', sessionId: 's1' })
    await tick()
    const second = await f.send({ text: 'second text', promptUuid: 'second' })
    expect(second).toEqual([echo('second', 'msg-second', 'second text'), ...answer('second')])
  })

  it('응답이 삽입보다 먼저 와도 확정 신호는 삽입 자리다', async () => {
    const f = fixture({
      behaviour: (_request, channel) =>
        new Promise((resolve) => {
          resolve({ messageId: 'early' })
          setTimeout(() => {
            channel.insert('early')
            channel.respond(answer('main'))
          }, 5)
        })
    })
    expect(await f.send()).toEqual([echo('main', 'early', 'main text'), ...answer('main')])
  })

  it('하네스 입력(출처 _meta)·하위 세션의 삽입과 처리기 prompt 가 없을 때의 삽입에는 확정 신호가 없다', async () => {
    const f = fixture({
      behaviour: (_request, channel) =>
        new Promise((resolve) => {
          setTimeout(() => {
            channel.insert('harness-input', { origin: true })
            channel.insert('child-input', { session: 'subagent:tool-1' })
            channel.insert('msg-main')
            channel.respond(answer('main'))
            resolve({ messageId: 'msg-main' })
          }, 0)
        })
    })
    expect(await f.send()).toEqual([echo('main', 'msg-main', 'main text'), ...answer('main')])
  })

  it('포트 어댑터가 스스로 낸 echo 는 버리고, 표지 없는 어댑터의 echo 는 그대로 둔다', async () => {
    const port = fixture({
      behaviour: (_request, channel) =>
        new Promise((resolve) => {
          setTimeout(() => {
            channel.respond([
              { type: 'input.echo', sessionId: 's1', text: 'main text', uuid: 'main' },
              ...answer('main')
            ])
            resolve({ messageId: 'never-inserted' })
          }, 0)
        })
    })
    expect(await port.send()).toEqual(answer('main'))
    const legacy = fixture({ acpPrompt: false })
    expect(legacy.runtime.confirmsByInsertion).toBe(false)
    expect(await legacy.send()).toEqual([
      { type: 'input.echo', sessionId: 's1', text: 'main text', uuid: 'main' },
      ...answer('main')
    ])
  })

  it('응답을 기다리던 표지는 채널이 내려가면 아무것도 내지 않고 프레임이 끝난다', async () => {
    const f = fixture({
      behaviour: (_request, channel) => {
        setTimeout(() => {
          channel.insert('msg-main')
          channel.respond([{ type: 'message.delta', sessionId: 's1', delta: { text: 'partial' } }])
          setTimeout(() => f.runtime.teardownChannel(), 5)
        }, 0)
        return undefined
      }
    })
    const events = await f.send()
    expect(events.map((event) => event.type)).toEqual(['message.delta'])
  })

  it('프레임 밖 삽입(앞 턴이 끝난 뒤)은 표지가 적체와 함께 남아 다음 수신 프레임에 같은 차례로 온다', async () => {
    const f = fixture({
      behaviour: (request, channel) => {
        if (request.idempotencyKey !== 'late') return lifecycle(request, channel)
        return new Promise((resolve) => {
          // 하네스가 다른 턴을 먼저 끝내 이 턴의 프레임이 닫힌 뒤에야 넣는다.
          channel.respond([{ type: 'telemetry', sessionId: 's1' }])
          setTimeout(() => {
            channel.insert('msg-late')
            channel.respond(answer('late'))
            setTimeout(() => resolve({ messageId: 'msg-late' }), 5)
          }, 20)
        })
      }
    })
    await f.send()
    await tick()
    const closed = await f.send({ text: 'late text', promptUuid: 'late' })
    expect(closed).toEqual([{ type: 'telemetry', sessionId: 's1' }])
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(f.runtime.hasUnframedBacklog).toBe(true)
    const backlog: NormalizedEvent[] = []
    for await (const event of f.runtime.listen({
      sessionId: 's1',
      text: '',
      cwd: '/w',
      extensions: { skills: [] }
    }))
      backlog.push(event)
    expect(backlog).toEqual([echo('late', 'msg-late', 'late text'), ...answer('late')])
  })
})

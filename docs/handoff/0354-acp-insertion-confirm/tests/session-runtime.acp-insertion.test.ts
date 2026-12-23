// 0354 ST-01 · SD-01 — 처리기는 하네스 삽입으로 확정 신호를 낸다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 채널 세션의 `user_message`(출처 `_meta` 없음)를 받은 그 자리에 표지를 세우고, 그 messageId 의 prompt 응답으로 배치 키를
// 찾아 확정 신호(`processor.inserted` — uuid = 배치 키 · nativeMessageId = messageId)를 낸다(ACP 표준 대조 — 0353 D-002).
// 표지 뒤 이벤트는 표지가 풀릴 때까지 기다린다 — 응답이 늦어도 확정 신호가 그 삽입의 출력보다 앞이다. 하네스 입력(출처
// `_meta`)·하위 세션·처리기 prompt 와 짝이 맞지 않는 삽입은 확정 신호가 없다. 포트 prompt 를 알리지 않는 어댑터도 확정
// 신호가 없다.
// 0364(S-12): 처리기 출력은 옛 이벤트가 아니라 ACP 갱신을 실은 세션 이벤트고, 확정 신호는 처리기 사실이다.
// 0366(S-12): prompt 와 갱신은 SDK 연결로 오간다. 채널을 내리는 시험은 그때까지 낸 갱신이 닿은 뒤에 내린다.

import { describe, expect, it } from 'vitest'
import type { AcpPromptRequest, AcpPromptResponse, AcpSessionUpdate } from '../../../shared/acp/v2'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import type { TurnRequest } from '../../adapters/common/turn'
import { ACP_ORIGIN_META } from '../../adapters/common/acp-port'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type LiveChannel = ReturnType<RuntimeSessionAdapter['sendMessage']>

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

type Channel = {
  index: number
  /** 하네스 삽입 — 채널 세션 `user_message`(처리기 client 로). */
  insert(messageId: string, options?: { origin?: boolean; session?: string }): void
  respond(updates: AcpSessionUpdate[]): void
  /** 지금까지 낸 갱신이 처리기에 닿은 뒤에 풀린다. */
  settled(): Promise<void>
  close(): void
}
type Behaviour = (
  request: AcpPromptRequest,
  channel: Channel
) => Promise<AcpPromptResponse> | undefined

const running: AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'running' }
const idle: AcpSessionUpdate = {
  sessionUpdate: 'state_update',
  state: 'idle',
  stopReason: 'end_turn'
}
const chunk = (text: string): AcpSessionUpdate => ({
  sessionUpdate: 'agent_message_chunk',
  messageId: 'a1',
  content: { type: 'text', text }
})
const answer = (key: string): AcpSessionUpdate[] => [running, chunk(`answer ${key}`), idle]
const insertion = (messageId: string, origin = false): AcpSessionUpdate => ({
  sessionUpdate: 'user_message',
  messageId,
  ...(origin ? { _meta: { [ACP_ORIGIN_META]: { kind: 'automatic' } } } : {})
})
// 처리기 이벤트가 싣는 갱신 — 어느 세션의 어떤 갱신인지만 본다.
const of = (updates: AcpSessionUpdate[], sessionId = 's1'): unknown[] =>
  updates.map((acp) => expect.objectContaining({ sessionId, acp }))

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
  const open = (): LiveChannel => {
    const index = ++channels
    const fake = fakeAcpAgent({
      prompt: (request) => behaviour(request, channel) ?? new Promise(() => undefined)
    })
    const { client } = fake
    let finish!: () => void
    const closed = new Promise<void>((resolve) => {
      finish = resolve
    })
    const channel: Channel = {
      index,
      insert: (messageId, opts = {}) =>
        client.update({
          sessionId: opts.session ?? 's1',
          update: insertion(messageId, opts.origin)
        }),
      respond: (updates) => {
        for (const update of updates) client.update({ sessionId: 's1', update })
      },
      settled: fake.settled,
      close: () => finish()
    }
    return {
      agent: fake.agent,
      run: async () => {
        // 지금 길(표지 없는 어댑터)은 스폰 입력의 삽입과 응답을 낸다.
        if (options.acpPrompt === false) channel.respond([insertion('main'), ...answer('main')])
        await closed
        return { unbound: [] }
      },
      close: () => channel.close(),
      pushTurn: async () => ({ kind: 'accepted' }),
      setPermissionMode: async () => {},
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false
    } as unknown as LiveChannel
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
  const send = async (patch: Partial<TurnRequest> = {}): Promise<unknown[]> => {
    const events: unknown[] = []
    for await (const event of runtime.send(request(patch))) events.push(event)
    return events
  }
  return { runtime, send }
}

// 확정 신호와 그 삽입.
const inserted = (uuid: string, messageId: string, text: string): unknown[] => [
  { type: 'processor.inserted', sessionId: 's1', text, uuid, nativeMessageId: messageId },
  ...of([insertion(messageId)])
]
const typeOf = (event: unknown): string => (event as { type: string }).type

describe('0354 ST-01 처리기의 삽입 확정 신호', () => {
  it('삽입 자리에 확정 신호가 서고(응답이 늦어도 그 출력보다 앞), uuid = 배치 키 · nativeMessageId = 삽입 messageId 다', async () => {
    const f = fixture()
    const events = await f.send()
    expect(events).toEqual([...inserted('main', 'msg-main', 'main text'), ...of(answer('main'))])
    expect(f.runtime.confirmsByInsertion).toBe(true)
  })

  it('이어지는 턴과 묶음(프렐류드 + 본 prompt)은 배치마다 자기 확정 신호를 차례로 낸다', async () => {
    const f = fixture()
    const first = await f.send({
      preludes: [{ ids: ['p1'], uuid: 'p1', text: '앞 입력', createdAt: 1 }]
    })
    expect(first.filter((event) => typeOf(event) === 'processor.inserted')).toEqual([
      inserted('p1', 'msg-p1', '앞 입력')[0],
      inserted('main', 'msg-main', 'main text')[0]
    ])
    expect(first.slice(-1)).toEqual(of([idle]))
    await tick()
    const second = await f.send({ text: 'second text', promptUuid: 'second' })
    expect(second).toEqual([
      ...inserted('second', 'msg-second', 'second text'),
      ...of(answer('second'))
    ])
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
    expect(await f.send()).toEqual([
      ...inserted('main', 'early', 'main text'),
      ...of(answer('main'))
    ])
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
    expect(await f.send()).toEqual([
      ...of([insertion('harness-input', true)]),
      ...of([insertion('child-input')], 'subagent:tool-1'),
      ...inserted('main', 'msg-main', 'main text'),
      ...of(answer('main'))
    ])
  })

  it('처리기 prompt 의 응답과 짝이 맞지 않는 삽입에는 확정 신호가 없고, 표지 없는 어댑터도 확정 신호를 내지 않는다', async () => {
    const port = fixture({
      behaviour: (_request, channel) =>
        new Promise((resolve) => {
          setTimeout(() => {
            channel.insert('someone-else')
            channel.respond(answer('main'))
            resolve({ messageId: 'never-inserted' })
          }, 0)
        })
    })
    expect(await port.send()).toEqual(of([insertion('someone-else'), ...answer('main')]))
    const legacy = fixture({ acpPrompt: false })
    expect(legacy.runtime.confirmsByInsertion).toBe(false)
    expect(await legacy.send()).toEqual(of([insertion('main'), ...answer('main')]))
  })

  it('응답을 기다리던 표지는 채널이 내려가면 아무것도 내지 않고 프레임이 끝난다', async () => {
    const f = fixture({
      behaviour: (_request, channel) => {
        setTimeout(() => {
          channel.insert('msg-main')
          channel.respond([running, chunk('partial')])
          void channel.settled().then(() => f.runtime.teardownChannel())
        }, 0)
        return undefined
      }
    })
    expect(await f.send()).toEqual(of([insertion('msg-main'), running, chunk('partial')]))
  })

  it('프레임 밖 삽입(앞 턴이 끝난 뒤)은 표지가 적체와 함께 남아 다음 수신 프레임에 같은 차례로 온다', async () => {
    const f = fixture({
      behaviour: (request, channel) => {
        if (request.idempotencyKey !== 'late') return lifecycle(request, channel)
        return new Promise((resolve) => {
          // 하네스가 다른 턴을 먼저 끝내 이 턴의 프레임이 닫힌 뒤에야 넣는다.
          channel.respond([running, idle])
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
    expect(closed).toEqual(of([running, idle]))
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(f.runtime.hasUnframedBacklog).toBe(true)
    const backlog: unknown[] = []
    for await (const event of f.runtime.listen({
      sessionId: 's1',
      text: '',
      cwd: '/w',
      extensions: { skills: [] }
    }))
      backlog.push(event)
    expect(backlog).toEqual([...inserted('late', 'msg-late', 'late text'), ...of(answer('late'))])
  })
})

// 0347 VP-09 UT — Claude 채널 배선(목록 E): init 의 세션 id 로 bind, 프레임 신호가 그 배치보다 먼저,
// 넘긴 입력은 deliver 뒤 삽입, text 밖 prompt 는 -32602, 스트림 실패는 idle(error -32603).
// SDK 는 흉내 query 로 바꾼다 — 실제 CLI 는 scripts/e2e 의 AT 가 잠근다.
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { ACP_INVALID_PARAMS, ACP_ORIGIN_META, AcpPortError } from '../common/acp-port'

type Settled<T> =
  { status: 'resolved'; value: T } | { status: 'rejected'; reason: unknown } | { status: 'pending' }

// 대기 중인 마이크로태스크를 다 돌린 뒤(setImmediate) promise 의 상태를 낸다 — 멈춘 응답이 시험 시간을 잡아먹지 않게 한다.
async function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
  const done = promise.then(
    (value): Settled<T> => ({ status: 'resolved', value }),
    (reason: unknown): Settled<T> => ({ status: 'rejected', reason })
  )
  const pending = new Promise<Settled<T>>((resolve) =>
    setImmediate(() => resolve({ status: 'pending' }))
  )
  return Promise.race([done, pending])
}

const { queryMock, messages, feed, uuids } = vi.hoisted(() => {
  const messages: unknown[] = []
  // hold: 메시지를 다 낸 뒤에도 입력 스트림을 연 채로 둔다(prompt 의 echo 를 시험이 밀어 넣는다).
  const feed = { hold: false, wake: undefined as undefined | (() => void) }
  // 다음 randomUUID() 한 번의 값(prompt 의 입력 uuid 를 시험이 안다).
  const uuids = { next: undefined as string | undefined }
  return {
    messages,
    feed,
    uuids,
    queryMock: vi.fn(() => ({
      async *[Symbol.asyncIterator]() {
        let i = 0
        for (;;) {
          if (i < messages.length) {
            const msg = messages[i++]
            if (msg instanceof Error) throw msg
            yield msg
            continue
          }
          // 입력 스트림이 닫히기 전까지 기다리지 않는다 — 끝난 흉내 query 는 즉시 끝난다(hold 가 아니면).
          if (!feed.hold) return
          await new Promise<void>((resolve) => (feed.wake = resolve))
        }
      },
      setPermissionMode: vi.fn(),
      interrupt: vi.fn(async () => undefined),
      setModel: vi.fn()
    }))
  }
})

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>()
  return { ...actual, randomUUID: () => uuids.next ?? actual.randomUUID() }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter, makeCanUseTool } from './adapter'
import type { TurnRequest } from '../common/turn'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import { sendPrepared } from './prepared.testfixture'

const baseReq = (updates: AcpSessionUpdate[][] = []): TurnRequest => ({
  sessionId: 's1',
  text: 'hello',
  cwd: '/tmp',
  extensions: { skills: [] },
  acpClient: {
    update: ({ update }) => {
      updates.at(-1)?.push(update) ?? updates.push([update])
    }
  }
})

describe('ClaudeAdapter — ACP 채널 배선 (0347 목록 E)', () => {
  it('프레임의 삽입 신호는 그 프레임 배치를 내기 전에 나온다', async () => {
    messages.length = 0
    messages.push({
      type: 'assistant',
      session_id: 's1',
      user_message_uuids: ['p1'],
      message: { content: [{ type: 'text', text: '응답' }] }
    })
    const order: string[] = []
    const live = await sendPrepared(new ClaudeAdapter(), {
      ...baseReq(),
      promptUuid: 'p1',
      acpClient: {
        update: ({ update }) => order.push(`update:${update.sessionUpdate}`)
      }
    })
    for await (const batch of live.eventBatches as AsyncIterable<ProviderMessageBatch>) {
      order.push(`batch:${batch.events.map((ev) => ev.type).join(',')}`)
    }
    const inserted = order.indexOf('update:user_message')
    expect(inserted).toBeGreaterThanOrEqual(0)
    expect(inserted).toBeLessThan(order.findIndex((entry) => entry.startsWith('batch:')))
  })

  it('init 의 세션 id 로 갱신을 보내고, 스트림 실패는 idle(error -32603)으로 끝난다', async () => {
    messages.length = 0
    const updates: AcpSessionUpdate[][] = []
    messages.push({ type: 'system', subtype: 'init', session_id: 's1' })
    messages.push({
      type: 'assistant',
      session_id: 's1',
      message: { content: [{ type: 'text', text: '일부' }] }
    })
    messages.push(new Error('stream interrupted'))
    const live = await sendPrepared(new ClaudeAdapter(), baseReq(updates))
    for await (const _ of live.eventBatches) void _
    const flat = updates.flat()
    expect(flat.at(-1)).toMatchObject({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'error',
      error: { code: -32603 }
    })
  })

  it('text 밖 블록이 든 prompt 는 -32602 로 거부하고 하네스에 넘기지 않는다', async () => {
    messages.length = 0
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())
    const outcome = await settle(
      live.acp!.prompt({
        sessionId: 's1',
        prompt: [{ type: 'image', data: 'AAAA', mimeType: 'image/png' }]
      } as never)
    )
    expect(outcome.status).toBe('rejected')
    const error = outcome.status === 'rejected' ? outcome.reason : undefined
    expect(error).toBeInstanceOf(AcpPortError)
    expect((error as AcpPortError).error.code).toBe(ACP_INVALID_PARAMS)
    live.close()
  })

  it('acpClient 를 주지 않으면 갱신을 버리고도 어댑터가 끝난다', async () => {
    messages.length = 0
    messages.push({
      type: 'result',
      subtype: 'success',
      session_id: 's1',
      is_error: false,
      stop_reason: 'end_turn',
      num_turns: 1,
      usage: { input_tokens: 1, output_tokens: 1 }
    })
    const req = baseReq()
    delete (req as { acpClient?: unknown }).acpClient
    const live = await sendPrepared(new ClaudeAdapter(), req)
    await expect(
      (async () => {
        for await (const _ of live.eventBatches) void _
      })()
    ).resolves.toBeUndefined()
  })
})

// ── 0347 T2 — 채널 배선 시험(r1.1): 수명 기계 입력 · 승인 대기 · 입력 키 ──
// 입력 스트림을 열어 둔 채(feed.hold) 시험이 echo 프레임과 승인 콜백을 직접 민다.
const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve))
// 좁혀진 타입(undefined 할당 뒤)을 피하려고 함수로 부른다.
const wakeFeed = (): void => feed.wake?.()
const drainQuietly = (live: { eventBatches: AsyncIterable<unknown> }): void =>
  void (async () => {
    for await (const _ of live.eventBatches) void _
  })().catch(() => undefined)
const stateOf = (updates: AcpSessionUpdate[]): string[] =>
  updates.flatMap((u) => (u.sessionUpdate === 'state_update' ? [u.state] : []))
const echo = (uuid: string): void => {
  messages.push({
    type: 'assistant',
    session_id: 's1',
    user_message_uuids: [uuid],
    message: { content: [{ type: 'text', text: '응답' }] }
  })
  wakeFeed()
}
const heldLive = async (req: TurnRequest): Promise<LiveTurn> => {
  messages.length = 0
  messages.push({ type: 'system', subtype: 'init', session_id: 's1' })
  feed.hold = true
  feed.wake = undefined
  const live = await sendPrepared(new ClaudeAdapter(), req)
  drainQuietly(live)
  await flush()
  return live
}
const lastCanUseTool = (): ((...a: unknown[]) => Promise<unknown>) =>
  (
    queryMock.mock.calls.at(-1) as unknown as [
      { options: { canUseTool: (...a: unknown[]) => Promise<unknown> } }
    ]
  )[0].options.canUseTool

describe('승인 대기 신호 — 목록 E·C5 (0347 T2)', () => {
  it('main 승인은 응답을 기다리는 동안만 requires_action 이고, 풀리면 running 으로 돌아온다', async () => {
    const resolvers: Array<(v: unknown) => void> = []
    const requestApproval = vi.fn(() => new Promise((resolve) => resolvers.push(resolve)))
    const req = { ...baseReq(), requestApproval } as TurnRequest
    const flat: AcpSessionUpdate[] = []
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    await heldLive(req)
    const pending = lastCanUseTool()(
      'AskUserQuestion',
      {},
      { toolUseID: 't1', signal: new AbortController().signal }
    )
    await flush()
    expect(stateOf(flat)).toContain('requires_action')
    resolvers[0]!({ behavior: 'allow' })
    await pending
    await flush()
    expect(stateOf(flat).at(-1)).toBe('running')
  })

  it('하위 에이전트 승인은 main 상태를 바꾸지 않는다', async () => {
    const flat: AcpSessionUpdate[] = []
    const resolvers: Array<(v: unknown) => void> = []
    const requestApproval = vi.fn(() => new Promise((resolve) => resolvers.push(resolve)))
    const req = { ...baseReq(), requestApproval } as TurnRequest
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    await heldLive(req)
    const pending = lastCanUseTool()(
      'AskUserQuestion',
      {},
      { toolUseID: 't2', agentID: 'sub-1', signal: new AbortController().signal }
    )
    await flush()
    expect(stateOf(flat)).not.toContain('requires_action')
    resolvers[0]!({ behavior: 'allow' })
    await pending
  })

  it('대기 키는 requestId 가 toolUseID 보다 우선하고, 두 대기는 각자 따로 푼다', async () => {
    const flat: AcpSessionUpdate[] = []
    const resolvers: Array<(v: unknown) => void> = []
    const requestApproval = vi.fn(() => new Promise((resolve) => resolvers.push(resolve)))
    const req = { ...baseReq(), requestApproval } as TurnRequest
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    await heldLive(req)
    const canUse = lastCanUseTool()
    const a = canUse(
      'AskUserQuestion',
      {},
      { toolUseID: 't1', requestId: 'r1', signal: new AbortController().signal }
    )
    const b = canUse(
      'AskUserQuestion',
      {},
      { toolUseID: 't1', requestId: 'r2', signal: new AbortController().signal }
    )
    await flush()
    resolvers[0]!({ behavior: 'allow' })
    await a
    await flush()
    expect(stateOf(flat).at(-1)).toBe('requires_action')
    resolvers[1]!({ behavior: 'allow' })
    await b
    await flush()
    expect(stateOf(flat).at(-1)).toBe('running')
  })
})

describe('입력 키 · echo — 목록 E (0347 T2)', () => {
  it('같은 idempotencyKey 의 prompt 는 같은 응답을 돌려주고 입력을 두 번 넘기지 않는다', async () => {
    const flat: AcpSessionUpdate[] = []
    const req = baseReq()
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    const live = await heldLive(req)
    uuids.next = 'pu1'
    const first = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '안녕' }],
      idempotencyKey: 'k1'
    } as never)
    uuids.next = undefined
    const second = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '안녕' }],
      idempotencyKey: 'k1'
    } as never)
    expect(second).toBe(first)
    echo('pu1')
    await flush()
    expect(await settle(first)).toEqual({ status: 'resolved', value: { messageId: 'pu1' } })
    expect(
      flat.filter((u) => u.sessionUpdate === 'user_message' && u.messageId === 'pu1')
    ).toHaveLength(1)
    live.close()
  })

  it('실패한 prompt 의 키는 지워져서 같은 키의 다음 요청은 새로 넘긴다', async () => {
    const req = baseReq()
    const live = await heldLive(req)
    live.close()
    const first = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '안녕' }],
      idempotencyKey: 'k2'
    } as never)
    const closedOutcome = await settle(first)
    expect(closedOutcome.status === 'rejected' && closedOutcome.reason).toMatchObject({
      error: { code: -32603 }
    })
    const second = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '안녕' }],
      idempotencyKey: 'k2'
    } as never)
    expect(second).not.toBe(first)
    expect((await settle(second)).status).toBe('rejected')
  })

  it('넘긴 prelude 의 텍스트는 echo 때 user_message 와 함께 나간다', async () => {
    const flat: AcpSessionUpdate[] = []
    const req = {
      ...baseReq(),
      preludes: [{ uuid: 'pre1', text: '앞말', attachmentImages: [], requirements: [] }]
    } as unknown as TurnRequest
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    const live = await heldLive(req)
    echo('pre1')
    await flush()
    expect(
      flat.filter((u) => u.sessionUpdate === 'user_message' && u.messageId === 'pre1')
    ).toHaveLength(1)
    live.close()
  })
})

describe('승인 대기 키 · 하위 에이전트 — makeCanUseTool 직접 (0347 T2)', () => {
  const allow = vi.fn(async () => ({ behavior: 'allow' as const }))
  const signal = (): AbortSignal => new AbortController().signal

  it('대기 키는 requestId, 없으면 toolUseID, 둘 다 없으면 서로 다른 값이다', async () => {
    const keys: Array<[string, boolean]> = []
    const canUse = makeCanUseTool(
      allow as never,
      {
        onUserWait: (key, waiting) => keys.push([key, waiting])
      } as never
    )
    await canUse('AskUserQuestion', {}, {
      toolUseID: 't1',
      requestId: 'r1',
      signal: signal()
    } as never)
    await canUse('AskUserQuestion', {}, { toolUseID: 't2', signal: signal() } as never)
    await canUse('AskUserQuestion', {}, { signal: signal() } as never)
    await canUse('AskUserQuestion', {}, { signal: signal() } as never)
    expect(
      keys
        .filter(([, w]) => w)
        .map(([k]) => k)
        .slice(0, 2)
    ).toEqual(['r1', 't2'])
    const anonymous = keys
      .filter(([, w]) => w)
      .map(([k]) => k)
      .slice(2)
    expect(new Set(anonymous).size).toBe(2)
    expect(anonymous.every((k) => typeof k === 'string' && k.length > 0)).toBe(true)
  })

  it('onUserWait 을 주지 않아도 main 승인은 그대로 requestApproval 로 간다', async () => {
    const ask = vi.fn(async () => ({ behavior: 'allow' as const }))
    const canUse = makeCanUseTool(ask as never, {})
    await canUse('AskUserQuestion', {}, { toolUseID: 't3', signal: signal() } as never)
    expect(ask).toHaveBeenCalledTimes(1)
  })
})

// 세션 id 바인딩 · 입력 삽입 경로 — 목록 E(0347 T2 r1.1)
describe('세션 id 바인딩 · 입력 삽입 경로 (0347 T2)', () => {
  const sessionIds = (notes: { sessionId: string }[]): string[] => [
    ...new Set(notes.map((n) => n.sessionId))
  ]

  it('하위 에이전트 init 과 non-string id 는 바인딩하지 않고, main init 의 id 로 대기 갱신을 보낸다', async () => {
    messages.length = 0
    const notes: Array<{ sessionId: string; update: AcpSessionUpdate }> = []
    const req = { ...baseReq(), sessionId: '' } as TurnRequest
    req.acpClient = {
      update: (n: { sessionId: string; update: AcpSessionUpdate }) => notes.push(n)
    } as never
    messages.push({
      type: 'assistant',
      session_id: 's1',
      message: { content: [{ type: 'text', text: '앞' }] }
    })
    messages.push({
      type: 'system',
      subtype: 'init',
      session_id: 'sub-1',
      parent_tool_use_id: 'p1'
    })
    messages.push({ type: 'system', subtype: 'init', session_id: 42 })
    messages.push({
      type: 'system',
      subtype: 'init',
      session_id: 'main-1',
      parent_tool_use_id: null
    })
    feed.hold = true
    feed.wake = undefined
    const live = await sendPrepared(new ClaudeAdapter(), req)
    drainQuietly(live)
    await flush()
    await flush()
    expect(notes.length).toBeGreaterThan(0)
    expect(sessionIds(notes)).toEqual(['main-1'])
    live.close()
  })

  it('자동 입력은 hook 으로 받아 다음 배치에서 한 번 삽입되고, 사용자 echo 는 삽입으로 치지 않는다', async () => {
    const flat: AcpSessionUpdate[] = []
    const req = baseReq()
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    const live = await heldLive(req)
    const opts = (
      queryMock.mock.calls.at(-1) as unknown as [
        {
          options: { hooks: Record<string, Array<{ hooks: Array<(...a: unknown[]) => unknown> }>> }
        }
      ]
    )[0].options
    for (const matcher of opts.hooks.UserPromptSubmit ?? [])
      for (const cb of matcher.hooks)
        await cb(
          { prompt: '자동 입력', source: 'schedule_wakeup', hook_event_name: 'UserPromptSubmit' },
          undefined,
          { signal: new AbortController().signal }
        )
    messages.push({
      type: 'user',
      uuid: 'eu1',
      session_id: 's1',
      message: { role: 'user', content: '사용자 echo' }
    })
    messages.push({
      type: 'assistant',
      session_id: 's1',
      message: { content: [{ type: 'text', text: '응답' }] }
    })
    wakeFeed()
    await flush()
    await flush()
    const inserted = flat.filter((u) => u.sessionUpdate === 'user_message')
    expect(inserted).toHaveLength(1)
    expect(typeof (inserted[0] as { messageId?: unknown }).messageId).toBe('string')
    expect((inserted[0] as { messageId?: string }).messageId).not.toBe('eu1')
    live.close()
  })

  it('pushTurn 으로 넘긴 입력도 echo 때 삽입된다', async () => {
    const flat: AcpSessionUpdate[] = []
    const req = baseReq()
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    const live = await heldLive(req)
    await live.pushTurn!({ text: '다음 입력', promptUuid: 'pt1' } as never)
    echo('pt1')
    await flush()
    await flush()
    expect(
      flat.filter((u) => u.sessionUpdate === 'user_message' && u.messageId === 'pt1')
    ).toHaveLength(1)
    live.close()
  })

  it('닫힌 뒤 넘기지 못한 prompt 는 그 뒤 응답의 입력 id 가 되지 않는다', async () => {
    const batches: ProviderMessageBatch[] = []
    messages.length = 0
    messages.push({ type: 'system', subtype: 'init', session_id: 's1' })
    feed.hold = true
    feed.wake = undefined
    const live = await sendPrepared(new ClaudeAdapter(), {
      ...baseReq(),
      sessionId: ''
    } as TurnRequest)
    void (async () => {
      for await (const b of live.eventBatches) batches.push(b as ProviderMessageBatch)
    })().catch(() => undefined)
    await flush()
    live.close()
    const p = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '늦은 입력' }]
    } as never)
    expect((await settle(p)).status).toBe('rejected')
    messages.push({
      type: 'result',
      subtype: 'error_during_execution',
      session_id: 's1',
      is_error: true,
      num_turns: 0,
      usage: { input_tokens: 0, output_tokens: 0 }
    })
    wakeFeed()
    await flush()
    await flush()
    const errors = batches.flatMap((b) => b.events).filter((e) => e.type === 'error')
    expect(errors.length).toBeGreaterThan(0)
    expect(
      errors.every((e) => (e as { responseInputIds?: unknown }).responseInputIds === undefined)
    ).toBe(true)
  })

  it('넘겨진 prompt 의 입력 id 는 그 응답이 실패할 때 error 에 붙는다', async () => {
    const batches: ProviderMessageBatch[] = []
    messages.length = 0
    messages.push({ type: 'system', subtype: 'init', session_id: 's1' })
    feed.hold = true
    feed.wake = undefined
    const live = await sendPrepared(new ClaudeAdapter(), {
      ...baseReq(),
      sessionId: ''
    } as TurnRequest)
    void (async () => {
      for await (const b of live.eventBatches) batches.push(b as ProviderMessageBatch)
    })().catch(() => undefined)
    await flush()
    uuids.next = 'pa1'
    const p = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '입력' }]
    } as never)
    uuids.next = undefined
    p.catch(() => undefined)
    messages.push({
      type: 'result',
      subtype: 'error_during_execution',
      session_id: 's1',
      is_error: true,
      num_turns: 0,
      usage: { input_tokens: 0, output_tokens: 0 }
    })
    wakeFeed()
    await flush()
    await flush()
    const errors = batches.flatMap((b) => b.events).filter((e) => e.type === 'error')
    expect(errors.length).toBeGreaterThan(0)
    expect((errors[0] as { responseInputIds?: unknown }).responseInputIds).toEqual(['pa1'])
    live.close()
  })

  it('idempotencyKey 가 null 이면 키가 없는 것이므로 같은 응답으로 묶지 않는다', async () => {
    const live = await heldLive(baseReq())
    const a = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'x' }],
      idempotencyKey: null
    } as never)
    const b = live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'y' }],
      idempotencyKey: null
    } as never)
    expect(b).not.toBe(a)
    a.catch(() => undefined)
    b.catch(() => undefined)
    live.close()
  })
})

describe('ΔV2 — 출처 있는 합성 입력 · 세션 바인딩 시험 (0347 r1.2)', () => {
  const userMessages = (flat: AcpSessionUpdate[]): AcpSessionUpdate[] =>
    flat.filter((u) => u.sessionUpdate === 'user_message')

  it('출처 있는 합성 사용자 메시지는 wire uuid 를 messageId 로 쓴다', async () => {
    const flat: AcpSessionUpdate[] = []
    const req = baseReq()
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    const live = await heldLive(req)
    messages.push({
      type: 'user',
      uuid: 'wire-1',
      isSynthetic: true,
      session_id: 's1',
      message: { role: 'user', content: '합성 입력' }
    })
    wakeFeed()
    await flush()
    await flush()
    const inserted = userMessages(flat)
    expect(inserted).toHaveLength(1)
    expect((inserted[0] as { messageId?: string }).messageId).toBe('wire-1')
    live.close()
  })

  it('uuid 없는 합성 사용자 메시지도 한 번 삽입되고, messageId 는 비지 않으며 출처 meta 를 싣는다', async () => {
    const flat: AcpSessionUpdate[] = []
    const req = baseReq()
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    const live = await heldLive(req)
    messages.push({
      type: 'user',
      isSynthetic: true,
      session_id: 's1',
      message: { role: 'user', content: 'uuid 없는 합성 입력' }
    })
    wakeFeed()
    await flush()
    await flush()
    const inserted = userMessages(flat)
    expect(inserted).toHaveLength(1)
    const update = inserted[0] as { messageId?: unknown; _meta?: Record<string, unknown> | null }
    expect(typeof update.messageId).toBe('string')
    expect(update.messageId).not.toBe('')
    expect(update._meta?.[ACP_ORIGIN_META]).toBeDefined()
    live.close()
  })

  it('입력 수신이 아닌 이벤트만 있는 배치는 하네스 입력 user_message 를 내지 않는다', async () => {
    const flat: AcpSessionUpdate[] = []
    const req = baseReq()
    req.acpClient = {
      update: ({ update }: { update: AcpSessionUpdate }) => flat.push(update)
    } as never
    const live = await heldLive(req)
    messages.push({
      type: 'assistant',
      session_id: 's1',
      message: { content: [{ type: 'text', text: '본문 조각' }] }
    })
    wakeFeed()
    await flush()
    await flush()
    expect(userMessages(flat)).toHaveLength(0)
    live.close()
  })

  it('하위 에이전트 init 의 세션 id 는 main 갱신에 실리지 않는다', async () => {
    const notes: Array<{ sessionId: string; update: AcpSessionUpdate }> = []
    const req = { ...baseReq(), sessionId: '' } as TurnRequest
    req.acpClient = {
      update: (n: { sessionId: string; update: AcpSessionUpdate }) => notes.push(n)
    } as never
    const requestApproval = vi.fn(() => new Promise(() => undefined))
    req.requestApproval = requestApproval as never
    messages.length = 0
    messages.push({
      type: 'system',
      subtype: 'init',
      session_id: 'sub-9',
      parent_tool_use_id: 'p9'
    })
    feed.hold = true
    feed.wake = undefined
    const live = await sendPrepared(new ClaudeAdapter(), req)
    drainQuietly(live)
    await flush()
    void lastCanUseTool()(
      'AskUserQuestion',
      {},
      {
        toolUseID: 'main-t',
        signal: new AbortController().signal
      }
    )
    await flush()
    expect(notes.map((n) => n.sessionId)).not.toContain('sub-9')
    live.close()
  })

  it('main init 의 session_id 가 문자열이 아니면(숫자) 세션을 정하지 않는다', async () => {
    const notes: Array<{ sessionId: string; update: AcpSessionUpdate }> = []
    const req = { ...baseReq(), sessionId: '' } as TurnRequest
    req.acpClient = {
      update: (n: { sessionId: string; update: AcpSessionUpdate }) => notes.push(n)
    } as never
    req.requestApproval = vi.fn(() => new Promise(() => undefined)) as never
    messages.length = 0
    messages.push({ type: 'system', subtype: 'init', session_id: 4242 })
    feed.hold = true
    feed.wake = undefined
    const live = await sendPrepared(new ClaudeAdapter(), req)
    drainQuietly(live)
    await flush()
    void lastCanUseTool()(
      'AskUserQuestion',
      {},
      {
        toolUseID: 'main-n',
        signal: new AbortController().signal
      }
    )
    await flush()
    expect(notes.map((n) => n.sessionId)).not.toContain('4242')
    live.close()
  })
})

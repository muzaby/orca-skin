// 0362 IT-04 OpenCode — 분류된 실패는 그 구간을 닫는 idle 의 `_meta`(error · failure)에, 세션 확정은
// `session_info_update` 의 `_meta` session 에 실린다. 끝 사유는 지금 수명 기계가 정한 그대로 둔다(이 시험의 대상 아님).
import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../../shared/ipc'
import type { LiveTurn } from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { carriedFacts } from '../../common/acp-fact-carrier.testfixture'
import { assistantMessage, openCodeEvent as event } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'

const END = Symbol('end')
function eventQueue(): {
  push(value: Event | typeof END): void
  iterator: AsyncIterableIterator<Event>
} {
  const items: Array<Event | typeof END> = []
  let wake: (() => void) | undefined
  const iterator = {
    async next(): Promise<IteratorResult<Event>> {
      while (items.length === 0) await new Promise<void>((resolve) => (wake = resolve))
      const item = items.shift()!
      return item === END ? { done: true, value: undefined } : { done: false, value: item }
    },
    async return(): Promise<IteratorResult<Event>> {
      return { done: true, value: undefined }
    },
    [Symbol.asyncIterator]() {
      return this
    }
  }
  return {
    push(value) {
      items.push(value)
      const w = wake
      wake = undefined
      w?.()
    },
    iterator
  }
}

type Options = {
  /** 새 세션(요청에 세션 id 없음 · 입력 id `u_prompt`) — 하네스가 만든 세션은 `ses_new` 다. */
  newSession?: boolean
  /** 세션 오류 뒤 소유 증명이 읽는 native 메시지 목록. */
  messages?: (messageID: string) => unknown[]
  /** 바깥 신호로 취소한다 — 오류 대신 turn.aborted 와 idle 을 기다린다. */
  cancel?: boolean
}

async function run(
  failure: (messageID: string, sessionID: string) => Array<Event | typeof END>,
  options: Options = {}
): Promise<{
  events: NormalizedEvent[]
  notes: AcpUpdateSessionNotification[]
}> {
  const S = options.newSession ? 'ses_new' : 's1'
  const queue = eventQueue()
  const notes: AcpUpdateSessionNotification[] = []
  const events: NormalizedEvent[] = []
  const promptAsync = vi.fn(async () => ({}))
  const abort = new AbortController()
  let messageID = ''
  const connection = {
    client: {
      session: {
        promptAsync,
        abort: vi.fn(async () => ({})),
        create: vi.fn(async () => ({ data: { id: 'ses_new' } })),
        ...(options.messages
          ? {
              messages: vi.fn(async () => ({
                data: options.messages!(messageID).map((info) => ({ info, parts: [] }))
              }))
            }
          : {})
      },
      permission: { reply: vi.fn(async () => ({})) }
    },
    prepare: async () => undefined,
    commands: async () => [],
    agents: async () => [],
    models: async () => [],
    mcp: async () => [],
    events: () => queue.iterator,
    mcpControl: {
      submit: async (_signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) =>
        dispatch([]),
      observeActivity: () => () => undefined,
      resourceActivityChanged: () => undefined,
      knownServers: () => []
    }
  } as unknown as OpenCodeClientLease
  const req = {
    ...(options.newSession ? { promptUuid: 'u_prompt' } : { sessionId: S }),
    ...(options.cancel ? { signal: abort.signal } : {}),
    cwd: 'C:/work',
    text: '질문',
    extensions: { skills: [] },
    acpClient: {
      update: (note: AcpUpdateSessionNotification) => notes.push(note),
      extension: () => undefined
    }
  } as unknown as TurnRequest
  queue.push(event('server.connected', {}))
  const live: LiveTurn = openCodeChannel(req, async () => connection)
  const drained = (async () => {
    for await (const batch of live.eventBatches) events.push(...batch.events)
  })().catch(() => undefined)
  await vi.waitFor(() => expect(promptAsync.mock.calls.length).toBeGreaterThan(0), {
    interval: 2
  })
  messageID = (promptAsync.mock.calls[0] as unknown as [{ messageID: string }])[0].messageID
  queue.push(
    event('message.updated', {
      sessionID: S,
      info: {
        id: messageID,
        sessionID: S,
        role: 'user',
        time: { created: 1 }
      }
    } as never)
  )
  queue.push(
    event('session.status', {
      sessionID: S,
      status: { type: 'busy' }
    } as never)
  )
  const steps = failure(messageID, S)
  for (const item of steps) queue.push(item)
  if (options.cancel) {
    // 실행 중이 된 뒤 바깥 신호가 끊긴다 — 하네스 이벤트 흐름도 끝난다(실제 SDK 흐름은 신호를 따른다).
    await vi.waitFor(
      () =>
        expect(
          notes.some(
            (note) =>
              note.update.sessionUpdate === 'state_update' &&
              (note.update as { state?: unknown }).state === 'running'
          )
        ).toBe(true),
      { interval: 2 }
    )
    abort.abort()
    queue.push(END)
  } else if (!steps.includes(END))
    queue.push(
      event('session.status', {
        sessionID: S,
        status: { type: 'idle' }
      } as never)
    )
  await vi.waitFor(
    () => {
      expect(events.some((e) => e.type === (options.cancel ? 'turn.aborted' : 'error'))).toBe(true)
      expect(
        notes.some(
          (note) =>
            note.update.sessionUpdate === 'state_update' &&
            (note.update as { state?: unknown }).state === 'idle'
        )
      ).toBe(true)
    },
    { interval: 2 }
  )
  live.close()
  await drained
  return { events, notes }
}

const failedAssistant = (messageID: string, error: Record<string, unknown>): Event =>
  event('message.updated', {
    sessionID: 's1',
    info: { ...assistantMessage('s1', messageID, 'a_fail'), error }
  } as never)

const idles = (notes: AcpUpdateSessionNotification[]): Array<Record<string, unknown>> =>
  notes.flatMap((note) =>
    note.update.sessionUpdate === 'state_update' &&
    (note.update as { state?: unknown }).state === 'idle'
      ? [note.update as unknown as Record<string, unknown>]
      : []
  )
const idleOf = (notes: AcpUpdateSessionNotification[]): unknown[] =>
  idles(notes).map((update) => update.stopReason)

describe('0362 IT-04 OpenCode — 실패와 세션 확정의 ACP 자리', () => {
  it('인증 오류 응답 — idle 이 분류(auth_error)와 응답 입력 id · native id 를 싣고, 세션 확정은 session_info_update 로 간다', async () => {
    const { events, notes } = await run((messageID) => [
      failedAssistant(messageID, {
        name: 'ProviderAuthError',
        data: { providerID: 'p', message: '인증이 만료됐다' }
      })
    ])
    const facts = carriedFacts(events, notes)
    expect(facts.errors.expected).toHaveLength(1)
    expect(facts.errors.expected[0]).toMatchObject({
      error: { category: 'auth_error' },
      failure: { nativeMessageId: 'a_fail' }
    })
    expect(facts.errors.actual).toEqual(facts.errors.expected)
    expect(facts.sessions.expected.length).toBeGreaterThan(0)
    expect(facts.sessions.actual).toEqual(facts.sessions.expected)
    expect(facts.unbound).toBe(0)
  })

  it('출력 길이 초과 — 끝 사유가 오류가 아니어도 그 구간을 닫는 idle 이 분류를 싣는다', async () => {
    const { events, notes } = await run((messageID) => [
      failedAssistant(messageID, {
        name: 'MessageOutputLengthError',
        data: {}
      })
    ])
    const facts = carriedFacts(events, notes)
    expect(facts.errors.expected).toHaveLength(1)
    expect(facts.errors.actual).toEqual(facts.errors.expected)
    expect(idleOf(notes)).toHaveLength(1)
  })

  it('세션 오류 — 응답 id 없는 분류도 idle 에 실린다', async () => {
    const { events, notes } = await run(() => [
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: '알 수 없는 오류' } }
      } as never)
    ])
    const facts = carriedFacts(events, notes)
    expect(facts.errors.expected).toHaveLength(1)
    expect(facts.errors.actual).toEqual(facts.errors.expected)
    expect(idleOf(notes)).toHaveLength(1)
  })

  it('새 세션의 세션 오류 — 소유 증명이 채운 응답 입력 id 를 idle 이 싣는다', async () => {
    const { events, notes } = await run(
      (_messageID, sessionID) => [
        event('session.error', {
          sessionID,
          error: { name: 'UnknownError', data: { message: '알 수 없는 오류' } }
        } as never)
      ],
      { newSession: true }
    )
    const facts = carriedFacts(events, notes)
    expect(facts.errors.expected).toHaveLength(1)
    expect(facts.errors.expected[0]).toMatchObject({
      sessionId: 'ses_new',
      failure: { responseInputIds: ['u_prompt'] }
    })
    expect(facts.errors.actual).toEqual(facts.errors.expected)
  })

  it('세션 오류 뒤 실패한 응답을 찾으면 — 그 응답의 분류 · native id 를 idle 이 싣는다', async () => {
    const { events, notes } = await run(
      () => [
        event('session.error', {
          sessionID: 's1',
          error: { name: 'UnknownError', data: { message: '알 수 없는 오류' } }
        } as never)
      ],
      {
        messages: (messageID) => [
          {
            ...assistantMessage('s1', messageID, 'a_proof'),
            error: { name: 'ProviderAuthError', data: { providerID: 'p', message: '인증 만료' } }
          }
        ]
      }
    )
    const facts = carriedFacts(events, notes)
    expect(facts.errors.expected).toHaveLength(1)
    expect(facts.errors.expected[0]).toMatchObject({
      error: { category: 'auth_error' },
      failure: { nativeMessageId: 'a_proof' }
    })
    expect(facts.errors.actual).toEqual(facts.errors.expected)
  })

  it('구간이 닫힌 뒤 온 세션 오류 — 끝 사유 없는 idle 을 한 번 더 알려 분류를 싣는다', async () => {
    const { events, notes } = await run(() => [
      event('session.status', { sessionID: 's1', status: { type: 'idle' } } as never),
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: '늦은 오류' } }
      } as never)
    ])
    const facts = carriedFacts(events, notes)
    expect(facts.errors.expected).toHaveLength(1)
    expect(facts.errors.actual).toEqual(facts.errors.expected)
    expect(idles(notes)).toHaveLength(2)
    expect(Object.hasOwn(idles(notes)[1]!, 'stopReason')).toBe(false)
    expect(Object.hasOwn(idles(notes)[1]!, 'error')).toBe(false)
  })

  it('이벤트 흐름이 끊기면 — 연결 오류 분류가 그 구간을 닫는 idle 에 실린다', async () => {
    const { events, notes } = await run(() => [END])
    const facts = carriedFacts(events, notes)
    expect(facts.errors.expected).toHaveLength(1)
    expect(facts.errors.expected[0]).toMatchObject({
      error: { category: 'provider_connection_error' }
    })
    expect(facts.errors.actual).toEqual(facts.errors.expected)
  })

  it('취소로 끝난 실행 — 끝 사유는 cancelled 이고 어떤 idle 도 실패 분류를 싣지 않는다', async () => {
    const { events, notes } = await run(() => [], { cancel: true })
    expect(events.some((e) => e.type === 'error')).toBe(false)
    expect(idleOf(notes)).toContain('cancelled')
    for (const idle of idles(notes))
      expect(idle._meta ?? {}).not.toHaveProperty(['com.orcinus-orca/error'])
  })
})

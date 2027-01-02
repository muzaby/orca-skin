// 0362 IT-04 OpenCode — 분류된 실패는 그 구간을 닫는 idle 의 `_meta`(error · failure)에, 세션 확정은
// `session_info_update` 의 `_meta` session 에 실린다. 끝 사유는 지금 수명 기계가 정한 그대로 둔다(이 시험의 대상 아님).
// 0366 S-12(설계 턴): 채널의 갱신을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.
import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../../shared/acp/v2'
import type { ClassifiedError } from '../../../../shared/ipc'
import type { LiveTurn } from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { carriedFacts } from '../../common/acp-fact-carrier.testfixture'
import { assistantMessage, openCodeEvent as event } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'
import { connectAcp } from '../../common/acp-connection.testfixture'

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
  /** 바깥 신호로 취소한다 — 오류 대신 cancelled 로 끝난 idle 을 기다린다. */
  cancel?: boolean
}

async function run(
  failure: (messageID: string, sessionID: string) => Array<Event | typeof END>,
  options: Options = {}
): Promise<{
  notes: AcpUpdateSessionNotification[]
  unbound: readonly ClassifiedError[]
  /** 채널이 넘긴 입력의 하네스 메시지 id. */
  messageID: string
}> {
  const S = options.newSession ? 'ses_new' : 's1'
  const queue = eventQueue()
  const notes: AcpUpdateSessionNotification[] = []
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
    extensions: { skills: [] }
  } as unknown as TurnRequest
  queue.push(event('server.connected', {}))
  const live: LiveTurn = connectAcp(
    openCodeChannel(req, async () => connection),
    {
      update: (note: AcpUpdateSessionNotification) => notes.push(note),
      extension: () => undefined
    }
  )
  const ended = live.run()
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
    () =>
      expect(options.cancel ? idleOf(notes) : carriedFacts(notes).errors).toEqual(
        options.cancel ? expect.arrayContaining(['cancelled']) : [expect.anything()]
      ),
    { interval: 2 }
  )
  live.close()
  return { notes, unbound: (await ended).unbound, messageID }
}

/** 분류를 싣는 idle 하나 — 문구는 분류마다 다른 구절로 가른다. */
const carried = (
  category: string,
  message: string,
  failure?: Record<string, unknown>,
  sessionId = 's1'
): unknown[] => [
  {
    sessionId,
    error: {
      category,
      message: expect.stringContaining(message),
      retryable: false,
      provider: 'opencode'
    },
    ...(failure ? { failure } : {})
  }
]
const AUTH = '모델 인증에 실패했습니다'
const FAILED = '응답이 실패했습니다'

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
    const { notes, unbound, messageID } = await run((messageID) => [
      failedAssistant(messageID, {
        name: 'ProviderAuthError',
        data: { providerID: 'p', message: '인증이 만료됐다' }
      })
    ])
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual(
      carried('auth_error', AUTH, { responseInputIds: [messageID], nativeMessageId: 'a_fail' })
    )
    expect(carriedFacts(notes).sessions).toEqual([
      { sessionId: 's1', patch: { backend: 'opencode', cwd: 'C:/work' } }
    ])
  })

  it('출력 길이 초과 — 끝 사유가 오류가 아니어도 그 구간을 닫는 idle 이 분류를 싣는다', async () => {
    const { notes, unbound, messageID } = await run((messageID) => [
      failedAssistant(messageID, {
        name: 'MessageOutputLengthError',
        data: {}
      })
    ])
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual(
      carried('stream_error', FAILED, { responseInputIds: [messageID], nativeMessageId: 'a_fail' })
    )
    expect(idleOf(notes)).toHaveLength(1)
  })

  it('세션 오류 — 응답 id 없는 분류도 idle 에 실린다', async () => {
    const { notes, unbound } = await run(() => [
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: '알 수 없는 오류' } }
      } as never)
    ])
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual(carried('stream_error', FAILED))
    expect(idleOf(notes)).toHaveLength(1)
  })

  it('새 세션의 세션 오류 — 소유 증명이 채운 응답 입력 id 를 idle 이 싣는다', async () => {
    const { notes, unbound } = await run(
      (_messageID, sessionID) => [
        event('session.error', {
          sessionID,
          error: { name: 'UnknownError', data: { message: '알 수 없는 오류' } }
        } as never)
      ],
      { newSession: true }
    )
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual(
      carried('stream_error', FAILED, { responseInputIds: ['u_prompt'] }, 'ses_new')
    )
  })

  it('세션 오류 뒤 실패한 응답을 찾으면 — 그 응답의 분류 · native id 를 idle 이 싣는다', async () => {
    const { notes, unbound, messageID } = await run(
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
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual(
      carried('auth_error', AUTH, { responseInputIds: [messageID], nativeMessageId: 'a_proof' })
    )
  })

  it('답 없는 idle 뒤 온 세션 오류 — 그 구간을 닫는 idle 하나가 분류를 싣는다', async () => {
    // 답을 만들기 전에 실패하면 서버는 idle 을 먼저, 오류를 뒤에 알린다. 답 없는 idle 은 응답의 끝이 아니다(0364 D-064).
    const { notes, unbound } = await run(() => [
      event('session.status', { sessionID: 's1', status: { type: 'idle' } } as never),
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: '늦은 오류' } }
      } as never)
    ])
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual(carried('stream_error', FAILED))
    expect(idleOf(notes)).toEqual(['error'])
  })

  it('이벤트 흐름이 끊기면 — 연결 오류 분류가 그 구간을 닫는 idle 에 실린다', async () => {
    const { notes, unbound } = await run(() => [END])
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual(
      carried('provider_connection_error', '이벤트 스트림이 종료되었습니다')
    )
  })

  it('취소로 끝난 실행 — 끝 사유는 cancelled 이고 어떤 idle 도 실패 분류를 싣지 않는다', async () => {
    const { notes, unbound } = await run(() => [], { cancel: true })
    expect(unbound).toEqual([])
    expect(idleOf(notes)).toContain('cancelled')
    for (const idle of idles(notes))
      expect(idle._meta ?? {}).not.toHaveProperty(['com.orcinus-orca/error'])
  })
})

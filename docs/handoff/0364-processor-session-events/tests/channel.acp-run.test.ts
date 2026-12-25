// 0364 IT-03 · AR-01 — OpenCode 채널은 `run()` 한 번으로 끝까지 돌고, 한 일을 ACP 갱신으로만 낸다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 서버 이벤트는 흉내 줄이다. 어댑터 출력 묶음은 읽지 않는다 — 처리기가 보는 것은 `run()` 과 갱신뿐이다.
// - 응답을 닫는 idle 은 그 응답의 마지막 글과 사용량 뒤에 한 번 온다. 도중에 온 busy 와 다른 세션의 idle 은 응답을 닫지 않고,
//   쉬는 동안 다시 온 idle 은 아무것도 내지 않는다.
// - 시작 전에 멈춘 입력도 빈 응답의 시작과 끝(cancelled)으로 알린다.
// - 입력을 넘기는 동안 온 답은 서버가 그 입력을 받은 뒤에 온 차례대로 내고, 거절하면 채널과 함께 버린다. 그때 온 앞 실행의
//   늦은 idle 은, 그 실행의 답을 채널이 받지 않았으면 나중에 내도 이 입력의 응답을 닫지 않는다.
// - 실패한 응답은 하네스의 idle 을 기다리지 않고 닫고, 채널의 실행이 끝난다.
// - 이 입력의 답도 멈춤도 없이 온 idle 은 응답의 끝이 아니다 — 뒤따른 세션 오류가 실패로 닫고, 앞 채널에서 멈춘 입력의 늦은
//   끝은 새 응답을 닫지 않는다. 열린 응답이 없을 때의 실행은 그 idle 이 닫는다.
// - 실행이 끝난 뒤(idle 뒤) 알린 세션 오류는 다음 응답의 끝에 싣지 않는다.
// - 세션을 못 만든 실패는 갱신 없이 실행의 결과(`unbound`)로 온다.
// - 하네스가 넣은 입력은 출처와 하네스 기록의 메시지 id 를 싣는다.
// 0366 S-12(설계 턴): 입력은 SDK 연결로 가 한 매크로태스크 뒤에 닿는다(ADR-030) — `입력을 넘기는 동안`은 서버 입장(`admit`)을
// 붙잡아 만든다. 판정은 그대로다.

import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../../shared/acp/v2'
import type { TurnRequest } from '../../common/turn'
import { assistantMessage, openCodeEvent as event, textPart } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'
import { connectAcp } from '../../common/acp-connection.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

const META = 'com.orcinus-orca/'

/** 서버 이벤트 줄 — 넣은 차례대로 낸다. */
function serverEvents(): {
  push(...values: Event[]): void
  /** 넣은 이벤트를 채널이 모두 읽고 다음을 기다린다. */
  drained(): boolean
  iterator: AsyncIterableIterator<Event>
} {
  const items: Event[] = []
  let wake: (() => void) | undefined
  let returned = false
  const iterator = {
    async next(): Promise<IteratorResult<Event>> {
      while (items.length === 0 && !returned) await new Promise<void>((resolve) => (wake = resolve))
      return items.length > 0
        ? { done: false, value: items.shift()! }
        : { done: true, value: undefined }
    },
    async return(): Promise<IteratorResult<Event>> {
      returned = true
      wake?.()
      return { done: true, value: undefined }
    },
    [Symbol.asyncIterator]() {
      return this
    }
  }
  return {
    push(...values) {
      items.push(...values)
      const resume = wake
      wake = undefined
      resume?.()
    },
    drained: () => items.length === 0 && wake !== undefined,
    iterator
  }
}

const label = (update: AcpSessionUpdate): string =>
  update.sessionUpdate === 'state_update'
    ? `${update.state}${update.state === 'idle' ? `(${update.stopReason ?? '-'})` : ''}`
    : update.sessionUpdate

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function open(
  options: {
    sessionId?: string | null
    create?: () => Promise<unknown>
    /** 서버에 넘기기 전의 입장 — 없으면 바로 넘긴다. */
    admit?: () => Promise<void>
    /** 몇 째 입력에 대한 서버의 답 — 없으면 바로 받는다. */
    submit?: (index: number) => Promise<unknown>
  } = {}
) {
  const events = serverEvents()
  const updates: AcpSessionUpdate[] = []
  const prompts: string[] = []
  const promptAsync = vi.fn(async (input: { messageID: string }) => {
    prompts.push(input.messageID)
    await options.submit?.(prompts.length - 1)
    return {}
  })
  const connection = {
    client: {
      session: {
        promptAsync,
        abort: vi.fn(async () => ({})),
        create: options.create ?? (async () => ({ data: { id: 'ses_new' } }))
      },
      permission: { reply: vi.fn(async () => ({})) }
    },
    prepare: async () => undefined,
    commands: async () => [],
    agents: async () => [],
    models: async () => [],
    mcp: async () => [],
    // 실제 서버 흐름처럼 중단 신호가 오면 끝난다.
    events: (signal: AbortSignal) => {
      signal.addEventListener('abort', () => void events.iterator.return?.())
      return events.iterator
    },
    mcpControl: {
      submit: async (_signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) => {
        await options.admit?.()
        await dispatch([])
      },
      observeActivity: () => () => undefined,
      resourceActivityChanged: () => undefined,
      knownServers: () => []
    }
  } as unknown as OpenCodeClientLease
  events.push(event('server.connected', {}))
  const live = connectAcp(
    openCodeChannel(
      {
        sessionId: options.sessionId === undefined ? 's1' : options.sessionId,
        cwd: 'C:/work',
        text: '질문',
        extensions: { skills: [] }
      } as unknown as TurnRequest,
      async () => connection
    ),
    { update: ({ update }: { update: AcpSessionUpdate }) => void updates.push(update) }
  )
  let outcome: unknown
  const finished = live.run().then(
    (value) => (outcome = value),
    (reason: unknown) => (outcome = { rejected: reason })
  )
  return {
    live,
    events,
    updates,
    prompts,
    finished,
    outcome: () => outcome,
    // 설정 알림은 턴의 차례가 아니다.
    labels: () => updates.map(label).filter((name) => name !== 'config_option_update'),
    prompt: async (index = 0): Promise<string> => {
      await vi.waitFor(() => expect(prompts.length).toBeGreaterThan(index), { interval: 2 })
      return prompts[index]!
    }
  }
}

const until = (check: () => void): Promise<void> => vi.waitFor(check, { interval: 2 })
const user = (id: string): Event =>
  event('message.updated', {
    sessionID: 's1',
    info: { id, sessionID: 's1', role: 'user', time: { created: 1 } }
  } as never)
const status = (type: 'busy' | 'idle', sessionID = 's1'): Event =>
  event('session.status', { sessionID, status: { type } } as never)
const sessionIdle = (sessionID = 's1'): Event => event('session.idle', { sessionID } as never)
const answer = (parentID: string, id = 'a1'): Event =>
  event('message.updated', { sessionID: 's1', info: assistantMessage('s1', parentID, id) } as never)
/** 사용자가 멈춘 입력의 답 — 서버가 중단 오류를 싣는다. */
const abortedAnswer = (parentID: string, id: string): Event =>
  event('message.updated', {
    sessionID: 's1',
    info: {
      ...assistantMessage('s1', parentID, id),
      error: { name: 'MessageAbortedError', data: { message: 'Aborted' } }
    }
  } as never)
const part = (text: string, messageID = 'a1'): Event =>
  event('message.part.updated', {
    sessionID: 's1',
    part: textPart(text, { id: `p-${messageID}`, messageID, time: { start: 1, end: 2 } })
  } as never)

describe('0364 IT-03 OpenCode 채널의 실행', () => {
  it('마지막 글과 사용량을 낸 다음 응답을 한 번 닫고, 쉬는 동안 다시 온 idle 은 아무것도 내지 않는다', async () => {
    const h = open()
    const prompt = await h.prompt()
    h.events.push(user(prompt), status('busy'), answer(prompt))
    h.events.push(status('busy'), status('idle', 'other'), sessionIdle('other'))
    h.events.push(part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    expect(h.labels()).toEqual([
      'session_info_update',
      'user_message',
      'running',
      expect.stringMatching(/^agent_message/),
      'agent_message',
      'usage_update',
      'idle(end_turn)'
    ])
    const seen = h.labels().length
    h.events.push(sessionIdle(), status('idle'), sessionIdle())
    // 뒤에 온 사용자 메시지까지 처리했으면 그 앞의 idle 도 모두 지나갔다.
    const pushed = h.live.pushTurn!({ text: '둘째' } as never)
    const second = await h.prompt(1)
    h.events.push(user(second))
    await until(() => expect(h.labels()).toHaveLength(seen + 1))
    expect(h.labels().at(-1)).toBe('user_message')
    await pushed
    h.live.close()
    await h.finished
    expect(h.outcome()).toEqual({ unbound: [] })
  })

  it('실패한 응답은 하네스의 idle 없이 닫고, 실행이 끝난다', async () => {
    const h = open()
    const prompt = await h.prompt()
    h.events.push(
      user(prompt),
      status('busy'),
      event('session.error', {
        sessionID: 's1',
        error: { name: 'APIError', data: { message: '서버 오류', isRetryable: false } }
      } as never)
    )
    await h.finished
    expect(h.labels()).toEqual(['session_info_update', 'user_message', 'running', 'idle(error)'])
    expect(h.updates.at(-1)).toMatchObject({
      _meta: { [`${META}error`]: { category: expect.any(String), message: expect.any(String) } }
    })
    expect(h.outcome()).toEqual({ unbound: [] })
  })

  it('답을 만들기 전에 실패한 응답 — 먼저 온 idle 은 응답을 닫지 않고, 뒤따른 세션 오류가 실패로 닫는다', async () => {
    const h = open()
    const prompt = await h.prompt()
    h.events.push(user(prompt), status('busy'), status('idle'), sessionIdle())
    h.events.push(
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: '인증을 읽지 못했다' } }
      } as never)
    )
    await h.finished
    expect(h.labels()).toEqual(['session_info_update', 'user_message', 'running', 'idle(error)'])
    expect(h.updates.at(-1)).toMatchObject({
      _meta: { [`${META}error`]: { category: expect.any(String), message: expect.any(String) } }
    })
    expect(h.outcome()).toEqual({ unbound: [] })
  })

  it('실행이 끝난 뒤 알린 세션 오류는 다음 응답의 끝에 싣지 않는다', async () => {
    // 답 메시지를 만든 뒤 실행이 예외로 끝나면 OpenCode 는 idle 을 먼저 알리고 세션 오류를 그 뒤에 알린다.
    const h = open()
    const first = await h.prompt()
    h.events.push(user(first), status('busy'), answer(first), part('답'), status('idle'))
    h.events.push(
      sessionIdle(),
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: '실행이 예외로 끝났다' } }
      } as never)
    )
    await until(() => expect(h.events.drained()).toBe(true))
    expect(h.labels().at(-1)).toBe('idle(end_turn)')
    const seen = h.labels().length
    const pushed = h.live.pushTurn!({ text: '둘째' } as never)
    const second = await h.prompt(1)
    h.events.push(user(second), status('busy'), answer(second, 'a2'), part('둘째 답', 'a2'))
    h.events.push(status('idle'))
    await pushed
    await until(() => expect(h.labels().slice(seen).at(-1)).toMatch(/^idle/))
    expect(h.labels().slice(seen)).toEqual([
      'user_message',
      'running',
      expect.stringMatching(/^agent_message/),
      'agent_message',
      'usage_update',
      'idle(end_turn)'
    ])
    h.live.close()
    await h.finished
  })

  it('앞 채널에서 멈춘 입력의 늦은 끝은 새 채널의 응답을 닫지 않는다', async () => {
    // 멈춤이 끝나기 전에 다음 입력을 보내면 처리기는 채널을 새로 연다. 서버는 멈춘 입력을 중단 오류로 닫고 쉰 다음에야 새
    // 입력을 시작한다.
    const h = open()
    const prompt = await h.prompt()
    h.events.push(user('msg-stopped'), status('busy'), abortedAnswer('msg-stopped', 'a0'))
    h.events.push(status('idle'), sessionIdle())
    h.events.push(user(prompt), status('busy'), answer(prompt), part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    expect(h.labels()).toEqual([
      'session_info_update',
      'running',
      'user_message',
      expect.stringMatching(/^agent_message/),
      'agent_message',
      'usage_update',
      'idle(end_turn)'
    ])
    h.live.close()
    await h.finished
  })

  it('이 채널이 넘기지 않은 실행은 답이 없어도 그 idle 이 닫는다', async () => {
    // 같은 세션을 쓰는 다른 클라이언트의 실행이다 — 열린 응답이 없다.
    const h = open()
    const prompt = await h.prompt()
    h.events.push(user(prompt), status('busy'), answer(prompt), part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    const seen = h.labels().length
    h.events.push(status('busy'), status('idle'))
    await until(() => expect(h.events.drained()).toBe(true))
    expect(h.labels().slice(seen)).toEqual(['running', 'idle(end_turn)'])
    h.live.close()
    await h.finished
  })

  it('시작 전에 멈춘 입력도 빈 응답의 시작과 끝으로 알린다', async () => {
    const h = open()
    const prompt = await h.prompt()
    h.events.push(user(prompt), status('busy'), answer(prompt), part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    const seen = h.labels().length
    const pushed = h.live.pushTurn!({ text: '둘째' } as never)
    await h.prompt(1)
    await h.live.interrupt()
    h.events.push(status('idle'))
    await pushed
    await until(() => expect(h.labels().at(-1)).toBe('idle(cancelled)'))
    expect(h.labels().slice(seen)).toEqual(['running', 'idle(cancelled)'])
    h.live.close()
    await h.finished
  })

  it('서버에 넘기기 전에 멈춘 입력도 빈 응답의 시작과 끝으로 알리고, 서버에 넘기지 않는다', async () => {
    const admission = Promise.withResolvers<void>()
    let inputs = 0
    const h = open({ admit: async () => (inputs++ === 0 ? undefined : admission.promise) })
    const prompt = await h.prompt()
    h.events.push(user(prompt), status('busy'), answer(prompt), part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    const seen = h.labels().length
    const pushed = h.live.pushTurn!({ text: '둘째' } as never)
    await h.live.interrupt()
    admission.resolve()
    expect(await pushed).toEqual({ kind: 'accepted' })
    await h.live.acp.settled()
    expect(h.labels().slice(seen)).toEqual(['running', 'idle(cancelled)'])
    expect(h.prompts).toEqual([prompt])
    h.live.close()
    await h.finished
  })

  it.each([
    ['받으면 온 차례대로 낸다', true],
    ['거절하면 내지 않고 채널을 닫는다', false]
  ])('입력을 넘기는 동안 온 답 — 서버가 입력을 %s', async (_name, accepted) => {
    const reply = Promise.withResolvers<void>()
    const h = open({ submit: async (index) => (index === 1 ? reply.promise : undefined) })
    const first = await h.prompt()
    h.events.push(user(first), status('busy'), answer(first), part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    const seen = h.labels().length
    const pushed = Promise.allSettled([h.live.pushTurn!({ text: '둘째' } as never)])
    const second = await h.prompt(1)
    h.events.push(
      user(second),
      status('busy'),
      answer(second, 'a2'),
      part('이른 답', 'a2'),
      status('idle')
    )
    await until(() => expect(h.events.drained()).toBe(true))
    expect(h.labels()).toHaveLength(seen)
    if (accepted) reply.resolve()
    else reply.reject(new Error('서버가 거절했다'))
    const [{ status: outcome }] = await pushed
    expect(outcome).toBe(accepted ? 'fulfilled' : 'rejected')
    if (accepted) h.live.close()
    await h.finished
    expect(h.labels().slice(seen)).toEqual(
      accepted
        ? [
            'user_message',
            'running',
            expect.stringMatching(/^agent_message/),
            'agent_message',
            'usage_update',
            'idle(end_turn)'
          ]
        : []
    )
    expect(h.outcome()).toEqual({ unbound: [] })
  })

  it('입력을 넘기는 동안 온 앞 실행의 늦은 idle 은 이 입력의 응답을 닫지 않는다', async () => {
    // 이 채널이 넘기지 않은 실행이 도는 중에 보낸 입력이다. 서버가 받았다고 답하기 전에 그 실행이 끝나고 이 입력의 답까지
    // 모두 온다 — 미룬 idle 을 낼 때는 이 입력의 응답이 이미 끝나 있다.
    const reply = Promise.withResolvers<void>()
    const h = open({ submit: async (index) => (index === 1 ? reply.promise : undefined) })
    const first = await h.prompt()
    h.events.push(user(first), status('busy'), answer(first), part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    h.events.push(status('busy'))
    await until(() => expect(h.labels().at(-1)).toBe('running'))
    const seen = h.labels().length
    const pushed = h.live.pushTurn!({ text: '둘째' } as never)
    const second = await h.prompt(1)
    h.events.push(status('idle'), sessionIdle(), user(second), status('busy'))
    h.events.push(answer(second, 'a2'), part('이른 답', 'a2'), status('idle'))
    await until(() => expect(h.events.drained()).toBe(true))
    expect(h.labels()).toHaveLength(seen)
    reply.resolve()
    await pushed
    await h.live.acp.settled()
    expect(h.labels().slice(seen)).toEqual([
      'user_message',
      expect.stringMatching(/^agent_message/),
      'agent_message',
      'usage_update',
      'idle(end_turn)'
    ])
    h.live.close()
    await h.finished
  })

  it('세션을 못 만든 실패는 갱신 없이 실행의 결과로 온다', async () => {
    const h = open({
      sessionId: null,
      create: async () => {
        throw new Error('세션을 못 만들었다')
      }
    })
    await h.finished
    expect(h.labels()).toEqual([])
    expect(h.outcome()).toEqual({
      unbound: [
        expect.objectContaining({ category: expect.any(String), message: expect.any(String) })
      ]
    })
  })

  it('하네스가 넣은 입력은 출처와 하네스 기록의 메시지 id 를 싣는다', async () => {
    const h = open()
    const prompt = await h.prompt()
    h.events.push(user(prompt), status('busy'), answer(prompt), part('답'), status('idle'))
    await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
    h.events.push(
      user('msg-own'),
      event('message.part.updated', {
        sessionID: 's1',
        part: textPart('작업이 끝났다', { id: 'p-own', messageID: 'msg-own', synthetic: true })
      } as never)
    )
    await until(() =>
      expect(
        h.updates.find((update) => 'messageId' in update && update._meta?.[`${META}origin`])
      ).toMatchObject({
        sessionUpdate: 'user_message',
        content: [{ type: 'text', text: '작업이 끝났다' }],
        _meta: { [`${META}nativeMessageId`]: 'msg-own' }
      })
    )
    h.live.close()
    await h.finished
  })
})

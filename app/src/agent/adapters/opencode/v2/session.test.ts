import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApprovalResolution } from '../../../../shared/ipc'
import { acpPromptUnsent } from '../../common/acp-port'
import type { OpenCodeClient } from './client'
import {
  FakeOpenCode,
  pause,
  refusal,
  transport,
  until,
  type FakeRun
} from './fake-server.testfixture'
import { openCodePolicyGuard } from './policy'
import { OpenCodeSession, type OpenCodeInput, type OpenCodeSessionDeps } from './session'

const S = 'ses'
type Output = Parameters<OpenCodeSessionDeps['send']>[0]

let server: FakeOpenCode
/** 위치를 적지 않은 이벤트를 채널에 바로 보낸다. */
let listen: (event: object) => void
let session: OpenCodeSession
let outputs: Output[]
let outer: AbortController | undefined
const ask = vi.fn<OpenCodeSessionDeps['ask']>()
const check = vi.fn<() => Promise<void>>()
const restore = vi.fn<(signal: AbortSignal) => Promise<void>>()
/** 마지막 확인에서 정책이 풀려 있던 까닭 */
let released: Error | undefined
const retrying = vi.fn()
const ended = vi.fn()
const failed = vi.fn()

const open = async (
  client: Partial<OpenCodeClient> = {},
  deps: Partial<OpenCodeSessionDeps> = {}
): Promise<OpenCodeSession> => {
  const { events } = await server.servers.acquire({ engine: '' })
  server.calls.length = 0
  return (session = new OpenCodeSession({
    client: { ...server.client, ...client },
    events: {
      subscribe: (select, receive) => {
        listen = (event) =>
          select(event as never) && receive({ type: 'event', event: event as never })
        return events.subscribe(select, receive)
      }
    },
    directory: '/work',
    sessionID: S,
    existing: false,
    generation: 'g',
    started: server.started,
    signal: server.end.signal,
    send: (output) => outputs.push(output),
    ask,
    autoApprove: () => false,
    excluded: () => false,
    approvalSignal: () => outer?.signal,
    policy: {
      get released() {
        return released
      },
      check,
      restore
    },
    contextWindow: () => 1_000,
    retrying,
    ended,
    failed,
    ...deps
  }))
}
/** 쓰던 대화를 열고 앞서 남은 것을 치운다. */
const resume = async (): Promise<void> => {
  await open({}, { existing: true })
  await session.resume(new AbortController().signal)
}
beforeEach(async () => {
  vi.resetAllMocks()
  released = undefined
  check.mockResolvedValue()
  restore.mockImplementation(async () => void (released = undefined))
  ask.mockReturnValue(new Promise(() => undefined))
  server = new FakeOpenCode()
  outputs = []
  outer = new AbortController()
  await open()
})
afterEach(async () => {
  // 가짜 시계를 쓰다 실패한 시험이 남겨 둘 수 있다
  vi.useRealTimers()
  // 서버가 끝났으면 멈출 것도 없다. 확인하는 사이의 기다림은 가짜 시계로 넘긴다
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  server.end.abort(new Error('시험이 끝났다'))
  const ending = session.end()
  for (let turn = 0; turn < 10; turn += 1) {
    await new Promise(setImmediate)
    vi.advanceTimersByTime(10)
  }
  vi.useRealTimers()
  await soon(ending)
})
/** 끝나지 않으면 훅의 시간 제한까지 기다리지 않고 바로 실패한다. */
const soon = (work: Promise<unknown>): Promise<unknown> =>
  Promise.race([work, pause(1_000).then(() => Promise.reject(new Error('끝나지 않는다')))])

/** 앱에 알린 것을 온 순서대로 짧게 */
const log = (): string[] =>
  outputs.flatMap(({ facts = [], events = [], signals = [] }) => [
    ...facts.map((fact) =>
      fact.type === 'background.task'
        ? `task ${fact.phase} ${fact.patch?.status}`
        : `${fact.type} ${(fact as { phase?: string }).phase}`
    ),
    ...events.map((event) => {
      const at = 'parentToolRunId' in event && event.parentToolRunId ? '(하위) ' : ''
      if (event.type === 'message.delta') return `${at}text ${event.delta.text}`
      if (event.type === 'tool.call.started') return `${at}tool ${event.toolRunId}`
      return at + event.type
    }),
    ...signals.map((signal) =>
      signal.kind === 'inserted'
        ? `inserted ${signal.messageId}`
        : signal.kind === 'ended'
          ? `ended ${signal.stopReason}`
          : signal.kind
    )
  ])
const errors = (): { message: string; responseInputIds?: string[]; nativeMessageId?: string }[] =>
  outputs
    .flatMap(({ events = [] }) => events)
    .flatMap((event) =>
      event.type === 'error' ? [{ ...event, message: event.error.message }] : []
    )
const prompt = (id: string, extra: Partial<OpenCodeInput> = {}): OpenCodeInput => ({
  id,
  content: [{ type: 'text', text: id }],
  send: (signal) =>
    server.client.session.prompt({ sessionID: S, id, text: id, delivery: 'queue' }, { signal }),
  ...extra
})
const hand = (
  inputs: OpenCodeInput[],
  instructions = '',
  handing = (): boolean => true
): ReturnType<OpenCodeSession['hand']> =>
  session.hand(inputs, instructions, { signal: new AbortController().signal, handing })
const outcome = (work: Promise<unknown>): Promise<unknown> =>
  work.then(
    () => '답변',
    (error) => acpPromptUnsent(error) ?? String(error)
  )
const called = (name: string): string[] => server.calls.filter((call) => call.startsWith(name))
/** 서버가 받았다고 답했다. 그 뒤의 일은 이벤트로 알린다. */
const accepted = (id: string): OpenCodeInput => prompt(id, { send: async () => undefined })
const enqueue = (id: string, type = 'user', payload: object = { text: id }): void =>
  emit('session.inbox.enqueued', { inboxID: id, item: { type, payload, delivery: 'queue' } })
const deliver = (id: string): void => emit('session.inbox.delivered', { inboxID: id })
/** 멈출 때까지 끝나지 않는 답변 */
const busy = (run: FakeRun): Promise<void> => {
  run.text('partial')
  return run.until(new Promise(() => undefined))
}
const emit = (type: string, data: object = {}, created?: number): void =>
  server.emit(type, { sessionID: S, ...data }, created)
/** 설정이 바뀌어 정책이 풀렸다. 다음 질문을 넘기기 전에 되돌린다. */
const release = (message = '정책이 풀렸습니다.'): void => {
  check.mockImplementationOnce(async () => void (released = new Error(message)))
  emit('config.updated')
}
/** 시험이 풀 때까지 붙드는 약속. 시험이 그 전에 실패해도 끝낼 때는 풀린다. */
const held = (): PromiseWithResolvers<void> => {
  const promise = Promise.withResolvers<void>()
  server.end.signal.addEventListener('abort', () => promise.resolve())
  return promise
}
const M = { assistantMessageID: 'm1' }
const MODEL = { providerID: 'mock', id: 'm1' }
/** 끝난 모델 호출의 메시지 */
const message = (
  id: string,
  created: number
): { id: string; type: string; time: { created: number } } => ({
  id,
  type: 'assistant',
  time: { created },
  ...{ model: MODEL, finish: 'stop', content: [] }
})
/** 하위 작업을 띄운다. */
const spawn = (id = 'c1', child = 'child'): void => {
  emit('session.tool.input.started', { ...M, id, name: 'subagent' })
  emit('session.tool.called', { ...M, id, input: {} })
  emit('session.tool.progress', { ...M, id, metadata: { sessionID: child } })
}
/** 서버에서 답변이 도는 세션. 멈추면 끝난다. */
const running = (id: string): AbortSignal => {
  const at = (server.session(id).running = new AbortController())
  at.signal.addEventListener('abort', () => (server.session(id).running = undefined))
  return at.signal
}
/** 백그라운드로 넘어간 명령 */
const JOB = { id: 'sh1', kind: 'shell', shellID: 'sh1', command: 'npm test', sessionID: S } as const
const background = (id = 'b1'): void => {
  emit('session.tool.input.started', { ...M, id, name: 'shell' })
  emit('session.tool.called', { ...M, id, input: {} })
  emit('session.tool.progress', { ...M, id, metadata: { shellID: 'sh1' } })
  server.job({ ...JOB, status: 'running' })
}
/** 하위 작업이 쓴 글 */
const say = (text: string, message = 'cm1', sessionID = 'child'): void => {
  const about = { sessionID, assistantMessageID: message, ordinal: 0 }
  server.emit('session.text.started', about)
  server.emit('session.text.delta', { ...about, delta: text })
  server.emit('session.text.ended', { ...about, text })
}

describe('받는 이벤트', () => {
  it('자기 세션의 요청과 자기 폴더의 설정 변경만 다룬다', async () => {
    const ids = (): unknown[] => ask.mock.calls.map(([, target]) => target.toolCallId)
    const permission = (sessionID: string, call: string): object => ({
      id: `p-${sessionID}`,
      sessionID,
      action: 'shell',
      resources: [],
      source: { type: 'tool', id: call }
    })
    const form = (sessionID: string, call: string): object => ({
      form: {
        id: `f-${sessionID}`,
        sessionID,
        fields: [],
        metadata: { kind: 'question', tool: { id: call } }
      },
      sessionID: undefined
    })
    emit('permission.asked', permission('other', 'x'))
    emit('form.created', form('other', 'x'))
    emit('permission.asked', permission(S, 'c1'))
    emit('form.created', form(S, 'c2'))
    expect(ids()).toEqual(['c1', 'c2'])
    Object.assign(server, { directory: '/other' })
    emit('config.updated')
    await pause(0)
    expect(check).not.toHaveBeenCalled()
    Object.assign(server, { directory: '/work' })
    emit('config.updated')
    await until(() => check.mock.calls.length === 1)
    listen({ type: 'config.updated', data: {} })
    await until(() => check.mock.calls.length === 2)
  })

  it('도구가 알린 다른 대화는 건드리지 않는다', async () => {
    const other = running('other')
    emit('session.tool.input.started', { ...M, id: 'c1', name: 'plugin_tool' })
    emit('session.tool.called', { ...M, id: 'c1', input: {} })
    emit('session.tool.progress', { ...M, id: 'c1', metadata: { sessionID: 'other' } })
    const source = { type: 'tool', id: 'x' }
    const request = { id: 'p1', sessionID: 'other', action: 'shell', resources: [], source }
    server.emit('permission.asked', request)
    say('다른 대화의 글', 'om1', 'other')
    await session.end()
    expect(ask).not.toHaveBeenCalled()
    expect(log()).toEqual(['tool c1'])
    expect(failed).not.toHaveBeenCalled()
    expect(other.aborted).toBe(false)
  })

  it('다시 읽는 동안 온 이벤트는 읽은 것 뒤에 다루고, 읽어서 안 끝은 두 번 알리지 않는다', async () => {
    emit('session.step.started', { ...M, model: MODEL })
    server.disconnect()
    const at = server.now()
    const content = [{ type: 'text', text: '놓친 글' }]
    server
      .session(S)
      .messages.push(
        { ...message('m1', at - 1), content },
        { id: 'i1', type: 'idle', outcome: 'succeeded', time: { created: at } }
      )
    const read = Promise.withResolvers<void>()
    server.before = (name) => (name === 'session.inbox.list' ? read.promise : undefined)
    server.reconnect()
    emit('session.execution.succeeded', {}, at)
    emit('session.step.started', { assistantMessageID: 'm2', model: MODEL })
    await pause(0)
    read.resolve()
    await until(() => log().length === 5)
    expect(log()).toEqual([
      'running',
      'text 놓친 글',
      'message.completed',
      'ended end_turn',
      'running'
    ])
    expect(ended).toHaveBeenCalledOnce()
  })

  it('빠진 글을 읽는 동안 온 끝은 그 뒤에 다룬다', async () => {
    const read = Promise.withResolvers<void>()
    server.before = (name) => (name === 'message.list' ? read.promise : undefined)
    emit('session.step.started', { ...M, model: MODEL })
    const content = [{ type: 'text', text: '앞이 빠진 글' }]
    server.session(S).messages.push({ ...message('m1', server.now()), content })
    // 앞이 빠진 조각은 0.5초 뒤에 다시 읽는다 — 그 시간만 앞당긴다
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    emit('session.text.delta', { ...M, ordinal: 0, delta: '빠진 글' })
    await vi.advanceTimersByTimeAsync(510)
    vi.useRealTimers()
    await until(() => called('message.list').length)
    emit('session.execution.succeeded')
    await pause(0)
    read.resolve()
    await until(() => ended.mock.calls.length)
    expect(log()).toEqual(['running', 'text 앞이 빠진 글', 'message.completed', 'ended end_turn'])
  })

  it('다시 읽는 동안 시작한 하위 작업의 글도 빠뜨리지 않는다', async () => {
    const read = Promise.withResolvers<void>()
    server.before = (name) => (name === 'session.inbox.list' ? read.promise : undefined)
    server.reconnect()
    spawn()
    say('하위의 글')
    read.resolve()
    await until(() => log().includes('(하위) text 하위의 글'))
  })
})

describe('승인', () => {
  const permission = (sessionID: string, id: string): object => ({
    id,
    sessionID,
    action: 'shell',
    resources: [],
    source: { type: 'tool', id: `call-${id}` }
  })

  it('하위 작업의 요청은 그 작업의 것으로 묻고, 답변이 끝나도 닫지 않는다', async () => {
    spawn()
    emit('permission.asked', permission('child', 'p1'))
    emit('permission.asked', permission(S, 'p2'))
    server.emit('form.created', {
      form: { id: 'f1', sessionID: 'child', fields: [], metadata: { kind: 'question' } }
    })
    const targets = ask.mock.calls.map(([, target]) => target)
    expect(targets).toEqual([
      { child: 'c1', toolCallId: 'child:call-p1' },
      { toolCallId: 'call-p2' },
      { child: 'c1', toolCallId: undefined }
    ])
    const closed = (): boolean[] => ask.mock.calls.map(([, , signal]) => signal.aborted)
    outer!.abort()
    expect(closed()).toEqual([false, true, false])
    emit('permission.replied', { sessionID: 'child', requestID: 'p1' })
    expect(closed()).toEqual([true, true, false])
    server.emit('form.cancelled', { sessionID: 'child', id: 'f1' })
    expect(closed()).toEqual([true, true, true])
  })

  it('답변이 끝나면 답하지 않은 요청을 닫는다', () => {
    spawn()
    emit('permission.asked', permission('child', 'p1'))
    emit('permission.asked', permission(S, 'p2'))
    server.emit('session.execution.interrupted', { sessionID: 'child', reason: 'user' })
    expect(ask.mock.calls.map(([, , signal]) => signal.aborted)).toEqual([true, false])
    emit('session.execution.interrupted', { reason: 'user' })
    expect(ask.mock.calls.map(([, , signal]) => signal.aborted)).toEqual([true, true])
  })

  it('앱이 기다리지 않는 답변의 요청도 묻는다', () => {
    outer = undefined
    emit('permission.asked', permission(S, 'p1'))
    expect(ask.mock.calls[0][2].aborted).toBe(false)
  })

  it('답변을 멈추면 그 답변의 요청을 닫고, 다음 답변의 요청은 묻는다', async () => {
    server.reply = async (run) => void (await run.ask('shell'))
    await hand([prompt('첫째')])
    await until(() => ask.mock.calls.length === 1)
    await session.stop()
    expect(ask.mock.calls[0][2].aborted).toBe(true)
    ask.mockResolvedValue({ behavior: 'allow' } as ApprovalResolution)
    await (
      await hand([prompt('둘째')])
    ).delivered
    await until(() => called('permission.reply once').length)
    expect(ask.mock.calls[1][2].aborted).toBe(false)
  })

  it('답을 넘기지 못하면 세션을 더 쓰지 않는다', async () => {
    ask.mockResolvedValue({ behavior: 'allow' } as ApprovalResolution)
    server.before = (name) => {
      if (name === 'permission.reply') throw transport()
    }
    emit('permission.asked', permission(S, 'p1'))
    await until(() => failed.mock.calls.length)
    expect(failed).toHaveBeenCalledOnce()
    // 답변 중이 아니었으므로 실패한 답변도 없다
    expect(log()).toEqual([])
  })
})

describe('입력을 넘긴다', () => {
  it.each<[string, () => void]>([
    ['멈췄다', () => void session.stop()],
    ['정책이 풀렸다', () => release()],
    ['끝냈다', () => void session.end().catch(() => undefined)]
  ])('넘기는 사이에 %s — 남은 입력은 보내지 않고 돌려준다', async (_name, act) => {
    const accepted = Promise.withResolvers<void>()
    const second = vi.fn()
    const handing = hand([
      prompt('앞', { send: () => accepted.promise }),
      prompt('뒤', { send: second })
    ])
    await until(() => restore.mock.calls.length)
    await pause(0)
    act()
    await pause(0)
    accepted.resolve()
    const { delivered } = await handing
    // 앞 입력은 뺐다는 알림이 와야 끝난다
    emit('session.inbox.cancelled', { inboxID: '앞' })
    expect(await outcome(delivered)).toMatch(/retry|failed/)
    expect(second).not.toHaveBeenCalled()
  })

  it('이미 끝낸 세션에는 입력을 보내지 않고 돌려준다', async () => {
    await session.end()
    const send = vi.fn()
    expect(await outcome(hand([prompt('질문', { send })]))).toBe('retry')
    expect(send).not.toHaveBeenCalled()
  })

  it('이미 취소된 입력은 보내지 않고, 두었던 지시문을 뺀다', async () => {
    expect(await outcome(hand([prompt('질문')], 'SESSION', () => false))).toBe('retry')
    expect(called('session.prompt')).toEqual([])
    await until(() => called('instructions.remove').length && !server.session(S).entries.size)
  })

  it('정책 파일을 되돌리지 못하면 이유를 붙여 돌려준다', async () => {
    restore.mockRejectedValue(new Error('정책이 풀렸습니다.'))
    const error = await hand([prompt('질문')]).catch((error) => error)
    expect(acpPromptUnsent(error)).toBe('retry')
    expect(error.message).toBe('정책이 풀렸습니다.')
  })

  it('서버가 끝났으면 새 채널에서 다시 보내게 한다', async () => {
    server.end.abort(new Error('끝났다'))
    expect(await outcome(hand([prompt('질문')], 'SESSION'))).toBe('restart')
  })

  it('서버가 거절한 입력은 돌려주고, 연결을 잃은 입력은 다시 보내지 않는다', async () => {
    const refused = await hand([
      prompt('질문', { send: () => Promise.reject(refusal('InvalidRequestError', { field: 'f' })) })
    ])
    const error = await refused.delivered.catch((error) => error)
    expect(acpPromptUnsent(error)).toBe('retry')
    expect(error.message).toContain('첨부')
    expect(failed).not.toHaveBeenCalled()
    const lost = await hand([prompt('질문', { send: () => Promise.reject(transport()) })])
    expect(await outcome(lost.delivered)).toBe('failed')
    expect(failed).toHaveBeenCalledOnce()
  })

  it.each<[string, string, string]>([
    ['답변에 들어갔다고', 'session.inbox.delivered', '답변'],
    ['빠졌다고', 'session.inbox.cancelled', 'retry']
  ])('넘긴 요청의 답이 없어도 %s 알려 오면 더 기다리지 않고 끊는다', async (_name, notice, end) => {
    let request!: AbortSignal
    const send = (signal: AbortSignal): Promise<unknown> => {
      request = signal
      return new Promise(() => undefined)
    }
    const sending = hand([prompt('a', { send })])
    await until(() => request)
    enqueue('a')
    await pause(5)
    expect(request.aborted).toBe(false)
    emit(notice, { inboxID: 'a' })
    expect(await outcome((await sending).delivered)).toBe(end)
    expect(request.aborted).toBe(true)
  })

  it('보일 내용이 없는 입력은 답변에 들어가도 알리지 않는다', async () => {
    const { delivered } = await hand([prompt('앞', { content: undefined })])
    expect(await delivered).toEqual(['앞'])
    await until(() => ended.mock.calls.length)
    expect(log()).not.toContain('inserted 앞')
    expect(log()).toContain('ended end_turn')
  })

  it('명령은 서버가 만든 번호로 알고, 앱의 다른 입력과 섞지 않는다', async () => {
    const command: OpenCodeInput = {
      content: [{ type: 'text', text: '/hey' }],
      send: (signal) =>
        server.client.session.command({ sessionID: S, name: 'hey', text: '' }, { signal })
    }
    const { delivered } = await hand([prompt('앞'), command])
    const ids = await delivered
    expect(ids[0]).toBe('앞')
    expect(ids[1]).toMatch(/^msg_/)
    expect(log().filter((line) => line.startsWith('inserted'))).toEqual(
      ids.map((id) => `inserted ${id}`)
    )
  })
})

describe('기다리던 입력', () => {
  it('승인을 거부해 멈춘 답변 뒤의 것은 빼고 다시 넣어 답하게 한다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') await run.ask('shell')
      run.text('ok')
    }
    await (
      await hand([prompt('첫째')])
    ).delivered
    const { delivered } = await hand([prompt('둘째')])
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    expect(await outcome(delivered)).toBe('답변')
    await until(() => ended.mock.calls.length === 2)
    expect(called('session.inbox.cancel')).toEqual(['session.inbox.cancel 둘째'])
    expect(called('session.prompt')).toEqual(
      ['첫째', '둘째', '둘째'].map((id) => `session.prompt ${id}`)
    )
    expect(log().filter((line) => /^(inserted|ended)/.test(line))).toEqual([
      'inserted 첫째',
      'ended end_turn',
      'inserted 둘째',
      'ended end_turn'
    ])
  })

  it.each([
    ['답변이 실패하면', true, 'session.execution.failed', { error: { type: 'provider.auth' } }],
    ['다른 실행이 성공하면', false, 'session.execution.succeeded', {}]
  ])('%s 서버가 이어서 답하므로 그대로 둔다', async (_name, answering, type, data) => {
    if (answering) emit('session.step.started', { ...M, model: MODEL })
    const { delivered } = await hand([accepted('질문')])
    enqueue('질문')
    emit(type, data)
    await pause(10)
    expect(called('session.inbox.cancel')).toEqual([])
    deliver('질문')
    expect(await outcome(delivered)).toBe('답변')
  })

  it('답변이 시작하지도 못했으면 돌려주고, 원문은 내보내지 않는다', async () => {
    server.session(S).agent = '없는 에이전트'
    const { delivered } = await hand([prompt('질문')])
    const error = await delivered.catch((error) => error)
    expect(acpPromptUnsent(error)).toBe('retry')
    expect(error.message).not.toContain('secret')
    expect(error.message).not.toContain('멈췄습니다')
    expect(called('session.inbox.cancel')).toEqual(['session.inbox.cancel 질문'])
    expect(log()).toEqual([])
  })

  it.each<[string, string, () => void]>([
    ['멈추면', '답변이 시작되기 전에 멈췄습니다.', () => void session.stop()],
    ['정책이 풀리면', '정책이 풀렸습니다.', () => release()]
  ])('%s 이유를 붙여 돌려주고 다시 보내지 않는다', async (_name, reason, act) => {
    server.reply = busy
    await (
      await hand([prompt('첫째')])
    ).delivered
    const { delivered } = await hand([prompt('둘째')])
    // 답변이 멈췄다는 이벤트가 먼저 온다
    server.before = async (name) => {
      if (name === 'session.inbox.cancel') await until(() => ended.mock.calls.length)
    }
    act()
    const error = await delivered.catch((error) => error)
    expect(acpPromptUnsent(error)).toBe('retry')
    expect(error.message).toBe(reason)
    await pause(20)
    expect(called('session.prompt')).toHaveLength(2)
  })

  it.each<[string, string, () => Promise<void>]>([
    [
      '멈추면',
      '답변이 시작되기 전에 멈췄습니다.',
      async () => {
        void session.stop()
      }
    ],
    [
      '정책이 풀리면',
      '정책이 풀렸습니다.',
      async () => {
        release()
        await until(() => called('session.interrupt').length)
      }
    ]
  ])('%s 시작 전 실패가 와도 원래 이유를 덮어쓰지 않는다', async (_name, reason, act) => {
    server.session(S).inbox.push({
      id: '질문',
      type: 'user',
      payload: { text: '질문' },
      delivery: 'queue'
    })
    const { delivered } = await hand([accepted('질문')])
    enqueue('질문')
    server.before = async (name) => {
      if (name === 'session.inbox.cancel') await until(() => ended.mock.calls.length)
    }
    await act()
    emit('session.execution.failed', { error: { type: 'provider.auth' } })
    const error = await delivered.catch((err) => err)
    expect(acpPromptUnsent(error)).toBe('retry')
    expect(error.message).toBe(reason)
  })

  it('명령은 앱의 다른 입력이나 이미 답한 입력의 번호를 쓰지 않는다', async () => {
    await hand([accepted('먼저')])
    deliver('먼저')
    const command = { ...accepted('/hey'), id: undefined }
    const { delivered } = await hand([accepted('앞'), command])
    // 넘겼다는 답이 이벤트보다 먼저 올 수 있다
    enqueue('앞')
    for (const id of ['먼저', '앞', 'msg_1'])
      server
        .session(S)
        .messages.push({ id, type: 'user', text: id, time: { created: server.now() } })
    server.reconnect()
    expect(await outcome(delivered)).toBe('답변')
    expect(await delivered).toEqual(['앞', 'msg_1'])
  })
})

describe('답변의 끝', () => {
  const start = (): void => {
    emit('session.execution.started')
    emit('session.step.started', { ...M, model: MODEL })
  }

  it.each([
    ['stop', 'end_turn'],
    ['length', 'max_tokens'],
    ['content-filter', 'refusal']
  ])('모델이 %s(으)로 끝냈으면 %s이다', (finish, reason) => {
    start()
    const tokens = { input: 1, output: 1, cache: { read: 0, write: 0 } }
    emit('session.step.ended', { ...M, finish, tokens, cost: 0 })
    emit('session.execution.succeeded')
    expect(log()).toEqual(['running', 'telemetry', `ended ${reason}`])
    expect(ended).toHaveBeenCalledOnce()
  })

  it('쓴 토큰을 모르면 사용량을 알리지 않는다', () => {
    start()
    emit('session.execution.succeeded')
    expect(log()).toEqual(['running', 'ended end_turn'])
  })

  it('사용자가 멈춘 것이 아닌 중단은 실패다', () => {
    start()
    emit('session.execution.interrupted', { reason: 'shutdown' })
    expect(log()).toEqual(['running', 'error', 'ended error'])
    expect(errors()[0].message).toContain('답변을 끝내지 못했습니다')
    // 승인 거부로 멈춘 것은 실패가 아니다
    start()
    emit('session.execution.interrupted', { reason: 'user' })
    expect(log().slice(3)).toEqual(['running', 'ended end_turn'])
  })

  it('실패는 물었던 입력과 마지막 메시지의 것으로 알리고, 원문은 내보내지 않는다', async () => {
    server.reply = (run) => {
      run.text('partial')
      throw { type: 'provider.auth', status: 401, message: 'secret' }
    }
    await (
      await hand([prompt('질문')])
    ).delivered
    await until(() => ended.mock.calls.length)
    const last = server.session(S).messages.findLast(({ type }) => type === 'assistant')!
    expect(errors()).toMatchObject([
      { responseInputIds: ['질문'], nativeMessageId: last.id, message: /인증/ }
    ])
    expect(outputs.at(-1)!.signals).toMatchObject([
      { kind: 'ended', stopReason: 'error', error: { message: expect.stringMatching(/인증/) } }
    ])
    expect(JSON.stringify(outputs)).not.toContain('secret')
  })

  it.each([
    ['session.execution.failed', { error: { type: 'provider.auth' } }],
    ['session.execution.interrupted', { reason: 'shutdown' }]
  ])('멈추는 중에 온 %s는 사용자가 멈춘 것이다', async (type, data) => {
    start()
    const stopping = session.stop()
    emit(type, data)
    await stopping
    expect(log()).toEqual(['running', 'turn.aborted', 'ended cancelled'])
  })

  it('들어간 입력도 모델 호출도 모르면 실패에 붙이지 않는다', async () => {
    await hand([accepted('질문')])
    deliver('질문')
    emit('session.execution.failed', { error: { type: 'provider.auth' } })
    expect(errors()[0]).toMatchObject({ responseInputIds: ['질문'] })
    expect(errors()[0]).not.toHaveProperty('nativeMessageId')
    outputs.length = 0
    emit('session.compaction.ended', { reason: 'manual' })
    emit('session.execution.failed', { error: { type: 'unknown' } })
    expect(log()).toEqual(['session.compacted'])
    emit('session.step.started', { ...M, model: MODEL })
    emit('session.execution.failed', { error: { type: 'provider.content-filter' } })
    expect(log().slice(1)).toEqual(['running', 'error', 'ended refusal'])
    expect(errors()[0]).not.toHaveProperty('responseInputIds')
    const ends = outputs
      .flatMap(({ signals = [] }) => signals)
      .filter(({ kind }) => kind === 'ended')
    expect(ends[0]).not.toHaveProperty('error')
  })

  it('자동 요약이 실패한 답변만 문맥 한도를 넘은 것이다', () => {
    const invalid = { error: { type: 'provider.invalid-request' } }
    for (const reason of ['auto', 'manual', undefined]) {
      start()
      if (reason) emit('session.compaction.failed', { reason })
      emit('session.execution.failed', invalid)
    }
    expect(errors().map(({ message }) => message.includes('컨텍스트 한도'))).toEqual([
      true,
      false,
      false
    ])
  })

  it('요약과 재시도를 알린다', () => {
    start()
    emit('session.retry.scheduled', { attempt: 2, error: { status: 429, message: 'secret' } })
    emit('session.compaction.ended', { reason: 'auto' })
    expect(retrying).toHaveBeenCalledExactlyOnceWith(2)
    expect(log()).toEqual(['running', 'update', 'session.compacted'])
    expect(JSON.stringify(outputs)).toContain('재시도 2')
    expect(JSON.stringify(outputs)).toContain('429')
    expect(JSON.stringify(outputs)).not.toContain('secret')
  })

  it('D18: 결과가 대기 중일 때 승인을 거부하면 앱의 설정을 빼고 다음 질문과 함께 보여 준다', async () => {
    const { entries } = server.session(S)
    await hand([accepted('첫째')], 'SESSION')
    deliver('첫째')
    const at = server.now()
    emit('session.execution.started', {}, at)
    emit('session.step.started', { ...M, model: MODEL }, at + 1)
    enqueue('auto_reject', 'synthetic')
    expect(entries.size).toBe(1)
    emit('session.execution.interrupted', { reason: 'user' }, at + 2)
    await until(() => !entries.size)
    expect(called('instructions.remove')).toHaveLength(1)

    emit('session.execution.started', {}, at + 3)
    deliver('auto_reject')
    emit('session.execution.succeeded', {}, at + 4)
    await until(() => log().includes('inserted auto_reject'))
    expect(log()).toContain('inserted auto_reject')
  })
})

describe('서버가 스스로 넣은 입력', () => {
  it('결과를 그대로 보이고, 실패한 작업의 원문은 감춘다', async () => {
    const result = (state: string, body: string): string =>
      `<background-result kind="subagent" state="${state}">\n${body}\n</background-result>`
    server.synthetic(S, result('completed', 'done'), { childID: 'child', state: 'completed' })
    await until(() => ended.mock.calls.length === 1)
    server.synthetic(S, result('error', 'secret\nsecret'), { childID: 'child', state: 'error' })
    await until(() => ended.mock.calls.length === 2)
    const inserted = outputs
      .flatMap(({ signals = [] }) => signals)
      .flatMap((signal) => (signal.kind === 'inserted' ? [signal] : []))
    expect(inserted.map(({ content }) => (content![0] as { text: string }).text)).toEqual([
      result('completed', 'done'),
      result('error', '하위 작업이 실패했습니다.')
    ])
    expect(inserted[0]).toMatchObject({
      nativeMessageId: inserted[0].messageId,
      origin: { kind: 'automatic' }
    })
    expect(log().slice(0, 2)).toEqual([`inserted ${inserted[0].messageId}`, 'running'])
  })
})

describe('하위 작업', () => {
  it('결과가 오면 앱의 작업 목록에서 내린다', async () => {
    background()
    spawn()
    const child = { id: 'child', kind: 'subagent', sessionID: S, childSessionID: 'child' } as const
    server.job({ ...child, status: 'running' })
    server.synthetic(S, '<결과>', { shellID: 'sh1', state: 'completed' })
    server.synthetic(S, '<결과>', { childID: 'child', state: 'error' })
    await until(() => ended.mock.calls.length)
    expect(log().filter((line) => line.startsWith('task'))).toEqual([
      'task started running',
      'task started running',
      'task notification completed',
      'task notification failed'
    ])
  })

  it('글과 도구를 그 작업의 것으로 알리고, 그 끝은 답변의 끝이 아니다', () => {
    spawn()
    server.emit('session.execution.started', { sessionID: 'child' })
    say('하위의 글')
    server.emit('session.execution.succeeded', { sessionID: 'child' })
    expect(log()).toEqual([
      'background.call progress',
      'tool c1',
      'background.call progress',
      '(하위) text 하위의 글',
      '(하위) message.completed'
    ])
    expect(ended).not.toHaveBeenCalled()
  })

  it('도는 작업에 이어서 지시한 호출은 그 작업을 가져가지 않고, 끝난 작업이면 가져간다', () => {
    const owner = (): unknown =>
      outputs
        .flatMap(({ events = [] }) => events)
        .findLast((event) => event.type === 'message.completed')?.['parentToolRunId' as never]
    spawn('c1')
    server.emit('session.execution.started', { sessionID: 'child' })
    spawn('c2')
    say('하나', 'cm1')
    expect(owner()).toBe('c1')
    server.emit('session.execution.succeeded', { sessionID: 'child' })
    spawn('c3')
    say('둘', 'cm2')
    expect(owner()).toBe('c3')
  })
})

describe('지시문', () => {
  it('하위 작업이 도는 동안 두고, 모두 끝나면 뺀다', async () => {
    const entries = server.session(S).entries
    server.reply = () => {
      spawn()
      server.emit('session.execution.started', { sessionID: 'child' })
    }
    await (
      await hand([prompt('질문')], 'SESSION')
    ).delivered
    await until(() => ended.mock.calls.length)
    await pause(20)
    expect([...entries]).toEqual([['orcinus-orca', 'SESSION']])
    server.emit('session.execution.succeeded', { sessionID: 'child' })
    await until(() => !entries.size)
    expect(called('instructions.remove')).toHaveLength(1)
  })

  it.each<[string, () => void, () => void]>([
    ['명령이 백그라운드에서 도는', background, () => server.job({ ...JOB, status: 'completed' })],
    [
      '서버가 넣은 결과가 기다리는',
      () => enqueue('auto', 'synthetic'),
      () => {
        deliver('auto')
        emit('session.execution.succeeded')
      }
    ]
  ])('%s 동안 둔다', async (_name, begin, finish) => {
    const { entries } = server.session(S)
    server.reply = begin
    await (
      await hand([prompt('질문')], 'SESSION')
    ).delivered
    await until(() => ended.mock.calls.length)
    await pause(20)
    expect(entries.size).toBe(1)
    finish()
    await until(() => !entries.size)
  })

  it('앞 답변이 끝나도 넘긴 입력이 기다리면 둔다', async () => {
    const { entries } = server.session(S)
    const { delivered } = await hand([accepted('다음')], 'SESSION')
    emit('session.execution.succeeded')
    await pause(20)
    expect(ended).toHaveBeenCalledTimes(1)
    expect(entries.size).toBe(1)
    deliver('다음')
    await delivered
    emit('session.execution.succeeded')
    await until(() => !entries.size)
  })

  it('넣은 것이 없으면 서버에 묻지 않는다', async () => {
    await (
      await hand([prompt('질문')])
    ).delivered
    await until(() => ended.mock.calls.length)
    await pause(20)
    expect(server.calls).toEqual(['session.prompt 질문'])
  })

  it('질문을 넘기는 동안에는 대화가 쉬어도 둔다', async () => {
    const { entries } = server.session(S)
    const restoring = Promise.withResolvers<void>()
    restore.mockReturnValueOnce(restoring.promise)
    const handing = hand([prompt('질문')], 'SESSION')
    await until(() => entries.size)
    emit('session.execution.succeeded')
    await pause(50)
    expect(entries.size).toBe(1)
    restoring.resolve()
    await (
      await handing
    ).delivered
    await until(() => !entries.size)
  })

  /** 답변이 끝났다. 지시문은 아직 있다. */
  const answered = async (): Promise<Map<string, unknown>> => {
    const { entries } = server.session(S)
    await (
      await hand([prompt('질문')], 'SESSION')
    ).delivered
    await until(() => ended.mock.calls.length)
    return entries
  }

  it('끝난 작업의 결과를 서버가 넣을 때까지 둔다', async () => {
    server.jobs.push({ ...JOB, status: 'completed' })
    const entries = await answered()
    await pause(50)
    expect(entries.size).toBe(1)
    server.jobs.length = 0
    await until(() => !entries.size)
  })

  it('끝난 답변이 서버의 목록에서 없어질 때까지 두고, 다른 대화는 기다리지 않는다', async () => {
    running('other')
    ended.mockImplementationOnce(() => void running(S))
    const entries = await answered()
    await pause(50)
    expect(entries.size).toBe(1)
    server.session(S).running = undefined
    await until(() => !entries.size)
  })

  it('묻는 사이에 결과가 답변을 깨워도 둔다', async () => {
    let asked = 0
    server.before = (name) => {
      if ((name !== 'job.list' && name !== 'session.active') || ++asked !== 2) return
      // 서버는 답변을 깨운 뒤에 그 작업을 뺀다
      running(S)
      server.jobs.length = 0
    }
    server.jobs.push({ ...JOB, status: 'completed' })
    const entries = await answered()
    await until(() => asked > 3)
    expect(entries.size).toBe(1)
    server.session(S).running = undefined
    await until(() => !entries.size)
  })

  it('묻는 사이에 일이 있었으면 그 답으로 빼지 않는다', async () => {
    const late = Promise.withResolvers<never[]>()
    const list = vi.spyOn(server.client.experimental.job, 'list')
    list.mockReturnValueOnce(late.promise as never)
    const entries = await answered()
    await until(() => list.mock.calls.length)
    const job = { ...JOB, status: 'completed' }
    server.jobs.push(job)
    server.emit('experimental.job.updated', { info: job })
    late.resolve([])
    await pause(50)
    expect(entries.size).toBe(1)
    server.jobs.length = 0
    await until(() => !entries.size)
  })

  it('묻는 사이에 새 답변이 시작했으면 빼지 않는다', async () => {
    const late = Promise.withResolvers<never[]>()
    const list = vi.spyOn(server.client.experimental.job, 'list')
    list.mockReturnValueOnce(late.promise as never)
    const entries = await answered()
    await until(() => list.mock.calls.length)
    emit('session.execution.started')
    late.resolve([])
    await pause(50)
    expect(entries.size).toBe(1)
    emit('session.execution.succeeded')
    await until(() => !entries.size)
  })

  it('묻지 못하면 두고 다시 묻는다', async () => {
    vi.spyOn(server.client.experimental.job, 'list').mockRejectedValueOnce(transport())
    const entries = await answered()
    await until(() => called('job.list').length)
    await until(() => !entries.size)
  })

  it('빼지 못해도 다음 질문은 받는다', async () => {
    const { entry } = server.client.experimental.session.instructions
    const remove = vi.spyOn(entry, 'remove').mockRejectedValueOnce(transport())
    await answered()
    await until(() => remove.mock.calls.length)
    await (
      await hand([prompt('둘째')], 'SESSION')
    ).delivered
    await until(() => !server.session(S).entries.size)
  })

  it('빼기의 답이 조금 늦으면 끊지 않고 기다린다. 다음 질문이 그 이름을 이어 쓴다', async () => {
    const removing = held()
    server.before = (name) => (name === 'instructions.remove' ? removing.promise : undefined)
    const entries = await answered()
    await until(() => called('instructions.remove').length)
    await pause(100)
    removing.resolve()
    await until(() => !entries.size)
    expect(called('instructions.remove')).toHaveLength(1)
    await hand([accepted('둘째')], 'SESSION')
    expect([...entries.keys()]).toEqual(['orcinus-orca'])
  })

  it('빼는 중에 온 질문은 기다리지 않고 다른 이름에 두고, 끝나면 함께 뺀다', async () => {
    const removing = held()
    server.before = (name) => (name === 'instructions.remove' ? removing.promise : undefined)
    const entries = await answered()
    await until(() => called('instructions.remove').length)
    await (
      await hand([prompt('둘째')], 'SESSION')
    ).delivered
    expect([...entries.values()]).toEqual(['SESSION', 'SESSION'])
    removing.resolve()
    await until(() => ended.mock.calls.length === 2 && !entries.size)
  })

  it('쉬는지 묻는 답이 없으면 그 물음을 끊고 다시 물어 뺀다', async () => {
    const silent = vi
      .spyOn(server.client.experimental.job, 'list')
      .mockReturnValueOnce(new Promise(() => undefined) as never)
    const entries = await answered()
    await until(() => !entries.size)
    expect(silent.mock.calls.length).toBeGreaterThan(1)
    expect(silent.mock.calls[0][1]?.signal?.aborted).toBe(true)
  })

  it('작업이 오래 돌면 점점 드물게 묻고, 끝났다고 알려 오면 곧 뺀다', async () => {
    vi.useFakeTimers()
    try {
      const { entries } = server.session(S)
      server.jobs.push({ ...JOB, status: 'running' })
      void hand([prompt('질문')], 'SESSION')
      await vi.advanceTimersByTimeAsync(10_000)
      expect(ended).toHaveBeenCalledOnce()
      expect(entries.size).toBe(1)
      expect(called('job.list').length).toBeLessThan(12)
      server.job({ ...JOB, status: 'completed' })
      await vi.advanceTimersByTimeAsync(100)
      expect(entries.size).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('서버가 끝나면 더 묻지 않는다', async () => {
    server.jobs.push({ ...JOB, status: 'running' })
    await answered()
    await until(() => called('job.list').length)
    server.end.abort(new Error('서버가 끝났다'))
    await session.end()
    const count = server.calls.length
    await pause(150)
    expect(server.calls).toHaveLength(count)
  })

  it('비정상 종료한 대화에 남은 것은 새 질문에 쓰지 않는다', async () => {
    const { entries } = server.session(S)
    entries.set('orcinus-orca', '옛 지시문')
    await resume()
    await (
      await hand([prompt('질문')])
    ).delivered
    expect(entries.size).toBe(0)
    const calls = server.calls.map((call) => call.split(' ')[0])
    expect(calls.indexOf('instructions.remove')).toBeLessThan(calls.indexOf('session.prompt'))
  })

  it.each([
    ['넣기', 'put', '새 지시문', '두고'],
    ['빼기', 'remove', '', '끊고']
  ] as const)(
    '%s에 답이 없어도 멈추면 바로 돌려주고, 다음 질문은 그 답을 기다리지 않는다',
    async (_name, method, instructions, fate) => {
      const entry = server.client.experimental.session.instructions.entry as unknown as Record<
        typeof method,
        (input: unknown, options?: { signal?: AbortSignal }) => Promise<unknown>
      >
      const { entries } = server.session(S)
      entries.set('orcinus-orca', '옛 지시문')
      await resume()
      const late = held()
      const sent = entry[method]
      const request = vi.spyOn(entry, method)
      const signals: (AbortSignal | undefined)[] = []
      request.mockImplementationOnce(async (input, options) => {
        signals.push(options?.signal)
        await late.promise
        return sent(input, options)
      })
      const first = hand([prompt('첫째')], instructions && '첫 지시문')
      await until(() => request.mock.calls.length)
      await session.stop()
      expect(await outcome(first)).toBe('retry')
      const answering: unknown[] = []
      server.reply = (run) => {
        answering.push(...entries.values())
        run.text('ok')
      }
      await (
        await hand([prompt('둘째')], instructions)
      ).delivered
      expect(answering).toEqual(instructions ? [instructions] : [])
      // 넣은 것은 들어간 것을 알아야 바로 뺀다
      expect(signals[0]?.aborted).toBe(fate === '끊고')
      late.resolve()
      await until(() => ended.mock.calls.length && !entries.size)
      expect(called('session.prompt')).toEqual(['session.prompt 둘째'])
    }
  )

  it('빼는 요청이 실패하면 쉬는 동안 다시 뺀다', async () => {
    const remove = vi
      .spyOn(server.client.experimental.session.instructions.entry, 'remove')
      .mockRejectedValueOnce(new Error('답이 없다'))
    vi.useFakeTimers()
    try {
      void hand([prompt('질문')], 'SESSION')
      await vi.advanceTimersByTimeAsync(500)
      expect(remove).toHaveBeenCalledOnce()
      expect(server.session(S).entries.size).toBe(1)
      await vi.advanceTimersByTimeAsync(2_000)
      expect(remove).toHaveBeenCalledTimes(2)
      expect(server.session(S).entries.size).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('앞 서버가 남긴 작업의 기록', () => {
  it.each(['running', 'completed'])(
    '%s이어도 대화를 열고 지시문을 빼고 닫는 것을 막지 않는다',
    async (status) => {
      const left = { ...JOB, status, time: { started: server.started - 1 } }
      server.jobs.push(left)
      await resume()
      const { entries } = server.session(S)
      await (
        await hand([prompt('질문')], 'SESSION')
      ).delivered
      await until(() => ended.mock.calls.length && !entries.size)
      await session.end()
      expect(called('job.cancel')).toEqual([])
      expect(server.jobs).toEqual([left])
    }
  )
})

describe('멈추기와 끝내기', () => {
  it('도는 답변도 넘긴 입력도 없으면 할 일이 없다', async () => {
    await session.stop()
    expect(server.calls).toEqual([])
  })

  it('끝났다는 이벤트를 받을 때까지 기다린다', async () => {
    emit('session.step.started', { ...M, model: MODEL })
    emit('session.execution.started')
    const done = vi.fn()
    const stopping = session.stop().then(done)
    await pause(80)
    expect(done).not.toHaveBeenCalled()
    emit('session.execution.interrupted', { reason: 'user' })
    await stopping
    expect(log()).toEqual(['running', 'turn.aborted', 'ended cancelled'])
  })

  it('서버가 받는 중인 입력은 받은 뒤에 뺀다', async () => {
    const receiving = Promise.withResolvers<void>()
    const handing = hand([prompt('질문', { send: () => receiving.promise })])
    await until(() => restore.mock.calls.length)
    await pause(0)
    const done = vi.fn()
    const stopping = session.stop().then(done)
    await pause(80)
    expect(done).not.toHaveBeenCalled()
    const item = { type: 'user' as const, payload: { text: '질문' }, delivery: 'queue' as const }
    server.session(S).inbox.push({ id: '질문', ...item })
    receiving.resolve()
    expect(await outcome((await handing).delivered)).toBe('retry')
    await stopping
    expect(server.session(S).inbox).toEqual([])
  })

  it('서버가 받는 중인 입력은 끝낼 때도 끊지 않고, 받은 뒤에 뺀다', async () => {
    const receiving = held()
    let signal: AbortSignal | undefined
    const send = (given: AbortSignal): Promise<void> => {
      signal = given
      return receiving.promise
    }
    const handing = hand([prompt('질문', { send })])
    await until(() => signal)
    const ending = session.end()
    expect(await outcome((await handing).delivered)).toBe('failed')
    await pause(80)
    expect(signal!.aborted).toBe(false)
    const item = { type: 'user' as const, payload: { text: '질문' }, delivery: 'queue' as const }
    server.session(S).inbox.push({ id: '질문', ...item })
    receiving.resolve()
    await ending
    expect(server.session(S).inbox).toEqual([])
  })

  it.each([
    ['답변에 들어갔다고', () => deliver('질문'), '답변'],
    ['빠졌다고', () => emit('session.inbox.cancelled', { inboxID: '질문' }), 'retry']
  ])('입력이 %s 알려 오면 요청에 답이 없어도 받은 것으로 본다', async (_name, notice, end) => {
    const handing = hand([prompt('질문', { send: () => new Promise(() => undefined) })])
    await pause(5)
    notice()
    expect(await outcome((await handing).delivered)).toBe(end)
    emit('session.execution.succeeded')
    // 멈출 것도 기다릴 것도 없다
    server.calls.length = 0
    await session.stop()
    expect(server.calls).not.toContain('session.active')
  })

  it('서버가 받았는지 모르는 입력은 멈추면 5초 뒤에 끝난다', async () => {
    const send = vi.fn<(signal: AbortSignal) => Promise<unknown>>(
      () => new Promise(() => undefined)
    )
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    try {
      const handing = hand([prompt('질문', { send })])
      await vi.advanceTimersByTimeAsync(0)
      void session.stop()
      await vi.advanceTimersByTimeAsync(4_900)
      expect(failed).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(200)
      expect(failed).toHaveBeenCalledOnce()
      expect(await outcome((await handing).delivered)).toBe('failed')
      expect(send.mock.calls[0][0].aborted).toBe(true)
      // 이미 기다렸으므로 끝낼 때 또 기다리지 않는다
      const ending = session.end()
      await vi.advanceTimersByTimeAsync(100)
      await ending
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([
    ['멈출', () => session.stop(), 'session.active'],
    ['끝낼', () => session.end(), 'session.inbox.list']
  ])('%s 때 확인이 한 번 실패해도 넘기던 입력까지 멈춘다', async (_name, stop, check) => {
    server.reply = busy
    const receiving = held()
    const refused: string[] = []
    server.before = (name) => {
      if (name === 'session.prompt') return receiving.promise
      if (name !== check || refused.push(name) > 1) return undefined
      throw transport()
    }
    const handing = hand([prompt('질문')])
    await until(() => called('session.prompt').length)
    const stopping = stop()
    await pause(50)
    receiving.resolve()
    await stopping
    await (await handing).delivered.catch(() => undefined)
    expect(refused.length).toBeGreaterThan(1)
    expect(failed).not.toHaveBeenCalled()
    expect(server.session(S).inbox).toEqual([])
    expect(server.session(S).running).toBeUndefined()
  })

  it.each([
    ['멈춘 것을 확인하지 못하면', 'job.list', 1],
    ['넣은 답이 오지 않으면', 'instructions.put', 0],
    ['빼는 답이 오지 않으면', 'instructions.remove', 1]
  ])('끝낼 때 %s 5초 뒤에 그대로 끝낸다', async (_name, silent, left) => {
    server.before = (name) => (name === silent ? new Promise<never>(() => undefined) : undefined)
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    try {
      const handing = outcome(hand([accepted('질문')], '지시문'))
      await vi.advanceTimersByTimeAsync(0)
      const failure = vi.fn()
      const ending = session.end().catch(failure)
      await vi.advanceTimersByTimeAsync(4_900)
      expect(failure).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(200)
      await ending
      expect(failure).toHaveBeenCalledOnce()
      // 멈추지 못한 답변이 있으면 거기에 쓰이도록 둔다
      expect(server.session(S).entries.size).toBe(left)
      await handing
    } finally {
      vi.useRealTimers()
    }
  })

  it('다 멈춘 것을 확인하면 바로 끝나, 곧바로 이어진 답변의 승인을 묻는다', async () => {
    server.reply = busy
    await (
      await hand([prompt('질문')])
    ).delivered
    // 확인하는 간격보다 짧은 시간을 재므로 PC의 타이머에 기대지 않는다
    vi.useFakeTimers()
    try {
      let checks = 0
      server.before = (name) => {
        if (name === 'session.active' && !server.session(S).running && (checks += 1) === 3)
          setTimeout(() => {
            emit('session.execution.started')
            emit('permission.asked', { id: 'p1', action: 'shell', resources: [] })
          }, 4)
      }
      void session.stop()
      await vi.advanceTimersByTimeAsync(1_000)
      expect(checks).toBe(3)
      expect(ask).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })

  it('멈추는 사이에 서버가 끝나면 멈추지 못한 것으로 보지 않는다', async () => {
    server.reply = busy
    await (
      await hand([prompt('질문')])
    ).delivered
    server.before = (name) =>
      name === 'session.active' ? new Promise<never>(() => undefined) : undefined
    const stopping = session.stop()
    await until(() => called('session.active').length)
    server.end.abort(new Error('서버가 끝났다'))
    await stopping
    expect(failed).not.toHaveBeenCalled()
  })

  it.each([
    ['멈추라고 해도 돌고 있으면', ''],
    ['물을 때마다 실패하면', 'session.active']
  ])('%s 5초 뒤에 세션을 더 쓰지 않는다', async (_name, refused) => {
    vi.useFakeTimers()
    try {
      server.before = (name) => {
        if (name === refused) throw transport()
      }
      server.session(S).running = new AbortController()
      emit('session.execution.started')
      emit('session.step.started', { ...M, model: MODEL })
      void session.stop()
      await vi.advanceTimersByTimeAsync(4_900)
      expect(failed).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(200)
      expect(failed).toHaveBeenCalledOnce()
      expect(errors()).toMatchObject([{ message: 'OpenCode가 답변을 멈추지 않았습니다.' }])
    } finally {
      vi.useRealTimers()
    }
  })

  it('멈추는 중에 온 질문은 다 멈춘 뒤에 넘긴다', async () => {
    server.reply = busy
    await (
      await hand([prompt('첫째')])
    ).delivered
    const stopping = session.stop()
    server.reply = (run) => run.text('second')
    const { delivered } = await hand([prompt('둘째')])
    await delivered
    await stopping
    await until(() => ended.mock.calls.length === 2)
    const calls = server.calls.map((call) => call.split(' ')[0])
    expect(calls.lastIndexOf('session.interrupt')).toBeLessThan(calls.lastIndexOf('session.prompt'))
    expect(log().filter((line) => /^(inserted|ended)/.test(line))).toEqual([
      'inserted 첫째',
      'ended cancelled',
      'inserted 둘째',
      'ended end_turn'
    ])
  })

  it('멈출 때 하위 작업은 두고, 끝낼 때는 손자 작업까지 모두 멈춘다', async () => {
    server.reply = busy
    await (
      await hand([prompt('질문')])
    ).delivered
    const child = running('child')
    const grandchild = running('grandchild')
    const unrelated = running('unrelated')
    const job = { kind: 'subagent' as const, sessionID: S, status: 'running' }
    server.jobs.push({ ...job, id: 'child', childSessionID: 'child' })
    server.jobs.push({ ...job, id: 'grandchild', sessionID: 'child', childSessionID: 'grandchild' })
    // 서버가 넣은 결과도 두고 온다. 다음 답변이 읽는다.
    const item = {
      type: 'synthetic' as const,
      payload: { text: '결과' },
      delivery: 'queue' as const
    }
    server.session(S).inbox.push({ id: 'auto', ...item })
    spawn()
    await session.stop()
    expect([child.aborted, grandchild.aborted]).toEqual([false, false])
    expect([...called('job'), ...called('session.inbox')]).toEqual([])
    // 멈춘 작업이 남긴 결과로 다시 돌 수 있다
    let again: AbortSignal | undefined
    grandchild.addEventListener('abort', () => (again = running('grandchild')))
    // 하위 작업의 답변은 작업 없이도 다시 돌 수 있다
    server.jobs.length = 0
    server.jobs.push({ ...job, id: 'grandchild', sessionID: 'child', childSessionID: 'grandchild' })
    await session.end()
    expect([child.aborted, grandchild.aborted, again?.aborted]).toEqual([true, true, true])
    expect(unrelated.aborted).toBe(false)
    expect(server.jobs).toEqual([])
    expect(server.inputs.find(({ name }) => name === 'job.list')).toMatchObject({
      sessionID: S,
      descendants: true
    })
  })

  it('쓰던 대화를 열면 남은 답변과 입력을 한 번 버린다', async () => {
    const left = { type: 'user' as const, payload: { text: '남은 입력' } }
    server.session(S).inbox.push({ id: 'left', ...left, delivery: 'queue' })
    await resume()
    expect(server.session(S).inbox).toEqual([])
    expect(called('session.inbox.cancel')).toEqual(['session.inbox.cancel left'])
    expect(log()).toEqual([])
    expect(failed).not.toHaveBeenCalled()
    const count = server.calls.length
    await session.resume(new AbortController().signal)
    expect(server.calls).toHaveLength(count)
  })

  it('끝낸 뒤에는 알리지 않고, 넘긴 입력은 다시 보내지 않게 한다', async () => {
    server.reply = busy
    await (
      await hand([prompt('첫째')])
    ).delivered
    const { delivered } = await hand([prompt('둘째')])
    const count = outputs.length
    const ending = session.end()
    expect(await outcome(delivered)).toBe('failed')
    await ending
    emit('session.step.started', { ...M, model: MODEL })
    expect(outputs).toHaveLength(count)
    // 끝낸 세션의 실패는 다시 알리지 않는다
    session.fail(new Error('늦은 실패'))
    expect(failed).not.toHaveBeenCalled()
  })

  it('끝내는 동안 답변에 들어간 입력은 더 기다리지 않고, 다시 읽지도 않는다', async () => {
    const { delivered } = await hand([accepted('질문')])
    const ending = session.end()
    expect(await outcome(delivered)).toBe('failed')
    server.reconnect()
    await until(() => called('session.inbox.cancel').length)
    deliver('질문')
    await ending
    expect(called('message.list')).toEqual([])
  })

  it('서버가 끝나면 답변의 실패로 한 번 알린다', async () => {
    server.reply = busy
    await (
      await hand([prompt('질문')])
    ).delivered
    session.fail(new Error('서버가 끝났습니다.'))
    session.fail(new Error('또'))
    expect(errors()).toMatchObject([{ message: '서버가 끝났습니다.' }])
    expect(log().at(-1)).toBe('ended error')
    expect(failed).toHaveBeenCalledOnce()
  })
})

describe('작업 하나만 멈추기', () => {
  /** 명령을 백그라운드에서 돌리며 멈출 때까지 도는 하위 작업 둘 */
  const launch = async (ending = async (): Promise<void> => undefined): Promise<string> => {
    let one = ''
    server.reply = async (run) => {
      if (run.sessionID === S) {
        // 멈춘 작업의 결과를 받고 또 띄우지는 않는다
        if (run.texts[0] !== '질문') return
        one = run.delegate('하나')
        return void run.delegate('둘')
      }
      run.background(`${run.sessionID}의 명령`)
      await run.until(new Promise(() => undefined)).finally(ending)
    }
    await (
      await hand([prompt('질문')])
    ).delivered
    await until(() => server.jobs.length === 4 && ended.mock.calls.length)
    server.calls.length = 0
    return one
  }
  const stops = (): string[] =>
    server.calls.filter((call) => /^(job.cancel|session.interrupt)/.test(call))
  const left = (): string[] => server.jobs.map(({ id }) => id).sort()

  it('시작한 명령이 늦게 멈춰도 그 뒤에 멈추고, 다른 하위 작업은 둔다', async () => {
    const child = await launch()
    const running: string[][] = []
    server.before = async (name) => {
      if (name === 'job.cancel') await pause(20)
      if (name === 'session.interrupt') running.push(left())
    }
    await session.stopChild(child)
    expect(running).toEqual([['둘', '둘의 명령', '하나']])
    expect(stops()).toEqual(['job.cancel 하나의 명령', 'session.interrupt 하나'])
    expect(left()).toEqual(['둘', '둘의 명령'])
    expect(server.inputs.findLast(({ name }) => name === 'job.cancel')).toMatchObject({
      quiet: true
    })
  })

  it('답변이 늦게 끝나면 끝날 때까지 기다린다', async () => {
    const child = await launch(() => pause(150))
    await session.stopChild(child)
    expect(server.session('하나').running).toBeUndefined()
  })

  it('명령이 멈추지 않으면 다시 멈춘다', async () => {
    const child = await launch()
    let refused = 5
    server.before = (name) => {
      if (name === 'job.cancel' && refused-- > 0) throw refusal('Busy')
    }
    await session.stopChild(child)
    expect(left()).toEqual(['둘', '둘의 명령'])
  })

  it('서버가 거절하면 그 요청만 실패한다', async () => {
    const child = await launch()
    server.before = (name) => {
      if (name === 'session.interrupt') throw refusal('Busy')
    }
    await expect(session.stopChild(child)).rejects.toMatchObject({ _tag: 'Busy' })
    expect(failed).not.toHaveBeenCalled()
    server.before = undefined
  })

  it('모르는 하위 작업이면 서버에 묻지 않는다', async () => {
    await launch()
    await session.stopChild('없는')
    expect(server.calls).toEqual([])
  })
})

describe('정책이 풀렸다', () => {
  it('쉬는 중이면 두고, 답변 중이면 멈춘 뒤 이유를 알리고, 다음 질문은 받는다', async () => {
    release()
    await until(() => released)
    await pause(20)
    expect(called('session.interrupt')).toEqual([])
    server.reply = busy
    await (
      await hand([prompt('첫째')])
    ).delivered
    spawn()
    release()
    await until(() => ended.mock.calls.length)
    expect(errors()).toMatchObject([{ message: '정책이 풀렸습니다.' }])
    // 남은 것을 세기 전에 하위 작업까지 먼저 멈춘다
    const calls = server.calls.slice(server.calls.indexOf('session.prompt 첫째') + 1)
    expect(calls.slice(0, 2)).toEqual(['session.interrupt ses', 'session.interrupt child'])
    server.reply = (run) => run.text('second')
    await (
      await hand([prompt('둘째')])
    ).delivered
    await until(() => ended.mock.calls.length === 2)
    expect(log().at(-1)).toBe('ended end_turn')
  })

  it('답변이 끝났어도 백그라운드 명령이 돌고 있으면 쉬는 것이 아니므로 바로 멈춘다', async () => {
    server.reply = () => background()
    await (
      await hand([prompt('질문')])
    ).delivered
    await until(() => ended.mock.calls.length)
    release()
    await until(() => called('job.cancel').length)
  })

  it('멈추는 사이에 온 이벤트마다 다시 멈추지 않는다', async () => {
    server.reply = busy
    await (
      await hand([prompt('질문')])
    ).delivered
    const interrupting = held()
    server.before = (name) => (name === 'session.interrupt' ? interrupting.promise : undefined)
    release()
    await until(() => called('session.interrupt').length === 2)
    for (let step = 0; step < 3; step += 1) emit('session.step.started', { ...M, model: MODEL })
    await pause(20)
    expect(called('session.interrupt')).toHaveLength(2)
    interrupting.resolve()
    await until(() => ended.mock.calls.length)
  })

  it('세션을 끝내는 중이면 또 멈추지 않는다', async () => {
    const reading = held()
    server.before = (name) => (name === 'session.active' ? reading.promise : undefined)
    const item = { type: 'user' as const, payload: { text: '질문' }, delivery: 'queue' as const }
    server.session(S).inbox.push({ id: '질문', ...item })
    await hand([accepted('질문')])
    server.reconnect()
    await until(() => called('session.active').length)
    released = new Error('정책이 풀렸습니다.')
    const ending = session.end()
    reading.resolve()
    await ending
    expect(called('session.interrupt')).toEqual([])
  })
})

describe('쉬는 동안 정책이 풀렸다', () => {
  beforeEach(async () => {
    await (
      await hand([prompt('첫째')])
    ).delivered
    await until(() => ended.mock.calls.length)
    release()
    await until(() => released)
  })

  it('두었다가 서버가 스스로 답변을 이어 가려 하면 멈춘다', async () => {
    await pause(20)
    expect(called('session.interrupt')).toEqual([])
    const signal = running(S)
    emit('session.execution.started')
    await until(() => signal.aborted)
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => ended.mock.calls.length === 2)
  })

  it('되돌린 뒤에 넘긴 질문은 멈추지 않는다', async () => {
    await (
      await hand([prompt('둘째')])
    ).delivered
    await until(() => ended.mock.calls.length === 2)
    expect(log().at(-1)).toBe('ended end_turn')
    expect(called('session.interrupt')).toEqual([])
  })

  it('되돌리는 중인 질문은 쉬는 것으로 보고 멈추지 않는다', async () => {
    const restoring = held()
    restore.mockImplementationOnce(async () => {
      await restoring.promise
      released = undefined
    })
    const handing = hand([prompt('둘째')], 'SESSION')
    await until(() => restore.mock.calls.length === 2)
    release()
    await until(() => check.mock.calls.length === 2)
    await pause(20)
    restoring.resolve()
    expect(await outcome((await handing).delivered)).toBe('답변')
    expect(called('session.interrupt')).toEqual([])
  })
})

describe('정책을 확인한다', () => {
  it('답이 없어도 다음 질문을 넘기고, 설정이 바뀔 때마다 다시 본다', async () => {
    check.mockReturnValue(new Promise(() => undefined))
    for (let edit = 0; edit < 3; edit += 1) emit('config.updated')
    await (
      await hand([prompt('질문')])
    ).delivered
    expect(check).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['다 멈춘 뒤에', Infinity],
    ['답변이 멈췄어도, 먼저 보낸 멈춤의 답까지 온 뒤에', 1]
  ])('풀려서 멈추는 중에 온 질문은 %s 넘긴다', async (_name, late) => {
    server.reply = busy
    await (
      await hand([prompt('첫째')])
    ).delivered
    const interrupting = held()
    let asked = 0
    server.before = (name) =>
      name === 'session.interrupt' && (asked += 1) <= late ? interrupting.promise : undefined
    release()
    await until(() => (late === 1 ? ended.mock.calls.length : asked))
    server.reply = (run) => run.text('second')
    const handing = hand([prompt('둘째')])
    // 멈춤 한 번과, 남은 것이 없음을 이어서 세 번 본 것
    if (late === 1) await until(() => called('session.active').length >= 4)
    await pause(30)
    expect(called('session.prompt')).toEqual(['session.prompt 첫째'])
    interrupting.resolve()
    expect(await outcome((await handing).delivered)).toBe('답변')
    await until(() => ended.mock.calls.length === 2)
    expect(log().at(-1)).toBe('ended end_turn')
  })
})

describe('끊긴 뒤 다시 읽기', () => {
  it('끊긴 사이에 들어간 입력과 요약을 한 번씩 잇는다', async () => {
    const from = server.now() + 1
    const at = (offset: number): { created: number } => ({ created: from + offset })
    const sum = { type: 'compaction', status: 'completed', reason: 'auto' }
    const { messages } = server.session(S)
    // 끊기기 전에 알린 요약도 다시 읽힌다
    emit('session.compaction.started', { reason: 'auto' }, from)
    emit('session.compaction.ended', { reason: 'auto' })
    server.disconnect()
    messages.push(
      { id: 'sum0', ...sum, time: at(0) },
      { id: '질문', type: 'user', text: '질문', time: at(1) },
      { id: 'sum1', ...sum, time: at(2) },
      { id: 'auto', type: 'synthetic', text: '<결과>', time: at(3) },
      { id: 'other', type: 'shell', status: 'completed', time: at(4) },
      { id: 'sum2', ...sum, status: 'running', time: at(5) }
    )
    const { delivered } = await hand([accepted('질문')])
    server.reconnect()
    expect(await delivered).toEqual(['질문'])
    await until(() => called('job.list').length)
    const expected = [
      'session.compacted',
      'inserted 질문',
      'running',
      'session.compacted',
      'inserted auto',
      'running'
    ]
    expect(log()).toEqual(expected)
    emit('session.compaction.ended', { reason: 'auto' })
    Object.assign(messages.at(-1)!, { status: 'completed' })
    server.reconnect()
    await until(() => called('job.list').length === 2)
    expect(log()).toEqual([...expected, 'session.compacted'])
  })

  it('끊긴 사이에 서버가 넣은 결과가 기다리고 있으면, 답변에 들어갈 때 보인다', async () => {
    server.disconnect()
    const payload = { text: '<결과>' }
    server.session(S).inbox.push({ id: 'auto', type: 'synthetic', payload, delivery: 'queue' })
    server.reconnect()
    await until(() => called('job.list').length)
    expect(log()).toEqual([])
    deliver('auto')
    await until(() => log().length)
    expect(log()).toEqual(['inserted auto', 'running'])
  })

  it('비정상 종료로 끝이 적히지 않은 앞 답변은 읽지 않는다', async () => {
    const time = { created: Date.now() - 1_000 }
    server.session(S).messages.push({ id: 'old', type: 'synthetic', text: '옛것', time })
    server.reconnect()
    await until(() => called('job.list').length)
    expect(log()).toEqual([])
  })

  it('대기 목록에 남은 입력은 그대로 기다리고, 어디에도 없는 입력은 돌려준다', async () => {
    server.disconnect()
    const lost = await hand([prompt('없음', { send: async () => undefined })])
    const kept = await hand([prompt('남음', { send: async () => undefined })])
    const item = { type: 'user' as const, payload: { text: '남음' }, delivery: 'queue' as const }
    server.session(S).inbox.push({ id: '남음', ...item })
    server.reconnect()
    expect(await outcome(lost.delivered)).toBe('retry')
    emit('session.inbox.delivered', { inboxID: '남음' })
    expect(await outcome(kept.delivered)).toBe('답변')
  })

  it('앞 답변의 끝까지만, 여러 쪽이면 이어서 읽는다', async () => {
    const list = vi.fn()
    const time = 4_000_000_000_000
    const message = (id: string, created: number, extra: object = {}): object => ({
      id,
      type: 'synthetic',
      text: id,
      time: { created },
      ...extra
    })
    const idle = { type: 'idle', outcome: 'succeeded' }
    list.mockResolvedValue({ data: [], cursor: {} })
    list
      .mockResolvedValueOnce({
        data: [message('나', time + 3), message('가', time + 1)],
        cursor: { next: 'more' }
      })
      .mockResolvedValueOnce({
        data: [message('같은 때', time), message('앞의 끝', time, idle), message('옛것', time - 1)],
        cursor: { next: 'never' }
      })
    await session.end()
    outputs = []
    await open({ message: { ...server.client.message, list } } as Partial<OpenCodeClient>)
    // 앞 답변이 `time`에 끝났다
    emit('session.execution.succeeded', {}, time)
    server.reconnect()
    await until(() => called('job.list').length)
    expect(log()).toEqual(['같은 때', '가', '나'].flatMap((id) => [`inserted ${id}`, 'running']))
    expect(list.mock.calls.map(([input]) => input)).toEqual([
      { sessionID: S, limit: 200, order: 'desc' },
      { sessionID: S, limit: 200, cursor: 'more' }
    ])
  })

  it('끊긴 사이에 끝난 답변들을 차례로 끝낸다', async () => {
    const created = (): { created: number } => ({ created: server.now() })
    const turn = (id: string, outcome: string): never[] =>
      [
        { id, type: 'synthetic', text: id, time: created() },
        { id: `${id}-끝`, type: 'idle', outcome, time: created() }
      ] as never[]
    server.disconnect()
    server.session(S).messages.push(...turn('하나', 'succeeded'), ...turn('둘', 'interrupted'))
    server.reconnect()
    await until(() => ended.mock.calls.length === 2)
    expect(log()).toEqual([
      'inserted 하나',
      'running',
      'ended end_turn',
      'inserted 둘',
      'running',
      'ended end_turn'
    ])
  })

  it('끊긴 사이에 시작한 하위 작업도 찾아 글과 요청과 작업을 맞춘다', async () => {
    server.disconnect()
    const created = server.now()
    const time = { created: created + 1, ran: created + 1 }
    const state = { status: 'running', input: {}, metadata: { sessionID: 'child' } }
    const call = { type: 'tool', id: 'c1', name: 'subagent', state, time }
    server.session(S).messages.push({ ...message('m1', created), content: [call] })
    const sum = { id: 'sum', type: 'compaction', status: 'completed', reason: 'auto' }
    const text = { type: 'text', text: '하위의 글' }
    server
      .session('child')
      .messages.push(
        { ...sum, time: { created: created + 2 } },
        { ...message('cm1', created + 3), content: [text] }
      )
    server.permissions.push({
      id: 'p1',
      sessionID: 'child',
      action: 'shell',
      resources: [],
      source: { type: 'tool', id: 'x' }
    })
    server.jobs.push({
      id: 'child',
      kind: 'subagent',
      sessionID: S,
      childSessionID: 'child',
      status: 'running',
      description: '맡긴 일'
    })
    running('child')
    server.reconnect()
    await until(() => ask.mock.calls.length)
    expect(ask.mock.calls[0][1]).toEqual({ child: 'c1', toolCallId: 'child:x' })
    await until(() => log().includes('task started running'))
    // 하위 작업의 요약은 대화의 것으로 보이지 않는다
    expect(log().filter((line) => !line.startsWith('background'))).toEqual([
      'tool c1',
      '(하위) text 하위의 글',
      '(하위) message.completed',
      'task started running'
    ])
    // 도는 하위 작업이 있으므로 새로 넣은 지시문도 남아 있어야 한다
    await until(() => called('session.active').length)
    await hand([prompt('질문')], 'SESSION').then(({ delivered }) => delivered)
    await until(() => ended.mock.calls.length)
    server.job({ ...server.jobs[0], status: 'completed' })
    await pause(20)
    expect(server.session(S).entries.size).toBe(1)
  })

  it('이미 들어간 자동 결과의 enqueued는 다시 담지 않고, 슬래시 명령은 번호를 잇는다', async () => {
    const cmd = await hand(
      [{ content: [{ type: 'text', text: '/hey go' }], send: async () => undefined }],
      'SESSION'
    )
    const at = server.now()
    emit(
      'session.inbox.enqueued',
      { inboxID: 'cmd_1', item: { type: 'user', payload: { text: '/hey go' }, delivery: 'queue' } },
      at
    )
    emit(
      'session.inbox.enqueued',
      {
        inboxID: 'auto',
        item: { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'steer' }
      },
      at + 1
    )
    emit('session.inbox.delivered', { inboxID: 'auto' }, at + 2)
    // 이미 들어간 auto의 enqueued가 같은 답변 중에 다시 도착해도 received에 남지 않아야 한다
    emit(
      'session.inbox.enqueued',
      {
        inboxID: 'auto',
        item: { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'steer' }
      },
      at + 3
    )
    emit('session.inbox.delivered', { inboxID: 'cmd_1' }, at + 4)
    expect(await cmd.delivered).toEqual(['cmd_1'])
    emit('session.execution.succeeded', {}, at + 5)
    await until(() => server.session(S).entries.size === 0)
    expect(server.session(S).entries.size).toBe(0)
  })
})

describe('다시 읽는 요청에 답이 없다', () => {
  /** 다음에 오는 `name`에는 답하지 않는다. */
  const silence = async (name: string): Promise<void> => {
    let silent = false
    server.before = (call) => {
      if (call !== name || silent) return undefined
      silent = true
      return new Promise<never>(() => undefined)
    }
    server.reconnect()
    await until(() => silent)
  }
  const READS = [
    'session.inbox.list',
    'message.list',
    'permission.list',
    'session.form.list',
    'job.list',
    'session.active'
  ]

  it.each(READS)('%s: 멈추면 다시 물어 멈춘 것을 안다', async (name) => {
    server.reply = busy
    await (
      await hand([prompt('첫째')])
    ).delivered
    await silence(name)
    await session.stop()
    await until(() => ended.mock.calls.length)
    expect(log().at(-1)).toBe('ended cancelled')
    expect(failed).not.toHaveBeenCalled()
  })

  it.each(READS)('%s: 다음 질문이 오면 다시 묻고 답까지 잇는다', async (name) => {
    await silence(name)
    await (
      await hand([prompt('질문')])
    ).delivered
    await until(() => ended.mock.calls.length)
    expect(log().at(-1)).toBe('ended end_turn')
  })

  it('서버가 거절하면 다시 묻지 않고 세션을 더 쓰지 않는다', async () => {
    vi.spyOn(server.client.session.inbox, 'list').mockRejectedValueOnce(transport())
    server.reconnect()
    await until(() => failed.mock.calls.length)
  })

  it('답이 오면 그사이에 온 이벤트를 다룬다', async () => {
    const reading = held()
    server.before = (name) => (name === 'message.list' ? reading.promise : undefined)
    server.reconnect()
    await until(() => called('message.list').length)
    emit('permission.asked', { id: 'p1', action: 'shell', resources: [] })
    await pause(50)
    expect(ask).not.toHaveBeenCalled()
    reading.resolve()
    await until(() => ask.mock.calls.length)
  })
})

describe('받았는지 모르는 입력은 다시 읽은 것에 없어도 돌려주지 않는다', () => {
  let receiving: PromiseWithResolvers<void>
  const inbox = { type: 'user' as const, payload: { text: '질문' }, delivery: 'queue' as const }
  const handing = async (): Promise<Promise<unknown>> => {
    receiving = held()
    const work = hand([prompt('질문', { send: () => receiving.promise })])
    await until(() => restore.mock.calls.length)
    await pause(0)
    server.reconnect()
    await until(() => called('session.active').length)
    await pause(20)
    return work.then(({ delivered }) => outcome(delivered))
  }

  it('받았다는 답이 온 뒤에 들어가면 답변이다', async () => {
    const end = handing()
    await until(() => called('session.active').length)
    server.session(S).inbox.push({ id: '질문', ...inbox })
    enqueue('질문')
    receiving.resolve()
    deliver('질문')
    expect(await end).toBe('답변')
  })

  it('대기 목록에 들어간 것을 알면 답이 없어도, 다시 읽은 것에 없을 때 돌려준다', async () => {
    const handing = hand([prompt('질문', { send: () => new Promise(() => undefined) })])
    await pause(5)
    enqueue('질문')
    server.reconnect()
    expect(await outcome((await handing).delivered)).toBe('retry')
  })

  it('받았다는 답이 온 뒤에도 없으면 다시 읽고 돌려준다', async () => {
    const end = handing()
    await until(() => called('session.active').length)
    const reads = called('session.inbox.list').length
    receiving.resolve()
    expect(await end).toBe('retry')
    expect(called('session.inbox.list').length).toBeGreaterThan(reads)
  })
})

describe('verify 1 회귀 (D1~D3)', () => {
  const commandInput = (text = '다음'): OpenCodeInput => ({
    content: [{ type: 'text', text: `/hey ${text}` }],
    send: (signal) => server.client.session.command({ sessionID: S, name: 'hey', text }, { signal })
  })

  it('D1: 거부 뒤 기다리던 슬래시 명령은 새 번호로 이어져 끝나고 지시문도 빠진다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') await run.ask('shell')
      run.text('ok')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([commandInput('다음')], 'SESSION')
    await until(() => called('session.command').length === 1)
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    const [secondId] = await delivered
    await until(() => ended.mock.calls.length === 2)
    const cancel = called('session.inbox.cancel')
    expect(cancel).toHaveLength(1)
    expect(secondId).toMatch(/^msg_/)
    expect(`session.inbox.cancel ${secondId}`).not.toBe(cancel[0])
    expect(called('session.command')).toHaveLength(2)
    await until(() => server.session(S).entries.size === 0)
  })

  it('D1: 앞 입력과 슬래시 명령 묶음이 거부 뒤 다시 넣어져도 둘 다 끝나고 지시문이 빠진다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') await run.ask('shell')
      run.text('ok')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const prelude = prompt('앞', {
      send: (signal) =>
        server.client.session.prompt(
          { sessionID: S, id: '앞', text: '앞', delivery: 'steer', resume: false },
          { signal }
        )
    })
    const cmd: OpenCodeInput = {
      content: [{ type: 'text', text: '/hey 둘' }],
      send: (signal) =>
        server.client.session.command(
          { sessionID: S, name: 'hey', text: '둘', delivery: 'steer' },
          { signal }
        )
    }
    const { delivered } = await hand([prelude, cmd], 'SESSION')
    await until(() => called('session.command').length === 1)
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    const [firstId, secondId] = await delivered
    await until(() => ended.mock.calls.length === 2)
    expect(firstId).toBe('앞')
    expect(secondId).toMatch(/^msg_/)
    await until(() => server.session(S).entries.size === 0)
  })

  it('D1/D5: 취소 알림이 온 뒤에야 새 번호로 다시 넣고, 새 번호 취소는 돌려준다', async () => {
    const send = vi.fn(async () => undefined)
    const { delivered } = await hand([{ content: [{ type: 'text', text: '/hey 둘' }], send }])
    enqueue('cmd_1')
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => called('session.inbox.cancel').length === 1)
    expect(called('session.inbox.cancel')).toEqual(['session.inbox.cancel cmd_1'])
    expect(send).toHaveBeenCalledTimes(1)
    emit('session.inbox.cancelled', { inboxID: 'cmd_1' })
    await until(() => send.mock.calls.length === 2)
    enqueue('cmd_2')
    emit('session.inbox.cancelled', { inboxID: 'cmd_2' })
    expect(await outcome(delivered)).toBe('retry')
  })

  it('D1: 명령을 다시 넣기 전에 멈추면 새 명령을 보내지 않고 돌려준다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      await busy(run)
    }
    await (
      await hand([prompt('첫째')])
    ).delivered
    const { delivered } = await hand([commandInput('둘')])
    await until(() => called('session.command').length === 1 && ask.mock.calls.length === 1)
    const release = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'session.inbox.cancel' && !held) {
        held = true
        return release.promise
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => held)
    const stopping = session.stop()
    release.resolve()
    expect(await outcome(delivered)).toBe('retry')
    await stopping
    expect(called('session.command')).toHaveLength(1)
  })

  it.each(['session.active', 'session.interrupt', 'session.inbox.cancel'])(
    'D2: 멈출 때 %s가 답하지 않아도 5초 뒤에 세션을 닫고 요청 신호를 끊는다',
    async (api) => {
      let captured: AbortSignal | undefined
      const hang = vi.fn((first: { signal?: AbortSignal }, second?: { signal?: AbortSignal }) => {
        captured = api === 'session.active' ? first?.signal : second?.signal
        return new Promise<never>(() => undefined)
      })
      server.end.abort(new Error('재연결'))
      await session.end()
      outputs = []
      server = new FakeOpenCode()
      const base = server.client
      const patched: Partial<OpenCodeClient> =
        api === 'session.active'
          ? { session: { ...base.session, active: hang as never } }
          : api === 'session.interrupt'
            ? { session: { ...base.session, interrupt: hang as never } }
            : {
                session: {
                  ...base.session,
                  inbox: { ...base.session.inbox, cancel: hang as never }
                }
              }
      await open(patched)
      server.session(S).running = new AbortController()
      emit('session.execution.started')
      emit('session.step.started', { ...M, model: MODEL })
      if (api === 'session.inbox.cancel') {
        const { delivered } = await hand([accepted('둘째')])
        delivered.catch(() => undefined)
        enqueue('둘째')
      }
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
      try {
        const stopping = session.stop()
        await vi.advanceTimersByTimeAsync(4_900)
        expect(failed).not.toHaveBeenCalled()
        expect(captured?.aborted).toBe(false)
        await vi.advanceTimersByTimeAsync(100)
        await stopping
        expect(failed).toHaveBeenCalledOnce()
        expect(errors()).toMatchObject([{ message: 'OpenCode가 답변을 멈추지 않았습니다.' }])
        expect(captured?.aborted).toBe(true)
      } finally {
        vi.useRealTimers()
      }
    }
  )

  it('D2: end()에서 job.list가 답하지 않아도 5초 뒤에 실패한다', async () => {
    let captured: AbortSignal | undefined
    const hang = vi.fn((_input: unknown, options?: { signal?: AbortSignal }) => {
      captured = options?.signal
      return new Promise<never>(() => undefined)
    })
    const client = (session as unknown as { deps: OpenCodeSessionDeps }).deps.client
    client.experimental.job.list = hang as never
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    try {
      const ending = session.end().catch((error: Error) => error)
      await vi.advanceTimersByTimeAsync(4_900)
      expect(captured?.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(100)
      expect((await ending)?.message).toBe('OpenCode가 답변을 멈추지 않았습니다.')
      expect(captured?.aborted).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(['session.active', 'job.list', 'job.cancel', 'session.interrupt'])(
    'D2: 하위 작업 하나를 멈출 때 %s가 답하지 않아도 5초 뒤에 그 요청만 실패한다',
    async (api) => {
      let captured: AbortSignal | undefined
      const hang = vi.fn((first: { signal?: AbortSignal }, second?: { signal?: AbortSignal }) => {
        captured = api === 'session.active' ? first?.signal : second?.signal
        return new Promise<never>(() => undefined)
      })
      server.reply = async (run) => {
        if (run.sessionID === S) return void run.delegate('하나')
        run.background('명령')
        await run.until(new Promise(() => undefined))
      }
      await (
        await hand([prompt('질문')])
      ).delivered
      await until(() => server.jobs.length === 2)
      const client = (session as unknown as { deps: OpenCodeSessionDeps }).deps.client
      if (api === 'session.active') client.session.active = hang as never
      else if (api === 'session.interrupt') client.session.interrupt = hang as never
      else if (api === 'job.list') client.experimental.job.list = hang as never
      else client.experimental.job.cancel = hang as never
      const runId = outputs
        .flatMap(({ facts = [] }) => facts)
        .flatMap((fact) =>
          fact.type === 'background.task' && fact.patch?.agentId && fact.toolUseId
            ? [fact.toolUseId]
            : []
        )[0]
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
      try {
        const stopping = session.stopChild(runId).catch((error: Error) => error)
        await vi.advanceTimersByTimeAsync(4_900)
        expect(captured?.aborted).toBe(false)
        await vi.advanceTimersByTimeAsync(100)
        expect((await stopping)?.message).toBe('OpenCode가 답변을 멈추지 않았습니다.')
        expect(captured?.aborted).toBe(true)
        expect(failed).not.toHaveBeenCalled()
      } finally {
        vi.useRealTimers()
      }
    }
  )

  describe('D3: 앞의 config.get에 답이 없다', () => {
    const asked = vi.fn<(signal: AbortSignal) => void>()
    let dir = ''
    beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'oo-session-policy-'))))
    afterEach(() => rmSync(dir, { recursive: true, force: true }))
    const document = (effect: string): object => ({
      type: 'document',
      path: '/work/opencode.json',
      info: { policies: [{ action: 'experimental.tool.auto', resource: '*', effect }] }
    })
    /** `answers`를 차례로 답한다. 없으면 답하지 않는다. */
    const guarded = async (answers: (object | undefined)[]): Promise<void> => {
      const get = async (_input: unknown, { signal }: { signal: AbortSignal }): Promise<object> => {
        const answer = answers[asked.mock.calls.length]
        asked(signal)
        return answer ? [answer] : new Promise(() => undefined)
      }
      const client = { ...server.client, config: { get } } as unknown as OpenCodeClient
      const source = { path: join(dir, 'policy.json'), content: '{}' }
      await open({}, { policy: openCodePolicyGuard(client, '/work', source, server.end.signal) })
    }

    it.each([
      ['확인하는', [undefined, document('deny')]],
      ['되돌린 뒤 확인하는', [document('allow'), undefined, document('deny')]]
    ])(
      '%s 중에는 멈출 때까지 기다리고, 다음 질문은 그 답 없이 넘어간다',
      async (_name, answers) => {
        await guarded(answers)
        const first = hand([prompt('첫째')], 'SESSION')
        const settled = vi.fn()
        first.then(settled, settled)
        await until(() => asked.mock.calls.length === answers.length - 1)
        await pause(50)
        expect(settled).not.toHaveBeenCalled()
        await session.stop()
        expect(await outcome(first)).toBe('retry')
        expect(asked.mock.lastCall![0].aborted).toBe(true)
        await until(() => !server.session(S).entries.size)
        const { delivered } = await hand([prompt('둘째')])
        expect(await delivered).toEqual(['둘째'])
        expect(asked).toHaveBeenCalledTimes(answers.length)
      }
    )
  })
})

describe('verify 2 회귀 (D4~D6)', () => {
  describe('D4: 쓰던 대화를 치운다', () => {
    beforeEach(async () => {
      server.session(S).entries.set('orcinus-orca', '옛 지시문')
      await open({}, { existing: true })
    })

    it('답이 없으면 멈출 때까지 기다리고, 다음 질문이 마저 치운다', async () => {
      server.before = (name) =>
        name === 'session.active' ? new Promise<never>(() => undefined) : undefined
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
      try {
        const caller = new AbortController()
        const error = session.resume(caller.signal).catch((error: Error) => error)
        await vi.advanceTimersByTimeAsync(60_000)
        expect(called('session.active')).toHaveLength(1)
        caller.abort(new DOMException('멈췄다', 'AbortError'))
        expect(await error).toMatchObject({ name: 'AbortError' })
      } finally {
        vi.useRealTimers()
      }
      expect(failed).not.toHaveBeenCalled()
      server.before = undefined
      await session.resume(new AbortController().signal)
      await (
        await hand([prompt('질문')])
      ).delivered
      expect(server.session(S).entries.size).toBe(0)
    })

    it('다 치우기 전에 멈추고 끝내도 앞서 남은 지시문을 뺀다', async () => {
      const caller = new AbortController()
      const resuming = session.resume(caller.signal).catch(() => undefined)
      caller.abort(new DOMException('멈췄다', 'AbortError'))
      await resuming
      await session.end()
      expect(server.session(S).entries.size).toBe(0)
    })

    it('5초가 지나 물은 답에 남은 것이 없으면 그대로 쓴다', async () => {
      server.session(S).running = new AbortController()
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
      try {
        const done = vi.fn()
        void session.resume(new AbortController().signal).then(done, () => undefined)
        await vi.advanceTimersByTimeAsync(4_995)
        expect(done).not.toHaveBeenCalled()
        server.session(S).running = undefined
        await vi.advanceTimersByTimeAsync(100)
        expect(done).toHaveBeenCalledOnce()
        expect(failed).not.toHaveBeenCalled()
      } finally {
        vi.useRealTimers()
      }
    })

    it('답은 오는데 5초가 지난 뒤에도 남아 있으면 세션을 닫고 실패를 던진다', async () => {
      server.session(S).running = new AbortController()
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
      try {
        const failure = vi.fn<(error: Error) => void>()
        void session.resume(new AbortController().signal).catch(failure)
        await vi.advanceTimersByTimeAsync(4_900)
        expect(failed).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(200)
        expect(failed).toHaveBeenCalledOnce()
        const message = 'OpenCode가 답변을 멈추지 않았습니다.'
        expect(failure.mock.lastCall?.[0]).toMatchObject({ message })
      } finally {
        vi.useRealTimers()
      }
    })
  })

  it('D5: 거부 뒤 빼기 전에 서버가 슬래시 명령을 이미 답했으면 두 번 보내지 않는다', async () => {
    const send = vi.fn(async () => undefined)
    const { delivered } = await hand([{ content: [{ type: 'text', text: '/hey 다음' }], send }])
    enqueue('cmd_1')
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => called('session.inbox.cancel').length === 1)
    // 서버가 이미 답해 inbox.cancel은 성공했지만 cancelled 대신 delivered가 늦게 온다
    deliver('cmd_1')
    expect(await delivered).toEqual(['cmd_1'])
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('D5: 거부 뒤 빼기 전에 서버가 답한 글 질문은 그사이 멈춰도 입력란으로 돌려주지 않는다', async () => {
    const send = vi.fn(async () => undefined)
    const { delivered } = await hand([prompt('둘째', { send })])
    enqueue('둘째')
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => called('session.inbox.cancel').length === 1)
    const stopping = session.stop()
    // 서버가 이미 답한 입력의 delivered가 뒤늦게 도착한다
    deliver('둘째')
    expect(await outcome(delivered)).toBe('답변')
    await stopping
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('D6: 넘기는 요청이 답하지 않을 때 멈추면 5초 뒤 채널과 함께 질문도 실패로 끝난다', async () => {
    let sendSignal: AbortSignal | undefined
    const send = vi.fn((signal: AbortSignal) => {
      sendSignal = signal
      return new Promise<never>(() => undefined)
    })
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    try {
      const handing = hand([prompt('질문', { send })])
      await vi.advanceTimersByTimeAsync(0)
      expect(send).toHaveBeenCalledOnce()
      const stopping = session.stop()
      await vi.advanceTimersByTimeAsync(4_900)
      expect(failed).not.toHaveBeenCalled()
      expect(sendSignal?.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(200)
      await stopping
      const { delivered } = await handing
      const error = await delivered.catch((err) => err)
      expect(acpPromptUnsent(error)).toBe('failed')
      expect(error.message).toBe('OpenCode가 답변을 멈추지 않았습니다.')
      expect(sendSignal?.aborted).toBe(true)
      expect(failed).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('verify 3 회귀 (D7)', () => {
  const commandInput = (text = '둘째'): OpenCodeInput => ({
    content: [{ type: 'text', text: `/hey ${text}` }],
    send: (signal) => server.client.session.command({ sessionID: S, name: 'hey', text }, { signal })
  })

  it.each([
    ['글 질문', () => prompt('둘째'), (id: string) => expect(id).toBe('둘째')],
    ['슬래시 명령', () => commandInput('둘째'), (id: string) => expect(id).toMatch(/^msg_/)]
  ])('D7: 끊긴 사이에 승인을 거부해도 기다리던 %s을 이어서 답한다', async (_label, make, check) => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([make()], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 1)
    server.disconnect()
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => !server.session(S).running)
    server.reconnect()
    const [id] = await delivered
    await until(() => ended.mock.calls.length === 2)
    check(id)
    expect(seen.filter((text) => text.includes('둘째'))).toHaveLength(1)
    await until(() => server.session(S).entries.size === 0)
  })

  it('D7: 거부 뒤 빼는 중에 끊겨 취소 알림을 놓쳐도 다시 이어지면 질문을 다시 넣어 답한다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')])
    ).delivered
    const { delivered } = await hand([prompt('둘째')])
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 1)
    let cut = false
    server.before = (name) => {
      if (name === 'session.inbox.cancel' && !cut) {
        cut = true
        server.disconnect()
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => cut && server.session(S).inbox.length === 0)
    server.reconnect()
    expect(await delivered).toEqual(['둘째'])
    await until(() => ended.mock.calls.length === 2)
    expect(seen.filter((text) => text === '둘째')).toHaveLength(1)
  })

  it('D7: 빼는 중 끊긴 사이에 서버가 이미 답한 입력은 다시 이어져도 중복 재전송하지 않는다', async () => {
    let calls = 0
    const send = vi.fn(async () => {
      calls += 1
    })
    const { delivered } = await hand([prompt('둘째', { send })])
    enqueue('둘째')
    server.before = (name) => {
      if (name === 'session.inbox.cancel') server.disconnect()
      return undefined
    }
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => called('session.inbox.cancel').length === 1)
    // 끊긴 사이 서버가 이미 배달해 메시지로 남아 있는 상태
    server.session(S).messages.push({
      id: '둘째',
      type: 'user',
      text: '둘째',
      time: { created: server.now() }
    })
    server.reconnect()
    expect(await delivered).toEqual(['둘째'])
    expect(calls).toBe(1)
  })

  it('D7/N8: 다시 넣기가 실패하면 세션을 닫고 질문이 실패로 끝난다', async () => {
    let calls = 0
    const send = vi.fn(async () => {
      calls += 1
      if (calls === 2) throw new Error('재전송 실패')
    })
    const { delivered } = await hand([prompt('둘째', { send })])
    enqueue('둘째')
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => called('session.inbox.cancel').length === 1)
    emit('session.inbox.cancelled', { inboxID: '둘째' })
    const error = await delivered.catch((err) => err)
    expect(acpPromptUnsent(error)).toBe('failed')
    expect(error.message).toBe('재전송 실패')
    expect(failed).toHaveBeenCalledOnce()
  })
})

describe('verify 4 회귀 (D8 · D9)', () => {
  const steer = (id: string, resume = true): OpenCodeInput => ({
    id,
    content: [{ type: 'text', text: id }],
    send: (signal) =>
      server.client.session.prompt(
        { sessionID: S, id, text: id, delivery: 'steer', resume },
        { signal }
      )
  })

  it('D8: 서버가 질문을 거절해 돌려주면 대화에 둔 지시문을 뺀다', async () => {
    const rejected = Object.assign(new Error('첨부 없음'), {
      _tag: 'InvalidRequestError',
      field: 'files'
    })
    const { delivered } = await hand(
      [prompt('거절', { send: async () => Promise.reject(rejected) })],
      'SESSION'
    )
    expect(await outcome(delivered)).toBe('retry')
    await until(() => server.session(S).entries.size === 0)
    expect(called('instructions.remove')).toHaveLength(1)
  })

  it('D8: 묶음의 뒤 입력이 거절돼 앞 입력까지 빼고 돌려주면 지시문도 뺀다', async () => {
    const rejected = Object.assign(new Error('첨부 없음'), {
      _tag: 'InvalidRequestError',
      field: 'files'
    })
    const { delivered } = await hand(
      [steer('앞', false), prompt('뒤', { send: async () => Promise.reject(rejected) })],
      'SESSION'
    )
    expect(await outcome(delivered)).toBe('retry')
    await until(() => server.session(S).entries.size === 0)
    expect(called('instructions.remove')).toHaveLength(1)
  })

  it('D8: 거부 직후 멈춰 기다리던 질문을 돌려주면 지시문도 뺀다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([prompt('둘째')], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 1)
    const release = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'session.inbox.cancel' && !held) {
        held = true
        return release.promise
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => held)
    const stopping = session.stop()
    release.resolve()
    expect(await outcome(delivered)).toBe('retry')
    await stopping
    await until(() => server.session(S).entries.size === 0)
  })

  it('D8: 넘기는 사이 멈춰 돌려준 질문과 취소된 자동 입력 뒤에도 지시문을 뺀다', async () => {
    const acceptedFirst = Promise.withResolvers<void>()
    const handing = hand(
      [prompt('앞', { send: () => acceptedFirst.promise }), prompt('뒤')],
      'SESSION'
    )
    await until(() => server.session(S).entries.size === 1)
    await pause(0)
    const stopping = session.stop()
    await pause(0)
    acceptedFirst.resolve()
    const { delivered } = await handing
    emit('session.inbox.cancelled', { inboxID: '앞' })
    expect(await outcome(delivered)).toBe('retry')
    await stopping
    await until(() => server.session(S).entries.size === 0)

    // 자동 입력이 취소되어 쉬게 된 경우에도 지시문이 빠진다
    server.reply = () => {
      enqueue('auto', 'synthetic')
    }
    await (
      await hand([prompt('질문')], 'SESSION')
    ).delivered
    await until(() => ended.mock.calls.length === 1)
    await pause(15)
    expect(server.session(S).entries.size).toBe(1)
    emit('session.inbox.cancelled', { inboxID: 'auto' })
    await until(() => server.session(S).entries.size === 0)
  })

  it('D8: 끊긴 사이 없어진 입력을 돌려줄 때 쉬고 있으면 지시문을 빼고, 도는 답변이 있으면 둔다', async () => {
    server.disconnect()
    const idleLost = await hand([accepted('없음1')], 'SESSION')
    server.reconnect()
    expect(await outcome(idleLost.delivered)).toBe('retry')
    await until(() => server.session(S).entries.size === 0)

    server.disconnect()
    const busyLost = await hand([accepted('없음2')], 'SESSION')
    running(S)
    server.reconnect()
    expect(await outcome(busyLost.delivered)).toBe('retry')
    await pause(20)
    expect(server.session(S).entries.size).toBe(1)
  })

  it('D9: 묶음을 다시 넣는 중 끊기고 앞 입력의 빼기가 재연결보다 늦어도 차례대로 들어가 한 번에 답한다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([steer('앞', false), steer('뒤', true)], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 2)
    const holdFirst = Promise.withResolvers<void>()
    let cancels = 0
    server.before = (name) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 1) {
          server.disconnect()
          return holdFirst.promise
        }
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => cancels === 2 && server.session(S).inbox.length === 1)
    server.reconnect()
    await pause(15)
    holdFirst.resolve()
    expect(await delivered).toEqual(['앞', '뒤'])
    await until(() => ended.mock.calls.length === 2)
    expect(seen).toEqual(['첫째', '앞 뒤'])
    expect(server.session(S).inbox).toEqual([])
    await until(() => server.session(S).entries.size === 0)
  })

  it('D9/N11: 재연결 뒤 큐에 남은 취소 알림은 같은 번호 글 질문을 돌려주지 않고, 다른 입력 취소는 유지한다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const moving = await hand([prompt('둘째')], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 1)
    const holdCancel = Promise.withResolvers<void>()
    let held = false
    let cancelledThird = false
    server.before = (name) => {
      if (name === 'session.inbox.cancel' && !held) {
        held = true
        server.disconnect()
        return holdCancel.promise
      }
      if (name === 'message.list' && held && !cancelledThird) {
        cancelledThird = true
        server.session(S).inbox = server.session(S).inbox.filter(({ id }) => id !== '셋째')
        emit('session.inbox.cancelled', { inboxID: '셋째' })
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => held)
    const kept = await hand([accepted('셋째')], 'SESSION')
    server.session(S).inbox.push({
      id: '셋째',
      type: 'user',
      payload: { text: '셋째' },
      delivery: 'queue'
    })
    server.reconnect()
    await pause(15)
    holdCancel.resolve()
    expect(await outcome(moving.delivered)).toBe('답변')
    expect(await outcome(kept.delivered)).toBe('retry')
    await until(() => ended.mock.calls.length === 2)
    expect(seen).toEqual(['첫째', '둘째'])
  })

  it('D9: 끊김 없이 앞 입력의 빼기가 뒤보다 늦어도 묶음이 앞→뒤 차례로 다시 들어가 한 번에 답한다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([steer('앞', false), steer('뒤', true)], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 2)
    const promptCountBefore = called('session.prompt').length
    const holdFirst = Promise.withResolvers<void>()
    let cancels = 0
    server.before = (name) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 1) return holdFirst.promise
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => cancels === 2 && server.session(S).inbox.length === 1)
    await pause(15)
    // 앞 입력 빼기가 끝나기 전에는 뒤 입력을 먼저 다시 넣지 않는다
    expect(called('session.prompt')).toHaveLength(promptCountBefore)
    holdFirst.resolve()
    expect(await delivered).toEqual(['앞', '뒤'])
    await until(() => ended.mock.calls.length === 2)
    expect(seen).toEqual(['첫째', '앞 뒤'])
    await until(() => server.session(S).entries.size === 0)
  })

  it('D9/N11: 묶음 재전송 중 앞 입력이 실패하면 세션을 닫고 뒤 입력은 보내지 않는다', async () => {
    let firstCalls = 0
    let secondCalls = 0
    const firstSend = vi.fn(async () => {
      firstCalls += 1
      if (firstCalls === 2) throw new Error('앞 재전송 실패')
    })
    const secondSend = vi.fn(async () => {
      secondCalls += 1
    })
    const { delivered } = await hand([
      prompt('앞', { send: firstSend }),
      prompt('뒤', { send: secondSend })
    ])
    enqueue('앞')
    enqueue('뒤')
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => called('session.inbox.cancel').length === 2)
    emit('session.inbox.cancelled', { inboxID: '뒤' })
    emit('session.inbox.cancelled', { inboxID: '앞' })
    const error = await delivered.catch((err) => err)
    expect(acpPromptUnsent(error)).toBe('failed')
    expect(error.message).toBe('앞 재전송 실패')
    expect(failed).toHaveBeenCalledOnce()
    expect(secondCalls).toBe(1)
  })

  it('D9: 뒤 입력이 차례를 기다리는 중에 멈추면 뒤 입력도 바로 돌려주고 지시문을 뺀다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([steer('앞', false), steer('뒤', true)], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 2)
    const holdFirst = Promise.withResolvers<void>()
    let cancels = 0
    server.before = (name) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 1) return holdFirst.promise
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => cancels === 2 && server.session(S).inbox.length === 1)
    await pause(15)
    const stopping = session.stop()
    holdFirst.resolve()
    expect(await outcome(delivered)).toBe('retry')
    await stopping
    await until(() => server.session(S).entries.size === 0)
  })
})

describe('verify 5 회귀 (D10 · D11)', () => {
  const steer = (id: string, defaultResume = false): OpenCodeInput => ({
    id,
    content: [{ type: 'text', text: id }],
    send: (signal, resume = defaultResume) =>
      server.client.session.prompt(
        { sessionID: S, id, text: id, delivery: 'steer', resume },
        { signal }
      )
  })
  const steerCommand = (text = '둘째'): OpenCodeInput => ({
    content: [{ type: 'text', text: `/hey ${text}` }],
    send: (signal) =>
      server.client.session.command(
        { sessionID: S, name: 'hey', text, delivery: 'steer' },
        { signal }
      )
  })

  it.each([
    ['글 질문', () => steer('둘째', true), (id: string) => expect(id).toBe('둘째')],
    ['슬래시 명령', () => steerCommand('둘째'), (id: string) => expect(id).toMatch(/^msg_/)]
  ])(
    'D10: 묶음을 다시 넣는 중 끊기고 백그라운드 결과가 앞 입력을 들여도 %s을 돌려주지 않고 한 번만 답한다',
    async (_label, makeSecond, checkSecond) => {
      const decision = Promise.withResolvers<ApprovalResolution>()
      const holdTurn2 = Promise.withResolvers<void>()
      const seen: string[] = []
      ask.mockReturnValue(decision.promise)
      server.reply = async (run) => {
        const joined = run.texts.join(' ')
        seen.push(joined)
        if (run.texts[0] === '첫째') {
          await run.ask('shell')
          return
        }
        if (joined.includes('<결과>')) await run.until(holdTurn2.promise)
        run.text('답')
      }
      await (
        await hand([prompt('첫째')], 'SESSION')
      ).delivered
      const { delivered } = await hand([steer('앞', false), makeSecond()], 'SESSION')
      await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 2)
      const holdFirstCancel = Promise.withResolvers<void>()
      let cancels = 0
      server.before = (name) => {
        if (name === 'session.inbox.cancel') {
          cancels += 1
          if (cancels === 1) return holdFirstCancel.promise
        }
        return undefined
      }
      decision.resolve({ behavior: 'deny' } as ApprovalResolution)
      await until(() => cancels === 2 && server.session(S).inbox.length === 1)
      await pause(15)
      server.disconnect()
      server.synthetic(S, '<결과>')
      await until(() => seen.some((text) => text.includes('<결과>')))
      holdFirstCancel.resolve()
      await pause(10)
      server.reconnect()
      await until(() => called('session.active').length >= 1)
      holdTurn2.resolve()
      const [firstId, secondId] = await delivered
      expect(firstId).toBe('앞')
      checkSecond(secondId)
      await until(() => !server.session(S).running && server.session(S).inbox.length === 0)
      expect(seen.filter((text) => text.includes('둘째'))).toHaveLength(1)
      await until(() => server.session(S).entries.size === 0)
    }
  )

  it('D11: 묶음을 빼는 사이 백그라운드 결과가 본 질문만 들이고 다시 넣기가 늦어도 앞 입력이 깨워 끝난다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([steer('앞', false), steer('뒤', true)], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 2)
    const holdSecondCancel = Promise.withResolvers<void>()
    const holdRequeue = Promise.withResolvers<void>()
    let cancels = 0
    let requeued = false
    server.before = (name, input) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 2) return holdSecondCancel.promise
      }
      if (name === 'session.prompt' && input.id === '앞') {
        requeued = true
        return holdRequeue.promise
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => cancels === 2 && server.session(S).inbox.length === 1)
    await pause(15)
    // 뒤의 빼기가 붙잡힌 동안에는 앞을 먼저 다시 넣지 않는다
    expect(requeued).toBe(false)
    server.synthetic(S, '<결과>')
    await until(() => requeued && !server.session(S).running && ended.mock.calls.length === 2)
    holdSecondCancel.resolve()
    holdRequeue.resolve()
    expect(await delivered).toEqual(['앞', '뒤'])
    await until(() => ended.mock.calls.length === 3 && server.session(S).inbox.length === 0)
    expect(seen).toEqual(['첫째', '뒤 <결과>', '앞'])
    await until(() => server.session(S).entries.size === 0)
  })

  it('D11: 셋 묶음에서 본 질문만 먼저 들어가도 남은 앞 입력 둘이 차례대로 한 번에 답한다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand(
      [steer('앞1', false), steer('앞2', false), steer('뒤', true)],
      'SESSION'
    )
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 3)
    const holdThirdCancel = Promise.withResolvers<void>()
    const holdRequeue = Promise.withResolvers<void>()
    let cancels = 0
    let requeuedFirst = false
    server.before = (name, input) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 3) return holdThirdCancel.promise
      }
      if (name === 'session.prompt' && input.id === '앞1') {
        requeuedFirst = true
        return holdRequeue.promise
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => cancels === 3 && server.session(S).inbox.length === 1)
    await pause(15)
    expect(requeuedFirst).toBe(false)
    server.synthetic(S, '<결과>')
    await until(() => requeuedFirst && !server.session(S).running && ended.mock.calls.length === 2)
    holdThirdCancel.resolve()
    holdRequeue.resolve()
    expect(await delivered).toEqual(['앞1', '앞2', '뒤'])
    await until(() => ended.mock.calls.length === 3 && server.session(S).inbox.length === 0)
    expect(seen).toEqual(['첫째', '뒤 <결과>', '앞1 앞2'])
    await until(() => server.session(S).entries.size === 0)
  })

  it('D10/D11: 앞 취소 뒤 끊긴 사이 백그라운드 결과가 본 질문만 들이고 끝나도 재연결 때 앞을 깨워 답한다', async () => {
    const decision = Promise.withResolvers<ApprovalResolution>()
    const seen: string[] = []
    ask.mockReturnValue(decision.promise)
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    const { delivered } = await hand([steer('앞', false), steer('뒤', true)], 'SESSION')
    await until(() => ask.mock.calls.length === 1 && server.session(S).inbox.length === 2)
    const holdSecondCancel = Promise.withResolvers<void>()
    let cancels = 0
    server.before = (name) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 2) return holdSecondCancel.promise
      }
      return undefined
    }
    decision.resolve({ behavior: 'deny' } as ApprovalResolution)
    await until(() => cancels === 2 && server.session(S).inbox.length === 1)
    await pause(15)
    server.disconnect()
    server.synthetic(S, '<결과>')
    await until(() => !server.session(S).running && seen.length === 2)
    holdSecondCancel.resolve()
    await pause(10)
    server.reconnect()
    expect(await delivered).toEqual(['앞', '뒤'])
    await until(() => ended.mock.calls.length === 3 && server.session(S).inbox.length === 0)
    expect(seen).toEqual(['첫째', '뒤 <결과>', '앞'])
    await until(() => server.session(S).entries.size === 0)
  })
})

describe('verify 6 회귀 (D12~D14)', () => {
  const steer = (id: string, defaultResume = false): OpenCodeInput => ({
    id,
    content: [{ type: 'text', text: id }],
    send: (signal, resume = defaultResume) =>
      server.client.session.prompt(
        { sessionID: S, id, text: id, delivery: 'steer', resume },
        { signal }
      )
  })

  it('D12: 묶음을 넘기는 중 재연결이 시작돼 뒤 입력이 늦게 들어가도 retry로 돌려주지 않고 한 번만 답한다', async () => {
    const seen: string[] = []
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      run.text('답')
    }
    const holdFirst = Promise.withResolvers<void>()
    const holdSecond = Promise.withResolvers<void>()
    let firstHeld = false
    let secondHeld = false
    server.before = (name, input) => {
      if (name === 'session.prompt' && input.id === '앞' && !firstHeld) {
        firstHeld = true
        return holdFirst.promise
      }
      if (name === 'session.prompt' && input.id === '뒤' && !secondHeld) {
        secondHeld = true
        return holdSecond.promise
      }
      return undefined
    }
    const handing = hand([steer('앞', false), steer('뒤', true)], 'SESSION')
    await until(() => firstHeld)
    server.disconnect()
    server.reconnect()
    await pause(10)
    // beforeRecover가 앞.sent를 기다리는 사이에 앞을 풀어 뒤를 시작한다
    holdFirst.resolve()
    await until(() => secondHeld)
    await pause(15)
    holdSecond.resolve()
    const { delivered } = await handing
    expect(await delivered).toEqual(['앞', '뒤'])
    await until(() => ended.mock.calls.length === 1 && server.session(S).entries.size === 0)
    expect(seen).toEqual(['앞 뒤'])
  })

  it('D12: 앞 질문 재연결 대기 중 새 질문을 넘겨도 retry로 돌려주지 않는다', async () => {
    const holdFirst = Promise.withResolvers<void>()
    const holdSecond = Promise.withResolvers<void>()
    let firstHeld = false
    let secondHeld = false
    server.before = (name, input) => {
      if (name === 'session.prompt' && input.id === '첫째' && !firstHeld) {
        firstHeld = true
        return holdFirst.promise
      }
      if (name === 'session.prompt' && input.id === '둘째' && !secondHeld) {
        secondHeld = true
        return holdSecond.promise
      }
      return undefined
    }
    const first = hand([prompt('첫째')], 'SESSION')
    await until(() => firstHeld)
    server.disconnect()
    server.reconnect()
    await pause(10)
    const second = hand([prompt('둘째')], 'SESSION')
    await until(() => secondHeld)
    holdFirst.resolve()
    await pause(15)
    holdSecond.resolve()
    const [r1, r2] = await Promise.all([first, second])
    expect(await Promise.all([r1.delivered, r2.delivered])).toEqual([['첫째'], ['둘째']])
    await until(() => server.session(S).entries.size === 0)
  })

  it('D13: 다시 읽는 사이에 답변 하나가 시작해 끝나면 중복 표시 없이 한 번만 끝난다', async () => {
    const holdList = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'message.list' && !held) {
        held = true
        return holdList.promise
      }
      return undefined
    }
    server.reply = (run) => {
      run.text('한번만')
    }
    server.disconnect()
    server.reconnect()
    await until(() => held)
    server.synthetic(S, '<결과>')
    await until(() => !server.session(S).running && server.session(S).messages.length >= 2)
    // 다시 읽기 전에 끝난 답변의 이벤트가 큐에 남은 상태를 재현한다
    const msg = server.session(S).messages.find((m) => m.type === 'assistant')!
    const idle = server.session(S).messages.find((m) => m.type === 'idle')!
    const at = (idle.time as { created: number }).created
    emit('session.execution.started', {}, at - 1)
    emit('session.step.started', { assistantMessageID: msg.id, model: MODEL }, at - 1)
    emit('session.step.streamed', { assistantMessageID: msg.id, delta: '한번만' }, at - 1)
    emit('session.execution.succeeded', {}, at)
    holdList.resolve()
    await until(() => ended.mock.calls.length === 1)
    await pause(20)
    expect(ended).toHaveBeenCalledOnce()
    expect(log().filter((line) => line === 'ended end_turn')).toHaveLength(1)
    expect(log().filter((line) => line === 'text 한번만')).toHaveLength(1)
    expect(log().at(-1)).toBe('ended end_turn')
    await until(() => server.session(S).entries.size === 0)
  })

  it('D14: 다시 읽기가 이미 들인 백그라운드 결과의 enqueued가 뒤늦게 와도 답변 뒤 지시문이 남지 않는다', async () => {
    const holdTurn = Promise.withResolvers<void>()
    const holdList = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'message.list' && !held) {
        held = true
        return holdList.promise
      }
      return undefined
    }
    server.reply = async (run) => {
      if (run.texts.join(' ').includes('<결과>')) await run.until(holdTurn.promise)
      run.text('답')
    }
    // 지시문을 먼저 두기 위해 첫 질문 완료 없이 바로 진행하거나 먼저 한 턴 돌린다
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    await until(() => server.session(S).entries.size === 0)
    server.disconnect()
    server.reconnect()
    await until(() => held)
    server.synthetic(S, '<결과>')
    await until(() => server.session(S).messages.some((m) => m.type === 'synthetic'))
    const auto = server.session(S).messages.find((m) => m.type === 'synthetic')!
    const created = (auto.time as { created: number }).created
    holdList.resolve()
    await until(() => called('session.active').length >= 1)
    // 이미 들인 결과의 enqueued/delivered 이벤트가 뒤늦게 도착한다
    emit(
      'session.inbox.enqueued',
      {
        inboxID: auto.id,
        item: { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'steer' }
      },
      created
    )
    emit('session.inbox.delivered', { inboxID: auto.id }, created)
    holdTurn.resolve()
    await until(() => !server.session(S).running)
    await (
      await hand([prompt('다음')], 'SESSION')
    ).delivered
    await until(() => !server.session(S).running && server.session(S).entries.size === 0)
    expect(server.session(S).entries.size).toBe(0)
  })

  it('D14: 다시 읽기 중 이미 끝난 백그라운드 결과의 enqueued만 늦게 와도 지시문이 남지 않는다', async () => {
    const holdList = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'message.list' && !held) {
        held = true
        return holdList.promise
      }
      return undefined
    }
    server.reply = (run) => {
      run.text('답')
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    await until(() => server.session(S).entries.size === 0)
    server.disconnect()
    server.reconnect()
    await until(() => held)
    server.synthetic(S, '<결과>')
    await until(
      () =>
        !server.session(S).running && server.session(S).messages.some((m) => m.type === 'synthetic')
    )
    const auto = server.session(S).messages.find((m) => m.type === 'synthetic')!
    const created = (auto.time as { created: number }).created
    emit(
      'session.inbox.enqueued',
      {
        inboxID: auto.id,
        item: { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'steer' }
      },
      created
    )
    holdList.resolve()
    await (
      await hand([prompt('다음')], 'SESSION')
    ).delivered
    await until(() => !server.session(S).running && server.session(S).entries.size === 0)
    expect(server.session(S).entries.size).toBe(0)
  })
})

describe('verify 7 회귀 (D15~D17)', () => {
  const commandInput = (text = '둘'): OpenCodeInput => ({
    content: [{ type: 'text', text: `/hey ${text}` }],
    send: (signal) => server.client.session.command({ sessionID: S, name: 'hey', text }, { signal })
  })

  it('D15: 다시 읽는 사이 끝난 질문의 enqueued 뒤에 슬래시 명령을 보내도 새 번호로 끝나고 지시문이 빠진다', async () => {
    const holdList = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'message.list' && !held) {
        held = true
        return holdList.promise
      }
      return undefined
    }
    server.reply = (run) => {
      run.text('답')
    }
    server.disconnect()
    server.reconnect()
    await until(() => held)
    const first = await hand([prompt('앞')], 'SESSION')
    await until(() => !server.session(S).running && server.session(S).messages.length >= 2)
    const userMsg = server.session(S).messages.find((m) => m.id === '앞')!
    const created = (userMsg.time as { created: number }).created
    emit(
      'session.inbox.enqueued',
      { inboxID: '앞', item: { type: 'user', payload: { text: '앞' }, delivery: 'queue' } },
      created
    )
    holdList.resolve()
    expect(await first.delivered).toEqual(['앞'])
    const cmd = await hand([commandInput('둘')], 'SESSION')
    const [cmdId] = await cmd.delivered
    expect(cmdId).not.toBe('앞')
    expect(cmdId).toMatch(/^msg_/)
    await until(() => !server.session(S).running && server.session(S).entries.size === 0)
    expect(server.session(S).entries.size).toBe(0)
  })

  it('D16: 다시 읽는 사이 들어가지 않은 백그라운드 결과의 enqueued는 버리지 않아 다음 답변에서 보인다', async () => {
    const holdList = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'message.list' && !held) {
        held = true
        return holdList.promise
      }
      return undefined
    }
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') {
        await run.until(new Promise(() => undefined))
      }
      run.text('답')
    }
    await hand([prompt('첫째')], 'SESSION')
    await until(() => server.session(S).running)
    server.disconnect()
    server.reconnect()
    await until(() => held)
    const at = server.now()
    emit(
      'session.inbox.enqueued',
      {
        inboxID: 'auto_pending',
        item: { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'steer' }
      },
      at
    )
    emit('session.execution.succeeded', {}, at + 1)
    holdList.resolve()
    await until(() => ended.mock.calls.length === 1)
    emit('session.inbox.delivered', { inboxID: 'auto_pending' }, at + 2)
    expect(log()).toContain('inserted auto_pending')
  })

  it('D17: 다시 읽기가 거부를 먼저 알고 기다리던 질문의 enqueued가 뒤에 와도 다시 넣어 답한다', async () => {
    const holdList = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'message.list' && !held) {
        held = true
        return holdList.promise
      }
      return undefined
    }
    const at = server.now()
    server.session(S).messages.push({
      id: 'idle_1',
      type: 'idle',
      outcome: 'interrupted',
      time: { created: at + 5 }
    })
    server.reconnect()
    await until(() => held)
    const send = vi.fn(async () => undefined)
    const waiting = await hand([prompt('둘째', { send })], 'SESSION')
    server.session(S).inbox.push({
      id: '둘째',
      type: 'user',
      payload: { text: '둘째' },
      delivery: 'queue'
    })
    // 다시 읽기가 끝을 먼저 안 뒤 큐에 남아 있던 enqueued가 뒤늦게 도착한다
    emit(
      'session.inbox.enqueued',
      { inboxID: '둘째', item: { type: 'user', payload: { text: '둘째' }, delivery: 'queue' } },
      at + 4
    )
    holdList.resolve()
    await until(() => called('session.inbox.cancel').length === 1)
    expect(called('session.inbox.cancel')).toEqual(['session.inbox.cancel 둘째'])
    await until(() => send.mock.calls.length === 2)
    deliver('둘째')
    expect(await waiting.delivered).toEqual(['둘째'])
  })

  it('D15: 다시 넣은 명령의 옛 번호 enqueued가 늦게 와도 새 번호를 잇는다', async () => {
    const send = vi.fn(async () => undefined)
    const cmd = await hand([{ content: [{ type: 'text', text: '/hey 둘' }], send }], 'SESSION')
    enqueue('cmd_old')
    emit('session.execution.interrupted', { reason: 'user' })
    await until(() => called('session.inbox.cancel').length === 1)
    emit('session.inbox.cancelled', { inboxID: 'cmd_old' })
    await until(() => send.mock.calls.length === 2)
    // 재전송 뒤 늦게 도착한 옛 번호 enqueued는 무시하고 새 번호에 연결해야 한다
    enqueue('cmd_old')
    enqueue('cmd_new')
    deliver('cmd_new')
    expect(await cmd.delivered).toEqual(['cmd_new'])
  })
})

describe('대기 중인 결과 정리', () => {
  it('D18: 결과가 대기 중일 때 멈추면 앱의 설정을 빼고 다음 질문과 함께 보여 준다', async () => {
    const { entries } = server.session(S)
    server.reply = async (run) => {
      enqueue('auto_stop', 'synthetic')
      await run.until(new Promise(() => undefined))
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    await until(() => entries.size === 1)
    await session.stop()
    await until(() => !entries.size)
    expect(called('instructions.remove')).toHaveLength(1)

    server.reply = () => {
      deliver('auto_stop')
      emit('session.execution.succeeded')
    }
    await (
      await hand([prompt('둘째')], 'SESSION')
    ).delivered
    await until(() => log().includes('inserted auto_stop'))
    await until(() => !entries.size)
    expect(log()).toContain('inserted auto_stop')
  })

  it('D18: 결과가 대기 중일 때 허용 규칙이 풀려 멈추면 앱의 설정을 빼고 대기 목록을 비운다', async () => {
    const { entries, inbox } = server.session(S)
    const at = server.now()
    server.reply = async (run) => {
      emit('session.execution.started', {}, at)
      emit('session.step.started', { ...M, model: MODEL }, at + 1)
      enqueue('auto_policy', 'synthetic')
      inbox.push({
        id: 'auto_policy',
        type: 'synthetic',
        payload: { text: '<결과>' },
        delivery: 'queue'
      })
      await run.until(new Promise(() => undefined))
    }
    await (
      await hand([prompt('첫째')], 'SESSION')
    ).delivered
    await until(() => entries.size === 1)
    release('허용 규칙이 풀렸다')
    await until(() => !entries.size && inbox.length === 0)
    expect(called('instructions.remove')).toHaveLength(1)
    expect(inbox).toEqual([])
  })

  it('D18: 다시 읽기가 멈춤을 먼저 안 뒤 큐에서 온 결과의 알림은 앱의 설정을 붙들지 않는다', async () => {
    const { entries } = server.session(S)
    const holdList = Promise.withResolvers<void>()
    let held = false
    server.before = (name) => {
      if (name === 'message.list' && !held) {
        held = true
        return holdList.promise
      }
      return undefined
    }
    const at = server.now()
    server.session(S).messages.push({
      id: 'idle_stop',
      type: 'idle',
      outcome: 'interrupted',
      time: { created: at + 5 }
    })
    await hand([accepted('첫째')], 'SESSION')
    deliver('첫째')
    emit('session.execution.started', {}, at)
    emit('session.step.started', { ...M, model: MODEL }, at + 1)
    server.reconnect()
    await until(() => held)
    emit(
      'session.inbox.enqueued',
      {
        inboxID: 'auto_late',
        item: { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'queue' }
      },
      at + 4
    )
    holdList.resolve()
    await until(() => !entries.size)
    expect(called('instructions.remove')).toHaveLength(1)
  })

  /** 답변이 끝난 뒤에, `created`에 넣은 결과의 알림이 온다. */
  const late = async (end: object, created: number): Promise<Map<string, unknown>> => {
    const at = server.now()
    await hand([accepted('첫째')], 'SESSION')
    deliver('첫째')
    emit('session.execution.started', {}, at)
    emit('session.step.started', { ...M, model: MODEL }, at + 1)
    emit(
      'reason' in end ? 'session.execution.interrupted' : 'session.execution.succeeded',
      end,
      at + 5
    )
    const item = { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'queue' }
    emit('session.inbox.enqueued', { inboxID: 'auto', item }, at + created)
    return server.session(S).entries
  }

  it('N20: 멈춘 답변이 남긴 결과는 다음 질문까지 그대로라, 알림이 늦어도 쉬는 것으로 본다', async () => {
    const entries = await late({ reason: 'user' }, 4)
    await until(() => !entries.size)
    release()
    await until(() => released)
    await pause(50)
    expect(called('session.interrupt')).toEqual([])
  })

  it.each([
    ['멈춘 뒤에 새로 온', { reason: 'user' }, 6],
    ['다 끝난 답변이 남긴', {}, 4]
  ])('N20: %s 결과에는 서버가 스스로 답하므로 그때까지 둔다', async (_, end, created) => {
    const entries = await late(end, created)
    await pause(50)
    expect(entries.size).toBe(1)
    deliver('auto')
    emit('session.execution.succeeded')
    await until(() => !entries.size)
  })

  it('D18: 결과가 대기 중일 때 멈춘 뒤 다시 읽어도 앱의 설정을 붙들지 않는다', async () => {
    const { entries, inbox } = server.session(S)
    const at = server.now()
    await hand([accepted('첫째')], 'SESSION')
    deliver('첫째')
    emit('session.execution.started', {}, at)
    emit('session.step.started', { ...M, model: MODEL }, at + 1)
    inbox.push({
      id: 'auto_keep',
      type: 'synthetic',
      payload: { text: '<결과>' },
      delivery: 'queue'
    })
    emit(
      'session.inbox.enqueued',
      {
        inboxID: 'auto_keep',
        item: { type: 'synthetic', payload: { text: '<결과>' }, delivery: 'queue' }
      },
      at + 2
    )
    emit('session.execution.interrupted', { reason: 'user' }, at + 3)
    await until(() => !entries.size)
    server.reconnect()
    await pause(30)
    expect(entries.size).toBe(0)
  })
})

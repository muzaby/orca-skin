// 0348 VP-07 UT — OpenCode 채널 배선(목록 B · §11 UT 표): deliver · bind · 배치 전 신호 · 하네스 입력 삽입 ·
// root 승인 대기 · 하위 세션·자동 승인·질문 · 실패·중단·닫기·끝 · 포트 prompt(키·text 밖·닫힌 뒤).
// 흉내 SSE 는 event 큐다. 응답을 기다리는 사례는 vi.waitFor 로 상태만 본다(ΔV1 D-007).
import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi, type Mock } from 'vitest'
import type { AcpSessionUpdate } from '../../../../shared/acp/v2'
import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { ACP_INVALID_PARAMS, ACP_ORIGIN_META, ACP_REQUEST_CANCELLED } from '../../common/acp-port'
import { acpApprovalClient } from '../../common/acp-requests.testfixture'
import { assistantMessage, openCodeEvent as event, textPart } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

type Note = { sessionId: string; update: AcpSessionUpdate }

/** 상태 대기 — 간격 2ms(0348 D-009): 변이가 상태를 깨면 실패가 빨리 난다. */
const waitState = (fn: () => void, options?: { timeout?: number }): Promise<void> =>
  vi.waitFor(fn, { interval: 2, ...options })

/** SSE 흉내 — push 한 이벤트를 순서대로 낸다. fail·end 는 스트림을 끊는다. */
function eventQueue(returnGate?: Promise<void>): {
  push(value: Event): void
  fail(error: unknown): void
  end(): void
  iterator: AsyncIterableIterator<Event>
} {
  const items: Array<{ value?: IteratorResult<Event>; error?: { value: unknown } }> = []
  let wake: (() => void) | undefined
  const notify = (): void => {
    const w = wake
    wake = undefined
    w?.()
  }
  const iterator = {
    async next(): Promise<IteratorResult<Event>> {
      while (items.length === 0) await new Promise<void>((resolve) => (wake = resolve))
      const item = items.shift()!
      if (item.error) throw item.error.value
      return item.value!
    },
    async return(): Promise<IteratorResult<Event>> {
      await returnGate
      return { done: true, value: undefined }
    },
    [Symbol.asyncIterator]() {
      return this
    }
  }
  return {
    push(value) {
      items.push({ value: { done: false, value } })
      notify()
    },
    fail(error) {
      items.push({ error: { value: error } })
      notify()
    },
    end() {
      items.push({ value: { done: true, value: undefined } })
      notify()
    },
    iterator
  }
}

interface Harness {
  live: LiveTurn
  drained: Promise<void>
  queue: ReturnType<typeof eventQueue>
  notes: Note[]
  log: string[]
  promptAsync: Mock<(...args: unknown[]) => Promise<unknown>>
  reply: Mock<() => Promise<object>>
  abort: Mock<() => Promise<object>>
  create: Mock<() => Promise<{ data: { id: string } }>>
  updates(): AcpSessionUpdate[]
}

function harness(
  options: {
    sessionId?: string
    promptAsync?: (...args: unknown[]) => Promise<unknown>
    requestApproval?: TurnRequest['requestApproval']
    preferences?: () => { autoApprovePermissions?: boolean } | undefined
    signal?: AbortController
    mcpExcluded?: string[]
    replyError?: unknown
    returnGate?: Promise<void>
  } = {}
): Harness {
  const queue = eventQueue(options.returnGate)
  const notes: Note[] = []
  const log: string[] = []
  const promptAsync = vi.fn(
    (options.promptAsync ?? (async () => ({}))) as (...args: unknown[]) => Promise<unknown>
  )
  const reply = vi.fn(async () => {
    if (options.replyError) throw options.replyError
    return {}
  })
  const abort = vi.fn(async () => ({}))
  const create = vi.fn(async () => ({ data: { id: 'ses_new' } }))
  const connection = {
    client: {
      session: { promptAsync, abort, create },
      permission: { reply }
    },
    prepare: async () => undefined,
    commands: async () => [],
    agents: async () => [],
    models: async () => [],
    mcp: async () => [],
    events: () => queue.iterator,
    mcpControl: {
      submit: async (_signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) =>
        dispatch(options.mcpExcluded ?? []),
      observeActivity: () => () => undefined,
      resourceActivityChanged: () => undefined,
      knownServers: () => ['jira']
    }
  } as unknown as OpenCodeClientLease
  const update = (n: Note): void => {
    notes.push(n)
    log.push(`update:${n.update.sessionUpdate}${'state' in n.update ? `:${n.update.state}` : ''}`)
  }
  const req = {
    sessionId: options.sessionId ?? 's1',
    cwd: 'C:/work',
    text: 'initial',
    extensions: { skills: [] },
    signal: options.signal?.signal,
    acpClient: options.requestApproval
      ? acpApprovalClient(options.requestApproval, { update })
      : { update }
  } as unknown as TurnRequest
  // 채널은 연결 확인 이벤트를 받은 뒤에야 첫 입력을 넘긴다(warm-fence 시험과 같은 순서).
  queue.push(event('server.connected', {}))
  const live = openCodeChannel(req, async () => connection, undefined, options.preferences as never)
  // 배치를 소비해야 펌프가 돈다 — 배치 순서를 같은 로그에 남긴다.
  const drained = (async () => {
    try {
      for await (const batch of live.eventBatches as AsyncIterable<ProviderMessageBatch>)
        log.push(`batch:${batch.events.map((e) => e.type).join(',')}`)
    } catch {
      // 닫힘·중단은 시험의 대상이 아니다.
    }
  })()
  return {
    live,
    drained,
    queue,
    notes,
    log,
    promptAsync,
    reply,
    abort,
    create,
    updates: () =>
      notes.map((n) => {
        const u = n.update as AcpSessionUpdate & { _meta?: Record<string, unknown> }
        if (!u._meta || !('com.orcinus-orca/segment' in u._meta)) return n.update
        const rest = { ...u._meta }
        delete rest['com.orcinus-orca/segment']
        if (Object.keys(rest).length === 0) {
          const withoutMeta = { ...u }
          delete withoutMeta._meta
          return withoutMeta as AcpSessionUpdate
        }
        return { ...u, _meta: rest } as AcpSessionUpdate
      })
  }
}

/** 첫 prompt 가 넘어갈 때까지 기다리고 그 messageID 를 낸다. */
async function messageIdOf(h: Harness, call: number): Promise<string> {
  await waitState(() => expect(h.promptAsync.mock.calls.length).toBeGreaterThan(call))
  return (h.promptAsync.mock.calls[call] as unknown as [{ messageID: string }])[0].messageID
}
const firstMessageId = (h: Harness): Promise<string> => messageIdOf(h, 0)

/** 응답의 결과를 시간 제한 안에서 낸다 — 멈춘 응답이 시험 시간을 잡아먹지 않게 한다(D-007). */
async function outcomeOf(
  promise: Promise<unknown>
): Promise<{ status: 'resolved'; value: unknown } | { status: 'rejected'; reason: unknown }> {
  const box: { status?: 'resolved' | 'rejected'; value?: unknown; reason?: unknown } = {}
  promise.then(
    (value) => {
      box.status = 'resolved'
      box.value = value
    },
    (reason: unknown) => {
      box.status = 'rejected'
      box.reason = reason
    }
  )
  await waitState(() => expect(box.status).toBeDefined())
  return box as never
}

const userMessage = (messageID: string, sessionID = 's1'): Event =>
  event('message.updated', {
    sessionID,
    info: { id: messageID, sessionID, role: 'user', time: { created: 1 } }
  } as never)
const stateOf = (updates: AcpSessionUpdate[]): string[] =>
  updates.flatMap((u) => (u.sessionUpdate === 'state_update' ? [u.state] : []))
const busy = (sessionID = 's1'): Event =>
  event('session.status', { sessionID, status: { type: 'busy' } } as never)
const idleStatus = (sessionID = 's1'): Event =>
  event('session.status', { sessionID, status: { type: 'idle' } } as never)
const permission = (id: string, sessionID = 's1', permissionName = 'write'): Event =>
  event('permission.asked', {
    id,
    sessionID,
    permission: permissionName,
    patterns: ['a.ts'],
    metadata: {},
    always: []
  } as never)
const questionAsked = (id: string, sessionID = 's1'): Event =>
  event('question.asked', {
    id,
    sessionID,
    questions: [
      {
        question: '고를까요?',
        header: '선택',
        options: [{ label: '예', description: '진행' }],
        multiple: false
      }
    ]
  } as never)
/** 하위 세션을 root 에 묶는 task 도구 조각 — 그 뒤 하위 세션의 승인이 대응 경로에 들어온다. */
const childSession = (parentMessageId: string, childId: string): Event[] => [
  event('message.updated', {
    sessionID: 's1',
    info: assistantMessage('s1', parentMessageId, 'a1')
  } as never),
  event('message.part.updated', {
    sessionID: 's1',
    part: {
      id: 'task-1',
      sessionID: 's1',
      messageID: 'a1',
      type: 'tool',
      callID: 'call-task',
      tool: 'task',
      state: { status: 'running', input: {}, metadata: { sessionId: childId }, time: { start: 1 } }
    }
  } as never)
]

describe('OpenCode 채널 — 넘긴 입력 · 삽입 · 하네스 입력 (0348 목록 B)', () => {
  it('초기 prompt 의 messageID 는 그 사용자 메시지 저장 때 삽입되고, running 보다 먼저 온다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toEqual(['running']))
    const inserted = h
      .updates()
      .findIndex((u) => u.sessionUpdate === 'user_message' && u.messageId === messageID)
    expect(inserted).toBeGreaterThanOrEqual(0)
    expect(h.updates()[inserted]).toMatchObject({ content: [{ type: 'text', text: 'initial' }] })
    expect(inserted).toBeLessThan(h.updates().findIndex((u) => u.sessionUpdate === 'state_update'))
    h.live.close()
  })

  it('acp.prompt 으로 넘긴 블록은 삽입 때 그대로 실린다', async () => {
    const h = harness()
    const first = await firstMessageId(h)
    h.queue.push(userMessage(first))
    h.queue.push(idleStatus())
    await waitState(() =>
      expect(h.updates().some((u) => u.sessionUpdate === 'user_message')).toBe(true)
    )
    const blocks = [
      { type: 'text', text: '첫 줄' },
      { type: 'text', text: '둘째 줄' }
    ]
    const pending = h.live.acp!.prompt({ sessionId: 's1', prompt: blocks } as never)
    const second = await messageIdOf(h, 1)
    h.queue.push(userMessage(second))
    expect(await outcomeOf(pending)).toEqual({ status: 'resolved', value: { messageId: second } })
    expect(
      h.updates().find((u) => u.sessionUpdate === 'user_message' && u.messageId === second)
    ).toMatchObject({
      content: blocks
    })
    h.live.close()
  })

  it('pushTurn 으로 넘긴 입력도 그 messageID 의 저장 때 삽입된다', async () => {
    const h = harness()
    const first = await firstMessageId(h)
    h.queue.push(userMessage(first))
    h.queue.push(idleStatus())
    await waitState(() =>
      expect(h.updates().some((u) => u.sessionUpdate === 'user_message')).toBe(true)
    )
    const pushed = h.live.pushTurn!({ text: '밀어 넣기' })
    const second = await messageIdOf(h, 1)
    h.queue.push(userMessage(second))
    await waitState(() =>
      expect(h.updates()).toContainEqual(
        expect.objectContaining({ sessionUpdate: 'user_message', messageId: second })
      )
    )
    void pushed.catch(() => undefined)
    h.live.close()
  })

  it('배치 전 신호: 프레임의 신호는 그 프레임의 배치가 나가기 전에 client 로 간다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    await waitState(() => expect(h.log).toContain('update:user_message'))
    h.queue.push(busy())
    // 본문 조각은 배치를 낸다 — 그 배치보다 앞서야 running 이 나간 것이다.
    h.queue.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', messageID, 'a1')
      } as never)
    )
    h.queue.push(
      event('message.part.updated', {
        sessionID: 's1',
        part: textPart('본문', { messageID: 'a1', sessionID: 's1' }),
        delta: '본문'
      } as never)
    )
    await waitState(() =>
      expect(h.log.some((entry) => entry === 'update:state_update:running')).toBe(true)
    )
    await waitState(() =>
      expect(
        h.log.some(
          (entry, index) =>
            index > h.log.indexOf('update:state_update:running') && entry.startsWith('batch:')
        )
      ).toBe(true)
    )
    const running = h.log.indexOf('update:state_update:running')
    const batchAfter = h.log.findIndex(
      (entry, index) => index > running && entry.startsWith('batch:')
    )
    expect(h.log.indexOf('update:user_message')).toBeLessThan(running)
    expect(running).toBeLessThan(batchAfter)
    h.live.close()
  })

  it('하네스가 스스로 넣은 입력(합성 텍스트)은 출처 meta 와 함께 삽입된다', async () => {
    const h = harness()
    const first = await firstMessageId(h)
    h.queue.push(userMessage(first))
    h.queue.push(busy())
    h.queue.push(userMessage('u-auto'))
    h.queue.push(
      event('message.part.updated', {
        sessionID: 's1',
        part: {
          id: 'syn-1',
          sessionID: 's1',
          messageID: 'u-auto',
          type: 'text',
          synthetic: true,
          text: '자동 입력'
        }
      } as never)
    )
    await waitState(() =>
      expect(h.updates()).toContainEqual(
        expect.objectContaining({ sessionUpdate: 'user_message', messageId: 'syn-1' })
      )
    )
    const injected = h
      .updates()
      .find((u) => u.sessionUpdate === 'user_message' && u.messageId === 'syn-1')
    expect(injected).toMatchObject({ content: [{ type: 'text', text: '자동 입력' }] })
    expect(
      (injected as { _meta?: Record<string, unknown> })._meta?.[ACP_ORIGIN_META]
    ).toMatchObject({ kind: 'automatic' })
    h.live.close()
  })
})

describe('OpenCode 채널 — 세션 id · 승인 대기 (0348 목록 B)', () => {
  it('새 세션은 session.create 의 id 로 bind 되고, 그 뒤 갱신은 그 id 로 나간다', async () => {
    const h = harness({ sessionId: '' })
    const messageID = await messageIdOf(h, 0)
    expect(h.create).toHaveBeenCalled()
    h.queue.push(busy('ses_new'))
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    expect(h.notes.every((n) => n.sessionId === 'ses_new')).toBe(true)
    h.queue.push(userMessage(messageID, 'ses_new'))
    h.live.close()
  })

  it('root 의 사용자 승인은 응답을 기다리는 동안만 requires_action 이고, 응답이 오면 running 이다', async () => {
    let approve: (value: unknown) => void = () => undefined
    const requestApproval = vi.fn(() => new Promise((resolve) => (approve = resolve)))
    const h = harness({
      requestApproval: requestApproval as unknown as TurnRequest['requestApproval']
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    h.queue.push(permission('perm_root'))
    await waitState(() => expect(stateOf(h.updates())).toContain('requires_action'))
    expect(requestApproval).toHaveBeenCalledTimes(1)
    expect(h.reply).not.toHaveBeenCalled()
    approve({ behavior: 'allow' })
    await waitState(() => expect(stateOf(h.updates()).at(-1)).toBe('running'))
    expect(h.reply).toHaveBeenCalledTimes(1)
    h.live.close()
  })

  it('하위 세션의 승인은 main 상태를 바꾸지 않는다', async () => {
    const requestApproval = vi.fn(() => new Promise(() => undefined))
    const h = harness({
      requestApproval: requestApproval as unknown as TurnRequest['requestApproval']
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    for (const frame of childSession(messageID, 'ses_child')) h.queue.push(frame)
    h.queue.push(permission('perm_child', 'ses_child'))
    await waitState(() => expect(requestApproval).toHaveBeenCalledTimes(1), { timeout: 500 })
    expect(stateOf(h.updates())).not.toContain('requires_action')
    h.live.close()
  })

  it('질문은 자동 승인 설정과 무관하게 사용자를 기다리고, 권한 응답을 보내지 않는다', async () => {
    const requestApproval = vi.fn(() => new Promise(() => undefined))
    const h = harness({
      requestApproval: requestApproval as unknown as TurnRequest['requestApproval'],
      preferences: () => ({ autoApprovePermissions: true })
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    h.queue.push(questionAsked('q-root'))
    await waitState(() => expect(stateOf(h.updates())).toContain('requires_action'))
    expect(h.reply).not.toHaveBeenCalled()
    h.live.close()
  })

  it('자동 승인 설정은 승인 요청마다 한 번만 읽고, 켜져 있으면 대기 신호를 내지 않는다', async () => {
    const requestApproval = vi.fn(() => new Promise(() => undefined))
    const preferences = vi.fn(() => ({ autoApprovePermissions: true }))
    const h = harness({
      requestApproval: requestApproval as unknown as TurnRequest['requestApproval'],
      preferences
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    h.queue.push(permission('perm_auto'))
    await waitState(() => expect(h.reply).toHaveBeenCalled())
    expect(stateOf(h.updates())).not.toContain('requires_action')
    expect(preferences).toHaveBeenCalledTimes(1)
    h.live.close()
  })
})

describe('OpenCode 채널 — 끝 · 실패 · 중단 · 닫기 · 포트 prompt (0348 목록 B)', () => {
  it('실행 중 스트림 실패(중단 아님)는 idle(error -32603) 로 끝나고, 값이 Error 가 아니면 String 으로 쓴다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    h.queue.fail('plain')
    await waitState(() =>
      expect(h.updates()).toContainEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'error',
        error: { code: -32603, message: 'plain' },
        _meta: {
          'com.orcinus-orca/error': {
            category: 'provider_connection_error',
            message:
              'OpenCode 응답이 실패했습니다. 모델 공급자와 서버 연결 상태를 확인한 뒤 다시 시도해 주세요.',
            provider: 'opencode',
            retryable: false
          }
        }
      })
    )
    h.live.close()
  })

  it('넘긴 prompt 가 진행 중에 거부되면 그 구간은 cancelled 로 끝나고, 채널이 물려 다음 prompt 는 -32800 이다', async () => {
    let calls = 0
    const h = harness({
      promptAsync: async () => {
        calls += 1
        if (calls === 2) throw new Error('요청 거부')
        return {}
      }
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    const rejected = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '거부될 입력' }]
    } as never)
    expect(await outcomeOf(rejected)).toMatchObject({ status: 'rejected' })
    // 거부는 채널을 물린다 — 구간은 닫힘으로 cancelled 로 끝난다.
    await waitState(() =>
      expect(h.updates()).toContainEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'cancelled'
      })
    )
    const after = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '뒤' }]
    } as never)
    expect(await outcomeOf(after)).toMatchObject({
      status: 'rejected',
      reason: { error: { code: ACP_REQUEST_CANCELLED } }
    })
    expect(h.promptAsync).toHaveBeenCalledTimes(2)
    h.live.close()
  })

  it('요청이 중단되면 구간은 오류가 아니라 idle(cancelled) 이다', async () => {
    const controller = new AbortController()
    const h = harness({ signal: controller })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    controller.abort()
    h.queue.push(
      event('session.error', { sessionID: 's1', error: { name: 'MessageAbortedError' } } as never)
    )
    h.queue.push(idleStatus())
    await waitState(() =>
      expect(h.updates()).toContainEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'cancelled'
      })
    )
    expect(h.updates().some((u) => 'stopReason' in u && u.stopReason === 'error')).toBe(false)
    h.live.close()
  })

  it('cancel 로 끝난 구간은 오류가 와도 idle(cancelled) 이고, 실행 중 cancel 은 세션 중단을 부른다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    await h.live.acp!.cancel({ sessionId: 's1' } as never)
    expect(h.abort).toHaveBeenCalledWith(
      expect.objectContaining({ sessionID: 's1' }),
      expect.anything()
    )
    h.queue.push(
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: '중단 뒤' } }
      } as never)
    )
    h.queue.push(idleStatus())
    await waitState(() =>
      expect(h.updates()).toContainEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'cancelled',
        _meta: {
          'com.orcinus-orca/error': {
            category: 'stream_error',
            message:
              'OpenCode 응답이 실패했습니다. 모델 공급자와 서버 연결 상태를 확인한 뒤 다시 시도해 주세요.',
            provider: 'opencode',
            retryable: false
          }
        }
      })
    )
    h.live.close()
  })

  it('닫힌 뒤 신호는 나가지 않고, 닫힌 채널의 cancel 은 세션을 중단하지 않으며, 입력은 -32800 으로 거부된다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    h.live.close()
    await waitState(() => expect(stateOf(h.updates()).at(-1)).toBe('idle'))
    const before = h.abort.mock.calls.length
    await h.live.acp!.cancel({ sessionId: 's1' } as never)
    expect(h.abort.mock.calls.length).toBe(before)
    const pending = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '늦은 입력' }]
    } as never)
    expect(await outcomeOf(pending)).toMatchObject({
      status: 'rejected',
      reason: { error: { code: ACP_REQUEST_CANCELLED } }
    })
  })

  it('스트림이 끝난 채널의 입력은 -32800 으로 거부되고 넘어가지 않는다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(idleStatus())
    await waitState(() =>
      expect(h.updates().some((u) => u.sessionUpdate === 'user_message')).toBe(true)
    )
    h.queue.end()
    expect(await outcomeOf(h.drained)).toMatchObject({ status: 'resolved' })
    const pending = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '끝난 뒤' }]
    } as never)
    expect(await outcomeOf(pending)).toMatchObject({
      status: 'rejected',
      reason: { error: { code: ACP_REQUEST_CANCELLED } }
    })
    expect(h.promptAsync).toHaveBeenCalledTimes(1)
    h.live.close()
  })

  it('같은 idempotencyKey 는 같은 응답을 돌려주고 한 번만 넘기며, text 밖 블록은 -32602 다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    const a = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '한 번' }],
      idempotencyKey: 'key-1'
    } as never)
    const b = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '한 번' }],
      idempotencyKey: 'key-1'
    } as never)
    expect(b).toBe(a)
    const second = await messageIdOf(h, 1)
    h.queue.push(userMessage(second))
    expect(await outcomeOf(a)).toEqual({ status: 'resolved', value: { messageId: second } })
    expect(h.promptAsync).toHaveBeenCalledTimes(2)
    const bad = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'resource', resource: { uri: 'file:///a', text: 'x' } }]
    } as never)
    expect(await outcomeOf(bad)).toMatchObject({
      status: 'rejected',
      reason: { error: { code: ACP_INVALID_PARAMS } }
    })
    h.live.close()
  })

  it('idempotencyKey 가 null 이면 키가 없는 것이므로 같은 응답으로 묶지 않는다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    const a = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'x' }],
      idempotencyKey: null
    } as never)
    const b = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'y' }],
      idempotencyKey: null
    } as never)
    expect(b).not.toBe(a)
    void a.catch(() => undefined)
    void b.catch(() => undefined)
    h.live.close()
  })

  it('거부된 prompt(text 밖 블록)의 키는 비워져서 같은 키의 다음 요청은 새로 넘긴다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    const rejected = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'resource', resource: { uri: 'file:///a', text: 'x' } }],
      idempotencyKey: 'key-2'
    } as never)
    expect(await outcomeOf(rejected)).toMatchObject({
      status: 'rejected',
      reason: { error: { code: ACP_INVALID_PARAMS } }
    })
    const retry = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '다시' }],
      idempotencyKey: 'key-2'
    } as never)
    const second = await messageIdOf(h, 1)
    h.queue.push(userMessage(second))
    expect(await outcomeOf(retry)).toEqual({ status: 'resolved', value: { messageId: second } })
    h.live.close()
  })
})

describe('OpenCode 채널 — 제외 도구 · 중단 판정 · 취소 (0348 목록 B ΔV2)', () => {
  it('제외된 MCP 도구의 승인은 자동 승인 설정을 읽지 않고 거부하며, 사용자를 기다리지 않는다', async () => {
    const requestApproval = vi.fn(() => new Promise(() => undefined))
    const preferences = vi.fn(() => ({ autoApprovePermissions: true }))
    const h = harness({
      mcpExcluded: ['jira'],
      requestApproval: requestApproval as unknown as TurnRequest['requestApproval'],
      preferences
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    h.queue.push(permission('perm_jira', 's1', 'jira_search'))
    await waitState(() => expect(h.reply).toHaveBeenCalled())
    expect(h.reply.mock.calls[0]).toEqual([
      expect.objectContaining({ requestID: 'perm_jira', reply: 'reject' }),
      expect.anything()
    ])
    expect(preferences).not.toHaveBeenCalled()
    expect(stateOf(h.updates())).not.toContain('requires_action')
    h.live.close()
  })

  it('제외된 MCP 도구의 root 승인은 requires_action 을 내지 않는다', async () => {
    const requestApproval = vi.fn(() => new Promise(() => undefined))
    const h = harness({
      mcpExcluded: ['jira'],
      requestApproval: requestApproval as unknown as TurnRequest['requestApproval']
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    h.queue.push(permission('perm_jira', 's1', 'jira_search'))
    await waitState(() => expect(h.reply).toHaveBeenCalled())
    expect(stateOf(h.updates())).not.toContain('requires_action')
    expect(requestApproval).not.toHaveBeenCalled()
    h.live.close()
  })

  it('running 뒤 승인 응답이 AbortError 로 실패하면 controller 가 끊겨 idle(cancelled) 이고 창에 turn.aborted 가 난다', async () => {
    const h = harness({
      replyError: Object.assign(new Error('응답 중단'), { name: 'AbortError' })
    })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    h.queue.push(permission('perm_abort'))
    await waitState(() => expect(h.reply).toHaveBeenCalled())
    // 실패한 응답이 controller 를 끊은 뒤에 다음 이벤트가 펌프를 깨운다.
    await new Promise((resolve) => setTimeout(resolve, 20))
    h.queue.push(idleStatus())
    await waitState(() => expect(h.log.some((line) => line.includes('turn.aborted'))).toBe(true))
    await waitState(() =>
      expect(h.updates()).toContainEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'cancelled'
      })
    )
    expect(h.updates().some((u) => 'stopReason' in u && u.stopReason === 'error')).toBe(false)
    expect(h.log).not.toContain('batch:error')
    h.live.close()
  })

  it('running 뒤 승인 응답이 다른 오류로 실패하면 idle(error -32603) 이고 메시지는 Error.message, 창에는 error 다', async () => {
    const h = harness({ replyError: new Error('boom') })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    h.queue.push(permission('perm_boom'))
    await waitState(() => expect(h.reply).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))
    h.queue.push(idleStatus())
    await waitState(() =>
      expect(h.updates()).toContainEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'error',
        error: { code: -32603, message: 'boom' },
        _meta: {
          'com.orcinus-orca/error': {
            category: 'provider_connection_error',
            message: 'boom',
            provider: 'opencode',
            retryable: false
          }
        }
      })
    )
    await waitState(() => expect(h.log).toContain('batch:error'))
    expect(h.log.some((line) => line.includes('turn.aborted'))).toBe(false)
    h.live.close()
  })

  it('running 뒤 요청이 AbortError 가 아닌 사유로 중단되면 idle(cancelled) 이고 창에 turn.aborted 가 난다', async () => {
    const controller = new AbortController()
    const h = harness({ signal: controller })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    controller.abort(new Error('중단 사유'))
    h.queue.push(idleStatus())
    await waitState(() =>
      expect(h.updates()).toContainEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'cancelled'
      })
    )
    await waitState(() => expect(h.log.some((line) => line.includes('turn.aborted'))).toBe(true))
    expect(h.log).not.toContain('batch:error')
    h.live.close()
  })

  it('세션이 정해진 뒤 첫 prompt 를 넘기는 중 cancel 하면 창에 turn.aborted 가 나고 error 도 stopReason error 도 없다', async () => {
    const h = harness({
      promptAsync: (...args: unknown[]) => {
        const options = args[1] as { signal?: AbortSignal } | undefined
        return new Promise((_resolve, reject) =>
          options?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('중단'), { name: 'AbortError' }))
          )
        )
      }
    })
    await firstMessageId(h)
    await h.live.acp!.cancel({ sessionId: 's1' } as never)
    await waitState(() => expect(h.log.some((line) => line.includes('turn.aborted'))).toBe(true))
    expect(h.log).not.toContain('batch:error')
    expect(h.updates().some((u) => 'stopReason' in u && u.stopReason === 'error')).toBe(false)
    h.live.close()
  })

  it('root 하네스 오류로 은퇴한 뒤 SSE 정리 전에 받은 prompt 는 -32800 이고 넘기지 않는다', async () => {
    let releaseReturn: () => void = () => undefined
    const returnGate = new Promise<void>((resolve) => (releaseReturn = resolve))
    const h = harness({ returnGate })
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    h.queue.push(
      event('message.updated', {
        sessionID: 's1',
        info: {
          ...assistantMessage('s1', messageID, 'a1'),
          error: { name: 'UnknownError', data: { message: 'denied' } }
        }
      } as never)
    )
    await waitState(() => expect(h.log).toContain('batch:error'))
    const rejected = h.live.acp!.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '은퇴 뒤' }]
    } as never)
    expect(await outcomeOf(rejected)).toMatchObject({
      status: 'rejected',
      reason: { error: { code: ACP_REQUEST_CANCELLED } }
    })
    expect(h.promptAsync).toHaveBeenCalledTimes(1)
    releaseReturn()
    h.live.close()
  })
})

describe('OpenCode 채널 — 하네스 입력 구별 (0348 목록 B ΔV2)', () => {
  it('하네스 입력이 아닌 root 이벤트(어시스턴트 본문 조각)는 사용자 메시지 삽입을 만들지 않는다', async () => {
    const h = harness()
    const messageID = await firstMessageId(h)
    h.queue.push(userMessage(messageID))
    h.queue.push(busy())
    await waitState(() => expect(stateOf(h.updates())).toContain('running'))
    const before = h.log.length
    h.queue.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', messageID, 'a1')
      } as never)
    )
    h.queue.push(
      event('message.part.updated', {
        sessionID: 's1',
        part: textPart('본문', { messageID: 'a1', sessionID: 's1' }),
        delta: '본문'
      } as never)
    )
    await waitState(() =>
      expect(h.log.slice(before).some((line) => line.startsWith('batch:'))).toBe(true)
    )
    expect(h.updates().filter((u) => u.sessionUpdate === 'user_message')).toHaveLength(1)
    h.live.close()
  })
})

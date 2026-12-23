import { describe, expect, it, vi } from 'vitest'
import type { Event } from '@opencode-ai/sdk/v2/client'
import type { AcpSessionUpdate } from '../../../../shared/acp/v2'
import {
  ACP_INTERNAL_ERROR,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsent
} from '../../common/acp-port'
import { acpPromptRequest } from '../../common/acp-prompt'
import { McpAdmissionError, type TurnRequest } from '../../common/turn'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'
import { assistantMessage, openCodeEvent as event } from './adapter.testfixture'

const waitState = (fn: () => void): Promise<void> => vi.waitFor(fn)

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function createQueue() {
  const items: Event[] = []
  let wake: (() => void) | undefined
  let finished = false
  return {
    push(ev: Event) {
      items.push(ev)
      wake?.()
      wake = undefined
    },
    finish() {
      finished = true
      wake?.()
      wake = undefined
    },
    iterator: (async function* () {
      for (;;) {
        while (items.length > 0) yield items.shift()!
        if (finished) return
        await new Promise<void>((resolve) => {
          wake = resolve
        })
      }
    })()
  }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function createHarness(
  options: {
    openOnly?: true
    sessionId?: string | null
    signal?: AbortController
    promptAsync?: (...args: unknown[]) => Promise<unknown>
    promptSync?: (...args: unknown[]) => Promise<unknown>
    mcpSubmit?: (signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) => Promise<void>
  } = {}
) {
  const queue = createQueue()
  const updates: AcpSessionUpdate[] = []
  const promptAsync = vi.fn(options.promptAsync ?? (async () => ({})))
  const promptSync = vi.fn(options.promptSync ?? (async () => ({})))
  const abort = vi.fn(async () => ({}))
  const create = vi.fn(async () => ({ data: { id: 'ses_created' } }))
  const connection = {
    client: {
      session: { promptAsync, prompt: promptSync, abort, create },
      permission: { reply: vi.fn(async () => ({})) }
    },
    prepare: async () => undefined,
    commands: async () => [],
    agents: async () => [],
    models: async () => [],
    mcp: async () => [],
    events: () => queue.iterator,
    mcpControl: {
      submit:
        options.mcpSubmit ??
        (async (_signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) => dispatch([])),
      observeActivity: () => () => undefined,
      resourceActivityChanged: () => undefined,
      knownServers: () => []
    }
  } as unknown as OpenCodeClientLease

  const req: TurnRequest = {
    sessionId: options.sessionId === undefined ? 's1' : options.sessionId,
    cwd: 'C:/work',
    text: 'initial',
    extensions: { skills: [] },
    ...(options.openOnly ? { openOnly: true as const } : {}),
    ...(options.signal ? { signal: options.signal.signal } : {}),
    acpClient: {
      update: (note) => updates.push(note.update),
      extension: () => undefined
    }
  }

  queue.push(event('server.connected', {}))
  const live = openCodeChannel(req, async () => connection)
  const drained = live.run().catch(() => ({}))

  return { live, queue, updates, promptAsync, promptSync, abort, create, drained }
}

const userMsg = (id: string, sessionID = 's1'): Event =>
  event('message.updated', {
    sessionID,
    info: { id, sessionID, role: 'user', time: { created: 1 } }
  } as never)

const idleEv = (sessionID = 's1'): Event =>
  event('session.status', { sessionID, status: { type: 'idle' } } as never)

describe('openCodeChannel.acp.prompt — 표 C6 (VP-01·09)', () => {
  it('openOnly 면 첫 prompt 전까지 세션을 만들지 않고 첫 묶음이 세션을 만든다', async () => {
    const h = createHarness({ openOnly: true, sessionId: null })
    await new Promise((r) => setImmediate(r))
    expect(h.create).not.toHaveBeenCalled()

    const p = h.live.acp!.prompt(acpPromptRequest('', { text: 'first' }, 'k1'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    expect(h.create).toHaveBeenCalledTimes(1)
    const msgId = (h.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(msgId, 'ses_created'))
    await expect(p).resolves.toEqual({ messageId: msgId })
    h.live.close()
  })

  it('지금 길(openOnly 아님) 채널에 온 prompt 는 세션을 다시 만들지 않고 넘긴다', async () => {
    const h = createHarness({ sessionId: null })
    await waitState(() => expect(h.create).toHaveBeenCalledTimes(1))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    const p = h.live.acp!.prompt(acpPromptRequest('ses_created', { text: 'next' }, 'k2'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(2))
    expect(h.create).toHaveBeenCalledTimes(1)
    const secondId = (h.promptAsync.mock.calls[1] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(secondId, 'ses_created'))
    await expect(p).resolves.toEqual({ messageId: secondId })
    h.live.close()
  })

  it('함께 온 앞 prompt 는 noReply 로 본 prompt 보다 앞 id 로 저장된다', async () => {
    const h = createHarness({ openOnly: true })
    const p1 = h.live.acp!.prompt(acpPromptRequest('s1', { text: '앞' }, 'pre'))
    const p2 = h.live.acp!.prompt(acpPromptRequest('s1', { text: '본' }, 'main'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    expect(h.promptSync).toHaveBeenCalledTimes(1)
    const syncArg = h.promptSync.mock.calls[0][0] as { messageID: string; noReply: boolean }
    const asyncArg = h.promptAsync.mock.calls[0][0] as { messageID: string }
    expect(syncArg.noReply).toBe(true)
    expect(syncArg.messageID < asyncArg.messageID).toBe(true)
    h.queue.push(userMsg(syncArg.messageID))
    h.queue.push(userMsg(asyncArg.messageID))
    await expect(Promise.all([p1, p2])).resolves.toHaveLength(2)
    h.live.close()
  })

  it('실패 은퇴(session.error) 뒤 prompt 는 restart 로 거부한다', async () => {
    const h = createHarness({ openOnly: true })
    const p1 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'ok' }, 'k1'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    const msgId = (h.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(msgId))
    await p1
    h.queue.push(
      event('session.error', {
        sessionID: 's1',
        error: { name: 'UnknownError', data: { message: 'boom' } }
      } as never)
    )
    const outcome = await h.drained
    const err = await h.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'after' }, 'k2'))
      .catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('restart')
    expect(outcome).toBeDefined()
    h.live.close()
  })

  it('실행이 끝난 뒤(ended)와 요청 신호 중단 뒤 각각 failed 로 거부한다', async () => {
    const hEnded = createHarness({ openOnly: true })
    const p1 = hEnded.live.acp!.prompt(acpPromptRequest('s1', { text: 'ok' }, 'k1'))
    await waitState(() => expect(hEnded.promptAsync).toHaveBeenCalledTimes(1))
    const msgId = (hEnded.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    hEnded.queue.push(userMsg(msgId))
    await p1
    hEnded.queue.finish()
    await hEnded.drained
    const errEnded = await hEnded.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'after-end' }, 'k2'))
      .catch((e) => e)
    expect(acpPromptUnsent(errEnded)).toBe('failed')

    const ac = new AbortController()
    const hAborted = createHarness({ openOnly: true, signal: ac })
    ac.abort()
    const errAborted = await hAborted.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'after-abort' }, 'k3'))
      .catch((e) => e)
    expect(acpPromptUnsent(errAborted)).toBe('failed')
    hAborted.live.close()
  })

  it('MCP 입장 실패는 retry 로 거부하고 채널을 유지하며, Error/비-Error 실패는 원 메시지로 거부한다', async () => {
    let failAdmission = true
    const h = createHarness({
      openOnly: true,
      mcpSubmit: async (_sig, dispatch) => {
        if (failAdmission) throw new McpAdmissionError('입장 거부')
        await dispatch([])
      }
    })
    const errRetry = await h.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'one' }, 'k1'))
      .catch((e) => e)
    expect(acpPromptUnsent(errRetry)).toBe('retry')
    expect((errRetry as AcpPortError).cause).toBeInstanceOf(McpAdmissionError)

    failAdmission = false
    const p2 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'two' }, 'k2'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    const msgId = (h.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(msgId))
    await expect(p2).resolves.toEqual({ messageId: msgId })
    h.live.close()
  })

  it('첫 제출 HTTP 실패는 표지 없이 스트림 오류로, 이어지는 턴 비-Error 실패는 문자열 메시지로 failed + 채널 닫힘이다', async () => {
    const hFirst = createHarness({
      openOnly: true,
      promptAsync: async () => {
        throw new Error('first http fail')
      }
    })
    const firstErr = await hFirst.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'first' }, 'k1'))
      .catch((e) => e)
    expect(acpPromptUnsent(firstErr)).toBeUndefined()
    const firstOutcome = await hFirst.drained
    expect(
      hFirst.updates.some(
        (u) => u.sessionUpdate === 'state_update' && u.state === 'idle' && u.stopReason === 'error'
      ) || Boolean('unbound' in firstOutcome && firstOutcome.unbound)
    ).toBe(true)

    let failSecond = false
    const hCont = createHarness({
      openOnly: true,
      promptAsync: async () => {
        if (failSecond) throw 'non-error failure'
        return {}
      }
    })
    const p1 = hCont.live.acp!.prompt(acpPromptRequest('s1', { text: 'first' }, 'k1'))
    await waitState(() => expect(hCont.promptAsync).toHaveBeenCalledTimes(1))
    const id1 = (hCont.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    hCont.queue.push(userMsg(id1))
    hCont.queue.push(idleEv())
    await p1

    failSecond = true
    const contErr = await hCont.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'second' }, 'k2'))
      .catch((e) => e)
    expect(acpPromptUnsent(contErr)).toBe('failed')
    expect((contErr as AcpPortError).error.code).toBe(ACP_INTERNAL_ERROR)
    expect((contErr as AcpPortError).error.message).toBe('non-error failure')
    hCont.live.close()
  })

  it('넘기기 전 interrupt 는 retry 와 중단 알림을 내고, 넘긴 뒤 중단은 messageId 로 풀린다', async () => {
    let releaseMcp!: () => void
    const h = createHarness({
      openOnly: true,
      mcpSubmit: async (sig, dispatch) => {
        await new Promise<void>((resolve) => {
          releaseMcp = resolve
          sig.addEventListener('abort', () => resolve(), { once: true })
        })
        if (!sig.aborted) await dispatch([])
      }
    })
    const pBefore = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'before' }, 'k1'))
    await waitState(() => expect(releaseMcp).toBeDefined())
    await h.live.interrupt()
    releaseMcp()
    const err = await pBefore.catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('retry')
    expect((err as AcpPortError).error.code).toBe(ACP_REQUEST_CANCELLED)
    await h.drained
    expect(
      h.updates.some(
        (u) => u.sessionUpdate === 'state_update' && u.state === 'idle' && u.stopReason === 'error'
      )
    ).toBe(false)
    h.live.close()

    const hAfter = createHarness({ openOnly: true })
    const pAfter = hAfter.live.acp!.prompt(acpPromptRequest('s1', { text: 'after' }, 'k2'))
    await waitState(() => expect(hAfter.promptAsync).toHaveBeenCalledTimes(1))
    const msgId = (hAfter.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    await hAfter.live.interrupt()
    hAfter.queue.push(userMsg(msgId))
    await expect(pAfter).resolves.toEqual({ messageId: msgId })
    hAfter.live.close()
  })

  it('run() 이 이벤트 대기 중일 때 signal 이 중단되면 ended 전이라도 failed 로 거부한다', async () => {
    const ac = new AbortController()
    const h = createHarness({ openOnly: true, signal: ac })
    const p1 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'first' }, 'k1'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    const id1 = (h.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(id1))
    await p1
    // iterator.next() 가 멈춰 있어 ended 는 아직 false 다.
    ac.abort()
    const err = await h.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'aborted' }, 'k-sig'))
      .catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('failed')
    expect((err as AcpPortError).error.code).toBe(ACP_REQUEST_CANCELLED)
    h.live.close()
  })

  it('이어지는 턴에서 Error 인스턴스로 HTTP 실패 시 error.message 만 싣는다', async () => {
    let failSecond = false
    const h = createHarness({
      openOnly: true,
      promptAsync: async () => {
        if (failSecond) throw new Error('http boom')
        return {}
      }
    })
    const p1 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'first' }, 'k1'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    const id1 = (h.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(id1))
    h.queue.push(idleEv())
    await p1

    failSecond = true
    const err = await h.live
      .acp!.prompt(acpPromptRequest('s1', { text: 'second' }, 'k2'))
      .catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('failed')
    expect((err as AcpPortError).error.message).toBe('http boom')
    h.live.close()
  })

  it('이어지는 턴의 넘기기 전 interrupt 는 turn.aborted 를 내고 retry 로 거부한다', async () => {
    let holdSecond = false
    let releaseMcp!: () => void
    const h = createHarness({
      openOnly: true,
      mcpSubmit: async (sig, dispatch) => {
        if (holdSecond) {
          await new Promise<void>((resolve) => {
            releaseMcp = resolve
            sig.addEventListener('abort', () => resolve(), { once: true })
          })
          if (sig.aborted) throw new DOMException('aborted', 'AbortError')
        }
        await dispatch([])
      }
    })
    const p1 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'first' }, 'k1'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    const id1 = (h.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(id1))
    h.queue.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', id1, 'a1')
      } as never)
    )
    h.queue.push(idleEv())
    await p1
    await waitState(() =>
      expect(h.updates.some((u) => u.sessionUpdate === 'usage_update')).toBe(true)
    )

    holdSecond = true
    const p2 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'second' }, 'k2'))
    await waitState(() => expect(releaseMcp).toBeDefined())
    await h.live.interrupt()
    releaseMcp()
    const err = await p2.catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('retry')
    await waitState(() =>
      expect(
        h.updates.some(
          (u) => u.sessionUpdate === 'state_update' && u.state === 'idle' && u.stopReason === 'cancelled'
        )
      ).toBe(true)
    )
    h.live.close()
  })

  it('넘긴 뒤(responseOpen) interrupt 후 promptAsync 실패는 turn.aborted 를 내지 않고 failed 다', async () => {
    let releaseAsync!: () => void
    let rejectAsync!: (e: Error) => void
    let call = 0
    const h = createHarness({
      openOnly: true,
      promptAsync: () => {
        call += 1
        if (call === 1) return Promise.resolve({})
        return new Promise((resolve, reject) => {
          releaseAsync = () => resolve({})
          rejectAsync = reject
        })
      }
    })
    const p1 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'first' }, 'k1'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(1))
    const id1 = (h.promptAsync.mock.calls[0] as [{ messageID: string }])[0].messageID
    h.queue.push(userMsg(id1))
    h.queue.push(idleEv())
    await p1

    const p2 = h.live.acp!.prompt(acpPromptRequest('s1', { text: 'second' }, 'k2'))
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(2))
    await h.live.interrupt()
    rejectAsync(new Error('aborted after open'))
    const err = await p2.catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('failed')
    expect(
      h.updates.some(
        (u) => u.sessionUpdate === 'state_update' && u.state === 'idle' && u.stopReason === 'cancelled'
      )
    ).toBe(false)
    releaseAsync?.()
    h.live.close()
  })

  it('onMessageIds 직후 responseOpen 전 중단 예외가 나도 ids 가 있으면 거부하지 않는다', async () => {
    const queue = createQueue()
    const create = vi.fn(async () => ({ data: { id: 'ses_1' } }))
    const connection = {
      client: {
        session: {
          promptAsync: vi.fn(async () => ({})),
          prompt: vi.fn(async () => ({})),
          abort: vi.fn(async () => ({})),
          create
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
        submit: async (_s: AbortSignal, dispatch: (ids: string[]) => Promise<void>) => dispatch([]),
        observeActivity: () => () => undefined,
        resourceActivityChanged: () => undefined,
        knownServers: () => []
      }
    } as unknown as OpenCodeClientLease
    queue.push(event('server.connected', {}))
    let capturedId = ''
    const live = openCodeChannel(
      {
        sessionId: 's1',
        cwd: 'C:/work',
        text: 'initial',
        promptUuid: 'k1',
        extensions: { skills: [] },
        openOnly: true,
        recovery: {
          history: 'h',
          freshStart: true,
          onPrompt: (id) => {
            capturedId = id
            void live.interrupt()
            throw new Error('stop before responseOpen')
          }
        }
      },
      async () => connection
    )
    void live.run().catch(() => undefined)
    let rejected = false
    const p = live.acp!.prompt(acpPromptRequest('s1', { text: 'first' }, 'k1'))
    void p.catch(() => {
      rejected = true
    })
    await waitState(() => expect(capturedId).not.toBe(''))
    await new Promise((r) => setImmediate(r))
    expect(rejected).toBe(false)
    live.close()
  })
})

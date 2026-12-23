// 0363 IT-02 · AR-03 — OpenCode 채널은 백그라운드 사실을 ACP 확장 알림으로 낸다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 백그라운드 task 도구가 띄운 하위 세션 하나가 끝나는 흐름(0356 IT-02 와 같은 입력)에 bash 진행 갱신 둘을 더해, 채널이
// 해석한 사실(작업 시작 · 도구 호출 반환 · bash 진행 둘 · 작업 끝 알림)이 받은 차례로 `_com.orcinus-orca/background_fact`
// (몸통 `fact`)로 온다. 둘째 bash 갱신은 갱신 없이 사실만 있는 해석 결과다. 알림 세션 = 사실의 세션(채널 세션)이다(0362
// D-015 · D-019). OpenCode 는 원본 기록을 내지 않는다.
// 사실은 그 사실을 해석한 하네스 신호의 ACP 갱신 바로 뒤, 다음 신호의 갱신 앞에 온다(0365 S-12 · D-073). 살아 있는
// 채널의 다음 제출에서 제출 응답 전에 받은 신호는 갱신과 사실이 함께 미뤄져, 서버가 입력을 받은 뒤 받은 차례로 온다.
// 서버가 거절하면 둘 다 버린다(0364 D-052).
// 0366 S-12(설계 턴): 처리기는 연결 너머에 있어 갱신을 받으며 어댑터를 되부르지 않는다(ADR-030) — 마지막 시험은 `닫기가 닿은
// 뒤의 신호는 내지 않는다`로 바뀌었다.

import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../../shared/acp/v2'
import type { TurnRequest } from '../../common/turn'
import { assistantMessage, openCodeEvent as event, textPart } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'
import { connectAcp } from '../../common/acp-connection.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

const FACT = '_com.orcinus-orca/background_fact'
const RECORD = '_com.orcinus-orca/provider_message'
type Json = Record<string, unknown>

const waitState = (fn: () => void): Promise<void> => vi.waitFor(fn, { interval: 2 })

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness(submit: () => Promise<unknown> = async () => ({})) {
  const items: Event[] = []
  let wake: (() => void) | undefined
  const push = (value: Event): void => {
    items.push(value)
    const w = wake
    wake = undefined
    w?.()
  }
  const iterator: AsyncIterableIterator<Event> = {
    async next(): Promise<IteratorResult<Event>> {
      while (items.length === 0) await new Promise<void>((resolve) => (wake = resolve))
      return { done: false, value: items.shift()! }
    },
    async return(): Promise<IteratorResult<Event>> {
      return { done: true, value: undefined }
    },
    [Symbol.asyncIterator]() {
      return this
    }
  }
  const notes: { sessionId: string; update: AcpSessionUpdate }[] = []
  const extensions: { sessionId: string; update: Json & { sessionUpdate: string } }[] = []
  // 받은 차례 — 사실은 종류와 단계, 이 세션의 ACP 갱신은 종류와 대상 · 상태. 백그라운드 목록만 바뀐 상태 갱신은 받는 즉시
  // 오므로 뺀다(0356).
  const order: string[] = []
  // 처리기가 갱신을 받는 자리 — 그 안에서 채널을 닫는 사례가 쓴다.
  const client: { received?: (label: string) => void } = {}
  const promptAsync = vi.fn(submit)
  const connection = {
    client: {
      session: {
        promptAsync,
        abort: vi.fn(async () => ({})),
        create: vi.fn(async () => ({ data: { id: 's1' } }))
      },
      permission: { reply: vi.fn(async () => ({})) }
    },
    prepare: async () => undefined,
    commands: async () => [],
    agents: async () => [],
    models: async () => [],
    mcp: async () => [],
    events: () => iterator,
    mcpControl: {
      submit: async (_signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) =>
        dispatch([]),
      observeActivity: () => () => undefined,
      resourceActivityChanged: () => undefined,
      knownServers: () => []
    }
  } as unknown as OpenCodeClientLease
  const req = {
    sessionId: 's1',
    cwd: 'C:/work',
    text: 'initial',
    extensions: { skills: [] }
  } as unknown as TurnRequest
  push(event('server.connected', {}))
  const live = connectAcp(
    openCodeChannel(req, async () => connection, undefined, undefined),
    {
      update: (note: { sessionId: string; update: AcpSessionUpdate }) => {
        notes.push(note)
        const update = note.update as unknown as Json
        if (note.sessionId !== 's1' || update.background !== undefined) return
        const label = [update.sessionUpdate, update.toolCallId, update.status ?? update.state]
          .filter(Boolean)
          .join(' ')
        order.push(`(${label})`)
        client.received?.(label)
      },
      extension: (note: { sessionId: string; update: Json & { sessionUpdate: string } }) => {
        const fact = note.update.fact as Json | undefined
        if (fact)
          order.push([fact.type, fact.toolUseId ?? '', fact.phase].filter(Boolean).join(' '))
        extensions.push(structuredClone(note))
      }
    }
  )
  void live.run().catch(() => undefined)
  const lists = (): unknown[] =>
    notes.flatMap((note) =>
      note.sessionId === 's1' &&
      note.update.sessionUpdate === 'state_update' &&
      note.update.background !== undefined
        ? [note.update.background]
        : []
    )
  return {
    push,
    live,
    promptAsync,
    notes,
    extensions,
    order,
    client,
    lists,
    async started(): Promise<string> {
      await waitState(() => expect(promptAsync).toHaveBeenCalled())
      const { messageID } = (promptAsync.mock.calls[0] as unknown as [{ messageID: string }])[0]
      push(
        event('message.updated', {
          sessionID: 's1',
          info: { id: messageID, sessionID: 's1', role: 'user', time: { created: 1 } }
        } as never)
      )
      push(event('session.status', { sessionID: 's1', status: { type: 'busy' } } as never))
      await waitState(() =>
        expect(
          notes.some(
            (note) =>
              note.update.sessionUpdate === 'state_update' && note.update.state === 'running'
          )
        ).toBe(true)
      )
      return messageID
    }
  }
}

const backgroundTask = (status: 'running' | 'completed', messageID = 'a1'): Event =>
  event('message.part.updated', {
    sessionID: 's1',
    part: {
      id: 'task-1',
      sessionID: 's1',
      messageID,
      type: 'tool',
      callID: 'call-task',
      tool: 'task',
      state: {
        status,
        input: { description: 'Inspect files', subagent_type: 'explore' },
        ...(status === 'completed' ? { output: 'Launched', title: 'Task' } : {}),
        metadata: { sessionId: 'ses_bg', jobId: 'job', background: true },
        time: status === 'completed' ? { start: 1, end: 2 } : { start: 1 }
      }
    }
  } as never)

const shell = (status: 'running' | 'completed', output: string, messageID = 'a1'): Event =>
  event('message.part.updated', {
    sessionID: 's1',
    part: {
      id: 'shell-1',
      sessionID: 's1',
      messageID,
      type: 'tool',
      callID: 'call-shell',
      tool: 'bash',
      state: {
        status,
        input: { command: 'ls' },
        ...(status === 'completed' ? { output, title: 'ls' } : {}),
        metadata: { output },
        time: status === 'completed' ? { start: 1, end: 2 } : { start: 1 }
      }
    }
  } as never)

describe('0363 IT-02 OpenCode 채널의 백그라운드 사실', () => {
  it('해석한 사실이 그 신호의 갱신 바로 뒤에 받은 차례로 확장 알림으로 오고, 알림 세션 = 사실 세션이다', async () => {
    const h = harness()
    const prompt = await h.started()
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', prompt, 'a1')
      } as never)
    )
    h.push(backgroundTask('completed'))
    // bash 시작(갱신 + 사실) 뒤 출력만 늘어난 갱신 — 둘째 해석 결과에는 갱신 없이 사실만 있다.
    h.push(shell('running', ''))
    h.push(shell('running', 'a.txt'))
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: {
          id: 'feed',
          sessionID: 's1',
          role: 'user',
          time: { created: 3 },
          agent: 'build',
          model: { providerID: 'p', modelID: 'm' }
        }
      } as never)
    )
    h.push(
      event('message.part.updated', {
        sessionID: 's1',
        part: textPart(
          '<task id="ses_bg" state="completed"><task_result>Done</task_result></task>',
          { id: 'feed-part', messageID: 'feed', synthetic: true }
        )
      } as never)
    )
    const facts = (): Json[] =>
      h.extensions.flatMap((note) => {
        if (note.update.sessionUpdate === RECORD)
          throw new Error('OpenCode 는 원본 기록을 내지 않는다')
        if (note.update.sessionUpdate !== FACT) return []
        expect(Object.keys(note.update).sort()).toEqual(['fact', 'sessionUpdate'])
        const fact = note.update.fact as Json
        expect(note.sessionId).toBe(fact.sessionId)
        return [fact]
      })
    await waitState(() => expect(facts()).toHaveLength(5))
    expect(h.order).toEqual([
      '(config_option_update)',
      '(session_info_update)',
      '(user_message)',
      '(state_update running)',
      '(subagent_update)',
      '(tool_call_content_chunk call-task)',
      '(tool_call_update call-task in_progress)',
      '(tool_call_update call-task completed)',
      'background.task call-task started',
      'background.call call-task returned',
      '(tool_call_update call-shell in_progress)',
      'background.call call-shell progress',
      'background.call call-shell progress',
      '(user_message)',
      'background.task call-task notification'
    ])
    const task = 'opencode:["job","call-task"]'
    expect(facts()).toEqual([
      expect.objectContaining({
        type: 'background.task',
        sessionId: 's1',
        taskId: task,
        phase: 'started',
        patch: expect.objectContaining({
          status: 'running',
          isBackgrounded: true,
          agentId: 'ses_bg'
        })
      }),
      expect.objectContaining({
        type: 'background.call',
        sessionId: 's1',
        toolUseId: 'call-task',
        phase: 'returned',
        patch: expect.objectContaining({ status: 'completed', mode: 'background', taskId: task })
      }),
      expect.objectContaining({
        type: 'background.call',
        toolUseId: 'call-shell',
        phase: 'progress',
        result: ''
      }),
      // 출력만 늘어난 갱신의 사실 — 그 해석 결과에는 ACP 갱신이 없다.
      expect.objectContaining({
        type: 'background.call',
        toolUseId: 'call-shell',
        phase: 'progress',
        result: 'a.txt'
      }),
      expect.objectContaining({
        type: 'background.task',
        sessionId: 's1',
        taskId: task,
        phase: 'notification',
        patch: expect.objectContaining({ status: 'completed' })
      })
    ])
    const sources = facts().map((fact) => fact.source as Json)
    expect(new Set(sources.map((value) => value.generation)).size).toBe(1)
    expect(sources.map((value) => value.sequence)).toEqual([1, 2, 3, 4, 5])
    expect(sources.every((value) => value.replay === false)).toBe(true)
  })

  /** 앞 응답을 끝낸 뒤 다음 입력을 넘기고, 서버가 답하기 전에 그 입력의 실행과 백그라운드 작업이 온다. */
  async function submitting(settle: (accept: () => void, reject: () => void) => void): Promise<{
    h: ReturnType<typeof harness>
    before: string[]
    after: string[]
    settled: unknown
  }> {
    let calls = 0
    let accept!: () => void
    let reject!: () => void
    const h = harness(() =>
      calls++ === 0
        ? Promise.resolve({})
        : new Promise((resolve, fail) => {
            accept = () => resolve({})
            reject = () => fail(new Error('서버가 받지 않았다'))
          })
    )
    const first = await h.started()
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', first, 'a1')
      } as never)
    )
    h.push(event('session.status', { sessionID: 's1', status: { type: 'idle' } } as never))
    await waitState(() =>
      expect(
        h.notes.some(
          (note) => note.update.sessionUpdate === 'state_update' && note.update.state === 'idle'
        )
      ).toBe(true)
    )
    const mark = h.order.length
    const pushed = h.live.pushTurn!({ text: 'second', promptUuid: 'p2' }).then(
      (outcome) => outcome,
      (error: unknown) => error
    )
    await waitState(() => expect(h.promptAsync).toHaveBeenCalledTimes(2))
    const { messageID: second } = (
      h.promptAsync.mock.calls[1] as unknown as [{ messageID: string }]
    )[0]
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: { id: second, sessionID: 's1', role: 'user', time: { created: 4 } }
      } as never)
    )
    h.push(event('session.status', { sessionID: 's1', status: { type: 'busy' } } as never))
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', second, 'a2')
      } as never)
    )
    h.push(backgroundTask('completed', 'a2'))
    h.push(shell('running', '', 'a2'))
    // 채널이 이 이벤트들을 받았다 — 0356 백그라운드 목록 갱신은 받는 즉시 온다.
    await waitState(() => expect(h.lists().length).toBeGreaterThan(0))
    await h.live.acp.settled()
    const before = h.order.slice(mark)
    settle(accept, reject)
    const settled = await pushed
    await h.live.acp.settled()
    return { h, before, after: h.order.slice(mark), settled }
  }

  it('다음 제출의 응답 전에 받은 신호는 갱신과 사실이 함께 미뤄져, 받아들인 뒤 받은 차례로 온다', async () => {
    const { h, before, after } = await submitting((accept) => accept())
    expect(before).toEqual([])
    expect(after).toEqual([
      '(user_message)',
      '(subagent_update)',
      '(tool_call_content_chunk call-task)',
      '(tool_call_update call-task in_progress)',
      '(tool_call_update call-task completed)',
      'background.task call-task started',
      'background.call call-task returned',
      '(tool_call_update call-shell in_progress)',
      'background.call call-shell progress'
    ])
    const facts = h.extensions
      .filter((note) => note.update.sessionUpdate === FACT)
      .map((note) => note.update.fact as Json)
    expect(facts.map((fact) => (fact.source as Json).sequence)).toEqual([1, 2, 3])
    expect(facts.every((fact) => fact.sessionId === 's1')).toBe(true)
  })

  it('서버가 그 제출을 거절하면 미룬 갱신과 사실을 함께 버린다', async () => {
    const { h, before, after, settled } = await submitting((_accept, reject) => reject())
    expect(before).toEqual([])
    expect(after).toEqual([])
    expect(settled).toBeInstanceOf(Error)
    expect(h.extensions.filter((note) => note.update.sessionUpdate === FACT)).toEqual([])
  })
  it('처리기가 채널을 닫으면 그 뒤에 온 신호의 갱신도 사실도 내지 않는다', async () => {
    const h = harness()
    const first = await h.started()
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', first, 'a1')
      } as never)
    )
    const started = '(tool_call_update call-shell in_progress)'
    h.client.received = (label) => {
      if (`(${label})` !== started) return
      h.live.close()
      h.push(shell('completed', 'a.txt'))
    }
    h.push(shell('running', ''))
    await waitState(() => expect(h.order).toContain(started))
    await new Promise<void>((resolve) => setImmediate(resolve))
    await h.live.acp.settled()
    // 처리기가 닫기 전에 그 신호의 사실은 이미 나갔다 — 닫은 뒤에는 구간의 끝만 온다.
    expect(h.order.slice(h.order.indexOf(started))).toEqual([
      started,
      'background.call call-shell progress',
      '(state_update idle)'
    ])
  })
})

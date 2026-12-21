// 0363 IT-02 · AR-03 — OpenCode 채널은 백그라운드 사실을 ACP 확장 알림으로 낸다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 백그라운드 task 도구가 띄운 하위 세션 하나가 끝나는 흐름(0356 IT-02 와 같은 입력)에 bash 진행 갱신 둘을 더해, 채널이
// 해석한 사실(작업 시작 · 도구 호출 반환 · bash 진행 둘 · 작업 끝 알림)이 받은 차례로 `_com.orcinus-orca/background_fact`
// (몸통 `fact`)로 온다. 둘째 bash 갱신은 이벤트 없이 사실만 있는 해석 결과다. 알림 세션 = 사실의 세션(채널 세션)이고 옛
// 묶음 필드(`providerEvents`)는 없다(0362 D-015 · D-019). OpenCode 는 원본 기록을 내지 않는다.
// 사실은 그 사실을 해석한 이벤트의 묶음보다 먼저 온다 — 처리기가 그 묶음의 이벤트보다 먼저 넘기던 차례다(0362 D-008).
// 살아 있는 채널의 다음 제출에서 제출 응답 전에 받은 이벤트의 묶음은 입력 묶음 뒤로 미뤄지고, 그 묶음의 사실도 함께
// 미뤄진다(0363 D-038).

import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../../shared/acp/v2'
import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { assistantMessage, openCodeEvent as event, textPart } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

const FACT = '_com.orcinus-orca/background_fact'
const RECORD = '_com.orcinus-orca/provider_message'
const BATCH = '(batch)'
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
  const batches: ProviderMessageBatch[] = []
  // 받은 차례 — 사실 알림은 FACT, 묶음은 BATCH.
  const order: string[] = []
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
    extensions: { skills: [] },
    acpClient: {
      update: (note: { sessionId: string; update: AcpSessionUpdate }) => notes.push(note),
      extension: (note: { sessionId: string; update: Json & { sessionUpdate: string } }) => {
        if (note.update.sessionUpdate === FACT) order.push(FACT)
        extensions.push(structuredClone(note))
      }
    }
  } as unknown as TurnRequest
  push(event('server.connected', {}))
  const live: LiveTurn = openCodeChannel(req, async () => connection, undefined, undefined)
  void (async () => {
    for await (const batch of live.eventBatches as AsyncIterable<ProviderMessageBatch>) {
      batches.push(batch)
      order.push(BATCH)
    }
  })().catch(() => undefined)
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
    batches,
    order,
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

const shell = (status: 'running' | 'completed', output: string): Event =>
  event('message.part.updated', {
    sessionID: 's1',
    part: {
      id: 'shell-1',
      sessionID: 's1',
      messageID: 'a1',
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
  it('해석한 사실이 받은 차례로 그 묶음보다 먼저 확장 알림으로 오고, 알림 세션 = 사실 세션이며 묶음에는 옛 필드가 없다', async () => {
    const h = harness()
    const prompt = await h.started()
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', prompt, 'a1')
      } as never)
    )
    h.push(backgroundTask('completed'))
    // bash 시작(이벤트 + 사실) 뒤 출력만 늘어난 갱신 — 둘째 해석 결과에는 이벤트 없이 사실만 있다.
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
    // 사실은 그 묶음보다 먼저 온다 — 마지막 사실 뒤에도 그 사실의 묶음이 온다.
    await waitState(() => expect(h.order.at(-1)).toBe(BATCH))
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
      // 출력만 늘어난 갱신의 사실 — 그 해석 결과에는 이벤트가 없다.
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
    expect(h.batches.length).toBeGreaterThan(0)
    for (const batch of h.batches) expect(batch).not.toHaveProperty('providerEvents')
  })

  it('다음 제출의 응답 전에 받은 사실은 그 묶음과 함께 미뤄져, 입력 묶음 뒤 · 그 묶음보다 먼저 온다', async () => {
    let calls = 0
    let accept: (() => void) | undefined
    const h = harness(() =>
      calls++ === 0 ? Promise.resolve({}) : new Promise((resolve) => (accept = () => resolve({})))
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
    void h.live.pushTurn!({ text: 'second', promptUuid: 'p2' })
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
    // 채널이 이 이벤트를 받았다 — 0356 백그라운드 목록 갱신은 받는 즉시 온다.
    await waitState(() => expect(h.lists().length).toBeGreaterThan(0))
    // 받은 차례 — 사실 · 입력 묶음(input.echo) · 그 밖의 묶음. 다음 제출 뒤만 본다.
    const timeline = (): string[] => {
      let k = 0
      return h.order
        .map((entry) =>
          entry === FACT
            ? 'fact'
            : h.batches[k++]!.events.some((value) => value.type === 'input.echo')
              ? 'echo'
              : 'batch'
        )
        .slice(mark)
    }
    expect(timeline()).toEqual([])
    accept!()
    await waitState(() => expect(timeline().filter((value) => value === 'fact')).toHaveLength(2))
    await waitState(() => expect(h.order.at(-1)).toBe(BATCH))
    const seen = timeline()
    expect(seen[0]).toBe('echo')
    expect(seen.slice(seen.indexOf('fact'), seen.lastIndexOf('fact') + 2)).toEqual([
      'fact',
      'fact',
      'batch'
    ])
    const facts = h.extensions
      .filter((note) => note.update.sessionUpdate === FACT)
      .map((note) => note.update.fact as Json)
    expect(facts).toEqual([
      expect.objectContaining({ type: 'background.task', sessionId: 's1', phase: 'started' }),
      expect.objectContaining({ type: 'background.call', sessionId: 's1', phase: 'returned' })
    ])
  })
})

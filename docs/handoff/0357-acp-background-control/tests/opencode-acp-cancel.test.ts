// 0357 IT-02 · AR-02 — OpenCode 채널은 작업을 하나씩 멈추지 못한다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// OpenCode 는 개별 하위 작업 중단을 지원하지 않는다 — 백그라운드 하위 세션을 알릴 때 cancel 능력을 싣지 않고, 포트에
// `terminal/cancel` · `tool_call/cancel` · 확장 요청이 없다. 처리기는 cancel 능력이 없는 대상을 멈추지 않는다(ADR-025).

import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../../shared/acp/v2'
import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { assistantMessage, openCodeEvent as event } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

const waitState = (fn: () => void): Promise<void> => vi.waitFor(fn, { interval: 2 })

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness() {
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
  const promptAsync = vi.fn(async () => ({}))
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
      update: (note: { sessionId: string; update: AcpSessionUpdate }) => notes.push(note)
    }
  } as unknown as TurnRequest
  push(event('server.connected', {}))
  const live: LiveTurn = openCodeChannel(req, async () => connection, undefined, undefined)
  void (async () => {
    for await (const _ of live.eventBatches as AsyncIterable<ProviderMessageBatch>) void _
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
    live,
    push,
    notes,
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

const backgroundTask = (status: 'running' | 'completed'): Event =>
  event('message.part.updated', {
    sessionID: 's1',
    part: {
      id: 'task-1',
      sessionID: 's1',
      messageID: 'a1',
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

describe('0357 IT-02 OpenCode 채널의 작업 중지', () => {
  it('백그라운드 하위 세션은 cancel 능력 없이 알리고, 포트에 개별 중지·확장 요청이 없다', async () => {
    const h = harness()
    const prompt = await h.started()
    expect(h.lists()).toEqual([])
    h.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', prompt, 'a1')
      } as never)
    )
    h.push(backgroundTask('completed'))
    await waitState(() =>
      expect(h.lists()).toEqual([[{ type: 'subagent', sessionId: 'subagent:call-task' }]])
    )
    const announced = h.notes.filter((note) => note.update.sessionUpdate === 'subagent_update')
    expect(announced.length).toBeGreaterThan(0)
    for (const note of announced) expect(note.update).not.toHaveProperty('capabilities')
    expect(h.live.acp?.cancelTerminal).toBeUndefined()
    expect(h.live.acp?.cancelToolCall).toBeUndefined()
    expect(h.live.acp?.extension).toBeUndefined()
  })
})

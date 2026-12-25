// 0356 IT-02 · AR-02 — OpenCode 채널의 백그라운드 갱신(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// OpenCode 의 백그라운드 작업은 task 도구가 띄운 백그라운드 하위 세션이다 — 목록 신호(스냅숏)가 없어 작업 단계가 목록을
// 바꾼다: 백그라운드 시작이 넣고(그 task 도구의 하위 세션 `subagent:<도구 id>` — 소개한 뒤) 끝(완료 알림 입력)이 뺀다
// (ADR-024). 백그라운드 작업이 없으면 상태 갱신은 목록을 싣지 않는다.
// 0366 S-12(설계 턴): 채널의 갱신을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../../shared/acp/v2'
import type { LiveTurn } from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { assistantMessage, openCodeEvent as event, textPart } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'
import { connectAcp } from '../../common/acp-connection.testfixture'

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
    extensions: { skills: [] }
  } as unknown as TurnRequest
  push(event('server.connected', {}))
  const live: LiveTurn = connectAcp(
    openCodeChannel(req, async () => connection, undefined, undefined),
    {
      update: (note: { sessionId: string; update: AcpSessionUpdate }) => notes.push(note)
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

describe('0356 IT-02 OpenCode 채널의 백그라운드 갱신', () => {
  it('백그라운드 하위 세션 — 소개한 뒤 목록에 넣고, 완료 알림 입력이 목록에서 뺀다', async () => {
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
    const introduced = h.notes.findIndex(
      (note) =>
        note.update.sessionUpdate === 'subagent_update' &&
        note.update.sessionId === 'subagent:call-task'
    )
    const listed = h.notes.findIndex(
      (note) => note.update.sessionUpdate === 'state_update' && note.update.background !== undefined
    )
    expect(introduced).toBeGreaterThanOrEqual(0)
    expect(introduced).toBeLessThan(listed)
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
    await waitState(() =>
      expect(h.lists()).toEqual([[{ type: 'subagent', sessionId: 'subagent:call-task' }], []])
    )
  })
})

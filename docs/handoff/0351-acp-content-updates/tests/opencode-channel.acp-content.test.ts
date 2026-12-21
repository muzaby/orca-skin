// 0351 IT-02 · AR-02 — OpenCode 채널이 SSE 이벤트의 내용을 ACP 갱신으로 낸다(보호 시험 · 설계 턴 작성(ΔV1),
// 구현자 수정 불가). OpenCode CLI 없이 채널을 흉내 연결(SSE 큐 · 가짜 client)로 돌린다 — CLI 가 없는 환경에서도
// 배선을 판정한다(0351 ΔV1 D-017). 흉내 연결 모양은 0348 채널 UT(`channel.acp-port.test.ts`)와 같다.

import type { Event } from '@opencode-ai/sdk/v2/client'
import { expect, it, vi } from 'vitest'
import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
import type { AcpClientPort } from '../../common/acp-port'
import type { TurnRequest } from '../../common/turn'
import { assistantMessage, openCodeEvent as event, textPart } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'

// 0360 S-12 정정(설계 턴): 수명 기계가 running 구간마다 구간 id 를 상태 갱신의 `_meta["com.orcinus-orca/segment"]` 로 싣는다
// (0360 D-006). 그 키의 뜻은 0360 ST-02(`acp-lifecycle.segment.test.ts`)가 보고, 이 시험은 기록할 때 그 키만 떼고 그대로 판정한다.
function withoutSegment<T extends { update: object }>(note: T): T {
  const meta = (note.update as { _meta?: Record<string, unknown> })._meta
  if (!meta || !('com.orcinus-orca/segment' in meta)) return note
  const rest = { ...meta }
  delete rest['com.orcinus-orca/segment']
  const update: Record<string, unknown> = { ...note.update }
  if (Object.keys(rest).length > 0) update._meta = rest
  else delete update._meta
  return { ...note, update } as T
}

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

type Note =
  Parameters<AcpClientPort['update']>[0] | Parameters<NonNullable<AcpClientPort['extension']>>[0]

function eventQueue(): { push(value: Event): void; iterator: AsyncIterableIterator<Event> } {
  const items: Event[] = []
  let wake: (() => void) | undefined
  const iterator = {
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

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness() {
  const queue = eventQueue()
  const notes: Note[] = []
  const promptAsync = vi.fn(async () => ({}))
  const connection = {
    client: {
      session: {
        promptAsync,
        abort: vi.fn(async () => ({})),
        create: vi.fn(async () => ({ data: { id: 'ses_new' } }))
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
    sessionId: 's1',
    cwd: 'C:/work',
    text: 'initial',
    extensions: { skills: [] },
    acpClient: {
      update: (note: Note) => notes.push(withoutSegment(note)),
      extension: (note: Note) => notes.push(withoutSegment(note))
    }
  } as unknown as TurnRequest
  queue.push(event('server.connected', {}))
  const live: LiveTurn = openCodeChannel(req, async () => connection)
  void (async () => {
    try {
      for await (const batch of live.eventBatches as AsyncIterable<ProviderMessageBatch>) void batch
    } catch {
      // 닫힘은 시험의 대상이 아니다.
    }
  })()
  return { queue, notes, promptAsync, live }
}

const waitState = (fn: () => void): Promise<void> => vi.waitFor(fn, { interval: 2 })

it('0351 IT-02 OpenCode 채널 — 삽입 · running 뒤 본문 조각·완성 · 도구 시작/완료 · 재시도 알림, idle 이 마지막이다', async () => {
  const h = harness()
  await waitState(() => expect(h.promptAsync.mock.calls.length).toBeGreaterThan(0))
  const messageID = (h.promptAsync.mock.calls[0] as unknown as [{ messageID: string }])[0].messageID
  const part = (state: Record<string, unknown>): Event =>
    event('message.part.updated', {
      sessionID: 's1',
      part: {
        id: 'tool-part',
        sessionID: 's1',
        messageID: 'a1',
        type: 'tool',
        callID: 'call-1',
        tool: 'glob',
        state
      }
    } as never)
  h.queue.push(
    event('message.updated', {
      sessionID: 's1',
      info: { id: messageID, sessionID: 's1', role: 'user', time: { created: 1 } }
    } as never)
  )
  h.queue.push(event('session.status', { sessionID: 's1', status: { type: 'busy' } } as never))
  h.queue.push(
    event('message.updated', {
      sessionID: 's1',
      info: assistantMessage('s1', messageID, 'a1')
    } as never)
  )
  h.queue.push(
    event('message.part.updated', {
      sessionID: 's1',
      part: textPart('hel', { messageID: 'a1' })
    } as never)
  )
  h.queue.push(
    event('message.part.updated', {
      sessionID: 's1',
      part: textPart('hello', { messageID: 'a1', time: { start: 1, end: 2 } })
    } as never)
  )
  h.queue.push(part({ status: 'running', input: { pattern: '*.ts' }, time: { start: 1 } }))
  h.queue.push(
    part({
      status: 'completed',
      input: { pattern: '*.ts' },
      output: 'a.ts',
      title: 'Glob',
      metadata: { count: 1 },
      time: { start: 1, end: 3 }
    })
  )
  h.queue.push(
    event('session.status', {
      sessionID: 's1',
      status: { type: 'retry', attempt: 2, message: 'overloaded', next: 0 }
    } as never)
  )
  h.queue.push(event('session.status', { sessionID: 's1', status: { type: 'idle' } } as never))
  await waitState(() => {
    const last = h.notes.at(-1)?.update
    expect(last).toMatchObject({ sessionUpdate: 'state_update', state: 'idle' })
  })
  // 0352 ΔV: 설정 옵션 갱신(ADR-020)은 0352 시험이 본다 — 여기서는 내용·수명 갱신의 차례만 본다.
  // 0362 S-12: 세션 확정(session_info_update)은 0362 IT-04 가 본다.
  const notes = h.notes.filter(
    (note) =>
      note.update.sessionUpdate !== 'usage_update' &&
      note.update.sessionUpdate !== 'config_option_update' &&
      note.update.sessionUpdate !== 'session_info_update'
  )
  expect(new Set(notes.map((note) => note.sessionId))).toEqual(new Set(['s1']))
  expect(notes.map((note) => note.update.sessionUpdate)).toEqual([
    'user_message',
    'state_update',
    'agent_message_chunk',
    'agent_message_chunk',
    'agent_message',
    'tool_call_update',
    'tool_call_update',
    'notice',
    'state_update'
  ])
  const [inserted, running, first, second, message, started, completed, notice, idle] = notes.map(
    (note) => note.update
  )
  expect(inserted).toMatchObject({ messageId: messageID })
  expect(running).toEqual({ sessionUpdate: 'state_update', state: 'running' })
  expect(first).toMatchObject({ content: { type: 'text', text: 'hel' } })
  expect(second).toMatchObject({ content: { type: 'text', text: 'lo' } })
  const id = (first as { messageId: string }).messageId
  expect((second as { messageId: string }).messageId).toBe(id)
  expect(message).toMatchObject({ messageId: id, content: [{ type: 'text', text: 'hello' }] })
  expect(started).toMatchObject({
    toolCallId: 'call-1',
    name: 'Glob',
    kind: 'search',
    status: 'in_progress',
    _meta: { 'com.orcinus-orca/providerTool': { name: 'glob' } }
  })
  expect(completed).toMatchObject({ toolCallId: 'call-1', status: 'completed', rawOutput: 'a.ts' })
  expect(notice).toMatchObject({
    sessionUpdate: 'notice',
    severity: 'warning',
    title: '재시도 2',
    description: 'overloaded'
  })
  expect(idle).toEqual({ sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' })
  // 닫기만 한다 — 흉내 SSE 큐는 끝을 내지 않아 배치 소비가 닫기 뒤에도 기다릴 수 있다.
  h.live.close()
})

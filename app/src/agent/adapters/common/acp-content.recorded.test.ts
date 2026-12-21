// 0351 IT-01 · AR-01 — 어댑터 출력 → ACP v2 내용 갱신 대응(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 두 하네스가 같은 대응(`createAcpContent`)을 쓴다. 어댑터 출력 열을 대응에 넣고, 하네스 신호 하나의 수명 신호와
// 내용 신호를 `withAcpContent` 차례로 수명 기계에 넣어 client 가 받는 알림 열을 본다. id 는 주입한 차례 값이다.
// ΔV1(D-015): 확장 알림의 타입은 포트(`AcpClientPort`)에서 얻는다 — 확장 타입 모듈의 위치에 기대지 않는다.

import { describe, expect, it } from 'vitest'
import type { NormalizedEvent } from '../../../shared/ipc'
import { acpChildSession, acpToolKind, createAcpContent } from './acp-content'
import { createAcpLifecycle } from './acp-lifecycle'
import { withAcpContent, type AcpClientPort, type AcpLifecycleSignal } from './acp-port'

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

type Note =
  Parameters<AcpClientPort['update']>[0] | Parameters<NonNullable<AcpClientPort['extension']>>[0]

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(bound = 'main') {
  const notes: Note[] = []
  let n = 0
  const content = createAcpContent(() => `id-${++n}`)
  const lifecycle = createAcpLifecycle(
    {
      update: (note) => notes.push(withoutSegment(note)),
      extension: (note) => notes.push(withoutSegment(note))
    },
    bound
  )
  const feed = (events: NormalizedEvent[], signals: AcpLifecycleSignal[] = []): void => {
    for (const signal of withAcpContent(signals, content.map(events))) lifecycle.apply(signal)
  }
  return { notes, feed, lifecycle }
}

const S = 'sess'
const delta = (text: string, parentToolRunId?: string): NormalizedEvent => ({
  type: 'message.delta',
  sessionId: S,
  delta: { text },
  ...(parentToolRunId ? { parentToolRunId } : {})
})
const completed = (text: string, extra: Partial<NormalizedEvent> = {}): NormalizedEvent =>
  ({ type: 'message.completed', sessionId: S, message: { text }, ...extra }) as NormalizedEvent
const started = (
  toolRunId: string,
  toolName: string,
  args: unknown = {},
  parentToolRunId?: string
): NormalizedEvent => ({
  type: 'tool.call.started',
  sessionId: S,
  toolRunId,
  toolName,
  args,
  ...(parentToolRunId ? { parentToolRunId } : {})
})
const done = (toolRunId: string, extra: Record<string, unknown> = {}): NormalizedEvent =>
  ({
    type: 'tool.call.completed',
    sessionId: S,
    toolRunId,
    result: 'out',
    isError: false,
    ...extra
  }) as NormalizedEvent
const task = (toolUseId: string, extra: Record<string, unknown>): NormalizedEvent =>
  ({ type: 'subagent.task', sessionId: S, toolUseId, ...extra }) as NormalizedEvent
const at = (sessionId: string, update: Record<string, unknown>): Note =>
  ({ sessionId, update }) as unknown as Note

describe('0351 IT-01 어댑터 출력 → ACP 내용 갱신', () => {
  it('본문 조각과 완성은 같은 messageId 이고, 사용량은 끝 앞에 오며, 끝 뒤 조각은 새 메시지다', () => {
    const r = rig()
    r.feed([], [{ kind: 'running' }])
    r.feed([delta('he'), delta('llo')])
    r.feed([completed('hello', { nativeMessageId: 'u1' })])
    const usage = { contextTokens: 1200, contextWindow: 200_000, costUsd: 0.12, outputTokens: 7 }
    r.feed(
      [{ type: 'telemetry', sessionId: S, usage }],
      [{ kind: 'ended', stopReason: 'end_turn' }]
    )
    r.feed([delta('next')])
    expect(r.notes).toEqual([
      at('main', { sessionUpdate: 'state_update', state: 'running' }),
      at('main', {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-1',
        content: { type: 'text', text: 'he' }
      }),
      at('main', {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-1',
        content: { type: 'text', text: 'llo' }
      }),
      at('main', {
        sessionUpdate: 'agent_message',
        messageId: 'id-1',
        content: [{ type: 'text', text: 'hello' }],
        _meta: { 'com.orcinus-orca/nativeMessageId': 'u1' }
      }),
      at('main', {
        sessionUpdate: 'usage_update',
        used: 1200,
        size: 200_000,
        cost: { amount: 0.12, currency: 'USD' },
        _meta: { 'com.orcinus-orca/usage': usage }
      }),
      at('main', { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }),
      at('main', {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-2',
        content: { type: 'text', text: 'next' }
      })
    ])
  })

  it('생각과 본문은 따로 열리고 닫힌다 — signature 는 _meta, 완성만 온 본문도 메시지다', () => {
    const r = rig()
    r.feed([
      { type: 'message.reasoning.delta', sessionId: S, delta: { text: 'a' } },
      delta('b'),
      { type: 'message.reasoning', sessionId: S, text: 'a', signature: 'sig' },
      completed('b'),
      completed('c')
    ])
    expect(r.notes).toEqual([
      at('main', {
        sessionUpdate: 'agent_thought_chunk',
        messageId: 'id-1',
        content: { type: 'text', text: 'a' }
      }),
      at('main', {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-2',
        content: { type: 'text', text: 'b' }
      }),
      at('main', {
        sessionUpdate: 'agent_thought',
        messageId: 'id-1',
        content: [{ type: 'text', text: 'a' }],
        _meta: { 'com.orcinus-orca/signature': 'sig' }
      }),
      at('main', {
        sessionUpdate: 'agent_message',
        messageId: 'id-2',
        content: [{ type: 'text', text: 'b' }]
      }),
      at('main', {
        sessionUpdate: 'agent_message',
        messageId: 'id-3',
        content: [{ type: 'text', text: 'c' }]
      })
    ])
  })

  it('오류·중단도 응답의 끝이라 열린 메시지를 닫는다', () => {
    const r = rig()
    r.feed([delta('a')])
    r.feed([
      {
        type: 'error',
        sessionId: S,
        error: { kind: 'unknown', message: 'x' }
      } as unknown as NormalizedEvent
    ])
    r.feed([delta('b')])
    r.feed([{ type: 'turn.aborted', sessionId: S, reason: 'user_cancelled' }])
    r.feed([delta('c')])
    // 0362 S-12: 오류는 수명 기계의 idle 에 분류를 싣는다(0362 IT-03 · IT-04) — 여기서는 메시지 id 만 본다.
    const ids = r.notes.flatMap((note) => {
      const id = (note.update as { messageId?: string }).messageId
      return id === undefined ? [] : [id]
    })
    expect(ids).toEqual(['id-1', 'id-2', 'id-3'])
  })

  it('도구 호출 — 시작 in_progress · 결과 completed/failed/cancelled · 철회 cancelled, 종류는 도구 이름으로 정한다', () => {
    const r = rig()
    const nonExecution = { source: 'sdk', kind: 'user-rejected' }
    r.feed([
      started('t1', 'Bash', { command: 'ls' }),
      done('t1'),
      started('t2', 'Read', { file_path: '/a' }),
      done('t2', { isError: true, result: 'nope', durationMs: 5 }),
      started('t3', 'Edit'),
      done('t3', { nonExecution, result: null }),
      { type: 'tool.call.retracted', sessionId: S, toolRunIds: ['t4'] }
    ])
    expect(r.notes).toEqual([
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't1',
        title: 'Bash',
        name: 'Bash',
        kind: 'execute',
        status: 'in_progress',
        rawInput: { command: 'ls' }
      }),
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't1',
        status: 'completed',
        rawOutput: 'out'
      }),
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't2',
        title: 'Read',
        name: 'Read',
        kind: 'read',
        status: 'in_progress',
        rawInput: { file_path: '/a' }
      }),
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't2',
        status: 'failed',
        rawOutput: 'nope',
        _meta: { 'com.orcinus-orca/durationMs': 5 }
      }),
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't3',
        title: 'Edit',
        name: 'Edit',
        kind: 'edit',
        status: 'in_progress',
        rawInput: {}
      }),
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't3',
        status: 'cancelled',
        rawOutput: null,
        // 0362 S-12: 실행 안 됨(cancelled)의 오류 여부는 `_meta` isError 로 간다(0362 IT-02).
        _meta: {
          'com.orcinus-orca/nonExecution': nonExecution,
          'com.orcinus-orca/isError': false
        }
      }),
      // 0362 S-12: 거둔 도구 호출은 cancelled 에 철회 표지를 싣는다(0362 IT-02).
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't4',
        status: 'cancelled',
        _meta: { 'com.orcinus-orca/retracted': true }
      })
    ])
    expect(
      [
        'Write',
        'MultiEdit',
        'grep',
        'Glob',
        'list',
        'WebFetch',
        'websearch',
        'ExitPlanMode',
        'Task',
        'mcp__x__y'
      ].map(acpToolKind)
    ).toEqual([
      'edit',
      'edit',
      'search',
      'search',
      'search',
      'fetch',
      'fetch',
      'switch_mode',
      'other',
      'other'
    ])
  })

  it('하위 에이전트 — 소개가 하위 세션의 첫 갱신보다 먼저 오고, 작업 단계는 하위 상태와 부모 쪽 거울로 간다', () => {
    const r = rig()
    const child = acpChildSession('t9')
    expect(child).toBe('subagent:t9')
    r.feed([started('t9', 'Agent', { description: 'Explore code', subagent_type: 'Explore' })])
    r.feed([
      task('t9', {
        phase: 'started',
        description: 'Explore code',
        subagentType: 'Explore',
        taskId: 'k1'
      })
    ])
    r.feed([delta('c', 't9'), completed('c', { parentToolRunId: 't9' })])
    r.feed([
      started('t10', 'Read', { file_path: '/b' }, 't9'),
      done('t10', { parentToolRunId: 't9' })
    ])
    r.feed([task('t9', { phase: 'progress', toolUses: 1, lastToolName: 'Read' })])
    r.feed([task('t9', { phase: 'settled', status: 'completed', durationMs: 30 })])
    r.feed([done('t9')])
    expect(r.notes).toEqual([
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't9',
        title: 'Agent',
        name: 'Agent',
        kind: 'other',
        status: 'in_progress',
        rawInput: { description: 'Explore code', subagent_type: 'Explore' }
      }),
      at('main', { sessionUpdate: 'subagent_update', sessionId: child, title: 'Explore code' }),
      at('main', {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 't9',
        content: { type: 'session', sessionId: child }
      }),
      at(child, { sessionUpdate: 'state_update', state: 'running' }),
      at('main', {
        sessionUpdate: 'subagent_update',
        sessionId: child,
        state: { state: 'running' },
        _meta: {
          'com.orcinus-orca/task': {
            phase: 'started',
            taskId: 'k1',
            subagentType: 'Explore',
            description: 'Explore code'
          }
        }
      }),
      at(child, {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-1',
        content: { type: 'text', text: 'c' }
      }),
      at(child, {
        sessionUpdate: 'agent_message',
        messageId: 'id-1',
        content: [{ type: 'text', text: 'c' }]
      }),
      at(child, {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't10',
        title: 'Read',
        name: 'Read',
        kind: 'read',
        status: 'in_progress',
        rawInput: { file_path: '/b' }
      }),
      at(child, {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't10',
        status: 'completed',
        rawOutput: 'out'
      }),
      at('main', {
        sessionUpdate: 'subagent_update',
        sessionId: child,
        _meta: { 'com.orcinus-orca/task': { phase: 'progress', toolUses: 1, lastToolName: 'Read' } }
      }),
      at(child, { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }),
      at('main', {
        sessionUpdate: 'subagent_update',
        sessionId: child,
        state: { state: 'idle', stopReason: 'end_turn' },
        _meta: {
          'com.orcinus-orca/task': { phase: 'settled', status: 'completed', durationMs: 30 }
        }
      }),
      at('main', {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't9',
        status: 'completed',
        rawOutput: 'out'
      })
    ])
  })

  it('작업 단계가 없는 하네스 — 첫 하위 갱신 앞에서 소개하고, 중첩 하위 세션은 부모 하위 세션에 소개한다', () => {
    const r = rig()
    r.feed([started('t1', 'task', { description: '조사' })])
    r.feed([delta('x', 't1')])
    r.feed([started('t2', 'task', {}, 't1')])
    r.feed([delta('y', 't2')])
    r.feed([{ type: 'tool.call.retracted', sessionId: S, toolRunIds: ['t2'] }])
    const c1 = acpChildSession('t1')
    const c2 = acpChildSession('t2')
    expect(r.notes.slice(1)).toEqual([
      at('main', { sessionUpdate: 'subagent_update', sessionId: c1, title: '조사' }),
      at('main', {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 't1',
        content: { type: 'session', sessionId: c1 }
      }),
      at(c1, {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-1',
        content: { type: 'text', text: 'x' }
      }),
      at(c1, {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't2',
        title: 'task',
        name: 'task',
        kind: 'other',
        status: 'in_progress',
        rawInput: {}
      }),
      at(c1, { sessionUpdate: 'subagent_update', sessionId: c2 }),
      at(c1, {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 't2',
        content: { type: 'session', sessionId: c2 }
      }),
      at(c2, {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-2',
        content: { type: 'text', text: 'y' }
      }),
      // 0362 S-12: 거둔 도구 호출은 cancelled 에 철회 표지를 싣는다(0362 IT-02).
      at(c1, {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't2',
        status: 'cancelled',
        _meta: { 'com.orcinus-orca/retracted': true }
      })
    ])
  })

  it('작업 실패는 하위 idle(error), 멈춤은 idle(cancelled)', () => {
    const r = rig()
    r.feed([task('a', { phase: 'settled', status: 'failed', summary: 'boom' })])
    r.feed([task('b', { phase: 'settled', status: 'stopped' })])
    const states = r.notes.filter((note) => note.update.sessionUpdate === 'state_update')
    expect(states).toEqual([
      at(acpChildSession('a'), {
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'error',
        error: { code: -32603, message: 'boom' }
      }),
      at(acpChildSession('b'), {
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'cancelled'
      })
    ])
  })

  it('압축은 compaction_update, 예약·산출물은 Orcinus orca 확장 종류로 확장 client 에 간다', () => {
    const r = rig()
    const schedules = [{ id: 'w1', schedule: '*/5 * * * *', recurring: true, prompt: 'p' }]
    const artifact = {
      publicationId: 'p1',
      artifactFileId: 'f1',
      title: 'r',
      filename: 'r.md',
      kind: 'markdown' as const,
      sizeBytes: 1,
      publishedAt: 1
    }
    r.feed([
      {
        type: 'session.compacted',
        sessionId: S,
        nativeMessageId: 'u7',
        trigger: 'auto',
        preTokens: 1000,
        postTokens: 100
      },
      { type: 'session.schedules', sessionId: S, schedules, pendingWakeup: false },
      { type: 'output.captured', sessionId: S, toolRunId: 't1', artifact }
    ])
    expect(r.notes).toEqual([
      at('main', {
        sessionUpdate: 'compaction_update',
        compactionId: 'id-1',
        status: 'completed',
        _meta: {
          'com.orcinus-orca/nativeMessageId': 'u7',
          'com.orcinus-orca/trigger': 'auto',
          'com.orcinus-orca/preTokens': 1000,
          'com.orcinus-orca/postTokens': 100
        }
      }),
      at('main', { sessionUpdate: '_com.orcinus-orca/schedules', schedules, pendingWakeup: false }),
      at('main', { sessionUpdate: '_com.orcinus-orca/output_captured', toolCallId: 't1', artifact })
    ])
  })

  it('수명 기계·처리기·창이 맡는 이벤트는 내용 갱신을 내지 않는다', () => {
    const r = rig()
    r.feed([
      { type: 'input.echo', sessionId: S, text: 'x', uuid: 'u' },
      { type: 'input.received', sessionId: S, text: 'x', origin: { kind: 'automatic' } },
      { type: 'response.boundary', sessionId: S, boundary: {} } as unknown as NormalizedEvent,
      { type: 'turn.ended', sessionId: S },
      { type: 'message.cancelled', sessionId: S, ids: ['a'] },
      { type: 'message.submitted', sessionId: S, ids: ['a'], submitted: true },
      {
        type: 'turn.retrying',
        sessionId: S,
        attempt: 1,
        maxRetries: 3,
        error: { kind: 'unknown', message: 'x' }
      } as unknown as NormalizedEvent,
      { type: 'telemetry', sessionId: S },
      { type: 'artifact.published', sessionId: S, artifact: {} } as unknown as NormalizedEvent
    ])
    expect(r.notes).toEqual([])
    // 0362 S-12: 세션 확정은 내용 대응이 `session_info_update` 의 `_meta` session 으로 싣는다(0362 IT-02).
    r.feed([{ type: 'session.updated', sessionId: S, patch: { model: 'm' } }])
    expect(r.notes).toEqual([
      at('main', {
        sessionUpdate: 'session_info_update',
        _meta: { 'com.orcinus-orca/session': { model: 'm' } }
      })
    ])
  })

  it('세션을 정하기 전 내용은 하위 세션 것까지 모았다가 정할 때 차례대로 보낸다', () => {
    const r = rig('')
    r.feed([started('t1', 'task'), delta('x', 't1')])
    expect(r.notes).toEqual([])
    r.lifecycle.bind('main')
    expect(r.notes.map((note) => [note.sessionId, note.update.sessionUpdate])).toEqual([
      ['main', 'tool_call_update'],
      ['main', 'subagent_update'],
      ['main', 'tool_call_content_chunk'],
      [acpChildSession('t1'), 'agent_message_chunk']
    ])
  })

  it('하네스 신호 하나의 차례 — running · 삽입 · 내용 · 끝', () => {
    const r = rig()
    r.feed(
      [delta('a')],
      [
        { kind: 'ended', stopReason: 'end_turn' },
        { kind: 'running' },
        { kind: 'inserted', messageId: 'm1' }
      ]
    )
    expect(r.notes.map((note) => note.update.sessionUpdate)).toEqual([
      'state_update',
      'user_message',
      'agent_message_chunk',
      'state_update'
    ])
    expect(r.notes[3]!.update).toEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'end_turn'
    })
  })
})

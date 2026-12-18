// 0359 VP-08 · MD-03 — 기록기 세션 이벤트 직접 소비 단위 시험(§10-D W1~W13, 가짜 DB · SQLite 없음).

import { describe, expect, it, vi } from 'vitest'
import type { TurnContext } from '../../../node/contracts/turn'
import type { DbQueries } from '../../infra/db/queries'
import { PRODUCT_SLUG } from '../../../shared/product'
import type { SessionEvent } from '../../../shared/session-events'
import { HistoryWriter } from './writer'

const META = 'com.orcinus-orca/'

interface FakeDbState {
  sessions: unknown[]
  messages: Array<{ id: number; sessionId: string; role: string; messageKey?: string }>
  parts: Array<Record<string, unknown>>
  upsertedTools: Array<{
    sessionId: string
    messageId: number
    toolRunId: string
    payloadJson: string
  }>
  updatedContent: Array<{ id: number; content: string }>
  completed: number[]
  previews: Array<{ sessionId: string; preview: string }>
  appendedContent: Array<{ id: number; text: string }>
  updatedToolInputs: unknown[]
  boundNative: Array<{ messageId: number; nativeId: string }>
  failures: unknown[]
}

function createFakeDb(): { db: DbQueries; state: FakeDbState } {
  let nextMessageId = 100
  const state: FakeDbState = {
    sessions: [],
    messages: [],
    parts: [],
    upsertedTools: [],
    updatedContent: [],
    completed: [],
    previews: [],
    appendedContent: [],
    updatedToolInputs: [],
    boundNative: [],
    failures: []
  }
  const db = {
    insertSession: vi.fn((arg: unknown) => state.sessions.push(arg)),
    getSessionById: vi.fn(() => undefined),
    findMessageByKey: vi.fn((sessionId: string, key: string) =>
      state.messages.find((m) => m.sessionId === sessionId && m.messageKey === key)
    ),
    appendMessage: vi.fn((arg: { sessionId: string; role: string; messageKey?: string }) => {
      const id = ++nextMessageId
      state.messages.push({ id, ...arg })
      return id
    }),
    appendPart: vi.fn((part: Record<string, unknown>) => state.parts.push(part)),
    upsertToolResultPartInSession: vi.fn(
      (sessionId: string, messageId: number, toolRunId: string, payloadJson: string) =>
        state.upsertedTools.push({ sessionId, messageId, toolRunId, payloadJson })
    ),
    updateMessageContent: vi.fn((id: number, content: string) =>
      state.updatedContent.push({ id, content })
    ),
    markMessageComplete: vi.fn((id: number) => state.completed.push(id)),
    updateSessionPreview: vi.fn((sessionId: string, preview: string) =>
      state.previews.push({ sessionId, preview })
    ),
    updateSessionProviderKey: vi.fn(),
    updateSessionTitle: vi.fn(),
    appendMessageContent: vi.fn((id: number, text: string) =>
      state.appendedContent.push({ id, text })
    ),
    updateToolCallInput: vi.fn((...args: unknown[]) => state.updatedToolInputs.push(args)),
    nativeHistory: {
      bind: vi.fn((messageId: number, nativeId: string) =>
        state.boundNative.push({ messageId, nativeId })
      )
    },
    commitTurnFailure: vi.fn((...args: unknown[]) => {
      state.failures.push(args)
      return args[1]
    })
  } as unknown as DbQueries
  return { db, state }
}

function makeTurn(overrides: Partial<TurnContext> = {}): TurnContext {
  return {
    agentKind: 'code',
    controller: new AbortController(),
    owner: null,
    live: null,
    titleAdapter: { id: 'claude', complete: async () => '' },
    providerKey: 'p1',
    pendingUserText: null,
    firstUserText: 'hello',
    pendingAttachmentViews: [],
    dbSessionId: 's1',
    pendingProjectId: null,
    isNewSession: false,
    sessionBaseline: null,
    sessionBaselineRef: null,
    cwd: '/work',
    extraDirs: [],
    titleGenerationStarted: false,
    currentAssistantMessageId: null,
    assistantText: '',
    pendingAskAnswers: [],
    askPendingIds: [],
    askResolved: new Map(),
    subagentTaskIds: new Map(),
    openToolRuns: new Map(),
    subagentTypes: new Map(),
    blockedSubagents: new Set(),
    stoppedSubagents: new Set(),
    ...overrides
  }
}

const isWork = (kind: string): boolean => kind === 'work'

describe('HistoryWriter — 세션 이벤트 직접 소비 (0359 MD-03 W1~W13)', () => {
  it('W1: 채널 세션의 idle(끝 사유 있음)만 마감하고, 끝 사유 없음 · running · 하위 세션 · usage_update 는 마감하지 않는다', () => {
    const { db, state } = createFakeDb()
    const writer = new HistoryWriter(db, isWork)
    const turn = makeTurn()

    writer.persist(turn, {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'agent_message',
        messageId: 'm1',
        content: [{ type: 'text', text: 'hello' }]
      },
      oo: { messageKey: 'a:1' }
    })

    // running(stopReason 있더라도) — 마감 안 함
    writer.persist(turn, {
      type: 'session.state',
      sessionId: 's1',
      acp: { sessionUpdate: 'state_update', state: 'running', stopReason: 'end_turn' } as never
    })
    // idle 이지만 stopReason 없음(백그라운드 목록 갱신) — 마감 안 함
    writer.persist(turn, {
      type: 'session.state',
      sessionId: 's1',
      acp: { sessionUpdate: 'state_update', state: 'idle' }
    })
    // 하위 세션 idle(stopReason 있음) — 마감 안 함
    writer.persist(turn, {
      type: 'session.state',
      sessionId: 'subagent:t1',
      acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
    // usage_update — 마감 안 함
    writer.persist(turn, {
      type: 'session.state',
      sessionId: 's1',
      acp: { sessionUpdate: 'usage_update', size: 100, used: 10 }
    })
    // acp 없는 빈 session.state — 마감 안 함
    writer.persist(turn, { type: 'session.state', sessionId: 's1' })
    expect(state.completed).toEqual([])
    expect(turn.currentAssistantMessageId).not.toBeNull()

    // 채널 세션 idle + stopReason — 마감한다
    writer.persist(turn, {
      type: 'session.state',
      sessionId: 's1',
      acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
    expect(state.updatedContent).toEqual([{ id: 101, content: 'hello' }])
    expect(state.completed).toEqual([101])
    expect(turn.currentAssistantMessageId).toBeNull()
  })

  it('session.info 는 oo.patch 가 있을 때만 세션을 확정한다', () => {
    const { db, state } = createFakeDb()
    const writer = new HistoryWriter(db, isWork)
    const turn = makeTurn({ dbSessionId: null, isNewSession: true })

    writer.persist(turn, {
      type: 'session.info',
      sessionId: 's-new',
      acp: { sessionUpdate: 'session_info_update', title: 't' }
    })
    expect(state.sessions).toHaveLength(0)

    writer.persist(turn, {
      type: 'session.info',
      sessionId: 's-new',
      oo: { patch: {} }
    })
    expect(state.sessions).toHaveLength(1)
    expect(turn.dbSessionId).toBe('s-new')
  })

  it('W2·W3·W12: 최상위 글만 preview 갱신, 하위 세션은 parentToolRunId, 생각은 reasoning(서명 유무), nativeMessageId 는 채널만 바인딩', () => {
    const { db, state } = createFakeDb()
    const writer = new HistoryWriter(db, isWork)
    const turn = makeTurn()

    writer.persist(turn, {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'agent_thought',
        messageId: 'm1',
        content: [{ type: 'text', text: 'plan' }],
        _meta: { [`${META}signature`]: 'sig-1', [`${META}nativeMessageId`]: 'nm-1' }
      },
      oo: { messageKey: 'a:1' }
    })
    writer.persist(turn, {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'agent_thought',
        messageId: 'm2',
        content: [{ type: 'text', text: 'no-sig' }]
      },
      oo: { messageKey: 'a:1' }
    })
    writer.persist(turn, {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'agent_message',
        messageId: 'm3',
        content: [{ type: 'text', text: 'top-text' }]
      },
      oo: { messageKey: 'a:1' }
    })
    writer.persist(turn, {
      type: 'session.message',
      sessionId: 'subagent:parent-1',
      acp: {
        sessionUpdate: 'agent_thought',
        messageId: 'm4',
        content: [{ type: 'text', text: 'child-thought' }]
      },
      oo: { messageKey: 'a:1' }
    })
    writer.persist(turn, {
      type: 'session.message',
      sessionId: 'subagent:parent-1',
      acp: {
        sessionUpdate: 'agent_message',
        messageId: 'm5',
        content: [{ type: 'text', text: 'child-text' }],
        _meta: { [`${META}nativeMessageId`]: 'nm-child' }
      },
      oo: { messageKey: 'a:1' }
    })
    // dbSessionId 없음 · acp 없음은 무시
    writer.persist(makeTurn({ dbSessionId: null }), {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'agent_message',
        messageId: 'm6',
        content: [{ type: 'text', text: 'ignored' }]
      }
    })
    writer.persist(turn, { type: 'session.message', sessionId: 's1' })

    expect(state.parts.map((p) => [p.type, JSON.parse(p.payloadJson as string)])).toEqual([
      ['reasoning', { text: 'plan', signature: 'sig-1' }],
      ['reasoning', { text: 'no-sig' }],
      ['text', { text: 'top-text' }],
      ['reasoning', { text: 'child-thought', parentToolRunId: 'parent-1' }],
      ['text', { text: 'child-text', parentToolRunId: 'parent-1' }]
    ])
    expect(state.previews).toEqual([{ sessionId: 's1', preview: 'top-text' }])
    expect(state.boundNative).toEqual([{ messageId: 101, nativeId: 'nm-1' }])
  })

  it('W4·W10: 도구 호출 시작, ExitPlanMode 계획 입력 교정, 세션 확정 전 보류 후 flush', () => {
    const { db, state } = createFakeDb()
    const writer = new HistoryWriter(db, isWork)
    const turn = makeTurn({ dbSessionId: null, isNewSession: true })

    // 세션 전 계획 검토
    writer.persist(turn, {
      type: 'session.permission',
      sessionId: '',
      oo: { planReview: { toolCallId: 'plan-1', input: { plan: 'step 1' } } }
    })
    // 세션 전 ExitPlanMode 시작 → 보류
    writer.persist(turn, {
      type: 'session.tool',
      sessionId: '',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'plan-1',
        status: 'in_progress',
        name: 'ExitPlanMode',
        rawInput: { plan: 'stale' }
      },
      oo: { messageKey: 'a:1' }
    })
    expect(state.parts).toHaveLength(0)

    // 세션 확정 → 보류된 계획 호출이 교정된 입력으로 저장된다
    writer.persist(turn, { type: 'session.info', sessionId: 's-plan', oo: { patch: {} } })
    expect(state.parts).toHaveLength(1)
    expect(JSON.parse(state.parts[0]!.payloadJson as string)).toMatchObject({
      toolName: 'ExitPlanMode',
      args: { plan: 'step 1' }
    })

    // 세션 확정 후 계획 검토는 DB updateToolCallInput 도 부른다
    writer.persist(turn, {
      type: 'session.permission',
      sessionId: 's-plan',
      oo: { planReview: { toolCallId: 'plan-1', input: { plan: 'step 2' } } }
    })
    expect(state.updatedToolInputs).toEqual([
      ['s-plan', 101, 'plan-1', 'ExitPlanMode', { plan: 'step 2' }]
    ])
  })

  it('W5: 도구 끝 상태 — cancelled×(참·거짓·없음), askAnswer 우선, _meta 값, 채널·하위·타세션 영수증 연결, 비종료 상태 무시', () => {
    const { db, state } = createFakeDb()
    const linkPublication = vi.fn(
      (sessionId: string, _toolRunId: string, publicationId: string, parentToolRunId?: string) => ({
        publicationId,
        filename: `${sessionId}.md`,
        ...(parentToolRunId ? { parentToolRunId } : {})
      })
    )
    const writer = new HistoryWriter(db, isWork, undefined, {
      linkPublication: linkPublication as never
    })
    const turn = makeTurn()

    // pending 상태는 무시
    writer.persist(turn, {
      type: 'session.tool',
      sessionId: 's1',
      acp: { sessionUpdate: 'tool_call_update', toolCallId: 'p0', status: 'pending' }
    })
    expect(state.upsertedTools).toHaveLength(0)

    // dbSessionId 없으면 무시
    const noSession = makeTurn({ dbSessionId: null })
    writer.persist(noSession, {
      type: 'session.tool',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-no-sess',
        status: 'completed',
        rawOutput: 'ok'
      }
    })
    expect(state.upsertedTools).toHaveLength(0)

    // 1) completed + askAnswer 우선(M3) + _meta 전부 + oo.isError: true 여도 completed 는 오류 아님
    writer.persist(turn, {
      type: 'session.tool',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-ask',
        status: 'completed',
        rawOutput: 'raw-fallback',
        _meta: {
          [`${META}durationMs`]: 42,
          [`${META}subagentMeta`]: { totalTokens: 7 },
          [`${META}structuredOutput`]: { ok: true },
          [`${META}nonExecution`]: 'user_declined'
        }
      },
      oo: {
        messageKey: 'a:1',
        isError: true,
        askAnswer: { answers: { Q: 'A' }, response: 'yes' }
      }
    })
    // 2) failed -> isError: true
    writer.persist(turn, {
      type: 'session.tool',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-fail',
        status: 'failed',
        rawOutput: 'boom'
      },
      oo: { messageKey: 'a:1' }
    })
    // 3) cancelled + oo.isError: true -> isError: true
    writer.persist(turn, {
      type: 'session.tool',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-cancel-err',
        status: 'cancelled',
        rawOutput: 'denied'
      },
      oo: { messageKey: 'a:1', isError: true }
    })
    // 4) cancelled + oo.isError: false -> isError: false
    writer.persist(turn, {
      type: 'session.tool',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-cancel-ok',
        status: 'cancelled',
        rawOutput: 'skipped'
      },
      oo: { messageKey: 'a:1', isError: false }
    })
    // 5) cancelled + oo.isError 없음 -> isError: false
    writer.persist(turn, {
      type: 'session.tool',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-cancel-undef',
        status: 'cancelled',
        rawOutput: 'aborted'
      },
      oo: { messageKey: 'a:1' }
    })

    const receipt = (publicationId: string): string =>
      JSON.stringify({ type: `${PRODUCT_SLUG}.artifact.published`, version: 1, publicationId })

    // 6) 채널 세션 영수증 연결
    const artMain = writer.persist(turn, {
      type: 'session.tool',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-art-main',
        status: 'completed',
        rawOutput: receipt('pub-main')
      },
      oo: { messageKey: 'a:1' }
    })
    // 7) 하위 세션 영수증 연결 + parentToolRunId
    const artChild = writer.persist(turn, {
      type: 'session.tool',
      sessionId: 'subagent:parent-9',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-art-child',
        status: 'completed',
        rawOutput: receipt('pub-child')
      },
      oo: { messageKey: 'a:1' }
    })
    // 8) 타 세션 영수증 연결 안 함
    const artForeign = writer.persist(turn, {
      type: 'session.tool',
      sessionId: 'other-session',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 't-art-foreign',
        status: 'completed',
        rawOutput: receipt('pub-foreign')
      },
      oo: { messageKey: 'a:1' }
    })

    const byId = Object.fromEntries(
      state.upsertedTools.map((p) => [p.toolRunId, JSON.parse(p.payloadJson)])
    )
    expect(byId['t-ask']).toMatchObject({
      result: { answers: { Q: 'A' }, response: 'yes' },
      isError: false,
      durationMs: 42,
      subagentMeta: { totalTokens: 7 },
      structuredOutput: { ok: true },
      nonExecution: 'user_declined'
    })
    expect(byId['t-fail']).toEqual({ result: 'boom', isError: true })
    expect(byId['t-cancel-err']).toEqual({ result: 'denied', isError: true })
    expect(byId['t-cancel-ok']).toEqual({ result: 'skipped', isError: false })
    expect(byId['t-cancel-undef']).toEqual({ result: 'aborted', isError: false })
    expect(byId['t-art-child']).toMatchObject({ parentToolRunId: 'parent-9' })
    expect(artMain).toEqual({ publicationId: 'pub-main', filename: 's1.md' })
    expect(artChild).toEqual({
      publicationId: 'pub-child',
      filename: 's1.md',
      parentToolRunId: 'parent-9'
    })
    expect(artForeign).toBeUndefined()
    expect(linkPublication).toHaveBeenCalledTimes(2)
  })

  it('W6·W7·W8·W9·W11: 처리기 정착, 산출물 링크(도구·구간), 압축 경계, 백그라운드 정착 알림, Work 구간 조각', () => {
    const { db, state } = createFakeDb()
    const linkOutput = vi.fn((_s: string, publicationId: string, opts: unknown) => ({
      publicationId,
      opts
    }))
    const writer = new HistoryWriter(db, isWork, undefined, {
      linkOutput: linkOutput as never,
      linkPublication: vi.fn(() => null)
    })
    const workTurn = makeTurn({ agentKind: 'work' })
    const codeTurn = makeTurn({ agentKind: 'code' })

    // W11: code 는 구간 무시, work 는 running(_meta 구간 id) + 첫 표시 내용에서 시작하고 같은 id idle 로 닫는다(0360 D-006)
    const seg = (
      stateValue: 'running' | 'requires_action' | 'idle',
      id?: string,
      stopReason?: string
    ): SessionEvent => ({
      type: 'session.state',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'state_update',
        state: stateValue,
        ...(stopReason !== undefined ? { stopReason } : {}),
        ...(id !== undefined ? { _meta: { [`${META}segment`]: id } } : {})
      } as never
    })
    writer.persist(codeTurn, seg('running', 'rb-code'))
    writer.persist(codeTurn, {
      type: 'session.message',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'agent_message',
        messageId: 'm-code',
        content: [{ type: 'text', text: 'code-out' }]
      },
      oo: { messageKey: 'a:code' }
    })
    // code 세션은 열린 responseBoundary 가 있더라도 idle 에서 끝 조각을 쓰지 않는다(C2 368-and2)
    codeTurn.responseBoundary = { id: 'rb-code', messageId: 101 }
    writer.persist(codeTurn, seg('idle', 'rb-code', 'end_turn'))
    expect(state.parts.filter((p) => p.type === 'response_boundary')).toHaveLength(0)

    // 빈 구간(표시 내용 없이 idle)은 조각을 남기지 않는다(R1)
    // requires_action 은 pendingSegment 를 열지 않는다(C2 363-and2)
    writer.persist(workTurn, seg('requires_action', 'rb-req'))
    expect(workTurn.pendingSegment).toBeUndefined()
    writer.persist(workTurn, seg('running', 'rb-empty'))
    expect(workTurn.pendingSegment).toBe('rb-empty')
    // 구간 id 없는 running 은 기존 pendingSegment 를 지우지 않는다(C2 363-and4)
    writer.persist(workTurn, seg('running'))
    expect(workTurn.pendingSegment).toBe('rb-empty')
    writer.persist(workTurn, seg('idle', 'rb-empty', 'end_turn'))
    expect(workTurn.pendingSegment).toBeUndefined()
    expect(workTurn.responseBoundary).toBeUndefined()
    expect(state.parts.filter((p) => p.type === 'response_boundary')).toHaveLength(0)

    // work running → 하위 세션 출력은 구간을 열지 않고, 채널 출력에서 시작 조각을 먼저 쓴다
    writer.persist(workTurn, seg('running', 'rb-work'))
    writer.persist(workTurn, {
      type: 'session.message',
      sessionId: 'subagent:p1',
      acp: {
        sessionUpdate: 'agent_message',
        messageId: 'm-sub',
        content: [{ type: 'text', text: 'sub' }]
      },
      oo: { messageKey: 'a:1' }
    })
    expect(workTurn.responseBoundary).toBeUndefined()
    expect(workTurn.pendingSegment).toBe('rb-work')

    // W6: oo.settled(채널) — 첫 표시 내용이라 시작 조각이 먼저 서고 구간이 열린다
    writer.persist(workTurn, {
      type: 'session.tool',
      sessionId: 's1',
      oo: {
        messageKey: 'a:1',
        settled: { toolCallId: 't-set', result: 'settled-out', isError: true }
      }
    })
    expect(workTurn.responseBoundary).toEqual({ id: 'rb-work', messageId: 102 })
    // 이미 구간이 열려 있으면 뒤 running 이 pendingSegment 를 다시 열지 않는다(C2 363-and5)
    writer.persist(workTurn, seg('running', 'rb-nested'))
    expect(workTurn.pendingSegment).toBeUndefined()
    expect(state.upsertedTools).toHaveLength(1)
    expect(state.upsertedTools[0]!.toolRunId).toBe('t-set')

    // W7: artifact.published — 도구 있음 vs 구간
    const byTool = writer.persist(workTurn, {
      type: 'artifact.published',
      sessionId: 's1',
      oo: { publicationId: 'p-tool', toolCallId: 'tc-1' }
    })
    const byBoundary = writer.persist(workTurn, {
      type: 'artifact.published',
      sessionId: 's1',
      oo: { publicationId: 'p-bound' }
    })
    expect(byTool).toEqual({ publicationId: 'p-tool', opts: { toolRunId: 'tc-1' } })
    expect(byBoundary).toEqual({
      publicationId: 'p-bound',
      opts: { messageId: 102, responseId: 'rb-work' }
    })

    // W8: compaction_update completed
    writer.persist(workTurn, {
      type: 'session.compaction',
      sessionId: 's1',
      acp: {
        sessionUpdate: 'compaction_update',
        compactionId: 'c1',
        status: 'completed',
        _meta: { [`${META}trigger`]: 'auto', [`${META}preTokens`]: 1000 }
      },
      oo: { messageKey: 'a:1' }
    })
    expect(state.parts.some((p) => p.type === 'compact_boundary')).toBe(true)

    // W9: session.task oo.notice
    writer.persist(workTurn, {
      type: 'session.task',
      sessionId: 's1',
      oo: {
        messageKey: 'a:1',
        notice: { toolCallId: 'sub-1', status: 'completed', durationMs: 50, summary: 'done' }
      }
    })
    expect(state.parts.some((p) => p.toolRunId === 'sub-1')).toBe(true)

    // 다른 구간 id 의 idle 은 열린 구간을 닫지 않는다(0360 M4)
    writer.persist(workTurn, seg('idle', 'rb-other', 'end_turn'))
    expect(workTurn.responseBoundary).toEqual({ id: 'rb-work', messageId: 102 })
    expect(
      state.parts
        .filter((p) => p.type === 'response_boundary')
        .map((p) => JSON.parse(String(p.payloadJson)))
    ).toEqual([{ boundary: { phase: 'begin', id: 'rb-work' } }])

    // 같은 구간 id 의 idle(cancelled)은 aborted 결과로 닫는다
    writer.persist(workTurn, seg('idle', 'rb-work', 'cancelled'))
    expect(workTurn.responseBoundary).toBeUndefined()
    expect(
      state.parts
        .filter((p) => p.type === 'response_boundary')
        .map((p) => JSON.parse(String(p.payloadJson)))
    ).toEqual([
      { boundary: { phase: 'begin', id: 'rb-work' } },
      { boundary: { phase: 'end', id: 'rb-work', outcome: 'aborted' } }
    ])
  })

  it('W13: commitFailure 는 유효한 영수증을 저장하고 키 불일치 시 던진다', () => {
    const { db, state } = createFakeDb()
    const writer = new HistoryWriter(db, isWork)
    const turn = makeTurn()
    const valid: SessionEvent<'session.state'> = {
      type: 'session.state',
      sessionId: 's1',
      oo: {
        messageKey: 'a:1',
        error: { category: 'stream_error', message: 'fail', retryable: true },
        failure: {
          failureId: 'f1',
          ownerUserMessageKey: 'u:1',
          assistantMessageKey: 'a:1',
          occurredAt: 10
        }
      }
    }
    expect(writer.commitFailure(turn, valid)).toEqual(valid.oo!.failure)
    expect(state.failures).toHaveLength(1)

    const mismatch: SessionEvent<'session.state'> = {
      ...valid,
      oo: { ...valid.oo!, messageKey: 'a:wrong' }
    }
    expect(() => writer.commitFailure(turn, mismatch)).toThrow('Invalid turn failure identity')
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ClassifiedError, DiffRequirementAnchor } from '../../../shared/ipc'
import { acpChildSession } from '../../../shared/acp-child-session'
import { sessionEventTypeOf, type SessionEvent } from '../../../shared/session-events'
import {
  errorOf,
  retractedToolOf,
  subagentOf,
  toolSettledOf,
  turnEndOf,
  usageOf
} from '../../contracts/session-facts'
import type { TurnRequest } from '../../adapters/common/turn'
import type { TurnContext } from '../../../node/contracts/turn'
import {
  TurnCoordinator,
  type CoordinatorRuntime,
  type TurnCoordinatorDeps
} from './turn-coordinator'
import { turnPolicyFor } from './turn-policy'
import { BackgroundTaskTracker } from './background-tasks'
import { publisherOver } from './turn-publisher.testfixture'
import { PendingMessageQueue } from './pending-message-queue'
import { setRootLogger } from '../../../node/infra/log/registry'
import { receivedMessageId, userMessageId } from '../../../shared/message-id'

type W = string

function makeTurn(): TurnContext<W> {
  return {
    agentKind: 'code',
    controller: new AbortController(),
    owner: 'owner',
    live: null,
    dbSessionId: null,
    openToolRuns: new Map(),
    askPendingIds: [],
    pendingAskAnswers: [],
    askResolved: new Map(),
    subagentTaskIds: new Map(),
    subagentTypes: new Map(),
    blockedSubagents: new Set(),
    stoppedSubagents: new Set()
  } as unknown as TurnContext<W>
}

const REQUEST = { sessionId: null, text: 'hi' } as unknown as TurnRequest

// 세션 이벤트 표본 — 처리기(`sessionEventOfAcp`)가 만드는 모양과 같다. 시험은 features 사이 import 를 피해 직접 쓴다.
type AcpBody = Record<string, unknown> & { sessionUpdate: string }
function acpEvent(sessionId: string, update: AcpBody, oo?: Record<string, unknown>): SessionEvent {
  return {
    type: sessionEventTypeOf(update as never),
    sessionId,
    acp: update,
    ...(oo ? { oo } : {})
  } as unknown as SessionEvent
}
// 턴 끝(주 세션 idle · 끝 사유).
const idleEvent = (sessionId: string, stopReason = 'end_turn'): SessionEvent =>
  acpEvent(sessionId, { sessionUpdate: 'state_update', state: 'idle', stopReason })
// 턴 실패(끝 사유 error 인 idle 의 오류 칸).
const errorEvent = (sessionId: string, message = 'failed'): SessionEvent =>
  acpEvent(
    sessionId,
    { sessionUpdate: 'state_update', state: 'idle', stopReason: 'error' },
    { error: { category: 'stream_error', message, retryable: false } }
  )
// 사용량 갱신(끝 전에 온다).
const usageEvent = (
  sessionId: string,
  usage: Record<string, unknown> = { inputTokens: 1 }
): SessionEvent =>
  acpEvent(sessionId, {
    sessionUpdate: 'usage_update',
    used: 1,
    size: 1,
    _meta: { 'com.orcinus-orca/usage': usage }
  })
const textEvent = (sessionId: string, text: string): SessionEvent =>
  acpEvent(sessionId, {
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text }
  })
const toolStartEvent = (sessionId: string, toolCallId: string, name = 'Bash'): SessionEvent =>
  acpEvent(sessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'in_progress',
    name,
    title: name,
    rawInput: {}
  })
const toolDoneEvent = (
  sessionId: string,
  toolCallId: string,
  status = 'completed',
  rawOutput: unknown = {}
): SessionEvent =>
  acpEvent(sessionId, { sessionUpdate: 'tool_call_update', toolCallId, status, rawOutput })
// 하네스가 받은 사용자 입력(D-014) — 출처가 있으면 `_meta` 의 origin 으로 싣는다.
const userEvent = (
  sessionId: string,
  messageId: string,
  text: string,
  origin?: Record<string, unknown>
): SessionEvent =>
  acpEvent(sessionId, {
    sessionUpdate: 'user_message',
    messageId,
    content: [{ type: 'text', text }],
    ...(origin ? { _meta: { 'com.orcinus-orca/origin': origin } } : {})
  })
// 세션 확정 패치(옛 session.updated) — 처리기가 `_meta` 의 패치를 `oo.patch` 로도 싣는다(sessionEventOfAcp).
const patchEvent = (sessionId: string, patch: Record<string, unknown>): SessionEvent =>
  acpEvent(
    sessionId,
    { sessionUpdate: 'session_info_update', _meta: { 'com.orcinus-orca/session': patch } },
    { patch }
  )
// 삽입 확정(옛 input.echo) — 처리기가 보낸 prompt 가 하네스에 삽입됐다는 사실.
const echoEvent = (
  sessionId: string,
  text: string,
  uuid?: string,
  nativeMessageId?: string
): SessionEvent =>
  ({
    type: 'prompt.accepted',
    sessionId,
    oo: {
      text,
      ...(uuid !== undefined ? { uuid } : {}),
      ...(nativeMessageId ? { nativeMessageId } : {})
    }
  }) as unknown as SessionEvent
// 철회 표지(옛 tool.call.retracted) — 지목된 도구 호출 하나의 ACP 갱신에 `_meta` 철회 표지가 실린다(D-013).
const retractedEvent = (sessionId: string, toolCallId: string): SessionEvent =>
  acpEvent(
    sessionId,
    {
      sessionUpdate: 'tool_call_update',
      toolCallId,
      status: 'cancelled',
      _meta: { 'com.orcinus-orca/retracted': true }
    },
    { retracted: true }
  )
const isIdle = (ev: SessionEvent): boolean =>
  (ev as unknown as { acp?: { sessionUpdate?: string } }).acp?.sessionUpdate === 'state_update' &&
  turnEndOf(ev) !== undefined
// 턴 중단 끝(옛 turn.aborted) — 끝 사유 cancelled 인 idle.
const abortedOf = (events: SessionEvent[]): SessionEvent[] =>
  events.filter((ev) => turnEndOf(ev) === 'cancelled')
// 재시도 알림(옛 turn.retrying) — 발행기 relay 의 session.notice 에 `oo.retry` 가 실린다.
const isRetryNotice = (ev: SessionEvent): boolean =>
  ev.type === 'session.notice' && (ev.oo as { retry?: unknown } | undefined)?.retry !== undefined
// 순서 표지 — 사건의 종류를 세션 이벤트 값으로 적는다(끝 · 중단 · 실패 · 정착 · 사용량 · 재시도 · 갱신 종류).
const kindOf = (ev: SessionEvent): string => {
  // 삽입 확정(echo)은 행 번호가 없고, 커밋된 사용자 행은 행 번호(rowId)가 있다.
  if (ev.type === 'prompt.accepted') return ev.oo?.rowId === undefined ? 'echo' : 'prompt.accepted'
  if (errorOf(ev) !== undefined) return 'error'
  if (toolSettledOf(ev) !== undefined) return 'settled'
  const end = turnEndOf(ev)
  if (end !== undefined)
    return end === 'cancelled' ? 'aborted' : end === 'end_turn' ? 'end' : `end:${end}`
  if (usageOf(ev) !== undefined) return 'usage'
  if (isRetryNotice(ev)) return 'retry'
  const acp = (ev as unknown as { acp?: { sessionUpdate?: string; status?: string } }).acp
  if (!acp) return ev.type
  if (acp.sessionUpdate?.startsWith('agent_message')) return 'message'
  return acp.status ? `${acp.sessionUpdate}:${acp.status}` : (acp.sessionUpdate ?? ev.type)
}

it('carries native IDs separately from queue UUIDs for matched echoes and automatic input', async () => {
  const queue = new PendingMessageQueue()
  queue.enqueue('s1', { text: 'next' }, 1, 'steer')
  const batch = queue.reserveHeld('s1')!
  queue.commitMany('s1', [batch])
  const deps = makeDeps(
    fakeRuntime([
      [
        echoEvent('s1', 'next', batch.uuid, 'native-user'),
        userEvent('s1', 'native-auto', 'reminder', { kind: 'automatic' }),
        acpEvent('s1', {
          sessionUpdate: 'agent_message',
          messageId: 'native-assistant',
          content: { type: 'text', text: 'done' }
        }),
        idleEvent('s1')
      ]
    ]),
    { pendingMessages: queue }
  )
  const commit = vi.fn(() => 42)
  deps.persist.commitUserMessage = commit
  const turn = makeTurn()
  turn.dbSessionId = 's1'
  await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
  // 사용자 입력의 묶음 키는 user_message.messageId(하네스 uuid · D-014)에서 정한다.
  expect(commit.mock.calls).toEqual([
    [turn, expect.objectContaining({ text: 'next', nativeMessageId: 'native-user' })],
    [turn, expect.objectContaining({ text: 'reminder', messageKey: 'i:native-auto' })]
  ])
  expect(turn.nativeInputIds?.size).toBe(0)
  expect(
    vi
      .mocked(deps.persist.persist)
      .mock.calls.some(
        ([, event]) =>
          event.acp !== undefined &&
          'sessionUpdate' in event.acp &&
          event.acp.sessionUpdate === 'agent_message' &&
          'messageId' in event.acp &&
          event.acp.messageId === 'native-assistant'
      )
  ).toBe(true)
})

it.each([true, false])(
  'preserves received IDs through commit and relay (injected generator: %s)',
  async (injected) => {
    const origin = { kind: 'automatic' }
    const events: SessionEvent[] = [
      userEvent('s2', 'foreign-id', 'foreign', origin),
      userEvent('s1', 'queue/id', 'both', origin),
      userEvent('s1', 'native:id', 'native', origin),
      userEvent('s1', '', 'generated', origin),
      userEvent('s1', 'last', 'not persisted', origin)
    ]
    const newId = vi.fn(() => 'generated:id')
    const deps = makeDeps(fakeRuntime([events]), injected ? { newId } : {})
    const commit = vi
      .fn<NonNullable<typeof deps.persist.commitUserMessage>>()
      .mockReturnValueOnce(41)
      .mockReturnValueOnce(42)
      .mockReturnValueOnce(43)
      .mockReturnValueOnce(null)
    deps.persist.commitUserMessage = commit
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })

    const keys = [
      'i:queue%2Fid',
      'i:native%3Aid',
      injected ? 'i:g:generated%3Aid' : expect.stringMatching(/^i:g:[0-9a-f-]{36}$/),
      'i:last'
    ]
    const batches = commit.mock.calls.map(([, batch]) => batch)
    expect(batches.map((batch) => [batch.text, batch.messageKey])).toEqual([
      ['both', keys[0]],
      ['native', keys[1]],
      ['generated', keys[2]],
      ['not persisted', keys[3]]
    ])
    expect(newId).toHaveBeenCalledTimes(injected ? 1 : 0)
    const relayed = vi
      .mocked(deps.forward.relay)
      .mock.calls.map(([, event]) => event)
      .filter((event) => event.type === 'prompt.accepted')
    expect(relayed.map((event) => [event.oo?.rowId, event.oo?.messageKey])).toEqual(
      batches.slice(0, 3).map((batch, index) => [41 + index, batch.messageKey])
    )
  }
)

it('commits a received scheduled prompt before its response without consuming a queued user prompt', async () => {
  const runtime = fakeRuntime([
    [
      userEvent('s1', 'cron-event', 'check now', { kind: 'scheduled' }),
      textEvent('s1', 'checked'),
      idleEvent('s1')
    ]
  ])
  const deps = makeDeps(runtime)
  const commit = vi.fn(() => 42)
  deps.persist.commitUserMessage = commit
  const turn = makeTurn()
  turn.dbSessionId = 's1'
  turn.agentKind = 'work'
  await new TurnCoordinator(deps).run(turn, REQUEST, { kind: 'listen', sharedPathProjectId: null })
  expect(commit).toHaveBeenCalledWith(
    turn,
    expect.objectContaining({ text: 'check now', origin: { kind: 'scheduled' } })
  )
  const forwarded = vi.mocked(deps.forward.forward).mock.calls.map((call) => call[1])
  expect(forwarded[0]).toMatchObject({
    type: 'prompt.accepted',
    oo: { ids: [], rowId: 42, origin: { kind: 'scheduled' } }
  })
  expect(forwarded.some((event) => event.acp?.sessionUpdate === 'user_message')).toBe(false)
  expect(
    forwarded.findIndex((event) => event.acp?.sessionUpdate === 'agent_message_chunk')
  ).toBeGreaterThan(0)
})

// 0362 퇴역: 옛 `session.schedules` 프레임 시험은 시험 대상이 사라졌다 — 예약 상태는 ACP 갱신에서 나오지 않고
// (`ACP_EVENT` 에 없음 · 채널 소유 사실), 턴 스트림으로 들어올 수 없다. 같은 계약은 세션 이벤트 시험이 본다.

it.each(['system-reminder', 'tagged', 'plain'] as const)(
  'records a provider-owned %s input during listen without sending it back',
  async (format) => {
    const origin = { kind: 'automatic' as const, format }
    const text = format === 'plain' ? 'Continue.' : `<${format}>Continue.</${format}>`
    const runtime = fakeRuntime([
      [
        userEvent('s1', 'provider-input', text, origin),
        textEvent('s1', 'continued'),
        idleEvent('s1')
      ]
    ])
    const send = vi.spyOn(runtime, 'send')
    const listen = vi.spyOn(runtime, 'listen')
    const deps = makeDeps(runtime)
    const commit = vi.fn(() => 43)
    deps.persist.commitUserMessage = commit
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, {
      kind: 'listen',
      sharedPathProjectId: null
    })
    expect(listen).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()
    expect(commit).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenCalledWith(turn, expect.objectContaining({ text, origin }))
    const forwarded = vi.mocked(deps.forward.forward).mock.calls.map((call) => call[1])
    expect(forwarded[0]).toMatchObject({
      type: 'prompt.accepted',
      oo: { ids: [], text, origin, rowId: 43 }
    })
    expect(forwarded.some((event) => event.acp?.sessionUpdate === 'user_message')).toBe(false)
  }
)

// 스크립트된 이벤트 리스트(또는 attempt 별 동작)를 yield 하는 가짜 런타임.
function fakeRuntime(
  scripts: Array<SessionEvent[] | (() => never)>
): CoordinatorRuntime & { sendCount: number } {
  let sendCount = 0
  const stub = async (): Promise<void> => {}
  const nextScript = (): AsyncIterable<SessionEvent> => {
    const script = scripts[sendCount] ?? scripts[scripts.length - 1]
    sendCount += 1
    return (async function* () {
      if (typeof script === 'function') {
        script() // 동기 throw — 첫 .next() 에서 터진다
        return
      }
      for (const ev of script) yield ev
    })()
  }
  return {
    get sendCount() {
      return sendCount
    },
    cancelled: false,
    close: () => {},
    setPermissionMode: stub,
    interrupt: stub,
    setModel: stub,
    stopTask: stub,
    backgroundTask: async () => false,
    markAborted: () => {},
    send: nextScript,
    // listen 턴도 같은 스크립트를 소비한다 — 코디네이터 관점에서 프레임 소스만 다르다.
    listen: nextScript
  } as unknown as CoordinatorRuntime & { sendCount: number }
}

// bootstrap(router.register)과 동일한 순서로 turn.event 버스에 구독자를 배선한 deps 를 만든다:
// usage → history(persist) → title → relay(forward). 코디네이터는 이 버스로 emit 하므로, 스파이는
// 구독을 통해 호출된다 — 팬아웃 순서 불변식까지 함께 검증된다(order 로그). persist/forward 는
// 버스를 안 타는 경로(steer·Ask·합성 error)를 위해 deps 에도 남는다(production 과 동일 인스턴스).
type CoordDeps = TurnCoordinatorDeps<W> & {
  forward: { forward: ReturnType<typeof vi.fn>; relay: ReturnType<typeof vi.fn> }
  titles: { maybeStart: ReturnType<typeof vi.fn> }
  usage: ReturnType<typeof vi.fn>
  order: string[]
}

function makeDeps(
  runtime: CoordinatorRuntime,
  overrides: Partial<Omit<TurnCoordinatorDeps<W>, 'publisher'>> & {
    forward?: { forward: ReturnType<typeof vi.fn>; relay: ReturnType<typeof vi.fn> }
  } = {}
): CoordDeps {
  const order: string[] = []
  const usage = vi.fn(() => order.push('usage'))
  const titles = {
    maybeStart: vi.fn<(turn: TurnContext<W>) => void>(() => {
      order.push('title')
    })
  }
  const base = {
    runtime,
    persist: { persist: vi.fn(() => order.push('history')), flushAskAnswers: vi.fn() },
    forward: {
      forward: vi.fn(() => order.push('relay')),
      relay: vi.fn((turn: TurnContext<W>, ev: SessionEvent) => base.forward.forward(turn.owner, ev))
    },
    registry: { promote: vi.fn() },
    classifyError: vi.fn(
      () => ({ kind: 'stream_error', message: 'x', retryable: false }) as unknown as ClassifiedError
    ),
    activeTurns: { begin: vi.fn(), confirm: vi.fn(), end: vi.fn() },
    backgroundTasks: new BackgroundTaskTracker(),
    persistResponseBoundaries: (kind) => kind === 'work',
    ...overrides
  }
  const publisher = publisherOver<W>(base.forward, [
    (_turn, ev) => {
      if (usageOf(ev) !== undefined) usage()
    },
    (turn, ev) => base.persist.persist(turn, ev),
    (turn, ev) => {
      if (ev.type === 'session.info' || isIdle(ev)) titles.maybeStart(turn)
    }
  ])
  return { ...base, publisher, titles, usage, order } as unknown as CoordDeps
}

// 옛 session.updated(세션 확정 패치) · 옛 telemetry(턴 끝). 사용량은 `usageEvent` 로 따로 낸다.
const sessionUpdated = patchEvent('s1', {})
const telemetry = idleEvent('s1')

describe('0243 execution lifetime', () => {
  const started = toolStartEvent('s1', 'long-tool', 'Bash')
  const received = (deps: CoordDeps): SessionEvent[] =>
    vi.mocked(deps.forward.forward).mock.calls.map((call) => call[1])

  it.each(['user', 'continuation', 'listen'] as const)(
    'AC1: %s waits 30 minutes without output',
    async (kind) => {
      vi.useFakeTimers()
      let finish!: () => void
      const waiting = new Promise<void>((resolve) => {
        finish = resolve
      })
      const runtime = fakeRuntime([])
      const markAborted = vi.fn()
      runtime.markAborted = markAborted
      runtime.send = runtime.listen = async function* () {
        yield started
        await waiting
        yield telemetry
      }
      const turn = makeTurn()
      turn.agentKind = 'work'
      turn.dbSessionId = 's1'
      const deps = makeDeps(runtime)
      const run = new TurnCoordinator(deps).run(turn, REQUEST, { kind, sharedPathProjectId: null })
      try {
        await vi.advanceTimersByTimeAsync(30 * 60_000)
        expect(turn.controller.signal.aborted).toBe(false)
        expect(markAborted).not.toHaveBeenCalled()
        finish()
        await run
        expect(abortedOf(received(deps))).toEqual([])
        // 구간의 끝은 수명 기계의 상태 갱신이 싣는다(D-006) — 조정자는 구간 경계 사건을 따로 만들지 않는다.
        expect(isIdle(received(deps).at(-1)!)).toBe(true)
      } finally {
        finish()
        await run
        vi.useRealTimers()
      }
    }
  )

  it.each(['return', 'throw', 'finalize-failure'] as const)(
    'AC4/5/13: %s settles before one abort terminal',
    async (mode) => {
      const turn = makeTurn()
      turn.agentKind = 'work'
      turn.dbSessionId = 's1'
      const runtime = fakeRuntime([])
      runtime.send = async function* () {
        yield started
        turn.controller.abort()
        if (mode === 'throw') throw new Error('aborted stream')
      }
      const deps = makeDeps(runtime)
      const order: string[] = []
      // 순서 표지: 도구 정착(옛 tool.call.completed) · 중단 끝(옛 turn.aborted) · 그 밖은 세션 이벤트 종류.
      vi.mocked(deps.forward.forward).mockImplementation((_owner, ev) => {
        order.push(
          toolSettledOf(ev)
            ? 'tool_call_update:completed'
            : turnEndOf(ev) === 'cancelled'
              ? 'aborted'
              : ev.type
        )
      })
      const finalize = vi.fn(() => {
        order.push('finalize')
        if (mode === 'finalize-failure') throw new Error('database unavailable')
      })
      deps.persist.finalizeTurn = finalize
      await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
      const events = received(deps)
      expect(abortedOf(events)).toHaveLength(1)
      expect(events.filter((ev) => errorOf(ev) !== undefined)).toEqual([])
      expect(events.find((ev) => toolSettledOf(ev) !== undefined)).toMatchObject({
        oo: { settled: { toolCallId: 'long-tool', result: { reason: 'aborted' } } }
      })
      expect(finalize).toHaveBeenCalledTimes(1)
      expect(order.indexOf('tool_call_update:completed')).toBeLessThan(order.indexOf('finalize'))
      expect(order.indexOf('finalize')).toBeLessThan(order.indexOf('aborted'))
      expect(turnEndOf(events.at(-1)!)).toBe('cancelled')
    }
  )

  it('AC5: abort during retry backoff sends one interrupted terminal', async () => {
    vi.useFakeTimers()
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    const runtime = fakeRuntime([
      () => {
        throw new Error('retry')
      }
    ])
    const deps = makeDeps(runtime, {
      classifyError: () => ({ category: 'stream_error', message: 'retry', retryable: true })
    })
    deps.persist.finalizeTurn = vi.fn()
    const run = new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    try {
      await vi.advanceTimersByTimeAsync(0)
      expect(received(deps).some(isRetryNotice)).toBe(true)
      turn.controller.abort()
      await run
      expect(abortedOf(received(deps))).toHaveLength(1)
      expect(deps.persist.finalizeTurn).toHaveBeenCalledTimes(1)
      expect(runtime.sendCount).toBe(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(['end', 'error'] as const)(
    'AC7: forwarded %s prevents a second terminal',
    async (type) => {
      const turn = makeTurn()
      turn.dbSessionId = 's1'
      const runtime = fakeRuntime([])
      runtime.send = async function* () {
        yield type === 'end' ? telemetry : errorEvent('s1', 'failed')
        turn.controller.abort()
      }
      const deps = makeDeps(runtime)
      deps.persist.finalizeTurn = vi.fn()
      await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
      expect(abortedOf(received(deps))).toEqual([])
      expect(deps.persist.finalizeTurn).not.toHaveBeenCalled()
    }
  )

  it('AC3: pre-aborted turn never sends; finished run detaches its abort listener', async () => {
    const runtime = fakeRuntime([[telemetry]])
    const markAborted = vi.fn()
    runtime.markAborted = markAborted
    const deps = makeDeps(runtime)
    const coordinator = new TurnCoordinator(deps)
    const before = makeTurn()
    before.controller.abort()
    await coordinator.run(before, REQUEST, { sharedPathProjectId: null })
    expect(runtime.sendCount).toBe(0)
    expect(abortedOf(received(deps))).toHaveLength(1)
    const finished = makeTurn()
    await coordinator.run(finished, REQUEST, { sharedPathProjectId: null })
    finished.controller.abort()
    expect(markAborted).not.toHaveBeenCalled()
  })
})

describe('Work response boundaries', () => {
  const text = textEvent('s1', 'answer')
  const forwarded = (deps: CoordDeps): SessionEvent[] =>
    vi.mocked(deps.forward.forward).mock.calls.map((call) => call[1])

  // 0362 퇴역: 옛 `response.boundary` 시험(정책 주입 · 빈 구간 · 구간 경계 미생성)은 시험 대상이 사라졌다 —
  // 구간의 시작·끝은 수명 기계가 ACP 상태 갱신의 `_meta` 로 싣고(D-006), 조정자는 경계 사건을 만들지 않는다.
  // 구간 경계는 세션 이벤트 시험(처리기 · 송신기)이 본다.

  it.each([
    ['ended', [text, telemetry]],
    ['unknown', [text]],
    ['aborted', [text, idleEvent('s1', 'cancelled'), telemetry]]
  ] as const)('forwards the %s stream unchanged', async (_outcome, script) => {
    const deps = makeDeps(fakeRuntime([[...script] as SessionEvent[]]))
    const turn = makeTurn()
    turn.agentKind = 'work'
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(forwarded(deps).slice(0, script.length)).toEqual([...script])
  })

  it('forwards the failed stream as the clean error, then the harness end', async () => {
    const deps = makeDeps(fakeRuntime([[text, errorEvent('s1', 'failed')]]))
    const turn = makeTurn()
    turn.agentKind = 'work'
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    const [first, failure, end] = forwarded(deps)
    expect(first).toEqual(text)
    // 실패 사건은 화면용 오류 칸만 싣고 나간다(응답 몸통 없음). 하네스의 끝 갱신은 실패 뒤에도 그대로 나간다(D-005).
    expect(errorOf(failure!)).toMatchObject({ message: 'failed' })
    expect(turnEndOf(end!)).toBe('error')
  })

  it('leaves Code display events unchanged', async () => {
    const deps = makeDeps(fakeRuntime([[text, telemetry]]))
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(forwarded(deps)).toEqual([text, telemetry])
  })

  it('does not open a main response for a child-only listen frame', async () => {
    // 하위 세션(child) 의 갱신은 세션 id 가 부모 도구 호출을 싣는다 — 주 세션 응답을 열지 않는다.
    const child = acpChildSession('parent')
    const childText = textEvent(child, 'child')
    const childTool = toolStartEvent(child, 'child', 'Read')
    const childResult = toolDoneEvent(child, 'child')
    const deps = makeDeps(fakeRuntime([[childText, childTool, childResult, telemetry]]))
    const turn = makeTurn()
    turn.agentKind = 'work'
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, {
      sharedPathProjectId: null,
      kind: 'listen'
    })
    expect(forwarded(deps)).toEqual([childText, childTool, childResult, telemetry])
  })

  it.each(['failed', 'aborted'] as const)(
    'settles a thrown %s stream with its terminal and no coordinator response boundary',
    async (outcome) => {
      const turn = makeTurn()
      turn.agentKind = 'work'
      turn.dbSessionId = 's1'
      const runtime = fakeRuntime([[text]])
      runtime.send = async function* () {
        yield text
        if (outcome === 'aborted') turn.controller.abort()
        throw new Error('stream failed')
      }
      const deps = makeDeps(runtime)
      await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
      // 구간 끝은 수명 기계의 상태 갱신이다(D-006). 조정자는 종료 이벤트만 낸다.
      const last = forwarded(deps).at(-1)!
      if (outcome === 'failed') expect(errorOf(last)).toBeDefined()
      else expect(turnEndOf(last)).toBe('cancelled')
    }
  )

  it('retries an internal error before output as one response', async () => {
    vi.useFakeTimers()
    try {
      const turn = makeTurn()
      turn.agentKind = 'work'
      turn.dbSessionId = 's1'
      const runtime = fakeRuntime([
        () => {
          throw new Error('retry')
        },
        [text, telemetry]
      ])
      const deps = makeDeps(runtime, {
        classifyError: () => ({ category: 'stream_error', message: 'retry', retryable: true })
      })
      const run = new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
      await vi.advanceTimersByTimeAsync(1000)
      await run
      expect(runtime.sendCount).toBe(2)
      expect(
        forwarded(deps).filter(
          (ev) =>
            ev.acp !== undefined &&
            'sessionUpdate' in ev.acp &&
            ev.acp.sessionUpdate === 'agent_message_chunk'
        )
      ).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('reports a critical terminal persistence failure as an error', async () => {
    const turn = makeTurn()
    turn.agentKind = 'work'
    turn.dbSessionId = 's1'
    const deps = makeDeps(fakeRuntime([[text, telemetry]]), {
      persist: {
        persist: (_turn, event) => {
          if (isIdle(event)) throw new Error('disk full')
        },
        flushAskAnswers: vi.fn()
      }
    })
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(errorOf(forwarded(deps).at(-1)!)).toBeDefined()
  })

  it('commits the confirmed steer user row after the earlier answer', async () => {
    const queue = new PendingMessageQueue()
    queue.enqueue('s1', { text: 'next' }, 1, 'steer')
    const batch = queue.reserveHeld('s1')!
    queue.commitMany('s1', [batch])
    const deps = makeDeps(
      fakeRuntime([[text, echoEvent('s1', batch.text, batch.uuid), text, telemetry]]),
      { pendingMessages: queue }
    )
    deps.persist.commitUserMessage = vi.fn(() => {
      // 스티어 행은 앞 답이 나간 뒤 커밋된다. 구간 끝 조각은 조정자가 만들지 않는다(D-006).
      expect(forwarded(deps).at(-1)).toBe(text)
      return 42
    })
    const turn = makeTurn()
    turn.agentKind = 'work'
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    const events = forwarded(deps)
    expect(events.findIndex((ev) => ev.type === 'prompt.accepted')).toBeGreaterThan(
      events.indexOf(text)
    )
  })

  it('supplies the host kind on session confirmation without mutating the adapter event', async () => {
    const raw = {
      type: 'session.info',
      sessionId: 's1',
      oo: { patch: { agentKind: 'code' } }
    } as unknown as SessionEvent
    const deps = makeDeps(fakeRuntime([[raw]]))
    const turn = makeTurn()
    turn.agentKind = 'work'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(forwarded(deps)[0]).toMatchObject({ oo: { patch: { agentKind: 'work' } } })
    expect((raw.oo as { patch: { agentKind: string } }).patch.agentKind).toBe('code')
  })
})

describe('runtime tool session confirmation', () => {
  it('confirms only after history and promotion have completed', async () => {
    const order: string[] = []
    const runtime = fakeRuntime([[sessionUpdated, telemetry]])
    runtime.confirmRuntimeToolSession = (id) => order.push(`confirmed:${id}`)
    const deps = makeDeps(runtime, {
      persist: {
        persist: (_turn, event) => {
          if (event.type === 'session.info') order.push('persisted')
        },
        flushAskAnswers: vi.fn()
      },
      registry: { promote: () => order.push('promoted') }
    })
    await new TurnCoordinator(deps).run(makeTurn(), REQUEST, { sharedPathProjectId: null })
    expect(order).toEqual(['persisted', 'promoted', 'confirmed:s1'])
  })

  it('does not confirm when the history subscriber fails', async () => {
    const runtime = fakeRuntime([[sessionUpdated]])
    runtime.confirmRuntimeToolSession = vi.fn()
    const deps = makeDeps(runtime, {
      persist: {
        persist: (_turn, event) => {
          if (event.type === 'session.info') throw new Error('insert session failed')
        },
        flushAskAnswers: vi.fn()
      }
    })
    await new TurnCoordinator(deps).run(makeTurn(), REQUEST, { sharedPathProjectId: null })
    expect(runtime.confirmRuntimeToolSession).not.toHaveBeenCalled()
  })
})

describe('TurnCoordinator requirement commit', () => {
  it('preserves merged requirements in both persistence and renderer events', async () => {
    const requirements: DiffRequirementAnchor[] = ['a.ts', 'b.ts'].map((filePath, index) => ({
      sessionId: 's1',
      baselineCommit: 'base',
      filePath,
      oldLine: null,
      newLine: index + 1,
      hunkHeader: '@@ -0,0 +1 @@',
      contextBefore: [],
      contextAfter: [],
      comment: `comment ${index}`,
      createdAt: index
    }))
    const pendingMessages = new PendingMessageQueue()
    requirements.forEach((requirement, index) =>
      pendingMessages.enqueue(
        's1',
        {
          text: `message ${index}`,
          requirements: [requirement]
        },
        index,
        `req-${index}`
      )
    )
    const batch = pendingMessages.reserveHeld('s1')!
    pendingMessages.commitMany('s1', [batch])
    const runtime = fakeRuntime([[echoEvent('s1', batch.text, batch.uuid), telemetry]])
    const commitUserMessage = vi.fn(() => 42)
    const relay = vi.fn()
    const forward = vi.fn()
    const deps = makeDeps(runtime, {
      forward: { forward, relay },
      pendingMessages,
      persist: { persist: vi.fn(), flushAskAnswers: vi.fn(), commitUserMessage }
    })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(
      turn,
      { ...REQUEST, sessionId: 's1', text: batch.text, promptUuid: batch.uuid },
      { sharedPathProjectId: null }
    )
    expect(commitUserMessage).toHaveBeenCalledWith(
      turn,
      expect.objectContaining({ requirements, messageKey: 'u:req-0,req-1' })
    )
    expect(relay).toHaveBeenCalledExactlyOnceWith(
      turn,
      expect.objectContaining({
        type: 'prompt.accepted',
        oo: expect.objectContaining({
          ids: ['req-0', 'req-1'],
          messageKey: 'u:req-0,req-1',
          requirements
        })
      })
    )
    expect(forward).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ type: 'prompt.accepted' })
    )
  })
})
// 하위 서브에이전트 작업 갱신 — 세션 id 가 부모 도구 호출을, `_meta` 의 task 칸이 단계·식별을 싣는다.
const subagentUpdate = (toolUseId: string, task: Record<string, unknown>): SessionEvent =>
  acpEvent('s1', {
    sessionUpdate: 'subagent_update',
    sessionId: acpChildSession(toolUseId),
    _meta: { 'com.orcinus-orca/task': task }
  })
const subagentStarted = (toolUseId: string): SessionEvent =>
  subagentUpdate(toolUseId, { phase: 'started' })
const subagentSettled = (toolUseId: string): SessionEvent =>
  subagentUpdate(toolUseId, { phase: 'settled', status: 'completed' })

describe('TurnCoordinator.run — consume → reduce → persist ∥ forward', () => {
  it('이벤트마다 persist 와 forward 를 모두 호출하고, terminal 관찰 시 합성하지 않는다', async () => {
    const runtime = fakeRuntime([[sessionUpdated, telemetry]])
    const deps = makeDeps(runtime)
    const turn = makeTurn()

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })

    expect(deps.persist.persist).toHaveBeenCalledTimes(2)
    expect(deps.forward.forward).toHaveBeenCalledTimes(2)
    // 제목 트리거는 session.updated 와 telemetry 모두에서(title 구독자) — 2회. 실 구현 maybeStart 는
    // titleGenerationStarted 가드로 2번째를 no-op 하지만 스파이는 호출 횟수만 센다.
    expect(deps.titles.maybeStart).toHaveBeenCalledTimes(2)
    expect(deps.registry.promote).toHaveBeenCalledWith(turn, 's1')
    // active turn 회계는 증가/감소 짝이 맞아야 한다
    expect(deps.activeTurns.begin).toHaveBeenCalledTimes(1)
    expect(deps.activeTurns.end).toHaveBeenCalledTimes(1)
  })

  it('사용량 갱신과 턴 끝의 팬아웃은 등록 순서(usage→history→title→relay)로 소비된다(순서 계약)', async () => {
    const runtime = fakeRuntime([[usageEvent('s1'), telemetry]])
    const deps = makeDeps(runtime)

    await new TurnCoordinator(deps).run(makeTurn(), REQUEST, { sharedPathProjectId: null })

    // usage 가 history 의 currentAssistantMessageId reset 전에, title 이 relay 전에 실행된다는
    // 불변식은 bootstrap 의 버스 등록 순서가 소유한다(동기·등록순 emit). 사용량 갱신은 title 을 깨우지 않는다.
    expect(deps.order).toEqual(['usage', 'history', 'relay', 'history', 'title', 'relay'])
  })

  it('terminal 없는 스트림은 합성 끝(end_turn)으로 마감한다', async () => {
    const runtime = fakeRuntime([[sessionUpdated]])
    const deps = makeDeps(runtime)
    const turn = makeTurn()

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })

    // session.info(1) + 합성 끝(1) = 2
    expect(deps.persist.persist).toHaveBeenCalledTimes(2)
    const last = (deps.forward.forward as ReturnType<typeof vi.fn>).mock.calls.at(-1)![1]
    expect(turnEndOf(last as SessionEvent)).toBe('end_turn')
  })

  it('AskUserQuestion tool_call_update(in_progress) 는 askPendingIds 적재 + flushAskAnswers 한다', async () => {
    const ask = toolStartEvent('s1', 'a1', 'AskUserQuestion')
    const runtime = fakeRuntime([[ask, telemetry]])
    const deps = makeDeps(runtime)
    const turn = makeTurn()

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })

    expect(turn.askPendingIds).toContain('a1')
    expect(deps.persist.flushAskAnswers).toHaveBeenCalledWith(turn, 'owner')
  })
})

describe('TurnCoordinator.run — steer 커밋 (user echo 기반, handoff 0060 D1·D2)', () => {
  // 하위 도구 호출은 하위 세션 id 가 부모 도구 호출을 싣는다(acpChildSession).
  const sessionOf = (parent?: string): string =>
    parent !== undefined ? acpChildSession(parent) : 's1'
  const toolStarted = (id: string, parent?: string): SessionEvent =>
    toolStartEvent(sessionOf(parent), id, 'Bash')
  const toolCompleted = (id: string, parent?: string): SessionEvent =>
    toolDoneEvent(sessionOf(parent), id)
  const text = textEvent('s1', 'x')
  const echo = (t: string, uuid?: string): SessionEvent => echoEvent('s1', t, uuid)

  // 게이트 flush 된 steer 배치가 큐에 있는 상태로 코디네이터를 돌리고, forward 된 이벤트 타입
  // 순서를 돌려준다. 항목마다 flushHeld 를 호출해 "게이트 훅이 항목 단위 배치(uuid=id)로 stdin
  // 주입한 뒤" 를 시뮬레이트한다 — echo 는 flushed 배치에만 매칭된다(0060 D3).
  async function runSteer(
    script: SessionEvent[],
    items: Array<{ id: string; text: string }> = [{ id: 'steer-1', text: 'my feedback' }]
  ): Promise<{
    types: string[]
    persistSteer: ReturnType<typeof vi.fn>
    pendingMessages: PendingMessageQueue
  }> {
    const runtime = fakeRuntime([script])
    const pendingMessages = new PendingMessageQueue()
    for (const item of items) {
      pendingMessages.enqueue('s1', { text: item.text }, Date.now(), item.id)
      const batch = pendingMessages.reserveHeld('s1', item.id)!
      pendingMessages.commitMany('s1', [batch])
    }
    const persistSteer = vi.fn(() => 42)
    const deps = makeDeps(runtime, {
      pendingMessages,
      persist: {
        persist: vi.fn(),
        flushAskAnswers: vi.fn(),
        commitUserMessage: persistSteer
      } as unknown as TurnCoordinatorDeps<W>['persist']
    })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    const types = (deps.forward.forward as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      kindOf(c[1] as SessionEvent)
    )
    return { types, persistSteer, pendingMessages }
  }

  it('echo(uuid 매칭) 후 첫 비-echo 이벤트에서 flush 하고, echo 자체는 forward 되지 않는다', async () => {
    const { types, persistSteer, pendingMessages } = await runSteer([
      sessionUpdated,
      toolStarted('t1'),
      toolCompleted('t1'),
      echo('my feedback', 'steer-1'),
      text,
      telemetry
    ])
    expect(persistSteer).toHaveBeenCalledTimes(1)
    expect(types).not.toContain('echo')
    // 도구 취합 → echo(소비 확정) 직후, continuation 텍스트(message.completed) 이전에 커밋.
    const flushIdx = types.indexOf('prompt.accepted')
    expect(flushIdx).toBeGreaterThan(types.indexOf('tool_call_update:completed'))
    expect(flushIdx).toBeLessThan(types.lastIndexOf('message'))
    expect(pendingMessages.takeForRespawn('s1')).toEqual([])
  })

  it('echo 없이는 최상위 도구 경계·telemetry 에서도 flush 하지 않는다 — pending 잔존(다음 send 이월)', async () => {
    const { types, persistSteer, pendingMessages } = await runSteer([
      sessionUpdated,
      toolStarted('t1'),
      toolCompleted('t1'),
      text,
      telemetry
    ])
    expect(persistSteer).not.toHaveBeenCalled()
    expect(types).not.toContain('prompt.accepted')
    // 미소비 flushed 배치는 carryover(다음 send 이월) 대상으로 잔존한다.
    expect(pendingMessages.takeForRespawn('s1').flatMap((b) => b.ids)).toEqual(['steer-1'])
  })

  it('echo 의 uuid 가 미보존이면 text 완전일치로 폴백 매칭한다', async () => {
    const { persistSteer, pendingMessages } = await runSteer([
      sessionUpdated,
      echo('my feedback'),
      text,
      telemetry
    ])
    expect(persistSteer).toHaveBeenCalledTimes(1)
    expect(pendingMessages.takeForRespawn('s1')).toEqual([])
  })

  it('다건 pending 중 echo 된 항목만 flush 하고 나머지는 잔존한다', async () => {
    const { persistSteer, pendingMessages } = await runSteer(
      [sessionUpdated, echo('first', 'a'), text, telemetry],
      [
        { id: 'a', text: 'first' },
        { id: 'b', text: 'second' }
      ]
    )
    expect(persistSteer).toHaveBeenCalledTimes(1)
    expect((persistSteer.mock.calls[0][1] as { text: string }).text).toBe('first')
    expect(pendingMessages.takeForRespawn('s1').flatMap((b) => b.ids)).toEqual(['b'])
  })

  it('연속 echo 로 소비된 복수 배치는 각자 커밋된다 (배치 단위 유지, 0067)', async () => {
    const { persistSteer, pendingMessages } = await runSteer(
      [sessionUpdated, echo('first', 'a'), echo('second', 'b'), text, telemetry],
      [
        { id: 'a', text: 'first' },
        { id: 'b', text: 'second' }
      ]
    )
    expect(persistSteer).toHaveBeenCalledTimes(2)
    expect(persistSteer.mock.calls.map((c) => (c[1] as { text: string }).text)).toEqual([
      'first',
      'second'
    ])
    expect(pendingMessages.takeForRespawn('s1')).toEqual([])
  })

  it('echo 직후 스트림이 telemetry 로 끝나면 telemetry persist 후 flush 된다', async () => {
    const { types, persistSteer } = await runSteer([
      sessionUpdated,
      echo('my feedback', 'steer-1'),
      telemetry
    ])
    expect(persistSteer).toHaveBeenCalledTimes(1)
    expect(types.indexOf('prompt.accepted')).toBeGreaterThan(types.indexOf('end'))
  })

  it('매칭되지 않는 echo(초기 프롬프트 등)는 무시한다', async () => {
    const { persistSteer, pendingMessages } = await runSteer([
      sessionUpdated,
      echo('unrelated prompt text'),
      telemetry
    ])
    expect(persistSteer).not.toHaveBeenCalled()
    expect(pendingMessages.takeForRespawn('s1').flatMap((b) => b.ids)).toEqual(['steer-1'])
  })

  it('pending steer 가 없으면 echo/경계에서도 flush(persist) 하지 않는다', async () => {
    const runtime = fakeRuntime([
      [sessionUpdated, toolStarted('t1'), toolCompleted('t1'), echo('stray'), telemetry]
    ])
    const persistSteer = vi.fn(() => 42)
    const deps = makeDeps(runtime, {
      pendingMessages: new PendingMessageQueue(),
      persist: {
        persist: vi.fn(),
        flushAskAnswers: vi.fn(),
        commitUserMessage: persistSteer
      } as unknown as TurnCoordinatorDeps<W>['persist']
    })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(persistSteer).not.toHaveBeenCalled()
  })
})

describe('TurnCoordinator.run — 턴-시작 배치 소비 (응답 시작 증거, 0069)', () => {
  const output = textEvent('s1', 'answer')
  const toolFirst = toolStartEvent('s1', 't1', 'Bash')
  const echo = (t: string, uuid: string): SessionEvent => echoEvent('s1', t, uuid)

  // 턴 프롬프트(uuid=p1, flushItem)와 선택적 프렐류드/steer 배치를 큐에 세팅하고 코디네이터를
  // 돌린다 — request 에 promptUuid(+preludes)를 실어 chat-turn 배선을 시뮬레이트한다.
  async function runTurnOpen(
    script: SessionEvent[],
    opts: { preludeIds?: string[]; steerIds?: string[] } = {}
  ): Promise<{
    types: string[]
    commitUser: ReturnType<typeof vi.fn>
    pendingMessages: PendingMessageQueue
  }> {
    const runtime = fakeRuntime([script])
    const pendingMessages = new PendingMessageQueue()
    const preludes = (opts.preludeIds ?? []).map((id) => {
      pendingMessages.enqueue('s1', { text: `carry-${id}` }, Date.now(), id)
      const batch = pendingMessages.reserveItem('s1', id)!
      pendingMessages.commitMany('s1', [batch])
      return batch
    })
    pendingMessages.enqueue('s1', { text: 'hello' }, Date.now(), 'p1')
    const mainBatch = pendingMessages.reserveItem('s1', 'p1')!
    pendingMessages.commitMany('s1', [mainBatch])
    for (const id of opts.steerIds ?? []) {
      pendingMessages.enqueue('s1', { text: `steer-${id}` }, Date.now(), id)
      const batch = pendingMessages.reserveHeld('s1', id)!
      pendingMessages.commitMany('s1', [batch])
    }
    const commitUser = vi.fn(() => 42)
    const deps = makeDeps(runtime, {
      pendingMessages,
      persist: {
        persist: vi.fn(),
        flushAskAnswers: vi.fn(),
        commitUserMessage: commitUser
      } as unknown as TurnCoordinatorDeps<W>['persist']
    })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    const request = {
      sessionId: 's1',
      text: mainBatch.text,
      promptUuid: mainBatch.uuid,
      ...(preludes.length > 0 ? { preludes } : {})
    } as unknown as TurnRequest
    await new TurnCoordinator(deps).run(turn, request, { sharedPathProjectId: null })
    const types = (deps.forward.forward as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      kindOf(c[1] as SessionEvent)
    )
    return { types, commitUser, pendingMessages }
  }

  it('echo 없이 첫 모델 출력에서 턴 프롬프트가 커밋된다 — 출력 이벤트 forward 이전', async () => {
    const { types, commitUser, pendingMessages } = await runTurnOpen([
      sessionUpdated,
      output,
      telemetry
    ])
    expect(commitUser).toHaveBeenCalledTimes(1)
    expect((commitUser.mock.calls[0][1] as { text: string }).text).toBe('hello')
    expect(types.indexOf('prompt.accepted')).toBeLessThan(types.indexOf('message'))
    expect(pendingMessages.takeForRespawn('s1')).toEqual([])
  })

  it('도구-first 턴 — tool.call.started 앵커로 user row 가 도구 파트보다 먼저 커밋된다', async () => {
    const { types, commitUser } = await runTurnOpen([sessionUpdated, toolFirst, telemetry])
    expect(commitUser).toHaveBeenCalledTimes(1)
    expect(types.indexOf('prompt.accepted')).toBeLessThan(
      types.indexOf('tool_call_update:in_progress')
    )
  })

  it('모델 출력이 없으면 소비하지 않는다 — respawn 이월 잔존(D2)', async () => {
    const { commitUser, pendingMessages } = await runTurnOpen([sessionUpdated, telemetry])
    expect(commitUser).not.toHaveBeenCalled()
    expect(pendingMessages.takeForRespawn('s1').flatMap((b) => b.ids)).toEqual(['p1'])
  })

  it('늦은 턴-시작 echo 는 무해 — 이중 커밋 없음', async () => {
    const { commitUser } = await runTurnOpen([
      sessionUpdated,
      output,
      echo('hello', 'p1'),
      telemetry
    ])
    expect(commitUser).toHaveBeenCalledTimes(1)
  })

  it('프렐류드 배치도 첫 출력에서 프롬프트와 함께 개별 배치로 커밋된다', async () => {
    const { commitUser, pendingMessages } = await runTurnOpen([sessionUpdated, output, telemetry], {
      preludeIds: ['c1', 'c2']
    })
    expect(commitUser).toHaveBeenCalledTimes(3)
    expect(commitUser.mock.calls.map((c) => (c[1] as { text: string }).text)).toEqual([
      'carry-c1',
      'carry-c2',
      'hello'
    ])
    expect(pendingMessages.takeForRespawn('s1')).toEqual([])
  })

  it('mid-turn 게이트 flush(steer)는 모델 출력로 소비되지 않는다 — echo 만(D2 보존)', async () => {
    const { commitUser, pendingMessages } = await runTurnOpen([sessionUpdated, output, telemetry], {
      steerIds: ['sA']
    })
    expect(commitUser).toHaveBeenCalledTimes(1) // 턴 프롬프트만
    expect(pendingMessages.takeForRespawn('s1').flatMap((b) => b.ids)).toEqual(['sA'])
  })
})

describe('TurnCoordinator.run — retry', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('재시도성 에러 + 첫 이벤트 전이면 turn.retrying 후 재시도해 다음 attempt 로 성공한다', async () => {
    const runtime = fakeRuntime([
      () => {
        throw new Error('transient')
      },
      [telemetry]
    ])
    const deps = makeDeps(runtime, {
      classifyError: vi.fn(
        () =>
          ({ kind: 'stream_error', message: 'x', retryable: true }) as unknown as ClassifiedError
      )
    })
    const retryRelay = vi.spyOn(deps.forward, 'relay')
    const turn = makeTurn()

    const p = new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    await vi.advanceTimersByTimeAsync(1_000)
    await p

    const types = (deps.forward.forward as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      kindOf(c[1] as SessionEvent)
    )
    expect(retryRelay).not.toHaveBeenCalledWith(
      turn,
      expect.objectContaining({ type: 'turn.retrying' })
    )
    expect(types).toContain('retry')
    expect(types).toContain('end')
    expect(runtime.sendCount).toBe(2)
    // 두 attempt 모두 active turn 짝이 맞아야 한다(누수 없음)
    expect(deps.activeTurns.begin).toHaveBeenCalledTimes(2)
    expect(deps.activeTurns.end).toHaveBeenCalledTimes(2)
  })
})

// 0314 — coordinator 는 `subagent.task`·도구 결과로 백그라운드 상태를 만들지 않는다(AR-02). 상태의
// 원천은 provider 경로가 넘긴 정본 이벤트뿐이고, coordinator 는 선택자만 읽는다.
const backgroundCall = (
  toolUseId: string,
  mode: 'foreground' | 'background'
): Parameters<BackgroundTaskTracker['observe']>[0] => ({
  type: 'background.call',
  sessionId: 's1',
  toolUseId,
  phase: 'returned',
  patch: { mode, status: mode === 'background' ? 'async_launched' : 'completed' },
  source: { generation: 'g', sequence: 1, receivedAt: 1, replay: false }
})
const settledBackgroundFlags = (deps: CoordDeps): Array<boolean | undefined> =>
  (deps.forward.forward as ReturnType<typeof vi.fn>).mock.calls
    .map((c) => c[1] as SessionEvent)
    .filter((ev) => subagentOf(ev)?.phase === 'settled')
    .map((ev) => (ev.oo as { background?: boolean } | undefined)?.background)

describe('TurnCoordinator — 백그라운드 상태를 짐작하지 않는다 (0314)', () => {
  it('subagent.task·런치 영수증·권위 결과는 tracker 상태를 만들지 않는다', async () => {
    const receipt = toolDoneEvent('s1', 'a1', 'completed', {
      status: 'async_launched',
      agentId: 'x'
    })
    const completed = toolDoneEvent('s1', 'a3', 'completed', { summary: 'done' })
    const runtime = fakeRuntime([
      [
        subagentStarted('a1'),
        receipt,
        subagentStarted('a2'),
        subagentSettled('a2'),
        subagentStarted('a3'),
        completed,
        telemetry
      ]
    ])
    const tracker = new BackgroundTaskTracker()
    const changed = vi.fn()
    tracker.subscribe(changed)
    const deps = makeDeps(runtime, { backgroundTasks: tracker })
    const turn = makeTurn()
    turn.dbSessionId = 's1'

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(changed).not.toHaveBeenCalled()
    expect(tracker.hasCanonical('s1')).toBe(false)
    expect(tracker.hasPending('s1')).toBe(false)
    expect(tracker.count('s1')).toBe(0)
    expect(tracker.isAsyncLaunched('s1', 'a1')).toBe(false)
  })
})

// 0314 EP-02·EP-07 — coordinator 의 정본 읽기 자리. 중단·실패 정착은 정본이 백그라운드로 본 호출의
// 후손을 덮지 않고, 중단 클릭 뒤 도착한 task id 의 라이브 정지는 정본 판정으로 분기한다.
describe('TurnCoordinator — 정본 선택자 소비 자리 (0314)', () => {
  const toolStarted = (id: string, parent?: string): SessionEvent =>
    toolStartEvent(parent ? acpChildSession(parent) : 's1', id, 'Bash')
  const settledToolRuns = (deps: CoordDeps): string[] =>
    (deps.forward.forward as ReturnType<typeof vi.fn>).mock.calls
      .map((c) => c[1] as SessionEvent)
      .flatMap((ev) => (toolSettledOf(ev) ? [toolSettledOf(ev)!.toolCallId] : []))

  it.each(['abort', 'fail'] as const)(
    '%s 정착은 정본 백그라운드 호출의 후손을 남기고 나머지 열린 실행만 마감한다',
    async (mode) => {
      const tracker = new BackgroundTaskTracker()
      tracker.observe(backgroundCall('bg', 'background'))
      const turn = makeTurn()
      turn.dbSessionId = 's1'
      const runtime = fakeRuntime([])
      runtime.send = async function* () {
        yield toolStarted('bg-child', 'bg')
        yield toolStarted('plain')
        if (mode === 'abort') turn.controller.abort()
        else throw new Error('stream failed')
      }
      const deps = makeDeps(runtime, { backgroundTasks: tracker })
      deps.persist.finalizeTurn = vi.fn()

      await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
      expect(settledToolRuns(deps)).toEqual(['plain'])
      expect([...turn.openToolRuns.keys()]).toEqual(['bg-child'])
    }
  )

  it.each([
    ['background', []],
    ['foreground', ['a1']]
  ] as const)(
    '중단 클릭 뒤 task id 가 도착하면 정본이 %s 로 본 태스크는 backgroundTask 선행이 %j 다',
    async (mode, expectedBackgroundCalls) => {
      const tracker = new BackgroundTaskTracker()
      tracker.observe(backgroundCall('a1', mode))
      const runtime = fakeRuntime([
        [subagentUpdate('a1', { phase: 'started', taskId: 'task-9' }), telemetry]
      ])
      const backgroundTask = vi.fn<(toolUseId: string) => Promise<boolean>>(async () => true)
      const stopTask = vi.fn(async () => {})
      Object.assign(runtime, { backgroundTask, stopTask })
      const deps = makeDeps(runtime, { backgroundTasks: tracker })
      const turn = makeTurn()
      turn.dbSessionId = 's1'
      turn.stoppedSubagents.add('a1')

      await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
      await vi.waitFor(() => expect(stopTask).toHaveBeenCalledWith('task-9'))
      expect(backgroundTask.mock.calls.map((call) => call[0])).toEqual(expectedBackgroundCalls)
    }
  )
})

describe('TurnCoordinator — settled background enrich + listen 회계 (0143)', () => {
  it('정본이 백그라운드로 본 태스크의 settled 는 background:true 로 emit 된다(통지 게이팅)', async () => {
    const runtime = fakeRuntime([[subagentStarted('a1'), subagentSettled('a1'), telemetry]])
    const tracker = new BackgroundTaskTracker()
    tracker.observe(backgroundCall('a1', 'background'))
    const deps = makeDeps(runtime, { backgroundTasks: tracker })
    const turn = makeTurn()
    turn.dbSessionId = 's1'

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(settledBackgroundFlags(deps)).toEqual([true])
  })

  it('정본이 포그라운드로 본 태스크와 정본에 없는 태스크의 settled 는 background 미부여', async () => {
    const runtime = fakeRuntime([
      [
        subagentStarted('a1'),
        subagentSettled('a1'),
        subagentStarted('a2'),
        subagentSettled('a2'),
        telemetry
      ]
    ])
    const tracker = new BackgroundTaskTracker()
    tracker.observe(backgroundCall('a1', 'foreground'))
    const deps = makeDeps(runtime, { backgroundTasks: tracker })
    const turn = makeTurn()
    turn.dbSessionId = 's1'

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(settledBackgroundFlags(deps)).toEqual([undefined, undefined])
  })

  // 0204 §10 EP-06(2) — 사용자가 중단한 태스크는 완료 통지를 만들지 않는다(0143 결정).
  it('사용자가 중단한 태스크의 settled 는 정본이 백그라운드로 봤어도 background 미부여', async () => {
    const runtime = fakeRuntime([[subagentStarted('a1'), subagentSettled('a1'), telemetry]])
    const tracker = new BackgroundTaskTracker()
    tracker.observe(backgroundCall('a1', 'background'))
    const deps = makeDeps(runtime, { backgroundTasks: tracker })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    // 사용자가 중단 버튼을 눌렀다 — 확정이 도착하기 전 상태.
    turn.stoppedSubagents.add('a1')

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(settledBackgroundFlags(deps)).toEqual([undefined])
  })

  // 중단 표식은 태스크별이다 — 같은 턴의 중단하지 않은 백그라운드 태스크는 그대로 받는다.
  it('중단하지 않은 태스크는 같은 조건에서 background:true 를 받는다', async () => {
    const runtime = fakeRuntime([
      [
        subagentStarted('a1'),
        subagentSettled('a1'),
        subagentStarted('a2'),
        subagentSettled('a2'),
        telemetry
      ]
    ])
    const tracker = new BackgroundTaskTracker()
    tracker.observe(backgroundCall('a1', 'background'))
    tracker.observe({
      ...backgroundCall('a2', 'background'),
      source: { generation: 'g', sequence: 2, receivedAt: 2, replay: false }
    })
    const deps = makeDeps(runtime, { backgroundTasks: tracker })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    turn.stoppedSubagents.add('a1')

    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(settledBackgroundFlags(deps)).toEqual([undefined, true])
  })

  it('listen 턴은 activeTurns 회계에 계상하지 않는다', async () => {
    const runtime = fakeRuntime([[telemetry]])
    const deps = makeDeps(runtime)

    await new TurnCoordinator(deps).run(
      makeTurn(),
      { ...REQUEST, text: '' },
      { sharedPathProjectId: null, kind: 'listen' }
    )
    expect(deps.activeTurns.begin).not.toHaveBeenCalled()
    expect(deps.activeTurns.end).not.toHaveBeenCalled()
  })

  it('listen 턴은 send 가 아니라 runtime.listen 으로 프레임을 연다 (0149)', async () => {
    const runtime = fakeRuntime([[telemetry]])
    const sendSpy = vi.spyOn(runtime, 'send')
    const listenSpy = vi.spyOn(runtime, 'listen')
    const deps = makeDeps(runtime)

    await new TurnCoordinator(deps).run(
      makeTurn(),
      { ...REQUEST, text: '' },
      { sharedPathProjectId: null, kind: 'listen' }
    )
    expect(listenSpy).toHaveBeenCalledTimes(1)
    expect(sendSpy).not.toHaveBeenCalled()
  })
})

// 턴 종류별 동시 턴 계상과 입력 전달 정책은 turn-policy가 소유한다.
describe('turnPolicyFor — 턴 종류별 정책', () => {
  it('listen 턴은 동시 턴 미계상 · 입력 미push', () => {
    expect(turnPolicyFor('listen')).toEqual({
      countsAsActive: false,
      pushesInput: false
    })
  })

  it('user·continuation 턴은 동시 턴 계상 · 입력 push', () => {
    for (const kind of ['user', 'continuation'] as const) {
      expect(turnPolicyFor(kind)).toEqual({
        countsAsActive: true,
        pushesInput: true
      })
    }
  })
})

describe('TurnCoordinator — listen 턴 종료 후 수명', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('listen 턴이 종료된 뒤 시간이 지나도 abort 하지 않는다', async () => {
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    const deps = makeDeps(fakeRuntime([[telemetry]]))

    await new TurnCoordinator(deps).run(
      turn,
      { ...REQUEST, text: '' },
      {
        sharedPathProjectId: null,
        kind: 'listen'
      }
    )
    vi.advanceTimersByTime(30 * 60_000)
    expect(turn.controller.signal.aborted).toBe(false)
  })
})

// 0239 — 결과 없이 끝난 도구의 terminal·철회 정착(AC1·AC2·AC4 · SD-01·SD-02 · §10 EP-02·EP-03 ④).
describe('0239 — 결과 없이 끝난 도구 정착', () => {
  const started = (id: string, parent?: string): SessionEvent =>
    toolStartEvent(parent ? acpChildSession(parent) : 's1', id, 'Bash')
  const completed = (id: string): SessionEvent => toolDoneEvent('s1', id, 'completed', 'ok')
  const error: SessionEvent = errorEvent('s1', 'failed')
  const forwarded = (deps: CoordDeps): SessionEvent[] =>
    vi.mocked(deps.forward.forward).mock.calls.map((call) => call[1])
  const persisted = (deps: CoordDeps): SessionEvent[] =>
    vi.mocked(deps.persist.persist).mock.calls.map((call) => call[1])
  // 도구 정착은 처리기 값(settled)으로, 도구 시작·끝은 ACP 갱신 상태로 적는다.
  const shape = (ev: SessionEvent): string => {
    const settled = toolSettledOf(ev)
    if (settled) return `completed:${settled.toolCallId}:${settled.nonExecution?.kind ?? 'real'}`
    const acp = (
      ev as unknown as { acp?: { sessionUpdate?: string; status?: string; toolCallId?: string } }
    ).acp
    if (acp?.sessionUpdate === 'tool_call_update' && acp.status === 'in_progress')
      return `started:${acp.toolCallId}`
    if (acp?.sessionUpdate === 'tool_call_update' && acp.status === 'completed')
      return `completed:${acp.toolCallId}:real`
    return kindOf(ev)
  }
  const run = async (events: SessionEvent[], deps?: CoordDeps): Promise<CoordDeps> => {
    const d = deps ?? makeDeps(fakeRuntime([events]))
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(d).run(turn, REQUEST, { sharedPathProjectId: null })
    return d
  }

  it('AC1 — telemetry 직전에 결과 없는 실행을 no_result 로 정착한다(버스 순서)', async () => {
    const deps = await run([started('a'), started('b'), completed('b'), telemetry])
    expect(forwarded(deps).map(shape)).toEqual([
      'started:a',
      'started:b',
      'completed:b:real',
      'completed:a:no_result',
      'end'
    ])
    // history 도 같은 순서로 받는다 — finalize(telemetry) 전에 결과가 영속된다.
    expect(persisted(deps).map(shape)).toEqual(forwarded(deps).map(shape))
    expect(toolSettledOf(forwarded(deps)[3]!)).toMatchObject({
      isError: true,
      result: { reason: 'not_executed' },
      nonExecution: { source: 'host', kind: 'no_result' }
    })
  })

  it('AC2 — error terminal 도 방출 전에 정착하고, 뒤따른 terminal 에서 다시 정착하지 않는다', async () => {
    const deps = await run([started('a'), telemetry, error])
    // 실패 뒤에도 하네스의 끝 갱신(end:error)이 그대로 나간다(D-005).
    expect(forwarded(deps).map(shape)).toEqual([
      'started:a',
      'completed:a:no_result',
      'end',
      'error',
      'end:error'
    ])
    const onlyError = await run([started('a'), error])
    expect(forwarded(onlyError).map(shape)).toEqual([
      'started:a',
      'completed:a:no_result',
      'error',
      'end:error'
    ])
  })

  it('AC2 — terminal 없이 끝난 스트림은 합성 telemetry 전에 정착한다', async () => {
    const deps = await run([started('a')])
    expect(forwarded(deps).map(shape)).toEqual(['started:a', 'completed:a:no_result', 'end'])
  })

  it('AC2 — error 정착은 소비된 steer의 message.committed보다 먼저 이전 응답을 닫는다', async () => {
    const pendingMessages = new PendingMessageQueue()
    pendingMessages.enqueue('s1', { text: 'next instruction' }, Date.now(), 'steer-1')
    const batch = pendingMessages.reserveHeld('s1', 'steer-1')!
    pendingMessages.commitMany('s1', [batch])
    const deps = makeDeps(
      fakeRuntime([[started('a'), echoEvent('s1', 'next instruction', 'steer-1'), error]]),
      { pendingMessages }
    )
    deps.persist.commitUserMessage = vi.fn(() => 42)
    await run([], deps)
    expect(forwarded(deps).map(shape)).toEqual([
      'started:a',
      'completed:a:no_result',
      'prompt.accepted',
      'error',
      'end:error'
    ])
    expect(deps.persist.commitUserMessage).toHaveBeenCalledOnce()
    expect(pendingMessages.takeForRespawn('s1')).toEqual([])
  })

  it('AC3 경로 — coordinator 는 정본 상태로 보존 집합을 판정한다', async () => {
    const tracker = new BackgroundTaskTracker()
    tracker.observe({
      type: 'background.call',
      sessionId: 's1',
      source: { generation: 'g', sequence: 1, receivedAt: 1, replay: false },
      toolUseId: 'bg',
      phase: 'returned',
      patch: { mode: 'background', status: 'async_launched' }
    })
    const deps = makeDeps(
      fakeRuntime([[started('bg-child', 'bg'), started('orphan-child', 'gone'), telemetry]]),
      { backgroundTasks: tracker }
    )
    await run([], deps)
    expect(forwarded(deps).map(shape)).toEqual([
      'started:bg-child',
      'started:orphan-child',
      'completed:orphan-child:no_result',
      'end'
    ])
  })

  // 0314 — 정본 유무로 경로를 가르지 않는다. 정본 이벤트를 못 본 세션은 빈 상태라 보존할
  // 백그라운드 호출이 없고, 부모 있는 실행도 결과 없이 끝난 도구로 정착한다(plan §10 경계 1).
  it('AC3 경로 — 정본 이벤트가 없는 세션은 빈 상태로 판정해 부모 있는 실행도 정착한다', async () => {
    const deps = await run([started('p'), started('child', 'p'), telemetry])
    expect(forwarded(deps).map(shape)).toEqual([
      'started:p',
      'started:child',
      'completed:p:no_result',
      'completed:child:no_result',
      'end'
    ])
  })

  // 0314 ΔV1 EP-02′ — terminal 없이 끝난 스트림의 정착(합성 telemetry 직전)도 같은 정본 상태를
  // 받는다. 정본 백그라운드 호출의 후손은 남기고(빈 상태와 구별), 부모가 정본에 없는 실행은
  // 정착한다(`undefined` 와 구별).
  it('AC3 경로 — terminal 없이 끝난 스트림도 정본 상태로 보존 집합을 판정한다', async () => {
    const tracker = new BackgroundTaskTracker()
    tracker.observe({
      type: 'background.call',
      sessionId: 's1',
      source: { generation: 'g', sequence: 1, receivedAt: 1, replay: false },
      toolUseId: 'bg',
      phase: 'returned',
      patch: { mode: 'background', status: 'async_launched' }
    })
    const deps = makeDeps(
      fakeRuntime([[started('bg-child', 'bg'), started('orphan-child', 'gone')]]),
      { backgroundTasks: tracker }
    )
    await run([], deps)
    expect(forwarded(deps).map(shape)).toEqual([
      'started:bg-child',
      'started:orphan-child',
      'completed:orphan-child:no_result',
      'end'
    ])
  })

  it('AC3 경로 — terminal 없이 끝난 스트림에서 정본 없는 세션은 부모 있는 실행도 정착한다', async () => {
    const deps = await run([started('p'), started('child', 'p')])
    expect(forwarded(deps).map(shape)).toEqual([
      'started:p',
      'started:child',
      'completed:p:no_result',
      'completed:child:no_result',
      'end'
    ])
  })

  it('AC4 — 철회는 열린 id 만 즉시 정착하고 내부 이벤트는 버스에 닿지 않는다', async () => {
    const deps = await run([
      started('a'),
      started('b'),
      completed('b'),
      retractedEvent('s1', 'a'),
      retractedEvent('s1', 'b'),
      started('c'),
      telemetry
    ])
    expect(forwarded(deps).map(shape)).toEqual([
      'started:a',
      'started:b',
      'completed:b:real',
      'completed:a:retracted',
      'started:c',
      'completed:c:no_result',
      'end'
    ])
    expect(persisted(deps).some((ev) => retractedToolOf(ev) !== undefined)).toBe(false)
    expect(forwarded(deps).some((ev) => retractedToolOf(ev) !== undefined)).toBe(false)
  })

  it('이미 중단된 턴은 스트림을 시작하거나 도구를 열지 않는다', async () => {
    const runtime = fakeRuntime([[started('a')]])
    const deps = makeDeps(runtime)
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    turn.controller.abort()
    await new TurnCoordinator(deps).run(turn, REQUEST, { sharedPathProjectId: null })
    expect(
      forwarded(deps).some(
        (ev) =>
          ev.type === 'session.tool' &&
          ev.acp !== undefined &&
          'status' in ev.acp &&
          ev.acp.status === 'completed'
      )
    ).toBe(false)
    expect([...turn.openToolRuns.keys()]).toEqual([])
    expect(runtime.sendCount).toBe(0)
  })
})

describe('TurnCoordinator.run — retry reopen gate (0301)', () => {
  const retryable = (err: unknown): ClassifiedError =>
    ({
      category: 'stream_error',
      message: err instanceof Error ? err.message : String(err),
      retryable: true
    }) as ClassifiedError
  type Step = 'throw' | 'event-then-throw' | 'ok'
  let order: string[]
  let warn: ReturnType<typeof vi.fn<(event: string, data?: Record<string, unknown>) => void>>
  beforeEach(() => {
    vi.useFakeTimers()
    order = []
    warn = vi.fn<(event: string, data?: Record<string, unknown>) => void>()
    const logger = {
      debug: () => {},
      info: () => {},
      warn,
      error: () => {},
      child: () => logger
    }
    setRootLogger(logger)
  })
  afterEach(() => {
    setRootLogger(null)
    vi.useRealTimers()
  })
  function scripted(
    steps: Step[],
    failures: Error[] = []
  ): CoordinatorRuntime & {
    sendCount: number
  } {
    const runtime = fakeRuntime([[telemetry]])
    let count = 0
    const send = (): AsyncIterable<SessionEvent> => {
      const step = steps[count] ?? 'ok'
      const failure = failures[count] ?? new Error(`failure-${count + 1}`)
      count += 1
      order.push('send')
      return (async function* () {
        if (step === 'event-then-throw') yield sessionUpdated
        if (step !== 'ok') throw failure
        yield telemetry
      })()
    }
    return Object.defineProperties(runtime, {
      send: { value: send },
      listen: { value: send },
      sendCount: { get: () => count }
    })
  }
  function request(
    can: boolean,
    reopen: boolean
  ): TurnRequest & {
    canReopenInitialSubmission: ReturnType<typeof vi.fn>
    reopenInitialSubmission: ReturnType<typeof vi.fn>
  } {
    return {
      ...REQUEST,
      canReopenInitialSubmission: vi.fn(() => {
        order.push('canReopen')
        return can
      }),
      reopenInitialSubmission: vi.fn(() => {
        order.push('reopen')
        return reopen
      })
    }
  }
  async function run(
    runtime: CoordinatorRuntime,
    req: TurnRequest,
    opts: { kind?: 'listen'; afterRetrying?: (turn: TurnContext<W>) => void } = {}
  ): Promise<{ events: SessionEvent[]; deps: CoordDeps }> {
    const deps = makeDeps(runtime, { classifyError: vi.fn(retryable) })
    const turn = makeTurn()
    vi.mocked(deps.forward.forward).mockImplementation((_owner, ev) => {
      order.push(kindOf(ev))
      if (isRetryNotice(ev)) opts.afterRetrying?.(turn)
    })
    const p = new TurnCoordinator(deps).run(turn, req, {
      sharedPathProjectId: null,
      ...(opts.kind ? { kind: opts.kind } : {})
    })
    await vi.runAllTimersAsync()
    await p
    return {
      events: vi.mocked(deps.forward.forward).mock.calls.map((call) => call[1] as SessionEvent),
      deps
    }
  }
  const types = (events: SessionEvent[]): string[] => events.map(kindOf)
  const errorMessage = (events: SessionEvent[]): string | undefined =>
    events.map(errorOf).find((error) => error !== undefined)?.message

  it('B1 asks before backoff, reopens after backoff, then sends again', async () => {
    const runtime = scripted(['throw'])
    const req = request(true, true)
    const deps = makeDeps(runtime, { classifyError: vi.fn(retryable) })
    vi.mocked(deps.forward.forward).mockImplementation((_owner, ev) => {
      order.push(kindOf(ev))
    })
    const p = new TurnCoordinator(deps).run(makeTurn(), req, { sharedPathProjectId: null })
    await vi.advanceTimersByTimeAsync(999)
    expect(order).toEqual(['send', 'canReopen', 'retry'])
    expect(req.reopenInitialSubmission).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await p
    expect(order.slice(0, 5)).toEqual(['send', 'canReopen', 'retry', 'reopen', 'send'])
    expect(types(vi.mocked(deps.forward.forward).mock.calls.map((c) => c[1]))).not.toContain(
      'error'
    )
    expect(warn).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledWith(
      'chat.turn.retrying',
      expect.objectContaining({
        attempt: 1,
        maxRetries: 2,
        category: 'stream_error',
        message: 'failure-1'
      })
    )
  })

  it('B2 does not retry when the reservation can no longer be reopened', async () => {
    const runtime = scripted(['throw'])
    const req = request(false, true)
    const { events } = await run(runtime, req)
    expect(types(events)).not.toContain('retry')
    expect(req.reopenInitialSubmission).not.toHaveBeenCalled()
    expect(errorMessage(events)).toBe('failure-1')
    expect(runtime.sendCount).toBe(1)
    expect(warn).not.toHaveBeenCalled()
  })

  it('B3 ends with the original error when the reopen after backoff fails', async () => {
    const runtime = scripted(['throw'])
    const { events } = await run(runtime, request(true, false))
    expect(types(events).filter((type) => type === 'retry')).toHaveLength(1)
    expect(errorMessage(events)).toBe('failure-1')
    expect(runtime.sendCount).toBe(1)
  })

  it.each([
    ['B4 after an event arrived', ['event-then-throw'] as Step[], [new Error('late')], retryable],
    [
      'B5 for a stale submission',
      ['throw'] as Step[],
      [new Error('submission_stale:before-spawn')],
      retryable
    ],
    [
      'B6 for a non-retryable error',
      ['throw'] as Step[],
      [new Error('fatal')],
      (err: unknown) => ({ ...retryable(err), retryable: false })
    ]
  ])('does not ask to reopen %s', async (_name, steps, failures, classify) => {
    const runtime = scripted(steps, failures)
    const req = request(true, true)
    const deps = makeDeps(runtime, { classifyError: vi.fn(classify) })
    const p = new TurnCoordinator(deps).run(makeTurn(), req, { sharedPathProjectId: null })
    await vi.runAllTimersAsync()
    await p
    expect(req.canReopenInitialSubmission).not.toHaveBeenCalled()
    expect(req.reopenInitialSubmission).not.toHaveBeenCalled()
    expect(runtime.sendCount).toBe(1)
  })

  it('B7 does not ask on the last attempt and reports the last original error', async () => {
    const runtime = scripted(['throw', 'throw', 'throw'])
    const req = request(true, true)
    const { events } = await run(runtime, req)
    expect(req.canReopenInitialSubmission).toHaveBeenCalledTimes(2)
    expect(req.reopenInitialSubmission).toHaveBeenCalledTimes(2)
    expect(runtime.sendCount).toBe(3)
    expect(types(events).filter((type) => type === 'retry')).toHaveLength(2)
    expect(errorMessage(events)).toBe('failure-3')
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('B8 a listen turn pushes no input, so it retries without the delegates', async () => {
    const runtime = scripted(['throw'])
    const req = request(false, false)
    const { events } = await run(runtime, req, { kind: 'listen' })
    expect(req.canReopenInitialSubmission).not.toHaveBeenCalled()
    expect(req.reopenInitialSubmission).not.toHaveBeenCalled()
    expect(runtime.sendCount).toBe(2)
    expect(types(events)).toContain('retry')
  })

  it('B10 a Stop during backoff skips the reopen and the second send', async () => {
    const runtime = scripted(['throw'])
    const req = request(true, true)
    await run(runtime, req, { afterRetrying: (turn) => turn.controller.abort() })
    expect(req.canReopenInitialSubmission).toHaveBeenCalledOnce()
    expect(req.reopenInitialSubmission).not.toHaveBeenCalled()
    expect(runtime.sendCount).toBe(1)
  })
})

describe('VP-04 coordinator message identity & relay routing (k9~k11, k19, k21, k26)', () => {
  it('k9 & k19 encode userMessageId for single/multi-id batches without delimiter collision', () => {
    expect(userMessageId(['id1'])).toBe('u:id1')
    expect(userMessageId(['id1', 'id2'])).toBe('u:id1,id2')
    expect(userMessageId(['id1', 'id2'])).not.toBe(userMessageId(['id1', 'id3']))
    // k19: component encoding prevents delimiter collisions
    expect(userMessageId(['a,b'])).not.toBe(userMessageId(['a', 'b']))
    expect(userMessageId(['x:y'])).toBe('u:x%3Ay')
    const uuid = '550e8400-e29b-41d4-a716-446655440000'
    expect(userMessageId([uuid])).toBe(`u:${uuid}`)
  })

  it('k10 & k11 distinguish receivedMessageId variants and keep u:x !== i:x', () => {
    expect(receivedMessageId('u1', 'n1', () => 'gen')).toBe('i:u1')
    expect(receivedMessageId(undefined, 'n1', () => 'gen')).toBe('i:n:n1')
    expect(receivedMessageId(undefined, undefined, () => 'gen')).toBe('i:g:gen')
    expect(userMessageId(['x'])).not.toBe(receivedMessageId('x', undefined, () => 'gen'))
  })

  it('k21 merges rolled-back initial item with steer in real PendingMessageQueue and commits with combined userMessageId', async () => {
    const queue = new PendingMessageQueue()
    const itemA = queue.enqueue('s1', { text: 'first' }, 1, 'a')
    const reservedA = queue.reserveItem('s1', itemA.id)!
    queue.rollback('s1', reservedA.uuid)
    const itemB = queue.enqueue('s1', { text: 'second' }, 2, 'b')
    const merged = queue.reserveHeld('s1')!
    expect(merged.ids).toEqual([itemA.id, itemB.id])
    queue.commitMany('s1', [merged])

    const commitBatches: Array<{ messageKey?: string; text: string }> = []
    const relayEvents: SessionEvent[] = []
    const forwardEvents: SessionEvent[] = []
    const runtime = fakeRuntime([[echoEvent('s1', merged.text, merged.uuid)]])
    const deps = makeDeps(runtime, {
      pendingMessages: queue,
      persist: {
        persist: vi.fn(),
        flushAskAnswers: vi.fn(),
        commitUserMessage: vi.fn((_turn, batch) => {
          commitBatches.push(batch)
          return 10
        })
      },
      forward: {
        relay: vi.fn((_turn, ev) => relayEvents.push(ev)),
        forward: vi.fn((_owner, ev) => forwardEvents.push(ev))
      }
    })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(
      turn,
      { sessionId: 's1', text: 'first' } as unknown as TurnRequest,
      { sharedPathProjectId: null }
    )

    const expectedKey = userMessageId([itemA.id, itemB.id])
    expect(commitBatches[0]?.messageKey).toBe(expectedKey)
    const committed = relayEvents.find((ev) => ev.type === 'prompt.accepted')
    expect(committed).toMatchObject({
      type: 'prompt.accepted',
      oo: { ids: [itemA.id, itemB.id], messageKey: expectedKey }
    })
  })

  it('k26 routes commitConsumed and input.received message.committed through forward.relay and retry/error/aborted through forward.forward', async () => {
    const queue = new PendingMessageQueue()
    const item = queue.enqueue('s1', { text: 'queued' }, 1, 'q1')
    const batch = queue.reserveHeld('s1')!
    queue.commitMany('s1', [batch])

    const relaySpy = vi.fn()
    const forwardSpy = vi.fn()
    const runtime = fakeRuntime([
      [
        echoEvent('s1', 'queued', batch.uuid),
        userEvent('s1', 'rx-1', 'auto', { kind: 'scheduled', label: 'auto' })
      ]
    ])
    const deps = makeDeps(runtime, {
      pendingMessages: queue,
      persist: {
        persist: vi.fn(),
        flushAskAnswers: vi.fn(),
        commitUserMessage: vi.fn(() => 42)
      },
      forward: {
        relay: relaySpy,
        forward: forwardSpy
      }
    })
    const turn = makeTurn()
    turn.dbSessionId = 's1'
    await new TurnCoordinator(deps).run(
      turn,
      { sessionId: 's1', text: 'go' } as unknown as TurnRequest,
      { sharedPathProjectId: null }
    )

    const relayedCommitted = relaySpy.mock.calls.filter(
      ([t, ev]) => t === turn && (ev as SessionEvent).type === 'prompt.accepted'
    )
    const forwardedCommitted = forwardSpy.mock.calls.filter(
      ([, ev]) => (ev as SessionEvent).type === 'prompt.accepted'
    )
    expect(relayedCommitted).toHaveLength(2)
    expect(relayedCommitted[0]?.[1]).toMatchObject({ oo: { messageKey: userMessageId([item.id]) } })
    expect(relayedCommitted[1]?.[1]).toMatchObject({ oo: { messageKey: 'i:rx-1' } })
    expect(forwardedCommitted).toHaveLength(0)

    // Non-committed control events (turn.retrying / synthetic error) go to forward.forward, not forward.relay
    const relaySpy2 = vi.fn()
    const forwardSpy2 = vi.fn()
    const failingRuntime = {
      // eslint-disable-next-line require-yield
      send: async function* () {
        throw new Error('boom')
      }
    } as unknown as CoordinatorRuntime
    const deps2 = makeDeps(failingRuntime, {
      forward: { relay: relaySpy2, forward: forwardSpy2 },
      classifyError: vi.fn(() => ({
        category: 'stream_error' as const,
        message: 'boom',
        retryable: false
      }))
    })
    await new TurnCoordinator(deps2).run(makeTurn(), REQUEST, { sharedPathProjectId: null })
    expect(forwardSpy2.mock.calls.some(([, ev]) => errorOf(ev as SessionEvent) !== undefined)).toBe(
      true
    )
    expect(relaySpy2).not.toHaveBeenCalled()
  })
})

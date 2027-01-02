// 0364 ST-02 · SD-02 — 턴 조정자는 처리기의 세션 이벤트만으로 턴 규칙을 지킨다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 발행 · 저장 · 정착을 한 시간표로 적어 순서와 결과를 함께 본다. 삽입 확정(0354)은 그 보호 시험이 덮는다(plan §3-3).
// - 구간: 이 턴이 시작을 본 구간의 끝만 이 턴의 끝이다. 앞 응답의 끝과 거기 실린 실패는 갱신으로만 지나간다.
// - 정착: 결과 없는 도구는 응답의 끝 앞에서 실행되지 않음으로 정착한다. 하네스가 취소로 끝냈거나 끝 없이 끊긴 스트림은 그
//   뒤에 정착하고, 사용자가 멈춘 턴은 중단으로, 던진 스트림은 실패로 정착한다. 실패하거나 멈춘 작업은 그 아래 열린 도구까지
//   정착한다. 정착은 도구를 부른 부모를 함께 싣는다.
// - 실패: 응답의 끝을 저장 · 창에 낸 다음 저장 영수증을 받아 창에 알린다. 주인 없는 실패는 창 오류만 낸다.
// - 철회: 아직 열린 도구만 받은 갱신에 정착을 실어 한 번 낸다. 결과가 있거나 모르는 도구의 철회는 아무것도 내지 않는다.
// - 하네스가 넣은 입력: 사용자 메시지로 저장하고 창에 확정을 알린 뒤 그 갱신을 낸다.
// - 끼어든 입력: 이어지는 응답의 첫 내용 앞에서 저장한다. 바로 끝나면 정착 · 사용량 · 끝이 먼저 앞 응답을 마감한다. 멈춘
//   턴에서는 취소로 끝나는 그 끝 앞에서 저장한다.
// - 세션 확정: 패치에 에이전트 종류를 더해 그대로 낸다. 확정 전에 끝난 턴의 오류 · 재시도 알림은 세션 없이 창에 간다.
// - 재시도: 상태 · 설정 갱신만 받고 끊긴 스트림은 다시 보낸다.
// - 질문 도구와 하위 작업의 시작은 답 짝짓기 · 작업 번호 · 하위 에이전트 종류로 턴에 적는다.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { ClassifiedError } from '../../../shared/ipc'
import type { SessionPublisher } from '../../contracts/session-publisher'
import { PendingMessageQueue } from './pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from './turn-coordinator'
import type { TurnPersistSink } from './turn-sinks'

const failure = (message: string): ClassifiedError =>
  ({ category: 'stream_error', message, retryable: true }) as ClassifiedError

interface Seen {
  type: string
  sessionId: string
  acp?: Record<string, unknown>
  oo?: Record<string, unknown>
}

const META = 'com.orcinus-orca/'
const event = (type: string, acp: object, sessionId = 's1'): object => ({ type, sessionId, acp })
const state = (update: object, meta: object = {}, sessionId = 's1'): object =>
  event(
    'session.state',
    { sessionUpdate: 'state_update', ...update, _meta: { [`${META}segment`]: 'seg-1', ...meta } },
    sessionId
  )
const running = state({ state: 'running' })
const idle = (stopReason = 'end_turn', meta: object = {}): object =>
  state({ state: 'idle', stopReason }, meta)
const failedIdle = (message: string, ids?: object): object =>
  idle('error', { [`${META}error`]: failure(message), ...(ids ? { [`${META}failure`]: ids } : {}) })
const usage = event('session.state', {
  sessionUpdate: 'usage_update',
  used: 3,
  size: 9,
  _meta: { [`${META}usage`]: { inputTokens: 1, outputTokens: 2 } }
})
const text = (value: string): object =>
  event('session.message', {
    sessionUpdate: 'agent_message',
    messageId: 'a1',
    content: [{ type: 'text', text: value }]
  })
const tool = (
  toolCallId: string,
  status = 'in_progress',
  extra: object = {},
  sessionId?: string
): object =>
  event(
    'session.tool',
    {
      sessionUpdate: 'tool_call_update',
      toolCallId,
      status,
      ...(status === 'in_progress' ? { name: 'Bash', rawInput: {} } : {}),
      ...extra
    },
    sessionId
  )
const retract = (toolCallId: string): object =>
  tool(toolCallId, 'cancelled', { _meta: { [`${META}retracted`]: true } })
const task = (facts: object): object =>
  event('session.task', {
    sessionUpdate: 'subagent_update',
    sessionId: 'subagent:agent-1',
    _meta: { [`${META}task`]: facts }
  })
const settledTask = task({ phase: 'settled', status: 'completed', summary: '찾았다' })
const captured = {
  type: 'artifact.published',
  sessionId: 's1',
  oo: { toolCallId: 't1', publicationId: 'pub-1' }
}
/** 세션 확정 — 하네스가 아는 것만 싣는다. */
const confirmed = {
  type: 'session.info',
  sessionId: 's1',
  acp: { sessionUpdate: 'session_info_update' },
  oo: { patch: { cwd: '/w', model: 'opus' } }
}
const config = event('session.info', { sessionUpdate: 'config_option_update', configOptions: [] })
/** 넘긴 입력의 삽입 — 처리기는 확정 표지 다음에 그 갱신을 낸다. */
const inserted = (uuid: string): object[] => [
  {
    type: 'processor.inserted',
    sessionId: 's1',
    text: '끼어든 말',
    uuid,
    nativeMessageId: 'native-steer'
  },
  event('session.message', {
    sessionUpdate: 'user_message',
    messageId: 'native-steer',
    content: [{ type: 'text', text: '끼어든 말' }]
  })
]

function describeTurnEvent({ type, sessionId, acp, oo }: Seen, detail = false): string {
  const parts: string[] = []
  if (acp) {
    const { sessionUpdate, state: phase, stopReason, toolCallId, status } = acp
    parts.push(
      sessionUpdate === 'state_update'
        ? phase === 'idle'
          ? `idle(${String(stopReason ?? '-')})`
          : String(phase)
        : sessionUpdate === 'tool_call_update'
          ? `${String(toolCallId)} ${String(status)}`
          : String(sessionUpdate)
    )
  }
  const settled = oo?.settled as
    | {
        toolCallId: string
        isError?: boolean
        result?: { reason?: string }
        parentToolRunId?: string
        subagentMeta?: object
        nonExecution?: unknown
      }
    | undefined
  if (settled)
    parts.push(
      `정착 ${settled.toolCallId}${settled.parentToolRunId ? `<${settled.parentToolRunId}` : ''} ${
        settled.result?.reason ?? (settled.isError ? '오류' : '완료')
      }${
        settled.nonExecution ? `(${String((settled.nonExecution as { kind?: string }).kind)})` : ''
      }${detail ? ` ${JSON.stringify([settled.result, settled.isError, settled.subagentMeta])}` : ''}`
    )
  const patch = oo?.patch as Record<string, unknown> | undefined
  if (patch) parts.push(`확정 ${JSON.stringify(patch)}`)
  const notice = oo?.notice as { toolCallId: string; status?: string; summary?: string } | undefined
  if (notice) parts.push(`알림 ${notice.toolCallId} ${notice.status} ${notice.summary}`)
  const line = parts.length > 0 ? parts.join(' + ') : type
  return sessionId === 's1' || sessionId === 'subagent:agent-1'
    ? line
    : `${line} [${String(sessionId)}]`
}

interface Options {
  attempts?: ((uuids: { prompt: string; steer?: string }) => Iterable<object | 'abort' | Error>)[]
  /** 이 턴의 입력 뒤에 끼어들 입력을 대기열에 둔다. */
  steer?: boolean
  work?: boolean
  asyncLaunched?: boolean
  stopped?: string[]
  /** 새 세션의 턴 — 확정 갱신이 올 때까지 세션 id 를 모른다. */
  fresh?: boolean
  /** 첨부와 요구를 실은 입력. */
  attached?: boolean
  /** 하네스의 삽입 응답으로만 입력을 확정하는 채널(0354). */
  byInsertion?: boolean
  /** 정착의 본문까지 적는다. */
  detail?: boolean
}

async function run(options: Options): Promise<string[]> {
  const queue = new PendingMessageQueue()
  const extra = options.attached
    ? { attachmentViews: [{ name: 'a.png' }], requirements: { references: [] } }
    : {}
  queue.enqueue('s1', { text: '질문', ...extra } as never, 100, 'item-1')
  const prompt = queue.reserveItem('s1', 'item-1', 'chain')!
  queue.commitMany('s1', [prompt])
  let steer: { uuid: string } | undefined
  if (options.steer) {
    queue.enqueue('s1', { text: '끼어든 말' }, 101, 'item-2')
    const batch = queue.reserveItem('s1', 'item-2', 'chain')!
    queue.commitMany('s1', [batch])
    steer = batch
  }
  const timeline: string[] = []
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      const seen = (input as { event: Seen }).event
      if (input.route === 'turn') timeline.push(describeTurnEvent(seen, options.detail))
      else {
        const { type, sessionId, oo = {} } = seen
        const detail = oo.retry
          ? `재시도 ${(oo.retry as { attempt: number }).attempt}`
          : Object.keys(oo).sort().join(' ')
        const scope = sessionId === 's1' ? '' : `(${sessionId === '' ? '세션 없음' : sessionId})`
        timeline.push(`창 ${type}${scope} {${detail}}`)
      }
    }
  }
  const persist: TurnPersistSink<ClientRef> = {
    commitUserMessage: (_turn, commit) => {
      const carried = [
        commit.origin?.kind,
        commit.nativeMessageId,
        ...(['attachmentViews', 'requirements'] as const).filter((key) => commit[key])
      ].filter(Boolean)
      timeline.push([`저장 사용자 ${commit.text}`, ...carried].join(' '))
      return 1
    },
    commitFailure: async (_turn, seen, context) => {
      const { oo } = seen as Seen
      timeline.push(
        `저장 실패 ${(oo?.error as ClassifiedError).message} ${context.ownerUserMessageKey} ${String(
          context.responseBoundaryId
        )} ${String(oo?.nativeMessageId)} @${context.occurredAt}`
      )
      return {
        failureId: 'f1',
        ownerUserMessageKey: context.ownerUserMessageKey,
        assistantMessageKey: 'a:1',
        occurredAt: 1
      }
    },
    finalizeTurn: () => void timeline.push('저장 마감'),
    flushAskAnswers: (seen: TurnContext<ClientRef>) =>
      void timeline.push(`답 짝짓기 ${seen.askPendingIds.join()}`)
  } as unknown as TurnPersistSink<ClientRef>
  const turn = {
    owner: { id: 1 },
    controller: new AbortController(),
    dbSessionId: options.fresh ? null : 's1',
    titleAdapter: { id: 'claude' },
    agentKind: options.work ? 'work' : 'code',
    openToolRuns: new Map(),
    askPendingIds: [],
    askResolved: new Map(),
    stoppedSubagents: new Set(options.stopped ?? []),
    subagentTaskIds: new Map(),
    subagentTypes: new Map()
  } as unknown as TurnContext<ClientRef>
  let attempt = 0
  async function* stream(): AsyncIterable<object> {
    const source = options.attempts![attempt++]!
    for (const item of source({ prompt: prompt.uuid, steer: steer?.uuid })) {
      if (item instanceof Error) throw item
      if (item === 'abort') turn.controller.abort()
      else yield item
    }
  }
  const coordinator = new TurnCoordinator({
    runtime: {
      ...(options.byInsertion ? { confirmsByInsertion: true } : {}),
      send: stream,
      listen: stream,
      markAborted: vi.fn(),
      backgroundTask: async (toolUseId: string) => {
        timeline.push(`뒤로 보내기 ${toolUseId}`)
        return true
      },
      stopTask: async (taskId: string) => void timeline.push(`작업 정지 ${taskId}`)
    } as unknown as CoordinatorRuntime,
    publisher,
    persist,
    activeTurns: { begin: vi.fn(), end: vi.fn(), confirm: vi.fn() },
    registry: {
      promote: (promoted, sessionId) => {
        promoted.dbSessionId = sessionId
        timeline.push(`세션 확정 ${sessionId}`)
      }
    },
    classifyError: (reason) => failure((reason as Error).message),
    backgroundTasks: {
      getState: () => undefined,
      isAsyncLaunched: () => options.asyncLaunched === true
    } as never,
    pendingMessages: queue,
    persistResponseBoundaries: (kind) => kind === 'work',
    clock: () => 1,
    newId: () => 'id'
  })
  await coordinator.run(
    turn,
    { sessionId: 's1', text: prompt.text, promptUuid: prompt.uuid } as TurnRequest,
    { sharedPathProjectId: null }
  )
  if (turn.subagentTypes.size > 0 || turn.subagentTaskIds.size > 0)
    timeline.push(
      `작업 ${JSON.stringify([...turn.subagentTaskIds])} 종류 ${JSON.stringify([...turn.subagentTypes])}`
    )
  return timeline
}

const COMMIT = ['저장 사용자 질문', '창 prompt.accepted {createdAt ids messageKey rowId text}']

afterEach(() => vi.useRealTimers())

describe('0364 ST-02 구간과 정착', () => {
  it('앞 응답의 끝과 거기 실린 실패는 지나가고, 이 턴의 끝 앞에서 결과 없는 도구를 정착한다', async () => {
    const old = state(
      { state: 'idle', stopReason: 'cancelled' },
      { [`${META}segment`]: 'seg-0', [`${META}error`]: failure('앞 턴의 실패') }
    )
    expect(
      await run({
        attempts: [
          () => [old, running, tool('t1'), tool('t2'), tool('t2', 'completed'), usage, idle()]
        ]
      })
    ).toEqual([
      'idle(cancelled)',
      'running',
      ...COMMIT,
      't1 in_progress',
      't2 in_progress',
      't2 completed',
      'usage_update',
      '정착 t1 not_executed(no_result)',
      'idle(end_turn)'
    ])
  })

  it('하네스가 취소로 끝냈거나 끝 없이 끊긴 스트림은 그 뒤에 정착한다', async () => {
    expect(await run({ attempts: [() => [running, tool('t1'), idle('cancelled')]] })).toEqual([
      'running',
      ...COMMIT,
      't1 in_progress',
      'idle(cancelled)',
      '정착 t1 not_executed(no_result)'
    ])
    expect(await run({ attempts: [() => [running, tool('t1')]] })).toEqual([
      'running',
      ...COMMIT,
      't1 in_progress',
      '정착 t1 not_executed(no_result)'
    ])
  })

  it('사용자가 멈춘 턴은 중단으로 정착하고, 그 응답의 끝에 실린 실패는 이 턴의 실패가 아니다', async () => {
    const stoppedIdle = idle('cancelled', { [`${META}error`]: failure('중단 오류') })
    expect(await run({ attempts: [() => [running, tool('t1'), 'abort', stoppedIdle]] })).toEqual([
      'running',
      ...COMMIT,
      't1 in_progress',
      'idle(cancelled)',
      '정착 t1 aborted',
      '저장 마감'
    ])
  })

  it('철회는 아직 열린 도구만 받은 갱신에 정착을 실어 한 번 낸다', async () => {
    expect(
      await run({
        attempts: [
          () => [
            running,
            tool('t1'),
            tool('t2'),
            tool('t2', 'completed'),
            retract('t1'),
            retract('t2'),
            retract('t3'),
            idle()
          ]
        ]
      })
    ).toEqual([
      'running',
      ...COMMIT,
      't1 in_progress',
      't2 in_progress',
      't2 completed',
      't1 cancelled + 정착 t1 not_executed(retracted)',
      'idle(end_turn)'
    ])
  })

  it('작업의 정착은 띄운 도구를 정착하고, 백그라운드 작업이면 알림이 앞선다 — 사용자가 멈춘 작업은 알리지 않는다', async () => {
    const events = (): object[] => [
      running,
      tool('agent-1', 'in_progress', { name: 'Agent' }),
      settledTask,
      idle()
    ]
    const settled = ['subagent_update', '정착 agent-1 완료', 'idle(end_turn)']
    const start = ['running', ...COMMIT, 'agent-1 in_progress']
    expect(await run({ attempts: [events] })).toEqual([...start, ...settled])
    expect(await run({ attempts: [events], asyncLaunched: true })).toEqual([
      ...start,
      '알림 agent-1 completed 찾았다',
      ...settled
    ])
    expect(await run({ attempts: [events], asyncLaunched: true, stopped: ['agent-1'] })).toEqual([
      ...start,
      ...settled
    ])
  })
})

describe('0364 ST-02 작업과 부모', () => {
  const child = 'subagent:agent-1'
  const opened = [
    running,
    tool('agent-1', 'in_progress', { name: 'Agent' }),
    tool('c1', 'in_progress', {}, child)
  ]
  const start = ['running', ...COMMIT, 'agent-1 in_progress', 'c1 in_progress']

  it.each([
    [{ status: 'failed', summary: '못 찾음' }, ['정착 agent-1 failed', '정착 c1<agent-1 aborted']],
    [{ status: 'stopped' }, ['정착 agent-1 aborted', '정착 c1<agent-1 aborted']],
    // 끝난 작업의 하위 도구는 건드리지 않는다 — 응답이 끝날 때까지 결과가 없으면 그때 정착한다.
    [{ status: 'completed' }, ['정착 agent-1 완료']]
  ])('정착한 작업 %j', async (facts, settled) => {
    const timeline = await run({
      attempts: [() => [...opened, task({ phase: 'settled', ...facts }), new Error('끊김')]]
    })
    expect(timeline.slice(0, start.length + 1 + settled.length)).toEqual([
      ...start,
      'subagent_update',
      ...settled
    ])
    expect(timeline.includes('정착 c1<agent-1 failed')).toBe(facts.status === 'completed')
  })

  it.each([
    [
      { status: 'completed', summary: '찾았다', durationMs: 5, toolUses: 2 },
      [{ summary: '찾았다' }, false, { durationMs: 5, toolUses: 2 }]
    ],
    [{ status: 'completed', toolUses: 2 }, [{ summary: '' }, false, { toolUses: 2 }]],
    [{ status: 'completed', durationMs: 5 }, [{ summary: '' }, false, { durationMs: 5 }]],
    [
      { status: 'failed', summary: '못 찾음' },
      [{ reason: 'failed', message: '못 찾음' }, true, null]
    ],
    [
      { status: 'failed' },
      [{ reason: 'failed', message: '서브에이전트가 실패했습니다.' }, true, null]
    ],
    [
      { status: 'stopped', summary: '메모리 부족' },
      [
        { reason: 'aborted', message: '서브에이전트가 중단되었습니다.', cause: '메모리 부족' },
        true,
        null
      ]
    ]
  ])('작업 정착의 본문 %j', async (facts, body) => {
    const timeline = await run({
      detail: true,
      attempts: [
        () => [
          running,
          tool('agent-1', 'in_progress', { name: 'Agent' }),
          task({ phase: 'settled', ...facts }),
          idle()
        ]
      ]
    })
    const settled = timeline.find((line) => line.startsWith('정착 agent-1'))!
    expect(JSON.parse(settled.slice(settled.indexOf('[')))).toEqual(body)
  })

  it('하위 도구의 정착은 부모를 싣는다 — 중단 · 실패', async () => {
    const stopped = await run({ attempts: [() => [...opened, 'abort', idle('cancelled')]] })
    expect(stopped.slice(start.length)).toEqual([
      'idle(cancelled)',
      '정착 agent-1 aborted',
      '정착 c1<agent-1 aborted',
      '저장 마감'
    ])
    const thrown = await run({ attempts: [() => [...opened, new Error('끊김')]] })
    expect(thrown.slice(start.length, start.length + 2)).toEqual([
      '정착 agent-1 failed',
      '정착 c1<agent-1 failed'
    ])
  })

  it('작업의 시작은 작업 번호와 종류를 턴에 적고, 이미 멈춘 작업이면 바로 멈춘다', async () => {
    const started = task({ phase: 'started', taskId: 'job-1', subagentType: 'Explore' })
    const noted = '작업 [["agent-1","job-1"]] 종류 [["agent-1","Explore"]]'
    const events = (): object[] => [
      running,
      tool('agent-1', 'in_progress', { name: 'Agent' }),
      started,
      tool('agent-1', 'completed'),
      idle()
    ]
    const plain = await run({ attempts: [events] })
    expect(plain.at(-1)).toBe(noted)
    expect(plain.filter((line) => line.startsWith('작업 정지'))).toEqual([])
    const stopped = await run({ attempts: [events], stopped: ['agent-1'] })
    expect(stopped.at(-1)).toBe(noted)
    expect(stopped.filter((line) => /작업 정지|뒤로/.test(line))).toEqual([
      '뒤로 보내기 agent-1',
      '작업 정지 job-1'
    ])
    const background = await run({
      attempts: [events],
      stopped: ['agent-1'],
      asyncLaunched: true
    })
    expect(background.filter((line) => /작업 정지|뒤로/.test(line))).toEqual(['작업 정지 job-1'])
  })

  it('질문 도구의 시작은 답과 짝지을 자리로 적는다 — 다른 도구는 적지 않는다', async () => {
    const ask = tool('ask-1', 'in_progress', { name: 'AskUserQuestion' })
    const timeline = await run({
      attempts: [() => [running, tool('t1'), tool('t1', 'completed'), ask, idle()]]
    })
    expect(timeline).toEqual([
      'running',
      ...COMMIT,
      't1 in_progress',
      't1 completed',
      'ask-1 in_progress',
      '답 짝짓기 ask-1',
      '정착 ask-1 not_executed(no_result)',
      'idle(end_turn)'
    ])
  })
})

describe('0364 ST-02 세션 확정과 그 밖의 이벤트', () => {
  it.each([
    [false, 'code'],
    [true, 'work']
  ])(
    '확정 패치에 에이전트 종류를 더해 내고 세션을 한 번 정한다 (Work %s)',
    async (work, agentKind) => {
      expect(
        await run({ fresh: true, work, attempts: [() => [confirmed, config, running, idle()]] })
      ).toEqual([
        `session_info_update + 확정 {"cwd":"/w","model":"opus","agentKind":"${agentKind}"}`,
        '세션 확정 s1',
        'config_option_update',
        'running',
        'idle(end_turn)'
      ])
    }
  )

  it('확정 전에 끝난 새 세션의 턴 — 실패는 창 오류로, 재시도 알림과 던진 오류는 세션 없이 간다', async () => {
    expect(await run({ fresh: true, attempts: [() => [running, failedIdle('끊김')]] })).toEqual([
      'running',
      'idle(error)',
      '창 session.state {error}'
    ])
    vi.useFakeTimers()
    const thrown = run({
      fresh: true,
      attempts: [() => [new Error('못 띄움')], () => [text('답'), new Error('끊김')]]
    })
    await vi.runAllTimersAsync()
    expect(await thrown).toEqual([
      '창 session.notice(세션 없음) {재시도 1}',
      'agent_message',
      '창 session.state(세션 없음) {error}'
    ])
  })

  it('갱신이 없는 이벤트도 받은 자리에서 낸다 — 담은 출력', async () => {
    expect(await run({ attempts: [() => [running, text('답'), captured, idle()]] })).toEqual([
      'running',
      ...COMMIT,
      'agent_message',
      'artifact.published',
      'idle(end_turn)'
    ])
  })
})

describe('0364 ST-02 실패', () => {
  it('응답의 끝을 낸 다음 저장 영수증을 받아 창에 알린다 — Work 는 그 구간 id 를 싣는다', async () => {
    const events = ({ prompt }: { prompt: string }): object[] => [
      running,
      tool('t1'),
      failedIdle('끊김', { responseInputIds: [prompt], nativeMessageId: 'native-1' })
    ]
    const until = ['running', ...COMMIT, 't1 in_progress', '정착 t1 not_executed(no_result)']
    const receipt = '창 session.state {error failure messageKey}'
    expect(await run({ attempts: [events] })).toEqual([
      ...until,
      'idle(error)',
      '저장 실패 끊김 u:item-1 undefined native-1 @1',
      receipt
    ])
    expect(await run({ attempts: [events], work: true })).toEqual([
      ...until,
      'idle(error)',
      '저장 실패 끊김 u:item-1 seg-1 native-1 @1',
      receipt
    ])
  })

  it('주인을 모르는 실패와 끝 사유 없는 실패는 창 오류만 내고, 다른 세션의 실패는 갱신만 낸다', async () => {
    expect(await run({ attempts: [() => [running, failedIdle('끊김')]] })).toEqual([
      'running',
      'idle(error)',
      '창 session.state {error}'
    ])
    const left = state({ state: 'idle' }, { [`${META}error`]: failure('남은 실패') })
    expect(await run({ attempts: [() => [left]] })).toEqual(['idle(-)', '창 session.state {error}'])
    const foreign = state({ state: 'idle' }, { [`${META}error`]: failure('남의 실패') }, 's2')
    expect(await run({ attempts: [() => [foreign, running, idle()]] })).toEqual([
      'idle(-) [s2]',
      'running',
      'idle(end_turn)'
    ])
  })

  it('넣은 입력이 답을 시작하기 전에 끊기면, 입력을 저장한 다음 그 입력에 실패를 저장한다', async () => {
    const lost = (prompt: string): object =>
      state(
        { state: 'idle' },
        {
          [`${META}error`]: failure('끊김'),
          [`${META}failure`]: { responseInputIds: [prompt] }
        }
      )
    expect(
      await run({
        byInsertion: true,
        attempts: [
          ({ prompt }) => [
            { type: 'processor.inserted', sessionId: 's1', text: '질문', uuid: prompt },
            lost(prompt)
          ]
        ]
      })
    ).toEqual([
      'idle(-)',
      ...COMMIT,
      '저장 실패 끊김 u:item-1 undefined undefined @1',
      '창 session.state {error failure messageKey}'
    ])
  })

  it('세션에 묶이지 못한 실패는 저장 · 창 갱신 없이 창 오류만 낸다', async () => {
    const unbound = { type: 'session.state', sessionId: '', oo: { error: failure('못 띄움') } }
    expect(await run({ attempts: [() => [unbound]] })).toEqual([
      '창 session.state(세션 없음) {error}'
    ])
  })

  it('던진 스트림은 열린 도구를 실패로 정착하고 이 턴의 입력에 실패를 저장한다', async () => {
    expect(
      await run({
        attempts: [() => [running, text('쓰다가'), tool('t1'), new Error('파이프 끊김')]]
      })
    ).toEqual([
      'running',
      ...COMMIT,
      'agent_message',
      't1 in_progress',
      '정착 t1 failed',
      '저장 실패 파이프 끊김 u:item-1 undefined undefined @1',
      '창 session.state {error failure messageKey}'
    ])
  })

  it('상태 · 설정 갱신만 받고 끊기면 다시 보내고, 답이 오기 시작했으면 보내지 않는다', async () => {
    vi.useFakeTimers()
    const again = run({
      attempts: [() => [config, running, new Error('끊김')], () => [running, text('답'), idle()]]
    })
    await vi.runAllTimersAsync()
    expect(await again).toEqual([
      'config_option_update',
      'running',
      '창 session.notice {재시도 1}',
      'running',
      ...COMMIT,
      'agent_message',
      'idle(end_turn)'
    ])
    const once = run({ attempts: [() => [running, text('답'), new Error('끊김')]] })
    await vi.runAllTimersAsync()
    expect((await once).filter((line) => line.includes('재시도'))).toEqual([])
  })
})

describe('0364 ST-02 입력', () => {
  it('첨부와 요구를 실은 입력은 저장과 확정에 함께 싣는다', async () => {
    expect(await run({ attached: true, attempts: [() => [running, text('답'), idle()]] })).toEqual([
      'running',
      '저장 사용자 질문 attachmentViews requirements',
      '창 prompt.accepted {attachmentViews createdAt ids messageKey requirements rowId text}',
      'agent_message',
      'idle(end_turn)'
    ])
  })

  it('하네스가 넣은 입력은 저장하고 창에 확정을 알린 뒤 그 갱신을 낸다 — 다른 세션의 것은 저장하지 않는다', async () => {
    const own = (sessionId?: string): object =>
      event(
        'session.message',
        {
          sessionUpdate: 'user_message',
          messageId: 'm-own',
          content: [{ type: 'text', text: '예약 입력' }],
          _meta: {
            [`${META}origin`]: { kind: 'task-notification' },
            [`${META}nativeMessageId`]: 'n-own'
          }
        },
        sessionId
      )
    expect(await run({ attempts: [() => [running, own('s2'), idle()]] })).toEqual([
      'running',
      'user_message [s2]',
      'idle(end_turn)'
    ])
    expect(
      await run({ attempts: [() => [running, text('답'), own(), text('자동 답'), idle()]] })
    ).toEqual([
      'running',
      ...COMMIT,
      'agent_message',
      '저장 사용자 예약 입력 task-notification n-own',
      '창 prompt.accepted {createdAt ids messageKey origin rowId text}',
      'user_message',
      'agent_message',
      'idle(end_turn)'
    ])
  })

  it('끼어든 입력은 이어지는 내용 앞에서 저장하고, 바로 끝나면 앞 응답을 마감한 다음 저장한다', async () => {
    const steerCommit = [
      '저장 사용자 끼어든 말 native-steer',
      '창 prompt.accepted {createdAt ids messageKey rowId text}'
    ]
    expect(
      await run({
        steer: true,
        attempts: [
          ({ steer }) => [running, text('답'), ...inserted(steer!), text('이어서'), idle()]
        ]
      })
    ).toEqual([
      'running',
      ...COMMIT,
      'agent_message',
      'user_message',
      ...steerCommit,
      'agent_message',
      'idle(end_turn)'
    ])
    expect(
      await run({
        steer: true,
        attempts: [({ steer }) => [running, tool('t1'), ...inserted(steer!), usage, idle()]]
      })
    ).toEqual([
      'running',
      ...COMMIT,
      't1 in_progress',
      'user_message',
      'usage_update',
      '정착 t1 not_executed(no_result)',
      'idle(end_turn)',
      ...steerCommit
    ])
    expect(
      await run({
        steer: true,
        attempts: [
          ({ steer }) => [running, text('답'), ...inserted(steer!), 'abort', idle('cancelled')]
        ]
      })
    ).toEqual([
      'running',
      ...COMMIT,
      'agent_message',
      'user_message',
      ...steerCommit,
      'idle(cancelled)',
      '저장 마감'
    ])
  })
})

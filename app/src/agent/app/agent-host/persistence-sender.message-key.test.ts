// 0364 IT-01 · AR-02 — 저장 송신기는 받은 세션 이벤트를 저장과 창에 그대로 싣고 메시지 묶음 키만 매긴다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// plan §3-4 의 K1–K6 을 칸마다 한 줄로 잰다. 저장(`turn.event`)과 창은 같은 키를 싣고, 처음 본 묶음으로 간 도구 결과의 출처
// 표시(`messageKeySource: 'owner'`)와 백그라운드 알림 표시(`background`)는 창에만 싣는다. 송신기가 옛 이벤트로 판단하던 것 —
// 저장이 확인할 산출물 · 질문 답 · 계획 검토 입력 · 실패한 턴 — 도 세션 이벤트만 읽고 같은 결과를 낸다.

import { describe, expect, it, vi } from 'vitest'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionEvent } from '../../../shared/session-events'
import { createPersistenceSender } from './persistence-sender'

const META = 'com.orcinus-orca/'
const CHILD = 'subagent:agent-1'
const error = { category: 'stream_error', message: '끊김', retryable: false } as const

const acp = (type: string, update: object, sessionId = 's1'): SessionEvent =>
  ({ type, sessionId, acp: update }) as unknown as SessionEvent
const text = (sessionId?: string): SessionEvent =>
  acp(
    'session.message',
    { sessionUpdate: 'agent_message', messageId: 'm', content: [{ type: 'text', text: '글' }] },
    sessionId
  )
const thought = acp('session.message', {
  sessionUpdate: 'agent_thought',
  messageId: 'm',
  content: []
})
const chunk = acp('session.message', {
  sessionUpdate: 'agent_message_chunk',
  messageId: 'm',
  content: { type: 'text', text: '글' }
})
const compaction = acp('session.compaction', {
  sessionUpdate: 'compaction_update',
  compactionId: 'c'
})
const tool = (
  toolCallId: string,
  status: string,
  sessionId?: string,
  rawOutput?: unknown
): SessionEvent =>
  acp(
    'session.tool',
    { sessionUpdate: 'tool_call_update', toolCallId, status, ...(rawOutput ? { rawOutput } : {}) },
    sessionId
  )
const settled = (toolCallId: string): SessionEvent => ({
  type: 'session.tool',
  sessionId: 's1',
  oo: { settled: { toolCallId, result: { reason: 'not_executed' }, isError: true } }
})
const notice: SessionEvent = {
  type: 'session.task',
  sessionId: 's1',
  oo: { notice: { toolCallId: 'agent-1', status: 'completed' } }
}
const subagent = acp('session.task', { sessionUpdate: 'subagent_update', sessionId: CHILD })
const terminalChunk = acp('session.tool', {
  sessionUpdate: 'tool_call_content_chunk',
  toolCallId: 'shell-1',
  content: { type: 'terminal', terminalId: 'bg-1' }
})
const usage = acp('session.state', {
  sessionUpdate: 'usage_update',
  used: 1,
  size: 2,
  _meta: { [`${META}usage`]: { inputTokens: 1, outputTokens: 1 } }
})
const state = (update: object, meta?: object): SessionEvent =>
  acp('session.state', {
    sessionUpdate: 'state_update',
    ...update,
    ...(meta ? { _meta: meta } : {})
  })
const running = (segment: string): SessionEvent =>
  state({ state: 'running' }, { [`${META}segment`]: segment })
const idle = state({ state: 'idle', stopReason: 'end_turn' })
// 백그라운드 목록만 바뀐 갱신 — 지금 상태를 다시 알릴 뿐이라 끝 사유도 구간 id 도 없다.
const relisted = state({ state: 'idle', background: [] })
const relistedRunning = state({ state: 'running', background: [] })
const failed = (segment: string): SessionEvent =>
  state(
    { state: 'idle', stopReason: 'error' },
    { [`${META}segment`]: segment, [`${META}error`]: error }
  )
const config = acp('session.info', { sessionUpdate: 'config_option_update', configOptions: [] })
const confirmed = {
  type: 'session.info',
  sessionId: 's1',
  acp: { sessionUpdate: 'session_info_update' },
  oo: { patch: { model: 'opus' } }
} as unknown as SessionEvent
const captured: SessionEvent = {
  type: 'artifact.published',
  sessionId: 's1',
  oo: { toolCallId: 't1', publicationId: 'pub-1' }
}
const userMessage = acp('session.message', { sessionUpdate: 'user_message', messageId: 'u1' })
const terminal = acp('session.task', { sessionUpdate: 'terminal_update', terminalId: 'bg-1' })
const syntheticTask = acp('session.task', {
  sessionUpdate: 'tool_call_update',
  toolCallId: 'task:bg-1',
  status: 'completed'
})

interface Fields {
  messageKey?: string
  messageKeySource?: string
  background?: boolean
}
const fieldsOf = (event: unknown): Fields => (event as { oo?: Fields }).oo ?? {}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup(created = true) {
  const stored: SessionEvent[] = []
  const screen: SessionEvent[] = []
  const calls: [string, Record<string, unknown>][] = []
  /** 산출물 확인을 기다리는 요청 — 시험이 답한다. */
  const confirming: ((artifact: unknown) => void)[] = []
  const failTurn = vi.fn()
  let ids = 0
  const sender = createPersistenceSender({
    newId: () => String(++ids),
    link: {
      notify(method, payload) {
        calls.push([method, payload as Record<string, unknown>])
        if (method === 'turn.event') stored.push((payload as { event: SessionEvent }).event)
        return true
      },
      request: async (method, payload) => {
        calls.push([method, payload as Record<string, unknown>])
        if (method === 'turn.commitUser') return { id: 1, created }
        if (method === 'turn.failureEvent')
          return (payload as { event: { oo: { failure: unknown } } }).event.oo.failure
        if (method === 'turn.artifactEvent')
          return new Promise((resolve) => void confirming.push(resolve))
        return undefined
      },
      onClosed: () => () => undefined
    },
    sendEvent: (_owner, event) => void screen.push(event),
    failTurn
  } as Parameters<typeof createPersistenceSender>[0])
  const turn = {
    owner: { id: 7 },
    controller: new AbortController(),
    titleAdapter: { id: 'claude' },
    agentKind: 'work',
    dbSessionId: 's1',
    openToolRuns: new Map(),
    askPendingIds: [],
    pendingAskAnswers: [],
    askResolved: new Map()
  } as unknown as TurnContext<ClientRef>
  /** 이벤트 하나를 저장 · 창 순서로 보내고 그 키를 돌려준다. 묶음 키를 못 받으면 '-'. */
  const send = (event: SessionEvent): string => {
    sender.onTurnEvent(turn, event)
    sender.relay(turn, event)
    expect(calls.at(-1)![1].turnKey).toBe(calls[0]![1].turnKey)
    const [kept, shown] = [fieldsOf(stored.at(-1)), fieldsOf(screen.at(-1))]
    expect(kept.messageKeySource).toBeUndefined()
    expect(kept.background).toBeUndefined()
    expect(shown.messageKey).toBe(kept.messageKey)
    if (!kept.messageKey) return '-'
    return `${kept.messageKey}${shown.messageKeySource ? ` ${shown.messageKeySource}` : ''}${
      shown.background ? ' background' : ''
    }`
  }
  /** 이벤트 하나를 저장 · 창 순서로 보내기만 한다. */
  const pass = (event: SessionEvent): void => {
    sender.onTurnEvent(turn, event)
    sender.relay(turn, event)
  }
  const user = async (messageKey: string): Promise<unknown> =>
    sender.commitUserMessage!(turn, { messageKey, text: '질문', createdAt: 1 } as never)
  /** 데이터 호스트가 이 턴의 저장 실패를 알린다. */
  const failStorage = (): void =>
    sender.onNotify('turn.persistFailed', { turnKey: calls[0]![1].turnKey, message: '저장 실패' })
  return {
    sender,
    turn,
    stored,
    screen,
    calls,
    confirming,
    failTurn,
    send,
    pass,
    user,
    failStorage
  }
}

/** 이벤트를 차례로 보낸 키 — `user` 는 그 사이에 저장된 사용자 메시지다. */
async function keys(...steps: (SessionEvent | 'user')[]): Promise<string[]> {
  const h = setup()
  const out: string[] = []
  for (const step of steps) {
    if (step === 'user') await h.user('u:2')
    else out.push(h.send(step))
  }
  return out
}

describe('0364 IT-01 메시지 묶음 키', () => {
  it('K1 — 글 · 생각 · 조각 · 압축 표시는 지금 묶음의 키를 받고, 없으면 새 키를 만든다', async () => {
    expect(await keys(thought, chunk, text(), compaction, tool('t1', 'in_progress'))).toEqual(
      Array(5).fill('a:1')
    )
  })

  it('K2 · K3 — 도구 결과와 합성 정착은 그 호출을 처음 본 묶음으로 가고, 처음 보는 호출이면 지금 묶음이다', async () => {
    expect(
      await keys(
        tool('t1', 'in_progress'),
        tool('t2', 'in_progress'),
        usage,
        text(),
        tool('t1', 'in_progress'),
        tool('t1', 'completed'),
        settled('t2'),
        tool('unknown', 'failed'),
        settled('nowhere')
      )
    ).toEqual(['a:1', 'a:1', '-', 'a:2', 'a:2', 'a:1 owner', 'a:1 owner', 'a:2', 'a:2'])
  })

  it.each([
    ['사용량', usage],
    ['응답의 끝', idle]
  ])('K4 — %s 뒤의 내용은 새 묶음이다', async (_name, close) => {
    expect(await keys(text(), close, text())).toEqual(['a:1', '-', 'a:2'])
  })

  it.each([
    ['백그라운드 목록만 알리는 idle', relisted],
    ['백그라운드 목록만 알리는 running', relistedRunning],
    ['설정 갱신', config],
    ['응답의 시작', running('seg-1')]
  ])('K4 — %s 는 묶음을 닫지 않는다', async (_name, between) => {
    expect(await keys(text(), between, text())).toEqual(['a:1', '-', 'a:1'])
  })

  it('K4 — 새 사용자 메시지 뒤의 내용은 새 묶음이고, 이미 저장된 사용자 메시지는 묶음을 닫지 않는다', async () => {
    expect(await keys(text(), 'user', text())).toEqual(['a:1', 'a:2'])
    const h = setup(false)
    expect(h.send(text())).toBe('a:1')
    await h.user('u:2')
    expect(h.send(text())).toBe('a:1')
  })

  it('K6 — 하위 세션의 내용 · 하위 작업 갱신 · 완료 알림은 지금 묶음의 키를 받고, 알림은 창에서 백그라운드로 표시한다', async () => {
    expect(
      await keys(
        text(),
        text(CHILD),
        tool('child-1', 'in_progress', CHILD),
        subagent,
        notice,
        usage,
        tool('child-1', 'completed', CHILD)
      )
    ).toEqual(['a:1', 'a:1', 'a:1', 'a:1', 'a:1 background', '-', 'a:1 owner'])
  })

  it('상태 · 사용량 · 설정 · 사용자 메시지 · 터미널 · 합성 작업 표시는 키를 받지 않는다', async () => {
    expect(
      await keys(
        running('seg-1'),
        usage,
        config,
        userMessage,
        terminal,
        terminalChunk,
        syntheticTask,
        idle
      )
    ).toEqual(Array(8).fill('-'))
  })
})

describe('0364 IT-01 실패의 메시지', () => {
  const occurrence = (segment?: string): object => ({
    ownerUserMessageKey: 'u:1',
    occurredAt: 1,
    failureId: 'f1',
    ...(segment ? { responseBoundaryId: segment } : {})
  })
  const event: SessionEvent<'session.state'> = {
    type: 'session.state',
    sessionId: 's1',
    oo: { error }
  }
  /** 이 이벤트들 뒤의 실패 영수증. */
  async function receipt(
    steps: SessionEvent[],
    segment?: string
  ): Promise<{ assistantMessageKey: string; responseBoundaryId?: string }> {
    const h = setup()
    await h.user('u:1')
    for (const step of steps) h.send(step)
    const got = (await h.sender.commitFailure!(
      h.turn,
      event,
      occurrence(segment) as never
    )) as never as { assistantMessageKey: string }
    // 저장에는 그 영수증과 키를 실은 실패 이벤트가 간다.
    expect(h.calls.at(-1)).toEqual([
      'turn.failureEvent',
      {
        turnKey: h.calls[0]![1].turnKey,
        event: { ...event, oo: { error, messageKey: got.assistantMessageKey, failure: got } }
      }
    ])
    return got
  }

  it('K4 — 사용량 없이 끊긴 실패는 쓰던 메시지에 붙는다', async () => {
    expect(await receipt([text(), failed('seg-1')])).toMatchObject({ assistantMessageKey: 'a:1' })
  })

  it('K5 — Work 실패는 그 구간의 첫 저장 내용이 쓰인 메시지에 붙고 구간 id 를 싣는다', async () => {
    expect(
      await receipt(
        [running('seg-1'), text(), usage, tool('t9', 'completed'), failed('seg-1')],
        'seg-1'
      )
    ).toEqual({
      assistantMessageKey: 'a:1',
      responseBoundaryId: 'seg-1',
      ownerUserMessageKey: 'u:1',
      occurredAt: 1,
      failureId: 'f1'
    })
  })

  it.each([
    ['그 구간', [running('seg-1'), relistedRunning, text(), usage], 'seg-1', 'a:1'],
    [
      '다음 구간',
      [
        running('seg-1'),
        relistedRunning,
        text(),
        usage,
        idle,
        running('seg-2'),
        relistedRunning,
        text(),
        usage
      ],
      'seg-2',
      'a:2'
    ]
  ])(
    'K5 — 첫 내용보다 먼저 온 백그라운드 목록은 열린 구간을 바꾸지 않는다 — 실패는 %s의 메시지에 붙는다',
    async (_name, steps, segment, key) => {
      expect(await receipt([...steps, failed(segment)], segment)).toMatchObject({
        assistantMessageKey: key,
        responseBoundaryId: segment
      })
    }
  )

  it('K5 — 처음 보는 도구의 결과도 그 구간의 저장 내용이다', async () => {
    expect(
      await receipt([running('seg-2'), tool('late', 'completed'), failed('seg-2')], 'seg-2')
    ).toMatchObject({ assistantMessageKey: 'a:1', responseBoundaryId: 'seg-2' })
  })

  it('K5 — 구간 id 없는 실패는 지금 묶음에 붙는다 — 응답의 시작 앞에 온 내용은 어느 구간의 메시지도 아니다', async () => {
    const got = await receipt([text(), usage, running('seg-1'), failed('seg-1')])
    expect(got.assistantMessageKey).toBe('a:2')
    expect(got).not.toHaveProperty('responseBoundaryId')
  })

  it.each([
    ['저장할 내용이 없으면', [running('seg-2'), failed('seg-2')], 'a:1'],
    ['조각뿐이면', [running('seg-2'), chunk, failed('seg-2')], 'a:1'],
    ['하위 세션의 내용뿐이면', [running('seg-2'), text(CHILD), failed('seg-2')], 'a:1'],
    [
      '앞 구간 도구의 늦은 결과뿐이면',
      [
        running('seg-1'),
        tool('t1', 'in_progress'),
        usage,
        idle,
        running('seg-2'),
        tool('t1', 'completed'),
        failed('seg-2')
      ],
      'a:2'
    ]
  ])('K5 — 그 구간에 %s 구간 id 를 싣지 않는다', async (_name, steps, key) => {
    const got = await receipt(steps, 'seg-2')
    expect(got.assistantMessageKey).toBe(key)
    expect(got).not.toHaveProperty('responseBoundaryId')
  })
})

describe('0364 IT-01 저장과 창의 이벤트', () => {
  it('받은 갱신을 그대로 싣는다 — 키 말고는 더하지도 빼지도 않는다', () => {
    const h = setup()
    const event = tool('t1', 'in_progress')
    h.send(event)
    expect(h.stored).toEqual([{ ...event, oo: { messageKey: 'a:1' } }])
    expect(h.screen).toEqual(h.stored)
  })

  it('답한 질문의 늦은 결과는 받은 답을 함께 싣는다', () => {
    const h = setup()
    h.turn.askResolved.set('ask-1', {
      toolUseId: 'ask-1',
      answers: { 질문: '답' },
      response: '메모'
    } as never)
    h.send(tool('ask-1', 'in_progress'))
    h.send(tool('ask-1', 'completed'))
    const askAnswer = { answers: { 질문: '답' }, response: '메모' }
    expect(h.stored.at(-1)?.oo).toEqual({ messageKey: 'a:1', askAnswer })
    expect(h.screen.at(-1)?.oo).toEqual({ messageKey: 'a:1', messageKeySource: 'owner', askAnswer })
  })

  it('세션 확정 전에 온 채널 갱신의 세션 id 를 턴 시작에 싣고, 하위 세션의 id 는 싣지 않는다', () => {
    for (const [known, first, sessionId] of [
      [null, running('seg-1'), 's1'],
      [null, text(CHILD), null],
      ['s1', text(CHILD), 's1']
    ] as const) {
      const h = setup()
      h.turn.dbSessionId = known
      h.send(first)
      expect(h.calls[0]).toEqual([
        'turn.begin',
        expect.objectContaining({ fields: expect.objectContaining({ dbSessionId: sessionId }) })
      ])
    }
  })

  it('세션 확정은 그 갱신을 싣기 전에 턴의 세션 id 를 정하고, 다른 세션 정보 갱신은 정하지 않는다', () => {
    const h = setup()
    h.turn.dbSessionId = null
    h.pass(config)
    expect(h.turn.dbSessionId).toBeNull()
    h.pass(confirmed)
    expect(h.turn.dbSessionId).toBe('s1')
    expect(h.stored).toEqual([config, confirmed])
    expect(h.screen).toEqual([config, confirmed])
  })

  it('도중에 바뀐 턴 필드는 다음 저장 입력에 한 번 싣는다', () => {
    const h = setup()
    h.pass(text())
    h.turn.modelFamily = 'opus'
    h.pass(text())
    h.pass(text())
    expect(h.calls.slice(1).map(([, payload]) => payload.fields)).toEqual([
      undefined,
      expect.objectContaining({ dbSessionId: 's1', modelFamily: 'opus' }),
      undefined
    ])
  })

  it('이미 아는 세션의 확정은 줄 선 이벤트를 그대로 둔다', async () => {
    const h = setup()
    h.pass(captured)
    h.pass(text())
    h.pass(confirmed)
    h.confirming[0]!(null)
    await vi.waitFor(() => expect(h.screen).toHaveLength(3))
    expect(h.screen.map(({ type }) => type)).toEqual([
      'artifact.published',
      'session.message',
      'session.info'
    ])
  })

  it('세션 없는 이벤트는 그 턴의 세션으로 창에 가고, 세션이 있으면 그대로다', () => {
    const h = setup()
    const unbound: SessionEvent = { type: 'session.state', sessionId: '', oo: { error } }
    h.sender.relay(h.turn, unbound)
    h.sender.relay(h.turn, text(CHILD))
    h.turn.dbSessionId = null
    h.sender.relay(h.turn, unbound)
    expect(h.screen.map(({ sessionId }) => sessionId)).toEqual(['s1', CHILD, ''])
  })
})

describe('0364 IT-01 저장이 확인하는 산출물', () => {
  const published = JSON.stringify({
    type: 'orcinus-orca.artifact.published',
    version: 1,
    publicationId: 'pub-1'
  })
  const artifact = { id: 'pub-1', title: '보고서' }

  it.each<[string, SessionEvent, object]>([
    ['담은 출력', captured, { toolCallId: 't1', publicationId: 'pub-1' }],
    [
      '게시 영수증인 도구 결과',
      tool('t1', 'completed', 's1', published),
      { messageKey: 'a:1', messageKeySource: 'owner' }
    ]
  ])(
    '%s은 저장이 확인한 참조를 채워 창에 가고, 뒤 이벤트는 그다음이다',
    async (_name, event, oo) => {
      const h = setup()
      h.send(tool('t1', 'in_progress'))
      h.pass(event)
      h.pass(text())
      expect(h.calls.slice(1).map(([method]) => method)).toEqual([
        'turn.event',
        'turn.artifactEvent',
        'turn.event'
      ])
      expect(h.calls[2]![1]).toMatchObject({
        turnKey: h.calls[0]![1].turnKey,
        event: { type: event.type }
      })
      expect(h.screen).toHaveLength(1)
      h.confirming[0]!(artifact)
      await vi.waitFor(() => expect(h.screen).toHaveLength(3))
      expect(h.screen[1]).toEqual({ ...event, oo: { ...oo, artifact } })
      expect(h.screen[2]).toMatchObject(text())
    }
  )

  it('저장이 확인하지 못한 산출물은 참조 없이 가고, 영수증이 아닌 결과는 기다리지 않는다', async () => {
    const h = setup()
    h.send(tool('t1', 'completed', 's1', '그냥 결과'))
    h.pass(captured)
    h.confirming[0]!(null)
    await vi.waitFor(() => expect(h.screen).toHaveLength(2))
    expect(h.screen[1]).toEqual(captured)
  })
})

describe('0364 IT-01 답과 검토', () => {
  it('질문 답 — 그 질문의 묶음에 답을 결과로 정착해 창에 내고, 저장에는 답만 보낸다', () => {
    const h = setup()
    h.send(tool('ask-1', 'in_progress', CHILD))
    h.send(usage)
    h.send(text())
    h.turn.askPendingIds.push('ask-1', 'ask-2')
    h.turn.openToolRuns.set('ask-1', { parentToolRunId: 'agent-1' })
    h.turn.pendingAskAnswers.push(
      { toolUseId: 'ask-1', answers: { 질문: '답' }, response: '메모' } as never,
      { toolUseId: 'ask-2', answers: { 색: '검정' } } as never
    )
    const shown = h.screen.length
    h.sender.flushAskAnswers(h.turn, h.turn.owner)
    const answer = { answers: { 질문: '답' }, response: '메모' }
    const other = { answers: { 색: '검정' } }
    expect(h.screen.slice(shown)).toEqual([
      {
        type: 'session.tool',
        sessionId: 's1',
        oo: {
          settled: {
            toolCallId: 'ask-1',
            result: answer,
            isError: false,
            parentToolRunId: 'agent-1'
          },
          messageKey: 'a:1',
          messageKeySource: 'owner'
        }
      },
      {
        type: 'session.tool',
        sessionId: 's1',
        oo: { settled: { toolCallId: 'ask-2', result: other, isError: false }, messageKey: 'a:2' }
      }
    ])
    expect(h.calls.at(-1)).toEqual([
      'turn.askAnswers',
      {
        turnKey: h.calls[0]![1].turnKey,
        answers: [
          { toolUseId: 'ask-1', output: answer, messageKey: 'a:1', parentToolRunId: 'agent-1' },
          { toolUseId: 'ask-2', output: other, messageKey: 'a:2' }
        ]
      }
    ])
  })

  it('계획 검토 승인은 고친 입력을 저장하고, 다른 승인은 저장하지 않는다', () => {
    const h = setup()
    const approval = (action: object): SessionEvent<'session.permission'> =>
      ({
        type: 'session.permission',
        sessionId: '',
        oo: { approvalId: 'approval-1', action }
      }) as unknown as SessionEvent<'session.permission'>
    const input = { plan: '계획' }
    h.sender.persist!(
      h.turn,
      approval({ kind: 'plan_review', input, providerRequest: { toolUseId: 'plan-1' } })
    )
    h.sender.persist!(h.turn, approval({ kind: 'tool', input }))
    h.sender.persist!(h.turn, { type: 'session.permission', sessionId: 's1', oo: {} })
    expect(h.stored).toEqual([
      {
        type: 'session.permission',
        sessionId: 's1',
        oo: { planReview: { toolCallId: 'plan-1', input } }
      }
    ])
    expect(h.calls.at(-1)![1].turnKey).toBe(h.calls[0]![1].turnKey)
    expect(h.screen).toEqual([])
  })
})

describe('0364 IT-01 저장에 실패한 턴', () => {
  const failedRow: SessionEvent = {
    type: 'session.state',
    sessionId: 's1',
    oo: { error, failure: { failureId: 'f1' } as never }
  }

  it('더는 저장하지 않고 창에는 바로 보낸다 — 저장하지 못한 실패의 영수증은 내지 않는다', () => {
    const h = setup()
    h.send(text())
    h.failStorage()
    expect(h.failTurn).toHaveBeenCalledWith(h.turn, '저장 실패')
    const sent = h.calls.length
    h.pass(usage)
    h.sender.relay(h.turn, failedRow)
    h.sender.relay(h.turn, { type: 'session.state', sessionId: 's1', oo: { error } })
    h.sender.persist!(h.turn, {
      type: 'session.permission',
      sessionId: 's1',
      oo: {
        action: { kind: 'plan_review', input: {}, providerRequest: { toolUseId: 'p' } }
      }
    } as never)
    expect(h.calls).toHaveLength(sent)
    expect(h.screen.slice(1)).toEqual([
      usage,
      { type: 'session.state', sessionId: 's1', oo: { error } }
    ])
  })

  it('산출물 확인을 기다리던 중에 실패하면 줄 선 것과 뒤에 온 것을 버린다', async () => {
    const h = setup()
    h.pass(captured)
    h.pass(text())
    h.failStorage()
    h.sender.relay(h.turn, usage)
    h.confirming[0]!(null)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(h.screen).toEqual([])
  })
})

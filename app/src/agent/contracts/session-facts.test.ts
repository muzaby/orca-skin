// 0364 MD — 세션 이벤트 판독의 칸(구현자 UT). 규칙 칸마다 그 칸으로 가는 입력을 둔다.
import { describe, expect, it } from 'vitest'
import type { AcpSessionUpdate } from '../../shared/acp/v2'
import type { SessionEvent } from '../../shared/session-events'
import {
  acpOf,
  capturedOutputEvent,
  channelStateOf,
  failureOf,
  isBackgroundScoped,
  isModelOutput,
  isQuiet,
  receivedInputOf,
  retractedToolOf,
  sessionEventOfAcp,
  sessionEventTypeOf,
  sessionPatchEvent,
  sessionPatchOf,
  taskOf,
  toolFinalOf,
  toolStartOf,
  unboundFailureEvent,
  usageOf,
  type ProcessorEvent
} from './session-facts'

const oo = (fields: Record<string, unknown>): { _meta: Record<string, unknown> } => ({
  _meta: Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [`com.orcinus-orca/${key}`, value])
  )
})
const text = (value: string): { type: 'text'; text: string } => ({ type: 'text', text: value })
const upd = (value: object): AcpSessionUpdate => value as AcpSessionUpdate
const MAIN = 's1'
const CHILD = 'subagent:parent'
const on = (sessionId: string, update: object): SessionEvent =>
  sessionEventOfAcp(sessionId, upd(update))
const main = (update: object): SessionEvent => on(MAIN, update)
const child = (update: object): SessionEvent => on(CHILD, update)
const tool = (fields: object): object => ({
  sessionUpdate: 'tool_call_update',
  toolCallId: 't1',
  ...fields
})
const chunk = (type: string, fields: object = {}): object => ({
  sessionUpdate: 'tool_call_content_chunk',
  toolCallId: 't1',
  content: { type },
  ...fields
})
const idle = (fields: object = {}): object => ({
  sessionUpdate: 'state_update',
  state: 'idle',
  ...fields
})
const running = (fields: object = {}): object => ({
  sessionUpdate: 'state_update',
  state: 'running',
  ...fields
})
const inserted: ProcessorEvent = { type: 'processor.inserted', sessionId: MAIN, text: 'q' }
const settled = {
  type: 'session.tool',
  sessionId: MAIN,
  oo: { settled: { toolCallId: 't1', result: null, isError: true } }
} as SessionEvent
const queued = {
  type: 'prompt.queued',
  sessionId: MAIN,
  acp: [text('q')],
  oo: { id: 'q1', createdAt: 1 }
} as SessionEvent
const ERROR = { category: 'rate_limit', message: '한도', retryable: true }

describe('갱신 → 세션 이벤트', () => {
  it.each([
    ['user_message', 'session.message'],
    ['agent_message', 'session.message'],
    ['agent_message_chunk', 'session.message'],
    ['agent_thought', 'session.message'],
    ['agent_thought_chunk', 'session.message'],
    ['state_update', 'session.state'],
    ['usage_update', 'session.state'],
    ['subagent_update', 'session.task'],
    ['terminal_update', 'session.task'],
    ['terminal_output_chunk', 'session.task'],
    ['session_info_update', 'session.info'],
    ['config_option_update', 'session.info'],
    ['compaction_update', 'session.compaction'],
    ['compaction_summary_chunk', 'session.compaction'],
    ['notice', 'session.notice']
  ])('%s → %s', (sessionUpdate, type) => {
    expect(sessionEventTypeOf(upd({ sessionUpdate }))).toBe(type)
  })

  it('도구 갱신은 session.tool, 백그라운드 합성 도구 호출(task:)은 session.task 다', () => {
    for (const update of [tool({}), chunk('terminal')]) {
      expect(sessionEventTypeOf(upd(update))).toBe('session.tool')
      expect(sessionEventTypeOf(upd({ ...update, toolCallId: 'task:1' }))).toBe('session.task')
    }
  })

  it('ACP 값은 그대로 싣고, 세션 확정 패치와 실행 안 됨의 오류 여부만 oo 로 옮긴다', () => {
    const patch = { title: 'T' }
    const confirm = { sessionUpdate: 'session_info_update', ...oo({ session: patch }) }
    expect(main(confirm)).toStrictEqual({
      type: 'session.info',
      sessionId: MAIN,
      acp: confirm,
      oo: { patch }
    })
    for (const isError of [true, false]) {
      const cancelled = tool({ status: 'cancelled', ...oo({ isError }) })
      expect(main(cancelled)).toStrictEqual({
        type: 'session.tool',
        sessionId: MAIN,
        acp: cancelled,
        oo: { isError }
      })
    }
    // 같은 이름의 칸이라도 그 갱신의 것이 아니면 옮기지 않는다.
    for (const update of [
      { sessionUpdate: 'session_info_update', title: 'T' },
      { sessionUpdate: 'notice', ...oo({ session: patch }) },
      tool({ status: 'cancelled' }),
      tool({ status: 'completed', ...oo({ isError: true }) }),
      { sessionUpdate: 'compaction_update', status: 'cancelled', ...oo({ isError: true }) }
    ])
      expect(main(update)).toStrictEqual({
        type: sessionEventTypeOf(upd(update)),
        sessionId: MAIN,
        acp: update
      })
  })

  it('세션 확정 패치는 session.info 에서만 읽고, 설정 갱신에는 없다', () => {
    const patch = { cwd: '/w' }
    expect(sessionPatchOf(sessionPatchEvent(MAIN, patch))).toBe(patch)
    for (const event of [
      main({ sessionUpdate: 'config_option_update', configOptions: [] }),
      { ...settled, oo: { patch } } as unknown as SessionEvent
    ])
      expect(sessionPatchOf(event)).toBeUndefined()
  })

  it('갱신이 아닌 값(요청 · 표지 · 앱이 정한 사실)은 갱신으로 읽지 않는다', () => {
    const update = idle()
    expect(acpOf(main(update))).toBe(update)
    for (const event of [queued, inserted, settled]) expect(acpOf(event)).toBeUndefined()
  })
})

describe('채널 상태와 실패', () => {
  it('채널 세션의 상태 갱신만 끝 사유 · 구간과 함께 읽는다', () => {
    const segment = oo({ segment: 'g1' })
    expect(channelStateOf(main(running(segment)))).toStrictEqual({
      state: 'running',
      segment: 'g1'
    })
    expect(
      channelStateOf(main(idle({ stopReason: 'end_turn', ...oo({ segment: 'g1' }) })))
    ).toStrictEqual({ state: 'idle', stopReason: 'end_turn', segment: 'g1' })
    expect(channelStateOf(main(idle({ stopReason: null, _meta: null })))).toStrictEqual({
      state: 'idle'
    })
    expect(channelStateOf(child(running()))).toBeUndefined()
    expect(channelStateOf(main({ sessionUpdate: 'usage_update' }))).toBeUndefined()
  })

  it('실패는 idle 의 분류가 정본이고, 실패 칸 · 구간을 함께 싣는다', () => {
    const failure = { responseInputIds: ['u1'], nativeMessageId: 'n1' }
    expect(
      failureOf(
        main(idle({ stopReason: 'error', ...oo({ error: ERROR, failure, segment: 'g1' }) }))
      )
    ).toStrictEqual({ error: ERROR, ...failure, segment: 'g1' })
    // 끝 사유가 없는 idle(이어서 난 실패)도 분류가 있으면 실패다.
    expect(failureOf(main(idle(oo({ error: ERROR }))))).toStrictEqual({ error: ERROR })
  })

  it('분류가 없으면 끝 사유의 메시지로 stream_error 를 쓴다', () => {
    const fallback = (message: string): unknown => ({
      error: { category: 'stream_error', message, retryable: false }
    })
    expect(
      failureOf(main(idle({ stopReason: 'error', error: { code: 1, message: '끊김' } })))
    ).toStrictEqual(fallback('끊김'))
    expect(failureOf(main(idle({ stopReason: 'error' })))).toStrictEqual(
      fallback('Provider failed')
    )
    expect(failureOf(main(idle({ stopReason: 'end_turn' })))).toBeUndefined()
  })

  it('하위 세션 · idle 아닌 갱신 · 다른 종류의 오류 칸은 턴의 실패가 아니다', () => {
    expect(failureOf(child(idle({ stopReason: 'error' })))).toBeUndefined()
    expect(failureOf(main(running(oo({ error: ERROR }))))).toBeUndefined()
    expect(
      failureOf(main({ sessionUpdate: 'usage_update', state: 'idle', ...oo({ error: ERROR }) }))
    ).toBeUndefined()
    expect(
      failureOf({ type: 'session.notice', sessionId: MAIN, oo: { error: ERROR } } as never)
    ).toBeUndefined()
  })

  it('어느 세션에도 묶이지 못한 실패는 ACP 값 없이 oo.error 로 읽는다', () => {
    const event = unboundFailureEvent(ERROR as never)
    expect(event).toStrictEqual({ type: 'session.state', sessionId: '', oo: { error: ERROR } })
    expect(failureOf(event)).toStrictEqual({ error: ERROR })
    expect(failureOf({ type: 'session.state', sessionId: MAIN })).toBeUndefined()
  })

  it('사용량은 채널 세션의 usage_update 가 싣는 원값이다', () => {
    const usage = { model: 'm', inputTokens: 1 }
    const update = { sessionUpdate: 'usage_update', used: 1, ...oo({ usage }) }
    expect(usageOf(main(update))).toBe(usage)
    expect(usageOf(main({ sessionUpdate: 'usage_update' }))).toBeUndefined()
    expect(usageOf(child(update))).toBeUndefined()
    expect(usageOf(main(idle(oo({ usage }))))).toBeUndefined()
    expect(usageOf(inserted)).toBeUndefined()
  })
})

describe('도구 · 작업', () => {
  it('시작은 하네스 도구 호출의 in_progress 이고, 하위 세션이면 부모 호출을 함께 준다', () => {
    const start = tool({ status: 'in_progress', name: 'Bash' })
    expect(toolStartOf(main(start))).toStrictEqual({ toolCallId: 't1', name: 'Bash' })
    expect(toolStartOf(child(tool({ status: 'in_progress' })))).toStrictEqual({
      toolCallId: 't1',
      name: '',
      parentToolRunId: 'parent'
    })
    expect(toolStartOf(main({ ...start, toolCallId: 'task:1' }))).toBeUndefined()
    expect(toolStartOf(main(tool({ status: 'completed' })))).toBeUndefined()
    expect(toolStartOf(main(chunk('session', { status: 'in_progress' })))).toBeUndefined()
    expect(toolStartOf(settled)).toBeUndefined()
  })

  it.each(['completed', 'failed', 'cancelled'])(
    '%s 는 끝이고, 철회 표지가 있으면 끝이 아니다',
    (status) => {
      expect(toolFinalOf(main(tool({ status })))).toMatchObject({ toolCallId: 't1', status })
      expect(retractedToolOf(main(tool({ status })))).toBeUndefined()
      const retracted = main(tool({ status, ...oo({ retracted: true }) }))
      expect(toolFinalOf(retracted)).toBeUndefined()
      expect(retractedToolOf(retracted)).toBe('t1')
    }
  )

  it('진행 중 · 합성 정착 · 합성 도구 호출은 하네스의 끝이 아니다', () => {
    for (const event of [
      main(tool({ status: 'in_progress' })),
      main(tool({ toolCallId: 'task:1', status: 'completed' })),
      settled,
      inserted
    ]) {
      expect(toolFinalOf(event)).toBeUndefined()
      expect(retractedToolOf(event)).toBeUndefined()
    }
  })

  it('작업 단계의 키는 하위 세션이 말하는 도구 호출, 그 밖의 작업은 사실이 싣는 도구 호출이다', () => {
    const facts = { phase: 'settled', taskId: 'k1', status: 'completed', summary: '끝' }
    expect(
      taskOf(main({ sessionUpdate: 'subagent_update', sessionId: CHILD, ...oo({ task: facts }) }))
    ).toStrictEqual({ ...facts, toolUseId: 'parent' })
    expect(
      taskOf(
        main({ sessionUpdate: 'terminal_update', ...oo({ task: { ...facts, toolUseId: 't9' } }) })
      )
    ).toStrictEqual({ ...facts, toolUseId: 't9' })
    expect(taskOf(main({ sessionUpdate: 'terminal_update' }))).toBeUndefined()
    expect(taskOf(main(tool(oo({ task: { ...facts, toolUseId: 't9' } }))))).toBeUndefined()
  })
})

describe('입력 · 모델 출력 · 조용한 갱신', () => {
  const origin = { kind: 'scheduled' }
  it('하네스가 스스로 넣은 입력만 원문 · 출처 · 기록 id 로 읽는다', () => {
    const message = { sessionUpdate: 'user_message', messageId: 'm1' }
    expect(
      receivedInputOf(
        main({
          ...message,
          content: [text('가'), { type: 'image', data: '', mimeType: 'image/png' }, text('나')],
          ...oo({ origin, nativeMessageId: 'n1' })
        })
      )
    ).toStrictEqual({ messageId: 'm1', text: '가나', origin, nativeMessageId: 'n1' })
    expect(receivedInputOf(main({ ...message, ...oo({ origin }) }))).toStrictEqual({
      messageId: 'm1',
      text: '',
      origin
    })
    expect(receivedInputOf(main({ ...message, content: [text('가')] }))).toBeUndefined()
    expect(
      receivedInputOf(main({ sessionUpdate: 'agent_message', messageId: 'm1', ...oo({ origin }) }))
    ).toBeUndefined()
  })

  it('첫 모델 출력은 채널 세션의 메시지 · 생각 · 도구 시작이다', () => {
    const outputs = [
      { sessionUpdate: 'agent_message_chunk' },
      { sessionUpdate: 'agent_thought_chunk' },
      { sessionUpdate: 'agent_message' },
      { sessionUpdate: 'agent_thought' },
      tool({ status: 'in_progress' })
    ]
    for (const update of outputs) {
      expect(isModelOutput(main(update))).toBe(true)
      expect(isModelOutput(child(update))).toBe(false)
    }
    for (const update of [
      running(),
      tool({ status: 'completed' }),
      { sessionUpdate: 'user_message' }
    ])
      expect(isModelOutput(main(update))).toBe(false)
  })

  it.each<[string, ProcessorEvent, boolean]>([
    ['상태', main(running()), true],
    ['설정', main({ sessionUpdate: 'config_option_update' }), true],
    ['알림', main({ sessionUpdate: 'notice' }), true],
    ['넘긴 입력의 되돌림', main({ sessionUpdate: 'user_message' }), true],
    ['터미널 연결 조각', main(chunk('terminal')), true],
    ['터미널 표시', main({ sessionUpdate: 'terminal_update' }), true],
    ['합성 작업 표시', main(tool({ toolCallId: 'task:1' })), true],
    ['하네스가 넣은 입력', main({ sessionUpdate: 'user_message', ...oo({ origin }) }), false],
    ['내용 조각', main(chunk('content')), false],
    [
      '작업 단계',
      main({ sessionUpdate: 'terminal_update', ...oo({ task: { toolUseId: 't1' } }) }),
      false
    ],
    ['하위 작업 소개', main({ sessionUpdate: 'subagent_update', sessionId: CHILD }), false],
    ['본문', main({ sessionUpdate: 'agent_message' }), false],
    ['사용량', main({ sessionUpdate: 'usage_update' }), false],
    ['삽입 표지', inserted, false],
    ['합성 정착', settled, false]
  ])('조용한가 — %s', (_name, event, quiet) => {
    expect(isQuiet(event)).toBe(quiet)
  })

  it('하위 세션 · 작업 갱신 · 내용 조각은 중단한 응답을 버리는 동안에도 받는 일이다', () => {
    for (const event of [
      child({ sessionUpdate: 'agent_message' }),
      main({ sessionUpdate: 'terminal_update' }),
      main(chunk('session'))
    ])
      expect(isBackgroundScoped(event)).toBe(true)
    for (const event of [main({ sessionUpdate: 'agent_message' }), main(tool({})), settled])
      expect(isBackgroundScoped(event)).toBe(false)
  })
})

describe('앱이 정한 사실', () => {
  it('담은 출력 파일은 있는 칸만 싣는다', () => {
    const event = (value: object): unknown => capturedOutputEvent(MAIN, value).oo
    expect(event({ toolCallId: 't1', artifact: { publicationId: 'p1' } })).toStrictEqual({
      toolCallId: 't1',
      publicationId: 'p1'
    })
    expect(event({ toolCallId: null, artifact: null })).toStrictEqual({})
    expect(event({ artifact: {} })).toStrictEqual({})
  })
})

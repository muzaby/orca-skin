import { describe, expect, it, vi } from 'vitest'
import type { HarnessEvent } from '../../common/harness-event'
import type { OpenCodeEvent } from './client'
import { OpenCodeAnswer, type OpenCodeToolCall } from './events'
import type { OpenCodeMessage } from './text-feed'

const M = { assistantMessageID: 'm1' }
const MODEL = { providerID: 'p', id: 'a/m' }
const TOKENS = { input: 10, output: 5, reasoning: 3, cache: { read: 2, write: 1 } }
const event = (type: string, data: object = {}, created = 1_000): OpenCodeEvent =>
  ({
    id: 'e',
    type: `session.${type}`,
    created,
    data: { ...M, ...data }
  }) as unknown as OpenCodeEvent
const text = (step: string, data: object = {}): OpenCodeEvent =>
  event(`text.${step}`, { ordinal: 0, ...data })

interface Opened {
  answer: OpenCodeAnswer
  events: HarnessEvent[]
  /** 받은 것을 짧게 */
  lines(): string[]
  calls: OpenCodeToolCall[]
  progress: ReturnType<typeof vi.fn>
  messages: OpenCodeMessage[]
}
function open(options: { child?: object; read?: () => object[] } = {}): Opened {
  const events: HarnessEvent[] = []
  const calls: OpenCodeToolCall[] = []
  const messages: OpenCodeMessage[] = []
  const progress = vi.fn()
  const answer = new OpenCodeAnswer({
    sessionId: 's1',
    child: options.child as never,
    read: async () => (options.read?.() ?? []) as OpenCodeMessage[],
    emit: (event, call) => {
      events.push(event)
      if (call) calls.push({ ...call })
    },
    progress,
    message: (message) => messages.push(message)
  })
  const line = (event: HarnessEvent): string => {
    switch (event.type) {
      case 'message.delta':
      case 'message.reasoning.delta':
        return `${event.type} ${event.delta.text}`
      case 'message.completed':
        return `${event.type} ${event.message.text}`
      case 'message.reasoning':
        return `${event.type} ${event.text}`
      case 'tool.call.started':
        return `${event.type} ${event.toolName} ${event.toolRunId}`
      case 'tool.call.completed':
        return `${event.type} ${event.toolRunId} ${event.isError ? '실패' : '성공'} ${event.result}`
    }
    return event.type
  }
  return { answer, events, calls, progress, messages, lines: () => events.map(line) }
}
const feed = ({ answer }: Opened, ...events: OpenCodeEvent[]): void => {
  for (const event of events) answer.apply(event)
}
const called = (id = 'c1', created = 1_000): OpenCodeEvent[] => [
  event('tool.input.started', { id, name: 'shell' }, created),
  event('tool.called', { id, input: { command: 'ls' } }, created)
]
const success = (id = 'c1', extra: object = {}): OpenCodeEvent =>
  event('tool.success', { id, content: [{ type: 'text', text: 'out' }], ...extra }, 1_250)

describe('본문과 생각', () => {
  it('조각과 끝을 한 번씩 알리고, 끝에는 서버의 메시지 번호가 있다', () => {
    const at = open()
    feed(
      at,
      event('reasoning.started', { ordinal: 0 }),
      event('reasoning.delta', { ordinal: 0, delta: '음' }),
      event('reasoning.ended', { ordinal: 0, text: '음' }),
      text('started'),
      text('delta', { delta: '가' }),
      text('delta', { delta: '나' }),
      text('ended', { text: '가나' }),
      text('ended', { text: '가나' }),
      event('reasoning.ended', { ordinal: 0, text: '음' })
    )
    expect(at.lines()).toEqual([
      'message.reasoning.delta 음',
      'message.reasoning 음',
      'message.delta 가',
      'message.delta 나',
      'message.completed 가나'
    ])
    expect(at.events.at(-1)).toMatchObject({ sessionId: 's1', nativeMessageId: 'm1' })
  })

  it('빈 본문은 알리지 않는다', () => {
    const at = open()
    feed(at, text('started'), text('ended', { text: '' }))
    expect(at.events).toEqual([])
  })
})

describe('도구', () => {
  it('앱의 이름으로 알리고 원래 이름과 걸린 시간과 결과를 함께 준다', () => {
    const at = open()
    feed(
      at,
      event('tool.input.started', { id: 'c1', name: 'read' }),
      event('tool.called', { id: 'c1', input: { path: '/a' } }),
      event('tool.progress', { id: 'c1', metadata: { lines: 1 } }),
      event('tool.progress', { id: 'c1', metadata: { more: true } }),
      success('c1', { metadata: { total: 2 } })
    )
    expect(at.events).toEqual([
      {
        type: 'tool.call.started',
        sessionId: 's1',
        nativeMessageId: 'm1',
        toolRunId: 'c1',
        toolName: 'Read',
        args: { path: '/a', file_path: '/a' },
        providerTool: { name: 'read', input: { path: '/a' } }
      },
      {
        type: 'tool.call.completed',
        sessionId: 's1',
        nativeMessageId: 'm1',
        toolRunId: 'c1',
        result: 'out',
        isError: false,
        durationMs: 250,
        structuredOutput: { total: 2 }
      }
    ])
    expect(at.calls.at(-1)).toMatchObject({
      name: 'read',
      status: 'completed',
      metadata: { lines: 1, more: true, total: 2 }
    })
    expect(at.progress).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['본문의 끝', text('ended', { text: '가' }), 'message.completed 가'],
    ['모델 호출의 끝', event('step.streamed'), undefined],
    ['모델 호출의 실패', event('step.failed'), undefined]
  ])('도구 앞에 쓴 본문이 있으면 %s까지 기다렸다 알린다', (_name, end, before) => {
    const at = open()
    feed(at, text('started'), text('delta', { delta: '가' }), ...called())
    expect(at.lines()).toEqual(['message.delta 가'])
    feed(at, end)
    expect(at.lines().slice(1)).toEqual([...(before ? [before] : []), 'tool.call.started Bash c1'])
  })

  it('생각과 본문이 함께 열려 있으면 둘 다 끝난 뒤에 알린다', () => {
    const at = open()
    const reasoning = (step: string, data: object = {}): OpenCodeEvent =>
      event(`reasoning.${step}`, { ordinal: 0, ...data })
    feed(at, reasoning('started'), reasoning('delta', { delta: '음' }))
    feed(at, text('started'), text('delta', { delta: '가' }), ...called())
    feed(at, text('ended', { text: '가' }))
    expect(at.lines().at(-1)).toBe('message.completed 가')
    feed(at, reasoning('ended', { text: '음' }))
    expect(at.lines().slice(-2)).toEqual(['message.reasoning 음', 'tool.call.started Bash c1'])
  })

  it('입력을 받는 중인 도구와 다른 메시지의 도구는 본문이 끝나도 알리지 않는다', () => {
    const at = open()
    feed(at, text('started'), text('delta', { delta: '가' }), ...called())
    feed(at, event('tool.input.started', { id: 'c2', name: 'read' }))
    feed(at, event('step.streamed', { assistantMessageID: 'm0' }))
    expect(at.lines()).toEqual(['message.delta 가'])
    feed(at, text('ended', { text: '가' }))
    expect(at.lines().slice(1)).toEqual(['message.completed 가', 'tool.call.started Bash c1'])
  })

  it('다른 메시지의 끝나지 않은 본문은 기다리지 않는다', () => {
    const at = open()
    feed(at, text('started'), text('delta', { delta: '가' }))
    for (const { type, data } of called())
      at.answer.apply({
        type,
        created: 1,
        data: { ...data, assistantMessageID: 'm2' }
      } as unknown as OpenCodeEvent)
    expect(at.lines()).toEqual(['message.delta 가', 'tool.call.started Bash c1'])
  })

  it('실패는 서버가 적은 이유로 알리고, 시작을 못 본 실패는 시작부터 알린다', () => {
    const at = open()
    feed(
      at,
      event('tool.input.started', { id: 'c1', name: 'shell' }),
      event('tool.failed', { id: 'c1', error: { message: '거절' } })
    )
    expect(at.lines()).toEqual(['tool.call.started Bash c1', 'tool.call.completed c1 실패 거절'])
    expect(at.events[1]).toMatchObject({ durationMs: 0 })
    expect(at.events[1]).not.toHaveProperty('structuredOutput')
    expect(at.calls.at(-1)).toMatchObject({ status: 'error' })
  })

  it('결과는 글만 잇는다', () => {
    const at = open()
    const content = [{ type: 'text', text: '가' }, { type: 'file' }, { type: 'text', text: '나' }]
    feed(at, ...called(), event('tool.success', { id: 'c1', content }))
    expect(at.lines().at(-1)).toBe('tool.call.completed c1 성공 가\n나')
  })

  it('끝난 도구의 늦은 알림과 이름을 모르는 도구의 실패는 버린다', () => {
    const at = open()
    feed(
      at,
      ...called(),
      success(),
      success(),
      event('tool.progress', { id: 'c1', metadata: { late: true } }),
      event('tool.failed', { id: 'old', error: { message: 'aborted' } })
    )
    expect(at.lines()).toEqual(['tool.call.started Bash c1', 'tool.call.completed c1 성공 out'])
    expect(at.progress).not.toHaveBeenCalled()
  })

  it('하위 작업의 것은 부모 세션에 그 도구 호출의 것으로 알린다', () => {
    const at = open({ child: { sessionID: 'child', runId: 'parent' } })
    feed(at, text('started'), text('delta', { delta: '가' }), text('ended', { text: '가' }))
    feed(at, ...called(), success())
    for (const event of at.events)
      expect(event).toMatchObject({ sessionId: 's1', parentToolRunId: 'parent' })
    expect(at.lines().slice(-2)).toEqual([
      'tool.call.started Bash child:c1',
      'tool.call.completed child:c1 성공 out'
    ])
  })
})

describe('끊긴 뒤 다시 읽기', () => {
  const tool = (id: string, state: object, time: object = {}): object => ({
    type: 'tool',
    id,
    name: 'shell',
    state: { input: { command: 'ls' }, ...state },
    time: { created: 1_000, ran: 1_100, completed: 1_300, ...time }
  })
  const message = (content: object[], extra: object = {}): object => ({
    id: 'm1',
    type: 'assistant',
    model: MODEL,
    content,
    time: { created: 1_000 },
    ...extra
  })
  const done = { status: 'completed', content: [{ type: 'text', text: 'out' }] }

  it('이미 알린 것은 다시 알리지 않고, 빠진 것을 적힌 차례로 알린다', async () => {
    const user = { id: 'u1', type: 'user', time: { created: 900 } }
    const at = open({
      read: () => [
        user,
        message(
          [
            { type: 'text', text: '가나' },
            tool('c1', done),
            tool(
              'c2',
              { status: 'error', error: { message: '거절' }, metadata: { exit: 1 } },
              { ran: undefined, completed: undefined }
            ),
            tool('c3', { status: 'streaming' }),
            tool('c4', { status: 'running', metadata: { shellID: 'sh' } }),
            { type: 'text', text: '다' }
          ],
          { finish: 'stop', tokens: TOKENS, cost: 1 }
        )
      ]
    })
    feed(at, text('started'), text('delta', { delta: '가' }))
    at.answer.resync()
    expect(at.answer.reading).toBeDefined()
    await at.answer.reading
    expect(at.answer.reading).toBeUndefined()
    const expected = [
      'message.delta 가',
      'message.delta 나',
      'message.completed 가나',
      'tool.call.started Bash c1',
      'tool.call.completed c1 성공 out',
      'tool.call.started Bash c2',
      'tool.call.completed c2 실패 거절',
      'tool.call.started Bash c4',
      'message.delta 다',
      'message.completed 다'
    ]
    expect(at.lines()).toEqual(expected)
    expect(at.events[4]).toMatchObject({ durationMs: 200 })
    // 서버가 끝난 때를 적지 않은 것은 시작한 때로 본다
    expect(at.events[6]).toMatchObject({ durationMs: 0, structuredOutput: { exit: 1 } })
    // 도는 명령의 번호는 이벤트를 놓쳤어도 안다 — 출력을 읽는 데 쓴다
    expect(at.progress).toHaveBeenLastCalledWith(
      expect.objectContaining({ runId: 'c4', metadata: { shellID: 'sh' } })
    )
    expect(at.messages).toEqual([user])
    expect(at.answer.last).toEqual({ messageID: 'm1', finish: 'stop' })
    // 뒤늦게 온 이벤트와 두 번째 다시 읽기도 겹치지 않는다
    feed(at, ...called(), success(), text('ended', { text: '가나' }))
    at.answer.resync()
    await at.answer.reading
    expect(at.lines()).toEqual(expected)
  })
})

describe('사용량', () => {
  const step = (id: string, tokens: object | undefined, extra: object = {}): OpenCodeEvent[] => {
    const about = { assistantMessageID: id }
    return [
      event('step.started', { ...about, model: MODEL }),
      event('step.ended', { ...about, finish: 'stop', tokens, ...extra })
    ]
  }

  it('모델 호출을 모두 더하고, 문맥은 마지막 호출의 입력이다', () => {
    const at = open()
    feed(
      at,
      ...step('m1', TOKENS, { cost: 0.5 }),
      ...step('m2', { ...TOKENS, input: 20, cache: { read: 30, write: 4 } })
    )
    const limits = vi.fn(() => 1_000)
    expect(at.answer.usage(limits)).toEqual({
      model: 'p/a/m',
      inputTokens: 30,
      outputTokens: 10,
      cacheReadTokens: 32,
      cacheCreationTokens: 5,
      costUsd: 0.5,
      contextTokens: 54,
      contextWindow: 1_000
    })
    expect(limits).toHaveBeenCalledWith('p/a/m')
    expect(at.answer.last).toEqual({ messageID: 'm2', finish: 'stop' })
  })

  it('끝난 모델 호출이 없으면 알리지 않는다', () => {
    const at = open()
    expect(at.answer.last).toBeUndefined()
    feed(at, event('step.started', { model: MODEL }))
    expect(at.answer.usage(() => 1)).toBeUndefined()
    expect(at.answer.last).toEqual({ messageID: 'm1', finish: undefined })
  })
})

it('닫으면 더 내보내지 않는다', () => {
  const at = open()
  feed(at, text('started'))
  at.answer.close()
  feed(at, text('delta', { delta: '가' }), text('ended', { text: '가' }))
  expect(at.events).toEqual([])
})

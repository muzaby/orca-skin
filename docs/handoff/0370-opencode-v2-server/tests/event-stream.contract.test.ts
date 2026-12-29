// 0370 IT-01 — 서버의 이벤트 연결과 답변 본문의 경계(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 가짜 서버는 OpenCode 2.6.7이 하는 대로 답한다: 끊긴 동안의 이벤트는 다시 오지 않고, `message.list`의 글은
// 지금까지 나온 만큼(생각은 끝난 것만)이며, 끝 이벤트에는 본문 전체가 있다. 끊기는 자리와 다시 이어지는
// 자리, 읽기가 늦는 정도, 서버가 본문을 읽은 때(요청을 받자마자 · 답하기 직전)를 모두 짝지어 넣는다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OpenCodeEvent } from './client'
import { OpenCodeEventHub, type OpenCodeHubItem } from './event-hub'
import { OpenCodeTextFeed, type OpenCodeAssistantMessage } from './text-feed'

const SESSION = 'ses_1'
type Step = [
  kind: 'text' | 'reasoning',
  step: 'started' | 'delta' | 'ended',
  message: string,
  ordinal: number,
  value?: string
]
/** 생각 → 글 → (도구) → 글 두 개. 조각은 서로 같아 겹치거나 빠지면 글자 수로 드러난다. */
const STEPS: Step[] = [
  ['reasoning', 'started', 'm1', 0],
  ['reasoning', 'delta', 'm1', 0, '음 '],
  ['reasoning', 'delta', 'm1', 0, '음 '],
  ['reasoning', 'ended', 'm1', 0, '음 음 '],
  ['text', 'started', 'm1', 0],
  ['text', 'delta', 'm1', 0, '가'],
  ['text', 'delta', 'm1', 0, '가'],
  ['text', 'delta', 'm1', 0, '나'],
  ['text', 'ended', 'm1', 0, '가가나'],
  ['text', 'started', 'm2', 0],
  ['text', 'delta', 'm2', 0, '다'],
  ['text', 'ended', 'm2', 0, '다'],
  ['text', 'started', 'm2', 1],
  ['text', 'delta', 'm2', 1, '라'],
  ['text', 'delta', 'm2', 1, '라'],
  ['text', 'ended', 'm2', 1, '라라']
]
const EXPECTED = [
  ['m1/reasoning/0', '음 음 '],
  ['m1/text/0', '가가나'],
  ['m2/text/0', '다'],
  ['m2/text/1', '라라']
]

function eventOf([kind, step, assistantMessageID, ordinal, value]: Step): OpenCodeEvent {
  const data = { sessionID: SESSION, assistantMessageID, ordinal }
  const more = step === 'delta' ? { delta: value } : step === 'ended' ? { text: value } : {}
  return { type: `session.${kind}.${step}`, data: { ...data, ...more } } as OpenCodeEvent
}
/** n번째 이벤트까지 나온 뒤 `message.list`가 돌려주는 것 */
function messagesAt(n: number): OpenCodeAssistantMessage[] {
  const messages = new Map<string, { type: string; text: string }[]>()
  for (const [kind, step, message, , value] of STEPS.slice(0, n)) {
    const content = messages.get(message) ?? messages.set(message, []).get(message)!
    if (step === 'started') content.push({ type: kind, text: '' })
    const part = content.findLast((item) => item.type === kind)!
    if (step === 'delta' && kind === 'text') part.text += value
    if (step === 'ended') part.text = value!
  }
  if (n > 9) messages.get('m1')!.push({ type: 'tool' } as never)
  return [...messages].map(([id, content]) => ({ id, type: 'assistant', content }) as never)
}

const CONNECTED = { type: 'server.connected', data: {} } as unknown as OpenCodeEvent
type HubDependencies = ConstructorParameters<typeof OpenCodeEventHub>[0]
interface Wire {
  state: { opened: number; tried: number; mode: 'accept' | 'refuse' | 'hang'; activity(): void }
  open: HubDependencies['open']
  push(item: OpenCodeEvent | Error): void
  cut(): void
  aborted(): boolean | undefined
}
/** 시험이 밀어 넣는 연결. 열릴 때마다 새 스트림이고, `refuse`면 거절하고 `hang`이면 답하지 않는다. */
function wire(): Wire {
  const state: Wire['state'] = { opened: 0, tried: 0, mode: 'accept', activity: () => undefined }
  let queue: (OpenCodeEvent | Error)[] = []
  let wake = (): void => undefined
  let active: AbortSignal | undefined
  const push = (item: OpenCodeEvent | Error): void => {
    queue.push(item)
    wake()
  }
  async function* open(
    options: Parameters<HubDependencies['open']>[0]
  ): AsyncGenerator<OpenCodeEvent> {
    state.tried++
    if (state.mode === 'refuse') throw new Error('연결 거부')
    queue = []
    if (state.mode === 'accept') {
      state.opened++
      state.activity = options.onActivity
      active = options.signal
      queue = [CONNECTED]
    }
    options.signal.addEventListener('abort', () => wake())
    while (!options.signal.aborted) {
      const item = queue.shift()
      if (item instanceof Error) throw item
      if (item) {
        options.onActivity()
        yield item
      } else await new Promise<void>((resolve) => (wake = resolve))
    }
  }
  return { state, open, push, cut: () => push(new Error('끊김')), aborted: () => active?.aborted }
}

const later = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)
const everything = (): boolean => true
let ended = new AbortController()
beforeEach(() => {
  vi.useFakeTimers()
  ended = new AbortController()
})
afterEach(() => {
  ended.abort(new Error('끝'))
  vi.useRealTimers()
})

async function hub(): Promise<Wire & { hub: OpenCodeEventHub; lost: ReturnType<typeof vi.fn> }> {
  const line = wire()
  const lost = vi.fn()
  const created = new OpenCodeEventHub({ open: line.open, signal: ended.signal, lost })
  await created.ready()
  return { ...line, hub: created, lost }
}

describe('본문', () => {
  /**
   * cut개를 받고 끊긴다. 서버가 resume개까지 낸 뒤 이어지고, 읽기는 그 뒤 lag개가 더 온 다음에 답한다.
   * early면 답은 요청을 받은 때의 것이다.
   */
  async function play(
    cut: number,
    resume: number,
    lag: number,
    early: boolean
  ): Promise<[string, string][]> {
    const at = await hub()
    let position = 0
    const parts = new Map<string, string>()
    let release = (): void => undefined
    let gate = new Promise<void>((resolve) => (release = resolve))
    const feed = new OpenCodeTextFeed({
      read: async () => {
        const at = position
        await gate
        return messagesAt(early ? at : position)
      },
      emit: ({ messageID, kind, ordinal }, text) => {
        const key = `${messageID}/${kind}/${ordinal}`
        parts.set(key, (parts.get(key) ?? '') + text)
      }
    })
    const stop = at.hub.subscribe(everything, (item) =>
      item.type === 'resync' ? feed.resync() : feed.apply(item.event)
    )
    const deliver = async (until: number): Promise<void> => {
      while (position < Math.min(until, STEPS.length)) at.push(eventOf(STEPS[position++]))
      await later(0)
    }
    await deliver(cut)
    at.cut()
    await later(0)
    position = resume
    await later(200)
    await deliver(resume + lag)
    release()
    gate = Promise.resolve()
    await later(1_000)
    await deliver(STEPS.length)
    await later(1_000)
    await feed.settled()
    feed.close()
    stop()
    return [...parts]
  }

  it.each([
    [0, false],
    [1, false],
    [3, false],
    [1, true],
    [3, true]
  ])(
    '어디서 끊겼다 이어져도 빠지거나 겹치지 않는다 — 읽는 동안 %i개, 요청한 때의 본문 %s',
    async (lag, early) => {
      const wrong: string[] = []
      let count = 0
      for (let cut = 0; cut <= STEPS.length; cut++)
        for (let resume = cut; resume <= STEPS.length; resume++) {
          count++
          const got = JSON.stringify(await play(cut, resume, lag, early))
          if (got !== JSON.stringify(EXPECTED)) wrong.push(`${cut}→${resume}: ${got}`)
        }
      expect(count).toBe(((STEPS.length + 1) * (STEPS.length + 2)) / 2)
      expect(wrong).toEqual([])
    }
  )

  it('읽는 동안 또 끊겼으면 다시 읽고, 놓친 본문을 뒤의 본문보다 먼저 내보낸다', async () => {
    const sent: string[] = []
    const reads = [0, 1].map(() => Promise.withResolvers<OpenCodeAssistantMessage[]>())
    const read = vi.fn(() => reads[read.mock.calls.length - 1].promise)
    const feed = new OpenCodeTextFeed({ read, emit: (_, text) => void sent.push(text) })
    for (const step of STEPS.slice(0, 6)) feed.apply(eventOf(step))
    feed.resync()
    feed.resync()
    for (const step of STEPS.slice(12, 14)) feed.apply(eventOf(step))
    reads[0].resolve(messagesAt(6))
    await later(0)
    expect(read).toHaveBeenCalledTimes(2)
    reads[1].resolve(messagesAt(14))
    await feed.settled()
    for (const step of STEPS.slice(14)) feed.apply(eventOf(step))
    expect(sent.join('')).toBe('음 음 가가나다라라')
  })

  it('놓친 뒤에도 본문이 끝나기를 기다리지 않고 0.5초마다 이어 보여 준다', async () => {
    let text = ''
    let sent = ''
    const read = vi.fn(
      async () => [{ id: 'm1', type: 'assistant', content: [{ type: 'text', text }] }] as never
    )
    const feed = new OpenCodeTextFeed({ read, emit: (_, added) => void (sent += added) })
    feed.apply(eventOf(['text', 'started', 'm1', 0]))
    feed.resync()
    await later(0)
    for (let i = 0; i < 20; i++) {
      const before = text
      text += `${i} `
      feed.apply(eventOf(['text', 'delta', 'm1', 0, `${i} `]))
      await later(600)
      expect(sent.startsWith(before)).toBe(true)
      expect(text.startsWith(sent)).toBe(true)
    }
    expect(read.mock.calls.length).toBeLessThanOrEqual(25)
    feed.close()
  })

  it('끊기지 않으면 조각이 온 대로 바로 내보내고 서버에 다시 묻지 않는다', () => {
    const read = vi.fn()
    const sent: string[] = []
    const feed = new OpenCodeTextFeed({ read, emit: (_, text) => void sent.push(text) })
    for (const step of STEPS) feed.apply(eventOf(step))
    expect(sent).toEqual(['음 ', '음 ', '가', '가', '나', '다', '라', '라'])
    expect(read).not.toHaveBeenCalled()
  })

  it('본문 이벤트만 받는다', () => {
    const feed = new OpenCodeTextFeed({ read: async () => [], emit: vi.fn() })
    const other = { type: 'session.tool.called', data: { sessionID: SESSION } }
    expect(feed.apply(other as OpenCodeEvent)).toBe(false)
    expect(feed.apply(eventOf(STEPS[0]))).toBe(true)
  })

  it('다시 읽지 못하면 앞이 빠진 본문을 내보내지 않고 실패를 알린다', async () => {
    const sent: string[] = []
    const read = vi.fn().mockRejectedValue(new Error('읽지 못함'))
    const feed = new OpenCodeTextFeed({ read, emit: (_, text) => void sent.push(text) })
    for (const step of STEPS.slice(4, 6)) feed.apply(eventOf(step))
    feed.resync()
    for (const step of STEPS.slice(7)) feed.apply(eventOf(step))
    await later(10_000)
    await expect(feed.settled()).rejects.toThrow('읽지 못함')
    expect(read.mock.calls.length).toBeGreaterThan(1)
    expect(sent).toEqual(['가'])
  })

  it('닫은 뒤에는 읽던 것이 끝나도 내보내지 않는다', async () => {
    const emit = vi.fn()
    const reading = Promise.withResolvers<OpenCodeAssistantMessage[]>()
    const feed = new OpenCodeTextFeed({ read: () => reading.promise, emit })
    feed.resync()
    feed.apply(eventOf(STEPS[8]))
    feed.close()
    reading.resolve(messagesAt(8))
    await later(10_000)
    expect(emit).not.toHaveBeenCalled()
  })

  it('닫은 뒤에는 서버에 다시 묻지 않는다', async () => {
    const read = vi.fn(async () => messagesAt(6))
    const feed = new OpenCodeTextFeed({ read, emit: vi.fn() })
    for (const step of STEPS.slice(4, 6)) feed.apply(eventOf(step))
    feed.resync()
    await feed.settled()
    feed.apply(eventOf(STEPS[6]))
    feed.close()
    await later(10_000)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('한 번 읽지 못해도 잠시 뒤 다시 읽어 잇는다', async () => {
    const sent: string[] = []
    const read = vi.fn(async () => messagesAt(8)).mockRejectedValueOnce(new Error('잠깐 끊김'))
    const feed = new OpenCodeTextFeed({ read, emit: (_, text) => void sent.push(text) })
    for (const step of STEPS.slice(4, 6)) feed.apply(eventOf(step))
    feed.resync()
    await later(0)
    expect(read).toHaveBeenCalledTimes(1)
    await later(1_000)
    await feed.settled()
    expect(sent.join('')).toBe('가음 음 가나')
  })
})

describe('연결', () => {
  const tick = (n: number): OpenCodeEvent => ({ type: 'tick', data: { n } }) as never

  it('듣는 쪽이 여럿이어도 연결은 하나이고, 고른 이벤트만 순서대로 받는다', async () => {
    const at = await hub()
    const got: Record<string, number[]> = { odd: [], all: [] }
    const n = (item: OpenCodeHubItem): number =>
      item.type === 'event' ? (item.event.data as unknown as { n: number }).n : -1
    at.hub.subscribe(
      (event) => (event.data as unknown as { n: number }).n % 2 === 1,
      (item) => got.odd.push(n(item))
    )
    const stop = at.hub.subscribe(everything, (item) => got.all.push(n(item)))
    for (const value of [1, 2, 3]) at.push(tick(value))
    await later(0)
    stop()
    at.push(tick(5))
    await later(0)
    expect(got).toEqual({ odd: [1, 3, 5], all: [1, 2, 3] })
    expect(at.state.opened).toBe(1)
  })

  it('다시 이어지면 놓쳤을 수 있음을 다음 이벤트보다 먼저 모두에게 알린다', async () => {
    const at = await hub()
    const got: string[] = []
    at.hub.subscribe(everything, (item) => got.push(item.type))
    at.hub.subscribe(
      () => false,
      (item) => got.push(`다른 쪽 ${item.type}`)
    )
    at.push(tick(1))
    at.cut()
    await later(0)
    expect(got).toEqual(['event'])
    await later(200)
    at.push(tick(2))
    await later(0)
    expect(got).toEqual(['event', 'resync', '다른 쪽 resync', 'event'])
    expect(at.state.opened).toBe(2)
  })

  it('끊길 때마다 곧바로 다시 잇고, 이어지지 않으면 점점 뜸하게 2초까지 늦춘다', async () => {
    const at = await hub()
    for (let i = 0; i < 5; i++) {
      at.cut()
      await later(150)
      expect(at.state.opened).toBe(i + 2)
    }
    at.state.mode = 'refuse'
    const before = at.state.tried
    at.cut()
    await later(20_000)
    expect(at.state.tried - before).toBeGreaterThanOrEqual(9)
    expect(at.state.tried - before).toBeLessThanOrEqual(20)
  })

  it('서버의 연결 확인이 오면 유지하고, 45초 동안 아무것도 오지 않으면 새로 잇는다', async () => {
    const at = await hub()
    const got: string[] = []
    at.hub.subscribe(everything, (item) => got.push(item.type))
    for (let i = 0; i < 10; i++) {
      await later(15_000)
      at.state.activity()
    }
    expect(at.state.opened).toBe(1)
    await later(46_000)
    expect(at.state.opened).toBe(2)
    expect(got).toEqual(['resync'])
  })

  it('되살아나면 포기하지 않는다. 30초 동안 되살리지 못하면 한 번 알리고 멈춘다', async () => {
    const at = await hub()
    for (let i = 0; i < 3; i++) {
      at.state.mode = 'refuse'
      at.cut()
      await later(20_000)
      at.state.mode = 'accept'
      await later(5_000)
      expect(at.state.opened).toBe(i + 2)
    }
    expect(at.lost).not.toHaveBeenCalled()
    at.state.mode = 'refuse'
    at.cut()
    await later(60_000)
    expect(at.lost).toHaveBeenCalledTimes(1)
    at.state.mode = 'accept'
    await later(60_000)
    expect(at.state.opened).toBe(4)
  })

  it('다시 잇는 요청에 서버가 답하지 않아도 포기한다', async () => {
    const at = await hub()
    at.state.mode = 'hang'
    at.cut()
    await later(60_000)
    expect(at.state.opened).toBe(1)
    expect(at.lost).toHaveBeenCalledTimes(1)
  })

  it('듣는 쪽 하나가 예외를 내도 다른 쪽은 계속 받는다', async () => {
    const at = await hub()
    const got = vi.fn()
    const broken = (): never => {
      throw new Error('받는 쪽의 결함')
    }
    at.hub.subscribe(everything, broken)
    at.hub.subscribe(broken, vi.fn())
    at.hub.subscribe(everything, got)
    at.push(tick(1))
    at.push(tick(2))
    await later(0)
    expect(got).toHaveBeenCalledTimes(2)
    expect(at.state.opened).toBe(1)
  })

  it('서버가 끝나면 다시 잇지 않는다', async () => {
    const at = await hub()
    ended.abort(new Error('서버가 끝남'))
    await later(60_000)
    expect(at.aborted()).toBe(true)
    expect(at.state.opened).toBe(1)
    expect(at.lost).not.toHaveBeenCalled()
  })
})

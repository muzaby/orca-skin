import { beforeEach, describe, expect, it } from 'vitest'
import type { OpenCodeClient } from './client'
import { OpenCodeInstructions } from './instructions'

interface Request {
  name: string
  signal: AbortSignal
  /** 서버가 처리한다. 답은 아직 오지 않았다. */
  process(): void
  answer(): void
  refuse(): void
}
type Options = { signal: AbortSignal }

/** 대화 하나의 지시문 목록. `held`면 시험이 시킬 때 처리하고 답한다. */
class Server {
  readonly entries = new Map<string, unknown>()
  readonly calls: string[] = []
  requests: Request[] = []
  held = false
  /** 답이 오기 전에 끊은 것. 언제 처리될지 아무도 모른다. */
  readonly cut = new Set<'put' | 'remove'>()
  private readonly request = (
    name: string,
    { signal }: Options,
    act: () => void
  ): Promise<void> => {
    this.calls.push(name)
    const answer = Promise.withResolvers<void>()
    let processed = false
    const process = (): void => {
      if (!processed) act()
      processed = true
    }
    const settle = (end: () => void): void => {
      this.requests = this.requests.filter((it) => it !== request)
      end()
    }
    const request: Request = {
      name,
      signal,
      process,
      answer: () => {
        process()
        settle(answer.resolve)
      },
      refuse: () => settle(() => answer.reject(new Error('거절')))
    }
    this.requests.push(request)
    // 끊으면 답은 오지 않지만 서버는 나중에 처리할 수 있다
    signal.addEventListener('abort', () => {
      if (this.requests.includes(request)) this.cut.add(name.startsWith('put') ? 'put' : 'remove')
      answer.reject(signal.reason)
    })
    if (!this.held) request.answer()
    return answer.promise
  }
  readonly client = {
    experimental: {
      session: {
        instructions: {
          entry: {
            list: async () => [...this.entries].map(([key, value]) => ({ key, value })),
            put: ({ key, value }: { key: string; value: string }, options: Options) =>
              this.request(`put ${key} ${value}`, options, () => this.entries.set(key, value)),
            remove: ({ key }: { key: string }, options: Options) =>
              this.request(`remove ${key}`, options, () => this.entries.delete(key))
          }
        }
      }
    }
  } as unknown as OpenCodeClient

  /** 이름이 `name`으로 시작하는, 답하지 않은 첫 요청 */
  find(name: string): Request {
    return this.requests.find((request) => request.name.startsWith(name))!
  }
}

let server: Server
let end: AbortController
let instructions: OpenCodeInstructions
/** 채널을 연다. 같은 서버의 같은 대화면 앞 채널이 보낸 요청을 이어받는다. */
const open = (sessionID = 'ses'): OpenCodeInstructions =>
  (instructions = new OpenCodeInstructions({
    client: server.client,
    sessionID,
    signal: end.signal
  }))
beforeEach(() => {
  server = new Server()
  end = new AbortController()
  open()
})
/** 멈추지 않은 질문 */
const STAYING = new AbortController().signal
const keep = (text: string, signal = STAYING): Promise<void> => instructions.keep(text, signal)
const clear = (signal = STAYING): Promise<void> => instructions.clear(signal)
const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
const texts = (): unknown[] => [...server.entries.values()]

describe('답이 바로 온다', () => {
  it('한 이름에 글을 바꿔 넣고, 지시문이 없으면 뺀다', async () => {
    expect(instructions.left).toBe(false)
    await keep('하나')
    await keep('둘')
    expect([...server.entries]).toEqual([['orcinus-orca', '둘']])
    expect(instructions.left).toBe(true)
    await keep('')
    expect(server.entries.size).toBe(0)
    expect(instructions.left).toBe(false)
    await clear()
    expect(server.calls).toEqual([
      'put orcinus-orca 하나',
      'put orcinus-orca 둘',
      'remove orcinus-orca'
    ])
  })

  it('앞서 남긴 것을 찾아 빼고, 앱이 쓰지 않는 이름은 두고 온다', async () => {
    for (const key of ['orcinus-orca', 'orcinus-orca.3', 'orcinus-orcas', 'mine'])
      server.entries.set(key, '옛 글')
    await instructions.find(end.signal)
    expect(instructions.left).toBe(true)
    await keep('새 글')
    expect([...server.entries]).toEqual([
      ['orcinus-orca', '새 글'],
      ['orcinus-orcas', '옛 글'],
      ['mine', '옛 글']
    ])
  })

  it('남은 것 가운데 글이 같은 것이 있으면 그 이름을 쓴다', async () => {
    server.entries.set('orcinus-orca', '하나').set('orcinus-orca.2', '둘')
    await instructions.find(end.signal)
    await keep('둘')
    expect([...server.entries]).toEqual([['orcinus-orca.2', '둘']])
  })

  it('찾는 것만으로는 다음 질문이 쓰는 이름을 바꾸지 않는다', async () => {
    await keep('하나')
    await instructions.find(end.signal)
    await keep('둘')
    expect([...server.entries]).toEqual([['orcinus-orca', '둘']])
  })

  it('대화마다 따로 쓴다', async () => {
    await keep('하나')
    open('다른 대화')
    expect(instructions.left).toBe(false)
    await keep('둘')
    expect(server.calls).toEqual(['put orcinus-orca 하나', 'put orcinus-orca 둘'])
  })
})

describe('답이 오지 않는다', () => {
  it('앞의 넣기에 답이 없으면 다른 이름에 넣고, 앞의 것은 들어간 뒤에 뺀다', async () => {
    server.held = true
    void keep('하나')
    const first = server.find('put')
    server.held = false
    await keep('둘')
    expect([...server.entries]).toEqual([['orcinus-orca.2', '둘']])
    // 서버가 앞의 것을 이제야 처리했다
    first.process()
    expect(texts().sort()).toEqual(['둘', '하나'])
    first.answer()
    await turn()
    expect([...server.entries]).toEqual([['orcinus-orca.2', '둘']])
  })

  it('글이 같으면 답 없는 넣기가 있는 이름에 다시 넣는다', async () => {
    server.held = true
    void keep('하나')
    const first = server.find('put')
    server.held = false
    await keep('하나')
    first.answer()
    await turn()
    expect([...server.entries]).toEqual([['orcinus-orca', '하나']])
    expect(server.calls).toEqual(['put orcinus-orca 하나', 'put orcinus-orca 하나'])
  })

  it('답 없는 빼기가 있는 이름에는 넣지 않는다. 글이 같으면 다시 빼지도 않는다', async () => {
    await keep('하나')
    server.held = true
    void clear()
    const removal = server.find('remove')
    server.held = false
    await keep('하나')
    expect(server.calls.slice(1)).toEqual(['remove orcinus-orca', 'put orcinus-orca.2 하나'])
    removal.answer()
    await turn()
    expect([...server.entries]).toEqual([['orcinus-orca.2', '하나']])
  })

  it('앞 채널의 빼기가 뒤늦게 처리돼도 다음 채널이 넣은 것은 남는다', async () => {
    await keep('하나')
    server.held = true
    const leaving = new AbortController()
    void clear(leaving.signal).catch(() => undefined)
    const removal = server.find('remove')
    leaving.abort()
    server.held = false
    open()
    await instructions.find(end.signal)
    await keep('하나')
    removal.process()
    expect([...server.entries]).toEqual([['orcinus-orca.2', '하나']])
  })

  it('다시 쓸 수 있는 이름이 여럿이면 마지막에 쓴 것을 쓴다', async () => {
    server.held = true
    void keep('하나')
    const first = server.find('put')
    server.held = false
    await keep('둘')
    first.answer()
    await turn()
    await keep('셋')
    expect([...server.entries]).toEqual([['orcinus-orca.2', '셋']])
  })

  it('이 글의 답만 기다린다. 다른 이름을 빼는 답도 함께다', async () => {
    await keep('하나')
    server.held = true
    void keep('둘')
    let done = false
    const third = keep('셋').then(() => void (done = true))
    server.find('put orcinus-orca.2').answer()
    await turn()
    expect(done).toBe(false)
    server.find('remove orcinus-orca').answer()
    await third
    expect(server.requests.map(({ name }) => name)).toEqual(['put orcinus-orca 둘'])
  })

  it('모두 뺄 때는 답 없는 넣기가 들어간 뒤에 빠질 때까지 기다린다', async () => {
    server.held = true
    void keep('하나')
    const first = server.find('put')
    server.held = false
    let done = false
    const clearing = clear().then(() => void (done = true))
    await turn()
    expect(done).toBe(false)
    first.answer()
    await clearing
    expect(server.entries.size).toBe(0)
    expect(instructions.left).toBe(false)
  })

  it('답 없는 넣기는 둘까지 두고 더 오래된 것은 끊는다. 늦게 들어가도 쉴 때 뺀다', async () => {
    server.held = true
    for (const text of ['하나', '둘', '셋', '넷']) void keep(text).catch(() => undefined)
    const puts = server.requests.filter(({ name }) => name.startsWith('put'))
    expect(puts.map(({ signal }) => signal.aborted)).toEqual([true, true, false, false])
    server.held = false
    puts[3].answer()
    await turn()
    await keep('넷')
    puts[2].answer()
    await turn()
    // 끊은 것이 이제야 들어갔다
    puts[0].process()
    expect(texts().sort()).toEqual(['넷', '하나'])
    await clear()
    expect(server.entries.size).toBe(0)
    // 나머지 하나도 언제 들어갈지 모른다
    expect(instructions.left).toBe(true)
    puts[1].process()
    await clear()
    expect(server.entries.size).toBe(0)
  })

  it('여러 이름은 하나씩 빼고, 멈추면 끊는다. 답이 없던 이름은 나중에 뺀다', async () => {
    server.entries.set('orcinus-orca', '하나').set('orcinus-orca.2', '둘')
    await instructions.find(end.signal)
    server.held = true
    const leaving = new AbortController()
    const left = clear(leaving.signal).catch(() => '끊었다')
    await turn()
    expect(server.calls).toEqual(['remove orcinus-orca'])
    leaving.abort()
    expect(await left).toBe('끊었다')
    void clear()
    await turn()
    expect(server.calls.slice(1)).toEqual(['remove orcinus-orca.2'])
    server.find('remove orcinus-orca.2').answer()
    await turn()
    expect(server.calls.slice(2)).toEqual(['remove orcinus-orca'])
  })

  it('서버가 끝나면 답을 더 기다리지 않는다', async () => {
    server.held = true
    const waiting = Promise.allSettled([keep('하나'), clear()])
    await turn()
    end.abort()
    expect((await waiting).map(({ status }) => status)).toEqual(['rejected', 'rejected'])
  })
})

describe('실패한다', () => {
  it('넣지 못하면 알린다. 들어갔을 수 있으므로 다음에 뺀다', async () => {
    server.held = true
    const failed = keep('하나').catch((error: Error) => error.message)
    server.find('put').process()
    server.find('put').refuse()
    expect(await failed).toBe('거절')
    expect(instructions.left).toBe(true)
    server.held = false
    await clear()
    expect(server.entries.size).toBe(0)
  })

  it('빼지 못하면 남은 것으로 보고 다음에 다시 뺀다', async () => {
    await keep('하나')
    server.held = true
    const failed = clear().catch((error: Error) => error.message)
    server.find('remove').refuse()
    expect(await failed).toBe('거절')
    expect(instructions.left).toBe(true)
    server.held = false
    await clear()
    expect([server.entries.size, instructions.left]).toEqual([0, false])
    await keep('하나')
    expect([...server.entries.keys()]).toEqual(['orcinus-orca'])
  })
})

it('처리와 답이 어떤 차례로 와도 지금 글이 남고, 다 빼면 아무것도 남지 않는다', async () => {
  for (let seed = 1; seed <= 300; seed += 1) {
    let state = Math.imul(seed, 7919)
    const random = (): number => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) | 0
      return (state >>> 0) / 2 ** 32
    }
    const pick = <T>(items: T[]): T | undefined => items[Math.floor(random() * items.length)]
    server = new Server()
    server.held = true
    open()
    /** 지금 질문. 떠난 질문의 답은 쓰지 않는다. */
    let current = { text: '', kept: false, leaving: new AbortController() }
    let refused = false
    for (let step = 0; step < 40; step += 1) {
      const move = random()
      if (move < 0.25) {
        if (random() < 0.5) current.leaving.abort()
        if (seed % 3 === 0 && random() < 0.2) {
          // 채널을 닫고 새로 연다. 닫으면 답 없는 요청을 모두 끊는다
          void clear().catch(() => undefined)
          end.abort()
          end = new AbortController()
          open()
        }
        const leaving = new AbortController()
        const asking = { text: pick(['', '하나', '둘', '셋'])!, kept: false, leaving }
        current = asking
        void keep(asking.text, leaving.signal).then(
          () => void (asking.kept = true),
          () => undefined
        )
      } else if (move < 0.5) pick(server.requests)?.process()
      else if (move < 0.95) pick(server.requests)?.answer()
      else if (server.requests.length) {
        pick(server.requests)!.refuse()
        refused = true
      }
      // 답이 온 바로 그때 다음 질문이 오기도 한다
      if (random() < 0.5) await turn()
      else for (let wait = random() * 8; wait > 1; wait -= 1) await undefined
      const { text, kept } = current
      if (kept && text) expect(texts(), `씨앗 ${seed}`).toContain(text)
    }
    server.held = false
    while (server.requests.length) pick(server.requests)!.answer()
    await turn()
    const stale = texts().filter((text) => text !== current.text)
    if (!refused && !server.cut.size) expect(stale, `씨앗 ${seed}`).toEqual([])
    await clear()
    // 끊은 넣기는 언제 들어갈지 모르므로 계속 남은 것으로 본다
    const left = (refused || server.cut.has('put')) && instructions.left
    expect([seed, ...texts(), instructions.left]).toEqual([seed, left])
  }
})

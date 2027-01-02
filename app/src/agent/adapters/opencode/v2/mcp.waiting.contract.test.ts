// 0372 ΔV1 ST-02 — 서버가 답하지 않거나 늦게 답해도 질문과 목록이 묶이지 않는다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 규칙은 0372 plan §5-A다. 몇 초짜리 기다림은 가짜 시계로 보고, 연결은 앱처럼 한 번에 다섯까지만 내보낸다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pause } from './fake-server.testfixture'
import type { OpenCodeFolderMcp } from './mcp'
import { builtin, DIRECTORY, FakeMcpServer, local, type FakeStatus } from './mcp.testfixture'
import { disturb, freeze, pass, within, type Fate } from './virtual-clock.testfixture'

/** 앞의 답 없는 요청을 기다리지 않은 것이 끝나기까지 */
const SOON = 100
/** 다른 대화나 뒤에서 하던 일의 답 없는 요청 뒤에서 질문이 나가기까지. 1초와 그 뒤의 짧은 일이다. */
const TURN = 1_100
/** 질문이 아닌 일이 답을 기다리는 시간. 10초와 그 뒤의 짧은 일이다. */
const LIMIT = 10_100

interface Question {
  from: number
  mentioned: readonly string[]
  /** `보냄` · `돌아옴` */
  end?: string
  took?: number
  excluded?: readonly string[]
  reason?: unknown
  stopped?: number
  stop(): void
}
/** 질문 하나를 보내고 기다리지 않는다. */
function asking(
  mcp: OpenCodeFolderMcp,
  mentioned: readonly string[],
  sent: (question: Question) => void = () => undefined
): Question {
  const control = new AbortController()
  const question: Question = {
    from: Date.now(),
    mentioned,
    stop: () => {
      question.stopped = Date.now()
      control.abort(new Error('멈춤'))
    }
  }
  const end = (how: string, rest: Partial<Question>): void =>
    void Object.assign(question, { end: how, took: Date.now() - question.from, ...rest })
  const dispatch = async (excluded: readonly string[]): Promise<void> => {
    end('보냄', { excluded })
    sent(question)
  }
  mcp.submit(control.signal, dispatch, mentioned).catch((reason) => end('돌아옴', { reason }))
  return question
}
const never = new AbortController().signal

let thaw: () => void
beforeEach(() => {
  thaw = freeze()
  // 시간을 재고 끊는 것도 가짜 시계를 따른다
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    const limit = new AbortController()
    setTimeout(() => limit.abort(new DOMException('제한 시간', 'TimeoutError')), ms)
    return limit.signal
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  thaw()
})

describe('폴더 하나', () => {
  let server: FakeMcpServer
  let mcp: OpenCodeFolderMcp
  let fate: (name: string) => Fate | undefined
  /** 답을 기다리는 요청 */
  let unanswered: () => string[]
  const open = (): void => {
    unanswered = disturb(server as never, (name) => fate(name))
    mcp = server.open()
  }
  const ask = (mentioned: readonly string[] = []): Question => asking(mcp, mentioned)
  /** 그 요청을 `count`번 잃는다. */
  const lose = (request: string, silent: Fate['silent'] = 'lost', count = 1): void => {
    fate = (name) => (name === request && count-- > 0 ? { silent } : undefined)
  }
  beforeEach(() => {
    server = new FakeMcpServer()
    server.global = { docs: local('docs'), notes: local('notes') }
    fate = () => undefined
    open()
  })
  afterEach(async () => {
    mcp.close()
    await pass(1)
    expect(unanswered()).toEqual([])
  })

  /** 답이 오지 않는 요청과, 그 요청을 보내게 하는 일. `left`는 다 맞춘 뒤 서버의 상태다. */
  const CASES: [string, string, { silent?: Fate['silent']; change?: () => void; left?: object }][] =
    [
      ['설정 읽기', 'config.get', {}],
      ['상태 읽기', 'mcp.list', {}],
      ['등록', 'experimental.mcp.add', {}],
      ['받고 답하지 않은 등록', 'experimental.mcp.add', { silent: 'mute' }],
      ['연결', 'experimental.mcp.connect', {}],
      [
        '해제',
        'experimental.mcp.disconnect',
        {
          change: () => (server.choices = { 'mcp:notes': false }),
          left: { docs: 'connected', notes: 'disabled' }
        }
      ],
      [
        '제거',
        'experimental.mcp.remove',
        { change: () => (server.global = { docs: local('docs') }), left: { docs: 'connected' } }
      ]
    ]
  const all = { docs: 'connected', notes: 'connected' }
  /** 연결해 둔 뒤에 바꾼다. 그래야 보내는 요청이 있다. */
  const prepare = async (change?: () => void): Promise<void> => {
    if (!change) return
    ask()
    await pass(SOON)
    change()
  }

  describe.each(CASES)('%s에 답이 없다', (_, request, { silent, change, left = all }) => {
    it('멈추면 바로 돌아오고, 이어서 보낸 질문은 그 답을 기다리지 않는다', async () => {
      await prepare(change)
      lose(request, silent)
      const first = ask()
      await pass(500)
      first.stop()
      await pass(1)
      expect(first.end).toBeDefined()
      const next = ask()
      await pass(SOON)
      expect(next).toMatchObject({ end: '보냄', excluded: [] })
      expect(server.status()).toEqual(left)
    })

    it('멈추지 않아도 다른 대화의 질문은 1초 넘게 늦지 않는다', async () => {
      await prepare(change)
      lose(request, silent)
      const first = ask()
      await pass(500)
      const next = ask()
      await pass(TURN)
      expect(next).toMatchObject({ end: '보냄', excluded: [] })
      expect(server.status()).toEqual(left)
      first.stop()
      await pass(1)
      expect(first.end).toBeDefined()
    })

    it('뒤에서 하던 일이면 10초 안에 그만두고, 그사이의 질문은 1초 넘게 늦지 않는다', async () => {
      await prepare(change)
      lose(request, silent)
      if (change) void mcp.reconcile()
      else mcp.activate()
      const shown = mcp.read(never).then(
        () => undefined,
        () => undefined
      )
      const again = mcp.reconcile()
      await pass(500)
      const next = ask()
      await pass(TURN)
      expect(next).toMatchObject({ end: '보냄', excluded: [] })
      expect(await within(LIMIT, Promise.all([shown, again]))).toBe(true)
      expect(server.status()).toEqual(left)
    })

    it('여섯 번 되풀이돼도 다음 질문은 1초 넘게 늦지 않는다', async () => {
      await prepare(change)
      lose(request, silent, 6)
      for (let round = 0; round < 6; round++) {
        const question = ask()
        await pass(50)
        question.stop()
        await pass(1)
      }
      fate = () => undefined
      const next = ask()
      await pass(TURN)
      expect(next).toMatchObject({ end: '보냄', excluded: [] })
      expect(server.status()).toEqual(left)
    })
  })

  it('앱의 MCP로 가는 통로가 열리지 않아도 멈추면 바로 돌아오고, 다음 질문은 새로 연다', async () => {
    const runtime = builtin('wiki')
    let opened = 0
    mcp.close()
    server.managed = {
      ...runtime,
      acquire: (snapshot) =>
        opened++ ? runtime.acquire(snapshot) : new Promise<never>(() => undefined)
    }
    open()
    const first = ask()
    await pass(500)
    first.stop()
    await pass(1)
    expect(first.end).toBe('돌아옴')
    const next = ask(['wiki'])
    await pass(SOON)
    expect(next).toMatchObject({ end: '보냄', excluded: [] })
    expect(Object.values(server.status())).toEqual(['connected', 'connected', 'connected'])
  })

  it('답하지 않는 MCP가 여덟 개여도 질문과 목록이 나간다. 지정한 것만 끝까지 기다린다', async () => {
    const silent = Promise.withResolvers<FakeStatus>()
    const names = Array.from({ length: 8 }, (_, index) => `s${index}`)
    server.outcome = (name) => (name === 'docs' ? 'connected' : silent.promise)
    server.global = Object.fromEntries([...names, 'docs'].map((name) => [name, local(name)]))
    const first = ask()
    await pass(TURN)
    expect(first).toMatchObject({ end: '보냄', excluded: [] })
    expect(server.status()).toEqual({
      docs: 'connected',
      ...Object.fromEntries(names.map((name) => [name, 'pending']))
    })
    const waiting = ask(['s7'])
    const stopped = ask(['s7'])
    await pass(20_000)
    expect([waiting.end, stopped.end]).toEqual([undefined, undefined])
    stopped.stop()
    const next = ask()
    await pass(SOON)
    expect(stopped.end).toBe('돌아옴')
    expect(next).toMatchObject({ end: '보냄', excluded: [] })
    const items = mcp.read(never)
    expect(await within(SOON, items)).toBe(true)
    expect((await items).filter(({ status }) => status === 'pending')).toHaveLength(8)
    silent.resolve('failed')
    await pass(TURN)
    expect(waiting).toMatchObject({ end: '보냄', excluded: ['s7'] })
  })

  it('끄는 데 오래 걸리면 그 도구를 막고 보낸다. 그사이에 다시 켜면 다 꺼진 뒤에 연결해서 쓴다', async () => {
    ask()
    await pass(SOON)
    // 끄라는 신호를 듣지 않는 프로세스를 서버는 4초 뒤에 끝낸다. 그동안은 연결 중이라고 답한다
    server.before = async (call) => {
      if (call !== 'disconnect docs') return
      server.servers.get('docs')!.status = 'pending'
      await pause(4_000)
    }
    server.choices = { 'mcp:docs': false }
    const off = ask()
    await pass(TURN)
    expect(off).toMatchObject({ end: '보냄', excluded: ['docs'] })
    server.choices = { 'mcp:docs': true }
    const on = ask()
    await pass(TURN)
    expect(on.end).toBeUndefined()
    await pass(4_000)
    expect(on).toMatchObject({ end: '보냄', excluded: [] })
    expect(server.status()).toEqual(all)
  })

  it('연결을 보내자마자 끄면 그 도구를 막고, 연결 중에 끈 것은 지정해도 기다리지 않는다', async () => {
    fate = (name) => (name.endsWith('connect') ? { before: 300 } : undefined)
    server.outcome = () => pause(20_000).then(() => 'connected')
    const first = ask()
    await pass(100)
    first.stop()
    server.choices = { 'mcp:docs': false, 'mcp:notes': false }
    // 서버가 연결을 받았는지 아직 모른다
    const off = ask()
    await pass(SOON)
    expect(off).toMatchObject({ end: '보냄', excluded: ['docs'] })
    await pass(2_000)
    expect(server.status()).toEqual({ docs: 'pending', notes: 'disabled' })
    const mentioned = ask(['docs'])
    await pass(SOON)
    expect(mentioned).toMatchObject({ end: '보냄', excluded: ['docs'] })
    await pass(25_000)
    expect(server.status()).toEqual({ docs: 'disabled', notes: 'disabled' })
  })

  it('연결하는 중에 고친 것을 지정하면 새 정의로 연결한 뒤에 보낸다', async () => {
    server.outcome = () => pause(1_500).then(() => 'connected')
    ask()
    await pass(100)
    server.global = { docs: local('changed') }
    let seen: unknown
    const question = asking(mcp, ['docs'], () => (seen = server.servers.get('docs')))
    await pass(5_000)
    expect(question).toMatchObject({ end: '보냄', excluded: [] })
    expect(seen).toMatchObject({ config: { command: ['changed'] }, status: 'connected' })
  })

  it('먼저 물은 설정의 답이 늦게 와도 나중에 본 것을 되돌리지 않는다', async () => {
    fate = (name) => {
      fate = () => undefined
      return name === 'config.get' ? { after: 800 } : undefined
    }
    const first = ask()
    await pass(100)
    server.global = { docs: local('docs') }
    const next = ask()
    await pass(TURN)
    expect([first.end, next.end]).toEqual(['보냄', '보냄'])
    expect(server.status()).toEqual({ docs: 'connected' })
  })

  it('등록의 답이 없으면 어느 질문도 나가지 않고, 뒤의 질문이 등록을 마치면 앞의 것도 함께 나간다', async () => {
    lose('experimental.mcp.add', 'lost', 2)
    const waiting = [ask()]
    await pass(500)
    waiting.push(ask())
    await pass(5_000)
    expect(waiting.map(({ end }) => end)).toEqual([undefined, undefined])
    waiting.push(ask())
    await pass(TURN)
    expect(waiting).toMatchObject(Array(3).fill({ end: '보냄', excluded: [] }))
    expect(server.status()).toEqual(all)
  })

  it('연결을 서버가 받지 못했으면 지정한 질문이 한 번 더 보낸다', async () => {
    lose('experimental.mcp.connect')
    const question = ask(['docs'])
    await pass(3_000)
    expect(question).toMatchObject({ end: '보냄', excluded: [] })
    expect(server.status()).toEqual(all)
  })
})

/** 시드마다 같은 난수 */
const randoms = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** 질문 · 멈춤 · 켬/끔 · 설정 고치기를 요청의 장애와 섞고, 어긴 규칙을 돌려준다. */
async function shuffle(seed: number): Promise<string[]> {
  const random = randoms(seed)
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]
  const faults: string[] = []
  const names = ['a', 'b', 'c']
  const server = new FakeMcpServer()
  server.global = Object.fromEntries(names.map((name) => [name, local(name)]))
  const isOn = (name: string): boolean =>
    name in server.global && server.choices[`mcp:${name}`] !== false
  let answering = false
  let calm = false
  const unanswered = disturb(server as never, (name) => {
    // 답변 중인 도구를 끊지 않는다
    if (answering && name.endsWith('disconnect')) faults.push('답변하는 동안 해제했다')
    const dice = calm ? 1 : random()
    if (dice < 0.2) return { silent: dice < 0.12 ? 'lost' : 'mute' }
    if (dice < 0.3) return { after: random() * 3_000 }
    return dice < 0.34 ? { error: new Error('거절') } : undefined
  })
  server.before = async (call) => {
    const [kind, name] = call.split(' ')
    if (kind === 'connect' && server.status()[name] === 'connected')
      faults.push(`연결된 ${name}을 다시 연결했다`)
    // 같은 이름의 뒤 요청도 함께 기다린다
    if (!calm && name && kind !== 'connect' && random() < 0.15) await pause(random() * 4_000)
  }
  server.outcome = async () => {
    await pause(calm ? 10 : pick([0, 10, 300, 1_500, 2_500, 6_000]))
    return calm || random() < 0.8 ? 'connected' : 'failed'
  }
  const mcp = server.open()
  mcp.observe(() => answering)
  const changed = new Map<string, number>()
  const change = (name: string, how: () => void): void => {
    how()
    changed.set(name, Date.now())
  }
  const questions: Question[] = []
  const ask = (mentioned: readonly string[] = []): Question => {
    const question = asking(mcp, mentioned, ({ from, excluded }) => {
      for (const [name, status] of Object.entries(server.status())) {
        // 묻는 사이에 바꾼 것은 다음 질문의 것이다
        if ((changed.get(name) ?? -1) >= from || excluded!.includes(name)) continue
        if (!isOn(name) && status === 'connected') faults.push(`끈 ${name}을 막지 않았다`)
        if (isOn(name) && mentioned.includes(name) && status !== 'connected')
          faults.push(`연결하지 못한 ${name}을 막지 않았다`)
      }
    })
    questions.push(question)
    return question
  }
  const stop = async (question: Question): Promise<void> => {
    question.stop()
    await pass(1)
    if (!question.end) faults.push('멈췄는데 돌아오지 않는다')
  }

  for (let step = 0; step < 14; step++) {
    const name = pick(names)
    const waiting = questions.filter(({ end }) => !end)
    const act = pick<() => unknown>([
      () => ask(),
      () => ask(),
      () => ask([name]),
      () => waiting.length && stop(pick(waiting)),
      () => {
        change(name, () => (server.choices = { ...server.choices, [`mcp:${name}`]: !isOn(name) }))
        void mcp.reconcile()
      },
      () => {
        change(name, () => (server.global = { ...server.global, [name]: local(`${name}${step}`) }))
        server.updated(DIRECTORY)
      },
      () => {
        change(name, () => void delete server.global[name])
        server.updated(DIRECTORY)
      },
      () => void (answering = !answering),
      () => mcp.activate(),
      () => void mcp.read(never, random() < 0.3).catch(() => undefined)
    ])
    await act()
    await pass(pick([1, 50, 400, 1_200, 3_000]))
  }

  // 서버가 다시 답한다. 답을 잃은 질문만 멈출 때까지 기다린다
  calm = true
  answering = false
  await pass(12_000)
  for (const question of questions) {
    if (!question.end) await stop(question)
    if (question.end === '돌아옴' && question.stopped === undefined)
      faults.push(`멈추지 않은 질문이 돌아왔다: ${question.reason}`)
  }
  const last = ask()
  await pass(TURN)
  if (!last.end) faults.push('다시 답해도 질문이 묶인다')
  await pass(LIMIT)
  if (!(await within(TURN, mcp.reconcile()))) faults.push('다시 답해도 맞추기가 묶인다')
  await pass(3_000)
  for (const name of names) {
    const { status, config } = server.servers.get(name) ?? {}
    const wanted = isOn(name) ? ['connected', 'failed'] : ['disabled', undefined]
    if (!wanted.includes(status)) faults.push(`${isOn(name) ? '켠' : '끈'} ${name}이 ${status}`)
    const { command } = (server.global[name] ?? config ?? {}) as { command?: string[] }
    if (command?.[0] !== (config as { command?: string[] } | undefined)?.command?.[0])
      faults.push(`${name}의 정의가 옛것이다`)
  }
  mcp.close()
  await pass(1)
  if (unanswered().length) faults.push(`닫은 뒤에 요청이 남는다: ${unanswered()}`)
  return faults
}

it('무엇이 어떤 차례로 겹쳐도 규칙을 지킨다', async () => {
  const broken: string[] = []
  for (let seed = 0; seed < 100; seed++)
    broken.push(...(await shuffle(seed)).map((fault) => `시드 ${seed}: ${fault}`))
  expect(broken).toEqual([])
})

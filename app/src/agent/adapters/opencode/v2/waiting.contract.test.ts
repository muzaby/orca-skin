// 0378 ΔV3 ST-02 — 질문은 서버의 답을 기다린다. 멈추면 바로 풀리고, 다음 질문은 앞의 답 없는 요청에 묶이지 않는다.
// 그동안에도 지시문은 답변마다 있고 쉬면 없다(보호 시험 · 설계 턴 작성, 구현자 수정 불가). 규칙은 0378 plan §5-A다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { acpPromptUnsent } from '../../common/acp-port'
import { OpenCodeAdapter } from './adapter'
import { converse, pause, type Conversation, type Decide } from './conversation.testfixture'
import { FakeOpenCode, refusal, transport, type FakeRun } from './fake-server.testfixture'
import { disturb, freeze, holds, pass, within, type Fate } from './virtual-clock.testfixture'

const RULE = 'SESSION'
/** 멈춘 뒤 남은 것을 다 치우기까지. 5초와 그 사이의 짧은 기다림이다. */
const STOPPED = 5_600
/** 이보다 빨리 닫았으면 남은 것이 없다고 확인하고 닫은 것이다. */
const UNCONFIRMED = 4_900
/** 앞의 질문이 실패해 채널이 닫히면 뒤의 질문을 새 채널로 다시 보낸다. 기다리는 질문 수보다 많으면 되풀이다. */
const RESENDS = 20
/** 서버가 답하면 질문에 답하기까지. 앞의 답 없는 요청을 기다렸으면 이보다 늦다. */
const SOON = 1_000
/** 도는 답변을 멈춘 것을 5초 안에 확인하지 못해 채널을 닫았다. 기다리던 질문은 이 이유로 돌아온다. */
const UNSTOPPED = 'OpenCode가 답변을 멈추지 않았습니다.'

interface Question {
  text: string
  /** 답변 · retry · failed · 되풀이 */
  end?: string
  reason?: string
  /** 걸린 시간 */
  took?: number
  /** 멈춘 뒤 끝나기까지 */
  stopping?: number
  stopped?: number
  resent: number
}
interface Channel {
  c: Conversation
  /** 대화를 열었다. 앞 채널이 남긴 지시문은 대화를 연 채널이 닫기 전에 치운다. */
  opened?: boolean
  /** 질문에 쓸 지시문을 넣었다. 그 뒤로는 쉴 때도 치운다. */
  placed?: boolean
  /** 앱이 닫기 시작했다. */
  retired?: boolean
  /** 요청 하나에 답이 없거나, 거절했거나, 오래 걸렸다. 그때부터 채널이 스스로 닫고 있을 수 있다. */
  hurt?: boolean
  /** 닫기 시작했을 수 있는 때부터 `UNCONFIRMED`가 지났다. */
  slow?: boolean
  ended: boolean
  /** 남은 것이 없다고 확인하고 닫았다. */
  confirmed: boolean
}

/** 채널을 앱처럼 쓴다(`features/sessions/session-runtime.ts`) — 닫힌 채널은 새로 열고, 다시 보내라고 하면 다시 보낸다. */
class App {
  readonly questions: Question[] = []
  readonly channels: Channel[] = []
  /** 닫은 뒤에도 남은 것 */
  readonly leaks: string[] = []
  private readonly adapter: OpenCodeAdapter
  /** 답을 기다리는 요청 */
  private readonly unanswered: () => string[]

  constructor(
    readonly server: FakeOpenCode,
    fate: (name: string) => Fate | undefined,
    private readonly decide: Decide = () => 'allow_once',
    private readonly log: (line: string) => void = () => undefined
  ) {
    this.unanswered = disturb(server, (name) => {
      this.sent(name)
      return fate(name)
    })
    const preferences = { instructions: '', autoApprovePermissions: false }
    this.adapter = new OpenCodeAdapter(server.servers, () => preferences)
  }

  get channel(): Channel | undefined {
    return this.channels.at(-1)
  }

  private open(): Channel {
    const c = converse(
      this.adapter.sendMessage({
        sessionId: [...this.server.sessions.keys()][0] ?? null,
        text: '',
        cwd: '/work',
        env: {},
        extensions: { skills: [], systemPromptParts: { shared: 'SHARED', session: RULE } },
        openOnly: true
      }),
      this.decide
    )
    const channel: Channel = { c, ended: false, confirmed: false }
    void c.ended.then(() => {
      channel.ended = true
      channel.confirmed = !!channel.retired && !channel.slow
      this.log('채널이 닫혔다')
      const requests = this.unanswered()
      if (requests.length) this.leaks.push(`닫은 뒤에 요청이 남는다: ${requests}`)
      const sessions = [...this.server.sessions.values()]
      const left = sessions.some(({ running }) => running) || sessions[0]?.inbox.length
      if (channel.confirmed && (left || this.server.jobs.length))
        this.leaks.push('닫은 뒤에 일이 남는다')
      // 빼는 요청이 실패했으면 다음에 열 때 치운다
      const { opened, confirmed, hurt } = channel
      if (opened && confirmed && !hurt && sessions[0]?.entries.size)
        this.leaks.push('닫은 뒤에 지시문이 남는다')
    })
    this.channels.push(channel)
    return channel
  }

  ask(text: string, extra: object = {}): Question {
    const from = Date.now()
    const question: Question = { text, resent: 0 }
    const end = (how: string, reason?: string): void => {
      Object.assign(question, { end: how, reason, took: Date.now() - from })
      if (question.stopped !== undefined) question.stopping = Date.now() - question.stopped
      this.log(`${text} → ${how} ${reason ?? ''}`)
    }
    const send = async (): Promise<void> => {
      // 앞 채널이 다 닫힌 뒤에 새로 연다
      if (this.channel?.retired) await this.channel.c.ended
      if (question.stopped !== undefined) return end('retry', '채널을 여는 사이에 멈췄다')
      const channel = !this.channel || this.channel.ended ? this.open() : this.channel
      try {
        await channel.c.send(text, extra)
        end('답변')
      } catch (error) {
        const how = acpPromptUnsent(error) ?? 'failed'
        if (how !== 'retry') this.retire(channel)
        if (how !== 'restart' || question.stopped !== undefined)
          return end(how === 'restart' ? 'retry' : how, (error as Error).message)
        question.resent += 1
        if (question.resent > RESENDS) return end('되풀이', (error as Error).message)
        await send()
      }
    }
    this.log(`${text}을(를) 물음`)
    this.questions.push(question)
    void send()
    return question
  }

  /** 도는 답변과 기다리는 질문을 멈춘다. */
  stop(): void {
    this.log('멈춤')
    for (const question of this.questions) if (!question.end) question.stopped ??= Date.now()
    void this.channel?.c.live.interrupt()
  }

  retire(channel = this.channel): void {
    if (!channel || channel.retired) return
    channel.retired = true
    this.closing(channel)
    this.log('채널을 닫는다')
    void channel.c.live.close()
  }

  /** 지금 채널이 요청을 보낸다. */
  private sent(name: string): void {
    const { channel } = this
    if (!channel || !name.includes('instructions.entry')) return
    channel.opened = true
    channel.placed ||= name.endsWith('.put')
  }

  /** 지금 채널의 요청 하나에 장애가 생겼다. */
  hurt(): void {
    const { channel } = this
    if (!channel || channel.hurt) return
    channel.hurt = true
    this.closing(channel)
  }

  private closing(channel: Channel): void {
    void pause(UNCONFIRMED).then(() => (channel.slow = true))
  }

  /** 모든 질문이 끝날 때까지 */
  settled(): Promise<void> {
    return holds(() => this.questions.every(({ end }) => end))
  }

  /** 서버가 다시 답하면 쉬는 대화의 지시문을 마저 치운다. 닫은 채널의 것은 다음에 열 때 치운다. */
  async tidied(): Promise<boolean> {
    await within(60_000, idle(this.server))
    await pass(12_000)
    const { placed, retired, ended } = this.channel!
    return !placed || !!retired || ended || !this.server.session().entries.size
  }
}

/** 모델이 답한 것 */
interface Answer {
  texts: string[]
  /** 대화에 앱의 지시문이 있었는지 */
  ruled: boolean
}
let thaw: () => void
beforeEach(() => void (thaw = freeze()))
afterEach(() => thaw())

const world = (): FakeOpenCode => new FakeOpenCode('/work', { path: '/user/config.json' } as never)
/** 지시문이 있다. 이름이 여럿이면 모두 같은 글이다. */
const ruled = (server: FakeOpenCode, sessionID: string): boolean => {
  const { entries } = server.session(sessionID)
  return entries.size > 0 && [...entries.values()].every((value) => value === RULE)
}
/** 화면이 답변 중이다. */
const running = ({ c }: Channel): boolean =>
  c.lines.filter((line) => /^(running$|idle )/.test(line)).at(-1) === 'running'
/** 서버가 이 대화에서 할 일이 없다. */
const idle = async (server: FakeOpenCode): Promise<void> => {
  const { jobs } = server
  const session = server.session()
  for (let quiet = 0; quiet < 5; quiet += 1) {
    await pause(20)
    if (session.running || session.inbox.length || jobs.length) quiet = -1
  }
}

describe('요청 하나가 늦거나 답이 없다', () => {
  const HANDING = ['session.prompt', 'session.command']
  const ENTRY = 'experimental.session.instructions.entry'
  const CHANGES = [
    ...HANDING,
    `${ENTRY}.put`,
    `${ENTRY}.remove`,
    'session.switchAgent',
    'session.switchModel',
    'session.interrupt',
    'session.inbox.cancel',
    'experimental.job.cancel'
  ]
  const READS = [
    'session.get',
    'agent.list',
    'model.list',
    'model.default',
    'command.list',
    'skill.list',
    'config.get',
    'message.list',
    'permission.list',
    'session.form.list',
    'session.inbox.list',
    'session.active',
    'experimental.job.list',
    `${ENTRY}.list`
  ]
  const COMMAND = ['command.list', 'skill.list', 'session.command']
  type Kind = [name: string, fate: Fate]
  /** 30초 뒤에 처리하고, 30초 뒤에 답한다. */
  const LATE = [...READS, ...CHANGES].map((name): Kind => [name, { before: 30_000, after: 30_000 }])
  /** 끝내 답하지 않는다. `*`는 모든 요청이다. */
  const SILENT = [
    ...['*', ...READS].map((name): Kind => [name, { silent: 'lost' }]),
    ...CHANGES.flatMap((name): Kind[] => [
      [name, { silent: 'lost' }],
      [name, { silent: 'mute' }]
    ])
  ]

  interface Scene {
    app: App
    server: FakeOpenCode
    /** 첫째 답변을 마친다. */
    finish(): void
    /** 이제부터 그 요청이 늦거나 답이 없다. */
    begin(): void
  }
  const STOPPING = '앞 답변을 멈췄을 때'
  /** 장애가 시작하는 때와, 그때 반드시 걸려야 하는 요청 */
  const MOMENTS: [string, string[], (at: Scene) => Promise<unknown>][] = [
    [
      '쉬고 있을 때',
      ['session.get', 'config.get', `${ENTRY}.put`, ...HANDING],
      async ({ finish, begin }) => {
        finish()
        await pass(3_000)
        begin()
      }
    ],
    [
      '쉬다가 정책이 풀렸을 때',
      ['config.get'],
      async ({ server, finish, begin }) => {
        finish()
        await pass(3_000)
        begin()
        server.release()
        // 첫 확인이 답을 기다리는 사이에 설정을 잇달아 고치고 되돌렸다
        for (let edit = 0; edit < 5; edit += 1) {
          await pass(4)
          server.emit('config.updated', {})
        }
        server.documents = server.deny()
      }
    ],
    [
      '앞 답변이 막 끝났을 때',
      [`${ENTRY}.remove`, `${ENTRY}.put`, 'experimental.job.list', 'session.active'],
      async ({ finish, begin }) => {
        begin()
        finish()
        await pass(100)
      }
    ],
    [
      STOPPING,
      ['session.active', 'session.interrupt'],
      async ({ app, begin }) => {
        begin()
        app.stop()
        await pass(5)
      }
    ],
    [
      '놓친 이벤트를 다시 읽을 때',
      ['session.inbox.list', 'message.list', 'permission.list', 'session.form.list'],
      async ({ server, finish, begin }) => {
        finish()
        await pass(3_000)
        begin()
        server.disconnect()
        server.reconnect()
        await pass(5)
      }
    ],
    [
      '비정상 종료한 대화를 열 때',
      [
        `${ENTRY}.list`,
        'session.inbox.list',
        'session.inbox.cancel',
        'session.interrupt',
        'experimental.job.cancel'
      ],
      async ({ app, server, finish, begin }) => {
        finish()
        await pass(3_000)
        app.retire()
        await within(10_000, app.channel!.c.ended)
        // 앞의 앱이 남긴 지시문 · 입력 · 답변 · 백그라운드 명령
        const session = server.session()
        session.entries.set('orcinus-orca', '옛 지시문')
        session.inbox.push({ id: '남음', type: 'user', payload: { text: '' }, delivery: 'queue' })
        const running = (session.running = new AbortController())
        running.signal.addEventListener('abort', () => void (session.running = undefined))
        const job = { id: 'sh', kind: 'shell', sessionID: session.id, status: 'running' } as const
        server.jobs.push(job)
        begin()
      }
    ]
  ]

  describe.each(MOMENTS)('%s', (moment, wanted, start) => {
    it.each([
      ['늦게 답해도 실패하지 않고 기다려서 답한다', LATE, false],
      ['끝내 답이 없어 멈추면 바로 풀린다', SILENT, true]
    ])('%s. 다음 질문은 그 요청에 묶이지 않는다', async (_how, kinds, stops) => {
      const broken: string[] = []
      const met = new Set<string>()
      for (const [name, fate] of kinds) {
        const server = world()
        let troubled = false
        const sent: string[] = []
        const finished = Promise.withResolvers<void>()
        const answers: Answer[] = []
        server.reply = async (run) => {
          answers.push({ texts: run.texts, ruled: ruled(server, run.sessionID) })
          if (run.texts.includes('첫째')) await run.until(finished.promise)
          run.text('답')
        }
        const app = new App(server, (it) => {
          sent.push(it)
          if (!troubled || (name !== '*' && it !== name)) return undefined
          met.add(it)
          return fate
        })
        const fail = (what: string): void =>
          void broken.push(`${name}(${fate.silent ?? '늦음'}) ${what}`)
        app.ask('첫째')
        await within(
          5_000,
          holds(() => answers.length)
        )
        await start({
          app,
          server,
          finish: () => finished.resolve(),
          begin: () => {
            troubled = true
            sent.length = 0
          }
        })
        const second = app.ask(COMMAND.includes(name) ? '/hey 둘째' : '둘째')
        await pass(200)
        const handed = sent.some((it) => HANDING.includes(it))
        /** 멈춘 것을 확인하지 못했으면 채널을 닫는다. 서버가 받았는지 모르는 질문도 그렇다. */
        const unstopped = moment === STOPPING || (stops && handed)
        if (stops) {
          // 앞의 요청에는 끝내 답이 없다. 그 뒤에 보낸 것에는 답한다
          troubled = false
          if (!second.end) app.stop()
          // 사람이 다음 질문을 친다. 대화를 열기 전에 멈췄으면 그사이에 채널이 닫힌다
          await pass(20)
        } else {
          if (!(await within(900_000, app.settled()))) fail('질문이 끝나지 않는다')
          troubled = false
          if (second.end !== '답변' && !(unstopped && second.reason === UNSTOPPED))
            fail(`늦게 답한 질문: ${second.end} ${second.reason}`)
        }
        const third = app.ask('셋째')
        if (!(await within(25_000, app.settled()))) fail('질문이 끝나지 않는다')
        // 아직 넘기지 않은 질문은 바로 돌아온다
        if (second.stopping! > (handed ? STOPPED : 0))
          fail(`멈춘 질문이 ${second.stopping} ms 뒤에 끝난다`)
        const closed = unstopped && third.reason === UNSTOPPED
        const next = closed ? app.ask('넷째') : third
        await within(25_000, app.settled())
        if (next.end !== '답변')
          fail(`다음 질문: ${next.end ?? '끝나지 않음'} ${next.reason ?? ''}`)
        // 멈추지 못해 채널을 닫는 동안 물은 질문은 새 채널을 기다린다
        if (next.took! > SOON + (unstopped ? STOPPED : 0))
          fail(`다음 질문에 ${next.took} ms 뒤에 답한다`)
        if (third.resent > 1) fail('다음 질문을 되풀이해 보낸다')
        if (!(await app.tidied())) fail('쉬는 대화에 지시문이 남는다')
        if (!(await within(10_000, idle(server)))) fail('서버가 쉬지 않는다')
        await pass(7_000)
        if (server.session().entries.size) fail('지시문이 남는다')
        for (const { texts, ruled } of answers) if (!ruled) fail(`지시문 없이 답한다: ${texts}`)
        const answered = answers.some(({ texts }) => texts.some((text) => text.includes('둘째')))
        if (second.end === 'retry' && answered) fail('돌려준 질문에 답한다')
        for (const leak of app.leaks) fail(leak)
        server.crash()
        await pass(100)
      }
      expect(broken).toEqual([])
      expect([...met]).toEqual(expect.arrayContaining(wanted))
    })
  })

  it('답이 없는 일이 여섯 번 이어져도 처음과 같고, 다음 질문에 답한다. 닫으면 남는 요청이 없다', async () => {
    const broken: string[] = []
    const kinds: Kind[] = [
      ...SILENT,
      ['permission.reply', { silent: 'lost' }],
      ['permission.reply', { silent: 'mute' }]
    ]
    for (const [name, fate] of kinds) {
      const server = world()
      let troubled = false
      server.reply = async (run) => {
        const tool = run.tool('shell', { command: 'x' })
        tool.end(await run.ask('shell', tool.id))
        run.text('답')
      }
      const app = new App(server, (it) =>
        troubled && (name === '*' || it === name) ? fate : undefined
      )
      app.ask('첫째')
      await within(5_000, app.settled())
      const ends = new Set<string>()
      for (let round = 1; round <= 6; round += 1) {
        await pass(1_000)
        troubled = true
        // 질문 하나에 정책 확인과 다시 읽기를 겹친다
        server.emit('config.updated', {})
        server.disconnect()
        server.reconnect()
        const question = app.ask(`${COMMAND.includes(name) ? '/hey ' : ''}질문${round}`)
        await pass(300)
        troubled = false
        if (!question.end || running(app.channel!)) app.stop()
        await within(10_000, app.settled())
        ends.add(`${question.end} ${question.reason ?? ''}`)
      }
      await pass(1_000)
      const last = app.ask('끝')
      await within(20_000, app.settled())
      const found = [...app.leaks]
      if (ends.size > 1) found.push(`갈수록 다르다: ${[...ends].join(' · ')}`)
      if (last.end !== '답변' || last.took! > SOON) found.push(`끝 ${last.end} ${last.took}`)
      app.retire()
      if (!(await within(10_000, app.channel!.c.ended))) found.push('채널이 닫히지 않는다')
      found.push(...app.leaks)
      broken.push(...new Set(found.map((what) => `${name}(${fate.silent}) ${what}`)))
      server.crash()
      await pass(100)
    }
    expect(broken).toEqual([])
  })
})

describe('서버가 기다리는 승인 요청을 놓치지 않는다', () => {
  interface Scene {
    app: App
    server: FakeOpenCode
    /** 첫 답변을 마친다. */
    finish(): void
    /** 백그라운드 명령의 결과가 와서 서버가 스스로 답한다. 그 답변은 승인을 묻는다. */
    result(): void
  }
  /** `play`가 기다리는 사이를 1 ms씩 옮겨 가며, 답변이 승인을 기다린 채 멎는 때를 찾는다. */
  const stuck = async (
    play: (at: Scene, delay: number) => Promise<unknown>,
    fate: (name: string) => Fate | undefined = () => undefined
  ): Promise<number[]> => {
    const found: number[] = []
    for (let delay = 0; delay <= 80; delay += 1) {
      const server = world()
      const finished = Promise.withResolvers<void>()
      server.reply = async (run) => {
        if (run.texts.includes('첫째')) return run.until(finished.promise)
        const tool = run.tool('shell', { command: 'x' })
        tool.end(await run.ask('shell', tool.id))
      }
      // 사용자는 조금 뒤에 답한다
      const app = new App(server, fate, async () => {
        await pause(100)
        return 'allow_once'
      })
      app.ask('첫째')
      await pass(200)
      const result = (): void =>
        server.synthetic(server.session().id, '결과', { shellID: 'sh', state: 'completed' })
      await play({ app, server, finish: finished.resolve, result }, delay)
      await pass(1_000)
      if (server.session().running) found.push(delay)
      server.crash()
      await pass(100)
    }
    return found
  }

  it('멈추는 사이 언제 결과가 와도, 그 답변은 멈추거나 승인을 받고 끝난다', async () => {
    const found = await stuck(async ({ app, result }, delay) => {
      app.stop()
      await pass(delay)
      result()
    })
    expect(found).toEqual([])
  })

  it('놓친 이벤트를 다시 읽는 사이 언제 다음 답변이 물어도, 그 답변은 승인을 받고 끝난다', async () => {
    const found = await stuck(
      async ({ server, finish, result }, delay) => {
        server.disconnect()
        server.reconnect()
        await pass(delay)
        finish()
        await pass(1)
        result()
      },
      (name) => (name.endsWith('.list') ? { before: 20 } : undefined)
    )
    expect(found).toEqual([])
  })
})

describe('일이 겹친다', () => {
  /** 씨앗이 같으면 늘 같은 수를 낸다. */
  const random = (seed: number): (() => number) => {
    let state = Math.imul(seed, 7919)
    return () => {
      state = (state + 0x6d2b79f5) | 0
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
    }
  }
  const TROUBLED = [
    '*',
    'session.get',
    'config.get',
    'session.prompt',
    'session.command',
    'session.inbox.list',
    'session.inbox.cancel',
    'message.list',
    'permission.list',
    'permission.reply',
    'session.form.list',
    'session.active',
    'session.interrupt',
    'experimental.job.list',
    'experimental.job.cancel',
    'experimental.session.instructions.entry.put',
    'experimental.session.instructions.entry.remove',
    'experimental.session.instructions.entry.list',
    'command.list'
  ]
  /** 5초 넘게 늦으면 선언한 경계다. 멈추지 못해 채널을 닫은 뒤에 서버가 처리하면 다음 답변을 건드린다. */
  const LASTING = /^\*$|prompt|command$|interrupt|entry\.(put|remove)/
  /** 섞는 일 */
  const DEEDS = [
    'cut',
    'stop',
    'policy',
    'close',
    'prelude',
    'command',
    'lost',
    'mute',
    'stall',
    'error',
    'job',
    'child',
    'approval',
    'impatient'
  ] as const

  /** 한 대화에 아홉 가지 일을 겹치고 지켜지지 않은 것을 돌려준다. */
  async function mix(seed: number, log: string[]): Promise<string[]> {
    const roll = random(seed)
    const began = Date.now()
    const say = (line: string): void => void log.push(`${Date.now() - began} ${line}`)
    /** 씨앗마다 섞는 것이 다르다. 모두 섞으면 하나가 다른 것을 가린다. */
    const mixed = new Set(DEEDS.filter(() => roll() < 0.6))
    const chance = (deed: (typeof DEEDS)[number], of: number): boolean =>
      mixed.has(deed) && roll() < of
    const pick = <T>(from: readonly T[]): T => from[Math.floor(roll() * from.length)]
    const server = world()

    // ── 서버: 요청마다 조금씩 늦고, 가끔 한 요청이 답하지 않거나 거절한다
    let trouble: { name: string; kind: string; over: Promise<void>; once: boolean } | undefined
    let over = Promise.resolve()
    let unanswered = false
    let healed = false
    /** 승인한 답을 서버가 받지 못했다. 그 작업은 사용자가 멈추거나 닫아야 끝난다. */
    let unreplied = false
    const handing = (name: string): boolean => /prompt|command$/.test(name)
    const order = (name: string): Fate | undefined => {
      let fate: Fate | undefined
      if (healed) return undefined
      if (trouble && (trouble.name === '*' || trouble.name === name)) {
        const { kind, over, once } = trouble
        if (once) trouble = undefined
        if (kind === 'stall') fate = { before: over }
        else if (kind === 'error') {
          const error = roll() < 0.5 ? transport() : refusal('UnknownError')
          fate = { before: roll() * 5, error }
        } else fate = { before: roll() * 5, silent: kind as 'lost' | 'mute' }
        unanswered ||= !!fate.silent
        unreplied ||= !!fate.silent && name === 'permission.reply'
        app.hurt()
      } else {
        const dice = roll()
        if (dice < 0.35) fate = { before: roll() * 8 }
        else if (dice < 0.5) fate = { after: roll() * 8 }
        // 넘기는 중에 멈추고 닫는 일이 자주 생기게 한다
        else if (dice < (handing(name) ? 0.8 : 0.55))
          fate = { before: roll() * 200, after: roll() * 50 }
      }
      say(`  ${name} ${JSON.stringify(fate) ?? ''}`)
      return fate
    }

    // ── 모델: 명령이나 하위 작업을 띄우고, 승인을 묻고, 조금 뒤에 끝난다
    const answers: Answer[] = []
    let count = 0
    /** 백그라운드 명령이 끝나고, 결과는 조금 뒤에 온다. */
    const endJob = async (id: string): Promise<void> => {
      await pause(roll() * 120)
      const job = server.jobs.find((it) => it.id === id)
      if (!job) return
      job.status = 'completed'
      server.emit('experimental.job.updated', { info: { ...job } })
      await pause(roll() * 30)
      if (!server.jobs.includes(job)) return
      server.synthetic(job.sessionID, `결과 ${id}`, { shellID: id, state: 'completed' })
      server.jobs.splice(server.jobs.indexOf(job), 1)
    }
    server.reply = async (run: FakeRun) => {
      const main = run.sessionID === [...server.sessions.keys()][0]
      say(`모델 ${main ? '' : '(하위) '}${run.texts} 지시문 ${ruled(server, run.sessionID)}`)
      if (main) answers.push({ texts: run.texts, ruled: ruled(server, run.sessionID) })
      if (app.channel!.ended && app.channel!.confirmed) app.leaks.push('닫은 뒤에 답한다')
      if (!healed && main && chance('job', 0.35)) {
        run.background(`명령${(count += 1)}`)
        void endJob(`명령${count}`)
      }
      if (!healed && main && chance('child', 0.25)) run.delegate(`하위${(count += 1)}`)
      if (!healed && chance('approval', 0.3)) {
        const tool = run.tool('shell', { command: 'x' })
        tool.end(await run.ask('shell', tool.id))
      }
      await run.until(pause(roll() * (roll() < 0.6 ? 20 : 300)))
      run.text('답')
    }

    // ── 앱: 묻고, 멈추고, 닫는다
    const app = new App(
      server,
      order,
      async () => {
        await pause(roll() * 10)
        return roll() < 0.35 ? 'reject_once' : 'allow_once'
      },
      say
    )
    app.ask('처음')
    await within(30_000, app.settled())
    const grouped = new Set<Question>()
    /** 물은 지 3초가 지났다. 성급한 사용자는 답이 없으면 멈춘다. */
    const late = new Set<Question>()
    const ask = (text: string, extra?: object): Question => {
      const question = app.ask(text, extra)
      void pause(3_000).then(() => late.add(question))
      return question
    }
    for (let turn = 1; turn <= 9; turn += 1) {
      /** 절반은 막 보낸 질문을 멈추거나 닫는다. */
      const hurry = async (): Promise<void> => {
        if (roll() < 0.5) return
        ask(`막${turn}.`)
        await pass(roll() * 40)
      }
      const dice = roll()
      if (dice < 0.1 && mixed.has('cut')) {
        say('연결이 끊겼다')
        server.disconnect()
        void pause(roll() * 30).then(() => server.reconnect())
      } else if (dice < 0.2 && mixed.has('stop')) {
        await hurry()
        app.stop()
      } else if (dice < 0.3 && mixed.has('policy')) {
        say('정책이 풀렸다')
        server.release()
        void pause(roll() * (roll() < 0.5 ? 20 : 400)).then(() => {
          server.documents = server.deny()
          server.emit('config.updated', {})
        })
      } else if (
        dice < 0.45 &&
        ['lost', 'mute', 'stall', 'error'].some((it) => mixed.has(it as 'lost'))
      ) {
        const kind = pick(
          (['lost', 'mute', 'stall', 'error'] as const).filter((it) => mixed.has(it))
        )
        const name = pick(TROUBLED)
        const longest = LASTING.test(name) ? 4_500 : 40_000
        const length = roll() * (kind !== 'stall' ? 2_000 : roll() < 0.6 ? 400 : longest)
        const begun = { name, kind, over: pause(length), once: roll() < 0.5 }
        say(`장애 ${name} ${kind} ${length}`)
        trouble = begun
        over = begun.over
        void over.then(() => {
          if (trouble === begun) trouble = undefined
        })
      } else if (dice < 0.5 && mixed.has('close')) {
        await hurry()
        for (const question of app.questions) if (!question.end) question.stopped ??= Date.now()
        app.retire()
      } else if (dice < 0.6 && mixed.has('prelude')) {
        grouped.add(ask(`앞${turn}.`, { _meta: { 'com.orcinus-orca/prelude': true } }))
        grouped.add(ask(`뒤${turn}.`))
      } else ask(`${dice < 0.7 && mixed.has('command') ? '/hey ' : ''}질문${turn}.`)
      const gap = roll()
      await pass(roll() * (gap < 0.5 ? 15 : gap < 0.9 ? 150 : 8_000))
      const tired = app.questions.some((question) => !question.end && late.has(question))
      if (tired && mixed.has('impatient')) app.stop()
    }

    // ── 장애가 끝난 뒤
    const broken = app.leaks
    await within(45_000, over)
    healed = true
    say('장애가 끝났다')
    server.documents = server.deny()
    server.emit('config.updated', {})
    server.reconnect()
    // 답이 없는 요청은 사용자가 멈출 때까지 기다린다. 놓친 이벤트를 다시 읽는 답을 잃었으면 화면이 그 앞에 멎어 있다
    const stuck = !(await within(45_000, app.settled())) || running(app.channel!)
    if (unanswered && (stuck || mixed.has('cut'))) app.stop()
    if (!(await within(12_000, app.settled()))) broken.push('질문이 끝나지 않는다')
    if (unreplied) app.retire()
    if (!(await app.tidied())) broken.push('쉬는 대화에 지시문이 남는다')
    const last = app.ask('끝.')
    await within(45_000, app.settled())
    const again = last.end === '답변' ? last : app.ask('다시.')
    await within(45_000, app.settled())
    if (again.end !== '답변') broken.push(`다음 질문: ${last.end} · ${again.end}`)
    if (!(await within(60_000, idle(server)))) broken.push('서버가 쉬지 않는다')
    await pass(8_000)
    if (server.session().entries.size) broken.push('지시문이 남는다')
    for (const { texts, ruled } of answers) if (!ruled) broken.push(`지시문 없이 답한다: ${texts}`)
    const shown = app.channels.flatMap(({ c }) => c.lines)
    for (const question of app.questions) {
      const { text, end, stopping = 0 } = question
      const key = text.replace('/hey ', '')
      const asked = answers.filter(({ texts }) => texts.some((it) => it.includes(key))).length
      const seen = shown.filter((line) => line.startsWith('user ') && line.includes(text)).length
      if (stopping > STOPPED) broken.push(`${text} 멈춘 뒤 ${stopping} ms`)
      if (end === '되풀이') broken.push(`${text} 되풀이해 보낸다`)
      if (end === '답변' && (asked !== 1 || seen !== 1))
        broken.push(`${text} 모델 ${asked}번 · 화면 ${seen}번`)
      // 묶음은 앞 입력만 들어간 채 돌아올 수 있다(0371의 경계)
      if (end === 'retry' && asked && !grouped.has(question)) broken.push(`${text} 돌려주고 답한다`)
    }
    if (running(app.channel!)) broken.push('화면이 답변 중으로 남는다')
    app.retire()
    const closed = holds(() => app.channels.every(({ ended }) => ended))
    if (!(await within(20_000, closed))) broken.push('채널이 닫히지 않는다')
    server.crash()
    await pass(100)
    return broken
  }

  it.each([0, 1, 2])(
    '늦음 · 무응답 · 끊김 · 멈춤 · 정책 · 작업을 섞어도 질문은 끝나고, 지시문은 답변마다 있고 쉬면 없다 (%i)',
    async (part) => {
      const broken: string[] = []
      let first: string[] | undefined
      for (let seed = part * 100 + 1; seed <= (part + 1) * 100; seed += 1) {
        const log: string[] = []
        const found = await mix(seed, log)
        if (!found.length) continue
        broken.push(`씨앗 ${seed}: ${found.join(' · ')}`)
        first ??= log
      }
      expect(broken, `처음 실패한 씨앗의 기록\n${first?.join('\n')}`).toEqual([])
    }
  )
})

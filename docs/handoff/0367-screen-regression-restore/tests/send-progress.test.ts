// 0367 IT-01 · AR-01 — 에이전트 호스트가 실제로 내는 이벤트 차례에서 진행 표시가 한 번 켜지고 한 번 꺼진다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// 화면 store 의 보내기 → 실제 `chat:send` 핸들러 · 점유 · 턴 조정자 · 처리기 · 발행기 → 화면 store 의 수신. 하네스는 대본이다.
// - 답변이 끝나면: 보낸 순간 켜지고 끝 갱신 하나에 꺼진다. 그 사이 깜빡이지 않는다.
// - 답변이 시작하지 못하면: 채널이 아무 말 없이 닫혀도, 열리지 못해도 표시가 남지 않고 다음 새 대화를 막지 않는다.
// - 멈춘 뒤: 표시가 남지 않고, 다시 보낸 답변의 표시는 앞 답변의 늦은 끝에 꺼지지 않는다.
// - 세션 id 전에 멈춘 새 대화(ΔV1): 첫 보내기가 끝날 때까지 또 보내지 않고, 답변과 다음 메시지가 한 대화에 차례로 선다.

import { afterEach, describe, expect, it, vi } from 'vitest'

const sink = vi.hoisted(() => ({ receive: undefined as undefined | ((event: unknown) => void) }))
vi.mock('../../src/node/infra/ipc/send', () => ({
  broadcastBackgroundEvent: vi.fn(),
  sendChatEvent: (_owner: unknown, event: unknown) => sink.receive!(event)
}))
vi.mock('../../src/agent/infra/git/probe', async (original) => ({
  ...(await original<typeof import('../../src/agent/infra/git/probe')>()),
  probeRepo: vi.fn(async () => ({ kind: 'not-repo' as const }))
}))
vi.mock('../../src/node/features/chat/attachments', () => ({
  normalizeAttachments: async () => ({ attachmentTexts: [], attachmentImages: [] })
}))
vi.mock('../../src/node/infra/config/temp-path', () => ({
  prepareTemporaryFilesPath: async () => '/tmp/orcinus-orca'
}))

import { openDesk, type Desk, type DeskPrompt, type DeskScript } from './send-progress.testfixture'

let desk: Desk | undefined
afterEach(() => {
  desk?.dispose()
  desk = undefined
  vi.restoreAllMocks()
})

const start = (...scripts: Array<DeskScript | Error>): Desk =>
  (desk = openDesk({
    connect: (receive) => {
      sink.receive = receive
    },
    scripts
  }))
const answer = (prompt: DeskPrompt): void => {
  prompt.insert()
  prompt.running()
  prompt.text('답')
  prompt.idle('end_turn')
}
/** 진행 표시가 바뀐 자리만 — 무엇에 켜지고 무엇에 꺼졌는가. */
const changes = (steps: Desk['steps']): string[] =>
  steps
    .filter((step, index) => step.progress !== (steps[index - 1]?.progress ?? false))
    .map((step) => `${step.progress ? '켬' : '끔'} ${step.what}`)
const last = (d: Desk): Desk['steps'][number] => d.steps.at(-1)!

const ANSWERED = ['켬 보냄', '끔 session.state idle end_turn']

describe('0367 IT-01 답변이 끝나는 길', () => {
  it('보낼 때마다 보낸 순간 켜지고 끝 갱신에 꺼진다', async () => {
    const d = start(answer, answer)
    d.send('하나')
    await d.quiet()
    d.send('둘')
    await d.quiet()
    expect(changes(d.steps)).toEqual([...ANSWERED, ...ANSWERED])
  })

  it('새 대화도 같다 — 세션 id 가 오면 다음 새 대화를 막지 않는다', async () => {
    const d = start((prompt) => {
      prompt.name('n1')
      answer(prompt)
    })
    d.newChat()
    d.send('하나')
    expect(last(d).holdsNewChat).toBe(true)
    await d.quiet()
    expect(changes(d.steps)).toEqual(ANSWERED)
    expect(d.steps.find((step) => step.what.startsWith('session.info'))!.holdsNewChat).toBe(false)
  })

  it('답변 중에 이어 보낸 메시지의 답변까지 모두 끝나면 꺼져 있다', async () => {
    const second = Promise.withResolvers<void>()
    const d = start(async (prompt) => {
      prompt.insert()
      prompt.running()
      await second.promise
      prompt.text('답')
      prompt.idle('end_turn')
    }, answer)
    d.send('하나')
    await d.until('session.state running')
    d.send('둘')
    second.resolve()
    await d.quiet()
    const answers = d.steps.filter((step) => step.what.endsWith('agent_message_chunk'))
    expect(answers.map((step) => step.progress)).toEqual([true, true])
    expect(changes(d.steps).at(-1)).toBe('끔 session.state idle end_turn')
    expect(last(d).progress).toBe(false)
  })
})

describe('0367 IT-01 답변이 시작하지 못하는 길', () => {
  it.each<[string, boolean, DeskScript]>([
    ['저장된 대화', false, (prompt) => prompt.hangUp()],
    ['새 대화', true, (prompt) => prompt.hangUp()],
    [
      '세션 id 를 받은 새 대화',
      true,
      (prompt) => {
        prompt.name('n1')
        prompt.insert()
        prompt.hangUp()
      }
    ]
  ])('채널이 아무 말 없이 닫히면 점유가 풀릴 때 꺼진다 — %s', async (_what, fresh, script) => {
    const d = start(script)
    if (fresh) d.newChat()
    d.send('하나')
    await d.quiet()
    expect(changes(d.steps)).toEqual(['켬 보냄', '끔 session.activity idle/idle'])
    expect(last(d).holdsNewChat).toBe(false)
  })

  it.each([
    ['저장된 대화', false],
    ['새 대화', true]
  ])(
    '채널을 열지 못하면 오류와 함께 꺼지고 메시지는 입력창으로 돌아간다 — %s',
    async (_what, fresh) => {
      const d = start(new Error('열지 못했다'))
      if (fresh) d.newChat()
      d.send('하나')
      await d.quiet()
      expect(changes(d.steps)).toEqual(['켬 보냄', '끔 session.state error'])
      expect(d.session().error?.message).toContain('열지 못했다')
      expect(d.session().messages).toEqual([])
      expect(last(d).holdsNewChat).toBe(false)
    }
  )
})

describe('0367 IT-01 멈춘 뒤', () => {
  it('준비 중에 멈추면 멈춘 순간 꺼진 채로 남는다', async () => {
    const d = start(answer)
    d.send('하나')
    await d.until('session.activity preparing')
    d.stop()
    await d.quiet()
    expect(changes(d.steps)).toEqual(['켬 보냄', '끔 중단'])
  })

  it('답변 중에 멈추고 바로 다시 보내도 표시가 남지 않는다', async () => {
    const d = start(async (prompt) => {
      prompt.insert()
      prompt.running()
      prompt.text('답')
      await prompt.cancelled
      prompt.idle('cancelled')
    }, answer)
    d.send('하나')
    await d.until('session.state running')
    d.stop()
    expect(last(d)).toMatchObject({ what: '중단', progress: false })
    d.send('둘')
    expect(last(d)).toMatchObject({ what: '보냄', progress: true })
    await d.quiet()
    expect(last(d).progress).toBe(false)
  })

  it('멈춘 답변의 끝이 다음 답변에 실려 와도 다시 보낸 표시는 제 끝에서만 꺼진다', async () => {
    const late = Promise.withResolvers<void>()
    const d = start(async (prompt) => {
      prompt.insert()
      await prompt.cancelled
      prompt.running()
      await late.promise
      prompt.idle('cancelled')
    }, answer)
    d.send('하나')
    await d.until('session.message')
    d.stop()
    await d.quiet()
    expect(last(d).progress).toBe(false)

    const from = d.steps.length
    late.resolve()
    d.send('둘')
    await d.quiet()
    const second = d.steps.slice(from)
    expect(second.map((step) => step.what)).toContain('session.state idle cancelled')
    expect(changes(second)).toEqual(ANSWERED)
  })
})

describe('0367 IT-01 세션 id 전에 멈춘 새 대화', () => {
  /** 보고 있는 대화의 글 — 누가 무엇을 말했는가. 정식 버블이 되지 않은 글은 `보류` 다. */
  const said = (d: Desk): string[] =>
    d.session().messages.map((message) => {
      const text = message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('')
      return `${message.role === 'user' ? '나' : '답변'}: ${text}${message.pending ? ' (보류)' : ''}`
    })
  /** 첫 메시지가 하네스에 넘어간 뒤 세션 id 를 받기 전에 멈추고, 다시 보내 본다. */
  const stopEarly = async (d: Desk): Promise<void> => {
    d.newChat()
    d.send('하나')
    await d.until('prompt.queued')
    d.stop()
    expect(() => d.send('둘')).toThrow('보내기를 거부했다')
    expect(last(d)).toMatchObject({ what: '중단', progress: false, holdsNewChat: true })
  }
  const TALK = ['나: 하나', '답변: 답', '나: 둘', '답변: 답']

  it('첫 답변이 그 대화에 서고, 다음 메시지가 같은 대화에서 이어진다', async () => {
    const opened = Promise.withResolvers<void>()
    const d = start(async (prompt) => {
      await opened.promise
      prompt.name('n1')
      answer(prompt)
    }, answer)
    await stopEarly(d)
    opened.resolve()
    await d.quiet()
    expect(said(d)).toEqual(TALK.slice(0, 2))
    expect(last(d)).toMatchObject({ progress: false, holdsNewChat: false })
    d.send('둘')
    await d.quiet()
    expect(d.session().sessionId).toBe('n1')
    expect(said(d)).toEqual(TALK)
    expect(changes(d.steps)).toEqual([
      '켬 보냄',
      '끔 중단',
      '켬 session.info session_info_update',
      '끔 session.state idle end_turn',
      ...ANSWERED
    ])
  })

  it('세션 id 를 받고 답변이 시작되기 전에 보낸 메시지는 첫 답변 뒤에 선다', async () => {
    const opened = Promise.withResolvers<void>()
    const started = Promise.withResolvers<void>()
    const d = start(async (prompt) => {
      await opened.promise
      prompt.name('n1')
      await started.promise
      answer(prompt)
    }, answer)
    await stopEarly(d)
    opened.resolve()
    await d.until('session.info')
    d.send('둘')
    started.resolve()
    await d.quiet()
    expect(said(d)).toEqual(TALK)
    expect(last(d).progress).toBe(false)
  })

  it('첫 채널이 아무 말 없이 닫히면 같은 초안에서 다시 보내 답을 받는다', async () => {
    const closed = Promise.withResolvers<void>()
    const d = start(
      async (prompt) => {
        await closed.promise
        prompt.hangUp()
      },
      (prompt) => {
        prompt.name('n1')
        answer(prompt)
      },
      answer
    )
    await stopEarly(d)
    closed.resolve()
    await d.quiet()
    expect(last(d)).toMatchObject({ progress: false, holdsNewChat: false })
    d.send('둘')
    await d.quiet()
    expect(d.session().sessionId).toBe('n1')
    expect(said(d)).toContain('나: 둘')
    expect(said(d).at(-1)).toContain('답변: 답')
    expect(last(d)).toMatchObject({ progress: false, holdsNewChat: false })
  })
})

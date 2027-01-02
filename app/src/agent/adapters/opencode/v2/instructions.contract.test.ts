// 0378 ST-01 — 앱의 지시문은 서버가 이 대화에서 이어 갈 일이 없을 때까지 있다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 실제 CLI에서는 가끔 나오는 순서를, 실측한 규칙을 흉내 내는 서버로 늘 만든다(규칙과 실측은 0378 plan §8).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OpenCodeAdapter } from './adapter'
import { converse, pause, until, type Conversation } from './conversation.testfixture'
import { FakeOpenCode, type FakeJob, type FakeRun } from './fake-server.testfixture'

const RULE = 'SESSION'
let server: FakeOpenCode
let adapter: OpenCodeAdapter
/** 답변마다 받은 글과, 그때 대화에 있던 지시문 */
let answers: [string, string][]
let reply: (run: FakeRun) => Promise<void> | void
beforeEach(() => {
  server = new FakeOpenCode()
  // 서버는 입력을 바로 답변에 넣지 않는다. 그 사이에 뺀 지시문은 답변에 없다
  server.before = slow
  answers = []
  reply = (run) => run.text('ok')
  server.reply = (run) => {
    answers.push([run.texts.join(' '), rule(run.sessionID)])
    return reply(run)
  }
  adapter = new OpenCodeAdapter(server.servers, () => ({
    instructions: '',
    autoApprovePermissions: true
  }))
})
afterEach(async () => {
  vi.restoreAllMocks()
  server.before = undefined
  await adapter.close()
})

const slow = (name: string): Promise<void> | undefined =>
  name === 'deliver' ? pause(20) : undefined
/** 그 요청이 처음 왔을 때 `work`가 끝날 때까지 답하지 않는다. */
const during = (request: string, work: () => Promise<void>): void => {
  let done = false
  server.before = (name) => {
    if (name !== request || done) return slow(name)
    done = true
    return work()
  }
}
const rule = (sessionID: string): string => [...server.session(sessionID).entries.values()].join()
/** 멈출 때까지 끝나지 않는 답변 */
const endless = (run: FakeRun): Promise<void> => run.until(new Promise(() => undefined))
const open = (): Conversation =>
  converse(
    adapter.sendMessage({
      sessionId: null,
      text: '',
      cwd: '/work',
      env: {},
      extensions: { skills: [], systemPromptParts: { shared: 'SHARED', session: RULE } },
      openOnly: true
    }),
    () => 'allow_once'
  )
const RESULT = '<background-result state="completed">x</background-result>'
/**
 * 작업이 끝났다는 알림만 온다. 돌려준 함수를 부르면 결과를 넣는다.
 * 서버는 결과가 답변을 깨운 뒤에 그 작업을 목록에서 뺀다.
 */
const finish = (id: string): (() => void) => {
  const job = server.jobs.find((it) => it.id === id) as FakeJob
  job.status = 'completed'
  server.emit('experimental.job.updated', { info: { ...job } })
  return () => {
    const about = job.kind === 'shell' ? { shellID: id } : { childID: id }
    server.synthetic(job.sessionID, RESULT, { ...about, state: 'completed' })
    server.jobs.splice(server.jobs.indexOf(job), 1)
  }
}
/** 답변마다 지시문이 있었고, 모두 끝나면 남지 않는다. */
const ruled = async (c: Conversation, texts: string[]): Promise<void> => {
  expect(answers).toEqual(texts.map((text) => [text, RULE]))
  await until(() => !rule(c.sessionId), '지시문을 뺀다')
}

describe('질문을 넘길 준비를 하는 사이에', () => {
  it('앞 답변이 끝나도 그 질문에 지시문이 있다', async () => {
    const held = Promise.withResolvers<void>()
    reply = (run) => (run.texts[0] === '첫째' ? held.promise : run.text('ok'))
    const c = open()
    await c.send('첫째')
    during('config.get', async () => {
      held.resolve()
      await c.idles(1)
      await pause(60)
    })
    await c.send('둘째')
    await c.idles(2)
    await ruled(c, ['첫째', '둘째'])
    await c.close()
  })

  it.each([
    ['명령이', (run: FakeRun) => run.background('작업')],
    ['하위 작업이', (run: FakeRun) => void run.delegate('작업')]
  ])('백그라운드 %s 끝나도 그 질문에 지시문이 있다', async (_, launch) => {
    const held = Promise.withResolvers<void>()
    reply = (run) => {
      if (run.sessionID === '작업') return held.promise
      return run.texts[0] === '첫째' ? launch(run) : run.text('ok')
    }
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    during('config.get', async () => {
      held.resolve()
      if (server.jobs[0].kind === 'shell') finish('작업')()
      await c.idles(2)
      await pause(60)
    })
    await c.send('둘째')
    await c.idles(3)
    const main = answers.filter(([text]) => text !== '작업')
    expect(main).toHaveLength(3)
    expect(main.map(([, found]) => found)).toEqual([RULE, RULE, RULE])
    await until(() => !rule(c.sessionId))
    await c.close()
  })

  it('끊긴 연결을 다시 읽어도 그 질문에 지시문이 있다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    await until(() => !rule(c.sessionId))
    during('config.get', async () => {
      const asked = server.calls.length
      server.reconnect()
      await until(() => server.calls.slice(asked).includes('session.active'))
      await pause(60)
    })
    await c.send('둘째')
    await c.idles(2)
    await ruled(c, ['첫째', '둘째'])
    await c.close()
  })
})

it('묶음의 앞 입력에 먼저 답해 버려도 본 질문까지 지시문이 있다', async () => {
  const held = Promise.withResolvers<void>()
  reply = (run) => (run.texts[0] === '첫째' ? held.promise : run.text('ok'))
  const c = open()
  await c.send('첫째')
  // 앞 입력을 받았다는 응답이 그 입력에 답하고 난 뒤에 온다
  const { prompt } = server.client.session
  vi.spyOn(server.client.session, 'prompt').mockImplementation(async (input, options) => {
    const sent = await prompt(input, options)
    if ((input as { text?: string }).text === '앞') {
      held.resolve()
      await c.idles(1)
      await pause(60)
    }
    return sent
  })
  await Promise.all([c.send('앞', { _meta: { 'com.orcinus-orca/prelude': true } }), c.send('본문')])
  await c.idles(2)
  await ruled(c, ['첫째', '앞', '본문'])
  await c.close()
})

describe('작업이 끝났다는 알림보다 결과가 늦게 와도', () => {
  it('그 결과에 답할 때 지시문이 있다', async () => {
    reply = (run) => (run.texts[0] === '첫째' ? run.background('명령') : run.text('ok'))
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    const deliver = finish('명령')
    await pause(250)
    deliver()
    await c.idles(2)
    await ruled(c, ['첫째', RESULT])
    await c.close()
  })

  it('하위 작업이 뒤늦게 다시 보고하면 그 보고에 답할 때 지시문이 있다', async () => {
    reply = (run) => (run.texts[0] === '첫째' ? void run.delegate('하위') : run.text('ok'))
    const c = open()
    await c.send('첫째')
    await c.idles(2)
    answers.length = 0
    // 하위 작업이 시작한 명령이 끝나 하위 작업이 한 번 더 답한다. 서버의 작업 목록에는 없고,
    // 끝났다고 알린 뒤에도 보고를 넣을 때까지 도는 목록에 있다
    const child = server.session('하위')
    child.running = new AbortController()
    server.emit('session.execution.started', { sessionID: '하위' })
    await c.send('둘째')
    await c.idles(3)
    server.emit('session.execution.succeeded', { sessionID: '하위' })
    await pause(250)
    server.synthetic(c.sessionId, RESULT, { childID: '하위', state: 'completed' })
    child.running = undefined
    await c.idles(4)
    await ruled(c, ['둘째', RESULT])
    await c.close()
  })

  it('대화를 닫으면 그 결과에 답하는 것까지 멈춘다', async () => {
    reply = (run) => (run.texts[0] === '첫째' ? run.background('명령') : endless(run))
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    const deliver = finish('명령')
    const closing = c.close()
    await pause(60)
    deliver()
    await closing
    expect(server.session(c.sessionId).running).toBeUndefined()
    expect(server.session(c.sessionId).inbox).toEqual([])
    expect(rule(c.sessionId)).toBe('')
  })

  it('그 사이에 명령을 묻지 않고 실행하게 풀리면 그 결과에 답하는 것까지 멈춘다', async () => {
    reply = (run) => (run.texts[0] === '첫째' ? run.background('명령') : endless(run))
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    const deliver = finish('명령')
    server.release()
    await pause(60)
    deliver()
    const { inbox } = server.session(c.sessionId)
    await until(() => !server.session(c.sessionId).running && !inbox.length, '멈추고 결과를 뺀다')
    server.documents = server.deny()
    await c.close()
  })
})

describe('서버의 답이 늦어도', () => {
  it('끝난 답변이 도는 목록에 남아 있는 동안에는 두고, 없어지면 뺀다', async () => {
    const c = open()
    const { active } = server.client.session
    const kept: string[] = []
    vi.spyOn(server.client.session, 'active').mockImplementation(async (options) => {
      if (kept.length === 3) return active(options)
      kept.push(rule(c.sessionId))
      return { [c.sessionId]: { type: 'running' } } as never
    })
    await c.send('첫째')
    await c.idles(1)
    await ruled(c, ['첫째'])
    expect(kept).toEqual([RULE, RULE, RULE])
    await c.close()
  })

  it('다음 질문보다 먼저 물은 답으로는 빼지 않는다', async () => {
    reply = (run) => (run.texts[0] === '둘째' ? run.background('명령') : run.text('ok'))
    const { list } = server.client.experimental.job
    const late = Promise.withResolvers<void>()
    let count = 0
    vi.spyOn(server.client.experimental.job, 'list').mockImplementation(async (input, options) => {
      const jobs = await list(input, options)
      if (++count === 1) await late.promise
      return jobs
    })
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    await pause(60)
    await c.send('둘째')
    await c.idles(2)
    const deliver = finish('명령')
    late.resolve()
    await pause(150)
    deliver()
    await c.idles(3)
    await ruled(c, ['첫째', '둘째', RESULT])
    await c.close()
  })
})

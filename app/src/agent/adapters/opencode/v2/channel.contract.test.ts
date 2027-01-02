// 0371 ST-01 — OpenCode 2.x 채널의 수명주기 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 실제 CLI로는 만들 수 없는 순서를, 실측한 규칙을 흉내 내는 서버로 만든다.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scaleMs } from '../../../../../scripts/test-time.mjs'
import type { ChatWaitPhase } from '../../../../shared/ipc'
import { acpClassifiedError, acpPromptUnsent } from '../../common/acp-port'
import type { TurnRequest } from '../../common/turn'
import { OpenCodeAdapter } from './adapter'
import { converse, pause, until, type Conversation, type Decide } from './conversation.testfixture'
import { FakeOpenCode, refusal, transport, type FakeRun } from './fake-server.testfixture'

let server: FakeOpenCode
let adapter: OpenCodeAdapter
let autoApprove = false
beforeEach(() => {
  server = new FakeOpenCode()
  autoApprove = false
  adapter = new OpenCodeAdapter(server.servers, () => ({
    instructions: '',
    autoApprovePermissions: autoApprove
  }))
})
afterEach(async () => {
  vi.restoreAllMocks()
  server.before = undefined
  await adapter.close()
})

const request = (extra: Partial<TurnRequest> = {}): TurnRequest => ({
  sessionId: null,
  text: '',
  cwd: '/work',
  env: {},
  providerSettings: {
    providerKey: 'mock',
    provider: 'mock',
    sourceRevision: '1',
    settings: { model: 'mock/m1' }
  },
  extensions: { skills: [], systemPromptParts: { shared: 'SHARED', session: 'SESSION' } },
  openOnly: true,
  ...extra
})
const open = (extra?: Partial<TurnRequest>, decide: Decide = () => 'allow_once'): Conversation =>
  converse(adapter.sendMessage(request(extra)), decide)
const called = (name: string): string[] => server.calls.filter((call) => call.startsWith(name))
const outcome = (sent: Promise<unknown>): Promise<unknown> =>
  sent.then(
    () => '답변',
    (error) => acpPromptUnsent(error) ?? String(error)
  )
/** 멈출 때까지 끝나지 않는 답변 */
const busy = (run: FakeRun): Promise<void> => {
  run.text('partial')
  return run.until(new Promise(() => undefined))
}
const prelude = { _meta: { 'com.orcinus-orca/prelude': true } }

describe('질문을 보낸다', () => {
  it('첫 질문에서 대화를 만들고, 지시문을 두고, 정책을 본 뒤에 넘긴다', async () => {
    const phases: (ChatWaitPhase | null)[] = []
    const c = open({
      model: 'mock/m2',
      modelVariant: 'deep',
      harnessAgent: 'plan',
      onWaitPhase: (phase) => phases.push(phase)
    })
    await c.send('첫째 줄\n둘째 줄')
    await c.idles(1)
    expect(server.acquired[0]).toMatchObject({
      engine: 'mock',
      config: { model: 'mock/m1' },
      cwd: '/work',
      instructions: 'SHARED'
    })
    expect(server.session()).toMatchObject({
      title: '첫째 줄',
      agent: 'plan',
      model: { providerID: 'mock', id: 'm2', variant: 'deep' }
    })
    const order = ['session.create', 'instructions.put', 'config.get', 'session.prompt']
    const calls = server.calls.map((call) => call.split(' ')[0])
    expect(calls.filter((call) => order.includes(call))).toEqual(order)
    expect(server.inputs.find(({ name }) => name === 'instructions.put')?.value).toBe('SESSION')
    expect(c.lines).toEqual([
      'user 첫째 줄\n둘째 줄',
      'running',
      'text ok',
      'message ok',
      'idle end_turn'
    ])
    expect(phases.map((phase) => phase?.kind)).toEqual([
      'server',
      'project',
      'session',
      'mcp',
      'send',
      'model',
      undefined
    ])
    await c.close()
  })

  it('앞 입력이 있는 묶음은 한 번에 답하게 넣고, 하나면 도는 답변이 끝난 뒤에 답하게 넣는다', async () => {
    const c = open()
    await Promise.all([c.send('앞', prelude), c.send('본문')])
    await c.idles(1)
    await c.send('다음')
    await c.idles(2)
    const sent = server.inputs.filter(({ name }) => name === 'session.prompt')
    expect(sent).toMatchObject([
      { text: '앞', delivery: 'steer', resume: false },
      { text: '본문', delivery: 'steer' },
      { text: '다음', delivery: 'queue' }
    ])
    expect(sent[1].resume).toBeUndefined()
    await c.close()
  })

  it('고른 에이전트 · 모델 · 변형을 다음 질문에 맞추고, 기본값으로 돌리면 되돌린다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    const set = (configId: string, value: string): Promise<unknown> =>
      c.live.acp.setConfigOption({ sessionId: c.sessionId, configId, type: 'id', value })
    await set('model', 'mock/m2')
    await set('variant', 'deep')
    await set('agent', 'plan')
    await expect(set('variant', 'none')).rejects.toBeDefined()
    await expect(set('agent', 'general')).rejects.toBeDefined()
    await c.send('둘째')
    await c.idles(2)
    expect(server.session()).toMatchObject({
      agent: 'plan',
      model: { providerID: 'mock', id: 'm2', variant: 'deep' }
    })
    for (const configId of ['model', 'variant', 'agent']) await set(configId, 'default')
    await c.send('셋째')
    await c.idles(3)
    expect(server.session().agent).toBe('build')
    expect(server.session().model).toEqual({ providerID: 'mock', id: 'm1' })
    await c.close()
  })
})

describe('넘긴 입력의 결말', () => {
  it('답변에 들어가기 전에 멈추면 돌려주고 아무것도 보이지 않는다', async () => {
    const c = open()
    server.before = (name) => (name === 'deliver' ? new Promise<void>(() => undefined) : undefined)
    const sent = outcome(c.send('질문'))
    await until(() => called('session.prompt').length && server.session().inbox.length)
    await c.live.interrupt()
    expect(await sent).toBe('retry')
    expect(c.lines).toEqual([])
    expect(server.session().inbox).toEqual([])
    server.before = undefined
    await c.send('다음')
    await c.idles(1)
    expect(c.lines).toEqual(['user 다음', 'running', 'text ok', 'message ok', 'idle end_turn'])
    await c.close()
  })

  it('빼라고 하는 사이에 답변에 들어간 입력은 돌려주지 않고 답변을 멈춘다', async () => {
    const c = open()
    const cancelling = Promise.withResolvers<void>()
    const entered = Promise.withResolvers<void>()
    server.reply = (run) => {
      entered.resolve()
      return busy(run)
    }
    server.before = (name) => {
      if (name === 'deliver') return cancelling.promise
      if (name !== 'session.inbox.cancel' && name !== 'session.interrupt') return
      cancelling.resolve()
      return entered.promise
    }
    const sent = outcome(c.send('질문'))
    await until(() => called('session.prompt').length && server.session().inbox.length)
    await c.live.interrupt()
    expect(await sent).toBe('답변')
    // 멈춘 뒤라 조각은 오지 않아도 된다(0377). 서버가 맺은 본문은 온다.
    expect(c.lines.filter((line) => line !== 'text partial')).toEqual([
      'user 질문',
      'running',
      'message partial',
      'idle cancelled'
    ])
    await c.close()
  })

  it('서버가 거절하면 이유를 알리고 묶음을 모두 돌려준다', async () => {
    const c = open()
    server.before = (name, { text }) => {
      if (name === 'session.prompt' && text === '본문')
        throw refusal('InvalidRequestError', { field: 'files' })
    }
    const sent = [c.send('앞', prelude), c.send('본문')]
    const errors = await Promise.all(sent.map((one) => one.catch((error) => error)))
    for (const error of errors) {
      expect(acpPromptUnsent(error)).toBe('retry')
      expect(acpClassifiedError(error)?.message).toContain('첨부 파일')
      expect(JSON.stringify(error)).not.toContain('secret')
    }
    expect(server.session().inbox).toEqual([])
    expect(c.lines).toEqual([])
    server.before = undefined
    await c.send('다시')
    await c.idles(1)
    await c.close()
  })

  it('넘기다 연결을 잃으면 답했는지 알 수 없으므로 다시 보내지 않고 채널을 닫는다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    server.before = (name) => {
      if (name === 'session.prompt') throw transport()
    }
    expect(await outcome(c.send('둘째'))).toBe('failed')
    await c.ended
    expect(called('session.prompt')).toHaveLength(2)
    expect(server.released).toBe(1)
  })

  it('서버가 끝난 뒤에 보낸 질문은 새 채널로 다시 보내게 한다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    server.crash()
    expect(await outcome(c.send('둘째'))).toBe('restart')
    await c.ended
    expect(called('session.prompt')).toHaveLength(1)
  })

  it('넘기는 동안 앞 답변이 실패해도 넘기던 질문은 그대로 답한다', async () => {
    const c = open()
    const fail = Promise.withResolvers<void>()
    server.reply = async (run) => {
      if (run.texts[0] !== '첫째') return run.text('second')
      run.text('partial')
      await run.until(fail.promise)
      throw { type: 'provider.auth', status: 401, message: 'secret-body' }
    }
    await c.send('첫째')
    const accepted = Promise.withResolvers<void>()
    server.before = (name, { text }) =>
      name === 'session.prompt' && text === '둘째' ? accepted.promise : undefined
    const second = outcome(c.send('둘째'))
    await until(() => called('session.prompt 둘째').length)
    fail.resolve()
    await c.idles(1)
    accepted.resolve()
    expect(await second).toBe('답변')
    await c.idles(2)
    expect(c.lines.filter((line) => /^(user|idle)/.test(line))).toEqual([
      'user 첫째',
      'idle error',
      'user 둘째',
      'idle end_turn'
    ])
    const failure = c.updates.map(({ update }) => update as { error?: { message: string } })
    expect(failure.find(({ error }) => error)?.error?.message).toContain('인증에 실패')
    expect(JSON.stringify(c.updates)).not.toContain('secret')
    await c.close()
  })

  it('시작하지 못한 답변의 질문은 이유와 함께 돌려준다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    // 고른 뒤에 에이전트가 지워졌다
    server.before = (name) => {
      if (name === 'deliver') throw { type: 'agent.not-found', message: 'secret-agent' }
    }
    const error = await c.send('둘째').catch((error) => error)
    expect(acpPromptUnsent(error)).toBe('retry')
    expect(JSON.stringify(error)).not.toContain('secret')
    expect(server.session().inbox).toEqual([])
    expect(c.lines.filter((line) => line.startsWith('idle'))).toHaveLength(1)
    await c.close()
  })

  it('사용자의 거부로 답변이 멈추면 기다리던 질문을 뺐다가 다시 넣는다', async () => {
    const c = open({}, () => 'reject_once')
    server.reply = async (run) => {
      if (run.texts[0] !== '첫째') return run.text('second')
      await run.until(until(() => server.session().inbox.length))
      await run.ask('shell')
    }
    const first = c.send('첫째')
    await until(() => called('session.prompt').length)
    await first
    await c.send('둘째')
    await c.idles(2)
    const [, second, again] = server.inputs.filter(({ name }) => name === 'session.prompt')
    expect(again).toEqual(second)
    expect(c.lines.filter((line) => /^(user|message|idle)/.test(line))).toEqual([
      'user 첫째',
      'idle end_turn',
      'user 둘째',
      'message second',
      'idle end_turn'
    ])
    await c.close()
  })
})

describe('답변의 끝', () => {
  it('앞 답변의 끝이 늦게 또 와도 새 답변을 닫지 않는다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    const sessionID = server.session().id
    const late = server.session().messages.at(-1)!.time.created
    const more = Promise.withResolvers<void>()
    server.reply = async (run) => {
      run.text('before ')
      await run.until(more.promise)
      run.text('after')
    }
    await c.send('둘째')
    server.emit('session.execution.succeeded', { sessionID }, late)
    server.emit('session.execution.interrupted', { sessionID, reason: 'user' }, late - 1)
    more.resolve()
    await c.idles(2)
    expect(c.lines.slice(-4)).toEqual([
      'message before ',
      'text after',
      'message after',
      'idle end_turn'
    ])
    await c.close()
  })

  it('서버가 스스로 시작한 답변에 이어 온 질문도 그 답변이 끝나면 답한다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    const more = Promise.withResolvers<void>()
    server.reply = async (run) => {
      if (run.texts[0].startsWith('<background-result')) await run.until(more.promise)
      run.text(run.texts[0])
    }
    const result = '<background-result kind="shell" state="completed">out</background-result>'
    server.synthetic(c.sessionId, result, { shellID: 'sh1', state: 'completed' })
    await c.seen(`user ${result}`)
    const second = c.send('둘째')
    await until(() => server.session().inbox.length)
    more.resolve()
    await second
    await c.idles(2)
    expect(c.lines.slice(5).filter((line) => /^(user|message|idle)/.test(line))).toEqual([
      `user ${result}`,
      `message ${result}`,
      'user 둘째',
      'message 둘째',
      'idle end_turn'
    ])
    await c.close()
  })
})

describe('멈추기와 끝내기', () => {
  it('멈추는 동안 서버가 다시 시작한 답변까지 멈춘 뒤에 끝났다고 한다', async () => {
    const c = open()
    server.reply = busy
    await c.send('질문')
    let again = 2
    server.before = (name) => {
      if (name === 'session.active' && !server.session().running && again-- > 0)
        server.synthetic(c.sessionId, '<background-result state="cancelled">x</background-result>')
    }
    await c.live.interrupt()
    expect(again).toBeLessThan(1)
    expect(server.session().running).toBeUndefined()
    expect(c.lines.filter((line) => line.startsWith('idle '))).toContain('idle cancelled')
    expect(c.lines.at(-1)).toBe('idle cancelled')
    await c.close()
  })

  it.each([
    ['남기지 않아도', true],
    ['남겨도', false]
  ])(
    '하위 작업 하나만 그것이 시작한 명령까지 멈춘다 — 취소한 명령이 결과를 %s',
    async (_name, quiet) => {
      server.quiet = quiet
      const c = open({}, () => new Promise(() => undefined))
      const more = Promise.withResolvers<void>()
      const children: string[] = []
      server.reply = async (run) => {
        const { sessionID, texts } = run
        if (sessionID !== c.sessionId) {
          if (!children.includes(sessionID)) run.background(`${sessionID}의 명령`)
          children.push(sessionID)
          if (sessionID === '하나') await run.ask('shell')
          return run.until(new Promise(() => undefined))
        }
        if (texts[0] !== '질문') return run.text(texts.join())
        run.text('answering')
        run.delegate('하나')
        run.delegate('둘')
        await run.until(more.promise)
      }
      await c.send('질문')
      await until(() => c.asked.length && server.jobs.length === 4)
      expect(c.child('하나').capabilities).toEqual({ cancel: {} })
      // 명령은 늦게 멈춘다
      server.before = (name) => (name === 'job.cancel' ? pause(20) : undefined)
      await c.live.acp.cancel({ sessionId: c.child('하나').sessionId })
      expect(server.jobs.map(({ id }) => id).sort()).toEqual(['둘', '둘의 명령'])
      expect(server.session('하나').running).toBeUndefined()
      await until(() => c.withdrawn.length)
      expect(c.withdrawn).toEqual(c.asked)
      // 답변과 다른 하위 작업은 그대로 돈다
      expect(called('session.interrupt').every((call) => call.endsWith(' 하나'))).toBe(true)
      more.resolve()
      await c.idles(1)
      const result = '<background-result state="cancelled">x</background-result>'
      expect(c.lines.filter((line) => /^(user|message|idle) /.test(line))).toEqual([
        'user 질문',
        'message answering',
        `user ${result}`,
        `message ${result}`,
        'idle end_turn'
      ])
      expect(children).toEqual(['하나', '둘'])
      expect(c.child('하나').capabilities).toBeNull()
      expect(c.child('둘').capabilities).toEqual({ cancel: {} })
      await c.close()
      expect(server.jobs).toEqual([])
    }
  )

  it('모르거나 끝난 하위 작업을 멈춰도 아무 일이 없고, 멈추지 못하면 그 요청만 실패한다', async () => {
    const c = open()
    server.reply = async (run) => {
      if (run.sessionID === '도는') return run.until(new Promise(() => undefined))
      if (run.texts[0] === '질문') for (const child of ['끝난', '도는']) run.delegate(child)
      run.text('ok')
    }
    await c.send('질문')
    await until(() => server.jobs.length === 1 && c.child('끝난').capabilities === null)
    await until(() => c.lines.at(-1) === 'idle end_turn')
    await c.live.acp.cancel({ sessionId: c.child('끝난').sessionId })
    await c.live.acp.cancel({ sessionId: 'subagent:모르는' })
    expect([...called('session.interrupt'), ...called('job.cancel')]).toEqual([])
    server.before = (name) => {
      if (name === 'session.interrupt') throw transport()
    }
    await expect(c.live.acp.cancel({ sessionId: c.child('도는').sessionId })).rejects.toBeDefined()
    server.before = undefined
    expect(server.jobs).toHaveLength(1)
    await c.send('다음')
    await c.seen('user 다음')
    await until(() => c.lines.at(-1) === 'idle end_turn')
    await c.close()
  })

  it('끝낼 때 하위 작업과 백그라운드 명령까지 모두 멈춘 뒤에 답하고 서버를 놓는다', async () => {
    const c = open()
    await c.send('질문')
    await c.idles(1)
    const sessionID = c.sessionId
    const child = server.session('child')
    child.running = new AbortController()
    child.running.signal.addEventListener('abort', () => (child.running = undefined))
    server.jobs.push(
      { id: 'child', kind: 'subagent', sessionID, status: 'running', childSessionID: 'child' },
      { id: 'sh1', kind: 'shell', sessionID, status: 'running', shellID: 'sh1' }
    )
    server.reply = busy
    await c.live.acp.close()
    expect(server.jobs).toEqual([])
    expect(child.running).toBeUndefined()
    expect(server.session(sessionID).running).toBeUndefined()
    expect(server.session(sessionID).inbox).toEqual([])
    expect(server.session(sessionID).entries.size).toBe(0)
    expect(server.calls.slice(-2)).toEqual(['folder.release', 'server.release'])
    expect(c.lines.filter((line) => line.startsWith('idle'))).toEqual(['idle end_turn'])
  })

  it('앱을 끄면 대화를 먼저 끝내고 서버를 닫고, 멈추지 않는 대화는 오래 기다리지 않는다', async () => {
    const c = open()
    server.reply = busy
    await c.send('질문')
    await adapter.close()
    expect(server.session().running).toBeUndefined()
    expect(server.calls.at(-1)).toBe('servers.close')
    expect(server.calls.at(-2)).toBe('server.release')
    const stuck = open()
    await stuck.send('질문')
    const answered = Promise.withResolvers<void>()
    server.before = (name) => (name === 'session.active' ? answered.promise : undefined)
    const started = performance.now()
    await adapter.close()
    expect(performance.now() - started).toBeLessThan(scaleMs(2_000))
    expect(server.calls.at(-1)).toBe('servers.close')
    answered.resolve()
  })

  it('서버가 답변을 멈추지 못하면 실패로 끝낸다', async () => {
    const c = open()
    const stuck = Promise.withResolvers<void>()
    server.reply = async (run) => {
      run.text('partial')
      await stuck.promise
    }
    await c.send('질문')
    const now = Date.now.bind(Date)
    const stopping = c.live.interrupt()
    await until(() => called('session.interrupt').length)
    vi.spyOn(Date, 'now').mockImplementation(() => now() + 60_000)
    await stopping
    expect(c.lines.at(-1)).toMatch(/^idle/)
    expect(await outcome(c.send('다음'))).not.toBe('답변')
    vi.restoreAllMocks()
    stuck.resolve()
  })
})

describe('승인', () => {
  it('허용은 늘 이번 한 번이고, 자동 수락이면 묻지 않는다', async () => {
    let answer = 'allow_always'
    const c = open({}, () => answer)
    server.reply = async (run) => run.text(await run.ask('shell', 'call-1'))
    await c.send('하나')
    await c.idles(1)
    answer = 'allow_once'
    await c.send('둘')
    await c.idles(2)
    autoApprove = true
    await c.send('셋')
    await c.idles(3)
    expect(called('permission.reply')).toEqual(Array(3).fill('permission.reply once'))
    expect(c.asked).toEqual([
      { sessionId: c.sessionId, title: 'Bash', toolCallId: 'call-1' },
      { sessionId: c.sessionId, title: 'Bash', toolCallId: 'call-1' }
    ])
    await c.close()
  })

  it('멈춘 답변의 승인 요청에는 허용으로 답하지 않고, 서버가 먼저 끝낸 요청도 탈 없이 닫는다', async () => {
    const decided = Promise.withResolvers<string>()
    const c = open({}, () => decided.promise)
    server.reply = async (run) => void (await run.ask('shell'))
    await c.send('질문')
    await until(() => c.asked.length)
    await c.live.interrupt()
    decided.resolve('allow_once')
    await pause(30)
    expect(called('permission.reply once')).toEqual([])
    expect(c.lines.at(-1)).toBe('idle cancelled')
    server.reply = (run) => run.text('next')
    await c.send('다음')
    await c.idles(2)
    expect(c.lines.at(-2)).toBe('message next')
    await c.close()
  })
})

describe('정책', () => {
  it('답변 중에 풀리면 남은 것을 세기 전에 멈추고 문서를 알린다. 쉬는 중이면 그대로 둔다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    server.release()
    await until(() => called('config.get').length > 1)
    await pause(50)
    expect(called('session.interrupt')).toEqual([])
    server.documents = server.deny()
    server.reply = busy
    await c.send('둘째')
    await c.seen(/^text partial/)
    const waiting = outcome(c.send('셋째'))
    await until(() => server.session().inbox.length)
    const before = server.calls.length
    server.release()
    await c.idles(2)
    const after = server.calls.slice(before)
    expect(after[0]).toBe('config.get')
    expect(after.indexOf(`session.interrupt ${c.sessionId}`)).toBeLessThan(
      after.indexOf('session.active')
    )
    expect(await waiting).toBe('retry')
    const failure = c.updates.at(-1)!.update as { error?: { message: string } }
    expect(c.lines.at(-1)).toBe('idle error')
    expect(failure.error?.message).toContain('/work/opencode.json')
    await c.close()
  })

  it('다음 질문 앞에서 앱의 파일을 되돌리고, 그래도 풀려 있으면 보내지 않는다', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'oo-0371-'))
    const path = join(folder, 'policy.json')
    try {
      server = new FakeOpenCode('/work', { path, content: 'POLICY' })
      adapter = new OpenCodeAdapter(server.servers, () => undefined)
      const c = open()
      await c.send('첫째')
      await c.idles(1)
      server.release()
      server.before = (name) => {
        if (name === 'config.get' && existsSync(path)) server.documents = server.deny()
      }
      await c.send('둘째')
      await c.idles(2)
      expect(readFileSync(path, 'utf8')).toBe('POLICY')
      server.before = undefined
      server.release()
      const now = Date.now.bind(Date)
      let ahead = 0
      vi.spyOn(Date, 'now').mockImplementation(() => now() + (ahead += 500))
      const sent = called('session.prompt').length
      const error = await c.send('셋째').catch((error) => error)
      vi.restoreAllMocks()
      expect(acpPromptUnsent(error)).toBe('retry')
      expect(acpClassifiedError(error)?.message).toContain('/work/opencode.json')
      expect(called('session.prompt')).toHaveLength(sent)
      await c.close()
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })
})

describe('이벤트 연결이 끊긴 뒤', () => {
  it('끊긴 사이에 들어가고 묻고 끝난 것을 온 순서대로 한 번씩 잇는다', async () => {
    const c = open()
    const more = Promise.withResolvers<void>()
    server.reply = async (run) => {
      if (run.texts[0] !== '첫째') return run.text('second')
      run.text('one')
      await run.until(more.promise)
      const tool = run.tool('shell', { command: 'x' })
      tool.end(await run.ask('shell', tool.id))
      run.text('two')
    }
    await c.send('첫째')
    await c.seen('message one')
    const second = c.send('둘째')
    await until(() => server.session().inbox.length)
    server.disconnect()
    more.resolve()
    await until(() => server.permissions.length)
    expect(c.asked).toEqual([])
    server.reconnect()
    await until(() => c.asked.length)
    await second
    await c.idles(1)
    expect(c.lines.filter((line) => /^(user|message|tool|idle)/.test(line))).toEqual([
      'user 첫째',
      'message one',
      'tool Bash in_progress',
      'tool  completed',
      'message two',
      'user 둘째',
      'message second',
      'idle end_turn'
    ])
    // 들어간 것도 끝난 것도 못 본 답변
    server.disconnect()
    const third = c.send('셋째')
    await until(() => called('session.prompt 셋째').length && !server.session().running)
    server.reconnect()
    await third
    await c.idles(2)
    expect(c.lines.slice(-4)).toEqual(['running', 'text second', 'message second', 'idle end_turn'])
    await c.close()
  })

  it('서버에 남아 있지 않은 입력은 돌려준다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    const held = Promise.withResolvers<void>()
    server.before = (name) => (name === 'deliver' ? held.promise : undefined)
    const sent = outcome(c.send('둘째'))
    await until(() => server.session().inbox.length)
    server.disconnect()
    server.session().inbox.length = 0
    server.session().running = undefined
    server.reconnect()
    expect(await sent).toBe('retry')
    held.resolve()
    server.before = undefined
    await c.close()
  })
})

describe('지시문', () => {
  it('답변과 하위 작업과 백그라운드 명령이 모두 끝난 뒤에 뺀다', async () => {
    const c = open()
    const entries = (): number => server.session(c.sessionId).entries.size
    server.reply = async (run) => {
      const call = run.tool('shell', { command: 'x', background: true })
      server.emit('session.tool.progress', {
        sessionID: run.sessionID,
        assistantMessageID: server.session(run.sessionID).messages.at(-1)!.id,
        id: call.id,
        metadata: { shellID: 'sh1' }
      })
      server.job({
        id: 'sh1',
        kind: 'shell',
        sessionID: run.sessionID,
        status: 'running',
        shellID: 'sh1',
        command: 'x'
      })
      call.end('moved', { shellID: 'sh1' })
      run.text('started')
    }
    await c.send('질문')
    await c.idles(1)
    await pause(30)
    expect(entries()).toBe(1)
    server.reply = (run) => run.text('noted')
    server.job({
      id: 'sh1',
      kind: 'shell',
      sessionID: c.sessionId,
      status: 'completed',
      shellID: 'sh1',
      command: 'x'
    })
    server.synthetic(c.sessionId, '<background-result kind="shell">out</background-result>', {
      shellID: 'sh1',
      state: 'completed'
    })
    await c.idles(2)
    await until(() => !entries())
    await c.close()
  })
})

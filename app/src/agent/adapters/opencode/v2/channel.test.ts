import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportError } from '../../../../node/infra/error-report'
import { acpChildSession } from '../../common/acp-content'
import { acpClassifiedError, acpPromptUnsent } from '../../common/acp-port'
import type { TurnRequest } from '../../common/turn'
import { openCodeChannel, type OpenCodeConnection, type OpenCodeMcp } from './channel'
import { converse, pause, until, type Conversation } from './conversation.testfixture'
import { FakeOpenCode, transport } from './fake-server.testfixture'
import { disturb } from './virtual-clock.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

let server: FakeOpenCode
let conversations: Conversation[]
beforeEach(() => {
  server = new FakeOpenCode()
  conversations = []
})
afterEach(async () => {
  server.before = undefined
  // 가짜 시계를 쓰다 실패한 시험이 남겨 둘 수 있다
  vi.useRealTimers()
  // 끝나지 않으면 훅의 시간 제한까지 기다리지 않고 바로 실패한다
  const stuck = pause(1_000).then(() => Promise.reject(new Error('채널이 닫히지 않는다')))
  await Promise.race([stuck, Promise.all(conversations.map((each) => each.close()))])
  vi.clearAllMocks()
})

interface Options {
  mcp?: OpenCodeMcp
  instructions?: string
  autoApprove?: boolean
  connect?: () => Promise<OpenCodeConnection>
}
const connection = async (mcp?: OpenCodeMcp): Promise<OpenCodeConnection> => {
  const lease = await server.servers.acquire({ engine: 'mock', cwd: '/work' })
  const folder = await lease.folders.acquire('/work')
  const { directory } = folder
  return { ...lease, directory, mcp, ready: (signal) => folder.ready(signal) }
}
function open(extra: Partial<TurnRequest> = {}, options: Options = {}): Conversation {
  const { mcp, instructions, autoApprove = false } = options
  const channel = openCodeChannel(
    { sessionId: null, text: '', cwd: '/work', extensions: { skills: [] }, ...extra },
    {
      connect: options.connect ?? (() => connection(mcp)),
      instructions,
      autoApprove: () => autoApprove
    }
  )
  const conversation = converse(channel, () => 'allow_once')
  conversations.push(conversation)
  return conversation
}
const sent = (name: string): Record<string, unknown>[] =>
  server.inputs.filter((input) => input.name === name || String(input.name) === name)
const prompts = (): Record<string, unknown>[] => sent('session.prompt')
const entry = (): unknown => sent('instructions.put').at(-1)?.value

describe('대화를 연다', () => {
  const answered = (...texts: string[]): string[] =>
    texts.flatMap((text) => [`user ${text}`, 'running', 'text ok', 'message ok', 'idle end_turn'])

  it('새 대화는 만든 뒤에 알리고, 다음 질문은 같은 대화에 넣는다', async () => {
    for (const model of ['mock/m2', undefined]) {
      const c = open({ model })
      await c.send('하나')
      await c.idles(1)
      await c.send('둘')
      await c.idles(2)
      expect(c.lines).toEqual(answered('하나', '둘'))
      const info = c.updates.find(({ update }) => update.sessionUpdate === 'session_info_update')
      const patch = { backend: 'opencode', cwd: '/work', ...(model ? { model } : {}) }
      expect(Object.values((info!.update as unknown as { _meta: object })._meta)).toEqual([patch])
    }
    expect(server.sessions.size).toBe(2)
  })

  it('쓰던 대화는 남은 입력을 버리고 고른 것에 맞춘 뒤 잇는다', async () => {
    const old = server.session('old')
    Object.assign(old, { agent: 'build', model: { providerID: 'mock', id: 'm1' } })
    const left = { id: 'left', type: 'user' as const, payload: { text: '남은 입력' } }
    old.inbox.push({ ...left, delivery: 'queue' })
    const limit = { context: 1_000 }
    const c = open({
      sessionId: 'old',
      model: 'mock/m2',
      modelVariant: 'deep',
      harnessAgent: 'plan',
      providerSettings: {
        settings: { provider: { mock: { models: { m2: { limit } } } } }
      } as never
    })
    for (const [index, text] of ['하나', '둘'].entries()) {
      await c.send(text, { sessionId: 'old' })
      await c.idles(index + 1)
    }
    expect(c.lines).toEqual(answered('하나', '둘'))
    expect([...server.sessions.keys()]).toEqual(['old'])
    expect(old).toMatchObject({
      agent: 'plan',
      model: { providerID: 'mock', id: 'm2', variant: 'deep' }
    })
    // 이미 맞춘 것은 다시 바꾸지 않는다
    expect(sent('session.switchAgent')).toHaveLength(1)
    expect(sent('session.switchModel')).toHaveLength(1)
    const usage = c.updates.filter(({ update }) => update.sessionUpdate === 'usage_update')
    expect(usage.map(({ update }) => (update as unknown as { size: number }).size)).toEqual([
      1_000, 1_000
    ])
  })
})

describe('질문을 서버의 입력으로 바꾼다', () => {
  it('아는 명령은 명령으로, 스킬은 스킬로, 모르는 이름은 글로 보낸다', async () => {
    const c = open()
    const texts = ['/hey 하나 둘', ' /notes 해줘', '/none 해줘', '/tmp/a.txt 읽어줘']
    for (const [index, text] of texts.entries()) {
      await c.send(text)
      await c.idles(index + 1)
    }
    expect(server.inputs.filter(({ text }) => text === '하나 둘')).toMatchObject([
      { name: 'hey', delivery: 'queue', files: [] }
    ])
    expect(prompts()).toMatchObject([
      { text: '해줘', skills: [{ id: 'skill-1' }] },
      { text: '/none 해줘' },
      { text: '/tmp/a.txt 읽어줘' }
    ])
    expect(prompts()[1]).not.toHaveProperty('skills')
    // 명령을 찾았으면 스킬은 찾지 않는다
    expect([sent('command.list').length, sent('skill.list').length]).toEqual([4, 3])
    expect(c.lines.filter((line) => line.startsWith('user'))).toEqual(
      texts.map((text) => `user ${text}`)
    )
  })

  it('복구한 대화는 앞의 내용을 글에 붙이고, 명령이면 앞에 따로 넣는다', async () => {
    for (const text of ['이어서', '/hey 이어서']) {
      const onPrompt = vi.fn()
      const c = open({ promptUuid: 'k1', recovery: { history: 'OLD', freshStart: true, onPrompt } })
      const { messageId } = await c.send(text)
      await c.idles(1)
      await c.send('다음')
      await c.idles(2)
      expect(onPrompt).toHaveBeenCalledExactlyOnceWith(messageId)
      expect(c.lines.filter((line) => line.startsWith('user'))).toEqual([
        `user ${text}`,
        'user 다음'
      ])
    }
    expect(prompts().map(({ text }) => String(text).includes('OLD'))).toEqual([true, false, false])
    expect(prompts()[0].text).toMatch(/\n\n이어서$/)
    expect(sent('session.synthetic')).toMatchObject([
      { text: expect.stringContaining('OLD'), delivery: 'steer', resume: false }
    ])
    expect(server.inputs.find(({ name }) => name === 'hey')).toMatchObject({ delivery: 'steer' })
  })

  it('앞 입력이 있으면 모두 한 답변에 넣고, 빗금 없는 글이면 이름을 찾지 않는다', async () => {
    const c = open()
    const first = c.send('앞', {
      _meta: { 'com.orcinus-orca/prelude': true },
      prompt: [
        { type: 'text', text: '앞' },
        { type: 'resource_link', uri: pathToFileURL('/work/a.txt').href, name: 'a.txt' }
      ]
    })
    const answers = await Promise.all([first, c.send('본문')])
    await c.idles(1)
    expect(prompts()).toMatchObject([
      {
        text: '앞',
        delivery: 'steer',
        resume: false,
        sessionID: c.sessionId,
        files: [{ name: 'a.txt' }]
      },
      { text: '본문', delivery: 'steer', files: [] }
    ])
    expect(prompts()[1].resume).toBeUndefined()
    expect(prompts().map(({ id }) => id)).toEqual(answers.map(({ messageId }) => messageId))
    expect(c.lines).toEqual([
      'user 앞',
      'running',
      'user 본문',
      'text ok',
      'message ok',
      'idle end_turn'
    ])
    expect(server.calls.filter((call) => /^(command|skill)/.test(call))).toEqual([])
  })

  it('첨부는 파일로 넘긴다', async () => {
    const c = open()
    const memo = { uri: pathToFileURL('/work/메모.txt').href, name: '메모.txt' }
    await c.send('', {
      prompt: [
        { type: 'text', text: '봐줘' },
        { type: 'resource_link', ...memo },
        { type: 'image', data: 'QUJD', mimeType: 'image/png' }
      ]
    })
    expect(prompts()[0].files).toMatchObject([memo, { uri: 'data:image/png;base64,QUJD' }])
  })

  it.each([
    ['  첫 줄  \n둘째 줄', '첫 줄'],
    ['가'.repeat(80), '가'.repeat(60)],
    [' ', 'Orcinus orca']
  ])('제목은 비우지 않는다 — %j', async (text, title) => {
    const c = open()
    await c.send(text)
    expect(server.session().title).toBe(title)
  })
})

const fakeMcp = (extra: Partial<OpenCodeMcp>): OpenCodeMcp => ({
  observe: () => () => undefined,
  submit: (_signal, dispatch) => dispatch([]),
  references: () => ({}),
  knownServers: () => [],
  read: async () => [],
  pending: async () => false,
  ...extra
})

it('답변하는 동안만 답변 중이라고 알리고, 닫으면 그만 알린다', async () => {
  const watching: (() => boolean)[] = []
  let forgotten = 0
  const mcp = fakeMcp({
    observe: (answering) => {
      watching.push(answering)
      return () => void forgotten++
    }
  })
  const gate = Promise.withResolvers<void>()
  server.reply = (run) => run.until(gate.promise)
  const c = open({}, { mcp })
  await c.send('질문')
  expect(watching.map((answering) => answering())).toEqual([true])
  gate.resolve()
  await c.idles(1)
  expect(watching.map((answering) => answering())).toEqual([false])
  await c.close()
  expect(forgotten).toBe(1)
})

describe('대화에 넣는 지시문', () => {
  it('앱의 지시문과 언급할 MCP와 더한 폴더를 함께 넣는다', async () => {
    const mcp = fakeMcp({
      references: () => ({ notes: 'oo-notes' }),
      knownServers: () => ['oo-notes']
    })
    const c = open({ extraDirs: ['/more'] }, { mcp, instructions: 'SESSION' })
    await c.send('질문')
    const parts = String(entry()).split('\n\n')
    expect(parts).toHaveLength(3)
    expect(parts[0]).toBe('SESSION')
    expect(parts[1]).toContain('{"notes":"oo-notes"}')
    expect(parts[2]).toContain('["/more"]')
  })

  it('넣을 것이 없으면 넣지 않는다', async () => {
    const c = open({ extraDirs: [] })
    await c.send('질문')
    await c.idles(1)
    expect(server.calls.filter((call) => call.startsWith('instructions'))).toEqual([])
  })
})

it('언급한 MCP를 기다리고, 연결되지 않은 서버는 이번 질문에서 뺀다', async () => {
  const mentions: (readonly string[])[] = []
  const mcp = fakeMcp({
    submit: (_signal, dispatch, mentioned) => {
      mentions.push(mentioned)
      return dispatch(['oo-docs'])
    },
    references: () => ({ docs: 'oo-docs', notes: 'oo-notes' }),
    knownServers: () => ['oo-docs', 'oo-docs_v2', 'oo-notes']
  })
  const c = open({}, { mcp, autoApprove: true })
  const decisions: string[] = []
  server.reply = async (run) => {
    for (const action of ['oo-notes_read', 'oo-docs_v2_search', 'oo-docs_search'])
      decisions.push(await run.ask(action))
  }
  await c.send('@docs @other 찾아줘')
  await c.idles(1)
  expect(mentions).toEqual([['docs', 'other']])
  expect(entry()).toContain('{"notes":"oo-notes"}')
  expect(decisions).toEqual(['once', 'once', 'reject'])
  expect(sent('permission.reply').at(-1)).toMatchObject({
    message: expect.stringContaining('MCP')
  })
})

describe('답변이 시작한 작업', () => {
  /** 도구 호출이 만든 작업의 번호를 알린다. */
  const progress = (sessionID: string, id: string, metadata: object): void => {
    const { id: assistantMessageID } = server.session(sessionID).messages.at(-1)!
    server.emit('session.tool.progress', { sessionID, assistantMessageID, id, metadata })
  }

  it('하위 작업의 승인은 그 작업의 세션으로 묻는다', async () => {
    const c = open()
    let task = ''
    server.reply = async (run) => {
      task = run.tool('subagent', {}).id
      progress(run.sessionID, task, { sessionID: 'child' })
      const source = { type: 'tool', id: 'x' }
      const request = { id: 'p1', sessionID: 'child', action: 'shell', resources: [], source }
      server.emit('permission.asked', request)
      await run.ask('shell', 'call')
    }
    await c.send('질문')
    await c.idles(1)
    expect(c.asked).toEqual([
      { sessionId: acpChildSession(task), title: 'Bash', toolCallId: 'child:x' },
      { sessionId: c.sessionId, title: 'Bash', toolCallId: 'call' }
    ])
  })

  it('백그라운드로 넘어간 명령을 앱의 작업 목록에 올리고, 끝나면 내린다', async () => {
    const c = open()
    const job = { id: 'sh1', kind: 'shell', shellID: 'sh1', command: 'npm test' } as const
    server.reply = (run) => {
      const call = run.tool('shell', { command: 'npm test' })
      progress(run.sessionID, call.id, { shellID: 'sh1' })
      server.job({ ...job, sessionID: run.sessionID, status: 'running' })
      call.end('넘어갔습니다', { shellID: 'sh1' })
    }
    await c.send('질문')
    await c.idles(1)
    const terminal = { terminalId: expect.stringContaining('sh1'), type: 'terminal' }
    const last = (): unknown => c.updates.at(-1)!.update
    expect(last()).toMatchObject({ stopReason: 'end_turn', background: [terminal] })
    server.job({ ...job, sessionID: c.sessionId, status: 'completed' })
    await until(() => !(last() as { background?: unknown[] }).background?.length)
  })
})

describe('채널이 끝나거나 열리지 않을 때', () => {
  it.each<[string, Partial<TurnRequest>, Options, string]>([
    [
      '서버를 쓸 수 없다',
      {},
      { connect: () => Promise.reject(new Error('CLI가 없습니다.')) },
      'CLI'
    ],
    ['분기한 대화다', { forkFrom: 'x' } as object, {}, '분기']
  ])('%s — 답변의 실패로 알리고 끝난다', async (_name, extra, options, message) => {
    const c = open(extra, options)
    await expect(c.send('질문')).rejects.toBeDefined()
    // 아직 대화가 없어 실패를 알릴 곳이 없다. 세션 처리기가 받아서 알린다.
    expect(await c.ended).toMatchObject({
      unbound: [{ message: expect.stringContaining(message) }]
    })
    expect(server.sessions.size).toBe(0)
  })

  it('쓰던 대화를 열지 못하면 그 대화에 실패를 알린다', async () => {
    const connect = (): never => {
      throw new Error('CLI가 없습니다.')
    }
    const c = open({ sessionId: 'old' }, { connect })
    await expect(c.send('질문', { sessionId: 'old' })).rejects.toBeDefined()
    expect(await c.ended).toMatchObject({ unbound: [] })
    expect(JSON.stringify(c.updates.at(-1))).toContain('CLI가 없습니다.')
  })

  it('연결하는 중에 멈추면 뒤늦게 받은 서버도 놓는다', async () => {
    const connected = Promise.withResolvers<void>()
    const c = open({}, { connect: () => connected.promise.then(() => connection()) })
    const failure = c.send('질문').catch((error) => error)
    await pause(10)
    await c.live.interrupt()
    connected.resolve()
    expect(acpPromptUnsent(await failure)).toBeDefined()
    await until(() => server.released === 1)
    expect(server.sessions.size).toBe(0)
  })

  it('대화를 만드는 중에 서버가 끝나면 새 채널에서 다시 보내게 한다', async () => {
    const creating = Promise.withResolvers<void>()
    server.before = (name) => (name === 'session.create' ? creating.promise : undefined)
    const c = open()
    const failure = c.send('질문').catch((error) => error)
    await until(() => sent('session.create').length)
    server.crash()
    creating.resolve()
    expect(await c.ended).toMatchObject({ unbound: [{ message: 'OpenCode 서버가 끝났습니다.' }] })
    expect(acpPromptUnsent(await failure)).toBe('restart')
    expect(server.released).toBe(1)
  })

  it('답변을 멈춰도 채널은 남아 다음 질문에 답한다', async () => {
    server.reply = (run) => run.until(new Promise(() => undefined))
    const c = open()
    await c.send('하나')
    await c.live.interrupt()
    await c.idles(1)
    server.reply = (run) => run.text('ok')
    await c.send('둘')
    await c.idles(2)
    expect(c.lines).toEqual([
      'user 하나',
      'running',
      'idle cancelled',
      'user 둘',
      'running',
      'text ok',
      'message ok',
      'idle end_turn'
    ])
    expect(server.sessions.size).toBe(1)
  })

  it('쉬는 중에 서버가 끝나면 채널도 끝나고, 그 뒤의 질문은 새 채널에서 보내게 한다', async () => {
    const c = open()
    await c.send('하나')
    await c.idles(1)
    server.crash()
    expect(await c.ended).toMatchObject({ unbound: [] })
    expect(acpPromptUnsent(await c.send('둘').catch((error) => error))).toBe('restart')
    expect(c.lines.at(-1)).toBe('idle end_turn')
  })

  it('답했는지 알 수 없거나 닫힌 채널의 질문은 다시 보내지 않는다', async () => {
    const c = open()
    server.before = (name) => {
      if (name === 'session.prompt') throw transport()
    }
    expect(acpPromptUnsent(await c.send('하나').catch((error) => error))).toBe('failed')
    server.before = undefined
    const closed = open()
    await closed.close()
    expect(acpPromptUnsent(await closed.send('둘').catch((error) => error))).toBe('failed')
  })

  it('준비하는 중에 멈추면 질문을 돌려주고 서버와 폴더를 놓는다', async () => {
    server.before = (name) => (name === 'ready' ? new Promise(() => undefined) : undefined)
    const c = open()
    const failure = c.send('질문').catch((error) => error)
    await until(() => server.acquired.length)
    await c.live.interrupt()
    expect(acpPromptUnsent(await failure)).toBeDefined()
    await c.ended
    expect(server.released).toBe(1)
    expect(server.sessions.size).toBe(0)
    expect(c.lines.filter((line) => line.startsWith('user'))).toEqual([])
  })
})

describe('설정 옵션', () => {
  const set = (c: Conversation, configId: string, value: string): Promise<unknown> =>
    c.live.acp.setConfigOption({ sessionId: c.sessionId, configId, type: 'id', value })
  const options = (c: Conversation, id: string): unknown => {
    const update = c.updates.findLast(
      ({ update }) => update.sessionUpdate === 'config_option_update'
    )!.update as unknown as { configOptions: { configId: string; options: { value: string }[] }[] }
    return update.configOptions
      .find(({ configId }) => configId === id)
      ?.options.map(({ value }) => value)
  }

  it('고를 수 있는 에이전트와 그 모델의 변형만 받는다', async () => {
    server.agents.push({ id: 'title', mode: 'primary', hidden: true })
    const modelOptions = [
      { value: 'mock/m0', name: 'M0' },
      { value: 'mock/m2', name: 'M2' }
    ]
    const c = open({ modelOptions } as object)
    await expect(set(c, 'agent', 'plan')).rejects.toBeDefined()
    await c.send('질문')
    await c.idles(1)
    await expect(set(c, 'model', 'mock/m1')).rejects.toBeDefined()
    await expect(set(c, 'variant', 'deep')).rejects.toBeDefined()
    await set(c, 'model', 'mock/m2')
    await set(c, 'variant', 'deep')
    await set(c, 'agent', 'plan')
    for (const agent of ['title', 'general'])
      await expect(set(c, 'agent', agent)).rejects.toBeDefined()
    expect(options(c, 'agent')).toEqual(['default', 'build', 'plan'])
    expect(options(c, 'variant')).toEqual(['default', 'deep'])
    expect(options(c, 'model')).toEqual(['mock/m0', 'mock/m2'])
    for (const id of ['agent', 'variant']) await set(c, id, 'default')
  })

  it('모델 목록을 받지 못했으면 어느 모델이든 받는다', async () => {
    const c = open()
    await set(c, 'model', 'mock/m2')
    await c.send('질문')
    expect(server.session().model).toMatchObject({ id: 'm2' })
  })

  it('앱이 모델을 바꾸면 다음 질문에 맞춘다', async () => {
    const c = open()
    await c.live.setModel('mock/m2')
    await c.send('질문')
    await c.idles(1)
    expect(server.session().model).toMatchObject({ id: 'm2' })
    await c.live.setModel(undefined)
    await c.send('다음')
    expect(server.session().model).toMatchObject({ id: 'm1' })
  })
})

it('없는 에이전트를 골랐으면 대화를 만들지 않고 돌려준다', async () => {
  const c = open({ harnessAgent: 'none' })
  const error = await c.send('질문').catch((error) => error)
  expect(acpPromptUnsent(error)).toBe('retry')
  expect(acpClassifiedError(error)?.message).toContain('none')
  expect(server.sessions.size).toBe(0)
})

it('서버에 남은 답변을 멈추지 못해도 채널은 5초 뒤에 닫히고 기록한다', async () => {
  const c = open()
  await c.send('질문')
  await c.idles(1)
  server.before = (name) => {
    if (name === 'session.active') throw new Error('멈추지 못했다')
  }
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  try {
    const closing = c.close()
    await vi.advanceTimersByTimeAsync(5_100)
    await closing
  } finally {
    vi.useRealTimers()
  }
  expect(reportError).toHaveBeenCalledWith(
    expect.objectContaining({ event: 'opencode.channel.abort.failed' })
  )
  expect(server.released).toBe(1)
})

describe('작업 하나만 멈추기', () => {
  it('하위 작업만 멈출 수 있다고 작업 번호와 함께 알리고, 멈추면 거둔다', async () => {
    const c = open()
    server.reply = async (run) => {
      if (run.sessionID !== c.sessionId) return run.until(new Promise(() => undefined))
      if (run.texts[0] !== '질문') return
      run.delegate('하나')
      run.background('명령')
    }
    await c.send('질문')
    await c.idles(1)
    const told = (): object[] =>
      c.updates.map(({ update }) => update).filter((update) => 'capabilities' in update)
    const { sessionId } = c.child('하나')
    const cancellable = {
      sessionUpdate: 'subagent_update',
      sessionId,
      capabilities: { cancel: {} }
    }
    const { taskId } = (told()[0] as { _meta: Record<string, { taskId: string }> })._meta[
      'com.orcinus-orca/task'
    ]
    expect(taskId).toContain('하나')
    expect(told()).toMatchObject([cancellable])
    await c.live.acp.cancel({ sessionId })
    expect(server.jobs.map(({ id }) => id)).toEqual(['명령'])
    expect(told()).toMatchObject([cancellable, { sessionId, capabilities: null }])
  })

  it('대화를 열기 전에 온 하위 작업의 취소는 채널을 닫지 않는다', async () => {
    const c = open()
    await c.live.acp.cancel({ sessionId: 'subagent:x' })
    await c.send('질문')
    await c.idles(1)
  })
})

it('어댑터 함수로는 작업을 멈추거나 권한 모드를 바꾸지 않는다', async () => {
  const { live } = open()
  await expect(live.stopTask('t')).rejects.toThrow('하위 세션을 취소')
  await expect(live.setPermissionMode('plan')).rejects.toThrow()
  expect(await live.backgroundTask('t')).toBe(false)
})

describe('verify 2 회귀 (D4 · D6)', () => {
  describe('D4: 쓰던 대화를 연다', () => {
    beforeEach(() => {
      const item = { type: 'user' as const, payload: { text: '남은 질문' } }
      server.session('old').inbox.push({ id: 'left', ...item, delivery: 'queue' })
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    })
    afterEach(() => void vi.useRealTimers())

    it('기다리는 사이에 서버가 끝나면 새 채널에서 다시 보내게 한다', async () => {
      const unanswered = disturb(server, () => ({ silent: 'lost' }))
      const first = open({ sessionId: 'old' })
        .send('새 질문')
        .catch((error) => error)
      await vi.waitFor(() => expect(unanswered()).toEqual(['session.get']))
      server.crash()
      expect(acpPromptUnsent(await first)).toBe('restart')
    })

    it.each([
      ['session.get', '닫고 새 채널에서'],
      ['session.switchModel', '닫고 새 채널에서'],
      ['experimental.session.instructions.entry.list', '같은 채널에서'],
      ['session.inbox.list', '같은 채널에서'],
      ['session.active', '같은 채널에서']
    ])('%s에 답이 없으면 기다리고, 멈추면 돌려준 뒤 %s 다음 질문에 답한다', async (name, where) => {
      let silent = true
      disturb(server, (call) => {
        if (call !== name || !silent) return undefined
        silent = false
        return { silent: 'lost' }
      })
      const extra = { sessionId: 'old', model: 'mock/m2' }
      let c = open(extra)
      const settled = vi.fn()
      const first = c.send('새 질문').catch((error) => error)
      void first.then(settled)
      await vi.waitFor(() => expect(silent).toBe(false))
      await vi.advanceTimersByTimeAsync(60_000)
      expect(settled).not.toHaveBeenCalled()
      await c.live.interrupt()
      expect(acpPromptUnsent(await first)).toBe('retry')
      if (where === '닫고 새 채널에서') {
        await c.close()
        c = open(extra)
      }
      const answered: string[] = []
      server.reply = (run) => {
        answered.push(...run.texts)
        run.text('ok')
      }
      const second = c.send('새 질문 둘')
      await vi.advanceTimersByTimeAsync(1_000)
      await second
      expect(c.lines.at(-1)).toBe('idle end_turn')
      expect(answered).toEqual(['새 질문 둘'])
      expect(server.calls.filter((call) => call.startsWith('session.prompt'))).toHaveLength(1)
      expect(server.session('old').inbox).toEqual([])
    })

    it('답은 오는데 5초가 지난 뒤에도 남아 있으면 이유와 함께 돌려주고, 다음 질문은 새 채널로 보내게 한다', async () => {
      server.session('old').running = new AbortController()
      const c = open({ sessionId: 'old' })
      const first = c.send('새 질문').catch((error) => error)
      await vi.advanceTimersByTimeAsync(5_200)
      const error = await first
      // 새 채널에서도 같은 일이 되풀이되므로 앱이 알아서 다시 보내게 하지 않는다
      expect(acpPromptUnsent(error)).toBe('retry')
      expect(error.message).toBe('OpenCode가 답변을 멈추지 않았습니다.')
      const next = await c.send('새 질문 둘').catch((error) => error)
      expect(acpPromptUnsent(next)).toBe('restart')
      expect(server.calls.filter((call) => call.startsWith('session.prompt'))).toEqual([])
      server.session('old').running = undefined
      await vi.advanceTimersByTimeAsync(200)
      await c.close()
    })
  })

  describe('첫 질문에 답한 뒤 요청 하나에 답이 없다', () => {
    const LIST = 'command.list'
    const PUT = 'experimental.session.instructions.entry.put'
    /** 첫 질문에 답한 뒤 처음 온 `name`에 답하지 않는다. */
    const silence = async (
      name: string
    ): Promise<{ c: Conversation; unanswered: () => string[] }> => {
      let silent = false
      const unanswered = disturb(server, (call) => {
        if (!silent || call !== name) return undefined
        silent = false
        return { silent: 'lost' }
      })
      const c = open({}, { instructions: 'SESSION' })
      await c.send('첫째')
      await c.idles(1)
      await until(() => !server.session(c.sessionId).entries.size)
      silent = true
      return { c, unanswered }
    }

    it.each(['session.get', LIST])(
      '%s: 멈추면 질문을 바로 돌려주고 그 요청을 끊는다. 다음 질문은 같은 채널에서 답한다',
      async (name) => {
        const { c, unanswered } = await silence(name)
        const second = c.send('/둘째').catch((error) => error)
        await until(() => unanswered().includes(name))
        await c.live.interrupt()
        expect(acpPromptUnsent(await second)).toBe('retry')
        expect(unanswered()).toEqual([])
        await c.send('셋째')
        await c.idles(2)
      }
    )

    it('닫으면 그 답을 기다리던 질문도 바로 돌아온다', async () => {
      const { c, unanswered } = await silence(LIST)
      const second = c.send('/hey').catch((error) => error)
      await until(() => unanswered().includes(LIST))
      await c.close()
      expect(acpPromptUnsent(await second)).toBeDefined()
    })

    it('닫을 때 멈춘 질문의 지시문이 들어가기를 5초 기다리고, 그 뒤에는 요청을 남기지 않는다', async () => {
      const { c, unanswered } = await silence(PUT)
      const second = c.send('둘째').catch((error) => error)
      await until(() => unanswered().includes(PUT))
      await c.live.interrupt()
      expect(acpPromptUnsent(await second)).toBe('retry')
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
      try {
        const closing = c.close()
        await vi.advanceTimersByTimeAsync(4_900)
        expect(unanswered()).toEqual([PUT])
        await vi.advanceTimersByTimeAsync(200)
        await closing
        expect(unanswered()).toEqual([])
      } finally {
        vi.useRealTimers()
      }
    })
  })

  it('D6: session.prompt가 답하지 않을 때 멈추면 5초 뒤 질문이 실패로 끝난다', async () => {
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    server.before = (name) =>
      name === 'session.prompt' ? new Promise<never>(() => undefined) : undefined
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    try {
      const second = c.send('둘째').catch((error) => error)
      for (let i = 0; i < 20 && !server.calls.includes('session.prompt 둘째'); i++) {
        await vi.advanceTimersByTimeAsync(10)
      }
      expect(server.calls).toContain('session.prompt 둘째')
      const stopping = c.live.interrupt()
      await vi.advanceTimersByTimeAsync(5_100)
      await stopping
      const error = await second
      expect(acpPromptUnsent(error)).toBe('failed')
      expect(error.message).toBe('OpenCode가 답변을 멈추지 않았습니다.')
      await vi.advanceTimersByTimeAsync(200)
      await c.close()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('verify 5 회귀 (D10 · D11)', () => {
  function openRejecting(extra: Partial<TurnRequest> = {}): {
    c: Conversation
    rejectNext(): Promise<void>
  } {
    let pending: PromiseWithResolvers<string> | undefined
    const channel = openCodeChannel(
      { sessionId: null, text: '', cwd: '/work', extensions: { skills: [] }, ...extra },
      {
        connect: () => connection(),
        instructions: 'SESSION',
        autoApprove: () => false
      }
    )
    const c = converse(channel, () => {
      pending = Promise.withResolvers<string>()
      return pending.promise
    })
    conversations.push(c)
    return {
      c,
      rejectNext: async () => {
        await until(() => pending !== undefined)
        pending!.resolve('reject_once')
      }
    }
  }

  it('D10: 채널 묶음 재전송 중 끊기고 백그라운드 결과가 앞 입력을 들여도 본 질문을 retry로 돌려주지 않는다', async () => {
    const holdTurn2 = Promise.withResolvers<void>()
    const seen: string[] = []
    server.reply = async (run) => {
      const joined = run.texts.join(' ')
      seen.push(joined)
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      if (joined.includes('<결과>')) await run.until(holdTurn2.promise)
      run.text('답')
    }
    const { c, rejectNext } = openRejecting()
    await c.send('첫째')
    await until(() => c.asked.length === 1)
    const first = c.send('앞', { _meta: { 'com.orcinus-orca/prelude': true } })
    const second = c.send('본문')
    await until(() => server.session(c.sessionId).inbox.length === 2)
    const holdFirstCancel = Promise.withResolvers<void>()
    let cancels = 0
    server.before = (name) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 1) return holdFirstCancel.promise
      }
      return undefined
    }
    await rejectNext()
    await until(() => cancels === 2 && server.session(c.sessionId).inbox.length === 1)
    await pause(15)
    server.disconnect()
    server.synthetic(c.sessionId, '<결과>')
    await until(() => seen.some((text) => text.includes('<결과>')))
    holdFirstCancel.resolve()
    await pause(10)
    server.reconnect()
    await until(() => server.calls.includes('session.active'))
    holdTurn2.resolve()
    const answers = await Promise.all([first, second])
    expect(answers).toHaveLength(2)
    await until(
      () => !server.session(c.sessionId).running && server.session(c.sessionId).entries.size === 0
    )
    expect(seen.filter((text) => text.includes('본문'))).toHaveLength(1)
  })

  it('D11: 채널 prelude 묶음에서 백그라운드 결과가 본문만 먼저 들여도 앞 입력이 resume: true로 깨워 끝난다', async () => {
    const seen: string[] = []
    server.reply = async (run) => {
      seen.push(run.texts.join(' '))
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    const { c, rejectNext } = openRejecting()
    await c.send('첫째')
    await until(() => c.asked.length === 1)
    const first = c.send('앞', { _meta: { 'com.orcinus-orca/prelude': true } })
    const second = c.send('본문')
    await until(() => server.session(c.sessionId).inbox.length === 2)
    const holdSecondCancel = Promise.withResolvers<void>()
    const holdRequeue = Promise.withResolvers<void>()
    let cancels = 0
    let requeued = false
    server.before = (name, input) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 2) return holdSecondCancel.promise
      }
      if (name === 'session.prompt' && input.text === '앞' && cancels > 0) {
        requeued = true
        return holdRequeue.promise
      }
      return undefined
    }
    await rejectNext()
    await until(() => cancels === 2 && server.session(c.sessionId).inbox.length === 1)
    await pause(15)
    expect(requeued).toBe(false)
    server.synthetic(c.sessionId, '<결과>')
    await until(() => requeued && !server.session(c.sessionId).running)
    holdSecondCancel.resolve()
    holdRequeue.resolve()
    await expect(Promise.all([first, second])).resolves.toHaveLength(2)
    await c.idles(3)
    expect(server.session(c.sessionId).inbox).toEqual([])
    await until(() => server.session(c.sessionId).entries.size === 0)
    expect(seen).toEqual(['첫째', '본문 <결과>', '앞'])
  })

  it('D11: 복구 문맥과 슬래시 명령 묶음에서 명령만 먼저 들어가도 문맥 입력이 resume: true로 깨워 끝난다', async () => {
    const onPrompt = vi.fn()
    server.reply = async (run) => {
      if (run.texts[0] === '첫째') {
        await run.ask('shell')
        return
      }
      run.text('답')
    }
    const { c, rejectNext } = openRejecting({
      promptUuid: 'k-cmd',
      recovery: { history: 'OLD', freshStart: true, onPrompt }
    })
    await c.send('첫째')
    await until(() => c.asked.length === 1)
    const cmd = c.send('/hey 둘째', { idempotencyKey: 'k-cmd' })
    await until(() => server.session(c.sessionId).inbox.length === 2)
    const holdSecondCancel = Promise.withResolvers<void>()
    const holdRequeue = Promise.withResolvers<void>()
    let cancels = 0
    let requeued = false
    server.before = (name, input) => {
      if (name === 'session.inbox.cancel') {
        cancels += 1
        if (cancels === 2) return holdSecondCancel.promise
      }
      if (name === 'session.synthetic' && String(input.text).includes('OLD') && cancels > 0) {
        requeued = true
        return holdRequeue.promise
      }
      return undefined
    }
    await rejectNext()
    await until(() => cancels === 2 && server.session(c.sessionId).inbox.length === 1)
    await pause(15)
    expect(requeued).toBe(false)
    server.synthetic(c.sessionId, '<결과>')
    await until(() => requeued && !server.session(c.sessionId).running)
    holdSecondCancel.resolve()
    holdRequeue.resolve()
    await expect(cmd).resolves.toMatchObject({ messageId: expect.stringMatching(/^msg_/) })
    expect(onPrompt).toHaveBeenCalledOnce()
    expect(server.session(c.sessionId).inbox).toEqual([])
    await until(() => server.session(c.sessionId).entries.size === 0)
  })
})

describe('화면의 목록', () => {
  const mcpRow = {
    id: 'docs',
    name: 'docs',
    kind: 'mcp',
    status: 'connected',
    enabled: true,
    canToggle: false
  } as const
  const lists = (): Record<string, unknown> => {
    const plugin = { source: { type: 'package', target: 'mine' }, state: { status: 'active' } }
    Object.assign(server.client, { plugin: { list: async () => ({ data: [plugin] }) } })
    server.skills = [{ id: 'skill-1', name: 'notes', path: '/none/SKILL.md' }] as never
    return { mcp: fakeMcp({ read: async () => [mcpRow] }) }
  }

  const empty = { state: 'disconnected', items: [] }

  it('대화가 열리기 전과 닫힌 뒤에는 비어 있다. 닫힌 뒤에는 서버에 묻지 않는다', async () => {
    const c = open({}, lists())
    expect(await c.live.nativeResources!()).toEqual(empty)
    await c.send('질문')
    await c.idles(1)
    await c.close()
    server.calls.length = 0
    expect(await c.live.nativeResources!()).toEqual(empty)
    expect(server.calls).toEqual([])
  })

  it('읽는 중에 닫혔거나 서버가 끝났으면 비어 있다', async () => {
    const c = open()
    await c.send('질문')
    await c.idles(1)
    expect(await c.live.nativeResources!()).toMatchObject({ state: 'connected', items: [] })
    const gate = Promise.withResolvers<void>()
    server.before = (name) => (name === 'command.list' ? gate.promise : undefined)
    const reading = c.live.nativeResources!()
    await until(() => server.calls.includes('command.list'), '읽기를 시작함')
    server.crash()
    await c.ended
    gate.resolve()
    expect(await reading).toEqual(empty)
    expect(await c.live.nativeResources!()).toEqual(empty)
  })

  it('MCP와 플러그인과 명령과 고를 것을 함께 낸다', async () => {
    const c = open({}, lists())
    await c.send('질문')
    await c.idles(1)
    const shown = await c.live.nativeResources!()
    expect(shown).toMatchObject({
      state: 'connected',
      generation: c.live.providerGeneration,
      items: [mcpRow, { kind: 'plugin', name: 'mine', status: 'enabled' }],
      commands: [
        { name: 'hey', skill: false },
        { name: 'notes', skill: false }
      ],
      composer: {
        agents: [{ name: 'build' }, { name: 'plan' }],
        models: [
          { id: 'mock/m1', variants: [] },
          { id: 'mock/m2', variants: ['deep'] }
        ]
      }
    })
    expect(shown).toMatchObject({ partial: false, configurationPending: false })
    expect(c.live.nativeResourcesApplied!('any')).toBe(true)
  })

  it('하나를 읽지 못하면 앞서 읽은 것을 보이고 일부라고 알린다', async () => {
    const { mcp } = lists() as { mcp: OpenCodeMcp }
    const c = open({}, { mcp })
    await c.send('질문')
    await c.idles(1)
    const before = await c.live.nativeResources!()
    server.before = (name) => {
      if (/^(agent|model|command)\.list$/.test(name)) throw transport()
    }
    mcp.read = () => Promise.reject(new Error('끊김'))
    Object.assign(server.client, { plugin: { list: async () => ({ data: [] }) } })
    expect(await c.live.nativeResources!()).toEqual({
      ...before,
      items: [mcpRow],
      partial: true
    })
  })

  it('아직 적용하지 못한 MCP가 있으면 알린다', async () => {
    const { mcp } = lists() as { mcp: OpenCodeMcp }
    mcp.pending = async () => true
    const c = open({}, { mcp })
    await c.send('질문')
    await c.idles(1)
    expect(await c.live.nativeResources!()).toMatchObject({ configurationPending: true })
  })
})

import { homedir } from 'node:os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TurnRequest } from '../../common/turn'
import { OpenCodeAdapter } from './adapter'
import { untilAborted } from './client'
import { converse } from './conversation.testfixture'
import { FakeOpenCode, refusal } from './fake-server.testfixture'

let server: FakeOpenCode
let adapter: OpenCodeAdapter
beforeEach(() => {
  server = new FakeOpenCode()
  adapter = new OpenCodeAdapter(server.servers, () => undefined)
})
afterEach(() => void vi.useRealTimers())
const settings = {
  providerKey: 'mock',
  provider: 'mock',
  sourceRevision: '1',
  settings: { model: 'mock/m1' }
}

describe('설치 상태', () => {
  it.each([
    [
      { usable: true, path: '/bin/opencode', version: '2.6.7' },
      { installed: true, binPath: '/bin/opencode', version: '2.6.7' }
    ],
    [
      { usable: false, reason: 'missing', message: '설치해 주세요.' },
      { installed: false, reason: 'missing' }
    ],
    [
      { usable: false, reason: 'unsupported', path: '/bin/opencode', version: '1.18.27' },
      { installed: true, reason: 'unsupported', binPath: '/bin/opencode' }
    ]
  ])('%j', async (cli, expected) => {
    Object.assign(server.servers, { cli: async () => cli })
    expect(await adapter.isInstalled()).toMatchObject(expected)
  })

  it('앱이 대신 설치하지 않고 할 일을 알린다', async () => {
    const cli = { usable: false, reason: 'missing', message: '설치해 주세요.' }
    Object.assign(server.servers, { cli: async () => cli })
    const steps: unknown[] = []
    for await (const step of adapter.install()) steps.push(step)
    expect(steps).toEqual([{ step: 'failed', error: '설치해 주세요.', done: true }])
  })
})

it('설정이 바뀌면 새 대화는 새 서버에서 시작한다', () => {
  adapter.extensionsChanged()
  expect(server.calls).toEqual(['retireAll'])
})

describe('대화를 연다', () => {
  const open = (extra: Partial<TurnRequest>): ReturnType<typeof converse> =>
    converse(
      adapter.sendMessage({
        sessionId: null,
        text: '',
        cwd: '/work',
        extensions: { skills: [] },
        openOnly: true,
        ...extra
      }),
      () => 'allow_once'
    )

  it('복구한 대화는 서버의 ID로 말하고 앱의 ID로 알린다', async () => {
    const c = open({ sessionId: 'app', nativeSessionId: 'native' })
    await c.send('질문', { sessionId: 'app' })
    await c.idles(1)
    expect(server.inputs.filter(({ name }) => name === 'session.prompt')).toMatchObject([
      { sessionID: 'native' }
    ])
    expect(new Set(c.updates.map(({ sessionId }) => sessionId))).toEqual(new Set(['app']))
    await c.close()
  })

  it('쓰던 대화는 그 ID로 잇고, 요청이 고른 것과 서버에 넘길 것을 그대로 넘긴다', async () => {
    const c = open({
      sessionId: 'old',
      model: 'mock/m2',
      env: { A: '1' },
      providerSettings: settings,
      extensions: { skills: [], systemPromptParts: { shared: 'SHARED', session: 'SESSION' } }
    })
    await c.send('질문', { sessionId: 'old' })
    await c.idles(1)
    expect(server.acquired).toMatchObject([
      {
        engine: 'mock',
        config: settings.settings,
        env: { A: '1' },
        cwd: '/work',
        instructions: 'SHARED'
      }
    ])
    expect([...server.sessions.keys()]).toEqual(['old'])
    expect(server.session('old').model).toMatchObject({ id: 'm2' })
    expect(server.inputs.find(({ name }) => name === 'instructions.put')?.value).toBe('SESSION')
    await c.close()
    expect(server.calls.slice(-2)).toEqual(['folder.release', 'server.release'])
  })

  it('나누지 않은 지시문은 대화에 넣는다', async () => {
    const c = open({ extensions: { skills: [], systemPromptAppend: 'ALL' } })
    await c.send('질문')
    await c.idles(1)
    expect(server.acquired[0]).toMatchObject({ engine: '', instructions: undefined })
    expect(server.inputs.find(({ name }) => name === 'instructions.put')?.value).toBe('ALL')
    await c.close()
  })

  it('폴더를 열지 못하면 서버를 놓는다', async () => {
    const lease = await server.servers.acquire({ engine: '' })
    lease.folders.acquire = vi.fn(() => Promise.reject(new Error('폴더가 없습니다.')))
    vi.spyOn(server.servers, 'acquire').mockResolvedValue(lease)
    const c = open({})
    await expect(c.send('질문')).rejects.toBeDefined()
    expect(server.released).toBe(1)
    await c.ended
  })
})

describe('한 번 쓰는 요청', () => {
  const complete = (extra: object = {}): Promise<string> =>
    adapter.complete({ prompt: '제목', cwd: '/work', providerSettings: settings, ...extra })

  it('고른 모델로 묻고 대화를 지운다', async () => {
    expect(await complete({ model: 'mock/m2' })).toBe('generated')
    expect(server.acquired).toMatchObject([
      { engine: 'mock', config: settings.settings, cwd: '/work' }
    ])
    const names = server.inputs.map(({ name }) => name)
    expect(names).toEqual(['model.list', 'session.create', 'session.generate', 'session.remove'])
    expect(server.inputs[1]).toMatchObject({
      location: { directory: '/work' },
      title: 'Orcinus orca',
      model: { providerID: 'mock', id: 'm2' }
    })
    expect(server.sessions.size).toBe(0)
    expect(server.calls.slice(-2)).toEqual(['folder.release', 'server.release'])
  })

  it('폴더를 모르면 홈 폴더에서 묻는다', async () => {
    await complete({ cwd: undefined })
    expect(server.acquired[0].cwd).toBe(homedir())
  })

  it.each([
    ['session.generate', refusal('InvalidRequestError', { kind: 'x' }), /응답이 실패/],
    ['session.create', refusal('InvalidRequestError', { kind: 'x' }), /응답이 실패/]
  ])('%s이(가) 실패해도 원문을 내보내지 않고 대화와 서버를 놓는다', async (at, error, message) => {
    server.before = (name) => {
      if (name === at) throw error
    }
    const failure = await complete().catch((error: Error) => error.message)
    expect(failure).toMatch(message)
    expect(failure).not.toContain('secret')
    expect(server.sessions.size).toBe(0)
    expect(server.released).toBe(1)
  })
})

describe('앱을 끈다', () => {
  const talk = async (): Promise<void> => {
    const c = converse(
      adapter.sendMessage({
        sessionId: null,
        text: '',
        cwd: '/work',
        extensions: { skills: [] },
        openOnly: true
      }),
      () => 'allow_once'
    )
    await c.send('질문')
    await c.idles(1)
  }

  it('대화를 모두 끝낸 뒤에 서버를 닫는다', async () => {
    await talk()
    await talk()
    await adapter.close()
    expect(server.released).toBe(2)
    expect(server.calls.at(-1)).toBe('servers.close')
  })

  it('끝나지 않는 대화는 1초까지만 기다린다', async () => {
    await talk()
    server.before = (name) => (name === 'session.active' ? new Promise(() => undefined) : undefined)
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const closed = adapter.close()
    await vi.advanceTimersByTimeAsync(999)
    expect(server.calls).not.toContain('servers.close')
    await vi.advanceTimersByTimeAsync(1)
    await closed
    expect(server.calls.at(-1)).toBe('servers.close')
  })
})

it('분류한 오류에 서버의 원문이 없다', () => {
  const error = adapter.classifyError(refusal('InvalidRequestError', { kind: 'x' }))
  expect(error.message).not.toContain('secret')
})

describe('대화가 아닌 일', () => {
  const mcp = { activate: vi.fn(), read: vi.fn(async () => [{ id: 'docs' }]) }
  beforeEach(() => {
    vi.clearAllMocks()
    adapter = new OpenCodeAdapter(
      server.servers,
      () => undefined,
      () => 'SHARED'
    )
    Object.assign(server.client, { plugin: { list: async () => ({ data: [] }) } })
    const { acquire } = server.servers
    server.servers.acquire = async (request) => {
      const lease = await acquire(request)
      const folder = lease.folders.acquire
      lease.folders.acquire = async (...input) => ({ ...(await folder(...input)), mcp }) as never
      return lease
    }
    Object.assign(server.servers, { directory: '/data' })
  })
  const wait = new AbortController().signal

  it('입력란은 대화와 같은 지시문으로 서버를 잡고, 입력하려 할 때만 MCP를 연결한다', async () => {
    const lease = await adapter.prepareComposer({ cwd: '/work', providerSettings: settings })
    expect(server.acquired).toMatchObject([
      { engine: 'mock', config: settings.settings, cwd: '/work', instructions: 'SHARED' }
    ])
    expect(lease.signal).toBe(server.end.signal)
    expect(await lease.read('agents', wait)).toEqual([{ name: 'build' }, { name: 'plan' }])
    expect((await lease.read('models', wait)).map(({ id }) => id)).toEqual(['mock/m1', 'mock/m2'])
    expect(await lease.read('plugins', wait)).toEqual([])
    expect(await lease.read('mcp', wait, true)).toEqual([{ id: 'docs' }])
    expect(mcp.read).toHaveBeenCalledWith(wait, true)
    expect(mcp.activate).not.toHaveBeenCalled()
    lease.activate!()
    expect(mcp.activate).toHaveBeenCalledOnce()
    expect(server.released).toBe(0)
    await lease.release()
    expect(server.calls.slice(-2)).toEqual(['folder.release', 'server.release'])
  })

  it('입력란을 두 번 열면 다른 것으로 알린다', async () => {
    const open = async (): Promise<string> =>
      (await adapter.prepareComposer({ cwd: '/work' })).generation
    expect(await open()).not.toBe(await open())
  })

  it('엔진 없이 제공자의 모델만 읽고 서버를 놓는다', async () => {
    const env = { A: '1' }
    server.models.push({ providerID: 'mocker', id: 'm3', variants: [] })
    const models = await adapter.listProviderModels('mock', { signal: wait, env })
    expect(models.map(({ id }) => id)).toEqual(['mock/m1', 'mock/m2'])
    expect(server.acquired).toMatchObject([
      { engine: '', config: undefined, env, cwd: '/data', instructions: 'SHARED' }
    ])
    await expect(adapter.listProviderModels('none', { signal: wait })).rejects.toThrow("'none'")
    expect(server.released).toBe(2)
  })

  it('멈추면 서버를 기다리던 일도 그만둔다', async () => {
    server.servers.acquire = (_request, signal) =>
      untilAborted(new Promise<never>(() => undefined), signal!)
    const stop = new AbortController()
    const models = adapter.listProviderModels('mock', { signal: stop.signal })
    stop.abort(new Error('멈춤'))
    await expect(models).rejects.toThrow('멈춤')
  })

  it('제목도 대화와 같은 지시문으로 서버를 잡는다', async () => {
    await adapter.complete({ prompt: '제목', cwd: '/work' })
    expect(server.acquired).toMatchObject([{ instructions: 'SHARED' }])
  })

  it('켜고 끈 값을 서버에 맞추고, 서버가 바꾼 것을 알린다', async () => {
    const reconcile = vi.fn(async () => undefined)
    Object.assign(server.servers, { reconcile })
    await adapter.reconcileConnections()
    expect(reconcile).toHaveBeenCalledOnce()
    const listener = vi.fn()
    adapter.onResourcesChanged(listener)
    server.servers.changed!()
    expect(listener).toHaveBeenCalledOnce()
  })
})

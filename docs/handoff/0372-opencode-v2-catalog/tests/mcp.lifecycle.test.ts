// 0372 ST-01 — 폴더 하나의 MCP 수명주기 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 실제 CLI로는 만들 수 없는 순서를, 실측한 규칙을 흉내 내는 서버로 만든다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { builtin, DIRECTORY, FakeMcpServer, local, type FakeStatus } from './mcp.testfixture'
import type { OpenCodeFolderMcp } from './mcp'
import { until } from './fake-server.testfixture'

let server: FakeMcpServer
let mcp: OpenCodeFolderMcp
const never = new AbortController().signal
/** 질문 하나. 그 질문에서 뺀 MCP를 돌려준다. */
const ask = (mentioned: string[] = [], signal = never): Promise<readonly string[]> =>
  mcp.submit(signal, async (excluded) => excluded, mentioned)
const settled = (): Promise<unknown> =>
  until(() => !Object.values(server.status()).includes('pending'), '연결이 모두 끝남')
const status = async (id: string): Promise<string | undefined> =>
  (await mcp.read(never)).find((item) => item.id === id)?.status

beforeEach(() => {
  server = new FakeMcpServer()
  mcp = server.open()
})
afterEach(() => {
  mcp.close()
  vi.useRealTimers()
})

describe('연결을 시작한다', () => {
  it('열어 보기만 하면 아무 요청도 하지 않는다', async () => {
    server.global = { docs: local('docs') }
    expect(await mcp.read(never)).toEqual([])
    expect(await mcp.pending()).toBe(false)
    await mcp.reconcile()
    server.updated()
    expect(server.calls).toEqual([])
  })

  it('모두 꺼진 채로 등록하고, 켠 것만 한 번 연결한다', async () => {
    server.global = { docs: local('docs'), off: local('off', { disabled: true }) }
    server.project = { own: local('own') }
    mcp.activate()
    mcp.activate()
    await ask()
    await ask()
    expect(server.changes.sort()).toEqual([
      'add docs',
      'add off',
      'add own',
      'connect docs',
      'connect own'
    ])
    expect(await mcp.read(never)).toMatchObject([
      { id: 'docs', status: 'connected', enabled: true },
      { id: 'off', status: 'disabled', enabled: false },
      { id: 'own', status: 'connected', enabled: true }
    ])
  })

  it('연결을 기다리지 않고 보낸다. 언급한 것과 앱에서 켠 것만 끝까지 기다린다', async () => {
    const slow = Promise.withResolvers<FakeStatus>()
    server.outcome = () => slow.promise
    server.global = { docs: local('docs'), notes: local('notes') }
    expect(await ask()).toEqual([])
    expect(await status('docs')).toBe('pending')
    let answered = false
    const waiting = ask(['docs']).then((excluded) => {
      answered = true
      return excluded
    })
    await until(() => server.calls.filter((call) => call === 'config').length === 2, '둘째 질문')
    await new Promise((done) => setTimeout(done, 50))
    expect(answered).toBe(false)
    slow.resolve('failed')
    expect(await waiting).toEqual(['docs'])

    server.choices = { 'mcp:notes': true }
    expect(await ask()).toEqual(['notes'])
    server.outcome = () => 'connected'
    expect(await ask(['docs'])).toEqual([])
  })

  it('앱이 관리하는 MCP는 언급하는 이름으로 기다린다', async () => {
    const connected = Promise.withResolvers<FakeStatus>()
    server.outcome = () => connected.promise
    server.managed = builtin('wiki')
    mcp.close()
    mcp = server.open()
    await ask()
    const [alias] = server.servers.keys()
    expect(mcp.references()).toEqual({ wiki: alias })
    let sent = false
    const waiting = ask(['wiki']).then((excluded) => {
      sent = true
      return excluded
    })
    await new Promise((done) => setTimeout(done, 50))
    expect(sent).toBe(false)
    connected.resolve('failed')
    expect(await waiting).toEqual([alias])
  })
})

describe('바뀐 것을 맞춘다', () => {
  it('답변하는 동안에는 끈 것을 해제하지 않고 그 도구만 막는다', async () => {
    server.global = { docs: local('docs') }
    let answering = true
    const forget = mcp.observe(() => answering)
    await ask()
    await settled()
    server.choices = { 'mcp:docs': false }
    await mcp.reconcile()
    expect(server.changes).not.toContain('disconnect docs')
    expect(await mcp.pending()).toBe(true)
    expect(await ask()).toEqual(['docs'])
    answering = false
    await mcp.reconcile()
    expect(server.status()).toEqual({ docs: 'disabled' })
    expect(await mcp.pending()).toBe(false)
    expect(await ask()).toEqual([])

    answering = true
    server.choices = {}
    await ask()
    await settled()
    server.choices = { 'mcp:docs': false }
    // 끝난 대화는 더 묻지 않는다
    forget()
    await mcp.reconcile()
    expect(server.status()).toEqual({ docs: 'disabled' })
  })

  it('이 폴더의 설정이 바뀌면 답변 중이어도 바로 맞춘다', async () => {
    server.project = { docs: local('docs'), old: local('old'), same: local('same') }
    mcp.observe(() => true)
    await ask()
    await settled()
    server.calls.length = 0
    server.project = { docs: local('new'), same: local('same'), added: local('added') }
    server.updated('/other')
    server.updated(DIRECTORY)
    await until(() => server.servers.get('added')?.status === 'connected', '더한 것이 연결됨')
    await until(() => server.servers.get('docs')?.status === 'connected', '고친 것이 연결됨')
    expect(server.changes.sort()).toEqual([
      'add added',
      'add docs',
      'connect added',
      'connect docs',
      'remove old'
    ])
    expect(server.servers.get('docs')?.config).toMatchObject({ command: ['new'] })
  })

  it('연결하는 중에 바뀐 것은 그 시도가 끝난 뒤에 맞춘다', async () => {
    const first = Promise.withResolvers<FakeStatus>()
    server.outcome = () => first.promise
    server.global = { docs: local('docs') }
    await ask()
    server.global = { docs: local('new') }
    await mcp.reconcile()
    server.choices = { 'mcp:docs': false }
    await mcp.reconcile()
    expect(server.changes).toEqual(['add docs', 'connect docs'])
    first.resolve('connected')
    await until(() => server.changes.length === 3, '한 번에 맞춤')
    await settled()
    expect(server.changes.at(-1)).toBe('add docs')
    expect(server.servers.get('docs')).toMatchObject({
      config: { command: ['new'] },
      status: 'disabled'
    })
  })

  it('서버가 폴더를 닫았다 열면 다시 등록한다', async () => {
    server.global = { docs: local('docs') }
    await ask()
    await settled()
    server.reopen()
    await ask()
    await settled()
    expect(server.status()).toEqual({ docs: 'connected' })
    expect(server.changes).toEqual(['add docs', 'connect docs', 'add docs', 'connect docs'])
  })
})

describe('실패한 연결', () => {
  const connects = (): number => server.changes.filter((call) => call === 'connect docs').length

  it('바로 실패한 것은 다음 질문이 다시 시도한다', async () => {
    server.outcome = () => 'failed'
    server.global = { docs: local('docs') }
    await ask()
    await settled()
    expect(await status('docs')).toBe('failed')
    expect(await ask()).toEqual([])
    await settled()
    expect(connects()).toBe(2)
    // 설정이나 켜고 끈 값이 바뀐 것만으로는 다시 시도하지 않는다
    await mcp.reconcile()
    expect(connects()).toBe(2)
  })

  it('늦게 실패한 것은 언급하거나 켜거나 새로 고칠 때만 다시 시도한다', async () => {
    const now = vi.spyOn(performance, 'now')
    const fail = async (work: () => Promise<unknown>): Promise<void> => {
      const attempt = Promise.withResolvers<FakeStatus>()
      server.outcome = () => attempt.promise
      now.mockReturnValue(1_000)
      const done = work()
      const before = connects()
      await until(() => server.status().docs === 'pending' || connects() > before, '연결을 시작함')
      now.mockReturnValue(3_001)
      attempt.resolve('failed')
      await done
      await settled()
    }
    server.global = { docs: local('docs') }
    await fail(() => ask())
    await ask()
    expect(connects()).toBe(1)
    await fail(() => ask(['docs']))
    expect(connects()).toBe(2)
    await fail(() => mcp.read(never, true))
    expect(connects()).toBe(3)
    server.choices = { 'mcp:docs': true }
    await fail(() => ask())
    expect(connects()).toBe(4)
    now.mockRestore()
  })

  it('상태를 알 수 없으면 모든 MCP를 막고 보낸다', async () => {
    server.global = { docs: local('docs'), notes: local('notes') }
    await ask()
    await settled()
    server.before = (call) => {
      if (call === 'list') throw new Error('secret')
    }
    expect([...(await ask())].sort()).toEqual(['docs', 'notes'])
    expect(await status('docs').catch(() => '오류')).toBe('오류')
  })

  it('끄지 못한 것은 이번 질문에서 막는다', async () => {
    server.global = { docs: local('docs'), notes: local('notes') }
    await ask()
    await settled()
    server.choices = { 'mcp:docs': false, 'mcp:notes': false }
    server.before = (call) => {
      if (call === 'disconnect docs') throw new Error('secret')
    }
    expect(await ask()).toEqual(['docs'])
    expect(server.status()).toEqual({ docs: 'connected', notes: 'disabled' })
  })
})

describe('기다리기를 그만둔다', () => {
  it('질문을 취소해도 하던 등록은 끝까지 한다', async () => {
    const gate = Promise.withResolvers<void>()
    server.global = { docs: local('docs') }
    server.before = (call) => (call === 'add docs' ? gate.promise : undefined)
    const cancel = new AbortController()
    const waiting = ask([], cancel.signal)
    await until(() => server.changes.length, '등록을 시작함')
    cancel.abort(new Error('취소'))
    await expect(waiting).rejects.toThrow('취소')
    gate.resolve()
    await until(() => server.status().docs === 'connected', '연결됨')
    expect(server.changes).toEqual(['add docs', 'connect docs'])
  })

  it('폴더를 닫은 뒤에는 설정이 바뀌어도 요청하지 않는다. 요청하면 서버가 폴더를 다시 연다', async () => {
    server.global = { docs: local('docs') }
    await ask()
    await settled()
    server.calls.length = 0
    mcp.close()
    expect(server.subscriptions).toBe(0)
    server.updated(DIRECTORY)
    await new Promise((done) => setTimeout(done, 20))
    expect(server.calls).toEqual([])
  })

  it('서버가 끝나면 기다리던 질문이 그 까닭으로 끝나고, 더 요청하지 않는다', async () => {
    server.outcome = () => new Promise(() => undefined)
    server.global = { docs: local('docs') }
    const waiting = ask(['docs'])
    await until(() => server.changes.includes('connect docs'), '연결을 시작함')
    expect(server.subscriptions).toBe(1)
    server.end.abort(new Error('서버가 끝났다'))
    await expect(waiting).rejects.toThrow('서버가 끝났다')
    expect(server.subscriptions).toBe(0)
    await expect(ask()).rejects.toThrow('서버가 끝났다')
  })
})

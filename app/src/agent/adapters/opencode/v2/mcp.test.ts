import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ManagedMcpSnapshot } from '../../../../node/adapters/common/managed-mcp'
import { reportError } from '../../../../node/infra/error-report'
import { openCodeMcpDefinitions, type OpenCodeFolderMcp } from './mcp'
import { FakeMcpServer, local, type FakeStatus } from './mcp.testfixture'
import { until } from './fake-server.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))
beforeEach(() => void vi.clearAllMocks())

describe('설정에서 MCP를 모은다', () => {
  type Entries = Parameters<typeof openCodeMcpDefinitions>[0]
  const document = (path: string | undefined, servers?: object, timeout?: object): object => ({
    type: 'document',
    ...(path ? { path } : {}),
    info: servers || timeout ? { mcp: { servers, timeout } } : {}
  })
  const collect = (...entries: object[]): { all: object; shared: object } => {
    const found = openCodeMcpDefinitions(entries as unknown as Entries, {
      path: '/app/policy.json'
    })
    return { all: Object.fromEntries(found.all), shared: Object.fromEntries(found.shared) }
  }
  const a = { type: 'local', command: ['a'] }
  const b = { type: 'local', command: ['b'] }

  it('같은 이름은 뒤 문서가 이기고, 시간 제한은 문서들의 기본값 위에 얹는다', () => {
    const { all } = collect(
      document('/home/opencode.json', { x: a, y: a }, { startup: 1, catalog: 2 }),
      { type: 'directory', path: '/home' },
      document('/app/policy.json'),
      document('/w/opencode.json', { x: { ...b, timeout: { startup: 9 } } }, { catalog: 3 }),
      document(undefined)
    )
    expect(all).toEqual({
      x: { ...b, timeout: { startup: 9, catalog: 3 } },
      y: { ...a, timeout: { startup: 1, catalog: 3 } }
    })
  })

  it('프로젝트의 문서는 앱의 파일과 경로 없는 문서 사이에 있다', () => {
    const { all, shared } = collect(
      document('/home/opencode.json', { home: a, both: a }),
      document('/app/policy.json', { app: a }),
      document('/w/opencode.json', { own: a, both: b }),
      document('/w/.opencode/opencode.json', { dot: a }),
      document(undefined, { engine: a }),
      document('/etc/opencode/opencode.json', { system: a })
    )
    expect(Object.keys(all).sort()).toEqual([
      'app',
      'both',
      'dot',
      'engine',
      'home',
      'own',
      'system'
    ])
    expect(Object.keys(shared).sort()).toEqual(['app', 'both', 'engine', 'home', 'system'])
    expect(all).toMatchObject({ both: b })
    expect(shared).toMatchObject({ both: a })
  })

  it('앱의 파일보다 앞에 있는 경로 없는 문서는 프로젝트의 범위를 바꾸지 않는다', () => {
    const { shared } = collect(
      document(undefined, { service: a }),
      document('/app/policy.json'),
      document('/w/opencode.json', { own: a }),
      document(undefined, { engine: a })
    )
    expect(Object.keys(shared)).toEqual(['service', 'engine'])
  })

  it('앱의 파일이 없으면 모두 전역이고, 경로 없는 문서가 없으면 끝까지 프로젝트다', () => {
    const own = document('/w/opencode.json', { own: a })
    expect(Object.keys(collect(own).shared)).toEqual(['own'])
    expect(Object.keys(collect(document('/app/policy.json'), own).shared)).toEqual([])
  })
})

describe('켜고 끈 값', () => {
  const ask = async (server: FakeMcpServer): Promise<object> => {
    const mcp = server.open()
    await mcp.submit(new AbortController().signal, async () => undefined, [])
    const items = await mcp.read(new AbortController().signal)
    mcp.close()
    return Object.fromEntries(
      items.map(({ id, enabled, controlReason }) => [id, controlReason ? '제한' : enabled])
    )
  }

  it('앱의 값은 전역과 정의가 같은 MCP에만 쓴다', async () => {
    const server = new FakeMcpServer()
    server.global = {
      off: local('off'),
      on: local('on', { disabled: true }),
      same: local('same'),
      other: local('other'),
      plain: local('plain')
    }
    server.project = {
      same: local('same', { disabled: true }),
      other: local('changed'),
      own: local('own')
    }
    server.choices = {
      'mcp:off': false,
      'mcp:on': true,
      'mcp:same': true,
      'mcp:other': false,
      'mcp:own': false
    }
    expect(await ask(server)).toEqual({
      off: false,
      on: true,
      same: true,
      other: '제한',
      plain: true,
      own: true
    })
    expect(server.status()).toMatchObject({ off: 'disabled', on: 'connected', other: 'connected' })

    server.controlled = false
    expect(await ask(server)).toMatchObject({ off: true, on: false, same: false, other: '제한' })
  })

  it('등록하지 못한 MCP는 까닭과 함께 보이고, 나머지는 그대로 쓴다', async () => {
    const server = new FakeMcpServer()
    server.global = { bad: local('bad'), good: local('good') }
    server.before = (call) => {
      if (call === 'add bad') throw new Error('secret')
    }
    expect(await ask(server)).toEqual({ bad: '제한', good: true })
    expect(server.status()).toEqual({ good: 'connected' })
  })
})

it.each<[FakeStatus, string]>([
  ['connected', 'connected'],
  ['failed', 'failed'],
  ['needs_auth', 'needs-auth']
])('연결 결과 %s는 화면에 %s로 보인다', async (outcome, shown) => {
  const server = new FakeMcpServer()
  server.outcome = () => outcome
  server.global = { docs: local('docs') }
  const mcp = server.open()
  mcp.activate()
  const { signal } = new AbortController()
  await until(async () => (await mcp.read(signal))[0]?.status === shown, shown)
  expect(reportError).not.toHaveBeenCalled()
  mcp.close()
})

describe('앱이 관리하는 MCP', () => {
  const user = { command: 'run', args: ['x'], env: { KEY: 'secret-value' } }
  type State = { snapshot: ManagedMcpSnapshot }
  const open = (server: FakeMcpServer): { state: State; mcp: OpenCodeFolderMcp } => {
    const state: State = { snapshot: { revision: 1, users: { mine: user }, plugins: new Map() } }
    server.managed = {
      peek: () => state.snapshot,
      snapshot: () => state.snapshot,
      acquire: async () => ({ endpoints: new Map(), release: async () => undefined })
    }
    return { state, mcp: server.open() }
  }
  const { signal } = new AbortController()

  it('연결하지 못하면 앱 전체에서 한 번만 알리고, 비밀값은 싣지 않는다', async () => {
    const server = new FakeMcpServer()
    server.outcome = () => 'failed'
    const { mcp, state } = open(server)
    const again = server.open()
    for (const folder of [mcp, again, mcp]) await folder.submit(signal, async () => undefined, [])
    await vi.waitFor(() => expect(reportError).toHaveBeenCalledTimes(1))
    const [report] = vi.mocked(reportError).mock.calls[0]
    expect(report).toMatchObject({ level: 'warn', data: { sourceId: 'mine' } })
    expect(JSON.stringify(report)).not.toContain('secret-value')
    // 정의를 고친 뒤에 다시 실패하면 다시 알린다
    state.snapshot = { ...state.snapshot, revision: 2 }
    await mcp.submit(signal, async () => undefined, [])
    await vi.waitFor(() => expect(reportError).toHaveBeenCalledTimes(2))
    mcp.close()
    again.close()
  })

  it('답변하는 동안에는 고친 정의를 쓰지 않고, 그렇다고 알린다', async () => {
    const server = new FakeMcpServer()
    const { mcp, state } = open(server)
    let answering = false
    mcp.observe(() => answering)
    await mcp.submit(signal, async () => undefined, [])
    const [alias] = [...server.servers.keys()]
    await until(() => server.status()[alias] === 'connected', '연결됨')
    answering = true
    state.snapshot = {
      ...state.snapshot,
      revision: 2,
      users: { mine: { ...user, command: 'new' } }
    }
    await mcp.reconcile()
    expect(server.servers.get(alias)?.config).toMatchObject({ command: ['run', 'x'] })
    expect(await mcp.pending()).toBe(true)
    answering = false
    await mcp.reconcile()
    expect(server.servers.get(alias)?.config).toMatchObject({ command: ['new', 'x'] })
    expect(await mcp.pending()).toBe(false)
    expect(await mcp.read(signal)).toMatchObject([
      { id: alias, name: 'mine', origin: 'orcinus-orca', mentionId: alias, canOpen: false }
    ])
    mcp.close()
  })
})

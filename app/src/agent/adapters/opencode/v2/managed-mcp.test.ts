import { describe, expect, it, vi } from 'vitest'
import type { ManagedMcpSnapshot } from '../../../../node/adapters/common/managed-mcp'
import { managedMcpAlias, OpenCodeManagedMcp } from './managed-mcp'

const wiki = { kind: 'builtin', sourceId: 'wiki', name: '위키', mentionId: 'wiki' } as const
const WIKI = managedMcpAlias('builtin', 'wiki')
const MINE = managedMcpAlias('user', 'mine')
const remote = { type: 'http', url: 'http://mine', headers: { Key: 'v' } } as const

interface State {
  credential: number
  authorized: boolean
  choices: Record<string, boolean>
  leases: number
  released: number[]
  endpoint: boolean
  /** 통로가 열리기까지 */
  opening?: Promise<void>
  snapshot?: ManagedMcpSnapshot
}
function setup(): {
  state: State
  managed: OpenCodeManagedMcp
  next(change: Partial<ManagedMcpSnapshot>): void
} {
  const state: State = {
    credential: 1,
    authorized: true,
    choices: {},
    leases: 0,
    released: [],
    endpoint: true
  }
  const plugin = {
    identity: wiki,
    server: { descriptor: { id: 'wiki', version: '1' } },
    authorized: () => state.authorized,
    credentialRevision: () => state.credential
  } as never
  state.snapshot = { revision: 1, users: { mine: remote }, plugins: new Map([['wiki', plugin]]) }
  const managed = new OpenCodeManagedMcp(
    {
      peek: () => state.snapshot,
      snapshot: () => state.snapshot,
      acquire: async () => {
        const lease = ++state.leases
        await state.opening
        const endpoint = { url: `http://bridge/${lease}`, token: `t${lease}` }
        return {
          endpoints: new Map(state.endpoint ? [['wiki', endpoint]] : []),
          release: async () => void state.released.push(lease)
        }
      }
    },
    { global: () => state.choices }
  )
  const next = (change: Partial<ManagedMcpSnapshot>): void => {
    const { revision } = state.snapshot!
    state.snapshot = { ...state.snapshot!, revision: revision + 1, ...change }
  }
  return { state, managed, next }
}

describe('서버에 넘길 정의', () => {
  it('사용자가 더한 것과 내장한 것을 서로 다른 이름으로 등록한다', async () => {
    const { managed } = setup()
    expect([...managed.wanted([]).keys()]).toEqual([])
    await managed.refresh()
    expect(Object.fromEntries(managed.wanted([]))).toEqual({
      [MINE]: {
        config: { type: 'remote', url: 'http://mine', headers: { Key: 'v' }, oauth: false },
        enabled: true,
        required: false,
        managed: { kind: 'user', sourceId: 'mine', name: 'mine', mentionId: MINE }
      },
      [WIKI]: {
        config: {
          type: 'remote',
          url: 'http://bridge/1',
          headers: { Authorization: 'Bearer t1' },
          oauth: false
        },
        enabled: true,
        required: false,
        managed: wiki
      }
    })
    expect([MINE, WIKI]).toEqual([
      expect.stringMatching(/^orcinus_orca_u_[0-9a-f]{12}$/),
      expect.stringMatching(/^orcinus_orca_b_[0-9a-f]{12}$/)
    ])
    expect(managedMcpAlias('user', 'wiki').slice(-12)).not.toBe(WIKI.slice(-12))
  })

  it('명령으로 띄우는 것은 인자와 환경을 함께 넘긴다', async () => {
    const { managed, next } = setup()
    next({
      users: { full: { command: 'run', args: ['a'], env: { K: 'v' } }, bare: { command: 'run' } }
    })
    await managed.refresh()
    const configs = [...managed.wanted([]).values()].map(({ config }) => config)
    expect(configs).toMatchObject([
      { type: 'local', command: ['run', 'a'], environment: { K: 'v' } },
      { type: 'local', command: ['run'], environment: {} },
      { type: 'remote' }
    ])
  })

  it('사용자의 MCP와 이름이 겹치면 등록한 이름으로 언급한다', async () => {
    const { managed } = setup()
    await managed.refresh()
    expect(managed.wanted(['wiki']).get(WIKI)?.managed?.mentionId).toBe(WIKI)
    expect(managed.wanted(['other']).get(WIKI)?.managed?.mentionId).toBe('wiki')
  })

  it('통로가 없는 내장 MCP는 등록하지 않는다', async () => {
    const { managed, state } = setup()
    state.endpoint = false
    await managed.refresh()
    expect([...managed.wanted([]).keys()]).toEqual([MINE])
  })
})

describe('켠 것', () => {
  it.each<[string, object, Partial<ManagedMcpSnapshot>, object]>([
    ['고르지 않았다', {}, {}, { mine: true, wiki: true }],
    [
      '껐다',
      { 'managed:user:mine': false, 'managed:builtin:wiki': false },
      {},
      { mine: false, wiki: false }
    ],
    ['정의만 있다', {}, { users: {}, definitions: { mine: remote } }, { mine: false, wiki: true }],
    [
      '정의만 있는 것을 켰다',
      { 'managed:user:mine': true },
      { users: {}, definitions: { mine: remote } },
      { mine: true, wiki: true }
    ]
  ])('%s', async (_name, choices, change, expected) => {
    const { managed, state, next } = setup()
    state.choices = choices as Record<string, boolean>
    next(change)
    await managed.refresh()
    const wanted = managed.wanted([])
    expect({ mine: wanted.get(MINE)?.enabled, wiki: wanted.get(WIKI)?.enabled }).toEqual(expected)
    expect(wanted.get(MINE)?.required).toBe(
      (choices as Record<string, boolean>)['managed:user:mine'] === true
    )
  })

  it('로그아웃했거나 앱에서 지운 것은 다시 읽기 전에도 끈다', async () => {
    const { managed, state, next } = setup()
    state.choices = { 'managed:user:mine': true, 'managed:builtin:wiki': true }
    await managed.refresh()
    state.authorized = false
    next({ users: {} })
    const wanted = managed.wanted([])
    expect([wanted.get(MINE)?.enabled, wanted.get(WIKI)?.enabled]).toEqual([false, false])
    next({ plugins: new Map() })
    expect(managed.wanted([]).get(WIKI)?.enabled).toBe(false)
  })
})

describe('다시 읽는다', () => {
  it('판이 그대로면 읽지 않는다. 정의의 판이 따로 있으면 그것만 본다', async () => {
    const { managed, state, next } = setup()
    next({ definitionRevision: 7 })
    expect(managed.stale).toBe(true)
    await managed.refresh()
    expect(managed.version).toBe(7)
    next({ definitionRevision: 7 })
    expect(managed.stale).toBe(false)
    await managed.refresh()
    expect(state.leases).toBe(1)
  })

  it('바뀌지 않은 것은 앞의 통로를 그대로 쓰고, 쓰지 않는 통로는 바로 돌려준다', async () => {
    const { managed, state, next } = setup()
    const url = (): string => (managed.wanted([]).get(WIKI)!.config as { url: string }).url
    await managed.refresh()
    next({})
    await managed.refresh()
    expect([url(), state.released]).toEqual(['http://bridge/1', [2]])
    // 비밀값이 바뀌면 새 통로로 바꾼다
    state.credential = 2
    next({})
    await managed.refresh()
    expect([url(), state.released]).toEqual(['http://bridge/3', [2, 1]])
    await managed.release()
    expect(state.released).toEqual([2, 1, 3])
    expect([...managed.wanted([]).keys()]).toEqual([])
    // 닫은 뒤에 끝난 읽기도 통로를 남기지 않는다
    next({})
    await managed.refresh()
    expect(state.released).toEqual([2, 1, 3, 4])
  })

  it('늦게 끝난 앞의 읽기는 쓰지 않고 통로를 돌려준다', async () => {
    const { managed, state, next } = setup()
    const { promise, resolve } = Promise.withResolvers<void>()
    state.opening = promise
    const first = managed.refresh()
    state.opening = undefined
    next({ users: {} })
    await managed.refresh()
    resolve()
    await first
    expect([...managed.wanted([]).keys()]).toEqual([WIKI])
    expect(managed.stale).toBe(false)
    expect(state.released).toEqual([1])
  })

  it('앱이 정의를 주지 않으면 아무것도 하지 않는다', async () => {
    const acquire = vi.fn()
    const managed = new OpenCodeManagedMcp({
      peek: () => undefined,
      snapshot: () => undefined,
      acquire
    })
    await managed.refresh()
    expect(managed.stale).toBe(false)
    expect([...managed.wanted([])]).toEqual([])
    expect(acquire).not.toHaveBeenCalled()
  })
})

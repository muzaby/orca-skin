// 카탈로그 wire 동등성 (0188 AC22).
//
// 내부 소유자가 바뀌어도 renderer 가 받는 DTO 는 **글자까지 같아야** 한다. 이 파일이 잠그는
// 것은 "필드 하나가 조용히 빠지는" 실패 모드다 — 그러면 화면에서 principal 이나 만료가 사라진
// 채로도 테스트는 통과한다.

import { describe, expect, it } from 'vitest'
import type { ProviderInfo } from '../../shared/ipc'
import type { AuthDescriptor, AuthRuntime, AuthSnapshot, BoundAuth } from '../contracts/auth'
import type { Gate } from '../features/gate'
import { DEFAULT_PROVIDER_CATALOG_ICON } from '../../shared/provider-catalog'
import {
  connectionInfo,
  connectionList,
  connectionState,
  duplicateConnectionAuthIds,
  type ConnectionViewSource
} from './connection-views'

function bound(authId: string, snapshot: Partial<AuthSnapshot> = {}): BoundAuth {
  return {
    authId,
    snapshot: () => ({
      authId,
      status: 'valid',
      verified: true,
      credentialRevision: 1,
      ...snapshot
    }),
    request: () => Promise.reject(new Error('not used'))
  }
}

function runtime(descriptors: Record<string, AuthDescriptor>): AuthRuntime {
  return {
    bindLoginFreePlugin: () => {
      throw new Error('unused login-free binding')
    },
    bindForPlugin: () => {
      throw new Error('unused plugin binding')
    },
    bind: (authId) => bound(authId),
    tryBind: (authId) => bound(authId),
    describe: (authId) => {
      const descriptor = descriptors[authId]
      if (!descriptor) throw new Error(`unknown auth: ${authId}`)
      return descriptor
    },
    currentStep: () => ({ kind: 'resuming', providerId: 'corp-sso' }),
    subscribe: () => () => undefined,
    resume: async () => undefined,
    login: () => Promise.reject(new Error('not used')),
    continue: () => Promise.reject(new Error('not used')),
    reauth: () => Promise.reject(new Error('not used')),
    revoke: () => undefined,
    refresh: () => Promise.resolve('unsupported'),
    snapshot: (authId) => bound(authId).snapshot(),
    connect: () => Promise.reject(new Error('not used')),
    connectAll: async () => undefined,
    connectionValue: () => undefined
  }
}

const DESCRIPTOR: AuthDescriptor = {
  scheme: 'login-required',
  authId: 'confluence',
  label: 'Confluence',
  origin: 'https://wiki.example.corp',
  methods: [
    {
      kind: 'pat',
      label: '개인 액세스 토큰',
      fields: [{ name: 'secret', label: 'PAT', type: 'password', required: true }]
    }
  ]
}

const DEFAULT_CATALOG = { icon: DEFAULT_PROVIDER_CATALOG_ICON } as const

describe('connectionInfo — ProviderInfo 전 필드 (AC22)', () => {
  it('descriptor·snapshot·도구 이름을 기존 DTO 형상으로 접는다', () => {
    const auth = runtime({ confluence: DESCRIPTOR })
    const source: ConnectionViewSource = {
      category: 'plugin',
      auth: bound('confluence', {
        activeMethod: 'pat',
        principalId: 'me@example.corp',
        expiresAt: 1_700_000_000_000
      }),
      toolNames: () => ['mcp__confluence-tools__confluence_search'],
      catalog: {
        icon: 'description',
        title: { ko: '컨플루언스', en: 'Confluence' },
        body: { ko: '문서', en: 'Documents' }
      }
    }

    const info = connectionInfo(auth, source)

    const expected: ProviderInfo = {
      id: 'confluence',
      label: 'Confluence',
      kind: 'service',
      authScheme: 'login-required',
      origin: 'https://wiki.example.corp',
      auth: [
        {
          kind: 'pat',
          label: '개인 액세스 토큰',
          fields: [{ name: 'secret', label: 'PAT', type: 'password', required: true }]
        }
      ],
      status: 'valid',
      activeAuthKind: 'pat',
      principal: 'me@example.corp',
      expiresAt: 1_700_000_000_000,
      tools: ['mcp__confluence-tools__confluence_search'],
      catalog: {
        icon: 'description',
        title: { ko: '컨플루언스', en: 'Confluence' },
        body: { ko: '문서', en: 'Documents' }
      }
    }
    expect(info).toEqual(expected)
  })

  it('미인증이면 principal·expiresAt 이 null 이다 — undefined 를 흘리지 않는다', () => {
    const auth = runtime({ confluence: DESCRIPTOR })
    const info = connectionInfo(auth, {
      category: 'plugin',
      auth: bound('confluence', { status: 'none', verified: false }),
      toolNames: () => [],
      catalog: DEFAULT_CATALOG
    })

    expect(info.principal).toBeNull()
    expect(info.expiresAt).toBeNull()
    expect(info.activeAuthKind).toBeNull()
  })
})

describe('host connection (0291)', () => {
  it('carries connection only for connect-declared login-free rows', () => {
    const LOGIN_FREE: AuthDescriptor = {
      scheme: 'login-free',
      authId: 'opencode-llm',
      label: 'OpenCode',
      methods: []
    }
    const auth = runtime({
      'opencode-llm': LOGIN_FREE,
      plain: { ...LOGIN_FREE, authId: 'plain' },
      confluence: DESCRIPTOR
    })
    const states = [
      [{ state: 'idle' }, 'none'],
      [{ state: 'checking' }, 'none'],
      [{ state: 'connected' }, 'valid'],
      [{ state: 'failed', message: '실패 사유' }, 'none']
    ] as const
    for (const [connection, status] of states) {
      const info = connectionInfo(auth, {
        category: 'harness',
        auth: bound('opencode-llm', { status, connection }),
        harnessModelProviderKey: 'opencode-corp'
      })
      expect(info.connection).toEqual({
        state: connection.state,
        message: 'message' in connection ? connection.message : null
      })
      expect(info.status).toBe(status)
    }
    const plain = connectionInfo(auth, {
      category: 'harness',
      auth: bound('plain', { status: 'valid', credentialRevision: 0 }),
      harnessModelProviderKey: 'opencode-plain'
    })
    expect(plain).not.toHaveProperty('connection')
    const credential = connectionInfo(auth, {
      category: 'gate',
      auth: bound('confluence')
    })
    expect(credential).not.toHaveProperty('connection')
  })
})

describe('compat kind 매핑 (AC22)', () => {
  it('gate→gate · harness→llm · plugin→service · usage→service', () => {
    const descriptors = Object.fromEntries(
      ['a', 'b', 'c', 'd'].map((id) => [id, { ...DESCRIPTOR, authId: id }])
    )
    const auth = runtime(descriptors)
    const sources: ConnectionViewSource[] = [
      { category: 'gate', auth: bound('a') },
      { category: 'harness', auth: bound('b'), harnessModelProviderKey: 'claude-corp' },
      { category: 'plugin', auth: bound('c'), toolNames: () => [], catalog: DEFAULT_CATALOG },
      { category: 'usage', auth: bound('d') }
    ]

    expect(connectionList(auth, sources).map((info) => info.kind)).toEqual([
      'gate',
      'llm',
      'service',
      'service'
    ])
    expect(connectionList(auth, sources).map((info) => info.authScheme)).toEqual([
      'login-required',
      'login-required',
      'login-required',
      'login-required'
    ])
  })

  it('row 의 순서와 개수를 보존한다', () => {
    const descriptors = Object.fromEntries(
      ['a', 'b'].map((id) => [id, { ...DESCRIPTOR, authId: id }])
    )
    const auth = runtime(descriptors)
    const sources: ConnectionViewSource[] = [
      { category: 'gate', auth: bound('a') },
      { category: 'plugin', auth: bound('b'), toolNames: () => [], catalog: DEFAULT_CATALOG }
    ]

    expect(connectionList(auth, sources).map((info) => info.id)).toEqual(['a', 'b'])
  })

  it('harness row 는 도구를 노출하지 않는다', () => {
    const auth = runtime({ b: { ...DESCRIPTOR, authId: 'b' } })
    const info = connectionInfo(auth, {
      category: 'harness',
      auth: bound('b'),
      harnessModelProviderKey: 'claude-corp'
    })
    expect(info.tools).toEqual([])
    expect(info.catalog).toBeUndefined()
  })

  it('네 category의 presentation을 같은 ProviderInfo catalog로 보존하고 도구는 Plugin만 싣는다', () => {
    const descriptors = Object.fromEntries(
      ['gate', 'harness', 'plugin', 'usage'].map((id) => [id, { ...DESCRIPTOR, authId: id }])
    )
    const auth = runtime(descriptors)
    const catalog = {
      icon: 'language' as const,
      title: { ko: '표시 제목', en: 'Presentation' },
      body: { ko: '표시 본문', en: 'Presentation body' },
      attribution: {
        source: 'fixture',
        version: '1.0.0',
        githubUrl: 'https://example.com/catalog'
      }
    }
    const sources: ConnectionViewSource[] = [
      { category: 'gate', auth: bound('gate'), catalog },
      {
        category: 'harness',
        auth: bound('harness'),
        harnessModelProviderKey: 'claude-corp',
        catalog
      },
      {
        category: 'plugin',
        auth: bound('plugin'),
        toolNames: () => ['mcp__plugin-tools__search'],
        catalog
      },
      { category: 'usage', auth: bound('usage'), catalog }
    ]

    const providers = connectionList(auth, sources)
    expect(providers.map((provider) => provider.catalog?.title?.ko)).toEqual([
      '표시 제목',
      '표시 제목',
      '표시 제목',
      '표시 제목'
    ])
    expect(providers.map((provider) => provider.tools.length)).toEqual([0, 0, 1, 0])
  })

  it('presentation이 없는 non-Plugin row는 catalog를 만들지 않는다', () => {
    const descriptors = Object.fromEntries(
      ['gate', 'harness', 'usage'].map((id) => [id, { ...DESCRIPTOR, authId: id }])
    )
    const auth = runtime(descriptors)
    const providers = connectionList(auth, [
      { category: 'gate', auth: bound('gate') },
      { category: 'harness', auth: bound('harness'), harnessModelProviderKey: 'claude-corp' },
      { category: 'usage', auth: bound('usage') }
    ])
    expect(providers.map((provider) => provider.catalog)).toEqual([undefined, undefined, undefined])
  })
})

describe('connectionState', () => {
  it('gate 판정과 현재 step 을 함께 싣는다', () => {
    const auth = runtime({ a: { ...DESCRIPTOR, authId: 'a' } })
    const gate: Gate = {
      state: () => ({ required: true, passed: false, bypassed: false, dailyRelogin: [] })
    }

    const state = connectionState(auth, gate, [{ category: 'gate', auth: bound('a') }], false)

    expect(state.gate).toEqual({ required: true, passed: false, bypassed: false, dailyRelogin: [] })
    expect(state.step).toEqual({ kind: 'resuming', providerId: 'corp-sso' })
    expect(state.providers).toHaveLength(1)
    expect(state.resuming).toBe(false)
  })

  // renderer 가 파생할 수 없는 값이라 wire 로만 온다 — 싣지 않으면 대기 화면이 열리지 않는다.
  it('복원 진행 여부를 그대로 싣는다', () => {
    const auth = runtime({ a: { ...DESCRIPTOR, authId: 'a' } })
    const gate: Gate = {
      state: () => ({ required: true, passed: true, bypassed: false, dailyRelogin: [] })
    }

    const state = connectionState(auth, gate, [{ category: 'gate', auth: bound('a') }], true)

    expect(state.resuming).toBe(true)
  })
})

describe('duplicateConnectionAuthIds', () => {
  it('하나의 Auth 를 여러 row 로 복제하면 잡는다', () => {
    const duplicates = duplicateConnectionAuthIds([
      { category: 'harness', auth: bound('corp'), harnessModelProviderKey: 'claude-corp' },
      { category: 'usage', auth: bound('corp') }
    ])
    expect(duplicates).toEqual(['corp'])
  })

  it('서로 다른 Auth 는 통과한다', () => {
    expect(
      duplicateConnectionAuthIds([
        { category: 'gate', auth: bound('a') },
        { category: 'usage', auth: bound('b') }
      ])
    ).toEqual([])
  })
})

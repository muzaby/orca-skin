import { createOpencodeClient } from '@opencode-ai/sdk/v2/client'
import { expect, it, vi } from 'vitest'
import type {
  ManagedMcpPlugin,
  ManagedMcpSnapshot
} from '../../../../node/adapters/common/managed-mcp'
import { OpenCodeManagedConnections } from './managed-connections'
import { managedMcpAlias } from './managed-mcp'

it.each(['supported', 'unavailable', 'collision'] as const)(
  'handles late registration with %s SDK capabilities and preserves auth-independent choices',
  async (mode) => {
    const alias = managedMcpAlias('builtin', 'fixture')
    const external = managedMcpAlias('user', 'fixture')
    const initial: ManagedMcpSnapshot = { revision: 1, users: {}, plugins: new Map() }
    let current = initial
    const settings: Record<string, boolean> = {
      'managed:builtin:fixture': false,
      'managed:user:fixture': true
    }
    const release = vi.fn(async () => {})
    const runtime = {
      snapshot: () => current,
      peek: () => current,
      acquire: async () => ({
        endpoints: new Map([['tool', { url: 'http://localhost/builtin', token: 'test-lease' }]]),
        release
      })
    }
    const context = new OpenCodeManagedConnections(
      { defaults: {}, restricted: new Set(), nativeIds: [] },
      {},
      runtime,
      { global: () => settings },
      initial
    )
    const statuses: Record<string, { status: string }> =
      mode === 'collision'
        ? { [alias]: { status: 'connected' }, [external]: { status: 'connected' } }
        : {}
    const posts: string[] = []
    const client = createOpencodeClient({
      baseUrl: 'http://sdk.test',
      fetch: async (input, init) => {
        const request = new Request(input, init)
        if (request.method === 'POST') {
          const { name, config } = await request.json()
          posts.push(name)
          if (mode === 'unavailable') return Response.json({}, { status: 405 })
          expect(config.enabled).toBe(false)
          statuses[name] = { status: 'disabled' }
        }
        return Response.json(statuses)
      }
    })
    const plugin: ManagedMcpPlugin = {
      identity: { kind: 'builtin', sourceId: 'fixture', name: 'builtin', mentionId: 'fixture' },
      authorized: () => true,
      credentialRevision: () => 2,
      server: {
        descriptor: {
          id: 'tool',
          connectorId: 'fixture',
          executionScope: 'application',
          tools: []
        },
        implementations: []
      }
    }
    current = {
      revision: 2,
      users: { fixture: { type: 'http', url: 'http://localhost/external' } },
      plugins: new Map([['tool', plugin]])
    }
    try {
      expect(context.dirty()).toBe(true)
      await context.refresh(client, '/test', new AbortController().signal)
      expect(context.dirty()).toBe(false)
      expect(posts.sort()).toEqual(mode === 'collision' ? [] : [alias, external].sort())
      if (mode === 'supported') {
        expect(context.choices()).toEqual({ [alias]: false, [external]: true })
        settings['managed:builtin:fixture'] = true
        expect(context.choices()[alias]).toBe(true)
        expect(context.dirty()).toBe(false)
        expect(release).not.toHaveBeenCalled()
      } else {
        expect(context.choices()).toEqual({})
        expect(context.map([]).map((item) => item.controlReason)).toEqual([
          '이 세션에 등록되지 않은 MCP입니다.',
          '이 세션에 등록되지 않은 MCP입니다.'
        ])
        expect(release).toHaveBeenCalledOnce()
      }
    } finally {
      await context.release()
    }
    expect(release).toHaveBeenCalledOnce()
  }
)

const builtin = (sourceId: string, authorized: boolean, revision = 1): ManagedMcpPlugin => ({
  identity: { kind: 'builtin', sourceId, name: sourceId, mentionId: sourceId },
  authorized: () => authorized,
  credentialRevision: () => revision,
  server: {
    descriptor: { id: sourceId, connectorId: sourceId, executionScope: 'application', tools: [] },
    implementations: []
  }
})
const identitiesOf = (
  ...ids: string[]
): ConstructorParameters<typeof OpenCodeManagedConnections>[5] =>
  ({
    identities: new Map(
      ids.map((id) => [
        managedMcpAlias('builtin', id),
        { kind: 'builtin' as const, sourceId: id, name: id, mentionId: id }
      ])
    ),
    collisions: new Map()
  }) as unknown as ConstructorParameters<typeof OpenCodeManagedConnections>[5]

it('connects a built-in only when that same source is authorized and selected (0333 D5 · AC6)', () => {
  const snapshot: ManagedMcpSnapshot = {
    revision: 1,
    users: {},
    plugins: new Map([
      ['wiki', builtin('wiki', false)],
      ['jira', builtin('jira', true)]
    ])
  }
  const runtime = { snapshot: () => snapshot, peek: () => snapshot, acquire: vi.fn() }
  const context = new OpenCodeManagedConnections(
    { defaults: {}, restricted: new Set(), nativeIds: [] },
    {},
    runtime,
    { global: () => ({}) },
    snapshot,
    identitiesOf('wiki', 'jira')
  )
  expect(context.choices()).toEqual({
    [managedMcpAlias('builtin', 'wiki')]: false,
    [managedMcpAlias('builtin', 'jira')]: true
  })
})

it('tracks the definition revision, not toggle revisions, and survives a revoked built-in (0333 §9.3)', () => {
  // Revoking auth removes the plugin from the snapshot (createManagedMcpSource) — reading its definition must not throw.
  const revoked: ManagedMcpSnapshot = {
    revision: 5,
    definitionRevision: 3,
    users: {},
    plugins: new Map()
  }
  let current = revoked
  const runtime = { snapshot: () => current, peek: () => current, acquire: vi.fn() }
  const context = new OpenCodeManagedConnections(
    { defaults: {}, restricted: new Set(), nativeIds: [] },
    {},
    runtime,
    { global: () => ({}) },
    revoked,
    identitiesOf('wiki')
  )
  expect(context.dirty()).toBe(false)
  // A selection change bumps the snapshot revision but keeps the definition revision.
  current = { ...revoked, revision: 6 }
  expect(context.dirty()).toBe(false)
  current = { ...revoked, revision: 7, definitionRevision: 4 }
  expect(context.dirty()).toBe(true)
})

it('re-registers a built-in whose credential revision changed under the same descriptor (0333 E5)', async () => {
  const alias = managedMcpAlias('builtin', 'wiki')
  let revision = 1
  const plugin = builtin('wiki', true)
  plugin.credentialRevision = () => revision
  let current: ManagedMcpSnapshot = {
    revision: 1,
    definitionRevision: 1,
    users: {},
    plugins: new Map([['wiki', plugin]])
  }
  const runtime = {
    snapshot: () => current,
    peek: () => current,
    acquire: async () => ({
      endpoints: new Map([['wiki', { url: 'http://localhost/wiki', token: 'lease' }]]),
      release: vi.fn(async () => {})
    })
  }
  const context = new OpenCodeManagedConnections(
    { defaults: {}, restricted: new Set(), nativeIds: [] },
    {},
    runtime,
    { global: () => ({}) },
    current,
    identitiesOf('wiki')
  )
  const posts: string[] = []
  const client = createOpencodeClient({
    baseUrl: 'http://sdk.test',
    fetch: async (input, init) => {
      const request = new Request(input, init)
      if (request.method === 'POST') posts.push((await request.json()).name)
      return Response.json({ [alias]: { status: 'disabled' } })
    }
  })
  try {
    revision = 2
    current = { ...current, revision: 2, definitionRevision: 2 }
    await context.refresh(client, '/test', new AbortController().signal)
    expect(posts).toEqual([alias])
  } finally {
    await context.release()
  }
})

it('resolves user and built-in choices across definitions, users, control, runtime, and unavailable aliases (0339 O1)', () => {
  const userInUsers = managedMcpAlias('user', 'in-users')
  const userDefOnly = managedMcpAlias('user', 'def-only')
  const userOff = managedMcpAlias('user', 'off-user')
  const userMissing = managedMcpAlias('user', 'missing-def')
  const userUnavailable = managedMcpAlias('user', 'blocked-user')
  const builtinOk = managedMcpAlias('builtin', 'jira')
  const builtinOff = managedMcpAlias('builtin', 'wiki')
  const builtinUnauth = managedMcpAlias('builtin', 'mail')
  const builtinUnavailable = managedMcpAlias('builtin', 'blocked-builtin')

  const entries: Array<
    [string, { kind: 'user' | 'builtin'; sourceId: string; name: string; mentionId: string }]
  > = [
    [userInUsers, { kind: 'user', sourceId: 'in-users', name: 'in-users', mentionId: 'in-users' }],
    [userDefOnly, { kind: 'user', sourceId: 'def-only', name: 'def-only', mentionId: 'def-only' }],
    [userOff, { kind: 'user', sourceId: 'off-user', name: 'off-user', mentionId: 'off-user' }],
    [
      userMissing,
      { kind: 'user', sourceId: 'missing-def', name: 'missing-def', mentionId: 'missing-def' }
    ],
    [
      userUnavailable,
      { kind: 'user', sourceId: 'blocked-user', name: 'blocked-user', mentionId: 'blocked-user' }
    ],
    [builtinOk, { kind: 'builtin', sourceId: 'jira', name: 'jira', mentionId: 'jira' }],
    [builtinOff, { kind: 'builtin', sourceId: 'wiki', name: 'wiki', mentionId: 'wiki' }],
    [builtinUnauth, { kind: 'builtin', sourceId: 'mail', name: 'mail', mentionId: 'mail' }],
    [
      builtinUnavailable,
      {
        kind: 'builtin',
        sourceId: 'blocked-builtin',
        name: 'blocked-builtin',
        mentionId: 'blocked-builtin'
      }
    ]
  ]
  const initial = {
    identities: new Map(entries),
    collisions: new Map([
      [
        userUnavailable,
        {
          kind: 'user' as const,
          sourceId: 'blocked-user',
          name: 'blocked-user',
          mentionId: 'blocked-user'
        }
      ],
      [
        builtinUnavailable,
        {
          kind: 'builtin' as const,
          sourceId: 'blocked-builtin',
          name: 'blocked-builtin',
          mentionId: 'blocked-builtin'
        }
      ]
    ])
  } as unknown as ConstructorParameters<typeof OpenCodeManagedConnections>[5]

  const snapshot: ManagedMcpSnapshot = {
    revision: 1,
    definitions: {
      'in-users': { command: 'u1' },
      'def-only': { command: 'u2' },
      'off-user': { command: 'u3' },
      'blocked-user': { command: 'u4' }
    },
    users: {
      'in-users': { command: 'u1' },
      'off-user': { command: 'u3' },
      'blocked-user': { command: 'u4' }
    },
    plugins: new Map([
      ['jira', builtin('jira', true)],
      ['wiki', builtin('wiki', true)],
      ['mail', builtin('mail', false)],
      ['blocked-builtin', builtin('blocked-builtin', true)]
    ])
  }
  const runtime = { snapshot: () => snapshot, peek: () => snapshot, acquire: vi.fn() }
  const saved: Record<string, boolean> = {
    'managed:user:def-only': true,
    'managed:user:off-user': false,
    'managed:user:missing-def': true,
    'managed:user:blocked-user': true,
    'managed:builtin:wiki': false,
    'managed:builtin:blocked-builtin': true
  }
  const full = new OpenCodeManagedConnections(
    { defaults: {}, restricted: new Set(), nativeIds: [] },
    {},
    runtime,
    { global: () => saved },
    snapshot,
    initial
  )
  expect(full.choices()).toEqual({
    [userInUsers]: true,
    [userDefOnly]: true,
    [userOff]: false,
    [userMissing]: false,
    [userUnavailable]: false,
    [builtinOk]: true,
    [builtinOff]: false,
    [builtinUnauth]: false,
    [builtinUnavailable]: false
  })

  // Unspecified user absent from users defaults to false even when present in definitions.
  delete saved['managed:user:def-only']
  expect(full.choices()[userDefOnly]).toBe(false)

  // Snapshot without definitions falls back to users, and omitted control defaults saved to {}.
  const usersOnlySnapshot: ManagedMcpSnapshot = {
    revision: 1,
    users: { 'in-users': { command: 'u1' } },
    plugins: new Map([['jira', builtin('jira', true)]])
  }
  const noControl = new OpenCodeManagedConnections(
    { defaults: {}, restricted: new Set(), nativeIds: [] },
    {},
    { snapshot: () => usersOnlySnapshot, peek: () => usersOnlySnapshot, acquire: vi.fn() },
    undefined,
    usersOnlySnapshot,
    {
      identities: new Map([
        [
          userInUsers,
          { kind: 'user', sourceId: 'in-users', name: 'in-users', mentionId: 'in-users' }
        ],
        [builtinOk, { kind: 'builtin', sourceId: 'jira', name: 'jira', mentionId: 'jira' }]
      ]),
      collisions: new Map()
    } as unknown as ConstructorParameters<typeof OpenCodeManagedConnections>[5]
  )
  expect(noControl.choices()).toEqual({ [userInUsers]: true, [builtinOk]: true })

  // Missing runtime yields false for both user and built-in identities without throwing.
  const noRuntime = new OpenCodeManagedConnections(
    { defaults: {}, restricted: new Set(), nativeIds: [] },
    {},
    undefined,
    { global: () => ({ 'managed:user:in-users': true, 'managed:builtin:jira': true }) },
    undefined,
    {
      identities: new Map([
        [
          userInUsers,
          { kind: 'user', sourceId: 'in-users', name: 'in-users', mentionId: 'in-users' }
        ],
        [builtinOk, { kind: 'builtin', sourceId: 'jira', name: 'jira', mentionId: 'jira' }]
      ]),
      collisions: new Map()
    } as unknown as ConstructorParameters<typeof OpenCodeManagedConnections>[5]
  )
  expect(noRuntime.choices()).toEqual({ [userInUsers]: false, [builtinOk]: false })
})

it('marks only registered aliases explicitly selected true as required (0339 O2)', () => {
  const onAlias = managedMcpAlias('builtin', 'jira')
  const offAlias = managedMcpAlias('builtin', 'wiki')
  const unsetAlias = managedMcpAlias('user', 'docs')
  const context = new OpenCodeManagedConnections(
    { defaults: {}, restricted: new Set(), nativeIds: [] },
    {},
    undefined,
    { global: () => ({ 'managed:builtin:jira': true, 'managed:builtin:wiki': false }) },
    undefined,
    {
      identities: new Map([
        [onAlias, { kind: 'builtin', sourceId: 'jira', name: 'jira', mentionId: 'jira' }],
        [offAlias, { kind: 'builtin', sourceId: 'wiki', name: 'wiki', mentionId: 'wiki' }],
        [unsetAlias, { kind: 'user', sourceId: 'docs', name: 'docs', mentionId: 'docs' }]
      ]),
      collisions: new Map()
    } as unknown as ConstructorParameters<typeof OpenCodeManagedConnections>[5]
  )
  expect(context.required(onAlias)).toBe(true)
  expect(context.required(offAlias)).toBe(false)
  expect(context.required(unsetAlias)).toBe(false)
  expect(context.required('unknown-alias')).toBe(false)
})

import { createOpencodeClient } from '@opencode-ai/sdk/v2/client'
import { expect, it, vi } from 'vitest'
import type { ManagedMcpPlugin, ManagedMcpSnapshot } from '../../common/managed-mcp'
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

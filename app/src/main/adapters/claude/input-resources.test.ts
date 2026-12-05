// 0337 EP-1: every MCP preparation failure becomes an exclusion instead of failing the input.
import type { McpServerStatus } from '@anthropic-ai/claude-agent-sdk'
import { expect, it, vi } from 'vitest'
import { applyClaudeInputResources, claudeInputResources } from './input-resources'

type Row = McpServerStatus
type Target = { name: string; enabled: boolean; sources: string[]; expectRegistration: boolean }
const target = (name: string, enabled: boolean, sources = ['user']): Target => ({
  name,
  enabled,
  sources,
  expectRegistration: true
})
const run = (
  query: {
    mcpServerStatus: () => Promise<Row[]>
    toggleMcpServer: (name: string, enabled: boolean) => Promise<void>
  },
  targets: Target[]
): ReturnType<typeof applyClaudeInputResources> =>
  applyClaudeInputResources(query, 'root', targets, () => true, new AbortController().signal)

it('excludes every target when status cannot be read', async () => {
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<Row[]> => {
      throw new Error('status timeout')
    }),
    toggleMcpServer: vi.fn(async () => {})
  }
  expect(await run(query, [target('docs', true), target('jira', false)])).toEqual({
    excluded: ['docs', 'jira'],
    unregistered: []
  })
  expect(query.toggleMcpServer).not.toHaveBeenCalled()
})

it('records an unregistered ON target whose name belongs to another source', async () => {
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<Row[]> => [
      { name: 'docs', source: 'plugin', status: 'connected' }
    ]),
    toggleMcpServer: vi.fn(async () => {})
  }
  expect(await run(query, [target('docs', true)])).toEqual({
    excluded: ['docs'],
    unregistered: ['docs']
  })
  expect(query.toggleMcpServer).not.toHaveBeenCalled()
})

it('excludes a target whose source changed before the mutation', async () => {
  let reads = 0
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<Row[]> =>
      reads++ === 0 ? [{ name: 'docs', source: 'user', status: 'disabled' }] : []
    ),
    toggleMcpServer: vi.fn(async () => {})
  }
  expect(await run(query, [target('docs', true)])).toEqual({
    excluded: ['docs'],
    unregistered: []
  })
  expect(query.toggleMcpServer).not.toHaveBeenCalled()
})

it('excludes a target that does not reach the expected state and keeps confirmed siblings', async () => {
  const states: Record<string, Row['status']> = { docs: 'disabled', jira: 'connected' }
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<Row[]> =>
      Object.entries(states).map(([name, status]) => ({ name, source: 'user', status }))
    ),
    toggleMcpServer: vi.fn(async (name: string) => {
      states[name] = 'failed'
    })
  }
  expect(await run(query, [target('docs', true), target('jira', true)])).toEqual({
    excluded: ['docs'],
    unregistered: []
  })
})

it('excludes a target whose toggle is refused and continues with the next target', async () => {
  const states: Record<string, Row['status']> = { docs: 'failed', jira: 'connected' }
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<Row[]> =>
      Object.entries(states).map(([name, status]) => ({ name, source: 'user', status }))
    ),
    toggleMcpServer: vi.fn(async (name: string, enabled: boolean) => {
      if (name === 'docs') throw new Error('ECONNREFUSED: Unable to connect.')
      states[name] = enabled ? 'connected' : 'disabled'
    })
  }
  expect(await run(query, [target('docs', true), target('jira', false)])).toEqual({
    excluded: ['docs'],
    unregistered: []
  })
  expect(states.jira).toBe('disabled')
})

it('propagates abort instead of reporting an exclusion', async () => {
  const controller = new AbortController()
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<Row[]> => {
      controller.abort()
      throw new Error('aborted read')
    }),
    toggleMcpServer: vi.fn(async () => {})
  }
  await expect(
    applyClaudeInputResources(query, 'root', [target('docs', true)], () => true, controller.signal)
  ).rejects.toMatchObject({ name: 'AbortError' })
})

it('excludes an OFF target still pending at the deadline', async () => {
  // The first clock read sets the target's deadline; every later read is past it.
  vi.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValue(Number.MAX_SAFE_INTEGER)
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<Row[]> => [
      { name: 'docs', source: 'user', status: 'pending' },
      { name: 'jira', source: 'user', status: 'disabled' }
    ]),
    toggleMcpServer: vi.fn(async () => {})
  }
  expect(await run(query, [target('docs', false), target('jira', false)])).toEqual({
    excluded: ['docs'],
    unregistered: []
  })
  expect(query.toggleMcpServer).not.toHaveBeenCalled()
  vi.restoreAllMocks()
})

it('keeps the runtime tool revision and adds no snapshot that was not given (0333 E5)', () => {
  const plugins = { installations: [] } as unknown as Parameters<typeof claudeInputResources>[2]
  const runtimeTools = { revision: 7, servers: new Map() }
  const base = { skills: [], hooks: { normalized: {} } }
  expect(claudeInputResources({ ...base, runtimeTools }, {}, plugins).runtimeTools).toMatchObject({
    revision: 7
  })
  expect(claudeInputResources(base, {}, plugins).runtimeTools).toBeUndefined()
})

it('drops an OFF built-in runtime server, keeps ON and unspecified built-ins, and records sdk targets only for selected built-ins (0333 AC1 · AC4 · E7 A1 · V4 · V5)', () => {
  const plugins = { installations: [] } as unknown as Parameters<typeof claudeInputResources>[2]
  const server = (id: string): never => ({ descriptor: { id }, implementations: [] }) as never
  const builtin = (sourceId: string): never =>
    ({ identity: { kind: 'builtin', sourceId, name: sourceId, mentionId: sourceId } }) as never
  const extensions = {
    skills: [],
    hooks: { normalized: {} },
    runtimeTools: {
      revision: 3,
      servers: new Map([
        ['jira-tools', server('jira-tools')],
        ['wiki-tools', server('wiki-tools')],
        ['mail-tools', server('mail-tools')],
        ['local-tools', server('local-tools')]
      ])
    },
    managedMcp: {
      revision: 1,
      users: {},
      plugins: new Map([
        ['jira-tools', builtin('jira')],
        ['wiki-tools', builtin('wiki')],
        ['mail-tools', builtin('mail')]
      ])
    }
  }
  const result = claudeInputResources(
    extensions,
    {
      'managed:builtin:jira': false,
      'managed:user:jira': true,
      'managed:builtin:wiki': true,
      'managed:user:wiki': false
    },
    plugins
  )
  // Unspecified built-in (`mail-tools`) remains in runtimeTools.servers and gets no target (V4).
  expect([...result.runtimeTools!.servers.keys()].sort()).toEqual([
    'local-tools',
    'mail-tools',
    'wiki-tools'
  ])
  expect(result.targets).toEqual([
    {
      name: 'jira-tools',
      enabled: false,
      sources: ['sdk'],
      expectRegistration: true,
      absentWhenOff: true
    },
    {
      name: 'wiki-tools',
      enabled: true,
      sources: ['sdk'],
      expectRegistration: true,
      absentWhenOff: true
    }
  ])
  // The unfiltered snapshot the caller passed still holds every server.
  expect(extensions.runtimeTools.servers.has('jira-tools')).toBe(true)
})

it('projects managed user MCP targets and external injections from definitions, desired, and users fallback (0333 E7 A2)', () => {
  const plugins = { installations: [] } as unknown as Parameters<typeof claudeInputResources>[2]
  const cfg = (tag: string): { command: string } => ({ command: tag })
  const base = { skills: [], hooks: { normalized: {} } }

  const withDefinitions = claudeInputResources(
    {
      ...base,
      managedMcp: {
        revision: 2,
        definitions: {
          'bundled-on': cfg('bundled-on'),
          'bundled-off': cfg('bundled-off'),
          'unbundled-on': cfg('unbundled-on'),
          'unbundled-off': cfg('unbundled-off'),
          'users-fallback': cfg('users-fallback'),
          unspecified: cfg('unspecified')
        },
        desired: {
          'bundled-on': true,
          'bundled-off': true,
          'unbundled-on': false,
          'unbundled-off': false
        },
        users: {
          'users-fallback': cfg('users-fallback'),
          unspecified: cfg('unspecified')
        },
        plugins: new Map()
      }
    },
    {
      'managed:user:bundled-on': true,
      'managed:builtin:bundled-on': false,
      'managed:user:bundled-off': false,
      'managed:user:unbundled-on': true,
      'managed:builtin:unbundled-on': false,
      'managed:user:unbundled-off': false,
      'managed:user:users-fallback': true
    },
    plugins
  )
  expect(withDefinitions.external).toEqual({
    'plugin:orcinus-orca:unbundled-on': cfg('unbundled-on')
  })
  expect(withDefinitions.targets).toEqual([
    {
      name: 'plugin:orcinus-orca:bundled-on',
      enabled: true,
      sources: ['plugin'],
      expectRegistration: true,
      absentWhenOff: false
    },
    {
      name: 'plugin:orcinus-orca:bundled-off',
      enabled: false,
      sources: ['plugin'],
      expectRegistration: true,
      absentWhenOff: false
    },
    {
      name: 'plugin:orcinus-orca:unbundled-on',
      enabled: true,
      sources: ['dynamic'],
      expectRegistration: true,
      absentWhenOff: true
    },
    {
      name: 'plugin:orcinus-orca:unbundled-off',
      enabled: false,
      sources: ['dynamic'],
      expectRegistration: true,
      absentWhenOff: true
    },
    {
      name: 'plugin:orcinus-orca:users-fallback',
      enabled: true,
      sources: ['plugin'],
      expectRegistration: true,
      absentWhenOff: false
    }
  ])

  // Snapshot without definitions falls back to users.
  const usersOnly = claudeInputResources(
    {
      ...base,
      managedMcp: {
        revision: 1,
        users: { legacy: cfg('legacy') },
        plugins: new Map()
      }
    },
    { 'managed:user:legacy': false },
    plugins
  )
  expect(usersOnly.external).toEqual({})
  expect(usersOnly.targets).toEqual([
    {
      name: 'plugin:orcinus-orca:legacy',
      enabled: false,
      sources: ['plugin'],
      expectRegistration: true,
      absentWhenOff: false
    }
  ])
})

it('resolves bundled plugin MCP defaults, disabled parent filtering, and native definition injections (0333 E7 A3)', () => {
  const plugins = {
    installations: [
      { key: 'on@m', name: 'on', enabled: true, bundledMcp: ['auto', 'explicit-off'] },
      { key: 'no-mcp@m', name: 'no-mcp', enabled: true },
      { key: 'unselected@m', name: 'unselected', enabled: true, bundledMcp: ['skip'] },
      { key: 'off@m', name: 'off', enabled: false, bundledMcp: ['blocked'] },
      { key: 'dup-on@m', name: 'dup', enabled: true },
      { key: 'dup-off@m', name: 'dup', enabled: false, bundledMcp: ['leak'] }
    ]
  } as unknown as Parameters<typeof claudeInputResources>[2]
  const base = { skills: [], hooks: { normalized: {} } }
  const nativeDef = { command: 'docs-bin' }
  const result = claudeInputResources(
    base,
    {
      'plugin:on@m': true,
      'plugin:no-mcp@m': true,
      'plugin:dup-off@m': true,
      'mcp:plugin:on:explicit-off': false,
      'mcp:plugin:off:explicit': true,
      'mcp:with-def': true,
      'mcp:plain': true
    },
    plugins,
    { 'with-def': nativeDef }
  )
  expect(result.external).toEqual({ 'with-def': nativeDef })
  expect(result.targets).toEqual([
    {
      name: 'plugin:on:explicit-off',
      enabled: false,
      sources: ['plugin'],
      expectRegistration: true
    },
    {
      name: 'with-def',
      enabled: true,
      sources: ['dynamic', 'user'],
      expectRegistration: true
    },
    {
      name: 'plain',
      enabled: true,
      sources: ['user'],
      expectRegistration: false
    },
    {
      name: 'plugin:on:auto',
      enabled: true,
      sources: ['plugin'],
      expectRegistration: true
    }
  ])
})

it('changes spawnKey on plugin choice, runtime server, or external server changes, but not plain native MCP choices (0333 E7 A4)', () => {
  const plugins = { installations: [] } as unknown as Parameters<typeof claudeInputResources>[2]
  const server = (id: string): never => ({ descriptor: { id }, implementations: [] }) as never
  const builtin = (sourceId: string): never =>
    ({ identity: { kind: 'builtin', sourceId, name: sourceId, mentionId: sourceId } }) as never
  const extensions = {
    skills: [],
    hooks: { normalized: {} },
    runtimeTools: {
      revision: 1,
      servers: new Map([['jira-tools', server('jira-tools')]])
    },
    managedMcp: {
      revision: 1,
      definitions: { ext: { command: 'ext' } },
      desired: { ext: false },
      users: {},
      plugins: new Map([['jira-tools', builtin('jira')]])
    }
  }
  const base = claudeInputResources(extensions, {}, plugins)
  const pluginChanged = claudeInputResources(extensions, { 'plugin:p@m': false }, plugins)
  const runtimeChanged = claudeInputResources(
    extensions,
    { 'managed:builtin:jira': false },
    plugins
  )
  const externalChanged = claudeInputResources(extensions, { 'managed:user:ext': true }, plugins)
  const plainNativeChanged = claudeInputResources(extensions, { 'mcp:plain': false }, plugins)

  expect(pluginChanged.spawnKey).not.toBe(base.spawnKey)
  expect(runtimeChanged.spawnKey).not.toBe(base.spawnKey)
  expect(externalChanged.spawnKey).not.toBe(base.spawnKey)
  expect(plainNativeChanged.spawnKey).toBe(base.spawnKey)
})

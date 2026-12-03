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

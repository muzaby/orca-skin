import type { OpencodeClient } from '@opencode-ai/sdk/v2/client'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { openCodeDiscovery } from '../../../../node/adapters/opencode/v1/discovery-cache'
import { OpenCodeMcpControl } from './mcp-control'
import { openCodeProjectFiles, readOpenCodeProjectSettings } from './project-settings'
let root: string | undefined
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true })
})
it('observes exact cwd MCP/plugin keys without writing, and waits for reclamation for external edits', async () => {
  root = await mkdtemp(join(tmpdir(), 'orcinus-orca-oc-project-'))
  const a = join(root, 'A'),
    b = join(a, 'B')
  await mkdir(b, { recursive: true })
  const file = join(a, 'opencode.jsonc')
  await writeFile(
    file,
    '// native\n{"mcp":{"same":{"enabled":false}},"plugin":["p"],"model":"keep",}'
  )
  openCodeDiscovery.invalidate()
  const first = await readOpenCodeProjectSettings(a)
  const child = await readOpenCodeProjectSettings(b)
  expect(first.mcp).toEqual({ same: false })
  expect(child.mcp).toEqual({})
  expect(openCodeProjectFiles(a)).toContain(file)
  const connect = vi.fn(),
    disconnect = vi.fn()
  const client = {
    mcp: { connect, disconnect, status: async () => ({ data: { same: { status: 'disabled' } } }) }
  } as unknown as OpencodeClient
  const control = new OpenCodeMcpControl(
    client,
    a,
    { global: () => ({ 'mcp:same': true }) },
    new AbortController().signal,
    undefined,
    { choices: () => ({}), restricted: new Set(['same']) }
  )
  control.activate()
  await control.pending() // There is no matched global declaration to control.
  await writeFile(file, '{"mcp":{"same":{"enabled":false}},"plugin":["p"],"model":"other"}')
  openCodeDiscovery.invalidate()
  expect((await readOpenCodeProjectSettings(a)).revision).toBe(first.revision)
  await writeFile(file, '{"mcp":{"same":{"enabled":true}},"plugin":["p"],"model":"other"}')
  openCodeDiscovery.invalidate()
  const bytes = await readFile(file, 'utf8')
  const next = await control.policy.read(a)
  expect(await control.reconcile(next.revision, () => false)).toBe('pending')
  expect(await control.reconcile(next.revision, () => true)).toBe('restart-required')
  expect(
    await control.preview([
      {
        id: 'same',
        name: 'same',
        kind: 'mcp',
        enabled: false,
        status: 'disabled',
        canToggle: false
      }
    ])
  ).toMatchObject([
    {
      enabled: false,
      status: 'disabled',
      canToggle: false,
      controlReason: expect.stringContaining('확인')
    }
  ])
  expect(connect).not.toHaveBeenCalled()
  expect(disconnect).not.toHaveBeenCalled()
  expect(await readFile(file, 'utf8')).toBe(bytes)
  expect((await readOpenCodeProjectSettings(b)).revision).toBe(child.revision)
})

it('changes revision for plugin-only external edits while preserving MCP and other cwd state', async () => {
  root = await mkdtemp(join(tmpdir(), 'orcinus-orca-oc-plugin-revision-'))
  const a = join(root, 'A'),
    b = join(a, 'B')
  await mkdir(b, { recursive: true })
  const file = join(a, 'opencode.jsonc')
  const write = (plugin: unknown, model = 'unchanged'): Promise<void> =>
    writeFile(file, JSON.stringify({ mcp: { docs: { enabled: false } }, plugin, model }))
  await write(['first'])
  const original = await readOpenCodeProjectSettings(a)
  const child = await readOpenCodeProjectSettings(b)
  for (const plugin of [['second'], [['second', { custom: true }]], []]) {
    await write(plugin)
    openCodeDiscovery.invalidate()
    const next = await readOpenCodeProjectSettings(a)
    expect(next.revision).not.toBe(original.revision)
    expect(next.mcp).toEqual(original.mcp)
    expect(await readOpenCodeProjectSettings(b)).toEqual(child)
    await write(plugin, 'unrelated')
    openCodeDiscovery.invalidate()
    expect((await readOpenCodeProjectSettings(a)).revision).toBe(next.revision)
  }
})

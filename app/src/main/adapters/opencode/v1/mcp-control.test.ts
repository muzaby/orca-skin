import type { OpencodeClient } from '@opencode-ai/sdk/v2/client'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { OpenCodeMcpControl } from './mcp-control'

it('applies restored choices once per new directory and overrides same-source project defaults and existing instances', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-mcp-choices-'))
  const a = join(root, 'A'),
    b = join(root, 'B')
  await mkdir(a)
  await mkdir(b)
  const file = join(a, 'opencode.json')
  const contents = '{"mcp":{"project":{"enabled":true}}}'
  await writeFile(file, contents)
  let choices = { 'mcp:docs': false, 'mcp:disabled': true, 'mcp:project': false }
  const control = { global: () => ({ ...choices }) }
  const states = new Map<string, Record<string, { status: string }>>()
  const state = (directory: string): Record<string, { status: string }> => {
    let value = states.get(directory)
    if (!value)
      states.set(
        directory,
        (value = {
          docs: { status: 'connected' },
          disabled: { status: 'disabled' },
          project: { status: 'connected' }
        })
      )
    return value
  }
  const status = vi.fn(async ({ directory }: { directory: string }) => ({
    data: structuredClone(state(directory))
  }))
  const connect = vi.fn(async ({ directory, name }: { directory: string; name: string }) => {
    state(directory)[name] = { status: 'connected' }
    return {}
  })
  const disconnect = vi.fn(async ({ directory, name }: { directory: string; name: string }) => {
    state(directory)[name] = { status: 'disabled' }
    return {}
  })
  const client = { mcp: { status, connect, disconnect } } as unknown as OpencodeClient
  const signal = new AbortController().signal
  try {
    const old = new OpenCodeMcpControl(
      client,
      a,
      control,
      signal,
      undefined,
      undefined,
      undefined,
      { docs: true, disabled: false, project: true }
    )
    old.activate()
    await old.pending()
    await old.reconcileChoices()
    expect(connect.mock.calls.map(([params]) => params)).toEqual([
      { directory: a, name: 'disabled' }
    ])
    expect(disconnect.mock.calls.map(([params]) => params)).toEqual([
      { directory: a, name: 'docs' },
      { directory: a, name: 'project' }
    ])
    choices = { 'mcp:docs': true, 'mcp:disabled': false, 'mcp:project': true }
    old.activate()
    await old.pending()
    const next = new OpenCodeMcpControl(
      client,
      b,
      control,
      signal,
      undefined,
      undefined,
      undefined,
      { docs: true, disabled: false, project: false }
    )
    next.activate()
    await next.pending()
    await next.reconcileChoices()
    expect(
      await old.preview([
        {
          id: 'docs',
          name: 'docs',
          kind: 'mcp',
          enabled: false,
          canToggle: false,
          status: 'disabled'
        }
      ])
    ).toMatchObject([{ enabled: true, status: 'disabled' }])
    expect(await old.pending()).toBe(true)
    await old.reconcileChoices()
    expect(await old.pending()).toBe(false)
    expect(state(a).docs.status).toBe('connected')
    expect(state(a).project.status).toBe('connected')
    expect(connect).toHaveBeenCalledTimes(3)
    expect(disconnect).toHaveBeenCalledTimes(3)
    expect(await readFile(file, 'utf8')).toBe(contents)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('wakes unsafe admission immediately on activity signals and cleans up aborted waits', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-activity-admission-'))
  const controller = new AbortController()
  const client = {
    mcp: {
      status: async () => ({ data: {} }),
      connect: async () => ({}),
      disconnect: async () => ({})
    }
  } as unknown as OpencodeClient
  let idle = false
  let docs = false
  const control = new OpenCodeMcpControl(
    client,
    root,
    { global: () => ({ 'mcp:docs': docs }) },
    controller.signal,
    undefined,
    undefined,
    () => idle,
    { docs: false }
  )
  const action = vi.fn(async () => 'sent')
  try {
    control.activate()
    await control.pending()
    vi.useFakeTimers()
    const pending = control.submit(controller.signal, action)
    for (let i = 0; i < 30; i++) await Promise.resolve()
    expect(action).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(1)
    idle = true
    control.resourceActivityChanged()
    expect(await pending).toBe('sent')
    expect(action).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    idle = false
    docs = true
    const abort = new AbortController()
    const rejected = control.submit(abort.signal, action)
    const assertion = expect(rejected).rejects.toMatchObject({ name: 'AbortError' })
    for (let i = 0; i < 30; i++) await Promise.resolve()
    abort.abort()
    await assertion
    expect(action).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
    controller.abort()
    await rm(root, { recursive: true, force: true })
  }
})

it('merges unspecified directory defaults, explicit global overrides, and managed choices (0339 O3b)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-mcp-o3b-'))
  const controller = new AbortController()
  const states: Record<string, { status: string }> = {
    fallbackOn: { status: 'disabled' },
    overrideOff: { status: 'connected' },
    defaultOff: { status: 'disabled' },
    managedAlias: { status: 'disabled' }
  }
  const connect = vi.fn(async ({ name }: { name: string }) => {
    states[name] = { status: 'connected' }
    return {}
  })
  const disconnect = vi.fn(async ({ name }: { name: string }) => {
    states[name] = { status: 'disabled' }
    return {}
  })
  const client = {
    mcp: {
      status: vi.fn(async () => ({ data: structuredClone(states) })),
      connect,
      disconnect
    }
  } as unknown as OpencodeClient
  const control = new OpenCodeMcpControl(
    client,
    root,
    { global: () => ({ 'mcp:overrideOff': false }) },
    controller.signal,
    undefined,
    { choices: () => ({ managedAlias: true }) },
    () => true,
    { fallbackOn: true, overrideOff: true, defaultOff: false }
  )
  try {
    control.activate()
    await control.pending()
    await control.reconcileChoices()
    expect(connect.mock.calls.map(([p]) => p.name).sort()).toEqual(['fallbackOn', 'managedAlias'])
    expect(disconnect.mock.calls.map(([p]) => p.name)).toEqual(['overrideOff'])
    const rows = await control.preview([
      {
        id: 'fallbackOn',
        name: 'fallbackOn',
        kind: 'mcp',
        enabled: false,
        canToggle: false,
        status: 'connected'
      },
      {
        id: 'overrideOff',
        name: 'overrideOff',
        kind: 'mcp',
        enabled: true,
        canToggle: false,
        status: 'disabled'
      },
      {
        id: 'defaultOff',
        name: 'defaultOff',
        kind: 'mcp',
        enabled: false,
        canToggle: false,
        status: 'disabled'
      },
      {
        id: 'managedAlias',
        name: 'managedAlias',
        kind: 'mcp',
        enabled: false,
        canToggle: false,
        status: 'connected'
      }
    ])
    const selectedById = Object.fromEntries(rows.map((r) => [r.id, r.selected]))
    expect(selectedById).toEqual({
      fallbackOn: true,
      overrideOff: false,
      defaultOff: false,
      managedAlias: true
    })
  } finally {
    controller.abort()
    await rm(root, { recursive: true, force: true })
  }
})

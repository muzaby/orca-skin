import { createElement, useLayoutEffect } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import type {
  NativeResources,
  SetGlobalNativeResourceResult
} from '../../../../../shared/native-resources'
import { errorToastStore } from '../../../shared/errors/errorToastStore'
import { useConfirmStore } from '../../../shared/ui/confirmDialogStore'
import { installFakeDom } from '../../../shared/ui/renderHarness.testfixture'
import { CustomizeList } from '../components/customize/CustomizeList'
import { useNativeMcpCatalog } from './useNativeMcpCatalog'
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock('../../../shared/i18n', async (original) => ({
  ...(await original<typeof import('../../../shared/i18n')>()),
  useI18n: () => ({
    tr: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}(${options.count})`,
    locale: 'ko'
  })
}))
let dom: ReturnType<typeof installFakeDom>
afterEach(() => {
  dom?.unmount()
  useConfirmStore.getState().close()
  for (const toast of errorToastStore.getState().toasts)
    errorToastStore.getState().dismiss(toast.id)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const catalog = (enabled = true): NativeResources => ({
  state: 'disconnected',
  items: [
    {
      id: 'docs',
      name: 'docs',
      kind: 'mcp',
      status: enabled ? 'configured' : 'disabled',
      enabled,
      canToggle: true,
      canOpen: true
    }
  ]
})
const applied = (resources: NativeResources): SetGlobalNativeResourceResult => ({
  status: 'applied',
  resources
})
const flush = async (): Promise<void> => {
  for (let i = 0; i < 16; i++) await Promise.resolve()
  dom.act(() => {})
}

it('refreshes on backend push and focus, coalesces busy and locked pushes and stops after unmount', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const read = vi.fn(async () => catalog())
  const write = vi.fn(async () => applied(catalog(false)))
  let changed!: (event: { backend: 'claude' | 'opencode' }) => void
  const off = vi.fn()
  Object.assign(window, {
    oo: {
      session: {
        globalExtensions: read,
        setGlobalExtension: write,
        onExtensionsChanged: (handler: typeof changed) => {
          changed = handler
          return off
        }
      }
    }
  })
  const { result } = renderCatalog()
  await flush()
  expect(read.mock.calls).toEqual([['claude'], ['opencode']])
  await vi.advanceTimersByTimeAsync(15000)
  expect(read).toHaveBeenCalledTimes(2)
  const focus = vi
    .mocked(window.addEventListener)
    .mock.calls.find(([name]) => name === 'focus')![1] as () => void
  focus()
  await flush()
  expect(read).toHaveBeenCalledTimes(4)
  const busy = Promise.withResolvers<NativeResources>()
  read.mockImplementationOnce(() => busy.promise)
  changed({ backend: 'claude' })
  changed({ backend: 'claude' })
  changed({ backend: 'claude' })
  expect(read).toHaveBeenCalledTimes(5)
  busy.resolve(catalog())
  await flush()
  expect(read.mock.calls.slice(4)).toEqual([['claude'], ['claude']])
  const locked = Promise.withResolvers<SetGlobalNativeResourceResult>()
  write.mockImplementationOnce(() => locked.promise)
  const toggling = result().toggle('opencode', result().list[1].resource)
  changed({ backend: 'opencode' })
  changed({ backend: 'opencode' })
  expect(read).toHaveBeenCalledTimes(6)
  locked.resolve(applied(catalog(false)))
  await toggling
  await flush()
  expect(read.mock.calls.slice(6)).toEqual([['opencode']])
  const delayed = Promise.withResolvers<NativeResources>()
  read.mockImplementationOnce(() => delayed.promise)
  changed({ backend: 'claude' })
  changed({ backend: 'claude' })
  dom.unmount()
  expect(off).toHaveBeenCalledOnce()
  expect(window.removeEventListener).toHaveBeenCalledWith('focus', focus)
  delayed.resolve(catalog())
  changed({ backend: 'opencode' })
  await flush()
  expect(read).toHaveBeenCalledTimes(8)
})

it('queries explicit global scope without owning runtime observations, retains good rows on failure and ignores stale reads', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const read = vi.fn<(backend: string) => Promise<NativeResources>>(async () => catalog())
  const open = vi.fn(async () => {})
  const write = vi.fn(async () => applied(catalog(false)))
  const runtimeRead = vi.fn(),
    observe = vi.fn()
  Object.assign(window, {
    oo: {
      session: {
        globalExtensions: read,
        openGlobalExtension: open,
        setGlobalExtension: write,
        nativeResources: runtimeRead,
        onNativeResourcesChanged: observe
      }
    }
  })
  let result!: ReturnType<typeof useNativeMcpCatalog>
  function Probe(): null {
    const value = useNativeMcpCatalog()
    useLayoutEffect(() => {
      result = value
    }, [value])
    return null
  }
  dom.render(createElement(Probe))
  await flush()
  expect(read.mock.calls.map(([backend]) => backend)).toEqual(['claude', 'opencode'])
  expect(runtimeRead).not.toHaveBeenCalled()
  expect(observe).not.toHaveBeenCalled()
  expect(result.list).toHaveLength(2)
  await result.open('opencode', result.list[1].resource)
  expect(open).toHaveBeenCalledWith({ backend: 'opencode', id: 'docs', kind: 'mcp' })
  read.mockImplementation(async (backend) => {
    if (backend === 'opencode') throw new Error('private')
    return catalog()
  })
  await result.refresh()
  await flush()
  expect(result.failed).toBe(true)
  expect(result.list).toHaveLength(2)
  const delayed = Promise.withResolvers<NativeResources>()
  read.mockImplementation((backend) =>
    backend === 'claude' ? delayed.promise : Promise.resolve(catalog())
  )
  const loading = result.refresh()
  await result.toggle('claude', result.list[0].resource)
  await flush()
  expect(result.list[0].resource.enabled).toBe(false)
  delayed.resolve(catalog(true))
  await loading
  await flush()
  expect(result.list[0].resource.enabled).toBe(false)
  expect(write).toHaveBeenCalledWith({ backend: 'claude', id: 'docs', kind: 'mcp', enabled: false })
  expect(result.failed).toBe(false)
  dom.unmount()
  const calls = read.mock.calls.length
  await vi.advanceTimersByTimeAsync(10_000)
  expect(read).toHaveBeenCalledTimes(calls)
})

it('renders native plugin capabilities and updates the actual row through its toggle', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const plugin = (backend: string, enabled = false): NativeResources => ({
    state: 'disconnected',
    items: [
      {
        id: `${backend}-plugin`,
        name: `${backend}-plugin`,
        kind: 'plugin',
        enabled,
        status: enabled ? 'configured' : 'disabled',
        canToggle: backend === 'claude',
        canOpen: false
      }
    ]
  })
  const write = vi.fn(async () => applied(plugin('claude', true)))
  Object.assign(window, {
    oo: {
      session: {
        globalExtensions: async (backend: string) => plugin(backend),
        setGlobalExtension: write
      }
    }
  })
  function Catalog(): React.ReactElement {
    const native = useNativeMcpCatalog()
    return createElement(CustomizeList, {
      tab: 'providers',
      skills: [],
      mcpServers: [],
      providers: [],
      nativeMcp: native.list,
      onNativeToggle: native.toggle,
      onSelect: vi.fn()
    })
  }
  dom.render(createElement(Catalog))
  await flush()
  const switches = dom.queryAll('[role="switch"]')
  expect(switches).toHaveLength(2)
  expect(switches.map((node) => [node.props.disabled, node.props['aria-checked']])).toEqual([
    [false, false],
    [true, false]
  ])
  expect(dom.query('[title="claude-plugin"]')?.props.className).not.toContain('text-ink3')
  expect(dom.query('[title="opencode-plugin"]')?.props.className).toContain('text-ink3')
  dom.click(switches[0])
  await flush()
  expect(write).toHaveBeenCalledExactlyOnceWith({
    backend: 'claude',
    kind: 'plugin',
    id: 'claude-plugin',
    enabled: true
  })
  expect(dom.queryAll('[role="switch"]')[0].props['aria-checked']).toBe(true)
  expect(dom.queryAll('[role="switch"]')[1].props['aria-checked']).toBe(false)
})

it('reports a choice write failure once and releases the queue for a retry', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const plugins = (enabled = true): NativeResources => ({
    ...catalog(enabled),
    items: catalog(enabled).items.map((item) => ({ ...item, kind: 'plugin' }))
  })
  const write = vi
    .fn()
    .mockRejectedValueOnce(new Error('disk locked'))
    .mockResolvedValueOnce(applied(plugins(false)))
  const logged = vi.fn()
  Object.assign(window, {
    oo: {
      session: { globalExtensions: async () => plugins(), setGlobalExtension: write },
      log: { error: logged }
    }
  })
  let result!: ReturnType<typeof useNativeMcpCatalog>
  function Probe(): null {
    const value = useNativeMcpCatalog()
    useLayoutEffect(() => {
      result = value
    }, [value])
    return null
  }
  dom.render(createElement(Probe))
  await flush()
  const resource = result.list[0].resource
  await result.toggle('claude', resource)
  await flush()
  expect(write).toHaveBeenLastCalledWith({
    backend: 'claude',
    id: 'docs',
    kind: 'plugin',
    enabled: false
  })
  expect(logged).toHaveBeenCalledTimes(1)
  expect(logged.mock.calls[0].slice(0, 2)).toEqual([
    'skills.native.toggle-failed',
    'native-resources'
  ])
  expect(errorToastStore.getState().toasts).toMatchObject([
    { title: 'saveFailed', detail: 'disk locked' }
  ])
  expect(result.list[0].resource.enabled).toBe(true)
  // The failed write leaves no in-flight write behind, so the retry is sent.
  await result.toggle('claude', resource)
  await flush()
  expect(result.list[0].resource.enabled).toBe(false)
  expect(write).toHaveBeenCalledTimes(2)
})

function claudePluginHarness(results: SetGlobalNativeResourceResult[]): {
  write: ReturnType<typeof vi.fn>
  result: () => ReturnType<typeof useNativeMcpCatalog>
} {
  const rows = (backend: string, enabled = true): NativeResources => ({
    state: 'disconnected',
    items: [
      backend === 'claude'
        ? {
            id: 'superpowers',
            name: 'superpowers@market',
            kind: 'plugin',
            enabled,
            status: enabled ? 'configured' : 'disabled',
            canToggle: true
          }
        : {
            id: 'docs',
            name: 'docs',
            kind: 'mcp',
            enabled,
            status: enabled ? 'configured' : 'disabled',
            canToggle: true
          }
    ]
  })
  const write = vi.fn()
  for (const value of results) write.mockResolvedValueOnce(value)
  write.mockImplementation(async (request: { backend: string; enabled: boolean }) =>
    applied(rows(request.backend, request.enabled))
  )
  Object.assign(window, {
    oo: {
      session: {
        globalExtensions: async (backend: string) => rows(backend),
        setGlobalExtension: write
      }
    }
  })
  let current!: ReturnType<typeof useNativeMcpCatalog>
  function Probe(): null {
    const value = useNativeMcpCatalog()
    useLayoutEffect(() => {
      current = value
    }, [value])
    return null
  }
  dom.render(createElement(Probe))
  return { write, result: () => current }
}

it('applies a Claude plugin change without a dialog when no Claude session is busy', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const { write, result } = claudePluginHarness([])
  await flush()
  const claude = result().list.find((item) => item.backend === 'claude')!
  await result().toggle('claude', claude.resource)
  await flush()
  expect(write).toHaveBeenCalledExactlyOnceWith({
    backend: 'claude',
    id: 'superpowers',
    kind: 'plugin',
    enabled: false
  })
  expect(useConfirmStore.getState().request).toBeNull()
  expect(result().list.find((item) => item.backend === 'claude')!.resource.enabled).toBe(false)
})

it('never opens the Claude dialog for OpenCode MCP toggles', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const { write, result } = claudePluginHarness([])
  await flush()
  const docs = result().list.find((item) => item.backend === 'opencode')!
  await result().toggle('opencode', docs.resource)
  await flush()
  expect(write).toHaveBeenCalledExactlyOnceWith({
    backend: 'opencode',
    id: 'docs',
    kind: 'mcp',
    enabled: false
  })
  expect(useConfirmStore.getState().request).toBeNull()
  expect(result().list.find((item) => item.backend === 'opencode')!.resource.enabled).toBe(false)
})

/** Persist choices per harness after its save completes. */
function nativeMain(): {
  read: ReturnType<typeof vi.fn>
  write: ReturnType<typeof vi.fn>
  choices: Record<string, boolean>
  hold(on: boolean): void
  release(): void
} {
  const choices: Record<string, boolean> = {
    'claude:a': true,
    'claude:b': true,
    'opencode:c': true
  }
  let holding = false
  const held: (() => void)[] = []
  const rows = (backend: string): NativeResources => ({
    state: 'disconnected',
    items: Object.entries(choices)
      .filter(([key]) => key.startsWith(`${backend}:`))
      .map(([key, enabled]) => ({
        id: key.split(':')[1],
        name: key.split(':')[1],
        kind: 'plugin' as const,
        enabled,
        status: enabled ? ('configured' as const) : ('disabled' as const),
        canToggle: true
      }))
  })
  const read = vi.fn(async (backend: string) => rows(backend))
  const write = vi.fn(async (request: { backend: string; id: string; enabled: boolean }) => {
    if (holding) await new Promise<void>((resolve) => held.push(resolve))
    choices[`${request.backend}:${request.id}`] = request.enabled
    return applied(rows(request.backend))
  })
  Object.assign(window, {
    oo: { session: { globalExtensions: read, setGlobalExtension: write } }
  })
  return {
    read,
    write,
    choices,
    hold: (on) => {
      holding = on
    },
    release: () => {
      for (const resolve of held.splice(0)) resolve()
    }
  }
}

type Catalog = ReturnType<typeof useNativeMcpCatalog>
function renderCatalog(): { result: () => Catalog; renders: Catalog['list'][] } {
  const renders: Catalog['list'][] = []
  let current!: Catalog
  function View(): React.ReactElement {
    const native = useNativeMcpCatalog()
    current = native
    renders.push(native.list)
    return createElement(CustomizeList, {
      tab: 'providers',
      skills: [],
      mcpServers: [],
      providers: [],
      nativeMcp: native.list,
      onNativeToggle: native.toggle,
      onSelect: vi.fn()
    })
  }
  dom.render(createElement(View))
  return { result: () => current, renders }
}
const row = (catalog: Catalog, id: string): Catalog['list'][number]['resource'] =>
  catalog.list.find((item) => item.resource.id === id)!.resource
const switches = (): { disabled: boolean; checked: boolean }[] =>
  dom.queryAll('[role="switch"]').map((node) => ({
    disabled: Boolean(node.props.disabled),
    checked: Boolean(node.props['aria-checked'])
  }))

// 0332 D-026: the 0284 harness lock is withdrawn — another row of the same harness can be
// toggled while a write is in flight. List reads still wait for in-flight writes.
it('sends a toggle for another row of the same harness while a write is in flight', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const main = nativeMain()
  const { result } = renderCatalog()
  await flush()
  main.hold(true)
  void result().toggle('claude', row(result(), 'a'))
  void result().toggle('claude', row(result(), 'b'))
  await flush()
  expect(main.write.mock.calls.map(([request]) => `${request.backend}:${request.id}`)).toEqual([
    'claude:a',
    'claude:b'
  ])
  // Focus refresh waits for the writing harness and refreshes the other one.
  const reads = (backend: string): number =>
    main.read.mock.calls.filter(([value]) => value === backend).length
  const before = { claude: reads('claude'), opencode: reads('opencode') }
  void result().refresh()
  await flush()
  expect({ claude: reads('claude'), opencode: reads('opencode') }).toEqual({
    claude: before.claude,
    opencode: before.opencode + 1
  })
  main.hold(false)
  main.release()
  await flush()
  expect(main.choices).toEqual({ 'claude:a': false, 'claude:b': false, 'opencode:c': true })
  expect(reads('claude')).toBe(before.claude + 1)
})

it('disables only the pressed switch until its write settles (0332 D-026)', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const main = nativeMain()
  renderCatalog()
  await flush()
  expect(switches()).toEqual([
    { disabled: false, checked: true },
    { disabled: false, checked: true },
    { disabled: false, checked: true }
  ])
  main.hold(true)
  dom.click(dom.queryAll('[role="switch"]')[0])
  await flush()
  // Claude a, Claude b, OpenCode c.
  expect(switches().map(({ disabled }) => disabled)).toEqual([true, false, false])
  main.hold(false)
  main.release()
  await flush()
  expect(switches()).toEqual([
    { disabled: false, checked: false },
    { disabled: false, checked: true },
    { disabled: false, checked: true }
  ])
})

it('applies consecutive Claude plugin toggles one at a time without disturbing other rows', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const main = nativeMain()
  const { renders } = renderCatalog()
  await flush()
  const click = (index: number): void => dom.click(dom.queryAll('[role="switch"]')[index])

  click(0)
  await flush()
  click(1)
  await flush()
  expect(useConfirmStore.getState().request).toBeNull()
  expect(main.write.mock.calls.map(([request]) => request.id)).toEqual(['a', 'b'])
  expect(main.choices).toEqual({ 'claude:a': false, 'claude:b': false, 'opencode:c': true })
  // Every rendered list: OpenCode untouched, and B never changes before A.
  const states = renders
    .filter((list) => list.length === 3)
    .map((list) =>
      list.map(({ resource }) => `${resource.id}:${resource.enabled}:${resource.status}`).join(' ')
    )
  expect([...new Set(states)]).toEqual([
    'a:true:configured b:true:configured c:true:configured',
    'a:false:disabled b:true:configured c:true:configured',
    'a:false:disabled b:false:disabled c:true:configured'
  ])
})

it('toasts a list failure once when a harness enters the failed state, again only after recovery', async () => {
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const logged = vi.fn()
  const outcomes: Array<'reject' | 'resolve'> = ['reject', 'reject', 'resolve', 'reject']
  let claudeReads = 0
  const read = vi.fn(async (backend: 'claude' | 'opencode') => {
    if (backend === 'opencode') return catalog()
    const outcome = outcomes[claudeReads++] ?? 'resolve'
    if (outcome === 'reject') throw new Error('settings could not be read')
    return catalog()
  })
  Object.assign(window, {
    oo: {
      session: { globalExtensions: read, onExtensionsChanged: () => () => {} },
      log: { error: logged }
    }
  })
  const { result } = renderCatalog()
  await flush()
  const focus = vi
    .mocked(window.addEventListener)
    .mock.calls.find(([name]) => name === 'focus')![1] as () => void
  const loadFailures = (): number =>
    logged.mock.calls.filter(([event]) => event === 'skills.native.load-failed').length
  expect(result().failed).toBe(true)
  expect(loadFailures()).toBe(1)
  expect(logged.mock.calls[0].slice(0, 2)).toEqual([
    'skills.native.load-failed',
    'native-resources'
  ])
  expect(errorToastStore.getState().toasts).toMatchObject([{ title: 'loadFailed' }])
  focus()
  await flush()
  expect(result().failed).toBe(true)
  expect(loadFailures()).toBe(1)
  focus()
  await flush()
  expect(result().failed).toBe(false)
  expect(loadFailures()).toBe(1)
  focus()
  await flush()
  expect(result().failed).toBe(true)
  expect(loadFailures()).toBe(2)
  expect(claudeReads).toBe(4)
})

it('keeps Orcinus orca rows that carry their source and sends that source only for them (0333 §9.1)', async () => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const items: NativeResources['items'] = [
    { id: 'docs', name: 'docs', kind: 'mcp', status: 'configured', enabled: true, canToggle: true },
    {
      id: 'managed:user:docs',
      name: 'docs',
      kind: 'mcp',
      status: 'configured',
      enabled: true,
      canToggle: true,
      origin: 'orcinus-orca',
      managedSource: { kind: 'user', sourceId: 'docs' }
    },
    // An Orcinus orca observation without a source is a session alias, not a catalog row.
    {
      id: 'alias',
      name: 'alias',
      kind: 'mcp',
      status: 'connected',
      enabled: true,
      canToggle: false,
      origin: 'orcinus-orca'
    }
  ]
  const write = vi.fn<(request: Record<string, unknown>) => Promise<SetGlobalNativeResourceResult>>(
    async () => applied({ state: 'disconnected', items })
  )
  Object.assign(window, {
    oo: {
      session: {
        globalExtensions: async (backend: string) =>
          backend === 'opencode'
            ? { state: 'disconnected', items }
            : { state: 'disconnected', items: [] },
        setGlobalExtension: write
      }
    }
  })
  let native: ReturnType<typeof useNativeMcpCatalog> | undefined
  function Probe(): null {
    native = useNativeMcpCatalog()
    return null
  }
  dom.render(createElement(Probe))
  await flush()
  expect(native!.list.map(({ resource }) => resource.id)).toEqual(['docs', 'managed:user:docs'])
  await native!.toggle('opencode', native!.list[1].resource)
  await flush()
  await native!.toggle('opencode', native!.list[0].resource)
  await flush()
  const [managed, plain] = write.mock.calls.map(([request]) => request)
  expect(managed.managedSource).toEqual({ kind: 'user', sourceId: 'docs' })
  expect(Object.hasOwn(plain, 'managedSource')).toBe(false)
})

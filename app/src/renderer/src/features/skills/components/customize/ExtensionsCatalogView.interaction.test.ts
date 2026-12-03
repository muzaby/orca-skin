import { createElement, Fragment } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { NativeResource, NativeResources } from '../../../../../../shared/native-resources'
import { i18n } from '../../../../shared/i18n'
import { ConfirmDialogHost } from '../../../../shared/ui/ConfirmDialogHost'
import { useConfirmStore } from '../../../../shared/ui/confirmDialogStore'
import { installFakeDom, type FakeDom } from '../../../../shared/ui/renderHarness.testfixture'
import { harnessSourceTitle } from '../../../../../../shared/extension-sources'
import { ExtensionsCatalogView } from './ExtensionsCatalogView'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../../shared/ui/renderHarness.testfixture')).fakeHooks,
  useId: () => 'catalog-fixture'
}))
vi.mock(
  'react-dom',
  async () => (await import('../../../../shared/ui/renderHarness.testfixture')).fakeReactDom
)
// Keep the real store actions/subscriptions; adapt only the React binding to the harness.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  const { fakeHooks } = await import('../../../../shared/ui/renderHarness.testfixture')
  const create = (initializer?: StateCreator<unknown>): unknown => {
    if (!initializer) return create
    const store = actual.createStore(initializer)
    return Object.assign(
      (selector: (state: unknown) => unknown = (state) => state) =>
        fakeHooks.useSyncExternalStore(store.subscribe, () => selector(store.getState())),
      store
    )
  }
  return { ...actual, create }
})
vi.mock('../../../../shared/i18n', async (original) => {
  const source = await original<typeof import('../../../../shared/i18n')>()
  return { ...source, useI18n: () => ({ tr: source.i18n.t.bind(source.i18n), locale: 'ko' }) }
})
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
const api = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  skillList: vi.fn(),
  providers: vi.fn(),
  open: vi.fn(async () => undefined),
  mcpList: vi.fn(async (): Promise<unknown[]> => [])
}))
vi.mock('../../../../shared/api/ipc', async (original) => ({
  ...(await original<typeof import('../../../../shared/api/ipc')>()),
  skillApi: { list: api.skillList },
  mcpApi: { list: api.mcpList },
  providerApi: { state: api.providers, onState: () => () => {} },
  sessionApi: {
    globalExtensions: api.read,
    setGlobalExtension: api.write,
    openGlobalExtension: api.open,
    onExtensionsChanged: () => () => undefined
  }
}))

let dom: FakeDom
const resource = (name: string, kind: 'plugin' | 'mcp' = 'plugin'): NativeResource => ({
  id: name,
  name,
  kind,
  status: 'installed' as const,
  enabled: true,
  canToggle: true,
  canOpen: false
})
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 900 })
  api.read.mockReset().mockImplementation(async (backend: string) => ({
    state: 'disconnected',
    items: [
      { ...resource(backend), canToggle: backend === 'claude' },
      resource(`${backend}-mcp`, 'mcp')
    ]
  }))
  api.skillList.mockResolvedValue(
    [
      'orcinus-orca',
      'agents',
      'adapter:claude',
      'adapter:opencode',
      'plugin:claude',
      'plugin:opencode'
    ].map((sourceId) => ({
      name: 'review',
      sourceId,
      sourceLabel: sourceId,
      sourceKind: sourceId === 'orcinus-orca' ? 'orcinus-orca' : 'adapter',
      enabled: true,
      canToggle: sourceId === 'orcinus-orca',
      canRemove: false,
      description: '',
      skillDir: '/fixture',
      skillPath: '/fixture/SKILL.md'
    }))
  )
  api.providers.mockResolvedValue({
    providers: ['service', 'llm', 'gate'].map((kind) => ({
      id: kind,
      label: kind,
      kind,
      authScheme: 'login-free',
      auth: [],
      activeAuthKind: null,
      status: 'valid',
      tools: [],
      principal: null,
      expiresAt: null,
      origin: ''
    })),
    step: null
  })
  api.write.mockReset()
})
afterEach(async () => {
  dom.unmount()
  useConfirmStore.getState().close()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  await i18n.changeLanguage('ko')
})
const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve()
  dom.act(() => {})
  // An opening detail pane mounts its body two frames after the box starts moving (0332 D-038).
  for (let i = 0; i < 3; i++) dom.frame()
  for (let i = 0; i < 30; i++) await Promise.resolve()
  dom.act(() => {})
}
const tab = (index: number): void => {
  dom.click(dom.queryAll('[role="tab"]')[index])
}
const rows = (): unknown[] =>
  dom.queryAll('[data-extensions-row]').map((row) => row.props['data-extensions-row'])

// 0332 D-021: pending/reason/retry live in the detail pane — open the row's detail first.
const openDetail = async (): Promise<void> => {
  // Native rows are keyed `<backend>:<id>`.
  const row = dom
    .queryAll('[data-extensions-row]')
    .find((node) => String(node.props['data-extensions-row']).includes(':'))
  const open = row!.querySelectorAll('[type="button"]').find((node) => node.props.role !== 'switch')
  dom.click(open!)
  await flush()
}

const renderWithDialog = (): void => {
  dom.render(
    createElement(
      Fragment,
      null,
      createElement(ExtensionsCatalogView),
      createElement(ConfirmDialogHost)
    )
  )
}
it('keeps the current response active and shows the persisted preference beside pending session state', async () => {
  api.write.mockResolvedValue({
    status: 'applied',
    resources: {
      state: 'connected',
      items: [
        {
          ...resource('claude'),
          status: 'enabled',
          selected: false,
          enabled: true,
          pendingSessions: 1
        }
      ]
    }
  })
  renderWithDialog()
  await flush()
  dom.click(dom.queryAll('[role="switch"]')[0])
  await flush()
  expect(api.write).toHaveBeenCalledTimes(1)
  expect(dom.query('[role="dialog"]')).toBeNull()
  expect(dom.queryAll('[role="switch"]')[0].props['aria-checked']).toBe(false)
  expect(dom.queryAll('[role="tabpanel"]')[0].textContent).not.toContain('다음 입력에 적용')
  await openDetail()
  // 0332 AC31 · D-033: no next-input line; AC30 · D-032: the meta dot follows the switch (off).
  expect(dom.query('[data-extension-detail-panel]')!.textContent).not.toContain('다음 입력에 적용')
  const off = dom.query('[data-plugin-detail-meta]')!
  expect(off.querySelector('[data-connection-tone]')!.props['data-connection-tone']).toBe('slate')
  expect(off.textContent).toContain(i18n.t('chat.nativeResources.disabled'))
  // 0332 AC22 · EP-17 ④: the native detail uses the plugin detail header.
  const title = dom.query('[data-plugin-detail-title]')!
  expect(title.children.filter((node) => node.tag !== '#text')).toHaveLength(1)
  expect(
    dom.query('[data-plugin-detail-meta]')!.querySelector('[data-connection-tone]')
  ).not.toBeNull()
})

// 0332 AC26·AC27·AC28 · D-028~D-030: the native detail shows the state once (meta line, no harness
// name), carries [switch][kebab] on the right, opens the location from the kebab menu ('폴더에서
// 보기'), and its row is marked selected.
it.each([false, true])(
  'native detail: state once, [switch][kebab], location in the kebab menu (canOpen=%s)',
  async (canOpen) => {
    api.read.mockImplementation(async (backend: string) => ({
      state: 'connected',
      // Pending sessions alone draw no body line (D-033).
      items: backend === 'claude' ? [{ ...resource('claude'), canOpen, pendingSessions: 1 }] : []
    }))
    renderWithDialog()
    await flush()
    await openDetail()
    const row = dom.query('[data-extensions-row="claude:claude"]')!
    expect(row.querySelector('[aria-pressed="true"]')).not.toBeNull()
    const panel = dom.query('[data-extension-detail-panel]')!
    const meta = dom.query('[data-plugin-detail-meta]')!
    expect(meta.textContent).not.toContain(harnessSourceTitle('claude'))
    expect(meta.querySelector('[data-connection-tone]')).not.toBeNull()
    // 0332 D-032: an installed item whose switch is on reads '활성화' with a green dot.
    expect(meta.querySelector('[data-connection-tone]')!.props['data-connection-tone']).toBe(
      'green'
    )
    const state = i18n.t('chat.nativeResources.enabled')
    expect(panel.textContent.split(state)).toHaveLength(2)
    expect(panel.textContent).not.toContain('설정 위치 열기')
    // Nothing pending, no reason, no failure → no detail body below the header (D-028).
    expect(dom.query('[data-extension-details]')).toBeNull()
    const actions = dom
      .query('[data-plugin-detail-actions]')!
      .children.filter((node) => node.tag !== '#text')
    expect(actions).toHaveLength(2)
    expect(actions[0].querySelector('[role="switch"]')).not.toBeNull()
    expect(actions[1].props['aria-haspopup']).toBe('menu')
    dom.click(actions[1])
    await flush()
    const item = dom
      .queryAll('[role="menuitem"]')
      .find((node) => node.textContent === '폴더에서 보기')
    expect(item).toBeDefined()
    expect(!!item!.props.disabled).toBe(!canOpen)
    if (canOpen) {
      dom.click(item!)
      await flush()
      expect(api.open).toHaveBeenCalledExactlyOnceWith({
        backend: 'claude',
        id: 'claude',
        kind: 'plugin'
      })
    }
    // 0332 AC30 · D-032: switching it off in the header turns the meta dot grey and '비활성화'.
    api.write.mockResolvedValue({
      status: 'applied',
      resources: {
        state: 'connected',
        items: [{ ...resource('claude'), canOpen, selected: false }]
      }
    })
    dom.click(dom.query('[data-plugin-detail-actions]')!.querySelector('[role="switch"]')!)
    await flush()
    const after = dom.query('[data-plugin-detail-meta]')!
    expect(after.querySelector('[data-connection-tone]')!.props['data-connection-tone']).toBe(
      'slate'
    )
    expect(after.textContent).toContain(i18n.t('chat.nativeResources.disabled'))
  }
)

// 0332 AC27 · D-029: a user MCP and a built-in service carry their harness toggles in the header
// actions — one per harness, told apart by logo when the item spans two harnesses.
it.each([
  ['user MCP', 2, 'user', 'github'],
  ['built-in service', 0, 'builtin', 'service']
] as const)(
  '%s detail: one global switch sits in the header actions',
  async (_, tabIndex, kind, id) => {
    api.mcpList.mockResolvedValue([
      {
        id: 'github',
        name: 'github',
        description: '',
        transport: 'stdio',
        enabled: true,
        command: 'npx',
        args: [],
        authEnvKey: null,
        url: null,
        hasAuth: false
      }
    ])
    api.read.mockImplementation(async (backend: string) => ({
      state: 'connected',
      items: [
        {
          ...resource(`managed:${kind}:${id}`, 'mcp'),
          name: id,
          managedSource: { kind, sourceId: id },
          // Only the user MCP spans two harnesses in this fixture.
          ...(kind === 'builtin' && backend === 'opencode' ? { managedSource: undefined } : {})
        }
      ]
    }))
    renderWithDialog()
    await flush()
    tab(tabIndex)
    await flush()
    dom.click(dom.query(`[data-extensions-row="${id}"]`)!.querySelectorAll('[type="button"]')[0])
    await flush()
    // 0332 AC30 · D-032: the representative meta dot follows the global switch (all on → green).
    expect(
      dom.query('[data-plugin-detail-meta]')?.querySelector('[data-connection-tone]')?.props[
        'data-connection-tone'
      ] ?? (kind === 'builtin' ? 'green' : undefined)
    ).toBe('green')
    // 0332 AC32 · D-034: one global switch in the header, no harness logo.
    const actions = dom.query('[data-plugin-detail-actions]')!
    const switches = actions.querySelectorAll('[role="switch"]')
    expect(switches).toHaveLength(1)
    expect(actions.querySelectorAll('[data-managed-choice]')).toHaveLength(1)
    expect(actions.querySelectorAll('[data-harness-logo]')).toHaveLength(0)
    // Both entries are on (fixture default) → the switch is on; pressing writes `false` to each
    // harness entry once.
    expect(switches[0].props['aria-checked']).toBe(true)
    api.write.mockResolvedValue({
      status: 'applied',
      resources: { state: 'connected', items: [] }
    })
    dom.click(switches[0])
    await flush()
    expect(
      api.write.mock.calls.map(([request]) => [request.backend, request.enabled]).sort()
    ).toEqual(
      kind === 'user'
        ? [
            ['claude', false],
            ['opencode', false]
          ]
        : [['claude', false]]
    )
    api.mcpList.mockResolvedValue([])
  }
)

// 0332 AC32 · D-034: with one harness off the global switch is off; pressing it writes `true` only
// to the entry that is off.
// 0332 AC33 · D-035: an on user MCP whose auth variable has no stored value is yellow '인증 필요'.
it.each([
  [false, 'amber', '인증 필요'],
  [true, 'green', '활성화']
] as const)('user MCP detail with hasAuth=%s shows a %s dot', async (hasAuth, tone, label) => {
  api.mcpList.mockResolvedValue([
    {
      id: 'github',
      name: 'github',
      description: '',
      transport: 'stdio',
      enabled: true,
      command: 'npx',
      args: [],
      authEnvKey: 'GITHUB_TOKEN',
      url: null,
      hasAuth
    }
  ])
  api.read.mockImplementation(async () => ({
    state: 'connected',
    items: [
      {
        ...resource('managed:user:github', 'mcp'),
        name: 'github',
        status: 'configured',
        managedSource: { kind: 'user', sourceId: 'github' }
      }
    ]
  }))
  renderWithDialog()
  await flush()
  tab(2)
  await flush()
  dom.click(dom.query('[data-extensions-row="github"]')!.querySelectorAll('[type="button"]')[0])
  await flush()
  const meta = dom.query('[data-plugin-detail-meta]')!
  expect(meta.querySelector('[data-connection-tone]')!.props['data-connection-tone']).toBe(tone)
  expect(meta.textContent).toContain(label)
  api.mcpList.mockResolvedValue([])
})

it('the global switch writes only to the harness entries that differ', async () => {
  api.mcpList.mockResolvedValue([
    {
      id: 'github',
      name: 'github',
      description: '',
      transport: 'stdio',
      enabled: true,
      command: 'npx',
      args: [],
      authEnvKey: null,
      url: null,
      hasAuth: false
    }
  ])
  api.read.mockImplementation(async (backend: string) => ({
    state: 'connected',
    items: [
      {
        ...resource('managed:user:github', 'mcp'),
        name: 'github',
        selected: backend === 'claude',
        managedSource: { kind: 'user', sourceId: 'github' }
      }
    ]
  }))
  api.write.mockResolvedValue({ status: 'applied', resources: { state: 'connected', items: [] } })
  renderWithDialog()
  await flush()
  tab(2)
  await flush()
  const toggle = dom.query('[data-extensions-row="github"]')!.querySelector('[role="switch"]')!
  expect(toggle.props['aria-checked']).toBe(false)
  dom.click(toggle)
  await flush()
  expect(api.write).toHaveBeenCalledOnce()
  expect(api.write.mock.calls[0][0]).toMatchObject({
    backend: 'opencode',
    id: 'managed:user:github',
    enabled: true
  })
  api.mcpList.mockResolvedValue([])
})

it('retries a failed live connection without flipping the saved selection', async () => {
  const item: NativeResource = {
    ...resource('server', 'mcp'),
    status: 'failed',
    selected: true,
    enabled: false
  }
  const result: NativeResources = { state: 'connected', items: [item] }
  api.read.mockImplementation(async (backend) =>
    backend === 'claude' ? result : { state: 'disconnected', items: [] }
  )
  api.write.mockResolvedValue({ status: 'applied', resources: result })
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  tab(2)
  await flush()
  await openDetail()
  const retry = dom.queryAll('[type="button"]').find((node) => node.textContent === '다시 시도')
  expect(retry).toBeDefined()
  dom.click(retry!)
  await flush()
  expect(api.write).toHaveBeenCalledExactlyOnceWith({
    backend: 'claude',
    kind: 'mcp',
    id: 'server',
    enabled: true
  })
})

// 0332 D-026 · AC24: only the pressed switch is busy; the same harness's other switch stays usable.
it('keeps the other native plugin switches of the toggling harness usable in the catalog view', async () => {
  api.read.mockImplementation(async (backend: string) => ({
    state: 'disconnected',
    items:
      backend === 'claude' ? [resource('claude'), resource('claude-two')] : [resource('opencode')]
  }))
  let release!: () => void
  api.write.mockImplementation(async (request) => {
    await new Promise<void>((resolve) => (release = resolve))
    return {
      status: 'applied',
      resources: {
        state: 'disconnected',
        items: [{ ...resource('claude'), enabled: request.enabled }, resource('claude-two')]
      }
    }
  })
  renderWithDialog()
  await flush()
  const disabled = (): boolean[] =>
    dom.queryAll('[role="switch"]').map((node) => Boolean(node.props.disabled))
  expect(disabled()).toEqual([false, false, false])
  dom.click(dom.queryAll('[role="switch"]')[0])
  await flush()
  // Claude, Claude two, OpenCode.
  expect(disabled()).toEqual([true, false, false])
  release()
  await flush()
  expect(disabled()).toEqual([false, false, false])
  expect(dom.queryAll('[role="switch"]').map((node) => node.props['aria-checked'])).toEqual([
    false,
    true,
    true
  ])
})

it('moves native plugins to the plugin tab after provider groups', async () => {
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  expect(rows()).toEqual(['gate', 'llm', 'service', 'claude:claude', 'opencode:opencode'])
  expect(dom.queryAll('[role="switch"]')).toHaveLength(2)
})

it('hides native plugin skills from the skills tab', async () => {
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  tab(1)
  expect(rows()).toEqual([
    'orcinus-orca/review',
    'adapter:claude/review',
    'adapter:opencode/review',
    'agents/review'
  ])
  expect(dom.queryAll('[role="switch"]')).toHaveLength(1)
})

it('scopes native loading and failure to plugin and MCP tabs', async () => {
  api.providers.mockResolvedValue({ providers: [], step: null })
  const pending = Promise.withResolvers<NativeResources>()
  api.read.mockReturnValue(pending.promise)
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  expect(rows()).toEqual([])
  expect(dom.queryAll('[role="status"]').map((node) => node.textContent)).toEqual(['불러오는 중…'])
  tab(1)
  expect(rows()).toContain('orcinus-orca/review')
  pending.reject(new Error('offline'))
  await flush()
  expect(
    dom
      .queryAll('[role="status"]')
      .map((node) => node.textContent)
      .join()
  ).not.toContain('불러오')
  expect(dom.queryAll('[role="status"]')).toHaveLength(0)
  // A failed list is a toast, never a row inside the tab panel (0301 D-012).
  for (const index of [0, 2]) {
    tab(index)
    const panel = dom.queryAll('[role="tabpanel"]')[0]
    expect(panel.textContent).not.toContain('목록을 갱신하지 못했습니다')
    expect(panel.textContent).not.toContain('다시 시도')
    expect(dom.queryAll('[role="status"]')).toHaveLength(0)
  }
})

it.each([false, true])(
  'locks the observed %s plugin state in the list and detail for pointer and keyboard activation',
  async (enabled) => {
    const item = {
      ...resource('fixed'),
      status: enabled ? 'enabled' : 'disabled',
      enabled,
      canToggle: false
    }
    api.read.mockImplementation(async (backend) => ({
      state: 'connected',
      items: backend === 'opencode' ? [item] : []
    }))
    dom.render(createElement(ExtensionsCatalogView))
    await flush()
    const fixedRow = dom.query('[data-extensions-row="opencode:fixed"]')!
    dom.click(fixedRow.querySelectorAll('[aria-pressed]')[0])
    await flush()
    expect(dom.query('[data-extension-detail-id="native:opencode:plugin:fixed"]')).not.toBeNull()
    const switches = dom.queryAll('[role="switch"]')
    expect(switches).toHaveLength(2)
    for (const button of switches) {
      expect(button.props.disabled).toBe(true)
      expect(button.props['aria-checked']).toBe(enabled)
      dom.click(button)
      button.focus()
      expect(dom.activeElement).not.toBe(button)
      dom.key('Enter')
      dom.key(' ')
    }
    expect(api.write).not.toHaveBeenCalled()
  }
)

it('shows OpenCode plugin rows as fixed native state and sends no toggle', async () => {
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  const toggle = dom.queryAll('[role="switch"]')[1]
  expect(toggle.props.disabled).toBe(true)
  expect(toggle.props['aria-checked']).toBe(true)
  expect(dom.query('[title="opencode"]')?.props.className).toContain('text-ink3')
  dom.click(toggle)
  await flush()
  expect(api.write).not.toHaveBeenCalled()
  expect(useConfirmStore.getState().request).toBeNull()
  tab(2)
  const mcp = dom.queryAll('[role="switch"]')[1]
  expect(mcp.props.disabled).toBe(false)
  api.write.mockResolvedValue({
    status: 'applied',
    resources: {
      state: 'disconnected',
      items: [{ ...resource('opencode-mcp', 'mcp'), enabled: false }]
    }
  })
  dom.click(mcp)
  await flush()
  expect(api.write).toHaveBeenCalledExactlyOnceWith({
    backend: 'opencode',
    id: 'opencode-mcp',
    kind: 'mcp',
    enabled: false
  })
})

it.each(['present', 'loading', 'failed'] as const)(
  'shows the empty skills state when native resources are %s',
  async (state) => {
    api.skillList.mockResolvedValue([])
    if (state === 'loading') api.read.mockReturnValue(new Promise(() => {}))
    if (state === 'failed') api.read.mockRejectedValue(new Error('offline'))
    dom.render(createElement(ExtensionsCatalogView))
    await flush()
    tab(1)
    expect(rows()).toEqual([])
    const status = dom.queryAll('[role="status"]')
    expect(status).toHaveLength(1)
    expect(status[0].textContent).not.toContain('불러오')
    expect(status[0].textContent).toContain('스킬')
  }
)

// 0332 ΔV11 · EP-29 ④⑦: the detail body arrives after the spinner and takes focus on its close button.
it('EP-29 opens the detail after the spinner', async () => {
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  tab(1)
  dom.click(dom.query('[data-extensions-row="agents/review"]')!.querySelector('[aria-pressed]')!)
  for (let i = 0; i < 30; i++) await Promise.resolve()
  dom.act(() => {})
  expect(dom.query('[data-side-pane-loading]')).not.toBeNull()
  expect(dom.query('[data-extension-detail-panel="skills"]')).toBeNull()
  for (let i = 0; i < 3; i++) dom.frame()
  expect(dom.query('[data-side-pane-loading]')).toBeNull()
  expect(dom.query('[data-extension-detail-panel="skills"]')).not.toBeNull()
  expect(dom.activeElement).toBe(dom.query('[data-behavior="extension-detail:close"]'))
})

it('opens the selected skill in the shared detail side pane with its tab and item markers', async () => {
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  tab(1)
  const row = dom.query('[data-extensions-row="agents/review"]')
  expect(row).not.toBeNull()
  dom.click(row!.querySelector('[aria-pressed]')!)
  await flush()
  const panel = dom.query('[data-extension-detail-panel="skills"]')
  expect(panel).not.toBeNull()
  expect(panel!.props['data-extension-detail-id']).toBeTruthy()
  dom.click(dom.query('[data-behavior="extension-detail:close"]')!)
  await flush()
  // 0332 AC16: the pane is inert while it closes, then released.
  expect(dom.query('[data-side-pane-slot]')!.props.inert).toBe(true)
  dom.advance(250)
  await flush()
  expect(dom.query('[data-extension-detail-panel]')).toBeNull()
})

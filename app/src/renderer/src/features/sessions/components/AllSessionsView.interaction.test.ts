import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SessionListItem } from '../../../../../shared/ipc'
import { installFakeDom, type FakeDom } from '../../../shared/ui/renderHarness.testfixture'
import { AllSessionsScreen, type AllSessionsScreenProps } from './AllSessionsView'
import type { AgentAppearanceResolver } from './SessionRow'
import type { BodyHits } from '../hooks/useBodySearch'
import type { StateCreator } from 'zustand/vanilla'

// 0335 ΔV2 D-018 (verify 5 D-23): the "모든 대화" screen items that only show after a tab, a
// search or a menu action — body excerpt with the header-search highlight, cwd second line,
// per-cause empty states, pin mark, focus back to the tab after unpinning and list dividers. The
// virtual-window row position is `AllSessionsView.virtual.test.ts`.

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks,
  useId: () => 'all-sessions'
}))
vi.mock(
  'react-dom',
  async () => (await import('../../../shared/ui/renderHarness.testfixture')).fakeReactDom
)
// Keep the real store; adapt only the React binding to the harness.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  const { fakeHooks } = await import('../../../shared/ui/renderHarness.testfixture')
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
vi.mock('../../../shared/i18n', async (original) => {
  const source = await original<typeof import('../../../shared/i18n')>()
  return { ...source, useI18n: () => ({ tr: source.i18n.t.bind(source.i18n), locale: 'ko' }) }
})

const appearance: AgentAppearanceResolver = (kind) =>
  (
    ({
      work: { navIcon: 'checklist', label: 'chat.agent.work' },
      code: { navIcon: 'terminal2', label: 'chat.agent.code' }
    }) as const
  )[kind]

function session(id: string, title: string, over: Partial<SessionListItem> = {}): SessionListItem {
  return {
    agentKind: 'code',
    id,
    backend: 'claude',
    title,
    updatedAt: 1,
    preview: null,
    projectId: null,
    cwd: null,
    pinnedAt: null,
    ...over
  }
}

let dom: FakeDom
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  dom = installFakeDom({ innerWidth: 1200, innerHeight: 900 })
})
afterEach(() => {
  dom.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function mount(
  sessions: SessionListItem[],
  over: Partial<AllSessionsScreenProps> = {}
): (next: SessionListItem[]) => void {
  const props = (list: SessionListItem[]): AllSessionsScreenProps => ({
    sessions: list,
    loading: false,
    agentAppearance: appearance,
    currentSessionId: null,
    onSelect: vi.fn(),
    onDelete: vi.fn(),
    onRename: vi.fn(),
    onTogglePin: vi.fn(),
    bodyHits: null,
    ...over
  })
  dom.render(createElement(AllSessionsScreen, props(sessions)))
  return (next) => dom.act(() => dom.render(createElement(AllSessionsScreen, props(next))))
}

type Node = ReturnType<FakeDom['query']> & object
// The harness matches attribute selectors on one node — walk descendants by hand.
const descendants = (node: Node): Node[] =>
  node.children.flatMap((child) => [child as Node, ...descendants(child as Node)])
const row = (id: string): Node => dom.query(`[data-session-id="${id}"]`)!
const within = (node: Node, attr: string): Node[] =>
  descendants(node).filter((child) => child.getAttribute(attr) !== null)
const search = (query: string): void => {
  dom.click(dom.query('[aria-label="대화 검색"][aria-expanded]')!)
  const input = dom.query('[type="search"]')!
  dom.act(() => (input.props.onChange as (e: unknown) => void)({ target: { value: query } }))
}
const status = (): string => dom.query('[role="status"]')?.textContent ?? ''
const titles = (): string[] =>
  dom.queryAll('[data-context="project-session"]').map((r) => r.getAttribute('data-session-id')!)
const tabs = (): Node[] => dom.queryAll('[role="tab"]') as Node[]

it('a body match shows its excerpt as the second line with the header-search <mark> highlight', () => {
  const hits: BodyHits = new Map([['b', 'before <mark>needle</mark> after']])
  mount([session('a', 'alpha', { cwd: '/work/a' }), session('b', 'beta', { cwd: '/work/b' })], {
    bodyHits: hits
  })
  search('needle')
  expect(titles()).toEqual(['b'])
  const [snippet] = within(row('b'), 'data-sessions-snippet')
  expect(snippet.textContent).toBe('before needle after')
  const marks = descendants(snippet).filter((child) => child.tag === 'mark')
  expect(marks.map((mark) => mark.textContent)).toEqual(['needle'])
  // The excerpt replaces the working folder line while the query is on.
  expect(row('b').textContent).not.toContain('/work/b')
})

it('without a query the second line is the working folder', () => {
  mount([session('a', 'alpha', { cwd: '/work/a' }), session('b', 'beta')])
  expect(row('a').textContent).toContain('/work/a')
  expect(dom.queryAll('[data-sessions-snippet]')).toHaveLength(0)
})

it('the empty state names its cause: search, pinned or none at all', () => {
  mount([session('a', 'alpha')], { bodyHits: new Map() })
  search('zzz')
  expect(status()).toBe('검색 결과가 없습니다.')
  dom.unmount()
  dom = installFakeDom({ innerWidth: 1200, innerHeight: 900 })
  mount([session('a', 'alpha')])
  dom.click(tabs()[1])
  expect(status()).toBe('고정한 대화가 없습니다.')
  dom.click(tabs()[0])
  expect(titles()).toEqual(['a'])
})

it('pinned rows carry the pin mark next to the title; others do not', () => {
  mount([session('a', 'alpha', { pinnedAt: 5 }), session('b', 'beta')])
  const pins = (id: string): number =>
    within(row(id), 'data-icon').filter((icon) => icon.getAttribute('data-icon') === 'pin').length
  expect(pins('a')).toBe(1)
  expect(pins('b')).toBe(0)
})

it('unpinning the last row on the 고정됨 tab returns focus to that tab', () => {
  const onTogglePin = vi.fn()
  const rerender = mount([session('a', 'alpha', { pinnedAt: 5 }), session('b', 'beta')], {
    onTogglePin
  })
  dom.click(tabs()[1])
  expect(titles()).toEqual(['a'])
  const kebab = descendants(row('a')).find((n) => n.getAttribute('aria-label') === '세션 메뉴')!
  dom.click(kebab)
  const unpin = dom.queryAll('[role="menuitem"]').find((item) => item.textContent === '고정 해제')!
  dom.click(unpin)
  expect(onTogglePin).toHaveBeenCalledWith('a', false)
  rerender([session('a', 'alpha'), session('b', 'beta')])
  expect(status()).toBe('고정한 대화가 없습니다.')
  expect(dom.activeElement).toBe(tabs()[1])
})

it('rows sit in a divided list', () => {
  mount([session('a', 'alpha'), session('b', 'beta')])
  const list = descendants(dom.query('[data-all-sessions]')!).find((n) => n.tag === 'ul')!
  expect(list.getAttribute('class')).toContain('divide-y divide-border')
})

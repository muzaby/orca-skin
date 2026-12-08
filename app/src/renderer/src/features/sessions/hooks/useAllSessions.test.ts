import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { SessionListItem } from '../../../../../shared/ipc'
import { installFakeDom, type FakeDom } from '../../../shared/ui/renderHarness.testfixture'
import { sessionsActions, useSessionsStore } from '../store/sessionsStore'
import { useAllSessions, type UseAllSessions } from './useAllSessions'

// 0335 ΔV2 D-019 (verify 5 D-24 · VP-39): the page lists `allIds` — every stored conversation in
// `updated_at` order — never the Nav's `recentIds`, and asks again whenever the recents change.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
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

const item = (id: string): SessionListItem => ({
  agentKind: 'code',
  id,
  backend: 'claude',
  title: id,
  updatedAt: 1,
  preview: null,
  projectId: null,
  cwd: null,
  pinnedAt: null
})
let dom: FakeDom
// Written through an object: the hook rules forbid reassigning a module variable during render.
const probe: { seen?: UseAllSessions } = {}
function Probe(): null {
  Object.assign(probe, { seen: useAllSessions() })
  return null
}
const snapshot = useSessionsStore.getInitialState()
beforeEach(() => {
  dom = installFakeDom({ innerWidth: 800, innerHeight: 600 })
})
afterEach(() => {
  dom.unmount()
  useSessionsStore.setState(snapshot, true)
  vi.restoreAllMocks()
})

it('lists allIds in their order, not the recents, and reloads when the recents change', () => {
  const loadAll = vi.spyOn(sessionsActions, 'loadAll').mockResolvedValue(undefined)
  useSessionsStore.setState({
    byId: { a: item('a'), b: item('b'), c: item('c'), d: item('d') },
    recentIds: ['d', 'a'],
    allIds: ['c', 'b', 'a', 'd']
  })
  dom.render(createElement(Probe))
  expect(probe.seen!.list.map((s) => s.id)).toEqual(['c', 'b', 'a', 'd'])
  expect(probe.seen!.loading).toBe(false)
  expect(loadAll).toHaveBeenCalledTimes(1)
  dom.act(() => useSessionsStore.setState({ recentIds: ['a', 'd'] }))
  expect(loadAll).toHaveBeenCalledTimes(2)
  dom.act(() => useSessionsStore.setState({ allIds: ['d', 'c'] }))
  expect(probe.seen!.list.map((s) => s.id)).toEqual(['d', 'c'])
  expect(loadAll).toHaveBeenCalledTimes(2)
})

it('is loading until allIds arrives', () => {
  vi.spyOn(sessionsActions, 'loadAll').mockResolvedValue(undefined)
  useSessionsStore.setState({ byId: { a: item('a') }, recentIds: ['a'], allIds: null })
  dom.render(createElement(Probe))
  expect(probe.seen!.loading).toBe(true)
  expect(probe.seen!.list).toEqual([])
})

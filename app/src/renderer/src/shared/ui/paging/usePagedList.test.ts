// 0335 ΔV9 MD-34 L1~L6: the in-memory paged list — when the edge row asks for the next page.
// `useProgressiveRows` is replaced so the test decides how many rows have attached; the real
// attach is measured in Electron (`check-list-attach`, IT-33″).
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dom } from '../virtual/virtualView.testfixture'
import { usePagedList } from './usePagedList'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../renderHarness.testfixture')).fakeHooks
}))
// `rendered` = rows attached so far (capped by the window); `window` = the paged window size the
// list asked the renderer to attach — the observable for "a page was requested".
const progress = vi.hoisted(() => ({
  rendered: 0,
  window: 0,
  sentinel: vi.fn<(element: HTMLElement | null) => void>()
}))
vi.mock('../virtual/useProgressiveRows', () => ({
  useProgressiveRows: (count: number) => {
    progress.window = count
    return { rendered: Math.min(progress.rendered, count), sentinel: progress.sentinel }
  }
}))

interface FakeObserver {
  callback: (entries: { isIntersecting: boolean }[]) => void
  options: unknown
  observed: unknown[]
}
const observers: FakeObserver[] = []
beforeEach(() => {
  observers.length = 0
  progress.rendered = 0
  progress.sentinel.mockClear()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private readonly self: FakeObserver
      constructor(callback: FakeObserver['callback'], options?: unknown) {
        this.self = { callback, options, observed: [] }
        observers.push(this.self)
      }
      observe(target: unknown): void {
        this.self.observed.push(target)
      }
      disconnect(): void {
        this.self.observed.length = 0
      }
    }
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const items = Array.from({ length: 1200 }, (_, i) => i)
function mount(): { now: ReturnType<typeof usePagedList<number>>; rerender(): void } {
  const seen: { now?: ReturnType<typeof usePagedList<number>> } = {}
  function Probe(): React.JSX.Element {
    seen.now = usePagedList(items)
    return createElement('div')
  }
  dom.render(createElement(Probe))
  return {
    get now() {
      return seen.now!
    },
    rerender: () => dom.render(createElement(Probe))
  }
}
const marker = { id: 'edge' } as unknown as HTMLElement
const pageEnd = (view: ReturnType<typeof mount>): number => (view.rerender(), progress.window)

describe('usePagedList (0335 ΔV9 MD-34)', () => {
  it('L6 the first window is one page of 500 and the edge observer has no root margin', () => {
    progress.rendered = 500
    const view = mount()
    expect(pageEnd(view)).toBe(500)
    dom.act(() => view.now.marker(marker))
    expect(observers).toHaveLength(1)
    expect(observers[0].observed).toEqual([marker])
    expect(observers[0].options).toBeUndefined()
  })

  it('L1 a visible edge on a ready page asks for the next page once', () => {
    progress.rendered = 500
    const view = mount()
    dom.act(() => view.now.marker(marker))
    expect(view.now.edge).toBe('ready')
    dom.act(() => observers[0].callback([{ isIntersecting: true }]))
    expect(pageEnd(view)).toBe(1000)
  })

  it('L4 an edge out of view asks for nothing', () => {
    progress.rendered = 1200
    const view = mount()
    dom.act(() => view.now.marker(marker))
    dom.act(() => observers[0].callback([{ isIntersecting: false }]))
    expect(pageEnd(view)).toBe(500)
  })

  it('L2·L3 a page still attaching shows loading and asks only once it is ready', () => {
    progress.rendered = 300
    const view = mount()
    dom.act(() => view.now.marker(marker))
    expect(view.now.edge).toBe('loading')
    dom.act(() => observers.at(-1)!.callback([{ isIntersecting: true }]))
    // Not asked while attaching: the window is still the first page.
    expect(pageEnd(view)).toBe(500)
    // Attached; the edge is ready while the marker is still in view → one more page.
    progress.rendered = 1200
    view.rerender()
    expect(pageEnd(view)).toBe(1000)
  })

  it('L5 the edge row is also the progressive renderer sentinel', () => {
    progress.rendered = 500
    const view = mount()
    dom.act(() => view.now.marker(marker))
    expect(progress.sentinel).toHaveBeenLastCalledWith(marker)
  })
})

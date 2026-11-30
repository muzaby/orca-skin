import { createElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../shared/ui/renderHarness.testfixture'
import { usePlanCommentGeometry } from './usePlanCommentGeometry'
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock('../lib/planCommentDom', () => ({
  createPlanCommentIndex: () => ({
    text: 'plan text',
    blocks: [{ element: blockElement, start: 0, end: 9 }],
    selection: () => null,
    range: () => null,
    rects: () => []
  })
}))
const blockElement = { getBoundingClientRect: () => ({ top: 0, bottom: 20, left: 0, right: 100 }) }

let dom: FakeDom
afterEach(() => {
  dom.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// 0335 EP-5 ⑤ · AC11: plan geometry is measured on visibility/size changes only — scrolling
// another box or the plan box itself does not measure (the overlay moves with the content).
it('EP-5 ⑤ measures on a visibility change, never on another box or the plan box scrolling', () => {
  dom = installFakeDom({ innerWidth: 1200, innerHeight: 800 })
  const pending: { frame?: () => void } = {}
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => {
    pending.frame = f
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  let reportVisibility!: (changes: { target: unknown; isIntersecting: boolean }[]) => void
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: typeof reportVisibility) {
        reportVisibility = cb
      }
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  vi.stubGlobal(
    'MutationObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  const windowListeners: string[] = []
  vi.spyOn(window, 'addEventListener').mockImplementation((type: string) => {
    windowListeners.push(type)
  })
  vi.spyOn(window, 'removeEventListener').mockImplementation(() => {})
  const scrollerListeners: Record<string, () => void> = {}
  const scroller = {
    getBoundingClientRect: vi.fn(() => ({ top: 0, bottom: 500, left: 0, right: 600 })),
    addEventListener: (type: string, fn: () => void) => (scrollerListeners[type] = fn),
    removeEventListener: vi.fn()
  }
  const overlay = {
    closest: () => scroller,
    getBoundingClientRect: () => ({ top: 0, left: 0 }),
    clientWidth: 600
  }
  const content = {}
  function Probe(): null {
    usePlanCommentGeometry(
      { current: content as HTMLDivElement },
      { current: overlay as unknown as HTMLDivElement },
      'plan text',
      [],
      null,
      null,
      { current: null }
    )
    return null
  }
  dom.render(createElement(Probe))
  pending.frame?.()
  pending.frame = undefined
  scroller.getBoundingClientRect.mockClear()

  expect(windowListeners).not.toContain('scroll')
  // Another box scrolls: no window scroll listener exists to hear it (asserted above).
  // The plan box scrolls without a visibility change: no measurement scheduled.
  scrollerListeners.scroll?.()
  expect(pending.frame).toBeUndefined()
  expect(scroller.getBoundingClientRect).not.toHaveBeenCalled()
  // A block enters the plan viewport: one measurement.
  reportVisibility([{ target: blockElement, isIntersecting: true }])
  ;(pending.frame as (() => void) | undefined)?.()
  expect(scroller.getBoundingClientRect).toHaveBeenCalledTimes(1)
})

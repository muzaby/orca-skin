import { createElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../../../shared/ui/renderHarness.testfixture'
import { PlanCommentPopover } from './PlanCommentPopover'
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))

let dom: FakeDom
afterEach(() => {
  dom.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// 0335 EP-5 ⑥: the popover re-places itself only when its own plan scroller scrolls.
it('EP-5 ⑥ listens to its own plan scroller, never to window scroll', () => {
  dom = installFakeDom({ innerWidth: 1200, innerHeight: 800 })
  let queued: (() => void)[] = []
  const raf = vi.fn((f: () => void) => {
    queued.push(f)
    return queued.length
  })
  vi.stubGlobal('requestAnimationFrame', raf)
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal(
    'ResizeObserver',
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
  dom.render(
    createElement(
      'div',
      { 'data-plan-task-overview': '' },
      createElement(PlanCommentPopover, {
        anchor: { x: 10, top: 10, bottom: 30, containerWidth: 600 },
        quote: 'quoted',
        mode: 'create',
        onSave: () => {},
        onClose: () => {}
      })
    )
  )
  // Settle the frames requested at mount so a scroll can schedule the next placement.
  const settle = queued
  queued = []
  for (const f of settle) f()
  const scroller = dom.query('[data-plan-task-overview]')!
  expect(windowListeners).not.toContain('scroll')
  expect(scroller.listeners.get('scroll')?.size).toBe(1)
  queued = []
  scroller.fire('scroll')
  expect(queued).toHaveLength(1)
})

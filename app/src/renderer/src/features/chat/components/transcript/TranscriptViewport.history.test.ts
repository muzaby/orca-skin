import { createElement } from 'react'
import { afterEach, expect, it, vi, type Mock } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../../shared/ui/renderHarness.testfixture'
import { createBlockList } from '../../lib/transcript/blockList'
import * as viewportAnchor from '../../lib/transcript/viewport/anchor'
import { TranscriptViewport, writeScrollTop } from './TranscriptViewport'
import {
  cancelEntryMotion,
  entryMoving,
  followEntryMotion,
  pauseEntryMotion,
  resumeEntryMotion,
  startEntryMotion
} from '../../lib/transcript/viewport/entryMotion'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock('@tanstack/react-virtual', async () => ({
  useVirtualizer: (await import('./viewportTestBridge.testfixture')).useRealVirtualizerWithFakeHooks
}))
vi.mock('../../../../shared/i18n', () => ({ useI18n: () => ({ tr: (key: string) => key }) }))

let dom: FakeDom | undefined
afterEach(() => {
  dom?.unmount()
  dom = undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

interface MotionFixture {
  el: HTMLElement
  scroll: { scrollTop: number; scrollHeight: number; scrollTo: Mock }
  body: { animate: Mock }
  write: (top: number, behavior: ScrollBehavior) => void
}
function motionFixture(reduced = false): MotionFixture {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduced }) })
  const body = { querySelector: () => ({}), animate: vi.fn() }
  const scroll = {
    scrollTop: 10,
    scrollHeight: 900,
    clientHeight: 400,
    dataset: {},
    querySelector: () => body,
    scrollTo: vi.fn()
  }
  const el = scroll as unknown as HTMLElement
  const write = (top: number, behavior: ScrollBehavior): void =>
    writeScrollTop(el, top, behavior, 'claude')
  return { el, scroll, body, write }
}

it('AC15 anchor and virtualizer always write instantly even with a smooth request', () => {
  const { el, scroll } = motionFixture()
  for (const owner of ['anchor', 'virtualizer', 'claude', 'opencode'] as const)
    writeScrollTop(el, 42, 'smooth', owner)
  expect(scroll.scrollTo.mock.calls.map(([value]) => value.behavior)).toEqual([
    'instant',
    'instant',
    'smooth',
    'smooth'
  ])
})

it.each([true, false])(
  'pauses before prepend and resumes only while the entry still owns the view (cancel=%s)',
  (cancel) => {
    const { el, scroll, write } = motionFixture()
    startEntryMotion(el, write, true)
    expect(scroll.scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'smooth' })
    scroll.scrollTop = 112
    pauseEntryMotion(el)
    expect(scroll.scrollTo).toHaveBeenLastCalledWith({ top: 112, behavior: 'instant' })
    scroll.scrollHeight = 1800
    expect(followEntryMotion(el)).toBe(true)
    expect(scroll.scrollTo).toHaveBeenCalledTimes(2)
    if (cancel) cancelEntryMotion(el)
    resumeEntryMotion(el)
    expect(scroll.scrollTo).toHaveBeenCalledTimes(cancel ? 2 : 3)
    if (!cancel) expect(scroll.scrollTo).toHaveBeenLastCalledWith({ top: 1400, behavior: 'smooth' })
    expect(entryMoving(el)).toBe(!cancel)
  }
)

it.each([true, false])(
  'places the first visible content at the bottom and respects reduced motion=%s',
  (reduced) => {
    const { el, scroll, body, write } = motionFixture(reduced)
    startEntryMotion(el, write, false)
    expect(scroll.scrollTo).toHaveBeenLastCalledWith({ top: 500, behavior: 'instant' })
    expect(body.animate).toHaveBeenCalledTimes(reduced ? 0 : 1)
    scroll.scrollHeight = 1400
    followEntryMotion(el)
    expect(scroll.scrollTo).toHaveBeenLastCalledWith({
      top: 1000,
      behavior: reduced ? 'instant' : 'smooth'
    })
  }
)

function createViewportHarness(
  initialScrollTop: number,
  initialHeaderHeight = 32
): {
  dom: FakeDom
  scroller: EventTarget & {
    scrollTop: number
    scrollHeight: number
    clientHeight: number
    clientWidth: number
    offsetHeight: number
    querySelector: () => null
    querySelectorAll: () => []
    getBoundingClientRect: () => { top: number; height: number; width: number }
    scrollTo: (opts: { top?: number }) => void
  }
  setHeaderHeight: (next: number) => void
  fireHeaderResize: (next: number) => void
  render: (
    keys: string[],
    before: 'ready' | 'loading' | 'end',
    request: (direction: 'before' | 'after') => boolean
  ) => void
} {
  vi.useFakeTimers()
  let headerHeight = initialHeaderHeight
  const headerObservers: ((entries: { borderBoxSize: { blockSize: number }[] }[]) => void)[] = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private observedHeader = false
      constructor(
        private readonly callback: (entries: { borderBoxSize: { blockSize: number }[] }[]) => void
      ) {}
      observe(target: { props?: Record<string, unknown> }): void {
        if (
          target?.props?.['data-history-header'] !== undefined ||
          target?.props?.className === undefined
        ) {
          this.observedHeader = true
          headerObservers.push(this.callback)
        }
      }
      disconnect(): void {
        if (this.observedHeader) {
          const i = headerObservers.indexOf(this.callback)
          if (i >= 0) headerObservers.splice(i, 1)
        }
      }
    }
  )
  dom = installFakeDom({
    innerWidth: 800,
    innerHeight: 600,
    layout: (node) => {
      if (node.props['data-history-edge'] === 'before')
        return { rect: { left: 0, top: 0, width: 400, height: headerHeight } }
      return undefined
    }
  })
  const scroller = Object.assign(new EventTarget(), {
    scrollTop: initialScrollTop,
    scrollHeight: 1000,
    clientHeight: 400,
    clientWidth: 400,
    offsetHeight: 400,
    querySelector: () => null,
    querySelectorAll: () => [] as [],
    getBoundingClientRect: () => ({ top: 0, height: 400, width: 400 }),
    scrollTo: ({ top }: { top?: number }) => {
      if (typeof top === 'number') scroller.scrollTop = top
    }
  })
  const scrollRef = { current: scroller as unknown as HTMLDivElement }
  const render = (
    keys: string[],
    before: 'ready' | 'loading' | 'end',
    request: (direction: 'before' | 'after') => boolean
  ): void => {
    const snapshot = createBlockList(keys.map((key) => ({ key }))).snapshot()
    dom!.render(
      createElement(TranscriptViewport, {
        snapshot,
        sessionKey: 's-hist',
        scrollRef,
        isPinned: () => false,
        history: { before, request },
        renderBlock: () => null
      })
    )
  }
  return {
    dom,
    scroller,
    setHeaderHeight: (next) => {
      headerHeight = next
    },
    fireHeaderResize: (next) => {
      headerHeight = next
      for (const cb of [...headerObservers]) cb([{ borderBoxSize: [{ blockSize: next }] }])
    },
    render
  }
}

it('D-016 · EP-5 requests head on commit frame only when head is in view', () => {
  const harness = createViewportHarness(200, 32)
  const request = vi.fn(() => true)
  harness.render(['b1', 'b2'], 'ready', request)
  expect(request).not.toHaveBeenCalled()
  harness.dom.frame()
  // scrollTop 200 > head 32: headInView is false so neither commit frame nor scroll requests.
  expect(request).not.toHaveBeenCalled()
  harness.scroller.dispatchEvent(new Event('scroll'))
  expect(request).not.toHaveBeenCalled()
  // Now render a new snapshot while scrollTop is inside the head band: commit rAF requests.
  harness.scroller.scrollTop = 10
  harness.render(['b1', 'b2', 'b3'], 'ready', request)
  expect(request).not.toHaveBeenCalled()
  harness.dom.frame()
  expect(request.mock.calls).toEqual([['before']])
})

it('D-016 re-evaluates head request when prepend anchor correction settles', () => {
  const anchor = {
    messageId: 'm:1',
    blockKey: 'b1',
    partKey: 'p1',
    partIndex: 0,
    blockIndex: 0,
    charOffset: 0,
    viewportOffsetPx: 20,
    followingPartKeys: [],
    followingBlockKeys: [],
    precedingBlockKeys: new Set<string>()
  }
  vi.spyOn(viewportAnchor, 'captureAnchor').mockReturnValue(anchor)
  const harness = createViewportHarness(200, 32)
  const request = vi.fn(() => true)
  harness.render(['b1', 'b2'], 'loading', request)
  harness.dom.frame()
  expect(request).not.toHaveBeenCalled()
  // Prepend while unpinned starts scroll correction; move scrollTop into head band.
  harness.scroller.scrollTop = 0
  harness.render(['b0', 'b1', 'b2'], 'ready', request)
  // Frame 1: commit rAF is blocked by isCorrecting(el), correction quietFrames becomes 1.
  harness.dom.frame()
  expect(request).not.toHaveBeenCalled()
  // Frame 2: correction settles (quietFrames === 2) and calls requestHead() synchronously.
  harness.dom.frame()
  expect(request.mock.calls).toEqual([['before']])
})

it('D-016 re-evaluates head request after interrupted anchor layout settles and on header resize', () => {
  const anchor = {
    messageId: 'm:1',
    blockKey: 'b1',
    partKey: 'p1',
    partIndex: 0,
    blockIndex: 0,
    charOffset: 0,
    viewportOffsetPx: 20,
    followingPartKeys: [],
    followingBlockKeys: [],
    precedingBlockKeys: new Set<string>()
  }
  vi.spyOn(viewportAnchor, 'captureAnchor').mockReturnValue(anchor)
  // Part 1: header resize triggers requestHead immediately when not interrupted (R7-E5-settle3).
  const resizeHarness = createViewportHarness(20, 0)
  const resizeRequest = vi.fn(() => true)
  resizeHarness.render(['b1', 'b2'], 'ready', resizeRequest)
  resizeHarness.dom.frame()
  expect(resizeRequest).not.toHaveBeenCalled()
  resizeHarness.fireHeaderResize(32)
  expect(resizeRequest.mock.calls).toEqual([['before']])
  dom?.unmount()
  dom = undefined

  // Part 2: user interrupts active correction, header resize schedules settleInterruptedLayout,
  // and after 2 quiet frames requestHead() runs (R7-E5-settle2).
  const interruptHarness = createViewportHarness(200, 32)
  const interruptRequest = vi.fn(() => true)
  interruptHarness.render(['b1', 'b2'], 'loading', interruptRequest)
  interruptHarness.dom.frame()
  interruptHarness.scroller.scrollTop = 0
  interruptHarness.render(['b0', 'b1', 'b2'], 'ready', interruptRequest)
  // Interrupt before correction settles -> interruptedAnchorLayout becomes true.
  interruptHarness.scroller.dispatchEvent(new Event('pointerdown'))
  // Header resize while interrupted cannot request immediately, but schedules 2-frame settle.
  interruptHarness.fireHeaderResize(40)
  expect(interruptRequest).not.toHaveBeenCalled()
  interruptHarness.dom.frame()
  expect(interruptRequest).not.toHaveBeenCalled()
  interruptHarness.dom.frame()
  expect(interruptRequest.mock.calls).toEqual([['before']])
})

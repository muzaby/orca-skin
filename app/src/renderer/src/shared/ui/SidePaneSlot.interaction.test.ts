// 0332 AC16 · EP-14: the shared right-pane slot opens from zero width, keeps its content while
// closing, plays an entry for a new item while open, and skips motion when reduced.
import { createElement, type ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from './renderHarness.testfixture'
import { ResizableSidePane } from './ResizableSidePane'
import { SidePaneHost } from './SidePaneHost'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('./renderHarness.testfixture')).fakeHooks
}))

let dom: FakeDom
let reduced = false
// 안쪽 내용의 실측 폭 — 어떤 고정값과도 구별되게 고르고, 케이스가 바꿔 본다(verify 4 D-10).
let contentWidth = 432
let observers: (() => void)[] = []
beforeEach(() => {
  vi.useFakeTimers()
  reduced = false
  contentWidth = 432
  observers = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe(): void {
        observers.push(this.callback)
      }
      disconnect(): void {
        observers = observers.filter((callback) => callback !== this.callback)
      }
    }
  )
  dom = installFakeDom({
    innerWidth: 1200,
    innerHeight: 800,
    layout: (node) =>
      String(node.props.className ?? '').includes('w-max')
        ? { rect: { left: 0, top: 0, width: contentWidth, height: 600 } }
        : undefined
  })
  const window = globalThis.window as unknown as Record<string, unknown>
  window.matchMedia = () => ({
    matches: reduced,
    addEventListener: () => {},
    removeEventListener: () => {}
  })
})
afterEach(() => {
  dom.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const render = (pane: string | null): void =>
  dom.render(
    createElement(
      SidePaneHost,
      { pane: pane && createElement('p', { 'data-item': pane }, pane), paneKey: pane ?? undefined },
      createElement('main', null, 'list')
    )
  )
const slot = (): { phase: unknown; width: unknown; inert: unknown } => {
  const node = dom.query('[data-side-pane-slot]')!
  const style = node.props.style as { width: number }
  return { phase: node.props['data-side-pane-slot'], width: style.width, inert: node.props.inert }
}

it('opens from zero width on the first frame and reaches the measured width', () => {
  render(null)
  expect(slot()).toMatchObject({ phase: 'closed', width: 0, inert: true })
  render('a')
  expect(slot().width).toBe(0)
  dom.frame()
  expect(slot()).toMatchObject({ phase: 'opening', width: 432, inert: false })
  const classes = (): string => String(dom.query('[data-side-pane-slot]')!.props.className)
  expect(classes()).toContain('transition-[width,opacity]')
  dom.advance(200)
  expect(slot().phase).toBe('open')
  // Settled: width follows drags and window resizes without interpolation.
  expect(classes()).not.toContain('transition-[width,opacity]')
})

it('keeps the last content inert while closing and releases it after the transition', () => {
  render('a')
  dom.frame()
  dom.advance(200)
  render(null)
  expect(slot()).toMatchObject({ phase: 'closing', width: 0, inert: true })
  expect(dom.query('[data-item="a"]')).not.toBeNull()
  dom.advance(200)
  expect(slot().phase).toBe('closed')
  expect(dom.query('[data-item="a"]')).toBeNull()
})

it('plays an entry only for a new item while open', () => {
  render('a')
  dom.frame()
  dom.advance(200)
  const entry = (): string => String(dom.query('[data-side-pane-content]')!.props.className)
  expect(entry()).not.toContain('animate-surface-in')
  render('b')
  expect(dom.query('[data-item="b"]')).not.toBeNull()
  expect(entry()).toContain('motion-safe:animate-surface-in')
})

it('skips motion under reduced motion', () => {
  reduced = true
  render(null)
  render('a')
  expect(slot()).toMatchObject({ phase: 'open', width: 432 })
  render(null)
  expect(slot().phase).toBe('closed')
  expect(dom.query('[data-item="a"]')).toBeNull()
})

it('reverses an interrupted close from its current size without waiting for a frame', () => {
  render('a')
  dom.frame()
  dom.advance(200)
  render(null)
  dom.advance(50)
  render('a')
  expect(slot()).toMatchObject({ phase: 'opening', width: 432, inert: false })
})

// 0332 EP-14 ③ (verify 4 D-10): the slot width is the inner content's measured width — a content
// of another width opens to that width, and a later content resize is followed without motion.
it('follows the measured content width', () => {
  contentWidth = 288
  render('a')
  dom.frame()
  dom.advance(200)
  expect(slot()).toMatchObject({ phase: 'open', width: 288 })
  contentWidth = 512
  for (const observer of observers) observer()
  dom.frame()
  expect(slot()).toMatchObject({ phase: 'open', width: 512 })
})

// 0332 ΔV11 · EP-29 ①: the slot hands its `content` signal to the pane body. A real resizable pane
// shows the shared spinner while the slot opens, then its body two frames after the box moves.
const renderPane = (open: boolean): void =>
  dom.render(
    createElement(
      SidePaneHost,
      {
        pane: open
          ? createElement(
              ResizableSidePane,
              { expanded: false, lifecycleKey: 'a', width: 432 } as ComponentProps<
                typeof ResizableSidePane
              >,
              createElement('p', { 'data-pane-body': '' }, 'body')
            )
          : null,
        paneKey: open ? 'a' : undefined
      },
      createElement('main', null, 'list')
    )
  )
const loading = (): number => dom.queryAll('[data-side-pane-loading]').length
const body = (): number => dom.queryAll('[data-pane-body]').length

it('EP-29 slot gates a resizable pane', () => {
  renderPane(false)
  renderPane(true)
  expect(loading()).toBe(1)
  expect(body()).toBe(0)
  dom.frame()
  expect(slot()).toMatchObject({ phase: 'opening', width: 432 })
  expect(loading()).toBe(1)
  expect(body()).toBe(0)
  dom.frame()
  expect(body()).toBe(0)
  dom.frame()
  expect(body()).toBe(1)
  expect(loading()).toBe(0)
  const wrapper = dom.query('[data-pane-body]')!.parent!
  expect(String(wrapper.props.className)).toContain('motion-safe:animate-surface-in')
})

it('EP-29 (a) mounts open with content', () => {
  renderPane(true)
  expect(body()).toBe(1)
  expect(loading()).toBe(0)
})

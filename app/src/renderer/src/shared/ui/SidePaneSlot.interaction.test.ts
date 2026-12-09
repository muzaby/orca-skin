// 0332 AC16 · EP-14: the shared right-pane slot opens from zero width, keeps its content while
// closing, plays an entry for a new item while open, and skips motion when reduced.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from './renderHarness.testfixture'
import { SidePaneHost } from './SidePaneHost'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('./renderHarness.testfixture')).fakeHooks
}))
vi.mock('../i18n', async (original) => ({
  ...(await original<typeof import('../i18n')>()),
  useI18n: () => ({ tr: (key: string) => key })
}))

let dom: FakeDom
let reduced = false
// 안쪽 내용의 실측 폭 — 어떤 고정값과도 구별되게 고르고, 케이스가 바꿔 본다(verify 4 D-10).
let contentWidth = 432
let hostWidth = 1200
let observers: (() => void)[] = []
beforeEach(() => {
  vi.useFakeTimers()
  reduced = false
  contentWidth = 432
  hostWidth = 1200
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
    layout: (node) => {
      if (node.props['data-side-pane-host'] !== undefined)
        return { rect: { left: 0, top: 0, width: hostWidth, height: 700 } }
      if (String(node.props.className ?? '').includes('w-max'))
        return { rect: { left: 0, top: 0, width: contentWidth, height: 600 } }
      return undefined
    }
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

const PAGE_WIDTH = 600
const render = (pane: string | null, paneWidth = PAGE_WIDTH): void =>
  dom.render(
    createElement(
      SidePaneHost,
      {
        pane: pane && createElement('p', { 'data-item': pane }, pane),
        paneKey: pane ?? undefined,
        paneWidth
      },
      createElement('main', null, 'list')
    )
  )
const slot = (): { phase: unknown; width: unknown; opacity: unknown; inert: unknown } => {
  const node = dom.query('[data-side-pane-slot]')!
  const style = node.props.style as { width: number; opacity: number }
  return {
    phase: node.props['data-side-pane-slot'],
    width: style.width,
    opacity: style.opacity,
    inert: node.props.inert
  }
}

it('opens from zero width on the first frame, shows loading at paneWidth and reaches the measured width', () => {
  render(null)
  expect(slot()).toMatchObject({ phase: 'closed', width: 0, opacity: 0, inert: true })
  expect(dom.query('[data-pane-loading]')).toBeNull()
  render('a')
  expect(slot()).toMatchObject({ width: 0, opacity: 0 })
  expect(dom.query('[data-item="a"]')).toBeNull()
  expect(dom.query('[data-pane-loading]')).not.toBeNull()
  dom.frame()
  expect(slot()).toMatchObject({ phase: 'opening', width: PAGE_WIDTH, opacity: 1, inert: false })
  expect(dom.query('[data-item="a"]')).toBeNull()
  expect(dom.query('[data-pane-loading]')).not.toBeNull()
  const classes = (): string => String(dom.query('[data-side-pane-slot]')!.props.className)
  expect(classes()).toContain('transition-[width,opacity]')
  dom.advance(200)
  expect(slot()).toMatchObject({ phase: 'open', width: 432, opacity: 1 })
  expect(dom.query('[data-item="a"]')).not.toBeNull()
  expect(dom.query('[data-pane-loading]')).toBeNull()
  // Settled: width follows drags and window resizes without interpolation.
  expect(classes()).not.toContain('transition-[width,opacity]')
})

it('clamps the waiting width to the host bounds before content attaches', () => {
  hostWidth = 700
  render(null)
  render('a')
  dom.frame()
  expect(slot()).toMatchObject({ phase: 'opening', width: 460, opacity: 1, inert: false })
  expect(dom.query('[data-pane-loading]')).not.toBeNull()
})

it('keeps the last content inert while closing and releases it after the transition', () => {
  render(null)
  render('a')
  dom.frame()
  dom.advance(200)
  expect(String(dom.query('[data-side-pane-content]')!.props.className)).toContain(
    'motion-safe:animate-surface-in'
  )
  render(null)
  expect(slot()).toMatchObject({ phase: 'closing', width: 0, opacity: 0, inert: true })
  expect(dom.query('[data-item="a"]')).not.toBeNull()
  expect(String(dom.query('[data-side-pane-content]')!.props.className)).not.toContain(
    'motion-safe:animate-surface-in'
  )
  expect(dom.query('[data-pane-loading]')).toBeNull()
  dom.advance(200)
  expect(slot().phase).toBe('closed')
  expect(dom.query('[data-item="a"]')).toBeNull()
  expect(dom.query('[data-pane-loading]')).toBeNull()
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
  expect(dom.query('[data-item="a"]')).not.toBeNull()
  expect(dom.query('[data-pane-loading]')).toBeNull()
  render(null)
  expect(slot().phase).toBe('closed')
  expect(dom.query('[data-item="a"]')).toBeNull()
  expect(dom.query('[data-pane-loading]')).toBeNull()
})

it('reverses an interrupted close from its current size without waiting for a frame', () => {
  render('a')
  dom.frame()
  dom.advance(200)
  render(null)
  dom.advance(50)
  render('a')
  expect(slot()).toMatchObject({ phase: 'opening', width: 432, inert: false })
  expect(dom.query('[data-item="a"]')).not.toBeNull()
  expect(dom.query('[data-pane-loading]')).toBeNull()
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

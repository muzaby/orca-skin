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

let dom: FakeDom
let reduced = false
beforeEach(() => {
  vi.useFakeTimers()
  reduced = false
  dom = installFakeDom({
    innerWidth: 1200,
    innerHeight: 800,
    layout: (node) =>
      String(node.props.className ?? '').includes('w-max')
        ? { rect: { left: 0, top: 0, width: 360, height: 600 } }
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
  expect(slot()).toMatchObject({ phase: 'opening', width: 360, inert: false })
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
  expect(slot()).toMatchObject({ phase: 'open', width: 360 })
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
  expect(slot()).toMatchObject({ phase: 'opening', width: 360, inert: false })
})

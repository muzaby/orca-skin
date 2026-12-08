// 0332 AC19 · EP-15 ⑥: the shared disclosure keeps a collapsing body until its own
// grid-template-rows transition ends, is cancelled, or the deadline passes.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom, type FakeNode } from './renderHarness.testfixture'
import { Collapsible } from './Collapsible'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('./renderHarness.testfixture')).fakeHooks
}))

let dom: FakeDom
let reduced = false
beforeEach(() => {
  vi.useFakeTimers()
  reduced = false
  dom = installFakeDom({ innerWidth: 800, innerHeight: 600 })
  ;(globalThis.window as unknown as Record<string, unknown>).matchMedia = () => ({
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

const render = (open: boolean): void =>
  dom.render(createElement(Collapsible, { open }, createElement('p', { 'data-body': '' }, 'body')))
const region = (): FakeNode => dom.query('[data-collapsible]')!
const body = (): FakeNode | null => dom.query('[data-body]')
const end = (target: FakeNode, propertyName: string, handler = 'onTransitionEnd'): void =>
  dom.act(() =>
    (region().props[handler] as (event: unknown) => void)({
      target,
      currentTarget: region(),
      propertyName
    })
  )

it('opens with the body mounted', () => {
  render(false)
  expect(region().props['data-collapsible']).toBe('closed')
  expect(body()).toBeNull()
  render(true)
  expect(region().props['data-collapsible']).toBe('open')
  expect(String(region().props.className)).toContain('grid-rows-[1fr]')
  expect(body()).not.toBeNull()
})

it('keeps the body inert while closing and releases it on its own transition end', () => {
  render(true)
  render(false)
  expect(region().props['data-collapsible']).toBe('closing')
  expect(region().props.inert).toBe(true)
  expect(body()).not.toBeNull()
  end(region(), 'grid-template-rows')
  expect(region().props['data-collapsible']).toBe('closed')
  expect(body()).toBeNull()
})

it('ignores a child transition and other properties', () => {
  render(true)
  render(false)
  end(body()!, 'grid-template-rows')
  end(region(), 'opacity')
  expect(body()).not.toBeNull()
  end(region(), 'grid-template-rows', 'onTransitionCancel')
  expect(body()).toBeNull()
})

it('releases the body at the deadline when no transition event arrives', () => {
  render(true)
  render(false)
  dom.advance(299)
  expect(body()).not.toBeNull()
  dom.advance(1)
  expect(body()).toBeNull()
})

it('releases immediately under reduced motion', () => {
  reduced = true
  render(true)
  render(false)
  expect(body()).toBeNull()
})

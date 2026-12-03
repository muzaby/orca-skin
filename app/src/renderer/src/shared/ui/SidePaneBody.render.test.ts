// 0332 ΔV11 · EP-29 ⓑ (D-038): the side-pane body holds the shared centered spinner while its host
// says the content is not mounted yet, and only content that replaces the spinner plays an entry.
import { createElement, type ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from './renderHarness.testfixture'
import { ResizableSidePane } from './ResizableSidePane'
import { SidePaneContentContext } from './SidePaneBody'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('./renderHarness.testfixture')).fakeHooks
}))
vi.mock('../i18n', () => ({ useI18n: () => ({ tr: (key: string) => `tr:${key}` }) }))

let dom: FakeDom
beforeEach(() => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1200, innerHeight: 800 })
})
afterEach(() => {
  dom.unmount()
  vi.useRealTimers()
})

const pane = createElement(
  ResizableSidePane,
  { expanded: false, lifecycleKey: 'a' } as ComponentProps<typeof ResizableSidePane>,
  createElement('p', { 'data-child': '' }, 'child')
)
const render = (content: boolean | undefined): void =>
  dom.render(
    content === undefined
      ? pane
      : createElement(SidePaneContentContext.Provider, { value: content }, pane)
  )
const child = (): number => dom.queryAll('[data-child]').length
const spinner = (): ReturnType<FakeDom['query']> => dom.query('[data-side-pane-loading]')
const bodyClass = (): string =>
  String(
    dom
      .query('[data-resizable-side-pane]')!
      .querySelector('[data-side-pane-surface]')!
      .children.at(-1)!.props.className
  )

it('(i) renders children without a provider', () => {
  render(undefined)
  expect(child()).toBe(1)
  expect(spinner()).toBeNull()
  expect(bodyClass()).not.toContain('animate-surface-in')
})

it('(ii) shows the centered spinner', () => {
  render(false)
  expect(child()).toBe(0)
  const node = spinner()!
  expect(node.props.role).toBe('status')
  expect(node.props['aria-label']).toBe('tr:common.loading')
  for (const name of ['flex-1', 'items-center', 'justify-center', 'overflow-hidden'])
    expect(String(node.props.className).split(' ')).toContain(name)
  expect(node.children).toHaveLength(1)
  expect(String(node.children[0].props.className)).toContain('animate-spin')
  // 스피너가 보이는 동안 본문에는 등장 클래스가 없다 — 있으면 내용이 들어올 때 다시 재생되지 않는다.
  expect(bodyClass()).not.toContain('animate-surface-in')
})

it('(iii) enters the content after the spinner', () => {
  render(false)
  render(true)
  expect(child()).toBe(1)
  expect(spinner()).toBeNull()
  expect(bodyClass()).toContain('motion-safe:animate-surface-in')
})

it('(iv) shows content at once', () => {
  render(true)
  expect(child()).toBe(1)
  expect(spinner()).toBeNull()
  expect(bodyClass()).not.toContain('animate-surface-in')
})

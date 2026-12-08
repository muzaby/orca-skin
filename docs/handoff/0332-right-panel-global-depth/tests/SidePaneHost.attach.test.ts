// 0332 AC16′ · AT-16 · VP-28′ (ΔV11 D-037 · D-038) — 보호 시험(설계 턴 작성, 구현자 수정 불가).
// 라우팅 페이지 우측 패널(공통 호스트 → 슬롯)은 폭·불투명도를 내용과 무관하게 바로 움직이고, 내용은
// 열림 움직임이 끝난 커밋에 붙인다. 붙기 전에는 페이지가 준 폭(호스트 실측 폭으로 자른 값)으로 펼치고
// 내용 영역 정중앙에 공통 로딩 표시(`[data-pane-loading]`) 하나를 둔다. 붙은 뒤 폭은 내용의 실측 폭이다.
// 경우 (a)~(e)는 plan §30-C 표의 행이다.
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
// 내용 실측 폭과 호스트 폭 — 페이지 폭(600)과 구별되는 값으로 고른다.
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
    innerWidth: 1600,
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
const slot = (): { phase: unknown; width: unknown; inert: unknown } => {
  const node = dom.query('[data-side-pane-slot]')!
  const style = node.props.style as { width: number }
  return { phase: node.props['data-side-pane-slot'], width: style.width, inert: node.props.inert }
}
const content = (): number => dom.queryAll('[data-item]').length
const loading = (): number => dom.queryAll('[data-pane-loading]').length
const settleOpen = (pane: string): void => {
  render(pane)
  dom.frame()
  dom.advance(200)
}

it('AC16′ (a) opens at the page width with the loading layer and attaches the content after the motion', () => {
  render(null)
  expect(slot()).toMatchObject({ phase: 'closed', width: 0 })
  expect(loading()).toBe(0)
  render('a')
  expect(slot().width).toBe(0)
  expect(content()).toBe(0)
  expect(loading()).toBe(1)
  dom.frame()
  // The motion does not wait for the content: it starts at the page width.
  expect(slot()).toMatchObject({ phase: 'opening', width: PAGE_WIDTH, inert: false })
  expect(content()).toBe(0)
  expect(loading()).toBe(1)
  const status = dom.query('[data-pane-loading]')!
  expect(status.props.role).toBe('status')
  expect(status.props['aria-label']).toBe('common.loading')
  expect(status.closest('[data-side-pane-slot]')).not.toBeNull()
  dom.advance(200)
  expect(slot().phase).toBe('open')
  expect(content()).toBe(1)
  expect(loading()).toBe(0)
  const entry = String(dom.query('[data-side-pane-content]')!.props.className)
  expect(entry).toContain('motion-safe:animate-surface-in')
  // Attached: the width is the measured content width, no longer the page width.
  expect(slot().width).toBe(contentWidth)
})

it('AC16′ clamps the waiting width to the host bounds', () => {
  hostWidth = 700
  render(null)
  render('a')
  dom.frame()
  // sidePaneBounds(700).max = 700 − 240 = 460 < 600
  expect(slot()).toMatchObject({ phase: 'opening', width: 460 })
  expect(loading()).toBe(1)
})

it('AC16′ (b) keeps the attached content inert while closing and shows no loading layer', () => {
  settleOpen('a')
  render(null)
  expect(slot()).toMatchObject({ phase: 'closing', width: 0, inert: true })
  expect(content()).toBe(1)
  expect(loading()).toBe(0)
  dom.advance(200)
  expect(slot().phase).toBe('closed')
  expect(content()).toBe(0)
  expect(loading()).toBe(0)
})

it('AC16′ (c) reverses an interrupted close with the content still attached', () => {
  settleOpen('a')
  render(null)
  dom.advance(50)
  render('a')
  expect(slot()).toMatchObject({ phase: 'opening', width: contentWidth, inert: false })
  expect(content()).toBe(1)
  expect(loading()).toBe(0)
  dom.advance(200)
  expect(slot().phase).toBe('open')
  expect(content()).toBe(1)
  expect(loading()).toBe(0)
})

it('AC16′ (d) closing before the content attaches keeps only the loading layer until closed', () => {
  render(null)
  render('a')
  dom.frame()
  dom.advance(50)
  render(null)
  expect(slot()).toMatchObject({ phase: 'closing', width: 0 })
  expect(content()).toBe(0)
  expect(loading()).toBe(1)
  dom.advance(200)
  expect(slot().phase).toBe('closed')
  expect(content()).toBe(0)
  expect(loading()).toBe(0)
})

it('AC16′ (e) attaches at once under reduced motion', () => {
  reduced = true
  render(null)
  render('a')
  expect(slot()).toMatchObject({ phase: 'open', width: contentWidth })
  expect(content()).toBe(1)
  expect(loading()).toBe(0)
  render(null)
  expect(slot().phase).toBe('closed')
  expect(content()).toBe(0)
  expect(loading()).toBe(0)
})

it('AC16′ (e) a first render that is already open attaches at once', () => {
  render('a')
  expect(slot().phase).toBe('open')
  expect(content()).toBe(1)
  expect(loading()).toBe(0)
})

it('AC16′ a new item while open attaches at once with the entry motion', () => {
  settleOpen('a')
  render('b')
  expect(content()).toBe(1)
  expect(dom.query('[data-item="b"]')).not.toBeNull()
  expect(loading()).toBe(0)
  const entry = String(dom.query('[data-side-pane-content]')!.props.className)
  expect(entry).toContain('motion-safe:animate-surface-in')
})

// 0332 AC35 · AT-29 · VP-42 (ΔV11 D-038) — 보호 시험(설계 턴 작성, 구현자 수정 불가).
// 열기 중 내용 영역의 로딩 표시는 공통 `PaneLoading` 하나다 — 앱 공통 스피너(`ArcSpinner`) 하나를
// 내용 영역 정중앙에 두고 `role="status"`·이름 `common.loading`을 갖는다. 다른 스피너·크기·색을 만들지 않는다.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { expect, it, vi } from 'vitest'

vi.mock('../i18n', async (original) => ({
  ...(await original<typeof import('../i18n')>()),
  useI18n: () => ({ tr: (key: string) => key })
}))
import { PaneLoading } from './PaneLoading'

const render = (): ReturnType<typeof load> =>
  load(renderToStaticMarkup(createElement(PaneLoading)))

it('AC35 is one status region named common.loading that centres the content area', () => {
  const $ = render()
  const region = $('[data-pane-loading]')
  expect(region).toHaveLength(1)
  expect(region.attr('role')).toBe('status')
  expect(region.attr('aria-label')).toBe('common.loading')
  const classes = String(region.attr('class')).split(/\s+/)
  for (const name of ['absolute', 'inset-0', 'flex', 'items-center', 'justify-center'])
    expect(classes).toContain(name)
})

it('AC35 draws exactly one shared ArcSpinner and no other indicator', () => {
  const $ = render()
  const icons = $('svg[data-icon]')
  expect(icons).toHaveLength(1)
  const spinner = $('[data-pane-loading] svg[data-icon="spinner"]')
  expect(spinner).toHaveLength(1)
  // ArcSpinner 디자인 그대로 — 크기 12 · 보조 잉크 색 · 회전(감속 모션에서 멈춤).
  expect(spinner.attr('width')).toBe('12')
  const classes = String(spinner.attr('class')).split(/\s+/)
  for (const name of ['text-ink3', 'animate-spin', 'motion-reduce:animate-none'])
    expect(classes).toContain(name)
  expect($.text()).toBe('')
})

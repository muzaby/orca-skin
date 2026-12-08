import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { expect, it } from 'vitest'
import { ShimmerText } from './ShimmerText'

// Children go as the createElement argument (react/no-children-prop); the props type still names them.
const props = (active: boolean, className: string): Parameters<typeof ShimmerText>[0] =>
  ({ active, className }) as Parameters<typeof ShimmerText>[0]

// 0335 EP-4 ①~⑤ (verify 5 D-26): the running shimmer keeps the glyphs once in the accessibility
// tree; the bright copy in the moving window is aria-hidden and carries the caller's classes so a
// `truncate` label ellipsizes the same way.
it('active: base glyphs once, an aria-hidden copy in the window with the same classes', () => {
  const $ = load(
    renderToStaticMarkup(createElement(ShimmerText, props(true, 'min-w-0 truncate'), 'Reading'))
  )
  const root = $('[data-shimmer]')
  expect(root).toHaveLength(1)
  expect(root.attr('class')).toContain('truncate')
  expect($('.epitaxy-shine-base').text()).toBe('Reading')
  const window = $('.epitaxy-shine-window')
  expect(window).toHaveLength(1)
  expect(window.attr('aria-hidden')).toBe('true')
  const copy = window.children('.epitaxy-shine-copy')
  expect(copy.text()).toBe('Reading')
  expect(copy.attr('class')).toContain('min-w-0 truncate')
  // Only the base is read: the visible text outside aria-hidden appears once.
  expect($('[data-shimmer] > :not([aria-hidden])').text()).toBe('Reading')
})

it('inactive: plain text, no window and no copy', () => {
  const $ = load(renderToStaticMarkup(createElement(ShimmerText, props(false, 'truncate'), 'Read')))
  expect($('[data-shimmer]')).toHaveLength(0)
  expect($('.epitaxy-shine-window')).toHaveLength(0)
  expect($('span').attr('class')).toBe('truncate')
  expect($.text()).toBe('Read')
})

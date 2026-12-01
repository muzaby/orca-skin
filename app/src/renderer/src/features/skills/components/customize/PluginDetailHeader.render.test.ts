// 0332 AC22·AC29 · EP-17 ⑤ · EP-23: the plugin-route detail header — a 2×3 grid: the icon and
// the right controls span both rows (vertically centred), the title and the meta line share column 2.
// Slots that are not given are not rendered.
import { createElement } from 'react'
import { load } from 'cheerio'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { PluginDetailHeader } from './PluginDetailHeader'

const render = (
  props: Partial<Parameters<typeof PluginDetailHeader>[0]>
): ReturnType<typeof load> =>
  load(
    renderToStaticMarkup(
      createElement(PluginDetailHeader, { icon: 'electricalServices', title: 'Jira', ...props })
    )
  )

it('renders every slot', () => {
  const $ = render({
    control: createElement('button', { 'data-control': '' }),
    menu: createElement('button', { 'data-menu': '' }),
    meta: ['연결됨', '2026-11-30']
  })
  expect($('[data-plugin-detail-title]').children()).toHaveLength(1)
  expect($('[data-plugin-detail-icon] svg').attr('data-icon')).toBe('electricalServices')
  expect($('[data-plugin-detail-title] h2').text()).toBe('Jira')
  expect(
    $('[data-plugin-detail-actions] > *')
      .map((_, n) => Object.keys(n.attribs)[0])
      .get()
  ).toEqual(['data-control', 'data-menu'])
  expect($('[data-plugin-detail-meta]').text()).toBe('연결됨·2026-11-30')
})

it('renders the title line only', () => {
  const $ = render({})
  expect($('[data-plugin-detail-actions]')).toHaveLength(0)
  expect($('[data-plugin-detail-meta]')).toHaveLength(0)
})

it('renders the kebab alone on the right', () => {
  const $ = render({ menu: createElement('button', { 'data-menu': '' }) })
  expect($('[data-plugin-detail-actions] > *')).toHaveLength(1)
})

it('drops empty meta items', () => {
  const $ = render({ meta: [false, undefined, '', 'STDIO'] })
  expect($('[data-plugin-detail-meta]').text()).toBe('STDIO')
  expect($('[data-plugin-detail-actions]')).toHaveLength(0)
})

// 0332 AC29 · D-031: the 2-row × 3-column placement, with and without the meta line.
it.each([
  ['with meta', ['연결됨']],
  ['without meta', []]
] as const)('places icon and controls across both rows around the title column (%s)', (_, meta) => {
  const $ = render({ control: createElement('button', { 'data-control': '' }), meta: [...meta] })
  const classes = (selector: string): string[] => ($(selector).attr('class') ?? '').split(' ')
  expect(classes('[data-plugin-detail-header]')).toEqual(
    expect.arrayContaining(['grid', 'grid-cols-[auto_minmax(0,1fr)_auto]', 'grid-rows-[auto_auto]'])
  )
  expect(classes('[data-plugin-detail-icon]')).toEqual(
    expect.arrayContaining(['col-start-1', 'row-span-2', 'self-center'])
  )
  expect(classes('[data-plugin-detail-title]')).toEqual(
    expect.arrayContaining(['col-start-2', 'row-start-1'])
  )
  expect(classes('[data-plugin-detail-actions]')).toEqual(
    expect.arrayContaining(['col-start-3', 'row-span-2', 'self-center'])
  )
  expect($('[data-plugin-detail-title] svg')).toHaveLength(0)
  if (meta.length)
    expect(classes('[data-plugin-detail-meta]')).toEqual(
      expect.arrayContaining(['col-start-2', 'row-start-2'])
    )
  else expect($('[data-plugin-detail-meta]')).toHaveLength(0)
})

// 0332 D-031 (사용자 2026-12-01): the header icon is 40px — twice the 20px card icon.
it('draws the header icon at 40px', () => {
  const $ = render({})
  expect($('[data-plugin-detail-icon] svg').attr('width')).toBe('40')
})

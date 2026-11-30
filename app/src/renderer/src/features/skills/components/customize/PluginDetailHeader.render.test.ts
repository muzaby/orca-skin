// 0332 AC22 · EP-17 ⑤: the plugin-route detail header — title line is icon + title only,
// optional right controls, optional meta line; slots that are not given are not rendered.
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
  expect($('[data-plugin-detail-title]').children()).toHaveLength(2)
  expect($('[data-plugin-detail-title] svg').attr('data-icon')).toBe('electricalServices')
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

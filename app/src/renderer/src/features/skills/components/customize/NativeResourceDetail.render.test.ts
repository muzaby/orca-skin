import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { expect, it, vi } from 'vitest'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { NativeResourceDetail } from './NativeResourceDetail'

// 0332 EP-17 ④ · D-022 (verify 4 D-11): a native MCP detail shows the MCP icon and a native plugin
// the plugin (`electricalServices`) icon; the meta line is the connection state alone.
it.each([
  ['mcp', 'mcp'],
  ['plugin', 'electricalServices']
] as const)('native %s detail header icon is %s', (kind, icon) => {
  const resource: NativeResource = {
    id: 'x',
    name: 'x',
    kind,
    status: 'connected',
    enabled: true,
    canToggle: true
  }
  const $ = load(
    renderToStaticMarkup(
      createElement(NativeResourceDetail, {
        entry: { backend: 'claude', resource },
        onToggle: vi.fn(),
        onOpen: vi.fn()
      })
    )
  )
  expect($('[data-plugin-detail-icon] svg').attr('data-icon')).toBe(icon)
  expect($('[data-plugin-detail-meta]').children()).toHaveLength(1)
  expect($('[data-plugin-detail-meta] [data-connection-tone="green"]')).toHaveLength(1)
})

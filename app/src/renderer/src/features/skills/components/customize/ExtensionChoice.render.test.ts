import { load } from 'cheerio'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { ExtensionChoice } from './ExtensionChoice'

const resource = (patch: Partial<NativeResource>): NativeResource => ({
  id: 'docs',
  name: 'docs',
  kind: 'mcp',
  status: 'configured',
  enabled: true,
  canToggle: true,
  ...patch
})
const choice = (patch: Partial<NativeResource>): ReturnType<typeof load> =>
  load(
    renderToStaticMarkup(
      createElement(ExtensionChoice, { entry: { backend: 'opencode', resource: resource(patch) } })
    )
  )

// 0367 D-005 — the choice is the switch alone. A detail's meta line names the state once, so neither
// a fixed row, a failed connection nor a harness reason adds words here.
it.each<[string, Partial<NativeResource>, { checked: string; disabled: boolean }]>([
  ['a selected row', { selected: true }, { checked: 'true', disabled: false }],
  ['an unselected row', { selected: false }, { checked: 'false', disabled: false }],
  [
    'a failed connection keeps the saved selection',
    { status: 'failed', selected: true, enabled: false },
    { checked: 'true', disabled: false }
  ],
  [
    'a fixed row with a harness reason',
    { canToggle: false, controlReason: '이 세션에 미등록' },
    { checked: 'true', disabled: true }
  ]
])('draws only the switch for %s', (_label, patch, expected) => {
  const $ = choice(patch)
  const toggle = $('[role="switch"]')
  expect(toggle).toHaveLength(1)
  expect(toggle.attr('aria-checked')).toBe(expected.checked)
  expect(toggle.attr('disabled') !== undefined).toBe(expected.disabled)
  expect($.text()).toBe('')
})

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
const details = (patch: Partial<NativeResource>, failedTarget?: boolean): string =>
  renderToStaticMarkup(
    createElement(ExtensionChoice, {
      entry: { backend: 'opencode', resource: resource(patch) },
      details: true,
      ...(failedTarget === undefined ? {} : { failedTarget })
    })
  )

// 0333 AC7 — a fixed row shows why, and only a supported row offers a retry.
it('explains a fixed row and keeps a harness reason ahead of the generic one', () => {
  expect(details({ canToggle: false })).toContain('하네스에서 변경할 수 없는 항목입니다')
  expect(details({ canToggle: false, controlReason: '이 세션에 미등록' })).toContain(
    '이 세션에 미등록'
  )
  expect(details({ canToggle: true })).toBe('')
})

it('offers a retry for a failed supported row and for a failed save, never for a fixed row', () => {
  expect(details({ status: 'failed', canToggle: true, selected: true })).toContain('다시 시도')
  expect(details({ status: 'failed', canToggle: false, selected: true })).not.toContain('다시 시도')
  const saveFailed = details({ status: 'connected', canToggle: true }, true)
  expect(saveFailed).toContain('설정을 저장하지 못했습니다')
  expect(saveFailed).toContain('다시 시도')
})

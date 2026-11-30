// 0336 VP-09 — 헤더는 업데이트 아이콘 대신 업데이트 글자 진입점을 그린다.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
vi.hoisted(() => vi.stubGlobal('__APP_VERSION__', '1.0.0'))
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../shared/theme', () => ({
  useTweakContext: () => ({ t: { sidebarCollapsed: false }, setTweak: vi.fn() })
}))
vi.mock('../shared/api/ipc', () => ({ getPlatform: () => 'win32', windowApi: { close: vi.fn() } }))
vi.mock('./WinControls', () => ({ WinControls: () => null }))
vi.mock('../features/update', () => ({
  UpdateHeaderEntry: () => createElement('i', { 'data-update-entry': '' })
}))
import '../shared/i18n'
import { Header } from './Header'

it('헤더 툴바에 업데이트 글자 진입점이 있고 다운로드 아이콘 버튼은 없다', () => {
  const html = renderToStaticMarkup(createElement(Header, { onOpenSearch: () => {} }))
  const left = html.slice(
    html.indexOf('app-frame-header-left'),
    html.indexOf('app-frame-header-center')
  )
  expect(left).toContain('data-update-entry')
  expect(html).not.toContain('aria-label="업데이트"')
})

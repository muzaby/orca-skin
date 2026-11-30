// 0336 AC16 — '업데이트 중' 화면: 부팅 화면 틀에 보이는 진행 문구(대화상자 상태 문구 재사용).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { UpdateStateStatus } from '../../../../shared/ipc'
vi.mock('../../shared/api/ipc', () => ({ getPlatform: () => 'win32' }))
vi.mock('../WinControls', () => ({ WinControls: () => null }))
import { i18n } from '../../shared/i18n'
import { ko } from '../../shared/i18n/resources/ko'
import { en } from '../../shared/i18n/resources/en'
import { BootScreen } from './BootScreen'

const status = (html: string): string =>
  html
    .slice(html.indexOf('>', html.indexOf('role="status"')) + 1)
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' | ')

function render(update?: { status: UpdateStateStatus; percent?: number }): string {
  return renderToStaticMarkup(createElement(BootScreen, { variant: 'updating', update }))
}

describe('0336 업데이트 중 화면', () => {
  it('downloading 은 다운로드 문구 + 반올림한 백분율이다', () => {
    const html = render({ status: 'downloading', percent: 41.6 })
    expect(status(html)).toBe(`${ko.update.status.downloading} 42%`)
    expect(html).toContain(`data-screen-label="Orcinus orca · ${ko.boot.updatingLabel}"`)
    expect(html).toContain('aria-busy="true"')
  })

  it('백분율은 0~100 으로 자른다', () => {
    expect(status(render({ status: 'downloading', percent: 130 }))).toBe(
      `${ko.update.status.downloading} 100%`
    )
  })

  it.each(['ready', 'installing'] as const)('%s 는 설치 문구다', (s) => {
    expect(status(render({ status: s, percent: 100 }))).toBe(ko.update.status.installing)
  })

  it.each([{ status: 'available' as const }, { status: 'downloading' as const }, undefined])(
    '진행값이 없으면 다운로드 문구만이다 (%o)',
    (update) => {
      expect(status(render(update))).toBe(ko.update.status.downloading)
    }
  )

  it('영어 문구', async () => {
    await i18n.changeLanguage('en')
    try {
      expect(status(render({ status: 'downloading', percent: 5 }))).toBe(
        `${en.update.status.downloading} 5%`
      )
    } finally {
      await i18n.changeLanguage('ko')
    }
  })

  it('기본 부팅 화면에는 보이는 문구가 없고 스크린리더 문구만 있다', () => {
    const html = renderToStaticMarkup(createElement(BootScreen))
    expect(html).toContain(`<span class="sr-only">${ko.boot.preparingSr}</span>`)
    expect(html).not.toContain('<p')
  })
})

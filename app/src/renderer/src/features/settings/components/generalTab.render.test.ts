// 0256 AC1 — 환경설정 그룹의 행 순서·설명·옵션 순서.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Tweaks } from '../../../shared/theme/TweakProvider'

const values: Tweaks = {
  theme: 'white',
  transcriptTextSize: 'medium',
  transcriptWidth: 'medium',
  rightPanelOpen: false,
  rightPanelWidths: { work: 360, code: 520 },
  sidebarCollapsed: false,
  sidebarWidth: 248,
  appFont: 'sans',
  uiLocale: 'ko',
  notifyOnComplete: false,
  spendingLimitUsd: 90
}
vi.hoisted(() => vi.stubGlobal('__APP_VERSION__', 'test'))
vi.mock('../../../shared/theme', () => ({
  useTweakContext: (selector: (t: Tweaks) => unknown) => ({
    t: selector(values),
    setTweak: vi.fn()
  })
}))
vi.mock('../../../shared/api/ipc', () => ({
  settingsApi: { get: () => new Promise(() => {}), set: vi.fn() }
}))

import { GeneralTab } from './GeneralTab'

const text = (html: string): string => html.replace(/<[^>]+>/g, '\n').replace(/\n+/g, '\n')

describe('0256 AC1 — 환경설정 행', () => {
  const html = renderToStaticMarkup(createElement(GeneralTab))
  const lines = text(html).split('\n').filter(Boolean)
  const after = (label: string): string => lines[lines.indexOf(label) + 1]

  it('밀도 행이 없고 행 순서가 모양·폰트·언어·텍스트 크기·너비다', () => {
    expect(html).not.toContain('밀도')
    const order = ['모양', '폰트', '언어', '대화 내용 텍스트 크기', '대화 기록 너비'].map((label) =>
      lines.indexOf(label)
    )
    expect(order.every((index) => index >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('각 신규 행의 설명이 그 행 라벨 바로 다음에 온다', () => {
    expect(after('대화 내용 텍스트 크기')).toBe('대화 내용 텍스트의 크기입니다.')
    expect(after('대화 기록 너비')).toBe('트랜스크립트와 입력창 열의 최대 너비입니다.')
  })

  it('옵션 라벨 순서가 작게·보통·크게 / 좁게·보통·넓게다', () => {
    const selects = [...html.matchAll(/<select[\s\S]*?<\/select>/g)].map((m) =>
      [...m[0].matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((o) => o[1])
    )
    expect(selects).toContainEqual(['작게', '보통', '크게'])
    expect(selects).toContainEqual(['좁게', '보통', '넓게'])
  })
})

it('shows Claude and OpenCode groups after updates with defaults', () => {
  const html = renderToStaticMarkup(
    createElement(GeneralTab, {
      harnessBrand: (backend) => createElement('i', { 'data-brand': backend })
    })
  )
  const titles = [...html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map((m) =>
    m[1].replace(/<[^>]+>/g, '')
  )
  expect(titles.slice(-3)).toEqual(['업데이트', 'Claude', 'OpenCode'])
  expect(html).toContain('data-brand="claude"')
  expect(html).toContain('data-brand="opencode"')
  const select = [...html.matchAll(/<select[\s\S]*?<\/select>/g)].find((m) =>
    m[0].includes('Concise')
  )![0]
  expect([...select.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1])).toEqual([
    'Concise',
    'Explanatory',
    'Learning',
    'Proactive'
  ])
  expect(select).toContain('value="Concise" selected=""')
  expect(html).toContain(
    'Claude가 응답을 구성하는 방식입니다. 진행 중인 세션에도 다음 메시지부터 적용됩니다.'
  )
  expect(html).toContain('권한 요청이 자동으로 승인됩니다.')
  expect(html).toContain('aria-checked="true" aria-label="권한 자동 수락"')
})

// 0336 AC1 — 업데이트 그룹에는 '자동 업데이트' 행 하나와 스위치만 있다(옛 '자동 확인'·'확인 주기' 행 없음).
it('업데이트 그룹은 자동 업데이트 행 하나다', () => {
  const html = renderToStaticMarkup(createElement(GeneralTab))
  const start = html.indexOf('>업데이트</h3>') + 1
  const group = html.slice(start, html.lastIndexOf('<h3', html.indexOf('>Claude</h3>')))
  const rows = text(group).split('\n').filter(Boolean)
  expect(rows).toEqual([
    '업데이트',
    '자동 업데이트',
    '켜면 앱을 시작할 때 찾은 새 버전을 앱을 열기 전에 내려받아 설치하고 다시 시작합니다. 끄면 상단의 업데이트를 눌러 직접 설치합니다. 새 버전은 앱 시작 시와 6시간마다 확인합니다.'
  ])
  expect(group).toContain('role="switch"')
  expect(group).toContain('aria-checked="true" aria-label="자동 업데이트"')
  expect(group).not.toContain('<select')
  expect(html).not.toContain('자동 확인')
  expect(html).not.toContain('확인 주기')
})

import { i18n } from '../../../shared/i18n'
it('renders the English harness descriptions', async () => {
  await i18n.changeLanguage('en')
  try {
    const html = renderToStaticMarkup(createElement(GeneralTab))
    expect(html).toContain(
      'How Claude structures its responses. Applies from the next message, including in active sessions.'
    )
    expect(html).toContain('Permission requests are approved automatically.')
  } finally {
    await i18n.changeLanguage('ko')
  }
})

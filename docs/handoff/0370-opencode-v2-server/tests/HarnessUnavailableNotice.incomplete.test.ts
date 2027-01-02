// 0370 IT-02 — 설치가 끝나지 않은 OpenCode를 화면에 알린다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { createElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
import { installFakeDom, type FakeDom } from '../../../shared/ui/renderHarness.testfixture'
import { en } from '../../../shared/i18n/resources/en'
import { ko } from '../../../shared/i18n/resources/ko'
let texts: Record<string, string> = {}
vi.mock('../../../shared/i18n', () => ({
  useI18n: () => ({ tr: (key: string) => texts[key.split('.')[1]] })
}))
import { HarnessUnavailableNotice } from './HarnessUnavailableNotice'

let dom: FakeDom | undefined
afterEach(() => {
  dom?.unmount()
  vi.unstubAllGlobals()
})
it.each([
  ['ko', ko.harnessUnavailable, /설치가 끝나지 않았습니다.*설치 스크립트를 허용/],
  ['en', en.harnessUnavailable, /install scripts/i]
])('%s', (_language, resources, expected) => {
  texts = resources
  dom = installFakeDom({ innerWidth: 1000, innerHeight: 700 })
  Object.assign(window, { oo: { harness: { recheck: vi.fn() } } })
  dom.render(
    createElement(HarnessUnavailableNotice, {
      backend: 'opencode',
      availability: {
        id: 'opencode',
        installed: true,
        usable: false,
        unavailableReason: 'incomplete'
      }
    })
  )
  expect(dom.body.textContent).toMatch(expected)
  expect(dom.body.textContent).toContain(resources.recheck)
})

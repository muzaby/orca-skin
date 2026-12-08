// 0341 settings 계약 — 창(소비): 노드가 내는 설정 스냅샷(계약 표본)을 받으면 설정 화면의 자동 업데이트 스위치가 그 값을 보인다.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  SETTINGS_CASES,
  settingsCase,
  type SettingsCaseName
} from '../../../../../shared/contract-settings.testfixture'
import { installFakeDom } from '../../../shared/ui/renderHarness.testfixture'
const service = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), report: vi.fn() }))
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock('../../../shared/theme', () => ({
  useTweakContext: () => ({
    t: {
      theme: 'white',
      appFont: 'sans',
      uiLocale: 'ko',
      transcriptTextSize: 'medium',
      transcriptWidth: 'medium',
      notifyOnComplete: false
    },
    setTweak: vi.fn()
  })
}))
vi.mock('../../../shared/api/ipc', () => ({ settingsApi: service }))
vi.mock('../../../shared/errors', () => ({ reportError: service.report }))
vi.mock('../../../shared/i18n', async (original) => {
  const actual = await original<typeof import('../../../shared/i18n')>()
  return { ...actual, useI18n: () => ({ tr: actual.i18n.t.bind(actual.i18n), locale: 'ko' }) }
})
import { GeneralTab } from './GeneralTab'
let dom: ReturnType<typeof installFakeDom>
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  dom?.unmount()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  vi.useRealTimers()
})
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) {
    await Promise.resolve()
    dom.act(() => {})
  }
}
const toggle = (): { props: Record<string, unknown> } =>
  dom.query('[aria-label="자동 업데이트"]')! as unknown as { props: Record<string, unknown> }

const SHOWN: readonly { name: SettingsCaseName; checked: boolean }[] = [
  { name: 'defaults', checked: true },
  { name: 'autoUpdateOn', checked: true },
  { name: 'autoUpdateOff', checked: false },
  { name: 'autoUpdateCorrupt', checked: true }
]

it.each(SHOWN)(
  '표본 $name 의 스냅샷에서 스위치는 checked=$checked 이다',
  async ({ name, checked }) => {
    expect(Object.keys(SETTINGS_CASES)).toContain(name)
    service.get.mockResolvedValue(settingsCase(name))
    dom = installFakeDom({ innerWidth: 1000, innerHeight: 800 })
    dom.render(createElement(GeneralTab))
    await settle()
    expect(toggle().props['aria-checked']).toBe(checked)
  }
)

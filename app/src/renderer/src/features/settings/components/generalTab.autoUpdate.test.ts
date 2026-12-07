// 0336 AC1 — '자동 업데이트' 스위치는 저장값을 보여 주고, 누르면 반대 값을 저장하며, 저장 실패 시 되돌린다.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SettingsSchema } from '../../../../../node/shared/protocol'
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

it('저장된 꺼짐을 보여 주고, 누르면 켜짐을 저장한다', async () => {
  service.get.mockResolvedValue(SettingsSchema.parse({ autoUpdate: false }))
  service.set.mockResolvedValue(SettingsSchema.parse({ autoUpdate: true }))
  dom = installFakeDom({ innerWidth: 1000, innerHeight: 800 })
  dom.render(createElement(GeneralTab))
  // 저장값을 받기 전에는 기본값(켜짐)이다.
  expect(toggle().props['aria-checked']).toBe(true)
  await settle()
  expect(toggle().props['aria-checked']).toBe(false)
  dom.click(dom.query('[aria-label="자동 업데이트"]')!)
  await settle()
  expect(service.set).toHaveBeenCalledExactlyOnceWith({ autoUpdate: true })
  expect(toggle().props['aria-checked']).toBe(true)
})

it('켜짐에서 누르면 꺼짐을 저장하고, 저장이 실패하면 되돌리고 알린다', async () => {
  service.get.mockResolvedValue(SettingsSchema.parse({}))
  dom = installFakeDom({ innerWidth: 1000, innerHeight: 800 })
  dom.render(createElement(GeneralTab))
  await settle()
  expect(toggle().props['aria-checked']).toBe(true)
  service.set.mockRejectedValueOnce(new Error('disk failure'))
  dom.click(dom.query('[aria-label="자동 업데이트"]')!)
  await settle()
  expect(service.set).toHaveBeenCalledExactlyOnceWith({ autoUpdate: false })
  expect(toggle().props['aria-checked']).toBe(true)
  expect(service.report).toHaveBeenCalledWith(
    expect.objectContaining({ event: 'settings.auto-update.save-failed', title: 'saveFailed' })
  )
})

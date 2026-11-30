// 0336 AC17 — 헤더 업데이트 진입점: 보이는 조건 · 글자(ko '업데이트' / en 'UPDATE') · 파란 글자 토큰 ·
// 진행 중 aria-busy · 누르면 대화상자.
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateStateStatus } from '../../../../../shared/ipc'
import { installFakeDom } from '../../../shared/ui/renderHarness.testfixture'
vi.hoisted(() => vi.stubGlobal('__APP_VERSION__', '1.0.0'))
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
const locale = vi.hoisted(() => ({ value: 'ko' as 'ko' | 'en' }))
vi.mock('../../../shared/i18n', async (original) => {
  const actual = await original<typeof import('../../../shared/i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      tr: actual.i18n.getFixedT(locale.value).bind(actual.i18n),
      locale: locale.value
    })
  }
})
// zustand 는 node_modules 의 실제 React 훅을 부르므로, 상태 훅만 같은 store 의 현재 값을 읽게 바꾼다 —
// 동작(`updateActions.openDialog`)과 store 는 production 그대로다.
vi.mock('../store/updateStore', async (original) => {
  const actual = await original<typeof import('../store/updateStore')>()
  return { ...actual, useUpdateState: () => actual.useUpdateStore.getState().state }
})
import { useUpdateStore } from '../store/updateStore'
import { UpdateHeaderEntry } from './UpdateHeaderEntry'

let dom: ReturnType<typeof installFakeDom>
beforeEach(() => {
  vi.useFakeTimers()
  locale.value = 'ko'
  useUpdateStore.setState({ dialogOpen: false, actionError: null, dummyMode: false })
})
afterEach(() => {
  dom?.unmount()
  vi.useRealTimers()
})

function renderWith(status: UpdateStateStatus): ReturnType<typeof installFakeDom> {
  useUpdateStore.setState({
    state: { status, currentVersion: '1.0.0', boot: 'open', canInstall: true }
  })
  dom = installFakeDom({ innerWidth: 1000, innerHeight: 800 })
  dom.render(createElement(UpdateHeaderEntry))
  return dom
}

describe('0336 헤더 업데이트 진입점', () => {
  it.each(['available', 'downloading', 'ready', 'installing'] as const)(
    '%s 이면 파란 글자 버튼 "업데이트"를 보인다',
    (status) => {
      renderWith(status)
      const button = dom.query('[type="button"]')!
      expect(button.textContent).toBe('업데이트')
      const className = String(button.props.className)
      expect(className.split(' ')).toContain('text-selected')
      expect(className.split(' ')).toContain('hover:bg-selected-soft')
      expect(button.props['aria-busy']).toBe(status === 'downloading' || status === 'installing')
    }
  )

  it.each(['idle', 'checking', 'error'] as const)('%s 이면 아무것도 그리지 않는다', (status) => {
    renderWith(status)
    expect(dom.query('[type="button"]')).toBeNull()
  })

  it('영어에서는 "UPDATE" 다', () => {
    locale.value = 'en'
    renderWith('available')
    expect(dom.query('[type="button"]')!.textContent).toBe('UPDATE')
  })

  it('누르면 업데이트 대화상자를 연다', () => {
    renderWith('available')
    expect(useUpdateStore.getState().dialogOpen).toBe(false)
    dom.click(dom.query('[type="button"]')!)
    expect(useUpdateStore.getState().dialogOpen).toBe(true)
  })
})

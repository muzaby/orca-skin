// 0332 EP-14 ②′ — 우측 패널 프레임은 공통 열림 전환 훅으로 폭 0 ↔ W를 움직인다(D-018 · VP-29).
import { createElement } from 'react'
import type { StateCreator } from 'zustand/vanilla'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../../shared/ui/renderHarness.testfixture'
import { useChatStore } from '../../store/chatStore'
import { useRightPanelStore } from '../../store/rightPanelStore'
import { RightPanelFrame } from './RightPanelFrame'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useId: () => 'panel-entry',
  useEffectEvent: (callback: (...args: unknown[]) => unknown) => callback,
  ...(await import('../../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock(
  'react-dom',
  async () => (await import('../../../../shared/ui/renderHarness.testfixture')).fakeReactDom
)
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  const { fakeHooks } = await import('../../../../shared/ui/renderHarness.testfixture')
  const create = (initializer?: StateCreator<unknown>): unknown => {
    if (!initializer) return create
    const store = actual.createStore(initializer)
    return Object.assign(
      (selector: (state: unknown) => unknown = (state) => state) =>
        fakeHooks.useSyncExternalStore(store.subscribe, () => selector(store.getState())),
      store
    )
  }
  return { ...actual, create }
})
vi.mock('../../../../shared/i18n', () => ({ useI18n: () => ({ tr: (key: string) => key }) }))

const view = vi.hoisted(() => ({ open: false, reduced: false }))
vi.mock('../../../../shared/theme/TweakProvider', () => ({
  useTweakContext: () => ({
    t: { open: view.open, widths: { code: 520, work: 360 } },
    setTweak: () => {}
  })
}))
vi.mock('../../../../shared/hooks/useReducedMotion', () => ({
  useReducedMotion: () => view.reduced
}))
vi.mock('../../harnesses/registries/rightpanel', async (original) => {
  const actual = await original<typeof import('../../harnesses/registries/rightpanel')>()
  return {
    ...actual,
    harnessRightPanel: (...args: Parameters<typeof actual.harnessRightPanel>) => ({
      ...actual.harnessRightPanel(...args),
      screen: () => null
    })
  }
})

let dom: FakeDom
const original = useChatStore.getInitialState()
beforeEach(() => {
  vi.useFakeTimers()
  view.open = false
  view.reduced = false
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  const entry = original.sessions[original.activeKey]
  useChatStore.setState({
    ...original,
    sessions: {
      [original.activeKey]: {
        ...entry,
        session: { ...entry.session, sessionId: 'active', backend: 'claude', agentKind: 'code' }
      }
    }
  })
  useRightPanelStore.setState(useRightPanelStore.getInitialState())
})
afterEach(() => {
  dom.unmount()
  useChatStore.setState(original)
  useRightPanelStore.setState(useRightPanelStore.getInitialState())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const render = (open: boolean): void => {
  view.open = open
  dom.render(createElement(RightPanelFrame))
}
const frame = (): { phase: unknown; width: unknown; opacity: unknown } => {
  const node = dom.query('[data-right-panel-frame]')!
  const style = node.props.style as { width: number; opacity: number }
  return { phase: node.props['data-phase'], width: style.width, opacity: style.opacity }
}

it('EP-14 opens from zero width on the next frame', () => {
  render(false)
  expect(frame()).toMatchObject({ phase: 'closed', width: 0 })
  render(true)
  expect(frame()).toMatchObject({ phase: 'opening', width: 0, opacity: 0 })
  dom.frame()
  expect(frame()).toMatchObject({ phase: 'opening', width: 520, opacity: 1 })
  dom.advance(200)
  expect(frame()).toMatchObject({ phase: 'open', width: 520 })
})

it('EP-14 closes to zero width before settling', () => {
  render(false)
  render(true)
  dom.frame()
  dom.advance(200)
  render(false)
  expect(frame()).toMatchObject({ phase: 'closing', width: 0, opacity: 0 })
  dom.advance(200)
  expect(frame()).toMatchObject({ phase: 'closed', width: 0 })
})

it('EP-14 reduced motion settles at once', () => {
  view.reduced = true
  render(false)
  render(true)
  expect(frame()).toMatchObject({ phase: 'open', width: 520, opacity: 1 })
  render(false)
  expect(frame()).toMatchObject({ phase: 'closed', width: 0 })
})

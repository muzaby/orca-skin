// 0332 AC5′ · AT-05 · VP-05′ (ΔV11 D-037 · D-038) — 보호 시험(설계 턴 작성, 구현자 수정 불가).
// 세션 우측 패널 프레임은 폭·불투명도를 내용과 무관하게 바로 움직인다. 내용 층은 열림 움직임이 끝난
// 커밋에 붙고(`motion-safe:animate-surface-in`), 그 전까지 내용 영역에 공통 로딩 표시 하나를 둔다.
// 닫힘은 다음 프레임부터 접히고 내용 층은 닫히는 동안 마운트·inert로 남았다가 끝나면 빠진다.
// 붙은 뒤 초점은 맨 위 층의 뒤로·닫기 버튼이다. 경우 (a)~(e)는 plan §30-C 표의 행이다.
import { createElement } from 'react'
import type { StateCreator } from 'zustand/vanilla'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../../shared/ui/renderHarness.testfixture'
import { useChatStore } from '../../store/chatStore'
import { panelActions, useRightPanelStore } from '../../store/rightPanelStore'
import { useArtifactViewerStore } from '../../store/artifactViewerStore'
import { initialLayer } from '../../lib/rightPanelStack'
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
vi.mock('../../../../shared/i18n', async (original) => ({
  ...(await original<typeof import('../../../../shared/i18n')>()),
  useI18n: () => ({ tr: (key: string) => key })
}))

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
// 화면은 닫기 버튼 하나만 그린다 — 붙은 층 안의 초점 대상.
vi.mock('../../harnesses/registries/rightpanel', async (original) => {
  const actual = await original<typeof import('../../harnesses/registries/rightpanel')>()
  const { createElement: h } = await import('react')
  return {
    ...actual,
    harnessRightPanel: (...args: Parameters<typeof actual.harnessRightPanel>) => ({
      ...actual.harnessRightPanel(...args),
      screen: () => h('button', { type: 'button', 'data-panel-close': '' }, 'close')
    })
  }
})
vi.mock('../../harnesses/common/rightpanel/ArtifactViewer', () => ({ ArtifactViewer: () => null }))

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
  useArtifactViewerStore.setState(useArtifactViewerStore.getInitialState())
})
afterEach(() => {
  useArtifactViewerStore.setState(useArtifactViewerStore.getInitialState())
  dom.unmount()
  useChatStore.setState(original)
  useRightPanelStore.setState(useRightPanelStore.getInitialState())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const CODE_WIDTH = 520
const render = (open: boolean): void => {
  view.open = open
  dom.render(createElement(RightPanelFrame))
}
// 제목 표시줄 토글로 연다 — 저장소가 맨 위 층을 넣고(방향 forward) 설정이 열림으로 바뀐다.
const openWithToggle = (): void => {
  const { session, memory } = useRightPanelStore.getState()
  panelActions.navigate(initialLayer(session, memory[session.kind]))
  render(true)
}
const close = (): void => {
  panelActions.close()
  render(false)
}
const frame = (): { phase: unknown; width: unknown; opacity: unknown } => {
  const node = dom.query('[data-right-panel-frame]')!
  const style = node.props.style as { width: number; opacity: number }
  return { phase: node.props['data-phase'], width: style.width, opacity: style.opacity }
}
const layers = (): number => dom.queryAll('[data-right-panel-layer]').length
const loading = (): number => dom.queryAll('[data-pane-loading]').length

it('AC5′ (a) opens without content, attaches the layer after the motion and focuses its close button', () => {
  render(false)
  expect(frame()).toMatchObject({ phase: 'closed', width: 0 })
  openWithToggle()
  expect(frame()).toMatchObject({ phase: 'opening', width: 0, opacity: 0 })
  expect(layers()).toBe(0)
  expect(loading()).toBe(1)
  dom.frame()
  // The width moves at once — it does not wait for the content.
  expect(frame()).toMatchObject({ phase: 'opening', width: CODE_WIDTH, opacity: 1 })
  expect(layers()).toBe(0)
  expect(loading()).toBe(1)
  const status = dom.query('[data-pane-loading]')!
  expect(status.props.role).toBe('status')
  expect(status.props['aria-label']).toBe('common.loading')
  expect(status.closest('[data-right-panel-frame]')).not.toBeNull()
  dom.advance(200)
  expect(frame()).toMatchObject({ phase: 'open', width: CODE_WIDTH })
  expect(layers()).toBe(1)
  expect(loading()).toBe(0)
  const layer = dom.query('[data-right-panel-layer]')!
  expect(String(layer.props.className)).toContain('motion-safe:animate-surface-in')
  const focused = dom.activeElement
  expect(focused.getAttribute('data-panel-close')).not.toBeNull()
  expect(focused.closest('[data-right-panel-layer]')).not.toBeNull()
})

it('AC5′ (a) the same order applies when the session setting opens the frame', () => {
  render(false)
  render(true)
  expect(layers()).toBe(0)
  expect(loading()).toBe(1)
  dom.frame()
  expect(frame()).toMatchObject({ phase: 'opening', width: CODE_WIDTH })
  expect(layers()).toBe(0)
  expect(loading()).toBe(1)
  dom.advance(200)
  expect(frame().phase).toBe('open')
  expect(layers()).toBe(1)
  expect(loading()).toBe(0)
  const layer = dom.query('[data-right-panel-layer]')!
  expect(String(layer.props.className)).toContain('motion-safe:animate-surface-in')
})

it('AC5′ (b) closing keeps the attached layer mounted and inert without a loading layer', () => {
  render(false)
  render(true)
  dom.frame()
  dom.advance(200)
  expect(layers()).toBe(1)
  close()
  expect(frame()).toMatchObject({ phase: 'closing', width: 0, opacity: 0 })
  expect(layers()).toBe(1)
  expect(dom.query('[data-right-panel-layer]')!.props.inert).toBe(true)
  expect(loading()).toBe(0)
  dom.advance(200)
  expect(frame()).toMatchObject({ phase: 'closed', width: 0 })
  expect(layers()).toBe(0)
  expect(loading()).toBe(0)
})

it('AC5′ (c) reopening while closing reverses at once with the layer still attached', () => {
  render(false)
  render(true)
  dom.frame()
  dom.advance(200)
  close()
  dom.advance(50)
  render(true)
  expect(frame()).toMatchObject({ phase: 'opening', width: CODE_WIDTH, opacity: 1 })
  expect(layers()).toBe(1)
  expect(loading()).toBe(0)
  dom.advance(200)
  expect(frame().phase).toBe('open')
  expect(layers()).toBe(1)
  expect(loading()).toBe(0)
})

it('AC5′ (d) closing before the content attaches keeps only the loading layer', () => {
  render(false)
  render(true)
  dom.frame()
  dom.advance(50)
  close()
  expect(frame()).toMatchObject({ phase: 'closing', width: 0 })
  expect(layers()).toBe(0)
  expect(loading()).toBe(1)
  dom.advance(200)
  expect(frame().phase).toBe('closed')
  expect(layers()).toBe(0)
  expect(loading()).toBe(0)
})

it('AC5′ (e) reduced motion attaches the layer at once', () => {
  view.reduced = true
  render(false)
  render(true)
  expect(frame()).toMatchObject({ phase: 'open', width: CODE_WIDTH, opacity: 1 })
  expect(layers()).toBe(1)
  expect(loading()).toBe(0)
  close()
  expect(frame()).toMatchObject({ phase: 'closed', width: 0 })
  expect(layers()).toBe(0)
  expect(loading()).toBe(0)
})

it('AC5′ (e) a first render that is already open (restored) attaches at once', () => {
  render(true)
  expect(frame()).toMatchObject({ phase: 'open', width: CODE_WIDTH, opacity: 1 })
  expect(layers()).toBe(1)
  expect(loading()).toBe(0)
})

// 0332 EP-14 ②′ — 우측 패널 프레임은 공통 열림 전환 훅으로 폭 0 ↔ W를 움직인다(D-018 · VP-29).
import { createElement } from 'react'
import type { StateCreator } from 'zustand/vanilla'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../../shared/ui/renderHarness.testfixture'
import { useChatStore } from '../../store/chatStore'
import { panelActions, useRightPanelStore } from '../../store/rightPanelStore'
import { useArtifactViewerStore } from '../../store/artifactViewerStore'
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
  const { createElement: h } = await import('react')
  return {
    ...actual,
    harnessRightPanel: (...args: Parameters<typeof actual.harnessRightPanel>) => ({
      ...actual.harnessRightPanel(...args),
      screen: ({ onToggleExpand }: { onToggleExpand?: () => void }) =>
        h('button', { type: 'button', 'data-test-toggle-expand': '', onClick: onToggleExpand })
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

const layers = (): unknown[] =>
  dom.queryAll('[data-right-panel-layer]').map((node) => node.props['data-right-panel-layer'])

// 0332 AC5 · EP-5 ② · VP-05 (verify 4 D-8): closing keeps the last layer mounted (inert) while the
// width closes, and releases it only when the transition ends — not at the moment of closing.
it('EP-5 keeps the last layer mounted while closing and drops it after the transition', () => {
  render(false)
  render(true)
  dom.frame()
  dom.advance(200)
  const [last] = layers()
  expect(last).toBeDefined()
  panelActions.close()
  render(false)
  expect(frame().phase).toBe('closing')
  expect(layers()).toEqual([last])
  const layer = dom.query('[data-right-panel-layer]')!
  expect(layer.props.inert).toBe(true)
  dom.advance(200)
  expect(frame().phase).toBe('closed')
  expect(layers()).toEqual([])
})

// 0332 AC14 · EP-10 ⑤ (verify 4 D-9): opening transcript search while the artifact viewer is
// expanded pops the viewer layer back to the frame's layer below.
it('EP-10 search pops an expanded artifact viewer', () => {
  render(true)
  dom.frame()
  dom.advance(200)
  const below = useRightPanelStore.getState().stack.map((entry) => entry.kind)
  expect(below).toEqual(['tile'])
  const sessionKey = useChatStore.getState().activeKey
  const viewer = {
    sessionKey,
    sessionId: 'active',
    request: 1,
    loading: false,
    mode: 'code' as const,
    expanded: true,
    artifact: {
      publicationId: 'p',
      artifactFileId: 'f',
      filename: 'f.txt',
      title: 'f',
      kind: 'text' as const,
      sizeBytes: 1,
      publishedAt: 1
    }
  }
  panelActions.navigate({ kind: 'artifact', viewer })
  useArtifactViewerStore.setState({ selection: viewer })
  render(true)
  expect(useRightPanelStore.getState().stack.map((entry) => entry.kind)).toEqual([
    'tile',
    'artifact'
  ])
  const searching = (seq: number): void => {
    const state = useChatStore.getState()
    const entry = state.sessions[sessionKey]
    useChatStore.setState({
      sessions: { ...state.sessions, [sessionKey]: { ...entry, search: { seq } as never } }
    })
    render(true)
  }
  searching(1)
  expect(useRightPanelStore.getState().stack.map((entry) => entry.kind)).toEqual(['tile'])
})

// 대조: 확대하지 않은 뷰어는 검색에 남는다(EP-10 ⑤ 조건 `expanded`).
it('EP-10 search keeps an unexpanded artifact viewer', () => {
  render(true)
  dom.frame()
  dom.advance(200)
  const sessionKey = useChatStore.getState().activeKey
  const viewer = {
    sessionKey,
    sessionId: 'active',
    request: 1,
    loading: false,
    mode: 'code' as const,
    expanded: false,
    artifact: {
      publicationId: 'p',
      artifactFileId: 'f',
      filename: 'f.txt',
      title: 'f',
      kind: 'text' as const,
      sizeBytes: 1,
      publishedAt: 1
    }
  }
  panelActions.navigate({ kind: 'artifact', viewer })
  useArtifactViewerStore.setState({ selection: viewer })
  render(true)
  const state = useChatStore.getState()
  useChatStore.setState({
    sessions: {
      ...state.sessions,
      [sessionKey]: { ...state.sessions[sessionKey], search: { seq: 1 } as never }
    }
  })
  render(true)
  expect(useRightPanelStore.getState().stack.map((entry) => entry.kind)).toEqual([
    'tile',
    'artifact'
  ])
})

// 0332 verify 5 D-14 · EP-10 ⑤: opening search while an ordinary tile (not artifact viewer) is
// expanded clears expansion without popping the tile from the stack.
it('EP-10 search collapses an expanded ordinary tile without popping the stack (D-14)', () => {
  const expandedStates: boolean[] = []
  const renderWithSpy = (open: boolean): void => {
    view.open = open
    dom.render(
      createElement(RightPanelFrame, {
        onExpandedChange: (_key: string, expanded: boolean) => expandedStates.push(expanded)
      })
    )
  }
  renderWithSpy(true)
  panelActions.tile('diff')
  renderWithSpy(true)
  dom.advance(200)
  expect(
    useRightPanelStore.getState().stack.map((e) => (e.kind === 'tile' ? e.id : e.kind))
  ).toEqual(['plan', 'diff'])
  const expandButton = dom.query('[data-test-toggle-expand]')!
  expect(expandButton).not.toBeNull()
  dom.click(expandButton)
  expect(expandedStates.at(-1)).toBe(true)
  const sessionKey = useChatStore.getState().activeKey
  const state = useChatStore.getState()
  useChatStore.setState({
    sessions: {
      ...state.sessions,
      [sessionKey]: { ...state.sessions[sessionKey], search: { seq: 1 } as never }
    }
  })
  renderWithSpy(true)
  // Stack is preserved (diff was NOT popped), while expansion was cleared.
  expect(
    useRightPanelStore.getState().stack.map((e) => (e.kind === 'tile' ? e.id : e.kind))
  ).toEqual(['plan', 'diff'])
  expect(expandedStates.at(-1)).toBe(false)
})

// 0332 D-004: in a settled multi-layer stack [A, B], the covered layer A is hidden while B is visible.
it('D-004 hides covered layers once a multi-layer stack settles', () => {
  render(true)
  panelActions.tile('diff')
  render(true)
  dom.advance(200)
  const all = dom.queryAll('[data-right-panel-layer]')
  expect(all.map((n) => n.props['data-right-panel-layer'])).toEqual(['plan', 'diff'])
  expect(all[0].props.hidden).toBe(true)
  expect(all[1].props.hidden).toBe(false)
})

// 0332 verify 6 D-15 · AC12 · AC5′ (a): attach surface-in runs only on the closed→open attach
// commit — pushing a deeper layer and going back must not replay surface-in on the original layer
// during or after the back slide, nor on an interrupted close (c).
it('AC12 · AC5′ (a) does not replay surface-in when navigating back to the first opened layer (D-15)', () => {
  render(false)
  panelActions.tile('plan')
  render(true)
  dom.frame()
  dom.advance(200)
  const plan = (): string => String(dom.query('[data-right-panel-layer="plan"]')!.props.className)
  expect(plan()).toContain('motion-safe:animate-surface-in')
  panelActions.tile('diff')
  render(true)
  expect(String(dom.query('[data-right-panel-layer="diff"]')!.props.className)).not.toContain(
    'motion-safe:animate-surface-in'
  )
  dom.advance(200)
  panelActions.back()
  render(true)
  expect(plan()).toContain('panel-enter-back')
  expect(plan()).not.toContain('motion-safe:animate-surface-in')
  dom.advance(200)
  expect(plan()).not.toContain('panel-enter-back')
  expect(plan()).not.toContain('motion-safe:animate-surface-in')
})

it('AC5′ (c)(a) skips surface-in on reopen-while-closing and plays it again after a full close', () => {
  render(false)
  panelActions.tile('plan')
  render(true)
  dom.frame()
  dom.advance(200)
  const plan = (): string => String(dom.query('[data-right-panel-layer="plan"]')!.props.className)
  expect(plan()).toContain('motion-safe:animate-surface-in')
  // Reopening while closing (c) keeps the layer attached without replaying surface-in.
  panelActions.close()
  render(false)
  dom.advance(50)
  panelActions.tile('plan')
  render(true)
  dom.advance(200)
  expect(plan()).not.toContain('motion-safe:animate-surface-in')
  // Full close → fresh open attaches with surface-in again.
  panelActions.close()
  render(false)
  dom.advance(200)
  panelActions.tile('plan')
  render(true)
  dom.frame()
  dom.advance(200)
  expect(plan()).toContain('motion-safe:animate-surface-in')
})

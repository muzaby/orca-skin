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

const view = vi.hoisted(() => ({
  open: false,
  width: 520,
  reduced: false,
  screen: {} as Record<string, { expanded?: boolean; onToggleExpand?: () => void }>,
  closeButton: false,
  viewerClose: false
}))
vi.mock('../../../../shared/theme/TweakProvider', () => ({
  useTweakContext: () => ({
    t: { open: view.open, width: view.width },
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
      screen: (props: {
        layer: { kind: string }
        expanded?: boolean
        onToggleExpand?: () => void
      }) => {
        view.screen[props.layer.kind] = props
        return view.closeButton
          ? createElement('button', { 'data-panel-close': '', type: 'button' }, 'close')
          : null
      }
    })
  }
})

vi.mock('../../harnesses/common/rightpanel/ArtifactViewer', async () => {
  const { createElement: element } = await import('react')
  return {
    ArtifactViewer: () =>
      view.viewerClose
        ? element('button', { 'data-behavior': 'viewer:close', type: 'button' }, 'close')
        : null
  }
})

let dom: FakeDom
const original = useChatStore.getInitialState()
beforeEach(() => {
  vi.useFakeTimers()
  view.open = false
  view.width = 520
  view.reduced = false
  view.screen = {}
  view.closeButton = false
  view.viewerClose = false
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

// 대조 (verify 5 D-14): 일반 층을 확대한 채 검색을 열면 스택은 그대로이고 확대만 풀린다 —
// 검색이 꺼내는 층은 확대된 산출물 뷰어뿐이다(EP-10 ⑤ 조건 `activeViewer`). 아래에 층이
// 있어야 꺼냄이 관측되므로 타일 위에 상세 층을 둔다.
it('EP-10 search keeps an expanded ordinary layer and clears the expansion', () => {
  render(true)
  for (let i = 0; i < 3; i++) dom.frame()
  dom.advance(200)
  panelActions.navigate({ kind: 'detail', selection: { id: 'diff' } })
  render(true)
  const kinds = (): string[] => useRightPanelStore.getState().stack.map((entry) => entry.kind)
  expect(kinds()).toEqual(['tile', 'detail'])
  dom.act(() => view.screen.detail!.onToggleExpand!())
  expect(view.screen.detail!.expanded).toBe(true)
  const sessionKey = useChatStore.getState().activeKey
  const state = useChatStore.getState()
  useChatStore.setState({
    sessions: {
      ...state.sessions,
      [sessionKey]: { ...state.sessions[sessionKey], search: { seq: 1 } as never }
    }
  })
  render(true)
  expect(kinds()).toEqual(['tile', 'detail'])
  expect(view.screen.detail!.expanded).toBe(false)
})

const setSearch = (seq: number | undefined): void => {
  const sessionKey = useChatStore.getState().activeKey
  const state = useChatStore.getState()
  useChatStore.setState({
    sessions: {
      ...state.sessions,
      [sessionKey]: {
        ...state.sessions[sessionKey],
        search: seq === undefined ? undefined : ({ seq } as never)
      }
    }
  })
  render(true)
}
const openWithDetail = (): void => {
  render(true)
  for (let i = 0; i < 3; i++) dom.frame()
  dom.advance(200)
  panelActions.navigate({ kind: 'detail', selection: { id: 'diff' } })
  render(true)
  dom.advance(200)
}

// EP-10 ⑤ “검색 시”: 새 검색을 여는 순간에만 확대를 푼다 — 열린 검색 안에서 확대하거나
// 검색을 닫는 것은 확대를 건드리지 않는다(round 60 항 `:166`의 두 항).
it('EP-10 expanding while search stays open keeps the expansion', () => {
  openWithDetail()
  setSearch(1)
  dom.act(() => view.screen.detail!.onToggleExpand!())
  expect(view.screen.detail!.expanded).toBe(true)
})

it('EP-10 closing search keeps the expansion', () => {
  openWithDetail()
  setSearch(1)
  dom.act(() => view.screen.detail!.onToggleExpand!())
  setSearch(undefined)
  expect(view.screen.detail!.expanded).toBe(true)
})

// EP-5 ② 나가는 층: 깊이 이동 중 떠나는 층은 보이는 채 나가는 전환을 받고, 그 밖의 아래 층은
// 숨는다. 떠나는 층은 스택에 남아 있어도 한 번만 그린다(round 60 항 `:116-117` · `:273-274`).
it('EP-5 the outgoing layer exits visibly once while lower layers hide', () => {
  render(true)
  for (let i = 0; i < 3; i++) dom.frame()
  dom.advance(200)
  panelActions.tile('diff')
  render(true)
  const plan = dom.queryAll('[data-right-panel-layer="plan"]')
  expect(plan).toHaveLength(1)
  expect(plan[0].props.hidden).toBe(false)
  expect(String(plan[0].props.className)).toContain('panel-exit-')
  dom.advance(200)
  expect(dom.query('[data-right-panel-layer="plan"]')!.props.hidden).toBe(true)
})

// 0332 ΔV11 · EP-29 ⓐ (D-038): the box moves before the content layer mounts. While the layer is
// pending, the content area holds the shared spinner; the layer arrives two frames after the
// commit that starts the motion.
const spinners = (): number => dom.queryAll('[data-side-pane-loading]').length

it('EP-29 (b) opens the box before the layer', () => {
  render(false)
  render(true)
  expect(frame()).toMatchObject({ phase: 'opening', width: 0 })
  expect(layers()).toEqual([])
  expect(spinners()).toBe(1)
  dom.frame()
  expect(frame()).toMatchObject({ phase: 'opening', width: 520 })
  expect(layers()).toEqual([])
  expect(spinners()).toBe(1)
  dom.frame()
  expect(layers()).toEqual([])
  dom.frame()
  expect(layers()).toHaveLength(1)
  expect(spinners()).toBe(0)
})

it('EP-29 (c) reduced motion keeps the order', () => {
  view.reduced = true
  render(false)
  render(true)
  expect(frame()).toMatchObject({ phase: 'open', width: 520 })
  expect(layers()).toEqual([])
  expect(spinners()).toBe(1)
  dom.frame()
  expect(layers()).toEqual([])
  dom.frame()
  expect(layers()).toHaveLength(1)
  expect(spinners()).toBe(0)
})

it('EP-29 (d) reopening while closing keeps the layer', () => {
  render(false)
  render(true)
  dom.frame()
  dom.advance(200)
  const [last] = layers()
  render(false)
  dom.advance(100)
  render(true)
  expect(layers()).toEqual([last])
  expect(spinners()).toBe(0)
})

it('EP-29 (f) a pending open restarts the wait', () => {
  render(false)
  render(true)
  dom.frame()
  expect(frame().width).toBe(520)
  expect(spinners()).toBe(1)
  dom.frame()
  render(false)
  render(true)
  dom.frame()
  expect(layers()).toEqual([])
  expect(spinners()).toBe(1)
  dom.frame()
  expect(layers()).toHaveLength(1)
})

// 0332 ΔV11 · EP-29 ⓐ (g) · ⑥: the layer arrives after the opening commit, so the frame focuses it
// when it mounts. Releasing the content once closed must not pull focus back to the origin.
it('EP-29 (g) focuses the layer after it mounts', () => {
  const tree = (): ReturnType<typeof createElement> =>
    createElement(
      'div',
      null,
      createElement('button', { key: 'a', 'data-origin': 'a' }, 'A'),
      createElement('button', { key: 'b', 'data-origin': 'b' }, 'B'),
      createElement(RightPanelFrame, { key: 'frame' })
    )
  view.open = false
  dom.render(tree())
  const a = dom.query('[data-origin="a"]')!
  const b = dom.query('[data-origin="b"]')!
  dom.act(() => panelActions.tile('plan', false, a as unknown as HTMLElement))
  view.open = true
  dom.render(tree())
  dom.frame()
  dom.frame()
  expect(layers()).toEqual([])
  dom.frame()
  expect(dom.activeElement).toBe(dom.query('[data-right-panel-layer]'))
  dom.act(() => panelActions.close())
  view.open = false
  dom.render(tree())
  expect(dom.activeElement).toBe(a)
  b.focus()
  dom.advance(200)
  expect(frame().phase).toBe('closed')
  expect(dom.activeElement).toBe(b)
})

// EP-29 ⓐ (e): 닫힘이 끝나면 `content`는 거짓이 된다 — 완전히 닫힌 패널을 다시 열면 그 커밋부터
// 다시 스피너 뒤 층이 붙고, 스피너가 보이는 동안 본문에는 등장 클래스가 없다가 층이 그 자리를
// 대신할 때 붙는다(ⓑ (ii)·(iii)). 닫힌 채 흐른 프레임은 기다림을 시작하지 않는다.
it('EP-29 (e) a fully closed panel waits again on reopen', () => {
  render(true)
  for (let i = 0; i < 3; i++) dom.frame()
  dom.advance(200)
  expect(layers()).toHaveLength(1)
  render(false)
  dom.advance(200)
  expect(frame().phase).toBe('closed')
  for (let i = 0; i < 3; i++) dom.frame()
  render(true)
  expect(spinners()).toBe(1)
  const body = dom.query('[data-side-pane-loading]')!.parent!
  expect(String(body.props.className)).not.toContain('animate-surface-in')
  dom.frame()
  dom.frame()
  expect(layers()).toEqual([])
  dom.frame()
  expect(layers()).toHaveLength(1)
  expect(spinners()).toBe(0)
  expect(String(body.props.className)).toContain('motion-safe:animate-surface-in')
})

// EP-29 ⓐ (g) 초점 대상의 순서 — 뒤로가 없으면 닫기, 그것도 없으면 산출물 뷰어 닫기를 고른다.
it('EP-29 (g) focuses the close control of a single layer', () => {
  view.closeButton = true
  render(false)
  dom.act(() => panelActions.tile('plan'))
  render(true)
  for (let i = 0; i < 3; i++) dom.frame()
  expect(dom.activeElement).toBe(dom.query('[data-panel-close]'))
})

it('EP-29 (g) focuses the viewer close control of an artifact layer', () => {
  view.viewerClose = true
  render(true)
  for (let i = 0; i < 3; i++) dom.frame()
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
  expect(dom.activeElement).toBe(dom.query('[data-behavior="viewer:close"]'))
})

// EP-29 ⓐ (f): 내용이 없던 열기를 닫으면 기다림을 버린다 — 닫는 동안 층이 뒤늦게 붙지 않는다.
it('EP-29 (f) closing a pending open never mounts the layer', () => {
  render(false)
  render(true)
  dom.frame()
  expect(spinners()).toBe(1)
  render(false)
  for (let i = 0; i < 3; i++) dom.frame()
  expect(layers()).toEqual([])
})

// EP-29 ⓐ (g): 세션 교체로 열린 패널은 층이 붙어도 초점을 옮기지 않는다(초점 effect의 `session` 조건).
it('EP-29 (g) opening by a session switch keeps focus', () => {
  render(false)
  render(true)
  for (let i = 0; i < 3; i++) dom.frame()
  expect(layers()).toHaveLength(1)
  expect(useRightPanelStore.getState().direction).toBe('session')
  expect(dom.activeElement).toBe(dom.body)
})

// 0332 AC4″ (ii) · EP-30 ⑨ (D-039): a session of the other kind keeps the one width — no
// width transition and no reopening. 600 differs from both the 360 default and the 520 fixture.
it('AC4″ (ii) a kind switch keeps the width', () => {
  view.width = 600
  render(false)
  render(true)
  dom.frame()
  dom.advance(200)
  expect(frame()).toMatchObject({ phase: 'open', width: 600 })
  for (const agentKind of ['work', 'code'] as const) {
    const key = useChatStore.getState().activeKey
    useChatStore.setState((state) => ({
      sessions: {
        ...state.sessions,
        [key]: { ...state.sessions[key], session: { ...state.sessions[key].session, agentKind } }
      }
    }))
    render(true)
    expect(frame()).toMatchObject({ phase: 'open', width: 600, opacity: 1 })
    dom.frame()
    expect(frame()).toMatchObject({ phase: 'open', width: 600, opacity: 1 })
  }
})

// 0332 EP-31 ⓡ1 (D-040): re-entering the chat screen mounts the frame already open — the layer
// is there on the first commit, without a spinner or a width motion.
it('EP-31 the frame mounts open with its layer', () => {
  render(true)
  expect(frame()).toMatchObject({ phase: 'open', width: 520 })
  expect(layers()).toHaveLength(1)
  expect(spinners()).toBe(0)
  const layer = layers()[0]
  dom.frame()
  dom.frame()
  expect(layers()).toEqual([layer])
  expect(spinners()).toBe(0)
})

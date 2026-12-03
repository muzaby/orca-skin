import { createElement, type ComponentProps } from 'react'
import type { StateCreator } from 'zustand/vanilla'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../../shared/ui/renderHarness.testfixture'
import { OpenCodeToolCard } from '../../harnesses/opencode/transcript/ToolCard'
import { AgentTaskBody } from '../../harnesses/claude/transcript/tool-bodies/AgentTaskBody'
import { AgentTaskRow } from '../../harnesses/common/transcript/AgentTaskRow'
import { SubagentNoticeRow } from '../../harnesses/common/transcript/SubagentNoticeRow'
import { RightPanelTile } from '../../harnesses/common/rightpanel/RightPanelTile'
import { harnessRightPanel } from '../../harnesses/registries/rightpanel'
import { TaskPanelContent } from '../../harnesses/common/rightpanel/TaskPanelContent'
import { PanelNavigationContext } from '../../harnesses/common/rightpanel/panelNavigation'
import { TaskProgressList } from '../../harnesses/common/rightpanel/TaskProgressList'
import { agentUiPolicy } from '../../lib/agentPresentation'
import type { TaskBoardItem } from '../../lib/taskBoard'
import { chatActions, useChatStore } from '../../store/chatStore'
import { settingsApi } from '../../../../shared/api/ipc'
import { panelActions, useRightPanelStore } from '../../store/rightPanelStore'
import { RightPanelFrame } from './RightPanelFrame'
import { GitRow } from '../composer/GitRow'
import type { ChatState } from '../../reducer/chatReducer'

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
vi.mock('../../harnesses/common/composer/useGitSnapshot', () => ({ useGitSnapshot: () => {} }))

const settings = vi.hoisted(() => ({ setTweak: vi.fn() }))
vi.mock('../../../../shared/theme/TweakProvider', () => ({
  useTweakContext: () => ({
    t: { open: true, width: 520 },
    setTweak: settings.setTweak
  })
}))
vi.mock('../../../../shared/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }))
// 프레임이 그린 화면을 `하네스:층` 으로 기록한다 — 하네스와 맞지 않는 스택을 그린 렌더를 잡는다.
const screens = vi.hoisted((): string[] => [])
vi.mock('../../harnesses/registries/rightpanel', async (original) => {
  const actual = await original<typeof import('../../harnesses/registries/rightpanel')>()
  const { layerKey } = await import('../../lib/rightPanelStack')
  return {
    ...actual,
    harnessRightPanel: (...args: Parameters<typeof actual.harnessRightPanel>) => ({
      ...actual.harnessRightPanel(...args),
      screen: ({ layer }: { layer: Parameters<typeof layerKey>[0] }) => {
        screens.push(`${args[0]}:${layerKey(layer)}`)
        return null
      }
    })
  }
})
let dom: FakeDom
const original = useChatStore.getInitialState()
const stack = (): ReturnType<typeof useRightPanelStore.getState>['stack'] =>
  useRightPanelStore.getState().stack
const session = (): ChatState => useChatStore.getState().sessions[original.activeKey].session
const overview = { mode: 'plan', children: 'overview' } as const
const item: TaskBoardItem = {
  key: 'agent:one',
  id: 'one',
  title: 'Inspect',
  subject: 'Inspect',
  status: 'in_progress',
  description: 'Read the change',
  blockedBy: []
}
function seed(change: Partial<ChatState> = {}): void {
  const entry = original.sessions[original.activeKey]
  useChatStore.setState({
    ...original,
    sessions: {
      [original.activeKey]: {
        ...entry,
        session: {
          ...entry.session,
          sessionId: 'active',
          backend: 'claude',
          agentKind: 'code',
          ...change
        }
      }
    }
  })
}
beforeEach(() => {
  vi.useFakeTimers()
  screens.length = 0
  settings.setTweak.mockClear()
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 800 })
  seed()
  useRightPanelStore.setState(useRightPanelStore.getInitialState())
  panelActions.switchSession({ key: original.activeKey, kind: 'code', backend: 'claude' }, false)
})
afterEach(() => {
  dom.unmount()
  useChatStore.setState(original)
  useRightPanelStore.setState(useRightPanelStore.getInitialState())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('toggles the diff stack from the active Git row', () => {
  const state = session()
  seed({
    cwd: '/repo',
    gitStatus: {
      cwd: '/repo',
      status: { isRepo: true, root: '/repo', branch: 'main', detached: false }
    },
    gitSnapshot: {
      ...state.gitSnapshot,
      summary: {
        isRepo: true,
        base: { kind: 'head', oid: 'a'.repeat(40) },
        files: [],
        totals: { added: 2, removed: 1 },
        filesTruncated: false,
        commits: [],
        commitsTruncated: false,
        commitFilesUnavailable: false
      }
    }
  })
  dom.render(createElement(GitRow, { cwd: '/repo', sessionStarted: true }))
  dom.click(dom.query('[data-git-row-diff]')!)
  expect(stack()).toMatchObject([{ kind: 'tile', id: 'diff' }])
  dom.click(dom.query('[data-git-row-diff]')!)
  expect(stack()).toEqual([])
})

it.each(['agent body', 'agent row', 'completion notice', 'OpenCode tool card'] as const)(
  'AC15 pushes a detail over plan from the %s',
  (source) => {
    const call = { toolUseId: 'inspect-1', name: 'Agent', input: { description: 'inspect' } }
    const transcriptPolicy = agentUiPolicy('code').transcript
    if (source === 'OpenCode tool card') {
      seed({ backend: 'opencode' })
      panelActions.switchSession(
        { key: original.activeKey, kind: 'code', backend: 'opencode' },
        false
      )
    }
    panelActions.navigate({ kind: 'tile', id: 'plan' })
    if (source === 'OpenCode tool card')
      dom.render(createElement(OpenCodeToolCard, { call: { ...call, name: 'Task' } }))
    else if (source === 'agent body')
      dom.render(createElement(AgentTaskBody, { call, transcriptPolicy }))
    else if (source === 'agent row')
      dom.render(createElement(AgentTaskRow, { call, transcriptPolicy }))
    else
      dom.render(
        createElement(SubagentNoticeRow, {
          toolRunId: call.toolUseId,
          status: 'completed',
          transcriptPolicy
        })
      )
    const trigger =
      source === 'OpenCode tool card'
        ? dom.query('[data-slot="collapsible-trigger"]')
        : source === 'agent body'
          ? dom.query('[type="button"]')
          : dom.query('[role="button"]')
    expect(trigger).not.toBeNull()
    dom.click(trigger!)
    expect(stack()).toMatchObject([
      { kind: 'tile', id: 'plan' },
      { kind: 'detail', selection: { id: 'subagent', selectedId: call.toolUseId }, origin: trigger }
    ])
  }
)

it.each(['agent row', 'completion notice'] as const)(
  'AC15 keeps the keyboard origin of the %s on the detail layer',
  (source) => {
    const transcriptPolicy = agentUiPolicy('code').transcript
    const call = { toolUseId: 'inspect-1', name: 'Agent', input: { description: 'inspect' } }
    panelActions.navigate({ kind: 'tile', id: 'plan' })
    dom.render(
      source === 'agent row'
        ? createElement(AgentTaskRow, { call, transcriptPolicy })
        : createElement(SubagentNoticeRow, {
            toolRunId: call.toolUseId,
            status: 'completed',
            transcriptPolicy
          })
    )
    const trigger = dom.query('[role="button"]')!
    dom.act(() => trigger.focus())
    dom.key('Enter')
    expect(stack()).toMatchObject([
      { kind: 'tile', id: 'plan' },
      { kind: 'detail', selection: { id: 'subagent', selectedId: call.toolUseId }, origin: trigger }
    ])
  }
)

it('pushes the selected progress item above its plan tile', () => {
  dom.render(createElement(TaskProgressList, { items: [item] }))
  const trigger = dom.query('[data-task-detail-trigger="agent:one"]')!
  dom.click(trigger)
  expect(stack()).toMatchObject([
    { kind: 'tile', id: 'plan' },
    { kind: 'taskDetail', id: 'plan', task: item.key, origin: trigger }
  ])
})
it('pops a disappeared task detail after the resumed list has finished loading', () => {
  chatActions.selectTask(item.key)
  seed({ ...session(), loadingSession: true })
  dom.render(createElement(TaskPanelContent, { ...overview, items: [] }))
  expect(session().selectedTaskKey).toBe(item.key)
  expect(stack().at(-1)).toMatchObject({ kind: 'taskDetail', task: item.key })
  dom.act(() => seed({ ...session(), loadingSession: false }))
  expect(session().selectedTaskKey).toBeNull()
  expect(stack()).toMatchObject([{ kind: 'tile', id: 'plan' }])
})
it('returns to the overview from the standalone task detail back button', () => {
  chatActions.selectTask(item.key)
  dom.render(createElement(TaskPanelContent, { ...overview, items: [item] }))
  const trigger = dom.query('[data-behavior="action:back-to-plan-overview"]')!
  dom.click(trigger)
  expect(session().selectedTaskKey).toBeNull()
  expect(stack()).toMatchObject([{ kind: 'tile', id: 'plan' }])
})

// EP-11 A `TaskPanelContent.tsx:104` — 프레임 안(nav 있음)에서는 자체 뒤로가 없다(뒤로는 프레임 하나).
it('AC15 renders no own back button for a task detail inside the panel frame', () => {
  chatActions.selectTask(item.key)
  const nav = {
    layer: { kind: 'taskDetail' as const, id: 'plan' as const, task: item.key },
    active: true,
    canGoBack: true,
    back: () => {},
    close: () => {}
  }
  dom.render(
    createElement(
      PanelNavigationContext.Provider,
      { value: nav },
      createElement(TaskPanelContent, { ...overview, items: [item] })
    )
  )
  expect(dom.body.textContent).toContain('Read the change')
  expect(dom.query('[data-behavior="action:back-to-plan-overview"]')).toBeNull()
})

it('closes the diff tile from its own close button', () => {
  panelActions.navigate({ kind: 'tile', id: 'diff' })
  const tile: ComponentProps<typeof RightPanelTile> = {
    configuration: harnessRightPanel('claude').configuration,
    id: 'diff',
    defaultLabelKey: 'chat.rightpanel.tiles.diff',
    taskTileChrome: 'standard',
    children: 'diff'
  }
  dom.render(createElement(RightPanelTile, tile))
  dom.click(dom.query('[data-panel-close]')!)
  expect(stack()).toEqual([])
})

// 0332 AC4″ (iii)(a) · EP-30 ⑩ (D-039): a Work session writes the one width, not a per-kind entry.
it('persists the final frame width from the pointer release', () => {
  seed({ agentKind: 'work' })
  dom.render(createElement(RightPanelFrame))
  const handle = dom.query('[role="separator"]')!
  const win = new EventTarget()
  const target = {
    ownerDocument: {
      defaultView: win,
      body: { append: vi.fn() },
      createElement: () => ({ setAttribute: vi.fn(), remove: vi.fn() })
    },
    setPointerCapture: vi.fn(),
    releasePointerCapture: vi.fn(),
    hasPointerCapture: () => true
  }
  dom.act(() => {
    ;(handle.props.onPointerDown as (event: object) => void)({
      currentTarget: target,
      isPrimary: true,
      button: 0,
      clientX: 680,
      pointerId: 1,
      preventDefault: vi.fn()
    })
  })
  for (const [type, x] of [
    ['pointermove', 600],
    ['pointerup', 600]
  ] as const) {
    const e = Object.assign(new Event(type), { pointerId: 1, clientX: x })
    dom.act(() => {
      win.dispatchEvent(e)
    })
    // 드래그 중에는 저장 폭(520)이 아니라 포인터가 만든 폭이 보인다.
    if (type === 'pointermove')
      expect(dom.query('[data-right-panel-frame]')!.props.style).toMatchObject({ width: 600 })
  }
  expect(settings.setTweak).toHaveBeenCalledWith('rightPanelWidth', 600)
})

// 0332 AC4″ (iii)(b)(c) · EP-30 ⑩: releasing at the stored width writes nothing, and neither does a
// host too narrow for the 320 minimum (Home lands at host − 240 = 260).
it('AC4″ (iii) an unchanged or too narrow width is not written', () => {
  dom.render(createElement(RightPanelFrame))
  const keydown = (key: string): void =>
    dom.act(() => {
      ;(dom.query('[role="separator"]')!.props.onKeyDown as (event: object) => void)({
        key,
        preventDefault: vi.fn()
      })
    })
  // A pointer press released where it started keeps the stored 520.
  const win = new EventTarget()
  dom.act(() => {
    ;(dom.query('[role="separator"]')!.props.onPointerDown as (event: object) => void)({
      currentTarget: {
        ownerDocument: {
          defaultView: win,
          body: { append: vi.fn() },
          createElement: () => ({ setAttribute: vi.fn(), remove: vi.fn() })
        },
        setPointerCapture: vi.fn(),
        releasePointerCapture: vi.fn(),
        hasPointerCapture: () => true
      },
      isPrimary: true,
      button: 0,
      clientX: 680,
      pointerId: 1,
      preventDefault: vi.fn()
    })
  })
  dom.act(() => {
    win.dispatchEvent(Object.assign(new Event('pointerup'), { pointerId: 1, clientX: 680 }))
  })
  expect(dom.query('[data-right-panel-frame]')!.props.style).toMatchObject({ width: 520 })
  expect(settings.setTweak).not.toHaveBeenCalledWith('rightPanelWidth', expect.anything())
  keydown('ArrowLeft')
  expect(settings.setTweak).toHaveBeenLastCalledWith('rightPanelWidth', 540)
  settings.setTweak.mockClear()
  dom.unmount()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  dom = installFakeDom({
    innerWidth: 1280,
    innerHeight: 800,
    layout: (node) =>
      node.getAttribute('data-side-pane-host') !== null
        ? { rect: { left: 0, top: 0, width: 500, height: 800 } }
        : undefined
  })
  dom.render(createElement('div', { 'data-side-pane-host': '' }, createElement(RightPanelFrame)))
  expect(dom.query('[role="separator"]')!.props['aria-valuemax']).toBe(260)
  keydown('Home')
  expect(settings.setTweak).not.toHaveBeenCalled()
})

// 0332 AC3″ · EP-4‴ ⑦′ ①~④ — 같은 활성 키의 초안에서 하네스만 바뀌어도 프레임이 스택을 다시 세운다.
it('AC3″ E9 a same-key harness change rebuilds the open frame', () => {
  vi.spyOn(settingsApi, 'set').mockResolvedValue({} as Awaited<ReturnType<typeof settingsApi.set>>)
  seed({ sessionId: null, backend: 'claude', agentKind: 'code' })
  dom.render(createElement(RightPanelFrame))
  panelActions.tile('plan')
  panelActions.navigate({ kind: 'detail', selection: { id: 'subagent', selectedId: 'child' } })
  dom.act(() => {})
  expect(stack().map((layer) => layer.kind)).toEqual(['tile', 'detail'])
  expect(screens).toContain('claude:detail:subagent')
  screens.length = 0
  dom.act(() => {
    chatActions.setModel(null, null, null, 'opencode', { explicitHarness: true })
  })
  // 교체 전 렌더도 Claude 스택을 OpenCode 화면으로 그리지 않는다(⑦′ ④ `current`).
  expect(screens).not.toContain('opencode:detail:subagent')
  expect(screens.at(-1)).toBe('opencode:plan')
  expect(session().backend).toBe('opencode')
  expect(useRightPanelStore.getState().session).toMatchObject({ backend: 'opencode' })
  expect(stack()).toMatchObject([{ kind: 'tile', id: 'plan' }])
  expect(dom.query('[data-right-panel-frame]')!.props['aria-hidden']).toBe(false)
})

// 0332 AC3″ E11 · VP-03″ — 같은 키에서 종류만 바뀌어도 프레임이 세션 교체를 다시 부른다.
it('AC3″ E11 a same-key kind change rebuilds the open frame', () => {
  vi.spyOn(settingsApi, 'set').mockResolvedValue({} as Awaited<ReturnType<typeof settingsApi.set>>)
  seed({ sessionId: null, backend: 'claude', agentKind: 'work' })
  dom.render(createElement(RightPanelFrame))
  panelActions.tile('task')
  panelActions.navigate({ kind: 'taskDetail', id: 'task', task: 'id' })
  dom.act(() => {})
  expect(stack().map((layer) => layer.kind)).toEqual(['tile', 'taskDetail'])
  const detail = screens.at(-1)!
  expect(detail).toBe('claude:task:id')
  screens.length = 0
  dom.act(() => {
    chatActions.setAgentKind('code')
  })
  // 교체 전 렌더도 Work 스택을 Code 화면으로 그리지 않는다(⑦′ ④ `current`의 종류 항).
  expect(screens).not.toContain(detail)
  expect(screens.at(-1)).toBe('claude:plan')
  expect(session().agentKind).toBe('code')
  expect(useRightPanelStore.getState().session).toMatchObject({ kind: 'code', backend: 'claude' })
  expect(stack()).toMatchObject([{ kind: 'tile', id: 'plan' }])
  expect(useRightPanelStore.getState().memory).toMatchObject({ work: 'task' })
})

// 0332 AC34 · EP-28 ④⑤ — 프레임이 닫기 초점 쌍을 실제 초점으로 옮긴다.
it('AC34 closing returns focus to the root origin', () => {
  const tree = (withA: boolean): ReturnType<typeof createElement> =>
    createElement(
      'div',
      null,
      withA ? createElement('button', { key: 'a', 'data-origin': 'a' }, 'A') : null,
      createElement('button', { key: 'b', 'data-origin': 'b' }, 'B'),
      createElement(RightPanelFrame, { key: 'frame' })
    )
  dom.render(tree(true))
  const a = dom.query('[data-origin="a"]')!
  const b = dom.query('[data-origin="b"]')!
  const open = (): void =>
    dom.act(() => {
      panelActions.switchSession(
        { key: original.activeKey, kind: 'code', backend: 'claude' },
        false
      )
      panelActions.tile('plan', false, a as unknown as HTMLElement)
      panelActions.tile('diff', false, b as unknown as HTMLElement)
    })
  open()
  dom.act(() => panelActions.close())
  expect(dom.activeElement).toBe(a)
  open()
  // 뿌리 층 원점이 떨어져 나가면 맨 위 층 원점으로 간다.
  dom.render(tree(false))
  expect(a.isConnected).toBe(false)
  dom.act(() => panelActions.close())
  expect(dom.activeElement).toBe(b)
})

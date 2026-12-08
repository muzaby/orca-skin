import { afterEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import {
  applyBackgroundEvent,
  backgroundKey,
  countedBackgroundTaskIds,
  emptyBackgroundState,
  type BackgroundEvent,
  type BackgroundSessionState
} from '../../../../../../../shared/background-task'
import {
  BACKGROUND_FLOWS,
  backgroundGeneration,
  type BackgroundFlowName
} from '../../../../../../../shared/contract-background-events.testfixture'
import { backgroundTaskDisplay, projectBackgroundPanel } from '../../../lib/canonicalBackground'
import {
  dismissCompletedBackgroundItems,
  useBackgroundStore,
  type BackgroundPanelState
} from '../../../store/backgroundStore'
import { useChatStore } from '../../../store/chatStore'
import { CanonicalBackgroundContent } from './CanonicalBackgroundContent'

function renderState(state: BackgroundSessionState, panel?: BackgroundPanelState): string {
  const initial = useChatStore.getInitialState()
  const session = initial.sessions[initial.activeKey].session
  const priorId = session.sessionId
  const priorMessages = session.messages
  const backgrounds = useBackgroundStore.getInitialState()
  const priorViews = backgrounds.sessions
  const priorPanels = backgrounds.panels
  session.sessionId = 's'
  session.messages = []
  backgrounds.sessions = { s: { state, loading: false } }
  backgrounds.panels = panel ? { s: panel } : {}
  try {
    return renderToStaticMarkup(createElement(CanonicalBackgroundContent))
  } finally {
    session.sessionId = priorId
    session.messages = priorMessages
    backgrounds.sessions = priorViews
    backgrounds.panels = priorPanels
  }
}

// 에이전트 매퍼가 낸 이벤트 표본을 순서대로 적용한다(생산은 background.contract.test 가 본다). 시계는 단계마다 표본의 값이다.
function replayFlow(name: BackgroundFlowName): {
  state: BackgroundSessionState
  clock: MockInstance<typeof Date.now>
} {
  const clock = vi.spyOn(Date, 'now')
  let state = emptyBackgroundState()
  for (const step of BACKGROUND_FLOWS[name].steps) {
    clock.mockReturnValue(step.now)
    for (const event of step.events as BackgroundEvent[]) state = applyBackgroundEvent(state, event)
    if (step.spark) assertSpark(state)
  }
  return { state, clock }
}

function assertSpark(state: BackgroundSessionState): void {
  const actual = projectBackgroundPanel(state)
    .tasks.filter((task) => !backgroundTaskDisplay(state, task).settled)
    .map((task) => task.taskId)
    .sort()
  const counted = countedBackgroundTaskIds(state).sort()
  expect(actual).toEqual(counted)
  const $ = load(renderState(state))
  expect(
    $('[data-background-group="running"] [data-background-task]')
      .map((_, card) => $(card).attr('data-background-task'))
      .get()
      .sort()
  ).toEqual(counted)
}

function clearCompleted(state: BackgroundSessionState): BackgroundPanelState {
  const before = JSON.stringify(state)
  useBackgroundStore.setState({ sessions: { s: { state, loading: false } }, panels: {} })
  dismissCompletedBackgroundItems('s')
  expect(useBackgroundStore.getState().sessions.s.state).toBe(state)
  expect(JSON.stringify(state)).toBe(before)
  return useBackgroundStore.getState().panels.s
}

afterEach(() => {
  vi.restoreAllMocks()
  useBackgroundStore.setState(useBackgroundStore.getInitialState(), true)
})

describe('0249 ΔV2 actual provider → Spark → background panel', () => {
  it('settles a live-excluded task in the completed group without inventing terminal evidence', () => {
    const { state, clock } = replayFlow('excluded')
    const key = backgroundKey(backgroundGeneration(0), 'a')
    const task = state.tasks[key]
    expect(task.status).toBe('running')
    expect(task.terminalEvidence).toEqual([])
    expect(task.liveMembership).toBe('excluded')
    expect(backgroundTaskDisplay(state, task)).toEqual({
      status: 'unconfirmed',
      settled: true,
      endedAt: task.lastSeenAt
    })
    assertSpark(state)
    const $ = load(renderState(state))
    const card = $('[data-background-group="completed"] [data-background-task="a"]')
    expect(card).toHaveLength(1)
    expect(card.text()).toContain('종료 확인 불가')
    expect(card.text()).toContain('6s')
    expect(card.text()).not.toContain('프로세스 종료')
    expect(card.find('button[aria-label="중단"]')).toHaveLength(0)
    clock.mockReturnValue(99000)
    expect(load(renderState(state))('[data-background-task="a"]').text()).toContain('6s')
    const panel = clearCompleted(state)
    expect(panel.dismissedTasks).toContain(key)
    expect(panel.dismissedTasks).not.toContain(backgroundKey(backgroundGeneration(0), 'b'))
    const cleared = load(renderState(state, panel))
    expect(cleared('[data-background-task="a"]')).toHaveLength(0)
    expect(cleared('[data-background-task="b"]')).toHaveLength(1)
  })

  it.each(['completed', 'failed', 'stopped'] as const)(
    'replaces unconfirmed with a later real %s notification in the same completed group',
    (status) => {
      const before = replayFlow('excluded').state
      const name = `excluded${status[0].toUpperCase()}${status.slice(1)}` as BackgroundFlowName
      const { state } = replayFlow(name)
      const key = backgroundKey(backgroundGeneration(0), 'a')
      expect(before.tasks[key].status).toBe('running')
      expect(state.tasks[key].status).toBe(status)
      expect(backgroundTaskDisplay(state, state.tasks[key]).status).toBe(status)
      assertSpark(state)
      const $ = load(renderState(state))
      expect($('[data-background-group="completed"] [data-background-task="a"]')).toHaveLength(1)
      expect($('[data-background-task="a"]').text()).not.toContain('종료 확인 불가')
    }
  )

  it('settles an old-generation remote task after a new provider live snapshot', () => {
    const { state } = replayFlow('remoteTask')
    const key = backgroundKey(backgroundGeneration(0), 'remote-task')
    expect(state.tasks[key].status).toBe('running')
    expect(state.tasks[key].terminalEvidence).toEqual([])
    assertSpark(state)
    const $ = load(renderState(state))
    const card = $('[data-background-group="completed"] [data-background-task="remote-task"]')
    expect(card).toHaveLength(1)
    expect(card.text()).toContain('종료 확인 불가')
    expect(card.text()).toContain('6s')
    expect(card.find('button[aria-label="중단"]')).toHaveLength(0)
    expect(load(renderState(state, clearCompleted(state)))('[data-background-task]')).toHaveLength(
      0
    )
  })

  it('settles and clears an old-generation remote call without fabricating a task', () => {
    const { state } = replayFlow('remoteCall')
    expect(Object.keys(state.tasks)).toEqual([])
    const $ = load(renderState(state))
    expect($('[data-background-group="running"]')).toHaveLength(0)
    const card = $('[data-background-group="completed"] [data-background-call="remote-call"]')
    expect(card).toHaveLength(1)
    expect(card.text()).toContain('종료 확인 불가')
    expect(load(renderState(state, clearCompleted(state)))('[data-background-call]')).toHaveLength(
      0
    )
  })
})

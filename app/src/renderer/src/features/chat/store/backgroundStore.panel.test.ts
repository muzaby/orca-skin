import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyBackgroundEvent,
  backgroundKey,
  emptyBackgroundState,
  type BackgroundFact,
  type BackgroundEventSource,
  type BackgroundSessionState
} from '../../../../../shared/background-task'
import { backgroundFactEvent } from '../../../../../shared/background-fact-event'
import { chatApi } from '../../../shared/api/ipc'
import { projectBackgroundPanel } from '../lib/canonicalBackground'
import {
  BACKGROUND_FLOWS,
  backgroundGeneration
} from '../../../../../shared/contract-background-events.testfixture'
import {
  dismissCompletedBackgroundItems,
  forgetBackgroundState,
  ingestBackgroundEvent,
  refreshBackgroundState,
  selectBackgroundItem,
  toggleBackgroundGroup,
  useBackgroundStore
} from './backgroundStore'

const source = (sequence: number, generation = 'g'): BackgroundEventSource => ({
  generation,
  sequence,
  receivedAt: sequence,
  replay: false
})
function doneCall(
  sessionId = 's',
  generation = 'g'
): Extract<BackgroundFact, { type: 'background.call' }> {
  return {
    type: 'background.call',
    sessionId,
    toolUseId: 'call',
    toolName: 'Agent',
    phase: 'returned',
    source: source(1, generation),
    patch: { status: 'completed', mode: 'background' }
  }
}
function seed(state: BackgroundSessionState, sessionId = 's'): void {
  useBackgroundStore.setState((store) => ({
    sessions: { ...store.sessions, [sessionId]: { state, loading: false } }
  }))
}
function visible(sessionId = 's'): ReturnType<typeof projectBackgroundPanel> {
  const store = useBackgroundStore.getState()
  const view = store.sessions[sessionId]
  return projectBackgroundPanel(view.state, view.selection, store.panels[sessionId])
}
afterEach(() => {
  useBackgroundStore.setState({ sessions: {}, panels: {} })
  vi.restoreAllMocks()
})

// 창 통지는 사실을 실은 세션 이벤트다(0363).
const ingest = (fact: BackgroundFact): void => ingestBackgroundEvent(backgroundFactEvent(fact))

describe('session background panel visibility', () => {
  it.each(['running', 'paused'])(
    'excludes a failed launch from dismissal and shows later background %s execution',
    (status) => {
      // 이벤트는 에이전트 매퍼가 낸 표본이다(생산은 background.contract.test 가 본다).
      const steps =
        BACKGROUND_FLOWS[status === 'running' ? 'workflowRunning' : 'workflowPaused'].steps
      let next = 0
      const emit = (): void => {
        for (const event of steps[next++].events as BackgroundFact[]) ingest(event)
      }
      seed(emptyBackgroundState())
      emit() // 워크플로 호출
      emit() // 시작 실패 — 작업 ID 만 받았다
      dismissCompletedBackgroundItems('s')
      expect(useBackgroundStore.getState().panels.s.dismissedCalls).toEqual([])
      expect(visible().calls).toHaveLength(0)
      expect(visible().tasks).toHaveLength(0)
      // Merely linking an ID does not establish that execution began.
      emit()
      expect(visible().tasks).toHaveLength(0)
      // task_started can omit status; the real SDK mapper supplies running.
      emit()
      if (status === 'paused') emit()
      expect(visible().tasks).toHaveLength(1)
      expect(visible().tasks[0].status).toBe(status)
      expect(
        useBackgroundStore.getState().sessions.s.state.calls[
          backgroundKey(backgroundGeneration(0), 'workflow')
        ].launchFailure
      ).toBeDefined()
      // Completion is now visible and can be dismissed after it actually ran.
      emit()
      expect(visible().tasks).toHaveLength(1)
      dismissCompletedBackgroundItems('s')
      expect(visible().tasks).toHaveLength(0)
    }
  )
  it('dismisses terminal call selection and follows its late task association across refresh', async () => {
    const state = applyBackgroundEvent(emptyBackgroundState(), doneCall())
    seed(state)
    selectBackgroundItem('s', { kind: 'call', key: backgroundKey('g', 'call') })
    dismissCompletedBackgroundItems('s')
    expect(useBackgroundStore.getState().sessions.s.selection).toBeUndefined()
    const event: BackgroundFact = {
      type: 'background.task',
      sessionId: 's',
      taskId: 'late',
      toolUseId: 'call',
      phase: 'notification',
      source: source(2),
      patch: { status: 'completed' }
    }
    ingest(event)
    const original = useBackgroundStore.getState().sessions.s.state
    expect(visible().tasks).toHaveLength(0)
    expect(visible().calls).toHaveLength(0)
    vi.spyOn(chatApi, 'backgroundState').mockResolvedValue(original)
    await refreshBackgroundState('s')
    expect(visible().tasks).toHaveLength(0)
    expect(useBackgroundStore.getState().sessions.s.state).toBe(original)
    expect(original.tasks[backgroundKey('g', 'late')]).toBeDefined()
  })
  it('follows a dismissed task when its invocation arrives late', () => {
    const state = applyBackgroundEvent(emptyBackgroundState(), {
      type: 'background.task',
      sessionId: 's',
      taskId: 'task',
      phase: 'notification',
      source: source(1),
      patch: { status: 'failed', isBackgrounded: true }
    })
    seed(state)
    dismissCompletedBackgroundItems('s')
    ingest({
      ...doneCall(),
      source: source(2),
      patch: { status: 'failed', taskId: 'task' }
    })
    expect(visible().tasks).toHaveLength(0)
    expect(visible().calls).toHaveLength(0)
  })
  it('preserves pending work, new completions, the same IDs in a new generation, and another session', () => {
    let state = applyBackgroundEvent(emptyBackgroundState(), doneCall())
    for (const [index, status] of ['unknown', 'paused', 'running'].entries())
      state = applyBackgroundEvent(state, {
        type: 'background.task',
        sessionId: 's',
        taskId: status,
        phase: 'updated',
        source: source(index + 2),
        patch: { status, isBackgrounded: true }
      })
    seed(state)
    seed(applyBackgroundEvent(emptyBackgroundState(), doneCall('other')), 'other')
    toggleBackgroundGroup('s', 'running')
    dismissCompletedBackgroundItems('s')
    expect(
      visible()
        .tasks.map((task) => task.taskId)
        .sort()
    ).toEqual(['paused', 'running', 'unknown'])
    expect(visible('other').calls).toHaveLength(1)
    expect(useBackgroundStore.getState().panels.other).toBeUndefined()
    ingest({ ...doneCall(), toolUseId: 'new', source: source(5) })
    ingest(doneCall('s', 'next'))
    expect(visible().calls.map((call) => [call.generation, call.toolUseId])).toEqual([
      ['g', 'new'],
      ['next', 'call']
    ])
    expect(useBackgroundStore.getState().panels.s.collapsed?.running).toBe(true)
    forgetBackgroundState('s')
    expect(useBackgroundStore.getState().panels.s).toBeUndefined()
    expect(visible('other').calls).toHaveLength(1)
  })
})

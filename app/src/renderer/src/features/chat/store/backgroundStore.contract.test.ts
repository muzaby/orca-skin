// 0341 background-events 계약 — 창(소비): 에이전트가 내는 백그라운드 이벤트(계약 표본)를 받으면 저장소가 표본대로 쌓고
// 패널이 그 작업을 보인다. 생산(매퍼)은 src/agent/adapters/claude/background.contract.test 가 본다.
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyBackgroundEvent,
  backgroundKey,
  emptyBackgroundState,
  type BackgroundFact
} from '../../../../../shared/background-task'
import { backgroundFactEvent } from '../../../../../shared/background-fact-event'
import {
  BACKGROUND_FLOWS,
  backgroundGeneration,
  type BackgroundFlowName
} from '../../../../../shared/contract-background-events.testfixture'
import { projectBackgroundPanel } from '../lib/canonicalBackground'
import { forgetBackgroundState, ingestBackgroundEvent, useBackgroundStore } from './backgroundStore'

afterEach(() => useBackgroundStore.setState({ sessions: {}, panels: {} }))

const names = Object.keys(BACKGROUND_FLOWS) as BackgroundFlowName[]
const eventsOf = (name: BackgroundFlowName): BackgroundFact[] =>
  BACKGROUND_FLOWS[name].steps.flatMap((step) => step.events as BackgroundFact[])
const visible = (): ReturnType<typeof projectBackgroundPanel> => {
  const view = useBackgroundStore.getState().sessions.s
  return projectBackgroundPanel(view.state, view.selection)
}

describe('백그라운드 이벤트 수신', () => {
  it.each(names)('흐름 %s 를 받으면 저장소 상태는 표본을 순서대로 적용한 상태다', (name) => {
    let expected = emptyBackgroundState()
    for (const event of eventsOf(name)) {
      ingestBackgroundEvent(backgroundFactEvent(event))
      expected = applyBackgroundEvent(expected, event)
    }
    expect(useBackgroundStore.getState().sessions.s.state).toEqual(expected)
  })

  it('사실을 싣지 않은 통지는 접지 않는다(0363)', () => {
    const [first] = eventsOf(names[0]!)
    ingestBackgroundEvent(backgroundFactEvent(first!))
    const before = useBackgroundStore.getState().sessions
    expect(() => ingestBackgroundEvent({ type: 'session.task', sessionId: 's' })).not.toThrow()
    expect(() =>
      ingestBackgroundEvent({ type: 'session.state', sessionId: 's', oo: {} })
    ).not.toThrow()
    expect(useBackgroundStore.getState().sessions).toBe(before)
  })

  it('사실은 그 세션 보기의 다른 칸(선택 · 로딩)을 지키고, 잊은 세션의 사실은 접지 않는다(0363)', () => {
    const [first, second] = eventsOf(names[0]!)
    ingestBackgroundEvent(backgroundFactEvent(first!))
    const selection = { kind: 'task', key: 'k' } as const
    useBackgroundStore.setState((store) => ({
      sessions: { ...store.sessions, s: { ...store.sessions.s, selection, loading: true } }
    }))
    ingestBackgroundEvent(backgroundFactEvent(second!))
    expect(useBackgroundStore.getState().sessions.s).toEqual(
      expect.objectContaining({ selection, loading: true })
    )
    // 잊은 세션은 다시 읽기 전까지 사실을 접지 않는다 — 다른 사례와 섞이지 않게 따로 둔 세션이다.
    forgetBackgroundState('gone')
    ingestBackgroundEvent(backgroundFactEvent({ ...first!, sessionId: 'gone' }))
    expect(useBackgroundStore.getState().sessions.gone).toBeUndefined()
  })

  it('작업 이벤트는 작업 목록에 남고 종료 알림이 상태를 바꾼다', () => {
    const key = backgroundKey(backgroundGeneration(0), 'never-started')
    const { steps } = BACKGROUND_FLOWS.workflowRunning
    const ingest = (from: number, to: number): void => {
      for (const step of steps.slice(from, to))
        for (const event of step.events as BackgroundFact[])
          ingestBackgroundEvent(backgroundFactEvent(event))
    }
    // 호출·시작 실패·연결·시작까지 — 시작 이벤트가 실제 실행의 근거다.
    ingest(0, 4)
    expect(useBackgroundStore.getState().sessions.s.state.tasks[key].status).toBe('running')
    expect(visible().tasks.map((task) => [task.taskId, task.status])).toEqual([
      ['never-started', 'running']
    ])
    ingest(4, steps.length)
    expect(useBackgroundStore.getState().sessions.s.state.tasks[key].status).toBe('completed')
  })

  it('실시간 목록에서 빠진 작업은 종료 근거 없이 저장소에 running 으로 남는다', () => {
    for (const event of eventsOf('excluded')) ingestBackgroundEvent(backgroundFactEvent(event))
    const tasks = useBackgroundStore.getState().sessions.s.state.tasks
    const a = tasks[backgroundKey(backgroundGeneration(0), 'a')]
    expect(a.status).toBe('running')
    expect(a.terminalEvidence).toEqual([])
    expect(a.liveMembership).toBe('excluded')
    expect(tasks[backgroundKey(backgroundGeneration(0), 'b')].liveMembership).not.toBe('excluded')
  })
})

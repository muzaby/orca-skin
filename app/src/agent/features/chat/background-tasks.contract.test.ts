// 0341 background-events 계약 — 에이전트 추적기(소비): 매퍼가 내는 이벤트(계약 표본)를 받으면 진행 중 작업 수가
// 공유 규칙이 센 수와 같다. 생산(매퍼)은 src/agent/adapters/claude/background.contract.test 가 본다.
import { describe, expect, it } from 'vitest'
import { countedBackgroundTaskIds, type BackgroundEvent } from '../../../shared/background-task'
import {
  BACKGROUND_FLOWS,
  type BackgroundFlowName
} from '../../../shared/contract-background-events.testfixture'
import { BackgroundTaskTracker } from './background-tasks'

const names = Object.keys(BACKGROUND_FLOWS) as BackgroundFlowName[]

describe('백그라운드 추적기 스파크', () => {
  it.each(names)('흐름 %s 의 스파크 단계마다 추적기 수는 공유 규칙이 센 수와 같다', (name) => {
    const tracker = new BackgroundTaskTracker()
    let sparks = 0
    for (const step of BACKGROUND_FLOWS[name].steps) {
      for (const event of step.events as BackgroundEvent[]) tracker.observe(event)
      if (!step.spark) continue
      sparks++
      expect(tracker.count('s')).toBe(countedBackgroundTaskIds(tracker.getState('s')).length)
    }
    expect(sparks).toBe(BACKGROUND_FLOWS[name].steps.filter((step) => step.spark).length)
  })

  it('실시간 목록에서 빠진 작업은 진행 중에서 빠지고 하나만 센다', () => {
    const tracker = new BackgroundTaskTracker()
    for (const step of BACKGROUND_FLOWS.excluded.steps)
      for (const event of step.events as BackgroundEvent[]) tracker.observe(event)
    expect(tracker.count('s')).toBe(1)
  })
})

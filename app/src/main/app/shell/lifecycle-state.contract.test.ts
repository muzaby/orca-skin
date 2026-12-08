// 수명 이벤트 계약 — 소비 측(셸). 에이전트 호스트의 `lifecycle-emitter.test.ts` 가 같은 표본의 이벤트를 그 순서로 보낸다.
// 여기서는 그 이벤트를 받는 동안 셸의 활성 턴 수가 0 을 지나지 않는지 본다.
import { expect, it } from 'vitest'
import { LIFECYCLE_SAMPLE } from '../../../node/shared/contract-lifecycle.testfixture'
import { LifecycleState } from './lifecycle-state'

it('keeps the active turn count above zero while a client turn is promoted to its session', () => {
  const state = new LifecycleState()
  const counts: number[] = []
  state.onChange(() => counts.push(state.activeTurnCount()))
  for (const event of LIFECYCLE_SAMPLE.promotion.events) state.apply({ ...event })
  expect(counts).toEqual(LIFECYCLE_SAMPLE.promotion.activeCounts)
  expect(state.activeTurnCount()).toBe(1)
})

// 0361 ST-02 · SD-01 — 셸이 수명 이벤트 이름으로 아는 턴·세션 상태(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 이름만 바뀌고 전이는 그대로다(D-002): `session.busy` 는 세션을 활성으로 두고 그 세션의 실패 표시를 지운다. `session.idle` 은
// 활성과 승인 대기를 지운다(모르는 세션이면 변화 없음). `approval.pending` 은 승인 대기를 더한다. `session.deleted` 는 그
// 세션의 활성·승인 대기·실패 표시를 모두 지운다(모르는 세션이면 변화 없음). `harness.exited` 는 활성·승인 대기를 지우고 실패로
// 둔다. 업데이트 재시작 게이트와 트레이 종료 판정이 이 상태를 본다.

import { describe, expect, it } from 'vitest'
import type { LifecycleEvent } from '../../../shared/host-protocol'
import { LifecycleState } from './lifecycle-state'

const ev = (type: LifecycleEvent['type'], sessionId: string): LifecycleEvent =>
  ({ type, sessionId }) as LifecycleEvent

function view(state: LifecycleState, sessionId: string): string {
  return [
    state.isActive(sessionId) ? 'active' : '',
    state.isAwaitingApproval(sessionId) ? 'approval' : '',
    state.hasFailed(sessionId) ? 'failed' : ''
  ]
    .filter(Boolean)
    .join('+')
}

describe('0361 ST-02 셸 수명 상태', () => {
  it('busy → 승인 대기 → idle 은 활성과 승인 대기를 열고 닫는다', () => {
    const state = new LifecycleState()
    let changes = 0
    state.onChange(() => (changes += 1))
    state.apply(ev('session.busy', 's1'))
    expect(view(state, 's1')).toBe('active')
    state.apply(ev('approval.pending', 's1'))
    expect(view(state, 's1')).toBe('active+approval')
    state.apply(ev('session.idle', 's1'))
    expect(view(state, 's1')).toBe('')
    expect(state.hasActiveTurns()).toBe(false)
    expect(changes).toBe(3)
    state.apply(ev('session.idle', 'unknown'))
    expect(changes).toBe(3)
  })

  it('승격 차례(새 busy → 옛 idle)에서 활성 수가 0 을 지나지 않는다', () => {
    const state = new LifecycleState()
    const counts: number[] = []
    state.onChange(() => counts.push(state.activeTurnCount()))
    state.apply(ev('session.busy', 'client:abc'))
    state.apply(ev('session.busy', 's9'))
    state.apply(ev('session.idle', 'client:abc'))
    expect(counts).toEqual([1, 2, 1])
  })

  it('harness.exited 는 실패로 두고 다음 busy 가 지운다 — session.deleted 는 그 세션을 잊는다', () => {
    const state = new LifecycleState()
    state.apply(ev('session.busy', 's1'))
    state.apply(ev('approval.pending', 's1'))
    state.apply(ev('harness.exited', 's1'))
    expect(view(state, 's1')).toBe('failed')
    state.apply(ev('session.busy', 's1'))
    expect(view(state, 's1')).toBe('active')
    state.apply(ev('harness.exited', 's1'))
    state.apply(ev('session.deleted', 's1'))
    expect(view(state, 's1')).toBe('')
    let changes = 0
    state.onChange(() => (changes += 1))
    state.apply(ev('session.deleted', 'unknown'))
    expect(changes).toBe(0)
  })
})

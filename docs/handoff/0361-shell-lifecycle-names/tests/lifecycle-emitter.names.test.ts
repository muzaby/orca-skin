// 0361 ST-01 · SD-01 — 에이전트 호스트가 셸에 알리는 수명 이벤트의 이름과 차례(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// lease 의미 그대로(D-002): lease 집합에 세션(확정 전에는 논리 키)이 들어오면 `session.busy`, 빠지면 `session.idle` 이다.
// 승격(같은 lease 가 세션 id 를 받음)은 새 식별자의 busy 가 옛 식별자의 idle 보다 먼저다(0341 계약 — 셸의 활성 수가 0 을
// 지나지 않는다). 승인 대기는 `approval.pending`, 세션 폐기는 `session.deleted`, 하네스 채널의 오류 종료는 `harness.exited` 다 —
// 세션이 정해지지 않은 승인·종료는 알리지 않는다. 모든 메시지는 셸과 같은 스키마를 지난다.

import { describe, expect, it } from 'vitest'
import { HostToShellSchema, type HostToShell } from '../../../shared/host-protocol'
import { createLifecycleEmitter, type LeaseIdentity } from './lifecycle-emitter'

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup() {
  let leases: LeaseIdentity[] = []
  const emitted: HostToShell[] = []
  const emitter = createLifecycleEmitter({
    leases: () => leases,
    emit: (message) => emitted.push(HostToShellSchema.parse(message))
  })
  return {
    emitter,
    set(next: LeaseIdentity[]): void {
      leases = next
      emitter.leasesChanged()
    },
    events: (): string[] =>
      emitted.flatMap((message) =>
        message.type === 'lifecycle' ? [`${message.event.type}:${message.event.sessionId}`] : []
      )
  }
}

describe('0361 ST-01 수명 이벤트 방출', () => {
  it('lease 가 생기면 session.busy, 사라지면 session.idle — 승격은 새 식별자의 busy 가 먼저다', () => {
    const h = setup()
    h.set([{ logicalKey: 'client:abc', sessionId: null }])
    h.set([{ logicalKey: 'client:abc', sessionId: 's9' }])
    h.set([{ logicalKey: 'client:abc', sessionId: 's9' }])
    h.set([])
    expect(h.events()).toEqual([
      'session.busy:client:abc',
      'session.busy:s9',
      'session.idle:client:abc',
      'session.idle:s9'
    ])
  })

  it('승인 대기 · 세션 폐기 · 하네스 오류 종료는 각자의 이름이고, 세션이 정해지지 않은 승인·종료는 알리지 않는다', () => {
    const h = setup()
    h.emitter.approvalPending('s1')
    h.emitter.approvalPending(null)
    h.emitter.approvalPending(undefined)
    h.emitter.sessionDeleted('s1')
    h.emitter.harnessExited('s2')
    h.emitter.harnessExited(null)
    expect(h.events()).toEqual(['approval.pending:s1', 'session.deleted:s1', 'harness.exited:s2'])
  })
})

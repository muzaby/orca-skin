// 수명 이벤트 계약 표본(0341) — 에이전트 호스트가 셸에 보내는 턴 수명 이벤트의 모양과 순서. 아무것도 import 하지 않는다.
// 에이전트 쪽은 임시 식별자의 턴이 세션으로 승격될 때 이 순서로 보내는지, 셸 쪽은 이 순서로 받아도 활성 턴 수가
// 0 을 지나지 않는지(업데이트 재시작 게이트·트레이 종료 판정이 오판하지 않는지) 본다.

export const LIFECYCLE_SAMPLE = {
  // 임시 식별자(client:abc)로 시작한 턴이 세션(s9)으로 승격될 때 — 새 식별자의 시작이 옛 식별자의 종료보다 먼저다.
  promotion: {
    leases: [
      { logicalKey: 'client:abc', sessionId: null },
      { logicalKey: 'session:s9', sessionId: 's9' }
    ],
    events: [
      { type: 'session.busy', sessionId: 'client:abc' },
      { type: 'session.busy', sessionId: 's9' },
      { type: 'session.idle', sessionId: 'client:abc' }
    ],
    // 셸이 이 순서로 받을 때마다 본 활성 턴 수.
    activeCounts: [1, 2, 1]
  }
} as const

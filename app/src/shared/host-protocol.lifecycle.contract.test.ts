// 0361 IT-01 · AR-01 — 셸 수명 이벤트 이름(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 에이전트 호스트 → 셸 수명 이벤트는 다섯 가지다 — `session.busy` · `session.idle` · `approval.pending` · `session.deleted` ·
// `harness.exited`(H5 3단계 · 사용자 결정 2026-12-15). 옛 이름 `turn.started` · `turn.ended` · `session.ended` 는 받지 않는다 —
// 두 호스트와 셸은 한 빌드로 나가므로 옛 이름 호환을 두지 않는다(D-003). 셸과 호스트는 이 스키마로 검증한다.

import { describe, expect, it } from 'vitest'
import { HostToShellSchema, LifecycleEventSchema } from './host-protocol'

const NAMES = [
  'session.busy',
  'session.idle',
  'approval.pending',
  'session.deleted',
  'harness.exited'
] as const
const RETIRED = ['turn.started', 'turn.ended', 'session.ended'] as const

describe('0361 IT-01 셸 수명 이벤트 이름', () => {
  it('수명 이벤트는 정확히 다섯 이름이고 각각 세션 id 와 함께 받는다', () => {
    const accepted = LifecycleEventSchema.options.map((option) => option.shape.type.value).sort()
    expect(accepted).toEqual([...NAMES].sort())
    for (const type of NAMES)
      expect(LifecycleEventSchema.parse({ type, sessionId: 's1' })).toEqual({
        type,
        sessionId: 's1'
      })
  })

  it('옛 이름과 빈 세션 id 는 받지 않는다', () => {
    for (const type of RETIRED)
      expect(LifecycleEventSchema.safeParse({ type, sessionId: 's1' }).success).toBe(false)
    for (const type of NAMES)
      expect(LifecycleEventSchema.safeParse({ type, sessionId: '' }).success).toBe(false)
  })

  it('호스트 → 셸 수명 메시지는 새 이름만 싣는다', () => {
    const message = (type: string): unknown => ({
      type: 'lifecycle',
      event: { type, sessionId: 's1' }
    })
    for (const type of NAMES) expect(HostToShellSchema.safeParse(message(type)).success).toBe(true)
    for (const type of RETIRED)
      expect(HostToShellSchema.safeParse(message(type)).success).toBe(false)
  })
})

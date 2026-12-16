// 0360 ST-02 · SD-02 — 수명 기계는 running 구간마다 구간 id 를 정해 ACP 확장으로 싣는다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 구간 = 채널 세션의 idle → running … → idle. 수명 기계가 idle 에서 running 으로 들어갈 때 새 구간 id 를 정하고, 그 running 과
// 구간을 닫는 idle(끝 사유)에 같은 id 를 `_meta["com.orcinus-orca/segment"]` 로 싣는다(D-006 · ADR-019 확장 규칙). 승인 대기
// 왕복(requires_action ↔ running)과 백그라운드 목록 갱신은 구간을 바꾸지 않는다 — 실으면 같은 id 다. 구간 id 는 다른 ACP 값을
// 바꾸지 않는다(_meta 의 다른 키는 그대로).

import { describe, expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { createAcpLifecycle } from './acp-lifecycle'

const SEGMENT = 'com.orcinus-orca/segment'
type Update = Record<string, unknown> & { _meta?: Record<string, unknown> }

function harness(): { updates: Update[]; life: ReturnType<typeof createAcpLifecycle> } {
  const updates: Update[] = []
  const life = createAcpLifecycle(
    {
      update: (n: AcpUpdateSessionNotification) => updates.push(structuredClone(n.update) as Update)
    },
    's1'
  )
  return { updates, life }
}

const states = (updates: Update[]): Update[] =>
  updates.filter((u) => u.sessionUpdate === 'state_update')
const segmentOf = (update: Update): unknown => update._meta?.[SEGMENT]

describe('0360 ST-02 구간 id', () => {
  it('running 과 그 구간을 닫는 idle 이 같은 새 id 를 싣고, 다음 구간은 다른 id 다', () => {
    const { updates, life } = harness()
    life.apply({ kind: 'running' })
    life.apply({ kind: 'ended', stopReason: 'end_turn' })
    life.apply({ kind: 'running' })
    life.apply({ kind: 'ended', stopReason: 'cancelled' })

    const seen = states(updates)
    expect(seen.map((u) => [u.state, u.stopReason ?? null])).toEqual([
      ['running', null],
      ['idle', 'end_turn'],
      ['running', null],
      ['idle', 'cancelled']
    ])
    const [open1, close1, open2, close2] = seen.map(segmentOf)
    expect(typeof open1).toBe('string')
    expect((open1 as string).length).toBeGreaterThan(0)
    expect(close1).toBe(open1)
    expect(typeof open2).toBe('string')
    expect(open2).not.toBe(open1)
    expect(close2).toBe(open2)
  })

  it('승인 대기 왕복과 백그라운드 목록 갱신은 구간을 바꾸지 않는다', () => {
    const { updates, life } = harness()
    life.apply({ kind: 'running' })
    life.apply({ kind: 'blocked', key: 'request:1' })
    life.apply({ kind: 'unblocked', key: 'request:1' })
    life.apply({ kind: 'background', work: [{ type: 'terminal', terminalId: 'bash-1' }] })
    life.apply({ kind: 'ended', stopReason: 'end_turn' })

    const seen = states(updates)
    const open = segmentOf(seen[0]!)
    expect(typeof open).toBe('string')
    for (const update of seen) {
      const id = segmentOf(update)
      if (id !== undefined) expect(id).toBe(open)
    }
    expect(segmentOf(seen.at(-1)!)).toBe(open)
    expect(seen.at(-1)).toMatchObject({ state: 'idle', stopReason: 'end_turn' })
  })

  it('실패로 끝난 구간도 같은 id 로 닫히고 오류 값은 그대로다', () => {
    const { updates, life } = harness()
    life.apply({ kind: 'running' })
    life.apply({ kind: 'ended', stopReason: 'error', error: { code: -32603, message: '실패' } })
    const [open, close] = states(updates)
    expect(typeof segmentOf(open!)).toBe('string')
    expect(segmentOf(close!)).toBe(segmentOf(open!))
    expect(close).toMatchObject({
      state: 'idle',
      stopReason: 'error',
      error: { code: -32603, message: '실패' }
    })
  })
})

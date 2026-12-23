// 0356 ST-01 · SD-01 — 수명 기계의 백그라운드 목록(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 채널 세션의 백그라운드 목록(ACP `state_update.background`, ADR-024)은 전체 목록이다. 처음 알리기 전에는 상태 갱신이
// 목록을 싣지 않는다(not reported). 목록이 바뀌면 지금 상태를 그 목록과 함께 다시 알리고(상태 전이가 아니다 — idle 이면
// 끝 사유 없이), 그 뒤 모든 `state_update` 가 지금 목록을 싣는다. 같은 목록은 다시 알리지 않는다. 세션을 정하기 전의
// 목록도 다른 갱신처럼 모았다가 정할 때 차례대로 보낸다.

import { describe, expect, it } from 'vitest'
import type { AcpBackgroundWork, AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { createAcpLifecycle } from './acp-lifecycle'

// 0366 S-12 정정(설계 턴): 수명 기계 출력의 타입은 그 인자에서 얻는다 — 포트 타입 이름에 기대지 않는다.
type AcpOutput = Parameters<typeof createAcpLifecycle>[0]

// 0360 S-12 정정(설계 턴): 수명 기계가 running 구간마다 구간 id 를 상태 갱신의 `_meta["com.orcinus-orca/segment"]` 로 싣는다
// (0360 D-006). 그 키의 뜻은 0360 ST-02(`acp-lifecycle.segment.test.ts`)가 보고, 이 시험은 기록할 때 그 키만 떼고 그대로 판정한다.
function withoutSegment<T extends { update: object }>(note: T): T {
  const meta = (note.update as { _meta?: Record<string, unknown> })._meta
  if (!meta || !('com.orcinus-orca/segment' in meta)) return note
  const rest = { ...meta }
  delete rest['com.orcinus-orca/segment']
  const update: Record<string, unknown> = { ...note.update }
  if (Object.keys(rest).length > 0) update._meta = rest
  else delete update._meta
  return { ...note, update } as T
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function capture() {
  const notes: AcpUpdateSessionNotification[] = []
  const client: AcpOutput = {
    update: (notification) =>
      notes.push(withoutSegment(notification) as AcpUpdateSessionNotification)
  }
  return { notes, client, states: () => notes.map((note) => note.update) }
}

const terminal: AcpBackgroundWork = { type: 'terminal', terminalId: 'b1' }
const child: AcpBackgroundWork = { type: 'subagent', sessionId: 'subagent:toolu_9' }

describe('0356 ST-01 수명 기계의 백그라운드 목록', () => {
  it('목록을 알리기 전 상태 갱신은 background 를 싣지 않는다', () => {
    const c = capture()
    const lifecycle = createAcpLifecycle(c.client, 's1')
    lifecycle.apply({ kind: 'running' })
    lifecycle.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(c.states()).toEqual([
      { sessionUpdate: 'state_update', state: 'running' },
      { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    ])
  })

  it('목록이 바뀌면 지금 상태를 다시 알리고, 그 뒤 모든 상태 갱신이 지금 목록을 싣는다', () => {
    const c = capture()
    const lifecycle = createAcpLifecycle(c.client, 's1')
    lifecycle.apply({ kind: 'running' })
    lifecycle.apply({ kind: 'background', work: [terminal] })
    lifecycle.apply({ kind: 'blocked', key: 'k' })
    lifecycle.apply({ kind: 'unblocked', key: 'k' })
    lifecycle.apply({ kind: 'background', work: [terminal, child] })
    lifecycle.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(c.states()).toEqual([
      { sessionUpdate: 'state_update', state: 'running' },
      { sessionUpdate: 'state_update', state: 'running', background: [terminal] },
      { sessionUpdate: 'state_update', state: 'requires_action', background: [terminal] },
      { sessionUpdate: 'state_update', state: 'running', background: [terminal] },
      { sessionUpdate: 'state_update', state: 'running', background: [terminal, child] },
      {
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'end_turn',
        background: [terminal, child]
      }
    ])
  })

  it('쉬는 동안의 목록 변화는 끝 사유 없는 idle 로 다시 알리고, 같은 목록은 다시 알리지 않는다 · 빈 목록도 목록이다', () => {
    const c = capture()
    const lifecycle = createAcpLifecycle(c.client, 's1')
    lifecycle.apply({ kind: 'background', work: [terminal] })
    lifecycle.apply({ kind: 'background', work: [terminal] })
    lifecycle.apply({ kind: 'background', work: [] })
    lifecycle.apply({ kind: 'running' })
    expect(c.states()).toEqual([
      { sessionUpdate: 'state_update', state: 'idle', background: [terminal] },
      { sessionUpdate: 'state_update', state: 'idle', background: [] },
      { sessionUpdate: 'state_update', state: 'running', background: [] }
    ])
  })

  it('세션을 정하기 전의 목록은 모았다가 정할 때 차례대로 보낸다', () => {
    const c = capture()
    const lifecycle = createAcpLifecycle(c.client)
    lifecycle.apply({ kind: 'running' })
    lifecycle.apply({ kind: 'background', work: [terminal] })
    expect(c.notes).toEqual([])
    lifecycle.bind('s1')
    expect(c.notes).toEqual([
      { sessionId: 's1', update: { sessionUpdate: 'state_update', state: 'running' } },
      {
        sessionId: 's1',
        update: { sessionUpdate: 'state_update', state: 'running', background: [terminal] }
      }
    ])
  })
})

// 0347 ST-01 · SD-01 — ACP v2 수명 기계(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 어댑터가 넣는 신호(삽입 · running · 승인 대기 · 끝 · cancel · 닫기)마다 client 가 받는 `session/update`
// 와 prompt 삽입 응답을 본다. 규칙은 ACP v2 prompt lifecycle 을 따른다(plan §5 상태표 · ADR-017).
//
// ΔV1: prompt 응답은 `settle` 로 한 차례 돌린 뒤 상태로 본다 — 수명 기계는 신호를 넣는 순간 응답을 풀거나
// 거부하므로, 그 뒤에도 pending 이면 결함이다. 직접 await 하면 응답을 영영 두는 변이가 시험 시간 초과까지
// 기다려 게이트 예산을 넘는다(r1 — 6변이 425초).

import { describe, expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { createAcpLifecycle } from './acp-lifecycle'
import { ACP_ORIGIN_META, AcpPortError, type AcpClientPort } from './acp-port'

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
  const updates: AcpUpdateSessionNotification[] = []
  const client: AcpClientPort = {
    update: (notification) => updates.push(withoutSegment(notification))
  }
  return { updates, client }
}

type Settled<T> =
  { status: 'resolved'; value: T } | { status: 'rejected'; reason: unknown } | { status: 'pending' }

// 대기 중인 마이크로태스크를 다 돌린 뒤(setImmediate) promise 의 상태를 낸다.
async function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
  const done = promise.then(
    (value): Settled<T> => ({ status: 'resolved', value }),
    (reason: unknown): Settled<T> => ({ status: 'rejected', reason })
  )
  const pending = new Promise<Settled<T>>((resolve) =>
    setImmediate(() => resolve({ status: 'pending' }))
  )
  return Promise.race([done, pending])
}

const running = (sessionId: string): AcpUpdateSessionNotification => ({
  sessionId,
  update: { sessionUpdate: 'state_update', state: 'running' }
})
const blocked = (sessionId: string): AcpUpdateSessionNotification => ({
  sessionId,
  update: { sessionUpdate: 'state_update', state: 'requires_action' }
})
const idle = (
  sessionId: string,
  stopReason: 'end_turn' | 'cancelled' | 'max_tokens'
): AcpUpdateSessionNotification => ({
  sessionId,
  update: { sessionUpdate: 'state_update', state: 'idle', stopReason }
})

describe('0347 ST-01 ACP 수명 기계', () => {
  it('구간 하나 — running · user_message · idle 을 한 번씩 내고, 같은 신호는 다시 내지 않는다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.apply({ kind: 'running' })
    life.apply({ kind: 'running' })
    life.apply({
      kind: 'inserted',
      messageId: 'm1',
      content: [{ type: 'text', text: 'hi' }]
    })
    life.apply({
      kind: 'inserted',
      messageId: 'm1',
      content: [{ type: 'text', text: 'hi' }]
    })
    expect(life.state).toBe('running')
    life.apply({ kind: 'ended', stopReason: 'end_turn' })
    life.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(life.state).toBe('idle')
    expect(updates).toEqual([
      running('s1'),
      {
        sessionId: 's1',
        update: {
          sessionUpdate: 'user_message',
          messageId: 'm1',
          content: [{ type: 'text', text: 'hi' }]
        }
      },
      idle('s1', 'end_turn')
    ])
  })

  it('idle 에서 끝 신호는 아무것도 내지 않고, 삽입은 idle 에서도 낸다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.apply({
      kind: 'ended',
      stopReason: 'error',
      error: { code: -32603, message: 'x' }
    })
    life.apply({ kind: 'inserted', messageId: 'm0' })
    expect(updates).toEqual([
      {
        sessionId: 's1',
        update: { sessionUpdate: 'user_message', messageId: 'm0' }
      }
    ])
  })

  it('prompt 응답은 그 messageId 의 user_message 를 낸 뒤에 풀리고, 이미 삽입된 id 는 바로 풀린다', async () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    let seenAtResolve: string[] | undefined
    const waiting = life.inserted('m2').then((response) => {
      seenAtResolve = updates.map((n) => n.update.sessionUpdate)
      return response
    })
    life.apply({ kind: 'running' })
    expect(await settle(waiting)).toEqual({ status: 'pending' })
    expect(seenAtResolve).toBeUndefined()
    life.apply({ kind: 'inserted', messageId: 'm2' })
    expect(await settle(waiting)).toEqual({ status: 'resolved', value: { messageId: 'm2' } })
    expect(seenAtResolve).toEqual(['state_update', 'user_message'])
    expect(await settle(life.inserted('m2'))).toEqual({
      status: 'resolved',
      value: { messageId: 'm2' }
    })
  })

  it('승인 대기 — 첫 대기에 requires_action, 마지막 해소에 running. 모르는 해소와 대기 중 running 은 무시한다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.apply({ kind: 'running' })
    life.apply({ kind: 'blocked', key: 'k1' })
    life.apply({ kind: 'blocked', key: 'k2' })
    life.apply({ kind: 'running' })
    expect(life.state).toBe('requires_action')
    life.apply({ kind: 'unblocked', key: 'k1' })
    life.apply({ kind: 'unblocked', key: 'zz' })
    expect(life.state).toBe('requires_action')
    life.apply({ kind: 'unblocked', key: 'k2' })
    expect(life.state).toBe('running')
    life.apply({ kind: 'blocked', key: 'k3' })
    life.apply({ kind: 'ended', stopReason: 'end_turn' })
    life.apply({ kind: 'unblocked', key: 'k3' })
    expect(updates).toEqual([
      running('s1'),
      blocked('s1'),
      running('s1'),
      blocked('s1'),
      idle('s1', 'end_turn')
    ])
  })

  it('idle 에서 온 승인 대기는 running 을 먼저 낸다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.apply({ kind: 'blocked', key: 'k1' })
    expect(updates).toEqual([running('s1'), blocked('s1')])
  })

  it('cancel 요청 뒤의 끝은 오류여도 cancelled 이고, 다음 구간은 다시 제 이유로 끝난다. idle 의 cancel 은 흔적이 없다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.cancelRequested()
    life.apply({ kind: 'running' })
    life.apply({ kind: 'ended', stopReason: 'max_tokens' })
    life.apply({ kind: 'running' })
    life.cancelRequested()
    life.apply({
      kind: 'ended',
      stopReason: 'error',
      error: { code: -32603, message: 'aborted' }
    })
    life.apply({ kind: 'running' })
    life.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(updates).toEqual([
      running('s1'),
      idle('s1', 'max_tokens'),
      running('s1'),
      idle('s1', 'cancelled'),
      running('s1'),
      idle('s1', 'end_turn')
    ])
  })

  it('error 끝만 오류 객체를 싣는다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.apply({ kind: 'running' })
    life.apply({
      kind: 'ended',
      stopReason: 'error',
      error: { code: -32603, message: 'boom' }
    })
    expect(updates.at(-1)).toEqual({
      sessionId: 's1',
      update: {
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'error',
        error: { code: -32603, message: 'boom' }
      }
    })
  })

  it('세션 id 를 정하기 전 갱신은 모았다가 정할 때 순서대로 보내고, 바뀐 id 는 뒤 갱신부터 쓴다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client)
    life.apply({ kind: 'running' })
    life.apply({ kind: 'inserted', messageId: 'm1' })
    expect(updates).toEqual([])
    life.bind('s9')
    life.apply({ kind: 'ended', stopReason: 'end_turn' })
    life.bind('s10')
    life.apply({ kind: 'running' })
    expect(updates).toEqual([
      running('s9'),
      {
        sessionId: 's9',
        update: { sessionUpdate: 'user_message', messageId: 'm1' }
      },
      idle('s9', 'end_turn'),
      running('s10')
    ])
  })

  it('하네스 입력의 출처는 user_message 의 _meta 에 com.orcinus-orca/origin 으로 싣는다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.apply({
      kind: 'inserted',
      messageId: 'r1',
      content: [{ type: 'text', text: 'wake' }],
      origin: { kind: 'scheduled', format: 'plain' }
    })
    expect(ACP_ORIGIN_META).toBe('com.orcinus-orca/origin')
    expect(updates).toEqual([
      {
        sessionId: 's1',
        update: {
          sessionUpdate: 'user_message',
          messageId: 'r1',
          content: [{ type: 'text', text: 'wake' }],
          _meta: {
            'com.orcinus-orca/origin': { kind: 'scheduled', format: 'plain' }
          }
        }
      }
    ])
  })

  it('닫기 — 진행 중이면 idle(cancelled), 기다리던 prompt 는 -32800 으로 거부하고 뒤 신호는 버린다', async () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client, 's1')
    life.apply({ kind: 'running' })
    const waiting = life.inserted('m5')
    life.close()
    life.close()
    life.apply({ kind: 'running' })
    life.apply({ kind: 'inserted', messageId: 'm5' })
    const rejected = await settle(waiting)
    expect(rejected.status).toBe('rejected')
    const reason = (rejected as { reason: unknown }).reason
    expect(reason).toBeInstanceOf(AcpPortError)
    expect((reason as AcpPortError).error.code).toBe(-32800)
    const late = await settle(life.inserted('m6'))
    expect(late.status).toBe('rejected')
    expect(((late as { reason: unknown }).reason as AcpPortError).error.code).toBe(-32800)
    expect(updates).toEqual([running('s1'), idle('s1', 'cancelled')])
  })

  it('세션 id 없이 닫히면 모은 갱신을 보내지 않는다', () => {
    const { updates, client } = capture()
    const life = createAcpLifecycle(client)
    life.apply({ kind: 'running' })
    life.close()
    life.bind('s1')
    expect(updates).toEqual([])
  })

  it('client 가 던져도 수명 기계는 계속 간다', () => {
    let calls = 0
    const life = createAcpLifecycle(
      {
        update: () => {
          calls += 1
          throw new Error('client failed')
        }
      },
      's1'
    )
    expect(() => {
      life.apply({ kind: 'running' })
      life.apply({ kind: 'ended', stopReason: 'end_turn' })
    }).not.toThrow()
    expect(calls).toBe(2)
    expect(life.state).toBe('idle')
  })
})

// 0362 ST-01 — 수명 기계의 실패 운반. 분류된 실패는 받은 차례대로 idle `state_update` 하나에 하나씩 실린다:
// 실행 중이면 그 구간을 닫는 idle(끝 사유 그대로)이 첫째를, 나머지와 idle 에서 받은 실패는 끝 사유 없이 다시 알린 idle 이 싣는다.
import { describe, expect, it } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { createAcpLifecycle } from './acp-lifecycle'

// 0366 S-12 정정(설계 턴): 수명 기계 출력의 타입은 그 인자에서 얻는다 — 포트 타입 이름에 기대지 않는다.
type AcpOutput = Parameters<typeof createAcpLifecycle>[0]

type Sent = { sessionId: string; update: Record<string, unknown> }

function recorder(): { sent: Sent[]; client: AcpOutput } {
  const sent: Sent[] = []
  return {
    sent,
    client: {
      update: ({ sessionId, update }: { sessionId: string; update: AcpSessionUpdate }) => {
        sent.push({ sessionId, update: update as unknown as Record<string, unknown> })
      }
    }
  }
}

const idles = (sent: Sent[]): Sent[] =>
  sent.filter(({ update }) => update.sessionUpdate === 'state_update' && update.state === 'idle')
const meta = (update: Record<string, unknown>): Record<string, unknown> =>
  (update._meta as Record<string, unknown> | undefined) ?? {}
const errorOf = (update: Record<string, unknown>): unknown => meta(update)['com.orcinus-orca/error']
const failureOf = (update: Record<string, unknown>): unknown =>
  meta(update)['com.orcinus-orca/failure']
const segmentOf = (update: Record<string, unknown>): unknown =>
  meta(update)['com.orcinus-orca/segment']

const auth = {
  category: 'auth_error' as const,
  message: '인증 만료',
  retryable: false,
  provider: 'opencode' as const
}
const stream = { category: 'stream_error' as const, message: '흐름 끊김', retryable: true }

describe('0362 ST-01 수명 기계 — 분류된 실패는 idle 하나에 하나씩 실린다', () => {
  it('실행 중 실패 뒤 끝 — 닫는 idle 이 끝 사유 그대로 분류와 소유를 싣는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'failed', error: auth, responseInputIds: ['u1'], nativeMessageId: 'n1' })
    expect(idles(r.sent)).toHaveLength(0)
    lc.apply({ kind: 'ended', stopReason: 'max_turn_requests' })
    const [closing, ...rest] = idles(r.sent)
    expect(rest).toHaveLength(0)
    expect(closing!.sessionId).toBe('s1')
    expect(closing!.update.stopReason).toBe('max_turn_requests')
    expect(segmentOf(closing!.update)).toBeDefined()
    expect(errorOf(closing!.update)).toEqual(auth)
    expect(failureOf(closing!.update)).toEqual({ responseInputIds: ['u1'], nativeMessageId: 'n1' })
  })

  it('실패가 둘이면 — 닫는 idle 이 첫째를, 끝 사유 없는 idle 이 둘째를 받은 차례로 싣는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'failed', error: auth, nativeMessageId: 'n1' })
    lc.apply({ kind: 'failed', error: stream })
    lc.apply({
      kind: 'ended',
      stopReason: 'error',
      error: { code: -32603, message: '흐름 끊김' }
    })
    const all = idles(r.sent)
    expect(all).toHaveLength(2)
    expect(all[0]!.update.stopReason).toBe('error')
    expect(errorOf(all[0]!.update)).toEqual(auth)
    expect(failureOf(all[0]!.update)).toEqual({ nativeMessageId: 'n1' })
    expect(Object.hasOwn(all[1]!.update, 'stopReason')).toBe(false)
    expect(Object.hasOwn(all[1]!.update, 'error')).toBe(false)
    expect(segmentOf(all[1]!.update)).toBeUndefined()
    expect(errorOf(all[1]!.update)).toEqual(stream)
    expect(failureOf(all[1]!.update)).toBeUndefined()
  })

  it('idle 에서 받은 실패 — 끝 사유 · error 없는 idle 을 곧바로 다시 알리고 구간을 열지 않는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'failed', error: stream, responseInputIds: ['u2'] })
    const [again, ...rest] = idles(r.sent)
    expect(rest).toHaveLength(0)
    expect(Object.hasOwn(again!.update, 'stopReason')).toBe(false)
    expect(Object.hasOwn(again!.update, 'error')).toBe(false)
    expect(segmentOf(again!.update)).toBeUndefined()
    expect(errorOf(again!.update)).toEqual(stream)
    expect(failureOf(again!.update)).toEqual({ responseInputIds: ['u2'] })
    expect(lc.state).toBe('idle')
  })

  it('묶기 전 실패 — 묶을 때 그 세션 id 로 같은 차례에 보낸다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client)
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'failed', error: auth })
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(r.sent).toHaveLength(0)
    lc.bind('s9')
    const [closing] = idles(r.sent)
    expect(closing!.sessionId).toBe('s9')
    expect(closing!.update.stopReason).toBe('end_turn')
    expect(errorOf(closing!.update)).toEqual(auth)
  })

  it('닫으면 — 실행 중에 받은 실패를 끝(cancelled) idle 이 싣는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'failed', error: stream })
    lc.close()
    const [closing, ...rest] = idles(r.sent)
    expect(rest).toHaveLength(0)
    expect(closing!.update.stopReason).toBe('cancelled')
    expect(errorOf(closing!.update)).toEqual(stream)
  })

  it('실패가 없는 끝과 다음 구간은 분류를 싣지 않는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'failed', error: auth })
    lc.apply({ kind: 'ended', stopReason: 'refusal' })
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    const all = idles(r.sent)
    expect(all.map(({ update }) => update.stopReason)).toEqual(['end_turn', 'refusal', 'end_turn'])
    expect(all.map(({ update }) => errorOf(update))).toEqual([undefined, auth, undefined])
    expect(all.map(({ update }) => failureOf(update))).toEqual([undefined, undefined, undefined])
  })
})

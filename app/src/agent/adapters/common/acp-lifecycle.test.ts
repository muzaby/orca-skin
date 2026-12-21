import { describe, expect, it } from 'vitest'
import { OO_OUTPUT_CAPTURED_UPDATE, OO_SCHEDULES_UPDATE } from './acp-extensions'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { ACP_REQUEST_CANCELLED, AcpPortError, type AcpClientPort } from './acp-port'
import { createAcpLifecycle } from './acp-lifecycle'

type Settled<T> =
  { status: 'resolved'; value: T } | { status: 'rejected'; reason: unknown } | { status: 'pending' }

// 대기 중인 마이크로태스크를 다 돌린 뒤(setImmediate) promise 의 상태를 낸다 — 멈춘 응답이 시험 시간을 잡아먹지 않게 한다.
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

function recorder(): { updates: AcpSessionUpdate[]; ids: string[]; client: AcpClientPort } {
  const updates: AcpSessionUpdate[] = []
  const ids: string[] = []
  return {
    updates,
    ids,
    client: {
      update: ({ sessionId, update }: { sessionId: string; update: AcpSessionUpdate }) => {
        ids.push(sessionId)
        const meta = (update as { _meta?: Record<string, unknown> })._meta
        if (meta && 'com.orcinus-orca/segment' in meta) {
          const rest = { ...meta }
          delete rest['com.orcinus-orca/segment']
          const cleaned = { ...update } as Record<string, unknown>
          if (Object.keys(rest).length > 0) cleaned._meta = rest
          else delete cleaned._meta
          updates.push(cleaned as AcpSessionUpdate)
        } else {
          updates.push(update)
        }
      }
    }
  }
}

const states = (updates: AcpSessionUpdate[]): string[] =>
  updates.flatMap((u) => (u.sessionUpdate === 'state_update' ? [u.state] : []))

describe('수명 기계 — 상태표의 칸', () => {
  it('같은 messageId 의 삽입은 한 번만 보내고 두 번째는 응답만 푼다', async () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'inserted', messageId: 'm1' })
    lc.apply({ kind: 'inserted', messageId: 'm1' })
    expect(r.updates.filter((u) => u.sessionUpdate === 'user_message')).toHaveLength(1)
    expect(await settle(lc.inserted('m1'))).toEqual({
      status: 'resolved',
      value: { messageId: 'm1' }
    })
  })

  it('삽입 뒤 다른 id 를 기다리면 그 id 의 삽입 때 풀린다', async () => {
    const lc = createAcpLifecycle({ update: () => undefined }, 's1')
    const waiting = lc.inserted('m2')
    lc.apply({ kind: 'inserted', messageId: 'm1' })
    let done = false
    void waiting.then(() => (done = true))
    await Promise.resolve()
    expect(done).toBe(false)
    lc.apply({ kind: 'inserted', messageId: 'm2' })
    expect(await settle(waiting)).toEqual({ status: 'resolved', value: { messageId: 'm2' } })
  })

  it('같은 messageId 를 기다리는 prompt 둘은 같은 삽입에서 함께 풀린다', async () => {
    const lc = createAcpLifecycle({ update: () => undefined }, 's1')
    const a = lc.inserted('m1')
    const b = lc.inserted('m1')
    lc.apply({ kind: 'inserted', messageId: 'm1' })
    expect(await settle(Promise.all([a, b]))).toEqual({
      status: 'resolved',
      value: [{ messageId: 'm1' }, { messageId: 'm1' }]
    })
  })

  it('bind 빈 문자열은 무시하고, 세션 id 를 정하기 전 갱신은 정할 때 순서대로 보낸다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client)
    lc.bind('')
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(r.updates).toEqual([])
    lc.bind('s9')
    expect(states(r.updates)).toEqual(['running', 'idle'])
    expect(r.ids).toEqual(['s9', 's9'])
  })

  it('bind 빈 문자열은 이미 정한 id 를 바꾸지 않는다 — 뒤 갱신은 그 id 로 간다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.bind('')
    lc.apply({ kind: 'running' })
    expect(r.ids).toEqual(['s1'])
    expect(states(r.updates)).toEqual(['running'])
  })

  it('세션 id 가 바뀌면 뒤 갱신부터 새 id 다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    lc.bind('s2')
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(r.ids).toEqual(['s1', 's2'])
  })

  it('requires_action 에서 끝나면 대기 목록을 비운다 — 뒤의 해소는 무시한다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'blocked', key: 'k1' })
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'unblocked', key: 'k1' })
    expect(states(r.updates)).toEqual(['running', 'requires_action', 'idle', 'running'])
    expect(lc.state).toBe('running')
  })

  it('하나의 승인이 풀리기 전 두 번째 대기가 들어오면 requires_action 을 다시 내지 않는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'blocked', key: 'a' })
    lc.apply({ kind: 'blocked', key: 'b' })
    lc.apply({ kind: 'unblocked', key: 'a' })
    expect(states(r.updates)).toEqual(['running', 'requires_action'])
    lc.apply({ kind: 'unblocked', key: 'b' })
    expect(states(r.updates)).toEqual(['running', 'requires_action', 'running'])
  })

  it('모르는 키의 해소는 상태를 바꾸지 않는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'blocked', key: 'a' })
    lc.apply({ kind: 'unblocked', key: 'zzz' })
    expect(lc.state).toBe('requires_action')
  })

  it('idle 에서 끝은 아무것도 내지 않는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(r.updates).toEqual([])
  })

  it('error 끝만 오류 객체를 싣는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'ended', stopReason: 'error', error: { code: -32603, message: 'x' } })
    expect(r.updates.at(-1)).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'error',
      error: { code: -32603, message: 'x' }
    })
  })

  it('세션 id 없는 상태에서 끝나면 대기 갱신은 버리고 닫기도 던지지 않는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client)
    lc.apply({ kind: 'running' })
    lc.close()
    expect(r.updates).toEqual([])
  })

  it('닫히면 삽입을 기다리던 prompt 는 -32800 으로 거부하고, 이후 신호는 버린다', async () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    const waiting = lc.inserted('m1')
    lc.close()
    const outcome = await settle(waiting)
    expect(outcome.status).toBe('rejected')
    const error = outcome.status === 'rejected' ? outcome.reason : undefined
    expect(error).toBeInstanceOf(AcpPortError)
    expect((error as AcpPortError).error.code).toBe(ACP_REQUEST_CANCELLED)
    expect(r.updates.at(-1)).toEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'cancelled'
    })
    const before = r.updates.length
    lc.apply({ kind: 'inserted', messageId: 'm9' })
    lc.apply({ kind: 'running' })
    expect(r.updates).toHaveLength(before)
    const late = await settle(lc.inserted('m1'))
    expect(late.status === 'rejected' && late.reason).toBeInstanceOf(AcpPortError)
  })
})

describe('cancel 요청', () => {
  it('진행 중 cancel 뒤의 끝은 오류여도 cancelled 이고 오류 객체가 없다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    lc.cancelRequested()
    lc.apply({ kind: 'ended', stopReason: 'error', error: { code: -32603, message: 'abort' } })
    expect(r.updates.at(-1)).toEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'cancelled'
    })
  })

  it('idle 에서 온 cancel 은 흔적을 남기지 않는다 — 다음 구간은 end_turn', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.cancelRequested()
    lc.apply({ kind: 'running' })
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(r.updates.at(-1)).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'end_turn'
    })
  })

  it('client 가 던져도 채널 신호는 계속 간다', () => {
    const lc = createAcpLifecycle(
      {
        update: () => {
          throw new Error('client 고장')
        }
      },
      's1'
    )
    expect(() => {
      lc.apply({ kind: 'running' })
      lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    }).not.toThrow()
    expect(lc.state).toBe('idle')
  })
})

describe('update · extension · 하위 세션 (표 C3 · VP-03)', () => {
  it('바인딩 전 update 와 하위 세션 update 는 bind 뒤에 보류 순서대로 나간다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client)
    lc.apply({
      kind: 'update',
      update: {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'm1',
        content: { type: 'text', text: 'hi' }
      }
    })
    lc.apply({
      kind: 'update',
      session: 'subagent:t1',
      update: {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'm2',
        content: { type: 'text', text: 'child' }
      }
    })
    expect(r.updates).toHaveLength(0)

    lc.bind('s-main')
    expect(r.ids).toStrictEqual(['s-main', 'subagent:t1'])
    expect(r.updates.map((u) => u.sessionUpdate)).toStrictEqual([
      'agent_message_chunk',
      'agent_message_chunk'
    ])
  })

  it('확장 갱신은 extension 으로만 가고 바인딩 전이면 bind 까지 보류한다', () => {
    const updates: AcpSessionUpdate[] = []
    const extensions: { sessionId: string; kind: string }[] = []
    const client: AcpClientPort = {
      update: (n) => updates.push(n.update),
      extension: (n) => extensions.push({ sessionId: n.sessionId, kind: n.update.sessionUpdate })
    }
    const lc = createAcpLifecycle(client)

    lc.apply({
      kind: 'update',
      update: { sessionUpdate: OO_SCHEDULES_UPDATE, schedules: [] }
    })
    expect(extensions).toHaveLength(0)

    lc.bind('s1')
    lc.apply({
      kind: 'update',
      session: 'subagent:t1',
      update: { sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE, toolCallId: 't1' }
    })

    expect(updates).toHaveLength(0)
    expect(extensions).toStrictEqual([
      { sessionId: 's1', kind: OO_SCHEDULES_UPDATE },
      { sessionId: 'subagent:t1', kind: OO_OUTPUT_CAPTURED_UPDATE }
    ])
  })

  it('client.extension 이 없거나 던져도 수명 기계는 던지지 않는다', () => {
    const noExt = createAcpLifecycle({ update: () => {} }, 's1')
    expect(() =>
      noExt.apply({ kind: 'update', update: { sessionUpdate: OO_SCHEDULES_UPDATE, schedules: [] } })
    ).not.toThrow()

    const throwing = createAcpLifecycle(
      {
        update: () => {},
        extension: () => {
          throw new Error('extension 실패')
        }
      },
      's1'
    )
    expect(() =>
      throwing.apply({
        kind: 'update',
        update: { sessionUpdate: OO_SCHEDULES_UPDATE, schedules: [] }
      })
    ).not.toThrow()
    expect(throwing.state).toBe('idle')
  })
})

describe('request — 사용자 응답 요청 수명(0355 표 U2)', () => {
  it('세션을 정하기 전 요청은 정해진 뒤 그 sessionId 로 보낸다', async () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client)
    const received: string[] = []
    const pending = lc.request(undefined, async (sid) => {
      received.push(sid)
      return 'ok'
    })
    expect(await settle(pending)).toEqual({ status: 'pending' })
    expect(received).toEqual([])
    lc.bind('s-late')
    expect(await settle(pending)).toEqual({ status: 'resolved', value: 'ok' })
    expect(received).toEqual(['s-late'])
    expect(states(r.updates)).toEqual(['running', 'requires_action', 'running'])
  })

  it('닫힌 뒤 요청과 세션 정하기 전 닫힘은 모두 -32800 으로 거부한다', async () => {
    const lc = createAcpLifecycle({ update: () => {} })
    const waiting = lc.request(undefined, async () => 'never')
    lc.close()
    const first = await settle(waiting)
    expect(first.status).toBe('rejected')
    expect(first.status === 'rejected' && first.reason).toBeInstanceOf(AcpPortError)
    expect(first.status === 'rejected' && (first.reason as AcpPortError).error.code).toBe(
      ACP_REQUEST_CANCELLED
    )

    const afterClose = await settle(lc.request(undefined, async () => 'never'))
    expect(afterClose.status).toBe('rejected')
    expect(afterClose.status === 'rejected' && afterClose.reason).toBeInstanceOf(AcpPortError)
  })

  it('채널 요청은 requires_action → 응답 뒤 running 이고, 하위 세션 요청은 상태를 바꾸지 않는다', async () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })

    // 하위 세션 요청은 상태 변화 없음
    let subSessionSeen = ''
    await lc.request('subagent:tu-1', async (sid) => {
      subSessionSeen = sid
      expect(lc.state).toBe('running')
      return 'sub-ok'
    })
    expect(subSessionSeen).toBe('subagent:tu-1')
    expect(states(r.updates)).toEqual(['running'])

    // 채널 요청은 requires_action → running
    let resolveReq!: () => void
    const mainReq = lc.request(undefined, async (sid) => {
      expect(sid).toBe('s1')
      expect(lc.state).toBe('requires_action')
      await new Promise<void>((resolve) => {
        resolveReq = resolve
      })
      return 'main-ok'
    })
    await Promise.resolve()
    expect(lc.state).toBe('requires_action')
    resolveReq()
    expect(await mainReq).toBe('main-ok')
    expect(lc.state).toBe('running')
    expect(states(r.updates)).toEqual(['running', 'requires_action', 'running'])
  })

  it('겹친 채널 요청 둘은 둘 다 풀릴 때까지 requires_action 을 유지한다', async () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })

    let resolve1!: () => void
    let resolve2!: () => void
    const req1 = lc.request(
      undefined,
      () => new Promise<string>((res) => (resolve1 = () => res('1')))
    )
    const req2 = lc.request(
      undefined,
      () => new Promise<string>((res) => (resolve2 = () => res('2')))
    )
    await Promise.resolve()
    expect(lc.state).toBe('requires_action')

    resolve1()
    expect(await req1).toBe('1')
    expect(lc.state).toBe('requires_action')

    resolve2()
    expect(await req2).toBe('2')
    expect(lc.state).toBe('running')
    expect(states(r.updates)).toEqual(['running', 'requires_action', 'running'])
  })
})

describe('background 목록 (표 U2)', () => {
  it('목록을 받기 전 상태 갱신은 background 가 없고, 받은 뒤 모든 enter·end·cancelled 에 싣는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    lc.apply({ kind: 'running' })
    expect(r.updates[0]).toStrictEqual({ sessionUpdate: 'state_update', state: 'running' })

    const work = [{ type: 'terminal' as const, terminalId: 'b1' }]
    lc.apply({ kind: 'background', work })
    expect(r.updates[1]).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'running',
      background: work
    })

    // enter(requires_action) · enter(running) · end(idle 사유) 모두 목록을 싣는다
    lc.apply({ kind: 'blocked', key: 'k1' })
    expect(r.updates[2]).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'requires_action',
      background: work
    })
    lc.apply({ kind: 'unblocked', key: 'k1' })
    expect(r.updates[3]).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'running',
      background: work
    })
    lc.apply({ kind: 'ended', stopReason: 'end_turn' })
    expect(r.updates[4]).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'end_turn',
      background: work
    })

    // 다시 시작 후 close(cancelled 끝)에도 목록을 싣는다
    lc.apply({ kind: 'running' })
    expect(r.updates[5]).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'running',
      background: work
    })
    lc.close()
    expect(r.updates[6]).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'cancelled',
      background: work
    })

    // 닫힌 뒤 background 신호는 무시한다
    const before = r.updates.length
    lc.apply({ kind: 'background', work: [] })
    expect(r.updates).toHaveLength(before)
  })

  it('같은 목록은 다시 알리지 않고, 바뀐 목록은 지금 상태로 다시 알린다(idle 이면 끝 사유 없음)', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    const work = [{ type: 'terminal' as const, terminalId: 'b1' }]

    // idle 상태에서 목록 수신 → idle(stopReason 없음)
    lc.apply({ kind: 'background', work })
    expect(r.updates).toStrictEqual([
      { sessionUpdate: 'state_update', state: 'idle', background: work }
    ])

    // 같은 목록(새 배열 참조) → 다시 알리지 않는다
    lc.apply({ kind: 'background', work: [{ type: 'terminal', terminalId: 'b1' }] })
    expect(r.updates).toHaveLength(1)

    // 빈 목록으로 변경 → 지금 상태(idle, stopReason 없음) 다시 알림
    lc.apply({ kind: 'background', work: [] })
    expect(r.updates).toHaveLength(2)
    expect(r.updates[1]).toStrictEqual({
      sessionUpdate: 'state_update',
      state: 'idle',
      background: []
    })
  })
})

describe('failed 소유 키 (0362 §10 C4)', () => {
  it('소유 없음·빈 입력 id 는 error 만 싣고, native id 만 있으면 failure 에 그 키만 싣는다', () => {
    const r = recorder()
    const lc = createAcpLifecycle(r.client, 's1')
    const error = { category: 'stream_error' as const, message: 'boom', retryable: false }

    lc.apply({ kind: 'failed', error })
    lc.apply({ kind: 'failed', error, responseInputIds: [] })
    lc.apply({ kind: 'failed', error, nativeMessageId: 'n1' })

    expect(r.updates).toStrictEqual([
      {
        sessionUpdate: 'state_update',
        state: 'idle',
        _meta: { 'com.orcinus-orca/error': error }
      },
      {
        sessionUpdate: 'state_update',
        state: 'idle',
        _meta: { 'com.orcinus-orca/error': error }
      },
      {
        sessionUpdate: 'state_update',
        state: 'idle',
        _meta: {
          'com.orcinus-orca/error': error,
          'com.orcinus-orca/failure': { nativeMessageId: 'n1' }
        }
      }
    ])
  })
})

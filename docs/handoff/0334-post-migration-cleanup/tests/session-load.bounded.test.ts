// 0334 ΔV3 보호 시험 IT-S1 — 창 전송층은 갱신을 언제나 번호·세대가 있는 최신 페이지로 요청한다(D6 · AC4).
// 구 전체 본문 load·조각 수신은 없다. 페이지 취소는 그 세션의 진행 중 페이지만 끊고 갱신은 두지 않는다(AC11).
import { describe, expect, it } from 'vitest'
import { SESSION_LOAD_CANCELLED } from '../../../../../shared/data-host'
import {
  createSessionLoadClient,
  type SessionLoadClient,
  type SessionLoadClientDeps
} from './session-load'

type Call = { channel: string; payload: Record<string, unknown> }

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}

function harness(reply: (call: Call) => unknown): {
  client: SessionLoadClient
  invoked: Call[]
  sent: Call[]
} {
  const invoked: Call[] = []
  const sent: Call[] = []
  const deps: SessionLoadClientDeps = {
    invoke: async (channel, payload) => {
      const call = { channel, payload: payload as Record<string, unknown> }
      invoked.push(call)
      return reply(call)
    },
    send: (channel, payload) => {
      sent.push({ channel, payload: payload as Record<string, unknown> })
    },
    channels: { refresh: 'ch:refresh', cancel: 'ch:cancel', page: 'ch:page' }
  }
  return { client: createSessionLoadClient(deps), invoked, sent }
}

type PageSession = { id: string; messages: Array<{ id: string }>; history: { generation: string } }

const session = (id: string): PageSession => ({
  id,
  messages: [{ id: `${id}-m1` }],
  history: { generation: 'g1' }
})

describe('창 전송층 — 갱신은 최신 페이지 하나', () => {
  it('공개 표면은 최신·페이지·갱신·취소 넷이고 전체 본문 load가 없다', () => {
    const { client } = harness(() => null)
    expect(Object.keys(client).sort()).toEqual(['cancelLoad', 'loadLatest', 'page', 'refresh'])
  })

  it('앞선 페이지 요청이 없는 첫 갱신도 번호와 같은 세대를 싣는다', async () => {
    const { client, invoked } = harness(({ payload }) => ({
      status: 'updated',
      session: session(String(payload.sessionId))
    }))
    const result = await client.refresh('A')
    expect(invoked).toHaveLength(1)
    expect(invoked[0].channel).toBe('ch:refresh')
    const { sessionId, requestId, openGeneration } = invoked[0].payload
    expect(sessionId).toBe('A')
    expect(typeof requestId).toBe('number')
    expect(openGeneration).toBe(requestId)
    expect(result).toEqual({ status: 'updated', session: session('A') })
  })

  it('갱신마다 새 번호를 쓰고 세대는 그 번호와 같다', async () => {
    const { client, invoked } = harness(() => ({ status: 'unchanged' }))
    await client.refresh('A')
    await client.refresh('B')
    const [first, second] = invoked.map((call) => call.payload)
    expect(first.requestId).not.toBe(second.requestId)
    expect(first.openGeneration).toBe(first.requestId)
    expect(second.openGeneration).toBe(second.requestId)
    expect(second.sessionId).toBe('B')
  })

  it('바뀌지 않음·실행 중·없음·확인 불가 응답은 상태와 메시지를 그대로 돌려준다', async () => {
    const replies = [
      { status: 'unchanged' },
      { status: 'busy' },
      { status: 'missing', message: '목록에서 제거된 대화입니다.' },
      { status: 'unavailable', message: '원본 대화를 확인할 수 없습니다.' }
    ]
    let next = 0
    const { client } = harness(() => replies[next++])
    for (const expected of replies) expect(await client.refresh('A')).toEqual(expected)
  })

  it('취소는 그 세션의 진행 중 페이지만 끊고 같은 세션의 갱신은 응답대로 끝난다', async () => {
    const page = deferred<unknown>()
    const refresh = deferred<unknown>()
    const other = deferred<unknown>()
    const { client, invoked, sent } = harness(({ channel, payload }) =>
      channel === 'ch:refresh'
        ? refresh.promise
        : payload.sessionId === 'A'
          ? page.promise
          : other.promise
    )
    const pageA = client.page({ kind: 'latest', sessionId: 'A', openGeneration: 1 })
    const pageB = client.page({ kind: 'latest', sessionId: 'B', openGeneration: 2 })
    const refreshA = client.refresh('A')
    const pageRequestA = invoked.find(
      (call) => call.channel === 'ch:page' && call.payload.sessionId === 'A'
    )
    client.cancelLoad('A')
    expect(sent).toEqual([
      { channel: 'ch:cancel', payload: { requestId: pageRequestA?.payload.requestId } }
    ])
    page.resolve({
      status: 'cancelled',
      sessionId: 'A',
      requestId: pageRequestA?.payload.requestId,
      openGeneration: 1
    })
    await expect(pageA).rejects.toThrow(SESSION_LOAD_CANCELLED)
    refresh.resolve({ status: 'updated', session: session('A') })
    await expect(refreshA).resolves.toEqual({ status: 'updated', session: session('A') })
    other.resolve({ status: 'missing', sessionId: 'B', requestId: -1, openGeneration: 2 })
    await expect(pageB).rejects.toThrow('Mismatched history reply')
  })
})

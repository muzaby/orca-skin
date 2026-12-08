// 0334 ΔV3 보호 시험 IT-S2 — 데이터 호스트의 세션 갱신은 번호·세대가 있는 요청만 받아 최신 페이지 하나로 답한다
// (D6 · AC4). 번호·세대가 없으면 원본을 읽지 않고 거부한다 — 전체 본문으로 조용히 답하지 않는다. 구 전체 load·조각
// 채널은 등록·채널 표 어디에도 없고, 페이지 취소는 창마다 따로 듣는다(AC11).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANNEL_OWNER, channelOwner } from '../../../shared/channel-owner'
import { CHANNELS } from '../../../shared/ipc'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import {
  invokeChannel,
  registeredChannels,
  sendChannel
} from '../../../node/infra/ipc/test-transport.testfixture'
import { registerSessionLoadHandlers, type SessionLoadHooks } from './session-load'

const pages = vi.hoisted(() => ({ calls: [] as unknown[][], status: 'ok' as string }))
vi.mock('../../features/history/history-page', () => ({
  readHistoryPage: (...args: unknown[]) => {
    pages.calls.push(args)
    const req = args[1] as { sessionId: string; requestId: number; openGeneration: number }
    return pages.status === 'ok'
      ? {
          status: 'ok',
          sessionId: req.sessionId,
          requestId: req.requestId,
          openGeneration: req.openGeneration,
          session: {
            id: req.sessionId,
            messages: [{ id: 'page-m1' }],
            history: { generation: args[2] }
          }
        }
      : {
          status: pages.status,
          sessionId: req.sessionId,
          requestId: req.requestId,
          openGeneration: req.openGeneration
        }
  }
}))

const OLD_LOAD = 'oo:session:load'
const OLD_CHUNK = 'oo:session:load-chunk'
const READY = {
  status: 'ready',
  snapshot: { sessionId: 'A', sourceKey: 's', revision: 'r', messages: [] }
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}

function setup(hooks: Partial<SessionLoadHooks> = {}): { refreshed: string[]; prepared: string[] } {
  const refreshed: string[] = []
  const prepared: string[] = []
  const historyIndex = {
    prepare: async (id: string) => {
      prepared.push(id)
      return id === 'gone' ? undefined : { generation: `gen-${id}`, prepared: { id } }
    }
  }
  registerSessionLoadHandlers({ db: {}, getCwd: () => '/work' } as never, {
    refreshHistory: async (id: string) => {
      refreshed.push(id)
      return READY as never
    },
    historyIndex: historyIndex as never,
    ...hooks
  })
  return { refreshed, prepared }
}

beforeEach(() => {
  pages.calls = []
  pages.status = 'ok'
})

describe('세션 갱신 — 번호·세대가 있는 최신 페이지', () => {
  it('등록되는 세션 채널은 페이지·갱신·페이지 취소뿐이다', () => {
    setup()
    const session = registeredChannels().filter((channel) => channel.startsWith('oo:session:'))
    expect(session.sort()).toEqual(
      [CHANNELS.sessionHistoryPage, CHANNELS.sessionLoadCancel, CHANNELS.sessionRefresh].sort()
    )
  })

  it('채널 표에 구 전체 load·조각이 없고 남은 세 채널은 데이터 호스트 소유다', () => {
    const values = Object.values(CHANNELS) as string[]
    expect(values).not.toContain(OLD_LOAD)
    expect(values).not.toContain(OLD_CHUNK)
    expect(Object.keys(CHANNEL_OWNER)).not.toContain('sessionLoad')
    expect(Object.keys(CHANNEL_OWNER)).not.toContain('sessionLoadChunk')
    for (const channel of [
      CHANNELS.sessionHistoryPage,
      CHANNELS.sessionRefresh,
      CHANNELS.sessionLoadCancel
    ])
      expect(channelOwner(channel)).toBe('data')
  })

  it.each([
    ['번호·세대 없음', { sessionId: 'A' }],
    ['세대 없음', { sessionId: 'A', requestId: 4 }],
    ['번호 없음', { sessionId: 'A', openGeneration: 4 }]
  ])('%s — 원본을 읽지 않고 요청 오류로 답한다', async (_name, request) => {
    const { refreshed, prepared } = setup()
    expect(await invokeChannel(CHANNELS.sessionRefresh, request)).toEqual({
      status: 'unavailable',
      message: '대화 갱신 요청이 올바르지 않습니다.'
    })
    expect(refreshed).toEqual([])
    expect(prepared).toEqual([])
    expect(pages.calls).toEqual([])
  })

  it('번호·세대가 있으면 원본 동기화 뒤 그 번호의 최신 페이지 세션으로 답한다', async () => {
    const { refreshed, prepared } = setup({ getActivity: async () => ({ busy: false }) as never })
    const reply = await invokeChannel(CHANNELS.sessionRefresh, {
      sessionId: 'A',
      requestId: 5,
      openGeneration: 5
    })
    expect(refreshed).toEqual(['A'])
    expect(prepared).toEqual(['A'])
    expect(pages.calls).toHaveLength(1)
    expect(pages.calls[0][1]).toEqual({
      kind: 'latest',
      sessionId: 'A',
      requestId: 5,
      openGeneration: 5
    })
    expect(pages.calls[0][2]).toBe('gen-A')
    expect(reply).toEqual({
      status: 'updated',
      session: { id: 'A', messages: [{ id: 'page-m1' }], history: { generation: 'gen-A' } }
    })
  })

  it.each([
    ['바뀌지 않음', { status: 'unchanged' }, { status: 'unchanged' }],
    ['실행 중', { status: 'busy' }, { status: 'busy' }],
    [
      '확인 불가',
      { status: 'unavailable', message: '하네스 원본에 연결할 수 없습니다.' },
      { status: 'unavailable', message: '하네스 원본에 연결할 수 없습니다.' }
    ]
  ])('원본 동기화가 %s이면 페이지를 읽지 않고 그 상태로 답한다', async (_name, sync, expected) => {
    setup({ refreshHistory: async () => sync as never })
    expect(
      await invokeChannel(CHANNELS.sessionRefresh, {
        sessionId: 'A',
        requestId: 1,
        openGeneration: 1
      })
    ).toEqual(expected)
    expect(pages.calls).toEqual([])
  })

  it('목록에서 사라진 세션은 missing, 페이지를 못 읽으면 unavailable이다', async () => {
    setup()
    expect(
      await invokeChannel(CHANNELS.sessionRefresh, {
        sessionId: 'gone',
        requestId: 2,
        openGeneration: 2
      })
    ).toEqual({ status: 'missing', message: '목록에서 제거된 대화입니다.' })
    pages.status = 'unavailable'
    expect(
      await invokeChannel(CHANNELS.sessionRefresh, {
        sessionId: 'A',
        requestId: 3,
        openGeneration: 3
      })
    ).toEqual({ status: 'unavailable', message: '원본 대화를 확인할 수 없습니다.' })
  })

  it('페이지 취소는 보낸 창의 같은 번호만 끊는다', async () => {
    const gate = deferred<void>()
    const prepared: string[] = []
    registerSessionLoadHandlers({ db: {}, getCwd: () => '/work' } as never, {
      historyIndex: {
        prepare: async (id: string) => {
          prepared.push(id)
          await gate.promise
          return { generation: 'g', prepared: {} }
        }
      } as never
    })
    const first = fakeClient(1)
    const second = fakeClient(2)
    const query = { kind: 'latest', sessionId: 'A', requestId: 9, openGeneration: 9 }
    const kept = invokeChannel(CHANNELS.sessionHistoryPage, query, first)
    const dropped = invokeChannel(CHANNELS.sessionHistoryPage, { ...query, sessionId: 'B' }, second)
    await vi.waitFor(() => expect(prepared).toHaveLength(2))
    sendChannel(CHANNELS.sessionLoadCancel, { requestId: 9 }, second)
    gate.resolve()
    expect(await kept).toMatchObject({ status: 'ok', sessionId: 'A', requestId: 9 })
    expect(await dropped).toEqual({
      status: 'cancelled',
      sessionId: 'B',
      requestId: 9,
      openGeneration: 9
    })
  })
})

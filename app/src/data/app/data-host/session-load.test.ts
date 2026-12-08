// 데이터 호스트의 세션 페이지·갱신·복구 조회 (0324 · 0329 · 0334).
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionRefreshReply } from '../../../shared/data-host'
import type { HistoryPageReply } from '../../../shared/history-page'
import { CHANNELS, type ChatActivitySnapshot } from '../../../shared/ipc'
import type { NativeHistorySnapshot } from '../../../node/adapters/common/native-history'
import { refreshNativeHistory } from '../../features/history/native-sync'
import { loadSession } from '../../features/history/reader'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import { invokeChannel, sendChannel } from '../../../node/infra/ipc/test-transport.testfixture'
import {
  loadSessionArchive,
  registerSessionLoadHandlers,
  type SessionLoadHooks
} from './session-load'

let db: Database.Database
let queries: DbQueries
const cwd = (projectId?: string | null): string => `/fallback/${projectId ?? 'default'}`

beforeEach(() => {
  db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  applyMigrations(db)
  queries = new DbQueries(db)
})
afterEach(() => db.close())

function seed(id: string, messages: number, partsPerMessage: number): void {
  queries.insertSession({
    id,
    backend: 'claude',
    title: `제목-${id}`,
    projectId: null,
    createdAt: 1,
    providerKey: 'claude-local',
    cwd: `/work/${id}`
  })
  for (let m = 0; m < messages; m++) {
    const messageId = queries.appendMessage({
      sessionId: id,
      role: m % 2 === 0 ? 'user' : 'assistant',
      content: '',
      createdAt: 10 + m,
      complete: 1
    })
    for (let p = 0; p < partsPerMessage; p++) {
      queries.appendPart({
        messageId,
        type: 'text',
        toolRunId: null,
        payloadJson: JSON.stringify({ text: `${id}-${m}-${p}` })
      })
    }
  }
}

describe('보관 복구와 최신 페이지·갱신 (0334 S1~S6)', () => {
  const activity = (sessionId: string, foreground: string): ChatActivitySnapshot =>
    ({
      type: 'chat.activity',
      sessionId,
      revision: 1,
      foreground,
      transport: 'idle',
      queuedCount: 0,
      deliveryPendingCount: 0,
      residualCount: 0,
      backgroundTaskCount: 0
    }) as ChatActivitySnapshot

  it('loadSessionArchive 는 저장된 세션 전체와 네이티브 스냅샷을 복구 입력으로 돌려준다', async () => {
    seed('s1', 4, 2)
    expect(loadSessionArchive(queries, 's1', cwd)).toEqual(loadSession(queries, 's1', cwd))
    expect(loadSessionArchive(queries, '없음', cwd)).toBeNull()

    seed('native', 2, 1)
    const snapshot: NativeHistorySnapshot = {
      sessionId: 'native',
      cwd: '/work/native',
      sourceKey: 'root',
      revision: 'r1',
      messages: [
        { id: 'n1', role: 'user', createdAt: 1, parts: [{ type: 'text', text: '원본 질문' }] },
        { id: 'n2', role: 'assistant', createdAt: 2, parts: [{ type: 'text', text: '원본 답' }] }
      ]
    }
    expect(
      await refreshNativeHistory('native', {
        db: queries,
        isBusy: () => false,
        read: async () => ({ status: 'ready', snapshot })
      })
    ).toMatchObject({ status: 'ready' })
    expect(loadSessionArchive(queries, 'native', cwd)).toEqual(loadSession(queries, 'native', cwd))
  })

  it('최신 페이지 조회는 활동 상태를 싣고 없는 세션은 missing 으로 답한다', async () => {
    seed('s1', 2, 1)
    const hooks: SessionLoadHooks = { getActivity: async (id) => activity(id, 'streaming') }
    registerSessionLoadHandlers({ db: queries, getCwd: cwd }, hooks)
    const c = fakeClient(7)
    const reply = (await invokeChannel(
      CHANNELS.sessionHistoryPage,
      { kind: 'latest', sessionId: 's1', requestId: 1, openGeneration: 1 },
      c
    )) as HistoryPageReply
    expect(reply).toMatchObject({
      status: 'ok',
      sessionId: 's1',
      requestId: 1,
      openGeneration: 1,
      session: { id: 's1', activity: activity('s1', 'streaming') }
    })
    const missing = (await invokeChannel(
      CHANNELS.sessionHistoryPage,
      { kind: 'latest', sessionId: '없음', requestId: 2, openGeneration: 2 },
      c
    )) as HistoryPageReply
    expect(missing).toEqual({
      status: 'missing',
      sessionId: '없음',
      requestId: 2,
      openGeneration: 2
    })
  })

  it('페이지 조회 중 취소나 창 닫힘이 일어나면 해당 창의 해당 번호만 cancelled 로 끝난다', async () => {
    seed('s1', 2, 1)
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    registerSessionLoadHandlers(
      { db: queries, getCwd: cwd },
      {
        getActivity: async (id) => {
          await gate
          return activity(id, 'idle')
        }
      }
    )
    const first = fakeClient(7)
    const second = fakeClient(99)
    const cancelled = invokeChannel(
      CHANNELS.sessionHistoryPage,
      { kind: 'latest', sessionId: 's1', requestId: 5, openGeneration: 5 },
      first
    )
    const kept = invokeChannel(
      CHANNELS.sessionHistoryPage,
      { kind: 'latest', sessionId: 's1', requestId: 5, openGeneration: 5 },
      second
    )
    await vi.waitFor(() => expect(true).toBe(true))
    sendChannel(CHANNELS.sessionLoadCancel, { requestId: 5 }, first)
    release()
    expect(await cancelled).toEqual({
      status: 'cancelled',
      sessionId: 's1',
      requestId: 5,
      openGeneration: 5
    })
    expect(await kept).toMatchObject({ status: 'ok', sessionId: 's1', requestId: 5 })
  })

  it('갱신은 원본 읽기를 한 번 부탁한 뒤 최신 페이지 하나로 답한다', async () => {
    seed('s1', 2, 1)
    const snapshot: NativeHistorySnapshot = {
      sessionId: 's1',
      cwd: '/work/s1',
      sourceKey: 'root',
      revision: 'r2',
      messages: [
        { id: 'n1', role: 'user', createdAt: 1, parts: [{ type: 'text', text: '갱신된 질문' }] }
      ]
    }
    const refreshHistory = vi.fn(async (sessionId: string) =>
      refreshNativeHistory(sessionId, {
        db: queries,
        isBusy: () => false,
        read: async () => ({ status: 'ready', snapshot })
      })
    )
    registerSessionLoadHandlers({ db: queries, getCwd: cwd }, { refreshHistory })
    const c = fakeClient(7)
    const reply = (await invokeChannel(
      CHANNELS.sessionRefresh,
      { sessionId: 's1', requestId: 4, openGeneration: 4 },
      c
    )) as SessionRefreshReply
    expect(refreshHistory).toHaveBeenCalledExactlyOnceWith('s1')
    expect(c.sent).toEqual([])
    if (reply.status !== 'updated') throw new Error('updated 가 아니다')
    expect(JSON.stringify(reply.session.messages)).toContain('갱신된 질문')
  })

  it.each([
    [undefined, { status: 'unchanged' }],
    [{ status: 'busy' }, { status: 'busy' }],
    [
      { status: 'unavailable', message: '원본 없음' },
      { status: 'unavailable', message: '원본 없음' }
    ]
  ])('갱신 결과 %j 는 본문 없이 %j 로 답한다', async (sync, expected) => {
    seed('s1', 2, 1)
    registerSessionLoadHandlers(
      { db: queries, getCwd: cwd },
      { refreshHistory: async () => sync as never }
    )
    const c = fakeClient(7)
    expect(
      await invokeChannel(
        CHANNELS.sessionRefresh,
        { sessionId: 's1', requestId: 1, openGeneration: 1 },
        c
      )
    ).toEqual(expected)
    expect(c.sent).toEqual([])
  })
})

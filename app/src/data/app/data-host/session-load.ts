// 세션 이력 페이지·갱신·복구 조회 — 데이터 호스트 (0324 · 0329 · 0334).
//
// 활동 상태는 에이전트 호스트에 묻는다(없으면 쉬는 상태 — 호출자가 훅으로 정한다). 갱신의 원본 읽기도
// 훅(`refreshHistory`)이 에이전트 호스트에 부탁한다.
//
// `loadSession` 을 부르는 자리는 이 파일(`loadSessionArchive`)과 턴 준비의 복구 읽기뿐이다(가드 (c)).

import { CHANNELS, type ChatActivitySnapshot, type LoadedSession } from '../../../shared/ipc'
import { SessionLoadCancelSchema, type SessionRefreshReply } from '../../../shared/data-host'
import { HistoryPageRequestSchema, type HistoryPageReply } from '../../../shared/history-page'
import { HistoryIndex } from '../../features/history/turn-index'
import { readHistoryPage } from '../../features/history/history-page'
import { SessionRefreshRequestSchema } from '../../../node/shared/protocol'
import type { NativeSyncResult } from '../../features/history/native-sync'
import { loadSession } from '../../features/history/reader'
import type { DbQueries } from '../../infra/db'
import { handle, on } from '../../../node/infra/ipc/handle'

export interface SessionLoadContext {
  db: DbQueries
  getCwd(projectId?: string | null): string
}

export interface SessionLoadHooks {
  getActivity?: (sessionId: string) => ChatActivitySnapshot | Promise<ChatActivitySnapshot>
  refreshHistory?: (sessionId: string) => Promise<NativeSyncResult | undefined>
  historyIndex?: HistoryIndex
}

// 턴 준비의 복구 읽기 — 실행 쪽이 `data.query.loadSessionArchive` 로 부른다.
export function loadSessionArchive(
  db: DbQueries,
  sessionId: string,
  cwdOf: (projectId?: string | null) => string
): LoadedSession | null {
  return loadSession(db, sessionId, cwdOf)
}

export function registerSessionLoadHandlers(
  ctx: SessionLoadContext,
  hooks: SessionLoadHooks = {}
): void {
  // 진행 중인 페이지 전송 — 창마다 요청 번호. 취소 통지는 여기서 지운다.
  const sending = new Map<number, Set<number>>()
  const index = hooks.historyIndex ?? new HistoryIndex(ctx.db)

  handle(
    CHANNELS.sessionHistoryPage,
    HistoryPageRequestSchema,
    {
      fallback: {
        status: 'invalid' as const,
        sessionId: '',
        requestId: 0,
        openGeneration: 0
      }
    },
    async (req, event): Promise<HistoryPageReply> => {
      const client = event.sender
      const active = sending.get(client.id) ?? new Set<number>()
      sending.set(client.id, active)
      active.add(req.requestId)
      const echo = {
        sessionId: req.sessionId,
        requestId: req.requestId,
        openGeneration: req.openGeneration
      }
      try {
        const job = await index.prepare(req.sessionId)
        if (client.isClosed() || !active.has(req.requestId)) return { ...echo, status: 'cancelled' }
        if (!job) return { ...echo, status: 'missing' }
        const activity =
          req.kind === 'latest' ? await hooks.getActivity?.(req.sessionId) : undefined
        if (client.isClosed() || !active.has(req.requestId)) return { ...echo, status: 'cancelled' }
        const reply = readHistoryPage(ctx, req, job.generation, job.prepared, activity)
        return client.isClosed() || !active.has(req.requestId)
          ? { ...echo, status: 'cancelled' }
          : reply
      } catch {
        return { ...echo, status: 'unavailable' }
      } finally {
        active.delete(req.requestId)
        if (!active.size) sending.delete(client.id)
      }
    }
  )

  on(CHANNELS.sessionLoadCancel, SessionLoadCancelSchema, ({ requestId }, event) => {
    sending.get(event.sender.id)?.delete(requestId)
  })

  handle(
    CHANNELS.sessionRefresh,
    SessionRefreshRequestSchema,
    {
      fallback: { status: 'unavailable' as const, message: '대화 갱신 요청이 올바르지 않습니다.' }
    },
    async (req): Promise<SessionRefreshReply> => {
      const sync = await hooks.refreshHistory?.(req.sessionId)
      if (!sync || sync.status === 'unchanged') return { status: 'unchanged' }
      if (sync.status === 'busy') return { status: 'busy' }
      if (sync.status !== 'ready')
        return { status: sync.status, message: sync.message ?? '원본 대화를 확인할 수 없습니다.' }
      const job = await index.prepare(req.sessionId)
      if (!job) return { status: 'missing', message: '목록에서 제거된 대화입니다.' }
      const reply = readHistoryPage(
        ctx,
        {
          kind: 'latest',
          sessionId: req.sessionId,
          requestId: req.requestId,
          openGeneration: req.openGeneration
        },
        job.generation,
        job.prepared,
        await hooks.getActivity?.(req.sessionId)
      )
      if (reply.status !== 'ok')
        return { status: 'unavailable', message: '원본 대화를 확인할 수 없습니다.' }
      return { status: 'updated', session: reply.session }
    }
  )
}

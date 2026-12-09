// 세션 페이지 조회·갱신·취소 — 창 쪽 renderer 전송층 (0324 · 0329 · 0334).

import { SESSION_LOAD_CANCELLED } from '../../../../../shared/data-host'
import {
  HistoryPageReplySchema,
  HISTORY_PAGE_PARTS,
  type HistoryPageReply,
  type HistoryQuery
} from '../../../../../shared/history-page'
import type { LoadedSession, RefreshSessionResult } from '../../../../../shared/ipc'

export interface SessionLoadClientDeps {
  invoke(channel: string, payload: unknown): Promise<unknown>
  send(channel: string, payload: unknown): void
  channels: { refresh: string; cancel: string; page: string }
}

export interface SessionLoadClient {
  loadLatest(sessionId: string): Promise<LoadedSession | null>
  page(query: HistoryQuery): Promise<HistoryPageReply>
  refresh(sessionId: string): Promise<RefreshSessionResult>
  // 그 세션의 진행 중 페이지 조회를 취소한다(갱신은 그대로 둔다).
  cancelLoad(sessionId: string, targetSequence?: number): void
}

interface Pending {
  sessionId: string
  targetSequence?: number
  cancelled: boolean
}

export function createSessionLoadClient(deps: SessionLoadClientDeps): SessionLoadClient {
  const pending = new Map<number, Pending>()
  let nextId = 0

  async function page(query: HistoryQuery): Promise<HistoryPageReply> {
    if (!deps.channels.page) throw Error('History page transport unavailable')
    const requestId = nextId++
    const request: Pending = {
      sessionId: query.sessionId,
      ...(query.kind === 'target' || query.kind === 'visit'
        ? { targetSequence: query.openGeneration }
        : {}),
      cancelled: false
    }
    pending.set(requestId, request)
    try {
      const result = (await deps.invoke(deps.channels.page, {
        ...query,
        requestId
      })) as HistoryPageReply
      if (request.cancelled || result?.status === 'cancelled') throw Error(SESSION_LOAD_CANCELLED)
      if (
        !HistoryPageReplySchema.safeParse(result).success ||
        result.sessionId !== query.sessionId ||
        result.requestId !== requestId ||
        result.openGeneration !== query.openGeneration ||
        (result.status === 'ok' &&
          (query.kind === 'body' ||
            query.kind === 'metadata' ||
            query.kind === 'panelSummary' ||
            query.kind === 'panelDetail' ||
            result.session.id !== query.sessionId ||
            new Set(result.session.messages.map((m) => m.id)).size !==
              result.session.messages.length ||
            result.session.messages.reduce((sum, m) => sum + m.parts.length, 0) >
              HISTORY_PAGE_PARTS ||
            result.session.messages.some(
              (m) =>
                m.deferredBody &&
                (m.deferredBody.session !== query.sessionId ||
                  m.deferredBody.generation !== result.session.history.generation ||
                  m.deferredBody.message !== m.id)
            ))) ||
        (result.status === 'metadata' &&
          (query.kind !== 'metadata' ||
            result.ref.session !== query.sessionId ||
            result.ref.generation !== query.ref.generation ||
            result.ref.token !== query.ref.token ||
            result.ref.bytes !== query.ref.bytes ||
            result.offset !== query.offset ||
            result.nextOffset <= query.offset ||
            result.nextOffset > query.ref.bytes ||
            result.done !== (result.nextOffset === query.ref.bytes))) ||
        (result.status === 'panelSummary' &&
          (query.kind !== 'panelSummary' ||
            query.panel !== result.panel ||
            query.generation !== result.generation ||
            result.rows.some((r) => r.value.kind !== query.panel))) ||
        (result.status === 'panelDetail' &&
          (query.kind !== 'panelDetail' ||
            query.panel !== result.panel ||
            query.generation !== result.generation ||
            query.itemKey !== result.itemKey ||
            query.checkpoint !== result.checkpoint ||
            query.offset !== result.offset ||
            result.nextOffset <= result.offset)) ||
        (result.status === 'useCached' &&
          ((query.kind !== 'target' && query.kind !== 'visit') ||
            query.cached?.messageKey !== result.messageKey ||
            query.cached.generation !== result.generation)) ||
        (result.status === 'body' &&
          (query.kind !== 'body' ||
            (query.offset !== result.offset &&
              !(
                result.generation !== query.ref.generation &&
                query.offset >= result.bytes &&
                result.offset === 0
              )) ||
            result.nextOffset <= result.offset ||
            result.nextOffset > result.bytes ||
            result.done !== (result.nextOffset === result.bytes)))
      )
        throw Error('Mismatched history reply')
      return result
    } finally {
      pending.delete(requestId)
    }
  }

  return {
    page,
    loadLatest: (sessionId) =>
      page({ kind: 'latest', sessionId, openGeneration: nextId }).then((reply) => {
        if (reply.status === 'missing') return null
        if (reply.status === 'ok') return reply.session
        throw Error('Unable to load session history: ' + reply.status)
      }),
    refresh: async (sessionId) => {
      const requestId = nextId++
      return (await deps.invoke(deps.channels.refresh, {
        sessionId,
        requestId,
        openGeneration: requestId
      })) as RefreshSessionResult
    },
    cancelLoad: (sessionId, targetSequence) => {
      for (const [requestId, request] of pending) {
        if (
          request.sessionId !== sessionId ||
          request.cancelled ||
          (targetSequence !== undefined && targetSequence !== request.targetSequence)
        )
          continue
        request.cancelled = true
        deps.send(deps.channels.cancel, { requestId })
      }
    }
  }
}

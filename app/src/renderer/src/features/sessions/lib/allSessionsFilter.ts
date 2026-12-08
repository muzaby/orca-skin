import type { SessionListItem } from '../../../../../shared/ipc'
import { isPinnedSession } from './sessionPlacement'

export type AllSessionsTab = 'all' | 'pinned'

/**
 * 0335 ΔV2 '모든 대화' 목록 필터 — 탭(전체/고정됨) + 검색(제목 부분 일치 또는 본문 FTS 일치).
 * `bodyHits` 는 헤더 검색과 같은 채널이 돌려준 세션 집합이고, 응답 전(null)에는 제목만 본다.
 * 순서는 입력(updated_at 내림차순)을 그대로 둔다.
 */
export function filterAllSessions(
  sessions: readonly SessionListItem[],
  tab: AllSessionsTab,
  query: string,
  bodyHits: { has: (sessionId: string) => boolean } | null
): SessionListItem[] {
  const normalized = query.trim().toLocaleLowerCase()
  return sessions.filter(
    (session) =>
      (tab === 'all' || isPinnedSession(session)) &&
      (!normalized ||
        (session.title ?? '').toLocaleLowerCase().includes(normalized) ||
        bodyHits?.has(session.id) === true)
  )
}

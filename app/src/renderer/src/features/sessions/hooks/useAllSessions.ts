import { useEffect, useMemo } from 'react'
import { reportError } from '../../../shared/errors'
import type { SessionListItem } from '../../../../../shared/ipc'
import { sessionsActions, useSessionsState } from '../store/sessionsStore'

export interface UseAllSessions {
  list: SessionListItem[]
  loading: boolean
}

// 0335 ΔV2 '모든 대화' — DB 에 저장된(숨기지 않은) 대화 전체. 엔티티는 sessionsStore 한 곳이
// 소유해 이름·고정·삭제가 Nav 와 이 페이지에 함께 반영된다. 최근 목록이 바뀌면(새 대화·턴 종료)
// 전체 순서를 다시 받는다 — 이미 받은 목록은 계속 보인다.
export function useAllSessions(): UseAllSessions {
  const byId = useSessionsState((state) => state.byId)
  const ids = useSessionsState((state) => state.allIds)
  const recentIds = useSessionsState((state) => state.recentIds)
  const list = useMemo(() => (ids ?? []).flatMap((id) => (byId[id] ? [byId[id]] : [])), [byId, ids])

  useEffect(() => {
    void sessionsActions.loadAll().catch((error) => {
      reportError({
        event: 'sessions.all-sessions.failed',
        scope: 'sessions',
        title: 'loadFailed',
        error
      })
    })
  }, [recentIds])

  return { list, loading: ids == null }
}

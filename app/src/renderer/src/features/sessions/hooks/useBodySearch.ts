import { useEffect, useState } from 'react'
import { searchApi } from '../../../shared/api/ipc'

const DEBOUNCE_MS = 150
// The FTS channel caps a request at 100 message hits (SearchMessagesRequestSchema).
const LIMIT = 100

/** sessionId → the first message snippet (`<mark>` highlighted) that matched. */
export type BodyHits = ReadonlyMap<string, string>

// 0335 ΔV2 '모든 대화' 본문 검색 — 앱 헤더 검색(SearchModal)과 같은 FTS5 채널·debounce·지각 응답
// 폐기를 쓴다. 검색어가 비면 null, 응답 전에도 null 이라 화면은 제목 일치만 먼저 보인다.
export function useBodySearch(query: string): BodyHits | null {
  const [hits, setHits] = useState<{ query: string; bySession: BodyHits } | null>(null)
  const trimmed = query.trim()

  useEffect(() => {
    if (trimmed === '') return
    let cancelled = false
    const handle = window.setTimeout(() => {
      void searchApi
        .messages(trimmed, LIMIT)
        .then((rows) => {
          if (cancelled) return
          const bySession = new Map<string, string>()
          for (const row of rows)
            if (!bySession.has(row.sessionId)) bySession.set(row.sessionId, row.snippet)
          setHits({ query: trimmed, bySession })
        })
        .catch(() => {
          if (!cancelled) setHits({ query: trimmed, bySession: new Map() })
        })
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [trimmed])

  return trimmed !== '' && hits?.query === trimmed ? hits.bySession : null
}

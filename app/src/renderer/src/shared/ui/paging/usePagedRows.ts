import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  beginLoad,
  failLoad,
  initialPaged,
  resetPaged,
  settleLoad,
  type PageDirection,
  type PageEdgeState,
  type PageRequest,
  type PagedState
} from './pagedRows'

/**
 * Where pages come from. `array`: rows already in memory (a page is a slice — rows are read
 * fresh every render, so edits show without a reload). `async`: rows from IPC or a worker;
 * a new `key` starts over and drops replies to the old one.
 */
export type PageSource<T> =
  | { kind: 'array'; items: readonly T[] }
  | {
      kind: 'async'
      key: unknown
      total?: number
      load(request: PageRequest): Promise<readonly T[]>
    }

export interface PagedRows<T> {
  rows: readonly T[]
  edges: Record<PageDirection, PageEdgeState>
  /** Loads the next page at that edge (ignored while it is loading or at its end). Also retries. */
  request(direction: PageDirection): void
}

// An array source's window ends at the page capacity it asked for (`cursor + count`), not at the
// rows it held then — rows added within that capacity show at once without a request, and the
// rendered rows are clamped to the array length (0335 ΔV9 MD-33″ G1~G3).
function firstArrayPage(length: number, pageSize: number, cursor: number): PagedState {
  const begun = beginLoad(initialPaged(cursor), 'after', pageSize)!
  return settleLoad(begun.state, 0, begun.request, begun.request.count, length)
}

/**
 * 0335 D-031·D-032: edge paging over a source. An array source has its first page at the first
 * render (no empty frame); an async source loads it after mount. Scrolling is not observed here —
 * callers request a page when their edge marker becomes visible (D-034).
 */
export function usePagedRows<T>(
  source: PageSource<T>,
  { pageSize, initialCursor = 0 }: { pageSize: number; initialCursor?: number }
): PagedRows<T> {
  const [state, setState] = useState<PagedState>(() =>
    source.kind === 'array'
      ? firstArrayPage(source.items.length, pageSize, initialCursor)
      : initialPaged(initialCursor)
  )
  const [fetched, setFetched] = useState<readonly T[]>([])
  const live = useRef({ state, source })
  useLayoutEffect(() => {
    live.current = { state, source }
  })

  const asyncKey = source.kind === 'async' ? source.key : undefined
  const [seenKey, setSeenKey] = useState(asyncKey)
  if (seenKey !== asyncKey) {
    // A new async source starts over; replies to the old one carry an old generation.
    setSeenKey(asyncKey)
    setState((s) => resetPaged(s, initialCursor))
    setFetched([])
  }

  const length = source.kind === 'array' ? source.items.length : undefined
  // An array that grew past a closed edge reopens it; one that shrank clamps the window.
  const edges: Record<PageDirection, PageEdgeState> =
    length === undefined
      ? state.edges
      : {
          before: state.edges.before,
          after:
            state.end >= length ? 'end' : state.edges.after === 'end' ? 'ready' : state.edges.after
        }

  const request = useCallback(
    (direction: PageDirection): void => {
      const { state: now, source: src } = live.current
      const open =
        src.kind === 'array' && direction === 'after' && now.end < src.items.length
          ? {
              ...now,
              edges: { ...now.edges, after: now.edges.after === 'end' ? 'ready' : now.edges.after }
            }
          : now
      const begun = beginLoad(open, direction, pageSize)
      if (!begun) return
      const { generation } = begun.state
      if (src.kind === 'array') {
        // The page's capacity, not the rows present now (see `firstArrayPage`).
        setState(
          settleLoad(begun.state, generation, begun.request, begun.request.count, src.items.length)
        )
        return
      }
      setState(begun.state)
      src.load(begun.request).then(
        (rows) => {
          if (live.current.state.generation !== generation) return
          setFetched((prior) => (direction === 'after' ? [...prior, ...rows] : [...rows, ...prior]))
          setState((s) => settleLoad(s, generation, begun.request, rows.length, src.total))
        },
        () => setState((s) => failLoad(s, generation, direction))
      )
    },
    [pageSize]
  )

  // An async source loads its first page after mount (and after a new key).
  useEffect(() => {
    if (source.kind === 'async' && state.start === state.end && state.edges.after === 'ready')
      request('after')
  }, [source.kind, state, request])

  // Same identity while the window and the items are unchanged — memoized row blocks rely on it.
  const items = source.kind === 'array' ? source.items : undefined
  const rows = useMemo(
    () => (items ? items.slice(state.start, Math.min(state.end, items.length)) : fetched),
    [items, state.start, state.end, fetched]
  )
  return { rows, edges, request }
}

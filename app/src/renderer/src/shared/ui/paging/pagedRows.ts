// 0335 D-031·D-032: edge paging — the state of a list that holds a window [start, end) of an
// ordered source and loads more at its edges. Pure: the hook (`usePagedRows`) feeds it.

/** Logical order, not screen direction — `before` loads toward index 0. */
export type PageDirection = 'before' | 'after'
/** Same values as the transcript's `HistoryEdgeState`. */
export type PageEdgeState = 'ready' | 'loading' | 'error' | 'end'

export interface PageRequest {
  direction: PageDirection
  /** Source index the page starts at (`after`) or ends before (`before`). */
  cursor: number
  count: number
}

export interface PagedState {
  start: number
  end: number
  edges: Record<PageDirection, PageEdgeState>
  /** Bumped by `resetPaged`; a settle from an older generation is ignored (late reply). */
  generation: number
}

export function initialPaged(cursor = 0, generation = 0): PagedState {
  return {
    start: cursor,
    end: cursor,
    edges: { before: cursor <= 0 ? 'end' : 'ready', after: 'ready' },
    generation
  }
}

export const resetPaged = (state: PagedState, cursor = 0): PagedState =>
  initialPaged(cursor, state.generation + 1)

/** Starts a load at `direction`, or returns null while that edge is loading or at its end. */
export function beginLoad(
  state: PagedState,
  direction: PageDirection,
  pageSize: number
): { state: PagedState; request: PageRequest } | null {
  const edge = state.edges[direction]
  if (edge === 'loading' || edge === 'end') return null
  const cursor = direction === 'after' ? state.end : state.start
  const count = direction === 'after' ? pageSize : Math.min(pageSize, state.start)
  return {
    state: { ...state, edges: { ...state.edges, [direction]: 'loading' } },
    request: { direction, cursor, count }
  }
}

/**
 * Applies a reply of `received` rows. Fewer rows than requested — or reaching `total` — means
 * that edge has no more rows.
 */
export function settleLoad(
  state: PagedState,
  generation: number,
  request: PageRequest,
  received: number,
  total?: number
): PagedState {
  if (generation !== state.generation) return state
  if (request.direction === 'after') {
    const end = state.end + received
    const done = received < request.count || (total !== undefined && end >= total)
    return { ...state, end, edges: { ...state.edges, after: done ? 'end' : 'ready' } }
  }
  const start = state.start - received
  const done = start <= 0 || received < request.count
  return { ...state, start, edges: { ...state.edges, before: done ? 'end' : 'ready' } }
}

export function failLoad(
  state: PagedState,
  generation: number,
  direction: PageDirection
): PagedState {
  if (generation !== state.generation) return state
  return { ...state, edges: { ...state.edges, [direction]: 'error' } }
}

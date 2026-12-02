import {
  PROGRESSIVE_CHUNK_BUDGET_MS,
  PROGRESSIVE_CHUNK_MAX_ROWS,
  PROGRESSIVE_CHUNK_MIN_ROWS,
  PROGRESSIVE_CHUNK_ROWS,
  PROGRESSIVE_INITIAL_ROWS,
  PROGRESSIVE_ROWS_LIMIT
} from './limits'

export type ListMode = 'static' | 'progressive' | 'virtual'

/** 0335 D-014: ≤ staticMax → plain, ≤ PROGRESSIVE_ROWS_LIMIT → progressive, else virtual. */
export function listMode(count: number, staticMax: number): ListMode {
  if (count <= staticMax) return 'static'
  return count <= PROGRESSIVE_ROWS_LIMIT ? 'progressive' : 'virtual'
}

export function initialRendered(count: number): number {
  return Math.min(count, PROGRESSIVE_INITIAL_ROWS)
}

/**
 * Rows for the next idle chunk. The cost that matters is the commit that follows (render ·
 * style · layout), not this arithmetic, so one idle slice adds exactly one chunk and its size
 * comes from the last chunk's measured cost: `rows × budget / ms`, clamped. No sample → default.
 */
export function chunkRows(last?: { rows: number; ms: number }): number {
  if (!last || last.rows <= 0) return PROGRESSIVE_CHUNK_ROWS
  const perRow = Math.max(last.ms, 0.1) / last.rows
  const rows = Math.floor(PROGRESSIVE_CHUNK_BUDGET_MS / perRow)
  return Math.min(PROGRESSIVE_CHUNK_MAX_ROWS, Math.max(PROGRESSIVE_CHUNK_MIN_ROWS, rows))
}

/** One idle slice: add one chunk; never past `count`. */
export function nextRendered(rendered: number, count: number, chunk: number): number {
  return Math.min(count, rendered + chunk)
}

import { PROGRESSIVE_CHUNK_ROWS, PROGRESSIVE_INITIAL_ROWS, PROGRESSIVE_ROWS_LIMIT } from './limits'

export type ListMode = 'static' | 'progressive' | 'virtual'

/** 0335 D-014: ≤ staticMax → plain, ≤ PROGRESSIVE_ROWS_LIMIT → progressive, else virtual. */
export function listMode(count: number, staticMax: number): ListMode {
  if (count <= staticMax) return 'static'
  return count <= PROGRESSIVE_ROWS_LIMIT ? 'progressive' : 'virtual'
}

export function initialRendered(count: number): number {
  return Math.min(count, PROGRESSIVE_INITIAL_ROWS)
}

/** One idle slice: add a chunk while the deadline lasts; never past `count`. */
export function nextRendered(
  rendered: number,
  count: number,
  timeRemaining: () => number,
  minRemainingMs = 4
): number {
  let next = rendered
  while (next < count && (next === rendered || timeRemaining() > minRemainingMs)) {
    next = Math.min(count, next + PROGRESSIVE_CHUNK_ROWS)
  }
  return next
}

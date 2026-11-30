import { describe, expect, it } from 'vitest'
import { chunkRows, initialRendered, listMode, nextRendered } from './progressiveRows'
import {
  PROGRESSIVE_CHUNK_BUDGET_MS,
  PROGRESSIVE_CHUNK_MAX_ROWS,
  PROGRESSIVE_CHUNK_MIN_ROWS,
  PROGRESSIVE_CHUNK_ROWS,
  PROGRESSIVE_INITIAL_ROWS,
  PROGRESSIVE_ROWS_LIMIT
} from './limits'

describe('progressive rows (0335 D-014 · EP-16)', () => {
  it('chooses static ≤ 50, progressive ≤ the limit, virtual past it', () => {
    expect(listMode(50, 50)).toBe('static')
    expect(listMode(51, 50)).toBe('progressive')
    expect(listMode(PROGRESSIVE_ROWS_LIMIT, 50)).toBe('progressive')
    expect(listMode(PROGRESSIVE_ROWS_LIMIT + 1, 50)).toBe('virtual')
  })
  it('first commit renders the visible part only', () => {
    expect(initialRendered(300)).toBe(PROGRESSIVE_INITIAL_ROWS)
    expect(initialRendered(10)).toBe(10)
  })
  it('adds exactly one chunk per idle slice and never passes the row count', () => {
    expect(nextRendered(60, 300, 40)).toBe(100)
    expect(nextRendered(280, 300, 40)).toBe(300)
    expect(nextRendered(300, 300, 40)).toBe(300)
  })
  it('sizes the next chunk from the measured cost of the last one (AC17 ②)', () => {
    expect(chunkRows()).toBe(PROGRESSIVE_CHUNK_ROWS)
    // 40 rows took 40ms → 1ms/row → budget rows
    expect(chunkRows({ rows: 40, ms: 40 })).toBe(PROGRESSIVE_CHUNK_BUDGET_MS)
    expect(chunkRows({ rows: 40, ms: 4000 })).toBe(PROGRESSIVE_CHUNK_MIN_ROWS)
    expect(chunkRows({ rows: 40, ms: 0 })).toBe(PROGRESSIVE_CHUNK_MAX_ROWS)
  })
})

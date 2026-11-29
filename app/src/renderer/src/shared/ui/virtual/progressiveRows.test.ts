import { describe, expect, it } from 'vitest'
import { initialRendered, listMode, nextRendered } from './progressiveRows'
import { PROGRESSIVE_CHUNK_ROWS, PROGRESSIVE_INITIAL_ROWS, PROGRESSIVE_ROWS_LIMIT } from './limits'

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
  it('adds at least one chunk per idle slice and more while the deadline lasts', () => {
    expect(nextRendered(60, 300, () => 0)).toBe(60 + PROGRESSIVE_CHUNK_ROWS)
    let budget = 3
    expect(nextRendered(60, 1000, () => (budget-- > 0 ? 10 : 0))).toBe(
      60 + 4 * PROGRESSIVE_CHUNK_ROWS
    )
  })
  it('never passes the row count', () => {
    expect(nextRendered(250, 300, () => 50)).toBe(300)
    expect(nextRendered(300, 300, () => 50)).toBe(300)
  })
})

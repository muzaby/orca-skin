import { describe, expect, it } from 'vitest'
import { beginLoad, failLoad, initialPaged, resetPaged, settleLoad } from './pagedRows'

describe('edge paging state (0335 D-031·D-032 · UT-33′)', () => {
  it('loads pages after the window until a short page or the total ends it', () => {
    let s = initialPaged()
    expect(s.edges).toEqual({ before: 'end', after: 'ready' })
    const first = beginLoad(s, 'after', 500)!
    expect(first.request).toEqual({ direction: 'after', cursor: 0, count: 500 })
    expect(first.state.edges.after).toBe('loading')
    s = settleLoad(first.state, s.generation, first.request, 500, 1200)
    expect([s.end, s.edges.after]).toEqual([500, 'ready'])
    const second = beginLoad(s, 'after', 500)!
    expect(second.request.cursor).toBe(500)
    s = settleLoad(second.state, s.generation, second.request, 500, 1200)
    const third = beginLoad(s, 'after', 500)!
    s = settleLoad(third.state, s.generation, third.request, 200, 1200)
    expect([s.end, s.edges.after]).toEqual([1200, 'end'])
    expect(beginLoad(s, 'after', 500)).toBeNull()
  })

  it('a short page ends the edge without a known total; total ends it on a full page', () => {
    const s = initialPaged()
    const a = beginLoad(s, 'after', 10)!
    expect(settleLoad(a.state, 0, a.request, 3).edges.after).toBe('end')
    expect(settleLoad(a.state, 0, a.request, 10).edges.after).toBe('ready')
    expect(settleLoad(a.state, 0, a.request, 10, 10).edges.after).toBe('end')
  })

  it('ignores a second request while the edge is loading', () => {
    const a = beginLoad(initialPaged(), 'after', 10)!
    expect(beginLoad(a.state, 'after', 10)).toBeNull()
  })

  it('a failure marks the edge error and a retry starts the same page again', () => {
    const a = beginLoad(initialPaged(), 'after', 10)!
    const failed = failLoad(a.state, 0, 'after')
    expect(failed.edges.after).toBe('error')
    expect(beginLoad(failed, 'after', 10)!.request).toEqual(a.request)
  })

  it('a reply or failure from before a reset is ignored (late reply)', () => {
    const a = beginLoad(initialPaged(), 'after', 10)!
    const reset = resetPaged(a.state)
    expect(reset.generation).toBe(1)
    expect(settleLoad(reset, 0, a.request, 10)).toBe(reset)
    expect(failLoad(reset, 0, 'after')).toBe(reset)
  })

  it('loads before the window toward index 0 and ends there', () => {
    let s = initialPaged(700)
    expect(s.edges).toEqual({ before: 'ready', after: 'ready' })
    const b = beginLoad(s, 'before', 500)!
    expect(b.request).toEqual({ direction: 'before', cursor: 700, count: 500 })
    s = settleLoad(b.state, 0, b.request, 500)
    expect([s.start, s.edges.before]).toEqual([200, 'ready'])
    const c = beginLoad(s, 'before', 500)!
    expect(c.request.count).toBe(200)
    s = settleLoad(c.state, 0, c.request, 200)
    expect([s.start, s.edges.before]).toEqual([0, 'end'])
  })

  // 0335 ΔV9 MD-33″ B1·C1.
  it('B1 a short page before the window ends that edge', () => {
    const b = beginLoad(initialPaged(700), 'before', 500)!
    const s = settleLoad(b.state, 0, b.request, 300)
    expect([s.start, s.edges.before]).toEqual([400, 'end'])
  })

  it('C1 a page before the window starts at the window start, not its end', () => {
    const a = beginLoad(initialPaged(700), 'after', 100)!
    const s = settleLoad(a.state, 0, a.request, 100)
    expect([s.start, s.end]).toEqual([700, 800])
    expect(beginLoad(s, 'before', 500)!.request).toEqual({
      direction: 'before',
      cursor: 700,
      count: 500
    })
  })
})

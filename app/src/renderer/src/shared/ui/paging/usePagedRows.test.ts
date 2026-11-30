import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { dom, settle } from '../virtual/virtualView.testfixture'
import { usePagedRows, type PageSource, type PagedRows } from './usePagedRows'
import type { PageRequest } from './pagedRows'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../renderHarness.testfixture')).fakeHooks
}))

// 0335 D-032 · UT-33′: the hook over an async source (IPC/worker) — first page after mount,
// next page on request, failure → error → retry, and a reply to an old key is dropped.
interface Deferred {
  source: PageSource<string>
  calls: { request: PageRequest; resolve: (rows: string[]) => void; reject: () => void }[]
}

function deferredSource(key: unknown, total?: number): Deferred {
  const calls: { request: PageRequest; resolve: (rows: string[]) => void; reject: () => void }[] =
    []
  const source: PageSource<string> = {
    kind: 'async',
    key,
    total,
    load: (request) =>
      new Promise<readonly string[]>((resolve, reject) =>
        calls.push({ request, resolve, reject: () => reject(new Error('x')) })
      )
  }
  return { source, calls }
}

interface Mounted {
  readonly now: PagedRows<string>
  swap(next: PageSource<string>): void
}

function mount(initial: PageSource<string>): Mounted {
  let current = initial
  const seen: { now?: PagedRows<string> } = {}
  function Probe(): React.JSX.Element {
    Object.assign(seen, { now: usePagedRows(current, { pageSize: 2 }) })
    return createElement('div')
  }
  dom.render(createElement(Probe))
  return {
    get now() {
      return seen.now!
    },
    swap(next: PageSource<string>) {
      current = next
      dom.render(createElement(Probe))
    }
  }
}

const page = (from: number, n: number): string[] =>
  Array.from({ length: n }, (_, i) => 'r' + (from + i))

describe('usePagedRows (async source)', () => {
  it('loads the first page after mount and the next on request until a short page', async () => {
    const { source, calls } = deferredSource('a')
    const view = mount(source)
    await settle()
    expect(view.now.edges.after).toBe('loading')
    expect(calls.map((c) => c.request)).toEqual([{ direction: 'after', cursor: 0, count: 2 }])
    calls[0].resolve(page(0, 2))
    await settle()
    expect([view.now.rows, view.now.edges.after]).toEqual([['r0', 'r1'], 'ready'])
    dom.act(() => view.now.request('after'))
    dom.act(() => view.now.request('after'))
    expect(calls).toHaveLength(2)
    expect(calls[1].request.cursor).toBe(2)
    calls[1].resolve(page(2, 1))
    await settle()
    expect([view.now.rows, view.now.edges.after]).toEqual([['r0', 'r1', 'r2'], 'end'])
  })

  it('a failure shows error and a retry asks for the same page again', async () => {
    const { source, calls } = deferredSource('a')
    const view = mount(source)
    await settle()
    calls[0].reject()
    await settle()
    expect(view.now.edges.after).toBe('error')
    dom.act(() => view.now.request('after'))
    expect(calls[1].request).toEqual(calls[0].request)
  })

  it('a reply to the previous key is dropped after the source changes', async () => {
    const first = deferredSource('a')
    const view = mount(first.source)
    await settle()
    const second = deferredSource('b')
    view.swap(second.source)
    await settle()
    first.calls[0].resolve(['stale'])
    second.calls[0].resolve(['fresh'])
    await settle()
    expect(view.now.rows).toEqual(['fresh'])
  })

  it('a new key clears the rows of the previous source', async () => {
    const first = deferredSource('a')
    const view = mount(first.source)
    await settle()
    first.calls[0].resolve(page(0, 2))
    await settle()
    view.swap(deferredSource('b').source)
    await settle()
    expect([view.now.rows, view.now.edges.after]).toEqual([[], 'loading'])
  })

  it('an array source has its first page at the first render and reads rows fresh', () => {
    const items = page(0, 5)
    const view = mount({ kind: 'array', items })
    expect([view.now.rows, view.now.edges.after]).toEqual([['r0', 'r1'], 'ready'])
    dom.act(() => view.now.request('after'))
    expect(view.now.rows).toEqual(['r0', 'r1', 'r2', 'r3'])
    dom.act(() => view.now.request('after'))
    expect([view.now.rows.length, view.now.edges.after]).toEqual([5, 'end'])
  })
})

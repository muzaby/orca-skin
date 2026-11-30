import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useProgressiveRows } from '../virtual/useProgressiveRows'
import type { PageEdgeState } from './pagedRows'
import { usePagedRows } from './usePagedRows'

/** 0335 D-031: rows per page of an in-memory list. */
export const LIST_PAGE_ROWS = 500

/**
 * 0335 D-031·D-034: an in-memory list shown a page at a time. A page's rows attach in measured
 * idle chunks (D-029); when the edge marker comes into view the next page is requested. No scroll
 * listener — the marker's IntersectionObserver fires only when its visibility changes, so
 * scrolling within attached rows runs no script and mounts nothing.
 */
export function usePagedList<T>(
  items: readonly T[],
  pageSize = LIST_PAGE_ROWS
): {
  rows: readonly T[]
  rendered: number
  edge: PageEdgeState
  retry: () => void
  marker: (element: HTMLElement | null) => void
} {
  const paged = usePagedRows({ kind: 'array', items }, { pageSize })
  const { rendered, sentinel } = useProgressiveRows(paged.rows.length)
  // A page still attaching shows as loading at the edge.
  const edge: PageEdgeState = rendered < paged.rows.length ? 'loading' : paged.edges.after
  const [element, setElement] = useState<HTMLElement | null>(null)
  const visible = useRef(false)
  // The observer asks only when the shown edge is ready — not while a page is still attaching.
  const shown = useRef(edge)
  useLayoutEffect(() => {
    shown.current = edge
  })
  const marker = useCallback(
    (node: HTMLElement | null) => {
      setElement(node)
      sentinel(node)
    },
    [sentinel]
  )
  const { request } = paged
  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') return
    // No `rootMargin`: the list scrolls inside a nested scroll box, where a margin on the
    // document viewport does not reach — the next page starts when the edge row comes into view
    // (D-031 "끝에 닿았을때", 0335 ΔV9 L6).
    const observer = new IntersectionObserver((entries) => {
      visible.current = entries.some((entry) => entry.isIntersecting)
      if (visible.current && shown.current === 'ready') request('after')
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, request])
  // The marker can stay in view while a page attaches; ask again once the edge is ready.
  useEffect(() => {
    if (edge === 'ready' && visible.current) request('after')
  }, [edge, request])
  // Blocks render from the source array itself (stable identity) — a new page must not re-render
  // the rows already attached. The window starts at 0 here (`after` only), so indices match.
  return { rows: items, rendered, edge, retry: () => request('after'), marker }
}

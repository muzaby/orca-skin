import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { chunkRows, initialRendered, nextRendered } from './progressiveRows'

/**
 * 0335 D-014: how many leading rows of a list to render. Starts with the visible part, then
 * appends one chunk per idle callback until every row exists. Each chunk's size comes from the
 * previous chunk's measured render + commit cost, so no chunk becomes a long task. If the user reaches the spacer first (IntersectionObserver on
 * `sentinel`), the next chunk is appended in that frame (plan B8).
 * Rows are only ever appended, so the selection guard is not notified.
 */
export function useProgressiveRows(count: number): {
  rendered: number
  sentinel: (element: HTMLElement | null) => void
} {
  const [state, setRendered] = useState(() => initialRendered(count))
  const [spacer, setSpacer] = useState<HTMLElement | null>(null)
  const sample = useRef<{ rows: number; ms: number } | undefined>(undefined)
  const pending = useRef<{ from: number; at: number } | null>(null)
  // A shorter list clamps; a longer one keeps what is already rendered.
  const rendered = Math.min(state, count)
  const grow = (n: number): number => {
    const next = nextRendered(n, count, chunkRows(sample.current))
    if (next > n) pending.current = { from: n, at: performance.now() }
    return next
  }
  useLayoutEffect(() => {
    const started = pending.current
    if (!started || rendered <= started.from) return
    pending.current = null
    // Cost = render + commit, measured here. Style and layout of appended rows stay small and
    // flat (~2ms at 2,000 rows, 0335 measurement), so the chunk is sized by the React work.
    sample.current = { rows: rendered - started.from, ms: performance.now() - started.at }
  }, [rendered])
  useEffect(() => {
    if (rendered >= count) return
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(() => setRendered(grow))
      : window.setTimeout(() => setRendered(grow), 16)
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `grow` reads refs only
  }, [count, rendered])
  useEffect(() => {
    if (!spacer || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting))
        setRendered((n) => (n < count ? grow(n) : n))
    })
    observer.observe(spacer)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `grow` reads refs only
  }, [spacer, count])
  return { rendered, sentinel: setSpacer }
}

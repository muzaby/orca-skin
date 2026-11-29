import { useEffect, useState } from 'react'
import { initialRendered, nextRendered } from './progressiveRows'

/**
 * 0335 D-014: how many leading rows of a list to render. Starts with the visible part, then
 * appends chunks in idle callbacks until every row exists. If the user reaches the spacer first
 * (IntersectionObserver on `sentinel`), the next chunk is appended in that frame (plan B8).
 * Rows are only ever appended, so the selection guard is not notified.
 */
export function useProgressiveRows(count: number): {
  rendered: number
  sentinel: (element: HTMLElement | null) => void
} {
  const [state, setRendered] = useState(() => initialRendered(count))
  const [spacer, setSpacer] = useState<HTMLElement | null>(null)
  // A shorter list clamps; a longer one keeps what is already rendered.
  const rendered = Math.min(state, count)
  useEffect(() => {
    if (rendered >= count) return
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback((deadline) =>
          setRendered((n) => nextRendered(n, count, () => deadline.timeRemaining()))
        )
      : window.setTimeout(() => setRendered((n) => nextRendered(n, count, () => 0)), 16)
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
    }
  }, [count, rendered])
  useEffect(() => {
    if (!spacer || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting))
        setRendered((n) => (n < count ? nextRendered(n, count, () => 0) : n))
    })
    observer.observe(spacer)
    return () => observer.disconnect()
  }, [spacer, count])
  return { rendered, sentinel: setSpacer }
}

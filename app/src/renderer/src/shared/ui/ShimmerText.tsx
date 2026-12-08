import type { ReactNode } from 'react'

// 0335 D-006 · EP-4: in-progress shimmer drawn by the compositor only. The base glyphs stay in
// the accessibility tree once; an aria-hidden copy in a moving window carries the bright band.
// `className` is applied to both the base and the copy so truncation/ellipsis match exactly.
export function ShimmerText({
  active,
  className = '',
  children
}: {
  active: boolean
  className?: string
  children: ReactNode
}): React.JSX.Element {
  if (!active) return <span className={className}>{children}</span>
  return (
    <span className={`relative ${className}`} data-shimmer="">
      <span className="epitaxy-shine-base">{children}</span>
      <span
        aria-hidden="true"
        className="epitaxy-shine-window pointer-events-none absolute inset-y-0 overflow-hidden"
      >
        <span className={`epitaxy-shine-copy absolute inset-y-0 ${className}`}>{children}</span>
      </span>
    </span>
  )
}

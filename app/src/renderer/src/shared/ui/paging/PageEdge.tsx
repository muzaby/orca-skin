import { useI18n } from '../../i18n'
import { ArcSpinner } from '../ArcSpinner'
import type { PageEdgeState } from './pagedRows'

/**
 * 0335 D-032: the row at a paged list's edge — spinner while a page loads or attaches, a retry
 * button after a failure, nothing at the end. While the edge is open it carries `markerRef`, the
 * element whose visibility requests the next page.
 */
export function PageEdge({
  state,
  onRetry,
  markerRef
}: {
  state: PageEdgeState
  onRetry: () => void
  markerRef?: (element: HTMLElement | null) => void
}): React.JSX.Element | null {
  const { tr } = useI18n()
  if (state === 'end') return null
  if (state === 'error')
    return (
      <div ref={markerRef} data-page-edge="error" className="flex justify-center py-2">
        <button
          type="button"
          onClick={onRetry}
          className="rounded-r4 px-2 py-1 text-footnote text-ink2 hover:bg-fill-uncontained-hover"
        >
          {tr('common.retry')}
        </button>
      </div>
    )
  return (
    <div
      ref={markerRef}
      data-page-edge={state}
      role={state === 'loading' ? 'status' : undefined}
      aria-label={state === 'loading' ? tr('common.loading') : undefined}
      className="flex h-8 items-center justify-center"
    >
      {state === 'loading' && <ArcSpinner />}
    </div>
  )
}

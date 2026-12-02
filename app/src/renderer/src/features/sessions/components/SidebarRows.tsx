import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { CATALOG_VIRTUALIZE_AFTER, PROGRESSIVE_ROWS_LIMIT } from '../../../shared/ui/virtual/limits'
import { usePagedList } from '../../../shared/ui/paging/usePagedList'
import { PageEdge } from '../../../shared/ui/paging/PageEdge'
import { ProgressiveBlocks } from '../../../shared/ui/virtual/ProgressiveBlocks'
import { VirtualRowMountContext } from '../../../shared/ui/virtual/rowMount'
import {
  usePanelSelection,
  VIRTUAL_SELECTION_SCOPE
} from '../../../shared/ui/virtual/usePanelSelection'
import { useRowScrollAnchor } from '../../../shared/ui/virtual/useRowScrollAnchor'
import { useVirtualRows } from '../../../shared/ui/virtual/useVirtualRows'

interface SidebarRowsProps<Row extends { id: string }> {
  items: readonly Row[]
  documentKey: string
  renderRow: (item: Row) => ReactNode
}

const estimateSidebarRow = (): number => 30

export function SidebarRows<Row extends { id: string }>(
  props: SidebarRowsProps<Row>
): React.JSX.Element {
  if (props.items.length <= CATALOG_VIRTUALIZE_AFTER) return <>{props.items.map(props.renderRow)}</>
  // 0335 D-014: up to the limit every row is rendered (progressively); beyond it, the window.
  if (props.items.length <= PROGRESSIVE_ROWS_LIMIT) return <SidebarProgressive {...props} />
  return <SidebarWindow {...props} />
}

function SidebarProgressive<Row extends { id: string }>({
  items,
  renderRow
}: SidebarRowsProps<Row>): React.JSX.Element {
  // 0335 D-031: a page (500 rows) at a time; the edge row loads the next page when it comes into view.
  const { rows, rendered, edge, retry, marker } = usePagedList(items)
  return (
    <>
      <ProgressiveBlocks items={rows} rendered={rendered} renderRow={renderRow} />
      <PageEdge state={edge} onRetry={retry} markerRef={marker} />
    </>
  )
}

function SidebarWindow<Row extends { id: string }>(
  props: SidebarRowsProps<Row>
): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const owner = useMemo(() => ({ current: scroller }), [scroller])
  const attach = useCallback((element: HTMLDivElement | null): void => {
    root.current = element
    setScroller(element?.closest<HTMLDivElement>('.app-frame-sidebar-scroll') ?? null)
  }, [])
  const selection = usePanelSelection(owner, props.documentKey, root)
  return (
    <VirtualRowMountContext.Provider value={selection.notify}>
      <SidebarWindowRows
        {...props}
        root={root}
        owner={owner}
        attach={attach}
        onPointerDown={selection.onPointerDown}
      />
    </VirtualRowMountContext.Provider>
  )
}

function SidebarWindowRows<Row extends { id: string }>({
  items,
  documentKey,
  renderRow,
  root,
  owner,
  attach,
  onPointerDown
}: SidebarRowsProps<Row> & {
  root: React.RefObject<HTMLDivElement | null>
  owner: React.RefObject<HTMLDivElement | null>
  attach: (element: HTMLDivElement | null) => void
  onPointerDown: (event: { button: number }) => void
}): React.JSX.Element {
  const getItemKey = useCallback((index: number) => items[index].id, [items])
  const list = useVirtualRows(items.length, root, owner, undefined, getItemKey, estimateSidebarRow)
  useRowScrollAnchor(list, owner, items, documentKey, sidebarRowId)
  return (
    <div
      ref={attach}
      data-virtual-selection-scope=""
      onPointerDown={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest(VIRTUAL_SELECTION_SCOPE) === event.currentTarget
        )
          onPointerDown(event)
      }}
      className="relative shrink-0"
      style={{ height: list.getTotalSize() }}
    >
      {list.getVirtualItems().map((row) => (
        <div
          key={row.key}
          ref={list.measureElement}
          data-index={row.index}
          className="absolute inset-x-0"
          style={{ top: row.start - list.options.scrollMargin }}
        >
          {renderRow(items[row.index])}
        </div>
      ))}
    </div>
  )
}

function sidebarRowId(item: { id: string }): string {
  return item.id
}

import { useMountedRows } from './rowMount'
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { useVirtualizer, defaultRangeExtractor, type Virtualizer } from '@tanstack/react-virtual'
import { VIRTUAL_OVERSCAN, VIRTUAL_ROW_ESTIMATE_PX } from './limits'

// The Work request and response can share a scroller but have different offsets.
export function useVirtualRows(
  count: number,
  root: RefObject<HTMLElement | null>,
  owner: RefObject<HTMLDivElement | null>,
  mode?: 'all' | 'hidden',
  getItemKey?: (index: number) => string | number | bigint,
  estimateSize: (index: number) => number = () => VIRTUAL_ROW_ESTIMATE_PX
): Virtualizer<HTMLDivElement, Element> {
  const [margin, setMargin] = useState(0)
  useLayoutEffect(() => {
    const element = root.current,
      scroll = owner.current
    if (!element || !scroll || element === scroll) return
    const update = (): void =>
      setMargin(
        element.getBoundingClientRect().top -
          scroll.getBoundingClientRect().top +
          scroll.scrollTop -
          scroll.clientTop
      )
    update()
    const observer = new ResizeObserver(update)
    observer.observe(scroll)
    if (element.parentElement) observer.observe(element.parentElement)
    for (const child of scroll.children) observer.observe(child)
    return () => observer.disconnect()
  }, [root, owner, count])
  const list = useVirtualizer<HTMLDivElement, Element>({
    count,
    ...(getItemKey && { getItemKey }),
    rangeExtractor:
      mode === 'all'
        ? () => Array.from({ length: count }, (_, i) => i)
        : mode === 'hidden'
          ? () => []
          : defaultRangeExtractor,
    getScrollElement: () => owner.current,
    estimateSize,
    overscan: VIRTUAL_OVERSCAN,
    scrollMargin: margin
  })
  // An ancestor's ref (the owner scroller) attaches after this component's layout effects, where
  // the virtualizer looks up its scroll element. Without a later render it would keep `null` and
  // mount no rows — re-render once when the owner exists but is not attached yet.
  const [, attachOwner] = useState(0)
  const scrollElement = list.scrollElement
  useEffect(() => {
    if (owner.current && scrollElement !== owner.current) attachOwner((n) => n + 1)
  }, [owner, scrollElement])
  useMountedRows(list.getVirtualItems().map((item) => item.key))
  return list
}

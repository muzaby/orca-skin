import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { clampSidePaneWidth, sidePaneBounds } from '../hooks/sidePaneResize'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { useSidePaneOpenTransition } from '../hooks/useSidePaneOpenTransition'
import { PaneLoading } from './PaneLoading'

interface SidePaneSlotProps {
  /** 패널 내용 — `null`이면 닫는다. */
  children: ReactNode | null
  /** 내용 정체성. 열린 채 바뀌면 새 내용이 등장 전환으로 들어온다. */
  contentKey?: string
  /** 내용이 붙기 전 열림 움직임에 쓸 폭(px). */
  paneWidth: number
}

interface Retained {
  open: boolean
  node: ReactNode
  key: string | undefined
  /** 첫 렌더가 열림인 초기 내용만 등장 전환을 건너뛴다. */
  initial: boolean
}

export function SidePaneSlot({
  children,
  contentKey,
  paneWidth
}: SidePaneSlotProps): React.JSX.Element {
  const open = children !== null && children !== undefined
  const reduced = useReducedMotion()
  const { displayed, phase, attached } = useSidePaneOpenTransition(open, reduced)
  const [retained, setRetained] = useState<Retained>(() => ({
    open,
    node: open ? children : null,
    key: contentKey,
    initial: open
  }))
  const initial = open && retained.initial && retained.key === contentKey
  // 닫는 200ms 동안 마지막 내용을 보관해 inert로 유지하고, 닫힘→열림이나 항목 교체는 등장 전환을 준다.
  if (open !== retained.open || (open && retained.key !== contentKey))
    setRetained({
      open,
      node: open ? children : retained.node,
      key: open ? contentKey : retained.key,
      initial
    })
  const slotRef = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState(0)
  const hostWidth = useHostWidth(slotRef)
  useLayoutEffect(() => {
    const element = inner.current
    if (!element) return
    const measure = (): void => setMeasured(element.getBoundingClientRect().width)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [attached])
  const node = open ? children : retained.node
  const key = open ? contentKey : retained.key
  const moving = phase === 'opening' || phase === 'closing'
  const width = attached ? measured : clampSidePaneWidth(paneWidth, sidePaneBounds(hostWidth))
  return (
    <div
      ref={slotRef}
      data-side-pane-slot={phase}
      inert={!open}
      aria-hidden={!open || undefined}
      style={{ width: displayed ? width : 0, opacity: displayed ? 1 : 0 }}
      className={
        'relative flex min-h-0 min-w-0 shrink-0 overflow-hidden ' +
        (moving
          ? 'transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none'
          : '')
      }
    >
      {attached ? (
        <div ref={inner} className="flex min-h-0 w-max min-w-0 shrink-0">
          <div
            key={key}
            data-side-pane-content={key}
            className={
              'flex min-h-0 min-w-0 ' + (open && !initial ? 'motion-safe:animate-surface-in' : '')
            }
          >
            {node}
          </div>
        </div>
      ) : phase !== 'closed' ? (
        <PaneLoading />
      ) : null}
    </div>
  )
}

function useHostWidth(slotRef: RefObject<HTMLDivElement | null>): number {
  const [hostWidth, setHostWidth] = useState(1200)
  useLayoutEffect(() => {
    const host = slotRef.current?.closest<HTMLElement>('[data-side-pane-host]')
    if (!host) return
    const measure = (): void => setHostWidth(host.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [slotRef])
  return hostWidth
}

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { useSidePaneOpenTransition } from '../hooks/useSidePaneOpenTransition'
import { SidePaneContentContext } from './SidePaneBody'

interface SidePaneSlotProps {
  /** 패널 내용 — `null`이면 닫는다. */
  children: ReactNode | null
  /** 내용 정체성. 열린 채 바뀌면 새 내용이 등장 전환으로 들어온다. */
  contentKey?: string
}

interface Retained {
  open: boolean
  node: ReactNode
  key: string | undefined
  /** 이번에 열릴 때의 내용 — 이것과 다른 내용만 등장 전환을 받는다. */
  openedKey: string | undefined
}

// 라우팅 페이지 우측 패널의 공통 열림 전환(0332 D-018 · EP-14 ③). 폭은 안쪽 내용의 실측 폭이고
// 열고 닫는 동안만 보간한다 — 드래그·창 크기 변화는 즉시 따른다. 닫는 동안 마지막 내용을
// 남겨(`inert`) 사라지는 모습을 그리고, 전환이 끝나면 내용을 놓는다.
export function SidePaneSlot({ children, contentKey }: SidePaneSlotProps): React.JSX.Element {
  const open = children !== null && children !== undefined
  const reduced = useReducedMotion()
  const { displayed, phase, content } = useSidePaneOpenTransition(open, reduced)
  const [retained, setRetained] = useState<Retained>(() => ({
    open,
    node: open ? children : null,
    key: contentKey,
    openedKey: open ? contentKey : undefined
  }))
  const openedKey = open && !retained.open ? contentKey : retained.openedKey
  // 내용은 열림 전환·정체성 변경 때만 보관한다 — 닫는 200ms 동안 그 본문을 보인다(inert).
  if (open !== retained.open || (open && retained.key !== contentKey))
    setRetained({
      open,
      node: open ? children : retained.node,
      key: open ? contentKey : retained.key,
      openedKey
    })
  const inner = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState(0)
  const mounted = open || phase !== 'closed'
  useLayoutEffect(() => {
    const element = inner.current
    if (!mounted || !element) return
    const measure = (): void => setMeasured(element.getBoundingClientRect().width)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [mounted])
  const node = open ? children : retained.node
  const key = open ? contentKey : retained.key
  const moving = phase === 'opening' || phase === 'closing'
  return (
    <div
      data-side-pane-slot={phase}
      inert={!open}
      aria-hidden={!open || undefined}
      style={{ width: displayed ? measured : 0, opacity: displayed ? 1 : 0 }}
      className={
        'flex min-h-0 min-w-0 shrink-0 overflow-hidden ' +
        (moving
          ? 'transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none'
          : '')
      }
    >
      {mounted && (
        <div ref={inner} className="flex min-h-0 w-max min-w-0 shrink-0">
          <div
            key={key}
            data-side-pane-content={key}
            className={
              'flex min-h-0 min-w-0 ' +
              (open && key !== openedKey ? 'motion-safe:animate-surface-in' : '')
            }
          >
            <SidePaneContentContext.Provider value={content}>
              {node}
            </SidePaneContentContext.Provider>
          </div>
        </div>
      )}
    </div>
  )
}

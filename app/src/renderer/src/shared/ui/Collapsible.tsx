import { useEffect, useState, type ReactNode, type TransitionEvent } from 'react'
import { useReducedMotion } from '../hooks/useReducedMotion'

const COLLAPSE_MS = 200
const RELEASE_GRACE_MS = 100

interface CollapsibleProps {
  open: boolean
  children?: ReactNode
  /** 펼침 영역 자체의 id — 닫혀 있어도 존재하므로 `aria-controls` 대상이 된다. */
  id?: string
}

// 접고 펴는 본문의 공통 전환(0332 D-019 · EP-15 ⑥). 높이(grid 0fr↔1fr)·투명도를 200ms 보간하고,
// 닫힌 뒤에는 본문을 놓는다 — 자기 요소의 `grid-template-rows` 전환 끝 · 취소 · 시한 중 먼저.
// 안쪽은 `overflow-clip`이라 sticky 자손이 바깥 스크롤러 기준을 유지한다.
export function Collapsible({ open, children, id }: CollapsibleProps): React.JSX.Element {
  const reduced = useReducedMotion()
  const [state, setState] = useState({ open, mounted: open })
  if (state.open !== open) setState({ open, mounted: open || !reduced })
  const mounted = open || state.mounted
  useEffect(() => {
    if (open || !state.mounted) return
    const timer = window.setTimeout(
      () => setState((current) => (current.open ? current : { ...current, mounted: false })),
      COLLAPSE_MS + RELEASE_GRACE_MS
    )
    return () => window.clearTimeout(timer)
  }, [open, state.mounted])
  const release = (event: TransitionEvent<HTMLDivElement>): void => {
    if (open || event.target !== event.currentTarget) return
    if (event.propertyName !== 'grid-template-rows') return
    setState((current) => (current.open ? current : { ...current, mounted: false }))
  }
  return (
    <div
      id={id}
      data-collapsible={open ? 'open' : mounted ? 'closing' : 'closed'}
      inert={!open}
      onTransitionEnd={release}
      // eslint-disable-next-line react/no-unknown-property -- React DOM registers transitioncancel.
      onTransitionCancel={release}
      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.215,0.61,0.355,1)] motion-reduce:transition-none ${
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      }`}
    >
      <div className="min-h-0 min-w-0 overflow-clip">{mounted && children}</div>
    </div>
  )
}

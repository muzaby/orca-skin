import { useLayoutEffect, useState } from 'react'
import { framePhase, PANEL_TRANSITION_MS, type FramePhase } from './sidePaneTransition'

// 우측 패널 폭 0↔W 전환의 공통 상태기계(0332 D-018 · EP-14 ①). 열기는 첫 화면이 폭 0에서
// 배치를 마친 다음 프레임에 펼치고, 닫는 중 다시 열면 지금 크기에서 바로 역전한다.
// `displayed`는 폭을 W로 둘지, `phase`는 전환이 끝났는지를 말한다.
export function useSidePaneOpenTransition(
  open: boolean,
  reduced: boolean
): { displayed: boolean; phase: FramePhase; attached: boolean } {
  const [state, setState] = useState({ open, settled: true, ready: true, attached: open })
  if (state.open !== open)
    setState({
      open,
      settled: reduced,
      // Closing→opening reverses immediately; closed→opening waits one frame at zero width.
      ready: !open || reduced || !state.settled,
      attached: reduced ? open : state.attached
    })
  useLayoutEffect(() => {
    if (state.settled || reduced) return
    if (!state.ready) {
      const frame = window.requestAnimationFrame(() =>
        setState((current) => (current === state ? { ...current, ready: true } : current))
      )
      return () => window.cancelAnimationFrame(frame)
    }
    const timer = window.setTimeout(
      () => setState((c) => ({ ...c, settled: true, attached: c.open })),
      PANEL_TRANSITION_MS
    )
    return () => window.clearTimeout(timer)
  }, [state, reduced])
  return {
    attached: reduced ? open : state.attached,
    displayed: open && (reduced || (state.open && state.ready)),
    phase: framePhase(open, state.open === open && state.settled, reduced)
  }
}

import { useLayoutEffect, useState } from 'react'
import { framePhase, PANEL_TRANSITION_MS, type FramePhase } from './sidePaneTransition'

// 우측 패널 폭 0↔W 전환의 공통 상태기계(0332 D-018 · EP-14 ①). 열기는 폭 0 첫 커밋 다음 프레임에
// 펼치고, 닫는 중 다시 열면 지금 크기에서 바로 역전한다. `displayed`는 폭을 W로 둘지,
// `phase`는 전환이 끝났는지, `content`는 내용 층을 마운트할지를 말한다.
//
// 전환은 상자의 움직임이고 내용 수명은 별도다(0332 D-037 · D-038 · EP-29 ⓐ). 닫힌 패널이 열리면
// 폭이 움직이기 시작한 커밋에서 애니메이션 프레임 두 번 뒤에야 내용을 마운트한다 — 폭 0→W
// 커밋 다음 그리기는 시작값이라, 한 번 뒤 마운트는 첫 보이는 움직임 프레임 앞에서 렌더된다.
// 닫는 동안은 내용을 남기고(해제 비용을 움직임 밖에 둔다) 닫힘이 끝나면 놓는다.
export function useSidePaneOpenTransition(
  open: boolean,
  reduced: boolean
): { displayed: boolean; phase: FramePhase; content: boolean } {
  const [state, setState] = useState({ open, settled: true, ready: true })
  if (state.open !== open)
    setState({
      open,
      settled: reduced,
      // Let the first frame paint at zero width before the box starts moving.
      // An interrupted closing transition reverses from its actual current size.
      ready: !open || reduced || !state.settled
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
      () => setState((current) => (current === state ? { ...current, settled: true } : current)),
      PANEL_TRANSITION_MS
    )
    return () => window.clearTimeout(timer)
  }, [state, reduced])
  const displayed = open && (reduced || (state.open && state.ready))
  const phase = framePhase(open, state.open === open && state.settled, reduced)
  // Content outlives the closing motion (reopening keeps it) and is released once closed.
  const [content, setContent] = useState(open)
  if (phase === 'closed' && content) setContent(false)
  const waiting = displayed && !content
  useLayoutEffect(() => {
    if (!waiting) return
    let second = 0
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setContent(true))
    })
    return () => {
      window.cancelAnimationFrame(first)
      window.cancelAnimationFrame(second)
    }
  }, [waiting])
  return { displayed, phase, content }
}

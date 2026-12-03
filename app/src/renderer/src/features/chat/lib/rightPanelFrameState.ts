import { clampSidePaneWidth, sidePaneBounds } from '../../../shared/hooks/sidePaneResize'

// 전환 상수·위상의 정본은 shared(0332 D-018) — 세션 프레임은 다시 내보내 쓴다.
export {
  framePhase,
  PANEL_TRANSITION_MS,
  type FramePhase
} from '../../../shared/hooks/sidePaneTransition'

// 폭은 세션 종류와 무관한 값 하나다(0332 D-039) — 저장 폭을 host 범위로 자른다.
export function targetWidth(width: number, hostWidth: number): number {
  return clampSidePaneWidth(width, sidePaneBounds(hostWidth))
}

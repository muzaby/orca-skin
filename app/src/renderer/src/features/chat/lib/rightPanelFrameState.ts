import type { AgentKind } from '../../../../../shared/agent-kind'
import { clampSidePaneWidth, sidePaneBounds } from '../../../shared/hooks/sidePaneResize'

// 전환 상수·위상의 정본은 shared(0332 D-018) — 세션 프레임은 다시 내보내 쓴다.
export {
  framePhase,
  PANEL_TRANSITION_MS,
  type FramePhase
} from '../../../shared/hooks/sidePaneTransition'

export function targetWidth(
  kind: AgentKind,
  widths: Record<AgentKind, number>,
  hostWidth: number
): number {
  return clampSidePaneWidth(widths[kind], sidePaneBounds(hostWidth))
}

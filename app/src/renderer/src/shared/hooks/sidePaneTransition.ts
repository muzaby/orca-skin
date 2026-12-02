// 우측 패널 열림 전환의 정본 상수·위상(0332 D-018). 세션 프레임과 라우팅 페이지 패널이 같이 쓴다.
export const PANEL_TRANSITION_MS = 200

export type FramePhase = 'closed' | 'opening' | 'open' | 'closing'

export function framePhase(open: boolean, settled: boolean, reduced: boolean): FramePhase {
  if (open) return settled || reduced ? 'open' : 'opening'
  return settled || reduced ? 'closed' : 'closing'
}

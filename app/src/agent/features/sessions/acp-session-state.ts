// 세션 처리기의 ACP 상태(0350 · ADR-018) — 채널이 낸 `session/update` 로 하네스의 foreground 상태를
// 안다. 처리기는 응답 중 판단과 구간의 끝을 이벤트 종류가 아니라 이 상태로 정한다. 갱신은 그대로
// 안쪽 client(그림자 기록기)로도 간다. 구간 수는 처리기 안의 구간 키다 — 창·저장에 싣지 않는다.

import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { AcpClientPort } from '../../adapters/common/acp-port'

/** `unknown` 은 아직 어느 어댑터도 내지 않는다(H3b) — idle 이 아니므로 응답 중으로 본다. */
export type AcpForeground = 'idle' | 'running' | 'requires_action' | 'unknown'

export interface AcpSessionState extends AcpClientPort {
  /** 하네스가 마지막으로 알린 foreground 상태. 채널이 없으면 `idle`. */
  readonly foreground: AcpForeground
  /** running·requires_action 에서 idle 로 바뀐 횟수 — 끝난 구간 수. */
  readonly endedSegments: number
  /** 채널이 내려가면 상태를 `idle` 로 되돌린다. 끝난 구간 수는 바꾸지 않는다. */
  reset(): void
}

export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
  let foreground: AcpForeground = 'idle'
  let endedSegments = 0
  return {
    get foreground() {
      return foreground
    },
    get endedSegments() {
      return endedSegments
    },
    reset() {
      foreground = 'idle'
    },
    update(notification: AcpUpdateSessionNotification) {
      const update = notification.update
      if (update.sessionUpdate === 'state_update') {
        if (update.state === 'idle' && foreground !== 'idle') endedSegments += 1
        foreground = update.state
      }
      try {
        inner.update(notification)
      } catch {
        // client 는 던지지 않는다는 계약이다. 그림자 기록 실패가 처리기를 멈추지 않는다.
      }
    }
  }
}

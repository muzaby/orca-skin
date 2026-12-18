// 화면 수신 규칙의 순수부(0360 §10-C · ADR-028) — 창 세션 이벤트에서 진행·끝·Work 구간·삽입 확인을 읽는다.
//
// 진행 = 채널 세션 `state_update` running · requires_action, 끝 = 채널 세션 `state_update` idle(끝 사유) 하나. 모델 출력 ·
// 사용량 · 하위 세션 상태 · 끝 사유 없는 상태 갱신(백그라운드 목록)은 진행을 바꾸지 않는다. Work 구간은 수명 기계가 상태
// 갱신에 실은 구간 id(`_meta["com.orcinus-orca/segment"]`)로 열고 닫는다. store · reducer 는 이 함수들만으로 판정한다.

import type { SessionEvent } from '../../../../../shared/session-events'
import {
  segmentOf,
  segmentOutcome,
  type SegmentOutcome
} from '../../../../../shared/session-segment'

export type ForegroundChange = 'begin' | 'end' | null
export type SegmentEdge =
  { phase: 'begin'; id: string } | { phase: 'end'; id: string; outcome: SegmentOutcome }

type StateUpdate = {
  sessionUpdate: 'state_update'
  state: string
  stopReason?: string
  _meta?: Record<string, unknown> | null
}

function channelState(event: SessionEvent, channelSessionId: string | null): StateUpdate | null {
  if (event.type !== 'session.state' || !channelSessionId) return null
  if (event.sessionId !== channelSessionId) return null
  const update = event.acp as StateUpdate | undefined
  return update?.sessionUpdate === 'state_update' ? update : null
}

/** 채널 세션의 진행 전이. running·requires_action 은 진행, 끝 사유 있는 idle 은 끝, 나머지는 없음. */
export function foregroundChange(
  event: SessionEvent,
  channelSessionId: string | null
): ForegroundChange {
  const update = channelState(event, channelSessionId)
  if (!update) return null
  if (update.state === 'running' || update.state === 'requires_action') return 'begin'
  if (update.state === 'idle' && update.stopReason !== undefined) return 'end'
  return null
}

/** 채널 세션 상태 갱신의 구간 가장자리 — running 은 시작, 끝 사유 있는 idle 은 끝. 구간 id 가 없으면 없음. */
export function segmentEdge(
  event: SessionEvent,
  channelSessionId: string | null
): SegmentEdge | null {
  const update = channelState(event, channelSessionId)
  const id = segmentOf(update?._meta)
  if (!update || id === undefined) return null
  if (update.state === 'running') return { phase: 'begin', id }
  if (update.state === 'idle' && update.stopReason !== undefined)
    return { phase: 'end', id, outcome: segmentOutcome(update.stopReason) }
  return null
}

/** 삽입 확인이 정식 버블로 바꿀 보류 요청 id. 삽입 확인이 아니면 빈 목록. */
export function acceptedIds(event: SessionEvent): readonly string[] {
  return event.type === 'prompt.accepted' ? (event.oo?.ids ?? []) : []
}

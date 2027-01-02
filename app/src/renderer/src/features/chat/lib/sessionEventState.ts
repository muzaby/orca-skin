// 화면 수신 규칙의 순수부(ADR-028 · ADR-031) — 창 세션 이벤트에서 진행·끝·Work 구간·삽입 확인을 읽는다.
//
// 진행 = 이 창의 보내기, 또는 채널 세션 `state_update` running · requires_action. 끝 = 채널 세션 `state_update` idle(끝 사유)
// 하나이고, 보낸 입력이 running 을 만나기 전의 끝은 `SendStage` 가 정한다. 모델 출력 · 사용량 · 하위 세션 상태 · 끝 사유 없는
// 상태 갱신(백그라운드 목록)은 진행을 바꾸지 않는다. Work 구간은 수명 기계가 상태 갱신에 실은 구간 id
// (`_meta["com.orcinus-orca/segment"]`)로 열고 닫는다. store · reducer 는 이 함수들만으로 판정한다.

import type { ChatActivitySnapshot } from '../../../../../shared/ipc'
import type { SessionEvent } from '../../../../../shared/session-events'
import {
  segmentOf,
  segmentOutcome,
  type SegmentOutcome
} from '../../../../../shared/session-segment'

export type ForegroundChange = 'begin' | 'end' | null
/**
 * 이 창이 보낸 입력의 단계 — 무엇이 진행 표시를 끄는지 정한다(ADR-031).
 * - `sent`: 보냈다. 에이전트가 아직 받지 않았으므로 지금 오는 끝과 빈 점유는 앞 응답의 것이다.
 * - `taken`: 에이전트가 받았다(준비 시작 · 대기열 등록). `running` 은 아직이다.
 * - `stopped`: 이 창이 멈췄다. 늦은 `running` 이 표시를 다시 켤 수 있고, 그 끝은 다음 응답에 실려 올 수 있다.
 *   세션 id 전의 멈춤은 에이전트에 닿지 않으므로 이 단계가 아니다 — 표시만 꺼지고 단계는 그대로다.
 * - null: 보낸 것이 없거나 그 응답의 `running` 을 보았다. 끝 갱신 하나만 끈다.
 */
export type SendStage = 'sent' | 'taken' | 'stopped' | null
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

/** 이 창이 보낸 입력의 `running` 을 기다리는 중인가 — 거절 · 회수 · 실패로도 표시가 꺼지는 단계다. */
export function awaitsRunning(stage: SendStage): boolean {
  return stage === 'sent' || stage === 'taken'
}

/** 이 창의 보내기가 아직 끝나지 않았는가. 세션 id 전에 멈춘 새 대화는 표시가 꺼져도 단계가 남아 있다. */
export function sendOutstanding(s: { inflight: boolean; sendStage: SendStage }): boolean {
  return s.inflight || awaitsRunning(s.sendStage)
}

/** 점유 스냅숏 하나가 단계를 옮긴다. `released` 는 기다리던 끝 갱신이 오지 않는다는 뜻이다. */
export function stageAfterActivity(
  stage: SendStage,
  activity: Pick<ChatActivitySnapshot, 'foreground' | 'transport'>
): SendStage | 'released' {
  if (stage === 'sent') return activity.foreground === 'preparing' ? 'taken' : 'sent'
  if (stage === null) return null
  return activity.foreground === 'idle' && activity.transport === 'idle' ? 'released' : stage
}

/** 삽입 확인이 정식 버블로 바꿀 보류 요청 id. 삽입 확인이 아니면 빈 목록. */
export function acceptedIds(event: SessionEvent): readonly string[] {
  return event.type === 'prompt.accepted' ? (event.oo?.ids ?? []) : []
}

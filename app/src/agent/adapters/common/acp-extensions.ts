// Orcinus orca 의 ACP v2 확장 — 에이전트 포트가 ACP v2 원값에 없는 하네스 고유 사실을 낼 때 쓰는 갱신 종류다.
//
// 이름 규칙은 ADR-015 결정 6(사용자 정의 갱신 종류 `_com.orcinus-orca/<이름>`)이고, ACP v2 확장 규칙(밑줄로
// 시작하는 값은 구현 고유 확장, https://agentclientprotocol.com/protocol/v2/extensibility.md)을 따른다.
// 정할 때의 근거는 ADR-019. 타입·이름 상수·판별 함수만 둔다.

import type {
  AcpMeta,
  AcpSessionId,
  AcpSessionUpdate,
  AcpToolCallId,
  AcpUpdateSessionNotification
} from '../../../shared/acp/v2'
import type { ArtifactRef } from '../../../shared/artifacts'
import type { BackgroundFact, ProviderMessageRecord } from '../../../shared/background-task'
import type { ExtensionMethod } from '../../../shared/acp/sdk'
import type { SessionSchedule } from '../../../shared/session-schedules'

type Meta = { _meta?: AcpMeta | null }

/** 예약 깨우기 목록(하네스 고유) — 그 세션의 목록 전체를 바꾼다. */
export const OO_SCHEDULES_UPDATE = '_com.orcinus-orca/schedules'
/** 하네스가 만든 산출물 파일을 잡았다 — 산출물 게시는 Orcinus orca 가 한다. */
export const OO_OUTPUT_CAPTURED_UPDATE = '_com.orcinus-orca/output_captured'
/** 하네스 백그라운드 사실(작업 · 실시간 목록 · 도구 호출 · 연결) — 기록 행 모양 그대로다. 기록하고 창에 보인다. */
export const OO_BACKGROUND_FACT_UPDATE = '_com.orcinus-orca/background_fact'
/** 하네스 원본 메시지 기록 — 기록만 하고 창에 보이지 않는다. */
export const OO_PROVIDER_MESSAGE_UPDATE = '_com.orcinus-orca/provider_message'

export type OoAcpExtensionUpdate =
  | (Meta & {
      sessionUpdate: typeof OO_SCHEDULES_UPDATE
      schedules: SessionSchedule[]
      pendingWakeup?: boolean | null
    })
  | (Meta & {
      sessionUpdate: typeof OO_OUTPUT_CAPTURED_UPDATE
      toolCallId?: AcpToolCallId | null
      artifact?: ArtifactRef | null
    })
  | (Meta & { sessionUpdate: typeof OO_BACKGROUND_FACT_UPDATE; fact: BackgroundFact })
  | (Meta & { sessionUpdate: typeof OO_PROVIDER_MESSAGE_UPDATE; record: ProviderMessageRecord })

/** 에이전트 포트가 내는 세션 갱신 — ACP v2 원값과 Orcinus orca 확장. */
export type OoAcpSessionUpdate = AcpSessionUpdate | OoAcpExtensionUpdate

/** 확장 종류의 `session/update` 알림 — ACP v2 원값 알림과 같은 모양에 확장 갱신을 싣는다. */
export type OoAcpExtensionNotification = Omit<AcpUpdateSessionNotification, 'update'> & {
  update: OoAcpExtensionUpdate
}
/** 어댑터가 내는 `session/update` 알림 — ACP v2 원값 또는 확장 종류. */
export type OoAcpSessionNotification = AcpUpdateSessionNotification | OoAcpExtensionNotification

/**
 * 실행 중인 도구 호출(전경 하위 에이전트)을 백그라운드로 돌린다 — ACP v2 에 없는 요청이라 확장 요청이다(ADR-025).
 * 일은 계속되고 그 도구 호출을 기다리던 턴만 이어진다. 응답 `backgrounded` 는 돌렸는지(돌릴 전경 작업이 없으면 false).
 */
export const OO_BACKGROUND_TOOL_CALL =
  '_com.orcinus-orca/tool_call/background' satisfies ExtensionMethod
export type OoBackgroundToolCallRequest = Meta & {
  sessionId: AcpSessionId
  toolCallId: AcpToolCallId
}
export type OoBackgroundToolCallResponse = Meta & { backgrounded: boolean }

/**
 * 그 세션에 보낸 마지막 `session/cancel` 의 결과 — ACP v2 의 cancel 은 답이 없는 알림이라 확장 요청으로 읽는다(ADR-030).
 * `stillQueued` 는 멈춘 뒤에도 하네스가 실행할 입력의 messageId 다(없으면 모른다 — 빈 목록과 다르다). 멈추지 못했으면
 * JSON-RPC 오류로 답한다.
 */
export const OO_CANCEL_RESULT = '_com.orcinus-orca/session/cancel_result' satisfies ExtensionMethod
export type OoCancelResultRequest = Meta & { sessionId: AcpSessionId }
export type OoCancelResultResponse = Meta & { stillQueued?: string[] }

/**
 * 지금까지 보낸 것을 채널이 모두 처리했다는 답(빈 응답) — ACP v2 에 연결 왕복을 확인하는 요청이 없어 확장 요청이다(ADR-030).
 * 이 답보다 먼저 채널이 낸 갱신과 바로 답한 응답(넘기기 전 prompt 의 거부)은 그 앞에 닿는다.
 */
export const OO_DELIVERED = '_com.orcinus-orca/delivered' satisfies ExtensionMethod

/** 갱신 종류가 Orcinus orca 확장인가(밑줄로 시작). */
export const isOoAcpExtension = (update: OoAcpSessionUpdate): update is OoAcpExtensionUpdate =>
  update.sessionUpdate.startsWith('_')

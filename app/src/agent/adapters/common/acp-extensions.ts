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
import type { BackgroundEventSource, BackgroundFact } from '../../../shared/background-task'
import type { ExtensionMethod } from '../../../shared/acp/sdk'
import type { SessionSchedule } from '../../../shared/session-schedules'

type Meta = { _meta?: AcpMeta | null }

/** 예약 깨우기 목록(하네스 고유) — 그 세션의 목록 전체를 바꾼다. */
export const OO_SCHEDULES_UPDATE = '_com.orcinus-orca/schedules'
/**
 * 배달 경계 요청(0362 D-004) — 처리기가 배치를 routing 하기 전에 보낸다. 어댑터는 빈 응답만 한다. 응답은 같은 연결의 배달
 * 차례에서 그 앞의 `session/update` 가 모두 처리기에 닿은 뒤에 온다(메시지마다 작업 하나로 배달하므로).
 */
export const OO_ACP_FLUSH = '_com.orcinus-orca/flush'
/** 하네스가 만든 산출물 파일을 잡았다 — 산출물 게시는 Orcinus orca 가 한다. */
export const OO_OUTPUT_CAPTURED_UPDATE = '_com.orcinus-orca/output_captured'
/**
 * 하네스 원본 메시지 기록(0362 D-007) — 처리기가 저장 규약 기록(`provider.event`)으로만 보낸다. 창으로 가지 않는다.
 * `raw` 는 하네스가 준 메시지 그대로이고 해석하지 않는다. `providerSessionId` 는 기록 행의 세션이다.
 */
export const OO_PROVIDER_MESSAGE = '_com.orcinus-orca/provider_message'
/**
 * 백그라운드 사실(0362 D-019) — 어댑터가 낸 작업 · 호출 · 목록 사실을 처리기가 받아 세션 이벤트(`oo.backgroundFact`)로
 * 발행한다. 알림의 `sessionId` 는 `fact.sessionId` 다. 처리기 쪽(연결 · 제어) 사실은 포트를 건너지 않는다.
 */
export const OO_BACKGROUND_FACT = '_com.orcinus-orca/background_fact'

/** 원본 메시지 기록 — 처리기가 `provider.event` 저장 규약 기록으로 보내는 모양(창으로 가지 않는다). */
export type OoProviderRecord = {
  type: 'provider.message'
  sessionId: string
  source: BackgroundEventSource
  raw: unknown
  interpretationErrors?: string[]
}

/** 원본 메시지 기록 갱신의 몸통 — `OoProviderRecord` 에서 종류를 뺀 나머지이고 세션은 `providerSessionId` 로 싣는다. */
export type OoProviderMessageUpdate = Meta & {
  sessionUpdate: typeof OO_PROVIDER_MESSAGE
  providerSessionId: string
  source: BackgroundEventSource
  raw: unknown
  interpretationErrors?: string[]
}

/** 백그라운드 사실 갱신의 몸통(0362 D-019) — 사실 그대로(봉투 `sessionId` · `source` 포함) 싣는다. */
export type OoBackgroundFactUpdate = Meta & {
  sessionUpdate: typeof OO_BACKGROUND_FACT
  fact: BackgroundFact
}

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
  | OoProviderMessageUpdate
  | OoBackgroundFactUpdate

/** 에이전트 포트가 내는 세션 갱신 — ACP v2 원값과 Orcinus orca 확장. */
export type OoAcpSessionUpdate = AcpSessionUpdate | OoAcpExtensionUpdate

/** 확장 종류의 `session/update` 알림 — ACP v2 원값 알림과 같은 모양에 확장 갱신을 싣는다. */
export type OoAcpExtensionNotification = Omit<AcpUpdateSessionNotification, 'update'> & {
  update: OoAcpExtensionUpdate
}

/**
 * 실행 중인 도구 호출(전경 하위 에이전트)을 백그라운드로 돌린다 — ACP v2 에 없는 요청이라 확장 요청이다(ADR-025).
 * 일은 계속되고 그 도구 호출을 기다리던 턴만 이어진다. 응답 `backgrounded` 는 돌렸는지(돌릴 전경 작업이 없으면 false).
 */
export const OO_BACKGROUND_TOOL_CALL =
  '_com.orcinus-orca/tool_call/background' satisfies ExtensionMethod

/** Orcinus orca 확장 요청(client → agent). 모르는 메서드는 JSON-RPC -32601 로 거부한다. */
export type OoAcpExtensionRequest = {
  method: typeof OO_BACKGROUND_TOOL_CALL
  params: Meta & { sessionId: AcpSessionId; toolCallId: AcpToolCallId }
}
export type OoAcpExtensionResponse = Meta & { backgrounded: boolean }

/** 갱신 종류가 Orcinus orca 확장인가(밑줄로 시작). */
export const isOoAcpExtension = (update: OoAcpSessionUpdate): update is OoAcpExtensionUpdate =>
  update.sessionUpdate.startsWith('_')

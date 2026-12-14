// ACP v2 에이전트 포트 — 어댑터 채널이 하네스 입출력을 ACP v2 agent 로 맡는 계약(ADR-017).
//
// 포트 메서드 묶음: agent 쪽은 `prompt`·`cancel`, client 쪽은 `update`다. 내용 갱신(메시지·생각·도구 호출·
// 하위 세션·사용량·압축·알림)과 Orcinus orca 확장 종류도 `update` 로 낸다(ADR-019). 승인 요청·설정 옵션은
// 후속 handoff 가 이 계약에 더한다. 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP v2 원문)·`agent/adapters/common/acp-extensions.ts` 를 따른다.

import type {
  AcpCancelSessionNotification,
  AcpContentBlock,
  AcpError,
  AcpPromptRequest,
  AcpPromptResponse,
  AcpSetSessionConfigOptionRequest,
  AcpSetSessionConfigOptionResponse,
  AcpStopReason
} from '../../../shared/acp/v2'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { OoAcpExtensionNotification, OoAcpSessionUpdate } from './acp-extensions'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'

/** `user_message` 의 `_meta` 키 — 하네스가 스스로 넣은 입력의 출처(`ReceivedMessageOrigin`). */
export const ACP_ORIGIN_META = 'com.orcinus-orca/origin'

/** 삽입 전에 끝난 prompt 의 오류 코드(ACP 요청 취소). */
export const ACP_REQUEST_CANCELLED = -32800
/** 포트가 받지 않는 prompt 내용 — JSON-RPC 잘못된 인자. */
export const ACP_INVALID_PARAMS = -32602
/** 하네스·채널이 실패한 끝 — JSON-RPC 내부 오류. */
export const ACP_INTERNAL_ERROR = -32603

/** 에이전트 포트(ACP v2 agent 쪽). 어댑터 채널마다 하나다. */
export interface AcpAgentPort {
  /**
   * `session/prompt` — 하네스에 바로 넘기고, 하네스가 그 입력을 삽입한 뒤에만 `messageId` 로 풀린다.
   * 같은 `idempotencyKey` 는 같은 `messageId` 를 받고 두 번 넘기지 않는다. 받지 않는 내용은
   * `ACP_INVALID_PARAMS`, 삽입 전에 채널이 닫히면 `ACP_REQUEST_CANCELLED` 로 거부한다.
   */
  prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /**
   * `session/cancel` — 진행 중인 foreground 작업을 멈춘다. 그 작업의 끝은 `idle`(`cancelled`)로 온다.
   * 하네스가 이미 받아 둔 입력은 하네스가 삽입하면 `messageId` 로 응답한다(ADR-017 경계).
   */
  cancel(notification: AcpCancelSessionNotification): Promise<void>
  /**
   * `session/set_config_option` — 알린 설정의 값을 바꾼다(ADR-020). 응답은 바뀐 뒤의 전체 목록이고, 같은 목록의
   * `config_option_update` 가 응답보다 먼저 온다. 모르는 id·받지 않는 값은 `ACP_INVALID_PARAMS`, 하네스 적용
   * 실패는 `ACP_INTERNAL_ERROR` 이고 설정은 그대로다. 설정을 알리지 않는 어댑터는 두지 않는다.
   */
  setConfigOption?(
    request: AcpSetSessionConfigOptionRequest
  ): Promise<AcpSetSessionConfigOptionResponse>
}

/** client 쪽 — 세션 처리기가 채널을 열 때 준다. 예외를 던지지 않는다. */
export interface AcpClientPort {
  update(notification: AcpUpdateSessionNotification): void
  /** Orcinus orca 확장 종류의 갱신(ADR-019). 받지 않는 client 는 두지 않는다 — ACP 는 모르는 알림을 무시한다. */
  extension?(notification: OoAcpExtensionNotification): void
}

/** 포트가 거부한 요청. `error` 는 JSON-RPC 오류 객체다. */
export class AcpPortError extends Error {
  constructor(readonly error: AcpError) {
    super(error.message)
    this.name = 'AcpPortError'
  }
}

/** prompt 내용 → 하네스에 넘길 글. 이 포트는 text 블록만 받는다 — 다른 블록은 `ACP_INVALID_PARAMS`. */
export function acpPromptText(blocks: readonly AcpContentBlock[]): string {
  const texts: string[] = []
  for (const block of blocks) {
    if (block.type !== 'text')
      throw new AcpPortError({
        code: ACP_INVALID_PARAMS,
        message: `지원하지 않는 prompt 내용: ${block.type}`
      })
    texts.push(block.text)
  }
  return texts.join('\n\n')
}

/** 어댑터가 하네스 신호에서 뽑아 수명 기계에 넣는 신호. */
export type AcpLifecycleSignal =
  | {
      kind: 'inserted'
      messageId: string
      content?: AcpContentBlock[]
      origin?: ReceivedMessageOrigin
    }
  | { kind: 'running' }
  | { kind: 'blocked'; key: string }
  | { kind: 'unblocked'; key: string }
  | { kind: 'ended'; stopReason: AcpStopReason; error?: AcpError }
  /** 내용 갱신 — 그대로 보낸다. `session` 이 있으면 그 하위 세션의 갱신이고, 없으면 이 채널의 세션이다. */
  | { kind: 'update'; update: OoAcpSessionUpdate; session?: string }

/** 한 하네스 신호의 수명 신호와 내용 신호를 보낼 순서로 잇는다 — 삽입·running 뒤, 끝 앞에 내용을 둔다. */
export function withAcpContent(
  lifecycle: readonly AcpLifecycleSignal[],
  content: readonly AcpLifecycleSignal[]
): AcpLifecycleSignal[] {
  const ended = lifecycle.filter((signal) => signal.kind === 'ended')
  return [...lifecycle.filter((signal) => signal.kind !== 'ended'), ...content, ...ended]
}

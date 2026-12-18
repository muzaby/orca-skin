// ACP v2 에이전트 포트 — 어댑터 채널이 하네스 입출력을 ACP v2 agent 로 맡는 계약(ADR-017).
//
// 포트 메서드 묶음: agent 쪽은 `prompt`·`cancel`·`setConfigOption`, client 쪽은 `update`·`extension`·
// `requestPermission`·`createElicitation` 이다. 내용 갱신(메시지·생각·도구 호출·하위 세션·사용량·압축·알림)과
// Orcinus orca 확장 종류는 `update`·`extension` 으로 낸다(ADR-019). 사용자 응답 요청은 ADR-023 이다. 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP SDK 타입을
// 좁힌 층)·`agent/adapters/common/acp-extensions.ts` 를 따른다. 오류는 SDK `RequestError` 이고(ADR-026), 포트 자체는 직접 호출이다 —
// SDK 앱·연결 API(`agent()`·`client()`·`connect`)로 바꾸는 일은 H5 가 한다(배달이 다음 작업 틱이라 지금 순서에 기대는 자리가 있다).

import type {
  AcpBackgroundWork,
  AcpCancelSessionNotification,
  AcpCancelTerminalRequest,
  AcpCancelTerminalResponse,
  AcpCancelToolCallRequest,
  AcpCancelToolCallResponse,
  AcpContentBlock,
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpError,
  AcpPromptRequest,
  AcpPromptResponse,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpSetSessionConfigOptionRequest,
  AcpSetSessionConfigOptionResponse,
  AcpStopReason
} from '../../../shared/acp/v2'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import type { FailureMeta } from '../../../shared/acp-oo-meta'
import { RequestError } from './acp-sdk'
import type {
  OoAcpExtensionNotification,
  OoAcpExtensionRequest,
  OoAcpExtensionResponse,
  OoAcpSessionUpdate
} from './acp-extensions'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'

/** `user_message` 의 `_meta` 키 — 하네스가 스스로 넣은 입력의 출처(`ReceivedMessageOrigin`). */
export const ACP_ORIGIN_META = 'com.orcinus-orca/origin'

// 오류 코드 — SDK 는 숫자 상수를 내지 않고 `RequestError` 팩토리가 코드를 갖는다. 값은 그 팩토리에서 읽는다(ADR-026).
/** 삽입 전에 끝난 prompt 의 오류 코드(ACP 요청 취소). */
export const ACP_REQUEST_CANCELLED = RequestError.requestCancelled().code
/** 포트가 받지 않는 prompt 내용 — JSON-RPC 잘못된 인자. */
export const ACP_INVALID_PARAMS = RequestError.invalidParams().code
/** 하네스·채널이 실패한 끝 — JSON-RPC 내부 오류. */
export const ACP_INTERNAL_ERROR = RequestError.internalError().code

/**
 * 어댑터 채널의 agent 쪽 처리기 묶음(ACP v2 agent 메서드). `acpAgentApp` 이 이 묶음을 SDK `agent()` 앱에 등록한다(0362 D-004) —
 * 처리기는 이 묶음을 직접 부르지 않고 연결된 client 앱으로 메서드를 부른다.
 */
export interface AcpAgentHandlers {
  /**
   * `session/prompt` — 하네스에 바로 넘기고, 하네스가 그 입력을 삽입한 뒤에만 `messageId` 로 풀린다.
   * 같은 `idempotencyKey` 는 같은 `messageId` 를 받고 두 번 넘기지 않는다. 받지 않는 내용은
   * `ACP_INVALID_PARAMS`, 삽입 전에 채널이 닫히면 `ACP_REQUEST_CANCELLED` 로 거부한다.
   */
  prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /**
   * `session/cancel` — 진행 중인 foreground 작업을 멈춘다. `sessionId` 가 `capabilities.cancel` 을 알린 하위 세션이면 그
   * 하위 세션의 일을 멈춘다(ADR-025) — 그 하위 작업의 끝은 하위 세션의 idle 이 알린다. 그 작업의 끝은 `idle`(`cancelled`)로 온다.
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
  /**
   * `terminal/cancel` — `capabilities.cancel` 을 알린 터미널의 프로세스를 멈춘다(ADR-025). 모르는 · 끝난 · 알리지 않은
   * 터미널은 `ACP_INVALID_PARAMS` 로 거부한다. 응답은 받았다는 뜻 — 멈춤은 그 터미널의 `exitStatus` 가 알린다.
   */
  cancelTerminal?(request: AcpCancelTerminalRequest): Promise<AcpCancelTerminalResponse>
  /** `tool_call/cancel` — `capabilities.cancel` 을 알린 도구 호출의 일을 멈춘다. 거부·응답 뜻은 `cancelTerminal` 과 같다. */
  cancelToolCall?(request: AcpCancelToolCallRequest): Promise<AcpCancelToolCallResponse>
  /** Orcinus orca 확장 요청(ADR-025 — ACP v2 에 없는 기능). 모르는 메서드는 JSON-RPC -32601 로 거부한다. */
  extension?(request: OoAcpExtensionRequest): Promise<OoAcpExtensionResponse>
}

/** 모르는 메서드 — JSON-RPC. */
export const ACP_METHOD_NOT_FOUND = RequestError.methodNotFound('').code

/** client 쪽 — 어댑터가 낸 갱신·요청을 받는다. 연결 전 갱신은 연결될 때까지 쌓아 두고 그 순서대로 보낸다(`createAcpSink`). */
export interface AcpClientSink {
  update(notification: AcpUpdateSessionNotification): void
  /** Orcinus orca 확장 종류의 갱신(ADR-019). 받지 않는 client 는 두지 않는다 — ACP 는 모르는 알림을 무시한다. */
  extension?(notification: OoAcpExtensionNotification): void
  /**
   * `session/request_permission` — 사용자에게 허락을 묻는다(ADR-023). `signal` 은 그 요청의 `$/cancel_request` 다 — 풀리면
   * `cancelled` 로 답한다. 이 메서드가 없는 client 에게는 묻지 않는다 — 묻지 못한 요청은 허락이 아니다.
   */
  requestPermission?(
    request: AcpRequestPermissionRequest,
    signal?: AbortSignal
  ): Promise<AcpRequestPermissionResponse>
  /**
   * `elicitation/create`(form · 세션 범위) — 사용자 입력을 묻는다(ADR-023). `signal` 이 풀리면 `cancel` 로 답한다. 이 메서드가
   * 없는 client 는 form 을 알리지 않은 것이다 — 묻지 않는다.
   */
  createElicitation?(
    request: AcpCreateElicitationRequest,
    signal?: AbortSignal
  ): Promise<AcpCreateElicitationResponse>
}

/**
 * 포트가 거부한 요청 — SDK `RequestError`(코드·메시지·데이터)다. `error` 는 같은 값의 JSON-RPC 오류 객체 보기이고(앞 handoff 의
 * 처리기·시험이 읽는다), 같은 프로세스의 포트라 원 오류를 `cause` 로 싣는다.
 */
export class AcpPortError extends RequestError {
  readonly error: AcpError
  constructor(error: AcpError, options?: { cause?: unknown }) {
    super(error.code, error.message, error.data)
    this.error = error
    this.name = 'AcpPortError'
    if (options && 'cause' in options) this.cause = options.cause
  }
}

/**
 * prompt 거부 `error.data` 의 키 — 하네스에 넘기지 않고 거부한 prompt 의 다음 길(0353 · ADR-021). ACP 는 prompt 오류의
 * `data` 를 정하지 않는다(JSON-RPC 의 구현 정의 값). 오류 응답은 언제나 "삽입되지 않았다"이고, 이 키가 없으면 넘긴 뒤
 * 채널이 닫혀 삽입되지 않은 것이다.
 * - `restart`: 이 채널은 입력을 더 받지 않는다 — 새 채널에서 같은 prompt 를 보낸다.
 * - `retry`: 채널은 그대로 쓸 수 있다 — 입력을 사용자에게 돌려준다(MCP 입장 실패 · 넘기기 전 취소).
 * - `failed`: 넘기지 못했다 — 채널을 내린다.
 */
export const ACP_PROMPT_UNSENT = 'com.orcinus-orca/unsent'
export type AcpPromptUnsent = 'restart' | 'retry' | 'failed'

/** 넘기지 않은 prompt 의 거부. `cause` 는 원 오류다. */
export function acpPromptUnsentError(
  unsent: AcpPromptUnsent,
  code: number,
  message: string,
  cause?: unknown
): AcpPortError {
  return new AcpPortError(
    { code, message, data: { [ACP_PROMPT_UNSENT]: unsent } },
    cause === undefined ? undefined : { cause }
  )
}

/** prompt 거부가 넘기지 않은 거부면 그 다음 길, 아니면 undefined. */
export function acpPromptUnsent(error: unknown): AcpPromptUnsent | undefined {
  // 연결을 건너온 오류도 SDK `RequestError` 다 — 같은 `data` 를 읽는다(0362 D-004).
  if (!(error instanceof RequestError)) return undefined
  const value = (error.data as Record<string, unknown> | null | undefined)?.[ACP_PROMPT_UNSENT]
  return value === 'restart' || value === 'retry' || value === 'failed' ? value : undefined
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
  // `classified` 은 끝 사유 error 의 분류다 — 있으면 idle 갱신의 `_meta` 로 싣는다(0362 D-005).
  | {
      kind: 'ended'
      stopReason: AcpStopReason
      error?: AcpError
      classified?: ClassifiedError
      /** 실패 소유 사실(처리기 실패 영수증의 주인) — ACP 에 자리가 없어 `_meta` 형제로 싣는다. */
      failure?: FailureMeta
    }
  /** 내용 갱신 — 그대로 보낸다. `session` 이 있으면 그 하위 세션의 갱신이고, 없으면 이 채널의 세션이다. */
  | {
      kind: 'update'
      update: OoAcpSessionUpdate
      session?: string
    }
  /**
   * 채널 세션의 백그라운드 작업 목록(전체 — ADR-024). 바뀌면 지금 상태를 그 목록과 함께 다시 알리고, 그 뒤 모든
   * `state_update` 가 목록을 싣는다. 목록의 항목은 이미 알린 것이다(터미널 · 도구 호출 · 하위 세션).
   */
  | { kind: 'background'; work: AcpBackgroundWork[] }

/** 한 하네스 신호의 수명 신호와 내용 신호를 보낼 순서로 잇는다 — 삽입·running 뒤, 끝 앞에 내용을 둔다. */
export function withAcpContent(
  lifecycle: readonly AcpLifecycleSignal[],
  content: readonly AcpLifecycleSignal[]
): AcpLifecycleSignal[] {
  const ended = lifecycle.filter((signal) => signal.kind === 'ended')
  return [...lifecycle.filter((signal) => signal.kind !== 'ended'), ...content, ...ended]
}

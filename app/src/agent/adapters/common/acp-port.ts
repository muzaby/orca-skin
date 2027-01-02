// ACP 채널의 오류와 하네스 신호 — 어댑터가 요청을 거부하는 방식과 수명 기계에 넣는 신호의 어휘다(ADR-017 · ADR-021 · ADR-030).
//
// 메서드 묶음은 SDK 앱이 갖는다: 어댑터의 agent 앱은 `acp-agent-app.ts`, 처리기의 client 앱은
// `features/sessions/acp-channel.ts` 다. 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP SDK 타입을 좁힌 층)와
// `acp-extensions.ts` 를 따른다.

import type {
  AcpBackgroundWork,
  AcpContentBlock,
  AcpError,
  AcpStopReason
} from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import { isRecord } from '../../../shared/obj'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'
import type { OoAcpSessionUpdate } from './acp-extensions'
import { errorMeta, errorOfMeta } from './acp-oo-meta'
import { RequestError } from './acp-sdk'

/** `user_message` 의 `_meta` 키 — 하네스가 스스로 넣은 입력의 출처(`ReceivedMessageOrigin`). */
export const ACP_ORIGIN_META = 'com.orcinus-orca/origin'

// 오류 코드 — SDK 는 숫자 상수를 내지 않고 `RequestError` 팩토리가 코드를 갖는다. 값은 그 팩토리에서 읽는다(ADR-026).
/** 삽입 전에 끝난 prompt 의 오류 코드(ACP 요청 취소). */
export const ACP_REQUEST_CANCELLED = RequestError.requestCancelled().code
/** 받지 않는 값 · 내용 — JSON-RPC 잘못된 인자. */
export const ACP_INVALID_PARAMS = RequestError.invalidParams().code
/** 하네스·채널이 실패한 끝 — JSON-RPC 내부 오류. */
export const ACP_INTERNAL_ERROR = RequestError.internalError().code

/** 모르는 메서드 — JSON-RPC. */
export const ACP_METHOD_NOT_FOUND = RequestError.methodNotFound('').code

/**
 * 어댑터가 거부한 요청 — SDK `RequestError`(코드·메시지·데이터)다. `error` 는 같은 값의 JSON-RPC 오류 객체 보기다. 원 오류
 * `cause` 는 연결을 건너지 않는다 — 처리기가 알아야 할 것은 `data` 에 싣는다.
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

/** 거부에 어댑터가 분류한 실패를 싣는다 — 처리기는 원 오류를 받지 못하므로 분류는 어댑터가 한다(ADR-030). */
export function withClassifiedError(
  error: AcpPortError,
  classified: ClassifiedError
): AcpPortError {
  return new AcpPortError(
    { ...error.error, data: { ...acpErrorData(error), ...errorMeta(classified) } },
    { cause: error.cause }
  )
}

/** 거부의 데이터 — ACP 요청이 거부한 오류가 아니면 undefined. */
export function acpErrorData(error: unknown): Record<string, unknown> | undefined {
  return error instanceof RequestError && isRecord(error.data) ? error.data : undefined
}

/** 거부가 실어 온 분류(`withClassifiedError`). 싣지 않은 거부와 ACP 밖의 오류는 undefined — 어댑터 분류기로 분류한다. */
export function acpClassifiedError(error: unknown): ClassifiedError | undefined {
  return errorOfMeta(acpErrorData(error))
}

/** prompt 거부가 넘기지 않은 거부면 그 다음 길, 아니면 undefined. */
export function acpPromptUnsent(error: unknown): AcpPromptUnsent | undefined {
  const value = acpErrorData(error)?.[ACP_PROMPT_UNSENT]
  return value === 'restart' || value === 'retry' || value === 'failed' ? value : undefined
}

/** 어댑터가 하네스 신호에서 뽑아 수명 기계에 넣는 신호. */
export type AcpLifecycleSignal =
  | {
      kind: 'inserted'
      messageId: string
      content?: AcpContentBlock[]
      origin?: ReceivedMessageOrigin
      /** 하네스 기록의 메시지 id — 삽입 id 와 다를 때가 있다(하네스가 스스로 넣은 입력). */
      nativeMessageId?: string
    }
  | { kind: 'running' }
  | { kind: 'blocked'; key: string }
  | { kind: 'unblocked'; key: string }
  | { kind: 'ended'; stopReason: AcpStopReason; error?: AcpError }
  /** 어댑터가 분류한 실패(0362) — 그 구간을 닫는 idle 의 `_meta` 에 싣는다. idle 이면 idle 을 다시 알린다. */
  | {
      kind: 'failed'
      error: import('../../../shared/ipc').ClassifiedError
      responseInputIds?: string[]
      nativeMessageId?: string
    }
  /** 내용 갱신 — 그대로 보낸다. `session` 이 있으면 그 하위 세션의 갱신이고, 없으면 이 채널의 세션이다. */
  | { kind: 'update'; update: OoAcpSessionUpdate; session?: string }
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

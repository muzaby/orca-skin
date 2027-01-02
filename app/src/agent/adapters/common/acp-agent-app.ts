// 어댑터 채널의 ACP agent 앱(0366 · ADR-030) — 어댑터는 SDK `agent()` 앱으로 입력(prompt · cancel · 설정 · 작업 취소 · 닫기)을
// 받고, 하네스가 한 일(`session/update`)과 사용자 응답 요청을 그 연결의 client 로 낸다. 연결은 세션 처리기가 채널마다 하나 만든다.
//
// - 낸 차례가 닿는 차례다 — 갱신 · 요청 · 응답이 한 줄로 간다. ACP 는 `initialize` 전에 다른 메시지를 받지 않으므로, 그 전에 낸
//   것은 모았다가 초기화 뒤에 낸 차례로 보낸다.
// - `session/close` 는 채널을 닫은 뒤에 답한다 — 닫으며 낸 갱신이 응답보다 먼저 닿는다.
// - 채널을 여는 값(세션 · 작업 폴더 · 설정)은 spawn 요청(`TurnRequest`)이 준다. `session/new` · `session/list` · `session/resume`
//   은 등록하지 않는다 — 부르면 모르는 메서드(-32601)다.

import type {
  AgentApp,
  AgentConnection,
  AgentContext,
  UpdateSessionNotification
} from '../../../shared/acp/sdk'
import type {
  AcpCancelSessionNotification,
  AcpCancelTerminalRequest,
  AcpCancelTerminalResponse,
  AcpCancelToolCallRequest,
  AcpCancelToolCallResponse,
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpPromptRequest,
  AcpPromptResponse,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpSetSessionConfigOptionRequest,
  AcpSetSessionConfigOptionResponse
} from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import { isRecord } from '../../../shared/obj'
import { getLogger } from '../../../node/infra/log/registry'
import { routedNotification } from './acp-background-facts'
import {
  OO_BACKGROUND_TOOL_CALL,
  OO_CANCEL_RESULT,
  OO_DELIVERED,
  type OoAcpSessionNotification,
  type OoBackgroundToolCallRequest,
  type OoBackgroundToolCallResponse,
  type OoCancelResultResponse
} from './acp-extensions'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_METHOD_NOT_FOUND,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsent,
  withClassifiedError
} from './acp-port'
import { agent, methods, PROTOCOL_VERSION, RequestError } from './acp-sdk'
import type { InterruptReceipt } from './turn'

/** ACP `initialize` 가 싣는 구현 이름 — 어댑터와 처리기가 같은 앱이다. */
export const OO_ACP_INFO = { name: 'orcinus-orca', version: '1' }

/** 어댑터가 client 로 내는 것. 던지지 않는다. */
export interface AcpAgentOutput {
  /** `session/update` — ACP v2 원값과 Orcinus orca 확장 갱신(ADR-019). */
  update(notification: OoAcpSessionNotification): void
  /**
   * `session/request_permission`(ADR-023). `signal` 이 풀리면 `$/cancel_request` 를 보내고, 이미 풀려 있으면 묻지 않는다. 답하지
   * 못한 요청은 거부된다.
   */
  requestPermission(
    request: AcpRequestPermissionRequest,
    signal?: AbortSignal
  ): Promise<AcpRequestPermissionResponse>
  /** `elicitation/create`(form · 세션 범위). form 을 알리지 않은 client 에게는 묻지 않고 거부한다. */
  createElicitation(
    request: AcpCreateElicitationRequest,
    signal?: AbortSignal
  ): Promise<AcpCreateElicitationResponse>
}

/** 채널의 출력 — `attach` 는 연결될 때 한 번 부른다(`acpAgentApp`). */
export interface AcpAgentChannelOutput extends AcpAgentOutput {
  attach(connection: AgentConnection): void
}

type Send = (client: AgentContext, form: boolean) => void

/** `route` 는 하네스 세션 id 를 알릴 세션 id 로 바꾼다 — 보존 뒤 복구로 네이티브 id 가 Orcinus orca 세션 id 와 다를 때다. */
export function createAcpAgentOutput(
  route: (sessionId: string) => string = (sessionId) => sessionId
): AcpAgentChannelOutput {
  let open: { client: AgentContext; form: boolean } | undefined
  const held: Send[] = []
  const send = (run: Send): void => {
    if (open) run(open.client, open.form)
    else held.push(run)
  }
  const request = <T>(
    signal: AbortSignal | undefined,
    run: (client: AgentContext, form: boolean) => Promise<T>
  ): Promise<T> =>
    new Promise((resolve, reject) =>
      send((client, form) => {
        if (signal?.aborted)
          reject(new AcpPortError({ code: ACP_REQUEST_CANCELLED, message: '취소된 요청' }))
        else void run(client, form).then(resolve, reject)
      })
    )
  return {
    update: (notification) => {
      const params = routedNotification(notification, route(notification.sessionId))
      send(
        (client) =>
          void client
            .notify(methods.client.session.update, params as UpdateSessionNotification)
            // 닫힌 연결에 낸 갱신은 갈 곳이 없다.
            .catch(() => undefined)
      )
    },
    requestPermission: (params, signal) =>
      request(
        signal,
        (client) =>
          client.request(
            methods.client.session.requestPermission,
            { ...params, sessionId: route(params.sessionId) },
            { cancellationSignal: signal }
          ) as Promise<AcpRequestPermissionResponse>
      ),
    createElicitation: (params, signal) =>
      request(signal, (client, form) =>
        form
          ? (client.request(
              methods.client.elicitation.create,
              { ...params, sessionId: route(params.sessionId) },
              { cancellationSignal: signal }
            ) as Promise<AcpCreateElicitationResponse>)
          : Promise.reject(
              new AcpPortError({ code: ACP_METHOD_NOT_FOUND, message: 'form 을 받지 않는 client' })
            )
      ),
    attach(connection) {
      connection.initialized.then(
        ({ request }) => {
          open = {
            client: connection.client,
            form: Boolean(request.capabilities?.elicitation?.form)
          }
          for (const run of held.splice(0)) run(open.client, open.form)
        },
        // 초기화 전에 닫힌 연결 — 모아 둔 것은 갈 곳이 없다.
        () => undefined
      )
    }
  }
}

/** 채널이 받는 요청 — 어댑터가 하네스 동작으로 옮긴다. 거부는 `AcpPortError`(코드 · 메시지 · 데이터)다. */
export interface AcpAgentHandlers {
  /**
   * `session/prompt` — 하네스에 넘기고, 하네스가 그 입력을 삽입한 뒤에만 `messageId` 로 풀린다. 같은 `idempotencyKey` 는 같은
   * `messageId` 를 받고 두 번 넘기지 않는다. 없으면 입력을 spawn 요청으로만 받는 어댑터다.
   */
  prompt?(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /** 넘기지 않고 거부한 prompt 의 원 오류를 분류한다 — 원 오류는 연결을 건너지 않아 거부의 데이터에 싣는다. */
  classifyError(error: unknown): ClassifiedError
  /**
   * `session/cancel` — 진행 중인 foreground 작업을 멈춘다. `capabilities.cancel` 을 알린 하위 세션이면 그 하위 세션의 일을
   * 멈춘다(ADR-025). ACP 의 cancel 은 답이 없는 알림이라 결과(남은 입력 · 실패)는 확장 요청 `cancel_result` 가 돌려준다.
   */
  cancel(notification: AcpCancelSessionNotification): Promise<InterruptReceipt | undefined>
  /** `session/set_config_option`(ADR-020). */
  setConfigOption?(
    request: AcpSetSessionConfigOptionRequest
  ): Promise<AcpSetSessionConfigOptionResponse>
  /** `terminal/cancel` — `capabilities.cancel` 을 알린 터미널의 프로세스를 멈춘다(ADR-025). */
  cancelTerminal?(request: AcpCancelTerminalRequest): Promise<AcpCancelTerminalResponse>
  /** `tool_call/cancel` — `capabilities.cancel` 을 알린 도구 호출의 일을 멈춘다. */
  cancelToolCall?(request: AcpCancelToolCallRequest): Promise<AcpCancelToolCallResponse>
  /** Orcinus orca 확장 `tool_call/background`(ADR-025). */
  backgroundToolCall?(request: OoBackgroundToolCallRequest): Promise<OoBackgroundToolCallResponse>
  /** `delivered` — 앞서 낸 갱신과 응답이 모두 나간 뒤에 답한다. 멈추는 중이면 멈춘 결과까지 나간 뒤다. 없으면 바로 답한다. */
  delivered?(): Promise<void>
  /** `session/close` — 채널을 닫는다(멱등). 약속을 돌려주면 다 닫힌 뒤에 답한다. */
  close(): void | Promise<void>
}

const invalidParams = (): AcpPortError =>
  new AcpPortError({ code: ACP_INVALID_PARAMS, message: '잘못된 인자' })
const backgroundParams = (params: unknown): OoBackgroundToolCallRequest => {
  if (
    !isRecord(params) ||
    typeof params.sessionId !== 'string' ||
    typeof params.toolCallId !== 'string'
  )
    throw invalidParams()
  return params as OoBackgroundToolCallRequest
}
const sessionParams = (params: unknown): { sessionId: string } => {
  if (!isRecord(params) || typeof params.sessionId !== 'string') throw invalidParams()
  return params as { sessionId: string }
}
// 하네스 오류는 연결을 건너며 'Internal error' 가 된다 — 메시지를 지켜 답한다.
const answering = async <T>(answer: Promise<T>): Promise<T> => {
  try {
    return await answer
  } catch (error) {
    if (error instanceof RequestError) throw error
    throw new AcpPortError(
      {
        code: ACP_INTERNAL_ERROR,
        message: error instanceof Error ? error.message : String(error)
      },
      { cause: error }
    )
  }
}

/** 어댑터 채널의 agent 앱 — `output` 은 연결되면 그 연결의 client 로 낸다. */
export function acpAgentApp(output: AcpAgentChannelOutput, handlers: AcpAgentHandlers): AgentApp {
  // 세션마다 마지막 cancel 의 결과 — 알림의 답 대신 `cancel_result` 가 읽는다.
  const cancels = new Map<string, Promise<InterruptReceipt | undefined>>()
  const app = agent({ name: OO_ACP_INFO.name })
    .onRequest(methods.agent.initialize, () => ({
      protocolVersion: PROTOCOL_VERSION,
      info: OO_ACP_INFO,
      capabilities: { session: {} }
    }))
    .onNotification(methods.agent.session.cancel, ({ params }) => {
      const result = answering(handlers.cancel(params))
      result.catch(() => undefined)
      cancels.set(params.sessionId, result)
    })
    .onRequest(OO_CANCEL_RESULT, sessionParams, async ({ params }) => {
      const result = cancels.get(params.sessionId)
      cancels.delete(params.sessionId)
      const receipt = await result
      return (receipt ? { stillQueued: receipt.stillQueued } : {}) satisfies OoCancelResultResponse
    })
    .onRequest(
      OO_DELIVERED,
      (params) => params,
      async () => {
        await handlers.delivered?.()
        return {}
      }
    )
    .onRequest(methods.agent.session.close, async () => {
      await handlers.close()
      return {}
    })
    .onConnect((connection) => output.attach(connection))
  const { prompt, setConfigOption, cancelTerminal, cancelToolCall, backgroundToolCall } = handlers
  if (prompt)
    app.onRequest(methods.agent.session.prompt, async ({ params }) => {
      try {
        return await prompt(params as AcpPromptRequest)
      } catch (error) {
        const unsent = acpPromptUnsent(error)
        if (!unsent || !(error instanceof AcpPortError)) throw error
        // 원 오류는 연결을 건너지 않는다 — 여기서 기록하고, 처리기에는 분류만 싣는다.
        if (error.cause !== undefined)
          getLogger().child('acp').error('acp.prompt.unsent', error.cause, { unsent })
        throw withClassifiedError(error, handlers.classifyError(error.cause ?? error))
      }
    })
  if (setConfigOption)
    app.onRequest(methods.agent.session.setConfigOption, ({ params }) =>
      answering(setConfigOption(params as AcpSetSessionConfigOptionRequest))
    )
  if (cancelTerminal)
    app.onRequest(methods.agent.terminal.cancel, ({ params }) => answering(cancelTerminal(params)))
  if (cancelToolCall)
    app.onRequest(methods.agent.toolCall.cancel, ({ params }) => answering(cancelToolCall(params)))
  if (backgroundToolCall)
    app.onRequest(OO_BACKGROUND_TOOL_CALL, backgroundParams, ({ params }) =>
      answering(backgroundToolCall(params))
    )
  return app
}

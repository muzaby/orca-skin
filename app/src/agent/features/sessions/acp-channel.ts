// 세션 처리기의 ACP client 앱(0366 · ADR-030) — 어댑터 채널의 agent 앱과 같은 프로세스에서 연결한다. 채널마다 연결 하나다.
//
// - 연결은 받은 차례를 지킨다 — 갱신 · 요청 · 응답이 보낸 차례대로 하나씩 닿는다(다음 이벤트 루프 작업).
// - `initialize` 를 기다리지 않고 뒤 요청을 보낸다 — 연결이 초기화 뒤에 보낸 차례로 넘긴다.
// - 닫기는 `session/close` 의 답을 기다린다 — 채널이 닫으며 낸 갱신을 다 받은 뒤다.

import type {
  AgentRequestMethod,
  AgentRequestParamsByMethod,
  AgentRequestResponsesByMethod,
  AgentApp
} from '../../../shared/acp/sdk'
import type {
  AcpCancelTerminalRequest,
  AcpCancelToolCallRequest,
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpPromptRequest,
  AcpPromptResponse,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpSetSessionConfigOptionRequest
} from '../../../shared/acp/v2'
import { OO_ACP_INFO } from '../../adapters/common/acp-agent-app'
import {
  OO_BACKGROUND_TOOL_CALL,
  OO_CANCEL_RESULT,
  OO_DELIVERED,
  type OoAcpSessionNotification,
  type OoBackgroundToolCallRequest,
  type OoBackgroundToolCallResponse,
  type OoCancelResultRequest,
  type OoCancelResultResponse
} from '../../adapters/common/acp-extensions'
import { client, methods, PROTOCOL_VERSION } from '../../adapters/common/acp-sdk'
import type { InterruptReceipt } from '../../adapters/common/turn'

/** 처리기가 채널에서 받는 것. */
export interface AcpChannelHandlers {
  /** `session/update` — ACP v2 원값과 Orcinus orca 확장 갱신을 채널이 낸 차례로 준다. */
  update(notification: OoAcpSessionNotification): void
  requestPermission(
    request: AcpRequestPermissionRequest,
    signal: AbortSignal
  ): Promise<AcpRequestPermissionResponse>
  createElicitation(
    request: AcpCreateElicitationRequest,
    signal: AbortSignal
  ): Promise<AcpCreateElicitationResponse>
}

/** 연결된 채널 — 메서드마다 ACP 요청 하나다. 거부는 SDK `RequestError`(코드 · 메시지 · 데이터)로 온다. */
export interface AcpChannel {
  prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /** `session/cancel` 을 보내고 그 결과를 읽는다. `undefined` 는 남은 입력을 모른다는 뜻이다. */
  cancel(sessionId: string): Promise<InterruptReceipt | undefined>
  setConfigOption(request: AcpSetSessionConfigOptionRequest): Promise<unknown>
  cancelTerminal(request: AcpCancelTerminalRequest): Promise<unknown>
  cancelToolCall(request: AcpCancelToolCallRequest): Promise<unknown>
  backgroundToolCall(request: OoBackgroundToolCallRequest): Promise<OoBackgroundToolCallResponse>
  /** 지금까지 보낸 것을 채널이 처리하고, 그때까지 채널이 낸 것이 다 닿은 뒤에 풀린다. 거부하지 않는다. */
  delivered(): Promise<void>
  /** 채널을 닫고, 채널이 닫으며 낸 갱신까지 다 받은 뒤에 풀린다. 거부하지 않는다. */
  close(sessionId: string): Promise<void>
}

export function connectAcpChannel(agent: AgentApp, handlers: AcpChannelHandlers): AcpChannel {
  const connection = client({ name: OO_ACP_INFO.name })
    .onNotification(methods.client.session.update, ({ params }) =>
      handlers.update(params as OoAcpSessionNotification)
    )
    .onRequest(methods.client.session.requestPermission, ({ params, signal }) =>
      handlers.requestPermission(params as AcpRequestPermissionRequest, signal)
    )
    .onRequest(methods.client.elicitation.create, ({ params, signal }) =>
      handlers.createElicitation(params as AcpCreateElicitationRequest, signal)
    )
    .connect(agent)
  const request = <M extends AgentRequestMethod>(
    method: M,
    params: AgentRequestParamsByMethod[M]
  ): Promise<AgentRequestResponsesByMethod[M]> => connection.agent.request(method, params)
  // 초기화 전에 닫히면 거부된다 — 뒤 요청이 같은 이유로 거부되므로 따로 알리지 않는다.
  void request(methods.agent.initialize, {
    protocolVersion: PROTOCOL_VERSION,
    info: OO_ACP_INFO,
    capabilities: { elicitation: { form: {} } }
  }).catch(() => undefined)
  return {
    prompt: (params) => request(methods.agent.session.prompt, params),
    async cancel(sessionId) {
      // 알림과 결과 요청을 이어 보낸다 — 채널은 cancel 을 먼저 받고, 그 cancel 의 결과로 답한다.
      void connection.agent
        .notify(methods.agent.session.cancel, { sessionId })
        .catch(() => undefined)
      const { stillQueued } = await connection.agent.request<
        OoCancelResultResponse,
        OoCancelResultRequest
      >(OO_CANCEL_RESULT, { sessionId })
      return stillQueued ? { stillQueued } : undefined
    },
    setConfigOption: (params) => request(methods.agent.session.setConfigOption, params),
    cancelTerminal: (params) => request(methods.agent.terminal.cancel, params),
    cancelToolCall: (params) => request(methods.agent.toolCall.cancel, params),
    backgroundToolCall: (params) =>
      connection.agent.request<OoBackgroundToolCallResponse, OoBackgroundToolCallRequest>(
        OO_BACKGROUND_TOOL_CALL,
        params
      ),
    delivered: () =>
      connection.agent.request(OO_DELIVERED).then(
        () => undefined,
        () => undefined
      ),
    async close(sessionId) {
      await request(methods.agent.session.close, { sessionId }).catch(() => undefined)
      connection.close()
    }
  }
}

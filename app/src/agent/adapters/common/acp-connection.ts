// ACP SDK 연결(0362 D-004) — 어댑터는 SDK `agent()` 앱으로, 처리기는 `client()` 앱으로 같은 프로세스에서 `connect` 한다.
//
// - `acpAgentApp`: 어댑터의 처리기 묶음(`AcpAgentHandlers`)을 ACP 메서드 이름에 등록한 agent 앱이다. 처리기는 연결된
//   client 앱으로 `session/prompt` 같은 요청을 부른다. 등록 밖 메서드는 모르는 메서드로 거부한다.
// - `createAcpSink`: 어댑터가 낸 갱신·요청을 연결의 client 문맥으로 보낸다. 연결 전 갱신은 쌓아 두고 연결되면 그 순서대로 보낸다.
// 연결 자체(`clientApp.connect(agentApp)`)와 처리기 쪽 client 앱은 세션 처리기가 소유한다.

import { agent, methods, type AgentApp, type AgentConnection, type AgentContext } from './acp-sdk'
import type {
  AcpCancelSessionNotification,
  AcpCancelTerminalRequest,
  AcpCancelTerminalResponse,
  AcpCancelToolCallRequest,
  AcpCancelToolCallResponse,
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpPromptRequest,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpSetSessionConfigOptionRequest,
  AcpSetSessionConfigOptionResponse,
  AcpUpdateSessionNotification
} from '../../../shared/acp/v2'
import {
  ACP_METHOD_NOT_FOUND,
  AcpPortError,
  type AcpAgentHandlers,
  type AcpClientSink
} from './acp-port'
import { OO_ACP_FLUSH, OO_BACKGROUND_FACT, type OoAcpExtensionNotification } from './acp-extensions'

/** 채널이 알리는 ACP 프로토콜 버전 — `shared/acp/v2.ts` 의 원문 기준(protocolVersion 2). */
export const ACP_PROTOCOL_VERSION = 2

/** 어댑터가 자기를 알리는 이름과 버전(`initialize` 응답의 `info`). */
export const ACP_AGENT_INFO = { name: 'orcinus-orca', version: '1' } as const

/**
 * 어댑터 채널의 agent 앱 — 처리기 묶음의 메서드를 ACP 메서드에 등록한다. `initialize` 는 항상 답한다(SDK 가 요구한다).
 * `session/cancel` 은 알림이라 답이 없다.
 */
export function acpAgentApp(
  handlers: AcpAgentHandlers,
  bind?: (connection: AgentConnection) => void
): AgentApp {
  const app = agent()
    .onRequest(methods.agent.initialize, () => ({
      protocolVersion: ACP_PROTOCOL_VERSION,
      info: ACP_AGENT_INFO,
      capabilities: {}
    }))
    .onRequest(methods.agent.session.prompt, ({ params }) =>
      handlers.prompt(params as AcpPromptRequest)
    )
    .onNotification(methods.agent.session.cancel, ({ params }) =>
      handlers.cancel(params as AcpCancelSessionNotification)
    )
  if (handlers.setConfigOption) {
    const setConfigOption = handlers.setConfigOption.bind(handlers)
    app.onRequest(
      methods.agent.session.setConfigOption,
      ({ params }) =>
        setConfigOption(
          params as AcpSetSessionConfigOptionRequest
        ) as Promise<AcpSetSessionConfigOptionResponse>
    )
  }
  if (handlers.cancelTerminal) {
    const cancelTerminal = handlers.cancelTerminal.bind(handlers)
    app.onRequest(
      methods.agent.terminal.cancel,
      ({ params }) =>
        cancelTerminal(params as AcpCancelTerminalRequest) as Promise<AcpCancelTerminalResponse>
    )
  }
  if (handlers.cancelToolCall) {
    const cancelToolCall = handlers.cancelToolCall.bind(handlers)
    app.onRequest(
      methods.agent.toolCall.cancel,
      ({ params }) =>
        cancelToolCall(params as AcpCancelToolCallRequest) as Promise<AcpCancelToolCallResponse>
    )
  }
  if (bind) app.onConnect(bind)
  // Orcinus orca 확장 요청(ADR-025) — 등록 밖 메서드는 모르는 메서드로 거부한다.
  app.onRequest('*', ({ method, params }) => {
    // 배달 경계(OO_ACP_FLUSH) — 빈 응답이다. 응답이 앞선 갱신 뒤에 오도록 연결이 배달 차례를 지킨다.
    if (method === OO_ACP_FLUSH) return {}
    if (!handlers.extension)
      throw new AcpPortError({ code: ACP_METHOD_NOT_FOUND, message: 'Unknown method' })
    return handlers.extension({ method, params } as Parameters<
      NonNullable<AcpAgentHandlers['extension']>
    >[0])
  })
  return app
}

/** 원천이 없는 갱신(수명 기계 · 백그라운드 · 배치 밖) 의 자리 번호. */
export const ACP_NO_OWNER = -1

/** 어댑터 쪽 client 싱크와 그것을 연결에 묶는 자리. `bind` 는 연결 직후 한 번 부른다. */
export interface AcpSink {
  readonly sink: AcpClientSink
  bind(connection: AgentConnection): void
  /** 지금부터 낼 갱신의 원천 자리를 정한다(배치 안 어댑터 출력의 번호, 없으면 `undefined`). */
  owned(owner: number | undefined): void
  /** 마지막으로 낸 뒤의 갱신들의 원천 자리를 보낸 차례대로 꺼낸다 — 배치 경계에서 부른다(0362 D-004). */
  drainOwners(): number[]
}

export function createAcpSink(): AcpSink {
  let context: AgentContext | undefined
  const queued: Array<() => void> = []
  let owner = ACP_NO_OWNER
  const owners: number[] = []
  // 연결 전 호출은 연결될 때까지 쌓고, 연결 뒤에는 바로 보낸다 — 어떤 경우든 호출 순서를 지킨다.
  const whenBound = (run: (client: AgentContext) => void): void => {
    if (context) run(context)
    else queued.push(() => run(context as AgentContext))
  }
  const sink: AcpClientSink = {
    update: (notification: AcpUpdateSessionNotification) => {
      // 처리기의 대기열과 맞춘다 — 원천 자리는 내용 갱신만 싣는다(확장 갱신은 처리기가 따로 받는다).
      owners.push(owner)
      whenBound((client) => {
        void client.notify(methods.client.session.update, notification).catch(() => undefined)
      })
    },
    // 확장 갱신도 `session/update` 로 간다 — 확장 종류는 `sessionUpdate` 값으로 가른다(ADR-019).
    extension: (notification: OoAcpExtensionNotification) =>
      whenBound((client) => {
        void client.notify(methods.client.session.update, notification).catch(() => undefined)
      }),
    requestPermission: (request: AcpRequestPermissionRequest, signal?: AbortSignal) =>
      requireBound<AcpRequestPermissionResponse>(context, (client) =>
        client.request(methods.client.session.requestPermission, request, {
          cancellationSignal: signal
        })
      ),
    createElicitation: (request: AcpCreateElicitationRequest, signal?: AbortSignal) =>
      requireBound<AcpCreateElicitationResponse>(context, (client) =>
        client.request(methods.client.elicitation.create, request, {
          cancellationSignal: signal
        })
      )
  }
  return {
    sink,
    bind(connection) {
      context = connection.client
      for (const run of queued.splice(0)) run()
    },
    owned(next) {
      owner = next ?? ACP_NO_OWNER
    },
    drainOwners() {
      return owners.splice(0)
    }
  }
}

// 요청은 연결이 있어야 보낸다. 연결 전 요청은 허락되지 않은 것이다 — 묻지 못한 요청은 허락이 아니다(ADR-023).
function requireBound<T>(
  client: AgentContext | undefined,
  send: (client: AgentContext) => Promise<unknown>
): Promise<T> {
  if (!client)
    return Promise.reject(
      new AcpPortError({ code: ACP_METHOD_NOT_FOUND, message: 'Not connected' })
    )
  return send(client) as Promise<T>
}

/** 네이티브 세션 id 의 갱신을 Orcinus orca 세션 id 로 바꿔 보낸다(0348) — 다른 세션의 갱신은 그대로 둔다. */
export function aliasSessionSink(
  base: AcpClientSink,
  nativeId: string,
  sessionId: string
): AcpClientSink {
  const alias = <T extends { sessionId: string }>(value: T): T =>
    value.sessionId === nativeId ? { ...value, sessionId } : value
  const extension = base.extension
  return {
    ...base,
    update: (notification) => base.update(alias(notification)),
    // 백그라운드 사실은 몸통에 세션을 싣는다(0362 D-019) — 알림과 사실의 세션을 함께 바꾼다. 나머지 확장은 그대로 간다.
    extension: extension
      ? (notification) => {
          if (notification.update.sessionUpdate !== OO_BACKGROUND_FACT)
            return extension(notification)
          return extension({
            ...alias(notification),
            update: { ...notification.update, fact: alias(notification.update.fact) }
          })
        }
      : undefined
  }
}

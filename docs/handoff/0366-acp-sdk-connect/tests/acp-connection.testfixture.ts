// ACP 연결의 시험용 양 끝(0366 · ADR-030) — 여러 보호 시험이 함께 쓴다(설계 턴 작성, 구현자 수정 불가).
//
// SDK 앱만으로 만든다 — 프로덕션의 출력 · 채널 모듈을 쓰지 않으므로 그 모듈의 결함을 가리지 않는다.
// - `fakeAcpAgent` — 처리기 시험의 흉내 채널. 처리기가 보낸 요청을 받고, 채널이 내는 것을 연결로 보낸다.
// - `connectAcp` — 어댑터 시험의 client. 어댑터 채널을 연결해 요청을 보내고, 채널이 낸 것을 받는다. SDK 는 모르는 칸을 지우고
//   형식이 틀린 갱신을 버리므로, 채널이 낸 원문과 client 가 받은 값을 늘 대조한다 — 다르면 `settled()` 와 `run()` 이 던진다.
// - `tapAcp` — 조립 시험의 중계. 실제 어댑터와 실제 처리기 사이에서 처리기가 받는 갱신을 기록한다.
// 배달은 메시지마다 이벤트 루프 작업 하나다. 단언 전에 `settled()` 로 그때까지 보낸 것이 닿기를 기다린다.

import { deepStrictEqual } from 'node:assert/strict'
import type {
  AgentApp,
  AgentContext,
  ClientContext,
  CloseSessionRequest,
  InitializeRequest,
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
  AcpSetSessionConfigOptionResponse,
  AcpUpdateSessionNotification
} from '../../../shared/acp/v2'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { OoAcpExtensionNotification } from './acp-extensions'
import { agent, client, methods, PROTOCOL_VERSION, RequestError } from './acp-sdk'
import type { InterruptReceipt } from './turn'

const INFO = { name: 'orcinus-orca-test', version: '1' }
/** 모르는 확장 요청 — 답(-32601)이 오면 그 전에 같은 쪽이 보낸 것은 모두 닿았다. */
const SETTLED = '_test/settled'
// Orcinus orca 확장 요청(ADR-025 · ADR-030) — 연결로 오가는 이름과 모양을 시험이 직접 말한다.
const BACKGROUND_TOOL_CALL = '_com.orcinus-orca/tool_call/background'
const CANCEL_RESULT = '_com.orcinus-orca/session/cancel_result'
type BackgroundRequest = {
  method: typeof BACKGROUND_TOOL_CALL
  params: { sessionId: string; toolCallId: string }
}
type BackgroundResponse = { backgrounded: boolean }
type CancelResult = { stillQueued?: string[] }
const anyParams = <T>(params: unknown): T => params as T
/** 채널의 agent 앱(`LiveTurn.agent`). */
const agentOf = (live: object): AgentApp => {
  const { agent: app } = live as { agent?: AgentApp }
  if (!app) throw new Error('채널에 ACP agent 앱이 없다')
  return app
}

/** 채널이 낸 것을 받는 자리 — `extension` 은 `_` 로 시작하는 갱신이다. 묻는 함수가 없으면 그 메서드를 모르는 client 다. */
export interface AcpTestClient {
  update(notification: AcpUpdateSessionNotification): void
  extension?(notification: OoAcpExtensionNotification): void
  requestPermission?(
    request: AcpRequestPermissionRequest,
    signal?: AbortSignal
  ): Promise<AcpRequestPermissionResponse>
  createElicitation?(
    request: AcpCreateElicitationRequest,
    signal?: AbortSignal
  ): Promise<AcpCreateElicitationResponse>
}

/** 흉내 채널이 받는 요청 — 없는 메서드는 등록하지 않는다(-32601). */
export interface FakeAcpAgentHandlers {
  prompt?(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /** 돌려준 값이 `cancel_result` 의 답이고, 거부하면 그 답이 오류다. */
  cancel?(notification: AcpCancelSessionNotification): Promise<InterruptReceipt | undefined | void>
  setConfigOption?(
    request: AcpSetSessionConfigOptionRequest
  ): Promise<AcpSetSessionConfigOptionResponse>
  cancelTerminal?(request: AcpCancelTerminalRequest): Promise<AcpCancelTerminalResponse>
  cancelToolCall?(request: AcpCancelToolCallRequest): Promise<AcpCancelToolCallResponse>
  extension?(request: BackgroundRequest): Promise<BackgroundResponse>
  /** `session/close` — 처리기는 그 전에 `LiveTurn.close()` 를 부른다. 돌려준 약속이 풀려야 닫기에 답한다. */
  close?(request: CloseSessionRequest): void | Promise<void>
}

export interface FakeAcpAgent {
  /** 흉내 채널의 `LiveTurn.agent`. */
  agent: AgentApp
  /** 채널이 내는 것 — 연결되기 전에 낸 것은 연결 뒤 낸 차례로 간다. */
  client: Required<AcpTestClient>
  /** 처리기가 이 채널에 연결한 수 — 채널마다 하나다(0이면 아직 띄우지 않았다). */
  readonly connections: number
  /** 지금까지 채널이 낸 것이 모두 처리기에 닿은 뒤에 풀린다 — 연결하기 전이면 연결까지 기다리고, 닫혔으면 바로 풀린다. */
  settled(): Promise<void>
  /** 처리기의 `initialize` 요청 — client 가 알린 능력을 본다. */
  initialized: Promise<InitializeRequest>
}

export function fakeAcpAgent(handlers: FakeAcpAgentHandlers = {}): FakeAcpAgent {
  let context: AgentContext | undefined
  let connections = 0
  const held: ((to: AgentContext) => void)[] = []
  const send = (run: (to: AgentContext) => void): void => {
    if (context) run(context)
    else held.push(run)
  }
  const ask = <T>(run: (to: AgentContext) => Promise<T>): Promise<T> =>
    new Promise((resolve, reject) => send((to) => void run(to).then(resolve, reject)))
  const update = (notification: object): void =>
    send(
      (to) =>
        void to
          .notify(methods.client.session.update, notification as UpdateSessionNotification)
          .catch(() => undefined)
    )
  const cancels = new Map<string, Promise<InterruptReceipt | undefined | void>>()
  const initialized = Promise.withResolvers<InitializeRequest>()
  const app = agent({ name: INFO.name })
    .onRequest(methods.agent.initialize, () => ({
      protocolVersion: PROTOCOL_VERSION,
      info: INFO,
      capabilities: { session: {} }
    }))
    .onNotification(methods.agent.session.cancel, ({ params }) => {
      const result = Promise.resolve(handlers.cancel?.(params))
      result.catch(() => undefined)
      cancels.set(params.sessionId, result)
    })
    .onRequest(
      CANCEL_RESULT,
      anyParams<{ sessionId: string }>,
      async ({ params }): Promise<CancelResult> => {
        const receipt = await cancels.get(params.sessionId)
        return receipt ? { stillQueued: receipt.stillQueued } : {}
      }
    )
    .onRequest(methods.agent.session.close, async ({ params }) => {
      await handlers.close?.(params)
      return {}
    })
    .onConnect((connection) => {
      connections += 1
      connection.initialized.then(
        ({ request }) => {
          initialized.resolve(request)
          context = connection.client
          for (const run of held.splice(0)) run(context)
        },
        () => undefined
      )
    })
  const { prompt, setConfigOption, cancelTerminal, cancelToolCall, extension } = handlers
  if (prompt)
    app.onRequest(methods.agent.session.prompt, ({ params }) => prompt(params as AcpPromptRequest))
  if (setConfigOption)
    app.onRequest(methods.agent.session.setConfigOption, ({ params }) =>
      setConfigOption(params as AcpSetSessionConfigOptionRequest)
    )
  if (cancelTerminal)
    app.onRequest(methods.agent.terminal.cancel, ({ params }) => cancelTerminal(params))
  if (cancelToolCall)
    app.onRequest(methods.agent.toolCall.cancel, ({ params }) => cancelToolCall(params))
  if (extension)
    app.onRequest(BACKGROUND_TOOL_CALL, anyParams<BackgroundRequest['params']>, ({ params }) =>
      extension({ method: BACKGROUND_TOOL_CALL, params })
    )
  return {
    agent: app,
    client: {
      update,
      extension: update,
      requestPermission: (request, signal) =>
        ask(
          (to) =>
            to.request(methods.client.session.requestPermission, request, {
              cancellationSignal: signal
            }) as Promise<AcpRequestPermissionResponse>
        ),
      createElicitation: (request, signal) =>
        ask(
          (to) =>
            to.request(methods.client.elicitation.create, request, {
              cancellationSignal: signal
            }) as Promise<AcpCreateElicitationResponse>
        )
    },
    get connections() {
      return connections
    },
    settled: () =>
      ask((to) => to.request(SETTLED)).then(
        () => undefined,
        () => undefined
      ),
    initialized: initialized.promise
  }
}

/** 연결된 어댑터 채널에 보내는 요청 — 거부는 SDK `RequestError` 로 온다. */
export interface AcpTestAgent {
  prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /** `session/cancel` 알림과 그 결과. */
  cancel(notification: AcpCancelSessionNotification): Promise<InterruptReceipt | undefined>
  setConfigOption(
    request: AcpSetSessionConfigOptionRequest
  ): Promise<AcpSetSessionConfigOptionResponse>
  cancelTerminal(request: AcpCancelTerminalRequest): Promise<AcpCancelTerminalResponse>
  cancelToolCall(request: AcpCancelToolCallRequest): Promise<AcpCancelToolCallResponse>
  extension(request: BackgroundRequest): Promise<BackgroundResponse>
  /** `session/close` — 채널이 닫으며 낸 것까지 닿은 뒤에 풀린다. */
  close(): Promise<void>
  /** 지금까지 채널이 낸 것이 모두 이 client 에 닿은 뒤에 풀린다. 낸 원문과 받은 값이 다르면 던진다. */
  settled(): Promise<void>
}

type Message = { id?: unknown; method?: string; params?: unknown }

/** JSON 으로 옮긴 원문 — JSON 이 옮기지 못하는 값(클래스 객체 · 함수 · 유한하지 않은 수)은 그 자리에 적어 대조에서 드러낸다. */
const asJson = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, function (this: Record<string, unknown>, key, item: unknown) {
      const own = this[key]
      const plain =
        typeof own === 'object' && own !== null
          ? Array.isArray(own) || [Object.prototype, null].includes(Object.getPrototypeOf(own))
          : typeof own === 'number'
            ? Number.isFinite(own)
            : ['string', 'boolean', 'undefined', 'object'].includes(typeof own)
      return plain ? item : `[JSON 이 아닌 값: ${key}]`
    })
  )

/** 채널이 낸 알림 · 요청의 원문을 적는 연결. `verify` 는 마지막 `settled()` 까지의 원문이 `received` 와 다르면 던진다. */
function recordedPair(channel: AgentApp): {
  stream: { readable: ReadableStream; writable: WritableStream }
  verify(received: readonly Message[]): void
} {
  const sent: Message[] = []
  let settling: unknown
  let settledAt = 0
  const requests = new TransformStream({
    transform(message: Message, to) {
      if (message.method === SETTLED) settling = message.id
      to.enqueue(message)
    }
  })
  const updates = new TransformStream({
    transform(message: Message, to) {
      const { id, method, params } = message
      if (method === undefined) settledAt = id === settling ? sent.length : settledAt
      else if (!method.startsWith('$/')) sent.push(asJson({ method, params }) as Message)
      to.enqueue(message)
    }
  })
  channel.connect({ readable: requests.readable, writable: updates.writable })
  return {
    stream: { readable: updates.readable, writable: requests.writable },
    verify: (received) => {
      const arrived = JSON.parse(JSON.stringify(received)) as Message[]
      deepStrictEqual(arrived, sent.slice(0, Math.max(settledAt, arrived.length)))
    }
  }
}

export type ConnectedTurn<T extends LiveTurn = LiveTurn> = T & {
  acp: AcpTestAgent
  /** 채널 세션의 `session/cancel` — 처리기의 턴 중단과 같다. */
  interrupt(): Promise<InterruptReceipt | undefined>
}

/** 어댑터 채널을 시험 client 에 연결한다. `run()` 은 채널이 낸 것이 모두 client 에 닿은 뒤에 풀린다(`settled()` 와 같은 대조). */
export function connectAcp<T extends LiveTurn>(
  live: T,
  to: AcpTestClient = { update: () => undefined }
): ConnectedTurn<T> {
  const received: Message[] = []
  const { requestPermission, createElicitation } = to
  const app = client({ name: INFO.name })
    .onNotification(methods.client.session.update, ({ method, params }) => {
      received.push({ method, params })
      if (params.update.sessionUpdate.startsWith('_'))
        to.extension?.(params as OoAcpExtensionNotification)
      else to.update(params as AcpUpdateSessionNotification)
    })
    .onRequest(methods.client.session.requestPermission, ({ method, params, signal }) => {
      received.push({ method, params })
      if (!requestPermission) throw RequestError.methodNotFound(method)
      return requestPermission(params as AcpRequestPermissionRequest, signal)
    })
    .onRequest(methods.client.elicitation.create, ({ method, params, signal }) => {
      received.push({ method, params })
      if (!createElicitation) throw RequestError.methodNotFound(method)
      return createElicitation(params as AcpCreateElicitationRequest, signal)
    })
  const { stream, verify } = recordedPair(agentOf(live))
  const { agent: channel } = app.connect(stream)
  void channel
    .request(methods.agent.initialize, {
      protocolVersion: PROTOCOL_VERSION,
      info: INFO,
      capabilities: createElicitation ? { elicitation: { form: {} } } : {}
    })
    .catch(() => undefined)
  const cancel: AcpTestAgent['cancel'] = async (notification) => {
    void channel.notify(methods.agent.session.cancel, notification).catch(() => undefined)
    const { stillQueued } = await channel.request<CancelResult>(CANCEL_RESULT, {
      sessionId: notification.sessionId
    })
    return stillQueued ? { stillQueued } : undefined
  }
  const settled = (): Promise<void> =>
    channel.request(SETTLED).then(
      () => undefined,
      () => verify(received)
    )
  return {
    ...live,
    acp: {
      prompt: (request) =>
        channel.request(methods.agent.session.prompt, request) as Promise<AcpPromptResponse>,
      cancel,
      setConfigOption: (request) =>
        channel.request(
          methods.agent.session.setConfigOption,
          request
        ) as Promise<AcpSetSessionConfigOptionResponse>,
      cancelTerminal: (request) => channel.request(methods.agent.terminal.cancel, request),
      cancelToolCall: (request) => channel.request(methods.agent.toolCall.cancel, request),
      extension: ({ method, params }) => channel.request<BackgroundResponse>(method, params),
      close: () => channel.request(methods.agent.session.close, { sessionId: '' }).then(() => {}),
      settled
    },
    interrupt: () => cancel({ sessionId: '' }),
    run: async () => {
      try {
        return await live.run()
      } finally {
        await settled()
      }
    }
  }
}

/** 채널이 낸 갱신을 `to` 에 보이고 처리기로 넘긴다. 나머지 요청·알림·취소는 양쪽으로 그대로 넘긴다. */
export function tapAcp<T extends LiveTurn>(
  live: T,
  to: Pick<AcpTestClient, 'update' | 'extension'>
): T {
  let processor!: AgentContext
  let channel!: ClientContext
  const inner = client({ name: INFO.name })
    .onNotification(methods.client.session.update, ({ params }) => {
      if (params.update.sessionUpdate.startsWith('_'))
        to.extension?.(params as OoAcpExtensionNotification)
      else to.update(params as AcpUpdateSessionNotification)
      void processor.notify(methods.client.session.update, params).catch(() => undefined)
    })
    .onRequest('*', ({ method, params, signal }) =>
      processor.request(method, params, { cancellationSignal: signal })
    )
  const outer = agent({ name: INFO.name })
    .onRequest(methods.agent.initialize, ({ params }) =>
      channel.request(methods.agent.initialize, params)
    )
    .onNotification('*', ({ method, params }) => channel.notify(method, params))
    .onRequest('*', ({ method, params, signal }) =>
      channel.request(method, params, { cancellationSignal: signal })
    )
    .onConnect((connection) => {
      processor = connection.client
      const relayed = inner.connect(agentOf(live))
      channel = relayed.agent
      connection.signal.addEventListener('abort', () => relayed.close(), { once: true })
    })
  return { ...live, agent: outer }
}

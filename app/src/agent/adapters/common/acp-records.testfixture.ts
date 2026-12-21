import { client, methods } from './acp-sdk'
import { ACP_AGENT_INFO, ACP_PROTOCOL_VERSION } from './acp-connection'
import {
  OO_ACP_FLUSH,
  OO_BACKGROUND_FACT,
  OO_PROVIDER_MESSAGE,
  type OoBackgroundFactUpdate,
  type OoProviderMessageUpdate,
  type OoProviderRecord
} from './acp-extensions'
import type { LiveTurn, SessionAdapter } from '../../../node/adapters/common/types'
import type { BackgroundFact } from '../../../shared/background-task'
import type { TurnRequest } from './turn'
import type { AcpClientSink } from './acp-port'
import type { AcpCreateElicitationRequest, AcpRequestPermissionRequest } from '../../../shared/acp/v2'

/** 받은 `session/update` 몸통 한 건 — ACP 내용 갱신과 확장 갱신이 받은 차례대로 든다. */
export interface AcpUpdateBody {
  readonly sessionId: string
  readonly update: { readonly sessionUpdate: string; readonly [key: string]: unknown }
}

export interface ProviderRecordTap {
  /** 받은 원본 메시지 기록(받은 차례). */
  readonly records: OoProviderRecord[]
  /** 받은 백그라운드 사실(0362 D-019 · 받은 차례). */
  readonly facts: BackgroundFact[]
  /** 받은 `session/update` 몸통 전부(0362 D-003 · 받은 차례). 확장 갱신도 같은 줄에 든다. */
  readonly updates: AcpUpdateBody[]
  /** 배치를 다 읽은 뒤 부른다 — 전달 경계를 기다린 뒤 `records` 를 돌려준다. */
  settle(): Promise<OoProviderRecord[]>
  /** 같은 연결로 agent 에 요청한다 — 설정 메서드 시험이 갱신을 받는 연결을 그대로 쓴다(0362 D-004). */
  request(method: string, params?: unknown): Promise<unknown>
}

/**
 * 원본 메시지 기록(0362 D-007)과 백그라운드 사실(D-019)을 처리기가 받는 길로 잡는다 — 채널의 agent 앱에 client 를 잇고 프로토콜을 연다.
 * 배치를 읽기 **전에** 부른다: 연결 전에 쌓인 갱신은 잇는 순간 보내지는데, 프로토콜이 열리기 전이라 client 가 버린다
 * (처리기도 같은 순서 — 잇고 `initialize` 를 기다린 뒤 배치를 읽는다).
 */
export async function tapProviderRecords(
  live: LiveTurn,
  onUpdate?: (body: AcpUpdateBody) => void,
  answers?: Pick<AcpClientSink, 'requestPermission' | 'createElicitation'>
): Promise<ProviderRecordTap> {
  if (!live.agent) throw new Error('live turn has no agent app')
  const records: OoProviderRecord[] = []
  const facts: BackgroundFact[] = []
  const updates: AcpUpdateBody[] = []
  let app = client()
  if (answers?.requestPermission) {
    const ask = answers.requestPermission
    app = app.onRequest(methods.client.session.requestPermission, ({ params, signal }) =>
      ask(params as AcpRequestPermissionRequest, signal) as never
    )
  }
  if (answers?.createElicitation) {
    const ask = answers.createElicitation
    app = app.onRequest(methods.client.elicitation.create, ({ params, signal }) =>
      ask(params as AcpCreateElicitationRequest, signal) as never
    )
  }
  const connection = app
    .onNotification(methods.client.session.update, ({ params }) => {
      const body = params as { sessionId: string; update?: { sessionUpdate?: string } }
      if (body.update?.sessionUpdate !== undefined) {
        const entry = {
          sessionId: body.sessionId,
          update: body.update as AcpUpdateBody['update']
        }
        updates.push(entry)
        onUpdate?.(entry)
      }
      const update = body.update
      if (update?.sessionUpdate === OO_BACKGROUND_FACT) {
        facts.push((update as OoBackgroundFactUpdate).fact)
        return
      }
      if (update?.sessionUpdate !== OO_PROVIDER_MESSAGE) return
      const record = update as OoProviderMessageUpdate
      records.push({
        type: 'provider.message',
        sessionId: record.providerSessionId,
        source: record.source,
        raw: record.raw,
        ...(record.interpretationErrors
          ? { interpretationErrors: record.interpretationErrors }
          : {})
      })
    })
    .connect(live.agent)
  await connection.agent.request(methods.agent.initialize, {
    protocolVersion: ACP_PROTOCOL_VERSION,
    info: ACP_AGENT_INFO,
    capabilities: {}
  })
  // 같은 턴의 요청은 이 연결로 부른다 — 갱신과 요청이 한 client 를 쓴다(0362 D-004).
  const peer: AcpPeer = {
    request: (m, p) => connection.agent.request(m as never, p as never),
    notify: (m, p) => connection.agent.notify(m as never, p as never)
  }
  peers.set(live, Promise.resolve(peer))
  // 연결된 뒤의 요청은 같은 동기 구간에서 나간다 — 묶음(같은 차례의 prompt)이 microtask 사이로 갈리지 않게.
  ready.set(live, peer)
  return {
    records,
    facts,
    updates,
    request: (method, params) => connection.agent.request(method as never, params as never),
    async settle() {
      await connection.agent.request(OO_ACP_FLUSH, {})
      return records
    }
  }
}

/**
 * 어댑터 한 턴의 ACP 갱신을 끝까지 모은다 — 배치 순회(`live.eventBatches`)를 대신한다(0362 D-003).
 * 실패로 끝난 `finished` 는 거부되므로 여기서는 삼키고, 실패는 idle 갱신의 `_meta` 로 읽는다.
 */
export async function collectAcpTurn(live: LiveTurn): Promise<{
  readonly updates: readonly AcpUpdateBody[]
  readonly records: OoProviderRecord[]
  readonly facts: BackgroundFact[]
}> {
  const tap = await tapProviderRecords(live)
  await live.finished.catch(() => undefined)
  await tap.settle()
  return { updates: tap.updates, records: tap.records, facts: tap.facts }
}

// ── 잡힌 턴(held) ─────────────────────────────────────────────────────────
// SDK mock 의 스트림은 `sendMessage` 가 도는 동안 바로 메시지를 내므로, 연결이 `initialize` 를 끝내기 전에 나간 갱신은
// 처리기 쪽 client 가 버린다. 잡힌 턴은 mock 의 스트림 시작에서 `acpStreamGate()` 를 기다리게 하고, 수집기가
// 연결과 `initialize` 를 끝낸 뒤에 푼다. 잡히지 않은 턴은 기다리지 않는다.
const STREAM_HOLD = Symbol.for('orcinus-orca.test.acp-stream-hold')

interface StreamHold {
  readonly promise: Promise<void>
  release(): void
}

type HoldSlot = { [STREAM_HOLD]?: StreamHold }

/** mock 의 SDK 스트림 시작에서 부른다 — 바로 다음에 시작한 스트림 하나만 잡는다(잡힌 턴이 아니면 즉시 돌아온다). */
export async function acpStreamGate(): Promise<void> {
  const slot = globalThis as unknown as HoldSlot
  const hold = slot[STREAM_HOLD]
  slot[STREAM_HOLD] = undefined
  if (hold) await hold.promise
}

/** 턴 하나의 시작 — 준비 → 보내기를 하고, 스트림은 수집기가 붙고 `initialize` 가 끝난 뒤에야 흐른다. */
export async function startHeldAcpTurn(
  adapter: {
    prepareTurn?(req: TurnRequest, signal: AbortSignal): Promise<unknown>
    sendMessage(req: TurnRequest & { prepared?: unknown }): LiveTurn
  },
  req: TurnRequest
): Promise<{
  readonly live: LiveTurn
  /** 수집기를 붙인다(한 번만) — 붙이면서 스트림을 흘린다. 붙인 뒤의 갱신은 `onUpdate` 로 온다. */
  attach(
    onUpdate?: (body: AcpUpdateBody) => void,
    /** 승인·요청 응답(requestPermission 등)을 같은 연결로 답한다. */
    answers?: Pick<AcpClientSink, 'requestPermission' | 'createElicitation'>
  ): Promise<ProviderRecordTap>
  /** 턴을 끝까지 흘리고 모인 것을 돌려준다. */
  collect(): Promise<{
    readonly updates: readonly AcpUpdateBody[]
    readonly records: OoProviderRecord[]
    readonly facts: BackgroundFact[]
  }>
  /** 조건에 맞는 갱신이 올 때까지 기다린다 — 끝나지 않는 턴의 준비 상태를 잡을 때 쓴다. */
  until(predicate: (body: AcpUpdateBody) => boolean): Promise<AcpUpdateBody>
}> {
  let release!: () => void
  const hold: StreamHold = {
    promise: new Promise<void>((resolve) => (release = resolve)),
    release: () => release()
  }
  ;(globalThis as unknown as HoldSlot)[STREAM_HOLD] = hold
  let live: LiveTurn
  try {
    const prepared = await adapter.prepareTurn?.(req, req.signal ?? new AbortController().signal)
    live = adapter.sendMessage(prepared === undefined ? req : { ...req, prepared })
  } catch (error) {
    ;(globalThis as unknown as HoldSlot)[STREAM_HOLD] = undefined
    release()
    throw error
  }
  let tap: Promise<ProviderRecordTap> | undefined
  const attach = (
    onUpdate?: (body: AcpUpdateBody) => void,
    answers?: Pick<AcpClientSink, 'requestPermission' | 'createElicitation'>
  ): Promise<ProviderRecordTap> => {
    tap ??= (async () => {
      const connected = await tapProviderRecords(live, onUpdate, answers)
      hold.release()
      return connected
    })()
    return tap
  }
  return {
    live,
    attach,
    async collect() {
      const connected = await attach()
      await live.finished.catch(() => undefined)
      await connected.settle()
      return { updates: connected.updates, records: connected.records, facts: connected.facts }
    },
    async until(predicate) {
      let found: AcpUpdateBody | undefined
      let wake!: () => void
      const arrived = new Promise<void>((resolve) => (wake = resolve))
      await attach((body) => {
        if (found || !predicate(body)) return
        found = body
        wake()
      })
      await Promise.race([arrived, live.finished.catch(() => undefined)])
      if (!found) throw new Error('turn ended before the awaited update arrived')
      return found
    }
  }
}

interface AcpPeer {
  request(method: string, params?: unknown): Promise<unknown>
  notify(method: string, params?: unknown): Promise<void>
}

const peers = new WeakMap<LiveTurn, Promise<AcpPeer>>()
const ready = new WeakMap<LiveTurn, AcpPeer>()

/**
 * 턴의 ACP 요청(옛 `live.acp.X` 자리) — 같은 턴이면 같은 시험 client 를 쓴다(0362 D-004 — 처리기 대신 부른다).
 * 옛 설정 메서드는 SDK 메서드 상수로 부른다: `acpCall(live, methods.agent.session.setConfigOption, {...})`.
 */
export function acpCall(live: LiveTurn, method: string, params?: unknown): Promise<unknown> {
  const sync = ready.get(live)
  if (sync) return sync.request(method, params)
  let peer = peers.get(live)
  if (!peer) {
    peer = connectAcpPeer(live)
    peers.set(live, peer)
  }
  return peer.then((p) => p.request(method, params))
}

/** 턴의 ACP 알림(옛 `live.acp.cancel` 자리) — `session/cancel` 은 알림이라 요청으로 부르지 않는다. */
export async function acpNotify(live: LiveTurn, method: string, params?: unknown): Promise<void> {
  const sync = ready.get(live)
  if (sync) return sync.notify(method, params)
  let peer = peers.get(live)
  if (!peer) {
    peer = connectAcpPeer(live)
    peers.set(live, peer)
  }
  return (await peer).notify(method, params)
}

/** 턴의 agent 앱에 시험용 client 를 잇고 `initialize` 를 끝낸 뒤 agent 쪽 요청자를 돌려준다(0362 D-004 — 처리기 대신 부른다). */
export async function connectAcpPeer(live: LiveTurn): Promise<AcpPeer> {
  if (!live.agent) throw new Error('live turn has no agent app')
  const connection = client().connect(live.agent)
  await connection.agent.request(methods.agent.initialize, {
    protocolVersion: ACP_PROTOCOL_VERSION,
    info: ACP_AGENT_INFO,
    capabilities: {}
  })
  const peer: AcpPeer = {
    request: (method, params) => connection.agent.request(method as never, params as never),
    notify: (method, params) => connection.agent.notify(method as never, params as never)
  }
  ready.set(live, peer)
  return peer
}

/** 옛 `acpClient` 시험 자리 — client 를 같은 턴의 갱신·요청 상대로 붙인 요청(0362 D-003·D-004). */
export interface ClientTurnRequest extends TurnRequest {
  acpClient?: AcpClientSink
}

/**
 * 턴을 시작하고, 주어진 client 를 같은 연결의 갱신·요청 상대로 붙인다. 붙인 뒤의 갱신은 client 가 받은 차례대로 받는다.
 * 끝은 `finishTurn` 으로 기다린다.
 */
export async function startWithClient(
  adapter: Pick<SessionAdapter, 'sendMessage' | 'prepareTurn'>,
  req: ClientTurnRequest
): Promise<LiveTurn> {
  const { acpClient, ...turn } = req
  const live = await startTurn(adapter, turn)
  if (acpClient) {
    await tapProviderRecords(
      live,
      ({ sessionId, update }) => acpClient.update({ sessionId, update } as never),
      acpClient
    )
  }
  return live
}

/** 턴을 끝까지 흘리고, 붙은 연결에 쌓인 갱신을 다 보낼 때까지 기다린다. */
export async function finishTurn(live: LiveTurn): Promise<void> {
  await live.finished.catch(() => undefined)
  if (peers.has(live)) await acpCall(live, OO_ACP_FLUSH, {})
}

// 런타임의 cold spawn 순서(준비 → `sendMessage` → 첫 입력 수락)를 그대로 밟는다 — `prepared.testfixture` 와 같다.
async function startTurn(
  adapter: Pick<SessionAdapter, 'sendMessage' | 'prepareTurn'>,
  req: TurnRequest
): Promise<LiveTurn> {
  const prepared = await adapter.prepareTurn?.(req, req.signal ?? new AbortController().signal)
  const live = adapter.sendMessage(prepared === undefined ? req : { ...req, prepared })
  if (live.submitInitial) {
    try {
      const outcome = await live.submitInitial(req.signal)
      if (outcome.kind !== 'accepted') throw new Error(outcome.kind)
    } catch (error) {
      live.close()
      throw error
    }
  }
  return live
}

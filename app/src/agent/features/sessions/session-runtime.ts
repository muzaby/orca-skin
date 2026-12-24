import type {
  BackgroundEventSource,
  BackgroundFact,
  ProviderMessageRecord
} from '../../../shared/background-task'
import type { NativeResources } from '../../../shared/native-resources'
import type { NormalizedPermissionMode } from '../../../shared/permission-mode'
import type { SessionSchedule } from '../../../shared/session-schedules'
import {
  harnessEnvFingerprint,
  type ResolvedHarnessSettings
} from '../../adapters/common/harness-config'
import type { RuntimeToolContext } from '../../../data/adapters/common/runtime-tools'
import { McpAdmissionError, type TurnRequest } from '../../adapters/common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { ManagedRuntime, RuntimeSessionAdapter } from '../../../node/contracts/ports'
import type { ClassifiedError } from '../../../shared/ipc'
import {
  acpOf,
  capturedOutputEvent,
  channelStateOf,
  failureOf,
  isBackgroundScoped,
  isQuiet,
  retractedToolOf,
  sessionEventOfAcp,
  toolFinalOf,
  toolStartOf,
  unboundFailureEvent,
  type ProcessorEvent,
  type PromptInserted
} from '../../contracts/session-facts'
import {
  SessionRuntimeStatus,
  type AbortCause,
  type SessionRuntimeState
} from '../../contracts/session-state'
import { reportError } from '../../../node/infra/error-report'
import { getLogger } from '../../../node/infra/log/registry'
import {
  ACP_INVALID_PARAMS,
  acpPromptUnsent,
  type AcpPromptUnsent
} from '../../adapters/common/acp-port'
import { acpPromptRequest, type AcpPromptInput } from '../../adapters/common/acp-prompt'
import {
  acpUserAction,
  acpUserResponse,
  type AcpUserRequest,
  type AcpUserResponse
} from '../../adapters/common/acp-requests'
import { ACP_CONFIG_DEFAULT } from '../../adapters/common/acp-config'
import {
  isOoAcpExtension,
  OO_BACKGROUND_FACT_UPDATE,
  OO_OUTPUT_CAPTURED_UPDATE,
  OO_PROVIDER_MESSAGE_UPDATE,
  OO_SCHEDULES_UPDATE,
  type OoAcpExtensionUpdate,
  type OoAcpSessionNotification
} from '../../adapters/common/acp-extensions'
import { methods, RequestError } from '../../adapters/common/acp-sdk'
import { connectAcpChannel, type AcpChannel, type AcpChannelHandlers } from './acp-channel'
import {
  createAcpSessionState,
  type AcpSessionObservers,
  type AcpSessionState
} from './acp-session-state'

// 프레임 위임 키 — **채널보다 짧은 수명(체인·턴)을 캡처한 콜백의 정본 목록**이다. 채널은 체인보다
// 오래 살므로 이 콜백들은 spawn 시점 값으로 굳으면 안 되고, 매 send/listen 마다 갈아끼워야 한다.
// 권한 관측 콜백은 어댑터에 넘어가 고정 래퍼를 거치고(`wrapRequest`), 나머지는 Runtime이 읽는다.
const FRAME_DELEGATE_KEYS = [
  'requestApproval',
  'captureInterruptReceipt',
  'onChannelRetired',
  'onChannelFailed',
  'onSessionSchedules',
  'onPermissionModeChanged',
  'onProviderEvent'
] as const

type FrameDelegateKey = (typeof FRAME_DELEGATE_KEYS)[number]
type FrameDelegate = Pick<TurnRequest, FrameDelegateKey>

// 어댑터로 넘어가는 부분집합 — 나머지는 Runtime 내부 소비라 요청에 실리지 않는다.
const ADAPTER_DELEGATE_KEYS = [
  'onPermissionModeChanged'
] as const satisfies readonly FrameDelegateKey[]

// 요청에서 프레임 위임만 골라낸다. **요청을 처음부터 재조립하는 경로**(listen 은 원 request 를
// spread 하면 base64 첨부가 분 단위로 살아남아 최소 리터럴로 짓는다, 0149)가 위임을 절반만
// 넘기지 않도록, 그 목록을 손으로 나열하는 대신 여기서 받아 간다.
export function pickFrameDelegates(req: TurnRequest): FrameDelegate {
  const picked: Record<string, unknown> = {}
  for (const key of FRAME_DELEGATE_KEYS) {
    if (req[key] !== undefined) picked[key] = req[key]
  }
  return picked as FrameDelegate
}

// close 정책 2종(decision ⑳ → 0067 개정) — 'persistent' 는 **장수명 세션 채널**: 어댑터가
// pushTurn 을 구현하면 한 번의 spawn(query/서브프로세스)이 세션 수명(LRU 축출·프로그램 종료·
// respawn 경계·에러) 동안 살아남아 후속 턴을 이어받는다. 'oneshot' 또는 pushTurn 미구현
// 어댑터(mock)는 턴-스코프(매 턴 fresh)로 동작한다.
export type ClosePolicy = 'oneshot' | 'persistent'

class ChannelToolContext implements RuntimeToolContext {
  readonly cwd: string
  readonly extraDirs: readonly string[]
  private controller = new AbortController()
  private readonly lifetimeController = new AbortController()
  private closed = false
  private confirmedSession: string | null = null
  private readonly ready: Promise<string | null>
  private resolveReady!: (sessionId: string | null) => void

  constructor(private readonly request: Pick<TurnRequest, 'sessionId' | 'cwd' | 'extraDirs'>) {
    this.cwd = request.cwd
    this.extraDirs = Object.freeze([...(request.extraDirs ?? [])])
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve
    })
  }

  getSignal(): AbortSignal {
    return this.controller.signal
  }

  getLifetimeSignal(): AbortSignal {
    return this.lifetimeController.signal
  }

  waitForSession(signal: AbortSignal): Promise<string> {
    if (this.closed || signal.aborted)
      return Promise.reject(new Error('runtime tool context closed'))
    return new Promise((resolve, reject) => {
      const abort = (): void => reject(new Error('runtime tool preparation cancelled'))
      signal.addEventListener('abort', abort, { once: true })
      void this.ready.then((sessionId) => {
        signal.removeEventListener('abort', abort)
        if (this.closed || signal.aborted || !sessionId) {
          reject(new Error('runtime tool context closed'))
        } else {
          resolve(sessionId)
        }
      })
    })
  }

  confirm(sessionId: string): void {
    if (this.closed || !sessionId || this.confirmedSession !== null) return
    if (this.request.sessionId && this.request.sessionId !== sessionId) return
    this.confirmedSession = sessionId
    this.resolveReady(sessionId)
  }

  interrupt(): void {
    if (this.closed) return
    this.controller.abort()
    this.controller = new AbortController()
  }

  cancelUnconfirmed(): void {
    if (this.confirmedSession === null) this.close()
  }

  close(): void {
    this.closed = true
    this.controller.abort()
    this.lifetimeController.abort()
    this.resolveReady(null)
  }
}

// 중단했거나 버린 응답에서 남기는 채널 갱신 — 설정 · 알림 · 백그라운드 표시와 그 응답을 닫는 끝뿐이다. 다음 프레임이 앞에
// 싣는다. 그 응답의 본문(넘긴 입력의 삽입 포함)과 끝 사유 없는 실패는 다음 턴의 것이 아니다.
function outlivesResponse(event: ProcessorEvent): boolean {
  const state = channelStateOf(event)
  if (state) return state.stopReason !== undefined
  return isQuiet(event) && acpOf(event)?.sessionUpdate !== 'user_message'
}

// 처리기가 보낸 prompt 와 하네스 삽입의 대조(0354 · ADR-022) — 채널마다 하나다. ACP 표준대로 messageId 는 prompt
// 응답으로만 안다: 삽입(`user_message`)이 응답보다 먼저 오면 그 표지는 응답을 기다리고, 처리기 prompt 가 모두 끝났는데도
// 짝이 없으면 아무것도 내지 않는다(처리기 prompt 의 삽입이 아니다).
class InsertionCorrelation {
  private outstanding = 0
  private readonly responded = new Map<string, OutgoingPrompt>()
  private readonly awaiting = new Map<
    string,
    { sessionId: string; resolve(event: PromptInserted | undefined): void }
  >()

  sent(): void {
    this.outstanding += 1
  }

  respond(messageId: string, prompt: OutgoingPrompt): void {
    const waiting = this.awaiting.get(messageId)
    if (!waiting) {
      this.responded.set(messageId, prompt)
      return
    }
    this.awaiting.delete(messageId)
    waiting.resolve(insertedEvent(waiting.sessionId, messageId, prompt))
  }

  settled(): void {
    this.outstanding = Math.max(0, this.outstanding - 1)
    if (this.outstanding === 0) this.release()
  }

  // 채널 세션의 삽입 — 처리기 prompt 의 것일 수 있으면 표지(promise), 아니면 undefined.
  inserted(sessionId: string, messageId: string): Promise<PromptInserted | undefined> | undefined {
    const prompt = this.responded.get(messageId)
    if (prompt) {
      this.responded.delete(messageId)
      return Promise.resolve(insertedEvent(sessionId, messageId, prompt))
    }
    if (this.outstanding === 0) return undefined
    return new Promise((resolve) => this.awaiting.set(messageId, { sessionId, resolve }))
  }

  // 채널이 내려간다 — 기다리던 표지는 아무것도 내지 않는다.
  reset(): void {
    this.outstanding = 0
    this.responded.clear()
    this.release()
  }

  private release(): void {
    for (const waiting of this.awaiting.values()) waiting.resolve(undefined)
    this.awaiting.clear()
  }
}

// 확정 신호(0354) — uuid = 대기 배치 키 · nativeMessageId = 삽입 messageId.
function insertedEvent(
  sessionId: string,
  messageId: string,
  prompt: OutgoingPrompt
): PromptInserted {
  return {
    type: 'processor.inserted',
    sessionId,
    text: prompt.input.text,
    nativeMessageId: messageId,
    ...(prompt.key !== undefined ? { uuid: prompt.key } : {})
  }
}

// 넘기지 않은 prompt 의 거부(0353) — 프레임 소비자(runAttempt)가 다음 길을 고른다. `rejection` 은 채널이 답한 ACP 오류다.
class PromptUnsent extends Error {
  constructor(
    readonly unsent: AcpPromptUnsent,
    readonly rejection: RequestError
  ) {
    super(rejection.message)
    this.name = 'PromptUnsent'
  }
}

// 채널이 받지 않는 값(-32602).
const isInvalidParams = (error: unknown): boolean =>
  error instanceof RequestError && error.code === ACP_INVALID_PARAMS

// 처리기가 보내는 prompt 하나 — 요청 키는 대기 배치 uuid(echo 상관키)다.
interface OutgoingPrompt {
  key: string | undefined
  input: AcpPromptInput
}

// 프레임 항목 — 이벤트 또는 삽입 표지(0354). 표지는 prompt 응답으로 배치를 찾을 때까지 그 뒤 항목을 붙든다.
type FrameEntry = { event: ProcessorEvent } | { pending: Promise<PromptInserted | undefined> }

// 턴 프레임 — 채널의 세션 이벤트를 밀어넣고(consumer 는 TurnCoordinator) 구간의 끝에서 닫히는 큐.
// streaming-input 과 같은 wake 패턴. fail 은 채널 실행의 예외를 프레임 소비자에게 전파한다.
class Frame {
  // 이 턴의 실패를 이미 실었는가 — 채널이 알린 실패가 있으면 그 뒤에 온 prompt 거부는 이 턴의 결과가 아니다.
  failed = false
  private readonly queue: FrameEntry[] = []
  private done = false
  private error: unknown = null
  private wake: (() => void) | null = null

  push(entry: FrameEntry): void {
    if (this.done) return
    this.queue.push(entry)
    if ('event' in entry && failureOf(entry.event) !== undefined) this.failed = true
    this.signal()
  }

  // 닫은 뒤에도 이미 도착한 이벤트는 그대로 배달한다 — 사용자 취소도 같다(부분 답변의 꼬리와 사용량을 잃지 않는다).
  end(): void {
    this.done = true
    this.signal()
  }

  fail(err: unknown): void {
    this.error = err
    this.end()
  }

  private signal(): void {
    this.wake?.()
    this.wake = null
  }

  async *iterate(): AsyncIterable<ProcessorEvent> {
    while (true) {
      while (this.queue.length > 0) {
        const entry = this.queue.shift()!
        const event = 'pending' in entry ? await entry.pending : entry.event
        if (event) yield event
      }
      if (this.done) {
        if (this.error != null) throw this.error
        return
      }
      await new Promise<void>((resolve) => {
        if (this.done || this.queue.length > 0) {
          resolve()
          return
        }
        this.wake = resolve
      })
    }
  }
}

// 채널을 띄울 때의 값 — 호출자(chat-turn)가 다음 턴에 같은 채널을 쓸 수 있는지 비교한다. 내용은 해석하지 않는다(0016 중립).
interface SpawnedWith {
  // 0125: 채널 spawn 시 어댑터에 주입된 providerSettings 의 불투명 기록.
  settings: ResolvedHarnessSettings | undefined
  // 채널이 마지막으로 받은 model(0352 D-003) — 권한 판단·표시에 쓰이며, 같은 공급자 안 모델 변경은
  // 채널을 다시 띄우지 않고 `setConfig` 로 바꾼다.
  model: string | undefined
  permissionModel: string | undefined
  // 0188 — spawn 당시 최종 env 의 비교값. secret 원문이 들어 있어 진단으로 노출하지 않는다.
  fingerprint: string
  runtimeToolsRevision: number | undefined
  managedMcpRevision: number | undefined
  agentProfileKey: string | undefined
}

// 채널 하나의 상태(0366 · ADR-030) — 띄우기 전 준비 신호부터 닫으며 낸 마지막 갱신까지 그 채널의 것만 든다. 처리기는 채널을
// 내리는 순간 새 자리로 옮기고, 내린 채널은 남은 갱신을 자기 상태로 마저 받는다.
class Channel {
  // 채널 신호 — spawn 시 어댑터에 넘기는 유일한 abort 신호(턴 신호와 분리, 0067). 채널 폐기에서만 끊는다. 턴 취소는
  // interrupt 경로(markAborted)로 채널을 살린다.
  readonly controller = new AbortController()
  // 띄운 하네스와 그 ACP 연결 — 띄우기 전에는 없다.
  live: LiveTurn | null = null
  port: AcpChannel | null = null
  // 장수명 채널인가(0067). 턴-스코프(mock/oneshot)는 거짓이고, 응답이 끝나면 내린다.
  persistent = false
  token: number | null = null
  tools: ChannelToolContext | null = null
  spawned: SpawnedWith | undefined
  // 0350 — 하네스의 foreground 상태(`state_update`). 응답 중 판단과 구간의 끝을 이 값으로 정한다 —
  // endListenFrame 밸브 · chat-turn 의 "유휴 채널에서만" · 잔여 버림이 읽는다.
  readonly acp: AcpSessionState
  // 처리기 prompt 와 삽입의 대조(0354).
  readonly insertions = new InsertionCorrelation()
  readonly mcpCalls = new Set<string>()
  frame: Frame | null = null
  // 0136 — 현재 프레임이 listen 프레임(입력 push 없는 소비)인가. endListenFrame 릴리즈 밸브가
  // 일반 턴 프레임을 오폐쇄하지 않도록 참조를 구분해 든다.
  listenFrame: Frame | null = null
  // 프레임 조기 이탈(취소/스톨) 후 그 턴의 잔여 이벤트를 구간의 끝까지 드랍하는 상태. draining
  // 중 send 가 오면 이벤트 소속을 구분할 수 없으므로 채널을 teardown 하고 respawn 한다(안전 열화).
  draining = false
  schedules: readonly SessionSchedule[] = []
  pendingWakeup = false
  scheduleSessionId: string | null = null
  // 백그라운드 사실의 마지막 원천 — 채널을 내릴 때 연결 종료 사실의 세대 · 차례다.
  source: BackgroundEventSource | undefined
  sourceSessionId: string | undefined
  // 내린 뒤 — 내린 순간의 위임(그 뒤 다음 턴이 위임을 갈아끼운다), 구간이 끝나 닫기를 기다리는 프레임, 강제로 내렸는가,
  // 마감할 프레임이 던질 실패.
  delegate: FrameDelegate | undefined
  endedFrame: Frame | null = null
  discarded = false
  failure: unknown = null
  // 관찰자가 실패한 채널은 그 실패로 끝난다 — 그 뒤에 낸 것은 버린다(0363 D-041).
  observerFailed = false

  constructor(observers: AcpSessionObservers) {
    this.acp = createAcpSessionState(observers)
  }
}

// SessionRuntime: send() 1회 = 턴 프레임 1개(retry 정책은 TurnCoordinator 소유 — 프레임 에러 시
// send() 재호출 = respawn+resume 콜드 패스). 0067: persistent + pushTurn 어댑터는 **채널 하나**를
// 계속 돌리며(`run`) 그 ACP 갱신을 프레임(1 프레임=1 턴)으로 절단한다(0364) — 구간의 끝에서
// 프레임만 닫고 채널(live)은 유지. 프레임 밖 도착 이벤트(CLI 자동 픽업 턴)는 unframed 버퍼에
// 쌓였다가 다음 openFrame() 이 프레임 안으로 흘린다(자동 연속 턴 오픈은 chat-turn 의
// pendingMessages 폴링이 담당).
export class SessionRuntime implements ManagedRuntime {
  private readonly status = new SessionRuntimeStatus()
  // 지금 채널 — 띄우기 전에도 자리가 있다(준비 신호 · 도구 문맥).
  private channel = this.newChannel()
  // 내리는 중인 채널 — 닫으며 낸 갱신을 다 받으면 풀린다. 새 채널은 그 뒤에 띄운다.
  private retiring: { channel: Channel; settled: Promise<void> } | null = null
  private nextChannelToken = 0
  // 프레임 밖 적체 — 받은 차례대로 두고, 그 항목에서 구간이 끝났는지(포트 idle)를 함께 둔다(0350). 조용한 항목(상태 ·
  // 설정 · 알림 · 백그라운드 표시)은 받을 턴을 만들지 않고, 다음에 열리는 프레임이 먼저 싣는다.
  private unframed: { entry: FrameEntry; ended: boolean; quiet: boolean }[] = []

  get hasSchedules(): boolean {
    const { schedules, pendingWakeup } = this.channel
    return this.channelAlive && (schedules.length > 0 || pendingWakeup)
  }
  private configurationFlight: Promise<unknown> | undefined
  private readonly channelActivityListeners = new Set<() => void>()

  /** 채널 소유권과 별개인 즉시 입력 가능 상태의 변화. 구독 수명은 호출 체인이 소유한다. */
  subscribeChannelActivity(listener: () => void): () => void {
    this.channelActivityListeners.add(listener)
    return () => this.channelActivityListeners.delete(listener)
  }

  private notifyChannelActivity(): void {
    for (const listener of this.channelActivityListeners) listener()
  }
  // 현재 턴의 콜백 위임(0067 W1) — 채널 spawn 시 어댑터에 바인딩된 콜백이 턴을 넘어 재사용되므로,
  // 어댑터에는 고정 래퍼를 주고 실제 콜백은 매 send/listen 마다 여기로 갈아끼운다.
  // 목록 정본은 `FRAME_DELEGATE_KEYS` 다 — **요청을 재조립하는 모든 경로**(listen 등)가 같은
  // 목록으로 골라내야 한다(`pickFrameDelegates`). 일부만 넘기면 현재 체인의 승인·중단 영수증·
  // 채널 관찰 콜백이 누락되거나 옛 체인을 계속 보게 된다.
  private delegate: FrameDelegate = {}
  // 채널 신호로 치환하기 전 현재 send/listen의 원래 턴 신호. 다음 adoption이 갱신한다.
  private mainApprovalSignal: AbortSignal | undefined

  constructor(
    private readonly adapter: RuntimeSessionAdapter,
    private readonly closePolicy: ClosePolicy = 'persistent'
  ) {}

  private newChannel(): Channel {
    const channel: Channel = new Channel({
      onInserted: (sessionId, messageId) => this.insertionMarker(channel, sessionId, messageId)
    })
    return channel
  }

  // Persistent 정책 핸들만 idle 보존·cross-turn 재사용 대상(Supervisor.releaseRuntime 판정).
  get reusable(): boolean {
    return this.closePolicy === 'persistent'
  }

  // 사용자 메시지를 하네스 삽입으로 확정한다(0354 · ADR-022) — 포트 prompt 어댑터. 턴 조정자는 첫 모델 출력으로
  // 확정하지 않는다. `acpPrompt` 를 알리지 않는 어댑터(Mock · 시험 흉내)는 첫 모델 출력으로 확정한다.
  get confirmsByInsertion(): boolean {
    return this.adapter.acpPrompt === true
  }

  // 채널(장수명 query) 생존 여부 — chat-turn 이 carryover(채널 사망 시에만) 판정에 읽는다.
  get channelAlive(): boolean {
    return this.channel.persistent && this.channel.live != null
  }

  // 0143 — CLI mid-turn 여부(자동/알림 턴 포함). chat-turn 턴-후 루프가 "held flush(pushTurn)는
  // 유휴 채널에서만" 을 판정한다.
  get nativeInputChangePending(): boolean {
    return this.channel.live?.inputResourcesChanged?.() === true
  }

  get hasPendingMcpCalls(): boolean {
    return this.channel.mcpCalls.size > 0
  }

  get channelBusy(): boolean {
    return this.channel.acp.foreground !== 'idle' || this.channel.draining
  }

  // 0143 — 프레임 밖 적체(unframed) 존재 여부. 백로그가 있으면 pushTurn 전에 listen 드레인이
  // 먼저 소화해야 새 프레임이 이전 턴 잔여/끝을 승계하지 않는다.
  get hasUnframedBacklog(): boolean {
    return this.unframed.some(({ quiet }) => !quiet)
  }

  // 0125: 살아있는 채널이 스폰될 때 주입된 providerSettings — chat-turn 이 이번 턴 해석본과
  // 내용 비교(providerSettingsChangedSinceSpawn)해 respawn 을 판정한다.
  get spawnedProviderSettings(): ResolvedHarnessSettings | undefined {
    return this.channel.spawned?.settings
  }

  // 채널의 지금 모델(0352 D-003). channelAlive 인 동안만 유효.
  get spawnedModel(): string | undefined {
    return this.channel.spawned?.model
  }

  get spawnedPermissionModel(): string | undefined {
    return this.channel.spawned?.permissionModel
  }

  // 0188 — spawn 당시 **최종 env** 의 비교값. 내용 해석은 하지 않는다(불투명 문자열) — 판정은
  // 호출자(chat-turn)가 같은 함수로 만든 값과 비교한다. settings 차원은 위
  // `spawnedProviderSettings` 가 0125 의 보수적 null 의미론과 함께 따로 소유한다.
  // **진단으로 노출하지 않는다**: secret 원문이 들어 있다.
  get spawnedRuntimeEnvFingerprint(): string | undefined {
    return this.channel.spawned?.fingerprint
  }

  get spawnedRuntimeToolsRevision(): number | undefined {
    return this.channel.spawned?.runtimeToolsRevision
  }
  get spawnedManagedMcpRevision(): number | undefined {
    return this.channel.spawned?.managedMcpRevision
  }
  managedMcpRevision(
    snapshot: import('../../../node/adapters/common/managed-mcp').ManagedMcpSnapshot | undefined
  ): number | undefined {
    return this.adapter.restartRevision
      ? this.adapter.restartRevision(snapshot)
      : snapshot?.revision
  }
  get spawnedExtraDirs(): readonly string[] | undefined {
    return this.channel.tools?.extraDirs
  }
  get spawnedAgentProfileKey(): string | undefined {
    return this.channel.spawned?.agentProfileKey
  }

  /** 현재 provider 채널 화신. 제출마다가 아니라 spawn/respawn에서만 바뀐다. */
  get channelToken(): number | null {
    return this.channel.token
  }

  get providerGeneration(): string | undefined {
    return this.channel.live?.providerGeneration ?? this.channel.source?.generation
  }

  async reinitialize(): Promise<void> {
    const { live, source, sourceSessionId } = this.channel
    if (!live?.reinitialize) throw new Error('Session does not support reinitialization')
    if (source && sourceSessionId)
      this.delegate.onProviderEvent?.({
        type: 'background.connection',
        sessionId: sourceSessionId,
        source: {
          ...source,
          receivedAt: Date.now(),
          uuid: `host:reinitialize:${source.generation}:${Date.now()}`,
          replay: false
        },
        state: 'resynchronizing'
      })
    await live.reinitialize()
  }

  get state(): SessionRuntimeState {
    return this.status.state
  }

  get cancelled(): boolean {
    return this.status.cancelled
  }

  get responding(): boolean {
    const { frame, listenFrame, acp } = this.channel
    return (frame !== null && frame !== listenFrame) || acp.foreground !== 'idle'
  }

  send(req: TurnRequest): AsyncIterable<ProcessorEvent> {
    return this.runAttempt(req)
  }

  // listen 턴(0136) — 입력을 push 하지 않고 프레임만 열어 CLI 가 스스로 여는 자동 턴(백그라운드
  // 서브에이전트 진행·task_notification·완료 알림 턴)을 소비한다. 채널이 없거나 죽었으면 들을
  // 것이 없다 — 즉시 종료(mock/oneshot 포함 자연 무해). 유휴 중 쌓인 백로그(unframed)는
  // openFrame 이 선합류하므로 적체분도 이 프레임으로 배달된다.
  // send() 의 모드 플래그가 아니라 별도 메서드다(0149) — 어댑터 계약에 listen 불리언을 싣지 않는다.
  listen(req: TurnRequest): AsyncIterable<ProcessorEvent> {
    return this.runListen(req)
  }

  private async *runListen(req: TurnRequest): AsyncIterable<ProcessorEvent> {
    this.status.beginSend()
    this.adoptDelegate(req)
    if (!this.channelAlive) {
      this.status.markLive()
      return
    }
    const { channel } = this
    const frame = this.openFrame(channel)
    channel.listenFrame = frame
    try {
      yield* this.consumeFrame(channel, frame)
    } finally {
      if (channel.listenFrame === frame) channel.listenFrame = null
    }
  }

  private adoptDelegate(req: TurnRequest): void {
    this.delegate = pickFrameDelegates(req)
    this.mainApprovalSignal = req.signal
  }

  // 그 채널의 일을 받는 위임 — 내린 뒤에는 내린 순간의 턴 것이다(다음 턴의 위임이 앞 채널의 일을 받지 않는다).
  private delegateOf(channel: Channel): FrameDelegate {
    return channel.delegate ?? this.delegate
  }

  private async *runAttempt(req: TurnRequest): AsyncIterable<ProcessorEvent> {
    // 멈춤은 그때의 시도에만 걸린다 — 채널이 없을 때 건 멈춤(재시도 대기 · 채널이 내려가는 중)을 물려받지 않는다.
    if (this.channel.controller.signal.aborted) this.retire(this.channel)
    // A foreground submission must not overtake an idle configuration operation.
    await this.configurationFlight?.catch(() => undefined)
    this.status.beginSend()
    this.adoptDelegate(req)

    // draining(직전 턴 잔여 드랍) 중의 새 턴은 이벤트 소속 구분이 불가 — 채널 respawn(안전 열화).
    if (this.channel.draining || this.hasUnframedBacklog) this.teardownChannel()

    // 포트 prompt 어댑터(0353 · ADR-021) — 모든 입력을 session/prompt 로 보낸다.
    if (this.adapter.acpPrompt) {
      yield* this.runPromptAttempt(req)
      return
    }

    // 장수명 채널 생존 → 후속 턴 이어붙이기(프레임 오픈 후 push — 이른 이벤트 유실 방지).
    const { channel } = this
    const { live } = channel
    if (live?.pushTurn && channel.persistent) {
      const frame = this.openFrame(channel)
      let restart = false
      try {
        if (req.canSubmitInitial && !req.canSubmitInitial()) {
          throw new Error('submission_stale:before-continuation')
        }
        await this.applySettings(channel, req)
        const outcome = await live.pushTurn({
          ...(req.canSubmitInitial ? { canSubmit: req.canSubmitInitial } : {}),
          ...(req.signal ? { signal: req.signal } : {}),
          text: req.text,
          ...(req.attachmentTexts ? { attachmentTexts: req.attachmentTexts } : {}),
          ...(req.attachmentImages ? { attachmentImages: req.attachmentImages } : {}),
          ...(req.requirements ? { requirements: req.requirements } : {}),
          ...(req.promptUuid !== undefined ? { promptUuid: req.promptUuid } : {})
        })
        restart = outcome.kind === 'restartBeforeAccept'
        if (restart) this.teardownChannel()
        if (outcome.kind === 'rejectedBeforeAccept') {
          this.teardownChannel()
          throw new Error(`submission_rejected:${outcome.reason}`)
        }
        if (!restart && req.commitInitialSubmission && !req.commitInitialSubmission()) {
          this.teardownChannel()
          throw new Error('submission_stale:continuation')
        }
      } catch (err) {
        if (err instanceof McpAdmissionError) req.rollbackInitialSubmission?.()
        else this.teardownChannel()
        this.abandonFrame(channel, frame)
        throw err
      }
      if (!restart) {
        yield* this.consumeFrame(channel, frame)
        return
      }
    }

    // 스폰 — 채널이 없거나 죽었거나 pushTurn 미지원(mock). 콜백은 delegate 래퍼로 치환해
    // 채널이 턴을 넘어도 현재 턴의 콜백이 호출되게 한다. spawn 경계는 카탈로그(0124) 기록 —
    // sendMessage 동기 호출이 spawn 경계이며, 이후 스트림 실패는 chat.turn.failed 가 담당한다.
    // admission 은 spawn 기록·도구 컨텍스트보다 먼저다 — 띄우지 않은 시도를 started 로 남기지 않는다.
    // 준비는 판정보다 앞이다 — 준비 중 바뀐 상태를 판정이 보고, 판정과 spawn 사이에는 await 가 없다.
    const place = this.channel
    let prepared: unknown
    try {
      prepared = await this.prepareSpawn(req)
    } catch (error) {
      req.rollbackInitialSubmission?.()
      throw error
    }
    const log = getLogger().child('engine')
    log.info('engine.spawn.started', { provider: this.adapter.id })
    let spawned: LiveTurn
    const toolContext = new ChannelToolContext({
      sessionId: req.sessionId,
      cwd: req.cwd,
      extraDirs: req.extraDirs
    })
    place.tools = toolContext
    try {
      while (true) {
        spawned = this.adapter.sendMessage(
          this.wrapRequest(place, prepared === undefined ? req : { ...req, prepared })
        )
        if (!spawned.submitInitial) break
        try {
          const outcome = await spawned.submitInitial(req.signal)
          if (outcome.kind === 'accepted') break
          if (outcome.kind === 'rejectedBeforeAccept')
            throw new Error(`submission_rejected:${outcome.reason}`)
        } catch (error) {
          spawned.close()
          throw error
        }
        spawned.close()
        prepared = await this.prepareSpawn(req)
      }
      if (req.commitInitialSubmission && !req.commitInitialSubmission()) {
        spawned.close()
        throw new Error('submission_stale:initial')
      }
    } catch (err) {
      toolContext.close()
      place.tools = null
      req.rollbackInitialSubmission?.()
      log.error('engine.spawn.failed', err, { provider: this.adapter.id })
      throw err
    }
    log.info('engine.spawn.completed', { provider: this.adapter.id })
    this.recordSpawn(place, spawned, req)
    if (spawned.pushTurn && this.closePolicy === 'persistent') {
      const frame = this.openFrame(place)
      this.startPump(place)
      yield* this.consumeFrame(place, frame)
      return
    }
    yield* this.consumeTurnScoped(place)
  }

  // 포트 prompt 시도(0353) — 살아 있는 채널이면 prompt 하나, 아니면 채널을 열기만 하고 프렐류드·본 프롬프트를
  // 차례로 prompt 한다. 보내는 순간 전달됨이고(D-003), 넘기기 전 거부는 `promptRejected` 가 프레임으로 나른다.
  private async *runPromptAttempt(req: TurnRequest): AsyncGenerator<ProcessorEvent, void> {
    const main: OutgoingPrompt = {
      key: req.promptUuid,
      input: {
        text: req.text,
        ...(req.attachmentTexts ? { attachmentTexts: req.attachmentTexts } : {}),
        ...(req.attachmentImages ? { attachmentImages: req.attachmentImages } : {}),
        ...(req.requirements ? { requirements: req.requirements } : {})
      }
    }
    if (this.channelAlive) {
      const { channel } = this
      const frame = this.openFrame(channel)
      try {
        if (req.canSubmitInitial && !req.canSubmitInitial())
          throw new Error('submission_stale:before-continuation')
        await this.applySettings(channel, req)
      } catch (err) {
        this.teardownChannel()
        this.abandonFrame(channel, frame)
        throw err
      }
      if (!(yield* this.promptAndConsume(channel, req, frame, [main], 'continuation'))) return
    }
    const preludes: OutgoingPrompt[] = (req.preludes ?? []).map((batch) => ({
      key: batch.uuid,
      input: {
        text: batch.text,
        ...(batch.attachmentTexts ? { attachmentTexts: batch.attachmentTexts } : {}),
        ...(batch.attachmentImages ? { attachmentImages: batch.attachmentImages } : {}),
        ...(batch.requirements ? { requirements: batch.requirements } : {})
      }
    }))
    while (true) {
      const channel = await this.openForPrompt(req)
      const frame = this.openFrame(channel)
      this.startPump(channel)
      if (!(yield* this.promptAndConsume(channel, req, frame, [...preludes, main], 'initial')))
        return
    }
  }

  // 채널을 열기만 한다(입력 없이 — `openOnly`). 기록·도구 문맥은 지금 스폰과 같다.
  private async openForPrompt(req: TurnRequest): Promise<Channel> {
    const { channel } = this
    let prepared: unknown
    try {
      prepared = await this.prepareSpawn(req)
    } catch (error) {
      req.rollbackInitialSubmission?.()
      throw error
    }
    const log = getLogger().child('engine')
    log.info('engine.spawn.started', { provider: this.adapter.id })
    const toolContext = new ChannelToolContext({
      sessionId: req.sessionId,
      cwd: req.cwd,
      extraDirs: req.extraDirs
    })
    channel.tools = toolContext
    let spawned: LiveTurn
    try {
      spawned = this.adapter.sendMessage(
        this.wrapRequest(channel, {
          ...(prepared === undefined ? req : { ...req, prepared }),
          openOnly: true
        })
      )
      if (this.closePolicy !== 'persistent') {
        spawned.close()
        throw new Error('포트 prompt 채널이 아니다')
      }
    } catch (err) {
      toolContext.close()
      channel.tools = null
      req.rollbackInitialSubmission?.()
      log.error('engine.spawn.failed', err, { provider: this.adapter.id })
      throw err
    }
    log.info('engine.spawn.completed', { provider: this.adapter.id })
    this.recordSpawn(channel, spawned, req)
    return channel
  }

  // 프레임을 열어 둔 채 prompt 를 보내고(보내는 순간 전달됨 — D-003) 프레임을 소비한다. 넘기기 전 거부가
  // `restart` 면 참을 돌려준다(호출자가 새 채널을 열어 같은 입력을 다시 보낸다).
  private async *promptAndConsume(
    channel: Channel,
    req: TurnRequest,
    frame: Frame,
    prompts: OutgoingPrompt[],
    stage: 'continuation' | 'initial'
  ): AsyncGenerator<ProcessorEvent, boolean> {
    const port = channel.port!
    const sent = { active: true, handled: false }
    try {
      // 판정과 보내기 사이에 await 가 없다 — 보낸 뒤 바로 전달됨으로 바꾼다.
      if (req.canSubmitInitial && !req.canSubmitInitial())
        throw new Error(`submission_stale:before-${stage === 'initial' ? 'spawn' : stage}`)
      const { insertions } = channel
      const main = prompts.at(-1)
      const requests = prompts.map((prompt) => ({
        prompt,
        request: acpPromptRequest(req.sessionId ?? '', prompt.input, prompt.key, prompt !== main)
      }))
      for (const { prompt, request } of requests) {
        insertions.sent()
        port
          .prompt(request)
          .then(
            (response) => insertions.respond(response.messageId, prompt),
            (error: unknown) => this.promptRejected(channel, error, req, frame, sent)
          )
          .finally(() => insertions.settled())
      }
      if (req.commitInitialSubmission && !req.commitInitialSubmission()) {
        this.teardownChannel()
        throw new Error(`submission_stale:${stage}`)
      }
    } catch (err) {
      sent.active = false
      this.teardownChannel()
      this.abandonFrame(channel, frame)
      throw err
    }
    try {
      yield* this.consumeFrame(channel, frame)
      return false
    } catch (err) {
      if (!(err instanceof PromptUnsent)) throw err
      if (err.unsent === 'restart') {
        this.teardownChannel()
        this.status.beginSend()
        return true
      }
      if (err.unsent === 'failed') this.teardownChannel()
      // 어댑터가 분류한 실패가 오류 데이터에 실려 있다 — 재시도 분류는 그 값으로 한다.
      throw err.rejection
    } finally {
      sent.active = false
    }
  }

  // 넘기기 전 거부(0353) — 시도가 아직 프레임을 소비하는 동안 한 번만 처리한다. 예약을 보내기 전 상태로
  // 되돌리고(`retry` 면 사용자에게 돌려주고) 프레임을 끝낸다. 넘긴 뒤 채널이 닫혀 삽입되지 않은 거부와 시도가
  // 끝난 뒤의 거부는 지금 길(채널 스트림 · 미확정 예약)이 맡는다.
  private promptRejected(
    channel: Channel,
    error: unknown,
    req: TurnRequest,
    frame: Frame,
    sent: { active: boolean; handled: boolean }
  ): void {
    if (sent.handled || !sent.active) return
    // 이 턴의 실패는 하나다 — 채널이 먼저 알린 실패가 있으면(실패를 실은 끝 · 실행 오류) 내려가며 온 거부는 쓰지 않는다.
    if (frame.failed || channel.failure != null) return
    const unsent = acpPromptUnsent(error)
    if (!unsent) return
    sent.handled = true
    req.reopenInitialSubmission?.()
    if (unsent === 'retry') req.rollbackInitialSubmission?.()
    if (channel.frame === frame) channel.frame = null
    // 표지가 있으면 ACP 오류다(acpPromptUnsent).
    frame.fail(new PromptUnsent(unsent, error as RequestError))
  }

  // 채널 세션의 삽입(0354) — 그 자리에 표지를 세운다(그 `user_message` 바로 앞). 취소한 응답을 버리는 동안의
  // 삽입은 지금처럼 버린다(미확정 예약의 지금 길).
  private insertionMarker(channel: Channel, sessionId: string, messageId: string): void {
    const pending = channel.insertions.inserted(sessionId, messageId)
    if (!pending || channel.draining) return
    if (channel.frame) channel.frame.push({ pending })
    else this.holdUnframed(channel, { pending }, false, false)
  }

  // 소비자가 없는 프레임 — 그 채널이 닫으며 내는 것도 함께 버린다.
  private abandonFrame(channel: Channel, frame: Frame): void {
    if (channel === this.channel && channel.frame === frame) channel.frame = null
    frame.end()
    if (!this.cancelled) this.status.markError(null)
  }

  // 어댑터의 비동기 준비 단계. 취소(턴 중단·채널 회수·런타임 폐기)는 신호로 전달하고, 끝났을 때
  // 취소돼 있으면 띄우지 않는다. 실패·취소 모두 최초 제출을 되돌리고 던진다.
  private async prepareSpawn(req: TurnRequest): Promise<unknown> {
    // 턴 중단(채널 없음)·채널 회수·런타임 폐기는 모두 이 신호를 abort 한다(`markAborted`·`retire`).
    const { signal } = this.channel.controller
    // 앞 채널이 닫으며 낸 것이 다음 채널의 것보다 먼저다.
    if (this.retiring) await this.retiring.settled
    const prepared = await this.adapter.prepareTurn?.(req, signal)
    if (signal.aborted || this.cancelled) throw new Error('submission_cancelled:before-spawn')
    if (req.canSubmitInitial && !req.canSubmitInitial())
      throw new Error('submission_stale:before-spawn')
    return prepared
  }

  // 띄운 채널의 기록 — ACP 연결·채널 화신·공급자 원천·spawn 경계 값(0124·0125·0188·0190).
  private recordSpawn(channel: Channel, spawned: LiveTurn, req: TurnRequest): void {
    channel.live = spawned
    channel.port = connectAcpChannel(spawned.agent, this.channelHandlers(channel))
    channel.token = ++this.nextChannelToken
    channel.source = spawned.providerGeneration
      ? {
          generation: spawned.providerGeneration,
          sequence: -1,
          receivedAt: Date.now(),
          replay: false
        }
      : undefined
    channel.sourceSessionId = req.sessionId ?? undefined
    channel.spawned = {
      settings: req.providerSettings,
      // 조립부가 이미 계산한 값을 그대로 쓴다 — 같은 env 를 두 번 접지 않는다(0190).
      // 부재 시에만 계산한다(주입 경로 밖에서 만든 요청).
      fingerprint: req.envFingerprint ?? harnessEnvFingerprint(req.env),
      model: req.model,
      permissionModel: req.permissionModel ?? req.model,
      runtimeToolsRevision: req.extensions.runtimeTools?.revision,
      managedMcpRevision: this.managedMcpRevision(req.extensions.managedMcp),
      agentProfileKey: req.extensions.agentProfileKey
    }
  }

  // 턴-스코프 소비(0067 이전 동작 보존) — 구간의 끝에서 핸들을 닫는다(mock/oneshot).
  private async *consumeTurnScoped(channel: Channel): AsyncIterable<ProcessorEvent> {
    const frame = this.openFrame(channel)
    this.drive(channel)
    try {
      yield* this.consumeFrame(channel, frame)
      this.status.markLive()
    } finally {
      this.retire(channel)
      await this.retired()
    }
  }

  // consumer 조기 이탈(coordinator return/throw) 시 채널은 유지하되 이 턴 잔여를 draining 으로
  // 넘긴다 — 구간의 끝까지 드랍(drain). 에러 시 상태 전이는 finishChannel 이 아니라
  // 소비 측에서 판정한다(cancelled 우선).
  private async *consumeFrame(channel: Channel, frame: Frame): AsyncIterable<ProcessorEvent> {
    const toolContext = channel.tools
    try {
      yield* frame.iterate()
    } catch (err) {
      if (!this.cancelled) this.status.markError(null)
      throw err
    } finally {
      toolContext?.cancelUnconfirmed()
      // 내리는 채널의 나머지는 소비자를 잃은 프레임과 함께 버린다.
      if (channel === this.channel && channel.frame === frame) {
        channel.frame = null
        channel.draining = true
      }
      this.notifyChannelActivity()
    }
  }

  // 새 프레임은 기다리던 항목을 첫 구간의 끝까지 먼저 싣는다. 사용자 입력 프레임이 자동 응답을 가져가면 이전 턴의 끝이
  // 다음 답변으로 재귀속되므로, runAttempt 는 자동 응답이 쌓였으면 채널을 내려 조용한 항목만 남긴다.
  private openFrame(channel: Channel): Frame {
    const frame = new Frame()
    channel.frame = frame
    const end = this.unframed.findIndex(({ ended }) => ended)
    const claimed = this.unframed.splice(0, end < 0 ? this.unframed.length : end + 1)
    for (const { entry } of claimed) frame.push(entry)
    if (end >= 0) {
      // 이미 끝까지 적체된 자동 턴은 여기서 닫는다. 뒤쪽 항목은 다음 listen의 소유라
      // unframed에 남기고, 닫힌 프레임을 routing slot에 걸어 새 이벤트를 유실시키지 않는다.
      channel.frame = null
      frame.end()
    }
    this.notifyChannelActivity()
    return frame
  }

  private startPump(channel: Channel): void {
    channel.persistent = true
    this.notifyChannelActivity()
    this.drive(channel)
  }

  // 채널을 끝까지 돌린다(0364) — 값은 ACP 갱신으로 오고, 실행이 끝나면 어느 세션에도 묶이지 못한 실패만 남는다.
  private drive(channel: Channel): void {
    void channel.live!.run().then(
      ({ unbound }) => this.finishChannel(channel, null, unbound),
      (error: unknown) => this.finishChannel(channel, error ?? new Error('channel failed'))
    )
  }

  // 채널이 낸 `session/update` 하나 — 그 채널의 상태로 받는다. 내리는 채널이 닫으며 낸 것도 같은 길이다.
  private receive(channel: Channel, notification: OoAcpSessionNotification): void {
    if (channel.observerFailed) return
    const { sessionId, update } = notification
    if (isOoAcpExtension(update)) {
      this.receiveExtension(channel, sessionId, update)
      return
    }
    const { endedSegments } = channel.acp
    channel.acp.update({ ...notification, update })
    const event = sessionEventOfAcp(sessionId, update)
    // 구간의 끝은 포트 idle 이다(0350). running 을 알린 적 없이 난 실패는 그 실패를 싣는 idle 이 끝이다.
    this.route(
      channel,
      event,
      channel.acp.endedSegments !== endedSegments || failureOf(event) !== undefined
    )
  }

  // Orcinus orca 확장 갱신(ADR-019) — 처리기 상태를 바꾸지 않는다.
  private receiveExtension(
    channel: Channel,
    sessionId: string,
    update: OoAcpExtensionUpdate
  ): void {
    if (update.sessionUpdate === OO_BACKGROUND_FACT_UPDATE)
      this.observeProviderValue(channel, update.fact)
    else if (update.sessionUpdate === OO_PROVIDER_MESSAGE_UPDATE)
      this.observeProviderValue(channel, update.record)
    else if (update.sessionUpdate === OO_SCHEDULES_UPDATE) {
      channel.schedules = update.schedules
      channel.pendingWakeup = update.pendingWakeup === true
      channel.scheduleSessionId = sessionId
      this.delegateOf(channel).onSessionSchedules?.(
        sessionId,
        update.schedules,
        channel.pendingWakeup
      )
    } else if (update.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)
      this.route(channel, capturedOutputEvent(sessionId, update), false)
  }

  // 채널의 세션 이벤트 하나를 소속 프레임으로 보낸다. `ended` 는 이 이벤트가 구간을 끝냈는가다.
  private route(channel: Channel, event: ProcessorEvent, ended: boolean): void {
    this.trackMcpCalls(channel, event)
    if (channel.draining) this.drain(channel, event, ended)
    else if (channel.frame) {
      channel.frame.push({ event })
      if (ended) this.endSegment(channel)
    }
    // 프레임 밖 — CLI 가 자기 큐 잔존분을 자동 픽업해 시작한 턴(0067 W3 에서 자동 프레임 오픈).
    else this.holdUnframed(channel, { event }, ended, !ended && isQuiet(event))
    this.notifyChannelActivity()
  }

  // 프레임 밖 항목 — 다음 프레임이 앞에 싣는다. 강제로 내린 채널에서는 버린 응답을 넘어 남는 것만 조용히 둔다.
  private holdUnframed(channel: Channel, entry: FrameEntry, ended: boolean, quiet: boolean): void {
    if (!channel.discarded) this.unframed.push({ entry, ended, quiet })
    else if ('event' in entry && outlivesResponse(entry.event))
      this.unframed.push({ entry, ended: false, quiet: true })
  }

  private endSegment(channel: Channel): void {
    const { frame } = channel
    channel.frame = null
    // 내리는 채널의 프레임은 남은 응답(prompt 거부)까지 받은 뒤에 닫는다.
    if (channel === this.channel) frame?.end()
    else channel.endedFrame ??= frame
    // 강제로 내리며 나온 끝은 상태머신을 건드리지 않는다.
    if (channel.persistent && !channel.discarded) this.status.markLive()
  }

  // interrupt는 메인 응답만 버린다. 독립 작업의 자식 본문/생각/도구 결과와 그 응답의 끝은 수신 프레임으로 넘긴다.
  private drain(channel: Channel, event: ProcessorEvent, ended: boolean): void {
    if (isBackgroundScoped(event) || outlivesResponse(event)) {
      if (channel.frame) channel.frame.push({ event })
      else this.holdUnframed(channel, { event }, false, isQuiet(event))
    }
    // 조기 이탈한 턴의 잔여 — 구간이 끝나면(포트 idle) 드레인 종료, 채널 유휴 복귀. 응답 취소 뒤 열린 수신 프레임은 이
    // 경계를 기다린다. 프레임만 마쳐 post-turn이 다음 예약/held 입력을 다시 판정하게 한다.
    if (!ended) return
    channel.draining = false
    this.endSegment(channel)
  }

  private trackMcpCalls(channel: Channel, event: ProcessorEvent): void {
    if (this.adapter.id !== 'claude') return
    const started = toolStartOf(event)
    if (started?.name.startsWith('mcp__')) channel.mcpCalls.add(started.toolCallId)
    const settled = toolFinalOf(event)?.toolCallId ?? retractedToolOf(event)
    if (settled !== undefined) channel.mcpCalls.delete(settled)
  }

  // 채널이 ACP 확장으로 낸 백그라운드 사실 · 원본 기록(0363) — 받은 차례로 관찰자에 넘긴다. 비재생 수신이 원천을
  // 옮긴다(채널을 내릴 때 연결 종료 사실의 세대 · 차례).
  private observeProviderValue(
    channel: Channel,
    value: BackgroundFact | ProviderMessageRecord
  ): void {
    if (!value.source.replay) {
      channel.source = value.source
      if (value.sessionId) channel.sourceSessionId = value.sessionId
    }
    try {
      this.delegateOf(channel).onProviderEvent?.(value)
    } catch {
      // Persistence/observer exceptions can contain the original provider payload.
      // Terminate this failed channel with a safe error, never propagate that detail.
      channel.observerFailed = true
      const failure = new Error('Provider event observation failed')
      if (channel === this.channel) this.finishChannel(channel, failure)
      // 스스로 끝나 내리는 중이면 마감을 기다리는 프레임이 그 실패로 끝난다.
      else if (!channel.discarded) this.failChannel(channel, failure)
    }
  }

  // 채널 실행 종료(정상=입력 close/서브프로세스 종료, 예외=스트림 에러) — 채널을 내리고, 채널이 낸 것을 다 받은 뒤 활성
  // 프레임을 마감한다. 다음 send 는 spawn(resume) 콜드 패스.
  private finishChannel(
    channel: Channel,
    error: unknown,
    unbound: readonly ClassifiedError[] = []
  ): void {
    if (channel !== this.channel) return
    if (error != null) this.failChannel(channel, error)
    this.retire(channel, () => {
      const { frame, failure } = channel
      channel.frame = null
      if (failure == null)
        frame?.end() // 구간의 끝 없이 종료 — coordinator 가 남은 도구와 예약을 정리한다
      else if (frame) frame.fail(failure)
      else
        getLogger()
          .child('engine')
          .warn('engine.channel.error', {
            provider: this.adapter.id,
            idle: true,
            message: String(failure)
          })
    })
    // 어느 세션에도 묶이지 못한 실패 — 그런 채널은 갱신을 낸 적이 없으므로 기다릴 앞의 것이 없다.
    for (const failure of unbound) this.route(channel, unboundFailureEvent(failure), true)
    getLogger()
      .child('engine')
      .info('engine.channel.teardown', { provider: this.adapter.id, reason: 'stream-ended' })
  }

  private failChannel(channel: Channel, error: unknown): void {
    channel.failure = error
    if (!this.cancelled) this.delegateOf(channel).onChannelFailed?.()
  }

  // listen 프레임 강제 종료(0136 릴리즈 밸브) — 유휴 수신 중 들어온 held 입력을
  // 즉시 자동 연속 턴으로 전환하도록 프레임만 닫는다. draining 을 세우지 않으므로
  // (consumeFrame 의 finally 는 채널의 프레임이 바뀐 것을 보고 통과) 이후 이벤트는 unframed 로
  // 남아 다음 openFrame 백로그 합류로 무손실 이월된다. listen 프레임이 아니면 no-op(일반 턴
  // 프레임 오폐쇄 방지).
  //
  // 0143 유예: 하네스가 자동(알림) 턴을 진행 중(포트가 idle 아님)이면 **no-op** — 그 턴의 끝이 listen
  // 프레임을 자연 마감하고 턴-후 루프가 held 를 flush 한다. mid-turn 에 프레임을 닫고 pushTurn
  // 하면 auto-turn 의 잔여/terminal 이 steer 프레임으로 오귀속돼(steer 세션 사망) 됐었다.
  endListenFrame(): void {
    const { channel } = this
    const { frame } = channel
    if (frame == null || frame !== channel.listenFrame || this.channelBusy) return
    channel.frame = null
    channel.listenFrame = null
    frame.end()
    this.status.markLive()
  }

  // 채널 강제 해체(respawn 경계·draining 충돌) — 상태머신은 건드리지 않는다(close 와 구분).
  // 0118: spawn-바운드 옵션(env·providerSettings) 변경 respawn 경계는 호출자(chat-turn)가
  // 선언한다 — 여기선 채널만 내리고, 다음 send 가 spawn(resume) 콜드 패스를 탄다.
  teardownChannel(): void {
    const { channel } = this
    // 살아있던 채널의 강제 해체만 기록한다(무채널 close 반복은 소음).
    if (channel.live !== null) {
      getLogger()
        .child('engine')
        .info('engine.channel.teardown', { provider: this.adapter.id, reason: 'forced' })
    }
    // 버리는 응답에서는 그 끝(내려가며 낸 idle cancelled 포함)만 남는다 — 다음 프레임이 앞에 싣는다. 스스로 끝나 내리는 중인
    // 채널이 아직 내지 못한 것도 같다.
    channel.discarded = true
    if (this.retiring) this.retiring.channel.discarded = true
    this.unframed = this.unframed.flatMap(({ entry }) =>
      'event' in entry && outlivesResponse(entry.event)
        ? [{ entry, ended: false, quiet: true }]
        : []
    )
    this.retire(channel, () => {
      const { frame } = channel
      channel.frame = null
      // 채널 폐기는 취소가 아니다 — 이미 받은 이벤트는 소비자가 드레인하도록 둔다(end).
      frame?.end()
    })
  }

  // 채널을 내린다 — 하네스는 바로 닫고 처리기는 새 자리로 옮긴다. 채널이 닫으며 낸 것(수명 기계의 끝 idle cancelled 포함,
  // 0360 D-008)은 연결로 오므로, 다 받은 뒤 `settle` 이 프레임을 마감하고 채널 종료를 알린다. 띄우지 않은 자리는 바로 끝난다.
  private retire(channel: Channel, settle: () => void = () => {}): void {
    if (channel !== this.channel) return
    channel.delegate = this.delegate
    this.channel = this.newChannel()
    const finish = (): void => {
      try {
        settle()
      } finally {
        // 닫으며 온 끝으로 마감을 기다리던 프레임.
        channel.endedFrame?.end()
        channel.insertions.reset()
        this.notifyChannelRetired(channel)
        this.notifyChannelActivity()
      }
    }
    try {
      channel.live?.close()
    } finally {
      // 어댑터의 늦은 콜백이 다음 턴 위임에 접근하기 전에 캡처된 신호부터 무효화한다.
      channel.controller.abort()
      channel.tools?.close()
      if (channel.port) {
        const settled = channel.port
          .close(channel.acp.session ?? '')
          .then(finish)
          .catch(() => this.reportRetirementFailure())
          .finally(() => {
            if (this.retiring?.channel === channel) this.retiring = null
          })
        this.retiring = { channel, settled }
        this.onRetiring?.(settled)
        this.notifyChannelActivity()
      } else finish()
    }
  }

  /** 채널이 내려가기 시작하면 감독자에 알린다 — 누가 닫았든 앱 종료가 기다린다. */
  onRetiring?: (settled: Promise<void>) => void

  /** 내리는 중인 채널이 있으면 다 내려간 뒤에 풀린다. */
  async retired(): Promise<void> {
    await this.retiring?.settled
  }

  // Observer errors may include raw DB payloads. Report the failed boundary only.
  private reportRetirementFailure(): void {
    reportError({
      event: 'engine.channel.retirement-observer.failed',
      scope: 'engine',
      title: 'engineInternal',
      level: 'error',
      error: undefined,
      detail: null,
      data: {
        provider: this.adapter.id
      }
    })
  }

  private notifyChannelRetired(channel: Channel): void {
    const { token, source, sourceSessionId, scheduleSessionId, delegate } = channel
    if (token == null) return
    const observe = (callback: () => void): void => {
      try {
        callback()
      } catch {
        this.reportRetirementFailure()
      }
    }
    if (source && sourceSessionId) {
      observe(() =>
        delegate?.onProviderEvent?.({
          type: 'background.connection',
          sessionId: sourceSessionId,
          source: {
            ...source,
            sequence: source.sequence + 1,
            receivedAt: Date.now(),
            replay: false,
            uuid: `host:retire:${source.generation}`
          },
          state: 'terminated'
        })
      )
    }
    if (scheduleSessionId) observe(() => delegate?.onSessionSchedules?.(scheduleSessionId, []))
    observe(() => delegate?.onChannelRetired?.(token))
  }

  // 어댑터에 넘기는 요청 — 신호는 채널 신호로 치환(턴 신호와 분리), 콜백은 delegate 래퍼로 치환.
  // 래퍼 맵은 `ADAPTER_DELEGATE_KEYS` 전부를 요구하는 타입이라, 위임이 하나 늘었는데 여기 래퍼를
  // 안 만들면 **컴파일 에러**가 난다 — spawn 클로저가 조용히 굳는 경로를 타입으로 막는다.
  private wrapRequest(channel: Channel, req: TurnRequest): TurnRequest {
    const { signal: channelSignal } = channel.controller
    const forward: { [K in (typeof ADAPTER_DELEGATE_KEYS)[number]]: NonNullable<TurnRequest[K]> } =
      {
        onPermissionModeChanged: (sessionId, mode) => {
          if (!channelSignal.aborted) this.delegate.onPermissionModeChanged?.(sessionId, mode)
        }
      }
    const wrapped: Record<string, unknown> = {}
    for (const key of ADAPTER_DELEGATE_KEYS) {
      if (req[key] !== undefined) wrapped[key] = forward[key]
    }
    return {
      ...req,
      signal: channelSignal,
      // 어댑터는 사용자 응답 요청을 연결로 낸다(ADR-023 · ADR-030) — 승인 위임을 직접 받지 않는다.
      requestApproval: undefined,
      getMainApprovalSignal: () =>
        channelSignal.aborted ? channelSignal : this.mainApprovalSignal,
      ...wrapped,
      runtimeToolContext: channel.tools ?? undefined
    }
  }

  // 채널의 ACP client — 갱신은 그 채널의 상태로 받고, 사용자 응답 요청은 지금 턴의 승인 위임이 답한다(ADR-023).
  private channelHandlers(channel: Channel): AcpChannelHandlers {
    const { signal: channelSignal } = channel.controller
    const answer = async (
      request: AcpUserRequest,
      signal: AbortSignal
    ): Promise<AcpUserResponse> => {
      if (channelSignal.aborted) return acpUserResponse(request, undefined, true)
      let resolution
      try {
        resolution = await this.delegate.requestApproval?.(acpUserAction(request), signal)
      } catch {
        resolution = undefined
      }
      return acpUserResponse(request, resolution, channelSignal.aborted || signal.aborted)
    }
    return {
      update: (notification) => {
        try {
          this.receive(channel, notification)
        } catch {
          // 받는 쪽의 실패가 채널을 멈추지 않는다. 오류에는 본문이 들 수 있어 종류만 남긴다.
          getLogger().child('acp').warn('acp.update.failed', {
            provider: this.adapter.id,
            update: notification.update.sessionUpdate
          })
        }
      },
      requestPermission: async (params, signal) =>
        (await answer(
          { method: methods.client.session.requestPermission, params },
          signal
        )) as Awaited<ReturnType<AcpChannelHandlers['requestPermission']>>,
      createElicitation: async (params, signal) =>
        (await answer({ method: methods.client.elicitation.create, params }, signal)) as Awaited<
          ReturnType<AcpChannelHandlers['createElicitation']>
        >
    }
  }

  confirmRuntimeToolSession(sessionId: string): void {
    this.channel.tools?.confirm(sessionId)
  }

  close(): void {
    this.teardownChannel()
    this.status.close()
  }

  // 턴 중단 표시 — 장수명 채널은 `session/cancel`(채널 생존, 0067 AC3)로 현재 턴만 멈추고, 채널이 그 중단을 받을 때까지
  // 낸 것(부분 답변 · 넘기기 전 입력의 거부)을 받은 뒤 활성 프레임을 닫는다(잔여는 draining 이 구간의 끝까지 흡수).
  // 턴-스코프(mock/oneshot)는 채널 신호 abort 로 서브프로세스를 죽인다(현행 취소 의미 보존).
  markAborted(cause: Exclude<AbortCause, null>): void {
    const { channel } = this
    channel.tools?.interrupt()
    this.status.markInterrupting(cause)
    if (channel.persistent && channel.port) {
      // 0151 — interrupt 영수증(still_queued)을 폐기하지 않고 위임으로 올린다. 시그니처는 동기를
      // 유지한다(호출자 다수). 영수증 도착은 중단 처리와 비동기라, 소비자는 늦게 오는 것을 전제로
      // 짜야 한다. 실패는 현행대로 삼킨다 — 중단 자체는 이미 발생했다.
      const receiptHandler = this.delegate.captureInterruptReceipt?.()
      void channel.port
        .cancel(channel.acp.session ?? '')
        .then((receipt) => {
          if (channel === this.channel) receiptHandler?.(receipt)
        })
        .catch(() => {})
      const { frame } = channel
      if (frame) void channel.port.delivered().then(() => this.endAborted(channel, frame))
      this.notifyChannelActivity()
      return
    }
    channel.controller.abort()
  }

  // 중단한 턴의 프레임을 닫는다 — 그 사이 구간이 끝났거나 넘기지 않은 입력이 돌아왔으면 이미 닫혔다.
  private endAborted(channel: Channel, frame: Frame): void {
    if (channel.frame !== frame) return
    channel.frame = null
    // 유휴 수신에는 버릴 응답이 없다. 이때 drain을 세우면 다음 cron 턴을 지운다.
    channel.draining ||= frame !== channel.listenFrame || channel.acp.foreground !== 'idle'
    // 이미 도착한 부분 답변·사용량은 배달한다. 취소를 실패로 재표시하지 않는 것은 coordinator 몫이다.
    frame.end()
    this.notifyChannelActivity()
  }

  async nativeResources(): Promise<NativeResources> {
    const { channel } = this
    if (!channel.live?.nativeResources) return { state: 'disconnected', items: [] }
    const result = await channel.live.nativeResources()
    if (this.channel !== channel)
      throw new Error('하네스 연결이 바뀌었습니다. 메뉴를 다시 열어 주세요.')
    return result
  }

  projectResourcePolicy():
    import('../../../node/adapters/common/project-resources').ProjectResourcePolicy | undefined {
    return this.channel.live?.projectResourcePolicy?.()
  }

  async reconcileNativeResources(
    revision: string,
    isIdle: () => boolean
  ): Promise<'applied' | 'pending' | 'restart-required'> {
    const { channel } = this
    if (!channel.live?.reconcileNativeResources) return 'restart-required'
    if (this.configurationFlight || this.responding || this.channelBusy || !isIdle())
      return 'pending'
    const task = channel.live.reconcileNativeResources(
      revision,
      () => this.channel === channel && !this.responding && !this.channelBusy && isIdle()
    )
    this.configurationFlight = task
    try {
      return await task
    } finally {
      if (this.configurationFlight === task) this.configurationFlight = undefined
    }
  }

  nativeResourcesApplied(revision: string): boolean {
    return this.channel.live?.nativeResourcesApplied?.(revision) === true
  }

  async setPermissionMode(mode: NormalizedPermissionMode): Promise<void> {
    const { channel } = this
    if (!channel.live) throw new Error('No live channel for permission update')
    if (!(await this.setConfig(channel, 'permission_mode', mode)))
      await channel.live.setPermissionMode(mode)
    if (this.channel !== channel) throw new Error('Live channel changed during permission update')
  }

  /**
   * ACP 설정 옵션으로 값을 바꾼다(ADR-020). 채널이 그 설정을 알리지 않았으면 거짓을 돌려준다(호출자가 옛 길로).
   * 받지 않는 값(-32602)은 오류다 — 턴별 설정은 `applySettings` 가 따로 건너뛴다.
   */
  private async setConfig(channel: Channel, configId: string, value: string): Promise<boolean> {
    const { port, acp } = channel
    if (!port || !acp.config.has(configId)) return false
    if (acp.config.get(configId) === value) return true
    await port.setConfigOption({
      sessionId: acp.configSession ?? '',
      configId,
      type: 'id',
      value
    })
    return true
  }

  /**
   * 턴별 설정(모델·권한 모드·effort·에이전트·변형)을 push 전에 포트 설정 옵션으로 바꾼다 — 채널이 알린 설정 중
   * 지금 값과 다른 것만. 받지 않는 값(-32602)은 기본값이 있는 설정이면 기본값으로, 아니면 그대로 두고, 하네스 적용
   * 실패는 이 턴의 오류다.
   * 같은 공급자 안의 모델 변경도 여기서 적용한다 — 채널을 다시 띄우지 않는다(0352 D-003).
   */
  private async applySettings(channel: Channel, req: TurnRequest): Promise<void> {
    // 값이 없을 때의 뜻(0352 D-013): 모델·권한 모드·effort 는 그대로, 에이전트·변형은 하네스 기본값이다 —
    // 0352 전 OpenCode 는 에이전트·변형을 prompt 마다 실었고, 없으면 기본값으로 보냈다.
    const wanted: [string, string | undefined, 'keep' | 'default'][] = [
      ['model', req.model, 'keep'],
      ['permission_mode', req.permissionMode, 'keep'],
      ['effort', req.effort, 'keep'],
      ['agent', req.harnessAgent, 'default'],
      ['variant', req.modelVariant, 'default']
    ]
    for (const [configId, requested, absent] of wanted) {
      const value = requested ?? (absent === 'default' ? ACP_CONFIG_DEFAULT : undefined)
      if (value === undefined) continue
      try {
        if (!(await this.setConfig(channel, configId, value))) continue
      } catch (error) {
        if (!isInvalidParams(error)) throw error
        // 받지 않는 값: 기본값이 있는 설정은 기본값으로(그 설정 없이 보낸다), 나머지는 그대로다(D-014).
        if (absent === 'default' && value !== ACP_CONFIG_DEFAULT)
          await this.setConfig(channel, configId, ACP_CONFIG_DEFAULT).catch((fallback: unknown) => {
            if (!isInvalidParams(fallback)) throw fallback
          })
        continue
      }
      if (configId === 'model' && channel.spawned) {
        channel.spawned.model = req.model
        channel.spawned.permissionModel = req.permissionModel ?? req.model
      }
    }
  }

  async interrupt(): Promise<void> {
    this.markAborted('user_cancelled')
  }

  async setModel(model?: string): Promise<void> {
    const { channel } = this
    if (!channel.live) return
    if (!(await this.setConfig(channel, 'model', model ?? ACP_CONFIG_DEFAULT)))
      await channel.live.setModel(model)
  }

  // 작업 중지(ADR-025) — ACP 요청으로 멈춘다: 터미널은 terminal/cancel, 합성 도구 호출은 tool_call/cancel, 하위 세션은 그
  // 하위 세션의 session/cancel. 채널이 cancel 능력을 알린 대상만이고, 없으면 멈출 수 없다. 입력을 spawn 으로만 받는
  // 어댑터(개발 모드 MockAdapter)는 어댑터 함수 그대로다.
  async stopTask(taskId: string): Promise<void> {
    const { channel } = this
    const { live, port } = channel
    if (!live || !port) throw new Error('No live channel for task stop')
    if (this.adapter.acpPrompt) {
      const target = channel.acp.cancelTarget(taskId)
      if (!target) throw new Error('This task cannot be stopped')
      const { sessionId } = target
      if (target.kind === 'terminal')
        await port.cancelTerminal({ sessionId, terminalId: target.terminalId })
      else if (target.kind === 'tool_call')
        await port.cancelToolCall({ sessionId, toolCallId: target.toolCallId })
      else await port.cancel(sessionId)
    } else await live.stopTask(taskId)
    if (this.channel !== channel) throw new Error('Live channel changed during task stop')
  }

  // 백그라운드로 보내기 — ACP v2 에 없는 요청이라 Orcinus orca 확장 요청이다(ADR-025). 그 도구 호출의 세션으로 보내고,
  // 세션을 모르거나(채널 갱신 전) 확장이 없거나 거부하면 false.
  async backgroundTask(toolUseId: string): Promise<boolean> {
    const { live, port, acp } = this.channel
    if (!live || !port) return false
    if (!this.adapter.acpPrompt) return live.backgroundTask(toolUseId)
    const sessionId = acp.toolCallSession(toolUseId)
    if (sessionId === undefined) return false
    try {
      return (await port.backgroundToolCall({ sessionId, toolCallId: toolUseId })).backgrounded
    } catch {
      return false
    }
  }
}

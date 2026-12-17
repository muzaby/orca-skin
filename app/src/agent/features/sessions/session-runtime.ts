import type { BackgroundEventSource } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { NativeResources } from '../../../shared/native-resources'
import type { NormalizedPermissionMode } from '../../../shared/permission-mode'
import type { SessionSchedule } from '../../../shared/session-schedules'
import {
  harnessEnvFingerprint,
  type ResolvedHarnessSettings
} from '../../adapters/common/harness-config'
import type { RuntimeToolContext } from '../../../data/adapters/common/runtime-tools'
import { McpAdmissionError, type TurnRequest } from '../../adapters/common/turn'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { ManagedRuntime, RuntimeSessionAdapter } from '../../../node/contracts/ports'
import {
  SessionRuntimeStatus,
  type AbortCause,
  type SessionRuntimeState
} from '../../contracts/session-state'
import { reportError } from '../../../node/infra/error-report'
import { getLogger } from '../../../node/infra/log/registry'
import {
  ACP_INVALID_PARAMS,
  AcpPortError,
  acpPromptUnsent,
  type AcpClientSink,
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
  OO_ACP_FLUSH,
  OO_BACKGROUND_TOOL_CALL,
  OO_PROVIDER_MESSAGE,
  type OoAcpExtensionNotification,
  type OoProviderRecord
} from '../../adapters/common/acp-extensions'
import { methods, RequestError, type ClientConnection } from '../../adapters/common/acp-sdk'
import { ACP_AGENT_INFO, ACP_PROTOCOL_VERSION } from '../../adapters/common/acp-connection'
import { acpClientApp, type AcpClientHandlers } from './acp-client-app'
import { createAcpShadow } from './acp-shadow'
import { createAcpReceived, type AcpTaken } from './acp-received'
import { createAcpSessionState, type AcpSessionState } from './acp-session-state'

// 프레임 위임 키 — **채널보다 짧은 수명(체인·턴)을 캡처한 콜백의 정본 목록**이다. 채널은 체인보다
// 오래 살므로 이 콜백들은 spawn 시점 값으로 굳으면 안 되고, 매 send/listen 마다 갈아끼워야 한다.
// 승인·권한 관측 콜백은 어댑터에 넘어가 고정 래퍼를 거치고(`wrapRequest`), 나머지는 Runtime이 읽는다.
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
  'requestApproval',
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

const EMPTY_BATCHES: AsyncIterable<ProviderMessageBatch> = {
  [Symbol.asyncIterator](): AsyncIterator<ProviderMessageBatch> {
    return { next: async () => ({ done: true, value: undefined as never }) }
  }
}

function isTerminal(ev: NormalizedEvent): boolean {
  return ev.type === 'telemetry' || ev.type === 'error' || ev.type === 'turn.aborted'
}

// 0143 — 백그라운드 스코프 이벤트인가: 서브에이전트 child(parentToolRunId)와 task 진행 신호
// (subagent.task)는 CLI 메인 루프의 턴 경계 **밖에서도**(백그라운드 태스크 동시 실행) 흐른다.
// 취소한 응답의 잔여를 버리는 동안에도 이 이벤트는 다음 수신 프레임으로 넘긴다.
function isBackgroundScoped(ev: NormalizedEvent): boolean {
  if (ev.type === 'subagent.task') return true
  return (ev as { parentToolRunId?: string }).parentToolRunId !== undefined
}

// 처리기가 보낸 prompt 와 하네스 삽입의 대조(0354 · ADR-022) — 채널마다 하나다. ACP 표준대로 messageId 는 prompt
// 응답으로만 안다: 삽입(`user_message`)이 응답보다 먼저 오면 그 표지는 응답을 기다리고, 처리기 prompt 가 모두 끝났는데도
// 짝이 없으면 아무것도 내지 않는다(처리기 prompt 의 삽입이 아니다).
class InsertionCorrelation {
  private outstanding = 0
  private readonly responded = new Map<string, OutgoingPrompt>()
  private readonly awaiting = new Map<
    string,
    { sessionId: string; resolve(event: NormalizedEvent | undefined): void }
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
  inserted(sessionId: string, messageId: string): Promise<NormalizedEvent | undefined> | undefined {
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

// 확정 신호(0354) — 지금 확정 신호와 같은 모양이다(uuid = 대기 배치 키 · nativeMessageId = 삽입 messageId).
function insertedEvent(
  sessionId: string,
  messageId: string,
  prompt: OutgoingPrompt
): NormalizedEvent {
  return {
    type: 'input.echo',
    sessionId,
    text: prompt.input.text,
    nativeMessageId: messageId,
    ...(prompt.key !== undefined ? { uuid: prompt.key } : {})
  }
}

// 넘기지 않은 prompt 의 거부(0353) — 프레임 소비자(runAttempt)가 다음 길을 고른다. `rejection` 은 포트 오류다.
class PromptUnsent extends Error {
  constructor(
    readonly unsent: AcpPromptUnsent,
    readonly rejection: AcpPortError
  ) {
    super(rejection.message)
    this.name = 'PromptUnsent'
  }
}

// 처리기가 보내는 prompt 하나 — 요청 키는 대기 배치 uuid(echo 상관키)다.
interface OutgoingPrompt {
  key: string | undefined
  input: AcpPromptInput
}

// 턴 프레임 — 채널 pump 가 밀어넣고(consumer 는 TurnCoordinator) terminal 에서 닫히는 이벤트 큐.
// streaming-input 과 같은 wake 패턴. fail 은 채널 스트림 예외를 프레임 소비자에게 전파한다.
// 프레임 항목 — 이벤트 또는 삽입 표지(0354). 표지는 prompt 응답으로 배치를 찾을 때까지 그 뒤 항목을 붙든다.
type FrameEntry = NormalizedEvent | { pending: Promise<NormalizedEvent | undefined> }

class Frame {
  private readonly queue: FrameEntry[] = []
  private done = false
  private error: unknown = null
  private wake: (() => void) | null = null

  push(ev: NormalizedEvent): void {
    this.enqueue(ev)
  }

  // 삽입 표지(0354) — 풀리면 확정 신호(`input.echo`)이고, 처리기 prompt 가 아니면 아무것도 내지 않는다.
  pushPending(pending: Promise<NormalizedEvent | undefined>): void {
    this.enqueue({ pending })
  }

  private enqueue(entry: FrameEntry): void {
    if (this.done) return
    this.queue.push(entry)
    this.wake?.()
    this.wake = null
  }

  end(): void {
    this.done = true
    this.wake?.()
    this.wake = null
  }

  // 사용자 취소 — **이미 도착한 이벤트는 그대로 배달**하고 `error` 만 걷어낸다. 전량 폐기하면
  // ⓐ 모델이 이미 만든 부분 답변의 꼬리가 화면·DB 양쪽에서 사라지고 ⓑ 같은 배치의 `telemetry`
  // 까지 버려져 그 턴의 usage/cost 가 집계되지 않는다. 걸러야 하는 것은 "취소를 실패로 재표시하는
  // error 버블" 하나뿐이다(보고 ①). 취소 후 push 는 `done` 가드가 이미 막는다.
  cancel(): void {
    for (let index = this.queue.length - 1; index >= 0; index -= 1) {
      const entry = this.queue[index]
      if ('type' in entry && entry.type === 'error') this.queue.splice(index, 1)
    }
    this.end()
  }

  fail(err: unknown): void {
    this.error = err
    this.end()
  }

  async *iterate(): AsyncIterable<NormalizedEvent> {
    while (true) {
      while (this.queue.length > 0) {
        const entry = this.queue.shift()!
        if ('pending' in entry) {
          const ev = await entry.pending
          if (ev) yield ev
          continue
        }
        yield entry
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

// SessionRuntime: send() 1회 = 턴 프레임 1개(retry 정책은 TurnCoordinator 소유 — 프레임 에러 시
// send() 재호출 = respawn+resume 콜드 패스). 0067: persistent + pushTurn 어댑터는 **단일 채널
// pump** 가 어댑터 스트림을 계속 소비하며 프레임(1 프레임=1 턴)으로 절단한다 — terminal 에서
// 프레임만 닫고 채널(live)은 유지. 프레임 밖 도착 이벤트(CLI 자동 픽업 턴)는 unframed 버퍼에
// 쌓였다가 다음 openFrame() 이 프레임 안으로 흘린다(자동 연속 턴 오픈은 chat-turn 의
// pendingMessages 폴링이 담당).
export class SessionRuntime implements ManagedRuntime {
  private readonly status = new SessionRuntimeStatus()
  private live: LiveTurn | null = null
  // 채널 신호 — spawn 시 어댑터에 넘기는 유일한 abort 신호(턴 신호와 분리, 0067). 채널 폐기
  // (close/teardown)에서만 abort 된다. 턴 취소는 interrupt() 경로(markAborted)로 채널을 살린다.
  private channelController = new AbortController()
  private runtimeToolContext: ChannelToolContext | null = null
  private pumpRunning = false
  private nextChannelToken = 0
  private channelTokenValue: number | null = null
  private frame: Frame | null = null
  // routeBatch가 terminal을 본 순간 `frame`은 비워지지만, consumer가 같은 provider 배치의
  // 후속 이벤트를 아직 읽는 짧은 구간은 남는다. 취소가 그 사이 들어와도 unread error를 지울 수
  // 있도록 전달 중인 프레임을 별도로 붙든다(라우팅 소유권과 소비 소유권을 분리).
  private consumingFrame: Frame | null = null
  // 0136 — 현재 프레임이 listen 프레임(입력 push 없는 소비)인가. endListenFrame 릴리즈 밸브가
  // 일반 턴 프레임을 오폐쇄하지 않도록 참조를 구분해 든다.
  private listenFrame: Frame | null = null
  // 프레임 조기 이탈(취소/스톨) 후 그 턴의 잔여 이벤트를 terminal 까지 드랍하는 상태. draining
  // 중 send 가 오면 이벤트 소속을 구분할 수 없으므로 채널을 teardown 하고 respawn 한다(안전 열화).
  private draining = false
  // 프레임 밖 적체 — 배치마다 그 배치에서 구간이 끝났는지(포트 idle)를 함께 둔다(0350).
  // 삽입 표지(0354)는 그 자리의 배치 앞에 선다 — 프레임이 없을 때도 적체에 함께 둔다.
  private unframed: {
    batch: ProviderMessageBatch
    ended: boolean
    pending?: Promise<NormalizedEvent | undefined>[]
  }[] = []
  // 처리기 prompt 와 삽입의 대조(0354) — 채널마다 새로 둔다.
  private insertions = new InsertionCorrelation()
  private schedules: readonly SessionSchedule[] = []
  private pendingWakeup = false
  private scheduleSessionId: string | null = null

  get hasSchedules(): boolean {
    return this.channelAlive && (this.schedules.length > 0 || this.pendingWakeup)
  }
  // 0350 — 하네스의 foreground 상태(포트 `state_update`). 응답 중 판단과 구간의 끝을 이 값으로
  // 정한다 — endListenFrame 밸브 · chat-turn 의 "pushTurn 은 유휴 채널에서만" · 잔여 버림이 읽는다.
  private readonly acpState: AcpSessionState
  // 짝 장치(0359 T-03) — 처리기가 받은 갱신을 저장 스트림이 원천 이벤트와 함께 꺼낸다. 4단계에서 지운다.
  private readonly acpReceived = createAcpReceived()
  // 원본 메시지 기록(0362 D-007) — 처리기가 받은 확장 갱신을 배치의 백그라운드 사실보다 먼저 보낸다.
  private providerRecords: OoProviderRecord[] = []
  // routeBatch 가 마지막으로 본 끝난 구간 수 — 이 배치에서 구간이 끝났는지를 가른다.
  private routedSegments = 0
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
  private providerSource: BackgroundEventSource | undefined
  private providerSessionId: string | undefined
  // 0125: 채널 spawn 시 어댑터에 주입된 providerSettings 의 불투명 기록 — 내용 해석·비교는
  // 호출자(chat-turn + features/harnesses 판정) 소관이고 여기선 기록/해제만 한다(0016 중립).
  // spawn 성공 시 갱신, teardown/채널 사망 시 해제 — channelAlive 인 동안만 유효.
  private spawnedSettings: ResolvedHarnessSettings | undefined
  // 채널이 마지막으로 받은 model(0352 D-003) — 권한 판단·표시에 쓰이며, 같은 공급자 안 모델 변경은
  // 채널을 다시 띄우지 않고 `setConfig` 로 바꾼다. spawn 성공 시 갱신, teardown/사망 시 해제.
  private spawnedModelValue: string | undefined
  private spawnedPermissionModelValue: string | undefined
  private spawnedFingerprint: string | undefined
  private spawnedRuntimeToolsRevisionValue: number | undefined
  private spawnedManagedMcpRevisionValue: number | undefined
  private spawnedAgentProfileKeyValue: string | undefined
  // 채널의 ACP 연결(0362 D-004) — 처리기 쪽 client 앱을 어댑터 agent 앱에 이은 것. 채널이 내려가면 버린다.
  private agentConnection: ClientConnection | undefined

  constructor(
    private readonly adapter: RuntimeSessionAdapter,
    private readonly closePolicy: ClosePolicy = 'persistent',
    // 채널의 ACP client(0347). 기본은 그림자 기록기 — H4 가 세션 처리기로 바꾼다.
    private readonly acpClient: AcpClientSink = createAcpShadow(adapter.id)
  ) {
    this.acpState = createAcpSessionState(acpClient, {
      onInserted: (sessionId, messageId) => this.insertionMarker(sessionId, messageId)
    })
  }
  // Persistent 정책 핸들만 idle 보존·cross-turn 재사용 대상(Supervisor.releaseRuntime 판정).
  get reusable(): boolean {
    return this.closePolicy === 'persistent'
  }

  /** 이 이벤트와 함께 저장할, 처리기가 받은 ACP 갱신(0359 T-03 — 받은 차례 · 값 그대로). */
  takeAcp(event: NormalizedEvent): AcpTaken[] {
    return this.acpReceived.take(event)
  }

  // 배치가 싣는 갱신을 원천 이벤트에 붙인다(0362 — 배달 원천 번호). 배달 경계 뒤에 부른다.
  private attachAcp(batch: ProviderMessageBatch): void {
    this.acpReceived.attach(batch.events, batch.acpOwners ?? [])
  }

  // 사용자 메시지를 하네스 삽입으로 확정한다(0354 · ADR-022) — 포트 prompt 어댑터. 턴 조정자는 첫 모델 출력으로
  // 확정하지 않는다. 지금 길 어댑터(mock·시험 흉내)는 지금 확정(어댑터 echo · 첫 모델 출력) — H5 가 지운다.
  get confirmsByInsertion(): boolean {
    return this.adapter.acpPrompt === true
  }

  // 채널(장수명 query) 생존 여부 — chat-turn 이 carryover(채널 사망 시에만) 판정에 읽는다.
  get channelAlive(): boolean {
    return this.pumpRunning && this.live != null
  }

  // 0143 — CLI mid-turn 여부(자동/알림 턴 포함). chat-turn 턴-후 루프가 "held flush(pushTurn)는
  // 유휴 채널에서만" 을 판정한다.
  private readonly activeMcpCalls = new Set<string>()

  get nativeInputChangePending(): boolean {
    return this.live?.inputResourcesChanged?.() === true
  }

  get hasPendingMcpCalls(): boolean {
    return this.activeMcpCalls.size > 0
  }

  get channelBusy(): boolean {
    return this.acpState.foreground !== 'idle' || this.draining
  }

  get currentSegment(): string | undefined {
    return this.acpState.currentSegment
  }

  // 0143 — 프레임 밖 적체(unframed) 존재 여부. 백로그가 있으면 pushTurn 전에 listen 드레인이
  // 먼저 소화해야 새 프레임이 이전 턴 잔여/terminal 을 승계하지 않는다.
  get hasUnframedBacklog(): boolean {
    return this.unframed.length > 0
  }

  // 0125: 살아있는 채널이 스폰될 때 주입된 providerSettings — chat-turn 이 이번 턴 해석본과
  // 내용 비교(providerSettingsChangedSinceSpawn)해 respawn 을 판정한다.
  get spawnedProviderSettings(): ResolvedHarnessSettings | undefined {
    return this.spawnedSettings
  }

  // 채널의 지금 모델(0352 D-003). channelAlive 인 동안만 유효.
  get spawnedModel(): string | undefined {
    return this.spawnedModelValue
  }

  get spawnedPermissionModel(): string | undefined {
    return this.spawnedPermissionModelValue
  }

  // 0188 — spawn 당시 **최종 env** 의 비교값. 내용 해석은 하지 않는다(불투명 문자열) — 판정은
  // 호출자(chat-turn)가 같은 함수로 만든 값과 비교한다. settings 차원은 위
  // `spawnedProviderSettings` 가 0125 의 보수적 null 의미론과 함께 따로 소유한다.
  // **진단으로 노출하지 않는다**: secret 원문이 들어 있다.
  get spawnedRuntimeEnvFingerprint(): string | undefined {
    return this.spawnedFingerprint
  }

  get spawnedRuntimeToolsRevision(): number | undefined {
    return this.spawnedRuntimeToolsRevisionValue
  }
  get spawnedManagedMcpRevision(): number | undefined {
    return this.spawnedManagedMcpRevisionValue
  }
  managedMcpRevision(
    snapshot: import('../../../node/adapters/common/managed-mcp').ManagedMcpSnapshot | undefined
  ): number | undefined {
    return this.adapter.restartRevision
      ? this.adapter.restartRevision(snapshot)
      : snapshot?.revision
  }
  get spawnedExtraDirs(): readonly string[] | undefined {
    return this.runtimeToolContext?.extraDirs
  }
  get spawnedAgentProfileKey(): string | undefined {
    return this.spawnedAgentProfileKeyValue
  }

  get eventBatches(): AsyncIterable<ProviderMessageBatch> {
    // 인터페이스 호환용(LiveTurn) — 채널 이벤트는 pump 가 소유하므로 외부 소비 금지.
    return this.pumpRunning ? EMPTY_BATCHES : (this.live?.eventBatches ?? EMPTY_BATCHES)
  }

  /** 현재 provider 채널 화신. 제출마다가 아니라 spawn/respawn에서만 바뀐다. */
  get channelToken(): number | null {
    return this.channelTokenValue
  }

  get providerGeneration(): string | undefined {
    return this.live?.providerGeneration ?? this.providerSource?.generation
  }

  async reinitialize(): Promise<void> {
    const live = this.live
    if (!live?.reinitialize) throw new Error('Session does not support reinitialization')
    const source = this.providerSource
    if (source && this.providerSessionId)
      this.delegate.onProviderEvent?.({
        type: 'background.connection',
        sessionId: this.providerSessionId,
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
    return (
      (this.frame !== null && this.frame !== this.listenFrame) ||
      this.acpState.foreground !== 'idle'
    )
  }

  send(req: TurnRequest): AsyncIterable<NormalizedEvent> {
    return this.runAttempt(req)
  }

  // listen 턴(0136) — 입력을 push 하지 않고 프레임만 열어 CLI 가 스스로 여는 자동 턴(백그라운드
  // 서브에이전트 진행·task_notification·완료 알림 턴)을 소비한다. 채널이 없거나 죽었으면 들을
  // 것이 없다 — 즉시 종료(mock/oneshot 포함 자연 무해). 유휴 중 쌓인 백로그(unframed)는
  // openFrame 이 선합류하므로 적체분도 이 프레임으로 배달된다.
  // send() 의 모드 플래그가 아니라 별도 메서드다(0149) — 어댑터 계약에 listen 불리언을 싣지 않는다.
  listen(req: TurnRequest): AsyncIterable<NormalizedEvent> {
    return this.runListen(req)
  }

  private async *runListen(req: TurnRequest): AsyncIterable<NormalizedEvent> {
    this.status.beginSend()
    this.adoptDelegate(req)
    if (!this.pumpRunning || this.live == null) {
      this.status.markLive()
      return
    }
    const frame = this.openFrame(true)
    this.listenFrame = frame
    try {
      yield* this.consumeFrame(frame)
    } finally {
      if (this.listenFrame === frame) this.listenFrame = null
    }
  }

  private adoptDelegate(req: TurnRequest): void {
    this.delegate = pickFrameDelegates(req)
    this.mainApprovalSignal = req.signal
  }

  private async *runAttempt(req: TurnRequest): AsyncIterable<NormalizedEvent> {
    // A foreground submission must not overtake an idle configuration operation.
    await this.configurationFlight?.catch(() => undefined)
    this.status.beginSend()
    this.adoptDelegate(req)

    // draining(직전 턴 잔여 드랍) 중의 새 턴은 이벤트 소속 구분이 불가 — 채널 respawn(안전 열화).
    if (this.draining || this.unframed.length > 0) this.teardownChannel()

    // 포트 prompt 어댑터(0353 · ADR-021) — 모든 입력을 session/prompt 로 보낸다.
    if (this.adapter.acpPrompt) {
      yield* this.runPromptAttempt(req)
      return
    }

    // 장수명 채널 생존 → 후속 턴 이어붙이기(프레임 오픈 후 push — 이른 이벤트 유실 방지).
    const live = this.live
    if (live?.pushTurn && this.pumpRunning) {
      const frame = this.openFrame(false)
      let restart = false
      try {
        if (req.canSubmitInitial && !req.canSubmitInitial()) {
          throw new Error('submission_stale:before-continuation')
        }
        await this.applySettings(live, req)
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
        if (this.frame === frame) this.frame = null
        frame.end()
        if (!this.cancelled) this.status.markError(null)
        throw err
      }
      if (!restart) {
        yield* this.consumeFrame(frame)
        return
      }
    }

    // 스폰 — 채널이 없거나 죽었거나 pushTurn 미지원(mock). 콜백은 delegate 래퍼로 치환해
    // 채널이 턴을 넘어도 현재 턴의 콜백이 호출되게 한다. spawn 경계는 카탈로그(0124) 기록 —
    // sendMessage 동기 호출이 spawn 경계이며, 이후 스트림 실패는 chat.turn.failed 가 담당한다.
    // admission 은 spawn 기록·도구 컨텍스트보다 먼저다 — 띄우지 않은 시도를 started 로 남기지 않는다.
    // 준비는 판정보다 앞이다 — 준비 중 바뀐 상태를 판정이 보고, 판정과 spawn 사이에는 await 가 없다.
    const spawnController = this.channelController
    const rollbackSpawn = (): void => {
      // A failed spawn has no live handle to retire its signal. The next reserved
      // input must start on a fresh channel even if this attempt was interrupted.
      if (this.channelController === spawnController && !this.live) this.retireChannel()
      req.rollbackInitialSubmission?.()
    }
    let prepared: unknown
    try {
      prepared = await this.prepareSpawn(req)
    } catch (error) {
      rollbackSpawn()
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
    this.runtimeToolContext = toolContext
    try {
      while (true) {
        spawned = this.adapter.sendMessage(
          this.wrapRequest(prepared === undefined ? req : { ...req, prepared })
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
      if (this.runtimeToolContext === toolContext) this.runtimeToolContext = null
      rollbackSpawn()
      log.error('engine.spawn.failed', err, { provider: this.adapter.id })
      throw err
    }
    log.info('engine.spawn.completed', { provider: this.adapter.id })
    const channelToken = this.recordSpawn(spawned, req)
    if (spawned.pushTurn && this.closePolicy === 'persistent') {
      const frame = this.openFrame(false)
      this.startPump(spawned, channelToken)
      yield* this.consumeFrame(frame)
      return
    }
    yield* this.consumeTurnScoped(spawned)
  }

  // 포트 prompt 시도(0353) — 살아 있는 채널이면 prompt 하나, 아니면 채널을 열기만 하고 프렐류드·본 프롬프트를
  // 차례로 prompt 한다. 보내는 순간 전달됨이고(D-003), 넘기기 전 거부는 `promptRejected` 가 프레임으로 나른다.
  private async *runPromptAttempt(req: TurnRequest): AsyncGenerator<NormalizedEvent, void> {
    const main: OutgoingPrompt = {
      key: req.promptUuid,
      input: {
        text: req.text,
        ...(req.attachmentTexts ? { attachmentTexts: req.attachmentTexts } : {}),
        ...(req.attachmentImages ? { attachmentImages: req.attachmentImages } : {}),
        ...(req.requirements ? { requirements: req.requirements } : {})
      }
    }
    const live = this.live
    if (live?.agent && this.pumpRunning) {
      const frame = this.openFrame(false)
      try {
        if (req.canSubmitInitial && !req.canSubmitInitial())
          throw new Error('submission_stale:before-continuation')
        await this.applySettings(live, req)
      } catch (err) {
        this.teardownChannel()
        this.abandonFrame(frame)
        throw err
      }
      if (!(yield* this.promptAndConsume(live, req, frame, [main], 'continuation'))) return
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
      const spawned = await this.openForPrompt(req)
      const frame = this.openFrame(false)
      this.startPump(spawned, this.channelTokenValue!)
      if (!(yield* this.promptAndConsume(spawned, req, frame, [...preludes, main], 'initial')))
        return
    }
  }

  // 채널을 열기만 한다(입력 없이 — `openOnly`). 기록·도구 문맥은 지금 스폰과 같다.
  private async openForPrompt(req: TurnRequest): Promise<LiveTurn> {
    const spawnController = this.channelController
    const rollbackSpawn = (): void => {
      if (this.channelController === spawnController && !this.live) this.retireChannel()
      req.rollbackInitialSubmission?.()
    }
    let prepared: unknown
    try {
      prepared = await this.prepareSpawn(req)
    } catch (error) {
      rollbackSpawn()
      throw error
    }
    const log = getLogger().child('engine')
    log.info('engine.spawn.started', { provider: this.adapter.id })
    const toolContext = new ChannelToolContext({
      sessionId: req.sessionId,
      cwd: req.cwd,
      extraDirs: req.extraDirs
    })
    this.runtimeToolContext = toolContext
    let spawned: LiveTurn
    try {
      spawned = this.adapter.sendMessage(
        this.wrapRequest({
          ...(prepared === undefined ? req : { ...req, prepared }),
          openOnly: true
        })
      )
      if (!spawned.agent || this.closePolicy !== 'persistent') {
        spawned.close()
        throw new Error('포트 prompt 채널이 아니다')
      }
    } catch (err) {
      toolContext.close()
      if (this.runtimeToolContext === toolContext) this.runtimeToolContext = null
      rollbackSpawn()
      log.error('engine.spawn.failed', err, { provider: this.adapter.id })
      throw err
    }
    log.info('engine.spawn.completed', { provider: this.adapter.id })
    this.recordSpawn(spawned, req)
    return spawned
  }

  // 프레임을 열어 둔 채 prompt 를 보내고(보내는 순간 전달됨 — D-003) 프레임을 소비한다. 넘기기 전 거부가
  // `restart` 면 참을 돌려준다(호출자가 새 채널을 열어 같은 입력을 다시 보낸다).
  private async *promptAndConsume(
    live: LiveTurn,
    req: TurnRequest,
    frame: Frame,
    prompts: OutgoingPrompt[],
    stage: 'continuation' | 'initial'
  ): AsyncGenerator<NormalizedEvent, boolean> {
    const sent = { active: true, handled: false }
    try {
      // 판정과 보내기 사이에 await 가 없다 — 보낸 뒤 바로 전달됨으로 바꾼다.
      if (req.canSubmitInitial && !req.canSubmitInitial())
        throw new Error(`submission_stale:before-${stage === 'initial' ? 'spawn' : stage}`)
      const agent = this.live === live ? this.agentConnection?.agent : undefined
      if (!agent) throw new Error('no_agent_connection:before-prompt')
      const insertions = this.insertions
      for (const prompt of prompts) {
        insertions.sent()
        agent
          .request(methods.agent.session.prompt, acpPromptRequest(req.sessionId ?? '', prompt.input, prompt.key))
          .then(
            (response) => insertions.respond(response.messageId, prompt),
            (error: unknown) => this.promptRejected(error, req, frame, sent)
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
      this.abandonFrame(frame)
      throw err
    }
    try {
      yield* this.consumeFrame(frame)
      return false
    } catch (err) {
      if (!(err instanceof PromptUnsent)) throw err
      if (err.unsent === 'restart') {
        this.teardownChannel()
        this.status.beginSend()
        return true
      }
      if (err.unsent === 'failed') this.teardownChannel()
      // 지금 길과 같은 오류를 던진다 — 재시도 분류는 원 오류로 한다.
      throw err.rejection.cause ?? err.rejection
    } finally {
      sent.active = false
    }
  }

  // 넘기기 전 거부(0353) — 시도가 아직 프레임을 소비하는 동안 한 번만 처리한다. 예약을 보내기 전 상태로
  // 되돌리고(`retry` 면 사용자에게 돌려주고) 프레임을 끝낸다. 넘긴 뒤 채널이 닫혀 삽입되지 않은 거부와 시도가
  // 끝난 뒤의 거부는 지금 길(채널 스트림 · 미확정 예약)이 맡는다.
  private promptRejected(
    error: unknown,
    req: TurnRequest,
    frame: Frame,
    sent: { active: boolean; handled: boolean }
  ): void {
    if (sent.handled || !sent.active) return
    const unsent = acpPromptUnsent(error)
    if (!unsent) return
    sent.handled = true
    req.reopenInitialSubmission?.()
    if (unsent === 'retry') req.rollbackInitialSubmission?.()
    if (this.frame === frame) this.frame = null
    // 표지가 있으면 포트 오류다(acpPromptUnsent).
    frame.fail(new PromptUnsent(unsent, error as AcpPortError))
  }

  // 채널 세션의 삽입(0354) — 그 자리에 표지를 세운다(같은 하네스 신호의 배치보다 앞). 취소한 응답을 버리는 동안의
  // 삽입은 지금처럼 버린다(미확정 예약의 지금 길).
  private insertionMarker(sessionId: string, messageId: string): void {
    const pending = this.insertions.inserted(sessionId, messageId)
    if (!pending || this.draining) return
    if (this.frame) this.frame.pushPending(pending)
    else
      this.unframed.push({ batch: { sequence: -1, events: [] }, ended: false, pending: [pending] })
    this.notifyChannelActivity()
  }

  private abandonFrame(frame: Frame): void {
    if (this.frame === frame) this.frame = null
    frame.end()
    if (!this.cancelled) this.status.markError(null)
  }

  // 어댑터의 비동기 준비 단계. 취소(턴 중단·채널 회수·런타임 폐기)는 신호로 전달하고, 끝났을 때
  // 취소돼 있으면 띄우지 않는다. 실패·취소 모두 최초 제출을 되돌리고 던진다.
  private async prepareSpawn(req: TurnRequest): Promise<unknown> {
    // 턴 중단(채널 없음)·채널 회수·런타임 폐기는 모두 이 신호를 abort 한다(`markAborted`·`retireChannel`).
    const signal = this.channelController.signal
    const prepared = await this.adapter.prepareTurn?.(req, signal)
    if (signal.aborted || this.cancelled) throw new Error('submission_cancelled:before-spawn')
    if (req.canSubmitInitial && !req.canSubmitInitial())
      throw new Error('submission_stale:before-spawn')
    return prepared
  }

  // 띄운 채널의 기록 — 채널 화신·공급자 원천·spawn 경계 값(0124·0125·0188·0190).
  private recordSpawn(spawned: LiveTurn, req: TurnRequest): number {
    this.live = spawned
    const channelToken = ++this.nextChannelToken
    this.channelTokenValue = channelToken
    this.providerSource = spawned.providerGeneration
      ? {
          generation: spawned.providerGeneration,
          sequence: -1,
          receivedAt: Date.now(),
          replay: false
        }
      : undefined
    this.providerSessionId = req.sessionId ?? undefined
    this.spawnedSettings = req.providerSettings
    // 조립부가 이미 계산한 값을 그대로 쓴다 — 같은 env 를 두 번 접지 않는다(0190).
    // 부재 시에만 계산한다(주입 경로 밖에서 만든 요청).
    this.spawnedFingerprint = req.envFingerprint ?? harnessEnvFingerprint(req.env)
    this.spawnedModelValue = req.model
    this.spawnedPermissionModelValue = req.permissionModel ?? req.model
    this.spawnedRuntimeToolsRevisionValue = req.extensions.runtimeTools?.revision
    this.spawnedManagedMcpRevisionValue = this.managedMcpRevision(req.extensions.managedMcp)
    this.spawnedAgentProfileKeyValue = req.extensions.agentProfileKey
    this.connectAgent(spawned)
    return channelToken
  }

  // 어댑터 채널의 agent 앱에 처리기 쪽 client 앱을 잇고 `initialize` 로 프로토콜을 연다(0362 D-004). 갱신과 사용자
  // 응답 요청은 채널 신호를 따른다 — 내려간 채널의 늦은 갱신은 그림자 기록기로만 간다.
  private connectAgent(spawned: LiveTurn): void {
    this.agentConnection = undefined
    const agentApp = spawned.agent
    if (!agentApp) return
    const channelSignal = this.channelController.signal
    const connection = acpClientApp({
      update: (notification) => {
        if (channelSignal.aborted) {
          this.acpClient.update(notification)
          return
        }
        this.acpState.update(notification)
        this.acpReceived.received(notification)
      },
      extension: (notification) => {
        if (!channelSignal.aborted) {
          this.acpState.extension(notification)
          this.queueProviderRecord(notification)
        } else this.acpClient.extension?.(notification)
      },
      requestPermission: async (params, signal) =>
        (await this.answerUserRequest(
          channelSignal,
          { method: methods.client.session.requestPermission, params },
          signal
        )) as Awaited<ReturnType<AcpClientHandlers['requestPermission']>>,
      createElicitation: async (params, signal) =>
        (await this.answerUserRequest(
          channelSignal,
          { method: methods.client.elicitation.create, params },
          signal
        )) as Awaited<ReturnType<AcpClientHandlers['createElicitation']>>
    }).connect(agentApp)
    this.agentConnection = connection
    connection.agent
      .request(methods.agent.initialize, {
        protocolVersion: ACP_PROTOCOL_VERSION,
        info: ACP_AGENT_INFO,
        capabilities: {}
      })
      .catch((error: unknown) =>
        getLogger().child('engine').error('acp.initialize.failed', error, {
          provider: this.adapter.id
        })
      )
  }

  // 턴-스코프 소비(0067 이전 동작 보존) — terminal 에서 핸들을 닫는다(mock/oneshot).
  private async *consumeTurnScoped(live: LiveTurn): AsyncIterable<NormalizedEvent> {
    let terminal = false
    const channelToken = this.channelTokenValue
    try {
      for await (const batch of live.eventBatches) {
        // 배치의 원본 기록은 배달 경계 뒤에 싣는다 — 연결 갱신이 배치보다 늦게 도착하는 경로다(pump 와 같은 규칙).
        await this.flushAcp(live)
        if (this.live !== live || this.channelTokenValue !== channelToken) return
        this.routeProviderRecords()
        this.routeProviderEvents(batch)
        this.attachAcp(batch)
        for (const ev of batch.events) {
          this.acpReceived.delivered(ev)
          yield ev
        }
        terminal = batch.events.some(isTerminal)
        if (terminal) {
          live.close()
          this.status.markLive()
        }
      }
      if (!terminal) this.status.markLive()
    } catch (err) {
      if (!this.cancelled) {
        this.status.markError(null)
        this.delegate.onChannelFailed?.()
      }
      throw err
    } finally {
      this.retireChannel(live)
    }
  }

  // consumer 조기 이탈(coordinator return/throw) 시 채널은 유지하되 이 턴 잔여를 draining 으로
  // 넘긴다 — 다음 terminal 까지 드랍(routeEvent). 에러 시 상태 전이는 pump(finishPump)가 아니라
  // 소비 측에서 판정한다(cancelled 우선).
  private async *consumeFrame(frame: Frame): AsyncIterable<NormalizedEvent> {
    const toolContext = this.runtimeToolContext
    this.consumingFrame = frame
    try {
      for await (const ev of frame.iterate()) {
        this.acpReceived.delivered(ev)
        yield ev
      }
    } catch (err) {
      if (!this.cancelled) this.status.markError(null)
      throw err
    } finally {
      toolContext?.cancelUnconfirmed()
      if (this.consumingFrame === frame) this.consumingFrame = null
      if (this.frame === frame) {
        this.frame = null
        this.draining = true
      }
      this.notifyChannelActivity()
    }
  }

  private openFrame(claimUnframed: boolean): Frame {
    const frame = new Frame()
    // 소속이 확인된 listen만 자동 provider 턴 backlog를 인수한다. 사용자 입력 프레임이 이를
    // 가져가면 이전 턴의 error/result가 다음 답변으로 재귀속되므로 runAttempt는 채널을 격리한다.
    if (claimUnframed) {
      const backlog = this.unframed.splice(0)
      for (let index = 0; index < backlog.length; index += 1) {
        const { batch, ended, pending } = backlog[index]
        for (const marker of pending ?? []) frame.pushPending(marker)
        for (const ev of batch.events) frame.push(ev)
        if (ended) {
          // 이미 terminal까지 적체된 자동 턴은 여기서 닫는다. 뒤쪽 배치는 다음 listen의 소유라
          // 다시 unframed에 남기고, 닫힌 프레임을 routing slot에 걸어 새 이벤트를 유실시키지 않는다.
          this.unframed.push(...backlog.slice(index + 1))
          frame.end()
          this.notifyChannelActivity()
          return frame
        }
      }
    }
    this.frame = frame
    this.notifyChannelActivity()
    return frame
  }

  private startPump(live: LiveTurn, channelToken: number): void {
    this.pumpRunning = true
    this.routedSegments = this.acpState.endedSegments
    this.notifyChannelActivity()
    void (async () => {
      let pumpError: unknown = null
      try {
        for await (const batch of live.eventBatches) {
          // 배치의 ACP 갱신은 배치보다 먼저 처리기에 닿아야 짝이 맞는다 — 배달 경계를 기다린다(0362 D-004).
          await this.flushAcp(live)
          if (this.live !== live || this.channelTokenValue !== channelToken) return
          this.routeBatch(channelToken, batch)
          this.notifyChannelActivity()
        }
        await this.flushAcp(live)
        if (this.live === live) this.routeProviderRecords()
      } catch (err) {
        pumpError = err
      }
      if (this.live !== live) return
      this.finishPump(pumpError)
    })()
  }

  // 같은 연결의 배달 경계 — 이 요청의 응답이 오면 그 앞의 `session/update` 가 모두 처리기에 적용됐다.
  private async flushAcp(live: LiveTurn): Promise<void> {
    const agent = this.live === live ? this.agentConnection?.agent : undefined
    if (!agent) return
    await agent.request(OO_ACP_FLUSH, {}).catch(() => undefined)
  }

  // 구간의 끝은 포트 idle 이다(0350). 포트가 running 을 알린 적 없이 온 끝 이벤트(running 전 실패)는
  // 그 자체로 끝이고, 포트가 running 인 동안 온 끝 이벤트는 구간을 끝내지 않는다.
  private segmentEnded(batch: ProviderMessageBatch): boolean {
    const idleTransition = this.acpState.endedSegments !== this.routedSegments
    this.routedSegments = this.acpState.endedSegments
    return idleTransition || (this.acpState.foreground === 'idle' && batch.events.some(isTerminal))
  }

  private routeBatch(channelToken: number, routed: ProviderMessageBatch): void {
    if (this.channelTokenValue !== channelToken) return
    // 포트 prompt 어댑터의 echo 는 확정 신호가 아니다(0354) — 확정은 삽입 표지가 낸다.
    const batch = this.adapter.acpPrompt
      ? { ...routed, events: routed.events.filter((event) => event.type !== 'input.echo') }
      : routed
    this.attachAcp(routed)
    this.routeProviderRecords()
    this.routeProviderEvents(batch)
    const ended = this.segmentEnded(batch)
    if (batch.events.length === 0 && !ended) return
    for (const event of batch.events) {
      if (this.adapter.id === 'claude') {
        if (event.type === 'tool.call.started' && event.toolName.startsWith('mcp__'))
          this.activeMcpCalls.add(event.toolRunId)
        else if (event.type === 'tool.call.completed') this.activeMcpCalls.delete(event.toolRunId)
        else if (event.type === 'tool.call.retracted')
          for (const id of event.toolRunIds) this.activeMcpCalls.delete(id)
      }
      if (event.type === 'session.schedules') {
        this.schedules = event.schedules
        this.pendingWakeup = event.pendingWakeup === true
        this.scheduleSessionId = event.sessionId
        this.delegate.onSessionSchedules?.(event.sessionId, event.schedules, this.pendingWakeup)
      }
    }
    if (this.draining) {
      // interrupt는 메인 응답만 버린다. 독립 작업의 자식 본문/생각/도구 결과는 다음
      // 수신 프레임으로 넘기며, provider lane은 위에서 이미 정확히 한 번 처리했다.
      const background = batch.events.filter(isBackgroundScoped)
      if (background.length > 0) {
        if (this.frame) {
          for (const event of background) this.frame.push(event)
        } else {
          this.unframed.push({
            batch: { sequence: batch.sequence, events: background },
            ended: false
          })
        }
      }
      // 조기 이탈한 턴의 잔여 — 구간이 끝나면(포트 idle) 드레인 종료, 채널 유휴 복귀.
      if (ended) {
        this.draining = false
        this.status.markLive()
        // 응답 취소 뒤 열린 수신 프레임은 이 경계를 기다린다. 취소된 tail은 전달하지 않고
        // 프레임만 마쳐 post-turn이 다음 예약/held 입력을 다시 판정하게 한다.
        if (this.frame && this.frame === this.listenFrame) {
          const waiting = this.frame
          this.frame = null
          waiting.end()
        }
      }
      return
    }
    const frame = this.frame
    if (frame) {
      // terminal 전이는 배치 전체가 같은 프레임에 들어간 뒤 적용한다.
      for (const ev of batch.events) frame.push(ev)
      if (ended) {
        this.frame = null
        frame.end()
        this.status.markLive()
      }
      return
    }
    // 프레임 밖 — CLI 가 자기 큐 잔존분을 자동 픽업해 시작한 턴(0067 W3 에서 자동 프레임 오픈).
    this.unframed.push({ batch, ended })
  }

  private routeProviderEvents(batch: ProviderMessageBatch): void {
    for (const event of batch.providerEvents ?? []) {
      this.noteProviderSource(event.source, event.sessionId)
      this.observeProvider(() => this.delegate.onProviderEvent?.(event))
    }
  }

  // 원본 메시지는 확장 갱신으로 받는다(0362 D-007). 배치의 사실과 같은 자리에서 같은 규칙으로 기록한다.
  private queueProviderRecord(notification: OoAcpExtensionNotification): void {
    const update = notification.update
    if (update.sessionUpdate !== OO_PROVIDER_MESSAGE) return
    this.providerRecords.push({
      type: 'provider.message',
      sessionId: update.providerSessionId,
      source: update.source,
      raw: update.raw,
      ...(update.interpretationErrors ? { interpretationErrors: update.interpretationErrors } : {})
    })
  }

  private routeProviderRecords(): void {
    if (this.providerRecords.length === 0) return
    const records = this.providerRecords
    this.providerRecords = []
    for (const record of records) {
      this.noteProviderSource(record.source, record.sessionId)
      this.observeProvider(() => this.delegate.onProviderEvent?.(record))
    }
  }

  private noteProviderSource(source: BackgroundEventSource, sessionId: string | undefined): void {
    if (source.replay) return
    this.providerSource = source
    if (sessionId) this.providerSessionId = sessionId
  }

  private observeProvider(observe: () => void): void {
    try {
      observe()
    } catch {
      // Persistence/observer exceptions can contain the original provider payload.
      // Terminate this failed channel with a safe error, never propagate that detail.
      throw new Error('Provider event observation failed')
    }
  }

  // 채널 스트림 종료(정상=입력 close/서브프로세스 종료, 예외=스트림 에러) — 활성 프레임을 마감
  // 하고 채널을 내린다. 다음 send 는 spawn(resume) 콜드 패스.
  private finishPump(err: unknown): void {
    if (err != null && !this.cancelled) this.delegate.onChannelFailed?.()
    this.pumpRunning = false
    this.draining = false
    const frame = this.frame
    this.frame = null
    if (frame) {
      if (err != null) frame.fail(err)
      else frame.end() // terminal 없이 종료 — coordinator 가 합성 telemetry 로 마감
    } else if (err != null) {
      getLogger()
        .child('engine')
        .warn('engine.channel.error', {
          provider: this.adapter.id,
          idle: true,
          message: String(err)
        })
    }
    this.retireChannel()
    getLogger()
      .child('engine')
      .info('engine.channel.teardown', { provider: this.adapter.id, reason: 'stream-ended' })
  }

  // listen 프레임 강제 종료(0136 릴리즈 밸브) — 유휴 수신 중 들어온 held 입력을
  // 즉시 자동 연속 턴으로 전환하도록 프레임만 닫는다. draining 을 세우지 않으므로
  // (consumeFrame 의 finally 는 this.frame !== frame 을 보고 통과) 이후 이벤트는 unframed 로
  // 남아 다음 openFrame 백로그 합류로 무손실 이월된다. listen 프레임이 아니면 no-op(일반 턴
  // 프레임 오폐쇄 방지).
  //
  // 0143 유예: 하네스가 자동(알림) 턴을 진행 중(포트가 idle 아님)이면 **no-op** — 그 턴의 끝이 listen
  // 프레임을 자연 마감하고 턴-후 루프가 held 를 flush 한다. mid-turn 에 프레임을 닫고 pushTurn
  // 하면 auto-turn 의 잔여/terminal 이 steer 프레임으로 오귀속돼(steer 세션 사망) 됐었다.
  endListenFrame(): void {
    const frame = this.frame
    if (frame == null || frame !== this.listenFrame) return
    if (this.acpState.foreground !== 'idle' || this.draining) return
    this.frame = null
    this.listenFrame = null
    frame.end()
    this.status.markLive()
  }

  // 채널 강제 해체(respawn 경계·draining 충돌) — 상태머신은 건드리지 않는다(close 와 구분).
  // 0118: spawn-바운드 옵션(env·providerSettings) 변경 respawn 경계는 호출자(chat-turn)가
  // 선언한다 — 여기선 채널만 내리고, 다음 send 가 spawn(resume) 콜드 패스를 탄다.
  teardownChannel(): void {
    // 살아있던 채널의 강제 해체만 기록한다(무채널 close 반복은 소음).
    if (this.live !== null || this.pumpRunning) {
      getLogger()
        .child('engine')
        .info('engine.channel.teardown', { provider: this.adapter.id, reason: 'forced' })
    }
    const frame = this.frame
    this.frame = null
    // 채널 폐기는 취소가 아니다 — 이미 받은 이벤트는 소비자가 드레인하도록 둔다(end).
    frame?.end()
    if (this.consumingFrame && this.consumingFrame !== frame) this.consumingFrame.end()
    // 소비자가 이미 제너레이터를 떠났으면 consumeFrame/runListen 의 finally 가 돌지 않는다 —
    // 런타임은 세션 수명 객체라 붙들고 있으면 그 프레임의 이벤트가 다음 턴까지 살아남는다.
    this.consumingFrame = null
    this.listenFrame = null
    this.draining = false
    this.unframed = []
    this.pumpRunning = false
    this.retireChannel()
  }

  // frame/drain/backlog 전이는 각 종료 경로가 소유한다. 여기서는 현재 채널의 자원만 회수한다.
  private retireChannel(live = this.live): void {
    if (live !== this.live) return
    // 채널을 내릴 때도 수명 기계의 끝(idle cancelled)이 처리기에 먼저 닿는다(0360 D-008).
    try {
      live?.close()
    } finally {
      // 자연 스트림 종료·오류도 명시 teardown과 같은 채널 수명 경계다. 어댑터의 늦은 콜백과
      // retirement observer가 현재 턴 위임에 접근하기 전에 캡처된 신호부터 무효화한다.
      this.channelController.abort()
      this.channelController = new AbortController()
      this.acpState.reset()
      this.acpReceived.retire()
      this.insertions.reset()
      this.insertions = new InsertionCorrelation()
      this.runtimeToolContext?.close()
      this.runtimeToolContext = null
      try {
        this.notifyChannelRetired()
      } finally {
        this.live = null
        // 연결은 참조만 놓는다 — `connection.close()` 는 아직 배달되지 않은 들어오는 메시지를 버린다(0360 D-008).
        this.agentConnection = undefined
        this.activeMcpCalls.clear()
        this.spawnedSettings = undefined
        this.spawnedFingerprint = undefined
        this.spawnedModelValue = undefined
        this.spawnedPermissionModelValue = undefined
        this.spawnedRuntimeToolsRevisionValue = undefined
        this.spawnedManagedMcpRevisionValue = undefined
        this.spawnedAgentProfileKeyValue = undefined
        this.notifyChannelActivity()
      }
    }
  }

  private notifyChannelRetired(): void {
    const token = this.channelTokenValue
    if (token == null) return
    const source = this.providerSource
    const sessionId = this.providerSessionId
    const scheduleSessionId = this.scheduleSessionId
    this.providerSource = undefined
    this.providerSessionId = undefined
    // 내려간 채널의 원본 기록은 배치의 잔여와 같다 — 버린다.
    this.providerRecords = []
    this.channelTokenValue = null
    this.schedules = []
    this.pendingWakeup = false
    this.scheduleSessionId = null
    const observe = (callback: () => void): void => {
      try {
        callback()
      } catch {
        // Observer errors may include raw DB payloads. Report the failed boundary only.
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
    }
    if (source && sessionId) {
      observe(() =>
        this.delegate.onProviderEvent?.({
          type: 'background.connection',
          sessionId,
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
    if (scheduleSessionId) observe(() => this.delegate.onSessionSchedules?.(scheduleSessionId, []))
    observe(() => this.delegate.onChannelRetired?.(token))
  }

  // 어댑터에 넘기는 요청 — 신호는 채널 신호로 치환(턴 신호와 분리), 콜백은 delegate 래퍼로 치환.
  // 래퍼 맵은 `ADAPTER_DELEGATE_KEYS` 전부를 요구하는 타입이라, 위임이 하나 늘었는데 여기 래퍼를
  // 안 만들면 **컴파일 에러**가 난다 — spawn 클로저가 조용히 굳는 경로를 타입으로 막는다.
  private wrapRequest(req: TurnRequest): TurnRequest {
    const channelSignal = this.channelController.signal
    const forward: { [K in (typeof ADAPTER_DELEGATE_KEYS)[number]]: NonNullable<TurnRequest[K]> } =
      {
        requestApproval: (action, signal) => {
          // 파일 읽기 등에서 늦게 재개된 옛 채널 요청은 현재 턴 위임에 접근하지 않는다.
          if (channelSignal.aborted || signal?.aborted) {
            return Promise.resolve({ behavior: 'deny' as const })
          }
          return (
            this.delegate.requestApproval?.(action, signal) ??
            Promise.resolve({ behavior: 'deny' as const })
          )
        },
        onPermissionModeChanged: (sessionId, mode) => {
          if (!channelSignal.aborted) this.delegate.onPermissionModeChanged?.(sessionId, mode)
        }
      }
    const wrapped: Record<string, unknown> = {}
    for (const key of ADAPTER_DELEGATE_KEYS) {
      if (req[key] !== undefined) wrapped[key] = forward[key]
    }
    // 포트 어댑터는 사용자 응답 요청을 client 메서드로 낸다(ADR-023) — 승인 위임을 직접 받지 않는다.
    if (this.adapter.acpPrompt) wrapped.requestApproval = undefined
    return {
      ...req,
      signal: this.channelController.signal,
      getMainApprovalSignal: () =>
        channelSignal.aborted ? channelSignal : this.mainApprovalSignal,
      ...wrapped,
      runtimeToolContext: this.runtimeToolContext ?? undefined
    }
  }

  // 사용자 응답 요청(권한·입력)을 승인 위임에 묻는다 — 채널이 내려갔거나 요청이 취소됐으면 허락이 아니다(ADR-023).
  private async answerUserRequest(
    channelSignal: AbortSignal,
    request: AcpUserRequest,
    signal?: AbortSignal
  ): Promise<AcpUserResponse> {
    if (channelSignal.aborted || signal?.aborted) return acpUserResponse(request, undefined, true)
    let resolution
    try {
      resolution = await this.delegate.requestApproval?.(acpUserAction(request), signal)
    } catch {
      resolution = undefined
    }
    return acpUserResponse(request, resolution, channelSignal.aborted || signal?.aborted === true)
  }

  confirmRuntimeToolSession(sessionId: string): void {
    this.runtimeToolContext?.confirm(sessionId)
  }

  close(): void {
    this.teardownChannel()
    this.status.close()
  }

  // 턴 중단 표시 — 장수명 채널은 interrupt(채널 생존, 0067 AC3)로 현재 턴만 멈추고 활성 프레임을
  // 닫는다(잔여는 draining 이 terminal 까지 흡수). 턴-스코프(mock/oneshot)는 채널 신호 abort 로
  // 서브프로세스를 죽인다(현행 취소 의미 보존).
  markAborted(cause: Exclude<AbortCause, null>): void {
    this.runtimeToolContext?.interrupt()
    this.status.markInterrupting(cause)
    if (this.pumpRunning && this.live) {
      // 0151 — interrupt 영수증(still_queued)을 폐기하지 않고 위임으로 올린다. 시그니처는 동기를
      // 유지한다(호출자 다수). 영수증 도착은 중단 처리와 비동기라, 소비자는 늦게 오는 것을 전제로
      // 짜야 한다. 실패는 현행대로 삼킨다 — 중단 자체는 이미 발생했다.
      const issuedToken = this.channelTokenValue
      const receiptHandler = this.delegate.captureInterruptReceipt?.()
      void this.live
        .interrupt()
        .then((receipt) => {
          if (issuedToken !== this.channelTokenValue) return
          receiptHandler?.(receipt)
        })
        .catch(() => {})
      const frame = this.frame
      const deliveryFrame = frame ?? this.consumingFrame
      if (deliveryFrame) {
        if (this.frame === deliveryFrame) {
          this.frame = null
          // 유휴 수신에는 버릴 응답이 없다. 이때 drain을 세우면 다음 cron 턴을 지운다.
          this.draining =
            deliveryFrame !== this.listenFrame ||
            this.acpState.foreground !== 'idle' ||
            this.draining
        }
        // provider 한 메시지에서 delta 뒤 error 가 함께 정규화돼 이미 프레임 큐에 들어왔더라도
        // 취소를 실패로 재표시하지 않는다 — **error 만** 걷어내고 부분 답변·telemetry 는 배달한다.
        deliveryFrame.cancel()
      }
      this.notifyChannelActivity()
      return
    }
    this.channelController.abort()
  }

  async nativeResources(): Promise<NativeResources> {
    const live = this.live
    if (!live?.nativeResources) return { state: 'disconnected', items: [] }
    const result = await live.nativeResources()
    if (this.live !== live) throw new Error('하네스 연결이 바뀌었습니다. 메뉴를 다시 열어 주세요.')
    return result
  }

  projectResourcePolicy():
    import('../../../node/adapters/common/project-resources').ProjectResourcePolicy | undefined {
    return this.live?.projectResourcePolicy?.()
  }

  async reconcileNativeResources(
    revision: string,
    isIdle: () => boolean
  ): Promise<'applied' | 'pending' | 'restart-required'> {
    const live = this.live
    if (!live?.reconcileNativeResources) return 'restart-required'
    if (this.configurationFlight || this.responding || this.channelBusy || !isIdle())
      return 'pending'
    const task = live.reconcileNativeResources(
      revision,
      () => this.live === live && !this.responding && !this.channelBusy && isIdle()
    )
    this.configurationFlight = task
    try {
      return await task
    } finally {
      if (this.configurationFlight === task) this.configurationFlight = undefined
    }
  }

  nativeResourcesApplied(revision: string): boolean {
    return this.live?.nativeResourcesApplied?.(revision) === true
  }

  async setPermissionMode(mode: NormalizedPermissionMode): Promise<void> {
    const live = this.live
    if (!live) throw new Error('No live channel for permission update')
    if (!(await this.setConfig(live, 'permission_mode', mode))) await live.setPermissionMode(mode)
    if (this.live !== live) throw new Error('Live channel changed during permission update')
  }

  /**
   * 포트 설정 옵션으로 값을 바꾼다(ADR-020). 채널이 그 설정을 알리지 않았으면 거짓을 돌려준다(호출자가 옛 길로).
   * 받지 않는 값(-32602)은 오류다 — 턴별 설정은 `applySettings` 가 따로 건너뛴다.
   */
  private async setConfig(live: LiveTurn, configId: string, value: string): Promise<boolean> {
    // 채널이 알린 설정만 이 길로 간다 — 알리지 않은 설정은 어댑터가 받지 않으므로 호출자의 옛 길이 맡는다.
    const agent = this.live === live ? this.agentConnection?.agent : undefined
    if (!agent || !this.acpState.config.has(configId)) return false
    if (this.acpState.config.get(configId) === value) return true
    await agent.request(methods.agent.session.setConfigOption, {
      sessionId: this.acpState.configSession ?? '',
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
  private async applySettings(live: LiveTurn, req: TurnRequest): Promise<void> {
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
        if (!(await this.setConfig(live, configId, value))) continue
      } catch (error) {
        if (!(error instanceof RequestError && error.code === ACP_INVALID_PARAMS)) throw error
        // 받지 않는 값: 기본값이 있는 설정은 기본값으로(그 설정 없이 보낸다), 나머지는 그대로다(D-014).
        if (absent === 'default' && value !== ACP_CONFIG_DEFAULT)
          await this.setConfig(live, configId, ACP_CONFIG_DEFAULT).catch((fallback: unknown) => {
            if (!(fallback instanceof RequestError && fallback.code === ACP_INVALID_PARAMS))
              throw fallback
          })
        continue
      }
      if (configId === 'model') {
        this.spawnedModelValue = req.model
        this.spawnedPermissionModelValue = req.permissionModel ?? req.model
      }
    }
  }

  async interrupt(): Promise<void> {
    this.markAborted('user_cancelled')
  }

  async setModel(model?: string): Promise<void> {
    const live = this.live
    if (!live) return
    if (!(await this.setConfig(live, 'model', model ?? ACP_CONFIG_DEFAULT)))
      await live.setModel(model)
  }

  // 작업 중지(ADR-025) — 포트 어댑터는 ACP 요청으로 멈춘다: 터미널은 terminal/cancel, 합성 도구 호출은 tool_call/cancel,
  // 하위 세션은 그 하위 세션의 session/cancel. 채널이 cancel 능력을 알린 대상만이고, 없으면 멈출 수 없다. 지금 길
  // 어댑터(개발 모드 MockAdapter)는 어댑터 함수 그대로다(H5).
  async stopTask(taskId: string): Promise<void> {
    const live = this.live
    if (!live) throw new Error('No live channel for task stop')
    const agent = this.adapter.acpPrompt && this.live === live ? this.agentConnection?.agent : undefined
    if (agent) {
      const target = this.acpState.cancelTarget(taskId)
      // 대상이 없으면 멈출 수 없다 — 채널이 cancel 능력을 알린 대상만 멈춘다.
      if (!target) throw new Error('This task cannot be stopped')
      if (target.kind === 'terminal')
        await agent.request(methods.agent.terminal.cancel, {
          sessionId: target.sessionId,
          terminalId: target.terminalId
        })
      else if (target.kind === 'tool_call')
        await agent.request(methods.agent.toolCall.cancel, {
          sessionId: target.sessionId,
          toolCallId: target.toolCallId
        })
      else await agent.notify(methods.agent.session.cancel, { sessionId: target.sessionId })
    } else await live.stopTask(taskId)
    if (this.live !== live) throw new Error('Live channel changed during task stop')
  }

  // 백그라운드로 보내기 — ACP v2 에 없는 요청이라 Orcinus orca 확장 요청이다(ADR-025). 그 도구 호출의 세션으로 보내고,
  // 세션을 모르거나(채널 갱신 전) 확장이 없거나 거부하면 false.
  async backgroundTask(toolUseId: string): Promise<boolean> {
    const live = this.live
    if (!live) return false
    const agent = this.adapter.acpPrompt && this.live === live ? this.agentConnection?.agent : undefined
    if (!agent) return live.backgroundTask(toolUseId)
    const sessionId = this.acpState.toolCallSession(toolUseId)
    if (sessionId === undefined) return false
    try {
      const response = (await agent.request(OO_BACKGROUND_TOOL_CALL, {
        sessionId,
        toolCallId: toolUseId
      })) as { backgrounded?: unknown } | undefined
      return response?.backgrounded === true
    } catch {
      return false
    }
  }
}

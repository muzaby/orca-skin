import type { AgentKind } from '../../../shared/agent-kind'
import type {
  Backend,
  ClassifiedError,
  NormalizedEvent,
  ProviderDescriptor
} from '../../../shared/ipc'
import type { NativeResources } from '../../../shared/native-resources'
import type { NormalizedPermissionMode } from '../../../shared/permission-mode'
import type {
  AdapterSpawnEnvPatch,
  ResolvedHarnessSettings
} from '../../../agent/adapters/common/harness-config'
import type { NativeHistoryRequest, NativeHistoryResult } from './native-history'
import type {
  InterruptReceipt,
  TurnContinuation,
  TurnRequest
} from '../../../agent/adapters/common/turn'

export type { Backend, NormalizedEvent }

/**
 * 정규화 경계의 원자 단위: provider 원본 메시지 하나가 만든 이벤트 묶음. 백그라운드 사실 · 원본 기록은 묶음에 싣지 않고
 * ACP 확장 갱신으로 처리기 client 에 낸다(`_com.orcinus-orca/background_fact` · `provider_message`).
 */
export interface ProviderMessageBatch {
  sequence: number
  events: NormalizedEvent[]
}

export type AdapterSubmissionOutcome =
  | { kind: 'restartBeforeAccept' }
  | { kind: 'accepted' }
  | { kind: 'rejectedBeforeAccept'; reason: 'stream_closed' }

// 라이브 핸들 (provider-runtime.md §3). 0067 부터 두 수명 모델을 겸한다: `pushTurn` 을 구현한
// 어댑터(Claude·OpenCode)는 **장수명 세션 채널** — 응답 뒤에도 입력과 수신을 유지하고,
// `eventBatches`는 close()까지 다중 턴을 흘린다(프레임 절단은 SessionRuntime). `pushTurn` 미구현
// 어댑터(mock)는 턴-스코프 — `events` 소비가 끝나면 핸들이 닫힌다(현행 보존). control 메서드는
// 해당 하네스의 native 제어에 위임되며 지원하지 않는 제어는 성공을 가장하지 않는다.
export interface LiveTurn {
  /** Initial prompts may need an initialized SDK control channel before entering its stream. */
  submitInitial?(signal?: AbortSignal): Promise<AdapterSubmissionOutcome>
  inputResourcesChanged?(): boolean
  projectResourcePolicy?(): import('./project-resources').ProjectResourcePolicy | undefined
  nativeResources?(): Promise<NativeResources>
  reconcileNativeResources?(
    revision: string,
    isIdle: () => boolean
  ): Promise<'applied' | 'pending' | 'restart-required'>
  /** True only when this channel already runs the project configuration of `revision`. */
  nativeResourcesApplied?(revision: string): boolean
  readonly providerGeneration?: string
  reinitialize?(): Promise<void>
  /**
   * 채널을 끝까지 돌린다(0364) — 처리기가 한 번 부른다. 하네스가 한 일은 ACP 갱신으로만 나가고, 흐름이 끝나면 풀리고
   * 흐름이 실패하면 거부된다. `unbound` 는 어느 세션에도 묶이지 못해 갱신으로 내지 못한 실패다.
   */
  run(): Promise<{ unbound: readonly ClassifiedError[] }>
  /** 어댑터 출력 묶음 — 어댑터와 그 공용 코드만 읽는다(5단계에서 지운다). 처리기가 보는 타입은 `LiveChannel` 이다. */
  eventBatches: AsyncIterable<ProviderMessageBatch>
  // 멱등 cleanup 계약 — terminal 관측, consumer 조기 종료, abort path 에서 모두 안전해야 한다.
  close(): void
  // 장수명 채널 전용(0067) — 라이브 setter 적용 후 후속 턴 프롬프트를 입력 채널에 push 한다.
  // 미구현이면 SessionRuntime 이 턴-스코프 경로(매 턴 spawn)로 폴백한다.
  pushTurn?(next: TurnContinuation): Promise<AdapterSubmissionOutcome>
  setPermissionMode(mode: NormalizedPermissionMode): Promise<void>
  // 현재 턴 중단. 영수증(0151 AC10)을 그대로 올린다 — 구 계약은 `Promise<void>` 라 SDK 가 주는
  // `still_queued`(중단 뒤에도 실행될 잔여 uuid)를 어댑터가 버렸다. 미지원 어댑터/구형 CLI 는
  // `undefined`(잔여 미상)를 반환하며, 이는 빈 배열(잔여 없음)과 **다른 의미**다.
  interrupt(): Promise<InterruptReceipt | undefined>
  setModel(model?: string): Promise<void>
  // 서브에이전트(Task) 단위 중단 — SDK task_id 로 stopTask. 백엔드 미지원 시 no-op 가능.
  stopTask(taskId: string): Promise<void>
  // foreground 서브에이전트를 백그라운드로. 두 소비자가 있다 — stopTask 가 foreground 를 거부할
  // 때의 내부 fallback, 그리고 사용자의 명시적 전환 요청(0212 R-07).
  //
  // `toolUseId` 를 optional 로 둔 것은 SDK 시그니처(`backgroundTasks(toolUseId?)`)를 그대로
  // 반영해 **나중에 전량 전환을 열 수 있게** 남기는 것이다. 이번 범위는 단건뿐이다 — 전량은
  // Bash 까지 옮겨 TaskXXX 경계를 벗어난다(0212 D-020).
  backgroundTask(toolUseId?: string): Promise<boolean>
  // ACP v2 에이전트 포트(0347 · ADR-017). 구현한 채널만 둔다 — 세션 처리기는 H4 부터 이것만 부른다.
  acp?: import('../../../agent/adapters/common/acp-port').AcpAgentPort
}

/** 처리기가 보는 채널(0364) — 값은 ACP 갱신으로만 온다. 어댑터 출력 묶음은 타입에 없다. */
export type LiveChannel = Omit<LiveTurn, 'eventBatches'>

export interface CompleteRequest {
  prompt: string
  model?: string
  cwd?: string
  signal?: AbortSignal
  // 해석 완료 provider settings (handoff 0014). 자동 제목 생성 complete 경로도 sendMessage 와
  // 같은 provider settings + settingSources ['project','local'](user 배제, 0117)를 쓴다 (대칭).
  providerSettings?: ResolvedHarnessSettings
  // subprocess env (orcinus-orca.json 앱 전역 env). sendMessage 경로와 동일 조립 결과를 받는다.
  env?: Record<string, string>
}

export interface SessionAdapter {
  resourceActivityChanged?(): void
  configureResourceActivity?(idle: (cwd: string, beforeSubmit: boolean) => boolean): void
  reconcileConnections?(): Promise<void>
  restartRevision?(
    snapshot: import('./managed-mcp').ManagedMcpSnapshot | undefined
  ): number | undefined
  extensionsChanged?(): void
  prepareComposer?(request: {
    cwd: string
    env?: Record<string, string>
    providerSettings?: ResolvedHarnessSettings
  }): Promise<import('../../../shared/composer-catalog').ComposerCatalogLease>
  close?(): void
  recoverSession?(
    request: NativeHistoryRequest
  ): Promise<{ sessionId: string; freshStart: boolean }>
  readHistory?(request: NativeHistoryRequest): Promise<NativeHistoryResult>
  catalog?(
    entry: import('../../../shared/ipc').AgentEnvironment,
    config: Record<string, unknown>,
    refresh?: boolean,
    env?: Record<string, string>
  ): Promise<import('../../../shared/ipc').AgentEnvironment>
  readonly id: Backend
  readonly reportsWaitPhases?: true
  // 채널이 `TurnRequest.openOnly` 를 지키고 모든 입력을 포트 `acp.prompt` 로 받는다(0353 · ADR-021). 세션 처리기는
  // 이 어댑터에 입력을 prompt 로만 보낸다. 없으면 지금 길(spawn 입력 · `pushTurn`)이다 — H5 가 지운다.
  readonly acpPrompt?: true
  // Adapter-native subprocess policy selected by the session's immutable Code/Work kind.
  // Reserved values are finalized after generic env layers; null explicitly removes a key.
  agentSpawnEnv(agentKind: AgentKind): AdapterSpawnEnvPatch
  // 이 백엔드가 *지원하는* 능력 서술자 (capabilities/types.ts). UI 의 사전 게이팅·지표 소비자가
  // 읽는다. computed-on-the-fly — DB 영속 없이 매 backend:list 응답에 부착된다(§4/§15).
  describe(): ProviderDescriptor
  executableIdentity?(): string | undefined
  isInstalled(): Promise<{
    installed: boolean
    version?: string
    binPath?: string
    usable?: boolean
    reason?: import('../../../shared/ipc').HarnessUnavailableReason
  }>
  // 호스트 하네스 CLI 로 provider 의 모델 목록을 읽는다(0291). 호스트 설정을 그대로 쓴다.
  listProviderModels?(
    provider: string,
    options: { signal: AbortSignal; env?: Readonly<Record<string, string>> }
  ): Promise<import('../../../agent/adapters/common/harness-config').HarnessListedModel[]>
  install(): AsyncIterable<{ step: string; log?: string; error?: string; done?: boolean }>
  // 세션 resume 과 무관한 단발 completion. 자동 제목 생성처럼 대화 컨텍스트를 오염시키면
  // 안 되는 보조 호출에만 쓴다. router 는 provider 별 저가 모델을 알지 않는다.
  complete(req: CompleteRequest): Promise<string>
  // 한 턴 실행. 확장 리소스(mcp·skills·hooks·systemPrompt)는 req.extensions 로, orcinus-orca.json 앱 env 는
  // req.env 로 전달된다 — 위치 인자 증식(구 7개) 대신 단일 TurnRequest 로 통합 (설계검토 §9).
  // 라이브 핸들(LiveTurn)을 돌려준다 — `events` 가 provider 중립 NormalizedEvent 스트림(§2),
  // control 메서드는 턴 진행 중 권한 모드 라이브 전환 등에 쓰인다.
  sendMessage(req: TurnRequest): LiveTurn
  // 새 채널을 띄우기 전의 비동기 준비 단계. 반환값은 같은 요청의 `prepared` 로 `sendMessage` 에
  // 그대로 실린다 — 스폰 경계(`sendMessage`)는 동기라 디스크 읽기는 여기서 끝낸다.
  // 살아 있는 채널의 후속 턴(`pushTurn`)에는 부르지 않는다. 없으면 준비할 것이 없는 어댑터다.
  prepareTurn?(req: TurnRequest, signal: AbortSignal): Promise<unknown>
  // 이 백엔드의 임의 예외를 provider 중립 ClassifiedError 로 정규화한다(provider-runtime.md §6).
  // 오케스트레이션(ipc/chat)이 특정 엔진 분류기를 직접 import 하지 않도록 어댑터가 소유한다 —
  // 어댑터가 자기 id 를 provider 로 채운다. phase 는 발생 단계(예: 'sendMessage').
  classifyError(error: unknown, phase: string): ClassifiedError
}

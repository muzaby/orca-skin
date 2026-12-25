import { acpChildToolRun } from '../../../../../shared/acp-child-session'
import { isFilesystemRoot } from '../../../../../shared/absolute-path'
import {
  DEFAULT_AGENT_KIND,
  parseAgentKind,
  readLegacyAgentKind
} from '../../../../../shared/agent-kind'
import { sessionContextPolicy } from '../../../../../shared/agent-session-policy'
import type { ContinuityLang } from '../../../../../shared/continuity-lang'
import { directoryIdentity } from '../../../../../shared/extra-directories'
import { HARNESS_CAPABILITIES, isBackend, supportsAgentKind } from '../../../../../shared/harness'
import { defaultEffortForModel } from '../../../shared/harnesses/claude/model-effort'
import type {
  AppMessagePart,
  AskQuestionRequest,
  AttachmentView,
  Backend,
  ChatActivitySnapshot,
  ClassifiedError,
  DiffRequirementAnchor,
  DiffRequirementItem,
  EffortLevel,
  GitDiffPatch,
  GitDiffSummary,
  LoadedMessage,
  LoadedSession,
  PlanReviewRequest,
  ProviderApprovalRequest,
  ProviderReportedTelemetry,
  WorktreeDisplay,
  WorktreePrepareStep
} from '../../../../../shared/ipc'
import { subagentNoticePart } from '../../../../../shared/ipc'
import type { NormalizedPermissionMode } from '../../../../../shared/permission-mode'
import {
  coercePermissionMode,
  DEFAULT_PERMISSION_MODE,
  permissionModeForAgent
} from '../../../../../shared/permission-mode'
import { rendererMessageId, userMessageId } from '../../../../../shared/message-id'
import { planReviewToolInput } from '../../../../../shared/plan-review-input'
import { responseBoundaryPart } from '../../../../../shared/response-boundary'
import type {
  ReceivedMessageOrigin,
  SessionSchedule
} from '../../../../../shared/session-schedules'
import { readTaskToolObservation } from '../../../../../shared/task-tool'
import type { MessageKey } from '../../../shared/i18n'
import type { BranchSnapshot } from '../harnesses/common/composer/branchChipState'
import {
  ALL_CHANGES,
  diffComparisonKey,
  reconcileComparison,
  type DiffComparison
} from '../harnesses/common/rightpanel/diffComparison'
import {
  diffRequirementMatchesComparison,
  reanchorDiffRequirementItem,
  wireDiffRequirementAnchor
} from '../harnesses/common/rightpanel/diffRequirements'
import { patchLinesToDiffLines } from '../lib/diffPatchLines'
import { readGitPatchCache, writeGitPatchCache, type GitPatchCache } from '../lib/gitPatchCache'
import { settleOrphanToolParts, settleStaleAsyncLaunchParts } from '../lib/parts'
import { rightPanelTarget, type RightPanelTileId } from '../lib/panelTiles'
import { rememberMessageEdit } from '../lib/segmentCache'
import { agentTaskKey, backgroundTaskKey } from '../lib/taskBoard'
import {
  newTranscriptChanges,
  recordChange,
  type TranscriptChange,
  type TranscriptChanges
} from '../lib/transcript/changeLog'
import {
  emptyHeldParts,
  finishHeldParts,
  holdPart,
  mergeHeldParts,
  outputOwnerReference,
  type HeldParts,
  type TranscriptDiagnostic
} from '../lib/transcript/heldParts'
import { messageOrderFor } from '../lib/transcript/messageOrder'
import { partMergeKey } from '../lib/transcript/mergeKey'
import {
  receiptEndsTurn,
  restoreTurnFailures,
  validFailure,
  type SavedFailure
} from '../lib/transcript/turnFailures'
import type { SessionEvent } from '../../../../../shared/session-events'
import {
  awaitsRunning,
  foregroundChange,
  segmentEdge,
  sendOutstanding,
  stageAfterActivity,
  type SendStage
} from '../lib/sessionEventState'
import { isTurnStart } from '../../../../../shared/history-turn'
import { contextTokens } from '../lib/telemetry'

// transcript 렌더가 쓰는 도구 호출 view — parts 의 tool_call+tool_result 를 toolRunId 로
// 페어링한 결과(lib/parts.ts partsToolCalls). 더 이상 Message 의 필드가 아니다.
export type { ToolCall } from '../../../../../shared/history-panels/types'

// 계획 패널 인라인 코멘트 1건(휘발성 — 세션 상태). quote=선택 본문 스냅샷, start/end=계획
// 본문 textContent 기준 오프셋(하이라이트 매핑·문서 순서), body=사용자 의견. 전송 시 IPC
// PlanFeedbackComment 로 변환(lib/planComments.ts toPlanFeedback).
export interface PlanComment {
  id: string
  quote: string
  start: number
  end: number
  body: string
  createdAt: number
}

/** `⋮` 메뉴가 켜고 끄는 표시 옵션 넷 (0211 ΔV4 D-086·D-087). 전부 순수 파생이라 재조회가 없다. */
export interface DiffViewOptions {
  layout: 'inline' | 'side-by-side'
  wrapLines: boolean
  highlightWords: boolean
  ignoreWhitespace: boolean
}

export const DEFAULT_DIFF_VIEW: DiffViewOptions = {
  layout: 'inline',
  // 좁은 우측 패널에서 가로 스크롤 없이 읽으려면 기본이 켜짐이어야 한다(제안서 §12).
  wrapLines: true,
  highlightWords: true,
  ignoreWhitespace: false
}

export interface GitSnapshotState {
  summary: GitDiffSummary | null
  /**
   * 비교 범위 전체의 파일별 diff 줄 (0211 ΔV4 D-074). **요약 세대·선택 범위마다** 받아 여기 둔다 —
   * 타일은 조건 렌더라 닫으면 언마운트되므로 로컬에 두면 다시 열 때마다 조회가 난다(D-094).
   */
  patch: GitDiffPatch | null
  patchCache?: GitPatchCache
  error?: 'summary' | 'patch' | null
  /** 지금 보고 있는 패치의 비교 범위. 커밋은 첫 부모와 비교한다. */
  comparison: DiffComparison
  /**
   * **펼친** 파일 경로 (0211 ΔV5 D-105). 기본이 전부 접힘이라 **여는 쪽**을 센다 —
   * 닫는 쪽을 세면 패치가 올 때마다 전 경로를 채워 넣어야 하고, 그 채움이 빠지면 화면이
   * 조용히 전부 펼쳐진다.
   */
  expandedFiles: readonly string[]
  /** 탐색 사이드바 표시. 기본 숨김 — 파일 트리가 diff 폭을 침범한다(D-083). */
  sidebarVisible: boolean
  view: DiffViewOptions
}

export interface GitSnapshotRequest {
  key: string
  generation: number
}

// 늦게 도착한 git 응답을 버리는 술어. **요청 identity 판정은 여기 한 곳이다** — 네 case 가
// 같은 두 절을 각자 적고 있었고(0218), 그중 둘만 비교범위 절을 덧붙여 이미 서로 다른 술어였다.
// identity 축이 늘면(예: worktree) 여기만 고친다.
function isCurrentGitRequest(
  current: GitSnapshotRequest | null,
  incoming: GitSnapshotRequest
): boolean {
  return current?.key === incoming.key && current.generation === incoming.generation
}

// 살아있는 표식 배열(진행중·일시정지·백그라운드·전환중)의 가감. **없는 것을 빼거나 있는 것을
// 더할 때 같은 참조를 돌려준다** — `chatStore` 의 `useStoppingTasks`·`usePausedTasks` 셀렉터가
// 참조 동일성으로 memo 하므로, 무변경에 새 배열을 만들면 소비 타일이 매번 리렌더된다.
const withoutId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : ids
const withId = (ids: string[], id: string): string[] => (ids.includes(id) ? ids : [...ids, id])

export interface DiffRequirementDraft {
  key: string
  filePath: string
  oldLine: number | null
  newLine: number | null
  body: string
}

/**
 * 패치가 도착하면 요구사항을 **파일별로** 다시 앉힌다 (0211 ΔV4 D-093).
 *
 * 파일 경계가 이 함수의 계약이다 — 한 요구사항은 자기 `filePath` 의 줄만 후보로 본다.
 * 그 파일이 패치에 없으면 빈 배열로 돌아 `located:false` 가 되고 **항목은 남는다**:
 * 위치를 잃은 것과 요구가 없어진 것은 다르다(D-057).
 */
function reanchoredRequirements(
  state: ChatState,
  patch: GitDiffPatch
): { diffRequirements: DiffRequirementItem[]; diffRequirementsRevision: number } | undefined {
  const matches = (item: DiffRequirementItem): boolean =>
    diffRequirementMatchesComparison(item, state.gitSnapshot.comparison)
  if (!state.diffRequirements.some(matches)) return undefined
  // 패치는 `--unified=1000000` 로 받으므로 `file.lines` 는 그 파일의 **전체 내용**이다
  // (상한 `MAX_PATCH_TOTAL_LINES`). 재앵커링이 실제로 읽는 것은 요구사항이 가리키는 경로뿐이라
  // (`linesByPath.get(item.anchor.filePath)`) 전 파일을 변환하면 나머지는 만들자마자 버려진다.
  const anchored = new Set(
    state.diffRequirements.filter(matches).map((item) => item.anchor.filePath)
  )
  const linesByPath = new Map(
    patch.files
      .filter((file) => anchored.has(file.path))
      .map((file) => [file.path, patchLinesToDiffLines(file.lines)])
  )
  const next = state.diffRequirements.map((item) =>
    matches(item)
      ? reanchorDiffRequirementItem(item, linesByPath.get(item.anchor.filePath) ?? [])
      : item
  )
  // 참조가 같으면 내용도 같다 — 통과시킨 항목은 직렬화하지 않는다.
  if (
    next.every(
      (item, index) =>
        item === state.diffRequirements[index] ||
        JSON.stringify(item) === JSON.stringify(state.diffRequirements[index])
    )
  )
    return undefined
  return {
    diffRequirements: next,
    diffRequirementsRevision: state.diffRequirementsRevision + 1
  }
}

// 메시지 = 순서 보존 parts 목록(provider-runtime.md §7). text 는 lib/parts.ts 셀렉터로 합치고,
// tool_call/tool_result 는 toolRunId 로 페어링해 렌더한다.
export interface Message {
  deferredBody?: LoadedMessage['deferredBody']
  id: string
  role: 'user' | 'assistant'
  createdAt: number
  parts: AppMessagePart[]
  incomplete?: boolean
  // 턴-시작 사용자 메시지의 낙관 커밋 ↔ main 이벤트(queued/committed) 합류 키(0068) —
  // 값 = clientRequestId(= 큐 아이템 id = echo 배치 ids[0]). 라이브 뷰 전용, DB 미영속.
  clientId?: string
  /** 보낸 직후 처리기 삽입 확인(`prompt.accepted`)을 기다리는 보류 버블(0360 D-004). */
  pending?: boolean
}

function resetGitReview(
  state: ChatState
): Pick<
  ChatState,
  | 'gitSnapshot'
  | 'gitSnapshotRequest'
  | 'gitRefreshTick'
  | 'diffRequirements'
  | 'diffRequirementsRevision'
  | 'activeDiffRequirementId'
  | 'diffRequirementSelectionVersion'
  | 'diffRequirementDraft'
> {
  return {
    gitSnapshot: {
      ...state.gitSnapshot,
      summary: null,
      patch: null,
      patchCache: [],
      error: null,
      comparison: ALL_CHANGES,
      expandedFiles: []
    },
    gitSnapshotRequest: null,
    gitRefreshTick: 0,
    diffRequirements: [],
    diffRequirementsRevision: 0,
    activeDiffRequirementId: null,
    diffRequirementSelectionVersion: 0,
    diffRequirementDraft: null
  }
}

export interface ChatState extends HeldParts {
  acknowledgedFailures: ReadonlyMap<string, SavedFailure>
  // Input identities admitted since this response opened, including commits before auto activity.
  turnInputKeys: readonly string[]
  agentKind: import('../../../../../shared/agent-kind').AgentKind
  agentKindLocked: boolean
  sessionId: string | null
  // 사이드바 메타 (또는 LoadedSession.title) 에서 즉시 채워지는 세션 제목. 사용자가
  // 세션을 클릭한 순간부터 헤더에 표시되며, 메시지 도착 시점에 한 번 더 reconcile.
  title: string | null
  // 새 채팅 첫 메시지의 소속 프로젝트. ProjectDetail 진입 시 NEW_CHAT 액션에서 세팅되고,
  // 첫 메시지 send → init 이벤트 시점에 sessionId 가 발급되면 사실상 역할 종료. send 시
  // 함께 IPC 페이로드에 실어 main 으로 보낸다.
  pendingProjectId: string | null
  projectId: string | null
  backend: Backend | null
  // 새 대화 메뉴의 명시 선택. 자동 모델 복원이 다른 하네스로 바꾸지 않도록 한다.
  harnessExplicitlySelected: boolean
  harnessAgent?: string
  modelVariant?: string
  providerKey: string | null
  modelFamily: string | null
  // 선택 모델의 계열(0215) — `modelFamily` 는 SDK 식별자라 alias 를 잃는다. `자동` 권한 강등이
  // `ANTHROPIC_DEFAULT_HAIKU_MODEL` 로 선언한(이름에 haiku 가 없는) 계열까지 보려면 필요하다.
  modelAlias: string | null
  modelResolved: string | null
  // 0119: 진행 중 턴이 실제로 쓰는 provider 스냅샷 — BEGIN_TURN 에서 providerKey 를 고정,
  // 턴 종료(telemetry/turn.aborted/error/CANCEL_CHAT)에 초기화. SET_MODEL 이 providerKey 를
  // inflight 중에도 덮어쓰므로, steer 게이트(경계 판정)는 이 스냅샷과 선택값을 비교한다.
  turnProviderKey: string | null
  effort: EffortLevel
  // 어댑터가 발급한 세션의 working directory (`init` 이벤트). Composer 의 `@`
  // 파일 자동완성이 이 경로 기준으로 디렉토리를 리스팅한다.
  cwd: string | null
  // SDK `init` 이 실은 노출 도구 이름 전량 + CLI 버전(0212 R-01). TaskXXX 기능 가용성 판정에만
  // 쓴다 — `TaskCreate` 포함 여부가 곧 답이고, 버전 비교가 아니라 feature detection 이다(D-003).
  //
  // **`null` 과 "포함되지 않음" 은 다른 사실이다.** `null` = init 이 `tools` 를 안 실었다 =
  // **판정 불가** → 안내하지 않는다(D-005). 거짓 안내는 빈 화면보다 나쁘다 — 사용자가 멀쩡한
  // CLI 를 의심하게 된다.
  agentTools: string[] | null
  cliVersion: string | null
  // 공급자에게 아직 목록을 받지 않은 상태는 명시적인 빈 목록과 구분한다. 세션 실행 중만 유효하다.
  sessionSchedules?: SessionSchedule[]
  // wakeup 접수는 확인했으나 전체 예약 목록은 아직 받지 못한 상태. 임의 목록 행으로 바꾸지 않는다.
  pendingSessionWakeup?: boolean
  // 컴포저 참조 경로 칩이 모으는 cwd 밖 추가 경로(CLI `/add-dir` 대응).
  // **세션 출생 전(랜딩)에만 의미가 있다** — 첫 전송에 실려 세션행에 고정된 뒤로는
  // main/DB 가 정본이고 renderer 는 이 값을 다시 읽지 않는다.
  extraDirs: string[]
  worktreeIsolation: boolean
  // 0210 — 격리가 켜진 동안 브랜치 칩이 고른 **유예된** 기준 브랜치. `null` 이면 현재 브랜치다.
  worktreeBaseRef: string | null
  // 마지막 참조 경로 추가가 **거부된 이유**. null = 거부 없음. 중복·cwd 자기 자신은 조용히
  // 무시하지만(사용자가 이미 가진 것을 다시 고른 것뿐) 루트는 사유를 남긴다 — 고른 폴더가
  // 칩으로 안 붙는데 아무 말도 없으면 사용자는 앱이 먹은 것으로 읽는다 (D-020).
  // 마지막 **경로 선택**이 거부된 이유. 참조 경로(＋)와 작업 경로(cwd 버튼)가 같은 사유를
  // 공유한다 — 규칙이 하나(D-019)이므로 사용자에게 보이는 문장도 하나다.
  extraDirRejection: 'root' | null
  // 커밋된 transcript 메시지(SSOT 는 DB, 이 배열은 그 미러). 스트리밍 라이브 텍스트/사고는
  // 여기 없다 — chatStore 의 live 슬라이스(transient)가 담당하고, 완성 시 parts 로 커밋된다.
  messages: Message[]
  publishedUserCount?: number
  historyComplete: boolean
  transcriptChanges: TranscriptChanges
  // 채널 점유 스냅샷. ready와 listening 모두 입력 예약·세션 변경 가드를 유지하고(`sessionListening`),
  // 답변 표면은 유휴 수신(ready)을 제외한다(`sessionResponding`).
  activity: ChatActivityState
  // listening 구간의 경과시간 앵커 — turnStartedAt 이 TURN_END_RESET 으로 비어도 StatusLine
  // 이 이 값을 폴백으로 쓴다.
  listenStartedAt: number | null
  // 이 세션 뷰에서 사용자가 라이브로 전송한 횟수(단조 증가, 세션 전환/새 채팅 시 0 리셋).
  // useScrollAnchor 가 "새 user 메시지 앵커" 트리거로 쓴다 — 메시지 배열 휴리스틱(로드된
  // 세션의 마지막 user 메시지 등 오탐) 없이 SEND 만 정확히 감지하기 위한 카운터.
  sendCount: number
  inflight: boolean
  // 이 창이 보낸 입력의 단계 — `inflight` 를 무엇이 끄는지 정한다.
  sendStage: SendStage
  // 사이드바 세션 클릭 또는 부팅 시 lastSessionId 자동 복원으로 메시지를 비동기 로드하는
  // 동안 true. ChatPane 이 인디케이터를 표시한다.
  loadingSession: boolean
  turnStartedAt: number | null
  // 0211 — 격리 준비의 현재 단계. null = 준비 중이 아니다. **main 이 발신한 것만** 담는다:
  // 경과 시간으로 단계를 추측하면 실제와 다른 진행을 말하게 된다(D-003).
  // 비우는 지점은 셋이다 — BEGIN_TURN(새 턴 시작) · session.updated(준비 끝) · TURN_END_RESET.
  worktreePrepareStep: WorktreePrepareStep | null
  // 0211 — worktree 세션의 표시 정본(`managed_worktrees` row). null = 격리 세션이 아니거나
  // row 가 없다(0210 D-107 폴백 후 포함) → 소비자는 `cwd` 파생으로 폴백한다.
  worktree: WorktreeDisplay | null
  // 마지막 턴의 provider-reported 통계(model·토큰·캐시 분해). 컨텍스트 도넛 + UsagePanel(입력·
  // 캐시·윈도우·사용%)의 소스. 턴 종료(telemetry) 시 세팅, 세션 로드 시 turn_usage 최신 행에서
  // 복원, 새 대화에서만 비움. SEND 는 비우지 않아 턴 진행 중에도 도넛이 유지된다.
  // 비용/지연은 패널에서 빠졌고 비용은 turn_usage 원장(집계)이 SSOT 라 state 에 두지 않는다.
  lastTelemetry?: ProviderReportedTelemetry
  // 그 telemetry 가 도착한 시점의 provider (0186). **`providerKey` 와 다르다** — 사용자가 모델을
  // 바꾸면 `providerKey` 는 즉시 바뀌지만 화면의 주/월 사용량은 마지막으로 측정된 provider 의
  // 것이어야 한다("Composer 가 보여주는 기준은 항상 텔레메트리가 업데이트되는 시점"). 현재 선택
  // provider 로 그리면 새 턴을 돌리기도 전에 숫자가 바뀐다.
  lastTelemetryProviderKey?: string | null
  // 이 세션에서만 발생한 비용 총합(USD, 추정치 — 0122 r2). 세션 로드 시 turn_usage 세션
  // SUM(LoadedSession.costUsd)으로 시드, 라이브 턴 종료(telemetry.costUsd)마다 누산.
  // fork/handoff 파생 draft 는 새 세션이라 승계하지 않는다(continuityDraftSession 미복사).
  // 압축(session.compacted)은 컨텍스트만 무효화 — 지출 누계인 비용은 유지.
  sessionCostUsd?: number
  error?: ClassifiedError
  retry?: { attempt: number; max: number; category: string }
  // Claude 가 AskUserQuestion 으로 던진 미응답 질문 묶음 큐. canUseTool 이 query 를 일시
  // 중지한 채 응답을 기다리므로 보통 길이 0~1 이지만, 안전하게 큐로 모델링해 앞에서 소비한다.
  pendingAsks: Array<AskQuestionRequest & { providerRequest?: ProviderApprovalRequest }>
  // Payloads remain in their domain queues; this records cross-kind arrival order for OpenCode.
  pendingRequestOrder: Array<{
    kind: 'ask_question' | 'tool_approval'
    requestId: string
  }>
  openCodeTodoCollapsed: boolean
  openCodeTodoTurnStartIndex: number
  // Composer 모드 버튼이 정하는 이 대화의 권한 모드. send 시 IPC 페이로드로 실린다.
  // 모델·제품 종류로 정착하는 기본 선호와 명시적인 사용자 선택을 구별한다.
  permissionMode: NormalizedPermissionMode
  permissionModeError: boolean
  permissionModeExplicit: boolean
  // plan 모드에서 에이전트가 제출한 계획(ExitPlanMode). canUseTool 직렬화로 동시 1개.
  // 승인/수정/거부 시 null. (백엔드 중립 — SDK 를 모름.) 우측 계획 타일의 액션바
  // (승인/수정/거부) 노출 여부 + requestId 의 소스.
  pendingPlanReview: (PlanReviewRequest & { providerRequest?: ProviderApprovalRequest }) | null
  // 우측 패널 타일별 사용자 라벨 오버라이드. 값이 없으면 tile registry 의 기본 라벨을 쓴다.
  rightPanelTileLabels: Partial<Record<RightPanelTileId, string>>
  // 작업 경로의 git 스냅샷 — **어느 cwd 의 값인지와 함께** 들고 있다(`statusForCwd`).
  // 컴포저 git 행과 diff 타일 헤더 둘이 읽으므로 세션 상태가 소유한다(0206 D-020).
  // null = 아직 조회 전. `useGitRowStatus` 만 채운다.
  gitStatus: BranchSnapshot | null
  // 요약·패치·비교 범위·접힌 파일·사이드바·표시 옵션은 타일이 아니라 **세션 수명**에 속한다
  // (0211 ΔV4 D-094) — 타일은 조건 렌더라 닫으면 언마운트되고 로컬 상태가 소멸한다.
  gitSnapshot: GitSnapshotState
  gitSnapshotRequest: GitSnapshotRequest | null
  gitRefreshTick: number
  /**
   * 지금까지 관측한 **턴 종료 신호 수** (0211 ΔV6 D-115). 어댑터가 낸 `state_update` idle 이
   * 응답 끝(`session.state` idle) 마다 1 오른다 — git 변경 목록의 자동 조회 계기다.
   *
   * `busy` 전이를 쓰지 않는 이유: 그 값은 `result` 메시지가 만드는 파생이라, 사용자가
   * 지목한 "어시스턴트 메시지가 아니라 stop 훅" 을 표현하지 못한다.
   */
  turnEndTick: number
  /**
   * 컴포저 git 행을 닫은 시점의 `turnEndTick` (0211 ΔV6 D-114). `null` = 안 닫힘.
   * **다음 턴 종료에 자동으로 풀린다** — 값이 현재 tick 과 같을 때만 숨긴다.
   */
  gitRowClosedAtTick: number | null
  /** Work 구간 — running 이 정한 구간 id. 첫 표시 내용에서 시작 조각을 쓰고 지운다(0360 R1). */
  pendingSegment?: string
  /** Work 구간 — 열린 구간과 마지막 어시스턴트 메시지 id·그 주소의 출처(0360 R2). 끝 조각은 같은 출처로 쓴다. */
  openSegment?: { id: string; lastAssistantId?: string; lastAssistantSource?: 'owner' }
  diffRequirements: DiffRequirementItem[]
  diffRequirementsRevision: number
  activeDiffRequirementId: string | null
  diffRequirementSelectionVersion: number
  diffRequirementDraft: DiffRequirementDraft | null
  // 우측 작업 타일에서 상세로 표시할 항목 키(`agent:<id>` | `bg:<toolUseId>`, taskBoard 가
  // 소유하는 네임스페이스). null 이면 목록 view.
  selectedTaskKey: string | null
  // 우측 **백그라운드 작업** 타일에서 상세(child transcript)로 표시할 부모 Task toolRunId.
  // null 이면 목록 view. `selectedTaskKey` 와 **독립**이다(0204 §10 EP-12) — 두 타일이 서로
  // 다른 항목을 열어 둘 수 있고, 한 타일을 닫아도 다른 타일의 상세가 접히지 않는다.
  selectedSubagentTaskId: string | null
  // OpenCode 셸 로그 타일의 선택. 다른 타일과 독립적인 세션 UI 상태다.
  selectedProcessToolId: string | null
  // 중단 요청을 보내고 SDK 확정을 기다리는 background tool_use id 집합(0204 D-005). 확정되면
  // 파생 상태가 스스로 진행 중을 벗어나므로 그때 비운다.
  stoppingTaskIds: string[]
  // SDK `task_updated` 가 `paused` 로 말한 background tool_use id(0212 D-014). `stoppingTaskIds`
  // 와 **같은 성질**이다 — transcript 에 흔적이 없는 라이브 상태라 parts fold 로는 못 만든다.
  // 정착(부모 Task 권위 결과)이 오면 비운다.
  pausedTaskIds: string[]
  // background 로 확정된 tool_use id — `task_updated.patch.is_backgrounded` 확정분과 사용자
  // 전환 요청 in-flight 분이 함께 산다(0212 R-07). 전환 버튼 노출 술어가 이 둘을 `asyncLaunched`
  // 와 같은 축으로 읽는다: 이미 옮겨졌거나 옮기는 중이면 버튼을 띄우지 않는다.
  backgroundedTaskIds: string[]
  backgroundingTaskIds: string[]
  // 중단 요청이 실패한 항목의 사유(항목 키 → 실패 서술). 다음 요청/확정 시 지운다 —
  // 실패가 "아무 일도 안 일어남" 으로 보이지 않게 하는 유일한 소비자다(0204 AC14).
  taskStopErrors: Record<string, TaskStopError>
  // 사용자가 아직 작업 타일에서 확인하지 않은 종단 상태 항목 키. 타일을 열면 비운다(D-004).
  unseenSettledTaskKeys: string[]
  // 우측 계획 타일에 표시할 마지막 계획 마크다운. 승인/거부 후에도 유지해 읽기전용으로
  // 계속 보여준다(= pendingPlanReview 와 수명 분리). 세션 전환/새 대화 시 비움.
  planContent: string | null
  // 계획 검토 중(pendingPlanReview) 사용자가 본문에 남긴 인라인 코멘트(휘발성). 계획 해소
  // (RESOLVE_PLAN)·새 대화·세션 전환 시 비운다. revise 전송 시 구조화 태그로 직렬화된다.
  planComments: PlanComment[]
  // 패널↔composer 조정용 — 편집 대상 코멘트(패널이 해당 코멘트 팝오버를 열고 스크롤).
  // selectedTaskKey 와 동형의 UI 선택 상태.
  activePlanCommentId: string | null
  // 위험 도구(Bash/Write/Edit 등) 실행 승인 게이트 큐. permission.requested(tool_approval)
  // 도착마다 append, 응답(허용/세션허용/거부) 시 해당 approvalId 만 제거. 서브에이전트·병렬
  // tool_use 는 canUseTool 을 동시 호출해 여러 승인이 겹칠 수 있으므로 큐로 모델링한다(단일
  // 슬롯이면 직전 카드가 덮어써져 사라지고 해당 broker 보류가 영구 inflight 로 고착).
  pendingToolApprovals: Array<{
    approvalId: string
    toolName: string
    input: unknown
    providerRequest?: ProviderApprovalRequest
  }>
  // 0064 continuity — 이 뷰가 fork/handoff 로 파생된 세션(또는 미전송 draft)임을 표시.
  // draft 단계(sessionId=null)에선 send 페이로드(forkFrom/handoffFrom) 소스이자 라우트 싱크
  // 가드(원본 세션 재로드 방지) 마커. 발급 후에도 유지되다가 새 대화/세션 로드 시 리셋.
  // 재로드 세션은 LOAD_SESSION 이 LoadedSession.lineage 로 복원한다(출처 배너, r2).
  forkFrom: string | null
  handoffFrom: string | null
  // 출처 배너 표시용 부모 세션 제목 스냅샷(없으면 id 표시로 폴백).
  lineageParentTitle: string | null
  // 0127 — continuity 산출물 언어의 draft 생성 시점 스냅샷(settings.language 파생 ko/en).
  // send payload(continuityLang) 소스 — draft 제목과 main initialTitle 의 일치를 보장한다.
  // 재로드 세션은 불요(sessionId 확정 후 continuity send 없음) — LOAD_SESSION 미복원.
  continuityLang: ContinuityLang | null
}

/** main 활동 스냅샷에서 세션 상태가 드는 부분 — 예약 2필드는 병합 규칙이 달라 따로 든다. */
export type ChatActivityState = Pick<
  ChatActivitySnapshot,
  | 'revision'
  | 'foreground'
  | 'transport'
  | 'waitPhase'
  | 'queuedCount'
  | 'deliveryPendingCount'
  | 'residualCount'
  | 'backgroundTaskCount'
>

const IDLE_ACTIVITY: ChatActivityState = {
  revision: 0,
  foreground: 'idle',
  transport: 'idle',
  queuedCount: 0,
  deliveryPendingCount: 0,
  residualCount: 0,
  backgroundTaskCount: 0
}

function activityOf(snapshot: ChatActivityState): ChatActivityState {
  return {
    revision: snapshot.revision,
    foreground: snapshot.foreground,
    transport: snapshot.transport,
    ...(snapshot.waitPhase ? { waitPhase: snapshot.waitPhase } : {}),
    queuedCount: snapshot.queuedCount,
    deliveryPendingCount: snapshot.deliveryPendingCount,
    residualCount: snapshot.residualCount,
    backgroundTaskCount: snapshot.backgroundTaskCount
  }
}

export const initialChatState: ChatState = {
  acknowledgedFailures: new Map(),
  turnInputKeys: [],
  agentKind: DEFAULT_AGENT_KIND,
  agentKindLocked: false,
  sessionId: null,
  title: null,
  pendingProjectId: null,
  projectId: null,
  backend: null,
  harnessExplicitlySelected: false,
  providerKey: null,
  modelFamily: null,
  modelAlias: null,
  modelResolved: null,
  turnProviderKey: null,
  effort: 'high',
  cwd: null,
  agentTools: null,
  cliVersion: null,
  extraDirs: [],
  worktreeIsolation: false,
  worktreeBaseRef: null,
  extraDirRejection: null,
  messages: [],
  historyComplete: true,
  transcriptChanges: newTranscriptChanges(),
  ...emptyHeldParts(),
  sendCount: 0,
  inflight: false,
  sendStage: null,
  activity: IDLE_ACTIVITY,
  listenStartedAt: null,
  loadingSession: false,
  turnStartedAt: null,
  worktreePrepareStep: null,
  worktree: null,
  pendingAsks: [],
  pendingRequestOrder: [],
  openCodeTodoCollapsed: false,
  openCodeTodoTurnStartIndex: 0,
  permissionMode: coercePermissionMode(DEFAULT_PERMISSION_MODE, null, DEFAULT_AGENT_KIND),
  permissionModeError: false,
  permissionModeExplicit: false,
  pendingPlanReview: null,
  rightPanelTileLabels: {},
  gitStatus: null,
  gitSnapshot: {
    summary: null,
    patch: null,
    comparison: ALL_CHANGES,
    expandedFiles: [],
    sidebarVisible: false,
    view: DEFAULT_DIFF_VIEW
  },
  gitSnapshotRequest: null,
  gitRefreshTick: 0,
  turnEndTick: 0,
  gitRowClosedAtTick: null,
  diffRequirements: [],
  diffRequirementsRevision: 0,
  activeDiffRequirementId: null,
  diffRequirementSelectionVersion: 0,
  diffRequirementDraft: null,
  selectedTaskKey: null,
  selectedSubagentTaskId: null,
  selectedProcessToolId: null,
  stoppingTaskIds: [],
  pausedTaskIds: [],
  backgroundedTaskIds: [],
  backgroundingTaskIds: [],
  taskStopErrors: {},
  unseenSettledTaskKeys: [],
  planContent: null,
  planComments: [],
  activePlanCommentId: null,
  pendingToolApprovals: [],
  forkFrom: null,
  handoffFrom: null,
  lineageParentTitle: null,
  continuityLang: null
}

// 우측 패널 열 폭/행 분할 clamp 범위.

// 턴 종료 공통 리셋 — inflight 와 턴 스냅샷(turnProviderKey 0119 · turnStartedAt)·재시도 배너를
// 한 곳에서 내린다. 종료 경로(telemetry/turn.aborted/error/CANCEL_CHAT)가 늘거나 per-turn 필드가
// 추가되면 여기만 갱신한다 — 경로별 개별 나열은 스냅샷 초기화 누락(스티어 영구 차단)을 부른다.
const TURN_END_RESET: Pick<
  ChatState,
  | 'inflight'
  | 'sendStage'
  | 'turnProviderKey'
  | 'turnStartedAt'
  | 'retry'
  | 'worktreePrepareStep'
  | 'turnInputKeys'
> = {
  inflight: false,
  sendStage: null,
  turnInputKeys: [],
  turnProviderKey: null,
  turnStartedAt: null,
  retry: undefined,
  // 턴이 끝났는데 "워크트리를 만드는 중…" 이 남으면 거짓 상태다.
  worktreePrepareStep: null
}

function isChildApproval(value: { providerRequest?: ProviderApprovalRequest }): boolean {
  return value.providerRequest?.agentId !== undefined
}

function childApprovalState(
  state: ChatState
): Pick<
  ChatState,
  'pendingAsks' | 'pendingPlanReview' | 'pendingToolApprovals' | 'pendingRequestOrder'
> {
  const pendingAsks = state.pendingAsks.filter(isChildApproval)
  const pendingToolApprovals = state.pendingToolApprovals.filter(isChildApproval)
  return {
    pendingAsks,
    pendingPlanReview:
      state.pendingPlanReview && isChildApproval(state.pendingPlanReview)
        ? state.pendingPlanReview
        : null,
    pendingToolApprovals,
    pendingRequestOrder: state.pendingRequestOrder.filter((request) =>
      request.kind === 'ask_question'
        ? pendingAsks.some((ask) => ask.requestId === request.requestId)
        : pendingToolApprovals.some((approval) => approval.approvalId === request.requestId)
    )
  }
}

// 중단 요청 실패의 표시 재료. **번역하지 않은 채** 싣는다 — 카탈로그 키는 렌더에서 tr() 로
// 풀어야 언어 전환이 표시 중인 문구까지 따라온다(0096/0097 stale-방지, `UiMessage` 와 같은 이유).
// `detail` 은 main 이 준 원문이라 번역 대상이 아니다.
export interface TaskStopError {
  messageKey: MessageKey
  detail?: string
}

export type ChatAction =
  // 턴 시작 전이 — user 버블은 붙이지 않는다(버블은 낙관 커밋 또는 echo 커밋이 별도로).
  // 자동 연속 턴(send 없는 턴)도 store 가 활동 이벤트에서 같은 액션으로 전이시킨다.
  | { type: 'BEGIN_TURN' }
  | { type: 'SET_AGENT_KIND'; kind: import('../../../../../shared/agent-kind').AgentKind }
  // 사용자 메시지 커밋 버블. 턴-시작 send 는 낙관 커밋(clientId=clientRequestId, 0068)으로
  // 즉시 붙고, steer 예약·핸드오프 자동 메시지는 echo 커밋(message.committed)으로 붙는다 —
  // clientId 멱등 가드가 두 경로의 이중 append 를 차단한다.
  | {
      type: 'APPEND_COMMITTED_USER_MESSAGE'
      messageKey?: string
      ids?: readonly string[]
      text: string
      createdAt?: number
      attachmentViews?: AttachmentView[]
      requirements?: DiffRequirementAnchor[]
      clientId?: string
      origin?: ReceivedMessageOrigin
      pending?: boolean
    }
  // 낙관 커밋 롤백(0068) — send invoke 자체가 거부됐을 때만(큐 미적재 = echo 도 안 옴).
  | { type: 'DROP_UNCOMMITTED_USER'; clientId: string }
  | {
      type: 'SET_MODEL'
      providerKey: string | null
      modelFamily: string | null
      // **선택 필드가 아니다**(0215) — 빠뜨리면 haiku 판정이 조용히 false 가 된다.
      modelAlias: string | null
      modelResolved?: string | null
      adapter?: string | null
      explicitHarness?: boolean
    }
  | { type: 'SET_EFFORT'; effort: EffortLevel }
  | { type: 'SET_HARNESS_OPTIONS'; agent?: string; variant?: string }
  | {
      type: 'RESOLVE_HISTORY_BODY'
      ref: NonNullable<LoadedMessage['deferredBody']>
      parts: AppMessagePart[]
      diagnostic?: TranscriptDiagnostic
    }
  | { type: 'RECV_EVENT'; event: SessionEvent }
  // 턴이 message.completed 없이 끝났을 때(telemetry 도착 시점) live 버퍼의 잔여 텍스트를
  // text 파트로 굳힌다. 버퍼 소유자는 chatStore — reducer 는 텍스트만 받는다.
  | { type: 'COMMIT_PENDING_TEXT'; text: string; messageKey?: string }
  | { type: 'NEW_CHAT'; projectId?: string | null }
  | { type: 'CANCEL_CHAT' }
  | { type: 'HIDE_PROGRESS' }
  // 실행 프로세스(에이전트 호스트)가 죽었다(0324 AC29′). 진행 중이던 턴은 오류로 끝나고 입력을 다시
  // 받는다. 활동 상태는 처음으로 돌린다 — 다시 뜬 호스트의 활동 번호는 처음부터 센다.
  | { type: 'HOST_LOST'; error: ClassifiedError }
  | { type: 'CLEAR_ERROR' }
  | { type: 'SET_CWD'; cwd: string; projectId?: string | null }
  | {
      type: 'SUBAGENT_RUN_STATE'
      toolUseId: string
      runState?: 'running' | 'paused'
      isBackgrounded?: boolean
    }
  | { type: 'TASK_BACKGROUND_REQUESTED'; toolUseId: string }
  | { type: 'TASK_BACKGROUND_FAILED'; toolUseId: string; detail?: string }
  | { type: 'SET_WORKTREE_ISOLATION'; enabled: boolean }
  | { type: 'SET_WORKTREE_BASE_REF'; branch: string | null }
  // 참조 경로 칩 추가/제거 — 세션 확정 전에만 유효(리듀서가 가드하지 않고 호출부가 게이트한다).
  | { type: 'ADD_EXTRA_DIR'; dir: string }
  | { type: 'SYNC_SESSION_EXTRA_DIRS'; sessionId: string; extraDirs: string[] }
  | { type: 'REMOVE_EXTRA_DIR'; dir: string }
  | { type: 'START_LOAD_SESSION'; sessionId: string; title: string | null }
  | {
      type: 'LOAD_SESSION'
      session: LoadedSession
      complete?: boolean
      preserveLocalState?: boolean
      diagnostic?: TranscriptDiagnostic
    }
  | {
      type: 'PREPEND_HISTORY'
      messages: readonly LoadedMessage[]
      reachedStart: boolean
      diagnostic?: TranscriptDiagnostic
    }
  | { type: 'RENAME_SESSION'; sessionId: string; title: string }
  // 사용자가 질문에 답하거나 건너뛰어 해당 requestId 의 카드를 큐에서 제거.
  | { type: 'RESOLVE_ASK'; requestId: string }
  | { type: 'SET_OPENCODE_TODO_COLLAPSED'; collapsed: boolean }
  // Composer 모드 버튼 선택 (계획 / 편집 수락).
  | { type: 'SET_PERMISSION_MODE'; mode: NormalizedPermissionMode }
  | { type: 'SET_PERMISSION_MODE_ERROR'; failed: boolean }
  | { type: 'APPLY_PERMISSION_MODE'; mode: NormalizedPermissionMode }
  // 계획 카드 응답(승인/수정/거부) 후 액션 게이트 제거(타일 내용은 유지).
  | { type: 'RESOLVE_PLAN' }
  // 계획 패널 인라인 코멘트 추가/편집/삭제 + 편집 대상 선택.
  | { type: 'ADD_PLAN_COMMENT'; comment: PlanComment }
  | { type: 'UPDATE_PLAN_COMMENT'; id: string; body: string }
  | { type: 'REMOVE_PLAN_COMMENT'; id: string }
  | { type: 'SET_ACTIVE_PLAN_COMMENT'; id: string | null }
  // 위험 도구 승인 카드 응답(허용/세션허용/거부) 후 게이트 제거.
  | { type: 'RESOLVE_TOOL_APPROVAL'; approvalId: string }
  // 우측 패널 타일 활성 상태/라벨/레이아웃 조작.
  | { type: 'RENAME_RIGHT_PANEL_TILE'; id: RightPanelTileId; label: string }
  | { type: 'SET_GIT_STATUS'; snapshot: BranchSnapshot }
  | {
      type: 'RECEIVE_GIT_PATCH'
      request: GitSnapshotRequest
      patch: GitDiffPatch
      comparison: DiffComparison
    }
  | { type: 'SET_DIFF_COMPARISON'; comparison: DiffComparison }
  | { type: 'SELECT_DIFF_REQUIREMENT'; id: string | null }
  | { type: 'REFRESH_GIT_SNAPSHOT' }
  | {
      type: 'FAIL_GIT_SNAPSHOT_QUERY'
      request: GitSnapshotRequest
      source: 'summary' | 'patch'
      comparison?: DiffComparison
    }
  | { type: 'TOGGLE_DIFF_FILE_EXPANDED'; path: string }
  | { type: 'SET_ALL_DIFF_FILES_EXPANDED'; expanded: boolean; paths: readonly string[] }
  // 세그먼트 토글이라 **멱등이어야 한다** (0211 ΔV6 D-117 · §10 EP-51 ②) — 이미 선택된
  // 쪽을 눌렀을 때 반대로 넘어가지 않도록 `toggle` 이 아니라 값을 싣는다.
  | { type: 'SET_DIFF_SIDEBAR_VISIBLE'; visible: boolean }
  | { type: 'CLOSE_GIT_ROW' }
  | { type: 'SET_DIFF_VIEW_OPTION'; patch: Partial<DiffViewOptions> }
  | { type: 'BEGIN_GIT_SNAPSHOT_QUERY'; request: GitSnapshotRequest }
  | {
      type: 'RECEIVE_GIT_SNAPSHOT_SUMMARY'
      request: GitSnapshotRequest
      summary: GitDiffSummary
    }
  | { type: 'ADD_DIFF_REQUIREMENT'; item: DiffRequirementItem }
  | { type: 'REMOVE_DIFF_REQUIREMENT'; id: string }
  | { type: 'SET_DIFF_REQUIREMENT_DRAFT'; draft: DiffRequirementDraft | null }
  | {
      type: 'CLEAR_DIFF_REQUIREMENTS_IF_UNCHANGED'
      sessionId: string | null
      ids: readonly string[]
      revision: number
    }
  | { type: 'SELECT_TASK'; key: string | null }
  | { type: 'OPEN_TASK'; key: string }
  | { type: 'SELECT_SUBAGENT_TASK'; toolRunId: string | null }
  | { type: 'OPEN_SUBAGENT_TASK'; toolRunId: string }
  | { type: 'SELECT_PROCESS_TOOL'; toolRunId: string | null }
  | { type: 'OPEN_PROCESS_TOOL'; toolRunId: string }
  // 항목 키는 `backgroundTaskKey(toolUseId)` 로 유도된다 — 두 필드를 함께 실으면 둘이
  // 어긋날 수 있고 타입이 그것을 막지 못한다.
  | { type: 'TASK_STOP_REQUESTED'; toolUseId: string }
  | { type: 'TASK_STOP_FAILED'; toolUseId: string; detail?: string }
  | { type: 'ACKNOWLEDGE_SETTLED_TASKS' }

// 현재 assistant 메시지에 파트를 누적한다. 마지막 메시지가 user 면(턴 시작) 새 assistant
// 메시지를 만들고, assistant 면 그 parts 끝에 붙인다 — 한 턴의 reasoning/text/tool_*/error
// 가 같은 메시지로 묶인다(main persist 와 동형).
type TranscriptState = Pick<ChatState, 'messages' | 'transcriptChanges' | 'historyComplete'> &
  HeldParts

function writeMessages(
  state: TranscriptState,
  messages: Message[],
  change: TranscriptChange
): TranscriptState {
  return {
    messages,
    historyComplete: state.historyComplete,
    heldPatches: state.heldPatches,
    heldOutputs: state.heldOutputs,
    heldSequence: state.heldSequence,
    transcriptChanges: recordChange(state.transcriptChanges, change)
  }
}

function replaceMessageParts(
  state: TranscriptState,
  position: number,
  parts: AppMessagePart[],
  partsFrom: number
): TranscriptState {
  const owner = state.messages[position]
  const messages = state.messages.slice()
  messages[position] = { ...owner, parts }
  rememberMessageEdit(messages[position], owner, partsFrom)
  return writeMessages(
    state,
    messages,
    owner.id === undefined
      ? { kind: 'reset', complete: state.historyComplete }
      : { kind: 'replace', id: owner.id, partsFrom }
  )
}

function appendAssistantPart(
  state: TranscriptState,
  part: AppMessagePart,
  messageKey?: string,
  messageKeySource?: 'owner'
): TranscriptState {
  const { messages } = state
  const lastIndex = messages.length - 1
  const index =
    messageKey === undefined ? lastIndex : messageOrderFor(state).messagePosition(messageKey)
  const owner = messages[index]
  if (
    (!owner || owner.deferredBody) &&
    messageKey !== undefined &&
    messageKeySource === 'owner' &&
    (!state.historyComplete || !!owner?.deferredBody)
  ) {
    return {
      messages: state.messages,
      transcriptChanges: state.transcriptChanges,
      historyComplete: state.historyComplete,
      ...holdPart(state, 'heldPatches', messageKey, part)
    }
  }
  if (owner?.role === 'user' && messageKey !== undefined) return state
  if (!owner || owner.role === 'user') {
    const id = messageKey ?? rendererMessageId(crypto.randomUUID())
    const appended: Message = { id, role: 'assistant', createdAt: Date.now(), parts: [part] }
    return writeMessages(state, [...messages, appended], { kind: 'append', ids: [id] })
  }
  const key = messageKey === undefined ? undefined : partMergeKey(part)
  const slot =
    key === undefined || owner.id === undefined
      ? -1
      : (messageOrderFor(state, true).partSlot(owner.id, key) ?? -1)
  const parts = owner.parts.slice()
  if (slot < 0) parts.push(part)
  else parts[slot] = part
  return replaceMessageParts(state, index, parts, slot < 0 ? owner.parts.length : slot)
}

function correctPlanToolInput(
  state: TranscriptState,
  correction: { toolUseId: string; input: unknown } | undefined
): TranscriptState {
  const { messages } = state
  if (!correction) return state
  for (let messageIndex = messages.length - 1; messageIndex >= 0; messageIndex--) {
    const message = messages[messageIndex]
    if (message.role === 'user') break
    for (let partIndex = message.parts.length - 1; partIndex >= 0; partIndex--) {
      const part = message.parts[partIndex]
      if (
        part.type !== 'tool_call' ||
        part.toolRunId !== correction.toolUseId ||
        part.toolName !== 'ExitPlanMode' ||
        part.parentToolRunId !== undefined
      )
        continue
      if (part.args === correction.input) return state
      const parts = message.parts.slice()
      parts[partIndex] = { ...part, args: correction.input }
      return replaceMessageParts(state, messageIndex, parts, partIndex)
    }
  }
  return state
}

function appendOwnedArtifact(
  state: TranscriptState,
  owner: number,
  part: Extract<AppMessagePart, { type: 'artifact' }>
): TranscriptState {
  const { messages } = state
  if (messages[owner]?.role !== 'assistant') return state
  let first = owner
  let last = owner
  while (first > 0 && messages[first - 1].role === 'assistant') first -= 1
  while (last + 1 < messages.length && messages[last + 1].role === 'assistant') last += 1
  const order = messageOrderFor(state, true)
  const key = partMergeKey(part)!
  for (let index = first; index <= last; index += 1) {
    const message = messages[index]
    const id = message.id
    if (
      id !== undefined
        ? order.partSlot(id, key) !== undefined
        : message.parts.some((existing) => partMergeKey(existing) === key)
    )
      return state
  }
  const { parts } = messages[owner]
  return replaceMessageParts(state, owner, [...parts, part], parts.length)
}

const publishedParts = new WeakSet<Message['parts']>()
export function isPublishedMessage(message: Message): boolean {
  return publishedParts.has(message.parts)
}

export function hasHandoffHistory(
  state: Pick<ChatState, 'publishedUserCount' | 'messages'>
): boolean {
  let count = state.publishedUserCount ?? 0
  if (count >= 2) return true
  for (const message of state.messages) {
    if (
      message.role === 'user' &&
      (state.publishedUserCount === undefined || !isPublishedMessage(message))
    )
      count++
    if (count >= 2) return true
  }
  return false
}

// Failure replay can insert assistant rows before the OpenCode Todo window; its first row keeps its ID.
function todoStartAfterFailureReplay(before: Message[], start: number, after: Message[]): number {
  if (after.length === before.length) return start
  const first = before[start]
  return first ? after.findIndex((message) => message.id === first.id) : after.length
}

// ΔV3(R2): 구간 id 의 시작 조각이 대화에 있고 끝 조각이 없으면, 그 시작 뒤 마지막 어시스턴트 메시지 id.
// 시작 조각이 이 창에서 생겼든 불러온 대화에 있었든 같다. 끝 조각이 이미 있으면(첫 끝이 결과) undefined.
function openBoundaryTail(messages: readonly Message[], id: string): string | undefined {
  let begin = -1
  for (let i = 0; i < messages.length; i += 1) {
    for (const part of messages[i].parts) {
      if (part.type !== 'response_boundary' || part.boundary.id !== id) continue
      if (part.boundary.phase === 'end') return undefined
      begin = i
    }
  }
  if (begin < 0) return undefined
  for (let i = messages.length - 1; i >= begin; i -= 1)
    if (messages[i].role === 'assistant') return messages[i].id
  return undefined
}

export function fromLoadedMessage(message: LoadedMessage): Message {
  const result: Message = {
    ...(message.deferredBody ? { deferredBody: message.deferredBody } : {}),
    id: message.id,
    role: message.role,
    createdAt: message.createdAt,
    // 미완료(crash/quit)로 남은 메시지의 열린 도구는 'aborted' 로 정착해 "실행 중" 잔재를
    // 막는다. 라이브 경로(RECV_EVENT)는 미경유 — incomplete 한정이라 스트리밍 무영향.
    // 0143: settled 로 덮이지 않은 async_launched 영수증(재시작 = 태스크 소멸이라 '실행 중'
    // 표시는 항상 거짓)은 완료 여부와 무관하게 aborted 로 정착한다(로드 경로 전용).
    parts: settleStaleAsyncLaunchParts(
      message.incomplete ? settleOrphanToolParts(message.parts) : message.parts
    ),
    ...(message.incomplete ? { incomplete: true } : {})
  }
  publishedParts.add(result.parts)
  return result
}

function diffRequirementDraftsEqual(
  a: DiffRequirementDraft | null,
  b: DiffRequirementDraft | null
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.key === b.key &&
    a.filePath === b.filePath &&
    a.oldLine === b.oldLine &&
    a.newLine === b.newLine &&
    a.body === b.body
  )
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'SET_AGENT_KIND':
      if (state.backend && !supportsAgentKind(state.backend, action.kind)) return state
      if (state.agentKindLocked || state.sessionId || state.agentKind === action.kind) return state
      return {
        ...state,
        agentKind: parseAgentKind(action.kind),
        permissionMode: coercePermissionMode(
          state.permissionMode,
          {
            alias: state.modelAlias ?? '',
            model: state.modelFamily,
            resolvedModel: state.modelResolved
          },
          action.kind
        ),
        permissionModeError: false
      }
    // 이 창의 보내기 — 보낸 순간 진행을 켠다. 그 뒤의 단계는 `sendStage` 가 든다.
    case 'BEGIN_TURN':
      return {
        ...state,
        turnInputKeys: [],
        agentKindLocked: true,
        sendCount: state.sendCount + 1,
        openCodeTodoTurnStartIndex: state.messages.length,
        inflight: true,
        sendStage: 'sent',
        // 0119: 이 턴이 쓰는 provider 고정 — 이후 SET_MODEL 이 providerKey 를 바꿔도
        // steer 게이트가 진행 턴의 provider 를 기억한다.
        turnProviderKey: state.providerKey,
        turnStartedAt: Date.now(),
        // 이전 턴의 준비 단계가 새 턴 첫 프레임에 남지 않게 한다(§10 EP-04 첫 지점).
        worktreePrepareStep: null,
        // lastTelemetry 는 비우지 않는다 — 컨텍스트 도넛이 턴 진행 중에도 직전 값을 유지.
        error: undefined,
        retry: undefined
      }

    case 'APPEND_COMMITTED_USER_MESSAGE': {
      const id =
        action.messageKey ??
        (action.clientId !== undefined ? userMessageId([action.clientId]) : undefined)
      const order = messageOrderFor(state)
      const existingPos = id !== undefined ? order.messagePosition(id) : -1
      if (existingPos >= 0 && !state.messages[existingPos].pending) return state
      const userParts: AppMessagePart[] = [
        { type: 'text', text: action.text, ...(action.origin ? { origin: action.origin } : {}) }
      ]
      if (action.attachmentViews && action.attachmentViews.length > 0) {
        userParts.push({ type: 'attachment', attachments: action.attachmentViews })
      }
      if (action.requirements?.length) {
        userParts.push({
          type: 'diff_requirements',
          requirements: action.requirements.map(wireDiffRequirementAnchor)
        })
      }
      const committedId = id ?? rendererMessageId(crypto.randomUUID())
      const committed: Message = {
        id: committedId,
        role: 'user',
        createdAt: action.createdAt ?? Date.now(),
        parts: userParts,
        ...(action.clientId !== undefined ? { clientId: action.clientId } : {}),
        ...(action.pending ? { pending: true as const } : {})
      }
      const optimistic = new Set<number>()
      if (existingPos >= 0 && state.messages[existingPos].pending) optimistic.add(existingPos)
      for (const clientId of action.ids ?? []) {
        const position = order.messagePosition(userMessageId([clientId]))
        if (position >= 0 && state.messages[position].role === 'user') optimistic.add(position)
      }
      const retainedKeys = optimistic.size
        ? state.turnInputKeys.filter((key) => !optimistic.has(order.messagePosition(key)))
        : state.turnInputKeys
      const turnInputKeys = [...retainedKeys, committedId]
      if (optimistic.size === 0) {
        const appended = [...state.messages, committed]
        const messages = restoreTurnFailures(
          appended,
          state.acknowledgedFailures.values(),
          committedId
        )
        return {
          ...state,
          turnInputKeys,
          ...writeMessages(
            state,
            messages,
            messages === appended
              ? { kind: 'append', ids: [committedId] }
              : { kind: 'reset', complete: state.historyComplete }
          )
        }
      }
      const messages: Message[] = []
      let replaced = false
      for (const [position, message] of state.messages.entries()) {
        if (optimistic.has(position)) {
          if (!replaced) messages.push(committed)
          replaced = true
        } else {
          messages.push(message)
        }
      }
      const change: TranscriptChange = replaced
        ? { kind: 'reset', complete: state.historyComplete }
        : { kind: 'append', ids: [committedId] }
      return {
        ...state,
        turnInputKeys,
        ...writeMessages(
          state,
          restoreTurnFailures(messages, state.acknowledgedFailures.values(), committedId),
          change
        )
      }
    }

    case 'DROP_UNCOMMITTED_USER': {
      const removed = messageOrderFor(state).messagePosition(userMessageId([action.clientId]))
      if (removed < 0 || state.messages[removed].role !== 'user') return state
      const id = state.messages[removed].id
      const messages = state.messages.slice()
      messages.splice(removed, 1)
      const change: TranscriptChange =
        id === undefined
          ? { kind: 'reset', complete: state.historyComplete }
          : { kind: 'remove', ids: [id] }
      return {
        ...state,
        turnInputKeys: state.turnInputKeys.filter((key) => key !== id),
        ...writeMessages(state, messages, change)
      }
    }

    case 'RECV_EVENT': {
      const ev = action.event
      const OO_META = 'com.orcinus-orca/'
      const childToolRun = acpChildToolRun
      const metaOf = (acp: unknown): Record<string, unknown> =>
        ((acp as { _meta?: Record<string, unknown> | null } | undefined)?._meta ?? {}) as Record<
          string,
          unknown
        >
      const contentText = (content: unknown): string => {
        if (Array.isArray(content)) {
          return content
            .flatMap((block) =>
              block &&
              typeof block === 'object' &&
              (block as { type?: unknown }).type === 'text' &&
              typeof (block as { text?: unknown }).text === 'string'
                ? [(block as { text: string }).text]
                : []
            )
            .join('')
        }
        if (
          content &&
          typeof content === 'object' &&
          (content as { type?: unknown }).type === 'text' &&
          typeof (content as { text?: unknown }).text === 'string'
        ) {
          return (content as { text: string }).text
        }
        return ''
      }
      const appendDisplayPart = (
        base: ChatState,
        part: AppMessagePart,
        messageKey?: string,
        messageKeySource?: 'owner',
        parentToolRunId?: string
      ): TranscriptState & Pick<ChatState, 'pendingSegment' | 'openSegment'> => {
        if (
          parentToolRunId === undefined &&
          base.agentKind === 'work' &&
          base.pendingSegment !== undefined
        ) {
          const id = base.pendingSegment
          const withBegin = appendAssistantPart(
            base,
            responseBoundaryPart({ phase: 'begin', id }),
            messageKey,
            messageKeySource
          )
          const withPart = appendAssistantPart(withBegin, part, messageKey, messageKeySource)
          const lastAssistantId = messageKey ?? withPart.messages[withPart.messages.length - 1]?.id
          return {
            ...withPart,
            pendingSegment: undefined,
            openSegment: {
              id,
              lastAssistantId,
              ...(messageKey !== undefined && messageKeySource === 'owner'
                ? { lastAssistantSource: 'owner' as const }
                : {})
            }
          }
        }
        const withPart = appendAssistantPart(base, part, messageKey, messageKeySource)
        if (parentToolRunId === undefined && base.openSegment !== undefined) {
          const lastAssistantId = messageKey ?? withPart.messages[withPart.messages.length - 1]?.id
          const lastAssistantSource =
            messageKey !== undefined && messageKeySource === 'owner' ? 'owner' : undefined
          return {
            ...withPart,
            pendingSegment: base.pendingSegment,
            openSegment: {
              id: base.openSegment.id,
              lastAssistantId,
              ...(lastAssistantSource ? { lastAssistantSource } : {})
            }
          }
        }
        return {
          ...withPart,
          pendingSegment: base.pendingSegment,
          openSegment: base.openSegment
        }
      }

      switch (ev.type) {
        case 'session.schedules':
          return state

        case 'session.info': {
          const patch = ev.oo?.patch
          if (!patch) return state
          return {
            ...state,
            agentKind: patch.agentKind ?? state.agentKind,
            permissionMode:
              patch.permissionMode ??
              (patch.agentKind !== undefined
                ? permissionModeForAgent(state.permissionMode, patch.agentKind)
                : state.permissionMode),
            permissionModeError:
              patch.permissionMode !== undefined ? false : state.permissionModeError,
            agentKindLocked: true,
            // 세션 id 전의 멈춤은 에이전트에 닿지 않았다 — 끝나지 않은 보내기의 진행을 다시 켠다(ADR-031).
            inflight: sendOutstanding(state),
            sessionId: ev.sessionId,
            backend: state.sessionId ? state.backend : (patch.backend ?? state.backend ?? 'claude'),
            cwd: patch.cwd ?? state.cwd,
            ...(patch.cwd !== undefined && patch.cwd !== state.cwd ? resetGitReview(state) : {}),
            worktree: Object.hasOwn(patch, 'worktree') ? patch.worktree! : state.worktree,
            ...(Object.hasOwn(patch, 'worktree') && patch.worktree === null
              ? { worktreeIsolation: false }
              : {}),
            worktreePrepareStep: null,
            ...(patch.agentTools !== undefined ? { agentTools: patch.agentTools } : {}),
            ...(patch.cliVersion !== undefined ? { cliVersion: patch.cliVersion } : {}),
            pendingProjectId: null,
            projectId:
              patch.projectId !== undefined
                ? patch.projectId
                : (state.pendingProjectId ?? state.projectId),
            retry: undefined
          }
        }

        case 'worktree.progress':
          return ev.oo ? { ...state, worktreePrepareStep: ev.oo.step } : state

        case 'session.message': {
          const acp = ev.acp
          if (!acp) return state
          const parentToolRunId = childToolRun(ev.sessionId)
          if (acp.sessionUpdate === 'agent_thought') {
            const sig = metaOf(acp)[`${OO_META}signature`]
            return {
              ...state,
              retry: undefined,
              ...appendDisplayPart(
                state,
                {
                  type: 'reasoning',
                  text: contentText(acp.content),
                  ...(parentToolRunId !== undefined ? { parentToolRunId } : {}),
                  ...(typeof sig === 'string' ? { signature: sig } : {})
                },
                ev.oo?.messageKey,
                ev.oo?.messageKeySource,
                parentToolRunId
              )
            }
          }
          if (acp.sessionUpdate === 'agent_message') {
            return {
              ...state,
              retry: undefined,
              ...appendDisplayPart(
                state,
                {
                  type: 'text',
                  text: contentText(acp.content),
                  ...(parentToolRunId !== undefined ? { parentToolRunId } : {})
                },
                ev.oo?.messageKey,
                ev.oo?.messageKeySource,
                parentToolRunId
              )
            }
          }
          return state
        }

        case 'session.tool': {
          const settled = ev.oo?.settled
          if (settled) {
            let next: TranscriptState & Pick<ChatState, 'pendingSegment' | 'openSegment'> =
              appendDisplayPart(
                state,
                {
                  type: 'tool_result',
                  toolRunId: settled.toolCallId,
                  result: settled.result,
                  isError: settled.isError,
                  ...(settled.nonExecution ? { nonExecution: settled.nonExecution } : {}),
                  ...(settled.durationMs !== undefined ? { durationMs: settled.durationMs } : {}),
                  ...(settled.parentToolRunId !== undefined
                    ? { parentToolRunId: settled.parentToolRunId }
                    : {}),
                  ...(settled.structuredOutput !== undefined
                    ? { structuredOutput: settled.structuredOutput }
                    : {})
                },
                ev.oo?.messageKey,
                ev.oo?.messageKeySource,
                settled.parentToolRunId
              )
            const artifact = settled.isError ? undefined : ev.oo?.artifact
            if (artifact) {
              const order = messageOrderFor(next, ev.oo?.messageKey === undefined)
              const ownerId = ev.oo?.messageKey ?? order.toolCallOwner(settled.toolCallId)
              const owner = ownerId === undefined ? -1 : order.messagePosition(ownerId)
              const part = {
                type: 'artifact' as const,
                artifact,
                ...(settled.parentToolRunId ? { parentToolRunId: settled.parentToolRunId } : {})
              }
              next =
                (owner < 0 || !!state.messages[owner]?.deferredBody) &&
                ev.oo?.messageKey !== undefined &&
                ev.oo?.messageKeySource === 'owner' &&
                (!state.historyComplete || !!state.messages[owner]?.deferredBody)
                  ? { ...next, ...holdPart(next, 'heldPatches', ev.oo.messageKey, part) }
                  : { ...next, ...appendOwnedArtifact(next, owner, part) }
            }
            return {
              ...state,
              ...next,
              retry: undefined,
              stoppingTaskIds: withoutId(state.stoppingTaskIds, settled.toolCallId),
              pausedTaskIds: withoutId(state.pausedTaskIds, settled.toolCallId),
              backgroundingTaskIds: withoutId(state.backgroundingTaskIds, settled.toolCallId),
              unseenSettledTaskKeys: markCompletedAgentTask(
                { ...state, ...next },
                {
                  toolRunId: settled.toolCallId,
                  isError: settled.isError,
                  structuredOutput: settled.structuredOutput
                }
              )
            }
          }
          const acp = ev.acp
          if (acp?.sessionUpdate !== 'tool_call_update') return state
          const meta = metaOf(acp)
          const parentToolRunId = childToolRun(ev.sessionId)
          const status = acp.status
          const isFinal = status === 'completed' || status === 'failed' || status === 'cancelled'
          if (!isFinal) {
            const toolName =
              (typeof (acp as { name?: unknown }).name === 'string'
                ? ((acp as { name?: string }).name as string)
                : undefined) ??
              acp.title ??
              ''
            const providerTool = meta[`${OO_META}providerTool`]
            const editPreview = meta[`${OO_META}editPreview`]
            return {
              ...state,
              retry: undefined,
              ...appendDisplayPart(
                state,
                {
                  type: 'tool_call',
                  toolRunId: acp.toolCallId,
                  toolName,
                  args: acp.rawInput,
                  ...(providerTool !== undefined
                    ? {
                        providerTool: providerTool as Extract<
                          AppMessagePart,
                          { type: 'tool_call' }
                        >['providerTool']
                      }
                    : {}),
                  ...(parentToolRunId !== undefined ? { parentToolRunId } : {}),
                  ...(editPreview !== undefined
                    ? {
                        editPreview: editPreview as Extract<
                          AppMessagePart,
                          { type: 'tool_call' }
                        >['editPreview']
                      }
                    : {})
                },
                ev.oo?.messageKey,
                ev.oo?.messageKeySource,
                parentToolRunId
              )
            }
          }
          const isError =
            status === 'failed' ? true : status === 'cancelled' ? (ev.oo?.isError ?? false) : false
          const result = ev.oo?.askAnswer ?? acp.rawOutput
          const durationMs = meta[`${OO_META}durationMs`]
          const structuredOutput = meta[`${OO_META}structuredOutput`]
          const nonExecution = meta[`${OO_META}nonExecution`]
          let next: TranscriptState & Pick<ChatState, 'pendingSegment' | 'openSegment'> =
            appendDisplayPart(
              state,
              {
                type: 'tool_result',
                toolRunId: acp.toolCallId,
                result,
                isError,
                ...(nonExecution !== undefined
                  ? {
                      nonExecution: nonExecution as Extract<
                        AppMessagePart,
                        { type: 'tool_result' }
                      >['nonExecution']
                    }
                  : {}),
                ...(typeof durationMs === 'number' ? { durationMs } : {}),
                ...(parentToolRunId !== undefined ? { parentToolRunId } : {}),
                ...(structuredOutput !== undefined ? { structuredOutput } : {})
              },
              ev.oo?.messageKey,
              ev.oo?.messageKeySource,
              parentToolRunId
            )
          const artifact = isError ? undefined : ev.oo?.artifact
          if (artifact) {
            const order = messageOrderFor(next, ev.oo?.messageKey === undefined)
            const ownerId = ev.oo?.messageKey ?? order.toolCallOwner(acp.toolCallId)
            const owner = ownerId === undefined ? -1 : order.messagePosition(ownerId)
            const part = {
              type: 'artifact' as const,
              artifact,
              ...(parentToolRunId ? { parentToolRunId } : {})
            }
            next =
              (owner < 0 || !!state.messages[owner]?.deferredBody) &&
              ev.oo?.messageKey !== undefined &&
              ev.oo?.messageKeySource === 'owner' &&
              (!state.historyComplete || !!state.messages[owner]?.deferredBody)
                ? { ...next, ...holdPart(next, 'heldPatches', ev.oo.messageKey, part) }
                : { ...next, ...appendOwnedArtifact(next, owner, part) }
          }
          return {
            ...state,
            ...next,
            retry: undefined,
            stoppingTaskIds: withoutId(state.stoppingTaskIds, acp.toolCallId),
            pausedTaskIds: withoutId(state.pausedTaskIds, acp.toolCallId),
            backgroundingTaskIds: withoutId(state.backgroundingTaskIds, acp.toolCallId),
            unseenSettledTaskKeys: markCompletedAgentTask(
              { ...state, ...next },
              { toolRunId: acp.toolCallId, isError, structuredOutput }
            )
          }
        }

        case 'artifact.published': {
          const artifact = ev.oo?.artifact
          const toolCallId = ev.oo?.toolCallId
          const responseId = ev.oo?.responseId
          if (!artifact || (toolCallId === undefined && responseId === undefined)) return state
          const order = messageOrderFor(state, true)
          const ownerId =
            toolCallId !== undefined
              ? order.toolCallOwner(toolCallId)
              : responseId === undefined
                ? undefined
                : order.responseOwner(responseId)
          const owner = ownerId === undefined ? -1 : order.messagePosition(ownerId)
          const part = { type: 'artifact' as const, artifact }
          if (
            owner < 0 &&
            (!state.historyComplete || state.messages.some((message) => message.deferredBody))
          ) {
            const ref = outputOwnerReference(toolCallId, responseId)
            if (ref !== undefined) {
              const held = holdPart(state, 'heldOutputs', ref, part)
              return held === state ? state : { ...state, ...held }
            }
          }
          const next = appendOwnedArtifact(state, owner, part)
          return next === state ? state : { ...state, ...next }
        }

        case 'session.notice': {
          const retry = ev.oo?.retry
          if (!retry) return state
          return {
            ...state,
            retry: {
              attempt: retry.attempt,
              max: retry.maxRetries,
              category: retry.error.category
            }
          }
        }

        case 'session.compaction': {
          const acp = ev.acp
          if (acp?.sessionUpdate !== 'compaction_update' || acp.status !== 'completed') return state
          const meta = metaOf(acp)
          const trigger = meta[`${OO_META}trigger`]
          const preTokens = meta[`${OO_META}preTokens`]
          const postTokens = meta[`${OO_META}postTokens`]
          return {
            ...state,
            retry: undefined,
            lastTelemetry: undefined,
            ...appendDisplayPart(
              state,
              {
                type: 'compact_boundary',
                ...(trigger !== undefined
                  ? {
                      trigger: trigger as Extract<
                        AppMessagePart,
                        { type: 'compact_boundary' }
                      >['trigger']
                    }
                  : {}),
                ...(typeof preTokens === 'number' ? { preTokens } : {}),
                ...(typeof postTokens === 'number' ? { postTokens } : {})
              },
              ev.oo?.messageKey,
              ev.oo?.messageKeySource
            )
          }
        }

        case 'session.permission': {
          const oo = ev.oo
          if (!oo) return state
          if (oo.action) {
            if (oo.action.kind === 'ask_question') {
              return {
                ...state,
                retry: undefined,
                pendingRequestOrder: [
                  ...state.pendingRequestOrder,
                  { kind: 'ask_question', requestId: oo.action.request.requestId }
                ],
                pendingAsks: [
                  ...state.pendingAsks,
                  {
                    ...oo.action.request,
                    ...(oo.action.providerRequest
                      ? { providerRequest: oo.action.providerRequest }
                      : {})
                  }
                ]
              }
            }
            if (oo.action.kind === 'plan_review') {
              const correction =
                ev.sessionId && state.sessionId && ev.sessionId !== state.sessionId
                  ? undefined
                  : planReviewToolInput(oo.action)
              return {
                ...state,
                ...correctPlanToolInput(state, correction),
                retry: undefined,
                pendingPlanReview: {
                  ...oo.action.request,
                  ...(oo.action.providerRequest
                    ? { providerRequest: oo.action.providerRequest }
                    : {})
                },
                planContent: oo.action.request.plan
              }
            }
            if (!oo.approvalId) return state
            return {
              ...state,
              retry: undefined,
              pendingRequestOrder: [
                ...state.pendingRequestOrder,
                { kind: 'tool_approval', requestId: oo.approvalId }
              ],
              pendingToolApprovals: [
                ...state.pendingToolApprovals,
                {
                  approvalId: oo.approvalId,
                  toolName: oo.action.toolName,
                  input: oo.action.input,
                  ...(oo.action.providerRequest
                    ? { providerRequest: oo.action.providerRequest }
                    : {})
                }
              ]
            }
          }
          if (oo.resolution && oo.approvalId) {
            return {
              ...state,
              retry: undefined,
              pendingAsks: state.pendingAsks.filter((a) => a.requestId !== oo.approvalId),
              pendingToolApprovals: state.pendingToolApprovals.filter(
                (a) => a.approvalId !== oo.approvalId
              ),
              pendingRequestOrder: state.pendingRequestOrder.filter(
                (request) => request.requestId !== oo.approvalId
              ),
              ...(state.pendingPlanReview?.requestId === oo.approvalId
                ? { pendingPlanReview: null }
                : {})
            }
          }
          return state
        }

        case 'session.activity': {
          const act = ev.oo?.activity
          if (!act || act.revision <= state.activity.revision) return state
          const stage = stageAfterActivity(state.sendStage, act)
          return {
            ...state,
            ...(stage === 'released'
              ? { ...TURN_END_RESET, ...childApprovalState(state) }
              : { sendStage: stage }),
            activity: activityOf(act),
            ...(act.sessionSchedules !== undefined
              ? { sessionSchedules: act.sessionSchedules }
              : {}),
            ...(act.pendingSessionWakeup !== undefined
              ? { pendingSessionWakeup: act.pendingSessionWakeup }
              : {}),
            listenStartedAt:
              act.transport === 'listening' ? (state.listenStartedAt ?? Date.now()) : null
          }
        }

        case 'session.task': {
          const notice = ev.oo?.notice
          if (!notice || ev.oo?.background !== true) return state
          if (messageOrderFor(state, true).noticeOwner(notice.toolCallId) !== undefined)
            return state
          return {
            ...state,
            ...appendDisplayPart(
              state,
              subagentNoticePart({
                toolUseId: notice.toolCallId,
                ...(notice.status !== undefined ? { status: notice.status } : {}),
                ...(notice.durationMs !== undefined ? { durationMs: notice.durationMs } : {}),
                ...(notice.summary !== undefined ? { summary: notice.summary } : {})
              }),
              ev.oo?.messageKey,
              ev.oo?.messageKeySource
            )
          }
        }

        case 'session.state': {
          const acp = ev.acp
          if (acp?.sessionUpdate === 'usage_update') {
            if (state.sessionId && ev.sessionId !== state.sessionId) return state
            const telemetry = metaOf(acp)[`${OO_META}usage`] as
              ProviderReportedTelemetry | undefined
            return {
              ...state,
              ...(telemetry && (contextTokens(telemetry) > 0 || telemetry.contextTokens === 0)
                ? {
                    lastTelemetry: telemetry,
                    lastTelemetryProviderKey: state.turnProviderKey ?? state.providerKey
                  }
                : {}),
              ...(telemetry?.costUsd != null
                ? { sessionCostUsd: (state.sessionCostUsd ?? 0) + telemetry.costUsd }
                : {})
            }
          }
          if (acp?.sessionUpdate === 'state_update') {
            let next = state
            // 세션 id 가 아직 없는 초안(init 전)은 첫 채널 상태 갱신의 세션을 채널로 삼는다 — 그래야 그 턴의 끝이 게이트를 푼다.
            const channel = state.sessionId ?? ev.sessionId
            const edge = segmentEdge(ev, channel)
            if (state.agentKind === 'work' && edge) {
              if (edge.phase === 'begin') {
                if (!next.openSegment) next = { ...next, pendingSegment: edge.id }
              } else {
                next = { ...next, pendingSegment: undefined }
                if (next.openSegment && next.openSegment.id === edge.id) {
                  next = {
                    ...next,
                    ...appendAssistantPart(
                      next,
                      responseBoundaryPart({
                        phase: 'end',
                        id: edge.id,
                        outcome: edge.outcome
                      }),
                      next.openSegment.lastAssistantId,
                      next.openSegment.lastAssistantSource
                    ),
                    openSegment: undefined
                  }
                } else if (!next.openSegment) {
                  // ΔV3(R2): 불러온 대화에 시작 조각만 있는 구간도 같은 id 의 끝으로 닫는다.
                  const tail = openBoundaryTail(next.messages, edge.id)
                  if (tail !== undefined)
                    next = {
                      ...next,
                      ...appendAssistantPart(
                        next,
                        responseBoundaryPart({ phase: 'end', id: edge.id, outcome: edge.outcome }),
                        tail
                      )
                    }
                }
              }
            }
            const fg = foregroundChange(ev, channel)
            if (fg === 'begin') {
              if (!sendOutstanding(next)) {
                const first = next.turnInputKeys.length
                  ? messageOrderFor(next).messagePosition(next.turnInputKeys[0])
                  : -1
                next = {
                  ...next,
                  agentKindLocked: true,
                  sendCount: next.sendCount + 1,
                  openCodeTodoTurnStartIndex: first < 0 ? next.messages.length : first,
                  inflight: true,
                  turnProviderKey: next.providerKey,
                  turnStartedAt: Date.now(),
                  worktreePrepareStep: null,
                  error: undefined,
                  retry: undefined
                }
              } else if (awaitsRunning(next.sendStage)) {
                // 이 창이 보낸 입력의 응답이 시작됐다 — 보낸 순간 세운 시작 시각과 앵커를 그대로 쓴다.
                next = {
                  ...next,
                  inflight: true,
                  sendStage: null,
                  worktreePrepareStep: null,
                  retry: undefined
                }
              }
            } else if (fg === 'end') {
              // 중단(cancelled)은 작업 결과물을 만들지 않았으므로 턴 종료 계기가 아니다(0211 D-114).
              const aborted = (acp as { stopReason?: string }).stopReason === 'cancelled'
              next = {
                ...next,
                // 끝은 언제나 앞선 running 의 끝이다 — 보낸 입력이 running 을 기다리는 중이면 앞 응답의 늦은 끝이다.
                ...(awaitsRunning(next.sendStage)
                  ? {}
                  : { ...TURN_END_RESET, ...childApprovalState(next) }),
                turnEndTick: next.turnEndTick + (aborted ? 0 : 1)
              }
            }
            return next
          }
          if (ev.oo?.failure && ev.oo.error) {
            if (!validFailure(state, ev) || state.acknowledgedFailures.has(ev.oo.failure.failureId))
              return state
            const part: SavedFailure = { type: 'error', error: ev.oo.error, failure: ev.oo.failure }
            const acknowledgedFailures = new Map(state.acknowledgedFailures)
            acknowledgedFailures.set(ev.oo.failure.failureId, part)
            const messages = restoreTurnFailures(state.messages, [part])
            return {
              ...state,
              openCodeTodoTurnStartIndex: todoStartAfterFailureReplay(
                state.messages,
                state.openCodeTodoTurnStartIndex,
                messages
              ),
              ...(messages === state.messages
                ? {}
                : writeMessages(state, messages, {
                    kind: 'reset',
                    complete: state.historyComplete
                  })),
              ...(awaitsRunning(state.sendStage) && receiptEndsTurn(state, ev)
                ? { ...TURN_END_RESET, ...childApprovalState(state) }
                : {}),
              acknowledgedFailures
            }
          }
          if (ev.oo?.error) {
            return {
              ...state,
              ...(awaitsRunning(state.sendStage)
                ? { ...TURN_END_RESET, ...childApprovalState(state) }
                : {}),
              error: ev.oo.error
            }
          }
          return state
        }

        // 대기열 등록 — 에이전트가 이 창의 입력을 받았고 그 응답은 아직 시작하지 않았다. 대기 줄 항목은 store 가 넘기지 않는다.
        case 'prompt.queued':
          return sendOutstanding(state) ? { ...state, sendStage: 'taken' } : state

        case 'prompt.cancelled': {
          // 기다리던 보내기의 입력이 모두 회수됐으면 running 은 오지 않는다. 대기 줄 항목만 회수됐으면 진행은 그대로다.
          const recalled = awaitsRunning(state.sendStage) && state.turnInputKeys.length === 0
          const error = ev.oo?.error
          if (!recalled && !error) return state
          return {
            ...state,
            ...(recalled ? { ...TURN_END_RESET, ...childApprovalState(state) } : {}),
            ...(error ? { error } : {})
          }
        }
      }
      return state
    }

    case 'COMMIT_PENDING_TEXT':
      // telemetry 폴백 — 빈 텍스트는 빈 파트를 만들지 않는다.
      if (action.text === '') return state
      return {
        ...state,
        ...appendAssistantPart(state, { type: 'text', text: action.text }, action.messageKey)
      }

    case 'NEW_CHAT':
      // cwd 는 새 세션에서도 동일 (main 의 단일 default). 새 대화 즉시 `@` picker
      // 가 동작하도록 보존 — init 이벤트가 와도 같은 값으로 덮어쓰기만 함.
      // projectId 가 명시되면 새 세션이 해당 프로젝트에 binding 될 준비.
      return {
        ...initialChatState,
        transcriptChanges: newTranscriptChanges(),
        cwd: state.cwd,
        pendingProjectId: action.projectId ?? null,
        projectId: action.projectId ?? null
      }

    case 'SET_CWD':
      // **루트는 작업 경로도 될 수 없다** (D-019). cwd 는 `writeRoots[0]` 이라 루트면 0075
      // 가드가 판정할 바깥이 아예 없어진다 — 참조 경로보다 오히려 직접적이다.
      if (isFilesystemRoot(action.cwd)) return { ...state, extraDirRejection: 'root' }
      if (state.cwd && directoryIdentity(state.cwd) === directoryIdentity(action.cwd))
        return {
          ...state,
          extraDirRejection: null,
          ...(action.projectId !== undefined ? { pendingProjectId: action.projectId } : {})
        }
      // 작업 경로가 바뀌면 그 밑으로 들어온 참조 경로는 의미가 달라진다 — 같이 비운다.
      // 유예된 기준 브랜치도 같다: 다른 저장소의 브랜치 이름이 그대로 살아남으면 안 된다.
      return {
        ...state,
        cwd: action.cwd,
        ...(action.projectId !== undefined ? { pendingProjectId: action.projectId } : {}),
        extraDirs: [],
        extraDirRejection: null,
        // 새 경로에서 Git 컨트롤이 숨겨져도 이전 격리 선택이 전송에 남지 않게 한다.
        worktreeIsolation: state.cwd === action.cwd && state.worktreeIsolation,
        worktreeBaseRef: null,
        // 저장소가 바뀌면 **패치도 함께 버린다** — 다른 저장소의 본문이 같은 상대 경로로
        // 보이면 사용자는 틀린 diff 를 옳은 것으로 읽는다(0211 ΔV4 §10 EP-34 ②).
        ...resetGitReview(state)
      }

    case 'SET_WORKTREE_ISOLATION':
      // 격리를 끄면 유예된 기준 브랜치도 의미를 잃는다 — 남겨 두면 다음에 켤 때 사용자가
      // 고른 적 없는 브랜치가 base 로 살아난다.
      return {
        ...state,
        worktreeIsolation: action.enabled,
        worktreeBaseRef: action.enabled ? state.worktreeBaseRef : null
      }

    case 'SET_WORKTREE_BASE_REF':
      return { ...state, worktreeBaseRef: action.branch }

    case 'SYNC_SESSION_EXTRA_DIRS': {
      if (
        state.sessionId !== action.sessionId ||
        !sessionContextPolicy(state.agentKind, state.backend).allowDirectoryUpdates
      )
        return state
      const extraDirs = [...new Set([...state.extraDirs, ...action.extraDirs])]
      return { ...state, extraDirs, extraDirRejection: null }
    }

    case 'ADD_EXTRA_DIR':
      // **루트는 거부하고 사유를 남긴다** (D-019·D-020). 가드 루트로 오르면 0075 격리가
      // 판정할 바깥이 없어지므로 스키마·가드·세션행 3지점이 뒤에서 또 자르지만, 여기서
      // 막지 않으면 칩은 붙고 전송만 `schema_validation_error` 로 죽어 원인이 안 보인다.
      if (isFilesystemRoot(action.dir)) return { ...state, extraDirRejection: 'root' }
      // Work는 직접 선택한 cwd도 컨텍스트에 남긴다. Code의 기존 cwd 제외 정책은 유지한다.
      if (
        sessionContextPolicy(state.agentKind, state.backend).directoryIdentity === 'windows'
          ? state.extraDirs.some((dir) => directoryIdentity(dir) === directoryIdentity(action.dir))
          : state.extraDirs.includes(action.dir) || action.dir === state.cwd
      )
        return state
      return {
        ...state,
        extraDirs: [...state.extraDirs, action.dir],
        extraDirRejection: null
      }

    case 'REMOVE_EXTRA_DIR':
      if (!state.extraDirs.includes(action.dir)) return state
      return {
        ...state,
        extraDirs: state.extraDirs.filter((dir) => dir !== action.dir),
        extraDirRejection: null
      }

    case 'CANCEL_CHAT':
      // main 요청은 broker abort 와 함께 비우되 SDK signal 로 계속 살아 있는 child 요청은 남긴다.
      // listening 도 즉시 내린다(0143) — main의 다음 activity snapshot이 곧 따라오지만, 중단 버튼의
      // 시각 피드백은 낙관적으로 즉각 반영한다.
      return {
        ...state,
        ...TURN_END_RESET,
        sendStage: 'stopped',
        error: undefined,
        activity: { ...state.activity, transport: 'idle' },
        listenStartedAt: null,
        ...childApprovalState(state)
      }

    // 세션 id 전의 멈춤 — 에이전트에 닿지 않으므로 표시만 끈다. 보내기는 단계로 남아 세션 id 가 오거나 실패할 때까지 이어진다.
    case 'HIDE_PROGRESS':
      return {
        ...state,
        inflight: false,
        sendStage: state.inflight && !awaitsRunning(state.sendStage) ? 'taken' : state.sendStage
      }

    case 'HOST_LOST': {
      // 보내는 중 메시지도 보내기 진행이다(0360 R7) — 입력은 store 가 거절처럼 되돌린 뒤 여기서 오류로 닫는다.
      const busy =
        state.inflight ||
        state.activity.transport !== 'idle' ||
        state.messages.some((message) => message.pending === true)
      if (!busy) {
        return state.activity === IDLE_ACTIVITY ? state : { ...state, activity: IDLE_ACTIVITY }
      }
      return {
        ...state,
        ...TURN_END_RESET,
        error: action.error,
        activity: IDLE_ACTIVITY,
        listenStartedAt: null,
        pendingAsks: [],
        pendingPlanReview: null,
        pendingToolApprovals: [],
        pendingRequestOrder: []
      }
    }

    case 'CLEAR_ERROR':
      return { ...state, error: undefined }

    // 사이드바 클릭 또는 부팅 시 자동 복원으로 비동기 load 가 시작된 시점. sessionId
    // 와 title 을 낙관적으로 세팅해 사이드바 selected 강조 + 헤더 제목을 메시지 도착
    // 전에도 즉시 표시한다. title 이 null 인 경우는 부팅 자동 복원 (사이드바 메타가
    // 아직 도착 안 한 시점) 뿐 — IPC 응답의 LoadedSession.title 로 reconcile.
    case 'START_LOAD_SESSION':
      return {
        ...initialChatState,
        transcriptChanges: newTranscriptChanges(),
        cwd: state.cwd,
        sessionId: action.sessionId,
        title: action.title,
        loadingSession: true
      }

    // 사이드바에서 과거 대화를 선택했을 때 IPC 응답 (LoadedSession) 으로 state 를 통째로 교체.
    // cwd 는 세션 영속값이 있으면 우선하고, 레거시 세션은 현재 baseline 을 보존한다.
    case 'RESOLVE_HISTORY_BODY': {
      const index = messageOrderFor(state).messagePosition(action.ref.message)
      const owner = state.messages[index]
      if (!owner || owner.deferredBody !== action.ref) return state
      const messages = state.messages.slice()
      messages[index] = fromLoadedMessage({
        ...owner,
        deferredBody: undefined,
        parts: action.parts
      })
      const merged = mergeHeldParts(
        state,
        restoreTurnFailures(messages, state.acknowledgedFailures.values())
      )
      const change = writeMessages(state, merged.messages, {
        kind: 'reset',
        complete: state.historyComplete
      })
      const held =
        state.historyComplete && !merged.messages.some((message) => message.deferredBody)
          ? finishHeldParts(merged, action.diagnostic)
          : merged
      return { ...state, ...change, ...held }
    }
    case 'PREPEND_HISTORY': {
      const order = messageOrderFor(state)
      const page: LoadedMessage[] = []
      const seen = new Set<string>()
      for (const message of action.messages) {
        if (seen.has(message.id)) continue
        seen.add(message.id)
        page.push(message)
      }
      const overlappingFailures: SavedFailure[] = []
      const overlap = page.findIndex((message) => order.messagePosition(message.id) >= 0)
      if (overlap >= 0) {
        for (let index = overlap; index < page.length; index++) {
          if (order.messagePosition(page[index].id) !== index - overlap) {
            action.diagnostic?.('prependRejected', 1)
            return state
          }
          const message = page[index]
          if (message.role === 'assistant') {
            for (const part of message.parts) {
              if (part.type === 'error' && part.failure?.assistantMessageKey === message.id)
                overlappingFailures.push({ ...part, failure: part.failure })
            }
          }
        }
        page.length = overlap
      }

      let next = state
      if (page.length > 0) {
        const first = state.messages[0]
        const last = page[page.length - 1]
        const change: TranscriptChange =
          !first || isTurnStart(last, first)
            ? { kind: 'prepend', ids: page.map(({ id }) => id) }
            : { kind: 'reset', complete: false }
        const merged = mergeHeldParts(
          state,
          [...page.map(fromLoadedMessage), ...state.messages],
          page.length,
          (toolRunId) => messageOrderFor(state, true).noticeOwner(toolRunId) !== undefined
        )
        const messages = restoreTurnFailures(merged.messages, state.acknowledgedFailures.values())
        next = {
          ...state,
          ...merged,
          ...writeMessages(
            { ...state, ...merged },
            messages,
            messages === merged.messages
              ? change
              : { kind: 'reset', complete: state.historyComplete }
          ),
          openCodeTodoTurnStartIndex: todoStartAfterFailureReplay(
            merged.messages,
            state.openCodeTodoTurnStartIndex + page.length,
            messages
          )
        }
      }
      if (overlappingFailures.length) {
        const messages = restoreTurnFailures(next.messages, overlappingFailures)
        if (messages !== next.messages)
          next = {
            ...next,
            ...writeMessages(next, messages, { kind: 'reset', complete: next.historyComplete })
          }
      }
      if (!action.reachedStart) return next
      if (next.historyComplete && next.heldPatches.size === 0 && next.heldOutputs.size === 0)
        return next
      if (next.messages.some((message) => message.deferredBody))
        return { ...next, historyComplete: true }
      return { ...next, ...finishHeldParts(next, action.diagnostic), historyComplete: true }
    }

    case 'LOAD_SESSION': {
      const agentKind = readLegacyAgentKind(action.session.agentKind)
      const sameSession = state.sessionId === action.session.id
      const complete = action.complete ?? true
      const acknowledgedFailures = sameSession
        ? state.acknowledgedFailures
        : initialChatState.acknowledgedFailures
      const { messages, ...held } = mergeHeldParts(
        sameSession ? state : emptyHeldParts(),
        restoreTurnFailures(
          action.session.messages.map(fromLoadedMessage),
          acknowledgedFailures.values()
        )
      )
      const remaining =
        complete && !messages.some((message) => message.deferredBody)
          ? finishHeldParts(held, action.diagnostic)
          : held
      const transcriptChanges = recordChange(
        state.sessionId === action.session.id ? state.transcriptChanges : newTranscriptChanges(),
        { kind: 'reset', complete }
      )
      messageOrderFor({ messages, transcriptChanges }, true)
      const activity = action.session.activity
      const preserveNewerLiveActivity =
        state.sessionId === action.session.id && state.activity.revision > (activity?.revision ?? 0)
      if (action.preserveLocalState && state.sessionId === action.session.id) {
        // Reopening an idle cached conversation refreshes its archive without resetting local UI.
        return {
          ...state,
          messages,
          publishedUserCount: action.session.userMessageCount,
          historyComplete: complete,
          transcriptChanges,
          ...remaining,
          backend: action.session.backend,
          agentKind,
          agentKindLocked: true,
          ...(state.backend !== action.session.backend
            ? {
                providerKey: action.session.providerKey ?? null,
                modelFamily: action.session.modelFamily ?? null,
                modelAlias: null,
                modelResolved: null,
                harnessAgent: undefined,
                modelVariant: undefined
              }
            : {}),
          loadingSession: false,
          title: action.session.title,
          projectId: action.session.projectId ?? null,
          cwd: action.session.cwd ?? state.cwd,
          extraDirs: action.session.extraDirs ?? state.extraDirs,
          worktree: action.session.worktree ?? state.worktree,
          ...(action.session.lastTelemetry
            ? {
                lastTelemetry: action.session.lastTelemetry,
                lastTelemetryProviderKey: action.session.providerKey ?? null
              }
            : {}),
          ...(action.session.costUsd != null ? { sessionCostUsd: action.session.costUsd } : {})
        }
      }
      return {
        ...initialChatState,
        acknowledgedFailures,
        openCodeTodoCollapsed:
          state.sessionId === action.session.id ? state.openCodeTodoCollapsed : false,
        openCodeTodoTurnStartIndex: messages.length,
        agentKind,
        permissionMode: coercePermissionMode(
          DEFAULT_PERMISSION_MODE,
          { alias: '', model: action.session.modelFamily ?? null },
          agentKind
        ),
        agentKindLocked: true,
        ...(action.session.backend === 'opencode' && state.sessionId === action.session.id
          ? {
              selectedSubagentTaskId: state.selectedSubagentTaskId,
              selectedProcessToolId: state.selectedProcessToolId
            }
          : {}),
        cwd: action.session.cwd ?? state.cwd,
        extraDirs: action.session.extraDirs ?? [],
        // 0211 — 재시작 뒤에도 이름이 원본으로 복원되는 자리(§10 EP-06 둘째 지점).
        worktree: action.session.worktree ?? null,
        sessionId: action.session.id,
        projectId: action.session.projectId ?? null,
        backend: action.session.backend,
        title: action.session.title,
        ...(!preserveNewerLiveActivity && activity?.sessionSchedules !== undefined
          ? { sessionSchedules: activity.sessionSchedules }
          : state.sessionId === action.session.id && state.sessionSchedules !== undefined
            ? { sessionSchedules: state.sessionSchedules }
            : {}),
        ...(!preserveNewerLiveActivity && activity?.pendingSessionWakeup !== undefined
          ? { pendingSessionWakeup: activity.pendingSessionWakeup }
          : state.sessionId === action.session.id && state.pendingSessionWakeup !== undefined
            ? { pendingSessionWakeup: state.pendingSessionWakeup }
            : {}),
        providerKey: action.session.providerKey ?? null,
        modelFamily: action.session.modelFamily ?? null,
        messages,
        publishedUserCount: action.session.userMessageCount,
        historyComplete: complete,
        transcriptChanges,
        ...remaining,
        ...(preserveNewerLiveActivity
          ? {
              activity: state.activity,
              inflight: state.inflight,
              sendStage: state.sendStage,
              listenStartedAt: state.listenStartedAt
            }
          : activity
            ? {
                activity: activityOf(activity),
                // **hydrate 만 스냅샷으로 inflight 를 세운다** — 세션 전환·재접속 시점에는 로컬
                // 진실(BEGIN_TURN 이력)이 없기 때문(G-4 초기 동기화). 라이브 스냅샷은 건드리지 않는다.
                inflight: activity.foreground !== 'idle',
                sendStage: activity.foreground === 'preparing' ? 'taken' : null,
                listenStartedAt: activity.transport === 'listening' ? Date.now() : null
              }
            : {}),
        // 컨텍스트 도넛/패널을 세션 수명 동안 유지 — turn_usage 최신 행에서 복원.
        // 0186 — 복원된 telemetry 의 provider 는 세션의 provider_key 다(그 행을 쓴 세션이므로).
        ...(action.session.lastTelemetry
          ? {
              lastTelemetry: action.session.lastTelemetry,
              lastTelemetryProviderKey: action.session.providerKey ?? null
            }
          : {}),
        // 세션 비용 시드(0122 r2) — turn_usage 세션 SUM. 이후 라이브 턴 telemetry 가 누산.
        ...(action.session.costUsd != null ? { sessionCostUsd: action.session.costUsd } : {}),
        // 0064 continuity — 파생 세션의 출처 배너 복원(fork/handoff 마커 + 부모 제목).
        ...(action.session.lineage
          ? action.session.lineage.relation === 'fork'
            ? {
                forkFrom: action.session.lineage.parentSessionId,
                lineageParentTitle: action.session.lineage.parentTitle
              }
            : {
                handoffFrom: action.session.lineage.parentSessionId,
                lineageParentTitle: action.session.lineage.parentTitle
              }
          : {})
      }
    }

    // 이 엔트리의 세션 제목 갱신. store 가 sessionId 키로 라우팅하므로 보통 일치하지만,
    // 새-채팅 엔트리(sessionId null) 등 불일치 시 no-op 가드.
    case 'RENAME_SESSION':
      if (state.sessionId !== action.sessionId) return state
      return { ...state, title: action.title }

    case 'RESOLVE_ASK':
      return {
        ...state,
        pendingAsks: state.pendingAsks.filter((a) => a.requestId !== action.requestId),
        pendingRequestOrder: state.pendingRequestOrder.filter(
          (request) => request.kind !== 'ask_question' || request.requestId !== action.requestId
        )
      }

    case 'SET_OPENCODE_TODO_COLLAPSED':
      return state.backend === 'opencode'
        ? { ...state, openCodeTodoCollapsed: action.collapsed }
        : state

    case 'SET_PERMISSION_MODE':
      return {
        ...state,
        permissionMode: coercePermissionMode(
          action.mode,
          {
            alias: state.modelAlias ?? '',
            model: state.modelFamily,
            resolvedModel: state.modelResolved
          },
          state.agentKind
        ),
        permissionModeError: false,
        permissionModeExplicit: true
      }

    case 'APPLY_PERMISSION_MODE':
      return { ...state, permissionMode: action.mode, permissionModeError: false }

    case 'SET_PERMISSION_MODE_ERROR':
      return { ...state, permissionModeError: action.failed }

    case 'SET_MODEL': {
      if (state.loadingSession) return state
      if (
        (state.sessionId || state.agentKindLocked) &&
        state.backend &&
        action.adapter &&
        action.adapter !== state.backend
      ) {
        return state
      }
      const backend = isBackend(action.adapter) ? action.adapter : state.backend
      const kind =
        backend && !supportsAgentKind(backend, state.agentKind) ? 'code' : state.agentKind
      const selectionChanged =
        action.providerKey !== state.providerKey || action.modelFamily !== state.modelFamily
      // 지원하지 않는 권한 모드는 모델과 함께 내려앉는다(0215 D-010) — haiku 는 SDK 'auto' 를
      // 받지 못한다. 규칙은 `shared/permission-mode.ts` 하나가 갖고 여기가 상태 정본이다.
      return {
        ...state,
        backend,
        harnessExplicitlySelected:
          state.harnessExplicitlySelected || action.explicitHarness === true,
        agentKind: kind,
        harnessAgent: backend !== state.backend ? undefined : state.harnessAgent,
        modelVariant: selectionChanged ? undefined : state.modelVariant,
        providerKey: action.providerKey,
        modelFamily: action.modelFamily,
        modelAlias: action.modelAlias,
        modelResolved: action.modelResolved ?? null,
        effort: selectionChanged ? defaultEffortForModel(action.modelFamily) : state.effort,
        permissionMode: coercePermissionMode(
          backend && HARNESS_CAPABILITIES[backend].permissionModes && !state.permissionModeExplicit
            ? DEFAULT_PERMISSION_MODE
            : state.permissionMode,
          {
            alias: action.modelAlias ?? '',
            model: action.modelFamily,
            resolvedModel: action.modelResolved
          },
          kind
        ),
        permissionModeError: false
      }
    }

    case 'SET_EFFORT':
      return { ...state, effort: action.effort }

    case 'SET_HARNESS_OPTIONS':
      return {
        ...state,
        ...(action.agent !== undefined ? { harnessAgent: action.agent } : {}),
        ...(action.variant !== undefined ? { modelVariant: action.variant } : {})
      }

    case 'RESOLVE_PLAN':
      // 액션 게이트를 닫고 코멘트를 비운다(승인/수정/거부 후 코멘트 소비 완료) — planContent/
      // 계획 타일 활성 상태는 유지(검토 후 읽기전용 표시).
      return {
        ...state,
        pendingPlanReview: null,
        planComments: [],
        activePlanCommentId: null
      }

    case 'ADD_PLAN_COMMENT':
      // 작성 직후 편집 팝오버를 자동으로 열지 않는다(작성 팝오버만 닫힘) — activeId 는 null 유지.
      return {
        ...state,
        planComments: [...state.planComments, action.comment],
        activePlanCommentId: null
      }

    case 'UPDATE_PLAN_COMMENT':
      return {
        ...state,
        planComments: state.planComments.map((c) =>
          c.id === action.id ? { ...c, body: action.body } : c
        )
      }

    case 'REMOVE_PLAN_COMMENT':
      return {
        ...state,
        planComments: state.planComments.filter((c) => c.id !== action.id),
        activePlanCommentId:
          state.activePlanCommentId === action.id ? null : state.activePlanCommentId
      }

    case 'SET_ACTIVE_PLAN_COMMENT':
      return { ...state, activePlanCommentId: action.id }

    case 'RESOLVE_TOOL_APPROVAL':
      // 위험 도구 승인 카드 응답 후 해당 approvalId 만 큐에서 제거(나머지 동시 요청은 유지).
      return {
        ...state,
        pendingToolApprovals: state.pendingToolApprovals.filter(
          (a) => a.approvalId !== action.approvalId
        ),
        pendingRequestOrder: state.pendingRequestOrder.filter(
          (request) => request.kind !== 'tool_approval' || request.requestId !== action.approvalId
        )
      }

    case 'RENAME_RIGHT_PANEL_TILE': {
      const label = action.label.trim()
      const nextLabels = { ...state.rightPanelTileLabels }
      if (label) nextLabels[action.id] = label
      else delete nextLabels[action.id]
      return { ...state, rightPanelTileLabels: nextLabels }
    }

    case 'SET_GIT_STATUS':
      return { ...state, gitStatus: action.snapshot }

    case 'RECEIVE_GIT_PATCH':
      // 늦게 도착한 패치는 버린다 — 세션을 옮긴 뒤 도착한 이전 저장소의 본문이 새 화면에
      // 닿으면 사용자는 **틀린 diff 를 옳은 것으로 읽는다**(0211 ΔV4 §10 EP-34).
      if (
        !isCurrentGitRequest(state.gitSnapshotRequest, action.request) ||
        diffComparisonKey(state.gitSnapshot.comparison) !== diffComparisonKey(action.comparison)
      ) {
        return state
      }
      // 재anchor 는 **패치 도착 시점**이다(0211 ΔV4 D-093) — 본문이 있는 유일한 순간이고,
      // 파일마다 자기 줄만 본다: A 의 anchor 를 B 의 본문에 맞추면 요구사항이 엉뚱한 줄에 붙는다.
      // 줄을 못 찾아도 항목은 남는다(`located:false`) — 위치를 잃은 것과 요구가 없어진 것은 다르다.
      return {
        ...state,
        gitSnapshot: {
          ...state.gitSnapshot,
          patch: action.patch,
          patchCache: writeGitPatchCache(
            state.gitSnapshot.patchCache ?? [],
            action.comparison,
            action.patch
          ),
          error: state.gitSnapshot.error === 'patch' ? null : state.gitSnapshot.error
        },
        ...reanchoredRequirements(state, action.patch)
      }

    case 'SET_DIFF_COMPARISON': {
      if (diffComparisonKey(state.gitSnapshot.comparison) === diffComparisonKey(action.comparison))
        return state
      const cached = readGitPatchCache(state.gitSnapshot.patchCache ?? [], action.comparison)
      const next = {
        ...state,
        gitSnapshot: {
          ...state.gitSnapshot,
          comparison: action.comparison,
          patch: cached.patch,
          patchCache: cached.cache,
          error: state.gitSnapshot.error === 'summary' ? ('summary' as const) : null
        },
        activeDiffRequirementId: null,
        diffRequirementDraft: null
      }
      return { ...next, ...(cached.patch ? reanchoredRequirements(next, cached.patch) : {}) }
    }

    case 'SELECT_DIFF_REQUIREMENT': {
      if (action.id === null) return { ...state, activeDiffRequirementId: null }
      const item = state.diffRequirements.find((candidate) => candidate.id === action.id)
      if (!item) return state
      const comparison: DiffComparison = item.commitSha
        ? { kind: 'commit', sha: item.commitSha }
        : ALL_CHANGES
      const next = chatReducer(state, { type: 'SET_DIFF_COMPARISON', comparison })
      const expandedFiles = next.gitSnapshot.expandedFiles
      return {
        ...next,
        activeDiffRequirementId: item.id,
        diffRequirementSelectionVersion: state.diffRequirementSelectionVersion + 1,
        gitSnapshot: {
          ...next.gitSnapshot,
          expandedFiles: expandedFiles.includes(item.anchor.filePath)
            ? expandedFiles
            : [...expandedFiles, item.anchor.filePath]
        }
      }
    }

    case 'REFRESH_GIT_SNAPSHOT':
      return { ...state, gitRefreshTick: state.gitRefreshTick + 1 }

    case 'FAIL_GIT_SNAPSHOT_QUERY':
      if (
        !isCurrentGitRequest(state.gitSnapshotRequest, action.request) ||
        (action.comparison &&
          diffComparisonKey(action.comparison) !== diffComparisonKey(state.gitSnapshot.comparison))
      )
        return state
      return { ...state, gitSnapshot: { ...state.gitSnapshot, error: action.source } }

    case 'TOGGLE_DIFF_FILE_EXPANDED': {
      const expanded = state.gitSnapshot.expandedFiles
      return {
        ...state,
        gitSnapshot: {
          ...state.gitSnapshot,
          expandedFiles: expanded.includes(action.path)
            ? expanded.filter((path) => path !== action.path)
            : [...expanded, action.path]
        }
      }
    }

    // 0211 ΔV5 D-105 — 방향이 ΔV4 와 반대다. **펼치기가 채우고 접기가 비운다.**
    case 'SET_ALL_DIFF_FILES_EXPANDED':
      return {
        ...state,
        gitSnapshot: {
          ...state.gitSnapshot,
          expandedFiles: action.expanded ? [...action.paths] : []
        }
      }

    case 'SET_DIFF_SIDEBAR_VISIBLE':
      return {
        ...state,
        gitSnapshot: { ...state.gitSnapshot, sidebarVisible: action.visible }
      }

    // 0211 ΔV6 D-114 · §10 EP-48 ① — 닫은 시점의 tick 을 적는다. 다음 `session.state`(idle) 가
    // tick 을 올리면 값이 달라져 노출 판정이 스스로 풀린다(별도 해제 액션이 없다).
    case 'CLOSE_GIT_ROW':
      return { ...state, gitRowClosedAtTick: state.turnEndTick }

    case 'SET_DIFF_VIEW_OPTION':
      return {
        ...state,
        gitSnapshot: {
          ...state.gitSnapshot,
          view: { ...state.gitSnapshot.view, ...action.patch }
        }
      }

    case 'BEGIN_GIT_SNAPSHOT_QUERY':
      if (isCurrentGitRequest(state.gitSnapshotRequest, action.request)) return state
      return {
        ...state,
        gitSnapshot: {
          ...state.gitSnapshot,
          summary:
            state.gitSnapshotRequest?.key === action.request.key ? state.gitSnapshot.summary : null,
          patch: null,
          patchCache: [],
          error: null
        },
        diffRequirementDraft: null,
        gitSnapshotRequest: action.request
      }

    case 'RECEIVE_GIT_SNAPSHOT_SUMMARY': {
      if (!isCurrentGitRequest(state.gitSnapshotRequest, action.request)) {
        return state
      }
      // 세대 시작 때 낡은 패치는 비웠다. 먼저 도착한 같은 세대·범위의 패치는 유지한다.
      const comparison = reconcileComparison(state.gitSnapshot.comparison, action.summary)
      const changed =
        diffComparisonKey(comparison) !== diffComparisonKey(state.gitSnapshot.comparison)
      return {
        ...state,
        ...(changed ? { diffRequirementDraft: null, activeDiffRequirementId: null } : {}),
        gitSnapshot: {
          ...state.gitSnapshot,
          summary: action.summary,
          error: state.gitSnapshot.error === 'summary' ? null : state.gitSnapshot.error,
          patch: changed ? null : state.gitSnapshot.patch,
          comparison
        }
      }
    }

    case 'ADD_DIFF_REQUIREMENT':
      return {
        ...state,
        diffRequirements: [...state.diffRequirements, action.item],
        activeDiffRequirementId: action.item.id,
        diffRequirementSelectionVersion: state.diffRequirementSelectionVersion + 1,
        diffRequirementsRevision: state.diffRequirementsRevision + 1,
        diffRequirementDraft: null
      }

    case 'REMOVE_DIFF_REQUIREMENT': {
      const next = state.diffRequirements.filter((item) => item.id !== action.id)
      if (next.length === state.diffRequirements.length) return state
      return {
        ...state,
        diffRequirements: next,
        activeDiffRequirementId:
          state.activeDiffRequirementId === action.id ? null : state.activeDiffRequirementId,
        diffRequirementsRevision: state.diffRequirementsRevision + 1
      }
    }

    case 'SET_DIFF_REQUIREMENT_DRAFT':
      if (diffRequirementDraftsEqual(state.diffRequirementDraft, action.draft)) return state
      return {
        ...state,
        diffRequirementDraft: action.draft,
        activeDiffRequirementId: action.draft ? null : state.activeDiffRequirementId,
        diffRequirementsRevision: state.diffRequirementsRevision + 1
      }

    case 'CLEAR_DIFF_REQUIREMENTS_IF_UNCHANGED': {
      if (state.sessionId !== action.sessionId) return state
      if (state.diffRequirementsRevision !== action.revision) return state
      const currentIds = state.diffRequirements.map((item) => item.id)
      if (
        currentIds.length !== action.ids.length ||
        currentIds.some((id, index) => id !== action.ids[index])
      ) {
        return state
      }
      if (currentIds.length === 0) return state
      return {
        ...state,
        diffRequirements: [],
        diffRequirementsRevision: state.diffRequirementsRevision + 1,
        activeDiffRequirementId: null
      }
    }

    case 'SELECT_TASK':
      // 목록/상세 어느 쪽이든 타일을 실제로 보고 있다 — 미확인 완료 표시를 해제한다.
      return { ...state, selectedTaskKey: action.key, unseenSettledTaskKeys: [] }

    case 'OPEN_TASK':
      return {
        ...state,
        selectedTaskKey: action.key,
        unseenSettledTaskKeys: []
      }

    // 백그라운드 작업 타일의 선택 — `selectedTaskKey` 를 건드리지 않는다(EP-12).
    case 'SELECT_SUBAGENT_TASK':
      return { ...state, selectedSubagentTaskId: action.toolRunId }

    case 'OPEN_SUBAGENT_TASK':
      return {
        ...state,
        selectedSubagentTaskId: action.toolRunId
      }

    case 'SELECT_PROCESS_TOOL':
      return rightPanelTarget('process', state.agentKind, state.backend)
        ? { ...state, selectedProcessToolId: action.toolRunId }
        : state

    case 'OPEN_PROCESS_TOOL':
      return rightPanelTarget('process', state.agentKind, state.backend)
        ? {
            ...state,
            selectedProcessToolId: action.toolRunId
          }
        : state

    case 'TASK_STOP_REQUESTED': {
      if (state.stoppingTaskIds.includes(action.toolUseId)) return state
      const taskStopErrors = { ...state.taskStopErrors }
      delete taskStopErrors[backgroundTaskKey(action.toolUseId)]
      return {
        ...state,
        stoppingTaskIds: [...state.stoppingTaskIds, action.toolUseId],
        taskStopErrors
      }
    }

    // SDK task_updated 델타(0212 AR-03) — **누락 = 무변경**이다. 두 축을 각각 병합한다.
    case 'SUBAGENT_RUN_STATE': {
      const { toolUseId } = action
      const pausedTaskIds =
        action.runState === 'paused'
          ? withId(state.pausedTaskIds, toolUseId)
          : action.runState === 'running'
            ? withoutId(state.pausedTaskIds, toolUseId)
            : state.pausedTaskIds
      // `false` = foreground 복귀(전환 버튼이 다시 의미를 갖는다). `undefined` = 누락 = 무변경.
      const backgroundedTaskIds =
        action.isBackgrounded === true
          ? withId(state.backgroundedTaskIds, toolUseId)
          : action.isBackgrounded === false
            ? withoutId(state.backgroundedTaskIds, toolUseId)
            : state.backgroundedTaskIds
      if (
        pausedTaskIds === state.pausedTaskIds &&
        backgroundedTaskIds === state.backgroundedTaskIds
      )
        return state
      return { ...state, pausedTaskIds, backgroundedTaskIds }
    }

    // 전환 요청 낙관 표식(0212 SD-04) — 버튼을 즉시 감춰 중복 클릭을 막는다. 확정은 SDK 가
    // 즉시 주는 boolean 이고, 실패면 아래에서 표식을 되돌린다.
    case 'TASK_BACKGROUND_REQUESTED': {
      if (state.backgroundingTaskIds.includes(action.toolUseId)) return state
      const taskStopErrors = { ...state.taskStopErrors }
      delete taskStopErrors[backgroundTaskKey(action.toolUseId)]
      return {
        ...state,
        backgroundingTaskIds: [...state.backgroundingTaskIds, action.toolUseId],
        taskStopErrors
      }
    }

    // 실패는 삼키지 않는다(§10 EP-14) — 표식을 되돌려 버튼을 되살리고 사유를 같은 행에 낸다.
    // 그러지 않으면 클릭이 "아무 일도 안 일어남" 으로 보인다.
    case 'TASK_BACKGROUND_FAILED':
      return {
        ...state,
        backgroundingTaskIds: state.backgroundingTaskIds.filter((id) => id !== action.toolUseId),
        taskStopErrors: {
          ...state.taskStopErrors,
          [backgroundTaskKey(action.toolUseId)]: {
            messageKey: 'chat.taskTile.backgroundFailed',
            ...(action.detail ? { detail: action.detail } : {})
          }
        }
      }

    case 'TASK_STOP_FAILED':
      return {
        ...state,
        stoppingTaskIds: state.stoppingTaskIds.filter((id) => id !== action.toolUseId),
        taskStopErrors: {
          ...state.taskStopErrors,
          [backgroundTaskKey(action.toolUseId)]: {
            messageKey: 'chat.taskTile.stopFailed',
            ...(action.detail ? { detail: action.detail } : {})
          }
        }
      }

    case 'ACKNOWLEDGE_SETTLED_TASKS':
      return state.unseenSettledTaskKeys.length === 0
        ? state
        : { ...state, unseenSettledTaskKeys: [] }
  }
}

// TaskXXX 결과가 "완료" 전이를 담고 있으면 미확인 배지 키를 더한다(0204 D-004).
//
// `structuredOutput` 은 TaskXXX 와 `Edit` 에만 실리므로(0204 §10 EP-01 · 0228 D-008) 그 유무가
// 값싼 게이트다 — 그 밖의 도구 결과에서는 tool_call 역탐색조차 하지 않고, 편집 결과는 바로 뒤
// 이름 검사에서 걸러진다. TaskList/TaskGet 은 보정(reconcile)이지 전이가 아니므로 배지를 켜지
// 않는다: 전이의 권위는 TaskUpdate 의 statusChange 다.
function markCompletedAgentTask(
  state: ChatState,
  ev: { toolRunId: string; isError: boolean; structuredOutput?: unknown }
): string[] {
  if (ev.structuredOutput === undefined || ev.isError) return state.unseenSettledTaskKeys
  const order = messageOrderFor(state, true)
  const owner = order.toolCallOwner(ev.toolRunId)
  const message = owner === undefined ? undefined : state.messages[order.messagePosition(owner)]
  const call = message?.parts.findLast(
    (part): part is Extract<AppMessagePart, { type: 'tool_call' }> =>
      part.type === 'tool_call' && part.toolRunId === ev.toolRunId
  )
  if (!call || call.toolName !== 'TaskUpdate') return state.unseenSettledTaskKeys
  const observation = readTaskToolObservation({
    toolName: call.toolName,
    args: call.args,
    structuredOutput: ev.structuredOutput,
    isError: false
  })
  if (!observation || observation.kind !== 'upserted') return state.unseenSettledTaskKeys
  if (observation.patch.status !== 'completed') return state.unseenSettledTaskKeys
  const key = agentTaskKey(observation.id)
  return state.unseenSettledTaskKeys.includes(key)
    ? state.unseenSettledTaskKeys
    : [...state.unseenSettledTaskKeys, key]
}

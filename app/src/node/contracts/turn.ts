import type { AttachmentView } from '../../shared/ipc'
import type { AgentKind } from '../../shared/agent-kind'
import type { ResolvedHarnessSettings } from '../../agent/adapters/common/harness-config'
import type { LineageRelation } from '../infra/db/types'
import type { GovernedLiveTurn, RuntimeTitleAdapter } from './ports'

export type AbortContinuation = 'reception' | 'send-now'

export interface TurnContext<W = unknown> {
  /** 사용자 중단 핸들러 또는 coordinator가 renderer 종료 신호를 전달했음. 턴마다 초기화. */
  abortAcknowledged?: boolean
  agentKind: AgentKind
  controller: AbortController
  // 응답 중단 뒤 이어갈 경로. 새 child에는 상속하지 않는다.
  abortContinuation?: AbortContinuation
  owner: W
  live: GovernedLiveTurn | null
  titleAdapter: RuntimeTitleAdapter
  titleSettings?: ResolvedHarnessSettings
  titleEnv?: Record<string, string>
  titleModel?: string
  providerKey: string | null
  /** Exact model resolved for the input consumed by this turn. */
  modelFamily?: string
  pendingUserText: string | null
  firstUserText: string
  pendingAttachmentViews: AttachmentView[]
  dbSessionId: string | null
  pendingProjectId: string | null
  isNewSession: boolean
  // 세션 출생 시 확정된 Git diff 기준. resume/continuation은 재계산하지 않는다.
  sessionBaseline: string | null
  // 그 기준 커밋이 놓여 있던 브랜치 이름 (0211 ΔV4 D-070). 화면의 비교 기준 라벨이 이것 하나다.
  // `sessionBaseline` 과 **같은 시점에 결정돼 같은 insert 로** 간다 — 따로 흐르면 갈라진다.
  sessionBaselineRef: string | null
  cwd: string
  // CLI `/add-dir` 대응 — cwd 밖 추가 참조 경로. 어댑터의 `additionalDirectories` + workspace
  // 가드 루트로 함께 흘러 r/w 스코프를 넓힌다. cwd 와 같은 수명(새 세션 출생 시 고정).
  extraDirs: string[]
  titleGenerationStarted: boolean
  currentAssistantMessageId: number | null
  currentAssistantMessageKey?: string
  // Queue receipts and native message identity are different namespaces.
  nativeInputIds?: Map<string, string>
  // writer의 현재 표시 구간 주소. telemetry가 currentAssistantMessageId를 비워도 end의
  // 대상 메시지를 보존하며, 새/연속 턴에는 상속하지 않는다.
  responseBoundary?: { id: string; messageId: number }
  // Work 구간 — running 이 정한 구간 id. 첫 표시 내용에서 시작 조각을 쓰고 지운다(0360 D-006).
  pendingSegment?: string
  assistantText: string
  pendingAskAnswers: Array<{
    toolUseId: string
    answers: Record<string, string | string[]>
    response?: string
  }>
  askPendingIds: string[]
  askResolved: Map<string, { answers: Record<string, string | string[]>; response?: string }>
  // 계획 승인에서 읽은 입력은 호출별 정본이다. Stop은 파일 추적만 비우며 늦은 started를
  // 보정할 이 값은 턴 context와 함께 해제한다(0249 ΔV3).
  planToolInputs?: Map<string, { input: unknown; sessionId?: string }>
  // 세션 확정 전 도착한 메인 계획 호출만 보류하고 session.updated 뒤 원래 순서로 저장한다.
  pendingPlanToolCalls?: Array<{
    toolCallId: string
    toolName: string
    args: unknown
    providerTool?: unknown
    parentToolRunId?: string
    messageKey?: string
    sessionId?: string
  }>
  subagentTaskIds: Map<string, string>
  openToolRuns: Map<string, { parentToolRunId?: string }>
  subagentTypes: Map<string, string>
  blockedSubagents: Set<string>
  stoppedSubagents: Set<string>
  // 0064 continuity — fork/handoff 턴 메타. session.updated(새 id 발급) 시 persist 가
  // lineage 영속(+fork display 복사)에 쓴다.
  lineage?: { parentSessionId: string; relation: LineageRelation }
  // 새 세션행의 초기 제목 오버라이드 — continuity 는 `[분기]/[핸드오프] <원본 제목>` 을 쓰고
  // 자동 제목 생성(0004)을 억제해 마커를 유지한다(titleGenerationStarted=true 와 짝).
  initialTitle?: string
  // 0067 AC9 — 세션 id 확정 전 pending queue 키(renderer clientKey). session.updated 에서
  // coordinator 가 실 id 로 rekey 한다. 절대 영속 금지.
  queueKey?: string
  // 0211 — 세션 id 확정 순간의 턴-국소 훅. coordinator 가 promote 와 같은 자리에서 정확히
  // 한 번 부른다. **무엇을 할지는 컴포지션 루트가 정한다** — coordinator 는 worktree 를
  // 모른 채로 남고, 세션 id 를 처음 아는 지점이 여기 하나뿐이라 이 자리여야 한다.
  onSessionConfirmed?: (sessionId: string) => void
}

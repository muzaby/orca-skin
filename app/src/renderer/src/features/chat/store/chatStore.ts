import { backgroundFactOf } from '../../../../../shared/background-session-event'
import type { SessionEvent } from '../../../../../shared/session-events'
import { acceptedIds, foregroundChange } from '../lib/sessionEventState'
import { HistoryBodyFailure, readDeferredParts } from '../lib/transcript/deferredBody'
import type {
  HistoryWindow,
  HistoryPageReply,
  HistoryLocator,
  HistoryBodyRef
} from '../../../../../shared/history-page'
import { clearDisclosures, setDisclosureActiveSession } from './disclosureStore'
import { transcriptIndexFor } from '../lib/transcriptIndex'
import type { BackgroundSessionState } from '../../../../../shared/background-task'
import type { LoadedMessage } from '../../../../../shared/ipc'
import type { TranscriptDiagnostic } from '../lib/transcript/heldParts'
import { idleSearchDirection, withinHistoryUnit } from '../lib/idleSearchDirection'
import { messageOrderFor } from '../lib/transcript/messageOrder'
import { newTranscriptChanges, recordChange } from '../lib/transcript/changeLog'
import { rendererMessageId, userMessageId } from '../../../../../shared/message-id'
import { useHarnessAvailabilityStore } from '../../../shared/stores/harnessAvailabilityStore'
import { readHistoryMetadata, restoreMetadata } from './historyMetadata'
import {
  forgetSearchPositions,
  rememberSearchOrigin,
  searchPosition
} from '../lib/transcript/viewport/searchVisit'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { isPublishedMessage, hasHandoffHistory } from '../reducer/chatReducer'
import { TranscriptPanelProjection } from '../../../../../shared/history-panels/projection'
import type { PanelKind } from '../../../../../shared/history-panels/rows'
import { usePanelPages, domainPanels, mergePanelView, type PanelScope } from './historyPanels'
import { create } from 'zustand'
import type { EntryIntent } from '../lib/transcript/viewport/entry'
import type { TranscriptChanges } from '../lib/transcript/changeLog'
import { useShallow } from 'zustand/react/shallow'
import { isFilesystemRoot } from '../../../../../shared/absolute-path'
import {
  DEFAULT_LANDING_AGENT_KIND,
  parseAgentKind,
  type AgentKind
} from '../../../../../shared/agent-kind'
import { sessionContextPolicy } from '../../../../../shared/agent-session-policy'
import { continuityLangFor, continuityTitle } from '../../../../../shared/continuity-lang'
import type { PromptExecution } from '../../../../../shared/scheduled-tasks'
import { HARNESS_CAPABILITIES, supportsAgentKind } from '../../../../../shared/harness'
import type {
  ActiveTurnRef,
  AddSessionDirectoryResult,
  AttachmentView,
  ComposerAttachment,
  DiffRequirementAnchor,
  DiffRequirementItem,
  EffortLevel,
  GitDiffPatch,
  GitDiffSummary,
  SendChatMessage
} from '../../../../../shared/ipc'
import { acpChildToolRun } from '../../../../../shared/acp-child-session'
import {
  planApprovedMode,
  type NormalizedPermissionMode
} from '../../../../../shared/permission-mode'
import {
  bootApi,
  chatApi,
  concurrencyApi,
  hostApi,
  permissionApi,
  sessionApi,
  settingsApi,
  type HostLifecycleEvent
} from '../../../shared/api/ipc'
import { i18n } from '../../../shared/i18n'
import { computeClient } from '../../../shared/compute/client'
import { rendererLog } from '../../../shared/logging'
import { reportError } from '../../../shared/errors'
import type { BranchSnapshot } from '../harnesses/common/composer/branchChipState'
import type { DiffComparison } from '../harnesses/common/rightpanel/diffComparison'
import { wireDiffRequirementAnchor } from '../harnesses/common/rightpanel/diffRequirements'
import { backgroundCallKeyForToolUse } from '../lib/canonicalBackground'
import {
  displayedSessionIsolated,
  otherProjectTurns,
  ownTurnIdentity
} from '../lib/concurrencyNotice'
import { nextComposerDraftSequence, type ComposerDraftUpdate } from '../lib/composerDraft'
import type { ActivityView } from '../lib/activityLabel'
import { promoteComposer } from '../lib/composerPromotion'
import { createEventCoalescer, type DeltaEvent } from '../lib/eventCoalescer'
import { hasSegmentReasoning, hasSegmentText } from '../lib/parts'
import { toPlanFeedback } from '../lib/planComments'
import { generatingSessionKeys, sameKeys } from '../lib/responseProgress'
import { panelActions, useRightPanelStore } from './rightPanelStore'
import { rightPanelTarget, type RightPanelTileId } from '../lib/panelTiles'
import { shouldQueueAsPending, steerBlockedByProviderBoundary } from '../lib/sendAdmission'
import {
  chatReducer,
  initialChatState,
  fromLoadedMessage,
  type ChatAction,
  type ChatActivityState,
  type ChatState,
  type DiffRequirementDraft,
  type DiffViewOptions,
  type GitSnapshotRequest,
  type Message,
  type PlanComment
} from '../reducer/chatReducer'
import { forgetArtifacts, refreshArtifactList } from './artifactStore'
import {
  forgetBackgroundState,
  ingestBackgroundEvent,
  refreshBackgroundState,
  useBackgroundStore
} from './backgroundStore'

// Zustand 단일 chat store — arch/frontend/state.md §1.4 채택안의 멀티세션 외피(handoff 0013).
//
//   sessions  : Record<key, { session, live }>. 키 = 확정 세션의 sessionId, 새 채팅은
//               NEW_CHAT_KEY 슬롯 1개 — main 의 TurnRegistry(pending 슬롯 → session.updated
//               시 sessionId 키 승격)와 거울상. 비활성 엔트리도 이벤트를 백그라운드 누적한다.
//   activeKey : 화면이 보여주는 엔트리. selector 훅은 활성 엔트리만 구독한다 — 비활성
//               세션의 스트리밍은 활성 UI 를 깨우지 않는다(§4.4.1 의 도입 명분).
//
//   session   : 커밋 상태. 변경은 전부 순수 chatReducer 경유 — reducer 는 세션-단위
//               함수로 유지하고 store 가 키 라우팅을 담당한다(테스트/불변식 보존).
//   live      : 스트리밍 transient 버퍼(text·reasoning). 델타는 reducer 에 닿지 않는다.
//
// 구 sessionCache(snapshot Map)는 sessions Record 가 흡수했다. 재진입은 캐시를 먼저 표시하고
// native 이력 재조회를 요청한다. 실행 중 도착한 응답은 live 상태를 덮지 않는다.

export interface LiveTurnState {
  // 스트리밍 중 누적 텍스트(구 ChatState.pendingDelta).
  text: string
  textKey?: string
  reasoningKey?: string
  // 라이브 확장사고 누적. 완성 시 message.reasoning 이 영속 reasoning 파트로 굳히며 비운다.
  reasoning: string
  // `hasSegmentReasoning(reasoning)` 과 언제나 같은 값 — 조각마다 OR 로 켜고 reasoning 을 비우는 자리에서
  // 끈다. 구독자가 누적 문자열을 훑지 않게 한다(0325 D-035 · EP-2b).
  reasoningVisible: boolean
}

// 서브에이전트(Task) 라이브 메타 — subagent.task 이벤트(SDK task_*/child model)로 누적되는
// 진행 중 표시 값. reducer 미경유 transient(메인 transcript 파트 비오염), toolUseId 키.
// 영속/재로드 복원은 부모 Task tool_result.subagentMeta 가 담당.
export interface PendingSteerState {
  requirements?: DiffRequirementAnchor[]
  id: string
  text: string
  createdAt: number
  // 소유권(0151) — true 면 stdin 주입이 끝나 **취소 불가**(main 이 취소를 거부한다). 버블은
  // 취소 버튼을 감추고 "전달됨" 으로 보인다. 예약 롤백(닫힌 입력 스트림)이면 다시 false 로 돌아온다.
  submitted?: boolean
  // 즉시 보내기의 낙관 표식. 전달 여부는 main 의 submitted/committed 이벤트만 정한다.
  sendNowRequested?: boolean
}

export interface SubagentMetaState {
  taskId?: string
  model?: string
  subagentType?: string
  durationMs?: number
  toolUses?: number
  lastToolName?: string
  status?: 'completed' | 'failed' | 'stopped'
  // 진행 중 경과시간 로컬 틱 앵커(첫 비-settled 이벤트 수신 시각).
  startedAtMs?: number
}

interface SessionPaging extends HistoryWindow {
  sourceSessionId?: string
  openGeneration: number
  lastBeforeCursor?: string
  beforeState?: 'loading' | 'error'
}
let historyOpenGeneration = 0

interface SearchWindow extends HistoryWindow {
  messages: Message[]
  changes: TranscriptChanges
  lastBeforeCursor?: string
  beforeState?: 'loading' | 'error'
  afterState?: 'loading' | 'error'
}
interface HistorySelection {
  visit?: number
  generation?: string
  sessionId?: string
  anchor?: import('../lib/transcript/viewport/anchor').AnchorTarget
  returning?: boolean
  returnFailed?: boolean
  seq: number
  locator?: HistoryLocator
  target: string
  keyboard: boolean
  restore: boolean
  view?: SearchWindow
}
export interface SessionEntry {
  unsubmittedAttachments?: Record<string, ComposerAttachment[]>
  search?: HistorySelection
  history?: SessionPaging
  clientKey?: string
  draftGeneration?: number
  cwdSelected?: boolean
  projectCwdInitialized?: boolean
  session: ChatState
  live: LiveTurnState
  subagentMeta: Record<string, SubagentMetaState>
  pendingSteer?: PendingSteerState[]
}

interface QueuedNewChat {
  key: string
  payload: SendChatMessage
}

export interface DiffRequirementSubmitSnapshot {
  sessionKey: string
  sessionId: string | null
  ids: string[]
  revision: number
  anchors: DiffRequirementAnchor[]
}

export interface ChatStoreState {
  sessions: Record<string, SessionEntry>
  activeKey: string
  pendingNewChatKey: string | null
  newChatQueue: QueuedNewChat[]
  recentsEpoch: number
  concurrencyByProjectId: Record<string, readonly ActiveTurnRef[]>
  // 중단 버튼의 held 전량 취소(0067 확정 5) — main 의 message.cancelled 에서 잔존 항목 텍스트를
  // 모아 여기 실으면 ChatTile 이 구독해 Composer draft 로 복원한다(편집 가능). seq 로 중복 소비 방지.
  draftRestore: {
    key: string
    seq: number
    text: string
    mode?: ComposerDraftUpdate['mode']
    attachments?: ComposerAttachment[]
  } | null
  // 세션 열기 진입 의도(EP-11 ⑧ · D-074) — loadSession 으로 활성 세션이 바뀔 때만 기록하고 뷰포트가 한 번 소비.
  entryIntent: EntryIntent | null
}

// 새-채팅(아직 sessionId 미발급) 엔트리의 예약 키. 창당 1개 — main 의 pending 슬롯과 대칭.
export const NEW_CHAT_KEY = '__new__'

const EMPTY_LIVE: LiveTurnState = { text: '', reasoning: '', reasoningVisible: false }
const EMPTY_PENDING_STEER: PendingSteerState[] = []
const EMPTY_SUBAGENT_META: Record<string, SubagentMetaState> = {}

// 부트 시 main에서 복원하고 작업 폴더 선택 시 갱신하는 새 대화 기본 경로.
// 새 엔트리에 주입해 init 이벤트 전에도 `@` 파일 자동완성이 동작한다.
let cwdCache: string | null = null
let cwdSelectionRevision = 0
let draftGeneration = 0

export interface PendingProjectTarget {
  key: string
  draftGeneration: number
}

// 컴포저 랜딩이 열 종류 — 부트스트랩이 설정에서 1회 시드한다(cwdCache 동형, 0228 D-004).
// 시드 전 기본값은 첫 실행 고정값이라, 시드가 늦거나 실패해도 랜딩이 `code` 로 번쩍이지 않는다.
let landingAgentKind: AgentKind = DEFAULT_LANDING_AGENT_KIND
let landingBackend: import('../../../../../shared/ipc').Backend = 'claude'

/** Only new-conversation defaults change; continuation drafts retain their source harness. */
export function applyHarnessAvailability(): void {
  if (useHarnessAvailabilityStore.getState().byId.opencode.usable) return
  if (landingBackend === 'opencode') rememberLandingBackend('claude')
  setState((state) => ({
    sessions: Object.fromEntries(
      Object.entries(state.sessions).map(([key, entry]) => {
        if (
          entry.session.backend !== 'opencode' ||
          entry.session.sessionId ||
          isContinuityDraft(entry) ||
          entry.session.inflight ||
          entry.session.agentKindLocked
        )
          return [key, entry]
        return [
          key,
          {
            ...entry,
            session: chatReducer(entry.session, {
              type: 'SET_MODEL',
              adapter: 'claude',
              providerKey: null,
              modelFamily: null,
              modelAlias: null
            })
          }
        ]
      })
    )
  }))
}

export function seedLandingBackend(
  backend: import('../../../../../shared/ipc').Backend | null
): void {
  if (backend === 'opencode' && !useHarnessAvailabilityStore.getState().byId.opencode.usable)
    rememberLandingBackend('claude')
  else landingBackend = backend ?? 'claude'
  setState((state) => ({
    sessions: Object.fromEntries(
      Object.entries(state.sessions).map(([key, entry]) => [
        key,
        !entry.session.sessionId &&
        !isContinuityDraft(entry) &&
        !entry.session.agentKindLocked &&
        !entry.session.harnessExplicitlySelected
          ? {
              ...entry,
              session: {
                ...entry.session,
                backend: landingBackend,
                agentKind: supportsAgentKind(landingBackend, entry.session.agentKind)
                  ? entry.session.agentKind
                  : HARNESS_CAPABILITIES[landingBackend].agentKinds[0]
              }
            }
          : entry
      ])
    )
  }))
}

// 삭제된 프로젝트 ID는 현재 renderer 수명 동안 기억한다. 지각 조회/이벤트의 본문과
// 실행 정보는 수용하되, DB가 해제한 프로젝트 연결만 다시 붙지 않게 한다.
const deletedProjectIds = new Set<string>()

function withoutDeletedProject(session: ChatState): ChatState {
  const projectDeleted = session.projectId != null && deletedProjectIds.has(session.projectId)
  const pendingDeleted =
    session.pendingProjectId != null && deletedProjectIds.has(session.pendingProjectId)
  return projectDeleted || pendingDeleted
    ? {
        ...session,
        projectId: projectDeleted ? null : session.projectId,
        pendingProjectId: pendingDeleted ? null : session.pendingProjectId
      }
    : session
}

// 권한 모드 강등 규칙을 복사하지 않고 리듀서를 그대로 태운다 — 종류를 바꾸는 규칙은
// `SET_AGENT_KIND` 한 곳이 갖는다.
function withLandingAgentKind(session: ChatState, kind: AgentKind): ChatState {
  return chatReducer(session, { type: 'SET_AGENT_KIND', kind })
}

// 부트 `landing-target` 스텝이 부른다(0228 §10 EP-02). 잠기지 않은 미전송 초안에만 적용해
// 진행 중이거나 이미 확정된 대화의 종류는 건드리지 않는다.
export function seedLandingAgentKind(kind: AgentKind): void {
  landingAgentKind = kind
  setState((s) => ({
    sessions: Object.fromEntries(
      Object.entries(s.sessions).map(([key, entry]) =>
        entry.session.sessionId == null && !entry.session.agentKindLocked
          ? [key, { ...entry, session: withLandingAgentKind(entry.session, kind) }]
          : [key, entry]
      )
    )
  }))
}

function freshEntry(projectId: string | null = null, cwd?: string | null): SessionEntry {
  return {
    draftGeneration: ++draftGeneration,
    session: withoutDeletedProject({
      ...withLandingAgentKind(initialChatState, landingAgentKind),
      transcriptChanges: newTranscriptChanges(),
      backend: landingBackend,
      ...(!supportsAgentKind(landingBackend, landingAgentKind)
        ? { agentKind: HARNESS_CAPABILITIES[landingBackend].agentKinds[0] }
        : {}),
      cwd: cwd ?? cwdCache,
      pendingProjectId: projectId
    }),
    projectCwdInitialized: cwd !== undefined || projectId === null,
    live: EMPTY_LIVE,
    subagentMeta: EMPTY_SUBAGENT_META,
    pendingSteer: []
  }
}

export const useChatStore = create<ChatStoreState>()(() => ({
  sessions: { [NEW_CHAT_KEY]: freshEntry() },
  activeKey: NEW_CHAT_KEY,
  pendingNewChatKey: null,
  newChatQueue: [],
  recentsEpoch: 0,
  concurrencyByProjectId: {},
  draftRestore: null,
  entryIntent: null
}))

const { setState, getState } = useChatStore
setDisclosureActiveSession(NEW_CHAT_KEY)
useChatStore.subscribe((state) => {
  setDisclosureActiveSession(state.activeKey)
})

// 활성 엔트리의 커밋 상태 imperative read — effect(useChatRouteSync 등)가 상태 변화에
// 재실행되지 않으면서 현재 값을 읽을 때 사용한다.
export function getActiveChatSession(): ChatState {
  const s = getState()
  return s.sessions[s.activeKey].session
}

// 세션 엔트리 교체의 단일 경계. 삭제된 세션과 동일 결과는 root까지 identity를 보존한다.
function patchEntry(key: string, update: (entry: SessionEntry) => SessionEntry): void {
  setState((s) => {
    const entry = s.sessions[key]
    if (!entry) return s
    const next = update(entry)
    return next === entry ? s : { sessions: { ...s.sessions, [key]: next } }
  })
}

const permissionUpdates = new Map<string, { request: number; settlement: number }>()
let permissionUpdateSequence = 0
const sessionLoads = new Map<string, { entry: SessionEntry; liveChanged: boolean }>()

function scheduleHistoryMetadata(
  key: string,
  ref: NonNullable<import('../../../../../shared/ipc').LoadedSession['metadataRef']>
): void {
  const entry = getState().sessions[key]
  const version = entry.search?.seq ?? entry.history?.openGeneration
  if (version === undefined) return
  const current = (): boolean => {
    const now = getState().sessions[key]
    return (
      !!now &&
      now.session.sessionId === ref.session &&
      (now.search?.seq ?? now.history?.openGeneration) === version
    )
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      void readHistoryMetadata(ref, version, current).then(
        (meta) => {
          if (meta && current())
            patchEntry(key, (e) => ({
              ...e,
              session: restoreMetadata(e.session, entry.session, meta)
            }))
        },
        () => {
          /* The bounded preview remains readable and reopening retries the metadata. */
        }
      )
    })
  )
}

function dispatchTo(key: string, action: ChatAction): void {
  if (
    [
      'SET_MODEL',
      'SET_AGENT_KIND',
      'SET_PERMISSION_MODE',
      'APPLY_PERMISSION_MODE',
      'LOAD_SESSION',
      'START_LOAD_SESSION'
    ].includes(action.type)
  ) {
    permissionUpdates.set(key, {
      request: ++permissionUpdateSequence,
      settlement: permissionUpdates.get(key)?.settlement ?? 0
    })
  }
  if (
    action.type === 'RECV_EVENT' &&
    action.event.type === 'session.info' &&
    action.event.oo?.patch?.permissionMode !== undefined
  ) {
    permissionUpdates.set(key, {
      request: permissionUpdates.get(key)?.request ?? 0,
      settlement: ++permissionUpdateSequence
    })
  }
  patchEntry(key, (entry) => {
    let session = withoutDeletedProject(chatReducer(entry.session, action))
    if (action.type === 'LOAD_SESSION') {
      const window = action.session.history
      if (window && !window.before)
        session = chatReducer(session, {
          type: 'PREPEND_HISTORY',
          messages: [],
          reachedStart: true,
          diagnostic: action.diagnostic
        })
      return {
        ...entry,
        session,
        history: window ? { ...window, openGeneration: ++historyOpenGeneration } : undefined
      }
    }
    return session === entry.session ? entry : { ...entry, session }
  })
  if (action.type === 'LOAD_SESSION') resolveDeferredBodies(key, action.session.messages)
  if (action.type === 'LOAD_SESSION' && action.session.metadataRef)
    scheduleHistoryMetadata(key, action.session.metadataRef)
}

function dispatchActive(action: ChatAction): void {
  dispatchTo(getState().activeKey, action)
}

function showTaskDetail(key: string, origin?: HTMLElement): void {
  const { session } = useRightPanelStore.getState()
  const id = rightPanelTarget('task', session.kind, session.backend)
  if (!id) return
  panelActions.tile(id)
  panelActions.navigate({ kind: 'taskDetail', id, task: key, origin })
}

function captureDiffRequirementSnapshot(): DiffRequirementSubmitSnapshot {
  const state = getState()
  const session = state.sessions[state.activeKey].session
  return {
    sessionKey: state.activeKey,
    sessionId: session.sessionId,
    ids: session.diffRequirements.map((item) => item.id),
    revision: session.diffRequirementsRevision,
    anchors: session.diffRequirements.map((item) => wireDiffRequirementAnchor(item.anchor))
  }
}

function clearDiffRequirementsIfUnchanged(snapshot: DiffRequirementSubmitSnapshot): void {
  dispatchTo(snapshot.sessionKey, {
    type: 'CLEAR_DIFF_REQUIREMENTS_IF_UNCHANGED',
    sessionId: snapshot.sessionId,
    ids: snapshot.ids,
    revision: snapshot.revision
  })
}

function requirementsBelongToCurrentSession(
  requirements: readonly DiffRequirementAnchor[],
  sessionId: string | null
): boolean {
  if (requirements.length === 0) return true
  if (sessionId == null) return false
  return requirements.every((anchor) => anchor.sessionId === sessionId)
}

function patchLive(key: string, patch: (live: LiveTurnState) => LiveTurnState): void {
  patchEntry(key, (entry) => {
    const next = patch(entry.live)
    return next === entry.live ? entry : { ...entry, live: next }
  })
}

function resetLive(key: string): void {
  patchLive(key, (live) => (live.text !== '' || live.reasoning !== '' ? EMPTY_LIVE : live))
}

function patchPendingSteer(
  key: string,
  patch: (pending: PendingSteerState[]) => PendingSteerState[]
): void {
  patchEntry(key, (entry) => {
    const prev = entry.pendingSteer ?? EMPTY_PENDING_STEER
    const next = patch(prev)
    return next === prev ? entry : { ...entry, pendingSteer: next }
  })
}

// subagent.task 이벤트를 해당 엔트리의 transient subagentMeta[toolUseId] 에 병합한다 — 정의된
// 필드만 갱신하고, 진행 중 경과시간 앵커(startedAtMs)는 첫 비-settled 이벤트에서 1회 기록.
function patchSubagentMeta(key: string, ev: SessionEvent<'session.task'>): void {
  const acp = ev.acp
  const notice = ev.oo?.notice
  let toolUseId: string | undefined
  let task: Record<string, unknown> | undefined
  if (acp?.sessionUpdate === 'subagent_update') {
    toolUseId = acpChildToolRun(acp.sessionId) ?? acp.sessionId
    const meta = (acp._meta ?? {}) as Record<string, unknown>
    task = meta['com.orcinus-orca/task'] as Record<string, unknown> | undefined
  } else if (notice) {
    toolUseId = notice.toolCallId
  }
  if (!toolUseId) return
  patchEntry(key, (entry) => {
    const prev = entry.subagentMeta[toolUseId] ?? {}
    const next: SubagentMetaState = { ...prev }
    if (task) {
      if (typeof task.taskId === 'string') next.taskId = task.taskId
      if (typeof task.model === 'string') next.model = task.model
      if (typeof task.subagentType === 'string') next.subagentType = task.subagentType
      if (typeof task.durationMs === 'number') next.durationMs = task.durationMs
      if (typeof task.toolUses === 'number') next.toolUses = task.toolUses
      if (typeof task.lastToolName === 'string') next.lastToolName = task.lastToolName
      if (task.status === 'completed' || task.status === 'failed' || task.status === 'stopped')
        next.status = task.status
      if (task.phase !== 'settled' && next.startedAtMs === undefined) next.startedAtMs = Date.now()
    } else if (notice) {
      if (notice.durationMs !== undefined) next.durationMs = notice.durationMs
      if (notice.status !== undefined) next.status = notice.status
    }
    return { ...entry, subagentMeta: { ...entry.subagentMeta, [toolUseId]: next } }
  })
}

// 사용자 버블의 원문 — 보류 버블은 text 파트 하나에 보낸 원문을 담는다(첨부·요구 파트는 복원하지 않는다).
function userBubbleText(message: Message): string {
  return message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n\n')
}

function hasCommittedClientId(key: string, id: string): boolean {
  const entry = getState().sessions[key]
  if (!entry) return false
  return messageOrderFor(entry.session).messagePosition(userMessageId([id])) >= 0
}

function isTerminalWithoutSession(ev: SessionEvent): boolean {
  if (ev.sessionId) return false
  if (ev.type === 'prompt.cancelled') return true
  if (ev.type === 'session.state') {
    if (ev.oo?.error) return true
    if (
      ev.acp?.sessionUpdate === 'state_update' &&
      ev.acp.state === 'idle' &&
      ev.acp.stopReason !== undefined
    )
      return true
  }
  return false
}

// sessionId 를 가진 이벤트의 라우팅 키 — 엔트리가 있으면 그 키, 하위 세션(`subagent:<toolRunId>`)은
// 그 도구를 가진 채널 세션, 없으면 pending new-chat draft 로 폴백.
function resolveSessionKey(
  sessions: Record<string, SessionEntry>,
  pendingNewChatKey: string | null,
  sessionId: string
): { key: string | null; pendingFallback: boolean } {
  if (sessions[sessionId]) return { key: sessionId, pendingFallback: false }
  const parentToolRunId = acpChildToolRun(sessionId)
  if (parentToolRunId !== undefined) {
    for (const [key, entry] of Object.entries(sessions)) {
      if (
        entry.subagentMeta[parentToolRunId] !== undefined ||
        messageOrderFor(entry.session, true).toolCallOwner(parentToolRunId) !== undefined
      ) {
        return { key, pendingFallback: false }
      }
    }
  }
  if (pendingNewChatKey && sessions[pendingNewChatKey]?.session.sessionId == null) {
    return { key: pendingNewChatKey, pendingFallback: true }
  }
  return { key: null, pendingFallback: false }
}

function resolveApprovalOwner(
  sessions: Record<string, { session: ChatState }>,
  approvalId: string
): string | null {
  for (const [key, { session }] of Object.entries(sessions)) {
    if (
      session.pendingAsks.some((request) => request.requestId === approvalId) ||
      session.pendingPlanReview?.requestId === approvalId ||
      session.pendingToolApprovals.some((request) => request.approvalId === approvalId)
    )
      return key
  }
  return null
}

// 한 scheduler window의 모든 live delta를 단일 Zustand transaction으로 반영한다.
// 모델 출력은 진행을 열지 않는다(0360 D-003).
function receiveDeltaBatch(events: readonly DeltaEvent[]): void {
  if (events.length === 0) return
  const chunkText = (ev: DeltaEvent): string =>
    ev.acp.content.type === 'text' ? ev.acp.content.text : ''
  setState((state) => {
    let sessions = state.sessions
    for (let index = 0; index < events.length;) {
      const event = events[index++]
      if (acpChildToolRun(event.sessionId) !== undefined) continue
      const fragments = [chunkText(event)]
      const messageKey = event.oo?.messageKey
      const updateKind = event.acp.sessionUpdate
      while (index < events.length) {
        const next = events[index]
        if (acpChildToolRun(next.sessionId) !== undefined) {
          index++
          continue
        }
        if (
          next.sessionId !== event.sessionId ||
          next.acp.sessionUpdate !== updateKind ||
          next.oo?.messageKey !== messageKey
        ) {
          break
        }
        fragments.push(chunkText(next))
        index++
      }
      const { key } = resolveSessionKey(sessions, state.pendingNewChatKey, event.sessionId)
      if (!key) continue
      const entry = sessions[key]
      if (!entry) continue

      const text = fragments.join('')
      let session = entry.session
      const previous = entry.live
      let live: LiveTurnState
      if (updateKind === 'agent_message_chunk') {
        const sameMessage = messageKey === previous.textKey
        if (!sameMessage && previous.text !== '') {
          session = chatReducer(session, {
            type: 'COMMIT_PENDING_TEXT',
            text: previous.text,
            messageKey: previous.textKey
          })
        }
        live = {
          ...previous,
          text: sameMessage ? previous.text + text : text,
          textKey: messageKey
        }
      } else {
        const sameMessage = messageKey === previous.reasoningKey
        live = {
          ...previous,
          reasoning: sameMessage ? previous.reasoning + text : text,
          reasoningKey: messageKey,
          reasoningVisible: (sameMessage && previous.reasoningVisible) || hasSegmentReasoning(text)
        }
      }

      if (sessions === state.sessions) sessions = { ...sessions }
      sessions[key] = { ...entry, session, live }
    }
    return sessions === state.sessions ? state : { sessions }
  })
}

function takeUnsubmittedAttachments(key: string, ids: string[]): ComposerAttachment[] {
  const all = getState().sessions[key]?.unsubmittedAttachments
  if (!all) return []
  const items = ids.flatMap((id) => all[id] ?? [])
  if (!items.length) return []
  const remaining = { ...all }
  for (const id of ids) delete remaining[id]
  patchEntry(key, (entry) => ({ ...entry, unsubmittedAttachments: remaining }))
  return items
}

function sendNewChatPayload(payload: SendChatMessage): void {
  void chatApi.send(payload).catch((error) => {
    if (payload.clientKey && payload.clientRequestId) {
      ingestChatEvent({
        type: 'prompt.cancelled',
        sessionId: payload.clientKey,
        oo: { ids: [payload.clientRequestId] }
      })
      dispatchTo(payload.clientKey, { type: 'CANCEL_CHAT' })
      releaseNewChatGate(payload.clientKey)
    }
    reportError({ event: 'chat.new-send.rejected', scope: 'chat', title: 'sendFailed', error })
  })
}

// 새 대화 전송의 직렬화 판정 — 준비 중인 새 대화가 없으면 바로 보내고, 있으면 큐에 선다.
// 새 세션을 여는 전송(`send` · `startDetachedChat`)이 같은 규칙을 쓴다.
function newChatGate(
  s: Pick<ChatStoreState, 'pendingNewChatKey' | 'newChatQueue'>,
  draftKey: string,
  payload: SendChatMessage
): {
  dispatch: boolean
  patch: Pick<ChatStoreState, 'pendingNewChatKey'> | Pick<ChatStoreState, 'newChatQueue'>
} {
  return s.pendingNewChatKey == null
    ? { dispatch: true, patch: { pendingNewChatKey: draftKey } }
    : { dispatch: false, patch: { newChatQueue: [...s.newChatQueue, { key: draftKey, payload }] } }
}

function releaseNewChatGate(expectedKey: string): void {
  let nextPayload: SendChatMessage | null = null
  setState((s) => {
    if (s.pendingNewChatKey !== expectedKey) return s
    const [next, ...restQueue] = s.newChatQueue
    nextPayload = next?.payload ?? null
    return {
      pendingNewChatKey: next?.key ?? null,
      newChatQueue: restQueue
    }
  })
  if (nextPayload) sendNewChatPayload(nextPayload)
}

// 새-채팅 pending draft 를 발급된 sessionId 키로 승격(re-key). 엔트리 객체 동일성을
// 보존해 진행 중 라이브 버퍼·메시지가 그대로 따라간다. main 의 promote(turn, sessionId)
// 신원가드가 resume session.info 의 오승격을 차단하고, renderer 의 기존 sessionId
// 가드는 같은 세션 재방출을 방어한다(handoff 0040).
function promotePendingNewChat(event: SessionEvent<'session.info'>): boolean {
  const sessionId = event.sessionId
  let nextPayload: SendChatMessage | null = null
  let missingPending = false
  let promoted = false
  setState((s) => {
    if (s.sessions[sessionId]) return s
    const pendingKey = s.pendingNewChatKey
    if (!pendingKey) {
      missingPending = true
      return s
    }
    const entry = s.sessions[pendingKey]
    if (!entry) {
      missingPending = true
      return { pendingNewChatKey: null }
    }
    const rest = { ...s.sessions }
    delete rest[pendingKey]
    const [next, ...restQueue] = s.newChatQueue
    nextPayload = next?.payload ?? null
    promoted = true
    if (entry.draftGeneration !== undefined)
      promoteComposer({
        identity: entry.draftGeneration,
        before: entry.session,
        after: chatReducer(entry.session, { type: 'RECV_EVENT', event })
      })
    return {
      sessions: {
        ...rest,
        [sessionId]: entry.history?.sourceSessionId
          ? {
              ...entry,
              history: {
                ...entry.history,
                beforeState: undefined,
                openGeneration: ++historyOpenGeneration
              }
            }
          : entry
      },
      pendingNewChatKey: next?.key ?? null,
      newChatQueue: restQueue,
      recentsEpoch: s.recentsEpoch + 1,
      ...(s.activeKey === pendingKey ? { activeKey: sessionId } : {})
    }
  })
  if (missingPending)
    console.warn('[chat] session.updated without pending new-chat slot', sessionId)
  if (nextPayload) sendNewChatPayload(nextPayload)
  return promoted
}

// 엔트리 제거. 활성 엔트리였다면 깨끗한 새 채팅으로 전환한다.
function dropSession(sessionId: string, fallbackProjectId: string | null = null): void {
  forgetSearchPositions(sessionId)
  if (resolvingSearch?.session === sessionId || resolvingSearch?.origin === sessionId)
    cancelSearchRequest()
  sessionLoads.delete(sessionId)
  forgetBackgroundState(sessionId)
  permissionUpdates.delete(sessionId)
  forgetArtifacts(sessionId)
  clearDisclosures(sessionId)
  setState((s) => {
    if (!s.sessions[sessionId]) return s
    const rest = { ...s.sessions }
    delete rest[sessionId]
    if (s.activeKey !== sessionId) return { sessions: rest }
    return {
      sessions: { ...rest, [NEW_CHAT_KEY]: freshEntry(fallbackProjectId) },
      activeKey: NEW_CHAT_KEY
    }
  })
}

// 코얼레서가 비운 비-delta 이벤트의 최종 수신부 — React 트리 밖 dispatch(state.md §4.4.2).
// ev.sessionId 로 해당 엔트리에 라우팅한다: 비활성 세션의 턴도 백그라운드로 누적되고,
// 델타 2종은 그 엔트리의 live 슬라이스로만 흐른다. sessionId 가 없는 이벤트(일부 error)는
// 활성 엔트리 폴백, 미지 sessionId(엔트리 삭제 후 늦게 도착)는 폐기한다.
const turnEndListeners = new Set<(sessionId: string) => void>()
const responseRequestListeners = new Set<(sessionId: string) => void>()

// 정규화 이벤트의 세션 라우팅을 통과한 정상 완료만 app 조립부에 알린다.
export function subscribeTurnEnd(listener: (sessionId: string) => void): () => void {
  turnEndListeners.add(listener)
  return () => {
    turnEndListeners.delete(listener)
  }
}

export function subscribeResponseRequest(listener: (sessionId: string) => void): () => void {
  responseRequestListeners.add(listener)
  return () => {
    responseRequestListeners.delete(listener)
  }
}

export function subscribeGeneratingSessions(
  listener: (keys: ReadonlySet<string>) => void
): () => void {
  let keys = generatingSessionKeys(useChatStore.getState().sessions)
  listener(new Set(keys))
  return useChatStore.subscribe((state, previous) => {
    if (state.sessions === previous.sessions) return
    const next = generatingSessionKeys(state.sessions)
    if (sameKeys(keys, next)) return
    keys = next
    listener(new Set(keys))
  })
}

function receive(ev: SessionEvent): void {
  if (ev.type === 'session.state' && ev.oo?.failure) {
    if (ev.sessionId)
      patchEntry(ev.sessionId, (entry) => {
        const session = withoutDeletedProject(
          chatReducer(entry.session, { type: 'RECV_EVENT', event: ev })
        )
        return session === entry.session ? entry : { ...entry, session }
      })
    return
  }
  if (ev.type === 'artifact.published') {
    if (ev.oo?.toolCallId !== undefined || ev.oo?.responseId !== undefined) {
      if (getState().sessions[ev.sessionId])
        dispatchTo(ev.sessionId, { type: 'RECV_EVENT', event: ev })
      return
    }
    // 목록 알림은 pending draft로 폴백하거나 transcript part를 만들지 않는다.
    if (getState().sessions[ev.sessionId]) void refreshArtifactList(ev.sessionId)
    return
  }
  const evSessionId = ev.sessionId || null

  // session.info(patch) = sessionId 발급/확정 시점 — main 에 진입한 pending draft 를 sessionId 키로 승격.
  const promotedNewChat =
    ev.type === 'session.info' && ev.oo?.patch && !getState().sessions[ev.sessionId]
      ? promotePendingNewChat(ev)
      : false

  let key: string | null = null
  // sessionId 이벤트가 pending draft 로 폴백 라우팅됐는가 — 터미널 이벤트 시 게이트 해제용.
  let pendingFallback = false
  if (evSessionId) {
    const resolved = resolveSessionKey(
      getState().sessions,
      getState().pendingNewChatKey,
      evSessionId
    )
    key = resolved.key
    pendingFallback = resolved.pendingFallback
  } else {
    key =
      ev.type === 'session.permission' && ev.oo?.resolution && ev.oo.approvalId
        ? resolveApprovalOwner(getState().sessions, ev.oo.approvalId)
        : isTerminalWithoutSession(ev) ||
            ev.type === 'prompt.queued' ||
            ev.type === 'worktree.progress' ||
            (ev.type === 'session.permission' && ev.oo?.action !== undefined)
          ? (getState().pendingNewChatKey ?? getState().activeKey)
          : getState().activeKey
  }
  if (!key) return // 미지 세션의 늦은 이벤트 — 폐기

  const entrySession = getState().sessions[key]?.session
  const isChild = acpChildToolRun(ev.sessionId) !== undefined

  // 델타(agent_message_chunk·agent_thought_chunk)는 여기 오지 않는다 — 코얼레서가 전량
  // receiveDeltaBatch 로 라우팅한다(sink.emit=receive 는 비-델타 전용).
  switch (ev.type) {
    case 'session.message': {
      const acp = ev.acp
      if (acp?.sessionUpdate === 'agent_message') {
        patchEntry(key, (entry) => {
          const session = chatReducer(entry.session, { type: 'RECV_EVENT', event: ev })
          const live =
            !isChild &&
            (entry.live.text !== '' || entry.live.textKey !== undefined) &&
            ev.oo?.messageKey === entry.live.textKey
              ? { ...entry.live, text: '', textKey: undefined }
              : entry.live
          return session === entry.session && live === entry.live
            ? entry
            : { ...entry, session, live }
        })
        return
      }
      if (acp?.sessionUpdate === 'agent_thought') {
        dispatchTo(key, { type: 'RECV_EVENT', event: ev })
        patchLive(key, (live) =>
          !isChild &&
          (live.reasoning !== '' || live.reasoningKey !== undefined) &&
          ev.oo?.messageKey === live.reasoningKey
            ? { ...live, reasoning: '', reasoningKey: undefined, reasoningVisible: false }
            : live
        )
        return
      }
      // user_message 는 버블을 세우지 않는다 — 버블 자리는 prompt.accepted 가 정한다(0360 §10-A).
      return
    }

    case 'session.task': {
      patchSubagentMeta(key, ev)
      if (ev.oo?.notice && ev.oo.background === true) {
        dispatchTo(key, { type: 'RECV_EVENT', event: ev })
      }
      if (ev.acp?.sessionUpdate === 'subagent_update') {
        const toolUseId = acpChildToolRun(ev.acp.sessionId) ?? ev.acp.sessionId
        const meta = (ev.acp._meta ?? {}) as Record<string, unknown>
        const task = meta['com.orcinus-orca/task'] as
          | {
              phase?: string
              runState?: 'running' | 'paused'
              isBackgrounded?: boolean
            }
          | undefined
        if (
          task?.phase === 'updated' &&
          (task.runState !== undefined || task.isBackgrounded !== undefined)
        ) {
          dispatchTo(key, {
            type: 'SUBAGENT_RUN_STATE',
            toolUseId,
            ...(task.runState !== undefined ? { runState: task.runState } : {}),
            ...(task.isBackgrounded !== undefined ? { isBackgrounded: task.isBackgrounded } : {})
          })
        }
      }
      return
    }

    case 'prompt.queued': {
      const oo = ev.oo
      if (!oo || hasCommittedClientId(key, oo.id)) return
      const text = Array.isArray(ev.acp)
        ? ev.acp
            .flatMap((block) =>
              block && typeof block === 'object' && block.type === 'text' ? [block.text] : []
            )
            .join('')
        : ''
      patchPendingSteer(key, (pending) =>
        pending.some((item) => item.id === oo.id)
          ? pending.map((item) =>
              item.id === oo.id
                ? {
                    ...item,
                    text,
                    createdAt: oo.createdAt,
                    ...(oo.requirements
                      ? { requirements: oo.requirements.map(wireDiffRequirementAnchor) }
                      : {})
                  }
                : item
            )
          : [
              ...pending,
              {
                id: oo.id,
                text,
                createdAt: oo.createdAt,
                ...(oo.requirements
                  ? { requirements: oo.requirements.map(wireDiffRequirementAnchor) }
                  : {})
              }
            ]
      )
      return
    }

    case 'prompt.accepted': {
      const oo = ev.oo
      if (!oo) return
      const ids = [...acceptedIds(ev)]
      takeUnsubmittedAttachments(key, ids)
      patchEntry(key, (entry) => {
        const session = chatReducer(entry.session, {
          type: 'APPEND_COMMITTED_USER_MESSAGE',
          messageKey: oo.messageKey,
          ids,
          text: oo.text,
          createdAt: oo.createdAt,
          clientId: ids[0],
          requirements: oo.requirements,
          origin: oo.origin,
          attachmentViews: oo.attachmentViews
        })
        const pending = entry.pendingSteer ?? EMPTY_PENDING_STEER
        const pendingSteer = pending.some((item) => ids.includes(item.id))
          ? pending.filter((item) => !ids.includes(item.id))
          : pending
        return session === entry.session && pendingSteer === pending
          ? entry
          : { ...entry, session, pendingSteer }
      })
      return
    }

    case 'session.schedules':
      return

    case 'prompt.cancelled': {
      const oo = ev.oo
      const ids = oo?.ids ?? []
      if (ids.length > 0) {
        const entry = getState().sessions[key]
        const present = (entry?.pendingSteer ?? []).filter((item) => ids.includes(item.id))
        const presentIds = new Set(present.map((item) => item.id))
        const bubbles: Message[] = []
        if (entry) {
          const order = messageOrderFor(entry.session)
          const positions = new Set<number>()
          for (const id of ids) {
            if (presentIds.has(id)) continue
            const position = order.messagePosition(userMessageId([id]))
            if (position >= 0) positions.add(position)
          }
          for (const position of [...positions].sort((a, b) => a - b)) {
            const message = entry.session.messages[position]
            if (message.role === 'user' && message.clientId !== undefined) bubbles.push(message)
          }
        }
        patchPendingSteer(key, (pending) => pending.filter((item) => !ids.includes(item.id)))
        for (const bubble of bubbles) {
          dispatchTo(key, { type: 'DROP_UNCOMMITTED_USER', clientId: bubble.clientId! })
        }
        const texts = [...bubbles.map(userBubbleText), ...present.map((item) => item.text)]
        const attachments = takeUnsubmittedAttachments(key, ids)
        if (texts.length > 0 || attachments.length > 0) {
          setState({
            draftRestore: {
              key,
              seq: nextComposerDraftSequence(),
              text: texts.join('\n\n'),
              ...(attachments.length ? { attachments } : {})
            }
          })
        }
      }
      if (oo?.error) {
        dispatchTo(key, { type: 'RECV_EVENT', event: ev })
        resetLive(key)
        if (!evSessionId || pendingFallback || getState().sessions[key]?.session.sessionId == null)
          releaseNewChatGate(key)
      }
      return
    }

    case 'session.state': {
      // init 전 초안의 채널은 첫 상태 갱신의 세션이다(reducer 와 같은 규칙).
      const fg = foregroundChange(ev, entrySession?.sessionId ?? ev.sessionId)
      if (fg === 'end') {
        const stopReason =
          ev.acp?.sessionUpdate === 'state_update' && ev.acp.state === 'idle'
            ? ev.acp.stopReason
            : undefined
        const commitLive = stopReason !== 'cancelled' && stopReason !== 'error'
        patchEntry(key, (entry) => {
          const committed =
            commitLive && entry.live.text !== ''
              ? chatReducer(entry.session, {
                  type: 'COMMIT_PENDING_TEXT',
                  text: entry.live.text,
                  messageKey: entry.live.textKey
                })
              : entry.session
          const session = chatReducer(committed, { type: 'RECV_EVENT', event: ev })
          const live =
            entry.live.text !== '' ||
            entry.live.reasoning !== '' ||
            entry.live.textKey !== undefined ||
            entry.live.reasoningKey !== undefined
              ? EMPTY_LIVE
              : entry.live
          return session === entry.session && live === entry.live
            ? entry
            : { ...entry, session, live }
        })
        // ΔV3(R8): 세션 완료 표시는 끝남(결과가 정상 끝)일 때만 — 중단·실패는 완료가 아니다.
        if (
          commitLive &&
          ev.sessionId &&
          key === ev.sessionId &&
          entrySession?.sessionId === ev.sessionId
        ) {
          for (const listener of turnEndListeners) listener(ev.sessionId)
        }
        if (!evSessionId || pendingFallback || getState().sessions[key]?.session.sessionId == null)
          releaseNewChatGate(key)
        return
      }
      dispatchTo(key, { type: 'RECV_EVENT', event: ev })
      if (ev.oo?.error && !ev.acp) {
        resetLive(key)
        if (!evSessionId || pendingFallback || getState().sessions[key]?.session.sessionId == null)
          releaseNewChatGate(key)
      }
      return
    }

    case 'session.permission': {
      if (ev.oo?.action) {
        if (
          ev.oo.action.kind === 'plan_review' &&
          key === getState().activeKey &&
          key === useRightPanelStore.getState().session.key &&
          useRightPanelStore.getState().stack.length
        )
          panelActions.tile('plan')
        dispatchTo(key, { type: 'RECV_EVENT', event: ev })
        if (ev.sessionId && key === ev.sessionId && entrySession?.sessionId === ev.sessionId) {
          for (const listener of responseRequestListeners) listener(ev.sessionId)
        }
        return
      }
      dispatchTo(key, { type: 'RECV_EVENT', event: ev })
      return
    }

    case 'session.info': {
      dispatchTo(key, { type: 'RECV_EVENT', event: ev })
      if (promotedNewChat) {
        const session = getState().sessions[key]?.session
        if (
          session?.sessionId === ev.sessionId &&
          (session.pendingAsks.length > 0 ||
            session.pendingPlanReview !== null ||
            session.pendingToolApprovals.length > 0)
        ) {
          for (const listener of responseRequestListeners) listener(ev.sessionId)
        }
      }
      if (ev.oo?.patch && key === getState().activeKey) {
        void settingsApi.set({ lastSessionId: ev.sessionId })
      }
      return
    }

    default:
      dispatchTo(key, { type: 'RECV_EVENT', event: ev })
  }
}

// 스트리밍 델타 코얼레서 — 델타는 rAF 한 틱마다 모아 receiveDeltaBatch로 비운다.
// 단일 FIFO 버퍼가 세션 간 순서도 보존하며, 키 라우팅이 스테일 오염을 막으므로 세션
// 전환 시 dispose 하지 않는다(비활성 세션의 백그라운드 누적 유지). dispose 는 언마운트만.
const coalescer = createEventCoalescer(
  { emit: receive, emitDeltaBatch: receiveDeltaBatch },
  {
    schedule: (cb) => requestAnimationFrame(cb),
    cancel: (h) => cancelAnimationFrame(h)
  }
)

// IPC 인바운드 이벤트 1개 라우팅(코얼레서 경유). ChatProvider 부트스트랩이 구독을 연결한다.
// 보내는 중 메시지를 거절처럼 푼다(0360 R7 · H3): 버블을 지우고 글(과 첨부)을 입력창으로 되돌린다.
// 호스트가 죽어 `prompt.accepted` 도 `prompt.cancelled` 도 오지 않으므로 store 가 같은 자리에서 한다.
function dropPendingSends(key: string): void {
  const entry = getState().sessions[key]
  if (!entry) return
  const bubbles = entry.session.messages.filter(
    (message) =>
      message.role === 'user' && message.pending === true && message.clientId !== undefined
  )
  if (bubbles.length === 0) return
  const ids = bubbles.map((bubble) => bubble.clientId!)
  for (const clientId of ids) dispatchTo(key, { type: 'DROP_UNCOMMITTED_USER', clientId })
  const attachments = takeUnsubmittedAttachments(key, ids)
  setState({
    draftRestore: {
      key,
      seq: nextComposerDraftSequence(),
      text: bubbles.map(userBubbleText).join('\n\n'),
      ...(attachments.length ? { attachments } : {})
    }
  })
}

// 호스트 수명 통지 (0324 AC29′·AC33′).
// - 실행 프로세스(에이전트 호스트)가 죽었다: 받은 이벤트를 먼저 반영하고, 진행 중이던 세션마다 턴을
//   오류로 끝내 입력을 다시 받는다. 그 호스트가 보낼 마감 이벤트는 오지 않는다.
// - 죽었던 호스트가 다시 붙었다: 활성 세션을 다시 읽는다(진행 중이면 캐시가 이긴다 — loadSession).
export function onHostLifecycle(event: HostLifecycleEvent): void {
  if (event.kind === 'exited') {
    if (event.host !== 'agent') return
    coalescer.flush()
    const error = {
      category: 'stream_error',
      message: i18n.t('errors.agentHostLost'),
      retryable: true
    } as const
    for (const key of Object.keys(getState().sessions)) {
      // 보내는 중 버블을 지우기 전에 HOST_LOST 를 보낸다 — 리듀서가 보내는 중을 보고 오류를 세운다(0360 R7 · ΔV4).
      dispatchTo(key, { type: 'HOST_LOST', error })
      dropPendingSends(key)
    }
    return
  }
  const active = getActiveChatSession()
  if (active.sessionId)
    void loadSession(active.sessionId, active.title ?? null, { revalidate: true })
}

export function ingestChatEvent(ev: SessionEvent): void {
  // rAF를 기다리는 델타도 이미 수신한 live 데이터다. load가 먼저 완료되어도 덮지 않는다.
  const key = ev.sessionId ? ev.sessionId : getState().activeKey
  const loading = sessionLoads.get(key)
  if (loading) loading.liveChanged = true
  coalescer.push(ev)
}

// 단일 send(0067 AC5 → 0068 표시 계약 수정) — 예약(held)/즉시 flush 판정은 여전히 main
// 소관이지만, *표시* 는 턴 상태로 가른다: 턴을 여는 메시지(idle·새 세션)는 **낙관 커밋**
// (정식 버블 즉시, clientId 로 echo 커밋과 멱등 합류), busy 예약(steer)만 pending 항목
// (연회색/기울임)으로 시작해 echo 커밋이 승격한다. 0067 의 전면 pending-first 는 랜딩 전환
// 지연·답변 중 위치 점프를 만들어 폐기(0068 버그 리포트).
function send(
  text: string,
  attachments: ComposerAttachment[] = [],
  attachmentViews: AttachmentView[] = [],
  requirements: DiffRequirementAnchor[] = []
): boolean {
  const trimmed = text.trim()
  const cur = getActiveChatSession()
  if (trimmed === '' || cur.loadingSession) return false
  if (!requirementsBelongToCurrentSession(requirements, cur.sessionId)) return false
  // 발신 앵커 정규화는 **진입에서 한 번**이다 — 아래 세 발신 지점(새 세션 payload · 예약
  // 항목 · resume payload)이 각자 `.map` 을 걸고 있었고, 새 발신 경로가 하나 빠뜨리면 앵커가
  // 들고 온 여분 필드가 그대로 나간다(0218 r2).
  const anchors = requirements.map(wireDiffRequirementAnchor)

  if (cur.sessionId == null) {
    // 새 세션 첫 턴 진행 중(id 미발급)엔 예약 큐 키가 없다 — main 가드와 대칭으로 거부. 보내는 중도 보내기 진행이다(R7).
    if (sendingInFlight(cur)) return false
    const activeKey = getState().activeKey
    // 세션 전에 실패한 초안의 재전송은 같은 draft 키를 쓴다 — `/new/<draft 키>` URL이 그 키를
    // 가리킨다(0337 D-007). 첫 전송(`__new__`)과 이어가기 초안은 새 키를 받는다.
    const draftKey =
      activeKey.startsWith('draft:') && getState().sessions[activeKey]?.clientKey === activeKey
        ? activeKey
        : `draft:${crypto.randomUUID()}`
    const requestId = crypto.randomUUID()
    const payload: SendChatMessage = {
      agentKind: cur.agentKind,
      ...(cur.backend ? { backend: cur.backend } : {}),
      ...(cur.harnessAgent ? { harnessAgent: cur.harnessAgent } : {}),
      ...(cur.modelVariant ? { modelVariant: cur.modelVariant } : {}),
      sessionId: null,
      projectId: cur.pendingProjectId,
      text: trimmed,
      permissionMode: cur.permissionMode,
      providerKey: cur.providerKey,
      modelFamily: cur.modelFamily,
      effort: cur.effort,
      attachments: [...attachments],
      attachmentViews: [...attachmentViews],
      ...(anchors.length > 0 ? { requirements: anchors } : {}),
      cwd: cur.cwd,
      ...(cur.worktreeIsolation ? { worktreeIsolation: true } : {}),
      // 유예된 기준 브랜치는 격리와 **함께만** 실린다 — schema 가 그 조합을 강제한다(0210).
      ...(cur.worktreeIsolation && cur.worktreeBaseRef != null
        ? { worktreeBaseRef: cur.worktreeBaseRef }
        : {}),
      // 컴포저 참조 경로 칩(CLI `/add-dir` 대응) — cwd 와 함께 새 세션 출생 시 고정된다.
      ...(cur.extraDirs.length > 0 ? { extraDirs: [...cur.extraDirs] } : {}),
      // 0067 AC9 — draft 키를 main 의 세션-이전 큐 키로 전달(init 에서 실 id 로 rekey).
      clientKey: draftKey,
      clientRequestId: requestId,
      // fork draft(0064) 첫 전송 = 물질화 트리거. main 이 SDK forkSession 으로 새 id 를
      // 발급받고 display 복사 + lineage 를 남긴다.
      ...(cur.forkFrom != null ? { forkFrom: cur.forkFrom } : {}),
      // 0127 — draft 생성 시점 언어 스냅샷 동봉: main initialTitle 이 draft 제목과 같은 언어로
      // 조립되게 한다(생성↔전송 사이 settings.language 변경 race 차단).
      ...(cur.forkFrom != null && cur.continuityLang != null
        ? { continuityLang: cur.continuityLang }
        : {})
    }
    let shouldDispatch = false
    setState((s) => {
      const entry = s.sessions[activeKey]
      if (!entry || entry.session.sessionId != null) return s
      const nextEntry: SessionEntry = {
        ...entry,
        clientKey: draftKey,
        ...(attachments.length ? { unsubmittedAttachments: { [requestId]: attachments } } : {}),
        // 보류 버블(0360 D-004 · R5) — 첫 메시지가 즉시 제자리에 보류('보내는 중')로 서고
        // 랜딩→transcript 전환을 즉시 트리거한다. 진행 표시는 running 에서 켠다.
        session: chatReducer(entry.session, {
          type: 'APPEND_COMMITTED_USER_MESSAGE',
          text: trimmed,
          clientId: requestId,
          pending: true,
          requirements,
          ...(attachmentViews.length > 0 ? { attachmentViews: [...attachmentViews] } : {})
        }),
        live: EMPTY_LIVE,
        pendingSteer: entry.pendingSteer ?? []
      }
      const sessions = { ...s.sessions }
      delete sessions[activeKey]
      sessions[draftKey] = nextEntry
      // 새-채팅 슬롯에서 보낸 경우에만 슬롯을 재생성한다 — fork draft(draft: 키) 전송이
      // 기존 __new__ 슬롯(사용자의 모델/모드 선택)을 리셋하지 않게.
      if (activeKey === NEW_CHAT_KEY) sessions[NEW_CHAT_KEY] = freshEntry(cur.pendingProjectId)
      const gate = newChatGate(s, draftKey, payload)
      shouldDispatch = gate.dispatch
      return { sessions, activeKey: draftKey, ...gate.patch }
    })
    if (shouldDispatch) sendNewChatPayload(payload)
    return true
  }

  // 스냅샷은 1회만 읽는다 — sendKey 와 pendingCount 가 서로 다른 시점의 store 를 보면
  // "다른 세션의 잔여 수" 로 예약 판정이 갈릴 수 있다.
  const snapshot = getState()
  const sendKey = snapshot.activeKey
  const requestId = crypto.randomUUID()
  // 0143: listen 대기(listening) 중에도 main 세션은 busy(턴-후 루프 진행 중) — steer 예약
  // 경로로 보내야 이중 렌더가 없다.
  const busy = sessionBusy(cur)
  // 0153: 예약 경로 판정은 busy 보다 넓다 — **미확정 예약이 남아 있으면** 지금 보내는 메시지는
  // 반드시 그 뒤에 커밋되므로 대기 줄에 선다.
  const queueAsPending = shouldQueueAsPending({
    inflight: sendingInFlight(cur),
    listening: sessionListening(cur),
    pendingCount: snapshot.sessions[sendKey]?.pendingSteer?.length ?? 0
  })
  // 0119: busy 중 provider 경계를 넘는 모델이 선택돼 있으면 steer 예약을 거부한다. 보내는 중도 보내기 진행이다(R7).
  if (
    steerBlockedByProviderBoundary({
      inflight: busy || sendingInFlight(cur),
      turnProviderKey: cur.turnProviderKey,
      selectedProviderKey: cur.providerKey
    })
  ) {
    return false
  }
  if (attachments.length)
    patchEntry(sendKey, (entry) => ({
      ...entry,
      unsubmittedAttachments: { ...entry.unsubmittedAttachments, [requestId]: attachments }
    }))
  if (!queueAsPending) {
    // 보류 버블(0360 D-004 · R5) — 보낸 직후 제자리에 '보내는 중' 버블이 서고,
    // 진행 표시는 running 에서 켠다. 처리기 삽입 확인(`prompt.accepted`)이 정식 버블로 바꾼다.
    resetLive(sendKey)
    dispatchActive({
      type: 'APPEND_COMMITTED_USER_MESSAGE',
      text: trimmed,
      clientId: requestId,
      pending: true,
      requirements,
      ...(attachmentViews.length > 0 ? { attachmentViews: [...attachmentViews] } : {})
    })
  } else {
    // 예약(steer) — pending 항목(연회색/기울임)으로 시작, 진행 중 턴 상태는 불변.
    patchPendingSteer(sendKey, (pending) => [
      ...pending,
      {
        id: requestId,
        text: trimmed,
        createdAt: Date.now(),
        requirements: anchors
      }
    ])
  }
  // fire-and-forget — 정상 턴 에러는 main 이 session.state/prompt.cancelled 로 surface 한다.
  void chatApi
    .send({
      agentKind: cur.agentKind,
      ...(cur.backend ? { backend: cur.backend } : {}),
      ...(cur.harnessAgent ? { harnessAgent: cur.harnessAgent } : {}),
      ...(cur.modelVariant ? { modelVariant: cur.modelVariant } : {}),
      sessionId: cur.sessionId,
      projectId: null,
      text: trimmed,
      permissionMode: cur.permissionMode,
      providerKey: cur.providerKey,
      modelFamily: cur.modelFamily,
      effort: cur.effort,
      attachments,
      attachmentViews,
      ...(anchors.length > 0 ? { requirements: anchors } : {}),
      cwd: null,
      clientRequestId: requestId
    })
    .catch((err) => {
      ingestChatEvent({ type: 'prompt.cancelled', sessionId: sendKey, oo: { ids: [requestId] } })
      if (!busy) dispatchTo(sendKey, { type: 'CANCEL_CHAT' })
      reportError({ event: 'chat.send.rejected', scope: 'chat', title: 'sendFailed', error: err })
    })
  return true
}

// 확정된 Work 세션의 추가 폴더는 명시 IPC로 저장하고 캡처한 대상에만 반영한다.
async function addSessionDirectory(
  target: { key: string; sessionId: string },
  directory: string
): Promise<AddSessionDirectoryResult> {
  const state = getState()
  const session = state.sessions[target.key]?.session
  if (!session || session.sessionId !== target.sessionId) return { ok: false, reason: 'not-found' }
  if (state.activeKey !== target.key) return { ok: false, reason: 'not-found' }
  if (!sessionContextPolicy(session.agentKind, session.backend).allowDirectoryUpdates)
    return { ok: false, reason: 'not-work' }
  if (sessionBusy(session) || session.loadingSession) return { ok: false, reason: 'busy' }
  try {
    const result = await sessionApi.addDirectory({ sessionId: target.sessionId, directory })
    if (result.ok)
      dispatchTo(target.key, {
        type: 'SYNC_SESSION_EXTRA_DIRS',
        sessionId: target.sessionId,
        extraDirs: result.extraDirs
      })
    return result
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

function addExtraDir(dir: string): void {
  patchPendingSession((session) => chatReducer(session, { type: 'ADD_EXTRA_DIR', dir }))
}

function removeExtraDir(dir: string): void {
  patchPendingSession((session) => chatReducer(session, { type: 'REMOVE_EXTRA_DIR', dir }))
}

// 세션 id 가 발급되기 전(랜딩)의 활성 엔트리에만 리듀서를 적용한다. 확정된 세션은 무시 —
// cwd·참조 경로는 세션 출생 시 고정이라 뒤늦은 수정이 main 과 어긋나면 안 된다.
function patchPendingSession(apply: (session: ChatState) => ChatState): void {
  patchEntry(getState().activeKey, (entry) => {
    if (entry.session.sessionId != null) return entry
    const session = apply(entry.session)
    return session === entry.session ? entry : { ...entry, session }
  })
}

function setPendingCwd(cwd: string): void {
  if (getState().sessions[getState().activeKey]?.session.sessionId != null) return
  patchEntry(getState().activeKey, (entry) => {
    const session = chatReducer(entry.session, { type: 'SET_CWD', cwd })
    return { ...entry, session, ...(isFilesystemRoot(cwd) ? {} : { cwdSelected: true }) }
  })
  if (!isFilesystemRoot(cwd)) rememberPendingCwd(cwd)
}

function capturePendingProjectTarget(): PendingProjectTarget | null {
  const { activeKey, sessions } = getState()
  const entry = sessions[activeKey]
  if (
    !entry ||
    entry.draftGeneration === undefined ||
    entry.session.sessionId != null ||
    entry.session.loadingSession ||
    sessionBusy(entry.session)
  )
    return null
  return { key: activeKey, draftGeneration: entry.draftGeneration }
}

function selectPendingProject(
  selection: { cwd: string; projectId: string | null },
  target: PendingProjectTarget
): boolean {
  const current = capturePendingProjectTarget()
  if (
    !current ||
    current.key !== target.key ||
    current.draftGeneration !== target.draftGeneration ||
    (selection.projectId !== null && deletedProjectIds.has(selection.projectId))
  )
    return false
  patchEntry(target.key, (entry) => ({
    ...entry,
    session: chatReducer(entry.session, { type: 'SET_CWD', ...selection }),
    ...(isFilesystemRoot(selection.cwd) ? {} : { cwdSelected: true, projectCwdInitialized: true })
  }))
  if (isFilesystemRoot(selection.cwd)) return false
  rememberPendingCwd(selection.cwd)
  return true
}

function rememberPendingCwd(cwd: string): void {
  cwdCache = cwd
  cwdSelectionRevision++
  void settingsApi.set({ lastCwd: cwd }).catch((error) =>
    reportError({
      event: 'chat.cwd-preference.save-failed',
      scope: 'chat',
      title: 'saveFailed',
      error
    })
  )
}

function initializeProjectCwd(projectId: string, cwd: string | null): void {
  patchEntry(getState().activeKey, (entry) => {
    if (
      entry.session.sessionId != null ||
      entry.session.pendingProjectId !== projectId ||
      entry.projectCwdInitialized ||
      entry.cwdSelected ||
      entry.session.messages.length > 0
    )
      return entry
    return {
      ...entry,
      projectCwdInitialized: true,
      session: { ...entry.session, cwd: cwd ?? cwdCache }
    }
  })
}

function setWorktreeIsolation(enabled: boolean): void {
  patchPendingSession((session) =>
    chatReducer(session, { type: 'SET_WORKTREE_ISOLATION', enabled })
  )
}

// 격리 중 브랜치 칩이 고른 값. checkout 을 부르지 않고 draft 만 옮긴다(0210 D-101).
function setWorktreeBaseRef(branch: string | null): void {
  patchPendingSession((session) => chatReducer(session, { type: 'SET_WORKTREE_BASE_REF', branch }))
}

// 구 steer() 는 send() 로 흡수(0067 AC5) — busy/idle 판정은 main 소관, renderer 는 단일 send.

function sendSteerNow(): void {
  const state = getState()
  const key = state.activeKey
  const sessionId = state.sessions[key]?.session.sessionId
  if (!sessionId) return
  const requested = new Map(
    (state.sessions[key].pendingSteer ?? [])
      .filter((item) => item.submitted !== true && item.sendNowRequested !== true)
      .map((item) => [item.id, item.sendNowRequested])
  )
  if (requested.size === 0) return
  patchPendingSteer(key, (pending) =>
    pending.map((item) => (requested.has(item.id) ? { ...item, sendNowRequested: true } : item))
  )
  void chatApi.sendSteerNow({ sessionId }).catch((err) => {
    // 요청 뒤 추가·취소·커밋된 항목과 다른 세션은 손대지 않는다.
    patchPendingSteer(key, (pending) =>
      pending.map((item) =>
        requested.has(item.id) ? { ...item, sendNowRequested: requested.get(item.id) } : item
      )
    )
    reportError({
      event: 'chat.steer-send-now.rejected',
      scope: 'chat',
      title: 'actionFailed',
      error: err
    })
  })
}

function cancelSteer(id: string): string | null {
  const cur = getActiveChatSession()
  if (!cur.sessionId) return null
  const key = getState().activeKey
  let text: string | null = null
  patchPendingSteer(key, (pending) => {
    const found = pending.find((item) => item.id === id)
    text = found?.text ?? null
    return pending.filter((item) => item.id !== id)
  })
  void chatApi.cancelSteer({ sessionId: cur.sessionId, id }).catch((err) =>
    reportError({
      event: 'chat.steer-cancel.rejected',
      scope: 'chat',
      title: 'actionFailed',
      error: err
    })
  )
  return text
}

// 세션 전체 중단(0151 r2) — Stop 잔여가 있을 때만 UI 가 노출한다. 런타임 폐기라 백그라운드
// 서브에이전트도 함께 종료된다. main 이 message.cancelled + residualCount 0 snapshot을 회신.
function discardSession(): void {
  const cur = getActiveChatSession()
  if (!cur.sessionId) return
  void chatApi.discardSession(cur.sessionId).catch((err) =>
    reportError({
      event: 'chat.session-discard.rejected',
      scope: 'chat',
      title: 'actionFailed',
      error: err
    })
  )
}

function cancel(): void {
  const s = getState()
  const activeKey = s.activeKey
  if (s.newChatQueue.some((item) => item.key === activeKey)) {
    setState((st) => {
      const sessions = { ...st.sessions }
      delete sessions[activeKey]
      return {
        sessions: { ...sessions, [NEW_CHAT_KEY]: sessions[NEW_CHAT_KEY] ?? freshEntry() },
        activeKey: NEW_CHAT_KEY,
        newChatQueue: st.newChatQueue.filter((item) => item.key !== activeKey)
      }
    })
    void settingsApi.set({ lastSessionId: null })
    return
  }

  const sid = getActiveChatSession().sessionId
  if (sid) void chatApi.cancel(sid)
  dispatchActive({ type: 'CANCEL_CHAT' })
}

// 작업 타일의 background 작업 단위 중단 — 활성 세션의 진행 중 턴에서 한 Agent 도구만
// 멈춘다(turn 계속). 0204 D-005: 클릭은 **요청**이고 확정은 SDK 정착이 준다.
//
//   클릭 → '중단 중' 표시 → main 이 stopTask → task_notification(stopped) → '중단됨'
//                        ↘ 요청 실패(invoke reject) → '진행 중' 복구 + 사유 표시
//
// 확정이 오지 않아도 main watchdog 이 합성 정착하므로 '중단 중' 은 고착되지 않는다(D-006).
function stopTask(toolUseId: string): void {
  const sid = getActiveChatSession().sessionId
  if (!sid) return
  const target = getState().activeKey
  dispatchTo(target, { type: 'TASK_STOP_REQUESTED', toolUseId })
  void chatApi.stopSubagent(sid, toolUseId).catch((err: unknown) => {
    // 문구는 만들지 않는다 — 카탈로그 키 해석은 렌더의 몫이고, 여기서는 main 이 준 원문만 싣는다.
    const detail = err instanceof Error ? err.message : String(err ?? '')
    dispatchTo(target, { type: 'TASK_STOP_FAILED', toolUseId, ...(detail ? { detail } : {}) })
  })
}

// 작업/백그라운드 타일의 foreground → background 전환(0212 R-07). 중단과 다른 축이다 — 작업은
// 계속 돌고 **턴이 기다리는 것만** 그만둔다.
//
//   클릭 → 버튼 즉시 감춤(중복 클릭 차단) → main 이 backgroundTasks(toolUseId)
//                                       ↘ 실패/false → 버튼 복구 + 사유 표시
//
// 중단과 달리 정착을 기다리지 않는다 — SDK 가 즉시 boolean 을 준다. 성공하면 blocking 도구가
// 런치 영수증(async_launched)으로 즉시 회신하므로 그 관측이 버튼을 영구히 없앤다.
function backgroundTask(toolUseId: string): void {
  const sid = getActiveChatSession().sessionId
  if (!sid) return
  const target = getState().activeKey
  dispatchTo(target, { type: 'TASK_BACKGROUND_REQUESTED', toolUseId })
  void chatApi.backgroundSubagent(sid, toolUseId).catch((err: unknown) => {
    // 문구는 만들지 않는다 — 카탈로그 키 해석은 렌더의 몫이고, 여기서는 main 이 준 원문만 싣는다.
    const detail = err instanceof Error ? err.message : String(err ?? '')
    dispatchTo(target, { type: 'TASK_BACKGROUND_FAILED', toolUseId, ...(detail ? { detail } : {}) })
  })
}

// 토글 선택만 랜딩 기억의 입력이다(0228 D-001) — 리듀서가 실제로 받아들였을 때만 영속한다.
// 잠긴 대화에서 누른 버튼이 다음 실행의 랜딩을 바꾸면 "마지막으로 선택된 버튼"이 아니게 된다.
function setAgentKind(kind: AgentKind): void {
  dispatchActive({ type: 'SET_AGENT_KIND', kind })
  if (getActiveChatSession().agentKind !== kind) return
  landingAgentKind = kind
  void settingsApi.set({ lastAgentKind: kind })
}

function newChat(projectId: string | null = null, cwd?: string | null): void {
  cancelSearchRequest()
  setState((s) => ({
    sessions: { ...s.sessions, [NEW_CHAT_KEY]: freshEntry(projectId, cwd) },
    activeKey: NEW_CHAT_KEY
  }))
  void settingsApi.set({ lastSessionId: null })
}

// ── 0064 continuity — fork draft / handoff ──────────────────────────────────

const isContinuityDraft = (e: SessionEntry): boolean =>
  e.session.sessionId == null && (e.session.forkFrom != null || e.session.handoffFrom != null)

// nav(최근 대화)에서 draft 행을 클릭해 활성화한다(0064 r4). 반환값 = 부모 세션 id —
// 호출자(app 셸)가 /chat/<부모> 로 navigate 해 라우트 싱크의 draft 가드(소스-URL 한정)와
// 정합을 맞춘다. draft 가 아니거나 없으면 null.
// `/new/<draft 키>` 진입 — 세션 없는 새 대화 초안(이어가기 아님)이 있으면 활성화한다(0337 D-007).
function activateDraft(key: string): boolean {
  const s = getState()
  const e = s.sessions[key]
  if (!e || !key.startsWith('draft:') || e.session.sessionId != null || isContinuityDraft(e))
    return false
  if (s.activeKey !== key) setState({ activeKey: key })
  return true
}

function activateContinuityDraft(key: string): string | null {
  const s = getState()
  const e = s.sessions[key]
  if (!e || !isContinuityDraft(e)) return null
  if (s.activeKey !== key) setState({ activeKey: key })
  return e.session.forkFrom ?? e.session.handoffFrom
}

// nav 행 삭제 = draft 폐기(메모리 전용 — 영속 흔적 0). 전송 진행/대기(pending·queue) 중이면
// 승격 게이트가 꼬이므로 거부한다. 활성 draft 였다면 부모 세션 엔트리로 복귀한다 —
// draft 는 /chat/<부모> URL 위에 얹힌 파생 뷰라 URL 은 이미 부모를 가리킨다(라우트 불변).
function discardContinuityDraft(key: string): boolean {
  const s = getState()
  const e = s.sessions[key]
  if (!e || !isContinuityDraft(e)) return false
  if (s.pendingNewChatKey === key || s.newChatQueue.some((q) => q.key === key)) return false
  const parent = e.session.forkFrom ?? e.session.handoffFrom
  setState((st) => {
    const rest = { ...st.sessions }
    delete rest[key]
    if (st.activeKey !== key) return { sessions: rest }
    if (parent && rest[parent]) return { sessions: rest, activeKey: parent }
    return {
      sessions: { ...rest, [NEW_CHAT_KEY]: rest[NEW_CHAT_KEY] ?? freshEntry() },
      activeKey: NEW_CHAT_KEY
    }
  })
  return true
}

// 같은 부모의 미전송 draft 를 새 draft 생성 전에 정리한다(중복 nav 행 방지) — 활성/전송
// 대기(pending·queue) 엔트리는 보존. r4 부터 draft 는 다른 세션으로 이탈해도 nav 행으로
// 살아남고(fork 클릭 = nav 즉시 추가), 폐기는 명시 삭제(discard) 또는 같은 부모 재생성
// 교체로만 일어난다. 취소 = no-op 불변식은 유지 — draft 는 메모리 전용이라 영속 흔적 0.
function pruneUnsentContinuityDrafts(parentSessionId: string): void {
  setState((s) => {
    const stale = Object.entries(s.sessions).filter(
      ([key, e]) =>
        key !== s.activeKey &&
        key !== s.pendingNewChatKey &&
        !s.newChatQueue.some((q) => q.key === key) &&
        e.session.sessionId == null &&
        (e.session.forkFrom === parentSessionId || e.session.handoffFrom === parentSessionId)
    )
    if (stale.length === 0) return s
    const sessions = { ...s.sessions }
    for (const [key] of stale) delete sessions[key]
    return { sessions }
  })
}

// 제목 마커 — **영속 데이터라 uiLocale i18n 비대상**(0097 D3 유지). 0127 부터 언어는 draft
// 생성 시점의 settings.language 스냅샷(ko/en 2종)으로 결정하고, 마커·조립은 main 과 공용인
// shared/continuity-lang 의 continuityTitle 단일 조립점을 쓴다. draft↔물질화의 문자열 일치는
// send payload 의 continuityLang 스냅샷(부재 시 main 이 settings 파생 폴백)으로 보장한다.

// 선호 언어(settings.language) 캐시 — 부트스트랩 1회 조회(cwdCache 동형). draft 생성 시점
// 스냅샷 소스이며, 미시드(부트 직후 수 ms)면 ko 폴백(스키마 기본 '한국어' 정합).
let languageCache: string | null = null

// fork/handoff draft 공통 시드 — 원본 세션의 정체성·설정 메타 승계 + 마커 제목(0065 dedup).
// 제목은 main 의 DB 초기 제목(initialTitle)과 같은 형식이어야 물질화 후 표시가 이어진다.
function continuityDraftSession(src: ChatState, kind: 'fork' | 'handoff'): ChatState {
  const lang = continuityLangFor(languageCache ?? undefined)
  return {
    ...initialChatState,
    transcriptChanges: newTranscriptChanges(),
    agentKind: src.agentKind,
    agentKindLocked: true,
    title: continuityTitle(kind, lang, src.title?.trim() || src.sessionId!.slice(0, 8)),
    continuityLang: lang,
    cwd: src.cwd,
    pendingProjectId: src.projectId,
    projectId: src.projectId,
    providerKey: src.providerKey,
    modelFamily: src.modelFamily,
    modelAlias: src.modelAlias,
    effort: src.effort,
    permissionMode: src.permissionMode,
    lineageParentTitle: src.title
  }
}

// 분기(fork) draft 생성 — 활성(확정) 세션의 transcript 를 읽기전용 clone 으로 프리필한
// draft 엔트리를 만들고 전환만 한다. DB·런타임·IPC 0(뷰만) — 물질화는 첫 보내기(send 의
// forkFrom 분기)에서. 생성 즉시 nav '최근 대화' 에 draft 행으로 노출된다(r4) — 이탈해도
// 살아남고, 같은 부모의 이전 미전송 draft 는 여기서 교체 정리된다.
function startForkDraft(): boolean {
  const s = getState()
  const src = s.sessions[s.activeKey]?.session
  if (
    !src?.sessionId ||
    src.loadingSession ||
    !HARNESS_CAPABILITIES[src.backend ?? 'claude'].continuity
  )
    return false
  pruneUnsentContinuityDrafts(src.sessionId)
  const draftKey = `draft:${crypto.randomUUID()}`
  const parentPage = s.sessions[s.activeKey].history
  const draft: SessionEntry = {
    ...(parentPage
      ? {
          history: {
            ...parentPage,
            sourceSessionId: src.sessionId,
            openGeneration: ++historyOpenGeneration,
            beforeState: undefined
          }
        }
      : {}),
    session: {
      ...continuityDraftSession(src, 'fork'),
      historyComplete: src.historyComplete,
      // fork 는 원본 컨텍스트를 그대로 갖고 시작하므로 도넛(lastTelemetry)도 승계한다.
      // 사용량 기준 provider(0186)도 같은 이유로 함께 승계한다 — 안 하면 fork 직후 주/월 바가
      // 사라졌다가 첫 턴이 끝나야 돌아온다.
      lastTelemetry: src.lastTelemetry,
      lastTelemetryProviderKey: src.lastTelemetryProviderKey,
      // 프리필 원본 이력 끝에 '분기된 지점' 구분선을 합성한다(r5 피드백 3) — 물질화 시
      // main(materializeContinuityArrival)이 같은 위치에 fork_boundary 파트를 영속하므로
      // 라이브 draft 와 재로드 표시가 일치한다.
      messages: [
        ...src.messages,
        ...(src.messages.length > 0
          ? [
              {
                id: rendererMessageId(crypto.randomUUID()),
                role: 'assistant' as const,
                createdAt: Date.now(),
                parts: [{ type: 'fork_boundary' as const }]
              }
            ]
          : [])
      ],
      forkFrom: src.sessionId
    },
    live: EMPTY_LIVE,
    subagentMeta: EMPTY_SUBAGENT_META,
    pendingSteer: []
  }
  setState((st) => ({
    sessions: { ...st.sessions, [draftKey]: draft },
    activeKey: draftKey
  }))
  return true
}

// 분리 시작 — 보고 있는 대화를 바꾸지 않고 새 대화의 첫 턴을 보낸다(예약 프롬프트가 쓴다).
// 직렬화와 낙관 커밋은 `send` 의 새 세션 경로와 같고, 다른 점은 `activeKey` 를 건드리지 않는
// 것 하나다. 세션 id 가 발급되면 resolve, 발급 전에 턴이 끝나면 reject 한다.
function startDetachedChat(input: {
  projectId: string
  text: string
  execution: PromptExecution
}): Promise<{ sessionId: string }> {
  const text = input.text.trim()
  if (text === '') return Promise.reject(new Error('empty_text'))
  const { execution } = input
  const draftKey = `draft:${crypto.randomUUID()}`
  const requestId = crypto.randomUUID()
  const settings = {
    backend: execution.backend,
    agentKind: execution.agentKind,
    permissionMode: execution.permissionMode,
    providerKey: execution.providerKey,
    modelFamily: execution.modelFamily,
    // 노력 미지정은 키를 싣지 않는다(= 모델 기본값).
    ...(execution.effort ? { effort: execution.effort } : {})
  }
  const payload: SendChatMessage = {
    ...settings,
    sessionId: null,
    projectId: input.projectId,
    text,
    attachments: [],
    attachmentViews: [],
    // 작업 폴더는 main 이 프로젝트에서 파생한다.
    cwd: null,
    clientKey: draftKey,
    clientRequestId: requestId
  }
  const base = freshEntry(input.projectId)
  const draft: SessionEntry = {
    ...base,
    clientKey: draftKey,
    session: chatReducer(
      { ...base.session, ...settings },
      {
        type: 'APPEND_COMMITTED_USER_MESSAGE',
        text,
        clientId: requestId,
        pending: true
      }
    )
  }
  let shouldDispatch = false
  setState((s) => {
    const gate = newChatGate(s, draftKey, payload)
    shouldDispatch = gate.dispatch
    return { sessions: { ...s.sessions, [draftKey]: draft }, ...gate.patch }
  })
  const started = detachedStartOutcome(draftKey)
  if (shouldDispatch) sendNewChatPayload(payload)
  return started
}

// 분리 시작한 draft 의 결말을 스토어에서 읽는다. 승격은 엔트리를 세션 id 키로 옮기되
// `clientKey` 를 보존하므로 그것으로 따라간다. 결말이 나면 구독을 끊는다.
function detachedStartOutcome(draftKey: string): Promise<{ sessionId: string }> {
  return new Promise((resolve, reject) => {
    const unsubscribe = useChatStore.subscribe((s) => {
      const draft = s.sessions[draftKey]
      if (draft) {
        // 아직 세션 id 를 기다리는 중 — 보낸 직후는 보류 버블이고 진행은 running 에서 켜진다(0360 D-004).
        const waiting =
          draft.session.error == null &&
          (draft.session.inflight || draft.session.messages.some((m) => m.pending === true))
        if (waiting) return
        reject(new Error(draft.session.error?.message ?? 'start_failed'))
      } else {
        const promoted = Object.entries(s.sessions).find(
          ([, entry]) => entry.clientKey === draftKey
        )
        if (promoted) resolve({ sessionId: promoted[0] })
        else reject(new Error('start_failed'))
      }
      unsubscribe()
    })
  })
}

// 핸드오프 — 클릭 = 즉시 물질화(사용자 정정, plan r2). 빈 draft 엔트리로 전환하고
// handoffFrom send 를 즉시 발행한다(text 는 main 이 /compact 자동 메시지로 조립·대체).
// 자동 메시지는 message.queued(pending)→echo 커밋(message.committed)으로, 압축 완료는
// session.compacted 로 transcript 에 커밋된다(0067).
function startHandoff(): boolean {
  const s = getState()
  const src = s.sessions[s.activeKey]?.session
  // 가드: 확정 세션 + 턴 비진행 + 사용자 턴 2회 이상(Composer 비활성 가드와 이중 방어).
  // 0149 — listen 대기(main 의 턴-후 루프 진행 중)도 busy 로 센다(sessionBusy 단일 정의):
  // 백그라운드 서브에이전트를 기다리는 동안 핸드오프가 열리던 구멍을 막는다.
  if (
    !src?.sessionId ||
    sessionBusy(src) ||
    src.loadingSession ||
    !HARNESS_CAPABILITIES[src.backend ?? 'claude'].continuity
  )
    return false
  if (!hasHandoffHistory(src)) return false
  // 다른 새-채팅 전송이 pending 이면 조용한 큐 대기 대신 거부 — silent stuck 방지(r2).
  if (s.pendingNewChatKey != null) return false
  pruneUnsentContinuityDrafts(src.sessionId)
  const sourceSessionId = src.sessionId
  const draftKey = `draft:${crypto.randomUUID()}`
  // 시드를 payload 앞에 조립 — 생성 시점 언어 스냅샷(continuityLang)을 payload 에 동봉한다(0127).
  const seed = continuityDraftSession(src, 'handoff')
  const payload: SendChatMessage = {
    sessionId: null,
    projectId: src.projectId,
    text: '',
    permissionMode: src.permissionMode,
    providerKey: src.providerKey,
    modelFamily: src.modelFamily,
    effort: src.effort,
    attachments: [],
    attachmentViews: [],
    cwd: null,
    handoffFrom: sourceSessionId,
    ...(seed.continuityLang != null ? { continuityLang: seed.continuityLang } : {}),
    // 0067 AC9 — draft 키 = 세션-이전 큐 키(자동 메시지의 pending 등록·echo 커밋 매칭).
    clientKey: draftKey
  }
  const draft: SessionEntry = {
    session: {
      ...seed,
      inflight: true,
      turnStartedAt: Date.now(),
      handoffFrom: sourceSessionId
    },
    clientKey: draftKey,
    live: EMPTY_LIVE,
    subagentMeta: EMPTY_SUBAGENT_META,
    pendingSteer: []
  }
  setState((st) => ({
    sessions: { ...st.sessions, [draftKey]: draft },
    activeKey: draftKey,
    pendingNewChatKey: draftKey
  }))
  sendNewChatPayload(payload)
  return true
}

// 사이드바 항목 클릭 / 부팅 자동 복원 공통. 캐시가 있어도 재열기는 native 이력을 다시 읽되
// 조회 중 본문·composer·패널을 유지한다. 이미 보고 있는 세션 재클릭은 no-op.
// title 은 사이드바 메타에서 가져오는 낙관적 값 — 부팅 자동 복원 경로에선 생략되면
// 도착한 LoadedSession.title 로 채워진다.
// `revalidate` — 이미 열린 활성 세션도 다시 읽는다(호스트 재연결, 0324 AC33′). 진행 중이면 캐시가 이긴다.
async function loadSession(
  sessionId: string,
  title: string | null = null,
  options: { revalidate?: boolean } = {}
): Promise<void> {
  cancelSearchRequest()
  let s = getState()
  if (s.activeKey !== sessionId && s.sessions[s.activeKey]?.search) {
    leaveSearch(s.activeKey)
    s = getState()
  }
  const existing = s.sessions[sessionId]
  if (
    !options.revalidate &&
    s.activeKey === sessionId &&
    existing &&
    !existing.session.loadingSession
  )
    return
  coalescer.flush()
  if (s.activeKey !== sessionId && s.sessions[s.activeKey]?.history) {
    sessionApi.cancelLoad(s.sessions[s.activeKey]?.history?.sourceSessionId ?? s.activeKey)
    patchEntry(s.activeKey, (entry) =>
      entry.history ? { ...entry, history: { ...entry.history, beforeState: undefined } } : entry
    )
  }
  s = getState()
  const switchingActive = !options.revalidate && s.activeKey !== sessionId
  const nextIntent: EntryIntent | null = switchingActive
    ? { sessionKey: sessionId, cause: 'open', seq: (s.entryIntent?.seq ?? 0) + 1 }
    : s.entryIntent
  const cached = s.sessions[sessionId]
  const hasCachedHistory = cached && !cached.session.loadingSession
  if (hasCachedHistory) {
    setState({ activeKey: sessionId, ...(switchingActive ? { entryIntent: nextIntent } : {}) })
    resolveDeferredBodies(sessionId, cached.session.messages)
    void settingsApi.set({ lastSessionId: sessionId })
  } else if (cached) {
    setState({ activeKey: sessionId, ...(switchingActive ? { entryIntent: nextIntent } : {}) })
  } else {
    const loadingSession = chatReducer(
      { ...initialChatState, cwd: cwdCache },
      { type: 'START_LOAD_SESSION', sessionId, title }
    )
    setState((st) => ({
      sessions: {
        ...st.sessions,
        [sessionId]: {
          session: loadingSession,
          live: EMPTY_LIVE,
          subagentMeta: EMPTY_SUBAGENT_META
        }
      },
      activeKey: sessionId,
      ...(switchingActive ? { entryIntent: nextIntent } : {})
    }))
  }
  // 다른 세션의 첫 본문 로드가 아직 진행 중이면 취소한다(0324 AC17) — 데이터 호스트가 남은 조각을
  // 보내지 않는다. 받은 본문이 없는 자리표시 엔트리라 지운다(다시 열면 새로 읽는다). 캐시가 있는 세션의
  // 재확인·갱신은 건드리지 않는다.
  for (const [otherId, other] of [...sessionLoads]) {
    const entry = getState().sessions[otherId]
    if (otherId === sessionId || !entry?.session.loadingSession) continue
    // 로드 중에 라이브 이벤트가 온 엔트리는 지우지 않는다 — 그 로드 결과는 어차피 버려진다(SD-03).
    if (other.liveChanged || sessionBusy(entry.session)) continue
    sessionApi.cancelLoad(otherId)
    dropSession(otherId)
  }
  const request = { entry: getState().sessions[sessionId], liveChanged: false }
  sessionLoads.set(sessionId, request)
  const isCurrent = (): boolean =>
    sessionLoads.get(sessionId) === request &&
    !!getState().sessions[sessionId] &&
    getState().sessions[sessionId].session.messages === request.entry.session.messages &&
    getState().sessions[sessionId].live === request.entry.live &&
    !request.liveChanged

  let refreshScheduled = false
  try {
    const session = await sessionApi.load(sessionId)
    if (!isCurrent()) return
    if (!session) {
      const wasActive = getState().activeKey === sessionId
      dropSession(sessionId)
      if (wasActive) void settingsApi.set({ lastSessionId: null })
      return
    }
    // Cached live state is authoritative even when its next event has not arrived yet.
    if (hasCachedHistory && sessionBusy(request.entry.session)) return
    dispatchTo(sessionId, {
      type: 'LOAD_SESSION',
      session,
      complete: session.complete ?? true,
      preserveLocalState: !!hasCachedHistory,
      diagnostic: transcriptDiagnostic
    })
    request.entry = getState().sessions[sessionId]
    refreshScheduled = true
    // Two frame callbacks give React a paint opportunity before native I/O starts.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        void refresh()
      })
    )
    void refreshBackgroundState(sessionId)
    if (getState().activeKey === sessionId) void settingsApi.set({ lastSessionId: session.id })
  } catch (error) {
    if (!isCurrent()) return
    if (!hasCachedHistory) dropSession(sessionId)
    reportError({
      event: 'chat.session-load.failed',
      scope: 'chat',
      title: 'sessionOpenFailed',
      error: error
    })
  } finally {
    if (sessionLoads.get(sessionId) === request) {
      if (!refreshScheduled) sessionLoads.delete(sessionId)
      patchEntry(sessionId, (entry) =>
        entry.session.loadingSession
          ? { ...entry, session: { ...entry.session, loadingSession: false } }
          : entry
      )
    }
  }

  async function refresh(): Promise<void> {
    const current = (): boolean =>
      isCurrent() &&
      getState().activeKey === sessionId &&
      !sessionBusy(getState().sessions[sessionId].session)
    try {
      if (!current()) return
      const result = await sessionApi.refresh(sessionId)
      if (!current()) return
      if (result.status === 'updated') {
        dispatchTo(sessionId, {
          type: 'LOAD_SESSION',
          session: result.session,
          complete: result.session.complete ?? true,
          diagnostic: transcriptDiagnostic,
          preserveLocalState: true
        })
      }
    } catch {
      // Native retention or temporary unavailability must not turn a successful DB load into an error.
      // Keep the archive; the next explicit send separately checks whether recovery is necessary.
    } finally {
      if (sessionLoads.get(sessionId) === request) sessionLoads.delete(sessionId)
    }
  }
}

// 세션 제목 동기화(낙관적) — 해당 엔트리가 있으면 활성/비활성 가리지 않고 갱신.
// DB flush 는 sessionsStore.rename 이 담당 — 셸이 두 함수를 모두 호출한다.
function renameSession(sessionId: string, title: string): void {
  const trimmed = title.trim()
  if (trimmed === '') return
  dispatchTo(sessionId, { type: 'RENAME_SESSION', sessionId, title: trimmed })
}

// 외부 변경(삭제 등)으로 엔트리 미러가 무효화됐을 때 폐기 — 다음 진입 시 DB 재로드.
function invalidateSessionCache(sessionId: string): void {
  dropSession(sessionId)
}

// 외부에서 세션이 삭제됐을 때 chat-side 정리 — 엔트리 제거 + 활성 세션이면 새 채팅으로
// 전환. project 컨텍스트가 있으면 그 프로젝트로 새 채팅을 시작.
function handleSessionDeleted(sessionId: string, fallbackProjectId?: string | null): void {
  dropSession(sessionId, fallbackProjectId ?? null)
}

// 프로젝트 삭제는 대화 삭제와 다르다. 활성 선택·본문·live·작업 경로를 유지하고
// 활성/비활성 세션 및 미확정 초안의 프로젝트 연결만 해제한다.
function detachProject(projectId: string): void {
  deletedProjectIds.add(projectId)
  setState((state) => {
    let sessions = state.sessions
    for (const [key, entry] of Object.entries(sessions)) {
      const session = withoutDeletedProject(entry.session)
      if (session === entry.session) continue
      if (sessions === state.sessions) sessions = { ...sessions }
      sessions[key] = { ...entry, session }
    }
    return sessions === state.sessions ? state : { sessions }
  })
}

// requestId === approvalId (router 가 두 값을 동일하게 발급). 권한 응답은 단일
// permissionApi.respond 로 통일하고, 각 도메인 후처리는 ApprovalResolution 으로 표현한다.
// 카드는 활성 엔트리에서만 상호작용 가능하므로 로컬 RESOLVE_* 는 활성으로 보낸다.
function answerAsk(
  requestId: string,
  answers: Record<string, string | string[]>,
  response?: string
): void {
  void permissionApi.respond({
    approvalId: requestId,
    resolution: {
      behavior: 'allow',
      updatedInput: { answers, ...(response !== undefined ? { response } : {}) }
    }
  })
  dispatchActive({ type: 'RESOLVE_ASK', requestId })
}

function skipAsk(requestId: string): void {
  void permissionApi.respond({ approvalId: requestId, resolution: { behavior: 'deny' } })
  dispatchActive({ type: 'RESOLVE_ASK', requestId })
}

// 응답은 발신 세션과 모델/종류/요청 세대가 여전히 같은 경우에만 적용한다.
function synchronizePermissionMode(key: string, previousMode: NormalizedPermissionMode): void {
  const session = getState().sessions[key]?.session
  if (!session?.sessionId) return
  const {
    sessionId,
    permissionMode: mode,
    providerKey,
    modelFamily,
    modelAlias,
    agentKind
  } = session
  const sequence = ++permissionUpdateSequence
  const settlement = permissionUpdates.get(key)?.settlement ?? 0
  permissionUpdates.set(key, { request: sequence, settlement })
  const current = (): boolean => {
    const value = getState().sessions[key]?.session
    return (
      permissionUpdates.get(key)?.request === sequence &&
      !!value &&
      value.sessionId === sessionId &&
      !value.loadingSession &&
      value.providerKey === providerKey &&
      value.modelFamily === modelFamily &&
      value.modelAlias === modelAlias &&
      value.agentKind === agentKind
    )
  }
  const fail = (): void => {
    if (!current() || permissionUpdates.get(key)?.settlement !== settlement) return
    dispatchTo(key, { type: 'SET_PERMISSION_MODE', mode: previousMode })
    dispatchTo(key, { type: 'SET_PERMISSION_MODE_ERROR', failed: true })
  }
  void permissionApi
    .setMode({ sessionId, mode })
    .then((applied) => {
      if (!current()) return
      if (applied === undefined) {
        fail()
        return
      }
      dispatchTo(key, { type: 'APPLY_PERMISSION_MODE', mode: applied })
    })
    .catch(fail)
}

// New conversations share one remembered backend, including automatic fallback.
function rememberLandingBackend(backend: import('../../../../../shared/ipc').Backend): void {
  landingBackend = backend
  void settingsApi.set({ lastBackend: backend }).catch((error) =>
    reportError({
      event: 'chat.harness-preference.save-failed',
      scope: 'chat',
      title: 'saveFailed',
      error
    })
  )
}

function setModel(
  providerKey: string | null,
  modelFamily: string | null,
  modelAlias: string | null,
  adapter?: string | null,
  options?: { explicitHarness?: boolean; resolvedModel?: string }
): void {
  const key = getState().activeKey
  const beforeSession = getActiveChatSession()
  const before = beforeSession.permissionMode
  dispatchTo(key, {
    type: 'SET_MODEL',
    providerKey,
    modelFamily,
    modelAlias,
    modelResolved: options?.resolvedModel,
    adapter,
    explicitHarness: options?.explicitHarness
  })
  const selected = getState().sessions[key]?.session
  if (
    selected?.backend &&
    !selected.sessionId &&
    !isContinuityDraft(getState().sessions[key]) &&
    selected !== beforeSession
  )
    rememberLandingBackend(selected.backend)
  if (
    getState().sessions[key]?.session.permissionMode !== before ||
    beforeSession.permissionModeError
  )
    synchronizePermissionMode(key, before)
}

function setEffort(effort: EffortLevel): void {
  dispatchActive({ type: 'SET_EFFORT', effort })
}

function setPermissionMode(mode: NormalizedPermissionMode): void {
  const key = getState().activeKey
  const previous = getActiveChatSession().permissionMode
  dispatchTo(key, { type: 'SET_PERMISSION_MODE', mode })
  synchronizePermissionMode(key, previous)
}

function currentPlanReview(requestId: string): {
  key: string
  session: ChatState
  review: NonNullable<ChatState['pendingPlanReview']>
} | null {
  const state = getState()
  const key = state.activeKey
  const session = state.sessions[key]?.session
  if (!session) return null
  const review = session.pendingPlanReview
  if (!review || review.requestId !== requestId) return null
  return { key, session, review }
}

function approvePlan(requestId: string): void {
  const current = currentPlanReview(requestId)
  if (!current) return
  void permissionApi.respond({ approvalId: requestId, resolution: { behavior: 'allow' } })
  dispatchTo(current.key, { type: 'RESOLVE_PLAN' })
  // child 계획 승인은 main의 계획 모드를 바꾸지 않는다. 해소 전 snapshot의 출처를 사용한다.
  if (current.review.providerRequest?.agentId !== undefined) return
  // 승인 = plan 모드 종료. 종류별 승인 목표로 칩을 전환 → 다음 턴이 plan 모드로 재진입하지
  // 않아 ExitPlanMode 재호출(단순 질문 시 계획 카드 재출현)을 막는다. 여기는 낙관적 UI 갱신이고,
  // SDK 세션 전환은 어댑터가 같은 allow 응답의 updatedPermissions 로 원자 처리한다
  // (adapters/claude/adapter.ts) — 그래서 setPermissionMode() 처럼 별도 IPC 를 발행하지 않는다.
  dispatchTo(current.key, {
    type: 'SET_PERMISSION_MODE',
    mode: planApprovedMode(current.session.agentKind)
  })
}

function revisePlan(requestId: string, feedback: string): void {
  const current = currentPlanReview(requestId)
  if (!current) return
  const trimmed = feedback.trim()
  if (trimmed === '') return
  // revise = deny + 피드백 메시지(어댑터가 '사용자 수정 요청: '+message 로 재작성 유도).
  void permissionApi.respond({
    approvalId: requestId,
    resolution: { behavior: 'deny', message: trimmed }
  })
  dispatchTo(current.key, { type: 'RESOLVE_PLAN' })
}

// 인라인 코멘트 묶음(+선택 메모)으로 계획 수정 요청. main 이 구조화 태그(ORCINUS_ORCA_PLAN_FEEDBACK)로
// 직렬화한다(prompts/plan-feedback.ts). 보낼 내용이 없으면 no-op.
function revisePlanWithComments(requestId: string, comments: PlanComment[], note: string): void {
  const current = currentPlanReview(requestId)
  if (!current) return
  const feedback = toPlanFeedback(comments, note)
  if (feedback.comments.length === 0 && feedback.note === undefined) return
  void permissionApi.respond({
    approvalId: requestId,
    resolution: { behavior: 'deny', planFeedback: feedback }
  })
  dispatchTo(current.key, { type: 'RESOLVE_PLAN' })
}

function rejectPlan(requestId: string): void {
  const current = currentPlanReview(requestId)
  if (!current) return
  // reject = deny(중단 안내 메시지). interrupt 없이 보내야 deny 가 모델에 전달된다 —
  // interrupt 는 approvals.respond 에서 broker.resolve(deny=마이크로태스크) 직후 동기 abort 라
  // deny 가 SDK 까지 전파되기 전 쿼리를 죽여 PLAN_REJECT_MESSAGE 가 유실된다. clean deny 면
  // 모델이 거부를 인지하고 짧게 응답한 뒤 턴이 자연 종료된다(skipAsk/denyTool 과 동일 패턴).
  void permissionApi.respond({
    approvalId: requestId,
    resolution: { behavior: 'deny' }
  })
  dispatchTo(current.key, { type: 'RESOLVE_PLAN' })
}

// 위험 도구 승인 — 허용(이번만) / 세션 동안 허용 / 거부(턴 계속, 중단 아님).
function approveTool(approvalId: string): void {
  void permissionApi.respond({ approvalId, resolution: { behavior: 'allow' } })
  dispatchActive({ type: 'RESOLVE_TOOL_APPROVAL', approvalId })
}

function approveToolForSession(approvalId: string, toolName: string): void {
  void permissionApi.respond({
    approvalId,
    resolution: { behavior: 'allow', updatedPermissions: [{ toolName, scope: 'session' }] }
  })
  dispatchActive({ type: 'RESOLVE_TOOL_APPROVAL', approvalId })
}

function denyTool(approvalId: string): void {
  // 거부만 — interrupt 없이 deny 라 턴은 계속된다(에이전트가 다른 경로 모색).
  void permissionApi.respond({
    approvalId,
    resolution: { behavior: 'deny', interrupt: false }
  })
  dispatchActive({ type: 'RESOLVE_TOOL_APPROVAL', approvalId })
}

// 안정 액션 묶음 — 모듈 상수라 컴포넌트가 deps/메모 걱정 없이 직접 import 하거나 props 로
// 전달할 수 있다(컴포넌트는 selector / action 만 사용, state.md §1.3).
const transcriptDiagnostic: TranscriptDiagnostic = (event, count) => {
  console.warn('[chat transcript]', event, count)
}

function prependHistory(
  sessionKey: string,
  messages: readonly LoadedMessage[],
  options: { reachedStart: boolean }
): void {
  dispatchTo(sessionKey, {
    type: 'PREPEND_HISTORY',
    messages,
    reachedStart: options.reachedStart,
    diagnostic: transcriptDiagnostic
  })
}

let searchSequence = 0
let resolvingSearch: { origin: string; session: string; seq: number } | undefined

function cancelSearchRequest(): void {
  if (resolvingSearch) sessionApi.cancelLoad(resolvingSearch.session, resolvingSearch.seq)
  resolvingSearch = undefined
}

async function openSearchHit(
  locator:
    | HistoryLocator
    | {
        kind: 'visit'
        session: string
        generation: string
        messageKey: string
        anchor: NonNullable<HistorySelection['anchor']>
      },
  keyboard: boolean,
  restore = false,
  visit?: number
): Promise<boolean> {
  cancelSearchRequest()
  const origin = getState().activeKey
  const id = locator.session
  const originEntry = getState().sessions[origin]
  if (!restore && !originEntry?.search?.locator)
    rememberSearchOrigin(
      origin,
      originEntry?.search?.view?.generation ?? originEntry?.history?.generation
    )
  const seq = ++searchSequence
  const flight = { origin, session: id, seq }
  resolvingSearch = flight
  const current = (): boolean => resolvingSearch === flight && getState().activeKey === origin
  const cached = getState().sessions[id]
  const position = visit === undefined ? undefined : searchPosition(visit, id)
  const resume = position?.anchor.messageId
    ? { generation: position.generation, messageKey: position.anchor.messageId }
    : undefined
  const projected =
    'kind' in locator ? locator.messageKey : (resume?.messageKey ?? locator.projectedKey)
  const candidate =
    projected && cached?.history && messageOrderFor(cached.session).messagePosition(projected) >= 0
      ? { generation: cached.history.generation, messageKey: projected }
      : undefined
  try {
    const reply = await sessionApi.page({
      ...('kind' in locator
        ? { kind: 'visit' as const, generation: locator.generation, messageKey: locator.messageKey }
        : { kind: 'target' as const, locator }),
      sessionId: id,
      openGeneration: seq,
      ...(candidate ? { cached: candidate } : {}),
      ...(resume ? { resume } : {})
    })
    if (!current()) return false
    if (reply.status !== 'ok' && reply.status !== 'useCached') return false
    const target = reply.status === 'ok' ? reply.targetMessage : reply.messageKey
    if (!target) return false
    const entry = getState().sessions[id]
    if (
      reply.status === 'useCached' &&
      (!entry ||
        entry.history?.generation !== reply.generation ||
        messageOrderFor(entry.session).messagePosition(target) < 0)
    )
      return false
    if (reply.status === 'ok' && !reply.session.messages.some((m) => m.id === target)) return false
    const history = reply.status === 'ok' ? reply.session.history : entry!.history!
    const gap =
      reply.status === 'ok'
        ? {
            messages: reply.session.messages.map(fromLoadedMessage),
            ...history,
            changes: newTranscriptChanges()
          }
        : undefined
    let next = entry ?? freshEntry()
    if ((!next.session.sessionId || next.session.loadingSession) && reply.status === 'ok') {
      next = {
        ...next,
        session: chatReducer(next.session, {
          type: 'LOAD_SESSION',
          session: { ...reply.session, messages: [] },
          complete: false,
          diagnostic: transcriptDiagnostic
        })
      }
    }
    sessionLoads.delete(id)
    if (id !== origin) {
      const previous = getState().sessions[origin]
      sessionApi.cancelLoad(previous?.history?.sourceSessionId ?? origin)
      if (previous?.history?.beforeState || previous?.search)
        patchEntry(origin, (e) => ({
          ...e,
          search: undefined,
          history: e.history && { ...e.history, beforeState: undefined }
        }))
    }
    const selection: HistorySelection = {
      seq,
      ...('kind' in locator ? { anchor: locator.anchor } : { locator }),
      target,
      keyboard,
      restore,
      view: gap,
      visit: visit ?? seq,
      sessionId: id,
      generation: history.generation,
      ...(resume &&
      position &&
      resume.generation === history.generation &&
      resume.messageKey === target
        ? { anchor: position.anchor }
        : {})
    }
    next = joinSearchAtLatest({ ...next, search: selection })
    resolvingSearch = undefined
    setState((st) => ({
      activeKey: id,
      entryIntent: null,
      sessions: { ...st.sessions, [id]: next }
    }))
    resolveDeferredBodies(id, next.search?.view?.messages ?? next.session.messages)
    if (reply.status === 'ok' && reply.session.metadataRef)
      scheduleHistoryMetadata(id, reply.session.metadataRef)
    void settingsApi.set({ lastSessionId: id })
    return true
  } catch {
    return false
  } finally {
    if (resolvingSearch === flight) resolvingSearch = undefined
  }
}

function joinSearchAtLatest(entry: SessionEntry): SessionEntry {
  const selection = entry.search
  const view = selection?.view
  if (
    !selection ||
    !view ||
    view.after ||
    (entry.history && entry.history.generation !== view.generation)
  )
    return entry
  let rejected = false
  const session = chatReducer(entry.session, {
    type: 'PREPEND_HISTORY',
    messages: view.messages,
    reachedStart: !view.before,
    diagnostic: (event, n) => {
      if (event === 'prependRejected') rejected = true
      transcriptDiagnostic(event, n)
    }
  })
  if (rejected) return entry
  return {
    ...entry,
    session,
    history: {
      generation: view.generation,
      before: view.before,
      openGeneration: ++historyOpenGeneration
    },
    search: { ...selection, view: undefined }
  }
}

// A navigation from the search modal already resolved its locator. Back/forward
// can refer to a different visit of the same session and must resolve it again.
function restoreOriginVisit(
  origin: {
    session: string
    generation?: string
    anchor?: HistorySelection['anchor']
    pinned: boolean
  },
  routeKey: string
): void {
  if (origin.pinned || !origin.anchor?.messageId || !origin.generation) {
    if (getState().activeKey === origin.session && getState().sessions[origin.session]?.search)
      leaveSearch(origin.session, true)
    else void loadSession(origin.session)
    return
  }
  void openSearchHit(
    {
      kind: 'visit',
      session: origin.session,
      generation: origin.generation,
      messageKey: origin.anchor.messageId,
      anchor: origin.anchor
    },
    false,
    true
  ).then((opened) => {
    if (!opened && (globalThis.window?.history?.state?.key ?? 'default') === routeKey)
      void loadSession(origin.session)
  })
}

function restoreSearchVisit(locator: HistoryLocator, visitSequence: number): void {
  const state = getState()
  if (
    state.activeKey === locator.session &&
    (state.sessions[locator.session]?.search?.visit ??
      state.sessions[locator.session]?.search?.seq) === visitSequence
  )
    return
  void openSearchHit(locator, false, true, visitSequence)
}

function currentSearchSequence(): number | undefined {
  const state = getState()
  return state.sessions[state.activeKey]?.search?.seq
}

const readingBodies = new WeakMap<
  HistoryBodyRef,
  { promise: Promise<boolean>; abort: AbortController }
>()
const failedBodies = new WeakMap<HistoryBodyRef, HistoryBodyFailure>()
export function useHistoryBodyFailed(ref: HistoryBodyRef): boolean {
  const snapshot = (): HistoryBodyFailure | undefined => failedBodies.get(ref)
  const failed = useSyncExternalStore(useChatStore.subscribe, snapshot, snapshot)
  useEffect(() => {
    const epoch = failed?.recoveryEpoch
    if (epoch === undefined) return
    const client = computeClient()
    const retry = (): void => {
      if (failedBodies.get(ref) === failed && client.recoveryEpoch('compute') > epoch)
        void openHistoryBody(ref)
    }
    const unsubscribe = client.subscribeRecovery('compute', retry)
    retry()
    return unsubscribe
  }, [ref, failed])
  return !!failed
}

function resolveDeferredBodies(
  key: string,
  messages: readonly { deferredBody?: HistoryBodyRef }[]
): void {
  if (getState().activeKey !== key) return
  for (const message of messages) {
    if (message.deferredBody && !failedBodies.has(message.deferredBody))
      void openHistoryBody(message.deferredBody)
  }
}

function openHistoryBody(ref: HistoryBodyRef): Promise<boolean> {
  const prior = readingBodies.get(ref)
  if (prior && !prior.abort.signal.aborted) return prior.promise
  const key = getState().activeKey
  const initial = getState().sessions[key]
  const seq = initial?.search?.seq
  const generation = initial?.search?.view ? seq : initial?.history?.openGeneration
  const abort = new AbortController()
  const current = (): boolean => {
    if (abort.signal.aborted) return false
    const state = getState()
    const entry = state.sessions[key]
    const view = entry?.search?.view
    return (
      state.activeKey === key &&
      !!entry &&
      entry.search?.seq === seq &&
      (view ? seq : entry.history?.openGeneration) === generation &&
      (view?.messages ?? entry.session.messages).some((message) => message.deferredBody === ref)
    )
  }
  if (generation === undefined || !current()) return Promise.resolve(false)
  if (failedBodies.delete(ref)) patchEntry(key, (e) => ({ ...e }))
  const unsubscribe = useChatStore.subscribe(() => {
    if (!current()) abort.abort()
  })
  const result = readDeferredParts(ref, generation, sessionApi.page, current, abort.signal)
    .then((parts) => {
      if (!current()) return false
      const load = sessionLoads.get(key)
      const previous = getState().sessions[key]
      patchEntry(key, (entry) => {
        const selection = entry.search
        const view = selection?.view
        if (selection && view) {
          const messages = view.messages.map((message) =>
            message.deferredBody === ref
              ? fromLoadedMessage({ ...message, deferredBody: undefined, parts })
              : message
          )
          return {
            ...entry,
            search: {
              ...selection,
              view: {
                ...view,
                messages,
                changes: recordChange(view.changes, { kind: 'reset', complete: false })
              }
            }
          }
        }
        return {
          ...entry,
          session: chatReducer(entry.session, {
            type: 'RESOLVE_HISTORY_BODY',
            ref,
            parts,
            diagnostic: transcriptDiagnostic
          })
        }
      })
      if (
        load &&
        load.entry.session.messages === previous.session.messages &&
        load.entry.live === previous.live
      ) {
        load.entry = getState().sessions[key]
      }
      return true
    })
    .catch((error: unknown) => {
      const failure =
        error instanceof HistoryBodyFailure
          ? error
          : new HistoryBodyFailure('transport', String(error))
      rendererLog.warn('history.body.failed', 'chat', {
        sessionId: ref.session,
        messageKey: ref.message,
        kind: 'historyBody',
        lane: 'compute',
        reason: failure.reason
      })
      if (current()) {
        if (readingBodies.get(ref)?.promise === result) readingBodies.delete(ref)
        failedBodies.set(ref, failure)
        patchEntry(key, (entry) => ({ ...entry }))
      }
      return false
    })
    .finally(() => {
      unsubscribe()
      if (readingBodies.get(ref)?.promise === result) readingBodies.delete(ref)
    })
  readingBodies.set(ref, { promise: result, abort })
  return result
}

function leaveSearch(key: string, latest = false): void {
  const entry = getState().sessions[key]
  if (!entry?.search) return
  const sequence = entry.search.seq
  const leave = (): void => {
    patchEntry(key, (e) => ({ ...e, search: undefined }))
    if (latest)
      setState((s) => ({
        entryIntent: { cause: 'open', sessionKey: key, seq: (s.entryIntent?.seq ?? 0) + 1 }
      }))
  }
  if (!latest || entry.history || entry.session.historyComplete) {
    sessionApi.cancelLoad(key)
    leave()
    resolveDeferredBodies(key, getState().sessions[key].session.messages)
    return
  }
  if (entry.search.returning) return
  patchEntry(key, (e) => ({ ...e, search: e.search && { ...e.search, returning: true } }))
  const current = (): boolean =>
    getState().activeKey === key && getState().sessions[key]?.search?.seq === sequence
  void sessionApi
    .page({ kind: 'latest', sessionId: key, openGeneration: sequence })
    .then((reply) => {
      if (!current()) return
      if (reply.status !== 'ok') throw Error(reply.status)
      patchEntry(key, (e) => {
        let rejected = false
        const session = chatReducer(e.session, {
          type: 'PREPEND_HISTORY',
          messages: reply.session.messages,
          reachedStart: !reply.session.history.before,
          diagnostic: (event, count) => {
            if (event === 'prependRejected') rejected = true
            transcriptDiagnostic(event, count)
          }
        })
        return rejected
          ? e
          : {
              ...e,
              session,
              history: { ...reply.session.history, openGeneration: ++historyOpenGeneration }
            }
      })
      if (!getState().sessions[key]?.history) throw Error('History overlap rejected')
      leave()
      resolveDeferredBodies(key, reply.session.messages)
    })
    .catch(() => {
      if (current())
        patchEntry(key, (e) => ({
          ...e,
          search: e.search && { ...e.search, returning: false, returnFailed: true }
        }))
    })
}

// true is an idle unit fill; a visible head can also admit an earlier unit.
// Only the retry control may reopen an errored cursor.
type HistoryTrigger = boolean | 'head'
function canRequestBefore(
  history: SessionPaging | SearchWindow,
  automatic: HistoryTrigger
): boolean {
  if (!history.before || history.beforeState === 'loading') return false
  if (history.beforeState === 'error') return !automatic
  return (
    history.before.cursor !== history.lastBeforeCursor &&
    (automatic !== true || withinHistoryUnit(history.before))
  )
}

function reportHistoryFailure(): void {
  reportError({ event: 'history.page.failed', scope: 'chat', title: 'historyLoadFailed' })
}

function readSearchEdge(
  key: string,
  direction: 'before' | 'after',
  automatic: HistoryTrigger = false
): boolean {
  const entry = getState().sessions[key]
  const search = entry?.search
  const view = search?.view
  const edge = view?.[direction]
  const stateKey = direction === 'before' ? 'beforeState' : 'afterState'
  if (
    !search ||
    !view ||
    !edge ||
    getState().activeKey !== key ||
    (direction === 'before' ? !canRequestBefore(view, automatic) : view.afterState === 'loading') ||
    (automatic === true && idleSearchDirection(view) !== direction)
  )
    return false
  const seq = search.seq
  const patch = (
    update: (s: HistorySelection, v: SearchWindow, e: SessionEntry) => SessionEntry
  ): void =>
    patchEntry(key, (e) => {
      const s = e.search
      return s?.seq === seq &&
        s.view &&
        s.view[direction]?.cursor === edge.cursor &&
        getState().activeKey === key
        ? update(s, s.view, e)
        : e
    })
  patch((s, v, e) => ({ ...e, search: { ...s, view: { ...v, [stateKey]: 'loading' } } }))
  const query = edge.kind === 'withinTurn' ? { kind: edge.kind, direction } : { kind: edge.kind }
  const failed = (): void =>
    patch((s, v, e) => {
      if (v[stateKey] !== 'loading') return e
      if (direction === 'before') reportHistoryFailure()
      return { ...e, search: { ...s, view: { ...v, [stateKey]: 'error' } } }
    })
  void sessionApi
    .page({ ...query, sessionId: key, openGeneration: seq, cursor: edge.cursor })
    .then((reply) => {
      if (reply.status !== 'ok') {
        failed()
        return
      }
      let committed = false
      patch((s, v, e) => {
        committed = true
        const part = reply.session.messages.map(fromLoadedMessage)
        const messages =
          direction === 'before' ? [...part, ...v.messages] : [...v.messages, ...part]
        const next = {
          ...v,
          messages,
          generation: reply.session.history.generation,
          [direction]: reply.session.history[direction],
          ...(direction === 'before' ? { lastBeforeCursor: edge.cursor } : {}),
          [stateKey]: undefined,
          changes: recordChange(v.changes, { kind: 'reset', complete: false })
        }
        const updated = { ...e, search: { ...s, view: next } }
        return direction === 'after' ? joinSearchAtLatest(updated) : updated
      })
      const current = getState().sessions[key]
      if (committed && current)
        resolveDeferredBodies(key, current.search?.view?.messages ?? current.session.messages)
    }, failed)
  return true
}

function readPrevious(key: string, automatic: HistoryTrigger = false): boolean {
  const state = getState()
  const history = state.sessions[key]?.history
  const edge = history?.before
  if (!history || !edge || key !== state.activeKey || !canRequestBefore(history, automatic))
    return false
  const beforeState = 'loading' as const
  const loading = { ...history, beforeState }
  patchEntry(key, (entry) => ({ ...entry, history: loading }))
  const query =
    edge.kind === 'withinTurn'
      ? { kind: 'withinTurn' as const, direction: 'before' as const }
      : { kind: edge.kind === 'withinUnit' ? ('withinUnit' as const) : ('earlierTurn' as const) }
  const failed = (entry: SessionEntry): SessionEntry => {
    reportHistoryFailure()
    return { ...entry, history: { ...history, beforeState: 'error' } }
  }
  void sessionApi
    .page({
      ...query,
      sessionId: history.sourceSessionId ?? key,
      openGeneration: history.openGeneration,
      cursor: edge.cursor
    })
    .then((reply: HistoryPageReply) => {
      let committed = false
      patchEntry(key, (entry) => {
        if (entry.history !== loading || getState().activeKey !== key) return entry
        if (reply.status !== 'ok') return failed(entry)
        let rejected = false
        const session = chatReducer(entry.session, {
          type: 'PREPEND_HISTORY',
          messages: reply.session.messages,
          reachedStart: !reply.session.history.before,
          diagnostic: (event, count) => {
            if (event === 'prependRejected') rejected = true
            transcriptDiagnostic(event, count)
          }
        })
        if (rejected) return failed(entry)
        committed = true
        return {
          ...entry,
          session,
          history: {
            ...history,
            generation: reply.session.history.generation,
            before: reply.session.history.before,
            lastBeforeCursor: edge.cursor,
            beforeState: undefined
          }
        }
      })
      if (committed && reply.status === 'ok') resolveDeferredBodies(key, reply.session.messages)
    })
    .catch(() =>
      patchEntry(key, (entry) =>
        entry.history === loading && getState().activeKey === key ? failed(entry) : entry
      )
    )
  return true
}

export const chatActions = {
  openHistoryBody,
  openSearchHit,
  cancelSearchRequest,
  leaveSearch,
  readSearchEdge,
  restoreSearchVisit,
  restoreOriginVisit,
  currentSearchSequence,
  readPrevious,
  prependHistory,
  setOpenCodeTodoCollapsed: (collapsed: boolean): void =>
    dispatchActive({ type: 'SET_OPENCODE_TODO_COLLAPSED', collapsed }),
  setAgentKind,
  send,
  sendSteerNow,
  cancelSteer,
  cancel,
  discardSession,
  newChat,
  initializeProjectCwd,
  startForkDraft,
  startHandoff,
  startDetachedChat,
  activateContinuityDraft,
  discardContinuityDraft,
  activateDraft,
  setPendingCwd,
  capturePendingProjectTarget,
  selectPendingProject,
  setWorktreeIsolation,
  setWorktreeBaseRef,
  addExtraDir,
  addSessionDirectory,
  removeExtraDir,
  clearError: (): void => dispatchActive({ type: 'CLEAR_ERROR' }),
  loadSession,
  renameSession,
  invalidateSessionCache,
  handleSessionDeleted,
  detachProject,
  answerAsk,
  skipAsk,
  setPermissionMode,
  setModel,
  setHarnessOptions: (options: { agent?: string; variant?: string }): void =>
    dispatchActive({ type: 'SET_HARNESS_OPTIONS', ...options }),
  setEffort,
  approvePlan,
  revisePlan,
  revisePlanWithComments,
  rejectPlan,
  addPlanComment: (comment: PlanComment): void =>
    dispatchActive({ type: 'ADD_PLAN_COMMENT', comment }),
  updatePlanComment: (id: string, body: string): void =>
    dispatchActive({ type: 'UPDATE_PLAN_COMMENT', id, body }),
  removePlanComment: (id: string): void => dispatchActive({ type: 'REMOVE_PLAN_COMMENT', id }),
  setActivePlanComment: (id: string | null): void =>
    dispatchActive({ type: 'SET_ACTIVE_PLAN_COMMENT', id }),
  approveTool,
  approveToolForSession,
  denyTool,
  toggleRightPanelTile: (id: RightPanelTileId, origin?: HTMLElement): void =>
    panelActions.tile(id, true, origin),
  setRightPanelTileActive: (id: RightPanelTileId, active: boolean): void => {
    if (active) panelActions.tile(id)
    else {
      const { session, stack } = useRightPanelStore.getState()
      const top = stack.at(-1)
      if (top?.kind === 'tile' && top.id === rightPanelTarget(id, session.kind, session.backend))
        panelActions.close()
    }
  },
  renameRightPanelTile: (id: RightPanelTileId, label: string): void =>
    dispatchActive({ type: 'RENAME_RIGHT_PANEL_TILE', id, label }),
  removeRightPanelTile: panelActions.close,
  setGitStatus: (snapshot: BranchSnapshot): void =>
    dispatchActive({ type: 'SET_GIT_STATUS', snapshot }),
  receiveGitPatch: (
    request: GitSnapshotRequest,
    patch: GitDiffPatch,
    comparison: DiffComparison
  ): void => dispatchActive({ type: 'RECEIVE_GIT_PATCH', request, patch, comparison }),
  setDiffComparison: (comparison: DiffComparison): void =>
    dispatchActive({ type: 'SET_DIFF_COMPARISON', comparison }),
  selectDiffRequirement: (id: string | null): void => {
    dispatchActive({ type: 'SELECT_DIFF_REQUIREMENT', id })
    if (id && getState().sessions[getState().activeKey]?.session.activeDiffRequirementId === id)
      panelActions.tile('diff')
  },
  refreshGitSnapshot: (): void => dispatchActive({ type: 'REFRESH_GIT_SNAPSHOT' }),
  failGitSnapshotQuery: (
    request: GitSnapshotRequest,
    source: 'summary' | 'patch',
    comparison?: DiffComparison
  ): void => dispatchActive({ type: 'FAIL_GIT_SNAPSHOT_QUERY', request, source, comparison }),
  toggleDiffFileExpanded: (path: string): void =>
    dispatchActive({ type: 'TOGGLE_DIFF_FILE_EXPANDED', path }),
  setAllDiffFilesExpanded: (expanded: boolean, paths: readonly string[]): void =>
    dispatchActive({ type: 'SET_ALL_DIFF_FILES_EXPANDED', expanded, paths }),
  // 0211 ΔV6 D-117 — 세그먼트 둘이 한 상태를 반대로 읽으므로 값을 싣는다(멱등).
  setDiffSidebarVisible: (visible: boolean): void =>
    dispatchActive({ type: 'SET_DIFF_SIDEBAR_VISIBLE', visible }),
  // 0211 ΔV6 D-114 — 컴포저 git 행 닫기. 다음 턴 종료가 스스로 되돌린다.
  closeGitRow: (): void => dispatchActive({ type: 'CLOSE_GIT_ROW' }),
  setDiffViewOption: (patch: Partial<DiffViewOptions>): void =>
    dispatchActive({ type: 'SET_DIFF_VIEW_OPTION', patch }),
  beginGitSnapshotQuery: (request: GitSnapshotRequest): void =>
    dispatchActive({ type: 'BEGIN_GIT_SNAPSHOT_QUERY', request }),
  receiveGitSnapshotSummary: (request: GitSnapshotRequest, summary: GitDiffSummary): void =>
    dispatchActive({ type: 'RECEIVE_GIT_SNAPSHOT_SUMMARY', request, summary }),
  addDiffRequirement: (item: DiffRequirementItem): void =>
    dispatchActive({ type: 'ADD_DIFF_REQUIREMENT', item }),
  removeDiffRequirement: (id: string): void =>
    dispatchActive({ type: 'REMOVE_DIFF_REQUIREMENT', id }),
  setDiffRequirementDraft: (draft: DiffRequirementDraft | null): void =>
    dispatchActive({ type: 'SET_DIFF_REQUIREMENT_DRAFT', draft }),
  captureDiffRequirementSnapshot,
  clearDiffRequirementsIfUnchanged,
  selectTask: (key: string | null, origin?: HTMLElement): void => {
    dispatchActive({ type: 'SELECT_TASK', key })
    if (key) showTaskDetail(key, origin)
    else if (useRightPanelStore.getState().stack.at(-1)?.kind === 'taskDetail') panelActions.back()
  },
  restoreComposerDraft: (
    key: string,
    text: string,
    mode: ComposerDraftUpdate['mode'] = 'replace'
  ): void => {
    const state = getState()
    if (state.activeKey !== key || !state.sessions[key]) return
    setState({ draftRestore: { key, seq: nextComposerDraftSequence(), text, mode } })
  },
  openTask: (key: string): void => {
    dispatchActive({ type: 'OPEN_TASK', key })
    showTaskDetail(key)
  },
  selectSubagentTask: (toolRunId: string | null): void =>
    dispatchActive({ type: 'SELECT_SUBAGENT_TASK', toolRunId }),
  selectProcessTool: (toolRunId: string | null): void =>
    dispatchActive({ type: 'SELECT_PROCESS_TOOL', toolRunId }),
  openProcessTool: (toolRunId: string): void => {
    dispatchActive({ type: 'OPEN_PROCESS_TOOL', toolRunId })
    panelActions.tile('process')
  },
  openSubagentTask: (toolRunId: string, origin?: HTMLElement): void => {
    const session = getState().sessions[getState().activeKey]?.session
    const background =
      session?.backend !== 'opencode' && session?.sessionId
        ? useBackgroundStore.getState().sessions[session.sessionId]?.state
        : undefined
    const key = background ? backgroundCallKeyForToolUse(background, toolRunId) : undefined
    panelActions.navigate({
      kind: 'detail',
      selection: key
        ? { id: 'subagent', selectedId: key, backgroundKind: 'call' }
        : { id: 'subagent', selectedId: toolRunId },
      origin
    })
  },
  acknowledgeSettledTasks: (): void => dispatchActive({ type: 'ACKNOWLEDGE_SETTLED_TASKS' }),
  stopTask,
  backgroundTask
}

// IPC 구독·cwd 1회 조회를 연결하는 부트스트랩 — ChatProvider 의 effect 가 1회 호출한다.
// 반환 cleanup 은 구독 해제 + 코얼레서 잔여 버퍼 폐기(StrictMode 이중 mount 안전).
export function bootstrapChat(): () => void {
  // 앱 부트 시 cwd 1회 조회 — init 이벤트가 오면 같은 값으로 덮어쓰기. 이후 생성되는
  // 엔트리는 cwdCache 로 주입받는다.
  const cwdRevision = cwdSelectionRevision
  void bootApi.whenReady().then(
    () =>
      sessionApi
        .cwd()
        .then((cwd) => {
          if (cwdRevision !== cwdSelectionRevision) return
          cwdCache = cwd
          setState((s) => ({
            sessions: Object.fromEntries(
              Object.entries(s.sessions).map(([k, entry]) => [
                k,
                entry.session.sessionId == null && entry.session.cwd == null && !entry.cwdSelected
                  ? { ...entry, session: { ...entry.session, cwd } }
                  : entry
              ])
            )
          }))
        })
        .catch((error) =>
          reportError({
            event: 'chat.cwd.load-failed',
            scope: 'chat',
            title: 'loadFailed',
            error
          })
        ),
    () => {
      /* BootScreen owns main-ready failure. */
    }
  )

  // 선호 언어 1회 조회(0127) — continuity draft 의 언어 스냅샷 소스. 시드 전 draft 는 ko 폴백.
  void settingsApi.get().then((s) => {
    languageCache = s.language ?? null
  })

  const unsubEvents = chatApi.onEvent(ingestChatEvent)
  const unsubHosts = hostApi.onLifecycle(onHostLifecycle)
  const unsubBackground = chatApi.onBackgroundEvent((sessionEvent) => {
    const event = backgroundFactOf(sessionEvent)
    if (event) ingestBackgroundEvent(event)
  })
  const unsubTitle = sessionApi.onTitle((ev) => {
    renameSession(ev.sessionId, ev.title)
  })
  const unsubConcurrency = concurrencyApi.onEvent((ev) => {
    setState((s) => ({
      concurrencyByProjectId: { ...s.concurrencyByProjectId, [ev.projectId]: ev.turns }
    }))
  })
  return () => {
    unsubEvents()
    unsubHosts()
    unsubBackground()
    unsubTitle()
    unsubConcurrency()
    coalescer.dispose()
  }
}

// ── selector 훅 ──────────────────────────────────────────────────────────────

// 활성 세션의 커밋 슬라이스 구독 — 델타 프레임(live 만 변경)과 비활성 세션의 백그라운드
// 갱신에는 깨어나지 않는다.
export function useChatSession<T>(selector: (s: ChatState) => T): T {
  return useChatStore((s) => selector(s.sessions[s.activeKey].session))
}

// 라이브 스트림 리프 전용 — 활성 세션의 text 델타에만 재렌더.
export function useLiveText(): string {
  return useChatStore((s) => s.sessions[s.activeKey].live.text)
}

// 세션 lease 점유 여부. ready 수신도 포함하며 입력 순서·폴더 변경·handoff 가드에 쓴다.
export function useChatBusy(): boolean {
  return useChatSession(sessionBusy)
}

/** 채널 점유 — ready·listening 모두 입력 예약·세션 변경 가드를 유지한다. 사실은 transport 하나다. */
type TransportState = { activity: Pick<ChatActivityState, 'transport'> }

export function sessionListening(s: TransportState): boolean {
  return s.activity.transport !== 'idle'
}

export function sessionBusy(s: Pick<ChatState, 'inflight'> & TransportState): boolean {
  return s.inflight || sessionListening(s)
}

/**
 * 보내기 진행 = 턴 진행(inflight) 또는 보내는 중 메시지(`pending`). 진행 표시(스피너 · 응답 중 · 완료 알림)는 쓰지 않고,
 * 보내기 진행을 묻는 소비처(실패 초안 · 재전송 거부 · 대기 줄 · provider 경계)만 쓴다(0360 R7 · ΔV3).
 */
export function sendingInFlight(s: Pick<ChatState, 'inflight' | 'messages' | 'error'>): boolean {
  // 오류가 온 보류 발신은 실패한 것이다 — 그 뒤 같은 초안의 다시 보내기를 막지 않는다.
  return (
    s.inflight || (s.error === undefined && s.messages.some((message) => message.pending === true))
  )
}

/** 답변 표면 전용. 채널을 유지하며 다음 예약을 기다리는 ready는 응답 중이 아니다. */
export function sessionResponding(s: Pick<ChatState, 'inflight'> & TransportState): boolean {
  return s.inflight || s.activity.transport === 'listening'
}

export function useChatResponding(): boolean {
  return useChatSession(sessionResponding)
}

// 턴 종료 신호 수 (0211 ΔV6 D-115). git 조회 계기의 유일한 입력이다 — `sessionBusy` 와 달리
// 백엔드 Stop hook 이 낸 `turn.ended` 만 센다.
export function turnEndTick(s: Pick<ChatState, 'turnEndTick'>): number {
  return s.turnEndTick
}

// 중단 잔여 수(0151 r2) — >0 이면 컴포저가 "세션 전체 중단" 을 제시한다.
export function useChatResidualSteer(): number {
  return useChatSession((s) => s.activity.residualCount)
}

/** 상태 줄 view — 값이 같으면 같은 객체를 준다(`useShallow`). */
export function useChatActivity(): ActivityView {
  return useChatStore(
    useShallow((s) => {
      const session = s.sessions[s.activeKey].session
      const { activity } = session
      return {
        foreground: activity.foreground,
        ...(activity.waitPhase ? { waitPhase: activity.waitPhase } : {}),
        queuedCount: activity.queuedCount,
        deliveryPendingCount: activity.deliveryPendingCount,
        residualCount: activity.residualCount,
        backgroundTaskCount: activity.backgroundTaskCount,
        sessionSchedules: session.sessionSchedules,
        pendingSessionWakeup: session.pendingSessionWakeup,
        listening: sessionListening(session)
      }
    })
  )
}

export function usePendingSteer(): PendingSteerState[] {
  return useChatStore((s) => s.sessions[s.activeKey].pendingSteer ?? EMPTY_PENDING_STEER)
}

// 서브에이전트(Task) 라이브 메타 — 진행 중 모델/경과시간/현재도구/도구수 표시용. 해당
// toolUseId 엔트리가 갱신될 때만 재렌더(stored 참조 안정).
export function useSubagentMeta(toolUseId: string): SubagentMetaState | undefined {
  return useChatStore((s) => s.sessions[s.activeKey].subagentMeta[toolUseId])
}

// 중단 확정을 기다리는 background tool_use id 집합(0204). 배열 identity 가 그대로면 같은 Set 을
// 돌려준다 — 작업 목록 파생의 useMemo 의존성이라 매 렌더 새 Set 이면 그 메모가 죽는다.
// (reducer 는 내용이 안 바뀌면 같은 배열을 유지한다.)
export function useStoppingTasks(): ReadonlySet<string> {
  const ids = useChatSession((s) => s.stoppingTaskIds)
  return useMemo(() => new Set(ids), [ids])
}

// SDK 가 `paused` 로 말한 background tool_use id 집합(0212). `useStoppingTasks` 와 같은 이유로
// 배열 identity 를 memo 키로 쓴다 — 매 렌더 새 Set 이면 작업 목록 파생 메모가 죽는다.
export function usePausedTasks(): ReadonlySet<string> {
  const ids = useChatSession((s) => s.pausedTaskIds)
  return useMemo(() => new Set(ids), [ids])
}

// 전환 버튼을 띄우지 않아야 할 id — **확정분 + 요청 in-flight 분**의 합집합(0212 R-07).
// 둘을 한 집합으로 합치는 것이 술어를 단순하게 유지한다: 이미 옮겨졌든 옮기는 중이든 그 행에
// 전환 버튼은 의미가 없다.
export function useBackgroundedTasks(): ReadonlySet<string> {
  const confirmed = useChatSession((s) => s.backgroundedTaskIds)
  const inFlight = useChatSession((s) => s.backgroundingTaskIds)
  return useMemo(() => new Set([...confirmed, ...inFlight]), [confirmed, inFlight])
}

// 확인하지 않은 종단 작업 수 — 타일 칩 배지(0204 D-004).
export function useUnseenSettledTaskCount(): number {
  return useChatSession((s) => s.unseenSettledTaskKeys.length)
}

// nav '최근 대화' 에 즉시 노출할 draft 행(0064 r4 fork/handoff → 0065 '새 대화' 통일).
// continuity draft 는 존재하는 동안 항상(생존 라이프사이클), '새 대화' 슬롯은 **첫 전송
// 순간부터**(r2 사용자 피드백 — 클릭/진입만으로는 노출하지 않는다) 세션 id 승격까지의 창에
// 최상단 노출된다 — 승격 시 pendingNewChatKey 해제와 함께 DB 행으로 자연 교체. 제목 null 은
// SessionRow 의 '새 대화' 폴백을 재사용하고, parentSessionId=null 이 새-대화 행 판별자.
// sessions 는 델타 프레임마다 identity 가 바뀌므로, 행을 원시 문자열로 인코딩해 useShallow 로
// draft 집합이 실제로 변할 때만 재렌더한다(제목/프로젝트 변경 포함). 최신 draft 가 위로.
const DRAFT_ROW_SEP = String.fromCharCode(0)

// '새 대화' 슬롯이 nav 행으로 보일 조건 — 전송돼 세션 id 발급을 기다리는 중(pending/queue).
const isNewChatRowVisible = (s: ChatStoreState): boolean =>
  s.pendingNewChatKey === NEW_CHAT_KEY || s.newChatQueue.some((q) => q.key === NEW_CHAT_KEY)

export interface DraftRow {
  agentKind: import('../../../../../shared/agent-kind').AgentKind
  key: string
  title: string | null
  projectId: string | null
  parentSessionId: string | null
}

export function useDraftSessionRows(): DraftRow[] {
  const encoded = useChatStore(
    useShallow((s) => {
      const rows = Object.entries(s.sessions)
        .filter(([, e]) => isContinuityDraft(e))
        .map(([key, e]) =>
          [
            key,
            e.session.title ?? '',
            e.session.projectId ?? '',
            e.session.forkFrom ?? e.session.handoffFrom ?? '',
            e.session.agentKind
          ].join(DRAFT_ROW_SEP)
        )
        .reverse()
      if (isNewChatRowVisible(s)) {
        const cur = s.sessions[NEW_CHAT_KEY].session
        rows.unshift(
          [NEW_CHAT_KEY, '', cur.pendingProjectId ?? '', '', cur.agentKind].join(DRAFT_ROW_SEP)
        )
      }
      return rows
    })
  )
  return useMemo(
    () =>
      encoded.map((row) => {
        const [key, title, projectId, parentSessionId, kind] = row.split(DRAFT_ROW_SEP)
        return {
          key,
          agentKind: parseAgentKind(kind),
          title: title || null,
          projectId: projectId || null,
          parentSessionId: parentSessionId || null
        }
      }),
    [encoded]
  )
}

// 활성 엔트리가 draft 행(continuity draft 또는 전송 중 '새 대화' 슬롯)이면 그 키 — nav 활성
// 강조가 URL(부모 세션) 행이 아니라 draft 행에 붙도록 셸이 참조한다.
// 세션 생성 전에 첫 전송이 실패해 남은 활성 새 대화 초안의 키(0337 D-007). 없으면 null.
export function failedNewChatDraftKey(
  s: Pick<ChatStoreState, 'activeKey' | 'sessions'>
): string | null {
  const e = s.sessions[s.activeKey]
  if (!s.activeKey.startsWith('draft:') || !e || isContinuityDraft(e)) return null
  const session = e.session
  if (session.sessionId != null || session.inflight || session.sendCount === 0) return null
  // 보류 발신이 남아 있는 동안은 보내는 중이다. 오류가 왔으면 그 발신은 실패한 것이다(0337 D-007 · 0360 D-004).
  return session.error !== undefined || !sendingInFlight(session) ? s.activeKey : null
}

export function useFailedNewChatDraftKey(): string | null {
  return useChatStore(failedNewChatDraftKey)
}

export function useActiveDraftKey(): string | null {
  return useChatStore((s) => {
    if (s.activeKey === NEW_CHAT_KEY) return isNewChatRowVisible(s) ? NEW_CHAT_KEY : null
    const e = s.sessions[s.activeKey]
    return e && isContinuityDraft(e) ? s.activeKey : null
  })
}

export function useNewChatPending(key?: string): boolean {
  return useChatStore((s) => {
    const target = key ?? s.activeKey
    return s.newChatQueue.some((item) => item.key === target)
  })
}

function usePanelScope(): PanelScope | undefined {
  const sessionId = useChatStore(
    (s) => s.sessions[s.activeKey].history?.sourceSessionId ?? s.activeKey
  )
  const generation = useChatStore(
    (s) =>
      s.sessions[s.activeKey].search?.view?.generation ??
      s.sessions[s.activeKey].history?.generation
  )
  const openGeneration = useChatStore((s) => {
    const entry = s.sessions[s.activeKey]
    return entry.search?.view ? entry.search.seq : entry.history?.openGeneration
  })
  return useMemo(
    () =>
      generation && openGeneration !== undefined
        ? { sessionId, generation, openGeneration }
        : undefined,
    [sessionId, generation, openGeneration]
  )
}

export function useTileHistoryPages(kinds: PanelKind[]): ReturnType<typeof usePanelPages> {
  return usePanelPages(usePanelScope(), kinds)
}

export function useSelectedPanelDetail(kind: PanelKind, key: string | null | undefined): void {
  usePanelPages(usePanelScope(), [kind], key ? { kind, key } : undefined)
}

const noPanelMessages: readonly Message[] = []
const noPanelPatches = new Map() as ChatState['heldPatches']
export function useTranscriptView(
  domain: 'taskBoard'
): ReturnType<ReturnType<typeof transcriptIndexFor>['taskBoard']>
export function useTranscriptView(
  domain: 'taskContextSources'
): ReturnType<ReturnType<typeof transcriptIndexFor>['taskContextSources']>
export function useTranscriptView(
  domain: 'subagentTasks',
  includeNested?: boolean,
  selectedId?: string | null
): ReturnType<ReturnType<typeof transcriptIndexFor>['subagentTasks']>
export function useTranscriptView(
  domain: 'subagentTaskDescription',
  toolUseId: string
): ReturnType<ReturnType<typeof transcriptIndexFor>['taskDescription']>
export function useTranscriptView(
  domain: 'childMessage',
  parentToolRunId: string | null | undefined
): ReturnType<ReturnType<typeof transcriptIndexFor>['childMessage']>
export function useTranscriptView(
  domain: 'transcriptResults'
): ReturnType<ReturnType<typeof transcriptIndexFor>['transcriptResults']>
export function useTranscriptView(
  domain: 'persistedBackgroundModels'
): ReturnType<ReturnType<typeof transcriptIndexFor>['backgroundModels']>
export function useTranscriptView(
  domain: 'sessionPanelModel',
  background?: BackgroundSessionState
): ReturnType<ReturnType<typeof transcriptIndexFor>['openCodePanelModel']>
export function useTranscriptView(
  domain: string,
  arg?: unknown,
  selectedId?: string | null
): unknown {
  const scope = usePanelScope()
  const selected = useChatStore((state) => {
    if (!scope) return null
    const session = state.sessions[state.activeKey].session
    if (domain === 'taskBoard') return session.selectedTaskKey
    if (domain === 'childMessage') return typeof arg === 'string' ? arg : null
    if (domain === 'subagentTasks') return selectedId ?? null
    return null
  })
  const kinds = domainPanels(domain)
  const { pages } = usePanelPages(
    scope,
    kinds,
    selected ? { kind: kinds[0], key: selected } : undefined
  )
  const messages = useChatStore((state) =>
    scope ? state.sessions[state.activeKey].session.messages : noPanelMessages
  )
  const patches = useChatStore((s) =>
    scope ? s.sessions[s.activeKey].session.heldPatches : noPanelPatches
  )
  const live = useMemo(() => {
    const index = new TranscriptPanelProjection()
    const recent = messages.filter((m) => !isPublishedMessage(m))
    const held = [...patches.values()].flat().sort((a, b) => a.sequence - b.sequence)
    if (held.length)
      recent.push({
        id: 'panel:held',
        role: 'assistant',
        createdAt: 0,
        parts: held.map((entry) => entry.part)
      })
    if (recent.length) index.reset(recent)
    return { index, recent }
  }, [messages, patches])
  const overlay = useMemo(
    () => scope && mergePanelView(domain, arg, pages, live.index, live.recent),
    [scope, domain, arg, pages, live]
  )
  return useChatStore((state) => {
    if (scope) return overlay
    const session = state.sessions[state.activeKey].session
    const index = transcriptIndexFor(session)
    switch (domain) {
      case 'taskBoard':
        return index.taskBoard()
      case 'taskContextSources':
        return index.taskContextSources()
      case 'subagentTasks':
        return index.subagentTasks(Boolean(arg))
      case 'subagentTaskDescription':
        return typeof arg === 'string' ? index.taskDescription(arg) : undefined
      case 'childMessage':
        return typeof arg === 'string' ? index.childMessage(arg) : null
      case 'transcriptResults':
        return index.transcriptResults()
      case 'persistedBackgroundModels':
        return index.backgroundModels()
      case 'sessionPanelModel':
        return index.openCodePanelModel(arg as BackgroundSessionState | undefined)
      default:
        return undefined
    }
  })
}

export function useChatRecentsEpoch(): number {
  return useChatStore((s) => s.recentsEpoch)
}

// 라이브 사고 리프 전용 — 활성 세션의 reasoning 델타에만 재렌더(본문 text 델타와 격리).
export function useLiveReasoning(): string {
  return useChatStore((s) => s.sessions[s.activeKey].live.reasoning)
}

// 활성 세션 live 의 유무만 — 본문이 늘어도 값이 같으면 깨어나지 않는다(0325 EP-2 ②).
export function useHasLiveText(): boolean {
  return useChatStore((s) => hasSegmentText(s.sessions[s.activeKey].live.text))
}

// 조각마다 갱신한 불리언만 읽는다 — 누적 reasoning 을 훑지 않는다(0325 EP-2b ⑤).
export function useHasLiveReasoning(): boolean {
  return useChatStore((s) => s.sessions[s.activeKey].live.reasoningVisible)
}

// 행 리프 전용 — `enabled` 가 거짓이면 언제나 `''` 라 델타에 깨어나지 않는다(0325 EP-2 ③).
export function useLiveTextFor(enabled: boolean): string {
  return useChatStore((s) => (enabled ? s.sessions[s.activeKey].live.text : ''))
}

export function otherProjectTurnCount(state: ChatStoreState, projectId: string | null): number {
  const entry = state.sessions[state.activeKey]
  if (displayedSessionIsolated(entry?.session)) return 0
  return otherProjectTurns(
    projectId ? (state.concurrencyByProjectId[projectId] ?? []) : [],
    ownTurnIdentity(entry)
  )
}

export function useOtherProjectTurnCount(projectId: string | null): number {
  return useChatStore((state) => otherProjectTurnCount(state, projectId))
}

export function consumeEntryIntent(sessionKey: string): EntryIntent | null {
  const intent = getState().entryIntent
  if (!intent || intent.sessionKey !== sessionKey) return null
  setState({ entryIntent: null })
  return intent
}

export function useTranscriptChanges(): TranscriptChanges {
  return useChatStore((s) => s.sessions[s.activeKey].session.transcriptChanges)
}

export function useLiveTextKey(): string | undefined {
  return useChatStore((s) => s.sessions[s.activeKey].live.textKey)
}

export function useActiveSessionKey(): string {
  return useChatStore((s) => s.activeKey)
}

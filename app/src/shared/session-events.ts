// 호스트 간 세션 이벤트의 이름과 ACP 동봉 규칙이다(ADR-015).
//
// 창 포트·피어 포트로 가는 세션 이벤트는 Orcinus orca 규약이다. 주 종류는 아래 이름이고, ACP v2 값은
// 에이전트 포트가 낸 모양 그대로 필드로만 싣는다. 이벤트마다의 Orcinus orca 고유 필드와 채널 전환은
// 새 어휘로 옮기는 handoff 가 정한다(1단계 저장 — 0359 · ADR-027). 런타임 코드를 두지 않는다.
import type { ArtifactRef } from './artifacts'
import type { BackgroundFact } from './background-task'
import type {
  ApprovalResolution,
  AttachmentView,
  ChatActivitySnapshot,
  ClassifiedError,
  DiffRequirementAnchor,
  SessionPatch,
  PermissionAction,
  PermissionOrigin,
  SubagentTaskMeta,
  TurnFailureReceipt,
  WorktreePrepareStep
} from './ipc'
import type { ReceivedMessageOrigin } from './session-schedules'
import type { NonExecution } from './tool-outcome'
import type {
  AcpMethod,
  AcpPromptRequest,
  AcpPromptResponse,
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpSessionUpdate,
  AcpSessionUpdateKind
} from './acp/v2'

/** 세션 확정 패치(0362 D-005 · 처리기 사실) — 정의는 ipc 에 두고 여기서 세션 이벤트 이름으로 다시 낸다. */
export type { SessionPatch } from './ipc'

export type SessionEventType =
  | 'session.message'
  | 'session.tool'
  | 'session.state'
  | 'session.permission'
  | 'session.task'
  | 'session.info'
  | 'session.compaction'
  | 'session.notice'
  | 'session.schedules'
  | 'session.activity'
  | 'prompt.queued'
  | 'prompt.accepted'
  | 'prompt.cancelled'
  | 'artifact.published'
  | 'worktree.progress'

type Update<K extends AcpSessionUpdateKind> = Extract<AcpSessionUpdate, { sessionUpdate: K }>

// ACP 갱신 종류 → 세션 이벤트 종류(ADR-015 동봉 표). 백그라운드 합성 도구 호출(`task:<id>`)은 `session.task` 다.
const ACP_EVENT: Record<AcpSessionUpdateKind, SessionEventType> = {
  user_message: 'session.message',
  agent_message: 'session.message',
  agent_message_chunk: 'session.message',
  agent_thought: 'session.message',
  agent_thought_chunk: 'session.message',
  tool_call_update: 'session.tool',
  tool_call_content_chunk: 'session.tool',
  state_update: 'session.state',
  usage_update: 'session.state',
  subagent_update: 'session.task',
  terminal_update: 'session.task',
  terminal_output_chunk: 'session.task',
  session_info_update: 'session.info',
  config_option_update: 'session.info',
  compaction_update: 'session.compaction',
  compaction_summary_chunk: 'session.compaction',
  notice: 'session.notice'
}

/** ACP 갱신 한 건이 속하는 세션 이벤트 종류. */
export function sessionEventTypeOf(update: AcpSessionUpdate): SessionEventType {
  if (
    (update.sessionUpdate === 'tool_call_update' ||
      update.sessionUpdate === 'tool_call_content_chunk') &&
    update.toolCallId.startsWith('task:')
  )
    return 'session.task'
  return ACP_EVENT[update.sessionUpdate]
}

type AcpValueTable = {
  'session.message': Update<
    | 'user_message'
    | 'agent_message'
    | 'agent_message_chunk'
    | 'agent_thought'
    | 'agent_thought_chunk'
  >
  'session.tool': Update<'tool_call_update' | 'tool_call_content_chunk'>
  'session.state': Update<'state_update' | 'usage_update'>
  'session.permission':
    | AcpRequestPermissionRequest
    | AcpRequestPermissionResponse
    | AcpCreateElicitationRequest
    | AcpCreateElicitationResponse
  'session.task': Update<
    | 'subagent_update'
    | 'terminal_update'
    | 'terminal_output_chunk'
    | 'tool_call_update'
    | 'tool_call_content_chunk'
  >
  'session.info': Update<'session_info_update' | 'config_option_update'>
  'session.compaction': Update<'compaction_update' | 'compaction_summary_chunk'>
  'session.notice': Update<'notice'>
  'session.schedules': never
  'session.activity': never
  'prompt.queued': AcpPromptRequest['prompt']
  'prompt.accepted': AcpPromptResponse
  'prompt.cancelled': never
  'artifact.published': never
  'worktree.progress': never
}

/** 인자가 `never` 가 아니면 쓰는 자리에서 컴파일 오류가 난다. */
type Empty<T extends never> = T
type Checked<
  T,
  _Missing extends never,
  _Extra extends never,
  _Unenclosed extends never,
  _Clash extends never
> = [_Missing, _Extra, _Unenclosed, _Clash] extends [never, never, never, never] ? T : never

/**
 * 이벤트마다 필드로 실을 수 있는 ACP 값이다. `never` 는 ACP 값을 싣지 않는 Orcinus orca 고유 이벤트다.
 * 같은 갱신 종류가 두 이벤트에 있으면 Orcinus orca 가 가른다 — 도구 호출은 세션의 앞일이면 `session.tool`,
 * 백그라운드 일이면 `session.task` 다. 선언이 컴파일되려면 이름마다 한 칸이 있고(빠짐·남음 없음), 포트의 모든
 * 갱신 종류가 어느 칸엔가 실리며, 이름이 ACP 갱신 종류·메서드와 겹치지 않아야 한다.
 */
export type SessionEventAcpValues = Checked<
  AcpValueTable,
  Empty<Exclude<SessionEventType, keyof AcpValueTable>>,
  Empty<Exclude<keyof AcpValueTable, SessionEventType>>,
  Empty<
    Exclude<
      AcpSessionUpdateKind,
      Extract<AcpValueTable[SessionEventType], { sessionUpdate: string }>['sessionUpdate']
    >
  >,
  Empty<Extract<SessionEventType, AcpSessionUpdateKind | AcpMethod>>
>

// ── 세션 이벤트와 Orcinus orca 필드(0359 · ADR-027) ──

/** 어시스턴트 메시지 묶음 키 — 화면과 DB 가 같은 키로 어시스턴트 메시지를 묶는다(`a:<id>`). */
interface MessageGroup {
  messageKey?: string
  messageKeySource?: 'owner'
}

/** 처리기가 정한 도구 결과(실행되지 않음 · 중단 · 하위 작업 정착) — 포트가 내지 않은 사실이라 ACP 값이 없다. */
export interface ToolSettlement {
  toolCallId: string
  result: unknown
  isError: boolean
  durationMs?: number
  parentToolRunId?: string
  subagentMeta?: SubagentTaskMeta
  structuredOutput?: unknown
  nonExecution?: NonExecution
}

/** 처리기가 정한 백그라운드 정착 알림(0143) — 알림 파트의 내용이다. */
export interface SubagentNotice {
  toolCallId: string
  status?: 'completed' | 'failed' | 'stopped'
  durationMs?: number
  summary?: string
}

type OoValueTable = {
  'session.message': MessageGroup
  /** `isError` 는 끝 상태 cancelled(실행되지 않음) 의 오류 여부 · `askAnswer` 는 질문 답 · `settled` 는 처리기 정착. */
  'session.tool': MessageGroup & {
    isError?: boolean
    /** 철회(0362 D-013) — 폴백 재시도에서 거둔 도구 호출. cancelled 와 `_meta` 표지로 온다. */
    retracted?: true
    askAnswer?: { answers: Record<string, string | string[]>; response?: string }
    settled?: ToolSettlement
    artifact?: ArtifactRef
  }
  /** 턴 실패 영수증은 처리기가 정한다(구간 id 는 ACP 확장 `_meta`). */
  'session.state': MessageGroup & {
    error?: ClassifiedError
    failure?: TurnFailureReceipt
    nativeMessageId?: string
    /** 실패 영수증이 붙을 사용자 메시지 — 응답이 소비한 입력(어댑터 수신 사실, `_meta` 실패 칸). */
    responseInputIds?: string[]
    /** 백그라운드 목록 · 연결 사실(0362 D-019) — ACP 값 없이 이 칸만 싣는다. */
    backgroundFact?: Extract<
      BackgroundFact,
      { type: 'background.snapshot' | 'background.connection' }
    >
  }
  'session.permission': {
    planReview?: { toolCallId: string; input: unknown }
    approvalId?: string
    origin?: PermissionOrigin
    action?: PermissionAction
    resolution?: ApprovalResolution
  }
  /** `backgroundFact` 는 백그라운드 작업 · 호출 · 멈춤 요청 사실(0362 D-019) — ACP 값 없이 이 칸만 싣는다. */
  'session.task': MessageGroup & {
    notice?: SubagentNotice
    background?: true
    backgroundFact?: Extract<
      BackgroundFact,
      { type: 'background.task' | 'background.call' | 'background.control' }
    >
  }
  /** 세션 확정과 패치 — 패치가 있으면 세션이 정해졌다. */
  'session.info': { patch?: SessionPatch }
  'session.compaction': MessageGroup
  'session.notice': { retry?: { attempt: number; maxRetries: number; error: ClassifiedError } }
  'session.schedules': never
  'session.activity': { activity: Omit<ChatActivitySnapshot, 'type'> }
  'prompt.queued': {
    id: string
    createdAt: number
    requirements?: DiffRequirementAnchor[]
    attachmentViews?: AttachmentView[]
  }
  'prompt.accepted': {
    ids: string[]
    messageKey: string
    rowId: number
    createdAt: number
    text: string
    requirements?: DiffRequirementAnchor[]
    attachmentViews?: AttachmentView[]
    origin?: ReceivedMessageOrigin
  }
  'prompt.cancelled': { ids: string[]; error?: ClassifiedError }
  /** 하네스가 담은 출력 — 확인 전 출판 id. 확인된 참조는 저장 응답이다. */
  'artifact.published': MessageGroup & {
    toolCallId?: string
    publicationId?: string
    artifact?: ArtifactRef
    responseId?: string
  }
  'worktree.progress': { step: WorktreePrepareStep }
}

/**
 * 이벤트마다의 Orcinus orca 필드 — ACP 값과 그 `_meta` 에 없는 값만 둔다. `never` 는 뒤 단계가 정하는 칸이다(1단계는
 * 저장 스트림이 쓰는 칸만 정한다).
 */
export type SessionEventOoValues = Checked<
  OoValueTable,
  Empty<Exclude<SessionEventType, keyof OoValueTable>>,
  Empty<Exclude<keyof OoValueTable, SessionEventType>>,
  never,
  never
>

/**
 * 호스트 간 세션 이벤트. `sessionId` 는 ACP 값이 있으면 그 갱신의 세션(하위 세션이면 그 id), 없으면 채널 세션이다.
 * 종류로 좁히면 `acp` · `oo` 가 그 종류의 칸으로 좁혀진다.
 */
export type SessionEvent<T extends SessionEventType = SessionEventType> = T extends SessionEventType
  ? { type: T; sessionId: string; acp?: SessionEventAcpValues[T]; oo?: SessionEventOoValues[T] }
  : never

// 호스트 간 세션 이벤트의 이름과 ACP 동봉 규칙이다(ADR-015).
//
// 창 포트·피어 포트로 가는 세션 이벤트는 Orcinus orca 규약이다. 주 종류는 아래 이름이고, ACP v2 값은
// 에이전트 포트가 낸 모양 그대로 필드로만 싣는다. 이벤트마다의 Orcinus orca 고유 필드와 채널 전환은
// 새 어휘로 옮기는 handoff 가 정한다. 런타임 코드를 두지 않는다.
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

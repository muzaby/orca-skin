// ACP v2(Agent Client Protocol) 중 Orcinus orca 에이전트 포트가 쓰는 부분 — SDK 타입을 좁힌 층이다(ADR-015 · ADR-026).
//
// 원문: https://agentclientprotocol.com/protocol/v2/schema.md — 2026-12-11 읽음, elicitation 은 2026-12-15 읽음, protocolVersion 2.
// 모양의 정본은 `@agentclientprotocol/sdk` v2 진입점의 생성 타입이다(프록시 `./sdk` 로만 읽는다 — ADR-026).
// SDK 와 같은 타입은 그대로 별칭으로 두고, 다른 것은 SDK 타입에서 좁힌 필드만 바꾼다 — 좁히기는 셋이다:
// 쓰는 메서드·갱신·내용 종류만, 닫힌 값 목록(SDK 는 `| string` 으로 열려 있다), 스키마의 `minItems: 1` 배열은 비지 않은
// 튜플(SDK 는 `Array`). Orcinus orca 는 이 값을 만들기만 하므로 열린 가지를 받지 않는다. 런타임 코드를 두지 않는다.
import type * as Sdk from './sdk'

/** 스키마의 `minItems: 1` 배열 — SDK 타입은 빈 배열도 받는다. */
type NonEmpty<T> = [T, ...T[]]
/** SDK 타입의 일부 필드만 좁힌다 — 나머지 필드(이름·선택 여부·null 허용)는 SDK 그대로다. */
type Narrow<T, N> = Omit<T, keyof N> & N
/** 합집합의 갈래마다 같은 필드를 좁힌다. */
type NarrowEach<T, N> = T extends unknown ? Omit<T, keyof N> & N : never
/** 닫힌 값 목록 — SDK 의 열린 합집합에 들어가는 값만 고른다(목록 밖 값은 컴파일되지 않는다). */
type Closed<T extends U, U> = T

/** 스키마의 `_meta`. Orcinus orca 확장 키는 `com.orcinus-orca/<이름>` 이다(ADR-015). */
export type AcpMeta = NonNullable<Sdk.PromptRequest['_meta']>

export type AcpSessionId = Sdk.SessionId
export type AcpMessageId = Sdk.MessageId
export type AcpToolCallId = Sdk.ToolCallId
export type AcpTerminalId = Sdk.TerminalId
export type AcpCompactionId = Sdk.CompactionId
export type AcpPermissionOptionId = Sdk.PermissionOptionId
export type AcpSessionConfigId = Sdk.SessionConfigId
export type AcpSessionConfigValueId = Sdk.SessionConfigValueId
export type AcpSessionConfigGroupId = Sdk.SessionConfigGroupId
/** 절대 경로. */
export type AcpAbsolutePath = Sdk.AbsolutePath
/** MIME 형식. */
export type AcpMediaType = Sdk.MediaType

// ── 내용 ─────────────────────────────────────────────────────────────────────

export type AcpRole = Closed<'assistant' | 'user', Sdk.Role>
export type AcpAnnotations = Narrow<Sdk.Annotations, { audience?: AcpRole[] | null }>
export type AcpIcon = Narrow<Sdk.Icon, { theme?: Closed<'light' | 'dark', Sdk.IconTheme> | null }>
export type AcpTextResourceContents = Sdk.TextResourceContents
export type AcpBlobResourceContents = Sdk.BlobResourceContents
type Block<K extends string> = Extract<Sdk.ContentBlock, { type: K }>
/** 쓰는 내용 종류 넷(글 · 이미지 · 자원 링크 · 자원) — `audio` 는 쓰지 않는다. */
export type AcpContentBlock =
  | Narrow<Block<'text'>, { annotations?: AcpAnnotations | null }>
  | Narrow<Block<'image'>, { annotations?: AcpAnnotations | null }>
  | Narrow<
      Block<'resource_link'>,
      { icons?: AcpIcon[] | null; annotations?: AcpAnnotations | null }
    >
  | Narrow<Block<'resource'>, { annotations?: AcpAnnotations | null }>

// ── 도구 호출 ─────────────────────────────────────────────────────────────────

export type AcpToolKind = Closed<
  | 'read'
  | 'edit'
  | 'delete'
  | 'move'
  | 'search'
  | 'execute'
  | 'think'
  | 'fetch'
  | 'switch_mode'
  | 'other',
  Sdk.ToolKind
>
export type AcpToolCallStatus = Closed<
  'pending' | 'in_progress' | 'paused' | 'completed' | 'failed' | 'cancelled',
  Sdk.ToolCallStatus
>
export type AcpToolCallLocation = Sdk.ToolCallLocation
export type AcpDiffFileType = Closed<'text' | 'binary' | 'directory' | 'symlink', Sdk.DiffFileType>
export type AcpDiffChange = NarrowEach<
  Extract<Sdk.DiffChange, { operation: 'add' | 'delete' | 'modify' | 'move' | 'copy' }>,
  { fileType?: AcpDiffFileType | null }
>
export type AcpDiffPatch = Narrow<
  Sdk.DiffPatch,
  { format: Closed<'git_patch', Sdk.DiffPatchFormat> }
>
type ToolContent<K extends string> = Extract<Sdk.ToolCallContent, { type: K }>
export type AcpToolCallContent =
  | Narrow<ToolContent<'content'>, { content: AcpContentBlock }>
  | Narrow<ToolContent<'diff'>, { changes: NonEmpty<AcpDiffChange>; patch?: AcpDiffPatch | null }>
  | ToolContent<'terminal'>
  | ToolContent<'session'>
/** 도구 호출·터미널·하위 에이전트의 `capabilities` — `cancel` 이 있으면 그 단위를 취소할 수 있다(세 SDK 타입이 같은 모양이다). */
export type AcpCancelCapabilities = Sdk.ToolCallCapabilities
export type AcpToolCallUpdate = Narrow<
  Sdk.ToolCallUpdate,
  {
    kind?: AcpToolKind | null
    status?: AcpToolCallStatus | null
    content?: AcpToolCallContent[] | null
  }
>

// ── 세션 상태 ─────────────────────────────────────────────────────────────────

export type AcpBackgroundWork = Extract<
  Sdk.BackgroundWork,
  { type: 'terminal' | 'tool_call' | 'subagent' }
>
export type AcpStopReason = Closed<
  'end_turn' | 'max_tokens' | 'max_turn_requests' | 'refusal' | 'cancelled' | 'error',
  NonNullable<Sdk.IdleStateUpdate['stopReason']>
>
/** JSON-RPC 오류 객체. */
export type AcpError = Sdk.Error
/** 요청 취소 — 삽입 전에 취소된 prompt 는 이 코드로 답한다(SDK `ErrorCode` 는 `| number` 로 열려 있다). */
export type AcpRequestCancelledCode = -32800
type Background = { background?: AcpBackgroundWork[] | null; _meta?: AcpMeta | null }
/** `idle` 의 `error` 는 `stopReason: 'error'` 일 때만 싣는다. 끝 사유마다 갈래를 나눠 SDK 의 갈래에 그대로 맞는다. */
export type AcpStateUpdate =
  | (Background & { state: 'running' })
  | (Background & { state: 'requires_action' })
  | (Background & { state: 'unknown' })
  | (Background & { state: 'idle'; stopReason?: null })
  | {
      [R in Exclude<AcpStopReason, 'error'>]: Background & { state: 'idle'; stopReason: R }
    }[Exclude<AcpStopReason, 'error'>]
  | (Background & { state: 'idle'; stopReason: 'error'; error?: AcpError | null })

// ── 설정 ─────────────────────────────────────────────────────────────────────

export type AcpSessionConfigOptionCategory = Closed<
  'mode' | 'model' | 'model_config' | 'speed' | 'thought_level',
  Sdk.SessionConfigOptionCategory
>
export type AcpSessionConfigSelectOption = Sdk.SessionConfigSelectOption
export type AcpSessionConfigSelectGroup = Narrow<
  Sdk.SessionConfigSelectGroup,
  { options: NonEmpty<AcpSessionConfigSelectOption> }
>
type ConfigOption<K extends string> = Extract<Sdk.SessionConfigOption, { type: K }>
type ConfigOptionNarrow = { category?: AcpSessionConfigOptionCategory | null }
export type AcpSessionConfigOption =
  | Narrow<
      ConfigOption<'select'>,
      ConfigOptionNarrow & {
        options: NonEmpty<AcpSessionConfigSelectOption> | NonEmpty<AcpSessionConfigSelectGroup>
      }
    >
  | Narrow<ConfigOption<'boolean'>, ConfigOptionNarrow>

// ── 세션 갱신(session/update) ────────────────────────────────────────────────

type Update<K extends string> = Extract<Sdk.SessionUpdate, { sessionUpdate: K }>
type MessageUpsert<K extends string> = Narrow<Update<K>, { content?: AcpContentBlock[] | null }>
type MessageChunk<K extends string> = Narrow<Update<K>, { content: AcpContentBlock }>
export type AcpSessionUpdate =
  | MessageUpsert<'user_message'>
  | MessageUpsert<'agent_message'>
  | MessageChunk<'agent_message_chunk'>
  | MessageUpsert<'agent_thought'>
  | MessageChunk<'agent_thought_chunk'>
  | (AcpToolCallUpdate & { sessionUpdate: 'tool_call_update' })
  | Narrow<Update<'tool_call_content_chunk'>, { content: AcpToolCallContent }>
  | (AcpStateUpdate & { sessionUpdate: 'state_update' })
  | Update<'usage_update'>
  | Narrow<Update<'subagent_update'>, { state?: AcpStateUpdate | null }>
  | Update<'terminal_update'>
  | Update<'terminal_output_chunk'>
  | Update<'session_info_update'>
  | Narrow<Update<'config_option_update'>, { configOptions: AcpSessionConfigOption[] }>
  | Narrow<
      Update<'compaction_update'>,
      {
        status?: Closed<
          'in_progress' | 'completed' | 'failed' | 'cancelled',
          Sdk.CompactionStatus
        > | null
        summary?: AcpContentBlock[] | null
      }
    >
  | Narrow<Update<'compaction_summary_chunk'>, { content: AcpContentBlock }>
  | Narrow<Update<'notice'>, { severity: Closed<'info' | 'warning' | 'error', Sdk.NoticeSeverity> }>
export type AcpSessionUpdateKind = AcpSessionUpdate['sessionUpdate']

// ── 메서드 ────────────────────────────────────────────────────────────────────

type Methods = typeof Sdk.methods
/** 에이전트 포트가 쓰는 ACP 메서드 — SDK 메서드 상수 중 쓰는 것. 보내는 쪽은 ADR-015 의 포트 표가 정한다. */
export type AcpMethod =
  | Methods['agent']['session']['prompt']
  | Methods['agent']['session']['cancel']
  | Methods['client']['session']['requestPermission']
  | Methods['agent']['session']['setConfigOption']
  | Methods['client']['session']['update']
  | Methods['client']['elicitation']['create']
  | Methods['agent']['terminal']['cancel']
  | Methods['agent']['toolCall']['cancel']
/** `session/prompt` 요청. `idempotencyKey` 는 1~255자, 같은 세션에서 같은 키면 같은 messageId 를 받는다. */
export type AcpPromptRequest = Narrow<Sdk.PromptRequest, { prompt: NonEmpty<AcpContentBlock> }>
/** 삽입한 뒤에만 오는 응답. 끝남은 `state_update` 가 알린다. */
export type AcpPromptResponse = Sdk.PromptResponse
export type AcpCancelSessionNotification = Sdk.CancelSessionNotification
/** `terminal/cancel` — 그 터미널의 프로세스를 멈춘다(터미널을 놓지 않는다). `capabilities.cancel` 을 알린 터미널만. */
export type AcpCancelTerminalRequest = Sdk.CancelTerminalRequest
/** 받았다는 뜻일 뿐 멈췄다는 뜻이 아니다 — 멈춤은 `exitStatus` 가 알린다. */
export type AcpCancelTerminalResponse = Sdk.CancelTerminalResponse
/** `tool_call/cancel` — 그 도구 호출의 일을 멈춘다. `capabilities.cancel` 을 알린 도구 호출만. */
export type AcpCancelToolCallRequest = Sdk.CancelToolCallRequest
/** 받았다는 뜻일 뿐 — 멈춤은 끝 상태가 알린다. */
export type AcpCancelToolCallResponse = Sdk.CancelToolCallResponse
export type AcpPermissionOptionKind = Closed<
  'allow_once' | 'allow_always' | 'reject_once' | 'reject_always',
  Sdk.PermissionOptionKind
>
export type AcpPermissionOption = Narrow<Sdk.PermissionOption, { kind: AcpPermissionOptionKind }>
type Subject<K extends string> = Extract<Sdk.RequestPermissionSubject, { type: K }>
export type AcpRequestPermissionSubject =
  Narrow<Subject<'tool_call'>, { toolCall: AcpToolCallUpdate }> | Subject<'command'>
export type AcpRequestPermissionRequest = Narrow<
  Sdk.RequestPermissionRequest,
  { options: NonEmpty<AcpPermissionOption>; subject?: AcpRequestPermissionSubject | null }
>
export type AcpRequestPermissionOutcome = Extract<
  Sdk.RequestPermissionOutcome,
  { outcome: 'cancelled' | 'selected' }
>
export type AcpRequestPermissionResponse = Narrow<
  Sdk.RequestPermissionResponse,
  { outcome: AcpRequestPermissionOutcome }
>
/** 고르기 선택지 — `const` 가 답의 값이다. */
export type AcpEnumOption = Sdk.EnumOption
export type AcpStringFormat = Closed<'email' | 'uri' | 'date' | 'date-time', Sdk.StringFormat>
type Property<K extends string> = Extract<Sdk.ElicitationPropertySchema, { type: K }>
/** 글 · 하나 고르기(`enum` 또는 `oneOf`). */
export type AcpStringPropertySchema = Narrow<
  Property<'string'>,
  {
    format?: AcpStringFormat | null
    enum?: NonEmpty<string> | null
    oneOf?: NonEmpty<AcpEnumOption> | null
  }
>
export type AcpNumberPropertySchema = Property<'number'>
export type AcpIntegerPropertySchema = Property<'integer'>
export type AcpBooleanPropertySchema = Property<'boolean'>
/** 여러 개 고르기의 항목 — 값 목록(`type: 'string'` + `enum`) 또는 제목 붙은 선택지(`anyOf`, `type` 없음). */
export type AcpMultiSelectItems =
  | Narrow<Extract<Sdk.MultiSelectItems, { type: 'string' }>, { enum: NonEmpty<string> }>
  | Narrow<Sdk.TitledMultiSelectItems, { anyOf: NonEmpty<AcpEnumOption>; type?: never }>
export type AcpMultiSelectPropertySchema = Narrow<Property<'array'>, { items: AcpMultiSelectItems }>
export type AcpElicitationPropertySchema =
  | AcpStringPropertySchema
  | AcpNumberPropertySchema
  | AcpIntegerPropertySchema
  | AcpBooleanPropertySchema
  | AcpMultiSelectPropertySchema
export type AcpElicitationSchema = Narrow<
  Sdk.ElicitationSchema,
  { properties: { [name: string]: AcpElicitationPropertySchema } }
>
/** `elicitation/create` 요청 — form 모드 · 세션 범위만 쓴다(url 모드 · 요청 범위는 쓰지 않는다). */
export type AcpCreateElicitationRequest = Sdk.ElicitationSessionScope & {
  mode: 'form'
  message: string
  requestedSchema: AcpElicitationSchema
  _meta?: AcpMeta | null
}
export type AcpElicitationContentValue = string | number | boolean | string[]
type ElicitationAction<K extends string> = Extract<Sdk.CreateElicitationResponse, { action: K }>
/** 받음(답한 속성만 `content` 에) · 거절 · 닫음. */
export type AcpCreateElicitationResponse =
  | Narrow<
      ElicitationAction<'accept'>,
      { content?: { [name: string]: AcpElicitationContentValue } | null }
    >
  | ElicitationAction<'decline'>
  | ElicitationAction<'cancel'>
/** `type`·`value` 는 요청 객체에 펼쳐 싣는다(스키마의 anyOf 가지). */
export type AcpSetSessionConfigOptionRequest = Extract<
  Sdk.SetSessionConfigOptionRequest,
  { type: 'id' | 'boolean' }
>
export type AcpSetSessionConfigOptionResponse = Narrow<
  Sdk.SetSessionConfigOptionResponse,
  { configOptions: AcpSessionConfigOption[] }
>
export type AcpUpdateSessionNotification = Narrow<
  Sdk.UpdateSessionNotification,
  { update: AcpSessionUpdate }
>

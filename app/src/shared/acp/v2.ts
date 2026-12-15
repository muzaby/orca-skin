// ACP v2(Agent Client Protocol) 중 Orcinus orca 에이전트 포트가 쓰는 부분만 옮긴 타입이다(ADR-015).
//
// 원문: https://agentclientprotocol.com/protocol/v2/schema.md — 2026-12-11 읽음, elicitation 은 2026-12-15 읽음, protocolVersion 2.
// 생성 원본: https://github.com/agentclientprotocol/agent-client-protocol 의 schema/v2/schema.json.
// 쓰는 메서드·갱신 종류만 옮기고, 옮긴 객체는 스키마의 필드를 이름·선택 여부·null 허용까지 그대로 둔다.
// 스키마의 열린 값(모르는 값을 받는 `other`·`unknown` 가지)은 옮기지 않는다 — Orcinus orca 는 이 값을 만들기만 한다.
// 런타임 코드를 두지 않는다.

/** 스키마의 `_meta`. Orcinus orca 확장 키는 `com.orcinus-orca/<이름>` 이다(ADR-015). */
export type AcpMeta = { [key: string]: unknown }
type Meta = { _meta?: AcpMeta | null }
/** 스키마의 `minItems: 1` 배열. */
type NonEmpty<T> = [T, ...T[]]

export type AcpSessionId = string
export type AcpMessageId = string
export type AcpToolCallId = string
export type AcpTerminalId = string
export type AcpCompactionId = string
export type AcpPermissionOptionId = string
export type AcpSessionConfigId = string
export type AcpSessionConfigValueId = string
export type AcpSessionConfigGroupId = string
/** 절대 경로. */
export type AcpAbsolutePath = string
/** MIME 형식. */
export type AcpMediaType = string

// ── 내용 ─────────────────────────────────────────────────────────────────────

export type AcpRole = 'assistant' | 'user'
export type AcpAnnotations = Meta & {
  audience?: AcpRole[] | null
  lastModified?: string | null
  priority?: number | null
}
export type AcpIcon = Meta & {
  src: string
  mimeType?: AcpMediaType | null
  sizes?: string[] | null
  theme?: 'light' | 'dark' | null
}
export type AcpTextResourceContents = Meta & {
  text: string
  uri: string
  mimeType?: AcpMediaType | null
}
export type AcpBlobResourceContents = Meta & {
  blob: string
  uri: string
  mimeType?: AcpMediaType | null
}
export type AcpContentBlock =
  | (Meta & { type: 'text'; text: string; annotations?: AcpAnnotations | null })
  | (Meta & {
      type: 'image'
      data: string
      mimeType: AcpMediaType
      uri?: string | null
      annotations?: AcpAnnotations | null
    })
  | (Meta & {
      type: 'resource_link'
      uri: string
      name: string
      title?: string | null
      description?: string | null
      mimeType?: AcpMediaType | null
      size?: number | null
      icons?: AcpIcon[] | null
      annotations?: AcpAnnotations | null
    })
  | (Meta & {
      type: 'resource'
      resource: AcpTextResourceContents | AcpBlobResourceContents
      annotations?: AcpAnnotations | null
    })

// ── 도구 호출 ─────────────────────────────────────────────────────────────────

export type AcpToolKind =
  | 'read'
  | 'edit'
  | 'delete'
  | 'move'
  | 'search'
  | 'execute'
  | 'think'
  | 'fetch'
  | 'switch_mode'
  | 'other'
export type AcpToolCallStatus =
  'pending' | 'in_progress' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type AcpToolCallLocation = Meta & { path: AcpAbsolutePath; line?: number | null }
export type AcpDiffFileType = 'text' | 'binary' | 'directory' | 'symlink'
export type AcpDiffChange = Meta & {
  fileType?: AcpDiffFileType | null
  mimeType?: AcpMediaType | null
} & (
    | { operation: 'add'; path: AcpAbsolutePath }
    | { operation: 'delete'; path: AcpAbsolutePath }
    | { operation: 'modify'; path: AcpAbsolutePath }
    | { operation: 'move'; oldPath: AcpAbsolutePath; path: AcpAbsolutePath }
    | { operation: 'copy'; oldPath: AcpAbsolutePath; path: AcpAbsolutePath }
  )
export type AcpDiffPatch = Meta & { format: 'git_patch'; text: string }
export type AcpToolCallContent =
  | (Meta & { type: 'content'; content: AcpContentBlock })
  | (Meta & { type: 'diff'; changes: NonEmpty<AcpDiffChange>; patch?: AcpDiffPatch | null })
  | (Meta & { type: 'terminal'; terminalId: AcpTerminalId })
  | (Meta & { type: 'session'; sessionId: AcpSessionId })
/** 도구 호출·터미널·하위 에이전트의 `capabilities` — `cancel` 이 있으면 그 단위를 취소할 수 있다. */
export type AcpCancelCapabilities = Meta & { cancel?: Meta | null }
export type AcpToolCallUpdate = Meta & {
  toolCallId: AcpToolCallId
  title?: string | null
  name?: string | null
  kind?: AcpToolKind | null
  status?: AcpToolCallStatus | null
  content?: AcpToolCallContent[] | null
  locations?: AcpToolCallLocation[] | null
  rawInput?: unknown
  rawOutput?: unknown
  capabilities?: AcpCancelCapabilities | null
}

// ── 세션 상태 ─────────────────────────────────────────────────────────────────

export type AcpBackgroundWork =
  | (Meta & { type: 'terminal'; terminalId: AcpTerminalId })
  | (Meta & { type: 'tool_call'; toolCallId: AcpToolCallId })
  | (Meta & { type: 'subagent'; sessionId: AcpSessionId })
export type AcpStopReason =
  'end_turn' | 'max_tokens' | 'max_turn_requests' | 'refusal' | 'cancelled' | 'error'
/** JSON-RPC 오류 객체. */
export type AcpError = { code: number; message: string; data?: unknown }
/** 요청 취소 — 삽입 전에 취소된 prompt 는 이 코드로 답한다. */
export type AcpRequestCancelledCode = -32800
type Background = Meta & { background?: AcpBackgroundWork[] | null }
/** `idle` 의 `error` 는 `stopReason: 'error'` 일 때만 싣는다. */
export type AcpStateUpdate =
  | (Background & { state: 'running' })
  | (Background & { state: 'requires_action' })
  | (Background & { state: 'unknown' })
  | (Background & { state: 'idle'; stopReason?: Exclude<AcpStopReason, 'error'> | null })
  | (Background & { state: 'idle'; stopReason: 'error'; error?: AcpError | null })

// ── 설정 ─────────────────────────────────────────────────────────────────────

export type AcpSessionConfigOptionCategory =
  'mode' | 'model' | 'model_config' | 'speed' | 'thought_level'
export type AcpSessionConfigSelectOption = Meta & {
  value: AcpSessionConfigValueId
  name: string
  description?: string | null
}
export type AcpSessionConfigSelectGroup = Meta & {
  groupId: AcpSessionConfigGroupId
  name: string
  options: NonEmpty<AcpSessionConfigSelectOption>
}
export type AcpSessionConfigOption = Meta & {
  configId: AcpSessionConfigId
  name: string
  description?: string | null
  category?: AcpSessionConfigOptionCategory | null
} & (
    | {
        type: 'select'
        currentValue: AcpSessionConfigValueId
        options: NonEmpty<AcpSessionConfigSelectOption> | NonEmpty<AcpSessionConfigSelectGroup>
      }
    | { type: 'boolean'; currentValue: boolean }
  )

// ── 세션 갱신(session/update) ────────────────────────────────────────────────

type MessageUpsert = Meta & { messageId: AcpMessageId; content?: AcpContentBlock[] | null }
type MessageChunk = Meta & { messageId: AcpMessageId; content: AcpContentBlock }
export type AcpSessionUpdate =
  | (MessageUpsert & { sessionUpdate: 'user_message' })
  | (MessageUpsert & { sessionUpdate: 'agent_message' })
  | (MessageChunk & { sessionUpdate: 'agent_message_chunk' })
  | (MessageUpsert & { sessionUpdate: 'agent_thought' })
  | (MessageChunk & { sessionUpdate: 'agent_thought_chunk' })
  | (AcpToolCallUpdate & { sessionUpdate: 'tool_call_update' })
  | (Meta & {
      sessionUpdate: 'tool_call_content_chunk'
      toolCallId: AcpToolCallId
      content: AcpToolCallContent
    })
  | (AcpStateUpdate & { sessionUpdate: 'state_update' })
  | (Meta & {
      sessionUpdate: 'usage_update'
      used?: number | null
      size?: number | null
      cost?: (Meta & { amount: number; currency: string }) | null
    })
  | (Meta & {
      sessionUpdate: 'subagent_update'
      sessionId: AcpSessionId
      title?: string | null
      description?: string | null
      cwd?: AcpAbsolutePath | null
      additionalDirectories?: AcpAbsolutePath[] | null
      capabilities?: AcpCancelCapabilities | null
      state?: AcpStateUpdate | null
    })
  | (Meta & {
      sessionUpdate: 'terminal_update'
      terminalId: AcpTerminalId
      command?: string | null
      cwd?: AcpAbsolutePath | null
      exitStatus?: (Meta & { exitCode?: number | null; signal?: string | null }) | null
      output?: (Meta & { data: string }) | null
      size?: (Meta & { cols: number; rows: number }) | null
      capabilities?: AcpCancelCapabilities | null
    })
  | (Meta & { sessionUpdate: 'terminal_output_chunk'; terminalId: AcpTerminalId; data: string })
  | (Meta & {
      sessionUpdate: 'session_info_update'
      title?: string | null
      updatedAt?: string | null
    })
  | (Meta & { sessionUpdate: 'config_option_update'; configOptions: AcpSessionConfigOption[] })
  | (Meta & {
      sessionUpdate: 'compaction_update'
      compactionId: AcpCompactionId
      status?: 'in_progress' | 'completed' | 'failed' | 'cancelled' | null
      error?: string | null
      summary?: AcpContentBlock[] | null
    })
  | (Meta & {
      sessionUpdate: 'compaction_summary_chunk'
      compactionId: AcpCompactionId
      content: AcpContentBlock
    })
  | (Meta & {
      sessionUpdate: 'notice'
      severity: 'info' | 'warning' | 'error'
      title: string
      description?: string | null
    })
export type AcpSessionUpdateKind = AcpSessionUpdate['sessionUpdate']

// ── 메서드 ────────────────────────────────────────────────────────────────────

/** 에이전트 포트가 쓰는 ACP 메서드. 보내는 쪽은 ADR-015 의 포트 표가 정한다. */
export type AcpMethod =
  | 'session/prompt'
  | 'session/cancel'
  | 'session/request_permission'
  | 'session/set_config_option'
  | 'session/update'
  | 'elicitation/create'
  | 'terminal/cancel'
  | 'tool_call/cancel'
/** `session/prompt` 요청. `idempotencyKey` 는 1~255자, 같은 세션에서 같은 키면 같은 messageId 를 받는다. */
export type AcpPromptRequest = Meta & {
  sessionId: AcpSessionId
  prompt: NonEmpty<AcpContentBlock>
  idempotencyKey?: string | null
}
/** 삽입한 뒤에만 오는 응답. 끝남은 `state_update` 가 알린다. */
export type AcpPromptResponse = Meta & { messageId: AcpMessageId }
export type AcpCancelSessionNotification = Meta & { sessionId: AcpSessionId }
/** `terminal/cancel` — 그 터미널의 프로세스를 멈춘다(터미널을 놓지 않는다). `capabilities.cancel` 을 알린 터미널만. */
export type AcpCancelTerminalRequest = Meta & { sessionId: AcpSessionId; terminalId: AcpTerminalId }
/** 받았다는 뜻일 뿐 멈췄다는 뜻이 아니다 — 멈춤은 `exitStatus` 가 알린다. */
export type AcpCancelTerminalResponse = Meta
/** `tool_call/cancel` — 그 도구 호출의 일을 멈춘다. `capabilities.cancel` 을 알린 도구 호출만. */
export type AcpCancelToolCallRequest = Meta & { sessionId: AcpSessionId; toolCallId: AcpToolCallId }
/** 받았다는 뜻일 뿐 — 멈춤은 끝 상태가 알린다. */
export type AcpCancelToolCallResponse = Meta
export type AcpPermissionOptionKind =
  'allow_once' | 'allow_always' | 'reject_once' | 'reject_always'
export type AcpPermissionOption = Meta & {
  optionId: AcpPermissionOptionId
  name: string
  kind: AcpPermissionOptionKind
}
export type AcpRequestPermissionSubject =
  | (Meta & { type: 'tool_call'; toolCall: AcpToolCallUpdate })
  | (Meta & {
      type: 'command'
      command: string
      cwd: AcpAbsolutePath
      terminalId?: AcpTerminalId | null
      toolCallId?: AcpToolCallId | null
    })
export type AcpRequestPermissionRequest = Meta & {
  sessionId: AcpSessionId
  title: string
  options: NonEmpty<AcpPermissionOption>
  description?: string | null
  subject?: AcpRequestPermissionSubject | null
}
export type AcpRequestPermissionOutcome =
  | (Meta & { outcome: 'cancelled' })
  | (Meta & { outcome: 'selected'; optionId: AcpPermissionOptionId })
export type AcpRequestPermissionResponse = Meta & { outcome: AcpRequestPermissionOutcome }
/** 고르기 선택지 — `const` 가 답의 값이다. */
export type AcpEnumOption = Meta & { const: string; title: string; description?: string | null }
export type AcpStringFormat = 'email' | 'uri' | 'date' | 'date-time'
/** 글 · 하나 고르기(`enum` 또는 `oneOf`). */
export type AcpStringPropertySchema = Meta & {
  type: 'string'
  title?: string | null
  description?: string | null
  minLength?: number | null
  maxLength?: number | null
  format?: AcpStringFormat | null
  default?: string | null
  enum?: NonEmpty<string> | null
  oneOf?: NonEmpty<AcpEnumOption> | null
}
export type AcpNumberPropertySchema = Meta & {
  type: 'number'
  title?: string | null
  description?: string | null
  minimum?: number | null
  maximum?: number | null
  default?: number | null
}
export type AcpIntegerPropertySchema = Meta & {
  type: 'integer'
  title?: string | null
  description?: string | null
  minimum?: number | null
  maximum?: number | null
  default?: number | null
}
export type AcpBooleanPropertySchema = Meta & {
  type: 'boolean'
  title?: string | null
  description?: string | null
  default?: boolean | null
}
/** 여러 개 고르기의 항목 — 값 목록(`type: 'string'` + `enum`) 또는 제목 붙은 선택지(`anyOf`, `type` 없음). */
export type AcpMultiSelectItems =
  | (Meta & { type: 'string'; enum: NonEmpty<string> })
  | (Meta & { anyOf: NonEmpty<AcpEnumOption>; type?: never })
export type AcpMultiSelectPropertySchema = Meta & {
  type: 'array'
  title?: string | null
  description?: string | null
  minItems?: number | null
  maxItems?: number | null
  items: AcpMultiSelectItems
  default?: string[] | null
}
export type AcpElicitationPropertySchema =
  | AcpStringPropertySchema
  | AcpNumberPropertySchema
  | AcpIntegerPropertySchema
  | AcpBooleanPropertySchema
  | AcpMultiSelectPropertySchema
export type AcpElicitationSchema = Meta & {
  type: 'object'
  title?: string | null
  properties: { [name: string]: AcpElicitationPropertySchema }
  required?: string[] | null
  description?: string | null
}
/** `elicitation/create` 요청 — form 모드 · 세션 범위만 옮긴다(url 모드 · 요청 범위는 쓰지 않는다). */
export type AcpCreateElicitationRequest = Meta & {
  mode: 'form'
  message: string
  requestedSchema: AcpElicitationSchema
  sessionId: AcpSessionId
  toolCallId?: AcpToolCallId | null
}
export type AcpElicitationContentValue = string | number | boolean | string[]
/** 받음(답한 속성만 `content` 에) · 거절 · 닫음. */
export type AcpCreateElicitationResponse = Meta &
  (
    | { action: 'accept'; content?: { [name: string]: AcpElicitationContentValue } | null }
    | { action: 'decline' }
    | { action: 'cancel' }
  )
/** `type`·`value` 는 요청 객체에 펼쳐 싣는다(스키마의 anyOf 가지). */
export type AcpSetSessionConfigOptionRequest = Meta & {
  sessionId: AcpSessionId
  configId: AcpSessionConfigId
} & ({ type: 'id'; value: AcpSessionConfigValueId } | { type: 'boolean'; value: boolean })
export type AcpSetSessionConfigOptionResponse = Meta & { configOptions: AcpSessionConfigOption[] }
export type AcpUpdateSessionNotification = Meta & {
  sessionId: AcpSessionId
  update: AcpSessionUpdate
}

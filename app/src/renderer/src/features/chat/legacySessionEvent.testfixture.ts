// 0360 이전 렌더러 단위·통합 시험 픽스처용 변환기 — 프로덕션 코드에서 import 금지(*.testfixture.ts).
// 옛 LegacySessionEvent 표본을 0360 §10-A 의 SessionEvent 모양으로 바꿔 기존 시험이 새 화면 수신기를
// 그대로 검증할 수 있게 한다.
import type { ArtifactRef } from '../../../../shared/artifacts'
import type {
  AgentKind,
  ApprovalResolution,
  AttachmentView,
  ChatActivitySnapshot,
  DiffRequirementAnchor,
  PermissionOrigin,
  Backend,
  ClassifiedError,
  PermissionAction,
  ProviderReportedTelemetry,
  SubagentTaskMeta,
  TurnFailureReceipt,
  WorktreeDisplay,
  WorktreePrepareStep
} from '../../../../shared/ipc'
import type { NormalizedPermissionMode } from '../../../../shared/permission-mode'
import type { ReceivedMessageOrigin, SessionSchedule } from '../../../../shared/session-schedules'
import type { NonExecution } from '../../../../shared/tool-outcome'

import type { ResponseBoundary } from '../../../../shared/response-boundary'
export interface LegacyMessageOwner {
  messageKey?: string
  messageKeySource?: 'owner'
}

export type LegacySessionEvent =
  | ({ type: 'response.boundary'; sessionId: string; boundary: ResponseBoundary } & LegacyMessageOwner)
  | {
      type: 'session.updated'
      sessionId: string
      // 새 variant 를 만들지 않고 같은 patch 에 optional 로 얹는다 — **누락 = 무변경**이고
      // 소비자(reducer)는 있는 키만 병합한다(0212 §10 EP-02).
      //   worktree    표시 정본(0211). 0210 D-109 가 폴백 통지를 `patch.cwd` 하나로 고정했으므로
      //               같은 patch 에 얹는다. **키 부재 · `null` · 객체 셋이 다른 사실**이다 —
      //               부재는 무변경, `null` 은 표시 정본 소실(폴백), 객체는 덮어쓰기다(0211 D-022).
      //   agentTools  SDK init 의 `tools` 전량. **부재(undefined)와 빈/미포함은 다른 사실**이다 —
      //               부재는 "판정 불가" 라 기능 안내를 띄우지 않는다(0212 D-005 · EP-01).
      //   cliVersion  init 의 `claude_code_version`. 안내 문구가 실제 버전을 말하게 한다.
      patch: {
        backend?: Backend
        projectId?: string | null
        // 이번 신규 세션이 실제 프로젝트 행을 생성했을 때만 보내는 일회성 nav 신호.
        projectCreated?: boolean
        agentKind?: AgentKind
        model?: string
        permissionMode?: NormalizedPermissionMode
        cwd?: string
        worktree?: WorktreeDisplay | null
        agentTools?: string[]
        cliVersion?: string
      }
    }
  // 0211 — worktree 격리 **신규 세션**의 준비 진행. 세션 id 발급 전이라 `sessionId` 가 없고
  // renderer 는 `message.queued` 와 같은 규칙으로 `pendingNewChatKey` 에 라우팅한다.
  // 미영속 UI 신호다(버스 미경유 — history/usage 미소비).
  | { type: 'worktree.preparing'; step: WorktreePrepareStep }
  | {
      type: 'message.delta'
      sessionId: string
      delta: { text: string }
      parentToolRunId?: string
      messageKey?: string
    }
  // pending message queue 간접 관찰 3종(0067 — 구 steer.* 일반화). 모든 사용자 프롬프트가
  // queued(pending 버블) → committed(echo 커밋, 정식 버블 승격) 로 흐르고, cancelled 는 held
  // 취소(단건 hover / 중단 버튼 전량 — renderer 가 잔존 항목 텍스트를 draft 로 복원).
  // 새 세션 send 는 sessionId 미확정이라 optional — renderer 는 clientKey/pendingNewChatKey 로
  // 라우팅한다.
  | {
      type: 'message.queued'
      sessionId?: string
      id: string
      text: string
      attachmentViews?: AttachmentView[]
      requirements?: DiffRequirementAnchor[]
      createdAt: number
    }
  // main 내부 커밋 신호(renderer 미전달) — 포트 prompt 어댑터는 처리기(SessionRuntime)가 하네스
  // 삽입(`user_message`)과 prompt 응답 `messageId` 를 대조해 낸다(ADR-022). 지금 길 어댑터(mock 등)는
  // 어댑터가 echo 한 순간. TurnCoordinator 가 pending 소비 확정에만 쓰고 persist/forward 하지 않는다.
  // uuid = 주입 배치 uuid(미보존 시 text 매칭 폴백, 0060 D1).
  | { type: 'input.echo'; sessionId: string; text: string; uuid?: string; nativeMessageId?: string }
  | {
      type: 'input.received'
      sessionId: string
      nativeMessageId?: string
      text: string
      uuid?: string
      origin: ReceivedMessageOrigin
    }
  | {
      type: 'session.schedules'
      sessionId: string
      schedules: SessionSchedule[]
      /** ScheduleWakeup 성공 후 전체 Stop 목록을 받기 전의 확인된 대기. */
      pendingWakeup?: boolean
    }
  | {
      type: 'message.committed'
      messageKey: string
      sessionId: string
      ids: string[]
      text: string
      attachmentViews?: AttachmentView[]
      requirements?: DiffRequirementAnchor[]
      messageId: number
      createdAt: number
      origin?: ReceivedMessageOrigin
    }
  | { type: 'message.cancelled'; sessionId: string; ids: string[] }
  // 소유권 전이(0151) — pending 버블이 held(취소 가능) ↔ submitted(stdin 주입 완료, 취소 불가)
  // 사이를 오갈 때 발신한다. `submitted:true` 면 renderer 는 취소 버튼을 감추고 "전달됨" 으로
  // 표시하고, `false`(예약 롤백 — 닫힌 입력 스트림 등)면 다시 취소 가능 상태로 되돌린다.
  // message.queued 동렬의 **미영속 UI 상태 신호**(버스 미경유 — history/usage 미소비).
  | { type: 'message.submitted'; sessionId: string; ids: string[]; submitted: boolean }
  | ({ type: 'chat.activity' } & ChatActivitySnapshot)
  // SDK 네이티브 압축 완료(system/compact_boundary → 정규화, 0064). 도착 세션 transcript 에
  // 압축 경계를 표시한다. preTokens/postTokens = 압축 전/후 토큰 수(compact_metadata 의
  // pre_tokens/post_tokens — post 는 SDK optional). postTokens 는 압축 후 컨텍스트 실측이라
  // 구분선 "pre → post" 표기와 도넛 근사(0065 r2)의 1순위 참조다.
  | {
      type: 'session.compacted'
      messageKey?: string
      messageKeySource?: 'owner'
      sessionId: string
      nativeMessageId?: string
      trigger?: 'manual' | 'auto'
      preTokens?: number
      postTokens?: number
    }
  | {
      type: 'message.completed'
      messageKey?: string
      messageKeySource?: 'owner'
      sessionId: string
      nativeMessageId?: string
      message: { text: string }
      // 서브에이전트(Task) 안에서 발생한 텍스트면 부모 Task 의 toolRunId. 최상위 턴이면 생략.
      parentToolRunId?: string
    }
  // 확장사고(extended thinking) 블록 — provider-runtime.md §7 reasoning part 의 출처.
  // signature 는 멀티턴 재전송 무결성용 opaque 값(해석 금지, 원형 보관).
  | {
      type: 'message.reasoning'
      messageKey?: string
      messageKeySource?: 'owner'
      sessionId: string
      nativeMessageId?: string
      text: string
      signature?: string
      parentToolRunId?: string
    }
  // 확장사고 라이브 델타(transient — message.delta 와 동형, DB 미저장). 영속은 완성 블록의
  // message.reasoning 이 담당. 런타임이 thinking_delta 를 안 흘리면 발생 안 함(graceful).
  | {
      type: 'message.reasoning.delta'
      messageKey?: string
      sessionId: string
      delta: { text: string }
      parentToolRunId?: string
    }
  | {
      type: 'tool.call.started'
      messageKey?: string
      messageKeySource?: 'owner'
      sessionId: string
      nativeMessageId?: string
      toolRunId: string
      toolName: string
      args: unknown
      providerTool?: { name: string; input: unknown }
      parentToolRunId?: string
      // `Edit` 실행 **전** 미리보기 패치 `{ structuredPatch }`(0229) — 진행 중 카드가 완료 카드와
      // 같은 줄번호·전체 줄을 그리게 한다. SDK 는 실행 전 diff 를 주지 않아 main 이 편집 전 파일을
      // workspace 가드 안에서 읽어 만든다. **라이브 전용 — 영속하지 않는다**: 완료 결과의
      // `structuredOutput` 이 정본이고 이미 영속되므로 둘 다 저장하면 같은 hunk 를 두 번 적는다.
      editPreview?: unknown
    }
  | {
      type: 'tool.call.completed'
      messageKey?: string
      messageKeySource?: 'owner'
      sessionId: string
      nativeMessageId?: string
      toolRunId: string
      result: unknown
      isError: boolean
      durationMs?: number
      parentToolRunId?: string
      // 부모 Task(서브에이전트) tool_result 면 SDK task_* 누산 메타(모델·시간·도구수)를 실어
      // 영속한다 — 세션 재로드 후에도 카드/행이 모델·소요시간을 복원하게 한다.
      subagentMeta?: SubagentTaskMeta
      // SDK 구조화 도구 출력(tool_use_result) — `result` 는 모델용 wire content 라 TaskCreate 의
      // task.id 나 Edit 의 패치 좌표 같은 필드를 담지 않는다. 대상은 **TaskXXX 전량**(0204)과
      // **`Edit`**(0228) 둘뿐이고, 후자는 SDK 원본이 아니라 `{ structuredPatch }` 투영만 싣는다 —
      // `FileEditOutput.originalFile` 은 편집 전 파일 전체라 영속 비용이 파일 크기에 비례한다.
      structuredOutput?: unknown
      // 비실행 사유(0239) — 거부·중단·취소(SDK `tool_result_meta`) 또는 결과 없이 끝난 도구의 host
      // 정착(`no_result`·`retracted`). **부재 = 끝까지 실행됐거나 사유 미상**이라 현행 표시다(D-002).
      // 형상·분류 정본은 `shared/tool-outcome.ts`.
      nonExecution?: NonExecution
      // HistoryWriter만 원래 publisher 호출·게시 소유권 확인 후 보강한다.
      artifact?: ArtifactRef
    }
  // main 내부 철회 신호(0239 — renderer 미전달·미영속). SDK 공개 철회(`model_refusal_fallback.
  // retracted_message_uuids`·`assistant.supersedes`)가 지목한 wire 메시지의 tool_use id 다.
  // TurnCoordinator 가 **아직 열린 id 만** `retracted` 로 정착하고 이 이벤트는 흡수한다(D-006).
  | { type: 'tool.call.retracted'; sessionId: string; toolRunIds: string[] }
  | { type: 'artifact.published'; sessionId: string; artifact: ArtifactRef }
  | {
      type: 'output.captured'
      sessionId: string
      // HistoryWriter replaces this with the owned reference before relay.
      artifact?: ArtifactRef
      toolRunId?: string
      responseId?: string
    }
  // 서브에이전트(Task) 라이브 메타 — SDK task_started/task_progress/task_notification 정규화.
  // reducer 미경유(메인 transcript 파트 비오염): store 가 toolUseId 키 transient 맵으로 흡수해
  // 우측 패널·AgentTaskRow 의 모델/경과시간/현재도구/도구수 표시를 구동한다.
  | {
      type: 'subagent.task'
      messageKey?: string
      messageKeySource?: 'owner'
      sessionId: string
      // 부모 Agent(Task) 도구 호출 id (= child 들의 parentToolRunId). 표시·중단 키.
      toolUseId: string
      // 'updated' 는 SDK `task_updated` 델타 패치(0212 AR-03) — 정착이 아니다. `paused` 처럼
      // transcript 에 흔적이 없는 라이브 상태만 나른다.
      phase: 'started' | 'progress' | 'settled' | 'updated'
      // SDK task_id — stopTask(taskId) 대상. started/progress/settled 에서 실린다.
      taskId?: string
      subagentType?: string
      description?: string
      // child assistant 메시지의 실제 모델 id(message.model). 'Explore'(subagent_type) 가 아님.
      model?: string
      durationMs?: number
      toolUses?: number
      lastToolName?: string
      status?: 'completed' | 'failed' | 'stopped'
      summary?: string
      // 'updated' 한정(0212) — SDK task_updated 의 wire-safe 패치. **누락 = 무변경**이다.
      //   runState       `paused` 는 살아 있는 일시정지(정착 아님), `killed` 는 `stopped` 와 동형으로
      //                  접혀 `phase:'settled'` 로 온다 — 여기 오는 값은 정착이 아닌 것만이다.
      //   isBackgrounded foreground → background 전환 확정(`false` = foreground 복귀).
      //
      // `patch.error` 는 여기 싣지 않는다 — 사용자에게 닿는 경로가 **정착 사유** 하나이고
      // (`killed` 와 함께 오면 `summary` 로 실린다), 라이브 표시에는 소비처가 없다. 소비처 없는
      // 필드를 계약에 두면 계약처럼 보이는 죽은 표면이 된다(`task-tool.ts` 헤더 규칙 · 0204).
      runState?: 'running' | 'paused'
      isBackgrounded?: boolean
      // settled 한정(0143) — main 권위 게이팅: async_launched 런치 영수증이 관측된(=실제로
      // 백그라운드로 돈) 태스크의 정착에만 true. renderer 완료 통지(subagent_notice 파트 커밋)와
      // history writer 영속의 유일한 신호 — renderer 는 스스로 background 를 추론하지 않는다.
      background?: boolean
    }
  | {
      type: 'telemetry'
      sessionId: string
      usage?: ProviderReportedTelemetry
      userMessageUuid?: string
      userMessageUuids?: string[]
      queuedTurnCount?: number
    }
  | {
      type: 'error'
      failure?: TurnFailureReceipt
      nativeMessageId?: string
      responseInputIds?: string[]
      messageKey?: string
      messageKeySource?: 'owner'
      sessionId?: string
      error: ClassifiedError
    }
  | {
      type: 'turn.retrying'
      sessionId?: string
      attempt: number
      maxRetries: number
      error: ClassifiedError
    }
  | {
      type: 'turn.aborted'
      sessionId?: string
      reason: 'user_cancelled' | 'interrupted'
    }
  // 턴이 **정상 종료**했다 — 백엔드의 Stop hook 이 낸다(0211 ΔV6 D-115). `turn.aborted` 와
  // 달리 terminal 판정에 들어가지 않는다: 턴을 닫는 것은 여전히 `telemetry` 이고, 이 이벤트는
  // "에이전트가 작업을 끝냈다" 는 **신호**다. Git 변경 목록 동기화와 세션 완료 표시에 사용한다.
  // 결과 페이로드는 없다 — 결과를 실으면 hook 이 기다려야 해 D-115 가 없애는 지연이 생긴다.
  | {
      type: 'turn.ended'
      sessionId?: string
    }
  // 권한 요청/해소 1급 이벤트 — AskUserQuestion·ExitPlanMode·일반 도구 게이트를 단일 경로로 통합.
  // approvalId 로 요청↔응답을 라우팅한다(renderer 는 이 id 로 permissionRespond 회신).
  | {
      type: 'permission.requested'
      sessionId?: string
      approvalId: string
      origin: PermissionOrigin
      action: PermissionAction
    }
  | {
      type: 'permission.resolved'
      sessionId?: string
      approvalId: string
      resolution: ApprovalResolution
    }

import type { SessionEvent } from '../../../../shared/session-events'
import { SEGMENT_META } from '../../../../shared/session-segment'
import { acpChildSession } from '../../../../shared/acp-child-session'

const OO_META = 'com.orcinus-orca/'

/** 이미 SessionEvent 면 그대로, 옛 LegacySessionEvent 면 대응하는 SessionEvent 로 바꾼다(시험 픽스처 전용). */
export function legacyToSessionEvent(ev: LegacySessionEvent | SessionEvent): SessionEvent {
  if (
    ev.type === 'session.message' ||
    ev.type === 'session.tool' ||
    ev.type === 'session.state' ||
    ev.type === 'session.permission' ||
    ev.type === 'session.task' ||
    ev.type === 'session.info' ||
    ev.type === 'session.compaction' ||
    ev.type === 'session.notice' ||
    ev.type === 'session.schedules' ||
    ev.type === 'session.activity' ||
    ev.type === 'prompt.queued' ||
    ev.type === 'prompt.accepted' ||
    ev.type === 'prompt.cancelled' ||
    ev.type === 'worktree.progress'
  ) {
    return ev
  }
  const baseSessionId = 'sessionId' in ev && ev.sessionId !== undefined ? ev.sessionId : ''
  const parentToolRunId =
    'parentToolRunId' in ev && typeof ev.parentToolRunId === 'string'
      ? ev.parentToolRunId
      : undefined
  const sessionId = parentToolRunId ? acpChildSession(parentToolRunId) : baseSessionId
  const group = {
    ...('messageKey' in ev && ev.messageKey !== undefined ? { messageKey: ev.messageKey } : {}),
    ...('messageKeySource' in ev && ev.messageKeySource !== undefined
      ? { messageKeySource: ev.messageKeySource }
      : {})
  }
  const ooGroup = Object.keys(group).length > 0 ? group : undefined

  switch (ev.type) {
    case 'message.delta':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_message_chunk',
          messageId: group.messageKey ?? 'm-delta',
          content: { type: 'text', text: ev.delta.text }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'message.reasoning.delta':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_thought_chunk',
          messageId: group.messageKey ?? 'm-thought',
          content: { type: 'text', text: ev.delta.text }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'message.completed':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_message',
          messageId: group.messageKey ?? 'm-done',
          content: [{ type: 'text', text: ev.message.text }]
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'message.reasoning':
      return {
        type: 'session.message',
        sessionId,
        acp: {
          sessionUpdate: 'agent_thought',
          messageId: group.messageKey ?? 'm-thought',
          content: [{ type: 'text', text: ev.text }],
          ...(ev.signature !== undefined
            ? { _meta: { [`${OO_META}signature`]: ev.signature } }
            : {})
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'tool.call.started':
      return {
        type: 'session.tool',
        sessionId,
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: ev.toolRunId,
          status: 'in_progress',
          name: ev.toolName,
          rawInput: ev.args,
          ...(ev.providerTool !== undefined || ev.editPreview !== undefined
            ? {
                _meta: {
                  ...(ev.providerTool !== undefined
                    ? { [`${OO_META}providerTool`]: ev.providerTool }
                    : {}),
                  ...(ev.editPreview !== undefined
                    ? { [`${OO_META}editPreview`]: ev.editPreview }
                    : {})
                }
              }
            : {})
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'tool.call.completed': {
      const meta: Record<string, unknown> = {}
      if (ev.durationMs !== undefined) meta[`${OO_META}durationMs`] = ev.durationMs
      if (ev.subagentMeta !== undefined) meta[`${OO_META}subagentMeta`] = ev.subagentMeta
      if (ev.structuredOutput !== undefined)
        meta[`${OO_META}structuredOutput`] = ev.structuredOutput
      if (ev.nonExecution !== undefined) meta[`${OO_META}nonExecution`] = ev.nonExecution
      const oo = {
        ...group,
        ...(ev.isError ? { isError: true } : {}),
        ...(ev.artifact ? { artifact: ev.artifact } : {})
      }
      return {
        type: 'session.tool',
        sessionId,
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: ev.toolRunId,
          status: ev.nonExecution ? 'cancelled' : ev.isError ? 'failed' : 'completed',
          rawOutput: ev.result,
          ...(Object.keys(meta).length > 0 ? { _meta: meta } : {})
        },
        ...(Object.keys(oo).length > 0 ? { oo } : {})
      }
    }
    case 'session.compacted':
      return {
        type: 'session.compaction',
        sessionId,
        acp: {
          sessionUpdate: 'compaction_update',
          compactionId: `c-${ev.trigger}-${ev.preTokens ?? 0}`,
          status: 'completed',
          _meta: {
            [`${OO_META}trigger`]: ev.trigger,
            ...(ev.preTokens !== undefined ? { [`${OO_META}preTokens`]: ev.preTokens } : {})
          }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'subagent.task':
      if (ev.phase === 'settled' && ev.background === true) {
        return {
          type: 'session.task',
          sessionId: baseSessionId,
          oo: {
            ...group,
            background: true,
            notice: {
              toolCallId: ev.toolUseId,
              ...(ev.status !== undefined ? { status: ev.status } : {}),
              ...(ev.durationMs !== undefined ? { durationMs: ev.durationMs } : {}),
              ...(ev.summary !== undefined ? { summary: ev.summary } : {})
            }
          }
        }
      }
      return {
        type: 'session.task',
        sessionId: baseSessionId,
        acp: {
          sessionUpdate: 'subagent_update',
          sessionId: acpChildSession(ev.toolUseId),
          _meta: {
            [`${OO_META}task`]: {
              phase: ev.phase,
              ...(ev.taskId !== undefined ? { taskId: ev.taskId } : {}),
              ...(ev.model !== undefined ? { model: ev.model } : {}),
              ...(ev.subagentType !== undefined ? { subagentType: ev.subagentType } : {}),
              ...(ev.durationMs !== undefined ? { durationMs: ev.durationMs } : {}),
              ...(ev.toolUses !== undefined ? { toolUses: ev.toolUses } : {}),
              ...(ev.lastToolName !== undefined ? { lastToolName: ev.lastToolName } : {}),
              ...(ev.status !== undefined ? { status: ev.status } : {}),
              ...(ev.runState !== undefined ? { runState: ev.runState } : {}),
              ...(ev.isBackgrounded !== undefined ? { isBackgrounded: ev.isBackgrounded } : {})
            }
          }
        },
        ...(ooGroup ? { oo: ooGroup } : {})
      }
    case 'telemetry':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        acp: {
          sessionUpdate: 'usage_update',
          used: ev.usage?.contextTokens ?? 0,
          size: ev.usage?.contextWindow ?? 0,
          ...(ev.usage ? { _meta: { [`${OO_META}usage`]: ev.usage } } : {})
        }
      }
    case 'turn.ended':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
      }
    case 'turn.aborted':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'cancelled' }
      }
    case 'error':
      return {
        type: 'session.state',
        sessionId: baseSessionId,
        oo: {
          ...group,
          error: ev.error,
          ...(ev.failure ? { failure: ev.failure } : {})
        }
      }
    case 'response.boundary':
      return ev.boundary.phase === 'begin'
        ? {
            type: 'session.state',
            sessionId: baseSessionId,
            acp: {
              sessionUpdate: 'state_update',
              state: 'running',
              _meta: { [SEGMENT_META]: ev.boundary.id }
            },
            ...(ooGroup ? { oo: ooGroup } : {})
          }
        : {
            type: 'session.state',
            sessionId: baseSessionId,
            acp: {
              sessionUpdate: 'state_update',
              state: 'idle',
              stopReason:
                ev.boundary.outcome === 'aborted'
                  ? 'cancelled'
                  : ev.boundary.outcome === 'failed'
                    ? 'error'
                    : 'end_turn',
              _meta: { [SEGMENT_META]: ev.boundary.id }
            },
            ...(ooGroup ? { oo: ooGroup } : {})
          }
    case 'session.updated':
      return {
        type: 'session.info',
        sessionId: ev.sessionId,
        oo: { patch: ev.patch }
      }
    case 'message.queued':
      return {
        type: 'prompt.queued',
        sessionId: baseSessionId,
        acp: [{ type: 'text', text: ev.text }],
        oo: {
          id: ev.id,
          createdAt: ev.createdAt,
          ...(ev.requirements ? { requirements: ev.requirements } : {}),
          ...(ev.attachmentViews ? { attachmentViews: ev.attachmentViews } : {})
        }
      }
    case 'message.committed':
      return {
        type: 'prompt.accepted',
        sessionId: ev.sessionId,
        oo: {
          ids: ev.ids,
          messageKey: ev.messageKey,
          rowId: ev.messageId,
          createdAt: ev.createdAt,
          text: ev.text,
          ...(ev.requirements ? { requirements: ev.requirements } : {}),
          ...(ev.attachmentViews ? { attachmentViews: ev.attachmentViews } : {}),
          ...(ev.origin ? { origin: ev.origin } : {})
        }
      }
    case 'message.cancelled':
      return {
        type: 'prompt.cancelled',
        sessionId: ev.sessionId,
        oo: { ids: ev.ids }
      }
    case 'turn.retrying':
      return {
        type: 'session.notice',
        sessionId: baseSessionId,
        oo: { retry: { attempt: ev.attempt, maxRetries: ev.maxRetries, error: ev.error } }
      }
    case 'permission.requested':
      return {
        type: 'session.permission',
        sessionId: baseSessionId,
        oo: { approvalId: ev.approvalId, origin: ev.origin, action: ev.action }
      }
    case 'permission.resolved':
      return {
        type: 'session.permission',
        sessionId: baseSessionId,
        oo: { approvalId: ev.approvalId, resolution: ev.resolution }
      }
    case 'output.captured':
      return {
        type: 'artifact.published',
        sessionId: ev.sessionId,
        oo: {
          ...group,
          ...(ev.toolRunId !== undefined ? { toolCallId: ev.toolRunId } : {}),
          ...(ev.artifact !== undefined ? { artifact: ev.artifact } : {}),
          ...(ev.responseId !== undefined ? { responseId: ev.responseId } : {})
        }
      }
    case 'input.received':
      return {
        type: 'prompt.accepted',
        sessionId: ev.sessionId,
        oo: {
          ids: [],
          messageKey: `i:n:${ev.nativeMessageId ?? ev.uuid ?? 'received'}`,
          rowId: 0,
          createdAt: 0,
          text: ev.text,
          ...(ev.origin ? { origin: ev.origin } : {})
        }
      }
    case 'artifact.published': {
      // 이미 SessionEvent 모양이면 그대로 반환
      if (!('artifact' in ev)) return ev as SessionEvent
      return {
        type: 'artifact.published',
        sessionId: ev.sessionId,
        oo: {
          artifact: ev.artifact
        }
      }
    }
    case 'worktree.preparing':
      return {
        type: 'worktree.progress',
        sessionId: baseSessionId,
        oo: { step: ev.step }
      }
    case 'chat.activity': {
      const activity = { ...ev } as Record<string, unknown>
      delete activity.type
      return {
        type: 'session.activity',
        sessionId: ev.sessionId,
        oo: { activity: activity as Omit<typeof ev, 'type'> }
      }
    }
    default:
      return {
        type: 'session.info',
        sessionId: baseSessionId
      }
  }
}

/**
 * 채널 세션 상태 갱신(0360 §10-A · D-003) — 진행은 `running`, 끝은 끝 사유가 있는 `idle` 하나다.
 * 턴의 시작·끝을 흉내 낼 때 쓴다(`legacyToSessionEvent` 로 옮길 옛 이벤트가 없다).
 */
export function channelStateEvent(
  sessionId: string,
  state: 'running' | 'requires_action' | 'idle',
  stopReason?: 'end_turn' | 'cancelled' | 'error'
): SessionEvent {
  return {
    type: 'session.state',
    sessionId,
    acp: {
      sessionUpdate: 'state_update',
      state,
      ...(stopReason !== undefined ? { stopReason } : {})
    }
  } as SessionEvent
}

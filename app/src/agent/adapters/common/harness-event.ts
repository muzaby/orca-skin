// 하네스 해석의 중간 값 — 두 하네스의 해석기(claude/map · opencode/v1/map 등)가 만들고, 라이브는 내용 대응(acp-content)과
// 하네스 신호 대응이, 원본 이력은 이력 투영(native-history-map · native-history)이 읽는다(0365).
//
// 어댑터 사설 값이다 — 어댑터 폴더 밖으로 나가지 않는다. 처리기 · 저장 · 창이 받는 값은 ACP 갱신과 세션 이벤트다
// (`shared/acp/v2.ts` · `shared/session-events.ts`, ADR-015). 종류를 더하면 읽는 쪽을 함께 더한다.
import type { ArtifactRef } from '../../../shared/artifacts'
import type {
  ClassifiedError,
  ProviderReportedTelemetry,
  SessionPatch,
  SubagentTaskMeta
} from '../../../shared/ipc'
import type { ReceivedMessageOrigin, SessionSchedule } from '../../../shared/session-schedules'
import type { NonExecution } from '../../../shared/tool-outcome'

export type HarnessEvent =
  | { type: 'session.updated'; sessionId: string; patch: SessionPatch }
  | {
      type: 'session.schedules'
      sessionId: string
      schedules: SessionSchedule[]
      /** ScheduleWakeup 성공 후 전체 Stop 목록을 받기 전의 확인된 대기. */
      pendingWakeup?: boolean
    }
  // 하네스 네이티브 압축 완료(0064). preTokens/postTokens = 압축 전/후 토큰 수(post 는 SDK optional) — postTokens 는 압축 후
  // 컨텍스트 실측이라 구분선 "pre → post" 표기와 도넛 근사(0065 r2)의 1순위 참조다.
  | {
      type: 'session.compacted'
      sessionId: string
      nativeMessageId?: string
      trigger?: 'manual' | 'auto'
      preTokens?: number
      postTokens?: number
    }
  // 앱이 넘긴 입력의 되비침. 하네스 입력 영수증 대조와 이력 투영만 읽는다 — 삽입은 수명 기계가 알린다(ADR-022).
  | { type: 'input.echo'; sessionId: string; text: string; uuid?: string; nativeMessageId?: string }
  /** 하네스가 스스로 넣은 입력. */
  | {
      type: 'input.received'
      sessionId: string
      nativeMessageId?: string
      text: string
      uuid?: string
      origin: ReceivedMessageOrigin
    }
  | {
      type: 'message.delta'
      sessionId: string
      delta: { text: string }
      parentToolRunId?: string
    }
  | {
      type: 'message.completed'
      sessionId: string
      nativeMessageId?: string
      message: { text: string }
      // 서브에이전트(Task) 안에서 발생한 텍스트면 부모 Task 의 toolRunId. 최상위 턴이면 생략.
      parentToolRunId?: string
    }
  /** 확장사고 라이브 조각 — `message.delta` 와 동형. 런타임이 흘리지 않으면 없다. */
  | {
      type: 'message.reasoning.delta'
      sessionId: string
      delta: { text: string }
      parentToolRunId?: string
    }
  // 확장사고(extended thinking) 완성 블록. signature 는 멀티턴 재전송 무결성용 opaque 값(해석 금지, 원형 보관).
  | {
      type: 'message.reasoning'
      sessionId: string
      nativeMessageId?: string
      text: string
      signature?: string
      parentToolRunId?: string
    }
  | {
      type: 'tool.call.started'
      sessionId: string
      nativeMessageId?: string
      toolRunId: string
      toolName: string
      args: unknown
      providerTool?: { name: string; input: unknown }
      parentToolRunId?: string
      // `Edit` 실행 **전** 미리보기 패치 `{ structuredPatch }`(0229) — 진행 중 카드가 완료 카드와 같은 줄번호·전체 줄을
      // 그리게 한다. **라이브 전용 — 영속하지 않는다**: 완료 결과의 `structuredOutput` 이 정본이고 이미 영속된다.
      editPreview?: unknown
    }
  | {
      type: 'tool.call.completed'
      sessionId: string
      nativeMessageId?: string
      toolRunId: string
      result: unknown
      isError: boolean
      durationMs?: number
      parentToolRunId?: string
      // 부모 Task(서브에이전트) tool_result 면 SDK task_* 누산 메타(모델·시간·도구수)를 실어 영속한다 — 세션 재로드 후에도
      // 카드/행이 모델·소요시간을 복원하게 한다.
      subagentMeta?: SubagentTaskMeta
      // SDK 구조화 도구 출력(tool_use_result) — `result` 는 모델용 wire content 라 TaskCreate 의 task.id 나 Edit 의 패치
      // 좌표 같은 필드를 담지 않는다. 대상은 **TaskXXX 전량**(0204)과 **`Edit`**(0228) 둘뿐이고, 후자는 `{ structuredPatch }`
      // 투영만 싣는다 — `FileEditOutput.originalFile` 은 편집 전 파일 전체라 영속 비용이 파일 크기에 비례한다.
      structuredOutput?: unknown
      // 비실행 사유(0239) — 거부·중단·취소. **부재 = 끝까지 실행됐거나 사유 미상**이다(D-002). 형상 정본은
      // `shared/tool-outcome.ts`.
      nonExecution?: NonExecution
    }
  // SDK 공개 철회(`model_refusal_fallback.retracted_message_uuids`·`assistant.supersedes`)가 지목한 wire 메시지의 tool_use
  // id(0239).
  | { type: 'tool.call.retracted'; sessionId: string; toolRunIds: string[] }
  /** 출력 도구가 담은 파일 — 확인 전 출판이다. */
  | { type: 'output.captured'; sessionId: string; artifact?: ArtifactRef; toolRunId?: string }
  // 서브에이전트(Task) 라이브 메타 — SDK task_started/task_progress/task_updated/task_notification.
  | {
      type: 'subagent.task'
      sessionId: string
      // 부모 Agent(Task) 도구 호출 id (= child 들의 parentToolRunId). 표시·중단 키.
      toolUseId: string
      // 'updated' 는 SDK `task_updated` 델타 패치(0212 AR-03) — 정착이 아니다. `paused` 처럼 transcript 에 흔적이 없는
      // 라이브 상태만 나른다.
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
      // 'updated' 한정(0212) — SDK task_updated 의 패치. **누락 = 무변경**이다.
      //   runState       `paused` 는 살아 있는 일시정지(정착 아님), `killed` 는 `stopped` 와 동형으로 접혀 `phase:'settled'`
      //                  로 온다 — 여기 오는 값은 정착이 아닌 것만이다.
      //   isBackgrounded foreground → background 전환 확정(`false` = foreground 복귀).
      runState?: 'running' | 'paused'
      isBackgrounded?: boolean
      // settled 한정(0143) — 실제로 백그라운드로 돈 태스크의 정착에만 true. 완료 통지와 영속의 유일한 신호다.
      background?: boolean
    }
  /** 응답 하나의 사용량. */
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
      sessionId?: string
      nativeMessageId?: string
      responseInputIds?: string[]
      error: ClassifiedError
    }
  /** 응답이 중단됐다 — 열린 메시지를 닫는다. 끝 사유는 하네스 신호 대응이 정한다. */
  | { type: 'turn.aborted'; sessionId?: string; reason: 'user_cancelled' | 'interrupted' }

# Backend Architecture — Provider Runtime Model (범용 정규화 계층)

> 이 문서의 독자: AI agent (1순위), 팀 동료 (2순위)
> 관련 문서: [../../ARCHITECTURE.md](../../ARCHITECTURE.md) (인덱스), [standardization.md](./standardization.md) (배포 계층 표준화 — *짝 문서*), [adapters.md](./adapters.md), [persistence.md](./persistence.md), [../frontend/rendering.md](../frontend/rendering.md), [../frontend/ux-domains.md](../frontend/ux-domains.md)
> 진실의 기준: **코드와 어긋날 경우 코드 우선** — 발견 시 사용자에게 보고.
>
> **가로축 구동체 (TurnCoordinator, 2026-06-29 정제 0051):** 본 문서의 `NormalizedEvent`·`PermissionBridge` 가 흐르는 *턴 실행 파이프라인*(stream → reduce → **persist ∥ forward** + 권한 재진입 콜백)을 구동하는 1급 컴포넌트는 **TurnCoordinator**(`features/chat/turn-coordinator.ts`, handoff 0052)다. 원칙: **DB 영속(persist)은 main-side·renderer 생존 무관**, renderer forwarding 은 별도 best-effort fan-out, 권한은 단계가 아니라 `canUseTool` 재진입 콜백이다. 개념 정본은 `etc/orca_lifecycle_orchestration_design_draft_ko.md` §A(용어 3분리 + 2축 모델).
>
> **세로축 자원 supervision:** **`RuntimeSupervisor`**(`features/sessions/supervisor.ts`)가 활성 턴 registry와 장수명 runtime pool을 소유한다. 턴 release와 runtime close를 구분하며 cap admission·LRU 축출을 수행한다. 시간 기반 idle eviction은 사용하지 않는다. 실제 수명 정책은 [runtime-ipc.md §1](./runtime-ipc.md)에 서술한다.

> **상태**: 절마다 다르다 — **절별 판정은 각 절의 "③ 현재 코드 갭" 이 갖고, 요약은 §12 매핑표·§13 이다.** 와이어(`oo:chat:event`)는 `NormalizedEvent` 로 전면 전환됐고 PermissionBridge·PermissionModeController·ErrorClassifier·Telemetry 는 구현돼 있다. `RevertManager`(§5) 는 구현 없음, 활성 하네스는 Claude와 OpenCode 1.x이며 실행 구현은 [adapters.md](./adapters.md)를 따른다. 여기 정의한 타입은 **정본(SSOT)** 이며, ../frontend/ 의 렌더링·UX 문서(rendering.md·ux-domains.md)은 이 타입들을 *참조만* 한다(중복 정의 금지).
>
> **계층 위치 + 방법론 (짝 문서 [standardization.md](./standardization.md))**: 이 문서는 **런타임 정규화**(세션 *실행 중* 의 이벤트·권한·세션 흐름)를 다룬다. **배포 계층 표준화**(무엇을 배포·주입하는가 — AGENTS.md·MCP·SKILL.md)는 standardization.md 가 짝으로 다루며, 그 **ExtensionDeployer 산출물이 런타임 설정 입력이 되는 단방향** 연결이다. 또한 여기 정의한 정본 인터페이스는 *목표 카탈로그*다 — 구현은 **rule of three** 로 점진 추출하며, **v1 은 `permission.requested` 를 우선 정규화**하고 나머지 이벤트는 소비자가 생길 때 케이스를 추가한다(EventStream union 미완성 허용, standardization.md §1·§6 과 정합).
>
> **출처 신뢰 원칙**: `[검증-타입]`은 SDK 선언/소스 확인, `[검증-런타임]`은 실제 코드 구동/소비 확인, `[미확인-런타임]`은 실제 서버 상호운용 미검증, `[N/A-claude]`는 Claude 대응 개념 없음, `[미확인-opencode]`는 OpenCode 적용 의미 미확정이다. OpenCode SDK는 조사·계약 검증용으로 설치되어 있으며 버전·API 표면·mock 관측은 [SDK 해설](../../opencode-sdk-spec.md)이 갖는다. 설치·mock 성공을 Orcinus orca adapter 활성화나 실제 서버 검증으로 승격하지 않는다.
>
> **rename 범위 밖**: 실제 코드 심볼(`SessionAdapter`·`makeCanUseTool` 등)은 이번 라운드에서 변경하지 않는다. 구 `ChatEvent` 는 예외로, 와이어 전환과 함께 이미 제거됐다(§2 ③·PR #47). 본 절의 *목표 타입명*(`NormalizedEvent` 등)과 현행 코드명의 대응은 §12 매핑표로만 둔다.

제품 에이전트의 응답 경계 정책은 `features/agents/profiles.ts`가 명시한다. app의 send와 bootstrap이 같은 `persistResponseBoundaries` 값을 각각 TurnCoordinator와 HistoryWriter의 포트로 전달한다. 이벤트 생성과 저장은 이 정책을 사용하며 서로 다른 feature의 프로필을 직접 import하지 않는다.

백그라운드 작업은 일반 턴 이벤트와 별도 journal·상태·출력 경로를 갖는다. 현재 계약은 [백그라운드 작업](./background-tasks.md)을 따른다.

## 1. 왜 — 현재 결합의 3가지 괴리

Phase 3++ 구현은 claude-code SDK 에 강하게 결합돼 있어, 범용(OpenCode + Claude) 런타임 모델과 어긋난다. 핵심 명제: **이 앱은 "툴 이름 매핑" 앱이 아니라, 서로 다른 SDK 런타임을 공통 이벤트·세션·권한·직접 호출 모델로 정규화하는 앱이다.**

| 괴리 | 정규화 전 코드 | 목표 |
|---|---|---|
| 이벤트가 provider-specific | 구 `ChatEvent`(구 `src/shared/ipc.ts`, 9종) 가 Claude SDK 메시지 모양이었다. `sessionId`/`toolRunId` 정규화 축 없음(백엔드는 `session.backend` 로 파생) | `NormalizedEvent` (§2) + `permission.requested` 1급 이벤트 |
| 일반 권한 승인 UX 부재 | `makeCanUseTool`(`src/agent/adapters/claude/adapter.ts`) 가 `AskUserQuestion`/`ExitPlanMode` 만 surface, **그 외 모든 tool 을 무조건 allow** | PermissionBridge + ApprovalResolution 2분기 (§3) |
| capability/revert/app-command/telemetry/audit/error 계층 부재 | 없음 | §4 ~ §11 |

> **2계층·Hook 연속성**: 본 정규화 계층은 신규 발명이 아니라 [adapters.md](./adapters.md) 의 **2계층 모델**(Tier A `TurnExtensions`(구 `OrcaCapabilities` — 0062 개명) / Tier B 얇은 `SessionAdapter`)과 **Hook 경계**([adapters.md §3](./adapters.md))의 *다음 단계*다. 그 모델의 `sendMessage(req: TurnRequest)` 객체 시그니처는 **이미 코드에 채택됨**([adapters.md §1.3](./adapters.md)) — 정규화 계층은 그 위에 `NormalizedEvent`(아웃바운드 이벤트)와 권한/세션/revert 정규화를 추가한다. 결정형 hook 계약은 [ADR-014](../../decisions/014-hooks-observe-only.md) 로 폐기됐다 — 권한 결정은 승인 콜백 한 경로다.

## 2. NormalizedEvent — provider 중립 이벤트

> **퇴역 대상([ADR-015](../../decisions/015-acp-v2-session-protocol.md)).** 어댑터 출력 역할은 에이전트 포트의 ACP v2 값(`app/src/shared/acp/v2.ts`)이, 호스트 간 역할은 세션 이벤트(`app/src/shared/session-events.ts`)가 맡는다. 옛 종류마다의 후속은 `app/src/shared/ipc.ts` 의 `RetiredEventSuccessors` 다. 와이어는 새 어휘로 옮기는 handoff 전까지 아래 정의 그대로다.

**① 설명.** OpenCode legacy 이벤트는 `type/properties`, `/v2` import의 native `client.v2.event` 이벤트는 `type/data`와 추가 envelope 필드를 갖는다 `[검증-타입]` ([SDK 해설](../../opencode-sdk-spec.md)). Claude는 `query()` 메시지 async iterator와 `canUseTool` 콜백을 사용한다. Orcinus orca에 전달할 때만 session-scoped `NormalizedEvent`로 정규화하며, OpenCode의 전역 이벤트에도 세션 ID가 있다고 가정하지 않는다.

**② 예시.** "Bash 한 줄 실행" 한 턴이 정규화 전에는 `tool_use` → `tool_result` 두 `ChatEvent` 로 흘렀다. 정규화 후엔 `sessionId`/`toolRunId` 를 가진 `tool.call.started` → `tool.call.completed` 가 되어, 같은 `toolRunId` 로 start/complete 를 매칭하고 어느 provider/세션에서 왔는지 식별한다.

**③ 현재 코드 갭.** 스테이지 B1/B1′ (`f61658f`·`3973112`) 로 와이어가 `NormalizedEvent`(`session.updated`·`message.delta/completed`·`tool.call.started/completed`·`telemetry`·`error`)로 전면 전환되고 매핑이 `adapters/claude/map.ts` 의 `claudeToNormalized` 로 이관됨(구 `ChatEvent` 타입 완전 제거, PR #47). `sessionId`/`toolRunId` 정규화 축 확보. Claude와 OpenCode는 각 하네스 mapper를 통해 같은 NormalizedEvent 계약을 제공한다.

**④ 인터페이스 (정본).**

```ts
type ProviderId = 'claude' | 'opencode'

type NormalizedEvent =
  | { type: 'message.delta';      sessionId: string; provider: ProviderId; messageId: string; delta: unknown }
  | { type: 'message.completed';  sessionId: string; provider: ProviderId; messageId: string; message: unknown } // [미확인] payload 모양
  | { type: 'message.reasoning';  sessionId: string; provider: ProviderId; text: string; signature?: string } // 확장사고 완성 블록 [검증-타입: BetaThinkingBlock] — 영속
  | { type: 'message.reasoning.delta'; sessionId: string; provider: ProviderId; delta: { text: string } } // 확장사고 라이브 [검증-타입: BetaThinkingDelta] — transient(미저장)
  | { type: 'tool.call.started';  sessionId: string; provider: ProviderId; toolRunId: string; toolName: string; args: unknown }
  | { type: 'tool.call.completed';sessionId: string; provider: ProviderId; toolRunId: string; result: unknown; isError: boolean; durationMs?: number }
  | { type: 'permission.requested'; sessionId: string; provider: ProviderId; approvalId: string; origin: 'agent' | 'app'; action: PermissionAction } // §3
  | { type: 'permission.resolved';  sessionId: string; provider: ProviderId; approvalId: string; resolution: ApprovalResolution }
  | { type: 'session.updated';    sessionId: string; provider: ProviderId; patch: unknown }
  | { type: 'telemetry';          sessionId: string; provider: ProviderId; usage: ProviderReportedTelemetry } // §8
  | { type: 'error';              sessionId?: string; provider: ProviderId; error: ClassifiedError }           // §6

// 한 provider 원본 1개가 N개 NormalizedEvent 로 분해될 수 있다(delta+tool 동시).
type ProviderEventMapper = { provider: ProviderId; map(raw: unknown): NormalizedEvent[] }
```

**claude SDK 메시지 ↔ `NormalizedEvent` 매핑표** (`adapters/claude/map.ts` 의 `claudeToNormalized` 로 구현 — SDK 메시지를 `NormalizedEvent` 로 **직접** 정규화, 구 `ChatEvent` 중간표현 제거) `[검증: 현재 코드]`:

| claude SDK 메시지(subtype) | → `NormalizedEvent` | 비고 |
|---|---|---|
| `init` | `session.updated`(최초) — `sessionId`/`model`/`cwd` 주입 | 현재 sessionId 출처 |
| `assistant_delta` | `message.delta` | 스트리밍 텍스트 (`text_delta`) |
| `stream_event`(thinking_delta) | `message.reasoning.delta` | 라이브 확장사고 (transient). 미수신 시 발생 안 함 |
| `assistant`(text block) | `message.completed` | 완성본. **블록 단위로 emit** — 한 assistant 메시지의 여러 text 블록을 말미에 합치지 않고 만나는 위치에서 각각 emit(메시지 내부 "텍스트 → 도구 → 텍스트" 순서 보존). 빈 text 블록은 스킵 |
| `assistant`(thinking block) | `message.reasoning` | 확장사고 — `text`+opaque `signature`. `display:'omitted'` 면 미발생 |
| `tool_use` | `tool.call.started` | `toolUseId` → `toolRunId`. content 배열 순서 그대로(text/tool 인터리브 보존) |
| `tool_result` | `tool.call.completed` | `isError`/`durationMs` 보존. `tool_result_meta`를 도구 ID로 대조해 SDK 비실행 사유를 `nonExecution`에 보존 |
| `result` | `telemetry` | `usage` → `ProviderReportedTelemetry` (§8) |
| `error` | `error` | `ErrorCode` → `ClassifiedError` (§6) |
| `ask_question` | `permission.requested`(`origin:'agent'`) | Claude `AskUserQuestion` 의 합성 — §3 |
| `plan_review` | `permission.requested`(`origin:'agent'`) | Claude `ExitPlanMode` 의 합성 — §3 |

> OpenCode raw 이벤트 계약은 [SDK 해설](../../opencode-sdk-spec.md), Orcinus orca 투영 권고는 [migration 연구](../../etc/study/opencode/orca-migration-guide.md)에 있다. 이 절의 도식보다 [shared/ipc.ts](../../../app/src/shared/ipc.ts)의 현행 `NormalizedEvent`가 우선한다; 현재 OpenCode 1.x mapper는 `adapters/opencode/v1/map.ts`·`activity.ts`·`native-input.ts`다.

SDK assistant UUID와 도구 ID 연결은 제한된 크기로 보관한다. 공개 철회 신호(`model_refusal_fallback`·`assistant.supersedes`)는 어댑터가 `cancelled` `tool_call_update`에 `_meta` `com.orcinus-orca/retracted`를 실어 내고, 조정자가 아직 열린 도구만 `nonExecution:{source:'host',kind:'retracted'}`로 정착한다. 이미 결과가 있는 도구의 철회는 renderer나 DB로 전달하지 않는다.

coordinator는 `telemetry`·`error`와 합성 terminal 전에 결과 없는 열린 실행을 `no_result`로 정착한다. 사용자 입력 커밋보다 앞서 방출해 기존 응답에 결과가 붙도록 한다. 정본 상태가 있으면 백그라운드·원격 실행과 그 후손을 보존하고 나머지는 부모의 열림 여부와 무관하게 정착한다. 정본이 없으면 부모 있는 실행은 보존한다. 명시적인 사용자 중단 경로는 기존 aborted 정착을 사용한다.

**서브에이전트(Agent/Task) 백그라운드 라이프사이클** (CLI 2.1.198+ / SDK 0.3.215, handoff 0136·**0143 기본화** — 0135 foreground 주입·0138 기본 배제는 0143 에서 폐기):

- **기본 = 백그라운드, 주입 없음(0143)**: CLI 2.1.198 부터 서브에이전트는 `run_in_background` 미지정 시 **백그라운드가 기본**이며, Orcinus orca 는 이를 제품 기본으로 수용한다. `makeCanUseTool`(`adapters/claude/adapter.ts`)은 차단 deny(`isSubagentBlocked`)만 판정하고 입력을 passthrough 한다 — `run_in_background` 를 주입하지 않는다(모델 명시값, 동기 실행 opt-out `false` 포함, 그대로 존중). 구 `ORCINUS_ORCA_SUBAGENT_BACKGROUND` env·0135 `false` 주입·0138 기본 경로 게이트는 전부 소거.
- **런치 영수증 구조화 매핑(0136)**: 백그라운드로 뜬 Task 의 부모 `tool_result` 는 즉시 반환되며, wire `content` 는 모델용 텍스트라 renderer 의 `async_launched` 판정이 성립하지 않는다. `claude-map` 은 SDK user 메시지의 **별도 필드 `tool_use_result`**(status=`async_launched`, tool_result 블록이 정확히 1개일 때) 를 `tool.call.completed.result` 로 싣는다 — renderer 가 '실행 중'을 유지한다. 완료/실패 결과는 현행 content 유지.
- **listen 턴(0136, 0143 상시화)**: 백그라운드 태스크의 진짜 종료(`task_notification`)·진행·완료 알림 턴은 메인 턴 종료(터미널) 후 도착해 `SessionRuntime` 의 `unframed` 버퍼에 적체된다. chat-turn 의 턴-후 루프가 순수 판정 `decidePostTurnStep`(`features/chat/post-turn.ts`)으로 **listen 턴**(`TurnRequest.listen` — 입력 push 없이 프레임만 소비)을 열어 라이브 배달한다. 실행 시간 상한 없이 수신하며 턴 중단은 프레임 종료와 renderer terminal로 전달한다.
- **pushTurn 유휴 보장(0143·0165·0350)**: `SessionRuntime` 은 채널에 실은 상태 추적기(`features/sessions/acp-session-state.ts`)로 하네스의 foreground 상태를 안다 — 응답 중(`channelBusy`·`responding`)은 포트 상태가 idle 이 아닐 때이고, 프레임·프레임 밖 적체의 구간·취소 잔여 버림은 포트가 idle 로 바뀐 배치에서 끝난다(running 전 실패의 끝 이벤트는 그 자체로 끝). 소속이 확인된 backlog는 listen 프레임만 인수한다. 살아 있는 채널이 응답 중이거나 적체가 있을 때 시작한 새 체인의 첫 입력은 보류했다가 그 구간을 먼저 듣고 idle 뒤 같은 채널로 보낸다. 결정 근거는 [ADR-018](../../decisions/018-acp-session-processor.md).
- **활동 스냅샷**: 턴-후 루프는 채널 활동 변경을 구독하고 `channelBusy`·미소비 backlog가 없는 유휴 수신을 `ready`, 실제 응답·배출·held 입력 전송을 `listening`으로 projector에 전달한다. `SessionActivityProjector`는 lease·pending queue·background tracker와 `reportsWaitPhases` 어댑터의 세부 대기 단계(`waitPhase`)를 합쳐 revision을 가진 `chat.activity`를 broadcast하며, 활성 child가 있어도 ready의 foreground는 idle이고 `waitPhase`는 `foreground !== 'idle'`일 때만 포함된다. OpenCode 채널은 서버 기동·프로젝트 준비·MCP 대기·신규 세션 생성·요청 전송·모델 응답 대기·재시도 상태를 `waitPhase`로 보고하고 첫 모델 출력 이벤트(`shared/model-output.ts`) 또는 턴 종료에서 해제한다. Renderer는 ready에서도 세션 점유·입력 예약 순서를 유지하고, 별도 응답 selector로 Composer의 일반 전송과 Transcript의 대기 표시 제거를 적용한다. 실제 자동 응답이 시작하면 응답 중 표시가 돌아오며, 폴더 변경·handoff·전체 체인 완료 알림에는 기존 점유 가드를 유지한다.
- **추적·정착**: `BackgroundTaskTracker`는 어댑터가 낸 정본 이벤트로만 백그라운드 상태를 만든다. 에이전트 호스트는 갱신의 작업 `_meta`나 도구 결과로 상태를 추적하지 않고, 프로세스 종료나 snapshot 제외로 terminal 증거를 합성하지 않는다. 포그라운드 작업은 턴 후 pending에서 제외하고 승격·live 포함 관측 후 다시 포함한다. 종료 증거 없는 작업의 패널 표시 파생과 어댑터 계약은 [백그라운드 작업 상태](background-tasks.md)를 따른다.
- **완료 통지(0143)**: 정본이 백그라운드로 본 태스크의 settled 는 coordinator 가 `background:true` 로 enrich — history writer 가 `subagent_notice` 파트(status/durationMs/summary, toolRunId 멱등)로 영속하고 renderer 가 동형 커밋해 transcript 에 "백그라운드 작업 완료 · Agent "…" · 소요시간" 블록을 라이브·재로드 동일하게 렌더한다(사용자 직접 stop 은 통지 미표시). 세션 로드 시 settled 미도착 영수증은 aborted 로 강제(재시작 = in-process 태스크 소멸).
- **원격 작업**: 원격 호출·작업은 로컬 프로세스 종료만으로 표시상 정착시키지 않는다.

메시지 번호는 에이전트 호스트의 저장 송신기가 발급한다. 도구 완료는 최초 호출의 번호를, 응답 경계 끝은 시작과 같은 번호를 쓴다. 질문 답과 사용자 커밋 통지는 산출물 확인을 기다리는 내역과 같은 창 중계 순서로 전달한다. 새 사용자 행이 확정되면 다음 assistant 번호를 발급할 수 있도록 현재 번호를 비운다. 재커밋은 번호를 유지한다.

### 세션 예약 수신

Claude 어댑터는 장수명 입력·출력 스트림과 SDK 훅을 함께 소비한다. Stop의 `session_crons`는 `{id, schedule, recurring, prompt}[]`를 검증해 `session.schedules`로 전달한다. 확인된 CronCreate·CronDelete 성공 영수증도 즉시 반영하며, 다음 Stop의 전체 스냅샷으로 동기화한다. ScheduleWakeup 성공 응답은 ID를 제공하지 않으므로 목록을 만들지 않고 `pendingWakeup`으로 대기를 유지하며, 전체 스냅샷을 받으면 이 임시 표식을 해제한다. 필드 부재와 빈 목록을 구분하며, 채널 종료에는 살아 있는 예약 상태를 비운다. `SessionRuntime`은 예약이 남아 있으면 후속 listen 프레임을 유지하고 사용자 입력은 기존 전송 큐로 이어받는다.

응답의 취소 신호는 세션 lease와 분리한다. 예약이 있는 세션에서 중지하면 현재 응답만 중단하고, 취소 잔여 출력을 비운 뒤 같은 채널에서 새 listen 프레임으로 다음 예약을 받는다. 세션 전체 중단·창 소유자 종료는 lease도 취소하므로 수신을 재개하지 않는다. 예약 스냅샷은 프레임 소비보다 앞선 채널 pump에서 갱신해 늦은 프레임이 종료된 예약을 복원하지 못하게 한다.

OpenCode의 즉시 보내기는 현재 모델/도구 실행에 SDK `session.abort()`를 즉시 요청하고, 중단 경계가 확인되면 같은 세션의 `promptAsync`로 대기 입력을 보낸다. 자연 응답 종료나 다음 도구 호출을 기다리지 않으며 예외가 발생해야 재전송하는 경로가 아니다. `MessageAbortedError`는 중단 결과로 정규화하고 SSE를 유지한다. 설정 준비 중 중단 경계가 먼저 소진되면 idle listener를 새로 열지 않고 대기 입력 전송으로 이어간다. 근거는 [0262 ΔV20](../../handoff/0262-opencode-harness/plan.md)에 있다.

목록은 마지막 확인 상태다. 사용자 중단에는 Stop 훅이 실행되지 않으므로 일회성 예약이 발화한 직후 응답을 중단하면 다음 정상 Stop 또는 채널 종료까지 이전 항목이 남을 수 있다. 공개 수신 필드에는 발화한 예약 ID가 없어 원문으로 ID를 추측하거나 예약 전체를 삭제하지 않는다.

Claude의 공급자 origin·synthetic 입력과 OpenCode의 소유 세션 synthetic user text는 출처 `_meta`(`com.orcinus-orca/origin`)를 실은 `user_message`로 온다. Claude SDK 메시지에 생략되는 입력은 `UserPromptSubmit`의 source로 보완하며, 앱 제출 UUID와 SDK echo를 대조해 중복을 제거한다. `poll_event`는 소비 확정 전 신호이므로 수신 입력으로 승격하지 않는다. 태그 본문만으로 사용자 입력을 자동 입력으로 추정하지 않는다.

공통 `origin.format`은 확인된 자동 입력의 완결된 외곽 태그를 `system-reminder`·`tagged`·`plain`으로 구분한다. 정본은 `shared/session-schedules.ts`와 `shared/received-input.ts`이며 원문과 출처를 변경하지 않는다. 공급자가 이미 모델에 전달한 입력의 영수증이므로 태그를 받았다는 이유로 send/prompt를 다시 호출하지 않는다. 코디네이터는 후속 응답보다 먼저 원문과 origin을 기존 user 커밋 경로로 기록하며 저장·IPC·재로드가 같은 값을 보존한다. 표시 정책과 DEV 제어는 [렌더링](../frontend/rendering.md), 와이어 의미는 [IPC 계약](../../IPC_CONTRACT.md)에 있다.

이 연결은 실행 중인 Orcinus orca의 세션 예약용이다. Claude Desktop 예약은 별도 세션 생성 경로이고 Routines는 별도 클라우드 서비스다. 현재 공개 Routines 실행 API의 토큰은 결과 읽기 권한을 제공하지 않으므로 해당 서비스의 결과 폴링을 구현하지 않는다. 근거: [Stop 훅](https://code.claude.com/docs/en/hooks#stop-input), [예약 실행](https://code.claude.com/docs/en/scheduled-tasks), [Routines 실행 API](https://platform.claude.com/docs/en/api/claude-code/routines-fire).

## 3. 권한 정규화 파이프라인

#### permission.requested 는 1급 이벤트 (`origin`)

**① 설명.** 권한 요청은 반드시 `origin` 을 갖는다. `agent` = 에이전트가 tool 을 쓰려다 발생, `app` = 앱이 직접 SDK API 를 호출하려다 발생(§3 AppCommandPolicy).

**② 예시.** 현재 자동 allow 되는 `Bash rm -rf build/` 가 `permission.requested{origin:'agent', action:{kind:'shell', label:'rm -rf build/', risk:'high'}}` 로 surface → 렌더러 ApprovalCard(../frontend/ux-domains.md §1.6) 가 뜨고, 사용자 결정이 콜백으로 회신된다.

**③ 현재 코드 갭.** 스테이지 B2 (`a78a247`) 로 `permission.requested`/`permission.resolved` 가 **1급 `NormalizedEvent`** 가 됨 — router 가 ask/plan/tool 을 `permission.requested`(`approvalId=requestId`)로 emit, reducer 가 `action.kind`(ask_question/plan_review/tool_approval 3종)로 분기. `features/approvals/permission-bridge.ts` 가 합성·`AppCommandPolicy` 3분기 seam 보유. **스테이지 C 마무리로 `tool_approval` 게이트 활성** — `makeCanUseTool`(`src/agent/adapters/claude/adapter.ts`)이 `RISKY_TOOLS` 화이트리스트(`Bash`·`PowerShell`·`Write`·`Edit`·`MultiEdit`·`NotebookEdit`, `adapters/common/risky-tools.ts` 의 `isRiskyTool`)에 든 도구를 `tool_approval` 로 surface 하고, 안전 도구(Read/Glob/Grep 등)는 `{behavior:'allow'}` passthrough(Claude Code 웹/CLI 기본 패턴). 권한 응답은 단일 `permissionRespond` 채널 + `ApprovalBroker<ApprovalResolution>` 로 통일됐다(구 askRespond/planRespond 2채널·ask/plan 2브로커 통합). "세션 동안 허용"은 `allow.updatedPermissions{scope:'session'}` → router 의 `sessionAllowedTools: Map<sessionId, Set<toolName>>` 로 앱 레벨 관리(SDK `updatedPermissions` 미사용). **잔여 갭**: `RISKY_TOOLS`·승인 지정 runtime tool(`runtimeApprovalToolNames`) 밖의 도구(파일 기반 MCP 도구 포함)는 승인 카드 없이 통과한다 · 위험 화이트리스트는 정적 상수(per-tool risk 등급·정규식 매칭은 후속).

**④ 인터페이스 (정본).**

```ts
type PermissionAction = { kind: string; label: string; input?: unknown; risk?: 'low' | 'medium' | 'high' }
```

- **OpenCode (agent)**: 1.x 구현의 permission 이벤트를 broker에 연결하고 SDK `permission.reply`로 `reply: 'once' | 'always' | 'reject'`를 보낸다. 질문은 `question.reply/reject`로 분리한다. 구현 정본은 [approval.ts](../../../app/src/agent/adapters/opencode/v1/approval.ts)이며 SDK의 `/v2` import 경로는 npm 패키지 major와 구별한다([SDK 해설](../../opencode-sdk-spec.md)).
- **Claude (agent)**: `canUseTool` 콜백 지점에서 합성 `permission.requested` 발행 → UI 결정 후 콜백을 `PermissionResult` 로 resolve. `canUseTool` 은 권한 평가의 마지막 단계 `[검증]`.

#### ApprovalResolution — 2분기 (4값 모델 폐기)

**① 설명.** 실제 Claude `PermissionResult` 는 **2분기**다. "modified input" 은 `allow` 의 `updatedInput` 필드, "interrupt" 는 `deny` 의 boolean. `allow` 에는 향후 자동승인 규칙을 갱신하는 `updatedPermissions` 가 있다(trust escalation 직결).

**② 예시.** (a) 사용자가 Bash 인자를 `rm -rf build/` → `rm -rf build/tmp/` 로 고쳐 승인 = `allow{updatedInput}`. (b) "이 세션 동안 Read 는 자동 허용" = `allow{updatedPermissions:[addRules…]}`. (c) "거부하고 에이전트 중단" = `deny{interrupt:true}`.

**③ 현재 구현.** `AskResult`/`PlanDecision`(`src/shared/ipc.ts`)의 answered/skipped, approved/rejected/revise를 공통 승인 경로에서 해석한다. 하네스별 경계는 공통 결정의 allow/deny와 수정 입력을 Claude 콜백 결과 또는 OpenCode permission/question reply로 변환한다.

**④ 인터페이스 (정본).**

```ts
type ApprovalResolution =
  | { type: 'allow'; updatedInput?: unknown; updatedPermissions?: PermissionUpdate[] }
  | { type: 'deny';  message?: string; interrupt?: boolean }

// Claude TS 기준 [검증]
type PermissionUpdate =
  | { type: 'addRules' | 'replaceRules' | 'removeRules'; rules: unknown[]; behavior: 'allow' | 'deny' | 'ask'; destination?: unknown }
  | { type: 'setMode'; mode: NormalizedPermissionMode }
```

**Provider 별 응답 표현**:

| Provider | allow | deny |
|---|---|---|
| OpenCode | 일회 허용은 `once`, 영속 허용은 별도 정책을 거친 `always`; 요청 객체와 method는 API 표면별로 다름 | `reject`; 턴 interrupt는 별도 계약 |
| Claude | `{behavior:'allow', updatedInput, updatedPermissions}` | `{behavior:'deny', message, interrupt}` |

> `updatedInput`·Claude의 `PermissionUpdate`를 OpenCode reply로 그대로 보내지 않는다. OpenCode 도구 승인과 질문 UI는 composer를 대체하며, 종류에 관계없이 도착 순서대로 한 장씩 소비한다. 하네스별 응답 변환은 각 adapter가 소유한다.

#### PendingApprovalStateMachine

**① 설명.** 콜백형(Claude `canUseTool` Promise)과 이벤트형(OpenCode SSE + response endpoint) 승인을 동일 상태 모델로 처리: `requested → resolving → resolved(allow|deny)`, 이탈 분기 `timed_out`/`aborted`.

**③ 현재 코드 갭.** `src/agent/features/approvals/broker.ts` 의 `ApprovalBroker<T>`(register/resolve + abort signal + default-on-cancel)가 이 상태기계를 구현한다. 스테이지 C 마무리로 router 가 ask/plan 2브로커를 단일 `ApprovalBroker<ApprovalResolution>`(`approvals`)로 통합해 **ask·plan·tool 전 종류**의 권한 요청이 하나의 broker 를 거친다. **`timed_out` 분기 구현 완료** — `register(…, opts?: { timeoutMs, timeoutValue, onSettle })` 가 선택적 wall-clock timeout 을 받고, 종료 경로(`resolved`/`timed_out`/`aborted`)를 단일 `settle()` 로 정리하며 `PendingApprovalState`(`'requested'|'resolving'|'resolved'|'timed_out'|'aborted'`)를 `onSettle` 로 통지한다(`opts` 미전달 시 종전 동작 100% 동일). 단 router 는 timeout 을 **와이어링하지 않는다** — 승인 카드 표시 중 벽시계 auto-deny 는 UX 를 해치므로 mechanism 만 준비(OpenCode 이벤트형·서버 permission TTL 도입 시 소비). **잔여: OpenCode 이벤트형 편입**(SSE permission request → broker).

**④ 인터페이스 (정본).**

```ts
type PendingApprovalState = 'requested' | 'resolving' | 'resolved' | 'timed_out' | 'aborted'

interface PermissionBridge {                          // agent-originated approval 만 담당
  request(ev: Extract<NormalizedEvent, { type: 'permission.requested' }>): Promise<ApprovalResolution>
  // Claude: resolved 도달 시 canUseTool Promise 를 PermissionResult 로 resolve
  // OpenCode: 선택한 API의 reply 객체로 변환; 구현·정책은 후속
}
```

#### AppCommandPolicy — 3분기 (app-originated)

**① 설명.** OpenCode 는 앱이 *직접* 호출하는 상태변경/권한우회 API 를 제공한다. 이는 agent tool permission gate **바깥**이므로 앱 자체 정책이 필요하다 `[검증]`. read-only / bypass-risk / state-changing 3분기.

**② 예시.** `file.read`(무프롬프트 통과) vs `session.shell`(agent gate 밖 → 항상 승인) vs `session.revert`(상태 변경 → 승인 + audit). Claude 단독에선 대부분 무의미하나 **OpenCode 확장점**으로 필요.

**③ 현재 코드 갭.** 없음(Claude 단독이라 app-originated direct call 표면이 아직 없음). OpenCode 어댑터 도입 시 필수.

**④ 인터페이스 (정본).**

```ts
type AppCommandKind =
  | 'read_only_direct_action'      // file.read, find.text/files/symbols, file.status
  | 'bypass_risk_direct_action'    // session.shell, session.command, direct file mutation
  | 'state_changing_direct_action' // session.revert/unrevert/abort/delete/share/init

const DEFAULT_APP_COMMAND_POLICY: Record<AppCommandKind, 'pass' | 'require_approval'> = {
  read_only_direct_action: 'pass',
  bypass_risk_direct_action: 'require_approval',
  state_changing_direct_action: 'require_approval',
}
```

> `session.summarize` 의 side effect(요약을 세션에 저장하는지)는 공식 문서상 불명확 `[미확인]` → 확정 전까지 보수적으로 `state_changing` 분류.

#### PermissionModeController — 세션 중 신뢰 상향

**① 설명.** Claude 는 `Query.setPermissionMode()`(TS)/`set_permission_mode()`(Python)로 mid-session 모드를 즉시 전환한다 `[검증-타입]`(typescript.md Query 인터페이스). 모드 전수: `default | acceptEdits | plan | dontAsk | bypassPermissions | auto`(auto=TS 전용 모델 분류기) `[검증-타입]`(typescript.md:520). **선결조건**: 이 control 메서드들은 typescript.md Query 주석상 **스트리밍 입력 모드 전용**("Only available in streaming input mode") — 즉 `query()` 에 `prompt` 를 `string` 이 아닌 `AsyncIterable<SDKUserMessage>` 로 넘겨 장수명 `Query` 핸들을 유지해야 열린다.

**② 예시.** 사용자가 "계획만 보기(plan)" 로 시작했다가, 신뢰가 쌓이면 런타임에 `accept_edits` 로 올려 파일 편집 자동 수락. 이후 `allow` 시 `updatedPermissions` 로 규칙 누적.

**③ 현재 상태.** 어댑터(`adapters/claude/adapter.ts`)는 턴 경로에서 `prompt: input.stream`(`createSessionInputStream`)으로 `query()`를 호출해 살아있는 Query 핸들을 유지한다. 문자열 prompt 경로는 제목 생성용 complete()에 남아 있다. 전송 IPC는 정규화 permissionMode를 전달하고 라이브 변경은 `oo:permission:setMode`가 담당한다. 입력 큐가 살아있는 동안 generator를 종료하지 않아야 control 메서드가 열린다. 세션별 핸들은 SessionRuntimeRegistry가 관리한다.

**④ 인터페이스 (정본).**

```ts
type NormalizedPermissionMode =
  | 'default' | 'accept_edits' | 'plan' | 'dont_ask' | 'bypass' | 'auto_classified'

interface PermissionModeController {
  getCurrentMode(): NormalizedPermissionMode
  setMode(mode: NormalizedPermissionMode): Promise<void>            // Claude: setPermissionMode / OpenCode: rule·reply API와의 정책 매핑 미정
}
```

공유 `permission-mode.ts`는 정규화 어휘와 종류·모델에 따른 Composer 정책을 소유한다. Claude SDK 어휘와 양방향 변환은 `shared/harnesses/claude/permission-mode.ts`가 소유하며, 공통 live port는 정규화 모드를 받는다. Work는 default·auto_classified·bypass를 선택하며, 자동 승인은 명시된 Claude 버전 >4.5에만 허용하며, bare alias는 settings env·runtimeEnv의 `ANTHROPIC_DEFAULT_<FAMILY>_MODEL`로 해석한 이름을 증거로 사용한다. 실행 식별자는 유지하고 목록의 `resolvedModel`을 턴의 `permissionModel`, 런타임의 `spawnedPermissionModel`로 운반한다. 지원하지 않는 자동은 Work=default, Code=accept_edits로 정착한다. Main send는 payload의 모드 유무와 관계없이 실제 해소 모델을 확인한다. ApprovalCoordinator는 같은 세션의 변경을 직렬화하고 종류 정책을 적용한 선택을 저장·응답한다. live의 `spawnedPermissionModel ?? spawnedModel`이 선택을 그대로 허용할 때만 adapter에 적용하며, 허용하지 않으면 진행 중 답변은 기존 모드를 유지한다. idle 선택은 다음 send에서 모델을 최종 확인한다. 실제 실행 보정은 session.updated 권한 patch로 UI에 전달한다. 계획 승인 목표는 Main이 종류별로 계산하여 TurnRequest와 후속 요청에 전달하므로 adapter가 agentProfileKey를 해석하지 않는다. 자세한 반환·실패 계약은 [IPC 계약](../../IPC_CONTRACT.md)을 따른다.

메인 live SDK의 `system/init`·`system/status.permissionMode`는 `TurnRequest.onPermissionModeChanged`를 통해 현재 세션 controller와 renderer에 반영한다. 초기 보고는 세션 확정 뒤 적용하고, 장수명 채널은 send/listen의 최신 callback을 참조한다. 다른 세션·하위 에이전트·replay·퇴역 채널의 보고는 적용하지 않는다. 모드 patch는 renderer에 직접 전달하며 history·continuity의 세션 생성 경로를 다시 실행하지 않는다. 선택값의 종류·모델 보정과 실제 SDK 보고값은 구별한다.

`EnterPlanMode`는 빈 입력을 그대로 넘기며 결과의 `message`를 보존한다. 메인 `ExitPlanMode`는 성공한 계획 파일 쓰기 경로 또는 허용된 선언 경로에서 승인 시점 파일을 다시 읽는다. 파일이 있으면 내부 입력의 `plan`·`planFilePath`를 보완하고, 파일이 없으면 기존 입력·서술·빈 본문 순서로 검토 본문을 정한다. 서술이나 추측한 경로를 CLI 입력에 주입하지 않는다. 정상 입력 참조와 원래 기타 필드도 보존한다. 도구 결과의 경로 필드는 `filePath`다.

보정 입력은 같은 승인 action과 CLI allow에 담으며, 승인 카드 발신 전에 HistoryWriter가 같은 턴·세션·호출의 입력을 등록한다. 이미 저장된 도구 호출은 해당 메시지의 args만 갱신하고, 늦은 started는 relay 전에 보정한다. Renderer도 기존 메인 호출의 args를 교정해 라이브와 재로드 카드가 같은 본문·경로를 사용한다. Stop은 파일 추적을 비우며 해당 호출의 검토 입력은 턴 수명 동안 유지한다. 하위 호출에는 메인 파일·서술·모드 변경을 적용하지 않는다.

승인 콜백은 세션 초기화 이벤트보다 먼저 실행될 수 있다. 세션 ID 없는 요청은 진행 중인 새 채팅 draft에 보관하고, 해결 이벤트는 승인 ID가 일치하는 요청 소유자에게만 적용한다. draft가 실제 세션으로 승격되면 승인 상태를 유지하며 미해결 요청의 대기를 한 번 통지한다. 기존 세션의 모드 patch나 재방출로 대기 표시를 다시 만들지 않는다.

처리기 `acpClient` 의 `requestPermission`·`createElicitation`(포트 어댑터)과 승인 요청 wrapper(MockAdapter)는 폐기된 채널과 취소된 요청을 현재 delegate에 넘기지 않는다. runtime은 send/listen의 원래 턴 신호를 adoption 때 보존하고, 채널 신호와 분리된 getter로 승인 콜백에 제공한다. main 승인 콜백은 첫 await 전에 이 신호를 한 번 캡처해 SDK 신호와 합성하며, Exit의 파일 읽기 뒤에도 같은 합성 신호를 ACP 요청기(`acpUserRequester`)에 전달한다. requester도 유효 승인 신호를 화면 표시·이력 저장 전에 확인한다. 살아 있는 child SDK 요청은 메인 턴 신호 getter를 조회하지 않고 SDK 신호만 따라 메인 턴 취소와 독립적으로 유지한다.

| Provider | 처리 |
|---|---|
| Claude | `setPermissionMode` 런타임 전환. `auto`(TS)=모델 분류기 승인 |
| OpenCode | reply와 saved-permission/config 표면은 존재하지만 Claude mode와의 동등성은 미정. 앱 자동승인 에뮬레이션을 확정하지 않음 `[미확인-opencode]` ([SDK 해설](../../opencode-sdk-spec.md)) |

> **권한 평가 순서 불일치 `[부분 불확실]`**: 공식 문서에 두 서술이 병존한다 — (a) `Hooks → Deny → Mode → Allow → canUseTool`, (b) `PreToolUse Hook → Deny → Allow → Ask → Mode → canUseTool → PostToolUse Hook`. **둘 다 1차 출처이며 불일치.** 구현은 hooks 3분기(allow/deny/passthrough)·ask rules·Pre/PostToolUse hook 까지 포함한 완전 파이프라인으로 모델링하고, 대상 SDK 버전 기준으로 단일화한다(§13).

## 4. SessionCapability + CapabilityProbe

**① 설명.** provider 는 대칭이 아니다. 세션 기능을 런타임에 탐지(probe)해 `AppSession.capabilities` 에 캐시하고, UI 는 `false` 인 액션 버튼을 **사전 비활성/숨김**(사후 `capability_unsupported` 에러보다 UX 우월).

**② 예시.** OpenCode 는 `session.children`/`share`/`init`(AGENTS.md) `[검증]`, Claude 는 `continueConversation`/`resume`/`forkSession` `[검증]`. 서로 대응이 없으므로 사이드바/메뉴가 가용한 액션만 노출.

**③ 현재 코드 갭.** ✅ **해소** — `SessionAdapter.describe(): ProviderDescriptor` 추가(`src/node/adapters/common/types.ts`). claude 는 **정적 서술자** `CLAUDE_DESCRIPTOR`(`src/agent/adapters/claude/descriptor.ts`)를 반환한다 — 능력은 세션별이 아니라 backend 별 고정이고, 타입으로 확정되는 능력은 spec 문서로 검증되므로 런타임 introspection 이 불필요하다(`discover()` 가 async 인 건 opencode introspection seam 용). 능력은 `backend:list` 가 `registry.describeAll()` 로 computed-on-the-fly 부착(영속 안 함 — 백엔드의 함수). 순수 DTO 는 `src/shared/ipc.ts`(SSOT), main 재노출 + `CapabilityProbe` 는 `src/agent/adapters/claude/descriptor.ts`. UI 는 Composer cancel 게이팅으로 소비. 필드별 출처 태그(`[검증-타입]`/`[검증-런타임]`/`[미확인-런타임]`/`[N/A-claude]`/`[미확인-opencode]`)로 audit trail 보존.

**④ 인터페이스 (정본).**

```ts
interface SessionCapabilities {
  // lifecycle
  continue?: boolean; resume?: boolean; fork?: boolean; persistSessionFalse?: boolean; delete?: boolean; update?: boolean
  // structure / control
  children?: boolean; summarize?: boolean; abort?: boolean; share?: boolean; init?: boolean
  liveModeSwitch?: boolean  // 세션 중 권한 모드 라이브 전환 (Claude setPermissionMode, 스트리밍 입력 전용). ✅ 구현 완료(approvals/coordinator.ts + adapters/claude/adapter.ts).
  // context
  contextInjectionNoReply?: boolean; structuredOutput?: boolean
  // revert (§5)
  conversationRevert?: boolean; conversationUnrevert?: boolean; fileCheckpointCreate?: boolean; fileCheckpointRestore?: boolean
}

interface CapabilityProbe {
  provider: ProviderId
  discover(): Promise<{ session: SessionCapabilities; revert: RevertCapabilities; cancellation: CancellationCapability }>
}
```

| 기능 | OpenCode | Claude Code |
|---|---|---|
| continue/resume/fork | legacy `session.fork`와 동일 session ID prompt 표면 존재 `[검증-타입]`; Claude resume/fork와 의미 동등성은 미확인 | `continue`/`resume`/`forkSession` (typescript.md Options) `[검증-타입]` |
| children / summarize / share | `session.*` `[검증]` | Claude SDK 대응 함수 없음 `[N/A-claude]` |
| abort / init | `session.*` `[검증]` | AbortController / system:init `[검증-런타임]` |
| noReply context injection | `session.prompt({noReply:true})` `[검증]` | `systemPrompt.append` (typescript.md:484) — 형식 `[미확인-런타임]` |
| structured output | `session.prompt({format})` `[검증]` | `Options.outputFormat` json_schema (typescript.md:465) `[검증-타입]`, 출력 형식 `[미확인-런타임]` |

## 5. RevertManager — 되돌리기 의미 분리 (핵심)

**① 설명.** **conversation revert ≠ file revert. 절대 합치지 않는다.** 대화/메시지 상태 되돌리기와 파일 변경 snapshot/복원은 별개 개념·별개 capability.

**② 예시.** OpenCode `session.revert`/`unrevert` = 대화 상태 되돌리기 `[검증]`. Claude file checkpointing(실험적, `betas` 로 활성화) = 파일 snapshot/복원 `[검증]`. 한쪽만 있는 provider 에서 다른 쪽 버튼은 숨긴다.

**③ 현재 코드 갭.** ❌ **구현 없음** — `RevertManager` 는 코드에 존재하지 않는다(`rg RevertManager app/src` = 0건). claude 가 revert cap 을 전부 false 로 서술하므로 호출자가 없고 seam 코드도 없다. 아래 ④ 인터페이스는 **목표 계약**으로 남는다. cap=true 백엔드(OpenCode 대화 revert / Claude file checkpoint beta) 도입 시 이 절을 근거로 세운다. **단일 revert() 금지** — conversation↔file 을 절대 병합하지 않는다(§5 의미 분리).

**④ 인터페이스 (정본).**

```ts
interface RevertCapabilities {
  conversationRevert: boolean; conversationUnrevert: boolean
  fileCheckpointCreate: boolean; fileCheckpointRestore: boolean
}
interface CancellationCapability {
  sessionAbort?: boolean   // OpenCode: session.abort [검증]
  denyInterrupt?: boolean  // Claude: PermissionResultDeny.interrupt [검증]
  abortSignal?: boolean    // Claude: ToolPermissionContext.signal [미확인 — 현재 "future" 표기]
}
```

## 6. ErrorClassifier — 8분류 + cancellation 분리

**① 설명.** `error` 이벤트는 분류돼야 재시도/표시 정책을 결정할 수 있다. 8 category + retryable 플래그.

**③ 현재 코드 갭.** ✅ **해소** — `ErrorClassifier` 포트와 `makeClassifiedError`(`src/node/infra/errors.ts`)가 8 category + `retryable` 을 정규화한다. category 별 기본값은 `DEFAULT_RETRYABLE` 이고 호출처가 개별 override 할 수 있다. claude 구현체는 `claudeErrorClassifier`(`src/agent/adapters/claude/error-classifier.ts`)이며 `src/agent/adapters/claude/adapter.ts` 가 턴·스트림 두 경로에서 호출한다. 구 휴리스틱/enum 에서 이 포트로의 매핑은 §12 표에 있다.

**④ 인터페이스 (정본).**

```ts
type ErrorCategory =
  | 'provider_connection_error'  // OpenCode 서버 다운, Claude 바이너리 부재
  | 'auth_error'                 // API key 무효/누락 (현행 auth.expired)
  | 'permission_denied'          // user deny / policy deny
  | 'tool_execution_error'       // shell exit≠0, file read 실패
  | 'stream_error'               // SSE 끊김, iterator 오류
  | 'capability_unsupported'     // 예: Claude 에 OpenCode식 find.* 없음
  | 'schema_validation_error'    // structured output 검증 실패
  | 'user_cancelled'             // abort/interrupt

interface ClassifiedError { category: ErrorCategory; message: string; retryable: boolean; provider?: ProviderId; cause?: unknown }
interface ErrorClassifier { classify(error: unknown, ctx: { provider: ProviderId; phase: string }): ClassifiedError }
```

## 7. 정규화 Persistence — AppMessagePart

사용자가 전송한 diff 코멘트는 `diff_requirements` 파트의 `requirements: DiffRequirementAnchor[]`로 저장한다. `HistoryWriter.commitUserMessage`가 소비 확정 배치의 스냅샷을 파일 첨부와 별도로 기록하고, `message.queued`·`message.committed`와 세션 로드가 같은 코멘트를 사용자 메시지의 읽기 전용 인용 첨부로 표시한다. 표시 파트는 provider 요청 콘텐츠를 대체하지 않는다. 이벤트·anchor 계약은 [IPC 계약](../../IPC_CONTRACT.md)에 있다.

**① 설명.** 이벤트 스트림과 별개로 대화 기록을 저장·재렌더링하는 내부 모델. OpenCode 가 messages 를 `{ info: Message, parts: Part[] }[]` 로 다루는 것을 반영해 **parts** 모델을 둔다. 무거운 페이로드(stdout/파일 본문)는 별도 blob store 로 분리해 메시지 행을 가볍게 유지.

**③ 현재 코드.** ✅ **구현 완료** — `0004_message_parts.sql` 가 `message_parts(message_id FK, idx, type, tool_run_id, payload_json)` 를 신설하고 기존 `messages.content`/`tool_calls` 를 parts 로 backfill 후 `tool_calls` 를 DROP 한다(정식 배포 전이라 하위호환 불요). `messages.content` 는 **text/reasoning parts 의 concat 캐시**로 유지해 FTS5 contentless 트리거를 건드리지 않는다. `router.persist` 가 한 턴의 모든 파트(text/reasoning/tool_call/tool_result/error)를 같은 assistant 메시지에 순서대로 append 하고(`DbQueries.appendPart`/`upsertToolResultPart`), 세션 로드는 `features/history/reader.ts`에서 native snapshot과 Orcinus orca 보관 파트를 결합해 `LoadedMessage.parts: AppMessagePart[]`를 구성한다. 원본 조회·ID 연결·snapshot 이후 live 기록의 정책은 [persistence.md](./persistence.md)를 따른다. **claude 가 채우는 종류**: text/tool_call/tool_result/error + **reasoning**(확장사고 — `claude-map` 이 `assistant` content 의 `thinking` block → `message.reasoning` 이벤트, signature opaque 보관). `file`/`diff`/`structured_output` 은 union 정의만 두고 OpenCode 어댑터 도입 시 채운다(seam). blob 분리(무거운 stdout/파일 본문)는 후속(Phase 4).

**④ 인터페이스 (정본).**

```ts
interface AppSession { id: string; provider: ProviderId; providerSessionId: string; title?: string; cwd?: string; capabilities: SessionCapabilities; createdAt: string; updatedAt: string }
interface AppMessage { id: string; sessionId: string; providerMessageId?: string; role: 'user'|'assistant'|'system'|'tool'|'context'; parts: AppMessagePart[]; createdAt: string }
// ✅ 구현형(`app/src/shared/ipc.ts`). reasoning.signature 는 멀티턴 재전송 무결성용 opaque.
type AppMessagePart =
  | { type: 'text'; text: string }
  | { type: 'reasoning'; text: string; signature?: string }
  | { type: 'tool_call'; toolRunId: string; toolName: string; args: unknown }   // 무거운 페이로드는 blobRef 로 분리(후속)
  | { type: 'tool_result'; toolRunId: string; result: unknown; isError: boolean; durationMs?: number }
  | { type: 'file'; path: string; readType?: 'raw' | 'patch'; content?: string }
  | { type: 'diff'; patch: string }
  | { type: 'error'; error: unknown }
```

> 구현 전략: 스트리밍 중 `tool_call` part 를 먼저 append → `tool.call.completed` 도착 시 동일 `toolRunId` 로 `tool_result` 매칭. 무거운 stdout/파일 본문은 blob 로 빼고 행엔 ref 만.

## 8. TelemetryService

**① 설명.** provider 가 usage/cost 를 제공하면 쓰고, 없으면 앱이 자체 집계. 2계층.

**③ 구현 상태.** `claude/map.ts` 가 `result` 메시지에서 `ProviderReportedTelemetry`(cost·model·modelUsage·input/output·캐시 토큰·durationMs·numTurns)를 정규화해 `telemetry` 이벤트에 싣고, reducer(`chatReducer` telemetry case)가 `lastTelemetry` + 세션 누적 `sessionCostUsd`(턴별 누산 — cost-tracking.md §147 SDK 세션 합계 미제공)를 산출(app-measured 지연 필드는 도입되지 않았다). 렌더러 `UsagePanel`(../frontend/rendering.md §1.9)이 컨텍스트를, Composer 상태 팝오버(`StatusPopover`)가 세션 비용 합계를 표시. **잔여(후속)**: AppMeasured 전체 집계(eventCount/bytesStreamed/errorRate/cancelRate)·DB 영속·세션 통계 화면.

- **컨텍스트 입력 = 마지막 메인 assistant 스냅샷, 비용 = result 누적.** `claude/map.ts`는 채널 단위 `MapContext.lastAssistantUsage`에 메인 assistant usage를 보관하고, result의 컨텍스트 입력 필드에 병합한다. 스냅샷에 없는 필드는 `result.usage` 값을 보존하며, 비용·지연·`numTurns`·`modelUsage`·`model`은 result 값을 유지한다. 스냅샷 미수신 시 기존 result·압축·핸드오프 판정 체인을 따른다.
- **프록시 usage 폴백.** 이번 턴의 메인 assistant 컨텍스트 합이 0이거나 부재하면 마지막 양수 메인 `message_delta.usage`로 컨텍스트 입력 필드를 병합한다. 사이드체인과 핸드오프 도착의 압축 전 관측은 제외하며, 턴 관측은 result와 압축 경계에서 비운다. assistant와 delta 둘 다 컨텍스트를 보고하지 않으면 도넛·원장을 갱신하지 않고, 별도 추정이나 JSONL 읽기를 하지 않는다.
- **핸드오프 도착 턴 컨텍스트 무효화 (0127).** `TurnRequest.handoff` → `MapContext.handoffArrival` 표식. 압축 경계(compact_boundary) *전* 의 assistant usage 는 원본 세션 전체 이력의 승계 컨텍스트라 스냅샷으로 캡처하지 않고, 경계 없이 끝난 result 는 telemetry 의 컨텍스트 3종을 제거한다(도넛/경고 '미측정' 시작 — 새 세션이 원본 사용량을 승계하지 않음). 경계 통과 후에는 기존 압축-후 근사(post_tokens/요약 크기)·실측 스냅샷 경로 그대로. 자동 연속 턴은 `forkFrom` 과 함께 플래그를 제거한다(chat-turn).
- **OpenCode 컨텍스트와 합산 원장.** 마지막 메인 assistant 스텝의 `tokens.input + tokens.cache.read + tokens.cache.write`를 `contextTokens`로 전달한다. 도착 순서가 아닌 생성 시각/ID로 마지막 스텝을 고르며 누락 시 합산 토큰으로 폴백한다. 분모 `contextWindow`는 실행 엔진 문서의 해당 provider/model `limit.context`에서 읽고 유효한 양수가 없으면 200k다. 비용과 일반 input/output/cache 필드는 턴 합산을 유지한다. 컨텍스트 두 필드는 DB에 별도 보관하여 재열기에도 같은 도넛을 복원한다.
- **빈 컨텍스트 턴 적재 스킵 (`/context` 등).** `features/usage/tracker.ts`는 명시된 유효 `contextTokens`(0 포함)가 있거나 기존 input+cacheRead+cacheCreation 합이 양수일 때 원장을 갱신한다. 모델 미호출 로컬 슬래시의 빈 telemetry는 직전 도넛을 유지한다. reducer도 명시적 0과 측정값 부재를 구분한다.

**④ 인터페이스 (정본 — `[검증-런타임]` cost-tracking.md 로 필드 확정).** 구현된 정본 타입은 `src/shared/ipc.ts` 의 `ProviderReportedTelemetry`/`TelemetryModelUsage`(claude `result` 의 snake/camel 혼용을 camelCase 정규화).

```ts
interface TelemetryModelUsage { costUsd?: number; inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; cacheCreationTokens?: number; contextWindow?: number }
interface ProviderReportedTelemetry { model?: string; inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; cacheCreationTokens?: number; costUsd?: number; durationMs?: number; numTurns?: number; contextTokens?: number; contextWindow?: number; modelUsage?: Record<string, TelemetryModelUsage> }
// contextWindow(0134/0139) = SDK result modelUsage[].contextWindow 실측. top-level 승격 = 단일
// 모델이면 그 모델, 멀티모델(서브에이전트·동시 실행 제목 haiku 등 누적 다중 키)이면 *이번 턴*
// 메인 모델(마지막 non-child assistant.model)을 승격 → 도넛 분모가 200k 로 붕괴/고착하지 않음.
// renderer 분모 단일 진입점 contextWindowOf() 가 ① top-level ② modelUsage[model] ③ 모델명
// 휴리스틱(contextWindowFor — 1M 패밀리 마커 + 200k 기본) 순으로 해석. top-level 값은 DB에
// 보관하며, 값이 없는 과거 행은 기존 모델명 폴백을 사용한다.
interface AppMeasuredTelemetry { latencyMs?: number; toolDurationMs?: number; streamDurationMs?: number; eventCount?: number; bytesStreamed?: number; errorRate?: number; cancelRate?: number } // latencyMs 만 구현(reducer lastTurnLatencyMs), 나머지 후속
```

## 9. AuthStore — 키 저장소가 아니라 주입 전략

**① 설명.** provider 별 auth 주입 지점이 다르므로 단일 "키 저장소"가 아니라 **주입 전략**으로 모델링한다. 비밀값은 OS keychain/secret store 에 두고 메모리 노출 최소화.

**③ 현재 코드 갭.** ✅ **부분 해소** — 주입 전략 추상이 코드에 있다. `AuthStore`(`src/data/features/auth/store.ts`)가 grant 수명(커밋·해제·vault 키)을 소유하고, raw 비밀은 `AuthSecretReader` 포트(`src/data/contracts/auth.ts`)를 지나는 두 자리로만 흐른다 — MCP `${BINDING:<id>}` resolver 와 harness direct-credential augmenter(`src/data/features/auth/secret-access.ts`). 일반 소비는 `BoundAuth.request()` 뿐이다. **잔여 갭**: claude 자체 자격증명은 여전히 SDK 가 `~/.claude` 에서 자동으로 읽는다(security.md §1.3) — 이 축은 아직 전략 밖이다.

**④ 인터페이스 (정본).**

```ts
type ClaudeAuthMode =
  | { kind: 'api_key'; env: { ANTHROPIC_API_KEY: string } }
  | { kind: 'local_binary'; pathToClaudeCodeExecutable: string }  // 구독 세션 [검증]
  | { kind: 'bedrock'; region: string }
  | { kind: 'vertex'; project: string }

type AuthInjection =
  | { provider: 'opencode'; via: 'auth.set'; path: { id: string }; body: { type: 'api'; key: string } } // root SDK 요청 형상; 모델 provider 인증
  | { provider: 'claude-code';     via: 'process_env_or_binary'; mode: ClaudeAuthMode }
  | { provider: 'openai_compatible'; via: 'baseURL+apiKey'; baseURL: string; apiKey: string }            // OpenCode provider 경유 [검증]

interface AuthStore { resolve(provider: ProviderId): Promise<AuthInjection> }
```

## 10. AuditLog

**① 설명.** permission/app-command/revert/shell 실행을 기록. 입출력은 원문 대신 **해시**로 저장(민감 데이터 노출 축소). 기록은 PermissionBridge·AppCommandPolicy 결정 지점에 **hook 으로 박는다**. state-changing/bypass-risk 는 audit 누락이 곧 보안 공백이므로 기록 실패 시 액션을 막는 **fail-closed** 옵션.

**③ 현재 코드 갭.** 없음(감사 로그 미도입).

**④ 인터페이스 (정본).**

```ts
interface AuditLogEntry {
  id: string; sessionId: string; actor: 'user' | 'agent' | 'app'; provider: ProviderId
  origin: 'agent' | 'app'; action: string; risk: 'low' | 'medium' | 'high'
  decision?: ApprovalResolution; inputHash?: string; outputHash?: string; createdAt: string
}
```

## 11. ModelProviderConfig — 게이트웨이를 합치지 않는다

**① 설명.** 두 런타임의 모델 구조는 **비대칭**이라 앱 공통 추론 게이트웨이를 두지 않는다. provider 별 "모델 설정 표면"만 정규화해 노출하고, 추론 트래픽은 각 런타임이 처리.

**② 예시.** OpenCode 는 `opencode.json` `provider` 섹션에서 75+ provider + 임의 `baseURL` override + `@ai-sdk/openai-compatible`(LiteLLM/vLLM/Ollama/LM Studio) 등록 `[검증]`. Claude Agent SDK 는 모델이 SDK 에 결합 — `model`/`fallbackModel` + 인증 경로로만 제한 `[검증]`. 따라서 "커스텀 OpenAI-compatible provider 추가" UI 는 **OpenCode runtime 일 때만** 노출.

**③ 현재 코드 갭.** 없음(claude 고정). OpenCode 도입 시 분기.

**④ 인터페이스 (정본).**

```ts
type ModelProviderConfig =
  | { runtime: 'opencode'; providers: Array<{ id: string; npm?: string; name?: string; baseURL?: string; models: Record<string, { name?: string; limit?: { context?: number; output?: number } }> }> }
  | { runtime: 'claude-code'; model?: string; fallbackModel?: string; auth: ClaudeAuthMode }
```

## 12. 정규화 전 이름 → 목표명 매핑표 (rename 범위 밖 — 문서로만)

> 실제 코드 심볼은 이번 라운드에서 변경하지 않는다(사용자 확정). 이름 정렬은 *구조가 실제로 바뀌는 구현 PR* 로 미룬다.

| 정규화 전 심볼 | 위치 | 목표명 | 비고 |
|---|---|---|---|
| `ChatEvent` | 구 `src/shared/ipc.ts` | `NormalizedEvent` | ✅ 전환 완료 — 구 중간표현은 PR #47 에서 제거됐고 `claude/map.ts` 가 SDK 메시지를 직접 정규화한다(§2 ③) |
| `tool_use` / `tool_result` | `src/shared/ipc.ts` | `tool.call.started` / `tool.call.completed` | toolUseId→toolRunId |
| `ask_question` / `plan_review` | 〃 (`:175`·`:176`) | `permission.requested(origin:'agent')` | 합성 |
| `AskResult` / `PlanDecision` | 〃 | `ApprovalResolution` 특수형 | ✅ 와이어는 단일 `permissionRespond`(`{approvalId, resolution}`)로 2분기 일반화 완료(스테이지 C). `AskResult`/`PlanDecision` 은 어댑터/router 내부 도메인 표현으로 잔존 |
| `ApprovalBroker` | `src/agent/features/approvals/broker.ts` | `PermissionBridge` + `PendingApprovalStateMachine` | ✅ ask/plan 2브로커 → 단일 `ApprovalBroker<ApprovalResolution>`(전체 tool) 통합 완료(스테이지 C) |
| `makeCanUseTool` | `src/agent/adapters/claude/adapter.ts` | (PermissionBridge 어댑트) | ✅ 위험 도구 게이트(`RISKY_TOOLS`) 활성 — ACP client `requestPermission`·`createElicitation` 요청기 소비([ADR-023](../../decisions/023-acp-user-requests.md)) |
| `detectError` | 구 `src/agent/adapters/claude/adapter.ts` | `ErrorClassifier.classify` | ✅ 전환 완료 — `claudeErrorClassifier`(`adapters/claude/error-classifier.ts`)로 대체(§6) |
| `permissionMode`(2종) | `src/shared/ipc.ts` | `NormalizedPermissionMode`(6종) | + 런타임 전환 |
| `usage`(result) | adapters.md §1.5 | `ProviderReportedTelemetry`(구현됨 §8) | + AppMeasured(latency 만, 나머지 후속) |

## 13. 구현 전 SDK 타입 확정 절차 (`[미확인]` 일괄)

> **현재 근거**: Claude SDK 타입은 저장소의 공식 spec, OpenCode는 설치된 배포 패키지의 `dist/gen`·`dist/v2/gen` 선언과 JS를 참조한다. OpenCode 실제 CLI와 localhost 합성 모델의 native 저장 왕복은 `app/harnesses/opencode/native-storage.integration.test.ts`가 검증한다. 실제 공급자의 과금·모든 기능의 상호운용을 뜻하지는 않는다. 버전·소스 위치 정본은 [SDK 해설](../../opencode-sdk-spec.md)이다.

| 항목 | 확인 위치 | 상태 |
|---|---|---|
| OpenCode raw Event·Message·Part | 배포 `dist/v2/gen/types.gen.d.ts`; [SDK 해설](../../opencode-sdk-spec.md) | 1.x mapper 구현: `adapters/opencode/v1/map.ts` 및 직접 fixture 테스트 |
| Claude 권한 평가 순서 단일화(hooks/ask/Pre·PostToolUse 포함) | 대상 SDK 버전 permissions 문서 | `[부분 불확실]`(공식 문서 2서술 병존, §3) |
| Claude usage/cost 노출 형식 (§8) | `result` 메시지 타입 (cost-tracking.md) | `[검증-타입]` 해소 — `total_cost_usd`·`modelUsage{costUSD,inputTokens,outputTokens,cacheReadInputTokens,cacheCreationInputTokens}`·`usage{cache_*_input_tokens}`·`duration_ms`·`num_turns` 로 §8 구현. 런타임 실측값 일치는 GUI 1회 확인 권장 |
| OpenCode usage/cost 노출 형식 | legacy AssistantMessage/StepFinishPart, native SessionMessageAssistant.tokens/cost·SessionNextStepEnded.data.tokens/cost | `[검증-타입]`; 누적/턴 합산과 실제 금액은 `[미확인-런타임]` |
| OpenCode permission mode 동등성 (§3) | reply/saved/config 표면과 ClaudePermissionMode의 의미 비교 | `[미확인-opencode]`; 타입 존재만으로 mode 동등성을 확정하지 않음 |
| Claude children/summarize/share 대응 (§4) | typescript.md (대응 함수 없음) | `[N/A-claude]` 확정 — abort/init 은 `[검증-런타임]` |
| OpenCode file checkpoint 대응 (§5) | legacy revert/unrevert, native revert stage/commit 계열 | `[검증-타입]`; 파일 복원과 Claude checkpoint의 의미 동등성은 `[미확인-런타임]` |
| 요약·압축 side effect (§3 분류) | legacy `session.summarize`, native `session.compact` | `[검증-타입]`; 실제 컨텍스트/파일 영향은 `[미확인-런타임]` |
| `forkSession`/`persistSession`/`includePartialMessages` 정확한 옵션명 | typescript.md:457/470/460 | `[검증-타입]` 확정 |
| Claude `ToolPermissionContext.signal`(abort) 실사용 가능 여부 | typescript.md (canUseTool signal) | `[미확인-런타임]`(타입 존재, 실사용 구동검증) |
| Claude structured output 형식 (FRONTEND `StructuredOutputState` 흡수 가능?) | typescript.md:465 `outputFormat` | `[검증-타입]` 형식 존재 — 출력 매핑 `[미확인-런타임]` |

---


## 14. Provider Event Mapping Table

현행 매핑은 [Claude map.ts](../../../app/src/agent/adapters/claude/map.ts)와 [OpenCode 1.x map.ts](../../../app/src/agent/adapters/opencode/v1/map.ts)가 정본이다. 원본 이벤트의 투영과 중복 제거는 각 mapper가 수행하며, 승인·질문 응답과 스트림 수명은 adapter의 turn 경로가 소유한다.

| Provider | 원본 | → NormalizedEvent |
|---|---|---|
| OpenCode 1.x | `event.subscribe()`의 message/part/session 이벤트 | `message.*` / `tool.call.*` / `permission.*` / `session.updated` / `telemetry`로 투영 |
| Claude | `query()`/`ClaudeSDKClient` 메시지 | `message.delta` / `message.completed` / `tool.call.*` / `session.updated` / `telemetry` |
| Claude | `canUseTool` 콜백 | `permission.requested(origin:agent)` 합성 |
| App | `session.shell`/`command` 등 직접 호출 직전 | `permission.requested(origin:app)` 합성 (§3 AppCommandPolicy) |

> 원본 하나가 여러 normalized 이벤트를 만들 수 있다. OpenCode mapper는 part별 반영 위치와 완료 상태를 보관해 반복 snapshot의 텍스트·도구 결과를 중복 투영하지 않는다.

## 15. Capability Discovery — 런타임 probe + 사전 게이팅

§4 의 capability 타입은 런타임에 탐지해 `AppSession.capabilities` 에 캐시하고, UI 는 `false` 인 액션 버튼을 **사전 비활성/숨김**(사후 `capability_unsupported` 에러보다 UX 우월).

> **현재 구현 (claude 단독).** 능력은 backend 별 고정이고 타입 확정분은 spec 문서로 검증되므로 *런타임 introspection* 대신 **정적 서술자**(`CLAUDE_DESCRIPTOR`)를 반환한다(§13 교정). 영속은 **computed-on-the-fly** — `AppSession.capabilities` DB 컬럼 없이 `backend:list` 응답에 매번 다시 계산해 붙인다(capabilities 는 세션별 데이터가 아니라 백엔드의 함수). `discover()` 가 async 인 건 opencode SDK 메서드 introspection seam 을 위함. UI 소비자: Composer cancel 버튼 `cancellation.sessionAbort` 게이팅(claude 는 true 라 오늘 실효 0 — 미래 백엔드 seam).

| Capability | 탐지 방법 |
|---|---|
| OpenCode direct API 존재 (`DirectBackendCapabilities` §17) | SDK client 메서드 존재 / `types.gen.ts` |
| OpenCode provider 목록 / agents / health | import 표면별 API는 [SDK 해설](../../opencode-sdk-spec.md) 참조 `[검증-타입]`; 서버 호환성·capability 활성은 `[미확인-런타임]` |
| Claude session 기능 | SDK 타입 / options 지원 여부 `[미확인]` |
| Claude permission modes | `setPermissionMode` 호출 가능 여부 |
| Claude executable | `pathToClaudeCodeExecutable` 설정 가능 `[검증]` |

## 16. PermissionBridge 필수 경로 테스트 (구현 전 정의)

§3의 Orcinus orca 승인 결과와 OpenCode reply/질문 응답/interrupt 간 의미 차이를 아래 경로에서 검증해야 한다. OpenCode 경로는 아직 구현하지 않았다.

```text
Claude canUseTool → permission.requested(agent) → allow          → callback resolve {behavior:'allow', updatedInput}
Claude canUseTool → permission.requested(agent) → deny+interrupt → callback resolve {behavior:'deny', interrupt:true}
OpenCode perm event → permission.requested(agent) → allow        → 선택한 API의 once reply 객체  // 입력 수정·규칙 저장은 별도 정책
App session.shell  → permission.requested(app)   → allow         → 직접 호출 실행 + audit (§10)
App file.read      → (read_only, policy 'pass')                  → 프롬프트 없이 실행 + (선택) audit
```

> Test Matrix 축(Provider × Session × Permission × Direct command × File × Search × Stream × UI × Telemetry)은 구현 PR 에서 §13 의 `[미확인]` 확정 후 채운다.

## 17. DirectBackendAPI — capability-gated optional layer

**① 설명.** provider 대칭이 아니다. OpenCode 는 `find.*`/`file.*`/`session.*` 직접 API 가 풍부하나 `[검증]`, Claude 는 disk 세션 + `continue`/`resume`/`fork` 만 제공하고 OpenCode식 `find.*`/`file.read` 직접 API 는 공식 미확인 `[미확인]`. 따라서 DirectBackendAPI 는 **공통 필수가 아니라 capability 기반 optional** 이다 — §15 probe 결과가 `false` 면 UI 가 해당 액션 버튼을 사전 비활성/숨김(사후 `capability_unsupported` 에러보다 UX 우월).

**② 예시.** OpenCode `find.files({ type:'file'|'directory', directory, limit:1–200 })` `[검증]`, `file.read` → `{ type:'raw'|'patch', content }` `[검증]`(렌더 분기는 ../frontend/rendering.md §1.6 — `raw`→FilePreviewCard / `patch`→DiffCard). `find.text/files/symbols` 는 agent tool result 일 수도, app-originated direct search(§3 AppCommandPolicy `read_only`)일 수도 있어 `origin` 배지로 구분. Claude 세션에선 이 버튼들이 숨겨진다.

**③ 현재 코드 갭.** 없음(claude 단독 — OpenCode 어댑터 도입 시 노출). §15 가 "OpenCode direct API 존재"를 *탐지*만 언급하고 타입은 본 절이 정본.

**④ 인터페이스 (정본).**

```ts
interface DirectBackendCapabilities {
  findText?: boolean
  findFiles?: boolean        // 옵션: type('file'|'directory'), directory(검색 루트 override), limit(1–200) [검증]
  findSymbols?: boolean
  fileReadRaw?: boolean      // file.read { type:'raw' }
  fileReadPatch?: boolean    // file.read { type:'patch' }
  fileStatus?: boolean
  sessionChildren?: boolean
  conversationRevert?: boolean
  conversationUnrevert?: boolean
  contextInjectionNoReply?: boolean  // session.prompt({ noReply:true }) → context-only UserMessage [검증]
  structuredOutput?: boolean         // session.prompt({ format:{ type:'json_schema', schema, retryCount? } }) [검증]
}
```

> OpenCode 측은 `[검증]`, Claude 대응(`find.*`/`file.read` 직접 API)은 공식 미확인 `[미확인]`(§13). DirectBackendAPI 노출 여부는 §15 CapabilityProbe 가 결정.

## 18. WorkspaceManager — cwd / allowed dirs / sandbox scope

**① 설명.** 작업 경로·허용 디렉토리·파일 컨텍스트·sandbox 범위를 한 곳에서 관리한다. provider 호출 직전 cwd/allowed-dirs 를 주입하고, app-originated direct file 접근(§3 AppCommandPolicy)의 경계를 정한다.

**② 예시.** "이 세션은 `~/proj` 와 그 하위만 접근" → WorkspaceManager 가 allowed dirs 게이트. Electron `sandbox:true`([security.md](./security.md) §1)와 결합해 파일 mutation 범위를 워크스페이스로 제한.

**③ 현재 코드 갭.** ✅ **부분 해소** — allowed-dirs 게이트가 실제로 강제된다. `src/agent/adapters/claude/workspace-guard.ts` 의 `resolveGuardRoots`(세션 cwd + `readOnlyExceptionRoots()`)와 `guardToolAccess` 를 `makeWorkspaceGuardHook` 이 SDK hook 으로 싸고, `src/agent/adapters/claude/adapter.ts` 가 그 hook 을 주입한다. **잔여 갭**: 이 가드는 claude 어댑터 층에 있고 provider-중립 `WorkspaceManager` 추상은 아직 없다. file-context 도 미도입 — cwd 는 `AppSession.cwd`(§7) + `init` 이벤트(§2)로 흐른다. Electron `sandbox:true`(security.md §1)는 *프로세스 수준* 격리일 뿐 워크스페이스 범위 추상이 아니다.

**④ 인터페이스 (정본).**

```ts
interface WorkspaceManager {
  cwd(sessionId: string): string
  allowedDirs(sessionId: string): string[]
  isWithinScope(sessionId: string, path: string): boolean   // app-originated file 접근 게이트 (§3)
}
```

## 19. ConfigManager — Claude options ↔ OpenCode config merge

**① 설명.** provider 별 런타임 옵션 표면을 병합한다. Claude 는 `options`(model/permissionMode/cwd/env…), OpenCode 는 서버 `config`(`config.get`/`config.providers`)를 갖는다 `[검증]`. ConfigManager 는 앱 공통 설정 + provider 설정을 merge 해 어댑터에 전달. §11 `ModelProviderConfig` 가 *모델 설정 표면 노출* 이라면, ConfigManager 는 *런타임 옵션 병합* 이다(경계 구분).

**③ 현재 코드 갭.** 현행은 claude `query()` options 를 `SendChatMessage`(`src/shared/ipc.ts`)에서 직접 구성 — OpenCode config merge 표면 없음. electron-store 설정(`src/data/infra/settings-store.ts`)과 provider config 의 병합 추상 미존재.

**④ 인터페이스 (정본).**

```ts
interface ConfigManager {
  resolve(provider: ProviderId, sessionId: string): {
    claude?: { model?: string; permissionMode?: NormalizedPermissionMode; cwd?: string; env?: Record<string, string> }
    opencode?: unknown   // config.get / config.providers 병합 결과 [검증: 표면 존재 / 미확인: 정확한 스키마]
  }
}
```

## 20. 구현 우선순위 (P0 / P1)

설계 항목의 구현 시퀀싱. **P0** = 범용 런타임의 필수 골격(권한·이벤트·세션), **P1** = 렌더링·직접 API·운영 계층. 항목은 본 문서(또는 frontend) 절로 링크.

### P0

| 항목 | 위치 |
|---|---|
| NormalizedEvent | §2 — ✅ 구현 (스테이지 B1/B1′, `claudeToNormalized`. 잔여: `provider` 축 claude 고정·OpenCode seam) |
| permission.requested 1급 이벤트 | §3 — ✅ 구현 (스테이지 B2, `agentPermissionRequest`) |
| PermissionBridge | §3 — ✅ 구현 (`ApprovalBroker<ApprovalResolution>` 단일 통합. 잔여: OpenCode 이벤트형) |
| PendingApprovalStateMachine | §3 — ✅ 구현 (register/settle + `timed_out` 분기 + `onSettle`. 잔여: OpenCode 이벤트형 편입) |
| ApprovalResolution (2분기) | §3 — ✅ 구현 (`ipc.ts` allow/deny discriminated union + `protocol.ts` 스키마) |
| AppCommandPolicy (3분기) | §3 — 🔴 seam (`classifyAppCommand`, 빈 표·fallback `require_approval`. claude 단독 기능 표면 0 — slash command/OpenCode 도입 시 채움) |
| PermissionModeController | §3 — ✅ 구현 (세션별 마지막 정착 모드 — 인메모리 · 라이브 `setPermissionMode` 위임 · 모델·종류 정책은 호출부가 적용, `permission-mode-controller.ts`) |
| SessionCapability + CapabilityProbe | §4 / §15 — ✅ 구현 (claude 정적 probe `CLAUDE_DESCRIPTOR` + `SessionAdapter.describe()` + `backend:list` computed-on-the-fly 부착 + UI 사전 게이팅) |
| RevertManager | §5 — ❌ 구현 없음 (목표 계약만. cap=true 백엔드 도입 시 착수) |

### P1

| 항목 | 위치 |
|---|---|
| ToolRendererRegistry | ../frontend/rendering.md §1.6 |
| DirectBackendAPI | §17 |
| TelemetryService | §8 |
| WorkspaceManager | §18 |
| ConfigManager | §19 |
| AuthStore | §9 |
| AuditLog | §10 |
| ErrorClassifier | §6 |
| 정규화 Persistence (AppMessagePart) | §7 — ✅ 구현 (message_parts + reasoning. file/diff·blob 분리는 seam) |

## 21. 에이전트 포트 — 하네스 입력·상태를 ACP v2 로 보고 (0347)

- 포트 계약: `app/src/agent/adapters/common/acp-port.ts` — 에이전트 쪽 `prompt`·`cancel`(`LiveTurn.acp`), client 쪽 `update`(`TurnRequest.acpClient`). 확장 이름 `com.orcinus-orca/origin`.
- 수명 기계: `app/src/agent/adapters/common/acp-lifecycle.ts` — 삽입 1회(`user_message`)·foreground 상태(`state_update`)·cancel·닫기 규칙의 단일 자리.
- 하네스 대응: Claude `app/src/agent/adapters/claude/acp-signals.ts` · OpenCode `app/src/agent/adapters/opencode/v1/acp-signals.ts`(하네스 신호 → 수명 신호). 두 대응은 같은 수명 기계를 쓴다.
- 세션 처리기는 spawn 요청에 client 를 싣는다. 기본 client 는 `app/src/agent/features/sessions/acp-shadow.ts` 의 그림자 기록기이며, 판정에는 쓰지 않는다(H4 에서 전환).
- 내용·확장 갱신(0351): 공통 대응기(`app/src/agent/adapters/common/acp-content.ts`)가 `NormalizedEvent` 를 ACP v2 내용 갱신과 `_com.orcinus-orca/` 확장(`app/src/agent/adapters/common/acp-extensions.ts`)으로 바꾸고 두 채널이 `withAcpContent` 로 수명 신호와 합친다. `acp-session-state.ts` 는 `subagent_update` 로 소개된 하위 세션을 기록해 채널 세션의 foreground 상태와 분리한다.
- 설정 옵션(0352): 공통 설정 모듈(`app/src/agent/adapters/common/acp-config.ts`)이 하네스별 설정(`model`·`permission_mode`·`effort` / `model`·`agent`·`variant`)을 `config_option_update` 로 알리고 `setConfigOption` 으로 적용한다. 처리기(`session-runtime.ts`)는 턴별 설정과 대화 중 권한 모드·모델 변경을 포트로 보내며, 같은 공급자 안의 모델 변경은 채널을 유지한다.
- prompt 제출(0353): 공통 prompt 모듈(`app/src/agent/adapters/common/acp-prompt.ts`)이 턴 입력(본문·`image`·`resource_link`·요구 앵커 `_meta`)과 ACP `session/prompt` 블록을 왕복 변환하고 대기열(`createAcpPromptQueue`)로 차례·묶음·키 중복·넘기기 전 취소를 다룬다. `acpPrompt` 를 알리는 어댑터(Claude·OpenCode)에는 처리기가 채널을 `openOnly` 로 연 뒤 모든 입력을 `acp.prompt` 로 보내고, 보내는 순간 전달됨을 기록하며, `com.orcinus-orca/unsent` 표지(`restart`·`retry`·`failed`)로 넘기기 전 거부를 처리한다.
- 삽입 확정(0354): `acp-session-state.ts` 가 채널 세션의 출처 `_meta` 없는 `user_message` 를 관찰하면 처리기(`session-runtime.ts`)가 삽입 자리에 표지를 세우고 prompt 응답 `messageId` 로 대기 배치를 대조해 `processor.inserted` 를 낸다. `confirmsByInsertion` 이 참인 런타임에서 턴 조정자(`turn-coordinator.ts`)는 첫 모델 출력으로 확정하지 않고, 세션 패치(`session.info` 의 `oo.patch`) 전 표지는 세션 확정 뒤 적용한다.
- 사용자 응답 요청(0355): 공용 대응 모듈(`app/src/agent/adapters/common/acp-requests.ts`)이 도구 승인·계획 검토를 `session/request_permission` 으로, 질문을 `elicitation/create`(form)로 변환하고 `acpUserRequester` 가 수명 기계 `lifecycle.request` 를 통해 처리기 `acpClient` 의 `requestPermission`·`createElicitation` 으로 낸다. 채널 세션의 요청이 나가 있는 동안만 `requires_action` 이며, 처리기(`session-runtime.ts`)는 포트 어댑터에 `requestApproval` 콜백을 넘기지 않고 client 요청 메서드를 기존 프레임 승인 위임으로 잇는다.
- 백그라운드 갱신(0356): 내용 대응 모듈(`app/src/agent/adapters/common/acp-content.ts`)의 `background(events)` 가 같은 신호의 `map` 보다 먼저 실행되어 백그라운드 셸(`local_bash`)을 `terminal_update`(명령·도구 참조·`exitStatus`, 출력 미포함)로, 에이전트(`local_agent`·OpenCode 하위 세션)를 하위 세션으로, 그 밖의 작업을 합성 도구 호출로 알리고, `ambient` 를 제외한 채널 세션의 전체 목록을 수명 기계(`acp-lifecycle.ts`)로 넘긴다. 수명 기계는 목록을 처음 받은 뒤 모든 `state_update` 에 `state_update.background` 를 싣고, 목록이 바뀌면 상태 전이 없이 현재 상태를 다시 알린다(그림자 유지).
- 백그라운드 제어(0357): 개별 중단을 지원하는 채널(Claude)은 터미널·합성 도구 호출·하위 세션을 알릴 때 `capabilities.cancel` 을 싣고 끝에서 `null` 로 거두며, `acp-session-state.ts` 가 이를 색인한다. 처리기(`session-runtime.ts`)의 `stopTask` 는 포트 어댑터에서 색인된 대상에 따라 `terminal/cancel` · `tool_call/cancel` · 하위 세션 `session/cancel` 을 보내고(없으면 거부), `backgroundTask` 는 ACP v2 에 없는 기능이라 Orcinus orca 확장 요청 `_com.orcinus-orca/tool_call/background` 로 보낸다(OpenCode 는 능력·메서드 없음, 지금 길 어댑터는 어댑터 함수 유지).
- ACP SDK(0358): ACP 값 타입·메서드 상수·오류는 `@agentclientprotocol/sdk` 의 v2 experimental 진입점에서 오고, SDK 를 import 하는 자리는 프록시 `app/src/shared/acp/sdk.ts` 하나다. `app/src/shared/acp/v2.ts` 는 SDK 타입을 좁힌 층(쓰는 종류 · 닫힌 값 목록 · 비지 않은 배열)이고, `AcpPortError` 는 SDK `RequestError` 다. 포트는 아직 직접 호출이며 SDK 앱·연결 API 는 H5 가 붙인다.
- `_meta` 사실 자리(0362): ACP 표준 필드에 자리가 없던 어댑터 사실 넷 — 분류된 실패(`error`·`failure`, idle `state_update`), 세션 확정 패치(`session`, `session_info_update`), 거둔 도구 호출(`retracted`, cancelled `tool_call_update`), 실행 안 됨 오류 여부(`isError`, cancelled `tool_call_update`) — 은 `app/src/agent/adapters/common/acp-oo-meta.ts` 가 `com.orcinus-orca/<이름>` 키와 쓰기·읽기 규칙을 소유한다. 수명 기계(`acp-lifecycle.ts`)의 `failed` 신호는 첫 실패를 구간을 닫는 idle 에, 남은 실패와 idle 중 실패를 끝 사유 없는 idle 에 받은 차례대로 싣는다.
- 결정 근거: [ADR-017](../../decisions/017-acp-agent-port.md) · [ADR-019](../../decisions/019-acp-content-updates.md) · [ADR-020](../../decisions/020-acp-config-options.md) · [ADR-021](../../decisions/021-acp-prompt-submission.md) · [ADR-022](../../decisions/022-acp-insertion-confirm.md) · [ADR-023](../../decisions/023-acp-user-requests.md) · [ADR-024](../../decisions/024-acp-background-updates.md) · [ADR-025](../../decisions/025-acp-background-control.md) · [ADR-026](../../decisions/026-acp-sdk-adoption.md) · 상위 규약 [ADR-015](../../decisions/015-acp-v2-session-protocol.md).

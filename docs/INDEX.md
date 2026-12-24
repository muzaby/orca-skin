# docs/ — 라우팅 표

> **이 문서는 사실을 서술하지 않는다 — 어디로 갈지만 알려준다.** 사실을 여기 옮겨 적으면 정본과
> 갈라진다. 각 문서의 내용 요약이 필요하면 그 문서를 열어라.

## 작업 → 먼저 읽을 문서

| 하려는 일 | 먼저 읽을 문서 |
|---|---|
| **무엇을** 만드는지 (제품 정의) | [`PRD.md`](PRD.md) |
| **어떤 기술로** 만드는지 (기능·스택·API 사양) | [`TRD.md`](TRD.md) |
| **아키텍처 문서 전체 지도** (backend/frontend 파일 맵) | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| **실행 모델** — 프로세스 셋(셸·에이전트 호스트·데이터 호스트)이 무슨 일을 하고 어떤 경로로 부탁하는가 · 새 코드를 어디에 두는가 | [`arch/execution-model.md`](arch/execution-model.md) · 결정 근거 [`decisions/012`](decisions/012-execution-contexts.md) · 가드 `app/scripts/check-ui-thread.mjs` |
| 부트 시퀀스 · main 프로세스 구조 | [`arch/backend/overview.md`](arch/backend/overview.md) |
| Main 구조·성능 진단 및 경량화 결과 | [`etc/study/main-structure/diagnosis.md`](etc/study/main-structure/diagnosis.md) |
| 세션 런타임 · 동시성 · IPC 핸들러 구조 | [`arch/backend/runtime-ipc.md`](arch/backend/runtime-ipc.md) |
| chat turn · 어댑터 호출 · SDK→`HarnessEvent` 해석과 ACP v2 출력 | [`arch/backend/adapters.md`](arch/backend/adapters.md) |
| **Claude CLI 컨텍스트 한도·파일/이미지 정책** (200k·1M·미확인 모델 · 게이트웨이 경유 차이) | 현재 동작은 [`arch/backend/adapters.md`](arch/backend/adapters.md) §1.3 "컨텍스트 모델과 파일 입력" · 근거는 [`etc/study/claude/08-컨텍스트-한도와-파일-정책.md`](etc/study/claude/08-컨텍스트-한도와-파일-정책.md) · 설계 기록은 [`handoff/0245`](handoff/0245-context-policy-cli-parity/plan.md) |
| 백그라운드 작업 · 원본 journal · 출력 읽기 | [`arch/backend/background-tasks.md`](arch/backend/background-tasks.md) |
| **TaskXXX 도구군** (할 일 목록 · background 태스크 · 기능 가용성) | [`claude-taskxxx-spec.md`](claude-taskxxx-spec.md) — SDK 표면 정본 |
| **OpenCode SDK** (설치 버전 · API 표면 · 메시지/이벤트 · 오류/전송 제약) | [`opencode-sdk-spec.md`](opencode-sdk-spec.md) · 공식 원문은 [`spec/opencode/INDEX.md`](spec/opencode/INDEX.md) |
| **OpenCode 하네스 구현·CLI 호환성** | [`구현 계약`](handoff/0262-opencode-harness/plan.md) · [`native 디자인 실측`](handoff/0262-opencode-harness/design-evidence.md) · [`실행 패키지와 실제 CLI 검증`](handoff/0262-opencode-harness/runtime-compatibility.md) |
| **OpenCode desktop 시작 시퀀스·plugin/MCP 대기 조사** | [`시작 비교와 계측`](handoff/0272-composer-plugin-brands/startup-analysis.md) |
| **OpenCode 첫 입력 전 상태 목록·컴포저 취소/실패 진단** | [`준비 상태와 오류 구분`](handoff/0280-opencode-prepared-status/plan.md) |
| **Claude Code mods 메커니즘·범용 세션 훅·우측 패널 갱신 조사** (현 훅 구조의 한계 포함) | [`etc/study/claude/mods-hook-mechanism.md`](etc/study/claude/mods-hook-mechanism.md) — 조사 자료, 현재 규칙 아님 |
| **main·renderer 역할 재정의·워커(스레드/프로세스) 운영 제안** (VS Code 사례 대비) | [`etc/study/main-renderer-roles/vscode-comparison-and-proposal.md`](etc/study/main-renderer-roles/vscode-comparison-and-proposal.md) — 조사·제안, 현재 규칙 아님 |
| **OpenCode 다중 프로젝트·세션 시작 병목과 개선안** | [`서버·SSE·재개·비동기 대기 분석`](etc/study/opencode/startup-performance-analysis.md) |
| **A 유휴 세션 유지 중 B 경로의 1분 지연·Desktop 비동기 준비** | [`실제 CLI 재현·MCP 대기·Desktop 비교`](etc/study/opencode/cross-directory-idle-delay.md) |
| **OpenCode Desktop 기준 부팅~첫 세션 대응과 실제1.17.19 검증** | [`시작 시퀀스 대응표`](handoff/0274-opencode-desktop-startup/desktop-sequence.md) |
| **공통 시스템 피드·reminder 표시 설계와 native 조사** | [`공통 계약 초안`](handoff/0232-background-transcript-ux/plan.md) · [`OpenCode 1.19 수신·자동 재개 실측`](handoff/0262-opencode-harness/system-feed-research.md) · [`DEV 제어 초안`](handoff/0003-debug-panel-mock-adapter/plan.md) |
| **Orcinus orca → OpenCode 마이그레이션 연구** (레이어별 작업 · 매핑 · 단계별 gate) | [`etc/study/opencode/orca-migration-guide.md`](etc/study/opencode/orca-migration-guide.md) · 기존 연구 지도는 [`etc/study/opencode/00-index.md`](etc/study/opencode/00-index.md) |
| 턴 이벤트 계층 (`HarnessEvent` · 권한 브리지) · 에이전트 포트(`shared/acp/v2.ts`) · 세션 이벤트(`shared/session-events.ts`) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) · 결정 근거 [`decisions/015`](decisions/015-acp-v2-session-protocol.md) |
| 세션 이벤트 출구 · 세션 순서 (세션 발행기) | [`arch/backend/runtime-ipc.md`](arch/backend/runtime-ipc.md) §2.4 · 결정 근거 [`decisions/016`](decisions/016-session-publisher.md) |
| 에이전트 포트 (ACP v2 · 하네스 입력·상태 갱신) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/017`](decisions/017-acp-agent-port.md) |
| 세션 처리기의 응답 중 판단 · 구간의 끝 (포트 상태) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/018`](decisions/018-acp-session-processor.md) |
| 대화 내용·도구·하위 세션·확장의 ACP v2 갱신 · 하위 세션 상태 범위 | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/019`](decisions/019-acp-content-updates.md) |
| 에이전트 포트 설정 옵션(`set_config_option` · `config_option_update`) · 같은 공급자 모델 유지 | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/020`](decisions/020-acp-config-options.md) |
| 에이전트 포트 prompt 제출(`session/prompt` · `openOnly` · 첨부·거부 표지) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/021`](decisions/021-acp-prompt-submission.md) |
| 사용자 메시지 삽입 확정(`user_message` · `messageId` · `confirmsByInsertion`) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · [`arch/backend/runtime-ipc.md`](arch/backend/runtime-ipc.md) §1.4 · 결정 근거 [`decisions/022`](decisions/022-acp-insertion-confirm.md) |
| 사용자 응답 요청(`session/request_permission` · `elicitation/create` · client 요청 메서드) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/023`](decisions/023-acp-user-requests.md) |
| 백그라운드 갱신(`terminal_update` · `state_update.background` · 합성 도구 호출) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/024`](decisions/024-acp-background-updates.md) |
| ACP SDK 채택(프록시 `shared/acp/sdk.ts` · stable 전환 절차) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/026`](decisions/026-acp-sdk-adoption.md) |
| ACP 연결(어댑터 `agent()` 앱 · 처리기 `client()` 앱 · 내리기 · 중단 · 오류) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/030`](decisions/030-acp-sdk-connect.md) |
| 백그라운드 제어(`terminal/cancel` · `tool_call/cancel` · 하위 `session/cancel` · 확장 요청) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/025`](decisions/025-acp-background-control.md) |
| 세션 이벤트 저장 스트림(`SessionEvent` · `SessionEventOoValues` · 기록기 직접 소비) | [`arch/backend/runtime-ipc.md`](arch/backend/runtime-ipc.md) §2.4 · 결정 근거 [`decisions/027`](decisions/027-session-events-storage.md) |
| 창 세션 이벤트(`oo:chat:event` · 화면 상태 전이 · `prompt.accepted` · `com.orcinus-orca/segment`) | [`arch/frontend/state.md`](arch/frontend/state.md) · [`IPC_CONTRACT.md`](IPC_CONTRACT.md) · 결정 근거 [`decisions/028`](decisions/028-session-events-screen.md) |
| 보내기 진행 표시(스피너 · 상태 표시가 켜지고 꺼지는 때) | [`arch/frontend/state.md`](arch/frontend/state.md) §1.2 · 결정 근거 [`decisions/031`](decisions/031-send-progress.md) |
| 셸 수명 이벤트 이름(`session.busy` · `session.idle` · `approval.pending` · `session.deleted` · `harness.exited`) | [`arch/execution-model.md`](arch/execution-model.md) 연결 표 · 결정 근거 [`decisions/029`](decisions/029-shell-lifecycle-names.md) |
| **인증 provider · 로그인 프리 Plugin** (로그인 게이트 · LLM 자격증명 · 사내 서비스 · 기본 제공 도구) | [`arch/backend/auth.md`](arch/backend/auth.md) |
| Electron 보안 경계 · 자격증명 · 원격 전송 스택 | [`arch/backend/security.md`](arch/backend/security.md) |
| DB · 영속성 · FTS5 | [`arch/backend/persistence.md`](arch/backend/persistence.md) |
| **하네스 native 원본 경로·CLI 왕복 이어보기 정책 변경** | [`ADR-009`](decisions/009-harness-native-storage-authority.md) · [`0265 공통 설계`](handoff/0265-harness-native-storage/plan.md) · [`0262 OpenCode 경로 전환`](handoff/0262-opencode-harness/plan.md) |
| 확장 배포 (MCP · SKILL.md · AGENTS.md 표준) | [`arch/backend/standardization.md`](arch/backend/standardization.md) |
| **내장·사용자 MCP의 OpenCode 실행·공통 Composer 노출 설계** | [`0288 구현 계획`](handoff/0288-cross-harness-mcp/plan.md) |
| **플러그인·MCP 전역 선택을 각 세션의 다음 입력에 적용하는 설계** | [0333 하네스별 지원표·배포 경로·모델 요청 인수 조건](handoff/0333-global-plugin-mcp-turns/plan.md) |
| **Claude·OpenCode 확장의 전역 기본값·프로젝트 제어·설정 저장 정책** | [`최종 정책·네이티브 저장·동시 편집 대기·검증 기준`](handoff/0278-harness-extension-isolation/plan.md) · [`Claude 제한 편집·cwd 격리`](handoff/0279-claude-project-plugin-state/plan.md) · [`MCP 목록·관측 범위`](handoff/0277-opencode-mcp-catalog/plan.md) |
| 시스템 프롬프트 · 정책 append | [`arch/backend/system-prompt.md`](arch/backend/system-prompt.md) |
| **Work 프롬프트·전용 output style 구현** | 현재 구조는 [`arch/backend/system-prompt.md`](arch/backend/system-prompt.md) · 계약·번들 CLI 실증 기록은 [`handoff/0234-work-prompt-profile/plan.md`](handoff/0234-work-prompt-profile/plan.md) |
| 로깅 | [`arch/backend/observability.md`](arch/backend/observability.md) |
| Preload·Renderer 구조·성능 진단 및 경량화 결과 | [`etc/study/preload-renderer-structure/diagnosis.md`](etc/study/preload-renderer-structure/diagnosis.md) |
| renderer 범위 · 스택 · 구현 상태 | [`arch/frontend/overview.md`](arch/frontend/overview.md) |
| renderer 4-layer · 디렉토리 책임 | [`arch/frontend/layers.md`](arch/frontend/layers.md) |
| **renderer 제작·컴포넌트 추가·UI 수정: 디자인 테마·가이드라인** | [`arch/frontend/design-system.md`](arch/frontend/design-system.md) · [제작 절차](../app/src/renderer/AGENTS.md) |
| **제품 컴포넌트별 디자인 기준·재사용 선례** | [`arch/frontend/design-components.md`](arch/frontend/design-components.md) |
| renderer 상태 관리 (Zustand · 멀티세션) | [`arch/frontend/state.md`](arch/frontend/state.md) |
| 렌더링 (ToolRendererRegistry · 스트리밍 · UsagePanel) | [`arch/frontend/rendering.md`](arch/frontend/rendering.md) |
| **Work·Code 에이전트 계층** | 현재 구조는 [`GLOSSARY.md`](GLOSSARY.md) AgentKind · [`arch/backend/adapters.md`](arch/backend/adapters.md) §1.1 · [`arch/frontend/state.md`](arch/frontend/state.md) "제품 에이전트 종류" · 설계 기록 [`handoff/0224`](handoff/0224-work-agent-layer/plan.md) · 근거 [`Cowork 연구`](etc/study/cowork/README.md) |
| **산출물 게시 도구** (모델 직접 호출·HTML/Markdown 카드·우측 패널) | 현재 구조는 [`arch/backend/persistence.md`](arch/backend/persistence.md) §1.4 · [`IPC_CONTRACT.md`](IPC_CONTRACT.md) §2.6-a · [`arch/frontend/rendering.md`](arch/frontend/rendering.md) "산출물 게시 카드" · 설계 기록 [`handoff/0223`](handoff/0223-artifact-publisher/plan.md) · [`선행 검토`](etc/study/cowork/artifact-publisher-review.md) |
| **Git worktree 격리 · Git 실행 경계** | [`GLOSSARY.md`](GLOSSARY.md) Managed worktree · [`IPC_CONTRACT.md`](IPC_CONTRACT.md) §2.6-b · [`arch/backend/security.md`](arch/backend/security.md) §1.10 |
| **오류 토스트 (소비되지 않은 실패 보고)** | [`arch/backend/observability.md`](arch/backend/observability.md) §7 · [`IPC_CONTRACT.md`](IPC_CONTRACT.md) §2.13-d |
| **Work transcript·출력 뷰어** (Cowork 참고·Markdown/HTML·텍스트/코드·이미지) | [`렌더링`](arch/frontend/rendering.md) · [`계약·검증 기준`](handoff/0226-cowork-transcript-viewer/plan.md) · [`검증`](handoff/0226-cowork-transcript-viewer/verify.md) |
| UX 패턴 · 도메인 화면 카탈로그 | [`arch/frontend/ux-domains.md`](arch/frontend/ux-domains.md) |
| DOM 마커 체계 · z-stack · custom titlebar | [`arch/frontend/dom-architecture.md`](arch/frontend/dom-architecture.md) |
| **IPC 채널 계약** (추가·변경 포함) | [`IPC_CONTRACT.md`](IPC_CONTRACT.md) |
| **릴리스** 실행·롤백 | [`guides/release-operations.md`](guides/release-operations.md) |
| **폐쇄망 확장·로그인 게이트·로그인 프리 도구 추가** ("플러그인 추가" 요청 포함) | [`guides/closed-network-extensions.md`](guides/closed-network-extensions.md) |
| 도구 권한 · 작업 디렉토리 스코프 | [`guides/workspace-isolation-permissions.md`](guides/workspace-isolation-permissions.md) |
| **Windows SRT 도입 보류·실증 결과** | [`etc/study/srt/execution-report.md`](etc/study/srt/execution-report.md) — 사용자 보류 결정과 Windows 실행 결과 |
| **Windows SRT 보관 실험·재현 자료** | [`etc/study/srt/README.md`](etc/study/srt/README.md) — 계획·시험 코드·운영 절차의 study 보관본, 현재 앱 기능 아님 |
| **용어** 정의 | [`GLOSSARY.md`](GLOSSARY.md) · 쉬운 해설은 [`arch/frontend/terms.md`](arch/frontend/terms.md) · [`arch/backend/terms.md`](arch/backend/terms.md) |
| **왜 이 구조인가** (결정 근거) | [`decisions/`](decisions/) — ADR |
| **로그인 프리 인증 체계의 선택 근거** | [`decisions/006-login-free-auth-scheme.md`](decisions/006-login-free-auth-scheme.md) |
| **로그인 프리 호스트 연결(OpenCode 모델 카드)의 선택 근거** | [`decisions/010-login-free-host-connection.md`](decisions/010-login-free-host-connection.md) · 현재 규칙은 [`arch/backend/auth.md`](arch/backend/auth.md) §4.7 · 배포 절차는 [`guides/closed-network-extensions.md`](guides/closed-network-extensions.md) §4 |
| **일일 로그인 게이트 정책의 선택 근거** | [`decisions/008-daily-login-gate.md`](decisions/008-daily-login-gate.md) · 현재 규칙은 [`arch/backend/auth.md`](arch/backend/auth.md) §5.3 |
| **응답 중 입력 대기·즉시 보내기 결정** | [`decisions/007-queued-input-next-turn.md`](decisions/007-queued-input-next-turn.md) · 현재 동작은 [`arch/backend/runtime-ipc.md`](arch/backend/runtime-ipc.md) §1.4 |
| 커밋 trailer 작성·파싱 | [`git-template.md`](git-template.md) |
| 코드에서 센 **수치** (채널·슬라이스·키·마이그레이션 수) | [`generated/inventory.md`](generated/inventory.md) — 생성물, 직접 편집 금지 |

## 계층 (무엇이 진실인가)

가장 위가 이긴다. 아래로 갈수록 *과거* 이고, 과거는 현재 규칙이 아니다.

| 계층 | 위치 |
|---|---|
| **실행 가능한 진실** | 코드 · 타입 · zod 스키마 · 테스트 |
| **현재 아키텍처** | [`arch/`](arch/) · [`IPC_CONTRACT.md`](IPC_CONTRACT.md) · [`GLOSSARY.md`](GLOSSARY.md) |
| **현재 제품 의도** | [`PRD.md`](PRD.md) · [`TRD.md`](TRD.md) |
| **작업 규칙** | 각 디렉토리의 `AGENTS.md` |
| **결정 근거** | [`decisions/`](decisions/) |
| **진행 중 작업** | [`handoff/INDEX.md`](handoff/INDEX.md) (보드) + `handoff/<NNNN-slug>/` |
| **과거 증거** | `git log` · [`archive/`](archive/) · `handoff/<NNNN-slug>/` · [`etc/`](etc/) · `chats/` |

## Evidence — 필요할 때만 읽는다

기본 세션에서 읽지 않는다. 근거를 거슬러 확인해야 할 때만 연다.

| 디렉토리 | 무엇 |
|---|---|
| [`decisions/`](decisions/) | ADR — 왜 그렇게 결정했나 |
| [`archive/`](archive/) | 완료된 페이즈·핸드오프 이력 (완료 이력의 정본은 `git log`) |
| [`etc/`](etc/) | 전략 문서 · 라이프사이클/오케스트레이션 일반론 · 외부 프로젝트 사례 연구(`study/` — cowork 반환 메시지 렌더링은 [`etc/study/cowork/`](etc/study/cowork/README.md), Claude Code 컴포저 상단 행·diff 패널의 **버튼 구성**은 [`etc/study/epitaxy/`](etc/study/epitaxy/README.md)) |
| [`spec/`](spec/) | 외부 공식 문서 **원문 미러** — 편집 금지 ([`claude-code-spec.md`](claude-code-spec.md) · [`opencode-sdk-spec.md`](opencode-sdk-spec.md) 해설 경유) |
| `chats/` | 사용자 의도 트랜스크립트 (transcript ≠ 현재 요구·아키텍처·코딩 규칙) |
| `project/` | 디자인 프로토타입 아카이브 (시각 기준) |

> ⚠️ **`etc/study/orca/` 는 폐기됐다** — 요구명세 3건이 정정됐고 그 구현은 전면 제거됐다
> (사용자 지시 2026-08-10). **근거로 인용하지 않는다.**

> ⚠️ **`etc/lightweight-llm-strategy.md` 는 Orcinus orca 와 무관한 별도 제품 방향**이다 (로컬 4B LLM
> 이미지 센서 QA). 이 저장소에 구현체가 없다.

## 문서를 새로 둘 때

| 성격 | 위치 |
|---|---|
| 시스템이 **어떻게 구성돼 있는가** (서술) | `arch/` |
| 사람이 **무엇을 어떤 순서로 하는가** (지시) | `guides/` |
| **왜 그렇게 결정했나** | `decisions/` (ADR) |
| 코드 편집 시 지켜야 할 **작업 계약** | 해당 디렉토리의 `AGENTS.md` |
| 한 번 쓰고 끝나는 작업 지시 | `handoff/<NNNN-slug>/plan.md` |
| 코드에서 셀 수 있는 **수치** | 어디에도 쓰지 않는다 — `generated/inventory.md` 를 링크한다 |

작성 규약(한국어·표 위주·사실 복제 금지)은 [`AGENTS.md`](AGENTS.md).

# Architecture Decision Records (ADR)

**왜 이 구조인가**를 담는다. `arch/` 는 *지금 어떻게 동작하는가*만 서술하고, 그 구조가 나온
이유는 여기로 온다.

## 왜 분리하나

ADR 이 없으면 architecture 본문이 그 역할을 대신한다 — 실제로 이 저장소의 `arch/**` 는
`0180에서 제거` · `0181에서 재작성` · `77 → 76` 같은 델타 서술로 이유를 설명하고 있었고, 그 결과
**현재 상태를 읽으러 온 에이전트가 과거 이력을 함께 읽어야** 했다. 이력은 `git log` 와
`docs/archive/` 가 갖고, 이유는 여기가 갖고, 현재 상태는 `arch/` 가 갖는다.

## ADR 은 changelog 가 아니다

다섯 질문에만 답한다. 변경 이력을 누적하지 않는다.

```text
어떤 문제 때문에 결정했는가?
어떤 선택지를 검토했는가?
무엇을 선택했는가?
무엇을 포기했는가?
어떤 invariant 가 생겼는가?
```

## 목록

| ADR | 결정 | 관련 |
|---|---|---|
| [001](001-orca-db-session-ssot.md) | 과거 DB 단독 원본 정책 — ADR-009로 대체 | `arch/backend/persistence.md` |
| [002](002-feature-slice-boundaries.md) | main 은 feature 수직 슬라이스, 교차 import 금지 | `app/src/AGENTS.md` |
| [003](003-electron-network-stack.md) | main 의 원격 요청은 Chromium `net` 스택만 | `arch/backend/security.md` §1.8 |
| [004](004-provider-single-axis.md) | 인증은 `Provider` 단일 축 — 프로토콜이 아니라 관계로 가른다 | `arch/backend/auth.md` |
| [005](005-runtime-conversation-separation.md) | Session(기록)과 SessionRuntime(실행)을 가른다 | `GLOSSARY.md` |
| [006](006-login-free-auth-scheme.md) | 로그인 프리는 별도 인증 체계이며 같은 Plugin 소비 포트를 사용한다 | `arch/backend/auth.md` · `arch/backend/security.md` |
| [007](007-queued-input-next-turn.md) | 응답 중 입력은 다음 턴까지 대기하며 즉시 보내기는 응답만 interrupt한다 | `arch/backend/runtime-ipc.md` §1.4 |
| [008](008-daily-login-gate.md) | 실행 중 로컬 날짜 경계에서는 게이트 통과만 해제하고 다시 로그인을 요구한다 | `arch/backend/auth.md` §5.3 |
| [009](009-harness-native-storage-authority.md) | native 저장 원본·Orca 보관·실행 오버라이드, CLI 왕복 이어보기 | `handoff/0265-harness-native-storage/plan.md` · `handoff/0262-opencode-harness/plan.md` |
| [010](010-login-free-host-connection.md) | 로그인 프리 대상의 선택적 호스트 연결 상태 — 결과는 메모리, 호스트 능력은 고정 질의 포트 | `arch/backend/auth.md` §4.7 |
| [011](011-login-free-deployment-binders.md) | Usage 및 Harness config API 배포 factory의 로그인 프리 binder 확장 | `arch/backend/auth.md` · `guides/closed-network-extensions.md` |
| [012](012-execution-contexts.md) | 실행과 상태를 셸 밖 두 호스트로 나눈다 | `arch/execution-model.md` |
| [013](013-execution-subject-layout.md) | 실행 주체별로 `app/src/{main,agent,data,node}/` 를 나눈다 | `app/src/AGENTS.md` · `arch/execution-model.md` |
| [014](014-hooks-observe-only.md) | hook 은 관찰만 한다 — 결정형 hook 계약과 엔진 hook 자산 배포를 두지 않는다 | `arch/backend/adapters.md` §3.2 · `handoff/0343-hook-legacy-removal/plan.md` |
| [015](015-acp-v2-session-protocol.md) | 세션 이벤트는 ACP v2 세션 모델을 따르고 호스트 간 규약은 Orcinus orca 가 갖는다 | `app/src/shared/acp/v2.ts` · `app/src/shared/session-events.ts` · `handoff/0345-acp-session-contracts/plan.md` |
| [029](029-shell-lifecycle-names.md) | 셸 수명 이벤트는 세션 어휘(`session.busy`·`session.idle`·`approval.pending`·`session.deleted`·`harness.exited`)로 짓고 lease 의미와 셸 상태 전이는 그대로 둔다 | `app/src/shared/host-protocol.ts` · `app/src/agent/app/agent-host/lifecycle-emitter.ts` · `app/src/main/app/shell/lifecycle-state.ts` · `handoff/0361-shell-lifecycle-names/plan.md` |
| [016](016-session-publisher.md) | 세션 이벤트는 세션 발행기 한 곳으로 나가고, 세션 순서는 세션 범위의 줄이 지킨다 | `app/src/agent/features/sessions/session-publisher.ts` · `app/src/agent/app/agent-host/bootstrap.ts` · `handoff/0346-session-publisher/plan.md` |
| [017](017-acp-agent-port.md) | 어댑터 채널은 ACP v2 agent 포트로 입력·상태를 맡는다(포트 묶음 · 그림자 단계는 030 이 대체) | `app/src/agent/adapters/common/acp-port.ts` · `acp-lifecycle.ts` · `handoff/0347-acp-agent-port/plan.md` |
| [018](018-acp-session-processor.md) | 세션 처리기는 응답 중과 구간의 끝을 에이전트 포트 상태로 정하고, 응답 중에 시작한 첫 입력도 보류한다 | `app/src/agent/features/sessions/acp-session-state.ts` · `session-runtime.ts` · `handoff/0350-acp-session-processor/plan.md` |
| [019](019-acp-content-updates.md) | 대화 내용·도구·하위 세션·확장 알림을 공통 ACP v2 갱신으로 내고 처리기는 하위 세션 상태를 분리한다 | `app/src/agent/adapters/common/acp-content.ts` · `app/src/agent/adapters/common/acp-extensions.ts` · `app/src/agent/features/sessions/acp-session-state.ts` · `handoff/0351-acp-content-updates/plan.md` |
| [020](020-acp-config-options.md) | 하네스 설정을 ACP v2 설정 옵션으로 알리고 처리기가 포트로 전환하며 같은 공급자 모델 변경은 재시작하지 않는다 | `app/src/agent/adapters/common/acp-config.ts` · `app/src/agent/features/sessions/session-runtime.ts` · `app/src/agent/features/sessions/respawn-policy.ts` · `handoff/0352-acp-config-options/plan.md` |
| [021](021-acp-prompt-submission.md) | 모든 Orcinus orca 입력을 ACP v2 `session/prompt` 로 제출한다(`openOnly`·첨부 블록·거부 표지) | `app/src/agent/adapters/common/acp-prompt.ts` · `app/src/agent/adapters/common/acp-port.ts` · `app/src/agent/features/sessions/session-runtime.ts` · `handoff/0353-acp-prompt-submission/plan.md` |
| [022](022-acp-insertion-confirm.md) | 사용자 메시지 확정을 하네스 삽입(`user_message`) + prompt 응답 `messageId` 로 전환한다 | `app/src/agent/features/sessions/session-runtime.ts` · `app/src/agent/features/sessions/acp-session-state.ts` · `app/src/agent/features/chat/turn-coordinator.ts` · `handoff/0354-acp-insertion-confirm/plan.md` |
| [023](023-acp-user-requests.md) | 도구 승인·계획 검토는 `session/request_permission`, 질문은 `elicitation/create` 로 client 에 낸다 | `app/src/agent/adapters/common/acp-requests.ts` · `app/src/agent/adapters/common/acp-lifecycle.ts` · `app/src/agent/features/sessions/session-runtime.ts` · `handoff/0355-acp-user-requests/plan.md` |
| [024](024-acp-background-updates.md) | 백그라운드 작업을 ACP v2 터미널·하위 세션·합성 도구 호출과 `state_update.background` 목록으로 낸다 | `app/src/agent/adapters/common/acp-content.ts` · `app/src/agent/adapters/common/acp-lifecycle.ts` · `handoff/0356-acp-background-updates/plan.md` |
| [026](026-acp-sdk-adoption.md) | ACP 타입·메서드 상수·오류는 `@agentclientprotocol/sdk`(v2 experimental 진입점)에서 가져오고 SDK 는 프록시 한 곳으로만 들인다 | `app/src/shared/acp/sdk.ts` · `app/src/shared/acp/v2.ts` · `app/src/agent/adapters/common/acp-port.ts` · `app/scripts/policy/acp-sdk-proxy.test.ts` · `handoff/0358-acp-sdk-adoption/plan.md` |
| [025](025-acp-background-control.md) | 백그라운드 작업 중지는 ACP v2 cancel 요청, 백그라운드로 보내기는 Orcinus orca 확장 요청으로 전환한다 | `app/src/agent/features/sessions/session-runtime.ts` · `app/src/agent/features/sessions/acp-session-state.ts` · `app/src/agent/adapters/common/acp-extensions.ts` · `handoff/0357-acp-background-control/plan.md` |
| [027](027-session-events-storage.md) | 턴 저장 스트림의 페이로드는 세션 이벤트(`SessionEvent`)이고 ACP 값은 처리기가 받은 갱신 그대로 싣으며 기록기는 직접 읽어 같은 DB 행을 쓴다 | `app/src/shared/session-events.ts` · `app/src/agent/app/agent-host/persistence-sender.ts` · `app/src/data/app/data-host/persistence-receiver.ts` · `app/src/data/features/history/writer.ts` · `handoff/0359-session-events-storage/plan.md` |
| [028](028-session-events-screen.md) | 창 채팅 통지(`oo:chat:event`)의 페이로드는 세션 이벤트(`SessionEvent`)이고 화면은 ACP 상태 갱신(`running`/`idle`)·삽입(`prompt.accepted`)·구간 id(`com.orcinus-orca/segment`)를 직접 읽는다(진행 표시의 시작은 031 이 대체) | `app/src/shared/session-events.ts` · `app/src/agent/adapters/common/acp-lifecycle.ts` · `app/src/agent/app/agent-host/persistence-sender.ts` · `app/src/renderer/src/features/chat/store/chatStore.ts` · `app/src/renderer/src/features/chat/reducer/chatReducer.ts` · `handoff/0360-session-events-screen/plan.md` |
| [030](030-acp-sdk-connect.md) | 어댑터 채널은 ACP SDK `agent()` 앱이고 세션 처리기는 채널마다 `client()` 앱으로 연결한다 — 내리기 · 중단 · 오류 · 승인이 이 연결로 오간다 | `app/src/agent/adapters/common/acp-agent-app.ts` · `app/src/agent/features/sessions/acp-channel.ts` · `app/scripts/policy/acp-sdk-connect.test.ts` · `handoff/0366-acp-sdk-connect/plan.md` |
| [031](031-send-progress.md) | 진행 표시는 보낸 순간 켜지고, 무엇이 끄는지는 보낸 입력의 단계(`SendStage`)가 정한다 | `app/src/renderer/src/features/chat/lib/sessionEventState.ts` · `app/src/renderer/src/features/chat/reducer/chatReducer.ts` · `app/scripts/e2e/send-progress.test.ts` · `handoff/0367-screen-regression-restore/plan.md` |

## 새 ADR 을 쓸 때

- 번호는 `max+1`, 파일명은 `NNN-kebab-slug.md`.
- **뒤집는 결정이 생겨도 기존 ADR 을 고쳐 쓰지 않는다** — 새 ADR 을 쓰고 구 ADR 상단에
  `> superseded by ADR-00N` 을 단다. ADR 은 그때의 판단 기록이다.
- `arch/` 쪽에서는 `Decision rationale: ADR-00N` 한 줄로만 링크한다.

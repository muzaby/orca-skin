# Plan — 0355-acp-user-requests

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정은 [0351 design.md](../0351-acp-content-updates/design.md)(S-02 · S-11 · S-12 · §4 · §6)가 갖는다 — 이 plan 은 그 구현 handoff "사용자 응답 요청"이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0355-acp-user-requests` |
| 작성자 | Claude Code |
| 일자 | 2026-12-15 |
| 매핑 | 재설계 시리즈 — 보드 `## 새 handoff 후보` "사용자 응답 요청" 행 승격(선행 H4b = 0354 PASS `2092413cf`) |
| 상태 | **READY** — 시제품(설계 턴 트리)·보호 시험 6 + 앞 handoff 보호 시험 정정 7(S-12)·`gate.json` |
| 기준 커밋 | `2092413cf` — 부록 A diff 는 이 트리에 적용한다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 어댑터가 승인 콜백(`requestApproval`)을 바로 부른다. 에이전트 포트(ADR-017)의 client 쪽에 사용자에게 묻는 메서드가 없어, 도구 승인·계획 검토·질문만 ACP 밖 경로로 남았다(design S-11).
- 완료 후 달라지는 것: 두 어댑터(Claude·OpenCode)는 도구 승인·계획 검토를 `session/request_permission`, 질문(AskUserQuestion·OpenCode 질문)을 `elicitation/create`(form)로 처리기 client 에 낸다. 처리기는 그것을 지금 승인 위임(`requestApproval` → `ApprovalBroker`)으로 잇는다 — 창·broker·카드는 그대로다.
- 성공 한 문장: 사용자가 보는 승인 카드와 그 응답이 하네스에 닿는 결과는 지금과 같고, 어댑터와 처리기 사이의 그 왕복이 ACP v2 요청·응답이다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "핸드오프 354 구현완료, pass평가 받았다. 다음 핸드오프 작업을 진행하라" | 라이브 세션 2026-12-15 |
| 시리즈 결정 | S-02 질문 = `elicitation/create` form · 계획 검토 = `session/request_permission`(subject 도구 호출, kind `switch_mode`) · ACP 필드가 없는 응답 값은 `_meta["com.orcinus-orca/resolution"]` / S-11 처리기 client 의 요청 메서드 · 지금 승인 위임으로 잇는다 · 하위 세션 요청은 그 sessionId · 채널 requires_action 없음 / S-12 앞 보호 시험 겹침은 원본·사본 함께(지금 코드와 호환) / §6 대응 표 | [design](../0351-acp-content-updates/design.md) §3·§4·§6 |
| 사용자 결정 | "Orcinus orca의 현재 구현보다 Acp v2 를 충실히 구현하는 형태로 결정하라"(표현) · "Acp v2 표준으로 지원이 가능한 방법으로 대응할 것" | design §2 · 0353 plan D-002(2026-12-14) |
| 사용자 규칙 | "두 번 일하지 말것" · "테스트는 이전 결과를 참고하여 작성하라" | 라이브 세션(이 시리즈) |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 도구 승인·계획 검토 = `session/request_permission`, 질문 = `elicitation/create`(form · 세션 범위). 처리기 client 가 지금 승인 위임으로 잇고 창·broker 는 그대로다. ACP 필드가 없는 값만 `_meta` — 요청 `com.orcinus-orca/providerRequest`(공급자 좌표) · 응답 `com.orcinus-orca/resolution`(`message`·`interrupt`·`planFeedback`·`updatedInput`) | design S-02 · S-11 · §6 을 이어받는다 | design · 사용자 2026-12-13 | ACTIVE | — |
| D-002 | 포트 계약: `AcpClientPort.requestPermission?(request, signal?)` · `createElicitation?(request, signal?)`. `signal` 은 그 요청의 `$/cancel_request` 다 — 풀리면 client 는 `cancelled`·`cancel` 로 답한다. 메서드가 없는 client 에는 묻지 않는다 — 권한 메서드가 없으면 승인 게이트가 없고(지금의 "승인 콜백 미주입"과 같다), form 메서드가 없으면 질문을 건너뛴다(ACP: 알리지 않은 모드는 요청하지 않는다) | ACP v2 elicitation(능력 · `-32601`) · request_permission. 같은 프로세스 포트라 능력 협상은 메서드 유무다 | ACP v2(2026-12-15 읽음) | ACTIVE | — |
| D-003 | 대응은 한 곳(`adapters/common/acp-requests.ts`)의 네 함수가 서로의 역이다 — 에이전트 쪽 `acpUserRequest`(동작 → 요청)·`acpUserResolution`(응답 → 해소), client 쪽 `acpUserAction`(요청 → 동작)·`acpUserResponse`(해소 → 응답). 값의 모양은 §10 표 V | design §6 을 값으로 굳힌다. 두 쪽이 같은 규칙을 두 번 쓰지 않는다 | design §6 · 설계 턴 | ACTIVE | — |
| D-004 | 허락의 뜻: 고른 선택지의 종류가 `allow_once`·`allow_always` 일 때만 허락이고 `allow_always` 만 세션 동안 허용이다. `cancelled` · `reject_*` · 모르는 선택지 · 응답 없음(오류·거부) → 거부. 질문은 `accept` 만 답이고 `decline`·`cancel`·그 밖 → 건너뜀(거부) | ACP: selected 는 그 자체로 승인이 아니다 · 오류는 승인이 아니다 · 모르는 action 은 cancel | ACP v2 | ACTIVE | — |
| D-005 | 요청 세션: main 요청 = 채널 세션. Claude 하위 요청(`agentID`) = `task_started` 의 `task_id` 가 그 `agentID` 인 작업을 띄운 Agent 도구의 하위 세션 `subagent:<tool_use_id>` — 그 작업을 모르면 묻지 않는다(거부). OpenCode 하위 세션 요청 = 그 세션을 띄운 task 도구의 하위 세션. subject 도구 호출 id = 그 도구 호출의 내용 갱신 id(0351 대응과 같다 — OpenCode 하위는 `<세션>:<callID>`), 도구 호출 없는 OpenCode 권한은 그 권한 요청 id | ACP subagents: 하위 요청은 하위 sessionId · 하위로 귀속. 설계 턴 실측(번들 CLI): 하위 승인의 `agentID` = 그 작업의 `task_id`, 승인 시점에 작업·하위 도구 갱신이 이미 나갔다(§8) | 설계 턴 탐침 · ACP v2 | ACTIVE | — |
| D-006 | requires_action 은 채널 세션의 요청이 나가 있는 동안이다 — 수명 기계 `request`(세션을 정하기 전이면 정해질 때까지 기다린다). 하위 세션 요청은 상태를 바꾸지 않는다. `makeCanUseTool` 의 `onUserWait` 는 퇴역한다 | design §6 "지금의 `onUserWait` 를 대신한다" · ACP: foreground 가 권한 응답을 기다리면 requires_action(SHOULD) | design §6 | ACTIVE | — |
| D-007 | 처리기: 포트 어댑터(`acpPrompt`)는 승인 위임(`requestApproval`)을 받지 않는다. 처리기 client 가 요청을 동작으로 읽어 프레임의 승인 위임에 넘기고 해소를 응답으로 낸다. 내려간 채널 · 이미 취소된 요청은 위임에 닿지 않고, 위임이 없거나 던지면 `cancelled`·`cancel` 이다. 지금 길 어댑터(개발 모드 MockAdapter)는 승인 위임을 그대로 받는다 — H5 가 지운다 | ADR-015 결정 1(처리기는 포트만 부른다). 0353 D-009 · 0354 D-004 와 같은 갈래 | design S-11 · 사용자 규칙 | ACTIVE | — |
| D-008 | 질문 카드(`permission.requested` 의 `ask_question`)는 도구 입력(`input`)을 싣지 않는다 | 소비처 0(§8 전수) — 도구 입력은 그 도구 호출의 내용 갱신(`rawInput`)이 갖는다. ACP elicitation 에 그 필드가 없다 | 설계 턴 조사 | ACTIVE | — |
| D-009 | `shared/acp/v2.ts` 는 `elicitation/create` 의 form 모드 · 세션 범위만 옮긴다(url 모드 · 요청 범위 · `elicitation/complete` · 열린 `other` 가지 없음). `shared/session-events.ts` 의 `session.permission` 은 elicitation 요청·응답도 싣는다 | design §4 · §9("elicitation url 모드: 쓰지 않는다") · v2.ts 머리말 규칙(쓰는 것만, 스키마 모양 그대로) | design | ACTIVE | — |
| D-010 | 앞 handoff 보호 시험 정정(S-12): 0345 두 핀(`AcpMethod` · `session.permission`)은 걸러 보고 새 핀은 이 handoff IT-03 이 갖는다. 승인 콜백을 어댑터에 바로 주던 0339·0343·0347·0348·0351 사본은 같은 결정을 client 메서드로도 준다 — 지금 코드와 새 코드 모두 통과(§19-D) | design S-12 · 0343 선례 | design | ACTIVE | — |

### 갱신 메모

- 첫 판(READY): D-001(이어받음)·D-002~D-010.
- 결과(사용자에게 보이는 차이): 없음 — 카드·응답·세션 동안 허용·계획 수정·질문 답·턴 중단의 결과가 같다(AT-01). 내부 차이: 질문 카드 이벤트에서 `input` 이 빠진다(D-008, 소비처 0).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 ↔ AC1~AC4·AC7 · D-002 ↔ AC5·AC6 · D-003 ↔ AC5~AC7 · D-004 ↔ AC5~AC7 · D-005 ↔ AC5·AC6 · D-006 ↔ AC5·AC6 · D-007 ↔ AC7 · D-008 ↔ AC2 · D-009 ↔ AC8 · D-010 ↔ AC10.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 포트 밖에 남은 마지막 하네스 → 처리기 경로다 | `claude/adapter.ts` `makeCanUseTool` · `opencode/v1/approval.ts` `replyToApproval` 가 `req.requestApproval` 을 부른다 |
| 이미 되는가 | 아니다 — `AcpClientPort` 는 `update`·`extension` 뿐이고 `AcpMethod` 에 `elicitation/create` 가 없다 | `acp-port.ts` · `shared/acp/v2.ts` |
| 더 작은 해법 | 승인 동작을 `_meta` 에 통째로 실어 넘기기 — ACP 원값을 쓰지 않는다(D-001 · 사용자 "ACP v2 를 충실히") | design S-02 |
| 기존 결정과 충돌 | 0347 D-012(requires_action = main 승인 대기) 그대로 — 원천만 수명 기계 `request` 로 옮긴다(D-006). 0293·0285 자동 수락 · 0337 MCP 제외는 어댑터 안에서 그대로(묻지 않는다) | 0347 plan D-012 · `opencode/v1/channel.ts` 자동 수락·제외 |
| 계약 확장이 앞 보호 시험과 겹친다 | 겹친다 — 7 사본. S-12 로 같은 커밋에서 원본·사본을 고친다(D-010) | §19-D |

## 5. 동작 / 사용자 흐름

1. 하네스가 도구 승인·계획 검토·질문을 묻는다(Claude `canUseTool` · OpenCode `permission.asked`·`question.asked`).
2. 어댑터가 ACP 요청을 처리기 client 에 낸다 — 채널 세션의 요청이면 그동안 requires_action.
3. 처리기가 그 요청을 지금 승인 동작으로 읽어 승인 위임에 넘긴다 → 카드(`permission.requested`) → 사용자 응답 → 해소.
4. 처리기가 해소를 ACP 응답으로 낸다 → 어댑터가 하네스 답(SDK 결정 · OpenCode reply)으로 바꾼다.

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 위험 도구 승인 | request_permission(허용 · 세션 동안 허용 · 거부) → 카드 | 지금과 같은 도구 카드 |
| "세션 동안 허용" | allow_always → 해소 `updatedPermissions`(session) | 같은 세션의 같은 도구는 카드 없이 통과(지금과 같다) |
| 계획 검토 | request_permission(subject `switch_mode` · 계획 글, 승인 · 거부) | 지금과 같은 계획 카드. 수정 요청 = 거부 + resolution 메모 |
| 질문 | elicitation form(`q<i>` · `q<i>_other` · `response`) | 지금과 같은 질문 카드(도구 입력 칸만 없다 — D-008) |
| 턴 중단 · SDK 요청 취소 | `$/cancel_request`(signal) → cancelled | 카드가 닫히고 거부(지금과 같다) |
| 하위 에이전트의 요청 | 하위 세션의 요청 · 채널 상태 그대로 | 지금과 같다(하위 카드) |
| 자동 수락(OpenCode) · MCP 제외 도구 | 묻지 않는다 | 지금과 같다 |
| 내려간 채널의 늦은 요청 | 위임에 닿지 않고 cancelled | 카드 없음(지금과 같다) |

### 파생 UX / 엣지케이스

- Claude 하위 요청이 그 작업을 알기 전에 오면 묻지 않는다(거부) — 설계 턴 실측에서 작업 시작(`task_started`)은 하위 도구 요청보다 늘 먼저다(§8). 선언 경계 §13.
- 처리기는 요청의 세션을 가리지 않는다 — 하위 세션별 표시는 H5.

## 6. 범위 / 비범위

- 범위: 공용 값(`v2.ts` elicitation · `AcpMethod` · `session.permission`) · 포트(`requestPermission`·`createElicitation`) · 대응 모듈 · 수명 기계 `request` · 처리기 client · 두 어댑터 채널(Claude canUseTool · OpenCode 권한·질문) · 앞 보호 시험 정정 7 · ADR-023 · 현재 상태 문서.
- 비범위: 창·broker·카드 렌더러(그대로) · 세션 이벤트 `session.permission` 생산(H5) · MockAdapter 의 포트 전환(H5) · url 모드 · 요청 범위 elicitation · 처리기의 세션별 요청 검증(H5).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| `session.permission` 생산 · 하위 세션별 카드 | 아니오 — 요청이 이미 ACP 값이다 | H5 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 처리기 · Claude 어댑터(SDK 흉내) · 승인 요청기 · 승인 중재(창 응답 = 권한 응답 채널) When 위험 도구 승인 → "세션 동안 허용" Then 카드 = `{tool_approval, 도구 이름, 입력, 공급자 좌표}` · SDK 결정 allow(입력 그대로) · 해소 이벤트 · 다음 같은 도구는 카드 없이 allow | `tests/user-requests.test.ts` → `app/src/agent/app/chat-turn/acp-user-requests.test.ts` | `canUseTool → makeCanUseTool → acpUserRequester → lifecycle.request → client.requestPermission(처리기) → acpUserAction → requestApproval(요청기) → ApprovalCoordinator → 권한 응답 → acpUserResponse → acpUserResolution → PermissionResult` |
| R-01 | AT-01 / AC2 | When 질문 → 답(고른 값 · 자유 회신) Then 카드 = `{ask_question, 질문 목록, 공급자 좌표}`(입력 없음 — D-008) · SDK 입력에 답 · 답 기록(`pendingAskAnswers`) | 위와 같음 | 같음 · `client.createElicitation` |
| R-01 | AT-01 / AC3 | When 계획 검토 → 수정 요청 Then 카드 = `{plan_review, 계획, 입력, 공급자 좌표}` · SDK 결정 deny "사용자 수정 요청: …" | 위와 같음 | 같음 |
| R-01 | AT-01 / AC4 | When 카드가 열린 채 턴을 멈춤 Then SDK 결정 deny(거부 문구) · 해소 이벤트 deny | 위와 같음 | `turn.controller` → 요청기 신호 → broker |
| AR-01 | IT-01 / AC5 | Claude 채널: 위험 도구 · AskUserQuestion · ExitPlanMode 요청의 모양(§10 표 V) · 응답 → SDK 결정 · 채널 요청이 나가 있는 동안만 requires_action · 하위 요청(`agentID`)은 `subagent:<Agent 도구 id>` · 모르는 작업은 묻지 않음 · 권한 메서드 없는 client 는 canUseTool 없음 · form 없는 client 는 질문을 건너뛰고 상태 그대로(도구 승인은 묻는다) | `tests/claude-acp-requests.test.ts` → `app/src/agent/adapters/claude/adapter.acp-requests.test.ts` | `ClaudeAdapter.openChannel → acpUserRequester → makeCanUseTool` |
| AR-02 | IT-02 / AC6 | OpenCode 채널: `permission.asked` → request_permission(subject id = callID · 없으면 권한 id) · 선택지 → `permission.reply`(always · reject · once) · `question.asked` → elicitation(도구 없으면 toolCallId 없음) · 답 → `question.reply` · 거절 → `question.reject` · 하위 세션 → `subagent:<task 도구 id>`(id `<세션>:<callID>`) · root 요청만 requires_action · 자동 수락 · 메서드 없는 client 는 묻지 않음 | `tests/opencode-acp-requests.test.ts` → `app/src/agent/adapters/opencode/v1/channel.acp-requests.test.ts` | `openCodeChannel → activity.requestTarget → acpUserRequester → replyToApproval` |
| SD-01 | ST-01 / AC7 | 처리기: 포트 어댑터는 `requestApproval` 없이 client 요청 메서드를 받고 지금 길 어댑터는 그대로 · 요청 → 동작(도구 · 계획 · 질문) · 해소 → 같은 종류 선택지 · resolution `_meta` · 답 → `q<i>`·`q<i>_other`·`response` · 진행 중 취소 → cancelled·cancel(위임 신호도 풀림) · 응답 대기 중 채널이 내려가면 해소와 무관하게 cancelled · 이미 취소된 요청 · 내려간 채널은 위임에 닿지 않음 | `tests/session-runtime.acp-requests.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-requests.test.ts` | `SessionRuntime.wrapRequest acpClient → answer` |
| AR-03 | IT-03 / AC8 | `AcpMethod` 에 `elicitation/create` · `session.permission` 이 elicitation 요청·응답을 싣는다 · elicitation form 값이 스키마 모양 그대로(통과 값 · `@ts-expect-error` 값) | `tests/acp-requests.contract.test.ts` → `app/src/shared/acp/elicitation.contract.test.ts` | 타입 |
| R-02 | AT-02 / AC9 | ADR-023 이 결정·포기·invariant 절, 세 경로, 이름 일곱(`session/request_permission`·`elicitation/create`·`requestPermission`·`createElicitation`·`com.orcinus-orca/providerRequest`·`com.orcinus-orca/resolution`·`requires_action`), ADR-015·017·018·0351 design·이 plan 링크 · ADR 목록 · docs 라우팅 · `provider-runtime.md`(ADR-023 · 두 메서드, "단일 `requestApproval(action)` 콜백 소비" 없음) | `tests/acp-requests-adr.test.ts` → `app/scripts/policy/acp-user-requests-adr.test.ts` | 문서 |
| (0343~0353 R) | AT·IT / AC10 | REGRESSION — 실제 CLI 시험(0347 AskUserQuestion · 0348 권한 · 0351 OpenCode 내용 · Claude 내용)과 0343 hook · 0345 값·이벤트 계약 사본이 S-12 정정 뒤 그대로다 | 앞 handoff 원본(이 커밋에서 고침) → 사본 | 0343~0353 경로 |
| (0343~0354 문서 R) | AT / AC11 | REGRESSION — 이 handoff 가 고치는 문서(ADR 목록 · docs 라우팅 · `provider-runtime.md`)를 읽는 앞 handoff 문서 보호 시험이 그대로다(§19-E) | 앞 handoff 사본 열 · 정책 하나 | 문서 |

### AC 검증 주의사항

- AT-01 의 AC1·AC3·AC4 는 지금 코드에서도 통과한다 — 결과 보존(경로 변경)이다. AC2(질문 카드 입력 없음)가 지금 코드에서 가른다. 경로가 ACP 를 지나는지는 ST-01(포트 어댑터는 승인 위임을 받지 않는다)·IT-01·IT-02 가 가른다.
- 해소·답 비교는 `toEqual` 로 충분한 칸과 없는 키를 가려야 하는 칸이 있다 — UT 표 U1 은 `toStrictEqual` 로 쓴다(§10).

## 7-A. V / Trace Matrix

Delta V — 기준 0354(`2092413cf`) + 증분.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1~AC4 · D-001·D-008 | CHANGED | 지금 승인 카드·결정(보존) — 질문 카드 입력만 바뀐다 |
| R-02 | R | §7 AC9 · ADR-023 | NEW | — |
| SD-01 | SD | §5 · D-007 | CHANGED | 0350 처리기 승인 위임 래퍼(`wrapRequest` `requestApproval`) |
| AR-01 | AR | §10 표 V · D-002~D-006 | CHANGED | 0347 Claude 채널(`onUserWait`) |
| AR-02 | AR | §10 표 V · D-002~D-006 | CHANGED | 0348 OpenCode 채널 승인 |
| AR-03 | AR | §10 · D-009 | CHANGED | 0345 ACP 값 · 세션 이벤트 표 |
| MD-01 | MD | 표 U1 · D-003·D-004 | NEW | — |
| MD-02 | MD | 표 U2 · D-006 | CHANGED | 0347 수명 기계 |
| MD-03 | MD | 표 R · D-005·D-006 | CHANGED | 두 어댑터 승인 갈래 |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | canUseTool → 처리기 → 요청기 → 중재 → 응답 | `tests/user-requests.test.ts` | — | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 문서 | `tests/acp-requests-adr.test.ts` | — | T2 |
| VP-03 | (0347~0353 R) ↔ AT | REGRESSION | 실제 CLI | 0347·0348·0351 정정 사본 셋 + `claude-acp-content.cli` | — | T2 |
| VP-07 | (0343~0354 문서 R) ↔ AT | REGRESSION | 문서 | §19-E 사본 열 + `product-identity` | — | T2 |
| VP-04 | SD-01 ↔ ST-01 · (0347·0350~0354 SD) | REQUIRED · REGRESSION | 처리기 | `tests/session-runtime.acp-requests.test.ts` · 처리기 기존 시험 8 · 0347 `acp-lifecycle.stages` | C15 · M5 | T1 |
| VP-05 | AR-03 ↔ IT-03 · (0345 AR) | REQUIRED · REGRESSION | 타입 | `tests/acp-requests.contract.test.ts` · 0345 정정 사본 둘 | — | T1 |
| VP-06 | AR-01·AR-02 ↔ IT-01·IT-02 | REQUIRED | 두 채널 | `tests/claude-acp-requests.test.ts` · `tests/opencode-acp-requests.test.ts` | C16~C18 · M6·M7·M9 | T2 |
| VP-08 | MD-01·MD-02 ↔ UT | REQUIRED | 대응 · 수명 기계 | `acp-requests.test.ts`(신규) · `acp-lifecycle.test.ts`(더함) | C1~C14 · M1~M4·M8 | T1 |
| VP-09 | MD-03 ↔ UT · (0343 AR) | REQUIRED · REGRESSION | 두 어댑터 | 표 R 의 기존 시험 12 · 0343 정정 사본 | — | T2 |

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 어댑터 → 승인: Claude `makeCanUseTool(requestApproval, opts)` 가 `PermissionAction` 을 만들고 `ApprovalResolution` 을 SDK `PermissionResult` 로 바꾼다 · OpenCode `replyToApproval` 이 `req.requestApproval` 결과로 `permission.reply`·`question.reply/reject` | `claude/adapter.ts` `makeCanUseTool` · `opencode/v1/approval.ts` |
| 처리기는 프레임 위임 `requestApproval` 을 채널 신호 가드 래퍼로 어댑터에 준다 | `session-runtime.ts` `wrapRequest`(`ADAPTER_DELEGATE_KEYS`) |
| requires_action: Claude `onUserWait`(main 요청만) → 수명 기계 blocked/unblocked · OpenCode root 요청만 blocked | `claude/adapter.ts` `onUserWait` · `opencode/v1/channel.ts` `waitsForUser` |
| 창·broker: `createApprovalRequester` 가 카드(`permission.requested`)·해소·답 기록·계획 승인 모드를 맡는다 — 바꾸지 않는다 | `app/chat-turn/approval.ts` · `features/approvals/coordinator.ts` |
| Claude canUseTool 의 하위 표지는 `agentID` 뿐(부모 도구 id 없음) · `task_started` 는 `task_id`·`tool_use_id` · 매퍼가 `taskToolUseById` 로 잇는다 | SDK 0.3.337 `sdk.d.ts` `CanUseTool` · `SDKTaskStartedMessage` · `claude/map.ts` |
| **실측**(설계 턴 탐침, 번들 CLI + 가짜 끝점): 동기 하위 에이전트의 Write 승인에서 `agentID` = `task_started.task_id`(`acecf87c576ac7ea9`) · 승인 시점에 하위 세션 소개(`subagent_update` 5)와 하위 도구 갱신이 이미 나갔다 | 탐침 기록(scratchpad, 커밋 안 함) |
| OpenCode 하위 세션 = task 도구 부분의 `metadata.sessionId` · 하위 도구 id = `<하위 세션>:<callID>` · 모르는 세션의 요청은 지금도 무시(`ownsSession`) | `opencode/v1/activity.ts` `children`·`toolId`·`ownsSession` |
| ACP v2 elicitation: agent → client · form 은 `requestedSchema`(object · 속성 string/number/integer/boolean/array) · 고르기 `oneOf`/`anyOf` 의 `{const, title, description?}` · 응답 accept(답한 속성만 content)·decline·cancel · 알리지 않은 모드는 요청하지 않는다 · 모르는 action 은 cancel | agentclientprotocol.com/protocol/v2/elicitation · schema/v2/schema.json(2026-12-15 읽음) |
| ACP v2 request_permission: `title`·`options`(1 이상, optionId 유일)·`subject`(tool_call = ToolCallUpdate) · selected 는 그 자체로 승인 아님 · cancelled 뒤 진행 금지 · 오류는 승인 아님 · 하위 요청은 하위 sessionId, 소개 뒤 | protocol/v2/tool-calls · subagents(2026-12-15 읽음) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---|---|
| `req.requestApproval` 를 부르는 어댑터 | `rg -n "requestApproval" app/src/agent/adapters -g '!*.test.*'` | Claude 1(`openChannel` 구조 분해 → `makeCanUseTool`) · OpenCode 1(`approval.ts`) · Mock 2(`mock.ts`·`mock-scenarios.ts`) | 포트 어댑터 둘을 바꾼다 · Mock 은 그대로(D-007) |
| 질문 카드 `input` 소비처 | `rg -n "action\.input" app/src -g '!*.test.*'` | 계획 검토 1(`plan-review-input.ts`) · 도구 승인 1(`chatReducer.ts` tool_approval) · 질문 0 | D-008 |
| 승인 콜백을 어댑터에 바로 주는 앞 보호 시험 | `grep -rln "requestApproval\|AcpMethod\|session.permission" docs/handoff/*/tests/` + 시제품 트리 실행 | 0339 managed-mcp(5자리) · 0343 sdk-hooks(1) · 0345 두 핀 · 0347 Claude CLI(1) · 0348 OpenCode CLI(open + 1) · 0351 OpenCode 내용 CLI(open) = 7 사본 | S-12 정정(§19-D) |
| 시제품에서 깨지는 기존 UT(구현자) | 시제품 트리 `vitest run src/agent/adapters src/agent/app/chat-turn` | 10 파일 · 49 사례(표 R) | 승인 콜백 주입 → client 메서드 |
| §10 자리 census | `site_census.mjs`(§19-B) | §19-B | — |

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

```text
AS-IS  canUseTool / permission.asked·question.asked
         → PermissionAction → req.requestApproval(처리기 래퍼) → 요청기 → 카드 → 해소 → SDK 결정 · reply
         requires_action: onUserWait(Claude) · waitsForUser(OpenCode)
TO-BE  canUseTool / permission.asked·question.asked
         → PermissionAction → acpUserRequester → lifecycle.request(채널 세션이면 requires_action)
         → acpUserRequest → client.requestPermission · createElicitation(처리기)
         → acpUserAction → requestApproval(프레임 위임) → 요청기 → 카드 → 해소
         → acpUserResponse → acpUserResolution → SDK 결정 · reply
```

| 비교 축 | AS-IS | TO-BE | V 연결 |
|---|---|---|---|
| 어댑터 → 처리기 | 승인 콜백 | ACP 요청(client 메서드) | AR-01·AR-02 · SD-01 |
| 대응 | 어댑터마다 | 한 모듈 네 함수(D-003) | MD-01 |
| requires_action 원천 | 어댑터 콜백 | 수명 기계 `request`(D-006) | MD-02 |
| 하위 요청 세션 | 공급자 좌표의 `agentId` 만 | 하위 세션 id(D-005) + 같은 좌표 | AR-01·AR-02 |

## 10. 계약 / 타입 / 강제 지점

### 표 V — 값의 모양(D-003 · 시제품 = 부록 A)

| 동작 | ACP 요청 | 응답 → 해소 | 해소 → 응답(처리기) |
|---|---|---|---|
| `tool_approval` | request_permission — `title` = 도구 이름 · 선택지 `{optionId: 종류, name}` = allow_once "허용" · allow_always "세션 동안 허용" · reject_once "거부" · subject `tool_call {toolCallId, title·name = 도구 이름, kind = acpToolKind, status pending, rawInput = 입력}` · `_meta` providerRequest | allow_once → allow(+ resolution `updatedInput`) · allow_always → allow + `updatedPermissions [{도구 이름(subject name · 없으면 title), session}]` · reject·cancelled·모르는 선택지·응답 없음 → deny(+ resolution `message`·`interrupt`·`planFeedback`) | 취소·해소 없음 → cancelled · deny → reject_once · `updatedPermissions` 있음 → allow_always(없으면 allow_once) · 그 밖 allow_once — 요청의 그 종류 선택지(없으면 cancelled) · resolution `_meta` = 남은 필드 |
| `plan_review` | request_permission — `title`·`name` = `ExitPlanMode` · 선택지 allow_once "승인" · reject_once "거부" · subject kind `switch_mode` · content = 계획 글 · rawInput = 입력 | 같음(수정 메모 = deny + resolution `message`·`planFeedback`) | 같음 |
| `ask_question` | elicitation form — `message` = 질문 글 줄바꿈 · 질문 i: `q<i>`(하나 = string + `oneOf` · 여러 개 = array + `items.anyOf` · 선택지 없음 = string) · 선택지가 있으면 `q<i>_other`(string) · `response`(string) · `toolCallId` = 도구 호출(없으면 생략) · `_meta` providerRequest | accept → allow `updatedInput {answers, response?}` — 하나: `q<i>_other`(공백 아님) 또는 `q<i>` · 여러 개: `q<i>` + `q<i>_other` · decline·cancel·그 밖 → deny | 취소·해소 없음 → cancel · deny → decline(+ resolution) · allow → accept: 답의 선택지 값 → `q<i>`(하나는 첫 값) · 그 밖 값 → `q<i>_other`(", " 로 잇는다) · 선택지 없는 질문 → `q<i>` · `response` |

- 처리기의 요청 → 동작: subject kind `switch_mode` 이고 글 내용이 있으면 계획 검토(계획 = 글, 입력 = rawInput) · 그 밖 도구 승인(이름 = subject name, 없으면 title · 입력 = rawInput) · 질문 = form 속성 `q0…`(header = title · question = description · 여러 개 = array · 선택지 = oneOf/anyOf/enum).

| V node / pair | 계약 | SSOT | 자리 | 핵심 | 규칙 칸 ↔ UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-08 | 대응 네 함수 · 요청기 | `adapters/common/acp-requests.ts` | 부록 A 좌표 `:86-90·109-110·115-117·174-176·191·194-205·213-219·224-229·264-268·303-305·316-325·330-342·370-372` | C1~C13 · M1~M3·M8 | 표 U1 |
| MD-02 / VP-08 | 수명 기계 `request` | `adapters/common/acp-lifecycle.ts` | `:148-161`(핵심 `:151-153`) | C14 · M4 | 표 U2 |
| SD-01 / VP-04 | 처리기 client | `features/sessions/session-runtime.ts` | `:1289-1303·1321-1328`(핵심 `:1290-1302`) | C15 · M5 | ST-01 |
| AR-01 / VP-06 | Claude 요청 세션 | `adapters/claude/adapter.ts` | `:634-639`(핵심 `:636-638`) · canUseTool 배선 `:880-893` | C16 · M6 | IT-01 |
| AR-02 / VP-06 | OpenCode 요청 세션·id | `opencode/v1/activity.ts` · `channel.ts` | `activity.ts:90-102`(핵심 `:98`) · `channel.ts:770-784`(핵심 `:780-781`) | C17·C18 · M7·M9 | IT-02 |
| AR-03 / VP-05 | 값 · 메서드 · 세션 이벤트 | `shared/acp/v2.ts` · `shared/session-events.ts` · `acp-port.ts` | 타입 | 비핵심 — 컴파일러가 잰다(IT-03) | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

**표 U1 — `adapters/common/acp-requests.test.ts`(신규)**. 해소·응답 비교는 `toStrictEqual`(없는 키 ≠ undefined 키). 입력 칸: ① 동작 넷(도구 · 좌표 없는 도구 · 계획 · 질문[하나·여러 개·선택지 없음]) 요청 → 동작 왕복 · ② 해소 여섯(allow · allow+세션 · allow+updatedInput · deny · deny+message+interrupt · deny+planFeedback) 응답 → 해소 왕복 · ③ 응답 없음 · cancelled · optionId 가 붙은 cancelled · 모르는 optionId · reject_always → deny · 해소 없음(위임 없음) → cancelled·cancel · ④ subject name 없는 요청의 allow_always → title 이 도구 이름 · ⑤ 계획 요청 + `updatedPermissions` → allow_once · 거부 선택지 없는 요청 + deny → cancelled · ⑥ 질문: `q<i>_other` 공백뿐 · 글이 아님(수) → 고른 값 · content null · 여러 개에 글 아닌 값 섞임 → 글만 · 선택지 없는 질문 왕복 · ⑦ 처리기 해석: switch_mode 인데 글 없음 → 도구 승인 · 글 있는데 kind execute → 도구 승인 · 글 아닌 내용 블록 섞임 → 글만 계획 · rawInput 없음 → `input` 키 없음 · title/description 없는 속성 → '' · enum 고르기 · providerRequest 모양이 틀림 → 좌표 없음 · ⑧ 요청기: 권한 메서드 없는 client → undefined · target 없음 → 보내지 않고 deny · form 없는 client 의 질문 → 보내지 않고 deny(수명 상태 그대로) · form 없는 client 의 도구 승인 → 묻는다 · client 거부 → deny · 수명 기계 거부(닫힌 채널) → deny. ⑨ 핵심 자리 밖 대체값(그래도 쓴다): toolCallId 없는 권한 요청 → `''` · subject name 없는 요청의 도구 이름 → title · title/description 없는 속성 → `''` · content null → 빈 답.

**표 U2 — `adapters/common/acp-lifecycle.test.ts`(더함)**: 세션을 정하기 전 요청 → 정해진 뒤 그 id 로 보낸다 · 닫힌 뒤 요청 → 거부 · 정하기 전에 닫힘 → 기다리던 요청 거부 · 채널 요청 → requires_action → 응답 뒤 running · 하위 세션 요청 → 상태 그대로 · 겹친 채널 요청 둘 → 둘 다 풀릴 때까지 requires_action.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 |
|---|---|---|
| `src/shared/acp/v2.ts` | 변경 | `AcpMethod` + `'elicitation/create'` · elicitation form 타입(요청 · 응답 · 스키마 · 속성 다섯 · 선택지 · 받은 값) · 머리말에 elicitation 읽은 날짜(부록 A) |
| `src/shared/session-events.ts` | 변경 | `session.permission` + elicitation 요청·응답 |
| `adapters/common/acp-port.ts` | 변경 | `AcpClientPort.requestPermission?` · `createElicitation?`(D-002) · 머리말 |
| `adapters/common/acp-requests.ts` | 신규 | 대응 네 함수 · 요청기(부록 A) |
| `adapters/common/acp-lifecycle.ts` | 변경 | `request`(부록 A) |
| `features/sessions/session-runtime.ts` | 변경 | 포트 어댑터 `requestApproval` 없음 · client 요청 메서드 · `answer`(부록 A) |
| `adapters/claude/adapter.ts` | 변경 | 요청기 · 하위 요청 세션 · `makeCanUseTool` 셋째 인자(도구 호출 id) · `onUserWait` 퇴역(부록 A) |
| `adapters/opencode/v1/{activity,approval,channel}.ts` | 변경 | `requestTarget` · `replyToApproval(…, approve)` · 요청기 · `waitsForUser` 퇴역(부록 A) |
| `app/scripts/ui-thread-rules.mjs` | 변경 | `ALLOWED.n.policy` 에 `scripts/policy/acp-user-requests-adr.test.ts`(0354 선례) |
| ADR-023 · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` | 신규·변경 | AT-02 — 문장은 구현자가 쓴다. `provider-runtime.md` 의 `makeCanUseTool` 행("단일 `requestApproval(action)` 콜백 소비")과 승인 wrapper 문단을 client 요청 메서드로 고친다 |

### 표 R — 이 handoff 가 바꾸는 기존 시험(구현자)

| 시험 | 시제품 실패 | 바꾸는 칸 |
|---|---|---|
| `claude/adapter.canusetool.test.ts` | 11 | `requestApproval` 호출 단언에 셋째 인자(도구 호출 id) |
| `claude/adapter.plan-mode.test.ts` · `adapter.plan-file.test.ts` · `adapter.plan-narrative.test.ts` · `adapter.executable-option.test.ts` | 6 · 6 · 2 · 2 | 어댑터에 `requestApproval` 대신 client 요청 메서드(또는 셋째 인자 단언) |
| `claude/adapter.acp-port.test.ts` | 6 | 승인 대기 사례 — `onUserWait` 대신 client 요청 메서드 · 대기 키 사례는 요청마다 따로 풀림으로 |
| `app/chat-turn/planMode.contract.test.ts` | 2 | 같음 |
| `opencode/v1/adapter.test.ts` · `channel.acp-port.test.ts` · `adapter.persistent.test.ts` | 8 · 3 · 3 | `requestApproval` 주입 → client 요청 메서드 |

### 부록 — 목록 A diff(기준 `2092413cf`)

§19 뒤 부록 A(생산 코드) · 부록 B(설계 턴 탐침 UT — 표 U1 의 출발점, 구현자가 다시 쓴다).

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

| 항목 | 내용 |
|---|---|
| producer → consumer | 하네스 승인 신호 → 어댑터(동작 → ACP 요청) → 처리기 client(요청 → 동작) → 요청기 → 창 → 해소 → 처리기(해소 → 응답) → 어댑터(응답 → 하네스 답) |
| 수명 | 요청은 채널마다 — 채널이 내려가면 늦은 요청은 cancelled. 수명 기계가 닫히면 기다리던 요청은 거부(deny) |
| 오류 | 묻지 못함 · 거부 · 오류 · 모르는 응답 = 허락 아님(D-004) |
| 성능 | 요청마다 객체 변환 둘 — 사용자 응답 대기에 비해 무시할 만하다 |
| 기존 결정 | 0347 D-012(원천만 옮긴다) · 0285/0293 자동 수락 · 0337 MCP 제외 · 0249 계획 파일 보정 · 0215 계획 서술 — 어댑터 안에서 그대로 |
| 리스크 | Claude 하위 요청이 작업 시작보다 먼저면 거부된다 — 실측 0, 경계 §13 |

## 13. 선언 경계

| 형태 | 처리 | 근거 |
|---|---|---|
| Claude 하위 요청의 작업(`task_id` = `agentID`)을 모름 | 묻지 않는다(거부) | ACP: 하위 요청은 소개된 하위 세션으로만 — 귀속을 지어내지 않는다. 설계 턴 실측에서 작업 시작이 늘 먼저(§8) |
| 처리기의 요청 세션 검증 | 하지 않는다 | 카드·broker 는 공급자 좌표로 하위를 가린다(지금 그대로). 세션별 표시는 H5 |
| 질문 답의 직접 입력이 여럿(여러 개 고르기) | `q<i>_other` 하나에 ", " 로 잇는다 | 카드는 직접 입력 칸이 하나다(`QuestionCard.tsx` `answerFor`) |
| OpenCode 질문의 `custom: false` | 지금처럼 보지 않는다(`q<i>_other` 를 둔다) | 지금 대응이 보지 않는다 — 바꾸면 카드가 바뀐다 |
| url 모드 · 요청 범위 elicitation | 옮기지 않는다 | design §9 · D-009 |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

> 판정 값은 `gate.mjs`가 낸다. 게이트는 사용자 PC에서 600초 안에 끝나야 한다. 전체 CI(`ci.yml`)는 이 예산 밖이다.

### 시간 분배

측정: 시제품 트리 `gate.mjs 0355 --label probe`(2026-12-15, 설계 턴 탐침 UT = 부록 B) — **459초 / 600초**. 그중 VP-09 64.7초는 아직 고치지 않은 기존 UT(표 R)의 대기 실패다 — 기준 트리에서 같은 파일들은 13초(6.1 + 7.0)에 통과한다. 구현 뒤 추정 약 **407초**.

| 작업 | pair 시험(실측) | 핵심 자리 × 항 변이 × oracle(실측) | 합 | 예산 |
|---|---|---|---|---|
| T1 — 공용 값·대응·수명 기계·처리기 | VP-08 2.4 · VP-04 5.6 · VP-05 6.6 | C1 1·3.4s · C2 4·13.7s · C3 3·10.1s · C5 1·3.5s · C6 16·54.6s · C7 5·17.2s · C8 7·24.1s · C9 8·20.7s · C10 4·10.3s · C11 7·17.8s · C12 12·30.8s · C13 5·17.7s · C14 5·17.3s · C15 6·15.6s · M1~M5 15.5s · M8 약 3s(C4) | 약 290s | 420s |
| T2 — 두 채널 · 전 경로 · 회귀 · 문서 | VP-06 3.4 · VP-09 64.7(구현 뒤 약 13) · VP-01 3.7 · VP-02 2.2 · VP-03 33.7 · VP-07 6.9 | C16 3·12.7s · C18 4·10.7s · M6·M7 6.2s · M9 약 3s(C17) | 약 95s(구현 뒤) | 180s |
| 전체 | 약 69s(구현 뒤) | 93 항 + 등록 9 · 약 315s | **약 407s(실측 459s − VP-09 실패분)** | **600s** |

- oracle 은 `--bail 1 --testTimeout 3000` — 변이 하나 약 2.5~3.5초(vitest 시작이 대부분). C4·C17 은 이번 라운드 항이 없어(속성 비교·호출 인자) 등록 변이 M8·M9 가 잰다.
- probe 생존 변이(탐침 UT 기준) 11 — 모두 표 U1·U2 의 입력 칸이 잡는다: C6 `197` 둘(⑥ 직접 입력이 공백뿐·글 아님) · C7 `215`(③ cancelled 에 optionId) · C8 `226`(② allow_once 해소에 updatedPermissions 없음 — `toStrictEqual`) · C9 `264` 둘·`268`(⑦ 글 없는 switch_mode · execute 의 글 · rawInput 없음) · C10 `303`(③ 해소 없음) · C12 `339`·`342`(⑤ 거부 선택지 없는 요청) · C14 `151`(U2 세션 전 요청). 동치 0.
- 걸러 낸 줄(핵심 자리 밖, UT ⑨ 가 그래도 쓴다): 대체값 `?? ''`(`:114·172·173·177`) · `content ?? {}`(`:192`) · 도구 이름 대체(`:223`).

### gate.json

`base` = `2092413cf`. 보호 시험 6(앞 handoff 정정 사본 7 은 각 handoff `gate.json` 이 대조) · pair 9 · 핵심 자리 18 · 등록 변이 9 · 작업 2(T1 420s · T2 180s). `gate.mjs 0355 --dry-run` 형식 오류 없음(시제품 트리 이번 라운드 변이 100). 기준 트리에서는 새 파일 `acp-requests.ts` 가 없어 C1 항 계산이 ENOENT 로 멈춘다 — 0353 C1 과 같은 한계다. 핵심 자리 좌표와 등록 변이 원문은 시제품(부록 A) 기준이다 — 구현이 줄·문구를 옮기면 검증자가 좌표·원문만 맞춘다.

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'requestApproval|requestPermission|createElicitation|acpUserRequest|acpUserResolution|acpUserAction|acpUserResponse|acpUserRequester|onUserWait|requestTarget|ACP_RESOLUTION_META|ACP_PROVIDER_REQUEST_META|PLAN_REVIEW_TOOL|lifecycle\.request|async request\(session|approve\?\.\(' app/src/agent app/src/shared -g '!*.test.*' -g '!*.testfixture.*'` | 66줄 · 운반 후보 40 · 목록 52 · 제외 4 · 미분류 0 · 목록만 0(정상) |

- 목록(시제품 좌표): `acp-requests.ts:1-400` · `acp-lifecycle.ts:140-162` · `acp-port.ts:55-80` · `opencode/v1/channel.ts:765-785` · `opencode/v1/approval.ts:16-50` · `opencode/v1/activity.ts:84-102` · `session-runtime.ts:36-58·1265-1330` · `claude/adapter.ts:205-345·630-640·878-895` · `app/chat-turn/send.ts:560·659`(프레임 위임 = 요청기, 그대로).
- 제외 4 — 지금 길 MockAdapter 와 배선 문서(D-007, H5 가 지운다): `claude/mock-scenarios.ts:691·692` · `claude/mock.ts:56` · `app/src/agent/AGENTS.md:34`.

### 19-C. 보호 시험 실패 확인

- 기준 트리(`2092413cf` 생산 파일 + 새 시험 사본)에서: ST-01 8/8 · IT-03 1/1 · IT-01 5/5 · IT-02 3/4(자동 수락·메서드 없는 client 사례는 지금 코드도 묻지 않는다) · AT-01 1/4(질문 카드 입력 — AC2. 나머지 셋은 결과 보존) · AT-02 3/3 red.
- 시제품에서: 여섯 모두 통과(ST-01 8 · IT-03 1 · IT-01 5 · IT-02 4 · AT-01 4 · AT-02 3 — AT-02 는 시제품 문서로).
- 고친 앞 시험 7(§19-D): 기준 트리 · 시제품 모두 통과(managed-mcp 는 메일 캐시 단언만 두 트리 같은 환경 실패).

### 19-D. S-12 — 앞 handoff 보호 시험 정정(이 설계 커밋, 원본·사본 함께)

| 사본 | 바꾼 칸 | 기준 트리 · 시제품 |
|---|---|---|
| 0345 `src/shared/acp/v2.contract.test.ts` | `same<AcpMethod, …>` → `same<Exclude<AcpMethod, 'elicitation/create'>, …>` | 통과 · 통과 |
| 0345 `src/shared/session-events.contract.test.ts` | `session.permission` 핀 → `Extract<…, 권한 요청·응답>` | 통과 · 통과 |
| 0343 `claude/adapter.sdk-hooks.test.ts` | "승인 콜백이 있으면 canUseTool" 사례에 `requestPermission` 가진 client 를 함께 준다 | 통과 · 통과 |
| 0347 `scripts/e2e/claude-acp-port.cli.integration.test.ts` | `open()` 의 client 에 시험 결정을 답하는 `requestPermission`·`createElicitation`(`userAnswers`) | 통과 · 통과 |
| 0348 `scripts/e2e/opencode-acp-port.cli.integration.test.ts` | 같음(기본 결정 allow) | 통과 · 통과 |
| 0351 `scripts/e2e/opencode-acp-content.cli.integration.test.ts` | 같음 | 통과 · 통과 |
| 0339 `scripts/e2e/managed-mcp.cli.integration.test.ts` | 승인 주입 다섯 자리를 `approvalPorts(…)`(승인 콜백 + client)로 | 승인 단언까지 통과 · 메일 캐시 `cacheAsOf` 단언은 이 PC 의 SQLite 기준선으로 두 트리 모두 실패(정정 전 사본도 같다) — 게이트 pair 밖, CI 가 본다 |

### 19-E. 문서 회귀(VP-07 · 0354 ΔV1 방식)

| 고치는 문서(§11) | 그 문서를 읽는 보호 시험(사본) |
|---|---|
| `docs/decisions/README.md` · `docs/INDEX.md` | 0343 `legacy-hook-contract` · 0345 `session-protocol-docs` · 0346 `session-publisher-adr` · 0347 `acp-agent-port-adr` · 0350 `acp-session-processor-adr` · 0351 `acp-content-adr` · 0352 `acp-config-adr` · 0353 `acp-prompt-adr` · 0354 `acp-insertion-adr` |
| `docs/arch/backend/provider-runtime.md` | 0345 · 0347 · 0348 `opencode-acp-port-docs` · 0350 · 0351 · 0352 · 0353 · 0354 |
| (제품 이름) | 정책 `product-identity` |

### 19-G. 그 밖의 gate

- 하위 가이드: `app/AGENTS.md` §better-sqlite3 ABI — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `check-test-budgets` · `check-doc-inventory --check` · CI 는 GitHub Actions.
- 이 PC 환경 기준선: `native-cursor.test.ts`·`file-database.test.ts` · `managed-mcp.cli.integration.test.ts`(메일 캐시) 는 SQLite 네이티브 ABI 로 기준 트리에서도 실패한다 — 변경 무관.
- 사람 실기: 없음.

## READY self-review

- Decision Ledger ↔ AC 충돌 0(§3 갱신 메모) · 모든 NEW·CHANGED 노드에 REQUIRED pair · 변경 경로가 닿는 앞 노드에 REGRESSION pair(VP-03·VP-05·VP-07·VP-09).
- 보호 시험 6 원본 · 사본 위치 실패 확인(§19-C) · 시제품 통과 · 앞 시험 정정 7 은 두 트리 통과(§19-D).
- `gate.json` dry-run 형식 오류 0 · 시간 분배 약 407초 ≤ 600초(§19 시간 분배) · §10 census 미분류 0(§19-B).
- 설계 커밋은 구현 산출(생산 코드 · 새 사본 · 문서)을 담지 않는다 — 앞 handoff 보호 시험 원본·사본 정정만 함께 간다(S-12).

## [구현자 기입] 구현 보고 (r1)

### 구현 보고

- **보호 시험 복사 확인**: `gate.json` `protectedTests` 6개 원본을 사본 위치에 바이트 동일하게 복사(`gate.mjs` 6/6 동일 확인).
- **T1 (공용 값 · 포트 · 대응 · 수명 기계 · 처리기)**:
  - `app/src/shared/acp/v2.ts` — `AcpMethod`에 `'elicitation/create'` 추가, elicitation form 모드·세션 범위 타입 및 머리말 읽은 날짜(`2026-12-15`) 갱신.
  - `app/src/shared/session-events.ts` — `session.permission`에 `AcpCreateElicitationRequest | AcpCreateElicitationResponse` 추가.
  - `app/src/agent/adapters/common/acp-port.ts` — `AcpClientPort`에 `requestPermission?`·`createElicitation?` 메서드 및 머리말 갱신.
  - `app/src/agent/adapters/common/acp-requests.ts`(신규) — `acpUserRequest`·`acpUserResolution`·`acpUserAction`·`acpUserResponse`·`acpUserRequester` 구현(부록 A 그대로).
  - `app/src/agent/adapters/common/acp-lifecycle.ts` — `request(session, send)` 추가(세션 확정 대기 · 채널 세션 요청 동안 `requires_action` · 하위 세션 상태 불변 · 닫힘 시 `-32800` 거부).
  - `app/src/agent/features/sessions/session-runtime.ts` — `wrapRequest`에서 포트 어댑터(`acpPrompt`)의 `requestApproval`을 제거하고 `acpClient.requestPermission`·`createElicitation`을 프레임 승인 위임(`delegate.requestApproval`)으로 연결(내려간 채널·취소·위임 없음/예외 시 `cancelled`/`cancel`).
  - UT: `app/src/agent/adapters/common/acp-requests.test.ts`(신규, 표 U1 ①~⑨ · `toStrictEqual`), `app/src/agent/adapters/common/acp-lifecycle.test.ts`(표 U2 추가).
- **T2 (두 어댑터 채널 · 표 R 기존 시험 · 문서)**:
  - `app/src/agent/adapters/claude/adapter.ts` — `makeCanUseTool` 셋째 인자(`toolCallId`) 추가·`onUserWait` 퇴역, `openChannel`에서 `acpUserRequester`로 main/하위(`subagent:<Agent 도구 id>`) 요청 배선.
  - `app/src/agent/adapters/opencode/v1/{activity,approval,channel}.ts` — `OpenCodeActivityMapper.requestTarget`, `replyToApproval(..., approve)`, `openCodeChannel`의 `acpUserRequester` 배선·`waitsForUser` 퇴역.
  - `app/scripts/ui-thread-rules.mjs` — `ALLOWED.n.policy`에 `scripts/policy/acp-user-requests-adr.test.ts` 등록.
  - 문서: `docs/decisions/023-acp-user-requests.md`(신규), `docs/decisions/README.md`, `docs/INDEX.md`, `docs/arch/backend/provider-runtime.md` 갱신.
  - 표 R 기존 시험(10파일) 및 보조 `app/src/agent/adapters/common/acp-requests.testfixture.ts`(신규): `adapter.canusetool.test.ts` 셋째 인자 단언, 나머지 9파일을 `acpApprovalClient` 기반으로 전환(`adapter.plan-file.test.ts`·`adapter.plan-narrative.test.ts`는 스트림이 닫힌 뒤 `canUseTool`을 부르던 흉내 이터레이터를 호출 완료까지 유지, `adapter.plan-mode.test.ts`는 하위 요청 전 `task_started` 방출, `opencode/v1/adapter.test.ts`는 질문 텍스트 기준 분기).
- **추가·수정 테스트 소스 규칙 점검**: `acp-requests.test.ts`·`acp-requests.testfixture.ts`·표 R 10파일 모두 타이머/실-git/네이티브 DB 미사용, unit 풀·시간 예산·호스트 격리 규칙 위반 0(`check-test-budgets.mjs`·`check-ui-thread.mjs` 통과).

### 게이트 결과

- **전체 게이트**: [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** · 경과 **249s / 600s** · 보호 시험 **6/6 동일** · pair **9/9 통과** · 변이 **100/100 red** (green 0 · SKIP 0) · 찾은 것 0.
- **pair별**: VP-08 38 passed · VP-09 229 passed · VP-05 6 passed · VP-06 9 passed · VP-04 158 passed · VP-01 4 passed · VP-02 3 passed · VP-03 7 passed / 5 skipped(실제 CLI 미설치 환경) · VP-07 78 passed.
- **정적·위생 게이트**: `npm run lint` 0 error · `npm run typecheck`(node/web/test) 통과 · `check-ui-thread.mjs` OK · `check-test-budgets.mjs` OK · `check-doc-inventory.mjs --check` OK · `check-product-naming.mjs` OK · `check-migrations-appendonly.mjs` OK. 전체 `ci.yml`은 push 뒤 GitHub Actions에서 확인한다.

### 설계 대비 차이

- 해당 없음 — 생산 코드는 부록 A diff를 그대로 적용했고 `v2.ts` 머리말 읽은 날짜(§11)만 보강했다.

### Product/UX 파생 검토

- 사용자 대면 문자열·카드 UI·broker 변경 없음(기존 허용/세션 동안 허용/거부·승인/거부 라벨과 카드 구조 그대로 유지, 질문 카드의 미사용 `input` 키만 D-008대로 제거).
- 실패 경로 전부 Part I 상태표에 대응: 내려간 채널의 늦은 요청·이미 취소된 요청·위임 없음/예외 → 위임 미호출 + `cancelled`/`cancel`(카드 미생성, 거부 귀결), 모르는 Claude 하위 작업·form 미지원 client 질문 → 요청 미전송 + `deny`(채널 상태 불변), `lifecycle` 닫힘 → `-32800` 거부 → `deny`.
- 저장소 이중 쓰기·새 캐시·늦은 응답에 의한 화면 되돌림 없음.

### 발견

- 해당 없음 — PLAN_GAP 및 범위 밖 신규 결함 없음.

### r1.1 보완 (CI 실패 수정)

- **구현 보고**: Windows CI(`49465829795`)에서 실패한 기존 시험 2건(`app/src/agent/app/work-profile.integration.test.ts` · `app/src/agent/app/work-profile.runtime.test.ts` — `ClaudeAdapter`에 구 `requestApproval`을 직접 넘겨 `canUseTool`이 미주입된 사례)을 `acpApprovalClient`와 바인딩된 `sessionId`로 전환하고, `work-profile.integration.test.ts`의 `live.close()`를 `canUseTool` 호출 뒤 `finally`로 이동했다. 보호 시험·생산 코드 변경 없음.
- **게이트 결과**: 두 시험 4/4 통과 · `eslint` 0 error · `typecheck:test` · `check-ui-thread` · `check-test-budgets` 통과. 생산 코드·게이트 대상 파일 변경 없음(`evidence/gate/r1.md` PASS 유효).
- **설계 대비 차이**: 해당 없음.
- **Product/UX 파생 검토**: 해당 없음(시험 수정만).
- **발견**: 해당 없음.

## [검증자 기입] 파생 이슈

| ID | 이슈 | 처리 | 상태 |
|---|---|---|---|
| D1 | root 실행 게이트의 VP-03 1 failed(0351 하위 에이전트 장면 180 s 시간 초과) | 불필요(환경 — root 의 `--dangerously-skip-permissions` 거부 · 기준 트리 같은 실패 · 비-root 게이트 PASS) — [verify 1](verify.md) | CLOSED |
| D2 | `gate.json` C14 `cite` 노드 표기 `SD-02`(registry 는 `MD-02`) | 불필요(근거 — D-006·내용 일치, 판정 영향 없음) — [verify 1](verify.md) | CLOSED |

## 부록 A — 목록 A diff(기준 `2092413cf`, 시제품 생산 코드)

```diff
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index af02f2f25..f91fd3d9a 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -96,13 +96,14 @@ import { claudeErrorClassifier, errorEvent } from './error-classifier'
 import { resolveClaudeExecutable, resolveClaudeExecutableIdentity } from './executable'
 import { ClaudeInputReceipts } from './input-receipts'
 import { ClaudeAcpSignals } from './acp-signals'
-import { createAcpContent } from '../common/acp-content'
+import { acpChildSession, createAcpContent } from '../common/acp-content'
 import { ACP_CONFIG_DEFAULT, createAcpConfig } from '../common/acp-config'
 import type { EffortLevel } from '../../../shared/ipc'
 
 // effort 설정 옵션의 선택지 — SDK `applyFlagSettings({ effortLevel })` 가 받는 값(`shared/ipc.ts` EffortLevel).
 const EFFORT_LEVELS: readonly EffortLevel[] = ['low', 'medium', 'high', 'xhigh', 'max']
 import { createAcpLifecycle } from '../common/acp-lifecycle'
+import { acpUserRequester } from '../common/acp-requests'
 import {
   ACP_INTERNAL_ERROR,
   ACP_REQUEST_CANCELLED,
@@ -203,12 +204,14 @@ interface CanUseToolOptions {
   // readOnlyHint가 true가 아닌 runtime MCP 도구의 완전한 SDK 이름 집합. 미주입이면
   // 기존 위험 도구 정책만 적용한다.
   runtimeApprovalToolNames?: ReadonlySet<string>
-  // main 승인이 사용자 응답을 기다리기 시작·끝낼 때(ACP requires_action, 0347). 하위 에이전트 요청은 부르지 않는다.
-  onUserWait?: (key: string, waiting: boolean) => void
 }
 
 export function makeCanUseTool(
-  requestApproval?: (action: PermissionAction, signal?: AbortSignal) => Promise<ApprovalResolution>,
+  requestApproval?: (
+    action: PermissionAction,
+    signal?: AbortSignal,
+    toolCallId?: string
+  ) => Promise<ApprovalResolution>,
   opts: CanUseToolOptions = {}
 ): CanUseTool {
   type CanUseToolArgs = Parameters<CanUseTool>
@@ -247,19 +250,9 @@ export function makeCanUseTool(
         isRiskyTool(toolName) ||
         opts.runtimeApprovalToolNames?.has(toolName) === true)
     const childRequest = options?.agentID !== undefined
-    const waitKey = options?.requestId ?? options?.toolUseID ?? randomUUID()
-    const ask = async (
-      action: PermissionAction,
-      waitSignal?: AbortSignal
-    ): Promise<ApprovalResolution> => {
-      if (childRequest || !opts.onUserWait) return requestApproval!(action, waitSignal)
-      opts.onUserWait(waitKey, true)
-      try {
-        return await requestApproval!(action, waitSignal)
-      } finally {
-        opts.onUserWait(waitKey, false)
-      }
-    }
+    // 요청이 속한 세션과 requires_action 은 요청기(처리기 client 로 가는 ACP 요청)가 정한다(ADR-023).
+    const ask = (action: PermissionAction, waitSignal?: AbortSignal): Promise<ApprovalResolution> =>
+      requestApproval!(action, waitSignal, options?.toolUseID)
     // 첫 await 전에 원래 main 턴 소유권을 잡는다. await 뒤 최신 턴 getter를 다시 읽지 않는다.
     const mainSignal = needsApproval && !childRequest ? opts.getMainApprovalSignal?.() : undefined
     const approvalSignal = mainSignal
@@ -562,7 +555,6 @@ export class ClaudeAdapter implements SessionAdapter {
       signal,
       extensions,
       env,
-      requestApproval,
       permissionMode,
       model,
       effort,
@@ -637,6 +629,14 @@ export class ClaudeAdapter implements SessionAdapter {
     const receipts = new ClaudeInputReceipts()
     // ACP v2 에이전트 포트(0347) — 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
     const lifecycle = createAcpLifecycle(req.acpClient, sessionId ?? '')
+    // 사용자 응답 요청(ADR-023) — main 요청은 채널 세션, 하위 에이전트 요청은 그 작업(task_id = agentID)을 띄운
+    // Agent 도구의 하위 세션이다. 그 작업을 아직 모르면 요청을 낼 세션이 없다 — 허락이 아니다.
+    const approve = acpUserRequester(req.acpClient, lifecycle, (action, toolCallId) => {
+      const agentId = action.providerRequest?.agentId
+      if (agentId === undefined) return { toolCallId }
+      const parent = ctx.taskToolUseById?.get(agentId)
+      return parent ? { sessionId: acpChildSession(parent), toolCallId } : undefined
+    })
     const acpSignals = new ClaudeAcpSignals()
     const acpContent = createAcpContent()
     // 설정 옵션(ADR-020) — 모델·권한 모드·effort. 적용은 SDK 라이브 setter 다(채널을 다시 띄우지 않는다).
@@ -881,9 +881,9 @@ export class ClaudeAdapter implements SessionAdapter {
           // canUseTool — AskUserQuestion·ExitPlanMode·위험 도구를 requestApproval 로 게이트하고
           // 안전 도구는 allow passthrough. 콜백 미주입(opencode 등) 시 옵션 자체를 생략해 현행
           // 자동 통과 동작을 유지한다.
-          ...(requestApproval
+          ...(approve
             ? {
-                canUseTool: makeCanUseTool(requestApproval, {
+                canUseTool: makeCanUseTool(approve, {
                   getMainApprovalSignal: req.getMainApprovalSignal,
                   providerGeneration: backgroundMapper.generation,
                   runtimeApprovalToolNames: runtimeToolApprovalNames,
@@ -892,10 +892,6 @@ export class ClaudeAdapter implements SessionAdapter {
                   // 입력에 싣지 않는 모델에서 우측 패널이 다시 빈다.
                   getPlanNarrative: () => ctx.lastAssistantText,
                   getPlanFiles,
-                  onUserWait: (key, waiting) =>
-                    lifecycle.apply(
-                      waiting ? { kind: 'blocked', key } : { kind: 'unblocked', key }
-                    ),
                   ...(isSubagentBlocked ? { isSubagentBlocked } : {})
                 })
               }
diff --git a/app/src/agent/adapters/common/acp-lifecycle.ts b/app/src/agent/adapters/common/acp-lifecycle.ts
index 15288cc7e..43e5fdf3e 100644
--- a/app/src/agent/adapters/common/acp-lifecycle.ts
+++ b/app/src/agent/adapters/common/acp-lifecycle.ts
@@ -34,6 +34,11 @@ export interface AcpLifecycle {
   inserted(messageId: string): Promise<AcpPromptResponse>
   /** cancel 요청 — 진행 중인 foreground 의 다음 끝을 cancelled 로 보고한다. idle 이면 아무것도 하지 않는다. */
   cancelRequested(): void
+  /**
+   * 사용자 응답 요청을 낸다(ADR-023) — `session` 이 없으면 채널 세션이다. 세션을 정하기 전이면 정해질 때까지
+   * 기다린다. 채널 세션의 요청이 나가 있는 동안 requires_action 이고, 하위 세션의 요청은 상태를 바꾸지 않는다.
+   */
+  request<T>(session: string | undefined, send: (sessionId: string) => Promise<T>): Promise<T>
   /** 채널이 닫힌다. 뒤 신호는 버린다. */
   close(): void
 }
@@ -53,6 +58,8 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
   const seen = new Set<string>()
   const waiters = new Map<string, Waiter[]>()
   const held: { update: OoAcpSessionUpdate; session?: string }[] = []
+  const binding: { resolve(sessionId: string): void; reject(error: unknown): void }[] = []
+  let requests = 0
 
   const send = (update: OoAcpSessionUpdate, session?: string): void => {
     if (!bound) {
@@ -85,7 +92,7 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
     send(update)
   }
 
-  return {
+  const machine: AcpLifecycle = {
     get state() {
       return state
     },
@@ -93,6 +100,7 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
       if (!id) return
       bound = id
       for (const { update, session } of held.splice(0)) send(update, session)
+      for (const waiter of binding.splice(0)) waiter.resolve(id)
     },
     apply(signal) {
       if (closed) return
@@ -137,12 +145,28 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
     cancelRequested() {
       cancelling = state !== 'idle'
     },
+    async request(session, sendRequest) {
+      if (closed) throw notInserted()
+      const channel =
+        bound || (await new Promise<string>((resolve, reject) => binding.push({ resolve, reject })))
+      const sessionId = session ?? channel
+      if (sessionId !== channel) return sendRequest(sessionId)
+      const key = `request:${++requests}`
+      machine.apply({ kind: 'blocked', key })
+      try {
+        return await sendRequest(sessionId)
+      } finally {
+        machine.apply({ kind: 'unblocked', key })
+      }
+    },
     close() {
       end('cancelled')
       closed = true
       held.length = 0
+      for (const waiter of binding.splice(0)) waiter.reject(notInserted())
       for (const waiter of [...waiters.values()].flat()) waiter.reject(notInserted())
       waiters.clear()
     }
   }
+  return machine
 }
diff --git a/app/src/agent/adapters/common/acp-port.ts b/app/src/agent/adapters/common/acp-port.ts
index c4414161e..e54b8f229 100644
--- a/app/src/agent/adapters/common/acp-port.ts
+++ b/app/src/agent/adapters/common/acp-port.ts
@@ -1,15 +1,19 @@
 // ACP v2 에이전트 포트 — 어댑터 채널이 하네스 입출력을 ACP v2 agent 로 맡는 계약(ADR-017).
 //
-// 포트 메서드 묶음: agent 쪽은 `prompt`·`cancel`, client 쪽은 `update`다. 내용 갱신(메시지·생각·도구 호출·
-// 하위 세션·사용량·압축·알림)과 Orcinus orca 확장 종류도 `update` 로 낸다(ADR-019). 승인 요청·설정 옵션은
-// 후속 handoff 가 이 계약에 더한다. 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP v2 원문)·`agent/adapters/common/acp-extensions.ts` 를 따른다.
+// 포트 메서드 묶음: agent 쪽은 `prompt`·`cancel`·`setConfigOption`, client 쪽은 `update`·`extension`·
+// `requestPermission`·`createElicitation` 이다. 내용 갱신(메시지·생각·도구 호출·하위 세션·사용량·압축·알림)과
+// Orcinus orca 확장 종류는 `update`·`extension` 으로 낸다(ADR-019). 사용자 응답 요청은 ADR-023 이다. 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP v2 원문)·`agent/adapters/common/acp-extensions.ts` 를 따른다.
 
 import type {
   AcpCancelSessionNotification,
   AcpContentBlock,
+  AcpCreateElicitationRequest,
+  AcpCreateElicitationResponse,
   AcpError,
   AcpPromptRequest,
   AcpPromptResponse,
+  AcpRequestPermissionRequest,
+  AcpRequestPermissionResponse,
   AcpSetSessionConfigOptionRequest,
   AcpSetSessionConfigOptionResponse,
   AcpStopReason
@@ -56,6 +60,22 @@ export interface AcpClientPort {
   update(notification: AcpUpdateSessionNotification): void
   /** Orcinus orca 확장 종류의 갱신(ADR-019). 받지 않는 client 는 두지 않는다 — ACP 는 모르는 알림을 무시한다. */
   extension?(notification: OoAcpExtensionNotification): void
+  /**
+   * `session/request_permission` — 사용자에게 허락을 묻는다(ADR-023). `signal` 은 그 요청의 `$/cancel_request` 다 — 풀리면
+   * `cancelled` 로 답한다. 이 메서드가 없는 client 에게는 묻지 않는다 — 묻지 못한 요청은 허락이 아니다.
+   */
+  requestPermission?(
+    request: AcpRequestPermissionRequest,
+    signal?: AbortSignal
+  ): Promise<AcpRequestPermissionResponse>
+  /**
+   * `elicitation/create`(form · 세션 범위) — 사용자 입력을 묻는다(ADR-023). `signal` 이 풀리면 `cancel` 로 답한다. 이 메서드가
+   * 없는 client 는 form 을 알리지 않은 것이다 — 묻지 않는다.
+   */
+  createElicitation?(
+    request: AcpCreateElicitationRequest,
+    signal?: AbortSignal
+  ): Promise<AcpCreateElicitationResponse>
 }
 
 /** 포트가 거부한 요청. `error` 는 JSON-RPC 오류 객체다. 같은 프로세스의 포트라 원 오류를 `cause` 로 싣는다. */
diff --git a/app/src/agent/adapters/common/acp-requests.ts b/app/src/agent/adapters/common/acp-requests.ts
new file mode 100644
index 000000000..bcee69334
--- /dev/null
+++ b/app/src/agent/adapters/common/acp-requests.ts
@@ -0,0 +1,385 @@
+// 사용자 응답 요청 ↔ ACP v2(ADR-023). 도구 승인·계획 검토는 `session/request_permission`, 질문은 `elicitation/create`
+// (form) 다. 에이전트 쪽(어댑터)은 승인 동작을 요청으로 내고(`acpUserRequest`) 응답을 해소로 읽는다(`acpUserResolution`).
+// client 쪽(처리기)은 요청을 승인 동작으로 읽고(`acpUserAction`) 해소를 응답으로 낸다(`acpUserResponse`). 넷은 서로의
+// 역이다 — ACP 필드가 없는 값만 `_meta` 에 싣는다(요청: 공급자 좌표 · 응답: 해소의 남은 필드).
+
+import type {
+  AcpCreateElicitationRequest,
+  AcpCreateElicitationResponse,
+  AcpElicitationContentValue,
+  AcpElicitationPropertySchema,
+  AcpEnumOption,
+  AcpPermissionOption,
+  AcpPermissionOptionKind,
+  AcpRequestPermissionRequest,
+  AcpRequestPermissionResponse
+} from '../../../shared/acp/v2'
+import type {
+  ApprovalResolution,
+  AskQuestion,
+  PermissionAction,
+  PlanFeedback,
+  ProviderApprovalRequest
+} from '../../../shared/ipc'
+import { isRecord } from '../../../shared/obj'
+import { acpToolKind } from './acp-content'
+import type { AcpClientPort } from './acp-port'
+import type { AcpLifecycle } from './acp-lifecycle'
+
+/** 요청 `_meta` — 공급자가 준 요청 좌표(`ProviderApprovalRequest`). */
+export const ACP_PROVIDER_REQUEST_META = 'com.orcinus-orca/providerRequest'
+/** 응답 `_meta` — ACP 필드가 없는 해소 값(`message`·`interrupt`·`planFeedback`·`updatedInput`). */
+export const ACP_RESOLUTION_META = 'com.orcinus-orca/resolution'
+/** 계획 검토 요청의 도구 이름. */
+export const PLAN_REVIEW_TOOL = 'ExitPlanMode'
+
+export type AcpUserRequest =
+  | { method: 'session/request_permission'; params: AcpRequestPermissionRequest }
+  | { method: 'elicitation/create'; params: AcpCreateElicitationRequest }
+export type AcpUserResponse = AcpRequestPermissionResponse | AcpCreateElicitationResponse
+
+const option = (kind: AcpPermissionOptionKind, name: string): AcpPermissionOption => ({
+  optionId: kind,
+  name,
+  kind
+})
+const TOOL_OPTIONS: [AcpPermissionOption, ...AcpPermissionOption[]] = [
+  option('allow_once', '허용'),
+  option('allow_always', '세션 동안 허용'),
+  option('reject_once', '거부')
+]
+const PLAN_OPTIONS: [AcpPermissionOption, ...AcpPermissionOption[]] = [
+  option('allow_once', '승인'),
+  option('reject_once', '거부')
+]
+
+const providerMeta = (action: PermissionAction): { _meta?: Record<string, unknown> } =>
+  action.providerRequest ? { _meta: { [ACP_PROVIDER_REQUEST_META]: action.providerRequest } } : {}
+
+const otherKey = (index: number): string => `q${index}_other`
+
+function questionProperty(question: AskQuestion): AcpElicitationPropertySchema {
+  const base = { title: question.header, description: question.question }
+  const choices = question.options.map((item): AcpEnumOption => ({
+    const: item.label,
+    title: item.label,
+    description: item.description
+  }))
+  if (choices.length === 0) return { type: 'string', ...base }
+  const [first, ...rest] = choices
+  return question.multiSelect
+    ? { type: 'array', ...base, items: { anyOf: [first!, ...rest] } }
+    : { type: 'string', ...base, oneOf: [first!, ...rest] }
+}
+
+/**
+ * 승인 동작 → ACP 요청(에이전트 쪽). `sessionId` 는 요청이 속한 세션(채널 또는 하위 세션), `toolCallId` 는 그 요청을
+ * 낸 도구 호출(그 세션 내용 갱신의 id)이다.
+ */
+export function acpUserRequest(
+  action: PermissionAction,
+  target: { sessionId: string; toolCallId?: string }
+): AcpUserRequest {
+  const { sessionId, toolCallId } = target
+  if (action.kind === 'ask_question') {
+    const properties: Record<string, AcpElicitationPropertySchema> = {}
+    action.request.questions.forEach((question, index) => {
+      properties[`q${index}`] = questionProperty(question)
+      if (question.options.length > 0) properties[otherKey(index)] = { type: 'string' }
+    })
+    properties.response = { type: 'string' }
+    return {
+      method: 'elicitation/create',
+      params: {
+        sessionId,
+        mode: 'form',
+        message: action.request.questions.map((question) => question.question).join('\n'),
+        requestedSchema: { type: 'object', properties },
+        ...(toolCallId !== undefined ? { toolCallId } : {}),
+        ...providerMeta(action)
+      }
+    }
+  }
+  const toolName = action.kind === 'plan_review' ? PLAN_REVIEW_TOOL : action.toolName
+  const input = action.input
+  return {
+    method: 'session/request_permission',
+    params: {
+      sessionId,
+      title: toolName,
+      options: action.kind === 'plan_review' ? PLAN_OPTIONS : TOOL_OPTIONS,
+      subject: {
+        type: 'tool_call',
+        toolCall: {
+          toolCallId: toolCallId ?? '',
+          title: toolName,
+          name: toolName,
+          kind: acpToolKind(toolName),
+          status: 'pending',
+          ...(action.kind === 'plan_review'
+            ? {
+                content: [
+                  {
+                    type: 'content' as const,
+                    content: { type: 'text' as const, text: action.request.plan }
+                  }
+                ]
+              }
+            : {}),
+          ...(input !== undefined ? { rawInput: input } : {})
+        }
+      },
+      ...providerMeta(action)
+    }
+  }
+}
+
+function resolutionMeta(meta: unknown): Record<string, unknown> {
+  const value = isRecord(meta) ? meta[ACP_RESOLUTION_META] : undefined
+  return isRecord(value) ? value : {}
+}
+
+function denial(meta: unknown): ApprovalResolution {
+  const extra = resolutionMeta(meta)
+  return {
+    behavior: 'deny',
+    ...(typeof extra.message === 'string' ? { message: extra.message } : {}),
+    ...(extra.interrupt === true ? { interrupt: true } : {}),
+    ...(isRecord(extra.planFeedback)
+      ? { planFeedback: extra.planFeedback as unknown as PlanFeedback }
+      : {})
+  }
+}
+
+function questionsOf(request: AcpCreateElicitationRequest): AskQuestion[] {
+  const properties = request.requestedSchema.properties
+  const questions: AskQuestion[] = []
+  for (let index = 0; properties[`q${index}`] !== undefined; index++) {
+    const property = properties[`q${index}`]!
+    const choices: AcpEnumOption[] =
+      property.type === 'array'
+        ? 'anyOf' in property.items && property.items.anyOf
+          ? property.items.anyOf
+          : ((property.items as { enum?: string[] }).enum ?? []).map((value) => ({
+              const: value,
+              title: value
+            }))
+        : property.type === 'string'
+          ? (property.oneOf ??
+            (property.enum ?? []).map((value) => ({ const: value, title: value })))
+          : []
+    questions.push({
+      header: property.title ?? '',
+      question: property.description ?? '',
+      multiSelect: property.type === 'array',
+      options: choices.map((choice) => ({
+        label: choice.const,
+        description: choice.description ?? ''
+      }))
+    })
+  }
+  return questions
+}
+
+/** ACP 응답 → 해소(에이전트 쪽). 답이 없거나 · 닫음 · 모르는 값은 허락이 아니다. */
+export function acpUserResolution(
+  request: AcpUserRequest,
+  response: AcpUserResponse | undefined
+): ApprovalResolution {
+  if (request.method === 'elicitation/create') {
+    const answer = response as AcpCreateElicitationResponse | undefined
+    if (answer?.action !== 'accept') return denial(answer?._meta)
+    const content = answer.content ?? {}
+    const answers: Record<string, string | string[]> = {}
+    questionsOf(request.params).forEach((question, index) => {
+      const picked = content[`q${index}`]
+      const other = content[otherKey(index)]
+      const typed = typeof other === 'string' && other.trim() !== '' ? other : undefined
+      if (question.multiSelect) {
+        const values = [
+          ...(Array.isArray(picked) ? picked.filter((value) => typeof value === 'string') : []),
+          ...(typed !== undefined ? [typed] : [])
+        ]
+        if (values.length > 0) answers[question.question] = values
+      } else if (typed !== undefined) answers[question.question] = typed
+      else if (typeof picked === 'string') answers[question.question] = picked
+    })
+    const reply = content.response
+    return {
+      behavior: 'allow',
+      updatedInput: { answers, ...(typeof reply === 'string' ? { response: reply } : {}) }
+    }
+  }
+  const outcome = (response as AcpRequestPermissionResponse | undefined)?.outcome
+  const chosen =
+    outcome?.outcome === 'selected'
+      ? request.params.options.find((item) => item.optionId === outcome.optionId)
+      : undefined
+  if (chosen?.kind !== 'allow_once' && chosen?.kind !== 'allow_always')
+    return denial(response?._meta)
+  const extra = resolutionMeta(response?._meta)
+  const subject = request.params.subject
+  const toolName =
+    (subject?.type === 'tool_call' ? subject.toolCall.name : undefined) ?? request.params.title
+  return {
+    behavior: 'allow',
+    ...('updatedInput' in extra ? { updatedInput: extra.updatedInput } : {}),
+    ...(chosen.kind === 'allow_always'
+      ? { updatedPermissions: [{ toolName, scope: 'session' as const }] }
+      : {})
+  }
+}
+
+function providerRequestOf(meta: unknown): ProviderApprovalRequest | undefined {
+  const value = isRecord(meta) ? meta[ACP_PROVIDER_REQUEST_META] : undefined
+  if (
+    !isRecord(value) ||
+    typeof value.requestId !== 'string' ||
+    typeof value.toolUseId !== 'string'
+  )
+    return undefined
+  return {
+    requestId: value.requestId,
+    toolUseId: value.toolUseId,
+    ...(typeof value.agentId === 'string' ? { agentId: value.agentId } : {}),
+    ...(typeof value.generation === 'string' ? { generation: value.generation } : {})
+  }
+}
+
+/** ACP 요청 → 승인 동작(client 쪽). 도구 종류가 `switch_mode` 이고 계획 글이 있으면 계획 검토다. */
+export function acpUserAction(request: AcpUserRequest): PermissionAction {
+  const providerRequest = providerRequestOf(request.params._meta)
+  const coordinates = providerRequest ? { providerRequest } : {}
+  if (request.method === 'elicitation/create')
+    return {
+      kind: 'ask_question',
+      request: { requestId: '', questions: questionsOf(request.params) },
+      ...coordinates
+    }
+  const subject = request.params.subject
+  const toolCall = subject?.type === 'tool_call' ? subject.toolCall : undefined
+  const plan = (toolCall?.content ?? []).flatMap((item) =>
+    item.type === 'content' && item.content.type === 'text' ? [item.content.text] : []
+  )
+  if (toolCall?.kind === 'switch_mode' && plan.length > 0)
+    return {
+      kind: 'plan_review',
+      request: { requestId: '', plan: plan.join('\n') },
+      ...(toolCall.rawInput !== undefined ? { input: toolCall.rawInput } : {}),
+      ...coordinates
+    }
+  return {
+    kind: 'tool_approval',
+    toolName: toolCall?.name ?? request.params.title,
+    input: toolCall?.rawInput,
+    ...coordinates
+  }
+}
+
+function resolutionFields(resolution: ApprovalResolution): Record<string, unknown> {
+  if (resolution.behavior === 'allow')
+    return 'updatedInput' in resolution && resolution.updatedInput !== undefined
+      ? { updatedInput: resolution.updatedInput }
+      : {}
+  return {
+    ...(resolution.message !== undefined ? { message: resolution.message } : {}),
+    ...(resolution.interrupt ? { interrupt: true } : {}),
+    ...(resolution.planFeedback !== undefined ? { planFeedback: resolution.planFeedback } : {})
+  }
+}
+
+const withResolution = <T extends object>(response: T, fields: Record<string, unknown>): T =>
+  Object.keys(fields).length > 0
+    ? { ...response, _meta: { [ACP_RESOLUTION_META]: fields } }
+    : response
+
+/** 해소 → ACP 응답(client 쪽). 취소된 요청 · 해소 없음은 `cancelled`·`cancel` 이다. */
+export function acpUserResponse(
+  request: AcpUserRequest,
+  resolution: ApprovalResolution | undefined,
+  cancelled: boolean
+): AcpUserResponse {
+  if (request.method === 'elicitation/create') {
+    if (cancelled || !resolution) return { action: 'cancel' }
+    if (resolution.behavior === 'deny')
+      return withResolution({ action: 'decline' as const }, resolutionFields(resolution))
+    const input = isRecord(resolution.updatedInput) ? resolution.updatedInput : {}
+    const answers = isRecord(input.answers) ? input.answers : {}
+    const content: Record<string, AcpElicitationContentValue> = {}
+    questionsOf(request.params).forEach((question, index) => {
+      const value = answers[question.question]
+      if (value === undefined) return
+      const labels = new Set(question.options.map((item) => item.label))
+      const values = (Array.isArray(value) ? value : [value]).filter(
+        (item): item is string => typeof item === 'string'
+      )
+      const picked = values.filter((item) => labels.has(item))
+      const typed = values.filter((item) => !labels.has(item))
+      if (question.options.length === 0) {
+        if (values.length > 0) content[`q${index}`] = values.join(', ')
+        return
+      }
+      if (question.multiSelect) {
+        if (picked.length > 0) content[`q${index}`] = picked
+      } else if (picked.length > 0) content[`q${index}`] = picked[0]!
+      if (typed.length > 0) content[otherKey(index)] = typed.join(', ')
+    })
+    if (typeof input.response === 'string') content.response = input.response
+    return { action: 'accept', content }
+  }
+  if (cancelled || !resolution) return { outcome: { outcome: 'cancelled' } }
+  const kind: AcpPermissionOptionKind =
+    resolution.behavior === 'deny'
+      ? 'reject_once'
+      : resolution.updatedPermissions?.length
+        ? 'allow_always'
+        : 'allow_once'
+  const chosen =
+    request.params.options.find((item) => item.kind === kind) ??
+    (kind === 'allow_always'
+      ? request.params.options.find((item) => item.kind === 'allow_once')
+      : undefined)
+  if (!chosen) return { outcome: { outcome: 'cancelled' } }
+  return withResolution(
+    { outcome: { outcome: 'selected' as const, optionId: chosen.optionId } },
+    resolutionFields(resolution)
+  )
+}
+
+/**
+ * 어댑터의 승인 요청기 — 승인 동작을 ACP 요청으로 처리기 client 에 낸다. `target` 이 undefined 면 그 요청을 낼 세션을
+ * 모른다(낼 수 없다 — 허락이 아니다). 묻는 메서드가 없는 client 는 묻지 않는다. client 가 거부해도 허락이 아니다.
+ * `requestPermission` 이 없으면 undefined — 어댑터는 승인 게이트를 걸지 않는다(지금 길과 같다).
+ */
+export function acpUserRequester(
+  client: AcpClientPort | undefined,
+  lifecycle: AcpLifecycle,
+  target: (
+    action: PermissionAction,
+    toolCallId: string | undefined
+  ) => { sessionId?: string; toolCallId?: string } | undefined
+):
+  | ((
+      action: PermissionAction,
+      signal?: AbortSignal,
+      toolCallId?: string
+    ) => Promise<ApprovalResolution>)
+  | undefined {
+  if (!client?.requestPermission) return undefined
+  return async (action, signal, toolCallId) => {
+    const where = target(action, toolCallId)
+    if (!where || (action.kind === 'ask_question' && !client.createElicitation))
+      return { behavior: 'deny' }
+    return lifecycle
+      .request(where.sessionId, async (sessionId) => {
+        const request = acpUserRequest(action, { sessionId, toolCallId: where.toolCallId })
+        const response = await (
+          request.method === 'elicitation/create'
+            ? client.createElicitation!(request.params, signal)
+            : client.requestPermission!(request.params, signal)
+        ).catch(() => undefined)
+        return acpUserResolution(request, response)
+      })
+      .catch((): ApprovalResolution => ({ behavior: 'deny' }))
+  }
+}
diff --git a/app/src/agent/adapters/opencode/v1/activity.ts b/app/src/agent/adapters/opencode/v1/activity.ts
index 404a24037..29b8a3735 100644
--- a/app/src/agent/adapters/opencode/v1/activity.ts
+++ b/app/src/agent/adapters/opencode/v1/activity.ts
@@ -1,4 +1,5 @@
 import type { Event } from '@opencode-ai/sdk/v2'
+import { acpChildSession } from '../../common/acp-content'
 import type { NormalizedEvent } from '../../../../shared/ipc'
 import type { BackgroundEvent } from '../../../../shared/background-task'
 import { OpenCodeEventMapper } from './map'
@@ -82,6 +83,24 @@ export class OpenCodeActivityMapper {
     return id === this.sessionId || this.children.has(id)
   }
 
+  /**
+   * 사용자 응답 요청이 속한 ACP 세션과 그 도구 호출의 내용 갱신 id(ADR-023). 채널 세션이면 `sessionId` 가 없고, 하위 세션은
+   * 그 작업을 띄운 도구 호출의 하위 세션이다. 모르는 세션이면 undefined.
+   */
+  requestTarget(
+    id: string,
+    callId?: string
+  ): { sessionId?: string; toolCallId?: string } | undefined {
+    if (id === this.sessionId) return { toolCallId: callId }
+    const child = this.children.get(id)
+    return (
+      child && {
+        sessionId: acpChildSession(child.parent),
+        toolCallId: callId && `${id}:${callId}`
+      }
+    )
+  }
+
   finish(): NormalizedEvent[] {
     const children = [...this.children].flatMap(([id, child]) =>
       child.background ? [] : childEvents(child.mapper.finish(), child, this.sessionId, id)
diff --git a/app/src/agent/adapters/opencode/v1/approval.ts b/app/src/agent/adapters/opencode/v1/approval.ts
index 183807083..bb63807ec 100644
--- a/app/src/agent/adapters/opencode/v1/approval.ts
+++ b/app/src/agent/adapters/opencode/v1/approval.ts
@@ -1,5 +1,5 @@
 import type { Event, OpencodeClient } from '@opencode-ai/sdk/v2/client'
-import type { PermissionAction } from '../../../../shared/ipc'
+import type { ApprovalResolution, PermissionAction } from '../../../../shared/ipc'
 import { isRecord } from '../../../../shared/obj'
 import type { TurnRequest } from '../../common/turn'
 import { normalizeOpenCodeTool } from './map'
@@ -17,7 +17,9 @@ export async function replyToApproval(
   client: OpencodeClient,
   event: Extract<Event, { type: 'permission.asked' | 'question.asked' }>,
   req: TurnRequest,
-  signal: AbortSignal
+  signal: AbortSignal,
+  approve:
+    ((action: PermissionAction, signal?: AbortSignal) => Promise<ApprovalResolution>) | undefined
 ): Promise<void> {
   const p = event.properties
   const action: PermissionAction =
@@ -42,7 +44,7 @@ export async function replyToApproval(
             }))
           }
         }
-  const resolution = (await req.requestApproval?.(action, signal)) ?? { behavior: 'deny' as const }
+  const resolution = (await approve?.(action, signal)) ?? { behavior: 'deny' as const }
   signal.throwIfAborted()
   if (event.type === 'permission.asked') {
     await client.permission.reply(
diff --git a/app/src/agent/adapters/opencode/v1/channel.ts b/app/src/agent/adapters/opencode/v1/channel.ts
index 6662ba242..d9684242b 100644
--- a/app/src/agent/adapters/opencode/v1/channel.ts
+++ b/app/src/agent/adapters/opencode/v1/channel.ts
@@ -11,6 +11,7 @@ import { isExcludedOpenCodeTool } from './mcp-exclusion'
 import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
 import { OpenCodeActivityMapper } from './activity'
 import { isSettledOpenCodePermission, replyToApproval } from './approval'
+import { acpUserRequester } from '../../common/acp-requests'
 import { classifyOpenCodeError, openCodePreparationError } from './errors'
 import { createOpenCodeMessageId } from './message-id'
 import { modelRef } from './model-ref'
@@ -765,15 +766,22 @@ export function openCodeChannel(
                   { requestID: event.properties.id, directory: req.cwd, reply: 'once' },
                   { signal: approvalSignal, throwOnError: true }
                 )
-              : replyToApproval(client, event, req, approvalSignal)
-          const waitsForUser = isRoot && !excludedTool && !autoApproved
-          if (waitsForUser) {
-            const key = event.properties.id
-            lifecycle.apply({ kind: 'blocked', key })
-            void reply
-              .finally(() => lifecycle.apply({ kind: 'unblocked', key }))
-              .catch(() => undefined)
-          }
+              : replyToApproval(
+                  client,
+                  event,
+                  req,
+                  approvalSignal,
+                  // 사용자 응답 요청(ADR-023) — 요청이 속한 세션의 ACP 요청으로 처리기 client 에 낸다. 채널 세션의
+                  // 요청이 나가 있는 동안 requires_action 이다(수명 기계).
+                  // 도구 호출 없는 권한의 subject 는 그 권한 요청이다.
+                  acpUserRequester(req.acpClient, lifecycle, () =>
+                    activity!.requestTarget(
+                      event.properties.sessionID,
+                      event.properties.tool?.callID ??
+                        (event.type === 'permission.asked' ? event.properties.id : undefined)
+                    )
+                  )
+                )
           void reply.catch((error: unknown) => {
             if (
               event.type === 'permission.asked' &&
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index bb112a13c..aac2c3015 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -26,6 +26,12 @@ import {
   type AcpPromptUnsent
 } from '../../adapters/common/acp-port'
 import { acpPromptRequest, type AcpPromptInput } from '../../adapters/common/acp-prompt'
+import {
+  acpUserAction,
+  acpUserResponse,
+  type AcpUserRequest,
+  type AcpUserResponse
+} from '../../adapters/common/acp-requests'
 import { ACP_CONFIG_DEFAULT } from '../../adapters/common/acp-config'
 import { createAcpShadow } from './acp-shadow'
 import { createAcpSessionState, type AcpSessionState } from './acp-session-state'
@@ -1280,6 +1286,21 @@ export class SessionRuntime implements ManagedRuntime {
     for (const key of ADAPTER_DELEGATE_KEYS) {
       if (req[key] !== undefined) wrapped[key] = forward[key]
     }
+    // 포트 어댑터는 사용자 응답 요청을 client 메서드로 낸다(ADR-023) — 승인 위임을 직접 받지 않는다.
+    if (this.adapter.acpPrompt) wrapped.requestApproval = undefined
+    const answer = async (
+      request: AcpUserRequest,
+      signal?: AbortSignal
+    ): Promise<AcpUserResponse> => {
+      if (channelSignal.aborted || signal?.aborted) return acpUserResponse(request, undefined, true)
+      let resolution
+      try {
+        resolution = await this.delegate.requestApproval?.(acpUserAction(request), signal)
+      } catch {
+        resolution = undefined
+      }
+      return acpUserResponse(request, resolution, channelSignal.aborted || signal?.aborted === true)
+    }
     return {
       ...req,
       signal: this.channelController.signal,
@@ -1296,7 +1317,15 @@ export class SessionRuntime implements ManagedRuntime {
         extension: (notification) => {
           if (!channelSignal.aborted) this.acpState.extension(notification)
           else this.acpClient.extension?.(notification)
-        }
+        },
+        requestPermission: async (params, signal) =>
+          (await answer({ method: 'session/request_permission', params }, signal)) as Awaited<
+            ReturnType<NonNullable<AcpClientPort['requestPermission']>>
+          >,
+        createElicitation: async (params, signal) =>
+          (await answer({ method: 'elicitation/create', params }, signal)) as Awaited<
+            ReturnType<NonNullable<AcpClientPort['createElicitation']>>
+          >
       }
     }
   }
diff --git a/app/src/shared/acp/v2.ts b/app/src/shared/acp/v2.ts
index e45c6cd99..22161dc77 100644
--- a/app/src/shared/acp/v2.ts
+++ b/app/src/shared/acp/v2.ts
@@ -252,6 +252,7 @@ export type AcpMethod =
   | 'session/request_permission'
   | 'session/set_config_option'
   | 'session/update'
+  | 'elicitation/create'
 /** `session/prompt` 요청. `idempotencyKey` 는 1~255자, 같은 세션에서 같은 키면 같은 messageId 를 받는다. */
 export type AcpPromptRequest = Meta & {
   sessionId: AcpSessionId
@@ -288,6 +289,85 @@ export type AcpRequestPermissionOutcome =
   | (Meta & { outcome: 'cancelled' })
   | (Meta & { outcome: 'selected'; optionId: AcpPermissionOptionId })
 export type AcpRequestPermissionResponse = Meta & { outcome: AcpRequestPermissionOutcome }
+/** 고르기 선택지 — `const` 가 답의 값이다. */
+export type AcpEnumOption = Meta & { const: string; title: string; description?: string | null }
+export type AcpStringFormat = 'email' | 'uri' | 'date' | 'date-time'
+/** 글 · 하나 고르기(`enum` 또는 `oneOf`). */
+export type AcpStringPropertySchema = Meta & {
+  type: 'string'
+  title?: string | null
+  description?: string | null
+  minLength?: number | null
+  maxLength?: number | null
+  format?: AcpStringFormat | null
+  default?: string | null
+  enum?: NonEmpty<string> | null
+  oneOf?: NonEmpty<AcpEnumOption> | null
+}
+export type AcpNumberPropertySchema = Meta & {
+  type: 'number'
+  title?: string | null
+  description?: string | null
+  minimum?: number | null
+  maximum?: number | null
+  default?: number | null
+}
+export type AcpIntegerPropertySchema = Meta & {
+  type: 'integer'
+  title?: string | null
+  description?: string | null
+  minimum?: number | null
+  maximum?: number | null
+  default?: number | null
+}
+export type AcpBooleanPropertySchema = Meta & {
+  type: 'boolean'
+  title?: string | null
+  description?: string | null
+  default?: boolean | null
+}
+/** 여러 개 고르기의 항목 — 값 목록(`type: 'string'` + `enum`) 또는 제목 붙은 선택지(`anyOf`, `type` 없음). */
+export type AcpMultiSelectItems =
+  | (Meta & { type: 'string'; enum: NonEmpty<string> })
+  | (Meta & { anyOf: NonEmpty<AcpEnumOption>; type?: never })
+export type AcpMultiSelectPropertySchema = Meta & {
+  type: 'array'
+  title?: string | null
+  description?: string | null
+  minItems?: number | null
+  maxItems?: number | null
+  items: AcpMultiSelectItems
+  default?: string[] | null
+}
+export type AcpElicitationPropertySchema =
+  | AcpStringPropertySchema
+  | AcpNumberPropertySchema
+  | AcpIntegerPropertySchema
+  | AcpBooleanPropertySchema
+  | AcpMultiSelectPropertySchema
+export type AcpElicitationSchema = Meta & {
+  type: 'object'
+  title?: string | null
+  properties: { [name: string]: AcpElicitationPropertySchema }
+  required?: string[] | null
+  description?: string | null
+}
+/** `elicitation/create` 요청 — form 모드 · 세션 범위만 옮긴다(url 모드 · 요청 범위는 쓰지 않는다). */
+export type AcpCreateElicitationRequest = Meta & {
+  mode: 'form'
+  message: string
+  requestedSchema: AcpElicitationSchema
+  sessionId: AcpSessionId
+  toolCallId?: AcpToolCallId | null
+}
+export type AcpElicitationContentValue = string | number | boolean | string[]
+/** 받음(답한 속성만 `content` 에) · 거절 · 닫음. */
+export type AcpCreateElicitationResponse = Meta &
+  (
+    | { action: 'accept'; content?: { [name: string]: AcpElicitationContentValue } | null }
+    | { action: 'decline' }
+    | { action: 'cancel' }
+  )
 /** `type`·`value` 는 요청 객체에 펼쳐 싣는다(스키마의 anyOf 가지). */
 export type AcpSetSessionConfigOptionRequest = Meta & {
   sessionId: AcpSessionId
diff --git a/app/src/shared/session-events.ts b/app/src/shared/session-events.ts
index 8a6dd39f0..f09e491b6 100644
--- a/app/src/shared/session-events.ts
+++ b/app/src/shared/session-events.ts
@@ -7,6 +7,8 @@ import type {
   AcpMethod,
   AcpPromptRequest,
   AcpPromptResponse,
+  AcpCreateElicitationRequest,
+  AcpCreateElicitationResponse,
   AcpRequestPermissionRequest,
   AcpRequestPermissionResponse,
   AcpSessionUpdate,
@@ -42,7 +44,11 @@ type AcpValueTable = {
   >
   'session.tool': Update<'tool_call_update' | 'tool_call_content_chunk'>
   'session.state': Update<'state_update' | 'usage_update'>
-  'session.permission': AcpRequestPermissionRequest | AcpRequestPermissionResponse
+  'session.permission':
+    | AcpRequestPermissionRequest
+    | AcpRequestPermissionResponse
+    | AcpCreateElicitationRequest
+    | AcpCreateElicitationResponse
   'session.task': Update<
     | 'subagent_update'
     | 'terminal_update'
```

## 부록 B — 설계 턴 탐침 UT(`adapters/common/acp-requests.test.ts` 의 출발점 — 표 U1 을 채워 다시 쓴다)

```ts
// 0355 MD-01 UT(설계 턴 탐침용 — 구현자가 다시 쓴다) — 승인 동작 ↔ ACP 요청 · 해소 ↔ 응답 왕복.
import { describe, expect, it } from 'vitest'
import type { ApprovalResolution, PermissionAction } from '../../../shared/ipc'
import { acpUserAction, acpUserRequest, acpUserResolution, acpUserResponse } from './acp-requests'

const pr = { requestId: 'r', toolUseId: 't', agentId: 'a', generation: 'g' }
const actions: PermissionAction[] = [
  { kind: 'tool_approval', toolName: 'Bash', input: { command: 'ls' }, providerRequest: pr },
  { kind: 'tool_approval', toolName: 'Write', input: { patterns: ['a'] } },
  { kind: 'plan_review', request: { requestId: '', plan: 'P' }, input: { plan: 'P' }, providerRequest: pr },
  {
    kind: 'ask_question',
    request: {
      requestId: '',
      questions: [
        { header: 'H', question: 'Q1', multiSelect: false, options: [{ label: 'A', description: 'a' }, { label: 'B', description: 'b' }] },
        { header: 'M', question: 'Q2', multiSelect: true, options: [{ label: 'X', description: 'x' }] },
        { header: 'F', question: 'Q3', multiSelect: false, options: [] }
      ]
    },
    providerRequest: pr
  }
]
const resolutions: ApprovalResolution[] = [
  { behavior: 'allow' },
  { behavior: 'allow', updatedPermissions: [{ toolName: 'Bash', scope: 'session' }] },
  { behavior: 'allow', updatedInput: { command: 'pwd' } },
  { behavior: 'deny' },
  { behavior: 'deny', message: 'm', interrupt: true },
  { behavior: 'deny', planFeedback: { comments: [], note: 'n' } }
]

describe('acp-requests 왕복', () => {
  it('요청 → 동작은 원래 동작이다', () => {
    for (const action of actions) {
      const request = acpUserRequest(action, { sessionId: 's', toolCallId: 't' })
      expect(acpUserAction(request)).toEqual(action)
    }
  })
  it('권한 해소 → 응답 → 해소는 원래 해소다', () => {
    const request = acpUserRequest(actions[0]!, { sessionId: 's', toolCallId: 't' })
    for (const resolution of resolutions) {
      const back = acpUserResolution(request, acpUserResponse(request, resolution, false))
      expect(back).toEqual(resolution)
    }
    expect(acpUserResolution(request, acpUserResponse(request, { behavior: 'allow' }, true))).toEqual({ behavior: 'deny' })
    expect(acpUserResponse(request, undefined, false)).toEqual({ outcome: { outcome: 'cancelled' } })
  })
  it('질문 답 → 응답 → 답은 원래 답이다', () => {
    const request = acpUserRequest(actions[3]!, { sessionId: 's' })
    const resolution: ApprovalResolution = {
      behavior: 'allow',
      updatedInput: { answers: { Q1: 'B', Q2: ['X', 'own'], Q3: 'free' }, response: 'r' }
    }
    expect(acpUserResponse(request, resolution, false)).toEqual({
      action: 'accept',
      content: { q0: 'B', q1: ['X'], q1_other: 'own', q2: 'free', response: 'r' }
    })
    expect(acpUserResolution(request, acpUserResponse(request, resolution, false))).toEqual(resolution)
    expect(acpUserResolution(request, acpUserResponse(request, { behavior: 'allow', updatedInput: { answers: { Q1: 'typed' } } }, false))).toEqual({ behavior: 'allow', updatedInput: { answers: { Q1: 'typed' } } })
    expect(acpUserResponse(request, { behavior: 'deny' }, false)).toEqual({ action: 'decline' })
    expect(acpUserResponse(request, { behavior: 'deny' }, true)).toEqual({ action: 'cancel' })
    expect(acpUserResolution(request, { action: 'cancel' })).toEqual({ behavior: 'deny' })
  })
  it('계획 검토는 승인·거부 둘이고 세션 허용은 승인이다', () => {
    const request = acpUserRequest(actions[2]!, { sessionId: 's', toolCallId: 't' })
    expect(acpUserResponse(request, { behavior: 'allow', updatedPermissions: [{ toolName: 'x', scope: 'session' }] }, false)).toEqual({ outcome: { outcome: 'selected', optionId: 'allow_once' } })
  })
})
```

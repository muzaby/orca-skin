# Plan — 0356-acp-background-updates

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정은 [0351 design.md](../0351-acp-content-updates/design.md)(§1 "백그라운드 갱신" · S-01 · S-03 · S-05 · §9)가 갖는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0356-acp-background-updates` |
| 작성자 | Claude Code |
| 일자 | 2026-12-15 |
| 매핑 | 재설계 시리즈 — 보드 `## 새 handoff 후보` "백그라운드 갱신" 행 승격(선행 0355 PASS `986558cd7`) |
| 상태 | **READY** — 시제품(설계 턴 트리)·보호 시험 6·`gate.json` |
| 기준 커밋 | `986558cd7` — 부록 A diff 는 이 트리에 적용한다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 백그라운드 작업(Claude 의 백그라운드 셸·에이전트·그 밖의 작업, OpenCode 의 백그라운드 하위 세션)이 에이전트 포트에 ACP 값으로 나오지 않는다. 게다가 지금 대응은 Claude 백그라운드 **셸** 작업을 하위 에이전트 세션(`subagent:<도구 id>`)으로 낸다(설계 턴 실측 §8) — ACP 로는 터미널이다.
- 완료 후 달라지는 것: 두 어댑터가 백그라운드 작업을 ACP 로 낸다 — 셸 = `terminal_update`(명령 · 끝), 에이전트 = 하위 세션, 그 밖 = 합성 도구 호출, 채널 세션의 전체 목록 = `state_update.background`. 창·데이터 호스트 출력은 그대로다(그림자 — design §1).
- 성공 한 문장: 처리기 기록에서 백그라운드 작업이 ACP v2 규칙대로(알린 뒤 목록에 · 끝을 알린 뒤 빠짐 · 목록은 전체) 보이고, 화면은 지금과 같다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "355 핸드오프 구현 후 pass 판정 받았다. 다음 핸드오프 작업을 시작하라" | 라이브 세션 2026-12-15 |
| 사용자 결정 | 셸 출력: "이번엔 상태만" — 명령·끝·목록만 낸다, 출력은 지금 파일 길(H5) · 중지 경로(`terminal/cancel`·`tool_call/cancel`): "다음 handoff 로 나눔" | 라이브 세션 2026-12-15(AskUserQuestion) |
| 시리즈 결정 | §1 "백그라운드 셸·하위 에이전트를 `terminal_update`·`terminal_output_chunk`·`state_update.background` 로 낸다 · 보존(그림자)" · S-01 하위 에이전트 = 하위 세션 · S-03 내용 대응은 하나 · §9 `unknown` 을 낼 하네스 신호는 없다 | [design](../0351-acp-content-updates/design.md) |
| 사용자 규칙 | "Orcinus orca의 현재 구현보다 Acp v2 를 충실히" · "두 번 일하지 말것" · "테스트는 이전 결과를 참고하여 작성하라" | design §2 · 라이브 세션 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 백그라운드 작업을 ACP 로 낸다 — 그림자(창·데이터 호스트 출력 그대로) | design §1 | design | ACTIVE | — |
| D-002 | 터미널 출력(`output`·`terminal_output_chunk`)은 싣지 않는다 — 명령·끝·목록만. 출력은 지금처럼 파일을 읽는 길이고 H5 가 정한다 | 하네스가 출력을 흘려주지 않는다(Claude 는 파일만, §8). 받는 쪽이 기록기뿐이라 파일 감시 장치를 미리 만들지 않는다 | 사용자 2026-12-15 | ACTIVE | design §1 의 `terminal_output_chunk` 를 좁힌다 |
| D-003 | 중지(`terminal/cancel`·`tool_call/cancel`)는 이 handoff 밖 — 다음 handoff "백그라운드 제어". 터미널은 `capabilities.cancel` 을 알리지 않는다 | 크기·시간 예산을 둘로 나눈다. ACP: 알리지 않은 터미널은 client 가 cancel 을 보내지 않는다 | 사용자 2026-12-15 | ACTIVE | — |
| D-004 | 작업 종류: Claude `task_type` `local_bash` = 터미널(terminalId = task_id) · `local_agent` = 하위 세션(`subagent:<띄운 도구 id>`) · 그 밖 = 합성 도구 호출(`task:<task_id>`, kind other) · 종류가 없고 하위 세션 id(`agentId`)가 있으면 하위 세션(OpenCode). 셸·그 밖의 작업은 하위 세션이 아니다 — `subagent.task` 에서 하위 세션을 만들지 않는다 | ACP: 셸·dev 서버는 터미널, 하위 에이전트는 하위 세션, 하네스 도구 호출이 없는 작업은 에이전트가 도구 호출을 세울 수 있다(MAY). 지금 대응의 셸 = 하위 세션은 틀렸다(§8 실측) | ACP v2 · 설계 턴 실측 | ACTIVE | 0351 S-01 대응의 셸 갈래를 바로잡는다 |
| D-005 | 터미널: 처음 알릴 때 명령을 알면 함께(`command` = 띄운 Bash 도구의 입력 명령), 나중에 알면 패치로 · 띄운 도구 호출에 터미널 내용(`{type:'terminal', terminalId}`)을 한 번 붙인다 · 끝 상태(completed·failed·error·killed·stopped)면 `exitStatus: {}`(종료 코드 · 신호는 모른다)를 한 번 | ACP terminal_update 는 패치 의미 · exitStatus 가 있으면 끝(코드를 몰라도). Claude 는 종료 코드를 요약 글에만 싣는다(SDK `task_notification`) — 글을 해석하지 않는다 | ACP v2 · SDK 0.3.337 | ACTIVE | — |
| D-006 | 목록: 채널 세션의 전체 목록. Claude 는 하네스 스냅숏(`background_tasks_changed`, 바꿔 끼움)이 목록이고, 스냅숏이 없는 하네스(OpenCode)는 백그라운드 시작이 넣고 끝이 뺀다. `ambient` 작업은 넣지 않는다. 바뀐 목록만 내고, 처음 빈 목록은 내지 않는다. 수명 기계는 목록을 처음 받은 뒤 모든 `state_update` 에 지금 목록을 싣고, 목록이 바뀌면 지금 상태를 다시 알린다(상태 전이 아님 — idle 이면 끝 사유 없이) | ACP: 목록은 바꿔 끼우는 스냅숏 · 보고하면 모든 state_update 에 · 바뀌면 다시 보낸 state_update · 다시 보낸 idle 은 새 끝이 아니다. SDK: ambient 는 활동이 아니다. 처음부터 빈 목록을 싣지 않는 것은 앞 handoff 시험의 상태 갱신 모양을 지키기 위해서다(§4) | ACP v2 · SDK · 설계 턴 | ACTIVE | — |
| D-007 | 차례: 항목은 알린 뒤 목록에 넣는다(터미널 `terminal_update` · 하위 세션 `subagent_update` · 합성 도구 호출 `tool_call_update` in_progress). 띄운 도구를 아직 모르는 에이전트 작업은 알 때까지 목록에 넣지 않는다. 목록에서 빠지는 작업은 그 전에 끝을 알린다 — 끝 신호 없이 빠지면 터미널 `exitStatus: {}` · 합성 도구 호출 `cancelled` | ACP: announce before list(MUST) · finalize before removal(MUST). SDK: 스냅숏이 task_started 보다 먼저 올 수 있다(실측) | ACP v2 · 설계 턴 실측 | ACTIVE | — |
| D-008 | 백그라운드 이벤트 대응은 내용 대응 모듈(`acp-content.ts`)의 둘째 입구 `background(events)` 다 — 소개한 하위 세션·도구 호출 세션 상태를 같이 쓴다. 두 채널은 한 하네스 신호마다 `background` 를 `map` 보다 먼저 부른다 | design S-03(대응은 하나). 작업 종류를 먼저 알아야 셸을 하위 세션으로 내지 않는다 | design · 설계 턴 | ACTIVE | — |
| D-009 | 연결 상태(`background.connection`)·중지 요청 상태(`background.control`)·백그라운드 호출(`background.call`)은 ACP 값으로 옮기지 않는다 — 각각 `unknown` 을 낼 신호 없음(design §9) · 다음 handoff(D-003) · 도구 호출은 내용 대응이 이미 낸다 | design §9 · D-003 · 0351 | design | ACTIVE | — |

### 갱신 메모

- 첫 판(READY): D-001~D-009.
- 결과(사용자에게 보이는 차이): 없음 — 그림자. 처리기 기록(그림자 기록기)에서 백그라운드 셸이 하위 세션이 아니라 터미널로 보인다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 ↔ AC1·AC5 · D-002 ↔ AC1·AC3 · D-003 ↔ AC3(cancel 없음) · D-004 ↔ AC1·AC3·AC4 · D-005 ↔ AC1·AC3 · D-006 ↔ AC1·AC2·AC3·AC4 · D-007 ↔ AC1·AC3·AC4 · D-008 ↔ AC3·AC4 · D-009 ↔ AC3(경계).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 백그라운드 작업만 ACP 밖에 남았고, 셸은 틀린 모양(하위 세션)으로 나간다 | §8 실측 |
| 이미 되는가 | 아니다 — `background.*` 공급자 이벤트는 창 쪽 길(`onProviderEvent`)로만 간다 | `claude/background.ts` · `opencode/v1/activity.ts` |
| 더 작은 해법 | 출력·중지까지 한 번에 — 사용자가 나눴다(D-002·D-003) | 사용자 2026-12-15 |
| 기존 결정과 충돌 | 0351 대응의 셸 = 하위 세션 갈래를 바로잡는다(D-004) — 0351 보호 시험은 셸 작업을 쓰지 않아 그대로 통과(§19-C). 처음부터 빈 목록을 실으면 앞 handoff 시험 여럿의 상태 갱신 모양(`{state_update, running}`)이 바뀐다 — 처음 받은 뒤로 싣는다(D-006) | 시제품 트리 전체 실행 |
| ACP 규칙과 어긋나는 곳 | 없음 — 종료 코드를 모르면 `exitStatus: {}` 가 ACP 의 "끝, 코드 모름"이다(D-005) | schema/v2 `TerminalExitStatus` |

## 5. 동작 / 사용자 흐름

1. 모델이 백그라운드 셸(`run_in_background`)을 띄운다 → 하네스가 목록 스냅숏을 알린다 → 처리기 기록에 터미널 알림 → 목록.
2. 작업 시작 알림 → 터미널에 명령 패치 · 띄운 Bash 도구 호출이 터미널을 가리킨다.
3. 셸이 끝난다 → 터미널 끝(`exitStatus`) → 빈 목록(쉬는 중이면 끝 사유 없는 idle 다시 알림).

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 처리기 기록(ACP)에 보이는 결과 |
|---|---|---|
| 백그라운드 셸 시작 | 스냅숏 → `terminal_update` → `state_update.background [terminal]` | 셸 = 터미널(하위 세션 아님) |
| 작업 시작 알림 | 명령 패치 · 도구 호출에 터미널 내용 | 터미널 명령 = Bash 명령 |
| 셸 끝 | `exitStatus: {}` → 빈 목록 | 끝을 알린 뒤 빠짐 |
| 백그라운드 에이전트 | 하위 세션 소개 → 목록 `[subagent]` | 띄운 도구를 알기 전에는 목록에 없음 |
| 그 밖의 작업(워크플로 등) | 합성 도구 호출 in_progress → 목록 `[tool_call]` → 끝 상태 | 하네스 도구 호출이 없는 작업도 보인다 |
| ambient 작업(감시자) | 목록에 넣지 않는다 | 활동으로 보이지 않는다 |
| OpenCode 백그라운드 하위 세션 | 시작 → 목록 · 완료 알림 입력 → 뺌 | 같은 규칙 |
| 백그라운드 작업이 없는 세션 | 목록을 싣지 않는다 | 지금과 같은 상태 갱신 |

### 파생 UX / 엣지케이스

- 창(백그라운드 패널)은 지금처럼 `background.*` 공급자 이벤트로 그린다 — 이 handoff 는 바꾸지 않는다(그림자).
- 셸 출력은 지금처럼 출력 파일을 읽어 본다(D-002).

## 6. 범위 / 비범위

- 범위: 수명 기계 목록(`background` 신호) · 대응 모듈 `background` · 셸의 하위 세션 갈래 정정 · 두 채널 배선 · ADR-024 · 현재 상태 문서.
- 비범위: 터미널 출력(D-002, H5) · 중지 경로(D-003, 다음 handoff) · 연결 상태·`unknown`(D-009) · 창·데이터 호스트의 백그라운드 표시(H5) · 세션 다시 열기(resume)의 목록 재생(H5).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 터미널 출력 | 아니오 — 출력 파일 참조(`outputRefs`)가 이미 있다 | H5 |
| `terminal/cancel`·`tool_call/cancel` | 아니오 — 지금 `stopTask` 길이 그대로 쓰인다 | 다음 handoff "백그라운드 제어"(보드 후보) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 번들 CLI · 가짜 끝점 · 처리기 client 흉내(허락) When `run_in_background` Bash 한 바퀴 Then 목록의 항목은 터미널 하나 · 그 터미널을 알린 뒤 목록 · 명령 패치 = Bash 명령 · Bash 도구 호출이 터미널을 가리킴 · 하위 세션 `subagent:<Bash id>` 없음 · `exitStatus` 한 번이 빈 목록보다 앞 · 빈 목록이 idle 이면 끝 사유 없음 · 처음 목록 뒤 채널 상태 갱신은 모두 목록을 싣는다 | `tests/claude-acp-background.cli.integration.test.ts` → `app/scripts/e2e/claude-acp-background.cli.integration.test.ts` | `CLI task_*·background_tasks_changed → ClaudeBackgroundMapper → acpContent.background → lifecycle.apply(background) → acpClient.update` |
| SD-01 | ST-01 / AC2 | 수명 기계: 목록을 받기 전 상태 갱신은 `background` 없음 · 바뀐 목록 → 지금 상태 다시 알림(running · idle 끝 사유 없음) · 그 뒤 requires_action·running·idle(끝 사유 포함) 모두 목록 · 같은 목록 다시 알림 없음 · 빈 목록도 목록 · 세션을 정하기 전 목록은 모았다가 차례대로 | `tests/acp-lifecycle.background.test.ts` → `app/src/agent/adapters/common/acp-lifecycle.background.test.ts` | `createAcpLifecycle.apply` |
| SD-02 | ST-02 / AC2 | 처리기 상태: 목록의 다시 알림(같은 상태)·터미널 갱신은 끝난 구간을 늘리지 않고 갱신은 그대로 안쪽으로 | `tests/session-state.background.test.ts` → `app/src/agent/features/sessions/acp-session-state.background.test.ts` | `createAcpSessionState.update` |
| AR-01 | IT-01 / AC3 | Claude 채널(흉내 SDK, 실측 차례): 셸 — 알림 → 목록 → 명령 패치·도구 참조 → exitStatus 한 번 → 빈 목록 · 하위 세션 없음 / 에이전트 — 스냅숏이 task_started 보다 먼저면 목록 없음 → 소개 뒤 목록 `[subagent]` 한 번 / 워크플로 — 합성 도구 호출 in_progress → 목록 → failed → 빈 목록 · ambient 감시자 없음 · cancel 능력 없음 | `tests/claude-acp-background.test.ts` → `app/src/agent/adapters/claude/adapter.acp-background.test.ts` | `ClaudeAdapter.openChannel → acpContent.background(provider.events) → acpContent.map(events)` |
| AR-02 | IT-02 / AC4 | OpenCode 채널: 백그라운드 task(`metadata.background`) → 하위 세션 소개 뒤 목록 `[subagent:<task id>]` · 완료 알림 입력 → 빈 목록 · 그 전에는 목록 없음 | `tests/opencode-acp-background.test.ts` → `app/src/agent/adapters/opencode/v1/channel.acp-background.test.ts` | `openCodeChannel → activity.map → acpContent.background(mapped.providerEvents)` |
| R-02 | AT-02 / AC5 | ADR-024 가 결정·포기·invariant 절, 두 경로, 이름 일곱(`terminal_update`·`state_update`·`background`·`exitStatus`·`local_bash`·`local_agent`·`ambient`), ADR-015·017·019·0351 design·이 plan 링크 · ADR 목록 · docs 라우팅 · `provider-runtime.md`(ADR-024 · `state_update.background` · `terminal_update`) | `tests/acp-background-adr.test.ts` → `app/scripts/policy/acp-background-adr.test.ts` | 문서 |
| (0347~0355 R) | AT / AC6 | REGRESSION — 실제 CLI 시험(0347·0348·0351)과 내용 대응·처리기 시험(0351 recorded·scope · 0347 수명 기계 단계 · 0350 상태)이 그대로다 | 앞 handoff 사본 | 0347~0355 경로 |
| (0343~0355 문서 R) | AT / AC7 | REGRESSION — 이 handoff 가 고치는 문서(ADR 목록 · docs 라우팅 · `provider-runtime.md`)를 읽는 앞 handoff 문서 보호 시험이 그대로다(§19-E) | 앞 handoff 사본 열하나 · 정책 하나 | 문서 |

### AC 검증 주의사항

- AT-01 의 대기는 빈 목록(`background: []`)이 보일 때까지 — 셸 끝은 하네스 타이머(약 1.5초)를 따른다.
- IT-01 은 닫기 전까지의 갱신만 본다 — 닫으면 수명 기계가 idle(cancelled)로 끝내고 그 갱신도 목록을 싣는다(정상).

## 7-A. V / Trace Matrix

Delta V — 기준 0355(`986558cd7`) + 증분.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 · D-001·D-004~D-007 | NEW | — |
| R-02 | R | §7 AC5 · ADR-024 | NEW | — |
| SD-01 | SD | §5 · D-006 | CHANGED | 0347 수명 기계(상태 갱신) |
| SD-02 | SD | D-006 | INHERITED(회귀 잠금) | 0350 처리기 상태 |
| AR-01 | AR | §10 · D-004~D-008 | CHANGED | 0351 Claude 내용 대응(셸 갈래) |
| AR-02 | AR | §10 · D-004·D-006·D-008 | CHANGED | 0351 OpenCode 내용 대응 |
| MD-01 | MD | 표 U1 · D-004~D-008 | CHANGED | 0351 `acp-content.ts` |
| MD-02 | MD | 표 U2 · D-006 | CHANGED | 0347 `acp-lifecycle.ts` |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | CLI → 매퍼 → 대응 → 수명 기계 | `tests/claude-acp-background.cli.integration.test.ts` | — | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 문서 | `tests/acp-background-adr.test.ts` | — | T2 |
| VP-03 | (0347~0355 R) ↔ AT | REGRESSION | 실제 CLI | 0347·0348·0351 CLI 사본 넷 | — | T2 |
| VP-07 | (0343~0355 문서 R) ↔ AT | REGRESSION | 문서 | §19-E | — | T2 |
| VP-04 | SD-01·SD-02 ↔ ST-01·ST-02 · (0347·0350 SD) | REQUIRED · REGRESSION | 수명 기계 · 처리기 상태 | ST-01 · ST-02 · `acp-lifecycle.stages` · `session-runtime.acp-state` · `session-runtime.port-state` | C10·C11 | T1 |
| VP-06 | AR-01·AR-02 ↔ IT-01·IT-02 · (0351 AR) | REQUIRED · REGRESSION | 두 채널 · 내용 대응 | IT-01 · IT-02 · 0351 `acp-content.recorded` · `opencode-channel.acp-content` · `session-runtime.acp-scope` | C1~C9 · M1~M4 | T1 |
| VP-08 | MD-01·MD-02 ↔ UT | REQUIRED | 대응 · 수명 기계 | `acp-content.background.test.ts`(신규) · `acp-content.test.ts` · `acp-lifecycle.test.ts`(더함) | C1~C11 | T1 |
| VP-09 | (어댑터 백그라운드 MD) ↔ UT | REGRESSION | 두 어댑터 | `claude/adapter.background` · `background.contract` · `adapter.acp-port` · `opencode/v1/activity` · `channel.acp-port` | — | T2 |

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| Claude 백그라운드 신호 → 공급자 이벤트: `background_tasks_changed` → `background.snapshot`(전체 · 바꿔 끼움) · `task_*` → `background.task`(phase · patch.taskType·status·isBackgrounded·ambient) · 모든 tool_use/result → `background.call` · init/worker_shutting_down → `background.connection` | `claude/background.ts` `interpret` |
| 같은 `task_*` 가 NormalizedEvent `subagent.task` 도 낸다 — 작업 종류 없이(셸 포함) | `claude/map.ts` `mapTaskSystem` |
| **실측**(설계 턴 탐침, 번들 CLI + 가짜 끝점, `run_in_background` Bash): ① 스냅숏 `[local_bash]` 이 `task_started` 보다 먼저 ② 지금 대응은 셸 작업을 `subagent_update`(`subagent:toolu_1`)·하위 `state_update` 로 냈다 ③ 끝: `task_updated(completed)` → `task_notification`(요약 "… (exit code 0)") → 스냅숏 `[]` ④ 끝 알림 뒤 하네스가 새 턴(작업 알림 입력)을 연다 | 탐침 기록(scratchpad, 커밋 안 함) |
| SDK 0.3.337 `task_notification` 은 `status: 'completed' \| 'failed' \| 'stopped'` · 종료 코드 필드 없음 · `ambient` = 활동이 아님(표시에서 뺀다) · 스냅숏은 프로세스마다 시작 시 비어 있다 | `sdk.d.ts` `SDKBackgroundTasksChangedMessage` · task_notification |
| OpenCode 백그라운드 = task 도구 부분의 `metadata.background` 하위 세션 — `background.task` started(isBackgrounded · agentId) · 완료 알림 입력(`<task id=… state=…>`)이 notification · 스냅숏 없음 | `opencode/v1/activity.ts` · `native-input.ts` `nativeTaskCompletion` |
| 처리기 상태는 같은 idle 을 끝난 구간으로 세지 않는다(`foreground !== 'idle'` 일 때만) | `features/sessions/acp-session-state.ts:80` |
| ACP v2: `terminal_update` = 패치(빠진 필드 그대로 · null 지움) · `exitStatus` 있으면 끝 · `output.data` base64 전체 스냅숏 · `background` 는 바꿔 끼우는 전체 목록, 보고하면 모든 state_update 에 · 알린 뒤 목록 · 끝 뒤 제거 · 바뀌면 다시 보낸 state_update(상태 전이 아님) · 하위 세션은 idle 이 아니면 목록 · `terminal/cancel` 은 `capabilities.cancel` 을 알린 터미널만 | protocol/v2/tool-calls · prompt-lifecycle · schema/v2/schema.json(2026-12-15 읽음) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---|---|
| 백그라운드 공급자 이벤트 생산 | `rg -n "type: 'background\.(task\|snapshot\|call\|connection\|control)'" app/src -g '!*.test.*'` | Claude `background.ts` 10 · OpenCode `activity.ts` 3 · 처리기 `session-runtime.ts` 2(채널 회수 connection) · `background-controller.ts` 2(창 쪽) | 어댑터 둘의 출력만 대응한다(D-008) — 처리기·창 쪽은 그대로 |
| 셸 작업을 하위 세션으로 내는 자리 | `acp-content.ts` `subagent.task` 갈래 + 실측 | 1 | D-004 정정 |
| 상태 갱신 모양을 정확히 단언하는 앞 보호 시험 | 시제품 트리 `vitest run src/agent src/shared` + CLI 사본 6 | 깨짐 0 | 처음 받은 뒤로 싣는다(D-006) — S-12 정정 불필요 |
| §10 자리 census | `site_census.mjs`(§19-B) | §19-B | — |

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

```text
AS-IS  하네스 task_*·background_tasks_changed → 공급자 이벤트(background.*) → 창(onProviderEvent)
       같은 task_* → subagent.task → acpContent.map → (셸도) subagent_update · 하위 state_update
TO-BE  같은 공급자 이벤트 → acpContent.background(먼저) → terminal_update · 합성 tool_call_update · 하위 세션 소개
         → lifecycle.apply({kind:'background', work}) → state_update(지금 상태 · background) — 그 뒤 모든 state_update 가 목록
       subagent.task → 셸·그 밖의 작업이면 건너뜀(D-004) · 에이전트면 지금처럼
       창 쪽 길(onProviderEvent)은 그대로(그림자)
```

| 비교 축 | AS-IS | TO-BE | V 연결 |
|---|---|---|---|
| 셸 작업 | 하위 세션(틀림) | 터미널 | AR-01 · MD-01 |
| 백그라운드 목록 | 없음 | `state_update.background`(전체) | SD-01 · AR-01·AR-02 |
| 하네스 도구 호출 없는 작업 | 없음 | 합성 도구 호출 | AR-01 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약 | SSOT | 자리(시제품 좌표) | 핵심 | 규칙 칸 ↔ UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-06·08 | 작업 종류 · 끝 상태 | `acp-content.ts` `taskKind`·`taskEnded` | `:103-114` | C1·C2 · M1·M4 | 표 U1 ① |
| MD-01 / VP-06·08 | 목록 원천 · 터미널·합성 도구 호출 · 목록 구성 · 빼기 전 끝 · 바뀐 목록만 | `acp-content.ts` `background` | `:218-283` | C3~C8 · M2 | 표 U1 ②~⑥ |
| MD-01 / VP-06·08 | 셸은 하위 세션이 아님 | `acp-content.ts` `subagent.task` | `:418-421` | C9 · M3 | 표 U1 ⑦ |
| MD-02 / VP-04·08 | 목록 싣기 · 다시 알림 | `acp-lifecycle.ts` | `:64-67·142-146` | C10·C11 | 표 U2 |
| AR-01·AR-02 / VP-06 | 채널 배선(background 먼저) | `claude/adapter.ts` · `opencode/v1/channel.ts` | 부록 A | 비핵심 — 순서를 나른다. IT-01(셸이 하위 세션 아님)·IT-02 가 본다 | — |
| — | 신호 종류 | `acp-port.ts` `AcpLifecycleSignal` | `{kind:'background'}` | 비핵심 — 타입 | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

**표 U1 — `adapters/common/acp-content.background.test.ts`(신규)**: ① 종류: local_bash · local_agent · local_workflow · monitor · 종류 없음 + agentId · 종류 없음 + agentId 없음(목록에 없음) ② 끝 상태 다섯 · running(끝 아님) · notification phase(끝) ③ 스냅숏: 바꿔 끼움 · ambient 제외 · 스냅숏 뒤 작업 단계는 목록을 바꾸지 않음 / 스냅숏 없는 하네스: isBackgrounded 시작 → 넣음 · isBackgrounded 아님 → 안 넣음 · ambient → 안 넣음 · 끝 → 뺌 ④ 터미널: 명령을 알 때 처음 알림에 포함 · 나중에 알면 패치 한 번 · 같은 명령 다시 패치 없음 · 도구 참조 한 번 · exitStatus 한 번 · 목록 밖 작업의 단계는 터미널을 만들지 않음 ⑤ 합성 도구 호출: 세움 한 번(title = 설명, 없으면 task_id) · 끝 상태 매핑 completed → completed · failed/error → failed · killed/stopped → cancelled · 끝 한 번 ⑥ 목록: 에이전트는 띄운 도구를 알 때만 · 하위 세션 소개 뒤 · 끝 없이 빠지는 터미널 → exitStatus · 합성 도구 호출 → cancelled(빼기 전) · 다른 항목이 남을 때 빠진 것만 끝 · 같은 목록 다시 안 냄 · 처음 빈 목록 안 냄 ⑦ `subagent.task`: 셸·그 밖 작업 → 건너뜀 · 에이전트 · 종류 모름 → 지금처럼 하위 세션.

**표 U2 — `adapters/common/acp-lifecycle.test.ts`(더함)**: 목록 받기 전 상태 갱신 → background 없음 · 받은 뒤 enter(running·requires_action)·end(idle 사유)·cancelled 끝 → 목록 · 같은 목록 → 알림 없음 · 다른 목록 → 지금 상태 다시 알림(idle 이면 끝 사유 없음) · 닫힌 뒤 신호 → 무시.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 |
|---|---|---|
| `adapters/common/acp-port.ts` | 변경 | `AcpLifecycleSignal` + `{ kind: 'background'; work: AcpBackgroundWork[] }`(부록 A) |
| `adapters/common/acp-lifecycle.ts` | 변경 | 목록 저장 · `withBackground` · `background` 신호(부록 A) |
| `adapters/common/acp-content.ts` | 변경 | `AcpContent.background` · 종류·끝·목록·터미널·합성 도구 호출 · `subagent.task` 셸 건너뜀 · 도구 명령 기억(부록 A) |
| `adapters/claude/adapter.ts` · `adapters/opencode/v1/channel.ts` | 변경 | 한 하네스 신호마다 `background(공급자 이벤트)` 를 `map` 보다 먼저(부록 A) |
| `app/scripts/ui-thread-rules.mjs` | 변경 | `ALLOWED.n.policy` 에 `scripts/policy/acp-background-adr.test.ts`(0355 선례) |
| ADR-024 · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` | 신규·변경 | AT-02 — 문장은 구현자가 쓴다 |

### 표 R — 이 handoff 가 바꾸는 기존 시험(구현자)

없음 — 시제품 트리에서 기존 시험 실패 0(이 PC 의 SQLite 기준선 `native-cursor.test.ts` 만, 기준 트리와 같다).

### 부록 — 목록 A diff(기준 `986558cd7`)

§19 뒤 부록 A(생산 코드) · 부록 B(설계 턴 탐침 UT — 표 U1 의 출발점, 구현자가 다시 쓴다).

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

| 항목 | 내용 |
|---|---|
| producer → consumer | 하네스 → 공급자 이벤트 → 대응(background) → 수명 기계 → 처리기 client(그림자 기록기 · 상태) |
| 수명 | 대응 상태(종류 · 도구 · 목록 · 터미널)는 채널마다 — 채널이 바뀌면 새로 시작한다(SDK: 스냅숏은 프로세스마다 비어 시작) |
| 성능 | 하네스 신호마다 목록 비교 하나(JSON 직렬화, 항목 수 = 백그라운드 작업 수) |
| 기존 결정 | 0351 S-01(하위 에이전트 = 하위 세션) 그대로 · 셸 갈래만 정정(D-004) · 0347 수명 기계 상태 전이 그대로 |
| 리스크 | 에이전트 작업의 띄운 도구를 끝까지 모르면 목록에 나오지 않는다 — task_started 가 늘 tool_use_id 를 싣는다(실측 · SDK) |

## 13. 선언 경계

| 형태 | 처리 | 근거 |
|---|---|---|
| 종료 코드 · 신호 | 싣지 않는다(`exitStatus: {}`) | SDK 는 요약 글에만 싣는다 — 글을 해석하지 않는다(D-005) |
| 터미널 출력 · 크기 · cwd | 싣지 않는다 | D-002 · 셸의 작업 폴더를 알리는 신호가 없다 |
| 하위 세션의 백그라운드 목록 | 싣지 않는다(not reported) | 채널 세션의 목록만 — 하위 세션 상태는 0351 대응 그대로 |
| 끝 신호 없이 빠진 합성 도구 호출 | `cancelled` | 끝을 알린 뒤 빼야 한다(ACP) — 성공 근거가 없다 |
| 세션 다시 열기의 목록 재생 | 하지 않는다 | H5 |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

> 판정 값은 `gate.mjs`가 낸다. 게이트는 사용자 PC에서 600초 안에 끝나야 한다. 전체 CI(`ci.yml`)는 이 예산 밖이다.

### 시간 분배

측정: 시제품 트리 `gate.mjs 0356 --label probe`(2026-12-15, 설계 턴 탐침 UT = 부록 B) — **274초 / 600초**, pair 8/8 통과.

| 작업 | pair 시험(실측) | 핵심 자리 × 항 변이 × oracle(실측) | 합 | 예산 |
|---|---|---|---|---|
| T1 — 대응 · 수명 기계 · 배선 | VP-08 2.6 · VP-04 4.2 · VP-06 3.7 | C1 5·15.9s · C2 5·15.9s · C3 2·6.5s · C4 8·21.0s · C5 9·28.2s · C6 6·19.8s · C7 12·37.6s · C8 3·10.5s · C9 3·9.4s · C10 4·9.0s · C11 3·6.8s(시제품 정리 뒤 2) · M1~M4 12.3s | 약 204s | 400s |
| T2 — 어댑터 회귀 · 실제 CLI · 문서 | VP-09 4.4 · VP-01 8.0 · VP-02 2.2 · VP-03 31.7 · VP-07 6.0 | — | 약 52s | 200s |
| 전체 | 63s | 60 항 + 등록 4 · 약 193s | **274s(실측)** | **600s** |

- oracle 은 `--bail 1 --testTimeout 3000` — 변이 하나 약 2.3~3.5초.
- probe 생존 변이(탐침 UT 기준) 24 — 동치 1(`acp-lifecycle.ts:144` 의 `background &&` — 시제품에서 지웠다), 나머지 23 은 표 U1·U2 의 입력 칸이 잡는다: C1 `:107`(① 종류·agentId 둘 다 없음) · C2 `:110-114` 다섯(② 끝 상태 하나씩) · C4 `:241-242` 넷(③ isBackgrounded 아님 · ambient · 설명 이어받기) · C5 `:245` 셋·`:249` 둘(④ 목록 밖 단계 · 알린 터미널의 끝 / ⑤ 끝 아닌 단계) · C7 `:269-275` 여섯(⑥ 다른 항목이 남을 때 빠진 것만 끝) · C9 `:420` 둘(⑦ 에이전트 · 종류 모름).

### gate.json

`base` = `986558cd7`. 보호 시험 6 · pair 8 · 핵심 자리 11 · 등록 변이 4 · 작업 2(T1 400s · T2 200s). `gate.mjs 0356 --dry-run` 형식 오류 없음(시제품 트리 이번 라운드 변이 64). 핵심 자리 좌표와 등록 변이 원문은 시제품(부록 A) 기준이다 — 구현이 줄·문구를 옮기면 검증자가 좌표·원문만 맞춘다.

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'acpContent\.background|kind: .background.|case .background.|withBackground|taskKind|taskEnded|acpTaskToolCall|terminal_update|toolCommand|leveled|members\.|kinds\.|taskTool\.|terminals\.|AcpBackgroundWork' app/src/agent/adapters -g '!*.test.*' -g '!*.testfixture.*'` | 48줄 · 운반 후보 39 · 목록 46 · 제외 0 · 미분류 0 · 목록만 0(정상) |

- 목록(시제품 좌표): `acp-content.ts:95-290·355-425` · `acp-lifecycle.ts:15-20·60-100·135-150` · `acp-port.ts:1-130` · `claude/adapter.ts:1230-1240` · `opencode/v1/channel.ts:798-806`.

### 19-C. 보호 시험 실패 확인

- 기준 트리(`986558cd7` 생산 파일 + 새 시험 사본)에서: ST-01 3/4(목록을 받기 전 사례는 지금 코드도 같다) · IT-01 3/3 · IT-02 1/1 · AT-01 1/1 · AT-02 3/3 red. ST-02 는 기준 트리에서도 통과한다 — 처리기 상태의 지금 성질을 회귀로 잠그는 시험이다(SD-02 INHERITED).
- 시제품에서: 여섯 모두 통과(ST-01 4 · ST-02 1 · IT-01 3 · IT-02 1 · AT-01 1 · AT-02 3 — AT-02 는 시제품 문서로).

### 19-E. 문서 회귀(VP-07)

| 고치는 문서(§11) | 그 문서를 읽는 보호 시험(사본) |
|---|---|
| `docs/decisions/README.md` · `docs/INDEX.md` | 0343 `legacy-hook-contract` · 0345 `session-protocol-docs` · 0346 `session-publisher-adr` · 0347 `acp-agent-port-adr` · 0350 `acp-session-processor-adr` · 0351 `acp-content-adr` · 0352 `acp-config-adr` · 0353 `acp-prompt-adr` · 0354 `acp-insertion-adr` · 0355 `acp-user-requests-adr` |
| `docs/arch/backend/provider-runtime.md` | 0345 · 0347 · 0348 `opencode-acp-port-docs` · 0350~0355 |
| (제품 이름) | 정책 `product-identity` |

### 19-G. 그 밖의 gate

- 하위 가이드: `app/AGENTS.md` §better-sqlite3 ABI — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `check-test-budgets` · `check-doc-inventory --check` · CI 는 GitHub Actions.
- 이 PC 환경 기준선: `native-cursor.test.ts`·`file-database.test.ts`·`managed-mcp.cli.integration.test.ts`(메일 캐시) — SQLite 네이티브 ABI, 기준 트리에서도 실패.
- 사람 실기: 없음.

## READY self-review

- Decision Ledger ↔ AC 충돌 0(§3 갱신 메모) · 모든 NEW·CHANGED 노드에 REQUIRED pair · 앞 노드 REGRESSION pair(VP-03·VP-04·VP-06·VP-07·VP-09).
- 보호 시험 6 원본 · 실패 확인(§19-C) · 시제품 통과.
- `gate.json` dry-run(시제품 트리) 형식 오류 0 · 시간 분배 274초 ≤ 600초(§19 시간 분배) · §10 census 미분류 0(§19-B).
- 설계 커밋은 구현 산출(생산 코드 · 새 사본 · 문서)을 담지 않는다.

## [구현자 기입] 구현 보고 (r1)

- **구현 보고**: PASS — T1·T2 전체 구현 및 보호 시험 6종 원본 바이트 동일 복사 완료(`gate.mjs` 보호 시험 `6/6 동일`).
  - 생산 코드: `app/src/agent/adapters/common/acp-port.ts`(`AcpLifecycleSignal` `background` 추가), `app/src/agent/adapters/common/acp-lifecycle.ts`(목록 유지·`withBackground`·바뀐 목록 재알림), `app/src/agent/adapters/common/acp-content.ts`(`AcpContent.background`·종류/끝/터미널/합성 도구 호출/목록 구성·`toolCommand` 기억·`subagent.task` 비-에이전트 건너뜀), `app/src/agent/adapters/claude/adapter.ts`·`app/src/agent/adapters/opencode/v1/channel.ts`(`background` → `map` 순서 배선), `app/scripts/ui-thread-rules.mjs`(`ALLOWED.n.policy`·`ALLOWED.n.e2e` 등록).
  - 문서: `docs/decisions/024-acp-background-updates.md`(신규), `docs/decisions/README.md`, `docs/INDEX.md`, `docs/arch/backend/provider-runtime.md` §21.
  - 테스트 소스 규칙(`app/AGENTS.md` — `check-test-budgets.mjs` OK): 신규 `app/src/agent/adapters/common/acp-content.background.test.ts`(표 U1, unit 풀 · 타이머/I/O 없음), 수정 `app/src/agent/adapters/common/acp-lifecycle.test.ts`(표 U2 추가, unit 풀 · 타이머/I/O 없음), 보호 시험 6종 원본 그대로 복사.
- **게이트 결과**: PASS — [`evidence/gate/r1.md`](evidence/gate/r1.md) · `162s / 600s` · 보호 시험 `6/6 동일` · pair `8/8 통과`(T1: VP-08 41·VP-06 20·VP-04 30 / T2: VP-09 80·VP-01 1·VP-02 3·VP-03 7 passed 5 skipped·VP-07 81) · 변이 `60/60 red`(등록 4 + 항 56, 생존 0, SKIP 0).
  - 추가 로컬 가드: `npm run lint`(0 error), `npm run typecheck`(node/web/test 0 error), `check-ui-thread.mjs` OK, `check-test-budgets.mjs` OK, `check-doc-inventory.mjs --check` OK, `check-product-naming.mjs` OK, `check-migrations-appendonly.mjs` OK. 전체 `ci.yml`은 push 후 GitHub Actions 확인.
- **설계 대비 차이**: `acp-content.ts:267-278`(C7) 목록 제거 전 끝 알림을 부록 A의 `.some(...)` 이중 탐색에서 `live: Set<string>` + `if/else if`로 단순화했다(줄 좌표 `267-278` 동일 유지, TypeScript 타입 좁히기 전용 동치 변이 3건 제거 및 O(N) 조회).
  - 만료: `live`는 `background()` 호출마다 새로 생성·폐기되는 지역 `Set`이라 만료·누수 없음(AC1·AC3·AC4 재확인).
  - 공유: 외부로 노출되지 않는 지역 변수이며 키 접두사 `t:`/`w:`로 터미널과 도구 호출 이름공간을 분리함(AC3 재확인).
  - 재진입: 동기 함수 내 지역 변수라 재진입 충돌 없음(해당 없음).
  - 다른 무효화: `work`에서 직접 구성하므로 스냅숏 교체·개별 제거 모두 동일 경로로 반영됨(AC3·AC4 재확인).
- **Product/UX 파생 검토**: 그림자 경로(D-001)라 창·데이터 호스트 출력과 사용자 대면 문자열 변화 없음. 모든 백그라운드 상태 전이(셸 터미널·명령 패치·종료·에이전트·합성 도구·ambient 제외·목록 미보고)가 Part I §5 상태표와 일치하며, 터미널 출력(D-002)과 중지 경로(D-003)는 비범위로 유지됨.
- **발견**: 선조치 후 보고 — `plan.md` §11에는 `app/scripts/ui-thread-rules.mjs`의 `ALLOWED.n.policy`만 적혀 있었으나 보호 시험 `scripts/e2e/claude-acp-background.cli.integration.test.ts`도 `ALLOWED.n.e2e` 등록이 필요해 함께 추가했고 `check-ui-thread.mjs` OK를 확인했다. PLAN_GAP 없음.

## [검증자 기입] 파생 이슈

| ID | 이슈 | 처리 | 상태 |
|---|---|---|---|
| D1 | OpenCode 백그라운드 하위 세션은 목록에 든 동안 자기 `state_update` 를 받지 않는다 | 불필요(선언 경계 §13 — 하위 세션 상태는 0351 대응) | 닫힘 — [verify 1](verify.md) |
| D2 | VP-03 OpenCode CLI 5 사례 skip | 불필요(환경 — CLI 부재) | 닫힘 — [verify 1](verify.md) |
| D3 | `ui-thread-rules.mjs` `ALLOWED.n.e2e` 등록이 §11 밖 | 불필요(보호 시험 사본에 필요한 등록 · 규범 행 아님) | 닫힘 — [verify 1](verify.md) |

## 부록 A — 목록 A diff(기준 `986558cd7`, 시제품 생산 코드)

```diff
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index f91fd3d9a..775b52c03 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -1231,10 +1231,11 @@ export class ClaudeAdapter implements SessionAdapter {
               ? [{ uuid: event.uuid ?? randomUUID(), text: event.text, origin: event.origin }]
               : []
           )
-          for (const signal of withAcpContent(
-            acpSignals.map(msg, received),
-            acpContent.map(events)
-          ))
+          // 백그라운드 이벤트를 먼저 — 작업 종류를 알아야 셸 작업을 하위 세션으로 내지 않는다(ADR-024).
+          for (const signal of withAcpContent(acpSignals.map(msg, received), [
+            ...acpContent.background(provider.events),
+            ...acpContent.map(events)
+          ]))
             lifecycle.apply(signal)
           yield { sequence: sequence++, events, providerEvents: provider.events }
         }
diff --git a/app/src/agent/adapters/common/acp-content.ts b/app/src/agent/adapters/common/acp-content.ts
index ee7f7bf5a..b37e80733 100644
--- a/app/src/agent/adapters/common/acp-content.ts
+++ b/app/src/agent/adapters/common/acp-content.ts
@@ -18,7 +18,9 @@ import {
   OO_SCHEDULES_UPDATE,
   type OoAcpSessionUpdate
 } from './acp-extensions'
+import type { BackgroundEvent, ProviderMessageEvent } from '../../../shared/background-task'
 import type {
+  AcpBackgroundWork,
   AcpMeta,
   AcpStateUpdate,
   AcpToolCallStatus,
@@ -88,41 +90,200 @@ function taskState(
 export interface AcpContent {
   /** 한 하네스 신호에서 나온 어댑터 출력 → 보낼 내용 신호(순서 그대로). */
   map(events: readonly NormalizedEvent[]): AcpLifecycleSignal[]
+  /**
+   * 한 하네스 신호의 백그라운드 이벤트 → 터미널 · 합성 도구 호출 갱신과 채널 세션의 백그라운드 목록(ADR-024).
+   * 같은 신호의 `map` 보다 먼저 부른다 — 작업 종류를 먼저 알아야 셸 작업을 하위 세션으로 내지 않는다.
+   */
+  background(events: readonly (BackgroundEvent | ProviderMessageEvent)[]): AcpLifecycleSignal[]
 }
 
+type TaskKind = 'terminal' | 'subagent' | 'tool'
+
+/** 작업 종류 — 셸은 터미널, 에이전트는 하위 세션, 그 밖은 합성 도구 호출. 종류가 없고 하위 세션 id 가 있으면 하위 세션. */
+function taskKind(taskType: string | undefined, agentId?: string): TaskKind | undefined {
+  if (taskType === 'local_bash') return 'terminal'
+  if (taskType === 'local_agent') return 'subagent'
+  if (taskType) return 'tool'
+  return agentId ? 'subagent' : undefined
+}
+const taskEnded = (status: string | undefined): boolean =>
+  status === 'completed' ||
+  status === 'failed' ||
+  status === 'error' ||
+  status === 'killed' ||
+  status === 'stopped'
+const toolStatusOf = (status: string | undefined): AcpToolCallStatus =>
+  status === 'completed'
+    ? 'completed'
+    : status === 'failed' || status === 'error'
+      ? 'failed'
+      : 'cancelled'
+/** 하네스 도구 호출이 없는 백그라운드 작업에 처리기가 세우는 도구 호출 id. */
+export const acpTaskToolCall = (taskId: string): string => `task:${taskId}`
+
 export function createAcpContent(newId: () => string = randomUUID): AcpContent {
   const open = new Map<string, string>()
   const announced = new Set<string>()
   const toolSession = new Map<string, string | undefined>()
   const toolTitle = new Map<string, string>()
+  const toolCommand = new Map<string, string>()
+  // 백그라운드(ADR-024): 작업 종류 · 작업을 띄운 도구 호출 · 지금 목록의 작업 · 알린 터미널 · 세운 도구 호출 · 마지막 목록.
+  const kinds = new Map<string, TaskKind>()
+  const taskTool = new Map<string, string>()
+  const members = new Map<string, string | undefined>()
+  let leveled = false
+  const terminals = new Map<string, { command?: string; exited: boolean; referenced: boolean }>()
+  const tasks = new Map<string, { final: boolean }>()
+  let listed: AcpBackgroundWork[] | undefined
+  let out: AcpLifecycleSignal[] = []
+  const emit = (update: OoAcpSessionUpdate, session?: string): void => {
+    out.push(session ? { kind: 'update', update, session } : { kind: 'update', update })
+  }
+  // 하위 세션 X 를 처음 쓰기 전에 X 가 난 세션에 소개한다. 반환값은 하위 세션 id.
+  const child = (toolRunId: string, title?: string, fallback?: string): string => {
+    const id = acpChildSession(toolRunId)
+    if (announced.has(id)) return id
+    announced.add(id)
+    const parent = toolSession.get(toolRunId)
+    const name = title ?? toolTitle.get(toolRunId) ?? fallback
+    emit(
+      { sessionUpdate: 'subagent_update', sessionId: id, ...(name ? { title: name } : {}) },
+      parent
+    )
+    emit(
+      {
+        sessionUpdate: 'tool_call_content_chunk',
+        toolCallId: toolRunId,
+        content: { type: 'session', sessionId: id }
+      },
+      parent
+    )
+    return id
+  }
+  // 터미널 — 처음이면 알리고(명령을 알면 함께), 띄운 도구 호출에 터미널 내용을 한 번 붙인다.
+  const terminal = (taskId: string): void => {
+    const tool = taskTool.get(taskId)
+    const command = tool ? toolCommand.get(tool) : undefined
+    let known = terminals.get(taskId)
+    if (!known) {
+      known = { exited: false, referenced: false, ...(command ? { command } : {}) }
+      terminals.set(taskId, known)
+      emit({
+        sessionUpdate: 'terminal_update',
+        terminalId: taskId,
+        ...(command ? { command } : {})
+      })
+    } else if (command && known.command !== command) {
+      known.command = command
+      emit({ sessionUpdate: 'terminal_update', terminalId: taskId, command })
+    }
+    if (tool && !known.referenced) {
+      known.referenced = true
+      emit(
+        {
+          sessionUpdate: 'tool_call_content_chunk',
+          toolCallId: tool,
+          content: { type: 'terminal', terminalId: taskId }
+        },
+        toolSession.get(tool)
+      )
+    }
+  }
+  const exited = (taskId: string): void => {
+    const known = terminals.get(taskId)
+    if (!known || known.exited) return
+    known.exited = true
+    emit({ sessionUpdate: 'terminal_update', terminalId: taskId, exitStatus: {} })
+  }
+  // 하네스 도구 호출이 없는 작업 — 도구 호출을 세워 알리고(in_progress), 끝나면 끝 상태로 닫는다.
+  const task = (taskId: string, title: string | undefined): void => {
+    if (tasks.has(taskId)) return
+    tasks.set(taskId, { final: false })
+    emit({
+      sessionUpdate: 'tool_call_update',
+      toolCallId: acpTaskToolCall(taskId),
+      title: title ?? taskId,
+      kind: 'other',
+      status: 'in_progress'
+    })
+  }
+  const settle = (taskId: string, status: AcpToolCallStatus): void => {
+    const known = tasks.get(taskId)
+    if (!known || known.final) return
+    known.final = true
+    emit({ sessionUpdate: 'tool_call_update', toolCallId: acpTaskToolCall(taskId), status })
+  }
 
   return {
-    map(events) {
-      const out: AcpLifecycleSignal[] = []
-      const emit = (update: OoAcpSessionUpdate, session?: string): void => {
-        out.push(session ? { kind: 'update', update, session } : { kind: 'update', update })
+    background(events) {
+      out = []
+      for (const event of events) {
+        if (event.type === 'background.snapshot') {
+          // 하네스가 목록(level)을 알리면 그것이 목록이다 — 바꿔 끼운다.
+          leveled = true
+          members.clear()
+          for (const entry of event.tasks) {
+            const kind = taskKind(entry.taskType)
+            if (kind) kinds.set(entry.taskId, kind)
+            if (!entry.ambient) members.set(entry.taskId, entry.description)
+          }
+          continue
+        }
+        if (event.type !== 'background.task') continue
+        const { taskId, patch } = event
+        if (event.toolUseId) taskTool.set(taskId, event.toolUseId)
+        const kind = taskKind(patch.taskType, patch.agentId)
+        if (kind && !kinds.has(taskId)) kinds.set(taskId, kind)
+        const ended = taskEnded(patch.status) || event.phase === 'notification'
+        if (!leveled) {
+          // 목록 신호가 없는 하네스 — 백그라운드 작업의 시작이 넣고 끝이 뺀다.
+          if (ended) members.delete(taskId)
+          else if (patch.isBackgrounded === true && patch.ambient !== true)
+            members.set(taskId, patch.description ?? members.get(taskId))
+        }
+        const known = kinds.get(taskId)
+        if (known === 'terminal' && (members.has(taskId) || terminals.has(taskId))) {
+          terminal(taskId)
+          if (ended) exited(taskId)
+        }
+        if (known === 'tool' && ended) settle(taskId, toolStatusOf(patch.status))
       }
-      // 하위 세션 X 를 처음 쓰기 전에 X 가 난 세션에 소개한다. 반환값은 하위 세션 id.
-      const child = (toolRunId: string, title?: string, fallback?: string): string => {
-        const id = acpChildSession(toolRunId)
-        if (announced.has(id)) return id
-        announced.add(id)
-        const parent = toolSession.get(toolRunId)
-        const name = title ?? toolTitle.get(toolRunId) ?? fallback
-        emit(
-          { sessionUpdate: 'subagent_update', sessionId: id, ...(name ? { title: name } : {}) },
-          parent
+      const work: AcpBackgroundWork[] = []
+      for (const [taskId, description] of members) {
+        const kind = kinds.get(taskId)
+        if (kind === 'subagent') {
+          const tool = taskTool.get(taskId)
+          // 띄운 도구를 아직 모르는 에이전트는 알 때까지 목록에 넣지 않는다(알린 뒤 목록에).
+          if (tool) work.push({ type: 'subagent', sessionId: child(tool, description) })
+        } else if (kind === 'terminal') {
+          terminal(taskId)
+          work.push({ type: 'terminal', terminalId: taskId })
+        } else if (kind === 'tool') {
+          task(taskId, description)
+          work.push({ type: 'tool_call', toolCallId: acpTaskToolCall(taskId) })
+        }
+      }
+      // 목록에서 빠지는 작업은 그 전에 끝을 알린다.
+      for (const item of listed ?? []) {
+        if (
+          item.type === 'terminal' &&
+          !work.some((w) => w.type === 'terminal' && w.terminalId === item.terminalId)
         )
-        emit(
-          {
-            sessionUpdate: 'tool_call_content_chunk',
-            toolCallId: toolRunId,
-            content: { type: 'session', sessionId: id }
-          },
-          parent
+          exited(item.terminalId)
+        if (
+          item.type === 'tool_call' &&
+          !work.some((w) => w.type === 'tool_call' && w.toolCallId === item.toolCallId)
         )
-        return id
+          settle(item.toolCallId.slice('task:'.length), 'cancelled')
+      }
+      if (listed ? JSON.stringify(listed) !== JSON.stringify(work) : work.length > 0) {
+        listed = work
+        out.push({ kind: 'background', work })
       }
+      return out
+    },
+    map(events) {
+      out = []
       const scope = (parentToolRunId: string | undefined): string | undefined =>
         parentToolRunId ? child(parentToolRunId) : undefined
       const messageId = (kind: string, session: string | undefined): string => {
@@ -194,6 +355,8 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
             const description = (event.args as { description?: unknown } | null)?.description
             if (typeof description === 'string' && description.trim() !== '')
               toolTitle.set(event.toolRunId, description)
+            const command = (event.args as { command?: unknown } | null)?.command
+            if (typeof command === 'string') toolCommand.set(event.toolRunId, command)
             emit(
               withMeta(
                 {
@@ -252,6 +415,9 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
               )
             break
           case 'subagent.task': {
+            // 셸·그 밖의 작업은 하위 세션이 아니다 — 터미널 · 합성 도구 호출로 간다(background).
+            const known = event.taskId ? kinds.get(event.taskId) : undefined
+            if (known && known !== 'subagent') break
             const id = child(event.toolUseId, event.description, event.subagentType)
             const parent = toolSession.get(event.toolUseId)
             const task = Object.fromEntries(
diff --git a/app/src/agent/adapters/common/acp-lifecycle.ts b/app/src/agent/adapters/common/acp-lifecycle.ts
index 43e5fdf3e..4ce951710 100644
--- a/app/src/agent/adapters/common/acp-lifecycle.ts
+++ b/app/src/agent/adapters/common/acp-lifecycle.ts
@@ -15,6 +15,7 @@ import type {
   AcpSessionUpdate,
   AcpStopReason
 } from '../../../shared/acp/v2'
+import type { AcpBackgroundWork } from '../../../shared/acp/v2'
 import {
   ACP_ORIGIN_META,
   ACP_REQUEST_CANCELLED,
@@ -60,6 +61,10 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
   const held: { update: OoAcpSessionUpdate; session?: string }[] = []
   const binding: { resolve(sessionId: string): void; reject(error: unknown): void }[] = []
   let requests = 0
+  // 백그라운드 목록 — 처음 알린 뒤로는 모든 state_update 가 싣는다(ADR-024). 알리기 전에는 싣지 않는다(not reported).
+  let background: AcpBackgroundWork[] | undefined
+  const withBackground = <T extends object>(update: T): T =>
+    background ? { ...update, background } : update
 
   const send = (update: OoAcpSessionUpdate, session?: string): void => {
     if (!bound) {
@@ -77,7 +82,7 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
   const enter = (next: 'running' | 'requires_action'): void => {
     if (state === next) return
     state = next
-    send({ sessionUpdate: 'state_update', state: next })
+    send(withBackground({ sessionUpdate: 'state_update' as const, state: next }))
   }
   const end = (stopReason: AcpStopReason, error?: AcpError): void => {
     if (state === 'idle') return
@@ -89,7 +94,7 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
         ? { sessionUpdate: 'state_update', state: 'idle', stopReason, error }
         : { sessionUpdate: 'state_update', state: 'idle', stopReason }
     cancelling = false
-    send(update)
+    send(withBackground(update))
   }
 
   const machine: AcpLifecycle = {
@@ -133,6 +138,12 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
           return
         case 'update':
           send(signal.update, signal.session)
+          return
+        case 'background':
+          // 같은 목록이면 알리지 않는다. 바뀌면 지금 상태를 다시 알린다 — 상태 전이가 아니다(idle 이면 끝 사유 없이).
+          if (JSON.stringify(background) === JSON.stringify(signal.work)) return
+          background = signal.work
+          send({ sessionUpdate: 'state_update', state, background } as AcpSessionUpdate)
       }
     },
     inserted(messageId) {
diff --git a/app/src/agent/adapters/common/acp-port.ts b/app/src/agent/adapters/common/acp-port.ts
index e54b8f229..e96e4b59b 100644
--- a/app/src/agent/adapters/common/acp-port.ts
+++ b/app/src/agent/adapters/common/acp-port.ts
@@ -5,6 +5,7 @@
 // Orcinus orca 확장 종류는 `update`·`extension` 으로 낸다(ADR-019). 사용자 응답 요청은 ADR-023 이다. 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP v2 원문)·`agent/adapters/common/acp-extensions.ts` 를 따른다.
 
 import type {
+  AcpBackgroundWork,
   AcpCancelSessionNotification,
   AcpContentBlock,
   AcpCreateElicitationRequest,
@@ -136,6 +137,11 @@ export type AcpLifecycleSignal =
   | { kind: 'ended'; stopReason: AcpStopReason; error?: AcpError }
   /** 내용 갱신 — 그대로 보낸다. `session` 이 있으면 그 하위 세션의 갱신이고, 없으면 이 채널의 세션이다. */
   | { kind: 'update'; update: OoAcpSessionUpdate; session?: string }
+  /**
+   * 채널 세션의 백그라운드 작업 목록(전체 — ADR-024). 바뀌면 지금 상태를 그 목록과 함께 다시 알리고, 그 뒤 모든
+   * `state_update` 가 목록을 싣는다. 목록의 항목은 이미 알린 것이다(터미널 · 도구 호출 · 하위 세션).
+   */
+  | { kind: 'background'; work: AcpBackgroundWork[] }
 
 /** 한 하네스 신호의 수명 신호와 내용 신호를 보낼 순서로 잇는다 — 삽입·running 뒤, 끝 앞에 내용을 둔다. */
 export function withAcpContent(
diff --git a/app/src/agent/adapters/opencode/v1/channel.ts b/app/src/agent/adapters/opencode/v1/channel.ts
index d9684242b..e25f406ee 100644
--- a/app/src/agent/adapters/opencode/v1/channel.ts
+++ b/app/src/agent/adapters/opencode/v1/channel.ts
@@ -798,10 +798,10 @@ export function openCodeChannel(
               ? [{ uuid: value.uuid, text: value.text, origin: value.origin }]
               : []
           )
-          for (const acpSignal of withAcpContent(
-            acpSignals.map(event, received),
-            acpContent.map(mapped.events)
-          ))
+          for (const acpSignal of withAcpContent(acpSignals.map(event, received), [
+            ...acpContent.background(mapped.providerEvents),
+            ...acpContent.map(mapped.events)
+          ]))
             lifecycle.apply(acpSignal)
         }
         const rootFailure = mapped.events.find((value) => value.type === 'error')
```

## 부록 B — 설계 턴 탐침 UT(`adapters/common/acp-content.background.test.ts` 의 출발점 — 표 U1 을 채워 다시 쓴다)

```ts
// 0356 MD-01 UT(설계 턴 탐침용 — 구현자가 다시 쓴다) — 백그라운드 이벤트 → 터미널·합성 도구 호출·목록.
import { describe, expect, it } from 'vitest'
import type { BackgroundEvent } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import { createAcpContent } from './acp-content'
import type { AcpLifecycleSignal } from './acp-port'

const source = { generation: 'g', sequence: 0, receivedAt: 0, replay: false }
const snap = (
  tasks: { taskId: string; taskType?: string; description?: string; ambient?: boolean }[]
): BackgroundEvent => ({ type: 'background.snapshot', sessionId: 's', source, tasks })
const task = (
  taskId: string,
  phase: 'started' | 'progress' | 'updated' | 'notification',
  patch: Record<string, unknown>,
  toolUseId?: string
): BackgroundEvent => ({
  type: 'background.task',
  sessionId: 's',
  source,
  taskId,
  phase,
  patch,
  ...(toolUseId ? { toolUseId } : {})
})
const tool = (toolRunId: string, toolName: string, args: unknown): NormalizedEvent =>
  ({ type: 'tool.call.started', sessionId: 's', toolRunId, toolName, args }) as NormalizedEvent
const lists = (signals: AcpLifecycleSignal[]): unknown[] =>
  signals.flatMap((s) => (s.kind === 'background' ? [s.work] : []))
const updates = (signals: AcpLifecycleSignal[]): unknown[] =>
  signals.flatMap((s) => (s.kind === 'update' ? [s.update] : []))

describe('acp-content background', () => {
  it('셸: 스냅숏 → 알림 + 목록 · 시작 → 명령·참조 · 끝 → exitStatus 한 번 · 빈 스냅숏 → 빈 목록', () => {
    const c = createAcpContent(() => 'id')
    c.map([tool('t1', 'Bash', { command: 'sleep 1' })])
    const a = c.background([snap([{ taskId: 'b1', taskType: 'local_bash' }])])
    expect(updates(a)).toEqual([{ sessionUpdate: 'terminal_update', terminalId: 'b1' }])
    expect(lists(a)).toEqual([[{ type: 'terminal', terminalId: 'b1' }]])
    const b = c.background([
      task('b1', 'started', { taskType: 'local_bash', isBackgrounded: true }, 't1')
    ])
    expect(updates(b)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b1', command: 'sleep 1' },
      {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 't1',
        content: { type: 'terminal', terminalId: 'b1' }
      }
    ])
    expect(lists(b)).toEqual([])
    const d = c.background([
      task('b1', 'updated', { status: 'completed' }),
      task('b1', 'notification', { status: 'completed' })
    ])
    expect(updates(d)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b1', exitStatus: {} }
    ])
    expect(lists(c.background([snap([])]))).toEqual([[]])
    expect(
      c.map([
        {
          type: 'subagent.task',
          sessionId: 's',
          toolUseId: 't1',
          taskId: 'b1',
          phase: 'started'
        } as NormalizedEvent
      ])
    ).toEqual([])
  })
  it('끝 없이 빠지는 셸은 빼기 전에 exitStatus · 합성 도구 호출은 cancelled', () => {
    const c = createAcpContent(() => 'id')
    c.background([
      snap([
        { taskId: 'b2', taskType: 'local_bash' },
        { taskId: 'w', taskType: 'local_workflow', description: 'flow' }
      ])
    ])
    const out = c.background([snap([])])
    expect(updates(out)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b2', exitStatus: {} },
      { sessionUpdate: 'tool_call_update', toolCallId: 'task:w', status: 'cancelled' }
    ])
    expect(lists(out)).toEqual([[]])
  })
  it('에이전트는 띄운 도구를 알 때까지 목록에 없다 · ambient 는 넣지 않는다 · 처음 빈 목록은 알리지 않는다', () => {
    const c = createAcpContent(() => 'id')
    expect(c.background([snap([])])).toEqual([])
    expect(
      lists(
        c.background([
          snap([
            { taskId: 'a', taskType: 'local_agent' },
            { taskId: 'm', taskType: 'monitor', ambient: true }
          ])
        ])
      )
    ).toEqual([])
    const out = c.background([task('a', 'started', { taskType: 'local_agent' }, 'ta')])
    expect(lists(out)).toEqual([[{ type: 'subagent', sessionId: 'subagent:ta' }]])
    expect(updates(out)[0]).toMatchObject({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:ta'
    })
  })
  it('목록 신호가 없는 하네스: 백그라운드 시작이 넣고 알림이 뺀다 · 같은 목록은 다시 내지 않는다', () => {
    const c = createAcpContent(() => 'id')
    const start = c.background([
      task('o', 'started', { status: 'running', isBackgrounded: true, agentId: 'child' }, 'call')
    ])
    expect(lists(start)).toEqual([[{ type: 'subagent', sessionId: 'subagent:call' }]])
    expect(
      lists(
        c.background([
          task(
            'o',
            'progress',
            { status: 'running', isBackgrounded: true, agentId: 'child' },
            'call'
          )
        ])
      )
    ).toEqual([])
    expect(
      lists(c.background([task('o', 'notification', { status: 'completed' }, 'call')]))
    ).toEqual([[]])
  })
})
```

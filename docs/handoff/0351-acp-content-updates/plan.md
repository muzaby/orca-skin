# Plan — 0351-acp-content-updates

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정·대응표의 정본은 [`design.md`](design.md)(H3b·H4b 설계) — 이 plan 은 그 첫 구현 handoff 의 계약이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0351-acp-content-updates` |
| 작성자 | Claude Code |
| 일자 | 2026-12-13 |
| 매핑 | 재설계 시리즈 H3b·H4b — 보드 `## 새 handoff 후보` H3b·H4b 행 승격. 설계 하나([design.md](design.md)) · 구현 다섯 중 첫째(내용 갱신) |
| 상태 | READY — V1 + ΔV1(구현 r1 PLAN_GAP 3건 정정 · §19-E) + ΔV2(구현 r1.2 PLAN_GAP 정정 · §19-F) |
| 선행 | 0347 · 0348 · 0350 — 모두 verify PASS |
| V mode | `Baseline V` — 내용 대응·확장 종류는 NEW, 처리기 상태의 세션 범위·하네스 신호 대응의 재시도 알림은 CHANGED, 수명 갱신 차례·처리기 응답 중 판단은 INHERITED(REGRESSION pair) |
| 기준 V | `none`(0347 V1·0350 V1 의 포트·처리기 계약을 상속 — `0350:V1@60305a01d`) |
| 이번 V revision | `ΔV2` — AT-01 임시 루트 실경로(D-019). ΔV1 = 확장 타입 위치(D-015) · AT-01 도구(D-016) · OpenCode 배선 IT 와 M7 oracle(D-017) · 목록 B 제목 차례(D-018) |
| 유효 V | `V1 + ΔV1 + ΔV2` |
| gate | `gate.json` · 보호 시험 `tests/` 6파일(ΔV1 +1) · 시간 예산 600초 — 이 PC 시제품 실측 306초(§19) · 구현 r1 226초(Linux, `evidence/gate/r1.md`) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 에이전트 포트는 삽입과 상태(`user_message`·`state_update`)만 낸다(`acp-lifecycle.ts`). 메시지·생각·도구 호출·하위 에이전트·사용량·압축·재시도는 옛 어댑터 출력(NormalizedEvent)으로만 나가, H5(호스트 간 규약 전환)가 실을 ACP 값이 없다.
- 완료 후 달라지는 것: 두 채널이 같은 대응으로 대화 내용을 ACP v2 갱신으로 낸다 — 하위 에이전트는 ACP 하위 세션, 하네스 고유 사실은 Orcinus orca 확장 종류다. 처리기는 하위 세션의 상태를 채널 세션의 응답 중으로 세지 않는다. 옛 출력·표시·저장은 그대로다(그림자).
- 성공 한 문장: 실제 Claude·OpenCode 턴의 그림자 기록이 본문 조각·완성 메시지·도구 호출 시작/완료·하위 세션 소개·사용량·재시도 알림을 ACP 값으로 보여 주고, 화면과 대기 동작은 바뀌지 않는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "헨드오프 350까지 pass 완료됐다. 다음 핸드오프 계획을 이어서 작성하라" · "H3b, h4b 를 한 번에 하는 방향으로 plan 작성" | 라이브 세션 2026-12-13 |
| 명시 결정 | 하위 에이전트 · AskUserQuestion·질문 · 계획 검토: "Orcinus orca의 현재 구현보다 Acp v2 를 충실히 구현하는 형태로 결정하라" · 묶는 방식: "설계 하나 · 구현 여러 개" | 라이브 세션 2026-12-13 |
| 명시 요구 | H3b 범위 — 메시지·생각·도구 호출·하위 에이전트·터미널·사용량·압축·설정 옵션·승인 요청을 ACP 갱신으로, 확장 이름 각각 | 0347 D-001 · 보드 후보 H3b 행 |
| 추론 의도 | 첫 구현은 그림자 내용 갱신이다 — H4b(동작 변경)가 기대는 설정·확정 경로보다 위험이 작고, 하위 세션·확장 이름·처리기 세션 범위를 먼저 정해야 뒤 handoff 가 같은 값을 쓴다 — 추론 | [design.md](design.md) §1 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | H3b·H4b 를 설계 하나([design.md](design.md))로 묶고 구현을 다섯으로 나눈다 — 0351 내용 갱신 · 설정 · H4b 삽입 확정·포트 prompt 제출 · 사용자 응답 요청 · 백그라운드 갱신. 0351 은 내용 갱신이다 | 사용자 결정. 한 게이트에 담으면 600초를 넘는다(이 handoff 하나가 306초) | 사용자 2026-12-13 · 설계 | ACTIVE | — |
| D-002 | 하위 에이전트 = ACP 하위 세션(`subagent_update` · 하위 세션 갱신 · 부모 도구 내용 `session`), AskUserQuestion·질문 = `elicitation/create`, 계획 검토 = `session/request_permission`(kind `switch_mode`) — design S-01·S-02 | "ACP v2 를 충실히" — 0347 D-016 권장안 확정 | 사용자 2026-12-13 | ACTIVE | — |
| D-003 | 하네스 신호 하나의 차례는 running·삽입 → 내용 → 끝(`withAcpContent`). 수명 기계는 내용 신호(`kind: 'update'`)를 그대로 보내고, 세션을 정하기 전에는 하위 세션 것까지 모았다가 차례대로 보낸다 | design S-04 · 0347 D-006 | 설계 | ACTIVE | — |
| D-004 | 메시지·생각·도구 호출·사용량·압축 대응은 design §5 표다. 메시지 id 는 대응이 만든다 — 같은 세션·종류의 열린 id 에 조각이 붙고 완성이 닫으며, 사용량·오류·중단이 모두 버린다. 도구 결과는 실행 안 됨 `cancelled` · 오류 `failed` · 그 밖 `completed`, 종류는 이름 표(대소문자 무시) | design S-03 · ACP tool-calls(상태·종류) | 설계 | ACTIVE | — |
| D-005 | 하위 세션 id 는 `subagent:<부모 toolRunId>` 다. 하위 세션을 처음 쓰기 전(작업 단계 또는 `parentToolRunId` 첫 출현)에 그 도구가 난 세션에 `subagent_update`(제목 = 작업 설명 · 없으면 도구 입력 description) 와 `tool_call_content_chunk {type:'session'}` 을 낸다. 작업 단계: started → 하위 running + 부모 거울, settled → 하위 idle(완료 end_turn · 실패 error(-32603, 요약) · 멈춤 cancelled) + 부모 거울, progress·updated → 부모 `subagent_update` | ACP subagents — 소개가 먼저, 하위 상태는 자기 sessionId, 부모 `state` 는 거울 | 설계 | ACTIVE | — |
| D-006 | ACP 필드가 없는 표시 값은 `_meta["com.orcinus-orca/<필드>"]`(design S-06). 하네스 고유 사실은 확장 종류 `_com.orcinus-orca/schedules` · `_com.orcinus-orca/output_captured` 이고 client 의 선택 메서드 `extension` 으로 간다 — `update` 의 타입은 ACP 원값 그대로다 | design S-05 · ADR-015 결정 6 · 앞 handoff 보호 시험의 client 가 `update` 만 구현한다 | 설계 | ACTIVE | — |
| D-007 | 처리기 상태 추적기는 `subagent_update` 로 소개된 세션의 `state_update` 를 세지 않는다. 확장 갱신은 상태를 바꾸지 않고 안쪽 client 로 간다. 내려간 채널의 늦은 확장 갱신은 그림자로만 간다 | design S-07 · 0350 D-007 의 같은 규칙을 확장에 잇는다 | 설계 | ACTIVE | — |
| D-008 | 재시도 알림: Claude main `system/api_retry` → `notice`(warning · 제목 `재시도 {attempt}/{max_retries}` · 설명 `{error}` + 상태 코드가 수면 ` ({error_status})`). OpenCode root `session.status` retry → running 과 `notice`(warning · `재시도 {attempt}` · 설명 message). foreground 는 바꾸지 않는다 | ACP notice. 재시도 중에도 응답은 진행 중이다 | 설계 | ACTIVE | — |
| D-009 | 그림자 기록기는 종류와 id 만 남긴다 — messageId · toolCallId · 도구 상태 · 소개한 하위 세션(`child`). 본문·입력·출력은 남기지 않는다. 확장은 종류만 | 0347 D-004(본문 없음) | 설계 | ACTIVE | — |
| D-010 | 0347·0348 AT-01(실제 CLI)의 client 는 수명 갱신(`user_message`·`state_update`)만 시간줄에 적는다 — 이 설계 커밋이 원본·사본을 함께 고친다. 내용 갱신은 0351 시험이 본다 | 두 시험이 갱신 열 전체를 단언해 내용 갱신이 생기면 깨진다(시제품 실측 3/4 red). 거르는 고침은 현재 코드에서도 같다 — design S-12 · 0343 ΔV1 선례 | 설계 | ACTIVE | — |
| D-011 | UT 의 "값이 없다" 칸은 `toStrictEqual` 로 본다 — 없는 값은 키를 두지 않는다(`undefined` 키 금지) | 보호 IT 의 `toEqual` 은 `undefined` 키를 같게 본다. 시제품 생존 변이 29개 중 13개가 이 형태다(§19) | 설계 | ACTIVE | — |
| D-012 | 결정 근거는 새 ADR-019. 현재 상태 문서는 `docs/arch/backend/provider-runtime.md`(에이전트 포트 절)·ADR 목록·docs 라우팅. 새 정책·실제 CLI 시험은 `ALLOWED.n`(`policy`·`e2e`)에 등록한다 | ADR 은 고쳐 쓰지 않는다 · 규칙 (n) — 0347 D-014 와 같다 | 설계 | ACTIVE | — |
| D-013 | 핵심 자리의 생존 변이 `TM-acp-session-state.ts:47-if1` 은 동치로 등록한다 | 그 조건은 `update.sessionId` 의 타입 좁히기다 — 지우면 typecheck 가 깨지고 실행 결과는 같다(0347 D-021 원칙) | 시제품 probe | ACTIVE | — |
| D-014 | 이 handoff 밖: 설정 옵션 · 사용자 응답 요청 · 포트 prompt 제출과 삽입 확정 · 백그라운드 목록과 터미널 · 수동 압축 요약의 `compaction_update.summary` · id 의 영속 | design §1·§9 — 각 handoff 와 H5 | 설계 | ACTIVE | — |
| D-015 | 확장 종류 타입·이름·판별(목록 A)은 `app/src/agent/adapters/common/acp-extensions.ts` 에 둔다(목록 A·§9·§11 의 `shared/acp/extensions.ts` 를 대신한다). 보호 시험은 확장 알림 타입을 포트(`AcpClientPort['extension']`)에서 얻어 모듈 위치에 기대지 않는다. 창·데이터 호스트가 확장 값을 쓰게 되면(H5) 그 handoff 가 `shared` 로 옮긴다 | 실행 주체 배치 규칙 (m): 한 주체(`agent`)만 닿는 파일은 `src/shared/` 에 둘 수 없다 — r1 `check-ui-thread` 실패(PLAN_GAP 1) | ΔV1 · 구현 r1 PLAN_GAP | ACTIVE | — |
| D-016 | AT-01 첫 장면의 도구는 작업 폴더에 둔 파일을 읽는 `Read`(kind read)다 | Linux 번들 CLI(0.3.337/2.1.337)는 `Glob`·`Grep` 을 도구 목록에서 뺀다 — 호출하면 `No such tool available`, 결과가 failed 라 AT-01 이 깨지고 M6 이 돌지 않았다(PLAN_GAP 2, 구현자 실측). `Read` 는 두 OS 도구 목록에 다 있다 | ΔV1 · 구현 r1 PLAN_GAP | ACTIVE | — |
| D-017 | OpenCode 채널 배선은 CLI 없이 흉내 연결로 도는 보호 IT-02 가 판정한다(AR-02 · VP-09). M7 의 oracle 은 IT-02 다. 실제 CLI AT-02 는 CLI 가 없으면 건너뛰는 AT 로 남는다(0348 과 같다) | 건너뛴 시험은 통과로 끝나 M7 이 CLI 없는 환경에서 살아남았다(PLAN_GAP 3) | ΔV1 · 구현 r1 PLAN_GAP | ACTIVE | — |
| D-018 | 하위 세션 제목의 차례는 작업 설명 → 도구 입력 description → subagentType 이다(D-005 · 표 C1 그대로). 목록 B 의 `child(event.toolUseId, event.description ?? event.subagentType)` 는 이 차례를 어긴다 — 구현 r1 의 `child(toolRunId, title?, fallback?)`(`0f1515859`)를 정본으로 받는다 | 구현자 보고(설계 대비 차이) — 규칙 칸이 정본이고 목록이 틀렸다 | ΔV1 · 구현 r1 보고 | ACTIVE | — |
| D-019 | AT-01 의 임시 루트는 실경로(`realpathSync.native`)다 — 작업 폴더와 읽을 파일이 긴 이름 경로다 | Windows 러너의 `tmpdir()` 는 8.3 별칭(`RUNNER~1`)이다. 번들 CLI 는 작업 폴더의 실경로로 `Read` 경로를 대조해, 별칭 경로의 파일을 폴더 밖으로 보고 거부한다(`user-rejected` → cancelled — CI `49084929927`, 이 PC 에서 별칭 TEMP 로 재현). 저장소 규약과 같다(`app/scripts/vitest-setup.mjs:27-29`) | ΔV2 · 구현 r1.2 PLAN_GAP | ACTIVE | — |

### 갱신 메모

- 새 결정: D-001~D-014(첫 판). ΔV1: D-015~D-018(구현 r1 PLAN_GAP 3건과 목록 B 정정). ΔV2: D-019(구현 r1.2 PLAN_GAP). 바뀐 결정 없음 — D-006 의 확장 종류·`extension` 메서드는 그대로이고 위치만 D-015 다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-002·D-005 ↔ AC2·AC5 · D-003 ↔ AC1·AC5 · D-004 ↔ AC1·AC4·AC5 · D-006 ↔ AC5 · D-007 ↔ AC6 · D-008 ↔ AC3 · D-010 ↔ AC8 · D-012 ↔ AC7 · D-014 ↔ §6. ΔV1: D-015 ↔ AC7(ADR 이 새 경로) · D-016 ↔ AC1 · D-017 ↔ AC10 · D-018 ↔ 표 C1. ΔV2: D-019 ↔ AC1.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 원인을 겨냥하는가 | 타당 — H5 가 실을 ACP 내용 값이 지금 없다 | `acp-lifecycle.ts` 는 `user_message`·`state_update` 만 만든다 |
| 이미 기존 코드가 충족하는가 | 아니다 — 내용 갱신을 내는 코드 0 | `rg "agent_message" app/src -g '!*.test.*'` → `shared/acp/v2.ts`·`session-events.ts` 타입만 |
| 더 작은 해법 | 하네스마다 따로 대응하는 안보다 어댑터 출력 하나에서 만드는 대응이 작다 — 두 하네스 출력 어휘가 같다 | design S-03 |
| 선행 자료와 코드 대조 | 0345 표의 `output.captured`·`session.schedules` 는 ACP 확장이라고만 적었다 — 이름을 여기서 짓는다. 하위 에이전트 표현은 0347 D-016 이 권장안만 두었다 | 0345 §6 · 0347 D-016 |
| ACTIVE 결정과 충돌 | 0347·0348 AT-01 이 갱신 열 전체를 단언한다 — D-010 으로 거른다. 0345 계약 핀(`AcpMethod`·`AcpSessionUpdateKind`)은 건드리지 않는다(확장 종류를 v2 밖에 둔다 — D-006) | 0347·0348 보호 시험 · 0345 IT-01 |

## 5. 동작 / 사용자 흐름

1. 사용자가 보낸 입력이 하네스에 들어가면 지금처럼 `state_update` running · `user_message` 가 온다(0347·0348).
2. 같은 하네스 신호의 출력은 그 뒤에 내용 갱신으로 온다 — 본문은 조각(`agent_message_chunk`)과 완성(`agent_message`)이 같은 messageId, 도구는 `tool_call_update` 시작 → 완료.
3. 하위 에이전트를 부르면 부모 세션에 하위 세션 소개(`subagent_update` · 도구 내용 `session`)가 먼저 오고, 하위 세션의 갱신은 그 sessionId 로 온다. 처리기는 하위 세션의 상태로 응답 중을 바꾸지 않는다.
4. 응답의 끝에서 사용량(`usage_update`)이 끝(`state_update` idle)보다 먼저 온다(Claude). 예약 목록·산출물 캡처는 확장 갱신이다.
5. 이 모든 갱신은 그림자 기록기(`acp.update` info 로그)에만 간다 — 화면·저장은 옛 출력 그대로다.

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 응답 중 본문 조각 | 열린 메시지 id 로 `agent_message_chunk` | 그림자 로그에 같은 messageId |
| 완성 메시지 | 같은 id 의 `agent_message`, id 를 닫는다 | 다음 조각은 새 id |
| 응답 끝(사용량·오류·중단) | 열린 id 를 모두 버린다 | 다음 응답은 새 id |
| 하위 세션 첫 출현 | 부모 세션에 소개 두 건 → 하위 갱신 | 처리기 응답 중·끝난 구간은 채널 세션 것만 |
| API 재시도 | `notice`, foreground 그대로 | idle 이 끼지 않는다 |
| 채널이 내려간 뒤 늦은 갱신 | 처리기 상태 불변, 그림자로만 | 0350 과 같다 |

### 파생 UX / 엣지케이스

- 세션 id 를 정하기 전(Claude init 전) 내용은 수명 기계가 모았다가 정할 때 차례대로 보낸다.
- 하위 세션 안의 하위 세션은 부모 하위 세션에 소개한다.
- OpenCode 는 사용량이 idle 뒤 이벤트에 실릴 수 있다 — ACP 는 `usage_update` 의 자리를 정하지 않으므로 AT-02 는 그 자리를 단언하지 않는다(시제품 실측).

## 6. 범위 / 비범위

- 범위: 내용 대응(`adapters/common/acp-content.ts`) · 확장 종류(`shared/acp/extensions.ts`) · 포트(`withAcpContent`·`extension`·`update` 신호) · 수명 기계 · 두 채널 배선 · 두 하네스 재시도 알림 · 처리기 추적기 세션 범위 · 그림자 기록 · ADR-019·문서.
- 비범위: D-014 의 항목. 옛 출력·창·저장·턴 조정자는 손대지 않는다.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 설정 옵션 · 사용자 응답 요청 · H4b · 백그라운드 | 아니오 — 같은 포트에 메서드를 더할 뿐이다 | design §1 후속 handoff |
| 하위 세션·메시지 id 의 영속 | **예 — 저장 형식** | H5 가 세션 이벤트 페이로드와 함께 정한다(그때 사용자 결정) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 번들 CLI · 가짜 모델(본문 조각 둘 + Glob 도구 → 본문) When 한 턴 Then 모든 갱신이 채널 세션 것 · 첫째 running · 마지막 idle(end_turn) · 상태 갱신 둘 · 완성 메시지 둘(`looking`·`done`, id 다름) 각각 앞에 같은 id 조각 · 넘긴 입력의 `user_message` 가 첫 조각 앞 · 도구 갱신 둘이 같은 id 로 시작(name Glob · kind search · in_progress · rawInput) → completed · 사용량이 마지막 메시지 뒤, idle 바로 앞 | `tests/claude-acp-content.cli.integration.test.ts` → `app/scripts/e2e/claude-acp-content.cli.integration.test.ts` | `ClaudeAdapter.sendMessage → events() → withAcpContent(acpSignals.map, acpContent.map) → lifecycle.apply → client.update` |
| R-01 | AT-01 / AC2 | Given 가짜 모델이 Agent(general-purpose, 전경) 호출 When 한 턴 Then 부모 세션의 `subagent_update(subagent:<id>)` 가 그 하위 세션의 모든 갱신보다 먼저 · 부모 `tool_call_content_chunk {session}` · 하위 세션 `agent_message` = `child text` · 채널 세션 상태는 running·idle 둘 · 부모 도구 completed | 같음 | 같음 + 하위 프레임(`parent_tool_use_id`) |
| R-01 | AT-01 / AC3 | Given 첫 요청 529 When 한 턴 Then `notice`(warning · `재시도 1/…`)가 첫 조각보다 먼저, 상태 갱신은 둘 | 같음 | `ClaudeAcpSignals.map → claudeRetryNotice` |
| R-01 | AT-02 / AC4 | Given 실제 OpenCode CLI · 가짜 끝점(본문 + glob → 본문) When 한 턴 Then 모든 갱신이 채널 세션 것 · 마지막 idle(end_turn) · 완성 메시지 둘과 같은 id 조각 · `user_message` 가 첫 조각 앞 · 도구 갱신이 한 id 로 시작(name Glob · kind search · `_meta` providerTool glob) → completed, 둘째 메시지 앞 | `tests/opencode-acp-content.cli.integration.test.ts` → `app/scripts/e2e/opencode-acp-content.cli.integration.test.ts` | `openOpenCodeChannel → activity.map → withAcpContent(acpSignals.map, acpContent.map) → lifecycle.apply` |
| AR-01 | IT-01 / AC5 | 어댑터 출력 열 → 알림 열 11 사례(§10 표 IT) | `tests/acp-content.recorded.test.ts` → `app/src/agent/adapters/common/acp-content.recorded.test.ts` | `createAcpContent().map → withAcpContent → createAcpLifecycle` |
| AR-02 | IT-02 / AC10 | ΔV1 — Given 흉내 연결의 OpenCode 채널 When 사용자 메시지 저장 · busy · 본문 조각·완성 · glob 도구 running→completed · retry · idle Then (사용량 빼고) `user_message` · running · 같은 id 조각 둘 · 완성 · 도구 in_progress(Glob · search · `_meta` providerTool glob) → completed · notice(`재시도 2` · overloaded) · idle(end_turn) 차례, 모두 채널 세션 | `tests/opencode-channel.acp-content.test.ts` → `app/src/agent/adapters/opencode/v1/channel.acp-content.test.ts` | `openCodeChannel → activity.map → withAcpContent → lifecycle.apply` |
| SD-01 | ST-01 / AC6 | 소개된 하위 세션의 running 은 응답 중이 아니다 · 하위 idle 은 채널 구간을 끝내지 않는다 · 소개 전 id 는 하위로 보지 않는다 · 확장 갱신은 상태 불변·그림자로, 내려간 채널 것은 그림자로만 | `tests/session-runtime.acp-scope.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-scope.test.ts` | `SessionRuntime.wrapRequest().acpClient → acpState → acpClient(그림자)` |
| R-02 | AT-03 / AC7 | ADR-019 가 결정·포기·invariant 절, 세 경로, 확장 이름 둘과 `subagent:`, ADR-015·017·018·design·plan 링크를 갖고 · ADR 목록·docs 라우팅·`provider-runtime.md` 가 가리킨다 | `tests/acp-content-adr.test.ts` → `app/scripts/policy/acp-content-adr.test.ts` | 문서 |
| (0347·0348 R) | AT / AC8 | REGRESSION — 수명 갱신의 차례(삽입·prompt 응답·접힘·requires_action·cancel)가 그대로다(내용 갱신은 걸러 본다, D-010) | 0347·0348 원본(이 커밋에서 고침) → `app/scripts/e2e/{claude,opencode}-acp-port.cli.integration.test.ts` | 0347·0348 경로 |
| (0350 SD) | ST / AC9 | REGRESSION — 응답 중 판단·구간의 끝이 그대로다 | 0350 사본 `session-runtime.port-state.test.ts`·`session-runtime.acp-state.test.ts` | 0350 경로 |

### AC 검증 주의사항

- AT-01·AT-02 는 메시지·도구의 개수와 상대 차례만 단언하고 CLI 내부 프레임 수(조각 수)는 단언하지 않는다.
- AT-01 하위 에이전트 장면은 권한 모드 `default` 를 넘긴다 — 이 CLI 의 기본 자동 판정이 가짜 모델로는 Agent 도구를 막는다(시제품 실측 "Auto mode could not evaluate this action"). 우회 모드가 아니다(0347 D-015).
- AT-02 는 OpenCode CLI 가 없으면 건너뛴다(CI). 사용자 PC 게이트에서 돈다(0348 과 같다).

## 7-A. V / Trace Matrix

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1~AC4 · design §5 | NEW | — |
| R-02 | R | §7 AC7 · D-012 | NEW | — |
| SD-01 | SD | §5 · D-007 | CHANGED | 0350 SD-01(응답 중 = 포트 상태) — 그 상태를 채널 세션 것으로 좁힌다 |
| AR-01 | AR | §10 · D-003·D-005·D-006 | NEW | — |
| AR-02 | AR | §7 AC10 · D-017 | NEW(ΔV1) | — |
| MD-01 | MD | §10 표 C1 · D-004·D-005 | NEW | — |
| MD-02 | MD | §10 표 C2 · D-007 | CHANGED | 0350 MD-01(`acp-session-state.ts`) |
| MD-03 | MD | §10 표 C5·C6 · D-008 | CHANGED | 0347 MD(`claude/acp-signals.ts`) · 0348 MD-01(`opencode/v1/acp-signals.ts`) |
| (0347 R-01~03 · 0348 R-01~03) | R | 수명 갱신 차례 | INHERITED | 0347·0348 V1 |
| (0350 SD-01) | SD | 응답 중·구간 끝 | INHERITED | 0350 V1 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 · (0347 R) ↔ 0347 AT-01 | REQUIRED · REGRESSION | Claude 채널 → 수명 기계 → client | `tests/claude-acp-content.cli.integration.test.ts` · 0347 사본 | M6 | T2 |
| VP-02 | R-01 ↔ AT-02 · (0348 R) ↔ 0348 AT-01 | REQUIRED · REGRESSION | OpenCode 채널 → 수명 기계 → client | `tests/opencode-acp-content.cli.integration.test.ts` · 0348 사본 | M7 | T2 |
| VP-03 | R-02 ↔ AT-03 | REQUIRED | 문서 | `tests/acp-content-adr.test.ts` | — | T2 |
| VP-09 | AR-02 ↔ IT-02 | REQUIRED(ΔV1) | OpenCode 채널(흉내 연결) → 수명 기계 → client | `tests/opencode-channel.acp-content.test.ts` | M7 | T2 |
| VP-04 | SD-01 ↔ ST-01 · (0350 SD) ↔ 0350 ST·IT | REQUIRED · REGRESSION | 런타임 client → 추적기 → 그림자 | `tests/session-runtime.acp-scope.test.ts` · 0350 사본 둘 | M2 | T1 |
| VP-05 | AR-01 ↔ IT-01 · (0347 AR) ↔ 0347 IT | REQUIRED · REGRESSION | 대응 → 차례 → 수명 기계 | `tests/acp-content.recorded.test.ts` · 0347 `acp-lifecycle.stages.test.ts` | M1·M3~M5 | T1 |
| VP-06 | MD-01 ↔ UT-01 | REQUIRED | `createAcpContent` | 구현자 — `acp-content.test.ts`(§10 표 C1) | C1 | T1 |
| VP-07 | MD-02 ↔ UT-02 · AR-01 ↔ UT(포트·수명 기계) | REQUIRED | 추적기 · `withAcpContent` · 수명 기계 `update` | 구현자 — `acp-session-state.test.ts`·`acp-port.test.ts`·`acp-lifecycle.test.ts`(표 C2~C4) | C2~C4 | T1 |
| VP-08 | MD-03 ↔ UT-03 | REQUIRED | 두 신호 대응 | 구현자 — 두 `acp-signals.test.ts`(표 C5·C6) + 기존 recorded | C5·C6 | T2 |

- `SUPERSEDED`로 분해한 pair: 해당 없음.

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 수명 기계는 `user_message`·`state_update` 만 보내고, 세션 전 갱신을 모은다 | `app/src/agent/adapters/common/acp-lifecycle.ts`(기준 `60305a01d`) |
| Claude 채널은 SDK 메시지마다 출력(`events`)을 만든 뒤 `acpSignals.map` 신호를 넣고 배치를 낸다 — 끝난 뒤 요약·실패 경로도 출력을 낸다 | `claude/adapter.ts` events 루프 · summaries · catch |
| OpenCode 채널은 SSE 이벤트마다 `activity.map` 출력을 만든 뒤 신호를 넣는다 | `opencode/v1/channel.ts` SSE 처리 |
| 두 하네스의 하위 에이전트 출력은 `parentToolRunId` 를 싣는다 — Claude 는 작업 단계(`subagent.task`)도 낸다 | `claude/map.ts` · `opencode/v1/activity.ts:34-42` |
| OpenCode 도구 이름은 어댑터가 정규화한다(glob → Glob, 원래 이름은 `providerTool`) | 시제품 실측(AT-02) |
| Claude `message.completed` 의 `nativeMessageId` 는 SDK 메시지 uuid(블록마다) | `claude/map.ts:368-385` |
| 0350 추적기는 sessionId 를 보지 않는다 | `features/sessions/acp-session-state.ts`(기준) |
| 0345 IT-01 은 `AcpMethod`·`AcpSessionUpdateKind` 를 정확한 집합으로 핀한다 — 확장 종류를 v2 에 더하면 깨진다 | `app/src/shared/acp/v2.contract.test.ts` |
| 0347·0348 AT-01 의 client 는 모든 갱신을 시간줄에 적어 정확한 열을 단언한다 | 두 원본의 `line()` · 시제품 실측 red |
| ACP v2: 하위 세션 소개가 먼저 · 하위 상태는 자기 sessionId · 부모 `state` 거울 · 도구 상태 6값·`content` 교체/조각 덧붙임 · 밑줄 값 = 구현 고유 확장 · 모르는 알림 무시 · `_meta` 에 구현 데이터 | agentclientprotocol.com/protocol/v2 subagents·tool-calls·extensibility(2026-12-13 읽음) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---|---|
| 내용 갱신 생산 자리(기준) | `rg "agent_message\|tool_call_update\|subagent_update" app/src -g '!*.test.*'` | 타입 파일만 | 생산 0 |
| ACP client 구현(시험 밖) | `rg "acpClient\|AcpClientPort" app/src -g '!*.test.*'` | runtime·shadow·state·lifecycle·두 채널 | `extension` 을 받을 자리 셋(runtime·state·shadow) |
| 앞 handoff 보호 시험 중 client 를 만드는 것 | `rg -l "acpClient" docs/handoff/03*/tests` | 0347 4 · 0348 1 · 0350 2 | `update` 만 구현 — `extension` 은 선택이라 그대로 컴파일된다. 갱신 열 전체를 단언하는 것은 0347·0348 AT-01 둘(D-010) |
| §10 자리 census | `site_census.mjs`(§19-B) | 검색 3 · 미분류 0 | — |

### 수치 / 전칭 표현 검산

- "두 채널": 포트를 구현한 어댑터는 Claude·OpenCode 둘(`rg -l "createAcpLifecycle" app/src -g '!*.test.*'` → 2).

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
하네스 신호 → 어댑터 출력(NormalizedEvent) ──────────────▶ 처리기 프레임 → 턴 조정자 → 창·저장
           └→ acp-signals → 수명 기계 → client(추적기 → 그림자): user_message · state_update 만
```

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
하네스 신호 → 어댑터 출력 ─────────────────────────────▶ (그대로)
           ├→ acp-signals(수명 · 재시도 알림) ┐
           └→ acp-content(내용 · 하위 세션 · 확장) ┴→ withAcpContent → 수명 기계 → client.update / client.extension
                                                                     └→ 추적기(채널 세션 상태만) → 그림자
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 내용은 옛 출력만 | 공통 대응이 ACP 내용 갱신을 만든다 | H5 가 실을 값 | AR-01 / VP-05 · `acp-content.ts` |
| data/control flow | 수명 신호만 | 수명 → 내용 → 끝 차례 | 삽입이 첫 출력 앞 | AR-01 / VP-05 · M1 |
| state/contract | client `update` | `update` + 선택 `extension` · 신호 `update` | 확장 종류 분리(D-006) | AR-01 / VP-07 |
| error/lifecycle | 추적기가 모든 세션 상태를 센다 | 소개된 하위 세션 제외 | 하위 세션이 자기 상태를 낸다 | SD-01 / VP-04 · M2 |
| test seam | — | `createAcpContent(newId)` 주입 id | 결정적 시험 | MD-01 / VP-06 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `shared/acp/extensions.ts` | 확장 종류 타입·이름·판별 | 타입 | 포트·대응·수명 기계·추적기 |
| `adapters/common/acp-content.ts` | 어댑터 출력 → 내용 신호 | `NormalizedEvent[]` → `AcpLifecycleSignal[]` | 두 채널 |
| `adapters/common/acp-port.ts` | 신호 타입 · `withAcpContent` · client `extension` | — | 두 채널 · 수명 기계 |
| `adapters/common/acp-lifecycle.ts` | 내용 신호 보내기·모으기 · 확장 분기 | 신호 → client | 두 채널 |
| `features/sessions/acp-session-state.ts` | 채널 세션 상태 · 확장 통과 | 알림 → 상태 | 런타임 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 ↔ UT 입력 칸 |
|---|---|---|---|---|---|---|---|
| MD-01 / VP-06 | 내용 대응 | `acp-content.ts` | 두 채널 | `acp-content.ts:1-350`(목록 B) | §19-B S1 | C1 | 표 C1 |
| MD-02 / VP-07 | 채널 세션 상태 | `acp-session-state.ts` | 런타임 | `:27` · `:38-40` · `:47-48` | §19-B S2·S3 | C2 | 표 C2 |
| AR-01 / VP-07 | 내용 신호 보내기 | `acp-lifecycle.ts` | 두 채널 | `:55-67` · `:126-127` | §19-B S2 | C3 | 표 C3 |
| AR-01 / VP-07 | 차례 | `acp-port.ts` `withAcpContent` | 두 채널 | `:89-95` · 채널 `adapter.ts:1128-1131` · `channel.ts:572-575` | §19-B S1 | C4 · M6·M7 | 표 C4 |
| MD-03 / VP-08 | 재시도 알림 | 두 `acp-signals.ts` | 두 채널 | `claude/acp-signals.ts:56-71`·`:95-97` · `opencode/v1/acp-signals.ts:76-90` | 직접(새 함수·새 분기) | C5·C6 | 표 C5·C6 |
| AR-01 | 끝난 뒤 요약·실패 경로의 내용 | `adapter.ts:1141`·`:1167` | Claude 채널 | 비핵심 — 스트림이 끝난 뒤 남은 출력(예약·요약)이라 처리기 상태·차례에 닿지 않는다. 검증자가 diff 로 본다 | §19-B S1 | — | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle, D-011)

**표 C1 — `acp-content.test.ts`**(보호 IT-01 이 기본 열을 잡는다. 아래는 그 밖 분기 입력이다)

| 규칙 칸 | 입력 칸 |
|---|---|
| 표시 값이 하나도 없으면 `_meta` 키가 없다 | `completed`(nativeMessageId 없음) → `toStrictEqual` 로 `_meta` 부재 |
| 선택 필드는 값이 있을 때만 — 하위 세션 신호의 `session` · 소개의 `title` · 부모 거울의 `state` · usage 의 `used`·`size`·`cost` · 확장의 `pendingWakeup`·`toolCallId`·`artifact` | 각각 값 있음 · 없음 두 입력, 없음은 `toStrictEqual` |
| 정착이 아닌 단계는 status 가 있어도 상태를 내지 않는다 · 정착인데 status 가 없으면 상태가 없다 | progress+status completed · settled(status 없음) |
| 실패 요약이 없으면 메시지는 `subagent failed` | settled failed(summary 없음) |
| 작업 설명이 제목이고, 없으면 도구 입력 description, 그것도 없으면 subagentType | 작업 description ≠ 도구 description · 작업 description 없음 + subagentType |
| 공백뿐인 도구 description 은 제목이 아니다 | description `'  '` |
| 하위 세션의 메시지도 완성이 닫는다 | 같은 하위 세션에서 완성 둘 연속 → id 둘 |
| `parentToolRunId` 없는 도구 결과는 시작한 세션으로, 있으면 그 하위 세션(소개 포함)으로 | 하위에서 시작한 도구의 결과(parent 없음) · 시작 없이 parent 있는 결과 |
| 도구 종류 표 | 표의 이름마다 하나 + 대소문자 바꾼 이름 + 표 밖 이름 |
| 사용량 없는 telemetry 도 열린 id 를 버린다 | delta → telemetry(usage 없음) → delta |

**표 C2 — `acp-session-state.test.ts`**: 소개 뒤 하위 running/idle → foreground·endedSegments 불변 · 채널 세션 running→idle → endedSegments +1 · 확장 갱신 → 상태 불변 · 안쪽 client 로 같은 알림 · 안쪽 `extension` 이 없거나 던져도 던지지 않는다.

**표 C3 — `acp-lifecycle.test.ts`**: ACP 종류는 `update` 로만 · 확장 종류는 `extension` 으로만(둘을 따로 받는 client) · 하위 세션 신호는 그 sessionId · 정하기 전 모은 내용은 정할 때 같은 차례·같은 세션.

**표 C4 — `acp-port.test.ts`**: `withAcpContent` — 끝이 아닌 수명 신호 → 내용 → 끝, 내용 빈 목록 · 끝 없음 · 끝만 각각.

**표 C5 — `claude/acp-signals.test.ts`**: main api_retry → notice(제목 `재시도 2/5`, 설명 `rate_limit (429)`) · `error_status` null → 설명에 괄호 없음 · 하위 프레임(`parent_tool_use_id`)의 api_retry → 없음 · system 의 다른 subtype → 없음 · system 아닌 type 에 subtype api_retry → 없음 · `map` 차례 = running → notice → 삽입 → 끝.

**표 C6 — `opencode/v1/acp-signals.test.ts`**: root retry → running + notice(`재시도 3`, message) · busy → running 만 · 다른 세션의 retry → 없음 · 기존 "retry 도 running 이다" 칸을 이 규칙으로 고친다(§11 표 R).

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/shared/acp/extensions.ts` | 신규 | 목록 A | 타입 |
| `app/src/agent/adapters/common/acp-content.ts` | 신규 | 목록 B | 순수 단위 |
| `app/src/agent/adapters/common/acp-port.ts` · `acp-lifecycle.ts` | 변경 | 목록 C | 순수 단위 |
| `app/src/agent/adapters/claude/acp-signals.ts` · `opencode/v1/acp-signals.ts` | 변경 | 목록 C | 순수 단위 |
| `app/src/agent/adapters/claude/adapter.ts` · `opencode/v1/channel.ts` | 변경 | 목록 C(배선) | 실제 CLI AT |
| `app/src/agent/features/sessions/acp-session-state.ts` · `acp-shadow.ts` · `session-runtime.ts` | 변경 | 목록 C | 단위 · ST |
| `app/scripts/ui-thread-rules.mjs` | 변경 | `ALLOWED.n.policy` 에 `scripts/policy/acp-content-adr.test.ts`, `ALLOWED.n.e2e` 에 두 CLI 시험(0347·0348 행과 같은 모양) | `check-ui-thread` |
| `docs/decisions/019-acp-content-updates.md` · `README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` | 신규·변경 | ADR-019 와 가리키는 줄(AT-03) | AT-03 |

### 표 R — 이 handoff 가 바꾸는 기존 시험

| 시험 | 바꾸는 칸 | 이유 |
|---|---|---|
| `opencode/v1/acp-signals.test.ts` "retry 도 running 이다" | 기대값에 notice 를 더한다 | D-008(시제품 실측 red 1) |
| 0347·0348 AT-01 사본 | 이 설계 커밋이 이미 고쳤다 — 구현자는 손대지 않는다 | D-010 |

### 목록 A — `app/src/shared/acp/extensions.ts`

```ts
// Orcinus orca 의 ACP v2 확장 — 에이전트 포트가 ACP v2 원값에 없는 하네스 고유 사실을 낼 때 쓰는 갱신 종류다.
//
// 이름 규칙은 ADR-015 결정 6(사용자 정의 갱신 종류 `_com.orcinus-orca/<이름>`)이고, ACP v2 확장 규칙(밑줄로
// 시작하는 값은 구현 고유 확장, https://agentclientprotocol.com/protocol/v2/extensibility.md)을 따른다.
// 정할 때의 근거는 ADR-019. 타입·이름 상수·판별 함수만 둔다.

import type { ArtifactRef } from '../artifacts'
import type { SessionSchedule } from '../session-schedules'
import type { AcpMeta, AcpSessionUpdate, AcpToolCallId, AcpUpdateSessionNotification } from './v2'

type Meta = { _meta?: AcpMeta | null }

/** 예약 깨우기 목록(하네스 고유) — 그 세션의 목록 전체를 바꾼다. */
export const OO_SCHEDULES_UPDATE = '_com.orcinus-orca/schedules'
/** 하네스가 만든 산출물 파일을 잡았다 — 산출물 게시는 Orcinus orca 가 한다. */
export const OO_OUTPUT_CAPTURED_UPDATE = '_com.orcinus-orca/output_captured'

export type OoAcpExtensionUpdate =
  | (Meta & {
      sessionUpdate: typeof OO_SCHEDULES_UPDATE
      schedules: SessionSchedule[]
      pendingWakeup?: boolean | null
    })
  | (Meta & {
      sessionUpdate: typeof OO_OUTPUT_CAPTURED_UPDATE
      toolCallId?: AcpToolCallId | null
      artifact?: ArtifactRef | null
    })

/** 에이전트 포트가 내는 세션 갱신 — ACP v2 원값과 Orcinus orca 확장. */
export type OoAcpSessionUpdate = AcpSessionUpdate | OoAcpExtensionUpdate

/** 확장 종류의 `session/update` 알림 — ACP v2 원값 알림과 같은 모양에 확장 갱신을 싣는다. */
export type OoAcpExtensionNotification = Omit<AcpUpdateSessionNotification, 'update'> & {
  update: OoAcpExtensionUpdate
}

/** 갱신 종류가 Orcinus orca 확장인가(밑줄로 시작). */
export const isOoAcpExtension = (update: OoAcpSessionUpdate): update is OoAcpExtensionUpdate =>
  update.sessionUpdate.startsWith('_')
```

### 목록 B — `app/src/agent/adapters/common/acp-content.ts`

```ts
// 대화 내용 → ACP v2 내용 갱신(ADR-019). 하네스를 모른다 — 두 채널이 어댑터 출력(NormalizedEvent)에서
// 같은 규칙으로 갱신을 만든다. 상태는 셋뿐이다: 열린 메시지 id · 소개한 하위 세션 · 도구 호출이 난 세션.
//
// 규칙:
// - 메시지·생각: 조각은 그 세션·종류의 열린 메시지 id 로 붙고, 완성 이벤트가 같은 id 로 내용을 정한 뒤 닫는다.
//   응답의 끝(사용량 · 오류 · 중단)에서 열린 id 를 버린다. id 는 이 대응이 만든다(하네스 id 는 `_meta`).
// - 도구 호출: toolCallId = toolRunId. 시작은 in_progress, 결과는 completed · failed(오류) · cancelled(실행 안 됨),
//   철회는 cancelled. 갱신은 그 도구가 난 세션으로 간다.
// - 하위 에이전트: 부모 도구 호출 X 안의 일은 하위 세션 `subagent:X` 의 갱신이다. 그 세션의 첫 갱신 전에 X 가 난
//   세션에 `subagent_update` 와 X 의 내용 조각 `{ type: 'session' }` 을 먼저 낸다(ACP 소개 규칙).
//   작업 단계(subagent.task)는 하위 세션의 `state_update` 와 부모 쪽 `subagent_update.state` 거울로 낸다.
// - ACP 필드가 없는 표시 값은 같은 이름의 `_meta["com.orcinus-orca/<필드>"]` 에 원형으로 싣는다.
// - 하네스 입력 삽입·끝·오류는 수명 기계가 낸다. 처리기·창이 만드는 이벤트는 포트 밖이다.

import { randomUUID } from 'node:crypto'
import {
  OO_OUTPUT_CAPTURED_UPDATE,
  OO_SCHEDULES_UPDATE,
  type OoAcpSessionUpdate
} from '../../../shared/acp/extensions'
import type {
  AcpMeta,
  AcpStateUpdate,
  AcpToolCallStatus,
  AcpToolKind
} from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import { ACP_INTERNAL_ERROR, type AcpLifecycleSignal } from './acp-port'

const META = 'com.orcinus-orca/'

/** 부모 도구 호출 id → 하위 세션 id. */
export const acpChildSession = (toolRunId: string): string => `subagent:${toolRunId}`

const TOOL_KINDS: Record<string, AcpToolKind> = {
  read: 'read',
  notebookread: 'read',
  edit: 'edit',
  multiedit: 'edit',
  write: 'edit',
  notebookedit: 'edit',
  patch: 'edit',
  grep: 'search',
  glob: 'search',
  ls: 'search',
  list: 'search',
  bash: 'execute',
  bashoutput: 'execute',
  webfetch: 'fetch',
  websearch: 'fetch',
  exitplanmode: 'switch_mode',
  enterplanmode: 'switch_mode'
}

/** 도구 이름 → ACP 도구 종류. 대소문자를 가리지 않고, 표에 없으면 other. */
export function acpToolKind(toolName: string): AcpToolKind {
  return TOOL_KINDS[toolName.toLowerCase()] ?? 'other'
}

const defined = (fields: Record<string, unknown>): [string, unknown][] =>
  Object.entries(fields).filter(([, value]) => value !== undefined)

/** 정의된 값만 `com.orcinus-orca/<이름>` 키로 담는다. 하나도 없으면 undefined. */
function meta(fields: Record<string, unknown>): AcpMeta | undefined {
  const entries = defined(fields)
  return entries.length ? Object.fromEntries(entries.map(([k, v]) => [META + k, v])) : undefined
}
const withMeta = <T extends object>(update: T, fields: Record<string, unknown>): T => {
  const value = meta(fields)
  return value ? { ...update, _meta: value } : update
}

/** 작업 단계 → 하위 세션 상태. started 는 running, 정착은 idle(완료 end_turn · 실패 error · 멈춤 cancelled). */
function taskState(
  event: Extract<NormalizedEvent, { type: 'subagent.task' }>
): AcpStateUpdate | undefined {
  if (event.phase === 'started') return { state: 'running' }
  if (event.phase !== 'settled' || !event.status) return undefined
  if (event.status === 'completed') return { state: 'idle', stopReason: 'end_turn' }
  if (event.status === 'stopped') return { state: 'idle', stopReason: 'cancelled' }
  return {
    state: 'idle',
    stopReason: 'error',
    error: { code: ACP_INTERNAL_ERROR, message: event.summary ?? 'subagent failed' }
  }
}

export interface AcpContent {
  /** 한 하네스 신호에서 나온 어댑터 출력 → 보낼 내용 신호(순서 그대로). */
  map(events: readonly NormalizedEvent[]): AcpLifecycleSignal[]
}

export function createAcpContent(newId: () => string = randomUUID): AcpContent {
  const open = new Map<string, string>()
  const announced = new Set<string>()
  const toolSession = new Map<string, string | undefined>()
  const toolTitle = new Map<string, string>()

  return {
    map(events) {
      const out: AcpLifecycleSignal[] = []
      const emit = (update: OoAcpSessionUpdate, session?: string): void => {
        out.push(session ? { kind: 'update', update, session } : { kind: 'update', update })
      }
      // 하위 세션 X 를 처음 쓰기 전에 X 가 난 세션에 소개한다. 반환값은 하위 세션 id.
      const child = (toolRunId: string, title?: string): string => {
        const id = acpChildSession(toolRunId)
        if (announced.has(id)) return id
        announced.add(id)
        const parent = toolSession.get(toolRunId)
        const name = title ?? toolTitle.get(toolRunId)
        emit(
          { sessionUpdate: 'subagent_update', sessionId: id, ...(name ? { title: name } : {}) },
          parent
        )
        emit(
          {
            sessionUpdate: 'tool_call_content_chunk',
            toolCallId: toolRunId,
            content: { type: 'session', sessionId: id }
          },
          parent
        )
        return id
      }
      const scope = (parentToolRunId: string | undefined): string | undefined =>
        parentToolRunId ? child(parentToolRunId) : undefined
      const messageId = (kind: string, session: string | undefined): string => {
        const key = `${kind}:${session ?? ''}`
        let id = open.get(key)
        if (!id) {
          id = newId()
          open.set(key, id)
        }
        return id
      }
      const close = (kind: string, session: string | undefined): void => {
        open.delete(`${kind}:${session ?? ''}`)
      }

      for (const event of events) {
        switch (event.type) {
          case 'message.delta':
          case 'message.reasoning.delta': {
            const session = scope(event.parentToolRunId)
            const kind = event.type === 'message.delta' ? 'message' : 'thought'
            emit(
              {
                sessionUpdate: kind === 'message' ? 'agent_message_chunk' : 'agent_thought_chunk',
                messageId: messageId(kind, session),
                content: { type: 'text', text: event.delta.text }
              },
              session
            )
            break
          }
          case 'message.completed': {
            const session = scope(event.parentToolRunId)
            const id = messageId('message', session)
            close('message', session)
            emit(
              withMeta(
                {
                  sessionUpdate: 'agent_message' as const,
                  messageId: id,
                  content: [{ type: 'text' as const, text: event.message.text }]
                },
                { nativeMessageId: event.nativeMessageId }
              ),
              session
            )
            break
          }
          case 'message.reasoning': {
            const session = scope(event.parentToolRunId)
            const id = messageId('thought', session)
            close('thought', session)
            emit(
              withMeta(
                {
                  sessionUpdate: 'agent_thought' as const,
                  messageId: id,
                  content: [{ type: 'text' as const, text: event.text }]
                },
                { nativeMessageId: event.nativeMessageId, signature: event.signature }
              ),
              session
            )
            break
          }
          case 'tool.call.started': {
            const session = scope(event.parentToolRunId)
            toolSession.set(event.toolRunId, session)
            const description = (event.args as { description?: unknown } | null)?.description
            if (typeof description === 'string' && description.trim() !== '')
              toolTitle.set(event.toolRunId, description)
            emit(
              withMeta(
                {
                  sessionUpdate: 'tool_call_update' as const,
                  toolCallId: event.toolRunId,
                  title: event.toolName,
                  name: event.toolName,
                  kind: acpToolKind(event.toolName),
                  status: 'in_progress' as const,
                  rawInput: event.args
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  providerTool: event.providerTool,
                  editPreview: event.editPreview
                }
              ),
              session
            )
            break
          }
          case 'tool.call.completed': {
            const session = event.parentToolRunId
              ? scope(event.parentToolRunId)
              : toolSession.get(event.toolRunId)
            const status: AcpToolCallStatus = event.nonExecution
              ? 'cancelled'
              : event.isError
                ? 'failed'
                : 'completed'
            emit(
              withMeta(
                {
                  sessionUpdate: 'tool_call_update' as const,
                  toolCallId: event.toolRunId,
                  status,
                  rawOutput: event.result
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  durationMs: event.durationMs,
                  subagentMeta: event.subagentMeta,
                  structuredOutput: event.structuredOutput,
                  nonExecution: event.nonExecution
                }
              ),
              session
            )
            break
          }
          case 'tool.call.retracted':
            for (const toolRunId of event.toolRunIds)
              emit(
                { sessionUpdate: 'tool_call_update', toolCallId: toolRunId, status: 'cancelled' },
                toolSession.get(toolRunId)
              )
            break
          case 'subagent.task': {
            const id = child(event.toolUseId, event.description ?? event.subagentType)
            const parent = toolSession.get(event.toolUseId)
            const task = Object.fromEntries(
              defined({
                phase: event.phase,
                taskId: event.taskId,
                subagentType: event.subagentType,
                description: event.description,
                model: event.model,
                durationMs: event.durationMs,
                toolUses: event.toolUses,
                lastToolName: event.lastToolName,
                status: event.status,
                summary: event.summary,
                runState: event.runState,
                isBackgrounded: event.isBackgrounded,
                background: event.background
              })
            )
            const state = taskState(event)
            if (state) emit({ sessionUpdate: 'state_update', ...state }, id)
            emit(
              {
                sessionUpdate: 'subagent_update',
                sessionId: id,
                ...(state ? { state } : {}),
                _meta: { [META + 'task']: task }
              },
              parent
            )
            break
          }
          case 'telemetry':
            open.clear()
            if (event.usage)
              emit(
                withMeta(
                  {
                    sessionUpdate: 'usage_update' as const,
                    ...(event.usage.contextTokens !== undefined
                      ? { used: event.usage.contextTokens }
                      : {}),
                    ...(event.usage.contextWindow !== undefined
                      ? { size: event.usage.contextWindow }
                      : {}),
                    ...(event.usage.costUsd !== undefined
                      ? { cost: { amount: event.usage.costUsd, currency: 'USD' } }
                      : {})
                  },
                  { usage: event.usage }
                )
              )
            break
          case 'error':
          case 'turn.aborted':
            open.clear()
            break
          case 'session.compacted':
            emit(
              withMeta(
                {
                  sessionUpdate: 'compaction_update' as const,
                  compactionId: newId(),
                  status: 'completed' as const
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  trigger: event.trigger,
                  preTokens: event.preTokens,
                  postTokens: event.postTokens
                }
              )
            )
            break
          case 'session.schedules':
            emit({
              sessionUpdate: OO_SCHEDULES_UPDATE,
              schedules: event.schedules,
              ...(event.pendingWakeup !== undefined ? { pendingWakeup: event.pendingWakeup } : {})
            })
            break
          case 'output.captured':
            emit({
              sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE,
              ...(event.toolRunId ? { toolCallId: event.toolRunId } : {}),
              ...(event.artifact ? { artifact: event.artifact } : {})
            })
            break
          default:
            break
        }
      }
      return out
    }
  }
}
```

### 목록 C — 바뀌는 파일(기준 `60305a01d` 에 적용할 diff)

```diff
diff --git a/app/src/agent/adapters/claude/acp-signals.ts b/app/src/agent/adapters/claude/acp-signals.ts
index b74f7051c..4d470101d 100644
--- a/app/src/agent/adapters/claude/acp-signals.ts
+++ b/app/src/agent/adapters/claude/acp-signals.ts
@@ -53,6 +53,22 @@ export function claudeEnded(
   return { stopReason: 'end_turn' }
 }
 
+/** main 프레임의 API 재시도(system/api_retry) → notice. foreground 는 running 그대로다. */
+export function claudeRetryNotice(message: unknown): AcpLifecycleSignal | undefined {
+  const frame = mainFrame(message)
+  if (frame?.type !== 'system' || frame.subtype !== 'api_retry') return undefined
+  const status = typeof frame.error_status === 'number' ? ` (${frame.error_status})` : ''
+  return {
+    kind: 'update',
+    update: {
+      sessionUpdate: 'notice',
+      severity: 'warning',
+      title: `재시도 ${String(frame.attempt)}/${String(frame.max_retries)}`,
+      description: `${String(frame.error)}${status}`
+    }
+  }
+}
+
 /** 하네스가 스스로 넣은 입력(UserPromptSubmit hook·wire 합성 메시지 — `ClaudeInputReceipts` 가 확정). */
 export interface ClaudeReceivedInput {
   uuid: string
@@ -74,9 +90,11 @@ export class ClaudeAcpSignals {
     return [{ kind: 'running' }]
   }
 
-  /** SDK 메시지 하나 → 신호. 순서: running → 넘긴 입력의 삽입 → 하네스 입력의 삽입 → 끝. */
+  /** SDK 메시지 하나 → 신호. 순서: running → 재시도 알림 → 넘긴 입력의 삽입 → 하네스 입력의 삽입 → 끝. */
   map(message: unknown, received: readonly ClaudeReceivedInput[] = []): AcpLifecycleSignal[] {
     const signals: AcpLifecycleSignal[] = claudeRunning(message) ? [{ kind: 'running' }] : []
+    const notice = claudeRetryNotice(message)
+    if (notice) signals.push(notice)
     for (const id of claudeInsertedIds(message).filter((id) => this.delivered.has(id))) {
       signals.push({ kind: 'inserted', messageId: id, content: this.delivered.get(id) })
       this.delivered.delete(id)
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index 6d48d9fee..338761d89 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -92,11 +92,13 @@ import { claudeErrorClassifier, errorEvent } from './error-classifier'
 import { resolveClaudeExecutable, resolveClaudeExecutableIdentity } from './executable'
 import { ClaudeInputReceipts } from './input-receipts'
 import { ClaudeAcpSignals } from './acp-signals'
+import { createAcpContent } from '../common/acp-content'
 import { createAcpLifecycle } from '../common/acp-lifecycle'
 import {
   ACP_INTERNAL_ERROR,
   AcpPortError,
   acpPromptText,
+  withAcpContent,
   type AcpAgentPort
 } from '../common/acp-port'
 import type { AcpPromptResponse } from '../../../shared/acp/v2'
@@ -623,6 +625,7 @@ export class ClaudeAdapter implements SessionAdapter {
     // ACP v2 에이전트 포트(0347) — 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
     const lifecycle = createAcpLifecycle(req.acpClient, sessionId ?? '')
     const acpSignals = new ClaudeAcpSignals()
+    const acpContent = createAcpContent()
     for (const b of req.preludes ?? []) acpSignals.deliver(b.uuid, [{ type: 'text', text: b.text }])
     if (req.promptUuid !== undefined)
       acpSignals.deliver(req.promptUuid, [{ type: 'text', text: req.text }])
@@ -1122,7 +1125,11 @@ export class ClaudeAdapter implements SessionAdapter {
               ? [{ uuid: event.uuid ?? randomUUID(), text: event.text, origin: event.origin }]
               : []
           )
-          for (const signal of acpSignals.map(msg, received)) lifecycle.apply(signal)
+          for (const signal of withAcpContent(
+            acpSignals.map(msg, received),
+            acpContent.map(events)
+          ))
+            lifecycle.apply(signal)
           yield { sequence: sequence++, events, providerEvents: provider.events }
         }
         const summaries = [
@@ -1131,6 +1138,7 @@ export class ClaudeAdapter implements SessionAdapter {
           ...drainCompactSummaries(true),
           ...drainTurnEnded()
         ]
+        for (const signal of acpContent.map(summaries)) lifecycle.apply(signal)
         if (summaries.length > 0) yield { sequence: sequence++, events: summaries }
       } catch (err) {
         const events: NormalizedEvent[] = [
@@ -1156,6 +1164,7 @@ export class ClaudeAdapter implements SessionAdapter {
           if (submittedPrompt) event.responseInputIds = [submittedPrompt]
           events.push(event)
         }
+        for (const signal of acpContent.map(events)) lifecycle.apply(signal)
         if (events.length > 0) yield { sequence: sequence++, events }
       } finally {
         // 어떤 경로로 끝나든 입력 스트림을 닫아(멱등) 핸들/서브프로세스 누수를 막는다.
diff --git a/app/src/agent/adapters/common/acp-lifecycle.ts b/app/src/agent/adapters/common/acp-lifecycle.ts
index bfd0269df..9ef17e3ba 100644
--- a/app/src/agent/adapters/common/acp-lifecycle.ts
+++ b/app/src/agent/adapters/common/acp-lifecycle.ts
@@ -5,9 +5,10 @@
 // - 삽입: messageId 마다 user_message 한 번. 그 뒤에 그 messageId 를 기다리던 prompt 가 풀린다.
 // - foreground: idle → running → (승인 대기) requires_action → running → idle. 같은 상태는 다시 내지 않는다.
 // - 끝: running·requires_action 에서만 idle 을 낸다. cancel 요청 뒤의 끝은 오류여도 cancelled 다.
-// - 세션 id 를 정하기 전 갱신은 순서대로 모았다가 정할 때 보낸다.
+// - 세션 id 를 정하기 전 갱신은 순서대로 모았다가 정할 때 보낸다. 하위 세션의 내용 갱신도 같은 줄에 선다.
 // - 닫기: 진행 중이면 idle(cancelled), 삽입을 기다리던 prompt 는 요청 취소(-32800)로 거부한다.
 
+import { isOoAcpExtension, type OoAcpSessionUpdate } from '../../../shared/acp/extensions'
 import type {
   AcpError,
   AcpPromptResponse,
@@ -51,15 +52,17 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
   const blocked = new Set<string>()
   const seen = new Set<string>()
   const waiters = new Map<string, Waiter[]>()
-  const held: AcpSessionUpdate[] = []
+  const held: { update: OoAcpSessionUpdate; session?: string }[] = []
 
-  const send = (update: AcpSessionUpdate): void => {
+  const send = (update: OoAcpSessionUpdate, session?: string): void => {
     if (!bound) {
-      held.push(update)
+      held.push({ update, session })
       return
     }
     try {
-      client?.update({ sessionId: bound, update })
+      const sessionId = session ?? bound
+      if (isOoAcpExtension(update)) client?.extension?.({ sessionId, update })
+      else client?.update({ sessionId, update })
     } catch {
       // client 는 던지지 않는다는 계약이다. 던져도 하네스 흐름은 멈추지 않는다.
     }
@@ -89,7 +92,7 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
     bind(id) {
       if (!id) return
       bound = id
-      for (const update of held.splice(0)) send(update)
+      for (const { update, session } of held.splice(0)) send(update, session)
     },
     apply(signal) {
       if (closed) return
@@ -119,6 +122,9 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
           return
         case 'ended':
           end(signal.stopReason, signal.error)
+          return
+        case 'update':
+          send(signal.update, signal.session)
       }
     },
     inserted(messageId) {
diff --git a/app/src/agent/adapters/common/acp-port.ts b/app/src/agent/adapters/common/acp-port.ts
index f18e470a7..e80366391 100644
--- a/app/src/agent/adapters/common/acp-port.ts
+++ b/app/src/agent/adapters/common/acp-port.ts
@@ -1,8 +1,8 @@
 // ACP v2 에이전트 포트 — 어댑터 채널이 하네스 입출력을 ACP v2 agent 로 맡는 계약(ADR-017).
 //
-// 포트 메서드 묶음: agent 쪽은 `prompt`·`cancel`, client 쪽은 `update`다. 승인 요청·설정 옵션·
-// 내용 갱신(메시지·도구 호출·하위 에이전트)은 후속 handoff(H3b)가 이 계약에 더한다.
-// 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP v2 원문)를 따른다.
+// 포트 메서드 묶음: agent 쪽은 `prompt`·`cancel`, client 쪽은 `update`다. 내용 갱신(메시지·생각·도구 호출·
+// 하위 세션·사용량·압축·알림)과 Orcinus orca 확장 종류도 `update` 로 낸다(ADR-019). 승인 요청·설정 옵션은
+// 후속 handoff 가 이 계약에 더한다. 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP v2 원문)·`shared/acp/extensions.ts` 를 따른다.
 
 import type {
   AcpCancelSessionNotification,
@@ -10,9 +10,10 @@ import type {
   AcpError,
   AcpPromptRequest,
   AcpPromptResponse,
-  AcpStopReason,
-  AcpUpdateSessionNotification
+  AcpStopReason
 } from '../../../shared/acp/v2'
+import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
+import type { OoAcpExtensionNotification, OoAcpSessionUpdate } from '../../../shared/acp/extensions'
 import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'
 
 /** `user_message` 의 `_meta` 키 — 하네스가 스스로 넣은 입력의 출처(`ReceivedMessageOrigin`). */
@@ -43,6 +44,8 @@ export interface AcpAgentPort {
 /** client 쪽 — 세션 처리기가 채널을 열 때 준다. 예외를 던지지 않는다. */
 export interface AcpClientPort {
   update(notification: AcpUpdateSessionNotification): void
+  /** Orcinus orca 확장 종류의 갱신(ADR-019). 받지 않는 client 는 두지 않는다 — ACP 는 모르는 알림을 무시한다. */
+  extension?(notification: OoAcpExtensionNotification): void
 }
 
 /** 포트가 거부한 요청. `error` 는 JSON-RPC 오류 객체다. */
@@ -79,3 +82,14 @@ export type AcpLifecycleSignal =
   | { kind: 'blocked'; key: string }
   | { kind: 'unblocked'; key: string }
   | { kind: 'ended'; stopReason: AcpStopReason; error?: AcpError }
+  /** 내용 갱신 — 그대로 보낸다. `session` 이 있으면 그 하위 세션의 갱신이고, 없으면 이 채널의 세션이다. */
+  | { kind: 'update'; update: OoAcpSessionUpdate; session?: string }
+
+/** 한 하네스 신호의 수명 신호와 내용 신호를 보낼 순서로 잇는다 — 삽입·running 뒤, 끝 앞에 내용을 둔다. */
+export function withAcpContent(
+  lifecycle: readonly AcpLifecycleSignal[],
+  content: readonly AcpLifecycleSignal[]
+): AcpLifecycleSignal[] {
+  const ended = lifecycle.filter((signal) => signal.kind === 'ended')
+  return [...lifecycle.filter((signal) => signal.kind !== 'ended'), ...content, ...ended]
+}
diff --git a/app/src/agent/adapters/opencode/v1/acp-signals.ts b/app/src/agent/adapters/opencode/v1/acp-signals.ts
index a42503f7f..16d8067b8 100644
--- a/app/src/agent/adapters/opencode/v1/acp-signals.ts
+++ b/app/src/agent/adapters/opencode/v1/acp-signals.ts
@@ -59,7 +59,7 @@ export class OpenCodeAcpSignals {
     this.delivered.set(messageId, content)
   }
 
-  /** SSE 이벤트 하나 → 신호. 순서: 넘긴 prompt 의 삽입 → 하네스 입력의 삽입 → running → 끝. */
+  /** SSE 이벤트 하나 → 신호. 순서: 넘긴 prompt 의 삽입 → 하네스 입력의 삽입 → running → 재시도 알림 → 끝. */
   map(event: Event, received: readonly OpenCodeReceivedInput[] = []): AcpLifecycleSignal[] {
     if ((event.properties as { sessionID?: unknown }).sessionID !== this.sessionId) return []
     const signals: AcpLifecycleSignal[] = []
@@ -74,9 +74,19 @@ export class OpenCodeAcpSignals {
     for (const { uuid, text, origin } of received)
       signals.push({ kind: 'inserted', messageId: uuid, content: [{ type: 'text', text }], origin })
     if (event.type === 'session.error') this.sessionError = event.properties.error
-    const status = event.type === 'session.status' ? event.properties.status.type : undefined
-    if (status === 'busy' || status === 'retry') signals.push({ kind: 'running' })
-    if (status === 'idle' || event.type === 'session.idle') {
+    const status = event.type === 'session.status' ? event.properties.status : undefined
+    if (status?.type === 'busy' || status?.type === 'retry') signals.push({ kind: 'running' })
+    if (status?.type === 'retry')
+      signals.push({
+        kind: 'update',
+        update: {
+          sessionUpdate: 'notice',
+          severity: 'warning',
+          title: `재시도 ${status.attempt}`,
+          description: status.message
+        }
+      })
+    if (status?.type === 'idle' || event.type === 'session.idle') {
       signals.push({ kind: 'ended', ...openCodeEnded(this.last, this.sessionError) })
       this.last = undefined
       this.sessionError = undefined
diff --git a/app/src/agent/adapters/opencode/v1/channel.ts b/app/src/agent/adapters/opencode/v1/channel.ts
index b72b39e9f..493acfbfb 100644
--- a/app/src/agent/adapters/opencode/v1/channel.ts
+++ b/app/src/agent/adapters/opencode/v1/channel.ts
@@ -19,12 +19,14 @@ import type { OpenCodeClientLease } from './session-context'
 import { OpenCodeTurnTrace } from './turn-trace'
 import { OpenCodeWaitPhase } from './wait-phase'
 import { OpenCodeAcpSignals } from './acp-signals'
+import { createAcpContent } from '../../common/acp-content'
 import { createAcpLifecycle } from '../../common/acp-lifecycle'
 import {
   ACP_INTERNAL_ERROR,
   ACP_REQUEST_CANCELLED,
   AcpPortError,
   acpPromptText,
+  withAcpContent,
   type AcpAgentPort
 } from '../../common/acp-port'
 import type { AcpContentBlock, AcpPromptResponse } from '../../../../shared/acp/v2'
@@ -122,6 +124,7 @@ export function openCodeChannel(
   // 첫 제출(submitPrepared initial)이 세션을 정하며 대응을 만들고 수명 기계를 bind 한다 — 그 전에는 신호가 없다.
   const lifecycle = createAcpLifecycle(req.acpClient)
   let acpSignals: OpenCodeAcpSignals | undefined
+  const acpContent = createAcpContent()
   const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
   type PortSubmission = { content: AcpContentBlock[]; onMessageId(id: string): void }
   const aborted = (): NormalizedEvent => ({
@@ -566,7 +569,11 @@ export function openCodeChannel(
               ? [{ uuid: value.uuid, text: value.text, origin: value.origin }]
               : []
           )
-          for (const acpSignal of acpSignals.map(event, received)) lifecycle.apply(acpSignal)
+          for (const acpSignal of withAcpContent(
+            acpSignals.map(event, received),
+            acpContent.map(mapped.events)
+          ))
+            lifecycle.apply(acpSignal)
         }
         const rootFailure = mapped.events.find((value) => value.type === 'error')
         if (
diff --git a/app/src/agent/features/sessions/acp-session-state.ts b/app/src/agent/features/sessions/acp-session-state.ts
index 5970db7d4..8f8ec8580 100644
--- a/app/src/agent/features/sessions/acp-session-state.ts
+++ b/app/src/agent/features/sessions/acp-session-state.ts
@@ -1,7 +1,9 @@
 // 세션 처리기의 ACP 상태(0350 · ADR-018) — 채널이 낸 `session/update` 로 하네스의 foreground 상태를
 // 안다. 처리기는 응답 중 판단과 구간의 끝을 이벤트 종류가 아니라 이 상태로 정한다. 갱신은 그대로
 // 안쪽 client(그림자 기록기)로도 간다. 구간 수는 처리기 안의 구간 키다 — 창·저장에 싣지 않는다.
+// 하위 세션(`subagent_update` 로 소개된 세션)의 `state_update` 는 그 하위 세션의 상태라 세지 않는다(ADR-019).
 
+import type { OoAcpExtensionNotification } from '../../../shared/acp/extensions'
 import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
 import type { AcpClientPort } from '../../adapters/common/acp-port'
 
@@ -13,6 +15,8 @@ export interface AcpSessionState extends AcpClientPort {
   readonly foreground: AcpForeground
   /** running·requires_action 에서 idle 로 바뀐 횟수 — 끝난 구간 수. */
   readonly endedSegments: number
+  /** 확장 갱신은 상태를 바꾸지 않고 안쪽 client 로만 넘긴다. */
+  extension(notification: OoAcpExtensionNotification): void
   /** 채널이 내려가면 상태를 `idle` 로 되돌린다. 끝난 구간 수는 바꾸지 않는다. */
   reset(): void
 }
@@ -20,6 +24,7 @@ export interface AcpSessionState extends AcpClientPort {
 export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
   let foreground: AcpForeground = 'idle'
   let endedSegments = 0
+  const children = new Set<string>()
   return {
     get foreground() {
       return foreground
@@ -30,9 +35,17 @@ export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
     reset() {
       foreground = 'idle'
     },
+    extension(notification) {
+      try {
+        inner.extension?.(notification)
+      } catch {
+        // 확장 갱신은 처리기 상태를 바꾸지 않는다. 그림자 기록 실패도 처리기를 멈추지 않는다.
+      }
+    },
     update(notification: AcpUpdateSessionNotification) {
       const update = notification.update
-      if (update.sessionUpdate === 'state_update') {
+      if (update.sessionUpdate === 'subagent_update') children.add(update.sessionId)
+      if (update.sessionUpdate === 'state_update' && !children.has(notification.sessionId)) {
         if (update.state === 'idle' && foreground !== 'idle') endedSegments += 1
         foreground = update.state
       }
diff --git a/app/src/agent/features/sessions/acp-shadow.ts b/app/src/agent/features/sessions/acp-shadow.ts
index 38f970c46..c956b0249 100644
--- a/app/src/agent/features/sessions/acp-shadow.ts
+++ b/app/src/agent/features/sessions/acp-shadow.ts
@@ -13,6 +13,13 @@ export function createAcpShadow(
   log: AcpShadowLog = getLogger().child('acp')
 ): AcpClientPort {
   return {
+    extension({ sessionId, update }) {
+      try {
+        log.info('acp.update', { provider, sessionId, update: update.sessionUpdate })
+      } catch {
+        // 기록 실패는 채널을 멈추지 않는다.
+      }
+    },
     update({ sessionId, update }) {
       try {
         const data: Record<string, unknown> = { provider, sessionId, update: update.sessionUpdate }
@@ -25,6 +32,12 @@ export function createAcpShadow(
           const origin = update._meta?.[ACP_ORIGIN_META]
           if (origin && typeof origin === 'object' && 'kind' in origin) data.origin = origin.kind
         }
+        if ('messageId' in update && update.sessionUpdate !== 'user_message')
+          data.messageId = update.messageId
+        if ('toolCallId' in update && update.toolCallId) data.toolCallId = update.toolCallId
+        if (update.sessionUpdate === 'tool_call_update' && update.status)
+          data.status = update.status
+        if (update.sessionUpdate === 'subagent_update') data.child = update.sessionId
         log.info('acp.update', data)
       } catch {
         // 기록 실패는 채널을 멈추지 않는다.
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index f839bd422..ce1cfe5a8 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -970,6 +970,10 @@ export class SessionRuntime implements ManagedRuntime {
         update: (notification) => {
           if (!channelSignal.aborted) this.acpState.update(notification)
           else this.acpClient.update(notification)
+        },
+        extension: (notification) => {
+          if (!channelSignal.aborted) this.acpState.extension(notification)
+          else this.acpClient.extension?.(notification)
         }
       }
     }
```

### 테스트 가능성

- 대응은 id 생성기를 주입받는다(`createAcpContent(newId)`) — IT·UT 가 결정적이다.
- 실제 CLI AT 는 0347·0348 의 가짜 끝점을 쓴다(이 PC 에서 각 9초·15초 실측).

## 12. End-to-end 영향

- producer → consumer: 두 채널 → 수명 기계 → 런타임 client → 추적기 → 그림자 기록기. 창·데이터 호스트에 닿는 소비처는 없다(그림자).
- 부팅·등록 변경 없음. 런타임이 주입하는 그림자 기록기는 `extension` 을 더 받는다.

## 13. Lifecycle / 오류 / 정리

- client 의 `update`·`extension` 은 던지지 않는다는 계약이다 — 수명 기계·추적기가 던짐을 삼킨다(0347·0350 과 같다).
- 채널을 닫으면 모은 내용도 버린다(`close` 의 `held.length = 0`).

## 14. 성능 / 상한 / 최적화

- 하네스 신호마다 출력 배열을 한 번 더 훑는다 — 출력 수에 선형이고 상태는 열린 id·소개한 하위 세션·도구 세션 표뿐이다. 도구 세션 표는 채널 수명 동안 도구 호출 수만큼 자란다(채널이 닫히면 버린다).

## 15. 외부 구현 포트 / 문서 계약

- 외부 구현 없음. ACP 값의 모양은 v2 원값(0345 IT-01)과 확장 타입(목록 A)이 잡는다.

## 16. 기존 결정·규칙과의 관계

| 결정 | 관계 |
|---|---|
| ADR-015 결정 6 · 0345 D-015 | 확장 이름 규칙 안(D-006) |
| 0347 D-004(그림자 · 본문 없음) | 유지(D-009) |
| 0347 D-016 | 확정(D-002) |
| 0350 D-007 | 세션 범위로 좁힌다(D-007) |
| 0347 D-001 의 H3b 범위 | 백그라운드·터미널은 시리즈의 다섯째 handoff 로 나눈다(design §1) |

## 17. 리스크 / 트레이드오프

| 리스크 | 대응 |
|---|---|
| 대응이 만든 메시지 id 는 재로드에서 같지 않다 | 그림자 단계다. 영속 id 는 H5(§6) |
| 완성이 오지 않은 조각의 id 가 다음 응답으로 새지 않나 | 응답의 끝이 열린 id 를 버린다(D-004 · IT-01 "오류·중단") |
| CLI 판이 바뀌면 AT 장면(자동 판정·하위 에이전트 전경)이 달라진다 | 잠금 판 번들 CLI(0347 D-015) · 권한 모드 default 명시 |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정 — 시제품 트리의 `gate.mjs 0351 --label probe`, 2026-12-13 · 306초. 시제품 기록이라 커밋하지 않는다)

| 항목 | 실측 | 작업 |
|---|---|---|
| pair 8 | 56초(VP-01 12.6 · VP-02 27.5 · 나머지 각 2~4) | T1·T2 |
| C1 변이 80 | 191초(하나 약 2.4초) | T1 |
| C2~C4 변이 13 | 30초 | T1 |
| C5 변이 5 | 11초 | T2 |
| C6 변이 9 | 약 21초(추정 — probe 는 기존 UT 실패로 건너뜀, C5 와 같은 oracle 시간) | T2 |
| 등록 변이 7 | 약 40초(M1~M5 각 2~4초 · M6 9초 · M7 15초 — 이 턴 손 실행 7/7 red) | T1·T2 |
| 합 | 약 350초 / 600초 | — |

| task | 내용 | budgetSeconds |
|---|---|---|
| T1 | 공통 대응 · 포트·수명 기계 · 처리기 상태의 세션 범위 (VP-04~07 · C1~C4 · M1~M5) | 360 |
| T2 | 두 채널 배선 · 재시도 알림 · 결정 문서 (VP-01~03 · VP-08 · C5·C6 · M6·M7) | 180 |

- probe 생존 변이 29: C1 18 · C2 2 · C3 2 · C4 3 · C5 4. 동치 1(D-013), 나머지 28 은 표 C1~C5 의 UT 입력 칸이 잡는다 — 13 은 `undefined` 키 형태(D-011), C2~C5 는 그 UT 칸이 아직 없어서다. C3 의 `held.push` 삼항은 목록 C 에서 지웠다(관측 차이 없음).

### gate.json

`base` = `60305a01d`. 보호 시험 5 · pair 8 · 핵심 자리 6 · 등록 변이 7 · 동치 1 · 작업 2. `gate.mjs 0351 --dry-run` 형식 오류 없음 — 시제품 트리에서 이번 라운드 변이 112, 기준 트리에서는 새 파일이 없어 핵심 자리 항이 0 으로 읽힌다(0348 V1 과 같은 한계).

### 19-B. §10 자리 census

| 검색 | 명령 | 결과 |
|---|---|---|
| S1 | `rg -n 'acpContent\|withAcpContent\|createAcpContent' app/src -g '!*.test.*' -g '!*.testfixture.*'` | 14줄 · 운반 8 · 목록 10 · 미분류 0 |
| S2 | `rg -n 'extension\b\|extension\?\.\|\.extension\(' app/src/agent/features/sessions app/src/agent/adapters/common -g '!*.test.*' -g '!*.testfixture.*'` | 미분류 0 |
| S3 | `rg -n 'subagent_update\|children' app/src/agent/features/sessions -g '!*.test.*'` | 5줄 · 운반 4 · 목록 4 · 미분류 0 |

### 19-C. 보호 시험 실패 확인

기준 `60305a01d` 의 깨끗한 worktree 에 원본 5개를 사본 위치로 복사해 돌렸다: IT-01 가져오기 실패 · ST-01 3/4 red(소개 전 id 칸은 기준에서도 통과 — 형태를 가르는 칸) · AT-01 3/3 · AT-02 1/1 · AT-03 3/3 red. 같은 worktree 에서 고친 0347·0348 AT-01 은 8/8 통과(D-010 이 현재 코드에서 같음). 시제품에서는 다섯 모두 통과(AT-03 은 문서 작성 뒤).

### 19-D. 그 밖의 gate

- `npm run lint` · `npm run typecheck`(기준선: `adapter.live-control.test.ts` TS2724 — 기준 `60305a01d` 에서도 같다) · `node scripts/check-ui-thread.mjs`(ALLOWED.n 등록) · `node scripts/check-doc-inventory.mjs --check`.

### 19-E. ΔV1 — 구현 r1 PLAN_GAP 정정 (2026-12-13)

구현 r1(`0f1515859`, Gemini)이 PLAN_GAP 3건과 목록 B 의 차례 오류 1건을 보고했다. 모두 받는다 — 규범 행은 D-015~D-018 · AR-02 · VP-09 · 보호 시험 원본 6 · `gate.json` 이다.

| r1 발견 | 정정 | 규범 행 |
|---|---|---|
| PLAN_GAP 1 — `src/shared/acp/extensions.ts` 를 `agent` 만 가져와 실행 주체 배치 규칙 (m) 위반, `check-ui-thread`·실행 배치 시험 3 실패 | 확장 타입은 `app/src/agent/adapters/common/acp-extensions.ts`. IT-01·ST-01·AT-01·AT-02 는 확장 알림 타입을 `AcpClientPort['extension']` 에서 얻어 그 모듈을 가져오지 않는다. AT-03 은 ADR-019 가 새 경로를 적는지 본다 | D-015 · 원본·사본 5쌍 |
| PLAN_GAP 2 — Linux 번들 CLI 는 Glob·Grep 을 도구 목록에서 빼 AT-01 의 도구 결과가 failed, M6 이 돌지 않음 | AT-01 첫 장면은 작업 폴더에 쓴 파일을 읽는 Read(kind read) | D-016 · AT-01 원본·사본 |
| PLAN_GAP 3 — M7 의 oracle(AT-02)이 OpenCode CLI 없는 환경에서 건너뛰어 M7 생존 | 새 보호 IT-02(흉내 연결 · CLI 없음) · VP-09 · M7 oracle = IT-02 | D-017 · `gate.json` |
| 설계 대비 차이 — 목록 B 가 작업 설명 없을 때 subagentType 을 도구 description 보다 먼저 쓴다 | r1 의 `child(toolRunId, title?, fallback?)` 가 정본(표 C1 규칙 그대로) | D-018 |

- 구현자(r1.1)가 할 일: 확장 타입 파일을 옮기고 가져오는 곳(`acp-content`·`acp-port`·`acp-lifecycle`·`acp-session-state` 와 UT)을 고친다 · ADR-019 의 경로 · IT-02 사본을 첫 커밋으로 복사한다. 이 설계 커밋이 고친 보호 사본 5쌍은 그대로 둔다.
- 확인(이 PC, r1 트리): 고친 IT-01·ST-01·AT-01·AT-02 와 새 IT-02 는 r1 코드에서 통과한다(IT-02 3회 각 약 1초) · AT-03 은 ADR 경로를 고치기 전까지 red(의도) · 등록 변이 M1~M7 은 7/7 red(M6 = Read 로 바꾼 AT-01, M7 = IT-02) · OpenCode 채널·신호 대응을 기준 `60305a01d` 로 되돌리면 IT-02 red.
- 시간: VP-09 약 2~3초가 늘고 M7 이 약 15초에서 약 3초로 준다 — 합은 V1 추정(약 350초) 안이다. 작업 예산(T1 360 · T2 180)은 그대로다.

### 19-F. ΔV2 — 구현 r1.2 PLAN_GAP 정정 (2026-12-14)

구현 r1.1(`c27dbe73b`)은 Linux 게이트를 통과했으나(245초 · 보호 6/6 · pair 9/9 · 변이 111/111 red), Windows CI(`49084929927`)에서 AT-01 첫 장면의 Read 가 cancelled 로 끝났다(r1.2 보고 `5d11769f3`). 받는다 — 보호 시험 쪽 결함이다.

| r1.2 발견 | 정정 | 규범 행 |
|---|---|---|
| AT-01 이 `tmpdir()` 를 그대로 임시 루트로 써, Windows 러너의 8.3 별칭 경로가 작업 폴더·파일 경로가 된다. CLI 는 실경로 작업 폴더 밖 읽기로 보고 거부한다 | 임시 루트 = `realpathSync.native(await mkdtemp(...))` | D-019 · AT-01 원본·사본 |

- 확인(이 PC): 긴 이름 폴더의 8.3 별칭을 TEMP·TMP 로 주면 고치기 전 AT-01 이 같은 자리(Read cancelled)에서 실패하고, 고친 뒤 3/3 통과(2회) · 보통 TEMP 에서도 3/3 · M6 은 고친 AT-01 로 red.
- 같은 형태의 다른 보호 시험: 경로로 파일을 읽는 장면은 AT-01 첫 장면뿐이다 — 0347 AT-01 은 Glob 패턴, AT-02·IT-02 는 OpenCode(경로 대조 없음 · CI 에 CLI 없음)라 손대지 않는다.
- 구현자(r1.3)가 할 일: 코드 변경 없음. 이 설계 커밋이 고친 사본으로 게이트와 Windows CI 를 다시 확인하고 IMPL_DONE 으로 넘긴다.

## READY self-review

- [x] Decision Ledger 가 사용자 결정 셋(묶음 · 표현 · 설계 하나)을 보존한다(D-001·D-002).
- [x] 모든 NEW·CHANGED 노드에 같은 레벨 REQUIRED pair, 닿는 INHERITED 노드에 REGRESSION pair(VP-01·02·04·05).
- [x] 보호 시험 5 이 기준 코드에서 실패하고 시제품에서 통과한다(§19-C). ΔV1: 고친 5 와 새 IT-02 는 r1 트리에서 확인했다(§19-E).
- [x] `gate.json` dry-run 형식 오류 없음 · 시간 분배 합 약 350초 ≤ 600초 · census 미분류 0.
- [x] 앞 handoff 보호 시험 고침(D-010)은 원본·사본을 함께 고치고 현재 코드에서 통과한다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **PLAN_GAP 3건 — IMPL_DONE 아님.** 보호 시험 사본 5건을 첫 커밋(`62eb045`, 원본과 `cmp` 동일)에 두고 T1(`shared/acp/extensions.ts`·`acp-content.ts`·`acp-port.ts`·`acp-lifecycle.ts`·`acp-session-state.ts`·`acp-shadow.ts`·`session-runtime.ts`·UT 5건)과 T2(`claude/{acp-signals.ts,adapter.ts}`·`opencode/v1/{acp-signals.ts,channel.ts}`·UT 2건·ADR-019·문서 3곳·`ALLOWED.n` 3건)를 모두 구현했다. |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) **FAIL** — 226s/600s · 보호 5/5 · pair 7/8(`VP-01` AT 실패 — PLAN_GAP 2) · 변이 110(red 109 · green 1 `M7` — PLAN_GAP 3 · SKIP 0). T1 단독 게이트(`--task T1`)는 179s/360s **PASS**(4/4 pair · 95/95 red). |
| 설계 대비 차이 | `acp-content.ts:106,111,255`: plan 목록 B 586행의 `child(event.toolUseId, event.description ?? event.subagentType)` 는 `subagent.task` 에 `description` 이 없을 때 `subagentType` 이 먼저 평가되어 `tool.call.started` 의 `args.description`(`toolTitle`) 을 가린다(D-005·표 C1 위반). `child(toolRunId, title?, fallback?)` 으로 3인자(`event.description, event.subagentType`)를 넘겨 `title ?? toolTitle.get(toolRunId) ?? fallback` 순서를 지켰고 `gate.json` C1 줄 범위(`1-350`)는 그대로 유지했다. 나머지 목록 A·C·`ALLOWED.n` 은 plan 원문과 같다. |
| Product/UX 파생 검토 | 그림자 단계(`acp-shadow.ts` 로그만 기록, 창·영속·UI 미변경)라 직접 사용자 대면 회귀는 없다. 후속 H5 전환 시 두 점을 확인한다: (1) `opencode/v1/channel.ts` 종료 `activity.finish()` 는 `state_update: idle` 뒤 `usage_update` 를 막기 위해 0351 에서 배선하지 않았다(설계 §5 동일). (2) `claudeRetryNotice` 와 `opencode/v1/acp-signals.ts` 의 `notice` 한국어 문자열(`재시도 …`)은 UI 노출 단계에서 i18n 경계를 맞춘다. |
| 발견 | **PLAN_GAP 3건(차단)** — 아래 상세. |

- 발견(PLAN_GAP — 설계자 정정 필요):
  1. **PLAN_GAP 1 (차단 — CI `check-ui-thread` 규칙 `(m)`)**: `app/src/shared/acp/extensions.ts` (목록 A · D-007) 가 `0351` 에서 `src/agent/` 만 import 하므로(`acp-content.ts`·`acp-port.ts`·`acp-lifecycle.ts`·`acp-session-state.ts`), `node scripts/check-ui-thread.mjs` 와 `scripts/check-ui-thread.test.mjs` · `scripts/execution-boundary.test.mjs` · `scripts/execution-layout.test.mjs` 가 실패한다(`[(m) 실행 주체 배치] src/shared/acp/extensions.ts — 판정된 실행 주체 자리 src/agent/ 와 위치 src/shared/ 가 다르다`).
     - 원인·제약: `ui-thread-rules.mjs` `judgeExecution` 은 한 주체(`agent`)만 닿는 파일을 `shared/` 에 두지 못하게 하고(`execution-rules.test.mjs:185-261,311-328`), `ALLOWED.m.unreached` 도 도달한 파일이나 `shared` 를 허용하지 않는다. 0345 는 `shared/ipc.ts` 가 `shared/session-events.ts` 를 import 해 통과했으나 0351 에는 비-`agent` 소비자가 없다. `src/agent/` 로 옮기면 보호 시험 3건(`acp-content.recorded.test.ts`·`session-runtime.acp-scope.test.ts`·`acp-content-adr.test.ts`)이 깨진다.
     - 설계자 정정 대상: H5/H6 전까지 `app/src/agent/adapters/common/acp-extensions.ts` 로 이동하고 D-007·목록 A·ADR-019·보호 시험 3건을 정정하거나, `shared` 측 실제 소비자/규칙 방향을 설계에서 확정한다.
  2. **PLAN_GAP 2 (차단 — Linux 번들 CLI 에서 보호 시험 `AT-01` 실패 및 `M6` 미실행)**: `app/scripts/e2e/claude-acp-content.cli.integration.test.ts:230,287` (`VP-01`) 이 `Glob` 도구를 호출해 `tool[1]!.status === 'completed'` 를 단언하지만, Linux(`@anthropic-ai/claude-agent-sdk@0.3.337` · CLI `2.1.337` · `claude-agent-sdk-linux-x64`)에서는 `status: 'failed'` 가 되어 실패하고 `gate.mjs` 가 `M6` 변이를 건너뛴다(`oracle 기준 실패`).
     - 실측 원인: 번들 바이너리 내부 `vc()`(`v()!=="windows"` → Linux 항상 `true`)와 `UR()` 로 `eV()` 가 `agentTools` 에서 `Glob`·`Grep` 을 제외한다(`init` `agentTools` = `Task·Bash·Edit·PowerShell·Read·Write·…`). 호출 시 `<tool_use_error>Error: No such tool available: Glob. Glob is not available in this session — find files with \`find\` via the Bash tool instead.</tool_use_error>` 를 반환한다(`0347 AT-01` 은 `tool.status` 를 단언하지 않아 드러나지 않았음).
     - 설계자 정정 대상: `tests/claude-acp-content.cli.integration.test.ts` (및 사본) 1번 장면의 도구를 Windows·Linux 양쪽 `agentTools` 에 모두 존재하는 도구(예: `Bash` `kind: 'execute'` 또는 `cwd` 에 파일을 둔 `Read`)로 바꾼다.
  3. **PLAN_GAP 3 (`opencode` CLI 미설치 환경에서 `M7` 생존)**: `gate.json` `M7` (`opencode/v1/channel.ts`) 의 oracle 이 `scripts/e2e/opencode-acp-content.cli.integration.test.ts` 단독이라, `opencode` CLI 가 PATH 에 없는 환경에서는 `it.skipIf` 로 exit 0 종료하여 `M7` 이 `green` 으로 남는다.
     - 설계자 정정 대상: in-process 스텁 통합 시험(`src/agent/adapters/opencode/v1/channel.acp-port.test.ts`)에 내용 갱신 배선 케이스를 추가하고 `M7` oracle 에 함께 등록하면 CLI 부재 환경에서도 `M7` 을 red 로 판정할 수 있다.
- 테스트 파일 규칙: `acp-content.test.ts` · `acp-port.test.ts` · `acp-lifecycle.test.ts` · `acp-session-state.test.ts` · `acp-shadow.test.ts` · `claude/acp-signals.test.ts` · `opencode/v1/acp-signals.test.ts` 모두 순수 unit 풀(자식 프로세스·SQLite·git 없음), `check-test-budgets` 통과, 새 policy/e2e 3파일은 `ALLOWED.n` 에 등록 완료.
- 게이트 밖 확인: `acp-content.test.ts` 등 UT 7파일·회귀 4파일(111건+54건) 전부 통과, `eslint ./src ./scripts --quiet` 0 오류(`npm run lint` 는 `--fix` 로 범위 밖 41파일을 재포맷해 원복 후 `--fix` 없이 확인), `npm run typecheck` 0 오류, `check-doc-inventory --check` · `check-product-naming` · `check-test-budgets` · `check-compositor-rules` · `check-migrations-appendonly` 모두 통과. `node --test scripts/*.test.mjs` 는 `check-ui-thread.test.mjs`·`execution-boundary.test.mjs`·`execution-layout.test.mjs` 3건만 위 `(m)` 위반으로 실패하고 나머지 전부 통과. §10 census: S1 14줄(미분류 0) · S2 9줄(미분류 0) · S3 5줄(미분류 0).
- CI: `check-ui-thread` `(m)` 및 Linux `AT-01` 실패로 red — 설계 정정 후 r1.1 진행.
- 대상 커밋: `(r1 구현 — PLAN_GAP, 좌표는 INDEX)`

## [구현자 기입] 구현 보고 (r1.1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **IMPL_DONE — ΔV1 정정 반영 완료.** IT-02 보호 사본(`app/src/agent/adapters/opencode/v1/channel.acp-content.test.ts`, 원본과 바이트 동일)을 첫 커밋에 두고, `shared/acp/extensions.ts` 를 `app/src/agent/adapters/common/acp-extensions.ts` 로 이동해 `acp-content.ts`·`acp-port.ts`·`acp-lifecycle.ts`·`acp-session-state.ts` 와 UT 3건의 import, ADR-019·`docs/decisions/README.md`·`provider-runtime.md` 경로를 갱신했다. |
| 게이트 결과 | [`evidence/gate/r1.1.md`](evidence/gate/r1.1.md) **PASS** — 245s/600s · 보호 6/6 동일 · pair 9/9 통과(UT 3 · IT 2 · ST 1 · AT 3) · 변이 111/111 red(등록 M1~M7 7/7 red · C1~C6 항 104/104 red · green 0 · SKIP 0) · 찾은 것 0. |
| 설계 대비 차이 | 해당 없음 — r1 의 3인자 `child` 순서가 ΔV1 D-018 로 정본 채택됨. |
| Product/UX 파생 검토 | 해당 없음 — r1 검토와 동일(그림자 단계로 창·영속·UI 미변경, `notice` 한국어 문자열 및 OpenCode `activity.finish()` 는 H5 전환 시 확인). |
| 발견 | 해당 없음 — r1 PLAN_GAP 3건 모두 ΔV1 정정으로 닫힘. |

- 테스트 파일 규칙(`git diff --name-only 60305a01d` 기준 15파일): 보호 시험 8건(`acp-content.recorded.test.ts`·`session-runtime.acp-scope.test.ts`·`channel.acp-content.test.ts`·`acp-content-adr.test.ts`·CLI e2e 4건, 원본 그대로 · e2e/policy 는 `ALLOWED.n` 등록 완료), UT 7건(`acp-content.test.ts`·`acp-port.test.ts`·`acp-lifecycle.test.ts`·`acp-session-state.test.ts`·`acp-shadow.test.ts`·`claude/acp-signals.test.ts`·`opencode/v1/acp-signals.test.ts`, 모두 순수 unit 풀 · 자식 프로세스/SQLite/git 없음 · `check-test-budgets` 통과).
- 게이트 밖 확인: `check-ui-thread: OK` · `check-doc-inventory --check: ok` · `check-test-budgets: ok` · `check-product-naming: OK` · `check-compositor-rules: OK` · `check-migrations-appendonly: ok` · `eslint ./src ./scripts --quiet`: 0 error · `npm run typecheck`(node·web·test): 0 error · `node --test scripts/*.test.mjs`: 1575/1575 pass(0 fail) · 수정 UT/IT 8파일 vitest: 100/100 pass.
- §10 census(r1.1 트리 재확인): S1 14줄 · S2 9줄 · S3 5줄(모두 미분류 0). AT-02(`opencode` CLI)는 환경에 CLI 가 없어 건너뛰었으나 보호 IT-02(`VP-09`·`M7`)가 OpenCode 채널 배선을 red 로 잠갔다.
- 대상 커밋: `(r1.1 구현 — 검증자 기입)`

## [구현자 기입] 구현 보고 (r1.2 — CI 실패 보완)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **PLAN_GAP 1건 — Windows CI(`49084929927`) 실패 원인 분석 완료, IMPL_DONE 철회.** `scripts/e2e/claude-acp-content.cli.integration.test.ts` 를 제외한 1,318파일(14,214테스트)·모든 가드·린트·타입체크가 통과했다. 실패 원인은 보호 시험(`AT-01`)의 임시 폴더 경로 정규화 누락으로, 구현자는 보호 시험을 수정할 수 없어 설계 정정(ΔV2)을 요청한다. |
| 게이트 결과 | 해당 없음(r1.1 [`evidence/gate/r1.1.md`](evidence/gate/r1.1.md) Linux PASS 이후 코드 변경 없음 · Windows CI [`49084929927`](https://github.com/muzaby/orca-skin/actions/runs/49084929927) `AT-01` 1건 실패). |
| 설계 대비 차이 | 해당 없음. |
| Product/UX 파생 검토 | 해당 없음 — 프로덕션(`SessionRuntime`)은 `requestApproval`(`canUseTool`)과 `vitest-setup.mjs` 의 `realpathSync.native` 홈 격리를 사용하며, 이 문제는 `canUseTool` 없이 `tmpdir()` 를 직접 `cwd` 로 쓰는 `AT-01` 픽스처에서 발생한다. |
| 발견 | **PLAN_GAP 1건(차단)** — `AT-01` 보호 시험 `tmpdir()` 8.3 짧은 이름(`RUNNER~1`) 미정규화(아래 상세). |

- 발견(PLAN_GAP — 설계자 정정 필요):
  - **Windows CI `AT-01` (`claude-acp-content.cli.integration.test.ts:290:31`) `Read` 도구 `status: 'cancelled'` 실패**: GitHub Actions `windows-latest` CI([`49084929927`](https://github.com/muzaby/orca-skin/actions/runs/49084929927))에서 `expect(tool[1]!.status).toBe('completed')` 가 `Received: "cancelled"` 로 실패했다(나머지 1,318파일은 전부 통과).
  - **원인·재현 증거**: `claude-acp-content.cli.integration.test.ts:110` 은 `root = await mkdtemp(join(tmpdir(), 'oo-0351-acp-'))` 를 쓰는데, Windows CI 의 `tmpdir()` 는 8.3 짧은 별칭(`C:\Users\RUNNER~1\AppData\Local\Temp`)이다(`app/scripts/vitest-setup.mjs:27-29`). 번들 Claude CLI(`2.1.337`)는 `cwd` 의 실경로(`runneradmin`) 기준으로 `Read` 의 `file_path` 를 대조하므로, `linkCwd+linkFile` 및 `realCwd+linkFile` 양쪽 모두에서 `canUseTool` 이 없으면 `system/permission_denied` + `tool_result_meta[].non_execution_kind: "user-rejected"` 를 내며(`linkCwd+realFile` · `realCwd+realFile` 은 통과), `acp-content.ts:222` 가 이를 `status: 'cancelled'` 로 변환한다.
  - **설계자 정정 대상**: 보호 시험 원본 [`docs/handoff/0351-acp-content-updates/tests/claude-acp-content.cli.integration.test.ts`](tests/claude-acp-content.cli.integration.test.ts) (및 사본 `app/scripts/e2e/claude-acp-content.cli.integration.test.ts`) `:110` 의 `root` 를 `realpathSync.native(await mkdtemp(join(tmpdir(), 'oo-0351-acp-')))` (`node:fs` 에서 `realpathSync` import)로 고정해 `cwd`·`file` 이 실경로를 쓰도록 한다(`vitest-setup.mjs:29` · `git-cli.test.ts:148` 동일 규약).
- 대상 커밋: `(r1.2 구현 — PLAN_GAP, 좌표는 INDEX)`

## [구현자 기입] 구현 보고 (r1.3)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **IMPL_DONE — ΔV2 보호 시험(`AT-01`) 실경로 정정 확인 완료.** 프로덕션·테스트 코드 변경 없음(`7a04a753` 의 고친 보호 시험 사본 6/6 원본과 바이트 동일). |
| 게이트 결과 | [`evidence/gate/r1.3.md`](evidence/gate/r1.3.md) **PASS** — 244s/600s · 보호 6/6 동일 · pair 9/9 통과(UT 3 · IT 2 · ST 1 · AT 3) · 변이 111/111 red(등록 M1~M7 7/7 red · C1~C6 항 104/104 red · green 0 · SKIP 0) · 찾은 것 0. |
| 설계 대비 차이 | 해당 없음 — 코드 변경 없음. |
| Product/UX 파생 검토 | 해당 없음 — 코드 변경 없음(r1 검토와 동일). |
| 발견 | 해당 없음 — r1.2 PLAN_GAP(`AT-01` 임시 루트 실경로)이 ΔV2(D-019) 로 닫힘. |

- 게이트 밖 확인: `npx eslint ./src ./scripts --quiet`: 0 error · `npm run typecheck`(node·web·test): 0 error · `check-ui-thread: OK` · `check-doc-inventory --check: ok` · `check-test-budgets: ok` · `check-product-naming: OK` · `check-compositor-rules: OK` · `check-migrations-appendonly: ok`.
- CI: push 후 GitHub Actions(`ci.yml` windows-latest 및 `handoff.yml`) 결과 확인.
- 대상 커밋: `(r1.3 구현 — 검증자 기입)`



## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | root 실행 환경에서 AT-01 하위 에이전트 장면이 CLI 거부(`--dangerously-skip-permissions` under root)로 시간 초과 | verify 1 D1 | 불필요 — 환경(0261 기존 플래그) · 비-root 게이트 PASS · Windows CI 통과 | 닫힘 |
| 2 | §7 AC1 행 문구가 Glob — ACTIVE D-016 은 Read | verify 1 D2 | 불필요 — 갱신 메모 D-016 ↔ AC1 · 보호 AT-01 이 D-016 을 따름. 다음 설계 턴이 문구를 맞춘다 | 열림(문구) |
| 3 | init 전 하네스 종료 시 수명 기계가 갱신 0건 | verify 1 D3 | 불필요 — 0347 상속 · 그림자 단계 | 닫힘 |

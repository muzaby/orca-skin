# Plan — 0353-acp-prompt-submission

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정은 [0351 design.md](../0351-acp-content-updates/design.md)(H3b·H4b 설계)가 갖고, 이 plan 이 H4b 를 둘로 나눈 첫째다(D-001).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0353-acp-prompt-submission` |
| 작성자 | Claude Code |
| 일자 | 2026-12-14 |
| 매핑 | 재설계 시리즈 H4b 의 첫째 — 보드 `## 새 handoff 후보` "H4b 삽입 확정·포트 prompt 제출" 행을 둘로 나눠 승격 |
| 상태 | **READY** — 시제품(설계 턴 트리)·보호 시험 5 + 0347 정정 1·`gate.json` |
| 선행 | 0352(설정 옵션) verify PASS |
| 기준 커밋 | `253178e5e`(DRAFT) — 목록 A·B 는 이 트리에 적용한다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 처리기는 Orcinus orca 입력을 `pushTurn`(이어지는 턴)과 `sendMessage`·`submitInitial`(채널을 띄울 때)로 하네스에 넘긴다. ACP 표준의 삽입 확정(0354)은 모든 입력이 `session/prompt` 로 가야 응답의 messageId 로 배치를 알 수 있다.
- 완료 후 달라지는 것: 처리기가 모든 Orcinus orca 입력(턴 프롬프트·프렐류드·이어지는 턴)을 포트 `prompt` 로 보낸다 — 첨부는 ACP 블록, 요구 앵커는 요청 `_meta`. 채널을 띄울 때는 입력 없이 열고 곧바로 prompt 를 보낸다. 확정 방식(echo·첫 모델 출력)은 그대로다(0354 가 바꾼다).
- 성공 한 문장: 사용자가 보는 대기·전달됨·답변 흐름과 하네스가 받는 입력(첨부 포함)이 지금과 같고, 처리기와 어댑터 사이에는 ACP `session/prompt` 만 오간다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "핸드오프 352 구현 후 pass 판정까지 확인했다. 다음 핸드오프 작업을 진행하라" | 라이브 세션 2026-12-14 |
| 명시 결정 | 삽입과 대기 배치의 대조: "Acp v2 표준으로 지원이 가능한 방법으로 대응할 것" — prompt 응답의 messageId(확장 `_meta` 키 되돌리기는 쓰지 않는다) | 라이브 세션 2026-12-14 |
| 명시 결정 | '전달됨' 표시 = "prompt 를 보내는 순간" · H4b 를 "둘로 나눔"(0353 제출 → 0354 확정, "0353 은 보내는 길만 바꿔 화면 동작이 거의 그대로다") · 하네스 입력 기록 이전은 "H5 로 미룸" | 라이브 세션 2026-12-14 |
| 사용자 규칙 | "두 번 일하지 말것" · "테스트는 이전 결과를 참고하여 작성하라" | 라이브 세션(이 시리즈) |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | H4b 를 둘로 나눈다 — 0353 = 포트 prompt 제출(모든 Orcinus orca 입력이 `session/prompt`, 첨부·요구 앵커 ACP 블록·요청 `_meta`, 채널을 띄울 때도 "세션 열기 → prompt", 처리기의 `pushTurn`·`submitInitial` 경로 퇴역, 확정 방식은 그대로). 0354 = 삽입 확정(`user_message` + prompt 응답 messageId 로 echo·첫 모델 출력 확정을 대체) | ACP 표준 대조는 모든 입력이 prompt 일 때만 성립한다. 각 게이트를 작게 한다 | 사용자 2026-12-14 | ACTIVE | — |
| D-002 | 삽입과 대기 배치는 ACP 표준으로 잇는다 — prompt 응답의 messageId. `user_message` 의 `_meta` 로 요청 키를 되돌리는 확장은 쓰지 않는다. design S-10 의 "표지 → 응답" 은 0354 가 정한다 | 사용자 결정 | 사용자 2026-12-14 | ACTIVE | — |
| D-003 | '전달됨'(취소 불가) 표시는 처리기가 prompt 를 보내는 순간이다. 삽입 전에 보내기가 실패하면 다시 '취소 가능'으로 되돌린다(지금 되돌리기 길) | ACP prompt 에는 수락 응답이 없고, 두 하네스는 받은 입력을 거둘 수 없다(0347 D-011) — 지금의 "수락 뒤 전달됨"과 뜻이 같다 | 사용자 2026-12-14 | ACTIVE | — |
| D-004 | 하네스가 스스로 넣은 입력(`input.received`)의 기록은 지금 길 그대로다 — `user_message` 출처 `_meta` 로 옮기는 일은 H5 | 사용자 결정 | 사용자 2026-12-14 | ACTIVE | — |
| D-005 | 첨부·요구 앵커의 ACP 모양 — 본문은 첫 `text` 블록, 이미지 첨부는 `image`(base64 · 경로가 있으면 `uri` = file URL), 텍스트 첨부는 `resource_link`(`uri` = file URL · `name` · `mimeType` · `size`). ACP 필드가 없는 원형 값(id·출처·경로 원문·sha256, base64 제외)은 블록 `_meta["com.orcinus-orca/attachment"]`, 요구 앵커는 요청 `_meta["com.orcinus-orca/requirements"]`. 그 밖 블록(`resource` 등)은 -32602. 어댑터는 블록을 같은 턴 입력으로 되돌려 지금 하네스 입력을 만든다 | ACP 표준 블록 + `_meta` 확장(ACP extensibility). 지금 Claude(`@` 멘션·이미지 블록)와 OpenCode(file 파트)가 같은 네 값에서 하네스 입력을 만든다 | D-002 · 설계 턴 조사(§8) | ACTIVE | — |
| D-006 | 넘기지 않은 prompt 거부의 다음 길은 JSON-RPC `error.data["com.orcinus-orca/unsent"]` 다 — `restart`(이 채널은 입력을 더 받지 않는다: 보내기 전 상태로 · 채널 내림 · 새 채널에 같은 prompt) · `retry`(채널 유지: 입력을 사용자에게 돌려줌 · 원 오류) · `failed`(넘기지 못함: 보내기 전 상태로 · 채널 내림 · 원 오류). 표지 없는 거부(넘긴 뒤 채널이 닫혀 삽입되지 않음)와 시도가 끝난 뒤의 거부는 처리기가 건드리지 않는다(채널 스트림 오류 · 미확정 예약의 지금 길) | ACP 는 "오류 응답 = 삽입되지 않음"이고 prompt 오류의 `data` 를 정하지 않는다(JSON-RPC 구현 정의 값). 지금 `pushTurn` 결과(`restartBeforeAccept`·`McpAdmissionError`·`rejectedBeforeAccept`·예외)와 1:1 이라 보이는 흐름이 같다 | D-003 · ACP v2 prompt-lifecycle | ACTIVE | — |
| D-007 | 어댑터 prompt 대기열 — 받은 차례로 넘기고, 같은 동기 구간에 온 prompt 묶음은 한 번의 입장(MCP 확인)으로 함께 넘긴다. 같은 키는 같은 응답(오류 뒤 키 비움). 중단(interrupt · `session/cancel`)은 넘기기 전 prompt 를 그 자리에서 -32800(`retry`)으로 거부하고, 넘긴 묶음은 거부하지 않는다 | 지금 스폰 입력(프렐류드 + 본 프롬프트)은 한 번의 입장으로 함께 넘어간다 — 사이에 I/O 가 끼면 CLI 가 앞 입력만으로 턴을 시작한다. ACP: 받은 차례로 삽입 · cancel 은 넘기지 않은 prompt 를 -32800. 넘긴 입력은 거둘 수 없다(ADR-017 경계) | D-001 · ACP v2 | ACTIVE | — |
| D-008 | 이월 프렐류드는 배치마다 자기 prompt · 자기 사용자 메시지다. Claude 는 지금과 같다. OpenCode 는 본 prompt 보다 앞 id 로 응답 없이(`noReply`) 저장한다 — 지금은 본문에 이어 붙인 한 메시지였고 프렐류드 첨부가 빠졌다(이제 실린다). 응답은 하나다 | ACP: 다른 제출은 다른 messageId — 여러 prompt 를 한 메시지로 합칠 수 없다. 0354 가 배치마다 messageId 로 확정한다 | D-002 | ACTIVE | — |
| D-009 | 처리기는 포트 prompt 를 알리는 어댑터(`SessionAdapter.acpPrompt` — Claude·OpenCode)에만 새 길을 쓰고 채널을 `TurnRequest.openOnly` 로 연다. 알리지 않는 어댑터(mock·시험 흉내)와 어댑터 직접 호출(시험·smoke)은 지금 길이다 — 옛 길(spawn 입력·`pushTurn`·`submitInitial`·표지)은 H5 가 지운다 | 처리기 ↔ 어댑터 길만 바꾸고, 지금 길을 쓰는 시험 흉내 수십 개(§8 전수)를 H5 와 두 번 고치지 않는다 | D-001 · 사용자 규칙 | ACTIVE | — |
| D-010 | 요청 키(`idempotencyKey`) = 대기 배치 uuid — Claude 는 SDK 메시지 uuid, OpenCode 는 echo 상관키로 쓴다. 복구 이력은 열기만 한 채널에서 키가 `promptUuid` 인 prompt 에만 붙인다 | 0353 의 확정(echo · 첫 모델 출력)과 실패 귀속(`responseInputIds`)을 그대로 둔다(D-001) | D-001 | ACTIVE | — |
| D-011 | OpenCode 열기만 한 채널의 첫 제출 실패는 지금처럼 채널의 실패다 — run() 이 분류한 오류를 스트림으로 알리고, 그 prompt 는 표지 없이 거부한다. 이어지는 턴의 실패는 지금처럼 채널을 은퇴시키고 `failed` 다 | 지금 OpenCode 첫 제출 실패는 스트림의 `error` 이고 이어지는 턴 실패는 `pushTurn` 예외다 — 사용자에게 보이는 오류와 재시도가 같아야 한다 | D-006 | ACTIVE | — |

### 갱신 메모

- 첫 판(DRAFT, `253178e5e`): 사용자 결정 넷(D-001~D-004).
- 이 판(READY): 시제품·조사로 D-005~D-011. D-009 가 D-001 의 "처리기 `pushTurn`·`submitInitial` 경로 퇴역" 범위를 정한다 — 포트를 알리는 두 어댑터에서 퇴역, 옛 길 삭제는 H5. D-003 의 결과로 MCP 입장 확인 동안에도 이미 '전달됨'이다(지금은 확인 뒤 전달됨) — 사용자가 고른 "보내는 순간"의 뜻 그대로다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 ↔ AC1·AC2·AC6 · D-003 ↔ AC3·AC6 · D-005 ↔ AC1·AC7 · D-006 ↔ AC4·AC6 · D-007 ↔ AC7 · D-008 ↔ AC5 · D-009 ↔ AC6 · D-010 ↔ AC1·AC2 · D-011 ↔ AC4 · D-002·D-004 ↔ §6 비범위.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — ACP 표준 확정(0354)은 모든 입력이 prompt 여야 응답 messageId 로 배치를 안다 | D-002 |
| 이미 되는가 | 포트 `prompt` 는 있다(0347·0348) — text 만 받고, 처리기가 부르지 않는다 | `acp-port.ts`(기준) `acpPromptText` · `session-runtime.ts`(기준) runAttempt |
| 더 작은 해법 | 처리기만 바꾸고 첨부는 text 로 — 하네스 입력이 바뀐다(이미지·`@` 멘션 소실) | D-005 |
| 기존 결정과 충돌 | 0347 AT-01 이 "이미지 prompt 는 -32602" 를 잠갔다 — 첨부를 받으면 깨진다 | 0347 원본·사본을 `resource` 블록으로 고친다(이 설계 커밋, 현재 코드와 호환) |
| ACP 를 벗어나는가 | 아니다 — 오류 data · 블록·요청 `_meta` 는 ACP 의 확장 자리다. 여러 prompt 를 한 메시지로 합치지 않는다(D-008) | ACP v2 prompt-lifecycle · extensibility |

## 5. 동작 / 사용자 흐름

1. 유휴 세션에서 보낸다 — 채널이 없으면 처리기가 입력 없이 연다(`openOnly`). 대기 배치를 prompt 로 보내는 순간 '전달됨'이다. 하네스가 답하면 지금처럼 확정된다(echo · 첫 모델 출력).
2. 이어지는 턴 — 살아 있는 채널에 prompt 하나를 보낸다(설정은 그 전에 0352 대로).
3. 채널이 죽은 뒤 보낸다 — 새 채널을 열고 이월 배치(프렐류드)와 새 입력을 같은 차례에 prompt 로 보낸다. 어댑터는 한 번의 입장으로 함께 넘기고 응답은 하나다.
4. 넘기기 전 실패 — 아래 표. 넘긴 뒤 채널이 죽으면 지금처럼 채널 오류로 턴이 끝나고 미확정 입력은 다음 채널로 이월된다.

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| prompt 보냄 | 보낸 직후 `commitInitialSubmission` | '전달됨' — MCP 입장 확인 중에도(D-003) |
| `restart` — Claude 입력 자원 변경 · OpenCode 실패 은퇴 | 보내기 전 상태로 → 채널 내림 → 새 채널 열기 → 같은 키로 다시 prompt | 조금 늦게 답 — 지금 `restartBeforeAccept` 와 같다 |
| `retry` — OpenCode MCP 입장 실패 · 넘기기 전 중단 | 입력을 돌려줌(되돌림) · 채널 유지 · 원 오류 | 입력창으로 돌아옴(+ 오류) — 지금 `McpAdmissionError`·Claude 중단과 같다 |
| `failed` — 닫힌 스트림 · OpenCode HTTP 실패 | 보내기 전 상태로 · 채널 내림 · 원 오류 | 재시도 가능 오류면 자동 재시도(새 채널), 아니면 오류 + 입력창 — 지금과 같다 |
| 표지 없는 거부 — 넘긴 뒤 채널 닫힘 · OpenCode 첫 제출 실패 | 처리기는 건드리지 않음 | 채널 오류로 턴 끝 — 지금과 같다 |
| 시도가 끝난 뒤 온 거부 | 건드리지 않음 | 미확정 예약의 지금 길(orphaned → 이월) |

### 파생 UX / 엣지케이스

- 넘기기 전 중단: 어댑터가 interrupt 안에서 그 prompt 를 바로 거부해(D-007) 같은 시도가 입력을 돌려준다 — 입력창 복원(0301 D-017)이 그 뒤에 돈다. OpenCode 는 지금 이 경우 입력을 '전달됨'으로 둔 채 잃었다(이제 돌려준다).
- 여러 prompt 중 일부만 넘긴 뒤의 거부(묶음 사이)는 없다 — 한 묶음은 한 번에 넘기거나 넘기지 않는다(D-007). OpenCode 앞 prompt 저장 중 HTTP 실패는 묶음 전체 `failed` 다(§17 경계).

## 6. 범위 / 비범위

- 범위: 공통 prompt 모듈(블록 ↔ 턴 입력 · 대기열) · 거부 표지 · 처리기 전환(열기 → prompt · 거부 처리) · 두 어댑터의 넘기기·열기만 한 채널 · OpenCode 프렐류드 메시지 · ADR-021 · 현재 상태 문서.
- 비범위: 삽입 확정(0354, D-001·D-002) · 하네스 입력 기록(H5, D-004) · `LiveTurn.pushTurn`·`submitInitial`·`sendMessage` 입력·표지 삭제(H5, D-009) · 처리기 중단을 `acp.cancel` 로 바꾸기(중단 영수증 0151 이 `interrupt` 에 기대어 H5).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 확정을 `user_message` + messageId 로 | 아니오 — 이 handoff 가 길을 연다 | 0354(보드 후보) |
| 옛 길 삭제 | 아니오 — 표지 하나로 갈린다 | H5 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 대기열·요청 조립·처리기·Claude 어댑터(SDK 흉내) When 첨부(텍스트·이미지)·요구 앵커 첫 턴 → 이어지는 턴(이미지) → 채널을 내리고 프렐류드 둘 + 새 입력 → 다시 내리고 이월 하나 + 복구 이력 턴을 포트 길과 지금 길(표지 없는 같은 어댑터)로 보냄 Then 채널 셋 모두 `openOnly` · prompt 키가 배치 uuid 차례 · SDK 사용자 메시지(내용·uuid·차례)가 지금 길과 같다 · 복구 이력은 `promptUuid` 메시지에만(이월 메시지엔 없음) · `recovery.onPrompt` 가 같은 uuid | `tests/claude-acp-prompt.test.ts` → `app/src/agent/app/chat-turn/claude-acp-prompt.test.ts` | `buildTurnRequest → SessionRuntime.runPromptAttempt → openForPrompt(sendMessage openOnly) → acp.prompt(acpPromptRequest) → 대기열 → admitInput → pushInput` |
| R-01 | AT-02 / AC2 | Given 실제 대기열·처리기·OpenCode 어댑터(흉내 HTTP) When 첨부 첫 턴 → 이어지는 턴을 두 길로 Then `prompt_async` 본문(messageID 밖)이 같다 · 포트 길만 `openOnly` | `tests/opencode-acp-prompt.test.ts` → `app/src/agent/app/chat-turn/opencode-acp-prompt.test.ts` | `… → acp.prompt → handPrompts → submit(initial) → promptAsync` |
| R-02 | AT-01·AT-02 / AC3 | (같은 시험) 하네스가 입력을 읽는 순간(SDK 흉내가 읽을 때 · `prompt_async` 를 받을 때) 예약이 이미 '전달됨'이다 — SDK 흉내는 삽입을 알리지 않는다(처리기가 삽입을 기다리지 않음) | 위 둘 | `promptAndConsume → commitInitialSubmission` |
| R-02 | AT-02 / AC4 | Given OpenCode When 첫 prompt 의 HTTP 거부 Then 전달됨 한 번 · 이벤트 `session.updated`·`error`(지금과 같다). When 이어지는 턴의 HTTP 거부 Then 두 길의 오류가 같고 다음 입력은 새 채널(열기 2) | `tests/opencode-acp-prompt.test.ts` | `handPrompts → started.reject(run 오류) · close + failed → promptRejected → teardown` |
| R-03 | AT-02 / AC5 | Given 이월 배치 둘(하나는 이미지) + 새 입력 When 포트 길로 보냄 Then 앞 둘은 `noReply` 메시지(자기 파트)이고 id 가 본 prompt 보다 앞 차례 · 본 prompt 는 자기 본문만 · echo 가 배치마다 자기 메시지 id · 응답(telemetry) 하나. Claude 는 AC1 의 프렐류드 턴이 지금과 같다 | `tests/opencode-acp-prompt.test.ts` | `handPrompts → submit(preludes) → session.prompt(noReply) → promptAsync` |
| SD-01 | ST-01 / AC6 | 포트 표지 어댑터: 스폰 = `openOnly` 열기 → 프렐류드 → 본 prompt → 전달됨(삽입 전) · 이어지는 턴 = prompt 하나(pushTurn·새 채널 없음) · `retry` = reopen → rollback · 채널 유지 · 원 오류 · `failed` = reopen · 채널 내림 · 원 오류 · `restart` = reopen · 채널 내림 · 새 채널에 같은 prompt · 표지 없는 거부·늦은 거부는 건드리지 않음 · 묶음이 함께 거부돼도 되돌림은 한 번 · 보내기 직전 낡은 예약은 보내지 않고 `submission_stale` · 채널 스트림 오류는 그대로 턴 오류 · 중단이 넘기기 전 prompt 를 거부하면 send 가 끝나기 전에 reopen → rollback · 표지 없는 어댑터는 지금 길 | `tests/session-runtime.acp-prompt.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-prompt.test.ts` | `SessionRuntime.runAttempt → runPromptAttempt · promptAndConsume · promptRejected` |
| AR-01 | IT-01 / AC7 | 블록 ↔ 턴 입력 왕복·모양(D-005) · 거부 표지(D-006) · 대기열(D-007: 차례 · 묶음 · 다음 묶음 · 같은 키 · 넘기기 전 취소는 그 자리에서 · 넘긴 뒤 취소 없음 · failed·그대로 · 받지 않는 블록) | `tests/acp-prompt.contract.test.ts` → `app/src/agent/adapters/common/acp-prompt.contract.test.ts` | `acpPromptRequest · acpPromptInput · createAcpPromptQueue · acpPromptUnsent` |
| R-04 | AT-03 / AC8 | ADR-021 이 결정·포기·invariant 절, 다섯 경로, 이름 아홉(`openOnly`·`acpPrompt`·`com.orcinus-orca/unsent`·`restart`·`retry`·`failed`·`com.orcinus-orca/attachment`·`com.orcinus-orca/requirements`·`noReply`), ADR-015·017·018·020·0351 design·이 plan 링크 · ADR 목록·docs 라우팅 · `provider-runtime.md`(`acp-prompt.ts`·ADR-021) · `runtime-ipc.md`(ADR-021, "후속 턴은 `pushTurn`으로 잇는다"·"최초 프롬프트 또는 `pushTurn`" 없음) | `tests/acp-prompt-adr.test.ts` → `app/scripts/policy/acp-prompt-adr.test.ts` | 문서 |
| (0347 R) | AT / AC9 | REGRESSION — 받지 않는 내용은 -32602(이제 `resource` 블록으로 본다) · 0347·0348·0350·0351·0352 의 실제 CLI·처리기 시험이 그대로 | 0347 원본(이 커밋에서 고침) → 사본 · 0348·0350·0351·0352 사본 | 0347~0352 경로 |

### AC 검증 주의사항

- AT-01·AT-02 의 "지금 길"은 같은 어댑터에서 `acpPrompt` 표지만 지운 것이다 — 처리기의 옛 길(spawn 입력·pushTurn)을 거친다(D-009). 두 길 사이의 차이만 본다.
- AT-01 의 SDK 흉내는 `user_message_uuids` 를 내지 않는다 — 삽입이 오지 않아도 턴이 끝나고 전달됨이어야 한다(AC3).
- 0347 원본 정정: 이미지 → `resource` 블록. 기준 트리(`acpPromptText`)도 시제품도 -32602 다 — 설계 턴이 둘 다에서 통과를 확인했다(§19-C).

## 7-A. V / Trace Matrix

Delta V — 기준 0347~0352(`253178e5e`) + 증분.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1·AC2 · D-001·D-005·D-010 | NEW | — |
| R-02 | R | §7 AC3·AC4 · D-003·D-006·D-011 | NEW | — |
| R-03 | R | §7 AC5 · D-008 | NEW | — |
| R-04 | R | §7 AC8 · ADR-021 | NEW | — |
| SD-01 | SD | §5 · D-003·D-006·D-009 | CHANGED | 0350 SD(처리기 턴 진행) — 제출 단계를 prompt 로 |
| AR-01 | AR | §10 · D-005·D-006·D-007 | CHANGED | 0347 AR(에이전트 포트 prompt) — text 만 → 첨부·거부 표지·대기열 |
| MD-01 | MD | 표 C1 · D-005 | NEW | — |
| MD-02 | MD | 표 C2 · D-007 | NEW | — |
| MD-03 | MD | 표 C3 · D-006 | NEW | — |
| MD-04 | MD | 표 C4 · D-006 | NEW | — |
| MD-05 | MD | 표 C5 · D-007·D-010 | CHANGED | 0347 Claude 채널 |
| MD-06 | MD | 표 C6·C7·C8 · D-007·D-008·D-011 | CHANGED | 0348 OpenCode 채널 |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01·R-02·R-03 ↔ AT-01·AT-02 | REQUIRED | 대기열 → 처리기 → 어댑터 → 하네스 입력 | `tests/claude-acp-prompt.test.ts` · `tests/opencode-acp-prompt.test.ts` | C5~C8 · M3·M4 | T2 |
| VP-02 | R-04 ↔ AT-03 | REQUIRED | 문서 | `tests/acp-prompt-adr.test.ts` | — | T2 |
| VP-03 | (0347·0348·0350·0351·0352 R) ↔ AT | REGRESSION | 실제 CLI | 0347(고침)·0342·0352·0351·0348 사본(`scripts/e2e/*`) | — | T2 |
| VP-04 | SD-01 ↔ ST-01 · (0347·0350·0351·0352 SD) | REQUIRED · REGRESSION | 처리기 | `tests/session-runtime.acp-prompt.test.ts` · 처리기 기존 시험 10 | C4 · M1·M2 | T1 |
| VP-05 | AR-01 ↔ IT-01 | REQUIRED | 공통 prompt 모듈 | `tests/acp-prompt.contract.test.ts` | C1~C3 · M5 | T1 |
| VP-06 | (0348·0351·0352 AR · 0250 IT) ↔ IT | REGRESSION | OpenCode 채널 · 실제 대기열 | 0351·0352 채널 사본 · `opencode-runtime.test.ts` · `opencode-continuation.test.ts` · `adapter-input.test.ts` | — | T2 |
| VP-08 | MD-01~MD-04 ↔ UT | REQUIRED | 공통 prompt 모듈 · 포트 · 처리기 | 구현자 — `acp-prompt.test.ts`(신규) · `acp-port.test.ts` · `session-runtime.prompt.test.ts`(신규)(표 C1~C4) | C1~C4 | T1 |
| VP-09 | MD-05·MD-06 ↔ UT | REQUIRED | 두 채널 | 구현자 — `adapter.acp-prompt.test.ts`(신규) · `channel.acp-prompt.test.ts`(신규)(표 C5·C6) · 표 R 의 `adapter.acp-port.test.ts` · `channel.acp-port.test.ts` + 회귀 `adapter.output-style.test.ts` · `adapter.persistent.test.ts` | C5~C8 | T2 |

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 처리기 제출 = 스폰 `sendMessage(req)`(+ `submitInitial`) · 이어지는 턴 `live.pushTurn` — 결과 `accepted`·`restartBeforeAccept`·`rejectedBeforeAccept` · `McpAdmissionError` | `session-runtime.ts`(기준) runAttempt · `types.ts` `AdapterSubmissionOutcome` |
| 수락 뒤 `commitInitialSubmission`(전달됨) · 수락 전 실패는 `submitting` 그대로 → 코디네이터 재시도(reopen) 또는 체인 끝 rollback → 입력창(0301 D-017) | `turn-coordinator.ts:704-748` · `send.ts:760-775` · `pending-message-queue.ts` rollback(submitting 만) · reopenMany(submitted → submitting) |
| 두 어댑터는 (text, 텍스트 첨부, 이미지, 요구 앵커)로 하네스 입력을 만든다 — Claude `buildTurnContent`(이미지 블록 · `@"경로"` · 요구 앵커 문장), OpenCode file 파트(텍스트 = file URL, 이미지 = data URL; 요구 앵커 안 씀) | `claude/adapter.ts`(기준) `batchContent` · `opencode/v1/channel.ts`(기준) submitPrepared |
| 스폰 입력: Claude 는 프렐류드·본 프롬프트를 각자 uuid 의 SDK 메시지로 한 번의 입장에 넣는다 · OpenCode 는 프렐류드 본문을 본 프롬프트에 이어 붙인 한 메시지(프렐류드 첨부 빠짐) + 프렐류드마다 echo(같은 메시지 id) | `claude/adapter.ts`(기준) initialInputs · `opencode/v1/channel.ts`(기준) submitPrepared |
| 두 어댑터 `acp.prompt` 는 text 블록만(-32602) · Claude 는 임의 uuid · 두 채널의 키 기억 | `acp-port.ts`(기준) `acpPromptText` |
| OpenCode 중단은 입장 중 제출을 `accepted` + 중단 알림으로 끝낸다(입력은 전달됨인 채 하네스에 없음) | `channel.ts`(기준) pushTurn catch |
| ACP v2: 오류 응답 = 삽입되지 않음 · 삽입 뒤에는 오류 불가 · 오류 뒤 같은 키로 다시 보낼 수 있다 · cancel 은 넘기지 않은 prompt 를 -32800 · 받은 차례로 삽입 · 다른 제출은 다른 messageId · 삽입 전 수락 신호 없음 · prompt 오류 `data` 정의 없음 | agentclientprotocol.com/protocol/v2/prompt-lifecycle.md · schema.md(2026-12-14 읽음) |
| OpenCode `session.prompt` 의 `noReply` — 메시지를 응답 없이 저장(지금 명령 경로가 문맥 주입에 쓴다) | `channel.ts`(기준) command 경로 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---|---|
| 처리기 제출 길을 쓰는 시험(흉내 LiveTurn·직접 호출) | `rg -l "pushTurn\|submitInitial" app/src -g '*.test.ts'` | 32파일(보호 사본 8 — 0350 셋·0351 하나·0352 넷) | D-009 — 표지 없는 흉내는 지금 길 그대로라 고치지 않는다 |
| 어댑터 `sendMessage` 직접 호출 | `rg -n "\.sendMessage\(" app/src app/scripts` | 시험 14파일(e2e 포함 · 0339 사본) · smoke 스크립트 2 | `openOnly` 없으면 지금 입력 길(D-009) |
| text 만 단언하는 보호 시험 | `rg -n "type: 'image'\|32602" docs/handoff/*/tests` | 0347 AT-01 1곳 | 원본·사본 고침(이 커밋) |
| 시제품이 바꾼 기존 UT 기대 | 시제품 트리 `vitest run src/agent scripts/policy` | 5사례(2파일) · 보호 0 | 표 R |
| §10 자리 census | `site_census.mjs`(§19-B) | §19-B | — |

### 수치 / 전칭 표현 검산

- "보호 시험 5 + 정정 1": IT-01 · ST-01 · AT-01 · AT-02 · AT-03 + 0347 AT-01.
- "이름 아홉"(AT-03): `openOnly`·`acpPrompt`·`com.orcinus-orca/unsent`·`restart`·`retry`·`failed`·`com.orcinus-orca/attachment`·`com.orcinus-orca/requirements`·`noReply`.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

```text
AS-IS  스폰:   sendMessage(req: 본문·첨부·프렐류드) [+ submitInitial] → 수락 → 전달됨
       이어짐: pushTurn(본문·첨부) → accepted | restartBeforeAccept | rejectedBeforeAccept | McpAdmissionError → 전달됨
TO-BE  스폰:   sendMessage({...req, openOnly}) → pump → acp.prompt(프렐류드…, 본) → 바로 전달됨 → 프레임 소비
       이어짐: acp.prompt(본) → 바로 전달됨 → 프레임 소비
       거부:   prompt 오류 data unsent → promptRejected → frame.fail → restart(새 채널·같은 prompt) | retry(돌려줌) | failed(채널 내림·원 오류)
       어댑터: createAcpPromptQueue(묶음 넘기기) — Claude admitInput 한 번 · OpenCode 앞 prompt noReply + 본 promptAsync
```

| 비교 축 | AS-IS | TO-BE | V 연결 |
|---|---|---|---|
| 처리기 ↔ 어댑터 | LiveTurn 메서드 셋(sendMessage 입력·submitInitial·pushTurn) | `acp.prompt`(+ `openOnly` 열기) | SD-01 · AR-01 |
| 전달됨 | 어댑터 수락 뒤 | 보내는 순간 | R-02 |
| 첨부 | TurnContinuation 필드 | ACP 블록 · `_meta` | AR-01 · MD-01 |
| 거부 | 결과 종류 · 예외 종류 | 오류 data 표지 | MD-03 · MD-04 |
| 프렐류드(OpenCode) | 본문에 이어 붙임 | 자기 메시지(noReply) | R-03 · MD-06 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약 | SSOT | 자리 | 핵심 | 규칙 칸 ↔ UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-05·08 | 블록 ↔ 턴 입력 | `acp-prompt.ts` | `:45-76`(요청) · `:82-123`(되돌림) | C1 | 표 C1 |
| MD-02 / VP-05·08 | 대기열 | `acp-prompt.ts` | `:171-264` | C2 | 표 C2 |
| MD-03 / VP-05·08 | 거부 표지 | `acp-port.ts` | `:71-103` | C3 | 표 C3 |
| MD-04 / VP-04·08 | 처리기 제출·거부 | `session-runtime.ts` | `:483-486`(갈래) · `:601-761` | C4 | 표 C4 |
| MD-05 / VP-01·09 | Claude 넘기기 | `claude/adapter.ts` | `:627-640`(열기) · `:986-1022`(넘기기) · `:1368-1380`(중단) | C5 | 표 C5 |
| MD-06 / VP-01·09 | OpenCode 넘기기 | `opencode/v1/channel.ts` | `:398-402` · `:445-460` · `:480-490` · `:601-680` · `:707-727` · `:991-1011` | C6·C7·C8 | 표 C6 |
| AR-01 | 열기 표지·어댑터 표지 | `turn.ts` `openOnly` · `types.ts` `acpPrompt` · `ports.ts` | — | 비핵심 — 값을 나른다. ST-01·AT 가 본다 | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

**표 C1 — `acp-prompt.test.ts`**(보호 IT-01 밖 분기 — 없음은 `not.toHaveProperty` 로 본다. `toEqual` 은 undefined 속성을 못 가른다): 크기 없는 텍스트 첨부 → `size` 없음 · 경로 없는 이미지 → `uri` 없음 · 키 없음 → `idempotencyKey` 없음 · 요구 앵커 `[]` → 요청 `_meta` 없음 · `_meta` 없는 `resource_link` → 경로 = `fileURLToPath(uri)`·id = uri·mime 없으면 `text/plain` · `_meta` 없는 `image` → 기본 id·이름·출처 · text 블록 여럿 → 빈 줄로 잇기.

**표 C2 — `acp-prompt.test.ts`**: 넘긴 id 가 묶음보다 적음 → 빠진 prompt 는 `failed` · handing 뒤 던짐 → `failed`(취소와 무관) · 기다리는 것 없는 취소 → 아무 일 없음 · 묶음이 시작되기 전 취소 → 기다리던 prompt 모두 `retry` · 기다리는 동안 같은 키 → 같은 promise · 키 `null` → 키 없음(같은 응답으로 묶지 않음) · file URL 이 아닌 `resource_link` uri → -32602 `failed` · 받지 않는 블록의 거부 메시지 = `acpPromptInput` 의 메시지 · Error 아닌 값을 던짐 → 메시지 = 문자열.

**표 C3 — `acp-port.test.ts`**: data 가 `null`·문자열·다른 표지 값 → undefined · cause 없이 만든 거부 → `'cause' in 오류` 거짓 · `acpPromptText` describe 는 지운다(쓰는 곳 없음).

**표 C4 — `session-runtime.prompt.test.ts`(신규, 보호 ST-01 밖 분기)**: 콜백 없는 요청(`canSubmitInitial`·`commitInitialSubmission`·`reopen…`·`rollback…` 없음) → 던지지 않고 보낸다 · `sessionId` null → 요청 `sessionId` '' · `sessionId` 's1' → 's1' · 보내기 직전 낡은 예약 메시지 — 이어지는 턴 `submission_stale:before-continuation` · 스폰 `submission_stale:before-spawn`(둘째 검사) · cause 없는 `failed`·`retry` 거부 → 포트 오류 자체를 던진다.

**표 C5 — `adapter.acp-prompt.test.ts`(신규)**: 출력 스타일 선호가 적용값과 다르면 넘기기 전 `applyFlagSettings({ outputStyle })` 한 번 · 같으면 부르지 않음 · 선호 없음 → 기본값 · 키 → SDK uuid · 키 없음 → 임의 uuid · `openOnly` + 복구 → 키가 `promptUuid` 인 prompt 에만 이력·`onPrompt` · `openOnly` 아닌 채널의 같은 키 prompt → 이력 없음 · `openOnly` → 처음 입력 없음·`submitInitial` 없음 · 출력 스타일 적용 중 interrupt·cancel → 그 prompt -32800 `retry` 이고 그 입력은 SDK 에 가지 않음 · 배포 변경 → `restart` · 닫힌 스트림 → `failed`(cause `submission_rejected:stream_closed`) · image·resource_link 받음 · `resource` -32602 · 묶음 둘 → 입장 한 번·메시지 둘.

**표 C6 — `channel.acp-prompt.test.ts`(신규)**: 실패 은퇴 → `restart` · 실행이 끝난 뒤(`ended`)·요청 신호 중단 뒤 각각 → `failed` · 지금 길로 연 채널(`openOnly` 아님)의 prompt → 세션을 다시 만들지 않고 넘김 · HTTP 실패 거부 메시지 = 원 오류 메시지(Error 아닌 값이면 문자열) · `openOnly` → 첫 prompt 전 세션 생성 없음·첫 묶음이 생성 · 앞 prompt `noReply`·id 차례 · MCP 입장 실패 → `retry`·채널 유지 · 첫 제출 실패 → 표지 없음 + 스트림 오류 · 이어지는 턴 실패 → `failed` + 채널 닫힘 · 넘기기 전 interrupt → `retry` + 중단 알림 · 넘긴 뒤 중단 → messageId(삽입 대기).

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 |
|---|---|---|
| `app/src/agent/adapters/common/acp-prompt.ts` | 신규 | 목록 A |
| `acp-port.ts` | 변경 | `AcpPortError` cause · `ACP_PROMPT_UNSENT`·`acpPromptUnsentError`·`acpPromptUnsent` · `acpPromptText` 삭제(목록 B) |
| `turn.ts` · `node/adapters/common/types.ts` · `node/contracts/ports.ts` | 변경 | `TurnRequest.openOnly` · `SessionAdapter.acpPrompt` · `RuntimeSessionAdapter` 에 `acpPrompt`(목록 B) |
| `claude/adapter.ts` | 변경 | 표지 · `openOnly` 열기 · 대기열 넘기기(출력 스타일·복구·입장 한 번) · interrupt·cancel 의 `cancelUnsent`(목록 B) |
| `opencode/v1/adapter.ts` · `channel.ts` | 변경 | 표지 · `openOnly`(run 이 첫 묶음을 기다림) · `handPrompts` · 앞 prompt `noReply` · `fileParts` · interrupt 의 `cancelUnsent`(목록 B) |
| `features/sessions/session-runtime.ts` | 변경 | `runPromptAttempt`·`openForPrompt`·`promptAndConsume`·`promptRejected`·`abandonFrame`·`recordSpawn`(목록 B) |
| `app/scripts/ui-thread-rules.mjs` | 변경 | `ALLOWED.n.policy` 에 `scripts/policy/acp-prompt-adr.test.ts` |
| ADR-021 · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` §21 · `runtime-ipc.md`(지속 채널·유휴 전송 줄) · `adapters.md:59` | 신규·변경 | AT-03 · 현재 상태 서술 |

### 표 R — 이 handoff 가 바꾸는 기존 시험(구현자)

| 시험 | 바꾸는 칸 | 이유 |
|---|---|---|
| `claude/adapter.acp-port.test.ts` "text 밖 블록이 든 prompt 는 -32602" | 이미지 → `resource` 블록 | D-005 |
| 같은 파일 "입력 id 는 그 응답이 실패할 때 error 에 붙는다" · "같은 idempotencyKey …" | 임의 uuid 대신 요청 키가 SDK uuid(echo 를 키로) | D-010 |
| `opencode/v1/channel.acp-port.test.ts` "text 밖 블록은 -32602" 두 사례 | 이미지 → `resource` 블록 | D-005 |
| `common/acp-port.test.ts` | `acpPromptText` describe 삭제 · 표 C3 | D-005 |
| 0347 AT-01 사본 | 이 설계 커밋이 이미 고쳤다 — 손대지 않는다 | §4 |

### 목록 A — `app/src/agent/adapters/common/acp-prompt.ts`

(시제품 원문 — §19 뒤 부록 A)

### 목록 B — 바뀌는 파일(기준 `253178e5e` 에 적용할 diff)

(시제품 diff — 부록 B. `acpPromptText` 삭제와 문서는 부록에 없다 — 위 표대로 구현자가 쓴다)

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

| 항목 | 내용 |
|---|---|
| producer → consumer | 대기열(배치) → 요청 조립 → 처리기 `acpPromptRequest` → 포트 `acp.prompt` → 어댑터 대기열 → 하네스. 거부: 어댑터 → 오류 data → 처리기 `promptRejected` → 대기열 reopen·rollback |
| 수명 | 열기만 한 채널은 pump 를 먼저 돌린 뒤 prompt 를 보낸다 — OpenCode run() 은 첫 묶음이 세션을 만든 뒤 이벤트를 읽는다(지금 첫 제출과 같은 자리) |
| 오류 | D-006 표 · D-011 |
| 성능 | 묶음마다 입장 한 번(지금 스폰과 같다). OpenCode 프렐류드마다 HTTP 한 번 더(이월 때만) |
| 기존 결정 | 0347 AT-01 의 -32602 단언을 `resource` 로 정정(§4) · 0151 중단 영수증은 interrupt 그대로 · 0301 D-017 입력창 복원은 그대로 기대어 쓴다 · 0350 유휴 보장 그대로 |
| 리스크 | 넘긴 뒤 HTTP 실패(OpenCode)는 지금처럼 넘기지 못한 것으로 본다 — 하네스가 받았을 수 있다(지금과 같은 경계). 묶음 앞 prompt 저장 중 실패면 앞 메시지가 남을 수 있다(묶음 전체 `failed` → 새 채널에 다시 — 이월 때만) |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

> 판정 값은 `gate.mjs`가 낸다. 게이트는 사용자 PC에서 600초 안에 끝나야 한다. 전체 CI(`ci.yml`)는 이 예산 밖이다.

### 시간 분배 (이 PC에서 측정 — 시제품 트리의 `gate.mjs 0353 --label probe`, 2026-12-14. 구현자 새 UT 넷은 빈 시험으로 쟀다)

| 작업 | pair 시험(실측) | 핵심 자리 × 항 변이 × oracle(실측) | 합 | 예산 |
|---|---|---|---|---|
| T1 — 공통 prompt 모듈·거부 표지·처리기 | VP-08 2.3 · VP-05 2.3 · VP-04 7.2 | C1 27 · 62.6s · C2 12 · 27.7s · C3 8 · 18.6s · C4 21 · 54.9s · M1·M2·M5 7.5s | 183s | 280s |
| T2 — 두 어댑터·열기만 한 채널·문서 | VP-09 7.2 · VP-06 6.6 · VP-01 4.6 · VP-03 39.6 · VP-02 2.2 | C5 16 · 64.1s · C6 7 · 32.0s · C7 1 · 4.0s · C8 8 · 36.3s · M3·M4 11.4s | 208s | 320s |
| 전체 | 72s | 105 변이 · 319s | **411s(게이트 경과)** | **600s** |

- 측정: 시제품 트리 `gate.mjs 0353 --label probe` 3회(마지막 411초). 구현자 새 UT 넷(`acp-prompt.test.ts`·`session-runtime.prompt.test.ts`·`adapter.acp-prompt.test.ts`·`channel.acp-prompt.test.ts`)은 빈 시험으로 쟀다 — 작업 예산의 여유(T1 약 97초 · T2 약 112초)가 그 몫이다.
- 줄인 방법: 첫 probe 593초 — 큐 변이 하나가 대기 시간 초과로 122초를 썼다. oracle 마다 `--bail 1 --testTimeout`(3~4초)을 걸고 핵심 자리를 함수 본문으로 좁혔다(235 → 105 변이). 동치 변이를 내던 중복 조건(묶음 `current` 비교 · `closed` · 오류 data 의 typeof)은 시제품에서 지웠다.
- probe 생존 변이(빈 UT 기준) 34: C1 2 · C2 3 · C3 2 · C4 7 · C5 8 · C6 5 · C8 7 — 모두 표 C1~C6 의 UT 입력 칸이 잡는 형태다(빈 UT 로 잰 것이라 남았다).

### gate.json

`base` = `253178e5e`. 보호 시험 5(0347 정정 사본은 0347 `gate.json` 이 대조) · pair 8 · 핵심 자리 8 · 등록 변이 5 · 작업 2. `gate.mjs 0353 --dry-run` 형식 오류 없음(시제품 트리 이번 라운드 변이 105). 기준 트리에서는 새 파일 `acp-prompt.ts` 가 없어 C1 항 계산이 ENOENT 로 멈춘다 — 0352 C1 과 같은 한계다. 핵심 자리 좌표는 시제품 트리 기준이다 — 구현이 줄을 옮기면 검증자가 좌표만 맞춘다.

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'acp!?.prompt(|prompts.prompt(|acpPromptRequest(|acpPromptInput(|openOnly|.acpPrompt|cancelUnsent(|acpPromptUnsent(|.pushTurn(|submitInitial(|(commit|reopen|rollback)InitialSubmission??.?(' app/src -g '!*.test.*' -g '!*.testfixture.*'` | 43줄 · 운반 후보 31 · 목록 32 · 제외 8 · 미분류 0 |

- 목록(시제품 좌표): `session-runtime.ts:483-486·601-761` · `acp-prompt.ts:1-264` · `acp-port.ts:71-103` · `claude/adapter.ts:627-640·690-703·986-1022·1365-1382` · `opencode/v1/channel.ts:398-402·601-680·707-727·991-1011` · `send.ts:763`(체인 끝 되돌림 — `failed`·`retry` 뒤 입력창 복원이 기댄다) · `turn-coordinator.ts:745`(재시도 reopen — `failed` 뒤 자동 재시도가 기댄다).
- 제외 8 — 지금 길(포트 prompt 를 알리지 않는 어댑터, D-009 · H5 가 지운다): `session-runtime.ts:498·513·518·541·566·577` · `channel.ts:918`(`submitInitial`) · `post-turn.ts:102`(보류한 첫 입력의 되돌림 — 0350, 제출 전).

### 19-C. 보호 시험 실패 확인

- 기준 트리(`253178e5e` 생산 파일 + 새 시험 사본)에서: IT-01·ST-01 가져오기 실패 · AT-01 1/1 · AT-02 2/4(HTTP 거부 두 사례는 지금 동작의 대조라 기준에서도 통과) · AT-03 3/3 red.
- 시제품에서: IT-01 11 · ST-01 12 · AT-01 1 · AT-02 4 통과 · AT-03 은 문서 작성 뒤(구현자).
- 고친 0347 AT-01 사본: 기준 트리 4/4 통과 · 시제품 4/4 통과(현재 코드와 호환 — 0343 선례).

### 19-D. 그 밖의 gate

- 하위 가이드: `app/AGENTS.md` §better-sqlite3 ABI — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs`(ALLOWED.n.policy) · `check-test-budgets` · `check-doc-inventory --check` · CI 는 GitHub Actions.
- 이 PC 환경 기준선: `managed-mcp.cli.integration.test.ts`(0339)·`native-cursor.test.ts` 는 SQLite 네이티브 ABI 로 기준 트리에서도 실패한다(`db_failed`) — 변경 무관.
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger 가 D-001~D-004(사용자)를 그대로 두고 D-005~D-011 을 더했다. D-009 는 D-001 의 퇴역 범위를 정한다(갱신 메모).
- [x] Part I 만 읽어도 완료 상태가 보이고(§5 상태표), 핵심 동작이 AC1~AC9 와 §9~§11 에 이어진다.
- [x] AS-IS·TO-BE 가 같은 축(§9 표)이고 Delta 가 파일(§11)·AC 로 추적된다.
- [x] 수치·전칭(§8 검산) · ACP 원문(prompt-lifecycle·schema, 2026-12-14) · 기존 시험 인용을 실측했다.
- [x] AC 마다 동작 기준·보호 시험·도달 경로가 있다. 하네스 입력 동등은 두 길의 실제 하네스 입력 비교로 본다(proxy 아님).
- [x] NEW·CHANGED 노드마다 같은 레벨 REQUIRED pair, 영향받은 앞 handoff 노드에 REGRESSION pair(VP-03·04·06).
- [x] 보호 시험 원본이 `tests/` 에 있고 기준 트리에서 실패함을 확인했다(§19-C). 설계 커밋에 새 사본 없음(0347 정정은 원본·사본 함께).
- [x] §10 census 미분류 0(§19-B), 핵심 자리마다 원문 인용·좁은 oracle, 규칙 칸의 분기마다 UT 입력(표 C1~C6).
- [x] 시간 분배 합 ≤ 600초(§19, 이 PC 측정)이고 `--dry-run` 이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정한 것만 적었다(§17 리스크 — 넘긴 뒤 HTTP 실패 · 묶음 앞 prompt 저장 실패).
- [x] producer/consumer 양쪽(§12) · 중단 영수증·입력창 복원 기존 소비처를 확인했다.
- [x] INDEX 후보 표의 0354 행과 겹치지 않는다(확정은 0354). 사람 실기로 미룬 순수 로직 없음.
- [x] 게이트 명령이 `app/AGENTS.md` 와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조를 §3 갱신 메모에 적었다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | T1: `acp-prompt.ts` 신규 · `acp-port.ts` (`AcpPortError` cause · `ACP_PROMPT_UNSENT` · `acpPromptUnsentError` · `acpPromptUnsent` · `acpPromptText` 제거) · `turn.ts` (`openOnly`) · `types.ts` (`acpPrompt`) · `ports.ts` (`RuntimeSessionAdapter` 확장) · `session-runtime.ts` (`runPromptAttempt` · `openForPrompt` · `promptAndConsume` · `promptRejected` · `abandonFrame` · `recordSpawn`).<br>T2: `claude/adapter.ts` (`acpPrompt` · `openOnly` · `createAcpPromptQueue` · `cancelUnsent`) · `opencode/v1/adapter.ts` (`acpPrompt`) · `opencode/v1/channel.ts` (`openOnly` · `handPrompts` · `noReply` 프렐류드 · `fileParts` · `cancelUnsent`) · `ui-thread-rules.mjs` (`acp-prompt-adr.test.ts` 등록).<br>문서: `docs/decisions/021-acp-prompt-submission.md` 신규 · `docs/decisions/README.md` · `docs/INDEX.md` · `provider-runtime.md` · `runtime-ipc.md` · `adapters.md` 갱신.<br>보호 시험 5종 바이트 동일 복사 · UT 4종(`acp-prompt.test.ts` · `session-runtime.prompt.test.ts` · `adapter.acp-prompt.test.ts` · `channel.acp-prompt.test.ts`) 신규 · 표 R 기존 시험 3종(`acp-port.test.ts` · `adapter.acp-port.test.ts` · `channel.acp-port.test.ts`) 갱신. |
| 게이트 결과 | [r1.md](evidence/gate/r1.md) · **PASS** · 314s / 600s · 보호 5/5 동일 · pair 8/8 통과(VP-08 30 · VP-09 103 · VP-05 11 · VP-06 23 · VP-04 155 · VP-01 5 · VP-03 9+5skipped · VP-02 3) · 변이 103/103 red(green 0 · SKIP 0). |
| 설계 대비 차이 | `opencode/v1/channel.ts` `handPrompts` 에서 `if (ended || signal.aborted)` 를 `if (signal.aborted)` 로 단순화했다(`close()` `:309→:311` 와 `run()` `finally` `:888→:894` 모두 `controller.abort()` 를 `ended = true` 보다 먼저 실행하므로 `ended === true` 이면 `signal.aborted` 도 항상 참).<br>축별 실패 모드: 만료(해당 없음 — 단조 중단 신호) · 공유(`signal` 은 채널 `AbortController` 단일 소유) · 재진입(`close()`·`run()` 종료 어느 쪽 뒤에도 동일하게 `failed` 거부) · 다른 무효화(`retiredAfterFailure` 는 앞 줄에서 `restart` 로 분리됨). |
| Product/UX 파생 검토 | 새 사용자 대면 문자열·상태 없음. 모든 거부 경로(`restart`·`retry`·`failed`·표지 없음·늦은 거부)가 Part I §5 상태표와 1:1 일치하며, `retry` 및 넘기기 전 `interrupt` 는 입력창으로 복원된다. |
| 발견 | 없음(PLAN_GAP 0). |

- 테스트 파일 규칙: 신규 4종·수정 3종·보호 사본 5종 모두 `check-test-budgets.mjs` PASS · `unit`/`io` 풀 격리 및 `test-host` 격리 준수(실-git·외부 설정 접근 없음).
- CI: 로컬 대응 가드 6종(`check-migrations-appendonly` · `check-doc-inventory --check` · `check-product-naming` · `check-test-budgets` · `check-ui-thread` · `check-compositor-rules`) PASS · `npm run lint` 0 errors · `npm run typecheck` PASS. 전체 `ci.yml` 은 push 뒤 GitHub Actions 확인 대기.
- 대상 커밋: `(r1 구현 — 검증자 기입)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | root 게이트 FAIL — 0351 AT-01 하위 에이전트 장면 시간 초과(기준 `3b2372ed` 도 같음) | verify 1 | 불필요(환경 — root CLI) | 닫힘 |
| D2 | 비-root 둘째 게이트 FAIL — root 잔여 `/tmp/orcinus-orca` 에 CLI 가 쓰지 못함 | verify 1 | 불필요(환경 — 검증자 잔여물) | 닫힘 |
| D3 | `handPrompts` `ended \|\| signal.aborted` → `signal.aborted` | `[구현자 기입]` 설계 대비 차이 | 불필요(동치 확인 — `channel.ts:309→311`·`:888→894`) | 닫힘 |
| D4 | ADR-021 결정 1 `_meta` 이름 표기 중복 | `021-acp-prompt-submission.md:9` | 불필요(문구 — 0354 가 다듬음) | 기록 |
| D5 | head 의 handoff 밖 시험 도구 커밋 `0352309e`·`88a07ed6` | `git log` | 불필요(범위 밖 · CI 통과) | 기록 |

---

## 부록 A — 목록 A 원문 `app/src/agent/adapters/common/acp-prompt.ts`

```ts
// ACP v2 `session/prompt` 의 내용 블록 ↔ 처리기의 턴 입력(0353 · ADR-021). 처리기는 턴 입력을 블록으로 보내고,
// 어댑터는 블록을 같은 턴 입력으로 되돌려 지금과 같은 하네스 입력(Claude 내용 블록 · OpenCode 파트)을 만든다.
//
// 규칙:
// - 본문은 첫 text 블록이다(text 블록이 여럿이면 빈 줄로 잇는다).
// - 텍스트 첨부는 `resource_link`(uri = 파일 URL), 이미지 첨부는 `image`(base64 · uri = 경로가 있으면 파일 URL)다.
//   ACP 필드가 없는 첨부 값(id·출처·경로 원문·sha256)은 블록 `_meta["com.orcinus-orca/attachment"]` 에 원형으로 싣는다.
// - 요구 앵커는 요청 `_meta["com.orcinus-orca/requirements"]` 다.
// - 그 밖 블록(`resource` 등)은 받지 않는다 — `ACP_INVALID_PARAMS`.

import { fileURLToPath, pathToFileURL } from 'node:url'
import type { AcpContentBlock, AcpPromptRequest, AcpPromptResponse } from '../../../shared/acp/v2'
import type { DiffRequirementAnchor } from '../../../shared/ipc'
import type { AcpLifecycle } from './acp-lifecycle'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsentError
} from './acp-port'
import type { ExtractedAttachmentImage, ExtractedAttachmentText } from './turn'

export const ACP_ATTACHMENT_META = 'com.orcinus-orca/attachment'
export const ACP_REQUIREMENTS_META = 'com.orcinus-orca/requirements'

/** 처리기의 턴 입력 — 어댑터가 하네스 입력을 만드는 네 값이다. */
export interface AcpPromptInput {
  text: string
  attachmentTexts?: ExtractedAttachmentText[]
  attachmentImages?: ExtractedAttachmentImage[]
  requirements?: DiffRequirementAnchor[]
}

/** 블록 `_meta` 의 첨부 원형 — 블록 본문에 이미 있는 base64 는 다시 싣지 않는다. */
const meta = (value: object): { _meta: Record<string, unknown> } => ({
  _meta: {
    [ACP_ATTACHMENT_META]: Object.fromEntries(
      Object.entries(value).filter(([key]) => key !== 'data')
    )
  }
})

/** 턴 입력 → `session/prompt` 요청. 본문 text 블록이 늘 첫째다. */
export function acpPromptRequest(
  sessionId: string,
  input: AcpPromptInput,
  idempotencyKey?: string
): AcpPromptRequest {
  const blocks: [AcpContentBlock, ...AcpContentBlock[]] = [{ type: 'text', text: input.text }]
  for (const image of input.attachmentImages ?? [])
    blocks.push({
      type: 'image',
      data: image.data,
      mimeType: image.mimeType,
      ...(image.path ? { uri: pathToFileURL(image.path).href } : {}),
      ...meta(image)
    })
  for (const file of input.attachmentTexts ?? [])
    blocks.push({
      type: 'resource_link',
      uri: pathToFileURL(file.path).href,
      name: file.name,
      mimeType: file.mimeType,
      ...(file.sizeBytes !== undefined ? { size: file.sizeBytes } : {}),
      ...meta(file)
    })
  return {
    sessionId,
    prompt: blocks,
    ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
    ...(input.requirements?.length
      ? { _meta: { [ACP_REQUIREMENTS_META]: input.requirements } }
      : {})
  }
}

const attachmentOf = (block: { _meta?: Record<string, unknown> | null }): Record<string, unknown> =>
  (block._meta?.[ACP_ATTACHMENT_META] as Record<string, unknown> | undefined) ?? {}

/** `session/prompt` 요청 → 턴 입력. 받지 않는 블록은 `ACP_INVALID_PARAMS`. */
export function acpPromptInput(
  request: Pick<AcpPromptRequest, 'prompt' | '_meta'>
): AcpPromptInput {
  const texts: string[] = []
  const attachmentTexts: ExtractedAttachmentText[] = []
  const attachmentImages: ExtractedAttachmentImage[] = []
  for (const block of request.prompt) {
    if (block.type === 'text') texts.push(block.text)
    else if (block.type === 'image') {
      const known = attachmentOf(block)
      attachmentImages.push({
        id: String(known.id ?? block.uri ?? `image-${attachmentImages.length}`),
        name: String(known.name ?? 'image'),
        sourceKind: (known.sourceKind as ExtractedAttachmentImage['sourceKind']) ?? 'dialog',
        ...known,
        mimeType: block.mimeType,
        data: block.data
      } as ExtractedAttachmentImage)
    } else if (block.type === 'resource_link') {
      const known = attachmentOf(block)
      attachmentTexts.push({
        id: String(known.id ?? block.uri),
        sourceKind: (known.sourceKind as ExtractedAttachmentText['sourceKind']) ?? 'dialog',
        path: typeof known.path === 'string' ? known.path : fileURLToPath(block.uri),
        ...known,
        name: block.name,
        mimeType: block.mimeType ?? 'text/plain'
      } as ExtractedAttachmentText)
    } else
      throw new AcpPortError({
        code: ACP_INVALID_PARAMS,
        message: `지원하지 않는 prompt 내용: ${block.type}`
      })
  }
  const requirements = request._meta?.[ACP_REQUIREMENTS_META] as DiffRequirementAnchor[] | undefined
  return {
    text: texts.join('\n\n'),
    ...(attachmentTexts.length ? { attachmentTexts } : {}),
    ...(attachmentImages.length ? { attachmentImages } : {}),
    ...(requirements?.length ? { requirements } : {})
  }
}

/** 넘길 prompt 하나 — 블록에서 되돌린 턴 입력 · 요청 키 · 원래 블록(`user_message` 내용). */
export interface AcpPromptHanding {
  input: AcpPromptInput
  key: string | undefined
  content: AcpContentBlock[]
}

/**
 * 하네스에 넘기기 — 함께 기다리던 prompt 묶음(받은 차례)을 하네스 입력으로 만들어 한 번에 넘기고, 묶음 차례대로
 * 삽입을 기다릴 messageId 를 돌려준다. 묶음은 하네스 메시지 여럿이다(prompt 마다 하나 — ACP: 다른 제출은 다른 id).
 * `handing()` 은 되돌릴 수 없는 넘기기 바로 앞에서 부른다 — 거짓이면 이미 취소된 묶음이라 넘기지 않는다.
 * `signal` 은 넘기기 전 취소(session/cancel)다. 넘기지 못하면 `acpPromptUnsentError` 로 던진다. 채널이 닫혀
 * 하네스 스트림이 그 실패를 알리면 `ACP_PROMPT_UNSENT` 없는 `AcpPortError` 를 던진다.
 */
export type AcpPromptHand = (
  group: AcpPromptHanding[],
  control: { signal: AbortSignal; handing(): boolean }
) => Promise<string[]>

export interface AcpPromptQueue {
  /**
   * `session/prompt` — 받은 차례대로 넘긴다. 앞 묶음을 넘기는 동안 도착한 prompt 는 다음 묶음이다. 삽입 뒤에만
   * messageId 로 풀린다. 같은 `idempotencyKey` 는 같은 응답을 받고 두 번 넘기지 않는다.
   */
  prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /** 아직 넘기지 않은 prompt 를 바로 거부한다(`ACP_REQUEST_CANCELLED` · `retry`) — session/cancel. */
  cancelUnsent(): void
}

type Entry = {
  handing: AcpPromptHanding
  resolve(response: Promise<AcpPromptResponse>): void
  reject(error: unknown): void
}

const portError = (error: unknown): AcpPortError =>
  error instanceof AcpPortError
    ? error
    : acpPromptUnsentError(
        'failed',
        ACP_INTERNAL_ERROR,
        error instanceof Error ? error.message : String(error),
        error
      )

/** 어댑터 채널마다 하나 — 차례·묶음·같은 키·넘기기 전 취소를 한 곳에서 지킨다(0353). */
export function createAcpPromptQueue(
  lifecycle: Pick<AcpLifecycle, 'inserted'>,
  hand: AcpPromptHand
): AcpPromptQueue {
  // 키 없는 prompt(undefined)는 넣지 않는다 — 찾아도 없다.
  const keys = new Map<string | undefined, Promise<AcpPromptResponse>>()
  let waiting: Entry[] = []
  // 넘기는 중인 묶음 — 넘기기 전(handed 거짓)이면 취소가 거부한다.
  let current: { entries: Entry[]; controller: AbortController; handed: boolean } | undefined
  let draining = false
  const cancelled = (): AcpPortError =>
    acpPromptUnsentError('retry', ACP_REQUEST_CANCELLED, '넘기기 전에 취소했다')

  const drain = async (): Promise<void> => {
    while (waiting.length) {
      const group = { entries: waiting, controller: new AbortController(), handed: false }
      waiting = []
      current = group
      try {
        const ids = await hand(
          group.entries.map((entry) => entry.handing),
          {
            signal: group.controller.signal,
            handing: () => {
              // 취소(cancelUnsent)는 묶음의 신호를 끊는다.
              if (group.controller.signal.aborted) return false
              group.handed = true
              return true
            }
          }
        )
        // 넘기기 전에 취소된 묶음은 이미 거부했다 — 아래 resolve·reject 는 아무 일도 하지 않는다.
        group.entries.forEach((entry, index) => {
          const id = ids[index]
          if (id === undefined)
            entry.reject(
              acpPromptUnsentError('failed', ACP_INTERNAL_ERROR, 'prompt 를 넘기지 못했다')
            )
          else entry.resolve(lifecycle.inserted(id))
        })
      } catch (error) {
        // 넘긴 뒤의 실패는 어댑터가 정한 길을 따른다.
        for (const entry of group.entries) entry.reject(portError(error))
      } finally {
        current = undefined
      }
    }
    draining = false
  }

  return {
    prompt(request) {
      const key = request.idempotencyKey ?? undefined
      const known = keys.get(key)
      if (known) return known
      const result = Promise.withResolvers<AcpPromptResponse>()
      try {
        waiting.push({
          handing: { input: acpPromptInput(request), key, content: request.prompt },
          resolve: result.resolve,
          reject: result.reject
        })
        if (!draining) {
          draining = true
          // 같은 차례(동기 구간)에 보낸 prompt 를 한 묶음으로 모은 뒤 넘긴다.
          queueMicrotask(() => void drain())
        }
      } catch (error) {
        // 받지 않는 내용 — acpPromptInput 이 던진 오류(-32602 · 파일 URL 이 아닌 uri)다.
        result.reject(
          acpPromptUnsentError('failed', ACP_INVALID_PARAMS, (error as Error).message, error)
        )
      }
      if (key !== undefined) {
        keys.set(key, result.promise)
        result.promise.catch(() => {
          // 오류는 키를 남기지 않는다 — 같은 키로 다시 보낼 수 있다(ACP v2 prompt lifecycle).
          if (keys.get(key) === result.promise) keys.delete(key)
        })
      }
      return result.promise
    },
    cancelUnsent() {
      const entries = waiting
      waiting = []
      if (current && !current.handed) {
        entries.unshift(...current.entries)
        current.controller.abort()
        current = undefined
      }
      for (const entry of entries) entry.reject(cancelled())
    }
  }
}
```

## 부록 B — 목록 B diff(기준 `253178e5e`)

```diff
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index c7f4ebda7..af02f2f25 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -105,12 +105,12 @@ const EFFORT_LEVELS: readonly EffortLevel[] = ['low', 'medium', 'high', 'xhigh',
 import { createAcpLifecycle } from '../common/acp-lifecycle'
 import {
   ACP_INTERNAL_ERROR,
-  AcpPortError,
-  acpPromptText,
+  ACP_REQUEST_CANCELLED,
+  acpPromptUnsentError,
   withAcpContent,
   type AcpAgentPort
 } from '../common/acp-port'
-import type { AcpPromptResponse } from '../../../shared/acp/v2'
+import { createAcpPromptQueue } from '../common/acp-prompt'
 import { claudeToNormalized, type MapContext } from './map'
 import { readClaudeNativeHistory } from './native-history'
 import { claudeNativePaths } from '../../../node/adapters/claude/native-paths'
@@ -422,6 +422,8 @@ export class ClaudeAdapter implements SessionAdapter {
     return readClaudeNativeHistory(req)
   }
   readonly id = 'claude' as const
+  // 모든 입력을 포트 prompt 로 받는다 — 처리기는 채널을 열기만 하고 prompt 를 보낸다(0353 · ADR-021).
+  readonly acpPrompt = true as const
 
   agentSpawnEnv(agentKind: AgentKind): AdapterSpawnEnvPatch {
     return claudeAgentKindEnv(agentKind)
@@ -621,14 +623,17 @@ export class ClaudeAdapter implements SessionAdapter {
       prepared.nativeDefinitions
     )
     let appliedChoices = canonicalJson(prepared.choices)
-    const initialInputs = [
-      ...(req.preludes ?? []).map((b) => ({ content: batchContent(b), uuid: b.uuid })),
-      {
-        content: batchContent({ ...req, text: recoveredPrompt(req.recovery?.history, text) }),
-        ...(req.promptUuid !== undefined ? { uuid: req.promptUuid } : {})
-      }
-    ]
-    if (req.recovery && req.promptUuid) req.recovery.onPrompt(req.promptUuid)
+    // 열기만 하는 채널(0353)은 입력을 넣지 않는다 — 프렐류드·본 프롬프트는 포트 prompt 로 차례로 온다.
+    const initialInputs = req.openOnly
+      ? []
+      : [
+          ...(req.preludes ?? []).map((b) => ({ content: batchContent(b), uuid: b.uuid })),
+          {
+            content: batchContent({ ...req, text: recoveredPrompt(req.recovery?.history, text) }),
+            ...(req.promptUuid !== undefined ? { uuid: req.promptUuid } : {})
+          }
+        ]
+    if (!req.openOnly && req.recovery && req.promptUuid) req.recovery.onPrompt(req.promptUuid)
     const receipts = new ClaudeInputReceipts()
     // ACP v2 에이전트 포트(0347) — 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
     const lifecycle = createAcpLifecycle(req.acpClient, sessionId ?? '')
@@ -687,11 +692,13 @@ export class ClaudeAdapter implements SessionAdapter {
         })
     )
     acpConfig.announce()
-    for (const b of req.preludes ?? []) acpSignals.deliver(b.uuid, [{ type: 'text', text: b.text }])
-    if (req.promptUuid !== undefined)
-      acpSignals.deliver(req.promptUuid, [{ type: 'text', text: req.text }])
-    const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
-    const checkInitial = !!this.extensionControl || !!startup.targets.length
+    if (!req.openOnly) {
+      for (const b of req.preludes ?? [])
+        acpSignals.deliver(b.uuid, [{ type: 'text', text: b.text }])
+      if (req.promptUuid !== undefined)
+        acpSignals.deliver(req.promptUuid, [{ type: 'text', text: req.text }])
+    }
+    const checkInitial = !req.openOnly && (!!this.extensionControl || !!startup.targets.length)
     if (!checkInitial) for (const item of initialInputs) receipts.submitted(item.content, item.uuid)
     const input = createSessionInputStream(checkInitial ? [] : initialInputs)
     const pushInput = (content: TurnInputContent, uuid?: string): boolean => {
@@ -973,6 +980,47 @@ export class ClaudeAdapter implements SessionAdapter {
           : { kind: 'rejectedBeforeAccept', reason: 'stream_closed' }
       }
     }
+    // 포트 prompt(0353 · ADR-021) — 함께 도착한 prompt 묶음을 한 번의 입장으로 넘긴다(지금 스폰 입력과 같다).
+    // 요청 키가 SDK 메시지 uuid 다(echo 상관키 — 처리기의 배치 uuid). 열기만 한 채널의 `promptUuid` prompt 에
+    // 복구 이력을 붙인다.
+    const prompts = createAcpPromptQueue(lifecycle, async (group, control) => {
+      const outputStyle = this.preferences?.()?.outputStyle ?? DEFAULT_CLAUDE_OUTPUT_STYLE
+      if (outputStyle !== appliedOutputStyle) {
+        await handle.applyFlagSettings({ outputStyle })
+        appliedOutputStyle = outputStyle
+      }
+      const items = group.map(({ input: next, key, content }) => {
+        const recovering = req.openOnly === true && key === req.promptUuid
+        return {
+          uuid: key ?? randomUUID(),
+          content,
+          recovering,
+          message: batchContent(
+            recovering ? { ...next, text: recoveredPrompt(req.recovery?.history, next.text) } : next
+          )
+        }
+      })
+      const outcome = await admitInput(() => {
+        if (!control.handing()) return false
+        for (const item of items) {
+          acpSignals.deliver(item.uuid, item.content)
+          if (!pushInput(item.message, item.uuid)) return false
+          submittedPrompt = item.uuid
+        }
+        return true
+      }, control.signal)
+      if (outcome.kind === 'restartBeforeAccept')
+        throw acpPromptUnsentError('restart', ACP_REQUEST_CANCELLED, '하네스 입력 자원이 바뀌었다')
+      if (outcome.kind !== 'accepted')
+        throw acpPromptUnsentError(
+          'failed',
+          ACP_INTERNAL_ERROR,
+          '입력 스트림이 닫혔다',
+          new Error('submission_rejected:stream_closed')
+        )
+      for (const item of items) if (item.recovering) req.recovery?.onPrompt(item.uuid)
+      return items.map((item) => item.uuid)
+    })
     let closed = false
     const close = (): void => {
       if (closed) return
@@ -1316,41 +1364,18 @@ export class ClaudeAdapter implements SessionAdapter {
       // `cancel_queued:true` 는 공개 `interrupt()` 시그니처에 인자가 없어 도달 불가하므로
       // (`sdk.mjs` 가 `{subtype:"interrupt"}` 하드코딩) 잔여 취소는 이 경로로 할 수 없다.
       interrupt: async () => {
+        // 넘기기 전의 prompt 는 바로 거부한다(ACP session/cancel) — 처리기가 그 입력을 사용자에게 돌려준다.
+        prompts.cancelUnsent()
         lifecycle.cancelRequested()
         const res = await handle.interrupt()
         if (!res || !Array.isArray(res.still_queued)) return undefined
         return { stillQueued: res.still_queued.filter((u): u is string => typeof u === 'string') }
       },
       acp: {
-        prompt: (request) => {
-          const key = request.idempotencyKey ?? undefined
-          const known = key !== undefined ? promptKeys.get(key) : undefined
-          if (known) return known
-          const uuid = randomUUID()
-          const done = (async (): Promise<AcpPromptResponse> => {
-            const text = acpPromptText(request.prompt)
-            acpSignals.deliver(uuid, request.prompt)
-            const outcome = await admitInput(() => {
-              const pushed = pushInput(batchContent({ text }), uuid)
-              if (pushed) submittedPrompt = uuid
-              return pushed
-            })
-            if (outcome.kind !== 'accepted')
-              throw new AcpPortError({
-                code: ACP_INTERNAL_ERROR,
-                message: `prompt 를 넘기지 못했다: ${outcome.kind}`
-              })
-            return lifecycle.inserted(uuid)
-          })()
-          if (key !== undefined) {
-            promptKeys.set(key, done)
-            done.catch(() => {
-              if (promptKeys.get(key) === done) promptKeys.delete(key)
-            })
-          }
-          return done
-        },
+        // 모든 Orcinus orca 입력(0353) — 블록을 턴 입력으로 되돌려 지금과 같은 SDK 사용자 메시지를 만든다.
+        prompt: (request) => prompts.prompt(request),
         cancel: async () => {
+          prompts.cancelUnsent()
           lifecycle.cancelRequested()
           await handle.interrupt()
         },
diff --git a/app/src/agent/adapters/common/acp-port.ts b/app/src/agent/adapters/common/acp-port.ts
index ce1e966db..8c5cecb70 100644
--- a/app/src/agent/adapters/common/acp-port.ts
+++ b/app/src/agent/adapters/common/acp-port.ts
@@ -58,14 +58,50 @@ export interface AcpClientPort {
   extension?(notification: OoAcpExtensionNotification): void
 }
 
-/** 포트가 거부한 요청. `error` 는 JSON-RPC 오류 객체다. */
+/** 포트가 거부한 요청. `error` 는 JSON-RPC 오류 객체다. 같은 프로세스의 포트라 원 오류를 `cause` 로 싣는다. */
 export class AcpPortError extends Error {
-  constructor(readonly error: AcpError) {
-    super(error.message)
+  constructor(
+    readonly error: AcpError,
+    options?: { cause?: unknown }
+  ) {
+    super(error.message, options)
     this.name = 'AcpPortError'
   }
 }
 
+/**
+ * prompt 거부 `error.data` 의 키 — 하네스에 넘기지 않고 거부한 prompt 의 다음 길(0353 · ADR-021). ACP 는 prompt 오류의
+ * `data` 를 정하지 않는다(JSON-RPC 의 구현 정의 값). 오류 응답은 언제나 "삽입되지 않았다"이고, 이 키가 없으면 넘긴 뒤
+ * 채널이 닫혀 삽입되지 않은 것이다.
+ * - `restart`: 이 채널은 입력을 더 받지 않는다 — 새 채널에서 같은 prompt 를 보낸다.
+ * - `retry`: 채널은 그대로 쓸 수 있다 — 입력을 사용자에게 돌려준다(MCP 입장 실패 · 넘기기 전 취소).
+ * - `failed`: 넘기지 못했다 — 채널을 내린다.
+ */
+export const ACP_PROMPT_UNSENT = 'com.orcinus-orca/unsent'
+export type AcpPromptUnsent = 'restart' | 'retry' | 'failed'
+
+/** 넘기지 않은 prompt 의 거부. `cause` 는 원 오류다. */
+export function acpPromptUnsentError(
+  unsent: AcpPromptUnsent,
+  code: number,
+  message: string,
+  cause?: unknown
+): AcpPortError {
+  return new AcpPortError(
+    { code, message, data: { [ACP_PROMPT_UNSENT]: unsent } },
+    cause === undefined ? undefined : { cause }
+  )
+}
+
+/** prompt 거부가 넘기지 않은 거부면 그 다음 길, 아니면 undefined. */
+export function acpPromptUnsent(error: unknown): AcpPromptUnsent | undefined {
+  if (!(error instanceof AcpPortError)) return undefined
+  const value = (error.error.data as Record<string, unknown> | null | undefined)?.[
+    ACP_PROMPT_UNSENT
+  ]
+  return value === 'restart' || value === 'retry' || value === 'failed' ? value : undefined
+}
+
 /** prompt 내용 → 하네스에 넘길 글. 이 포트는 text 블록만 받는다 — 다른 블록은 `ACP_INVALID_PARAMS`. */
 export function acpPromptText(blocks: readonly AcpContentBlock[]): string {
   const texts: string[] = []
diff --git a/app/src/agent/adapters/common/turn.ts b/app/src/agent/adapters/common/turn.ts
index 49ac55cca..f0f606e85 100644
--- a/app/src/agent/adapters/common/turn.ts
+++ b/app/src/agent/adapters/common/turn.ts
@@ -239,6 +239,10 @@ export interface TurnRequest {
   // ACP v2 client 쪽(0347 · ADR-017) — 채널이 하네스 신호로 만든 `session/update` 를 받는다. Runtime 이
   // spawn 에만 싣는다. 미주입이면 어댑터는 갱신을 버린다.
   acpClient?: import('./acp-port').AcpClientPort
+  // 채널만 연다(0353 · ADR-021) — 입력(본 프롬프트·첨부·프렐류드)은 넣지 않고 포트 `acp.prompt` 로 받는다.
+  // `recovery` 는 `idempotencyKey` 가 `promptUuid` 인 prompt 에 붙인다. 포트 prompt 를 알리는 어댑터만 지킨다
+  // (`SessionAdapter.acpPrompt`). 없으면 지금처럼 이 요청의 입력을 넣는다.
+  openOnly?: true
   // 스폰 시 본 프롬프트 *앞에* 선적재할 이월 배치(0067 — 채널 사망 후 잔여 pending 재전달).
   // 각 배치는 자기 uuid 의 개별 user 메시지로 주입되고, 프롬프트와 함께 응답 시작에서
   // 개별 배치로 커밋된다(버블 구조 보존, 0069).
diff --git a/app/src/agent/adapters/opencode/v1/adapter.ts b/app/src/agent/adapters/opencode/v1/adapter.ts
index e4ce0e02a..c9fa35b1e 100644
--- a/app/src/agent/adapters/opencode/v1/adapter.ts
+++ b/app/src/agent/adapters/opencode/v1/adapter.ts
@@ -41,6 +41,8 @@ import { OpenCodeSessionContexts, type OpenCodeClientLease } from './session-con
 
 export class OpenCodeAdapter implements SessionAdapter {
   readonly id = 'opencode' as const
+  // 모든 입력을 포트 prompt 로 받는다 — 처리기는 채널을 열기만 하고 prompt 를 보낸다(0353 · ADR-021).
+  readonly acpPrompt = true as const
   readonly reportsWaitPhases = true as const
   private readonly contexts: OpenCodeSessionContexts
   private readonly reportedMcpFailures = new Set<string>()
diff --git a/app/src/agent/adapters/opencode/v1/channel.ts b/app/src/agent/adapters/opencode/v1/channel.ts
index 87ab6f6e9..a07495904 100644
--- a/app/src/agent/adapters/opencode/v1/channel.ts
+++ b/app/src/agent/adapters/opencode/v1/channel.ts
@@ -26,11 +26,16 @@ import {
   ACP_INTERNAL_ERROR,
   ACP_REQUEST_CANCELLED,
   AcpPortError,
-  acpPromptText,
+  acpPromptUnsentError,
   withAcpContent,
   type AcpAgentPort
 } from '../../common/acp-port'
-import type { AcpContentBlock, AcpPromptResponse } from '../../../../shared/acp/v2'
+import {
+  createAcpPromptQueue,
+  type AcpPromptHand,
+  type AcpPromptHanding
+} from '../../common/acp-prompt'
+import type { AcpContentBlock } from '../../../../shared/acp/v2'
 
 // A session.error does not identify its prompt. The indexed response can already be
 // available before the following message.updated reaches the SSE consumer.
@@ -189,8 +194,40 @@ export function openCodeChannel(
   }
   let acpSignals: OpenCodeAcpSignals | undefined
   const acpContent = createAcpContent()
-  const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
-  type PortSubmission = { content: AcpContentBlock[]; onMessageId(id: string): void }
+  // 포트 prompt(0353 · ADR-021) — 함께 도착한 prompt 묶음을 한 번의 입장으로 넘긴다(handPrompts).
+  const prompts = createAcpPromptQueue(lifecycle, (group, control) => handPrompts(group, control))
+  // 열기만 한 채널(0353): run() 이 연결·준비를 마치면 opened, 첫 prompt 가 세션을 정하면 started 다.
+  const opened = Promise.withResolvers<void>()
+  void opened.promise.catch(() => undefined)
+  const started = Promise.withResolvers<void>()
+  void started.promise.catch(() => undefined)
+  let startedDone = false
+  /** 본 prompt 와 함께 넘기는 앞 prompt — 응답 없이(`noReply`) 본 prompt 보다 앞에 저장한다. */
+  type PortPrelude = { input: TurnContinuation; content: AcpContentBlock[] }
+  type PortSubmission = {
+    content: AcpContentBlock[]
+    /** 이 prompt 에 복구 이력을 붙인다(열기만 한 채널의 `promptUuid` prompt). */
+    recovering: boolean
+    preludes: PortPrelude[]
+    /** 되돌릴 수 없는 전송 바로 앞 — 묶음의 messageId(앞 prompt 들 · 본 prompt 차례). 취소된 묶음이면 던진다. */
+    onMessageIds(ids: string[]): void
+  }
+  const fileParts = (
+    next: Pick<TurnContinuation, 'attachmentTexts' | 'attachmentImages'>
+  ): { type: 'file'; mime: string; filename: string; url: string }[] => [
+    ...(next.attachmentTexts ?? []).map((part) => ({
+      type: 'file' as const,
+      mime: part.mimeType,
+      filename: part.name,
+      url: pathToFileURL(part.path).href
+    })),
+    ...(next.attachmentImages ?? []).map((part) => ({
+      type: 'file' as const,
+      mime: part.mimeType,
+      filename: part.name,
+      url: `data:${part.mimeType};base64,${part.data}`
+    }))
+  ]
   const aborted = (): NormalizedEvent => ({
     type: 'turn.aborted',
     ...(sessionId ? { sessionId } : {}),
@@ -359,7 +396,10 @@ export function openCodeChannel(
   ): Promise<void> => {
     signal.throwIfAborted()
     if (!client || !connection) throw openCodePreparationError('events')
-    const canSubmit = initial ? req.canSubmitInitial : next.canSubmit
+    // 포트 prompt 는 처리기가 보내는 순간 전달됨이다(0353 D-003) — 수락 전 울타리가 없다.
+    const canSubmit = port ? undefined : initial ? req.canSubmitInitial : next.canSubmit
+    const preludes = initial && !req.openOnly ? (req.preludes ?? []) : []
+    const recovering = port ? port.recovering : initial
     if (canSubmit && !canSubmit())
       throw new McpAdmissionError('전송 대기 중인 입력이 취소되었습니다.')
     if (initial) {
@@ -401,11 +441,20 @@ export function openCodeChannel(
     // HTTP failures retain the existing classified error event and retry semantics.
     if (initial) firstSubmission.resolve()
     waitPhase.sending()
+    // 함께 넘기는 앞 prompt(0353) — 본 prompt 보다 앞 id 다(OpenCode 는 id 차례로 메시지를 둔다).
+    const before = (port?.preludes ?? []).map((prelude) => ({
+      ...prelude,
+      messageId: createOpenCodeMessageId()
+    }))
     const messageID = createOpenCodeMessageId()
+    port?.onMessageIds([...before.map((prelude) => prelude.messageId), messageID])
+    for (const prelude of before) {
+      acpSignals?.deliver(prelude.messageId, prelude.content)
+      activity.acceptPrompt(prelude.messageId)
+    }
     acpSignals?.deliver(messageID, port?.content ?? [{ type: 'text', text: next.text }])
-    port?.onMessageId(messageID)
     const submission = ++submissionEpoch
-    if (initial) req.recovery?.onPrompt(messageID)
+    if (recovering) req.recovery?.onPrompt(messageID)
     submittedPrompt = next.promptUuid
     submittedNativeId = messageID
     activity.acceptPrompt(messageID)
@@ -428,25 +477,23 @@ export function openCodeChannel(
     const pending: ProviderMessageBatch[] = []
     submitting = pending
     try {
-      const files = [
-        ...(next.attachmentTexts ?? []).map((part) => ({
-          type: 'file' as const,
-          mime: part.mimeType,
-          filename: part.name,
-          url: pathToFileURL(part.path).href
-        })),
-        ...(next.attachmentImages ?? []).map((part) => ({
-          type: 'file' as const,
-          mime: part.mimeType,
-          filename: part.name,
-          url: `data:${part.mimeType};base64,${part.data}`
-        }))
-      ]
+      for (const prelude of before)
+        await client.session.prompt(
+          {
+            sessionID: sessionId,
+            directory: req.cwd,
+            messageID: prelude.messageId,
+            noReply: true,
+            parts: [{ type: 'text', text: prelude.input.text }, ...fileParts(prelude.input)]
+          },
+          { signal, throwOnError: true }
+        )
+      const files = fileParts(next)
       if (command) {
         const context = [
           system,
-          ...(initial ? (req.preludes ?? []) : []).map((part) => part.text),
-          initial && req.recovery ? recoveredPrompt(req.recovery.history, '') : ''
+          ...preludes.map((part) => part.text),
+          recovering && req.recovery ? recoveredPrompt(req.recovery.history, '') : ''
         ]
           .filter(Boolean)
           .join('\n\n')
@@ -498,8 +545,8 @@ export function openCodeChannel(
               {
                 type: 'text',
                 text: [
-                  ...(initial ? (req.preludes ?? []) : []).map((part) => part.text),
-                  recoveredPrompt(initial ? req.recovery?.history : undefined, next.text)
+                  ...preludes.map((part) => part.text),
+                  recoveredPrompt(recovering ? req.recovery?.history : undefined, next.text)
                 ].join('\n\n')
               },
               ...files
@@ -518,7 +565,7 @@ export function openCodeChannel(
       submitting = undefined
     }
     if (closed) return
-    for (const prelude of initial ? (req.preludes ?? []) : [])
+    for (const prelude of preludes)
       publish([
         {
           type: 'input.echo',
@@ -528,6 +575,16 @@ export function openCodeChannel(
           nativeMessageId: messageID
         }
       ])
+    for (const prelude of before)
+      publish([
+        {
+          type: 'input.echo',
+          sessionId,
+          text: prelude.input.text,
+          nativeMessageId: prelude.messageId,
+          ...(prelude.input.promptUuid ? { uuid: prelude.input.promptUuid } : {})
+        }
+      ])
     publish([
       {
         type: 'input.echo',
@@ -539,6 +596,88 @@ export function openCodeChannel(
     ])
     for (const batch of pending) publish(batch.events, batch.providerEvents)
   }
+  // 포트 prompt 묶음 넘기기(0353) — 마지막이 본 prompt 고 앞 prompt 들은 응답 없이 그 앞에 저장한다. 요청 키가
+  // echo 상관키다. 열기만 한 채널의 첫 묶음이 세션을 만든다(지금 첫 제출과 같다).
+  const handPrompts: AcpPromptHand = async (group, control) => {
+    // 실패 은퇴는 SSE 정리를 기다린 뒤에야 controller 를 끊는다 — 그 사이 입력은 새 채널로 보낸다.
+    if (retiredAfterFailure)
+      throw acpPromptUnsentError('restart', ACP_REQUEST_CANCELLED, '채널이 실패로 은퇴했다')
+    // 닫기(close)는 ended 도 세운다.
+    if (ended || signal.aborted)
+      throw acpPromptUnsentError(
+        'failed',
+        ACP_REQUEST_CANCELLED,
+        '채널이 닫혔다',
+        new Error('submission_rejected:stream_closed')
+      )
+    const initial = req.openOnly === true && !startedDone
+    if (initial)
+      await opened.promise.catch((error: unknown) => {
+        // 연결·준비 실패는 run() 이 오류로 알린다 — 이 prompt 는 넘기지 않았고 채널이 닫힌다.
+        throw new AcpPortError(
+          { code: ACP_REQUEST_CANCELLED, message: '채널이 닫혀 삽입되지 않았다' },
+          { cause: error }
+        )
+      })
+    const withKey = (item: AcpPromptHanding): TurnContinuation => ({
+      ...item.input,
+      ...(item.key !== undefined ? { promptUuid: item.key } : {})
+    })
+    const main = group.at(-1)!
+    let ids: string[] | undefined
+    trace.start()
+    admission = new AbortController()
+    const current = admission
+    const cancel = (): void => current.abort()
+    control.signal.addEventListener('abort', cancel, { once: true })
+    try {
+      await submit(withKey(main), initial, {
+        content: main.content,
+        recovering: req.openOnly === true && !!req.recovery && main.key === req.promptUuid,
+        preludes: group
+          .slice(0, -1)
+          .map((item) => ({ input: withKey(item), content: item.content })),
+        onMessageIds: (messageIds) => {
+          if (!control.handing()) throw new DOMException('넘기기 전에 취소했다', 'AbortError')
+          ids = messageIds
+        }
+      })
+    } catch (error) {
+      if (current.signal.aborted && !responseOpen) {
+        // 지금처럼 중단을 알린다. 넘긴 뒤의 중단은 넘긴 것으로 본다(하네스가 받았을 수 있다).
+        publish([aborted()])
+        if (ids) return ids
+        throw error
+      }
+      if (error instanceof McpAdmissionError)
+        throw acpPromptUnsentError('retry', ACP_INTERNAL_ERROR, error.message, error)
+      if (initial) {
+        // 첫 제출의 실패는 지금처럼 채널의 실패다 — run() 이 분류한 오류를 스트림으로 알리고 채널을 닫는다.
+        started.reject(error)
+        throw new AcpPortError(
+          { code: ACP_REQUEST_CANCELLED, message: '채널이 닫혀 삽입되지 않았다' },
+          { cause: error }
+        )
+      }
+      // HTTP failure leaves acceptance uncertain. Retire this generation; the
+      // runtime may open a new channel only for a later explicit input.
+      close()
+      throw acpPromptUnsentError(
+        'failed',
+        ACP_INTERNAL_ERROR,
+        error instanceof Error ? error.message : String(error),
+        error
+      )
+    } finally {
+      control.signal.removeEventListener('abort', cancel)
+    }
+    if (initial) {
+      startedDone = true
+      started.resolve()
+    }
+    if (!ids) throw acpPromptUnsentError('failed', ACP_INTERNAL_ERROR, 'prompt 를 넘기지 못했다')
+    return ids
+  }
   const run = async (): Promise<void> => {
     const requested = new Set<string>()
     try {
@@ -569,11 +708,23 @@ export function openCodeChannel(
       await connection.prepare(signal)
       signal.throwIfAborted()
       // Defaults require no catalog validation. Do not hold up the first prompt for menu metadata.
-      try {
-        await submit(req, true)
-      } catch (error) {
-        req.rollbackInitialSubmission?.()
-        throw error
+      if (req.openOnly) {
+        // 열기만 한 채널(0353) — 첫 prompt 가 세션을 만들고 넘긴 뒤에 이벤트를 읽는다(지금 첫 제출과 같은 자리).
+        opened.resolve()
+        await new Promise<void>((resolve, reject) => {
+          const abort = (): void => reject(signal.reason)
+          signal.addEventListener('abort', abort, { once: true })
+          started.promise
+            .then(resolve, reject)
+            .finally(() => signal.removeEventListener('abort', abort))
+        })
+      } else {
+        try {
+          await submit(req, true)
+        } catch (error) {
+          req.rollbackInitialSubmission?.()
+          throw error
+        }
       }
       if (!activity) throw openCodePreparationError('events')
       for await (const event of { [Symbol.asyncIterator]: () => iterator! }) {
@@ -702,6 +853,7 @@ export function openCodeChannel(
       signal.throwIfAborted()
       throw openCodePreparationError('events')
     } catch (error) {
+      opened.reject(error)
       if (error instanceof McpAdmissionError || initialCallerSignal?.aborted)
         firstSubmission.reject(error)
       else firstSubmission.resolve()
@@ -838,6 +990,8 @@ export function openCodeChannel(
     },
     interrupt: async () => {
       if (closed) return { stillQueued: [] }
+      // 넘기기 전의 prompt 는 바로 거부한다(ACP session/cancel) — 처리기가 그 입력을 사용자에게 돌려준다.
+      prompts.cancelUnsent()
       lifecycle.cancelRequested()
       admission.abort()
       if (!sessionId) {
@@ -851,34 +1005,8 @@ export function openCodeChannel(
       return { stillQueued: [] }
     },
     acp: {
-      prompt: (request) => {
-        const key = request.idempotencyKey ?? undefined
-        const known = key !== undefined ? promptKeys.get(key) : undefined
-        if (known) return known
-        const done = (async (): Promise<AcpPromptResponse> => {
-          const text = acpPromptText(request.prompt)
-          // 실패 은퇴는 SSE 정리를 기다린 뒤에야 controller 를 끊는다 — 그 사이 입력도 거부한다. 닫기·실행 끝은 signal 이 덮는다.
-          if (retiredAfterFailure || signal.aborted)
-            throw new AcpPortError({ code: ACP_REQUEST_CANCELLED, message: '채널이 닫혔다' })
-          let messageId: string | undefined
-          trace.start()
-          admission = new AbortController()
-          await submit({ text }, false, {
-            content: request.prompt,
-            onMessageId: (id) => (messageId = id)
-          })
-          if (!messageId)
-            throw new AcpPortError({ code: ACP_INTERNAL_ERROR, message: 'prompt 를 넘기지 못했다' })
-          return lifecycle.inserted(messageId)
-        })()
-        if (key !== undefined) {
-          promptKeys.set(key, done)
-          done.catch(() => {
-            if (promptKeys.get(key) === done) promptKeys.delete(key)
-          })
-        }
-        return done
-      },
+      // 모든 Orcinus orca 입력(0353) — 블록을 턴 입력으로 되돌려 지금과 같은 파트를 만든다.
+      prompt: (request) => prompts.prompt(request),
       // session/cancel 은 interrupt 와 같은 동작이다(영수증만 버린다).
       cancel: async () => {
         await live.interrupt()
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index e47d440da..913f92a0d 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -21,8 +21,11 @@ import { getLogger } from '../../../node/infra/log/registry'
 import {
   ACP_INVALID_PARAMS,
   AcpPortError,
-  type AcpClientPort
+  acpPromptUnsent,
+  type AcpClientPort,
+  type AcpPromptUnsent
 } from '../../adapters/common/acp-port'
+import { acpPromptRequest, type AcpPromptInput } from '../../adapters/common/acp-prompt'
 import { ACP_CONFIG_DEFAULT } from '../../adapters/common/acp-config'
 import { createAcpShadow } from './acp-shadow'
 import { createAcpSessionState, type AcpSessionState } from './acp-session-state'
@@ -152,6 +155,23 @@ function isBackgroundScoped(ev: NormalizedEvent): boolean {
   return (ev as { parentToolRunId?: string }).parentToolRunId !== undefined
 }
 
+// 넘기지 않은 prompt 의 거부(0353) — 프레임 소비자(runAttempt)가 다음 길을 고른다. `rejection` 은 포트 오류다.
+class PromptUnsent extends Error {
+  constructor(
+    readonly unsent: AcpPromptUnsent,
+    readonly rejection: AcpPortError
+  ) {
+    super(rejection.message)
+    this.name = 'PromptUnsent'
+  }
+}
+
+// 처리기가 보내는 prompt 하나 — 요청 키는 대기 배치 uuid(echo 상관키)다.
+interface OutgoingPrompt {
+  key: string | undefined
+  input: AcpPromptInput
+}
+
 // 턴 프레임 — 채널 pump 가 밀어넣고(consumer 는 TurnCoordinator) terminal 에서 닫히는 이벤트 큐.
 // streaming-input 과 같은 wake 패턴. fail 은 채널 스트림 예외를 프레임 소비자에게 전파한다.
 class Frame {
@@ -459,6 +479,12 @@ export class SessionRuntime implements ManagedRuntime {
     // draining(직전 턴 잔여 드랍) 중의 새 턴은 이벤트 소속 구분이 불가 — 채널 respawn(안전 열화).
     if (this.draining || this.unframed.length > 0) this.teardownChannel()
 
+    // 포트 prompt 어댑터(0353 · ADR-021) — 모든 입력을 session/prompt 로 보낸다.
+    if (this.adapter.acpPrompt) {
+      yield* this.runPromptAttempt(req)
+      return
+    }
+
     // 장수명 채널 생존 → 후속 턴 이어붙이기(프레임 오픈 후 push — 이른 이벤트 유실 방지).
     const live = this.live
     if (live?.pushTurn && this.pumpRunning) {
@@ -560,6 +586,193 @@ export class SessionRuntime implements ManagedRuntime {
       throw err
     }
     log.info('engine.spawn.completed', { provider: this.adapter.id })
+    const channelToken = this.recordSpawn(spawned, req)
+    if (spawned.pushTurn && this.closePolicy === 'persistent') {
+      const frame = this.openFrame(false)
+      this.startPump(spawned, channelToken)
+      yield* this.consumeFrame(frame)
+      return
+    }
+    yield* this.consumeTurnScoped(spawned)
+  }
+
+  // 포트 prompt 시도(0353) — 살아 있는 채널이면 prompt 하나, 아니면 채널을 열기만 하고 프렐류드·본 프롬프트를
+  // 차례로 prompt 한다. 보내는 순간 전달됨이고(D-003), 넘기기 전 거부는 `promptRejected` 가 프레임으로 나른다.
+  private async *runPromptAttempt(req: TurnRequest): AsyncGenerator<NormalizedEvent, void> {
+    const main: OutgoingPrompt = {
+      key: req.promptUuid,
+      input: {
+        text: req.text,
+        ...(req.attachmentTexts ? { attachmentTexts: req.attachmentTexts } : {}),
+        ...(req.attachmentImages ? { attachmentImages: req.attachmentImages } : {}),
+        ...(req.requirements ? { requirements: req.requirements } : {})
+      }
+    }
+    const live = this.live
+    if (live?.acp && this.pumpRunning) {
+      const frame = this.openFrame(false)
+      try {
+        if (req.canSubmitInitial && !req.canSubmitInitial())
+          throw new Error('submission_stale:before-continuation')
+        await this.applySettings(live, req)
+      } catch (err) {
+        this.teardownChannel()
+        this.abandonFrame(frame)
+        throw err
+      }
+      if (!(yield* this.promptAndConsume(live, req, frame, [main], 'continuation'))) return
+    }
+    const preludes: OutgoingPrompt[] = (req.preludes ?? []).map((batch) => ({
+      key: batch.uuid,
+      input: {
+        text: batch.text,
+        ...(batch.attachmentTexts ? { attachmentTexts: batch.attachmentTexts } : {}),
+        ...(batch.attachmentImages ? { attachmentImages: batch.attachmentImages } : {}),
+        ...(batch.requirements ? { requirements: batch.requirements } : {})
+      }
+    }))
+    while (true) {
+      const spawned = await this.openForPrompt(req)
+      const frame = this.openFrame(false)
+      this.startPump(spawned, this.channelTokenValue!)
+      if (!(yield* this.promptAndConsume(spawned, req, frame, [...preludes, main], 'initial')))
+        return
+    }
+  }
+
+  // 채널을 열기만 한다(입력 없이 — `openOnly`). 기록·도구 문맥은 지금 스폰과 같다.
+  private async openForPrompt(req: TurnRequest): Promise<LiveTurn> {
+    const spawnController = this.channelController
+    const rollbackSpawn = (): void => {
+      if (this.channelController === spawnController && !this.live) this.retireChannel()
+      req.rollbackInitialSubmission?.()
+    }
+    let prepared: unknown
+    try {
+      prepared = await this.prepareSpawn(req)
+    } catch (error) {
+      rollbackSpawn()
+      throw error
+    }
+    const log = getLogger().child('engine')
+    log.info('engine.spawn.started', { provider: this.adapter.id })
+    const toolContext = new ChannelToolContext({
+      sessionId: req.sessionId,
+      cwd: req.cwd,
+      extraDirs: req.extraDirs
+    })
+    this.runtimeToolContext = toolContext
+    let spawned: LiveTurn
+    try {
+      spawned = this.adapter.sendMessage(
+        this.wrapRequest({
+          ...(prepared === undefined ? req : { ...req, prepared }),
+          openOnly: true
+        })
+      )
+      if (!spawned.acp || this.closePolicy !== 'persistent') {
+        spawned.close()
+        throw new Error('포트 prompt 채널이 아니다')
+      }
+    } catch (err) {
+      toolContext.close()
+      if (this.runtimeToolContext === toolContext) this.runtimeToolContext = null
+      rollbackSpawn()
+      log.error('engine.spawn.failed', err, { provider: this.adapter.id })
+      throw err
+    }
+    log.info('engine.spawn.completed', { provider: this.adapter.id })
+    this.recordSpawn(spawned, req)
+    return spawned
+  }
+
+  // 프레임을 열어 둔 채 prompt 를 보내고(보내는 순간 전달됨 — D-003) 프레임을 소비한다. 넘기기 전 거부가
+  // `restart` 면 참을 돌려준다(호출자가 새 채널을 열어 같은 입력을 다시 보낸다).
+  private async *promptAndConsume(
+    live: LiveTurn,
+    req: TurnRequest,
+    frame: Frame,
+    prompts: OutgoingPrompt[],
+    stage: 'continuation' | 'initial'
+  ): AsyncGenerator<NormalizedEvent, boolean> {
+    const port = live.acp!
+    const sent = { active: true, handled: false }
+    try {
+      // 판정과 보내기 사이에 await 가 없다 — 보낸 뒤 바로 전달됨으로 바꾼다.
+      if (req.canSubmitInitial && !req.canSubmitInitial())
+        throw new Error(`submission_stale:before-${stage === 'initial' ? 'spawn' : stage}`)
+      for (const prompt of prompts)
+        port
+          .prompt(acpPromptRequest(req.sessionId ?? '', prompt.input, prompt.key))
+          .catch((error: unknown) => this.promptRejected(error, req, frame, sent))
+      if (req.commitInitialSubmission && !req.commitInitialSubmission()) {
+        this.teardownChannel()
+        throw new Error(`submission_stale:${stage}`)
+      }
+    } catch (err) {
+      sent.active = false
+      this.teardownChannel()
+      this.abandonFrame(frame)
+      throw err
+    }
+    try {
+      yield* this.consumeFrame(frame)
+      return false
+    } catch (err) {
+      if (!(err instanceof PromptUnsent)) throw err
+      if (err.unsent === 'restart') {
+        this.teardownChannel()
+        this.status.beginSend()
+        return true
+      }
+      if (err.unsent === 'failed') this.teardownChannel()
+      // 지금 길과 같은 오류를 던진다 — 재시도 분류는 원 오류로 한다.
+      throw err.rejection.cause ?? err.rejection
+    } finally {
+      sent.active = false
+    }
+  }
+
+  // 넘기기 전 거부(0353) — 시도가 아직 프레임을 소비하는 동안 한 번만 처리한다. 예약을 보내기 전 상태로
+  // 되돌리고(`retry` 면 사용자에게 돌려주고) 프레임을 끝낸다. 넘긴 뒤 채널이 닫혀 삽입되지 않은 거부와 시도가
+  // 끝난 뒤의 거부는 지금 길(채널 스트림 · 미확정 예약)이 맡는다.
+  private promptRejected(
+    error: unknown,
+    req: TurnRequest,
+    frame: Frame,
+    sent: { active: boolean; handled: boolean }
+  ): void {
+    if (sent.handled || !sent.active) return
+    const unsent = acpPromptUnsent(error)
+    if (!unsent) return
+    sent.handled = true
+    req.reopenInitialSubmission?.()
+    if (unsent === 'retry') req.rollbackInitialSubmission?.()
+    if (this.frame === frame) this.frame = null
+    // 표지가 있으면 포트 오류다(acpPromptUnsent).
+    frame.fail(new PromptUnsent(unsent, error as AcpPortError))
+  }
+
+  private abandonFrame(frame: Frame): void {
+    if (this.frame === frame) this.frame = null
+    frame.end()
+    if (!this.cancelled) this.status.markError(null)
+  }
+
+  // 어댑터의 비동기 준비 단계. 취소(턴 중단·채널 회수·런타임 폐기)는 신호로 전달하고, 끝났을 때
+  // 취소돼 있으면 띄우지 않는다. 실패·취소 모두 최초 제출을 되돌리고 던진다.
+  private async prepareSpawn(req: TurnRequest): Promise<unknown> {
+    // 턴 중단(채널 없음)·채널 회수·런타임 폐기는 모두 이 신호를 abort 한다(`markAborted`·`retireChannel`).
+    const signal = this.channelController.signal
+    const prepared = await this.adapter.prepareTurn?.(req, signal)
+    if (signal.aborted || this.cancelled) throw new Error('submission_cancelled:before-spawn')
+    if (req.canSubmitInitial && !req.canSubmitInitial())
+      throw new Error('submission_stale:before-spawn')
+    return prepared
+  }
+
+  // 띄운 채널의 기록 — 채널 화신·공급자 원천·spawn 경계 값(0124·0125·0188·0190).
+  private recordSpawn(spawned: LiveTurn, req: TurnRequest): number {
     this.live = spawned
     const channelToken = ++this.nextChannelToken
     this.channelTokenValue = channelToken
@@ -581,25 +794,7 @@ export class SessionRuntime implements ManagedRuntime {
     this.spawnedRuntimeToolsRevisionValue = req.extensions.runtimeTools?.revision
     this.spawnedManagedMcpRevisionValue = this.managedMcpRevision(req.extensions.managedMcp)
     this.spawnedAgentProfileKeyValue = req.extensions.agentProfileKey
-    if (spawned.pushTurn && this.closePolicy === 'persistent') {
-      const frame = this.openFrame(false)
-      this.startPump(spawned, channelToken)
-      yield* this.consumeFrame(frame)
-      return
-    }
-    yield* this.consumeTurnScoped(spawned)
-  }
-
-  // 어댑터의 비동기 준비 단계. 취소(턴 중단·채널 회수·런타임 폐기)는 신호로 전달하고, 끝났을 때
-  // 취소돼 있으면 띄우지 않는다. 실패·취소 모두 최초 제출을 되돌리고 던진다.
-  private async prepareSpawn(req: TurnRequest): Promise<unknown> {
-    // 턴 중단(채널 없음)·채널 회수·런타임 폐기는 모두 이 신호를 abort 한다(`markAborted`·`retireChannel`).
-    const signal = this.channelController.signal
-    const prepared = await this.adapter.prepareTurn?.(req, signal)
-    if (signal.aborted || this.cancelled) throw new Error('submission_cancelled:before-spawn')
-    if (req.canSubmitInitial && !req.canSubmitInitial())
-      throw new Error('submission_stale:before-spawn')
-    return prepared
+    return channelToken
   }
 
   // 턴-스코프 소비(0067 이전 동작 보존) — terminal 에서 핸들을 닫는다(mock/oneshot).
diff --git a/app/src/node/adapters/common/types.ts b/app/src/node/adapters/common/types.ts
index b5b0d139e..2b4ca4e96 100644
--- a/app/src/node/adapters/common/types.ts
+++ b/app/src/node/adapters/common/types.ts
@@ -8,9 +8,16 @@ import type {
 } from '../../../shared/ipc'
 import type { NativeResources } from '../../../shared/native-resources'
 import type { NormalizedPermissionMode } from '../../../shared/permission-mode'
-import type { AdapterSpawnEnvPatch, ResolvedHarnessSettings } from '../../../agent/adapters/common/harness-config'
+import type {
+  AdapterSpawnEnvPatch,
+  ResolvedHarnessSettings
+} from '../../../agent/adapters/common/harness-config'
 import type { NativeHistoryRequest, NativeHistoryResult } from './native-history'
-import type { InterruptReceipt, TurnContinuation, TurnRequest } from '../../../agent/adapters/common/turn'
+import type {
+  InterruptReceipt,
+  TurnContinuation,
+  TurnRequest
+} from '../../../agent/adapters/common/turn'
 
 export type { Backend, NormalizedEvent }
 
@@ -108,6 +115,9 @@ export interface SessionAdapter {
   ): Promise<import('../../../shared/ipc').AgentEnvironment>
   readonly id: Backend
   readonly reportsWaitPhases?: true
+  // 채널이 `TurnRequest.openOnly` 를 지키고 모든 입력을 포트 `acp.prompt` 로 받는다(0353 · ADR-021). 세션 처리기는
+  // 이 어댑터에 입력을 prompt 로만 보낸다. 없으면 지금 길(spawn 입력 · `pushTurn`)이다 — H5 가 지운다.
+  readonly acpPrompt?: true
   // Adapter-native subprocess policy selected by the session's immutable Code/Work kind.
   // Reserved values are finalized after generic env layers; null explicitly removes a key.
   agentSpawnEnv(agentKind: AgentKind): AdapterSpawnEnvPatch
diff --git a/app/src/node/contracts/ports.ts b/app/src/node/contracts/ports.ts
index 2304d354e..6fd04f711 100644
--- a/app/src/node/contracts/ports.ts
+++ b/app/src/node/contracts/ports.ts
@@ -24,7 +24,13 @@ export interface RuntimeLiveTurn extends LiveTurn {
 export type RuntimeTitleAdapter = Pick<SessionAdapter, 'id' | 'complete'>
 export type RuntimeSessionAdapter = Pick<
   SessionAdapter,
-  'id' | 'complete' | 'sendMessage' | 'prepareTurn' | 'classifyError' | 'restartRevision'
+  | 'id'
+  | 'complete'
+  | 'sendMessage'
+  | 'prepareTurn'
+  | 'classifyError'
+  | 'restartRevision'
+  | 'acpPrompt'
 >
 
 // 런타임 **거버넌스** 표면(0151) — `interrupt` 만 좁힌 RuntimeLiveTurn.
```

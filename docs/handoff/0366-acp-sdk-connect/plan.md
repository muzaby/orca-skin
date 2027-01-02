# Plan — 0366-acp-sdk-connect

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 4단계를 다섯으로 나눈 마지막이다(0362 D-022). 시리즈 결정 원장은 [0362 plan](../0362-acp-fact-slots/plan.md) §3(D-001~D-036) · [0363 plan](../0363-acp-background-facts/plan.md) §3(D-037~D-045) · [0364 plan](../0364-processor-session-events/plan.md) §3(D-046~D-069) · [0365 plan](../0365-acp-only-adapter-output/plan.md) §3(D-070~D-077)이고 D-078 부터는 이 plan §3 이 정본이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0366-acp-sdk-connect` |
| 작성자 | Claude Code |
| 일자 | 2026-12-23 |
| 매핑 | H5 4단계 다섯 분할 중 5(마지막) — 세션 처리기와 어댑터를 ACP SDK 연결로 잇고 손으로 만든 ACP 포트를 지운다. 동작 보존(달라지는 것은 §8-B 가 전부) · Claude 구현(D-011) |
| 상태 | READY — V1 + ΔV1(verify 1 RETURN_TO_PLAN 정정 · §20) |
| V mode | `Baseline V` — SDK 연결 · 연결을 건너는 값 · 새 모듈 둘은 NEW, 채널 내리기 · 중단 · 실패 · 앱 종료 · 두 어댑터의 답 · 앞 포트 계약은 CHANGED, 골든 · 바뀌지 않은 앞 보호 사본 · 실행 경계는 INHERITED(REGRESSION) |
| 기준 V | `none`(앞 계약 상속 — 0332~0365, 모두 @`4621983`) |
| 이번 V revision | `ΔV1` — 결정 D-093 · AC7 · 보호 원본 하나(ST-05) · 등록 변이(M15 의 원문 · M16 · M17 을 빼고 M22~M24) · §10 의 앱 종료 자리. 노드 · pair · 핵심 자리의 수는 그대로다 |
| 유효 V | `V1 + ΔV1` |
| 기준 커밋 | `4621983`(0365 verify 3 PASS) |
| gate | `gate.json` · 보호 시험 `tests/` 8 파일(시험 7 · 공용 시험 도구 1) + 앞 원본 S-12 49(게이트 안 41) · 예산 600초(사용자 PC) · 이 PC 시제품 167 s(ΔV1 · §19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 처리기와 어댑터는 ACP 이름을 쓰지만, 손으로 만든 함수 묶음(`AcpAgentPort` · `AcpClientPort`)으로 서로를 직접 부른다. SDK 가 지키는 초기화 · 배달 차례 · 오류 · 취소 규칙을 우리 코드가 따로 흉내 낸다. 턴 중단과 개발 모드 흉내의 승인은 ACP 밖으로 다닌다.
- 완료 후 달라지는 것: 채널마다 SDK 연결 하나가 있고, 처리기의 요청과 어댑터의 알림 · 요청이 모두 그 연결을 지난다. 손으로 만든 포트와 그림자 기록기는 없다. ADR-030 이 이 구조를 적고, H5 4단계가 끝난다.
- 성공 한 문장: 같은 하네스 입력에서 저장 행과 대화 창이 §8-B 밖에서는 기준 트리와 같고, 처리기와 어댑터 사이의 ACP 메시지는 SDK 연결 하나로만 오간다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 기본 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 라이브 세션 2026-12-16 |
| 요청 | `/handoff-plan 366` — 0366 을 READY 로 올린다 | 라이브 세션 |
| 사용자 결정 | 어댑터는 SDK `agent()` 앱, 처리기는 SDK `client()` 앱으로 채널마다 같은 프로세스에서 `connect` 한다 | 0362 D-004(2026-12-15) |
| 사용자 결정 | 다섯으로 나누고, 뒤 handoff 는 앞 handoff PASS 뒤 실제 트리에서 READY 로 올린다 | 0362 D-022 · D-023(2026-12-21) |
| 앞 결정 | SDK 앱 · 연결 API 는 H5 가 붙인다 | 0358 D-005 · ADR-026 결정 7 |
| 추론 의도 | 화면 · 저장 · 하네스 해석 규칙은 바꾸지 않는다. 연결 때문에 생기는 차이는 하나씩 적고 시험으로 잠근다(추론) | 0362 D-008 |

## 3. Decision Ledger

> 앞 네 plan 의 §3 을 잇는다. 이어받는 결정은 이 handoff 의 몫만 적는다 — 원문 정본은 그 plan 이고 넷 다 PASS 라 고치지 않는다.

### 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-004 | SDK `agent()` · `client()` 앱과 `connect` — 받은 차례로 배달하고, 처리기는 세션의 `session/update` 를 받은 차례로 적용한다. 손으로 만든 포트를 지운다 |
| D-008 · D-011 · D-018 · D-020 · D-023 | 동작 보존 · Claude 구현 · 끝 상태 규범(차례 · 배선은 구현자) · S-12 기준 · 앞 PASS 트리에서 READY |
| D-010 · D-035 | ADR-030 새로 · 앞 ADR 의 상태와 링크 · 현재 상태 문서는 같은 구현에서 |
| D-015 · D-025 | 처리기 · 조정자가 받던 사실은 ACP 로만 건넌다 — SDK 가 메시지를 복제해도 `_meta` 사실이 그대로 읽힌다(D-012) |
| D-024 | 옛 0362 브랜치는 참조뿐이다. 임시 다리(`acpOwners` · `OO_ACP_FLUSH`)는 가져오지 않는다 |
| D-027 · D-041 · D-042 | 실패 다시 알림의 차례 · 관찰 실패의 문구 · 복구 라우팅 — 연결 뒤에도 같다 |
| D-069 | OPEN(사용자 결정 대기, 비차단) — OpenCode 멈춤 · 넘기기 실패 셋. 이 handoff 는 그 동작을 바꾸지 않는다 |

### 이번 결정

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-078 | 채널마다 SDK 연결 하나다. 채널 타입 `LiveTurn` 은 SDK `agent()` 앱(`agent`)을 늘 갖고, 처리기가 `client()` 앱으로 잇는다. `LiveTurn.acp` · `LiveTurn.interrupt` · `TurnRequest.acpClient` · 처리기 생성자의 client 인자는 없다. 개발 모드 흉내도 같다 | 길이 둘이면 파편화된다 — 흉내만 빼면 처리기가 연결 없는 채널을 따로 다룬다 | D-004 · 설계 턴 | ACTIVE | 0347 D-003 의 포트 묶음 · 0355 D-007 의 흉내 예외를 대체. 0358 D-005 를 닫는다 |
| D-079 | 채널을 띄운 자리에서 바로 잇고 `initialize` 의 답을 기다리지 않는다. prompt 는 이어서 보낸다. 어댑터는 초기화 전에 낸 것을 모았다가 낸 차례로 보낸다 | 넘기는 판정과 보내기 사이에 await 를 넣지 않는다(0353 D-003). SDK 는 초기화 전에 agent 가 보낸 것을 거부한다 | SDK `v2/bindings.js:217-232` · 설계 턴 | ACTIVE | — |
| D-080 | 내리기 — `LiveTurn.close()` 로 하네스를 바로 끝내고, `session/close` 의 답까지 온 것을 그 채널의 것으로 받은 뒤 채널 종료를 알리고 연결을 끊는다. 다음 채널은 그 뒤에 띄운다. 처리기의 `retired()` 가 이 과정의 끝이다 | 연결은 다음 이벤트 루프 작업에 배달한다. 먼저 끊으면 채널이 닫으며 낸 끝 · 사실을 잃는다 | 0360 D-008 · 설계 턴 | ACTIVE | 0363 D-040 의 "내린 채널의 알림은 그림자 client 로만 간다" 를 대체 |
| D-081 | 턴 중단 — 표준 `session/cancel` 알림을 보내고, 남은 입력과 실패는 확장 요청 `_com.orcinus-orca/session/cancel_result` 의 답으로 받는다 | ACP 의 cancel 은 답이 없는 알림이다. 갱신에 싣기 · cancel 을 확장 요청 하나로 바꾸기 · 직접 호출을 남기기는 버렸다(ADR-030) | 0357 · 설계 턴 | ACTIVE | — |
| D-082 | 중단한 턴은 채널이 중단을 받을 때까지 낸 것을 받은 뒤 끝난다. 경계는 확장 요청 `_com.orcinus-orca/delivered` 의 답이다. 하네스가 멈추기는 기다리지 않는다 | 기준은 함수 호출이라 중단 전에 낸 것이 이미 와 있다. 바로 끝내면 부분 답변의 꼬리와 되돌아온 입력을 잃는다 | D-008 · 설계 턴 | ACTIVE | — |
| D-083 | 본 입력 앞에 함께 보내는 입력은 prompt `_meta` 의 `com.orcinus-orca/prelude` 로 표시한다. 채널은 표시 없는 prompt 가 올 때까지 모아 한 번에 넘긴다 | 기준은 같은 동기 구간에 부른 prompt 를 묶는다. 연결은 메시지를 하나씩 배달해 그 기준이 깨진다 | 설계 턴 | ACTIVE | 0353 D-007 의 묶는 기준을 대체(한 번의 입장으로 함께 넘기는 것은 그대로) |
| D-084 | 넘기지 못한 prompt 의 거부는 어댑터가 분류해 `error.data` 의 `com.orcinus-orca/error` 에 싣고, 조정자는 그 분류를 쓴다. 원 오류는 어댑터가 기록한다. 하네스가 거부한 다른 요청은 하네스의 메시지로 답한다 | SDK 는 코드 · 메시지 · `data` 만 옮긴다. `RequestError` 가 아닌 오류는 "Internal error" 가 된다 | SDK `core/jsonrpc.js:197-212` · 설계 턴 | ACTIVE | — |
| D-085 | 한 턴의 실패는 하나다 — 채널이 먼저 알린 실패(끝에 실린 실패 · 실행 오류)가 있으면 내려가며 온 prompt 거부를 쓰지 않는다. 관찰자가 실패한 채널은 그 실패로 끝나고 그 뒤에 온 것을 버린다 | 연결에서는 끝과 거부가 따로 닿는다. 둘 다 쓰면 한 실패가 두 번 보이거나 늦은 값이 저장된다 | D-041 · 설계 턴 | ACTIVE | — |
| D-086 | 사용자 응답 요청은 모든 어댑터가 연결로 묻는다. 이미 취소된 요청은 보내지 않는다. 답하지 못한 요청과 취소된 뒤의 답은 거부다. 복구한 OpenCode 세션도 Orcinus orca 세션 id 로 묻는다 | SDK 는 이미 취소된 신호로도 요청을 보낸다. 복구한 세션은 지금 묻지 못하고 거부된다(0363 plan §6 이 찾은 결함) — 묻는 길이 하나가 되면 거부를 남기는 데 분기가 따로 든다 | ADR-023 · SDK `core/jsonrpc.js:520-531` · 설계 턴 | ACTIVE | 0355 D-002 의 "권한 메서드가 없는 client 면 승인 게이트가 없다" 를 대체 |
| D-087 | 그림자 기록기와 `acp.update` 정보 로그를 지운다. 새 로그는 둘이다 — 넘기지 못한 입력의 원 오류 `acp.prompt.unsent`(error), 받는 쪽 실패 `acp.update.failed`(warn, 본문 없음) | 처리기가 유일한 client 다. 그 로그를 읽는 코드 · 도구 · 문서는 없다 | 설계 턴 | ACTIVE | 0347 D-004 의 그림자 기록기를 대체 |
| D-088 | 중단은 진행 중인 시도에만 걸린다 — 채널이 없을 때(재시도 대기 · 채널이 내려가는 중) 건 중단은 다음 입력을 막지 않는다 | 기준은 그다음 입력이 한 번 `submission_cancelled:before-spawn` 으로 실패한다(기준 트리에서 재현) | 설계 턴 | ACTIVE | — |
| D-089 | 앱 종료는 쉬는 채널과 도는 채널을 함께 닫고, 모두의 `retired()` 를 기다린 뒤 저장을 비운다 | 기준은 닫기가 동기라 바로 저장을 비운다. 연결에서는 닫으며 낸 것이 그 뒤에 닿는다 | D-080 · 설계 턴 | ACTIVE | 기다리는 범위는 D-093(ΔV1) |
| D-090 | ACP 밖에 남기는 것 — 채널 수명(`run()` · `close()`) · 하네스 자원 조회 · 흉내만 쓰는 옛 입력 길 · 턴 요청의 콜백 셋(`onPermissionModeChanged` · `onWaitPhase` · `recovery.onPrompt`) | 콜백 셋은 처리기가 채널에서 받던 사실(D-015)이 아니라 턴 요청의 인자다. 옛 입력 길은 흉내를 prompt 로 옮기면 함께 없어진다 | 설계 턴 | ACTIVE | — |
| D-091 | ADR-030 은 `docs/decisions/030-acp-sdk-connect.md` 다. 앞 ADR 여덟(015 · 017 · 018 · 019 · 023 · 026 · 027 · 028)은 본문을 두고 상태와 링크만 고친다 | ADR 은 그때의 판단 기록이다. 여덟은 손으로 만든 포트나 "H5 가 붙인다" 를 말한다 | D-010 · `docs/AGENTS.md` · 설계 턴 | ACTIVE | D-010 의 목록에 다섯을 더한다 |
| D-092 | 보호 시험이 기대는 새 이름은 `LiveTurn.agent` · 확장 요청 `session/cancel_result` · `_meta` 의 `prelude` 키 · `SessionRuntime.retired()` · 공용 시험 도구다. 나머지는 이미 있는 이름이다. 내부 이름과 파일 나눔은 구현자가 고른다 | 시험이 배선을 잠그면 구현자가 고를 수 없다 | D-018 · 설계 턴 | ACTIVE | — |
| D-093 | (ΔV1) 앱 종료는 아직 내려가는 채널을 모두 기다린다 — 종료 전에 어느 길로 내려가기 시작했든 같다. 채널이 내려가기 시작하면 그 런타임을 내준 감독자가 알고, 다 내려갈 때까지 붙든다. 먼저 닫는 쪽(설치 준비 · 폐기 · 반납)은 기다리지 않는다 | 기준은 닫는 호출 안에서 종료 알림까지 끝나, 어느 길로 닫혀도 저장을 비우기 전이었다. 닫는 자리마다 알리게 하면 빠지는 자리가 생긴다(§20) | verify 1 D1 · 설계 턴 | ACTIVE | D-089 가 기다리는 범위를 넓힌다 |

### 3-1. 끝 상태 — typecheck 와 AT-02 가 본다

| 칸 | 끝 상태 | 정본 파일 |
|---|---|---|
| 채널 | `LiveTurn.agent`(SDK `AgentApp`) 필수 · `run()` · `close()`. `acp` · `interrupt` 없음 | `node/adapters/common/types.ts` |
| 어댑터 쪽 | SDK `agent()` 를 부르는 생산 파일은 `agent/adapters/common/` 의 하나다. `initialize` · `session/{prompt,cancel,set_config_option,close}` · `terminal/cancel` · `tool_call/cancel` · 확장 요청 셋을 받는다 | `agent/adapters/common/acp-agent-app.ts`(새) |
| 처리기 쪽 | SDK `client()` 를 부르는 생산 파일은 `agent/features/sessions/` 의 하나다. 갱신 · 권한 · 질문을 받고, `initialize` 에서 form 을 받는다고 알린다 | `agent/features/sessions/acp-channel.ts`(새) |
| 확장 | 새 요청 `_com.orcinus-orca/session/cancel_result` · `_com.orcinus-orca/delivered`, 새 prompt `_meta` `com.orcinus-orca/prelude`. 나머지 확장 이름과 `_meta` 키는 그대로다 | `agent/adapters/common/acp-extensions.ts` · `acp-prompt.ts` |
| 없는 이름 | `AcpAgentPort` · `AcpClientPort` · `createAcpShadow` · `acpClient`(골든 하네스의 시험 입력 이름은 뺀다) | AT-02 |
| 없는 파일 | `agent/features/sessions/acp-shadow.ts` | AT-02 |

- `session/cancel_result` · `_meta` 의 `prelude` 키 · `LiveTurn.agent` · `retired()` 는 보호 시험이 부른다 — 바꾸려면 PLAN_GAP 이다. `delivered` 의 이름은 시험이 부르지 않는다.

### 갱신 메모

- 이번 턴 새 결정: D-078~D-092(설계 턴). 대체: 0347 D-003 · D-004, 0353 D-007 의 묶는 기준, 0355 D-002 · D-007 의 흉내와 빈 client 부분, 0363 D-040 의 그림자 부분. 닫음: 0358 D-005.
- DRAFT 와 달라진 것 넷
  - S-12 는 후보 40 이 아니라 49 다(§19-S).
  - 앞 ADR 은 셋이 아니라 여덟이다(D-091).
  - 중단 · 닫기 · 실패 · 앱 종료의 차례를 계약으로 정했다(D-080~D-085 · D-089).
  - DRAFT §7 의 참조 브랜치는 지워져 PR 676 의 head(`5ec17a1`)로만 볼 수 있다.
- ΔV1(verify 1 RETURN_TO_PLAN, §20): 새 결정 D-093, 대체 0. D-089 의 문장은 그대로다 — 기다리는 범위를 넓혔다.
- 이번 턴에 언급되지 않았지만 유지: 앞 네 plan §3 의 ACTIVE 결정 전부(이 handoff 의 몫은 첫 표).
- 0377(설계 턴)이 보호 시험이 훑는 파일 목록의 이름 하나를 고쳤다 — `smoke-opencode-retention.mjs` → `smoke-extension-restart.mjs`. 앞의 도구는 OpenCode 1.x 와 함께 없어진다. 계약은 그대로다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-008 ↔ AC1 · AC13, D-004 · D-078 · D-087 ↔ AC2, D-079 ↔ AC3, D-080 ↔ AC4, D-081 · D-082 · D-088 ↔ AC5, D-084 · D-085 ↔ AC6, D-089 · D-093 ↔ AC7, D-012 · D-015 · D-025 ↔ AC8, D-080 · D-084 · D-086 ↔ AC9 · AC10, D-083 ↔ AC11, D-010 · D-091 ↔ AC2. 분할 운영(D-011 · D-018 · D-020 · D-023 · D-024 · D-092)과 범위(D-090)는 AC 가 없다.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거(@`4621983`) |
|---|---|---|
| 요구가 원인을 겨냥하는가 | 타당 — 두 쪽이 ACP 메서드를 함수로 직접 부르고, 중단과 흉내의 승인은 그 함수 묶음도 지나지 않는다 | `session-runtime.ts:1308`(`live.interrupt()`) · `claude/mock.ts:59` |
| 이미 기존 코드가 충족하는가 | 일부 — 값은 모두 ACP 다(0365). SDK 는 타입과 오류 클래스만 쓴다 | `acp-sdk.ts` · `rg` 로 `agent(` · `client(` 앱 0 |
| 더 작은 해법이 있는가 | 없음 — 포트를 두고 안쪽만 SDK 로 감싸면 길이 둘이 된다. 연결 하나로 바꾸면 이름을 부르는 시험을 함께 옮겨야 한다 | 식별자 352 · 111 파일(§8) |
| 한 handoff 에 담기는가 | 담긴다 — 게이트가 이 PC 에서 약 208 s 다(ΔV1 — 167 s). 생산 코드에서 큰 것은 처리기 한 파일이다 | §19 · `prototype.patch` |
| 선행 자료를 코드와 대조했는가 | 정정 넷 — §3 갱신 메모 | §8 |
| ACTIVE 결정과 충돌하는가 | 없음 — 0359 · 0360 · 0363 · 0364 골든이 기대값 그대로 green 이다 | VP-01 |

- 사용자에게 올릴 결정: 없음. 공개 계약 · 저장 형식 · 신규 의존성이 바뀌지 않는다.
- 보이는 동작이 바뀌는 둘(§8-B 의 복구 세션 승인 · 채널 없는 중단)은 결함을 없애는 쪽이다. D-069 는 열린 채로 두고 이 handoff 를 막지 않는다.
- 코드 조사로 닫은 사실(DRAFT §6): 연결 수명은 채널 하나에 하나다. `ACP_ORIGIN_META` 는 `_meta` 라 연결 뒤에도 같은 값이 온다. ADR-028 은 상태 줄이 ADR-030 을 가리키고, ADR-029 는 이 결정과 무관해 두었다.

## 5. 동작 / 사용자 흐름

화면 문구 · 배치 · 저장 형식은 바꾸지 않는다. 관측자는 대화 창, 저장된 대화, 승인 카드, 로그다.

```text
처리기(client 앱) ── initialize · session/prompt · cancel · 설정 · 작업 취소 · 닫기 ──▶ 어댑터 채널(agent 앱) → 하네스
처리기(client 앱) ◀── session/update · 권한 요청 · 질문 · 요청의 답(또는 오류) ────── 어댑터 채널(agent 앱) ← 하네스
        ↳ 세션 이벤트 → 저장 · 창 (0364 그대로)
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 관측 결과 |
|---|---|---|
| 첫 입력 | 채널을 띄우고 바로 이어 `initialize` · prompt 를 보낸다 | 기준과 같다 |
| 이어지는 입력 | 같은 연결로 보낸다 | 기준과 같다 |
| 답하는 중에 중단 | 채널이 중단을 받을 때까지 낸 것을 붙이고 턴을 끝낸다. 하네스가 멈추기는 기다리지 않는다 | 부분 답변이 남고 바로 다음 입력을 칠 수 있다 — 기준과 같다 |
| 넘기기 전에 중단 | 채널이 그 입력을 거부한다 | 입력이 입력창으로 돌아온다. 채널은 다음 입력에 다시 쓴다(§8-B) |
| 재시도 대기 · 채널이 내려가는 중에 중단 | 진행 중인 시도만 멈춘다 | 다음 입력이 정상으로 나간다 — 기준은 한 번 실패했다(§8-B) |
| 채널이 내려간다(설정 변경 · 실패 · 폐기) | 닫으며 낸 끝 · 사실을 받고, 채널 종료를 알린 뒤 다음 채널을 띄운다 | 기준과 같다 |
| 도구 승인 · 계획 검토 · 질문 | 연결의 요청으로 묻는다. 요청이 나가 있는 동안 사용자 응답 대기다 | 기준과 같다 |
| 앱을 다시 열어 네이티브 id 가 다른 OpenCode 세션으로 복구한다 | 그 세션의 승인 · 질문도 앱 세션 id 로 묻는다 | 승인 카드가 뜬다 — 기준은 묻지 않고 거부했다(§8-B) |
| 입력을 넘기지 못함 · 응답 중 실패 · 흐름 끊김 | 실패 하나를 알린다. 다시 보낼 수 있는 실패면 새 채널로 다시 보낸다 | 오류 카드의 분류와 재시도가 기준과 같다 |
| 앱 종료 | 모든 채널의 끝과 사실을 받고 저장을 비운 뒤 내려간다. 설치 준비 · 전체 중단처럼 종료 전에 내려가기 시작한 채널도 기다린다(ΔV1 · D-093) | 마지막 백그라운드 사실과 종료가 저장된다. 다시 열었을 때 죽은 작업이 실행 중으로 남지 않는다 — 기준과 같다 |
| 개발 모드 흉내 | 실제 하네스와 같은 연결로 ACP 를 낸다 | 승인 대기가 사용자 응답 대기로 보인다(§8-B) |

### 파생 UX / 엣지케이스

- loading / empty / error · keyboard / a11y / theme: 해당 없음 — 창 계약(`oo:chat:event`)을 바꾸지 않는다.
- cancel / retry / close / restart: 위 표. D-069 의 셋은 그대로 남는다.
- concurrency / multi-session: 채널마다 연결이 따로다. 한 채널이 느려도 다른 채널의 차례에 영향이 없다.
- 외부환경: 실제 CLI 는 S-12 CLI 시험 여덟이 본다(§19 그 밖의 gate).

## 6. 범위 / 비범위

- **범위**: SDK 연결 · 손으로 만든 포트와 그림자 기록기 삭제 · 채널 내리기 · 중단 · 실패 · 앱 종료의 차례 · 흉내의 승인 · 복구 세션의 승인 · 실기 도구 이전 · 비보호 시험 이전 · ADR-030 과 문서(D-035) · 앞 원본 S-12.
- **비범위**: 하네스 해석 규칙 · ACP 내용과 `_meta` 자리(0362~0365) · 세션 이벤트와 묶음 키 · 프로세스 사이의 ACP 연결 · 옛 입력 길 삭제(D-090) · D-069.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 흉내를 prompt 로 옮기고 옛 입력 길(`pushTurn` · `submitInitial` · `acpPrompt` 표지 · 첫 출력 확정)을 지우기 | 아니오 — 이 길은 흉내만 쓰고, 연결은 이미 같다 | INDEX 후보 행(0366) ① |
| 턴 요청의 콜백 셋을 ACP 갱신으로 옮기기 | 아니오 — 자리가 셋으로 고정돼 있다 | INDEX 후보 행(0366) ② |
| 실기 도구 둘이 기준 트리에서도 돌지 않는다 — 없는 모듈을 부르고(0365 D6 · D9), 경로를 고친 `smoke-opencode-retention.mjs` 는 `return-after-expiry` 에서 멈춘다 | 아니오 — 부르는 자리만 이번에 옮긴다 | 있는 INDEX 후보 행(0365)에 뒤의 사실을 더한다 |
| handoff 도구의 한계 셋 — `site_census.mjs` 는 `.` 로 시작하는 일치를 주석으로 센다 · `term_mutants.mjs` 의 큰 출력이 잘린다 · 끝나지 않는 변이 하나가 300 s 를 쓴다 | 아니오 — 이 게이트는 셋을 피해 만들었다(§10 · §19) | INDEX 후보 행(0366) ③ |


## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 0359 · 0360 · 0363 · 0364 의 시나리오와 골든 When 턴을 돈다 Then DB 호출열 · DB 행 · 창 결과가 골든과 같다 | 앞 원본 여섯(VP-01) | 하네스 → 어댑터 → 연결 → 처리기 → DB · 창 |
| R-02 | AT-02 / AC2 | Given 구현 트리 When 소스 · 도구 · 문서를 훑는다 Then §3-1 의 없는 이름이 0, `LiveTurn.agent` 가 필수, SDK 앱을 만드는 생산 파일이 쪽마다 하나, ADR-030 과 앞 ADR 여덟의 링크 · 현재 상태 문서가 그 구조를 말한다 | `tests/acp-sdk-connect.test.ts` → `app/scripts/policy/acp-sdk-connect.test.ts` | 소스 · 문서 전체 |
| SD-01 | ST-01 / AC3 | Given 흉내 채널 When 턴을 여러 번 돈다 Then 채널마다 연결 하나이고 form 을 알린다. 입력 · 중단 · 닫기는 그 채널의 세션을 부르고, 갱신 · 사실 · 승인 요청은 낸 차례로 닿는다. 받는 쪽이 던져도 이어지고 본문이 콘솔로 새지 않는다 | `tests/session-runtime.connection.test.ts` → `features/sessions/` | `SessionRuntime` → `client()` 앱 → `LiveTurn.agent` |
| SD-02 | ST-02 / AC4 | Given 채널이 닫으며 갱신 · 사실을 낸다 When 채널을 내린다 Then 그것과 채널 종료 알림이 다음 채널보다 먼저, 그 채널을 쓰던 턴에 온다. 버린 응답은 끝만 남는다. `retired()` 는 그 뒤에 풀린다 | 〃 | `teardownChannel` · 실행 종료 → `session/close` → 채널 종료 |
| SD-03 | ST-03 / AC5 | Given 답하는 중 When 중단한다 Then 하네스가 멈추기를 기다리지 않고 채널이 중단을 받을 때까지 낸 것을 받은 뒤 턴이 끝난다. 남은 입력은 앎 · 모름 · 실패를 구별해 뒤에 알린다. 먼저 끝난 턴 뒤의 턴과 채널이 없을 때 건 중단 뒤의 입력은 그대로다 | 〃 | `markAborted` → `session/cancel` · `cancel_result` · `delivered` |
| SD-04 | ST-04 / AC6 | Given 채널이 실패를 여러 길로 알린다 When 턴이 끝난다 Then 실패는 하나이고 먼저 온 것이다. 넘기지 못한 입력은 어댑터의 분류로 창 오류와 재시도가 정해진다. 관찰자가 실패한 채널은 그 뒤를 버린다 | 〃 · `tests/acp-prompt-failure.test.ts` → `app/chat-turn/` | prompt 거부 → 처리기 → 턴 조정자 → 창 |
| SD-05 | ST-05 / AC7 | Given 쉬는 채널과 도는 채널 When 앱을 끝낸다 Then 함께 닫고, 둘이 닫으며 낸 사실과 연결 종료를 받은 뒤에 종료가 풀린다. 종료 전에 이미 내려가기 시작한 채널도 어느 길이었든 같다 — ST-05 의 아홉 길(ΔV1 · D-093) | `tests/bootstrap.shutdown.test.ts` → `app/agent-host/` | 채널 내리기 → 감독자가 붙듦 → `host.shutdown()` → 감독자의 `retired()` |
| AR-01 | IT-01 / AC8 | Given 두 하네스의 전 필드 표본 When 연결을 건넌다 Then 채널이 낸 원문과 처리기가 받은 값이 같다. 대조는 빠진 칸 · 버린 갱신 · JSON 이 옮기지 못하는 값을 잡는다 | `tests/acp-connection-values.test.ts` → `adapters/common/` · 0362 S-12 둘 | 어댑터 출력 → SDK 직렬화 · 검사 → 처리기 |
| AR-02 | IT-02 / AC9 | Given Claude 채널 When 닫기 · 중단 · 작업 중지 · 늦은 입력 · 취소된 승인을 보낸다 Then 닫기의 답은 하던 응답의 끝 뒤에 오고, 중단의 결과 셋이 구별되고, 오류는 하네스의 메시지로, 넘기지 못한 입력은 분류로 온다. 취소된 승인은 묻지 않거나 허락이 아니다 | `tests/claude-adapter.acp-connection.test.ts` → `adapters/claude/` | 처리기 요청 → `agent()` 앱 → 하네스 SDK |
| AR-03 | IT-03 / AC10 | Given OpenCode 채널 When 닫기 · 거부된 이어지는 입력 · 중단 뒤 권한 요청 · 복구한 세션의 권한과 질문이 온다 Then 끝이 거부보다 먼저 닿고, 거부에 공급자 원문이 없고, 중단 뒤에는 묻지 않고, 복구한 세션은 앱 세션 id 로 묻는다 | `tests/opencode-channel.acp-connection.test.ts` → `adapters/opencode/v1/` | 〃 |
| AR-04 | IT-04 / AC11 | Given 앞 어댑터 계약 When 흉내 client 를 SDK 연결로 바꾼다 Then 입력 · 설정 · 내용 · 삽입 · 승인 · 백그라운드 · 실행의 관측이 그대로다. 함께 보낸 입력은 표시로 묶인다 | 0343 · 0347 · 0348 · 0351~0353 · 0355~0357 · 0362~0364 S-12 — VP-11 | 두 어댑터 · 공용 모듈 |
| AR-05 | IT-05 / AC12 | Given 앞 처리기 · 대기열 계약 When 흉내 채널을 SDK 연결로 바꾼다 Then 관측이 그대로다 | 0347 · 0350~0357 · 0363 · 0364 S-12 — VP-12 | 처리기 · 채팅 턴 |
| AR-06 | IT-06 / AC13 | 바뀌지 않은 앞 보호 사본이 green 이다 | 앞 원본(VP-13) | 포트 이름 · 수명 기계 · 문서 · 창 |
| AR-07 | IT-07 / AC14 | `node scripts/check-ui-thread.mjs` 가 통과한다 | 검사기 | `ui-thread-rules.mjs` |
| MD-01 · MD-02 | VP-15 · VP-16 / AC15 | Given 새 모듈 둘 When §10 의 규칙 칸을 넣는다 Then 칸마다 적은 결과다 | 구현자 UT — `acp-agent-app.test.ts` · `acp-channel.test.ts` | 연결의 양 끝 |
| MD-03 | VP-17 / AC16 | 어댑터 모듈 시험이 SDK 연결 위에서 green 이다. 바꾼 기대는 §11 표가 전부다 | 구현자 UT(기존) — `gate.json` | 각 모듈 |
| MD-04 | VP-18 / AC17 | 처리기 · 조정자 · 채팅 턴 · 종료 모듈 시험이 SDK 연결 위에서 green 이다. 〃 | 구현자 UT(기존) — `gate.json` | 각 모듈 |
| MD-05 | VP-19 / AC18 | 문서 인벤토리가 커밋된 `docs/generated/inventory.md` 와 같다 | 기존 시험 + `--check` | `check-doc-inventory.mjs` → CI |

### AC 검증 주의사항

- 새 보호 시험이 현재 코드에서 실패함을 확인했다: 기준 트리(@`4621983`) worktree 의 사본 위치에서 시험 7 파일 45 사례 중 41 red 다. 설계 커밋에는 원본만 넣는다.
- 남은 green 4 는 `acp-connection-values.test.ts` 전부다. SDK 와 공용 시험 도구만 쓰는 시험이라 지금도 통과한다 — 대조가 결함을 잡는 힘을 잠근다. 같은 pair(VP-08)의 0362 S-12 둘은 red 다.
- ΔV1 의 실패 확인: r1 코드(@`9364b7c7`)에서 ST-05 11 사례 가운데 8 이 red 다. 여덟 모두 "채널이 닫기에 답하기 전에 종료가 풀렸다" 는 단언에서 멈춘다.
- ΔV1 의 green 3 은 r1 이 이미 지키는 규칙을 잠근다: V1 의 두 사례와 "런타임은 두고 채널만 내리기".
- S-12 사본은 원본과 같은 내용으로 설계 커밋에 들어간다(§19-S). 기준 트리에서 vitest 41 파일 237 사례 중 170 red 다 — 채널에 `agent` 앱이 없어서다.
- 그 커밋의 파일만 둔 기준 트리에서 `tsc` node · test 0 오류, eslint 0 이다.
- 공용 시험 도구(`acp-connection.testfixture.ts`)는 S-12 사본이 import 하므로 사본도 설계 커밋에 넣는다. SDK 만 쓰므로 생산 모듈의 결함을 가리지 않는다.
- 사람 실기: 없음. 실제 CLI 는 S-12 CLI 시험 여덟이 본다 — Claude 다섯은 CI 에서, OpenCode 셋은 실행 파일이 있는 곳에서 돈다(§19).

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 handoff 의 V 는 처음이다. 앞 handoff 의 노드를 바꾸는 곳은 CHANGED 로 적고 기준선을 단다.
- 기준 V 상속 근거: 0347 · 0348 포트, 0350 처리기 상태, 0351~0357 내용 · 설정 · 입력 · 삽입 · 승인 · 백그라운드 · 취소, 0359 · 0360 골든, 0362~0365 H5 4단계 넷. 모두 @`4621983`.
- `SUPERSEDED`로 분해한 pair: 해당 없음. 대체한 결정은 §3 이번 결정의 끝 칸에 있다.
- ΔV1: 노드와 pair 는 그대로다. SD-05 의 계약이 늘어 VP-07 의 시험이 2 → 11 사례가 되고 등록 변이가 바뀌었다. 상위 결과(R-01 ↔ VP-01)는 r2 의 전체 게이트가 다시 본다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-01 | R | 저장 행 · 창의 결과(D-008) | INHERITED | 0359 · 0360 · 0363 · 0364 골든 |
| R-02 | R | SDK 연결 하나 · 옛 이름의 퇴역 · 문서(§3-1 · D-004 · D-078 · D-087 · D-091) | NEW | — |
| SD-01 | SD | 연결의 수명과 배달 차례(D-078 · D-079) | NEW | — |
| SD-02 | SD | 채널 내리기(D-080) | CHANGED | 0360 D-008 · 0363 D-040 |
| SD-03 | SD | 턴 중단(D-081 · D-082 · D-088) | CHANGED | 0357 SD-01 · 0350 ST-02 |
| SD-04 | SD | 턴의 실패(D-084 · D-085) | CHANGED | 0353 SD-01 · 0364 D-062 · D-041 |
| SD-05 | SD | 앱 종료(D-089 · ΔV1 D-093) | CHANGED | 0361 종료 차례 |
| AR-01 | AR | 연결을 건너는 값(D-012 · D-015 · D-025) | NEW | 0362 IT-03 · IT-04(표본) |
| AR-02 | AR | Claude 채널의 답(D-080 · D-081 · D-084 · D-086) | CHANGED | 0353 · 0355 · 0357 |
| AR-03 | AR | OpenCode 채널의 답 · 복구(〃) | CHANGED | 0348 · 0353 · 0355 · 0363 |
| AR-04 | AR | 앞 어댑터 계약(D-083 포함) | CHANGED | S-12 어댑터 원본 |
| AR-05 | AR | 앞 처리기 · 대기열 계약 | CHANGED | S-12 처리기 원본 |
| AR-06 | AR | 바뀌지 않은 앞 보호 계약 | INHERITED | 0332~0365 |
| AR-07 | AR | 실행 경계 · 시험 경계 | INHERITED | `check-ui-thread.mjs` |
| MD-01 | MD | 채널의 agent 앱(§10 규칙 칸) | NEW | — |
| MD-02 | MD | 처리기의 client 앱(〃) | NEW | — |
| MD-03 | MD | 어댑터 모듈 규칙 | CHANGED | VP-17 시험 |
| MD-04 | MD | 처리기 · 조정자 · 채팅 턴 · 종료 모듈 규칙 | CHANGED | VP-18 시험 |
| MD-05 | MD | 문서 인벤토리 | INHERITED | `check-doc-inventory.test.mjs` |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REGRESSION | 하네스 → 연결 → 저장 행 · 창 | 앞 골든 여섯 | — | T3 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 소스 · 도구 · 문서 훑기 | `tests/acp-sdk-connect.test.ts` | — | T2 |
| VP-03 | SD-01 ↔ ST-01 | REQUIRED | 턴 → `client()` 앱 → `agent()` 앱 → 갱신 | `tests/session-runtime.connection.test.ts` `ST-01` | M8 | T1 |
| VP-04 | SD-02 ↔ ST-02 | REQUIRED | 내리기 → 하네스 닫기 → `session/close` → 채널 종료 → 다음 채널 | 〃 `ST-02` | C3 · C5 · M7 · M12 · M13 · M19 | T1 |
| VP-05 | SD-03 ↔ ST-03 | REQUIRED | 중단 → `cancel` · `cancel_result` · `delivered` → 턴 끝 | 〃 `ST-03` | C1 · C7 · C8 · M9 · M10 | T1 |
| VP-06 | SD-04 ↔ ST-04 | REQUIRED | 실패 → 처리기 → 조정자 → 창 오류 · 재시도 | 〃 `ST-04` · `tests/acp-prompt-failure.test.ts` | C2 · C4 · C5 · C9 · M14 | T1 |
| VP-07 | SD-05 ↔ ST-05 | REQUIRED | 앱 종료 → 감독자 → 런타임 → `retired()` → 저장 비움 · (ΔV1) 먼저 내려가기 시작한 채널 → 감독자 → `retired()` | `tests/bootstrap.shutdown.test.ts` | M15 · M18 · M22~M24(ΔV1) | T1 |
| VP-08 | AR-01 ↔ IT-01 | REQUIRED | 채널 출력 → SDK 복제 · 검사 → 처리기 | `tests/acp-connection-values.test.ts` · 0362 S-12 둘 | M1 | T1 |
| VP-09 | AR-02 ↔ IT-02 | REQUIRED | 처리기 요청 → Claude 채널 → 답 | `tests/claude-adapter.acp-connection.test.ts` | C11 · M3~M6 | T1 |
| VP-10 | AR-03 ↔ IT-03 | REQUIRED | 처리기 요청 → OpenCode 채널 → 답 | `tests/opencode-channel.acp-connection.test.ts` | M2 | T1 |
| VP-11 | AR-04 ↔ IT-04 | REQUIRED | 앞 어댑터 경로 전체 | S-12 어댑터 23 | C10 · C11 · M20 | T2 |
| VP-12 | AR-05 ↔ IT-05 | REQUIRED | 앞 처리기 · 대기열 경로 전체 | S-12 처리기 · 채팅 턴 16 | C2 · C6~C8 · M11 · M21 | T2 |
| VP-13 | AR-06 ↔ IT-06 | REGRESSION | 앞 보호 경로 | 앞 원본 사본 44 | — | T3 |
| VP-14 | AR-07 ↔ IT-07 | REGRESSION | 진입점 import 그래프 · 시험 자리 | `check-ui-thread.mjs` | — | T3 |
| VP-15 | MD-01 ↔ UT | REQUIRED | 채널의 agent 앱 규칙 칸 | 구현자 — `acp-agent-app.test.ts` | M1~M6 | T1 |
| VP-16 | MD-02 ↔ UT | REQUIRED | 처리기의 client 앱 규칙 칸 | 구현자 — `acp-channel.test.ts` | M7~M11 | T1 |
| VP-17 | MD-03 ↔ UT | REQUIRED | 어댑터 모듈 규칙 칸 | 구현자 — 기존 39 | C10 · C11 · M20 | T3 |
| VP-18 | MD-04 ↔ UT | REQUIRED | 처리기 · 조정자 · 채팅 턴 · 종료 규칙 칸 | 구현자 — 기존 29 | C1~C9 · M12~M15 · M18 · M19 · M21~M24 | T3 |
| VP-19 | MD-05 ↔ UT | REGRESSION | 선언 → 지표 → `inventory.md` | 기존 시험 · `--check` | — | T3 |

`NOT_REQUIRED` 없음. pair 의 시험 · 핵심 자리 · 작업은 `gate.json` 과 같다(§19).

---

# Part II — Technical Design

> 좌표에 `@4621983` 가 없으면 ΔV1 시제품의 줄이다 — r1(`9364b7c7`)에 [`prototype-dv1.patch`](prototype-dv1.patch) 를 붙인 트리(§20). V1 의 좌표는 `f8f7497e` 의 이 문서에 있다.

## 8. 조사 결과

| 발견 / 제약 | 근거(@`4621983`) |
|---|---|
| 처리기는 채널을 함수로 부르고, client 는 요청에 실려 어댑터로 간다. 중단은 포트 밖의 `live.interrupt()` 다 | `session-runtime.ts:701 · 787`(포트) · `:1239`(client) · `:1308`(중단) · `turn.ts:241` |
| 채널 내리기는 동기다 — `live.close()` 안에서 수명 기계의 끝이 처리기에 닿고 곧바로 종료를 알린다 | `session-runtime.ts:1107-1140` |
| 앱 종료도 동기다 — 닫자마자 저장을 비운다 | `bootstrap.ts` `stopRuntimes(): void` · `native-settings-lifecycle.ts`(await 없음) |
| 함께 보낸 prompt 는 같은 동기 구간에 부른 것을 묶는다 | `acp-prompt.ts:236` `queueMicrotask` |
| 복구한 OpenCode 세션의 client 는 `update` · `extension` 만 있다 — 권한과 질문은 묻지 못하고 거부된다 | `opencode/v1/adapter.ts:332-352` |
| SDK 는 메시지 하나를 이벤트 루프 작업 하나에 배달한다. 요청 · 알림 · 답의 차례는 보낸 차례다. fake timer 로 멈추지 않는다 | SDK `core/jsonrpc.js:124-153`(`nextTask`) |
| SDK 는 `RequestError` 의 코드 · 메시지 · `data` 만 옮긴다. 다른 오류는 -32603 "Internal error" 이고 메시지는 `data.details` 에 남는다. 원인 · 클래스 · 이름은 잃는다 | SDK `core/jsonrpc.js:197-212` |
| 알림 처리기가 던지거나 스키마에 맞지 않으면 콘솔에 메서드 · 코드 · 메시지를 적고 버린다 | SDK `core/jsonrpc.js:768-786` |
| 이미 취소된 신호로 요청하면 보내고 나서 취소한다 | SDK `core/jsonrpc.js:520-531` |
| agent 가 초기화 전에 보내면 거부한다 | SDK `v2/bindings.js:217-232` |
| 연결을 끊으면 답하지 않은 요청의 신호가 풀린다 | 시제품 — 승인 대기가 채널 종료로 풀린다(IT-05) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 손으로 만든 포트의 이름 넷 | TypeScript 식별자(`acpClient` · `AcpClientPort` · `AcpAgentPort` · `createAcpShadow`), `app/src` · `app/scripts` | 352(111 파일) | 생산 43(13 파일) · 시험과 표본 305(96) · 실기 도구 4(2) |
| 그 이름이 남는 곳 | 같은 방법, 시제품 | 8(7 파일) | 골든 하네스의 시험 입력 이름 — `app/scripts/e2e/` 뿐 |
| 채널을 만드는 생산 자리 | `new SessionRuntime(` | 1 | `chat-turn/runtime-entry.ts:57` — 생성자 인자를 지워도 부르는 쪽이 하나다 |
| 채널을 내리는 생산 자리 | `teardownChannel` · `close()` · `interrupt()` 호출 | 13 | `post-turn.ts:203 · 227` · `runtime-entry.ts:60 · 92` · `send.ts:552 · 825` · `turn-coordinator.ts:397` · `chat/abort.ts:15` · `runtime-pool.ts:89` · `supervisor.ts:290 · 317 · 326` · `bootstrap.ts` 설치 준비. 부르는 쪽은 모두 동기 그대로다<br>(ΔV1) 그래서 종료 전에 여기서 닫힌 채널을 r1 의 종료가 놓쳤다. 자리마다 시험 사례를 맞췄다(§20) |
| 앞 handoff 의 보호 시험이 부르는 옛 이름 · 옛 채널 모양 | 이름과 흉내 채널(`eventBatches` 없는 `LiveTurn`) | 49 | S-12 — §19-S |
| 비보호 시험 | 같은 방법 | 54 | §11 이전 표 |

### SDK 스키마가 버리는 값과 내는 쪽

| 규칙(SDK v2 스키마) | 내는 쪽 | 결과 |
|---|---|---|
| `usage_update` 의 `used` · `size` 는 0 이상의 정수 | Claude `map.ts:936`(`size` 만) · OpenCode `map.ts:270-271` | 두 하네스 모두 정수다 |
| `notice` 의 `title` · prompt 내용 · 설정 선택지 · 권한 선택지는 하나 이상 | `acp-content.ts` · `acp-prompt.ts` · `acp-config.ts:60-71` · `acp-requests.ts` | 내는 값이 늘 하나 이상이다 |
| `resource_link` 의 `uri` 는 URL | `acp-prompt.ts` | 첨부 경로를 URL 로 만든다 |
| 질문의 선택지에는 이름이 있다 | 모델이 낸 `AskUserQuestion` 입력 | 이름이 없으면 요청이 거부되고 질문은 거절로 돌아간다 — 선언 경계 |
| 아는 갱신 종류의 모르는 필드는 버린다 | 없음 | 우리 필드는 모두 `_meta` 에 있다(0362 D-025) |

- 두 하네스의 표본과 골든 시나리오가 내는 값 19,452 개를 SDK 스키마에 넣었을 때 바뀌거나 버려지거나 거부된 것은 0 이다. IT-01 이 같은 대조를 시험으로 잠근다.

### 시제품 실측

- 전체 vitest: 1,415 파일 14,907 사례 가운데 실패 0 · 건너뜀 10. CLI 를 부르는 시험은 따로 돌려 13 파일 33 사례 green 이다.
- typecheck(node · web · test) 0 오류, eslint 0 오류, 저장소 검사기 넷(`check-doc-inventory` · `check-test-budgets` · `check-ui-thread` · `check-product-naming`) 통과.
- 골든 여섯과 바뀌지 않은 앞 보호 사본 44 는 기대값 그대로 green 이다.
- 시제품에 심은 항 변이 328 가운데 보호 시험과 모듈 시험이 모두 놓친 것은 타입이 막는 기본값 · 결과가 같은 변이 · 로그 · 이전부터 있던 조건 · 거둔 입력의 턴(§10 선언 경계)이다. 그 밖의 구멍은 보호 시험에 사례를 더해 막았다.
- 게이트: 이 PC 에서 208 s. ΔV1 의 실측은 §19 · §20 이다.

### 8-B. 기준 트리와 달라지는 결과

| 자리 | 달라지는 것 | 근거 |
|---|---|---|
| 처리기 | 채널이 없을 때 건 중단 뒤의 입력이 정상으로 나간다. 기준은 `submission_cancelled:before-spawn` 으로 한 번 실패한다 | D-088 |
| 처리기 | 넘기기 전에 멈춘 입력의 채널을 다음 입력에 다시 쓴다. 기준은 내리고 새로 띄운다 | D-081 — 거부가 "넘기지 않았다" 를 말한다 |
| 처리기 | 관찰자가 실패한 채널이 그 뒤에 낸 것을 모두 버린다. 기준은 실패한 묶음까지만 버린다 | D-085 |
| 처리기 | 채널 종료 알림 · 예약 비우기 · 턴의 끝이 하네스를 닫는 호출 안이 아니라 `session/close` 의 답 뒤에 온다. 저장되는 값은 기준과 같다 — 앱 종료가 그 답을 모두 기다린다(ΔV1) | D-080 · D-089 · D-093 |
| OpenCode | 복구한 세션의 승인과 질문이 사용자에게 간다. 기준은 묻지 않고 거부한다 | D-086 |
| 흉내 | 승인을 기다리는 동안 사용자 응답 대기로 보이고, 답이 없으면 거절이다. 기준은 대기 표시가 없다 | D-078 · D-086 |
| 로그 | `acp.update` 가 없어지고 `acp.prompt.unsent` · `acp.update.failed` 가 생긴다 | D-087 |

- 이 절에 없는 차이는 회귀다.

### 수치 / 전칭 표현 검산

- 사용한 총계: 식별자 352 = 생산 43 + 시험 305 + 도구 4. 파일 111 = 13 + 96 + 2. S-12 49 = vitest 41 + CLI 8. 비보호 54 = 시험 48 + 표본 5 + 삭제 1.
- 전칭: "`acp.update` 를 읽는 코드 · 도구 · 문서는 없다" — `rg "acp\.update"` 는 그림자 기록기와 그 시험뿐이다. "SDK 앱은 쪽마다 하나" — AT-02 가 import 로 센다.
- `none / 확인 불가`: Windows 에서 도는 앱은 이 환경에서 확인하지 못했다. 실제 CLI 둘은 리눅스에서 확인했다.

## 9. Architecture / Data Flow

### AS-IS

```text
SessionRuntime ── live.acp.prompt() · setConfigOption() · live.interrupt() · live.close() ──▶ 어댑터 채널        # 직접 호출
SessionRuntime ◀── req.acpClient.update() · extension() · requestPermission() ────────────── 어댑터 채널        # 직접 호출
        └─ acpClient 의 한 겹 안쪽 = 그림자 기록기(정보 로그)
```

### TO-BE

```text
SessionRuntime ─ connectAcpChannel(live.agent, handlers) ─ client() 앱 ═ SDK 연결 ═ agent() 앱 ─ createAcpAgentOutput ─ 어댑터 채널
   prompt · cancel + cancel_result · set_config_option · terminal/cancel · tool_call/cancel · background · delivered · close ──▶
   ◀── session/update · 확장 알림(갱신에 실림) · session/request_permission · elicitation/create

내리기   live.close() → (남은 갱신) → session/close 의 답 → 프레임 마감 → 채널 종료 알림 → 연결 끊기 → 다음 채널
중단     session/cancel → cancel_result(남은 입력 · 실패)      ·      delivered 의 답 → 프레임 마감
앱 종료  도구 정착 → 모든 채널 내리기 → 감독자의 retired()(먼저 내려가기 시작한 채널까지) → 저장 비움
```

### Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 배달 | 함수 호출 — 부른 자리에서 닿는다 | 연결 — 다음 이벤트 루프 작업에 닿고 차례는 같다 | D-004 | SD-01 ↔ ST-01 |
| 채널 내리기 | 동기 | `session/close` 의 답까지 받은 뒤 | 연결의 배달 | SD-02 ↔ ST-02 |
| 중단 | `interrupt()` 의 답 | `session/cancel` + `cancel_result` + `delivered` | ACP 의 cancel 은 답이 없다 | SD-03 ↔ ST-03 |
| 실패 | 같은 오류 객체 | 코드 · 메시지 · `data` 의 분류 | SDK 가 객체를 옮기지 않는다 | SD-04 ↔ ST-04 |
| 앱 종료 | 닫고 바로 저장을 비운다 | 아직 내려가는 채널을 모두 기다린다(ΔV1 — r1 은 그때 풀 · 체인에 있는 런타임만 기다렸다) | 배달이 뒤로 갔다 | SD-05 ↔ ST-05 |
| 값 | 같은 객체 | 복제하고 스키마로 검사한 값 | 〃 | AR-01 ↔ IT-01 |
| 함께 보낸 입력 | 같은 동기 구간 | `prelude` 표시 | 메시지를 하나씩 배달한다 | AR-04 ↔ IT-04 |
| 흉내 | 승인은 직접 호출 | 실제 하네스와 같은 연결 | D-078 | VP-11 `mock.acp` |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `agent/adapters/common/acp-agent-app.ts` | 채널의 SDK `agent()` 앱. 초기화 전 출력 모으기 · 넘기지 못한 입력의 분류 · 중단 결과 · 닫기의 답 | 채널의 처리 함수 묶음 → `AgentApp` | 어댑터 셋 |
| `agent/features/sessions/acp-channel.ts` | 처리기의 SDK `client()` 앱. 요청 함수와 받는 함수 | `AgentApp` + 받는 함수 → `AcpChannel` | `session-runtime.ts` |
| `agent/features/sessions/session-runtime.ts` | 채널의 수명 — 띄우기 · 내리기 · 중단 · 실패 · 묶기 | `AcpChannel` · 갱신 → 세션 이벤트 | 채팅 턴 · 감독자 |
| `agent/features/sessions/supervisor.ts`(ΔV1) | 내준 런타임의 내려가는 채널을 붙든다 | 런타임의 "내려가기 시작함" → `retired()` | `bootstrap.ts` |
| `agent/adapters/common/acp-prompt.ts` · `acp-requests.ts` · `acp-port.ts` | 묶기 표시 · 사용자 응답 요청 · 거부의 분류 | — | 어댑터 · 처리기 · 조정자 |

- ACP SDK 는 지금처럼 프록시 둘(`agent/adapters/common/acp-sdk.ts` · `shared/acp/sdk.ts`)로만 들어온다.
- 배선은 처리기의 `spawn` 한 자리다. `run()` 과 `close()` 는 하네스 자원의 수명이라 연결 밖에 남는다(D-090).

## 10. 계약 / 타입 / 강제 지점

파일은 짧은 이름으로 적는다 — `runtime` = `features/sessions/session-runtime.ts`, `agent-app` = `adapters/common/acp-agent-app.ts`, `acp-channel` = `features/sessions/acp-channel.ts`. 나머지는 census 의 경로와 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| SD-01 · AR-01 / VP-03 · VP-08 · VP-15 · VP-16 | 연결의 수명 · 초기화 전 출력 · form | `acp-channel` · `agent-app` | 처리기 · 채널 | `runtime:929` · `acp-channel:67-90` · `agent-app:89-95 · 139-151` | census A · C | M1 · M8 — AC3 · D-079 | 연결 전 출력 있음 / 없음 · form 알림 / 안 알림 · 초기화 전에 닫힘 | 첫 갱신이 사라지거나 질문이 거부된다 |
| SD-02 / VP-04 | 채널 내리기의 차례 | `runtime` `retire` | 처리기 | `runtime:609 · 918 · 961-962 · 1076 · 1085-1088 · 1144 · 1203-1210 · 1220-1253` · `acp-channel:115-118` | census A | `C3` · `C5` · M7 · M12 · M13 · M19 — AC4 · D-080 | 닫으며 낸 갱신 · 사실 · 늦은 끝 · 자동 응답 / 내리는 채널 있음 · 없음 | 마지막 사실을 잃거나 새 턴에 섞인다 |
| SD-03 · AR-05 / VP-05 · VP-12 · VP-16 | 중단의 결과와 턴의 끝 | `runtime` `markAborted` · `endAborted` | 처리기 · 채널 | `runtime:609 · 1396-1421` · `acp-channel:91-114` · `agent-app:224-239` | census A · B · C | `C1` · `C7` · `C8` · M9 · M10 — AC5 · D-081 · D-082 · D-088 | 남은 입력: 있음 / 없음 / 모름 / 실패 · 중단한 턴이 먼저 끝남 · 채널 없음 | 답변의 꼬리나 되돌아올 입력을 잃는다 |
| SD-04 · AR-05 / VP-06 · VP-12 | 한 턴의 실패 | `runtime` `promptRejected` · 조정자 | 처리기 · 조정자 | `runtime:841 · 859 · 876-894 · 1014-1021 · 1127-1131 · 1167-1168` · `turn-coordinator.ts:635` | census A | `C2` · `C4` · `C5` · `C9` · M14 — AC6 · D-084 · D-085 | 실패의 길 다섯(세션 전 · 끝의 오류 · 하네스 종료 · 넘기지 못함 둘) · 관찰자 실패 둘 | 한 실패가 두 번 보이거나 재시도 판단이 바뀐다 |
| SD-05 / VP-07 | 앱 종료 | `bootstrap.ts` `stopRuntimes` · `supervisor.ts` `retired`(ΔV1) | 호스트 · 감독자 · 런타임 | `bootstrap.ts:280 · 838 · 874-879` · `supervisor.ts:266-268 · 275 · 295` · `native-settings-lifecycle.ts:13` · `runtime:1250 · 1261` | census A · D | M15 · M18 · M22~M24 — AC7 · D-089 · D-093(ΔV1) | 쉬는 채널이 먼저 / 도는 채널이 먼저 닫힘 · (ΔV1) 먼저 내려가기 시작한 길 아홉 · 내려가는 채널 없음 · 같은 런타임의 다음 채널 | 마지막 백그라운드 사실이 저장되지 않는다 |
| AR-02 · AR-03 / VP-09 · VP-10 | 거부와 답 | `agent-app` · `acp-port.ts` | 채널 | `agent-app:199-212 · 240-243 · 247-258` · `acp-prompt.ts:171 · 217 · 251 · 271` · `claude/adapter.ts:1001-1003` · `channel.ts:566-639` | census B · C | M3~M6 — AC9 · AC10 · D-080 · D-081 · D-084 | 인자 틀림 다섯 · `Error` / 다른 값 · 원인 있음 / 없음 · 넘긴 뒤 | 창 오류가 "Internal error" 가 된다 |
| AR-02 · AR-03 · AR-05 / VP-09 · VP-10 · VP-12 | 사용자 응답 요청 | `acp-requests.ts` · `runtime` `channelHandlers` | 채널 · 처리기 | `agent-app:96-105 · 117-138` · `claude/adapter.ts:635` · `mock.ts:61` · `channel.ts:737` · `runtime:1337-1351` | census B · C | `C6` · `C11` · M2 — AC9 · AC10 · D-086 | 묻기 전 취소 / 답하기 전 취소 / 채널 내려감 / 답함 | 취소한 도구가 허락된다 |
| AR-03 · AR-04 / VP-10 · VP-11 | 복구한 세션의 id | `opencode/v1/adapter.ts` `route` | OpenCode | `opencode/v1/adapter.ts:331 · 347` · `channel.ts:136` · `agent-app:108 · 123 · 132` · `acp-background-facts.ts:24` | census B | `C10` — AC10 · D-086 | 네이티브 = 앱 / 다름 · 하위 세션 | 승인과 사실이 다른 대화로 간다 |
| AR-04 · AR-05 / VP-11 · VP-12 | 함께 보낸 입력의 묶음 | `acp-prompt.ts` | 처리기 · 채널 | `runtime:833` · `acp-prompt.ts:74 · 190-196 · 240` | census A · B | M20 · M21 — AC11 · D-083 | 앞 입력만 · 앞 입력 + 본 입력 · 본 입력만 | 앞 입력이 따로 한 턴이 된다 |
| AR-04 / VP-11 | 갱신 · 사실의 세션 id | `acp-background-facts.ts` · 두 어댑터 | 채널 | `claude/adapter.ts:565 · 1116 · 1126 · 1176 · 1232` · `channel.ts:265` | census B | 0363 · 0364 S-12 — AC11 | 〃 | 사실이 다른 대화에 기록된다 |
| AR-01 / VP-08 | 연결을 건너는 값 | SDK 스키마 · `shared/acp/v2.ts` | 채널 | 자리 없음 — 시험이 낸 원문과 받은 값을 모두 대조한다 | — | — | 두 하네스의 전 필드 표본 | 필드가 조용히 사라진다 |
| AR-05 / VP-12 | 처리기의 요청 함수 | `acp-channel` | 처리기 | `acp-channel:91-118` | census C | M11 — AC12 | 셸 중지 / 도구 호출 중지 / 백그라운드 전환 | 다른 일을 멈춘다 |
| R-02 · AR-06 · AR-07 · MD-05 / VP-02 · VP-13 · VP-14 · VP-19 | 이름 · 문서 · 앞 계약 | §3-1 | 트리 전체 | 자리 없음 — 시험이 전부 훑는다 | — | — | — | 옛 포트가 조용히 돌아온다 |

**census 네 벌**(저장소 루트, ΔV1 시제품 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). A 는 검색 93 · 운반 후보 64 · 목록 48 · 제외 16(ΔV1 이 술어에 `onRetiring` 을 더했다), B 는 검색 78 · 운반 후보 47 · 목록 41 · 제외 6, C 는 검색 47 · 운반 후보 43 · 제외 0, D(ΔV1 — 채널을 닫는 자리)는 검색 55 · 운반 후보 45 · 목록 41 · 제외 4 다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs; G="-g '!*.test.*' -g '!*.testfixture.*'"
F=app/src/agent/features; R=$F/sessions/session-runtime.ts; V=$F/sessions/supervisor.ts; H=$F/sessions/acp-channel.ts; B=app/src/agent/app/agent-host/bootstrap.ts
C=app/src/agent/adapters/common; K=app/src/agent/adapters/claude; O=app/src/agent/adapters/opencode/v1
# A — 처리기 쪽: 연결 · 내리기 · 중단 · 실패 · 앱 종료
node $T --search "rg -n 'connectAcpChannel|\bretiring\b|\bonRetiring\b|\bobserverFailed\b|\bendedFrame\b|\bfailure !=|\bfailure =|PromptUnsent|promptRejected|acpClassifiedError|\bendAborted\b|\bdelivered\b|\bretired\b|\bretire\b|\bdelegateOf\b|\bdiscarded\b|closeAllLeaseRuntimes|closeIdleRuntimes|\bcloseAll\b|\bstopRuntimes\b|\bchannelHandlers\b|\bfinishChannel\b|deps\.shutdown\b|acpPromptRequest' $F app/src/agent/app app/src/node/app $G" \
  --sites $R:609,$R:833,$R:841,$R:859,$R:885-886,$R:893,$R:918,$R:929,$R:961-962,$R:1014-1015,$R:1021,$R:1052,$R:1076,$R:1086-1088,$R:1123,$R:1127-1131,$R:1144,$R:1167-1168,$R:1203-1204,$R:1210,$R:1229,$R:1247-1250,$R:1261,$R:1404,$V:266-268,$V:275,$V:295,$H:110,app/src/node/app/native-settings-lifecycle.ts:13,$F/chat/turn-coordinator.ts:635,$B:280,$B:838,$B:874-879 \
  --excluded $R:260,$R:383-387,$R:405,$R:1147,$R:1257,$V:59,app/src/node/app/host-runtime.ts:106,app/src/agent/app/composer-catalog-error.ts:17,app/src/agent/app/handlers/composer-catalog.ts:43,$F/chat/turn-coordinator.ts:446-453,app/src/agent/app/chat-turn/discard.ts:35-38
# B — 어댑터 쪽: 출력 · 거부 · 묻기 · 세션 id · 묶음
node $T --search "rg -n 'createAcpAgentOutput|acpAgentApp|routedNotification|acpPromptUnsentError|withClassifiedError|acpUserRequester|sendProviderValues|routeSessionId|ACP_PRELUDE_META|nextGroup|\broute\b|OO_CANCEL_RESULT|OO_DELIVERED' app/src/agent/adapters $H $G" \
  --sites $O/adapter.ts:331,$O/adapter.ts:347,$O/channel.ts:136,$O/channel.ts:265,$O/channel.ts:566-569,$O/channel.ts:614,$O/channel.ts:626,$O/channel.ts:639,$O/channel.ts:737,$O/channel.ts:897,$K/adapter.ts:565,$K/adapter.ts:631-635,$K/adapter.ts:1001-1003,$K/adapter.ts:1116,$K/adapter.ts:1126,$K/adapter.ts:1176,$K/adapter.ts:1232,$K/adapter.ts:1276,$K/mock.ts:58-61,$K/mock.ts:93,$C/acp-background-facts.ts:24,$C/acp-prompt.ts:74,$C/acp-prompt.ts:171,$C/acp-prompt.ts:190-196,$C/acp-prompt.ts:217,$C/acp-prompt.ts:240,$C/acp-prompt.ts:251,$C/acp-prompt.ts:271,$C/acp-agent-app.ts:108,$C/acp-agent-app.ts:123,$C/acp-agent-app.ts:132,$C/acp-agent-app.ts:229,$C/acp-agent-app.ts:236,$C/acp-agent-app.ts:256,$H:99,$H:111 \
  --excluded $O/channel.ts:91,$C/acp-prompt.ts:28,$C/acp-extensions.ts:71,$C/acp-extensions.ts:79,$C/acp-background-facts.ts:21,$C/acp-agent-app.ts:87
# C — 새 두 파일의 안쪽
node $T --search "rg -nH '\bheld\b|\bopen\b|\bcancels\b|\banswering\b|aborted|\bhandlers\b|connection\b|\bform\b' $C/acp-agent-app.ts $H" \
  --sites $C/acp-agent-app.ts:89-146,$C/acp-agent-app.ts:199-269,$H:67-117
# D — 채널을 닫는 자리(ΔV1). §20 의 표가 이 목록을 시험 사례와 맞춘다
P=$F/sessions/runtime-pool.ts; N=app/src/agent/app/chat-turn
node $T --search "rg -n '\bteardownChannel\(|\bretire\(|\bcloseEntry\(|untime\??\.close\(|\blive\??\.close\(|\bspawned\.close\(|pool\.(close|closeAll|evictToCapacity)\(|\bdiscardRuntime\(|\bdiscardLease\(|\breleaseRuntime\(|\bcloseIdleRuntimes\(|\bcloseAllLeaseRuntimes\(|\benforceCap\(' $F app/src/agent/app app/src/node/app $G" \
  --sites $R:609,$R:616,$R:645-656,$R:748,$R:846-851,$R:861-865,$R:961,$R:1144,$R:1210,$R:1236,$R:1381,$V:263,$V:287-290,$V:295,$V:306-307,$V:317,$V:326,$V:340,$P:43,$P:51,$P:67,$P:75,$P:89,$B:379,$B:838,$B:874-875,$N/discard.ts:32,$N/send.ts:793,$N/send.ts:825,$N/runtime-entry.ts:60,$N/runtime-entry.ts:92,$N/post-turn.ts:203,$N/post-turn.ts:227 \
  --excluded $R:700-707,$R:799
```

- 술어는 식별자에서 시작한다. `.` 로 시작하는 일치는 `site_census.mjs` 가 주석으로 세어 빠진 자리를 알리지 않는다.

제외 사유: A — `runtime:260` 오류 이름 · `383-387 · 405` · `supervisor.ts:59` 초기값 · `1147` 마감 방식 셋을 고르는 줄(값은 `1167` 이 정한다) · `1257` 알림 자리의 타입 · `host-runtime.ts:106` 원래 기다리는 바깥 종료 · `composer-catalog*` · `discard.ts` 이름만 같은 다른 값 · `turn-coordinator.ts:446-453` 끝에 실린 실패(0364, 불변). B — 상수 선언 넷 · 기본 인자 둘. D — 띄우다 버리는 채널 넷(연결 전이라 받을 사실이 없다).

- **선언 경계**
  - 보낸 직후의 중단: prompt 바로 뒤에 온 중단은 그 입력이 이미 하네스에 넘어간 뒤일 수 있다. 그때는 진행 중인 일의 중단이다.
  - `close()` 와 `session/close` 의 답 사이에 온 값은 그 채널의 것으로 받는다.
  - 배달 전의 상태: 턴이 끝난 뒤의 판단(`endListenFrame` · 이어 보내기)은 보낸 쪽의 `running` 이 아직 배달 중이면 그 한 작업만큼 모를 수 있다.
  - 넘기기 전에 거둔 입력의 턴이 끝난 뒤, 그 채널이 닫으며 낸 것은 프레임과 함께 버린다. 기준과 같고 시험으로 잠그지 않았다.
  - SDK 스키마가 버리는 값은 §8 표가 전부다. 이름 없는 선택지를 낸 질문은 거절로 돌아간다.
  - 채널은 `session/new` · `list` · `resume` 을 받지 않는다(-32601). 새 대화의 첫 prompt · 중단 · 닫기는 세션 id 가 빈 문자열이다 — 채널이 세션 하나만 갖는다.
  - 내리는 중인 채널은 런타임마다 한 번에 하나다. 다음 채널이 그 끝을 기다린다.
  - (ΔV1) 종료는 감독자가 내준 런타임만 기다린다. 앱이 런타임을 만드는 자리는 `chat-turn/runtime-entry.ts:57` 하나이고 감독자를 지난다.
  - (ΔV1) 다 내려간 채널을 감독자가 놓는 줄(`supervisor.ts:268`)은 잠그지 않았다. 지우면 끝난 약속이 메모리에 쌓일 뿐, VP-07 · VP-18 이 그대로 green 이다.
  - ACP 밖에 남는 것은 D-090 이 전부다. 콜백 셋은 연결의 차례와 무관하게 닿는다.
  - 기존 조건의 변이: 이전부터 있던 옛 입력 길 · `endListenFrame` · Claude 승인 옵션의 조건은 이 handoff 의 게이트에 넣지 않았다.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `agent/adapters/common/acp-agent-app.ts`(새) · `acp-extensions.ts` · `acp-port.ts` · `acp-oo-meta.ts` · `acp-sdk.ts` | 채널의 agent 앱 · 확장 · 거부의 분류 | D-078 · D-079 · D-081 · D-084. 포트 인터페이스 둘 삭제 | SDK `client()` 를 붙인 단위 시험(VP-15) |
| `agent/adapters/common/{acp-background-facts,acp-config,acp-lifecycle,acp-prompt,acp-requests,turn}.ts` | 공용 모듈 | 출력이 `AcpAgentOutput` · 묶음 표시(D-083) · 이미 취소된 요청(D-086) · `TurnRequest.acpClient` 삭제 | 공용 시험 도구 |
| `agent/adapters/claude/{adapter,mock}.ts` · `opencode/v1/{adapter,channel}.ts` | 어댑터 셋 | `agent` 를 돌려준다. 중단은 `cancel` 처리 안으로 간다. OpenCode 는 `route` 하나로 세션 id 를 바꾼다 | IT-02 · IT-03 |
| `agent/features/sessions/acp-channel.ts`(새) · `acp-session-state.ts` · `acp-shadow.ts`(삭제) | 처리기의 client 앱 · 상태 | 요청 함수와 받는 함수. 상태는 갱신을 다시 넘기지 않는다 | VP-16 |
| `agent/features/sessions/{session-runtime,runtime-pool,supervisor}.ts` | 채널의 수명 | 채널 하나의 상태를 `Channel` 로 모으고, 내리는 채널과 새 채널을 나눈다. `retired()`<br>(ΔV1) 내려가기 시작하면 감독자에 알리고 감독자가 붙든다. 풀과 감독자의 닫기는 기준처럼 동기로 되돌린다 | ST-01~ST-05 |
| `agent/features/chat/turn-coordinator.ts` | 오류의 분류 | 거부에 실린 분류를 먼저 쓴다 | ST-04 |
| `agent/app/agent-host/bootstrap.ts` · `node/app/native-settings-lifecycle.ts` | 앱 종료 | 정지를 기다린다. (ΔV1) 둘을 닫은 뒤 감독자의 `retired()` 하나를 기다린다 | ST-05 |
| `node/adapters/common/types.ts` · `node/contracts/ports.ts` | 채널 타입 | §3-1. `GovernedLiveTurn.interrupt` 는 런타임의 것으로 남는다. (ΔV1) `ManagedRuntime` 의 `retired?` 대신 `onRetiring?` | typecheck · AT-02 |
| `scripts/ui-thread-rules.mjs` | 시험 자리 | `ALLOWED.n.policy` 에 `scripts/policy/acp-sdk-connect.test.ts` 등록 | VP-14 |

- 참조 구현: [`prototype.patch`](prototype.patch) — 생산 26 파일(새 2 · 삭제 1 · 바뀜 23), 실기 도구 둘, 새 UT 둘, 비보호 시험 이전 54, 문서 초안. 설계 커밋의 트리에 그대로 붙고 V1 의 좌표는 그 결과다. 보호 사본은 들어 있지 않다 — `tests/` 에서 복사한다.
- ΔV1 의 참조 구현: [`prototype-dv1.patch`](prototype-dv1.patch) — r1 위의 생산 5 파일(+35 / −22 줄)과 감독자 UT 한 사례. `prototype.patch` 의 같은 자리에는 D1 이 그대로 있으니 다시 붙이지 않는다.
- 규범은 §3-1 과 AC 다. 코드 모양은 구현자가 고를 수 있지만 핵심 자리의 파일 · 변이의 `old` 문자열은 `gate.json` 이 부른다.

### 비보호 시험 이전 — 구현자 몫

| 자리 | 파일 수 | 하는 일 |
|---|---:|---|
| `agent/adapters/claude/` · `opencode/v1/` | 14 · 10 | 흉내 client 를 공용 시험 도구의 `connectAcp` 로. 갱신은 `settled()` 뒤에 본다 |
| `agent/adapters/common/` | 4 + 표본 2 | 〃 · 흉내 client 가 던지는 칸은 지운다(아래 표) |
| `agent/app/` · `agent/features/sessions/` | 12 + 표본 2 · 7 + 삭제 1 | 흉내 채널을 `fakeAcpAgent` 로. 채널 종료는 `runtime.retired()` 뒤에 본다 |
| `scripts/e2e/` | 1 + 표본 1 | 골든 하네스와 실제 CLI 선택 시험이 `connectAcp` 로 듣는다 |

- 합 54 = 시험 48 + 표본 5 + 삭제 1(`acp-shadow.test.ts`). `prototype.patch` 가 모두 옮겨 두었다.

| 옛 관측 | 옮긴 관측 |
|---|---|
| `acpClient.update` · `extension` 기록 | 연결로 받은 `session/update` 기록 |
| `live.acp.prompt()` · `live.interrupt()` | SDK client 의 `session/prompt` · `session/cancel` + `cancel_result` |
| 오류 클래스 · 원인 | 코드 · 메시지 · `com.orcinus-orca/error` |
| 부른 직후의 상태 | `settled()` · `retired()` 뒤의 상태 |
| 흉내 client 가 던져도 이어진다(`acp-lifecycle.stages` · `acp-lifecycle` · `acp-background-facts` · `acp-session-state`) | ST-01 "받는 쪽이 던져도…" 하나. 어댑터가 client 를 직접 부르지 않는다 |
| 그림자 기록기의 로그 | 없음 — 기능이 없다(D-087) |
| client 가 없거나 메서드가 없는 요청 | 요청 메서드를 모르는 client(-32601)의 거부 |

- 기대를 바꿀 수 있는 이유는 셋이다: 관측하는 자리가 연결로 바뀌었다 · 배달이 뒤로 갔다 · §8-B. 그 밖의 기대가 바뀌면 회귀로 보고 멈춘다.
- 시험을 지울 때는 그 단언이 어느 시험에 있는지 구현 보고에 적는다.

### 실기 도구 — 게이트와 CI 가 돌리지 않는다

| 도구(`app/scripts/`) | 옛 값 → 새 값 | 시제품에서 |
|---|---|---|
| `smoke-native-plugin-skills.mjs` | `acpClient` 기록 → `connectAcp` 로 받은 갱신 | 기준에서도 없는 모듈을 불러 시작하지 못한다(0365 D6). 부르는 자리만 옮겼다 |
| `smoke-opencode-retention.mjs` | 〃 | 〃(0365 D9). 경로를 고친 사본으로 돌리면 두 트리 모두 `return-after-expiry` 에서 멈춘다(exit 1) |

- 이 이름을 부르는 도구는 이 둘이 전부다(§8 전수 조사). 구현자는 돌린 것과 돌리지 못한 것을 구현 보고에 나눠 적는다.

### 문서(D-010 · D-035 · D-091)

| 문서 | 고칠 것 |
|---|---|
| `docs/decisions/030-acp-sdk-connect.md`(새) | 문제 → 결정 → 포기한 것 → invariant. 채널마다 연결 하나 · 내리기 · 중단 · 오류 · 남긴 직접 길 |
| `docs/decisions/{015,017,018,019,023,026,027,028}-*.md` | 상태 줄과 ADR-030 링크만. 본문은 그대로다 |
| `docs/decisions/README.md` · `docs/INDEX.md` | 030 행 · 017 과 026 행의 요약 · 라우팅 행 |
| `docs/arch/backend/provider-runtime.md` | §21 을 연결 · 배달 · 내리기 · 중단 · 오류로 바꾼다. 절 번호는 그대로다. 승인 요청 문단 |
| `docs/arch/backend/{adapters,background-tasks,runtime-ipc}.md` · `docs/TRD.md` | `acpClient` · `acp.prompt` · 승인 콜백 → 연결 |
| `docs/GLOSSARY.md` · `app/AGENTS.md` · `app/src/AGENTS.md` | 에이전트 포트의 정의 · SDK 의 쓰임 · 네이밍 문장 |

- 문장은 구현자가 쓰고 시험은 이름 · 링크 · 표의 행만 본다.

### 테스트 가능성

- 별도 순수 파일: `acp-agent-app.ts` · `acp-channel.ts` 는 electron · DB 를 import 하지 않는다. 각각 SDK 의 반대쪽 앱을 붙여 시험한다.
- 순서 관측: 공용 시험 도구가 채널이 낸 원문과 client 가 받은 값을 두 열로 적고 비교한다. 채널 내리기와 앱 종료는 채널의 닫기 답을 붙잡아 본다.
- 구현 순서 권장: `prototype.patch` 의 생산 코드 → 새 보호 사본(T1) → 앞 계약 사본(T2) → 비보호 시험 · 문서(T3).

## 12. End-to-end 영향

### producer → consumer

```text
어댑터 → SDK 연결 → 처리기(세션 이벤트) → 조정자 → 송신기 → DB · 창      # 처리기 뒤는 0364 그대로
```

- producer 기준: ACP 갱신과 `_meta`. SDK 가 스키마로 검사하므로 내는 값은 JSON 이고 스키마에 맞아야 한다(§8 표).
- consumer 파생 규칙: 바뀌지 않는다. 처리기는 받은 차례로 적용한다.
- 합성값이 정본을 우회하는가: 아니오. 흉내의 승인도 같은 연결로 온다.

### 부팅/등록/초기화 변경 시 기존 소비처

- 부팅은 바꾸지 않는다. 앱 종료에서 `NativeSettingsLifecycle.shutdown` 과 감독자의 `retired()` 가 Promise 를 돌려준다. 감독자의 닫기 둘(`closeIdleRuntimes` · `closeAllLeaseRuntimes`)은 기준처럼 동기다(ΔV1).
- 소비처는 `bootstrap.ts` 하나이고, 설치 준비(`:838`)는 지금처럼 기다리지 않는다 — 그 채널은 뒤의 종료가 기다린다(ΔV1).
- 셸의 호스트 종료 상한(`HOST_SHUTDOWN_TIMEOUT_MS`)은 그대로다. 닫기의 답은 하네스 종료를 기다리지 않는다. 기다리는 범위를 넓혀도 상한은 같다(ΔV1 · §20).

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 채널을 띄운 자리에서 연결하고 `run()` 을 한 번 부른다. 앞 채널이 내려가는 중이면 먼저 그 끝을 기다린다.
- 취소/중단: §5 표. 중단은 진행 중인 시도의 신호를 끊고, 채널이 있으면 `session/cancel` 을 보낸다.
- 종료/quit/crash: 채널이 스스로 끝나도 같은 길(`retire`)로 내려간다. 감독자에 알리는 자리도 그 하나다(ΔV1). 호스트가 죽으면 연결도 함께 없어진다. 저장 쪽의 정리는 바꾸지 않는다.
- retry/timeout/partial failure: 넘기지 못한 입력은 분류의 `retryable` 로 정해진다. 새로 둔 시간 제한은 없다 — 닫기와 `delivered` 의 답은 같은 프로세스의 처리기가 바로 낸다.
- cleanup/rollback: 띄우다 만 채널도 `retire` 로 내린다. 연결을 끊으면 답하지 않은 승인의 신호가 풀린다.
- **다중 저장소 쓰기**: 새 조합 없음. 채널이 닫으며 낸 사실은 지금처럼 저장 스트림 하나로 간다.

## 14. 성능 / 상한 / 최적화

- 메시지 하나가 이벤트 루프 작업 하나다. 시제품에서 갱신 하나에 약 19 µs, 채널의 첫 배달까지 약 10 ms 다.
- 상한: 초기화 전에 모으는 줄은 `initialize` 한 번 동안만 쌓인다. 새 IPC 0.
- 값은 스키마 검사로 한 번 복제된다. 큰 도구 출력의 상한은 어댑터가 지금처럼 정한다.

## 15. 외부 구현 포트 / 문서 계약

- 외부 구현자: 없음. `LiveTurn` 구현은 저장소 안의 셋(Claude · OpenCode · 흉내)이다.
- 라이브러리 API: SDK `agent()` · `client()` · `connect` · `onRequest` · `onNotification` · `onConnect` · `initialized` 를 새로 쓴다. 버전은 2.15.0 고정이다. 의미는 §8 의 SDK 행이 근거이고, 배달 차례 · 오류 · 초기화는 보호 시험이 실제 SDK 로 잠근다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 포트는 SDK 타입을 쓰는 함수 묶음이고 그림자 기록기가 받는다 | ADR-017 | D-078 · D-087 | 대체 — 상태 줄이 ADR-030 을 가리킨다 |
| SDK 앱 · 연결은 H5 가 붙인다 | ADR-026 결정 7 | D-078 | 이행 |
| 모르는 요청 · 닫힌 연결은 거부다 | ADR-023 | D-086 | 유지 |
| 넘기는 판정과 보내기 사이에 await 가 없다 | 0353 D-003 | D-079 | 유지 |
| 채널을 내릴 때 하던 응답의 끝이 종료보다 먼저다 | 0360 D-008 | D-080 | 유지 — 방법이 바뀐다 |
| ACP SDK 는 프록시로만 import 한다 | 0358 · `acp-sdk-proxy.test.ts` | §9 | 유지 |
| 의존은 아래로만, feature 끼리는 import 하지 않는다 | `app/src/AGENTS.md` 레이어 DAG | `acp-channel.ts` 가 `adapters/common` 의 SDK 프록시를 부른다 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 이 커밋부터 구현까지 앞 보호 시험 170 사례가 red 다 | 다음 차례가 같은 브랜치의 0366 구현이다(0362~0365 선례). typecheck · eslint 는 통과한다 |
| (ΔV1) 이 커밋부터 r2 까지 PR CI 가 ST-05 의 새 사례 8 로 red 다 | 사본은 이미 트리에 있어 원본과 함께 바꿔야 훅을 지난다(0364 ΔV1 선례). 다음 차례가 같은 브랜치의 r2 다. typecheck · eslint 는 통과한다 |
| SDK 가 experimental 이다 | 버전 고정. 배달 · 오류 · 초기화의 의미를 보호 시험이 실제 SDK 로 잠가 올릴 때 드러난다 |
| 스키마 검사가 값을 조용히 버린다 | §8 표의 전수 조사 · IT-01 · 새 어댑터 시험의 원문 대조 |
| 비보호 시험 54 파일이 이전 중에 기대를 잃는다 | §11 의 "바꿀 수 있는 이유 셋" · VP-17 · VP-18 · 핵심 자리 열하나 |
| 실기 도구를 게이트가 돌리지 않는다 | 이름은 AT-02 가 막고, 실행 여부는 구현 보고에 적는다 |
| 시제품 좌표와 구현 좌표가 다르다 | 핵심 자리 범위는 시제품 기준 — 검증자가 좌표를 고칠 수 있다(0359~0365 선례) |

- 되돌리기 어려운 결정: 없음 — DB 형식 · 창 계약을 바꾸지 않는다. 새 확장 이름 둘과 `_meta` 키 하나는 프로세스 안에서만 오가고 저장되지 않는다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 `app/src` 26 — 새 2 · 삭제 1 · 바뀜 23(+1,288 / −952 줄). 큰 것은 `session-runtime.ts` 다.
- 스크립트: `ui-thread-rules.mjs` · 실기 도구 2.
- 비보호 시험 · 표본: 이전 54 + 새 UT 2.
- 문서: ADR 새 1 · 상태 줄 8 · 목록 2 · 현재 상태 문서 6 · `AGENTS.md` 2.
- 보호 사본: `gate.json protectedTests` 49(새 8 + S-12 41) + CLI S-12 8.
- ΔV1(r2): 생산 5(`session-runtime` · `supervisor` · `runtime-pool` · `bootstrap` · `ports`) · UT 1(`supervisor.test.ts`). 보호 사본 하나는 설계 커밋이 원본과 함께 바꿨다.
- ΔV1 은 문서를 바꾸지 않는다. 종료를 말하는 세 문장(`docs/decisions/030-acp-sdk-connect.md:19` · `docs/arch/backend/runtime-ipc.md:58` · `docs/arch/backend/provider-runtime.md:604`)은 이미 "모든 채널이 다 내려간 뒤" 라서 D-093 과 맞는다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 연결 | VP-03~VP-05 3.4 s · VP-06 2.4 s · VP-07 3.7 s · VP-08~VP-10 4.7 s · VP-15 · VP-16 1.9 s = 16.1 s | 핵심 자리 11 은 이번 라운드에 바뀐 항이 0 이다 · 등록 변이 20(M1~M15 · M18 · M19 · M22~M24) = 35.3 s · 깨끗한 oracle 13.9 s | 68 s | 330 s |
| T2 — 앞 계약 | VP-02 1.5 s · VP-11 5.7 s · VP-12 4.6 s = 11.8 s | M20 · M21 2 = 3.6 s · 깨끗한 oracle 2.7 s | 18 s | 70 s |
| T3 — 회귀 | VP-01 3.6 s · VP-13 11.1 s · VP-14 3.5 s · VP-17 12.1 s · VP-18 9.4 s · VP-19 0.8 s = 40.5 s | — | 40 s | 140 s |
| 전체 | 〃 | 등록 변이 22 · 직전 verify 의 red 23(32 s — 작업별 실행에는 없다) | **167 s** | **540 s**(상한 600 s) |

- 측정 방법: ΔV1 시제품에서 작업 셋을 차례로, 전체를 한 번 돌렸다 — 넷 다 PASS, 변이 45/45 red, 찾은 것 0. V1 의 값(137 · 22 · 49 s, 합 208 s)은 `f8f7497e` 의 이 표에 있다.
- SKIP 셋은 예상한 것이다 — 직전 verify 의 M15~M17 은 원문이 없어졌다. M15 는 새 원문으로, M16 · M17 은 M22~M24 로 다시 잠갔다(§20).
- 사용자 PC: r1 게이트가 296 s 였고, 같은 게이트를 verify 1 이 이 PC 에서 163 s 에 돌렸다 — 1.8배다. 같은 비율이면 ΔV1 은 약 300 s 다. 작업 예산은 그대로다.
- 넘칠 때 줄일 순서: VP-13 을 문서 시험과 창 시험으로 나눈다 → M15 · M18 · M22~M24(한 번에 3 s)의 oracle 을 나눈다. 시험을 빼지 않는다.
- C10 의 항 변이 넷과 C5 의 둘은 한 줄에서 나온다. C2 의 `883` · C11 바깥 줄은 바뀌지 않아 항 변이가 없다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.
- `acp-prompt.ts:190-196` 은 핵심 자리로 두지 않았다. 그 줄의 항 변이 하나가 끝나지 않는 반복이 되어 변이 제한 300 s 를 쓴다. 같은 규칙은 M20 · M21 이 본다.

### 19-S. 앞 handoff 보호 원본 S-12(D-020)

원본과 사본을 같은 내용으로 함께 고쳤다. 손으로 만든 포트로 채널을 부르거나 흉내 채널을 만들던 것이 이유이고, 단언이 지키는 계약은 그대로다. 파일마다 0366 S-12 사유를 주석으로 적었다.

사본의 앞 경로는 `app/src/agent/` 를 뺀다.

| 원본(`docs/handoff/…/tests/`) → 사본 | 바뀐 것 | 기준 트리 red |
|---|---|---|
| 0343 `adapter.sdk-hooks` · 0347 `claude-acp-signals.recorded` · 0355 `claude-acp-requests` · 0356 `claude-acp-background` · 0357 `claude-acp-cancel` · 0362 `claude-acp-fact-carrier` · 0363 `claude-adapter.background-facts` · 0364 `adapter.acp-run` → `adapters/claude/` | `acpClient` · `live.interrupt()` → `connectAcp` 의 요청과 갱신. 승인 게이트는 늘 있다(D-086) | 1/8 · 0/8 · 5/5 · 3/3 · 4/4 · 4/4 · 2/2 · 12/12 |
| 0364 `mock.acp` → `adapters/claude/` | 흉내도 연결로 묻는다 — 승인 대기가 보이고 답이 없으면 거절이다 | 19/19 |
| 0348 `opencode-acp-signals.recorded` · 0351 `opencode-channel.acp-content` · 0352 `opencode-channel.{acp-config,acp-config-defaults}` · 0355 `opencode-acp-requests` · 0356 `opencode-acp-background` · 0357 `opencode-acp-cancel` · 0362 `opencode-acp-fact-carrier` → `adapters/opencode/v1/` | 〃(첫 줄). 받지 않는 요청은 메서드가 없는 것이 아니라 -32601 이다 | 0/6 · 1/1 · 1/1 · 1/1 · 4/4 · 1/1 · 1/1 · 8/8 |
| 0363 `opencode-{adapter,channel}.background-facts` · 0364 `channel.acp-run` → `adapters/opencode/v1/` | 세션 id 를 바꾸는 자리가 채널의 출력이다 · 닫힌 뒤의 신호는 갱신도 사실도 내지 않는다 | 1/1 · 4/4 · 13/13 |
| 0347 `acp-lifecycle.stages` · 0351 `acp-content.recorded` · 0356 `acp-lifecycle.background` · 0362 `acp-lifecycle.failure` → `adapters/common/` | 수명 기계 출력의 타입을 그 인자에서 얻는다. client 가 던지는 칸 하나를 지웠다 — ST-01 이 본다 | 0/11 · 1/11 · 0/4 · 0/6 |
| 0353 `acp-prompt.contract` → `adapters/common/` | 묶는 기준이 표시다(D-083) | 1/11 |
| 0353 `{claude,opencode}-acp-prompt` → `app/chat-turn/` · 0350 `post-turn.port-hold` → `app/chat-turn/` | 연결로 잇는다. 오류는 클래스가 아니라 분류로 본다(D-084) | 0/1 · 1/4 · 3/3 |
| 0347 `session-runtime.acp-port` · 0350 `session-runtime.{acp-state,port-state}` · 0351 `session-runtime.acp-scope` · 0352 `session-runtime.{acp-config,acp-config-defaults}` · 0353 `session-runtime.acp-prompt` · 0354 `session-runtime.acp-insertion` · 0355 `session-runtime.acp-requests` · 0357 `session-runtime.acp-cancel` · 0363 `session-runtime.background-facts` · 0364 `session-runtime.frames` → `features/sessions/` | 흉내 채널이 `fakeAcpAgent` 다. 배달과 내리기를 기다린 뒤 단언한다. 받은 것은 주입한 client 가 아니라 턴의 이벤트로 본다. 그림자 기록기 칸은 없다 | 2/2 · 2/2 · 11/11 · 4/4 · 4/4 · 3/3 · 12/12 · 7/7 · 8/8 · 4/4 · 3/3 · 19/19 |
| 0356 `session-state.background` → `features/sessions/acp-session-state.background` | 안쪽 client 인자가 없다 | 0/1 |
| CLI(`scripts/e2e/`, 게이트 밖): 0339 `managed-mcp` · 0347 `claude-acp-port` · 0348 `opencode-acp-port` · 0351 `{claude,opencode}-acp-content` · 0352 `claude-acp-config` · 0356 `claude-acp-background` · 0357 `claude-acp-cancel` | 〃(첫 줄) | 시제품에서 실제 CLI 로 green |

- 합: vitest 시험 41 파일 237 사례 — 기준 트리 red 170 · green 67.
- 본 트리에서 원본과 사본 49/49 같음 · `tsc` node · test 0 · 사본 eslint 0 을 봤다.

### gate.json

[`gate.json`](gate.json) 이 정본이다 — `base` `46219831c6c6650bcbf28c287a618fbb8d9bc630` · 보호 49 · pair 19 · 핵심 자리 11 · 등록 변이 22(ΔV1 — M16 · M17 을 빼고 M22~M24) · 동치 0 · 작업 3. 핵심 자리의 C6~C8 은 줄만 4 씩 밀렸다.

- VP-03~VP-06 은 한 파일을 `-t ST-0N` 으로 나눠 돈다. VP-08 은 공용 시험 도구를 `tests` 에 적고 `command` 에서 뺀다 — 보호 시험이 어느 pair 에 드는지 보는 검사가 `tests` 를 읽는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run` · `node --test` · 순수 Node 검사기만 쓴다. 골든은 메모리 질의 흉내이고 실제 SQLite 를 열지 않는다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI 는 GitHub Actions.
- 실제 CLI(S-12 여덟): Claude 다섯은 CI 가 돈다. OpenCode 셋은 실행 파일이 없는 CI 에서 건너뛴다 — 구현자와 검증자는 `opencode` 를 `PATH` 에 두고 `vitest run scripts/e2e/{managed-mcp,opencode-acp-port,opencode-acp-content}.cli` 로 돌린다.
- 시제품은 `opencode-ai@1.18.27` 에서 셋 다, Claude 는 묶인 CLI 에서 다섯 다 green 이다. root 에서는 Claude CLI 가 권한 생략을 거부하므로 일반 사용자로 돌린다.
- 사람 실기: 없음.

## 20. ΔV1 — verify 1 RETURN_TO_PLAN 정정(설계 턴, 2026-12-24)

판정: verify 1 의 D1 을 받아들인다. 앱 종료가 기다리는 것을 "그때 풀 · 체인에 있는 런타임" 에서 "아직 내려가는 채널 전부" 로 넓힌다(D-093). 결함은 r1 과 `prototype.patch` 에 똑같이 있고 r2 가 고친다.

| verify 1 의 요청 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| 1 — ST-05 · AC7 에 먼저 닫기 시작한 채널 | 채택 | AC7 · ST-05 사례 아홉 | r1 에서 8 red, 시제품에서 11/11 green |
| 2 — 어느 길로 닫혔든 종료가 기다린다 | 채택 | D-093 · 감독자의 `retired()` | verify 1 의 재현 시험(감독자를 거치게 고침) 3회: 시제품 12/12, r1 은 매번 2 red |
| 3 — 닫는 자리를 census 에 넣고 변이로 잠근다 | 채택 | census D · 아래 표 · M22~M24 | 닫는 자리 41 줄이 모두 `retire`(`runtime:1220`)로 모인다. 거기 한 곳에서 감독자에 알리고(`:1250`) 그 줄을 변이로 잠근다 |

### 방법 고르기

| 방법 | 판정 | 이유 |
|---|---|---|
| (가) 닫는 자리마다 감독자의 닫기 함수를 부른다 | 버림 | 여섯 자리가 지켜야 하고 `close()` 를 바로 부르는 자리는 빠진다. 이 방법의 시제품에서 그런 사례("보내기 전에 그만둔 턴")가 red 였다 |
| (나) 감독자가 런타임을 적어 두고 `closed` 가 되면 뺀다 | 버림 | 채널만 내리는 길은 `closed` 가 되지 않고, 닫히지 않은 런타임이 있으면 종료가 셸의 상한 3 s 까지 멈춘다(읽기) |
| (다) 채널이 내려가기 시작할 때 런타임이 감독자에 알린다 | **채택** | 알리는 자리가 하나라 길이 늘어도 빠지지 않는다. r1 이 풀 · 감독자 · 조립에 더한 모으기 셋이 없어지고 풀은 기준과 같아진다 |

### 같은 형태의 전수 조사

닫는 자리(census D)와 시험 사례를 하나씩 맞췄다.

| 닫는 자리 | 언제 | ST-05 사례 |
|---|---|---|
| `runtime-pool.ts:75` ← `bootstrap.ts:838` · `:875` | 설치 준비 · 앱 종료 | 업데이트 설치 준비 · V1 의 두 사례 |
| `runtime-pool.ts:51` ← `supervisor.ts:307` | 쉬는 세션의 전체 중단 · 삭제 | 쉬는 세션의 전체 중단 |
| `runtime-pool.ts:67` ← `supervisor.ts:340` · `:43` | 쉬는 채널 수의 상한 · 교체 | 쉬는 채널 수의 상한 · 같은 세션의 다른 런타임으로 교체 |
| `supervisor.ts:290` | 보관하지 않는 반납 | 보관하지 않는 반납 |
| `supervisor.ts:317` · `:326` | 도는 세션의 전체 중단 · 앱 종료 | 도는 세션의 전체 중단 · V1 의 두 사례 |
| `send.ts:825` · `runtime-entry.ts:60` | 보내기 전에 그만둔 턴 · 체인을 잡지 못한 턴 | 보내기 전에 그만둔 턴 |
| `runtime-entry.ts:92` · `post-turn.ts:203 · 227` · 런타임 안의 `teardownChannel` | 채널만 내리기 | 런타임은 두고 채널만 내리기 |
| `runtime:1144` · `:609` · `:961` | 스스로 끝남 · 멈춘 채널 버리기 · 한 턴짜리 채널 | 스스로 끝난 채널의 전체 중단(`:1144`) |

- 런타임을 만드는 생산 자리는 하나다(`runtime-entry.ts:57`). 실기 도구 `scripts/smoke-context-usage-sdk.mjs:221` 은 앱 종료를 지나지 않는다.
- 멈춤 표시만 하는 셋(`send.ts:552` · `turn-coordinator.ts:397` · `chat/abort.ts:15`)은 채널을 내리지 않는다. 그 채널은 나중에 위의 길로 내려간다.

기준에서 닫는 호출 안에 끝나던 다른 일도 봤다 — 고칠 것은 없다.

| 뒤로 간 일 | 소비처 | 판정 |
|---|---|---|
| 연결 종료(`terminated`) | `shared/background-task.ts:305`(`retiredGenerations`) · 저장 | 옛 세대의 것은 새 채널의 상태를 바꾸지 않는다. 저장은 D-093 이 지킨다 |
| 예약 목록 비우기 | `turn-request.ts:128` | 같은 런타임의 새 채널은 앞 채널이 다 내려간 뒤에 뜬다(D-080). 다른 런타임이면 내리기가 최대 0.44 ms 이고(흉내 채널 150회), 새 채널의 예약은 하네스가 뜬 뒤에 온다(추론) |
| `onChannelRetired` | 생산 소비처 0 | 무관 |
| 프레임의 끝 | 턴이 프레임을 읽으며 기다린다 | 무관(D-080) |

- 기다림의 상한은 r1 과 같다. 어댑터는 `session/close` 에 바로 답하고(`agent-app:240-243`), 연결이 끊겨도 닫기는 풀린다(`acp-channel:115-118`). 그래도 풀리지 않으면 셸이 3 s 뒤 끊는다(`host-supervisor.ts:12`).
- 심은 고장: M22(알리지 않음) · M23(붙들지 않음) · M24(하나만 기다림) · M15 · M18(종료가 기다리지 않음)이 모두 red 다. 새 줄에는 조건이 없어 항 변이가 0 이므로 핵심 자리를 두지 않고 등록 변이로 잠갔다.
- 회귀: 시제품의 전체 vitest 는 실패 0 이다(1,415 파일 · 14,907 통과 · 10 건너뜀 — 실제 CLI 통합 13 파일 제외). 그중 OpenCode 셋은 `1.18.27` 로 따로 돌려 6/6 green 이다. Claude 열은 시제품에서 돌리지 않았다 — r2 의 CI 가 돈다.

### r2 로 넘기는 것

- 구현자 r2: 생산 5 파일과 감독자 UT 한 사례 — 참조는 [`prototype-dv1.patch`](prototype-dv1.patch), 규범은 D-093 과 AC7 이다. 보호 사본은 이 커밋이 원본과 같게 바꿨다.
- 끝내는 조건: 전체 게이트(`--label r2`) PASS · `npm run lint && npm run typecheck` 0 · 구현 보고(r2) → `impl/IMPL_DONE`.
- 이 커밋부터 r2 까지 PR CI 의 vitest 는 ST-05 의 새 사례 8 로 red 다. typecheck 는 통과한다.
- patch 를 그대로 붙이면 핵심 자리의 줄이 맞는다. 줄이 달라졌으면 구현 보고에 적는다.
- `evidence/verify1-d1-probe.txt` 는 런타임을 직접 만들어 감독자를 지나지 않는다. ΔV1 뒤에 다시 쓰려면 `supervisor.acquireRuntime` 으로 받게 고친다 — 그대로 돌리면 시제품에서 4/6 이 red 다.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 새 사본은 공용 시험 도구 하나 — S-12 사본이 부른다).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 208 s · ΔV1 167 s)이고 `gate.mjs 0366 --dry-run`이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정한 것만 적었다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행 넷(OpenCode 입력 넘기기 · 복구 감싸개 · H5 · 실기 도구)을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.
- [x] ΔV1 — D-093 이 AC7 과 맞고 다른 결정과 부딪히지 않는다. 새 사례가 r1 에서 red 8 · 시제품 게이트 PASS(167 s) · census 미분류 0 · 원본과 사본 49/49 같음. verify 1 의 `[검증자 기입]` 표는 고치지 않았다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | `docs/handoff/0366-acp-sdk-connect/tests/` 의 새 보호 시험 7 파일(`acp-sdk-connect` · `session-runtime.connection` · `bootstrap.shutdown` · `acp-prompt-failure` · `acp-connection-values` · `claude-adapter.acp-connection` · `opencode-channel.acp-connection`)을 바이트 그대로 target 에 복사해 총 49/49 사본 일치를 확인했다. `prototype.patch` 를 그대로 적용해 생산 26 파일(새 `acp-agent-app.ts` · `acp-channel.ts`, 삭제 `acp-shadow.ts`, 수정 23) · `ui-thread-rules.mjs` · 실기 도구 2(`smoke-native-plugin-skills.mjs` · `smoke-opencode-retention.mjs`) · 새 UT 2 · 비보호 시험 이전 54(삭제 `acp-shadow.test.ts` 포함) · 문서(ADR-030 신규, 앞 ADR 8 상태/링크, `docs/decisions/README.md` · `docs/INDEX.md` · 현재 상태 문서 6 · `AGENTS.md` 2)를 반영했다. 삭제한 `acp-shadow.test.ts` 의 그림자 로그 단언은 D-087 로 기능 제거, 나머지 배달/순서 단언은 `session-runtime.connection.test.ts`(ST-01) 및 `acp-channel.test.ts` 가 맡는다. `eslint --fix` 가 건드린 범위 밖 11개 파일은 원복했다. |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** · 296s / 600s · 보호 시험 49/49 동일 · pair 19/19 통과 · 변이 44개(red 44 · green 0 · SKIP 0) · 찾은 것 0. 작업별: [`r1-t1.md`](evidence/gate/r1-t1.md)(189s/330s · 10/10 · 42/42 red) · [`r1-t2.md`](evidence/gate/r1-t2.md)(32s/70s · 3/3 · 2/2 red) · [`r1-t3.md`](evidence/gate/r1-t3.md)(75s/140s · 6/6). 보조 확인: `npm run typecheck`(node/web/test 0 오류) · `npm run lint`(0 오류, 기존 경고 20) · `check-test-budgets`(18 real-git suites ok) · `check-ui-thread`(OK) · `check-doc-inventory --check`(ok). 전체 CI(`ci.yml`)는 push 뒤 GitHub Actions 결과로 확인한다. |
| 설계 대비 차이 | 해당 없음 — `prototype.patch` 를 그대로 적용했다. |
| Product/UX 파생 검토 | Part I §5 상태표와 §8-B 변경 7행 그대로다. 새 사용자 대면 문자열 없음. 실패 경로(넘기지 못한 입력의 분류, 먼저 온 실패 유지, 관찰자 실패 뒤 버림)는 ST-04 · `acp-prompt-failure.test.ts` 로 잠겼고, 채널 없는 중단 뒤 입력과 복구한 OpenCode 세션 승인, 흉내 승인 대기는 §8-B 대로 동작한다. |
| 발견 | ① `npm ci` 는 `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts` 로 실행했다(게이트는 ABI 중립). ② 실기 도구 둘(`smoke-native-plugin-skills.mjs` · `smoke-opencode-retention.mjs`)은 plan §11 대로 부르는 자리만 옮겼고 기준 트리에서도 없는 모듈로 실행 불가라 미실행이다. ③ OpenCode CLI 3 파일(`managed-mcp` · `opencode-acp-port` · `opencode-acp-content`)은 이 환경에 `opencode` 실행 파일이 없어 미실행, Claude CLI 5 파일은 CI 에서 확인한다. ④ `eslint --fix` 가 범위 밖 11개 파일을 포맷 수정해 원복했다. |

## [구현자 기입] 구현 보고 (r2)

| 필드 | 내용 |
|---|---|
| 구현 보고 | ΔV1(D-093 · AC7 · plan §20)에 맞춰 [`prototype-dv1.patch`](prototype-dv1.patch) 를 그대로 적용했다. 변경 파일: `app/src/node/contracts/ports.ts`(`ManagedRuntime.retired?` → `onRetiring?`), `app/src/agent/features/sessions/session-runtime.ts`(`retire` 에서 `this.onRetiring?.(settled)` 호출 · `teardownChannel` 에서 `await this.retired()`), `app/src/agent/features/sessions/runtime-pool.ts`(`closeAll()` 동기화), `app/src/agent/features/sessions/supervisor.ts`(`acquireRuntime` 에서 `onRetiring` 등록 · `retiring` Set 관리 · `retired()` 추가 · `closeIdleRuntimes`/`closeAllLeaseRuntimes` 동기화), `app/src/agent/app/agent-host/bootstrap.ts`(`prepareInstall()` 의 `void` 제거 · `stopRuntimes()` 에서 `await supervisor?.retired()`), `app/src/agent/features/sessions/supervisor.test.ts`(재사용 런타임 포함 `supervisor.retired()` UT 1사례). 보호 시험 사본 [`bootstrap.shutdown.test.ts`](../../app/src/agent/app/agent-host/bootstrap.shutdown.test.ts) 는 ΔV1 설계 커밋에서 이미 반영되어 원본과 바이트 동일함을 확인했다. `eslint --fix` 가 건드린 범위 밖 11개 파일은 원복했다. |
| 게이트 결과 | [`evidence/gate/r2.md`](evidence/gate/r2.md) — **PASS** · 323s / 600s · 보호 시험 49/49 동일 · pair 19/19 통과 · 변이 48개(red 45 · green 0 · SKIP 3 — 예상한 `M15@verify1` · `M16@verify1` · `M17@verify1` `old 원문 없음`) · 찾은 것 0. 보조 확인: `npm run typecheck`(node/web/test 0 오류) · `npm run lint`(0 오류, 기존 경고 20) · `check-test-budgets`(18 real-git suites ok) · `check-ui-thread`(OK) · `check-doc-inventory --check`(ok, 9 items · 126 channels). 전체 CI(`ci.yml`)는 push 뒤 GitHub Actions 결과로 확인한다. |
| 설계 대비 차이 | 해당 없음 — `prototype-dv1.patch` 를 그대로 적용했다. 핵심 자리 줄 번호 변동 없음. |
| Product/UX 파생 검토 | Part I §5 상태표의 앱 종료 행(D-093)과 일치한다. 설치 준비·폐기·반납·용량 정리·교체·보내기 전 중단 등 종료 전에 먼저 내려가기 시작한 채널도 `SessionRuntime.retire` → 감독자 `retiring` Set → `supervisor.retired()` 경로로 모두 기다린 뒤 저장을 비운다. 새 사용자 대면 문자열 없음. |
| 발견 | ① `npm ci` 는 `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts` 로 실행했다. ② `eslint --fix` 가 범위 밖 11개 테스트/픽스처 파일을 포맷 수정해 원복했다. ③ `supervisor.test.ts` 는 기존 단위 시험 풀(`src/agent/features/sessions/`)과 시간 예산·격리 규칙을 그대로 따른다. |

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | 종료 직전에 먼저 닫힌 채널(설치 준비 · 폐기 등)을 앱 종료가 기다리지 않아 마지막 `terminated` 사실이 저장되지 않을 수 있다 | [verify 1](verify.md) D1 · AC7 · D-089 · VP-07 | 고침(설계자) — ST-05 사례와 기다리는 범위를 정한다 → ΔV1(D-093) · r2 | CLOSED([verify 2](verify.md)) |

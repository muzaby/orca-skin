# Plan — 0362-acp-sdk-complete

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 시리즈 결정과 단계 표는 [시리즈 design](../0359-session-events-storage/design.md)이 갖고, 이 plan 은 그 4단계(마지막)다. 앞 결정은 [ADR-015](../../decisions/015-acp-v2-session-protocol.md) · [ADR-026](../../decisions/026-acp-sdk-adoption.md) · [ADR-027](../../decisions/027-session-events-storage.md) · [ADR-028](../../decisions/028-session-events-screen.md) · [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) §4·§5 가 갖는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0362-acp-sdk-complete` |
| 작성자 | Claude Code |
| 일자 | 2026-12-17 |
| 매핑 | H5 4단계 — 옛 이름 제거 + SDK 앱·연결 API(시리즈 design §1). 동작 보존 리팩토링이라 Claude 가 구현한다 |
| 상태 | **READY(ΔV7)** — V1 + 정정 §20(r1) · §21(r1.1) · §22(r1.2) · §23(r1.2.1 · 진행 방식 D-018) · §24(r1.3.3 · 백그라운드 사실 D-019) · §26(r1.6 · §19-S 기준 D-020) · §27(r1.7.x 질문 · `acp-oo-meta.ts` 자리 D-021). 보호 시험 새 4 · 동작 보존 골든(0359·0360) · 시제품([`prototype.patch`](prototype.patch) · [`prototype-dv1.patch`](prototype-dv1.patch) · [`prototype-dv5.patch`](prototype-dv5.patch)) · `gate.json`(동치 2) · 앞 handoff 보호 시험 S-12 목록 51(§19-S · §26, 계획된 반환 뒤) |
| V mode | `Baseline V` |
| 기준 커밋 | `520ae9a37`(0361 verify 1 PASS) |
| gate | `gate.json` · 보호 시험 `tests/` · 시간 예산 600초(사용자 PC) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 어댑터가 ACP 갱신과 옛 이벤트(`NormalizedEvent` 묶음)를 함께 내고, 처리기 · 조정자 · 송신기 · 백그라운드가 옛 이벤트로 판정한다. 저장·창 세션 이벤트는 짝 장치(T-03)로 두 흐름을 맞춰 만든다. 어댑터와 처리기는 SDK 앱이 아니라 포트 직접 호출로 이어져 있다(ADR-026 결정 7).
- 완료 후 달라지는 것: 어댑터 출력은 ACP 하나이고, 어댑터는 SDK `agent()` 앱 · 처리기는 SDK `client()` 앱으로 `connect` 된다. 처리기·조정자·송신기·백그라운드는 ACP 와 세션 이벤트로 일한다. `NormalizedEvent` · `BackgroundEvent` · `ProviderMessageEvent` · 짝 장치 · 퇴역 대응표가 없어진다.
- 성공 한 문장: 같은 하네스 입력에서 저장 DB 호출열과 창 세션 이벤트 열이 기준 트리와 같고, 생산 소스에 옛 이름이 없으며, 어댑터와 처리기는 SDK 앱 연결로만 말한다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 기본 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 라이브 세션 2026-12-16 |
| 요청 | "acp sdk 완전 교체의 마지막 핸드오프 작업을 설계하라" | 라이브 세션 2026-12-17 |
| 사용자 결정 | 4단계는 하나로(10분 게이트를 넘으면 그때 나눔) · 두 번에 나눠 설계(앞 보호 시험 44 는 구현 뒤 ΔV1) | 라이브 세션 2026-12-17(AskUserQuestion 둘) |
| 앞 결정 | SDK 앱·연결 API 는 H5 가 붙인다 · 옛 이벤트 묶음이 사라지면 배달 순서 의존도 사라진다 | 0358 D-005 · ADR-026 결정 7 |
| 표기 | "1단계 … 4단계" · "안 A / 안 B" — 번호·기호를 섞지 않는다 | 라이브 세션 2026-12-16 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 4단계를 한 handoff 로 한다. 설계 중 10분 게이트를 넘으면 그때 나눈다 | 시리즈 규칙 | 사용자 2026-12-17 | ACTIVE | — |
| D-002 | 두 번에 나눠 설계한다 — V1 은 구조·결정·계약·바뀌지 않는 경계의 새 보호 시험·동작 보존 골든·앞 handoff 보호 시험 목록(44)을 정한다. r1 구현 뒤 ΔV1 이 그 44 를 실제 진입점으로 다시 쓰고(S-12) SDK 연결 차례·처리기·송신기의 시험과 핵심 자리를 더한다. r1 게이트는 44 없이 돌고 PASS(IMPL_DONE)는 ΔV1 뒤 r1.1 에서만 난다 | 44 는 지금 없는 진입점(SDK 앱 · ACP 만 받는 처리기) 위에서만 다시 쓸 수 있다 | 사용자 2026-12-17 | ACTIVE | — |
| D-003 | 어댑터 출력은 ACP 하나다 — `LiveTurn.eventBatches` · `ProviderMessageBatch` 를 지우고 처리기는 ACP 알림·요청만 받는다. 하네스 해석의 중간 표현은 어댑터 사설 타입 `HarnessEvent`(`app/src/agent/adapters/common/harness-event.ts`)로 남아 포트 밖으로 나가지 않는다 — ACP 는 그대로 어댑터 한 곳(`acp-content` · 하네스 `acp-signals` · 수명 기계)에서 만든다 | 재설계 §5 "어댑터 출력은 ACP v2" · 시리즈 T-01 · 하네스 해석(`claude/map.ts` 979줄)을 다시 쓰지 않는다 | 설계 턴 | ACTIVE | — |
| D-004 | 어댑터는 SDK `agent()` 앱, 처리기는 SDK `client()` 앱으로 채널마다 같은 프로세스 안에서 `connect` 한다. 포트 직접 호출 인터페이스(`AcpAgentPort` · `AcpClientPort`)를 지운다. 연결은 받은 메시지를 이벤트 루프 작업마다 하나씩 받은 차례로 배달하고 비동기 처리기를 기다리지 않는다 — 처리기는 세션의 `session/update` 를 받은 차례로 적용한다(세션별 줄) | 0358 D-005 · ADR-026 결정 7 · SDK `bindings.d.ts` `onNotification` 주석 | 사용자 2026-12-15 · 설계 턴 | ACTIVE | — |
| D-005 | ACP 에 자리가 없던 처리기 입력 둘을 `_meta` 에 싣는다(ADR-019 확장 규칙): idle 오류의 분류(`ClassifiedError` 의 category · message · retryable · provider — `cause` 제외)는 끝 사유 error 인 `state_update` 의 `_meta["com.orcinus-orca/error"]`, 하네스가 아는 세션 확정 패치는 `session_info_update` 의 `_meta["com.orcinus-orca/session"]`. 키와 읽기 규칙의 SSOT 는 `app/src/shared/acp-oo-meta.ts` 다. 분류가 없거나 모양이 다르면 처리기는 끝 사유 error 의 메시지로 `stream_error`(retryable false)를 쓴다 | 지금 이 둘은 옛 이벤트(`error` · `session.updated`)에만 있다 · ACP 오류는 `{ code, message }` 뿐이다(`claude/acp-signals.ts:49` · `opencode/v1/acp-signals.ts:39`) | 설계 턴 | ACTIVE | — |
| D-006 | 처리기·조정자·송신기는 세션 이벤트로 일한다 — 처리기가 받은 ACP 와 처리기 사실(세션 확정 · 삽입 확인 · 대기열 · 승인 · 활동 · 실패 영수증)로 저장·창 세션 이벤트를 바로 만든다. 짝 장치(`acpSourceOf` · `takeAcp` · `acp-received.ts`)를 지우고 메시지 묶음 키는 송신기가 세션 이벤트에 직접 매긴다. 저장 `turn.*` 페이로드와 창 `oo:chat:event` 계약은 그대로다 | 시리즈 T-03 이유절("4단계에서 … 송신기가 세션 이벤트에 직접 키를 매긴다") · ADR-027 · ADR-028 | 시리즈 design | ACTIVE | — |
| D-007 | 백그라운드: 창 백그라운드 채널 `oo:chat:backgroundEvent` 와 백그라운드 기록 `provider.event` 의 페이로드를 세션 이벤트로 바꾼다(ADR-015 표 — task · call · control → `session.task`, snapshot · connection → `session.state`). 하네스 원본 메시지는 ACP 확장 알림 `_com.orcinus-orca/provider_message` 로 처리기가 받아 저장 규약 기록으로만 보낸다(창으로 가지 않음). 데이터 호스트는 지금과 같은 DB 행을 쓴다 | ADR-015 표 · 시리즈 T-06 "백그라운드 기록은 4단계" · 저장 형식 유지 | 시리즈 design | ACTIVE | — |
| D-008 | 동작 보존 — 같은 하네스 입력에서 저장 DB 호출열(0359 골든)과 창 세션 이벤트 열(0360 골든)이 기준 트리와 같고, 저장·창의 ACP 열은 처리기가 받은 열과 같다(0359 · 0360 단일 원천) | 4단계 "보존" | 시리즈 design §1 | ACTIVE | — |
| D-009 | 옛 이름과 퇴역 대응표를 지운다 — `NormalizedEvent` · `BackgroundEvent` · `ProviderMessageEvent` · `RetiredEventSuccessors` 와 그 타입만 쓰던 계약·표본. 퇴역 대응은 ADR-030 이 닫는다 | `ipc.ts` 퇴역 대응표 주석 "새 어휘로 옮기는 handoff 가 옛 종류와 함께 지운다" | ADR-015 | ACTIVE | — |
| D-010 | 문서 — ADR-030 새로 · ADR-015 · ADR-026(앱·연결 API 완료) · ADR-027(짝 장치 퇴역) 상태와 링크 · 목록 · 라우팅 · `docs/arch/backend/provider-runtime.md` · `IPC_CONTRACT.md` 백그라운드 채널 행 · `app/src/AGENTS.md` 네이밍 문장 | 현재 상태 문서 | 설계 턴 | ACTIVE | — |
| D-011 | Claude 가 구현한다 | 동작 보존 리팩토링(비기능) | `AGENTS.md` 구현 주체 분담 | ACTIVE | — |
| D-012 | 송신기의 메시지 묶음 키는 짝 없이 ACP id·상태 전이로 정한다 — §20 D-012 표(K1~K6) | SDK 연결은 메시지를 복제해 객체 동일성 짝이 깨진다 · 지금 `keyEvent` 규칙과 같은 키 열 | r1 PLAN_GAP · 설계 턴 | ACTIVE | — |
| D-013 | 하네스가 거둔(폴백 재시도) 도구 호출은 cancelled `tool_call_update` 의 `_meta["com.orcinus-orca/retracted"] = true` 로 실행 안 됨과 가른다 — `true` 만 철회다. SSOT 는 `acp-oo-meta.ts` | 조정자가 열린 실행을 retracted 로 정착한다(`turn-coordinator.ts:434-439`) · 지금 대응은 그냥 cancelled(`acp-content.ts:464-470`) | r1 PLAN_GAP · 설계 턴 | ACTIVE | — |
| D-014 | 하네스 자체 입력의 글은 ACP 표준 `user_message.content` 에 싣는다(messageId = 하네스 uuid · 출처는 지금 `_meta`) | 조정자가 그 글로 사용자 메시지를 커밋한다(`turn-coordinator.ts:442-454`) · 지금 `user_message` 에 내용이 없다(`acp-lifecycle.ts:133-135`) | r1 PLAN_GAP · 설계 턴 | ACTIVE | — |
| D-015 | 처리기·조정자가 받던 사실은 모두 ACP(표준 필드 · `_meta` · 확장)로 포트를 건넌다 — §20 §10-A 자리 표. 배치 원천 번호 다리는 라운드 1 중간 단계로만 쓰고 끝에서 지운다(안 B) | D-003 · 기본 요구 "acp 운영이 파편화되지 않는것" | r1 PLAN_GAP · 설계 턴 | ACTIVE | — |
| D-016 | 세션 이벤트는 처리기가 만든다 — 조정자는 세션 이벤트 위에서 정착·턴 규칙을, 송신기는 받은 세션 이벤트에 묶음 키(D-012)를 매겨 저장·창으로. 옛 이벤트는 처리기 밖으로 나가지 않는다 — §21 | D-006 의 자리를 정한다(보탬) · r1.1 PLAN_GAP | r1.1 PLAN_GAP · 설계 턴 | ACTIVE | — |
| D-017 | 라운드 1 은 세션 이벤트를 만드는 자리를 송신기 → 조정자 발행 자리 → 처리기로 앞당기는 차례로 간다 — 턴 끝마다 골든 green · 생산 typecheck 0. ACP 만 남는 포트는 r1.4 끝부터 — §22 | r1.2 PLAN_GAP · 골든 green 인 중간 지점 | r1.2 PLAN_GAP · 설계 턴 | SUPERSEDED | D-018 |
| D-018 | 규범은 끝 상태 계약과 턴마다 지킬 조건(골든 green · 생산 typecheck 0 · lint 0 · 보호 사본 같음)뿐이다. 턴 자르기 · 임시 포트 · 이전 순서 · 내부 배선은 구현자가 고르고 설계 대비 차이로 적는다. PLAN_GAP 은 끝 상태 계약·턴 조건을 지킬 수 없을 때만 — §23 | PLAN_GAP 네 번의 원인(차례·배선을 규범으로 적음) | 사용자 2026-12-17 | ACTIVE | D-017 을 대체 |
| D-019 | 백그라운드 사실은 세션 이벤트의 `oo.backgroundFact` 에 산다 — task · call · control 은 `session.task`, snapshot · connection 은 `session.state`. 사실 타입 `BackgroundFact` 는 기록 행 모양 그대로이고 포트는 확장 갱신 `_com.orcinus-orca/background_fact` 다 — §24 | ADR-027 결정 1 · 사실이 ACP 에 자리가 없음 · D-007 의 자리를 정한다(보탬) | r1.3.3 PLAN_GAP · 설계 턴 | ACTIVE | — |
| D-020 | §19-S 의 기준은 끝 상태에서 옛 어휘(식별자 · 이벤트 종류 문자열 · 지운 진입점 모양)에 기대어 깨지는 보호 시험이다. 이 부류가 목록 밖에서 늦게 드러나면 PLAN_GAP 이 아니라 구현자가 근거와 함께 적고 계속하며, 설계자가 §19-S 판에 더한다 — §26 | 식별자만 센 목록이 7 을 놓침 · D-018 · D-002 | r1.6 PLAN_GAP · 설계 턴 | ACTIVE | — |
| D-021 | `acp-oo-meta.ts` 의 자리는 `app/src/agent/adapters/common/acp-oo-meta.ts` 다(UT · IT-02 사본도 같은 디렉터리) — §27 | `check-ui-thread` (m) — 값으로 닿는 호스트는 에이전트 호스트뿐 | r1.7.1 설계 질문 · 설계 턴 | ACTIVE | D-005 의 경로 부분을 대체 |

### 갱신 메모

- ΔV7(r1.7.1 · r1.7.2 설계 질문, §27): D-021(`acp-oo-meta.ts` 를 에이전트 호스트로) · `gate.json` · AT-01 경로 · 넷은 이미 있는 계약으로 답함 · 구현자 `_meta` 두 자리를 §10-A 에 받음.
- ΔV6(r1.6 PLAN_GAP, §26): D-020(§19-S 기준 · 늦은 발견은 PLAN_GAP 아님) · §19-S 에 7 더함(합 51) · 0354 는 제품 변경 없이 시험 분류를 §19-S 판에서 새 어휘로.
- ΔV5(r1.3.3 PLAN_GAP, §24): D-019(백그라운드 사실의 자리) · 새 보호 시험 IT-03(VP-04) · `prototype-dv5.patch` · 0360 IT-02 두 줄은 §19-S 판까지 red 허용 · 남은 옛 이름 소비처의 자리 대조.
- ΔV4(r1.2.1 PLAN_GAP · 진행 방식, §23): D-018(사용자) · D-017 SUPERSEDED · §20~§22 차례 표는 참고 · D-014 는 이미 있음(설계자 오류 정정).
- ΔV3(r1.2 PLAN_GAP, §22): D-017 · 차례를 경계 앞당기기로 다시 짬(r1.2~r1.6) · D-014 는 r1.2 · `HarnessEvent` 는 r1.4 · typecheck 허용 범위 · §10-A 행별 대조(도구 시작 표기 정정). S-12 판은 번호만 ΔV4 로 밀린다.
- ΔV2(r1.1 PLAN_GAP, §21): D-016 · 라운드 1 차례를 다시 짬(r1.2 에 처리기·조정자·송신기 전환과 `eventBatches` 삭제를 묶음) · 동치 2. S-12 판은 번호만 ΔV3 로 밀린다.
- ΔV1(r1 PLAN_GAP, §20): D-012~D-015 · IT-02 철회 사례 · C1 좌표 · M3. D-002 가 말한 S-12 판은 번호만 ΔV2 로 밀린다.
- V1(READY): D-001~D-011. ΔV1 은 r1 구현 뒤 §19-S 의 44 를 다시 쓰고 SDK 연결·처리기·송신기 시험과 핵심 자리를 더한다(D-002).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 두 흐름(옛 이벤트 · ACP)과 짝 장치가 남은 것이 4단계의 일이다 | `acp-received.ts` 머리 주석 · `ipc.ts` 퇴역 대응표 |
| 더 작은 해법 | 하네스 해석을 ACP 로 다시 쓰지 않고 어댑터 사설 타입으로 남긴다(D-003) — 포트 밖 계약만 바꾼다 | `claude/map.ts` 979줄 · `opencode/v1/map.ts` 279줄 |
| ACP 가 처리기 입력을 다 갖는가 | 둘 빼고 갖는다 — 오류 분류 · 세션 확정 패치(D-005). 재시도는 `notice`, 산출물·예약은 확장 갱신, 백그라운드는 0356 갱신이 이미 있다 | §8 ACP 대응 표 |
| SDK 연결의 배달 차례 | 묶음이 사라지면 처리기는 한 흐름만 받는다 — 세션별 줄로 차례를 지킨다(D-004) | ADR-026 결정 7 |

## 5. 동작 / 사용자 흐름

사용자에게 보이는 차이는 없다. 대화·작업 표시·백그라운드 작업·저장된 이력이 기준 트리와 같다(D-008).

## 6. 범위 / 비범위

- 범위: 어댑터 출력 경계 · 어댑터 SDK 앱 · 처리기 SDK 앱과 연결 · 처리기·조정자·chat-turn·발행기·송신기의 이벤트 타입 · 백그라운드 제어기·기록·창 채널 · 데이터 호스트 수신기·기록기의 백그라운드 입력 · 창 `backgroundStore` · 공유 타입 · 비보호 시험·하네스 이전 · 문서(D-010).
- 비범위: 하네스 해석 규칙(`map.ts` 의 판정) · 저장 DB 형식 · 창 표시 규칙 · 셸 규약 · ACP stable 진입점 전환(ADR-026 표) · H6~H8.

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | ADR-030 이 결정 · 포기한 것 · invariant · 네 경로 · 일곱 이름 · 다섯 링크를 갖고, ADR-015 · ADR-026 · ADR-027 · `provider-runtime.md` · `app/src/AGENTS.md` · 목록 · 라우팅이 ADR-030 을 가리키며, IPC 계약의 `oo:chat:backgroundEvent` 행이 `SessionEvent` 를 말한다 | `tests/acp-sdk-complete-adr.test.ts` → `app/scripts/policy/acp-sdk-complete-adr.test.ts` | 문서 |
| R-02 | AT-02 / AC2 | 0359 저장 골든 · 단일 원천이 그대로 통과한다(같은 DB 호출열 · 저장 ACP = 처리기가 받은 ACP) | 0359 `tests/session-events-storage.test.ts` 외(회귀) | 하네스 → 어댑터 앱 → 처리기 앱 → 송신기 → 데이터 호스트 |
| R-03 | AT-03 / AC3 | 0360 화면 골든 · 창 단일 원천이 그대로 통과한다 | 0360 `tests/session-events-screen.test.ts` 외(회귀) | 하네스 → … → 창 세션 이벤트 → store |
| AR-01 | IT-01 / AC4 | 생산 소스(시험·표본 제외)에 옛 이름 13개가 식별자로 없고, 어댑터 쪽에 값 프록시의 `agent()` 호출, 처리기 쪽(`features/sessions`)에 `client()` 호출과 `.connect`/`.connectWith` 호출이 있다 | `tests/acp-sdk-complete.test.ts` → `app/scripts/policy/acp-sdk-complete.test.ts` | 소스 |
| AR-02 | IT-02 / AC5 | `_meta` 두 자리(D-005) — 키 이름 · 실은 값을 그대로 읽음 · `cause` 는 싣지 않음 · 다른 `_meta` 는 남음 · 원본 불변 · 모양이 다르면 undefined | `tests/acp-oo-meta.contract.test.ts` → `app/src/shared/acp-oo-meta.contract.test.ts` | 수명 기계·하네스 신호 → `_meta` → 처리기 |

## 7-A. V / Trace Matrix

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance |
|---|---|---|---|
| R-01 | R | §7 AC1 · ADR-030 | NEW |
| R-02 · R-03 | R | 0359 · 0360 골든(동작 보존) | INHERITED |
| AR-01 | AR | §9 어댑터 ↔ 처리기 경계 · D-003 · D-004 · D-009 | CHANGED |
| AR-02 | AR | §10 `_meta` 두 자리 · D-005 | NEW |
| SD-01 | SD | 턴 수명(running → idle) · 삽입 · 구간(0350~0360) | INHERITED — 판정 원천만 ACP 로(ΔV1 에서 ST 를 다시 쓴다) |
| MD-01 | MD | `acp-oo-meta.ts` 순수 규칙 | NEW |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 문서 | `tests/acp-sdk-complete-adr.test.ts` | — | T2 |
| VP-02 | R-02 ↔ AT-02 | REGRESSION | 하네스 → 저장 | 0359 저장 골든 · 단일 원천 | — | T1 |
| VP-03 | R-03 ↔ AT-03 | REGRESSION | 하네스 → 창 | 0360 화면 골든 · 창 단일 원천 | — | T1 |
| VP-04 | AR-01·AR-02 ↔ IT-01·IT-02 | REQUIRED | 소스 · `_meta` | `tests/acp-sdk-complete.test.ts` · `tests/acp-oo-meta.contract.test.ts` · 0359 IT-02(회귀) | C1 · M1 · M2 | T1 |
| VP-05 | SD-01 ↔ ST | REGRESSION | 화면 상태 · 구간 id · 셸 수명 | 0360 ST-01 · ST-02 · 0361 ST-01 · ST-02 | — | T1 |
| VP-06 | MD-01 ↔ UT | REQUIRED | `acp-oo-meta.ts` | 구현자 `acp-oo-meta.test.ts` | C1 | T1 |

- ΔV1 이 더한다: §19-S 의 44(S-12) · SDK 연결 차례·직렬화 IT · 처리기 턴 판정·송신기 묶음 키의 핵심 자리(D-002).

# Part II — Technical Design

## 8. Research — 지금 두 흐름

| 발견 | 근거 |
|---|---|
| 어댑터 출력 묶음: `LiveTurn.eventBatches: AsyncIterable<ProviderMessageBatch>` — `{ events: NormalizedEvent[], providerEvents?: (BackgroundEvent \| ProviderMessageEvent)[] }` | `app/src/node/adapters/common/types.ts:25-29·55` |
| 처리기 루프가 옛 이벤트를 낸다: `send`·`listen` → `AsyncIterable<NormalizedEvent>` · 끝 판정 `isTerminal`(telemetry·error·turn.aborted) · 삽입 표지가 `input.echo` 를 만든다 | `session-runtime.ts:156-158·199-235·563-597` |
| 처리기는 ACP 를 포트 `acpClient.update` 로 받아 상태(`acpState`)와 짝 장치(`acpReceived`)에 넣는다 | `session-runtime.ts:1338-1348` |
| 짝 장치 | `app/src/agent/features/sessions/acp-received.ts` · `acp-content.ts` `acpSourceOf` · `persistence-sender.ts` `takeAcp` |
| 조정자가 옛 이벤트를 받아 발행기로 낸다 | `turn-coordinator.ts:2·67·72·143` |
| 백그라운드 기록 · 창 채널 | `persistence-sender.ts:792-797`(`provider.event`) · `persistence-receiver.ts:160-165` · `ipc.ts:31`(`oo:chat:backgroundEvent`) · `IPC_CONTRACT.md:63` |
| ACP 오류는 `{ code, message }` 뿐 | `claude/acp-signals.ts:49` · `opencode/v1/acp-signals.ts:39` |
| 세션 확정 패치는 옛 이벤트에만 | `claude/map.ts:405-415` · `opencode/v1/channel.ts:425` |
| SDK 앱·연결 API: `agent()`·`client()` 앱 · `connect(stream \| app)` · `connectWith` · 처리기 맵 · `onNotification` 은 메시지마다 이벤트 루프 작업 하나 · 비동기 처리기를 기다리지 않음 · v2 agent 는 `initialize` 처리기가 있어야 한다 | `@agentclientprotocol/sdk` 2.15.0 `dist/v2/bindings.d.ts:1187-1365` · 0358 §8 |

### 전수 조사

| 대상 | 검색 | N | 의미 |
|---|---|---|---|
| 옛 이벤트 생산 사용처 | `rg -c '\bNormalizedEvent\b' app/src -g '!*.test.*' -g '!*.testfixture.*'` | 34 파일 · 170 줄 | 어댑터 · 처리기 · 조정자 · 발행기 · 송신기 · 승인 · 공유 · 데이터(사용량·기록) |
| 백그라운드 생산 사용처 | 같은 검색 `BackgroundEvent` · `ProviderMessageEvent` | 28 파일 · 102 줄 / 10 파일 · 23 줄 | 백그라운드 제어기 · 기록 · 창 store · 데이터 표 |
| 시험 사용처 | 같은 이름 · `-g '*.test.*'` | 95 파일 · 558 줄 / 58 파일 · 296 줄 | 비보호는 r1 이 옮긴다 · 보호 44 는 ΔV1 |
| 앞 handoff 보호 원본 | 모든 `gate.json` 의 `protectedTests.source` 중 옛 이름 13개(IT-01 목록)를 쓰는 파일 | 44 · 17 handoff | §19-S |
| 퇴역 대응표 | `ipc.ts:834-889` | 옛 종류 29 + 백그라운드 5 + 원본 1 | ADR-015 표가 후계를 정했다 — 이번에 지운다(D-009) |

### ACP 대응 — 처리기가 옛 이벤트에서 얻던 것

| 사실 | 지금(옛 이벤트) | 4단계(ACP · 처리기 사실) |
|---|---|---|
| 글·생각·도구·하위 에이전트·압축 | `message.*` · `tool.call.*` · `subagent.task` · `session.compacted` | `acp-content` 갱신(있음) |
| 진행·끝·구간 | 수명 기계 + `telemetry`·`error`·`turn.aborted` | `state_update` running·requires_action·idle(끝 사유) · `_meta` 구간 id(0360) |
| 오류 분류 | `error.error`(ClassifiedError) | **`_meta["com.orcinus-orca/error"]`(D-005)** |
| 세션 확정 | `session.updated`(어댑터) | **`session_info_update._meta["com.orcinus-orca/session"]`(D-005)** · 처리기 사실의 `session.updated` 는 처리기가 바로 `session.info` 로 |
| 재시도 | `turn.retrying` | `notice` 갱신(있음, `claude/acp-signals.ts:56-64`) |
| 삽입 | `input.echo`(표지) · `input.received` | prompt 응답 messageId ↔ `user_message`(0354, 있음) |
| 사용량 | `telemetry` | `usage_update`(있음) |
| 산출물 · 예약 | `output.captured` · `session.schedules` | 확장 갱신(있음) |
| 백그라운드 | `BackgroundEvent` | 0356 갱신(`terminal_update` · `terminal_output_chunk` · `tool_call_update` · `state_update.background`, 있음) |
| 원본 보존 | `ProviderMessageEvent` | **확장 알림 `_com.orcinus-orca/provider_message`(D-007)** |

## 9. Architecture — AS-IS → TO-BE

| 구성 요소 | AS-IS | TO-BE(r1) |
|---|---|---|
| 어댑터(Claude · OpenCode) | 하네스 → 옛 이벤트 → (묶음 + `acp-content` ACP) | 하네스 → `HarnessEvent`(사설) → ACP 만. 채널마다 SDK `agent()` 앱(`initialize` · `session/prompt` · `session/cancel` · `session/set_config_option` · `terminal/cancel` · `tool_call/cancel` · 확장 `_com.orcinus-orca/background_tool_call`)이 받고, 연결 문맥으로 `session/update` · 확장 알림 · `session/request_permission` · `elicitation/create` 를 낸다. 오류 분류·세션 패치는 `acp-oo-meta.ts` 로 싣는다 |
| 처리기(`SessionRuntime`) | 묶음 소비 · 포트 `acpClient` · 옛 이벤트 프레임 | 채널마다 SDK `client()` 앱 + `connect`(같은 프로세스). `session/update` 는 세션별 줄로 받은 차례대로 적용. 턴 판정은 ACP(끝 = 채널 세션 idle · 삽입 = 응답 messageId ↔ `user_message` · 구간 = `_meta` · 오류 = `_meta` 분류). 조정자에게 세션 이벤트를 낸다 |
| 조정자 · chat-turn | 옛 이벤트 분기 | 세션 이벤트 종류·ACP 갱신 종류 분기(ADR-015 퇴역 표의 후계 그대로) |
| 발행기 · 송신기 | 옛 이벤트 입력 · `takeAcp` 짝 | 세션 이벤트 입력 · 묶음 키 직접(같은 ACP messageId · toolCallId 는 같은 키 — 지금 `keyEvent` 규칙을 세션 이벤트 위로) · 저장 `turn.*` · 창 `oo:chat:event` 는 그대로 |
| 백그라운드 | `BackgroundEvent`·`ProviderMessageEvent` → 기록·창 | 0356 갱신 → `session.task` · `session.state` 세션 이벤트 → 창 `oo:chat:backgroundEvent` · 기록 `provider.event`(같은 DB 행) · 원본은 확장 알림 → 기록만 |
| 데이터 호스트 | 기록기·사용량이 옛 백그라운드·이벤트 타입을 읽음 | 세션 이벤트로 읽고 같은 행을 쓴다 |
| 공유 타입 | `ipc.ts` 옛 이벤트 · 퇴역 대응표 · `session-events.ts` 가 옛 이벤트에서 패치 타입을 뽑음 | 옛 타입 · 대응표 삭제 · `SessionPatch` 독립 타입 · `message-id.ts` `PART_EVENT_TYPES` 를 세션 이벤트 기준으로 |

## 10. 계약 / 강제 지점

| 계약 | 자리 | 강제 |
|---|---|---|
| `_meta` 오류 분류 | `acp-oo-meta.ts` `withErrorMeta` · `errorOfMeta`(시제품 20-40) | IT-02 · C1 · M1 · M2 |
| `_meta` 세션 패치 | `acp-oo-meta.ts` `withSessionMeta` · `sessionPatchOfMeta`(시제품 43-52) | IT-02 · C1 |
| 옛 이름 없음 · SDK 앱 연결 | 생산 소스 | IT-01 |
| 동작 보존 | 하네스 시나리오 전체 | 0359 · 0360 골든 · 단일 원천 |

- §10 census: `_meta` 두 키의 운반 줄은 시제품 트리의 `acp-oo-meta.ts` 뿐(`rg -n "OO_ERROR_META\|OO_SESSION_META" app/src -g '!*.test.*'` — 키 선언 2 · 읽기·싣기 4) · 미분류 0. 처리기·송신기의 운반 줄은 r1 코드에서 ΔV1 이 센다.

## 11. 구현 설계(작업)

| 작업 | 범위 |
|---|---|
| T1 | `acp-oo-meta.ts`(시제품 그대로 · UT `acp-oo-meta.test.ts`) · 어댑터 사설 `HarnessEvent` · 어댑터 SDK `agent()` 앱 · 처리기 SDK `client()` 앱과 `connect` · 처리기·조정자·chat-turn·발행기·송신기 세션 이벤트화 · 짝 장치 삭제 · 백그라운드(D-007) · 데이터 호스트 입력 · 창 `backgroundStore` · 공유 타입 정리 · 비보호 시험·하네스(`session-events-harness.testfixture.ts`)·표본 이전 · `ui-thread-rules.mjs` 등록 |
| T2 | ADR-030 · ADR-015 · ADR-026 · ADR-027 · 목록 · 라우팅 · `provider-runtime.md` · `IPC_CONTRACT.md:63` 행 · `app/src/AGENTS.md` 네이밍 문장 |

- r1 의 끝(D-002): V1 게이트 PASS · 전체 vitest(비-DB)에서 새 실패는 §19-S 의 보호 사본 44 와 그 의존뿐 · typecheck 오류도 그 44 뿐. `[구현자 기입]` 에 44 의 첫 오류와 실제 진입점(어댑터 앱 · 처리기 앱 · 연결 함수 · 송신기 입력 · 백그라운드 채널 타입)을 적고 `plan/DRAFT` 로 넘긴다 — 계획된 반환이다. r1 과 ΔV1 사이 공유 브랜치 CI 는 그 44 로 red 다.

## 13. 선언 경계

| ID | 경계 | 근거 |
|---|---|---|
| B1 | ACP stable 진입점 전환은 하지 않는다 | ADR-026 표(네 줄) |
| B2 | 하네스 해석 규칙(`map.ts` 판정)은 바꾸지 않는다 — 타입 이름만 `HarnessEvent` | D-003 |
| B3 | 저장 DB 형식 · 창 표시 규칙은 바꾸지 않는다 | D-008 |
| B4 | 다른 프로세스·전송(stream) 위의 ACP 연결은 하지 않는다 — 같은 프로세스 앱 연결만 | D-004 |

## 19. 게이트와 시간 분배

### 보호 시험(V1)

| 시험 | 원본 → 사본 | 기준 트리 실패 확인 |
|---|---|---|
| AT-01 문서 | `tests/acp-sdk-complete-adr.test.ts` → `app/scripts/policy/` | 3/3 red |
| IT-01 옛 이름 · SDK 앱 | `tests/acp-sdk-complete.test.ts` → `app/scripts/policy/` | 2/2 red |
| IT-02 `_meta` 두 자리 | `tests/acp-oo-meta.contract.test.ts` → `app/src/shared/` | red(모듈 없음) · 시제품에서 4/4 통과 |

- 회귀 pair 는 앞 handoff 보호 시험 중 옛 이름을 쓰지 않는 것만 V1 에 둔다 — 0359 저장 골든·단일 원천·IT-02 · 0360 화면 골든·창 단일 원천·ST-01·ST-02 · 0361 ST-01·ST-02(기준 트리에서 모두 통과). 이들이 쓰는 하네스 `session-events-harness.testfixture.ts` 는 비보호라 r1 이 새 연결로 옮긴다.

### 19-S. 앞 handoff 보호 원본 S-12 목록(ΔV1 대상 · D-002)

옛 이름 13개(IT-01 목록) 가운데 하나라도 쓰는 보호 원본 44 · 17 handoff. ΔV1 이 파일마다 다시 쓰거나(새 진입점) 그대로 둘지(부정 단언만 · 문서 대조만)를 가르고, 다시 쓴 것은 원본·사본을 함께 고쳐 이 `gate.json` 의 pair 에 넣는다. r1 은 이 사본을 고치지 않는다.

| handoff | 사본 | 옛 이름 줄 |
|---|---|---|
| 0339 | `app/scripts/e2e/managed-mcp.cli.integration.test.ts` | 6 |
| 0343 | `app/src/agent/adapters/claude/adapter.sdk-hooks.test.ts` | 1 |
| 0344 | `app/src/agent/app/agent-host/session-publisher.routes.test.ts` | 6 |
| 0344 | `app/src/agent/features/sessions/session-publisher.test.ts` | 8 |
| 0345 | `app/scripts/policy/session-protocol-docs.test.ts` | 10 |
| 0345 | `app/src/shared/session-events.contract.test.ts` | 5 |
| 0346 | `app/src/agent/app/agent-host/session-order.test.ts` | 19 |
| 0346 | `app/src/agent/features/sessions/session-publisher.stages.test.ts` | 4 |
| 0347 | `app/scripts/e2e/claude-acp-port.cli.integration.test.ts` | 1 |
| 0347 | `app/src/agent/adapters/claude/acp-signals.recorded.test.ts` | 2 |
| 0347 | `app/src/agent/adapters/common/acp-lifecycle.stages.test.ts` | 2 |
| 0347 | `app/src/agent/features/sessions/session-runtime.acp-port.test.ts` | 5 |
| 0348 | `app/scripts/e2e/opencode-acp-port.cli.integration.test.ts` | 1 |
| 0348 | `app/src/agent/adapters/opencode/v1/acp-signals.recorded.test.ts` | 2 |
| 0350 | `app/src/agent/app/chat-turn/post-turn.port-hold.test.ts` | 12 |
| 0350 | `app/src/agent/features/sessions/session-runtime.port-state.test.ts` | 15 |
| 0350 | `app/src/agent/features/sessions/session-runtime.acp-state.test.ts` | 5 |
| 0351 | `app/src/agent/adapters/common/acp-content.recorded.test.ts` | 17 — D-005·D-013 로 바뀐 옛 기대값 3 포함(§21) |
| 0351 | `app/scripts/e2e/claude-acp-content.cli.integration.test.ts` | 3 |
| 0351 | `app/scripts/e2e/opencode-acp-content.cli.integration.test.ts` | 3 |
| 0351 | `app/src/agent/adapters/opencode/v1/channel.acp-content.test.ts` | 4 |
| 0351 | `app/src/agent/features/sessions/session-runtime.acp-scope.test.ts` | 8 |
| 0352 | `app/src/agent/adapters/opencode/v1/channel.acp-config-defaults.test.ts` | 4 |
| 0352 | `app/src/agent/adapters/opencode/v1/channel.acp-config.test.ts` | 4 |
| 0352 | `app/src/agent/features/sessions/session-runtime.acp-config-defaults.test.ts` | 6 |
| 0352 | `app/src/agent/features/sessions/session-runtime.acp-config.test.ts` | 6 |
| 0353 | `app/src/agent/features/sessions/session-runtime.acp-prompt.test.ts` | 10 |
| 0353 | `app/src/agent/app/chat-turn/opencode-acp-prompt.test.ts` | 3 |
| 0354 | `app/src/agent/features/sessions/session-runtime.acp-insertion.test.ts` | 14 |
| 0354 | `app/src/agent/features/chat/turn-coordinator.insertion.test.ts` | 6 |
| 0355 | `app/src/agent/adapters/claude/adapter.acp-requests.test.ts` | 1 |
| 0355 | `app/src/agent/features/sessions/session-runtime.acp-requests.test.ts` | 10 |
| 0355 | `app/src/agent/adapters/opencode/v1/channel.acp-requests.test.ts` | 2 |
| 0355 | `app/src/agent/app/chat-turn/acp-user-requests.test.ts` | 5 |
| 0356 | `app/scripts/e2e/claude-acp-background.cli.integration.test.ts` | 1 |
| 0356 | `app/src/agent/adapters/claude/adapter.acp-background.test.ts` | 1 |
| 0356 | `app/src/agent/adapters/common/acp-lifecycle.background.test.ts` | 2 |
| 0356 | `app/src/agent/adapters/opencode/v1/channel.acp-background.test.ts` | 2 |
| 0357 | `app/src/agent/adapters/claude/adapter.acp-cancel.test.ts` | 1 |
| 0357 | `app/src/agent/adapters/opencode/v1/channel.acp-cancel.test.ts` | 2 |
| 0357 | `app/src/agent/features/sessions/session-runtime.acp-cancel.test.ts` | 7 |
| 0359 | `app/scripts/policy/session-events-storage-adr.test.ts` | 1 |
| 0360 | `app/scripts/policy/session-events-screen-adr.test.ts` | 1 |
| 0360 | `app/src/shared/session-events.screen.contract.test.ts` | 2 |

- ΔV6(§26 · D-020): 옛 이벤트 종류 문자열 · 지운 옛 진입점 모양에 기대는 보호 원본 7 을 더한다 — 목록은 §26, 합 51.

### 시간 분배(V1)

| 작업 | pair(실측) | 핵심 자리 · 변이 | 추정 / 예산 |
|---|---|---|---|
| T1 | VP-02 6 s · VP-03 7 s · VP-05 4 s · VP-04 ≈ 9 s · VP-06 ≈ 2 s | C1 항 26 · M1 · M2(oracle ≈ 2.5 s) | ≈ 100 s / 480 s |
| T2 | VP-01 ≈ 2 s | — | ≈ 3 s / 120 s |

- `gate.json`: `base` = `520ae9a37` · 보호 시험 3 · pair 6 · 핵심 자리 1(시제품 좌표 — [`prototype.patch`](prototype.patch) 적용 트리) · 등록 변이 2. `gate.mjs 0362 --dry-run`(시제품 트리) 형식 오류 없음 · 이번 라운드 변이 28.
- ΔV1 은 44 의 pair 와 처리기·송신기 핵심 자리를 더하고 시간 분배를 다시 잰다 — 10분을 넘으면 그때 나눈다(D-001).

### 19-G. 그 밖의 gate

- r1 끝: §11 끝 조건. r1.1(ΔV1 뒤) 끝: 전체 게이트 PASS + `npm run lint && npm run typecheck` 0 + `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · 전체 vitest(비-DB) 새 실패 0 · `managed-mcp` 등 기준 트리 실패는 기준선으로 가른다.

## 20. ΔV1 — r1 PLAN_GAP 정정(설계 턴, 2026-12-17)

판정: r1 중간 2 의 PLAN_GAP 은 설계 결함이다 — V1 이 포트에서 사라지는 사실마다의 ACP 자리(§8 표가 거칠었다)와 짝 장치 없는 묶음 키 규칙을 적지 않았다. **안 B** 를 정본으로 한다: 조정자·처리기가 받던 사실은 모두 ACP(표준 필드 · `_meta` · 확장)로 포트를 건너고 `HarnessEvent` 는 포트 밖으로 나가지 않는다(D-003 그대로). 안 A(배치 원천 번호를 최종 짝으로)는 포트에 두 흐름을 남겨 D-003 과 "acp 운영이 파편화되지 않는것"에 어긋나 받지 않는다 — 그 다리는 r1 중간 단계로만 쓴다. handoff 는 나누지 않는다(D-001 기준은 게이트 시간 — V1 게이트 ≈ 100 s).

| r1 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| 틀린 가정 1 — 짝 장치의 객체 동일성 | 받음 — SDK 연결은 메시지를 복제한다 | 최종 묶음 키는 짝 없이 ACP id·상태 전이로 정한다(D-012 · 아래 표). 다리(`acpOwners` · `OO_ACP_FLUSH` · `acp-received.ts` · `takeAcp`)는 r1 중간 단계로만 두고 IT-01 대로 끝에서 지운다 | `@agentclientprotocol/sdk/dist/v2/bindings.js` 56·76·88(`structuredClone`) — 구현 보고 |
| 틀린 가정 2 — 포트에 사실의 자리가 없다 | 받음 — §8 표가 처리기 판정·조정자 분기를 사실 단위로 잇지 않았다 | §10-A 자리 표(아래) · 새 자리 둘: 하네스 자체 입력의 글은 `user_message.content`(ACP 표준 필드 · D-014), 거둔 도구 호출은 cancelled `tool_call_update` 의 `_meta["com.orcinus-orca/retracted"] = true`(D-013 · IT-02 사례 더함) | 조정자 분기 11 종류 · 처리기 판정 8 종류(`grep "ev.type ==="`) · `acp-lifecycle.ts:133-135`(`user_message` 에 내용 없음) · `acp-content.ts:464-470`(철회가 그냥 cancelled) |
| 규모 · 분할 | handoff 는 나누지 않는다 — 구현량은 라운드 1 안의 구현 턴(r1.k)으로 나눈다(아래 차례) | §11-A | 게이트 시간은 V1 pair 와 변이로 ≈ 100 s / 600 s |
| 설계 대비 차이(다리 메커니즘) | 중간 단계로 받는다 | 끝 조건(IT-01)은 그대로 | 골든 30/30(구현 보고) |
| 좌표 — `acp-oo-meta.ts` | 구현자가 `WithMeta` 를 넓혀 함수가 두 줄 밀렸다 | C1 `22-67`([`prototype-dv1.patch`](prototype-dv1.patch) 적용 뒤) · 등록 변이 M3 더함 | `gate.mjs 0362 --dry-run`(시제품 트리) 형식 오류 0 · 변이 29 |

### §10-A. 포트를 건너는 사실의 자리(안 B)

| 받던 옛 사실(쓰는 곳) | ACP 자리 | 상태 |
|---|---|---|
| `telemetry`(처리기 끝 판정 · 조정자 5) | `usage_update`(`_meta` 사용량) + 채널 `state_update` idle(끝 사유) | 있음 |
| `error`(처리기 · 조정자 6) | idle 끝 사유 error + `_meta["com.orcinus-orca/error"]`(D-005) | 있음(r1) |
| `turn.aborted`(처리기 · 조정자 2) | idle 끝 사유 cancelled(수명 기계) — 끝 사유 말고 쓰는 값 없음(`turn-coordinator.ts:512·534`) | 있음 |
| `input.echo`(조정자 1) | prompt 응답 messageId ↔ `user_message`(0354) | 있음 |
| `input.received`(조정자 1 — 글·uuid·origin 으로 사용자 메시지 커밋) | `user_message` messageId(=uuid) · `_meta` origin(있음) · **글은 `content`**(D-014) | 새로 |
| `session.updated`(조정자 1) | `session_info_update` `_meta["com.orcinus-orca/session"]`(D-005) | 있음(r1) |
| `session.schedules`(처리기 · 조정자) | 확장 갱신 `_com.orcinus-orca/schedules` | 있음 |
| `subagent.task`(처리기 · 조정자 3) | 부모 `subagent_update` · 하위 세션 `state_update` · 백그라운드 정착(0351 · 0356) | 있음 |
| `tool.call.started` · `completed`(처리기 · 조정자 3 · MCP 호출 집계) | `tool_call` · `tool_call_update`(in_progress · 끝 상태 · `rawInput` · `_meta` providerTool · nonExecution) | 있음 |
| `tool.call.retracted`(처리기 · 조정자 1 — 열린 실행을 retracted 로 정착) | cancelled `tool_call_update` + **`_meta["com.orcinus-orca/retracted"] = true`**(D-013) | 새로 |
| `turn.retrying` | `notice` 갱신 | 있음 |
| `output.captured` | 확장 갱신 `_com.orcinus-orca/output_captured` | 있음 |
| 하위 세션 범위(`isBackgroundScoped` — parentToolRunId · subagent.task) | 갱신의 sessionId 가 하위 세션(`acpChildToolRun`) | 있음 |
| `turn.ended`(시험 표본만) | 없음 — 끝은 idle(ADR-015) | 퇴역 |
| `permission.*` | 처리기 요청(`session/request_permission` · `elicitation/create`)과 처리기 사실 | 포트 밖 |

### D-012 — 짝 없는 묶음 키(송신기)

| 칸 | 지금(옛 이벤트) | 4단계(세션 이벤트 · ACP) |
|---|---|---|
| K1 지금 묶음 | 글·생각 조각은 지금 묶음 키(없으면 새로) | 채널 세션의 `agent_message*` · `agent_thought*` → 지금 묶음 키(없으면 새로) |
| K2 소유 | 도구 결과는 그 도구를 시작한 묶음 키(`messageKeySource: 'owner'`) | 끝 상태 `tool_call_update` → `toolCallId` 를 처음 본 묶음 키 · 출처 owner |
| K3 시작 기록 | `tool.call.started` 가 toolRunId → 키 | `tool_call`·in_progress 갱신이 toolCallId → 키 |
| K4 새 묶음 | `telemetry`(응답 끝) · 사용자 삽입 커밋에서 지움 | 채널 세션 idle · 사용자 삽입(`prompt.accepted` · 하네스 자체 입력 커밋)에서 지움 |
| K5 구간 | 구간 시작 메시지 키(`boundaryKeys`) — 실패 영수증이 가리킴 | `_meta` 구간 id 의 첫 소유자 아닌 내용의 키(0360 H12) |
| K6 하위 세션 | 부모 도구 안 일은 지금 묶음 키 | 하위 세션 갱신 → 지금 묶음 키 |

- 같은 입력에서 키 열은 기준 트리와 같다 — 0359 · 0360 골든이 저장·창의 `messageKey` 를 본다.

### §11-A. 라운드 1 구현 차례(r1.k)

| 턴 | 한 일 | 그 턴의 끝 |
|---|---|---|
| r1(끝남) | 보호 사본 · `_meta` 두 자리 · SDK 앱 연결 · 다리 | 골든 30/30 |
| r1.1 | `prototype-dv1.patch`(철회 자리) · 어댑터가 §10-A 새 자리를 싣는다 · 처리기 판정·조정자 분기를 ACP·세션 이벤트로 · `eventBatches` 삭제 | 골든 green · IT-02 green |
| r1.2 | 송신기 묶음 키를 D-012 로 · 다리와 짝 장치 삭제 | 골든 green |
| r1.3 | 백그라운드(D-007) | 골든 green |
| r1.4 | 옛 타입·퇴역 대응표 삭제 · 비보호 시험·표본 이전 · T2 문서 | IT-01 · AT-01 green · §11 끝 조건 → 계획된 반환 |

- 턴을 합치거나 나눠도 된다. 턴마다 골든이 green 이어야 한다. r1.4 뒤 ΔV2 가 §19-S 의 44 를 다시 쓴다(D-002 의 "ΔV1" 은 번호만 ΔV2 로 밀린다).

## 21. ΔV2 — r1.1 PLAN_GAP 정정(설계 턴, 2026-12-17)

판정: r1.1 PLAN_GAP 은 plan 내부 공백이다 — §11-A 가 송신기 입력의 세션 이벤트 전환을 어느 턴에도 두지 않아 "`eventBatches` 삭제"와 "턴 끝 골든 green" 이 같이 서지 않았다. **안 1** 을 받는다: 세션 이벤트를 만드는 자리를 처리기로 못 박고(D-016) 처리기·조정자·송신기 전환과 `eventBatches`·다리 삭제를 한 턴(r1.2)에 묶는다. 안 2(포트에 세션 이벤트 배치를 흘림)는 포트에 ACP 아닌 둘째 흐름을 남겨 D-003 · D-015 에 어긋나고 버릴 다리를 하나 더 만든다.

| r1.1 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| PLAN_GAP — `eventBatches` 삭제 순서 | 받음(plan 내부 공백) | D-016 · 아래 차례 표(ΔV1 의 §11-A 를 대체) | 옛 이벤트 소비자 = 처리기(`session-runtime.ts:1004·1087`) · 송신기(`persistence-sender.ts:60·573` `onTurnEvent(turn, ev: NormalizedEvent)`) — 구현 보고 |
| 버리는 일 없이 옮길 수 있는가 | 예 — 송신기의 `fromAcp`(받은 ACP → 세션 이벤트 · `oo` 필드)와 `processorFact`(처리기 사실 → 세션 이벤트)를 처리기로 옮기고 송신기는 묶음 키(D-012)만 매긴다 | — | `persistence-sender.ts` `fromAcp` · `processorFact` |
| 발견 (a) — 핵심 생존 `32-or3` · `32-or4` | 동치 — JSON 값 도메인에서 가드를 지난 원시값·배열은 다음 줄의 category 검사에서 같은 undefined | `gate.json` `equivalents` 2 | `acp-oo-meta.ts:32-34` · 구현자 확인 실행(표본 20 차이 0) · 형제 `32-or2` 는 red |
| 발견 (b) — 0351 보호 사본 `acp-content.recorded.test.ts` 옛 기대값 3 | D-005 · D-013 대로 바뀐 것이 맞다 — §19-S 의 S-12 판(ΔV3)이 이 셋을 함께 고친다 | §19-S 비고 | 구현 보고 |
| 설계 대비 차이 (1) — §20 §10-A 의 D-005 자리를 "있음(r1)" 으로 적음 | 설계자 표기 오류 — r1 에는 이음매만 있고 생산 호출은 0 이었다. r1.1 이 붙였다 | 표기만 바로잡는다 | `rg` — 구현 보고 |
| 설계 대비 차이 (2) — `ended` 신호의 `classified` 옵션 · OpenCode 는 분류 없음 | 받음 — 분류가 없으면 처리기가 D-005 대로 `stream_error`(retryable false) | 없음 | `acp-lifecycle.ts` · `claude/adapter.ts` |

| ID | 결정 | 이유/조건 |
|---|---|---|
| D-016 | 세션 이벤트는 처리기가 만든다 — 처리기가 받은 ACP 갱신(받은 차례)과 처리기 사실(세션 확정 · 삽입 확인 · 대기열 · 승인 · 활동 · 실패 영수증)로 세션 이벤트를 만들어 조정자에게 내고, 조정자는 정착·턴 규칙을 세션 이벤트 위에서 하며, 송신기는 받은 세션 이벤트에 묶음 키(D-012)를 매겨 저장·창으로 낸다. 옛 이벤트는 처리기 밖으로 나가지 않는다 | D-006 의 "바로 만든다" 의 자리를 정한다(D-006 을 대체하지 않고 보탠다) |

### 라운드 1 구현 차례(ΔV2 — ΔV1 §11-A 를 대체)

| 턴 | 할 일 | 그 턴의 끝 |
|---|---|---|
| r1 · r1.1(끝남) | 보호 사본 · `_meta` 세 자리(어댑터가 싣는다) · SDK 앱 연결 · 다리 | 골든 30/30 · IT-02 green |
| r1.2 | 처리기가 세션 이벤트를 만든다(`fromAcp` · `processorFact` 를 처리기로 · ACP 판정 · §20 §10-A 자리를 읽는다 · 분류 없으면 D-005 기본값) · 조정자 분기를 세션 이벤트로 · 발행기·송신기 입력을 세션 이벤트로 · 묶음 키 D-012 · `eventBatches` · 다리(`acpOwners` · `OO_ACP_FLUSH`) · 짝 장치(`acp-received.ts` · `takeAcp`) 삭제 | 골든 green · 저장·창 단일 원천 green |
| r1.3 | 백그라운드(D-007) | 골든 green |
| r1.4 | 옛 타입·퇴역 대응표 삭제 · 비보호 시험·표본 이전 · T2 문서 | IT-01 · AT-01 green · §11 끝 조건 → 계획된 반환 |

- r1.2 는 커밋을 여럿으로 나눠도 되고 턴 끝에서만 골든이 green 이면 된다. S-12 판(§19-S 의 44)은 번호만 ΔV3 로 밀린다.

## 22. ΔV3 — r1.2 PLAN_GAP 정정(설계 턴, 2026-12-17)

판정: r1.2 PLAN_GAP 은 plan 내부 공백이다 — ΔV2 차례는 처리기 → 조정자 → 송신기의 입력 타입을 한 턴에 함께 바꾸게 해 골든이 green 인 중간 지점이 없고, D-014 와 어댑터 사설 타입(`HarnessEvent`)을 어느 턴에도 두지 않았다. **경계를 뒤에서 앞으로 옮기는 차례**로 다시 짠다(D-017): 세션 이벤트를 만드는 일을 송신기 → 조정자 발행 자리 → 처리기 순으로 앞으로 옮기고, 턴마다 그 자리 뒤는 세션 이벤트 · 앞은 지금 그대로라 골든이 green 이다. 옮기는 것은 지금 송신기에 있는 변환(`processorFact` · `fromAcp`)이라 버리는 일이 없다. 구현자 안 1 · 안 2 는 이 차례에 흡수된다(안 2 의 "공존"은 포트가 아니라 처리기 안 전환 시기다 — D-003 · D-015 는 끝 상태로 IT-01 이 본다).

| r1.2 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| 막힌 자리 1 — 어댑터 출력 전환이 어느 턴에도 없다 | 받음 | `HarnessEvent`(어댑터 사설 · `acp-content` 입력 · 하네스 해석 출력)는 처리기가 어댑터 묶음을 더 받지 않는 턴(r1.4)에 옮긴다 — 그 전에는 포트를 건너는 묶음이 있어 이름만 바꿔도 얻는 것이 없다 | `acp-content.ts:93` · `claude/map.ts:368` |
| 막힌 자리 2 — D-014 가 어느 턴에도 없다 | 받음 | r1.2 첫 조각(수명 기계 `user_message` 에 받은 입력 글 `content` — 소비자는 r1.4) | `acp-lifecycle.ts:133-135` |
| 규모 — 한 턴에 처리기·조정자·송신기 | 받음 | D-017 차례(아래) | 처리기 1616줄 · 조정자 701줄(분기 19) · 송신기 808줄(분기 37) · 비보호 시험 97 파일 |
| §10-A "있음" 열의 행별 대조 | 대조함 — 모두 코드에 있다. 도구 시작은 `tool_call` 이 아니라 in_progress `tool_call_update` 다(표기 정정) | §20 §10-A 의 해당 행을 이 문장으로 읽는다 | `acp-content.ts`(`usage_update` · `subagent_update` · `compaction_update` · `tool_call_update` · `terminal_update` · `acpChildSession` · 확장 둘) · `claude/acp-signals.ts` · `opencode/v1/acp-signals.ts`(`notice`) · `acp-lifecycle.ts`(`user_message` · origin) |
| typecheck 허용 범위 | 정함 | 턴 끝마다 생산 코드(`typecheck:node` · `typecheck:web`) 0. 시험 typecheck 는 옮기지 않은 비보호 시험과 §19-S 의 44 로 red 를 허용하고, r1.6 끝에는 44 만 남는다 | §11 끝 조건 |

| ID | 결정 | 이유/조건 |
|---|---|---|
| D-017 | 라운드 1 은 세션 이벤트를 만드는 자리를 송신기 → 조정자 발행 자리 → 처리기로 앞당기는 차례로 간다. 턴 끝마다 골든 green · 생산 typecheck 0. 중간 턴의 포트는 지금처럼 ACP + 옛 묶음이고, ACP 만 남는 것은 r1.4 끝부터다 | 골든이 green 인 중간 지점 · 버리는 다리 없음(변환을 옮길 뿐) |

### 라운드 1 구현 차례(ΔV3 — ΔV2 차례를 대체)

| 턴 | 할 일 | 그 턴의 끝 |
|---|---|---|
| r1 · r1.1(끝남) | 보호 사본 · `_meta` 세 자리 · SDK 앱 연결 · 다리 | 골든 30/30 · IT-02 green |
| r1.2 | D-014(수명 기계 `user_message.content`) · 발행기·송신기 입력을 세션 이벤트로 — 조정자의 발행 자리(`turn-coordinator.ts` `emit`)에서 옛 이벤트 + 받은 ACP(지금 짝)를 세션 이벤트로 만들고(송신기의 `processorFact` · `fromAcp` 를 옮김), 송신기는 세션 이벤트에 묶음 키(D-012)만 매긴다 | 골든 green |
| r1.3 | 조정자가 세션 이벤트를 받는다 — 만드는 일을 처리기의 조정자 출구로 옮기고 조정자 분기 19 를 세션 이벤트 · ACP 갱신 종류로 | 골든 green |
| r1.4 | 처리기가 받은 ACP 만으로 세션 이벤트를 만든다(§20 §10-A 자리 · D-005 기본값 · D-014 글) — `eventBatches` · 다리(`acpOwners` · `OO_ACP_FLUSH`) · 짝 장치(`acp-received.ts` · `takeAcp`) 삭제 · 어댑터 사설 `HarnessEvent` | 골든 green · 포트는 ACP 만 |
| r1.5 | 백그라운드(D-007) | 골든 green |
| r1.6 | 공유 옛 타입 · 퇴역 대응표 삭제 · 비보호 시험·표본 이전 · T2 문서 | IT-01 · AT-01 green · 시험 typecheck red 는 44 뿐 → 계획된 반환 |

- 턴을 합쳐도 되지만 자르는 자리는 이 경계 순서를 따른다. S-12 판(§19-S 의 44)은 번호만 ΔV4 로 밀린다.

## 23. ΔV4 — r1.2.1 PLAN_GAP 정정 · 진행 방식 결정(설계 턴, 2026-12-17)

판정: r1.2.1 의 두 막힌 자리(발행 4단계가 같은 옛 이벤트 객체를 나눠 씀 · 짝 장치가 slice 를 건너려면 구조적 포트가 필요)는 동작을 바꾸지 않는 내부 배선이다. 같은 종류의 PLAN_GAP 이 네 번 반복된 원인은 이전 차례·내부 배선을 plan 규범 행으로 적은 데 있다(§20~§22 의 차례 표). 사용자가 진행 방식을 정했다(D-018): plan 은 끝 상태 계약과 턴마다 지킬 조건만 규범으로 두고, 차례·임시 포트·이전 순서는 구현자가 고른다.

| r1.2.1 항목 | 판정 | 처리 | 근거(관측) |
|---|---|---|---|
| 정정 1 — D-014 자리는 이미 있다 | 받음 — 설계자 오류(§20 §10-A "새로" · §22 "D-014 는 r1.2"). 검색 출력이 `acp-lifecycle.ts:141` 을 건너뛰었다 | D-014 는 그대로 ACTIVE · 할 일 없음(소비자는 처리기가 ACP 로 세션 이벤트를 만들 때) | `acp-lifecycle.ts:141` `if (signal.content) update.content = signal.content`(`72022aef6`, 0347) |
| 막힌 자리 1 — 발행 입력이 네 단계 공용 | 구현자 몫(D-018) — 예: 발행 입력 쌍 · `stashed` 키 이전 | 설계 대비 차이로 적는다 | `turn-coordinator.ts:144-146` · `bootstrap.ts:512-516` · `persistence-sender.ts:87·399·622` |
| 막힌 자리 2 — `takeAcp` 짝의 slice 교차 | 구현자 몫(D-018) — 예: 조립(`bootstrap.ts`)이 구조적 포트로 주입(`app/src/AGENTS.md` 교차 해소책 2·3) | 설계 대비 차이로 적는다 | `bootstrap.ts:243` · `session-runtime.ts:434` |
| title 판정(`session.updated` · `telemetry`) | 구현자 몫 — 제목 생성 시점이 기준 트리와 같으면 된다 | 설계 대비 차이로 적는다 | `bootstrap.ts:512-516` |

| ID | 결정 | 이유/조건 |
|---|---|---|
| D-018 | 규범은 끝 상태 계약(ACTIVE 결정 · §20 §10-A ACP 자리 · D-012 묶음 키 · 보호 시험 · 골든 · `gate.json`)과 턴마다 지킬 조건(골든 green · 생산 `typecheck:node`·`typecheck:web` 0 · lint 0(slice 규칙) · 보호 사본 원본과 같음)뿐이다. 턴 자르기 · 임시 포트·어댑터 · 이전 순서 · 내부 배선은 구현자가 고르고 `[구현자 기입]` 설계 대비 차이에 축별(만료 · 공유 · 재진입 · 다른 무효화)로 적는다. §20~§22 의 차례 표는 참고다. PLAN_GAP 은 끝 상태 계약이나 턴 조건을 지킬 수 없을 때만이다. 라운드 1 끝 조건(D-002 · §11)은 그대로 — IT-01 · AT-01 green · 시험 typecheck red 는 §19-S 의 44 뿐 → 계획된 반환 | 사용자 2026-12-17(AskUserQuestion) · PLAN_GAP 네 번의 원인 |

- D-017(이전 차례)은 D-018 이 대체한다. S-12 판은 계획된 반환 뒤의 설계 턴이 한다(번호는 그때 붙인다).

## 24. ΔV5 — r1.3.3 PLAN_GAP 정정(설계 턴, 2026-12-18)

판정: r1.3.3 의 (a)는 설계자 누락이다 — D-007 은 백그라운드 사실을 이름 수준(ADR-015 표)으로만 잇고 값이 사는 칸을 적지 않았으며, §8 의 "0356 갱신(있음)"은 필드 수준에서 틀렸다. 0356 ACP 갱신은 작업의 존재·종류·끝(터미널 · `task:` 도구 호출 · 하위 세션 · 목록)만 싣고, 패널과 기록이 쓰는 사실(작업 패치 · 호출 · 연결 · 멈춤 요청 · 수신 원천 `source`)은 ACP 에 자리가 없다. ADR-027 결정 1(ACP 값과 `_meta` 에 없는 값은 `oo`)대로 사실을 `oo.backgroundFact` 에 싣는다(D-019 — 구현자가 시도한 모양과 같다).

| r1.3.3 항목 | 판정 | 처리 | 근거(관측) |
|---|---|---|---|
| (a) 사실의 칸 · `SessionEventOoValues` 변경 허용 | 받음 — 설계자 누락 | D-019 · 새 보호 시험 IT-03 · [`prototype-dv5.patch`](prototype-dv5.patch)(타입만). 0360 IT-02 의 `session.task` · `session.state` 두 줄은 이 칸으로 red 가 된다 — §19-S 판(계획된 반환 뒤)에서 D-019 표로 다시 쓰며 그때까지의 red 는 계획된 것이다 | `acp-content.ts:292-361` · `background-task.ts:22-99` · 시제품에서 0360 IT-02 만 red(표본 20 · 28 줄) |
| (b) 표본 이전 시점 | 이미 정해짐 — 보호 시험(원본 · 사본 · 그 안의 표본)은 설계자만 고친다(S-12 · D-002 · D-018). 비보호 표본(`contract-background-events.testfixture.ts` · `contract-persistence.testfixture.ts` 등)은 구현자가 라운드 1 안에서 차례를 정한다 | 없음 | §19-S · D-018 |
| (c) `session-events.ts` 는 타입만 | 구현자 몫 — 규칙은 그대로(0345 IT-02). 변환은 다른 모듈에 둔다(예: `background-task.ts`) | 설계 대비 차이로 적는다 | `session-events.contract.test.ts:156-166` |
| (d) 원본 기록의 저장 자리 | 구현자 몫 — 원본은 세션 이벤트가 아니고 창으로 가지 않는다. 별도 내부 요청(`provider.record`)은 그 계약과 맞다 | 설계 대비 차이로 적는다 | `030-acp-sdk-complete.md:20·38` |
| (e) 이름 일괄 치환 보류 | 구현자 세션의 승인 문제 — 새 이름은 D-019 가 정한다(`BackgroundFact`) | 없음 | — |

### D-019 — 백그라운드 사실의 자리(끝 상태 계약)

| 칸 | 끝 상태 |
|---|---|
| 사실 타입 | `BackgroundFact`(`src/shared/background-task.ts`) — 지금 `BackgroundEvent` 와 같은 모양(봉투 `sessionId` · `source` + 다섯 종류, `type` 문자열 그대로). 기록 행 `payload_json` 이 이 JSON 이다 |
| 포트 | 어댑터가 낸 사실(task · snapshot · call)은 ACP 확장 갱신 `_com.orcinus-orca/background_fact` 로 건넌다 — 몸통 `{ sessionUpdate, fact }`, 알림 `sessionId` = `fact.sessionId`. 처리기(connection) · 제어기(control)가 만드는 사실은 포트를 건너지 않는다 |
| 세션 이벤트 | task · call · control → `session.task`, snapshot · connection → `session.state` — `{ type, sessionId: fact.sessionId, oo: { backgroundFact: fact } }`, ACP 값 없음. `SessionEventOoValues` 는 이 두 칸만 더한다(IT-03) |
| 경로 | 사실 세션 이벤트는 백그라운드 경로(창 `oo:chat:backgroundEvent` · 기록 `provider.event`)로만 간다 — 턴 저장 스트림 · `oo:chat:event` 로 가지 않는다 |
| 기록 | 데이터 호스트는 `oo.backgroundFact` 로 지금과 같은 행을 쓴다(`event_type` = `fact.type` · `event_key` = `backgroundJournalKey(fact)` · `payload_json` = 사실 JSON). 읽기는 사실 열이다 |
| 창 | `backgroundStore` 는 받은 세션 이벤트의 `oo.backgroundFact` 를 지금 규칙(`applyBackgroundEvent`)으로 적용한다 — 패널 상태는 기준 트리와 같다(D-008) |
| 그대로 | 0356 ACP 갱신(터미널 · `task:` 도구 호출 · 하위 세션 · 목록) · 원본 기록(`_com.orcinus-orca/provider_message`, 저장만) |
| 문서(T2) | ADR-027 결정 1 의 `oo` 칸 목록과 ADR-030 결정 5 에 `oo.backgroundFact` 를 적는다 |

| ID | 결정 | 이유/조건 |
|---|---|---|
| D-019 | 백그라운드 사실은 세션 이벤트의 `oo.backgroundFact` 에 산다 — 위 표. 사실 타입 `BackgroundFact` 는 기록 행 모양 그대로이고, 포트는 확장 갱신 `_com.orcinus-orca/background_fact` 다 | ADR-027 결정 1 · ADR-015 표 · D-007 · ADR-030 결정 5 · 사실이 ACP 에 자리가 없음(`acp-content.ts:292-361`) |

### V 증분(ΔV5)

| 노드 | 시험 / AC | 동작 기준 | 보호 시험 | 경로 |
|---|---|---|---|---|
| AR-03(NEW) | IT-03 / AC6 | task · call · control 사실은 `session.task`, snapshot · connection 사실은 `session.state` 의 `oo.backgroundFact` 에 ACP 값 없이 실리고, 두 칸이 사실 전부를 나눠 가지며, 사실의 모양은 기록 행(봉투 · 다섯 종류의 필드)과 같다 | `tests/background-fact.contract.test.ts` → `app/src/shared/background-fact.contract.test.ts` | 어댑터 사실 → 확장 갱신 → 처리기 → 세션 이벤트 → 창 `oo:chat:backgroundEvent` · 기록 `provider.event` → 데이터 호스트 행 |

- pair: VP-04 = AR-01 · AR-02 · AR-03 ↔ IT-01 · IT-02 · IT-03(REQUIRED · T1) — `gate.json` 에 더했다. 핵심 자리 · 변이는 더하지 않는다: 칸은 타입이라 항 변이 대상 줄이 없고, task ↔ state 맞바꿈은 IT-03 의 `type` 핀이 잡는다.
- 선언 경계: IT-03 은 타입 자리만 본다. 창 · 기록이 사실을 세션 이벤트로 감싸 싣는지는 AT-01(IPC 계약 행) · IT-01(`BackgroundEvent` 없음) · verify diff 가 본다.
- 실측: IT-03 은 기준 트리(`7e6f882ae`)에서 red(진단 5 — `BackgroundFact` 없음 · 두 칸 없음), 시제품에서 1/1 · 0359 IT-02 · 0345 IT-02 · `background-task.test.ts` green · 생산 `typecheck:node` · `typecheck:web` 0. VP-04 에 3.7 s 를 더해 T1 게이트는 약 45 s(직전 r1.3.1 34 s).

### 남은 옛 이름 소비처의 자리 대조(재발 방지)

판정: 호스트 간 소비처 가운데 필드 수준 자리가 없던 것은 백그라운드 사실뿐이었다 — 나머지는 §10-A · D-003 · D-006 · D-016 에 자리가 있고 독립 타입 이름만 남는다(구현자 몫).

| 소비처(생산 소스) | 옛 이름 | 끝 상태 자리 |
|---|---|---|
| 창 `backgroundStore.ts` · 전송 `transport/oo.ts` · `api/bridge.ts` · `api/ipc.ts` · 노드 `infra/ipc/send.ts` · 발행기 `route: 'background'` | `BackgroundEvent` | D-019(이번) |
| 데이터 기록 `history/writer.ts` · `db/background-task-queries.ts` | `BackgroundEvent` · `ProviderMessageEvent` | D-019(이번) · D-007(원본) |
| 데이터 사용량 `usage/tracker.ts:56` | `telemetry` 의 `usage` 타입 | §10-A `usage_update` `_meta` — 독립 타입만 |
| 데이터 `history/tool-call-payload.ts:12` | `tool.call.started` 필드 타입 | 저장 세션 이벤트(0359) — 독립 타입만 |
| `shared/message-id.ts:12` · 발행기 계약 `contracts/session-publisher.ts` | `NormalizedEvent` | §8(세션 이벤트 기준) · D-006 · D-016 |
| 어댑터 포트 `node/adapters/common/types.ts` · `recovery.ts` | `ProviderMessageBatch` · `eventBatches` | D-003(지움) · §10-A |
| 예약 `session-runtime.ts:1151` | `session.schedules` 옛 이벤트 | §10-A 확장 `_com.orcinus-orca/schedules` |

## 25. 설계자 응답 — r1.4 발견(2026-12-18)

판정: r1.4 는 PLAN_GAP 이 아니다 — 게이트 red 는 IT-01 하나(라운드 1 끝 조건)이고 IT-03 · AT-01 은 green 이다([r1.4](evidence/gate/r1.4.md)). 발견 (a)~(c)에 답하며 규범 행 · 보호 시험 · `gate.json` 은 바꾸지 않는다.

| r1.4 발견 | 답 | 근거(관측) |
|---|---|---|
| (a) 0346 ST-01 보호 사본 수정과 되돌림 | 공유 브랜치에는 영향이 없다 — 사본은 원본과 같고 r1.4 는 그 파일을 바꾸지 않았다. 이 사본의 시험 typecheck red 2 는 §19-S 안이라 계획된 반환 뒤 S-12 로 고친다 | 원본 · 사본 해시 `517fed94…` 같음 · 마지막 변경 `e9fbff078`(0346) · §19-S 0346 행 |
| (b) 조용한 버림 — 구독 경계 | 구현자 몫(D-018). 권고: 창 채널 페이로드 타입을 `oo.backgroundFact` 가 필수인 모양으로 좁힌다(D-019 경로 — 이 채널은 사실 세션 이벤트만 싣는다). 풀이가 undefined 를 낼 수 없으면 구독 경계를 모을 필요가 없다 | `background-session-event.ts` `BackgroundSessionEvent`(지금 `oo` 선택) · `chatStore.ts` · `nativeResourceState.ts` |
| (c) 고친 시험 다섯의 보호 여부 | 보호가 아니다 — 어느 `gate.json` 의 `protectedTests` 에도 없고 앞 handoff 의 pair 시험이다(0331 · 0341 · 0344 · 0346 · 0359). 단언의 뜻을 지킨 이전이면 구현자가 고치고, 약해졌는지는 verify 가 diff 로 본다 | `docs/handoff` · `docs/archive` 의 `gate.json` 전수 |

## 26. ΔV6 — r1.6 PLAN_GAP 정정(설계 턴, 2026-12-18)

판정: r1.6 PLAN_GAP 은 설계자 누락이다 — §19-S 는 옛 이름 13개를 식별자로 쓰는 보호 원본만 셌고, 옛 이벤트 종류를 문자열로 관찰하거나 지운 옛 진입점 모양에 기대는 보호 원본을 빠뜨렸다. 목록 밖 보호 사본이 red 면 라운드 1 끝 조건을 지킬 수 없으므로 구현자의 정지는 규칙대로다. 두 기준(종류 문자열 검색 · 지금 트리의 시험 typecheck)으로 다시 세어 7 을 더하고(합 51), 같은 부류가 늦게 드러나도 멈추지 않게 D-020 을 둔다.

| r1.6 항목 | 판정 | 처리 | 근거(관측) |
|---|---|---|---|
| (a) 0354 AT-01 ↔ 세션 이벤트 어휘 | 받음 — §19-S 누락. 제품 변경은 없다: 시험의 분류가 옛 어휘다(모델 출력 = `message.delta` · `message.completed` · `message.reasoning`, 세션 확정 = `session.updated`) | 안 B 의 뜻으로 §19-S 판에서 다시 쓴다 — 세션 확정 = 세션 패치를 실은 `session.info`, 모델 출력 = ACP `agent_message*` · `agent_thought*` 인 `session.message`. 안 A(echo 순서 변경)는 받지 않는다 — 저장 · 화면 골든이 기준 트리와 같고(D-008) 화면의 사용자 메시지는 입력마다 하나다. 안 C 도 받지 않는다 — 0354 의 뜻(커밋은 세션 확정 뒤 · 첫 모델 출력 앞)은 그대로 유효하다 | 원본 `claude-insertion-confirm.test.ts:78·161` · HEAD 첫 실패 `expected -1 to be greater than or equal to 0`(세션 확정 자리) · VP-02 · VP-03 · 0354 ADR 시험 33/33 green(HEAD `56a14edc1`) |
| (b) 보호 사본 수정 실수 | 공유 브랜치 영향 없음 — 훅이 막았고 사본은 원본과 같다 | 없음 | 구현 보고 |
| (c) 보류 목록 | 구현자 몫 — 해당 시험 20 파일 모두 보호가 아니다 | 없음 | `gate.json` 전수 대조 |

### §19-S 더함(ΔV6 · 합 51)

| handoff | 사본 | 깨지는 까닭 |
|---|---|---|
| 0333 | `app/src/agent/app/claude-input.cli.integration.test.ts` | `runtime.send` 출력(세션 이벤트)을 `error` · `session.updated` · `telemetry` 로 거른다 |
| 0342 | `app/scripts/e2e/claude-context-window.cli.integration.test.ts` | 같음(`error` · `telemetry` 의 `usage`) |
| 0342 | `app/scripts/e2e/claude-live-channel.cli.integration.test.ts` | 같음(`error` · `session.updated` · `telemetry`) |
| 0352 | `app/scripts/e2e/claude-acp-config.cli.integration.test.ts` | 같음 |
| 0353 | `app/src/agent/app/chat-turn/claude-acp-prompt.test.ts` | 지운 옛 포트 모양 `LiveTurn.acp` |
| 0354 | `app/src/agent/app/chat-turn/claude-insertion-confirm.test.ts` | 발행 turn 경로를 옛 종류 문자열로 분류한다 |
| 0354 | `app/src/agent/app/chat-turn/opencode-insertion-confirm.test.ts` | 같음 — 또 지금은 세 사례의 `send` 가 끝나지 않는다(60 s 시간 초과 × 3) |

- 셈 1 — 종류 문자열([`s12-census.mjs`](s12-census.mjs)): 새 어휘에 없는 옛 종류 문자열을 쓰는 보호 원본 42 중 §19-S 밖 14. 그중 8 은 깨지지 않는다 — ACP 끝 사유 · 화면 오류 파트의 `'error'`(4) · 지운 이름의 부정 목록 · 가짜 API 서버의 오류 응답 · 두 길을 다 받는 0359 표본 · 0354 ADR 문서 대조(HEAD green). 나머지 6 이 아래 표의 CLI 4 · 0354 둘이다. 이 커밋 뒤 다시 돌리면 밖은 그 8 뿐이다.
- 셈 2 — 지금 트리의 시험 typecheck(`npx tsc -p tsconfig.test.json --noEmit`): 오류 108 파일 중 보호 사본 42, §19-S 밖 5(위 CLI 4 · 0353). 0354 둘은 타입이 맞고 실행에서만 깨진다. 위 7 은 두 셈의 합집합이다.
- 0354 AT-02 의 `send` 멈춤은 어휘가 아니라 동작이다(분류는 `send` 뒤에 한다). 라운드 1 끝 보고에 원인을 적는다 — 생산 경로면 구현자가 고치고, 표본 서버가 옛 진입점에 기대면 §19-S 판이 고친다.

| ID | 결정 | 이유/조건 |
|---|---|---|
| D-020 | §19-S 의 기준은 "끝 상태에서 옛 어휘에 기대어 깨지는 보호 시험"이다 — 옛 식별자 · 옛 이벤트 종류 문자열 · 지운 옛 진입점 모양. 이 부류가 §19-S 밖에서 늦게 드러나면 PLAN_GAP 이 아니다: 구현자는 `[구현자 기입]` 에 사본 · 첫 오류 · 어휘 대응 근거(작업 트리에서만 확인하고 되돌린 대응본이 green 등)를 적고 계속하며, 설계자가 계획된 반환 뒤 §19-S 판에 더한다. 어휘를 대응해도 red 면 구현자 결함이다. 라운드 1 끝 조건의 "44"는 "§19-S 전체"로 읽는다 | 식별자만 센 목록이 7 을 놓쳤다 · D-018(PLAN_GAP 은 끝 상태 계약을 지킬 수 없을 때만) · D-002 |

## 27. ΔV7 — r1.7.1 · r1.7.2 설계 질문 응답(설계 턴, 2026-12-18)

판정: 두 보고는 PLAN_GAP 이 아니고(보드 `impl/IN_PROGRESS` · 게이트 r1.7.1 PASS) 설계 질문 다섯과 구현자가 더한 `_meta` 두 자리가 있다. 넷은 이미 있는 계약으로 닫히고, 하나(`acp-oo-meta.ts` 자리)는 설계자 오류라 D-021 로 고친다.

| 질문 | 판정 | 처리 | 근거(관측) |
|---|---|---|---|
| (r1.7.1 c) `input.echo` 의 `nativeMessageId` 자리 | 공백 아님 — 삽입 `user_message.messageId` 가 하네스 native id 다(§10-A `input.echo` 행 · 0354 D-001). Claude 는 넘긴 SDK 사용자 메시지 uuid, OpenCode 는 넘겨 저장된 `msg_` id 이고, 처리기는 이미 `prompt.accepted` 의 `oo.nativeMessageId` 로 싣는다 | 구현자: `native-storage` 보조의 "임시 · 근거 없음" 주석을 바로잡는다 | `opencode/v1/acp-signals.ts:70` · `message-id.ts` · `session-runtime.ts` `insertedEvent` |
| (r1.7.1 e) (m) 배치 2건 | `acp-oo-meta.ts` 는 설계자 오류 — D-005 가 `src/shared` 에 뒀으나 값으로 닿는 호스트는 에이전트 호스트뿐이다 → D-021. `session-facts.ts` 는 구현자 파일이라 구현자가 `src/agent/` 아래 레이어 규칙에 맞는 자리로 옮긴다 | D-021 · `gate.json` · AT-01 경로 | `check-ui-thread` (m) 2건 · `ui-thread-rules.mjs` (m) 은 닿는 파일의 예외 칸이 없다(`unreached` 만) |
| (r1.7.2 a) 기대값 `telemetry` ↔ `session.state` | 공백 아님 — `SessionRuntime.send` 는 세션 이벤트를 낸다(D-016). `telemetry` 의 후계는 `session.state` 다(ADR-015 표 · §10-A — `usage_update` 와 idle `state_update`). 기대값을 새 어휘로 옮기고, 시험 입력의 하네스 모양은 보조가 ACP 로 바꾸므로 그대로 둬도 된다 | 구현자 | `session-runtime.ts:595` · ADR-015 표 |
| (r1.7.2 b) 스트림 끝의 `close` 책임 | 공백 아님 — 처리기다(D-008 동작 보존). 기준 트리에서 채널 스트림이 끝나면(자연 종료 · 오류) 처리기가 `retireChannel` 로 `live.close()` 를 부르고 채널 상태를 내린다. 바뀌는 것은 끝 신호의 원천(배치 순회 끝 → 채널 끝 신호)뿐이고 원천은 구현자 몫이다(D-018) | 구현자 | 기준 `520ae9a37` `session-runtime.ts:947-970 · 1206-1215` |
| (r1.7.1 차이 2) 커밋의 행 번호 · `ids` | 공백 아님 — 버리지 않는다. `message.committed` 의 후계는 `session.message` 와 `prompt.accepted` 이고 행 번호 · `ids` 는 `prompt.accepted` 의 `oo.rowId` · `oo.ids` 다. 시험 보조가 그 칸을 싣고 기대값을 다시 센다 | 구현자 | `turn-coordinator.ts:150-158` · 0360 IT-02 표 |
| 구현자가 더한 `_meta` 두 자리 | 받는다(§10-A 보탬) — 실패 소유 사실 `com.orcinus-orca/failure`(끝 사유 error 인 idle `state_update` · 응답 입력 id · native 메시지 id)와 실행 안 됨의 오류 여부 `com.orcinus-orca/isError`(cancelled 도구 갱신). 옛 `error` · 도구 이벤트에 있던 값이고 §10-A 가 빠뜨렸다 | 기록만 — 시험 · 핵심 자리는 더하지 않는다 | `acp-oo-meta.ts:59·75-90` · `acp-lifecycle.ts:124` · `acp-session-events.ts:49·59` |

| ID | 결정 | 이유/조건 |
|---|---|---|
| D-021 | `acp-oo-meta.ts` 의 자리는 `app/src/agent/adapters/common/acp-oo-meta.ts` 다 — 쓰는 곳(어댑터)과 읽는 곳(처리기 `features/sessions`)이 모두 에이전트 호스트다. 내용은 그대로 옮기고 가져오기 경로 둘만 바꾼다(C1 `22-67` 그대로). UT 와 IT-02 사본도 같은 디렉터리로 가고, ADR-030 의 경로를 고친다. D-005 의 경로 부분을 대체한다 | `check-ui-thread` (m) 배치 규칙 · 시제품 이동에서 IT-02 · UT 16/16 · eslint 0 · `typecheck:node` 0 · (m) 의 `acp-oo-meta` 위반 사라짐(되돌림) |

- `gate.json`: IT-02 사본 · VP-04 · VP-06 · C1 · M1~M3 의 경로를 새 자리로. 동치 두 ID(`TM-acp-oo-meta.ts:32-or*`)는 파일 이름 · 줄이 같아 그대로다. dry-run(시제품 트리) 형식 오류 0 · C1 항 26.
- AT-01: ADR-030 이 담을 경로를 새 자리로(원본 · 사본 함께). 지금은 그 한 사례만 red 다 — 구현자가 ADR-030 을 고치면 green.
- 구현자가 할 일: 모듈 · UT 를 옮기고 가져오는 8 곳을 고친다 · 옛 IT-02 사본을 지우고 원본을 새 자리에 복사한다 · ADR-030 의 경로 셋을 고친다 · `session-facts.ts` 를 `src/agent/` 아래로 옮긴다.

## READY self-review

- Decision Ledger ↔ AC 충돌 0 — D-003·D-004·D-009 ↔ AC4 · D-005 ↔ AC5 · D-006·D-007·D-008 ↔ AC2·AC3 · D-010 ↔ AC1 · D-001·D-002 ↔ §19-S · §11 끝 조건.
- 보호 시험 새 3 · 기준 트리에서 red(AT-01 3/3 · IT-01 2/2 · IT-02 모듈 없음) · 시제품에서 IT-02 4/4 · eslint · prettier 0.
- `gate.json` dry-run(시제품 트리) 형식 오류 0 · 시간 분배 합 600 s · `_meta` 운반 줄 census 미분류 0(처리기·송신기는 ΔV1).
- 설계 커밋은 구현 산출을 담지 않는다 — 시제품은 패치 파일로만 둔다.
- ΔV1 — ACTIVE 결정 ↔ AC 충돌 0: D-012 ↔ AC2·AC3(골든 키 열) · D-013 ↔ AC5 · D-014 · D-015 ↔ AC4(포트 ACP 만). IT-02 사본은 원본과 함께 고쳤고 r1 트리에서 철회 사례만 red(4/5) · 시제품에서 5/5 · dry-run 형식 오류 0.
- ΔV2 — ACTIVE 결정 ↔ AC 충돌 0: D-016 ↔ AC2·AC3(골든 · 단일 원천) · AC4(옛 이벤트가 처리기 밖으로 나가지 않음). 보호 시험·AC 변경 없음 · `gate.json` 동치 2 · dry-run 형식 오류 0.
- ΔV3 — ACTIVE 결정 ↔ AC 충돌 0: D-017 ↔ AC2·AC3(턴마다 골든) · AC4(끝 상태 r1.6). 보호 시험·AC·`gate.json` 변경 없음.
- ΔV4 — ACTIVE 결정 ↔ AC 충돌 0: D-018 은 AC·보호 시험·`gate.json` 을 바꾸지 않는다(진행 방식) · D-017 SUPERSEDED.
- ΔV5 — ACTIVE 결정 ↔ AC 충돌 0: D-019 ↔ AC6(IT-03) · AC4(옛 이름 없음) · D-007 · D-008(같은 행 · 패널 상태). IT-03 기준 트리 red(진단 5) · 시제품 1/1 · 생산 typecheck 0 · dry-run 형식 오류 0.
- ΔV6 — ACTIVE 결정 ↔ AC 충돌 0: D-020 은 AC · 보호 시험 원본 · `gate.json` 을 바꾸지 않는다(§19-S 목록과 끝 조건의 읽기). 두 셈은 `s12-census.mjs` · `tsc -p tsconfig.test.json` 으로 재현한다.
- ΔV7 — ACTIVE 결정 ↔ AC 충돌 0: D-021 은 D-005 의 경로만 바꾼다(AC5 · IT-02 단언 그대로). AT-01 원본 · 사본은 경로 한 줄만 바뀌었고 같다 · dry-run 형식 오류 0.

## [구현자 기입] 구현 보고

| 필드 | 내용 |
|---|---|
| 구현 보고 | **부분(IN_PROGRESS · r1 중간 2)** — 완료: 보호 시험 3 사본(`sha256` 원본과 일치 · `3d785ce`) · `acp-oo-meta.ts` 시제품 이식(`9e0c0ca`) · UT `acp-oo-meta.test.ts` 10/10 · 어댑터 SDK `agent()` 앱·처리기 `client()` 연결·`connect`(같은 프로세스) · 배달 경계 `OO_ACP_FLUSH` · 배치별 원천 자리 `acpOwners`(`1922fc9`). 남음: 옛 이름 제거(IT-01) · 처리기·조정자·발행기·송신기 세션 이벤트화(D-006) · 짝 장치 파일 삭제 · 백그라운드(D-007) · 비보호 시험 이전 · T2 문서 |
| 게이트 결과 | 중간 측정(`node node_modules/vitest/vitest.mjs run <쌍>`, 사용자 PC 예산 밖): VP-06 UT 10/10 · VP-05 ST 12/12 · VP-02·VP-03 AT 골든 4파일 30/30 · VP-04 IT: IT-02 green, **IT-01 red**(생산 소스 옛 이름 282건 — `NormalizedEvent` 33파일 · `BackgroundEvent` 20 · `ProviderMessageEvent` 10 · `ProviderMessageBatch` 4 · `eventBatches` 6 · `takeAcp`·`AcpTaken`·`createAcpReceived`·`AcpReceived`·`acpSourceOf` · `RetiredEventSuccessors` 1) · VP-01 AT 문서 미구현(T2). typecheck:node·web exit 0. 전체 `gate.mjs` 는 IT-01 이 red 라 미실행 |
| 설계 대비 차이 | (1) **짝 장치의 객체 동일성 전제는 깨진다.** 같은 프로세스 SDK 연결도 메시지를 `structuredClone` 해 `acpSourceOf` WeakMap 짝이 처리기 쪽에서 사라진다(`node_modules/@agentclientprotocol/sdk/dist/v2/bindings.js`). D-006 의 송신기 키 규칙은 이 전제 위에 있지 않다. (2) 중간 메커니즘: 어댑터가 배치마다 보낸 갱신 개수와 원천 자리(`ProviderMessageBatch.acpOwners`)를 싣고, 처리기는 배달 경계 뒤 `acpReceived.attach` 로 원천 이벤트에 붙인다. 축별: 만료 — 해당(개수가 배달과 어긋나면 다음 배치 갱신이 잘못 붙는다 → 어댑터의 드레인 지점과 배치 yield 가 같은 자리여야 한다, 골든이 막음) · 공유 — 해당 없음(채널당 대기열 하나) · 재진입 — 채널 교체는 `retire()` 가 대기열과 원천 순서를 비운다 · 무효화 — `retire()`. 이 메커니즘은 짝 장치를 대체하는 임시 다리이고 `takeAcp`·`AcpTaken`·`acp-received.ts` 가 남아 IT-01 에 걸린다 |
| Product/UX 파생 검토 | 사용자 대면 변화 없음(D-008 · 골든 30/30). 새 사용자 문자열 없음. 실패 경로(배치 개수 불일치)는 화면에 보이지 않는 내부 상태 — 골든이 잡는 범위 밖이면 발견으로 기록 |
| 발견 · 진입점(ΔV1 입력) | **PLAN_GAP 후보(설계자 확인 필요)**: (a) D-006 · D-003 · D-007 을 한 r1 의 시간 예산 안에 닫기 어렵다 — IT-01 을 만족하려면 coordinator(`features/chat/turn-coordinator.ts` · 20여 분기)·발행기·송신기·백그라운드·테스트 ~60 파일을 세션 이벤트로 옮겨야 한다(D-001 의 10분 게이트 초과 판단 필요). (b) 짝 장치 전제(객체 동일성)의 대안을 D-006 에 명시해야 한다(위 설계 대비 차이 1). 진입점: 처리기 `features/sessions/session-runtime.ts` `connectAgent`(SDK client 연결) · `routeBatch`·`attachAcp` · 송신기 `app/agent-host/persistence-sender.ts` `onTurnEvent`·`fromAcp` · 어댑터 `adapters/claude/adapter.ts` `applyBatchAcp` · `adapters/opencode/v1/channel.ts` `publish` · 백그라운드 `adapters/claude/background.ts` |

### PLAN_GAP — r1 중간 2 (구현자 → 설계자)

구현을 멈추고 설계자에게 돌린다(`AGENTS.md` PLAN_GAP 규칙). 보호 시험·`gate.json`·Decision·AC 는 건드리지 않았다. 사본 3 의 `sha256` 은 원본과 같다.

- **막힌 자리**: VP-04 IT-01(AC4 · AR-01) — 생산 소스의 옛 이름 0. 현재 282건, 46 파일(`scripts/policy/acp-sdk-complete.test.ts` 출력 기준).
- **틀린 가정 1 — 짝 장치의 객체 동일성(D-006 · §9 발행기·송신기 행)**: 설계는 처리기가 받은 ACP 로 세션 이벤트를 바로 만들고 짝 장치를 지운다고 한다. 그러나 같은 프로세스 SDK 연결도 메시지를 `structuredClone` 한다(`node_modules/@agentclientprotocol/sdk/dist/v2/bindings.js` 56 · 76 · 88). 참조 WeakMap 짝(`acpSourceOf`)은 처리기 쪽에서 `undefined` 가 되고, 골든 storage 는 어시스턴트 `messageKey` 가 `null` 로 나왔다(실측).
- **틀린 가정 2 — 포트는 ACP 만(D-003 · §9 어댑터 행)**: 설계는 처리기가 ACP 알림·요청만 받는다고 하지만 `LiveTurn.eventBatches`(`ProviderMessageBatch`)가 여전히 `NormalizedEvent` 배치를 흘린다. 처리기 프레임 판정(`isTerminal` · `isBackgroundScoped` · `session.schedules` · MCP 호출 집계 · `input.echo` 필터)과 조정자의 `ev.type ===` 분기 19개가 이 사실에 기댄다. §10 계약표에는 사실별 ACP·`_meta` 자리가 없다(조정자가 받는 `input.received`·`turn.ended`·`turn.retrying`·`permission.*`·`output.captured` 등).
- **규모(D-001 · §11 T1 · §19 시간 분배)**: 조정자·발행기·송신기·백그라운드·테스트 참조 약 200 파일(grep 개산, 보호 사본 목록과 겹칠 수 있음). T1 의 480초 예산에 들지 않는다는 것이 구현자의 판단이다.
- **현재 중간 결과(증거)**: 배치마다 보낸 갱신 개수와 원천 자리를 싣는 다리(`acpOwners` → 처리기 `attach`). 골든 4파일 30/30, typecheck:node·web 0. 이 다리는 `takeAcp` · `AcpTaken` · `AcpReceived` · `createAcpReceived`(IT-01 이 금지하는 이름)로 남아 있어 그대로는 r1 을 닫지 못한다.
- **설계자가 정할 것**(구현자는 고르지 않는다):
  - 안 A — 짝 장치의 최종 메커니즘: 배치 원천 번호 방식을 정본으로 채택하고 IT-01 금지 이름과 D-006 문장을 고친다.
  - 안 B — 사실 전부를 ACP·`_meta` 로 올린다(D-005 확장). 포트에서 `HarnessEvent` 가 사라진다.
  - 안 C — 그 밖의 방식.
  - 분할(D-001): 예를 들어 r1a = 포트 ACP 정리 + 짝 장치 대체 + 골든(지금 상태), r1b = 옛 이름 제거 · 조정자·발행기·송신기 세션 이벤트화 · 백그라운드 · 테스트 이전 · IT-01. D-002 의 r1 종료 조건(IT-01 포함)을 어느 라운드에 둘지 함께 정한다.
  - §10 에 포트에 남는 사실의 자리 행을 추가한다(안 A 일 때도 필요).

## [구현자 기입] r1.1 — 구현 보고 (ΔV1 뒤 첫 구현 턴 · 부분)

판정: **부분(IN_PROGRESS)** — 어댑터 쪽 §10-A 자리 셋을 실었다. 처리기·조정자의 ACP 전환과 `eventBatches` 삭제는 이번 턴에 하지 않았다(남은 r1.1 항목은 r1.1.1).

| 필드 | 내용 |
|---|---|
| 구현 보고 | 보호 사본 3 `cmp` 원본과 동일 · `git apply prototype-dv1.patch` 적용(`acp-oo-meta.ts` 철회 자리) · `acp-content.ts` `tool.call.retracted` → cancelled + 철회 표지 · `session.updated` → `session_info_update` `_meta` 세션 패치 · `acp-port.ts`·`acp-lifecycle.ts`·`claude/adapter.ts` `ended` 신호가 분류를 싣고 idle 갱신에 `withErrorMeta` · UT `acp-oo-meta.test.ts` 칸 +1(null·category 없음·category 숫자) · `acp-content.test.ts` 철회 기대값에 `_meta` 추가 · eslint --fix(claude/adapter.ts 들여쓰기 포함, 의미 불변) |
| 게이트 결과 | [evidence/gate/r1.1.md](evidence/gate/r1.1.md) · **FAIL** · 35 s / 480 s · 보호 3/3 · pair 4/5(VP-04 IT 7/8 — IT-01 옛 이름 잔존, 미완 항목) · 변이 29 중 red 27 · 핵심 생존 2(`32-or3` · `32-or4`, 아래 동치 후보) · 골든 VP-02·VP-03 30/30 · VP-05 17/17 · VP-06 11/11 |
| 설계 대비 차이 | (1) **D-005 표기 정정**: §10-A·§10 이 `withErrorMeta`·`withSessionMeta` 를 "있음(r1)"으로 적었으나 HEAD 생산 호출은 0이었다(`rg` 확인) — 이번 턴에 붙였다. (2) 메커니즘: 분류는 claude catch 경로에만 있어 `ended` 신호에 옵션 `classified` 를 더했다. opencode 경로는 분류가 없어 `_meta` 가 비고, 처리기는 D-005 대로 끝 사유 error 메시지로 `stream_error`(retryable false)를 쓴다(처리기 미구현). 축별 — 만료: 해당 없음(턴당 idle 한 번) · 공유: 턴 클로저 값 · 재진입: `end()` 가 idle 에서 되돌아가므로 첫 분류만 싣는다 · 무효화: `close()` 의 `cancelled` 는 분류 없음(정상). |
| Product/UX 파생 검토 | 사용자 대면 문자열·상태 변화 없음(골든 30/30). 처리기가 아직 `_meta` 를 읽지 않으므로 화면 영향 0. 범위 밖 메모: 분류 없는 idle 오류의 화면 문구는 처리기 전환 때 정한다(D-005 규칙). |
| 발견 | (a) **동치 후보 2** — `32-or3`(`Array.isArray`)·`32-or4`(`typeof value !== 'object'`) 피연산자 제거: JSON 값 도메인에서 원본과 같다. 확인 실행: 표본 20개(0·문자열·불리언·배열·객체·위반 칸)에서 두 변이와 원본의 결과 차이 0(임시 스크립트, 저장소 밖). gate.json `equivalents` 등록을 설계자에게 요청(구현자는 보호 파일을 바꾸지 않는다). (b) **0351 보호 사본 red 3** — `acp-content.recorded.test.ts`: 철회 cancelled `_meta`(D-013) · 중첩 철회 `_meta`(D-013) · "수명 기계·처리기·창이 맡는 이벤트는 내용 갱신을 내지 않는다"가 `session.updated` 의 `session_info_update`(D-005)와 상충. 설계 결함이 아니라 옛 기대값이다 — ΔV2 가 §19-S 의 0351 사본을 다시 쓸 때 이 3건을 같이 정해 주기를 요청. (c) 기존 red(이번 턴 이전부터, r1 중간 상태): `acp-content.test.ts` 6건(r1 다리 `owner` 필드 — r1.2 에서 다리를 지우며 정리) · `session-runtime.acp-cancel.test.ts` 3건(0357 사본). (d) **typecheck:test 268 오류** — HEAD 에서도 있었다(typecheck:web 이 IT-02 때문에 실패해 `&&` 로 가려져 있었다). 오류는 `acpClient`·`AcpClientPort`·`LiveTurn.acp` 를 쓰는 시험 파일에 있고 이번 턴의 변경 파일에는 없다. r1.1 끝 조건(typecheck 0)은 아직 닫히지 않았다. |

## PLAN_GAP — r1.1 (구현자 → 설계자)

구현을 멈춘다. 보호 시험·`gate.json`·Decision·AC 는 건드리지 않았다. 현재 트리는 커밋 `5a664edc`(r1.1 부분) 그대로다.

- **막힌 자리**: §11-A r1.1 의 "eventBatches 삭제"를 할 수 없다. 옛 이벤트 소비자는 처리기(`session-runtime.ts:1004·1087`)와 송신기(`persistence-sender.ts` `onTurnEvent(turn, ev: NormalizedEvent)`)다. 처리기 판정만 ACP 로 옮기면 송신기 입력이 끊겨 0359 저장 골든이 빨개진다.
- **plan 내부 공백**: §11-A 는 송신기 입력의 세션 이벤트 전환(D-006 "처리기가 세션 이벤트를 바로 만든다")을 r1.1 에도 r1.2 에도 배정하지 않는다. r1.2 는 묶음 키(D-012)와 다리 삭제만 적는다. 그래서 "eventBatches 삭제"와 "r1.1 끝 조건(골든 green)"이 같이 성립하지 않는다.
- **관측**: `eventBatches` 생산 5곳(claude `adapter.ts` 2 · opencode `channel.ts:983` · `mock.ts:59` · `recovery.ts:8`), 처리기 소비 2곳(`session-runtime.ts:1004·1087`). 송신기는 `NormalizedEvent` 인자로 받는다(`persistence-sender.ts:60·573`).
- **설계자가 정할 것** (구현자는 고르지 않는다):
  - 안 1 — 송신기 입력 전환(처리기가 세션 이벤트를 낸다)을 r1.1 에 넣고 eventBatches 삭제와 한 턴에 묶는다. 턴 배치를 다시 짠다.
  - 안 2 — r1.1 에는 옛 이벤트 생산을 처리기 안에 남기고 `eventBatches` 의 자리만 세션 이벤트 배치로 바꾼다. 삭제는 r1.2 로 옮긴다. IT-01 끝 조건은 그대로다.
  - 어느 안이든 §11-A 차례와 D-006 문장을 함께 고친다.
- **함께 정할 것**: (a) 게이트 핵심 생존 변이 `32-or3`·`32-or4`의 동치 등록 — JSON 도메인에서 동치, 확인 실행 표본 20개 차이 0 (r1.1 발견 (a)). (b) 0351 보호 사본 `acp-content.recorded.test.ts` 기대값 3건 — D-005·D-013 과 상충. ΔV2 에서 같이 정한다.

## [구현자 기입] r1.2 — 착수 판정 (PLAN_GAP · 코드 변경 0)

판정: **PLAN_GAP** — r1.2 목록을 그대로 한 턴에 구현하면 골든이 green 인 중간 지점을 만들 수 없고, 어댑터 쪽 전환이 어느 턴에도 배정되지 않았다. 코드는 바꾸지 않았다(트리 = HEAD `7c41dde`).

| 필드 | 내용 |
|---|---|
| 구현 보고 | 코드 변경 0. 이번 턴에 한 일: `app/node_modules` 설치(`ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts` — better-sqlite3 미빌드라 DB 스위트는 돌리지 않았다, 게이트 pair 는 전부 비-DB). 설치 전 첫 게이트 실행은 node_modules 부재로 1 s 에 실패했고 같은 라벨 증거를 덮어썼다. |
| 게이트 결과 | [evidence/gate/r1.2.md](evidence/gate/r1.2.md) · FAIL · 41 s / 600 s · 보호 3/3 동일 · pair 4/6 · 변이 29 중 red 27 · 동치 등록 2(green). 골든 VP-02 15/15 · VP-03 15/15 · VP-05 17/17 · VP-06 11/11. red 는 VP-04(IT-01 옛 이름) · VP-01(AT-01 문서, T2) 뿐이다 — r1.1 과 같다. |
| 설계 대비 차이 | 없음(구현하지 않았다). 설계 대비 발견 네 건은 아래 PLAN_GAP — r1.2. |
| Product/UX 파생 검토 | 사용자 대면 변화 없음(골든 green). 새 문자열·상태 없음. 범위 밖 메모: 분류 없는 idle 오류의 화면 문구는 D-005 기본값(`stream_error`)을 어떻게 보일지 r1.2 설계에서 정한다. |
| 발견 | PLAN_GAP — r1.2 아래 네 건. `npm run typecheck` 268 오류 · 63 파일(TS2339 174 · TS2305 37 · TS2554 28) — r1.1 기록과 같다. |

## PLAN_GAP — r1.2 (구현자 → 설계자)

구현을 멈춘다. 보호 시험·`gate.json`·Decision·AC 는 건드리지 않았다.

- **막힌 자리 1 — 어댑터 출력 전환이 §11-A 어느 턴에도 없다(plan 내부 공백).** D-003 은 어댑터 출력을 ACP 하나로 하고 하네스 해석의 중간 표현을 사설 `HarnessEvent` 로 둔다(T1 범위에 있음). 그런데 ACP 를 만드는 `app/src/agent/adapters/common/acp-content.ts:93` `map(events: readonly NormalizedEvent[])` 와 하네스 해석 `app/src/agent/adapters/claude/map.ts:368` `claudeToNormalized(): NormalizedEvent[]`(OpenCode `v1/map.ts`·`activity.ts` 도 같다)는 옛 이벤트를 입출력으로 쓴다. r1.2 의 "`eventBatches` 삭제"는 이 전환이 먼저여야 성립하는데, 그 전환을 배정한 행이 없다.
- **막힌 자리 2 — D-014(`user_message` 글)가 어느 턴에도 없다.** §10-A 는 `input.received` 글을 `user_message.content` 로 싣는다고 "새로"라고 적었다. 실제 `app/src/agent/adapters/common/acp-lifecycle.ts:133-135` 는 `{ sessionUpdate: 'user_message', messageId }` 만 낸다. r1.1 은 이 자리를 건드리지 않았고(diff: `acp-lifecycle.ts` 는 종료 분류만), r1.2 목록에도 없다.
- **규모 — r1.2 는 한 턴에 닫히지 않는다(관측).** 처리기 `session-runtime.ts` 1616줄(옛 이벤트 판정 7곳 · 다리 · 짝 장치) · 조정자 `turn-coordinator.ts` 701줄(`ev.type` 분기 19) · 송신기 `persistence-sender.ts` 808줄(분기 37) · 비보호 시험 97 파일이 `NormalizedEvent` 를 import 한다. 출력 타입이 처리기 → 조정자 → 송신기로 한꺼번에 바뀌어, 골든이 green 인 중간 지점을 이 설계로는 자를 수 없다(§11-A "턴마다 골든 green" 과 충돌).
- **§10-A "있음" 열 — 행별 대조 안 함.** 확장 상수는 있다(`acp-extensions.ts:21` schedules · `:28` output_captured). 나머지 "있음" 행은 `map.ts` 출력과 대조하지 않았다 — 설계자가 행마다 확인해야 한다.
- **설계자가 정할 것** (구현자는 고르지 않는다):
  - 안 1 — 턴 추가: 옛 이벤트 계약은 그대로 두고 HarnessEvent 이름·위치 이전 · `acp-content` 입력 전환 · D-014 를 먼저 한 턴(골든 green 유지). 그다음 r1.2 = 처리기·조정자·송신기 전환과 `eventBatches`·다리·짝 장치 삭제.
  - 안 2 — r1.2 를 처리기 → 조정자 → 송신기 세 턴으로 나눈다. 각 중간에 옛 이벤트와 세션 이벤트가 함께 흐르는 시기가 생기므로, 그 공존을 D-003 과 어떻게 맞출지 정해야 한다.
  - 함께: typecheck 허용 범위(r1.2·r1.3 까지 `typecheck:test` 적색을 허용하는지 — §19-G 의 r1.1 끝 조건 "typecheck 0"은 닫히지 않았다), D-014 를 소유할 턴.

## [구현자 기입] r1.2.1 — 구현 보고 (PLAN_GAP · 코드 변경 0)

판정: **PLAN_GAP** — r1.2 는 설계 결정 없이 끝까지 구현할 수 없다. 코드는 바꾸지 않았다(트리 = HEAD `39d60df`).

| 필드 | 내용 |
|---|---|
| 구현 보고 | 코드 변경 0. `app/node_modules` 설치(`ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts`). 보호 사본 3 `cmp` 원본과 동일. D-014 자리는 HEAD 에 이미 있다(정정 1). |
| 게이트 결과 | [evidence/gate/r1.2.1.md](evidence/gate/r1.2.1.md) · FAIL · 39 s / 480 s · 보호 3/3 동일 · pair 4/5 · 변이 29 중 red 27 · 동치 2(green). 골든 VP-02 15/15 · VP-03 15/15 · VP-05 17/17 · VP-06 11/11. red 는 VP-04(IT-01 옛 이름 282건, `expected [ …(282) ] to deeply equal []`) 하나다. VP-01 은 T2 라 이 게이트에 없다. |
| 설계 대비 차이 | 없음(구현하지 않았다). |
| Product/UX 파생 검토 | 사용자 대면 변화 없음(코드 변경 0). 새 문자열·상태 없음. |
| 발견 | PLAN_GAP 두 건(아래). `npm run typecheck:node` · `typecheck:web` exit 0. `typecheck:test` 는 이번 턴에 돌리지 않았다. |

## PLAN_GAP — r1.2.1 (구현자 → 설계자)

구현을 멈춘다. 보호 시험·`gate.json`·Decision·AC 는 건드리지 않았다.

- **정정 1 — D-014 는 HEAD 에 이미 있다.** r1.2 PLAN_GAP 의 "`acp-lifecycle.ts:133-135` 는 messageId 만 낸다"는 관측이 틀렸다. `inserted` 신호의 `content` 를 `user_message.content` 로 싣는 줄은 `acp-lifecycle.ts:141` 이고 `725c55b`(2026-12-15, 0362 이전)에서 왔다. 하네스 입력 글은 `claude/acp-signals.ts:99·103` · `opencode/v1/acp-signals.ts:70·75` 가 싣는다. 대응 시험 `acp-lifecycle.stages.test.ts` 가 `content` 입력을 쓴다(:77·:95). D-014 의 "첫 조각"은 구현할 것이 없다. 소비자는 r1.4 대로다.
- **막힌 자리 1 — 발행 입력을 바꾸면 네 단계가 함께 바뀐다.** ΔV3 r1.2 는 `turn-coordinator.ts` `emit` 에서 세션 이벤트를 만든다고 한다. 그런데 `emit` 이 넘기는 `publish({ route: 'turn', event: ev })`(`turn-coordinator.ts:144-146`)는 같은 `NormalizedEvent` 객체를 persist(`sender.onTurnEvent`) · title(`bootstrap.ts:512-516`, `session.updated`·`telemetry` 판정) · relay(`sender.relay`, `persistence-sender.ts:399` `stashed.get(ev)`) · sendChat(`toScreenEvent` 옛 타입 switch, `persistence-sender.ts:87`)이 나눠 쓴다. persist 는 `stashed.set(ev, screenEvents)`(`:622`)로 중계 결과를 객체 동일성에 실어 넘긴다. 발행 입력만 세션 이벤트로 바꾸면 네 단계가 전부 바뀌므로 r1.2 한 턴에 골든 green 을 보일 수 없다.
- **막힌 자리 2 — `takeAcp` 짝을 조정자가 쓸 수 없다.** 짝은 `bootstrap.ts:243`(`turn.live.takeAcp`) → `session-runtime.ts:434` 로 `features/sessions` 에 있고, 조정자는 `features/chat` 이다. slice 교차 import 는 lint error 이므로 조정자는 구조적 포트를 주입받아야 한다. §10·§22 어디에도 이 포트 행이 없다.
- **설계자가 정할 것** (구현자는 고르지 않는다):
  - 안 1 — 발행 입력을 `{ 옛 이벤트, 세션 이벤트 열 }` 쌍으로 바꿔 persist·title·relay·sendChat 이 쌍을 받게 한다. `stashed` 키를 쌍으로 옮긴다. 골든 green 유지 여부는 설계자가 판정한다.
  - 안 2 — `takeAcp` 를 조정자 포트로 주입한다(조립 `bootstrap.ts` 가 `turn.live.takeAcp` 를 넘김). 동작 불변이라 골든이 바로 green 이다.
  - 분할 — 예: r1.2a = 안 2(동작 불변) · r1.2b = 안 1 과 변환 이동. 배치는 설계자가 정한다.
  - title 판정(`session.updated`·`telemetry`)을 세션 이벤트 기준으로 바꿀지 옛 타입을 유지할지 함께 정한다.
- **관측**: HEAD 에서 골든 4파일 green · IT-01 282건 red. r1.2 PLAN_GAP 의 측정과 같다.

## [구현자 기입] r1.3 — 구현 보고 (착수 분석 · 코드 변경 0)

판정: **부분(IN_PROGRESS)** — 코드를 바꾸지 않았다. 이번 턴은 r1.3 의 첫 구현 조각을 고르고 결합을 적었다. 다음 구현 턴이 원본 메시지부터 이어 간다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | 코드 변경 0(트리 = HEAD `c577ade`). `app/node_modules` 설치(`ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts` · DB 스위트 미빌드). 보호 사본 3 은 게이트 ① 에서 원본과 같다. |
| 게이트 결과 | [evidence/gate/r1.3.md](evidence/gate/r1.3.md) · FAIL · 37 s / 480 s · 보호 3/3 동일 · pair 4/5 · 변이 29 중 red 27 · 동치 2(green). 골든 VP-02 15/15 · VP-03 15/15 · VP-05 17/17 · VP-06 11/11. red 는 VP-04(IT-01 옛 이름 282건) 하나다 — r1.2.1 과 같다. |
| 설계 대비 차이 | 없음(구현하지 않았다). |
| Product/UX 파생 검토 | 사용자 대면 변화 없음(코드 변경 0). 새 문자열·상태 없음. |
| 발견 | 착수 분석 네 건(아래). PLAN_GAP 아님 — 내부 배선은 D-018 대로 구현자가 고른다. |

### 착수 분석 — 다음 구현 턴이 쓸 결합

1. **원본 메시지(`ProviderMessageEvent`) 이전은 처리기 상태 둘을 같이 옮긴다.** `session-runtime.ts` `routeProviderEvents`(:1185-1200)는 비-replay 원천으로 `providerSource`·`providerSessionId` 를 정하고 `delegate.onProviderEvent` 를 부른다. 확장 알림으로 옮기면 두 자리를 같은 순서로 채워야 한다. `background-controller.ts:77-84` 의 `provider.message` 는 저장만 하고 추적·방송은 없다. 골든 `storage.golden.json` 의 `background: []` 는 이 경로를 잠그지 않는다 — 단위 시험이 잠근다.
2. **송신기 `onTurnEvent` 은 옛 이벤트 객체를 고친다.** `keyEvent` 가 `ev.messageKey ??=` 를 쓰고, 답이 있는 질문 도구는 `ev.result` 를 다시 쓴다(`persistence-sender.ts:~ 594-600`). `stashed`(WeakMap · 객체 동일성)가 저장과 중계를 잇는다. 세션 이벤트 생산을 조정자 발행 자리로 옮기려면 이 둘을 같은 객체 위에서 같은 순서로 실행해야 한다.
3. **짝 장치 drain 규칙.** `onTurnEvent` 은 `state.failed`·`error.failure` 에서 `takeAcp` 보다 먼저 반환한다(`persistence-sender.ts:~ 589`). 드레인을 앞으로 옮기면 실패 턴의 ACP 큐가 다음 턴으로 넘어가 순서가 바뀐다. 이 조건을 그대로 복제하거나, 바꾸면 설계 대비 차이 축(만료 · 공유 · 재진입 · 무효화)으로 적는다.
4. **D-007 의 "같은 DB 행"은 `provider.event` 페이로드 형식을 고정한다.** 데이터 호스트 `background-task-queries.ts` · `writer.ts` 가 그 행을 `backgroundEventKey`(`shared/background-task.ts:256`)로 중복 제거한다. 형식을 바꾸면 기존 행 읽기가 깨진다. 형식 불변으로 이름만 새 어휘로 옮긴다.

**다음 구현 턴(r1.3 이어서)**: 원본 메시지부터 — ① 공유 타입을 `src/shared/` 로 옮기고 새 어휘로 이름 짓는다(형식 불변) ② 어댑터가 확장 알림 `_com.orcinus-orca/provider_message` 로 싣는다(`acp-extensions.ts` · 어댑터 ACP 내보내기 자리를 먼저 확인) ③ 처리기 확장 분기가 `providerSource`·`providerSessionId` 를 채우고 `onProviderEvent` 를 부른다 ④ 비보호 시험 갱신. 게이트: VP-02·03·05·06 green · `typecheck:node`·`typecheck:web` 0 · 백그라운드 단위 시험 green(DB 스위트는 베이스라인으로 분리).

## [구현자 기입] r1.3.1 — 구현 보고 (백그라운드 원본 기록 이전 · 부분)

판정: **부분(IN_PROGRESS)** — 원본 메시지 기록(`provider.message`)을 ACP 확장 갱신 `_com.orcinus-orca/provider_message` 로 옮겼다. 백그라운드 사실(`background.*`)의 세션 이벤트화와 짝 장치 삭제는 남았다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | 바꾼 파일: `acp-extensions.ts`(`OO_PROVIDER_MESSAGE` · 구조 타입 `OoProviderRecord`) · `acp-content.ts`(`providerRecordNotification`, `background()` 는 원본 기록을 건너뛴다) · `claude/adapter.ts`(`sendProviderRecords` 가 연결 싱크로 직접 보낸다 · 배치 `providerEvents` 에서 원본 기록 제외 · 표시 세션 매핑) · `session-runtime.ts`(확장 갱신 → `providerRecords` 큐 · 배치 사실 앞에서 기록 · 내려간 채널은 버림). 새 시험 헬퍼 `acp-records.testfixture.ts`(처리기 쪽 잇기) · 새 UT `session-runtime.provider-records.test.ts`(2). 이전 `adapter.background` · `eventbatches` · `fork` 시험 3(비보호). 보호 사본 3 은 원본과 같다(게이트 ①). |
| 게이트 결과 | [evidence/gate/r1.3.1.md](evidence/gate/r1.3.1.md) · FAIL(VP-04 IT-01 하나 — r1.3 과 같은 자리) · 34 s / 480 s · pair 4/5 · 변이 29 중 red 27 · 동치 2 green. 골든 VP-02 15/15 · VP-03 15/15 · VP-05 17/17 · VP-06 11/11. 생산 `typecheck:node`·`typecheck:web` 0 · 시험 typecheck 268(HEAD 와 같다 — 새 줄 0) · 변경 파일 eslint 0 error. |
| 설계 대비 차이 | (1) 원본 기록을 수명 기계(`createAcpLifecycle`)가 아니라 연결 싱크로 보낸다 — 수명 기계는 세션이 묶이기 전 확장 갱신을 `held` 에 쌓는다(`acp-lifecycle.ts` `send`), 그러면 `init` 전 기록이 사라진다. 축: 만료 — 연결이 살아 있는 동안 보낸다 · 공유 — 큐를 pump 와 oneshot 소비 둘이 비운다 · 재진입 — 배치마다 드레인 · 다른 무효화 — `notifyChannelRetired` 가 큐를 버리고, 내려간 채널은 `channelSignal.aborted` 로 드롭한다(배치 잔여와 같다). (2) 처리기 기록은 같은 배치의 사실보다 먼저 기록한다(기준과 같은 순서). 생산 어댑터 둘은 `pushTurn` 이라 pump 경로(`session-runtime.ts:730` 분기)를 쓰고, pump 는 끝 배달 경계를 기다린다. oneshot 소비도 배치 앞에서 배달 경계를 기다리게 했다. (3) 표시 세션 매핑은 어댑터가 `routeSessionId` 로 한다(배치 쪽 `routeNativeSession` 과 같은 규칙) — 처리기는 받은 세션 id 를 그대로 쓴다. |
| Product/UX 파생 검토 | 새 사용자 대면 문자열·상태 없음. 원본 기록은 창으로 가지 않는다(`background-controller.ts` `observe` 는 `provider.message` 를 저장만 한다). 기록 관찰 실패는 기존 `Provider event observation failed` 채널 실패 그대로다. 늦은 응답이 화면을 되돌리는 경로 없음. |
| 발견 | (a) IT-01 옛 이름 282 → 292(중간) → 282: 새 코드가 `BackgroundEvent`·`ProviderMessageEvent` 를 쓰던 것을 `OoProviderRecord` 구조 타입으로 바꿔 되돌렸다. 순증 0. (b) 처리기 배치 경로는 아직 `provider.message` 를 받는다(일반 `providerEvents` 라우팅) — 생산 어댑터는 더 싣지 않고, 시험 `session-runtime.test.ts` · `session-runtime.insertion.test.ts` 가 이 입력을 쓴다 → r1.6 에 지운다. (c) 영향 범위 vitest 부분 집합(claude · common · sessions · chat/background · chat-turn 일부): 실패 시험 이름이 HEAD 기준선에 모두 있다(새 실패 0). 전체 CI · `scripts/e2e` CLI 통합은 실행하지 않았다(기준선 red · CLI 필요). |

## [구현자 기입] r1.3.2 — 구현 보고 (ADR-030 · 문서 링크 · AT-01 부분 · 부분)

판정: **부분(IN_PROGRESS)** — AT-01 문서 시험 3 중 2 green. 남은 하나(IPC 계약 백그라운드 채널 행의 `SessionEvent`)는 백그라운드 채널 전환(D-007)의 코드가 들어간 뒤 쓴다. 코드가 없는 채 행을 바꾸면 현재 상태 문서가 거짓이 된다(`docs/AGENTS.md` 작성 규칙 4·코드와 문서가 어긋날 때 표).

| 필드 | 내용 |
|---|---|
| 구현 보고 | 새 `docs/decisions/030-acp-sdk-complete.md`(문제 · 결정 7 · 경로 4 · 포기한 것 4 · invariant 6, 상태는 "0362 구현 중"). 링크 갱신: ADR-015 `후속` 줄 · ADR-026·027 `관련 ADR` 끝 · `arch/backend/provider-runtime.md` 후속 단락(전환 전까지 현재 코드를 따른다고 명시) · `decisions/README.md` 030 행 · `docs/INDEX.md` 라우팅 행 · `app/src/AGENTS.md` 네이밍 문장의 퇴역 대응 링크. 코드 변경 없음. 보호 사본 3 원본과 같음(게이트 ①). |
| 게이트 결과 | [evidence/gate/r1.3.2.md](evidence/gate/r1.3.2.md) · `--task T2` · FAIL — VP-01 1건(AT-01 `IPC 계약의 백그라운드 채널 행은 세션 이벤트를 싣는다고 말한다` 만 red) · pair 0/1 · 변이 없음(문서 조각). 전체 게이트는 다음 코드 조각 뒤 돈다. `check-doc-inventory --check`·`check-product-naming` 통과. |
| 설계 대비 차이 | 없음. ADR-030 의 invariant 는 목표 상태로 적었고, 완료 판정은 IT-01 · AT-01 이 한다(ADR 상태 줄에 명시). |
| Product/UX 파생 검토 | 해당 없음 — 사용자 대면 문자열·상태 변경 없음. |
| 발견 | (a) AT-01 의 IPC 행 시험은 백그라운드 채널 페이로드 전환 뒤에만 통과한다. (b) **D-007 의 빈 자리**: 기록 `provider.event` 는 백그라운드 사실과 원본 기록을 함께 싣는다(r1.3.1 뒤에도 원본은 `observe` → `persistProviderEvent` 로 같은 peer 메시지를 탄다). 페이로드를 세션 이벤트로 바꾸면 원본 기록의 저장 자리를 따로 정해야 한다. 이 호스트 간 내부 배선은 D-018 에 따라 구현자가 정해 설계 대비 차이로 기록한다(다음 조각). (c) 시험 `session-runtime.test.ts` · `session-runtime.insertion.test.ts` 의 `provider.message` 입력은 r1.6 까지 그대로다. (d) IT-01 282건 그대로 — 이번 조각은 `app/src` 밖의 문서만 바꿨다. |

## [구현자 기입] r1.3.3 — PLAN_GAP 보고 (백그라운드 사실의 세션 이벤트 자리)

판정: **PLAN_GAP** — 이 경로를 멈춘다. 시도한 변경은 되돌렸다(HEAD 에 코드 변경 없음). 설계자가 자리를 정할 때까지 D-007 (r1.5 백그라운드 채널 · `provider.event`)과 그에 기대는 AT-01 IPC 행은 대기한다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | 시도: `backgroundSessionEvent`(사실 → 세션 이벤트)와 `backgroundFactOf`(역변환)를 `session-events.ts` 에 두고, 창 채널 · `provider.event` 가 그 세션 이벤트를 싣게 했다. 기록은 사실 행을 그대로 쓴다. 되돌림: 작업 트리는 HEAD 와 같다. 참고 패치는 세션 스크래치패드에만 있다(영속 아님). |
| 게이트 결과 | 생산 `typecheck:node`·`typecheck:web` 0 (시도 시점). 영향 vitest 부분 집합에서 HEAD 기준선에 없던 실패 3: (1) `session-events.contract.test.ts` "이름·ACP 값 표·퇴역 대응표가 plan 과 같고…" 류 · `session-events.storage/screen.contract.test.ts` 의 표 비교 2건 — 수용된 `SessionEventOoValues` 와 표본 fixture 가 다르다 (2) `새 어휘 파일은 타입만 내고…` — `session-events.ts` 가 `export {};` 만 내야 한다. 나머지 실패는 DB 로드 시험 기준선이다. |
| 설계 대비 차이 | 해당 없음 — 대체 메커니즘을 확정하지 않았다. |
| Product/UX 파생 검토 | 해당 없음. |
| 발견 | **PLAN_GAP 원인**: (a) D-007 은 페이로드를 "세션 이벤트로 바꾼다"고만 쓰고, 사실이 세션 이벤트 모양의 어느 칸에 사는지 정하지 않았다. 시도한 `oo.backgroundFact`(`session.task`·`session.state` 칸 추가)는 ADR-027 의 `SessionEventOoValues` 수용 표를 바꾼다. 대안인 최상위 필드도 `SessionEvent` 모양을 바꾼다. 둘 다 0359·0360 계약 시험이 고정한 자리라, 구현자가 고칠 수 없다(보호 시험이 아니어도 수용된 계약이다). (b) 표본 fixture 이전이 r1.4·r1.6 에 있는지 모호하다(plan 은 옛 이름 퇴역 시험 이전만 적는다). (c) `session-events.ts` 는 타입만 낸다는 규칙이 런타임 변환 위치를 막는다 — 변환은 다른 모듈이어야 한다. **요청**: 설계자가 (a) 사실의 칸과 `SessionEventOoValues` 변경 허용 여부, (b) 계약 시험 표본 이전 시점을 정한다. 구현자가 정하면 수용 계약을 몰래 바꾸는 것이므로 멈췄다. 참고로 가능한 쪽은 기록 `provider.event` 가 사실 행을 그대로 싣고 창만 세션 이벤트로 감싸는 안이다(저장 행 불변). (d) 기록 원본 `provider.message` 의 저장 자리(별도 내부 요청 `provider.record`)는 (a) 와 독립이라 설계자 확인 없이 구현할 수 있다. (e) 식별자 일괄 치환(`BackgroundEvent`→새 이름 · `ProviderMessageEvent`→새 이름, IT-01 기여분)은 이번 턴에 실행하지 않았다 — 자동 승인 검사가 거부했고, 사용자 확인 전까지 보류한다. |

## [구현자 기입] r1.4 — 구현 보고 (D-019 백그라운드 사실의 세션 이벤트 전환 · 부분)

판정: **부분(IN_PROGRESS)** — 백그라운드 사실이 세션 이벤트 `oo.backgroundFact` 로 발행기 · 창 · 피어 · 저장 수신 · 렌더러까지 실린다. 어댑터 확장 포트와 옛 이름 제거(IT-01)는 남았다. 게이트 FAIL 은 IT-01 한 건뿐이며 라운드 끝 조건으로 계획된 red 다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | **공유**: `shared/background-session-event.ts` 신설(`backgroundSessionEvent` 사실→세션 이벤트 · `backgroundFactOf` 역변환 · `BackgroundSessionEvent`) + UT `background-session-event.test.ts`(5종 · 왕복 · 비백그라운드 `undefined`). `background-task.ts` 의 `BackgroundFact`(`BackgroundEvent` 별칭)와 `session-events.ts` 의 `oo.backgroundFact` 는 `prototype-dv5.patch` 의 타입 부분. **에이전트**: 발행기 `route: 'background'` 입력이 세션 이벤트(`chat-turn/background.ts` 에서 변환) · 창 방송 `broadcastBackgroundEvent`가 세션 이벤트를 보냄 · `persistence-sender.ts` 는 사실을 `provider.event`(세션 이벤트)로, 원본 메시지를 새 `provider.record`(D-007)로 보냄 · `peer-protocol.ts` 에 `provider.record` 추가. **데이터**: `persistence-receiver.ts` 가 `provider.event` 에서 사실을 풀고(없으면 오류), `provider.record` 는 원본 기록으로 보낸다. 행 형식·writer 는 그대로. **렌더러**: `shared/api`(ipc · transport/oo · bridge) 타입, `chatStore` · `nativeResourceState` 가 사실을 푼다(소비자 2곳, grep 확인). `backgroundStore` 는 사실을 그대로 받는다. **보호 사본**: IT-03 `background-fact.contract.test.ts` 복사(cmp 같음) · 0362 보호 4개 원본과 같음 · 0346 ST-01 사본은 원본과 같음(발견 a). **비보호 시험 갱신**(세션 이벤트 계약에 맞춤): `persistence-sender.test.ts` · `background.persist.test.ts` · `background.integration.test.ts` · `persistence-receiver.test.ts` · `writer.background-turn.test.ts` · `useNativeResources.test.ts` · `Composer.native-menu.test.ts`(모의 창 경계에서 감쌈) · `peer-protocol.test.ts`(`provider.record` 한 줄) · 표본 `contract-persistence.testfixture.ts`(사실 프레임 → `provider.event`, 원본 → `provider.record`). **문서**: `IPC_CONTRACT.md` 백그라운드 채널 행을 `SessionEvent` 로 고침(AT-01). 사실 종류 다섯(task · call · snapshot · connection · control)에 맞춰 행의 `output` 을 뺐다. |
| 게이트 결과 | [evidence/gate/r1.4.md](evidence/gate/r1.4.md) · 전체(task 없음) · **FAIL** — pair 5/6. 실패는 VP-04(IT) 한 건 = IT-01 `생산 소스에 옛 이름이 식별자로 남지 않는다`(옛 이름 274 잔존 · 라운드 끝 조건 · 계획됨). VP-01 AT-01 3/3(IPC 행 갱신 뒤) · VP-02·03 AT 골든 통과 · VP-05 ST · VP-06 UT 통과. 변이 29: red 27 · green 2(동치 `32-or3`·`32-or4`, gate.json 등록). 경과 27s/600s. `Criteria-Met` 4/5 — 대기는 AC4(옛 이름 잔존). 생산 `typecheck:node`·`typecheck:web` 0 · `lint` 오류 0(경고 20, 모두 변경 밖 파일) · 시험 typecheck 270(기준선 268, 차이 2 = 보호 0346 ST-01 의 계획된 red) · 영향 vitest 87 파일에서 새 실패 8(렌더러 모의 경계)은 시험 갱신으로 해소 · 나머지 옛 실패 13은 `e2bb73d` 작업 트리에서도 같은 이름으로 red(변경 무관). `check-doc-inventory --check`·`check-product-naming` 통과. |
| 설계 대비 차이 | (1) **임시 배치 포트**: 사실은 아직 어댑터에서 배치 `providerEvents` 로 세션 실행기까지 간다. D-019 의 확장 포트 `_com.orcinus-orca/background_fact`(본문 `{ sessionUpdate, fact }`)는 구현하지 않았다 — 다음 턴 몫(`adapters/claude/background.ts` · `adapter.ts` · `acp-content.ts` · `acp-extensions.ts` · opencode `activity.ts`). 축별: 만료 — 사실 행 모양이 그대로라 바뀌는 것 없음 · 공유 — 한 프로세스 안이라 교차 무효화 없음 · 재진입 — 배치 경로의 기존 순서 그대로 · 다른 무효화 — 없음. (2) **`provider.record` 선택**(ΔV5 (d)): 원본 메시지는 세션 이벤트가 아니라 별도 피어 요청이다. 사실과 원본의 저장 순서는 `persistence-sender.contract`·`scenarios` 로 확인하지 못했다 — 둘 다 기준선에서도 red 다. 축별: 만료 — 해당 없음 · 공유 — 데이터 호스트 한 곳이 두 요청을 받는다 · 재진입 — 재접속 때 송신기가 같은 순서로 다시 보낸다(기존 경로) · 다른 무효화 — 없음. (3) **창 채널 `oo:chat:backgroundEvent` 가 세션 이벤트를 싣는다**: 축별: 만료 — 해당 없음 · 공유 — 소비자 2곳이 푼다. 풀지 않으면 `backgroundFactOf` 가 `undefined` 를 돌려 조용히 버려진다(발견 b) · 재진입 — 재구독도 같은 풀이를 거친다 · 다른 무효화 — 없음. |
| Product/UX 파생 검토 | 사용자 대면 문자열·상태 변경은 없어 신규 문구 소비자 검토는 해당 없음. 다만 발견 (b) 의 조용한 버림은 새 구독자가 생기면 백그라운드 패널 갱신을 멈출 수 있다 — 사용자에게는 "갱신되지 않음"으로 보인다. 로딩 · 빈 상태 · 재시도 표시는 바뀌지 않았다. |
| 발견 | (a) **보호 사본 수정 실수(구현자 과정)**: 이 턴 앞부분에서 0346 ST-01 보호 사본 `session-publisher.stages.test.ts` 를 고쳤다(구현자 수정 불가 위반). 되돌리는 과정의 `git checkout` 이 그 파일의 작업 트리 변경을 버렸다 — 시스템이 외부 변경을 알린 파일이라 그 내용은 복구하지 못했다. 현재 사본은 원본과 같다(cmp). 외부 변경의 주인에게 확인이 필요하다. (b) **조용한 버림 위험**: `backgroundFactOf` 를 빠뜨린 구독자는 오류 없이 무시한다. 지금은 소비자 2곳 모두 푼다 — 구독 경계를 한 곳으로 모을지는 설계자가 정한다. (c) **보호 여부 확인 요청**: 갱신한 `persistence-sender.test.ts` · `background.persist.test.ts` · `background.integration.test.ts` · `persistence-receiver.test.ts` · `writer.background-turn.test.ts` 는 `protectedTests` 가 아니라 `pairs` 에 있다. 설계자가 보호 여부를 확인해 주기를 요청한다. (d) **`lint --fix` 부작용**: `npm run lint` 가 HEAD 에 있던 형식 차이를 `acp-connection.ts`·`opencode/v1/channel.ts`·`session-runtime.ts` 에 적용했다 — 이 턴의 변경이 아니어서 되돌렸다. (e) 기준선 red 13건(6 파일: `persistence-sender.contract`·`scenarios`·`test` 각 1, `post-turn.schedules` 3, `work-profile.runtime` 1, `session-runtime` 6)은 `e2bb73d` 에서도 같은 이름으로 red 다. (f) 남은 일: 어댑터 확장 포트 · IT-01 옛 이름 274 제거(라운드 1 끝) · §19-S 44 계획된 반환. |

## [구현자 기입] r1.4.1 — 구현 보고 (D-019 어댑터 확장 포트 · 임시 배치 포트 제거 · 부분)

판정: **부분(IN_PROGRESS)** — 어댑터의 배경 사실이 배치 `providerEvents` 대신 확장 알림 `_com.orcinus-orca/background_fact` 로 간다(D-019 끝 상태). `BackgroundEvent` 별칭을 지웠다. 게이트 FAIL 은 IT-01 한 건(옛 이름 226 잔존, 라운드 끝 조건)뿐이다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | **프로토콜**: `acp-extensions.ts` 에 `OO_BACKGROUND_FACT`·`OoBackgroundFactUpdate` 추가. `acp-content.ts` 에 `backgroundFactNotification(fact)`(세션 id = `fact.sessionId`). **어댑터**: Claude `adapter.ts` 는 `sendBackgroundFacts` 로 확장 알림을 보내고 배치에서 `providerEvents` 를 뺐다. OpenCode `activity.ts` 는 `providerEvents` → `facts`, `channel.ts` 는 배치 게시 뒤 확장 알림을 보낸다. **짝 장치**: `acp-connection.ts` `aliasSessionSink` 가 확장 알림의 세션 id 와 `fact.sessionId` 를 함께 다시 쓴다. **실행기**: `session-runtime.ts` 는 `providerRecords` 를 `providerQueue`(사실·기록 혼합, 도착 순서)로 바꾸고 배치 경계에서 `routeProviderQueue()` 로 비운다. **이름**: `BackgroundEvent` → `BackgroundFact` 를 생산 소스와 비보호 시험 30 파일에서 바꿨다. 채널 문자열 `oo:chat:backgroundEvent` 는 그대로다. **시험**: `ProviderRecordTap` 이 `facts` 를 모은다. `session-runtime.test.ts` 는 `acpAgentApp`·`createAcpSink` 실배선으로 옮겼다. `providerEvents` 를 읽던 시험은 `tap.facts` 로 바꿨다(목록은 `git diff --name-only`). **문서**: `background-tasks.md`·`adapters.md` 를 확장 알림 기준으로 고쳤다. |
| 게이트 결과 | [evidence/gate/r1.4.1.md](evidence/gate/r1.4.1.md) · 전체(task 없음) · **FAIL** — pair 5/6. 실패는 VP-04(IT) 한 건 = IT-01 `생산 소스에 옛 이름이 식별자로 남지 않는다`(옛 이름 226 잔존 · r1.4 274 · 라운드 끝 조건). VP-01·02·03·05·06 통과, r1.4 와 pair 결과 동일. T1 단독 실행도 같은 실패 집합. 변이 29: red 27 · green 2(동치 `32-or3`·`32-or4`). 경과 30s/600s. `Criteria-Met` 4/5 — 대기는 AC4(옛 이름 잔존). 보조 확인: `typecheck:node`·`typecheck:web` 0 · `lint` 오류 0(변경 파일의 prettier 경고 27은 `--fix` 로 정리) · `check-doc-inventory --check`·`check-product-naming`·`check-migrations-appendonly` 통과. 시험 typecheck 270(기준선 270, 집합 차이 2: 아래 발견 b). `check-ui-thread` 3건은 HEAD 에서도 같은 3건이다(발견 c). |
| 설계 대비 차이 | (1) **확장 알림 + 실행기 큐**(D-019): 축별 — 만료: 사실 행 모양이 그대로라 바뀌는 것 없음 · 공유: `providerQueue` 는 세션 실행기 한 인스턴스가 소유 · 재진입: 배치 경계 라우팅이 도착 순서를 지킴 · 다른 무효화: `retire` 가 큐를 비움. (2) **짝 장치 잔존**: `acpSourceOf`·`takeAcp`·`createAcpReceived` 는 아직 있다 — 다음 슬라이스(r1.4.2) 몫. 축별: 만료 — 해당 없음 · 공유 — 같은 sink 객체 · 재진입 — 재바인딩 때 다시 쓴다 · 다른 무효화 — 없음. (3) **바인딩 전 송신**: sink 는 바인딩 전 알림을 큐에 두고 바인딩 때 흘린다. 실제 어댑터는 바인딩 전에 보내지 않으므로 `session-runtime.test.ts` 에 `tick()` 을 넣었다. 축별: 만료 — 해당 없음 · 공유 — sink 큐 한 곳 · 재진입 — 같은 순서 · 다른 무효화 — 없음. |
| Product/UX 파생 검토 | 사용자 대면 문자열·상태 변경은 없다. r1.4 발견 (b)(구독자 조용한 버림)은 이번 턴에서 바뀌지 않았다 — 소비자 2곳이 여전히 `backgroundFactOf` 로 푼다. |
| 발견 | (a) 0346 보호 사본 `session-publisher.stages.test.ts` 는 이번 diff 에 없다(교차 0건). (b) **새 typecheck 2건**: `session-publisher.stages.test.ts`(보호 사본)가 제거된 `BackgroundEvent` 를 가져온다 — ΔV6 몫. `session-runtime.insertion.test.ts`(비보호 · 기준선 red 8)가 제거된 `ProviderMessageBatch['providerEvents']` 를 친다 — r1.6 이전 때 고친다. (c) **`check-ui-thread` 3건(HEAD 와 같음)**: `scripts/policy/acp-sdk-complete*.test.ts` 2건이 `ALLOWED.n.policy` 에 없고, `src/shared/acp-oo-meta.ts` 는 `src/agent` 주체로 판정되는데 `src/shared` 에 있다. CI 프로세스 경계 가드가 이미 red 이므로 설계자가 등록·위치를 정해 달라고 요청한다. (d) 남은 일: `acp-received.ts`(`AcpReceived`·`createAcpReceived`·`acpSourceOf`·`takeAcp`) · `NormalizedEvent` · `ProviderMessageBatch`·`eventBatches` · `ProviderMessageEvent` · `RetiredEventSuccessors` 제거(옛 이름 226). |

## PLAN_GAP — r1.6 (구현자 → 설계자)

판정: **PLAN_GAP** — 이 경로를 멈춘다. 보호 사본(0354 AT-01)·`gate.json`·Decision·AC 는 건드리지 않았다. 그 사본은 HEAD 와 같다(cmp). 설계자가 자리를 정할 때까지 r1.6 의 IT-01·AT-01 끝 조건과 IMPL_DONE 은 대기한다.

## [구현자 기입] r1.6 — PLAN_GAP 보고 (0354 AT-01 보호 사본 ↔ 세션 이벤트 어휘 · 부분)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 커밋 `5000ea3`: 권한 모드 관찰 · 권한 모드 전송 · 대화 이력 · 준비 시험 4개 파일을 세션 이벤트 어휘(`sessionPatchEvent` · ACP 기준 `harnessLive`)로 옮겼다. 삽입 확정 시험(`app/src/agent/app/chat-turn/claude-insertion-confirm.test.ts`, 0354 보호 사본)은 옮기지 못해 넣지 않았다. 작업 트리는 HEAD 와 같다. |
| 게이트 결과 | 전체 gate 는 이 턴에 돌리지 않았다(PLAN_GAP 으로 멈춤). 옮긴 4 파일 44/44 green. 삽입 확정 시험 원본 상태: `expected 3 to be less than 1`(commit 3 · output 1)로 실패. 라벨을 `session.message:agent_message` 로 구분한 수정본은 1/1 green 이었으나 보호 사본이라 반영하지 않았다. |
| 설계 대비 차이 | 해당 없음 — 메커니즘을 바꾸지 않았다. |
| Product/UX 파생 검토 | 해당 없음 — 사용자 대면 문자열·상태 변경 없음. 다만 발견 (a) 의 사용자 echo 가 화면에 같은 메시지를 두 번 보이게 하는지는 확인하지 않았다. |
| 발견 | 아래 (a)–(c). |

**(a) PLAN_GAP — 0354 AT-01 보호 사본과 세션 이벤트 어휘가 충돌한다.**

- **관측** (프로덕션 실측, 첫 턴의 턴 경로 발행 순서): `session.info:config_option_update` → `session.message:user_message` → `session.info:session_info_update` → `commit 첫 질문 …` → `session.state:state_update` → `session.message:agent_message` → …
- **시험 원본의 가정**: 첫 `session.message` 를 모델 출력으로 본다(`MODEL_OUTPUT = {'session.message'}`). 사용자 echo 가 커밋 앞에 있어 `output(1) < commit(3)` 이 되어 실패한다.
- **근거**: `app/src/shared/session-events.ts:59` 가 `user_message → session.message` 로 매핑한다(end-state 어휘). base 에서는 턴 경로에 커밋 앞 `session.message` 가 없어 같은 시험이 통과했다(base 실패 목록 `base-failfiles.txt` 에 없음).
- **보호 사본은 고칠 수 없다**: 0354 `gate.json` 의 `protectedTests` 가 원본과 사본을 묶고, 커밋 훅(`check-handoff.mjs` `checkProtected`)이 사본 변경을 막는다. 0362 gate 에는 이 시험이 없어 §19-S 반환 목록에도 없다.
- **프로덕션을 맞추는 길도 계약 결정이다**: echo 를 커밋 뒤로 옮기거나 다른 경로로 보내면 D-014(입력 글은 `user_message.content`)와 D-018 end-state 의 순서가 바뀐다. 시험의 `route === 'turn'` 필터로 숨기면 시험 추종이다.

설계자가 정할 것 (구현자는 고르지 않는다):

- **안 A — 프로덕션**: 사용자 echo 의 순서·경로를 바꾼다. 0362 Part I · D-014 · D-018 과 조정자·송신기의 순서 계약을 함께 고친다.
- **안 B — 시험**: 0354 AT-01 의 출력 분류를 "사용자 역할 제외"로 개정한다. 0354 보호 사본과 `gate.json` 의 변경은 설계 커밋(`Status: designed`)에서 근거를 적어 한다.
- **안 C — plan**: 0362 plan 에서 0354 AT-01 을 대체됨으로 명시하고, 같은 의미를 0362 gate 의 새 AT 로 옮긴다.

구현자 의견(결정 아님): 안 B 또는 C. echo 는 0362 end-state 의 의도된 동작이고, 이 시험의 "모델 출력" 분류가 그 어휘보다 낡았다. 안 A 는 사용자 화면의 순서가 바뀌는 제품 판단이라 설계자·사용자 몫이다.

**(b) 보호 사본 수정 실수(구현자 과정)**: 이번 작업 앞부분에서 0354 보호 사본을 고쳐 스테이징까지 했다가 되돌렸다. 커밋 훅이 막아 어떤 커밋에도 들어가지 않았다. 현재 HEAD 와 같다(cmp).

**(c) 보류 목록(설계자 결정 뒤 재개, 재확인 안 함)**: retry-submission F·H · background.integration · provider-records · adapter.instances · session-resources.claude-assembly · managed-mcp.lifecycle · persistence-sender 계열 · settlement.contract · opencode 계열 · mcp-reconcile · returned-input · concurrency-identity · managed-mcp-revision · send.worktree · e2e CLI 3개. 이 목록은 앞선 맥락에서 만든 것이라 현재 실행 결과로 다시 확인하지 않았다.

## [구현자 기입] r1.7 · r1.7.1 — 구현 보고 (생산 typecheck 0 · 끝난 채널 가드 · 부분)

판정: **부분 — IMPL_DONE 아님.** 게이트 6/6 PASS(AC1–AC6 통과)이고 생산 `typecheck:node`·`typecheck:web` 0 이지만, 라운드 1 끝 조건(D-020 로 읽은 §11: 비-DB 새 실패 · 시험 typecheck 오류가 §19-S 밖에 없어야 함)은 아직 아니다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | `session-runtime.ts`: 스트림이 끝난 채널(`finished` 해결)에는 후속 턴을 밀지 않는다(`pumpStreamEnded`, 발견 (b)). 시험 보조 4개: `persistence-scenarios`(사건 → 세션 이벤트를 처리기와 같은 사상 `content.map` → `sessionEventOfAcp`), `concurrency-identity`(`harnessLive` 재사용), `managed-mcp-concurrency`(idle 감시), `native-storage`(`readTurnToIdle`). `ui-thread-rules.mjs`: 0362 `scripts/policy` 시험 2건 등록. 보호 사본 4개는 `gate.json` 원본과 같다. |
| 게이트 결과 | [evidence/gate/r1.7.1.md](evidence/gate/r1.7.1.md) · 전체 · **PASS** · pair 6/6 · 변이 29(red 27 · 동치 green 2) · 29 s / 600 s. 생산 typecheck 0(node·web) · `npx eslint --no-fix` 변경 파일 오류 0. |
| 설계 대비 차이 | (1) **끝난 채널 가드**: 축별 — 만료: 끝난 채널은 가드가 즉시 막는다 · 공유: pump 한 인스턴스가 쓰고 `startPump` 가 되돌린다 · 재진입: 새 채널은 `pumpStreamEnded=false` 로 시작 · 다른 무효화: `retireChannel` 이 `pumpRunning` 을 내린다. (2) **입력 커밋 = `user_message`**(D-014): `message.committed` 의 행 번호·`ids` 는 시험 보조에서 버렸다 — 그 기대값은 아직 다시 세지 않았다. |
| Product/UX 파생 검토 | 사용자 대면 문자열·상태 변경 없음. 끝난 채널에서 대기 입력이 어느 경로로 가는지(새 채널 spawn 여부)는 이 실행으로 확인하지 않았다 — 보고만 한다. |
| 발견 | (a) **자기 실수 정정**: `harness-live.testfixture.ts` 를 덮어써 HEAD 의 `harnessLive`·`scriptedHarnessLive`(사용처 6)를 지웠다 → HEAD 로 되돌렸다. (b) **실제 회귀**: 재시도 H·F(base 통과, HEAD 실패)는 끝난 채널에 `pushTurn` 을 보내던 r1.x 처리기 순서 때문 — 가드 뒤 retry·concurrency 16/16 green. (c) **설계 공백 후보(설계자 판정 대상)**: `input.echo` 의 `nativeMessageId` 는 ACP 에 자리가 없다. `native-storage` 시험보조는 `user_message.messageId` 로 임시 대응했고 그 근거는 없다. (d) **시험 현황**: 생산 typecheck 0 · 시험 typecheck 449 오류(기준선 0) · 세 세션 폴더 실행 실패 283 / 885(기준선 0; §19-S 보호 사본 포함, `io` 60 s 시간 초과 포함) · 전체 비-DB 실행의 새 실패 344 / 37 파일은 두 수정 이전 측정이라 다시 세야 한다 · **0354 AT-02 `send` 멈춤(60 s × 3)**: 두 번째 `send` 가 어떤 갱신도 내지 않고 멈춘다(scratch 관측, 시험 파일 밖에서만 돌림·삭제함). 원인은 아직 확정하지 않았다 — 후보는 `channel.ts` `pushTurn`→`submit` 경로와 `runPromptAttempt` 의 삽입 대기다. (e) **`check-ui-thread` 7 → 5**: 남은 것은 `acp-received` 가져오기 3건(삭제 때 사라짐) · `src/shared/acp-oo-meta.ts`·`session-facts.ts` 의 (m) 배치 2건 — 보호 시험 목표가 `src/shared` 라 등록 자리는 설계자가 정한다(HEAD 에서는 5건). |

## [구현자 기입] r1.7.2 — 구현 보고 (세션 런타임 시험 헬퍼 이전 · 부분)

판정: **부분 — IMPL_DONE 아님.** 라운드 끝 조건(비-S 시험 실패 이전 · 시험 typecheck 정리)이 남아 있다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | `session-runtime.test.ts`: `live()` 를 `scriptedHarnessLive` 위로, `dyingLive()` 로 `eventBatches` 제거, `channelLive()` 를 어댑터와 같은 발행 경로(`createAcpLifecycle` · `publishHarnessAcp` · `acp.sink`)로 옮겼다. 시험 96 중 61 통과(이 전 33). 보호 사본은 바뀌지 않았다. |
| 게이트 결과 | 이 단계에서 게이트를 다시 돌리지 않았다 — 판정 근거는 r1.7.1 이다([evidence/gate/r1.7.1.md](evidence/gate/r1.7.1.md)). 이 파일은 VP 쌍에 없다. `npx eslint --no-fix` 0 오류. |
| 설계 대비 차이 | 남은 35 실패는 두 부류다. (a) 기대 목록에 `telemetry` 가 있으나 ACP 에서는 `session.state` 가 보인다 — 기대값을 새 계약에 맞춰야 하는데 어느 쪽이 맞는지 설계 판단이 필요하다. (b) 스트림 종료 뒤 `close` 가 불리지 않는다 · `channelAlive` 가 남는다 — 종료 책임이 채널 쪽인지 처리기 쪽인지 설계에서 정해야 한다. 축 확인: 만료·공유·재진입은 이번 변경에서 `channelLive` 가 채널마다 새 싱크를 쓰므로 공유 없음. |
| Product/UX 파생 검토 | 사용자 대면 변경 없음. 보류: `session.state` 가 시험 목록에 보이는 것이 화면 상태 표시에 영향이 있는지는 확인하지 않았다. |
| 발견 | (a) `session-runtime.test.ts` 안의 `eventBatches` 소비 4곳(`dyingBatches` · 옛 수신 구현 · 2081행)과 `NormalizedEvent`·`ProviderMessageBatch` 잔여 참조가 타입 오류 상위 목록이다. (b) 전체 `eventBatches`·`ProviderMessageBatch`·`NormalizedEvent` 를 쓰는 소스 92 파일이 남아 있다(`grep -rl`). (c) 설계 질문 2개(위 설계 대비 차이 a·b)는 설계자 판정 대상이다 — 구현자가 기대값을 고르지 않는다. |

## PLAN_GAP — r1.7.4 (구현자 → 설계자)

- **무엇이 틀렸나**: §10-A(약 312–313행)와 공용 표본 `app/src/shared/contract-turn-events.testfixture.ts` 는 취소·미결과·철회·늦은 결과 턴의 도구 정착을 ACP `tool_call_update`(status `cancelled` · rawOutput · `_meta["com.orcinus-orca/nonExecution"]`) + `oo:{messageKey, isError:true}` 로 기대한다. 생산 `settleOrphanToolRuns`(`app/src/agent/features/chat/settle.ts`)는 `toolSettlementEvent`(`app/src/agent/contracts/session-facts.ts:175`)로 `{type:'session.tool', sessionId, oo:{settled:{toolCallId, result, isError, nonExecution, parentToolRunId?}}}` 를 내고 ACP 값이 없다.
- **코드에서 본 것**: `oo.settled` 소비자는 renderer `chatReducer.ts:1346`, data `writer.ts`, `persistence-sender.ts`(needsConfirmation · storable), opencode `activity.ts` · `session-context.ts` 다. 0360(238ea4c)에서 들어왔고 b6bf8a2 에서 옮겨졌다.
- **실패**: `settlement.contract.test.ts` 5건(no_result · retracted · user-rejected · cancelled · late-result, 생산 쪽 표본 비교).
- **설계자가 고를 것**: (a) `oo.settled` 를 유지하고 §10-A 와 공용 표본을 바꾼다, 또는 (b) ACP 형태로 옮기고 renderer · data · opencode 소비자를 함께 바꾼다. 생산 코드는 바꾸지 않았다. 이 경로는 멈추고 나머지는 계속했다.

## [구현자 기입] r1.7.4 — 구현 보고 (취소·철회 정착 PLAN_GAP 대기 · 시험 정리 · 부분)

판정: **부분 — IMPL_DONE 아님.** PLAN_GAP 1건(정착 형태) 대기 · 비보호 시험 타입 오류 246(25 파일) · check-ui-thread (n) 1건 · 비보호 시험 실패 16 이 남았다. 라운드 끝 조건 미충족.

| 필드 | 내용 |
|---|---|
| 구현 보고 | 시험 쪽만 바꿨다(생산 코드 변경 없음). ① 계속 시험 `agentKind` 추가 — `contract-continuity.testfixture.ts` · `persistence-sender.continuity.test.ts` → 4/4. ② 비보호 시험 타입 정리 — claude `adapter.turnEnd`·`fork`·`plan-mode`·`map`(ooMetaOf 는 로컬 판독, `sessionPatchOf` 헬퍼) · `concurrency-identity` · `persistence-sender.session-line`(7/7) · `planMode.contract` · `turn-coordinator.test`(88/88) · `turn-failure.db`(7/7). ③ 승인 시험 재작성 — `work-profile.runtime`(3/3) · `work-profile.integration`(1/1): 어댑터가 SDK 스트림을 즉시 펌프하므로 hold 모의로 승인 대기를 유지. ④ `opencode/v1/adapter.acp-port` 전면 재작성(4/4, 요청의 `acpClient` 를 읽지 않음). 보호 사본은 4/4 바이트 동일, `git diff` 에 S-12 51 · `tests/` 변경 0. |
| 게이트 결과 | [evidence/gate/r1.7.4.md](evidence/gate/r1.7.4.md) · **PASS** · 47s / 600s · 보호 4/4 · pair 6/6 · 변이 29(red 27 · 동치 green 2: `TM-acp-oo-meta.ts:32-or3`·`:32-or4`). 찾은 것 없음. 시험 대상: 변경 35 파일(opencode-runtime 제외) 549 중 533 통과 · 16 실패(settlement.contract 5 · opencode-continuation 11, 타임아웃). 기준선(pre-0362) 35 파일 555 통과 — 549 와 555 의 차이는 확인하지 않았다. |
| 타입·lint | 생산 `typecheck:node` 0 · `typecheck:web` 7(TS6307, pre-0362 와 동일). 시험 `tsconfig.test` 405건 — S-12 보호 파일 159 · 비보호 246(25 파일). `eslint --no-fix` 변경 39 파일 error 0(warning 72 는 프리티어 서식, `--fix` 로 정리 — 같은 39 파일만). |
| 설계 대비 차이 | 생산 메커니즘 변경 없음 → 축별 실패 모드 해당 없음. 시험 쪽 구조 가드(`'sessionUpdate' in ev.acp` · `'status' in ev.acp`)로 세션 이벤트를 좁혔다. |
| Product/UX 파생 검토 | 사용자 대면 변경 없음. PLAN_GAP 의 정착 형태 결정은 취소된 도구가 화면에 어떻게 보이는지(renderer `chatReducer.ts:1346` 가 `oo.settled` 를 읽음)를 바꿀 수 있다 — 이번에 화면 확인은 하지 않았다. |
| 발견 | ① **[PLAN_GAP]** 정착 형태 — 위 절. ② 어댑터가 SDK 스트림을 즉시 펌프한다 → 지연 소비에 기대던 시험은 hold 모의가 필요하다. `startHeldAcpTurn` 은 `acpStreamGate()` 를 부르는 모의만 붙잡고 `submitInitial` 을 부르지 않는다 — 시험 표본 설계 때 고려 필요. ③ **check-ui-thread (n) 위반 1건**: `src/agent/app/agent-host/persistence-sender.test.ts:9` 가 없는 `../../features/sessions/acp-received` 를 import 한다. 비보호 시험이며 미이전(타입 오류 16) — 이번 라운드에 옮기지 못했다. ④ `opencode-continuation.test.ts`(900행) 실패 11건은 ACP 기대값으로 다시 써야 한다 — 손대지 않았다. ⑤ 비보호 타입 오류 246: opencode `channel.acp-prompt` 30 · `adapter.persistent` 29 · `session-runtime.test` 28 · `persistence-sender.test` 16 · `opencode-continuation` 14 · `scripts/e2e/artifact-sdk-live` 14 · 옛 `eventBatches` 모의(`post-turn.schedules` 7 · `mcp-reconcile` 5 · `returned-input` 3 · `managed-mcp-revision` 2 · `session-resources` 1 · `send.agent-profile` 1) 등 — ACP 모의로 다시 써야 한다. ⑥ `opencode-runtime.test.ts` 는 기준선에서도 멈춰 측정에서 뺐다.

## [검증자 기입] 파생 이슈

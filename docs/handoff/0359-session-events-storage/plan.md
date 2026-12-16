# Plan — 0359-session-events-storage

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 시리즈 결정(T-01~T-07)과 단계 표는 [design.md](design.md)가 갖고, 이 plan 은 그 1단계 저장 쪽이다. 앞 결정은 [ADR-015](../../decisions/015-acp-v2-session-protocol.md) · [ADR-016](../../decisions/016-session-publisher.md) · [ADR-026](../../decisions/026-acp-sdk-adoption.md) · [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md)가 갖는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0359-session-events-storage` |
| 작성자 | Claude Code |
| 일자 | 2026-12-16 |
| 매핑 | 보드 후보 H5 의 1단계 저장 쪽(사용자 결정 2026-12-15 · 2026-12-16). 비기능(호스트 간 규약 리팩토링 — DB 행 · 화면 동작 그대로)이라 Claude 가 구현까지 한다 |
| 상태 | **READY**(ΔV1 — r1 PLAN_GAP 3 정정, §20) — 시제품([`prototype.patch`](prototype.patch))·보호 시험 4 + 앞 handoff 보호 시험 정정 1(S-12)·골든·`gate.json` |
| 기준 커밋 | `53c385d2f`(0358 verify 1 PASS) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 피어 포트 턴 저장 스트림(`turn.event` 등)은 옛 이벤트(`NormalizedEvent`)를 싣고, 데이터 호스트 기록기는 그 이벤트를 읽는다. ACP 갱신은 처리기 client 로도 따로 흘러 같은 사실이 두 표현으로 다닌다.
- 완료 후 달라지는 것: 저장 스트림의 페이로드는 세션 이벤트(`{ type, sessionId, acp?, oo? }`)이고 그 ACP 값은 처리기가 받은 갱신 그대로다(어댑터 한 곳에서 나온 흐름). 기록기는 세션 이벤트를 직접 읽어 지금과 같은 DB 행을 쓴다.
- 성공 한 문장: 같은 하네스 입력에서 DB 에 남는 행은 기준 트리와 같고, 저장 프레임이 실은 ACP 열은 처리기가 받은 열과 같다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" — ACP 생산자는 어댑터 한 곳, 저장도 그 흐름을 쓴다 | 라이브 세션 2026-12-16 |
| 사용자 결정 | 진행 방식 = 설계 하나·구현 여러 개 · 저장 형식 유지(마이그레이션 없음) · 단계 = "1단계 저장 쪽 · 2단계 화면 쪽 · 3단계 셸 이름 · 4단계 옛 이름 제거(+SDK 연결)" · 1단계 저장 원천 = 안 B(어댑터 ACP 흐름 + 짝 장치) | 라이브 세션 2026-12-15 · 2026-12-16(AskUserQuestion) |
| 표기 | 단계는 "1단계 … 4단계", 선택지는 "안 A / 안 B" — 번호·기호를 섞지 않는다 | 라이브 세션 2026-12-16 |
| 금지(0358 에서 이어짐) | main 직접 push · 강제 push · 시험 건너뛰기·삭제로 통과 · 확인하지 않은 SDK API | 라이브 세션 2026-12-15 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 저장 스트림의 ACP 값은 처리기 client 가 받은 `session/update` 그대로다 — 고치거나 새로 만들지 않고 받은 차례대로 싣는다. 흡수 이벤트의 짝만 빠진다(§13 B1) | 사용자 기본 요구(ACP 운영 비파편화) · design T-01 | 사용자 2026-12-16 | ACTIVE | — |
| D-002 | 세션 이벤트 = `SessionEvent<T>`(`{ type, sessionId, acp?, oo? }`), Orcinus orca 필드 표 = `SessionEventOoValues`(§10-A). 칸은 ACP 값과 그 `_meta` 에 없는 값만 갖는다. `app/src/shared/session-events.ts` 타입만 | design T-02 · ADR-015 결정 4(고유 필드는 H5) | 설계 턴 | ACTIVE | — |
| D-003 | 짝 장치(1~3단계): `acp-content` 가 내용 갱신 값마다 원천 어댑터 출력을 단다(`acpSourceOf`, ACP 값에는 싣지 않음). 처리기는 받은 갱신을 모으고, 송신기가 옛 이벤트를 낼 때 `takeAcp` 로 꺼낸다(규칙 §10-B). 갱신의 메시지 묶음 키는 그 원천 옛 이벤트의 키다. 4단계에서 지운다 | 화면(2단계까지 옛 이벤트)과 DB 가 키 하나로 메시지를 묶는다 · design T-03 | 사용자 2026-12-16(안 B) · 설계 턴 | ACTIVE | design T-03 의 "`ProviderMessageBatch.acp`" 운반을 대체(§갱신 메모) |
| D-004 | DB 형식 그대로 — 기록기는 세션 이벤트를 직접 읽고 지금 `DbQueries` 메서드만 부른다. 세션 이벤트를 옛 입력으로 되만드는 해석기를 두지 않는다. 오라클은 기준 트리에서 뜬 골든(§19-C) | 사용자 결정(저장 형식 유지) · "두 번 일하지 말것"(4단계가 기록기를 다시 쓰지 않는다) · design T-05 | 사용자 2026-12-15 | ACTIVE | — |
| D-005 | Work 응답 구간: 1단계는 조정자가 지금 기준으로 정한 구간을 ACP 값 없는 `session.state` 의 `oo.responseBoundary` 로 싣는다. 상태 전이(running → idle) 기준은 2단계에서 조정자가 화면과 함께 바꾸고 구간은 그 `session.state` 의 `oo` 로 탄다 — 기록기 코드는 그대로 | 턴 실패 영수증이 구간 id 를 참조한다(`queries.ts:644` · `workActivity.ts:313`) — 구간을 정하는 자리가 하나여야 저장·화면·영수증이 같은 id 를 쓴다 | 설계 턴(단계 배치) · 사용자 2026-12-15(기준은 상태 전이) | ACTIVE | design §1·T-05 의 "1단계에서 기준 전환"을 대체(§갱신 메모) |
| D-006 | 피어 포트 F1 메서드·봉투·응답 뜻 그대로. `turn.event`·`turn.artifactEvent`·`turn.failureEvent` 의 이벤트 키는 `event`(세션 이벤트) — `ev` 를 싣지 않는다. `turn.begin`·`turn.commitUser`·`turn.askAnswers`·`turn.end` 그대로, `provider.event` 는 4단계 | design T-06 | 설계 턴 | ACTIVE | — |
| D-007 | 기록기의 응답 마감은 채널 세션 `state_update` idle(끝 사유 있음)이다(지금 telemetry 자리). 사용량은 `usage_update` 의 `_meta["com.orcinus-orca/usage"]` 를 마감보다 먼저 집계에 넘긴다(`recordTurnUsage(turn, usage)`) | 같은 하네스 신호에서 usage_update 가 idle 보다 앞선다(0351 S-04) — 사용량 → 이력 순서(SD-05′) 유지 | 설계 턴 | ACTIVE | — |
| D-008 | SQLite 없는 오라클 — 가짜 DB 골든(AT-01) + 단일 원천 대조(IT-01). 기록기 DB 시험은 CI 가 돈다 | 이 PC 의 better-sqlite3 는 Electron ABI(`app/AGENTS.md`) · design T-07 | 설계 턴 | ACTIVE | — |
| D-009 | 0346 AT-01(`session-order.test.ts`)을 S-12 로 정정한다 — 송신기에 `takeAcp` 로 처리기 갱신을 주고 저장 프레임을 두 모양(`ev`·`event`)으로 읽는다. 판정(순서·기다림·실패)은 그대로 | 저장 프레임 모양이 바뀐다(D-006) · 0351 design S-12(원본·사본 함께) | 설계 턴 | ACTIVE | — |

### 갱신 메모

- 첫 판(READY): D-001~D-009.
- ΔV1(r1 PLAN_GAP 정정 — §20): 결정 변경 없음. `gate.json`(pair 실행 대상 · C6 oracle · 동치 11)과 본문 좌표(§10-A·§11·§19-G — 구현자의 규칙 (m)·(n) 실측 반영)만 고친다.
- design.md 정정: T-03 의 운반 자리(어댑터 묶음 → 처리기 모음, D-003) · §1·T-05·§6 의 Work 기준 전환 단계(1단계 → 2단계, D-005). 사용자 결정(상태 전이 기준 · 저장 형식 유지)은 그대로다.
- 결과(사용자에게 보이는 차이): 없음 — DB 행 · 화면 중계 그대로.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 ↔ AC2 · D-002 ↔ AC3 · D-003 ↔ AC2·AC6·AC7 · D-004 ↔ AC1·AC8 · D-005 ↔ AC1(work 시나리오)·AC8 · D-006 ↔ AC1 · D-007 ↔ AC1·AC8 · D-008 ↔ AC1·AC2 · D-009 ↔ AC5.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 저장이 옛 이벤트를 읽는 마지막 소비처 중 하나를 ACP 흐름으로 옮긴다 | `persistence-receiver.ts:96-105` · `writer.ts:326` |
| 더 작은 해법 | 기록기 앞에 해석기(세션 이벤트 → 옛 입력)를 두면 작지만 4단계에서 기록기를 다시 쓴다 — 기각(D-004) | 사용자 "두 번 일하지 말것" |
| 기존 결정 충돌 | 0345 퇴역 대응표의 `response.boundary: []` 는 끝 상태(구간 = 상태 전이) 기술이다 — 1단계는 처리기 사실을 `session.state` 의 `oo` 로 싣는다(D-005, 새 세션 이벤트 이름 없음) | `ipc.ts` `RetiredEventSuccessors` · 0345 IT-02 |
| 순서 위험 | 처리기는 같은 신호 묶음의 ACP 를 옛 이벤트보다 먼저 받는다 — 짝으로 옛 이벤트 처리 자리에 싣는다(D-003). 차례 번호 규칙이 흡수·버림·복사를 가른다 | `adapter.ts:1234-1240` · `session-runtime.ts` `routeBatch` |

## 5. 동작 / 사용자 흐름

사용자에게 보이는 흐름은 그대로다 — 보낸 메시지·답·도구 카드·생각·압축·하위 에이전트·오류·Work 구간이 지금과 같이 저장되고 다시 열면 같게 보인다. 바뀌는 것은 호스트 사이 저장 프레임의 모양과 그 값의 원천이다.

## 6. 범위 / 비범위

| 범위 | 비범위 |
|---|---|
| 세션 이벤트 타입 · Orcinus orca 필드 표 · 짝 장치(acp-content · 처리기 모음) · 저장 송신기 · 수신기 · 기록기 · 사용량 입력 · 피어 페이로드 · 문서(ADR-027) | 화면 중계(2단계) · Work 기준 전환(2단계, D-005) · 셸 이름(3단계) · `provider.event`·옛 이름·SDK 연결(4단계) |

## 7. Requirements / Acceptance — `R ↔ AT`

| AC | 동작 기준(Given/When/Then) | 검증 시험 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC1 | Given 시나리오 일곱(글 · 도구 · 생각+압축 · 하위 에이전트 · 턴 안 오류 · Work · 이어지는 턴), When Claude SDK 흉내로 턴을 돌리면, Then 저장 프레임의 이벤트 키는 `event`(세션 이벤트 — 이름 열다섯 중 하나 · `sessionId` 문자열)이고 `ev` 가 없으며, 저장 실패 통지 0, DB 행은 골든과 같다 | AT-01 `tests/session-events-storage.test.ts` | 어댑터 → 처리기 → 조정자 → 발행기 → 송신기 → 피어 링크 → 수신기 → 기록기 → DB |
| AC2 | 같은 시나리오에서 저장 프레임이 실은 `{ sessionId, acp }` 열 = 처리기 client 안쪽이 받은 `{ sessionId, update }` 열(값·차례·개수). DB 어시스턴트 메시지 묶음 키 집합(메시지 행 · 실패 영수증) = 화면 중계 어시스턴트 키 집합 | IT-01 `tests/session-events-source.test.ts` | 같은 경로 + 처리기 client |
| AC3 | `SessionEvent<T>` 는 종류마다 `{ type, sessionId, acp?: SessionEventAcpValues[T], oo?: SessionEventOoValues[T] }` · 종류로 좁히면 함께 좁혀진다 · 표 칸은 §10-A | IT-02 `tests/session-events.storage.contract.test.ts` | 컴파일러 |
| AC4 | ADR-027 이 결정·포기·invariant·짝 장치(4단계에서 지움)와 경로·이름·링크를 갖고, ADR-015 · 목록 · 라우팅 · 런타임 IPC 문서가 가리킨다 | AT-02 `tests/session-events-storage-adr.test.ts` | 문서 |
| AC5 | 발행기 단계 순서와 세션 순서 중계(0346) · 처리기 포트 상태·삽입 확정(0350~0354)이 그대로다 — S-12 정정본 포함 | ST pair VP-05 | 처리기 · 발행기 · 송신기 중계 |
| AC6 | 짝 꺼내기 규칙 §10-B 표의 칸마다 입력 | UT `acp-received.test.ts`(구현자) | 처리기 모음 |
| AC7 | 송신기 대응 §10-C 표의 칸마다 입력 | UT `persistence-sender.test.ts`(구현자 — 옮김) | 송신기 |
| AC8 | 기록기 §10-D 표의 칸마다 입력(가짜 DB, SQLite 없음) | UT `writer.session-events.test.ts`(구현자 — 새 파일) | 기록기 |

### AC 검증 주의사항

- 골든은 기준 트리 `53c385d2f` 에서 [기준 하네스](harness/session-events-harness.testfixture.ts)로 두 번 떠 같음을 확인했다(§19-C). 하네스(비보호)는 구현자가 새 배선에 맞게 고친다 — 시나리오·가짜 DB·판정은 보호 픽스처다.
- 가짜 DB 는 모르는 메서드를 부르면 던진다(D-004 — 새 DB 메서드 없음).

## 7-A. V / Trace Matrix

Delta V — 기준 0358(`53c385d2f`) + 증분.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | AC1 · D-004·D-006 | NEW | — |
| R-02 | R | AC4 · ADR-027 | NEW | — |
| AR-01 | AR | AC2 · D-001·D-003 | NEW | — |
| AR-02 | AR | AC3 · D-002 | CHANGED | 0345 세션 이벤트 이름·ACP 표 |
| SD-01 | SD | AC5 · ADR-016 | INHERITED(회귀 잠금) | 0346 발행기 · 0350~0354 처리기 |
| MD-01 | MD | §10-B · D-003 | NEW | — |
| MD-02 | MD | §10-C · D-002·D-003·D-005 | CHANGED | 0324 EP-15 송신기 |
| MD-03 | MD | §10-D · D-004·D-005·D-007 | CHANGED | 기록기 `persist` |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 어댑터 → … → DB | AT-01 + 보호 픽스처 · 골든(ΔV1 — §20) | C5~C8 · M1 | T2 |
| VP-02 | R-02 ↔ AT-02 · (0345·0346·0358 문서) | REQUIRED · REGRESSION | 문서 | AT-02 · `session-protocol-docs` · `session-publisher-adr` · `acp-sdk-adr` | — | T3 |
| VP-03 | AR-01 ↔ IT-01 | REQUIRED | 처리기 client → 저장 프레임 | IT-01 + 보호 픽스처(ΔV1 — §20) | C1~C4 · M2·M6 | T2 |
| VP-04 | AR-02 ↔ IT-02 · (0345 IT-02) | REQUIRED · REGRESSION | 컴파일러 | IT-02 · `session-events.contract` | — | T1 |
| VP-05 | SD-01 ↔ (0346·0350~0354 ST) | REGRESSION | 발행기 · 처리기 · 조정자 | 사본 열둘(§19 표) | — | T1 |
| VP-06 | MD-01 ↔ UT | REQUIRED | 처리기 모음 · acp-content | `acp-received.test.ts` · `acp-content.test.ts` | C1·C2 · M4·M6 | T1 |
| VP-07 | MD-02 ↔ UT | REQUIRED | 송신기 | 송신기 시험 여섯(§19) | C3·C4 · M2·M5 | T1 |
| VP-08 | MD-03 ↔ UT | REQUIRED | 기록기 | `writer.session-events.test.ts` · `tool-call-payload.test.ts` | C5~C7 · M1·M3 | T2 |

# Part II — Technical Design

## 8. Research — 지금 저장 경로

| 대상 | 검색 | N | 의미 |
|---|---|---|---|
| 기록기가 처리하는 옛 이벤트 | `writer.ts` `persist` switch | 12 종류 | §10-D 표의 행 |
| 송신기가 피어로 보내는 호출 | `persistence-sender.ts` `deps.link.(notify\|request)` | 10 | `turn.begin` · `turn.event`(옛 이벤트 · 계획 검토) · `turn.artifactEvent` · `turn.askAnswers` · `turn.failureEvent` · `turn.commitUser` · `turn.end` · `provider.event` · `provider.forget` |
| 처리기가 받는 갱신(기준 트리 시나리오) | 골든 캡처의 `received` | text 6 · tool 9 · thinking 9 · subagent 11 · error 6 · work 6 · turns 11 | 짝 없는 것: `config_option_update` · `user_message` · `state_update`(running · idle) |
| 조정자가 원천을 복사해 내는 자리 | `turn-coordinator.ts` `{ ...rawEv` · `{ ...coerced` · `{ ...clean` | 4(`:325`·`:336` 실패 · `:434` session.updated · `:448` 백그라운드 정착) | 차례 번호로 짝을 찾으면 복사본도 같은 짝(§10-B U5) |
| 구간 id 소비처 | `rg -l responseBoundaryId app/src`(시험 · 조정자 제외) | 5 파일(송신기 · `queries.ts` · `native-projection.ts` · `workActivity.ts` · `ipc.ts`) | D-005 근거 |
| 저장 시험 경계 | 규칙 (n) · `ALLOWED.n.e2e` | — | AT-01·IT-01 은 에이전트+데이터를 함께 조립 → `scripts/e2e` 등록 |

## 9. Architecture — AS-IS → TO-BE

```text
AS-IS  어댑터 ─ACP→ 처리기 client(상태 · 그림자)
            └─옛 이벤트 묶음→ 처리기 → 조정자 → 발행기[저장 송신(ev) → 제목 → 중계(ev)] → 피어 → 수신기 → 기록기(ev)
TO-BE  어댑터(acp-content: 갱신 → 원천 짝) ─ACP→ 처리기 client(상태 · 그림자 · 받은 갱신 모음)
            └─옛 이벤트 묶음→ 처리기(차례 번호) → 조정자 → 발행기[저장 송신(키 매김 → takeAcp → 세션 이벤트) → 제목 → 중계(ev)]
                                                    → 피어(event) → 수신기(사용량: usage_update) → 기록기(세션 이벤트)
```

## 10. 계약 / 타입 / 강제 지점

### 10-A. 세션 이벤트와 Orcinus orca 필드(IT-02 가 잠근다)

| 종류 | `acp`(ADR-015 표) | `oo`(1단계) | 만드는 자리 |
|---|---|---|---|
| `session.message` | 메시지 · 생각 · 조각 · 삽입 | `messageKey` | 받은 갱신 |
| `session.tool` | `tool_call_update` · 내용 조각 | `messageKey` · `isError`(끝 상태 cancelled 만) · `askAnswer` · `settled`(처리기 정착 — ACP 없음) | 받은 갱신 · 처리기 |
| `session.state` | `state_update` · `usage_update` | `messageKey` · `responseBoundary`(D-005) · `error`·`failure`·`nativeMessageId`(턴 실패) | 받은 갱신 · 처리기 |
| `session.permission` | (요청·응답) | `planReview { toolCallId, input }` | 처리기(계획 검토) |
| `session.task` | 하위 세션 · 터미널 · `task:` 도구 호출 | `messageKey` · `notice`(백그라운드 정착 알림) | 받은 갱신 · 처리기 |
| `session.info` | 세션 정보 · 설정 옵션 | `patch`(세션 확정·패치) | 받은 갱신 · 처리기 |
| `session.compaction` | 압축 | `messageKey` | 받은 갱신 |
| `artifact.published` | 없음 | `messageKey` · `toolCallId` · `publicationId`(확인 전) | 처리기(담은 출력) |
| 나머지 일곱 | ADR-015 표 | `never`(뒤 단계) | — |

`sessionId` 는 ACP 값이 있으면 그 갱신의 세션(하위 세션이면 `subagent:<부모 도구 id>`), 없으면 채널 세션이다. 하위 세션 규칙은 `app/src/node/shared/acp-child-session.ts` 한 곳(대응 · 기록기)이다 — 에이전트·데이터 호스트만 값으로 닿아 배치 규칙 (m) 이 `src/node` 를 요구한다(ΔV1, r1 실측). 2단계에서 창이 쓰면 `src/shared` 로 올린다.

### 10-B. 짝 꺼내기 규칙 — MD-01 (`app/src/agent/features/sessions/acp-received.ts`)

| 칸 | 규칙 | UT 입력 |
|---|---|---|
| U1 | 짝 없는 갱신은 가져간다 | 상태 전이 · 삽입만 있는 모음 → 다음 이벤트가 모두 가져감 |
| U2 | 짝이 이 이벤트(같은 차례 번호)면 가져간다 | 내용 갱신 둘 + 그 원천 |
| U3 | 짝이 앞 이벤트면 버린다(흡수·버림) | 철회 갱신(원천 흡수) 뒤 telemetry |
| U4 | 짝이 뒤 이벤트(라우팅 전 · 큰 번호)면 멈추고, 그 뒤 짝 없는 갱신도 남는다 | telemetry 뒤 압축 요약 글 · idle |
| U5 | 차례 번호 없는 이벤트(조정자가 만든 · 복사한)는 마지막으로 낸 이벤트의 번호로 꺼낸다 | 백그라운드 정착 복사본 · 구간 시작 |
| U6 | 채널을 내리면 라우팅되지 않을 원천의 갱신을 버린다 | `retire()` 뒤 새 채널 |
| U7 | 이 이벤트의 짝 뒤 짝 없는 꼬리는 다음 짝 전까지 함께 가져간다 | usage_update(짝) · idle |

처리기 배선: client 안쪽 `update` 가 현재 채널의 갱신을 `received(notification, acpSourceOf(update))` 로 모은다 · `routeBatch`(에코 거른 뒤)·턴 범위 소비가 `routed(events)` · 조정자에게 낼 때 `delivered(ev)` · `retireChannel` 이 `retire()` · `SessionRuntime.takeAcp(ev)`.

### 10-C. 송신기 대응 — MD-02 (`persistence-sender.ts`)

| 칸 | 옛 이벤트(발행 · persist) | 세션 이벤트 | UT 입력 |
|---|---|---|---|
| S1 | `session.updated` | ACP 없는 `session.info { patch }` 먼저 | 세션 확정 |
| S2 | `response.boundary` | ACP 없는 `session.state { responseBoundary, messageKey }` | 시작 · 끝(주인 키) |
| S3 | `tool.call.completed` 짝 없음 | ACP 없는 `session.tool { settled, messageKey }` — 영수증이면 이것이 요청 | 처리기 정착 · 영수증 |
| S4 | `output.captured` | ACP 없는 `artifact.published` — 요청 | 담은 출력 |
| S5 | `subagent.task` settled + background | ACP 없는 `session.task { notice, messageKey }` + 받은 갱신 | 정착 알림 |
| S6 | 받은 갱신 | 종류 표(`task:` → `session.task`) · 세션 = 갱신의 세션 · `messageKey` = 원천의 키(원천에 키를 매김) | 하위 세션 갱신 · 구간 시작과 함께 꺼낸 도구 완료(주인 키) |
| S7 | 도구 끝 상태 갱신 | cancelled → `oo.isError` = 원천 `isError`(참·거짓) · 그 밖 없음 · `askResolved` → `oo.askAnswer` | 거부(참) · 실행 안 됨(거짓) · 답 |
| S8 | 산출물 확인 | 그 도구의 끝 상태 갱신(또는 S3)만 `turn.artifactEvent`, 앞뒤는 차례대로 `turn.event` | 영수증 + 꼬리 갱신 |
| S9 | `permission.requested`(persist) | 계획 검토면 `session.permission { planReview }`, 아니면 없음 | 계획 검토 · 일반 승인 |
| S10 | 턴 실패(`commitFailure`) | `turn.failureEvent { event: session.state { messageKey, error, failure, nativeMessageId? } }` | 영수증 |
| S11 | 실패한 턴 · 영수증 있는 오류 | 보내지 않음 | 저장 실패 뒤 |

### 10-D. 기록기 — MD-03 (`writer.ts`, 행 모양은 지금 그대로)

| 칸 | 세션 이벤트 | DB | UT 입력 |
|---|---|---|---|
| W1 | `session.state` idle + 끝 사유 · 채널 세션 | 마감(content · complete) | 끝 사유 없음(목록 갱신) · 하위 세션 idle → 마감 없음 |
| W2 | `session.message` `agent_message` | 글 파트 · 최상위면 preview · 하위 세션이면 `parentToolRunId` | 최상위 · 하위 |
| W3 | `agent_thought` | 생각 파트(`signature`) | 서명 있음·없음 |
| W4 | `tool_call_update` in_progress | 도구 호출 파트(`name` · `rawInput` · `providerTool` · 부모) · ExitPlanMode 교정 · 세션 전 보류 | 계획 · 세션 전 |
| W5 | 끝 상태 | 결과 upsert — `isError` = failed 또는 (cancelled 이고 `oo.isError` 참) · `askAnswer` 우선 · `_meta` 값 · 영수증 연결(채널·하위) | cancelled×(참·거짓·없음) · 답 · 하위 영수증 |
| W6 | `oo.settled` | 결과 upsert | 처리기 정착 |
| W7 | `artifact.published` | `linkOutput` → 확인 참조 반환 | 도구 · 구간 |
| W8 | `compaction_update` completed | 압축 경계 파트 | — |
| W9 | `oo.notice` | 정착 알림 파트 | — |
| W10 | `session.permission` | 계획 입력 · `updateToolCallInput` | 세션 전·후 |
| W11 | `oo.responseBoundary` | 구간 조각(Work 만) | code · work |
| W12 | `_meta` nativeMessageId | 채널 세션만 바인딩 | 하위 세션 |
| W13 | 턴 실패 | `commitTurnFailure`(oo 값) | 키 불일치 → 던짐 |

수신기: `turn.event`·`turn.artifactEvent` 는 `event` 를 `persist` 에(확인 참조는 반환값), `turn.failureEvent` 는 `commitFailure` 에. `session.state` 의 `usage_update` 면 `_meta` 사용량을 `recordTurnUsage(turn, usage)` 에 먼저 넘긴다(D-007).

## 11. 구현 설계

| 작업 | 파일 | 내용 |
|---|---|---|
| T1 | `shared/session-events.ts` · `node/shared/acp-child-session.ts`(ΔV1) · `agent/adapters/common/acp-content.ts` · `agent/features/sessions/acp-received.ts` · `session-runtime.ts` · `agent/app/agent-host/persistence-sender.ts` · `bootstrap.ts`(송신기 `takeAcp` = 그 턴의 처리기) · `node/shared/peer-protocol.ts`(페이로드 타입 — 선택) | §10-A~C · 시제품 패치 그대로 시작해도 된다 |
| T2 | `data/app/data-host/persistence-receiver.ts` · `data/features/history/writer.ts` · `tool-call-payload.ts`(구조 입력) · `usage/tracker.ts`(`recordTurnUsage(turn, usage)`) · `node/contracts/turn.ts`(보류 계획 호출 타입) · `scripts/e2e/session-events-harness.testfixture.ts`(배선) · `ui-thread-rules.mjs`(`ALLOWED.n` — 정책 시험 1 · e2e 시험 2 · e2e 픽스처 2, ΔV1) | §10-D |
| T3 | `docs/decisions/027-session-events-storage.md`(신규) · ADR-015 · `decisions/README.md` · `docs/INDEX.md` · `arch/backend/runtime-ipc.md` | AT-02 |

### 표 R — 이 handoff 가 바꾸는 기존 시험(비보호 · 구현자가 옮긴다)

| 파일 | 이유(시제품 실측) |
|---|---|
| `agent/app/agent-host/persistence-sender.test.ts` · `.scenarios` · `.contract` · `.continuity` · `settlement.contract.test.ts` · `persistence-scenarios.testfixture.ts` · `app/chat-turn/background.integration.test.ts` | 저장 프레임 `ev` → `event`(실패 35) |
| `node/shared/contract-persistence.testfixture.ts` · `data/app/data-host/persistence-replay.testfixture.ts` · `persistence-receiver*.test.ts` · `turn-failure.db.test.ts` | 표본 프레임이 세션 이벤트 — 송신 쪽 시험은 `createAcpContent().map` 으로 받은 갱신을 만든다 |
| `data/features/history/writer*.test.ts` · `planMode.contract` · `last-model` · `usage/tracker*.test.ts` · `agent/app/chat-turn/turn-context.test.ts` · `scripts/e2e/artifact-sdk-live.test.ts` | 입력이 세션 이벤트 · 사용량 인자 · 보류 계획 호출 타입(타입 오류 152, 14 파일) |

옮길 때 시험 안에서도 옛 이벤트 → 세션 이벤트 해석기를 만들지 않는다 — 세션 이벤트 표본을 직접 쓰거나 대응(`createAcpContent`)으로 만든다.

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

- 피어 메시지 수: 옛 이벤트 1 → 받은 갱신 수(조각마다 1 — 지금 `message.delta` 마다 1 과 같은 차수) + 처리기 사실. 짝 없는 갱신(설정 · 삽입 · 상태 전이)이 더해진다(시나리오당 2~4).
- 처리기 모음은 꺼낼 때마다 비고, 채널을 내리면 라우팅되지 않을 원천 몫을 버린다(U6) — 무한히 쌓이지 않는다.
- 리스크: 흡수 경로를 놓치면 짝이 남아 뒤 갱신을 막는다 — 차례 번호로 앞 이벤트 몫은 버리므로 막힘은 "라우팅되지 않은 원천"뿐이고 U6 이 닫는다.

## 13. 선언 경계

| ID | 경계 | 근거 |
|---|---|---|
| B1 | 처리기·조정자가 흡수하는 이벤트(철회 · 예약 · 하네스 입력 · 다른 세션 오류 · 중단 뒤 꼬리)의 짝 갱신은 저장하지 않는다 | 지금도 그 이벤트는 기록기에 가지 않는다 · 철회 결과는 처리기 정착(S3)이 싣는다 |
| B2 | 확장 갱신(`_com.orcinus-orca/*` — 담은 출력 · 예약 · 백그라운드 도구)은 `acp` 로 싣지 않는다 | ADR-015 표 — `artifact.published`·`session.schedules` 는 ACP 값이 없다 · IT-01 은 `session/update` 만 센다 |
| B3 | `provider.event`(백그라운드 기록)는 그대로 | 4단계(D-006) |
| B4 | Work 구간 기준 그대로 | 2단계(D-005) |
| B5 | 화면 중계는 옛 이벤트 그대로 | 2단계 |
| B6 | 세션을 정하기 전 모은 갱신의 원천이 이미 낸 이벤트면 버린다 | 두 어댑터 모두 내용 전에 세션을 정한다(`adapter.ts` init 에서 `lifecycle.bind` · `opencode/v1/channel.ts:422`) |
| B7 | 이 PC 의 기록기 DB 시험 | CI(D-008) |
| B8 | 턴의 마지막 발행 뒤 받은 짝 없는 갱신은 다음 턴의 첫 발행과 함께 간다 | 기록기는 끝 사유 있는 채널 idle 만 마감으로 본다(W1) |

## 18. 영향 받는 파일 / 문서

§11 표 · 표 R. 문서: ADR-027 신규 · ADR-015 · `decisions/README.md` · `docs/INDEX.md` · `arch/backend/runtime-ipc.md`(저장 스트림 서술).

## 19. 게이트와 시간 분배

### 시간 분배

| 작업 | pair | 핵심 자리 · 변이 | 추정 |
|---|---|---|---|
| T1 | VP-06 · VP-07 · VP-04 · VP-05(≈ 3+5+6+10 s) | C1 7×3 · C2 1×5 · C3 21×3 · C4 18×3 · M2·M4·M5·M6 4×4 | ≈ 205 s · ΔV1 probe 실측 177 s / **250 s** |
| T2 | VP-08 · VP-03 · VP-01(≈ 3+5+5 s) | C5 7×6 · C6 14×6(ΔV1 — UT 더함) · C7 33×3 · C8 3×5 · M1·M3 2×4 | ≈ 245 s · ΔV1 probe 실측 217 s / **290 s** |
| T3 | VP-02(≈ 3 s) | — | ≈ 3 s · probe 3 s / 60 s |

- 실측(시제품): AT-01 4.97 s · IT-01 4.96 s · IT-02 쌍 6.4 s · VP-05 9.6 s(71 통과) · UT 하나 2.3~2.8 s. oracle 은 `--bail 1 --testTimeout 3000`.
- VP-05 사본: `session-publisher.stages` · `session-order`(S-12) · `acp-content.recorded` · `session-runtime.{port-state,acp-port,acp-state,acp-scope,acp-insertion,acp-prompt}` · `claude-insertion-confirm` · `opencode-insertion-confirm` · `turn-coordinator.insertion`.
- VP-07: `persistence-sender.test.ts` · `.scenarios` · `.contract` · `.continuity` · `settlement.contract` · `background.integration`.

### gate.json

`base` = `53c385d2f`. 보호 시험 6(시험 4 + 픽스처 · 골든) · pair 8 · 핵심 자리 8(시제품 좌표 — [`prototype.patch`](prototype.patch) 적용 트리) · 등록 변이 6(M1 생각↔글 · M2 갱신 세션↔채널 세션 · M3 질문 답↔원 결과 · M4 버림↔가져감 · M5 cancelled↔failed · M6 짝 있음↔없음) · 작업 3(T1 280 s · T2 260 s · T3 60 s). `gate.mjs 0359 --dry-run` 형식 오류 없음 · 이번 라운드 변이 110. ΔV1: VP-01·VP-03 `tests` 에 보호 픽스처·골든 · C6 oracle 에 기록기 UT · 동치 11(§20).

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'takeAcp\|acpSourceOf\|acpReceived\|sessionEventTypeOf\|event\.oo\|event\.acp\|oo\.(messageKey\|isError\|askAnswer)\|recordTurnUsage\|sources\.set\|head\.source\|out\.push\(head' app/src -g '!*.test.*' -g '!*.testfixture.*'` | 58줄 · 운반 후보 49 · 목록 44 · 제외 5 · 미분류 0 · 목록만 0(정상) |

- 목록(시제품 좌표): `acp-received.ts:51-65` · `acp-content.ts:165-167` · `session-runtime.ts:377·432·946-948·977·1053·1209·1339` · `persistence-sender.ts:371-397·427-455` · `writer.ts:319-346·356-560` · `persistence-receiver.ts:104-110`.
- 제외 5: `shared/history-panels/projection.ts:684·703·709·720`(첨부 투영의 다른 `sources` 맵) · `adapter.ts:1110`(`resources.set` — 하네스 자원).

### 19-C. 보호 시험 실패 확인

- 골든: 기준 트리 `53c385d2f` + [기준 하네스](harness/session-events-harness.testfixture.ts)로 일곱 시나리오를 두 번 떠 바이트 같음.
- 기준 트리에서: AT-01 7/8 red(`ev` 있음 — 골든 개수 사례만 통과) · IT-01 7/7 red(저장 ACP 0) · IT-02 red(`SessionEvent`·`SessionEventOoValues` 없음) · AT-02 4/4 red. IT-01 의 키 대조 부분은 기준 트리에서도 통과한다(회귀 잠금).
- 시제품에서: 넷 모두 통과 · S-12 정정본은 기준 트리 7/7 · 시제품 7/7.

### 19-E. 문서 회귀(VP-02)

| 고치는 문서 | 그 문서를 읽는 보호 시험(사본) |
|---|---|
| `docs/decisions/README.md` · `docs/INDEX.md` · ADR-015 | 0345 `session-protocol-docs` · 0346 `session-publisher-adr` · 0358 `acp-sdk-adr` · 0347~0357 ADR 시험(목록 행 형식) |
| `docs/arch/backend/runtime-ipc.md` | 0346 `session-publisher-adr` |

### 19-G. 그 밖의 gate

- 시제품 트리 실측: `tsc -p tsconfig.node.json` 0 오류 · `tsc -p tsconfig.test.json` 오류 152(표 R 14 파일 — 옮길 몫) · 보호 시험·S-12 사본 `eslint` 0 · `vitest run src/agent src/shared src/node scripts/policy` 실패 = 표 R 송신기 시험 6 + SQLite 기준선(`native-cursor`) + AT-02(문서 전) · VP-05 71 통과.
- `ui-thread-rules.mjs` `ALLOWED.n` 에 사유와 함께 등록한다(규칙 (n) — 에이전트·데이터 함께 조립): 정책 시험 `session-events-storage-adr` · e2e 시험 둘 · e2e 픽스처 둘(하네스 · 보호 픽스처 — 규칙 (n) 의 등록 표는 `scripts/e2e` 의 실제 파일 집합이다, ΔV1 r1 실측).
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · 기록기·수신기 DB 시험은 CI(또는 Node ABI 로 다시 빌드한 로컬).
- 사람 실기: 없음.

## 20. ΔV1 — r1 PLAN_GAP 정정(설계 턴, 2026-12-16)

판정: r1 구현 보고([`r1.md`](evidence/gate/r1.md) — pair 8/8 · 등록 변이 6/6 red · 항 변이 94/110 red)의 PLAN_GAP 3 은 모두 설계 결함이다 — `gate.json` 을 고치고 결정·AC·보호 시험은 그대로다. 구현자의 설계 대비 차이 둘도 저장소 규칙이 강제한 것이라 본문 좌표를 고친다.

| r1 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| 비실행 보호 픽스처·골든(`protectedTests` 2 · `gate.mjs:188` "어느 pair의 tests에도 없다") | 채택 — `gate.mjs` 는 보호 사본마다 pair 실행 대상이기를 요구하는데 설계가 그 규칙을 놓쳤다 | 픽스처·골든을 소비하는 pair 의 `tests` 에 넣는다 — VP-01(시험 · 픽스처 · 골든) · VP-03(시험 · 픽스처). 보호 대조(원본 = 사본)는 그대로 | vitest 는 맞는 시험 파일이 하나라도 있으면 시험 파일이 아닌 거르개를 무시한다 — `vitest run session-events-storage.test.ts …testfixture.ts …golden.json` exit 0 · 8 통과, 픽스처만 주면 exit 1(실측) |
| C6 oracle 이 AT-01 만이라 그 시나리오가 닿지 않는 갈래의 변이 5 생존(`writer.ts:378-if1·or2·or3` · `393-spread1·ternary3`) | 채택 — C5·C7 과 같이 기록기 UT 를 oracle 에 넣는다 | C6 `oracleCommand` = `writer.session-events.test.ts` + AT-01 | 다섯 모두 동치가 아니다 — 세션 전 글 · ACP 없는 이벤트 · 하위 세션 생각의 부모 도구가 DB 에서 달라진다 |
| 동치 11 | 11 모두 동치 — 아래 표 | `gate.json` `equivalents` 11 | 변이 원문은 `r1.json` `mutants[].spec` |
| 차이 ① `acp-child-session.ts` 를 `src/node/shared/` 에 | 수용 — 배치 규칙 (m)(에이전트·데이터만 값으로 닿음) | §10-A · §11 좌표 | `check-ui-thread` |
| 차이 ② `ALLOWED.n` 정책 시험 1 · e2e 픽스처 2 더 등록 | 수용 — 규칙 (n) 등록 표는 실제 파일 집합 | §11 · §19-G | `check-ui-thread` |

| 동치 변이 | 자리 | 동치 근거 |
|---|---|---|
| `persistence-sender.ts:381-and2` | C3 | `'messageKey' in source` 는 TS 좁히기 전용 — `source.messageKey !== undefined` 는 키가 없어도 거짓이라 참거짓이 같다 |
| `persistence-sender.ts:384-and2` | C3 | 원천이 `tool.call.completed` 인 갱신은 대응상 끝 상태 `tool_call_update` 와 하위 세션 소개뿐 — 소개는 status 가 없고 toolCallId 는 없거나 부모 Task·Agent(질문 도구 아님) |
| `persistence-sender.ts:433-and3` | C4 | 처리기 사실이 있는 도구 완료는 짝이 없을 때뿐이라 `own === undefined` 가 늘 참 · 다른 사실은 확인이 필요 없다 |
| `writer.ts:393-ternary2` · `394-ternary2` | C6 | 생각 파트 payload 의 `undefined` 값 키 — `JSON.stringify` 가 빼서 저장 행이 같다 |
| `writer.ts:461·464·465·468·471-ternary2` | C7 | 도구 결과 입력의 `undefined` 값 키 — 받는 `persistToolResult` 가 다시 `!== undefined` 로 걸러 저장 행 · `linkPublication` 인자가 같다 |
| `persistence-receiver.ts:104-and2` | C8 | `usage_update` 는 `session.state` 에만 실린다(ADR-015 표 · IT-02 · 송신기 종류 표) |

- 핵심 자리 좌표는 구현 트리(`83444248a`)에서도 같은 코드를 가리킨다(C1~C8 · M6 줄 확인). 시간: r1 304 s(T1 변이 109 s · T2 변이 149 s) + C6 UT 추가 ≈ +20 s.
- 설계자 probe(구현 트리 `83444248a` · 정정한 `gate.json`, 결과 파일은 판정이 아니라 남기지 않았다): **PASS** · 425 s / 600 s · 보호 6/6 동일 · pair 8/8 · 변이 110 — red 99 · 동치 11 · 찾은 것 0. C6 의 비동치 5 는 기록기 UT 로 모두 red. 작업 예산은 실측(T1 177 s · T2 217 s)에 맞춰 T1 250 s · T2 290 s 로 나눴다(합 600).
- 구현자 다음 턴(r1.1): 코드 변경 없이 정정한 `gate.json` 으로 게이트를 다시 돌려 `[구현자 기입]` 을 r1.1 로 고치고 `impl/IMPL_DONE` 으로 넘긴다.

## READY self-review

- Decision Ledger ↔ AC 충돌 0(§3 갱신 메모) · NEW·CHANGED 노드마다 REQUIRED pair · INHERITED SD-01 REGRESSION pair(VP-05).
- 보호 시험 4 원본 + 픽스처 · 골든 · 기준 트리 실패 확인(§19-C) · 시제품 통과 · 앞 handoff 보호 시험 정정은 S-12 하나(D-009, 원본·사본 함께, 기준 트리·시제품 모두 통과).
- `gate.json` dry-run 형식 오류 0 · 시간 분배 ≤ 600 초 · §10 census 미분류 0.
- 설계 커밋은 구현 산출(생산 코드 · 새 보호 사본 · 문서)을 담지 않는다 — 시제품은 패치 파일로만 둔다. 비기능이라 Claude 가 구현한다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | T1(`shared/session-events.ts` · `node/shared/acp-child-session.ts` · `acp-content.ts` · `acp-received.ts` · `session-runtime.ts` · `persistence-sender.ts` · `bootstrap.ts` `takeAcp` 배선 · `acp-received.test.ts`), T2(`persistence-receiver.ts` · `writer.ts` · `tool-call-payload.ts` · `usage/tracker.ts` · `node/contracts/turn.ts` · `scripts/e2e/session-events-harness.testfixture.ts` · `ui-thread-rules.mjs` · `writer.session-events.test.ts`), T3(`docs/decisions/027-session-events-storage.md` 신규 및 `015` · `decisions/README.md` · `docs/INDEX.md` · `runtime-ipc.md` 갱신), 표 R(기존 테스트 21개 파일 `SessionEvent`·`event`·`recordTurnUsage`·`pendingPlanToolCalls` 전환) 구현 완료. 보호 시험 6건 원본과 바이트 동일 복사. |
| 게이트 결과 | [r1.md](evidence/gate/r1.md) — **FAIL (PLAN_GAP 3건만 잔여)** · 304s/600s · 보호 시험 6/6 동일 · pair **8/8 통과**(VP-01 8/8 · VP-02 19/19 · VP-03 7/7 · VP-04 3/3 · VP-05 71/71 · VP-06 15/15 · VP-07 70/70 · VP-08 11/11) · 등록 변이 **6/6 red**(M1~M6) · 항 변이 110개 중 red 94 · green 16(비동치 C6 oracle 누락 5 + 동치 11) · SKIP 0. 추가 게이트: `npm run typecheck`(node·web·test 0 오류) · `npx eslint --quiet --cache .`(0 오류) · `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` 전부 PASS. (SQLite DB 테스트는 로컬 Electron ABI 기준선상 CI에서 실행) |
| 설계 대비 차이 | ① `acp-child-session.ts`를 `app/src/shared/` 대신 `app/src/node/shared/acp-child-session.ts`로 배치: `check-ui-thread.mjs` 규칙 (m)이 `agent`+`data`에서만 값 import되는 모듈을 `src/node/`로 강제하기 때문(2단계 렌더러 소비 시 `src/shared/`로 승격). 대체물 실패 모드 4축(만료·공유·재진입·다른 무효화): 무상태 순수 접두사 변환 함수 2개뿐이라 모두 해당 없음(AC-01·VP-01·VP-03 통과 확인). ② `ui-thread-rules.mjs` `ALLOWED.n`에 0359 정책 시험 1건(`scripts/policy/session-events-storage-adr.test.ts`)과 E2E 픽스처 2건(`scripts/e2e/session-events-harness.testfixture.ts`, `scripts/e2e/session-events-storage.testfixture.ts`)을 추가 등록해 규칙 (n) 통과. |
| Product/UX 파생 검토 | 비기능 저장 경로 리팩토링(새 사용자 대면 문자열·렌더러 라이브 스트림·DB 스키마 변경 없음). 저장 실패·중단·영수증 있는 오류·산출물 확인 대기 경로는 기존 Part I 상태표와 동일하며 AT-01 골든 7시나리오·`settlement.contract`·`persistence-sender` 테스트로 동등성 확인. |
| 발견 | **PLAN_GAP 3건(`gate.json` 정정 필요 — 구현자 수정 불가, INDEX `plan/DRAFT` 복귀)**:<br>1. **비실행 보호 픽스처 등록**(`gate.json` `protectedTests`): `app/scripts/e2e/session-events-storage.testfixture.ts`와 `app/scripts/e2e/session-events-storage.golden.json`이 `protectedTests`에 들어 있으나 어느 `pair.tests`에도 없어 `gate.mjs:188`이 무조건 FAIL(`실행되지 않는 보호 시험`) 판정. 비실행 픽스처·골든 JSON을 `protectedTests`에서 분리하거나 `gate.json` 정정 필요.<br>2. **C6 `oracleCommand` 누락**(`gate.json` `criticalSites` C6): C5와 달리 C6(`writer.ts:378-396`)의 `oracleCommand`가 보호 시험 `scripts/e2e/session-events-storage.test.ts`만 실행해, 보호 시험에 없는 `!turn.dbSessionId`·`!acp`·하위 세션 `agent_thought` 분기 변이 5건(`TM-writer.ts:378-if1`, `378-or2`, `378-or3`, `393-spread1`, `393-ternary3`)이 green으로 남음. 이미 `src/data/features/history/writer.session-events.test.ts`에 해당 킬 케이스를 구현했으므로 C6 `oracleCommand`에 `src/data/features/history/writer.session-events.test.ts` 추가 요청.<br>3. **동치 변이 11건**(`gate.json` `equivalents` 등록 요청):<br>· C3: `TM-persistence-sender.ts:381-and2`(`'messageKey' in source`는 TS narrowing 전용, JS 동치), `TM-persistence-sender.ts:384-and2`(비-`tool_call_update`에는 `status`/`toolCallId` 부재로 `status === 'cancelled'` 거짓 · `askResolved.get(undefined)` undefined)<br>· C4: `TM-persistence-sender.ts:433-and3`(`own !== undefined`인 `tool.call.completed`에서 `processorFact(..., true)`는 `undefined` 반환으로 `if (fact)` 미진입)<br>· C6: `TM-writer.ts:393-ternary2`, `TM-writer.ts:394-ternary2`(`JSON.stringify` 직렬화 시 `undefined` 키 탈락으로 저장 행 동치)<br>· C7: `TM-writer.ts:461-ternary2`, `464-ternary2`, `465-ternary2`, `468-ternary2`, `471-ternary2`(동일 `JSON.stringify` `undefined` 키 탈락; `464`의 `linkPublication`도 `undefined`/미기재 동치)<br>· C8: `TM-persistence-receiver.ts:104-and2`(`usage_update`는 `session.state`에만 존재). |

## [검증자 기입] 파생 이슈


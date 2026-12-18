# Plan — 0360-session-events-screen

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 시리즈 결정(T-01~T-08)과 단계 표는 [시리즈 design](../0359-session-events-storage/design.md)이 갖고, 이 plan 은 그 2단계 화면 쪽이다. 앞 결정은 [ADR-015](../../decisions/015-acp-v2-session-protocol.md) · [ADR-016](../../decisions/016-session-publisher.md) · [ADR-019](../../decisions/019-acp-content-updates.md) · [ADR-027](../../decisions/027-session-events-storage.md) · [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) §8 이 갖는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0360-session-events-screen` |
| 작성자 | Claude Code |
| 일자 | 2026-12-16 |
| 매핑 | H5 2단계 화면 쪽(사용자 결정 2026-12-16 — 하나로). 표시 규칙이 바뀌는 기능 변경이라 구현은 구현 에이전트가 한다 |
| 상태 | **READY(ΔV4)** — 보호 시험 6 + 골든(ST-01 9 사례) · S-12 6 + ΔV1 2 + ΔV2 3 + ΔV3 형식 5 · 시제품([`prototype.patch`](prototype.patch) · [`prototype-dv3.patch`](prototype-dv3.patch) · [`prototype-dv4.patch`](prototype-dv4.patch)) · `gate.json`(동치 1) · 정정은 §20(r1) · §21(r1.1) · §22(r1.2) · §23(r1.3) |
| 기준 커밋 | `f98e3a198`(0359 verify 2 PASS) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 창 포트 채팅 이벤트(`oo:chat:event`)는 옛 이벤트(`NormalizedEvent`)이고, 화면은 그 종류로 진행·끝·버블 자리를 추측한다(재설계 문서 §8 "renderer 추측 넷"). 1단계 뒤 저장은 세션 이벤트를 읽지만 화면은 아직 옛 표현이다.
- 완료 후 달라지는 것: 창도 세션 이벤트를 받는다 — 저장과 같은 처리기 갱신(ACP 값)과 Orcinus orca 필드다. 진행 = running, 끝 = idle 하나, 보낸 메시지는 삽입까지 보류, Work 구간 = running→idle(구간 id 는 ACP 확장).
- 성공 한 문장: 같은 하네스 입력에서 화면에 남는 대화는 기준 트리와 같고, 창이 받은 ACP 열은 처리기가 받은 열과 같으며, 진행·버블·끝·구간은 ACP 상태 갱신과 삽입만으로 정해진다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 라이브 세션 2026-12-16 |
| 사용자 결정 | 2단계는 하나로(10분 게이트를 넘으면 그때 나눔) · 보낸 직후 = 안 B(재설계대로) · Work 구간 id = 지금 원리 유지 + ACP 확장 | 라이브 세션 2026-12-16(AskUserQuestion · 후속 답) |
| 앞 결정 | 셸 이름·옛 이름 제거·SDK 연결은 3·4단계 · 저장 형식 유지(상태 전이 기준) | 시리즈 design §2 |
| 표기 | "1단계 … 4단계" · "안 A / 안 B" — 번호·기호를 섞지 않는다 | 라이브 세션 2026-12-16 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 창 포트 채팅 통지(`oo:chat:event`)의 페이로드는 세션 이벤트다. 턴 스트림은 저장과 **같은** 세션 이벤트(같은 처리기 갱신 · 같은 Orcinus orca 필드)를 중계하고, 화면 전용 값만 `oo` 에 더한다. 옛 이벤트를 창으로 보내지 않는다. 백그라운드 채널(`oo:chat:background-event`)은 4단계 | 단일 원천(T-01) · 저장과 화면이 같은 순서·같은 값(재설계 §8) | 사용자 2026-12-16 · 시리즈 T-04 | ACTIVE | — |
| D-002 | 화면도 ACP 값을 고치지 않고 읽는다 — 화면 쪽에 세션 이벤트 → 옛 이벤트 해석기를 두지 않는다 | "acp 운영이 파편화되지 않는것" · 0359 D-004 와 같은 이유 | 사용자 2026-12-16 | ACTIVE | — |
| D-003 | 진행 표시 = 채널 세션 `state_update` running·requires_action, 끝 = 채널 세션 `state_update` idle 하나(끝 사유로 끝남·중단·실패). 화면은 사용량·중단·실패 영수증으로 턴을 닫지 않고, 첫 모델 출력으로 턴을 열지 않는다 | 재설계 §8 "끝 이벤트 셋·경로 둘" · "renderer 추측 넷" | 재설계 합의 2026-12-11 · 사용자 2026-12-16 | ACTIVE | — |
| D-004 | 보낸 직후 = 안 B: 보낸 메시지는 대화에 바로 보이되 '보내는 중'(보류)이고, 처리기가 삽입을 확인하면(`prompt.accepted`) 그 차례에 정식 버블이 된다. 진행 표시는 running 에서 켠다. 낙관 커밋(0068)과 미확정·고아 강등 규칙을 지운다 | 재설계 §8 "내가 보낸 prompt는 응답(messageId)이 올 때까지 보류로 표시" | 사용자 2026-12-16 | ACTIVE | 0068 낙관 커밋을 대체 |
| D-005 | 버블 자리 = 삽입 — 응답 중에 보낸 메시지는 대기 줄에 있다가 삽입된 차례에 버블이 선다. 한 running 구간에 삽입이 여럿일 수 있다 | 재설계 §8 | 재설계 합의 | ACTIVE | — |
| D-006 | Work 응답 구간 = running → idle. 구간 id 는 수명 기계가 running 에 들어갈 때 정해 그 구간의 `state_update`(running · 끝 idle)에 `_meta["com.orcinus-orca/segment"]` 로 싣는다(ADR-019 확장 규칙). 끝 결과 = idle 끝 사유(end_turn·max_tokens·max_turn_requests·refusal → 끝남 · cancelled → 중단 · error → 실패). 턴 실패 영수증의 `responseBoundaryId` 는 그 구간 id 다. 저장·화면이 이 값으로 구간 조각을 만든다 | 사용자 2026-12-16 "지금 원리 유지하되 acp 확장으로" · 2026-12-15 상태 전이 기준 | 사용자 | ACTIVE | 0359 D-005(`oo.responseBoundary`)를 대체 · 시리즈 T-08 |
| D-007 | 창 이벤트 대응은 0345 퇴역 대응표를 따른다(§10-A). 후계가 없는 `message.submitted` · `turn.ended` · `input.echo` · `response.boundary` 는 창으로 보내지 않는다 | `ipc.ts` `RetiredEventSuccessors` · 0345 IT-02 | 0345 D-012 | ACTIVE | — |
| D-008 | 채널을 내릴 때도 수명 기계의 끝(idle cancelled)이 처리기에 먼저 닿는다 — 저장·화면의 끝은 언제나 idle 이다 | D-003 의 "끝 = idle 하나"가 중단·채널 종료에서도 성립 | 설계 턴 | ACTIVE | — |
| D-009 | 오라클 — 화면 골든(같은 하네스 입력에서 화면 대화의 끝 상태가 기준 트리와 같다) · 단일 원천(창 ACP 열 = 처리기가 받은 열 = 저장 ACP 열) · 화면 상태 전이 ST · 구간 id ST | 0359 D-008 과 같은 방식 — 사용자 PC 게이트는 SQLite·Electron 없이 | 설계 턴 | ACTIVE | — |

### 갱신 메모

- 첫 판(DRAFT → READY): D-001~D-009. READY 에서 §14 규칙 R1~R6(시제품 실측)을 더했다 — 결정 변경 없음.
- 결과(사용자에게 보이는 차이): 새 대화 첫 메시지가 삽입 전까지 '보내는 중' · 진행 표시가 running 부터 · Work 에서 응답 중 입력을 더해도 한 구간. 그 밖은 그대로.
- ΔV1(r1 PLAN_GAP, §20): 결정 변경 없음 — 앞 handoff 보호 시험 S-12 2 · C4 동치 1 · §10-A `prompt.accepted` 행 정정 · r1.1 요구 4(옛 `send` 지움 · 하위 세션 id 규칙 한 곳 · '보내는 중' 표시 · 비보호 시험 전환).
- ΔV2(r1.1 PLAN_GAP, §21): 결정 변경 없음 — ST-01 반환 타입 1줄 · 게이트 밖에서 깨진 앞 handoff 보호 시험 S-12 3(0346 출구 표 · 0351 CLI 통합 2)과 그 셋을 pair 에 넣음.
- ΔV3(r1.2 PLAN_GAP, §22): 결정 변경 없음 — R2 넓힘(불러온 대화의 열린 구간도 닫음) · R7(보내는 중은 보내기 진행) · R8(완료 표시는 끝남에서만) · ST-01 세 사례 · 경계 B4·B5 · 보호 원본 형식 5.
- ΔV4(r1.3 PLAN_GAP, §23): 결정 변경 없음 — 0351 CLI 통합 2 를 게이트에서 verify 필수 확인으로 옮김(환경마다 판정이 갈림) · ST-01 호스트 잃음 사례(R7) · 설계 질문 셋 답.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 화면의 추측 넷(진행·버블 자리·끝·구간)을 ACP 상태 갱신과 삽입으로 바꾼다 | 재설계 §8 · `chatStore.ts:621-640`(첫 출력으로 턴 열기) · `chatReducer.ts:1378·1529·1536`(끝 셋) |
| 더 작은 해법 | 창 앞에 해석기(세션 이벤트 → 옛 이벤트)를 두면 작지만 4단계에서 화면을 다시 쓴다 — 기각(D-002) | 사용자 "두 번 일하지 말것" |
| 기존 결정 충돌 | 0068 낙관 커밋을 대체(D-004, 사용자 결정) · 0345 퇴역 대응표 그대로(D-007) · 0359 D-005 대체(D-006, 사용자 결정) | §3 |
| 규모 | 화면 production 6 파일(`chatStore.ts` · `chatReducer.ts` · `eventCoalescer.ts` · `turnFailures.ts` · `ipc.ts` · `oo.ts`) + 시험 34 · 에이전트 창 생산자 · 수명 기계 · 기록기 구간 | §8 |

## 5. 동작 / 사용자 흐름

| 시나리오 | 지금 | 바뀐 뒤 |
|---|---|---|
| 새 대화에 첫 메시지 | 즉시 정식 버블 · 진행 표시 | 즉시 '보내는 중' 버블 → 삽입 확인에 정식 버블 → running 에 진행 표시 |
| 응답 중에 메시지를 더 보냄 | 대기 줄 → 처리기 확정에 버블 | 대기 줄 → 삽입 확인(그 차례)에 버블 |
| 응답이 끝남 | 사용량 · 중단 · 실패 영수증 중 하나로 끝 | idle 하나로 끝(끝 사유가 끝남·중단·실패) |
| 하네스가 스스로 시작한 응답(백그라운드 완료 알림 등) | 첫 모델 출력에 진행 표시 | running 에 진행 표시 |
| 실패 | 별도 실패 이벤트가 구간 id 로 묶음에 붙음 | 같음 — 구간 id 가 ACP 확장(`_meta`)에서 온다 |
| Work 에서 응답 중 입력을 더함 | 입력마다 구간이 끊김(`unknown`) | idle 까지 한 구간 |
| 다시 열기 | DB 그대로 | DB 그대로(1단계 저장 형식) |

## 6. 범위 / 비범위

| 범위 | 비범위 |
|---|---|
| 창 채팅 통지 페이로드 · 에이전트 호스트의 창 생산자 전부(턴 중계 · 직접 보냄 · 방송 · 데이터 호스트 중계) · 화면 수신(코얼레서 · store · reducer · 실패 · Work 구간) · 수명 기계 구간 id · 저장 구간 출처(0359 `oo.responseBoundary` → `_meta`) · 문서(ADR-028) | 백그라운드 채널(`oo:chat:background-event`)·`provider.event`·옛 이름 제거·SDK 연결(4단계) · 셸 이름(3단계) · 세션 로드 응답(DB 행 → 화면, 그대로) |

## 7. Requirements / Acceptance — `R ↔ AT`

| AC | 동작 기준(Given/When/Then) | 검증 시험 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC1 | Given 0359 의 시나리오 일곱, When SDK 흉내로 턴을 돌려 창 프레임을 화면 store 에 넣으면, Then 창 프레임은 모두 세션 이벤트(이름 열다섯 중 하나)이고 옛 이벤트가 없으며, 턴이 끝난 뒤 화면의 대화(메시지 · 파트 · 진행 표시 꺼짐)는 기준 트리 골든과 같다 | AT-01(§21) | 어댑터 → 처리기 → 조정자 → 발행기 → 송신기 중계 → 창 → store → reducer |
| AC2 | 같은 시나리오에서 창 프레임의 `{ sessionId, acp }` 열 = 처리기가 받은 열 = 저장 프레임의 열. 창과 저장이 같은 턴 이벤트에 싣는 세션 이벤트는 `acp` 가 같다 | IT-01 | 같은 경로 + 처리기 client + 피어 |
| AC3 | 화면 상태 전이(§10-C 표): 보낸 직후 보류 버블 · 진행 꺼짐 → `prompt.accepted` 에 정식 버블 → running 에 진행 → requires_action 에도 진행 → idle 에 진행 꺼짐 · 끝 사유별 결과. 첫 모델 출력·사용량은 진행을 바꾸지 않는다 | ST-01 | store → reducer |
| AC4 | 응답 중 삽입이 둘이면 버블이 각 `prompt.accepted` 차례에 서고, Work 구간은 하나다 | ST-01 | 같음 |
| AC5 | 수명 기계는 idle → running 마다 새 구간 id 를 정하고 그 running 과 끝 idle 에 같은 id 를 `_meta["com.orcinus-orca/segment"]` 로 싣는다. requires_action ↔ running · 목록 갱신은 id 를 바꾸지 않는다. 턴 실패 영수증의 구간 id 는 그 구간 id 다 | ST-02 | 수명 기계 → 처리기 → 조정자 |
| AC6 | 저장은 Work 구간 조각을 running·idle 의 구간 id 와 끝 사유로 쓴다 — 0359 골든 일곱이 그대로 통과한다 | AT-01(0359, 회귀) | 송신기 → 기록기 |
| AC7 | 창 세션 이벤트 타입 — `SessionEventOoValues` 의 창 칸(§10-B) | IT-02 | 컴파일러 |
| AC8 | ADR-028 이 결정·포기·invariant 와 경로를 갖고 ADR-015 · ADR-027 · 목록 · 라우팅 · 런타임 IPC · 화면 상태 문서가 가리킨다 | AT-02 | 문서 |
| AC9 | 앞 보호 시험 — 발행기 단계 · 세션 순서 · 처리기 상태 · 삽입 확정 · 0359 저장 · 수명 기계(구간 id 를 읽게 S-12) | REGRESSION pair | — |

## 7-A. V / Trace Matrix

Delta V — 기준 0359(`f98e3a198`) + 증분. pair 는 아래 표, 시험·시간은 §19.

| Pair | left ↔ right | requiredness | 작업 |
|---|---|---|---|
| VP-01 | R-01 ↔ AT-01(화면 골든) | REQUIRED | T2 |
| VP-02 | R-02 ↔ AT-02 · (0345·0346·0358·0359 문서) | REQUIRED · REGRESSION | T4 |
| VP-03 | AR-01 ↔ IT-01(창 단일 원천) | REQUIRED | T1 |
| VP-04 | AR-02 ↔ IT-02 · (0345 · 0359 IT-02 S-12) | REQUIRED · REGRESSION | T1 |
| VP-05 | SD-01 ↔ ST-01(화면 상태 전이) | REQUIRED | T2 |
| VP-06 | SD-02 ↔ ST-02 · (0347·0351·0356 S-12) | REQUIRED · REGRESSION | T1 |
| VP-07 | MD-01 ↔ UT `sessionEventState.test.ts` | REQUIRED | T2 |
| VP-08 | (0359 R·AR) ↔ AT·IT 저장 골든 · 단일 원천 | REGRESSION | T3 |
| VP-09 | MD-03 ↔ UT `writer.session-events.test.ts` · `acp-lifecycle.test.ts` | REQUIRED | T3 |
| VP-10 | (0346·0350~0354 SD) ↔ ST | REGRESSION | T1 |

| Node | 레벨 | 계약 | provenance |
|---|---|---|---|
| R-01 | R | AC1 · D-001·D-002·D-007 | NEW |
| R-02 | R | AC8 | NEW |
| AR-01 | AR | AC2 · D-001 | NEW |
| AR-02 | AR | AC7 | CHANGED(0359 표) |
| SD-01 | SD | AC3·AC4 · D-003·D-004·D-005 | CHANGED(화면 턴 수명) |
| SD-02 | SD | AC5 · D-006·D-008 | CHANGED(수명 기계) |
| MD-01 | MD | 화면 수신 규칙 §10-C | CHANGED |
| MD-02 | MD | 창 대응 §10-A | NEW |
| MD-03 | MD | 저장 구간 §10-D | CHANGED(0359 MD-03) |

# Part II — Technical Design

## 8. Research — 지금 창 경로

| 대상 | 검색 | N | 의미 |
|---|---|---|---|
| 창 채팅 통지 생산 | `rg -n "sendChatEvent\(\|broadcastChatEvent\(" app/src/agent` | 송신기 중계 1 · 발행기 direct 1 · 방송 3(활동 · 산출물 · 데이터 중계) · chat-turn 직접 21(`send.ts` 15 · `enqueue.ts` 3 · `index.ts` 3) | 모두 세션 이벤트로 |
| 데이터 호스트 → 창 | `data/app/data-host/bootstrap.ts:689` `chat.relay` | 1(산출물 게시) | 피어 통지 페이로드도 세션 이벤트 |
| 화면 수신 | `ingestChatEvent`(`chatStore.ts:1274`) → 코얼레서(델타) · `receive`(`:910`) → `chatReducer` `RECV_EVENT` | reducer 가 다루는 옛 이벤트 20 종 | §10-C |
| 화면 진행 열기 | `shouldBeginTurn`(`chatStore.ts:633`) · 낙관 `BEGIN_TURN`(`:1358` · `:1422` · `:1952`) | 4 자리 | D-003·D-004 로 바뀐다 |
| 화면 끝 | `chatReducer.ts:1378`(telemetry) · `:1529`(turn.aborted) · `:1536`(실패 영수증) | 3 | idle 하나(D-003) |
| 화면 보호 시험 중 채팅 이벤트를 읽는 것 | 보호 사본 7 의 `ingestChatEvent\|RECV_EVENT\|NormalizedEvent` | 0 | 화면 쪽 S-12 없음 |
| 수명 기계 출력을 정확히 비교하는 보호 시험 | `state_update` 정확 모양 · 수명 기계·어댑터를 돌림 | 후보 6(0347 `acp-lifecycle.stages` · `claude-acp-signals.recorded` · 0351 `acp-content.recorded` · `opencode-channel.acp-content` · `claude-acp-content.cli` · 0356 `acp-lifecycle.background`) | S-12 확정은 §21 |

## 9. Architecture — AS-IS → TO-BE

```text
AS-IS  조정자 ─turn→ 발행기[저장(세션 이벤트) → 제목 → 중계(ev)] → 창(ev) → 화면 추측(진행·끝·버블·구간)
       chat-turn · 승인 · 활동 · 데이터 중계 ─(ev)→ 창
TO-BE  조정자 ─turn→ 발행기[저장(세션 이벤트) → 제목 → 중계(같은 세션 이벤트 + 화면 oo)] → 창(세션 이벤트)
       chat-turn · 승인 · 활동 · 데이터 중계 ─(ACP 없는 세션 이벤트)→ 창
       화면: running/idle(채널 세션) = 진행/끝 · prompt.accepted = 버블 자리 · _meta 구간 id = Work 구간
```

## 10. 계약 / 타입 / 강제 지점

### 10-A. 창 대응 — MD-02(옛 이벤트 → 창 세션 이벤트)

| 옛 이벤트(창) | 창 세션 이벤트 | `acp` | 화면 `oo`(저장 `oo` 위에 더함) |
|---|---|---|---|
| `message.delta` · `message.reasoning.delta` · `message.completed` · `message.reasoning` | `session.message` | 받은 갱신 | `messageKey` · `messageKeySource` |
| `tool.call.started` · `tool.call.completed` | `session.tool` | 받은 갱신(처리기 정착은 없음) | `messageKey` · `messageKeySource` · `artifact`(확인 참조) · `editPreview` 는 `_meta` 그대로 |
| `session.compacted` | `session.compaction` | 받은 갱신 | `messageKey` |
| `subagent.task` | `session.task` · `session.state`(하위) | 받은 갱신 | `messageKey` · `notice` · `background`(처리기 정착 표시) |
| `telemetry` · `turn.aborted` · `error`(턴 안) | `session.state` | `usage_update` · `state_update`(idle) | 실패 영수증 · 분류된 오류(`turn.failureEvent` 와 같은 값) |
| `output.captured` · `artifact.published` | `artifact.published` | 없음 | `artifact`(확인 참조) · `toolCallId` · `responseId` |
| `session.updated` | `session.info` | 설정 옵션 갱신이 오면 그것 | `patch` |
| `message.queued` | `prompt.queued` | prompt 내용(ACP 내용 블록) | `id` · `createdAt` · `requirements` · `attachmentViews` |
| `message.committed` · `input.received` | `prompt.accepted` | `{ messageId }`(삽입 id) — ΔV1: 없음(§20) | `ids` · `messageKey` · `messageId`(DB — ΔV1: 칸 이름 `rowId`, §20) · `createdAt` · `text` · `requirements` · `attachmentViews` · `origin` |
| `message.cancelled` · 보내기 거절 `error` | `prompt.cancelled` | 없음 | `ids` · `error`(거절 사유) |
| `chat.activity` | `session.activity` | 없음 | 활동 스냅숏 |
| `worktree.preparing` | `worktree.progress` | 없음 | `step` |
| `turn.retrying` | `session.notice` | 없음 | `attempt` · `maxRetries` · `error` |
| `permission.requested` · `permission.resolved` | `session.permission` | 처리기가 받은 요청 · 보낸 응답(포트 어댑터) | `approvalId` · `origin` · `action` · `resolution` |
| `message.submitted` · `turn.ended` · `input.echo` · `response.boundary` | 보내지 않음 | — | D-007 |

- `user_message` 갱신은 창에도 실리지만(단일 원천) 버블은 `prompt.accepted` 가 세운다 — 처리기가 DB 에 커밋하고 확인한 사실이다.

### 10-B. 창 `oo` 칸(IT-02)

0359 `SessionEventOoValues` 에 §10-A 의 화면 칸을 더한다. `session.state` 의 `responseBoundary` 는 지운다(D-006). 칸의 정확한 타입은 IT-02 원본이 정한다(§21).

### 10-C. 화면 수신 규칙 — MD-01 · SD-01(ST-01 입력 칸)

| 칸 | 세션 이벤트 | 화면 상태 |
|---|---|---|
| H1 | (화면이 보냄) | 보류 버블(보내는 중) · 진행 꺼짐 · 랜딩 → 대화 전환은 즉시 |
| H2 | `prompt.accepted`(ids 에 보류 id) | 그 차례에 정식 버블(`messageKey` · DB id) · 보류 버블 사라짐 |
| H3 | `prompt.cancelled` | 보류 버블 사라짐 · 거절 사유가 있으면 오류 표시 |
| H4 | `state_update` running · 채널 세션 | 진행 켬 |
| H5 | `state_update` requires_action · 채널 세션 | 진행 유지(승인 대기) |
| H6 | `state_update` idle + 끝 사유 · 채널 세션 | 진행 끔 · 열린 라이브 글을 닫음 · 사용량은 앞 `usage_update` 값 |
| H7 | `state_update` idle 끝 사유 error + 실패 영수증 | 실패 파트 한 번 · 진행 끔 |
| H8 | 하위 세션 `state_update` | 채널 진행에 영향 없음(하위 작업 표시만) |
| H9 | 끝 사유 없는 `state_update`(목록 갱신) | 진행 그대로 |
| H10 | 모델 출력 · 사용량 | 진행을 열거나 닫지 않음 |
| H11 | Work · running `_meta` 구간 id X | 구간 X 시작 |
| H12 | Work · idle `_meta` 구간 id X | 구간 X 끝(끝 사유 → 결과) · 실패 영수증 구간 id X 면 그 안에 |
| H13 | Work · idle 구간 id X · X 의 시작 조각이 불러온 대화에 있음(ΔV3) | H12 와 같이 끝 조각을 쓴다 · X 의 끝 조각이 이미 있으면 그대로(첫 끝이 결과) |
| H14 | (보내는 중 · 아직 running 전 — ΔV3) | 진행 표시는 꺼져 있으나 보내기 진행이다 — 실패 초안이 아니고 다음 보내기는 대기 줄로 간다(R7) |
| H15 | idle 끝 사유 · 채널 세션(ΔV3) | 세션 완료 표시는 결과가 끝남일 때만 — 중단·실패는 완료가 아니다(R8) |

### 10-D. 저장 구간 — MD-03

기록기는 `session.state` 의 `state_update` running(채널 세션 · `_meta` 구간 id)에서 구간을 열고, 같은 id 의 idle 에서 끝 사유로 닫는다(Work 정책 그대로). 0359 의 `oo.responseBoundary` 칸과 조정자의 `response.boundary` 생산을 지운다. 턴 실패 영수증의 구간 id 는 조정자가 처리기의 지금 구간 id 로 채운다.

## 11. 구현 설계(작업 — §21 에서 시간 분배와 함께 확정)

| 작업 | 범위 |
|---|---|
| T1 에이전트 | 수명 기계 구간 id(`acp-lifecycle.ts`) · 채널 종료 순서(D-008) · 조정자 구간 제거와 영수증 구간 id · 송신기 중계(세션 이벤트 + 화면 `oo`) · chat-turn · 승인 · 활동 · 데이터 중계 생산자 · `session-events.ts` 창 칸 · `ipc.ts` 창 채널 타입 |
| T2 화면 | `oo.ts`·`ipc.ts`(수신 타입) · `eventCoalescer.ts` · `chatStore.ts` · `chatReducer.ts` · `turnFailures.ts` · Work 구간(`workActivity.ts` 입력) · 시험 34 옮김 |
| T3 저장 | 기록기 구간 출처(§10-D) · 0359 시험 정정 |
| T4 문서 | ADR-028 · ADR-015 · ADR-027 · 목록 · 라우팅 · `runtime-ipc.md` · `docs/arch/frontend/state.md` |

## 13. 선언 경계

| ID | 경계 | 근거 |
|---|---|---|
| B1 | 백그라운드 채널 · `provider.event` 는 그대로 | 4단계 |
| B2 | 세션 로드(DB → 화면) 응답 모양은 그대로 | 저장 형식 유지 |
| B3 | 이미 저장된 `unknown` 결과 구간은 그대로 보인다 | 저장 형식 유지 — 새 구간만 상태 전이 기준 |
| B4 | 산출물만 있는 Work 구간은 없다 — 도구 없는 응답 산출물이 라이브로 붙지 않고 재로드에 나타나는 것은 기준 트리와 같다(ΔV3) | 출력 파일은 Write·Edit 도구 완료(도구 호출이 표시 내용) 또는 Stop 훅의 마지막 어시스턴트 글 속 링크(그 글이 표시 내용)에서만 잡힌다(`output-files.ts:202-211`) · 기준 트리 `chatReducer.ts:1226-1249`(@`b8e535f33`)도 소유자 없는 산출물은 붙이지 않았다 |
| B5 | 창이 running 뒤 첫 표시 내용 전에 대화를 열면 그 구간의 조각은 재로드에 나타난다(ΔV3) | 구간 id 는 running 에만 실린다 — 그 뒤에 연 창은 시작 조각을 쓸 id 를 모른다. 기록기는 그 구간을 닫으므로 재로드가 맞다 |

## 14. 더 정한 규칙(설계 턴 — 시제품 실측)

| ID | 규칙 | 근거 |
|---|---|---|
| R1 | Work 구간의 시작 조각은 그 구간의 첫 표시 내용(채널 세션의 글·생각·도구·압축·정착 알림 — 하위 세션 내용 아님)이 쓰이는 어시스턴트 메시지 앞에 쓴다. 표시 내용이 없는 구간은 조각을 남기지 않는다 | 지금 "표시 가능한 이벤트만 구간을 연다"(`response-boundary.ts` `isResponseDisplayEvent`)와 같다 · 0359 Work 골든이 그대로 통과(시제품) |
| R2 | 끝 조각은 구간의 **마지막** 어시스턴트 메시지 끝에 쓴다 — 응답 중 삽입으로 메시지가 나뉘면 시작과 다른 메시지다. ΔV3: 같은 id 의 시작 조각이 대화에 있고 끝 조각이 없으면 쓴다 — 시작 조각이 이 창에서 생겼든 불러온 대화(`LOAD_SESSION`)에 있었든 같고, 이미 닫힌 구간의 다음 끝은 버린다(첫 끝이 결과) | 삽입 뒤 내용이 구간 밖으로 밀리지 않게(ST-01 Work 삽입 사례) · ΔV3 §22 |
| R3 | 구간 id 의 확장 키 · 끝 결과 규칙의 SSOT 는 `app/src/shared/session-segment.ts`(수명 기계 · 기록기 · 화면이 같이 쓴다) | §10-D · 여러 레이어 같은 규칙 |
| R4 | 화면 진행·끝·구간·삽입 판정은 순수 seam `app/src/renderer/src/features/chat/lib/sessionEventState.ts`(`foregroundChange` · `segmentEdge` · `acceptedIds`)만으로 한다 — store · reducer 는 그 결과로 상태를 바꾼다 | 핵심 자리를 순수 모듈에 둔다(C4) |
| R5 | 0068 의 폐기 사유(랜딩 → 대화 전환 지연 · 답변 중 위치 점프)를 되살리지 않는다: 보류 메시지는 보낸 즉시 대화 제자리에 서고(전환 즉시), 삽입 확인은 그 자리에서 정식으로 바꾼다(이동 없음). 응답 중에 보낸 메시지만 대기 줄에서 삽입 차례로 옮긴다(지금과 같음) | `chatStore.ts` send 주석(0067 전면 pending-first 폐기 · 0068 버그 리포트) · ST-01 첫 사례 |
| R6 | 턴 실패 영수증의 구간 id 는 조정자가 처리기 ACP 상태의 지금 구간 id(채널 세션 running 의 `_meta`)로 채운다 — 조정자의 자체 구간(`boundariesByUser`)과 `response.boundary` 생산을 지운다 | D-006 · ST-01 Work 실패 사례 |
| R7 | (ΔV3) 보내는 중(보류 메시지가 있음)은 진행 표시가 아니지만 보내기 진행이다. 보내기 진행을 묻는 소비처 — 새 대화 실패 초안 · 새 세션 첫 턴 중 재전송 거부 · 대기 줄 판정 · provider 경계 · 호스트 잃음 — 는 `inflight` 와 보내는 중을 함께 본다. 호스트를 잃으면 보내는 중 메시지는 거절(H3)처럼 푼다(버블을 지우고 글을 입력창으로 되돌리며 오류를 보인다). 진행 표시(스피너 · 응답 중 · 완료 알림)는 running~idle 그대로 | 기준 트리는 보낸 즉시 `inflight` 가 켜져 이 소비처들이 보내는 창을 진행으로 보았다 · D-004 는 진행 표시만 running 으로 옮겼다 · §22 census |
| R8 | (ΔV3) 세션 완료 표시(끝 구독 `subscribeTurnEnd`)는 채널 세션 idle 의 결과가 끝남(end_turn · max_tokens · max_turn_requests · refusal)일 때만 낸다 — 중단·실패는 완료가 아니다 | 기준 트리는 Stop 훅 신호 `turn.ended`(정상 끝)에만 냈다(`chatStore.ts:1179-1183` @`b8e535f33`) · D-007 이 그 신호를 idle 로 옮겼다 |

## 19. 게이트와 시간 분배

### 보호 시험

| 시험 | 원본 → 사본 | 기준 트리 실패 확인 |
|---|---|---|
| AT-01 화면 골든 | `tests/session-events-screen.test.ts` + `.golden.json` → `app/scripts/e2e/` | 7/8 red(창 프레임이 옛 이벤트) — 골든은 기준 트리에서 두 번 떠 바이트 같음 |
| AT-02 ADR-028 | `tests/session-events-screen-adr.test.ts` → `app/scripts/policy/` | 4/4 red |
| IT-01 창 단일 원천 | `tests/session-events-screen-source.test.ts` → `app/scripts/e2e/` | 7/7 red(창 ACP 0) |
| IT-02 창 `oo` 칸 | `tests/session-events.screen.contract.test.ts` → `app/src/shared/` | red(표 다름) · 시제품 타입에서 통과 |
| ST-01 화면 상태 전이 | `tests/session-events-screen.states.test.ts` → `app/src/renderer/src/features/chat/store/` | 5/5 red |
| ST-02 구간 id | `tests/acp-lifecycle.segment.test.ts` → `app/src/agent/adapters/common/` | 3/3 red · 시제품에서 통과 |

- 하네스·0359 보호 픽스처는 그대로 쓴다(`session-events-harness.testfixture.ts` 는 구현자가 창 배선에 맞게 고친다).
- 새 e2e 시험 둘은 `ui-thread-rules.mjs` `ALLOWED.n.e2e` 에, 정책 시험은 `ALLOWED.n.policy` 에 사유와 함께 등록한다.

### S-12 정정(원본·사본 함께 — 이 설계 커밋)

| 앞 handoff 보호 시험 | 정정 | 기준 트리 · 시제품 |
|---|---|---|
| 0359 IT-02 `session-events.storage.contract` | 표 칸별 핀을 0360 IT-02 로 넘기고 모양·이름별 칸만 본다 | 통과 · 통과 |
| 0347 `acp-lifecycle.stages` · `claude-acp-signals.recorded` · 0351 `acp-content.recorded` · `opencode-channel.acp-content` · 0356 `acp-lifecycle.background` | 기록할 때 구간 id 확장 키만 떼고 그대로 판정(`withoutSegment`) | 통과(36) · 통과(39, ST-02 포함) |

- 구간 id 로 깨지는 비보호 시험(구현자 몫): `acp-lifecycle.test.ts` 5 · `opencode/v1/channel.acp-port.test.ts` 7(시제품 실측).
- ΔV1 에서 S-12 2(0359 IT-01 · 0346 `session-order`)를 더했다 — §20. ΔV2 에서 S-12 3(0346 `session-event-exits` · 0351 CLI 통합 2)을 더했다 — §21. ΔV3 에서 0341 · 0332 보호 원본 5 를 prettier 형식으로 맞췄다(내용 같음) — §22.

### 시간 분배

| 작업 | pair(실측) | 핵심 자리 · 변이 | 추정 / 예산 |
|---|---|---|---|
| T1 | VP-04 8 s · VP-03 5 s · VP-06 6 s · VP-10 10 s | C1 1 · M1 | ≈ 35 s / 200 s |
| T2 | VP-07 3 s(추정) · VP-05 4 s · VP-01 7 s | C4 14×5 · C5 2×5 · M2·M3 | ≈ 105 s / 190 s |
| T3 | VP-09 4 s(추정) · VP-08 6 s | C2 15×7 · C3 1×7 · M4 | ≈ 130 s / 170 s |
| T4 | VP-02 3 s | — | ≈ 3 s / 40 s |

- `gate.json`: `base` = `b8e535f33` · 보호 시험 7(시험 6 + 골든) · pair 10 · 핵심 자리 5(시제품 좌표 — [`prototype.patch`](prototype.patch) 적용 트리) · 등록 변이 4(M1 같은 구간 ↔ 새 구간 · M2 중단 ↔ 실패 · M3 승인 대기 진행 ↔ 없음 · M4 같은 id ↔ 아무 구간). `gate.mjs 0360 --dry-run` 형식 오류 없음 · 이번 라운드 변이 37.
- VP-07(`sessionEventState.test.ts`)과 VP-09 의 `writer.session-events.test.ts` 구간 칸은 구현자가 쓴다 — M2·M3·M4 의 oracle 이므로 취소 결과 · requires_action · 다른 id 의 idle 칸이 있어야 한다.

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'SEGMENT_META\|segmentOf\|segmentOutcome\|pendingSegment\|openSegment\|foregroundChange\|segmentEdge\|acceptedIds\|withSegment' app/src -g '!*.test.*' -g '!*.testfixture.*'`(시제품 트리) | 31줄 · 운반 후보 20 · 목록 28 · 제외 0 · 미분류 0 |

- 목록: `acp-lifecycle.ts:62-67·97-114` · `writer.ts:356-385·396·440·470·540·564·591-598·678` · `sessionEventState.ts:1-61` · `session-segment.ts:1-21`.

### 19-G. 그 밖의 gate

- 시제품 실측: `tsc -p tsconfig.node.json` 0 오류 · 0359 AT-01·IT-01(Work 골든 포함)이 ACP 구간 id 만으로 통과 · ST-02 · IT-02 · S-12 정정본 통과.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · `IPC_CONTRACT.md` `oo:chat:event` 행 · 화면 시각 확인(보내는 중 표시 · Work 구간 · 진행 표시 — 사람 실기).
- verify 필수 확인(게이트 밖 · ΔV4): 사용자 PC 에서 `node node_modules/vitest/vitest.mjs run scripts/e2e/claude-acp-content.cli.integration.test.ts scripts/e2e/opencode-acp-content.cli.integration.test.ts` 를 돌려 verify.md 에 적는다 — 실패면 고침(구현자). 번들 CLI 의 하위 에이전트 장면은 실행 환경에 따라 기준 트리에서도 멈춰 게이트 판정에 두지 않는다(§23).

## 20. ΔV1 — r1 PLAN_GAP 정정(설계 턴, 2026-12-16)

판정: r1([`r1.md`](evidence/gate/r1.md) — FAIL · 163 s / 600 s · pair 9/10 · 변이 36/37 red)의 PLAN_GAP 2 는 모두 설계 결함이다 — 앞 handoff 보호 시험 S-12 하나를 놓쳤고 동치 하나를 등록하지 않았다. 결정·AC·이번 handoff 보호 시험은 그대로다. 설계 대비 차이 넷 가운데 차이 1 은 받지 않고 r1.1 에서 지우며, 차이 2~4 는 받는다.

| r1 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| PLAN_GAP 1 — 0359 IT-01 이 화면 묶음 키를 최상위 `messageKey` 로만 읽는다(VP-08 7 red) | 채택 — 시제품 하네스가 창에 옛 이벤트를 내던 탓에 S-12 목록에서 빠졌다 | S-12: 원본·사본이 `messageKey ?? oo.messageKey` 를 읽는다. 판정(DB 키 집합 = 화면 키 집합)은 그대로 | `238ea4cc1` 트리에서 7/7 통과(정정 전 7 red) |
| PLAN_GAP 2 — C4 `TM-sessionEventState.ts:51-or2` 생존 | 채택 — 동치 | `gate.json` `equivalents` 1 | 변이는 `if (id === undefined)` — update 가 null 이면 `segmentOf(update?._meta)` 도 undefined 라 같은 null. 형제 `51-if1`·`51-or3` 는 red(`r1.md:67·69`) |
| 차이 1 송신기 옛 `send?` 유지(0346 보호 시험 호환) | 받지 않음 — D-001 "옛 이벤트를 창으로 보내지 않는다" 와 어긋나는 길이 남는다 | S-12: 0346 `session-order` 원본·사본이 `sendEvent` 를 주입하고 창 출력을 두 모양에서 같은 글로 읽는다(`label`). 세션 id 없는 턴 오류는 그 턴 세션으로 간다(`s1:error`) | `238ea4cc1` 트리에서 7/7 통과 — 시험이 `send` 를 주입하지 않는다 |
| 차이 2 창 `prompt.accepted` 에 `acp` 없음 | 받음 — §10-A 행이 IT-01(창 ACP 열 = 처리기가 받은 갱신 열)과 어긋났다 | §10-A `prompt.accepted`: `acp` 없음 · DB 행 id 칸은 `rowId`(IT-02 `session-events.screen.contract.test.ts:103`) | ACP 쪽 삽입 메아리는 `user_message` 갱신으로 따로 실린다(§10-A 아래 줄) · `prompt.accepted` 의 `acp` 는 선택 칸 |
| 차이 3 하위 세션(`subagent:<id>`) 창 이벤트를 부모 대화로 보냄(`chatStore.ts:644-665`) | 받음 — 단, 하위 세션 id 규칙은 한 곳에 둔다 | r1.1 요구(아래) | `rg -n "'subagent:'" app/src -g '!*.test.*' -g '!*.testfixture.*'` 13줄 = 규칙 1 · 창 10(r1 이 더함) · 에이전트 2(기존) |
| 차이 4 소유 입력이 없는 실패 영수증을 같은 구간 id 의 Work 구간에 붙임(`turnFailures.ts:61-90`) | 받음 — D-006(영수증 `responseBoundaryId` = 구간 id)대로 id 가 같은 구간에만 붙고 없으면 버린다 | 없음 | `findBoundaryOwner` 는 id 일치만 찾는다 — 보고의 "마지막 구간 폴백" 은 표현 차이 |

| r1.1 요구(구현자) | 완료 관측 |
|---|---|
| 차이 1 지움 — `PersistenceSenderDeps.send` 와 `emitScreen` 의 옛 갈래 | `rg -n -e 'send\?\(' -e 'deps\.send\b' app/src/agent/app/agent-host/persistence-sender.ts` 0줄(지금 3) · VP-10 통과 |
| 하위 세션 id 규칙 한 곳 — `src/node/shared/acp-child-session.ts` 를 `src/shared/` 로 옮기고(창도 값으로 닿는다 — 배치 규칙 (m)) 문자열 직접 해석 12줄을 `acpChildSession`·`acpChildToolRun` 으로 | 위 `rg` 가 규칙 파일 1줄 · `check-ui-thread` 통과 |
| 보류 버블 '보내는 중' 표시(D-004 · Part I §5 · §10-C H1) — r1 은 `Message.pending` 을 그리는 곳이 없다(구현 보고 Product/UX) | 디자인 시스템의 기존 토큰·컴포넌트로 보류 사용자 버블에 '보내는 중' 문구(i18n)를 붙이고, 삽입 확인에 같은 자리에서 사라진다(R5). 사람 실기(§19-G) |
| 비보호 시험 전환 — `typecheck:test` 29 오류 8 파일 · `typecheck:web` 15 오류 2 파일(ΔV1 트리 실측) · 그 밖 실행 실패 | `npm run lint && npm run typecheck` 0 오류 · 비-DB vitest 전체 green |

- 핵심 자리 좌표는 r1 트리(`238ea4cc1`)에서도 같은 코드를 가리킨다 — r1 게이트가 C1~C5 를 변이하고 M1~M4 원문을 찾았다. C4 자리(`sessionEventState.ts:33-57`)를 옮겨야 하면 PLAN_GAP 으로 알린다 — 핵심 자리 줄과 동치 id 가 함께 움직인다.
- 설계자 probe(r1 트리 `238ea4cc1` + ΔV1 S-12 사본 · 정정한 `gate.json`, 결과 파일은 판정이 아니라 남기지 않았다): **PASS** · 231 s / 600 s · 보호 7/7 동일 · pair 10/10(VP-08 15/15 · VP-10 56/56) · 변이 37 — red 36 · 동치 1 · 찾은 것 0. S-12 두 사본은 `typecheck:test` · eslint · prettier 0 오류.
- 다음: 구현자 r1.1 — 위 요구를 구현하고 전체 게이트를 다시 돌려 `[구현자 기입]` 을 r1.1 로 고친 뒤 `impl/IMPL_DONE` 으로 넘긴다.

## 21. ΔV2 — r1.1 PLAN_GAP 정정(설계 턴, 2026-12-16)

판정: r1.1([`r1.1.md`](evidence/gate/r1.1.md) — PASS · 154 s / 600 s)의 PLAN_GAP 1(ST-01 반환 타입)은 설계 결함이다 — 보호 시험이 저장소 lint 규칙을 어겼다. 설계자가 모든 handoff 의 보호 사본을 r1.1 트리에서 다시 돌려, 게이트 밖에서 0360 이 깨뜨린 앞 handoff 보호 시험 셋을 더 찾았다(S-12 누락). 결정·AC 는 그대로다.

| 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| PLAN_GAP — ST-01 `session-events-screen.states.test.ts:164` 반환 타입 없음(`explicit-function-return-type`) | 채택 | 원본·사본 `const queued = (): Array<{ id: string }> =>` | eslint 0 · ST-01 5/5 |
| 0346 IT-01 `session-event-exits`(원본 `session-publisher-exits.test.ts`) — 창 전송 함수 개수 표 | 채택(S-12 누락) — 후계 없는 `message.submitted` 는 창으로 가지 않고(D-007) 보내기 거절은 `prompt.cancelled` 를 내는 거절 함수 하나로 간다(§10-A) | 표 `enqueue.ts` 3 → 2 · `send.ts` 15 → 5 | 기준 트리 `b8e535f33` 통과 · r1.1 트리 red 1 · 정정 뒤 4/4 |
| 0351 AT-01·AT-02 CLI 통합(`claude-`·`opencode-acp-content.cli.integration.test.ts`) — 상태 갱신에 구간 `_meta` | 채택(S-12 누락) — ΔV0 의 기록 시험 정정과 같은 원인(D-006) | 적을 때 구간 키만 뗀다(ΔV0 와 같은 `withoutSegment`) | 기준 트리 통과 · r1.1 트리 red 3 · 정정 뒤 통과 |
| 게이트가 위 셋을 돌리지 않았다 | 채택 — 누락 원인 | `gate.json`: VP-06 += CLI 통합 2 · VP-10 += `session-event-exits` | 위 셋은 전체 CI 에서만 돌았다 |

- 전수 대조: 모든 handoff `gate.json` 의 보호 사본 112 가운데 있는 108 에서 시험 파일 103 을 r1.1 트리에서 돌렸다(vitest 90 · `node --test` 10 · renderer chat 폴더 3). 0360 이 깨뜨린 것은 위 셋이다. 없는 사본 4(`session-publisher.*` 이름 넷)는 기준 트리에도 없다.
- 범위 밖(기준 트리에서도 실패 — 0360 무관): 0339 `managed-mcp.cli.integration`(`cacheAsOf`) · 0341 `test-isolation.acceptance.test.mjs` 2(처분표 · 등록 표).
- 남은 구현자 일(r1.2): renderer chat 폴더의 비보호 시험 35 파일 · 81 케이스 실패(설계자 실측 — 보고는 39 파일). 실패마다 0360 이전 규칙 단언(새 규칙으로 고침)과 회귀(코드 고침)를 가르고, 시험을 지우거나 건너뛰지 않는다. IMPL_DONE 조건은 게이트 PASS · 전체 vitest(비-DB) green · `npm run lint && npm run typecheck` 0 이다.
- 설계자 probe(r1.1 트리 `3518a3945` + ΔV2 정정, 결과 파일은 판정이 아니라 남기지 않았다): **PASS** · 401 s / 600 s · 보호 7/7 동일 · pair 10/10(VP-06 43/43 · VP-10 60/60) · 변이 37 — red 36 · 동치 1 · 찾은 것 0. 작업별 T1 92 s · T2 116 s · T3 150 s · T4 6 s — 이 실행은 pair 마다 ΔV1 probe 의 약 1.8 배로 느렸다(VP-04 14.2 s ↔ 7.9 s).
- 시간 분배: T3 여유가 20 s 라 T1 200 → 170 s · T3 170 → 200 s 로 옮긴다(합 600 그대로 · `gate.json` `tasks`).
- 다음: 구현자 r1.2 — 위 일을 마치고 전체 게이트를 다시 돌려 `[구현자 기입]` 을 r1.2 로 고친 뒤 `impl/IMPL_DONE` 으로 넘긴다.

## 22. ΔV3 — r1.2 PLAN_GAP 정정(설계 턴, 2026-12-17)

판정: r1.2([`r1.2.md`](evidence/gate/r1.2.md) — FAIL · 292 s / 600 s · VP-06 1)의 PLAN_GAP 셋 가운데 1·3 은 설계 결함이고 2 는 생산 경로에 없는 형태다. VP-06 실패는 구현자 컨테이너 환경이다. 설계자가 r1.2 트리에서 전체 vitest 를 다시 돌려 PLAN_GAP 3 을 가르다가, D-004·D-007 의 소비처 정리가 빠진 실제 회귀 둘을 더 찾았다(R7 · R8). 결정은 그대로이고 규칙 셋(R2 넓힘 · R7 · R8)과 ST-01 세 사례를 더한다.

| r1.2 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| PLAN_GAP 1 — 끝 조각을 이 창이 연 구간에만 씀 | 채택 — R2 가 시작 조각의 출처를 말하지 않았다 | R2 넓힘 · H13 · ST-01 새 사례(불러온 대화의 열린 구간) | 기준 트리는 `response.boundary` 끝을 그대로 붙였고(`chatReducer.ts:1215-1224` @`b8e535f33`) 기록기도 그 구간을 닫는다 · 수명 기계는 구간마다 끝 idle 을 하나만 낸다(`acp-lifecycle.ts:104-115`) |
| PLAN_GAP 2 — 산출물만 있는 응답 | 경계 — 생산 경로에 없다 | §13 B4 · r1.2 의 `chatReducer.artifacts.test.ts` 수정(표시 내용을 먼저 둠)은 생산 순서와 같다 | `output-files.ts:202-211` — 출력은 Write·Edit 도구 완료나 마지막 어시스턴트 글 속 링크에서만 잡힌다 |
| PLAN_GAP 3 — 기준 대비 새 실패 109 | 가름 — 보호 사본 0 · 실제 회귀 둘(R7 · R8) · 나머지는 바뀐 계약을 단언하는 비보호 시험 | 아래 가름 표 | 설계자 PC 전체 vitest: 1391 파일 · 실패 513 = SQLite ABI 403(56 파일, 환경) + 110(20 파일) · 그중 managed-mcp 1 은 기준 트리에서도 실패 |
| VP-06 — 0351 AT-01 하위 에이전트 CLI 장면 멈춤 | 환경 — 게이트 판정은 사용자 PC 에서 낸다 | 없음 | 설계자 PC r1.2 트리 CLI 통합 2 파일 4/4 통과(23 s) · 구현자 컨테이너에서는 기준 트리도 멈췄다(구현 보고) |
| 보호 사본 형식 변경 5(0341 `test-boundary*.test.mjs` 3 · 0332 `PaneLoading.render` · `sidePaneHost.paneWidth.guard`) | 원본 정정 — `npm run lint`(`--fix`)가 원본 형식을 prettier 3.9.6 으로 다시 써 사본이 원본과 갈라졌다 | 원본을 prettier 형식(= 지금 사본)으로 — 내용 같음 | prettier(원본) = 지금 사본 5/5 · 다른 보호 사본은 prettier 깨끗(`--list-different` 0) |

| PLAN_GAP 3 가름 | 파일 · 실패 시험 | 판정 · 다음(구현자 r1.3) |
|---|---|---|
| 에이전트 호스트 — `persistence-sender*` 3 · `settlement.contract` · `chat-turn` 9(`send.*` 5 · `discard` · `queued-requirements` · `turn-request.reopen`) · `turn-coordinator*` 4 | 16 · 89 | 시험 갱신 — 퇴역 모양(옛 `send` 프레임 · `message.cancelled` · 창으로 가지 않는 `message.submitted` · 조정자 `response.boundary`)을 단언한다. D-001 · D-006 · D-007 · ΔV1 차이 1 의 새 모양으로 다시 쓰고 지우거나 건너뛰지 않는다 |
| `useSessionCompletion` 의 끝 구독 사례 | 1 파일 일부 | 실제 회귀(R8) — 끝 구독이 모든 끝 idle 에서 불린다(`chatStore.ts:1186-1187`) · ST-01 새 사례 |
| `useChatRouteSync` AC13 · AC14 | 1 파일 일부 | 실제 회귀(R7) — 보내는 중 새 대화가 실패 초안으로 보여 URL 이 보낸 즉시 `/new/<draft>` 로 간다(`chatStore.ts:3463`) · ST-01 새 사례. 시험의 실패 입력은 옛 `error` 하나라 생산 순서(남은 입력은 `discard` 가 `prompt.cancelled` 로 돌려줌 · 턴 오류)로 고친다 |
| 그 밖 훅 사례(스피너 · 사용량 · 옛 `error` · `session.updated` 직접 주입) | 3 파일 나머지 | 시험 갱신 — D-003(사용량은 턴을 닫지 않는다) · D-004(진행 표시는 running 부터) · §10-A(창은 세션 이벤트) 로 바뀐 기대다 |

| R7 소비처 census | 자리(r1.2 트리) | 갈래 |
|---|---|---|
| 새 대화 실패 초안 · 새 세션 첫 턴 중 재전송 거부 · 대기 줄 판정 · provider 경계 · 호스트 잃음 | `chatStore.ts:3463` · `chatStore.ts:1309` · `chatStore.ts:1399-1406` · `chatReducer.ts:1914` | 보내기 진행 — `inflight` 와 보내는 중을 함께 본다(R7) |
| 생성 중 스피너 · 응답 중 · 완료 알림 · 대화·입력창 표시 props | `responseProgress.ts:10` · `chatStore.ts:3310·3315` · `useCompletionNotifier.ts:25` · `claudeBlocks` · `TranscriptView` · `useScrollAnchor` · `AboveInput` · `ComposerInputController` · `CwdPanel` · `LandingProjectPicker` · `Composer` | 진행 표시 — running~idle 그대로(D-004) |
| 이미 보내는 중·잠금을 본다 | `chatStore.ts:1982` · `NewChatLandingPage.tsx:20` · `chatStore.ts:280` | 그대로 |
| 진행을 켜는 자리 | running 가장자리(`chatReducer.ts` 상태 갱신) · hydrate 스냅샷 · 이어가기 초안(`chatStore.ts:2041`) · `BEGIN_TURN`(창 송신 경로는 부르지 않음) | 그대로 |

- 검색: `rg -n "\.inflight\b|inflight:" app/src/renderer/src -g '!*.test.*' -g '!*.testfixture.*'` 48줄 · 미분류 0.
- 보호 시험: ST-01 에 세 사례를 더했다(R2 넓힘 · R7 · R8). r1.2 트리에서 셋 red · 앞 다섯 통과. 시제품([`prototype-dv3.patch`](prototype-dv3.patch) — 화면 reducer 끝 조각 · store 끝 구독 · 실패 초안)에서 ST-01 8/8 · renderer chat 폴더 425 파일 green · AT-01 골든 통과 · 훅 실패 20 → 13(남은 13 은 위 "시험 갱신").
- 다음: 구현자 r1.3 — R2 넓힘 · R7 · R8 을 구현하고 위 가름 표의 시험을 고친 뒤 전체 게이트 PASS · 전체 vitest(비-DB) green · `npm run lint && npm run typecheck` 0 으로 `impl/IMPL_DONE`. `npm run lint` 의 `--fix` 가 보호 사본을 바꾸면 커밋하지 말고 알린다.

## 23. ΔV4 — r1.3 PLAN_GAP 정정(설계 턴, 2026-12-17)

판정: r1.3([`r1.3.md`](evidence/gate/r1.3.md) — FAIL · 258 s / 600 s · VP-06 1)의 PLAN_GAP 은 설계 결함이다 — ΔV2 가 VP-06 에 넣은 0351 CLI 통합 시험은 실행 환경에 따라 기준 트리에서도 결과가 갈려, 구현자 환경에서 게이트가 PASS 에 닿지 못한다. 같은 r1.3 트리가 사용자 PC 에서는 전체 게이트 PASS 다. 결정·AC 는 그대로이고, CLI 통합 둘을 게이트에서 verify 필수 확인으로 옮기며 R7 의 호스트 잃음 사례를 ST-01 에 더한다.

| r1.3 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| PLAN_GAP — VP-06 의 0351 CLI 통합(하위 에이전트 장면)이 구현자 환경에서 기준 트리도 실패 | 채택 — 게이트 값은 구현자·검증자 환경에서 같아야 한다 | `gate.json` VP-06 에서 `claude-`·`opencode-acp-content.cli.integration.test.ts` 를 뺀다(시험은 그대로 — 지우거나 건너뛰지 않음). §19-G 에 verify 필수 확인(사용자 PC 실행 · 실패면 고침)으로 둔다. 같은 구간 `_meta` 모양은 VP-06 의 기록 재생 시험 넷(ΔV0 S-12)이 게이트 안에서 본다 | 설계자 probe(사용자 PC · r1.3 트리 `a66f661d2`, 결과 파일은 남기지 않음): **PASS** · 256 s / 600 s · 보호 7/7 · pair 10/10(VP-06 43/43 · CLI 둘 포함) · 변이 red 36 · 동치 1 · 찾은 것 0 · 구현자 환경은 CLI 기준 실패 11(`claude-input.cli` 8 포함) |
| 차이 1 — 실패 초안을 오류 기록으로 판정 | 받음 — R7 과 ST-01(보내는 중은 실패 초안 아님 · 거절되면 실패 초안)을 만족한다. 오류 없는 거절(사용자 취소)은 실패 초안이 아니다 | 없음 | ST-01 9/9 중 R7 사례 통과(r1.3) |
| 차이 2 — 송신기가 ACP 구간 시작으로 구간 키를 채움 | 받음 — D-006 · R6 대로 실패 영수증이 구간 안 키를 받는다(퇴역한 `response.boundary` 만 채우던 결함) | 없음 | r1.3 구현 보고 |
| 호스트 잃음(`dropPendingSends`) 시험 없음 | 결함 — 보내는 중 버블을 먼저 지운 뒤 `HOST_LOST` 를 보내(`chatStore.ts:1300-1301`) 리듀서가 바쁨을 보지 못해 오류가 뜨지 않는다. 글만 입력창으로 조용히 돌아온다 | ST-01 새 사례(R7 · 호스트 잃음 → 버블 지움 · 글 되돌림 · 오류) | r1.3 트리 red(오류 없음) · 시제품([`prototype-dv4.patch`](prototype-dv4.patch) — 두 줄 순서 바꿈)에서 ST-01 9/9 · `chatStore.hostLifecycle` 포함 35/35 |
| 질문 3 — 다른 구간 id 의 idle 이 열린 메시지를 마감 | 맞음 — 기록기는 0359(기준 트리)부터 채널 세션의 끝 사유 idle 마다 턴을 마감했고(D-003 끝 = idle 하나), 끝 조각은 같은 id 일 때만 쓴다(M4). r1.3 의 `writer.test.ts` 기대 셋은 이 규칙과 ST-01 Work 실패 사례(끝 조각은 마지막 내용 메시지, 실패 파트는 제 메시지)에 맞다 | 없음 | `writer.ts` `session.state` 갈래(@`b8e535f33` · r1.3) |
| 질문 4 — 주의 표시가 남은 정상 끝의 완료 표시 | 0254 동작 그대로 — R8 은 끝 사유만 거른다 | 없음 | — |
| 질문 5 — `persistence-scenarios` 의 질문 도구 검사가 공허 | 질문 도구는 §10-A `session.tool` 행에 든다 — 시작은 처리기가 받은 `tool_call`, 답의 완료는 `tool_call_update`(completed) + `oo.askAnswer`(송신기 `fromAcp`). 픽스처의 처리기 대역이 도구 갱신을 내지 않아 검사 대상이 0 이다 | 구현자 r1.4: 픽스처가 도구 이벤트마다 처리기 갱신을 내게 하고, "질문 답 직후 창에 그 도구의 완료가 없다"를 "창에 tool-q 시작 프레임이 있다"는 양성 단언과 짝짓는다 | 기준 트리의 같은 검사는 옛 창 이벤트 열에서 시작 프레임이 있어 공허하지 않았다 |

- 시간: VP-06 이 CLI 통합 둘(사용자 PC 약 20 s)을 덜어 게이트가 줄어든다 — 작업 예산은 그대로(T1 170 · T2 190 · T3 200 · T4 40).
- 다음: 구현자 r1.4 — 호스트 잃음 순서와 질문 도구 픽스처를 고치고 전체 게이트 PASS · 전체 vitest(비-DB) green · `npm run lint && npm run typecheck` 0 으로 `impl/IMPL_DONE`.

## READY self-review

- Decision Ledger ↔ AC 충돌 0 — D-001 ↔ AC1·AC2 · D-002 ↔ AC1 · D-003 ↔ AC3 · D-004 ↔ AC3(R5) · D-005 ↔ AC4 · D-006 ↔ AC4·AC5·AC6 · D-007 ↔ AC1 · D-008 ↔ AC3(idle 하나) · D-009 ↔ §19.
- 보호 시험 6 + 골든 · 기준 트리 실패 확인 · 시제품에서 ST-02·IT-02 통과(AT-01·IT-01·ST-01 은 화면·창 배선이 구현 몫이라 시제품 밖) · S-12 6 파일(기준 트리 · 시제품 모두 통과).
- `gate.json` dry-run 형식 오류 0 · 시간 분배 합 600 s · census 미분류 0.
- 설계 커밋은 구현 산출을 담지 않는다 — 시제품은 패치 파일로만 둔다. S-12 사본만 원본과 함께 담는다.
- ΔV1 — ACTIVE 결정 ↔ AC 충돌 0: D-001 ↔ 차이 1 지움 · D-002 ↔ 차이 2(창 ACP 열 = 받은 갱신 열, IT-01) · D-004 ↔ '보내는 중' 표시 · D-006 ↔ 차이 4. S-12 2 는 r1 트리에서 통과하고 `gate.json` dry-run 형식 오류 0 · probe PASS 231 s.
- ΔV2 — 결정·AC 변경 없음(충돌 0). 보호 시험 원본 4 파일 정정(0360 ST-01 · 0346 · 0351 둘)은 원본·사본 함께, r1.1 트리에서 통과 · eslint · prettier 0.
- ΔV3 — ACTIVE 결정 ↔ AC 충돌 0: D-004 ↔ R7(진행 표시만 running, 보내기 진행은 보내는 중부터) · D-006 ↔ R2 넓힘 · D-007 ↔ R8(`turn.ended` 의 후계 소비처). ST-01 세 사례는 r1.2 트리에서 red · 시제품에서 8/8 · 원본·사본 같음 · eslint · prettier 0.
- ΔV4 — 결정·AC 변경 없음(충돌 0). VP-06 은 기록 재생 시험만으로 결정적이고, CLI 통합 둘은 §19-G verify 필수 확인이다. ST-01 호스트 잃음 사례는 r1.3 트리에서 red · 시제품 9/9 · `gate.json` dry-run 형식 오류 0.

## [구현자 기입] 구현 보고 (r1.1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | r1 구현 위에 ΔV1 §20 요구 넷을 반영했다.<br>① **차이 1 지움**: `app/src/agent/app/agent-host/persistence-sender.ts`에서 `PersistenceSenderDeps.send?`와 `emitScreen`의 옛 `deps.send` 갈래를 제거(`rg -n -e 'send\?\(' -e 'deps\.send\b'` 0줄 · VP-10 56/56 통과).<br>② **하위 세션 id 규칙 한 곳**: `app/src/node/shared/acp-child-session.ts`를 `app/src/shared/acp-child-session.ts`로 이동하고, `adapter.ts`·`acp-content.ts`·`writer.ts`·`chatReducer.ts`·`chatStore.ts`의 문자열 직접 해석을 모두 `acpChildToolRun`으로 통일(`rg -n "'subagent:'" app/src -g '!*.test.*' -g '!*.testfixture.*'` = 규칙 파일 1줄 · `check-ui-thread` OK).<br>③ **보류 버블 '보내는 중' 표시**: `UserMessage.tsx`에 기존 시맨틱 토큰(`text-caption text-ink3`)과 i18n 키(`chat.messagePending`: `ko.ts` `'보내는 중'` · `en.ts` `'Sending...'`)로 보류 표시를 추가(`prompt.accepted`로 새 `Message` 객체 교체 시 `turnEquals`로 같은 자리에서 해제, `resources.test.ts` 7/7 통과).<br>④ **비보호 시험·프로브 전환**: 노드 시험 15개·`channel.acp-port.test.ts`·`scripts/` 프로브 6개·렌더러 시험 76개(`legacySessionEvent.testfixture.ts` 픽스처 변환기 포함)를 전환해 `npm run typecheck`(node·web·test) **0 오류**, 비보호 파일 `eslint` **0 오류**, 정책 가드 4종(`check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming`) 통과. 보호 시험 7/7 바이트 동일 유지. |
| 게이트 결과 | [`evidence/gate/r1.1.md`](evidence/gate/r1.1.md) — **PASS** · 154 s / 600 s · 보호 시험 7/7 동일 · pair 10/10 통과(VP-01 8 · VP-02 23 · VP-03 7 · VP-04 4 · VP-05 5 · VP-06 39 · VP-07 7 · VP-08 15 · VP-09 32 · VP-10 56) · 변이 37개 — red 36 · green 1(C4 `51-or2` 동치) · SKIP 0 · 찾은 것 없음. |
| 설계 대비 차이 | ΔV1에서 차이 1은 제거했고, 차이 2(`prompt.accepted` `acp` 생략)·차이 3(하위 세션 라우팅 — `shared/acp-child-session.ts`로 통일)·차이 4(구간 id 일치 실패 영수증 연결)는 ΔV1 채택대로 유지. 새로 생긴 설계 대비 차이 없음. |
| Product/UX 파생 검토 | - **보류 버블 '보내는 중' 표시**: `UserMessage.tsx`에서 `message.pending === true`일 때 `data-message-pending="true"` + `text-caption text-ink3`으로 `tr('chat.messagePending')`을 표시하며, `prompt.accepted` 승격 시 같은 자리에서 사라진다(R5 · 사람 실기 대상 §19-G).<br>- **실패·중단·늦은 응답·취소·재시도**: r1 검토와 동일하게 Part I §5 상태표와 일치. |
| 발견 | - **PLAN_GAP (보호 시험 eslint 오류 — `session-events-screen.states.test.ts:164`)**: `docs/handoff/0360-session-events-screen/tests/session-events-screen.states.test.ts:164`(사본 `app/src/renderer/src/features/chat/store/session-events-screen.states.test.ts:164`)의 `const queued = () =>`에 명시적 반환 타입이 없어 `npm run lint`가 `164:23 error Missing return type on function @typescript-eslint/explicit-function-return-type`로 실패한다(CI `ci.yml` 차단 요인). 그 밖 모든 비보호 파일은 `eslint` 0 오류 · `npm run typecheck` 0 오류다. **요청**: 보호 시험 원본·사본 164줄에 `: Array<{ id: string }>` 반환 타입 추가.<br>- **후속 비보호 시험 런타임 정리(r1.2 구현 몫, PLAN_GAP 아님)**: `src/renderer/src/features/chat/` 전체 425파일 실행 시 386파일(3,492케이스) 통과, 39파일은 0360 이전 규칙(`telemetry`로 턴 종료 기대 · `code` 세션에서 `response.boundary` 기대 등)을 단언해 런타임 불일치가 남았다. 보호 시험 lint PLAN_GAP 정정 후 함께 정리해 `IMPL_DONE`으로 넘길 예정. |

## [구현자 기입] 구현 보고 (r1.2)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **IMPL_DONE 아님** — 게이트 FAIL(VP-06 1건)과 PLAN_GAP 2건이 남았다.<br>① 구현: `chatReducer.ts` 끝 조각의 소유 출처(`openSegment.lastAssistantSource`) · `legacySessionEvent.testfixture.ts` 의 `channelStateEvent`·`editPreview` 메타 · `chatStore.ts`·`acp-child-session.ts` 하위 세션 owner 조회 · 보내기 보류의 잠금·송신 수(D-004·R1·R2 본문).<br>② 비보호 시험 정리: renderer chat 폴더 **425 파일 · 3595 시험 green**. 시험은 지우거나 건너뛰지 않았다. 구간 규칙이 바뀐 시험은 Work 세션·표시 내용으로 R1/R2 에 맞췄고, 제목 2건을 고쳤다(`r14`, `routes response.boundary` 행 → 전용 시험).<br>③ 보호 시험 7/7 원본과 바이트 동일(`cmp` 확인). |
| 게이트 결과 | [`evidence/gate/r1.2.md`](evidence/gate/r1.2.md) — **FAIL** · 292 s / 600 s · 보호 7/7 동일 · pair 9/10 · 변이 37 (red 36 · 동치 1) · 찾은 것 1.<br>찾은 것: VP-06(ST) — `0351 AT-01 … 하위 에이전트`(`scripts/e2e/claude-acp-content.cli.integration.test.ts`)가 60 s 대기 뒤에도 마지막 갱신이 idle 로 끝나지 않는다.<br>같은 시험이 기준 트리 `b8e535f3`(임시 worktree · 대기 상한 400 s)에서도 시험 시간 상한 360 s 에 멈췄다 — 이 컨테이너 환경으로 보이나 확정하지 않았다. r1.1 게이트(VP-06 43/43 PASS)와 설계자 probe 와 대조가 필요하다.<br>보조: lint 오류 0(경고 20) · typecheck 0 · CI 가드 6종(migrations · doc-inventory · product-naming · test-budgets · ui-thread · compositor) 0. |
| 설계 대비 차이 | ① 끝 조각은 **열린 구간**(이 세션이 시작 조각을 보고 연 구간)에만 쓴다 — `openSegment`. 설계 R2 본문은 이 조건을 말하지 않는다 → PLAN_GAP 1.<br>② 열린 구간의 마지막 메시지 주소의 출처(`owner`)를 끝 조각에도 같이 쓴다 — 보류 메시지에서 끝이 본문과 같은 자리로 간다(`chatReducer.prepend` g7·g15, `messageId` r15 가 관측).<br>축별 실패 모드(§5): 만료 · 재진입 · 다른 무효화 — 미확인(열린 구간이 닫히지 않거나 재로드를 거치는 경로의 시험 없음). 공유 — 미확인. |
| Product/UX 파생 검토 | ① 이력에서 시작한 구간의 끝은 재로드 전까지 화면에 붙지 않는다 — 구간 닫힘 표시가 늦게 나타날 수 있다. PLAN_GAP 1.<br>② 닫힌 구간의 나중 끝(중단 뒤 실패 등)은 결과를 바꾸지 않는다 — 실패가 화면에 반영되지 않을 수 있다. PLAN_GAP 1.<br>③ 산출물만 있는 응답은 구간 조각도 메시지도 없어 보류된 채 재로드 뒤 사라진다(`chatReducer.artifacts.test.ts` 수정 전 실패로 관측). PLAN_GAP 2. |
| 발견 | **PLAN_GAP 1** — R2 범위: 열린 구간 밖의 끝(이력에서 시작한 구간의 끝 · 닫힌 구간의 재끝)을 쓸지 정해야 한다. 현재 구현은 쓰지 않으며, 이 선택을 `messageId` r14 · `prepend` g6·g7·g15 가 고정한다. 설계자 결정 필요.<br>**PLAN_GAP 2** — 산출물만 있는 응답의 표시 자리(R1 의 표시 내용 목록에 산출물이 없다).<br>선조치: 열린 구간의 끝이 보류 메시지에서 주소 출처를 잃던 버그를 `lastAssistantSource` 로 고쳤다(명백한 누락).<br>픽스처 한계: 옛 시험의 `unknown` 결과는 세션 이벤트에서 `end_turn` 이 된다(`legacySessionEvent.testfixture.ts` 매핑) — 시험은 `aborted` 를 쓴다.<br>범위 밖 기존 실패: 0351 AT-01 하위 에이전트 — 기준 트리에서도 같은 자리에서 멈춤(위 게이트). |
| 전체 비-DB vitest | 실행: `./node_modules/.bin/vitest run`(이 컨테이너). head 실패 529 시험 · 기준 `b8e535f3` 같은 파일 재실행 420. **기준 대비 head 에만 있는 실패 109 시험 / 19 파일** — 이 목록에 없는 신규: 에이전트 호스트 `persistence-sender`(30) · `persistence-sender.scenarios`(10) · `persistence-sender.continuity`(2) · `settlement.contract`(5) · `turn-coordinator`(16) · `chat-turn` `send.*`·`queued-requirements`·`discard`·`turn-request.reopen`(약 30) · 렌더러 훅 `useSessionCompletion`(12) · `useChatRouteSync`(6) · `useProjectCatalogSync`(2). 관측 예: `persistence-sender.test.ts:114` 는 `screen` 프레임을 기대하나 head 는 `turn.event` 만 보낸다 — ΔV1 차이 1 지움과 맞물린다. 설계자는 §21 의 S-12 3 파일이 전부라고 적었으나 전수 재대조가 필요하다(PLAN_GAP 3). 렌더러 훅 3 파일은 내 상태 변경(`turn.aborted` 픽스처 매핑 · 보내기 보류)과 연관될 수 있으나 원인 **미확인**. DB 로드 실패(bindings)는 별도 환경 기준선. |
| Criteria | `Criteria-Met: 0/9` — 게이트가 FAIL 이라 AC 를 통과로 주장하지 않는다. 대기: AC1–AC9 전부(검증자 판정). |

## [구현자 기입] 구현 보고 (r1.3)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 구현은 끝났고 게이트는 **FAIL** 이라 IMPL_DONE 으로 넘기지 않는다(발견 1).<br>구현: §22 ΔV3 의 R2·R7·R8·보내는 중을 반영했다 — `chatReducer.ts`(끝 조각 `openBoundaryTail` · 보류 송신 `begin` 의 `inflight` · `HOST_LOST` busy · `APPEND_COMMITTED_USER_MESSAGE` 의 오류 해제) · `chatStore.ts`(`sendingInFlight` · `failedNewChatDraftKey` · `dropPendingSends`).<br>선조치: `persistence-sender.ts` 가 ACP 구간 시작(`state_update` 의 구간 `_meta`)으로도 구간 키(`boundaryKeys`)를 채운다(H12). 전에는 퇴역한 `response.boundary` 만 채워 실패 영수증이 구간 밖 새 키를 받았다. 변경 28 파일(구현 코드 · 비보호 시험 · 비보호 표본, `git diff --stat` +655 −467).<br>보호 시험 7/7 은 원본과 `cmp` 바이트 동일이다(lint 자동 수정 뒤에도 재확인). |
| 게이트 결과 | [`evidence/gate/r1.3.md`](evidence/gate/r1.3.md) — **FAIL** · 258 s / 600 s · 보호 7/7 동일 · pair 9/10 · 변이 37 (red 36 · 동치 1 = `TM-sessionEventState.ts:51-or2`, C4 `51-or2` 와 같은 동치) · 찾은 것 1.<br>찾은 것: VP-06(ST) — `0351 AT-01 … 하위 에이전트`(`scripts/e2e/claude-acp-content.cli.integration.test.ts:324`)가 `vi.waitFor` 180 s 시간 초과 · 갱신 0개.<br>같은 시험이 기준 트리 `b8e535f3` 에서도 같은 자리(180 s · 갱신 0개)에서 실패했다 — 전체 비-DB 실행의 실패 집합이 기준과 같다(차집합 ∅ · `base-vitest.json` / `head5-vitest.json`). Criteria-Met 0/9 — 게이트가 FAIL 이라 AC 통과를 주장하지 않는다. |
| 설계 대비 차이 | ① 실패 초안 판정: `failedNewChatDraftKey` 가 `session.error` 기록으로 실패를 보고, 보류 버블은 진행으로 세지 않는다. 축별 실패 모드(§5): 만료 — 새 발신이 `error` 를 지운다(AC15 관측) · 공유 — 같은 초안 키를 두 화면이 쓸 때 미확인 · 재진입 — 실패 초안으로 돌아오면 `error` 가 남아 재발신된다(AC13·AC16 관측) · 다른 무효화 — 호스트 종료의 `dropPendingSends` 는 시험이 없어 미확인.<br>② 선조치 H12 구간 키(구현 보고 참고) — 설계 문장은 같고 채우는 시점만 다르다. |
| Product/UX 파생 검토 | - 실패 초안: 실패가 "아무 일도 안 일어남"으로 보이지 않는다(AC13 관측) · 재발신 가능(AC15·AC16 관측).<br>- 완료 표시: 정상 끝에서만 완료로 바꾼다(R8). 주의 표시(`awaiting-response`)가 남아 있어도 정상 끝은 완료로 바꾼다 — 기존 0254 동작을 유지했다(발견 4).<br>- 늦은 응답이 화면을 되돌리는지 · 로딩·취소·재시도의 실제 모습은 시험으로만 봤고 실기는 미확인(§19-G 사람 실기 대상). |
| 발견 | **1. PLAN_GAP — 게이트 계약.** VP-06 에 기준 트리(`b8e535f3`)에서 이미 실패하는 보호 시험(`0351 AT-01 하위 에이전트`)이 들어 있다. 구현자는 보호 시험과 `gate.json` 을 바꿀 수 없어 PASS 를 만들 수 없다. 설계자 결정 필요: 환경 요구를 계약에 적을지, 기준선 분리를 게이트에 둘지, 이 시험을 VP-06 에서 뺄지. 앞서 '환경 판정'으로 분류한 것은 정정한다 — 기준 비교는 원인을 가르지 못하고 r1.1 은 같은 시험을 통과시켰다. 원인은 확정하지 않았다(하위 에이전트 호출 뒤 갱신 0개).<br>**2. 선조치** H12 구간 키 — 위 구현 보고.<br>**3. 설계 질문(writer)** 다른 구간의 idle 이 열린 assistant 메시지를 마감한다(writer 의 "턴의 idle 마감"). `writer.test.ts` 의 세 기대(`incomplete` 제거 · 끝 행 `complete` 0→1 · commitFailure 뒤 활성 캐시 `a:k7` 유지)를 현재 writer 설계에 맞췄다. 설계와 맞는지 확인이 필요하다.<br>**4. 설계 질문(완료 표시)** 주의 표시가 남은 정상 끝을 완료로 볼지 — 현재 0254 동작을 유지했다.<br>**5. 시험 공허(설계 질문)** `persistence-scenarios.testfixture.ts` 의 `identity` 시나리오는 창에 `AskUserQuestion` 시작 프레임이 나타나지 않아 "질문 답의 도구 완료 없음" 검사가 대상 0개로 참이다. 질문 도구가 §10-A 의 `session.tool` 행에 드는지 설계자 확인이 필요하다(시험은 원래 기대를 유지했다).<br>**범위 밖(기존)** 전체 비-DB 실행의 실패 11 은 기준과 같다(`claude-input.cli` 8 · `claude-acp-background`·`cancel`·`content` CLI — 같은 환경). lint 경고 20 은 손대지 않은 파일의 기존 경고다. 전체 CI 가드 중 `smoke-hosts`·`smoke-preload` 는 Electron 빌드가 필요해 이 턴에서 돌리지 않았다. |

## [구현자 기입] 구현 보고 (r1.4)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 판정: 게이트 PASS · PLAN_GAP 0 · lint 0 오류 · typecheck 0.<br>① `chatStore.ts:1299-1301` `onHostLifecycle`: `HOST_LOST` 를 `dropPendingSends` 앞으로(ΔV4 시제품과 같은 순서). ST-01 9/9.<br>② `persistence-scenarios.testfixture.ts` 질문 도구: 시작 프레임 양성 짝을 더하고 두 검사를 시나리오 끝 창에서 본다. 기존 주석 "시작 프레임도 창에 없다 · 공허"는 이 트리에서 틀렸다 — 임시 복사 시험으로 `tool-q` `in_progress` 프레임이 창에 있음을 봤다(복사 삭제). 보호 7/7 `cmp` 동일 · 보호 원본·`gate.json` 변경 0. |
| 게이트 결과 | [`r1.4.md`](evidence/gate/r1.4.md) — **PASS** · 80 s / 600 s · 보호 7/7 동일 · pair 10/10 · 변이 37 — red 36 · 동치 1 · 찾은 것 없음. |
| 설계 대비 차이 | 없음. 축별 실패 모드(§5): 호스트 잃음 순서를 바꾼 것 외 새 경로는 없다. `HOST_LOST` 가 오류를 세우고 `dropPendingSends` 가 글을 되돌리는 순서는 ST-01 사례에서 오류 유지까지 관측했다. 만료·재진입·다른 무효화는 이 변경 범위 밖이라 미확인이다. |
| Product/UX 파생 검토 | 호스트 잃음: 보내는 중 버블이 사라지고 글이 입력창으로 돌아오며 오류가 뜬다(ST-01 관측) — "아무 일도 안 일어남"으로 보이지 않는다. 늦은 응답·로딩·취소·재시도의 실제 모습은 시험 밖이라 미확인(§19-G 사람 실기). |
| 발견 | 1. ΔV4 Q5 문구의 "답의 완료 = `tool_call_update`(completed) + `oo.askAnswer`"와 관측이 다르다. 시나리오의 답 프레임은 `oo.settled`(acp 없음)이고, 두 칸 모두 `session-events.ts:146-150` 계약에 있다. 판정 영향 없음 — 설계자 확인 요청(비차단).<br>2. 전체 vitest(비-DB): 414 실패 = 기준 `b8e535f3` 실패 집합과 같다(양방향 차집합 ∅, `full-head.json` · `full-base.json`). 원인은 SQLite ABI 56 suite(postinstall 이 Electron ABI 로 재빌드한 환경)와 claude CLI 통합 3 파일 11 케이스(CLI 프로세스 종료) — 환경, 변경 무관. 엄밀한 "전체 green"은 이 환경에서 못 얻는다.<br>3. §19-G verify 필수 확인: opencode CLI 통합 통과, claude CLI 통합 3 중 1 실패(기준 동일) — 사용자 PC 판정 필요. lint 경고 20 은 기준과 같은 수(0 오류). |

`Criteria-Met: 9/9` — 게이트 PASS 의 pair → AC 사본(AC1 VP-01 · AC2 VP-03 · AC3·AC4 VP-05 · AC5 VP-06 · AC6 VP-08 · AC7 VP-04 · AC8 VP-02 · AC9 회귀 pair). 검증자 판정 전이다.

## [검증자 기입] 파생 이슈

| ID | 파생 이슈 | 처리 | 근거 |
|---|---|---|---|
| D1 | §19-G CLI 통합 — claude 는 head CI 3/3 통과 · opencode 는 어디서도 skip | opencode 사용자 PC 확인 대기 — 실패면 고침(구현자) | [verify 1](verify.md) |
| D2 | `receiptEndsTurn`(`turnFailures.ts:33`) 참조 0 — D-003 로 퇴역한 규칙 | 불필요 · 4단계 정리 | [verify 1](verify.md) |
| D3 | ΔV4 Q5 문구 `oo.askAnswer` ↔ 관측 `oo.settled` | 불필요 — 두 경로 모두 계약·소비처 있음 | [verify 1](verify.md) |

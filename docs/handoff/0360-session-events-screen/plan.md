# Plan — 0360-session-events-screen

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 시리즈 결정(T-01~T-08)과 단계 표는 [시리즈 design](../0359-session-events-storage/design.md)이 갖고, 이 plan 은 그 2단계 화면 쪽이다. 앞 결정은 [ADR-015](../../decisions/015-acp-v2-session-protocol.md) · [ADR-016](../../decisions/016-session-publisher.md) · [ADR-019](../../decisions/019-acp-content-updates.md) · [ADR-027](../../decisions/027-session-events-storage.md) · [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) §8 이 갖는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0360-session-events-screen` |
| 작성자 | Claude Code |
| 일자 | 2026-12-16 |
| 매핑 | H5 2단계 화면 쪽(사용자 결정 2026-12-16 — 하나로). 표시 규칙이 바뀌는 기능 변경이라 구현은 구현 에이전트가 한다 |
| 상태 | **DRAFT** — Part I · 대응표 · 규칙 표 확정. 남은 것: 보호 시험 · 시제품 seam · `gate.json` · census(§21) |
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

- 첫 판(DRAFT): D-001~D-009.
- 결과(사용자에게 보이는 차이): 새 대화 첫 메시지가 삽입 전까지 '보내는 중' · 진행 표시가 running 부터 · Work 에서 응답 중 입력을 더해도 한 구간. 그 밖은 그대로.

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

Delta V — 기준 0359(`f98e3a198`) + 증분. pair 번호는 `gate.json` 을 쓸 때 정한다(§21).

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
| `message.committed` · `input.received` | `prompt.accepted` | `{ messageId }`(삽입 id) | `ids` · `messageKey` · `messageId`(DB) · `createdAt` · `text` · `requirements` · `attachmentViews` · `origin` |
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

## 21. READY 전 남은 일

- 보호 시험 원본: AT-01(화면 골든 — 기준 트리에서 0359 하네스 + 화면 store 로 뜬다) · IT-01(창 단일 원천) · IT-02(창 `oo` 칸) · ST-01(§10-C 칸) · ST-02(구간 id) · AT-02(ADR-028) · S-12 목록(§8 후보 6 + 0359 IT-02 · 0359 하네스).
- 시제품: 수명 기계 구간 id · 송신기 창 대응 · 화면 수신 규칙의 순수 seam → 핵심 자리 좌표.
- `gate.json`(pair · 핵심 자리 · 변이 · 시간 분배 ≤ 600 s) · §10 census.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | |
| 게이트 결과 | |
| 설계 대비 차이 | |
| Product/UX 파생 검토 | |
| 발견 | |

## [검증자 기입] 파생 이슈


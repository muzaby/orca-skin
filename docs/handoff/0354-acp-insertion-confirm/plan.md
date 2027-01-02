# Plan — 0354-acp-insertion-confirm

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정은 [0351 design.md](../0351-acp-content-updates/design.md)(H3b·H4b — S-10)가 갖고, [0353 plan](../0353-acp-prompt-submission/plan.md) D-001 이 H4b 를 둘로 나눈 둘째다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0354-acp-insertion-confirm` |
| 작성자 | Claude Code |
| 일자 | 2026-12-14 |
| 매핑 | 재설계 시리즈 H4b 의 둘째 — 보드 `## 새 handoff 후보` "0354 삽입 확정" 행 승격 |
| 상태 | **READY** (ΔV1 — verify 1 D2 정정, §19-E) — 시제품(설계 턴 트리)·보호 시험 5 + 0353 정정 1·`gate.json` |
| 선행 | 0353(포트 prompt 제출) verify PASS(`855d326b3`) |
| 기준 커밋 | `855d326b3` — 부록 diff 는 이 트리에 적용한다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 사용자 메시지(대기 배치)는 지금 어댑터 echo(Claude 는 입력을 소비한 프레임의 uuid 목록, OpenCode 는 제출 HTTP 직후) 또는 그 턴의 첫 모델 출력으로 확정된다. ACP 표준은 하네스 삽입(`user_message`)과 prompt 응답의 messageId 다(0353 D-002 · design S-10).
- 완료 후 달라지는 것: 포트 prompt 어댑터(Claude·OpenCode)의 사용자 메시지는 하네스가 그 입력을 대화에 넣은(삽입) 자리에서 확정된다. 처리기가 삽입 자리에 표지를 세우고 prompt 응답 messageId 로 배치를 찾아 확정 신호를 내며, 턴 조정자는 첫 모델 출력으로 확정하지 않는다.
- 성공 한 문장: 사용자 메시지는 하네스가 입력을 받아들인 순간(답이 시작되기 전) 확정되고, 대기 배치와 삽입은 ACP 표준(prompt 응답 messageId)으로만 이어진다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "353 핸드오프 구현 및 pass 완료했다. 이어서 핸드오프를 진행하라" | 라이브 세션 2026-12-14 |
| 앞 결정 | H4b 분할(0353 제출 → 0354 확정) · 삽입과 대기 배치는 "Acp v2 표준으로 지원이 가능한 방법" — prompt 응답 messageId, `_meta` 키 되돌리기 없음 · 하네스 입력 기록은 H5 | [0353 plan](../0353-acp-prompt-submission/plan.md) D-001·D-002·D-004(사용자 2026-12-14) |
| 시리즈 결정 | S-10 — 처리기 client 가 `user_message` 를 받은 자리에 표지 → 나가 있는 prompt 응답(messageId)으로 배치를 찾아 확정 · echo·첫 모델 출력 확정을 지운다 | [design](../0351-acp-content-updates/design.md) §3 S-10 · §8 정정 |
| 사용자 규칙 | "두 번 일하지 말것" · "테스트는 이전 결과를 참고하여 작성하라" | 라이브 세션(이 시리즈) |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 사용자 메시지 확정 = 하네스 삽입. 대기 배치와 삽입은 ACP 표준으로 잇는다 — prompt 응답의 messageId(`_meta` 키 되돌리기 없음). echo·첫 모델 출력 확정은 포트 어댑터에서 퇴역 | 0353 D-001·D-002 · design S-10 을 이어받는다 | 사용자 2026-12-14 · design | ACTIVE | — |
| D-002 | 삽입 자리 표지 — 처리기는 채널 세션의 `user_message`(출처 `_meta` 없음 · 하위 세션 아님)를 받은 그 자리(같은 하네스 신호의 배치보다 앞)에 표지를 세운다. 표지는 그 messageId 의 prompt 응답으로 배치 키를 찾아 풀리고(응답이 먼저 와도 같은 자리), 그 뒤 이벤트는 표지가 풀릴 때까지 기다린다. 처리기 prompt 가 모두 끝났는데 짝이 없거나 채널이 내려가면 아무것도 내지 않는다. 프레임 밖이면 적체와 함께 남아 다음 수신 프레임으로 간다. 취소 잔여를 버리는 동안의 삽입은 버린다 | ACP 는 messageId 를 응답으로만 알리고 응답은 삽입 뒤에 온다 — 기다리는 표지만이 확정을 그 삽입의 출력보다 앞에 둔다. Claude 는 삽입과 첫 출력이 같은 SDK 메시지일 수 있다(0347 표 M) | design S-10 · 설계 턴 조사(§8) | ACTIVE | — |
| D-003 | 확정 신호는 지금 확정 신호 `input.echo`(uuid = 대기 배치 키 · nativeMessageId = 삽입 messageId)를 처리기가 낸다. 포트 어댑터가 스스로 낸 echo 는 처리기가 버린다. 새 이벤트 종류를 더하지 않는다 | 0345 보호 계약(퇴역 대응표 `RetiredEventSuccessors`)이 이벤트 종류를 잠갔다 — 새 종류는 그 계약을 깬다. 조정자의 확정·커밋 길(`markSteerConsumed` → `commitConsumed`)과 nativeMessageId 영속이 그대로다. H5 가 세션 이벤트로 옮긴다 | 설계 턴 조사(§8) | ACTIVE | — |
| D-004 | 턴 조정자는 삽입 확정 런타임(`confirmsByInsertion` — 포트 prompt 어댑터)에서 첫 모델 출력으로 확정하지 않는다(응답 경계 판정은 그대로). 표지를 알리지 않는 런타임(개발 모드 MockAdapter · 시험 흉내)은 지금 확정 그대로 — H5 가 지운다 | 0353 D-009 와 같은 갈래 — 지금 길을 쓰는 흉내를 두 번 고치지 않는다 | D-001 · 사용자 규칙 | ACTIVE | — |
| D-005 | 새 세션의 첫 입력 — 세션 확정(`session.updated`)보다 먼저 온 확정 신호는 조정자가 세션 확정 뒤에 적용해 다음 이벤트 앞에서 커밋한다 | Claude 는 `system/init` 에서 삽입을 알릴 수 있다 — 그 배치보다 표지가 앞이라 세션 id 를 알기 전이다. 대기열 키 재바인딩(0067 AC9)이 세션 확정에서 일어난다 | 설계 턴 조사(§8) | ACTIVE | — |
| D-006 | 하네스가 스스로 넣은 입력(출처 `_meta` 의 `user_message` · `input.received`)은 지금 길 그대로다 | 0353 D-004(H5) | 사용자 2026-12-14 | ACTIVE | — |
| D-007 | 0353 AT-02 의 흉내 OpenCode 서버를 실제처럼 받은 사용자 메시지를 알리게(`message.updated` role user) 고친다 — 지금 코드와 호환(기준 트리 4/4 통과) | 삽입이 확정의 원천이 되면 그 흉내가 삽입을 내야 한다(0347 표 M: OpenCode 삽입 = 그 messageID 의 사용자 메시지 저장) | §19-C · 0343 선례 | ACTIVE | — |

### 갱신 메모

- 첫 판(READY): D-001(이어받음)·D-002~D-007.
- 결과(사용자에게 보이는 차이): 사용자 메시지가 첫 모델 출력이 아니라 삽입에서 확정된다 — 삽입 뒤 첫 출력 전에 실패해도 사용자 메시지가 남고 다음 채널에 다시 보내지 않는다(지금은 미확정 → 다시 보냄 → 대화에 두 번 들어갈 수 있었다). 하네스가 삽입을 알리지 않으면 답이 와도 확정되지 않는다 — 두 하네스 모두 알린다(0347 표 M · 실제 CLI 시험 VP-03).
- ΔV1(verify 1 RETURN_TO_PLAN D2): 결정 변경 없음. 이 handoff 가 고치라 한 문서를 읽는 앞 handoff 문서 보호 시험을 회귀로 잠근다(AC9 · VP-07 · §19-E).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0(ΔV1 의 AC9 는 회귀 잠금이다) — D-001 ↔ AC1·AC2·AC4 · D-002 ↔ AC5 · D-003 ↔ AC1·AC5 · D-004 ↔ AC4·AC6 · D-005 ↔ AC1·AC6 · D-006 ↔ AC5 · D-007 ↔ AC8.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 지금 확정 신호는 하네스마다 다르고 ACP 표준 대조가 아니다(OpenCode 는 삽입 전 HTTP 응답) | `opencode/v1/channel.ts` submitPrepared echo · `turn-coordinator.ts` turnOpenUuids |
| 이미 되는가 | 삽입은 0347 부터 ACP `user_message` 로 나오고 prompt 응답에 messageId 가 온다(0353) — 처리기·조정자가 쓰지 않는다 | `acp-lifecycle.ts` · `session-runtime.ts` promptAndConsume |
| 더 작은 해법 | 어댑터 echo 를 그대로 쓰고 첫 모델 출력만 끄기 — ACP 표준 대조가 아니다(D-001) | 0353 D-002 |
| 새 이벤트 종류 | 0345 보호 계약이 막는다 — 지금 확정 신호 모양을 처리기가 낸다(D-003) | `session-events.contract.test.ts`(0345 IT-02) |
| 기존 결정과 충돌 | 0069(턴 시작 배치는 첫 모델 출력이 확정) — 포트 어댑터에서 D-001 이 대체한다. 0068 의 "사용자 행이 첫 어시스턴트 파트보다 먼저" 는 표지(D-002)가 지킨다 | `turn-coordinator.ts` 주석(0069·0068) |

## 5. 동작 / 사용자 흐름

1. 사용자가 보낸다 — 처리기가 prompt 를 보내는 순간 '전달됨'(0353 그대로).
2. 하네스가 그 입력을 대화에 넣는다 — 처리기가 그 자리에 표지를 세우고, prompt 응답 messageId 로 배치를 찾아 확정 신호를 낸다.
3. 조정자가 다음 이벤트를 저장하기 전에 사용자 메시지를 커밋한다 — 답이 그 뒤에 이어진다.

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 하네스가 입력을 삽입 | 표지 → 응답 messageId → 확정 신호 → 커밋(다음 이벤트 앞) | 사용자 메시지가 답 시작 전에 확정(지금은 첫 모델 출력 때) |
| 새 세션의 첫 입력 | 세션 확정 뒤 커밋(D-005) | 같다 |
| 이월 배치 + 새 입력(묶음) | 배치마다 자기 messageId 로 차례 커밋 | 버블 구조 그대로 |
| 삽입 뒤 첫 출력 전 실패 | 이미 확정 | 사용자 메시지가 남고 다시 보내지 않는다(지금은 다시 보냈다) |
| 하네스가 삽입을 알리지 않음 | 확정하지 않음 | 답이 와도 '전달됨'에 머문다 — 하네스 결함일 때만 |
| 중단 뒤 하네스가 남은 입력을 나중에 삽입 | 그 자리(다음 수신 프레임)에서 확정 | 지금 echo 와 같다 |
| 취소 잔여를 버리는 동안의 삽입 | 버린다 | 지금과 같다(미확정 예약의 지금 길) |
| 지금 길 어댑터(개발 mock) | 지금 확정 | 변화 없음 |

### 파생 UX / 엣지케이스

- 표지가 응답을 기다리는 동안 그 뒤 이벤트도 기다린다 — 응답은 삽입 직후 같은 처리 차례에 오므로(어댑터 수명 기계) 보이는 지연은 없다.
- 하네스 입력(예약·자동 입력)은 지금 길(`input.received`) — 출처 `_meta` 의 `user_message` 에는 표지가 없다(D-006).

## 6. 범위 / 비범위

- 범위: 처리기의 삽입 표지·응답 대조·포트 어댑터 echo 버림·`confirmsByInsertion` · 조정자 확정 전환(첫 모델 출력 끄기 · 세션 확정 전 신호 미루기) · 흉내 OpenCode 서버 정정(0353 AT-02 · `opencode-runtime.test.ts`) · ADR-022 · 현재 상태 문서.
- 비범위: 하네스 입력 기록 이전(H5, D-006) · 어댑터 echo 생산 삭제(H5 — 지금은 처리기가 버린다) · MockAdapter 의 포트 전환(H5) · 세션 이벤트로의 이전(H5).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 어댑터 echo·`input.received` 의 퇴역 | 아니오 — 처리기가 버리는 한 줄로 갈린다 | H5 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 대기열·요청 조립·턴 조정자·처리기·Claude 어댑터(SDK 흉내 — 첫 턴은 `system/init`, 이어지는 턴은 첫 assistant 에 uuid) When 새 세션 첫 턴 → 이어지는 턴 Then 사용자 메시지 커밋이 턴마다 하나 · 세션 확정 뒤 · 그 입력의 첫 모델 출력 앞 · nativeMessageId = 배치 uuid · 예약 0 | `tests/claude-insertion-confirm.test.ts` → `app/src/agent/app/chat-turn/claude-insertion-confirm.test.ts` | `buildTurnRequest → TurnCoordinator.run → SessionRuntime.runPromptAttempt → acp.prompt → ClaudeAcpSignals 삽입 → acpState.onInserted → insertionMarker → InsertionCorrelation → input.echo → markSteerConsumed → commitConsumed` |
| R-01 | AT-02 / AC2 | Given 실제 대기열·조정자·처리기·OpenCode 어댑터(흉내 HTTP — 받은 사용자 메시지를 `message.updated` role user 로 알림) When 새 세션 첫 턴 Then 커밋 하나 · 세션 확정 뒤 · 첫 모델 출력 앞 · nativeMessageId = OpenCode 메시지 id | `tests/opencode-insertion-confirm.test.ts` → `app/src/agent/app/chat-turn/opencode-insertion-confirm.test.ts` | `… → handPrompts → OpenCodeAcpSignals 삽입 → …` |
| R-01 | AT-02 / AC3 | When 채널을 내린 뒤 이월 배치 둘 + 새 입력 Then 배치마다 자기 메시지 id 로 차례 커밋 · 모두 첫 모델 출력 앞 | 위와 같음 | 묶음 넘기기(0353 D-008) → 메시지마다 삽입 |
| R-02 | AT-01·AT-02 / AC4 | Given 하네스가 삽입을 알리지 않는 입력(SDK 흉내가 uuid 를 싣지 않음 · 서버가 저장을 알리지 않음) When 보냄 Then 답(모델 출력)이 와도 커밋 0 · 예약 1 | 위 둘 | `TurnCoordinator.run`(첫 모델 출력 확정 없음) |
| SD-01 | ST-01 / AC5 | 표지가 그 신호의 배치보다 앞(응답이 늦어도) · uuid = 배치 키 · nativeMessageId = messageId · 이어지는 턴·묶음은 배치마다 차례 · 응답이 먼저 와도 같은 자리 · 하네스 입력(출처)·하위 세션·처리기 prompt 없음 → 표지 없음 · 포트 어댑터 echo 버림 · 표지 없는 어댑터 echo 그대로 · `confirmsByInsertion` · 채널이 내려가면 기다리던 표지는 아무것도 내지 않음 · 프레임 밖 삽입은 적체와 함께 다음 수신 프레임으로 | `tests/session-runtime.acp-insertion.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-insertion.test.ts` | `wrapRequest acpClient → acpState → insertionMarker · Frame.pushPending · routeBatch · openFrame` |
| SD-02 | ST-02 / AC6 | 삽입 확정 런타임 — 확정 신호 없으면 커밋 0(첫 모델 출력 확정 없음) · 확정 신호 → 다음 이벤트 저장 전 커밋 · 새 세션: 세션 확정보다 먼저 온 신호는 세션 확정 뒤 다음 이벤트 앞에서 커밋 · 지금 길 런타임: 첫 모델 출력이 확정 | `tests/turn-coordinator.insertion.test.ts` → `app/src/agent/features/chat/turn-coordinator.insertion.test.ts` | `TurnCoordinator.run` |
| R-03 | AT-03 / AC7 | ADR-022 가 결정·포기·invariant 절, 세 경로, 이름 다섯(`user_message`·`messageId`·`input.echo`·`confirmsByInsertion`·`session.updated`), ADR-015·017·018·021·0351 design·이 plan 링크 · ADR 목록·docs 라우팅 · `provider-runtime.md`(ADR-022·`confirmsByInsertion`) · `runtime-ipc.md`(ADR-022, "턴 시작 배치의 소비 증거는 프레임의 첫 모델 출력이다" 없음) · `IPC_CONTRACT.md` `input.echo` 행이 `user_message` 를 말한다 | `tests/acp-insertion-adr.test.ts` → `app/scripts/policy/acp-insertion-adr.test.ts` | 문서 |
| (0347~0353 R) | AT / AC8 | REGRESSION — 0353 AT-01·AT-02(흉내 서버 정정, D-007) · 실제 CLI 시험(0347·0348·0350·0351·0352)이 그대로 | 0353 원본(이 커밋에서 고침) → 사본 · 앞 handoff 사본 | 0347~0353 경로 |
| (0343~0353 문서 R) | AT / AC9 (ΔV1) | REGRESSION — 이 handoff 가 고치는 문서(ADR-021 · ADR 목록 · docs 라우팅 · `provider-runtime.md` · `runtime-ipc.md` · `IPC_CONTRACT.md` · `shared/ipc.ts`)를 읽는 앞 handoff 문서 보호 시험이 그대로다 — 0353 AT-03(ADR-021 이름 아홉) · 0352 AT-02 · 0351 · 0350 · 0348 · 0347 · 0346 · 0345(문서 · 이벤트 계약) · 0343 + 제품 이름 정책 | 앞 handoff 사본 열 · policy 하나(§19-E 표) | 문서 |

### AC 검증 주의사항

- AC4 는 "삽입이 확정이다"의 반대쪽이다 — 첫 모델 출력이 확정하던 지금 코드에서는 실패한다(§19-C).
- AT 의 시간 차례는 조정자의 저장 출구(발행기 `turn` 경로)와 사용자 메시지 커밋(`commitUserMessage`)을 한 줄로 기록해 본다.

## 7-A. V / Trace Matrix

Delta V — 기준 0353(`855d326b3`) + 증분.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1~AC3 · D-001·D-003·D-005 | NEW | — |
| R-02 | R | §7 AC4 · D-001·D-004 | NEW | — |
| R-03 | R | §7 AC7 · ADR-022 | NEW | — |
| SD-01 | SD | §5 · D-002·D-003 | CHANGED | 0353 SD-01(처리기 제출) — 삽입 표지를 더한다 |
| SD-02 | SD | §5 · D-004·D-005 | CHANGED | 0069(턴 시작 배치 = 첫 모델 출력 확정) — 포트 어댑터에서 대체 |
| MD-01 | MD | 표 C1 · D-002 | NEW | — |
| MD-02 | MD | 표 C2 · D-002·D-006 | CHANGED | 0350·0351 상태 추적기 |
| MD-03 | MD | 표 C3 · D-004·D-005 | CHANGED | 0067·0069 조정자 확정 |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01·R-02 ↔ AT-01·AT-02 | REQUIRED | 대기열 → 조정자 → 처리기 → 어댑터 → 삽입 → 커밋 | `tests/claude-insertion-confirm.test.ts` · `tests/opencode-insertion-confirm.test.ts` | — | T2 |
| VP-02 | R-03 ↔ AT-03 | REQUIRED | 문서 | `tests/acp-insertion-adr.test.ts` | — | T2 |
| VP-03 | (0347~0353 R) ↔ AT | REGRESSION | 실제 CLI · 0353 경로 | 0353 AT 사본 둘(AT-02 정정) · 실제 CLI 사본 여섯 | — | T2 |
| VP-07 | (0343~0353 문서 R) ↔ AT — ΔV1 | REGRESSION | 문서 | 앞 handoff 문서 보호 사본 열 · `product-identity.test.ts`(§19-E) | — | T2 |
| VP-04 | SD-01 ↔ ST-01 · (0347·0350~0353 SD) | REQUIRED · REGRESSION | 처리기 | `tests/session-runtime.acp-insertion.test.ts` · 처리기 기존 시험 7 | C1~C7 · M2·M3·M4·M6 | T1 |
| VP-05 | SD-02 ↔ ST-02 · (조정자 기존) | REQUIRED · REGRESSION | 조정자 | `tests/turn-coordinator.insertion.test.ts` · 조정자·대기열 기존 시험 6 | C8~C10 · M1·M5 | T1 |
| VP-06 | (0250·0353 IT) ↔ IT | REGRESSION | 실제 대기열 · OpenCode 처리기 | `opencode-runtime.test.ts`(표 R) · `opencode-continuation.test.ts` · `adapter-input.test.ts` | — | T2 |
| VP-08 | MD-01~MD-03 ↔ UT | REQUIRED | 대조 · 관찰 · 조정자 | 구현자 — `session-runtime.insertion.test.ts`(신규) · `acp-session-state.test.ts` · `turn-coordinator.confirm.test.ts`(신규)(표 C1~C3) | C1~C10 | T1 |

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 확정 신호 둘 — `input.echo`(uuid → `confirm({kind:'echo'})`, `nativeInputIds` → 커밋의 nativeMessageId) · 턴 시작 배치의 첫 모델 출력(`confirm({kind:'model-output', uuids: turnOpenUuids})`) | `turn-coordinator.ts`(기준) `markSteerConsumed` · `turnOpenUuids` |
| `markSteerConsumed` 는 `turn.dbSessionId` 가 없으면 버린다 — 대기열 키 재바인딩·`promote` 는 `session.updated` 에서 | `turn-coordinator.ts`(기준) `session.updated` 처리(0067 AC9) |
| Claude echo = `ClaudeInputReceipts.response`(입력을 소비한 main 프레임의 `user_message_uuids`) · OpenCode echo = 제출 HTTP 응답 직후 publish(삽입 전) | `claude/input-receipts.ts:62-87` · `opencode/v1/channel.ts`(기준) submitPrepared 끝 |
| 수명 기계는 삽입 신호(`user_message`)를 그 하네스 신호의 배치보다 먼저 내고, 같은 차례에 prompt 응답을 푼다(마이크로태스크 뒤) | `acp-lifecycle.ts` apply·inserted · 0347 "프레임의 삽입 신호는 그 프레임 배치를 내기 전에" |
| Claude 삽입 자리 = 그 입력을 처음 소비한 main 프레임(`system/init`·`system/status`·첫 `stream_event`·첫 `assistant`·`result`) — 첫 출력과 같은 SDK 메시지일 수 있다 | `claude/acp-signals.ts` 머리말(0347 표 M) |
| OpenCode 삽입 = 그 messageID 의 사용자 메시지 저장(`message.updated` role user) | `opencode/v1/acp-signals.ts` 머리말(0347 표 M) |
| 하네스 입력의 삽입은 출처 `_meta`(`com.orcinus-orca/origin`)를 싣는다 | `acp-port.ts` `ACP_ORIGIN_META` · 두 대응의 received 신호 |
| 이벤트 종류는 0345 보호 계약(퇴역 대응표 전체 일치)이 잠갔다 | `src/shared/session-events.contract.test.ts`(0345 IT-02) |
| 지금 길 어댑터는 개발 모드 MockAdapter 뿐이다(프로덕션 조립에서 `import.meta.env.DEV`) | `app/agent-host/bootstrap.ts:404` · `chat-turn/send.ts:72` |
| ACP v2: messageId 는 prompt 응답으로 안다 · `user_message` 는 응답 앞이나 뒤에 올 수 있지만 삽입보다 앞서지 않는다 | agentclientprotocol.com/protocol/v2/schema.md · prompt-lifecycle.md(2026-12-14 읽음) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---|---|
| `input.echo` 생산(시험 밖) | `rg -n "type: 'input.echo'" app/src -g '!*.test.*' -g '!*.testfixture.*'` | Claude 2(`input-receipts.ts`·`map.ts`) · OpenCode 3(`channel.ts`) | 포트 어댑터 echo 는 처리기가 버린다(D-003) |
| `input.echo` 소비 | `rg -n "input\.echo" app/src/agent/features app/src/node -g '!*.test.*'` | 조정자 1 · wire 기록 1 | 확정 길 그대로 |
| 포트 어댑터 echo 에 기대는 시험 | 시제품 트리 `vitest run src/agent src/node src/shared scripts/policy` | `opencode-runtime.test.ts` 3사례 · 0353 AT-02 1사례 | 흉내 서버가 삽입을 내게(표 R · D-007) |
| §10 자리 census | `site_census.mjs`(§19-B) | §19-B | — |

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

```text
AS-IS  어댑터 echo(Claude 소비 목록 · OpenCode 제출 직후) ─┐
       첫 모델 출력(turnOpenUuids) ───────────────────────┴→ 조정자 confirm → commitConsumed
TO-BE  어댑터 수명 기계 user_message(채널 세션 · 출처 없음) → acpState.onInserted → insertionMarker
         → 프레임 표지(pending) ── prompt 응답 messageId(InsertionCorrelation) ──→ input.echo(uuid=배치 키)
         → 조정자 markSteerConsumed(세션 전이면 세션 확정 뒤) → commitConsumed(다음 이벤트 앞)
       포트 어댑터 echo → 처리기 routeBatch 가 버림 · 첫 모델 출력 확정 → confirmsByInsertion 이면 없음
```

| 비교 축 | AS-IS | TO-BE | V 연결 |
|---|---|---|---|
| 확정 원천 | 어댑터 echo · 첫 모델 출력 | 하네스 삽입 + prompt 응답 messageId | R-01 · SD-01 |
| 차례 보장 | 첫 모델 출력 확정(0069) | 기다리는 표지(D-002) | SD-01 |
| 새 세션 | echo 는 버려지고 첫 모델 출력이 확정 | 세션 확정 뒤 적용(D-005) | SD-02 |
| 지금 길 어댑터 | — | 그대로(D-004) | SD-02 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약 | SSOT | 자리 | 핵심 | 규칙 칸 ↔ UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-04·08 | 응답 대조 | `session-runtime.ts` `InsertionCorrelation` · `insertedEvent` | `:161-226` · 보내기 `:805-818` | C1·C3 | 표 C1 |
| MD-01 / VP-04·08 | 표지 자리·기다림 | `session-runtime.ts` | `Frame` `:296-304` · `insertionMarker` `:866-876` · `openFrame` `:975-979` · `routeBatch` `:1025-1029` · 채널 회수 | C2·C4·C5·C6 | 표 C1 |
| MD-02 / VP-04·08 | 삽입 관찰 | `acp-session-state.ts` | `:73-78` | C7 | 표 C2 |
| MD-03 / VP-05·08 | 조정자 확정 | `turn-coordinator.ts` | `:466-471` · `:526-533` · `:612-615` | C8·C9·C10 | 표 C3 |
| SD-02 | 런타임 표지 | `CoordinatorRuntime.confirmsByInsertion` · `SessionRuntime` getter | — | 비핵심 — 값을 나른다. ST-01·ST-02 가 본다 | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

**표 C1 — `session-runtime.insertion.test.ts`(신규, 보호 ST-01 밖 분기)**: 처리기 prompt 둘이 나가 있을 때 둘째의 삽입이 먼저 → 각자 자리 · 짝 없는 삽입(처리기 prompt 는 나가 있음)은 그 prompt 들이 모두 끝나면 아무것도 내지 않고 프레임이 이어진다 · 키 없는 prompt → `uuid` 없는 확정 신호(`not.toHaveProperty`) · 채널을 내린 뒤 온 옛 채널의 응답은 새 채널 표지에 닿지 않는다 · 취소 잔여 버림 중의 삽입 → 표지·적체 없음 · 처리기 prompt 가 없을 때의 삽입 → 표지 없이 뒤 이벤트가 바로 오고 프레임 밖이면 적체도 없다(`hasUnframedBacklog` 거짓) · 포트 어댑터 배치에서 echo 를 버려도 배치의 다른 칸(`providerEvents`)은 그대로 · prompt 가 거부(넘기지 않음)되면 나간 수에서 빠진다.

**표 C2 — `acp-session-state.test.ts`(더함)**: 채널 세션 `user_message` · 출처 없음 → 관찰(세션 id · messageId) · 출처 있음 → 없음 · 소개된 하위 세션 → 없음 · 다른 갱신 종류 → 없음 · 관찰자 없이 만든 상태 → 던지지 않음.

**표 C3 — `turn-coordinator.confirm.test.ts`(신규)**: 삽입 확정 런타임의 수신(listen) 턴 — 확정 신호가 확정한다 · 세션 확정 전 신호 여럿 → 세션 확정 뒤 차례대로 · 세션 id 가 다른 신호 → 적용 안 함 · 지금 길 런타임의 세션 확정 전 echo → 지금처럼 버림 · 삽입 확정 런타임도 첫 모델 출력이 응답 경계를 연다(`persistResponseBoundaries`).

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 |
|---|---|---|
| `features/sessions/session-runtime.ts` | 변경 | `InsertionCorrelation` · `insertedEvent` · `Frame.pushPending` · 적체 `pending` · `insertionMarker` · 보내기 대조 · `routeBatch` echo 버림 · 채널 회수 정리 · `confirmsByInsertion`(부록) |
| `features/sessions/acp-session-state.ts` | 변경 | `AcpSessionObservers.onInserted`(부록) |
| `features/chat/turn-coordinator.ts` | 변경 | `CoordinatorRuntime.confirmsByInsertion?` · 첫 모델 출력 확정 갈래 · 세션 확정 전 신호 미루기(부록) |
| `src/shared/ipc.ts` | 변경 | `input.echo` 주석 — 포트 어댑터는 처리기가 삽입에서 낸다 |
| `app/scripts/ui-thread-rules.mjs` | 변경 | `ALLOWED.n.policy` 에 `scripts/policy/acp-insertion-adr.test.ts` |
| ADR-022 · `docs/decisions/README.md` · `docs/INDEX.md` · `provider-runtime.md` §21 · `runtime-ipc.md` §1.4 · `IPC_CONTRACT.md` `input.echo` 행 | 신규·변경 | AT-03. ADR-021 결정 1 의 `_meta` 표기 정리(0353 verify D4)도 이때 한다 — 0353 AT-03 이 요구하는 이름 아홉(`` `com.orcinus-orca/attachment` `` 등 백틱 단독 표기)은 그대로 둔다(ΔV1 · verify 1 D1, VP-07 이 잡는다) |

### 표 R — 이 handoff 가 바꾸는 기존 시험(구현자)

| 시험 | 바꾸는 칸 | 이유 |
|---|---|---|
| `app/chat-turn/opencode-runtime.test.ts` | 흉내 서버가 `prompt_async` 에서 받은 사용자 메시지를 `message.updated` role user 로 먼저 알린다(부록의 시제품 정정과 같다) | D-003 — 확정 신호의 원천이 삽입이다 |
| 0353 AT-02 사본 | 이 설계 커밋이 이미 고쳤다 — 손대지 않는다 | D-007 |

### 부록 — 목록 A diff(기준 `855d326b3`)

§19 뒤 부록.

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

| 항목 | 내용 |
|---|---|
| producer → consumer | 어댑터 수명 기계(`user_message`) → 처리기 client(`acpState`) → 표지 → (prompt 응답) → 프레임 → 조정자 → 대기열 확정 → 커밋 |
| 수명 | 대조는 채널마다 — 채널 회수에서 기다리던 표지를 풀고 새로 둔다. 표지는 프레임·적체를 따라 간다 |
| 오류 | 짝 없는 표지는 아무것도 내지 않는다 · 처리기 prompt 거부는 나간 수에서 빠진다 |
| 성능 | 삽입마다 마이크로태스크 몇 개 — 응답은 삽입 직후 같은 처리 차례에 푼다 |
| 기존 결정 | 0069 대체(포트 어댑터) · 0068 의 커밋 차례는 표지가 지킨다 · 0067 AC9 재바인딩 그대로 · 0345 이벤트 종류 그대로 |
| 리스크 | 처리기 prompt 가 아닌 출처 없는 `user_message` 가 오고 처리기 prompt 가 끝나지 않으면 표지가 프레임을 붙든다 — 두 어댑터는 처리기 prompt 에만 출처 없는 삽입을 낸다(0347·0348 대응). 채널 회수가 풀어 준다 |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

> 판정 값은 `gate.mjs`가 낸다. 게이트는 사용자 PC에서 600초 안에 끝나야 한다. 전체 CI(`ci.yml`)는 이 예산 밖이다.

### 시간 분배

측정: 시제품 트리 `gate.mjs 0354 --label probe`(2026-12-14) — **189초 / 600초**. 구현자 새 UT 둘(`session-runtime.insertion.test.ts`·`turn-coordinator.confirm.test.ts`)은 빈 시험으로 쟀다.

| 작업 | pair 시험(실측) | 핵심 자리 × 항 변이 × oracle(실측) | 합 | 예산 |
|---|---|---|---|---|
| T1 — 처리기 삽입 표지·대조 · 조정자 확정 | VP-08 2.4 · VP-04 5.2 · VP-05 4.5 | C1 11 · 31.7s · C2 2 · 5.1s · C4 5 · 13.9s · C5 2 · 6.7s · C6 4 · 약 11s · C7 4 · 10.7s · C8 4 · 10.0s · C9 1 · 2.5s · M1~M6 15.3s | 약 120s | 360s |
| T2 — 흉내 서버 · 회귀 · 문서 | VP-06 6.2 · VP-01 4.8 · VP-03 36.6 · VP-02 2.2 · VP-07 7.8(ΔV1) | — | 약 58s | 240s |
| 전체 | 70s | 39 항 + 6 등록 · 약 108s | **약 197s(V1 probe 189s + VP-07)** | **600s** |

- oracle 은 `--bail 1 --testTimeout 3000` — 한 변이가 대기 시간 초과로 오래 끌지 않는다. C3·C10 은 이번 라운드 항이 없어(호출·반복문) 등록 변이 M6·M5 가 잰다.
- probe 생존 변이(빈 UT 기준) 11 → 동치 1(C6 `.some` 검사 — 시제품에서 지웠다) · 나머지 10 은 표 C1~C3 의 UT 입력 칸이 잡는다: C1 2(나간 prompt 없을 때 삽입 · 키 없는 신호) · C4 3(취소 잔여 · 처리기 prompt 없을 때의 프레임 밖 삽입) · C6 1(배치의 다른 칸 보존) · C7 3(갱신 종류 · 하위 세션 · 출처) · C8 1(지금 길 런타임의 세션 확정 전 echo).

### gate.json

`base` = `855d326b3`. 보호 시험 5(0353 AT-02 정정 사본은 0353 `gate.json` 이 대조) · pair 7 · 핵심 자리 10 · 등록 변이 6 · 작업 2. 핵심 자리 좌표와 등록 변이 M1~M6 의 원문은 시제품(부록) 기준이다 — 구현이 줄·문구를 옮기면 검증자가 좌표·원문만 맞춘다. 기준 트리에서는 등록 변이 원문이 없어 SKIP 이다.

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'input.echo|confirmsByInsertion|onInserted|insertionMarker|pushPending|InsertionCorrelation|insertions.|earlyInsertions|kind: .model-output.|markSteerConsumed(' app/src/agent app/src/shared -g '!*.test.*' -g '!*.testfixture.*'` | 52줄 · 운반 후보 34 · 목록 33 · 제외 12 · 미분류 0 |

- 목록(시제품 좌표): `session-runtime.ts:161-226·256-304·353-356·405-424·805-818·866-876·975-979·1024-1029·1180-1186` · `acp-session-state.ts:30-35·73-78` · `turn-coordinator.ts:63-68·185-215·296-301·460-472·524-534·610-615`.
- 제외 12 — 어댑터의 echo 생산·하네스 입력 판별·이력 재생(D-003 · D-006 — 처리기가 포트 어댑터 echo 를 버린다, H5 가 지운다): `opencode/v1/channel.ts:571·581·590` · `claude/map.ts:374·732` · `claude/input-receipts.ts:78·119` · `claude/adapter.ts:1168·1324` · `claude/native-history-map.ts:178·190·200`(native 이력 읽기 — 살아 있는 확정 길이 아니다).

### 19-C. 보호 시험 실패 확인

- 기준 트리(`855d326b3` 생산 파일 + 새 시험 사본)에서: ST-01 6/7 · ST-02 2/4 · AT-01 1/1 · AT-02 1/3(새 세션·묶음 사례는 지금 어댑터 echo 로도 통과 — 삽입 없음 사례가 가른다) · AT-03 3/3 red.
- 시제품에서: ST-01 7 · ST-02 4 · AT-01 1 · AT-02 3 통과 · AT-03 은 문서 작성 뒤(구현자).
- 고친 0353 AT-02 사본: 기준 트리 4/4 · 시제품 4/4 통과(현재 코드와 호환 — 0343 선례).

### 19-D. 그 밖의 gate

- 하위 가이드: `app/AGENTS.md` §better-sqlite3 ABI — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `check-test-budgets` · `check-doc-inventory --check` · CI 는 GitHub Actions.
- 이 PC 환경 기준선: `native-cursor.test.ts`·`file-database.test.ts`·`managed-mcp.cli.integration.test.ts` 는 SQLite 네이티브 ABI 로 기준 트리에서도 실패한다 — 변경 무관.
- 사람 실기: 없음.

### 19-E. ΔV1 — verify 1 RETURN_TO_PLAN 정정 (2026-12-15)

판정: D2 채택(고침 설계자) — §11 이 ADR-021 을 고치게 하면서 그 문서의 보호 시험을 게이트에 두지 않았다. 고치라 한 문서마다 그 문서를 읽는 앞 handoff 보호 시험을 전수로 찾아 회귀 pair VP-07 에 둔다(AC9). D1 은 구현자가 고친다(VP-07 이 red 로 잡는다) · D3 은 환경(불필요).

| 고치는 문서(§11) | 검색 | 그 문서를 읽는 보호 시험(사본) |
|---|---|---|
| `docs/decisions/021-acp-prompt-submission.md` | `grep -l 021-acp-prompt-submission docs/handoff/*/tests/*.ts` | 0353 `acp-prompt-adr`(+ 이 handoff AT-03) |
| `docs/decisions/README.md` · `docs/INDEX.md` | 같은 방법 | 0343 `legacy-hook-contract` · 0345 `session-protocol-docs` · 0346 `session-publisher-adr` · 0347 `acp-agent-port-adr` · 0350 `acp-session-processor-adr` · 0351 `acp-content-adr` · 0352 `acp-config-adr` · 0353 `acp-prompt-adr` |
| `docs/arch/backend/provider-runtime.md` | 같은 방법 | 0345 · 0347 · 0348 `opencode-acp-port-docs` · 0350 · 0351 · 0352 · 0353 |
| `docs/arch/backend/runtime-ipc.md` | 같은 방법 | 0346 `session-publisher-adr` · 0353 |
| `docs/IPC_CONTRACT.md` | 같은 방법 | 0345 `session-protocol-docs` |
| `app/src/shared/ipc.ts`(`input.echo` 주석) | 같은 방법 | 0345 `session-events.contract` · `session-protocol-docs` · 정책 `product-identity` |

- 합: 앞 handoff 사본 10 + 정책 1 = 11 파일. 이 PC 실측 한 번 실행 7.8초. 검증한 head `fcb6acb4` 에서 10 통과 · 0353 `acp-prompt-adr` 1/3 red(= D1).
- 원본·`gate.json` 밖 변경 없음 — 앞 handoff 보호 시험은 고치지 않는다(사본 그대로 회귀로만 돈다).

## READY self-review

- [x] Decision Ledger 가 0353 D-001·D-002·D-004 · design S-10 을 이어받고(D-001·D-006) D-002~D-005·D-007 을 더했다.
- [x] Part I 만 읽어도 완료 상태가 보이고(§5 상태표), 핵심 동작이 AC1~AC8 과 §9~§11 에 이어진다.
- [x] AS-IS·TO-BE 가 같은 축(§9 표)이고 Delta 가 파일(§11)·AC 로 추적된다.
- [x] 수치·전칭(§8 전수) · ACP 원문 · 기존 시험 인용을 실측했다.
- [x] AC 마다 동작 기준·보호 시험·도달 경로가 있다. 확정 차례는 실제 저장 출구와 커밋을 한 줄로 기록해 본다(proxy 아님).
- [x] NEW·CHANGED 노드마다 같은 레벨 REQUIRED pair, 영향받은 앞 handoff 노드에 REGRESSION pair(VP-03·04·05·06).
- [x] 보호 시험 원본이 `tests/` 에 있고 기준 트리에서 실패함을 확인했다(§19-C). 설계 커밋에 새 사본 없음(0353 정정은 원본·사본 함께).
- [x] §10 census 미분류 0(§19-B), 핵심 자리마다 원문 인용·좁은 oracle, 규칙 칸의 분기마다 UT 입력(표 C1~C3).
- [x] 시간 분배 합 ≤ 600초(§19, 이 PC 측정)이고 `--dry-run` 이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정한 것만 적었다(§17 리스크).
- [x] producer/consumer 양쪽(§12) · 대기열 재바인딩·응답 경계 기존 소비처를 확인했다.
- [x] INDEX 후보 표의 0354 행을 이 handoff 로 승격한다. 사람 실기로 미룬 순수 로직 없음.
- [x] 게이트 명령이 `app/AGENTS.md` 와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조를 §3 갱신 메모에 적었다.
- [x] ΔV1: §11 이 고치라 한 문서마다 그 문서를 읽는 앞 handoff 보호 시험을 회귀 pair 에 두었다(VP-07 · §19-E).

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | T1: `app/src/agent/features/sessions/acp-session-state.ts`(`AcpSessionObservers.onInserted`), `app/src/agent/features/sessions/session-runtime.ts`(`InsertionCorrelation`·`insertedEvent`·`Frame.pushPending`·적체 `pending`·`insertionMarker`·보내기 대조·`routeBatch` 포트 어댑터 echo 버림·채널 회수 정리·`confirmsByInsertion`), `app/src/agent/features/chat/turn-coordinator.ts`(`CoordinatorRuntime.confirmsByInsertion`·첫 모델 출력 확정 분기·세션 확정 전 신호 `earlyInsertions` 보류/적용). 신규/갱신 UT: `session-runtime.insertion.test.ts`(표 C1 8사례), `acp-session-state.test.ts`(표 C2 5사례), `turn-coordinator.confirm.test.ts`(표 C3 5사례). T2: `app/src/agent/app/chat-turn/opencode-runtime.test.ts`(표 R 흉내 서버 `message.updated` role user 발행), `app/src/shared/ipc.ts`(`input.echo` 주석), `app/scripts/ui-thread-rules.mjs`(`ALLOWED.n.policy`), `docs/decisions/022-acp-insertion-confirm.md` 신규, `docs/decisions/021-acp-prompt-submission.md`(D4 `_meta` 표기 정리), `docs/decisions/README.md`·`docs/INDEX.md`·`docs/arch/backend/provider-runtime.md`·`docs/arch/backend/runtime-ipc.md`·`docs/IPC_CONTRACT.md` 갱신. 보호 시험 5종 원본을 `gate.json` target 위치에 바이트 그대로 복사 확인(5/5 동일). |
| 게이트 결과 | [r1.md](evidence/gate/r1.md) — **PASS** · 133s / 600s · 보호 시험 5/5 동일 · pair 7/7 통과(VP-08 31 · VP-06 20 · VP-04 138 · VP-05 183 · VP-01 4 · VP-03 14 passed / 5 skipped · VP-02 3) · 변이 39/39 red(등록 M1~M6 6 + 항 변이 33 · green 0 · SKIP 0) · 찾은 것 0. `eslint`(변경/신규 파일 0 error/0 warn) · `npm run typecheck`(node·web·test) · `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · `check-migrations-appendonly` 모두 PASS. |
| 설계 대비 차이 | 해당 없음 — 부록 diff 와 §10·§11 설계 그대로 구현했다. |
| Product/UX 파생 검토 | 새 사용자 대면 문자열·이벤트 종류 없음(`input.echo` 기존 소비 경로 유지). Part I §5 상태표의 모든 행(삽입 확정·새 세션 첫 입력·묶음·삽입 후 출력 전 실패·삽입 누락·프레임 밖 삽입·취소 잔여 버림·지금 길 어댑터)과 1:1 일치. 짝 없는 표지나 채널 회수 시 `undefined` 로 풀려 프레임이 영구 대기("아무 일도 안 일어남")로 멈추지 않으며, `teardownChannel` 시 `InsertionCorrelation` 을 새로 만들어 옛 채널의 늦은 응답이 새 채널 표지를 오염시키지 않는다. |
| 발견 | 해당 없음 — PLAN_GAP·범위 밖 결함 없음. |

- 테스트 파일 규칙: 보호 시험 사본 5(`acp-insertion-adr.test.ts` · `claude-insertion-confirm.test.ts` · `opencode-insertion-confirm.test.ts` · `turn-coordinator.insertion.test.ts` · `session-runtime.acp-insertion.test.ts`) 바이트 일치, 신규 UT 2(`session-runtime.insertion.test.ts` · `turn-coordinator.confirm.test.ts`) 및 수정 UT/IT 2(`acp-session-state.test.ts` · `opencode-runtime.test.ts`) 모두 unit 풀·호스트 격리·비동기 지연 0ms(`setTimeout(..., 0)` / deferred)로 `check-test-budgets.mjs` OK.
- CI: 원격 `ci.yml` 은 push 뒤 GitHub Actions 에서 실행(로컬 가드 5종 + `eslint` + `typecheck` + `gate.mjs` PASS).
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

## [구현자 기입] 구현 보고 (r2)

| 필드 | 내용 |
|---|---|
| 구현 보고 | verify 1 D1 대응: `docs/decisions/021-acp-prompt-submission.md` 결정 1 에서 `_meta["com.orcinus-orca/attachment"]`·`_meta["com.orcinus-orca/requirements"]` 표기를 백틱 단독 표기(`_meta` 의 `` `com.orcinus-orca/attachment` `` 키 · `` `com.orcinus-orca/requirements` `` 키)로 복원했다(불변식: 보호 시험이 요구하는 확장 키 이름은 백틱 단독 표기로 남긴다 — ADR-021 결정 3 `com.orcinus-orca/unsent` 및 ADR-022 5개 이름도 전수 확인). 코드·시험 파일 변경 없음. 보호 시험 5종 원본↔사본 5/5 동일 유지. |
| 게이트 결과 | [r2.md](evidence/gate/r2.md) — **PASS** · 136s / 600s · 보호 시험 5/5 동일 · pair 8/8 통과(VP-08 31 · VP-06 20 · VP-04 138 · VP-05 183 · VP-01 4 · VP-03 14 passed / 5 skipped · VP-02 3 · ΔV1 신규 회귀 **VP-07 77 passed**) · 변이 39/39 red(등록 6 + 회귀 33 · green 0 · SKIP 0) · 찾은 것 0. `check-doc-inventory --check` · `check-product-naming` PASS. |
| 설계 대비 차이 | 해당 없음 — ΔV1 설계·D1 대응 방향 그대로 반영했다. |
| Product/UX 파생 검토 | 해당 없음 — 문서 표기 수정만 있어 사용자 대면 동작·문자열 변화 없음. |
| 발견 | 해당 없음 — D1 닫힘, PLAN_GAP 없음. |

- 테스트 파일 규칙: 이번 턴(r2)에 추가·수정한 테스트 파일 없음(r1 상태 그대로).
- CI: 원격 `ci.yml` 은 push 뒤 GitHub Actions 에서 실행(r1 실패 지점인 `scripts/policy/acp-prompt-adr.test.ts` 는 VP-07 77/77 통과로 닫힘).
- 대상 커밋: `(r2 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | 구현이 ADR-021 결정 1 표기를 다듬으며 0353 AT-03 이름 `` `com.orcinus-orca/attachment` `` 를 지웠다 — head CI red | verify 1 · CI run 49406368665 | 고침(구현자) | CLOSED — r2 `79eb2b74` · verify 2 |
| D2 | 0353 AT-03(`scripts/policy/acp-prompt-adr.test.ts`)이 REGRESSION pair 에 없다 — §11 이 ADR-021 을 고치게 하면서 그 보호 시험을 잠그지 않았다 | verify 1 · `gate.json` VP-02·VP-03 | 고침(설계자) — Delta V | CLOSED — ΔV1 `981fb71d` VP-07 · verify 2 |

---

## 부록 — 목록 A diff(기준 `855d326b3`)

```diff
diff --git a/app/src/agent/features/chat/turn-coordinator.ts b/app/src/agent/features/chat/turn-coordinator.ts
index 192bd4b58..fe955233a 100644
--- a/app/src/agent/features/chat/turn-coordinator.ts
+++ b/app/src/agent/features/chat/turn-coordinator.ts
@@ -62,6 +62,9 @@ export function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
 // `interrupt` 는 ManagedRuntime 과 같은 이유로 좁힌다(0151) — 런타임 거버넌스의 중단은 "턴 중단
 // 표시" 이고, SDK 영수증(still_queued)은 captureInterruptReceipt 위임으로 별도 전달된다.
 export interface CoordinatorRuntime extends GovernedLiveTurn {
+  // 사용자 메시지를 하네스 삽입으로 확정하는 런타임(0354 · ADR-022) — 확정 신호(`input.echo`)는 처리기의 삽입
+  // 표지이고 첫 모델 출력으로는 확정하지 않는다. 없으면 지금 확정(어댑터 echo · 첫 모델 출력)이다.
+  readonly confirmsByInsertion?: boolean
   confirmRuntimeToolSession?(sessionId: string): void
   send(req: TurnRequest): AsyncIterable<NormalizedEvent>
   // listen 턴(0136) — 입력을 push 하지 않고 살아있는 채널의 프레임만 열어 CLI 가 스스로 여는
@@ -292,6 +295,9 @@ export class TurnCoordinator<W = unknown> {
       ...(request.promptUuid !== undefined ? [request.promptUuid] : [])
     ]
     let turnOpenConsumed = turnOpenUuids.length === 0
+    // 삽입 확정(0354) — 세션 id 를 알기 전(새 세션의 첫 입력)에 온 확정 신호는 세션 확정 뒤에 적용한다.
+    const byInsertion = runtime.confirmsByInsertion === true
+    const earlyInsertions: Extract<NormalizedEvent, { type: 'input.echo' }>[] = []
 
     const inputs = new ResponseInputs(policy.pushesInput ? request.promptUuid : undefined)
     let publishedFailure = false
@@ -460,7 +466,8 @@ export class TurnCoordinator<W = unknown> {
                 // input.echo 는 renderer 미전달이라 sendChatEvent 의 wire 기록(ipc.wire.event)에 안
                 // 잡힌다 — echo↔어시스턴트 스트림 순서 실측(0068 AC7)을 위해 여기서 직접 남긴다.
                 wireLog('input.echo', { uuid: ev.uuid, text: ev.text.slice(0, 80) })
-                this.markSteerConsumed(turn, ev)
+                if (byInsertion && !turn.dbSessionId) earlyInsertions.push(ev)
+                else this.markSteerConsumed(turn, ev)
                 continue
               }
               // tool.call.retracted — main 내부 철회 신호(0239 EP-03 ④, renderer 미전달·미영속).
@@ -517,10 +524,12 @@ export class TurnCoordinator<W = unknown> {
                 isModelOutputEvent(ev) &&
                 !('parentToolRunId' in ev && ev.parentToolRunId)
               ) {
-                this.deps.pendingMessages?.confirm(turn.dbSessionId, {
-                  kind: 'model-output',
-                  uuids: turnOpenUuids
-                })
+                // 삽입 확정 런타임은 첫 모델 출력으로 확정하지 않는다(0354) — 응답 경계 판정만 남는다.
+                if (!byInsertion)
+                  this.deps.pendingMessages?.confirm(turn.dbSessionId, {
+                    kind: 'model-output',
+                    uuids: turnOpenUuids
+                  })
                 turnOpenConsumed = true
               }
               // echo 배치 종료 지점 — 소비 확정분을 이 이벤트의 persist *전에* flush 해 DB 정렬
@@ -601,6 +610,8 @@ export class TurnCoordinator<W = unknown> {
                 // 턴-국소 훅 (0211) — promote 와 같은 자리다. 여기가 세션 id 를 처음 아는
                 // 지점이고, 무엇을 할지는 이 훅을 심은 컴포지션 루트가 안다.
                 turn.onSessionConfirmed?.(ev.sessionId)
+                // 세션 확정 전에 온 삽입 확정(0354) — 다음 이벤트의 커밋에서 사용자 메시지가 된다.
+                for (const early of earlyInsertions.splice(0)) this.markSteerConsumed(turn, early)
               }
               // AskUserQuestion tool 호출 도착 → id 페어링 큐 적재 + 답변 매칭 시도(answers 는 SDK
               // 가 스트림으로 안 돌려주므로 합성). tool_use id 가 답변보다 먼저 올 수도 있다.
diff --git a/app/src/agent/features/sessions/acp-session-state.ts b/app/src/agent/features/sessions/acp-session-state.ts
index 424a356d5..3e12b76c9 100644
--- a/app/src/agent/features/sessions/acp-session-state.ts
+++ b/app/src/agent/features/sessions/acp-session-state.ts
@@ -5,7 +5,7 @@
 
 import type { OoAcpExtensionNotification } from '../../adapters/common/acp-extensions'
 import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
-import type { AcpClientPort } from '../../adapters/common/acp-port'
+import { ACP_ORIGIN_META, type AcpClientPort } from '../../adapters/common/acp-port'
 
 /** `unknown` 은 아직 어느 어댑터도 내지 않는다(H3b) — idle 이 아니므로 응답 중으로 본다. */
 export type AcpForeground = 'idle' | 'running' | 'requires_action' | 'unknown'
@@ -25,7 +25,18 @@ export interface AcpSessionState extends AcpClientPort {
   reset(): void
 }
 
-export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
+/**
+ * 채널 세션의 삽입 관찰(0354 · ADR-022) — 출처 `_meta` 가 없는 `user_message`(처리기가 보낸 prompt 의 삽입)를 받은
+ * 그 자리에서 부른다. 하위 세션과 하네스 입력(출처 `_meta`, D-004 — 지금 길)은 부르지 않는다.
+ */
+export interface AcpSessionObservers {
+  onInserted?(sessionId: string, messageId: string): void
+}
+
+export function createAcpSessionState(
+  inner: AcpClientPort,
+  observers: AcpSessionObservers = {}
+): AcpSessionState {
   let foreground: AcpForeground = 'idle'
   let endedSegments = 0
   const children = new Set<string>()
@@ -59,6 +70,12 @@ export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
     update(notification: AcpUpdateSessionNotification) {
       const update = notification.update
       if (update.sessionUpdate === 'subagent_update') children.add(update.sessionId)
+      if (
+        update.sessionUpdate === 'user_message' &&
+        !children.has(notification.sessionId) &&
+        update._meta?.[ACP_ORIGIN_META] === undefined
+      )
+        observers.onInserted?.(notification.sessionId, update.messageId)
       if (update.sessionUpdate === 'state_update' && !children.has(notification.sessionId)) {
         if (update.state === 'idle' && foreground !== 'idle') endedSegments += 1
         foreground = update.state
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index 913f92a0d..bb112a13c 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -155,6 +155,75 @@ function isBackgroundScoped(ev: NormalizedEvent): boolean {
   return (ev as { parentToolRunId?: string }).parentToolRunId !== undefined
 }
 
+// 처리기가 보낸 prompt 와 하네스 삽입의 대조(0354 · ADR-022) — 채널마다 하나다. ACP 표준대로 messageId 는 prompt
+// 응답으로만 안다: 삽입(`user_message`)이 응답보다 먼저 오면 그 표지는 응답을 기다리고, 처리기 prompt 가 모두 끝났는데도
+// 짝이 없으면 아무것도 내지 않는다(처리기 prompt 의 삽입이 아니다).
+class InsertionCorrelation {
+  private outstanding = 0
+  private readonly responded = new Map<string, OutgoingPrompt>()
+  private readonly awaiting = new Map<
+    string,
+    { sessionId: string; resolve(event: NormalizedEvent | undefined): void }
+  >()
+
+  sent(): void {
+    this.outstanding += 1
+  }
+
+  respond(messageId: string, prompt: OutgoingPrompt): void {
+    const waiting = this.awaiting.get(messageId)
+    if (!waiting) {
+      this.responded.set(messageId, prompt)
+      return
+    }
+    this.awaiting.delete(messageId)
+    waiting.resolve(insertedEvent(waiting.sessionId, messageId, prompt))
+  }
+
+  settled(): void {
+    this.outstanding = Math.max(0, this.outstanding - 1)
+    if (this.outstanding === 0) this.release()
+  }
+
+  // 채널 세션의 삽입 — 처리기 prompt 의 것일 수 있으면 표지(promise), 아니면 undefined.
+  inserted(sessionId: string, messageId: string): Promise<NormalizedEvent | undefined> | undefined {
+    const prompt = this.responded.get(messageId)
+    if (prompt) {
+      this.responded.delete(messageId)
+      return Promise.resolve(insertedEvent(sessionId, messageId, prompt))
+    }
+    if (this.outstanding === 0) return undefined
+    return new Promise((resolve) => this.awaiting.set(messageId, { sessionId, resolve }))
+  }
+
+  // 채널이 내려간다 — 기다리던 표지는 아무것도 내지 않는다.
+  reset(): void {
+    this.outstanding = 0
+    this.responded.clear()
+    this.release()
+  }
+
+  private release(): void {
+    for (const waiting of this.awaiting.values()) waiting.resolve(undefined)
+    this.awaiting.clear()
+  }
+}
+
+// 확정 신호(0354) — 지금 확정 신호와 같은 모양이다(uuid = 대기 배치 키 · nativeMessageId = 삽입 messageId).
+function insertedEvent(
+  sessionId: string,
+  messageId: string,
+  prompt: OutgoingPrompt
+): NormalizedEvent {
+  return {
+    type: 'input.echo',
+    sessionId,
+    text: prompt.input.text,
+    nativeMessageId: messageId,
+    ...(prompt.key !== undefined ? { uuid: prompt.key } : {})
+  }
+}
+
 // 넘기지 않은 prompt 의 거부(0353) — 프레임 소비자(runAttempt)가 다음 길을 고른다. `rejection` 은 포트 오류다.
 class PromptUnsent extends Error {
   constructor(
@@ -174,15 +243,27 @@ interface OutgoingPrompt {
 
 // 턴 프레임 — 채널 pump 가 밀어넣고(consumer 는 TurnCoordinator) terminal 에서 닫히는 이벤트 큐.
 // streaming-input 과 같은 wake 패턴. fail 은 채널 스트림 예외를 프레임 소비자에게 전파한다.
+// 프레임 항목 — 이벤트 또는 삽입 표지(0354). 표지는 prompt 응답으로 배치를 찾을 때까지 그 뒤 항목을 붙든다.
+type FrameEntry = NormalizedEvent | { pending: Promise<NormalizedEvent | undefined> }
+
 class Frame {
-  private readonly queue: NormalizedEvent[] = []
+  private readonly queue: FrameEntry[] = []
   private done = false
   private error: unknown = null
   private wake: (() => void) | null = null
 
   push(ev: NormalizedEvent): void {
+    this.enqueue(ev)
+  }
+
+  // 삽입 표지(0354) — 풀리면 확정 신호(`input.echo`)이고, 처리기 prompt 가 아니면 아무것도 내지 않는다.
+  pushPending(pending: Promise<NormalizedEvent | undefined>): void {
+    this.enqueue({ pending })
+  }
+
+  private enqueue(entry: FrameEntry): void {
     if (this.done) return
-    this.queue.push(ev)
+    this.queue.push(entry)
     this.wake?.()
     this.wake = null
   }
@@ -199,7 +280,8 @@ class Frame {
   // error 버블" 하나뿐이다(보고 ①). 취소 후 push 는 `done` 가드가 이미 막는다.
   cancel(): void {
     for (let index = this.queue.length - 1; index >= 0; index -= 1) {
-      if (this.queue[index].type === 'error') this.queue.splice(index, 1)
+      const entry = this.queue[index]
+      if ('type' in entry && entry.type === 'error') this.queue.splice(index, 1)
     }
     this.end()
   }
@@ -212,7 +294,13 @@ class Frame {
   async *iterate(): AsyncIterable<NormalizedEvent> {
     while (true) {
       while (this.queue.length > 0) {
-        yield this.queue.shift()!
+        const entry = this.queue.shift()!
+        if ('pending' in entry) {
+          const ev = await entry.pending
+          if (ev) yield ev
+          continue
+        }
+        yield entry
       }
       if (this.done) {
         if (this.error != null) throw this.error
@@ -257,7 +345,14 @@ export class SessionRuntime implements ManagedRuntime {
   // 중 send 가 오면 이벤트 소속을 구분할 수 없으므로 채널을 teardown 하고 respawn 한다(안전 열화).
   private draining = false
   // 프레임 밖 적체 — 배치마다 그 배치에서 구간이 끝났는지(포트 idle)를 함께 둔다(0350).
-  private unframed: { batch: ProviderMessageBatch; ended: boolean }[] = []
+  // 삽입 표지(0354)는 그 자리의 배치 앞에 선다 — 프레임이 없을 때도 적체에 함께 둔다.
+  private unframed: {
+    batch: ProviderMessageBatch
+    ended: boolean
+    pending?: Promise<NormalizedEvent | undefined>[]
+  }[] = []
+  // 처리기 prompt 와 삽입의 대조(0354) — 채널마다 새로 둔다.
+  private insertions = new InsertionCorrelation()
   private schedules: readonly SessionSchedule[] = []
   private pendingWakeup = false
   private scheduleSessionId: string | null = null
@@ -311,13 +406,21 @@ export class SessionRuntime implements ManagedRuntime {
     // 채널의 ACP client(0347). 기본은 그림자 기록기 — H4 가 세션 처리기로 바꾼다.
     private readonly acpClient: AcpClientPort = createAcpShadow(adapter.id)
   ) {
-    this.acpState = createAcpSessionState(acpClient)
+    this.acpState = createAcpSessionState(acpClient, {
+      onInserted: (sessionId, messageId) => this.insertionMarker(sessionId, messageId)
+    })
   }
   // Persistent 정책 핸들만 idle 보존·cross-turn 재사용 대상(Supervisor.releaseRuntime 판정).
   get reusable(): boolean {
     return this.closePolicy === 'persistent'
   }
 
+  // 사용자 메시지를 하네스 삽입으로 확정한다(0354 · ADR-022) — 포트 prompt 어댑터. 턴 조정자는 첫 모델 출력으로
+  // 확정하지 않는다. 지금 길 어댑터(mock·시험 흉내)는 지금 확정(어댑터 echo · 첫 모델 출력) — H5 가 지운다.
+  get confirmsByInsertion(): boolean {
+    return this.adapter.acpPrompt === true
+  }
+
   // 채널(장수명 query) 생존 여부 — chat-turn 이 carryover(채널 사망 시에만) 판정에 읽는다.
   get channelAlive(): boolean {
     return this.pumpRunning && this.live != null
@@ -701,10 +804,17 @@ export class SessionRuntime implements ManagedRuntime {
       // 판정과 보내기 사이에 await 가 없다 — 보낸 뒤 바로 전달됨으로 바꾼다.
       if (req.canSubmitInitial && !req.canSubmitInitial())
         throw new Error(`submission_stale:before-${stage === 'initial' ? 'spawn' : stage}`)
-      for (const prompt of prompts)
+      const insertions = this.insertions
+      for (const prompt of prompts) {
+        insertions.sent()
         port
           .prompt(acpPromptRequest(req.sessionId ?? '', prompt.input, prompt.key))
-          .catch((error: unknown) => this.promptRejected(error, req, frame, sent))
+          .then(
+            (response) => insertions.respond(response.messageId, prompt),
+            (error: unknown) => this.promptRejected(error, req, frame, sent)
+          )
+          .finally(() => insertions.settled())
+      }
       if (req.commitInitialSubmission && !req.commitInitialSubmission()) {
         this.teardownChannel()
         throw new Error(`submission_stale:${stage}`)
@@ -753,6 +863,17 @@ export class SessionRuntime implements ManagedRuntime {
     frame.fail(new PromptUnsent(unsent, error as AcpPortError))
   }
 
+  // 채널 세션의 삽입(0354) — 그 자리에 표지를 세운다(같은 하네스 신호의 배치보다 앞). 취소한 응답을 버리는 동안의
+  // 삽입은 지금처럼 버린다(미확정 예약의 지금 길).
+  private insertionMarker(sessionId: string, messageId: string): void {
+    const pending = this.insertions.inserted(sessionId, messageId)
+    if (!pending || this.draining) return
+    if (this.frame) this.frame.pushPending(pending)
+    else
+      this.unframed.push({ batch: { sequence: -1, events: [] }, ended: false, pending: [pending] })
+    this.notifyChannelActivity()
+  }
+
   private abandonFrame(frame: Frame): void {
     if (this.frame === frame) this.frame = null
     frame.end()
@@ -853,7 +974,8 @@ export class SessionRuntime implements ManagedRuntime {
     if (claimUnframed) {
       const backlog = this.unframed.splice(0)
       for (let index = 0; index < backlog.length; index += 1) {
-        const { batch, ended } = backlog[index]
+        const { batch, ended, pending } = backlog[index]
+        for (const marker of pending ?? []) frame.pushPending(marker)
         for (const ev of batch.events) frame.push(ev)
         if (ended) {
           // 이미 terminal까지 적체된 자동 턴은 여기서 닫는다. 뒤쪽 배치는 다음 listen의 소유라
@@ -898,8 +1020,12 @@ export class SessionRuntime implements ManagedRuntime {
     return idleTransition || (this.acpState.foreground === 'idle' && batch.events.some(isTerminal))
   }
 
-  private routeBatch(channelToken: number, batch: ProviderMessageBatch): void {
+  private routeBatch(channelToken: number, routed: ProviderMessageBatch): void {
     if (this.channelTokenValue !== channelToken) return
+    // 포트 prompt 어댑터의 echo 는 확정 신호가 아니다(0354) — 확정은 삽입 표지가 낸다.
+    const batch = this.adapter.acpPrompt
+      ? { ...routed, events: routed.events.filter((event) => event.type !== 'input.echo') }
+      : routed
     this.routeProviderEvents(batch)
     const ended = this.segmentEnded(batch)
     if (batch.events.length === 0 && !ended) return
@@ -1055,6 +1181,8 @@ export class SessionRuntime implements ManagedRuntime {
     this.channelController.abort()
     this.channelController = new AbortController()
     this.acpState.reset()
+    this.insertions.reset()
+    this.insertions = new InsertionCorrelation()
     this.runtimeToolContext?.close()
     this.runtimeToolContext = null
     try {
```

# Plan — 0347-acp-agent-port

> 재설계 시리즈 H3 의 첫 조각. 공통 포트 계약·ACP 수명 기계를 두고, Claude 채널이 ACP v2 agent 로서 입력(`prompt`·`cancel`)을
> 받고 하네스 신호로 삽입(`user_message`)과 foreground 상태(`state_update`)를 client 에 보고한다. 아직 판정에는 쓰지 않는다 —
> 세션 런타임은 그림자 기록기만 싣고 창·데이터 호스트 출력은 그대로다. OpenCode 채널은 0348(H3 둘째 조각), 내용 갱신은 H3b 다.
> 맥락: [ACP v2 재설계 기획안](../0345-acp-session-contracts/acp-v2-redesign.md) §7·§11·§12 · [ADR-015](../../decisions/015-acp-v2-session-protocol.md) · [ADR-016](../../decisions/016-session-publisher.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0347-acp-agent-port` |
| 작성자 | Claude Code |
| 일자 | 2026-12-11 |
| 매핑 | 재설계 시리즈 H3 — 보드 `## 새 handoff 후보` H3 행 승격. OpenCode 채널은 0348, 내용 갱신은 H3b 로 나눈다(D-001) |
| 상태 | READY — V1 + ΔV1([§19-D](#19-d-δv1--구현-r1-plan_gap-정정)) + ΔV2([§19-E](#19-e-δv2--구현-r11-plan_gap-정정), 구현 r1.1 PLAN_GAP 정정 · 2026-12-11) |
| V mode | `Baseline V` — 포트·수명 기계는 새 계약이다. 기존 어댑터·런타임 동작은 INHERITED 노드의 REGRESSION pair 로 둔다 |
| 기준 V | `none` |
| 이번 V revision | `ΔV2` — 구현 r1.1 동치 후보 5건 판정: 동치 3건 등록 · 1건 코드 삭제 · 1건 반박(D-020 — uuid 없는 하네스 입력도 새 id 로 보고). 앞선 `ΔV1` — ST-01 settle · AT-01 도구 호출 붙잡기 · 목록 B 중복 검사 삭제 · C1 줄 범위 · D-017 |
| 유효 V | `V1 + ΔV1 + ΔV2` — ΔV2: 하네스 입력 삽입은 uuid 가 없어도 보고(D-020) · C6 동치 3건 등록 · 관측·타입 모두 불필요한 항 하나 삭제(D-021) |
| gate | `gate.json` · 보호 시험 `tests/` 5파일 · 시간 예산 600초 — 이 PC 실측 기준 약 550초(§19) |
| gate (ΔV1) | r1 의 T1 초과(485s)는 응답을 영영 두는 변이 6개가 시험 시간 초과까지 기다린 것이다(합 425s, 나머지 67개는 개당 0.8s). ΔV1 뒤 T1 은 변이 70 — 이 PC 약 314s · r1 실행 PC 약 60s(§19-D) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 세션 처리기는 턴 프레임의 끝 이벤트로 구간을 자르고 출력의 주인을 추측한다(`app/src/agent/features/sessions/session-runtime.ts:135-137` · `:707-750`). 하네스는 삽입·상태 신호를 이미 주지만(§8 표 M) 어댑터가 ACP v2 값으로 보고하지 않아 H4 가 쓸 포트가 없다.
- 완료 후 달라지는 것: Claude 채널이 `LiveTurn.acp`(prompt·cancel)를 갖고, `TurnRequest.acpClient` 로 `user_message`·`state_update` 를 ACP v2 규칙대로 낸다. 세션 런타임은 그 갱신을 기록만 한다. 같은 계약·수명 기계를 0348 이 OpenCode 에 붙인다.
- 성공 한 문장: 실제 Claude CLI 에서 Orcinus orca 입력마다 `user_message` 가 그 응답의 첫 본문보다 먼저 한 번 오고, foreground 구간마다 `running` → `idle`(맞는 끝 이유)이 한 번 오며, 화면은 지금과 같다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | H3 = 어댑터가 하네스 입출력 양방향을 포트로 맡는다. 하네스 신호 ↔ ACP 값 대응 · 확장 이름 · 포트 메서드 묶음을 정하고 §12 실측을 한다. 아직 판정에는 쓰지 않는다(동작 보존) | 재설계 합의 2026-12-11 · 기획안 §11 · 0345 D-002·D-014 |
| 명시 요구 | "346 pass 완료. 다음 핸드오프 계획을 작성하라" | 라이브 세션 2026-12-11 |
| 명시 요구 | 표기 "Orcinus orca"·`oo` · 작업 합의 뒤 편집 | 0345 D-004 · 사용자 메모리 |
| 추론 의도 | H4(세션 처리기)는 포트의 prompt·cancel 과 삽입·상태 보고만 있으면 시작할 수 있다. 내용 갱신의 ACP 값은 H5(창 어휘 전환)가 쓴다 — 추론 | 기획안 §11 H4·H5 행 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | H3 을 셋으로 나눈다. 0347 = 공통 포트 계약 · 수명 기계 · Claude 채널(대응·배선·prompt·cancel·실측) · 런타임 그림자 기록기 · ADR-017. 0348 = OpenCode 채널(같은 계약, D-009 대응 · 실측 AT). H3b = 내용 갱신(메시지·생각·도구 호출·하위 에이전트·터미널·사용량·압축·설정 옵션·승인 요청 값)과 `state_update.background`·`unknown` | 한 handoff 에 두 하네스를 담으면 이 PC 게이트가 963초다(시제품 실측, 변이 1개 약 4.5초 · §19). 하네스로 나누면 각 조각이 프로덕션 경로를 갖는다. H4 는 포트와 삽입·상태 보고만 쓴다 | 설계 | ACTIVE | — |
| D-002 | 어댑터 = ACP v2 agent · 세션 처리기 = client · ACP 는 에이전트 포트에서만 · 표기 | — | 0345 D-002·D-003·D-004 | ACTIVE | — |
| D-003 | 포트 메서드 묶음: agent 쪽 `prompt`·`cancel`(`LiveTurn.acp`), client 쪽 `update`(`TurnRequest.acpClient`). `session/request_permission`·`session/set_config_option` 은 H3b 가 더한다 | 0345 D-014 가 묶음을 H3 에 맡겼다. 승인·설정 값은 내용 갱신과 함께 정한다 | 설계 | ACTIVE | — |
| D-004 | 그림자 단계: 세션 처리기는 ACP 갱신을 판정에 쓰지 않는다. `SessionRuntime` 이 기본 client 로 그림자 기록기(`acp.update` info 로그 — 종류·상태·끝 이유·messageId·출처 종류, 본문 없음)를 싣는다. 기존 `NormalizedEvent` 출력·`pushTurn`·`interrupt` 동작은 그대로다 | "아직 판정에는 쓰지 않는다" · 실사용에서 신호를 관측할 자리 | 사용자 합의 · 설계 | ACTIVE | — |
| D-005 | 확장 이름: 하네스가 스스로 넣은 입력의 `user_message._meta["com.orcinus-orca/origin"]` = `ReceivedMessageOrigin`. Orcinus orca 가 넘긴 입력에는 싣지 않는다 | 0345 D-015 규칙 안 · 출처는 기존 `input.received.origin` 과 같은 값 | 설계 | ACTIVE | — |
| D-006 | 수명 규칙(ACP v2 prompt lifecycle): messageId 마다 `user_message` 한 번, 그 뒤 prompt 응답. foreground 는 idle → running → requires_action → running → idle, 같은 상태는 다시 내지 않는다. idle 은 running·requires_action 에서만. 세션 id 전 갱신은 모았다가 정할 때 보낸다. 닫기는 진행 중이면 idle(cancelled), 삽입을 기다리던 prompt 는 -32800 | ACP v2 prompt-lifecycle(2026-12-11) 원문 — §8 표 S | 설계 | ACTIVE | — |
| D-007 | cancel 요청 뒤 그 구간의 끝은 하네스가 오류로 끝내도 `cancelled` 이고 오류 객체를 싣지 않는다. idle 에서 온 cancel 은 흔적이 없다. 하네스가 중단으로 끝낸 구간(Claude `terminal_reason` aborted* · OpenCode `MessageAbortedError`)도 cancelled 다 | ACP: "abort 로 난 오류를 cancelled 로 보고한다" | 설계 | ACTIVE | — |
| D-008 | Claude 대응: 넘긴 uuid 가 main 프레임(init·status·stream_event·assistant·result·replay 사용자 메시지)의 목록에 처음 보일 때 삽입. running = UserPromptSubmit hook · main stream_event·assistant · 상태 있는 system/status. 끝 = main result(§10 표 C-끝). 하네스 입력은 `ClaudeInputReceipts` 가 확정한 `input.received` 를 출처와 함께 삽입. 하위 에이전트 프레임은 보지 않는다. 세션 id = main init 의 `session_id`(라우팅 뒤) | 실측 §8 표 M(S1~S6) | 설계 | ACTIVE | — |
| D-009 | OpenCode 대응(0348 이 구현, ADR-017 에 기록): 넘긴 messageID 의 사용자 메시지 저장(`message.updated` role user)이 삽입. running = root `session.status` busy·retry. 끝 = root idle(`session.status` idle · `session.idle`), 이유는 구간 마지막 어시스턴트 메시지(§10 표 O-끝). 하네스 입력은 `OpenCodeNativeInputs` 의 `input.received`. 하위 세션은 보지 않는다 | 실측 §8 표 M(O1~O4) — promptAsync 204 는 접수다 | 설계 | ACTIVE | — |
| D-010 | `prompt`: text 블록만 받는다(그 밖은 -32602, 첨부·요구 앵커는 H4). messageId 는 어댑터가 정한다(Claude `randomUUID` · OpenCode `createOpenCodeMessageId`). 같은 `idempotencyKey` 는 같은 응답을 받고 하네스에 두 번 넘기지 않으며, 거부되면 키를 비운다. 받는 즉시 하네스에 넘긴다 — 보류·조향 정책은 H4 사용자 결정이다 | ACP: messageId 는 agent 가 정하고 키는 응답에 싣지 않는다. 두 하네스 모두 실행 중 입력을 접는다(실측) | 설계 | ACTIVE | — |
| D-011 | `cancel`: 진행 중 foreground 를 멈춘다(Claude `interrupt` · OpenCode `session.abort`). 하네스가 이미 받은 미삽입 입력은 철회하지 않는다 — 하네스가 삽입하면 messageId 로 응답한다. -32800 은 채널이 닫혀 삽입될 수 없을 때만 | 공개 SDK 에 큐 철회가 없다(`cancel_async_message`·`cancel_queued` 는 내부 제어 요청, `sdk.d.ts` 5272·4339). ACP "미삽입 prompt 는 -32800" 과 다른 경계 — ADR-017 에 적는다 | 설계 | ACTIVE | — |
| D-012 | requires_action = main 승인이 사용자 응답을 기다리는 동안이다(Claude canUseTool 의 main 요청이 `requestApproval` 을 기다리는 동안 · OpenCode root 세션의 `permission.asked`·`question.asked` 가 사용자에게 간 동안). 자동 승인·제외 도구 거부·하위 에이전트 승인은 상태를 바꾸지 않는다. 대기 중 running 신호는 무시한다 | ACP: "foreground 가 사용자 행동 없이 나아갈 수 없을 때". CLI 기본 하위 에이전트는 백그라운드다(0143) | 설계 | ACTIVE | — |
| D-013 | 오류 코드: -32800 요청 취소(닫힘) · -32602 잘못된 인자(text 밖) · -32603 내부 오류(하네스 실패 끝 · 넘기지 못함) | JSON-RPC 표준 코드 · ACP 의 취소 코드 | 설계 | ACTIVE | — |
| D-014 | 결정 근거는 새 ADR-017. 현재 상태 문서는 `docs/arch/backend/provider-runtime.md`·용어집 `에이전트 포트` 행·ADR 목록·docs 라우팅. 실제 CLI·정책 시험은 `ALLOWED.n` 에 등록한다 | ADR 은 고쳐 쓰지 않는다 · 규칙 (n) | `docs/AGENTS.md` · `app/scripts/ui-thread-rules.mjs` | ACTIVE | — |
| D-015 | 보호 시험 사본 경로는 다른 handoff `gate.json` 대상과 겹치지 않는다. Claude 실측 AT 는 잠금 판 번들 CLI(SDK 0.3.337 · CLI 2.1.337 — `npm ci`)로 돌고, 권한 모드를 넘기지 않는다 | 0346 r1 의 사본 충돌 · root 컨테이너 CLI 의 bypass 플래그 거부(0342) | 설계 | ACTIVE | — |
| D-017 | 핵심 자리 oracle 시험은 prompt 응답(promise)을 직접 await 하지 않는다 — `settle`(마이크로태스크를 다 돈 뒤 상태)로 resolved·rejected·pending 을 바로 판정한다. 수명 기계·포트는 신호를 넣는 순간 응답을 풀거나 거부하므로 그 뒤 pending 은 결함이다 | r1: 응답을 영영 두는 변이 6개가 시험 시간 초과(60·120s)까지 기다려 T1 이 425s 늘었다(`evidence/gate/r1.json`) | ΔV1 · 구현 r1 PLAN_GAP | ACTIVE | — |
| D-018 | AT-01 실행 중 입력 장면은 가짜 모델이 도구 호출 블록을 입력을 넘긴 뒤(200ms·배율)까지 붙잡는다 — 접힘 자리(도구 라운드 사이)를 시험이 정한다 | r1: 빠른 PC 에서 도구 라운드가 입력보다 먼저 끝나 다음 턴이 됐다(지연 150·300·400ms 에서 통과 — 구현 무관). 접힘 자체는 실측 S3 의 하네스 동작이다 | ΔV1 · 구현 r1 PLAN_GAP | ACTIVE | — |
| D-019 | 목록 B 의 중복 검사 둘을 지운다 — `bind` 의 `closed ||` · `close` 의 `if (closed) return`. 동치로 등록하지 않는다 | 닫힌 뒤 `bind` 는 모은 갱신이 비어 있어(닫기가 비움) 보낼 것이 없고, 두 번째 `close` 는 idle 이라 아무것도 내지 않는다 — 관측 차이 없는 코드는 지운다 | ΔV1 · 구현 r1 동치 후보 | ACTIVE | — |
| D-020 | 하네스 입력(`input.received`)은 uuid 가 없어도 삽입으로 보고한다 — 어댑터가 새 id(`randomUUID`)를 messageId 로 쓴다. D-008 의 "확정된 `input.received` 를 출처와 함께 삽입"을 지킨다 | r1.1 생존 변이 `1121-and4` 는 동치가 아니다: 출처 있는 wire 합성 사용자 메시지는 uuid 가 있을 때만 그 값을 싣고(`map.ts:714-731`), SDK 의 사용자 메시지 uuid 는 선택 필드다. 영수증 대조도 `input.received` 의 uuid 를 채우지 않는다(`input-receipts.ts:130`). 목록 E 의 `&& event.uuid` 는 그 입력을 ACP 에서 조용히 빠뜨린다 | ΔV2 · 구현 r1.1 동치 후보 반박 | ACTIVE | — |
| D-021 | 핵심 자리의 생존 변이 중 타입 좁히기에만 쓰이는 항은 동치로 등록하고, 관측·타입 모두에 쓰이지 않는 항은 코드에서 지운다(D-019 와 같은 원칙) — 동치 3건(`624-nullish2` · `1010-or1` · `1265-ternary1`) 등록 · `1011` 의 `&& msg.session_id` 삭제 | 지우면 typecheck 가 깨지는 항은 코드에 남아야 한다. `bind('')` 는 수명 기계가 무시하고 `routeSessionId('')` 가 돌려주는 세션 id 는 이미 정해진 값이다 | ΔV2 · 구현 r1.1 동치 후보 | ACTIVE | — |
| D-016 | H3b 권장안: 하위 에이전트 = ACP 하위 세션(`subagent_update` + 도구 내용 `session`), AskUserQuestion = `elicitation/create`, 계획 검토 = `session/request_permission`(도구 종류 `switch_mode`) | ACP v2 원값을 고치지 않는다(0345 D-006). 확정은 H3b 설계에서 | 설계 | ACTIVE | — |

### 갱신 메모

- 이번 턴에 새로 추가된 결정: D-001~D-016 전부(Baseline). ΔV1: D-017~D-019(구현 r1 PLAN_GAP). ΔV2: D-020·D-021(구현 r1.1 동치 후보 5건 판정).
- 변경된 결정: 없음. 0345 D-014 가 H3 에 맡긴 묶음·대응·이름을 D-003·D-005·D-008·D-009 로 정했다.
- 유지되는 앞선 결정: 0345 D-001~D-016 · 0346 D-001~D-014.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-006·D-007 ↔ AC5 · D-008 ↔ AC1·AC2·AC3·AC6 · D-010 ↔ AC1·AC3 · D-011 ↔ AC3 · D-012 ↔ AC2·AC6 · D-004 ↔ AC7·AC8 · D-005 ↔ AC5·AC6 · D-013 ↔ AC3·AC5 · D-014 ↔ AC4 · D-015 ↔ §19 · D-009 ↔ ADR-017(0348 구현) · D-001·D-003·D-016 ↔ §6 비범위.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 오귀속의 원인은 삽입 신호 없이 프레임으로 주인을 추측하는 것이다. 포트가 삽입 id 를 주면 H4 가 추측을 지운다 | 기획안 §2·§8 · `session-runtime.ts:707-750` |
| 이미 충족하는가 | 아니다 — `input.echo` 는 Claude 의 assistant·stream_event·result 프레임만 보고(`input-receipts.ts:61-86`, 접힌 입력은 result 에서야 안다 — 실측 S3), OpenCode 는 promptAsync 접수 시점이다(`channel.ts:415-433`) | §8 표 M |
| 더 작은 해법 | 채택 — 하네스로 나누고(0348) 내용 갱신을 H3b 로 미룬다(D-001). prompt 는 기존 입력 경로(`admitInput`·`pushInput`)를 같이 쓴다 | §19 · §11 |
| 선행 자료 대조 | 기획안 §7 앵커 9곳을 현재 코드에서 다시 찾았다(§8 표 A). §12 의 Claude·OpenCode 질문 7개는 실측으로 닫았다(§8 표 M) | §8 |
| 기존 결정과 충돌 | 없음 — ADR-015(ACP 는 에이전트 포트에서만)·ADR-016(출구 하나)을 바꾸지 않는다. 창·피어 포트 어휘는 H5 다 | D-002 |

- 사용자에게 올릴 결정: 없음 — D-001(분할)·D-010(받는 즉시 넘김)·D-011(cancel 경계)·D-016(H3b 권장안)은 READY 보고에 올린다.
- 코드 조사로 닫은 사실: §8 표 M · 표 A.

## 5. 동작 / 사용자 흐름

```text
[세션 처리기(H3: 그림자 기록기)]        [어댑터 채널 = ACP agent]                 [하네스]
 spawn: TurnRequest.acpClient ───────▶ 수명 기계(acp-lifecycle) 생성
 prompt / pushTurn / 초기 입력 ───────▶ deliver(id) → 하네스에 넘김 ─────────────▶ 입력 큐
                                        ◀── 프레임·이벤트(삽입 id · busy · result/idle)
                ◀── update: user_message(id) · state_update running/requires_action/idle
 prompt 응답(messageId) ◀─────────────── 삽입 뒤에 풀림
 cancel ─────────────────────────────▶ cancelRequested → interrupt/abort ──────────▶ 중단
                ◀── update: idle(cancelled)
```

### 상태와 전이 (수명 기계 · client 가 받는 갱신)

| 시작 상태 | 신호 | 내는 갱신 | 다음 상태 |
|---|---|---|---|
| 어느 상태든 | 삽입(처음 보는 messageId) | `user_message`(messageId · 내용 · 출처 `_meta`) — 그 뒤 기다리던 prompt 응답 | 그대로 |
| 어느 상태든 | 삽입(본 messageId) | 없음 | 그대로 |
| idle | running | `state_update` running | running |
| running · requires_action | running | 없음 | 그대로 |
| idle | 대기(키) | running → requires_action | requires_action |
| running | 대기(키) | requires_action | requires_action |
| requires_action | 대기(새 키) | 없음 | requires_action |
| requires_action | 해소(마지막 키) | running | running |
| requires_action | 해소(남은 키 있음 · 모르는 키) | 없음 | requires_action |
| running · requires_action | 끝(이유, cancel 요청 없음) | idle(이유 · error 일 때만 오류 객체) | idle |
| running · requires_action | 끝(이유, cancel 요청 있음) | idle(cancelled) | idle |
| idle | 끝 | 없음 | idle |
| running · requires_action | 닫기 | idle(cancelled) · 기다리던 prompt -32800 | 닫힘 |
| 세션 id 없음 | 어느 갱신이든 | 모아 둔다 — 세션 id 를 정하면 순서대로 보낸다 · 그 전에 닫히면 버린다 | — |

### 파생 UX / 엣지케이스

- 화면·저장: 바뀌지 않는다 — 창·데이터 호스트는 지금의 `NormalizedEvent` 를 그대로 받는다(D-004 · AC7·AC8).
- cancel: Claude 는 cancel 뒤에도 하네스가 받아 둔 입력(`still_queued`)을 다음 구간에서 삽입한다(실측 S5 · D-011).
- 동시 입력: 실행 중 넘긴 prompt 는 두 하네스 모두 같은 구간에 접는다(실측 S3·O2). H3 은 이 동작을 바꾸지 않는다 — 지금 세션 처리기는 실행 중에 넘기지 않는다(`chat-turn` 의 유휴 채널 가드).
- client 오류: client 가 던져도 채널은 멈추지 않는다(ST-01).
- 기록: 그림자 기록기는 입력 본문을 기록하지 않는다(IT-03 · AC7 · UT).

## 6. 범위 / 비범위

- **범위**: 포트 계약(`acp-port.ts`) · 수명 기계(`acp-lifecycle.ts`) · Claude 신호 대응(`claude/acp-signals.ts`) · Claude 채널 배선과 `LiveTurn.acp` · `TurnRequest.acpClient` · 세션 런타임 그림자 기록기 · 실제 Claude CLI 실측 AT · ADR-017(OpenCode 대응 결정 포함)·현재 상태 문서.
- **비범위**: OpenCode 채널 구현(0348) · 내용 갱신 ACP 값과 승인 요청·설정 옵션 메서드(H3b) · 세션 처리기 판정 전환·보류 정책(H4) · 창·피어 포트 어휘(H5) · ACP 실제 전송.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| OpenCode 채널(대응 · 배선 · 실측 AT) | 아니오 — 계약·수명 기계·대응 규칙(D-009)이 이번에 정해진다 | 0348(보드 후보) — 설계 턴의 실측 열·AT 초안을 그대로 쓴다 |
| 내용 갱신(메시지·도구 호출·하위 에이전트·터미널·사용량·압축) ACP 값 | 아니오 — H5 전에만 있으면 된다 | 새 후보 H3b(보드) |
| 하위 에이전트·AskUserQuestion·계획 검토 표현 | **예 — 세션 이벤트 페이로드(H5)가 기댄다** | H3b 설계(권장안 D-016) |
| prompt 의 첨부·요구 앵커 | 아니오 — H4 가 prompt 를 처음 부른다 | H4 |
| 실행 중 prompt 를 보류할지 조향할지 · 즉시 보내기 | **예 — 제품 동작** | H4 전 사용자 결정(기획안 §10) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 새 Claude 채널(번들 CLI · 가짜 모델 끝점) When 첫 입력을 넘기고 idle 뒤 `acp.prompt` 를 부른다 Then 입력마다 `user_message`(messageId) 한 번이 그 입력의 첫 본문(`message.delta`)보다 먼저 오고, prompt 응답은 그 `user_message` 뒤에 풀리며, 같은 `idempotencyKey` 는 같은 messageId 이고 모델 요청은 한 번이다. 모든 갱신의 sessionId 는 init 의 id 하나다 | `tests/claude-acp-port.cli.integration.test.ts` → `app/scripts/e2e/claude-acp-port.cli.integration.test.ts` | 번들 CLI 프레임 → `adapter.ts` eventBatches → `ClaudeAcpSignals` → `acp-lifecycle` → `TurnRequest.acpClient`(런타임 그림자 기록기) |
| R-02 | AT-01 / AC2 | Given 채널 When 입력 하나가 끝난다 Then running → idle(end_turn) 한 번씩. When 실행 중(도구 라운드 앞) `acp.prompt` Then 그 `user_message` 가 접힌 뒤 본문보다 먼저 오고 그 구간의 running·idle 은 하나씩이다. When AskUserQuestion 이 사용자 응답을 기다린다 Then running → requires_action → running → idle(end_turn), 응답은 모델에 간다 | 위 파일 | 위 경로 + `makeCanUseTool` 대기 신호 |
| R-03 | AT-01 / AC3 | Given 본문이 흐르는 구간 When `acp.cancel` Then 그 구간의 idle 은 cancelled 하나이고 오류 idle 은 없다. 이어 `acp.prompt` 는 새 구간 running → idle(end_turn) 으로 끝난다. text 밖 블록 prompt 는 -32602 로 거부하고 하네스에 넘기지 않는다 | 위 파일 | `LiveTurn.acp.cancel` → `cancelRequested` → `interrupt` |
| R-04 | AT-03 / AC4 | ADR-017 이 결정·포기한 것·invariant 절과 포트·수명 기계·두 대응·그림자 기록기 경로, `com.orcinus-orca/origin`, ADR-015·이 plan 링크를 갖는다. ADR 목록·docs 라우팅이 ADR-017 을, 용어집 `에이전트 포트` 행이 `acp-port.ts`·ADR-017 을, `provider-runtime.md` 가 `acp-port.ts`·`acp-lifecycle.ts`·ADR-017 을 가리킨다 | `tests/acp-agent-port-adr.test.ts` → `app/scripts/policy/acp-agent-port-adr.test.ts` | 문서 |
| SD-01 | ST-01 / AC5 | §5 상태표의 행마다 client 가 받는 갱신 열과 prompt 응답 시점·-32800 거부가 표와 같다. client 가 던져도 수명 기계는 계속 간다 | `tests/acp-lifecycle.stages.test.ts` → `app/src/agent/adapters/common/acp-lifecycle.stages.test.ts` | Claude 채널이 만든 수명 기계(0348 부터 OpenCode 도) |
| AR-01 | IT-01 / AC6 | 실측 Claude 프레임 열(S1·S2·S3·S5·S6)을 대응+수명 기계에 넣으면 §8 표 M 의 갱신 열이 나온다 — 접힌 입력은 다음 status 에서 삽입, aborted result 는 cancel 요청 없이도 cancelled, 넘기지 않은 uuid·하위 에이전트 프레임은 삽입·끝이 아니다. 하네스 입력은 출처 `_meta` 와 함께 삽입된다. result → 끝 이유 표(§10 C-끝) | `tests/claude-acp-signals.recorded.test.ts` → `app/src/agent/adapters/claude/acp-signals.recorded.test.ts` | Claude 채널 `eventBatches` → `ClaudeAcpSignals.map` |
| AR-03 | IT-03 / AC7 | `SessionRuntime` 이 spawn 요청에 자기 client 를 싣고, 어댑터가 낸 갱신은 그 client 로만 가며, `send` 가 내는 창 이벤트 열은 배치 그대로다. client 를 주지 않으면 그림자 기록기가 실리고 어떤 갱신(본문·출처 포함)을 받아도 던지지 않는다 | `tests/session-runtime.acp-port.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-port.test.ts` | `runtime-entry.ts:57` `new SessionRuntime(adapter)` → `wrapRequest` → `adapter.sendMessage` |
| (INHERITED) | VP-10 / AC8 | 기존 Claude 어댑터(승인·배치·steer replay·live control·SDK hook·입력 영수증)·세션 런타임 시험이 그대로 통과한다 | 기존 시험 8파일(§19 gate.json VP-10) | 변경 경로 전체 |

### AC 검증 주의사항

- 보호 시험 실패 확인: 원본 5파일을 사본 위치에 복사해 HEAD `b38a3b7f6`(시제품 없음)에서 돌렸다 — 새 모듈·필드가 없어 모두 실패했다(§19-C). 시제품(§11 목록)에서는 AT-03(문서)을 빼고 모두 통과했다 — AT-01 은 3회 연속. 사본은 지웠다.
- 실제 CLI 시험: 번들 CLI 를 띄우므로 CI(windows-latest)에서도 돈다. 권한 모드를 넘기지 않는다 — 넘기면 어댑터가 bypass 가용성 플래그를 붙이고 root 컨테이너의 CLI 가 거부한다(0342). 승인 대기는 어느 모드에서나 묻는 AskUserQuestion 으로 본다(Write 는 이 경로에서 묻지 않고 실행됐다 — 시제품 관측).
- 순서 관측 지점: client `update` 와 어댑터 배치의 `message.delta` 를 한 시간줄에 적는다. 갱신은 그 프레임의 배치를 내기 전에 넣는다(§11 배선 규칙 · 변이 M6).
- 사람 실기: 없음.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 상속할 포트 V 가 없다.
- 기준 V 상속 근거: 없음.
- `SUPERSEDED` pair: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 삽입·prompt 응답 | NEW | — |
| R-02 | R | §7 foreground 상태 · 접힘 · 승인 대기 | NEW | — |
| R-03 | R | §7 cancel · -32602 | NEW | — |
| R-04 | R | §7 ADR-017 · 현재 상태 문서 | NEW | — |
| SD-01 | SD | §5 상태표 · D-006·D-007 | NEW | — |
| AR-01 | AR | §10 Claude 대응 · D-008 | NEW | — |
| AR-03 | AR | §9 런타임 배선 · D-004 | NEW | — |
| AR-04 | AR | 기존 Claude 어댑터·런타임 동작(창 이벤트·승인·입력 영수증) | INHERITED | 현재 시험 8파일 |
| MD-01 | MD | §10 수명 기계 규칙 칸 | NEW | — |
| MD-02 | MD | §10 Claude 대응 규칙 칸 | NEW | — |
| MD-04 | MD | §10 포트 상수·`acpPromptText` | NEW | — |
| MD-05 | MD | §11 Claude 채널 배선 | NEW | — |
| MD-07 | MD | §11 그림자 기록기 | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01·R-02·R-03 ↔ AT-01 | REQUIRED | 번들 CLI 프레임 → `adapter.ts` eventBatches·hook·canUseTool → `ClaudeAcpSignals` → 수명 기계 → `acpClient.update` | `tests/claude-acp-port.cli.integration.test.ts` | — | T2 |
| VP-03 | R-04 ↔ AT-03 | REQUIRED | 문서 | `tests/acp-agent-port-adr.test.ts` | — | T3 |
| VP-04 | SD-01 ↔ ST-01 | REQUIRED | 신호 → `createAcpLifecycle` → client | `tests/acp-lifecycle.stages.test.ts` | C1·C4 | T1 |
| VP-05 | AR-01 ↔ IT-01 | REQUIRED | 실측 열 → 대응 → 수명 기계 → client | `tests/claude-acp-signals.recorded.test.ts` | C2 | T1 |
| VP-06 | AR-03 ↔ IT-03 | REQUIRED | `SessionRuntime` → `wrapRequest` → `adapter.sendMessage(req.acpClient)` | `tests/session-runtime.acp-port.test.ts` | — | T2 |
| VP-08 | MD-01·MD-02·MD-04 ↔ UT | REQUIRED | 순수 모듈 | 구현자 `common/acp-lifecycle.test.ts` · `common/acp-port.test.ts` · `claude/acp-signals.test.ts` | C1·C2·C4 | T1 |
| VP-09 | MD-05·MD-07 ↔ UT | REQUIRED | 채널 배선 · 기록기 | 구현자 `claude/adapter.acp-port.test.ts` · `sessions/acp-shadow.test.ts` | C5·C6 | T2 |
| VP-10 | AR-04 ↔ IT(기존) | REGRESSION | 기존 경로 | 기존 8파일(§19 gate.json) | — | T2 |

`NOT_REQUIRED` 없음. pair 의 시험·핵심 자리·작업은 `gate.json` 과 같다(§19).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

### 표 M — 하네스 신호 실측 (설계 턴, 2026-12-11)

방법: Claude 는 잠금 판 SDK 0.3.337(번들 CLI 2.1.337)을 임시 폴더에 받아 `query()` 를 직접 돌렸고, OpenCode 는 설치본 1.19.0 `serve` 에 SDK 1.18.27 클라이언트로 붙었다. 모델은 가짜 끝점(Anthropic SSE · OpenAI 호환 SSE)이다. 시각은 프레임 도착 ms 다.

| # | 장면 | 관측 (도착 순서) | 답한 §12 질문 · 대응 |
|---|---|---|---|
| S1 | Claude 입력 하나(replay 켬) | push 2214 → UserPromptSubmit hook 3186(`source` 없음 · uuid 없음) → `system/init` 3463 `user_message_uuids:[a1]` → `system/status` requesting 3483 `[a1]` → replay user 3632 → 첫 stream_event 3632 `user_message_uuid:a1` → assistant 3636 `[a1]` → Stop hook 3655 → result 3709 success · end_turn | uuid 는 첫 스트림보다 먼저(init·status) 온다 → 삽입은 첫 본문 전. hook 은 본문만 준다 → running 신호로만 쓴다 |
| S6 | 같은 것(replay 끔) | replay user 가 없을 뿐 init·status·stream·assistant·result 의 uuid 는 같다 | `--replay-user-messages` 없이도 삽입을 안다(플래그 제거는 H4 판단) |
| S2 | 두 입력을 연달아 | b1 이 한 구간(init·status·result `[b1]`), 그 뒤 hook "batch two" → init `[b2]` → result `[b2]` | 넘긴 순서대로 한 구간씩 — 합치지 않았다 |
| S3 | 실행 중 입력(도구 라운드) | c1 구간의 첫 본문 때 c2 push 1745 → tool_result 2029 → hook "fold second" 2033 → replay c2 2047 → `system/status` 2050 `[c1,c2]` → 다음 요청의 stream_event 에는 uuid 없음 → result `[c1,c2]` num_turns 2, 결과 하나 | 접힌 입력은 다음 status 목록에서 안다(문서화된 stream·assistant 표시는 typed 턴에서 다시 찍지 않는다). 구간은 하나 |
| S4 | 승인(Write · default 모드) | tool_use assistant 1418 → canUseTool 시작 1602 → 응답 2115 → tool_result → status `[d1]` → result | 승인 대기는 canUseTool 시작~응답. 그동안 프레임이 없다 |
| S5 | 스트리밍 중 interrupt + 대기 입력 | e2 push 1830 → interrupt 영수증 2069 `still_queued:[e2]` → result 2084 `error_during_execution` · `terminal_reason: aborted_streaming` · is_error → e2 의 새 요청 2128 | 중단 끝은 aborted* 로 안다. 받아 둔 입력은 살아남아 다음 구간에 삽입된다(D-011) |
| O1 | OpenCode prompt 하나 | promptAsync 204 5003 → 사용자 `message.updated` 7790 → busy 7966 · 어시스턴트(parentID=사용자) → … → 완료 finish stop → status idle · `session.idle` 10695 → 사용자 갱신 다시 10758 | 저장(삽입)은 busy 보다 먼저. 204 는 접수다. 사용자 갱신은 idle 뒤에도 다시 온다 |
| O2 | 실행 중 prompt(도구 라운드) | 첫 요청 중 promptAsync → 사용자 메시지 바로 저장 11020 → 도구 단계 끝 → 다음 어시스턴트 parentID=새 사용자 → idle 하나 | 실행 중 prompt 도 바로 삽입되고 같은 구간에 접힌다. parentID 는 가장 최근 사용자 메시지 |
| O3 | 승인(write · ask) | tool running 11076 · `permission.asked` 11076 → 응답 → `permission.replied` 11781 → tool 완료. 그동안 status 변화 없음 | 대기는 asked~replied. root 세션의 foreground 를 막는다 |
| O4 | 스트리밍 중 abort | abort 11830 → `session.error` MessageAbortedError 11880 → status idle · `session.idle` → 어시스턴트 error MessageAbortedError(idle 뒤) → idle 이 다시 | 중단 끝은 세션 오류로 먼저 안다. 늦은 어시스턴트 오류와 두 번째 idle 은 새 끝이 아니다 |

- 남은 §12 질문: 하위 에이전트 표현 · AskUserQuestion·계획 검토 표현 → H3b(D-016). OpenCode 의 ACP 지원 → 보류(ACP 실제 전송). 데이터 호스트 저장 단위 → H5.

### 표 S — ACP v2 원문 (prompt-lifecycle · schema, 2026-12-11)

| 규칙 | 원문 요지 | 반영 |
|---|---|---|
| 응답 시점 | "MUST respond successfully once the message is inserted" · "Receipt, queueing, and assigning an ID are not insertion" | D-006 · D-010 |
| user_message | 그 messageId 의 갱신은 삽입 뒤에만 · client 는 응답 앞뒤 어느 쪽이든 받는다 · 다른 제출은 다른 id | D-006 |
| 실행 중 prompt | "MAY send in any state" · agent 가 바로 삽입하거나 보류(받은 순서) · 실행 중 삽입의 뜻은 agent 몫 | D-010 |
| cancel | 진행 중 foreground 와 그보다 앞선 미삽입 prompt 를 취소 — 미삽입은 -32800, 삽입된 것은 성공 · 남은 갱신 뒤 idle(cancelled) · abort 로 난 오류는 cancelled | D-007 · D-011(하네스가 받아 둔 입력은 경계) |
| 상태 | running = foreground 진행 · requires_action = 사용자 행동 없이 못 나아감(권한·elicitation) · idle = foreground 없음 · 같은 상태 반복은 새 전이가 아니다 | D-006 · D-012 |
| background | 빠짐·null = 보고하지 않음, `[]` = 없음 | 이번엔 싣지 않는다(D-001) |
| idempotencyKey | 다시 보내도 같은 messageId · 키는 갱신에 싣지 않음 · 오류 응답이면 키는 쓰이지 않은 것 | D-010 |

### 표 A — 기획안 §7 앵커 재확인 (현재 코드)

| 대상 | 위치 | 확인 |
|---|---|---|
| Claude 응답 입력 uuid | `app/src/agent/adapters/claude/input-receipts.ts:24-33` `claudeResponseInputs` | 있음 — assistant·stream_event·result 만 본다(`adapter.ts` `receipts.response` 호출 자리) |
| UserPromptSubmit hook | `adapter.ts` `makeInputReceiptHook` 콜백(`responseOpen` · `receipts.prompt`) | 있음 |
| canUseTool | `adapter.ts:185` `makeCanUseTool` — main/child 는 `options.agentID` 로 가른다 | 있음 |
| pushTurn | `adapter.ts` `pushTurn`(setter → `admitInput(pushInput)`) | 있음 |
| result 처리 | `adapter.ts` eventBatches 의 `msg.type === 'result'` 경계 | 있음 |
| OpenCode messageID | `app/src/agent/adapters/opencode/v1/channel.ts` `submitPrepared` 의 `createOpenCodeMessageId()` | 있음 |
| OpenCode 승인 | `channel.ts` 이벤트 루프의 `permission.asked`·`question.asked` 분기(제외 · 자동 · `replyToApproval`) | 있음 |
| OpenCode 하네스 입력 | `app/src/agent/adapters/opencode/v1/native-input.ts:27-75` | 있음 |
| 런타임 spawn 경계 | `app/src/agent/features/sessions/session-runtime.ts` `wrapRequest` · `runtime-entry.ts:57` | 있음 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| `SessionRuntime` 생성 자리 | `rg -n "new SessionRuntime\(" app/src --glob '!*.test.ts'` | 1 | `runtime-entry.ts:57` — 기본 client(그림자)가 실린다 |
| `LiveTurn` 구현(프로덕션) | `rg -ln "satisfies LiveTurn\|: LiveTurn =\|): LiveTurn" app/src --glob '!*.test.ts'` | Claude `openChannel` · OpenCode `openCodeChannel` · mock · runtime · `routeNativeSession` | `acp` 는 선택 필드 — mock·runtime 은 두지 않는다. `routeNativeSession` 은 핸들을 감싸므로 `acp` 를 넘긴다(§11) |
| 보호 사본 경로 충돌 | 모든 `docs/handoff/*/gate.json` 의 `protectedTests.target` 대조 | 0 | D-015 |
| 실제 CLI·정책 시험 등록 | `app/scripts/ui-thread-rules.mjs` `ALLOWED.n.e2e`·`.policy` | 3 추가 | `check-ui-thread.mjs` 규칙 (n) |
| 자동 승인 설정 읽기 | `channel.ts` 승인 분기의 `preferences?.()` 호출 | 1(분기당) | 대기 신호 판정이 읽기 횟수를 늘리면 `opencode/v1/adapter.test.ts` 두 사례가 깨진다(시제품에서 재현 · VP-10) |

### 수치 / 전칭 표현 검산

- 실측 시각은 위 표의 ms 값이다. 게이트 시간은 §19 에서 이 PC 로 다시 쟀다.
- "두 하네스 모두 실행 중 입력을 접는다": S3·O2 두 장면에서만 관측했다 — 도구 라운드가 있는 응답이다. 도구 없는 응답의 접힘은 재지 않았다(H4 범위).
- 기존 시험 기준선: HEAD 에서 `opencode/v1/native-cursor.test.ts` 7 실패는 better-sqlite3 ABI(DB 로드) 기준선이다 — 시제품 유무와 같다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: AR-04.
- 책임 소유자: 어댑터는 하네스 메시지를 `NormalizedEvent` 배치로만 낸다. 삽입은 `input.echo`(Claude: 응답 프레임 · OpenCode: 접수 시점), 끝은 `telemetry`·`error`·`turn.aborted` 다.
- entry → flow → consumer: `chat-turn` → `SessionRuntime.send`(spawn·pushTurn) → 어댑터 `eventBatches` → `routeBatch` 가 끝 이벤트로 프레임을 자른다(`session-runtime.ts:135-137` · `:707-750`) → `TurnCoordinator` 가 프레임 안 이벤트를 그 턴에 귀속.
- 오류/취소: `interrupt()` 영수증(`still_queued`)을 컴포지션 루트가 예약과 대조한다.
- 구조적 제약: 하네스가 자기 입력으로 응답을 시작하거나 실행 중 입력을 접으면 프레임과 입력의 대응이 어긋난다 — 포트가 삽입 id 를 주지 않아 고칠 자리가 없다.

```text
하네스 프레임 → adapter(map.ts / activity.ts) → NormalizedEvent 배치 → SessionRuntime 프레임 → TurnCoordinator
```

### TO-BE — 변경 후 구조와 동작 경로

- 관련 V node: SD-01 · AR-01 · AR-03.
- 책임 소유자: 어댑터 채널마다 수명 기계(`adapters/common/acp-lifecycle.ts`) 하나가 ACP 규칙을 갖고, 하네스별 대응(이번 `claude/acp-signals.ts` · 0348 `opencode/v1/acp-signals.ts`)이 하네스 신호를 수명 신호로 바꾼다. 채널은 `LiveTurn.acp`(prompt·cancel)를 낸다.
- entry → flow → consumer: 위 AS-IS 경로는 그대로다. 같은 프레임에서 대응 → 수명 기계 → `TurnRequest.acpClient.update` 가 추가로 흐르고, client 는 `SessionRuntime` 이 spawn 에 싣는 그림자 기록기다.
- 오류/취소: `interrupt()`·`acp.cancel` 은 수명 기계에 cancel 요청을 알린 뒤 기존 중단을 부른다. 채널이 닫히면 수명 기계도 닫힌다.
- 유지: `NormalizedEvent` 배치·프레임·귀속·`input.echo`·`pushTurn` 동작 전부. 신설: 포트 계약 · 수명 기계 · 대응 둘 · 그림자 기록기.

```text
하네스 프레임 ─┬→ adapter map → NormalizedEvent 배치 → SessionRuntime(판정 · 지금 그대로)
              └→ acp-signals → acp-lifecycle → acpClient.update → 그림자 기록기(acp.update 로그)
세션 처리기(H4) → LiveTurn.acp.prompt / cancel → 채널 입력 경로(pushInput · submit)
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 삽입·상태 판정 없음(처리기가 추측) | 채널이 하네스 신호로 판정해 ACP 값으로 보고 | D-002 · D-008 | AR-01 / VP-05 · `claude/acp-signals.ts` |
| data/control flow | 배치 하나 | 배치 + ACP 갱신(같은 프레임, 배치 전에 넣음) | D-004 | AR-03 / VP-06 · VP-01 |
| state/contract | `LiveTurn` · `TurnRequest` | `LiveTurn.acp?` · `TurnRequest.acpClient?` · `acp-port.ts` | D-003 | MD-04 / VP-08 · `types.ts` · `turn.ts` |
| error/lifecycle | 끝 이벤트 셋 | idle + 끝 이유 하나 · cancel 은 cancelled · 닫기 | D-006·D-007·D-011 | SD-01 / VP-04 |
| test seam/관측점 | 어댑터 배치 | client `update` 시간줄 · 실측 열 · 그림자 로그 | §7 | VP-01·VP-05 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `adapters/common/acp-port.ts` | 포트 계약 · 확장 키 · 오류 코드 · `acpPromptText` | 타입·상수 | 대응 · 수명 기계 · Claude 채널 · `types.ts` · `turn.ts` · 그림자 기록기 |
| `adapters/common/acp-lifecycle.ts` | ACP 규칙(삽입 1회 · 상태 전이 · cancel · 닫기 · 세션 id 전 모음) | 수명 신호 → `AcpUpdateSessionNotification` · prompt 응답 | Claude 채널(0348 부터 OpenCode 도) |
| `adapters/claude/acp-signals.ts` | SDK 메시지 → 수명 신호 | 프레임 · 하네스 입력 → 신호 | Claude 채널 |
| `features/sessions/acp-shadow.ts` | 그림자 기록 | 갱신 → `acp.update` 로그 | `SessionRuntime` 기본 인자 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|
| MD-01 / VP-04·VP-08 | 수명 규칙(§5 상태표) | `acp-lifecycle.ts` | 수명 기계 | `apply`·`inserted`·`cancelRequested`·`close`·`bind` | C1 — cite "§5 상태표 · D-006·D-007" · oracle ST-01 + `acp-lifecycle.test.ts` | 상태표 행마다(시작 상태 × 신호) + 세션 id 없음/있음/바뀜 + client 던짐 | 삽입 중복·누락 · 상태 반복 · cancel 이 오류로 보임 |
| MD-02 / VP-05·VP-08 | Claude 대응(표 C) | `claude/acp-signals.ts` | 대응 | `claudeInsertedIds`·`claudeRunning`·`claudeEnded`·`ClaudeAcpSignals.map` | C2 · oracle IT-01 + `claude/acp-signals.test.ts` | 표 C 칸마다 | 삽입이 본문 뒤로 · 끝 이유 틀림 |
| MD-04 / VP-08 | 확장 키 · 오류 코드 · text 만 | `acp-port.ts` | 포트 | 상수 · `acpPromptText` | C4 · oracle ST-01 + `acp-port.test.ts` | text 여럿 → `\n\n` 결합 · text 밖 각 종류 → -32602 · 빈 배열 → `''` | 확장 이름·코드가 ACP 와 어긋남 |
| MD-05 / VP-09 | Claude 배선(§11 목록 E) | `claude/adapter.ts` | 채널 | 대기 신호(`makeCanUseTool`) · deliver · bind · map · 실패 끝 · cancel 요청 · 닫기 · `acp` | C5·C6 · oracle `claude/adapter.acp-port.test.ts` | §11 UT 표 | 포트가 하네스와 어긋남 |
| MD-07 / VP-09 | 그림자 기록 필드 | `features/sessions/acp-shadow.ts` | 기록기 | `update` | 비핵심 — 기록 필드는 AC 관측 결과를 바꾸지 않는다(본문을 싣지 않는 것은 변이로 생기지 않는다). UT 로 잠근다 | 갱신 종류마다 필드 · 본문 없음 · 출처 종류 · 로그 던짐 | 본문 누출 · 채널 정지 |
| AR-03 / VP-06 | spawn 요청의 client | `session-runtime.ts` `wrapRequest` | 런타임 | 생성자 기본 인자 · `wrapRequest` | 비핵심(배선 — IT-03 이 잠금) | — | 그림자 경로 끊김 |

### 표 C — Claude 규칙 칸 (UT 입력 칸과 1:1)

| 칸 | 입력 | 결과 |
|---|---|---|
| C-삽입 | main 프레임(종류 무관)의 `user_message_uuids` 배열 · 배열 없을 때 `user_message_uuid` · `type:'user'`+`isReplay:true` 의 `uuid` · `parent_tool_use_id` 있음 · 빈 문자열·비문자열 원소 · 중복 | 넘긴 uuid 만, 목록 순서대로, 처음 한 번 삽입. 하위 에이전트 프레임은 없음 |
| C-running | main `stream_event` · `assistant` · `system/status`(status 있음 · null) · `system/init` · `result` · 하위 에이전트 프레임 · hook | stream_event·assistant·상태 있는 status·hook 만 running |
| C-끝 | result: `terminal_reason` aborted* · `error_max_turns` · `is_error:true` · subtype 실패 · success+`max_tokens` · success+`refusal` · success+그 밖/null · 하위 에이전트 result | cancelled · max_turn_requests · error(-32603, `result` 글 → `errors` 줄 결합 → `Claude result failed (subtype)`) · max_tokens · refusal · end_turn · 없음 |
| C-하네스 입력 | 같은 프레임의 `input.received`(uuid · 글 · 출처) | 출처 `_meta` 와 함께 삽입(넘긴 입력 뒤, 끝 앞) |

### 표 O — OpenCode 규칙 칸 (D-009 · 0348 이 UT 입력 칸으로 쓴다)

| 칸 | 입력 | 결과 |
|---|---|---|
| O-삽입 | root `message.updated` role user · 넘긴 id/아닌 id · 하위 세션 · 다시 온 갱신 | 넘긴 id 의 첫 저장만 삽입 |
| O-running | root `session.status` busy · retry · idle · 하위 세션 status | busy·retry 만 running |
| O-끝 | root `session.status` idle · `session.idle` · 하위 세션 idle. 이유: 마지막 어시스턴트 error `MessageAbortedError`·`MessageOutputLengthError`·`ContentFilterError`·그 밖 / finish `length`·`content-filter`·그 밖 / 세션 오류 `MessageAbortedError`·그 밖 / 없음 | cancelled · max_tokens · refusal · error(-32603, `data.message` 또는 이름) / max_tokens · refusal · end_turn / cancelled · error / end_turn. 끝마다 구간 기록을 비운다 |
| O-하네스 입력 | 같은 이벤트의 `input.received` | 출처 `_meta` 와 함께 삽입 |

- 자리 목록: §19 `gate.json coreSites` C1·C2·C4·C5·C6 이 §11 목록의 줄 범위를 덮는다. 술어 "ACP 갱신·수명 신호·포트 값을 운반하는 줄" 의 census 는 §19-B 에 둔다(미분류 0).
- **선언 경계**: (1) Claude 가 받아 둔 미삽입 입력은 cancel 로 철회하지 않는다(D-011 — S5 실측). (2) `background`·`unknown` 은 싣지 않는다(D-001). (3) 하위 에이전트의 승인은 main 상태를 바꾸지 않는다(D-012). (4) 도구 없는 응답에서의 접힘은 재지 않았다 — H3 은 넘기는 시점을 바꾸지 않는다. (5) Claude `system/init`·`system/status` 의 `user_message_uuids` 는 공개 타입에 적히지 않은 필드다 — AT-01 이 CLI 갱신 때 깨져 알린다.
- 선택 필드: `LiveTurn.acp` 없음 = 포트 없는 채널(mock·턴 범위) · `TurnRequest.acpClient` 없음 = 갱신을 버린다 · `idempotencyKey` 없음/null = 키 없음.
- 같은 규칙의 SSOT: ACP 규칙은 `acp-lifecycle.ts` 하나 — 대응은 신호만 만들고 상태를 갖지 않는다(삽입 대기 목록만).

## 11. 구현 설계

목록 A~D 는 **그대로 옮긴다**(prettier 결과와 같다 — 게이트의 등록 변이 M1~M5 가 이 원문과 맞아야 한다). 목록 E~I 는 기준 `b38a3b7f6` 에 적용할 diff 다 — 같은 동작이면 모양은 구현자가 다듬어도 되지만, 등록 변이 M6·M7 의 원문 두 곳은 바꾸지 않는다(바꿔야 하면 PLAN_GAP).

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/agent/adapters/common/acp-port.ts` | 포트 계약 | 목록 A | 순수 — `acp-port.test.ts` |
| `app/src/agent/adapters/common/acp-lifecycle.ts` | 수명 기계 | 목록 B | 순수 — ST-01 · `acp-lifecycle.test.ts` |
| `app/src/agent/adapters/claude/acp-signals.ts` | Claude 대응 | 목록 C | 순수 — IT-01 · `claude/acp-signals.test.ts` |
| `app/src/agent/features/sessions/acp-shadow.ts` | 그림자 기록기 | 목록 D | 로그 주입 — `acp-shadow.test.ts` |
| `app/src/agent/adapters/claude/adapter.ts` | Claude 채널 배선 | 목록 E | SDK 흉내 — `adapter.acp-port.test.ts` · AT-01 |
| `app/src/agent/features/sessions/session-runtime.ts` | spawn 요청의 client | 목록 F | IT-03 |
| `app/src/node/adapters/common/types.ts` · `app/src/agent/adapters/common/turn.ts` | 필드 | 목록 G·H | 타입 |
| `app/scripts/ui-thread-rules.mjs` | 시험 등록(규칙 (n)) | 목록 I | `check-ui-thread.mjs` |

### 배선 규칙 (목록 E 가 지키는 것)

1. 프레임 하나의 수명 신호는 그 프레임의 배치를 `yield` 하기 **전에** 넣는다 — 삽입이 첫 본문보다 먼저다(R-01 · M6).
2. main `system/init` 의 `session_id` 로 `bind` 한 뒤 그 프레임의 신호를 넣는다(init 이 삽입 목록을 함께 싣는다). 라우팅(`routeSessionId`)을 거친 Orcinus orca 세션 id 다.
3. 넘긴 입력은 하네스에 넣기 전에 `deliver` 한다 — 스폰 초기 입력(프렐류드 · 본 prompt) · `pushTurn` · `acp.prompt` 셋 다.
4. 하네스 입력은 배치의 최종 `input.received`(영수증 대조 뒤)를 출처와 함께 넣는다.
5. `interrupt()` 와 `acp.cancel` 은 기존 중단 전에 `cancelRequested()` 를 부른다. 스트림 실패(중단 아님)는 `ended(error, -32603)`, `close()` 는 수명 기계 `close()`.
6. 기존 동작은 그대로다 — `NormalizedEvent` 배치 · `input.echo` · `submittedPrompt` · 승인 결과.

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

| 파일 | 덮을 칸 |
|---|---|
| `common/acp-lifecycle.test.ts` | §5 상태표의 행 중 ST-01 밖의 칸 — 같은 messageId 를 기다리는 prompt 둘 · 삽입 뒤 다른 id 대기 · bind 빈 문자열 · 닫힌 뒤 bind · requires_action 에서 끝(대기 목록 비움 → 뒤 해소 무시) |
| `common/acp-port.test.ts` | 오류 코드 셋 값 · 확장 키 값 · `acpPromptText`(text 여럿 결합 · 빈 배열 · image·audio·resource_link·resource 각각 -32602 · `AcpPortError.error`) |
| `claude/acp-signals.test.ts` | 표 C 칸마다 — 특히 init·status 목록 · `user_message_uuid` 만 있는 프레임 · 빈 문자열·비문자열 원소 · 중복 · replay · 하위 에이전트 프레임 · status null · result 이유 표 · 같은 프레임의 순서(running → 넘긴 입력 → 하네스 입력 → 끝) |
| `claude/adapter.acp-port.test.ts` | SDK 흉내(`adapter.live-control.test.ts` 방식)로: init 의 세션 id 와 라우팅 · 초기 입력·pushTurn·prompt 의 deliver · 프레임 신호가 배치 전(M6) · hook → running · main 승인 대기만 blocked/unblocked(하위 에이전트·자동 통과 도구는 아님, M7) · 스트림 실패 → idle(error) · 중단 실패는 오류 아님 · interrupt → cancelled · close → idle(cancelled)·대기 prompt -32800 · prompt 같은 키 같은 응답 · 거부되면 키 비움 · text 밖 -32602 · 입장 거부(`restartBeforeAccept`·`rejectedBeforeAccept`) → -32603 |
| `sessions/acp-shadow.test.ts` | 갱신 종류마다 기록 필드 · 본문(content)·출처 값이 기록에 없음(출처는 종류만) · 로그가 던져도 `update` 는 던지지 않음 |

### 목록 A — `app/src/agent/adapters/common/acp-port.ts`

```ts
// ACP v2 에이전트 포트 — 어댑터 채널이 하네스 입출력을 ACP v2 agent 로 맡는 계약(ADR-017).
//
// 포트 메서드 묶음: agent 쪽은 `prompt`·`cancel`, client 쪽은 `update`다. 승인 요청·설정 옵션·
// 내용 갱신(메시지·도구 호출·하위 에이전트)은 후속 handoff(H3b)가 이 계약에 더한다.
// 값의 모양과 뜻은 `shared/acp/v2.ts`(ACP v2 원문)를 따른다.

import type {
  AcpCancelSessionNotification,
  AcpContentBlock,
  AcpError,
  AcpPromptRequest,
  AcpPromptResponse,
  AcpStopReason,
  AcpUpdateSessionNotification
} from '../../../shared/acp/v2'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'

/** `user_message` 의 `_meta` 키 — 하네스가 스스로 넣은 입력의 출처(`ReceivedMessageOrigin`). */
export const ACP_ORIGIN_META = 'com.orcinus-orca/origin'

/** 삽입 전에 끝난 prompt 의 오류 코드(ACP 요청 취소). */
export const ACP_REQUEST_CANCELLED = -32800
/** 포트가 받지 않는 prompt 내용 — JSON-RPC 잘못된 인자. */
export const ACP_INVALID_PARAMS = -32602
/** 하네스·채널이 실패한 끝 — JSON-RPC 내부 오류. */
export const ACP_INTERNAL_ERROR = -32603

/** 에이전트 포트(ACP v2 agent 쪽). 어댑터 채널마다 하나다. */
export interface AcpAgentPort {
  /**
   * `session/prompt` — 하네스에 바로 넘기고, 하네스가 그 입력을 삽입한 뒤에만 `messageId` 로 풀린다.
   * 같은 `idempotencyKey` 는 같은 `messageId` 를 받고 두 번 넘기지 않는다. 받지 않는 내용은
   * `ACP_INVALID_PARAMS`, 삽입 전에 채널이 닫히면 `ACP_REQUEST_CANCELLED` 로 거부한다.
   */
  prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /**
   * `session/cancel` — 진행 중인 foreground 작업을 멈춘다. 그 작업의 끝은 `idle`(`cancelled`)로 온다.
   * 하네스가 이미 받아 둔 입력은 하네스가 삽입하면 `messageId` 로 응답한다(ADR-017 경계).
   */
  cancel(notification: AcpCancelSessionNotification): Promise<void>
}

/** client 쪽 — 세션 처리기가 채널을 열 때 준다. 예외를 던지지 않는다. */
export interface AcpClientPort {
  update(notification: AcpUpdateSessionNotification): void
}

/** 포트가 거부한 요청. `error` 는 JSON-RPC 오류 객체다. */
export class AcpPortError extends Error {
  constructor(readonly error: AcpError) {
    super(error.message)
    this.name = 'AcpPortError'
  }
}

/** prompt 내용 → 하네스에 넘길 글. 이 포트는 text 블록만 받는다 — 다른 블록은 `ACP_INVALID_PARAMS`. */
export function acpPromptText(blocks: readonly AcpContentBlock[]): string {
  const texts: string[] = []
  for (const block of blocks) {
    if (block.type !== 'text')
      throw new AcpPortError({
        code: ACP_INVALID_PARAMS,
        message: `지원하지 않는 prompt 내용: ${block.type}`
      })
    texts.push(block.text)
  }
  return texts.join('\n\n')
}

/** 어댑터가 하네스 신호에서 뽑아 수명 기계에 넣는 신호. */
export type AcpLifecycleSignal =
  | {
      kind: 'inserted'
      messageId: string
      content?: AcpContentBlock[]
      origin?: ReceivedMessageOrigin
    }
  | { kind: 'running' }
  | { kind: 'blocked'; key: string }
  | { kind: 'unblocked'; key: string }
  | { kind: 'ended'; stopReason: AcpStopReason; error?: AcpError }
```

### 목록 B — `app/src/agent/adapters/common/acp-lifecycle.ts`

```ts
// ACP v2 수명 기계 — 어댑터가 하네스 신호를 넣으면 ACP `session/update`(user_message · state_update)를
// 규칙대로 내고 prompt 의 삽입 응답을 푼다(ADR-017). 하네스를 모른다 — 신호는 하네스별 대응이 만든다.
//
// 규칙(ACP v2 prompt lifecycle):
// - 삽입: messageId 마다 user_message 한 번. 그 뒤에 그 messageId 를 기다리던 prompt 가 풀린다.
// - foreground: idle → running → (승인 대기) requires_action → running → idle. 같은 상태는 다시 내지 않는다.
// - 끝: running·requires_action 에서만 idle 을 낸다. cancel 요청 뒤의 끝은 오류여도 cancelled 다.
// - 세션 id 를 정하기 전 갱신은 순서대로 모았다가 정할 때 보낸다.
// - 닫기: 진행 중이면 idle(cancelled), 삽입을 기다리던 prompt 는 요청 취소(-32800)로 거부한다.

import type {
  AcpError,
  AcpPromptResponse,
  AcpSessionUpdate,
  AcpStopReason
} from '../../../shared/acp/v2'
import {
  ACP_ORIGIN_META,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  type AcpClientPort,
  type AcpLifecycleSignal
} from './acp-port'

export type AcpForegroundState = 'idle' | 'running' | 'requires_action'

export interface AcpLifecycle {
  readonly state: AcpForegroundState
  /** 세션 id 를 정한다. 정하기 전 갱신은 이때 순서대로 보내고, 바뀌면 뒤 갱신부터 새 id 다. */
  bind(sessionId: string): void
  apply(signal: AcpLifecycleSignal): void
  /** 이 messageId 의 삽입을 기다린다. 이미 삽입됐으면 바로 풀린다. */
  inserted(messageId: string): Promise<AcpPromptResponse>
  /** cancel 요청 — 진행 중인 foreground 의 다음 끝을 cancelled 로 보고한다. idle 이면 아무것도 하지 않는다. */
  cancelRequested(): void
  /** 채널이 닫힌다. 뒤 신호는 버린다. */
  close(): void
}

type Waiter = { resolve(response: AcpPromptResponse): void; reject(error: unknown): void }
type UserMessage = Extract<AcpSessionUpdate, { sessionUpdate: 'user_message' }>

const notInserted = (): AcpPortError =>
  new AcpPortError({ code: ACP_REQUEST_CANCELLED, message: '채널이 닫혀 삽입되지 않았다' })

export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpLifecycle {
  let bound = sessionId
  let state: AcpForegroundState = 'idle'
  let cancelling = false
  let closed = false
  const blocked = new Set<string>()
  const seen = new Set<string>()
  const waiters = new Map<string, Waiter[]>()
  const held: AcpSessionUpdate[] = []

  const send = (update: AcpSessionUpdate): void => {
    if (!bound) {
      held.push(update)
      return
    }
    try {
      client?.update({ sessionId: bound, update })
    } catch {
      // client 는 던지지 않는다는 계약이다. 던져도 하네스 흐름은 멈추지 않는다.
    }
  }
  const enter = (next: 'running' | 'requires_action'): void => {
    if (state === next) return
    state = next
    send({ sessionUpdate: 'state_update', state: next })
  }
  const end = (stopReason: AcpStopReason, error?: AcpError): void => {
    if (state === 'idle') return
    state = 'idle'
    blocked.clear()
    const update: AcpSessionUpdate = cancelling
      ? { sessionUpdate: 'state_update', state: 'idle', stopReason: 'cancelled' }
      : stopReason === 'error'
        ? { sessionUpdate: 'state_update', state: 'idle', stopReason, error }
        : { sessionUpdate: 'state_update', state: 'idle', stopReason }
    cancelling = false
    send(update)
  }

  return {
    get state() {
      return state
    },
    bind(id) {
      if (closed || !id) return
      bound = id
      for (const update of held.splice(0)) send(update)
    },
    apply(signal) {
      if (closed) return
      switch (signal.kind) {
        case 'inserted': {
          if (seen.has(signal.messageId)) return
          seen.add(signal.messageId)
          const update: UserMessage = { sessionUpdate: 'user_message', messageId: signal.messageId }
          if (signal.content) update.content = signal.content
          if (signal.origin) update._meta = { [ACP_ORIGIN_META]: signal.origin }
          send(update)
          for (const waiter of waiters.get(signal.messageId) ?? [])
            waiter.resolve({ messageId: signal.messageId })
          waiters.delete(signal.messageId)
          return
        }
        case 'running':
          if (state === 'idle') enter('running')
          return
        case 'blocked':
          if (state === 'idle') enter('running')
          blocked.add(signal.key)
          enter('requires_action')
          return
        case 'unblocked':
          if (blocked.delete(signal.key) && blocked.size === 0) enter('running')
          return
        case 'ended':
          end(signal.stopReason, signal.error)
      }
    },
    inserted(messageId) {
      if (seen.has(messageId)) return Promise.resolve({ messageId })
      if (closed) return Promise.reject(notInserted())
      return new Promise<AcpPromptResponse>((resolve, reject) => {
        waiters.set(messageId, [...(waiters.get(messageId) ?? []), { resolve, reject }])
      })
    },
    cancelRequested() {
      cancelling = state !== 'idle'
    },
    close() {
      if (closed) return
      end('cancelled')
      closed = true
      held.length = 0
      for (const waiter of [...waiters.values()].flat()) waiter.reject(notInserted())
      waiters.clear()
    }
  }
}
```

### 목록 C — `app/src/agent/adapters/claude/acp-signals.ts`

```ts
// Claude 하네스 신호 → ACP 수명 신호(ADR-017). 순수 대응 — SDK 메시지를 읽기만 한다.
//
// 실측(번들 CLI 2.1.337, 0347 plan §8 표 M): 넘긴 입력의 uuid 는 그 입력을 처음 소비한 main 프레임의
// `user_message_uuids` 에 실린다 — system/init·system/status(requesting)·첫 stream_event·첫 assistant·result.
// 실행 중에 넘긴 입력은 도구 라운드 사이에 접혀 다음 system/status 의 목록에 더해진다.

import type { AcpContentBlock, AcpError, AcpStopReason } from '../../../shared/acp/v2'
import { isRecord } from '../../../shared/obj'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'
import { ACP_INTERNAL_ERROR, type AcpLifecycleSignal } from '../common/acp-port'

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** main 프레임(하위 에이전트 프레임이 아닌 SDK 메시지)이면 그 레코드. */
function mainFrame(message: unknown): Record<string, unknown> | undefined {
  return isRecord(message) && message.parent_tool_use_id == null ? message : undefined
}

/** main 프레임이 알리는 입력 uuid — 종류와 무관하게 `user_message_uuids`(없으면 `user_message_uuid`)와 replay 사용자 메시지의 uuid. */
export function claudeInsertedIds(message: unknown): string[] {
  const frame = mainFrame(message) ?? {}
  const listed = Array.isArray(frame.user_message_uuids)
    ? frame.user_message_uuids
    : [frame.user_message_uuid]
  const replayed = frame.isReplay === true ? [frame.uuid] : []
  return [...new Set([...replayed, ...listed].filter(isText))]
}

/** main 프레임이 foreground 진행을 알리는가 — stream_event · assistant · 상태가 있는 system/status. */
export function claudeRunning(message: unknown): boolean {
  const frame = mainFrame(message)
  if (frame?.type === 'stream_event' || frame?.type === 'assistant') return true
  return frame?.subtype === 'status' && frame.status != null
}

/** main result 의 끝 — 중단(aborted*)은 cancelled, 최대 턴은 max_turn_requests, 실패는 error. */
export function claudeEnded(
  message: unknown
): { stopReason: AcpStopReason; error?: AcpError } | undefined {
  const frame = mainFrame(message)
  if (frame?.type !== 'result') return undefined
  if (String(frame.terminal_reason).startsWith('aborted')) return { stopReason: 'cancelled' }
  if (frame.subtype === 'error_max_turns') return { stopReason: 'max_turn_requests' }
  if (frame.is_error === true || frame.subtype !== 'success') {
    const errors = Array.isArray(frame.errors) ? frame.errors.filter(isText) : []
    const text = isText(frame.result)
      ? frame.result
      : errors.join('\n') || `Claude result failed (${String(frame.subtype)})`
    return { stopReason: 'error', error: { code: ACP_INTERNAL_ERROR, message: text } }
  }
  if (frame.stop_reason === 'max_tokens') return { stopReason: 'max_tokens' }
  if (frame.stop_reason === 'refusal') return { stopReason: 'refusal' }
  return { stopReason: 'end_turn' }
}

/** 하네스가 스스로 넣은 입력(UserPromptSubmit hook·wire 합성 메시지 — `ClaudeInputReceipts` 가 확정). */
export interface ClaudeReceivedInput {
  uuid: string
  text: string
  origin: ReceivedMessageOrigin
}

/** 채널 하나의 Claude 신호 대응. 넘긴 입력(uuid)만 프레임 목록으로 삽입을 판정한다. */
export class ClaudeAcpSignals {
  private readonly delivered = new Map<string, AcpContentBlock[] | undefined>()

  /** 하네스에 넘긴 입력. 이 uuid 가 main 프레임 목록에 처음 보일 때 삽입이다. */
  deliver(uuid: string, content?: AcpContentBlock[]): void {
    this.delivered.set(uuid, content)
  }

  /** UserPromptSubmit hook — 하네스가 입력을 받아 foreground 를 시작했다. */
  hook(): AcpLifecycleSignal[] {
    return [{ kind: 'running' }]
  }

  /** SDK 메시지 하나 → 신호. 순서: running → 넘긴 입력의 삽입 → 하네스 입력의 삽입 → 끝. */
  map(message: unknown, received: readonly ClaudeReceivedInput[] = []): AcpLifecycleSignal[] {
    const signals: AcpLifecycleSignal[] = claudeRunning(message) ? [{ kind: 'running' }] : []
    for (const id of claudeInsertedIds(message).filter((id) => this.delivered.has(id))) {
      signals.push({ kind: 'inserted', messageId: id, content: this.delivered.get(id) })
      this.delivered.delete(id)
    }
    for (const { uuid, text, origin } of received)
      signals.push({ kind: 'inserted', messageId: uuid, content: [{ type: 'text', text }], origin })
    const ended = claudeEnded(message)
    if (ended) signals.push({ kind: 'ended', ...ended })
    return signals
  }
}
```

### 목록 D — `app/src/agent/features/sessions/acp-shadow.ts`

```ts
// ACP 그림자 client(0347 · ADR-017) — 채널이 낸 `session/update` 를 판정에 쓰지 않고 기록만 한다.
// H4 가 세션 처리기를 ACP client 로 바꾸면 이 자리를 대신한다. 본문(입력 글)은 기록하지 않는다.

import { ACP_ORIGIN_META, type AcpClientPort } from '../../adapters/common/acp-port'
import { getLogger } from '../../../node/infra/log/registry'

export interface AcpShadowLog {
  info(event: string, data?: Record<string, unknown>): void
}

export function createAcpShadow(
  provider: string,
  log: AcpShadowLog = getLogger().child('acp')
): AcpClientPort {
  return {
    update({ sessionId, update }) {
      try {
        const data: Record<string, unknown> = { provider, sessionId, update: update.sessionUpdate }
        if (update.sessionUpdate === 'state_update') {
          data.state = update.state
          if (update.state === 'idle' && update.stopReason) data.stopReason = update.stopReason
        }
        if (update.sessionUpdate === 'user_message') {
          data.messageId = update.messageId
          const origin = update._meta?.[ACP_ORIGIN_META]
          if (origin && typeof origin === 'object' && 'kind' in origin) data.origin = origin.kind
        }
        log.info('acp.update', data)
      } catch {
        // 기록 실패는 채널을 멈추지 않는다.
      }
    }
  }
}
```

### 목록 E — `app/src/agent/adapters/claude/adapter.ts` (기준 `b38a3b7f6` 에 적용할 diff)

```diff
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index 7bd412a53..cb2e8d087 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -54,7 +54,10 @@ import { getTemporaryFilesPath } from '../../../node/infra/config/temp-path'
 import { formatAttachmentPromptBlock } from '../common/attachment-prompt'
 import { formatDiffRequirementsPrompt } from '../common/diff-requirements'
 import type { AdapterSpawnEnvPatch } from '../common/harness-config'
-import type { NativeHistoryRequest, NativeHistoryResult } from '../../../node/adapters/common/native-history'
+import type {
+  NativeHistoryRequest,
+  NativeHistoryResult
+} from '../../../node/adapters/common/native-history'
 import { recoveredPrompt, routeNativeSession } from '../../../node/adapters/common/recovery'
 import { isRiskyTool } from '../common/risky-tools'
 import { runtimeApprovalToolNames } from '../../../node/adapters/common/runtime-tool-policy'
@@ -88,6 +91,15 @@ import { buildEditPreview, nodeEditPreviewReader } from './edit-preview'
 import { claudeErrorClassifier, errorEvent } from './error-classifier'
 import { resolveClaudeExecutable, resolveClaudeExecutableIdentity } from './executable'
 import { ClaudeInputReceipts } from './input-receipts'
+import { ClaudeAcpSignals } from './acp-signals'
+import { createAcpLifecycle } from '../common/acp-lifecycle'
+import {
+  ACP_INTERNAL_ERROR,
+  AcpPortError,
+  acpPromptText,
+  type AcpAgentPort
+} from '../common/acp-port'
+import type { AcpPromptResponse } from '../../../shared/acp/v2'
 import { claudeToNormalized, type MapContext } from './map'
 import { readClaudeNativeHistory } from './native-history'
 import { claudeNativePaths } from '../../../node/adapters/claude/native-paths'
@@ -180,6 +192,8 @@ interface CanUseToolOptions {
   // readOnlyHint가 true가 아닌 runtime MCP 도구의 완전한 SDK 이름 집합. 미주입이면
   // 기존 위험 도구 정책만 적용한다.
   runtimeApprovalToolNames?: ReadonlySet<string>
+  // main 승인이 사용자 응답을 기다리기 시작·끝낼 때(ACP requires_action, 0347). 하위 에이전트 요청은 부르지 않는다.
+  onUserWait?: (key: string, waiting: boolean) => void
 }
 
 export function makeCanUseTool(
@@ -222,6 +236,19 @@ export function makeCanUseTool(
         isRiskyTool(toolName) ||
         opts.runtimeApprovalToolNames?.has(toolName) === true)
     const childRequest = options?.agentID !== undefined
+    const waitKey = options?.requestId ?? options?.toolUseID ?? randomUUID()
+    const ask = async (
+      action: PermissionAction,
+      waitSignal?: AbortSignal
+    ): Promise<ApprovalResolution> => {
+      if (childRequest || !opts.onUserWait) return requestApproval!(action, waitSignal)
+      opts.onUserWait(waitKey, true)
+      try {
+        return await requestApproval!(action, waitSignal)
+      } finally {
+        opts.onUserWait(waitKey, false)
+      }
+    }
     // 첫 await 전에 원래 main 턴 소유권을 잡는다. await 뒤 최신 턴 getter를 다시 읽지 않는다.
     const mainSignal = needsApproval && !childRequest ? opts.getMainApprovalSignal?.() : undefined
     const approvalSignal = mainSignal
@@ -236,7 +263,7 @@ export function makeCanUseTool(
       const questions = Array.isArray((input as { questions?: unknown }).questions)
         ? (input as { questions: AskQuestion[] }).questions
         : []
-      const res = await requestApproval(
+      const res = await ask(
         {
           kind: 'ask_question',
           request: { requestId: '', questions },
@@ -268,7 +295,7 @@ export function makeCanUseTool(
         ...files,
         narrative: childRequest ? undefined : opts.getPlanNarrative?.()
       })
-      const res = await requestApproval(
+      const res = await ask(
         {
           kind: 'plan_review',
           request: { requestId: '', plan: resolved.plan },
@@ -311,7 +338,7 @@ export function makeCanUseTool(
       requestApproval &&
       (isRiskyTool(toolName) || opts.runtimeApprovalToolNames?.has(toolName))
     ) {
-      const res = await requestApproval(
+      const res = await ask(
         {
           kind: 'tool_approval',
           toolName,
@@ -593,6 +620,13 @@ export class ClaudeAdapter implements SessionAdapter {
     ]
     if (req.recovery && req.promptUuid) req.recovery.onPrompt(req.promptUuid)
     const receipts = new ClaudeInputReceipts()
+    // ACP v2 에이전트 포트(0347) — 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
+    const lifecycle = createAcpLifecycle(req.acpClient, sessionId ?? '')
+    const acpSignals = new ClaudeAcpSignals()
+    for (const b of req.preludes ?? []) acpSignals.deliver(b.uuid, [{ type: 'text', text: b.text }])
+    if (req.promptUuid !== undefined)
+      acpSignals.deliver(req.promptUuid, [{ type: 'text', text: req.text }])
+    const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
     const checkInitial = !!this.extensionControl || !!startup.targets.length
     if (!checkInitial) for (const item of initialInputs) receipts.submitted(item.content, item.uuid)
     const input = createSessionInputStream(checkInitial ? [] : initialInputs)
@@ -756,6 +790,7 @@ export class ClaudeAdapter implements SessionAdapter {
                   responseScope++
                 }
                 receipts.prompt(input)
+                for (const signal of acpSignals.hook()) lifecycle.apply(signal)
               }),
               // 턴 종료(Stop) — git 변경 목록 싱크의 유일한 계기다(0211 ΔV6 D-115, §10 EP-46 ①).
               makeTurnEndHook((input) => {
@@ -786,6 +821,10 @@ export class ClaudeAdapter implements SessionAdapter {
                   // 입력에 싣지 않는 모델에서 우측 패널이 다시 빈다.
                   getPlanNarrative: () => ctx.lastAssistantText,
                   getPlanFiles,
+                  onUserWait: (key, waiting) =>
+                    lifecycle.apply(
+                      waiting ? { kind: 'blocked', key } : { kind: 'unblocked', key }
+                    ),
                   ...(isSubagentBlocked ? { isSubagentBlocked } : {})
                 })
               }
@@ -877,6 +916,7 @@ export class ClaudeAdapter implements SessionAdapter {
       capturedOutputs.length = 0
       input.close()
       receipts.close()
+      lifecycle.close()
       handle.close?.()
     }
 
@@ -967,6 +1007,9 @@ export class ClaudeAdapter implements SessionAdapter {
             observeClaudePluginNames(msg.plugins ?? [])
             resources.observePlugins(msg.plugins ?? [])
             resources.observeCommands(msg.slash_commands ?? [])
+            const mainInit = !('parent_tool_use_id' in msg) || msg.parent_tool_use_id == null
+            if (mainInit && typeof msg.session_id === 'string' && msg.session_id)
+              lifecycle.bind(routeSessionId(msg.session_id))
           }
           const provider = backgroundMapper.map(msg, ctx.sessionId)
           if (!provider) continue
@@ -1074,6 +1117,12 @@ export class ClaudeAdapter implements SessionAdapter {
           // 드레인이 [구분선 → 요약] 순서를 만든다.
           events.push(...drainCompactSummaries())
           events.push(...drainTurnEnded())
+          const received = events.flatMap((event) =>
+            event.type === 'input.received' && event.uuid
+              ? [{ uuid: event.uuid, text: event.text, origin: event.origin }]
+              : []
+          )
+          for (const signal of acpSignals.map(msg, received)) lifecycle.apply(signal)
           yield { sequence: sequence++, events, providerEvents: provider.events }
         }
         const summaries = [
@@ -1097,6 +1146,11 @@ export class ClaudeAdapter implements SessionAdapter {
             phase: 'sendMessage'
           })
           const event = errorEvent(classified, ctx.sessionId)
+          lifecycle.apply({
+            kind: 'ended',
+            stopReason: 'error',
+            error: { code: ACP_INTERNAL_ERROR, message: classified.message }
+          })
           // The iterator itself failed during this submitted response, rather than replaying
           // a provider terminal. A queued/rolled-back input still lacks a committed owner.
           if (submittedPrompt) event.responseInputIds = [submittedPrompt]
@@ -1177,6 +1231,8 @@ export class ClaudeAdapter implements SessionAdapter {
         }
         return admitInput(
           () => {
+            if (next.promptUuid !== undefined)
+              acpSignals.deliver(next.promptUuid, [{ type: 'text', text: next.text }])
             const pushed = pushInput(batchContent(next), next.promptUuid)
             if (pushed) submittedPrompt = next.promptUuid
             return pushed
@@ -1198,10 +1254,45 @@ export class ClaudeAdapter implements SessionAdapter {
       // `cancel_queued:true` 는 공개 `interrupt()` 시그니처에 인자가 없어 도달 불가하므로
       // (`sdk.mjs` 가 `{subtype:"interrupt"}` 하드코딩) 잔여 취소는 이 경로로 할 수 없다.
       interrupt: async () => {
+        lifecycle.cancelRequested()
         const res = await handle.interrupt()
         if (!res || !Array.isArray(res.still_queued)) return undefined
         return { stillQueued: res.still_queued.filter((u): u is string => typeof u === 'string') }
       },
+      acp: {
+        prompt: (request) => {
+          const key = request.idempotencyKey ?? undefined
+          const known = key !== undefined ? promptKeys.get(key) : undefined
+          if (known) return known
+          const uuid = randomUUID()
+          const done = (async (): Promise<AcpPromptResponse> => {
+            const text = acpPromptText(request.prompt)
+            acpSignals.deliver(uuid, request.prompt)
+            const outcome = await admitInput(() => {
+              const pushed = pushInput(batchContent({ text }), uuid)
+              if (pushed) submittedPrompt = uuid
+              return pushed
+            })
+            if (outcome.kind !== 'accepted')
+              throw new AcpPortError({
+                code: ACP_INTERNAL_ERROR,
+                message: `prompt 를 넘기지 못했다: ${outcome.kind}`
+              })
+            return lifecycle.inserted(uuid)
+          })()
+          if (key !== undefined) {
+            promptKeys.set(key, done)
+            done.catch(() => {
+              if (promptKeys.get(key) === done) promptKeys.delete(key)
+            })
+          }
+          return done
+        },
+        cancel: async () => {
+          lifecycle.cancelRequested()
+          await handle.interrupt()
+        }
+      } satisfies AcpAgentPort,
       setModel: (model) => handle.setModel(modelForCli(model, contextEnv, settings?.model)),
       // 서브에이전트 단위 중단 — task_started/notification 의 task_id 로 stopTask.
       stopTask: (taskId) => handle.stopTask(taskId),
```

### 목록 F — `app/src/agent/features/sessions/session-runtime.ts`

```diff
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index fed222224..37fba7ac7 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -18,6 +18,8 @@ import {
 } from '../../contracts/session-state'
 import { reportError } from '../../../node/infra/error-report'
 import { getLogger } from '../../../node/infra/log/registry'
+import type { AcpClientPort } from '../../adapters/common/acp-port'
+import { createAcpShadow } from './acp-shadow'
 
 // 프레임 위임 키 — **채널보다 짧은 수명(체인·턴)을 캡처한 콜백의 정본 목록**이다. 채널은 체인보다
 // 오래 살므로 이 콜백들은 spawn 시점 값으로 굳으면 안 되고, 매 send/listen 마다 갈아끼워야 한다.
@@ -280,7 +282,9 @@ export class SessionRuntime implements ManagedRuntime {
 
   constructor(
     private readonly adapter: RuntimeSessionAdapter,
-    private readonly closePolicy: ClosePolicy = 'persistent'
+    private readonly closePolicy: ClosePolicy = 'persistent',
+    // 채널의 ACP client(0347). 기본은 그림자 기록기 — H4 가 세션 처리기로 바꾼다.
+    private readonly acpClient: AcpClientPort = createAcpShadow(adapter.id)
   ) {}
   // Persistent 정책 핸들만 idle 보존·cross-turn 재사용 대상(Supervisor.releaseRuntime 판정).
   get reusable(): boolean {
@@ -947,7 +951,8 @@ export class SessionRuntime implements ManagedRuntime {
       getMainApprovalSignal: () =>
         channelSignal.aborted ? channelSignal : this.mainApprovalSignal,
       ...wrapped,
-      runtimeToolContext: this.runtimeToolContext ?? undefined
+      runtimeToolContext: this.runtimeToolContext ?? undefined,
+      acpClient: this.acpClient
     }
   }
```

### 목록 G — `app/src/node/adapters/common/types.ts`

```diff
diff --git a/app/src/node/adapters/common/types.ts b/app/src/node/adapters/common/types.ts
index b8e44d755..b5b0d139e 100644
--- a/app/src/node/adapters/common/types.ts
+++ b/app/src/node/adapters/common/types.ts
@@ -66,6 +66,8 @@ export interface LiveTurn {
   // 반영해 **나중에 전량 전환을 열 수 있게** 남기는 것이다. 이번 범위는 단건뿐이다 — 전량은
   // Bash 까지 옮겨 TaskXXX 경계를 벗어난다(0212 D-020).
   backgroundTask(toolUseId?: string): Promise<boolean>
+  // ACP v2 에이전트 포트(0347 · ADR-017). 구현한 채널만 둔다 — 세션 처리기는 H4 부터 이것만 부른다.
+  acp?: import('../../../agent/adapters/common/acp-port').AcpAgentPort
 }
 
 export interface CompleteRequest {
```

### 목록 H — `app/src/agent/adapters/common/turn.ts`

```diff
diff --git a/app/src/agent/adapters/common/turn.ts b/app/src/agent/adapters/common/turn.ts
index e5cef23da..b6fc6d243 100644
--- a/app/src/agent/adapters/common/turn.ts
+++ b/app/src/agent/adapters/common/turn.ts
@@ -235,6 +235,9 @@ export interface TurnRequest {
   // 스폰 턴 프롬프트의 소비 상관키(0067 AC6) — TurnContinuation.promptUuid 와 대칭.
   // 소비 확정 앵커는 응답 시작(첫 모델 출력, 0069 — echo 불요, coordinator 소유).
   promptUuid?: string
+  // ACP v2 client 쪽(0347 · ADR-017) — 채널이 하네스 신호로 만든 `session/update` 를 받는다. Runtime 이
+  // spawn 에만 싣는다. 미주입이면 어댑터는 갱신을 버린다.
+  acpClient?: import('./acp-port').AcpClientPort
   // 스폰 시 본 프롬프트 *앞에* 선적재할 이월 배치(0067 — 채널 사망 후 잔여 pending 재전달).
   // 각 배치는 자기 uuid 의 개별 user 메시지로 주입되고, 프롬프트와 함께 응답 시작에서
   // 개별 배치로 커밋된다(버블 구조 보존, 0069).
```

### 목록 I — `app/scripts/ui-thread-rules.mjs`

```diff
diff --git a/app/scripts/ui-thread-rules.mjs b/app/scripts/ui-thread-rules.mjs
index 3c1ca93d7..5fe2d77cd 100644
--- a/app/scripts/ui-thread-rules.mjs
+++ b/app/scripts/ui-thread-rules.mjs
@@ -943,6 +943,10 @@ export const ALLOWED = {
       {
         file: 'scripts/policy/session-publisher-adr.test.ts',
         reason: 'ADR-016 ↔ 현재 상태 문서의 경로·버스 서술 대조(0346 AT-02)'
+      },
+      {
+        file: 'scripts/policy/acp-agent-port-adr.test.ts',
+        reason: 'ADR-017 ↔ 목록·라우팅·용어집·정규화 계층 문서의 에이전트 포트 대조(0347 AT-03)'
       }
     ],
     // 실제 CLI·SDK 통합 — 에이전트와 데이터가 한 프로세스 안에서 실제로 맞물려야 성립한다.
@@ -951,6 +955,11 @@ export const ALLOWED = {
         file: 'scripts/e2e/artifact-sdk-live.test.ts',
         reason: '실제 SDK·CLI 평가(opt-in) — 에이전트 발행기·어댑터와 데이터 기록기를 함께 조립'
       },
+      {
+        file: 'scripts/e2e/claude-acp-port.cli.integration.test.ts',
+        reason:
+          '실제 번들 Claude CLI 통합 — 에이전트 포트의 삽입·상태 갱신과 prompt·cancel 실측(0347 AT-01)'
+      },
       {
         file: 'scripts/e2e/claude-context-window.cli.integration.test.ts',
         reason:
```

### 테스트 가능성

- 순수 파일: 목록 A~C — electron·SDK 의존 없음. Claude 프레임은 `unknown` 으로 읽는다(SDK 타입 import 없음).
- 기존 메커니즘 재사용: `ClaudeInputReceipts` 의 `input.received` 확정을 하네스 입력의 정본으로 쓴다 — 같은 대조(hook 과 wire 의 합류)를 다시 만들지 않는다.
- 순서 관측: client `update` 와 배치를 한 시간줄에 적는다(AT-01 · UT).

## 12. End-to-end 영향

```text
하네스 → 대응(acp-signals) → 수명 기계(acp-lifecycle) → acpClient.update → 그림자 기록기(로그)
                                                   └→ prompt 응답(H4 세션 처리기가 받는다)
```

- producer 기준: 수명 기계가 ACP v2 값(`shared/acp/v2.ts` 타입)만 만든다. 확장은 `_meta` 키 하나(D-005).
- consumer 파생 규칙: 이번에는 기록만 한다. H4 는 `user_message` 로 귀속하고 `state_update` 로 구간을 자른다 — 그 규칙은 H4 가 정한다.
- 합성값 우회: 없음 — 창·데이터 호스트는 지금의 `NormalizedEvent` 만 받는다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `SessionRuntime` 생성자 3번째 인자(기본 그림자 기록기) | 생성 자리 1곳(`runtime-entry.ts:57`) · 시험의 `new SessionRuntime(adapter[, policy])` 는 기본값을 받는다 | AC7·AC8 |
| `wrapRequest` 의 `acpClient` | spawn 요청마다 실린다 — 어댑터가 읽지 않으면 영향 없음(mock · 0348 전의 OpenCode) | AC7 |
| `LiveTurn.acp`(선택) | `routeNativeSession` 은 `...live` 로 넘긴다(`app/src/node/adapters/common/recovery.ts:6-7`) | AC1 |
| `makeCanUseTool` 의 `onUserWait`(선택) | 미주입이면 지금과 같다 — 기존 시험 그대로 | AC8 |

## 13. Lifecycle / 오류 / 정리

- 생성: 채널마다 수명 기계 하나(`createAcpLifecycle(req.acpClient, 세션 id)`). Claude 는 이어쓰기면 처음부터, 새 세션이면 main init 에서 `bind` 한다(0348 의 OpenCode 는 세션이 정해질 때).
- 취소: `interrupt()`·`acp.cancel` → `cancelRequested()` → 기존 중단. 하네스가 끝을 보내면 idle(cancelled).
- 종료: 채널 `close()` → 수명 기계 `close()`(진행 중이면 idle(cancelled) · 기다리던 prompt -32800). 스트림 실패(중단 아님) → idle(error, -32603) 뒤 닫힘.
- retry/partial: `prompt` 가 넘기기 전에 실패하면(채널 닫힘 · 입장 거부) 오류로 거부하고 키를 비운다.
- 다중 저장소 쓰기: 해당 없음 — 산출물은 로그뿐이다. 문서 산출의 판정 사본: plan · 보드(INDEX) 둘.

## 14. 성능 / 상한 / 최적화

- 새 출력: 하네스 프레임마다 수명 신호 0~(삽입 수 + 2)개 · 갱신은 상태 전이·삽입마다 하나 — 본문 조각은 갱신을 만들지 않는다(H3b 전).
- 기록 량: 구간마다 로그 3~5줄(running · user_message · requires_action/running · idle).
- 메모리: 대응의 `delivered` 는 삽입되면 지운다. 수명 기계의 `seen`(삽입된 messageId)은 채널 수명 동안 자란다 — 세션 입력 수만큼이다.

## 15. 외부 구현 포트 / 문서 계약

- 외부가 구현할 port: 없음 — 후속 handoff(H3b·H4)가 이 계약을 쓴다.
- shape 검증: 포트 값은 `shared/acp/v2.ts` 타입으로만 만든다(타입 검사) · ST-01·IT 가 갱신 모양을 그대로 대조한다.
- semantics 검증: 삽입 뒤 응답 · cancel 은 cancelled · 닫기 -32800 · text 밖 -32602 — ST-01 · AT-01.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| ACP 는 에이전트 포트에서만 · 호스트 간은 Orcinus orca 규약 | ADR-015 결정 2 | §9 TO-BE | 유지 |
| 세션 이벤트 출구는 발행기 하나 | ADR-016 | §9 — 그림자 기록기는 출구가 아니다(로그만) | 유지 |
| `NormalizedEvent` 퇴역은 H5 | 0345 D-007·D-012 | §6 비범위 | 유지 |
| hook 은 관찰만 | ADR-014 | 해당 없음(H6) | 유지 |
| 응답 중 입력은 로컬 보류 · pushTurn 은 유휴 채널에서만 | `adapter.ts` 스트리밍 입력 주석 · 0143 | §5 동시 입력 · D-010 | 유지 — 포트 prompt 는 H4 전까지 시험만 부른다 |
| 중단 영수증 `still_queued` 의미 | 0151 AC10 · `turn.ts` `InterruptReceipt` | D-011 | 유지 — 같은 사실을 ACP 경계로 적는다 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| Claude init·status 의 uuid 목록이 공개 타입 밖이다 | AT-01 이 CLI 갱신 때 깨져 알린다. 없어지면 stream·assistant·result 의 문서화된 필드로 늦게라도 삽입한다(대응이 프레임 종류를 가리지 않는다) |
| 실제 CLI 시험의 시간 흔들림 | 접힘 장면은 첫 본문을 본 뒤 넘기고 도구 라운드가 접힘 자리를 만든다 — 시제품에서 3회 연속 통과(§19) |
| 이 PC 의 `node_modules` 가 잠금 판보다 낮다(SDK 0.3.296) | 게이트 전 `npm ci` 로 잠금 판(0.3.337)을 맞춘다 — 시제품 AT 는 0.3.296 에서도, 실측은 0.3.337 로 했다 |
| 그림자 로그 량 | 구간마다 몇 줄 — 본문 없음 |

- 되돌리기 어려운 결정: 확장 키 `com.orcinus-orca/origin`(D-005) · 포트 메서드 이름(D-003). 아직 저장·전송되지 않아 H5 전까지 ΔV 로 바꿀 수 있다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 새 파일: `app/src/agent/adapters/common/acp-port.ts` · `acp-lifecycle.ts` · `app/src/agent/adapters/claude/acp-signals.ts` · `app/src/agent/features/sessions/acp-shadow.ts` · UT 5파일(§11 UT 표) · 보호 사본 5파일.
- 바꾸는 파일: `app/src/agent/adapters/claude/adapter.ts` · `app/src/agent/features/sessions/session-runtime.ts` · `app/src/node/adapters/common/types.ts` · `app/src/agent/adapters/common/turn.ts` · `app/scripts/ui-thread-rules.mjs`.
- 문서: `docs/decisions/017-acp-agent-port.md`(새 — Claude·OpenCode 대응 결정 · 확장 이름 · 경계 · 그림자) · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/GLOSSARY.md`(에이전트 포트 행) · `docs/arch/backend/provider-runtime.md`(포트 절).

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 포트 계약 · 수명 기계 · Claude 대응 | VP-08 UT 약 5s · VP-04 ST 4.2s · VP-05 IT 4.2s | C1 28 + M1·M2·M3 · C2 39 + M4 · C4 1 + M5 = 73 × 4.4s ≈ 321s | ≈ 335s | 350s |
| T2 — Claude 배선 · prompt/cancel · 그림자 · 회귀 | VP-09 UT 약 5s · VP-06 IT 4.7s · VP-10 IT 9.8s · VP-01 AT 15.3~15.9s | C5 6 + C6 29 + M6·M7 = 37 × 4.4s ≈ 163s | ≈ 198s | 210s |
| T3 — ADR-017 · 문서 · 등록 | VP-03 AT 약 4.5s | — | ≈ 5s | 40s |
| 전체 | | 변이 110 | **≈ 538s** | **600s** |

- 측정 방법: 시제품(§11 목록)을 작업 트리에 두고 `gate.mjs 0347 --task T1` 을 돌렸다 — 변이 하나 4.2~4.6s(vitest 프로세스 시작이 대부분). pair 는 실제 실행 시간이다(AT-01 3회). 항 변이 수는 `gate.mjs 0347 --dry-run`(C1 28 · C2 39 · C4 1 · C5 6 · C6 29).
- 예산을 넘던 안: 두 하네스를 한 handoff 에 담은 첫 안은 순수 작업 T1(수명 기계 44 · Claude 대응 62 · OpenCode 대응 43 · 포트 1)만으로 변이 149개 963초였고, 두 채널 배선(약 80)이 더 있었다. 하네스로 나누고(D-001, OpenCode → 0348) 수명 기계(항 44 → 28)·Claude 대응(62 → 39)을 같은 동작으로 줄였다. 그림자 기록기는 비핵심으로 뺐다(§10 MD-07).
- 남는 여유는 약 60초다. 게이트가 예산을 넘으면 설계 결함이다 — 구현자는 PLAN_GAP 으로 보고한다.

### gate.json

`gate.json` 이 정본이다(보호 시험 5 · pair 8 · 핵심 자리 5 · 등록 변이 7 · 작업 3). 요지:

| 핵심 자리 | 파일:줄 | oracle |
|---|---|---|
| C1 | `src/agent/adapters/common/acp-lifecycle.ts:1-143` | ST-01 사본 · `common/acp-lifecycle.test.ts` |
| C2 | `src/agent/adapters/claude/acp-signals.ts:1-90` | IT-01 사본 · `claude/acp-signals.test.ts` |
| C4 | `src/agent/adapters/common/acp-port.ts:1-81` | ST-01 사본 · `common/acp-port.test.ts` |
| C5 | `src/agent/adapters/claude/adapter.ts:239-251` | `claude/adapter.acp-port.test.ts` |
| C6 | `src/agent/adapters/claude/adapter.ts:620-1300`(이번 라운드 바뀐 줄만 변이) | `claude/adapter.acp-port.test.ts` |

| 등록 변이 | 자리 | 무엇을 맞바꾸나 |
|---|---|---|
| M1 | 수명 기계 해소 | 마지막 해소 → running 을 requires_action 으로 |
| M2 | 수명 기계 끝 | cancel 조건 뒤집기 |
| M3 | 수명 기계 cancel | idle 에서도 cancel 흔적을 남기기 |
| M4 | Claude 끝 이유 | max_tokens ↔ refusal |
| M5 | 오류 코드 | -32800 ↔ -32602 |
| M6 | Claude 배선 | 프레임 신호를 배치 뒤로(삽입이 본문 뒤로 밀림) |
| M7 | Claude 배선 | 승인 대기 시작·끝 맞바꿈 |

### 19-B. §10 자리 census

```text
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n 'lifecycle\.(apply|bind|cancelRequested|inserted|close)\(|acpSignals\.|acpClient|acpPromptText|onUserWait|AcpPortError|ACP_[A-Z_]+|createAcpShadow|\bacp:' app/src/agent app/src/node -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites app/src/agent/adapters/common/acp-lifecycle.ts:1-143,app/src/agent/adapters/claude/acp-signals.ts:1-90,app/src/agent/adapters/common/acp-port.ts:1-81,app/src/agent/adapters/claude/adapter.ts:239-251,app/src/agent/adapters/claude/adapter.ts:620-1300 \
  --excluded app/src/agent/features/sessions/acp-shadow.ts:25,app/src/agent/features/sessions/session-runtime.ts:287,app/src/agent/features/sessions/session-runtime.ts:955
```

- 시제품 트리 결과: 검색 53줄 · 운반 후보 36 · 목록 42 · 제외 3 · **미분류 0** · 목록만 0.
- 제외 사유: `acp-shadow.ts:25` 출처 종류 기록(비핵심 — MD-07, UT 가 잠금) · `session-runtime.ts:287·955` 기본 client 와 spawn 요청 싣기(값을 바꾸지 않는 배선 — IT-03 이 잠금).
- 술어에서 뺀 것: 셸 수명 이벤트의 `this.lifecycle.*`(`bootstrap.ts` · OpenCode `instance-lifecycle.ts`)는 ACP 수명 기계가 아니다 — 메서드 이름으로 좁혔다.

### 19-C. 보호 시험 실패 확인

- HEAD `b38a3b7f6`(시제품 없음)에 원본 5파일을 사본 위치로 복사해 돌렸다: 5파일 모두 실패 — ST-01·IT-01·AT-01 은 모듈 없음, IT-03 2사례 실패(client 가 실리지 않음), AT-03 3사례 실패(ADR-017 없음). 사본은 지웠다.
- 시제품 트리: ST-01 12 · IT-01 8 · IT-03 2 · AT-01 4 통과(AT-01 3회 연속), AT-03 은 문서가 없어 실패(구현자 몫).
- lint: 원본 5파일을 앱 prettier 설정으로 맞췄고 사본 위치에서 `eslint --no-fix` 경고·오류 0. `check-test-budgets.mjs` 통과 · `check-ui-thread.mjs` 는 등록(목록 I) 뒤 통과.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`. 게이트 전에 `npm ci` 로 잠금 판 SDK(0.3.337)를 맞춘다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · `node scripts/check-ui-thread.mjs` · `node scripts/check-test-budgets.mjs`. CI 는 GitHub Actions.
- 사람 실기: 없음.

### 19-D. ΔV1 — 구현 r1 PLAN_GAP 정정

판정: 세 건 모두 설계 결함이다 — 고친다. 구현 r1(`72022aef6`)의 코드 결함은 없다.

| # | PLAN_GAP | 원인(관측) | 정정 |
|---|---|---|---|
| 1 | AT-01 실행 중 입력 장면이 r1 실행 PC 에서 실패 | 가짜 모델이 도구 호출을 첫 본문 바로 뒤에 낸다. 빠른 PC 에서 CLI 가 도구 라운드를 마친 뒤 입력이 닿아 다음 턴이 됐다 — 접힘 시점 경쟁. 구현자 실측: 도구 호출 앞 지연 150·300·400ms 에서 같은 코드가 통과 | D-018 — `Reply.holdTool` 로 도구 호출 블록을 붙잡고, 시험이 `acp.prompt` 를 부른 뒤 `pause(scaleMs(200))` 후 푼다. 이 PC(SDK 0.3.296)에서 2회 연속 4/4 통과(16.3·16.8s) |
| 2 | T1 485s > 350s | `r1.json` 변이별 시간: 수명 기계 변이 6개(`104-nullish1` 120.9s · `125-if1` · `126-if1` · `128-spread1` · `128-nullish2` · `139-spread1` 각 약 60.9s)가 응답 promise 를 영영 두고, oracle 이 그 promise 를 직접 await 해 시험 시간 초과까지 기다렸다. 나머지 67개는 개당 0.7~0.9s | D-017 — ST-01 원본을 `settle` 로 고쳤다(두 사례). 같은 6변이를 ST-01 만으로 다시 돌리면 4개는 바로 red, `128-*` 2개(같은 id 를 기다리는 prompt 둘)는 ST-01 밖이라 green — 구현자 UT 가 잡는다(아래 구현자 할 일) |
| 3 | 동치 후보 `acp-lifecycle.ts:90-or2` · `:135-if1` | 닫힌 뒤 `bind`·두 번째 `close` 는 관측 차이가 없다 — 맞다 | D-019 — 코드에서 지운다(목록 B ΔV1). 항 28 → 25 |

**목록 B ΔV1** — `app/src/agent/adapters/common/acp-lifecycle.ts`(r1 에 적용할 diff):

```diff
diff --git a/app/src/agent/adapters/common/acp-lifecycle.ts b/app/src/agent/adapters/common/acp-lifecycle.ts
index 87c651d6e..bfd0269df 100644
--- a/app/src/agent/adapters/common/acp-lifecycle.ts
+++ b/app/src/agent/adapters/common/acp-lifecycle.ts
@@ -87,7 +87,7 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
       return state
     },
     bind(id) {
-      if (closed || !id) return
+      if (!id) return
       bound = id
       for (const update of held.splice(0)) send(update)
     },
@@ -132,7 +132,6 @@ export function createAcpLifecycle(client?: AcpClientPort, sessionId = ''): AcpL
       cancelling = state !== 'idle'
     },
     close() {
-      if (closed) return
       end('cancelled')
       closed = true
       held.length = 0
```

- ST-01 + 구현자 UT(r1) 28/28 통과(목록 B ΔV1 적용 트리 · 설계 턴 실행 뒤 되돌림). 등록 변이 M1~M3 원문은 그대로다.

**gate.json ΔV1**: C1 `lines` `1-143` → `1-142`(목록 B ΔV1 뒤 파일 길이). 그 밖은 그대로다 — 변이·작업 예산 유지.

**시간 분배 ΔV1**

| 작업 | 변이 | 이 PC(개당 약 4.3s — oracle 1회 실행 4.15·4.30s) | r1 실행 PC(개당 0.8s) | 예산 |
|---|---|---|---|---|
| T1 | C1 25 + C2 39 + C4 1 + M1~M5 = 70 | ≈ 301s + pair 3 × 4.3s ≈ 314s | ≈ 60s | 350s |
| T2 | 37(변경 없음) | ≈ 194s(§19 표) | — | 210s |
| T3 | — | ≈ 5s | — | 40s |
| 전체 | 107 | **≈ 513s** | | **600s** |

- 처음 계산(§19)의 개당 비용은 맞았다 — 초과는 멈춘 변이 때문이다. D-017 이 멈춤을 없앤다.

**구현자 할 일(r1.1)**

1. 보호 시험 사본 두 개(`acp-lifecycle.stages.test.ts` ST-01 · `claude-acp-port.cli.integration.test.ts` AT-01)는 이 설계 커밋이 새 원본과 맞췄다 — 사본은 원본과 같아야 한다는 훅 규칙 때문이다. 다시 복사하지 않는다.
2. 목록 B ΔV1 을 적용한다.
3. D-017 을 oracle UT 에 적용한다 — `common/acp-lifecycle.test.ts` 의 응답 await(r1 기준 31·43·51·148·156줄)와 `claude/adapter.acp-port.test.ts` 의 prompt 응답 await 를 `settle` 판정으로 바꾼다. `settle` 은 ST-01 원본의 것을 옮겨 쓴다.
4. T1 → T2 → T3 게이트를 돈다. `Criteria-Met` 은 게이트 결과의 통과 AC 시험 수 / AC 총수(8)다.

- 구현자 보고의 "미확인" 항목: 설계 턴이 r1 트리에서 `check-test-budgets.mjs`(18 real-git suites ok · all budget sites scaled)와 `check-ui-thread.mjs`(OK)를 돌렸다 — 통과.
- 보호 시험 실패 확인(ΔV1): ST-01 새 원본은 r1 코드에서 12/12 통과하고 멈춤 변이 4개를 바로 잡는다. AT-01 새 원본은 r1 코드에서 4/4 통과한다(바꾼 것은 가짜 모델의 시점뿐).

### 19-E. ΔV2 — 구현 r1.1 PLAN_GAP 정정

판정: 동치 후보 5건 중 3건은 동치(등록), 1건은 동치이지만 코드에서 지우고, 1건은 **동치가 아니다**(설계 공백 — D-020). r1.1 의 다른 결과는 그대로다 — 게이트 131s/600s · 보호 5/5 · pair 8/8 · 변이 107 중 red 102(`evidence/gate/r1.1.md`).

| 생존 변이 | 판정 | 근거(코드) | 처리 |
|---|---|---|---|
| `TM-adapter.ts:624-nullish2` | 동치 | `sessionId` 가 `null` 이어도 수명 기계의 `bound` 가 거짓이라 `''` 와 같은 길(모아 두기 → `bind` 때 보냄)을 탄다. `?? ''` 는 `string` 타입만 맞춘다 | `gate.json equivalents` |
| `TM-adapter.ts:1010-or1` | 동치 | 속성이 없으면 `msg.parent_tool_use_id == null` 이 `undefined == null` 로 참 — 원식과 같다. `in` 검사는 SDK 메시지 합집합의 타입 좁히기다 | `gate.json equivalents` |
| `TM-adapter.ts:1265-ternary1` | 동치 | `promptKeys` 는 키가 있을 때만 넣으므로 `get(undefined)` 은 늘 `undefined`. 삼항은 `Map<string, …>.get` 의 인자 타입을 맞춘다 | `gate.json equivalents` |
| `TM-adapter.ts:1011-and4` | 동치 — 코드에서 지운다 | `bind('')` 는 수명 기계가 무시하고(`if (!id) return`), `routeSessionId('')` 가 세션 id 를 돌려주는 경우 그 값은 이미 `bound` 다. 타입에도 쓰이지 않는다 | D-021 — 목록 E ΔV2 |
| `TM-adapter.ts:1121-and4` | **동치 아님** | uuid 없는 `input.received` 가 실제 경로로 온다: 출처 있는 wire 합성 사용자 메시지는 uuid 가 있을 때만 그 값을 싣고(`app/src/agent/adapters/claude/map.ts:714-731`), SDK 사용자 메시지의 `uuid` 는 선택 필드다. 영수증 대조는 `input.received` 를 uuid 없이 그대로 넘긴다(`input-receipts.ts:130`). 원식은 이 입력을 ACP 에서 조용히 빠뜨린다 — D-008 위반 | D-020 — 목록 E ΔV2(새 id) + 구현자 UT |

**목록 E ΔV2** — `app/src/agent/adapters/claude/adapter.ts`(r1.1 에 적용할 diff · prettier·typecheck 확인 · 줄 번호 그대로):

```diff
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index cb2e8d087..6d48d9fee 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -1008,7 +1008,7 @@ export class ClaudeAdapter implements SessionAdapter {
             resources.observePlugins(msg.plugins ?? [])
             resources.observeCommands(msg.slash_commands ?? [])
             const mainInit = !('parent_tool_use_id' in msg) || msg.parent_tool_use_id == null
-            if (mainInit && typeof msg.session_id === 'string' && msg.session_id)
+            if (mainInit && typeof msg.session_id === 'string')
               lifecycle.bind(routeSessionId(msg.session_id))
           }
           const provider = backgroundMapper.map(msg, ctx.sessionId)
@@ -1118,8 +1118,8 @@ export class ClaudeAdapter implements SessionAdapter {
           events.push(...drainCompactSummaries())
           events.push(...drainTurnEnded())
           const received = events.flatMap((event) =>
-            event.type === 'input.received' && event.uuid
-              ? [{ uuid: event.uuid, text: event.text, origin: event.origin }]
+            event.type === 'input.received'
+              ? [{ uuid: event.uuid ?? randomUUID(), text: event.text, origin: event.origin }]
               : []
           )
           for (const signal of acpSignals.map(msg, received)) lifecycle.apply(signal)
```

**gate.json ΔV2**: `equivalents` 에 `TM-adapter.ts:624-nullish2` · `TM-adapter.ts:1010-or1` · `TM-adapter.ts:1265-ternary1` 을 근거와 함께 넣는다. 핵심 자리·변이·예산은 그대로다.

**구현자 할 일(r1.2)**

1. 목록 E ΔV2 를 적용한다(두 줄).
2. `claude/adapter.acp-port.test.ts` 에 다음 입력 칸을 더한다 — ΔV2 로 생긴 항과 바뀐 조건을 잡는다.

| 입력 | 기대 | 잡는 변이 |
|---|---|---|
| 출처 있는 wire 합성 사용자 메시지(`isSynthetic: true` 또는 `origin`) — **uuid 있음** | 그 `user_message` 의 messageId 가 wire uuid 와 같다 | `1122-nullish1` |
| 같은 메시지 — **uuid 없음** | `user_message` 하나 · messageId 가 비지 않은 문자열 · 출처 `_meta` 있음 | `1122-nullish2` · `1121-ternary2` |
| `input.received` 가 아닌 이벤트만 있는 배치(예: 본문 조각) | 하네스 입력 `user_message` 없음 | `1121-ternary1` |
| 하위 에이전트(`parent_tool_use_id` 있음)의 `system/init` | 세션을 정하지 않는다(갱신이 그 id 로 나가지 않음) | `1011-and2` |
| main `system/init` 의 `session_id` 가 문자열이 아님(예: 숫자) | 세션을 정하지 않는다 | `1011-and3` |

3. 전체 게이트를 돈다. 남는 green 은 위 동치 3건뿐이어야 한다.

## READY self-review

- [x] Decision Ledger 가 0345·0346 결정을 보존하고 0345 D-014 가 맡긴 묶음·대응·이름을 정했다(D-003·D-005·D-008·D-009).
- [x] Part I 만 읽어도 완료 상태가 이해되고, 각 동작이 AC·Technical Design 에 이어진다.
- [x] AS-IS·TO-BE 가 같은 축이고 Delta 가 파일·AC 에 이어진다.
- [x] 하네스 신호는 실측했고(§8 표 M), ACP 규칙은 원문을 읽었다(표 S). 앵커는 코드에서 다시 찾았다(표 A).
- [x] 각 AC 가 동작 기준·보호 시험·프로덕션 경로를 갖는다.
- [x] Baseline V 이고 NEW 노드마다 REQUIRED pair, 영향받는 INHERITED 노드에 REGRESSION pair 가 있다.
- [x] 보호 시험 원본이 `tests/` 에 있고 HEAD 에서 실패한다(§19-C · 설계 커밋에 사본 없음).
- [x] §10 census 미분류 0, 핵심 자리마다 원문 인용과 좁은 oracle, 규칙 칸마다 UT 입력 칸(표 C · UT 표).
- [x] 시간 분배 합 ≈ 538초 ≤ 600초(이 PC 실측) · `gate.mjs 0347 --dry-run` 이 시제품 트리에서 형식 오류 없이 읽는다(핵심 자리 파일이 없는 HEAD 에서는 항 변이를 셀 수 없어 멈춘다 — 구현 뒤 정상).
- [x] 선언 경계는 실측한 것만 적었다(§10).
- [x] 부팅·등록 변경의 소비처(§12), producer/consumer 의미, one-way door(§17)를 확인했다.
- [x] INDEX `## 새 handoff 후보` 의 H3 행을 승격하고 0348·H3b 행을 더했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 `app/AGENTS.md` 와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조를 §3 갱신 메모에 적었다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

**판정: PLAN_GAP — IMPL_DONE 으로 넘기지 않는다.** 다음 주체 설계자(INDEX `plan/DRAFT`).

| 필드 | 내용 |
|---|---|
| 구현 보고 | 배선 diff E~I 적용 · 신규 `acp-port.ts`·`acp-lifecycle.ts`·`claude/acp-signals.ts`·`features/sessions/acp-shadow.ts` · 보호 시험 5파일 바이트 복사 확인(`gate.json` 원본과 같음). UT 5파일 작성(port·lifecycle·signals·adapter.acp-port·acp-shadow) — 해당 파일 통과. ADR-017 · GLOSSARY · provider-runtime §21 · decisions/INDEX 라우팅 작성. `npm run typecheck` 통과. |
| 게이트 결과 | T1 `evidence/gate/r1.md`: 보호 시험 5/5 동일 · pair 3/3 통과 · 변이 73 중 red 71 · green 2(동치 후보). **예산 초과 485s > 350s.** T2·T3 미실행(T2 는 AT-01 실패로 진행 중단). AT-01 실패: `scripts/e2e/claude-acp-port.cli.integration.test.ts` "실행 중 넘긴 입력" 3회 재현. |
| 설계 대비 차이 | 없음(목록 A~I 원문 그대로 적용). 다만 AT-01 케이스 3 의 가정이 실제 CLI 에서 성립하지 않는다(아래 발견 1). |
| Product/UX 파생 검토 | 화면·저장 변화 없음(D-004). 사용자 대면 문자열 없음. 그림자 기록기 로그는 본문 미포함을 UT 로 확인. |
| 발견 | (1) **AT-01 타이밍 가정 — PLAN_GAP**: 가짜 모델이 `tool_use` 를 첫 텍스트 직후(지연 없이) 내서 `fold second` 가 다음 턴으로 넘어간다(원인 관측: 입력 접힘이 도구 라운드 전 시점을 놓침). 보호 사본에서 `tool_use` 앞에 150ms·300ms·400ms 지연을 넣으면 같은 코드가 통과한다 — 구현 결함이 아니라 시험의 타이밍 가정 문제. 설계 정정 요청: fake 모델 지연 값 또는 §8 표 M S3 의 실측 시간 간격을 시험에 반영. (2) **T1 예산 초과 PLAN_GAP**: 485s > 350s(이 실행 PC). 시간 분배 재산정 또는 변이 항 축소는 설계자 몫. (3) **동치 후보 2건**: `acp-lifecycle.ts:90-or2`(bind 의 `closed` 검사 제거)·`:135-if1`(두 번째 close) — 닫힌 뒤에는 send 가 막혀 관측 차이가 없어 보임. 동치 등록 요청. (4) 테스트 추가로 죽인 생존 변이 8건(lifecycle 78·90, signals 16·25·26·44) — UT 보강으로 해결. |

- 테스트 파일 규칙: 신규 UT 5파일 — `app/AGENTS.md` 시간 예산·호스트 격리 규칙을 파일마다 점검하지 않았다(미확인). 남은 확인 항목.
- CI: 미실행.
- 대상 커밋: `(r1 구현 — 검증자 기입)`

## [구현자 기입] 구현 보고 (r1.1)

**판정: PLAN_GAP — 동치 5건의 gate.json 등록을 설계자에게 요청. IMPL_DONE 으로 넘기지 않는다.** 다음 주체 설계자(INDEX `plan/DRAFT`).

| 필드 | 내용 |
|---|---|
| 구현 보고 | 목록 B ΔV1 적용(`acp-lifecycle.ts` bind·close 가드 2곳 제거). D-017 settle 판정을 `acp-lifecycle.test.ts`·`adapter.acp-port.test.ts` 응답 await 에 적용. 채널 배선 UT 추가(`adapter.acp-port.test.ts` 4 → 18: 승인 대기 키·하위 에이전트·init 바인딩·prelude·idempotencyKey·pushTurn·hook 자동 입력·닫힌 뒤·넘긴 뒤 응답 id·`makeCanUseTool` 직접). 보호 시험 5파일은 `cmp` 로 원본과 같음 확인. |
| 게이트 결과 | [r1.1.md](0347-acp-agent-port/evidence/gate/r1.1.md) — 전체 FAIL · 131s/600s · 보호 5/5 · pair 8/8 · 변이 107(red 102 · green 5 = 아래 동치 후보). T1 PASS 69s/350s(r1 의 485s 초과는 응답을 영영 두는 변이 때문이었고 settle 로 사라졌다) · T3 PASS 1s/40s. |
| 설계 대비 차이 | 없음 — 목록 B ΔV1 원문 그대로. 대체물 없음. |
| Product/UX 파생 검토 | 사용자 대면 문자열·화면 변화 없음(D-004). 닫힌 뒤 넘기지 못한 prompt 는 -32603 으로 거부(시험 고정). 승인 대기는 main 만 `requires_action`(시험 고정). |
| 발견 | (1) **동치 후보 5건 — 설계자 등록 요청** — 근거는 아래. (2) `npm run lint`(`--fix`)가 무관한 파일 45개를 바꿔 `git checkout` 으로 되돌렸다(트리에는 이 턴 변경 3파일만 남음). |

동치 후보(gate 의 `equivalents` 등록 요청, 근거 = 코드 읽기 + 해당 변이가 18/18 green 인 확인 실행):

| 변이 | 동치 근거 |
|---|---|
| `TM-adapter.ts:624-nullish2` | `createAcpLifecycle(client?, sessionId = '')`(`acp-lifecycle.ts:46`)의 기본 매개변수가 `undefined` 를 `''` 로 받는다 — 같은 값. |
| `TM-adapter.ts:1010-or1` | `!('parent_tool_use_id' in msg) \|\| x == null` 과 `x == null` 은 키가 없을 때(`undefined == null`) 같다. |
| `TM-adapter.ts:1011-and4` | `bind('')` 는 `if (!id) return` 으로 무시. `routeSessionId` 가 `sessionId` 를 주는 경우(`nativeSessionId === ''`, `sessionId` 참)엔 `bound` 가 이미 그 값이라 바뀌지 않는다. |
| `TM-adapter.ts:1121-and4` | `receipts.drain` 은 `randomUUID()` 를 가진 항목만 `input.received` 로 낸다 — `uuid` 없는 `input.received` 는 생기지 않는다. |
| `TM-adapter.ts:1265-ternary1` | `promptKeys` 는 `key !== undefined` 일 때만 쓰므로 `promptKeys.get(undefined)` 은 항상 `undefined`. |

- 테스트 파일 규칙: 변경한 시험 파일 3개는 `setImmediate`·`AbortController` 만 쓴다(시간 예산 상수 없음). `check-test-budgets.mjs` 18 suites ok · `check-ui-thread.mjs` OK · `typecheck` 0 · 변경 파일 lint 0.
- CI: 미실행(push 뒤 GitHub Actions).
- 대상 커밋: `(r1.1 구현 — 검증자 기입)`


## [구현자 기입] 구현 보고 (r1.2)

**판정: PASS — IMPL_DONE. 다음 주체 검증자.**

| 필드 | 내용 |
|---|---|
| 구현 보고 | 목록 E ΔV2 두 줄 적용(`adapter.ts` — `session_id` 빈 문자열 검사 삭제 · `input.received` 의 uuid 없으면 `randomUUID()`). `adapter.acp-port.test.ts` 에 ΔV2 입력 칸 5개 추가(출처 있는 합성 uuid 있음·없음 · 입력 수신 아닌 배치 · 하위 에이전트 init · 숫자 session_id) — 이 파일 23/23 통과. 보호 시험 5파일은 게이트가 원본과 같음을 확인(5/5 동일). 동치 3건은 `gate.json equivalents` 에 이미 등록돼 있었다(d913761). prettier 정렬만 한 번 더 적용하고 게이트를 다시 돌렸다. |
| 게이트 결과 | [r1.2.md](0347-acp-agent-port/evidence/gate/r1.2.md) — **PASS** · 129s/600s · 보호 5/5 · pair 8/8 · 변이 106 중 red 103 · green 3(전부 등록된 동치 `624-nullish2`·`1010-or1`·`1265-ternary1`). `1121-and4` 는 이제 red(새 id 의 입력 칸이 잡음). `ΔV2` 의 나머지 기대(입력 칸 5개)도 red 로 잡힌다. |
| 설계 대비 차이 | 없음 — 목록 E ΔV2 원문 그대로. |
| Product/UX 파생 검토 | 사용자 대면 문자열·화면 변화 없음(D-004). uuid 없는 출처 입력은 이제 `user_message` 로 나간다(이전엔 조용히 빠짐) — 그림자 기록 경로만 해당, 화면은 아직 판정에 쓰지 않는다. |
| 발견 | (1) `npm run lint` 대신 변경 파일 2개에 `eslint --no-fix` 를 돌렸다 — 전체 `--fix` 가 무관한 파일을 바꾸는 것을 r1.1 에서 본 적이 있어서다. 결과 0 오류·0 경고(prettier 정렬 후). (2) `npm ci` 는 postinstall 을 포함해 성공했다(EXIT 0). |
| 검증 | `npm run typecheck` 0 · `check-test-budgets.mjs` 18 suites ok · `check-ui-thread.mjs` OK. 테스트 파일 규칙: 변경한 시험 파일은 `setImmediate` 만 쓰고 시간 예산 상수가 없다(기존 파일 규칙 유지). |
| CI | 미실행(push 뒤 GitHub Actions). |
| 대상 커밋 | `(r1.2 구현 — 검증자 기입)` |


## [구현자 기입] 구현 보고 (r1.3)

**판정: PASS — IMPL_DONE 유지. 다음 주체 검증자.** CI(`ci.yml` lint 단계)가 r1.2 push 를 실패시켰다 — 원인은 r1 에서 들어온 두 시험 파일의 `@typescript-eslint/explicit-function-return-type` 오류 2건(`claude/acp-signals.test.ts` 5:49 · `features/sessions/acp-shadow.test.ts` 4:1)이다. r1.2 에서 변경한 두 파일만 lint 해서 놓쳤다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | 두 시험 파일에 반환 타입을 적었다(`result`: `Record<string, unknown>`, `logSpy`: `{ log; info: Mock }`). `eslint --fix` 로 두 파일의 prettier 경고를 정리했다. 제품 코드·보호 시험은 건드리지 않았다. |
| 게이트 결과 | [r1.3.md](0347-acp-agent-port/evidence/gate/r1.3.md) — **PASS** · 135s/600s · pair 8/8 · 변이 106 중 red 103 · green 3(등록 동치). |
| 설계 대비 차이 | 없음. |
| Product/UX 파생 검토 | 사용자 대면 변화 없음. |
| 발견 | 전체 `eslint --no-fix ./src ./scripts` 0 오류(경고 97 — CI 는 경고로 실패하지 않는다). `check-test-budgets.mjs` · `check-ui-thread.mjs` 통과. |


---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | 복구 전송의 초기 입력 `user_message.content` 가 `recoveredPrompt` 가 아닌 `req.text` | verify 1 체크 5 · `adapter.ts:615-618·627-628` | 불필요 — 사용자 입력 글 보고가 ACP 뜻에 맞고 AC 밖 | 닫힘 |
| D2 | 입장 거부된 `acp.prompt` uuid 가 `delivered` 에 남음 | verify 1 체크 5 · `adapter.ts:1270-1280` | 불필요 — 삽입될 수 없어 관측 차이 없음 | 닫힘 |
| D3 | `promptKeys` 가 채널 수명 동안 남음 | verify 1 체크 5 · `adapter.ts:1283-1288` | 불필요 — D-010 선언 경계 안 | 닫힘 |

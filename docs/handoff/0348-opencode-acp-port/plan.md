# Plan — 0348-opencode-acp-port

> 재설계 시리즈 H3 의 둘째 조각. 0347 이 시간 예산 때문에 나눈 것을 모두 여기서 한다 — OpenCode 채널을 0347 의 ACP 포트
> 계약·수명 기계에 붙이고(대응 · 배선 · `prompt`·`cancel` · 실측 AT), 0347 이 비핵심으로 뺀 그림자 기록기를 변이로 잰다.
> 대응 규칙·확장 이름·경계는 0347 이 정했다(ADR-017). 아직 판정에는 쓰지 않는다.
> 맥락: [0347 plan](../0347-acp-agent-port/plan.md) §3·§5·§8·§10 · [기획안](../0345-acp-session-contracts/acp-v2-redesign.md) §7·§12.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0348-opencode-acp-port` |
| 작성자 | Claude Code |
| 일자 | 2026-12-11 |
| 매핑 | 재설계 시리즈 H3 둘째 조각 — 0347 D-001 의 분할 후속(보드 후보 행 승격) |
| 상태 | READY — V1 + ΔV1([§19-C](#19-c-δv1--0347-r1-plan_gap-의-같은-원인-선제-정정)) + ΔV2([§19-D](#19-d-δv2--구현-r12-게이트-fail-정정), 구현 r1.2 게이트 FAIL 정정 · 2026-12-12) |
| 선행 | **0347 구현** — `acp-port.ts`·`acp-lifecycle.ts`·`acp-shadow.ts`·`LiveTurn.acp`·`TurnRequest.acpClient` 가 있어야 시험이 돈다. 0347 PASS 뒤 착수한다 · [**0349**](../0349-test-pool-cache/plan.md)(시험 풀 분류 캐시, D-013) — r1.3 게이트 전에 있어야 이 PC 예산에 든다 |
| V mode | `Baseline V` — OpenCode 노드는 NEW, 0347 의 수명 기계·런타임 배선·그림자 기록기는 INHERITED(REGRESSION pair) |
| 기준 V | `none`(0347 V1 의 계약을 상속 — `0347:V1@ad03759a4`) |
| 이번 V revision | `ΔV2` — 채널·어댑터 oracle 을 첫 실패에서 멈추고 채널 UT 대기 간격을 줄임(D-009) · 관측 차이 없는 코드 정리(D-010) · 동치 6건 등록(D-011) · 남은 생존 변이의 UT 입력 칸(D-012) · 선행 0349(D-013). 앞선 `ΔV1` — AT-01 도구 호출 붙잡기 · D-007(settle) |
| 유효 V | `V1 + ΔV1 + ΔV2` |
| gate | `gate.json` · 보호 시험 `tests/` 3파일 · 시간 예산 600초 — ΔV2 시제품 트리 이 PC 실측 623초, 0349 캐시 시제품을 더하면 477초(§19-D). §19 의 515초는 채널 oracle 을 4.4초로 잡아 낮았다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 0347 이 Claude 채널에만 포트를 붙였다. OpenCode 채널은 삽입·상태를 보고하지 않아 H4 가 한 하네스만 바꿀 수 없다.
- 완료 후 달라지는 것: OpenCode 채널도 `LiveTurn.acp`(prompt·cancel)를 갖고 `TurnRequest.acpClient` 로 `user_message`·`state_update` 를 낸다. 갱신의 세션 id 는 Orcinus orca 세션 id 다. 그림자 기록기의 기록 규칙이 변이로 잠긴다.
- 성공 한 문장: 실제 OpenCode CLI 에서 prompt 마다 `user_message` 가 running 보다 먼저 한 번 오고, 구간마다 idle(맞는 끝 이유)이 한 번 오며, 화면은 지금과 같다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "현재 세션에서 검토된 내용을 참고하여 opencode 핸드오프도 작성완료하라. 시간제한으로 분리한 내용들 모두 다음 핸드오프로 작성하라. 두 번 일하지 말것. 테스트는 이전 결과를 참고하여 작성하라" | 라이브 세션 2026-12-11 |
| 명시 요구 | H3 범위·동작 보존·대응 결정 | 0347 §2 · 0347 D-001~D-016 |
| 추론 의도 | 0347 설계 턴의 실측·초안 시험·시제품을 그대로 쓴다 — 다시 재지 않는다 — 추론 | 위 요구 "두 번 일하지 말것" |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 0348 범위 = 0347 이 시간 예산으로 나눈 것 전부: OpenCode 신호 대응 · OpenCode 채널 배선(`prompt`·`cancel` 포함) · 실제 OpenCode CLI 실측 AT · 그림자 기록기 핵심 자리 변이. 내용 갱신(H3b)은 시간이 아니라 소비자(H5)로 나눈 것이라 넣지 않는다 | 사용자 요구 · 0347 §19 "예산을 넘던 안" | 사용자 2026-12-11 · 0347 D-001 | ACTIVE | — |
| D-002 | ACP 갱신의 sessionId 는 Orcinus orca 세션 id 다. 보존 뒤 복구로 네이티브 id 가 다르면 `OpenCodeAdapter.sendMessage` 가 client 를 감싸 네이티브 id 갱신만 바꿔 넘긴다(`routeNativeSession` 과 같은 규칙) | Claude 는 init 의 id 를 `routeSessionId` 로 바꿔 `bind` 한다(0347 목록 E) — 두 하네스가 같은 id 를 내야 H4 가 한 규칙으로 받는다 | 설계 | ACTIVE | — |
| D-003 | 그림자 기록기(`features/sessions/acp-shadow.ts`)를 핵심 자리로 잰다 — 본문을 싣지 않는 규칙은 등록 변이(본문을 messageId 자리에)로 잠근다 | 0347 이 시간 예산으로 비핵심으로 뺐다(0347 §19) | 사용자 요구 · 설계 | ACTIVE | — |
| D-004 | 승인 대기 판정은 기존 승인 분기의 결과를 한 번 계산해 같이 쓴다 — 자동 승인 설정 읽기 횟수를 늘리지 않는다 | 시제품에서 판정이 설정을 한 번 더 읽어 `opencode/v1/adapter.test.ts` 두 사례가 깨졌다(0347 §8 전수 조사) | 설계 | ACTIVE | — |
| D-005 | 보호 시험은 0347 설계 턴의 초안을 쓴다 — 실측 열 IT 는 대응 축약 뒤 6/6, 실제 CLI AT 는 시제품에서 4/4(31.4초). 실제 CLI AT 는 OpenCode 가 없으면 건너뛰고(CI) 게이트·검증은 사용자 PC(OpenCode 1.19.0)에서 돈다 | "테스트는 이전 결과를 참고하여" · CI 에 OpenCode 없음(`managed-mcp.cli.integration.test.ts` 선례) | 사용자 2026-12-11 · 설계 | ACTIVE | — |
| D-007 | 핵심 자리 oracle 시험은 prompt 응답(promise)을 직접 await 하지 않고 `settle`(0347 ST-01 원본의 도우미)로 판정한다 — 0347 D-017 과 같다 | 0347 r1: 응답을 영영 두는 변이가 시험 시간 초과까지 기다려 게이트 예산을 넘었다. 0348 의 oracle(`channel.acp-port.test.ts` · `adapter.acp-port.test.ts` · `acp-signals.test.ts` · `acp-shadow.test.ts`)에도 같은 위험이 있다 | ΔV1 · 0347 r1 PLAN_GAP | ACTIVE | — |
| D-008 | AT-01 실행 중 prompt 장면은 가짜 모델이 도구 호출 조각을 prompt 를 넘긴 뒤(200ms·배율)까지 붙잡는다 — 0347 D-018 과 같다 | 0347 r1: 빠른 PC 에서 도구 단계가 입력보다 먼저 끝나는 경쟁. 시제품 + 0347 r1 트리에서 수정본 4/4(33.0s) | ΔV1 · 0347 r1 PLAN_GAP | ACTIVE | — |
| D-009 | 채널·어댑터 UT 가 oracle 인 핵심 자리(C2·C3)와 등록 변이(M2~M4)는 `oracleCommand` 로 `vitest run --bail 1 --testTimeout 2000 <UT>` 를 쓴다 — red 변이는 첫 실패 시험에서 멈추고, 한 시험은 2초를 넘지 않는다. 채널 UT 의 상태 대기는 간격 2ms(`vi.waitFor(check, { interval: 2 })`)다 | r1.2: C2 oracle 변이 13개(C2 11 · M2·M3)가 실패한 시험마다 `vi.waitFor` 기본 대기(5s × 배율 3 = 15s, `scripts/test-time.mjs` `BASE_WAIT_FOR_MS`)나 시험 시간 초과까지 기다려 19~227s 씩 걸렸다(C2 46개 합 571s · M2·M3 각 34s) — 게이트 705s. 이 PC(D-005 의 사용자 PC)는 C2 oracle 1회가 8.5s 다(vitest 시작 약 3.5s + 채널 UT 19개 3.65s) — 기본 간격 50ms 를 2ms 로 줄이면 UT 가 0.87s | ΔV2 · 구현 r1.2 FAIL | ACTIVE | — |
| D-010 | 목록 B·C ΔV2 — 관측 차이 없는 코드를 지운다(0347 D-019·D-021 원칙): ① 채널 시작의 세션 id 수명 기계·대응(첫 제출이 대응을 만들고 `bind` 한다) ② `acp.prompt` 의 닫힘 검사는 `retiredAfterFailure || signal.aborted` — `closed`·`ended` 는 controller 를 끊는 같은 동기 구간에서만 참이 된다(실패 은퇴만 SSE 정리 await 뒤에 끊는다) ③ `acp.cancel` 은 `interrupt` 를 그대로 부른다 ④ 취소로 끝난 실행 판정 `cancelledRun` 을 창 이벤트와 ACP 가 같이 쓰고 `signal.aborted &&` 를 지운다(`req.signal` 이 끊기면 `signal` 도 끊기고 `signal.reason` 은 끊긴 뒤에만 있다 — `AbortSignal.any`) ⑤ 어댑터 id 바꿈 조건의 `nativeId &&` | r1.2 생존 변이 `122-nullish1·nullish2` · `123-ternary2` · `784-or3·or4·or5` · `807-or3` · `634-and2` · `331-and4` 가 지울 수 있는 코드를 가리켰다. ③ 은 세션 전 cancel 의 동작을 interrupt 와 맞춘다(채널을 끊는다) | ΔV2 · 구현 r1.2 생존 변이 | ACTIVE | — |
| D-011 | 동치 6건을 등록한다 — 타입 좁히기에만 쓰이는 항(`acp-signals.ts:33-nullish5` · `:34-nullish2` · `channel.ts:565-and4` · `:779-ternary1`)과 도달할 수 없는 분기(`channel.ts:565-and3` · `:793-if1`) | 각 근거는 `gate.json equivalents`(코드 줄 인용). 줄 번호는 목록 B ΔV2 적용 뒤 기준이다 | ΔV2 · 구현 r1.2 생존 변이 | ACTIVE | — |
| D-012 | 남은 생존 변이는 구현자 UT 공백이다 — §19-D 의 입력 칸 1~8 로 닫는다(제외 도구와 자동 승인 · 하네스 입력 아닌 이벤트 · 취소 판정 · 오류 글 · 실패 은퇴 중 입력) | 계약(D-004 · 0347 D-007·D-012·D-013)이 이미 정한 동작이다 | ΔV2 · 구현 r1.2 생존 변이 | ACTIVE | — |
| D-013 | 시간 예산은 이 PC(D-005 의 사용자 PC)에서 맞춘다 — 선행 handoff 0349(시험 풀 분류 캐시)가 vitest 1회 시작의 풀 분류 비용을 줄인 뒤 r1.3 게이트를 돈다 | ΔV2 시제품 트리 전체 게이트가 이 PC 에서 623s(변이 93 · 채널 UT 대기 2ms) — vitest 1회 시작 약 3.5s 중 1.8s 가 `vitest.config.ts` 의 `partitionTestFiles`(시험 소스 1312개 · 8.7MB 읽기)이고 게이트는 약 100회 띄운다 | 사용자 2026-12-12 | ACTIVE | — |
| D-006 | 0347 의 결정 D-002~D-016 을 그대로 따른다 — 특히 대응 규칙 D-009(0347 §10 표 O) · 승인 대기 D-012 · prompt D-010 · cancel D-011 · 오류 코드 D-013 | 같은 계약 | 0347 | ACTIVE | — |

### 갱신 메모

- 새 결정: D-001~D-006(Baseline). 0347 의 ACTIVE 결정은 D-006 으로 상속한다 — 바꾼 것 없음. ΔV1: D-007·D-008(0347 r1 PLAN_GAP 의 같은 원인을 미리 닫음). ΔV2: D-009~D-013(구현 r1.2 게이트 FAIL · D-013 은 사용자 결정).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-006(0347 D-009) ↔ AC1·AC2·AC5 · D-006(0347 D-012) ↔ AC2·AC6 · D-006(0347 D-010·D-011·D-013) ↔ AC1·AC3 · D-002 ↔ AC6 · D-003 ↔ AC7 · D-004 ↔ AC8 · D-005 ↔ §19 · D-001 ↔ §6.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 0347 과 같다(삽입 신호 없이 프레임으로 주인을 추측) | 0347 §4 |
| 이미 충족하는가 | 아니다 — OpenCode 의 `input.echo` 는 promptAsync 접수(204) 시점이다. 실제 저장(삽입)은 그보다 늦다(첫 prompt 는 2.7초 뒤) | 0347 §8 표 M O1 |
| 더 작은 해법 | 없음 — 0347 의 수명 기계를 그대로 쓰고 OpenCode 대응·배선만 더한다 | §11 |
| 선행 자료 대조 | 초안 시험·시제품은 0347 설계 턴에 이 PC 에서 돌렸다(§8 표 P) | §8 |
| 기존 결정과 충돌 | 없음 | D-006 |

- 사용자에게 올릴 결정: 없음.

## 5. 동작 / 사용자 흐름

흐름·상태표는 0347 §5 와 같다(같은 수명 기계). OpenCode 에서 달라지는 관측:

| 장면 | client 가 받는 갱신 열 | 근거 |
|---|---|---|
| prompt 하나 | user_message → running → idle(end_turn) — 저장이 busy 보다 먼저다 | 0347 표 M O1 |
| 실행 중 prompt(도구 라운드) | user_message(앞) → running → user_message(뒤, 바로 저장) → idle(end_turn) 하나 | O2 |
| 사용자 승인(write) | running → requires_action → running → idle(end_turn) | O3 |
| cancel | … → idle(cancelled) — 늦게 온 중단 오류·두 번째 idle 은 새 끝이 아니다 | O4 |
| 복구로 네이티브 id 가 다른 세션 | 갱신의 sessionId 는 Orcinus orca 세션 id | D-002 |

- 화면·저장: 바뀌지 않는다(그림자 단계).
- 자동 승인·제외 도구 거부·하위 세션 승인: 상태를 바꾸지 않는다(0347 D-012).

## 6. 범위 / 비범위

- **범위**: `opencode/v1/acp-signals.ts`(목록 A) · `opencode/v1/channel.ts` 배선(목록 B) · `opencode/v1/adapter.ts` 세션 id 바꿈(목록 C) · 시험 등록(목록 D) · 그림자 기록기 핵심 자리 · `provider-runtime.md` 현재 상태.
- **비범위**: 내용 갱신(H3b) · 세션 처리기 판정 전환(H4) · 두 하네스 갱신 열의 동등성 시험(순서가 다르다 — ACP 는 running 과 삽입의 순서를 정하지 않는다, 0347 표 S).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 내용 갱신 ACP 값 | 아니오 | H3b(보드 후보) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 새 OpenCode 채널(실제 CLI · 가짜 끝점) When 첫 prompt 뒤 idle 에서 `acp.prompt` Then prompt 마다 `user_message`(`msg_` id) 한 번이 running 보다 먼저 오고, 응답은 그 user_message 뒤에 풀리며, 같은 `idempotencyKey` 는 같은 messageId · 모델 요청 한 번, 갱신의 sessionId 는 `ses_` 하나다 | `tests/opencode-acp-port.cli.integration.test.ts` → `app/scripts/e2e/opencode-acp-port.cli.integration.test.ts` | SSE → `channel.ts` 이벤트 루프 → `OpenCodeAcpSignals` → 수명 기계 → `acpClient`(런타임 그림자 기록기) |
| R-02 | AT-01 / AC2 | When 실행 중(도구 라운드 앞) `acp.prompt` Then 그 user_message 가 접힌 뒤 본문보다 먼저 오고 idle 은 하나. When write 승인을 사용자가 늦게 준다 Then running → requires_action → running → idle(end_turn) | 위 파일 | 위 + 승인 분기 대기 신호 |
| R-03 | AT-01 / AC3 | When 본문 중 `acp.cancel` Then idle(cancelled) 하나 · 이어 `acp.prompt` 는 새 구간 idle(end_turn) | 위 파일 | `acp.cancel` → `cancelRequested` → `session.abort` |
| R-04 | AT-02 / AC4 | `provider-runtime.md` 가 `claude/acp-signals.ts`·`opencode/v1/acp-signals.ts`·`acp-lifecycle.ts`·ADR-017 을 가리키고, ADR-017 이 OpenCode 대응 경로를 갖는다 | `tests/opencode-acp-port-docs.test.ts` → `app/scripts/policy/opencode-acp-port-docs.test.ts` | 문서 |
| AR-01 | IT-01 / AC5 | 실측 OpenCode 이벤트 열(O1·O2·O4)이 대응+수명 기계에서 0347 표 M 의 갱신 열을 낸다. 하위 세션·넘기지 않은 사용자 메시지는 갱신이 없고, 하네스 입력은 출처 `_meta` 와 함께 삽입되며, 구간 끝 이유 표(0347 표 O)가 맞다 | `tests/opencode-acp-signals.recorded.test.ts` → `app/src/agent/adapters/opencode/v1/acp-signals.recorded.test.ts` | 채널 이벤트 루프 → `OpenCodeAcpSignals.map` |
| AR-02 | UT / AC6 | 채널 배선 규칙(§11) · 네이티브 id 바꿈(D-002) | 구현자 `channel.acp-port.test.ts` · `adapter.acp-port.test.ts` | `OpenCodeAdapter.sendMessage` → `openCodeChannel` |
| AR-03 | UT / AC7 | 그림자 기록 필드 · 본문 없음 · 던지지 않음 | 0347 구현자 `acp-shadow.test.ts` | `SessionRuntime` 기본 client |
| (INHERITED) | VP-06 / AC8 | OpenCode 어댑터 기존 시험(자동 승인 설정 읽기 포함) · 0347 수명 기계 ST · 런타임 배선 IT · 그림자 UT 가 그대로 통과한다 | 기존 4파일(§19) | 변경 경로 전체 |

### AC 검증 주의사항

- 보호 시험 실패 확인(HEAD `ad03759a4` — 0347 구현 전): IT-01 은 `acp-lifecycle` 모듈 없음으로 불러오기 실패, AT-02 는 1사례 실패, AT-01 은 `live.acp` 없음(TypeError)으로 2사례 실패했고 나머지 2사례는 갱신이 오지 않아 idle 을 기다리며 200초 제한 안에 결과를 내지 않았다. 사본은 지웠다.
- 통과 근거(이전 결과): 0347 설계 턴 시제품에서 AT-01 4/4(31.4초), IT-01 6/6(대응 축약 뒤 재실행). 축약은 같은 규칙을 줄인 것이다 — 끝 이유는 세션 중단 → 오류 이름 표 → finish 표 순서 그대로, running 은 busy·retry.
- 순서 관측: client `update` 와 배치의 `message.delta` 를 한 시간줄에 적는다.
- 사람 실기: 없음.

## 7-A. V / Trace Matrix

- V mode: Baseline V(OpenCode 노드). 0347 노드는 INHERITED.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-01·R-02·R-03 | R | §7 | NEW | — |
| R-04 | R | §7 문서 | NEW | — |
| AR-01 | AR | 0347 §10 표 O | NEW | — |
| AR-02 | AR | §11 배선 규칙 · D-002 | NEW | — |
| AR-03 | AR | 그림자 기록 규칙(0347 목록 D) | INHERITED | 0347 V1 |
| SD-01 | SD | 수명 기계(0347 §5) | INHERITED | 0347 V1 |
| AR-04 | AR | OpenCode 어댑터 기존 동작 | INHERITED | 현재 시험 |
| MD-01 | MD | 대응 규칙 칸 | NEW | — |
| MD-02 | MD | 채널 배선 · id 바꿈 | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01·R-02·R-03 ↔ AT-01 | REQUIRED | SSE → 채널 → 대응 → 수명 기계 → client | `tests/opencode-acp-port.cli.integration.test.ts` | — | T2 |
| VP-02 | AR-01 ↔ IT-01 | REQUIRED | 실측 열 → 대응 → 수명 기계 | `tests/opencode-acp-signals.recorded.test.ts` | C1 | T1 |
| VP-03 | R-04 ↔ AT-02 | REQUIRED | 문서 | `tests/opencode-acp-port-docs.test.ts` | — | T3 |
| VP-05 | MD-01 ↔ UT | REQUIRED | 순수 대응 | 구현자 `opencode/v1/acp-signals.test.ts` | C1 | T1 |
| VP-07 | MD-02 ↔ UT | REQUIRED | 채널 · 어댑터 | 구현자 `channel.acp-port.test.ts` · `adapter.acp-port.test.ts` | C2·C3 | T2 |
| VP-06 | SD-01·AR-03·AR-04 ↔ IT | REGRESSION | 기존 경로 | `opencode/v1/adapter.test.ts` · 0347 ST-01·IT-03 사본 · `acp-shadow.test.ts` | C4 | T2 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

- 하네스 신호 실측과 ACP 원문은 0347 plan §8 표 M(O1~O4)·표 S 가 정본이다 — 다시 재지 않았다(D-005).

### 표 P — 0347 설계 턴의 OpenCode 시제품 결과 (이 PC)

| 대상 | 결과 | 근거 |
|---|---|---|
| 실제 CLI AT(초안 4사례) | 4/4 통과 · 31.4초 | 0347 설계 턴 — 승인 시나리오는 `write` 상대 경로로 묻는다 |
| 실측 열 IT(초안 6사례) | 6/6 — 대응 축약 뒤 재실행 | 같은 턴 |
| OpenCode 어댑터 기존 시험 | 시제품 첫 판에서 2사례 실패(자동 승인 설정 읽기 횟수) → 판정을 한 번 계산하자 32/32 | 같은 턴 · D-004 |
| 항 변이 수(dry-run) | C1 31 · C2 46 · C3 13 · C4 9 + 등록 5 = 104 | 0348 `gate.mjs --dry-run`(시제품 트리) |
| census | 검색 36줄 · 운반 후보 30 · 목록 30 · 제외 2 · **미분류 0** | §19-B |

### 표 A — 앵커

| 대상 | 위치 |
|---|---|
| 입력 넘김 · messageID | `app/src/agent/adapters/opencode/v1/channel.ts` `submit` → `submitPrepared` 의 `createOpenCodeMessageId()` |
| 세션 생성 | `submitPrepared`(initial) 의 `client.session.create` |
| 승인 분기 | 이벤트 루프의 `permission.asked`·`question.asked` — 제외 도구 · 자동 승인 · `replyToApproval` |
| 하네스 입력 | `activity.map` 결과의 `input.received`(`native-input.ts`) |
| 실행 실패 | `run()` 의 `catch` — 중단이면 `turn.aborted`, 아니면 `error` |
| 중단 | `interrupt`(`admission.abort` · `session.abort`) |
| 네이티브 id | `adapter.ts` `sendMessage` — `{ ...req, sessionId: nativeId }` · `routeNativeSession` |

## 9. Architecture — AS-IS → TO-BE

- AS-IS: OpenCode 채널은 `NormalizedEvent` 배치만 낸다. 0347 뒤에도 `acpClient` 를 읽지 않는다.
- TO-BE: 채널마다 `createAcpLifecycle(req.acpClient, sessionId)` 와 `OpenCodeAcpSignals`(세션이 정해지면). 이벤트마다 대응 신호를 배치 전에 넣는다. root 의 사용자 승인 대기는 blocked/unblocked. `interrupt`·`acp.cancel` → `cancelRequested`. 실행 실패(중단 아님) → ended(error). `close` → 수명 기계 close. 어댑터가 네이티브 id 갱신을 바꿔 넘긴다.

| 비교 축 | AS-IS | TO-BE | V |
|---|---|---|---|
| 책임 | 삽입·상태 판정 없음 | 채널이 SSE 로 판정해 ACP 값으로 보고 | AR-01 · AR-02 |
| state/contract | `LiveTurn.acp` 없음 | `acp`(prompt·cancel) | AR-02 |
| id | 네이티브 id 그대로(갱신 없음) | 갱신은 Orcinus orca 세션 id | D-002 |

## 10. 계약 / 강제 지점

| V node / pair | 계약 | SSOT | 자리 | 핵심 | 규칙 칸 → UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-02·VP-05 | 대응(0347 표 O) | `opencode/v1/acp-signals.ts` | `openCodeEnded` · `OpenCodeAcpSignals.map` | C1 · oracle IT-01 + `acp-signals.test.ts` | 0347 표 O 칸마다 — 세션 중단 우선 · 오류 이름 셋 · 그 밖 오류(`data.message` 있음/없음 → 이름 → `OpenCode error`) · finish 셋 · status busy·retry·idle · `session.idle` · 하위 세션 · 넘기지 않은 사용자 메시지 · 끝마다 기록 비움 · 하네스 입력 |
| MD-02 / VP-07 | 배선 | `opencode/v1/channel.ts` | deliver · bind · map(배치 전) · 대기 신호 · 실패 끝 · cancel · close · `acp` | C2 · oracle `channel.acp-port.test.ts` | §11 UT 표 |
| MD-02 / VP-07 | id 바꿈 | `opencode/v1/adapter.ts` `sendMessage` | client 감싸기 | C3 · oracle `adapter.acp-port.test.ts` | 네이티브=Orcinus orca · 다름 · client 없음 · 다른 id 의 갱신 |
| AR-03 / VP-06 | 그림자 기록 | `features/sessions/acp-shadow.ts` | `update` | C4 · oracle `acp-shadow.test.ts`(0347 UT) | 0347 §11 UT 표 |

- **선언 경계**: 0347 §10 경계와 같다. 더해 — 첫 prompt 의 저장 전(서버 준비 중, O1 2.7초)에 cancel 하면 그 prompt 의 삽입 여부는 재지 않았다.
- census: §19-B(미분류 0).

## 11. 구현 설계

목록 A 는 **그대로 옮긴다**(등록 변이 M1 원문). 목록 B·C 는 0347 구현 뒤의 트리에 적용할 diff 다(기준 `ad03759a4` 의 해당 파일은 0347 이 바꾸지 않는다). 등록 변이 M2~M4 원문은 바꾸지 않는다. 목록 B·C 의 import 줄바꿈은 prettier 결과다.

### 배선 규칙 (목록 B)

1. `submitPrepared` 가 messageID 를 만들면 넣기 전에 `deliver` 한다(초기 · pushTurn · `acp.prompt` 모두 이 길).
2. 세션이 정해지면(이어쓰기는 처음부터, 새 세션은 `session.create` 뒤) `OpenCodeAcpSignals` 를 만들고 `bind` 한다.
3. 이벤트마다 `activity.map` 뒤, 배치를 내기 전에 대응 신호를 넣는다 — 하네스 입력은 그 이벤트의 `input.received`.
4. root 이고 제외 도구도 자동 승인도 아닌 승인만 blocked, 응답이 끝나면 unblocked(D-004 — 판정은 한 번 계산).
5. `interrupt`·`acp.cancel` 은 `cancelRequested` 를 먼저 부른다. `run()` 이 중단 아닌 오류로 끝나면 ended(error, -32603). `close` 는 수명 기계 close.
6. `acp.prompt`: text 만(-32602), 같은 키 같은 응답, 거부되면 키 비움, 채널이 끝났으면 -32800, `submit` 이 만든 messageID 의 삽입을 기다린다.

### UT 표 (구현자 — 핵심 자리 oracle)

- ΔV1 규칙(D-007): prompt 응답을 기다리는 사례는 `settle` 로 한 차례 돌린 뒤 resolved·rejected·pending 을 바로 판정한다 — 직접 await 하지 않는다.
- ΔV2 규칙(D-009): `channel.acp-port.test.ts` 의 상태 대기는 간격 2ms 다 — 파일 안 도우미 하나(`vi.waitFor(check, { interval: 2 })`)로 모은다.
- ΔV2 입력 칸(D-012): [§19-D](#19-d-δv2--구현-r12-게이트-fail-정정) 칸 1~7 을 `channel.acp-port.test.ts` 에 더한다.

| 파일 | 덮을 칸 |
|---|---|
| `opencode/v1/acp-signals.test.ts` | §10 MD-01 칸 전부 |
| `opencode/v1/channel.acp-port.test.ts` | 흉내 SSE·클라이언트(`adapter.test.ts` 방식)로: deliver(초기·pushTurn·prompt) · 새 세션 bind · 신호가 배치 전 · root 승인 대기 blocked→unblocked · 자동 승인·제외 도구·하위 세션은 아님(M2·M3) · 자동 승인 설정 읽기 횟수 그대로 · 실행 실패 → idle(error) · 중단은 오류 아님 · interrupt·cancel → cancelled · close → idle(cancelled)·대기 prompt -32800 · prompt 같은 키·키 비움·text 밖 -32602·끝난 채널 -32800 |
| `opencode/v1/adapter.acp-port.test.ts` | 네이티브 id 가 다른 세션: 네이티브 id 갱신만 바뀐다(M4) · 같은 id 면 client 그대로 · client 없음 |

### 목록 A — `app/src/agent/adapters/opencode/v1/acp-signals.ts`

```ts
// OpenCode 하네스 신호 → ACP 수명 신호(ADR-017). 순수 대응 — SSE 이벤트를 읽기만 한다.
//
// 실측(OpenCode 1.19.0, 0347 plan §8 표 M): 넘긴 prompt 는 그 messageID 의 사용자 메시지가 저장될 때
// (`message.updated` role user) 삽입된다 — promptAsync 응답(204)은 접수일 뿐이다. 실행 중에 넘긴
// prompt 도 바로 저장되고 다음 단계에 접힌다. foreground 는 `session.status` busy 로 시작하고
// idle(`session.status` idle · `session.idle`)로 끝난다. 끝의 이유는 그 구간 마지막 어시스턴트 메시지다.

import type { Event } from '@opencode-ai/sdk/v2'
import type { AcpContentBlock, AcpError, AcpStopReason } from '../../../../shared/acp/v2'
import type { ReceivedMessageOrigin } from '../../../../shared/session-schedules'
import { ACP_INTERNAL_ERROR, type AcpLifecycleSignal } from '../../common/acp-port'

type Failure = { name?: string; data?: unknown }
type Ending = { stopReason: AcpStopReason; error?: AcpError }

const BY_ERROR: Record<string, AcpStopReason> = {
  MessageAbortedError: 'cancelled',
  MessageOutputLengthError: 'max_tokens',
  ContentFilterError: 'refusal'
}
const BY_FINISH: Record<string, AcpStopReason> = {
  length: 'max_tokens',
  'content-filter': 'refusal'
}

/** 구간 끝의 이유 — 세션 중단 오류가 먼저, 다음은 마지막 어시스턴트 메시지의 오류·finish, 그다음 세션 오류. */
export function openCodeEnded(
  last: { finish?: string; error?: Failure } | undefined,
  sessionError?: Failure
): Ending {
  if (sessionError?.name === 'MessageAbortedError') return { stopReason: 'cancelled' }
  const error = last?.error ?? sessionError
  if (!error) return { stopReason: BY_FINISH[last?.finish ?? ''] ?? 'end_turn' }
  const named = BY_ERROR[error.name ?? '']
  if (named) return { stopReason: named }
  const data = error.data as { message?: unknown } | undefined
  const message =
    typeof data?.message === 'string' ? data.message : (error.name ?? 'OpenCode error')
  return { stopReason: 'error', error: { code: ACP_INTERNAL_ERROR, message } }
}

/** 하네스가 스스로 넣은 입력(합성 텍스트 조각 — `OpenCodeNativeInputs` 가 확정). */
export interface OpenCodeReceivedInput {
  uuid: string
  text: string
  origin: ReceivedMessageOrigin
}

/** 채널 하나(root 세션)의 OpenCode 신호 대응. 하위 세션 이벤트는 보지 않는다. */
export class OpenCodeAcpSignals {
  private readonly delivered = new Map<string, AcpContentBlock[] | undefined>()
  private last: { finish?: string; error?: Failure } | undefined
  private sessionError: Failure | undefined

  constructor(private readonly sessionId: string) {}

  /** 하네스에 넘긴 prompt 의 messageID. 이 id 의 사용자 메시지가 저장될 때 삽입이다. */
  deliver(messageId: string, content?: AcpContentBlock[]): void {
    this.delivered.set(messageId, content)
  }

  /** SSE 이벤트 하나 → 신호. 순서: 넘긴 prompt 의 삽입 → 하네스 입력의 삽입 → running → 끝. */
  map(event: Event, received: readonly OpenCodeReceivedInput[] = []): AcpLifecycleSignal[] {
    if ((event.properties as { sessionID?: unknown }).sessionID !== this.sessionId) return []
    const signals: AcpLifecycleSignal[] = []
    if (event.type === 'message.updated') {
      const info = event.properties.info
      if (info.role === 'assistant') this.last = { finish: info.finish, error: info.error }
      else if (this.delivered.has(info.id)) {
        signals.push({ kind: 'inserted', messageId: info.id, content: this.delivered.get(info.id) })
        this.delivered.delete(info.id)
      }
    }
    for (const { uuid, text, origin } of received)
      signals.push({ kind: 'inserted', messageId: uuid, content: [{ type: 'text', text }], origin })
    if (event.type === 'session.error') this.sessionError = event.properties.error
    const status = event.type === 'session.status' ? event.properties.status.type : undefined
    if (status === 'busy' || status === 'retry') signals.push({ kind: 'running' })
    if (status === 'idle' || event.type === 'session.idle') {
      signals.push({ kind: 'ended', ...openCodeEnded(this.last, this.sessionError) })
      this.last = undefined
      this.sessionError = undefined
    }
    return signals
  }
}
```

### 목록 B — `app/src/agent/adapters/opencode/v1/channel.ts`

```diff
diff --git a/app/src/agent/adapters/opencode/v1/channel.ts b/app/src/agent/adapters/opencode/v1/channel.ts
index 91af978cc..9aaecf91f 100644
--- a/app/src/agent/adapters/opencode/v1/channel.ts
+++ b/app/src/agent/adapters/opencode/v1/channel.ts
@@ -18,6 +18,16 @@ import { openCodeNativeCommands, openCodeNativePlugins } from './native-resource
 import type { OpenCodeClientLease } from './session-context'
 import { OpenCodeTurnTrace } from './turn-trace'
 import { OpenCodeWaitPhase } from './wait-phase'
+import { OpenCodeAcpSignals } from './acp-signals'
+import { createAcpLifecycle } from '../../common/acp-lifecycle'
+import {
+  ACP_INTERNAL_ERROR,
+  ACP_REQUEST_CANCELLED,
+  AcpPortError,
+  acpPromptText,
+  type AcpAgentPort
+} from '../../common/acp-port'
+import type { AcpContentBlock, AcpPromptResponse } from '../../../../shared/acp/v2'
 
 // A session.error does not identify its prompt. The indexed response can already be
 // available before the following message.updated reaches the SSE consumer.
@@ -108,6 +118,13 @@ export function openCodeChannel(
     return flight
   }
   let sessionId = req.sessionId
+  // ACP v2 에이전트 포트(0348) — root 세션의 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
+  const lifecycle = createAcpLifecycle(req.acpClient, sessionId ?? '')
+  let acpSignals: OpenCodeAcpSignals | undefined = sessionId
+    ? new OpenCodeAcpSignals(sessionId)
+    : undefined
+  const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
+  type PortSubmission = { content: AcpContentBlock[]; onMessageId(id: string): void }
   const aborted = (): NormalizedEvent => ({
     type: 'turn.aborted',
     ...(sessionId ? { sessionId } : {}),
@@ -184,6 +201,7 @@ export function openCodeChannel(
   const close = (): void => {
     if (closed) return
     closed = true
+    lifecycle.close()
     mainApproval.abort()
     controller.abort()
     void cleanupOwned()
@@ -191,7 +209,11 @@ export function openCodeChannel(
     wake?.()
     wake = undefined
   }
-  const submit = async (next: TurnContinuation, initial = false): Promise<void> => {
+  const submit = async (
+    next: TurnContinuation,
+    initial = false,
+    port?: PortSubmission
+  ): Promise<void> => {
     const submittingSignal = AbortSignal.any([
       signal,
       admission.signal,
@@ -234,7 +256,8 @@ export function openCodeChannel(
         command: command?.name,
         args: slash?.[2],
         agent,
-        variant
+        variant,
+        port
       })
     }
     if (!connection.mcpControl) return dispatch()
@@ -252,8 +275,15 @@ export function openCodeChannel(
       command,
       args,
       agent,
-      variant
-    }: { command?: string; args?: string; agent?: string; variant?: string }
+      variant,
+      port
+    }: {
+      command?: string
+      args?: string
+      agent?: string
+      variant?: string
+      port?: PortSubmission
+    }
   ): Promise<void> => {
     signal.throwIfAborted()
     if (!client || !connection) throw openCodePreparationError('events')
@@ -275,6 +305,8 @@ export function openCodeChannel(
           ).data?.id ?? null
       }
       if (!sessionId) throw new Error('OpenCode 세션 생성 실패')
+      acpSignals ??= new OpenCodeAcpSignals(sessionId)
+      lifecycle.bind(sessionId)
       publish([
         {
           type: 'session.updated',
@@ -298,6 +330,8 @@ export function openCodeChannel(
     if (initial) firstSubmission.resolve()
     waitPhase.sending()
     const messageID = createOpenCodeMessageId()
+    acpSignals?.deliver(messageID, port?.content ?? [{ type: 'text', text: next.text }])
+    port?.onMessageId(messageID)
     const submission = ++submissionEpoch
     if (initial) req.recovery?.onPrompt(messageID)
     submittedPrompt = next.promptUuid
@@ -494,17 +528,29 @@ export function openCodeChannel(
               excludedMcp,
               connection?.mcpControl?.knownServers() ?? []
             )
+          const autoApproved =
+            !excludedTool &&
+            event.type === 'permission.asked' &&
+            preferences?.()?.autoApprovePermissions === true
           const reply = excludedTool
             ? client.permission.reply(
                 { requestID: event.properties.id, directory: req.cwd, reply: 'reject' },
                 { signal: approvalSignal, throwOnError: true }
               )
-            : event.type === 'permission.asked' && preferences?.()?.autoApprovePermissions === true
+            : autoApproved
               ? client.permission.reply(
                   { requestID: event.properties.id, directory: req.cwd, reply: 'once' },
                   { signal: approvalSignal, throwOnError: true }
                 )
               : replyToApproval(client, event, req, approvalSignal)
+          const waitsForUser = isRoot && !excludedTool && !autoApproved
+          if (waitsForUser) {
+            const key = event.properties.id
+            lifecycle.apply({ kind: 'blocked', key })
+            void reply
+              .finally(() => lifecycle.apply({ kind: 'unblocked', key }))
+              .catch(() => undefined)
+          }
           void reply.catch((error: unknown) => {
             if (
               event.type === 'permission.asked' &&
@@ -515,6 +561,14 @@ export function openCodeChannel(
           })
         }
         const mapped = activity.map(event)
+        if (acpSignals) {
+          const received = mapped.events.flatMap((value) =>
+            value.type === 'input.received' && value.uuid
+              ? [{ uuid: value.uuid, text: value.text, origin: value.origin }]
+              : []
+          )
+          for (const acpSignal of acpSignals.map(event, received)) lifecycle.apply(acpSignal)
+        }
         const rootFailure = mapped.events.find((value) => value.type === 'error')
         if (
           event.type === 'session.error' &&
@@ -575,6 +629,18 @@ export function openCodeChannel(
       if (error instanceof McpAdmissionError || initialCallerSignal?.aborted)
         firstSubmission.reject(error)
       else firstSubmission.resolve()
+      const cancelledRun =
+        admission.signal.aborted ||
+        (signal.aborted && (req.signal?.aborted || signal.reason?.name === 'AbortError'))
+      if (!cancelledRun)
+        lifecycle.apply({
+          kind: 'ended',
+          stopReason: 'error',
+          error: {
+            code: ACP_INTERNAL_ERROR,
+            message: error instanceof Error ? error.message : String(error)
+          }
+        })
       if (!closed)
         publish(
           admission.signal.aborted ||
@@ -696,6 +762,7 @@ export function openCodeChannel(
     },
     interrupt: async () => {
       if (closed) return { stillQueued: [] }
+      lifecycle.cancelRequested()
       admission.abort()
       if (!sessionId) {
         controller.abort()
@@ -707,6 +774,44 @@ export function openCodeChannel(
       if (responseOpen) await abortSession(sessionId)
       return { stillQueued: [] }
     },
+    acp: {
+      prompt: (request) => {
+        const key = request.idempotencyKey ?? undefined
+        const known = key !== undefined ? promptKeys.get(key) : undefined
+        if (known) return known
+        const done = (async (): Promise<AcpPromptResponse> => {
+          const text = acpPromptText(request.prompt)
+          if (retiredAfterFailure || closed || ended || signal.aborted)
+            throw new AcpPortError({ code: ACP_REQUEST_CANCELLED, message: '채널이 닫혔다' })
+          let messageId: string | undefined
+          trace.start()
+          admission = new AbortController()
+          await submit({ text }, false, {
+            content: request.prompt,
+            onMessageId: (id) => (messageId = id)
+          })
+          if (!messageId)
+            throw new AcpPortError({ code: ACP_INTERNAL_ERROR, message: 'prompt 를 넘기지 못했다' })
+          return lifecycle.inserted(messageId)
+        })()
+        if (key !== undefined) {
+          promptKeys.set(key, done)
+          done.catch(() => {
+            if (promptKeys.get(key) === done) promptKeys.delete(key)
+          })
+        }
+        return done
+      },
+      cancel: async () => {
+        lifecycle.cancelRequested()
+        if (closed || !sessionId) return
+        admission.abort()
+        interrupted = responseOpen
+        submissionEpoch++
+        mainApproval.abort()
+        if (responseOpen) await abortSession(sessionId)
+      }
+    } satisfies AcpAgentPort,
     setPermissionMode: async () => {
       throw new Error('OpenCode 권한은 도구 요청마다 승인합니다.')
     },
```

### 목록 C — `app/src/agent/adapters/opencode/v1/adapter.ts`

```diff
diff --git a/app/src/agent/adapters/opencode/v1/adapter.ts b/app/src/agent/adapters/opencode/v1/adapter.ts
index a9737483c..7b92cdae8 100644
--- a/app/src/agent/adapters/opencode/v1/adapter.ts
+++ b/app/src/agent/adapters/opencode/v1/adapter.ts
@@ -5,11 +5,21 @@ import { isRecord } from '../../../../shared/obj'
 import type { openFileDatabase } from '../../../../node/infra/db/file-database'
 import { reportError } from '../../../../node/infra/error-report'
 import type { HarnessListedModel } from '../../common/harness-config'
-import type { ManagedMcpRuntime, ManagedMcpSnapshot } from '../../../../node/adapters/common/managed-mcp'
-import type { NativeHistoryRequest, NativeHistoryResult } from '../../../../node/adapters/common/native-history'
+import type {
+  ManagedMcpRuntime,
+  ManagedMcpSnapshot
+} from '../../../../node/adapters/common/managed-mcp'
+import type {
+  NativeHistoryRequest,
+  NativeHistoryResult
+} from '../../../../node/adapters/common/native-history'
 import { routeNativeSession } from '../../../../node/adapters/common/recovery'
 import type { TurnRequest } from '../../common/turn'
-import type { CompleteRequest, LiveTurn, SessionAdapter } from '../../../../node/adapters/common/types'
+import type {
+  CompleteRequest,
+  LiveTurn,
+  SessionAdapter
+} from '../../../../node/adapters/common/types'
 import type { OpenCodeServer } from '../implementation'
 import { openCodeCatalog } from './catalog'
 import { openCodeChannel } from './channel'
@@ -315,8 +325,21 @@ export class OpenCodeAdapter implements SessionAdapter {
   sendMessage(req: TurnRequest): LiveTurn {
     const nativeId = req.nativeSessionId ?? req.sessionId
     let release: () => void | Promise<void> = () => undefined
+    // ACP 갱신의 sessionId 는 Orcinus orca 세션 id 다 — 보존 뒤 복구로 네이티브 id 가 다르면 바꿔 넘긴다(0348).
+    const client = req.acpClient
+    const acpClient =
+      client && nativeId && req.sessionId && nativeId !== req.sessionId
+        ? {
+            update: (notification: Parameters<typeof client.update>[0]) =>
+              client.update(
+                notification.sessionId === nativeId
+                  ? { ...notification, sessionId: req.sessionId! }
+                  : notification
+              )
+          }
+        : client
     const live = openCodeChannel(
-      { ...req, sessionId: nativeId },
+      { ...req, sessionId: nativeId, acpClient },
       async (observer) => {
         const connection = await this.client(
           req.providerSettings?.settings,
```

### 목록 D — `app/scripts/ui-thread-rules.mjs` (`ALLOWED.n`)

```text
policy: { file: 'scripts/policy/opencode-acp-port-docs.test.ts', reason: '정규화 계층 문서 ↔ OpenCode 에이전트 포트 대응 경로 대조(0348 AT-02)' }
e2e:    { file: 'scripts/e2e/opencode-acp-port.cli.integration.test.ts', reason: '실제 OpenCode CLI 통합 — 에이전트 포트의 삽입·상태 갱신과 prompt·cancel 실측(0348 AT-01)' }
```

### 문서

- `docs/arch/backend/provider-runtime.md` 의 포트 절(0347 이 씀)에 OpenCode 대응 자리(`opencode/v1/acp-signals.ts`)와 신호를 더한다. ADR-017 은 고치지 않는다 — OpenCode 대응은 0347 이 이미 적는다(0347 AT-03 이 경로를 잠근다).

## 12. End-to-end 영향

- producer: OpenCode 채널의 수명 기계. consumer: 0347 의 그림자 기록기 — 기록만 한다.
- 기존 소비처: `OpenCodeAdapter.sendMessage` 의 요청에 `acpClient` 가 바뀌어 실릴 수 있다(D-002) — 채널 밖 소비처 없음. 승인 분기의 설정 읽기 횟수 그대로(AC8).

## 13. Lifecycle / 오류 / 정리

- 0347 §13 과 같다. OpenCode 고유: 세션 생성 전 신호는 수명 기계가 모았다가 `bind` 때 보낸다. `run()` 의 `finally` 가 끝나면 `close` 로 수명 기계도 닫힌다.
- 다중 저장소 쓰기: 해당 없음. 문서 산출의 판정 사본: plan · 보드.

## 14. 성능 / 상한

- 이벤트마다 신호 0~(삽입 수 + 2)개 · 기록은 구간마다 몇 줄. 대응의 `delivered` 는 삽입되면 지운다.

## 15. 외부 구현 포트

- 해당 없음 — 0347 계약을 쓴다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 결과 |
|---|---|---|
| 0347 D-002~D-016 | 0347 plan | 유지(D-006) |
| 자동 승인 설정은 요청마다 읽는다 | `opencode/v1/adapter.test.ts` | 유지(D-004) |
| 네이티브 id 라우팅 | `app/src/node/adapters/common/recovery.ts` `routeNativeSession` | 같은 규칙을 ACP 갱신에 적용(D-002) |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화 |
|---|---|
| 실제 CLI AT 가 CI 에서 건너뛴다 | 실측 열 IT 는 CI 에서도 돈다. 게이트·검증은 사용자 PC 에서 돈다(D-005) |
| OpenCode 갱신이 바꾸는 이벤트 모양 | AT 가 깨져 알린다 — 실측 기준은 1.19.0 |
| 0347 구현이 목록과 달라진다 | 0347 의 계약(`acp-port.ts` 목록 A)·수명 기계(목록 B)는 원문 그대로 옮기게 돼 있다. 달라지면 PLAN_GAP |

- 신규 의존성: 없음.

## 18. 영향 받는 파일

- 새 파일: `app/src/agent/adapters/opencode/v1/acp-signals.ts` · UT 3파일 · 보호 사본 3파일.
- 바꾸는 파일: `app/src/agent/adapters/opencode/v1/channel.ts` · `app/src/agent/adapters/opencode/v1/adapter.ts` · `app/scripts/ui-thread-rules.mjs` · `docs/arch/backend/provider-runtime.md`.

## 19. 게이트와 시간 분배

### 시간 분배 (0347 설계 턴의 이 PC 실측으로 계산 — 다시 재지 않았다)

| 작업 | pair 시험 | 핵심 자리 × 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 대응 | VP-05 UT 약 5s · VP-02 IT 약 4.5s | C1 31 + M1 = 32 × 4.4s ≈ 141s | ≈ 150s | 170s |
| T2 — 배선 · id · 그림자 · 회귀 | VP-07 UT 약 5s · VP-06 IT 약 8s(4파일 — `adapter.test.ts` 6.7s) · VP-01 AT 31.4s | C2 46 + C3 13 + C4 9 + M2~M5 = 72 × 4.4s ≈ 317s | ≈ 362s | 380s |
| T3 — 문서 | VP-03 AT 약 4.5s | — | ≈ 5s | 50s |
| 전체 | | 변이 104 | **≈ 517s** | **600s** |

- 근거: 변이 하나 4.2~4.6s(0347 `gate.mjs --task T1` 시제품 실행) · AT 31.4s(0347 시제품) · `adapter.test.ts` 6.7s · 항 수는 이번 dry-run(시제품 트리).
- dry-run 은 핵심 자리 파일이 없는 HEAD 에서 항을 셀 수 없어 멈춘다 — 0347·0348 구현 뒤 정상이다.

### gate.json 요지

| 핵심 자리 | 파일:줄 | oracle |
|---|---|---|
| C1 | `src/agent/adapters/opencode/v1/acp-signals.ts:1-86` | IT-01 사본 · `acp-signals.test.ts` |
| C2 | `src/agent/adapters/opencode/v1/channel.ts:100-825`(바뀐 줄만) | `channel.acp-port.test.ts` |
| C3 | `src/agent/adapters/opencode/v1/adapter.ts:300-360`(바뀐 줄만) | `adapter.acp-port.test.ts` |
| C4 | `src/agent/features/sessions/acp-shadow.ts:1-34` | `acp-shadow.test.ts` |

| 등록 변이 | 무엇을 맞바꾸나 |
|---|---|
| M1 | 오류 이름 칸 max_tokens ↔ refusal |
| M2 | 승인 대기 root ↔ 하위 세션 |
| M3 | 승인 대기 시작 blocked ↔ unblocked |
| M4 | id 바꿈 방향(네이티브 ↔ Orcinus orca) |
| M5 | 그림자 기록의 messageId 자리에 본문 |

### 19-B. census

```text
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n 'lifecycle\.(apply|bind|cancelRequested|inserted|close)\(|acpSignals|acpClient|acpPromptText|AcpPortError|ACP_[A-Z_]+|promptKeys|\bacp:' app/src/agent/adapters/opencode app/src/agent/features/sessions -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites app/src/agent/adapters/opencode/v1/acp-signals.ts:1-86,app/src/agent/adapters/opencode/v1/channel.ts:100-825,app/src/agent/adapters/opencode/v1/adapter.ts:300-360,app/src/agent/features/sessions/acp-shadow.ts:1-34 \
  --excluded app/src/agent/features/sessions/session-runtime.ts:287,app/src/agent/features/sessions/session-runtime.ts:955
```

- 시제품 트리(0347 + 0348 목록): 검색 36줄 · 운반 후보 30 · 목록 30 · 제외 2 · **미분류 0**. 제외 사유는 0347 §19-B 와 같다(값을 바꾸지 않는 배선 — 0347 IT-03 이 잠금).

### 그 밖의 gate

- 0347 구현 뒤 `npm ci`. 비-DB 시험은 `node node_modules/vitest/vitest.mjs run`. 구현 마지막: 전체 게이트 + `npm run lint`·`npm run typecheck`·`node scripts/check-ui-thread.mjs`·`node scripts/check-test-budgets.mjs`.
- 사람 실기: 없음.

### 19-C. ΔV1 — 0347 r1 PLAN_GAP 의 같은 원인 선제 정정

판정: 0347 구현 r1 이 낸 PLAN_GAP 두 건의 원인이 0348 에도 그대로 있다 — 구현 전에 닫는다.

| # | 0347 r1 관측 | 0348 의 같은 자리 | 정정 |
|---|---|---|---|
| 1 | 도구 호출을 첫 본문 바로 뒤에 내는 가짜 모델에서 빠른 PC 는 입력이 도구 라운드 뒤에 닿아 다음 턴이 됐다 | AT-01 실행 중 prompt 장면(가짜 OpenAI 끝점이 도구 호출 조각을 본문 바로 뒤에 낸다) | D-008 — `Reply.holdTool` 로 붙잡고 `acp.prompt` 뒤 `pause(scaleMs(200))` 에 푼다. 0347 r1 트리 + 0348 시제품에서 4/4(33.0s). tsc·eslint 0 |
| 2 | 응답을 영영 두는 변이 6개가 oracle 의 직접 await 때문에 시험 시간 초과까지 기다려 T1 이 425s 늘었다 | C2·C3 oracle(채널·어댑터 UT)이 `acp.prompt` 응답을 기다린다 · C1·C4 oracle 도 구현자 UT 다 | D-007 — UT 표 규칙. 보호 시험 IT-01 은 응답을 기다리지 않아 그대로다 |

- 시간 분배(§19)는 그대로다 — 개당 비용 가정(4.4s)은 0347 r1 의 멈추지 않은 변이와 맞고(이 PC oracle 1회 4.15·4.30s), 초과는 멈춤 때문이었다.
- 보호 시험 실패 확인(ΔV1): AT-01 새 원본은 HEAD(0348 구현 전)에서 `live.acp` 가 없어 실패한다 — 바꾼 것은 가짜 모델의 시점뿐이다.

### 19-D. ΔV2 — 구현 r1.2 게이트 FAIL 정정

판정: 게이트 FAIL(705s/600s · 핵심 생존 변이 24 — `evidence/gate/r1.2.md`)의 원인은 둘이다. 시간 초과는 설계 결함(red 변이에서도 끝까지 기다리는 oracle · 이 PC 의 채널 oracle 비용을 4.4s 로 낮게 잡은 §19)이고, 생존 변이 24개는 동치 6 · 지울 코드 9 · 구현자 UT 공백 9 다.

**1. 시간 — D-009 · D-013**

| 관측 | 원인 | 정정 |
|---|---|---|
| r1.2(`r1.2.json`): C2 oracle 변이 13개(C2 11 · M2·M3)가 19~227s — C2 46개 합 571s · M2·M3 각 34s. 그 밖의 C2 변이는 3.8~5.4s, 다른 자리 변이는 0.7~1.1s | 채널 UT 는 상태를 `vi.waitFor` 로 기다린다. 기본 대기는 5s × 배율 3 = 15s(`scripts/test-time.mjs`)라, 상태를 깨는 변이는 실패하는 시험마다 15s 나 시험 시간 초과까지 기다린다 | C2·C3·M2~M4 의 oracle 을 `vitest run --bail 1 --testTimeout 2000 <UT>` 로 — 첫 실패에서 멈추고 한 시험을 2초로 묶는다 |
| 이 PC: 채널 oracle 1회 8.5s(vitest 시작 약 3.5s + 채널 UT 19개 3.65s). §19 는 4.4s 로 잡았다 | `vi.waitFor` 기본 간격 50ms — 시험마다 대기 수 × 50ms | 채널 UT 의 상태 대기 간격 2ms — UT 19개 0.87s, oracle 1회 5.8s(시제품) |
| 이 PC: 위 둘을 넣은 시제품 트리의 전체 게이트 623s(아래 표) | vitest 1회 시작 약 3.5s 중 1.8s 가 `vitest.config.ts` 의 `partitionTestFiles`(시험 소스 1312개 · 8.7MB 읽기) — 게이트는 약 100회 띄운다 | 선행 handoff 0349(시험 풀 분류 캐시, D-013) 뒤에 r1.3 게이트를 돈다 |

| 이 PC 전체 게이트 | 실측 — ΔV2 시제품 트리 · 대기 2ms(`gate.mjs 0348 --label dv2-probe`, 결과 파일은 지움) | 실측 — 목록 B ΔV2 최종 · 대기 2ms · [0349](../0349-test-pool-cache/plan.md) 캐시 시제품(`dv2-cache-probe`, 결과 파일은 지움) |
|---|---|---|
| pair 6 | 63.9s(VP-01 AT 34.4s) | 65.6s(VP-01 AT 39.4s) |
| oracle 기준 실행 4 | 20.8s | 22.5s |
| 변이 | 93개 534.6s — 개당 C1 4.85 · C2 6.68 · C3 5.80 · C4 4.80 · 등록 6.16s | 92개 378.9s — 개당 C1 3.41 · C2 5.06 · C3 3.69 · C4 2.99 · 등록 4.97s |
| 합 | **623s — 예산 초과** | **477s** |

- 작업 예산(캐시 실측): T1 125.7s → 160 · T2 332.4s → 420 · T3 8.9s → 20. 칸 8개를 더하면 채널 oracle 1회가 약 0.4s 늘어 T2 약 350s 다. 0349 구현이 공유 브랜치에 들어오기 전에는 이 PC 에서 0348 전체 게이트(r1.3 IMPL_DONE · verify)를 돌리지 않는다.
- 캐시 시제품 게이트의 판정 값: 핵심 생존 변이는 칸 1~8 의 대상 10개(`531-and1` · `545-and2` · `565-ternary1` · `634-or1·or2·or3` · `641-ternary2` · `646-ternary1·ternary2` · `784-or2`)뿐이었다.
- 첫 시제품 게이트(`dv2-probe`)의 판정 값: 핵심 생존 변이 11개 — 그중 `634-and2` 는 D-010 ④ 로 지운 항이고 나머지가 칸의 대상이다. 동치 6건은 등록대로 빠졌다.

**2. 생존 변이 24개 판정** (줄 번호: r1.2 → 목록 B ΔV2 적용 뒤)

| r1.2 생존 변이 | 판정 | 처리 |
|---|---|---|
| `acp-signals.ts:33-nullish5` · `:34-nullish2` | 동치 — 없는 키는 `BY_FINISH[undefined]`·`BY_ERROR[undefined]` 도 undefined 라 같은 분기로 간다. `?? ''` 는 색인 타입만 맞춘다 | D-011 등록 |
| `channel.ts:566-and3` · `566-and4`(→ `565`) | 동치 — activity 가 내는 이벤트 중 uuid 를 가진 것은 하네스 입력뿐이고(`native-input.ts:63-70`), 그 uuid 는 늘 조각 id 다 | D-011 등록 |
| `channel.ts:780-ternary1`(→ `779`) | 동치 — 키가 없으면 넣지도 않으므로 `get(undefined)` 은 늘 undefined 다(0347 D-021 과 같다) | D-011 등록 |
| `channel.ts:793-if1`(→ `793`) | 동치 — `submit` 은 `submitPrepared` 가 messageID 를 알린 뒤에만 풀린다(`mcp-control.ts:200` `submit` 은 `action(excluded)` 결과만 돌려준다) | D-011 등록 |
| `channel.ts:122-nullish1·nullish2` · `123-ternary2` | 지울 코드 — 첫 제출이 대응을 만들고 `bind` 하므로 시작 때의 세션 id 는 쓰이지 않는다 | D-010 ① |
| `channel.ts:784-or3·or4·or5` | 지울 코드 — `closed`·`ended` 는 `controller.abort()` 와 같은 동기 구간에서만 참이 된다(`close` · `run` finally). 둘을 지우면 `signal.aborted` 가 닫힘을 맡고 기존 시험이 그 항(→ `784-or3`)을 잡는다 | D-010 ② |
| `channel.ts:807-or3` | 지울 코드 — `acp.cancel` 이 `interrupt` 의 일부만 다시 짰다 | D-010 ③ — `live.interrupt()` |
| `channel.ts:634-and2` | 지울 코드 — `req.signal` 이 끊기면 `signal` 도 끊기고(`AbortSignal.any`, 90행) `signal.reason` 은 끊긴 뒤에만 있다. `signal.aborted &&` 는 판정을 바꾸지 않는다 | D-010 ④ |
| `adapter.ts:331-and4` | 지울 코드 — `nativeId` 가 비면 감싼 client 는 `sessionId: ''` 갱신만 바꾸는데 그런 갱신은 나가지 않는다 | D-010 ⑤ |
| `channel.ts:532-and1`(→ `531`) | UT 공백 — 제외 도구는 자동 승인 설정을 읽지 않는다(D-004) | 칸 1 |
| `channel.ts:546-and2`(→ `545`) | UT 공백 — 제외 도구 거부는 상태를 바꾸지 않는다(0347 D-012) | 칸 2 |
| `channel.ts:566-ternary1`(→ `565`) | UT 공백 — 하네스 입력이 아닌 이벤트는 삽입이 아니다 | 칸 3 |
| `channel.ts:633-or1` · `634-or4` · `634-or5`(→ `634-or1·or2·or3`) | UT 공백 — 입장 중단 · 바깥 신호(사유 무관) · AbortError 중단은 취소다(0347 D-007) | 칸 4 · 5 · 6 |
| `channel.ts:634-and3` | UT 공백 — 그 밖의 사유로 끊긴 실행은 오류다(0347 D-013). D-010 ④ 의 식 정리로 이 항은 없어지고 칸 7 이 같은 동작을 잠근다 | 칸 7 |
| `channel.ts:641-ternary2` | UT 공백 — 오류 끝의 메시지는 `Error.message` 다 | 칸 7 |
| `channel.ts:784-or2` | UT 공백 — 실패 은퇴는 SSE 정리(`for await` 가 부르는 반복기 `return`)를 기다린 뒤에야 controller 를 끊는다. 그 사이의 `acp.prompt` 도 -32800 이다(배선 규칙 6 · `pushTurn` 의 `restartBeforeAccept` 와 같은 뜻) | 칸 8 |

- D-010 ④ 로 창 이벤트도 `cancelledRun` 을 써서 바뀐 줄의 `646-ternary1·ternary2` 가 이번 라운드 항이 된다 — 칸 4·7 의 창 이벤트 단언이 잡는다.
- 측정(이 PC · bail oracle): 첫 ΔV2 트리 C2 항 36개 305s — red 21 · green 15(동치 4 + UT 공백 11). 최종 목록 B 에서 바뀐 줄 항 8개 — `784-if1`·`784-or3` red, `634-or1·or2·or3`·`646-ternary1·ternary2`·`784-or2` green(칸 4~8 의 대상). 최종 트리 dry-run: 변이 92(C1 31 · C2 35 · C3 12 · C4 9 · 등록 5).
- census(§19-B 명령, C2 줄 `100-810`): 검색 35줄 · 운반 후보 29 · 목록 29 · 제외 2 · **미분류 0**.

**목록 B·C ΔV2** — r1.2(`2a4010b66`)에 적용할 diff(prettier·typecheck·eslint 0 · pair 시험 7파일 89/89 · `opencode/` 시험은 better-sqlite3 ABI 기준선 `native-cursor.test.ts` 7개 밖 전부 통과):

```diff
diff --git a/app/src/agent/adapters/opencode/v1/adapter.ts b/app/src/agent/adapters/opencode/v1/adapter.ts
index 7b92cdae8..e4ce0e02a 100644
--- a/app/src/agent/adapters/opencode/v1/adapter.ts
+++ b/app/src/agent/adapters/opencode/v1/adapter.ts
@@ -328,7 +328,7 @@ export class OpenCodeAdapter implements SessionAdapter {
     // ACP 갱신의 sessionId 는 Orcinus orca 세션 id 다 — 보존 뒤 복구로 네이티브 id 가 다르면 바꿔 넘긴다(0348).
     const client = req.acpClient
     const acpClient =
-      client && nativeId && req.sessionId && nativeId !== req.sessionId
+      client && req.sessionId && nativeId !== req.sessionId
         ? {
             update: (notification: Parameters<typeof client.update>[0]) =>
               client.update(
diff --git a/app/src/agent/adapters/opencode/v1/channel.ts b/app/src/agent/adapters/opencode/v1/channel.ts
index d4b3e6f4d..b72b39e9f 100644
--- a/app/src/agent/adapters/opencode/v1/channel.ts
+++ b/app/src/agent/adapters/opencode/v1/channel.ts
@@ -119,10 +119,9 @@ export function openCodeChannel(
   }
   let sessionId = req.sessionId
   // ACP v2 에이전트 포트(0348) — root 세션의 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
-  const lifecycle = createAcpLifecycle(req.acpClient, sessionId ?? '')
-  let acpSignals: OpenCodeAcpSignals | undefined = sessionId
-    ? new OpenCodeAcpSignals(sessionId)
-    : undefined
+  // 첫 제출(submitPrepared initial)이 세션을 정하며 대응을 만들고 수명 기계를 bind 한다 — 그 전에는 신호가 없다.
+  const lifecycle = createAcpLifecycle(req.acpClient)
+  let acpSignals: OpenCodeAcpSignals | undefined
   const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
   type PortSubmission = { content: AcpContentBlock[]; onMessageId(id: string): void }
   const aborted = (): NormalizedEvent => ({
@@ -629,9 +628,10 @@ export function openCodeChannel(
       if (error instanceof McpAdmissionError || initialCallerSignal?.aborted)
         firstSubmission.reject(error)
       else firstSubmission.resolve()
+      // 취소로 끝난 실행인가(입장 중단 · 바깥 신호 · AbortError 중단) — 창 이벤트(turn.aborted)와 ACP 끝이 같은 판정을 쓴다.
+      // signal.reason 은 중단된 뒤에만 있고, req.signal 이 끊기면 signal 도 끊긴다(AbortSignal.any).
       const cancelledRun =
-        admission.signal.aborted ||
-        (signal.aborted && (req.signal?.aborted || signal.reason?.name === 'AbortError'))
+        admission.signal.aborted || req.signal?.aborted || signal.reason?.name === 'AbortError'
       if (!cancelledRun)
         lifecycle.apply({
           kind: 'ended',
@@ -643,8 +643,7 @@ export function openCodeChannel(
         })
       if (!closed)
         publish(
-          admission.signal.aborted ||
-            (signal.aborted && (req.signal?.aborted || signal.reason?.name === 'AbortError'))
+          cancelledRun
             ? [aborted()]
             : [
                 {
@@ -685,7 +684,7 @@ export function openCodeChannel(
       await pumping
     }
   }
-  return {
+  const live: LiveTurn = {
     providerGeneration: generation,
     async submitInitial(signal) {
       initialCallerSignal = signal
@@ -781,7 +780,8 @@ export function openCodeChannel(
         if (known) return known
         const done = (async (): Promise<AcpPromptResponse> => {
           const text = acpPromptText(request.prompt)
-          if (retiredAfterFailure || closed || ended || signal.aborted)
+          // 실패 은퇴는 SSE 정리를 기다린 뒤에야 controller 를 끊는다 — 그 사이 입력도 거부한다. 닫기·실행 끝은 signal 이 덮는다.
+          if (retiredAfterFailure || signal.aborted)
             throw new AcpPortError({ code: ACP_REQUEST_CANCELLED, message: '채널이 닫혔다' })
           let messageId: string | undefined
           trace.start()
@@ -802,14 +802,9 @@ export function openCodeChannel(
         }
         return done
       },
+      // session/cancel 은 interrupt 와 같은 동작이다(영수증만 버린다).
       cancel: async () => {
-        lifecycle.cancelRequested()
-        if (closed || !sessionId) return
-        admission.abort()
-        interrupted = responseOpen
-        submissionEpoch++
-        mainApproval.abort()
-        if (responseOpen) await abortSession(sessionId)
+        await live.interrupt()
       }
     } satisfies AcpAgentPort,
     setPermissionMode: async () => {
@@ -821,4 +816,5 @@ export function openCodeChannel(
     },
     backgroundTask: async () => false
   }
+  return live
 }
```

**gate.json ΔV2**: C2·C3·M2~M4 의 oracle → `oracleCommand`(bail · testTimeout) · C2 줄 `100-810`(목록 B ΔV2 뒤 파일은 820줄 — 끝은 항이 없는 메서드) · `equivalents` 6건 · 작업 예산 T1 160 · T2 420 · T3 20. 등록 변이 원문은 그대로다.

**구현자 할 일(r1.3)** — 0349 구현이 공유 브랜치에 들어온 뒤 전체 게이트를 돈다(D-013).

1. 목록 B·C ΔV2 를 적용한다(`git apply`).
2. `channel.acp-port.test.ts` 의 상태 대기를 간격 2ms 도우미 하나로 모은다(D-009).
3. 같은 파일에 다음 입력 칸을 더한다. 응답은 D-007(settle)로, 창 이벤트는 채널이 낸 배치로 본다.

| 칸 | 입력 | 기대 | 잡는 변이 |
|---|---|---|---|
| 1 | root 의 `permission.asked` — MCP 제외 도구 · 자동 승인 설정 켬 | 설정 읽기 0회 · 거부 응답 | `531-and1` |
| 2 | root 의 `permission.asked` — MCP 제외 도구 | `requires_action` 없음 | `545-and2` |
| 3 | root 세션의 하네스 입력이 아닌 이벤트(예: 어시스턴트 텍스트 조각) | `user_message` 없음 | `565-ternary1` |
| 4 | 세션이 정해진 뒤 첫 prompt 를 넘기는 중(`promptAsync` 가 신호를 따르며 응답하지 않음)에 `acp.cancel` | 창에 `turn.aborted` · `error` 없음 · `stopReason: 'error'` 갱신 없음 | `634-or1` · `646-ternary2` |
| 5 | running 뒤 채널 바깥 신호(`req.signal`)를 AbortError 가 아닌 사유로 중단(`abort(new Error('x'))`) | idle(cancelled) · 창에 `turn.aborted` | `634-or2` |
| 6 | running 뒤 controller 가 AbortError 로 중단(예: 승인 응답이 `name: 'AbortError'` 오류로 실패) | idle(cancelled) | `634-or3` |
| 7 | running 뒤 controller 가 다른 오류로 중단(예: 승인 응답이 `new Error('boom')` 으로 실패) | idle(error -32603) · `error.message` 가 `'boom'` · 창에 `error` | `641-ternary2` · `646-ternary1` |
| 8 | root 하네스 오류로 은퇴한 뒤 SSE 정리 전(흉내 이벤트 반복기의 `return` 을 붙잡음)에 `acp.prompt` | -32800 · `promptAsync` 를 더 부르지 않음 | `784-or2` |

4. 전체 게이트를 돈다. 남는 green 은 등록한 동치 6건뿐이어야 한다.

## READY self-review

- [x] 0347 결정을 상속하고(D-006) 새 결정만 적었다. 사용자 요구(시간으로 나눈 것 전부 · 두 번 하지 않기 · 이전 결과 사용)를 D-001·D-003·D-005 로 잡았다.
- [x] 각 AC 가 동작 기준·보호 시험·경로를 갖는다. NEW 노드마다 REQUIRED pair, INHERITED 노드에 REGRESSION pair 가 있다.
- [x] 보호 시험 원본 3파일이 `tests/` 에 있고 HEAD 에서 실패한다(§7 주의사항). prettier(앱 설정)·eslint 0.
- [x] census 미분류 0 · 핵심 자리마다 원문 인용과 좁은 oracle · 등록 변이 원문이 시제품과 한 번씩 맞는다.
- [x] 시간 분배 합 ≈ 517초 ≤ 600초(이 PC 실측값으로 계산).
- [x] 보드의 0348 후보 행을 승격했다.
- [x] ΔV2: 목록 B·C ΔV2 적용 트리에서 pair 7파일 89/89 · prettier·typecheck·eslint 0 · census 미분류 0 · `gate.mjs --dry-run` 변이 92. 동치 6건은 시제품 게이트에서 등록대로 빠졌다. 시간은 이 PC 실측 623s → 0349 캐시 시제품을 더해 477s(D-013).

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1.3)

| 필드 | 내용 |
|---|---|
| 구현 보고 | ΔV2 목록 B·C 를 `channel.ts`·`adapter.ts` 에 `git apply`. UT `channel.acp-port.test.ts`: 상태 대기를 간격 2ms `waitState` 하나로 모음(D-009) · §19-D 칸 1~8 입력 추가(흉내 SSE 반복기 `return` 을 붙잡는 `returnGate` · 제외 MCP 도구용 `mcpControl` · 승인 응답 실패 `replyError` 하네스 옵션). UT 27/27. 보호 시험 3파일 원본과 `cmp` 동일 |
| 게이트 결과 | [`evidence/gate/r1.3.md`](evidence/gate/r1.3.md) · **PASS** · 134s/600s(최종 트리) · 보호 시험 3/3 동일 · pair 6/6 · 변이 92 — red 86 · green 6(등록 동치 6). 작업별: T1 PASS 23s/160s · T2 PASS 101s/420s · T3 PASS 1s/20s. VP-01 은 실제 OpenCode 1.19.0 CLI 로 4/4(10.7s) |
| 설계 대비 차이 | 없음 — 목록 B·C ΔV2 그대로. 대체 메커니즘 없음(만료·공유·재진입·무효화 축 해당 없음) |
| Product/UX 파생 검토 | 사용자 대면 문자열·상태 추가 없음. 취소 경로(첫 prompt 넘기는 중 cancel · 바깥 신호 · AbortError 승인 실패)는 창에 `turn.aborted`, 그 밖의 실패는 `error` — 칸 4~7 이 창 배치로 단언. 은퇴 뒤 SSE 정리 전 입력은 -32800 으로 거부되고 넘기지 않음(칸 8) |
| 발견 | (1) 같은 라운드 앞 커밋(partial)에서 칸 4 를 "첫 prompt 수락 뒤 두 번째 prompt 중 cancel" 로 잘못 세워 `turn.aborted` 가 안 보였다 — plan 입력(첫 prompt 를 넘기는 중)대로 고치자 통과. 구현 결함 아님. (2) 이 환경은 OpenCode CLI 가 없어 AT-01 이 skip(4) 되던 것을 scratchpad 에 `opencode-ai@1.19.0` 설치(PATH)로 실제 실행. (3) 범위 밖: `npm run lint`(--fix) 가 무관한 41파일을 다시 써서 되돌림 — 저장소에 prettier 미적용 파일이 있다(별도) |

- 테스트 파일 규칙: 바꾼 시험은 `channel.acp-port.test.ts` 하나 — unit 풀(자식 프로세스·SQLite 없음), 시간 값은 고정 지연 20·50ms(1초 임계 아래) · `check-test-budgets` 통과.
- CI(로컬 대응): `npm run lint` 0 errors · `npm run typecheck` 0 · `check-ui-thread` OK · `check-test-budgets` OK. `opencode`·`common`·`sessions` 시험 686 중 679 통과, 실패 7 은 `native-cursor.test.ts` 의 better-sqlite3 바인딩 미빌드(환경 기준선 — plan §19-D 와 같은 7건). push 뒤 ci.yml 은 검증자가 확인.
- 대상 커밋: `331f05e`(r1.3) · `70b4e66`(증거) — PR 브랜치 해시, `main` 미병합 (verify 1 기입)

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|

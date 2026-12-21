# Plan — 0364-processor-session-events

> **plan/DRAFT** — 범위 · 이어받는 결정 · 끝 상태 계약 · 진입점 · 영향 보호 시험 후보 · 선행만 적는다(0362 D-023). 선행 handoff 가 verify PASS 한 뒤 그 트리에서 READY 로 올린다 — 보호 시험 · `gate.json` · §10 census · 시간 분배는 그때 쓴다. 분할 시리즈의 결정 원장 정본은 [0362 plan](../0362-acp-fact-slots/plan.md) §3 이고, 시리즈 단계 표는 [시리즈 design](../0359-session-events-storage/design.md) §1 이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0364-processor-session-events` |
| 작성자 | Claude Code |
| 일자 | 2026-12-21 |
| 매핑 | H5 4단계 다섯 분할 중 3 — 처리기 · 조정자 · 송신기가 받은 ACP 와 처리기 사실로 세션 이벤트를 바로 만들고 짝 장치를 지운다. 동작 보존(DB 호출열 · 화면 대화) |
| 상태 | DRAFT |
| 선행 | [0363](../0363-acp-background-facts/plan.md) verify PASS(0362 의 `_meta` 사실 자리 · 0363 의 백그라운드 경로 위에 선다) |
| 기준 커밋 | READY 때 — 0363 PASS 트리 |
| 구현 | Claude(D-011) |

## 1. 범위

- **범위**: 처리기가 ACP(표준 필드 · 0362 `_meta` · 확장)와 처리기 사실만으로 세션 이벤트를 만든다. 조정자는 그 위에서 정착 · 턴 규칙을, 송신기는 묶음 키를 매겨 저장 · 창으로 보낸다. 짝 장치(`acpSourceOf` · `takeAcp` · `acp-received.ts`)를 지운다. 개발 모드 흉내 어댑터가 ACP 를 낸다(D-036).
- **비범위**: 백그라운드 경로(0363) · 어댑터 옛 출력 · `NormalizedEvent` 타입 · 퇴역 대응표 삭제(0365) · SDK 연결 · `AcpAgentPort` · `AcpClientPort` 삭제(0366). 저장 `turn.*` · 창 `oo:chat:event` 계약은 그대로다(D-006).

## 2. 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-006 · D-016 | 처리기 · 조정자 · 송신기는 세션 이벤트로 일한다 — 옛 이벤트는 처리기 밖으로 나가지 않는다. 짝 장치를 지운다 |
| D-012 | 송신기의 묶음 키는 짝 없이 ACP id · 상태 전이로 정한다 — 아래 K1~K6 |
| D-005 | 처리기 기본값 — 분류가 없거나 모양이 다르면 끝 사유 error 의 메시지로 `stream_error`(retryable false) |
| D-028 | 묶지 못한 실패(세션 id 없는 오류)의 운반을 처리기 사실로 정한다 |
| D-033 | 과도기 중복을 닫는다 — 처리기가 `*OfMeta` 로 읽어 세션 확정 · 오류 여부의 출처가 ACP 하나가 된다 |
| D-036 | 끝에 어댑터 밖 코드는 옛 이벤트 값을 읽지도 만들지도 않는다 · 흉내 어댑터도 ACP 를 낸다 |
| D-008 · D-011 · D-015 · D-018 · D-020 · D-035 | 동작 보존 · Claude 구현 · ACP 로만 건넘 · 끝 상태 규범 · S-12 기준 · 현재 상태 문서 |

### D-012 — 짝 없는 묶음 키(옛 0362 plan §20 을 옮김 — 규범)

| 칸 | 지금(옛 이벤트) | 끝 상태(세션 이벤트 · ACP) |
|---|---|---|
| K1 지금 묶음 | 글 · 생각 조각은 지금 묶음 키(없으면 새로) | 채널 세션의 `agent_message*` · `agent_thought*` → 지금 묶음 키(없으면 새로) |
| K2 소유 | 도구 결과는 그 도구를 시작한 묶음 키(`messageKeySource: 'owner'`) | 끝 상태 `tool_call_update` → `toolCallId` 를 처음 본 묶음 키 · 출처 owner |
| K3 시작 기록 | `tool.call.started` 가 toolRunId → 키 | `tool_call` · in_progress 갱신이 toolCallId → 키 |
| K4 새 묶음 | `telemetry`(응답 끝) · 사용자 삽입 커밋에서 지움 | 채널 세션 idle · 사용자 삽입(`prompt.accepted` · 하네스 자체 입력 커밋)에서 지움 |
| K5 구간 | 구간 시작 메시지 키(`boundaryKeys`) — 실패 영수증이 가리킴 | `_meta` 구간 id 의 첫 소유자 아닌 내용의 키(0360 H12) |
| K6 하위 세션 | 부모 도구 안 일은 지금 묶음 키 | 하위 세션 갱신 → 지금 묶음 키 |

- 같은 입력에서 키 열은 기준 트리와 같다 — 0359 · 0360 골든이 저장 · 창의 `messageKey` 를 본다.
- K4 의 "채널 세션 idle" 은 끝 사유 있는 idle 이다 — 0362 D-027 의 끝 사유 없는 다시 알림 idle 은 묶음을 바꾸지 않는다(READY 때 시험 행으로).

## 3. 끝 상태 계약(READY 때 AC 로 옮긴다)

| 칸 | 끝 상태 |
|---|---|
| 처리기 입력 | 어댑터 출력 중 ACP 만 읽는다 — `live.eventBatches` 를 읽는 처리기 코드 0(`session-runtime.ts:515-517` · `:947` · `:1030` 자리) |
| 실패 | 닫는 idle 의 `_meta` error · failure(`errorOfMeta` · `failureOfMeta`)로 `error` 세션 이벤트를 만든다. 없거나 모양이 다르면 D-005 기본값. 끝 사유 없는 다시 알림 idle(D-027)은 실패마다 하나씩 |
| 세션 확정 · 거둠 · 오류 여부 | `sessionPatchOfMeta` · `isRetractedMeta` · `isErrorOfMeta` 로 읽는다 — 옛 `session.updated` · `tool.call.retracted` · `isError` 를 읽는 곳 0 |
| 조정자 합성 | 조정자가 만들던 `error` · `turn.aborted` · `telemetry` · `turn.retrying` · `message.committed` · 도구 정착(`tool.call.completed`)을 세션 이벤트로 만든다 |
| 처리기 사실 | 처리기 · 턴 경로가 만들던 `session.updated`(권한 모드 등) · `input.echo` · `turn.aborted` · 시작 오류를 세션 이벤트(또는 처리기 사실)로 만든다 |
| 송신기 | 받은 세션 이벤트에 K1~K6 로 묶음 키를 매긴다 — 짝 장치 · `takeAcp` 0 |
| 흉내 어댑터 | 개발 모드 `MockAdapter` 가 ACP 를 낸다(시나리오 출력을 `createAcpContent` · 수명 기계로) — 옛 출력 삭제는 0365 |
| 보존 | 0359 · 0360 골든 green(DB 호출열 · 화면 대화 · `messageKey`) |

## 4. 진입점(기준 트리 `520ae9a` — READY 때 0363 PASS 트리로 다시 센다)

| 쪽 | 파일 · 좌표 |
|---|---|
| 처리기 | `features/sessions/session-runtime.ts` — `eventBatches` `:515-517` · `:947` · `:1030` · 짝 `:39-40` · `:377` · `:431` · `:1344` · 합성 `input.echo` `:229` · `NormalizedEvent` 20 |
| 짝 장치 | `features/sessions/acp-received.ts`(파일 전체) · `adapters/common/acp-content.ts:40`(`acpSourceOf`) · `app/agent-host/bootstrap.ts:243`(`takeAcp`) |
| 송신기 | `app/agent-host/persistence-sender.ts` — `takeAcp` `:18` · `:27` · `:55` · `:280-282` · `:537` · `:595` · 도구 정착 `:281` · `:706` · `NormalizedEvent` 16 |
| 조정자 | `features/chat/turn-coordinator.ts` — `message.committed` `:236` · `:464` · `input.echo` `:293` · `error` `:299-304` · `:641` · `turn.aborted` `:352` · `telemetry` `:603` · `turn.retrying` `:674` |
| 정착 · 하위 | `features/chat/settle.ts:78` · `:130` · `subagent-settlement.ts:68-89` · `stop-subagent.ts` · `turn-sinks.ts:30` · `features/approvals/permission-bridge.ts` |
| 턴 경로 | `app/chat-turn/send.ts:372` · `:446` · `:606` · `:757`(`session.updated`) · `permission-mode-observer.ts:29` · `index.ts:82`(`turn.aborted`) · `app/agent-host/bootstrap.ts:251`(`error`) |
| 발행기 | `features/sessions/session-publisher.ts`(5) · `contracts/session-publisher.ts`(5) |
| 흉내 어댑터 | `adapters/claude/mock.ts:59-62`(`eventBatches` 만) · `mock-scenarios.ts` |

- 셈 명령: `git grep -nE "type: '(error|turn\.retrying|message\.committed|turn\.aborted|telemetry|tool\.call\.completed|session\.updated|input\.echo)'" 520ae9a -- app/src/agent/features app/src/agent/app ':!*.test.*' ':!*.testfixture.*'` → 26줄(위 표에 모두 있음).

## 5. 영향 보호 시험 후보

`node docs/handoff/0362-acp-fact-slots/split-census.mjs 0364`(기준 트리, 주석 줄 제외) — 어댑터 밖 원본 중 짝 장치 · 옛 종류 문자열 · 처리기 출력 직접 읽기 · `NormalizedEvent` · `eventBatches` 묶음이 나오는 보호 원본 32(사본 없음 2). 후보일 뿐이다: READY 설계 턴이 끝 상태의 옛 어휘로 다시 세고 시제품에서 앞 보호 사본을 돌려 확정한다(D-020). 옛 0362 r1.6 은 식별자만 센 목록이 7 을 놓쳤다.

| 출처 | 사본 | 묶음 출현 |
|---|---|---|
| 0333 | `src/agent/app/claude-input.cli.integration.test.ts` | KIND 4 · SEND 1 |
| 0342 | `scripts/e2e/claude-context-window.cli.integration.test.ts` | KIND 1 · SEND 1 |
| 0342 | `scripts/e2e/claude-live-channel.cli.integration.test.ts` | KIND 2 · SEND 1 |
| 0344 | `src/agent/features/sessions/session-publisher.test.ts` (사본 없음) | BG 4 · NE 4 · KIND 2 |
| 0344 | `src/agent/app/agent-host/session-publisher.routes.test.ts` (사본 없음) | BG 3 · NE 4 · KIND 25 |
| 0345 | `src/shared/session-events.contract.test.ts` | BG 5 · NE 2 · RETIRED 4 · KIND 25 |
| 0345 | `scripts/policy/session-protocol-docs.test.ts` | BG 1 · NE 7 · RETIRED 1 · KIND 4 |
| 0346 | `src/agent/features/sessions/session-publisher.stages.test.ts` | BG 2 · NE 2 · KIND 1 |
| 0346 | `src/agent/app/agent-host/session-order.test.ts` | NE 17 · PAIR 1 · KIND 9 |
| 0347 | `src/agent/features/sessions/session-runtime.acp-port.test.ts` | BATCH 1 · NE 4 · PORT 3 · KIND 2 · SEND 2 |
| 0350 | `src/agent/app/chat-turn/post-turn.port-hold.test.ts` | BATCH 3 · NE 8 · PORT 3 · KIND 6 · SEND 2 |
| 0350 | `src/agent/features/sessions/session-runtime.port-state.test.ts` | BATCH 3 · NE 11 · PORT 3 · KIND 13 · SEND 16 |
| 0350 | `src/agent/features/sessions/session-runtime.acp-state.test.ts` | BATCH 3 · PORT 3 · SEND 2 |
| 0351 | `src/agent/features/sessions/session-runtime.acp-scope.test.ts` | BATCH 3 · PORT 5 · SEND 1 |
| 0352 | `src/agent/features/sessions/session-runtime.acp-config.test.ts` | BATCH 3 · PORT 5 · KIND 2 · SEND 1 |
| 0352 | `src/agent/features/sessions/session-runtime.acp-config-defaults.test.ts` | BATCH 3 · PORT 5 · KIND 2 · SEND 1 |
| 0353 | `src/agent/features/sessions/session-runtime.acp-prompt.test.ts` | BATCH 3 · NE 5 · PORT 2 · KIND 2 · SEND 1 |
| 0353 | `src/agent/app/chat-turn/claude-acp-prompt.test.ts` | PORT 1 · SEND 1 |
| 0353 | `src/agent/app/chat-turn/opencode-acp-prompt.test.ts` | NE 3 · KIND 3 · SEND 1 |
| 0354 | `src/agent/features/sessions/session-runtime.acp-insertion.test.ts` | BATCH 3 · NE 7 · PORT 5 · KIND 12 · SEND 2 |
| 0354 | `src/agent/features/chat/turn-coordinator.insertion.test.ts` | NE 6 · KIND 4 |
| 0354 | `src/agent/app/chat-turn/claude-insertion-confirm.test.ts` | KIND 3 |
| 0354 | `src/agent/app/chat-turn/opencode-insertion-confirm.test.ts` | KIND 3 |
| 0354 | `scripts/policy/acp-insertion-adr.test.ts` | KIND 3 |
| 0355 | `src/agent/features/sessions/session-runtime.acp-requests.test.ts` | BATCH 3 · NE 3 · PORT 6 · KIND 1 · SEND 1 |
| 0355 | `src/agent/app/chat-turn/acp-user-requests.test.ts` | NE 5 · KIND 4 · SEND 1 |
| 0357 | `src/agent/features/sessions/session-runtime.acp-cancel.test.ts` | BATCH 3 · PORT 6 · KIND 1 · SEND 1 |
| 0359 | `scripts/e2e/session-events-storage.testfixture.ts` | KIND 1 |
| 0359 | `scripts/policy/session-events-storage-adr.test.ts` | PAIR 1 |
| 0360 | `src/shared/session-events.screen.contract.test.ts` | NE 2 · KIND 1 |
| 0360 | `scripts/policy/session-events-screen-adr.test.ts` | NE 1 |
| 0361 | `src/shared/host-protocol.lifecycle.contract.test.ts` | KIND 1 |

- 묶음 기호: PAIR 짝 장치 · KIND 옛 이벤트 종류 문자열 · SEND 처리기 출력 직접 읽기(`runtime.send` 등) · NE `NormalizedEvent` · BATCH `eventBatches` · PORT 손으로 만든 ACP 포트(0366) · BG 백그라운드 옛 이름(0363) — 정의는 `split-census.mjs` 머리말.
- 처리기 시험의 가짜 어댑터가 `eventBatches` 를 내는 원본(BATCH)은 처리기가 ACP 만 읽으면 입력이 사라진다 — 이 handoff 가 가짜 어댑터를 ACP 로 다시 쓴다.

## 6. READY 때 정할 것

- 크기: 진입점이 처리기 · 조정자 · 송신기 셋이고 후보 32 다. 10분 예산 · 진입점 하나 원칙(D-022)에 맞지 않으면 추가 분할을 사용자에게 묻는다(분할 수는 사용자 결정이다).
- 묶지 못한 실패의 처리기 사실 모양(D-028) · 공용 표본이 `unbound` 로 따로 세는 자리(0362 §10 선언 경계 (a)).
- 조정자 합성 `error` · `turn.retrying` 의 세션 이벤트 자리(0362 §10 선언 경계 (b)).
- 과도기 중복을 닫은 뒤의 `session.info` 세션 이벤트 처분(저장 · 창으로 가는지)과 `oo.isError` 의 출처.
- ACP 세션 id: `routeNativeSession`(`node/adapters/common/recovery.ts:4-26`)은 옛 묶음의 세션 id 만 바꾼다 — 처리기가 ACP 만 읽을 때 같은 규칙이 지켜지는 자리.
- 공유 표본(`contract-turn-events` · `contract-persistence`) 정정과 소비자 시험.

## 7. 참조(규범 아님 — D-024)

- 옛 0362 브랜치 `claude/kind-ramanujan-03z3fq`: `docs/handoff/0362-acp-sdk-complete/plan.md` §20(§10-A 포트를 건너는 사실 · D-012) · §21~§23(처리기 · 조정자 · 송신기 차례 PLAN_GAP 셋 — 차례를 규범으로 적어 생긴 실패, D-018) · `prototype-dv1.patch`(거둠 자리) · `[구현자 기입]` r1.7 · r1.7.2(세션 런타임 시험 헬퍼 이전) · r1.7.4(취소 · 철회 정착).
- 옛 브랜치의 임시 다리(`acpOwners` · `OO_ACP_FLUSH`)는 가져오지 않는다.

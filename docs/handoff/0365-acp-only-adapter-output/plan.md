# Plan — 0365-acp-only-adapter-output

> **plan/DRAFT** — 범위 · 이어받는 결정 · 끝 상태 계약 · 진입점 · 영향 보호 시험 후보 · 선행만 적는다(0362 D-023). 선행 handoff 가 verify PASS 한 뒤 그 트리에서 READY 로 올린다 — 보호 시험 · `gate.json` · §10 census · 시간 분배는 그때 쓴다. 분할 시리즈의 결정 원장 정본은 [0362 plan](../0362-acp-fact-slots/plan.md) §3 이고, 시리즈 단계 표는 [시리즈 design](../0359-session-events-storage/design.md) §1 이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0365-acp-only-adapter-output` |
| 작성자 | Claude Code |
| 일자 | 2026-12-21 |
| 매핑 | H5 4단계 다섯 분할 중 4 — 어댑터 출력을 ACP 하나로 하고 옛 이벤트 이름과 퇴역 대응표를 지운다. 동작 보존(DB 호출열 · 화면 대화) |
| 상태 | DRAFT |
| 선행 | [0364](../0364-processor-session-events/plan.md) verify PASS(어댑터 밖 코드가 옛 이벤트 값을 읽지 않는 트리 — D-036) |
| 기준 커밋 | READY 때 — 0364 PASS 트리 |
| 구현 | Claude(D-011) |

## 1. 범위

- **범위**: `LiveTurn.eventBatches` · `ProviderMessageBatch` 를 지운다. 하네스 해석의 중간 표현은 어댑터 사설 타입 `HarnessEvent` 로 포트 밖에 나가지 않는다. `NormalizedEvent` · `RetiredEventSuccessors` 와 그 타입만 쓰던 계약 · 표본을 지우고, 남은 타입 이름 참조는 독립 타입으로 바꾼다(`SessionPatch` 포함). 흉내 어댑터의 옛 출력을 지운다.
- **비범위**: 하네스 해석 규칙(`claude/map.ts` · `opencode/v1/map.ts`)을 다시 쓰지 않는다(D-003 — 이름과 자리만 옮긴다). SDK 연결 · `AcpAgentPort` · `AcpClientPort` 삭제(0366).

## 2. 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-003 | 어댑터 출력은 ACP 하나다 — ACP 는 어댑터 한 곳(`acp-content` · 하네스 `acp-signals` · 수명 기계)에서 만든다 |
| D-009 | 나머지 옛 이름(`NormalizedEvent` · `RetiredEventSuccessors`)과 그 타입만 쓰던 계약 · 표본을 지운다 |
| D-036 | 어댑터 쪽만 바꾼다 — 어댑터 밖은 타입 이름 참조를 독립 타입으로 바꾸는 일만 남는다 |
| D-025 | 0362 IT-02(ACP 충분성)가 이 handoff 의 선행 증명이다 — 옛 이벤트가 없어지면 IT-02 의 처분을 정한다 |
| D-008 · D-011 · D-015 · D-018 · D-020 · D-035 | 동작 보존 · Claude 구현 · ACP 로만 건넘 · 끝 상태 규범 · S-12 기준 · 현재 상태 문서 |

## 3. 끝 상태 계약(READY 때 AC 로 옮긴다)

| 칸 | 끝 상태 |
|---|---|
| 포트 출력 | `LiveTurn` 에 `eventBatches` 가 없다 — 어댑터 출력은 ACP(수명 기계가 보내는 `session/update` · 확장)뿐 |
| 하네스 해석 | 해석 결과 타입은 어댑터 사설 `HarnessEvent` — `src/agent/adapters/**` 밖에서 import 0 |
| 옛 이름 | `app/src` 생산 코드에서 `NormalizedEvent` · `ProviderMessageBatch` · `RetiredEventSuccessors` 0 |
| 독립 타입 | 어댑터 밖의 타입 이름 참조(`SessionPatch` · 사용량 · 도구 호출 페이로드 등)는 세션 이벤트 · ACP 타입이나 그 자리의 독립 타입이다 |
| 흉내 어댑터 | `MockAdapter` 는 ACP 만 낸다(0364 가 붙인 ACP 출력이 하나 남는다) |
| 보존 | 0359 · 0360 골든 green(DB 호출열 · 화면 대화 · `messageKey`) |

## 4. 진입점(기준 트리 `520ae9a` — READY 때 0364 PASS 트리로 다시 센다)

`git grep -nE "\bNormalizedEvent\b" 520ae9a -- app/src ':!*.test.*' ':!*.testfixture.*'` → 34 파일(처리기 · 조정자 · 송신기 몫은 0364 가 먼저 지운다).

| 쪽 | 파일 · 좌표 |
|---|---|
| 포트 타입 | `node/adapters/common/types.ts:38` · `:55`(`eventBatches`) · `ProviderMessageBatch` · `node/adapters/common/recovery.ts:4-26`(`routeNativeSession` — 옛 묶음 세션 id 바꿈) |
| Claude 어댑터 | `claude/adapter.ts:1120`(묶음 생성기) · `:1326-1327` · `map.ts`(16) · `input-receipts.ts`(5) · `error-classifier.ts`(3) · `native-history-map.ts`(2) · `mock.ts:59-62` · `mock-scenarios.ts`(6) |
| OpenCode 어댑터 | `opencode/v1/channel.ts:91` · `:976`(`eventBatches: batches()`) · `map.ts`(7) · `activity.ts`(7) · `native-input.ts`(2) · `native-history.ts`(2) |
| 어댑터 공용 | `common/acp-content.ts`(7 — 입력 타입) |
| 정의 | `shared/ipc.ts`(5 — 합집합) · `:884`(`RetiredEventSuccessors`) |
| 타입 이름 참조(어댑터 밖) | `shared/message-id.ts`(2) · `shared/session-events.ts`(2) · `node/shared/protocol.ts`(2) · `data/features/usage/tracker.ts`(2) · `data/features/history/tool-call-payload.ts`(2) · `data/features/history/writer.ts`(1) · `app/src/AGENTS.md`(2 — 네이밍 문장) |

## 5. 영향 보호 시험 후보

`node docs/handoff/0362-acp-fact-slots/split-census.mjs 0365`(기준 트리, 주석 줄 제외) — 어댑터 쪽 원본 중 `eventBatches` · `NormalizedEvent` · 옛 종류 문자열 묶음이 나오는 것과 퇴역 대응표를 쓰는 것 24(0362 자신의 원본 4 · 0362 가 S-12 로 고친 0351 원본 2 포함). 후보일 뿐이다: READY 설계 턴이 끝 상태의 옛 어휘로 다시 세고 시제품에서 앞 보호 사본을 돌려 확정한다(D-020).

| 출처 | 사본 | 묶음 출현 |
|---|---|---|
| 0339 | `scripts/e2e/managed-mcp.cli.integration.test.ts` | BATCH 6 · PORT 2 · KIND 5 |
| 0343 | `src/agent/adapters/claude/adapter.sdk-hooks.test.ts` | BATCH 1 · PORT 2 |
| 0345 | `src/shared/session-events.contract.test.ts` | BG 5 · NE 2 · RETIRED 4 · KIND 25 |
| 0345 | `scripts/policy/session-protocol-docs.test.ts` | BG 1 · NE 7 · RETIRED 1 · KIND 4 |
| 0347 | `scripts/e2e/claude-acp-port.cli.integration.test.ts` | BATCH 1 · PORT 6 · KIND 1 |
| 0348 | `scripts/e2e/opencode-acp-port.cli.integration.test.ts` | BATCH 1 · PORT 6 · KIND 1 |
| 0351 · 0362 | `src/agent/adapters/common/acp-content.recorded.test.ts` | NE 15 · PORT 3 · KIND 22 |
| 0351 | `scripts/e2e/claude-acp-content.cli.integration.test.ts` | BATCH 1 · PORT 3 |
| 0351 | `scripts/e2e/opencode-acp-content.cli.integration.test.ts` | BATCH 1 · PORT 4 |
| 0351 · 0362 | `src/agent/adapters/opencode/v1/channel.acp-content.test.ts` | BATCH 3 · PORT 4 |
| 0352 | `src/agent/adapters/opencode/v1/channel.acp-config.test.ts` | BATCH 3 · PORT 5 |
| 0352 | `scripts/e2e/claude-acp-config.cli.integration.test.ts` | KIND 2 · SEND 1 |
| 0352 | `src/agent/adapters/opencode/v1/channel.acp-config-defaults.test.ts` | BATCH 3 · PORT 5 |
| 0355 | `src/agent/adapters/claude/adapter.acp-requests.test.ts` | BATCH 1 · PORT 3 |
| 0355 | `src/agent/adapters/opencode/v1/channel.acp-requests.test.ts` | BATCH 3 · PORT 1 |
| 0356 | `src/agent/adapters/claude/adapter.acp-background.test.ts` | BATCH 1 · PORT 1 |
| 0356 | `src/agent/adapters/opencode/v1/channel.acp-background.test.ts` | BATCH 3 · PORT 1 |
| 0356 | `scripts/e2e/claude-acp-background.cli.integration.test.ts` | BATCH 1 · PORT 1 |
| 0357 | `src/agent/adapters/claude/adapter.acp-cancel.test.ts` | BATCH 1 · PORT 15 |
| 0357 | `src/agent/adapters/opencode/v1/channel.acp-cancel.test.ts` | BATCH 3 · PORT 4 |
| 0362 | `src/agent/adapters/common/acp-fact-slots.test.ts` | NE 9 · KIND 94 |
| 0362 | `src/agent/adapters/common/acp-fact-carrier.testfixture.ts` | NE 3 · KIND 2 |
| 0362 | `src/agent/adapters/claude/acp-fact-carrier.test.ts` | BATCH 1 · NE 3 · PORT 1 |
| 0362 | `src/agent/adapters/opencode/v1/acp-fact-carrier.test.ts` | BATCH 1 · NE 3 · PORT 1 · KIND 1 |

- 묶음 기호: BATCH `eventBatches` · NE `NormalizedEvent` · KIND 옛 이벤트 종류 문자열 · RETIRED 퇴역 대응표 · PORT 손으로 만든 ACP 포트(0366) · BG 백그라운드 옛 이름(0363) · SEND 처리기 출력 직접 읽기 — 정의는 `split-census.mjs` 머리말.
- 어댑터 시험 다수는 가짜 하네스 → `eventBatches` 소비로 도는 하네스를 쓴다 — 포트 출력이 ACP 하나가 되면 관측을 처리기 client 기록으로 옮긴다.

## 6. READY 때 정할 것

- 0362 보호 원본의 처분: IT-02(`acp-fact-slots` — `NormalizedEvent['type']` 컴파일 시간 대조) · 운반 표본 · IT-03 · IT-04 는 옛 이벤트와 ACP 를 맞대어 본다 — 옛 이벤트가 없어지면 `HarnessEvent` → ACP 대조로 다시 쓸지, 골든이 덮는 몫이라 SUPERSEDED 로 둘지.
- `HarnessEvent` 의 자리(어댑터 공용 · 하네스별)와 `check-ui-thread` 배치 규칙.
- `routeNativeSession` 을 ACP 세션 id 바꿈으로 옮길지 — 0364 가 정한 규칙을 잇는다.
- 0364 가 넘긴 과도기 파일(0364 D-061): `adapters/common/channel-run.ts` · `LiveTurn.eventBatches` 와 그것을 뺀 타입 `LiveChannel`(`node/adapters/common/types.ts`) · `agent/shared/model-output.ts`(어댑터만 쓴다)를 지운다.
- 0364 뒤에도 옛 이벤트 이름이 남는 현재 상태 문서(D-035): 0364 시제품 트리에서 14 파일이다 — `docs/arch/backend/provider-runtime.md` 58줄 · `docs/IPC_CONTRACT.md` 31줄(§3 표) · 그 밖 12. 검색은 옛 종류 이름의 `rg -c`, READY 때 다시 센다.
- 문서: `app/src/AGENTS.md` 네이밍 문장 · `docs/arch/backend/provider-runtime.md` 현재 상태(D-035). `scripts/policy/session-protocol-docs.test.ts`(0345 보호)의 `RetiredEventSuccessors` 기대는 이 handoff 의 S-12 다.

## 7. 참조(규범 아님 — D-024)

- 옛 0362 브랜치 `claude/kind-ramanujan-03z3fq`: `docs/handoff/0362-acp-sdk-complete/plan.md` §24(남은 옛 이름 소비처의 자리 대조) · §26(ΔV6 — S-12 목록 누락) · `s12-census.mjs`(옛 종류 문자열 셈) · `[구현자 기입]` r1.6(0354 보호 사본 ↔ 세션 이벤트 어휘) · r1.7(생산 typecheck 0).
- 옛 브랜치의 임시 다리(`acpOwners` · `OO_ACP_FLUSH`)는 가져오지 않는다.

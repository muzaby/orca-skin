# Plan — 0363-acp-background-facts

> **plan/DRAFT** — 범위 · 이어받는 결정 · 끝 상태 계약 · 진입점 · 영향 보호 시험 후보 · 선행만 적는다(0362 D-023). 선행 handoff 가 verify PASS 한 뒤 그 트리에서 READY 로 올린다 — 보호 시험 · `gate.json` · §10 census · 시간 분배는 그때 쓴다. 분할 시리즈의 결정 원장 정본은 [0362 plan](../0362-acp-fact-slots/plan.md) §3 이고, 시리즈 단계 표는 [시리즈 design](../0359-session-events-storage/design.md) §1 이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0363-acp-background-facts` |
| 작성자 | Claude Code |
| 일자 | 2026-12-21 |
| 매핑 | H5 4단계 다섯 분할 중 2 — 백그라운드 사실 · 하네스 원본 기록을 ACP 로 건너게 하고 백그라운드 경로 페이로드를 세션 이벤트로 바꾼다. 동작 보존(DB 행 · 패널 상태) |
| 상태 | DRAFT |
| 선행 | [0362](../0362-acp-fact-slots/plan.md) verify PASS |
| 기준 커밋 | READY 때 — 0362 PASS 트리 |
| 구현 | Claude(D-011) |

## 1. 범위

- **범위**: 백그라운드 사실(task · snapshot · call · connection · control)과 하네스 원본 메시지가 옛 묶음 필드(`ProviderMessageBatch.providerEvents`) 대신 ACP 확장 갱신으로 포트를 건넌다. 창 `oo:chat:backgroundEvent` 와 기록 `provider.event` 의 페이로드가 세션 이벤트가 된다. `BackgroundEvent` · `ProviderMessageEvent` 이름을 지운다.
- **비범위**: 턴 내용 · 실패 · 세션 확정의 소비자 전환(0364) · `eventBatches` · `NormalizedEvent` 삭제(0365) · SDK 연결(0366) · 0356 ACP 백그라운드 갱신(터미널 · `task:` 도구 호출 · 하위 세션 · 목록)은 그대로.

## 2. 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-007 | 창 · 기록 페이로드를 세션 이벤트로(task · call · control → `session.task`, snapshot · connection → `session.state`). 원본 메시지는 확장 알림 `_com.orcinus-orca/provider_message` 로 받아 저장 기록으로만 보낸다 |
| D-019 | 사실은 세션 이벤트의 `oo.backgroundFact` 에 산다. 사실 타입 `BackgroundFact` 는 기록 행 모양 그대로, 포트는 확장 갱신 `_com.orcinus-orca/background_fact` |
| D-009 | 백그라운드 둘(`BackgroundEvent` · `ProviderMessageEvent`)만 — 나머지 옛 이름은 0365 |
| D-008 · D-011 · D-018 · D-020 · D-035 | 동작 보존 · Claude 구현 · 끝 상태 규범 · S-12 기준 · 현재 상태 문서는 같은 구현에서 |
| D-015 | 처리기가 받던 백그라운드 사실도 ACP(확장)로 포트를 건넌다 |

## 3. 끝 상태 계약(READY 때 AC 로 옮긴다)

| 칸 | 끝 상태 |
|---|---|
| 포트 | 어댑터가 낸 사실(task · snapshot · call)은 확장 갱신 `_com.orcinus-orca/background_fact`(몸통 `{ sessionUpdate, fact }`, 알림 `sessionId` = `fact.sessionId`)로 건넌다. 처리기(connection) · 제어기(control)가 만드는 사실은 포트를 건너지 않는다 |
| 세션 이벤트 | `{ type: 'session.task' \| 'session.state', sessionId: fact.sessionId, oo: { backgroundFact: fact } }` — ACP 값 없음. `SessionEventOoValues` 는 이 칸만 더한다 |
| 경로 | 사실 세션 이벤트는 백그라운드 경로(창 `oo:chat:backgroundEvent` · 기록 `provider.event`)로만 간다 — 턴 저장 스트림 · `oo:chat:event` 로 가지 않는다 |
| 기록 | 데이터 호스트는 `oo.backgroundFact` 로 지금과 같은 행을 쓴다(`event_type` · `event_key` · `payload_json` 그대로) |
| 창 | `backgroundStore` 가 받은 세션 이벤트의 `oo.backgroundFact` 를 지금 규칙으로 적용한다 — 패널 상태는 기준 트리와 같다 |
| 원본 기록 | 하네스 원본 메시지는 `_com.orcinus-orca/provider_message` 로 처리기가 받아 저장 기록으로만 보낸다 — 세션 이벤트가 아니고 창으로 가지 않는다 |
| 옛 필드 | `ProviderMessageBatch.providerEvents` 를 지운다 — 어댑터 밖에서 백그라운드 사실을 옛 묶음으로 읽는 곳 0 |

## 4. 진입점(기준 트리 `520ae9a` — READY 때 0362 PASS 트리로 다시 센다)

`git grep -nE "\b(BackgroundEvent|ProviderMessageEvent)\b" 520ae9a -- app/src ':!*.test.*' ':!*.testfixture.*'` → 20 파일.

| 쪽 | 파일(출현 수 · 좌표) |
|---|---|
| 타입 · 채널 | `shared/background-task.ts:63`(`BackgroundEvent`) · `:100`(`ProviderMessageEvent`) · `shared/ipc.ts:31`(`chatBackgroundEvent`) |
| 어댑터 | `claude/background.ts`(7) · `claude/adapter.ts:1140` · `:1250`(`providerEvents`) · `opencode/v1/activity.ts:111-114` · `opencode/v1/channel.ts:257-263` · `:598` · `:802`(`acpContent.background` — 0356 갱신) · `:838-842` · `common/acp-content.ts`(2) · `common/turn.ts`(2) · `node/adapters/common/recovery.ts:15-21`(사실 세션 id 바꿈) |
| 에이전트 호스트 | `features/chat/background-controller.ts`(6) · `background-tasks.ts`(3) · `app/agent-host/background-records.ts`(4) · `app/chat-turn/background.ts:14` · `deps.ts:30` · `persistence-sender.ts:63` · `:792-793`(`provider.event` 요청) · `features/sessions/session-publisher.ts`(2) · `contracts/session-publisher.ts`(2) · `node/infra/ipc/send.ts`(2) · `node/shared/peer-protocol.ts:54`(`provider.event` 요청 종류) |
| 데이터 호스트 | `data-host/persistence-receiver.ts:160-164` · `history/writer.ts:120` · `:139` · `infra/db/background-task-queries.ts`(3) |
| 창 | `features/chat/store/backgroundStore.ts`(4) · `shared/api/transport/oo.ts`(2) · `api/ipc.ts`(2) · `api/bridge.ts`(2) |

## 5. 영향 보호 시험 후보

`node docs/handoff/0362-acp-fact-slots/split-census.mjs 0363`(기준 트리, 주석 줄 제외) — 백그라운드 옛 이름 묶음(BG)이 나오는 보호 원본 5(사본 없음 2). 후보일 뿐이다: READY 설계 턴이 끝 상태의 옛 어휘로 다시 세고 시제품에서 앞 보호 사본을 돌려 확정한다(D-020). 패널 페이로드의 사실 종류 문자열(`task.*` 등)로만 기대는 원본은 이 셈에 잡히지 않는다.

| 출처 | 사본 | 묶음 출현 |
|---|---|---|
| 0344 | `src/agent/features/sessions/session-publisher.test.ts` (사본 없음) | BG 4 · NE 4 · KIND 2 |
| 0344 | `src/agent/app/agent-host/session-publisher.routes.test.ts` (사본 없음) | BG 3 · NE 4 · KIND 25 |
| 0345 | `src/shared/session-events.contract.test.ts` | BG 5 · NE 2 · RETIRED 4 · KIND 25 |
| 0345 | `scripts/policy/session-protocol-docs.test.ts` | BG 1 · NE 7 · RETIRED 1 · KIND 4 |
| 0346 | `src/agent/features/sessions/session-publisher.stages.test.ts` | BG 2 · NE 2 · KIND 1 |

- 묶음 기호: BG 백그라운드 옛 이름 · NE `NormalizedEvent` · KIND 옛 이벤트 종류 문자열 · RETIRED 퇴역 대응표(정의는 `split-census.mjs` 머리말).
- 사본 없음 2: 0344 gate 가 든 사본이 기준 트리에 없다 — READY 때 그 gate 의 `protectedTests` 가 낡았는지 가른다.

## 6. READY 때 정할 것

- 기록 행 대조 시험: 같은 하네스 입력에서 백그라운드 기록 행(`event_type` · `event_key` · `payload_json`)과 패널 상태가 기준 트리와 같음을 보이는 보호 시험(0359 · 0360 골든이 백그라운드 경로를 덮는지 먼저 확인).
- 사실 세션 id: `routeNativeSession`(`recovery.ts:4-26`)이 옛 묶음의 사실 세션 id 를 바꾼다 — ACP 확장 갱신의 세션 id 가 같은 규칙을 지키는 자리.
- 문서: `IPC_CONTRACT.md` 백그라운드 채널 행 · `docs/arch/` 현재 상태(D-035). `scripts/policy/session-protocol-docs.test.ts`(0345 보호)가 문서 문장을 보면 그 기대 변경은 이 handoff 의 S-12 다.
- 공유 표본 `contract-background-events` · `contract-persistence` 의 바뀌는 칸과 소비자 시험.

## 7. 참조(규범 아님 — D-024)

- 옛 0362 브랜치 `claude/kind-ramanujan-03z3fq`: `docs/handoff/0362-acp-sdk-complete/plan.md` §24(ΔV5 — D-019 끝 상태 표 · 남은 옛 이름 소비처 대조) · `prototype-dv5.patch`(타입만) · `[구현자 기입]` r1.3.1(원본 기록 이전) · r1.4 · r1.4.1(사실 세션 이벤트 전환 · 어댑터 확장 포트).
- 옛 브랜치의 임시 다리(`acpOwners` · `OO_ACP_FLUSH`)는 가져오지 않는다.

# Plan — 0366-acp-sdk-connect

> **plan/DRAFT** — 범위 · 이어받는 결정 · 끝 상태 계약 · 진입점 · 영향 보호 시험 후보 · 선행만 적는다(0362 D-023). 선행 handoff 가 verify PASS 한 뒤 그 트리에서 READY 로 올린다 — 보호 시험 · `gate.json` · §10 census · 시간 분배는 그때 쓴다. 분할 시리즈의 결정 원장 정본은 [0362 plan](../0362-acp-fact-slots/plan.md) §3 이고, 시리즈 단계 표는 [시리즈 design](../0359-session-events-storage/design.md) §1 이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0366-acp-sdk-connect` |
| 작성자 | Claude Code |
| 일자 | 2026-12-21 |
| 매핑 | H5 4단계 다섯 분할 중 5(마지막) — 어댑터를 SDK `agent()` 앱, 처리기를 `client()` 앱으로 잇고 손으로 만든 ACP 포트를 지운다. ADR-030 과 앞 ADR 상태 갱신. 동작 보존(DB 호출열 · 화면 대화) |
| 상태 | DRAFT |
| 선행 | [0365](../0365-acp-only-adapter-output/plan.md) verify PASS(어댑터 출력이 ACP 하나인 트리) |
| 기준 커밋 | READY 때 — 0365 PASS 트리 |
| 구현 | Claude(D-011) |
| 의존성 | 새 의존성 없음 — `@agentclientprotocol/sdk` 2.15.0 이 기준 트리에 있다(`app/package.json:35`) · 프록시 `adapters/common/acp-sdk.ts`(값) · `shared/acp/sdk.ts`(타입) |

## 1. 범위

- **범위**: 어댑터는 SDK `agent()` 앱, 처리기는 SDK `client()` 앱으로 채널마다 같은 프로세스 안에서 `connect` 한다. `AcpAgentPort` · `AcpClientPort` 와 그림자 client(`createAcpShadow`)를 지운다. ADR-030 을 쓰고 ADR-015 · 026 · 027 의 상태와 링크를 고친다.
- **비범위**: ACP 내용 · `_meta` 자리 · 세션 이벤트 · 묶음 키(0362~0365 가 끝낸 계약 그대로). 프로세스 사이 연결(다른 호스트로 ACP 를 보내는 일)은 하지 않는다 — 같은 프로세스 안 연결이다(D-004).

## 2. 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-004 | SDK `agent()` · `client()` 앱과 `connect` — 연결은 받은 메시지를 받은 차례로 배달하고, 처리기는 세션의 `session/update` 를 받은 차례로 적용한다 |
| D-010 · D-035 | ADR-030 새로 · ADR-015 · ADR-026 · ADR-027 상태와 링크 · `docs/arch/backend/provider-runtime.md` · `app/src/AGENTS.md` 네이밍 문장 |
| D-008 · D-011 · D-015 · D-018 · D-020 | 동작 보존 · Claude 구현 · ACP 로만 건넘 · 끝 상태 규범 · S-12 기준 |
| 0358 D-005 · ADR-026 결정 7 | 앱 · 연결 API 는 H5 가 붙인다 — 여기서 닫는다 |

## 3. 끝 상태 계약(READY 때 AC 로 옮긴다)

| 칸 | 끝 상태 |
|---|---|
| 연결 | 채널마다 어댑터 `agent()` 앱과 처리기 `client()` 앱이 같은 프로세스에서 `connect` 로 이어진다 — 처리기 요청(`session/prompt` · `cancel` · 설정 · 확장)과 어댑터 알림 · 요청(`session/update` · `request_permission` · `elicitation/create`)이 모두 이 연결을 지난다 |
| 차례 | 같은 세션의 `session/update` 는 보낸 차례로 처리기에 닿는다 — 0362 D-027 의 실패 다시 알림 차례 포함 |
| 값 | 연결이 메시지를 복제해도 `_meta` 사실(0362 `acp-oo-meta.ts`)이 그대로 읽힌다 — 사실 값은 JSON 이다(분류된 실패는 `cause` 를 뺀다, D-026) |
| 옛 포트 | `AcpAgentPort` · `AcpClientPort` · `createAcpShadow` · `LiveTurn.acp` · `TurnRequest.acpClient` 0 |
| 프록시 | SDK 값 import 는 프록시 `acp-sdk.ts` 한 곳(ADR-026 결정 3 · `scripts/policy/acp-sdk-proxy.test.ts`) |
| 문서 | ADR-030(H5 4단계의 결정 — 분할 다섯의 끝 상태) · ADR-015 · 026 · 027 상태 · 링크 |
| 보존 | 0359 · 0360 골든 green(DB 호출열 · 화면 대화 · `messageKey`) |

## 4. 진입점(기준 트리 `520ae9a` — READY 때 0365 PASS 트리로 다시 센다)

`git grep -nE "\b(AcpAgentPort|AcpClientPort|createAcpShadow)\b" 520ae9a -- app/src ':!*.test.*' ':!*.testfixture.*'` 와 `LiveTurn.acp` · `TurnRequest.acpClient` 자리.

| 쪽 | 파일 · 좌표 |
|---|---|
| 포트 정의 | `adapters/common/acp-port.ts:50`(`AcpAgentPort`) · `:86`(`AcpClientPort`) · `node/adapters/common/types.ts:77`(`LiveTurn.acp`) · `adapters/common/turn.ts:241`(`TurnRequest.acpClient`) |
| 어댑터 쪽 | `claude/adapter.ts:117` · `:1421`(`satisfies AcpAgentPort`) · `opencode/v1/channel.ts:32` · `:1023` · `common/acp-lifecycle.ts:25` · `:56`(client 주입) · `common/acp-requests.ts:27` · `:356` |
| 처리기 쪽 | `features/sessions/session-runtime.ts:25` · `:38` · `:419`(그림자 client) · `:1354-1357` · `acp-session-state.ts:9` · `:14` · `:52` · `acp-shadow.ts:4-14` |
| SDK 프록시 | `adapters/common/acp-sdk.ts`(값) · `shared/acp/sdk.ts`(타입) — 기준 트리의 SDK import 는 이 둘뿐 |
| ADR | `docs/decisions/015-acp-v2-session-protocol.md` · `026-acp-sdk-adoption.md:3`(상태 — "SDK 앱·연결 API 는 H5") · `:21`(결정 7) · `027-session-events-storage.md:3` · `:25`(짝 장치 "4단계에서 지운다") · `028-session-events-screen.md:3` · `:26` · `029-shell-lifecycle-names.md:3` · `:26` |

## 5. 영향 보호 시험 후보

`node docs/handoff/0362-acp-fact-slots/split-census.mjs 0366`(기준 트리, 주석 줄 제외) — 손으로 만든 ACP 포트 묶음(PORT)이 나오는 보호 원본 40(0362 자신의 원본 3 · 0362 가 S-12 로 고친 0351 원본 2 포함). 후보일 뿐이다: 0364 · 0365 가 다시 쓴 원본은 그 트리의 어휘로 바뀌어 있다 — READY 설계 턴이 0365 PASS 트리에서 다시 세고 시제품에서 앞 보호 사본을 돌려 확정한다(D-020).

| 출처 | 사본 | 묶음 출현 |
|---|---|---|
| 0339 | `scripts/e2e/managed-mcp.cli.integration.test.ts` | BATCH 6 · PORT 2 · KIND 5 |
| 0343 | `src/agent/adapters/claude/adapter.sdk-hooks.test.ts` | BATCH 1 · PORT 2 |
| 0347 | `src/agent/adapters/common/acp-lifecycle.stages.test.ts` | PORT 2 |
| 0347 | `src/agent/adapters/claude/acp-signals.recorded.test.ts` | PORT 2 |
| 0347 | `src/agent/features/sessions/session-runtime.acp-port.test.ts` | BATCH 1 · NE 4 · PORT 3 · KIND 2 · SEND 2 |
| 0347 | `scripts/e2e/claude-acp-port.cli.integration.test.ts` | BATCH 1 · PORT 6 · KIND 1 |
| 0348 | `src/agent/adapters/opencode/v1/acp-signals.recorded.test.ts` | PORT 2 |
| 0348 | `scripts/e2e/opencode-acp-port.cli.integration.test.ts` | BATCH 1 · PORT 6 · KIND 1 |
| 0350 | `src/agent/app/chat-turn/post-turn.port-hold.test.ts` | BATCH 3 · NE 8 · PORT 3 · KIND 6 · SEND 2 |
| 0350 | `src/agent/features/sessions/session-runtime.port-state.test.ts` | BATCH 3 · NE 11 · PORT 3 · KIND 13 · SEND 16 |
| 0350 | `src/agent/features/sessions/session-runtime.acp-state.test.ts` | BATCH 3 · PORT 3 · SEND 2 |
| 0351 · 0362 | `src/agent/adapters/common/acp-content.recorded.test.ts` | NE 15 · PORT 3 · KIND 22 |
| 0351 | `src/agent/features/sessions/session-runtime.acp-scope.test.ts` | BATCH 3 · PORT 5 · SEND 1 |
| 0351 | `scripts/e2e/claude-acp-content.cli.integration.test.ts` | BATCH 1 · PORT 3 |
| 0351 | `scripts/e2e/opencode-acp-content.cli.integration.test.ts` | BATCH 1 · PORT 4 |
| 0351 · 0362 | `src/agent/adapters/opencode/v1/channel.acp-content.test.ts` | BATCH 3 · PORT 4 |
| 0352 | `src/agent/features/sessions/session-runtime.acp-config.test.ts` | BATCH 3 · PORT 5 · KIND 2 · SEND 1 |
| 0352 | `src/agent/adapters/opencode/v1/channel.acp-config.test.ts` | BATCH 3 · PORT 5 |
| 0352 | `src/agent/features/sessions/session-runtime.acp-config-defaults.test.ts` | BATCH 3 · PORT 5 · KIND 2 · SEND 1 |
| 0352 | `src/agent/adapters/opencode/v1/channel.acp-config-defaults.test.ts` | BATCH 3 · PORT 5 |
| 0353 | `src/agent/features/sessions/session-runtime.acp-prompt.test.ts` | BATCH 3 · NE 5 · PORT 2 · KIND 2 · SEND 1 |
| 0353 | `src/agent/app/chat-turn/claude-acp-prompt.test.ts` | PORT 1 · SEND 1 |
| 0354 | `src/agent/features/sessions/session-runtime.acp-insertion.test.ts` | BATCH 3 · NE 7 · PORT 5 · KIND 12 · SEND 2 |
| 0355 | `src/agent/features/sessions/session-runtime.acp-requests.test.ts` | BATCH 3 · NE 3 · PORT 6 · KIND 1 · SEND 1 |
| 0355 | `src/agent/adapters/claude/adapter.acp-requests.test.ts` | BATCH 1 · PORT 3 |
| 0355 | `src/agent/adapters/opencode/v1/channel.acp-requests.test.ts` | BATCH 3 · PORT 1 |
| 0356 | `src/agent/adapters/common/acp-lifecycle.background.test.ts` | PORT 2 |
| 0356 | `src/agent/adapters/claude/adapter.acp-background.test.ts` | BATCH 1 · PORT 1 |
| 0356 | `src/agent/adapters/opencode/v1/channel.acp-background.test.ts` | BATCH 3 · PORT 1 |
| 0356 | `scripts/e2e/claude-acp-background.cli.integration.test.ts` | BATCH 1 · PORT 1 |
| 0357 | `src/agent/features/sessions/session-runtime.acp-cancel.test.ts` | BATCH 3 · PORT 6 · KIND 1 · SEND 1 |
| 0357 | `src/agent/adapters/claude/adapter.acp-cancel.test.ts` | BATCH 1 · PORT 15 |
| 0357 | `src/agent/adapters/opencode/v1/channel.acp-cancel.test.ts` | BATCH 3 · PORT 4 |
| 0359 | `scripts/e2e/session-events-storage.test.ts` | PORT 1 |
| 0359 | `scripts/e2e/session-events-source.test.ts` | PORT 1 |
| 0360 | `scripts/e2e/session-events-screen.test.ts` | PORT 1 |
| 0360 | `scripts/e2e/session-events-screen-source.test.ts` | PORT 1 |
| 0362 | `src/agent/adapters/common/acp-lifecycle.failure.test.ts` | PORT 2 |
| 0362 | `src/agent/adapters/claude/acp-fact-carrier.test.ts` | BATCH 1 · NE 3 · PORT 1 |
| 0362 | `src/agent/adapters/opencode/v1/acp-fact-carrier.test.ts` | BATCH 1 · NE 3 · PORT 1 · KIND 1 |

- 묶음 기호: PORT 손으로 만든 ACP 포트(`AcpAgentPort` · `AcpClientPort` · `acpClient` · `createAcpShadow` · `live.acp` · `.acp.prompt` 등) · BATCH · NE · KIND · SEND 는 앞 handoff 몫 — 정의는 `split-census.mjs` 머리말.
- 0359 · 0360 골든 하네스 넷(`scripts/e2e/session-events-*.test.ts`)이 포트를 한 번씩 쓴다 — 골든이 이 handoff 의 보존 기준이므로 READY 설계 턴이 골든 하네스를 먼저 SDK 연결로 옮겨 기준 트리에서 같은 값을 내는지 본다.

## 6. READY 때 정할 것

- 연결 수명: 채널(`LiveTurn`) 하나에 연결 하나인지, 닫기 · 중단 · 하네스 종료 때 연결을 끊는 차례(옛 r1 의 "다리"가 맡던 자리).
- 배달 시점: SDK 연결은 메시지를 다음 이벤트 루프 작업에 배달한다(ADR-026 결정 7 · `포기한 것` 절 "배달 시점이 바뀌어 동작이 달라진다") — 그 차이를 골든 · 처리기 순서 시험으로 닫는 자리.
- 출처 표지: `ACP_ORIGIN_META`(`acp-port.ts`)를 처리기가 받은 갱신의 출처로 쓰는 자리(`acp-session-state.ts:9` · `acp-shadow.ts:4`)가 연결 뒤에도 같은 값을 받는지.
- ADR-028 · ADR-029 의 "4단계" 언급(`028:3` · `:26` · `029:3` · `:26`)을 ADR-030 링크로 고칠지(D-010 목록 밖 — READY 때 더한다).

## 7. 참조(규범 아님 — D-024)

- 옛 0362 브랜치 `claude/kind-ramanujan-03z3fq`: `docs/decisions/030-acp-sdk-complete.md`(ADR-030 초안) · `app/src/agent/adapters/common/acp-connection.ts`(어댑터 `agent()` 앱) · `app/src/agent/features/sessions/acp-client-app.ts`(처리기 `client()` 앱) · `docs/handoff/0362-acp-sdk-complete/plan.md` §11-A(r1 — SDK 앱 연결 · 다리) · `[구현자 기입]` r1.3.2(ADR-030 · 문서 링크).
- 옛 브랜치의 임시 다리(`acpOwners` · `OO_ACP_FLUSH`)는 가져오지 않는다.

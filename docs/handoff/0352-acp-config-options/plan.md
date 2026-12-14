# Plan — 0352-acp-config-options

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정은 [0351 design.md](../0351-acp-content-updates/design.md)(H3b·H4b 설계)가 갖고, 이 plan 이 그중 설정 옵션을 정정·확정한다(D-001).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0352-acp-config-options` |
| 작성자 | Claude Code |
| 일자 | 2026-12-14 |
| 매핑 | 재설계 시리즈 H3b·H4b 의 둘째 구현 — 보드 `## 새 handoff 후보` "설정 옵션" 행 승격 |
| 상태 | READY — V1 + ΔV1(verify 1 RETURN_TO_PLAN D1·D2 정정 · §19-E) |
| 선행 | 0351(내용 갱신) verify PASS |
| V mode | `Baseline V` — 설정 모듈·처리기의 설정 전환은 NEW, 재시작 판정(0128)·처리기 상태 추적기는 CHANGED, 수명·내용 갱신·라이브 채널 제어는 INHERITED(REGRESSION pair) |
| 기준 V | `none`(0351 V1+ΔV1+ΔV2 의 포트·처리기 계약을 상속 — `0351@7179d781f`) |
| 이번 V revision | `ΔV1` — 값이 없는 턴별 설정의 뜻(D-013)·받지 않는 값(D-014, D-008 대체)·AC4 · 보호 시험 +2 |
| 유효 V | `V1 + ΔV1` |
| gate | `gate.json` · 보호 시험 `tests/` 8파일(ΔV1 +2) · 시간 예산 600초 — 이 PC 시제품 probe 247초 · verify 1 게이트 93초(§19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 모델·권한 모드·effort·OpenCode 에이전트·변형이 턴마다 `pushTurn` 인자로 실려 어댑터가 제각각 적용한다(`claude/adapter.ts` pushTurn · `opencode/v1/channel.ts` submit). 같은 공급자 안에서 모델만 바꿔도 채널을 다시 띄운다(0128 — 그때 CLI 가 라이브 `setModel` 을 반영하지 않았다).
- 완료 후 달라지는 것: 어댑터가 하네스 설정을 ACP 설정 옵션으로 알리고(`config_option_update`), 처리기가 바뀐 설정을 push 전에 `session/set_config_option` 으로 보낸다. 같은 공급자 안의 모델 변경은 채널을 다시 띄우지 않고 적용된다. 공급자를 바꾸면 지금처럼 다시 띄운다.
- 성공 한 문장: Bedrock haiku 로 대화하다 Bedrock sonnet 으로 바꾸면 CLI 가 그대로인 채 다음 답이 sonnet 으로 나오고, 커스텀 모델 공급자로 바꾸면 그 공급자로 다시 띄워 그 공급자의 모델만 고를 수 있다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "351 구현 및 pass 로 완료했다. 352 핸드오프 plan 작성하라" · "작성하라" | 라이브 세션 2026-12-14 |
| 명시 결정 | 범위: "포트+처리기 전환까지" · 설정 구성: "A안 선택"(하네스별 실제 개념) | 라이브 세션 2026-12-14 |
| 명시 결정 | "같은 provider에서는 모델 변경시 세션 재시작을 하지 않아야 한다" — Bedrock haiku → 커스텀 모델 공급자는 재시작, 바뀐 공급자의 모델만 노출 | 라이브 세션 2026-12-14 |
| 명시 결정 | 모델 선택지는 그 채널 공급자의 목록(B안) — "현재까지는 b안이 유력하다" 뒤 재시작 규칙 확정으로 일관 | 라이브 세션 2026-12-14 |
| 추론 의도 | ACP 가 기대하는 대로 같은 세션 안에서 설정을 바꾸고, 공급자(실행 환경)가 바뀔 때만 채널을 새로 연다 — 추론 | ACP session-config-options |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 0352 = 설정 옵션 — 포트 `setConfigOption` 과 `config_option_update`, 처리기가 턴별 설정·대화 중 권한 모드·모델 변경을 포트로 보낸다. H4b 는 prompt 제출·삽입 확정만 남는다(design §8 의 설정 몫을 당긴다) | 포트 메서드가 바로 프로덕션 호출자를 갖는다 | 사용자 2026-12-14 | ACTIVE | — |
| D-002 | 설정 id 는 하네스의 실제 개념이다 — Claude `model`(model)·`permission_mode`(mode)·`effort`(thought_level), OpenCode `model`(model)·`agent`(mode)·`variant`(thought_level). 처리기는 턴 요청 필드를 같은 이름의 id 로 옮기고(`model`→`model` · `permissionMode`→`permission_mode` · `effort`→`effort` · `harnessAgent`→`agent` · `modelVariant`→`variant`), 채널이 알리지 않은 id 는 보내지 않는다. design S-08 을 정정한다 | 공통 id 로 묶으면 같은 요청이 하네스마다 다른 일을 한다(예: `mode=plan` 이 OpenCode 에서는 에이전트 전환). ACP 의 category 는 표시 힌트일 뿐 정확성에 쓰지 않는다 | 사용자 2026-12-14 | ACTIVE | — |
| D-003 | 같은 공급자 안의 모델 변경은 채널을 다시 띄우지 않는다 — 처리기가 `set_config_option(model)` 로 바꾼다. 재시작 판정에서 모델 변경 축(`modelChanged`)을 지운다. 공급자 경계·설정·env 축은 그대로다(0118·0125·0188). 0128 을 대체한다 | 사용자 결정. 번들 CLI 2.1.337 은 라이브 `setModel` 로 다음 요청 모델을 바꾼다(설계 턴 실측: sonnet → haiku → opus) | 사용자 2026-12-14 · 실측 | ACTIVE | — |
| D-004 | 설정 모듈(`adapters/common/acp-config.ts`) — 목록은 늘 전체 · 바뀌면 적용 → `config_option_update` → 응답 · 지금 값과 같으면 하네스를 부르지 않고 알리지 않는다 · 모르는 id·선택형 아닌 값·받지 않는 값 -32602 · 적용·목록 읽기 실패 -32603 · 실패하면 그대로 · 하네스가 스스로 바꾼 값은 다를 때만 알린다 · 요청은 받은 차례대로 하나씩 | ACP session-config-options(응답 = 전체 목록, 갱신은 요청한 쪽 몫이 응답보다 먼저, 잘못된 값은 -32602·설정 그대로) | 설계 | ACTIVE | — |
| D-005 | Claude: `model` 선택지 = 그 채널 공급자의 모델(`TurnRequest.modelOptions`), 적용 `setModel(modelForCli(…))`. `permission_mode` 선택지 = 정규 권한 모드 전부, 적용 `setPermissionMode`, CLI 가 init·status 로 알린 모드는 `report`. `effort` 선택지 = low~max, 적용 `applyFlagSettings({effortLevel})`. 값이 없으면 지금 값은 `default`(하네스 기본값)이고 다시 `default` 로 되돌리는 요청은 받지 않는다. `pushTurn` 은 설정을 적용하지 않는다(출력 스타일만). 포트 밖 직접 제어(`LiveTurn.setPermissionMode`·`setModel`)는 SDK 를 바로 부르고 성공하면 `report` 한다 | 지금과 같은 SDK 호출을 같은 자리(push 전)에서 한다. 직접 제어의 오류 전파는 0212 AC25 그대로 | 설계 | ACTIVE | — |
| D-006 | OpenCode: `model` 선택지 = 공급자 모델(`modelOptions`), `agent` 선택지 = `default` + OpenCode 에이전트 목록(`client.app.agents`), `variant` 선택지 = `default` + 지금 모델의 변형(`client.provider.list`). 에이전트·변형은 바꿀 때 목록으로 확인하고, 적용은 다음 prompt 에 싣는 것이다. 보내는 때의 목록 확인(없어진 에이전트·변형은 빼고 보냄)은 그대로다. 권한 모드는 알리지 않는다 | OpenCode 는 prompt 마다 모델·에이전트·변형을 싣는다. 지금도 그렇다 | 설계 | ACTIVE | — |
| D-007 | 모델 선택지는 그 채널 공급자의 목록이다 — 턴 해석(`resolve-turn.ts`)이 고른 공급자의 모델을 `modelOptions`(값 = `modelIdentity`)로 넘긴다. 목록이 없으면(해석 실패) 어댑터는 모델 값을 가리지 않는다 | 공급자가 바뀌면 채널을 다시 띄우므로 목록도 채널마다 고정이다. 다른 공급자 모델은 그 채널에서 고를 수 없다 | 사용자 2026-12-14(B안) | ACTIVE | — |
| D-008 | 처리기: 살아 있는 채널에 이어 보낼 때 push 전에 `applySettings` — 채널이 알린 설정 중 지금 값과 다른 것만 보내고, -32602 는 건너뛰며(그 설정 없이 보낸다 — 지금 OpenCode 의 조용한 폴백과 같다), 그 밖 실패는 이 턴의 오류다(지금 setter 실패처럼 채널을 내린다). 모델을 바꾸면 채널의 지금 모델·권한 판단 모델(`spawnedModel`·`spawnedPermissionModel`)을 갱신한다. 대화 중 권한 모드·모델 변경은 채널이 그 설정을 알렸으면 포트로, 아니면 직접 제어로 간다 | 자동 판정 모드 지원 판단(`approvals/coordinator.ts:121`)이 그 값을 본다 | 설계 | SUPERSEDED | D-014 |
| D-009 | 처리기 상태 추적기는 채널 세션의 `config_option_update` 로 설정의 지금 값과 그 세션 id 를 안다. 하위 세션 것은 세지 않고, 채널이 내려가면 비운다. 그림자 기록기는 설정 id → 지금 값만 남긴다 | 0351 D-007·D-009 와 같은 규칙 | 설계 | ACTIVE | — |
| D-010 | 0351 보호 시험 셋(IT-02 · AT-01 · AT-02)은 `config_option_update` 를 걸러 본다 — 이 설계 커밋이 원본·사본을 함께 고친다(현재 코드에서도 같다). 설정 갱신은 0352 시험이 본다 | 채널을 열 때 설정을 알려 그 시험들의 정확한 갱신 열이 깨진다(시제품 실측). design S-12 · 0351 D-010 과 같은 방식 | 설계 | ACTIVE | — |
| D-011 | 결정 근거는 새 ADR-020. 현재 상태 문서는 `docs/arch/backend/provider-runtime.md`(에이전트 포트 절)·ADR 목록·docs 라우팅. 정책·실제 CLI 시험은 `ALLOWED.n` 에 등록한다 | ADR 은 고쳐 쓰지 않는다(0128 은 handoff 결정이라 ADR 이 없다 — ADR-020 이 대체를 적는다) | 설계 | ACTIVE | — |
| D-012 | 이 handoff 밖: prompt 제출·삽입 확정(H4b) · 모델 카탈로그 전체를 공급자 밖으로 넓히기 · 설정의 영속·창 표시(H5) · effort 를 하네스 기본값으로 되돌리기 | design §1 · 사용자 결정 범위 | 설계 | ACTIVE | — |
| D-013 | 값이 없는 턴별 설정의 뜻: 모델·권한 모드·effort 는 그대로(보내지 않는다), 에이전트·변형은 하네스 기본값(`default` 를 보낸다). 턴 요청의 `harnessAgent`·`modelVariant` 는 그 턴의 값이다 | 0352 전 Claude 는 값이 있을 때만 라이브 setter 를 불렀고(그대로), OpenCode 는 에이전트·변형을 prompt 마다 실어 없으면 기본값이었다. 화면의 "기본"은 값을 싣지 않는다(`Controls.tsx:260` · `chatStore.ts:1317,1449`) — verify 1 D1 재현 | ΔV1 · verify 1 D1 | ACTIVE | — |
| D-014 | 처리기: 살아 있는 채널에 이어 보낼 때 push 전에 `applySettings` — 채널이 알린 설정 중 지금 값과 다른 것만 보낸다(값이 없으면 D-013). 받지 않는 값(-32602)은 기본값이 있는 설정(에이전트·변형)이면 기본값으로 되돌려 그 설정 없이 보내고, 나머지는 그대로 둔다. 그 밖 실패는 이 턴의 오류다(지금 setter 실패처럼 채널을 내린다). 모델을 바꾸면 채널의 지금 모델·권한 판단 모델을 갱신한다. 대화 중 권한 모드·모델 변경은 채널이 그 설정을 알렸으면 포트로, 아니면 직접 제어로 간다 | D-008 의 "-32602 는 그 설정 없이 보낸다"가 OpenCode 에서는 이전 값을 남겼다(verify 1 D1) — 받지 않는 에이전트·변형을 기본값으로 되돌려 그 말을 지킨다 | ΔV1 · verify 1 D1 | ACTIVE | — |

### 갱신 메모

- 새 결정: D-001~D-012(첫 판). 0128 의 같은 공급자 모델 재시작은 D-003 이 대체한다. ΔV1: D-013·D-014 를 더하고 D-008 을 D-014 로 대체했다(verify 1 D1).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-002·D-014 ↔ AC3 · D-013·D-014 ↔ AC4 · D-003 ↔ AC1·AC5 · D-004 ↔ AC6 · D-005 ↔ AC1·AC2 · D-006·D-007 ↔ AC7 · D-009 ↔ AC3 · D-010 ↔ AC9 · D-011 ↔ AC8 · D-012 ↔ §6. (ΔV1: V1 의 대조 줄이 인용한 AC4 행이 §7 에 없었다 — verify 1 D2. AC4 를 값이 없는 설정의 행으로 더했다.)

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 설정이 턴 인자로 흩어져 있고, 같은 공급자 모델 변경이 불필요하게 CLI 를 다시 띄운다 | `respawn-policy.ts`(기준) `modelChanged` · `runtime-entry.ts` 0128 주석 |
| 이미 되는가 | 라이브 setter 는 있다(`setModel`·`setPermissionMode`·`applyFlagSettings`) — 처리기가 쓰는 길과 재시작 판정이 문제다 | `claude/adapter.ts` pushTurn |
| 0128 의 전제가 아직 맞는가 | 아니다 — 지금 번들 CLI 는 라이브 `setModel` 로 요청 모델을 바꾼다 | 설계 턴 실측(가짜 끝점의 요청 `model`) |
| ACP 를 벗어나는가 | 아니다 — 같은 세션 안의 설정 변경이 ACP 의 길이고, 공급자(실행 환경) 변경은 설정이 아니다 | ACP session-config-options |
| 더 작은 해법 | 포트만 더하고 처리기 전환을 H4b 에 남기는 안 — 사용자가 전환까지 골랐다 | D-001 |

## 5. 동작 / 사용자 흐름

1. 채널을 열면 어댑터가 설정 옵션을 알린다(`config_option_update`) — Claude: 모델·권한 모드·생각 수준, OpenCode: 모델·에이전트·모델 변형.
2. 사용자가 같은 공급자의 다른 모델이나 다른 effort 로 보내면, 처리기가 push 전에 바뀐 것만 `set_config_option` 으로 보내고 같은 CLI 로 이어 보낸다.
3. 공급자가 다른 모델이면 지금처럼 채널을 다시 띄운다 — 새 채널은 새 공급자의 모델 목록을 알린다.
4. 대화 중 권한 모드를 바꾸면(Claude) 포트로 바뀌고, OpenCode 는 지금과 같은 안내 오류다.

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 같은 공급자 모델 변경 | `set_config_option(model)` → 다음 요청 모델 변경 · 채널 유지 | 재시작 지연 없음 · 백그라운드 작업 유지 |
| 공급자 변경 | 채널 재시작(지금과 같다) | 새 공급자의 모델만 선택지 |
| 받지 않는 값(-32602) | 그 설정 없이 보낸다 | 지금 OpenCode 의 폴백과 같다 |
| 하네스 적용 실패(-32603) | 그 턴 오류 · 채널을 내린다 | 지금 setter 실패와 같다 |
| 계획 승인 뒤 CLI 가 권한 모드를 바꿈 | `report` → 갱신 | 다음 턴이 같은 값이면 보내지 않는다 |

### 파생 UX / 엣지케이스

- effort 를 정하지 않고 시작한 채널은 `default` 이고, 그 뒤 특정 값으로만 바꿀 수 있다(되돌리기는 경계 — D-012).
- 자동 연속 턴은 원 턴의 모델을 이어 받는다(0119·0126) — 바꾸지 않는다.

## 6. 범위 / 비범위

- 범위: 설정 모듈 · 포트 메서드 · 두 채널 설정 옵션 · 처리기 전환(턴별·대화 중) · 재시작 판정 · 모델 선택지 배선 · 추적기·그림자 · ADR-020·문서.
- 비범위: D-012.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| prompt 제출·삽입 확정 | 아니오 | H4b(보드 후보) |
| 설정의 창 표시·영속 | **예 — 표시 계약** | H5 가 세션 이벤트와 함께 정한다(그때 사용자 결정) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 번들 CLI · 같은 공급자 모델 선택지(sonnet·haiku) When sonnet·high 로 한 턴 → haiku·low 로 한 턴 → 대화 중 권한 모드 plan Then spawn 1 · 요청이 (sonnet, high) → (haiku, low) · 첫 설정 갱신이 sonnet·high 이고 모델 선택지가 두 모델 · 마지막 갱신이 haiku·low·plan · 채널의 지금 모델 haiku | `tests/claude-acp-config.cli.integration.test.ts` → `app/scripts/e2e/claude-acp-config.cli.integration.test.ts` | `SessionRuntime.send → applySettings → acp.setConfigOption → acpConfig → setModel·applyFlagSettings → pushTurn` |
| R-01 | AT-01 / AC2 | (같은 시험) 0342 SD-01 — 같은 채널에서 권한 모드·effort 변경이 그대로다 | 0342 사본 `scripts/e2e/claude-live-channel.cli.integration.test.ts` | REGRESSION |
| SD-01 | ST-01 / AC3 | 알린 설정 중 바뀐 것만 push 전에(모델 → effort 차례) · push 에 설정 없음 · 알리지 않은 id(에이전트) 안 보냄 · 모델 변경 → 지금 모델·권한 판단 모델 갱신 · -32602 건너뜀 · -32603 은 턴 오류(입력 안 보냄 · 채널 내림) · 대화 중 권한 모드는 알렸으면 포트, 아니면 직접 제어 | `tests/session-runtime.acp-config.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-config.test.ts` | `SessionRuntime.runAttempt · setPermissionMode` |
| SD-01·AR-02 | ST-02·IT-04 / AC4 | ΔV1 — Given 에이전트·변형을 알린 채널 When 에이전트 plan·변형 high 로 한 턴 → 둘 다 없는 턴 → 다시 없는 턴 Then 둘째 턴 전에 `agent=default`·`variant=default` 를 보내고 셋째 턴은 보내지 않는다 · 받지 않는 변형(nope)은 `variant=default` 로 되돌린 뒤 보낸다 · 모델·권한 모드·effort 가 없는 턴은 아무것도 보내지 않는다. OpenCode 채널은 `default` 인 에이전트·변형을 prompt 에 싣지 않는다 | `tests/session-runtime.acp-config-defaults.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-config-defaults.test.ts` · `tests/opencode-channel.acp-config-defaults.test.ts` → `app/src/agent/adapters/opencode/v1/channel.acp-config-defaults.test.ts` | `SessionRuntime.applySettings → acp.setConfigOption(default) → acpConfig → submit` |
| AR-01 | IT-01 / AC6 | 설정 모듈 계약 7 사례(§10 표 IT) | `tests/acp-config.contract.test.ts` → `app/src/agent/adapters/common/acp-config.contract.test.ts` | `createAcpConfig` |
| AR-02 | IT-02 / AC7 | Given 흉내 연결 OpenCode 채널(모델 선택지 sonnet·haiku, 에이전트 build·plan, sonnet 변형 high) When 에이전트 plan · 변형 high · 모델 haiku 로 바꾸고 이어 보냄 Then 첫 알림 (sonnet, default, default) · 없는 변형·에이전트·선택지 밖 모델·권한 모드 -32602 · 마지막 알림 (haiku, plan, high) · 다음 prompt 모델 haiku·에이전트 plan·변형 없음(haiku 에 high 없음) | `tests/opencode-channel.acp-config.test.ts` → `app/src/agent/adapters/opencode/v1/channel.acp-config.test.ts` | `openCodeChannel → acp.setConfigOption → submit` |
| AR-03 | IT-03 / AC5 | 같은 공급자(Bedrock) haiku → sonnet 은 재시작 아님 · 공급자 변경은 재시작 | `tests/respawn-inputs.same-provider-model.test.ts` → `app/src/agent/app/chat-turn/respawn-inputs.same-provider-model.test.ts` | `runtime-entry → respawnInputs → decideRespawn` |
| R-02 | AT-02 / AC8 | ADR-020 이 결정·포기·invariant 절, 세 경로, 설정 id 다섯, ADR-015·017·019·0128 plan·design·이 plan 링크 · ADR 목록·docs 라우팅·`provider-runtime.md`(같은 공급자 모델 재시작 서술 없음) | `tests/acp-config-adr.test.ts` → `app/scripts/policy/acp-config-adr.test.ts` | 문서 |
| (0351 R·AR) | AT·IT / AC9 | REGRESSION — 내용·수명 갱신 차례가 그대로다(설정 갱신은 걸러 본다, D-010) | 0351 원본(이 커밋에서 고침) → 사본 셋 | 0351 경로 |

### AC 검증 주의사항

- AT-01 은 권한 플래그(spawn 의 permissionMode)를 넘기지 않고 대화 중 변경만 본다(0347 D-015).
- AT-01 의 요청 모델은 가짜 끝점이 받은 `body.model` 이다 — 실제 생성 모델이다(0128 의 증상 축).

## 7-A. V / Trace Matrix

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 · D-003·D-005 | NEW | — |
| R-02 | R | §7 AC8 · D-011 | NEW | — |
| SD-01 | SD | §5 · D-008 | CHANGED | 0350 SD(처리기 턴 진행) — push 전 설정 단계를 더한다 |
| AR-01 | AR | §10 · D-004 | NEW | — |
| AR-02 | AR | §10 · D-006·D-007 | NEW | — |
| AR-03 | AR | §10 · D-003 | CHANGED | 0128(같은 공급자 모델 재시작) — 대체 |
| MD-01 | MD | 표 C1 · D-004 | NEW | — |
| MD-02 | MD | 표 C4 · D-009 | CHANGED | 0351 MD-02 |
| MD-03 | MD | 표 C5 · D-005 | CHANGED | 0347 Claude 채널 |
| MD-04 | MD | 표 C6 · D-006 | CHANGED | 0348 OpenCode 채널 |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 · (0342 SD) · (0351 R) | REQUIRED · REGRESSION | 처리기 → 포트 → Claude 채널 → CLI | `tests/claude-acp-config.cli.integration.test.ts` · 0342·0351 사본 | — | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 문서 | `tests/acp-config-adr.test.ts` | — | T2 |
| VP-03 | AR-01 ↔ IT-01 | REQUIRED | 설정 모듈 | `tests/acp-config.contract.test.ts` | C1 · M3 | T1 |
| VP-04 | SD-01 ↔ ST-01 · (0350·0351 SD) | REQUIRED · REGRESSION | 처리기 | `tests/session-runtime.acp-config.test.ts` · ΔV1 `tests/session-runtime.acp-config-defaults.test.ts` · 구현자 `session-runtime.settings.test.ts` · 0350·0351 사본 | C2 · M1·M2·M4 | T1 |
| VP-05 | AR-03 ↔ IT-03 | REQUIRED | 재시작 판정 | `tests/respawn-inputs.same-provider-model.test.ts` | C3 | T1 |
| VP-06 | AR-02 ↔ IT-02 · (0351 AR) | REQUIRED · REGRESSION | OpenCode 채널 | `tests/opencode-channel.acp-config.test.ts` · ΔV1 `tests/opencode-channel.acp-config-defaults.test.ts` · 0351 IT-02 사본 | C6 | T2 |
| VP-07 | MD-01·MD-02 ↔ UT | REQUIRED | 설정 모듈 · 추적기 | 구현자 — `acp-config.test.ts` · `acp-session-state.test.ts`(표 C1·C4) | C1·C4 | T1 |
| VP-08 | AR-03 ↔ UT · 모델 선택지 | REQUIRED | 재시작 규칙 · 턴 해석 | 구현자 — `respawn-policy.test.ts` · `resolve-turn.runtime-catalog.test.ts` | C3 | T1 |
| VP-09 | MD-03·MD-04 ↔ UT | REQUIRED | 두 채널 설정 | 구현자 — `adapter.acp-config.test.ts` · `channel.config.test.ts`(표 C5·C6) + 고칠 기존 UT | C5·C6 | T2 |

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| Claude pushTurn 이 턴마다 `setModel`·`setPermissionMode`·`applyFlagSettings(effort)` 를 push 전에 부른다 | `claude/adapter.ts`(기준) pushTurn |
| OpenCode 는 prompt 마다 model·agent·variant 를 싣고, 보내는 때 목록으로 없는 에이전트·변형을 뺀다 | `opencode/v1/channel.ts`(기준) submit · `composer-catalog.ts:14·34` |
| 재시작 판정에 `modelChanged` 가 있다 — 같은 공급자 모델 변경도 재시작(0128) | `respawn-policy.ts`(기준) · `respawn-inputs.ts` · `runtime-entry.ts` 0128 주석 |
| 0128 의 근거 "라이브 setModel 이 생성 모델을 못 바꾼다" | `docs/handoff/0128-same-provider-model-respawn/plan.md` |
| 지금 번들 CLI 2.1.337 은 라이브 setModel 로 요청 모델을 바꾼다 | 설계 턴 실측: 같은 채널 sonnet → (pushTurn) haiku → (setModel) opus |
| 턴 해석이 고른 공급자의 모델 목록을 이미 계산한다 | `resolve-turn.ts:288`(기준) `catalog?.models ?? selected.models` |
| 권한 판단이 채널의 모델을 본다 | `approvals/coordinator.ts:121` |
| 0342 SD-01 이 실제 CLI 로 권한 모드·effort 변경과 한 채널을 본다 — 처리기 전환의 회귀 시험 | `scripts/e2e/claude-live-channel.cli.integration.test.ts`(0342 보호) |
| ACP: 설정을 알린 에이전트는 `set_config_option` 을 지원해야 한다 · 응답 = 전체 목록 · 갱신은 응답보다 먼저 · 잘못된 id·값·타입 -32602 · category 는 표시 힌트 | agentclientprotocol.com/protocol/v2/session-config-options(2026-12-13 읽음) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---|---|
| `TurnContinuation` 설정 필드를 쓰는 곳(시험 밖) | `rg "next\.(model|permissionMode|effort|harnessAgent|modelVariant)" app/src -g '!*.test.*'` | 두 채널 | 둘 다 설정 옵션으로 옮긴다 |
| 그 필드를 쓰는 시험 | `tsc -p tsconfig.test.json`(시제품) | 6파일 · 보호 0 | 구현자가 고친다(§11 표 R) |
| 라이브 setter 호출자(어댑터 밖) | `rg "\.setPermissionMode\(|\.setModel\(" app/src/agent -g '!*.test.*'` | coordinator → runtime · runtime | 처리기 둘이 포트로 |
| §10 자리 census | `site_census.mjs`(§19-B) | 50줄 · 운반 34 · 목록 32 · 제외 2 · 미분류 0 | — |

### 수치 / 전칭 표현 검산

- "설정 id 다섯": model·permission_mode·effort·agent·variant(Claude 셋 + OpenCode 셋, model 겹침).

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

```text
AS-IS  처리기 → pushTurn(text, model, permissionMode, effort, agent, variant) → 어댑터가 제각각 적용
       같은 공급자 모델 변경 → decideRespawn(modelChanged) → 채널 재시작
TO-BE  어댑터: createAcpConfig(하네스 명세) → config_option_update(채널 열 때·바뀔 때)
       처리기: 추적기가 알린 설정을 안다 → push 전 applySettings → acp.setConfigOption(바뀐 것만) → pushTurn(text)
       같은 공급자 모델 변경 → set_config_option(model) · 공급자 변경 → 재시작(그대로)
```

| 비교 축 | AS-IS | TO-BE | V 연결 |
|---|---|---|---|
| 책임 | 어댑터가 턴 인자로 적용 | 처리기가 포트로 바꾸고 어댑터는 설정 모듈로 적용 | SD-01 · AR-01 |
| 재시작 | 모델 변경도 재시작 | 공급자·설정·env·도구 축만 | AR-03 |
| 계약 | TurnContinuation 에 설정 필드 | 없음 · TurnRequest.modelOptions | AR-02 |
| 관측 | — | config_option_update(그림자·추적기) | MD-02 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약 | SSOT | 자리 | 핵심 | 규칙 칸 ↔ UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-07 | 설정 모듈 | `acp-config.ts` | `:1-122`(목록 A) | C1 | 표 C1 |
| SD-01 / VP-04 | 처리기 설정 단계 | `session-runtime.ts` | `:1069-1131`(목록 B) | C2 | 표 C2 |
| AR-03 / VP-05·08 | 재시작 규칙 | `respawn-policy.ts` | `:27-41` · `respawn-inputs.ts` | C3 | 표 C3 |
| MD-02 / VP-07 | 추적기 설정 | `acp-session-state.ts` | `:60-75` | C4 | 표 C4 |
| MD-03 / VP-09 | Claude 설정 명세 | `claude/adapter.ts` | `:637-689` · pushTurn · 직접 제어 | C5 | 표 C5 |
| MD-04 / VP-06·09 | OpenCode 설정 명세 | `opencode/v1/channel.ts` | `:127-189` · submit | C6 | 표 C6 |
| AR-02 | 모델 선택지 | `resolve-turn.ts` · `send.ts` | `:306` · `:655` | 비핵심 — 값을 바꾸지 않고 나른다. IT-02·AT-01 이 선택지를 본다 | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

**표 C1 — `acp-config.test.ts`**(보호 IT-01 밖 분기): 받는 값이 느슨한 명세(`accepts: () => true`)에 선택형 아닌 값 → -32602 · Error 아닌 값을 던진 적용·목록 읽기 → 메시지가 그 값의 문자열 · Error 를 던지면 그 message · 지금 값이 선택지에 있으면 더하지 않음 · `value()` 모르는 id.

**표 C2 — `session-runtime.settings.test.ts`**: 포트에 `setConfigOption` 이 없으면 설정을 보내지 않음 · 요청 `sessionId` = 추적기의 설정 세션 · 설정 세션을 모르면 빈 문자열 · 값이 없는 필드는 건너뜀 · `AcpPortError` 가 아닌 오류는 턴 오류 · 권한 판단 모델이 없으면 모델 값 · 살아 있는 채널이 없으면 `setModel` 은 아무것도 안 함 · 모델 설정을 알리지 않은 채널의 `setModel` 은 직접 제어 · `setModel()`(값 없음)은 `default` 로 보냄.

**표 C3 — `respawn-policy.test.ts`**: "모델 변경으로 재시작" 칸을 지우고(표 R) 모델만 다른 입력이 거짓임을 둔다. 다른 축은 그대로.

**표 C4 — `acp-session-state.test.ts`**: 채널 세션의 `config_option_update` → 지금 값·세션 id · 하위 세션의 것은 무시 · `reset` 이 비움.

**표 C5 — `adapter.acp-config.test.ts`**(가짜 SDK handle): 세 설정의 시작 값(값 없음 → `default`) · 모델 선택지 = `modelOptions`, 없으면 아무 모델이나 받음 · 선택지 밖 모델 -32602 · `setModel` 에 `modelForCli` 결과 · 권한 모드 값 전부를 SDK 모드로 · effort 값 · `default` 로 되돌리기 -32602 · init·status 의 권한 모드 → 갱신 · pushTurn 이 setter 를 부르지 않음 · 직접 제어의 SDK 거부를 그대로 던짐.

**표 C6 — `channel.config.test.ts`**: 에이전트·변형의 `default` 받음 · 연결 전 -32602 · 목록 읽기 실패 -32603 · 변형 선택지가 지금 모델의 변형 · 모델 선택지 없으면 아무 모델 · `setModel` → 다음 prompt 모델 · 보내는 때 없어진 에이전트를 뺌.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 |
|---|---|---|
| `app/src/agent/adapters/common/acp-config.ts` | 신규 | 목록 A |
| `acp-port.ts` · `turn.ts` | 변경 | `setConfigOption?` · `TurnRequest.modelOptions` · `TurnContinuation` 설정 필드 삭제(목록 B) |
| `claude/adapter.ts` · `opencode/v1/channel.ts` | 변경 | 설정 명세·적용·알림 · pushTurn·submit 이 설정 모듈 값을 씀(목록 B) |
| `features/sessions/session-runtime.ts` · `acp-session-state.ts` · `acp-shadow.ts` | 변경 | 목록 B |
| `features/sessions/respawn-policy.ts` · `app/chat-turn/respawn-inputs.ts` · `runtime-entry.ts` · `chat-turn-continuation.ts` | 변경 | `modelChanged` 축 삭제(목록 B) |
| `app/chat-turn/resolve-turn.ts` · `send.ts` | 변경 | `modelOptions`(목록 B) |
| `app/scripts/ui-thread-rules.mjs` | 변경 | `ALLOWED.n.policy` 에 `scripts/policy/acp-config-adr.test.ts`, `ALLOWED.n.e2e` 에 `scripts/e2e/claude-acp-config.cli.integration.test.ts` |
| ADR-020 · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` | 신규·변경 | AT-02 |

### 표 R — 이 handoff 가 바꾸는 기존 시험(구현자)

| 시험 | 바꾸는 칸 | 이유 |
|---|---|---|
| `claude/adapter.effort.test.ts` · `adapter.context-policy.test.ts` | pushTurn 의 effort·모델 적용 칸 → `acp.setConfigOption` 으로 | D-005 |
| `opencode/v1/adapter.persistent.test.ts` | pushTurn 의 에이전트·변형 칸 → 설정 옵션으로 | D-006 |
| `features/sessions/session-runtime.test.ts` | pushTurn 인자의 effort·모델 칸 → 포트 설정 | D-008 |
| `features/sessions/respawn-policy.test.ts` · `app/chat-turn-continuation.test.ts` · `app/chat-turn/managed-mcp-revision.test.ts` | `modelChanged`·`spawnedModel`·`model` 입력 칸 삭제 | D-003 |
| 0351 IT-02·AT-01·AT-02 사본 | 이 설계 커밋이 이미 고쳤다 — 손대지 않는다 | D-010 |

### 목록 A — `app/src/agent/adapters/common/acp-config.ts`

```ts
// ACP v2 세션 설정 옵션(ADR-020) — 에이전트 포트가 하네스 설정을 선택형 옵션으로 알리고 바꾼다.
//
// 규칙(ACP v2 session-config-options):
// - 목록은 늘 전체다. 바뀔 때마다 `config_option_update` 로 알리고, 요청한 쪽의 몫은 응답보다 먼저 낸다.
// - 모르는 configId · 선택형이 아닌 값 · 받지 않는 값은 -32602 이고 설정은 그대로다.
// - 하네스에 적용하다 실패하면 -32603 이고 설정은 그대로다. 지금 값과 같으면 하네스를 부르지 않는다.
// - 하네스가 스스로 바꾼 값(예: Claude 의 계획 승인 뒤 권한 모드)은 `report` 로 알린다.
// 하네스를 모른다 — 선택지·받는 값·적용은 하네스별 명세가 준다.

import type {
  AcpSessionConfigOption,
  AcpSessionConfigOptionCategory,
  AcpSessionConfigSelectOption,
  AcpSetSessionConfigOptionRequest,
  AcpSetSessionConfigOptionResponse
} from '../../../shared/acp/v2'
import { ACP_INTERNAL_ERROR, ACP_INVALID_PARAMS, AcpPortError } from './acp-port'

/** 하네스 기본값을 뜻하는 값 id — 요청에 값이 없을 때의 지금 값이다. */
export const ACP_CONFIG_DEFAULT = 'default'

export interface AcpConfigSpec {
  configId: string
  name: string
  category: AcpSessionConfigOptionCategory
  /** 시작 값. */
  initial: string
  /** 알릴 선택지(지금 값은 늘 더해진다). */
  options(): AcpSessionConfigSelectOption[]
  /** 이 값으로 바꿀 수 있는가. 거짓이면 -32602, 던지면(목록을 읽지 못함) -32603. */
  accepts(value: string): boolean | Promise<boolean>
  /** 하네스에 적용한다. 던지면 -32603. */
  apply(value: string): void | Promise<void>
}

export interface AcpConfig {
  /** 지금 목록(전체). */
  list(): AcpSessionConfigOption[]
  /** 지금 값. 모르는 id 는 undefined. */
  value(configId: string): string | undefined
  set(request: AcpSetSessionConfigOptionRequest): Promise<AcpSetSessionConfigOptionResponse>
  /** 하네스가 스스로 바꾼 값 — 다르면 목록을 알린다. 모르는 id 는 버린다. */
  report(configId: string, value: string): void
  /** 지금 목록을 알린다(채널을 열 때 · 선택지가 바뀔 때). */
  announce(): void
}

const invalid = (message: string): AcpPortError =>
  new AcpPortError({ code: ACP_INVALID_PARAMS, message })

export function createAcpConfig(
  specs: readonly AcpConfigSpec[],
  emit: (configOptions: AcpSessionConfigOption[]) => void
): AcpConfig {
  const current = new Map(specs.map((spec) => [spec.configId, spec.initial]))
  let queue: Promise<unknown> = Promise.resolve()

  const list = (): AcpSessionConfigOption[] =>
    specs.map((spec) => {
      const value = current.get(spec.configId)!
      const options = spec.options()
      const all = options.some((option) => option.value === value)
        ? options
        : [{ value, name: value }, ...options]
      return {
        configId: spec.configId,
        name: spec.name,
        category: spec.category,
        type: 'select',
        currentValue: value,
        options: all as [AcpSessionConfigSelectOption, ...AcpSessionConfigSelectOption[]]
      }
    })
  const announce = (): void => emit(list())

  const apply = async (
    request: AcpSetSessionConfigOptionRequest
  ): Promise<AcpSetSessionConfigOptionResponse> => {
    const spec = specs.find((item) => item.configId === request.configId)
    if (!spec) throw invalid(`모르는 설정: ${request.configId}`)
    if (request.type !== 'id') throw invalid(`선택형 설정이다: ${request.configId}`)
    const value = request.value
    if (value === current.get(spec.configId)) return { configOptions: list() }
    let accepted: boolean
    try {
      accepted = await spec.accepts(value)
    } catch (error) {
      throw new AcpPortError({
        code: ACP_INTERNAL_ERROR,
        message: error instanceof Error ? error.message : String(error)
      })
    }
    if (!accepted) throw invalid(`받지 않는 값: ${request.configId}=${value}`)
    try {
      await spec.apply(value)
    } catch (error) {
      throw new AcpPortError({
        code: ACP_INTERNAL_ERROR,
        message: error instanceof Error ? error.message : String(error)
      })
    }
    current.set(spec.configId, value)
    announce()
    return { configOptions: list() }
  }

  return {
    list,
    value: (configId) => current.get(configId),
    set(request) {
      const run = queue.then(() => apply(request))
      queue = run.catch(() => undefined)
      return run
    },
    report(configId, value) {
      if (!current.has(configId) || current.get(configId) === value) return
      current.set(configId, value)
      announce()
    },
    announce
  }
}
```

### 목록 B — 바뀌는 파일(기준 `7179d781f` 에 적용할 diff)

```diff
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index 338761d89..c7f4ebda7 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -48,7 +48,11 @@ import type {
   PermissionAction,
   ProviderDescriptor
 } from '../../../shared/ipc'
-import { PLAN_APPROVED_MODE, type NormalizedPermissionMode } from '../../../shared/permission-mode'
+import {
+  NORMALIZED_MODES,
+  PLAN_APPROVED_MODE,
+  type NormalizedPermissionMode
+} from '../../../shared/permission-mode'
 import type { SessionSchedule } from '../../../shared/session-schedules'
 import { getTemporaryFilesPath } from '../../../node/infra/config/temp-path'
 import { formatAttachmentPromptBlock } from '../common/attachment-prompt'
@@ -93,6 +97,11 @@ import { resolveClaudeExecutable, resolveClaudeExecutableIdentity } from './exec
 import { ClaudeInputReceipts } from './input-receipts'
 import { ClaudeAcpSignals } from './acp-signals'
 import { createAcpContent } from '../common/acp-content'
+import { ACP_CONFIG_DEFAULT, createAcpConfig } from '../common/acp-config'
+import type { EffortLevel } from '../../../shared/ipc'
+
+// effort 설정 옵션의 선택지 — SDK `applyFlagSettings({ effortLevel })` 가 받는 값(`shared/ipc.ts` EffortLevel).
+const EFFORT_LEVELS: readonly EffortLevel[] = ['low', 'medium', 'high', 'xhigh', 'max']
 import { createAcpLifecycle } from '../common/acp-lifecycle'
 import {
   ACP_INTERNAL_ERROR,
@@ -568,7 +577,6 @@ export class ClaudeAdapter implements SessionAdapter {
     }
     const contextEnv = envLookup(env, settings, process.env)
     const executionModel = modelForCli(model, contextEnv, settings?.model)
-    let appliedEffort = effort
 
     // 매퍼 컨텍스트 — sessionId 는 init(=session.updated)에서 갱신된다(resume 면 초기값이 그 id).
     // handoffArrival(0127): 핸드오프 도착 턴 표식 — 경계 이전 승계 컨텍스트 usage 를 매퍼가 무효화.
@@ -626,6 +634,59 @@ export class ClaudeAdapter implements SessionAdapter {
     const lifecycle = createAcpLifecycle(req.acpClient, sessionId ?? '')
     const acpSignals = new ClaudeAcpSignals()
     const acpContent = createAcpContent()
+    // 설정 옵션(ADR-020) — 모델·권한 모드·effort. 적용은 SDK 라이브 setter 다(채널을 다시 띄우지 않는다).
+    const modelChoices = req.modelOptions ?? []
+    const acpConfig = createAcpConfig(
+      [
+        {
+          configId: 'model',
+          name: '모델',
+          category: 'model',
+          initial: model ?? ACP_CONFIG_DEFAULT,
+          options: () => modelChoices,
+          accepts: (value) =>
+            modelChoices.length === 0 || modelChoices.some((choice) => choice.value === value),
+          apply: (value) =>
+            handle.setModel(
+              modelForCli(
+                value === ACP_CONFIG_DEFAULT ? undefined : value,
+                contextEnv,
+                settings?.model
+              )
+            )
+        },
+        {
+          configId: 'permission_mode',
+          name: '권한 모드',
+          category: 'mode',
+          initial: permissionMode ?? 'default',
+          options: () => NORMALIZED_MODES.map((mode) => ({ value: mode, name: mode })),
+          accepts: (value) => (NORMALIZED_MODES as readonly string[]).includes(value),
+          apply: async (value) => {
+            await handle.setPermissionMode(
+              toClaudePermissionMode(value as NormalizedPermissionMode)
+            )
+          }
+        },
+        {
+          configId: 'effort',
+          name: '생각 수준',
+          category: 'thought_level',
+          initial: effort ?? ACP_CONFIG_DEFAULT,
+          options: () => EFFORT_LEVELS.map((level) => ({ value: level, name: level })),
+          accepts: (value) => (EFFORT_LEVELS as readonly string[]).includes(value),
+          apply: async (value) => {
+            await handle.applyFlagSettings({ effortLevel: value as EffortLevel })
+          }
+        }
+      ],
+      (configOptions) =>
+        lifecycle.apply({
+          kind: 'update',
+          update: { sessionUpdate: 'config_option_update', configOptions }
+        })
+    )
+    acpConfig.announce()
     for (const b of req.preludes ?? []) acpSignals.deliver(b.uuid, [{ type: 'text', text: b.text }])
     if (req.promptUuid !== undefined)
       acpSignals.deliver(req.promptUuid, [{ type: 'text', text: req.text }])
@@ -1068,6 +1129,7 @@ export class ClaudeAdapter implements SessionAdapter {
             (msg.subtype === 'init' || msg.subtype === 'status')
           ) {
             const mode = fromClaudePermissionMode(msg.permissionMode)
+            if (mode) acpConfig.report('permission_mode', mode)
             if (mode && typeof msg.session_id === 'string' && msg.session_id.trim() !== '') {
               // init 은 session.updated 소비 전이므로 composition 이 세션을 확정할 때까지 보류한다.
               // status 는 표시/controller 에만 전달하고 세션 생성 이벤트로 바꾸지 않는다.
@@ -1219,20 +1281,9 @@ export class ClaudeAdapter implements SessionAdapter {
         }
       })(),
       close,
-      // 후속 턴은 model/permissionMode/effort를 라이브 적용한 뒤 입력을 push한다.
-      // providerSettings/extensions는 respawn 경계(호출자 소관)다. setter 실패는 입력 전송
-      // 전에 던져지며 SessionRuntime이 그 턴을 오류로 마감한다.
+      // 후속 턴은 입력만 push 한다. 모델·권한 모드·effort 는 처리기가 그 전에 포트 설정 옵션으로 바꾼다(ADR-020).
+      // providerSettings/extensions는 respawn 경계(호출자 소관)다.
       pushTurn: async (next) => {
-        if (next.model !== undefined) {
-          await handle.setModel(modelForCli(next.model, contextEnv, settings?.model))
-        }
-        if (next.permissionMode !== undefined) {
-          await handle.setPermissionMode(toClaudePermissionMode(next.permissionMode))
-        }
-        if (next.effort !== undefined && next.effort !== appliedEffort) {
-          await handle.applyFlagSettings({ effortLevel: next.effort })
-          appliedEffort = next.effort
-        }
         const outputStyle = this.preferences?.()?.outputStyle ?? DEFAULT_CLAUDE_OUTPUT_STYLE
         if (outputStyle !== appliedOutputStyle) {
           await handle.applyFlagSettings({ outputStyle })
@@ -1253,8 +1304,10 @@ export class ClaudeAdapter implements SessionAdapter {
       // 라이브 control — 스트리밍 입력 모드라야 동작하는 SDK Query 메서드에 위임.
       // SDK 0.3.337 은 `{ mode? }` 응답을 돌려주지만 포트 계약은 `Promise<void>` 다 — 응답은 버리고 거부는
       // 그대로 전파한다(0342 D-005). 실효 모드는 CLI `system/init`·`system/status` 로 안다(0249 ΔV3).
+      // 포트 밖 직접 제어 — SDK 거부를 그대로 던지고(0212 AC25), 성공하면 설정 옵션에 알린다(ADR-020).
       setPermissionMode: async (mode) => {
         await handle.setPermissionMode(toClaudePermissionMode(mode))
+        acpConfig.report('permission_mode', mode)
       },
       // 중단 영수증(0151 AC10) — SDK 0.3.2xx 의 `interrupt()` 는 `SDKControlInterruptResponse |
       // undefined` 를 돌려준다(`sdk.d.ts:2293`). 구 구현은 이를 폐기해 "중단 뒤에도 실행될 잔여"
@@ -1300,9 +1353,13 @@ export class ClaudeAdapter implements SessionAdapter {
         cancel: async () => {
           lifecycle.cancelRequested()
           await handle.interrupt()
-        }
+        },
+        setConfigOption: (request) => acpConfig.set(request)
       } satisfies AcpAgentPort,
-      setModel: (model) => handle.setModel(modelForCli(model, contextEnv, settings?.model)),
+      setModel: async (model) => {
+        await handle.setModel(modelForCli(model, contextEnv, settings?.model))
+        acpConfig.report('model', model ?? ACP_CONFIG_DEFAULT)
+      },
       // 서브에이전트 단위 중단 — task_started/notification 의 task_id 로 stopTask.
       stopTask: (taskId) => handle.stopTask(taskId),
       // foreground 서브에이전트를 백그라운드로(필요 시 stopTask 전 fallback). tool_use id 로 단건.
diff --git a/app/src/agent/adapters/common/acp-port.ts b/app/src/agent/adapters/common/acp-port.ts
index 5e942b49a..ce1e966db 100644
--- a/app/src/agent/adapters/common/acp-port.ts
+++ b/app/src/agent/adapters/common/acp-port.ts
@@ -10,6 +10,8 @@ import type {
   AcpError,
   AcpPromptRequest,
   AcpPromptResponse,
+  AcpSetSessionConfigOptionRequest,
+  AcpSetSessionConfigOptionResponse,
   AcpStopReason
 } from '../../../shared/acp/v2'
 import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
@@ -39,6 +41,14 @@ export interface AcpAgentPort {
    * 하네스가 이미 받아 둔 입력은 하네스가 삽입하면 `messageId` 로 응답한다(ADR-017 경계).
    */
   cancel(notification: AcpCancelSessionNotification): Promise<void>
+  /**
+   * `session/set_config_option` — 알린 설정의 값을 바꾼다(ADR-020). 응답은 바뀐 뒤의 전체 목록이고, 같은 목록의
+   * `config_option_update` 가 응답보다 먼저 온다. 모르는 id·받지 않는 값은 `ACP_INVALID_PARAMS`, 하네스 적용
+   * 실패는 `ACP_INTERNAL_ERROR` 이고 설정은 그대로다. 설정을 알리지 않는 어댑터는 두지 않는다.
+   */
+  setConfigOption?(
+    request: AcpSetSessionConfigOptionRequest
+  ): Promise<AcpSetSessionConfigOptionResponse>
 }
 
 /** client 쪽 — 세션 처리기가 채널을 열 때 준다. 예외를 던지지 않는다. */
diff --git a/app/src/agent/adapters/common/turn.ts b/app/src/agent/adapters/common/turn.ts
index b6fc6d243..49ac55cca 100644
--- a/app/src/agent/adapters/common/turn.ts
+++ b/app/src/agent/adapters/common/turn.ts
@@ -7,7 +7,10 @@
 // 전달하며, MCP 서버 구성이나 비밀 해석 책임을 중복해서 갖지 않는다.
 
 import type { ResolvedHarnessSettings } from './harness-config'
-import type { RuntimeToolContext, RuntimeToolSnapshot } from '../../../data/adapters/common/runtime-tools'
+import type {
+  RuntimeToolContext,
+  RuntimeToolSnapshot
+} from '../../../data/adapters/common/runtime-tools'
 import type { ArtifactRef } from '../../../shared/artifacts'
 import type {
   ApprovalResolution,
@@ -115,23 +118,18 @@ export interface TurnExtensions {
   systemPromptAppend?: string
 }
 
-// 장수명 채널에 이어붙이는 후속 턴 계약 — 어댑터가 model/permissionMode/effort 라이브 setter를
-// 적용한 뒤 content를 입력 채널로 push한다. providerSettings/extensions는 spawn에 묶여
-// 여기 없으며 변경 시 respawn한다.
+// 장수명 채널에 이어붙이는 후속 턴 계약 — content 를 입력 채널로 push 한다. 모델·권한 모드·effort·
+// 에이전트·변형은 처리기가 push 전에 포트 설정 옵션(`acp.setConfigOption`)으로 바꾼다(ADR-020).
+// providerSettings/extensions 는 spawn 에 묶여 여기 없으며 변경 시 respawn 한다.
 export interface TurnContinuation {
   canSubmit?: () => boolean
   signal?: AbortSignal
-  harnessAgent?: string
-  modelVariant?: string
   text: string
   attachmentTexts?: ExtractedAttachmentText[]
   attachmentImages?: ExtractedAttachmentImage[]
   requirements?: DiffRequirementAnchor[]
   // 이 턴 프롬프트의 echo 상관키(pending queue 아이템/배치 uuid) — 커밋 판정(0067 AC6).
   promptUuid?: string
-  model?: string
-  permissionMode?: NormalizedPermissionMode
-  effort?: EffortLevel
 }
 
 // 한 턴 실행 요청. sendMessage 의 인자 증식(7개)을 단일 객체로 통합한다 (설계검토 §9 1단계).
@@ -175,6 +173,9 @@ export interface TurnRequest {
   providerSettings?: ResolvedHarnessSettings
   // 해석 완료된 백엔드 모델 이름. family/provider key 어휘는 config 계층에서 소비한다.
   model?: string
+  // 이 채널의 공급자가 주는 모델 선택지(값 = `model` 과 같은 식별자). 어댑터는 `model` 설정 옵션의 선택지로
+  // 알린다(ADR-020). 공급자가 바뀌면 채널을 다시 띄우므로 채널마다 고정이다. 없으면 어댑터는 선택지를 모른다.
+  modelOptions?: { value: string; name: string }[]
   // Permission evidence only; never substitutes the execution identifier.
   permissionModel?: string
   // 백엔드 중립 권한 승인 콜백 — ask_question·plan_review·tool_approval 세 종류를 단일
diff --git a/app/src/agent/adapters/opencode/v1/channel.ts b/app/src/agent/adapters/opencode/v1/channel.ts
index 493acfbfb..87ab6f6e9 100644
--- a/app/src/agent/adapters/opencode/v1/channel.ts
+++ b/app/src/agent/adapters/opencode/v1/channel.ts
@@ -20,6 +20,7 @@ import { OpenCodeTurnTrace } from './turn-trace'
 import { OpenCodeWaitPhase } from './wait-phase'
 import { OpenCodeAcpSignals } from './acp-signals'
 import { createAcpContent } from '../../common/acp-content'
+import { ACP_CONFIG_DEFAULT, createAcpConfig } from '../../common/acp-config'
 import { createAcpLifecycle } from '../../common/acp-lifecycle'
 import {
   ACP_INTERNAL_ERROR,
@@ -123,6 +124,69 @@ export function openCodeChannel(
   // ACP v2 에이전트 포트(0348) — root 세션의 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
   // 첫 제출(submitPrepared initial)이 세션을 정하며 대응을 만들고 수명 기계를 bind 한다 — 그 전에는 신호가 없다.
   const lifecycle = createAcpLifecycle(req.acpClient)
+  // 설정 옵션(ADR-020) — 모델·에이전트·변형. OpenCode 는 prompt 마다 이 값을 싣는다(적용은 다음 prompt 부터).
+  const modelChoices = req.modelOptions ?? []
+  let agentChoices: { value: string; name: string }[] = []
+  let variantChoices: { value: string; name: string }[] = []
+  const catalogSignal = (): AbortSignal => AbortSignal.any([signal, AbortSignal.timeout(10_000)])
+  const acpConfig = createAcpConfig(
+    [
+      {
+        configId: 'model',
+        name: '모델',
+        category: 'model',
+        initial: req.model ?? ACP_CONFIG_DEFAULT,
+        options: () => modelChoices,
+        accepts: (value) =>
+          modelChoices.length === 0 || modelChoices.some((choice) => choice.value === value),
+        apply: () => undefined
+      },
+      {
+        configId: 'agent',
+        name: '에이전트',
+        category: 'mode',
+        initial: req.harnessAgent ?? ACP_CONFIG_DEFAULT,
+        options: () => [{ value: ACP_CONFIG_DEFAULT, name: '기본' }, ...agentChoices],
+        accepts: async (value) => {
+          if (value === ACP_CONFIG_DEFAULT) return true
+          if (!connection) return false
+          const agents = await connection.agents(catalogSignal())
+          agentChoices = agents.map((agent) => ({ value: agent.name, name: agent.name }))
+          return agents.some((agent) => agent.name === value)
+        },
+        apply: () => undefined
+      },
+      {
+        configId: 'variant',
+        name: '모델 변형',
+        category: 'thought_level',
+        initial: req.modelVariant ?? ACP_CONFIG_DEFAULT,
+        options: () => [{ value: ACP_CONFIG_DEFAULT, name: '기본' }, ...variantChoices],
+        accepts: async (value) => {
+          if (value === ACP_CONFIG_DEFAULT) return true
+          if (!connection) return false
+          const model = acpConfig.value('model')
+          const variants =
+            (await connection.models(catalogSignal())).find((item) => item.id === model)
+              ?.variants ?? []
+          variantChoices = variants.map((variant) => ({ value: variant, name: variant }))
+          return variants.includes(value)
+        },
+        apply: () => undefined
+      }
+    ],
+    (configOptions) =>
+      lifecycle.apply({
+        kind: 'update',
+        update: { sessionUpdate: 'config_option_update', configOptions }
+      })
+  )
+  acpConfig.announce()
+  /** 설정 옵션의 지금 값 — 기본값이면 prompt 에 싣지 않는다. */
+  const configured = (configId: string): string | undefined => {
+    const value = acpConfig.value(configId)
+    return value && value !== ACP_CONFIG_DEFAULT ? value : undefined
+  }
   let acpSignals: OpenCodeAcpSignals | undefined
   const acpContent = createAcpContent()
   const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
@@ -238,20 +302,23 @@ export function openCodeChannel(
     }
     submittingSignal.throwIfAborted()
     // Catalog membership is authoritative only after a successful live read.
+    const harnessAgent = configured('agent')
+    const modelVariant = configured('variant')
+    const model = configured('model')
     const [agents, models] = await Promise.all([
-      next.harnessAgent ? connection.agents(submittingSignal) : undefined,
-      next.modelVariant ? connection.models(submittingSignal) : undefined
+      harnessAgent ? connection.agents(submittingSignal) : undefined,
+      modelVariant ? connection.models(submittingSignal) : undefined
     ])
     const agent =
-      agents && next.harnessAgent && !agents.some((item) => item.name === next.harnessAgent)
+      agents && harnessAgent && !agents.some((item) => item.name === harnessAgent)
         ? undefined
-        : next.harnessAgent
+        : harnessAgent
     const variant =
       models &&
-      next.modelVariant &&
-      !models.find((item) => item.id === next.model)?.variants.includes(next.modelVariant)
+      modelVariant &&
+      !models.find((item) => item.id === model)?.variants.includes(modelVariant)
         ? undefined
-        : next.modelVariant
+        : modelVariant
     const dispatch = (excluded: readonly string[] = []): Promise<void> => {
       excludedMcp = new Set(excluded)
       return submitPrepared(next, initial, submittingSignal, {
@@ -259,6 +326,7 @@ export function openCodeChannel(
         args: slash?.[2],
         agent,
         variant,
+        model,
         port
       })
     }
@@ -278,12 +346,14 @@ export function openCodeChannel(
       args,
       agent,
       variant,
+      model,
       port
     }: {
       command?: string
       args?: string
       agent?: string
       variant?: string
+      model?: string
       port?: PortSubmission
     }
   ): Promise<void> => {
@@ -399,7 +469,7 @@ export function openCodeChannel(
               messageID,
               command,
               arguments: args ?? '',
-              model: next.model,
+              model,
               agent,
               variant,
               parts: files
@@ -420,7 +490,7 @@ export function openCodeChannel(
             sessionID: sessionId,
             directory: req.cwd,
             messageID,
-            ...(next.model ? { model: modelRef(next.model) } : {}),
+            ...(model ? { model: modelRef(model) } : {}),
             ...(agent ? { agent } : {}),
             ...(variant ? { variant } : {}),
             ...(system ? { system } : {}),
@@ -812,12 +882,16 @@ export function openCodeChannel(
       // session/cancel 은 interrupt 와 같은 동작이다(영수증만 버린다).
       cancel: async () => {
         await live.interrupt()
-      }
+      },
+      setConfigOption: (request) => acpConfig.set(request)
     } satisfies AcpAgentPort,
     setPermissionMode: async () => {
       throw new Error('OpenCode 권한은 도구 요청마다 승인합니다.')
     },
-    setModel: async () => undefined,
+    // 다음 prompt 의 모델 — 설정 옵션에 알린다(ADR-020).
+    setModel: async (model) => {
+      acpConfig.report('model', model ?? ACP_CONFIG_DEFAULT)
+    },
     stopTask: async () => {
       throw new Error('OpenCode 개별 하위 작업 중단은 지원하지 않습니다.')
     },
diff --git a/app/src/agent/app/chat-turn-continuation.ts b/app/src/agent/app/chat-turn-continuation.ts
index 65d3b83d6..c95320667 100644
--- a/app/src/agent/app/chat-turn-continuation.ts
+++ b/app/src/agent/app/chat-turn-continuation.ts
@@ -26,7 +26,6 @@ export interface AutomaticContinuationRuntime {
   readonly channelAlive: boolean
   readonly spawnedProviderSettings: ResolvedHarnessSettings | undefined
   readonly spawnedRuntimeEnvFingerprint: string | undefined
-  readonly spawnedModel: string | undefined
   readonly spawnedRuntimeToolsRevision: number | undefined
   readonly spawnedManagedMcpRevision?: number
   readonly spawnedAgentProfileKey?: string
@@ -83,7 +82,6 @@ export async function prepareAutomaticContinuation(input: {
         prepared: resolved.prepared,
         previousProviderKey: input.providerKey,
         nextProviderKey: resolved.providerKey,
-        model,
         runtimeToolsRevision: extensions.runtimeTools?.revision,
         managedMcpRevision: input.runtime.managedMcpRevision
           ? input.runtime.managedMcpRevision(extensions.managedMcp)
diff --git a/app/src/agent/app/chat-turn/resolve-turn.ts b/app/src/agent/app/chat-turn/resolve-turn.ts
index d1c8cc47a..0a899370e 100644
--- a/app/src/agent/app/chat-turn/resolve-turn.ts
+++ b/app/src/agent/app/chat-turn/resolve-turn.ts
@@ -6,6 +6,7 @@
 
 import type { ClientRef } from '../../../node/contracts/client'
 import type { ClassifiedError } from '../../../shared/ipc'
+import { modelIdentity } from '../../../shared/model-identity'
 import type { AgentKind } from '../../../shared/agent-kind'
 import { continuityLangFor, type ContinuityLang } from '../../../shared/continuity-lang'
 import type { SessionAdapter } from '../../../node/adapters/common/types'
@@ -213,6 +214,8 @@ export interface ResolvedTurnProvider {
   prepared: PreparedHarnessConfig
   providerKey: string | null
   model?: string
+  // 이 공급자의 모델 선택지 — 어댑터의 `model` 설정 옵션이 알린다(0352 · ADR-020). 값은 `model` 과 같은 식별자.
+  modelOptions?: { value: string; name: string }[]
   permissionModel?: string
   titleModel?: string
 }
@@ -299,6 +302,9 @@ export async function resolveTurnProvider(
     providerKey: selected.key,
     prepared,
     ...(model ? { model } : {}),
+    ...(models.length > 0
+      ? { modelOptions: models.map((item) => ({ value: modelIdentity(item), name: item.alias })) }
+      : {}),
     ...(permissionModel !== undefined ? { permissionModel } : {}),
     ...(titleModel ? { titleModel } : {})
   }
diff --git a/app/src/agent/app/chat-turn/respawn-inputs.ts b/app/src/agent/app/chat-turn/respawn-inputs.ts
index 3c0875850..1d7d56a5f 100644
--- a/app/src/agent/app/chat-turn/respawn-inputs.ts
+++ b/app/src/agent/app/chat-turn/respawn-inputs.ts
@@ -27,7 +27,6 @@ import type { RespawnDecisionInput } from '../../features/sessions/respawn-polic
 // 이 조립을 IPC·electron 없이 단위 테스트할 수 있다.
 export interface SpawnRecord {
   channelAlive: boolean
-  spawnedModel: string | undefined
   spawnedProviderSettings: ResolvedHarnessSettings | undefined
   spawnedRuntimeEnvFingerprint: string | undefined
   spawnedRuntimeToolsRevision: number | undefined
@@ -43,7 +42,6 @@ export function respawnInputs(input: {
   previousProviderKey: string | null | undefined
   // 이번 턴이 해석한 키. 해석 실패는 `null` 이고 경계로 치지 않는다(0118).
   nextProviderKey: string | null
-  model: string | undefined
   runtimeToolsRevision: number | undefined
   managedMcpRevision?: number
   agentProfileKey?: string
@@ -59,7 +57,6 @@ export function respawnInputs(input: {
       input.previousProviderKey,
       input.nextProviderKey
     ),
-    modelChanged: input.model !== runtime.spawnedModel,
     providerSettingsChanged: providerSettingsChangedSinceSpawn(
       runtime.spawnedProviderSettings,
       prepared.providerSettings
diff --git a/app/src/agent/app/chat-turn/runtime-entry.ts b/app/src/agent/app/chat-turn/runtime-entry.ts
index 9cfa25bc1..5d73031c9 100644
--- a/app/src/agent/app/chat-turn/runtime-entry.ts
+++ b/app/src/agent/app/chat-turn/runtime-entry.ts
@@ -71,8 +71,6 @@ export async function acquireTurnRuntime(
   //  0188 env 변경 — settings 는 같은데 `options.env` 의 토큰·URL·모델 변수만 바뀐 경우.
   //       settings blob 비교만으로는 안 잡힌다(그 값은 env 채널로만 간다). 두 판정은 서로
   //       겹치지 않는 축을 하나씩 본다.
-  //  0128 같은 provider 안의 모델 변경 — 라이브 setModel(/model)은 이미 스폰된 서브프로세스의
-  //       실제 생성 모델을 바꾸지 못한다(실측: /model 후에도 생성이 스폰 모델에 과금).
   //  런타임 도구 revision 변경 — 스폰 시 스냅샷과 어긋나면 도구 목록이 낡는다.
   // 내리면 channelAlive=false 가 되어 프렐류드의 takeForRespawn 이월이 자연 동작한다.
   if (
@@ -83,7 +81,6 @@ export async function acquireTurnRuntime(
         prepared: input.resolved.prepared,
         previousProviderKey: input.sessionProviderKey,
         nextProviderKey: input.resolved.providerKey,
-        model: input.resolved.model,
         runtimeToolsRevision: extensions.runtimeTools?.revision,
         managedMcpRevision: runtime.managedMcpRevision(extensions.managedMcp),
         agentProfileKey: extensions.agentProfileKey,
diff --git a/app/src/agent/app/chat-turn/send.ts b/app/src/agent/app/chat-turn/send.ts
index d3893968a..ea3a425c0 100644
--- a/app/src/agent/app/chat-turn/send.ts
+++ b/app/src/agent/app/chat-turn/send.ts
@@ -652,6 +652,7 @@ export async function handleChatSend(
         envFingerprint: resolved.prepared.envFingerprint,
         ...ifPresent('providerSettings', resolved.prepared.providerSettings),
         ...(resolved.model !== undefined ? { model: resolved.model } : {}),
+        ...(resolved.modelOptions ? { modelOptions: resolved.modelOptions } : {}),
         ...(resolved.permissionModel !== undefined
           ? { permissionModel: resolved.permissionModel }
           : {}),
diff --git a/app/src/agent/features/sessions/acp-session-state.ts b/app/src/agent/features/sessions/acp-session-state.ts
index b7ab39af0..424a356d5 100644
--- a/app/src/agent/features/sessions/acp-session-state.ts
+++ b/app/src/agent/features/sessions/acp-session-state.ts
@@ -15,9 +15,13 @@ export interface AcpSessionState extends AcpClientPort {
   readonly foreground: AcpForeground
   /** running·requires_action 에서 idle 로 바뀐 횟수 — 끝난 구간 수. */
   readonly endedSegments: number
+  /** 채널 세션이 마지막으로 알린 설정 옵션의 지금 값(configId → 값, ADR-020). 채널이 없으면 비어 있다. */
+  readonly config: ReadonlyMap<string, string>
+  /** 설정 옵션을 알린 채널 세션의 id — 처리기가 `set_config_option` 에 싣는다. */
+  readonly configSession: string | undefined
   /** 확장 갱신은 상태를 바꾸지 않고 안쪽 client 로만 넘긴다. */
   extension(notification: OoAcpExtensionNotification): void
-  /** 채널이 내려가면 상태를 `idle` 로 되돌린다. 끝난 구간 수는 바꾸지 않는다. */
+  /** 채널이 내려가면 상태를 `idle` 로 되돌리고 설정 옵션을 비운다. 끝난 구간 수는 바꾸지 않는다. */
   reset(): void
 }
 
@@ -25,7 +29,15 @@ export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
   let foreground: AcpForeground = 'idle'
   let endedSegments = 0
   const children = new Set<string>()
+  let config: ReadonlyMap<string, string> = new Map()
+  let configSession: string | undefined
   return {
+    get config() {
+      return config
+    },
+    get configSession() {
+      return configSession
+    },
     get foreground() {
       return foreground
     },
@@ -34,6 +46,8 @@ export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
     },
     reset() {
       foreground = 'idle'
+      config = new Map()
+      configSession = undefined
     },
     extension(notification) {
       try {
@@ -49,6 +63,15 @@ export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
         if (update.state === 'idle' && foreground !== 'idle') endedSegments += 1
         foreground = update.state
       }
+      if (
+        update.sessionUpdate === 'config_option_update' &&
+        !children.has(notification.sessionId)
+      ) {
+        config = new Map(
+          update.configOptions.map((option) => [option.configId, String(option.currentValue)])
+        )
+        configSession = notification.sessionId
+      }
       try {
         inner.update(notification)
       } catch {
diff --git a/app/src/agent/features/sessions/acp-shadow.ts b/app/src/agent/features/sessions/acp-shadow.ts
index c956b0249..6df6c2178 100644
--- a/app/src/agent/features/sessions/acp-shadow.ts
+++ b/app/src/agent/features/sessions/acp-shadow.ts
@@ -38,6 +38,10 @@ export function createAcpShadow(
         if (update.sessionUpdate === 'tool_call_update' && update.status)
           data.status = update.status
         if (update.sessionUpdate === 'subagent_update') data.child = update.sessionId
+        if (update.sessionUpdate === 'config_option_update')
+          data.config = Object.fromEntries(
+            update.configOptions.map((option) => [option.configId, option.currentValue])
+          )
         log.info('acp.update', data)
       } catch {
         // 기록 실패는 채널을 멈추지 않는다.
diff --git a/app/src/agent/features/sessions/respawn-policy.ts b/app/src/agent/features/sessions/respawn-policy.ts
index e37fe5be3..e9eec2ff6 100644
--- a/app/src/agent/features/sessions/respawn-policy.ts
+++ b/app/src/agent/features/sessions/respawn-policy.ts
@@ -1,7 +1,6 @@
 export interface RespawnDecisionInput {
   channelAlive: boolean
   providerBoundaryChanged: boolean
-  modelChanged: boolean
   providerSettingsChanged: boolean
   // 0188 — spawn 당시 **최종 env** 와 이번 값이 다른가.
   //
@@ -31,7 +30,6 @@ export function decideRespawn(input: RespawnDecisionInput): boolean {
 
   return (
     input.providerBoundaryChanged ||
-    input.modelChanged ||
     input.providerSettingsChanged ||
     input.runtimeEnvChanged ||
     input.executionCwdRecovered ||
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index ce1cfe5a8..1beb6d685 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -18,7 +18,12 @@ import {
 } from '../../contracts/session-state'
 import { reportError } from '../../../node/infra/error-report'
 import { getLogger } from '../../../node/infra/log/registry'
-import type { AcpClientPort } from '../../adapters/common/acp-port'
+import {
+  ACP_INVALID_PARAMS,
+  AcpPortError,
+  type AcpClientPort
+} from '../../adapters/common/acp-port'
+import { ACP_CONFIG_DEFAULT } from '../../adapters/common/acp-config'
 import { createAcpShadow } from './acp-shadow'
 import { createAcpSessionState, type AcpSessionState } from './acp-session-state'
 
@@ -465,19 +470,15 @@ export class SessionRuntime implements ManagedRuntime {
         if (req.canSubmitInitial && !req.canSubmitInitial()) {
           throw new Error('submission_stale:before-continuation')
         }
+        await this.applySettings(live, req)
         const outcome = await live.pushTurn({
           ...(req.canSubmitInitial ? { canSubmit: req.canSubmitInitial } : {}),
-          ...(req.harnessAgent !== undefined ? { harnessAgent: req.harnessAgent } : {}),
-          ...(req.modelVariant !== undefined ? { modelVariant: req.modelVariant } : {}),
           ...(req.signal ? { signal: req.signal } : {}),
           text: req.text,
           ...(req.attachmentTexts ? { attachmentTexts: req.attachmentTexts } : {}),
           ...(req.attachmentImages ? { attachmentImages: req.attachmentImages } : {}),
           ...(req.requirements ? { requirements: req.requirements } : {}),
-          ...(req.promptUuid !== undefined ? { promptUuid: req.promptUuid } : {}),
-          ...(req.model !== undefined ? { model: req.model } : {}),
-          ...(req.effort !== undefined ? { effort: req.effort } : {}),
-          ...(req.permissionMode !== undefined ? { permissionMode: req.permissionMode } : {})
+          ...(req.promptUuid !== undefined ? { promptUuid: req.promptUuid } : {})
         })
         restart = outcome.kind === 'restartBeforeAccept'
         if (restart) this.teardownChannel()
@@ -1068,16 +1069,64 @@ export class SessionRuntime implements ManagedRuntime {
   async setPermissionMode(mode: NormalizedPermissionMode): Promise<void> {
     const live = this.live
     if (!live) throw new Error('No live channel for permission update')
-    await live.setPermissionMode(mode)
+    if (!(await this.setConfig(live, 'permission_mode', mode))) await live.setPermissionMode(mode)
     if (this.live !== live) throw new Error('Live channel changed during permission update')
   }
 
+  /**
+   * 포트 설정 옵션으로 값을 바꾼다(ADR-020). 채널이 그 설정을 알리지 않았으면 거짓을 돌려준다(호출자가 옛 길로).
+   * 받지 않는 값(-32602)은 오류다 — 턴별 설정은 `applySettings` 가 따로 건너뛴다.
+   */
+  private async setConfig(live: LiveTurn, configId: string, value: string): Promise<boolean> {
+    const port = live.acp
+    if (!port?.setConfigOption || !this.acpState.config.has(configId)) return false
+    if (this.acpState.config.get(configId) === value) return true
+    await port.setConfigOption({
+      sessionId: this.acpState.configSession ?? '',
+      configId,
+      type: 'id',
+      value
+    })
+    return true
+  }
+
+  /**
+   * 턴별 설정(모델·권한 모드·effort·에이전트·변형)을 push 전에 포트 설정 옵션으로 바꾼다 — 채널이 알린 설정 중
+   * 지금 값과 다른 것만. 받지 않는 값(-32602)은 건너뛰고(그 설정 없이 보낸다), 하네스 적용 실패는 이 턴의 오류다.
+   * 같은 공급자 안의 모델 변경도 여기서 적용한다 — 채널을 다시 띄우지 않는다(0352 D-003).
+   */
+  private async applySettings(live: LiveTurn, req: TurnRequest): Promise<void> {
+    const wanted: [string, string | undefined][] = [
+      ['model', req.model],
+      ['permission_mode', req.permissionMode],
+      ['effort', req.effort],
+      ['agent', req.harnessAgent],
+      ['variant', req.modelVariant]
+    ]
+    for (const [configId, value] of wanted) {
+      if (value === undefined) continue
+      try {
+        if (!(await this.setConfig(live, configId, value))) continue
+      } catch (error) {
+        if (error instanceof AcpPortError && error.error.code === ACP_INVALID_PARAMS) continue
+        throw error
+      }
+      if (configId === 'model') {
+        this.spawnedModelValue = req.model
+        this.spawnedPermissionModelValue = req.permissionModel ?? req.model
+      }
+    }
+  }
+
   async interrupt(): Promise<void> {
     this.markAborted('user_cancelled')
   }
 
   async setModel(model?: string): Promise<void> {
-    await this.live?.setModel(model)
+    const live = this.live
+    if (!live) return
+    if (!(await this.setConfig(live, 'model', model ?? ACP_CONFIG_DEFAULT)))
+      await live.setModel(model)
   }
 
   async stopTask(taskId: string): Promise<void> {
```

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

| 항목 | 내용 |
|---|---|
| producer → consumer | 어댑터 설정 모듈 → 수명 기계 → 처리기 client(추적기 → 그림자). 처리기 → `acp.setConfigOption` → 어댑터 |
| 수명 | 채널을 열 때 알리고(세션 전이면 수명 기계가 모았다가 보낸다), 채널이 내려가면 추적기가 비운다 |
| 오류 | -32602 건너뜀 · -32603 턴 오류(지금 setter 실패와 같다) · 직접 제어는 SDK 오류 그대로 |
| 성능 | 턴마다 바뀐 설정만 보낸다 — 지금은 모델·권한 모드를 턴마다 SDK 로 다시 넣었다 |
| 기존 결정 | 0128 대체(D-003) · design S-08 정정(D-002) · design §8 의 설정 몫을 당김(D-001) · 0212 AC25 유지(D-005) |
| 리스크 | 모델별 effort 지원이 다르다 — 모델을 먼저, effort 를 나중에 보낸다(차례 고정, ST-01). CLI 판이 바뀌면 라이브 setModel 동작을 AT-01 이 잡는다 |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정 — 시제품 트리의 `gate.mjs 0352 --label probe`, 2026-12-14 · 247초. 구현자 UT 자리는 빈 시험으로 쟀다)

| 항목 | 실측 | 작업 |
|---|---|---|
| pair 9 | 38초(VP-01 10.3 · VP-09 7.3 · 나머지 2~4) | T1·T2 |
| C1 14 · C2 19 · C4 3 변이 | 86초 | T1 |
| C5 12 · C6 22 변이 | 97초 | T2 |
| 등록 변이 3 | 7초 | T1 |
| 합(구현자 UT 추가분 여유 포함) | 약 270초 / 600초 | — |

| task | 내용 | budgetSeconds |
|---|---|---|
| T1 | 설정 모듈 · 처리기 전환 · 재시작 판정 · 추적기 (VP-03~05·07·08 · C1~C4 · M1~M3) | 330 |
| T2 | 두 채널 설정 옵션 · 실제 CLI · 결정 문서 (VP-01·02·06·09 · C5·C6) | 240 |

- probe 생존 변이(빈 UT 기준): C1 5 · C2 10 · C4 2 · C5 12 · C6 15 — 모두 표 C1~C6 의 UT 칸이 잡는 형태다(C2 의 oracle 에 구현자 UT `session-runtime.settings.test.ts` 를 함께 둔다).
- C3 은 기준 트리 대비 이번 라운드 변경 줄이 지운 줄뿐이라 항 변이 0 — IT-03 이 규칙을 잡는다.

### gate.json

`base` = `7179d781f`. 보호 시험 6 · pair 9 · 핵심 자리 6 · 등록 변이 3 · 작업 2. `gate.mjs 0352 --dry-run` 형식 오류 없음(시제품 트리 이번 라운드 변이 73). 기준 트리에서는 새 파일 `acp-config.ts` 가 없어 C1 항 계산이 ENOENT 로 빠진다 — 0348 V1 과 같은 한계다.

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'setConfigOption\|acpConfig\|applySettings\|this\.setConfig\(\|modelOptions\|spawnedModel\|spawnedPermissionModel' app/src -g '!*.test.*' -g '!*.testfixture.*'` | 50줄 · 운반 34 · 목록 32 · 제외 2(`data/app/handlers/settings.ts:26` · `data/app/data-host/bootstrap.ts:491` — 스케줄러의 `applySettings`, 이름만 같다) · 미분류 0 |

### 19-C. 보호 시험 실패 확인

시제품 트리에서 생산 파일만 기준으로 되돌리고(시험 사본은 둔 채) 돌렸다: IT-01 가져오기 실패 · ST-01 4/4 · IT-02 1/1 · IT-03 1/2(공급자 변경 칸은 기준에서도 통과 — 형태를 가르는 칸) · AT-01 1/1 · AT-02 3/3 red. 시제품에서는 다섯이 통과(AT-02 는 문서 작성 뒤). 고친 0351 셋과 0342 SD-01·0347·0348 AT 는 시제품에서 통과.

### 19-D. 그 밖의 gate

- `npm run lint` · `npm run typecheck`(기준선: `adapter.live-control.test.ts` TS2724) · `node scripts/check-ui-thread.mjs`(ALLOWED.n) · `check-doc-inventory --check`.
- 이 PC 환경 기준선: `managed-mcp.cli.integration.test.ts`(0333)·`native-cursor.test.ts` 는 SQLite 네이티브 ABI 로 기준 트리에서도 실패한다(`db_failed`) — 변경 무관.

### 19-E. ΔV1 — verify 1 RETURN_TO_PLAN 정정 (2026-12-14)

| verify 1 발견 | 정정 | 규범 행 |
|---|---|---|
| D1 — OpenCode 에이전트·변형을 "기본"으로 되돌려도 이전 값이 다음 prompt 에 실린다(재현). "-32602 는 그 설정 없이 보낸다"(D-008)도 OpenCode 에서 지켜지지 않는다 | 값이 없는 에이전트·변형은 `default` 를 보낸다 · 받지 않는 에이전트·변형은 `default` 로 되돌린다 · 모델·권한 모드·effort 는 값이 없으면 그대로(0352 전 Claude 와 같다) | D-013 · D-014(D-008 대체) · AC4 · ST-02 · IT-04 · M4 |
| D2 — 대조 줄이 인용한 AC4 행이 §7 에 없다 | AC4 = 값이 없는 설정 행 | §7 · 갱신 메모 |
| D4 — `session-runtime.ts` 주석이 0128("라이브 setModel 은 못 바꾼다 · 모델 변경 respawn")이다 | 주석을 D-003 으로 고친다(목록 C) | 목록 C |
| D3 · D5 | 불필요 판정 그대로 — D3 은 root 컨테이너 환경, D5 는 근거 부족(후보 표에 올리지 않음) | — |

- 확인(이 PC, r1 트리 `2e367f7bc`): ST-02 는 r1 에서 2/3 red(값이 없는 모델·권한 모드·effort 칸은 r1 에서도 통과 — 형태를 가르는 칸) · 목록 C 적용 뒤 3/3. IT-04 는 r1 에서 통과 — 채널 쪽 `default` 처리는 r1 이 이미 맞다(C6 항 변이가 `default` 받기를 지우면 red). 등록 변이 M1·M2(새 문장으로 고침)·M3·M4 4/4 red. 채널 쪽 "default 를 값으로 싣기" 변이는 보내는 때의 목록 확인이 다시 걸러 관측 차이가 없어 등록하지 않는다.
- 기존 보호 시험 ST-01·IT-01~03·AT-01·AT-02 는 그대로다. 구현자 UT `session-runtime.settings.test.ts` 는 목록 C 적용 뒤에도 통과(설계 턴 실행).
- 시간: ST-02·IT-04 각 약 2~3초 · M4 약 2.5초 · C2 항 변이 +12(약 30초) — 합은 V1 추정(약 270초) + 약 40초로 예산 안이다. 작업 예산 그대로.

### 목록 C — ΔV1 diff(r1 `2e367f7bc` 에 적용)

```diff
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index 1beb6d685..29f724380 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -276,9 +276,8 @@ export class SessionRuntime implements ManagedRuntime {
   // 호출자(chat-turn + features/harnesses 판정) 소관이고 여기선 기록/해제만 한다(0016 중립).
   // spawn 성공 시 갱신, teardown/채널 사망 시 해제 — channelAlive 인 동안만 유효.
   private spawnedSettings: ResolvedHarnessSettings | undefined
-  // 0128: 채널 spawn 시 어댑터에 넘긴 model — 같은 provider 라도 모델이 스폰 시점과 달라지면
-  // (예: sonnet→haiku) chat-turn 이 respawn 을 판정한다. 라이브 setModel(/model)은 이미 스폰된
-  // 서브프로세스의 실제 생성 모델을 바꾸지 못하므로(실측), 모델 변경도 콜드 spawn 이 필요하다.
+  // 채널의 지금 모델 — spawn 때 넘긴 값이고, 같은 공급자 안의 모델 변경은 포트 설정 옵션으로 바꾸며 이 값도
+  // 고친다(0352 D-003 · ADR-020 — 0128 의 모델 변경 respawn 을 대체). 권한 판단(자동 판정 지원)이 이 값을 본다.
   private spawnedModelValue: string | undefined
   private spawnedPermissionModelValue: string | undefined
   private spawnedFingerprint: string | undefined
@@ -332,8 +331,7 @@ export class SessionRuntime implements ManagedRuntime {
     return this.spawnedSettings
   }
 
-  // 0128: 살아있는 채널이 스폰될 때 넘긴 model — chat-turn 이 이번 턴 해석 model 과 비교해
-  // (같은 provider 내) 모델 변경 respawn 을 판정한다. channelAlive 인 동안만 유효.
+  // 채널의 지금 모델(0352 D-003). channelAlive 인 동안만 유효.
   get spawnedModel(): string | undefined {
     return this.spawnedModelValue
   }
@@ -1092,24 +1090,34 @@ export class SessionRuntime implements ManagedRuntime {
 
   /**
    * 턴별 설정(모델·권한 모드·effort·에이전트·변형)을 push 전에 포트 설정 옵션으로 바꾼다 — 채널이 알린 설정 중
-   * 지금 값과 다른 것만. 받지 않는 값(-32602)은 건너뛰고(그 설정 없이 보낸다), 하네스 적용 실패는 이 턴의 오류다.
+   * 지금 값과 다른 것만. 받지 않는 값(-32602)은 기본값이 있는 설정이면 기본값으로, 아니면 그대로 두고, 하네스 적용
+   * 실패는 이 턴의 오류다.
    * 같은 공급자 안의 모델 변경도 여기서 적용한다 — 채널을 다시 띄우지 않는다(0352 D-003).
    */
   private async applySettings(live: LiveTurn, req: TurnRequest): Promise<void> {
-    const wanted: [string, string | undefined][] = [
-      ['model', req.model],
-      ['permission_mode', req.permissionMode],
-      ['effort', req.effort],
-      ['agent', req.harnessAgent],
-      ['variant', req.modelVariant]
+    // 값이 없을 때의 뜻(0352 D-013): 모델·권한 모드·effort 는 그대로, 에이전트·변형은 하네스 기본값이다 —
+    // 0352 전 OpenCode 는 에이전트·변형을 prompt 마다 실었고, 없으면 기본값으로 보냈다.
+    const wanted: [string, string | undefined, 'keep' | 'default'][] = [
+      ['model', req.model, 'keep'],
+      ['permission_mode', req.permissionMode, 'keep'],
+      ['effort', req.effort, 'keep'],
+      ['agent', req.harnessAgent, 'default'],
+      ['variant', req.modelVariant, 'default']
     ]
-    for (const [configId, value] of wanted) {
+    for (const [configId, requested, absent] of wanted) {
+      const value = requested ?? (absent === 'default' ? ACP_CONFIG_DEFAULT : undefined)
       if (value === undefined) continue
       try {
         if (!(await this.setConfig(live, configId, value))) continue
       } catch (error) {
-        if (error instanceof AcpPortError && error.error.code === ACP_INVALID_PARAMS) continue
-        throw error
+        if (!(error instanceof AcpPortError && error.error.code === ACP_INVALID_PARAMS)) throw error
+        // 받지 않는 값: 기본값이 있는 설정은 기본값으로(그 설정 없이 보낸다), 나머지는 그대로다(D-014).
+        if (absent === 'default' && value !== ACP_CONFIG_DEFAULT)
+          await this.setConfig(live, configId, ACP_CONFIG_DEFAULT).catch((fallback: unknown) => {
+            if (!(fallback instanceof AcpPortError && fallback.error.code === ACP_INVALID_PARAMS))
+              throw fallback
+          })
+        continue
       }
       if (configId === 'model') {
         this.spawnedModelValue = req.model
```

## READY self-review

- [x] Decision Ledger 가 사용자 결정 넷(범위 · A안 · 같은 공급자 재시작 없음 · 공급자 모델 선택지)을 보존한다(D-001~D-003 · D-007).
- [x] 모든 NEW·CHANGED 노드에 같은 레벨 REQUIRED pair, 닿는 INHERITED 노드에 REGRESSION pair.
- [x] 보호 시험 6 이 기준 생산 코드에서 실패하고 시제품에서 통과한다(§19-C). ΔV1: ST-02 는 r1 에서 red·목록 C 뒤 통과, IT-04 는 채널 쪽 이미 맞음(§19-E).
- [x] `gate.json` dry-run 형식 오류 없음 · 시간 분배 약 270초 ≤ 600초 · census 미분류 0.
- [x] 앞 handoff 보호 시험 고침(D-010)은 원본·사본을 함께 고치고 현재 코드에서 같다.

## [구현자 기입]

### 구현 보고

- **신규·변경(T1)**: `acp-config.ts`(공통 설정 모듈 `createAcpConfig`) · `acp-port.ts`(`setConfigOption?`) · `turn.ts`(`TurnContinuation` 설정 필드 제거, `TurnRequest.modelOptions`) · `session-runtime.ts`(`applySettings` · `setConfig` · `setPermissionMode`/`setModel` 포트 전환) · `acp-session-state.ts`(`config` · `configSession` 추적 및 `reset`) · `acp-shadow.ts`(`config_option_update` 기록) · `respawn-policy.ts` · `respawn-inputs.ts` · `runtime-entry.ts` · `chat-turn-continuation.ts`(`modelChanged` 축 삭제) · `resolve-turn.ts` · `send.ts`(`modelOptions` 전달).
- **신규·변경(T2)**: `claude/adapter.ts`(`model`·`permission_mode`·`effort` 설정 명세, `init`/`status` 및 직접 제어 `report`, `pushTurn` 설정 제거) · `opencode/v1/channel.ts`(`model`·`agent`·`variant` 설정 명세, `configured()`로 `promptAsync`/`command` 조립, `setModel` 보고) · `ui-thread-rules.mjs`(`ALLOWED.n.policy`·`ALLOWED.n.e2e` 등록) · `docs/decisions/020-acp-config-options.md` · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md`.
- **보호 시험 6종**: `gate.json` 의 `protectedTests` 6파일을 원본과 바이트 동일하게 사본 위치로 복사(6/6 동일).
- **UT·표 R 갱신**: 신규 `acp-config.test.ts` · `session-runtime.settings.test.ts` · `adapter.acp-config.test.ts` · `channel.config.test.ts`, 추가 `acp-session-state.test.ts` · `respawn-policy.test.ts`, 표 R 갱신 `session-runtime.test.ts` · `adapter.effort.test.ts` · `adapter.context-policy.test.ts` · `adapter.persistent.test.ts` · `chat-turn-continuation.test.ts` · `managed-mcp-revision.test.ts`. 추가·수정한 모든 테스트 파일은 `check-test-budgets.mjs` 및 `check-ui-thread.mjs` 통과.

### 게이트 결과

- [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** · `202s / 600s` · 보호 시험 `6/6` 동일 · pair `9/9` 통과(`VP-01`~`VP-09`) · 변이 `73/73` red(green 0 · SKIP 0).
- 작업별: `T1` PASS(`90s / 330s` · 5/5 pair · 39/39 red) · `T2` PASS(`101s / 240s` · 4/4 pair · 34/34 red).
- 추가 확인(`app/`): `npm run lint`(0 errors) · `npm run typecheck`(3종 0 errors) · `check-migrations-appendonly` · `check-doc-inventory --check` · `check-product-naming` · `check-test-budgets` · `check-ui-thread` · `node --test "scripts/*.test.mjs"`(1575/1575 pass) · `chat-turn-continuation.test.ts` + `managed-mcp-revision.test.ts` pass.

### 설계 대비 차이

해당 없음 — Part II 목록 A·B 및 §11 설계 그대로 구현했다.

### Product/UX 파생 검토

- 새 사용자 대면 문자열·상태 소비: 설정 옵션 이름(`모델`·`권한 모드`·`생각 수준`·`에이전트`·`모델 변형`)과 `config_option_update` 는 현재 포트·그림자 단계이며 창 표시는 H5 범위다(D-012).
- 실패 경로: `-32602`(받지 않는 값)는 `applySettings` 가 건너뛰어 "아무 일도 안 일어남"이 아니라 폴백 전송으로 동작하고, `-32603`(적용 실패)는 턴 오류 + 채널 종료로 전파되어 Part I 상태표와 일치한다.
- 늦은 응답·종료: `acp-config.ts` 의 직렬 큐(`queue.then(...)`)가 순서 역전을 막고, 채널 종료 시 `acpState.reset()` 이 `config`·`configSession` 을 비운다.

### 발견

해당 없음


## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | OpenCode 변형·에이전트를 "기본"으로 되돌려도 채널 설정이 남아 이전 값이 다음 prompt 에 실린다(`session-runtime.ts:1107` · `channel.ts:306`) | verify 1 D1 · D-006·D-008 | 고침(설계자) — "값 없음" 처리를 정한다(재현 `evidence/verify1/`) | 열림 |
| D2 | 갱신 메모가 AC4 를 인용하나 §7 에 AC4 행이 없다 | verify 1 D2 · plan:59 | 고침(설계자) | 열림 |
| D3 | root 실행에서 0351 AT-01 하위 에이전트 장면 시간 초과 | verify 1 D3 | 불필요 — 환경(기준에서도 같음) · 비-root 게이트 PASS · Windows CI 통과 | 닫힘 |
| D4 | `session-runtime.ts:279-281,335-336` 주석이 0128 전제(모델 변경 respawn)를 아직 서술 | verify 1 D4 | 불필요 — 주석만. D1 정정 목록 B 에서 함께 고치길 권함 | 열림(문구) |
| D5 | 같은 공급자 모델 목록 변경 시 -32602 건너뜀으로 이전 모델 사용 가능성 | verify 1 D5 | 불필요 — 도달 경로 미확인 | 닫힘 |

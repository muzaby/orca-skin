# Plan — 0342-sdk-update-0-3-337

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0342-sdk-update-0-3-337` |
| 작성자 | Claude Code |
| 일자 | 2026-12-09 |
| 매핑 | 없음 — 작업 브랜치 draft PR |
| 상태 | READY |
| V mode | `Baseline V` |
| 기준 V | `none` |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 4파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 절차·trailer는 같다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: Claude Agent SDK가 `0.3.296`(번들 CLI 2.1.296)에 고정돼 있다(`app/package.json:35`). npm `latest`는 `0.3.337`(2026-12-04 게시, CLI 2.1.337)이고 `next`는 `0.3.340`이다(`npm view @anthropic-ai/claude-agent-sdk dist-tags`, 2026-12-09).
- 그대로 올리면 세 곳이 어긋난다: typecheck 실패(`adapter.ts:1191` TS2322) · Fable 5.2 기본 effort·별칭 `fable`이 CLI와 다름 · CLI가 모르는 모델 ID의 창이 200K에서 1M으로 바뀜(CLI 2.1.323).
- 완료 후 달라지는 것: SDK·번들 CLI가 0.3.337·2.1.337이 되고, 위 세 곳이 지금 규칙대로 동작한다.
- 성공을 사용자 관점에서 한 문장으로: SDK를 최신으로 바꿔도 모델별 기본 effort, 모르는 모델의 200K 창, 턴 사이 권한 모드 전환이 지금 규칙 그대로다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "Claude agent sdk의 버전을 최신으로 교체한다" | 사용자 턴 1(2026-12-09, `/handoff-plan`) |
| 명시 요구(결정) | CLI가 모르는 모델 ID의 창: **"기존 200K 유지 (권장)"** — 사용자가 정하지 않았으면 Orcinus orca가 200000을 넘긴다. 인식되는 1M Claude 모델·`[1m]`은 영향 없음 | 사용자 질의 응답 2026-12-09 |
| 추론 의도 | "최신" = npm `latest` dist-tag(0.3.337). `next`(0.3.340)는 아니다 — 추론 | 0246 D-001 · 0258 D-001 선례 |
| 추론 의도 | 업그레이드가 바꾸는 기존 동작은 기존 결정(0245·0246·0258)대로 유지한다 — 추론 | 0245 D-005·D-006 · 0246 D-002·D-005 · 0258 D-003 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | `@anthropic-ai/claude-agent-sdk`를 `0.3.337`(`claudeCodeVersion` 2.1.337)로 exact pin 한다. 잠금 파일의 SDK와 플랫폼 바이너리 8종이 같은 판이다 | "최신으로 교체" · 0246·0258 D-001(npm `latest` exact pin) 승계. `next` 0.3.340은 `latest`가 아니다 | 사용자 턴 1 · `npm view` | ACTIVE | — |
| D-002 | 기본 effort 표 = 번들 CLI 2.1.337 기본값. Fable 5.2 = `medium` 행을 더하고 다른 행은 그대로 둔다 | 0246 D-002 "Claude Code 내장값" 승계 · CLI 2.1.321 "Added Claude Fable 5.2 … now the default Fable model" · 표 12행 실측 일치(AT-02) | 0246 D-002 · changelog · 실측 | ACTIVE | — |
| D-003 | 별칭 `fable` = Fable 5.2 | 0246 D-005 "번들 CLI의 Anthropic API 해석 버전" 승계 · 실측 2.1.296 `fable`→`claude-fable-5-1`, 2.1.337은 Fable 5.2 | 0246 D-005 · 실측 | ACTIVE | — |
| D-004 | 번들 CLI가 인식하지 못하는 모델 ID의 창은 200K다. 사용자가 `CLAUDE_CODE_MAX_CONTEXT_TOKENS`를 조립된 env·settings env 어디에도(이름 대소문자 무관) 정하지 않았으면 Claude 프로세스 env(subprocess env — `--settings` 층이 아니다)에 `200000`을 넣는다. 정했으면 사용자 값을 바꾸지 않는다 | 사용자 결정. CLI 2.1.323이 기본값을 1M으로 바꿨다. 이 env는 인식 1M 모델·`[1m]`에 효과가 없다(실측). `CLAUDE_CODE_DISABLE_1M_CONTEXT`는 1M 해제 스위치라(0245 `context-policy.ts:98`) 쓰지 않는다 | 사용자 질의 응답 2026-12-09 | ACTIVE | — |
| D-005 | 라이브 권한 모드 전환(`LiveChannel.setPermissionMode`)은 `Promise<void>`로 둔다. SDK 응답(`{ mode? }`)은 버리고 SDK 거부는 그대로 전파한다. 실효 모드는 지금처럼 CLI `system/init`·`system/status`의 `permissionMode`로 안다 | SDK 0.3.337 반환형 `Promise<SDKControlSetPermissionModeResponse \| undefined>`(`sdk.d.ts:3279`)가 포트 계약(`node/adapters/common/types.ts:54`)과 맞지 않는다. 정착 모드 단일 출처는 0249 ΔV3(`turn.ts:229-231`) | SDK 타입 · 코드 | ACTIVE | — |
| D-006 | `app/scripts/smoke-effort-sdk.mjs`(opt-in, CI 밖)를 지우고 그 대조를 보호 시험으로 옮긴다: A·B·D → AT-02, C → ST-01, E 중 미인식+`[1m]` → AT-03 | smoke는 2.1.296에서도 B(옛 import 경로 TypeError)·C(`setModel` 곁 요청)가 실패했다 — 돌리는 곳이 없어 낡았다. 보호 시험은 `vitest run`(CI)에 든다 | 설계 턴 실행 로그 | ACTIVE | — |
| D-007 | 범위 밖 — INDEX 후보로 넘긴다: ① `smoke-background-sdk.mjs` 시작 실패 ② 인식 native-1M ID에 붙인 `[1m]`의 무효화(0245 `modelForCli` 규칙 정리) ③ `docs/spec/claude/agent-sdk/` 원문 미러 갱신 | 요청은 SDK 교체다. ①은 0.3.296에서도 같다. ②는 창이 1M 그대로다(실측). ③은 덮어쓰기 전용 미러다 | 실측 · changelog | ACTIVE | — |
| D-008 | CLI 2.1.334부터 SDK 실행도 1M 모델의 자동 요약 창이 ≈400K다(점진 배포). 0245 D-013의 이유절 "1M 모델은 1M 전체를 써야 한다"를 지킬지(창 주입) 새 기본값을 받을지 | changelog 2.1.334 — 미측정. 이 handoff는 0245 D-013의 행동(`CLAUDE_CODE_AUTO_COMPACT_WINDOW` 미주입)을 바꾸지 않는다 | changelog | **OPEN** | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001 ~ D-008(Baseline).
- 변경된 결정: 없음. 0245의 시험 단언 하나(`adapter.context-policy.test.ts:160`의 MAX 부재)만 D-004로 정정한다 — 0245 Decision 행은 그대로다(§16).
- 기존 ACTIVE 중 이번 턴에 언급되지 않았지만 유지되는 결정: 0245 D-005·D-006·D-013(행동) · 0246 D-002·D-005 · 0258 D-003 · 0249 ΔV3 · 0117 settingSources.
- **`ACTIVE 결정 ↔ AC` 대조**: D-001 ↔ AC1 · D-002·D-003 ↔ AC2 · D-004 ↔ AC3 · D-005 ↔ SD-01(ST-01) · D-006 ↔ AT-02·ST-01·AT-03(옮긴 대조) · D-007은 AC 없음(범위 밖) · D-008은 OPEN이며 AC가 의존하지 않는다 — **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 — 요구가 의존성 교체 자체다 | `app/package.json:35` |
| 이미 기존 코드가 충족하는가 | 아니오 — 0.3.296 고정 | 같은 줄 |
| 더 작은 해법이 있는가 | 없음 — pin 한 줄만 바꾸면 typecheck 1건 실패, 기본 effort·창이 CLI와 갈라진다 | 시운전 typecheck 로그 · 보호 시험 red |
| 선행 자료의 주장을 코드와 대조했는가 | 대조함 — "표 = CLI 기본값"(0246·0258)을 2.1.337에서 표 12행·별칭 4개 모두 다시 잼 | AT-02 시운전 green |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | ① CLI 2.1.323(미인식 1M) ↔ 0245 D-005(비-Claude 200K) → 사용자 결정 D-004로 닫음 ② CLI 2.1.334(1M 모델 요약 ≈400K) ↔ 0245 D-013 이유절 → D-008 OPEN | changelog `2.1.323`·`2.1.334` |

- 사용자에게 올릴 결정: **D-008**(자동 요약 창). D-004는 2026-12-09에 받았다.
- 코드 조사로 닫은 사실: peerDependencies 동일 · engines node `>=18.0.0` → `>=18.14.0`(Electron 39의 Node 22·CI Node 22로 충족) · 잠금 파일 변경 9항목(SDK + 플랫폼 8) · SDK만 바꿨을 때 vitest 실패 집합 변화 0.

## 5. 동작 / 사용자 흐름

```text
[개발자] app/package.json SDK 0.3.337 → npm ci
  → [대화·단발 completion] adaptExecutionConfig 가 Claude 프로세스 env 조립
       (사용자 값 없음 → CLAUDE_CODE_MAX_CONTEXT_TOKENS=200000 추가)
  → [번들 CLI 2.1.337] 모델 해석 · 기본 effort · 컨텍스트 창 결정
  → [성공] 칩 기본 effort = CLI 기본값 · 미인식 모델 창 200K(사용량 도넛 분모·자동 요약 기준)
           · 턴 사이 권한 모드 전환이 같은 CLI 채널에서 끝남
  ↘ [실패] CLI 가 권한 모드를 거부 → setPermissionMode reject 전파 → 호출자가 오류 처리(지금과 같음)
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| Fable 5.2(`claude-fable-5-2`) 또는 별칭 `fable` 선택 | 표에서 `medium` | effort 칩 `medium` · CLI 요청 effort `medium` |
| 미인식 모델 ID(예: `qwen3.8-27b`), 사용자 값 없음 | subprocess env에 `200000` | 창 200,000(도넛 분모) — 2.1.296과 같음 |
| 미인식 모델 + 사용자 값 `500000`(턴 env · provider settings env · 프로젝트 `.claude/settings.json` env) | 조립 env·settings env에 있으면 주입 안 함. 프로젝트 설정은 CLI가 subprocess env보다 나중에 적용 | 창 500,000 |
| `qwen3.8-27b[1m]` · `claude-opus-5-5` | 같은 주입이 있어도 CLI가 쓰지 않음 | 창 1,000,000 |
| 턴 사이 `setPermissionMode('plan')` | SDK 응답 폐기 · `undefined`로 끝남 | 다음 `system/status`로 모드 `plan` 보고 · 같은 CLI 채널 |
| CLI가 모드 거부 | reject 그대로 전파 | 호출자(SessionRuntime·승인 조정자) 오류 — 지금과 같음 |

### 파생 UX / 엣지케이스

- loading / empty / error: 새 상태 없음. 권한 모드 거부는 지금처럼 reject다.
- cancel / retry / close / restart: 주입은 spawn마다 env 조립 때 한다 — respawn도 같은 규칙. 채널 상태를 늘리지 않는다.
- concurrency / multi-session: 세션마다 env를 따로 조립한다. 공유 상태 없음.
- keyboard / a11y / theme: 해당 없음.
- 외부환경/폐쇄망: 주 대상은 게이트웨이·3P의 미인식 모델 ID다. Windows는 env 이름 대소문자를 가리지 않으므로 사용자 키 판정도 대소문자를 가리지 않는다.

## 6. 범위 / 비범위

- **범위**: SDK pin + 잠금 파일 · effort 표 Fable 5.2·별칭 · 미인식 모델 창 200K 기본값 주입 · `setPermissionMode` 응답 폐기 · smoke-effort-sdk 교체(보호 시험 4 + `ALLOWED.n` 등록) · TRD Node 하한 표기.
- **비범위**: D-007 ①②③ · D-008 · `0.3.340`(`next`) · 실제 Anthropic API 호출(모델 가용성·권한) · OpenCode 하네스.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| D-008 자동 요약 창 | **예 — 사용자가 체감하는 요약 시점(제품 동작)** | 지금 사용자 결정(OPEN) — 최종 보고와 INDEX 후보에 올림 |
| D-007 ② `[1m]` 규칙 정리 | 아니오 — 창은 1M 그대로(실측), 효과 없는 접미사만 남음 | 후속 |
| D-007 ① smoke-background | 아니오 — 0.3.296에서도 실패 | 후속 |
| D-007 ③ spec 미러 | 아니오 | 후속 |

## 7. Requirements / Acceptance — `R ↔ AT`

AC 총수 = 3(AC1 ~ AC3). SD-01은 같은 표에 둔 ST pair다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given `app/package.json`·`package-lock.json`·설치본. Then (a) SDK 선언이 `^\d+\.\d+\.\d+$`이고 ≥0.3.337 (b) 잠금 루트 선언·`node_modules/<SDK>`·플랫폼 바이너리(`-win32-x64` 포함) 선언과 항목이 모두 같은 판 (c) 설치된 SDK가 그 판 (d) `claudeCodeVersion` ≥2.1.337이고 `resolveClaudeExecutableIdentity()`가 고른 CLI의 `--version`이 그 값 | `tests/claude-sdk-version.cli.integration.test.ts` → `app/scripts/e2e/claude-sdk-version.cli.integration.test.ts` | `npm ci` → `resolveClaudeExecutableIdentity`(`executable.ts`) → `claudeExecutableOption` → CLI spawn |
| R-02 | AT-02 / AC2 | Given 루프백 흉내 API, When 번들 CLI로 모델마다 한 턴. Then (a) `claude-fable-5-2` 무지정 effort = `medium` = `defaultEffortForModel` (b) 표 모든 행에서 CLI 요청 effort = 행 값 = `defaultEffortForModel` (c) `CLAUDE_ALIAS_VERSION.fable` = 5.2, 별칭 4개마다 CLI가 해석한 모델의 계열·버전 = 표 값, 요청 effort = `defaultEffortForModel(별칭)` (d) Haiku 4.5 + 명시 `high` → effort 미전송, Haiku 5.5 + `low` → `low` | `tests/claude-model-defaults.cli.integration.test.ts` → `app/scripts/e2e/claude-model-defaults.cli.integration.test.ts` | 모델 선택 → `chatReducer.ts:2036`·`ExecutionSettingsPicker.tsx:65·139`·`Controls.tsx:81` → 칩 → `chat:send` effort → 어댑터 → CLI 요청 |
| R-03 | AT-03 / AC3 | Given `SessionRuntime(new ClaudeAdapter())` 한 턴, telemetry `usage.contextWindow`. Then (a) `qwen3.8-27b`, 사용자 값 없음 → 200,000 (b) 턴 env `CLAUDE_CODE_MAX_CONTEXT_TOKENS=500000` → 500,000 (c) 프로젝트 `.claude/settings.json` env 500000 → 500,000 (d) `qwen3.8-27b[1m]` → 1,000,000 · 보낸 모델 `qwen3.8-27b` · 베타 `context-1m-2025-08-07` (e) `claude-opus-5-5` → 1,000,000 | `tests/claude-context-window.cli.integration.test.ts` → `app/scripts/e2e/claude-context-window.cli.integration.test.ts` | `SessionRuntime.send` → `ClaudeAdapter.sendMessage` → `adaptExecutionConfig`(`adapt.ts`) → SDK `query({ env })` → CLI → `modelUsage.contextWindow` → `map.ts:935-936` telemetry → 사용량 도넛 |
| SD-01 | ST-01 / — | Given 한 CLI 채널, When 턴1(high) → `setPermissionMode('plan')` → 턴2(low) → `setPermissionMode('default')` → 턴3(low). Then 두 전환이 `undefined`로 끝남 · 보고 모드에 `plan`이 있고 마지막은 `default`(plan이 앞) · 턴별 요청 effort `[high, low, low]` · spawn 1회 · 채널 유지 | `tests/claude-live-channel.cli.integration.test.ts` → `app/scripts/e2e/claude-live-channel.cli.integration.test.ts` | `SessionRuntime.setPermissionMode`(`session-runtime.ts:1037-1040`) → `adapter.ts:1191` → SDK → CLI `system/status` → `onPermissionModeChanged`(`adapter.ts:1019-1031`) |

### AC 검증 주의사항

- 기존 테스트 재사용: 없음 — 보호 시험 4건 모두 새로 썼다. TO-BE와 충돌하는 기존 UT 10건은 §11 표대로 구현자가 정정한다.
- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 사본 위치(`app/scripts/e2e/`)에 복사 → AS-IS(SDK 0.3.296)에서 `node node_modules/vitest/vitest.mjs run scripts/e2e/claude-*.cli.integration.test.ts` → **Test Files 4 failed (4) · Tests 6 failed | 3 passed (9)** → 사본 삭제(설계 커밋에 사본 없음).
  - red 6: AC1 ×2(`pinned 0.3.296` · `2.1.296`) · AC2 ×2(`CLI 2.1.296` 하한 · `{ major: 5, minor: 1 }` ≠ `{ major: 5, minor: 2 }`) · AC3 (a)(b)(`CLI 2.1.296` 하한) · SD-01(`CLI 2.1.296` 하한).
  - green 3 = 회귀 잠금: AC2 (d) Haiku · AC3 (d)(e) · AC3 (c) 프로젝트 설정 우선. TO-BE 시운전(0.3.337 + §11)에서는 9/9 green이었다.
- 하한 단언(≥0.3.337 · ≥2.1.337)은 의도다 — 다음 SDK 갱신이 보호 시험을 지우지 않고 통과하게 한다. 정확히 0.3.337인지는 verify가 `app/package.json` diff로 본다. CLI 기본값의 정확한 값은 AT-02(표 전체 = CLI)가 잡는다.
- 사람 실기 항목: 없음. 모델 요청은 루프백 흉내 API로만 보낸다.
- N회/총량 기준: AT-02 CLI spawn 19회 = 표 12행 + Fable 5.2 확인 1 + 별칭 4 + Haiku 2.
- 순서 기준: SD-01의 plan → default 순서는 `onPermissionModeChanged` 보고 배열의 `indexOf('plan') < lastIndexOf('default')`로 관측한다. 턴별 effort 귀속은 요청의 마지막 user 메시지 표지(`turn-0342-N`)로 한다 — CLI 2.1.337은 그 뒤에 system 메시지를 덧붙인다.
- 실행 조건: 실행 시 spawn 권한 플래그는 넘기지 않는다 — root 컨테이너의 CLI가 그 플래그를 거부한다(spawn 경로는 기존 `claude-input.cli.integration.test.ts` 몫).

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 상속할 V 없음. 0245·0246·0258은 종료된 handoff이고 이번 계약(SDK 0.3.337의 표·창·라이브 위임)은 새 노드다.
- 기준 V 상속 근거: 없음.
- `SUPERSEDED`로 분해한 pair의 AC·시험 이관: 해당 없음. smoke 대조 이관은 D-006(시험 파일 → 보호 시험).
- AR 노드 없음 — 경계·배선·저장소 변화가 없다(어댑터 안 env 조립과 위임 시그니처만 바뀐다).

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 · D-001 | NEW | — |
| R-02 | R | §7 AC2 · D-002·D-003 | NEW | — |
| R-03 | R | §7 AC3 · D-004 | NEW | — |
| SD-01 | SD | §5 상태표 · D-005 | NEW | — |
| MD-01 | MD | §10-A effort 표·별칭(`model-effort.ts`) | NEW | — |
| MD-02 | MD | §10-B 창 기본값 주입(`adapt.ts`·`context-policy.ts`) | NEW | — |
| MD-03 | MD | §10-C 라이브 권한 모드 위임(`adapter.ts:1191`) | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | `package.json`·잠금 → 설치본 → `resolveClaudeExecutableIdentity` → CLI `--version` | `tests/claude-sdk-version.cli.integration.test.ts` | — | T1 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 표 → `defaultEffortForModel` → 칩·요청 effort → CLI 요청 | `tests/claude-model-defaults.cli.integration.test.ts` | C1 · M1·M2 | T1 |
| VP-03 | R-03 ↔ AT-03 | REQUIRED | `SessionRuntime.send` → `adaptExecutionConfig` → SDK env → CLI → telemetry `contextWindow` | `tests/claude-context-window.cli.integration.test.ts` | C2 · M5·M6·M7 | T2 |
| VP-04 | SD-01 ↔ ST-01 | REQUIRED | `SessionRuntime.setPermissionMode` → `adapter.ts:1191` → SDK → CLI status → `onPermissionModeChanged` | `tests/claude-live-channel.cli.integration.test.ts` | C3 · M3·M4 | T3 |
| VP-05 | MD-01 ↔ UT | REQUIRED | `defaultEffortForModel` 규칙 칸 | 구현자 — `model-effort.test.ts`(§10-A 입력) | C1 · M1·M2 | T1 |
| VP-06 | MD-02 ↔ UT | REQUIRED | `adaptExecutionConfig` 규칙 칸 | 구현자 — `adapt.test.ts` · `context-policy.test.ts` · `adapter.context-policy.test.ts` · `adapter.executable-option.test.ts`(§10-B 입력) | C2 · M5·M6·M7 | T2 |
| VP-07 | MD-03 ↔ UT | REQUIRED | live control 위임 규칙 칸 | 구현자 — `adapter.live-control.test.ts`(§10-C 입력) | C3 · M3·M4 | T3 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| SDK 고정 `0.3.296` | `app/package.json:35` |
| npm dist-tags `latest: 0.3.337` · `next: 0.3.340`. 게시 0.3.337 `2026-12-04T17:11Z` · 0.3.340 `2026-12-08T20:09Z` | `npm view @anthropic-ai/claude-agent-sdk dist-tags` · `time` |
| 0.3.337: `claudeCodeVersion` 2.1.337 · engines node `>=18.14.0`(0.3.296 `>=18.0.0`) · peerDependencies 동일(`@anthropic-ai/sdk >=0.93.0` · `@modelcontextprotocol/sdk ^1.29.0` · `zod ^4.0.0`) · 플랫폼 바이너리 8종 동일 | 두 판 패키지 `package.json` |
| `Query.setPermissionMode` 반환: 0.3.296 `Promise<void>`(`sdk.d.ts:2886`) → 0.3.337 `Promise<SDKControlSetPermissionModeResponse \| undefined>`(`sdk.d.ts:3279`). 응답 `{ mode?: PermissionMode }`(`:5876-5881`) — "Rejects where the mode is refused" | SDK 타입·주석 |
| SDK만 0.3.337로 바꾸면 typecheck 1건: `adapter.ts(1191,36) TS2322 'Promise<SDKControlSetPermissionModeResponse \| undefined>' is not assignable to type 'Promise<void>'` | 시운전 `npm run typecheck` |
| 포트 계약 `setPermissionMode(mode): Promise<void>` | `app/src/node/adapters/common/types.ts:54` |
| 실효 모드 관측: 주 세션 `system/init`·`system/status`의 `permissionMode` → `onPermissionModeChanged` | `app/src/agent/adapters/claude/adapter.ts:1019-1031` · `adapters/common/turn.ts:229-231`(0249 ΔV3) |
| `pushTurn`의 모드 적용은 이미 `await`하고 값을 버린다 | `adapter.ts:1168-1170` |
| CLI 2.1.321 "Added Claude Fable 5.2 (`claude-fable-5-2`), now the default Fable model — 1M context" | CLI CHANGELOG `2.1.321` |
| CLI 2.1.323 "Changed the context window assumed for a model ID that Claude Code doesn't recognize from 200K to 1M; … or `CLAUDE_CODE_DISABLE_1M_CONTEXT=1` to keep 200K" | CLI CHANGELOG `2.1.323` |
| CLI 2.1.325 "Changed `CLAUDE_CODE_MAX_CONTEXT_TOKENS` to also set the context window of unrecognized model IDs that start with `claude-`" | CLI CHANGELOG `2.1.325` |
| CLI 2.1.311 "Changed model names and IDs to drop the `[1m]` suffix … on models where the suffix has no effect" | CLI CHANGELOG `2.1.311` |
| CLI 2.1.334 "Changed auto-compact's per-model auto setting to near 400K on most current 1M models, `-p` and SDK runs too (rolling out …)" | CLI CHANGELOG `2.1.334` |
| 실측(루프백, CLI 2.1.337): `qwen3.8-27b` → 1M · `+DISABLE_1M_CONTEXT=1` → 200K · `+MAX=200000` → 200K · `qwen3.8-27b[1m]` → 1M(`+MAX=200000`에도 1M) · `claude-opus-5-5` + `MAX=200000` → 1M | 설계 턴 probe |
| 실측: `claude-opus-4-7[1m]` 2.1.296 → 보낸 모델 `claude-opus-4-7` + 베타 `context-1m-2025-08-07` · 2.1.337 → 베타 없음(창 1M) · `gw-opus-4.7[1m]` 2.1.337 → 베타 있음 | 설계 턴 probe |
| env 우선순위(실측): subprocess env < 프로젝트·로컬 `.claude/settings.json` env < `--settings` env | 설계 턴 probe · AT-03 (c) |
| `adaptExecutionConfig`: hasEnv면 `CLAUDE_DEFAULT_ENV + env`를 subprocess env로, 임시 루트가 있으면 `options.env ?? process.env`에 임시 루트를 쓰고 settings flag env에도 쓴다 | `adapt.ts:116-154` |
| 두 실행 경로 모두 임시 루트를 넘긴다 | `adapter.ts:447`(단발) · `adapter.ts:706-718`(대화) |
| `classifyContextModel`의 custom `contextWindow`는 읽는 곳이 없다 — 호출 1곳 `modelForCli`가 `kind !== 'claude'`면 바로 돌아간다 | `context-policy.ts:92-100` · `rg -n classifyContextModel app/src -g '!*.test.*'` 2건 |
| 복구 입력 한도는 별개 규칙: `[1m]`·`-1m`이면 1M, 아니면 200K | `app/src/agent/app/harnesses/claude/module.ts:34-35` |
| smoke-effort-sdk.mjs: 2.1.296에서 B(TypeError — 옛 경로의 `parseClaudeModelName`)·C(`setModel` 곁 요청 `max_tokens:1`) 실패, 2.1.337에서 E `claude-opus-4-7[1m]` 베타 단언 실패 | 설계 턴 실행 로그 |
| smoke-background-sdk.mjs: `/src/main/infra/background-output.ts` 없음 → vite `ERR_LOAD_URL`로 시작 전 종료 | `smoke-background-sdk.mjs:31` · 실행 로그 |
| smoke-context-usage-sdk.mjs(0247): 0.3.337 + 무주입에서 A `CLI context window` 1,000,000 ≠ 200,000 — D-004가 되돌리는 값(이번에 재실행 안 함) | 실행 로그 |
| 시험 루트 `scripts/e2e`는 vitest include이고 등록 표 `ALLOWED.n.e2e`가 필요하다 | `scripts/test-pools.mjs:26-28` · `scripts/ui-thread-rules.mjs:922-931` |
| hostile 시험이 `adapter.context-policy.test.ts`를 대표로 자식 vitest에서 돌린다 | `src/node/infra/test-environment.hostile.test.ts:20` |
| TRD SDK 행 "최소 요구 Node.js 18+" | `docs/TRD.md:110` |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| effort 표·별칭 운반 줄(MD-01) | census A(§10-A) | 33 | 운반 29 · 목록 29 · 제외 0 · 미분류 0 |
| 창 기본값 env 운반 줄(MD-02) | census B(§10-B) | 7 | 운반 3 · 목록 3 · 제외 0 · 미분류 0 |
| 권한 모드 위임 운반 줄(MD-03) | census C(§10-C) | 14 | 운반 7 · 목록 5 · 제외 2 · 미분류 0 |
| SDK 0.3.337로 깨지는 타입 | 설치 후 `npm run typecheck` | 1 | `adapter.ts:1191` |
| SDK 0.3.337로 깨지는 기존 vitest | 0.3.296 · 0.3.337 전체 실행 실패 집합 차집합 | 0 | 두 판 모두 57파일·414건 실패 — 전부 이 컨테이너의 환경 기준선(better-sqlite3 바인딩 등) |
| TO-BE가 깨는 기존 UT | 시운전(§11 코드) 전체 실행 − 0.3.296 실패 집합 | 11 | §11 정정 표 10건 + 그 하류 hostile 시험 1건 |
| 잠금 파일 변경 항목 | `npm install --save-exact --ignore-scripts @anthropic-ai/claude-agent-sdk@0.3.337` diff | 9 | SDK + 플랫폼 8 |
| `smoke-effort-sdk` 현재 참조(handoff 이력 제외) | `rg -n smoke-effort-sdk` | 1 | `model-effort.ts:16` 주석 |
| SDK 판을 적은 현재 문서 | `rg -n "Node.js 18\|claude-agent-sdk" docs/arch docs/TRD.md` | 1 | `TRD.md:110` 하한만 바꾼다(판 숫자는 문서에 없음) |

### 수치 / 전칭 표현 검산

- 재측정 수치: census 3종을 이 턴에 현재 트리에서 다시 돌렸다(§10).
- 내역 합 = 총계: AT-02 spawn 12 + 1 + 4 + 2 = 19. 보호 시험 9건 = AT-01 2 + AT-02 3 + AT-03 3 + ST-01 1. red 6 + green 3 = 9.
- "유일한" 반례 검색: SDK 응답을 받는 자리는 `adapter.ts:1169`·`:1191` 둘이다(census C) — `:1169`는 이미 값을 버린다.
- 문서 앵커 / 기존 테스트 케이스 존재 확인: §11 정정 표의 시험 이름·줄을 시운전 실패 출력과 대조했다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `SD-01`, `MD-01`~`MD-03`
- 현재 책임 소유자: 표·별칭 = renderer shared `model-effort.ts` · env 조립 = `adapt.ts` `adaptExecutionConfig` · 라이브 위임 = `adapter.ts` live 객체 · 판 = `package.json`.
- 현재 entry → flow → consumer: 모델 선택 → `defaultEffortForModel`(Fable 5.1 high · 별칭 fable → 5.1) → 칩 → CLI 요청 effort. `chat:send` → `adaptExecutionConfig`(MAX 미주입 — CLI 2.1.296이 미인식 모델을 200K로 본다) → CLI → telemetry `contextWindow` → 도넛.
- 현재 오류/취소/정리 경로: `live.setPermissionMode`가 SDK `Promise<void>`를 그대로 돌려주고 거부도 그대로 전파한다(`adapter.ts:1191`).
- 문제의 직접 원인: 0.3.337/2.1.337에서 SDK 반환형이 바뀌고(타입), Fable 5.2가 기본 Fable이 되고(표·별칭), 미인식 모델 기본 창이 1M이 된다(창).

```text
package.json 0.3.296 → 번들 CLI 2.1.296
  model-effort.ts (Fable 5.1·5.0 high · fable→5.1) → chatReducer/Picker/Controls → CLI 요청 effort
  adaptExecutionConfig (env: CLAUDE_DEFAULT_ENV + env [+ TMPDIR]) → CLI (미인식 → 200K 기본)
  live.setPermissionMode = (mode) => handle.setPermissionMode(...)  // Promise<void>
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `SD-01`, `MD-01`~`MD-03`
- 변경 후 책임 소유자: 같다. 200K 값과 env 이름의 SSOT는 `context-policy.ts` 상수 둘이다.
- 변경 후 entry → flow → consumer: 표에 Fable 5.2 `medium` · 별칭 fable → 5.2. `adaptExecutionConfig`가 hasEnv 경로의 env와 임시 루트 경로의 상속 env를 `withContextWindowDefault(env, settings?.env)`로 감싸 사용자 값이 없을 때만 `200000`을 더한다.
- 변경 후 오류/취소/정리 경로: `live.setPermissionMode`가 `await` 후 `undefined`로 끝나고 거부는 그대로 전파한다.
- 유지하는 메커니즘: 실효 모드 = `system/status` · settingSources project·local · `CLAUDE_CODE_AUTO_COMPACT_WINDOW` 미주입(0245 D-013 행동). 제거: `smoke-effort-sdk.mjs` → 보호 시험.

```text
package.json 0.3.337 → 번들 CLI 2.1.337
  model-effort.ts (+ Fable 5.2 medium · fable→5.2) → chatReducer/Picker/Controls → CLI 요청 effort
  adaptExecutionConfig (env: withContextWindowDefault(CLAUDE_DEFAULT_ENV + env, settings.env) [+ TMPDIR])
       → CLI (미인식 → MAX 200000 · 사용자 값 → 그 값 · [1m]·인식 1M → 1M)
  live.setPermissionMode = async (mode) => { await handle.setPermissionMode(...) }  // Promise<void>
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 판 0.3.296 | 판 0.3.337 | D-001 | R-01 / VP-01 · `package.json`·잠금 |
| data/control flow | 표 11행 · fable→5.1 | 표 12행 · fable→5.2 | D-002·D-003 | MD-01 / VP-05·VP-02 · `model-effort.ts` |
| state/contract | subprocess env에 MAX 없음 | 사용자 값 없을 때만 MAX 200000 | D-004 | MD-02 / VP-06·VP-03 · `adapt.ts`·`context-policy.ts` |
| error/lifecycle | SDK `Promise<void>` 통과 | 응답 폐기 · 거부 전파 | D-005 | MD-03 / VP-07·VP-04 · `adapter.ts:1191` |
| test seam/관측점 | opt-in smoke(CI 밖) | 보호 시험 4(`scripts/e2e`, CI) | D-006 | 전 pair · `ui-thread-rules.mjs` `ALLOWED.n.e2e` |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `renderer/src/shared/harnesses/claude/model-effort.ts` | 기본 effort 표·별칭 SSOT | 모델 이름 → `EffortLevel` | `chatReducer.ts` · `ExecutionSettingsPicker.tsx` · `Controls.tsx` · AT-02 |
| `agent/adapters/claude/context-policy.ts` | 창 정책 상수 SSOT(`CUSTOM_MODEL_CONTEXT_WINDOW` · `MAX_CONTEXT_TOKENS_ENV`) | — | `adapt.ts` · `classifyContextModel` |
| `agent/adapters/claude/adapt.ts` | SDK `Options`의 env·settings 조립 | settings·env·임시 루트 → `Pick<Options,'settings'\|'settingSources'\|'env'>` | `adapter.ts:447`·`:706` |
| `agent/adapters/claude/adapter.ts` live 객체 | SDK Query control 위임 | 정규화 모드 → SDK 모드 · `Promise<void>` | `SessionRuntime` · 승인 조정자 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-05·VP-02 | `CLAUDE_MODEL_DEFAULT_EFFORT` · `CLAUDE_ALIAS_VERSION` · `defaultEffortForModel` | `model-effort.ts` | 창 | 모델 선택·칩 렌더 — 자리 29(§10-A) | census A → 33줄 · 운반 29 · 제외 0 | C1 · M1·M2 | §10-A | 칩·요청 effort가 CLI 기본값과 갈라짐 |
| MD-02 / VP-06·VP-03 | subprocess env `CLAUDE_CODE_MAX_CONTEXT_TOKENS` 기본값 `'200000'` | `context-policy.ts` 상수 | 에이전트 호스트 어댑터 | spawn마다 env 조립 — AS-IS 자리 3(§10-B) | census B → 7줄 · 운반 3 · 제외 0 | C2 · M5·M6·M7 | §10-B | 미인식 모델 창 1M · 사용자 값 덮어씀 · 같은 이름 중복 |
| MD-03 / VP-07·VP-04 | `LiveChannel.setPermissionMode(): Promise<void>` · 거부 전파 | `node/adapters/common/types.ts:54` | 어댑터 위임 | 라이브 전환 — 자리 5(§10-C) | census C → 14줄 · 운반 7 · 제외 2 | C3 · M3·M4 | §10-C | typecheck 실패 · 거부 삼킴 · 응답 누출 |

### 10-A. MD-01 — effort 표·별칭

```bash
M=app/src/renderer/src/shared/harnesses/claude/model-effort.ts
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n \"CLAUDE_MODEL_DEFAULT_EFFORT|CLAUDE_ALIAS_VERSION|CLAUDE_UNLISTED_EFFORT|CUSTOM_MODEL_EFFORT|defaultEffortForModel|family: '(fable|opus|sonnet|haiku)'|(fable|opus|sonnet|haiku): \\{ major\" app/src -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites $M:17-28,$M:32,$M:35-38,$M:41-42,$M:49,$M:51,$M:53-54,$M:56,$M:59,app/src/renderer/src/features/chat/reducer/chatReducer.ts:2036,app/src/renderer/src/features/chat/components/ExecutionSettingsPicker.tsx:65,app/src/renderer/src/features/chat/components/ExecutionSettingsPicker.tsx:139,app/src/renderer/src/features/chat/harnesses/claude/composer/Controls.tsx:81
# AS-IS 결과: 검색 33줄 · 운반 후보 29 · 목록 29 · 제외 0 · 미분류 0 (exit 0)
```

- 술어 = 불변식의 주어(표·별칭·폴백·조회 함수와 그 행), 범위 = `app/src` 전체(소비 3파일 포함).
- 비운반 4: `model-effort.ts:44`(선언) · import 3(`chatReducer.ts:11` · `ExecutionSettingsPicker.tsx:9` · `Controls.tsx:10`).
- TO-BE 좌표(시운전): `model-effort.ts:18-30,34,37-40,43-44,51,53,55-56,58,61` + 소비 4줄(불변). verify는 head에서 같은 명령으로 다시 센다.
- 핵심 C1 = `model-effort.ts` 전체(`1-61`) — 표·별칭·폴백 상수·조회 함수가 모두 관측 effort를 정한다. 소비 3줄은 값을 바꾸지 않고 넘기는 배선이라 비핵심이다.
- 등록 변이: M1(Fable 5.2 `medium`→`high` — 이웃 행·폴백과 같은 값) · M2(별칭 fable 5.2→5.1).

| 규칙 칸 | UT 입력 | 기대 |
|---|---|---|
| Fable 5.2 행 = `medium` | `claude-fable-5-2` · `claude-fable-5-2[1m]` | `medium` |
| 별칭 fable = 5.2 | `fable` | `medium` — 기존 `'fable' defaults to high` 단언(`model-effort.test.ts:46-58` 목록)을 medium 목록으로 옮긴다 |
| Fable 5.1 행 유지 | `claude-fable-5-1`(기존) | `high` |
| 표 밖 Claude·커스텀 폴백 | 기존 입력(`claude-mythos-5-1` · `gpt-oss-120b` · `null` …) | `high` |

### 10-B. MD-02 — 미인식 모델 창 기본값

```bash
A=app/src/agent/adapters/claude/adapt.ts
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n 'MAX_CONTEXT_TOKENS|CUSTOM_MODEL_CONTEXT_WINDOW|withContextWindowDefault|withHostTemporaryRoot|adaptEnv' app/src/agent/adapters/claude -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites $A:133,$A:145,$A:148
# AS-IS 결과: 검색 7줄 · 운반 후보 3 · 목록 3 · 제외 0 · 미분류 0 (exit 0)
```

- 술어 = 창 기본값 env·그 상수·env 조립 함수, 범위 = Claude 어댑터 디렉터리 전체.
- 비운반 4: `adapt.ts:111`·`:156`(선언) · `adapter.ts:437`·`:705`(주석).
- TO-BE 좌표(시운전): 자리 `adapt.ts:134,136,149,150,155,170,172` · `context-policy.ts:23,24`. 제외 `context-policy.ts:40`(custom 분류 `contextWindow` — 읽는 곳 없음, §8). verify는 `--excluded app/src/agent/adapters/claude/context-policy.ts:40`을 붙여 다시 센다.
- 핵심 C2 = `adapt.ts` 전체(`1-387`) — 변이는 `coreSite ∩ 변경 줄`에만 심긴다. 등록 변이: M5(값 200000→1000000) · M6(env 이름 → 형제 `CLAUDE_CODE_AUTO_COMPACT_WINDOW`) · M7(대소문자 무관 판정 → 정확 일치).
- UT 단언은 상수 import가 아니라 리터럴 `'CLAUDE_CODE_MAX_CONTEXT_TOKENS'`·`'200000'`으로 쓴다 — import하면 M5·M6가 시험 쪽 기대값도 같이 바꿔 살아남는다.

| # | 규칙 칸(분기) | UT 입력(`adaptExecutionConfig`, 임시 루트 `'C:/Temp/orcinus-orca'`) | 기대 |
|---|---|---|---|
| 1 | 조립 env에 키 없음 · settings env에 키 없음 → 주입 | env `{ OTHER: 'x' }` | env에 키 `'200000'` · `OTHER` 유지 · settings flag env(`JSON.parse(out.settings).env`)에 키 없음 |
| 2 | 조립 env에 키 있음 → 불변 | env 키 `'500000'` | env 키 `'500000'` · 다른 키 추가 없음(`toEqual` 전체) |
| 3 | 대소문자 다른 사용자 키 → 사용자 값 | env `{ claude_code_max_context_tokens: '500000' }` | 그 키 하나만 · 대문자 키 없음 |
| 4 | settings env에 키 있음 → 주입 안 함 | settings `{ env: { CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000' } }` + env(키 없음) | env에 키 없음 · flag env `'500000'` |
| 5 | settings env는 객체지만 키 없음 → 주입 | settings `{ env: { OTHER: 'y' } }` + env(키 없음) | env 키 `'200000'` |
| 6a | 조립 env 없음 + 임시 루트 · 상속 env에 키 없음 → 주입 | env `undefined` | env 키 `'200000'` · `CLAUDE_CODE_TMPDIR` = 임시 루트 |
| 6b | 조립 env 없음 · 상속 env에 키 있음 → 상속값 | `vi.stubEnv('CLAUDE_CODE_MAX_CONTEXT_TOKENS', '300000')` | env 키 `'300000'` |
| 6c | 조립 env 없음 · settings env에 키 → 주입 안 함 | settings env 키 `'500000'` | env에 키 없음(테스트 호스트가 `CLAUDE_*`를 지운다) |
| 7 | 임시 루트도 env도 없음 → env 생략(선언 경계 1) | `adaptExecutionConfig()` | 결과에 `env` 속성 없음 |

### 10-C. MD-03 — 라이브 권한 모드 위임

```bash
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n 'setPermissionMode' app/src/agent app/src/node/adapters/common -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites app/src/agent/features/sessions/session-runtime.ts:1040,app/src/agent/features/approvals/coordinator.ts:126,app/src/agent/adapters/claude/sdk.ts:61,app/src/agent/adapters/claude/adapter.ts:1169,app/src/agent/adapters/claude/adapter.ts:1191 \
  --excluded app/src/agent/adapters/opencode/v1/channel.ts:710,app/src/agent/adapters/claude/mock.ts:64
# AS-IS 결과: 검색 14줄 · 운반 후보 7 · 목록 5 · 제외 2 · 미분류 0 (exit 0)
```

- 술어 = 라이브 권한 모드 메서드, 범위 = 에이전트 호스트 + 공용 어댑터 계약.
- 제외 2: `opencode/v1/channel.ts:710`(OpenCode 하네스 — Claude SDK 응답 없음) · `claude/mock.ts:64`(DEV mock — SDK 없음). 비운반 7: 타입 2(`types.ts:54` · `sdk.ts:26`) · 선언 1(`session-runtime.ts:1037`) · 주석 4(`adapter.ts:282`·`:797` · `descriptor.ts:37` · `streaming-input.ts:3`).
- 자리 중 바뀌는 곳은 `adapter.ts:1191`(TO-BE `1191-1193`) 하나다. `:1169`는 이미 `await` 후 값을 버리고, `sdk.ts:61`은 SDK 타입을 그대로 넘기는 지연 래퍼다.
- 핵심 C3 = `adapter.ts:1150-1200`(live 객체). 등록 변이: M3(`await` → `void` — 거부 삼킴) · M4(`await` → `return` — 응답 누출).

| 규칙 칸 | UT 입력(`adapter.live-control.test.ts` 기존 하네스) | 기대 |
|---|---|---|
| 응답 폐기 | `control.setPermissionMode.mockResolvedValueOnce({ mode: 'plan' })` → `live.setPermissionMode('plan')` | `undefined`로 끝남 |
| 거부 전파 | `mockRejectedValueOnce(refused)` → `live.setPermissionMode('bypass')` | 같은 `refused`로 reject |
| 이름 변환(기존 `:67`) | 6모드 | `[['default'],['acceptEdits'],['plan'],['dontAsk'],['bypassPermissions'],['auto']]` 유지 |

- mock 타입: `control.setPermissionMode`를 SDK 반환형(`Promise<{ mode?: … } \| undefined>`)으로 다시 선언해야 `mockResolvedValueOnce({ mode: 'plan' })`가 `typecheck:test`를 지난다.

### 경계·의미

- **선언 경계**:
  1. 임시 루트 없는 직접 호출(`adaptExecutionConfig(settings)`)은 env를 생략하고 SDK의 process env 상속에 맡긴다 — 주입하지 않는다. 프로덕션 두 경로는 늘 임시 루트를 넘긴다(`adapter.ts:447`·`:717`). UT 7이 잠근다.
  2. `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1`(CLI 기본 꺼짐)일 때 게이트웨이 `/v1/models`의 `max_input_tokens`와 주입값의 우선순위는 재지 않았다 — 그 경우 창은 CLI가 정한다.
  3. 사용자 키가 있으면 값과 무관하게(빈 문자열 포함) 사용자가 정한 것으로 본다. 그 값의 CLI 해석은 재지 않았다.
  4. 사용자 전역 `~/.claude/settings.json` env는 대상이 아니다 — settingSources가 project·local이다(0117, `adapt.ts:103-105`).
- 열린 입력 집합 판정: 해당 없음.
- 같은 규칙이 여러 레이어에 있으면 SSOT: 200K는 `context-policy.ts` 상수 하나이고 `classifyContextModel` custom 분기도 같은 상수를 쓴다. 복구 입력 한도(`module.ts:34-35`)는 인식 모델까지 포함한 안전 한도라 다른 규칙이다 — 합치지 않는다.
- 선택적 필드의 의미: `settings.env` 미지정·비객체 → 사용자 값 없음(`isRecord`). SDK `Options.env`는 교체(overlay 아님)라 조립 env가 없을 때는 상속 env 사본에 더한다. 주입값은 문자열 `'200000'`이다.
- 시간·부하에 기대는 시험: 없음 — 보호 시험의 대기 상한은 `scaleMs(45_000)`이고 판정은 이벤트로 한다.
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/package.json` · `app/package-lock.json` | 판 | `"@anthropic-ai/claude-agent-sdk": "0.3.337"` — `npm install --save-exact --ignore-scripts @anthropic-ai/claude-agent-sdk@0.3.337`(잠금 변경 9항목) | AT-01 |
| `app/src/renderer/src/shared/harnesses/claude/model-effort.ts` | 표·별칭 | 머리 주석 `Claude Code 2.1.337 defaults. scripts/e2e/claude-model-defaults.cli.integration.test.ts checks these against the bundled CLI.` · 첫 행 `{ family: 'fable', major: 5, minor: 2, effort: 'medium' }` · `fable: { major: 5, minor: 2 }` | UT §10-A · AT-02 |
| `app/src/agent/adapters/claude/context-policy.ts` | 상수 SSOT | `THIRD_PARTY_FLAGS` 뒤에 `CUSTOM_MODEL_CONTEXT_WINDOW = 200_000` · `MAX_CONTEXT_TOKENS_ENV = 'CLAUDE_CODE_MAX_CONTEXT_TOKENS'`(주석: CLI 2.1.323 기본값 1M · 0342 D-004) · custom 분기 `has1mSuffix ? 1_000_000 : CUSTOM_MODEL_CONTEXT_WINDOW` | UT §10-B · M5·M6 |
| `app/src/agent/adapters/claude/adapt.ts` | env 조립 | 아래 코드 — hasEnv 경로와 임시 루트 상속 경로를 `withContextWindowDefault`로 감싼다. settings flag env는 건드리지 않는다 | UT §10-B · AT-03 |
| `app/src/agent/adapters/claude/adapter.ts:1191` | 라이브 위임 | `setPermissionMode: async (mode) => { await handle.setPermissionMode(toClaudePermissionMode(mode)) },` | UT §10-C · ST-01 |
| `app/scripts/e2e/claude-{sdk-version,model-defaults,context-window,live-channel}.cli.integration.test.ts` | 보호 시험 사본 | 원본 그대로 복사 | 게이트가 대조 |
| `app/scripts/ui-thread-rules.mjs` `ALLOWED.n.e2e` | 시험 경계 등록 | 위 4파일 `{ file, reason }` — reason 예: `실제 번들 Claude CLI 통합 — <대상>(0342 AT-0N)` | `check-ui-thread.mjs`(설계 턴 임시 등록으로 OK 확인) |
| `app/scripts/smoke-effort-sdk.mjs` | — | 삭제(D-006) | — |
| `docs/TRD.md:110` | 문서 | "최소 요구 Node.js 18+" → "18.14+"(SDK engines) | — |

```ts
// adapt.ts — import 추가
import { CUSTOM_MODEL_CONTEXT_WINDOW, MAX_CONTEXT_TOKENS_ENV } from './context-policy'

// adaptExecutionConfig — hasEnv 경로(:133-137)
...adaptEnv(
  hasEnv
    ? withContextWindowDefault(
        { ...(typeof settingsPowerShell === 'string' ? {} : CLAUDE_DEFAULT_ENV), ...env },
        settings?.env
      )
    : undefined
)
// 임시 루트 경로(:145)
env: withHostTemporaryRoot(
  options.env ?? withContextWindowDefault(process.env, settings?.env),
  temporaryFilesRoot
),

// withHostTemporaryRoot 바로 앞
// 사용자 값이 env·settings env 어디에도(대소문자 무관) 없을 때만 미인식 모델 창을 고정한다.
// settings env 가 아니라 subprocess env 에 넣는다 — CLI 는 settings env 를 나중에 적용해 사용자 값이 이긴다.
function withContextWindowDefault<T>(
  env: Record<string, T>,
  settingsEnv: unknown
): Record<string, T | string> {
  const named = (record: object): boolean =>
    Object.keys(record).some((key) => key.toUpperCase() === MAX_CONTEXT_TOKENS_ENV)
  if (named(env) || (isRecord(settingsEnv) && named(settingsEnv))) return env
  return { [MAX_CONTEXT_TOKENS_ENV]: String(CUSTOM_MODEL_CONTEXT_WINDOW), ...env }
}
```

### 기존 UT 정정(시운전 실패 10건 — 이름은 실패 출력 그대로)

| 시험 | 정정 |
|---|---|
| `adapt.test.ts:209` `overrides explicit temp aliases while preserving the supplied env and PowerShell precedence` | 기대 env에 `CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000'` |
| `adapt.test.ts:261` `호출자가 settings와 env를 함께 주어도 기본값이 명시 settings env와 충돌하지 않는다` | 같음(settings env에 키 없음) |
| `adapt.test.ts:271` `조립된 env의 명시값 %s를 유지하고 settings에 되넣지 않는다` ×3(`undefined`·`0`·`1`) | 같음 |
| `adapter.context-policy.test.ts:73` `normalizes the spawn model without changing env, settings or the request identity` | spawn env 기대에 키 추가 — 요청 객체의 env 원본은 그대로임을 계속 본다 |
| `adapter.context-policy.test.ts:160` `preserves default-model delegation and injects no compact/window override` | MAX 부재 단언 → `'200000'` 존재(D-004). `CLAUDE_CODE_AUTO_COMPACT_WINDOW` 부재 단언은 유지(0245 D-013). 시험 이름도 내용에 맞게 바꾼다 |
| `adapter.executable-option.test.ts:239` `complete/send가 공통 settings/env/source와 대화 전용 스타일·도구 정책을 보존한다: %j` ×2 | complete·send 두 경로의 env 기대에 키 추가 |
| `model-effort.test.ts` `fable defaults to high` | `fable`을 medium 목록으로(§10-A) |

- 하류: `test-environment.hostile.test.ts`가 `adapter.context-policy.test.ts`를 대표로 자식 vitest에서 돌린다(`:20`) — 위 정정 전에는 함께 red다. 게이트 pair 밖이므로 CI(`vitest run`)로 확인한다.

### 테스트 가능성

- 별도 순수 파일: 필요 없음 — `adaptExecutionConfig`·`defaultEffortForModel`은 이미 순수 함수이고 live 위임은 기존 SDK mock 하네스(`adapter.live-control.test.ts`)로 본다.
- 기존 메커니즘 재사용 시 형상/시점 적합성: 주입은 `withHostTemporaryRoot`와 같은 "사본에 한 키를 더하는" 형상이고 같은 시점(spawn 옵션 조립)에 일어난다. 대소문자 처리도 같은 규칙(`toUpperCase`)이다.
- 순서를 관측할 지점: ST-01의 `onPermissionModeChanged` 배열 · 요청의 마지막 user 메시지 표지.

## 12. End-to-end 영향

### producer → consumer

```text
CLI result.modelUsage[model].contextWindow → map.ts:935-936 telemetry.contextWindow
  → 데이터 호스트 UsageTracker(tracker.ts:67-93) → DB turn_usage.context_window → 사용량 도넛 분모
```

- producer 기준: 창 값은 CLI가 정한다. Orcinus orca는 env로 CLI의 미인식 모델 기본값만 정한다.
- consumer 파생 규칙: 도넛은 telemetry 값을 그대로 분모로 쓴다 — 바뀌지 않는다.
- 파생 합성값이 정본을 우회하지 않는가: 우회 없음 — Orca 분류(`classifyContextModel`)의 custom 창은 표시·전송에 쓰이지 않는다(§8).

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| 사용량 도넛 분모(미인식 모델) | 무주입 2.1.337이면 1M → 주입 뒤 200K(2.1.296과 같음) | AC3 (a) |
| 0247 smoke-context-usage A(`CLI context window` 200K 기대) | 무주입 0.3.337에서 1M으로 실패 → 주입 뒤 기대값과 같은 200K(재실행은 안 함) | AC3 (a) |
| `modelForCli` `[1m]` 규칙(`context-policy.ts:86-115`) | 영향 없음 — 주입 env는 `CLAUDE_CODE_DISABLE_1M_CONTEXT`가 아니다(`:98`) | AC3 (d)(e) |
| 복구 입력 한도 `recoveryContextWindow` | 영향 없음 — 별개 규칙 | — |
| effort 칩 기본값·모델 전환 재설정(0246 D-006) | Fable 5.2·`fable` 선택 시 `medium` | AC2 |
| 권한 모드 호출자(`session-runtime.ts:1040` · `coordinator.ts:126`) | 영향 없음 — `Promise<void>`·reject 그대로 | SD-01 |
| hostile 시험 대표 `adapter.context-policy.test.ts` | UT 정정 전 red | §11 정정 표 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 주입은 spawn 옵션 조립 때 한 번 — 대화 채널 spawn(`adapter.ts:706`)과 단발 completion(`adapter.ts:447`)이 같은 함수를 지난다.
- 취소/중단: 변화 없음.
- 종료/quit/crash/renderer-gone: 변화 없음 — 상태를 새로 두지 않는다.
- retry/timeout/partial failure: 권한 모드 거부는 지금처럼 호출자에게 reject — `SessionRuntime.setPermissionMode`(`session-runtime.ts:1037-1040`)와 승인 조정자(`coordinator.ts:126`)가 받는다.
- cleanup/rollback: 해당 없음.
- **다중 저장소 쓰기**: 산출 문서 둘 — 이 `plan.md`와 `INDEX.md` 행을 같은 설계 커밋에 쓴다. 앱 코드는 저장소를 쓰지 않는다.

## 14. 성능 / 상한 / 최적화

- 새 출력의 `원천 상한 × 배치 상한`: env 키 1개(문자열 6자) × spawn 1회.
- 새 요청 수: 0 — 모델 요청은 그대로다.
- 구조적 목표: 해당 없음.
- 캐시/snapshot/호출 축소: 해당 없음.
- CI 시간: 보호 시험이 실제 번들 CLI를 이 PC 기준 ≈15.8초(AT-02 9.7 + AT-03 3.3 + ST-01 1.9 + AT-01 0.9) 띄운다 — io 풀에서 다른 시험과 병렬.

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

- 해당 없음 — 외부·배포가 구현할 port·schema가 없다. SDK는 소비만 한다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 0245 D-005 "200k 기본 정책은 Claude가 아닌 모델" | 0245 plan | D-004 · §11 `adapt.ts` | 유지 — CLI 2.1.323 기본값 변화를 주입으로 상쇄 |
| 0245 D-006 "CLI 2.1.267과 같은 분류" | 0245 plan | D-004 | 유지 — 4분류 그대로, 미인식 = 200K(2.1.267 값) |
| 0245 D-013 "AUTO_COMPACT_WINDOW 미주입 — 미확인 모델은 CLI가 200k로 요약, 1M 모델은 1M 전체" | 0245 plan | D-004 · M6 · D-008 | 행동 유지(M6가 형제 env 주입을 막는다). 이유절 ①은 D-004가 다시 참으로 만든다. 이유절 ②는 CLI 2.1.334로 어긋남 → **D-008 OPEN** |
| 0245 시험 `adapter.context-policy.test.ts:160`의 MAX 부재 단언 | 시험 | §11 정정 표 | 변경 — 사용자 결정 D-004 |
| 0246 D-001 · 0258 D-001 "npm `latest` exact pin" | 각 plan | D-001 | 유지 — 규칙 승계 |
| 0246 D-002 "Claude Code 내장값" | 0246 plan | D-002 | 유지 |
| 0246 D-005 "별칭 = 번들 CLI 해석 버전" | 0246 plan | D-003 | 유지 — 값만 Fable 5.1 → 5.2 |
| 0258 D-003 "Haiku 4.5 표 밖, CLI effort 미전송" | 0258 plan | AT-02 (d) | 유지 — 회귀 잠금 |
| 0249 ΔV3 "정착 모드 = SDK가 보고한 status" | `turn.ts:229-231` | D-005 | 유지 — 응답 대신 status가 단일 출처 |
| 0151 AC10 interrupt 영수증 전파 | `adapter.ts:1192-1197` 주석 | 없음 | 유지 — `interrupt`는 바꾸지 않는다 |
| 0117 settingSources project·local | `adapt.ts:103-105` | AT-03 (c) · 선언 경계 4 | 유지 |
| 0028 "provider settings env는 `--settings`, 시스템 env는 `options.env`" | `adapt.ts:107-113` | D-004 | 유지 — 기본값은 subprocess env에만 |
| 0294 테스트 호스트 격리(`CLAUDE_*` 제거) | `app/AGENTS.md` | §10-B 입력 6b·6c | 유지 — `vi.stubEnv`로 명시 주입 |
| 0246 "smoke는 CI에 넣지 않는다" | 0246 plan:159 | D-006 | 변경 — 대조를 CI 보호 시험으로 옮기고 smoke 삭제 |
| TRD §2 SDK 행 "최소 요구 Node.js 18+" | `docs/TRD.md:110` | §11 | 변경 — 18.14+ |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 조직에 Fable 5.2 권한이 없으면 별칭 `fable` 요청을 CLI가 이전 Fable로 한 번 재시도한다(CLI 2.1.301) — 칩은 `medium`, 재시도 모델 기본값은 `high` | 미측정. 수용 — 표는 CLI의 기본 해석(5.2)을 따른다(0246 D-005 "해석 차이는 수용") |
| CI 시간·불안정 — 실제 CLI 실행 26회(AT-01 `--version` 1 · AT-02 19 · AT-03 5 · ST-01 1) | 루프백 흉내 API · `scaledBudget` · io 풀. 선례 `src/agent/app/claude-input.cli.integration.test.ts` |
| AT-02가 다음 SDK 갱신마다 red | 의도 — 표를 CLI 기본값과 함께 고치게 하는 잠금(시험 머리 주석) |
| 사용자가 `.claude/settings.json`에 MAX를 둠 | 프로젝트·로컬 settings env가 subprocess env를 이긴다(AT-03 (c)) · provider settings env면 주입하지 않는다(UT 4) |
| 게이트웨이 모델 탐색 켬 | 선언 경계 2 — 미측정 |
| 1M 모델 자동 요약 ≈400K | D-008 OPEN — 사용자 결정 |

- 되돌리기 어려운 결정: 없음 — env 주입은 한 함수, SDK pin은 한 줄이다.
- 신규 의존성: 없음 — TRD §2 채택 패키지의 판 올림(exact pin 규칙).

## 18. 영향 받는 파일 / 문서

- `app/package.json` · `app/package-lock.json`
- `app/src/renderer/src/shared/harnesses/claude/model-effort.ts` · `model-effort.test.ts`
- `app/src/agent/adapters/claude/context-policy.ts` · `adapt.ts` · `adapter.ts`
- `app/src/agent/adapters/claude/adapt.test.ts` · `adapter.context-policy.test.ts` · `adapter.executable-option.test.ts` · `adapter.live-control.test.ts`
- `app/scripts/e2e/claude-{sdk-version,model-defaults,context-window,live-channel}.cli.integration.test.ts`(보호 시험 사본)
- `app/scripts/ui-thread-rules.mjs` · `app/scripts/smoke-effort-sdk.mjs`(삭제)
- `docs/TRD.md`

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — SDK 고정 · effort 표·별칭 · 보호 시험 사본·등록 · smoke 삭제 | VP-05 0.6s · VP-01 0.9s · VP-02 9.7s | C1 기준선 0.6s · 항 변이 0(바뀌는 줄이 리터럴·주석) · M1·M2 2 × 0.6s | 13.0s | 200s |
| T2 — 미인식 모델 창 기본값 · 기존 UT 정정 | VP-06 1.4s · VP-03 3.3s | C2 기준선 0.8s · 항 변이 14 × 0.8s · M5~M7 3 × 0.8s | 19.1s | 250s |
| T3 — 라이브 권한 모드 응답 폐기 | VP-07 1.4s · VP-04 1.9s | C3 기준선 1.3s · 항 변이 1 × 1.3s · M3·M4 2 × 1.3s | 8.5s | 150s |
| 전체 | | | **40.6s** | **600s** |

- 측정 방법: 기존 UT·보호 시험은 시운전 트리(0.3.337 + §11)에서 실제 실행 · 항 변이 수는 시운전 트리의 `gate.mjs 0342 --dry-run` · 변이 비용 = oracle 실행 시간.
- 사용자 PC 추정: ×3 배율과 Windows의 CLI spawn 비용(AT-02 19회)을 넉넉히 잡아도 작업별 예산의 절반 아래다. 넘던 안 없음.

### gate.json

- 정본은 [`gate.json`](gate.json): `version 1` · `budgetSeconds 600` · `base 2d2da0a4ad4ecd8a0af7584ae7356dbc39d3cd98`(설계 커밋 직전 HEAD) · `cwd app`.
- `protectedTests` 4 · `pairs` 7(위 Pair registry와 같은 시험·작업) · `coreSites` C1(`model-effort.ts` `1-61`) · C2(`adapt.ts` `1-387`) · C3(`adapter.ts` `1150-1200`) · `mutants` M1~M7 · `equivalents` 없음 · `tasks` T1 200s · T2 250s · T3 150s.
- 설계 턴 `gate.mjs 0342 --dry-run`(현재 트리): 형식 오류 0 · pair 7 · 핵심 자리 3 · 이번 라운드 변이 7.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`(비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`) · `app/src/AGENTS.md` 시험 경계 규칙 (n)(`scripts/e2e` + `ALLOWED.n`).
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-test-budgets.mjs`(보호 시험 사본은 설계 턴 임시 복사로 둘 다 OK) · CI는 GitHub Actions.
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다(0245 D-013 이유절 ② → D-008 OPEN).
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다.
- [x] V mode·기준이 맞고, 모든 NEW node에 같은 레벨 REQUIRED pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(6 red · 3 green 회귀 잠금, 설계 커밋에 사본 없음).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(40.6s 측정)이고 `gate.mjs 0342 --dry-run`이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정한 것만 적었다(미측정은 "재지 않았다"로 표기). 열린 입력 집합 판정 없음.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행 없음을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | ✅ T1~T3 구현 · 보호 시험 사본 4건이 원본과 바이트 동일(`cmp` 4/4 · 게이트 `보호 시험 4/4 동일`).<br>코드: `app/package.json:35` · `package-lock.json`(9항목) · `model-effort.ts:16,18,38` · `context-policy.ts:21-24,38-42` · `adapt.ts:28,136-139,149-152,163-173` · `adapter.ts:1191-1195` · `ui-thread-rules.mjs`(`ALLOWED.n.e2e` +4) · `smoke-effort-sdk.mjs` 삭제 · `docs/TRD.md:110`.<br>UT: `adapt.test.ts`(정정 3 + §10-B 분기 9) · `adapter.live-control.test.ts`(+2) · `adapter.context-policy.test.ts`(정정 2) · `adapter.executable-option.test.ts`(정정 1) · `model-effort.test.ts`(목록 이동). |
| 게이트 결과 | ✅ **PASS** — [`evidence/gate/r1.md`](evidence/gate/r1.md) · 45s / 600s · pair 7/7 · 변이 22/22 red(등록 7 + 항 변이 15) · 찾은 것 없음.<br>작업별: T1 15s/200s · T2 21s/250s · T3 9s/150s 모두 PASS(`--task`). 마지막 수정 뒤의 트리에서 전체를 다시 돌렸다.<br>`Criteria-Met` 3/3 — AT-01·AT-02·AT-03 pass(ST-01은 AC 없음). |
| 설계 대비 차이 | 해당 없음 — §11 코드와 같다(`withContextWindowDefault` 본문 · `setPermissionMode` 위임 · 표 행 · 별칭). 대체 메커니즘이 없어 축별(만료·공유·재진입·다른 무효화) 실패 모드는 해당 없음.<br>좌표만 달라졌다: census C 위임 자리가 한 줄(`:1191`)에서 두 줄(`adapter.ts:1193-1194`)이 되어 `--sites`에 `…adapter.ts:1169,1193-1194`로 적는다. |
| Product/UX 파생 검토 | ✅ 새 사용자 대면 문자열·상태 없음. 새 실패 경로 = Part I §5 상태표 마지막 행(CLI 모드 거부 → reject)뿐이고 호출자(`session-runtime.ts:1040` · `coordinator.ts:126`)의 `await`가 그대로 받는다 — 아무 일도 안 일어난 것으로 보이지 않는다.<br>응답을 버리므로 늦은 응답이 화면을 되돌릴 수 없다(실효 모드는 `system/status` 단일 출처). 로딩·빈·취소·재시도 새 상태 없음.<br>범위 안 관측: Fable 5.2·별칭 `fable` → `medium` · 미인식 모델 → 200K는 실 CLI 시험 AT-02·AT-03이 잠근다. SDK 갱신 전에 나온 새 `claude-*` ID도 같은 주입으로 200K다 — D-004 사용자 결정("CLI가 모르는 모델 ID") 안이고 changelog 2.1.325 근거라 미측정. |
| 발견 | ① **선조치** — `npm run lint`(`--fix`)가 변경과 무관한 HEAD 파일 44개를 서식만 바꿔 다시 썼다. 전부 `git checkout`으로 되돌리고 내 변경 파일은 실행 전 diff와 대조했다(`adapter.ts` import 1건 되돌림). `--fix` 없는 전체 eslint는 error 0 · 경고 99(HEAD에 있던 것).<br>② **범위 밖 기록** — 저장소 전역 prettier 드리프트(`--fix` 가능 경고 79건 · 예 `adapter.ts:57`)가 `lint --fix` 실행마다 트리를 더럽힌다. 이번 handoff에서 고치지 않았다 — `INDEX` 후보 승격은 verify·사용자가 정한다.<br>③ **환경, CI 몫** — 아래 CI 항목. 제품 의도·신규 의존성 보고: 없음(D-008은 설계 턴이 올린 OPEN 그대로). |

- 테스트 파일 규칙: `git diff --name-only 2d2da0a4`의 테스트 9파일 — UT 5(`adapt.test.ts` · `adapter.context-policy.test.ts` · `adapter.executable-option.test.ts` · `adapter.live-control.test.ts` · `model-effort.test.ts`)는 `unit` 풀·타이머·git·자식 프로세스 없음 · 추가 케이스는 즉시 resolve mock과 동기 호출뿐이라 시간 예산 자리 없음(`check-test-budgets.mjs` OK). env는 `vi.stubEnv` 명시 주입 + `afterEach(vi.unstubAllEnvs)`(`adapt.test.ts` 새 describe)로 호스트 설정을 읽지 않는다. 보호 시험 4는 `io` 풀 · 사본 무수정 · `ALLOWED.n.e2e` 등록 후 `check-ui-thread.mjs` OK.
- CI: `ci.yml`은 이 환경에서 볼 수 없어 로컬 대응을 시간 예산 밖에서 돌렸다 — 통과: `typecheck`(3분할) · `eslint ./src ./scripts` error 0 · 가드 6종(`check-migrations-appendonly` · `check-doc-inventory --check` · `check-product-naming` · `check-test-budgets` · `check-ui-thread` · `check-compositor-rules`) · `node --test scripts/*.test.mjs` 1548 pass · `electron-vite build` + `smoke-preload` OK. **환경으로 판정 불가**: 전체 `vitest run` 57파일·414건 실패 — HEAD(SDK 0.3.296)를 임시 worktree에 설치해 같은 JSON 리포터로 돌린 기준선과 파일 57↔57·시험 414↔414 모두 **양방향 차집합 ∅**(통과 13381 → 13406, +25 = 보호 9 + `adapt.test.ts` 9 + `adapter.live-control.test.ts` 2 + `model-effort.test.ts` 순증 5). 원인은 sqlite 바인딩 56파일 + root 컨테이너의 `--dangerously-skip-permissions` 거부 1파일(`claude-input.cli.integration.test.ts` 8건, 실 CLI spawn 경로 — plan §7 실행 조건이 말한 서명)이고, 내 변경 파일·보호 시험 4·`test-environment.hostile.test.ts`는 실패 집합에 없다. `smoke-hosts.mjs`는 데이터 호스트 SQLite가 열리지 않아(`new Database(':memory:')` 바인딩 오류) 이 컨테이너에서 판정 불가. **verify는 head의 GitHub Actions에서 `claude-input.cli.integration.test.ts`와 `smoke-hosts`를 확인한다.**
- 대상 커밋: `(r1 구현 — 검증자 기입)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| N1 | §10-A TO-BE 좌표가 head보다 한 줄 뒤(head census 34줄·운반 30·미분류 0) | verify 1 census A | 불필요 — 좌표 메모, C1 `1-61`이 파일 전체를 덮음 | 닫힘 |
| N2 | 구현 보고 ② prettier 드리프트 | `[구현자 기입]` 발견 | 불필요(범위 밖) — head CI eslint 0 errors · 20 warnings | 닫힘 |

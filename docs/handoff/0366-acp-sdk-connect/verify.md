# Verify — 0366-acp-sdk-connect

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

게이트 PASS · head CI green 이지만 막는 발견 하나(고침 구현자 0 · 설계자 1)다. 종료 직전에 먼저 닫힌 채널을 앱 종료가 기다리지 않아, 죽은 백그라운드 작업이 재시작 뒤 "실행 중"으로 남을 수 있다(D1). 다음 주체는 설계자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `9364b7c7`(r1) · 설계 `f8f7497e` · 검증한 head `9364b7c7` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` 다섯 행만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 163 s / 600 s · 보호 시험 49/49 동일 · pair 19/19 · 변이 44(red 44 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51464384261` **통과**(PR #719 병합 커밋) — lint 0 error(20 warning) · vitest 파일 1423 통과 / 5 skip · 케이스 14930 통과(1 expected fail · 9 skip) · `node --test` fail 0 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51464384266` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ⚠️ ST-05 의 Given 은 쉬는 채널과 도는 채널뿐이다. 종료 전에 이미 닫기 시작한 채널이 없어 D-089 의 "모두"를 다 검사하지 않는다 — D1. 직접 읽은 나머지 시험에서는 어긋남을 찾지 못했다 |
| 2 | production 경로 | ✅ ST-05 는 실물 `AgentBootstrap` → 감독자 → 풀 → `SessionRuntime` 을 지난다. 연결 시험은 실물 SDK 연결을 쓴다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ 핵심 자리 11 의 인용이 AC4~AC6 · AC9 · AC10 과 해당 결정에 맞다. AC7 등 나머지는 등록 변이가 덮는다 · 등록 동치 0<br>census 세 벌 재실행: 89 · 78 · 47줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ❌ D-089 가 먼저 닫힌 채널에서 깨진다(D1). 그 밖의 어긋남은 찾지 못했다 |
| 5 | diff 실패 모드 | ❌ 종료와 닫기가 겹칠 때(D1)<br>문제없음(읽기): 세션 삭제 뒤 늦은 알림 — 백그라운드·저장·화면 활동이 각자 지운 세션을 무시한다(`session-activity-projector.ts` 의 `cleared`) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh f8f7497..9364b7c`: 형제 비대칭 0 · 후보는 파일 안에서만 쓰는 상수·타입·시험 도구뿐 |
| 7 | 사람 실기 경계 | ✅ 없음 — D1 은 시험으로 재현된다. OpenCode CLI 통합 3파일은 이 세션에서 `1.18.27` 로 돌려 통과했다(CI 는 skip) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · `check-handoff.mjs --range f8f7497^..9364b7c` 위반 0 · 구현과 `prototype.patch` 의 차이는 보호 사본 7파일뿐 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 종료 직전에 먼저 닫힌 채널의 마지막 `background.connection`(`terminated`)이 닿기 전에 종료가 끝난다. 저장이 `connected` 로 남아 화면이 죽은 작업을 `running` 으로 그린다 | AC7 · D-089 · VP-07 · 기준 대비 회귀 | **고침(설계자)** — 설계 공백, verify 1회째 | 아래 "D1 재현" |

#### D1 재현

- 원인: 닫기가 비동기가 됐는데(D-080), 풀은 런타임을 목록에서 먼저 빼고 닫는다(`runtime-pool.ts` `closeEntry`). 종료는 그때 풀과 lease 에 남은 것만 기다린다(`bootstrap.ts:875`). 이미 내려가는 중인 채널은 아무도 기다리지 않는다.
- 계약: D-089 "모두의 `retired()` 를 기다린 뒤 저장을 비운다" · ADR-030 결정 4 · §8-B "이 절에 없는 차이는 회귀다".
- plan 의 빈칸: ST-05 는 이 상태를 넣지 않고, §12 는 "설치 준비(`:838`)는 지금처럼 기다리지 않는다"고만 적었다. 기준에서는 닫기가 동기라 그래도 됐다.
- 시험: [`evidence/verify1-d1-probe.txt`](evidence/verify1-d1-probe.txt) — 실물 `AgentBootstrap` · 감독자 · `SessionRuntime` · `acpAgentApp` 과 `MessageChannel` 두 개. 돌리는 법은 파일 첫 줄에 있다. 이 파일로 3번 돌려 3번 모두 "한 번에 배달" 두 사례만 red 였다.

같은 조립을 조건마다 10번씩 돌린 결과(종료가 풀린 시점의 저장 상태):

| 먼저 온 일 | 종료와의 간격 | head | 기준 `46219831` |
|---|---|---|---|
| 설치 준비(`prepareInstall`) | 두 메시지가 한 번에 배달 | **10/10 `connected` · `running`** | 0/10 |
| 런타임 폐기(`discardRuntime`) | 두 메시지가 한 번에 배달 | **10/10 `connected` · `running`** | 0/10 |
| 위 둘 | 0 · 1 · 5 · 20 ms | 0/10 | 0/10 |
| 없음(종료만) | — | 0/10 | 0/10 |

- 도달 조건은 좁다: 에이전트 호스트가 잠깐 막혀 두 메시지가 함께 배달돼야 한다. 셸은 업데이트 설치 때 `update.prepare-install` 을 보낸 뒤 종료를 보낸다(`src/main/index.ts:332`). 실제 앱에서 얼마나 자주 겹치는지는 재지 못했다.
- 같은 모양의 자리(읽기, 따로 재현하지 않음): 재사용할 수 없는 런타임 반납(`supervisor.ts` `releaseRuntime`) · lease 폐기(`discardLease`) · 풀의 교체와 용량 정리(`closeEntry`).

### 설계자가 할 일

1. ST-05 와 AC7 에 "종료 전에 닫기 시작한 채널"을 더한다. 새 사례는 지금 head 에서 red 여야 한다.
2. 어느 길로 닫혔든 종료가 기다리게 정한다. 권고: 감독자가 닫은 런타임의 `retired()` 를 다 내려갈 때까지 모아 두고, 종료가 그것까지 기다린다. 설치 준비가 기다리지 않는 것은 그대로 둬도 된다.
3. 닫는 자리(설치 준비 · 폐기 · 반납 · 교체 · 용량 정리)를 census 에 넣고 변이로 잠근다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: 실기 도구 둘(`smoke-native-plugin-skills` · `smoke-opencode-retention`)은 전부터 있던 결함으로 본 흐름을 돌리지 못했다(후보 표 0365 D6·D8·D9 — `node --check` 만 통과). D1 의 실제 화면은 보지 않았고, 저장 상태와 화면 표시 함수의 값까지만 봤다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1.
- INDEX: `verify` / RETURN_TO_PLAN / Claude / 라운드 2 · 좌표 `f8f7497e` · `9364b7c7`(둘 다 commit, `origin/main` 조상 아님).
- 후보 표: 새 행 없음. H5 행의 0366 표기만 맞췄다.

---

## 판정 — verify 2회째: **PASS**

막는 발견 0(고침 구현자 0 · 설계자 0)이고 D1 은 닫혔다. 다음 주체는 없다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `88ac8958`(r2) · 설계 `7170e535`(ΔV1) · 검증한 head `3b874e80` |
| 확장 창 | verify 2회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | r2 가 바꾼 plan 규범 행: 없음(`[구현자 기입]` r2 추가만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0<br>`3b874e80`(`Handoff: none`)은 `turn-page.db.test.ts` 의 삽입을 트랜잭션으로 묶었다 — 단언은 그대로다 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 156 s / 600 s · 보호 시험 49/49 동일 · pair 19/19 · 변이 48(red 45 · green 0 · SKIP 3) · 찾은 것 0 |
| CI | `ci.yml` run `51505450990` **통과**(PR #719 병합 커밋) — lint 0 error(20 warning) · vitest 파일 1423 통과 / 5 skip · 케이스 14940 통과(1 expected fail · 9 skip) · `node --test` 1577 통과 / fail 0 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51505450923` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

- SKIP 3 은 `M15`~`M17@verify1` 이다. ΔV1 이 그 원문 줄을 없앴고, 같은 계약은 새 `M15` · `M22`~`M24` 가 red 로 잠근다.
- r2 만의 CI(`51501857424`)는 red 였다 — `turn-page.db.test.ts` AC19 하나가 60 s 를 넘겼다. r2 가 만진 파일이 아니고, `3b874e80` 뒤 같은 케이스 수(14950)가 통과한다.

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ✅ ST-05 11 사례가 AC7 의 두 절을 본다: 함께 닫기 2 · 먼저 내려가기 시작한 길 9. 길 9 는 plan §20 의 닫는 자리 표와 맞는다 |
| 2 | production 경로 | ✅ ST-05 는 `acquireTurnRuntime` → 감독자 → `SessionRuntime` → `host.shutdown()` 을 지난다. 런타임을 만드는 생산 자리는 `runtime-entry.ts:57` 하나이고 감독자를 거친다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ 핵심 자리 11 의 인용이 AC · 결정과 맞다 · 등록 동치 0<br>census A~D 재실행: 93 · 78 · 47 · 55줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ✅ D-093: `retire`(`session-runtime.ts:1250`) → 감독자(`supervisor.ts:266`) → `bootstrap.ts:879`. 아래 "D1 재확인" 이 저장 상태와 화면 표시 함수의 값까지 본다 |
| 5 | diff 실패 모드 | ✅ 읽기: 종료 중 앞 채널을 기다리던 턴은 신호 abort 로 새 채널을 띄우지 않는다(`prepareSpawn`) · 재사용한 런타임도 알림이 남는다 · 끝난 채널은 집합에서 빠진다 · 답이 없으면 셸이 3 s 뒤 끊는다(기존 상한) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 7170e53..3b874e8`: 미사용 export 0 · 형제 비대칭 0 · 후보 둘(`ClosePolicy` · `RuntimeLiveTurn`)은 이번 diff 밖의 타입이다 |
| 7 | 사람 실기 경계 | ✅ 없음. OpenCode CLI 통합 3파일을 `1.18.27` 로 돌려 통과했다(CI 는 skip) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` r2 다섯 필드 · `check-handoff.mjs --range 7170e53^..3b874e8` 커밋 3 · 위반 0 · 구현과 `prototype-dv1.patch` 의 바뀐 줄이 같다 · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | (verify 1) 먼저 닫힌 채널을 앱 종료가 기다리지 않는다 | AC7 · D-089 · D-093 · VP-07 | **닫힘** | 아래 "D1 재확인" · ST-05 11/11 · `M22`~`M24` red |

새 발견은 없다.

#### D1 재확인

`verify1-d1-probe.txt` 를 plan §20 대로 `supervisor.acquireRuntime` 으로 받게 고치고, 먼저 온 일을 여섯(설치 준비 · 폐기 · 그만둔 턴 · 보관하지 않는 반납 · 채널만 내리기 · 상한)으로 늘렸다. 종료만 하는 경우까지 일곱을 간격 넷(한 번에 배달 · 0 · 1 · 5 ms)으로 28 사례씩 5번 돌렸다.

| 트리 | 결과 |
|---|---|
| head `3b874e80` | **140/140** `terminated` · `unconfirmed` |
| r1 `9364b7c7` | 매번 6 red — 여섯 길 모두 "한 번에 배달" 에서 `connected` 로 남는다 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: 실제 앱 창에서의 재시작 화면 · 실기 도구 둘(전부터 있던 결함 — 후보 표 0365 D6 · D8 · D9).
- r1 의 생산 diff 는 연결 · 내리기 · 종료 부분만 다시 읽었다. 나머지는 verify 1 의 읽기와 이번 게이트 · CI 에 기댄다.
- `managed-mcp.cli.integration.test.ts` 는 처음에 red 였다. `--ignore-scripts` 설치로 better-sqlite3 바이너리가 없어서다(head · r1 · 기준 트리 모두 3/3 같은 실패). `npm rebuild better-sqlite3` 뒤 head 에서 2/2 통과했다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 CLOSED.
- INDEX: 0366 행을 archive history 로 옮겼다. 좌표 `7170e535` · `88ac8958` · `3b874e80`(모두 commit, `origin/main` 조상 아님).
- 후보 표: 0363 plan §6 행(OpenCode 복구 승인)을 지웠다 — 0366 이 고쳤고 행이 정한 조건이 찼다(IT-03 · C10). H5 행의 0366 을 PASS 로 바꿨다.

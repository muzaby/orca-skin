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

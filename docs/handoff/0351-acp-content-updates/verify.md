# Verify — 0351-acp-content-updates

> `docs/handoff/0351-acp-content-updates/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, 커밋 trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 보호 사본 `180bd67c4`·`cac8e88b7` · r1 `0f1515859` · r1.1 `c27dbe73b` · r1.2 `5d11769f3` · r1.3 `c68d38f1e` · 설계 `0087570b8`·`f4c8b7179`(ΔV1)·`7a04a7536`(ΔV2) · 검증한 head `c68d38f1e` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음(ΔV1·ΔV2 는 PLAN_GAP 정정) |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(4커밋 diff 모두 `+` 줄만, 그 절 안) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(게이트 보호 6/6 동일) · `check-handoff.mjs --overrides` 0351 Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 101 s / 600 s · 보호 시험 6/6 · pair 9/9 · 변이 111(red 111 · green 0 · SKIP 0) · 찾은 것 0. 비-root 사용자로 실행 — 근거는 D1 |
| CI | head `c68d38f1e`(PR #676) GitHub Actions `CI` run 49174368420(windows) **통과** — 가드 6종 · lint 0 error·20 warning · vitest 1319 파일 통과/5 skip · 14215 케이스 통과(1 expected fail · 9 skip) · AT-01 3/3 · `node --test` 1575/1575 · 호스트·preload 스모크. `Handoff protocol` run 49174368417 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 3건이 AC1(조각·완성 같은 id · Read 도구 시작→완료 · 사용량이 idle 바로 앞)·AC2(소개 → 하위 갱신 · 채널 상태 둘)·AC3(notice 가 첫 조각 앞) 단언. IT-01 11사례 = §10 IT 표, IT-02 = AC10 차례, ST-01 = AC6 네 칸. UT 표 C1~C6 분기가 `acp-content.test.ts` 등 7파일에 있다(C1~C6 항 변이 104/104 red) |
| 2 | production 경로 | ✅ AT-01 은 실제 `ClaudeAdapter` + 번들 CLI, IT-02 는 실제 `openCodeChannel` 에 흉내 연결만, ST-01 은 실제 `SessionRuntime.wrapRequest().acpClient`. 배선 자리 `adapter.ts:1128-1131`·`channel.ts:572-575` 는 M6·M7 red 로 잠김 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C6 cite 가 D-003~D-008 원문과 맞다. 동치 `TM-acp-session-state.ts:47-if1`: `v2.ts` 갱신 종류 중 최상위 `sessionId` 는 `subagent_update` 뿐(`v2.ts:199-201`) — 조건을 지워도 채널 id 가 `children` 에 들어갈 수 없어 근거 충분 |
| 4 | ACTIVE Decision · Product/UX | ✅ D-003 차례(`acp-port.ts:88-95`) · D-005 소개 먼저·제목 차례(D-018 `acp-content.ts:106-111`) · D-006 확장은 `extension` 으로만(`acp-lifecycle.ts:63-65`) · D-007(`acp-session-state.ts:47-48`, 늦은 갱신 `session-runtime.ts:970-977`) · D-008 두 하네스 · D-009 그림자는 id·종류만(`acp-shadow.ts`). 창·저장 경로 diff 없음(그림자) |
| 5 | diff 실패 모드 | ✅ client 던짐: 수명 기계·추적기·그림자가 삼킴 · 늦은 갱신: 내려간 채널은 그림자로만(M2 red) · 세션 전 내용: `held` 에 세션과 함께 모았다가 bind 때 같은 차례(C3) · 열린 id 누수: telemetry·error·aborted 가 `open.clear()`. 도구 세션 표의 채널 수명 성장은 §14 선언 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 60305a01d..c68d38f`: 1a 없음 · 1b 타입 5(같은 파일 시그니처용) · 2 의 새 항목 `claudeRetryNotice`·`acpChildSession`·`acpToolKind` 는 같은 파일 production 호출(`acp-signals.ts:96` · `acp-content.ts:107,204`)이 있어 오탐, 나머지는 diff 밖 기존 · 3 없음. 범위 밖 `ui-thread-rules.mjs` 3행은 새 policy·e2e 3파일이 소비 |
| 7 | 사람 실기 | 없음 — AT-02(OpenCode CLI)는 이 환경·CI 에 CLI 가 없어 건너뛰지만 배선은 IT-02 가 판정(D-017). 사용자 PC 게이트에서 돈다(plan §7) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 r1~r1.3 · trailer 파싱(8커밋 `%(trailers:only=true)` 모두 Agent·Handoff·Status) · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 게이트 찾은 것 | `verify1.json` | — | 0건 |
| D1 | root 로 돈 첫 게이트는 FAIL(445 s · VP-01 1 failed · M6 미실행): AT-01 하위 에이전트 장면이 갱신 0건으로 180 s 시간 초과 | 이 컨테이너 첫 실행 | 불필요(환경) | 원인 `--dangerously-skip-permissions cannot be used with root/sudo` — `permissionMode` 를 넘기면 `allowDangerouslySkipPermissions: true`(`adapter.ts:840-843`, 기준 `60305a01d:839` 와 같음, 0261). 비-root 사용자로 같은 트리 AT-01 3/3 · 게이트 PASS · Windows CI 통과 |
| D2 | plan §7 AC1 행이 아직 "Glob 도구 · kind search" 다 — ACTIVE D-016 은 Read(kind read) | plan:116 ↔ D-016 | 불필요(근거) | 갱신 메모가 D-016 ↔ AC1 을 묶고 보호 AT-01(`:235,287-288`)이 D-016 을 따른다 — 판정 기준이 갈리지 않는다. 문구는 다음 설계 턴(0351 후속)이 맞춘다 |
| D3 | 하네스가 init 전에 죽으면 수명 기계는 갱신을 하나도 내지 않는다(세션 미정 → `held` 만) | D1 재현 중 관측 | 불필요(범위 밖) | 0347 수명 기계 상속 동작이고 그림자 단계라 사용자 결과는 옛 출력(error 이벤트)이 낸다. H5 전환 때 볼 일 — 후보 표에 올리지 않고 기록만 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음. AT-02 는 사용자 PC 게이트 몫(plan §7 주의사항) — PASS 를 막지 않는다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3 기록.
- INDEX: 0351 행을 archive history 로 옮김(PASS) — 대상 커밋은 `git cat-file -t` = commit · `origin/main` 조상 아님 → PR #676 브랜치 해시로 표기.
- 후보 표: 없음(0351 D-001 분할 후속 4행은 설계 턴이 이미 둠).

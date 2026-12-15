# Verify — 0354-acp-insertion-confirm

> `docs/handoff/0354-acp-insertion-confirm/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

RETURN_TO_PLAN — 막는 발견 2(고침 구현자 1 · 설계자 1). head CI 가 0353 AT-03 회귀로 red 인데 게이트 pair 에 그 시험이 없어 r1 게이트가 PASS 였다. 다음 주체 설계자(Claude) → 구현자.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, 커밋 trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `fcb6acb4`(r1) · 설계 `0e815e00`(READY) · 검증한 head `fcb6acb4` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff 0e815e0 fcb6acb -- plan.md`) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(원본↔사본 5/5 바이트 동일 · `0e815e0..fcb6acb` 에 `tests/`·`gate.json` 커밋 0) · `check-handoff.mjs --overrides` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 49 s / 600 s · 보호 시험 5/5 · pair 7/7 · 변이 39(red 39 · green 0 · SKIP 0) · 찾은 것 0 · `dirty: false`. 비-root(`verifier`)로 실행 — 근거 D3 |
| CI | head `fcb6acb4`(PR #676) `CI` run 49406368665(windows) **실패** — 가드 6종·lint(0 error · 20 warning)·typecheck 통과, Test 단계 vitest 1352 파일 중 1 실패(1346 통과 · 5 skip) · 14383 케이스 중 1 실패(`scripts/policy/acp-prompt-adr.test.ts` — D1), 이후 단계(호스트·preload 스모크) 미실행. `Handoff protocol` run 49406368603 통과 |
| review 필요 | 불필요 — 회귀(게이트)·새어 나간 결함·9회째 CLOSED 없음. D1 은 PASS 전 CI 에서 잡혔다 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01(Claude 첫 턴·이어지는 턴·삽입 없음)·AT-02(OpenCode 새 세션·묶음·삽입 없음)가 AC1~AC4, ST-01 이 §5 상태표·D-002·D-003, ST-02 가 D-004·D-005, AT-03 이 AC7. UT 표 C1~C3 는 신규 2 + 갱신 1 파일, C1~C10 항 변이 33 + 등록 6 모두 red(verify1.json) |
| 2 | production 경로 | ✅ AT-01 은 실제 `buildTurnRequest`·`PendingMessageQueue`·`TurnCoordinator`·`SessionRuntime`·`ClaudeAdapter`(SDK 모듈만 흉내 — `claude-insertion-confirm.test.ts:25`). 조정자 표지는 `send.ts:546-555` 가 `SessionRuntime` 을 그대로 `runtime` 으로 넘겨 getter(`session-runtime.ts:420`)가 production 에서 읽힌다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C10 좌표가 구현 트리 함수와 맞다(`InsertionCorrelation` `:161-226` · `Frame.iterate` `:296-304` · 보내기 `:805-818` · `insertionMarker` `:866-876` · 적체 `:975-979` · `routeBatch` `:1023-1028` · `acp-session-state.ts:73-78` · 조정자 `:466-471`·`:526-533`·`:612-615`). cite 가 D-002~D-006 원문과 맞다. 동치 등록 0 |
| 4 | ACTIVE Decision · Product/UX | ✅ D-002 표지 자리·기다림·짝 없음·채널 회수(`reset`·`release` `:199-208`)·`draining` 버림(`:870`) · D-003 `input.echo` 모양(`:212-225`)과 포트 echo 버림(`:1026`) · D-004 첫 모델 출력 확정 분기(`turn-coordinator.ts:528`) · D-005 미룸·적용(`:469`·`:614`) · D-006 출처 `_meta` 제외(`acp-session-state.ts:76`) · D-007 흉내 서버(`opencode-runtime.test.ts:116`). **문서 — §11 의 "ADR-021 결정 1 `_meta` 표기 정리"가 0353 AT-03 을 깼다(D1)** |
| 5 | diff 실패 모드 | ✅ 늦은 응답: 채널 회수가 새 `InsertionCorrelation` 을 둬 옛 채널 응답이 새 표지에 닿지 않는다(`:1184-1185`) · 거부: `.then(_, reject)` 뒤 `.finally(settled)` 로 나간 수에서 빠진다 · `draining` 중 삽입은 `inserted()` 로 대조를 소비한 뒤 버린다(짝 응답은 `responded` 에 남지 않음 — 무해). 남는 경계는 plan §17 선언(출처 없는 삽입 + 끝나지 않는 prompt) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 0e815e0..fcb6acb`: 1a `CHAT_WAIT_PHASE_KINDS`·`WORKTREE_PREPARE_STEPS` 는 diff 밖 기존 · 1b `AcpSessionObservers` 는 같은 파일 매개변수 타입 · 2 는 모두 diff 밖 기존 · 3 없음. 범위 밖 `ui-thread-rules.mjs` 1행은 새 policy 시험이 소비 |
| 7 | 사람 실기 | 없음 — OpenCode 실제 CLI 시험(VP-03 5 skip)은 이 환경에 CLI 가 없어 건너뛰고 배선은 AT-02(흉내 HTTP)가 판정한다 |
| 8 | 운영 산출물 | ⚠️ `[구현자 기입]` 다섯 필드 채움 · trailer 파싱 5키 정상 · INDEX 형식 정상. 단 "CI:" 줄은 push 전 기입이라 head CI red 를 담지 못했다(D1). 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처(게이트 찾은 것 · AC · Decision · pair) | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 구현이 ADR-021 결정 1 의 `_meta` 표기를 다듬으며 0353 AT-03 이 요구하는 이름 `` `com.orcinus-orca/attachment` ``(백틱 단독 표기)를 지웠다 — `acp-prompt-adr.test.ts` 1/3 red | head CI run 49406368665 Test 단계 · 0353 보호 시험(AT-03) · 이 plan AC8(앞 handoff 회귀 그대로) | 고침(구현자) | 재현: `cd app && node node_modules/vitest/vitest.mjs run scripts/policy/acp-prompt-adr.test.ts` → `expected … to contain '`com.orcinus-orca/attachment`'`. 구현 전 `0e815e0` worktree 에서 3/3 통과. 다듬기는 두 이름을 백틱 단독으로 남기면 된다(예: `_meta` 의 `` `com.orcinus-orca/attachment` `` 키) |
| D2 | 게이트에 0353 AT-03(`scripts/policy/acp-prompt-adr.test.ts`)이 없다 — plan §11 이 ADR-021 을 고치라 하면서 그 문서의 보호 시험을 REGRESSION pair 에 넣지 않아 r1 게이트가 CI red 를 PASS 로 냈다 | `gate.json` VP-02·VP-03 tests · plan §7 AC8("0353 AT-01·AT-02 · 실제 CLI") · §11 마지막 행 | 고침(설계자) | verify 1회째 설계 공백(plan 이 열거하지 않은 잠금 공백). Delta V: VP-02(문서) 또는 VP-03 에 `scripts/policy/acp-prompt-adr.test.ts` 를 REGRESSION 으로 더하고 AC8 원문에 0353 AT-03 을 넣는다(0.6 s 내외) |
| D3 | root 로 돈 첫 게이트는 FAIL(226 s · VP-03 1 failed): 0351 AT-01 하위 에이전트 장면 180 s 시간 초과 | 이 컨테이너 root 실행 | 불필요(환경) | 0353 verify D1 과 같은 원인(root 의 `--dangerously-skip-permissions` 거부) · 비-root 게이트 같은 트리 PASS · Windows CI 에서 같은 시험 통과(842 ms). 그보다 앞선 FAIL 은 `app/node_modules` 미설치(설치 후 재실행). 결과 파일은 비-root 실행분만 남겼다 |

> D2 가 고침(설계자)라 RETURN_TO_PLAN. 설계자가 D2 를 닫은 뒤 구현자가 D1 을 고친다(새 pair 가 D1 을 red 로 잡는다).

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1·D2.
- INDEX: `verify` · `RETURN_TO_PLAN` · 다음 주체 **Claude** · 라운드 2 · 대상 커밋 `0e815e00`(설계)·`fcb6acb4`(r1) — `git cat-file -t` commit, `origin/main` 미병합(PR #676 브랜치).
- 후보 표: 없음.

## 판정 — verify 2회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). verify 1 D1(ADR-021 이름)·D2(문서 회귀 pair)가 닫혔고 게이트·head CI 모두 green 이다. 다음 주체 없음 — 사람 실기 없음.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, r1·r2 trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `79eb2b74`(r2) · 설계 `0e815e00`(READY)·`981fb71d`(ΔV1) · r1 `fcb6acb4` · 검증한 head `79eb2b74` |
| 확장 창 | verify 2회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음(ΔV1 은 verify 정정) |
| 기준선 | r2 가 바꾼 plan 행: `[구현자 기입] 구현 보고 (r2)` 절만(`git diff 981fb71 79eb2b7 -- plan.md`) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(`981fb71..79eb2b7` 에 `tests/`·`gate.json` 0) · `check-handoff.mjs --overrides` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 63 s / 600 s · 보호 시험 5/5 · pair 8/8(VP-07 77 passed) · 변이 39(red 39 · green 0 · SKIP 0) · 찾은 것 0 · `dirty: false`. 비-root(`verifier`) 복제 트리에서 실행(verify 1 D3 과 같은 이유) |
| CI | head `79eb2b74`(PR #676) `CI` run 49419894583 **통과** — 가드 6종 · lint 0 error · 20 warning · typecheck · vitest 1352 파일(1347 통과 · 5 skip) · 14383 케이스(14373 통과 · 1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트·preload 스모크 통과. `Handoff protocol` run 49419894570 통과 |
| review 필요 | 불필요 — 회귀(게이트)·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ VP-07 11 파일이 §19-E 표의 "고치는 문서 → 그 문서를 읽는 보호 시험"과 맞다. 재검색(`grep -l <문서> docs/handoff/*/tests/*.ts`)에서 빠진 것은 0344 `session-publisher-docs`(사본 자리 없음 — 0346 이 `session-publisher-adr.test.ts` 로 대체)뿐. 코드 pair 는 r1 그대로(verify 1 ✅) |
| 2 | production 경로 | ✅ r2 는 문서 1행만 바꿨다(`fcb6acb..79eb2b7` 의 `app/` 변경 0) — 코드 경로 판단은 verify 1 그대로 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ AC9 는 회귀 잠금이라 핵심 자리 없음(§3 대조). C1~C10 좌표·동치 0 은 verify 1 그대로이고 변이 39 모두 red. M1 은 `--bail` 없이 손으로 다시 심어 3 failed 를 봤다(요약의 `tests 0ms` 는 bail 표시) |
| 4 | ACTIVE Decision · Product/UX | ✅ ADR-021 결정 1 "`_meta` 의 `com.orcinus-orca/attachment` 키 · `com.orcinus-orca/requirements` 키"가 `acp-prompt.ts:24-25` 상수와 같은 의미 · 0353 AT-03 3/3(VP-07) |
| 5 | diff 실패 모드 | ✅ 문서 1행 — 실패 모드 없음. 코드 실패 모드는 verify 1 그대로 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh fcb6acb..79eb2b7` → "변경된 소스 파일이 없습니다" |
| 7 | 사람 실기 | 없음 — OpenCode 실제 CLI 시험(VP-03 5 skip)은 CLI 부재로 건너뛰고 Windows CI 가 돈다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입] (r2)` 다섯 필드 채움 · r2 trailer 5키 파싱 정상(`git log -1 --format='%(trailers:only=true)'`) · `Handoff protocol` 통과 · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D4 | `app/node_modules` 미설치 · root 실행 제한으로 게이트를 비-root 복제 트리에서 돌렸다 | 이 컨테이너 | 불필요(환경) | `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci` 뒤 `verifier` 로 같은 head(`79eb2b74`, `dirty: false`) 실행 — 결과 파일만 옮겼다 |

> verify 1 D1·D2 닫힘: D1 은 VP-07 의 `acp-prompt-adr.test.ts` 3/3 과 head CI green, D2 는 `gate.json` VP-07(ΔV1 `981fb71d`).

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1·D2 → CLOSED.
- INDEX: 행을 [`INDEX-history.md`](../../archive/handoffs/INDEX-history.md) 로 옮김 · `verify` · `PASS` · 다음 주체 `—` · 라운드 2 · 대상 커밋 `0e815e00`·`fcb6acb4`·`981fb71d`·`79eb2b74` — `git cat-file -t` commit, `origin/main` 미병합(PR #676 브랜치).
- 후보 표: 없음.

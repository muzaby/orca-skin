# Verify — 0364-processor-session-events

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

게이트 PASS · head CI green 이지만 막는 발견 셋(고침 구현자 1 · 설계자 2)이다. Work 실패가 엉뚱한 메시지에 저장되는 회귀(D1)를 보호 시험이 보지 못했고(D2), D-051 의 OpenCode 문장이 코드와 다르다(D3). 다음 주체는 설계자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `ef923777`(r1) · 설계 `4393e566` · 검증한 head `ef923777` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` 다섯 행만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 327 s / 600 s · 보호 시험 32/32 동일 · pair 16/16 · 변이 186(red 186 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51071709996` **통과**(PR #719 병합 커밋 = `ef923777` + main) — lint 0 error(20 warning) · vitest 파일 1414 통과 / 5 skip · 케이스 14856 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51071709982` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ⚠️ IT-01 의 K5 사례(`:323-367`)가 `running` 을 구간 id 가 있는 것만 넣는다 — D2. IT-03 은 답 없이 온 idle 을 넣지 않는다 — D3. 나머지 AT · ST · IT · UT 는 해당 문장을 검사한다 |
| 2 | production 경로 | ✅ AT-01 은 SDK 만 흉내 내고 실물 어댑터 → 처리기 → 조정자 → 송신기 → 수신기 → 창 store. ST-01 · ST-02 · IT-01 은 옆 구성요소만 흉내 낸다. 그래서 어댑터가 실제로 내는 "구간 id 없는 running" 이 IT-01 에 빠졌다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ AC3~AC8 이 C1~C22 를 갖는다. AC1 · AC2 · AC10~AC12 는 §10 대로 시험 전체, AC9 는 M2 · 등록 동치 0<br>§10 census 네 벌 재실행: 113 · 51 · 59 · 6줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ❌ D-053 K5 가 Work 실패에서 깨진다(D1) · D-051 의 OpenCode 문장이 코드와 다르다(D3). 나머지 ACTIVE 결정은 코드와 맞다 |
| 5 | diff 실패 모드 | ❌ 응답 도중 백그라운드 목록이 바뀐 뒤의 실패(D1)<br>문제없음(읽기): 흐름 끊김 · 세션 전 실패 · 중단한 턴 · 버리는 응답 · 저장 실패 뒤 종료 · 로그 본문 제거 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh HEAD~1..HEAD`: 미사용 export 후보 4 중 둘은 시험 표본, 둘(`CHAT_WAIT_PHASE_KINDS` · `WORKTREE_PREPARE_STEPS`)은 전부터 있던 이름 · 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ✅ 없음 — D1 · D3 모두 흉내 하네스로 재현된다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · trailer 파싱 · `handoff.yml` 통과 · `app/src/agent/AGENTS.md` 는 현재 이름으로 바꾼 한 줄뿐 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | Work 응답 도중, 첫 저장 내용 앞에서 백그라운드 목록이 바뀌고 그 응답이 실패하면 오류가 본문 메시지가 아닌 새 메시지에 저장되고 영수증에 구간 id 가 없다 | AC6 · D-053 K5 · 회귀 | **고침(구현자)** | 아래 "D1 재현" |
| D2 | IT-01 이 구간 id 없는 `running` 재알림을 넣지 않아 D1 이 보호 32 · 변이 186 을 모두 지나갔다. `prototype.patch` 도 같은 줄을 갖는다 | AC6 · VP-08 · C19 | **고침(설계자)** — 설계 공백, verify 1회째 | 시험의 `running()` 은 구간 id 가 필수다(`tests/persistence-sender.message-key.test.ts:79`). 재알림은 idle 만 있다(`:82`) |
| D3 | OpenCode 가 답 없이 busy → idle 이면 코드는 턴을 정상 끝(`end_turn`)으로 닫는다. D-051 은 이 idle 을 끝이 아니라고 하고, §8-B 에도 없다 | AC8 · D-051 · C8 | **고침(설계자)** — 결정과 코드 중 어느 쪽이 맞는지 정해야 한다 | 아래 "D3 재현" |
| D4 | D-011 "Claude 구현"인데 구현자는 `gemini` | D-011 | 불필요 — 맡을 에이전트는 사용자가 정한다. 0363 D2 와 같다 | 커밋 `ef923777` trailer |

#### D1 재현

- 원인: 백그라운드 목록이 바뀌면 수명 기계가 지금 상태를 구간 id 없이 다시 알린다(`acp-lifecycle.ts:214-218`). 송신기가 그 `running` 으로 열린 구간 id 를 지운다(`persistence-sender.ts:343`). 기준은 구간 id 없는 `running` 을 건너뛰었다(`5871cdf` 의 `persistence-sender.ts:604-605`).
- 계약: K5 "구간에 처음 저장되는 내용의 키가 그 구간의 메시지다. 구간의 실패는 그 메시지에 붙고" · §8-B "이 표에 없는 차이는 회귀다".
- 조립: `scripts/e2e/session-events-harness.testfixture.ts` 의 `runClaudeTurns`(실물 Claude 어댑터 → 데이터 수신기, SDK 와 DB 만 흉내), Work 두 턴.
- 입력: 1턴 — `run_in_background` Bash 를 띄우고 끝남. 2턴 — init → `stream_event`(message_start · text_delta) → `background_tasks_changed`(빈 목록) → assistant 글 → `error_during_execution` result.

| 2턴 결과 | 본문 메시지 키 | 실패가 붙은 키 | `responseBoundaryId` |
|---|---|---|---|
| 기준(`4393e566` 의 앱 코드) | `a:<id4>` | `a:<id4>` | 있음 |
| head | `a:<id8>` | `a:<id4>` — 본문 없는 새 메시지 | **없음** |
| head, 목록 변화만 뺀 입력 | `a:<id4>` | `a:<id4>` | 있음 |
| head, `:343` 을 구간 id 가 있을 때만 적게 고침 | `a:<id4>` | `a:<id4>` | 있음 |

- 고쳐 본 트리에서 송신기 시험과 AT-01 은 7파일 144케이스 모두 통과했다(시험 뒤 지웠고, 이 커밋에는 없다).
- 영향: 답을 쓰는 사이 백그라운드 작업이 끝나거나 시작되면 생긴다. Code 세션은 기준과 head 가 같다(구간을 저장하지 않는다).

#### D3 재현

- 조립: `opencode-runtime.test.ts` 의 서버 흉내 + 실물 어댑터 + `SessionRuntime`. 입력: 사용자 메시지 저장 → `session.status` busy → `session.idle`(assistant 메시지 없음).
- head: `running` → `idle(end_turn)` 으로 턴이 끝나고, 같은 채널의 다음 턴도 정상으로 끝난다.
- 기준: 1.5초 안에 턴이 끝나지 않았다(그 뒤는 재지 않았다).
- 코드: `ending` 이 거짓이어도 `ended` 신호를 수명 기계에 넘긴다(`opencode/v1/channel.ts` 의 `deliver` 안 `else` 가지).
- 문장대로 코드를 고치면 턴이 끝나지 않는 쪽으로 돌아갈 수 있어 구현자에게 넘기지 않는다. 권고: 지금 동작을 D-051 · §8-B 에 적고 IT-03 사례로 잠근다. 실제 OpenCode 가 이 순서를 내는지는 확인하지 못했다.

### 설계자가 할 일

1. IT-01 에 "구간 시작 → 구간 id 없는 `running`(백그라운드 목록) → 저장 내용 → 사용량 → 실패" 사례를 더한다. 현재 head 에서 red 여야 한다.
2. D-051 의 OpenCode 문장을 정하고 §8-B · IT-03 을 맞춘다.
3. 그 뒤 구현자가 D1 을 고친다. 조정자도 구간 id 없는 `running` 을 본 구간으로 적는데(`segments.add(undefined)`), 읽은 범위에서 해는 없었다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: OpenCode 실제 CLI 통합(CI 에서도 skip) · DB 시험의 로컬 실행(better-sqlite3 미빌드 — CI 가 통과로 덮는다) · D1 의 실제 화면(저장 행과 영수증까지만 봤다).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D4.
- INDEX: 0364 행 → verify / RETURN_TO_PLAN / Claude · 라운드 2 · H5 후보 행의 0364 표기. 대상 커밋 둘은 `git cat-file -t` = commit 이고 `git merge-base --is-ancestor <hash> origin/main` 거짓이라 브랜치 해시로 적었다.
- 후보 표: 새 행 없음.

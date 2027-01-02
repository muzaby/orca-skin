# Verify — 0370-opencode-v2-server

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **FAIL**

게이트 PASS · head CI green이지만 막는 발견 2(고침 구현자 2 · 설계자 0) — 서버가 떠 있는데 답하지 않으면 AC14와 AC6의 30초를 넘긴다. 다음 주체는 구현자(Gemini)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `dd55910e`(r1) · 설계 `3e2ecaab` · `fb83c4ee` · `1c66deb3` · 검증한 head `dd55910e` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]`만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `Hook-Override` 0.<br>설계 트리에 `prototype.patch`를 붙인 것과 구현 커밋을 비교했다 — 차이는 보호 사본 7 · 게이트 결과 · plan · INDEX뿐이다 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 210 s / 600 s · 보호 시험 8/8 · pair 9/9 · 변이 158(red 158 · green 0 · SKIP 0) · 찾은 것 없음 |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 52699554172) · `handoff.yml`(52699554160) · `opencode-2x-windows.yml`(52699554119) 모두 success.<br>로그 관측(Windows): vitest 1,440파일 passed · 6 skipped(15,254 시험 passed) · `node --test` 1,580 pass · 0 fail · eslint 0 errors · 20 warnings.<br>실제 CLI 시험 13/13 · 2.x 어댑터 시험 7파일 114 passed |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ⚠️ 두 입력에서 상한을 보지 않는다. IT-01 '다시 잇는 요청에 서버가 답하지 않아도 포기한다'는 60초 뒤에 한 번 알렸는지만 보고, ST-02 '닫는 중에 다시 열면'은 닫기가 끝나는 경우만 본다 → D1 · D2.<br>나머지는 AC1~AC15 · 상태표 · §10 분기와 맞는다 |
| 2 | 시험이 production 경로에 들어간다 | ✅ ST-01은 프로세스와 HTTP만 가짜이고 실제 `@opencode/client`를 쓴다. AT-01은 실제 CLI 2.4.6 · 2.6.7을 띄운다. 폴더와 이벤트의 조립은 `server.ts:226-239`를 AT-01이 지난다 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ C1~C7의 인용이 AC1 · AC3~AC7 · AC9~AC14 · D-012 원문에 있다. AC2는 M3, AC8은 AT-01, AC15는 IT-03이 본다. `equivalents` 0 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ⚠️ D-102의 '폴더 준비 30초' · '되살리기 30초'가 D1 · D2의 입력에서 어긋난다.<br>D-008/AC3은 더 넓게 봤다 — 저장소가 `shell:*` · 모든 동작(`*`) · `permission` 허용으로 풀어도 두 버전 × 두 자리(`opencode.json` · `.opencode/opencode.json`) 16건 모두 물었다.<br>`incomplete`는 `ipc.ts` → `registry.ts:82` → 화면 · 문구 둘까지 이어진다 |
| 5 | diff 실패 모드 | ❌ 지연 · 답 없음에서 D1 · D2. 그 밖은 결함을 찾지 못했다 — 동시 시작 · 뜨는 중 종료(`server.ts:206-207`) · 이미 끝난 PID(`:255`) · 정책 파일 쓰기 실패 · 다시 읽기 실패(`text-feed.ts` `refresh`) · 비밀번호 노출(AT-01).<br>SIGTERM을 무시하는 MCP가 있을 때 닫는 중인 폴더를 다시 열면 5.3~5.4초다(두 버전) |
| 6 | 역방향 탐색(`scan-surface.sh ff24fcf..dd55910`) | ✅ 프로덕션 참조 0은 `OpenCodeServers` · `OpenCodeTextFeed` 등 — 앱에 잇지 않는 것이 D-101이고 `staged` 7줄로 등록돼 있다. 형제 비대칭 0 · 경로 비교는 `openCodePathKey` 하나 |
| 7 | 사람 실기 경계 | ✅ 없음 — 앱에 연결하지 않는다. Windows는 러너가 본다 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · `[구현자 기입]` 다섯 필드 · trailer 5키 파싱 · `check-handoff.mjs --range HEAD~1..HEAD` 위반 0.<br>바뀐 `AGENTS.md` 셋에 비밀 · 일회성 정보 없음. `check-ui-thread` · `check-doc-inventory` · `check-test-budgets` · `check-product-naming` 통과 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 이벤트 연결을 다시 이을 때 서버가 답하지 않으면 30초가 아니라 45~74초 뒤에야 대화에 알린다 | AC14 · D-102 · §5 상태표 / VP-04 | 고침(구현자) | AC14 "연결을 30초 동안 되살리지 못하면 서버를 닫고 대화에 알린다". `event-hub.ts:58`은 `connect()`가 돌아온 뒤에만 30초를 보는데, 답 없는 시도는 침묵 45초(`:71`)가 지나야 돌아온다.<br>실제 CLI: 45.1초(두 버전). 가짜 연결: 28초 거절된 뒤 답이 없으면 74.1초 |
| D2 | 닫는 중인 폴더를 다시 열 때 서버가 답하지 않으면 30초가 지나도 까닭을 알리지 않는다 | AC6 · D-102 / VP-03 | 고침(구현자) | AC6 "폴더가 30초 안에 열리지 않으면 까닭을 알린다". `folders.ts:85-88`이 `closing`을 상한 없이 기다리고, `close()`의 `list` · `evict`(`:152-154`)에도 제한이 없다.<br>실제 CLI: 45.1초 뒤 서버가 닫혀야 풀린다. 가짜 서버(`evict`만 답 없음): 10분 뒤에도 기다린다 |
| N1 | plan 메타의 구현 주체는 Claude인데 `gemini`가 구현했다 | plan 메타 ↔ trailer | 불필요 | plan이 "사용자가 바꿀 수 있다"고 적었고, 검증이 다른 에이전트라 독립성을 충족한다 |

**D1 · D2 재현** — 임시 worktree의 시험이고 저장소에는 넣지 않았다.

1. 실제 CLI: AT-01의 `world` · `relay`로 서버를 띄우고 `folderIdleMs: 100`으로 폴더를 연 뒤 `release()`한다. 서버 pid에 `SIGSTOP`을 보내고 0.2초 뒤 중계를 끊었다 바로 잇는다. 같은 때 `folders.acquire(같은 폴더)`를 부르고, `signal`의 abort와 `acquire`의 실패까지 잰다.
2. 가짜 D1: 가짜 시계에서 `open`이 N초 동안 거절하고 그 뒤로는 답하지 않는다 — `lost`까지 N = 0 · 10 · 28초에 45.1 · 56.1 · 74.1초. 계속 거절하면 31.1초다.
3. 가짜 D2: `evict`가 끝나지 않는 클라이언트로 폴더를 쉬게 하고 60초 뒤 다시 `acquire`한다 — 31초 · 600초 뒤 모두 대기 중.

**구현자가 고칠 수 있는 근거**: 이어지지 않은 `connect()`를 `since + GIVE_UP_MS`에 끊고 `closing`을 기다리는 데 `READY_MS`를 걸어 봤다. 위 가짜 재현이 30.0초(세 경우)와 '제한 시간' 실패로 바뀌고 `v2/` 시험은 7파일 90 passed · 1 skipped다. 보호 시험 · AC · `gate.json`은 바꾸지 않아도 된다.

- 다음 턴에 할 일: D1 · D2를 고치고, 답 없는 재연결(처음부터 · 거절 뒤)과 끝나지 않는 `evict`를 가짜 시계의 UT로 더한다. 보호 사본에는 더하지 않는다.
- 0371의 `prototype.patch`는 `event-hub.ts` · `folders.ts`를 고치지 않으므로 이 수정과 겹치지 않는다.

### 못 본 것

- D1 · D2는 Linux에서만 재현했다. Windows에는 `SIGSTOP`이 없어 재지 않았다 — 코드는 OS로 갈라지지 않는다.
- pnpm 전역 설치와 8.3 짧은 이름은 plan §10의 선언 경계라 보지 않았다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 · D2(고침) · N1(불필요).
- INDEX: `verify/FAIL` · 다음 주체 Gemini · 라운드 2 · 대상 커밋 `dd55910e` — `git cat-file -t` = commit, `origin/main`의 조상이 아니다(PR #719 브랜치 해시, `main` 미병합).
- 후보 표: 없음.

---

## 판정 — verify 2회째: **FAIL**

게이트 PASS · head CI green이고 D1 · D2는 닫혔지만, 막는 발견 1(고침 구현자 1 · 설계자 0) — 닫는 중인 폴더를 다시 열면 30초를 두 번 세어 34~59초 뒤에야 까닭을 알린다. 다음 주체는 구현자(Gemini)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `1f1e2e77`(r2) · 설계는 verify 1과 같음 · 검증한 head `1f1e2e77` |
| 확장 창 | verify 2회째 — 창 안(마지막) · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` r2만) · 보호 시험 · `gate.json` 변경: 없음 · `Hook-Override` 0.<br>코드 변경은 `event-hub.ts` · `folders.ts`와 새 UT 2파일뿐이다 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 182 s / 600 s · 보호 시험 8/8 · pair 9/9 · 변이 159(red 158 · green 0 · SKIP 1) · 찾은 것 없음 |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 52706773084) · `handoff.yml`(52706773114) · `opencode-2x-windows.yml`(52706773093) 모두 success.<br>로그 관측(Windows): vitest 1,442파일 passed · 6 skipped(15,260 시험 passed) · `node --test` 1,580 pass · 0 fail · eslint 0 errors · 20 warnings.<br>실제 CLI 시험 13/13 · 2.x 어댑터 시험 9파일 120 passed · 커밋 186개 위반 0 |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 2회째 |

### 체크리스트

r2 diff와 그것이 닿는 경로를 봤다. 바뀌지 않은 파일은 verify 1의 관측에 게이트 재실행을 더한 것이다.

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ⚠️ 새 UT 6케이스가 D1 · D2의 입력을 30초 경계(29,999 / 30,000 ms)로 본다. 닫기가 끝난 뒤 준비가 늦는 경우는 아무 시험도 보지 않는다 → D3 |
| 2 | 시험이 production 경로에 들어간다 | ✅ 새 UT는 실제 `OpenCodeEventHub` · `OpenCodeFolders`를 부르고 연결과 클라이언트만 가짜다. D1 · D2는 실제 CLI 두 버전으로 따로 봤다(아래 재현 1) |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ `gate.json`은 verify 1과 같다. `equivalents` 0 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ⚠️ AC14 · D-102의 되살리기 30초는 지켜진다. AC6의 폴더 30초는 D3의 입력에서 어긋난다 |
| 5 | diff 실패 모드 | ❌ 부분 지연에서 D3. 그 밖은 결함을 찾지 못했다 — 연결된 뒤 마감 해제(`event-hub.ts:82`) · 기다리는 중 서버 종료 · 타이머 정리(`folders.ts:98-100` · `event-hub.ts:90-93`) |
| 6 | 역방향 탐색(`scan-surface.sh 943eb13..1f1e2e7`) | ✅ 값 export 미사용 0 · 형제 비대칭 0. 후보 둘(`OpenCodeFolderLease` · `OpenCodeHubItem`)은 타입이고 앱에 잇지 않는 것이 D-101이다 |
| 7 | 사람 실기 경계 | ✅ 없음 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · r2 다섯 필드 · trailer 5키 파싱 · `check-handoff.mjs --range HEAD~3..HEAD` 위반 0. 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 답 없는 재연결을 45~74초 뒤에 알리던 것 | verify 1 · AC14 | 닫힘 | 실제 CLI에서 30.0초(두 버전). 마감을 상수로 바꾼 변이와 해제를 뺀 변이가 새 UT에서 red |
| D2 | 닫기가 끝나지 않으면 상한 없이 기다리던 것 | verify 1 · AC6 | 닫힘 | 실제 CLI에서 30.0초에 '제한 시간'으로 실패(두 버전). 남은 겹침은 D3 |
| D3 | 닫는 중인 폴더를 다시 열 때 닫기 대기와 준비 대기가 30초를 따로 세어, 합쳐서 60초 가까이 까닭을 알리지 않는다 | AC6 · D-102 / VP-03 | 고침(구현자) | AC6 "폴더가 30초 안에 열리지 않으면 까닭을 알린다". `folders.ts:98-100`이 닫기가 끝나면 타이머를 지우고, `prepare()`(`:126-130`)가 30초를 새로 센다.<br>실제 CLI: 34.0초(두 버전). 가짜 서버: 닫기 5 · 20 · 29초 → 35 · 50 · 59초 |
| N2 | `folders.ts:91`에서 부른 쪽의 `signal`을 빼도 시험이 모두 통과한다 — 닫기를 기다리다 그만두는 입력이 없다 | 검증자 변이 | 불필요 | 지금 동작은 맞고, 게이트가 심는 핵심 자리의 변이가 아니다. D3을 고칠 때 UT 하나로 함께 잠그기를 권한다 |
| N3 | `TM-event-hub.ts:54-if1@verify1`이 SKIP | `verify2.json` | 불필요 | 54줄 원문이 D1 수정으로 바뀌었다. 같은 자리의 새 변이 `TM-event-hub.ts:54-if1`이 red다 |

**D3은 verify 1의 제안에서 이어진 것이다.** verify 1은 "`closing`을 기다리는 데 `READY_MS`를 걸어 봤다"고 적었고 r2가 그대로 옮겼다. 그때의 재현은 닫기가 끝나지 않는 경우만 봐서 두 대기의 합을 놓쳤다.

**재현** — 임시 worktree의 시험이고 저장소에는 넣지 않았다.

1. D1 · D2(실제 CLI): verify 1의 재현 1과 같다 — `SIGSTOP` 뒤 중계를 끊었다 잇고 같은 폴더를 `acquire`한다. `signal` abort 30,006 / 30,009 ms · `acquire` 실패 30,003 / 30,001 ms(2.4.6 / 2.6.7).
2. D3(실제 CLI): SIGTERM을 무시하는 MCP 하나를 두고 `folderIdleMs: 100`으로 폴더를 열었다 놓는다. 닫는 중에 다시 `acquire`하고, 닫기가 끝나 `plugin` 요청이 나가는 순간 서버에 `SIGSTOP`을 보낸다. 닫기 3,954 / 3,959 ms → 실패 33,954 / 33,960 ms.
3. D3(가짜 시계): `evict`가 N초 뒤에 끝나고 그 뒤 `plugin.list`가 답하지 않는다 — N = 0 · 5 · 20 · 29초에 30.0 · 35.0 · 50.0 · 59.0초.

**구현자가 고칠 수 있는 근거**: `acquire()`의 타이머를 `lease.ready()`까지 살려 두고 `waitSignal`을 넘겨 봤다. 재현 3이 네 경우 모두 30.0초로 바뀌고 `v2/` 시험(보호 사본 포함)은 10파일 123 passed · 1 skipped다. 보호 시험 · AC · `gate.json`은 바꾸지 않아도 된다.

- 다음 턴에 할 일: D3을 고치고, 닫기가 늦게 끝난 뒤 준비가 답하지 않는 경우를 가짜 시계의 UT로 더한다. 함께 기다리는 다른 대화의 준비는 끊지 않는다(plan §5 cancel).

### 못 본 것

- D1 ~ D3의 실제 CLI 재현은 Linux에서만 했다. Windows에는 `SIGSTOP`이 없다 — 코드는 OS로 갈라지지 않는다.
- D3을 고쳐 본 코드로 전체 게이트와 실제 CLI 재현은 돌리지 않았다. 다음 구현 턴의 게이트가 본다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 · D2 닫힘 · D3(고침) · N2 · N3(불필요).
- INDEX: `verify/FAIL` · 다음 주체 Gemini · 라운드 3 · 대상 커밋 `1f1e2e77` — `git cat-file -t` = commit, `origin/main`의 조상이 아니다(PR #719 브랜치 해시, `main` 미병합).
- 후보 표: 없음.

---

## 판정 — verify 3회째: **PASS**

게이트 PASS · head CI green · 막는 발견 0(구현자 0 · 설계자 0) — D3은 실제 CLI 두 버전에서 30.0초로 닫혔다. 종료하며 사람 실기는 없다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `7bc4e6c5`(r3) · 설계는 verify 1과 같음 · 검증한 head `7bc4e6c5` |
| 확장 창 | verify 3회째 — 창 밖 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` r3만) · 보호 시험 · `gate.json` 변경: 없음 · `Hook-Override` 0.<br>코드 변경은 `folders.ts`와 `folders.test.ts`뿐이다 |
| 게이트 | [`evidence/gate/verify3.md`](evidence/gate/verify3.md) — **PASS** · 313 s / 600 s · 보호 시험 8/8 · pair 9/9 · 변이 161(red 160 · green 0 · SKIP 1) · 찾은 것 없음.<br>같은 컨테이너에서 아래 재현을 함께 돌려 시간이 verify 2보다 길다 |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 52713957849) · `handoff.yml`(52713957863) · `opencode-2x-windows.yml`(52713957872) 모두 success.<br>로그 관측(Windows): vitest 1,442파일 passed · 6 skipped(15,266 시험 passed) · `node --test` 1,580 pass · 0 fail · eslint 0 errors · 20 warnings.<br>실제 CLI 시험 13/13 · 2.x 어댑터 시험 9파일 126 passed · 커밋 188개 위반 0 |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 3회째 |

### 체크리스트

r3 diff와 그것이 닿는 경로를 봤다. 바뀌지 않은 파일은 verify 1 · 2의 관측에 게이트 재실행을 더한 것이다.

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ✅ 새 UT가 닫기 0 · 5 · 20 · 29초 뒤 준비가 멈추는 입력을 29,999 / 30,000 ms 경계로 본다. 공유 준비 유지와 부른 쪽의 abort도 본다(`folders.test.ts`) |
| 2 | 시험이 production 경로에 들어간다 | ✅ 실제 `OpenCodeFolders`를 부르고 클라이언트만 가짜다. D3은 실제 CLI로 따로 봤다(재현 1) |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ `gate.json`은 verify 1과 같다. `equivalents` 0 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ✅ AC6 · D-102의 폴더 30초가 닫기와 준비를 합쳐 지켜진다. 그만둔 대화만 빠지고 준비는 이어진다(plan §5 cancel) |
| 5 | diff 실패 모드 | ✅ 결함을 찾지 못했다 — 닫기의 `list`가 멈춤 · 빈 목록이 이어짐 · 30초 직전 성공 · 실패 뒤 재시도 · 준비 중 서버 종료 · 이중 `release`(재현 2) |
| 6 | 역방향 탐색(`scan-surface.sh 3b4984c..7bc4e6c`) | ✅ 값 export 미사용 0 · 테스트 전용 0 · 형제 비대칭 0. 후보 하나(`OpenCodeFolderLease`)는 타입이고 앱에 잇지 않는 것이 D-101이다 |
| 7 | 사람 실기 경계 | ✅ 없음 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · r3 다섯 필드 · trailer 5키 파싱 · `check-handoff.mjs --range 3b4984c..7bc4e6c` 위반 0. 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D3 | 닫기 대기와 준비 대기가 30초를 따로 세던 것 | verify 2 · AC6 | 닫힘 | 실제 CLI에서 30,001 ms(두 버전, 고치기 전 34.0초). 준비에 넘기는 `waitSignal`을 `signal`로 되돌린 변이가 새 UT에서 red |
| N2 | 닫기를 기다리다 그만두는 입력이 없던 것 | verify 2 | 닫힘 | `signal`을 뺀 변이가 새 UT에서 red |
| N4 | 남은 시간 계산(`folders.ts:95`)을 `READY_MS`로 바꿔도, `finally`의 `clearTimeout`(`:125`)을 빼도 시험이 통과한다 | 검증자 변이 | 불필요 | 지금 동작은 맞고 게이트가 심는 변이가 아니다. 앞은 닫기가 잇달아 두 번 걸려야 달라진다. 뒤는 아무도 듣지 않는 abort만 남긴다 |
| N5 | Linux에서는 `servers.close()`가 1.0초에 풀리고 서버와 MCP는 3.1초(SIGTERM을 무시하는 MCP면 5.1초)에 사라진다 | 검증자 측정 · AC13 | 불필요 | r1부터 같고 plan §8이 이미 잰 값이다(Linux 3.1초 · Windows 1.4 / 1.6초). 배포 타깃은 Windows다(D-011). 남는 프로세스는 0개다 |
| N6 | `TM-folders.ts:90-if1@verify2`가 SKIP | `verify3.json` | 불필요 | 그 줄이 r3에서 바뀌었다. 같은 조건의 새 변이 `TM-folders.ts:104-if1`이 red다 |

**재현** — 임시 worktree의 시험이고 저장소에는 넣지 않았다.

1. D3(실제 CLI): verify 2의 재현 2와 같다 — SIGTERM을 무시하는 MCP를 두고 폴더를 닫는 중에 다시 `acquire`하고, `plugin` 요청이 나가는 순간 `SIGSTOP`을 보낸다. 닫기 4,066 / 4,075 ms → '제한 시간' 실패 30,001 / 30,001 ms(2.4.6 / 2.6.7). `SIGCONT` 뒤 다시 열면 356 / 535 ms에 열린다.
2. 가짜 시계: 닫기 0 · 5 · 20 · 29 · 29.9초 뒤 준비 멈춤, 닫기의 `list` 멈춤, 빈 목록 반복이 모두 30.0초에 실패한다. 닫기 20초 + 준비 9초는 29.0초에 성공하고 다음 `acquire`는 요청 0회다. 11 / 11 통과.
3. N5(실제 CLI): MCP 하나를 띄운 채 `servers.close()`를 부르고 그때의 PID가 모두 사라질 때까지 잰다 — 보통 3.1초 · SIGTERM 무시 5.1초(두 버전).

### 못 본 것

- D3의 실제 CLI 재현은 Linux에서만 했다. Windows에는 `SIGSTOP`이 없다 — `folders.ts`는 OS로 갈라지지 않고, 새 UT는 Windows 러너에서도 통과했다.
- SIGTERM을 무시하는 MCP의 종료 시간은 Windows에서 재지 않았다. Windows는 `taskkill /T /F`를 쓴다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음 — 앱에 연결하지 않는다(D-101).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D3 닫힘 · N4 ~ N6(불필요).
- INDEX: 행을 archive history로 옮겼다 · 대상 커밋 `7bc4e6c5` — `git cat-file -t` = commit, `origin/main`의 조상이 아니다(PR #719 브랜치 해시, `main` 미병합).
- 후보 표: 없음.

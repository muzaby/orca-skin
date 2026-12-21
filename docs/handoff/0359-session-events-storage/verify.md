# Verify — 0359-session-events-storage

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **FAIL**

head `20c6d5c6` 의 CI(`ci.yml`)가 red다 — 표 R 범위의 DB 시험 4파일 9케이스가 옛 페이로드(`payload.ev`)를 읽은 채 남았다. 고침(구현자) 1 · 고침(설계자) 0 · 다음 주체 구현자(Gemini).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 — 다른 모델: 예 |
| 대상 | 구현 커밋 `8344424c`(r1) · `20c6d5c6`(r1.1, 코드 무변경) · 설계 `5c677b6`(READY) · `f247c08`(ΔV1) · 검증한 head `20c6d5c6` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 만(`git diff 5c677b6 8344424` · `f247c08 20c6d5c` — 규범 행 0) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(`git log 53c385d..HEAD -- gate.json tests` = 설계 커밋 2) · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 177 s / 600 s · 보호 시험 6/6 · pair 8/8 · 변이 110(red 99 · green 11 = 동치 등록 11) · 찾은 것 0 |
| CI | `ci.yml` run `49721102500` **실패** — lint 0 error(20 warning) · typecheck `error TS` 0 · 가드 6종 통과 · `npm test` 테스트 파일 4 실패 / 1375 통과 / 5 skip · 케이스 9 실패 / 14500 통과. 스모크 2단계는 test 실패로 미실행(못 봄). 기준 `53c385d` 는 green. `handoff.yml` run `49721102588` 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 아님 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ✅ AT-01 ↔ AC1(7 시나리오 골든 · `event` 키 · `ev` 없음) · IT-01 ↔ AC2(받은 갱신 열 = 저장 ACP 열) · IT-02 ↔ AC3(타입) · AT-02 ↔ AC4 · VP-06/07/08 UT ↔ §10-B/C/D 칸. 게이트 pair 8/8 |
| 2 | 시험이 production 경로에 들어간다 | ⚠️ AT-01·IT-01 은 실제 처리기·송신기·수신기·기록기를 조립하고 DB 만 가짜(D-008). 실제 SQLite 수신 경로(`persistence-receiver*.test.ts` · `writer.background-turn`)는 CI 에서만 돌고 지금 red — D1 |
| 3 | AC마다 핵심 자리 · 인용 · 동치 근거 | ✅ AC1 → C5~C8 · AC2·AC6·AC7 → C1~C4 · AC8 → C5~C7, 인용이 §10-B~D 칸과 맞다. AC3(컴파일러)·AC4(문서)·AC5(회귀)는 런타임 자리 없음. 동치 11 중 `sender.ts:381-and2`·`433-and3`·`writer.ts:393/394-ternary2` 를 원문(`persistence-sender.ts:379-397·427-436` · `writer.ts:388-395`)으로 대조 — 근거 성립 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ⚠️ 송신기 → 수신기 → 기록기 경로는 AT-01 골든으로 성립. D-007(사용량 = `usage_update` 먼저)은 `persistence-receiver.ts:104-110` 에 있으나 그 DB 시험(SD-05′)이 `usage_update` 없는 표본으로 red — 실 DB 동등성은 D1 수정 뒤에 확인된다 |
| 5 | diff 실패 모드 | 저장 실패 → `fail(turnKey)`·false(`persistence-receiver.ts:111-114`) 유지. 처리기 모음 무한 누적은 U6(`retire`)·꺼낼 때 비움으로 닫힘(§12). 실 DB 의 영수증·산출물 확인 응답 경로는 D1 의 red 시험이 덮는 자리라 지금 미확인 |
| 6 | 역방향 탐색(`scan-surface.sh 53c385d..20c6d5c`) | ✅ 1a `sessionEventTypeOf` · 2 `acpTaskToolCall` 은 같은 파일 production 참조 있음(`persistence-sender.ts:377` · `acp-content.ts:238·251·266·323`) — export 만 남는 것. `SessionEventAcpValues`·`SessionEventOoValues` 는 타입 표(IT-02 대상). 나머지는 testfixture·기존 심볼. 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ✅ 없음 — 실 DB 경로는 CI·Node ABI 로컬(`npm rebuild better-sqlite3`)로 기계 확인 가능 |
| 8 | 운영 산출물 | ⚠️ trailer 파싱 · 보드 형식은 `handoff.yml` 통과. `[구현자 기입]` 다섯 필드 있음. 다만 게이트 결과 칸이 "SQLite DB 테스트는 CI 에서 실행"이라 적고 IMPL_DONE 으로 넘겼으나 그 CI 는 r1 커밋부터 red(`8344424` gate job failure) — D1 에 포함. 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 데이터 호스트 DB 시험 4파일 9케이스 red — 표 R 이 옮기라 한 시험이 옛 `payload.ev` 를 읽거나(`persistence-receiver.response-boundary.test.ts:37` · `persistence-receiver.turn-failure.test.ts:42-47·69` · `writer.background-turn.test.ts:53` · `persistence-receiver.test.ts:498·518-519`) 사용량 표본에 `usage_update` 가 없다(`persistence-receiver.test.ts:568-580` SD-05′ — D-007) | CI `ci.yml` · plan §11 표 R(`persistence-receiver*.test.ts` · `writer*.test.ts`) | 고침(구현자) | CI 로그 + 로컬 재현: `cd app && npm rebuild better-sqlite3 && node node_modules/vitest/vitest.mjs run src/data/app/data-host/persistence-receiver.response-boundary.test.ts src/data/app/data-host/persistence-receiver.test.ts src/data/app/data-host/persistence-receiver.turn-failure.test.ts src/data/features/history/writer.background-turn.test.ts` → 9 failed / 13 passed |

> 시험을 세션 이벤트 표본으로 옮긴 뒤에도 red 가 남으면 그것은 production 결함이다(산출물 확인 응답 `null` · 사용량 미기록 · 실패 영수증 연결). 옮길 때 옛 이벤트 → 세션 이벤트 해석기를 만들지 않는다(§11 표 R 아래 문장).

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1.
- INDEX: `verify` · **FAIL** · 다음 주체 **Gemini** · 라운드 2 · 대상 커밋 `8344424c`(r1) · `20c6d5c6`(r1.1) — 브랜치 해시, `origin/main` 미병합(`git merge-base --is-ancestor` = 1 · `git cat-file -t` = commit).
- 후보 표: 없음.

## 판정 — verify 2회째: **PASS**

head `4d75c3df`(r1.2 — D1 시험 이전)에서 게이트 PASS · CI green · 고침 0. 다음 주체 없음 — 종료.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 — 다른 모델: 예 |
| 대상 | 구현 커밋 `4d75c3df`(r1.2 — 시험 4파일만) · 설계 `5c677b6` · `f247c08` · 검증한 head `4d75c3df`(검증 트리 `6f984093` = r1.2 + verify 1 문서). 시작 브랜치가 r1.2 를 먼저 받아 verify 1 커밋을 그 위로 리베이스했다 |
| 확장 창 | verify 2회째 — 창 안 · ΔV로 다시 열린 노드: 없음 |
| 기준선 | r1.2 가 바꾼 plan·`gate.json`·보호 시험: 없음(`git show --stat 4d75c3df` = `app/src/data/**` 시험 4) · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 142 s / 600 s · 보호 시험 6/6 · pair 8/8 · 직전 red 재실행 99(red 99 · green 0) · 새 변경 줄 변이 0(생산 코드 무변경) · 회귀 0 · 찾은 것 0 |
| CI | `ci.yml` run `49727182887` **통과** — lint 0 error(20 warning) · typecheck `error TS` 0 · `npm test` 파일 1379 통과 / 5 skip · 케이스 14509 통과 · 호스트 기동·preload 스모크 OK. `handoff.yml` run `49727182818` 통과 |
| review 필요 | 불필요 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1~3 | pair ↔ 설계 · 핵심 자리 · 동치 | ✅ verify 1 판정 그대로 — r1.2 는 생산 코드·`gate.json`·보호 시험을 바꾸지 않았다. 동치 11 은 이번 게이트에서 재실행 대상이 아니다(직전 red 99 만 재실행) |
| 2·4 | 실 DB 경로 · D-007 | ✅ D1 의 4파일이 세션 이벤트 표본으로 옮겨져 통과 — 로컬 Node ABI `vitest run` 4파일 22 통과 · CI 통과. SD-05′ 는 `usage_update` → idle 순서(`persistence-receiver.test.ts:599-600`)로 D-007 을 실 DB 에서 잠근다 |
| 5 | r1.2 diff 실패 모드 | ✅ 단언 약화 없음 — 읽는 키만 `ev` → `event`·`oo` 로 바꿨다. 산출물 시험의 도구 시작 탐색은 표본 `artifact` 의 3번째 프레임(`session.tool` in_progress, `contract-persistence.testfixture.ts:879-889`)에 맞아 `startedAt` 이 −1 로 빠지지 않는다. 시험 안 해석기 없음(§11) |
| 6 | 역방향 탐색 | ✅ 생산 코드 변경 없음 — verify 1 결과 그대로 |
| 7 | 사람 실기 | ✅ 없음 |
| 8 | 운영 산출물 | ✅ r1.2 trailer 파싱·보드 형식 `handoff.yml` 통과. r1.2 는 `[구현자 기입]`·INDEX 를 갱신하지 않았다 — 이번 PASS 로 행을 archive 로 옮겨 닫는다(막지 않음) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | verify 1 의 DB 시험 9 red | CI | 닫힘 | r1.2 `4d75c3df` · CI run `49727182887` · 로컬 4파일 22 통과 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 닫힘.
- INDEX: 0359 행을 [archive history](../../archive/handoffs/INDEX-history.md)로 옮김 — 대상 커밋 `8344424c`(r1) · `20c6d5c6`(r1.1) · `4d75c3df`(r1.2), 브랜치 해시 · `origin/main` 미병합(`git merge-base --is-ancestor` = 1 · `git cat-file -t` = commit).
- 후보 표: 없음.

# Verify — 0363-acp-background-facts

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

게이트 PASS · head CI green · 고침 0(구현자 0 · 설계자 0). 사람 실기가 없어(비UI · §7) 다음 주체 없이 보드 행을 archive 로 옮긴다. 이어지는 일은 0364 READY 설계다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(r1 · r1.1 `gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `6e47951`(r1) · `d0f4e7b`(r1.1 — 보고만) · 사본 `f730aaa` · 설계 `a27ac07` · ΔV1 `ad5382f` · 검증한 head `d0f4e7b` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`6e47951` 은 `[구현자 기입]` 다섯 행, `d0f4e7b` 는 r1.1 절만) · 구현 커밋의 `tests/`·`gate.json` 변경 0 · ΔV1 은 AT-01 원본 셋 + 사본 셋 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 193 s / 600 s · 보호 시험 12/12 동일 · pair 14/14 · 변이 70(red 70 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `50952425485` **통과**(PR #719 병합 커밋 = `d0f4e7b` + main) — lint 0 error(20 warning) · vitest 파일 1405 통과 / 5 skip · 케이스 14641 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `50952425320` 통과 |
| review 필요 | 불필요 |

- `TM-backgroundStore.ts:131-candidate3` 은 요약이 `tests 0ms` 라 직접 재현했다 — `--bail` 없이 `AssertionError` 로 실패하고, 변이 없는 트리는 같은 명령에서 3회 모두 17/17 이다. red 는 단언 실패다.

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ✅ AT-01 은 기록 요청 모양 · DB 행 · 행 키 · 창 통지 · 패널을 골든과 대조(AC1) · AT-02 는 소스·문서 스윕(AC2) · ST-01 세 사례는 §5 상태표의 턴 중/쉬는 중 · 채널 내림 · 늦은 알림 · 관찰 실패(AC3)<br>IT-04 는 §3-1 타입 동등(AC4) · IT-01~03 은 AC5~AC7 의 차례 · 세션. 규칙 칸의 나머지 분기(빈 세션 id · 턴-스코프 던짐 · 값 없음 · 잊은 세션)는 UT 에 입력이 있다 |
| 2 | production 경로 | ✅ IT-01 은 SDK 만 흉내 내고 실물 `ClaudeAdapter`, IT-02 는 실물 `openCodeChannel` + 서버 흉내, AT-01 은 실물 어댑터 → 처리기 → 제어기 → 송신기 → 수신기 → `BackgroundTaskQueries` → 패널 store. IT-03 만 채널을 흉내 내는데 대상이 어댑터의 감싸개다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C18 좌표가 head 의 해당 줄과 맞고 AC1 · AC3~AC8 이 핵심 자리를 갖는다. AC2(정적 스윕) · AC9 · AC10(회귀)은 §10 대로 자리가 없다 · M1~M11 red · 등록 동치 0<br>§10 census 두 벌 재실행: 검색 43 · 46줄, 둘 다 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ✅ D-038 `claude/adapter.ts:1141` · `:1252` · `channel.ts:911-913` · D-039 헬퍼의 값마다 `try` · D-040 `session-runtime.ts:1362-1373` · D-041 `:1144-1148` + `:960-964` · D-042 `routedExtension` · D-043 `background-fact-event.ts` 하나를 송신기·수신기·창이 쓴다<br>창 소비자 둘(`backgroundStore.ts:119` · `nativeResourceState.ts:235`) 모두 `backgroundFactOf` 로 바뀜 — 채널 구독자는 이 둘뿐(grep) |
| 5 | diff 실패 모드 | ✅ 관찰 실패 → `finishPump` 가 신호를 끊어 같은 메시지의 뒤 값은 그림자로만 간다(기준도 첫 던짐에서 멈춤) · 내린 채널의 늦은 값 기록 없음 · 닫힌 OpenCode 채널은 묶음과 사실을 함께 버림 · 기록 요청 실패는 커밋 콜백 없음(기존) · 오류에 원문 없음(ST-01)<br>출력은 값마다 알림 1(§14). 턴-스코프 차이는 D1 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh e266741..HEAD` 의 값 export 후보는 이 diff 가 만들지 않은 기존 이름이고, 새 모듈 둘의 export 는 모두 프로덕션 소비자가 있다. 새 테스트 전용 이름은 표본 `providerValueClient` 하나 · 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ✅ 없음 — 화면 변화 0, 패널 상태는 AT-01 골든이 본다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드(r1 · r1.1) · trailer 파싱 5키 · `handoff.yml` 통과 · INDEX 자리표시자 · `AGENTS.md`·`CLAUDE.md` 변경 0 · 현재 상태 문서 셋(D-035)이 코드와 맞다 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 턴-스코프 소비에서만 기준과 다르다 — 관찰자가 던진 뒤 같은 메시지의 나머지 값도 관찰자에 가고, 턴 취소 뒤 온 값은 그림자로만 간다 | 체크리스트 5 · D-041 · §10 C11 | 불필요 — plan 이 적은 규칙("다음 묶음에서 그 오류" · "신호 aborted → 그림자만") 그대로다 | 실제 두 어댑터는 `pushTurn` 이 있어(`claude/adapter.ts:1348` · `channel.ts:979`) pump 길로 간다. 턴-스코프는 사실을 내지 않는 mock 뿐이다. 코드 읽기로 판정했고 실행으로 재현하지 않았다 |
| D2 | D-011 "Claude 구현"인데 구현자는 `gemini` | 체크리스트 8 · D-011 | 불필요 — 맡을 에이전트는 사용자가 정한다(`docs/handoff/AGENTS.md` §역할). 0362 D2 와 같다 | 커밋 `f730aaa` · `6e47951` · `d0f4e7b` trailer |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: OpenCode 실제 CLI 통합(CI 에서도 1 skipped — 실행 파일 없음) · DB 시험의 로컬 실행(이 컨테이너의 better-sqlite3 가 Electron ABI 라 28 failed, 전부 모듈 로드 오류). DB 시험은 위 CI 가 통과로 덮는다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 · D2.
- INDEX: 0363 행을 archive history 로 옮김 · H5 후보 행의 0363 표기를 PASS 로. 대상 커밋 다섯은 `git cat-file -t` = commit 이고 `git merge-base --is-ancestor <hash> origin/main` 거짓이라 브랜치 해시로 적었다.
- 후보 표: 새 행 없음(OpenCode 복구 감싸개 행은 설계 턴이 이미 올렸다).

# Verify — 0356-acp-background-updates

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 게이트·head CI 모두 green 이고 발견 D1~D3 은 선언 경계·환경·비규범 차이라 막지 않는다. 다음 주체 없음 — 사람 실기 없음.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, r1 trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `43356306`(r1) · 설계 `30a4b3f8`(READY) · 검증한 head `43356306` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff 30a4b3f 4335630 -- plan.md`) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(같은 범위 `tests/`·`gate.json` diff 0) · `check-handoff.mjs --overrides --range 986558c..4335630` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 85 s / 600 s · 보호 시험 6/6 · pair 8/8 · 변이 60(red 60 · green 0 · SKIP 0) · 찾은 것 0 · `dirty: false`. 0355 D1 의 root 원인을 피해 처음부터 비-root(`verifier`) 복제 트리(같은 head)에서 실행 |
| CI | head `43356306`(PR #676) `CI` run 49487582551 **통과** — 가드 · lint 0 error · 20 warning(전부 renderer, 이번 변경 밖) · typecheck · vitest 1366 파일(1361 통과 · 5 skip) · 14449 케이스(14439 통과 · 1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트·preload 스모크 OK. 새 시험 4 파일(AT-01 실제 CLI · IT-01 · IT-02 · AT-02) 통과. `Handoff protocol` run 49487582705 통과 |
| review 필요 | 불필요 — 회귀(게이트)·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 은 AC1 Then 절(터미널 하나 · 알린 뒤 목록 · 명령 패치 · 도구 참조 · 하위 세션 없음 · exitStatus 가 빈 목록보다 앞)을 실제 CLI 로, ST-01 은 SD-01 전이, IT-01·IT-02 는 셸·에이전트·워크플로·OpenCode 경계를 단언한다. 표 U1 ①~⑦·U2 는 `acp-content.background.test.ts`·`acp-lifecycle.test.ts` 에 있다(VP-08 41 passed) |
| 2 | production 경로 | ✅ IT-01 은 `ClaudeAdapter.openChannel`(SDK 만 흉내), IT-02 는 실제 `openCodeChannel`, AT-01 은 번들 CLI + 가짜 끝점. `acpContent.background` 의 production 호출자는 `claude/adapter.ts:1236` · `opencode/v1/channel.ts:802` 둘이고 둘 다 같은 신호의 `map` 앞이다. 나머지 `map` 호출(`adapter.ts:1248·1274`)은 공급자 이벤트가 없는 요약·오류 경로 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C11 좌표가 head 코드와 맞고(`acp-content.ts:104-107…420` · `acp-lifecycle.ts:66-67·144-146` 직접 대조) 인용이 D-004~D-007 원문과 맞다. 항 변이 56 + 등록 M1~M4 모두 red · `equivalents` 0 — 좌표 정정 불필요 |
| 4 | ACTIVE Decision · Product/UX | ✅ 하네스 `task_*`·`background_tasks_changed` → 공급자 이벤트 → `background()`(종류 · 터미널 · 합성 도구 호출 · 목록) → `lifecycle.apply({kind:'background'})` → `state_update.background`. 창 쪽 `onProviderEvent` 길은 diff 밖(그림자, D-001). `capabilities.cancel` 을 싣는 자리 0(D-003), 출력 필드 0(D-002) |
| 5 | diff 실패 모드 | ✅ 순서: 스냅숏이 `task_started` 보다 먼저면 터미널을 명령 없이 알린 뒤 패치(`acp-content.ts:166-181`) · 끝 신호 없이 빠지면 빼기 전 `exitStatus`/`cancelled`(`:272-278`) · 닫힌 뒤 신호 무시(`acp-lifecycle.ts:111`) · 세션 확정 전 목록은 `send` 가 모은다. 공유 `out` 은 호출마다 새 배열로 바꿔 끼워 앞 반환값을 건드리지 않는다. 못 본 것: 같은 `task_id` 로 다시 도는 작업(SDK `run_id`)의 재알림 — 재현 입력 없음 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 30a4b3f..4335630` — 1a 값 export 0. 2) `acpTaskToolCall` 은 같은 파일 `background` 가 쓴다(스크립트는 파일 밖 참조만 센다) · `buildTurnContent` 는 이번 diff 밖의 기존 함수. 3) 형제 비대칭 없음 |
| 7 | 사람 실기 | 없음 — 실제 CLI 시험(VP-01·VP-03)은 Claude 번들 CLI 로 돌고 OpenCode 5 사례는 CLI 부재로 건너뛴다(D2) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 채움 · trailer 5키 파싱 정상(`git log -1 --format='%(trailers:only=true)' 4335630`) · `Handoff protocol` 통과 · 바뀐 `AGENTS.md` 없음 · ADR-024 결정·포기·invariant 절과 `docs/INDEX.md`·`decisions/README.md` 행 있음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | OpenCode 백그라운드 하위 세션 `subagent:call-task` 는 목록에 들었다 빠지는 동안 자기 `state_update` 를 한 번도 받지 않는다(IT-02 장면 기록: 소개 → 목록 → 완료 알림 → 빈 목록) | ACP prompt-lifecycle "A background child session keeps reporting its state" | 불필요(선언 경계) | plan §13 "하위 세션 상태는 0351 대응 그대로". ACP 의 빼기 전 끝 MUST 는 터미널·도구 호출만 든다("When a terminal exits or a tool call ends") — 0356 의 위반 아님 |
| D2 | 게이트·CI 의 VP-03 5 skip | `verify1.md` VP-03 · CI 로그 | 불필요(환경) | OpenCode CLI 부재 `describe.skipIf(!executable)`(`opencode-acp-port.cli…:259` · `opencode-acp-content.cli…:232`) — r1·0355 와 같은 수, Windows CI 도 skip |
| D3 | 구현자가 §11 밖으로 `ui-thread-rules.mjs` `ALLOWED.n.e2e` 에 AT-01 사본을 등록 | `[구현자 기입]` 발견 | 불필요(근거) | 보호 시험 사본이 실행 위치 가드를 통과하려면 필요한 등록이고 규범 행 변경이 아니다 · CI `check-ui-thread` 통과 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3(모두 불필요).
- INDEX: 행을 [`INDEX-history.md`](../../archive/handoffs/INDEX-history.md) 로 옮김 · `verify` · `PASS` · 다음 주체 `—` · 라운드 1 · 대상 커밋 `30a4b3f8`·`43356306` — `git cat-file -t` commit, `origin/main` 미병합(PR #676 브랜치).
- 후보 표: 없음(0356 D-003 "백그라운드 제어" 행은 그대로 — 0356 PASS 로 착수 조건 충족).

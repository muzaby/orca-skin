# Verify — 0342-sdk-update-0-3-337

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

게이트 PASS · head CI green · 막는 발견 0(고침 구현자 0 · 설계자 0) — 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴과 같은 에이전트, 다른 모델: 예 |
| 대상 | 구현 커밋 `c9d43f6d`(r1) · 설계 `69df2f0d` · 검증한 head `c9d43f6d` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`git diff 69df2f0 c9d43f6 -- plan.md`는 `[구현자 기입]`만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · 이 범위의 `Hook-Override` 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 43 s / 600 s · 보호 시험 4/4 동일 · pair 7/7 · 변이 22(red 22 · green 0 · SKIP 0) · 찾은 것 없음 |
| CI | head `c9d43f6d`의 GitHub Actions(PR 이벤트): `CI / gate` success · `Handoff protocol / protocol` success.<br>`CI` 로그 관측: vitest **1,284 passed · 3 skipped (1,287 파일)** · 13,942 passed · 1 expected fail · 4 skipped · eslint 0 errors · 20 warnings · `node --test` 1,548 pass · fail 0 · `smoke-hosts` OK · `smoke-preload` OK.<br>구현 턴이 넘긴 두 항목 확인: `claude-input.cli.integration.test.ts` 8 tests ✓ · 보호 시험 4파일(9 tests) ✓ |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ✅ AT-01 = pin·잠금·설치본·`--version` 판 대조 · AT-02 = 표 12행·별칭 4·Haiku를 실 CLI 요청 effort와 대조 · AT-03 = (a)~(e) telemetry `contextWindow` · ST-01 = plan→default 전환·effort `[high,low,low]`·spawn 1. UT는 §10-B 분기 1~7(`adapt.test.ts` 새 describe 9건) · §10-C 응답 폐기·거부 전파(`adapter.live-control.test.ts` +2) · §10-A 입력(`model-effort.test.ts`) |
| 2 | 시험이 production 경로에 들어간다 | ✅ AT-03·ST-01은 `new SessionRuntime(new ClaudeAdapter())`(`claude-context-window…:185` · `claude-live-channel…:176`) → 실제 `adaptExecutionConfig` → 번들 CLI(루프백 API). SDK·어댑터 mock 없음. UT의 SDK mock은 VP-07 범위 안이고 ST-01이 실 SDK로 같은 경로를 덮는다 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ C1 `model-effort.ts` ↔ AC2/D-002·D-003 · C2 `adapt.ts` ↔ AC3/D-004 · C3 `adapter.ts:1150-1200` ↔ D-005(ST-01). AC1은 판 선언이라 변이 자리 없음(plan 선언). `equivalents` 없음 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ✅ D-001 `app/package.json:35` `0.3.337` exact · D-002/003 `model-effort.ts:18,38` · D-004 `adapt.ts:136-139`(조립 env)·`:149-152`(상속 env)·`:163-173` — 두 실행 경로가 같은 함수를 지난다(`adapter.ts:447` 단발 · `:706-718` 대화) · D-005 `adapter.ts:1193-1195` `await` 후 `undefined`, 호출자 `session-runtime.ts:1040`·`coordinator.ts:126`의 `await`가 거부를 받는다 · D-006 smoke 삭제, 남은 참조는 보호 시험 주석 2줄뿐(`rg smoke-effort-sdk`) |
| 5 | diff 실패 모드 | ✅ 사용자 값 덮어쓰기: 조립 env·settings env·상속 env 셋 모두 대소문자 무관 검사 후 사본에만 더함(UT 2·3·4·6b·6c) · 원본 env·`process.env` 변이 없음(UT 1·6a) · 동시 세션: spawn마다 새 객체, 공유 상태 없음 · 권한 모드 거부: 삼키지 않음(M3 red) · 늦은 응답 누출 없음(M4 red). 미측정 경계(게이트웨이 모델 탐색 · 빈 문자열 사용자 값)는 plan §10 선언 경계 2·3 그대로 |
| 6 | 역방향 탐색(`scan-surface.sh 2d2da0a..c9d43f6`) | ✅ 새 export `CUSTOM_MODEL_CONTEXT_WINDOW`·`MAX_CONTEXT_TOKENS_ENV`는 `adapt.ts:28` 프로덕션 import. 1a·2 목록의 나머지 항목(`CLAUDE_UNLISTED_EFFORT` · `classifyContextModel` 등)은 이 diff 전부터 있던 것이고 같은 파일 안에서 쓰인다 · 형제 비대칭 0. census 3종 head 재실행 미분류 0 — B 16줄·제외 1 · C 15줄·제외 2 · A 34줄·운반 30(좌표는 N1) |
| 7 | 사람 실기 경계 | ✅ 없음 — 모델 요청은 루프백 흉내 API, 창·effort·모드는 실 CLI 시험이 본다 |
| 8 | 운영 산출물 | ✅ INDEX 행 IMPL_DONE·다음 주체 하나 · `[구현자 기입]` 다섯 필드 채움 · trailer 파싱 7키(`git log -1 --format='%(trailers:only=true)' c9d43f6`) · `protocol` CI success · 바뀐 `AGENTS.md` 없음 · 지운 `smoke-effort-sdk.mjs`의 소비처 0 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| N1 | plan §10-A의 "TO-BE 좌표(시운전)"가 head보다 한 줄 뒤다(`18-30,34,…,61` ↔ head `17-29,33,36-39,42-43,50,52,54-55,57,60`) | census A 재실행(plan 좌표 → `불일치` · 목록만 5) | 불필요 | 좌표 메모일 뿐 판정 입력이 아니다 — head 좌표로 다시 세면 34줄·운반 30·미분류 0. C1 `1-61`은 파일 전체(62줄, 마지막 줄 `}`)를 덮는다 |
| N2 | 구현 보고 발견 ② "저장소 전역 prettier 드리프트"(로컬 경고 99 · `--fix` 79) | `[구현자 기입]` 발견 | 불필요(범위 밖) | head CI(Windows) eslint는 0 errors · 20 warnings — 로컬 리눅스 수와 달라 이 handoff 결함으로 재현되지 않는다. 후보 표에 올리지 않는다 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: N1·N2(불필요).
- INDEX: 0342 행을 [`INDEX-history`](../../archive/handoffs/INDEX-history.md)로 옮김 — 대상 커밋 `c9d43f6d`는 `git cat-file -t` = commit, `git merge-base --is-ancestor c9d43f6d origin/main` = 아님(PR 브랜치 해시, `main` 미병합).
- 후보 표: 변경 없음 — D-007·D-008 행은 설계 턴이 올린 그대로 둔다.

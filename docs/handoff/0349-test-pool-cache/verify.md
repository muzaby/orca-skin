# Verify — 0349-test-pool-cache

> `docs/handoff/0349-test-pool-cache/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴과 같은 에이전트, 다른 모델: 예(구현 세션 `get_session` 의 모델과 다름 — 0349 구현 커밋 `5575874`·`2d20042` 은 그 세션 생성 1~6분 뒤 커밋) |
| 대상 | 구현 커밋 `5575874`(보호 시험 사본) · `2d20042`(r1) · 설계 `eb8943f` · 검증한 head `70b4e66` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff 0b0fd11 70b4e66 -- plan.md`) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(사본 2파일 원본과 `cmp` 동일) · `check-handoff.mjs --overrides` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 3 s / 600 s · 보호 시험 2/2 · pair 5/5 · 변이 16(red 16 · green 0) · 찾은 것 0 |
| CI | head `70b4e66` GitHub Actions `CI`(run 48924237726, windows) **통과** — lint 0 error·20 warning(바뀐 파일 밖 renderer·probe) · typecheck · vitest 1308 파일 통과/4 skip · 14139 케이스 통과 · `node --test` 1575/1575(fail 0) · 호스트·preload 스모크 통과. `Handoff protocol`(run 48924237733) 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 6건이 AC1~AC5(내용만 바꾼 파일 지난 분류 · 시각만/크기만 → 다시 가름 · 지문 다름 · JSON 아님·쓰기 불가 · 더함·지움)를 관측으로 단언. IT-01 은 실제 vitest 실행 → 캐시 항목 = 시험 파일 전부 · 사유 = 소스 분류 · plain node 재실행이 다시 쓰지 않음(AC6). UT 칸 1~4 의 입력이 §10 표 분기마다 있다(`test-pools-cache.unit.test.mjs`) |
| 2 | production 경로 | ✅ IT-01 이 `node_modules/vitest/vitest.mjs run` 을 띄워 묶인 `vitest.config.ts:31` → `partitionTestFiles` 를 지난다. 이 환경에서 손으로 재현: 캐시 지운 뒤 vitest 1회 → `node_modules/.cache/orcinus-orca/test-pools.json` 154,680 B 생성 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1 `test-pools.mjs:80-177` 이 캐시 블록·`partitionTestFiles` 를 덮고 cite 가 D-002~D-004·AC1~AC5 와 맞다. 동치 등록 0 |
| 4 | Decision · Product/UX | ✅ 구현 diff(`5d59486..70b4e66 -- test-pools.mjs test-pools.d.mts`)가 plan 목록 A 와 줄 단위 동일. D-002 열쇠(size·mtimeMs·판·지문) · D-003 자리 · D-004 실패 삼킴·바뀐 것 있을 때만 rename · D-005 readdir 매번·스위치 없음 |
| 5 | diff 실패 모드 | ✅ 동시 실행: 임시 파일 rename(Windows 막힘은 삼킴) · 항목 수 같아도 더한 파일은 캐시에 없어 `changed` · `mtimeMs` 소수는 JSON 왕복에서 보존 · 크기·시각 보존 내용 변경은 plan §5 선언 경계(unit 가드가 막음). 아래 D1(불필요) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh` 는 `app/src` 만 본다 — 범위 밖 `app/scripts` 를 직접 봤다: 새 export 4개 중 `POOL_CACHE_FILE`·`poolRulesFingerprint`·`readPoolCache`·`reusablePoolEntry` 모두 `partitionTestFiles` 가 쓴다 · 소비처는 `vitest.config.ts` 하나(plan §8 전수와 같음) |
| 7 | 사람 실기 | 없음 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 5필드 · trailer 파싱(`git log -1 --format='%(trailers:only=true)' 2d20042` 6키) · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 게이트 찾은 것 | `verify1.json` | — | 0건 |
| D1 | UT 칸 2 의 임시 폴더(`withFile`·`'파일 없음'` 의 `tempApp()`)를 지우지 않는다 — `dirs` 배열은 모으기만 한다 | 체크 5 · `test-pools-cache.unit.test.mjs:34-45` | 불필요(근거) | 판정·AC 와 무관한 시험 위생(OS 임시 폴더 · 실행마다 7개). `node:test` 스크립트 시험이라 `check-test-budgets` 의 정리 규칙(`*.test.ts`) 밖 |
| D2 | 구현 보고 발견 (2): plan §8 의 "Node 22.15.1 기준선 red 2건"이 이 환경(Node 22.23.5)에서 재현되지 않음 | `[구현자 기입]` | 불필요(근거) | 환경 차이 기록. VP-04 는 이름 거르기라 영향 없음 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 기록.
- INDEX: 0349 행을 archive history 로 옮김(PASS) — 대상 커밋 `2d20042`(`git cat-file -t` = commit · `origin/main` 조상 아님 → PR 브랜치 해시로 표기).
- 후보 표: 없음.

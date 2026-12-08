# Verify — 0341-test-boundary-isolation

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

게이트는 PASS지만 고침(설계자) 1(D1 처분표 대상 ↔ ESLint 레이어 모순)과 고침(구현자) 1(D2 C3 핵심 자리 미측정·생존 2)이 있어 설계자가 먼저 정정한다 — 다음 주체 Claude(설계).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴과 같은 에이전트, 다른 모델: 예 |
| 대상 | 구현 커밋 `0a8f2322`(r1.2) · 설계 `ddcf754` · 검증한 head `0a8f2322` |
| 확장 창 | verify 1회째 — 창 안 · ΔV로 다시 열린 노드: 없음 |
| 기준선 | plan 규범 행 변경: 없음(`git diff -U0 ddcf754..HEAD -- plan.md` 덩이는 `:494`·`:498~` `[구현자 기입]`뿐) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `6c2c5da7..HEAD` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 312 s / 600 s · 보호 시험 4/4 · pair 12/12 · 변이 85(red 85 · green 0) · 찾은 것 없음. 단 C3 `inRound 0`(D2) |
| CI | head의 GitHub Actions: 볼 수 없음 — `check-runs`·`actions/runs?head_sha=0a8f2322` 0건(브랜치에 PR 없음, `ci.yml`은 main push·PR만). 로컬 대응: 가드 6종 rc=0 · `eslint .` 0 error·129 warning · `typecheck` rc=0 · vitest 1,283파일 13,922케이스 중 8 failed(D6 기준선) · `node --test` 1,534/1,534 · `electron-vite build`+`smoke-hosts`+`smoke-preload` OK |
| review 필요 | 불필요 |

보호 시험 사본 3개(`app/scripts/test-boundary{,-runtime,-wiring}.test.mjs`)는 `cmp`로 원본과 동일하고, AT-01은 사본 = 원본이다.

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ IT-01 판정표 ↔ §10 규칙 칸 · ST-01 ↔ §5 상태표(본문·훅·수집·afterAll·삼킴) · AT-01 ↔ AC4·AC5·AC7·AC8. 등록 변이 M1~M10 모두 지정 계약 시험이 red(`verify1.md` 변이 표) |
| 2 | production 경로 | ✅ ST-01이 실제 `vitest.config.ts` → `vitest-setup.mjs`로 돈다. 계약 시험은 생산 쪽 제품 출력 = 표본(깊은 같음) |
| 3 | 핵심 자리·인용 | ⚠️ C1·C2·C4 inRound 18·45·12 전부 red. **C3 inRound 0** — 새 배선 줄 `vitest-setup.mjs:64-79`가 범위 `1-57` 밖(D2). 동치 등록 0 |
| 4 | ACTIVE Decision · end-to-end | ⚠️ D-007·D-009·D-010 성립(IT-02·AT-01 pass). §9 TO-BE "유지: … ESLint 레이어"는 처분표 `move` 4행과 모순(D1) |
| 5 | diff 실패 모드 | ✅ 위반 삼킴·훅 밖 읽기는 ST-01이 잡는다. `npm run lint --fix` 미실행은 증거에 영향 없음(D4) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 6c2c5da7..HEAD` — 미사용·시험 전용 export는 모두 `*.testfixture.ts`와 기존 `source-scan.ts`(시험 전용 헬퍼, 주석만 바뀜) |
| 7 | 사람 실기 | 없음 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · trailer 파싱(`Agent`·`Handoff`·`Status: implemented`·`Criteria-Met: 10/10`·`Verified-By: pending`) · 바뀐 `AGENTS.md` 4개는 경로·시험 경계 한 줄뿐(비밀·일회성 정보 없음) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 처분표 `move` 4행의 대상 자리가 ESLint 레이어 DAG를 어긴다. 구현자가 `eslint.config.mjs`에 4파일 `boundaries/dependencies: off`를 둬 우회했다 | plan §9 TO-BE "유지: … ESLint 레이어" ↔ `evidence/disposition.tsv`(AC4) · `app/AGENTS.md` 원칙 2 | **고침(설계자)** | override를 뺀 head 사본에서 4파일 lint → error 5: adapter-impl→node features(`adapter.attachments.test.ts:17,18`) · infra→features(`git-execution.test.ts:13`) · features→app(`scan.native-paths.test.ts:6`) · history→orchestration 교차 feature(`paged-recovery.integration.test.ts:7`). 대상 행은 AC4가 읽어 구현자가 못 바꾼다 — 대상 재지정(Q 규칙은 주체만 정한다, `execution-layout.test.mjs:293-318`) 또는 예외를 Decision으로 승인 |
| D2 | C3 새 배선 줄이 핵심 자리 범위 밖이라 항 변이가 0개였다. 손 변이 6개 중 2개 생존 | plan §10 "`vitest-setup.mjs`는 기존 `afterAll`(`:38`) 앞뒤(`beforeEach` `:51` 앞)" · §17 · `verify1.json` C3 `terms 5 · inRound 0` | **고침(구현자)** | `vitest-setup.mjs:64-79`(설치·귀속·afterEach·afterAll 배출). C3 oracle(ST-01)로: afterEach 삭제 red 5 · afterAll 삭제 red 1 · throw 무력화 red 8 · judge=null red 9 · **`testPath ??` 제거 green** · **워커 파일 대체 제거 green**. §10 자리로 옮겨 게이트가 재게 하고, 생존은 시험으로 닫거나 설계자가 실행 근거로 동치 등록 |
| D3 | approval-first 라이브 ExitPlanMode 카드가 승인 전 원본 입력을 보인다(재로드 뒤에만 승인 입력) | 구현자 발견 1 · `planMode.render.test.ts` | 불필요(범위 밖) — 후보 표 | 기준 트리부터의 제품 결함: 교정은 데이터 호스트 `writer.ts:447` `ev.args = resolved.input`뿐이고 에이전트는 `planToolInputs`를 읽지 않는다(`rg planToolInputs src/agent` → `turn-context.ts` 초기화만). 창 `correctPlanToolInput`(`chatReducer.ts:884`)은 이미 있는 카드만 고친다. 옛 시험은 작성기를 같은 프로세스에서 합성해 거짓 통과했다. 0341 AC·Decision 위반 아님(§6 제품 동작 변경 0) |
| D4 | `npm run lint`(`--fix`) 대신 `eslint .`만 돌렸다 | 구현자 발견 5 | 불필요 | 게이트는 lint를 돌리지 않는다(`gate.json` pair·oracle). `eslint .` 0 error면 `--fix` 뒤에도 0 error — 이번 세션 `npx eslint .` 0 error·129 warning, 트리 무변경 |
| D5 | "제품 동작 코드는 주석만"이라 했으나 `node/adapters/opencode/v1/settings.ts` import가 줄바꿈 재포맷됐다 | `git diff 6c2c5da7..HEAD -- app/src` 비시험 6파일 | 불필요(nit) | 형식 전용 줄바꿈 — 의미 변화 없음 |
| D6 | vitest 8 failed — `src/agent/app/claude-input.cli.integration.test.ts` | 로컬 대응 | 불필요(기준선) | 기준 `6c2c5da7` worktree에서 원래 경로 `src/node/app/…` 8 failed(8) — 같은 8건 · 차집합 ∅ · 원인 root 환경(`--dangerously-skip-permissions cannot be used with root/sudo`) |

> D1이 고침(설계자)이라 RETURN_TO_PLAN. D2는 설계 정정 뒤 같은 라운드 구현자가 닫는다(설계자가 정정에서 C3 범위를 넓히는 것도 가능).

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3.
- INDEX: `verify` · **RETURN_TO_PLAN** · 다음 주체 Claude(설계) · 라운드 2 · 대상 커밋 `0a8f2322`(`git cat-file -t` = commit · `origin/main` 미병합).
- 후보 표: D3 1행.

# Verify — 0343-hook-legacy-removal

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

게이트 PASS · head CI green · 막는 발견 0(고침 구현자 0 · 설계자 0) — 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(r1·r1.1)과 같은 에이전트, 다른 모델: 예 |
| 대상 | 구현 커밋 `0661b7a0`(r1) · `cb4bf320`(r1.1) · 설계 `e757fea5`(V1) · `a2b43bb8`(ΔV1) · 검증한 head `cb4bf320` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`git diff 7ea7e97 0661b7a0`·`a2b43bb8 cb4bf320 -- plan.md`는 `[구현자 기입]` 추가만) · 보호 시험·`gate.json` 변경 커밋은 `e757fea5`·`a2b43bb8`(둘 다 `Status: designed`)뿐 · 이 범위의 `Hook-Override` 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 11 s / 600 s · 보호 시험 3/3 동일 · pair 5/5 · 변이 4(red 4 · green 0 · SKIP 0) · 찾은 것 없음 |
| CI | head `cb4bf320`의 GitHub Actions(PR #676): `CI / gate` success · `Handoff protocol / protocol` success.<br>`CI` 로그 관측: vitest **1,286 passed · 3 skipped (1,289 파일)** · 13,944 passed · 1 expected fail · 4 skipped · eslint 0 errors · 20 warnings · `node --test` 1,548 pass · fail 0 · `smoke-hosts` OK · `smoke-preload` OK. 보호 시험 3파일(8·8·2 tests) ✓.<br>로컬: `npm run typecheck` exit 0 |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ✅ AT-01 = 이름 8형 스윕(코드·스크립트·현재 문서) + ADR-014 링크 + ΔV1 `STALE_DOC` 3형·`### 3.2 Hook` 단일 제목. IT-01 = 이벤트별 매처 수(꺼짐·켜짐)·PreToolUse 결정(밖 deny · 안/Read/Bash/MCP 무결정)·`canUseTool` 유무. IT-02 = 플러그인 레이아웃·`dist/claude` 아래 `hooks` 0. UT = §10 규칙 칸 3분기 → `adapt.test.ts` `describe('mergeHooks')` ① `mergeHooks({}, {})`→`{}` ② 단일 조각 ③ 같은 이벤트 PreToolUse·Stop 순서 |
| 2 | 시험이 production 경로에 들어간다 | ✅ IT-01은 실제 `ClaudeAdapter` + `sendPrepared`(준비→전송)이고 mock은 SDK `query`뿐 — 검사 대상이 그 경계의 `options.hooks`라 맞다. IT-02는 실제 `deploy('claude')`. 동명 재구현 없음 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ C1 `adapter.ts:700-800` ↔ AC2·AC3/D-002·D-003 · C2 `adapt.ts:176-259`(`ClaudeHookFragment` 178 · `mergeHooks` 207-219 · `withPostCompactHook` 240-259 실측) ↔ MD-01 · C3 `plugin.ts:55-80` ↔ AC4/D-005. AC1·AC5는 문자열 스윕 가드(§10 비핵심 선언). `equivalents` 없음 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ✅ D-001: 지운 이름 0(AT-01) · census B `rg 'hooksDir\|extensions\.hooks\|hooks: \{ normalized' app/src/agent`(테스트 제외) → 0줄. D-003: `adapter.ts:731-770` 조각 7개·순서 불변, 조각 반환 타입 `ClaudeHookFragment`(4파일). D-005: `plugin.ts` mkdir 3곳. D-006: `docs/decisions/014-hooks-observe-only.md` + `adapters.md` §3.2 SDK hook 7행 표(§17이 검증자에게 맡긴 "현재 사실 보존" 충족). D-018: 보호 원본 4파일 diff는 해당 필드뿐. 화면 변화 0 |
| 5 | diff 실패 모드 | ✅ 해당 축 대부분 없음(삭제·타입 좁힘). 시험 diff 전수 판독 — `hooks: { normalized: {} }` 줄 삭제·쉼표 정리 외 단언 변경은 plan ΔV1 §11이 받은 2건(`adapter.fork.test.ts` `for rawId` 블록 · `builder.test.ts` `not.toHaveProperty('hooks')`)뿐. `routeSessionId`의 남은 소비처(권한 모드 관측)는 같은 시험 `permission` 단언이 잠근다. 스모크 3파일 `node --check` OK · 옛 dist의 빈 `hooks/`는 배포 교체로 사라짐(§5) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 4c5f9ba..cb4bf320` — 1a·1b 미배선 export 0 · 형제 비대칭 0. 2) 테스트 전용 8건은 이번 diff가 만든 것이 아니다(`extractCompactSummary`는 같은 파일 `withPostCompactHook`이 부름 · 나머지는 기존 export). 새 레지스트리 값 없음 |
| 7 | 사람 실기 경계 | ✅ 사람 실기 없음 — 조립은 SDK 경계 mock, 배포는 임시 디렉토리로 전부 기계 판정 |
| 8 | 운영 산출물 | ✅ INDEX 0343 행 = IMPL_DONE·다음 주체 **검증자** 하나 · `[구현자 기입] (r1.1)` 다섯 필드 채움 · trailer 파싱은 `Handoff protocol / protocol` success. 바뀐 `AGENTS.md` 없음. 구현 보고의 커밋 `bfecb746`은 rebase 전 해시 — 실제 r1.1은 `cb4bf320`(INDEX에 이것을 적는다) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| N1 | r1.1 보고가 커밋을 `bfecb746`·PR #678로 적었으나 공유 브랜치의 r1.1은 `cb4bf320`(PR #676) | `[구현자 기입] (r1.1)` · 구현 세션 요약 | 불필요 — 운영 기록 | `git cat-file -t cb4bf320` commit · `git branch -r --contains` → `claude/orcinus-orca-hook-migration-wkbiwh`. 코드·게이트 판정에 영향 없음, INDEX에 실제 해시 기입 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: N1.
- INDEX: 0343 행을 archive history로 이동(PASS · 사람 실기 없음). 대상 커밋은 PR 브랜치 해시 — `git merge-base --is-ancestor`로 `main` 미병합 확인.
- 후보 표: 없음(0344~0347 분할 후속 행은 설계 턴이 이미 둠).

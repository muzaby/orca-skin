# Verify — 0334-post-migration-cleanup

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

**PASS** — 게이트 PASS · head CI green · 막는 발견 0(고침 구현자 0 · 설계자 0)이고, 남은 사람 실기가 없어 보드 행을 archive로 옮긴다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션(구현 대화 아님) · 에이전트 `claude` · 구현 에이전트 `gemini`(r1~r1.2 trailer)라 다른 에이전트 — 다른 모델: 예. 이 세션은 ΔV3 설계 세션을 `/clear`로 비운 뒤 연 검증 턴이다 |
| 대상 | 구현 `6d261b69`·`e8efe9d2`·`42604b82`(r1) · `810c3f3b`(r1.2) · 설계 ΔV2 `57f9693b` · ΔV3 `7bbf0b84` · 검증한 head `810c3f3b` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV(ΔV2·ΔV3 D6·D10~D12) 노드도 창 안 |
| 기준선 | 구현 커밋의 plan 변경은 `[구현자 기입]` 절뿐(`git diff 7bbf0b84 810c3f3b -- plan.md` hunk 1개, 줄 433 이후) → 규범 행 변경 없음 · 보호 시험·`gate.json` 설계 커밋 밖 변경 없음(`git diff --quiet` 통과) · `Hook-Override` 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 62 s / 600 s · 보호 시험 5/5 · pair 6/6 · 변이 8(red 8 · green 0) · 찾은 것 0 |
| CI | head `810c3f3b` GitHub Actions 통과 — `ci.yml` run `47634799557`(Windows Server 2025): 가드 6종·lint 0 error/20 warning·typecheck·vitest 1,219파일 통과/3 skip · 13,740 passed/1 expected fail/4 skip · `node --test` 1,304/1,304 · smoke-hosts OK · smoke-preload OK. `handoff.yml` run `47634799555` 통과 |
| review 필요 | 불필요 — 게이트 `회귀` 없음 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ✅ IT-S1·S2가 AC4 "번호·세대 필수 · 빠지면 `unavailable`"을, ST-S5가 AC11 "관측 창 전 한 번 분리 · busy 없음"을, IT-W3가 AC8 "그 요청만 `ok:false` · 다음 `diffStat` 응답"을, AT-T7이 AC3·AC5 경계 행 마크업을 잰다. 등록 변이 M1~M8 전부 red(`verify1.md`) |
| 2 | 시험이 production 경로에 들어간다 | ✅ X6(OpenCode `AssistantSegment.tsx`의 `BoundarySegment` 호출을 `null`로) → AT-T7 1 failed: 하네스 진입부터 렌더한다. X3·X4(데이터 갱신 핸들러의 `requestId`·`openGeneration`을 0으로) → IT-S2 1 failed: 등록된 핸들러를 호출한다 |
| 3 | AC마다 핵심 자리 · 인용 · 동치 | ⚠️→✅ C2 좌표 `70-82`가 `handleMessage`를 가리켜 실제 `default` 분기(`handler.ts:62-69`)와 어긋났다 — 좌표만 `62-69`로 정정(D1). C1·C2 모두 `term_mutants` 항이 이번 라운드 줄에 0이라 수동 변이로 확인(D2). 동치 등록 0 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ✅ D6: 창 `session-load.ts`의 `refresh`가 언제나 `{sessionId, requestId, openGeneration: requestId}` → `SessionRefreshRequestSchema`(`protocol.ts:376`) → 데이터 최신 페이지 → `chatStore.ts:2191` `LOAD_SESSION preserveLocalState`. D11: 파일 이동 0(diff에 rename 없음). AC1: `process-map.mjs --unreached` 미도달 42 = 포크 40 + N3 2 |
| 5 | diff 실패 모드 | ✅ false success X1(`default`가 throw 대신 `{lines:[]}` 반환) → IT-W3 2 failed. 순서 X2(분리 삭제)·X5(분리를 busy 판정 앞으로) → ST-S5 각 3 failed. 갱신은 `pending`에 넣지 않아 `cancelLoad`가 갱신을 끊지 않는다(`session-load.ts:137-148`) — 계약 "갱신은 그대로 둔다"와 같다 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 57f9693b..810c3f3b` 테스트 전용 23 · 형제 비대칭 0. 새 심볼은 `isBoundarySegment`·`BoundarySegmentValue`(D3)뿐이고 나머지는 이번 diff 전부터 있던 export다(예: `withinDiffCap` 프로덕션 참조 전후 같은 2줄). 삭제 심볼 17종 제품 일치 0, 남은 일치는 유지 경로(`config.ts`·`skill-catalog.ts`)·구 트리 재생(`measure-ui-inputs.mjs:285-296`)뿐 |
| 7 | 사람 실기 경계 | ✅ 남는 사람 실기 없음 — AC2·AC10 호스트·preload smoke와 DB 스위트(`session.load` 11 · `data-host/session-load` 7)는 Windows CI가 돌렸다. Windows 체감 시간은 0330 WU-W 소유(plan §19) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` r1·r1.2 다섯 필드 있음 · 구현 커밋 4개 trailer 파싱 확인(`git log --format='%(trailers)'`) · `handoff.yml` 통과 · 바뀐 `AGENTS.md` 0 · 지운 파일의 소비처 0(AC1 sweep) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | C2 핵심 자리 좌표 `70-82`가 `default` 분기 밖 | `gate.json coreSites` · 구현자 기입 발견 ④ | 불필요 — 검증 커밋이 좌표 정정 | plan §10 ΔV3 "줄이 옮겨 가면 검증자가 좌표를 맞춘다". 정정 뒤 재실행도 C2 항 0 · 판정 동일(작업 트리 변경 표시만 다름) |
| D2 | C1·C2의 이번 라운드 항 0 — 게이트의 핵심 자리 변이가 비어 있다 | `verify1.json coreSites` `inRound: 0` | 불필요 — 수동 변이 6건 red | `term_mutants.mjs`는 논리 항만 심는다. C1은 등록 M1이 덮고, C2는 X1 red. 재현: 아래 명령 |
| D3 | `isBoundarySegment` 프로덕션 참조 0 | `scan-surface.sh` §2 | 불필요 — plan 명시 API | plan §1-C Technical Design이 `BoundarySegmentValue`·`isBoundarySegment`·`BoundarySegment`를 TO-BE로 적었다. 두 하네스는 `case` 묶음으로 넘긴다 |

수동 변이 재현(저장소 `app/`, 원문 1회 치환 → oracle 1파일 → 원복):

| ID | 파일 · 치환 | oracle | 결과 |
|---|---|---|---|
| X1 | `worker/handler.ts` `throw new Error(…)` → `return { lines: [] } as never` | `handler.removed-kinds.test.ts` | 2 failed / 3 |
| X2 | `native-sync.ts:84` 분리 호출 삭제 | `native-sync.legacy-raw.test.ts` | 3 failed / 4 |
| X3 | `data-host/session-load.ts` `requestId: req.requestId` → `0` | `session-load.refresh.test.ts` | 1 failed / 11 |
| X4 | 같은 파일 `openGeneration: req.openGeneration` → `0` | `session-load.refresh.test.ts` | 1 failed / 11 |
| X5 | `native-sync.ts` 분리를 `isBusy` 판정 앞으로 | `native-sync.legacy-raw.test.ts` | 3 failed / 4 |
| X6 | OpenCode `AssistantSegment.tsx` `return <BoundarySegment` → `return null; <BoundarySegment` | `BoundarySegment.render.test.ts` | 1 failed / 3 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3(모두 불필요).
- `gate.json`: C2 `lines` `70-82` → `62-69`(좌표만).
- INDEX: 0334 행을 archive history로 옮김 — 좌표는 `git cat-file -t` commit · `origin/main` 조상 아님(PR 브랜치 해시).
- 후보 표: 없음(단계 2·3 행은 기존 그대로, 착수 조건 "0334 verify/PASS 뒤" 충족).

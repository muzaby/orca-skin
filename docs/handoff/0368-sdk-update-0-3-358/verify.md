# Verify — 0368-sdk-update-0-3-358

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

게이트 PASS · head CI green · 막는 발견 0(고침 구현자 0 · 설계자 0) — 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `bfed380c`(r1) · 설계 `b5d9a61c` · 검증한 head `bfed380c` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` 다섯 줄만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `Hook-Override` 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 14 s / 600 s · 보호 시험 6/6 · pair 6/6 · 변이 4(red 4 · green 0) · 찾은 것 없음.<br>root 컨테이너라 plan §7대로 `unshare -U --map-user=1000 --map-group=1000`으로 돌렸다 |
| CI | head의 GitHub Actions(PR #719): `ci.yml` success(run 52667489090) · `handoff.yml` success(run 52667489099).<br>로그 관측(Windows): vitest 1,432파일 passed · 5 skipped(15,138 시험 passed) · `node --test` 1,577 pass · 0 fail · eslint 0 errors · 20 warnings.<br>보호 시험 6파일이 모두 실행돼 통과했다(새 시험 5/5) · 두 스모크 단계 success |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ✅ AT-01 = 판 · 요청 모델 · 요청 effort · `usage_update.size` · 별칭 버전(AC1~AC3의 Then 전부). UT = §10 표의 새 입력 9건과 `CLAUDE_ALIAS_VERSION` 전체 단언(`model-effort.test.ts:38-46,85-92`).<br>표 전 행 ↔ 실제 CLI는 0342 AT-02 |
| 2 | 시험이 production 경로에 들어간다 | ✅ `new SessionRuntime(new ClaudeAdapter())` → 번들 CLI 2.1.358 → 루프백 API. SDK·어댑터 mock 없음. effort를 넘기지 않아 CLI 기본값이 요청에 실린다 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ C1 `model-effort.ts:1-62` ↔ AC2·AC3. AC1은 판 선언이라 변이 자리가 없다(0342와 같다) — AT-01과 0342 AT-01이 잠근다. `equivalents` 없음 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ✅ D-001 `app/package.json:36` = `0.3.358` exact, 잠금 9항목의 integrity가 npm 레지스트리와 모두 같다. D-002·D-003 `model-effort.ts:21-22,38-39`. D-004 어댑터 diff 0. D-005 원본·사본 동일. D-006 후보 표에 있음.<br>소비처 `chatReducer.ts:2351` · `ExecutionSettingsPicker.tsx:65,139` · `Controls.tsx:81`이 모두 같은 함수를 쓴다.<br>census: 36줄 · 운반 32 · 목록 29 · 제외 4 · 미분류 0 |
| 5 | diff 실패 모드 | ✅ 두 판의 `sdk.d.ts` 대조: 없어진 export 0 · `SDKMessage`·`PermissionResult`·`SDKResult*` 변화 없음. `TerminalReason`에 값 둘이 늘었지만 `claudeEnded`(`acp-signals.ts:37-54`)는 `aborted*`만 가르고 나머지는 `subtype`·`is_error`로 끝낸다.<br>`autoModeUnchecked`는 켜지 않은 옵션에서만 온다 — 검사 없이 허용되는 길이 새로 생기지 않는다.<br>5.6도 자동 모드 버전 조건(`model-policy.ts:66`)과 1M 분류(`context-policy.ts:50-51`)에 든다 |
| 6 | 역방향 탐색(`scan-surface.sh b5d9a61..bfed380`) | ✅ 후보 넷(`CLAUDE_UNLISTED_EFFORT` · `CUSTOM_MODEL_EFFORT` · 표 · 별칭)은 이 diff 전부터 있던 export이고 같은 파일의 `defaultEffortForModel`이 쓴다. 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ✅ 없음 — 창·effort·별칭은 실제 CLI 시험이 본다 |
| 8 | 운영 산출물 | ✅ INDEX 행 IMPL_DONE·다음 주체 하나 · `[구현자 기입]` 다섯 필드 · trailer 5키 파싱 · `check-handoff.mjs --range b5d9a61~1..bfed380` 위반 0 · 바뀐 `AGENTS.md` 없음 |

추가 확인: VP-01·VP-06 시험을 이어서 10번 돌려 10/10 통과(매번 8/8). D-005가 고친 경쟁은 다시 나지 않았다.

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| N1 | plan 메타의 구현 주체는 Claude인데 `gemini`가 구현했다 | plan 메타 ↔ trailer | 불필요 | 구현 주체는 제품 계약이 아니다. 검증이 다른 에이전트라 독립성도 충족한다 |
| N2 | 잠금 파일의 linux 네 항목에 `libc` 필드가 늘었다 — 구현 보고에 없다 | `app/package-lock.json` diff | 불필요 | 레지스트리의 linux-x64 메타데이터에 0.3.337부터 있던 값이다. 항목 수는 plan의 9개 그대로다 |

### 못 본 것

- D-004의 승인 동작 표(plan §5)는 다시 재지 않았다. 설계 턴의 실측이고 AC가 없는 수용 결정이다.
- 실제 Anthropic API 응답과 자동 모드의 안전 검사는 보지 않았다(plan §6 비범위).

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 릴리스 때 할 일(plan §17): 승인 창이 늘어나는 것과, 5.6이 없는 게이트웨이에서 별칭을 `ANTHROPIC_DEFAULT_*_MODEL`로 고정하는 법을 릴리스 안내에 적는다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: N1·N2(불필요).
- INDEX: 0368 행을 [`INDEX-history`](../../archive/handoffs/INDEX-history.md)로 옮김 — 두 해시 모두 `git cat-file -t` = commit, `bfed380c`는 `origin/main`의 조상이 아니다(PR #719 브랜치 해시, `main` 미병합).
- 후보 표: 변경 없음 — D-006 행은 설계 턴이 올린 그대로 둔다.

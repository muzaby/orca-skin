# Verify — 0358-acp-sdk-adoption

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). head CI 가 green 이고 게이트의 VP-03 실패 3건은 기준 트리에서도 같게 실패하는 이 컨테이너 환경 원인이다(D1). 다음 주체 없음 — 사람 실기 없음.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴과 같은 에이전트(r1 trailer `Agent: claude`, Opus 5.5)라 다른 모델(Sonnet 5.5)로 실행 — 다른 모델: 예 |
| 대상 | 구현 커밋 `553f8b53`(r1) · 설계 `a1c4b99c`(READY) · 검증한 head `553f8b53` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff a1c4b99 553f8b5 -- plan.md gate.json`) · 보호 시험 4 원본 = 사본(`cmp` 4/4 동일) · `git diff a1c4b99 553f8b5 -- tests` 0 · `check-handoff.mjs --overrides --range cfc865a..553f8b5` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md)(root) — **FAIL** · 224 s / 600 s · 보호 시험 4/4 · pair 7/8(VP-03 3 failed) · 변이 11(red 11 · green 0). [`verify1-nonroot.md`](evidence/gate/verify1-nonroot.md)(비-root `verifier` 복제 트리) — 639 s / 600 s 초과 · pair 7/8(VP-03 1 failed) · 변이 11(red 11). 두 실행 모두 VP-03 외 pair 7개와 변이 전부 통과 — D1 |
| CI | head `553f8b53` `CI` run 49661750493 **통과**(가드 6종 · lint · typecheck · `Test` · 호스트·preload 스모크 전 단계 success) · `Handoff protocol` run 49661750287 통과. 로컬: `npm run typecheck` 0 오류(node·web·test). 테스트 건수는 로그를 보지 못해 단계 결론만 적는다 |
| review 필요 | 불필요 — 회귀(게이트)·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01(`acp-sdk-proxy`)은 지정자 스윕 · AT-02 는 ADR-026 ↔ 목록·라우팅 · IT-01 은 `v2.ts` 컴파일 대입(Same 15 · 좁힘 13) · IT-02 는 `AcpPortError`·코드·메서드 상수. VP-01·02·05·06·08·04·07 이 root·비-root 양쪽에서 통과 |
| 2 | production 경로 | ✅ IT-02 는 실제 `acp-port.ts`·`acp-requests.ts`, 처리기 갈래는 앞 handoff ST(98 passed)가 실제 `SessionRuntime` 으로 잠근다. 프록시 시험은 저장소 소스 전체 스윕 |
| 3 | 핵심 자리 · 인용 | ✅ C1~C4 · M1~M3 가 diff 좌표와 맞다(`acp-port.ts:118` `'cause' in options` · `acp-requests.ts:190·254·303·378` · `session-runtime.ts:1325-1329`). 항 변이 8 + 등록 3 모두 red · `equivalents` 0 |
| 4 | ACTIVE Decision | ✅ D-002 진입점 `experimental/v2` 한 줄씩 두 프록시 · D-003 두 파일(`sdk.ts` 7줄 · `acp-sdk.ts` 4줄) · D-005 포트는 직접 호출 유지(diff 에 `connect`·`agent()` 없음) · D-006 `v2.ts` 는 `./sdk` 만 읽는다 · D-007 `AcpPortError extends RequestError` + `error`·`cause` 보존 · D-008 `methods` 상수(생산 코드 7자리) · D-009 정확 고정 `2.15.0` + 번들 포함 · D-010 ADR-026 §stable 전환 표 4행 |
| 5 | diff 실패 모드 | ✅ 동작 불변 리팩토링이라 새 상태·비동기 경로 없음. `ACP_*` 코드는 모듈 로드 시 팩토리로 한 번 계산(실패 경로 없음, IT-02 가 -32800·-32602·-32603·-32601 잠금). `cause` 는 키가 있을 때만 싣는다(C1 변이 3 red). 못 본 것: SDK 업그레이드 시 팩토리 코드 변화 — 계약 시험이 잡는다는 plan 의 위험 서술을 그대로 따른다 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh cfc865a..553f8b5` — 1a 값 export 미사용 0 · 1b 타입은 `v2.ts` 의 SDK 대응 별칭(정의 파일 시그니처) · 2) `ACP_PROVIDER_REQUEST_META`·`ACP_RESOLUTION_META` 는 이번 diff 가 만든 것이 아닌 기존 심볼(`acp-requests.ts` 내부 사용). 형제 비대칭 없음 |
| 7 | 사람 실기 | 없음 — 화면·저장·하네스 입출력 불변 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 채움 · trailer 파싱 정상(`Agent: claude` · `Status: implemented` · `Criteria-Met: 7/7` · `Verified-By: pending`) · `Handoff protocol` 통과 · `app/AGENTS.md` 변경은 의존성 목록 1줄(비밀·일회성 정보 없음) · ADR-026 결정·포기·invariant·stable 전환 절 있음 · `ui-thread-rules.mjs` 등록 2(§11 명시) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 게이트 VP-03(실제 번들 CLI)이 이 컨테이너에서 실패하고, 비-root 실행은 180 s 시간 초과 때문에 예산(639 s)을 넘는다 | `verify1.md` 찾은 것 — root: 0356 셸 · 0357 중지 · 0351 하위 에이전트 3건 / 비-root: API 재시도 1건 | 불필요(환경) | ① 기준 `cfc865a` worktree 에서 같은 시험이 root 3건·비-root 6건 실패 — head 실패 집합 ⊆ 기준 실패 집합(차집합 ∅) ② 실패는 모두 번들 CLI 가 갱신 0건으로 180 s 시간 초과(`×  …180050ms`)이고 생산 코드 diff 와 무관 — 0351·0353·0354·0355·0357 verify 의 같은 원인(`D1` · root 의 `--dangerously-skip-permissions` 거부)과 같고 비-root 는 이 컨테이너의 번들 CLI 가 불안정하다 ③ head CI 의 `Test` 단계(실제 CLI 시험 포함 전 vitest)가 success. 못 본 것: 이 컨테이너에서 VP-03 15 케이스 전부 통과는 관측하지 못했다(root 7 통과 · 5 skip · 3 실패) — 구현 보고 r1 은 같은 시험 15/15 를 다른 PC 에서 관측 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: 없음.
- INDEX: 행을 archive history 로 옮겼다. 대상 커밋 `553f8b53` 은 `git cat-file -t` = commit · `origin/main` 조상 아님(브랜치 해시).
- 후보 표: 없음.

# Verify — 0355-acp-user-requests

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 게이트·head CI 모두 green 이고, root 실행 게이트의 VP-03 실패 1건은 환경 원인(D1)이다. 다음 주체 없음 — 사람 실기 없음.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, r1·r1.1 trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `725c55bd`(r1) · `48601c9f`(r1.1) · 설계 `947d17d1`(READY) · 검증한 head `48601c9f` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff 947d17d 48601c9 -- plan.md`) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(`947d17d..48601c9` 에 `docs/handoff/*/tests`·`gate.json` 0) · `check-handoff.mjs --overrides --range 2092413..48601c9` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 146 s / 600 s · 보호 시험 6/6 · pair 9/9 · 변이 100(red 100 · green 0 · SKIP 0) · 찾은 것 0 · `dirty: false`. 비-root(`verifier`) 복제 트리(같은 head)에서 실행 — 근거 D1 |
| CI | head `48601c9f`(PR #676) `CI` run 49468504059 **통과** — 가드 · lint 0 error · 20 warning(전부 renderer, 이번 변경 밖) · typecheck · vitest 1359 파일(1354 통과 · 5 skip) · 14426 케이스(14416 통과 · 1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트·preload 스모크 통과. `Handoff protocol` run 49468504174 통과 |
| review 필요 | 불필요 — 회귀(게이트)·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 은 AC1~AC4 Given/When/Then(카드 모양 · SDK 결정 · 세션 동안 허용 · 턴 중단), ST-01 은 §7 SD-01 전이 8, IT-01·IT-02 는 표 V 모양과 requires_action 구간, IT-03 은 D-009 타입을 단언한다. UT 표 U1 ①~⑨·U2 는 `acp-requests.test.ts`·`acp-lifecycle.test.ts` 에 있다(VP-08 38 passed) |
| 2 | production 경로 | ✅ AT-01 이 실제 `SessionRuntime` · `ClaudeAdapter`(SDK `query` 만 흉내) · `createApprovalRequester` · `ApprovalCoordinator` 를 조립한다(`tests/user-requests.test.ts:10-80`). 어댑터 `sendMessage` 의 production 호출자는 `session-runtime.ts:670·776` 둘뿐이고 둘 다 `wrapRequest` 를 지나 `requestPermission`·`createElicitation` 을 가진 client 를 받는다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C18 인용이 D-002~D-007 원문과 맞고 변이 100 모두 red · 등록 M1~M9 red · `equivalents` 0. 생산 코드 10파일은 부록 A 를 기준 `2092413` 에 적용한 결과와 바이트 동일(`v2.ts` 머리말 한 줄만 다름) — 좌표 정정 불필요. C14 인용의 노드 표기 `SD-02` 는 D2 |
| 4 | ACTIVE Decision · Product/UX | ✅ 시작점(canUseTool · `permission.asked`·`question.asked`) → `acpUserRequester` → `lifecycle.request` → 처리기 `answer` → `requestApproval`(요청기 → broker → 카드) → `acpUserResponse` → `acpUserResolution` → SDK 결정·OpenCode reply. 세션 동안 허용은 broker 가 해소에서 기록(`coordinator.ts:72`), 계획 승인의 `setMode` 는 어댑터가 덧붙인다(`adapter.ts:311-324`) — 왕복에서 잃는 값 없음. 질문 카드 `requestId` 는 요청기가 다시 채운다(`approval.ts:60-66`) |
| 5 | diff 실패 모드 | ✅ 동시: 채널 요청마다 다른 키(`acp-lifecycle.ts:154`) · 종료 중: 세션 확정 전 대기 요청은 `close` 가 거부 → deny · 취소: 요청 신호가 위임까지 간다 · false success: 응답 없음·client 거부·모르는 선택지 → deny(`acp-requests.ts:218·380·383`) · 늦은 요청: 내려간 채널은 위임 전 cancelled(`session-runtime.ts:1295`). 남는 상태: `finally` 가 unblocked |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 2092413..48601c9` — 1a 값 export 0. 2) 테스트 전용 후보 중 `acpUserRequest`·`acpUserResolution`·`ACP_*_META`·`PLAN_REVIEW_TOOL` 은 같은 파일 `acpUserRequester` 가 쓴다(스크립트는 파일 밖 참조만 센다) · `acpApprovalClient` 는 testfixture · 나머지는 기존 타입. 3) 형제 비대칭 없음 |
| 7 | 사람 실기 | 없음 — 실제 CLI 시험(VP-03)은 Claude 번들 CLI 로 돌고 OpenCode 5 사례는 CLI 부재로 건너뛴다(Windows CI 도 skip) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드(r1·r1.1) 채움 · trailer 5키 파싱 정상(`git log -1 --format='%(trailers:only=true)'` 두 커밋) · `Handoff protocol` 통과 · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | root 로 돈 첫 게이트는 FAIL(317 s · VP-03 1 failed): 0351 AT-01 하위 에이전트 장면이 갱신 0건으로 180 s 시간 초과 | 이 컨테이너 root 실행 | 불필요(환경) | 기준 `2092413` worktree 에서도 같은 1건 실패(차집합 ∅) · 0351 D1·0353 D1·0354 D3 과 같은 원인(root 의 `--dangerously-skip-permissions` 거부) · 비-root 게이트 같은 head PASS(VP-03 7 passed) · Windows CI 통과. 결과 파일은 비-root 실행분만 남겼다 |
| D2 | `gate.json` C14 `cite` 의 노드 표기가 `SD-02` — node registry 에는 `MD-02`(수명 기계)다 | 체크리스트 3 | 불필요(근거) | 결정 ID(D-006)와 내용은 맞고 oracle·좌표에 영향 없음 · 판정에 쓰이지 않는 표기 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1·D2(둘 다 불필요).
- INDEX: 행을 [`INDEX-history.md`](../../archive/handoffs/INDEX-history.md) 로 옮김 · `verify` · `PASS` · 다음 주체 `—` · 라운드 1 · 대상 커밋 `947d17d1`·`725c55bd`·`48601c9f` — `git cat-file -t` commit, `origin/main` 미병합(PR #676 브랜치).
- 후보 표: 없음.

# Verify — 0357-acp-background-control

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 게이트·head CI 모두 green 이고 발견 D1~D3 은 환경·선언 경계·관측 차이 없는 시험 입력이라 막지 않는다. 다음 주체 없음 — 사람 실기 없음.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, r1 trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `c6729be0`(r1) · 설계 `d7c12a02`(READY) · 검증한 head `c6729be0` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff d7c12a0 c6729be -- plan.md`) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(같은 범위 diff 0) · `check-handoff.mjs --overrides --range 38b5314..c6729be` Hook-Override 0건 · 생산 코드 7 파일의 변경 줄이 부록 A 와 줄 단위로 같다(`diff` 출력 0) |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 81 s / 600 s · 보호 시험 6/6 · pair 8/8 · 변이 71(red 71 · green 0 · SKIP 0) · 찾은 것 0 · `dirty: false`. 0355 D1 의 root 원인을 피해 비-root(`verifier`) 복제 트리(같은 head)에서 실행 |
| CI | head `c6729be0`(PR #676) `CI` run 49516783987 **통과** — 가드 6종 · lint 0 error · 20 warning(전부 renderer, 이번 변경 밖) · typecheck · vitest 1374 파일(1369 통과 · 5 skip) · 14470 케이스(14460 통과 · 1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트·preload 스모크. 새 시험 8 파일(AT-01 실제 CLI 9.0 s 포함) 통과. `Handoff protocol` run 49516784030 통과 |
| review 필요 | 불필요 — 회귀(게이트)·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 은 AC1(능력 알림 · `terminal/cancel` 뒤 실제 `exitStatus` → 빈 목록 · 재중지 거부)을 번들 CLI 로, ST-01 은 §5 상태표 9행 중 8행, IT-01 은 표 V 네 동작과 -32602/-32601, IT-02·IT-03 은 OpenCode 미지원·v2 값을 본다. 표 U1 ①~⑤ · U2 ①~③ 은 신규 UT 2 파일(VP-08 15 passed). ST-01 의 "확장 없음" 입력은 D2 |
| 2 | production 경로 | ✅ ST-01 은 실제 `SessionRuntime`(어댑터만 가짜), IT-01 은 `ClaudeAdapter`(SDK `query` 만 `vi.mock`), IT-02 는 실제 `openCodeChannel`, AT-01 은 `SessionRuntime(new ClaudeAdapter())` + 번들 CLI. 처리기 → 포트 배선은 `session-runtime.ts:1499-1510·1519-1529` 하나다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C11 좌표가 head 와 맞다(`acp-session-state.ts:70·99` · `session-runtime.ts:1499·1519` · `acp-content.ts:136·246` · `adapter.ts:1386·1399` 직접 대조). 인용이 D-002~D-006 원문과 맞다. 항 변이 68 + 등록 M1~M3 모두 red · `equivalents` 0 |
| 4 | ACTIVE Decision · Product/UX | ✅ 네 호출 자리(`background-controller` · `stop-subagent.ts:47-56` · `settle.ts:166-178` · `chat-turn/index`)가 처리기를 부르고(D-001), 처리기 → `cancelTarget`/`toolCallSession` → 포트 → `acpContent.cancellable` → SDK. 거부 문구 고정(D-003) · 능력 알림·거둠은 Claude 만(D-004, IT-02) · 지금 길 어댑터 유지(D-007, ST-01 4번째). 화면 확정 대기 경로는 diff 밖 |
| 5 | diff 실패 모드 | ✅ 턴 중단 정리는 실패를 삼킨다(`settle.ts:177` `.catch`) · 카드 중지는 거부를 화면으로 돌린다(설계 의도). 채널 재시작은 `reset` 이 색인을 비운다(U1 ⑤). 못 본 것: 카드 중지에서 확장 요청 직후 `isBackgrounded` 패치 전에 하위 `session/cancel` 이 오면 Claude 포트가 `backgroundTasks` 를 한 번 더 부른다 — 실제 SDK 의 두 번째 호출 반환은 재현 입력이 없다(IT-01 은 흉내) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh d7c12a0..c6729be` — 2) `acpTaskToolCall` 은 같은 파일 `background`·`cancellable` 이 쓴다(스크립트는 파일 밖만 센다) · `buildTurnContent`·`ClosePolicy`·`AcpElicitationSchema` 등은 이번 diff 밖 기존 심볼. 3) 형제 비대칭 없음 |
| 7 | 사람 실기 | 없음 — 실제 CLI 시험(VP-01·VP-03)은 번들 Claude CLI 로 돌고 OpenCode 4 사례는 CLI 부재로 건너뛴다(D1) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 채움 · trailer 5키 파싱 정상(`git log -1 --format='%(trailers:only=true)' c6729be`) · `Handoff protocol` 통과 · 바뀐 `AGENTS.md` 없음 · ADR-025 결정·포기·invariant 절, `docs/INDEX.md`·`decisions/README.md`·`provider-runtime.md` §21 행 있음(AT-02 3 passed) · `ui-thread-rules.mjs` 등록 2(§11 명시) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 게이트·CI 의 VP-03 4 skip | `verify1.md` VP-03 · CI 로그 | 불필요(환경) | OpenCode CLI 부재 `describe.skipIf(!executable)` — r1 과 같은 수, Windows CI 도 skip |
| D2 | ST-01 의 "확장 없음 → false" 사례(`bare`)는 채널 갱신 전이라 `toolCallSession` undefined 에서 먼저 false 가 난다 — 확장 유무 갈래에 닿지 않는다 | 손 변이: `if (!acp.extension) return live.backgroundTask(toolUseId)` 를 `session-runtime.ts:1523` 뒤에 넣어도 ST-01·U1·IT-02 9/9 통과 | 불필요(근거) | head 코드는 옳다(`response?.backgrounded === true` → false). 확장 없는 포트 어댑터는 OpenCode 하나이고 그 어댑터 함수도 false(`opencode/v1/channel.ts:1031-1034`)라 관측 결과가 같다 — AC 위반 재현 불가 |
| D3 | OpenCode 작업 중지 거부 문구가 "OpenCode 개별 하위 작업 중단은 지원하지 않습니다." → `This task cannot be stopped` | `opencode/v1/adapter.ts:45` `acpPrompt = true` → 처리기 ACP 길 | 불필요(선언 경계) | plan §5 상태표 "OpenCode 작업 중지 — 능력 없음 → 거부" · 중지 버튼은 Claude 화면에만 있다(§8) · 턴 정리 경로는 실패를 삼킨다 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D2(설계자 참고 — 보호 시험 입력).
- INDEX: 행을 archive history 로 옮겼다. 대상 커밋 `c6729be0` 은 `git cat-file -t` = commit · `origin/main` 조상 아님(PR #676 브랜치 해시).
- 후보 표: 없음.

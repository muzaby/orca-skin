# Verify — 0353-acp-prompt-submission

> `docs/handoff/0353-acp-prompt-submission/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, 커밋 trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `cb316a7a`(r1) · 설계 `253178e5`(DRAFT)·`3b2372ed`(READY) · 검증한 head `88a07ed6`(r1 뒤 `Handoff: none` 시험 도구 커밋 `0352309e`·`88a07ed6` 포함 — D5) |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff 3b2372e cb316a7 -- plan.md` 20줄, 그 절 안) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(`git diff 3b2372e HEAD -- tests gate.json` 0 · 게이트 보호 5/5 동일) · `check-handoff.mjs --overrides` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 124 s / 600 s · 보호 시험 5/5 · pair 8/8 · 변이 103(red 103 · green 0 · SKIP 0) · 찾은 것 0 · `dirty: false`. 비-root(`verifier`)로 실행 — 근거 D1·D2 |
| CI | head `88a07ed6`(PR #676) GitHub Actions `CI` run 49273611944(windows) **통과** — 가드 6종 · lint 0 error·20 warning · vitest 1340 파일 통과/5 skip · 14337 케이스 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트·preload 스모크. `Handoff protocol` run 49273611586 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 1건이 AC1(세 채널 `openOnly` · 키 차례 · SDK 메시지 두 길 동일 · 복구 이력 `promptUuid` 에만)·AC3, AT-02 4건이 AC2·AC4·AC5, ST-01 12건이 §5 상태표 여섯 칸 + 중단·낡은 예약·표지 없는 어댑터, IT-01 11건이 D-005~D-007. UT 표 C1~C6 분기는 4신규 + 3갱신 파일(C1~C8 항 변이 98/98 red) |
| 2 | production 경로 | ✅ AT-01 은 실제 `buildTurnRequest`·`PendingMessageQueue`·`SessionRuntime`·`ClaudeAdapter`(SDK 모듈만 흉내), AT-02 는 실제 `createOpenCodeAdapter`·서버 풀(HTTP·자식 흉내). 표지 배선 `claude/adapter.ts:426`·`opencode/v1/adapter.ts:45` → `session-runtime.ts:483` 은 AT 두 길 비교가 잠근다(표지 없으면 두 길 같음 → `openOnly` 단언 red). 런타임 조립은 `runtime-entry.ts:57` 이 registry 어댑터 인스턴스를 그대로 넘긴다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C8 좌표가 구현 트리에서 같은 함수다(구현 = 시제품 + 2곳, D3) — C4 `:699-754` = `promptAndConsume` 본문~`promptRejected` · C5 `:986-1022` = 묶음 넘기기 · C6 `:601-615`·C8 `:646-673` = `handPrompts`. cite 가 D-003~D-008·D-010 원문과 맞다. 동치 등록 0 |
| 4 | ACTIVE Decision · Product/UX | ✅ D-003 보낸 직후 commit(`session-runtime.ts:708-713`, await 없음) · D-005 블록 모양(`acp-prompt.ts:45-123`) · D-006 표지 셋(`session-runtime.ts:739-754`·`:723-733`) · D-007 묶음·취소(`acp-prompt.ts:184-262`) · D-008 `noReply`(`channel.ts:480-490`) · D-009 표지 어댑터만(`:483`) · D-010 키=SDK uuid(`adapter.ts:995`) · D-011 첫 제출 실패 표지 없음(`channel.ts:655-662`). 소비자 `send.ts:763` 되돌림·`turn-coordinator.ts:745` reopen 은 기존 그대로 |
| 5 | diff 실패 모드 | ✅ 동기 throw: `prompt()` 는 블록 오류를 try 로 거부 promise 로 바꿔 처리기 for 루프를 깨지 않는다(`acp-prompt.ts:222-251`) · 늦은 거부: `sent.active` 로 무시(ST "시도가 끝난 뒤") · 묶음 동시 거부: `sent.handled` 한 번 · 넘긴 뒤 중단: 거부 없음(M5 red) · 종료 중: `signal.aborted` → `failed`(D3) · OpenCode 첫 묶음 취소 뒤 채널 유지 시 다음 prompt 가 다시 첫 제출(`startedDone` 거짓)이라 세션 생성이 한 번이다. 남는 경계는 plan §17 선언(넘긴 뒤 HTTP 실패 · 묶음 앞 prompt 저장 실패) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 3b2372e..cb316a7`: 1a 없음 · 1b `AcpPromptQueue`(반환 타입) · 2 의 `acpPromptInput`·`ACP_*_META` 는 같은 파일 production 사용(`acp-prompt.ts:38,73,79,116,229`)이라 오탐, `buildTurnContent`·`ClosePolicy`·`RuntimeLiveTurn` 은 diff 밖 기존 · 3 없음. 범위 밖 `ui-thread-rules.mjs` 1행은 새 policy 시험이 소비 |
| 7 | 사람 실기 | 없음 — OpenCode 실제 CLI 시험(VP-03 5 skip)은 이 환경·CI 에 CLI 가 없어 건너뛰고 배선은 AT-02(흉내 HTTP)가 판정한다. 사용자 PC 게이트(r1)에서 돈다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 r1 · trailer 파싱(`%(trailers:only=true)` 4커밋 모두 Agent·Handoff·Status) · 바뀐 `AGENTS.md` 없음 · ADR-021·`docs/INDEX.md`·`decisions/README.md` 갱신(AT-03 3/3) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 게이트 찾은 것 | `verify1.json` | — | 0건 |
| D1 | root 로 돈 첫 게이트는 FAIL(305 s · VP-03 1 failed): 0351 AT-01 하위 에이전트 장면 180 s 시간 초과 | 이 컨테이너 root 실행 | 불필요(환경) | 기준 `3b2372ed`(구현 전) worktree 에서도 같은 1건 실패(차집합 ∅) · 0351 D1·0352 D3 과 같은 원인(root 의 `--dangerously-skip-permissions` 거부) · 비-root 게이트 PASS · Windows CI 통과 |
| D2 | 비-root 둘째 게이트는 FAIL(658 s 예산 초과 · VP-03 9 failed) | 이 컨테이너 | 불필요(환경 — 검증자 잔여물) | root 실행이 남긴 `CLAUDE_CODE_TMPDIR`(`/tmp/orcinus-orca`, root 700)에 CLI 가 쓰지 못해 시작하지 않았다(`NODE_DEBUG=child_process` 로 spawn 확인 · 출력 0). 소유를 넘긴 뒤 같은 트리 게이트 124 s PASS |
| D3 | 구현이 `handPrompts` 의 `ended \|\| signal.aborted` 를 `signal.aborted` 로 줄였다(설계 대비 차이) | `[구현자 기입]` · 시제품 대조 | 불필요(동치 확인) | `close()` `channel.ts:309→311`, `run()` finally `:888→894` 모두 `controller.abort()` 가 `ended = true` 보다 먼저이고 `signal` 은 그 controller 를 포함(`:98`) — 그 밖 `ended = true` 자리 없음(grep 2건). 구현 나머지는 시제품(부록 A·B)과 바이트 동일, `acpPromptText` 삭제만 더함 |
| D4 | ADR-021 결정 1 의 `_meta["` + `com.orcinus-orca/attachment` + `"]` 표기가 같은 이름을 두 번 적어 어색하다 | `docs/decisions/021-acp-prompt-submission.md:9` | 불필요(문구) | 뜻은 맞고 AT-03 이름 아홉이 모두 있다 — 다음에 이 ADR 을 고치는 턴(0354)이 다듬는다 |
| D5 | head 에 handoff 밖 커밋 둘(`0352309e`·`88a07ed6` — `test-pools.mjs` ENOENT 경쟁·시험 접두어) | `git log 3b2372e..HEAD` | 불필요(범위 밖) | `Handoff: none` 시험 도구 수정이고 0353 경로를 바꾸지 않는다. head CI 통과 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음. OpenCode 실제 CLI 시험은 사용자 PC 게이트 몫 — PASS 를 막지 않는다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D5 기록.
- INDEX: 0353 행을 archive history 로 옮김(PASS) — 대상 커밋은 `git cat-file -t` = commit · `origin/main` 조상 아님 → PR #676 브랜치 해시로 표기.
- 후보 표: 없음(0354 행은 이미 있다).

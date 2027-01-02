# Verify — 0352-acp-config-options

> `docs/handoff/0352-acp-config-options/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

RETURN_TO_PLAN — 막는 발견 2(고침 구현자 0 · 설계자 2). 게이트·CI 는 green 이지만 설정 옵션이 채널에 남아, 사용자가 OpenCode 변형을 "기본"으로 되돌려도 이전 변형이 다음 prompt 에 실린다(D1, 재현). 다음 주체 설계자(Claude).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `2e367f7bc`(r1) · 설계 `4e4b1f869` · 검증한 head `2e367f7bc` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`+` 줄만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(`git diff 4e4b1f8 2e367f7 -- tests gate.json` 0줄) · `check-handoff.mjs --overrides` 0352 Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 93 s / 600 s · 보호 시험 6/6 · pair 9/9 · 변이 73(red 73 · green 0 · SKIP 0) · 찾은 것 0. 비-root 사용자로 실행 — 근거는 D3 |
| CI | head `2e367f7bc` GitHub Actions `CI` run 49193182927(windows) **통과** — lint 0 error·20 warning · vitest 1329 파일 통과/5 skip · 14259 케이스 통과(1 expected fail · 9 skip) · `claude-acp-config` 1/1 · `claude-acp-content` 3/3 · `acp-config-adr` 3/3 · `node --test` 1575/1575. `Handoff protocol` run 49193182935 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 이 AC1(spawn 1 · 요청 모델·effort 열 · 첫·마지막 설정 갱신), IT-01 7사례 = §10 IT, IT-02 = AC7, ST-01 = AC3 칸들, IT-03 = AC5. UT 표 C1~C6 분기는 항 변이 70/70 red. 단 "값 없음 → 기본으로 되돌림" 칸은 어느 표에도 없다(D1) |
| 2 | production 경로 | ✅ AT-01 은 실제 `SessionRuntime`+`ClaudeAdapter`+번들 CLI(`claude-acp-config.cli.integration.test.ts:14-15,174-183`), IT-02 는 실제 `openCodeChannel` 에 흉내 연결만, ST-01 은 실제 `SessionRuntime` |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C6 cite 가 D-002~D-006·D-009 원문과 맞다 · 동치 등록 0. ⚠️ 갱신 메모(plan:59)가 AC4 를 인용하나 §7 에 AC4 행이 없다(D2) |
| 4 | ACTIVE Decision · Product/UX | ❌ 구현 = plan 목록 A·B 바이트 동일(목록 B 를 `7179d781f` 에 적용한 트리와 head 13파일 `diff` 0). 그러나 OpenCode 에이전트·변형을 비우는 사용자 흐름이 끝까지 성립하지 않는다(D1). Claude 쪽 모델·권한·effort 는 AT-01 로 성립 |
| 5 | diff 실패 모드 | ❌ 남는 상태: 채널 설정 값이 턴을 넘어 남아 "값 없음"이 "그대로"가 된다(D1) · D-008 "-32602 는 그 설정 없이 보낸다"도 OpenCode 에선 이전 값을 보낸다(D1). 늦은 응답·순서는 직렬 큐(C1 변이 red) · 종료는 `reset` 이 비움(C4 변이 red) · 세션 전 갱신은 `held`(`acp-lifecycle.ts:57-59`) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 7179d781f..2e367f7`: 1a 없음 · 1b 타입 2(같은 파일 시그니처용) · 2 의 `AcpConfigSpec`·`SpawnRecord` 등은 타입이고 `buildTurnContent` 는 diff 전부터 있던 것 · 3 없음. 범위 밖 `ui-thread-rules.mjs` 2행은 새 policy·e2e 파일이 소비 |
| 7 | 사람 실기 | 없음 — 설정 표시는 H5 범위(D-012) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · trailer 파싱(설계·구현 커밋 `%(trailers:only=true)` 모두 Agent·Handoff·Status) · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | OpenCode 변형(·에이전트)을 사용자가 "기본"으로 되돌려도 이전 값이 다음 prompt 에 실린다. UI "기본"은 `''`(`Controls.tsx:260`) → 요청에 실리지 않음(`chatStore.ts:1317,1449`) → `applySettings` 가 `if (value === undefined) continue`(`session-runtime.ts:1107`) → 채널 설정이 그대로 → `configured('variant')`(`channel.ts:306`)가 이전 값. 에이전트 변경·같은 공급자 모델 변경도 변형을 비우므로(`Controls.tsx:216` · `chatReducer.ts:2031`) 같다. 기준 `7179d781f` 은 턴 요청의 값만 실었다 | 체크리스트 4·5 · D-006·D-008 | 고침(설계자) | 재현: [`evidence/verify1/variant-sticky.repro.test.ts.txt`](evidence/verify1/variant-sticky.repro.test.ts.txt) 를 `app/src/agent/adapters/opencode/v1/` 에 `.test.ts` 로 두고 vitest — 셋째 prompt `variant === 'high'` 통과. plan 은 "값 없음"을 effort 만 경계로 두었다(D-012) — verify 1회째 설계 공백 |
| D2 | 갱신 메모가 `D-002·D-008 ↔ AC3·AC4` 를 인용하나 §7 에 AC4 행이 없다 | plan:59 ↔ §7 | 고침(설계자) | plan 내부 불일치 — D1 정정 때 AC 행을 맞춘다 |
| D3 | root 로 돈 게이트는 FAIL(272 s · VP-01 1 failed): 0351 AT-01 하위 에이전트 장면 180 s 시간 초과 | 이 컨테이너 root 실행 | 불필요(환경) | 기준 `7179d781f` 에서도 같은 1건 실패(차집합 ∅) · 0351 verify D1 과 같은 원인(root 의 `--dangerously-skip-permissions` 거부) · 비-root 게이트 PASS · Windows CI 3/3 |
| D4 | `session-runtime.ts:279-281,335-336` 주석이 아직 "라이브 setModel 은 생성 모델을 못 바꾼다 · 모델 변경 respawn" 이다 — D-003 과 반대 | 체크리스트 4 | 불필요(동작 무관) | 주석만이고 `modelChanged` 축은 지워졌다(C3 변이 red). D1 정정의 목록 B 에서 함께 고치길 권한다 |
| D5 | 같은 공급자 안에서 모델 목록이 바뀌고 다른 재시작 축이 안 움직이면, 새 모델은 -32602 로 건너뛰어 이전 모델로 답할 수 있다 | 체크리스트 5 | 불필요(근거 부족) | `modelOptions` 는 채널마다 고정(D-007)이고 목록 변경이 `providerSettings`·env 축을 늘 움직이는지 확인하지 못했다 — 못 본 것. 후보 표에 올리지 않는다 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D5.
- INDEX: `verify` · **RETURN_TO_PLAN** · 다음 주체 Claude · 라운드 2 · 대상 커밋 설계 `4e4b1f869` · r1 `2e367f7bc`(`git cat-file -t` commit · `origin/main` 미병합 — 작업 브랜치 해시).
- 후보 표: 없음.

## 판정 — verify 2회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 게이트 PASS · head CI green · ΔV1(D-013·D-014)이 처리기에서 성립하고 verify 1 D1·D2·D4 가 닫혔다. 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`, trailer `Agent: gemini`)과 다른 에이전트 — 모델 조건 해당 없음 |
| 대상 | 구현 커밋 `5877105eb`(r2) · 설계 `4e4b1f869`·ΔV1 `7ec08e6a2` · 검증한 head `5877105eb` |
| 확장 창 | verify 2회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음(ΔV1 은 verify 정정) |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만 · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(`git diff 7ec08e6 5877105 -- tests gate.json` 0줄) · `check-handoff.mjs --overrides` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 102 s / 600 s · 보호 시험 8/8 · pair 9/9 · 변이 89(red 84 · green 0 · SKIP 5) · 찾은 것 0. 비-root(`ubuntu`)로 실행 — verify 1 D3 |
| CI | head `5877105eb` GitHub Actions `CI` run 49204411246(windows) **통과** — lint 0 error·20 warning · vitest 1331 파일 통과/5 skip · 14266 케이스 통과(1 expected fail · 9 skip) · ST-02 3/3 · IT-04 1/1 · `claude-acp-config` 1/1 · `node --test` 1575/1575 · 호스트·preload 스모크 OK. `Handoff protocol` run 49204411259 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 없음(SKIP 5 는 회귀가 아님 — 아래 #3) |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ ST-02 3사례 = AC4 처리기 칸(없음→`default` · 이미 기본값이면 안 보냄 · `nope`→`default` 복구 · 모델·권한·effort 그대로), IT-04 = AC4 채널 칸(`default` 는 prompt 에 안 실림). UT 3케이스가 D-014 복구의 -32602/-32603/일반 오류 분기를 잡는다(`session-runtime.settings.test.ts`) |
| 2 | production 경로 | ✅ ST-02 는 실제 `SessionRuntime.send → applySettings`(흉내 포트만), IT-04 는 실제 `openCodeChannel`(흉내 연결). 둘의 접합은 `set variant=default` 하나이고 양쪽이 같은 값으로 잠근다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C2 cite(D-003·D-013·D-014)가 원문과 맞고 범위 1067-1138 이 `applySettings`(`session-runtime.ts:1097-1123`)를 덮는다 · M4 red · 동치 0. SKIP 5 = 직전 verify 변이 5개의 old 원문이 목록 C 로 다시 쓰임 — 같은 자리의 새 문장 M1·M2·`1113/1115-if·and` 변이가 red. `1108-ternary3`(요약 "4 passed")은 직접 재실행해 ST-02 실패 확인 |
| 4 | ACTIVE Decision · Product/UX | ✅ D-013: UI "기본"(`''`, `Controls.tsx:260`) → 요청에 없음(`send.ts:634-635`) → `agent/variant=default` 송신(`session-runtime.ts:1104-1108`) → 채널이 prompt 에서 뺌(IT-04). Claude 는 `agent`·`variant` 를 알리지 않아(`claude/adapter.ts:642,659,672`) `setConfig` 가 거짓 → 보내지 않음. D-014 복구 · D-004 계약 그대로 |
| 5 | diff 실패 모드 | ✅ 자동 연속 턴: listen 은 `applySettings` 를 안 거치고(`session-runtime.ts:432-446`), flush 는 원 요청을 펼쳐 에이전트·변형을 잇는다(`continuation.ts:70`) — 연속 턴이 기본값으로 되돌리지 않는다. 모델 변경 + 남은 변형은 모델이 먼저 바뀌고(차례 고정) 변형 -32602 → `default`. 복구 실패(-32603)는 턴 오류(UT) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 2e367f7..5877105`: 1a·1b·3 없음 · 2 의 `ClosePolicy` 는 이번 diff 가 만지지 않은 기존 타입 |
| 7 | 사람 실기 | 없음 — 설정 표시는 H5(D-012) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · trailer 파싱(ΔV1·r2 커밋 `%(trailers:only=true)` Agent·Handoff·Status, r2 Criteria-Met·Verified-By) · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D6 | Node registry 의 SD-01 행이 아직 `§5 · D-008`(SUPERSEDED)을 가리킨다 | plan:132 ↔ D-014 | 불필요(참조) | Ledger 가 D-008 → D-014 대체를 적고 `gate.json` C2 cite 는 D-013·D-014 다 — 판정 대상 계약은 하나로 읽힌다. 동작 무관 |
| D7 | 기본값을 받지 않는 채널이면(`default` 가 -32602) 값이 없는 턴마다 `default` 를 다시 보낸다 | 체크리스트 5 | 불필요(경계 안) | D-006 은 `default` 를 늘 선택지에 둔다(IT-02 첫 알림) — 그런 채널이 지금 없다. 보낸 뒤 그 설정 없이 이어 보내는 것은 D-014 그대로(UT "두 번 보내지 않는다") |
| D8 | 처리기 + 실제 OpenCode 채널을 한 시험으로 잇지 않는다 | 체크리스트 2 | 불필요 | 접합 값(`variant=default`)을 ST-02 가 내고 IT-04 가 받는다. verify 1 재현 파일은 채널 단독이라 r2 에서도 그대로 통과한다 — 고침은 처리기 쪽(ST-02 r1 red · r2 green, §19-E) |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1·D2·D4 닫힘 · D6~D8 추가.
- INDEX: 0352 행을 archive history 로 옮김 — `verify` · **PASS** · 대상 커밋 설계 `4e4b1f869`·ΔV1 `7ec08e6a2` · r1 `2e367f7bc` · r2 `5877105eb`(`git cat-file -t` commit · `origin/main` 미병합 — PR #676 브랜치 해시).
- 후보 표: 없음.

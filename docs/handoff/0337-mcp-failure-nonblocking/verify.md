# Verify — 0337-mcp-failure-nonblocking

> 검증 절차는 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## verify 1 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** PLAN_GAP 4건이 있어 설계자가 먼저다. D-5는 ΔV1이 D-005·AC10의 "URL `/new` 그대로·URL 변경 0회"를 바꾸지 않은 채 D-007·AC13(`/new/<draft 키>`로 replace)을 더한 plan 내부 모순이다. D-6~D-8은 창 안 확장 후보(채널이 넘기는 알려진 서버 목록 · 적용 실패 종류 구분 · Claude 형제 서버 이름 충돌)다. 이행 결함 4건(D-1~D-4)이 함께 남는다 — §10 좌표가 트리에 없는 자리 1곳, 규칙 칸 분기에 입력이 없는 자리 3곳. 운영 gate는 green(기준선 1파일 분리), AC는 ✅13 · ⚠️1(AC12) · 보류 1(AC11, D-006 OPEN)로 자기보고와 같다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0337-mcp-failure-nonblocking` |
| 검증자 | Claude Code |
| 일자 | 2026-11-30 |
| 대상 커밋/range | r1 `dcc4ea91` · r1.2 `93e9a4d5` · r1.3 `d1494f07`(설계 `c743d50d`·`2cda1672`·`495fef97` 사이). gate는 브랜치 HEAD `197f02da`에서 실행 — 모두 PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | V1 `c743d50d` · V1 정정 `2cda1672` · ΔV1 `495fef97` |
| V mode / 유효 V | 메타는 `Baseline V` / `V1` — §20 ΔV1이 실제로 적용돼 있어 유효 V는 `V1 + ΔV1`(D-5) |
| 라운드 | 1 → 2 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 1회째 — 창 안. ΔV1(사용자 결정) 노드도 창 안 |
| 독립 축(⑥) | 1축 3입력 — 도구 이름 → 서버 판정의 형제 이름 충돌(Claude 2 · OpenCode 1). Claude 2건 red → D-8 |
| 열거 sweep(⑦) | 1회째 전수 — EP-1 ①~⑦ 자리·항 12 · EP-3 ①~④ 13 · EP-2 ①~④ 10 · EP-5 ①② 2 · EP-6 ①~⑥ 13 = 50. 못 잡음 10(동치 5 · 이행 3 · 확장 2). 전수 잔여 0 |
| 발견 분류 | 이행 4 · 현재 0 · 확장 3(막음 3) · plan 내부 불일치 1 · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | 불필요 — §14 |
| 구현 주체·문맥 | 설계자 = 구현자(r1~r1.3) = 검증자(Claude). plan validity는 자기 설계 감사다 |

## 0. 기준선 / plan 변경 확인

- 구현 커밋 3개의 `plan.md` 변경은 `[구현자 기입]` 절뿐이다(헝크 시작 333·340·395·426행 — 모두 READY self-review 뒤).
- Decision 변경: D-006 ACTIVE → OPEN(`2cda1672`, 설계 커밋) — r1.2가 0224 계약(`chatStore.agentKind.test.ts` "retains the lock after failure")과의 충돌을 드러냈다. **사용자 결정 대기 — 이 verify는 D-006을 판정하지 않는다.** AC11 보류.
- D-007·AC13~AC17 추가(`495fef97`, 사용자 "1번으로 진행"·"그렇게 진행하라").
- 채점 기준: 현재 plan 원문. 단 AC10 "URL 변경 0회"는 AC13과 모순이라(D-5) 채점에서 뺐다.

### Plan validity

| 검사 | 판정 | 근거 |
|---|---|---|
| V mode·유효 V | **PLAN_GAP(D-5)** | 메타 `V mode Baseline V`·`유효 V V1`인데 §20이 ΔV1을 적용했다. ΔV1은 D-005("URL은 `/new` 그대로")·AC10("URL 변경 0회")을 CHANGED/SUPERSEDED로 표시하지 않아 AC13("`/new/<draft 키>`로 replace")과 모순이다 |
| NEW node ↔ REQUIRED pair | **PLAN_GAP(D-5)** | ΔV1 VP-10·VP-11은 산문 한 줄뿐 — production path·자리별 직접 oracle 칸이 없다(EP-6 ①~⑥에 좌표 없음) |
| §10 자리 목록 | 유효(EP-1·EP-2는 검색 명령·자리·제외가 고정) · EP-6은 검색 명령 없음(D-5에 포함) | §10 |
| `SUPERSEDED` 이관 | 유효 | VP-07 → 0332 VP-36 |
| 운영 gate | 유효 | §7-A |

## 1. Product & UX / ACTIVE Decision 요약

| Decision | 기대 결과 | production path · 이번 관측 |
|---|---|---|
| D-001·D-002 | MCP 준비 실패 → 입력 전송, 그 서버 제외 | Claude `input-resources.ts:197-208` · `adapter.ts:835-870` / OpenCode `mcp-control.ts:205-297` · E1-1·E2-1·E2-2 red |
| D-003 | 관문 거부: Claude PreToolUse · OpenCode `permission.asked` reject | `mcp-exclusion.ts` 훅(`adapter.ts:773`) · `channel.ts:488-503` · E3-1·E3-3a red |
| D-005 | 첫 전송 실패 → 대화 화면·오류 배너 | `NewChatLandingPage.tsx:17-21` `sendCount` · E5-1 red |
| D-007 | 세션 전 실패 → `/new/<draft 키>` · 재전송 성공 → `/chat/<id>` | `useChatRouteSync.ts` · `router.tsx:36` · `chatStore.ts` `send`·`activateDraft` · E6-1~E6-5 red |
| D-006 | (OPEN) | 판정 안 함 |

## 2. 구현 결과 비판적 검토

| 질문 | 판정 | 근거 |
|---|---|---|
| 실패 방식 | 열림 쪽 | 준비 실패는 모두 제외로 바뀌고 abort만 전파(E1-1t·E1-6t·E2-3t red) |
| 과잉 거부 | **있음(가정 입력)** | Claude 판정은 접두 비교라 제외 `a`가 연결된 `a__b`의 도구를, 제외 `a.b`가 연결된 `a_b`의 도구를 거부한다(⑥ red). OpenCode는 알려진 서버 중 최장 별칭으로 피한다 → D-8 |
| 입력 사이 공유 | 의도 | 제외 집합은 채널 클로저 1개를 입력마다 덮어쓴다(`adapter.ts:869` · `channel.ts:232`) — D-003 "입력마다 다시 계산" |
| 구현자 선조치 | 2건 확인 | r1 ① 적용 실패 종류 구분(`mcp-control.ts:256`) — 잠기지 않음(D-7) · r1.3 ② 세션 전 종료 이벤트의 새 대화 게이트 해제(`chatStore.ts` `receive`) — E6-7 red |

## 3. 역방향 탐색

`scan-surface.sh c743d50d..d1494f07` 후보 중 0337 신규 export `claudeMcpServerOf`·`makeMcpExclusionHook`·`openCodeMcpServerOf`·`isExcludedOpenCodeTool`·`activateDraft`·`useFailedNewChatDraftKey`·`knownServers`는 모두 production 호출자가 있다(`adapter.ts:773` · `channel.ts:491` · `useChatRouteSync.ts`). 0332 변경이 같은 범위에 섞여 있어 그 후보는 0332 verify 몫이다.

## 4. 증거 재측정 — 고장 이력

- 하네스: `mutate.py` · spec [`verify-r1/sweep.jsonl`](verify-r1/sweep.jsonl)(+ 메모리 부족으로 끊긴 뒤 이어 돌린 `sweep-rest.jsonl`) · oracle M = Claude·OpenCode 7파일, R = 렌더러 4파일 + `features/chat/store`(507케이스, 원본 green 확인).
- 끊김: E2-5(`if (!unconfirmed && !applyFailed)` → `if (true)`)가 `continue` 무한 반복으로 메모리를 다 써 하네스가 kill됐다. 남은 파일 1개(`mcp-control.ts`)를 `git checkout`으로 되돌린 뒤 `timeout 45`로 다시 돌려 시간 초과(124) = 잡음으로 적었다.
- 원복: 두 실행 모두 `# 원복 확인: 모든 파일 원문 그대로` · `git status` 앱 변경 0.

| ID | 자리 | 종류 | 결과 | 근거 | 분류 |
|---|---|---|---|---|---|
| E1-1·E1-1b·E1-1t | EP-1 루프 catch(미등록 기록·제외·abort) | 제거·호출 대체 | 잡음 3 | `input-resources.test.ts` · `adapter.native-plugins.test.ts` | — |
| **E1-2** | `input-resources.ts:174` ② OFF 시작 대기 초과 throw → return | 호출 대체 | **동치** | 뒤 확인 루프(`:185-195`)가 pending·마감 초과로 다시 throw → 같은 제외 | 동치 |
| **E1-3** | ③ 출처 변경 throw → return | 호출 대체 | **동치** | 같은 확인 루프가 미등록으로 throw → 같은 제외 | 동치 |
| E1-4·E1-6·E1-6t | ④·⑥ | 호출 대체·제거 | 잡음 3 | 같음 | — |
| E1-7a~c | ⑦ 미등록 항·재시작·제외 대입 | 제거 | 잡음 3 | 같음 | — |
| **E1-7d** | `adapter.ts:854` ⑦ 범위 조회 실패 catch → 전부 제외 → 제외 0 | 빈 값 | **못 잡음** | `gitRootLineage` 실패 입력이 없다 | 이행 → D-2 |
| E3-1·E3-1b | ① 훅 등록 · 누적 변이(VP-02 등록) | 제거·다른 값 | 잡음 2 | `adapter.native-plugins.test.ts` AC1·AC4 | — |
| E3-2a·b·d | ② 원문·정규화 접두 · deny | 제거·다른 값 | 잡음 3 | `mcp-exclusion.test.ts` · AC1 | — |
| E3-2c·E3-2e | ② `mcp__` 조기 반환 · 이벤트 이름 가드 | 제거 | **동치 2** | 접두 비교가 비MCP를 이미 거른다 · 훅은 `PreToolUse` 아래에만 등록된다 | 동치 |
| E3-3a~c | ③ reject 분기·값·제외 대입 | 제거·다른 값 | 잡음 3 | `adapter.test.ts` 'sends the prompt when the selected MCP cannot be confirmed…' | — |
| **E3-3d** | `channel.ts:495` 알려진 서버 목록 → `[]` | 빈 값 | **못 잡음** | 채널 테스트에 형제 접두 이름(`a`·`a_b`)이 없다 | 확장 → D-6 |
| E3-4a~c | ④ 최장·정규화·알려진 서버 합집합 | 제거·다른 값 | 잡음 3 | `opencode/v1/mcp-exclusion.test.ts` | — |
| E3-4d | ④ 빈 제외 조기 반환 | 제거 | **동치** | 빈 집합이면 소유자가 제외에 있을 수 없다 | 동치 |
| E2-1·E2-2·E2-2b·E2-3b·E2-3t·E2-4·E2-4b | EP-2 ①~④ | 제거·다른 값 | 잡음 7 | `mcp-connection.test.ts` · `mcp-reconcile.test.ts` | — |
| **E2-3a** | `mcp-control.ts:256` 적용 실패 종류 구분 → 항상 `applyFailed` | 고정값 | **못 잡음** | 해제가 아닌 적용 실패(연결 호출 실패) 입력이 없다 | 확장 → D-7 |
| E2-5 | 미확인 시 대기 건너뛰기 → 항상 대기 | 고정값 | 잡음(시간 초과) | 무한 `continue` | — |
| E5-1·E5-2 | EP-5 ①② `sendCount` | 제거 | 잡음 2 | `NewChatLandingPage.failure.test.ts` · `useChatRouteSync.test.ts` | — |
| E6-1~E6-5·E6-6b·E6-7·E6-8 | EP-6 ①~⑤ · 활성화 · 게이트 해제(선조치) · inflight 항 | 제거·호출 대체 | 잡음 10 | `router.draft.test.ts` · `useChatRouteSync.test.ts` '세션 전 실패 초안의 전용 URL' | — |
| **E6-6a** | `chatStore.ts:1761` ⑥ `activateDraft` 조건(draft 접두·세션 없음·이어가기 아님) → `!e`만 | 제거 | **못 잡음** | 세션 있는 키·이어가기 초안 키로 `/new/<키>`에 들어오는 입력이 없다 | 이행 → D-3 |
| **E6-9** | `chatStore.ts:3455` 실패 초안 판정의 "이어가기 아님" 항 제거 | 제거 | **못 잡음** | 이어가기 초안 실패 입력이 없다 | 이행 → D-4 |

- 검산: 시도 50 = 잡음 40 · 못 잡음 5 · 동치 5. 못 잡음 분류: 이행 3(D-2·D-3·D-4) · 확장 2(D-6·D-7).
- E1-2 동치는 행동이 같다는 뜻이지 자리 ②가 관측된다는 뜻이 아니다 — §10 ② 좌표 `excludes an OFF target still pending at the deadline`은 트리에 없다(`rg -n "still pending at the deadline" app/src` → 0). OFF 대상이 마감을 넘겨 pending인 입력을 쓰는 테스트가 하나도 없다 → D-1.
- 독립 축(⑥): [`verify-r1/axis.test.ts.txt`](verify-r1/axis.test.ts.txt) — Claude `claudeMcpServerOf('mcp__a__b__search', ['a'])` → `'a'`(기대 undefined) · `('mcp__a_b__search', ['a.b'])` → `'a.b'` red · OpenCode 같은 형태 green.

## 5. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-05 (MD-01 ↔ UT-01) | **PAIR_FAIL** (root) | D-1 — EP-1 ② 좌표 부재 |
| VP-06 (MD-02 ↔ UT-02) | PASS — 확장 D-8 별도 | E3-2a·b · E3-4a~c |
| VP-03 (AR-01 ↔ IT-01) | PASS | E3-1 · SDK mock이 받은 실제 훅 호출 |
| VP-04 (AR-02 ↔ IT-02) | PASS — 확장 D-6 별도 | E3-3a~c |
| VP-02 (SD-01 ↔ ST-01) | PASS | E3-1b 누적 변이 red(AC4) · AC7 `['tool','other']→['other']→[]` |
| VP-01 (R-01 ↔ AT-01) | **PAIR_FAIL** — D-2(⑦ catch 분기) · BLOCKED_BY:VP-05(②) | AC1~AC7 좌표 실행 green |
| VP-08 (R-03·MD-04) | PASS(AC10 동작) · AC11 보류(D-006 OPEN) · AC10 URL 조항 제외(D-5) | E5-1·E5-2 |
| VP-10·VP-11 (ΔV1) | **PAIR_FAIL** — D-3·D-4 · 행 미고정(D-5) | E6-* |
| VP-09 (R-04) | 사람 실기 대기 | AC12 |

### AC 세부와 합계

- AC1~AC7 ✅(좌표 green · 자리별 변이 잡음) · AC10 ✅(대화 화면·배너 — URL 조항은 D-5) · AC13~AC17 ✅(`useChatRouteSync.test.ts` 4 · `router.draft.test.ts`) · AC12 ⚠️ 사람 실기 · AC11 보류.
- 합계 재측정: `✅ 13 · ⚠️ 1 · ❌ 0 = 활성 14`(AC11 보류 · AC8·AC9 이관) · 커밋 `d1494f07` `Criteria-Met: 13/14` · INDEX `AC ✅13·⚠️1` — 일치. 이행 결함 D-1~D-4는 AC 동작이 아니라 §10 자리·규칙 분기의 잠금이라 AC 표를 바꾸지 않는다.

### 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 · lint · typecheck | PASS | [0336 verify §5](../0336-auto-update-setting/verify.md)와 같은 HEAD 실행 — lint 0 error · 19 warning(0337 파일 0) |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,200파일 중 실패 1 = `claude-input.cli.integration.test.ts` 8케이스, root 권한 CLI 거부 — 이 파일은 `17377100..HEAD`에서 바뀌지 않음. r1.3 보고의 `navSections.render.test.ts` 실패는 이번 실행에서 green |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1266 · # pass 1266 · # fail 0` |
| `electron-vite build` · `smoke-hosts` · `smoke-preload` | PASS | 셋 다 exit 0 · "데이터 → 에이전트 기동 · 피어 · 창 포트 요청 · 에이전트 → 데이터 종료" · "require 는 electron 뿐 · 다리 `ooBridge` 노출(키 7)" |
| message-bus | PASS | `dcc4ea91`·`93e9a4d5`·`d1494f07`·설계 3커밋 trailer 파싱 = 적힌 키 그대로 |

## 8. 사람 실기

| 항목 | 기계 검증 | 남은 사람 실기 |
|---|---|---|
| AC12 | 제외 계산·관문 거부·이름 판정 단위 | 실제 하네스의 MCP 도구 이름·OpenCode 권한 이름이 가정과 같은지 — 접속 불가 MCP(Claude)·인증 실패 MCP(OpenCode)를 켠 채 새 대화 전송 → 답변 옴 · 그 도구 호출 거부 |

## 9. 게이트 재실행

- 게이트가 작업 트리를 바꿨는가: 없음(lint는 `--fix` 없이).
- 잔여물: 하네스 kill로 남은 `mcp-control.ts` 1곳을 되돌렸다. 독립 축 테스트 파일은 실행 뒤 지웠다(`git status` 앱 변경 0).

## 11. Repository operation checks

- INDEX: 상태 `IMPL_DONE` · 다음 주체 `Claude (verify 1)` 하나 · 대상 커밋 자리표시자 → 이번에 기입(PR 브랜치 해시).
- `[구현자 기입]`: r1은 7필드 모두 있다. r1.2·r1.3은 한 표(설계 리뷰·강제 지점·잠금·구현 보고·gate)로 접혔고 Product/UX 파생·놓친 잠재 문제·Review Signals 행이 없다 — 둘 다 같은 handoff 안 후속 턴(회귀 수정·사용자 결정 ΔV)이라 막지 않고 기록한다(D-9).

## 13. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-1 | §10 EP-1 ② 좌표 `excludes an OFF target still pending at the deadline` 부재 — OFF 시작 대기 초과 입력을 쓰는 테스트 0 | 이행 — §10 EP-1 ② "직접 oracle" 원문 | BLOCKING | 구현: 가짜 시계로 OFF pending 마감 초과 → 제외 단언 |
| D-2 | `adapter.ts:854` 범위 조회 실패 → 전부 제외 분기에 입력 없음(E1-7d) | 이행 — EP-1 ⑦ "그 밖 → 제외 갱신 후 계속" | BLOCKING | 구현: `gitRootLineage` 실패 입력 → 대상 전부 deny |
| D-3 | `activateDraft` 조건(세션 있음·이어가기 초안 거부) 입력 없음(E6-6a) | 이행 — EP-6 ⑥ "세션 없는 비이어가기 초안만" | BLOCKING | 구현: 두 입력 → `/new`로 replace |
| D-4 | 실패 초안 판정의 "이어가기 아님" 항 입력 없음(E6-9) | 이행 — AC13 "(inflight 아님 · `sendCount > 0` · 이어가기 아님)" | BLOCKING | 구현: 이어가기 초안 실패 → URL 변경 0 |
| D-5 | ΔV1이 D-005·AC10 URL 조항을 바꾸지 않아 AC13과 모순 · 메타 V 미갱신 · VP-10·11 행(path·자리별 oracle)·EP-6 검색 없음 | plan 내부 불일치 | PLAN_GAP | 설계: D-005·AC10 CHANGED → D-007, 메타 `V1 + ΔV1`, VP-10·11 행·EP-6 좌표 고정 |
| D-6 | 채널이 판정에 넘기는 알려진 서버 목록(`channel.ts:495`)이 잠기지 않음(E3-3d) | 확장 — EP-3 ④ 최장 별칭은 단위로만 | PLAN_GAP(창 안) | 설계: VP-04 입력에 형제 접두 서버 채택 또는 경계 |
| D-7 | 적용 실패 종류 구분(`mcp-control.ts:256`, 구현자 선조치)이 잠기지 않음(E2-3a) | 확장 — EP-2 ③ 칸에 없는 구분 | PLAN_GAP(창 안) | 설계: 구분 채택(③ 칸에 "해제 아닌 적용 실패 → 전부 미확인") 또는 경계 |
| D-8 | Claude 판정이 형제 서버를 거부한다 — 제외 `a` → 연결된 `a__b` · 제외 `a.b` → 연결된 `a_b`(⑥ red) | 확장 — EP-3 ② 규칙 칸("원문 또는 정규화 접두")대로지만 D-001 주어(그 서버의 도구)보다 넓다 | PLAN_GAP(창 안) | 설계: 알려진 서버 최장 일치 채택 또는 경계 |
| D-9 | r1.2·r1.3 `[구현자 기입]` 필드 접힘 | 비귀속(기록) | NON_BLOCKING | 다음 구현 턴부터 7필드 |

- 사용자 결정 대기(판정 밖): **D-006**(세션 없는 실패 초안의 하네스·모드 고정 해제 ↔ 0224 D-007 "잠금 유지"). AC11은 그 결정 뒤 활성화한다.

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | BLOCKING | — | 열림 | — | 새 실행 |
| D-2 | BLOCKING | — | 열림 | — | 새 실행 |
| D-3 | BLOCKING | — | 열림 | — | 새 실행 |
| D-4 | BLOCKING | — | 열림 | — | 새 실행 |
| D-5 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-6 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-7 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-8 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-9 | NON_BLOCKING | — | 열림 | — | 새 실행 |

## 14. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 1회째 — 의무 트리거 없음 | — |

- 구현자 강제 지점 표가 EP-1을 7/7로 닫았지만 ② 좌표는 없었다 — 표가 자리별 좌표가 아니라 파일 단위 케이스 수(`input-resources.test.ts` 6케이스)를 적었다.
- 독립 축(⑥) 발견 1(D-8, 확장).

## 15. 결론

- 상태: RETURN_TO_PLAN · verify 1회째(창 안).
- 리뷰 불필요 — verify 1회째, 의무 트리거 없음.
- pair: PASS 5 · root PAIR_FAIL 3(VP-05 · VP-01 · VP-10·11) · 사람 실기 1(VP-09).
- PLAN_GAP: D-5 → VP-08·VP-10·VP-11 · D-6 → VP-04 · D-7 → VP-05 · D-8 → VP-06.
- AC: ✅13 · ⚠️1 · ❌0 = 활성 14 · AC11 보류.
- 다음 단계: 설계자가 D-5~D-8을 ΔV2로 고정(별도 설계 커밋) → 구현자는 D-1~D-4 입력과 채택된 확장 입력을 더한다. D-006은 사용자 결정.

---

## verify 2 — FAIL

**판정: FAIL.** verify 1의 이행 결함 D-1~D-4와 PLAN_GAP D-5~D-8은 모두 닫혔다(인용 변이 red · ΔV2 정정·채택·경계). 그러나 ΔV2가 새로 열거한 EP-6′의 규칙 칸 항 셋과 자리 하나가 잠기지 않았다 — ⑦ `clientKey` 일치 항(D-10) · ⑧ `draft:` 접두 항(D-11) · ⑨ "세션 없음" 항(D-12) · ⑩ 구독 훅이 좌표 테스트에서 mock돼 실행 구간 밖(D-13). 모두 규칙 칸·자리 원문을 인용할 수 있는 이행 결함이라 구현자가 입력을 더한다. 운영 gate는 green(기준선 분리), AC는 ✅14 · ⚠️1(AC12 실기) / 활성 15로 자기보고와 같다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | ΔV2 설계 `ad493988` · r2 구현 `d93bd427`(테스트 5파일). gate는 브랜치 HEAD `db2ac8cb`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | V1 `c743d50d`·`2cda1672` · ΔV1 `495fef97` · ΔV2 `ad493988` |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 + ΔV2`(메타 정정 확인) |
| 라운드 | 2 → 3 |
| 상태 | FAIL |
| 확장 창 | verify 2회째 — 창 안. ΔV2의 사용자 결정 노드(R-03·AT-03 — D-008)는 이 verify부터 2회 동안 창 안 |
| 독립 축(⑥) | 1축 2입력 — 세션 전 실패를 `error`가 아니라 `turn.aborted`로 끝냄(PROBE-A: `/new/<키>`로 replace + `agentKindLocked` true) · `/new/<키>`에서 재전송이 다시 실패(PROBE-B: navigate 0 · 활성 키 유지). 2/2 green, 발견 0 |
| 열거 sweep(⑦) | ΔV2 범위 — EP-6′ ①~⑩ 자리·규칙 칸 항(항마다 1변이: ② N2 · ③ E6-2a·b · ④ E6-4 · ⑤ E6-3·E6-3b·N5 · ⑥ E6-7 · ⑦ E6-5·N7-prefix·N7-client · ⑧ E6-6a·N6-6c·N6-6d·N8-e·N8-prefix · ⑨ E6-8·E6-9·N9-prefix·N9-e·N9-session·N9-count · ⑩ N10) · EP-2 ③′-a·b(E2-3a·b) · EP-3 ③′(E3-3d) · AC11′ 잠금 유지(N11 — r1.2가 지운 해제 코드 복원) + verify 1 50행·r2 3행 재실행 = 65행. 전수 잔여 0 |
| 발견 분류 | 이행 4 · 현재 0 · 확장 0 · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | 불필요 — 아래 Review Signals |
| 구현 주체·문맥 | 설계자 = 구현자(r2) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r2 커밋 `d93bd427`의 `plan.md` 변경은 `[구현자 기입] r2` 절 추가뿐이다(헝크 1개, 522행부터 49줄). 규범 행은 `ad493988`만 바꿨다 — 기준선 성립.
- ΔV2 정정 확인: 메타 `V mode`·`유효 V`가 `V1 + ΔV1 + ΔV2`로 갱신됐고, D-005 URL 조항은 AC10′로 대체(D-5 닫힘). D-008(사용자 “337 실패 잠금 유지”)이 D-006을 대체했다.
- EP-6′ 자리 검색을 `site_census.mjs`로 다시 돌렸다 — 미분류 0 · 목록만 0(정의 줄 `:1758`·`:3451`·`:3462`는 `declaration` 참고 — 목록 범위가 본문까지 덮는다).
- §10 좌표 실재: D-1 `excludes an OFF target still pending at the deadline` · D-2 '…mutation scope cannot be resolved (0337 EP-1 ⑦)' · ③′-b · EP-3 ③′ · AC10′·AC11′ 좌표 6개 모두 트리에 있다(`rg -n`).

### 1. 증거 재측정 — 고장 이력

- 하네스: `mutate.py` · spec·결과 [`verify-r2/`](verify-r2/) — oracle M(Claude·OpenCode 7파일, 76케이스) · R(렌더러 4파일 + `features/chat/store`, 510케이스). E2-5는 무한 반복이라 `timeout 45`(124 = red). 원복 `# 원복 확인: 모든 파일 원문 그대로`.
- 하한: ① ΔV2 등록 변이 4(E2-3a · E2-3b · E3-3d · ΔV1 ③④⑤ 제거 E6-2b·E6-4·E6-3) · ② D-1~D-4·D-6·D-7 인용 변이(N1-2b · E1-7d · E6-6a·N6-6c·N6-6d · E6-9 · E3-3d · E2-3a) · ③ verify 1 `못 잡음` 5 · `동치` 5 · ④ oracle 5파일이 바뀌어 verify 1 50행 전부 · ⑤ E2-3a/E2-3b(적용 실패 두 방향) · ⑥ 메타 · ⑦ 메타.

| ID | 자리 | 종류 | 직전 결과 | 결과 | 근거 | 분류 |
|---|---|---|---|---|---|---|
| N1-2b | `input-resources.ts:174` ② 시작 대기 초과 throw → `break` | 호출 대체 | — | 잡음 | 'excludes an OFF target still pending at the deadline' | — (D-1 닫힘) |
| E1-7d | `adapter.ts:854` 범위 조회 실패 → 제외 0 | 빈 값 | 못 잡음 | **잡음** | '…mutation scope cannot be resolved (0337 EP-1 ⑦)' | — (D-2 닫힘) |
| E6-6a · N6-6c · N6-6d | `activateDraft` 조건 전체 · 세션 항 · 이어가기 항 | 제거 | 못 잡음 · — · — | **잡음 3** | 'EP-6 ⑥ 세션이 생긴 키 · 이어가기 초안 키로 /new/<키>에…' | — (D-3 닫힘) |
| E6-9 | `chatStore.ts:3455` 실패 초안 판정의 이어가기 항 | 제거 | 못 잡음 | **잡음** | 'AC13 이어가기 초안이 세션 없이 실패하면…' | — (D-4 닫힘) |
| E3-3d | `channel.ts:495` 알려진 서버 → `[]` | 빈 값 | 못 잡음 | **잡음** | `opencode/v1/adapter.test.ts` 'judges a tool permission against every known server…' | — (D-6 닫힘) |
| E2-3a · E2-3b | `mcp-control.ts:256` 항상 `applyFailed` · 항상 `unconfirmed` | 고정값 | 못 잡음 · 잡음 | **잡음 2** | 'treats a non-removal failure…(③′-b)' · 기존 ③′-a | — (D-7 닫힘) |
| N11 | `chatReducer.ts` 세션 없는 실패 뒤 `agentKindLocked: false`(r1.2가 지운 해제 복원) | 호출 대체 | — | 잡음 | 3 failed — `chatReducer.draftLock` · `chatStore.agentKind` 'retains the lock after failure' · AC14 활성화 뒤 잠금 | — (AC11′) |
| N2 · N5 · N8-e · N9-prefix | ② 경로 패턴 · ⑤ `failedDraftKey == null` 항 · ⑧ 엔트리 있음 항 · ⑨ 접두 항 | 다른 값·제거 | — | 잡음 4 | `useChatRouteSync.test.ts` 전용 URL 묶음 | — |
| **N7-client** | `chatStore.ts:1309` ⑦ `getState().sessions[activeKey]?.clientKey === activeKey` 항 제거(활성 `draft:` 키면 재사용) | 제거 | — | **못 잡음** | 이어가기(fork) 초안의 첫 전송 입력이 없다 — 변이면 fork 초안 키가 새 키 대신 재사용된다 | **이행 → D-10** |
| N7-prefix | ⑦ `activeKey.startsWith('draft:')` 항 제거 | 제거 | — | 못 잡음 | `clientKey`는 언제나 `draft:<uuid>` 값만 받는다(`chatStore.ts:1337·1354·1945·1951·2030·2039` 모두 `draftKey`) — `clientKey === activeKey`면 접두가 이미 참 | 동치 |
| **N8-prefix** | `chatStore.ts:1761` ⑧ `!key.startsWith('draft:')` 항 제거 | 제거 | — | **못 잡음** | 확인 실행: `/new/__new__` 진입 입력을 임시로 더하면 원본은 `/new`로 replace, 변이는 `__new__`를 활성화(red) — 좌표 집합에 그 입력이 없다 | **이행 → D-11** |
| **N9-session** | `chatStore.ts:3456` ⑨ `session.sessionId == null` 항 제거 | 제거 | — | **못 잡음** | 세션이 생긴 `draft:` 키가 활성인 채(성공한 첫 대화) 판정을 부르는 입력이 없다 — 변이면 그 키를 실패 초안으로 돌려준다(순수 셀렉터 출력이 갈린다) | **이행 → D-12** |
| N9-e | ⑨ `!e` 항 제거 | 제거 | — | 못 잡음 | 활성 키는 엔트리와 함께만 바뀐다 — 엔트리 삭제 자리(`:865`·`:1369`·`:1676`)는 활성 키를 함께 옮기고 `pruneUnsentContinuityDrafts`(`:1805`)는 활성 키를 뺀다. 규칙 칸 ⑨에 없는 항 | 동치 |
| N9-count | ⑨ `session.sendCount > 0` 항 제거 | 제거 | — | 못 잡음 | `sendCount` 쓰기는 초기 0(`chatReducer.ts:544`)과 `BEGIN_TURN` +1(`:1028`)뿐이고, 이어가기 아닌 `draft:` 엔트리는 모두 `BEGIN_TURN`으로 생긴다(`chatStore.ts:1355`·`:1952`) — 접두 항이 참이면 `sendCount ≥ 1` | 동치 |
| **N10** | `chatStore.ts:3463` ⑩ 구독 훅 → `useChatStore(() => null)` | 고정값 | — | **못 잡음** | ⑩의 좌표 AC13(`useChatRouteSync.test.ts`)이 `useFailedNewChatDraftKey`를 셀렉터 재구현으로 mock한다(`:59`) — 자리가 실행 구간 밖 | **이행 → D-13** |
| E1-2 · E1-3 · E3-2c · E3-2e · E3-4d | verify 1 동치 5행 | — | 동치 | 동치(green) | 코드 불변 — verify 1 근거 그대로 | 동치 |
| 나머지 40행 | verify 1·r2 `잡음` 행 | verify 1과 같음 | 잡음 | 잡음 | `red → green` 0 | — |

- 검산: 65 = 잡음 53 · 못 잡음 12(동치 8 · 이행 4). 동치 8 = verify 1의 5 + N7-prefix · N9-e · N9-count.
- 확인 실행(임시 테스트, 실행 뒤 원복): PROBE-P `/new/__new__` — 원본 green · N8-prefix red. PROBE-S(성공한 첫 대화 뒤 `/new`)는 원본·N9-session 모두 green이라 화면 경로로는 아직 갈리지 않았다 — D-12의 근거는 규칙 칸 원문과 셀렉터 출력 차이다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-05 (MD-01 ↔ UT-01) | PASS | EP-1 ①~⑦ · EP-2 ③′-a·b — N1-2b · E1-* · E2-* red |
| VP-06 (MD-02 ↔ UT-02) | PASS(REGRESSION) · 선언 경계 ④ | E3-2a·b·d · E3-4a~c red · D-8 형태는 경계 |
| VP-03 (AR-01 ↔ IT-01) | PASS | E3-1 |
| VP-04 (AR-02 ↔ IT-02) | PASS | E3-3a~d |
| VP-02 (SD-01 ↔ ST-01) | PASS | E3-1b |
| VP-01 (R-01 ↔ AT-01) | PASS | AC1~AC7 좌표 · E1-7d red |
| VP-08 (R-03·MD-04) | PASS | AC10′ · AC11′(N11 red) · E5-1·E5-2 |
| VP-11′ (MD-05 ↔ UT-05) | **PAIR_FAIL** (root) | D-10 · D-12 · D-13(⑦~⑩) |
| VP-10′ (R-05 ↔ AT-05) | **PAIR_FAIL** — D-11(⑧) · BLOCKED_BY:VP-11′(⑦·⑨·⑩) | ①~⑥ red |
| VP-09 (R-04) | NOT_REQUIRED(ΔV2) — 사람 실기 대기 | AC12 |

- AC: `✅ 14 · ⚠️ 1 · ❌ 0 = 활성 15` — 커밋 `d93bd427` `Criteria-Met: 14/15` · INDEX 일치. D-10~D-13은 §10 자리·규칙 칸 항의 잠금이라 AC 동작 판정을 바꾸지 않는다.

### 3. 현재 변경의 운영 gate

[0335 verify 2 §gate](../0335-compositor-scroll/verify.md)와 같은 HEAD 실행.

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only “no-copies ok · 2552 files” · doc-inventory “prose ok · links ok” · product-naming “2970파일 · 허용 7” · test-budgets “18 real-git suites ok” · ui-thread OK · compositor-rules “발견 4 · 허용 4” |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning — 경고 파일 중 이번 handoff가 바꾼 파일 0 |
| `npm run typecheck` | PASS | 3분할 오류 0 · exit 0 |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,202파일 중 1 failed · 1,197 passed · 4 skipped / 11,439케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`: `--dangerously-skip-permissions cannot be used with root/sudo privileges`(uid 0). 그 파일은 `17377100..HEAD`에서 바뀌지 않았다(`git log` 0) — 환경 원인. 구현 보고의 `discovery-cache` 간헐 실패는 이번 실행에서 나지 않았다 |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1269 · # pass 1269 · # fail 0` |
| `electron-vite build` · `smoke-hosts` · `smoke-preload` | PASS | exit 0 · “데이터 → 에이전트 기동 · 피어 · 창 포트 요청 · 에이전트 → 데이터 종료” · “require 는 electron 뿐 · 다리 `ooBridge` 노출(키 7)” |
| 작업 트리 | 변화 없음 | 실행 뒤 `git status` — 이번 verify 문서·`verify-r2/` 외 0 |

### 4. Repository operation checks

- INDEX 대상 커밋: ΔV2 `ad493988` · r2 `d93bd427` 기입. `[구현자 기입] r2` 7필드 모두 있다(D-9 닫힘).
- trailer: `d93bd427` → Agent·Handoff·Status·Criteria-Met·Criteria-Pending·Verified-By·Co-Authored-By·Claude-Session · `ad493988` → Agent·Handoff·Status(designed)·Co-Authored-By·Claude-Session.
- 확인 실행 임시 테스트는 원본 파일로 되돌렸다(`git status` 앱 변경 0).

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-10 | EP-6′ ⑦ `clientKey` 일치 항이 잠기지 않음(N7-client) | 이행 — ⑦ 규칙 “그 엔트리의 `clientKey`가 같으면 그 키” · ΔV1 “이어가기 초안은 새 키” | BLOCKING | 구현: 이어가기 초안 첫 전송 → 페이로드 `clientKey`가 그 초안 키가 아님 |
| D-11 | EP-6′ ⑧ `draft:` 접두 항이 잠기지 않음(N8-prefix) | 이행 — ⑧ 규칙 “`draft:` 접두 … 일 때만 활성화” | BLOCKING | 구현: `/new/__new__`(접두 없는 키) 진입 → 활성화 0 · `/new` replace |
| D-12 | EP-6′ ⑨ “세션 없음” 항이 잠기지 않음(N9-session) | 이행 — ⑨ 규칙 “… 세션 없음 …” | BLOCKING | 구현: 세션이 생긴 `draft:` 활성 키 · inflight 아님 · `sendCount > 0` → `failedNewChatDraftKey` null |
| D-13 | EP-6′ ⑩ 구독 훅이 좌표 테스트에서 mock돼 실행 구간 밖(N10) | 이행 — ⑩ 자리 “판정 값을 셸에 전달 \| AC13” · §공통 V 실행 구간 | BLOCKING | 구현: 실제 `useFailedNewChatDraftKey`를 렌더해 store 변화가 값으로 오는 좌표 |

### 발견 원장 — verify 2

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(N1-2b) |
| D-2 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(E1-7d) |
| D-3 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(E6-6a·N6-6c·N6-6d) |
| D-4 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(E6-9) |
| D-5 | PLAN_GAP | 열림 | 닫힘 | — | 기존 증거 재분류(ΔV2 원문 · census) |
| D-6 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(E3-3d) |
| D-7 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(E2-3a·b) |
| D-8 | PLAN_GAP | 열림 | 닫힘(경계 ④) | — | 기존 증거 재분류 |
| D-9 | NON_BLOCKING | 열림 | 닫힘 | — | 기존 증거 재분류 |
| D-10 | BLOCKING | — | 열림 | — | 새 실행 |
| D-11 | BLOCKING | — | 열림 | — | 새 실행 |
| D-12 | BLOCKING | — | 열림 | — | 새 실행 |
| D-13 | BLOCKING | — | 열림 | — | 새 실행 |

- F(2) = 4(D-10~D-13). EP-6′는 ΔV2가 새로 열거한 목록이라 `직전 기록`은 `—`다.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 2회째 — 의무 트리거 없음. 새 발견 넷 모두 이번 ΔV2가 처음 열거한 항목이다 | — |

- 사실: r2 강제 지점 표가 EP-6′ ⑦·⑨·⑩을 “기존 좌표”로 닫았지만 항마다 변이를 심지 않았다 — 구현자 sweep 53행에 ⑦·⑨ 항 단위 행이 없다. ⑩은 좌표가 훅을 mock한다.
- 독립 축(⑥) 발견 0.

### 결론

- 상태: FAIL · verify 2회째(창 안). 라운드 2 → 3, 다음 주체 구현자.
- pair: PASS 7 · root PAIR_FAIL 1(VP-11′) · PAIR_FAIL 1(VP-10′, 일부 BLOCKED_BY) · NOT_REQUIRED 1(VP-09).
- 다음 단계: 구현자가 D-10~D-13 입력을 더한다(코드 변경 예상 0). 다음 verify(3회째)부터 창 밖 — ΔV2 사용자 결정 노드(R-03)만 verify 3까지 창 안이다.

## verify 3 — PASS (기계 범위)

**판정: PASS(기계 범위).** verify 2의 이행 결함 D-10~D-13이 모두 닫혔다 — 인용 변이 N7-client · N8-prefix · N9-session · N10-hook이 각각 그 이슈를 위해 더한 케이스에서 red다. 65행 재실행에서 덮개 회귀는 0이다(red 57 · 동치 8, verify 2 `잡음` 53행 모두 red). 운영 gate는 green(vitest 실패 8 = root CLI 기준선)이다. AC는 ✅14 · ⚠️1(AC12 실제 하네스 실기 — 사람)이고, VP-09는 ΔV2가 NOT_REQUIRED로 둔 사람 실기다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | r3 구현 `a5e47a4d`(테스트 2파일 · production 변경 0). gate는 브랜치 HEAD `dea56074`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | V1 `c743d50d`·`2cda1672` · ΔV1 `495fef97` · ΔV2 `ad493988`(이번 라운드 규범 변경 없음) |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 + ΔV2` |
| 라운드 | 3(PASS로 종료) |
| 상태 | PASS |
| 확장 창 | verify 3회째 — 창 밖. ΔV2 사용자 결정 노드(R-03 · AT-03)만 이번까지 창 안 — 그 범위 발견 0 |
| 독립 축(⑥) | 1축 1입력 — 실패 초안 두 개 사이 뒤로 가기(PROBE-C, `useChatRouteSync.test.ts` 사본에 임시 케이스): 첫 초안 실패 → `/new` → 두 번째 초안 실패 → `/new/<k2>`로 replace → `/new/<k1>` 진입 시 k1 활성 · `sendCount` 1 · navigate 0. green(sweep 중 1회 · 트리 고정 뒤 1회), 사본 삭제. 발견 0 |
| 열거 sweep(⑦) | 이번 diff가 닿은 항목(EP-6′ ⑦~⑩ — D-10~D-13 인용 변이) + 직전 실패 4행 + oracle 파일 변경에 따른 전 행 재실행 = 65행. 앞 verify가 남긴 전수 잔여 없음(verify 2 메타 “전수 잔여 0”) → 잔여 0 |
| 발견 분류 | 이행 0 · 현재 0 · 확장 0 · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | 불필요 — 아래 Review Signals |
| 구현 주체·문맥 | 설계자 = 구현자(r3) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r3 커밋 `a5e47a4d`의 `plan.md` 변경은 `[구현자 기입] r3` 절 추가뿐이다(헝크 1개, 566행 뒤 48줄). 규범 행 변경 0 — 기준선 성립.
- production 변경 0(`git diff a5e47a4d~1 HEAD -- app/src` = 테스트 2파일) → EP-6′ 자리 검색 출력이 verify 2 census(미분류 0)와 같다.
- D-13 좌표의 `vi.mock('zustand')`는 바인딩 훅의 React 구독만 “현재 상태를 셀렉터로 읽기”로 바꾼다. store·액션·셀렉터·`useFailedNewChatDraftKey` 본문은 production 모듈이 실행된다 — §공통 V의 “react 훅 같은 실행 환경 대체”라 ⑩ 자리는 실행 구간 안이다. N10-hook red가 그 관측이다.

### 1. 증거 재측정 — 고장 이력

- 하네스: `mutate.py` · spec·결과 [`verify-r3/`](verify-r3/)(verify 2 spec 65행 그대로 — 렌더러 oracle `features/chat/store`가 새 `chatStore.failedDraft.test.ts`를 포함). 원복 `# 원복 확인: 모든 파일 원문 그대로` · `git status` 앱 변경 0.
- 하한: ① ΔV2 등록 변이(E2-3a·b · E3-3d · E6-2b·E6-4·E6-3) 재실행 · ② D-10~D-13 인용 변이 4 · ③ verify 2 `못 잡음` 4 + `동치` 8 · ④ oracle 2파일이 바뀌어 `잡음` 53행 전부 · ⑤ E2-3a/E2-3b · ⑥ 메타 · ⑦ 메타.

| ID | 자리 | 종류 | 직전 결과 | 결과 | 잡은 테스트(단독 실행에서 읽음) | 분류 |
|---|---|---|---|---|---|---|
| N7-client | `chatStore.ts:1309` ⑦ `clientKey === activeKey` 항 제거 | 제거 | 못 잡음 | **잡음** | `chatStore.failedDraft.test.ts` '이어가기(fork) 초안의 첫 전송은 초안 키가 아니라 새 draft 키를…' | — (D-10 닫힘) |
| N8-prefix | `chatStore.ts:1761` ⑧ `!key.startsWith('draft:')` 항 제거 | 제거 | 못 잡음 | **잡음** | `useChatRouteSync.test.ts` 'EP-6 ⑧ draft: 접두가 없는 키(/new/__new__)는…' | — (D-11 닫힘) |
| N9-session | `chatStore.ts:3456` ⑨ `sessionId == null` 항 제거 | 제거 | 못 잡음 | **잡음** | `chatStore.failedDraft.test.ts` '세션이 생긴 draft 키는 실패 초안이 아니다 (D-12)' | — (D-12 닫힘) |
| N10-hook | `chatStore.ts:3463` 구독 훅 → `useChatStore(() => null)` | 고정값 | 못 잡음 | **잡음** | `useChatRouteSync.test.ts` 'AC13 실패하면 /new/<draft 키>로 바꾼다'(실제 훅) | — (D-13 닫힘) |
| E1-2 · E1-3 · E3-2c · E3-2e · E3-4d · N7-prefix · N9-e · N9-count | verify 2 동치 8행 | — | 동치 | 동치(green) | production 불변 — verify 2 근거 그대로 | 동치 |
| 나머지 53행 | verify 2 `잡음` 행(①⑤ 등록 변이 포함) | verify 2와 같음 | 잡음 | 잡음 | `red → green` 0 | — |

- 검산: 65 = 잡음 57 · 동치 8 · 못 잡음 0. 구현자 보고(`spec 65 = red 57 · 동치 8`)와 같다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-05 (MD-01 ↔ UT-01) | PASS | verify 2 좌표 · 이번 E1-* · E2-* · N1-2b red |
| VP-06 (MD-02 ↔ UT-02) | PASS(REGRESSION) · 선언 경계 ④ | E3-2a·b·d · E3-4a~c red |
| VP-03 (AR-01 ↔ IT-01) | PASS | E3-1 red |
| VP-04 (AR-02 ↔ IT-02) | PASS | E3-3a~d red |
| VP-02 (SD-01 ↔ ST-01) | PASS | E3-1b red |
| VP-01 (R-01 ↔ AT-01) | PASS | AC1~AC7 좌표 · E1-7d red |
| VP-08 (R-03 · MD-04) | PASS | AC10′ · AC11′(N11 red) · E5-1·E5-2 red |
| VP-11′ (MD-05 ↔ UT-05) | PASS | EP-6′ ⑦ N7-client · ⑨ N9-session · ⑩ N10-hook red(D-10·D-12·D-13) |
| VP-10′ (R-05 ↔ AT-05) | PASS | EP-6′ ①~⑥ red · ⑧ N8-prefix red(D-11) · ⑦⑨⑩은 VP-11′ 좌표와 같은 실행(공유 증거) |
| VP-09 (R-04) | NOT_REQUIRED(ΔV2) — 사람 실기 대기 | AC12 |

- AC: `✅ 14 · ⚠️ 1 · ❌ 0 = 활성 15` — 커밋 `a5e47a4d` `Criteria-Met: 14/15` · INDEX와 같다.

### 3. 현재 변경의 운영 gate

브랜치 HEAD `dea56074`(0335 r3 포함 — 두 handoff 공용 1회, 변이 실행과 겹치지 않게 돌림).

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only “no-copies ok · 2553 files” · doc-inventory “prose ok · links ok” · product-naming “2971파일 · 허용 7” · test-budgets “18 real-git suites ok” · ui-thread OK · compositor-rules “발견 4 · 허용 4” |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning(verify 2와 같은 수) |
| `npm run typecheck` | PASS | exit 0 |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,203파일 중 1 failed / 11,443케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`, 출력에 `cannot be used with root/sudo privileges` 9회(uid 0). 손대지 않은 파일 · verify 2와 같은 8건 |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1272 · # pass 1272 · # fail 0` |
| `electron-vite build` · `smoke-hosts` · `smoke-preload` | PASS | exit 0 · “데이터 → 에이전트 기동 · 피어 · 창 포트 요청 · 에이전트 → 데이터 종료” · “다리 `ooBridge` 노출(키 7)” |
| 테스트 소스 규칙 | PASS | r3 테스트 2파일 — test-budgets 위반 0 · unit 풀(자식 프로세스·git·SQLite 0) |
| 작업 트리 | 변화 없음 | `git status` — verify 문서·`verify-r3/` 외 0(PROBE-C 사본 삭제 확인) |

### 4. Repository operation checks

- INDEX 대상 커밋: verify 2 `2b0e4491` 확인 · r3 `a5e47a4d` 기입(`git cat-file -t` commit · `origin/main` 조상 아님 — PR 브랜치 해시).
- `[구현자 기입] r3` 7필드(설계 리뷰 · 강제 지점 전수 · 이번 라운드 수정의 잠금 · Product/UX 파생 검토 · 놓친 잠재 문제 · 구현 보고 · Review Signals) 모두 있다. 강제 지점 표 EP-6′ 10/10은 §10 자리 전부를 담는다.
- trailer: `a5e47a4d` → Agent·Handoff·Status(implemented)·Criteria-Met(14/15)·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session — 적힌 키 그대로 파싱된다.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-10~D-13 | verify 2 EP-6′ ⑦~⑩ 항 잠금 부재 | 이행 | 닫힘 | 인용 변이 4 red(위 표) |

새 발견 0.

### 발견 원장 — verify 3

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-10 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(N7-client) |
| D-11 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(N8-prefix) |
| D-12 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(N9-session) |
| D-13 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(N10-hook) |

- F(3) = 0.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 3회째 PASS — 의무 트리거 없음. 앞 회차 `검사 완료` 범위에서 나온 누락 없음 | — |

- 사실: 독립 축(⑥) 발견 0. AC12(실제 하네스 실기)는 사람 경계로 남는다.

### 결론

- 상태: PASS(기계 범위) · verify 3회째. 보드 행을 archive history로 옮긴다.
- 남는 사람 실기: AC12 — 실제 Claude·OpenCode 하네스에서 MCP 서버 하나를 실패시켜 보낸 첫 메시지가 막히지 않는지.

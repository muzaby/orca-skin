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

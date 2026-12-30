# Plan — 0337-mcp-failure-nonblocking

> MCP 연결 실패가 대화 실패로 번지지 않게 하고, 첫 전송 실패 뒤 새 대화 랜딩으로 돌아가는 경로를 없앤다. 플러그인 화면의 연결 상태 색은 같은 화면의 템플릿 요구와 함께 [0332 ΔV6](../0332-right-panel-global-depth/plan.md) D-024가 받는다.
> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0337-mcp-failure-nonblocking` |
| 작성자 | Claude Code |
| 일자 | 2026-11-30 |
| 매핑 | 사용자 보고 2026-11-30(원인 조사 → 이번 지시) · 원인 handoff [0333](../0333-global-plugin-mcp-turns/plan.md) `f4045e3b` |
| 상태 | plan/READY (V1 + ΔV1 + ΔV2) |
| V mode | `Baseline V` + `Delta V` |
| 기준 V | `none` — 0333의 D7·AC9·"ON 대기·실패" 행을 결정 단위로 대체한다(§16) |
| 이번 V revision | `ΔV2` — 사용자 결정 D-008 "실패 잠금 유지" + verify 1 RETURN_TO_PLAN 정정(§21). 직전 `ΔV1`(§20, `48d88c37`) · `V1`(`0ac9123e`·`0864829d`) |
| 유효 V | `V1 + ΔV1 + ΔV2` |
| 기준 트리 | `32401bb9` |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 전역으로 켠 MCP 하나가 연결에 실패하면 Claude·OpenCode 모두 첫 입력을 보내지 않고 취소한다. 화면은 새 대화 랜딩으로 돌아가고 다른 하네스 모델이 목록에서 사라진다.
- 완료 후 달라지는 것: 실패한 MCP는 그 입력에서 쓸 수 없는 도구로만 남고 대화는 진행된다. 첫 전송이 실패해도 대화 화면에 머물고 오류가 보인다.
- 성공을 사용자 관점에서 한 문장으로: MCP가 죽어 있어도 대화는 되고, 실패해도 대화 화면을 잃지 않는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | “mcp 연결 실패이 세션 실패로 이어지면 안된다. Mcp 도구를 사용할 수 없는 상태로 판정, 세션 실행 시 허용 도구에서 제외되어야 한다.” | 사용자 2026-11-30 |
| 명시 요구 (이관) | “플러그인.플러그인/mcp 탭에서는 각 카드항목 및 우측 패널 본문 보조타이틀에서 빨간색 노란색 초록색으로 연결 상태를 표시해야함. 이전에 구현됐었는데, 우측 패널 핸드오프에서 제거됨.” → 같은 턴의 “우측 패널 추가 요구사항”(상세 헤더 템플릿·카드 토글)과 같은 화면이라 0332 ΔV6 D-024가 받는다 | 같음 |
| 명시 요구 | “또한 세션 실패 시 new 로 라우팅 되면 안 됨.” | 같음 |
| 보고 증상 | “취소 후 세션 대화창이 아닌 새 대화 페이지로 라우팅되고 다른 하네스의 모델이 목록에서 안 보임.” · Claude `ECONNREFUSED … at admitInput` · OpenCode “mcp 인증 실패 후 캔슬됨” | 사용자 2026-11-30 첫 턴 |
| 추론 의도 | “허용 도구에서 제외”는 Orca가 소유한 도구 실행 관문(Claude PreToolUse 훅 · OpenCode 권한 요청)에서 그 서버의 도구 호출을 거부하는 것으로 집행한다 | §4 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | Orca가 선택을 관리하는 MCP의 준비 실패(연결 실패·대기 상한 초과·미등록·상태 조회 실패·해제 미확인)는 입력 전송을 막지 않는다. 그 서버는 이번 입력의 실행에서 **사용 불가**로 판정하고 그 서버의 도구 호출을 거부한다 | “mcp 연결 실패이 세션 실패로 이어지면 안된다 … 허용 도구에서 제외” | 사용자 | ACTIVE | 0333 D7 · AC9 · Part I “ON 대기·실패” 행 대체 |
| D-002 | **Claude의 대기 상한만 SUPERSEDED → [0376](../0376-claude-mcp-wait/plan.md) D-701 · D-702**(합쳐 2초. 아직 연결 중인 것은 제외하지 않는다) · 판정 단위: ON 선택인데 대기 상한 뒤 `connected`가 아니면 제외, OFF 선택인데 해제가 확인되지 않으면 제외(사용자의 OFF를 Orca 관문이 집행). 대기 상한은 기존 값 그대로(Claude 대상당 30초 · OpenCode 연결 시도 작업) — 바뀌는 것은 상한 뒤 결과뿐이다. OpenCode의 선택 밖 기본 ON(2초 대기 뒤 진행)은 지금처럼 제외하지 않는다 | 기존 대기·연결 의미를 유지하는 최소 변경 | 설계자 | ACTIVE | — |
| D-003 | 집행 지점: Claude는 PreToolUse 훅이 `mcp__<서버>__…` 호출을 거부한다. OpenCode는 `permission.asked`에서 제외 서버의 도구면 자동 승인·사용자 승인보다 먼저 `reject`로 답한다. 제외 집합은 입력마다 다시 계산한다 — 다음 입력에서 연결되면 풀린다 | 두 하네스 모두 Orca가 이미 소유한 관문. 하네스 설정 파일·세션 권한은 바꾸지 않는다 | 설계자 | ACTIVE | — |
| D-004 | (이관) 카드·상세 보조타이틀의 연결 상태 점 — 0332 ΔV6 D-024 | 같은 화면의 상세 헤더 템플릿 요구(사용자 2026-11-30 추가)와 한 곳에서 설계한다 | 사용자 | SUPERSEDED | → 0332 D-024 |
| D-005 | 새 대화의 첫 전송이 세션 생성 전에 실패해도 대화 화면(ChatTile)에 머물고 턴 오류 배너를 보인다. URL은 `/new` 그대로이고 랜딩으로 바뀌지 않는다. 0301 D-017(보낸 말풍선 제거·입력창 복원)은 유지한다 | “세션 실패 시 new 로 라우팅 되면 안 됨” | 사용자 | ACTIVE(URL 조항만 SUPERSEDED → D-007, §21) | “URL은 `/new` 그대로” → D-007 `/new/<draft 키>` |
| D-006 | 세션 ID 없이 끝난 새 대화 초안은 하네스·모드 고정을 푼다 — 모델 목록에 다른 하네스가 다시 보이고 Work/Code 전환이 열린다. 이어가기(fork/handoff) 초안은 고정 유지 | 첫 턴 보고 증상 “다른 하네스의 모델이 목록에서 안 보임”. 세션이 없으면 고정할 대상이 없다 | 사용자 보고 + 설계자 | **SUPERSEDED → D-008**(§21, 사용자 2026-11-30 “337 실패 잠금 유지”) | 0224 상태표 “SDK init 전 실패 — Renderer 초안은 종류 잠금을 유지 … 새 대화에서 변경 가능”(0224 D-007 사용자 승인)과 충돌 — 사용자 결정 대기. 구현은 되돌렸다 |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001~D-006.
- 변경된 결정(앞선 handoff): 0333 D7·AC9·“ON 대기·실패” 행 → D-001(사용자 결정 변경). 0333 plan의 해당 행에 대체 포인터를 남긴다.
- r1.2 설계 정정: D-006 → OPEN — 구현 턴의 전체 테스트가 0224 계약(`chatStore.agentKind.test.ts` `retains the lock after failure`)과의 충돌을 드러냈다. 사용자 결정 전까지 고정은 0224대로 유지한다. 활성 AC 10 → 9.
- 같은 턴 이관: D-004(상태 점)·AC8·AC9·R-02·MD-03·VP-07·EP-4 → 0332 ΔV6(사용자 추가 메시지 “우측 패널 추가 요구사항”과 같은 화면).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001↔AC1·AC2·AC3·AC5·AC6·AC7 · D-002↔AC1·AC2·AC6·AC7 · D-003↔AC1·AC4·AC6 · D-005↔AC10 · D-006(OPEN)↔AC11(보류) · 0301 D-017↔AC10(말풍선 제거·입력 복원 유지).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 취소의 원인 | 0333 관문이 실패를 `McpAdmissionError`로 던지고 `rollbackInitialSubmission`·`message.cancelled`가 입력을 되돌린다 | `adapter.ts:854` · `mcp-control.ts:216·263·367·419` · `session-runtime.ts:483` |
| “라우팅”의 실체 | 이동이 아니다. 세션 ID 전에 실패해 `/new`에 남고, 말풍선 제거로 메시지 0개가 되어 랜딩 화면으로 바뀐다 | `NewChatLandingPage.tsx:17` `isEmpty` · `useChatRouteSync.ts` 방향 2 |
| 모델 목록 | 첫 전송의 `BEGIN_TURN`이 `agentKindLocked`를 켜고 어느 종료 경로도 끄지 않는다 | `chatReducer.ts:1027` · `Composer.tsx:137·446` · `ModelMenu.tsx:31` |
| 실패한 서버 도구가 모델에 보이는가 | ON 실패(연결 안 됨)는 하네스가 도구를 등록하지 않는다. 해제 미확인 OFF는 아직 연결돼 있을 수 있어 관문 거부가 필요하다 | 0333 §8 · Claude `McpServerStatus` · OpenCode `/mcp` |
| 더 작은 해법 | OpenCode 요청 `tools` 맵으로 끄는 방법은 세션 권한 저장 의미를 이 저장소에서 확인할 수 없다(런타임 미설치). 이미 Orca가 답하는 `permission.asked` 관문이 확인 가능한 최소 경로다 | `channel.ts:483` · `@opencode-ai/sdk` 1.18.27 `PermissionRequest.permission` |
| 기존 결정 충돌 | 0333 D7·AC9를 사용자 결정으로 대체(§16). 0301 D-017과는 충돌하지 않는다 | — |

- 사용자에게 올릴 결정: 없음. 색 경계값(회색·인증 필요)은 원문 세 색의 의미를 해치지 않는 설계자 기본값으로 둔다.

## 5. 동작 / 사용자 흐름

```text
전송 → [MCP 준비: 기존 대기 상한] ─연결 확인→ 제외 ∅ → 모델 전송
                                └실패·미확인→ 제외 {서버} → 모델 전송 → 그 서버 도구 호출 = 거부
다음 입력 → 다시 준비(재시도) → 연결되면 제외 해제
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자에게 보이는 결과 |
|---|---|---|
| ON 서버 연결 실패(접속 거부·인증 실패) | 제외에 넣고 입력 1회 전송 | 답변이 온다. 세션 관측 `failed`가 플러그인 화면에 실린다(색은 0332 D-024) |
| OFF 서버 해제 미확인 | 제외에 넣고 입력 1회 전송 | 답변이 온다. 모델이 그 도구를 불러도 거부된다 |
| MCP 상태 조회 실패 | 관리 대상 전부를 이번 입력에서 제외하고 전송 | 답변이 온다 |
| 다음 입력에서 연결 성공 | 제외 해제 | 도구 사용 가능 |
| 새 대화 첫 전송이 세션 전에 실패(MCP 밖 원인) | 0301 D-017 그대로 + 대화 화면 유지 + 전용 URL(D-007) + 고정 유지(D-008, §21) | 대화 화면에 오류 배너, 입력창에 원문, 모델 목록은 보낸 하네스 그대로 |

### 파생 UX / 엣지케이스

- 제외는 대화를 막지 않으므로 “연결 실패” 안내는 transcript가 아니라 플러그인 화면 점과 거부된 도구 결과 문구가 맡는다.
- 사용자가 `@서버`로 멘션한 서버도 D-001을 따른다 — 멘션은 대기 대상을 늘릴 뿐 실패 결과를 바꾸지 않는다.

## 6. 범위 / 비범위

- 범위: Claude·OpenCode MCP 준비 실패의 비차단 + 관문 거부 · 첫 전송 실패 뒤 대화 화면 유지 · ~~세션 없는 초안의 하네스 고정 해제~~ → 고정 유지(D-008, §21).
- 비범위: 플러그인 화면 상태 점·상세 헤더(0332 ΔV6) · MCP 대기 상한 값 변경 · 하네스 설정 파일·세션 권한 수정 · 0333 AC8(Windows 설치본) · IPC 거부(검증 실패) 경로의 오류 표시(지금처럼 토스트 — §17).
- 비범위가 범위를 막지 않는다: AC12 실기는 Windows 설치본 없이도 Linux dev 실행으로 대체 가능하다.

---

## 7. Requirements / Acceptance — `R ↔ AT`

| ID | AT / AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Claude: 켠 MCP `docs`의 `toggleMcpServer(docs,true)`가 접속 거부로 실패해도 `submitInitial`이 `{kind:'accepted'}`를 내고 입력이 1회 전달된다. 같은 채널의 PreToolUse 훅이 `mcp__docs__search`를 `deny`, `mcp__other__x`·`Read`는 통과 | `adapter.native-plugins.test.ts` (갱신 `fail` 사례) | ClaudeAdapter → admitInput → apply → hooks |
| R-01 | AT-01 / AC2 | Claude: 끈 `docs`의 해제가 실패해도 accepted · 입력 1회 · `mcp__docs__…` deny | 같은 파일 `off-fail` 사례 | 같음 |
| R-01 | AT-01 / AC3 | Claude: 첫 `mcpServerStatus`가 실패하면 관리 대상 전부가 제외되고 accepted | `input-resources.test.ts`(신규) | `applyClaudeInputResources` |
| R-01 | AT-01 / AC4 | Claude: 실패 뒤 다음 입력에서 `docs`가 `connected`가 되면 훅이 `mcp__docs__search`를 통과시킨다 | `adapter.native-plugins.test.ts` 순서 사례 | pushTurn → admitInput |
| R-01 | AT-01 / AC5 | Claude: 미등록 ON — 시작 때와 MCP 선택이 다르면 기존대로 `restartBeforeAccept`, 같으면 제외 후 accepted | `input-resources.test.ts` + 기존 재시작 사례 회귀 | admitInput |
| R-01 | AT-01 / AC6 | OpenCode: 필수 ON `tool`의 연결이 실패(503·인증 실패)해도 `submit`의 action이 제외 `['tool']`로 1회 실행된다. 그 세션의 `permission.asked`(`permission:'tool_search'`)는 자동 승인 설정에서도 `reject`, 다른 권한은 기존 흐름 | `mcp-connection.test.ts`(갱신) · `adapter.test.ts`(갱신 + 신규) | channel → mcpControl.submit → promptAsync → permission.reply |
| R-01 | AT-01 / AC7 | OpenCode: OFF 해제 실패·상태 재조회 실패에서도 action 1회(제외에 그 id). 다음 입력에서 해제·연결이 확인되면 제외 `[]` | `mcp-connection.test.ts`(갱신) | mcpControl.submit |
| R-02 | AT-02 / AC8 | (이관 → 0332 AC23) | — | — |
| R-02 | AT-02 / AC9 | (이관 → 0332 AC23) | — | — |
| R-03 | AT-03 / AC10 | `/new` 첫 전송 뒤 main `error` + `message.cancelled`가 오면 페이지는 ChatTile이고(`Landing` 아님) 턴 오류 배너가 보이며 입력창에 원문이 돌아온다. (→ AC10′, §21 — URL 조항은 AC13) | `NewChatLandingPage.failure.test.ts`(신규) · `chatStore` 회귀 | chatStore → NewChatLandingPage |
| R-03 | AT-03 / AC11 | **(→ AC11′, §21 — D-008 잠금 유지)** ~~보류 — D-006 OPEN.~~ 위 실패 뒤 `agentKindLocked=false` → Composer 모델 메뉴가 두 하네스를 모두 보인다. fork 초안은 실패 뒤에도 잠김 | `chatReducer.draftLock.test.ts`(신규) | reducer → Composer → ModelMenu |
| R-04 | AT-04 / AC12 | 실제 앱에서 접속 불가 URL MCP(Claude)·인증 실패 MCP(OpenCode)를 켠 채 새 대화를 보내면 답변이 오고, 모델에게 그 도구를 쓰라고 해도 실행되지 않는다 | 사람 실기(Windows 설치본 또는 Linux dev) | 앱 전체 |

### AC 검증 주의사항

- AC1·AC6의 거부는 “구조상 훅 존재”가 아니라 실제 훅 콜백·실제 권한 응답 요청 본문으로 판정한다.
- AC10은 `isEmpty`의 구조가 아니라 실패 이벤트를 store에 넣은 뒤 렌더 결과(ChatTile 표식·배너)로 판정한다.
- 거부 대상의 도구 이름 형식(Claude `mcp__<서버>__`, OpenCode `<별칭>_`)은 외부 계약이다 — 단위 테스트는 형식을, AC12 실기가 실제 하네스 이름을 확인한다(§17).

## 7-A. V / Trace Matrix

### Node registry

| Node | 레벨 | 계약 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-01 · AT-01 | R · AT | MCP 준비 실패 비차단 + 관문 거부(AC1~AC7) | NEW | 사용자 2026-11-30 |
| R-02 · AT-02 | R · AT | (이관) | SUPERSEDED | → 0332 R-23 · AT-23 |
| R-03 · AT-03 | R · AT | 첫 전송 실패 뒤 대화 화면 유지·고정 유지(AC10′·AC11′ — §21에서 CHANGED) | NEW | 같음 |
| R-04 · AT-04 | R · AT | 실제 하네스에서 비차단·거부·색(AC12) | NEW | 같음 |
| SD-01 · ST-01 | SD · ST | 입력 → 준비 → 제외 계산 → 전송 → 도구 관문 → 다음 입력 재계산 | NEW | — |
| AR-01 · IT-01 | AR · IT | Claude 어댑터 제외 집합 → SDK `options.hooks.PreToolUse` | NEW | — |
| AR-02 · IT-02 | AR · IT | OpenCode 제외 집합 → `permission.asked` → `/permission/<id>/reply` | NEW | — |
| MD-01 · UT-01 | MD · UT | `applyClaudeInputResources` 결과 `{excluded, unregistered}` | NEW | — |
| MD-02 · UT-02 | MD · UT | 도구 이름 → 서버 판정(Claude 원문·정규화 접두 · OpenCode 최장 별칭) | NEW | — |
| MD-03 · UT-03 | MD · UT | (이관) | SUPERSEDED | → 0332 MD-08 · UT-08 |
| MD-04 · UT-04 | MD · UT | 랜딩 판정(`sendCount`) · ~~초안 고정 해제~~(§21 폐기 — 잠금 유지) | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | ClaudeAdapter/OpenCode channel → 준비 → 전송 → 관문 | AC1~AC7 좌표(§7) | required — EP-1·EP-2 각 자리를 옛 `throw`로 되돌리면 red | EP-1·EP-2·EP-3 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | 실패 입력 → 거부 → 다음 입력 연결 → 통과 | AC4 · AC7 다음 입력 단언 | required — 제외 집합을 입력마다 비우지 않는 변이(누적) → AC4 red | EP-3 ①④ |
| VP-03 | AR-01 ↔ IT-01 | REQUIRED | `adapter.ts` hooks 병합 → SDK `query({options.hooks})` 콜백 | `adapter.native-plugins.test.ts`가 SDK mock에 넘어간 실제 `options.hooks.PreToolUse` 콜백을 호출 | required — 훅 등록 삭제 → red | EP-3 ① |
| VP-04 | AR-02 ↔ IT-02 | REQUIRED | `channel.ts` permission.asked → `client.permission.reply` | `adapter.test.ts` 신규 — fixture 요청 본문 `{reply:'reject'}` · 자동 승인 켬 | required — reject 분기 삭제 → `once` 기록 red | EP-3 ③ |
| VP-05 | MD-01 ↔ UT-01 | REQUIRED | apply 순수 경로(가짜 Query) | `input-resources.test.ts` — 실패 출구 6가지 입력 각각 | not selected (입력별 직접 단언) | EP-1 |
| VP-06 | MD-02 ↔ UT-02 | REQUIRED | 판정 함수 | `mcp-exclusion.test.ts`(Claude) · `opencode/v1/mcp-exclusion.test.ts` | not selected | EP-3 ②④ |
| VP-07 | R-02 ↔ AT-02 · MD-03 ↔ UT-03 | SUPERSEDED | AC·적대 증거 모두 0332 VP-36으로 이관 | — | — | — |
| VP-08 | R-03 ↔ AT-03 · MD-04 ↔ UT-04 | REQUIRED | 실패 이벤트 → reducer → 페이지·Composer | AC10·AC11 좌표 | required — `sendCount` 조건 삭제 → red(고정 해제 변이는 §21에서 폐기 — 해제 코드 없음) | EP-5 |
| VP-09 | R-04 ↔ AT-04 | REQUIRED | 실제 앱 | 사람 실기 | — | — |

### 현재 변경의 운영 gate

`app/AGENTS.md §로컬 확인` 목록 중 이 변경에 닿는 것: `check-migrations-appendonly` · `check-doc-inventory --check` · `check-product-naming` · `check-test-budgets` · `check-ui-thread` · `check-compositor-rules` · `npm run lint` · `npm run typecheck` · `vitest run`(변경 파일 + 전체) · `node --test scripts/*.test.mjs`. `electron-vite build`·`smoke-hosts`는 egress 차단 환경이면 환경 제약으로 분리 보고한다. 커밋 trailer 파싱 확인.

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 대상 | 검색 | N | 의미 |
|---|---|---|---|
| Claude 준비 실패 출구 | `rg -n "McpAdmissionError\|UnregisteredClaudeMcpError\|Claude MCP [^'\`]*(못했습니다\|초과됐습니다\|변경됐습니다)" app/src/main/adapters/claude -g '!*.test.*'` | 10줄 | EP-1 분모(§10) |
| OpenCode 준비 실패 출구 | `rg -n 'McpAdmissionError' app/src/main/adapters/opencode -g '!*.test.*'` | 11줄 | EP-2 분모(§10) |
| 옛 결정을 잠근 테스트 | `rg -l "rejects.toThrow\('(해제\|연결)'\)\|holds initial input until the selected MCP" app/src -g '*.test.*'` | 3파일 | `mcp-connection.test.ts:139` · `adapter.test.ts:142` · `adapter.native-plugins.test.ts:498 fail` — 고칠 대상 |
| 하네스 고정 | `rg -n 'agentKindLocked' app/src/renderer/src -g '!*.test.*'` | 15줄 | 켜는 곳 4 · 끄는 곳 0(초기값 1 제외) |
| 랜딩 판정 | `NewChatLandingPage.tsx:17` | 1 | 메시지 0 · 로딩 아님 · inflight 아님 |

### 수치 / 전칭 표현 검산

- “끄는 곳 0”: 15줄 = 타입 1 · 초기값 1 · 켬 4(`chatReducer.ts:1027·1157·1855·1893`) · `chatStore` 읽기 4·켬 1(`:1817`) · 컴포넌트 읽기 2 · 게이트 1(`:2010`) + 이 계산에서 빠진 `:1004` 비교 1. `false` 대입은 초기값뿐이다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS

```text
Claude:   admitInput → applyClaudeInputResources ─throw→ McpAdmissionError → rollback → message.cancelled
OpenCode: mcpControl.submit ─throw(216·263·367·419)→ McpAdmissionError → rollback → message.cancelled
renderer: DROP_UNCOMMITTED_USER → messages 0 → Landing · agentKindLocked 유지 → ModelMenu 한 하네스
```

### TO-BE

```text
Claude:   admitInput → apply → {excluded, unregistered} ─(선택 변경+미등록)→ restartBeforeAccept
                                              └→ excludedMcp = excluded → submit → PreToolUse deny(excluded)
OpenCode: mcpControl.submit → action(excluded) → submitPrepared → excludedMcp = excluded
          permission.asked: 도구가 excluded 서버 → reply reject(자동 승인보다 먼저)
renderer: Landing ⇐ sendCount 0 · 실패 종료(세션 없음·이어가기 아님) → agentKindLocked 유지(D-008, §21)
```

### 핵심 책임 분리

- 제외 계산은 각 하네스 준비 모듈(`input-resources.ts` · `mcp-control.ts`), 집행은 각 하네스 채널 관문(`adapter.ts` 훅 · `channel.ts` 권한)이다. 공통 포트(`adapters/common`)는 바뀌지 않는다.
- 도구 이름 판정은 하네스별 순수 파일 둘(`claude/mcp-exclusion.ts` · `opencode/v1/mcp-exclusion.ts`) — 이름 규칙이 다르므로 공유하지 않는다.

## 10. 계약 / 타입 / 강제 지점

**EP-1 · Claude 준비 실패 출구 (D-001·D-002 · MD-01).** 검색 §8 1행 → 10줄 · 자리 7 · 제외 3(`adapter.ts:9`·`:36` import · `input-resources.ts:11` 클래스 선언) · 미분류 0.

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `input-resources.ts:145` 미등록 | `unregistered`·`excluded`에 넣고 다음 대상으로 | `input-resources.test.ts` `records an unregistered ON target` |
| ② `:159` 시작 연결 대기 초과(OFF) | `excluded`에 넣고 다음 | 같은 파일 `excludes an OFF target still pending at the deadline` |
| ③ `:165` 출처 변경 | `excluded` | `excludes a target whose source changed` |
| ④ `:177` 적용 불일치 | `excluded` | `excludes a target that does not reach the expected state` |
| ⑤ `:168` `toggleMcpServer` 거부(같은 블록) | `excluded` | AC1·AC2 (`adapter.native-plugins.test.ts`) |
| ⑥ `:126` 첫 `status()` 실패 | 대상 전부 `excluded` | AC3 `excludes every target when status cannot be read` |
| ⑦ `adapter.ts:848~854` catch | `McpAdmissionError`를 던지지 않는다. 선택 변경 + 미등록 → `restartBeforeAccept`(기존), 그 밖 → 제외 갱신 후 계속. abort는 그대로 전파 | AC1·AC5 |

- `adapter.ts:860`(입력 claim 변경)은 MCP 실패가 아니라 그대로다 — 제외 줄.
- 선택 적대 증거(VP-01): ⑤를 옛 `throw new McpAdmissionError`로 되돌리면 AC1이 red — 자리마다 같은 꼴의 되돌림 변이를 등록한다(①~⑦).

**EP-2 · OpenCode 준비 실패 출구 (D-001·D-002 · MD-01).** 검색 §8 2행 → 11줄 · 자리 4 · 제외 7(import 2 · `channel.ts:257·290` 사용자 취소 — 유지 · `:557·:671` 분류 — 유지 · `session-runtime.ts`는 검색 밖 경로).

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `mcp-control.ts:216` 상태 재조회 실패 | 적용된 id 중 확인 못 한 것 전부 제외 후 계속 | `mcp-connection.test.ts` 신규 `excludes applied servers when status cannot be re-read` |
| ② `:263` 필요한 ON 미연결 | 그 id 제외 후 `action(excluded)` | AC6 (`accepts ordinary submissions on explicit ON or OFF failure…` 갱신) |
| ③ `:366~367` 적용 실패 | 원하는 상태가 확인되지 않은 id 제외 · `removalFailed` 유지(다음 입력 재시도) | AC7 |
| ④ `:419` 해제 미확인 | 그 id 제외 후 다음 변경 계속 | AC7 |

**EP-3 · 제외 집합 집행 (D-003 · AR-01·AR-02 · MD-02).**

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `adapter.ts` hooks `mergeHooks(…)`에 `makeMcpExclusionHook(() => excludedMcp)` | PreToolUse에서 `tool_name`이 제외 서버면 `deny`, 아니면 `{}` | VP-03 — SDK mock이 받은 `options.hooks.PreToolUse` 콜백 직접 호출 |
| ② `claude/mcp-exclusion.ts` `claudeMcpServerOf` | `mcp__<원문>__` 또는 `mcp__<[^A-Za-z0-9_-]→_>__` 접두 | UT — 원문 `docs` · `plugin:orcinus-orca:jira`(정규화) · 비MCP `Read` 3입력 |
| ③ `channel.ts` permission.asked 분기 | 제외 서버 도구면 `permission.reply({reply:'reject'})`, 자동 승인·사용자 승인 분기보다 먼저 | VP-04 |
| ④ `opencode/v1/mcp-exclusion.ts` `openCodeMcpServerOf(permission, ids)` | `<정규화 id>_` 접두 중 **가장 긴** id를 고른다 | UT — `tool_search`→`tool` · ids `a`,`a_b`에서 `a_b_x`→`a_b` · `bash`→없음 |

- 선택 적대 증거(VP-02): ①의 집합을 입력마다 새로 만들지 않고 누적시키는 변이 → AC4 red.

**EP-4 · (이관 → 0332 §25 EP-18).**

**EP-5 · 첫 전송 실패 화면 (D-005·D-006 · MD-04).**

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `NewChatLandingPage.tsx:17` `isEmpty` | `… && sendCount === 0` | AC10 |
| ② `useChatRouteSync.ts` `/new` 진입 `dirty` | `… \|\| cur.sendCount > 0` — 다른 곳에서 `/new`로 새로 들어오면 실패 초안을 지운다 | `useChatRouteSync` 단위(신규 입력 sendCount 1) |
| ③ (폐기 — D-008, §21) `chatReducer.ts` 진입 래퍼 | 직전 inflight → 이번 비inflight · `sessionId == null` · `forkFrom`·`handoffFrom` 없음 · 잠김이면 `agentKindLocked=false` | AC11 — 입력 4: 새 초안 error · 새 초안 CANCEL_CHAT · fork 초안 error · 세션 있는 턴 종료 |

- 선언 경계(§10 전체) — ① 도구 이름 형식은 하네스 외부 계약이라 AC12 실기 전에는 형식 단위 테스트만 잠근다. ② OpenCode 선택 밖 기본 ON(2초 뒤 진행)은 제외하지 않는다(D-002) — 늦게 붙은 도구는 지금처럼 쓸 수 있다. ③ IPC 자체 거부(`chat.new-send.rejected`)는 오류 배너 없이 토스트다 — 대화 화면은 EP-5 ①로 유지된다.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/main/adapters/claude/input-resources.ts` | 제외 계산 | `applyClaudeInputResources` → `Promise<{ excluded: string[]; unregistered: string[] }>` · EP-1 ①~⑥ · abort만 전파 | `input-resources.test.ts`(신규) |
| `app/src/main/adapters/claude/mcp-exclusion.ts`(신규) | 판정·훅 | `claudeMcpServerOf` · `makeMcpExclusionHook` | 순수 단위 |
| `app/src/main/adapters/claude/adapter.ts` | 집행 | `excludedMcp` · EP-1 ⑦ · EP-3 ① | `adapter.native-plugins.test.ts` |
| `app/src/main/adapters/opencode/v1/mcp-control.ts` | 제외 계산 | `submit(signal, action: (excluded: readonly string[]) => Promise<T>, mentioned)` · EP-2 | `mcp-connection.test.ts` |
| `app/src/main/adapters/opencode/v1/mcp-exclusion.ts`(신규) | 판정 | `openCodeMcpServerOf` | 순수 단위 |
| `app/src/main/adapters/opencode/v1/channel.ts` | 집행 | dispatch가 받은 제외를 `excludedMcp`에 · EP-3 ③ | `adapter.test.ts` |
| `…/pages/NewChatLandingPage.tsx` · `…/app/hooks/useChatRouteSync.ts` · `…/features/chat/reducer/chatReducer.ts` | 화면·고정 | EP-5 | 렌더·reducer |
| `docs/handoff/0333-global-plugin-mcp-turns/plan.md` | 대체 포인터 | D7 행에 “SUPERSEDED → 0337 D-001” | — |

### 테스트 가능성

- `input-resources.ts`는 SDK 타입만 import한다 — 가짜 Query로 직접 부른다(기존 `adapter.native-plugins.test.ts` 하단 선례).
- 훅은 어댑터가 SDK mock에 넘긴 `options.hooks`에서 꺼내 실제 콜백으로 호출한다(양 끝 실코드).
- 렌더 테스트는 `renderHarness.testfixture`의 가짜 DOM을 쓴다.

## 12. End-to-end 영향

### producer → consumer

| 값 | producer | consumer | 확인 |
|---|---|---|---|
| 제외 집합(Claude) | `applyClaudeInputResources` | 훅 콜백(같은 채널 클로저) | VP-03 |
| 제외 집합(OpenCode) | `mcpControl.submit` | `channel.ts` 권한 분기 | VP-04 |
| 세션별 관측 `failed` | 각 하네스 native resources | 카탈로그 `observations` → 0332 D-024 색 | 0332 AC23 |

### 부팅/등록/초기화 변경 시 기존 소비처

해당 없음 — 부팅 순서·전역 값 생성 시점을 바꾸지 않는다.

## 13. Lifecycle / 오류 / 정리

- 제외 집합은 채널 수명 안에서 입력마다 덮어쓴다. 채널을 닫으면 함께 사라진다.
- abort(사용자 취소·채널 종료)는 기존대로 전파한다 — 비차단은 실패에만 적용된다.
- OpenCode `removalFailed`는 유지되어 다음 입력의 `apply`가 다시 해제를 시도한다.

## 14. 성능 / 상한 / 최적화

- 대기 상한은 바뀌지 않는다(D-002). 제외 판정은 접두 비교라 도구 호출당 O(제외 수).

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음 — 배포·플러그인 포트를 바꾸지 않는다.

## 16. 기존 결정·규칙과의 관계

| 대상 | 관계 | 근거 |
|---|---|---|
| 0333 D7 · AC9 · “ON 대기·실패” 행 | 대체(사용자 결정 변경) | D-001 |
| 0333 D5 · AC6 · AC7 | 유지 — 토글 활성 조건·읽기 전용 표시는 그대로 | — |
| 0301 D-017 | 유지 — 말풍선 제거·입력 복원 | D-005 |
| 0332 ΔV6 D-024 | 상태 점 표시는 0332가 소유 — 이 handoff는 관측 `failed`를 낸다 | 같은 턴 이관 |

## 17. 리스크 / 트레이드오프

| 리스크 | 대응 |
|---|---|
| 하네스의 실제 MCP 도구 이름이 가정과 다르면 거부가 새어 나간다 | 원문·정규화 둘 다 비교(Claude) · 최장 별칭(OpenCode) · AC12 실기에서 실제 이름 확인 |
| 해제 미확인 OFF 서버의 도구 스키마가 모델에 보인다 | 호출은 관문이 거부한다. 스키마 제거는 하네스 API가 없어 비범위 |
| IPC 거부 경로는 배너 없이 토스트 | 화면은 대화 화면으로 남는다(EP-5 ①). 배너 통합은 후보 |

## 18. 영향 받는 파일 / 문서

§11 표 + `docs/handoff/INDEX.md` 행 추가.

## 19. 게이트

§7-A 운영 gate. 사람 실기는 AC12 하나다.

## 20. ΔV1 — 세션 전 실패 초안의 전용 URL (사용자 결정)

**판정: 사용자 결정 추가다.** 첫 전송이 세션 생성 전에 실패한 새 대화 초안은 `/new`에 머물면 nav “새 대화” 클릭이 같은 경로라 아무 일도 하지 않고, 다른 곳에서 돌아오면 초안이 사라진다(대화 조사, `useChatRouteSync.ts` 진입 판정). 사용자가 “1번으로 진행” → “그렇게 진행하라”로 전용 URL 방식을 골랐다.

| ID | 결정 | 출처 | 상태 |
|---|---|---|---|
| D-007 | 세션 생성 전 실패한 새 대화 초안은 전용 URL `/new/<draft 키>`로 바뀐다(replace). 그 URL로 들어오면 그 초안이 활성화되고, 초안이 없으면(앱 재시작 등) `/new`로 간다. 같은 초안에서 다시 보내면 같은 draft 키를 쓴다. 성공해 세션 ID가 생기면 그 화면이 그대로 세션이 되고 URL은 `/chat/<세션 ID>`로 replace 된다. nav “새 대화”는 `/new`로 가서 새 초안을 연다 | 사용자 “1번으로 진행”·“그렇게 진행하라”(2026-11-30) · 앞 턴 흐름 표 | ACTIVE |

| AC | 동작 기준 | 검증 수단 |
|---|---|---|
| AC13 | `/new`에서 보낸 초안이 세션 없이 끝나면(inflight 아님 · `sendCount > 0` · 이어가기 아님) URL이 `/new/<인코딩된 draft 키>`로 replace 된다 | `useChatRouteSync.test.ts` |
| AC14 | `/new/<draft 키>` 진입 — 초안이 있으면 그 키가 활성, 없으면 `/new`로 replace | 같은 파일 2입력 |
| AC15 | 실패 초안에서 다시 보내면 전송의 `clientKey`가 URL의 draft 키와 같다 | `chatStore` 전송 테스트 |
| AC16 | `/new/<draft 키>`에서 세션 ID가 생기면 `/chat/<세션 ID>`로 한 번 replace | `useChatRouteSync.test.ts` |
| AC17 | `/new/<draft 키>`에서 `/new`로 가면 새 초안(`sendCount` 0)이 활성 | 같은 파일 |

- §10 **EP-6** — ① `router.tsx` `/new/:draftKey` 경로 ② `useChatRouteSync.ts` URL→상태 분기(활성화·없음) ③ 같은 파일 실패→URL effect ④ 같은 파일 승격 대상(`upgradable`) ⑤ `chatStore.ts` `send`의 draft 키 재사용(`entry.clientKey === activeKey`) ⑥ `chatStore.ts` `activateDraft`(세션 없는 비이어가기 초안만).
- V: R-05·AT-05(AC13~AC17) NEW ↔ VP-10 REQUIRED · MD-05·UT-05(경로 판정·키 재사용) NEW ↔ VP-11 REQUIRED. 적대 증거: ③④⑤ 각 자리 제거 변이.
- 선언 경계: 세션 ID 없이 오는 늦은 종료 이벤트(오류·중단·사용량)가 “전송 대기 중 새 대화 ∨ 활성 화면”으로 가는 기존 라우팅은 이번 범위 밖이다(URL과 무관한 기존 위험) — INDEX 후보로 남긴다.
- AC 분모: 활성 9 → 14. 다음 주체 Claude(구현 r1.3 — 버그수정).

## 21. ΔV2 — 실패 초안 잠금 유지(사용자 결정) · verify 1 정정

**판정: 사용자 결정 1건을 넣고, PLAN_GAP 4건을 정정·채택 3 · 경계 1로 닫는다.** 사용자가 D-006을 “337 실패 잠금 유지”로 정했다(2026-11-30) — 세션 없이 실패한 새 대화 초안도 0224 D-007대로 하네스·모드가 잠긴 채 남는다. [verify 1](verify.md)의 PLAN_GAP 중 ΔV1 모순(D-5)은 정정, 확장 D-6·D-7은 채택, D-8은 선언 경계다. 이행 결함 D-1~D-4는 규범이 이미 덮으므로 바꾸지 않고 구현자가 입력을 더한다.

| ID | 결정 | 출처 | 상태 | 대체 |
|---|---|---|---|---|
| D-008 | 세션 생성 전에 실패한 새 대화 초안은 하네스·모드 잠금(`agentKindLocked`)을 유지한다 — 다시 보내면 같은 하네스·모드로 간다. 다른 하네스로 시작하려면 Nav ‘새 대화’(`/new`)로 새 초안을 연다. 0224 D-007(SDK init 전 실패 — 초안은 종류 잠금 유지)을 그대로 따른다 | 사용자 “337 실패 잠금 유지” | ACTIVE | D-006(OPEN) |

### 21-A. verify 1 발견 처리

| verify 발견 | 처리 | 근거 |
|---|---|---|
| D-1 EP-1 ② 좌표 부재 · D-2 EP-1 ⑦ 범위 조회 실패 분기 · D-3 EP-6 ⑥ 활성화 거부 분기 · D-4 AC13 “이어가기 아님” | **규범 불변** — 구현자가 입력을 더한다(BLOCKING) | 규칙 칸이 이미 분기를 적었다: EP-1 ② “`excluded`에 넣고 다음” · ⑦ “그 밖 → 제외 갱신 후 계속” · D-007 “세션 없는 비이어가기 초안” · AC13 “이어가기 아님”. EP-6 ⑥·AC13 입력은 아래 EP-6′ oracle 칸에 적었다 |
| D-5 ΔV1이 D-005·AC10 URL 조항과 모순 · 메타 V · VP-10·11 행 · EP-6 검색 없음 | **정정** — D-005 URL 조항 SUPERSEDED → D-007 · AC10′ · 메타 `V1 + ΔV1 + ΔV2` · VP-10′·VP-11′ 행 · EP-6′ 검색·자리·좌표 | 아래 |
| D-6 채널이 넘기는 알려진 서버 목록 미잠금 | **채택** — EP-3 ③′ 입력 | 최장 별칭 판정(EP-3 ④)의 production 입력은 채널이 주는 서버 목록이다 — 단위 입력만으로는 그 edge가 비어 있다 |
| D-7 적용 실패 종류 구분 미잠금 | **채택** — EP-2 ③′ 규칙(구현자 r1 선조치를 열거 원문으로) | 해제 하나의 실패로 연결된 ON 서버까지 막지 않는다 — D-001 “그 서버는 사용 불가” |
| D-8 Claude 판정의 형제 서버 과잉 거부 | **선언 경계 ④** | 아래 — Claude 이름 공간 자체가 모호해 Orca가 가를 수 없다. 모호하면 거부(fail-closed) |
| D-9 r1.2·r1.3 필드 접힘 | 기록 | — |

### 21-B. AC 변경

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC10′ (CHANGED — AC10 대체) | `/new` 첫 전송 뒤 main `error` + `message.cancelled`가 오면 페이지는 ChatTile이고(`Landing` 아님) 턴 오류 배너가 보이며 입력창에 원문이 돌아온다. URL은 AC13이 정한다 | `NewChatLandingPage.failure.test.ts` 'keeps the conversation view after a failed first send removed the only bubble' · `chatReducer.draftLock.test.ts` 'keeps the attempt count and the error after the cancelled bubble is dropped' | chatStore → NewChatLandingPage |
| AC11′ (CHANGED — AC11 대체, D-008) | 세션 없이 실패한 새 대화 초안은 `error`·`turn.aborted` 어느 쪽으로 끝나도 `agentKindLocked`가 `true`로 남고, 다시 보내면 같은 `agentKind`로 보낸다. `/new/<draft 키>`로 다시 들어와 활성화된 초안도 잠겨 있다 | `chatReducer.draftLock.test.ts` 위 케이스(error → `agentKindLocked` true) · `chatStore.agentKind.test.ts` 'changes only the unsent draft, sends its kind and retains the lock after failure'(turn.aborted → true · 재전송 `agentKind`) · `useChatRouteSync.test.ts` AC14 케이스에 활성화 뒤 `agentKindLocked` true 단언 추가 | reducer → store → Composer 잠금 |

- 활성 AC 14 → 15(AC11′ 활성화). AC8·AC9는 0332로 이관 그대로.

### 21-C. §10 변경

**EP-2 ③′ (CHANGED — EP-2 ③ 대체) · `mcp-control.ts` 적용 실패.**

| 분기 | 조건 | 결과(이번 입력의 제외) | UT 입력(`mcp-connection.test.ts`) |
|---|---|---|---|
| ③-a | 적용 중 해제 미확인(`McpRemovalError`) | 그 id만 제외 — 다른 서버의 관측은 유효(연결된 ON은 제외 아님) · `removalFailed` 유지 | 기존 'accepts ordinary submissions on explicit ON or OFF failure, excluding that server, and retries the same selection' — 연결된 ON `other`가 제외에 없음을 함께 단언 |
| ③-b | 그 밖의 적용 실패(적용 중 상태 재조회·관리 설정 갱신·시간 초과) | 미확인 — 필요한 ON 전부와 OFF 전부(미등록 제외)를 제외 | 신규 — 연결된 ON `other` + OFF 변경 1 + 적용 중 `status` reject → 제외에 `other`와 그 OFF id가 있다 |

- 선택 적대 증거: `mcp-control.ts:256` 분기를 항상 `applyFailed`로(③-b red) · 항상 `unconfirmed`로(③-a red).

**EP-3 ③′ (CHANGED — EP-3 ③ 대체) · `channel.ts` 권한 관문.** 제외 서버 도구면 `reject` — 소유자는 알려진 서버 전체(`mcpControl.knownServers()` ∪ 제외)에서 최장 별칭으로 고른다. UT 입력(`opencode/v1/adapter.test.ts` 신규): 관리 서버 `a`·`a_b`, `a`만 연결 실패(제외 `['a']`) → `permission.asked` `a_b_search`는 기존 흐름(`once`), `a_search`는 `reject`. 선택 적대 증거: `channel.ts:495` 알려진 서버 → `[]` red.

**EP-6′ (NEW — ΔV1 EP-6 대체) · 세션 전 실패 초안의 전용 URL.** 자리 검색(저장소 루트, census 미분류 0):

```text
rg -n -H '/new/:draftKey|urlDraftKey|activateDraft|failedDraftKey|ailedNewChatDraftKey|clientKey === activeKey|releaseNewChatGate\(' app/src/renderer/src -g '!*.test.*'
```

| 자리 | 규칙 | 직접 oracle(`useChatRouteSync.test.ts` 'useChatRouteSync — 세션 전 실패 초안의 전용 URL' 등) |
|---|---|---|
| ① `router.tsx:36` 경로 | `/new/:draftKey` → `NewChatLandingPage` | `router.draft.test.ts` 'renders the new-chat page for a failed draft URL' |
| ② `useChatRouteSync.ts:38` URL 파싱 | `matchPath('/new/:draftKey')` | AC14 케이스(키 원문 그대로) |
| ③ `:78-80` URL → 상태 | 진입 때 `activateDraft` 성공이면 그 초안, 실패면 `/new` replace | AC14 — 있는 키 · 없는 키 + **신규(D-3)**: 세션이 생긴 키 · 이어가기 초안 키 → `/new` replace |
| ④ `:148` 승격 대상 | `/new/<키>`에서도 null → 세션 ID 승격 | 'AC15·AC16 같은 키로 다시 보내고 성공하면 /chat/<세션 ID>로 바꾼다' |
| ⑤ `:179-184` 실패 → URL | `/new`에 있을 때만, 실패 초안 키로 replace | AC13 + **신규(D-4)**: 이어가기 초안 실패 → navigate 0 · `/new/<키>`에서 다시 실패 → navigate 0 |
| ⑥ `chatStore.ts:1206-1211` 게이트 해제(구현자 r1.3 선조치 채택) | 세션 생성 전에 그 키로 끝난 `turn.aborted`·`error`도 새 대화 게이트를 푼다 | AC15·AC16 케이스(재전송이 대기열에 묶이지 않고 `oo.chat.send` 1회) |
| ⑦ `:1308-1311` 키 재사용 | 활성 초안 키가 `draft:`이고 그 엔트리의 `clientKey`가 같으면 그 키 | AC15 케이스 `clientKey: key` |
| ⑧ `:1758-1765` `activateDraft` | 엔트리 있음 · `draft:` 접두 · 세션 없음 · 이어가기 아님일 때만 활성화 | ③과 같음(4입력) |
| ⑨ `:3451-3459` 실패 초안 판정 | `draft:` 접두 · 이어가기 아님 · 세션 없음 · inflight 아님 · `sendCount > 0` | AC13 + ⑤ 신규 입력 |
| ⑩ `:3462-3463` 구독 훅 | 판정 값을 셸에 전달 | AC13 |

- 제외 줄: `useChatRouteSync.ts:8` import · `:125`·`:169` effect 의존 배열(`react-hooks/exhaustive-deps` lint가 강제) · `chatStore.ts:757` IPC 거부 경로 해제(0337 이전) · `:778` 정의 · `:1173` 턴 정상 종료 해제(0337 이전) · `:3076`·`features/chat/index.ts:31` export.

**선언 경계 ④ (NEW — D-8).** Claude 도구 이름이 둘 이상의 서버로 읽힐 때(서버 `a`의 도구 `b__search` = 서버 `a__b`의 도구 `search` · 정규화가 같아지는 `a.b`·`a_b`) 제외 서버 쪽으로 읽히면 거부한다. Claude `mcp__<서버>__<도구>` 이름 공간이 그 둘을 같은 문자열로 만들어 Orca가 가를 수 없고, D-001이 막으려는 것은 제외 서버의 도구 실행이다 — 모호하면 막는다. verify는 이 형태를 `경계`로 둔다.

### 21-D. V 변경 (ΔV2)

| Node / Pair | provenance | path · 증거 |
|---|---|---|
| R-03 · AT-03 / VP-08 | CHANGED(AC10′·AC11′) | 실패 이벤트 → reducer/store → 페이지·Composer 잠금 · 21-B 좌표. 사용자 결정 변경이라 다음 verify 2회 동안 이 노드 범위에서 창이 다시 열린다 |
| MD-04 · UT-04 / VP-08 | CHANGED(EP-5 ③ 폐기) | EP-5 ①② 그대로 · 잠금은 AC11′ 좌표 |
| R-05 · AT-05 / VP-10′ (ΔV1 VP-10 대체) | CHANGED — REQUIRED | `chatStore.receive`(error·turn.aborted) → `failedNewChatDraftKey` → 실패→URL effect → `/new/:draftKey` 라우트 → 진입 `activateDraft` → `send` 키 재사용 → `session.updated` → `/chat/<id>` 승격 · EP-6′ ①~⑩ |
| MD-05 · UT-05 / VP-11′ (ΔV1 VP-11 대체) | CHANGED — REQUIRED | store 판정·활성화·재사용 · EP-6′ ⑦~⑨ |
| AR-02 · IT-02 / VP-04 | CHANGED(EP-3 ③′ 입력) | 21-C |
| MD-01 · UT-01 / VP-05 | CHANGED(EP-2 ③′) | 21-C |
| MD-02 · UT-02 / VP-06 | INHERITED · REGRESSION | 규칙 불변 · 선언 경계 ④만 추가 — 기존 `mcp-exclusion.test.ts` 2파일 |
| R-04 · AT-04 / VP-09 | INHERITED · NOT_REQUIRED | AC12 사람 실기 그대로 |

- 운영 gate: §7-A 그대로(테스트 추가 — 필터 없는 `vitest run` · `node --test` · 가드 6종 · lint · typecheck).
- 구현 의무: D-1~D-4 입력 · EP-2 ③′-b · EP-3 ③′ · AC11′ 활성화 단언. 코드 변경 예상 0.

### ΔV2 self-review

- `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-005(URL 조항 제외)↔AC10′ · D-007↔AC13~AC17 · D-008↔AC11′(잠금 유지 — 0224 D-007과 같은 방향).
- EP-6′ 자리 검색 census: 검색 23줄 · 운반 후보 17 · 목록 15줄(자리 10) · 제외 8 · 미분류 0.
- 등록 변이 4(`mcp-control.ts:256` 두 방향 · `channel.ts:495` · ΔV1 ③④⑤ 제거 변이 유지)는 자리를 적었다.

## READY self-review

- 사용자 원문 3건을 §2에 원문으로 두고 D-001·D-005로 보존했다(상태 점 원문은 0332 D-024로 이관 — D-004 SUPERSEDED). 첫 턴 보고 증상은 D-006으로 보존했다.
- `ACTIVE 결정 ↔ AC` 대조 충돌 0(§3 갱신 메모). 활성 AC 10개(AC8·AC9 이관).
- NEW 노드 9개(R-02·MD-03 이관) 모두 REQUIRED pair(VP-01~VP-06·VP-08·VP-09). 적대 증거는 되돌림·누적·삭제 변이로 자리마다 등록했다.
- EP-1 자리 7 · 제외 3, EP-2 자리 4 · 제외 7 — 검색 명령으로 센 값이다.
- 옛 결정을 잠근 테스트 3파일을 고칠 대상으로 명시했다(§8).
- 선언 경계 3(§10 끝). 사람 실기는 실제 하네스 이름이 필요한 AC12뿐이다.

## [구현자 기입] 설계 리뷰 (r1)

- 설계대로 구현했다. 선조치 2건: ① OpenCode `apply` 실패를 "해제 미확인(`McpRemovalError` — 다른 관측은 유효)"과 "상태 미확인(전부 미확인)"으로 갈랐다 — 하나로 두면 해제 하나 실패에 연결된 ON 서버까지 제외된다(`mcp-control.ts`). ② AC5(미등록 + 선택 변경 → 재시작)를 잠그는 기존 테스트가 없어 새로 만들었다.
- PLAN_GAP 0.

## [구현자 기입] 강제 지점 전수 (§10 대조)

| EP | §10이 적은 지점 | 닫음 | 직접 oracle |
|---|---|---|---|
| EP-1 | ①~⑦ | 7/7 | `input-resources.test.ts` 6케이스 · `adapter.native-plugins.test.ts` `fail`·`sends the input when a selected MCP refuses…`·`an unregistered ON MCP %s` |
| EP-2 | ①~④ | 4/4 | `mcp-connection.test.ts` `accepts ordinary submissions…`·`excludes applied servers when their status cannot be re-read` · `adapter.test.ts` `projects disabled global MCP…` |
| EP-3 | ①~④ | 4/4 | VP-03 `preToolUse` 헬퍼(SDK mock이 받은 실제 훅 호출) · VP-04 `adapter.test.ts` `sends the prompt when the selected MCP cannot be confirmed…` · 두 `mcp-exclusion.test.ts` |
| EP-4 | 이관(0332) | — | — |
| EP-5 | ①~③ | 3/3 | `NewChatLandingPage.failure.test.ts` · `useChatRouteSync.test.ts` `/new 실패한 첫 전송 초안…` · `chatReducer.draftLock.test.ts` 5케이스 |

- 남긴 곳: 없음. AC12(실제 하네스의 도구 이름)는 사람 실기.

## [구현자 기입] 이번 라운드 수정의 잠금

| 항목 | 결과 |
|---|---|
| sweep(`mutate.py`, S36-01~27) | 27/27 실행 — 잡음 25 · 동치 2. S36-19(최장 접두)는 처음 green → 입력 순서 `['a_b','a']` 추가 후 red |
| 동치 S36-26 | `state.inflight` 조건 제거 — 세션 없는 비이어가기 초안이 잠기는 곳은 `BEGIN_TURN`(`chatReducer.ts`)뿐이고 그 뒤 첫 비inflight 전이가 곧 해제 지점이다 |
| 동치 S36-27 | `next.agentKindLocked` 조건 제거 — 이미 false인 값에 false를 쓴다(객체 동일성만 다름) |

- 검산: 선택 증거 6 · 인용 변이 0 · 새 oracle 0(구조 proxy 없음) · sweep 27 = 표 행 27(+재실행 1).

## [구현자 기입] Product/UX 파생 검토

- 거부된 도구 호출은 하네스가 모델에게 사유 문구(`MCP 연결을 확인하지 못해 이번 입력에서 사용할 수 없습니다: <서버>` — Claude 훅)로 돌려준다. OpenCode는 `reject`라 하네스 기본 거부 문구다.
- 실패한 서버의 사용자 표시는 플러그인 화면의 세션 관측 `failed` → 0332 D-024 색이 맡는다.
- IPC 자체 거부 경로는 배너 없이 토스트(선언 경계 ③) — 대화 화면은 유지된다.

## [구현자 기입] 놓친 잠재 문제 + 대응

- OpenCode 권한 이름이 MCP 도구 이름과 같다는 가정은 SDK 타입(`PermissionRequest.permission`)까지만 확인했다 — AC12 실기에서 확인.
- 해제 미확인 OFF 서버의 스키마는 모델에 보일 수 있다(호출만 거부) — §17 그대로.

## [구현자 기입] 구현 보고

| AC | 판정 | 관측 |
|---|---|---|
| AC1 | ✅ | `sends the input when a selected MCP refuses the connection…` — accepted · deny `mcp__docs__search` · allow `mcp__other__search`·`Read` |
| AC2 | ✅ | `holds initial input … handles fail` — accepted · deny |
| AC3 | ✅ | `excludes every target when status cannot be read` |
| AC4 | ✅ | 같은 AC1 테스트의 `pushTurn` 뒤 allow |
| AC5 | ✅ | `an unregistered ON MCP %s` 2입력 |
| AC6 | ✅ | `sends the prompt when the selected MCP cannot be confirmed…` — `/permission/excluded/reply {reject}` · `/permission/native/reply {once}` · prompt_async 1 |
| AC7 | ✅ | `accepts ordinary submissions…` — `['tool','other']` → `['other']` → `[]` |
| AC8·AC9 | — | 0332 ΔV6로 이관 |
| AC10 | ✅ | `NewChatLandingPage.failure.test.ts` · draftLock 첫 케이스(messages 0 · sendCount 1 · error) |
| AC11 | ✅ | draftLock 5케이스 |
| AC12 | ⚠️ | 사람 실기 대기 |

- 검산: ✅ 9 · ⚠️ 1 · ❌ 0 = 활성 AC 10.
- gate: lint(변경 파일) 0 · typecheck 3분할 0 · vitest 변경 9파일 85 · `check-test-budgets`·`check-ui-thread`·`check-compositor-rules` OK. 전체 vitest·build는 0332 구현 뒤 한 번에 돈다(0332 구현 보고).

## [구현자 기입] Review Signals — 사실만

- r1 · 첫 impl 턴. 옛 결정(0333 D7)을 잠근 테스트 3파일을 사용자 결정에 맞춰 고쳤다.

## [구현자 기입] r1.2 — 전체 테스트 회귀 수정

| 항목 | 내용 |
|---|---|
| 설계 리뷰 | 전체 unit 실행에서 3건이 깨졌다 — `mcp-reconcile.test.ts` 2건(옛 0333 “해제·연결 실패 시 거부”를 잠금) · `chatStore.agentKind.test.ts` 1건(0224 “실패 뒤 잠금 유지”). 앞 둘은 새 계약으로 고쳤고, 셋째는 ACTIVE 결정 충돌이라 D-006을 OPEN으로 돌리고 구현을 되돌렸다(별도 설계 커밋) |
| 강제 지점 | EP-5 ③ 보류(되돌림) · 나머지 r1 그대로. `sendCount` 판정은 값이 없는 세션 모형도 받도록 `!s.sendCount`·`!!cur.sendCount`로 바꿨다(`agentModeLanding.render.test.ts`가 드러냄) |
| 잠금 | `mcp-reconcile.test.ts` 두 사례가 이제 “전송 + 그 서버 제외 + 다음 입력 재시도”를 단언한다. `chatReducer.draftLock.test.ts`는 AC10(시도 수·오류 유지)과 0224 잠금 유지를 단언한다. r1 sweep의 S36-22~27(고정 해제 래퍼)은 대상 코드가 없어 닫는다 |
| 구현 보고 | AC1~AC7 ✅ · AC10 ✅ · AC11 보류(D-006 OPEN) · AC12 ⚠️ 사람 실기. 검산 ✅ 8 · ⚠️ 1 · ❌ 0 = 활성 AC 9 |
| gate | lint 0 error(경고 18은 손대지 않은 파일) · typecheck 0 · vitest unit 1096파일 전부 통과 · io 92파일 중 `claude-input.cli.integration` 1파일 실패(root 권한 CLI 거부 — 변경 전 트리에서도 실패, 차집합 ∅) · `node --test scripts` 1252/0 · `electron-vite build`·`smoke-preload`·`smoke-hosts` OK(`npm rebuild better-sqlite3` 뒤) |

## [구현자 기입] r1.3 — ΔV1 실패 초안 전용 URL

| 항목 | 내용 |
|---|---|
| 설계 리뷰 | 선조치 2건: ① URL에 draft 키를 인코딩하지 않고 그대로 쓴다 — `draft:<uuid>`는 경로 조각에 쓸 수 있고 `matchPath`가 값을 디코딩하지 않아 인코딩하면 키가 어긋난다(AC13 문구의 “인코딩된”은 원문 키로 읽는다). ② 세션 전에 그 초안 키로 끝난 오류·중단에서도 새 대화 게이트를 푼다(`chatStore.ts` `turn.aborted`/`error`) — 풀지 않으면 같은 초안의 재전송이 대기열에 묶였다(테스트로 재현) |
| 강제 지점 EP-6 | ①~⑥ 6/6 — `router.draft.test.ts` · `useChatRouteSync.test.ts` `세션 전 실패 초안의 전용 URL` 4케이스 |
| 잠금 | 변이 S37-01~08 8/8 red(S37-01 라우트 제거는 처음 green → 라우터 테스트 추가 후 red) |
| 구현 보고 | AC13~AC17 ✅. 검산 ✅ 13 · ⚠️ 1(AC12) · ❌ 0 = 활성 AC 14 |
| gate | lint 0 error · typecheck 0 · 가드 5종 OK · vitest 실패 2파일(`navSections.render.test.ts` — 리베이스 대상에서도 실패 · `claude-input.cli.integration` — root 권한 CLI, 기준선) |

## [구현자 기입] r2 — ΔV2 (실패 잠금 유지 · verify 1 정정)

### 설계 리뷰
- ΔV2 그대로. 코드 변경 0 — 이행 결함 D-1~D-4와 채택 입력(EP-2 ③′-b · EP-3 ③′)은 모두 입력 부재였다. D-008(잠금 유지)은 r1.2가 되돌린 그대로라 코드가 이미 맞다.
- EP-1 ⑦ 테스트는 `gitRootLineage`가 준비(`prepareTurn`)에서도 쓰여, 실패 주입을 전송 직전(준비 뒤)으로 둔다 — 준비 실패는 이 자리가 아니다.

### 강제 지점 전수 (§10 대조)
| EP | §10이 적은 지점 | 닫은 지점 | 이번에 더한 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-1 | ①~⑦ | 7/7 | ② `input-resources.test.ts` 'excludes an OFF target still pending at the deadline'(D-1) · ⑦ `adapter.native-plugins.test.ts` 'sends the input and denies every target MCP when the mutation scope cannot be resolved (0337 EP-1 ⑦)'(D-2) | — |
| EP-2 | ①② · ③′-a · ③′-b · ④ | 5/5 | ③′-b `mcp-connection.test.ts` 'treats a non-removal failure while applying as unconfirmed…' · ③′-a는 기존 'accepts ordinary submissions…'의 `['tool','other']`(연결된 `keep` 제외 아님) | — |
| EP-3 | ①② · ③′ · ④ | 4/4 | ③′ `opencode/v1/adapter.test.ts` 'judges a tool permission against every known server…'(`docs_v2_search` once · `docs_search` reject) | 선언 경계 ④(Claude 이름 모호) |
| EP-5 | ①② | 2/2 | 기존 | — |
| EP-6′ | ①~⑩ | 10/10 | ③⑧ 'EP-6 ⑥ 세션이 생긴 키·이어가기 초안 키로 /new/<키>에 들어오면 …'(D-3, 2입력) · ⑤⑨ 'AC13 이어가기 초안이 세션 없이 실패하면 전용 URL로 바꾸지 않는다'(D-4) · AC11′ AC14 케이스 잠금 단언 | — |

- EP-6′ 자리 검색 census(plan §21 명령): 미분류 0.

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| verify 1 spec 50행 재실행(E1-*·E2-*·E3-*·E5-*·E6-*) | ④ 덮개 회귀 확인 + 닫는 이슈의 인용 변이(E1-7d · E6-6a · E6-9 · E3-3d · E2-3a) | red 45 · green 5 = verify 1 동치 행 그대로(E1-2·E1-3·E3-2c·E3-2e·E3-4d). 인용 변이 5 모두 red |
| `input-resources.ts:174` ② 시작 대기 초과 throw → `break`(N1-2b) | D-1 — 자리 ②를 실제로 가르는 변이 | red |
| `activateDraft` 세션 항 · 이어가기 항 각각 제거(N6-6c · N6-6d) | D-3 — 조건 항마다 | red · red |

- 검산: `선택 증거 0 · 인용 변이 5 · 새 oracle 0 · sweep 48 = 표 행 53`(spec 53 = verify 1 50 + 새 3). E2-5는 무한 반복이라 `timeout 45`로 돌려 시간 초과(124) = red. 원복 확인 · spec·결과 [`impl-r2/`](impl-r2/).

### Product/UX 파생 검토
| 질문 | 판정 |
|---|---|
| 잠금 유지(D-008)의 화면 | 세션 없이 실패한 초안은 모델 메뉴가 보낸 하네스만 보인다 — 다른 하네스는 Nav ‘새 대화’로. `/new/<키>` 재진입 뒤에도 잠김(AC11′ 단언) |
| 범위 조회 실패 | 대화는 진행되고 대상 MCP 도구만 거부된다 — 사용자에게 보이는 것은 거부 사유 문구뿐 |

### 놓친 잠재 문제 + 대응
- 없음 — 새 코드 경로 0.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | 테스트 5파일(`input-resources` · `adapter.native-plugins`(git-root 실패 주입 mock 추가) · `mcp-connection` · `opencode/v1/adapter`(서버별 MCP 상태 fixture 추가) · `useChatRouteSync`) |
| gate | 가드 6종 OK(compositor-rules 발견 4·허용 4 · test-budgets 18 suites) · `eslint ./src ./scripts` 0 error·19 warning(이번 변경 파일 0 — prettier 정리 뒤 재실행) · typecheck 0 · 필터 없는 vitest 1,202파일 중 실패 2 — `claude-input.cli.integration` 8(root CLI 기준선) · `test-environment.hostile` 1(내부 `discovery-cache` 간헐 — 단독 2회 8/8, 손대지 않은 파일, r1.2 보고와 같은 관측) + `discovery-cache.test.ts` 1(같은 간헐) · `node --test` 1,269/1,269 · build·smoke-hosts·smoke-preload exit 0 |
| AC | AC1~AC7 ✅ · AC10′ ✅ · AC11′ ✅ · AC13~AC17 ✅ · AC12 ⚠️ 사람 실기 |
| 합계 검산 | `✅ 14 · ⚠️ 1 · ❌ 0 = 활성 15`(분모 14 → 15: AC11′ 활성화) |
| 대상 커밋 | `(r2 구현 — 검증자 기입)` |

### Review Signals — 사실만
- 이행 결함 4건은 r1 강제 지점 표가 파일 단위 케이스 수로 자리를 닫은 데서 나왔다(verify 1 §14). 현재 라운드·impl 턴: `r2`.

## [구현자 기입] r3 — verify 2 FAIL(D-10~D-13)

### 설계 리뷰
- 규범 불변 — D-10~D-13은 EP-6′ 규칙 칸·자리 원문의 입력 부재였다. 코드 변경 0, 테스트 2파일.
- D-13: `useChatRouteSync.test.ts`가 `useFailedNewChatDraftKey`를 셀렉터 재구현으로 바꿔 ⑩ 자리를 실행하지 않았다. 이제 production 훅을 그대로 넘기고, zustand 바인딩 훅의 React 구독만 “현재 상태를 셀렉터로 읽기”로 바꾼다(`vi.mock('zustand')` — `create`가 실제 `createStore` 위에 훅을 만든다). store·액션·셀렉터는 실제 모듈이다 — React 런타임 대체는 구성요소 교체가 아니다(§공통 V).

### 강제 지점 전수 (§10 대조)
| EP | §10이 적은 지점 | 닫은 지점 | 이번에 더한 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-1 | ①~⑦ | 7/7 | — (r2 좌표 · r3 sweep red) | — |
| EP-2 | ①② · ③′-a · ③′-b · ④ | 5/5 | — | — |
| EP-3 | ①② · ③′ · ④ | 4/4 | — | 선언 경계 ④ |
| EP-5 | ①② | 2/2 | — | — |
| EP-6′ | ①~⑩ | 10/10 | ⑦ `chatStore.failedDraft.test.ts` '이어가기(fork) 초안의 첫 전송은 초안 키가 아니라 새 draft 키를 받는다 (D-10)' · ⑧ `useChatRouteSync.test.ts` 'EP-6 ⑧ draft: 접두가 없는 키(/new/__new__)는…(0337 D-11)' · ⑨ `chatStore.failedDraft.test.ts` '세션이 생긴 draft 키는 실패 초안이 아니다 (D-12)' + 대조 '세션 없음 · inflight 아님 · 시도 1회…' · ⑩ `useChatRouteSync.test.ts` 'AC13 실패하면 /new/<draft 키>로 바꾼다'(실제 훅 — D-13) | — |

- EP-6′ 자리 검색 census(plan §21 명령): 미분류 0(verify 2 재측정과 같음 — production 줄 변경 0).

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| N7-client `chatStore.ts:1309` `clientKey === activeKey` 항 제거 | D-10 인용 변이 | red — 'D-10' 케이스 |
| N8-prefix `:1761` `!key.startsWith('draft:')` 항 제거 | D-11 인용 변이 | red — 'EP-6 ⑧ … /new/__new__' |
| N9-session `:3456` `sessionId == null` 항 제거 | D-12 인용 변이 | red — 'D-12' 케이스 |
| N10 `:3463` 훅 → `useChatStore(() => null)` | D-13 인용 변이 | red — 'AC13 실패하면 /new/<draft 키>로 바꾼다' |
| verify 2 spec 61행 재실행 | ④ 덮개 회귀 · ⑦ EP-6′ 항 단위 | red 53 · green 8 = verify 2 동치 8행 그대로(E1-2 · E1-3 · E3-2c · E3-2e · E3-4d · N7-prefix · N9-e · N9-count) |

- 검산: `선택 증거 0 · 인용 변이 4 · 새 oracle 0 · sweep 61 = 표 행 65`(spec 65 = verify 2와 같은 행, 렌더러 oracle에 새 파일 포함). sweep `S/N` = 61/61(EP-6′ 항 23 + EP-1·2·3·5 · AC11′ 행). 원복 확인 · spec·결과 [`impl-r3/`](impl-r3/).
- 실패 이유는 네 인용 변이 각각 단독 실행에서 읽었다(위 테스트 이름).

### Product/UX 파생 검토
- 해당 없음 — 사용자 관측 동작 불변(테스트만 추가).

### 놓친 잠재 문제 + 대응
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `useChatRouteSync.test.ts`(실제 훅 + zustand 구독 대체 + ⑧ 입력) · 신규 `chatStore.failedDraft.test.ts`(⑦ · ⑨ 입력) |
| 테스트 소스 규칙 | 2파일 — 시간 예산 자리 0 · 자식 프로세스·git·SQLite 0(unit 풀) · 호스트 설정 읽기 0. `check-test-budgets` 위반 0 |
| gate | 가드 6종 OK(append-only · doc-inventory · product-naming 2970파일·허용 7 · test-budgets 18 suites · ui-thread · compositor-rules 발견 4·허용 4) · `npm run lint` 0 error·19 warning(이번 변경 파일 0 — 첫 실행의 반환 타입 오류 2건을 고친 뒤 재실행, `--fix` 트리 변화 0) · typecheck 0 · 필터 없는 vitest 1,203파일 중 1 failed / 11,443케이스 중 8 failed — 전부 `claude-input.cli.integration`(root CLI 기준선, 손대지 않은 파일) · `node --test` 1,272/1,272 · build·smoke-hosts·smoke-preload exit 0 |
| AC | AC1~AC7 ✅ · AC10′ ✅ · AC11′ ✅ · AC13~AC17 ✅ · AC12 ⚠️ 사람 실기 |
| 합계 검산 | `✅ 14 · ⚠️ 1 · ❌ 0 = 활성 15`(분모 변화 없음) |
| 대상 커밋 | `(r3 구현 — 검증자 기입)` |

### Review Signals — 사실만
- D-10~D-13은 r2가 EP-6′ ⑦·⑨ 항마다 변이를 심지 않았고 ⑩ 좌표가 훅을 mock한 데서 나왔다(verify 2 §Review Signals). 현재 라운드·impl 턴: `r3`.

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 pair / 계약·gate | 대응 방향 | 발견 분류 | disposition | 상태 |
|---|---|---|---|---|---|---|
| D-1 | §10 EP-1 ② 좌표 부재 — OFF 시작 대기 초과 입력 0 | VP-05 / EP-1 ② | 가짜 시계로 제외 단언 | 이행 | BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-2 | 범위 조회 실패 → 전부 제외 분기 입력 없음(E1-7d) | VP-01 / EP-1 ⑦ | 실패 입력 → 전부 deny | 이행 | BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-3 | `activateDraft` 거부 분기 입력 없음(E6-6a) | VP-10·11 / EP-6 ⑥ | 세션 있음·이어가기 키 입력 | 이행 | BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-4 | 실패 초안 판정 "이어가기 아님" 입력 없음(E6-9) | VP-10 / AC13 | 이어가기 초안 실패 입력 | 이행 | BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-5 | ΔV1이 D-005·AC10 URL 조항과 모순 · 메타 V · VP-10·11 행·EP-6 좌표 없음 | plan | ΔV2로 정정 | plan 내부 불일치 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-6 | 채널의 알려진 서버 목록 미잠금(E3-3d) | VP-04 / EP-3 ④ | 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-7 | 적용 실패 종류 구분 미잠금(E2-3a) | VP-05 / EP-2 ③ | 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-8 | Claude 판정의 형제 서버 과잉 거부(⑥ red) | VP-06 / EP-3 ② | 최장 일치 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-9 | r1.2·r1.3 `[구현자 기입]` 필드 접힘 | impl | 다음 턴 7필드 | 기록 | NON_BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-10 | EP-6′ ⑦ `clientKey` 일치 항 미잠금(N7-client) — 이어가기 초안 첫 전송 입력 없음 | VP-11′ / EP-6′ ⑦ | 이어가기 초안 첫 전송 → `clientKey` ≠ 초안 키 | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |
| D-11 | EP-6′ ⑧ `draft:` 접두 항 미잠금(N8-prefix) | VP-10′ / EP-6′ ⑧ | `/new/__new__` 진입 → 활성화 0 · `/new` replace | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |
| D-12 | EP-6′ ⑨ 세션 없음 항 미잠금(N9-session) | VP-11′ / EP-6′ ⑨ | 세션 있는 `draft:` 활성 키 → 판정 null | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |
| D-13 | EP-6′ ⑩ 구독 훅이 AC13 좌표에서 mock돼 실행 구간 밖(N10) | VP-11′ / EP-6′ ⑩ | 실제 훅을 렌더하는 좌표 | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |

# Plan — 0338 · SSE 방식 MCP를 지원하지 않는다

## 메타

| 항목 | 값 |
|---|---|
| slug · 작성 · 일자 | `0338-mcp-sse-unsupported` · Claude Code · 2026-12-03 |
| 상태 | **plan/DRAFT** — OPEN D-006(Claude가 OFF를 자기 설정에 저장) 사용자 결정 대기 |
| 기준 트리 | `97f4862a`(브랜치 `ccr-dfe73e8e-587dq1`) |
| V mode | **Baseline V: V1** — 상속할 V 없음. 0333의 Claude 입력 경계(`input-resources.ts`)·카탈로그(`extension-catalog.ts`)를 소비하지만 0333 V를 바꾸지 않는다 |
| 관련 | [0333](../0333-global-plugin-mcp-turns/plan.md) D8·W1 — 0333 Windows 실패의 SSE 시험 서버(`orcinus_orca_u_c573…` = `user:sse`)는 이 handoff가 소유한다 |

# Part I — Product & UX Contract

## 1. Context / 목표

Orca는 MCP 정의에 `type: 'sse'`를 받아 두 하네스에 넘긴다. SSE는 Streamable HTTP로 대체됐고, Windows의 OpenCode에서 Orca SSE 정의가 연결되지 않는 것이 재현됐다(0333 r1.4 W1). 완료 후 Orca는 SSE 방식 MCP를 어디에도 연결하지 않고, 남아 있는 SSE 항목은 회색 OFF와 `SSE 미지원` 표지로 보인다.

## 2. 사용자 의도 / 요구 출처

| 출처 | 원문 |
|---|---|
| 사용자 2026-12-03 | “Sse는 폐기하자. Streable http로 대체됐기 때문이다.” |
| 사용자 2026-12-03 | “Orcinus orca는 Sse를 지원하지 않도록 결론내겠다.” |
| 사용자 2026-12-03 | “Mcp.json에 있어도 oricnus orca에서 비활성화 처리할 것.” |
| 사용자 2026-12-03 | “Sse 미지원 표시만 하라. 하네스 소유 sse mcp 는 회색 off.” |

해석: “표시만”은 설계자가 제안한 두 안(카드 표지를 둔다 / 상세에만 사유) 중 **카드에 `SSE 미지원` 표지를 두고, 긴 안내 문장은 쓰지 않는다**로 읽었다. 상세 사유 문단도 같은 짧은 문구다.

## 3. Decision Ledger

| ID | 상태 | 결정 | 출처 | AC |
|---|---|---|---|---|
| D-001 | ACTIVE | Orcinus orca는 SSE 방식 MCP를 지원하지 않는다 — 어느 하네스에도 SSE 정의를 연결 대상으로 넘기지 않는다 | 사용자 “Orcinus orca는 Sse를 지원하지 않도록 결론내겠다” | AC1·AC5 |
| D-002 | ACTIVE | Orca `mcp.json`의 `sse` 항목은 파일을 바꾸지 않고 Orca에서 비활성으로 다룬다(회색 OFF 고정) | 사용자 “Mcp.json에 있어도 oricnus orca에서 비활성화 처리할 것” | AC1·AC2·AC3 |
| D-003 | ACTIVE | 사유는 `SSE 미지원` 표지 하나 — 카드 이름 옆과 상세 사유 문단. 긴 안내 문장은 두지 않는다 | 사용자 “Sse 미지원 표시만 하라” | AC2·AC5 |
| D-004 | ACTIVE | 하네스 소유 SSE MCP도 회색 OFF | 사용자 “하네스 소유 sse mcp 는 회색 off” | AC5·AC6 |
| D-005 | ACTIVE · 설계(D-001 파생) | 새로 추가할 때 `type: 'sse'` JSON은 저장하지 않고 오류를 보인다. 편집 저장은 `sse`를 `http`로 바꾸지 않는다 — 조용한 변환 0 | 설계 · 시나리오 제시 뒤 이의 없음(2026-12-03) | AC3·AC4 |
| D-006 | **OPEN** | Claude 하네스 소유 SSE를 실제로 끄는 유일한 SDK 경로 `toggleMcpServer(name, false)`는 Claude CLI의 프로젝트 상태(`~/.claude.json` `projects[<Git root>].disabledMcpServers`)에 OFF를 저장한다 — Orca 밖 Claude CLI에서도 그 서버가 꺼진 채로 남는다. 이를 허용할지 | 0333 §9.2-6 탐침 · `input-resources.ts:98` 주석 | AC5 |
| D-007 | ACTIVE · 사실 | OpenCode 하네스 소유 MCP에는 SSE 판별 근거가 없다 — 설정 형식이 `local`·`remote`뿐이고(`McpRemoteConfig.type: "remote"`), `remote`는 Streamable HTTP·SSE 클라이언트를 모두 내장한다(실행 파일에 `StreamableHTTPClientTransport`·`SSEClientTransport` 각 1). 선언 경계로 둔다 | §8 조사 | 경계 |

### 갱신 메모

- V1 작성. `ACTIVE 결정 ↔ AC 대조`: D-001↔AC1·AC5, D-002↔AC1~AC3, D-003↔AC2·AC5, D-004↔AC5·AC6, D-005↔AC3·AC4 — 충돌 0. D-004는 OpenCode 쪽에서 D-007(판별 불가) 때문에 Claude 하네스 소유만 대상이 된다. 사용자에게 이 범위를 함께 보고한다.

## 4. 요구 비판적 검토

| 질문 | 판정 |
|---|---|
| 이미 충족됐는가 | 아니다. 스키마가 `sse`를 받고(`mcp-config.ts:28`), Claude 배포는 그대로 보존하며(`IPC_CONTRACT.md:398`), OpenCode는 `url`만 보고 `remote`로 넘긴다(`managed-mcp.ts:74`). |
| 숨은 조용한 변환 | 있다. JSON 붙여넣기(`CustomMcpModal.tsx:33`)와 편집 저장(`store.ts` `updateNow` — `transport` 기본값 `'url' in prev ? 'http'`)이 `sse`를 `http`로 바꿔 쓴다. SSE 전용 주소면 연결만 조용히 실패한다 → D-005로 막는다. |
| 더 작은 해법 | 스키마에서 `sse`를 지우면 기존 `mcp.json` 파싱이 실패해 다른 서버까지 잃는다. 스키마는 그대로 읽고 판정 함수 하나로 거른다. |
| 범위 충돌 | 하네스 이벤트 스트림의 SSE(OpenCode 전역 이벤트 등)는 MCP가 아니다 — 범위 밖. |

## 5. 동작 / 사용자 흐름

| # | 시작 | 결과 |
|---|---|---|
| F1 | `mcp.json`에 `"legacy": {"type":"sse","url":…}`가 있는 채로 앱을 연다 | MCP 탭에 `legacy` 행이 남는다. 이름 옆 `SSE 미지원`. Claude·OpenCode 토글이 회색 OFF로 고정. 대화를 보내도 그 도구는 모델에 가지 않고 전송은 막히지 않는다 |
| F2 | `legacy` 상세를 연다 | 머리 토글 회색 OFF, 사유 문단 `SSE 미지원`. 케밥의 편집·삭제는 동작한다 |
| F3 | 편집에서 설명만 바꿔 저장 | `mcp.json`의 `type`은 `sse` 그대로, 계속 회색 OFF |
| F4 | 삭제 | 기존과 같이 지워진다 |
| F5 | 추가 → JSON 붙여넣기 `{"x":{"type":"sse","url":…}}` | 저장하지 않고 창 안 오류 `SSE 미지원 — Streamable HTTP(type: http) 서버만 추가할 수 있습니다` |
| F6 | Claude 설정(`~/.claude.json` `mcpServers` 또는 설치 플러그인의 `.mcp.json`)에 SSE 서버가 있다 | MCP 탭의 그 하네스 행이 회색 OFF + `SSE 미지원`. Claude 대화의 입력 전에 그 서버를 끄고(D-006) 모델 요청에 그 도구가 없다 |
| F7 | OpenCode 설정의 `remote` 서버 | 지금과 같다(D-007 경계) |

### 상태와 전이

SSE 항목의 상태는 하나다 — `unsupported: 'sse'`, 선택 불가, 실제 OFF. 다른 상태로 옮기는 길은 삭제 후 Streamable HTTP로 다시 추가하는 것뿐이다(F3·F4).

### 파생 UX / 엣지케이스

- 예전에 저장한 `nativeExtensionChoices`·`mcpEnabled`의 ON 값은 지우지 않는다 — 판정이 선택보다 앞선다.
- 0337 규칙대로 MCP 하나가 꺼져도 입력은 실패하지 않는다.

## 6. 범위 / 비범위

| 범위 | 비범위 |
|---|---|
| Orca `mcp.json` 항목의 판정·표시·두 하네스 투영 · JSON 붙여넣기·편집 · Claude 하네스 소유 SSE(전역·플러그인) · 0333 CLI 시험의 SSE fixture 기대 · `IPC_CONTRACT.md`·어댑터 문서 | OpenCode 하네스 소유 `remote`(D-007) · `mcp.json` 자동 이전·재작성 · 하네스 이벤트 스트림 SSE |

## 7. Requirements / Acceptance — `R ↔ AT`

| AT | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC1 | Orca `mcp.json`에 `stdio`·`http`·`sse` 항목이 있을 때 Claude 배포 `.mcp.json`·OpenCode 투영 설정·관리형 MCP snapshot에 `sse`만 없고 나머지 둘은 있다. `mcp.json` 바이트 불변 | UT `store.test.ts` · IT `managed-mcp-claude-regression.test.ts`·`managed-mcp-projection.test.ts` | `McpStore` → `deploy('claude')` / `createManagedMcpSource` → `projectManagedMcp` |
| AC2 | MCP 탭에서 `sse` 행 카드에 `SSE 미지원`, 두 하네스 토글 회색 OFF. 상세 사유 `SSE 미지원`. 클릭·키보드·직접 IPC(`extensionSetEnabled`)로 저장 0 | 렌더 테스트 `CustomizeList.render.test.ts`·`ExtensionsCatalogView.interaction.test.ts` · handler `extension-catalog.test.ts` | `managedExtensionCatalog` → `projectCatalog` → `ExtensionChoice` |
| AC3 | `sse` 항목을 편집 저장해도 `type: 'sse'` 유지 · 삭제는 동작 | UT `store.test.ts` | `mcpUpdate` → `McpStore.updateNow` |
| AC4 | JSON 붙여넣기의 `type: 'sse'`는 `onAdd` 호출 0 · 오류 문구 표시. `http`·`url`만 있는 항목은 지금처럼 `http` | 렌더 테스트(신규 `CustomMcpModal.test.ts`) | `CustomMcpModal.parseInput` → `mcp.add` |
| AC5 | Claude 하네스 소유 SSE(전역 `mcpServers`·플러그인 `.mcp.json`)가 전역 카탈로그에서 회색 OFF·`SSE 미지원`이고, Query 입력 전에 `disabled`로 확인된 뒤 전송되며 그 도구가 모델 요청에 없다 | UT `configured-resources.test.ts` · IT `input-resources` fake SDK · AT 실제 Claude CLI(`claude-input.cli.integration.test.ts`에 SSE 행 추가 — 로컬 SSE fixture) | `globalResources` → 카탈로그 / `applyClaudeInputResources` → `toggleMcpServer` |
| AC6 | 열린 Claude 세션의 관측 행 중 `config.type === 'sse'`가 `unsupported: 'sse'`·`canToggle: false`로 보인다 | UT `native-resources` | `claudeNativeResources.list()` → 카탈로그 관측 |
| AC7 | 0333 OpenCode 실제 CLI 시험에서 Orca `user:sse` 별칭이 OpenCode에 등록되지 않고 connect 요청 0, 나머지 Orca 서버 5개가 `connected`(Linux·Windows, OpenCode 1.18.27) | AT `managed-mcp.cli.integration.test.ts` | `OpenCodeAdapter.prepareComposer` → `projectManagedMcp` → OpenCode |
| AC8 | `docs/IPC_CONTRACT.md`의 MCP 매핑 문장이 “sse → 미지원(투영 제외·회색 OFF)”를 말한다 | `check-doc-inventory.mjs --check` + 문장 대조 | 문서 |

### AC 검증 주의사항

- AC1·AC7은 “없다”만 보지 않는다 — 같은 입력의 `http`·`stdio`가 **있다**를 함께 단언해 판정이 전부를 지우는 회귀를 막는다.
- AC5의 실제 CLI 단언은 OFF 확인 뒤의 모델 요청 스키마에 SSE 도구 이름이 없고, 대조군(stdio 외장) 도구는 있는 것이다.

## 7-A. V / Trace Matrix

### Node registry

| Node | provenance | 내용 |
|---|---|---|
| R1 | NEW | SSE MCP는 회색 OFF·`SSE 미지원`이고 모델에 가지 않는다(D-001~D-005) |
| SD1 | NEW | Claude Query 입력 경계에서 하네스 소유 SSE를 끈 뒤 전송 |
| AR1 | NEW | `McpStore` 판정 → 배포·투영·snapshot·카탈로그 소비자 |
| MD1 | NEW | 판정 함수 `isSseMcp`와 store의 거름·편집 보존·붙여넣기 거부 |

### Pair registry

| Pair | requiredness | production path | §10 자리 | 직접 oracle |
|---|---|---|---|---|
| R1 ↔ AT1 | REQUIRED | `mcp.json`/Claude 설정 → 카탈로그 → 카드·상세 → 입력 → 모델 요청 | E3·E4·E5 | AC2(렌더) · AC5·AC7(실제 CLI) |
| SD1 ↔ ST1 | REQUIRED | `sendMessage` → `applyClaudeInputResources` → `mcpServerStatus`(`config.type`) → `toggleMcpServer(false)` → 확인 → 전송 | E4 | `input-resources.test.ts`(신규 사례) — fake Query가 `config:{type:'sse'}` 행을 돌려줌 |
| AR1 ↔ IT1 | REQUIRED | `McpStore.enabledConfig`/`executionDefinitions`/`list` → `deploy`·`createManagedMcpSource`·`catalog` | E1·E2·E3 | `managed-mcp-claude-regression.test.ts` · `managed-mcp-projection.test.ts` · `extension-catalog.test.ts` |
| MD1 ↔ UT1 | REQUIRED | `isSseMcp` · `McpStore` 거름·`toDto`·`updateNow` · `parseInput` | E1·E5·E6 | `store.test.ts` · `mcp-config.test.ts`(신규) · `CustomMcpModal.test.ts`(신규) |

선택 적대 증거: A-1 `isSseMcp`를 `false` 고정(전부 통과시킴) → AC1·AC2 red · A-2 판정을 `'url' in server`로 넓힘(http까지 거름) → AC1 대조군 red · A-3 `updateNow`의 보존 분기 제거 → AC3 red · A-4 입력 경계에서 SSE 강제 OFF 대상 추가 제거 → SD1 red.

### 현재 변경의 운영 gate

`app/AGENTS.md §로컬 확인` 목록 전부(가드 6 · lint · typecheck · 파일 필터 없는 vitest · `node --test scripts/*.test.mjs` · build + 두 smoke). OpenCode·Claude 실제 CLI 시험은 실행 파일 버전(OpenCode 1.18.27)과 실행/skip을 기록한다.

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 대상 | 검색 · 관측 | N | 의미 |
|---|---|---|---|
| 스키마 | `adapters/common/mcp-config.ts:16-33` | 1 | `stdio`·`http`·`sse` 세 멤버. 정규형 = Claude `mcpServers` |
| 정의 소비자 | `rg -n "enabledConfig\(\)\|executionDefinitions\(\)" app/src/main -g '!*.test*'` | 6줄 | `managed-mcp.ts:19,51` · `harnesses/claude/extensions.ts:27` · `data-host/data-ops.ts:162` · `store.ts:284,294`(정의) |
| DTO | `store.ts` `toDto` | 1 | `'url' in server`면 `transport: 'http'` — SSE를 http로 보인다 |
| 편집 | `store.ts` `updateNow` · `ExtensionsCatalogView.tsx:334`(항상 `transport` 전송) | 2 | 저장하면 `sse` → `http` |
| 붙여넣기 | `CustomMcpModal.tsx:33` | 1 | `type === 'sse'`를 `http`로 |
| OpenCode 투영 | `adapters/opencode/v1/managed-mcp.ts:74` | 1 | `'url' in server` → `remote` |
| Claude 하네스 소유 정의 | `claude/configured-resources.ts:103-126`(`addServers` — `config.type` 읽음) · `plugin-mcp-declarations.ts` | 2 | 파일에서 `type: 'sse'` 판별 가능 |
| Claude 실시간 | SDK `McpServerStatus.config?: McpServerStatusConfig`(`sdk.d.ts:1255`) | 1 | 열린 Query에서 `config.type` 판별 가능 |
| Claude OFF 수단 | `input-resources.ts:183` `toggleMcpServer` · `:98` “The CLI persists toggleMcpServer in its project state” | 1 | D-006 |
| OpenCode 형식 | `@opencode-ai/sdk` `McpRemoteConfig.type: "remote"` · 실행 파일 문자열 | — | D-007 |
| 카드 | `CustomizeList.tsx` `choice()` → `ExtensionChoice`(카드는 토글만 — 0332 D-021·D-027) | 1 | 표지 자리 신설 필요 |
| 사유 | `ExtensionChoice.tsx:24-27` `controlReason ?? readOnlyReason` | 1 | 상세 문단 |

### 수치 / 전칭 표현 검산

“SSE를 쓰는 production 파일” — `rg -l "'sse'|\"sse\"" app/src -g '!*.test*'` → 2(`mcp-config.ts`·`CustomMcpModal.tsx`). 나머지 경로는 `'url' in server`로 SSE와 http를 함께 다룬다(위 표).

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS

```
mcp.json ─ readMcpFile ─ McpStore ─┬ enabledConfig ─ toClaudeConfig ─ Claude dist .mcp.json (sse 보존)
                                    ├ executionDefinitions ─ managed source ─ projectManagedMcp ─ OpenCode remote
                                    ├ list/toDto (sse → transport http)
                                    └ catalog item (canToggle true)
Claude 설정 sse ─ CLI가 스스로 연결 ─ 카탈로그 행(canToggle true/false)
```

### TO-BE

```
mcp.json ─ McpStore ─ isSseMcp ─┬ enabledConfig/executionDefinitions: sse 제외
                                 ├ toDto: unsupported 'sse' (transport는 http 표기 유지)
                                 ├ updateNow: sse 보존
                                 └ catalog item: canToggle false · selected false · unsupported 'sse'
Claude 설정 sse ─ configured-resources: canToggle false · enabled false · unsupported 'sse'
               └ 입력 경계: status.config.type==='sse' → OFF 대상 → toggleMcpServer(false) → 확인 → 전송
               └ live list: unsupported 'sse'
renderer ─ 카드 이름 옆 `SSE 미지원` · ExtensionChoice 사유 우선순위 unsupported > controlReason > readOnly
```

### AS-IS → TO-BE Delta

| 책임 | 변화 | 이어지는 곳 |
|---|---|---|
| SSE 판정 | 신설 `isSseMcp(server)`(`adapters/common/mcp-config.ts`) — SSOT | §10 E1·E3·E4 |
| 정의 소비자 | `McpStore` 두 메서드가 거름 — 소비자 4곳은 무변경 | AC1 |
| 표시 계약 | `NativeResource.unsupported?: 'sse'` · `McpServer.unsupported?: 'sse'` 신설 | AC2·AC6 |
| 편집·붙여넣기 | 보존·거부 | AC3·AC4 |
| Claude 입력 경계 | 상태 행의 `config.type`으로 OFF 대상 추가 | AC5 |
| 문서 | `IPC_CONTRACT.md:398` | AC8 |

### 핵심 책임 분리

판정은 `adapters/common`(shared 런타임 무의존 함수)에 하나. main 소비자는 그 함수만 부르고, renderer는 `unsupported` 필드만 읽는다 — renderer가 `type`을 다시 판정하지 않는다.

## 10. 계약 / 타입 / 강제 지점

| 자리 | 검색 명령(저장소 루트) | 규칙 칸 — 분기마다 결과 | 입력 칸(oracle) |
|---|---|---|---|
| E1 store 거름 | `rg -n "enabledConfig\(\)\|executionDefinitions\(\)\|toDto\(" app/src/main/features/extensions/common/mcp/store.ts` | `sse` → 두 메서드에서 제외 · `http`·`stdio` → 기존 규칙(`mcpEnabled`) · `toDto` `sse` → `unsupported:'sse'` | 세 항목 혼합(`sse` ON 선택 포함) → 결과 집합 · DTO |
| E2 하네스 투영 | `rg -n "'url' in server" app/src/main/adapters/opencode/v1/managed-mcp.ts app/src/main/features/extensions/claude/mcp/convert.ts` | E1이 거른 뒤라 `sse` 도달 0 — 투영 코드는 무변경, 도달 0을 IT로 잠근다 | AC1 IT 두 개 |
| E3 카탈로그 | `rg -n "item\('user'\|addServers\|unsupported" app/src/main/app/managed-mcp.ts app/src/main/adapters/claude/configured-resources.ts app/src/main/adapters/claude/native-resources.ts` | Orca `sse` → `canToggle:false`·`selected:false`·`enabled:false`·`status:'disabled'`·`unsupported:'sse'` · Claude 설정 `type:'sse'`(전역·플러그인 선언) → `canToggle:false`·`enabled:false`·`unsupported:'sse'` · live `config.type==='sse'` → 같음 · 그 밖 → 기존 | 행 셋 각각 + 대조 `http` |
| E4 Claude 입력 경계 | `rg -n "applyClaudeInputResources\|toggleMcpServer" app/src/main/adapters/claude` | 상태 행 `config.type==='sse'`이고 `source !== 'sdk'` → OFF 대상(이미 `disabled`면 호출 0) · 그 밖 → 기존 targets | fake Query: `sse` connected → `toggleMcpServer(name,false)` 1회 후 전송 · `sse` disabled → 0회 · `http` connected → 0회 |
| E5 renderer | `rg -n "readOnlyReason\|controlReason\|type === 'sse'" app/src/renderer/src/features/skills` | 카드: `unsupported` → 이름 옆 `SSE 미지원` · 상세 사유: `unsupported` > `controlReason` > read-only · 붙여넣기 `type:'sse'` → 오류·`onAdd` 0 | 렌더 입력 셋 + 붙여넣기 `sse`·`http`·`url`만 |
| E6 편집 보존 | `rg -n "updateNow" app/src/main/features/extensions/common/mcp/store.ts` | 이전 항목이 `sse` → `type:'sse'` 유지(이름·설명·URL 변경 반영, 비밀 처리 기존) · 그 밖 → 기존 | `sse` 항목에 `transport:'http'` 포함 갱신 → 파일의 `type` |

**실패 의미 · 선언 경계.**
- OpenCode 하네스 소유 `remote` 서버는 판별하지 않는다(D-007) — SSE 서버라도 이 계약의 판정 대상이 아니다.
- Claude가 SDK 상태에 `config`를 싣지 않는 행(구버전 CLI — SDK 주석 “Absent on CLIs that predate the field”)은 파일 판별(E3)만 남는다. 고정 SDK 0.3.296에서 실제 행에 `config`가 있는지는 AC5 실제 CLI로 확인한다.
- `mcp.json`을 손으로 고쳐 `type`을 지운 URL 항목은 스키마상 `http`다 — SSE가 아니다.

## 11. 구현 설계

| 파일 | 역할 |
|---|---|
| `app/src/main/adapters/common/mcp-config.ts` | `isSseMcp(server: OoMcpServer): boolean` export |
| `app/src/main/features/extensions/common/mcp/store.ts` | E1·E6 |
| `app/src/shared/native-resources.ts` · `app/src/shared/protocol.ts`(`McpServer`) | `unsupported?: 'sse'` |
| `app/src/main/app/managed-mcp.ts` | 카탈로그 항목 E3 |
| `app/src/main/adapters/claude/configured-resources.ts` · `native-resources.ts` · `input-resources.ts` | E3·E4 |
| `app/src/renderer/.../customize/CustomizeList.tsx` · `ExtensionChoice.tsx` · `CustomMcpModal.tsx` | E5 · i18n `ko`·`en` 키 `chat.nativeResources.sseUnsupported` = `SSE 미지원`, `skills.customMcp.sseUnsupported` |
| `app/src/main/app/managed-mcp.cli.integration.test.ts` | AC7 — `user:sse` 입력은 두고 기대를 바꾼다 |
| `app/src/main/app/claude-input.cli.integration.test.ts` | AC5 — 로컬 SSE fixture 행 |
| `docs/IPC_CONTRACT.md` | AC8 |

### 테스트 가능성

- E4는 `applyClaudeInputResources`가 받는 `Pick<Query,'mcpServerStatus'|'toggleMcpServer'>` fake로 잠근다 — 실제 CLI는 AC5 하나.
- `CustomMcpModal.parseInput`은 모듈 밖에서 부를 수 없다 — export하거나 렌더 테스트로 붙여넣기·클릭을 재생한다(구현자 선택, 좌표는 구현 보고).

## READY self-review

- **READY 아님** — D-006 OPEN. D-006이 “허용”이면 E4가 그대로이고, “불허”면 Claude 하네스 소유 SSE는 실제로 끌 수단이 없어 D-004와 충돌한다(표시만 회색 OFF가 되면 0333 AC7 “실제 상태 표시”와 어긋난다) — 사용자 결정이 필요하다.
- 사용자 원문 인용: §2 · 해석 1건(“표시만”) 명시.
- 수치: 정의 소비자 6줄 · SSE 문자열 production 파일 2 — 이번 턴 `rg` 실측.
- `ACTIVE 결정 ↔ AC 대조`: 충돌 0(갱신 메모).

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 pair / 계약·gate | 대응 방향 | 발견 분류 | disposition | 상태 |
|---|---|---|---|---|---|---|

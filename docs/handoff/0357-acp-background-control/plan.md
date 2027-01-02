# Plan — 0357-acp-background-control

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정은 [0351 design.md](../0351-acp-content-updates/design.md)(S-05 · S-12 · §4 포트 표)가 갖고, 이 handoff 는 [0356 plan](../0356-acp-background-updates/plan.md) D-003 이 나눈 "백그라운드 제어"다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0357-acp-background-control` |
| 작성자 | Claude Code |
| 일자 | 2026-12-15 |
| 매핑 | 재설계 시리즈 — 보드 `## 새 handoff 후보` "백그라운드 제어" 행 승격(선행 0356 PASS `38b531451`) |
| 상태 | **READY** — 시제품(설계 턴 트리)·보호 시험 6 + 앞 handoff 보호 시험 정정 3(S-12)·`gate.json` |
| 기준 커밋 | `38b531451` — 부록 A diff 는 이 트리에 적용한다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 처리기(`SessionRuntime`)의 작업 중지·백그라운드로 보내기가 아직 어댑터 전용 함수(`live.stopTask`·`live.backgroundTask`)를 바로 부른다 — 에이전트 포트(ACP)를 거치지 않는 마지막 작업 제어다. 0356 은 백그라운드 작업을 ACP 터미널·하위 세션·합성 도구 호출로 알렸지만 중지는 이 handoff 로 미뤘다(0356 D-003).
- 완료 후 달라지는 것: 세 곳(백그라운드 패널 중지 · 하위 에이전트 카드 중지 · 턴 중단 정리)의 중지가 ACP 요청(`terminal/cancel` · `tool_call/cancel` · 하위 세션 `session/cancel`)으로, 백그라운드로 보내기가 Orcinus orca 확장 요청(`_com.orcinus-orca/tool_call/background`)으로 간다. Claude 채널은 멈출 수 있는 대상에 cancel 능력을 알린다. 화면의 중지·전환 결과는 지금과 같다.
- 성공 한 문장: 포트 어댑터에서 처리기가 어댑터 함수 없이 ACP 요청만으로 백그라운드 작업을 멈추고 보내며, 실제 CLI 의 백그라운드 셸이 그 요청으로 멈춘다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "356 핸드오프 구현 후 pass 판정 받았다. 다음 핸드오프 작업을 시작하라" | 라이브 세션 2026-12-15 |
| 사용자 결정 | 중지 범위: "세 곳 모두" — 패널 중지 · 하위 에이전트 카드 중지 · 턴 중단 정리 / "비표준 기능들은 확장규칙으로 지원하도록" — ACP v2 에 없는 요청(백그라운드로 보내기)은 Orcinus orca 확장 요청 | 라이브 세션 2026-12-15(AskUserQuestion · 대화) |
| 시리즈 결정 | S-05 ACP 원값에 없는 하네스 고유 사실은 Orcinus orca 확장(`agent/adapters/common/acp-extensions.ts`) · S-12 앞 보호 시험 겹침은 원본·사본 함께 · §4 포트 표(agent = `prompt` · `cancel` · `setConfigOption`) | [design](../0351-acp-content-updates/design.md) |
| 앞 handoff 결정 | 0356 D-003 — 중지는 다음 handoff "백그라운드 제어", 터미널은 cancel 능력을 알리지 않는다(이 handoff 가 대체, D-004) | [0356 plan](../0356-acp-background-updates/plan.md) |
| 사용자 규칙 | "Orcinus orca의 현재 구현보다 Acp v2 를 충실히" · "두 번 일하지 말것" · "테스트는 이전 결과를 참고하여 작성하라" | design §2 · 라이브 세션 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 세 곳 모두 ACP 로 — 패널 중지·전환 · 하위 에이전트 카드 중지·전환 · 턴 중단 정리가 모두 처리기의 `stopTask`·`backgroundTask` 를 부르므로 처리기 안쪽만 바꾼다 | 네 호출 자리의 `live`·`runtime` 이 모두 `SessionRuntime` 이다(§8) | 사용자 2026-12-15 | ACTIVE | — |
| D-002 | ACP v2 에 없는 기능은 Orcinus orca 확장 규칙으로 — 메서드 이름 `_com.orcinus-orca/<대상>/<동작>` · 요청 모양은 ACP 요청과 같게(`params.sessionId` · `_meta`) · 모르는 확장 메서드는 -32601 · 타입은 `acp-extensions.ts`. 이번 확장: 백그라운드로 보내기 = `_com.orcinus-orca/tool_call/background` `{sessionId, toolCallId}` → `{backgrounded}` | ACP extensibility(`_` 접두 메서드 = 구현 고유) · JSON-RPC Method not found | 사용자 2026-12-15 | ACTIVE | design S-05(확장 갱신)를 요청으로 넓힌다 |
| D-003 | 중지 대상: 작업 id 로 터미널(id = 작업 id) → `terminal/cancel` · 합성 도구 호출(`task:<작업 id>`) → `tool_call/cancel` · 하위 세션(작업 `_meta` 의 taskId) → 그 하위 세션의 `session/cancel` 순으로 찾는다. 대상이 없거나 포트에 그 요청이 없으면 처리기가 거부한다(문구 `This task cannot be stopped` 고정 — 하위 에이전트 카드가 원문을 보인다). 응답은 받았다는 뜻이고 멈춤은 갱신(exitStatus · 끝 상태 · 하위 idle)으로 온다 | ACP: 응답은 멈춤이 아니다 · 화면의 확정 대기는 지금 길 그대로(§6) | ACP v2 · 설계 턴 | ACTIVE | — |
| D-004 | cancel 능력: 작업을 하나씩 멈출 수 있는 채널(Claude)만 터미널·합성 도구 호출·하위 세션을 알릴 때 `capabilities: {cancel: {}}` 를 싣고, 끝(exitStatus · 끝 상태 · 하위 idle)에서 `capabilities: null` 로 거둔다. 진행 갱신에는 싣지 않는다. 처리기는 알린 능력과 끝을 색인해 대상만 고른다. OpenCode 는 알리지 않는다 | ACP: client 는 능력을 알린 대상에만 보낸다(MUST NOT) · 끝에서 거둔다(SHOULD) · capabilities 는 nullable 패치. OpenCode 는 개별 중단을 지원하지 않는다(지금도 거부) | ACP v2 · 설계 턴 | ACTIVE | 0356 D-003 의 "터미널은 cancel 능력을 알리지 않는다"를 대체 |
| D-005 | 포트: `AcpAgentPort.cancelTerminal?` · `cancelToolCall?` · `extension?` — 없으면 그 어댑터는 그 요청을 받지 않는다. `cancel(notification)` 은 하위 세션 id 면 그 하위 세션만 멈추고, 멈출 수 없는 하위 세션이면 무시한다. 모르는·끝난·능력 없는 대상 -32602 | ACP: 능력 없는 하위 세션의 session/cancel 은 무시 · -32602 | ACP v2 | ACTIVE | design §4 포트 표에 셋을 더한다 |
| D-006 | Claude: `terminal/cancel`·`tool_call/cancel` → 그 작업의 SDK `stopTask(task_id)` · 하위 세션 `session/cancel` → 전경이면 먼저 SDK `backgroundTasks(띄운 도구 id)` 뒤 `stopTask` · 확장 background → SDK `backgroundTasks(toolCallId)`. 하위 작업은 목록에 들었거나 isBackgrounded 패치를 받았으면 백그라운드다 | 전경 작업은 루트 턴에서 먼저 떼어야 stopTask 가 작업 취소로 이어진다(`settle.ts:160-164`, 0143) — 지금 화면 쪽 길과 같은 순서 | 0143 · 설계 턴 실측(AT-01) | ACTIVE | — |
| D-007 | 지금 길 어댑터(포트 prompt 를 알리지 않는 어댑터 — 개발 모드 MockAdapter)는 어댑터 함수 그대로다 | 포트 prompt 를 쓰는 어댑터만 ACP 처리기 길(0353 `acpPrompt`) · 정리는 H5 | 0353 선례 | ACTIVE | — |
| D-008 | 확장 요청의 `sessionId` = 그 도구 호출의 갱신을 본 세션(하위 세션 안의 도구 호출이면 그 하위 세션), 모르면 채널 세션. 채널 갱신을 아직 받지 못했으면 보내지 않고 false | ACP 요청은 세션을 지정한다 · 세션 없는 요청을 만들지 않는다 | 설계 턴 | ACTIVE | — |

### 갱신 메모

- 첫 판(READY): D-001~D-008.
- 결과(사용자에게 보이는 차이): 없음 — 중지·전환 결과와 확정 대기는 같다. 거부 문구가 처리기 문구가 되는 것은 대상이 없는 경우(끝과 엇갈린 중지 등, §13)뿐이고, 중지 버튼은 Claude 화면에만 있다(§8).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 ↔ AC1·AC2 · D-002 ↔ AC2·AC3·AC6 · D-003 ↔ AC1·AC2 · D-004 ↔ AC1·AC3·AC4·AC5 · D-005 ↔ AC3·AC4·AC5 · D-006 ↔ AC1·AC3 · D-007 ↔ AC2 · D-008 ↔ AC2.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 처리기에 남은 어댑터 전용 작업 제어(중지·전환)를 ACP 로 옮긴다 | 기준 `session-runtime.ts:1492-1501` |
| 이미 되는가 | 아니다 — 포트에 cancel 요청이 없고 대응은 cancel 능력을 알리지 않는다 | 기준 `acp-port.ts` · 0356 D-003 |
| 더 작은 해법 | 패널 중지만 — 사용자가 세 곳 모두로 정했다(D-001). 세 곳이 같은 처리기 함수를 불러 크기가 같다 | §8 전수 |
| 기존 결정과 충돌 | 0356 D-003(터미널 cancel 능력 없음)을 대체한다(D-004) — 0356 IT-01 의 정확 비교가 능력 키를 만나 S-12 로 거른다. 0345·0355 의 `AcpMethod` 정확 핀도 S-12(§19-D) | 시제품 트리 전체 실행 |
| ACP 규칙과 어긋나는 곳 | 백그라운드로 보내기는 ACP v2 에 없다 — 확장 요청(D-002). 그 밖은 ACP 그대로 | ACP v2 tool-calls · subagents · cancellation(2026-12-15 읽음) |
| 화면 결과가 같은가 | 같다 — 패널이 중지 버튼을 보이는 작업(백그라운드 일 · ambient 제외 · 최신 목록에서 빠지지 않음)은 0356 이 알리는 목록 항목과 같아 모두 ACP 대상이 있다 | `canonicalBackground.ts:163` · `backgroundPresentation.ts:11-24` · 0356 D-006·D-007 |

## 5. 동작 / 사용자 흐름

1. 패널에서 백그라운드 셸 "중지" → 처리기 `stopTask(작업 id)` → `terminal/cancel` → Claude SDK `stopTask` → 셸이 멈춘다 → 터미널 `exitStatus`(능력 거둠) → 목록에서 빠짐. 패널은 지금처럼 공급자 이벤트로 "중지됨"을 그린다.
2. 하위 에이전트 카드 "중지"(전경) → 처리기 `backgroundTask(도구 id)`(확장 요청) → `stopTask(작업 id)` → 하위 세션 `session/cancel` → Claude: 백그라운드가 됐으면 `stopTask`, 아직이면 `backgroundTasks` 뒤 `stopTask`.
3. 턴 중단 정리(Esc) → 열린 하위 에이전트마다 2 와 같은 길(`stopLiveSubagent`).
4. "백그라운드로 보내기" → 처리기 `backgroundTask` → 확장 요청 → SDK `backgroundTasks` → true/false.

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 관측 결과 |
|---|---|---|
| 알린 터미널 중지 | `terminal/cancel` → SDK stopTask | 응답 `{}` · 그 뒤 `exitStatus` + `capabilities: null` → 목록에서 빠짐 |
| 합성 도구 호출 중지 | `tool_call/cancel` → SDK stopTask | 응답 `{}` · 끝 상태 + `capabilities: null` |
| 하위 세션 중지(전경 · 백그라운드) | 하위 `session/cancel` → (전경이면 backgroundTasks) → stopTask | 하위 idle + 부모 `subagent_update` `capabilities: null` |
| 끝났거나 모르거나 능력 없는 대상 중지 | 요청을 보내지 않는다 | 거부 `This task cannot be stopped` |
| OpenCode 작업 중지 | 능력 없음 → 거부 | 지금도 거부(화면에 중지 버튼 없음) |
| 백그라운드로 보내기 | 확장 요청 → SDK backgroundTasks | true/false — 지금과 같다 |
| 확장이 없는 어댑터(OpenCode) · 확장 거부 | false | 지금도 false |
| 채널 없음 · 채널 갱신 전 | 보내기 false · 중지 거부(`No live channel for task stop` 그대로) | 지금과 같다 |
| 지금 길 어댑터(MockAdapter) | 어댑터 함수 | 지금과 같다 |

### 파생 UX / 엣지케이스

- 화면(패널·카드)은 지금처럼 공급자 이벤트로 그린다 — 중지 확정 대기(`stop.state`)·watchdog 그대로.
- 거부 문구는 하위 에이전트 카드가 원문으로 보인다(`chatStore.ts:1704-1708` → `LegacySubAgentTile.tsx:50-53`) — 그래서 문구를 고정한다(D-003).

## 6. 범위 / 비범위

- 범위: v2 값(`terminal/cancel`·`tool_call/cancel`) · 포트(cancel 요청 둘 · 확장 요청 · 하위 세션 cancel) · 대응의 cancel 능력·멈출 대상 · 처리기 상태의 대상 색인 · 처리기 `stopTask`·`backgroundTask` · Claude 포트 구현 · ADR-025 · 현재 상태 문서.
- 비범위: 화면·데이터 호스트(H5) · OpenCode 개별 중단(하네스 미지원) · 터미널 출력(0356 D-002) · 지금 길 어댑터 정리(H5) · 중지 확정을 ACP 갱신으로 보기(화면 쪽 길, H5).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 지금 길 어댑터(MockAdapter) | 아니오 — 개발 모드 전용 | H5 |
| 중지 확정을 ACP 갱신(exitStatus · 끝 상태)으로 | 아니오 — 화면이 공급자 이벤트를 읽는 동안은 지금 길이 정본 | H5 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 번들 CLI · 가짜 끝점 · 처리기(Claude) When `run_in_background` Bash 가 돌고 처리기가 `stopTask(터미널 id)` Then 그 터미널이 cancel 능력을 알렸고 · 셸이 실제로 멈춰 그 터미널의 `exitStatus` 뒤 빈 목록 · 다시 `stopTask` 는 거부 | `tests/claude-acp-cancel.cli.integration.test.ts` → `app/scripts/e2e/claude-acp-cancel.cli.integration.test.ts` | `SessionRuntime.stopTask → acpState.cancelTarget → acp.cancelTerminal → ClaudeAdapter → acpContent.cancellable → SDK stopTask` |
| SD-01 | ST-01 / AC2 | 처리기: 터미널·합성 도구 호출·하위 세션 대상 → 세 요청(그 대상을 본 세션) · 능력 없음·끝남·모름 → 거부 문구 고정, 포트 요청·어댑터 함수 안 부름 / 보내기: 채널 없음 → false · 갱신 전 → 보내지 않고 false · 확장 요청(도구 호출 세션) → true · `backgrounded: false` → false · 거부 → false · 확장 없음 → false / 지금 길 → 어댑터 함수 | `tests/session-runtime.acp-cancel.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-cancel.test.ts` | `SessionRuntime.stopTask·backgroundTask → AcpSessionState.cancelTarget·toolCallSession → AcpAgentPort` |
| AR-01 | IT-01 / AC3 | Claude 채널(흉내 SDK): 터미널 — 알림에 `{cancel:{}}` · `terminal/cancel` = SDK stopTask · 모름 -32602 · 끝 → `null` · 끝난 터미널 -32602 / 합성 도구 호출 — 알림 · `tool_call/cancel` = SDK stopTask · 하네스 도구 호출 id -32602 · 끝 상태 → `[{cancel:{}}, null]` · -32602 / 하위 세션 — 도는 동안 능력 한 번(`[{cancel:{}}]`) · 모르는 하위 세션 무시 · 전경 → backgroundTasks 뒤 stopTask · 백그라운드 → stopTask · 끝 → `[{cancel:{}}, null]` · 끝난 하위 무시 / 확장 → SDK backgroundTasks · 모르는 확장 -32601 | `tests/claude-acp-cancel.test.ts` → `app/src/agent/adapters/claude/adapter.acp-cancel.test.ts` | `ClaudeAdapter.openChannel → createAcpContent(cancel) → live.acp.{cancelTerminal, cancelToolCall, cancel, extension}` |
| AR-02 | IT-02 / AC4 | OpenCode 채널: 백그라운드 하위 세션 알림에 `capabilities` 없음 · 포트에 `cancelTerminal`·`cancelToolCall`·`extension` 없음 | `tests/opencode-acp-cancel.test.ts` → `app/src/agent/adapters/opencode/v1/channel.acp-cancel.test.ts` | `openCodeChannel → createAcpContent(기본)` |
| AR-03 | IT-03 / AC5 | `v2.ts`: `AcpMethod` 정확 목록에 `terminal/cancel`·`tool_call/cancel` · 요청 필수 필드(`sessionId` · `terminalId`/`toolCallId`) · 응답 = `_meta` 만 · cancel 능력 모양(터미널·도구 호출·하위 세션, `null` 거둠) · 없는 메서드(`terminal/kill`) 없음 | `tests/acp-cancel.contract.test.ts` → `app/src/shared/acp/cancel.contract.test.ts` | 컴파일러 |
| R-02 | AT-02 / AC6 | ADR-025 가 결정·포기·invariant 절, 세 경로(`session-runtime.ts` · `acp-session-state.ts` · `acp-extensions.ts`), 이름 다섯(`terminal/cancel`·`tool_call/cancel`·`session/cancel`·`capabilities.cancel`·`_com.orcinus-orca/tool_call/background`), ADR-015·017·024·0351 design·이 plan 링크 · ADR 목록 · docs 라우팅 · `provider-runtime.md`(ADR-025 · `terminal/cancel` · 확장 이름) | `tests/acp-control-adr.test.ts` → `app/scripts/policy/acp-control-adr.test.ts` | 문서 |
| (0347~0356 R) | AT / AC7 | REGRESSION — 실제 CLI 시험(0347 Claude 포트 · 0348 OpenCode 포트 · 0351 Claude 내용 · 0356 백그라운드)이 그대로다 | 앞 handoff 사본 | 0347~0356 경로 |
| (0343~0356 문서 R) | AT / AC8 | REGRESSION — 이 handoff 가 고치는 문서를 읽는 앞 handoff 문서 보호 시험이 그대로다(§19-E) | 앞 handoff 사본 열둘 · 정책 하나 | 문서 |

### AC 검증 주의사항

- AT-01 의 멈춤 확인은 응답이 아니라 갱신(그 터미널의 `exitStatus` → 빈 목록)이다 — ACP: 빈 응답은 받았다는 뜻이다.
- ST-01 의 거부 문구는 고정 값이다(D-003) — 화면이 원문을 보인다.
- IT-01 은 하네스 흉내라 SDK `stopTask`·`backgroundTasks` 호출 인자로 본다. 실제로 멈추는지는 AT-01 이 본다.

## 7-A. V / Trace Matrix

Delta V — 기준 0356(`38b531451`) + 증분.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 · D-001·D-003·D-006 | NEW | — |
| R-02 | R | §7 AC6 · ADR-025 | NEW | — |
| SD-01 | SD | §5 · D-001·D-003·D-007·D-008 | CHANGED | 처리기 작업 제어(어댑터 함수) |
| AR-01 | AR | §10 표 V · D-004~D-006 | CHANGED | 0356 Claude 내용 대응 · 0347 Claude 포트 |
| AR-02 | AR | D-004·D-005 | INHERITED(회귀 잠금) | 0348 OpenCode 포트 — 바꾸지 않고, 공용 대응·포트가 바뀌어도 지원하지 않음이 그대로임을 잠근다 |
| AR-03 | AR | D-003·D-005 | CHANGED | 0345 v2 값 |
| MD-01 | MD | 표 U1 · D-003·D-004·D-008 | CHANGED | 0350 `acp-session-state.ts` |
| MD-02 | MD | 표 U2 · D-004·D-006 | CHANGED | 0356 `acp-content.ts` |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 처리기 → 포트 → Claude → SDK | `tests/claude-acp-cancel.cli.integration.test.ts` | — | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 문서 | `tests/acp-control-adr.test.ts` | — | T2 |
| VP-03 | (0347~0356 R) ↔ AT | REGRESSION | 실제 CLI | 0347·0348·0351·0356 CLI 사본 넷 | — | T2 |
| VP-07 | (0343~0356 문서 R) ↔ AT | REGRESSION | 문서 | §19-E | — | T2 |
| VP-04 | SD-01 ↔ ST-01 · (0350·0356 SD · 화면 쪽 중지·전환) | REQUIRED · REGRESSION | 처리기 · 화면 쪽 길 | ST-01 · `session-runtime.acp-state` · `session-runtime.port-state` · `acp-session-state.background` · `stop-subagent` · `background-controller` | C5·C6 · M1 | T1 |
| VP-05 | AR-03 ↔ IT-03 · (0345·0355 값) | REQUIRED · REGRESSION | 공용 값 | IT-03 · `v2.contract` · `elicitation.contract` | — | T1 |
| VP-06 | AR-01·AR-02 ↔ IT-01·IT-02 · (0351·0356 AR) | REQUIRED · REGRESSION | 두 채널 · 대응 | IT-01 · IT-02 · 0356 `adapter.acp-background`·`channel.acp-background` · 0351 `acp-content.recorded` | C7~C11 · M2 | T1 |
| VP-08 | MD-01·MD-02 ↔ UT · (0356 MD) | REQUIRED · REGRESSION | 처리기 상태 · 대응 | `acp-session-state.cancel.test.ts`(신규) · `acp-content.cancel.test.ts`(신규) · 0356 `acp-content.background.test.ts` | C1~C4 · C7~C9 · M3 | T1 |

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 네 호출 자리가 모두 처리기 함수를 부른다 — 패널 중지·전환(`background-controller.ts:131·179`, runtime = `supervisor.peekRuntime` 의 처리기 `chat-turn/background.ts:18-25`) · 하위 에이전트 카드 중지(`stop-subagent.ts:54-55`) · 턴 중단 정리(`settle.ts:174-177` ← `turn-coordinator.ts:629`) · 카드 전환(`chat-turn/index.ts:206`). `live` 는 `GovernedLiveTurn` = 처리기(`ports.ts:42-48` · `turn-coordinator.ts:416`) | §8 전수 |
| 처리기 기준: `stopTask` → `live.stopTask(taskId)` · `backgroundTask` → `live.backgroundTask(toolUseId) ?? false` | 기준 `session-runtime.ts:1492-1501` |
| 어댑터 함수: Claude `stopTask` = SDK `stopTask(taskId)` · `backgroundTask` = SDK `backgroundTasks(toolUseId)`(기준 `claude/adapter.ts:1386-1388`) · OpenCode `stopTask` 거부("OpenCode 개별 하위 작업 중단은 지원하지 않습니다.") · `backgroundTask` false(`opencode/v1/channel.ts:1031-1034`) | 코드 |
| 전경 하위 작업은 먼저 백그라운드로 떼어야 stopTask 가 작업 취소로 이어진다 — 화면 쪽 길은 전경이면 `backgroundTask` 뒤 `stopTask` | `settle.ts:160-178` · `stop-subagent.ts:47-56` |
| 중지 버튼: 패널은 백그라운드 일만 보이고(ambient 제외 `canonicalBackground.ts:157-179`) 최신 목록에서 빠지지 않은 작업에만 버튼(`backgroundPresentation.ts:11-24`) — 0356 이 알리는 목록 항목(터미널·하위 세션·합성 도구 호출)과 같다. 버튼은 Claude 화면에만 있다(`harnesses/claude/rightpanel/`) | 코드 |
| 거부 원문이 화면에 간다 — 카드 `TASK_STOP_FAILED.detail`(`chatStore.ts:1704-1708` → `LegacySubAgentTile.tsx:50-53`) · 패널 `setError(String(err))`(`CanonicalBackgroundContent.tsx:213-221`) · 끝난 작업은 끝 상태가 중지 상태보다 앞(`:250-255`) | 코드 |
| 한 하네스 신호 묶음의 ACP 갱신은 그 묶음을 내기 전에 처리기에 닿는다 — 대상 색인이 화면 쪽 길보다 먼저다 | 기준 `claude/adapter.ts:1234-1240`(`lifecycle.apply` 뒤 `yield`) |
| ACP v2: `terminal/cancel`·`tool_call/cancel` — client 는 지금 `capabilities.cancel` 을 알린 대상에만(MUST NOT) · 모르는·끝난·능력 없는 대상 -32602 · 빈 응답 = 받음(멈춤 아님) · 멈춤은 `exitStatus` / 끝 상태(보통 cancelled) · 끝에서 능력을 거둔다(SHOULD) · `capabilities` 는 nullable 패치(null 거둠, 객체 바꿔 끼움). 하위 세션: 능력이 있으면 하위 id 의 `session/cancel` — 그 하위의 전경 일만 · 능력 없으면 무시. housekeeping 은 목록에 넣지 않는다(SHOULD NOT) · 확장 메서드는 `_` 접두 | protocol/v2/tool-calls · subagents · cancellation · prompt-lifecycle(2026-12-15 읽음) |
| SDK 0.3.337: `stopTask(taskId)`(`sdk.d.ts:3671`) · `background_tasks_changed` = 활동하는 백그라운드 작업 전체 · ambient = 활동 아님(`:4148-4176`) · `is_backgrounded` 는 local_agent·local_bash 에만(`:7105-7107`) | SDK 타입 |
| 설계 턴 실측(AT-01 시제품): 처리기 `stopTask(터미널 id)` → `terminal/cancel` → SDK stopTask → 셸 `exitStatus` → 빈 목록 · 다시 중지 거부 | probe VP-01 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---|---|
| 작업 제어 호출(생산) | `git grep -n "\.stopTask(\|\.backgroundTask(" 38b531451 -- app/src ':!*.test.*'` | 15 — 처리기 2(`session-runtime.ts:1495·1500`) · 화면 쪽 길 9(`background-controller` 2 · `chat-turn/background` 2 · `chat-turn/index` 1 · `settle` 2 · `stop-subagent` 2) · 어댑터 2(`claude/adapter.ts:1386` · `claude/sdk.ts:64`) · 창 2(`LegacySubAgentTile.tsx` — IPC) | 화면 쪽 길 9 는 모두 처리기를 부른다 → 처리기 2 자리만 바꾼다(D-001) |
| `AcpMethod` 정확 핀 | `grep -rln "same<Acp.AcpMethod" docs/handoff/*/tests/` | 2 — 0345 `acp-v2-contract` · 0355 `acp-requests.contract` | S-12(§19-D) |
| 능력 키를 정확 비교에서 만나는 앞 보호 시험 | 시제품 트리 `vitest run src/agent src/shared` + CLI 사본 | 0356 IT-01 1 | S-12(§19-D) |
| §10 자리 census | `site_census.mjs`(§19-B) | §19-B | — |

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

```text
AS-IS  화면 쪽 길(패널 · 카드 · 턴 정리) → SessionRuntime.stopTask/backgroundTask → live.stopTask/backgroundTask(어댑터 함수) → SDK
TO-BE  같은 처리기 함수 → (포트 어댑터)
         stopTask: acpState.cancelTarget(작업 id) → acp.cancelTerminal | acp.cancelToolCall | acp.cancel(하위) — 없으면 거부
         backgroundTask: acp.extension(_com.orcinus-orca/tool_call/background, 그 도구 호출의 세션) — 없거나 거부면 false
       → Claude 포트 → acpContent.cancellable → SDK stopTask · backgroundTasks
       대응(cancel 지원 채널): 터미널 · 합성 도구 호출 · 하위 세션 알림에 capabilities.cancel → 끝에서 null → 처리기 상태가 색인
       지금 길 어댑터(MockAdapter): 어댑터 함수 그대로
```

| 비교 축 | AS-IS | TO-BE | V 연결 |
|---|---|---|---|
| 중지 | 어댑터 함수 | ACP 요청 셋 | SD-01 · AR-01 |
| 백그라운드로 보내기 | 어댑터 함수 | Orcinus orca 확장 요청 | SD-01 · AR-01 |
| 멈출 수 있는가 | 하네스가 판정 | 알린 cancel 능력 | MD-01 · MD-02 |

## 10. 계약 / 타입 / 강제 지점

### 표 V — 요청과 응답(D-003·D-005·D-006 · 시제품 = 부록 A)

| 동작 | 처리기 → 포트 | Claude | 응답 · 오류 | 멈춤 확인(갱신) |
|---|---|---|---|---|
| 터미널 중지 | `cancelTerminal({sessionId: 그 터미널을 본 세션, terminalId})` | SDK `stopTask(terminalId)` | `{}` · 모름/끝남/능력 없음 -32602 | `terminal_update` `exitStatus` + `capabilities: null` |
| 합성 도구 호출 중지 | `cancelToolCall({sessionId, toolCallId: 'task:<id>'})` | SDK `stopTask(id)` | 같음 | `tool_call_update` 끝 상태 + `capabilities: null` |
| 하위 세션 중지 | `cancel({sessionId: 하위})` | 전경이면 `backgroundTasks(띄운 도구 id)` 뒤 `stopTask(작업)` · 모름/끝남 무시 | 없음(알림) | 하위 idle + 부모 `subagent_update` `capabilities: null` |
| 백그라운드로 보내기 | `extension({method: '_com.orcinus-orca/tool_call/background', params: {sessionId: 도구 호출의 세션, toolCallId}})` | SDK `backgroundTasks(toolCallId)` | `{backgrounded}` · 모르는 확장 -32601 | (화면은 지금 길) |

| V node / pair | 계약 | SSOT | 자리(시제품 좌표) | 핵심 | 규칙 칸 ↔ UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-08·04 | 대상 색인(능력 · 끝) · 대상 고르기 | `features/sessions/acp-session-state.ts` | `:70-71·79-85·89-94·99-111` | C1~C4 · M3 | 표 U1 |
| SD-01 / VP-04 | 처리기 중지 · 보내기 | `features/sessions/session-runtime.ts` | `:1499-1510·1519-1529` | C5·C6 · M1 | ST-01 |
| MD-02 / VP-08·06 | 능력 알림·거둠 · 멈출 대상 | `adapters/common/acp-content.ts` | `:136-137·246-262·488-498` | C7~C9 · M2 | 표 U2 |
| AR-01 / VP-06 | Claude 포트 | `adapters/claude/adapter.ts` | `:1386-1391·1399-1418` | C10·C11 | IT-01 |
| AR-03 / VP-05 | 값 · 메서드 · 확장 · 포트 | `shared/acp/v2.ts` · `acp-extensions.ts` · `acp-port.ts` | 타입 | 비핵심 — 컴파일러가 잰다(IT-03) | — |
| SD-01 / VP-04 | 채널 세션 · 도구 호출 세션 | `acp-session-state.ts` `toolCallSession` · `channelSession` | `:112-114·146-147` | 비핵심 — 값을 나르기만 하고 Claude 는 확장 요청의 세션을 쓰지 않는다. ST-01 이 채널 세션 값을 본다 | — |
| AR-01 / VP-06 | 대응 선택(`cancel: true`) | `claude/adapter.ts` `createAcpContent(undefined, { cancel: true })` | `:650` | 비핵심 — 배선. IT-01·IT-02 가 양쪽을 본다 | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

**표 U1 — `features/sessions/acp-session-state.cancel.test.ts`(신규)**: ① 터미널: 능력 알림 → 대상(본 세션) · `capabilities: null` → 아님 · `exitStatus` → 아님 · 능력 없이 알린 터미널 → 아님 ② 도구 호출: 능력 + in_progress → 대상 · completed·failed·cancelled 각각 → 아님 · 능력 없는 도구 호출 → 아님 ③ 하위 세션: 능력 + 작업 `_meta` taskId → 대상 · running 갱신 → 그대로 · idle → 아님 · 다른 작업의 하위 세션만 있음 → 아님 · 능력 없는 하위 세션 → 아님 ④ 세션: 하위 세션 안에서 알린 터미널·도구 호출 → 그 하위 세션 id · `toolCallSession` = 본 세션, 모르면 채널 세션, 갱신 전 undefined ⑤ `reset` → 모두 비움.

**표 U2 — `adapters/common/acp-content.cancel.test.ts`(신규)**: ① cancel 없는 대응: 알림·끝(터미널 exitStatus · 합성 도구 호출 끝 · 하위 idle) 어디에도 `capabilities` 키 없음 · `cancellable` 모두 undefined ② cancel 대응: 터미널 알림 `{cancel:{}}` · exitStatus 와 함께 `null` · 합성 도구 호출 알림 · 끝 상태와 함께 `null` · 하위 세션 소개 `{cancel:{}}` · 진행 갱신은 키 없음 · idle 끝에 `null` ③ `cancellable`: 알린 터미널 → `{taskId}` · 끝난·모르는 터미널 → 없음 · 합성 도구 호출 → `{taskId}` · 끝난 합성 도구 호출 · 하네스 도구 호출 id → 없음 · 하위 세션 전경 → `{taskId, foreground: 띄운 도구 id}` · 목록(스냅숏)에 든 하위 작업 → `{taskId}` · 스냅숏 뒤 isBackgrounded 패치만 받은 하위 작업 → `{taskId}` · 모르는·끝난 하위 세션 → 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 |
|---|---|---|
| `src/shared/acp/v2.ts` | 변경 | `AcpMethod` + `'terminal/cancel' \| 'tool_call/cancel'` · 요청·응답 타입 넷(부록 A) |
| `adapters/common/acp-extensions.ts` | 변경 | `OO_BACKGROUND_TOOL_CALL` · `OoAcpExtensionRequest` · `OoAcpExtensionResponse`(D-002) |
| `adapters/common/acp-port.ts` | 변경 | `AcpAgentPort.cancelTerminal?` · `cancelToolCall?` · `extension?` · `ACP_METHOD_NOT_FOUND` · `cancel` 문서(하위 세션) |
| `adapters/common/acp-content.ts` | 변경 | `createAcpContent(newId, { cancel })` · 능력 알림·거둠 · `cancellable`(부록 A) |
| `features/sessions/acp-session-state.ts` | 변경 | 대상 색인 · `cancelTarget` · `toolCallSession` · `reset` 이 비움(부록 A) |
| `features/sessions/session-runtime.ts` | 변경 | `stopTask` · `backgroundTask`(부록 A) |
| `adapters/claude/adapter.ts` | 변경 | `createAcpContent(undefined, { cancel: true })` · 포트 `cancel`(하위 세션) · `cancelTerminal` · `cancelToolCall` · `extension`(부록 A) |
| `app/scripts/ui-thread-rules.mjs` | 변경 | 보호 시험 사본 등록 — `ALLOWED.n.policy` 에 `scripts/policy/acp-control-adr.test.ts`, `ALLOWED.n.e2e` 에 `scripts/e2e/claude-acp-cancel.cli.integration.test.ts`(0356 선례) |
| ADR-025 · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` | 신규·변경 | AT-02 — 문장은 구현자가 쓴다 |

### 표 R — 이 handoff 가 바꾸는 기존 시험(구현자)

없음 — 시제품 트리 `vitest run src/agent src/shared src/node scripts/policy` 609 파일 중 실패 2 = 이 PC 의 SQLite 기준선(`native-cursor.test.ts` · `file-database.test.ts`, 기준 트리와 같다). 앞 보호 시험의 겹침은 S-12 로 이 커밋이 고친다(§19-D).

### 부록 — 목록 A diff(기준 `38b531451`)

§19 뒤 부록 A(생산 코드) · 부록 B(설계 턴 탐침 UT — 표 U1·U2 의 출발점, 구현자가 다시 쓴다).

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

| 항목 | 내용 |
|---|---|
| producer → consumer | 화면 쪽 길 → 처리기 → 포트 → Claude 채널 → SDK · Claude 대응 → 처리기 상태(능력 색인) |
| 수명 | 색인은 처리기 상태와 같다 — 채널이 내려가면 `reset` 이 비운다(새 채널의 작업만 멈춘다) |
| 성능 | 중지 한 번에 색인 조회 하나(하위 세션은 알린 하위 세션 수만큼 훑음) · 대응의 합성 도구 호출 찾기는 세운 수만큼 |
| 기존 결정 | 0356 D-003 의 "터미널 cancel 능력 없음"만 대체(D-004) · 0356 목록·알림 차례 그대로 · 0143 화면 쪽 길·확정 대기 그대로 |
| 리스크 | 하위 세션 중지는 알림이라 실패를 돌려받지 못한다 — 화면은 지금처럼 확정 대기(watchdog)로 본다 |

## 13. 선언 경계

| 형태 | 처리 | 근거 |
|---|---|---|
| 끝과 엇갈린 중지(누른 뒤 끝남) | 거부 | ACP: 끝난 대상 -32602 · 패널은 끝 상태가 중지 상태보다 앞(`CanonicalBackgroundContent.tsx:250-255`) |
| 알리기 전 작업(하네스 스냅숏만 온 에이전트 작업 — 띄운 도구를 모름) | 거부 | ACP: 알리지 않은 대상은 멈출 수 없다 · 0356 D-007(띄운 도구를 알 때까지 알리지 않음) |
| OpenCode 개별 중단 | 하지 않는다(능력 없음 → 거부) | 하네스 미지원 — 지금도 거부 |
| 하위 세션 중지의 실패 | 돌려받지 않는다 | ACP `session/cancel` 은 알림 |
| ambient 작업 | 알리지 않는다(멈출 대상 없음) | 0356 D-006 · 화면이 보이지 않는다(`canonicalBackground.ts:163`) · ACP: housekeeping 은 목록에 넣지 않는다 |
| 중지 확정을 ACP 갱신으로 | 하지 않는다 | H5 — 화면은 지금 길 |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

> 판정 값은 `gate.mjs`가 낸다. 게이트는 사용자 PC에서 600초 안에 끝나야 한다. 전체 CI(`ci.yml`)는 이 예산 밖이다.

### 시간 분배

측정: 시제품 트리 `gate.mjs 0357 --label probe`(2026-12-15, 설계 턴 탐침 UT = 부록 B) — **294초 / 600초**, pair 8/8 통과, 변이 71/71 red.

| 작업 | pair 시험(실측) | 핵심 자리 × 항 변이 × oracle(실측) | 합 | 예산 |
|---|---|---|---|---|
| T1 — 공용 값 · 포트 · 대응 · 처리기 · 확장 · Claude 포트 | VP-08 2.4 · VP-05 6.0 · VP-06 4.0 · VP-04 4.3 | C1 2·5.1s · C2 5·12.9s · C3 3·7.7s · C4 10·28.3s · C5 11·28.0s · C6 5·12.9s · C7 17·53.8s · C8 4·13.6s · C9 5·16.9s · C10 3·13.0s · C11 3·11.4s · M1~M3 8.3s | 약 229s | 400s |
| T2 — 실제 CLI · 문서 회귀 | VP-01 6.5 · VP-02 2.3 · VP-03 28.7 · VP-07 5.9 | — | 약 43s | 200s |
| 전체 | 60s | 68 항 + 등록 3 · 약 212s | **294s(실측)** | **600s** |

- oracle 은 `--bail 1 --testTimeout 3000` — 변이 하나 약 2.5~4초. VP-01 은 CLI 기동·셸 멈춤 대기라 6~15초로 흔들린다(probe 1 14.6s).
- probe 1(시제품 첫 판, 83 변이) 생존 20 → 처리: ① 동치 꼴 8 은 시제품을 단순화해 없앴다 — C5 요청 유무 검사(`&& acp.cancelTerminal` · `&& acp.cancelToolCall`) → `?.` 호출과 "요청을 만들지 못하면 거부" · C6 확장 유무 검사 → `extension?.` · C7 `task:` 접두 자르기·`taskId !== undefined`·`known` → 세운 도구 호출 훑기 · C10 `&& target.toolUseId` → `foreground` 필드. ② 보호 시험 강화 6 — ST-01 거부 문구 고정 · 채널 없음 false · 갱신 전 false(안 보냄), IT-01 합성 도구 호출 끝(`[{cancel:{}}, null]` · -32602) · 하위 세션 능력 정확 목록 · 모르는 하위 세션 무시. ③ 표 U1·U2 입력 칸 7 — C4 `cancelTarget` 다른 작업·능력 없는 하위 세션(U1 ③) · C7 cancel 없는 대응·끝난 합성 도구 호출·스냅숏 백그라운드(U2 ①③) · C8 끝에서도 키 없음(U2 ①). 셋 다 probe 2 에서 red 다.

### gate.json

`base` = `38b531451`. 보호 시험 6 · pair 8 · 핵심 자리 11 · 등록 변이 3(M1 처리기 터미널↔도구 호출 갈래 · M2 대응 전경↔백그라운드 갈래 · M3 처리기 상태 idle↔running) · 작업 2(T1 400s · T2 200s). `gate.mjs 0357 --dry-run` 형식 오류 없음(시제품 트리 이번 라운드 변이 71). 핵심 자리 좌표와 등록 변이 원문은 시제품(부록 A) 기준이다 — 구현이 줄·문구를 옮기면 검증자가 좌표·원문만 맞춘다.

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'cancelTarget\|cancellable\|cancelTerminal\|cancelToolCall\|capabilities\|OO_BACKGROUND_TOOL_CALL\|toolCallSession\|channelSession\|childTask\|childDone\|backgrounded\|\.\.\.can\b\|\.\.\.cannot\|\bcannot\b\|const can\b\|target\.foreground\|taskId, foreground\|const foreground\|handle\.stopTask\|handle\.backgroundTasks\|live\.stopTask\|live\.backgroundTask\|known\.(cancel\|exited\|final\|done)\|child\.(cancel\|done\|taskId)' app/src/agent/adapters/common/acp-content.ts app/src/agent/features/sessions/acp-session-state.ts app/src/agent/features/sessions/session-runtime.ts app/src/agent/adapters/claude/adapter.ts app/src/agent/adapters/common/acp-extensions.ts app/src/agent/adapters/common/acp-port.ts` | 81줄 · 운반 후보 58 · 목록 65 · 제외 2 · 미분류 0 · 목록만 0(정상) |

- 목록(시제품 좌표): `acp-extensions.ts:48` · `acp-session-state.ts:56-61·62-97·99-114·128-135·146` · `acp-content.ts:136-140·170·196·216-218·230·235-241·246-262·281·488-498` · `session-runtime.ts:1496-1533` · `claude/adapter.ts:157·1383-1419`.
- 제외: `claude/adapter.ts:1426·1428`(LiveTurn 의 `stopTask`·`backgroundTask` — 포트 어댑터라 처리기가 부르지 않는다, D-007. LiveTurn 계약이 요구한다).

### 19-C. 보호 시험 실패 확인

- 기준 트리(`38b531451` 생산 파일·문서 + 새 시험 사본)에서: ST-01 3/4(지금 길 사례는 지금 코드도 같다) · IT-01 4/4 · IT-03 1/1 · AT-01 1/1(cancel 능력을 알린 터미널이 오지 않아 대기 시간 초과) · AT-02 3/3 red. IT-02 는 기준 트리에서도 통과한다 — OpenCode 가 지원하지 않음을 회귀로 잠그는 시험이다(AR-02 INHERITED).
- 시제품에서: 여섯 모두 통과(ST-01 4 · IT-01 4 · IT-02 1 · IT-03 1 · AT-01 1 · AT-02 3 — AT-02 는 시제품 문서로).

### 19-D. S-12 — 앞 handoff 보호 시험 정정(이 설계 커밋, 원본·사본 함께)

| 사본 | 바꾼 칸 | 기준 트리 · 시제품 |
|---|---|---|
| 0345 `src/shared/acp/v2.contract.test.ts` | `same<Exclude<AcpMethod, 'elicitation/create'>, 다섯>` → `same<Extract<AcpMethod, 다섯>, 다섯>` — 뒤 handoff 가 더한 메서드는 그 시험의 핀 | 통과 · 통과 |
| 0355 `src/shared/acp/elicitation.contract.test.ts` | `same<AcpMethod, 여섯>` → `same<Extract<AcpMethod, 여섯>, 여섯>` — 새 정확 핀은 0357 IT-03 | 통과 · 통과 |
| 0356 `claude/adapter.acp-background.test.ts` | 비교 거르개가 `_meta` 와 함께 `capabilities` 를 뺀다 — 능력은 0357 IT-01 이 본다 | 통과 · 통과 |

### 19-E. 문서 회귀(VP-07)

| 고치는 문서(§11) | 그 문서를 읽는 보호 시험(사본) |
|---|---|
| `docs/decisions/README.md` · `docs/INDEX.md` | 0343 `legacy-hook-contract` · 0345 `session-protocol-docs` · 0346 `session-publisher-adr` · 0347 `acp-agent-port-adr` · 0350 `acp-session-processor-adr` · 0351 `acp-content-adr` · 0352 `acp-config-adr` · 0353 `acp-prompt-adr` · 0354 `acp-insertion-adr` · 0355 `acp-user-requests-adr` · 0356 `acp-background-adr` |
| `docs/arch/backend/provider-runtime.md` | 0345 · 0347 · 0348 `opencode-acp-port-docs` · 0350~0356 |
| (제품 이름) | 정책 `product-identity` |

### 19-G. 그 밖의 gate

- 하위 가이드: `app/AGENTS.md` §better-sqlite3 ABI — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs`(보호 시험 사본 등록 둘 — 시제품 트리에서 등록 전 2건 위반 실측) · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · CI 는 GitHub Actions.
- 이 PC 환경 기준선: `native-cursor.test.ts`·`file-database.test.ts`·`managed-mcp.cli.integration.test.ts`(메일 캐시) — SQLite 네이티브 ABI, 기준 트리에서도 실패.
- 사람 실기: 없음.

## READY self-review

- Decision Ledger ↔ AC 충돌 0(§3 갱신 메모) · 모든 NEW·CHANGED 노드에 REQUIRED pair · 앞 노드·AR-02 REGRESSION pair(VP-03·VP-04·VP-05·VP-06·VP-07·VP-08).
- 보호 시험 6 원본 · 실패 확인(§19-C) · 시제품 통과 · 앞 시험 정정 3 은 두 트리 통과(§19-D).
- `gate.json` dry-run(시제품 트리) 형식 오류 0 · 시간 분배 294초 ≤ 600초 · §10 census 미분류 0(§19-B).
- 설계 커밋은 구현 산출(생산 코드 · 새 사본 · 문서)을 담지 않는다.

## [구현자 기입] 구현 보고 (r1)

- **구현 보고**:
  - 공용 계약·포트·확장: `app/src/shared/acp/v2.ts`(`AcpMethod` 에 `terminal/cancel`·`tool_call/cancel` 및 요청·응답 타입 4종), `app/src/agent/adapters/common/acp-extensions.ts`(`OO_BACKGROUND_TOOL_CALL` · `OoAcpExtensionRequest` · `OoAcpExtensionResponse`), `app/src/agent/adapters/common/acp-port.ts`(`AcpAgentPort.cancelTerminal?` · `cancelToolCall?` · `extension?` · `ACP_METHOD_NOT_FOUND`).
  - 대응·처리기 상태·처리기·Claude 포트: `app/src/agent/adapters/common/acp-content.ts`(`createAcpContent` `cancel` 옵션·`capabilities: { cancel: {} }` / `null` · `cancellable`), `app/src/agent/features/sessions/acp-session-state.ts`(대상 색인·`cancelTarget`·`toolCallSession`·`reset`), `app/src/agent/features/sessions/session-runtime.ts`(포트 어댑터 `stopTask`·`backgroundTask` ACP 전환), `app/src/agent/adapters/claude/adapter.ts`(`{ cancel: true }` · 하위 세션 `cancel` · `cancelTerminal` · `cancelToolCall` · `extension`).
  - 보호 시험 복사 확인: 6종 모두 원본과 바이트 동일 복사(`cmp -s` 확인 · 게이트 `6/6 동일`), 스크립트 보호 시험 2종(`scripts/policy/acp-control-adr.test.ts` · `scripts/e2e/claude-acp-cancel.cli.integration.test.ts`)을 `app/scripts/ui-thread-rules.mjs` `ALLOWED.n` 에 등록.
  - 신규 UT: `app/src/agent/features/sessions/acp-session-state.cancel.test.ts`(표 U1 전 분기), `app/src/agent/adapters/common/acp-content.cancel.test.ts`(표 U2 전 분기). 두 파일 모두 순수 unit 풀(자식 프로세스·DB·시간 예산 상수 없음 · 호스트 설정 미참조, `check-test-budgets` 통과).
  - 문서(T2): `docs/decisions/025-acp-background-control.md` 신규 작성 및 `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` §21 갱신.
- **게이트 결과**: [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS**, 경과 **170s / 600s**(보호 시험 6/6 동일 · pair 8/8 통과 · 변이 71/71 red · 찾은 것 0).
  - T1(`--task T1`, `r1-t1`): VP-08(UT 15) · VP-05(IT 5) · VP-06(IT 20) · VP-04(ST 41) 통과, 변이 71/71 red.
  - T2(전체 `r1` 포함): VP-01(실제 번들 Claude CLI 1) · VP-02(ADR 문서 3) · VP-03(0347~0356 CLI 8 passed, 4 skipped) · VP-07(문서 회귀 84) 통과.
  - 추가 확인: `npm run lint`(0 error · 20 기존 warning, `--fix` 무관 파일 복원), `npm run typecheck`(node·web·test 0 error), `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · `check-migrations-appendonly` · `check-compositor-rules` 모두 통과. 전체 `ci.yml` 은 push 뒤 GitHub Actions 가 실행한다.
- **설계 대비 차이**: 해당 없음 — Part I 계약과 부록 A 설계 그대로 구현했다.
- **Product/UX 파생 검토**: 거부 문구 `This task cannot be stopped` 는 기존 소비자(`LegacySubAgentTile.tsx` · `CanonicalBackgroundContent.tsx`)가 원문으로 표시한다(D-003). 모든 실패 경로(대상 없음·능력 없음·끝남·포트 미지원·채널 없음·채널 갱신 전·확장 거부)가 Part I 상태표에 대응하며, 화면의 중지 확정 대기(`stop.state` · watchdog)와 공급자 이벤트 경로는 그대로 유지되어 새 UX 공백은 없다.
- **발견**: 해당 없음 — PLAN_GAP · 범위 밖 결함 없음.

## [검증자 기입] 파생 이슈

- verify 1 = **PASS**([verify.md](verify.md) · [게이트](evidence/gate/verify1.md) 81 s/600 s · 변이 71/71 red). 막는 발견 0.
- D2(설계자 참고, 막지 않음): ST-01 `bare` 사례는 채널 갱신 없이 `backgroundTask` 를 불러 `toolCallSession` undefined 에서 끝난다 — "확장 없음 → false" 갈래에 닿지 않는다. 확장 없는 포트 어댑터(OpenCode)의 어댑터 함수도 false 라 지금은 관측 차이가 없다. 뒤 handoff 가 확장 없는 포트 어댑터를 더하면 그 사례에 채널 갱신을 먼저 넣는다.

## 부록 A — 목록 A diff(기준 `38b531451`, 시제품 생산 코드)

```diff
diff --git a/app/src/agent/adapters/claude/adapter.ts b/app/src/agent/adapters/claude/adapter.ts
index 775b52c03..0c6b54bc1 100644
--- a/app/src/agent/adapters/claude/adapter.ts
+++ b/app/src/agent/adapters/claude/adapter.ts
@@ -104,9 +104,13 @@ import type { EffortLevel } from '../../../shared/ipc'
 const EFFORT_LEVELS: readonly EffortLevel[] = ['low', 'medium', 'high', 'xhigh', 'max']
 import { createAcpLifecycle } from '../common/acp-lifecycle'
 import { acpUserRequester } from '../common/acp-requests'
+import { OO_BACKGROUND_TOOL_CALL } from '../common/acp-extensions'
 import {
   ACP_INTERNAL_ERROR,
+  ACP_INVALID_PARAMS,
+  ACP_METHOD_NOT_FOUND,
   ACP_REQUEST_CANCELLED,
+  AcpPortError,
   acpPromptUnsentError,
   withAcpContent,
   type AcpAgentPort
@@ -148,6 +152,10 @@ function sdkPackageVersion(): string {
   return sdkVersion
 }
 
+// 멈출 수 없는 터미널·도구 호출 — 모르는 · 끝난 · cancel 능력을 알리지 않은 대상(ACP -32602).
+const notCancellable = (): AcpPortError =>
+  new AcpPortError({ code: ACP_INVALID_PARAMS, message: 'Not cancellable' })
+
 // SDK 가 spawn 할 claude 실행 파일 경로(**앱 동봉 번들 단일 출처** — 호스트 설치본은 안 본다,
 // 0215 D-028). 부팅 1회 해석. undefined 면 옵션을 생략해 SDK 기본 해석에 위임(dev/비패키징 —
 // 같은 번들 파일에 도달한다). 근거·패키징 배경은 claude-executable.ts.
@@ -638,7 +646,8 @@ export class ClaudeAdapter implements SessionAdapter {
       return parent ? { sessionId: acpChildSession(parent), toolCallId } : undefined
     })
     const acpSignals = new ClaudeAcpSignals()
-    const acpContent = createAcpContent()
+    // Claude 는 작업을 하나씩 멈출 수 있다(SDK stopTask) — 터미널 · 합성 도구 호출 · 하위 세션에 cancel 능력을 알린다(ADR-025).
+    const acpContent = createAcpContent(undefined, { cancel: true })
     // 설정 옵션(ADR-020) — 모델·권한 모드·effort. 적용은 SDK 라이브 setter 다(채널을 다시 띄우지 않는다).
     const modelChoices = req.modelOptions ?? []
     const acpConfig = createAcpConfig(
@@ -1371,12 +1380,43 @@ export class ClaudeAdapter implements SessionAdapter {
       acp: {
         // 모든 Orcinus orca 입력(0353) — 블록을 턴 입력으로 되돌려 지금과 같은 SDK 사용자 메시지를 만든다.
         prompt: (request) => prompts.prompt(request),
-        cancel: async () => {
+        cancel: async ({ sessionId }) => {
+          // 하위 세션의 session/cancel — 그 하위 작업만 멈춘다. 전경이면 먼저 백그라운드로 돌린다(SDK stopTask 는
+          // 백그라운드 작업만 멈춘다). 멈출 수 없는 하위 세션이면 아무것도 하지 않는다(알림이라 답이 없다).
+          if (sessionId.startsWith('subagent:')) {
+            const target = acpContent.cancellable({ sessionId })
+            if (!target) return
+            if (target.foreground) await handle.backgroundTasks(target.foreground)
+            await handle.stopTask(target.taskId)
+            return
+          }
           prompts.cancelUnsent()
           lifecycle.cancelRequested()
           await handle.interrupt()
         },
-        setConfigOption: (request) => acpConfig.set(request)
+        setConfigOption: (request) => acpConfig.set(request),
+        // terminal/cancel · tool_call/cancel — 알린 cancel 능력이 살아 있는 대상만(ADR-025). 응답은 받았다는 뜻이다.
+        cancelTerminal: async ({ terminalId }) => {
+          const target = acpContent.cancellable({ terminalId })
+          if (!target) throw notCancellable()
+          await handle.stopTask(target.taskId)
+          return {}
+        },
+        cancelToolCall: async ({ toolCallId }) => {
+          const target = acpContent.cancellable({ toolCallId })
+          if (!target) throw notCancellable()
+          await handle.stopTask(target.taskId)
+          return {}
+        },
+        // Orcinus orca 확장 — 전경 하위 에이전트를 백그라운드로(ACP v2 에 없는 요청, ADR-025).
+        extension: async (request) => {
+          if (request.method !== OO_BACKGROUND_TOOL_CALL)
+            throw new AcpPortError({
+              code: ACP_METHOD_NOT_FOUND,
+              message: 'Unknown extension method'
+            })
+          return { backgrounded: await handle.backgroundTasks(request.params.toolCallId) }
+        }
       } satisfies AcpAgentPort,
       setModel: async (model) => {
         await handle.setModel(modelForCli(model, contextEnv, settings?.model))
diff --git a/app/src/agent/adapters/common/acp-content.ts b/app/src/agent/adapters/common/acp-content.ts
index 01170cf73..ed52477f7 100644
--- a/app/src/agent/adapters/common/acp-content.ts
+++ b/app/src/agent/adapters/common/acp-content.ts
@@ -95,6 +95,13 @@ export interface AcpContent {
    * 같은 신호의 `map` 보다 먼저 부른다 — 작업 종류를 먼저 알아야 셸 작업을 하위 세션으로 내지 않는다.
    */
   background(events: readonly (BackgroundEvent | ProviderMessageEvent)[]): AcpLifecycleSignal[]
+  /**
+   * 멈출 수 있는 대상의 하네스 작업(ADR-025) — cancel 능력을 알렸고 아직 끝나지 않은 터미널 · 합성 도구 호출 · 하위 세션만.
+   * `foreground` 는 아직 전경인 하위 작업을 띄운 도구 id 다(멈추기 전에 백그라운드로 돌려야 하는 하네스가 있다).
+   */
+  cancellable(
+    target: { terminalId: string } | { toolCallId: string } | { sessionId: string }
+  ): { taskId: string; foreground?: string } | undefined
 }
 
 type TaskKind = 'terminal' | 'subagent' | 'tool'
@@ -121,7 +128,16 @@ const toolStatusOf = (status: string | undefined): AcpToolCallStatus =>
 /** 하네스 도구 호출이 없는 백그라운드 작업에 처리기가 세우는 도구 호출 id. */
 export const acpTaskToolCall = (taskId: string): string => `task:${taskId}`
 
-export function createAcpContent(newId: () => string = randomUUID): AcpContent {
+export function createAcpContent(
+  newId: () => string = randomUUID,
+  options: { cancel?: boolean } = {}
+): AcpContent {
+  // 하네스가 작업을 하나씩 멈출 수 있으면 터미널 · 합성 도구 호출 · 하위 세션에 cancel 능력을 알리고 끝에서 거둔다(ADR-025).
+  const can = options.cancel === true ? { capabilities: { cancel: {} } } : {}
+  const cannot = options.cancel === true ? { capabilities: null } : {}
+  const childTask = new Map<string, string>()
+  const childDone = new Set<string>()
+  const backgrounded = new Set<string>()
   const open = new Map<string, string>()
   const announced = new Set<string>()
   const toolSession = new Map<string, string | undefined>()
@@ -147,7 +163,12 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
     const parent = toolSession.get(toolRunId)
     const name = title ?? toolTitle.get(toolRunId) ?? fallback
     emit(
-      { sessionUpdate: 'subagent_update', sessionId: id, ...(name ? { title: name } : {}) },
+      {
+        sessionUpdate: 'subagent_update',
+        sessionId: id,
+        ...(name ? { title: name } : {}),
+        ...can
+      },
       parent
     )
     emit(
@@ -171,7 +192,8 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
       emit({
         sessionUpdate: 'terminal_update',
         terminalId: taskId,
-        ...(command ? { command } : {})
+        ...(command ? { command } : {}),
+        ...can
       })
     } else if (command && known.command !== command) {
       known.command = command
@@ -193,7 +215,7 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
     const known = terminals.get(taskId)
     if (!known || known.exited) return
     known.exited = true
-    emit({ sessionUpdate: 'terminal_update', terminalId: taskId, exitStatus: {} })
+    emit({ sessionUpdate: 'terminal_update', terminalId: taskId, exitStatus: {}, ...cannot })
   }
   // 하네스 도구 호출이 없는 작업 — 도구 호출을 세워 알리고(in_progress), 끝나면 끝 상태로 닫는다.
   const task = (taskId: string, title: string | undefined): void => {
@@ -204,17 +226,41 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
       toolCallId: acpTaskToolCall(taskId),
       title: title ?? taskId,
       kind: 'other',
-      status: 'in_progress'
+      status: 'in_progress',
+      ...can
     })
   }
   const settle = (taskId: string, status: AcpToolCallStatus): void => {
     const known = tasks.get(taskId)
     if (!known || known.final) return
     known.final = true
-    emit({ sessionUpdate: 'tool_call_update', toolCallId: acpTaskToolCall(taskId), status })
+    emit({
+      sessionUpdate: 'tool_call_update',
+      toolCallId: acpTaskToolCall(taskId),
+      status,
+      ...cannot
+    })
   }
 
   return {
+    cancellable(target) {
+      if (options.cancel !== true) return undefined
+      if ('terminalId' in target) {
+        const known = terminals.get(target.terminalId)
+        return known && !known.exited ? { taskId: target.terminalId } : undefined
+      }
+      if ('toolCallId' in target) {
+        for (const [taskId, known] of tasks)
+          if (acpTaskToolCall(taskId) === target.toolCallId)
+            return known.final ? undefined : { taskId }
+        return undefined
+      }
+      const taskId = childTask.get(target.sessionId)
+      if (taskId === undefined || childDone.has(target.sessionId)) return undefined
+      // 전경 하위 작업은 멈추기 전에 백그라운드로 돌려야 하는 하네스가 있다 — 띄운 도구 id 를 함께 준다.
+      const foreground = target.sessionId.slice('subagent:'.length)
+      return backgrounded.has(taskId) || members.has(taskId) ? { taskId } : { taskId, foreground }
+    },
     background(events) {
       out = []
       for (const event of events) {
@@ -232,6 +278,7 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
         if (event.type !== 'background.task') continue
         const { taskId, patch } = event
         if (event.toolUseId) taskTool.set(taskId, event.toolUseId)
+        if (patch.isBackgrounded === true) backgrounded.add(taskId)
         const kind = taskKind(patch.taskType, patch.agentId)
         if (kind && !kinds.has(taskId)) kinds.set(taskId, kind)
         const ended = taskEnded(patch.status) || event.phase === 'notification'
@@ -438,12 +485,17 @@ export function createAcpContent(newId: () => string = randomUUID): AcpContent {
               })
             )
             const state = taskState(event)
+            if (event.taskId) childTask.set(id, event.taskId)
+            // 하위 작업이 끝나면 멈출 대상이 아니다 — cancel 능력을 거둔다.
+            const ended = state?.state === 'idle'
+            if (ended) childDone.add(id)
             if (state) emit({ sessionUpdate: 'state_update', ...state }, id)
             emit(
               {
                 sessionUpdate: 'subagent_update',
                 sessionId: id,
                 ...(state ? { state } : {}),
+                ...(ended ? cannot : {}),
                 _meta: { [META + 'task']: task }
               },
               parent
diff --git a/app/src/agent/adapters/common/acp-extensions.ts b/app/src/agent/adapters/common/acp-extensions.ts
index f14ff9c89..0b6d34fd9 100644
--- a/app/src/agent/adapters/common/acp-extensions.ts
+++ b/app/src/agent/adapters/common/acp-extensions.ts
@@ -6,6 +6,7 @@
 
 import type {
   AcpMeta,
+  AcpSessionId,
   AcpSessionUpdate,
   AcpToolCallId,
   AcpUpdateSessionNotification
@@ -40,6 +41,19 @@ export type OoAcpExtensionNotification = Omit<AcpUpdateSessionNotification, 'upd
   update: OoAcpExtensionUpdate
 }
 
+/**
+ * 실행 중인 도구 호출(전경 하위 에이전트)을 백그라운드로 돌린다 — ACP v2 에 없는 요청이라 확장 요청이다(ADR-025).
+ * 일은 계속되고 그 도구 호출을 기다리던 턴만 이어진다. 응답 `backgrounded` 는 돌렸는지(돌릴 전경 작업이 없으면 false).
+ */
+export const OO_BACKGROUND_TOOL_CALL = '_com.orcinus-orca/tool_call/background'
+
+/** Orcinus orca 확장 요청(client → agent). 모르는 메서드는 JSON-RPC -32601 로 거부한다. */
+export type OoAcpExtensionRequest = {
+  method: typeof OO_BACKGROUND_TOOL_CALL
+  params: Meta & { sessionId: AcpSessionId; toolCallId: AcpToolCallId }
+}
+export type OoAcpExtensionResponse = Meta & { backgrounded: boolean }
+
 /** 갱신 종류가 Orcinus orca 확장인가(밑줄로 시작). */
 export const isOoAcpExtension = (update: OoAcpSessionUpdate): update is OoAcpExtensionUpdate =>
   update.sessionUpdate.startsWith('_')
diff --git a/app/src/agent/adapters/common/acp-port.ts b/app/src/agent/adapters/common/acp-port.ts
index e96e4b59b..ffc8e1851 100644
--- a/app/src/agent/adapters/common/acp-port.ts
+++ b/app/src/agent/adapters/common/acp-port.ts
@@ -7,6 +7,10 @@
 import type {
   AcpBackgroundWork,
   AcpCancelSessionNotification,
+  AcpCancelTerminalRequest,
+  AcpCancelTerminalResponse,
+  AcpCancelToolCallRequest,
+  AcpCancelToolCallResponse,
   AcpContentBlock,
   AcpCreateElicitationRequest,
   AcpCreateElicitationResponse,
@@ -20,7 +24,12 @@ import type {
   AcpStopReason
 } from '../../../shared/acp/v2'
 import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
-import type { OoAcpExtensionNotification, OoAcpSessionUpdate } from './acp-extensions'
+import type {
+  OoAcpExtensionNotification,
+  OoAcpExtensionRequest,
+  OoAcpExtensionResponse,
+  OoAcpSessionUpdate
+} from './acp-extensions'
 import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'
 
 /** `user_message` 의 `_meta` 키 — 하네스가 스스로 넣은 입력의 출처(`ReceivedMessageOrigin`). */
@@ -42,7 +51,8 @@ export interface AcpAgentPort {
    */
   prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
   /**
-   * `session/cancel` — 진행 중인 foreground 작업을 멈춘다. 그 작업의 끝은 `idle`(`cancelled`)로 온다.
+   * `session/cancel` — 진행 중인 foreground 작업을 멈춘다. `sessionId` 가 `capabilities.cancel` 을 알린 하위 세션이면 그
+   * 하위 세션의 일을 멈춘다(ADR-025) — 그 하위 작업의 끝은 하위 세션의 idle 이 알린다. 그 작업의 끝은 `idle`(`cancelled`)로 온다.
    * 하네스가 이미 받아 둔 입력은 하네스가 삽입하면 `messageId` 로 응답한다(ADR-017 경계).
    */
   cancel(notification: AcpCancelSessionNotification): Promise<void>
@@ -54,8 +64,20 @@ export interface AcpAgentPort {
   setConfigOption?(
     request: AcpSetSessionConfigOptionRequest
   ): Promise<AcpSetSessionConfigOptionResponse>
+  /**
+   * `terminal/cancel` — `capabilities.cancel` 을 알린 터미널의 프로세스를 멈춘다(ADR-025). 모르는 · 끝난 · 알리지 않은
+   * 터미널은 `ACP_INVALID_PARAMS` 로 거부한다. 응답은 받았다는 뜻 — 멈춤은 그 터미널의 `exitStatus` 가 알린다.
+   */
+  cancelTerminal?(request: AcpCancelTerminalRequest): Promise<AcpCancelTerminalResponse>
+  /** `tool_call/cancel` — `capabilities.cancel` 을 알린 도구 호출의 일을 멈춘다. 거부·응답 뜻은 `cancelTerminal` 과 같다. */
+  cancelToolCall?(request: AcpCancelToolCallRequest): Promise<AcpCancelToolCallResponse>
+  /** Orcinus orca 확장 요청(ADR-025 — ACP v2 에 없는 기능). 모르는 메서드는 JSON-RPC -32601 로 거부한다. */
+  extension?(request: OoAcpExtensionRequest): Promise<OoAcpExtensionResponse>
 }
 
+/** 모르는 메서드 — JSON-RPC. */
+export const ACP_METHOD_NOT_FOUND = -32601
+
 /** client 쪽 — 세션 처리기가 채널을 열 때 준다. 예외를 던지지 않는다. */
 export interface AcpClientPort {
   update(notification: AcpUpdateSessionNotification): void
diff --git a/app/src/agent/features/sessions/acp-session-state.ts b/app/src/agent/features/sessions/acp-session-state.ts
index 3e12b76c9..971897c1c 100644
--- a/app/src/agent/features/sessions/acp-session-state.ts
+++ b/app/src/agent/features/sessions/acp-session-state.ts
@@ -23,8 +23,20 @@ export interface AcpSessionState extends AcpClientPort {
   extension(notification: OoAcpExtensionNotification): void
   /** 채널이 내려가면 상태를 `idle` 로 되돌리고 설정 옵션을 비운다. 끝난 구간 수는 바꾸지 않는다. */
   reset(): void
+  /**
+   * 하네스 작업 id → 멈출 ACP 대상(ADR-025). 채널이 cancel 능력을 알렸고 아직 끝나지 않은 터미널(id = 작업 id) · 합성 도구
+   * 호출(`task:<작업 id>`) · 하위 세션(작업 `_meta` 의 taskId)만. 없으면 undefined.
+   */
+  cancelTarget(taskId: string): AcpCancelTarget | undefined
+  /** 도구 호출이 난 세션(그 도구 호출의 갱신을 본 세션). 모르면 채널 세션. */
+  toolCallSession(toolCallId: string): string | undefined
 }
 
+export type AcpCancelTarget =
+  | { kind: 'terminal'; sessionId: string; terminalId: string }
+  | { kind: 'tool_call'; sessionId: string; toolCallId: string }
+  | { kind: 'session'; sessionId: string }
+
 /**
  * 채널 세션의 삽입 관찰(0354 · ADR-022) — 출처 `_meta` 가 없는 `user_message`(처리기가 보낸 prompt 의 삽입)를 받은
  * 그 자리에서 부른다. 하위 세션과 하네스 입력(출처 `_meta`, D-004 — 지금 길)은 부르지 않는다.
@@ -42,7 +54,64 @@ export function createAcpSessionState(
   const children = new Set<string>()
   let config: ReadonlyMap<string, string> = new Map()
   let configSession: string | undefined
+  let channelSession: string | undefined
+  // 멈출 대상 색인(ADR-025) — cancel 능력을 알렸는지와 끝났는지.
+  const terminals = new Map<string, { session: string; cancel: boolean; exited: boolean }>()
+  const toolCalls = new Map<string, { session: string; cancel: boolean; final: boolean }>()
+  const childTasks = new Map<string, { taskId?: string; cancel: boolean; done: boolean }>()
+  const index = (notification: AcpUpdateSessionNotification): void => {
+    const update = notification.update
+    if (update.sessionUpdate === 'terminal_update') {
+      const known = terminals.get(update.terminalId) ?? {
+        session: notification.sessionId,
+        cancel: false,
+        exited: false
+      }
+      if (update.capabilities !== undefined) known.cancel = Boolean(update.capabilities?.cancel)
+      if (update.exitStatus) known.exited = true
+      terminals.set(update.terminalId, known)
+    } else if (update.sessionUpdate === 'tool_call_update') {
+      const known = toolCalls.get(update.toolCallId) ?? {
+        session: notification.sessionId,
+        cancel: false,
+        final: false
+      }
+      if (update.capabilities !== undefined) known.cancel = Boolean(update.capabilities?.cancel)
+      if (
+        update.status === 'completed' ||
+        update.status === 'failed' ||
+        update.status === 'cancelled'
+      )
+        known.final = true
+      toolCalls.set(update.toolCallId, known)
+    } else if (update.sessionUpdate === 'subagent_update') {
+      const known = childTasks.get(update.sessionId) ?? { cancel: false, done: false }
+      if (update.capabilities !== undefined) known.cancel = Boolean(update.capabilities?.cancel)
+      const task = (update._meta as Record<string, unknown> | null | undefined)?.[
+        'com.orcinus-orca/task'
+      ] as { taskId?: unknown } | undefined
+      if (typeof task?.taskId === 'string') known.taskId = task.taskId
+      if (update.state?.state === 'idle') known.done = true
+      childTasks.set(update.sessionId, known)
+    }
+  }
   return {
+    cancelTarget(taskId) {
+      const terminal = terminals.get(taskId)
+      if (terminal?.cancel && !terminal.exited)
+        return { kind: 'terminal', sessionId: terminal.session, terminalId: taskId }
+      const toolCallId = `task:${taskId}`
+      const tool = toolCalls.get(toolCallId)
+      if (tool?.cancel && !tool.final)
+        return { kind: 'tool_call', sessionId: tool.session, toolCallId }
+      for (const [sessionId, child] of childTasks)
+        if (child.taskId === taskId && child.cancel && !child.done)
+          return { kind: 'session', sessionId }
+      return undefined
+    },
+    toolCallSession(toolCallId) {
+      return toolCalls.get(toolCallId)?.session ?? channelSession
+    },
     get config() {
       return config
     },
@@ -59,6 +128,10 @@ export function createAcpSessionState(
       foreground = 'idle'
       config = new Map()
       configSession = undefined
+      channelSession = undefined
+      terminals.clear()
+      toolCalls.clear()
+      childTasks.clear()
     },
     extension(notification) {
       try {
@@ -70,6 +143,8 @@ export function createAcpSessionState(
     update(notification: AcpUpdateSessionNotification) {
       const update = notification.update
       if (update.sessionUpdate === 'subagent_update') children.add(update.sessionId)
+      if (!children.has(notification.sessionId)) channelSession = notification.sessionId
+      index(notification)
       if (
         update.sessionUpdate === 'user_message' &&
         !children.has(notification.sessionId) &&
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index aac2c3015..910ccd355 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -33,6 +33,7 @@ import {
   type AcpUserResponse
 } from '../../adapters/common/acp-requests'
 import { ACP_CONFIG_DEFAULT } from '../../adapters/common/acp-config'
+import { OO_BACKGROUND_TOOL_CALL } from '../../adapters/common/acp-extensions'
 import { createAcpShadow } from './acp-shadow'
 import { createAcpSessionState, type AcpSessionState } from './acp-session-state'
 
@@ -1489,14 +1490,45 @@ export class SessionRuntime implements ManagedRuntime {
       await live.setModel(model)
   }
 
+  // 작업 중지(ADR-025) — 포트 어댑터는 ACP 요청으로 멈춘다: 터미널은 terminal/cancel, 합성 도구 호출은 tool_call/cancel,
+  // 하위 세션은 그 하위 세션의 session/cancel. 채널이 cancel 능력을 알린 대상만이고, 없으면 멈출 수 없다. 지금 길
+  // 어댑터(개발 모드 MockAdapter)는 어댑터 함수 그대로다(H5).
   async stopTask(taskId: string): Promise<void> {
     const live = this.live
     if (!live) throw new Error('No live channel for task stop')
-    await live.stopTask(taskId)
+    const acp = this.adapter.acpPrompt ? live.acp : undefined
+    if (acp) {
+      const target = this.acpState.cancelTarget(taskId)
+      // 대상이 없거나 포트에 그 요청이 없으면 멈출 수 없다.
+      const stop =
+        target?.kind === 'terminal'
+          ? acp.cancelTerminal?.({ sessionId: target.sessionId, terminalId: target.terminalId })
+          : target?.kind === 'tool_call'
+            ? acp.cancelToolCall?.({ sessionId: target.sessionId, toolCallId: target.toolCallId })
+            : target && acp.cancel({ sessionId: target.sessionId })
+      if (!stop) throw new Error('This task cannot be stopped')
+      await stop
+    } else await live.stopTask(taskId)
     if (this.live !== live) throw new Error('Live channel changed during task stop')
   }
 
+  // 백그라운드로 보내기 — ACP v2 에 없는 요청이라 Orcinus orca 확장 요청이다(ADR-025). 그 도구 호출의 세션으로 보내고,
+  // 세션을 모르거나(채널 갱신 전) 확장이 없거나 거부하면 false.
   async backgroundTask(toolUseId: string): Promise<boolean> {
-    return (await this.live?.backgroundTask(toolUseId)) ?? false
+    const live = this.live
+    if (!live) return false
+    const acp = this.adapter.acpPrompt ? live.acp : undefined
+    if (!acp) return live.backgroundTask(toolUseId)
+    const sessionId = this.acpState.toolCallSession(toolUseId)
+    if (sessionId === undefined) return false
+    try {
+      const response = await acp.extension?.({
+        method: OO_BACKGROUND_TOOL_CALL,
+        params: { sessionId, toolCallId: toolUseId }
+      })
+      return response?.backgrounded === true
+    } catch {
+      return false
+    }
   }
 }
diff --git a/app/src/shared/acp/v2.ts b/app/src/shared/acp/v2.ts
index 1dcdf42bb..4805a7a85 100644
--- a/app/src/shared/acp/v2.ts
+++ b/app/src/shared/acp/v2.ts
@@ -253,6 +253,8 @@ export type AcpMethod =
   | 'session/set_config_option'
   | 'session/update'
   | 'elicitation/create'
+  | 'terminal/cancel'
+  | 'tool_call/cancel'
 /** `session/prompt` 요청. `idempotencyKey` 는 1~255자, 같은 세션에서 같은 키면 같은 messageId 를 받는다. */
 export type AcpPromptRequest = Meta & {
   sessionId: AcpSessionId
@@ -262,6 +264,14 @@ export type AcpPromptRequest = Meta & {
 /** 삽입한 뒤에만 오는 응답. 끝남은 `state_update` 가 알린다. */
 export type AcpPromptResponse = Meta & { messageId: AcpMessageId }
 export type AcpCancelSessionNotification = Meta & { sessionId: AcpSessionId }
+/** `terminal/cancel` — 그 터미널의 프로세스를 멈춘다(터미널을 놓지 않는다). `capabilities.cancel` 을 알린 터미널만. */
+export type AcpCancelTerminalRequest = Meta & { sessionId: AcpSessionId; terminalId: AcpTerminalId }
+/** 받았다는 뜻일 뿐 멈췄다는 뜻이 아니다 — 멈춤은 `exitStatus` 가 알린다. */
+export type AcpCancelTerminalResponse = Meta
+/** `tool_call/cancel` — 그 도구 호출의 일을 멈춘다. `capabilities.cancel` 을 알린 도구 호출만. */
+export type AcpCancelToolCallRequest = Meta & { sessionId: AcpSessionId; toolCallId: AcpToolCallId }
+/** 받았다는 뜻일 뿐 — 멈춤은 끝 상태가 알린다. */
+export type AcpCancelToolCallResponse = Meta
 export type AcpPermissionOptionKind =
   'allow_once' | 'allow_always' | 'reject_once' | 'reject_always'
 export type AcpPermissionOption = Meta & {
```

## 부록 B — 설계 턴 탐침 UT(표 U1·U2 의 출발점 — 구현자가 표를 채워 다시 쓴다)

`app/src/agent/features/sessions/acp-session-state.cancel.test.ts`:

```ts
// 0357 MD-01 UT(설계 턴 탐침용 — 구현자가 다시 쓴다) — 처리기 상태의 멈출 대상 색인.
import { describe, expect, it } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { createAcpSessionState } from './acp-session-state'

const TASK = 'com.orcinus-orca/task'
describe('cancelTarget', () => {
  it('터미널 · 합성 도구 호출 · 하위 세션 — 능력 · 끝', () => {
    const s = createAcpSessionState({ update: () => undefined })
    const u = (update: AcpSessionUpdate, sessionId = 's1'): void => s.update({ sessionId, update })
    u({ sessionUpdate: 'terminal_update', terminalId: 'b1', capabilities: { cancel: {} } })
    expect(s.cancelTarget('b1')).toEqual({ kind: 'terminal', sessionId: 's1', terminalId: 'b1' })
    u({ sessionUpdate: 'terminal_update', terminalId: 'b1', capabilities: null })
    expect(s.cancelTarget('b1')).toBeUndefined()
    u({ sessionUpdate: 'terminal_update', terminalId: 'b2', capabilities: { cancel: {} } })
    u({ sessionUpdate: 'terminal_update', terminalId: 'b2', exitStatus: {} })
    expect(s.cancelTarget('b2')).toBeUndefined()
    u({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task:w',
      status: 'in_progress',
      capabilities: { cancel: {} }
    })
    expect(s.cancelTarget('w')).toEqual({
      kind: 'tool_call',
      sessionId: 's1',
      toolCallId: 'task:w'
    })
    for (const status of ['completed', 'failed', 'cancelled'] as const) {
      u({
        sessionUpdate: 'tool_call_update',
        toolCallId: `task:${status}`,
        status: 'in_progress',
        capabilities: { cancel: {} }
      })
      u({ sessionUpdate: 'tool_call_update', toolCallId: `task:${status}`, status })
      expect(s.cancelTarget(status)).toBeUndefined()
    }
    u({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:t',
      capabilities: { cancel: {} },
      _meta: { [TASK]: { taskId: 'a' } }
    })
    expect(s.cancelTarget('a')).toEqual({ kind: 'session', sessionId: 'subagent:t' })
    u({ sessionUpdate: 'subagent_update', sessionId: 'subagent:t', state: { state: 'running' } })
    expect(s.cancelTarget('a')).toEqual({ kind: 'session', sessionId: 'subagent:t' })
    u({ sessionUpdate: 'subagent_update', sessionId: 'subagent:t', state: { state: 'idle' } })
    expect(s.cancelTarget('a')).toBeUndefined()
    expect(s.toolCallSession('task:w')).toBe('s1')
    s.reset()
    expect(s.cancelTarget('w')).toBeUndefined()
  })
  it('하위 세션 — 다른 작업의 하위 세션 · cancel 능력을 알리지 않은 하위 세션은 대상이 아니다', () => {
    const s = createAcpSessionState({ update: () => undefined })
    const u = (update: AcpSessionUpdate): void => s.update({ sessionId: 's1', update })
    u({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:o',
      capabilities: { cancel: {} },
      _meta: { [TASK]: { taskId: 'other' } }
    })
    u({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:q',
      _meta: { [TASK]: { taskId: 'q' } }
    })
    expect(s.cancelTarget('a')).toBeUndefined()
    expect(s.cancelTarget('q')).toBeUndefined()
    expect(s.cancelTarget('other')).toEqual({ kind: 'session', sessionId: 'subagent:o' })
  })
})
```

`app/src/agent/adapters/common/acp-content.cancel.test.ts`:

```ts
// 0357 MD-02 UT(설계 턴 탐침용 — 구현자가 다시 쓴다) — 대응의 cancel 능력과 멈출 대상.
import { describe, expect, it } from 'vitest'
import type { BackgroundEvent } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import { createAcpContent } from './acp-content'

const source = { generation: 'g', sequence: 0, receivedAt: 0, replay: false }
const snap = (
  tasks: { taskId: string; taskType?: string; description?: string }[]
): BackgroundEvent => ({ type: 'background.snapshot', sessionId: 's', source, tasks })
const task = (
  taskId: string,
  phase: 'started' | 'notification',
  patch: Record<string, unknown>,
  toolUseId?: string
): BackgroundEvent => ({
  type: 'background.task',
  sessionId: 's',
  source,
  taskId,
  phase,
  patch,
  ...(toolUseId ? { toolUseId } : {})
})

describe('acp-content cancel', () => {
  it('cancel 이 없으면 능력도 대상도 없다(끝에서도 싣지 않는다)', () => {
    const c = createAcpContent(() => 'id')
    const out = c.background([snap([{ taskId: 'b', taskType: 'local_bash' }])])
    expect(JSON.stringify(out)).not.toContain('capabilities')
    expect(c.cancellable({ terminalId: 'b' })).toBeUndefined()
    const end = c.background([task('b', 'notification', { status: 'killed' })])
    expect(JSON.stringify(end)).toContain('exitStatus')
    expect(JSON.stringify(end)).not.toContain('capabilities')
  })
  it('끝난 합성 도구 호출 · 모르는 하위 세션은 대상이 아니다 · 목록이나 패치로 백그라운드면 전경 도구 id 가 없다', () => {
    const c = createAcpContent(() => 'id', { cancel: true })
    c.background([snap([{ taskId: 'w', taskType: 'local_workflow' }])])
    c.background([task('w', 'notification', { status: 'failed' })])
    expect(c.cancellable({ toolCallId: 'task:w' })).toBeUndefined()
    expect(c.cancellable({ sessionId: 'subagent:nobody' })).toBeUndefined()
    const started = (toolUseId: string, taskId: string): NormalizedEvent =>
      ({
        type: 'subagent.task',
        sessionId: 's',
        toolUseId,
        taskId,
        phase: 'started'
      }) as NormalizedEvent
    c.background([snap([{ taskId: 'l', taskType: 'local_agent' }])])
    c.map([started('tl', 'l'), started('tp', 'p')])
    expect(c.cancellable({ sessionId: 'subagent:tl' })).toEqual({ taskId: 'l' })
    expect(c.cancellable({ sessionId: 'subagent:tp' })).toEqual({ taskId: 'p', foreground: 'tp' })
    c.background([task('p', 'started', { isBackgrounded: true }, 'tp')])
    expect(c.cancellable({ sessionId: 'subagent:tp' })).toEqual({ taskId: 'p' })
  })
  it('터미널 · 합성 도구 호출 · 하위 세션의 능력과 대상', () => {
    const c = createAcpContent(() => 'id', { cancel: true })
    c.background([
      snap([
        { taskId: 'b', taskType: 'local_bash' },
        { taskId: 'w', taskType: 'local_workflow' }
      ])
    ])
    expect(c.cancellable({ terminalId: 'b' })).toEqual({ taskId: 'b' })
    expect(c.cancellable({ toolCallId: 'task:w' })).toEqual({ taskId: 'w' })
    expect(c.cancellable({ toolCallId: 'other' })).toBeUndefined()
    c.background([task('b', 'notification', { status: 'killed' })])
    expect(c.cancellable({ terminalId: 'b' })).toBeUndefined()
    c.map([
      {
        type: 'subagent.task',
        sessionId: 's',
        toolUseId: 'ta',
        taskId: 'a',
        phase: 'started'
      } as NormalizedEvent
    ])
    expect(c.cancellable({ sessionId: 'subagent:ta' })).toEqual({ taskId: 'a', foreground: 'ta' })
    c.background([task('a', 'started', { isBackgrounded: true }, 'ta')])
    expect(c.cancellable({ sessionId: 'subagent:ta' })).toEqual({ taskId: 'a' })
    c.map([
      {
        type: 'subagent.task',
        sessionId: 's',
        toolUseId: 'ta',
        taskId: 'a',
        phase: 'settled',
        status: 'completed'
      } as NormalizedEvent
    ])
    expect(c.cancellable({ sessionId: 'subagent:ta' })).toBeUndefined()
  })
})
```

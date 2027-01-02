# ADR-025 — 백그라운드 작업 중지와 백그라운드로 보내기를 ACP v2 요청·확장 요청으로 전환한다

- 상태: 수락 (공용 값·포트·대응 cancel 능력·처리기 대상 색인·처리기 제어·Claude 포트 구현 완료, 지금 길 어댑터 정리와 화면 쪽 확정 대기 전환은 H5)
- 관련 문서: [통합 설계](../handoff/0351-acp-content-updates/design.md) · [구현 계획](../handoff/0357-acp-background-control/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-017](017-acp-agent-port.md) · [ADR-024](024-acp-background-updates.md)

## 결정

1. **작업 중지 세 곳 모두 ACP v2 요청으로 (`app/src/agent/features/sessions/session-runtime.ts`)**: 백그라운드 패널 중지·하위 에이전트 카드 중지·턴 중단 정리가 모두 `SessionRuntime.stopTask` 를 부르므로 처리기 안쪽만 전환한다. 포트 prompt 를 쓰는 어댑터(`adapter.acpPrompt`)에서 처리기는 작업 id 로 대상 색인을 조회해 터미널(`terminalId = 작업 id`)이면 `terminal/cancel`, 합성 도구 호출(`task:<작업 id>`)이면 `tool_call/cancel`, 하위 세션(작업 `_meta` 의 `taskId`)이면 그 하위 세션의 `session/cancel` 을 보낸다. 대상이 없거나 포트에 해당 요청 메서드가 없으면 요청을 보내지 않고 고정 문구(`This task cannot be stopped`)로 거부한다. 응답은 요청을 받았다는 뜻일 뿐이며 실제 멈춤은 갱신(`exitStatus` · 끝 상태 · 하위 `idle`)으로 확인한다.
2. **cancel 능력 알림과 대상 색인 (`app/src/agent/features/sessions/acp-session-state.ts`)**: 개별 작업 중단을 지원하는 채널(Claude)만 터미널·합성 도구 호출·하위 세션을 처음 알릴 때 `capabilities.cancel`(`{ cancel: {} }`)을 싣고, 끝(`exitStatus` · 끝 상태 · 하위 `idle`)에서 `capabilities: null` 로 거둔다(진행 갱신에는 싣지 않는다). 이 결정은 [ADR-024](024-acp-background-updates.md) 의 "터미널은 `capabilities.cancel` 을 알리지 않는다"를 대체한다. `acp-session-state.ts` 는 채널 갱신에서 대상의 능력·끝·세션을 색인해 `cancelTarget(taskId)` 로 알린 능력이 살아 있는 대상만 고르고, `reset()` 에서 색인을 비운다. OpenCode 는 개별 중단을 지원하지 않으므로 능력을 알리지 않고 포트에 해당 요청 메서드도 두지 않는다.
3. **비표준 제어는 Orcinus orca 확장 요청으로 (`app/src/agent/adapters/common/acp-extensions.ts`)**: ACP v2 에 없는 작업 제어 요청은 `_com.orcinus-orca/<대상>/<동작>` 메서드 이름과 ACP 요청 모양(`params.sessionId` · `_meta`)의 확장 규칙을 따른다. 전경 하위 에이전트를 백그라운드로 보내기는 `_com.orcinus-orca/tool_call/background`(`{ sessionId, toolCallId }` → `{ backgrounded }`)로 보내며, `sessionId` 는 그 도구 호출 갱신을 본 세션(모르면 채널 세션, 채널 갱신 전이면 보내지 않고 `false`)을 쓴다. 모르는 확장 메서드는 JSON-RPC `-32601` 로 거부하고, 확장이 없는 어댑터나 거부는 `false` 를 돌려준다.
4. **Claude 포트 구현과 지금 길 유지**: Claude 포트의 `cancelTerminal`·`cancelToolCall` 은 `acpContent.cancellable` 로 살아 있는 대상만 확인해 SDK `stopTask` 를 부른다(모름·끝남·능력 없음은 `-32602`). 하위 세션의 `session/cancel` 은 멈출 수 없는 대상이면 무시하고, 전경 하위 작업이면 먼저 SDK `backgroundTasks(띄운 도구 id)` 로 뗀 뒤 `stopTask` 를 부른다. 확장 요청 `_com.orcinus-orca/tool_call/background` 는 SDK `backgroundTasks` 를 부른다. 포트 prompt 를 알리지 않는 지금 길 어댑터(개발 모드 MockAdapter)는 기존 어댑터 함수를 유지한다.

## 포기한 것

- **OpenCode 개별 작업 중단**: OpenCode 하네스가 개별 하위 작업 중단을 지원하지 않으므로 능력 알림과 포트 메서드를 두지 않는다.
- **중지 확정의 ACP 갱신 전환**: 화면(패널·하위 에이전트 카드)은 기존 공급자 이벤트와 확정 대기(`stop.state` · watchdog) 경로를 그대로 유지하며 전환은 H5 로 미룬다.
- **하위 세션 `session/cancel` 실패 반환**: ACP `session/cancel` 은 알림이므로 실패를 응답으로 돌려받지 않는다.
- **지금 길 어댑터 정리**: 개발 모드 전용 어댑터 정리는 H5 에서 일괄 수행한다.

## invariant

- `app/src/agent/features/sessions/session-runtime.ts` 는 포트 어댑터에서 `live.stopTask`·`live.backgroundTask` 를 직접 부르지 않고, `app/src/agent/features/sessions/acp-session-state.ts` 가 색인한 살아 있는 `capabilities.cancel` 대상에만 `terminal/cancel` · `tool_call/cancel` · 하위 `session/cancel` 을 보낸다.
- 채널이 `capabilities.cancel` 을 알리지 않았거나 끝난 대상에 대해 처리기는 포트 요청을 보내지 않고 거부하며, Claude 포트도 직접 호출된 모름·끝난 대상에 `terminal/cancel`·`tool_call/cancel` 은 `-32602` 거부, 하위 `session/cancel` 은 무시한다.
- ACP v2 에 없는 제어 요청은 `app/src/agent/adapters/common/acp-extensions.ts` 의 `_com.orcinus-orca/` 확장 규칙(`_com.orcinus-orca/tool_call/background`)을 따르며, 모르는 확장 메서드는 `-32601` 로 거부한다.

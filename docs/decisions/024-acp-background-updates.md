# ADR-024 — 백그라운드 작업을 ACP v2 터미널·하위 세션·합성 도구 호출과 `state_update.background` 목록으로 낸다

- 상태: 수락 (공용 대응·수명 기계·두 어댑터 채널 그림자 배선 완료, 터미널 출력 스트리밍·중지 경로는 후속)
- 관련 문서: [통합 설계](../handoff/0351-acp-content-updates/design.md) · [구현 계획](../handoff/0356-acp-background-updates/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-017](017-acp-agent-port.md) · [ADR-019](019-acp-content-updates.md)

## 결정

1. **작업 종류별 ACP v2 대응 (`app/src/agent/adapters/common/acp-content.ts`)**: 백그라운드 공급자 이벤트는 내용 대응 모듈의 둘째 입구 `background(events)` 가 맡아 같은 신호의 `map` 보다 먼저 실행한다. 작업 종류에 따라 Claude `local_bash` 는 터미널(`terminal_update`, `terminalId = task_id`), `local_agent` 와 종류가 없으나 하위 세션 id(`agentId`)가 있는 OpenCode 백그라운드 작업은 하위 세션(`subagent:<띄운 도구 id>`), 그 밖의 작업(`local_workflow`·`monitor` 등)은 합성 도구 호출(`task:<task_id>`, kind `other`)로 낸다. 셸과 그 밖의 작업은 하위 세션이 아니므로 `subagent.task` 갈래에서 건너뛴다.
2. **터미널 갱신 규칙**: 터미널은 처음 알릴 때 띄운 Bash 도구의 `command` 를 알면 함께 싣고 나중에 알면 패치로 한 번만 보낸다. 띄운 도구 호출에는 터미널 내용 조각(`{ type: 'terminal', terminalId }`)을 한 번 붙인다. 끝 상태(`completed`·`failed`·`error`·`killed`·`stopped`)나 알림 단계에서는 종료 코드·신호를 해석하지 않고 빈 `exitStatus`(`{}`)를 한 번 알린다.
3. **채널 세션의 백그라운드 목록과 차례 (`app/src/agent/adapters/common/acp-lifecycle.ts`)**: Claude 는 하네스 스냅숏(`background_tasks_changed`)이 목록을 통째로 바꿔 끼우고, 스냅숏이 없는 OpenCode 는 백그라운드 시작이 넣고 끝이 뺀다. `ambient` 작업은 목록에 넣지 않는다. 항목은 알린 뒤 목록에 넣고(띄운 도구를 아직 모르는 에이전트 작업은 알 때까지 제외), 목록에서 빠지는 터미널·합성 도구 호출은 빠지기 전에 끝(`exitStatus: {}` · `cancelled`)을 먼저 알린다. 바뀐 목록만 내고 처음 빈 목록은 내지 않는다. 수명 기계는 목록을 처음 받은 뒤 모든 `state_update` 에 현재 `background` 목록을 싣고, 목록이 바뀌면 상태 전이 없이 현재 상태를 다시 알린다(`idle` 이면 끝 사유 없음).
4. **그림자 유지**: 창과 데이터 호스트의 백그라운드 표시 경로(`onProviderEvent` · `BackgroundTaskTracker`)는 그대로 유지한다.

## 포기한 것

- **터미널 출력 스트리밍(`output`·`terminal_output_chunk`)**: Claude 하네스가 출력을 스트리밍하지 않고 파일 경로만 제공하므로, 출력 파일 감시 장치를 미리 만들지 않고 명령·끝·목록만 낸다(출력 읽기는 기존 파일 경로 유지, H5 에서 결정).
- **중지 경로(`terminal/cancel`·`tool_call/cancel`)**: 별도 후속 handoff(백그라운드 제어)로 나눈다. 터미널은 `capabilities.cancel` 을 알리지 않는다.
- **종료 코드 텍스트 파싱**: Claude `task_notification` 의 요약 문자열에 담긴 종료 코드를 파싱하지 않고 ACP 의 "끝, 코드 모름"(`exitStatus: {}`)을 사용한다.
- **연결 상태(`background.connection`)·중지 요청 상태(`background.control`)·백그라운드 호출(`background.call`) 변환**: `unknown` 을 낼 하네스 신호가 없고, 도구 호출은 내용 대응이 이미 낸다.

## invariant

- `app/src/agent/adapters/common/acp-content.ts` 의 `background` 가 같은 신호의 `map` 보다 먼저 실행되어 셸·그 밖의 작업을 하위 세션으로 내지 않는다.
- 모든 `background` 목록 항목은 대응 객체(`terminal_update` · `subagent_update` · 합성 `tool_call_update`)를 먼저 알린 뒤에만 목록에 들어가고, 빠지는 터미널·합성 도구 호출은 빠지기 전에 끝을 한 번 알린다.
- `app/src/agent/adapters/common/acp-lifecycle.ts` 는 `background` 목록을 처음 받기 전에는 `state_update` 에 `background` 를 싣지 않고, 처음 받은 뒤부터는 모든 `state_update` 에 현재 목록을 실으며, 같은 목록은 다시 알리지 않고 바뀐 목록은 `idle` 끝 사유 없이 현재 상태를 다시 알린다.

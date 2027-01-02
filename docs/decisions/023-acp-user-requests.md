# ADR-023 — 도구 승인·계획 검토는 `session/request_permission`, 질문은 `elicitation/create` 로 client 에 낸다

- 상태: 수락 (공용 대응·수명 기계·처리기 client·두 어댑터 채널 전환 완료, `session.permission` 이벤트 생산·하위 세션별 카드는 후속. 결정 2 의 포트 메서드와 결정 4 의 콜백 예외는 superseded by [ADR-030](030-acp-sdk-connect.md))
- 관련 문서: [통합 설계](../handoff/0351-acp-content-updates/design.md) · [구현 계획](../handoff/0355-acp-user-requests/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-017](017-acp-agent-port.md) · [ADR-018](018-acp-session-processor.md)

## 결정

1. **ACP v2 메서드 매핑 (`app/src/agent/adapters/common/acp-requests.ts`)**: 두 어댑터(Claude·OpenCode)는 도구 승인·계획 검토를 `session/request_permission`(계획 검토는 subject `tool_call` 의 kind `switch_mode` + 계획 글 블록), 사용자 질문(AskUserQuestion · OpenCode 질문)을 `elicitation/create`(form 모드 · 세션 범위)로 처리기 client 에 낸다. ACP 필드가 없는 값만 `_meta` 에 싣는다 — 요청의 공급자 좌표는 `com.orcinus-orca/providerRequest`, 응답 해소의 남은 필드(`message`·`interrupt`·`planFeedback`·`updatedInput`)는 `com.orcinus-orca/resolution` 이다.
2. **포트 계약과 능력 협상 (`app/src/agent/adapters/common/acp-port.ts`)**: `AcpClientPort` 에 선택 메서드 `requestPermission?(request, signal?)` 와 `createElicitation?(request, signal?)` 를 둔다. `signal` 은 그 요청의 `$/cancel_request` 다. 메서드가 없는 client 에는 묻지 않는다(`requestPermission` 이 없으면 승인 게이트를 걸지 않고, `createElicitation` 이 없으면 질문을 건너뛴다).
3. **수명 기계의 `requires_action` 원천 (`app/src/agent/adapters/common/acp-lifecycle.ts`)**: `lifecycle.request(session, send)` 가 세션 id 확정 대기·상태 전이를 맡는다. 채널 세션의 요청이 나가 있는 동안만 `requires_action` 이고, 하위 세션 요청(Claude `agentID` → `subagent:<Agent 도구 id>`, OpenCode 하위 세션 → `subagent:<task 도구 id>`)은 채널 상태를 바꾸지 않는다. Claude `onUserWait` 와 OpenCode `waitsForUser` 는 퇴역한다.
4. **처리기 client 위임 연결 (`app/src/agent/features/sessions/session-runtime.ts`)**: 포트 어댑터(`acpPrompt`)에는 `requestApproval` 콜백을 직접 넘기지 않는다. 처리기 `acpClient` 의 `requestPermission`·`createElicitation` 이 요청을 `PermissionAction` 으로 읽어 기존 프레임 승인 위임(`this.delegate.requestApproval` → `ApprovalBroker`)으로 잇고, 해소를 ACP 응답으로 돌려준다. 내려간 채널이나 취소된 요청은 위임에 닿지 않고 `cancelled`·`cancel` 로 답한다. 창·broker·카드 UI 는 그대로 유지하며, 질문 카드 이벤트의 미사용 `input` 필드는 싣지 않는다.

## 포기한 것

- 승인 동작(`PermissionAction`)을 `_meta` 에 통째로 실어 넘기는 우회안은 ACP v2 표준 필드를 쓰지 않으므로 포기했다.
- `elicitation/create` 의 url 모드·요청 범위·`elicitation/complete` 는 Orcinus orca 에서 쓰지 않으므로 `shared/acp/v2.ts` 에 옮기지 않았다.
- `session.permission` 세션 이벤트 생산, 처리기의 하위 세션별 요청 검증·카드 분리, 개발 모드 `MockAdapter` 의 포트 전환은 H5 와 중복 작업을 피하기 위해 미뤘다.

## invariant

- `app/src/agent/adapters/common/acp-requests.ts` 의 네 함수(`acpUserRequest`·`acpUserResolution`·`acpUserAction`·`acpUserResponse`)가 에이전트↔client 대응의 단일 출처다. 허락은 고른 선택지의 kind 가 `allow_once`·`allow_always` 일 때뿐이고(`allow_always` 만 세션 허용), 질문은 `accept` 만 답이며, 오류·취소·모르는 값은 허락이 아니다.
- `app/src/agent/adapters/common/acp-lifecycle.ts` 의 `request` 는 채널 세션의 요청이 나가 있는 동안만 `requires_action` 을 유지하고, 하위 세션 요청은 채널 상태를 바꾸지 않는다.
- `app/src/agent/features/sessions/session-runtime.ts` 는 포트 어댑터에 `requestApproval` 을 넘기지 않고 `acpClient.requestPermission`·`acpClient.createElicitation` 으로만 사용자 응답 요청을 받으며, 내려간 채널·취소된 요청은 위임을 부르지 않고 `cancelled`·`cancel` 로 답한다.

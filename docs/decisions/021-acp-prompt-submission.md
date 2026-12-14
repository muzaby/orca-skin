# ADR-021 — 모든 Orcinus orca 입력을 ACP v2 `session/prompt` 로 제출한다

- 상태: 수락 (공통 prompt 모듈·처리기·두 어댑터 전환 완료, 삽입 확정은 후속 0354, 옛 길 삭제·하네스 입력 기록은 후속 H5)
- 관련 문서: [통합 설계](../handoff/0351-acp-content-updates/design.md) · [구현 계획](../handoff/0353-acp-prompt-submission/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-017](017-acp-agent-port.md) · [ADR-018](018-acp-session-processor.md) · [ADR-020](020-acp-config-options.md)

## 결정

1. **공통 prompt 모듈 (`app/src/agent/adapters/common/acp-prompt.ts`) 과 블록·요청 확장**: 처리기는 모든 Orcinus orca 입력(턴 프롬프트·이월 프렐류드·이어지는 턴)을 ACP `session/prompt` 로 보낸다. 본문은 첫 `text` 블록(여럿이면 빈 줄로 잇기), 이미지는 `image` 블록(경로가 있으면 file URL), 텍스트 첨부는 `resource_link` 블록(file URL·이름·MIME·크기)이며 ACP 필드가 없는 원형 값(id·출처·경로 원문·sha256, base64 제외)은 블록 `_meta["` + `com.orcinus-orca/attachment` + `"]` (`com.orcinus-orca/attachment`) 에, 요구 앵커는 요청 `_meta` (`com.orcinus-orca/requirements`) 에 싣는다. 그 밖의 블록(`resource` 등)은 `-32602` 로 거부한다.
2. **열기만 한 채널 (`openOnly`) 과 어댑터 표지 (`acpPrompt`)**: `SessionAdapter.acpPrompt` 를 알리는 어댑터(Claude `app/src/agent/adapters/claude/adapter.ts` · OpenCode `app/src/agent/adapters/opencode/v1/channel.ts`)에 대해 처리기(`app/src/agent/features/sessions/session-runtime.ts`)는 채널을 `TurnRequest.openOnly` 로 입력 없이 연 뒤, 이월 프렐류드와 본 프롬프트를 차례로 `acp.prompt` 로 보낸다. 표지가 없는 어댑터(mock 등)는 옛 길(spawn 입력·`pushTurn`·`submitInitial`)을 유지한다(옛 길 삭제는 H5).
3. **보내는 순간 전달됨 & 넘기기 전 거부 표지 (`app/src/agent/adapters/common/acp-port.ts`)**: 처리기는 prompt 를 보내는 순간 `commitInitialSubmission` 으로 '전달됨'(취소 불가)을 확정한다(삽입을 기다리지 않는다 — 삽입 확정은 0354). 하네스에 넘기기 전에 거부할 때는 JSON-RPC `error.data["com.orcinus-orca/unsent"]` (`com.orcinus-orca/unsent`) 로 다음 길을 알린다:
   - `restart`: 이 채널은 입력을 더 받지 않는다 — 보내기 전 상태로 되돌리고 채널을 내린 뒤 새 채널에서 같은 prompt 를 다시 보낸다.
   - `retry`: 채널은 그대로 쓸 수 있다 — 입력을 사용자에게 돌려주고(`reopenInitialSubmission` → `rollbackInitialSubmission`) 원 오류로 끝낸다(MCP 입장 실패 · 넘기기 전 취소).
   - `failed`: 넘기지 못했다 — 보내기 전 상태로 되돌리고 채널을 내린 뒤 원 오류로 끝낸다.
   표지 없는 거부(넘긴 뒤 채널이 닫혀 삽입되지 않음)와 시도가 끝난 뒤의 거부는 처리기가 건드리지 않는다.
4. **어댑터 prompt 대기열 (`createAcpPromptQueue`) 과 OpenCode 프렐류드 (`noReply`)**: 받은 차례대로 넘기며, 같은 동기 구간에 도착한 prompt 묶음은 한 번의 MCP 입장으로 함께 넘긴다(Claude 는 `admitInput` 한 번, OpenCode 는 앞 프렐류드를 `noReply` 로 본 prompt 보다 앞 id 로 저장하고 본 prompt 는 `promptAsync` 로 넘긴다). 같은 `idempotencyKey`(= 대기 배치 uuid)는 같은 응답을 받고 오류 뒤 키를 비운다. 중단(`interrupt` · `session/cancel`)은 넘기기 전 prompt 만 `-32800`(`retry`)으로 거부하고 넘긴 묶음은 거부하지 않는다.

## 포기한 것

- `user_message` 의 `_meta` 로 요청 키를 되돌려 삽입을 대조하는 비표준 확장은 포기했다 — 0354 는 ACP v2 표준 `session/prompt` 응답의 `messageId` 로 대조한다.
- 이월 프렐류드를 본 프롬프트에 이어 붙인 한 메시지로 합치는 기존 OpenCode 방식은 ACP 의 "다른 제출은 다른 `messageId`" 원칙과 어긋나므로 포기하고, 배치마다 `noReply` 개별 메시지로 분리했다.
- 옛 길(`pushTurn`·`submitInitial`·`sendMessage` 입력)을 이번 턴에 바로 삭제하면 mock·시험 흉내 수십 개를 H5 와 두 번 고쳐야 하므로 `acpPrompt` 표지로 가르고 삭제는 H5 로 미뤘다.

## invariant

- `acp-prompt.ts` 는 하네스 SDK 를 알지 못하며, `acpPromptRequest` ↔ `acpPromptInput` 왕복 동일성과 `createAcpPromptQueue` 의 차례·묶음·키 중복 제거·넘기기 전 취소 경계를 보장한다.
- `SessionRuntime` 은 `acpPrompt` 어댑터에 `openOnly` 로 채널을 열고, prompt 를 보낸 직후(삽입 전) 전달됨을 기록하며, `com.orcinus-orca/unsent` 표지가 있는 거부만 `restart`·`retry`·`failed` 로 처리한다.
- `ClaudeAdapter` 는 요청의 `idempotencyKey` 를 SDK 메시지 `uuid` 로 쓰고 `openOnly` + `promptUuid` 일치 prompt 에만 복구 이력을 붙인다.
- `OpenCode` 채널은 `openOnly` 첫 묶음이 세션을 만든 뒤 이벤트를 읽고, 첫 제출 실패는 스트림 오류(표지 없음)로, 이어지는 턴 실패는 채널 은퇴 + `failed` 로 보고한다.

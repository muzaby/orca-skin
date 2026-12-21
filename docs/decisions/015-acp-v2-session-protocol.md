# ADR-015 — 세션 이벤트는 ACP v2 세션 모델을 따르고, 호스트 간 규약은 Orcinus orca 가 갖는다

- 상태: 채택
- 날짜: 2026-12-11
- 근거 handoff: [0345](../handoff/0345-acp-session-contracts/plan.md)
- 계약: `app/src/shared/acp/v2.ts`(에이전트 포트 값) · `app/src/shared/session-events.ts`(세션 이벤트 이름·ACP 동봉 표) · `app/src/shared/ipc.ts`(`RetiredEventSuccessors` — 옛 종류의 후속)
- 후속: [ADR-030](030-acp-sdk-complete.md)(옛 이벤트 이름 퇴역 대응과 세션 이벤트 전환을 닫는다)

## 문제

- `NormalizedEvent` 하나가 어댑터 출력과 호스트 간 계약(창 `oo:chat:event` · 데이터 호스트 저장)을 겸한다. 정규화 어휘를 바꾸면 두 경계가 함께 흔들린다.
- 턴은 요청마다 연 구간의 타이밍으로 귀속하고, 오귀속을 가드가 막는다(`app/src/agent/features/chat/post-turn.ts`). 하네스가 스스로 넣은 입력·여러 입력을 합친 소비·턴 뒤 백그라운드 일을 이 모델로 표현하기 어렵다.
- 요청 번호 순번과 완료 순서 규칙(HAL3 기반 개선)으로 이를 메우는 설계가 있었으나, 사용자는 ACP v2 세션 모델을 기준으로 다시 설계하기로 했다.

## 결정

1. **하네스 어댑터는 ACP v2 agent 포트로 하네스 입출력을 양방향으로 맡는다.** 입력은 prompt·취소·승인 응답·설정이고, 출력은 삽입(messageId)·세션 상태·메시지·도구 호출·승인 요청이다. 세션 처리기는 ACP v2 client 쪽이고 어댑터 포트만 부른다.
2. **ACP v2 는 에이전트 호스트 안의 에이전트 포트에서만 주 규약이다.** 창 포트·피어 포트·셸 포트는 Orcinus orca 규약이고 ACP 값은 필드로만 싣는다. 호스트 간 메시지의 종류·채널·순서는 ACP 를 따르지 않는다 — renderer·데이터 호스트는 ACP client 가 아니다.
3. **ACP v2 타입은 쓰는 부분만 `app/src/shared/acp/v2.ts` 에 옮긴다.** 원문은 `https://agentclientprotocol.com/protocol/v2/schema.md`(2026-12-11 읽음, protocolVersion 2)이고 생성 원본은 `agentclientprotocol/agent-client-protocol` 의 `schema/v2/schema.json` 이다. 쓰는 메서드·갱신 종류만 옮기고, 옮긴 객체는 스키마의 필드를 이름·선택 여부·null 허용까지 그대로 둔다. 열린 가지(`other`·`unknown`)는 옮기지 않되 ToolKind 의 `other` 는 스키마의 기본 종류라 둔다. 스키마의 1개 이상 배열은 비지 않은 튜플이다. 새 의존성(ACP SDK)은 두지 않는다. — **대체(2026-12-15)**: 타입·메서드 상수·오류는 `@agentclientprotocol/sdk` 에서 가져오고 `v2.ts` 는 그 타입을 좁힌 층이다([ADR-026](026-acp-sdk-adoption.md)).
4. **호스트 간 세션 이벤트 이름은 `SessionEventType`(`app/src/shared/session-events.ts`)이다.** 이벤트마다 실을 수 있는 ACP 값은 `SessionEventAcpValues` 가 정하고, 포트가 낸 값을 고치지 않고 필드로 싣는다. 포트의 모든 갱신 종류는 어느 이벤트엔가 실리고, 이벤트 이름은 ACP 갱신 종류·메서드와 겹치지 않는다. 같은 도구 호출 갱신은 세션의 앞일이면 `session.tool`, 백그라운드 일이면 `session.task` 다. 저장 스트림의 실현과 Orcinus orca 필드 표(`SessionEventOoValues`)는 [ADR-027](027-session-events-storage.md), 창 채팅 통지(`oo:chat:event`)와 화면 수신·Work 구간 id 실현은 [ADR-028](028-session-events-screen.md) 이 갖는다.
5. **`NormalizedEvent` 는 퇴역한다.** 어댑터 출력은 에이전트 포트(ACP v2)가, 호스트 간은 세션 이벤트가 맡는다. 에이전트 호스트가 지금 창·데이터 호스트로 내는 옛 종류마다의 후속은 `RetiredEventSuccessors`(`app/src/shared/ipc.ts`)가 갖고, 새 어휘로 옮기는 handoff 가 옛 종류와 함께 지운다. 그때까지 와이어는 그대로다.
6. **ACP 확장 이름**: `_meta` 키는 `com.orcinus-orca/<이름>`, 사용자 정의 메서드·알림·갱신 종류·열거 값은 `_com.orcinus-orca/<이름>` 이다(앱 id `com.orcinus-orca.app`). 확장 각각의 이름은 하네스 대응을 정하는 handoff 가 이 규칙 안에서 짓는다.
7. **[ADR-012](012-execution-contexts.md) 결정 5(턴 이벤트에 순번을 두지 않는다)는 유지한다.** ACP v2 에도 턴 id 가 없고, 호스트 간 순서·수명 보장은 Orcinus orca 호스트 규약이 갖는다.

### 옛 종류의 후속

정본은 `RetiredEventSuccessors` 다. 에이전트 포트 열은 하네스 신호의 대응 방향이고, 하네스별 확정은 하네스 대응 handoff 가 한다.

| 옛 종류 | 에이전트 포트(ACP v2) | 후속 세션 이벤트 | 후속이 없을 때 사유 |
|---|---|---|---|
| `response.boundary` | — | 없음 | Work 표시 구간은 세션 상태 전이와 `user_message`의 자리로 나타낸다 |
| `session.updated` | `session_info_update` · `config_option_update` | `session.info` | |
| `worktree.preparing` | — | `worktree.progress` | |
| `message.delta` · `message.completed` | `agent_message_chunk` · `agent_message` | `session.message` | |
| `message.reasoning.delta` · `message.reasoning` | `agent_thought_chunk` · `agent_thought` | `session.message` | |
| `message.queued` | client 쪽 보류(`session/prompt` 요청의 `prompt`) | `prompt.queued` | |
| `input.echo` | — | 없음 | 어댑터 안의 삽입 판정 재료라 포트 밖으로 나가지 않는다 |
| `input.received` | `user_message`(출처는 `_meta`) | `session.message` | |
| `session.schedules` | ACP 확장 | `session.schedules` | |
| `message.committed` | `user_message` · `session/prompt` 응답(messageId) | `session.message` · `prompt.accepted` | |
| `message.cancelled` | 요청 취소(-32800) | `prompt.cancelled` | |
| `message.submitted` | — | 없음 | 삽입 전 prompt는 언제든 취소할 수 있어 "전달됨" 상태가 없다 |
| `chat.activity` | — | `session.activity` | |
| `session.compacted` | `compaction_update` · `compaction_summary_chunk` | `session.compaction` | |
| `tool.call.started` · `tool.call.completed` · `tool.call.retracted` | `tool_call_update`(철회는 status `cancelled`) · `tool_call_content_chunk` | `session.tool` | |
| `artifact.published` · `output.captured` | ACP 확장(`output.captured`) | `artifact.published` | |
| `subagent.task` | `subagent_update` | `session.task` | |
| `telemetry` · `error` · `turn.aborted` | `state_update` idle(`stopReason`·`error`) · `usage_update` | `session.state` | |
| `turn.retrying` | `notice` | `session.notice` | |
| `turn.ended` | — | 없음 | Stop hook 신호는 idle 전이가 대신한다 |
| `permission.requested` · `permission.resolved` | `session/request_permission` 요청 · 응답 | `session.permission` | |
| `background.task` · `background.call` · `background.control` | `terminal_update` · `terminal_output_chunk` · `tool_call_update` | `session.task` | |
| `background.snapshot` · `background.connection` | `state_update`의 `background` · `unknown` | `session.state` | |
| `provider.message` | ACP 확장 | 없음 | 원본 보존은 저장 규약의 기록이고 창으로 가지 않는다 |

## 근거

- ACP v2 는 하네스 자체 입력·합친 입력·턴 뒤 백그라운드를 삽입 id(messageId)와 세션 상태(`state_update`)로 표현한다. 타이밍 귀속과 그 가드가 필요 없어진다.
- 호스트 간 규약을 나누면 ACP v2(preview)가 바뀌어도 변경이 에이전트 포트와 그 값을 그리는 자리에서 멈춘다. 호스트 규약은 ACP 에 없는 일 — 창·세션 라우팅, 채널 소유, 저장 응답과 실패 통지, 호스트 재기동 정리, 대기열·프로젝트·worktree·산출물·예약 같은 Orcinus orca 고유 데이터 — 을 맡는다.
- Orcinus orca 는 ACP 값을 만들기만 하고 밖에서 받아 해석하지 않는다. 타입을 옮기면 충분하고 SDK 의존성이 필요 없다.

## 포기한 것

- HAL3 기반 설계(요청 번호 순번 · 완료 result 순서 규칙 · '이어짐' 턴).
- ACP 를 호스트 간(창·피어·셸) 주 규약으로 쓰는 안.
- `NormalizedEvent` 를 이름째 유지하며 확장하는 안.
- ACP SDK 의존성.
- 이벤트별 Orcinus orca 고유 페이로드 필드까지 지금 고정하는 안 — 필드와 채널 전환은 새 어휘로 옮기는 handoff 가, 하네스 신호 ↔ ACP 값 대응과 포트 메서드 묶음은 하네스 대응 handoff 가 정한다.

## invariant

- 에이전트 포트 밖에서 ACP 값은 필드로만 나타난다. 세션 이벤트 이름은 ACP 갱신 종류·메서드와 겹치지 않는다.
- 동봉 표(`SessionEventAcpValues`)는 포트의 모든 갱신 종류를 싣는다.
- 퇴역 대응표(`RetiredEventSuccessors`)는 옛 종류 전부를 칸으로 갖는다.
- `app/src/shared/acp/v2.ts` 와 `app/src/shared/session-events.ts` 는 타입만 낸다(런타임 코드 0).
- 위 셋은 선언 자리의 타입 검사가 강제한다 — 어기면 컴파일되지 않는다.

## 후속

- 발행기 · 에이전트 포트(하네스 대응) · 세션 처리기 · 호스트 간 전환 등 후속 단계는 [보드](../handoff/INDEX.md)가 갖는다. 문서 본문에 코드에서 셀 수 있는 개수를 적지 않는다(`check-doc-inventory`).
- ACP 실제 전송 채택과 경계 어댑터 코드 배치는 보류다.
- 에이전트 호스트 → 셸 수명 이벤트의 이름은 [ADR-029](029-shell-lifecycle-names.md)가 정한다(세션 어휘 `session.busy`·`session.idle`·`session.deleted`).

## 검증

- ACP v2 부분집합 모양: `app/src/shared/acp/v2.contract.test.ts`.
- 세션 이벤트 이름·동봉 표·퇴역 대응표: `app/src/shared/session-events.contract.test.ts`.
- 이 ADR 과 규칙·현재 상태 문서의 경로·링크: `app/scripts/policy/session-protocol-docs.test.ts`.

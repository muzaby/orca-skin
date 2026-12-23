# ADR-019 — 대화 내용과 확장을 ACP v2 내용 갱신으로 보고

- 상태: 수락 (창·영속 전환은 [ADR-027](027-session-events-storage.md) · [ADR-028](028-session-events-screen.md). 결정 5 의 그림자 기록기는 superseded by [ADR-030](030-acp-sdk-connect.md))
- 관련 문서: [통합 설계](../handoff/0351-acp-content-updates/design.md) · [구현 계획](../handoff/0351-acp-content-updates/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-017](017-acp-agent-port.md) · [ADR-018](018-acp-session-processor.md)

## 결정

1. **공통 내용 대응기 한 자리(`app/src/agent/adapters/common/acp-content.ts`)**: 두 채널(`claude`·`opencode`)은 이미 `NormalizedEvent` 를 내므로, 대화 내용(`agent_message_chunk`·`agent_message`·`agent_thought_chunk`·`agent_thought`·`tool_call_update`·`tool_call_content_chunk`·`subagent_update`·`usage_update`·`compaction_update`)과 Orcinus orca 확장은 하네스별 어댑터에서 각자 매핑하지 않고 공통 `createAcpContent` 한 곳에서 `NormalizedEvent` 를 받아 만든다.
2. **하네스 고유 재시도 알림은 각 신호 대응기(`acp-signals.ts`)**: API 재시도는 `NormalizedEvent` 가 아니라 하네스 원 신호(`system/api_retry`, `session.status=retry`)에 실리므로 각 하네스의 신호 대응기가 `notice` 갱신을 만들고 foreground 상태는 `running` 으로 유지한다. `withAcpContent` 는 한 신호 묶음 안에서 내용 갱신을 `ended` 신호보다 먼저 내보낸다.
3. **Orcinus orca 확장은 별도 채널과 `_com.orcinus-orca/` 이름으로 분리(`app/src/agent/adapters/common/acp-extensions.ts`)**: ACP v2 표준에 없는 예약 깨우기(`_com.orcinus-orca/schedules`)와 산출물 포착(`_com.orcinus-orca/output_captured`)은 표준 `AcpClientPort.update` 에 섞지 않고 확장 전용 `AcpClientPort.extension` 으로 라우팅한다. 표시에 필요한 보조 필드는 각 갱신의 `_meta['com.orcinus-orca/<필드>']` 에 원형으로 싣는다.
4. **하위 세션 규약(`subagent:<toolRunId>`)과 처리기 범위(`app/src/agent/features/sessions/acp-session-state.ts`)**: 부모 도구 호출 `X` 안의 일은 하위 세션 `subagent:` 접두 세션(`subagent:X`)으로 보내며, 첫 일 앞에 부모 세션에 `subagent_update` 와 `{ type: 'session' }` 내용 조각을 먼저 내어 소개한다. `createAcpSessionState` 는 `subagent_update` 로 소개된 하위 세션을 기록해 그 하위 세션의 `state_update` 로 채널 foreground 상태나 `endedSegments` 를 흔들지 않는다.
5. **그림자 기록기 무누설 규칙**: `acp-shadow.ts` 는 내용 갱신·확장을 받을 때 갱신 종류와 id·상태 코드 등 메타데이터만 기록하고, 본문·도구 입출력·제목 원문·예약 프롬프트·산출물 경로는 로그에 남기지 않는다.

## 포기한 것

- 하네스 SDK 원시 스트림에서 ACP 내용 갱신을 직접 직역하는 설계는 두 하네스 사이 의미 분기와 중복 구현이 커져 포기했다.
- 확장 갱신을 표준 `update` 메서드에 유니온으로 합쳐 전달하는 안은 표준 ACP v2 클라이언트 계약을 흐려 `extension` 메서드로 분리했다.
- `opencode/v1/channel.ts` 종료 시점(`activity.finish()`)의 사용량 이벤트까지 0351 배선에 넣는 일은 `state_update(idle)` 뒤에 `usage_update` 를 두지 않기 위해 미루고 루프 안 `mapped.events` 만 연결했다.

## invariant

- `acp-content` 는 어댑터·하네스 SDK 를 import 하지 않으며 순수하게 `NormalizedEvent` 와 상태(`open`, `announced`, `toolSession`, `toolTitle`)만으로 갱신을 결정한다.
- 열린 `messageId` 는 같은 세션·종류의 조각과 완성을 잇고, 완성·사용량·오류·중단에서 비워져 다음 응답 조각에 재사용되지 않는다.
- `createAcpSessionState` 의 `foreground` 와 `endedSegments` 는 채널 세션의 `state_update` 만 반영하며, `subagent:` 하위 세션 상태 갱신과 `extension` 알림은 안쪽 클라이언트로 전달만 한다.
- `acp-shadow.ts` 의 `acp.update` 로그에는 대화 내용·인자·출력·원문 문자열이 들어가지 않는다.

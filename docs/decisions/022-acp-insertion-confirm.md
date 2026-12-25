# ADR-022 — 사용자 메시지 확정을 하네스 삽입(`user_message`) + prompt 응답 `messageId` 로 전환한다

- 상태: 수락 (처리기 삽입 표지·대조 · 조정자 확정 전환 완료, 어댑터 echo 생산 삭제·하네스 입력 기록 이전은 후속 H5)
- 관련 문서: [통합 설계](../handoff/0351-acp-content-updates/design.md) · [구현 계획](../handoff/0354-acp-insertion-confirm/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-017](017-acp-agent-port.md) · [ADR-018](018-acp-session-processor.md) · [ADR-021](021-acp-prompt-submission.md)

## 결정

1. **확정 원천 = 하네스 삽입 + ACP 표준 대조 (`app/src/agent/features/sessions/session-runtime.ts`)**: 포트 prompt 어댑터(Claude·OpenCode)의 사용자 메시지 확정은 어댑터 echo 나 첫 모델 출력이 아니라 하네스의 삽입(`user_message`)과 `session/prompt` 응답의 `messageId` 대조로 정한다. 처리기는 채널마다 `InsertionCorrelation` 을 두고, 처리기가 보낸 prompt 의 응답 `messageId` 와 삽입을 대조한다.
2. **삽입 관찰과 삽입 자리 표지 (`app/src/agent/features/sessions/acp-session-state.ts` · `session-runtime.ts`)**: `createAcpSessionState` 는 채널 세션의 출처 `_meta` 없는 `user_message`(하위 세션·하네스 입력 제외)를 받은 그 자리에서 `onInserted` 를 부른다. 처리기는 같은 하네스 신호의 배치보다 앞에 표지(`Frame.pushPending`, 프레임 밖이면 적체 `pending`)를 세우고, 표지가 응답 `messageId` 로 배치를 찾을 때까지 뒤 이벤트를 기다린다(응답이 먼저 와도 같은 자리). 처리기 prompt 가 모두 끝났는데 짝이 없거나 채널이 내려가면 표지는 아무것도 내지 않으며, 취소 잔여 버림(`draining`) 중의 삽입은 버린다.
3. **확정 신호 모양 유지와 어댑터 echo 차단 (`session-runtime.ts`)**: 표지가 풀리면 지금 확정 신호와 같은 `input.echo`(`uuid` = 대기 배치 키 · `nativeMessageId` = 삽입 `messageId`)를 내고, 포트 어댑터가 스스로 낸 `input.echo` 는 `routeBatch` 에서 버린다. 새 이벤트 종류를 더하지 않는다(0345 퇴역 대응표 계약 보존).
4. **턴 조정자 확정 전환 (`app/src/agent/features/chat/turn-coordinator.ts`)**: `CoordinatorRuntime.confirmsByInsertion` 이 참인 런타임(포트 prompt 어댑터)에서는 첫 모델 출력으로 대기 배치를 확정하지 않는다(응답 경계 판정은 유지). 새 세션의 첫 입력처럼 `session.updated` 보다 먼저 온 확정 신호는 보류했다가 세션 확정 직후 적용해 다음 이벤트 앞에서 커밋한다. `confirmsByInsertion` 이 없는 런타임(개발 모드 `MockAdapter` · 시험 흉내)은 지금 확정 길을 유지한다.

## 포기한 것

- `user_message` 의 `_meta` 로 대기 배치 키를 되돌려 대조하는 비표준 확장은 포기했다 — ACP v2 표준 `session/prompt` 응답의 `messageId` 만 사용한다.
- 새 확정 이벤트 종류를 추가하는 안은 0345 보호 계약(이벤트 종류 고정)과 충돌하므로 포기하고 기존 `input.echo` 모양을 처리기가 생산한다(세션 이벤트로의 이전은 H5).
- 어댑터 내부의 `input.echo` 생산 코드와 `MockAdapter` 지금 길의 즉시 삭제는 H5 와 중복 작업을 피하기 위해 미뤘다 — 처리기의 `acpPrompt` 분기 한 줄로 격리한다.

## invariant

- `acp-session-state.ts` 는 채널 세션의 출처 `_meta` 없는 `user_message` 만 `onInserted` 로 관찰한다(하위 세션 · 출처 있는 하네스 입력 제외).
- `session-runtime.ts` 는 포트 어댑터의 `input.echo` 를 버리고 삽입 표지 + prompt 응답 `messageId` 대조로만 `input.echo`(`uuid` = 배치 키 · `nativeMessageId` = `messageId`)를 낸다. 표지는 같은 하네스 신호의 배치보다 앞에 서고, 짝 없는 표지·채널 회수 시 아무것도 내지 않는다.
- `turn-coordinator.ts` 는 `confirmsByInsertion` 런타임에서 첫 모델 출력으로 확정하지 않으며, `session.updated` 이전 확정 신호는 세션 확정 뒤 다음 이벤트 앞에서 커밋한다.

## 후속

- [0364](../handoff/0364-processor-session-events/plan.md)가 확정 신호의 모양을 바꿨다 — 처리기는 `input.echo` 대신 삽입 표지 `processor.inserted`(같은 `uuid` · `nativeMessageId`)를 턴에 넘긴다. 대조 규칙과 자리는 그대로다.
- 처리기가 어댑터의 옛 이벤트를 읽지 않으므로 echo 를 버리는 규칙은 없어졌고, 위의 `session.updated` 자리는 확정 패치를 실은 `session.info` 다.

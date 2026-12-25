# ADR-017 — 어댑터 채널은 ACP v2 agent 포트로 입력·상태를 맡고, 세션 처리기는 그 갱신을 기록만 한다

- 상태: 채택 (일부 superseded by [ADR-030](030-acp-sdk-connect.md) — 결정 1 의 포트 묶음은 SDK 연결이, 결정 8 의 그림자 기록기는 삭제가 대신한다)
- 날짜: 2026-12-11
- 근거 handoff: [0347](../handoff/0347-acp-agent-port/plan.md) · 하네스 대응 분할 [0348](../handoff/0348-opencode-acp-port/plan.md)
- 계약: `app/src/agent/adapters/common/acp-port.ts`(포트·확장 키·오류 코드) · 수명 기계 `app/src/agent/adapters/common/acp-lifecycle.ts` · Claude 대응 `app/src/agent/adapters/claude/acp-signals.ts` · 그림자 기록기 `app/src/agent/features/sessions/acp-shadow.ts`
- 상위 결정: [ADR-015](015-acp-v2-session-protocol.md) (ACP v2 는 에이전트 포트에서만 쓴다) · [ADR-016](016-session-publisher.md) (세션 이벤트 출구 하나)

## 문제

- 세션 처리기는 턴 프레임의 끝 이벤트로 구간을 자르고 출력의 주인을 추측했다. 하네스가 입력을 접거나 스스로 응답을 시작하면 프레임과 입력의 대응이 어긋났다.
- 하네스는 삽입·상태 신호를 이미 주지만 어댑터가 ACP v2 값으로 내지 않아, 세션 처리기가 쓸 포트가 없었다.
- 두 하네스(Claude SDK · OpenCode 서버)는 신호 모양이 다르다. 규칙을 하네스마다 따로 두면 삽입 1회·상태 전이 규칙이 갈라진다.

## 결정

1. **포트 묶음**: 에이전트 쪽 `prompt`·`cancel`(`LiveTurn.acp`), client 쪽 `update`(`TurnRequest.acpClient`). `session/request_permission`·`session/set_config_option`·내용 갱신 값은 H3b 가 더한다.
2. **수명 규칙은 한 곳**: `acp-lifecycle.ts` 가 ACP v2 prompt lifecycle 을 갖는다. 하네스별 대응(`claude/acp-signals.ts`, 0348 의 `app/src/agent/adapters/opencode/v1/acp-signals.ts`)은 신호만 만들고 상태를 갖지 않는다.
3. **삽입**: messageId 마다 `user_message` 한 번, 그 뒤 prompt 응답. 넘긴 입력만 삽입으로 본다(Claude: 넘긴 uuid 가 main 프레임 목록에 처음 보일 때).
4. **상태**: foreground 는 idle → running → requires_action → running → idle. 같은 상태는 다시 내지 않는다. requires_action 은 main 승인이 사용자 응답을 기다리는 동안만이다(하위 에이전트 승인은 상태를 바꾸지 않는다).
5. **cancel**: 그 구간의 끝은 오류여도 `cancelled` 이고 오류 객체를 싣지 않는다. idle 에서 온 cancel 은 흔적을 남기지 않는다. 하네스가 받아 둔 미삽입 입력은 철회하지 않는다 — 하네스가 삽입하면 messageId 로 응답한다.
6. **확장 이름**: 하네스가 스스로 넣은 입력의 `user_message._meta["com.orcinus-orca/origin"]` = `ReceivedMessageOrigin`. Orcinus orca 가 넘긴 입력에는 싣지 않는다.
7. **오류 코드**: -32800 요청 취소(채널 닫힘) · -32602 잘못된 인자(text 블록 밖) · -32603 내부 오류(하네스 실패 끝 · 넘기지 못함).
8. **그림자 단계**: 세션 런타임은 spawn 요청에 `acpClient` 를 싣는다. 기본은 그림자 기록기로, `acp.update` info 로그(종류·상태·끝 이유·messageId·출처 종류)만 남기고 본문은 기록하지 않는다. `NormalizedEvent` 출력·`pushTurn`·`interrupt` 동작은 그대로다.
9. **Claude 대응 근거**: 실측(0347 plan §8 표 M, 번들 CLI 2.1.337)에서 삽입 uuid 는 init·status·stream_event·assistant·result 의 `user_message_uuids` 에 실린다. 접힌 입력은 다음 status 목록에서 알 수 있다. 중단 끝은 `terminal_reason` aborted* 로 안다.
10. **OpenCode 대응 근거**: 넘긴 messageID 의 사용자 메시지 저장이 삽입이고, root `session.status` busy 가 running, idle 이 끝이다(0348 이 구현한다).

## 포기한 것

- 실행 중 입력을 보류할지 조향할지, 즉시 보내기 정책 — H4 사용자 결정으로 남긴다. 지금은 받는 즉시 하네스에 넘긴다.
- ACP 실제 전송(stdio·네트워크) — 포트는 프로세스 안에서만 쓴다.
- 미삽입 입력의 철회 — 공개 SDK 에 큐 철회 API 가 없다(`cancel_async_message`·`cancel_queued` 는 내부 제어 요청이다). ACP 의 "미삽입 prompt 는 -32800" 과 이 경계가 다르다.
- 하위 에이전트·AskUserQuestion·계획 검토의 ACP 표현 확정 — H3b 권장안(D-016)으로 남긴다.

## invariant

- 같은 messageId 의 `user_message` 는 한 번이며, 그 삽입이 같은 messageId 의 prompt 응답보다 먼저다.
- 하나의 foreground 구간마다 running 과 idle 이 각각 최대 한 번이다(같은 상태 반복 없음).
- cancel 요청 뒤의 구간 끝은 `cancelled` 이고 오류 객체가 없다.
- 세션 id 를 정하기 전의 갱신은 버리지 않고 정하는 순간 순서대로 보낸다.
- 채널이 닫히면 삽입을 기다리던 prompt 는 -32800 으로 끝나며, 수명 기계는 이후 신호를 버린다.
- client 가 던져도 채널은 멈추지 않는다.
- 그림자 기록기는 입력 본문을 로그에 싣지 않는다.

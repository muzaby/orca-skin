# ADR-027 — 턴 저장 스트림의 페이로드는 세션 이벤트이고, ACP 값은 처리기가 받은 갱신 그대로 싣는다

- 상태: 수락 (H5 1단계 저장 쪽 완료; 화면 중계·Work 구간 기준 전환은 2단계, 셸 이름은 3단계, 짝 장치·옛 이름 제거와 SDK 연결은 4단계 — SDK 연결은 [ADR-030](030-acp-sdk-connect.md))
- 날짜: 2026-12-16
- 관련 문서: [구현 계획](../handoff/0359-session-events-storage/plan.md) · [H5 시리즈 설계](../handoff/0359-session-events-storage/design.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md)(결정 4 의 저장 쪽 실현) · [ADR-016](016-session-publisher.md) · [ADR-026](026-acp-sdk-adoption.md) · [ADR-028](028-session-events-screen.md)(2단계 창·Work 구간 id 전환)

## 문제

- 피어 포트 턴 저장 스트림(`turn.event` 등, `app/src/node/shared/peer-protocol.ts`)이 옛 이벤트(`NormalizedEvent`)를 싣고 데이터 호스트 기록기(`app/src/data/features/history/writer.ts`)가 그 옛 이벤트를 읽었다.
- 한편 ACP v2 갱신은 어댑터에서 세션 처리기 client 로도 따로 흘러 같은 사실이 두 표현으로 다녔다.

## 결정

1. **세션 이벤트 타입과 Orcinus orca 필드 표**: `app/src/shared/session-events.ts` 에 `SessionEvent<T>`(`{ type, sessionId, acp?, oo? }`)와 `SessionEventOoValues` 를 둔다. `oo` 칸은 ACP 값과 그 `_meta` 에 없는 값(메시지 묶음 키 `messageKey` · 끝 상태 `cancelled` 의 `isError` · 질문 답 `askAnswer` · 처리기 정착 `settled` · Work 응답 구간 `responseBoundary` · 턴 실패 영수증 · 계획 검토 · 세션 패치 · 백그라운드 정착 알림 · 담은 출력)만 갖는다.
2. **저장 스트림의 ACP 값은 처리기가 받은 갱신 그대로**: 저장 송신기(`app/src/agent/app/agent-host/persistence-sender.ts`)는 처리기(`app/src/agent/features/sessions/session-runtime.ts`)가 `takeAcp` 로 건네준 `session/update` 를 고치거나 새로 만들지 않고 받은 차례대로 `SessionEvent.acp` 에 싣는다. `sessionId` 는 갱신의 세션(하위 세션 포함)이고, 메시지 묶음 키는 그 갱신의 원천 옛 이벤트 키다.
3. **피어 포트 F1 봉투 유지, 이벤트 키는 `event`**: `turn.event` · `turn.artifactEvent` · `turn.failureEvent` 의 페이로드 키는 `event`(세션 이벤트)이며 `ev` 를 싣지 않는다. `turn.begin` · `turn.commitUser` · `turn.askAnswers` · `turn.end` · `provider.event` 는 그대로 둔다.
4. **기록기는 세션 이벤트를 직접 읽고 DB 형식은 유지한다**: 데이터 호스트 수신기(`app/src/data/app/data-host/persistence-receiver.ts`)는 `usage_update` 의 `_meta` 사용량을 이력 마감보다 먼저 집계에 넘기고, 기록기(`app/src/data/features/history/writer.ts`)는 세션 이벤트를 직접 읽어 지금과 같은 `DbQueries` 메서드로 같은 DB 행을 쓴다. 응답 마감은 채널 세션의 `state_update` idle(끝 사유 있음)이다.
5. **Work 응답 구간(1단계 배치)**: 1단계에서는 조정자가 정한 구간을 ACP 없는 `session.state` 의 `oo.responseBoundary` 로 싣는다. 상태 전이(`running → idle`) 기준 전환은 2단계에서 화면과 함께 옮기고 기록기는 그대로 둔다.
6. **단일 원천·골든 대조**: `app/scripts/e2e/session-events-storage.test.ts` 가 기준 트리와 같은 DB 행을, `app/scripts/e2e/session-events-source.test.ts` 가 처리기 client 가 받은 ACP 열과 저장 프레임 ACP 열의 일치를 잠근다.

## 짝 장치

- 1~3단계 동안 화면 중계는 옛 이벤트를 쓰고 저장 스트림은 처리기가 받은 ACP 갱신을 쓴다. 둘이 같은 어시스턴트 메시지 묶음 키를 쓰도록 `app/src/agent/adapters/common/acp-content.ts` 가 내용 갱신마다 원천 어댑터 출력을 약참조로 달고(`acpSourceOf`, ACP 값에는 싣지 않음), `app/src/agent/features/sessions/session-runtime.ts` 가 받은 갱신을 모아 송신기가 옛 이벤트를 낼 때 `takeAcp` 로 꺼낸다.
- 이 짝 장치는 과도기 장치이며 **4단계**에서 옛 이벤트 출력과 함께 지운다.
- 4단계의 [0364](../handoff/0364-processor-session-events/plan.md)가 짝 장치를 지웠다. 처리기가 ACP 갱신으로 세션 이벤트를 만들어 창과 저장이 같은 이벤트를 쓴다. 어댑터의 옛 이벤트 출력은 [0365](../handoff/0365-acp-only-adapter-output/plan.md)가 지운다.

## 포기한 것

- **기록기 앞 해석기(세션 이벤트 → 옛 입력)**: 기록기를 4단계에서 다시 써야 하므로 두 번 일하지 않기 위해 기각했다.
- **송신기에서 옛 이벤트로 ACP 값을 다시 조립하기**: ACP 생산자가 두 곳이 되어 파편화되므로 기각했다.
- **1단계에서 Work 응답 구간 기준 전환**: 턴 실패 영수증이 구간 id 를 참조하므로 화면·저장·영수증이 같은 기준을 쓰도록 2단계로 옮겼다.

## invariant

- `turn.event` · `turn.artifactEvent` · `turn.failureEvent` 페이로드에는 `event`(`SessionEvent`)만 있고 `ev` 가 없다.
- 저장 프레임이 실은 `{ sessionId, acp }` 열은 처리기 client 안쪽이 받은 `{ sessionId, update }` 열과 값·차례가 같다(흡수 이벤트의 짝 제외).
- 기록기는 세션 이벤트를 직접 소비해 기존 DB 스키마와 같은 행을 쓰며, 새 DB 메서드를 추가하지 않는다.
- `app/src/shared/session-events.ts` 는 타입만 내고, `SessionEventOoValues` 는 ACP 값과 `_meta` 에 없는 Orcinus orca 고유 필드만 갖는다.

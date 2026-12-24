# ADR-028 — 창 채팅 통지(`oo:chat:event`)의 페이로드는 세션 이벤트이고, 화면은 ACP 상태 갱신과 삽입으로 턴·버블·구간을 정한다

- 상태: 수락 (H5 2단계 화면 쪽 완료; 셸 이름은 3단계, 백그라운드 채널·짝 장치·옛 이름 제거와 SDK 연결은 4단계 — SDK 연결은 [ADR-030](030-acp-sdk-connect.md); 일부 superseded by [ADR-031](031-send-progress.md) — 진행 표시의 시작과 `running` 전의 끝)
- 날짜: 2026-12-16
- 관련 문서: [구현 계획](../handoff/0360-session-events-screen/plan.md) · [H5 시리즈 설계](../handoff/0359-session-events-storage/design.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md)(결정 4 의 창 쪽 실현) · [ADR-016](016-session-publisher.md) · [ADR-019](019-acp-content-updates.md) · [ADR-027](027-session-events-storage.md)

## 문제

- 1단계([ADR-027](027-session-events-storage.md)) 뒤 저장 스트림은 세션 이벤트를 읽지만, 창 채팅 통지(`oo:chat:event`)는 여전히 옛 이벤트(`NormalizedEvent`)를 실었다.
- 화면(`app/src/renderer/src/features/chat/store/chatStore.ts` · `app/src/renderer/src/features/chat/reducer/chatReducer.ts`)은 첫 모델 출력으로 턴을 열고, 사용량·중단·실패 영수증 셋으로 턴을 닫으며, 낙관 커밋(0068)과 조정자 자체 구간(`response.boundary`)에 의존해 진행·버블 자리·끝·Work 구간을 추측했다.

## 결정

1. **창 채팅 통지(`oo:chat:event`)의 페이로드는 세션 이벤트(`SessionEvent`)다**: `app/src/agent/app/agent-host/persistence-sender.ts` 는 저장과 같은 세션 이벤트(처리기가 받은 ACP 갱신과 저장 `oo`)에 화면 전용 값만 `oo` 에 더해 창으로 중계한다. `app/src/shared/session-events.ts` 의 `SessionEventOoValues` 에 화면 칸(메시지 묶음 키 출처 · 확인된 산출물 참조 · 승인 · 재시도 알림 · 활동 · prompt 수명 · worktree 준비)을 더하고, `session.state` 의 `responseBoundary` 는 지운다. 후계가 없는 `message.submitted` · `turn.ended` · `input.echo` · `response.boundary` 는 창으로 보내지 않는다.
2. **화면은 ACP 값을 고치지 않고 직접 읽는다**: `app/src/renderer/src/features/chat/store/chatStore.ts` 와 `app/src/renderer/src/features/chat/reducer/chatReducer.ts` 는 세션 이벤트를 직접 소비한다(세션 이벤트 → 옛 이벤트 해석기를 두지 않는다). 진행·끝·구간·삽입 판정은 순수 모듈 `app/src/renderer/src/features/chat/lib/sessionEventState.ts` 로 모은다.
3. **진행 = `running`·`requires_action`, 끝 = `idle` 하나**: 채널 세션의 `state_update` `running`·`requires_action` 이 진행을 켜고, 끝 사유(`stopReason`)가 있는 `state_update` `idle` 하나가 진행을 닫는다. 첫 모델 출력 · 사용량(`usage_update`) · 실패 영수증 · 하위 세션 상태 · 끝 사유 없는 상태 갱신은 진행을 바꾸지 않는다. 채널을 내릴 때도 수명 기계의 `idle(cancelled)` 이 처리기에 먼저 닿아 저장·화면의 끝은 언제나 `idle` 이다.
4. **보낸 직후는 보류 버블, 삽입 확인(`prompt.accepted`)이 정식 버블**: 유휴·새 대화에서 보낸 메시지는 제자리에 보류(`pending: true`, 진행 꺼짐)로 바로 서고(랜딩 → 대화 전환 즉시 · 위치 이동 없음), 처리기가 삽입을 확인한 `prompt.accepted` 에서 같은 자리의 정식 버블이 된다. 응답 중 입력은 대기 줄에 있다가 `prompt.accepted` 차례에 버블이 선다.
5. **Work 응답 구간 = `running → idle`, 구간 id 는 ACP 확장(`com.orcinus-orca/segment`)**: `app/src/agent/adapters/common/acp-lifecycle.ts` 는 `idle → running` 마다 새 구간 id 를 정해 그 구간의 `state_update`(`running` · 끝 `idle`) `_meta` 에 `com.orcinus-orca/segment` 키로 싣는다([ADR-019](019-acp-content-updates.md) 확장 규칙). 승인 대기 왕복과 목록 갱신은 구간 id 를 바꾸지 않는다. 시작 조각은 구간의 첫 채널 표시 내용 앞에, 끝 조각은 구간의 마지막 어시스턴트 메시지 끝에 쓰고, 끝 결과는 `idle` 끝 사유(`cancelled → aborted`, `error → failed`, 그 밖 → `ended`)로 정한다(`app/src/shared/session-segment.ts`). 저장(`writer.ts`)과 화면이 같은 규칙을 쓰고, 턴 실패 영수증의 `responseBoundaryId` 도 이 구간 id 다.
6. **골든·단일 원천 잠금**: `app/scripts/e2e/session-events-screen.test.ts` 가 기준 트리와 같은 화면 대화 결과를, `app/scripts/e2e/session-events-screen-source.test.ts` 가 창·처리기·저장 ACP 열의 일치를 잠근다.

## 포기한 것

- **창 앞 해석기(세션 이벤트 → 옛 이벤트)**: 4단계에서 화면을 다시 써야 하므로 기각했다.
- **0068 낙관 커밋과 조정자 자체 구간(`boundariesByUser` · `response.boundary`)**: 삽입 확인(`prompt.accepted`)과 수명 기계 구간 id(`com.orcinus-orca/segment`)로 대체했다.
- **백그라운드 채널(`oo:chat:background-event`) · `provider.event` · 옛 이름 제거**: 4단계로 미룬다.

## invariant

- `oo:chat:event` 로 나가는 모든 프레임은 `SessionEvent`(`SessionEventType` 중 하나)이며 옛 이벤트를 보내지 않는다.
- 창 프레임이 실은 `{ sessionId, acp }` 열은 처리기가 받은 `{ sessionId, update }` 열 및 저장 프레임의 열과 같다.
- 화면의 진행(`inflight`)은 채널 세션 `state_update` 의 `running`·`requires_action` 과 끝 사유 있는 `idle` 만으로 전이한다.
- Work 구간의 시작·끝과 턴 실패 영수증의 `responseBoundaryId` 는 수명 기계가 `com.orcinus-orca/segment` 로 실은 구간 id 하나를 공유한다.

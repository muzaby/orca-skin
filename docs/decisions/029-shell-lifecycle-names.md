# ADR-029 — 셸 수명 이벤트는 세션 어휘(`session.busy`·`session.idle`·`approval.pending`·`session.deleted`·`harness.exited`)로 짓고, lease 의미와 셸 상태 전이는 그대로 둔다

- 상태: 수락 (H5 3단계. 창 채팅 `turn.ended`(옛 이벤트, 4단계)와 OpenCode SDK 의 `session.idle`(외부 이벤트)은 범위 밖)
- 날짜: 2026-12-17
- 관련 문서: [구현 계획](../handoff/0361-shell-lifecycle-names/plan.md) · [H5 시리즈 설계](../handoff/0359-session-events-storage/design.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md)(세션 이벤트 어휘의 근거) · [ADR-027](027-session-events-storage.md) · [ADR-028](028-session-events-screen.md)

## 문제

- 1·2단계([ADR-027](027-session-events-storage.md) · [ADR-028](028-session-events-screen.md)) 뒤 저장과 창 통지는 세션 어휘를 쓰는데, 에이전트 호스트 → 셸 수명 이벤트만 옛 턴 어휘(`turn.started` · `turn.ended` · `session.ended`)로 남았다.
- `turn.ended` 는 창 채팅(옛 이벤트)과 OpenCode SDK(`session.idle`)에도 같은 문자열이 있으나 다른 계약이다. 이름이 같다는 이유로 함께 바꾸지 않는다.

## 결정

1. 셸 수명 이벤트는 `session.busy` · `session.idle` · `approval.pending` · `session.deleted` · `harness.exited` 다. 스키마는 `app/src/shared/host-protocol.ts` 의 `LifecycleEventSchema` 다.
2. 이름만 바꾼다. `turn.started` → `session.busy`, `turn.ended` → `session.idle`, `session.ended` → `session.deleted`. `approval.pending` · `harness.exited` 는 그대로다.
3. lease 의미를 그대로 둔다. lease 집합에 세션(확정 전에는 논리 키)이 들어오면 `session.busy`, 빠지면 `session.idle` 이다. 승격은 새 식별자의 `session.busy` 가 옛 식별자의 `session.idle` 보다 먼저다(`app/src/agent/app/agent-host/lifecycle-emitter.ts`).
4. 에이전트 방출기의 세션 폐기 진입점은 `sessionEnded` 에서 `sessionDeleted` 로 맞춘다. 이름과 이벤트가 같은 말을 쓴다.
5. 셸 상태 전이(`app/src/main/app/shell/lifecycle-state.ts`)는 바꾸지 않는다. 업데이트 재시작 게이트와 트레이 종료 판정이 보는 활성·승인 대기·실패 표시는 기준 트리와 같다.
6. 옛 이름은 받지 않는다(fail-closed). 두 호스트와 셸은 한 빌드로 나가고, 수명 이벤트는 저장되지 않는다.

## 포기한 것

- **옛 이름 호환 읽기**: 스키마가 옛 이름과 새 이름을 함께 받는 안. 한 빌드 안에서만 오가므로 얻는 것이 없고, 옛 이름이 남으면 정본이 흐려진다.
- **셸 상태 기계의 재설계**: 이름 바꿈만으로 충분하다. 전이 규칙까지 바꾸면 동작 보존을 증명하기 어렵다.
- **창 채팅 `turn.ended` 와 OpenCode `session.idle` 의 동시 정리**: 다른 계약이다. 창 채팅은 4단계에서, OpenCode 는 외부 SDK 계약이라 그 자리에서 다룬다.

## invariant

- 셸이 받는 수명 이벤트 종류는 결정 1의 목록뿐이고, 각각 비지 않은 세션 id 를 싣는다. 옛 이름(`turn.started` · `turn.ended` · `session.ended`)은 스키마가 거부한다.
- 같은 lease 변화에서 `session.busy` 는 `session.idle` 보다 먼저 나간다. 승격 중 셸의 활성 턴 수는 0 을 지나지 않는다.
- `session.deleted` 는 그 세션의 활성·승인 대기·실패 표시를 모두 지운다. 모르는 세션이면 상태가 바뀌지 않는다.
- 셸 상태 전이는 기준 트리와 같다(`app/src/main/app/shell/lifecycle-state.names.test.ts`).

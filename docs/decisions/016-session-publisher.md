# ADR-016 — 세션 이벤트는 세션 발행기 한 곳으로 나가고, 세션 순서는 세션 범위의 줄이 지킨다

- 상태: 채택
- 날짜: 2026-12-11
- 근거 handoff: [0346](../handoff/0346-session-publisher/plan.md)
- 계약: `app/src/agent/contracts/session-publisher.ts`(발행 경로 · 단계 타입) · 구현 `app/src/agent/features/sessions/session-publisher.ts` · 조립 `app/src/agent/app/agent-host/bootstrap.ts`
- 출구 시험: `app/scripts/policy/session-event-exits.test.ts`(에이전트 호스트 소스의 세션 이벤트 출구 전수 스윕)

## 문제

- 에이전트 호스트가 세션 이벤트를 내는 출구가 여럿이었다 — 버스 `turn.event` 방출 3곳, 버스 구독 3곳, 턴 sink `forward` 3곳과 `relay` 2곳, 창으로 바로 보내는 직접 전송 12곳. 저장 순서·제목 트리거·중계 순서가 각 출구에 흩어져, 한 출구를 바꾸면 다른 출구의 순서 불변식이 함께 흔들렸다.
- 같은 세션의 턴 하나가 산출물 확인(저장 응답)을 기다리는 동안 그 세션의 다음 턴 이벤트가 먼저 창에 닿을 수 있었다. 대기 줄이 턴 단위라 다른 턴의 기다림이 세션 순서를 지키지 못했다.
- 턴이 세션 id를 얻어 세션을 옮기면(`rebind`) 옛 줄에 남은 이벤트가 기다릴 턴 없이 멈췄다.

## 결정

1. **에이전트 호스트의 세션 이벤트 출구는 발행기 하나다.** `createSessionPublisher` 가 `publish({ route, … })` 를 노출하고, 호출자는 경로만 고른다. 버스(`TypedBus`·`contracts/bus-events.ts`)와 턴 sink `TurnEventSink` 는 지운다. `TurnEmit` 타입만 발행기 계약으로 옮긴다.
2. **경로마다 단계가 정해져 있다.** `turn`(저장 송신 → 제목 → 세션 순서 중계), `relay`(세션 순서 중계), `direct`(창으로 바로), `background`(백그라운드 방송). 조립(`bootstrap.ts`)이 단계 함수를 주입해 발행기를 만든다 — 기능 슬라이스는 저장 송신기를 import 하지 않는다.
3. **세션 순서.** 같은 세션의 어느 턴이든 산출물 확인을 기다리면 그 세션의 뒤 중계는 받은 순서대로 기다린다. 세션 키는 `turn.dbSessionId`이고, 아직 없으면 그 턴이다. 세션 id가 정해지면 기다림과 줄 선 이벤트를 세션 줄로 옮긴다. 실패한 턴은 기다림에서 빠지고 자기 줄 선 이벤트는 버린다.
4. **턴이 세션을 옮기면 옛 줄도 푼다.** `rebind(turn, from)` 은 기다림·줄 선 이벤트를 새 줄로 옮긴 뒤 `drain(from)` 으로 옛 줄을 비운다.
5. **저장 송신 예외는 턴 실패로 전파하고, 나머지 단계 예외는 격리한다.** 저장 송신의 예외는 발행 호출자에게 그대로 간다. 제목·중계·바로 보냄·방송의 예외는 발행기가 `session.publisher.stage-failed`(warn)로 보고하고 계속한다.
6. **관찰 API는 이번에 두지 않는다.** hook 관찰 단계는 후속 handoff가 발행기 마지막 단계로 붙인다(ADR-014). 발행하는 이벤트의 이름과 ACP 값은 [ADR-015](015-acp-v2-session-protocol.md)를 따르고, 발행기는 그 값을 고치지 않고 싣는다.

## 포기한 것

- **0344 안(턴 번호 순번 기반 순서 줄).** 순번을 두면 창 이벤트 번호 계약이 생기고, ADR-012 결정 5(턴 이벤트에 순번을 두지 않는다)와 충돌한다.
- **관찰 API를 지금 두기.** 소비자가 없는 계약 표면은 두지 않는다(`shared/ipc.ts` 주석 규칙 · 0204).
- **백그라운드 세션 줄.** 백그라운드 갱신은 저장을 확인한 뒤 공개하는 기존 동작을 유지하고, 세션 줄 대상에 넣지 않는다.
- **버스 유지와 출구 이름만 통일.** 출구가 둘이면 순서를 한곳에서 지킬 수 없다는 점에서 버스를 남기는 안을 택하지 않았다.

## invariant

- 에이전트 호스트에서 세션 이벤트를 창이나 저장 송신기로 내는 코드는 발행기를 거친다 — `session-event-exits.test.ts` 가 출구를 전수로 센다.
- 한 세션의 `relay` 경로 이벤트는 산출물 확인을 기다리는 앞선 턴이 있으면 그 뒤에 나간다.
- 저장 송신은 중계보다 먼저다 — 중계는 저장 응답을 기다리지 않지만, 저장 실패는 그 턴을 오류로 끝낸다.
- 제목 트리거는 중계 전에 일어난다(`host-assemblies-order.test.ts`).
- `rebind` 뒤 옛 세션 줄에는 대기 이벤트가 남지 않는다.

## 근거

- 출구 전수 스윕(`session-event-exits.test.ts`)이 발행 호출 위치를 §10 표와 맞춘다 — 출구 추가가 표 갱신 없이는 통과하지 않는다.
- `session-publisher.stages.test.ts` 가 경로별 단계 순서와 격리 규칙을 잠근다.
- 설계 대조 중 `rebind` 의 옛 줄 누수가 재현되어(AT-01) 옛 줄을 푸는 규칙을 추가했다(D-013).

## 검증

- 단계·순서·격리: `app/src/agent/features/sessions/session-publisher.stages.test.ts`, `app/src/agent/app/agent-host/session-order.test.ts`
- 출구 전수: `app/scripts/policy/session-event-exits.test.ts`
- 이 문서와 현재 상태 문서의 대조: `app/scripts/policy/session-publisher-adr.test.ts`

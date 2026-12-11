# Plan — 0344-session-publisher

> **대체 종료 (2026-12-11).** 사용자 결정으로 hook 시스템의 토대를 ACP v2 기준 세션 모델로 다시 설계한다(HAL3 기반 안은 폐기). 이 plan의 전제(D-003 호스트 전역 순번 · D-004 버스 유지 · D-006 창 계약 불변)가 바뀌어 구현하지 않고 기록으로만 남는다. 출구 단일화는 새 시리즈의 H2(세션 발행기)가 잇고, 시리즈 H1~H8은 [보드](../INDEX.md)의 `## 새 handoff 후보` 표에 있다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0344-session-publisher` |
| 작성자 | Claude Code |
| 일자 | 2026-12-10 |
| 매핑 | hook 시스템 구축·이주 시리즈 2단계(0343 D-008: 0343 → **0344** → 0345~0347) — 동작 보존 리팩토링(비기능)이라 Claude 구현 |
| 상태 | READY — V1 (2026-12-10) |
| V mode | `Baseline V` |
| 기준 V | `none` — 이 출구를 다룬 앞선 V가 없다. 버스 순서·창 출력은 기존 시험이 잠근 계약이라 INHERITED 노드의 REGRESSION pair로 둔다(§7-A) |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | `gate.json` · 보호 시험 `tests/` 4파일 · 시간 예산 600초(사용자 PC) — 구현 후 추정 이 PC 40초 · 사용자 PC 약 121초(§19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 에이전트 호스트가 세션 이벤트를 창으로 보내는 출구가 흩어져 있다. 창 전송 함수(`sendChatEvent`·`broadcastChatEvent`·`broadcastBackgroundEvent`)를 값으로 쓰는 자리가 36곳이고(§8), 버스(`turn.event`)를 지나는 출구는 저장 송신기 중계(`persistence-sender.ts:162·170`) 하나다.
- hook 원천 이벤트 중 승인 요청·해소(`approval.ts:72·75`), 사용자 중단(`index.ts:78`), 저장 실패 종료(`bootstrap.ts:239`), 턴 조정기의 합성 종료·재시도(`turn-coordinator.ts:379·694·717` → `send.ts:541`), 세션 갱신·권한 모드(`send.ts:350·418·575·719` · `permission-mode-observer.ts:23`), 백그라운드 공개(`background.ts:17`)는 버스 밖으로 창에 바로 간다. 0345의 에이전트 hook은 이것을 한곳에서 순서대로 볼 수 없다(설계 문서 A3-1·A3-7·A4-5).
- 완료 후: 이 12자리와 중계 2자리가 세션 발행기 하나로 나가고, 발행기는 보낸 뒤 에이전트 호스트 안 순번을 붙여 관찰자에게 알린다. 창이 받는 이벤트·순서·채널은 지금과 같다.
- 성공 한 문장: 화면은 지금과 똑같고, 에이전트 호스트 안 한 지점(`publisher.observe`)에서 hook 원천 이벤트 전부를 창과 같은 순서로 볼 수 있다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "orcinus orca의 훅 시스템을 구축하고 마이그레이션 하라. 그리고 옛 잔재는 모두 제거하라" · "Oricnus orca 구조에 맞춰 충분히 검토하라" | 라이브 세션 2026-12-09 (`/handoff-plan`) |
| 명시 요구 | "343은 기계 pass이다" · "handoff-plan 다음 plan을 작성하라" | 라이브 세션 2026-12-10 |
| 명시 요구(설계 문서) | A3-1 "정규화 결과(BackgroundEvent 포함) → 세션 단위 단일 스트림(seq) → 단일 발행기(저장 송신 → 제목 → 중계 → hook)" · A3-7 "버스 외 직접 출구 35곳 — hook 원천만 이주" · A4-9 hook 예외 격리 · A-9 권장 "순번은 에이전트 호스트 내부만" | 첨부 `orca-hook-system-design_4.md`(2026-12-09 판 — 두 번째 업로드는 바이트 동일, `cmp` 확인) |
| 추론 의도 | 0344는 동작 보존 단계다 — 창 계약을 바꾸지 않고 0345 관찰자가 붙을 자리만 만든다 | 0343 D-008 "0344 세션 단일 스트림·발행기(동작 보존)" |
| 추론 의도 | 0343 D-013(순번·`BackgroundEvent` 위치)은 창 계약을 바꾸지 않는 쪽으로 설계자가 닫는다. 되돌리기 쉬운 쪽이며 사용자가 다른 안을 고르면 ΔV로 바꾼다 | §3 D-003·D-006 · §4 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 0344 범위는 창으로 가는 세션 이벤트의 단일 출구(세션 발행기)와 호스트 안 관찰 지점이다. 창 출력은 바꾸지 않는다. 수명주기 투영·`agentHooks` API·도구 분류는 0345 | 시리즈 분할 — 한 handoff에 담으면 AC·시간 예산을 넘는다 | 사용자 요청 2026-12-09 → 0343 D-008 | ACTIVE | — |
| D-002 | hook은 관찰만 한다 — 발행기 관찰자는 값을 돌려주지 않고 전달·순서를 바꾸지 못한다 | A-3 확정 원문 | 사용자 확정 2026-12-09 → 0343 D-002 | ACTIVE | — |
| D-003 | 순번은 발행기 출구에서 창 전달 순서대로 매긴다 — 에이전트 호스트 하나에 1부터 1씩(세션별 연속 아님), 창 이벤트에 싣지 않는다. 먼저 보내고(보내기가 던져도) 순번을 붙여 관찰한다. ADR-012 결정 5 본문은 그대로 두고 ADR-015가 범위를 보완한다 | 백그라운드 공개는 저장 확인 뒤에 나간다(`background-controller.ts:80-84`) — 입구 순번은 전달 순서와 어긋난다. 창 계약 불변이라 되돌리기 쉽다 | 설계 문서 A-9 권장안 + 설계자 결정 2026-12-10(사용자 검토 대기 — 바꾸려면 ΔV) | ACTIVE | 0343 D-013 일부 해소 |
| D-004 | 버스 구독 3단계(저장 송신 critical → 제목 → 중계, `bootstrap.ts:503-507`)는 그대로다. 발행기는 중계 뒤 출구에 서고, 송신기 `send`가 발행기 `turn` 경로가 된다 — 바로 중계·산출물 확인 뒤 flush·`flushAskAnswers`·종료 정착(`bootstrap.ts:839`)이 모두 지난다 | 동작 보존(D-001). 버스 순서는 기존 시험이 잠근 계약(`host-assemblies-order.test.ts`) | 설계 문서 A4-5(단계를 발행기 안으로)와 다름 — 설계자 결정 2026-12-10 | ACTIVE | — |
| D-005 | 관찰자 예외는 가두고 보고한다(`session.publisher.observer-failed`, warn) — 발행·다른 관찰자·다음 발행은 계속된다. 관찰 중 다시 발행하면 바로 보내고, 관찰은 앞 이벤트를 모든 관찰자가 본 뒤 순번 순서로 온다. 해제는 그 관찰자만 지운다 | hook 예외가 턴·창 전달을 막으면 안 된다 | 설계 문서 A4-9 | ACTIVE | — |
| D-006 | `BackgroundEvent`를 창 `NormalizedEvent` union에 합치지 않는다. 발행기 입력의 `background` 경로로 받고 기존 방송 채널(`CHANNELS.chatBackgroundEvent`)로 보낸다 | 합치면 창 계약과 renderer `switch` 완전성이 바뀐다. 되돌리기 쉬운 쪽 | 설계 문서 A4-2와 다름 — 0343 구조 검토 권장 + 설계자 결정 2026-12-10(사용자 검토 대기) | ACTIVE | 0343 D-013 나머지 해소 |
| D-007 | 턴 수명주기 이벤트(저장 송신기 중계, 턴 조정기 forward의 오류·재시도·중단, 승인 요청·해소, 사용자 중단, 저장 실패 종료)는 그 턴을 싣고, 세션 범위 `session.updated`(권한 모드·세션 확정·복구·연속 턴 권한 정착)는 `turn: null`이다. 그래서 `TurnEventSink.forward`·`PersistenceSenderDeps.send`는 창 대신 턴을 받는다 | 관찰자가 이벤트의 턴을 알아야 0345가 `turn.end`를 투영한다 | 설계 문서 A3-2 공통 맥락(`turnId?`) + 설계자 | ACTIVE | — |
| D-008 | hook 원천을 운반하는 직접 전송 12자리와 송신기 중계 2자리를 옮긴다. hook 원천이 아닌 직접 전송 24자리(턴 전 거절 오류 12 · 취소 응답 6 · 큐 2 · 준비 진행 1 · 주인 없는 방송 3)는 그대로 둔다. 프로덕션 관찰자는 0345가 처음 붙인다 | 설계 문서 A3-2 "제외하는 것"(큐 표시·내부 신호) | 설계 문서 A3-2·A3-7 + §8 census | ACTIVE | — |
| D-009 | `LifecycleEmitter`는 건드리지 않는다 — lease 기반 그대로. 재구성 여부(0343 D-014)는 0345 READY 전 사용자 결정 | 셸 알림의 원천은 재시작 게이트의 정본인 lease 집합이다(`lifecycle-emitter.ts:3-5`) | 0343 D-014 | ACTIVE | — |
| D-010 | 근거는 새 ADR-015에 두고 현재 상태 문서(에이전트 호스트 가이드·`runtime-ipc.md`·`overview.md`·`execution-model.md`·GLOSSARY·라우팅 표)는 링크한다. ADR-012에는 머리 보완 줄만 더한다 | ADR은 고쳐 쓰지 않는다(`docs/decisions/README.md`) | 0343 D-006 "후속 handoff가 새 ADR로" | ACTIVE | — |
| D-011 | 0343의 OPEN 결정(D-009~D-012 · D-014~D-017)은 0344를 막지 않는다 — 각 후속 handoff READY 전에 사용자가 정한다 | 0344는 그 결정들이 정하는 어휘·저장·UI에 닿지 않는다 | 0343 §3 | ACTIVE | — |

### 갱신 메모

- 새로 추가된 결정: D-001~D-011(첫 판). D-001·D-002·D-010은 0343 결정을 이 handoff 범위로 옮긴 것이다.
- 변경된 결정: 없음.
- **설계자 결정(사용자 검토 대기)**: D-003·D-006은 0343이 사용자 결정으로 남긴 D-013을 창 계약 불변 쪽으로 닫았다. D-004는 설계 문서 A4-5와 다르다. 바꾸려면 ΔV로 Decision·AC·보호 시험을 정정한다.
- `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-003·D-005 ↔ AC1 · D-004 ↔ AC2·AC8 · D-006 ↔ AC4 · D-007 ↔ AC2~AC5 · D-008 ↔ AC5 · D-010 ↔ AC6 · D-001 ↔ AC7.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 원인을 겨냥하는가 | 타당 | 출구가 흩어져 관찰 지점이 없다 — 창 전송 운반 36자리(§8 census A). 설계 문서도 "error·turn.aborted가 버스를 거치지 않아 빠지는 턴"을 적는다(Part B 선행) |
| 이미 기존 코드가 충족하는가 | 아니오 | 버스 구독자는 버스 밖 12자리를 못 본다 — `turn-coordinator.ts:379·694·717`은 forward sink로, `approval.ts:72·75`는 창으로 바로 간다 |
| 더 작은 해법이 있는가 | 버스에 관찰자를 붙이고 버스 밖 출구를 버스로 옮기는 안은 기각 | 버스 첫 구독자가 저장 송신(critical)이라 forward-only 이벤트(합성 error·turn.retrying)까지 저장하게 된다(`app/src/agent/AGENTS.md` 단일 턴 이벤트 파이프라인). 출구에 지점을 두면 저장 경로가 그대로다 |
| 선행 자료의 주장을 코드와 대조했는가 | 대부분 일치, 3건 정정 | "버스 외 직접 출구 35곳" = 호출 35 + 함수 참조 1(`background.ts:17`) = 운반 36 ✓ · "오류 13 = 턴 전 12 + 조립 1" ✓ · "NormalizedEvent 28종" → 29(`docs/generated/inventory.md:15`) · A4-2 union 병합·A4-5 단계 이동은 채택하지 않음(D-006·D-004) |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | 없음 — 범위 보완 | ADR-012 결정 5(`012-execution-contexts.md:20`)는 창 이벤트에 순번을 두지 않는다. D-003은 창에 싣지 않으므로 본문 그대로, ADR-015가 호스트 안 순번을 더한다. 버스 순서는 D-004로 유지 |

- 사용자에게 올릴 결정: 없음 — 이번 턴은 질의 없이 진행하고, D-003·D-004·D-006을 설계자 결정으로 표시해 보고에서 알린다.
- 코드 조사로 닫은 사실:
  - 데이터 호스트 중계 `chat.relay`는 산출물 게시 통지만 운반한다(`data/app/data-host/bootstrap.ts:689-690·716` — 호출자 1).
  - `discardSessionWork`는 `message.cancelled`만 내고(`discard.ts:22-38`), 턴 종료는 조정기 forward(`turn-coordinator.ts:379`)가 낸다.
  - 닫힌 창으로의 전송은 버려진다(`node/app/host-port-server.ts:61-62`).
  - `flushAskAnswers`는 송신기 `relay`를 부른다(`persistence-sender.ts:243·272`). 종료 정착은 버스를 지난다(`bootstrap.ts:839`).

## 5. 동작 / 사용자 흐름

```text
[어댑터 이벤트] → TurnCoordinator → bus.emit('turn.event')
  → 저장 송신(critical) → 제목 → 중계 sender.relay(turn, ev)
      → (산출물 확인 대기면 그 턴 큐에 쌓고, 확인 뒤 flush)
      → deps.send(turn, ev) → publisher.publish({ route: 'turn', turn, event })
[버스 밖] 턴 조정기 forward(turn, ev) · 승인 · 사용자 중단 · 저장 실패 종료 · 세션 갱신
      → publisher.publish({ route: 'direct', owner, turn | null, event })
[백그라운드] BackgroundController.publish(event) → publisher.publish({ route: 'background', event })
publisher: 전달(sendChatEvent(owner) | broadcastBackgroundEvent) → 순번 +1 → 관찰자(등록 순서)
  ↘ 관찰자 예외 → 보고(warn), 다음 관찰자·다음 발행 계속
  ↘ 전달 예외 → 호출자에게 전파(지금과 같다), 그 이벤트도 순번을 받아 관찰
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 소비자에게 보이는 결과 |
|---|---|---|
| 턴 스트림 이벤트(대기 산출물 없음) | 중계 → `turn` 경로 즉시 전달 | 창: 지금과 같음 · 관찰: `turn` 경로, 그 턴, 다음 순번 |
| 산출물 게시 도구 결과 뒤 이벤트 | 그 턴 큐에 쌓임 → 확인 응답 뒤 차례대로 전달 | 창: 확인 뒤 같은 순서 · 관찰: 창 순서와 같은 순번, 확인된 참조가 든 도구 결과 |
| 스트림 오류(재시도 불가) | 조정기 forward(turn, error) | 창: 오류 1 · 관찰: `direct`, 그 턴 |
| 스트림 오류(재시도 가능) 뒤 중단 | forward(turn, turn.retrying) → forward(turn, turn.aborted interrupted) | 창: 재시도 안내 → 중단 · 관찰: 같은 순서, 둘 다 그 턴 |
| 승인 요청·해소 | 요청기 → `direct`(요청 창 `wc`, 그 턴) 2회 | 창: 요청 → 해소 · 관찰: 같은 순서 |
| 사용자 Stop(`oo:chat:cancel`) | `interruptResponse` → `direct` turn.aborted user_cancelled(그 턴) | 창: 중단 1 · 관찰: 그 턴 |
| 저장 실패·데이터 호스트 상실 | `failTurn` → 컨트롤러 abort → `direct` error(그 턴) | 창: 오류 1 · 관찰: 그 턴 |
| 권한 모드 보고·세션 확정·복구·연속 턴 권한 정착 | `direct` session.updated(`turn: null`) | 창: 지금과 같음 · 관찰: 턴 없음 |
| 백그라운드 작업 이벤트(저장 확인 뒤) | `background` 경로 → 모든 창 방송 | 창: 지금과 같음 · 관찰: `background` |
| 관찰자가 던짐 | 보고(warn `session.publisher.observer-failed`) | 창·다른 관찰자·다음 발행 영향 없음 |
| 전달 함수가 던짐 | 호출자에게 전파 · 그 이벤트도 관찰 | 호출자 동작은 지금과 같다 |
| 창이 닫힘 | 전송 계층이 버림(`host-port-server.ts:61-62`) | 관찰은 일어난다 |

### 파생 UX / 엣지케이스

- loading / empty / error: 해당 없음 — 화면 문구·상태 불변.
- cancel / retry / close / restart: 위 표. 호스트가 재기동하면 순번은 1부터 다시 시작한다(메모리 값, 창에 가지 않음).
- concurrency / multi-session: 세션·창이 섞여도 순번은 호스트 하나의 단조 증가다. 한 세션만 보면 증가하지만 연속은 아니다(§10 선언 경계).
- keyboard / a11y / theme: 해당 없음.
- 외부환경/오프라인/폐쇄망: 해당 없음.

## 6. 범위 / 비범위

- **범위**: 발행기 계약·구현(새 2파일) · hook 원천 직접 전송 12자리와 송신기 중계 2자리를 발행기로 · 턴 조정기 forward 3자리와 두 sink 시그니처(턴 운반) · 조립(발행기 1개 생성·주입) · 기존 시험의 의존 흉내 갱신 · ADR-015와 현재 상태 문서 · 인벤토리 재생성 · 정책 시험 2개 등록.
- **비범위**: 수명주기 어휘 투영·`agentHooks` API·도구 분류(0345) · `LifecycleEmitter`(D-009) · 창 계약(순번 wire·union 병합) · 버스 단계 재배치 · hook 원천이 아닌 직접 전송 24자리 · 데이터 호스트(`chat.relay` 발신 포함) · renderer · 프로덕션 관찰자(0345).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 창 이벤트 순번(재접속·중복 제거) | **예 — 창 공개 계약** | 하지 않는다(ADR-015 포기한 것). 필요해지면 사용자 결정 |
| `BackgroundEvent`의 `NormalizedEvent` 병합 | **예 — 창 계약** | 하지 않는다(D-006). 사용자가 원하면 0345 READY 전 ΔV |
| 세션별 연속 순번 | 아니오 — 호스트 내부 | 0345 투영기가 필요하면 세션별로 매긴다 |
| `LifecycleEmitter` 재구성 | 아니오 | 0345 READY 전 결정(0343 D-014) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| SD-01 | ST-01 / AC1 | Given 관찰자 등록 When turn·direct·background로 발행 Then 전달 함수는 경로마다 하나(turn → `turn.owner`, direct → `owner`(턴의 창과 달라도), background → 방송) · 관찰자는 전달 뒤 같은 이벤트 객체와 경로·턴·창, 순번 1·2·3을 받고 창으로 간 객체는 그대로다 · 관찰 중 재발행은 바로 전달되고 관찰은 순번 순서 · 관찰자 예외는 보고만(발행은 던지지 않고 다른 관찰자·다음 발행 계속) · 전달 예외는 호출자로 가고 그 이벤트도 관찰 · 해제한 관찰자만 빠지고 다시 해제해도 무해 | `tests/session-publisher.test.ts` → `app/src/agent/features/sessions/session-publisher.test.ts` | `bootstrap.ts` `createSessionPublisher` → `publish` → `sendChatEvent`/`broadcastBackgroundEvent` → 창 |
| R-01 | AT-01 / AC2 | Given 실제 저장 송신기·버스(저장 송신 critical → 중계)와 산출물 확인을 붙잡는 저장 링크 When 산출물 게시 도구 시작·결과·메시지 완료를 버스로 내고 사이에 직접 발행 1이 섞인 뒤 확인이 풀림 Then 확인 전 창 = 관찰 = [갱신, 도구 시작, 직접 갱신] · 확인 뒤 창 5건과 관찰 5건이 같은 객체·순번 1~5, 경로 [turn, turn, direct, turn, turn], turn 경로는 그 턴 · 도구 결과에 확인된 참조 · 보고 0 | `tests/session-publisher.routes.test.ts` → `app/src/agent/app/agent-host/session-publisher.routes.test.ts` | 어댑터 → `TurnCoordinator` → `bus.emit` → `sender.onTurnEvent`·`relay` → `deps.send(turn)` → 발행기 `turn` |
| R-01 | AT-01 / AC3 | Given 실제 턴 조정기(forward sink = `send.ts` 모양) When 스트림이 재시도 불가 오류로 던짐 Then error 관찰 1, `direct`·요청 창·그 턴 / When 재시도 가능 오류 뒤 재시도 안내를 본 관찰자가 턴을 멈춤 Then turn.retrying → turn.aborted(interrupted) 순서, 둘 다 `direct`·그 턴 · 두 경우 모두 관찰 목록 = 창 목록 | 위와 같음 | `TurnCoordinator.run` catch → `forward.forward(turn, …)` → `send.ts` sink → 발행기 `direct` |
| R-01 | AT-01 / AC4 | Given 실제 승인 요청기·권한 모드 관찰기·채팅 핸들러 When 질문 승인 요청·해소 Then [permission.requested, permission.resolved] 모두 `direct`·요청 창·그 턴 / When 권한 모드 보고 Then `direct`·`turn: null` session.updated 1 / When `oo:chat:cancel` Then turn.aborted user_cancelled `direct`·그 턴 / When 백그라운드 이벤트 공개 Then `{ route: 'background', event, seq: 2 }`·같은 객체 방송 · 모두 관찰 = 창, 보고 0 | 위와 같음 | `requestApproval` · `createPermissionModeObserver().report` · `CHANNELS.chatCancel` 핸들러 · `BackgroundController.observe` → 발행기 |
| AR-01 | IT-01 / AC5 | Given 에이전트 호스트 소스 전체(시험 제외) When AST로 창 전송 함수 값 사용과 `.publish({ route })` 호출을 센다 Then 직접 전송 26자리가 정확히 표의 파일·종류·개수(hook 원천 아님 24 + 발행기 전달 함수 2) · 발행 12자리의 경로·턴·이벤트가 정확히 표 · `send.ts` 조정기 forward sink는 `turn: null` 없는 `direct` 발행 · 발행기 생성은 `bootstrap.ts` 1곳, 송신기 `send`는 `turn` 경로, `failTurn`은 abort 뒤 `direct`, 채팅 핸들러에 `publisher` 주입 | `tests/session-publisher-exits.test.ts` → `app/scripts/policy/session-publisher-exits.test.ts` | 소스 정적 — 위 모든 경로의 출구 |
| R-02 | AT-02 / AC6 | Given 문서 트리 Then ADR-015가 있고 제목 `# ADR-015 — `, 발행기·계약·출구 시험 경로와 ADR-012·0344 plan 링크 · ADR 목록 행과 `docs/INDEX.md` 라우팅 링크 · ADR-012 머리(첫 `##` 전)에 ADR-015로 잇는 `>` 줄, 결정 5 본문 그대로 · 에이전트 호스트 가이드 파이프라인 절에 발행기 경로와 ADR-015 · `runtime-ipc.md` §2.1에 `sendChatEvent` 없음, §2.4에 발행기 경로와 ADR-015 · `overview.md` 에이전트 호스트 부팅 블록에 "세션 발행기", `execution-model.md` 델타 항목에 "순번"과 ADR-015 · GLOSSARY §2 "세션 발행기 (SessionPublisher)" 행 | `tests/session-publisher-docs.test.ts` → `app/scripts/policy/session-publisher-docs.test.ts` | 문서 — 사람·에이전트 독자 |
| R-03 | VP-03 / AC7 | Given 기존 채팅 단계 시험 20파일 When 출구가 발행기를 지남 Then 창이 받는 이벤트·순서·채널 단언이 지금 그대로 통과(시험 의존 흉내만 갱신, 단언 불변) | 기존 시험(§7-A VP-03) | `send.ts`·`approval.ts`·`background.ts` 등 채팅 단계 → 창 |
| AR-02 | VP-06 / AC8 | Given 기존 버스 순서·송신기·조정기 시험 9파일 Then 버스 구독 순서·critical·송신기 큐·조정기 종료 단언이 그대로 통과 | 기존 시험(§7-A VP-06) | `bootstrap.ts:503-507` 버스 → 송신기 → 창 |

### AC 검증 주의사항

- 기존 테스트 재사용: VP-03 20파일·VP-06 9파일은 기준 커밋 `4294ef0`에서 모두 통과(§19 실측). 구현은 그 시험들의 **의존 흉내만** 고치고 단언은 바꾸지 않는다 — 원형에서 `publisher` 없는 흉내 때문에 VP-03 123건·VP-07 2건이 실패했다.
- 보호 시험이 현재 코드에서 실패함을 확인: 사본 위치에 복사 → 실행 → ST-01·AT-01은 모듈 없음으로 import 실패, IT-01 4/4 실패, AT-02 7/7 실패 → 사본 삭제(설계 커밋에 사본 없음).
- 사람 실기 항목: 없음 — 창 출력 불변은 기존 시험이, 출구는 AST 시험이, 관찰 순서는 실제 발행기 시험이 잰다.
- 총량 기준: 창 전송 운반 36 = 이주 12 + 제외 24(census A, §8). TO-BE 직접 전송 26 = 제외 24 + 발행기 전달 함수 참조 2 · 발행 12 = 이주 12와 1:1(§10).
- 순서 기준 관측 지점: 발행기 `observe`의 순번과 시험 창 `client.sent` 순서를 같은 시험에서 대조한다(AC2~AC4).

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 창 출구를 다룬 앞선 handoff V가 없다. 버스 순서·창 출력은 기존 시험으로 잠긴 계약이라 INHERITED 노드로 두고 REGRESSION pair를 단다.
- 기준 V 상속 근거: 없음 — INHERITED 노드의 기준선은 commit `4294ef0`과 기존 시험 파일이다.
- `SUPERSEDED`로 분해한 pair: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC2~AC4 — hook 원천 이벤트가 발행기를 지나 창과 같은 순서·객체로 관찰된다 | NEW | — |
| R-02 | R | §7 AC6 — 결정 근거(ADR-015)와 현재 상태 문서 | NEW | — |
| R-03 | R | §7 AC7 — 창 출력(이벤트·순서·채널) 불변 | INHERITED | `4294ef0` · 채팅 단계 시험 20파일 |
| SD-01 | SD | §5·§9 — 발행기 수명주기(전달 → 순번 → 관찰, 재진입, 예외) AC1 | NEW | — |
| AR-01 | AR | §9·§10 — 출구 단일화(직접 전송 26 · 발행 12 · 조립 배선) AC5 | NEW | — |
| AR-02 | AR | §9 — 버스 3단계 순서·critical·송신기 큐 AC8 | INHERITED | `4294ef0` · `host-assemblies-order` 등 9파일 |
| MD-01 | MD | §10·§11 — 두 sink가 창 대신 턴을 운반(규칙 칸 ①~⑤) | CHANGED | `4294ef0` `turn-sinks.ts:39-42` · `persistence-sender.ts:40-41` |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 어댑터·승인·Stop·백그라운드 → 송신기·조정기·요청기·관찰기·핸들러 → 발행기 → 창 + 관찰자 | `tests/session-publisher.routes.test.ts` | C2 · C3 · M3~M7·M10 | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 문서 → 독자 | `tests/session-publisher-docs.test.ts` | — | T3 |
| VP-03 | R-03 ↔ AT(기존) | REGRESSION | 채팅 단계 → 발행기 → 창 | 기존 20파일(§19 gate.json) | — | T2 |
| VP-04 | SD-01 ↔ ST-01 | REQUIRED | `publish` → 전달 → 순번 → 관찰자 | `tests/session-publisher.test.ts` | C1 · M1·M2 | T1 |
| VP-05 | AR-01 ↔ IT-01 | REQUIRED | 에이전트 호스트 소스의 출구 전부 | `tests/session-publisher-exits.test.ts` | M8·M9 | T2 |
| VP-06 | AR-02 ↔ IT(기존) | REGRESSION | 버스 → 저장 송신 → 제목 → 중계 → 발행기 | 기존 9파일(§19 gate.json) | — | T2 |
| VP-07 | MD-01 ↔ UT-01 | REQUIRED | 조정기 forward·송신기 send → 턴 운반 | 구현자 — `turn-coordinator.test.ts` · `persistence-sender.test.ts`에 규칙 칸 ①~⑤ 입력(§10) | C2 · C3 | T2 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 버스 구독은 3개 — 저장 송신(critical) → 제목 → 중계 | `app/src/agent/app/agent-host/bootstrap.ts:503-507` |
| 중계는 산출물 확인을 기다리는 동안 그 턴 이벤트를 큐에 쌓고 확인 뒤 flush 한다 | `persistence-sender.ts:159-176` |
| `flushAskAnswers`는 `relay(turn, …)`로 보낸다 — 송신기 `send`를 지난다 | `persistence-sender.ts:243·272` |
| 종료 정착은 `bus.emit('turn.event')`로 보낸다 — 중계를 지난다 | `bootstrap.ts:839` |
| forward sink 타입은 창(`owner`)을 받는다 | `app/src/agent/features/chat/turn-sinks.ts:39-42` |
| 백그라운드 공개는 저장 확인 콜백 안에서 부른다 | `app/src/agent/features/chat/background-controller.ts:80-84` |
| 창 전송 함수는 wire 로그 뒤 `client.send` 한 번이다 | `app/src/node/infra/ipc/send.ts:52-55` |
| 닫힌 창의 `send`는 아무것도 하지 않는다 | `app/src/node/app/host-port-server.ts:61-62` |
| 데이터 호스트 `chat.relay`는 산출물 게시 통지만 운반한다 | `app/src/data/app/data-host/bootstrap.ts:689-690·716` |
| ADR-012 결정 5 — 턴 이벤트에 순번을 두지 않는다 | `docs/decisions/012-execution-contexts.md:20` |
| `turn.ended`는 Stop hook 신호이고 종료 판정이 아니다(종료는 `telemetry`) — 0345 어휘 입력 | `app/src/shared/ipc.ts:807-814` |
| 레이어: infra는 contracts를 import 하지 못한다 — 설계 문서의 `agent/infra/agent-hooks/` 레지스트리가 `agent/contracts/agent-hooks.ts` 타입을 쓰지 못한다(0345 입력) | `app/src/AGENTS.md` 레이어 DAG |
| 원형 적용 상태에서 바꾼 12파일 eslint 0 · `tsc -p tsconfig.node.json` 0 | 이번 턴 실행(원형은 되돌림) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 창 전송 함수 값 사용(census A) | `rg -n 'sendChatEvent\|broadcastChatEvent\|broadcastBackgroundEvent' app/src/agent -g '!*.test.*' -g '!*.testfixture.*'` + `site_census.mjs` | 48줄 · 운반 36 | 목록 12 · 제외 24 · 미분류 0 · 목록만 0 (exit 0) |
| 턴 sink 호출(census B) | `rg -n 'forward\.forward\(\|deps\.send\(' app/src/agent -g '!*.test.*' -g '!*.testfixture.*'` + `site_census.mjs` | 5 | 목록 5 · 제외 0 · 미분류 0 (exit 0) |
| 버스 구독(프로덕션) | `rg -n "bus\.on\('turn\.event'" app/src/agent -g '!*.test.*' -g '!*.testfixture.*'` | 3 | `bootstrap.ts:503·504·507` |
| `chat.relay` 발신 | `rg -n "relayChatEvent" app/src/data -g '!*.test.*'` | 2 | 정의 1 + 호출 1(`artifact.published`) |
| 오류 직접 전송 | census A 중 `type: 'error'` | 13 | 턴 전·준비 실패 12(`send.ts` 11 · `enqueue.ts:102`) + 저장 실패 1(`bootstrap.ts:239`) |
| NormalizedEvent variant | `docs/generated/inventory.md:15` | 29 | 설계 문서 "28종" 정정 |

### 수치 / 전칭 표현 검산

- 운반 36 = 호출 35 + 함수 참조 1(`background.ts:17` `publish: broadcastBackgroundEvent`) — 설계 문서 "직접 출구 35곳"과 맞다.
- 제외 24 = 턴 전·준비 실패 오류 12 + 취소 응답 6(`send.ts:671·756·791` · `index.ts:105·140·150`) + 큐 2(`enqueue.ts:153·175`) + 준비 진행 1(`send.ts:357`) + 주인 없는 방송 3(`bootstrap.ts:305·533·579`).
- 이주 12 = 승인 2 + 조립 2 + `send.ts` 5 + 백그라운드 1 + 권한 모드 1 + 사용자 중단 1.
- "출구는 발행기 하나" 반례 검색: 위 census A가 hook 원천 운반을 전부 잡는다(미분류 0). 데이터 호스트 `chat.relay`·`chat.activity`·`artifact.published` 방송은 A3-2 제외 신호다.
- 문서 앵커 존재: `runtime-ipc.md:112`(§2.1 개념 코드) · `:139`(§2.4) · `overview.md:177` · `execution-model.md:53` · `GLOSSARY.md:62·66` · `INDEX.md:69` · `decisions/README.md:42` — 모두 1회.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `SD-01`, `AR-01`, `AR-02`, `MD-01`
- 현재 책임 소유자: 출구가 6파일(`bootstrap.ts`·`approval.ts`·`index.ts`·`permission-mode-observer.ts`·`background.ts`·`send.ts`)에 흩어져 각자 창 전송 함수를 부른다.
- 현재 흐름: 버스 → 저장 송신 → 제목 → 중계 → `deps.send(turn.owner, ev)` → `sendChatEvent`. 그 밖의 hook 원천은 버스를 거치지 않고 `sendChatEvent`·`broadcastBackgroundEvent`로 바로 간다.
- 현재 오류/정리 경로: 전달 예외는 호출자에게 간다. 관찰 지점이 없어 정리할 관찰 상태도 없다.
- 문제의 직접 원인: 관찰자를 붙일 단일 지점이 없고, sink가 창만 받아 이벤트의 턴을 잃는다.

```text
어댑터 → TurnCoordinator ─ bus.emit ─┬ 저장 송신(critical) ─ 제목
                                     └ 중계 → deps.send(turn.owner) → sendChatEvent → 창
         └ forward.forward(turn.owner, error|turn.retrying|turn.aborted) → send.ts sink → sendChatEvent → 창
승인(approval.ts:72·75) · 사용자 중단(index.ts:78) · 저장 실패(bootstrap.ts:239) ─→ sendChatEvent → 창
세션 갱신(send.ts:350·418·575·719) · 권한 모드(permission-mode-observer.ts:23) ──→ sendChatEvent → 창
백그라운드(background.ts:17 publish = broadcastBackgroundEvent) ───────────────→ 모든 창
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `SD-01`, `AR-01`, `AR-02`, `MD-01`
- 변경 후 책임 소유자: 세션 발행기(`agent/features/sessions/session-publisher.ts`) 하나가 전달·순번·관찰을 갖고, 조립(`bootstrap.ts`)이 전달 함수를 주입해 1개를 만든다.
- 변경 후 흐름: 버스 3단계는 그대로이고, 중계·forward sink·버스 밖 출구가 모두 `publisher.publish`로 간다. 발행기는 보낸 뒤 순번을 붙여 관찰자에게 알린다.
- 변경 후 오류/정리: 전달 예외는 지금처럼 호출자에게 간다. 관찰자 예외는 발행기가 가두고 보고한다. 관찰 상태(대기열·관찰자 배열)는 호스트 수명이다.
- 유지: 버스 구독 순서·critical, 송신기 큐, 창 채널·이벤트 객체, hook 원천이 아닌 직접 전송 24자리. 대체: hook 원천 직접 전송 12자리와 sink 시그니처 2개.

```text
중계 → deps.send(turn, ev) ─────────────────────┐
조정기 forward(turn, ev) → send.ts sink ─────────┤
승인 · 사용자 중단 · 저장 실패 (turn 실음) ───────┼→ publisher.publish → 전달 → sendChatEvent(owner) | broadcastBackgroundEvent → 창
세션 갱신 · 권한 모드 (turn: null) ──────────────┤                   └ 순번 +1 → 관찰자(0345 투영기 자리)
백그라운드 (route: 'background') ────────────────┘
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 출구 6파일 각자 | 발행기 1개 + 조립이 주입 | 관찰 지점 단일화 | AR-01 / VP-05 · `bootstrap.ts` |
| data/control flow | 버스 3단계 뒤 창, 버스 밖 출구는 창 직행 | 같은 3단계 뒤 발행기, 버스 밖 출구도 발행기 | hook 원천 전부를 한 순서로 | SD-01·AR-02 / VP-04·VP-06 |
| state/contract | `forward(owner, ev)` · `send(owner, ev)` | `forward(turn, ev)` · `send(turn, ev)` + `PublishInput`·`PublishedEvent`·`SessionPublisher` | 관찰자가 턴을 안다(D-007) | MD-01 / VP-07 · `contracts/session-publisher.ts` |
| error/lifecycle | 전달 예외 → 호출자 | 같음 + 관찰자 예외 격리·보고 | hook 예외가 턴을 막지 않는다(D-005) | SD-01 / VP-04 |
| test seam/관측점 | 창 출력(`client.sent`)만 | `publisher.observe` + 순번 | 출구 순서를 시험으로 잰다 | SD-01·R-01 / ST-01·AT-01 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `agent/contracts/session-publisher.ts` (contracts) | 경로 union · 관찰 기록 · 발행기 포트 타입 | 타입만 | chat-turn · 조립 · 발행기 구현 |
| `agent/features/sessions/session-publisher.ts` (features) | 전달 · 순번 · 관찰 · 예외 격리 | deps `sendChat`·`broadcastBackground`·`reportObserverError` | `bootstrap.ts`(생성 1) |
| `agent/app/agent-host/bootstrap.ts` (app) | 발행기 생성(송신기 앞) · 송신기 `send`/`failTurn` · 채팅 핸들러 주입 | — | 호스트 진입점 |
| `agent/app/agent-host/persistence-sender.ts` (app) | 중계 순서(산출물 확인 대기 큐) → `send(turn, ev)` | — | 버스 구독 |
| `agent/features/chat/turn-sinks.ts`·`turn-coordinator.ts` (features) | forward-only 이벤트 → `forward(turn, ev)` | — | `send.ts` |
| `agent/app/chat-turn/{approval,index,permission-mode-observer,background,send,deps}.ts` (app) | 각 출구 → `publish` | — | 채팅 핸들러 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-01 / VP-05 | hook 원천 창 출구 = 발행기 | `contracts/session-publisher.ts` · ADR-015 | 이주 자리 12 | `approval.ts:72·75` · `bootstrap.ts:236·239` · `send.ts:350·418·541·575·719` · `background.ts:17` · `permission-mode-observer.ts:23` · `index.ts:78` (AS-IS 좌표) | census A — 48줄 · 제외 24(아래 표) · 미분류 0 | 비핵심(배선) — IT-01과 등록 변이 M6~M9가 잰다 | 해당 없음(정적) | 관찰자가 hook 원천을 놓친다 |
| MD-01 / VP-07 | sink가 턴을 운반 | `turn-sinks.ts` `TurnEventSink.forward` · `PersistenceSenderDeps.send` | 조정기 · 송신기 | `turn-coordinator.ts:379·694·717` · `persistence-sender.ts:162·170` | census B — 5줄 · 제외 0 · 미분류 0 | C2 · C3 — cite AC2·AC3 · oracle AT-01 | ①~⑤(아래) | 관찰 기록에 턴이 없어 종료 투영이 끊긴다 |
| SD-01 / VP-04 | 전달 → 순번 → 관찰 · 재진입 · 예외 | `features/sessions/session-publisher.ts` | 발행기 | 새 파일 28-63(TO-BE) | 해당 없음(새 파일) | C1 — cite SD-01 · oracle ST-01 | ST-01 6케이스 | 순서·격리 보장이 깨진다 |

**이주 자리 → TO-BE 발행(IT-01이 정확히 잠근다)**

| AS-IS 자리 | 이벤트 | TO-BE |
|---|---|---|
| `bootstrap.ts:236` 송신기 `send` | 중계 전부 | `publish({ route: 'turn', turn, event })` |
| `bootstrap.ts:239` `failTurn` | error | abort 뒤 `publish({ route: 'direct', owner: turn.owner, turn, event })` |
| `approval.ts:72·75` | permission.requested · permission.resolved | `direct` · `owner: wc` · `turn` |
| `index.ts:78` `interruptResponse` | turn.aborted user_cancelled | `direct` · `owner: turn.owner` · `turn` |
| `send.ts:541` 조정기 forward sink | error · turn.retrying · turn.aborted interrupted | `(turn, ev) => publish({ route: 'direct', owner: turn.owner, turn, event: ev })` |
| `send.ts:350·418·575·719` · `permission-mode-observer.ts:23` | session.updated(복구 · 세션 확정 · 권한 모드 · 연속 턴 정착 · 권한 모드 보고) | `direct` · `turn: null` |
| `background.ts:17` | BackgroundEvent | `(event) => publish({ route: 'background', event })` |

**제외 24줄(hook 원천 아님 — 그대로 둔다)**

| 자리 | 이벤트 | 사유 |
|---|---|---|
| `send.ts:79·95·113·125·143·168·188·231·284·483` · `enqueue.ts:102` | error | 턴 전 거절·준비 실패 — 열린 턴이 없다 |
| `send.ts:771` | error | 바깥 catch(`prepareTurn` 분류) — 턴 준비·연속 턴 준비 실패, 열린 턴의 종료가 아니다 |
| `send.ts:671·756·791` · `index.ts:105·150` · `index.ts:140`(세션 전체 중단 emit) | message.cancelled | 큐 표시(A3-2 제외) |
| `enqueue.ts:153·175` | message.queued · message.submitted | 큐 표시(A3-2 제외) |
| `send.ts:357` | worktree.preparing | 내부 신호(A3-2 제외) |
| `bootstrap.ts:305·533·579` | `chat.relay`(산출물 게시) · `chat.activity` · artifact.published | 주인 없는 방송 · 내부 신호(A3-2 제외) |

**핵심 자리와 등록 변이(`gate.json`)**

| ID | 자리(TO-BE) | 원문 인용 | oracle | 변이 |
|---|---|---|---|---|
| C1 | `src/agent/features/sessions/session-publisher.ts:28-63` | SD-01 · D-003·D-005 — 먼저 보내고(던져도) 1부터 1씩 순번 · 재진입 FIFO · 관찰자 예외 보고 · 해제 | ST-01 | 항 변이 9(원형 실측) + M1(전달·관찰 순서 맞바꿈) · M2(관찰자 try/catch 제거) |
| C2 | `src/agent/app/agent-host/persistence-sender.ts:158-176` | AC2 · D-004 — 중계(바로 · 확인 뒤 차례로)는 그 턴을 싣고 `turn` 경로로 | AT-01 | M5(flush가 턴 대신 창) — 이번 줄 항 변이 0 |
| C3 | `src/agent/features/chat/turn-coordinator.ts:686-722` | AC3 · D-007 — 종료 오류·재시도 안내는 그 턴을 싣고 forward | AT-01 | M3(오류) · M4(재시도) — 이번 줄 항 변이 0 |
| — | `turn-coordinator.ts:379`(C3 범위 밖) | AC3 · D-007 — 중단 종료 forward | AT-01 | M10(턴 대신 창) |
| — | `approval.ts` · `index.ts` | AC4 · D-007 — 형제 슬롯 `turn`·`null` | AT-01 | M6 · M7(`turn` → `null`) |
| — | `send.ts` sink · `bootstrap.ts` `failTurn` | AC5 · D-007 | IT-01 | M8 · M9(`turn` → `null`) |

**규칙 칸 → UT 입력 칸(MD-01, 구현자가 `turn-coordinator.test.ts`·`persistence-sender.test.ts`에 쓴다)**

| 규칙 칸 | 입력 칸 | 기대 |
|---|---|---|
| ① 턴이 중단됐고 중단 확인이 없음 | 스트림 중 `controller.abort()`, `abortAcknowledged` 미설정 | `forward(turn, { type: 'turn.aborted', reason: 'interrupted' })` — 첫 인자가 그 턴 객체 |
| ② 재시도 불가 오류 | 런타임이 던지고 `classifyError().retryable === false` | `forward(turn, error)` 1회 |
| ③ 재시도 가능 오류 | `retryable === true`, 받은 이벤트 0, 시도 < 상한 | `forward(turn, turn.retrying)` |
| ④ 대기 산출물 없음 | 송신기 상태 없음 또는 큐 비고 `pending` 아님 | `send(turn, ev)` 즉시 — 첫 인자가 그 턴 |
| ⑤ 산출물 확인 대기 | 게시 도구 결과 뒤 이벤트, 확인 응답 지연 | 큐 → 확인 뒤 `send(turn, ev)`를 받은 순서대로 |

- 자리 목록은 검색 출력과 차집합 0이다(census A·B 모두 `site_census.mjs` exit 0).
- C2·C3의 oracle은 UT가 아니라 보호 시험 AT-01(1.9s)이다 — UT는 구현자가 쓰므로, 자리 변이를 보호 시험으로 재야 UT 품질과 무관하게 잠긴다. UT ①~⑤는 VP-07 pair로 따로 돈다.
- **선언 경계**:
  - 순번은 호스트 전체에서 단조 증가하고 세션별로는 연속이 아니다 — 관찰자가 세션별 연속을 가정하면 안 된다(ST-01·AT-01이 여러 경로가 섞인 순번을 단언).
  - 닫힌 창으로 간 이벤트도 관찰된다 — 전송 계층이 버리는 것은 지금 창 동작 그대로다(`host-port-server.ts:61-62`).
  - 보고 함수(`reportObserverError`)가 던지면 그 예외는 발행 호출자에게 간다 — 프로덕션 보고는 `reportError`(로그)라 던지지 않는다.
  - 프로덕션 관찰자는 0개다 — 0345가 처음 붙인다. 관찰 경로는 실제 발행기로 ST-01·AT-01이 잰다.
- 열린 입력 집합 판정: IT-01은 모르는 형태를 막는다 — 창 전송 함수의 **모든 값 사용**(호출·참조)을 세고 type을 못 읽으면 `?`로 세어 표와 정확히 대조한다(fail-closed). 발행 호출은 `route`가 있는 객체 인자만 세며, `route`가 리터럴이 아니면 `?`로 표와 어긋나 실패한다.
- 같은 규칙의 SSOT: 경로·턴 규칙은 `contracts/session-publisher.ts` 주석과 ADR-015, 자리·개수는 IT-01이 강제한다.
- 선택 필드: `direct.turn`은 `TurnContext | null` — 미지정 없음(타입이 필수로 강제). `null`은 세션 범위 이벤트만.
- 시간·부하 기대 시험: 없음 — `setImmediate` 한 번(AC2 확인 정착)뿐이고 순서는 이벤트 루프로 결정된다.
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/agent/contracts/session-publisher.ts` (신규) | 계약 | 아래 원문 그대로 | 타입 |
| `app/src/agent/features/sessions/session-publisher.ts` (신규) | 발행기 | 아래 원문 그대로 | ST-01(순수 — 전달 함수 주입) |
| `app/src/agent/app/agent-host/bootstrap.ts` | 조립 | `private readonly publisher` · 송신기 생성 **앞**에서 `createSessionPublisher` · 송신기 `send`/`failTurn` · `registerChatHandlers({ …, publisher: this.publisher })` | IT-01 |
| `app/src/agent/app/agent-host/persistence-sender.ts` | 중계 | `send(turn: TurnContext<ClientRef>, ev)` · `:162` `deps.send(state.turn, ev)` · `:170` `deps.send(turn, ev)` | AT-01 · UT ④⑤ |
| `app/src/agent/features/chat/turn-sinks.ts` | sink 타입 | `forward(turn: TurnContext<W>, ev)` · 주석을 "세션 발행기의 direct 경로" 로 | 타입 |
| `app/src/agent/features/chat/turn-coordinator.ts` | forward 3자리 | `:379·694·717` `forward.forward(turn.owner, …)` → `forward.forward(turn, …)` | AT-01 · UT ①②③ |
| `app/src/agent/app/chat-turn/deps.ts` | 의존 계약 | `ChatDeps.publisher: SessionPublisher<ClientRef>` | 타입 |
| `app/src/agent/app/chat-turn/index.ts` | 사용자 중단 | 구조 분해에 `publisher` · `:78` → `direct`·`turn` | AT-01 |
| `app/src/agent/app/chat-turn/approval.ts` | 승인 | `ApprovalRequesterDeps.publisher` · `:72·75` → `direct`·`owner: wc`·`turn` · `sendChatEvent` import 제거 | AT-01 |
| `app/src/agent/app/chat-turn/permission-mode-observer.ts` | 권한 모드 보고 | deps `publisher: Pick<SessionPublisher<ClientRef>, 'publish'>` · `:23` → `direct`·`turn: null` · import 제거 | AT-01 |
| `app/src/agent/app/chat-turn/background.ts` | 백그라운드 | `publish: (event) => deps.publisher.publish({ route: 'background', event })` · import 제거 | AT-01 |
| `app/src/agent/app/chat-turn/send.ts` | 세션 갱신 4 · forward sink · 주입 | `:350·418·575·719` → `direct`·`turn: null` · `:541` → `(turn, ev) => publisher.publish({ route: 'direct', owner: turn.owner, turn, event: ev })` · 요청기·관찰기에 `publisher` | IT-01 |
| `app/scripts/ui-thread-rules.mjs` | 시험 경계 등록 | `ALLOWED.n.policy`에 두 정책 시험(알파벳 순 자리) | `check-ui-thread.mjs` (n) |
| 기존 시험(VP-03 20 · VP-07 2 · 그 밖에 `ChatDeps`·sink 흉내를 만드는 시험) | 의존 흉내 | 아래 "기존 시험" | VP-03 · VP-07 |
| 보호 시험 사본 4 | ST-01 · AT-01 · IT-01 · AT-02 | 원본 그대로 복사 | 게이트 |
| `docs/decisions/015-session-publisher.md` (신규) 외 문서 8 | 근거·현재 상태 | 아래 "문서" | AT-02 |
| `docs/generated/inventory.md` | 생성물 | `node scripts/check-doc-inventory.mjs`로 재생성(main contracts 모듈 6 → 7) | `--check` |

**계약 — `app/src/agent/contracts/session-publisher.ts`**

```ts
// 세션 발행기 계약 (0344 · ADR-015) — 에이전트 호스트가 창으로 내는 hook 원천 이벤트의 단일 출구.
//
// 턴 중계(저장 송신기) · 턴 합성 forward · 승인 · 세션 갱신 · 백그라운드 공개는 모두 `publish` 를 지난다.
// 발행기는 보낸 뒤에 순번(`seq`, 이 호스트 안에서 1부터 1씩)을 붙이고 같은 순서로 관찰자에게 알린다.
// 순번은 창으로 가지 않는다 — 창 계약은 ADR-012 결정 5 그대로다.

import type { BackgroundEvent } from '../../shared/background-task'
import type { NormalizedEvent } from '../../shared/ipc'
import type { TurnContext } from '../../node/contracts/turn'

export type PublishInput<W = unknown> =
  // 저장 송신기가 그 턴의 중계 순서로 보낸다. 창은 `turn.owner` 다.
  | { route: 'turn'; turn: TurnContext<W>; event: NormalizedEvent }
  // 버스를 타지 않는 창 직접 전송. 턴 수명주기 이벤트(종료·승인·forward)는 그 턴을 싣고,
  // 세션 범위 이벤트(`session.updated`)는 null 이다.
  | { route: 'direct'; owner: W; turn: TurnContext<W> | null; event: NormalizedEvent }
  // 저장이 확인된 백그라운드 작업 이벤트 — 모든 창에 방송한다.
  | { route: 'background'; event: BackgroundEvent }

export type PublishedEvent<W = unknown> = PublishInput<W> & { readonly seq: number }

export interface SessionPublisher<W = unknown> {
  publish(input: PublishInput<W>): void
  // 관찰자를 등록한다. 돌려준 함수가 해제한다.
  observe(listener: (published: PublishedEvent<W>) => void): () => void
}
```

**발행기 — `app/src/agent/features/sessions/session-publisher.ts`** (C1 좌표 28-63은 이 원문 기준)

```ts
// 세션 발행기 (0344 · ADR-015) — 계약은 `contracts/session-publisher.ts`.
//
// 규칙:
// - 경로마다 전달 함수가 하나다: turn → `turn.owner` 창, direct → `owner` 창, background → 방송.
// - 전달이 끝난 뒤(던져도) 순번을 붙여 관찰 줄에 넣는다. 순번 순서 = 전달 순서 = 관찰 순서다.
// - 관찰 중 다시 발행하면 그 발행은 바로 전달되고, 관찰은 앞 이벤트를 모든 관찰자가 본 뒤에 온다.
// - 관찰자 예외는 보고만 하고 발행·다른 관찰자를 막지 않는다. 전달 예외는 호출자에게 그대로 간다.

import type { BackgroundEvent } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { PublishedEvent, SessionPublisher } from '../../contracts/session-publisher'

export interface SessionPublisherDeps<W> {
  // 창 하나로 보낸다. 닫힌 창으로의 전송은 전송 계층이 조용히 버린다.
  sendChat(owner: W, event: NormalizedEvent): void
  // 모든 창에 백그라운드 이벤트를 보낸다.
  broadcastBackground(event: BackgroundEvent): void
  // 관찰자가 던진 예외.
  reportObserverError(error: unknown, published: PublishedEvent<W>): void
}

export function createSessionPublisher<W>(deps: SessionPublisherDeps<W>): SessionPublisher<W> {
  let seq = 0
  let draining = false
  const pending: PublishedEvent<W>[] = []
  const listeners: Array<(published: PublishedEvent<W>) => void> = []

  const drain = (): void => {
    if (draining) return
    draining = true
    try {
      for (let next = pending.shift(); next; next = pending.shift()) {
        for (const listener of [...listeners]) {
          try {
            listener(next)
          } catch (error) {
            deps.reportObserverError(error, next)
          }
        }
      }
    } finally {
      draining = false
    }
  }

  return {
    publish(input) {
      try {
        if (input.route === 'background') deps.broadcastBackground(input.event)
        else deps.sendChat(input.route === 'turn' ? input.turn.owner : input.owner, input.event)
      } finally {
        pending.push({ ...input, seq: ++seq })
        drain()
      }
    },
    observe(listener) {
      listeners.push(listener)
      return () => {
        const index = listeners.indexOf(listener)
        if (index >= 0) listeners.splice(index, 1)
      }
    }
  }
}
```

**조립 — `bootstrap.ts`(송신기 생성 자리 교체)**

```ts
    // 창으로 가는 hook 원천 이벤트의 단일 출구(0344 · ADR-015) — 보낸 순서대로 관찰자에게 알린다.
    const publisher = (this.publisher = createSessionPublisher<ClientRef>({
      sendChat: sendChatEvent,
      broadcastBackground: broadcastBackgroundEvent,
      reportObserverError: (error, published) =>
        reportError({
          event: 'session.publisher.observer-failed',
          scope: 'chat',
          title: 'eventDeliveryFailed',
          level: 'warn',
          error,
          data: { seq: published.seq, route: published.route, type: published.event.type }
        })
    }))
    this.sender = createPersistenceSender({
      newId: randomUUID,
      link: this.dataLink.link,
      send: (turn, ev) => publisher.publish({ route: 'turn', turn, event: ev }),
      failTurn: (turn, message) => {
        turn.controller.abort()
        publisher.publish({
          route: 'direct',
          owner: turn.owner,
          turn,
          event: {
            type: 'error',
            sessionId: turn.dbSessionId ?? '',
            error: { category: 'stream_error', message, retryable: false }
          }
        })
      }
    })
```

- 그 밖의 자리는 §10 "이주 자리 → TO-BE 발행" 표의 모양 그대로다. 등록 변이 M1~M10의 `old` 문자열이 원형과 1회씩 맞으므로, 들여쓰기·줄바꿈을 원형(prettier `app/.prettierrc.yaml`)과 같게 둔다 — 다르면 게이트가 그 변이를 `SKIP`으로 보고한다.
- 원형 검증: 위 코드로 바꾼 12파일에 eslint 0 · `tsc -p tsconfig.node.json` 0 · ST-01·AT-01·IT-01 16/16 · AT-02 7/7(문서 원형 적용) · 변이 18개 전부 red(M10은 따로 red 확인).

**기존 시험**

- 원칙: 창 출력 단언은 바꾸지 않는다. `ChatDeps`·`ApprovalRequesterDeps`·권한 모드 관찰기 deps 흉내에 실제 발행기를 넣고, 전달 함수는 그 시험이 이미 쓰는 `sendChatEvent`(또는 `vi.mocked` 흉내)·`broadcastBackgroundEvent`에 잇는다 — `createSessionPublisher({ sendChat: sendChatEvent, broadcastBackground: broadcastBackgroundEvent, reportObserverError: () => undefined })`.
- 두 sink 흉내는 새 시그니처에 맞춘다 — `forward: (turn, ev) => …`(창이 필요하면 `turn.owner`) · 송신기 `send: (turn, ev) => …`.
- 원형 실측 범위: 실행 실패 VP-03 123건 · VP-07 2건(흉내에 `publisher` 없음) · `tsc -p tsconfig.test.json` 7건 6파일 — `settlement.contract.test.ts:67·81` · `approval.contract.test.ts:39` · `approval.lifetime.test.ts:43` · `approval.main-scope.test.ts:41` · `permission-mode-observer.test.ts:22` · `turn-coordinator.test.ts:331`. 모두 VP-03·VP-06·VP-07 pair 안이다.
- 시험 소스 규칙(`app/AGENTS.md`)을 파일마다 지킨다 — 새 시간 값·exe·DB를 넣지 않는다.

**문서** (원형은 AT-02 7/7 통과 — 문구는 구현자가 다듬어도 AT-02 단언은 지킨다)

- `docs/decisions/015-session-publisher.md` — 제목 `# ADR-015 — 창으로 가는 세션 이벤트는 발행기 하나로 나가고, 순번은 에이전트 호스트 안에만 둔다`. 머리에 상태·날짜·근거 handoff(`../handoff/0344-session-publisher/plan.md`)·"보완: [ADR-012](012-execution-contexts.md) 결정 5". 절: 문제 · 결정(D-003~D-008 요지 — 발행기·계약 경로, 세 경로, 전달 뒤 순번·창에 안 감, 관찰자 예외 격리·전달 예외 전파, 버스 순서 불변, 비-hook 직접 전송 유지와 `app/scripts/policy/session-publisher-exits.test.ts`, union 비병합) · 근거 · 포기한 것(입구 단일 스트림·세션별 연속 순번 · 버스 단계 재배치 · 창 이벤트 순번) · invariant · 검증(보호 시험 3 경로).
- `docs/decisions/README.md` 014 행 아래: `| [015](015-session-publisher.md) | 창으로 가는 세션 이벤트는 발행기 하나로 나가고 순번은 에이전트 호스트 안에만 둔다 | \`arch/backend/runtime-ipc.md\` §2.4 · \`handoff/0344-session-publisher/plan.md\` |`
- `docs/INDEX.md:69` 앞: `| **세션 이벤트 출구(발행기)·호스트 안 순번 결정** | [\`decisions/015-session-publisher.md\`](decisions/015-session-publisher.md) · 현재 동작은 [\`arch/backend/runtime-ipc.md\`](arch/backend/runtime-ipc.md) §2.4 |`
- `docs/decisions/012-execution-contexts.md` 제목 아래: `> 결정 5 보완: [ADR-015](015-session-publisher.md) — 창으로 가는 턴 이벤트에는 순번이 없다. 에이전트 호스트 안의 발행 기록에만 순번을 둔다.` (결정 5 본문은 그대로)
- `app/src/agent/AGENTS.md` 단일 턴 이벤트 파이프라인 절 끝에 bullet: hook 원천 이벤트(중계 · forward sink · 승인 · 권한 모드 보고 · 사용자 중단 · 저장 실패 종료 · 백그라운드 공개)는 `src/agent/features/sessions/session-publisher.ts` 한 출구를 지난다 · 순번은 창에 안 감([ADR-015](../../../docs/decisions/015-session-publisher.md)) · 남은 직접 전송은 `scripts/policy/session-publisher-exits.test.ts`가 잠근다.
- `docs/arch/backend/runtime-ipc.md:112`(§2.1 개념 코드) → `//   → 저장 송신 → title → relay → 세션 발행기 → 창  (§2.4 순서)` · §2.4 `:139` 뒤 bullet: 창으로 가는 출구는 세션 발행기(`app/src/agent/features/sessions/session-publisher.ts`) 하나 — 무엇이 지나는지 · 순번은 창에 안 감 · `Decision rationale: [ADR-015](../../decisions/015-session-publisher.md)`.
- `docs/arch/backend/overview.md:177` → `a. 설정 사본·데이터 링크·세션 발행기·저장 스트림 송신기  # DB·설정 파일·비밀 저장소를 열지 않는다`.
- `docs/arch/execution-model.md:53` "턴 이벤트에 순번은 없다" → "창으로 가는 턴 이벤트에 순번은 없다(호스트 안 발행 순번은 창에 가지 않는다 — [ADR-015](../decisions/015-session-publisher.md))" (줄 이음은 2칸 들여쓰기).
- `docs/GLOSSARY.md` §2 `| **Main Process** |` 행 앞: `| **세션 발행기 (SessionPublisher)** | 에이전트 호스트에서 세션 이벤트를 창으로 보내는 단일 출구(\`app/src/agent/features/sessions/session-publisher.ts\`). 보낸 뒤 호스트 안 순번(\`seq\`)을 붙여 관찰자에게 알린다 — 순번은 창에 가지 않는다. 경로는 \`turn\`·\`direct\`·\`background\`. 근거 [ADR-015](decisions/015-session-publisher.md). |`

**정책 시험 등록 — `app/scripts/ui-thread-rules.mjs` `ALLOWED.n.policy`**

```js
      {
        file: 'scripts/policy/session-publisher-docs.test.ts',
        reason: '세션 발행기 결정 근거(ADR-015)·현재 상태 문서 앵커 — 문서를 문자열로 읽는다(0344 AT-02)'
      },
      {
        file: 'scripts/policy/session-publisher-exits.test.ts',
        reason: '에이전트 호스트 소스의 창 직접 전송·발행 자리 전수 스윕(0344 IT-01)'
      },
```

### 테스트 가능성

- electron/DB/native와 분리할 순수 파일: 발행기 구현은 전달 함수 3개만 주입받는다 — `electron`·전송 계층 import 없음(ST-01이 흉내로 돈다).
- 기존 메커니즘 재사용의 형상·시점: 송신기 큐(산출물 확인 대기)가 순서를 정하고 발행기는 그 뒤에 선다 — 큐가 내보내는 순서가 곧 순번 순서다(AC2가 확인 전·후 두 시점을 단언).
- 순서를 관측할 주입 경계: `publisher.observe`(순번) + 시험 전송의 `client.sent`(창 순서).

## 12. End-to-end 영향

### producer → consumer

```text
어댑터·조정기·채팅 단계(producer) → PublishInput(contract) → 발행기(전달·순번) → 창(consumer, 불변) + 관찰자(0345)
```

- producer 기준: 이벤트 객체는 지금 만들던 그대로다 — 발행기는 객체를 바꾸지 않고(ST-01 `toEqual` 원형 단언) 관찰 기록에만 순번을 붙인다.
- consumer 파생 규칙: 창은 그대로 `NormalizedEvent`·`BackgroundEvent`를 받는다. 관찰자는 `route`로 갈라 `turn`·`owner`를 읽는다.
- 파생 합성값이 정본을 우회하지 않는가: 순번은 관찰 기록 전용이고 창·저장에 쓰이지 않는다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `AgentBootstrap` 생성자 — 송신기 생성 | 발행기를 송신기 **앞**에서 만든다(송신기 `send`가 발행기를 쓴다). 생성 순서 외 부팅 단계 불변 | AC5 · AC8 |
| `registerChatHandlers` 호출 1곳(`bootstrap.ts`) | `ChatDeps.publisher` 필수 필드 추가 — 빠지면 typecheck가 막는다 | AC5 |
| `ChatDeps`·sink 흉내를 만드는 기존 시험 | 필수 필드·시그니처 변경 — 흉내 갱신 필요 | AC7 · AC8 |
| 버스 구독 3개 | 불변 | AC8 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: `AgentBootstrap` 생성자에서 송신기보다 먼저 1개 만든다. 수명 = 에이전트 호스트 프로세스.
- 취소/중단: 발행기는 취소 개념이 없다 — 중단 이벤트도 발행 1건이다(AC3·AC4).
- 종료/crash: 정리할 외부 자원이 없다(메모리 배열 2개). 종료 정착(`bootstrap.ts:839`)은 버스 → 중계 → 발행기로 간다. 호스트가 죽으면 순번·관찰자도 함께 사라진다.
- retry/timeout/partial failure: 전달 예외는 호출자로 간다(지금과 같다) — 송신기 `relay`·조정기의 기존 처리가 그대로 받는다. 관찰자 예외는 격리.
- cleanup/rollback: 해당 없음.
- 다중 저장소 쓰기: 해당 없음 — 발행기는 저장하지 않는다. 산출물(문서) 판정 사본은 `plan.md`·`INDEX.md` 두 곳이다.

## 14. 성능 / 상한 / 최적화

- 새 출력의 `원천 상한 × 배치 상한`: 해당 없음 — 창 출력 수 불변.
- 이벤트당 비용: 객체 스프레드 1회 + 관찰자 배열 복사 1회 + 큐 push/shift. 가장 잦은 이벤트는 텍스트 델타이고 관찰자 0이면 무시할 만하다. 재진입이 없으면 큐 길이는 0~1이다.
- 순번 상한: `Number.MAX_SAFE_INTEGER`(약 9.0e15) — 초당 1만 이벤트로도 2.8만 년.
- 캐시/호출 축소: 해당 없음.

## 15. 외부 구현 포트 / 문서 계약

- 해당 없음 — 외부·배포가 구현할 포트가 없다. 0345 관찰자가 이 계약의 첫 소비자다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 턴 이벤트에 순번을 두지 않는다 | ADR-012 결정 5(`012-execution-contexts.md:20`) | §3 D-003 · §11 문서 | 유지 — 본문 불변, ADR-015와 머리 줄이 호스트 안 순번으로 범위를 보완 |
| 버스 구독 순서 = 불변식의 SSOT, 조립 한 곳 | `app/src/agent/AGENTS.md` 파이프라인 절 · `host-assemblies-order.test.ts` | §3 D-004 · §9 | 유지 — bullet 하나 추가 |
| forward-only 이벤트는 버스를 타지 않는다 | 같은 절 | §4 · §9 | 유지 — forward sink가 발행기로 갈 뿐 버스 밖 그대로 |
| 세션 단일 스트림은 후속 handoff가 새 ADR로 | ADR-014 · 0343 D-006 | §3 D-010 | 유지 — ADR-015 |
| 단일 스트림·순번은 정규화 직후(입구) | 설계 문서 A3-1 | §3 D-003 | 변경 — 출구 순번(근거 §3) |
| `BackgroundEvent`를 union에 | 설계 문서 A4-2 | §3 D-006 | 변경 — 경로로 받음 |
| 버스 단계를 발행기로 옮김 | 설계 문서 A4-5 | §3 D-004 | 변경 — 단계 그대로, 출구만 |
| 시험은 자기 주체 + node + shared, 정책 스윕은 등록 | `app/src/AGENTS.md` · `check-ui-thread.mjs` (n) | §11 | 유지 — 정책 시험 2개 등록 |
| 설계 산출과 구현 산출은 다른 커밋 | `docs/handoff/AGENTS.md` | 마무리 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 기존 시험 흉내 갱신 누락 | VP-03·VP-07이 막는다. 원형에서 실패한 파일 수(VP-03 123건, VP-07 2건)로 범위를 미리 안다 |
| 관찰자 재진입이 순서를 깨뜨림 | 대기열 FIFO + `draining` 표지 — ST-01이 재진입 순서를 단언 |
| 관찰자 예외가 턴을 죽임 | 격리·보고(D-005) — ST-01 · 변이 M2 |
| 원형과 다른 서식으로 등록 변이가 `SKIP` | §11 서식 안내. `SKIP`은 게이트가 보고한다 |
| 설계 문서 A3-1·A4-2·A4-5와 다른 선택 | 창 계약 불변·되돌리기 쉬운 쪽. 사용자 검토 대기로 표시(§3) |

- 되돌리기 어려운 결정: 없음 — 창 계약·저장 형식·채널 불변. 새 타입은 에이전트 호스트 내부다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/agent/contracts/session-publisher.ts`(신규) · `app/src/agent/features/sessions/session-publisher.ts`(신규)
- `app/src/agent/app/agent-host/{bootstrap,persistence-sender}.ts`
- `app/src/agent/features/chat/{turn-sinks,turn-coordinator}.ts`
- `app/src/agent/app/chat-turn/{deps,index,approval,permission-mode-observer,background,send}.ts`
- `app/scripts/ui-thread-rules.mjs`
- 보호 시험 사본 4 · 의존 흉내를 고치는 기존 시험(VP-03·VP-07 등)
- `docs/decisions/015-session-publisher.md`(신규) · `docs/decisions/{README,012-execution-contexts}.md` · `docs/INDEX.md` · `docs/GLOSSARY.md` · `docs/arch/backend/{runtime-ipc,overview}.md` · `docs/arch/execution-model.md` · `app/src/agent/AGENTS.md` · `docs/generated/inventory.md`(재생성)

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 발행기 계약·구현 | VP-04 ST-01 0.7s | C1 항 변이 9 × 0.8s = 7.1s · M1 0.9s · M2 0.8s | 9.5s(사용자 PC 약 29s) | 150s |
| T2 — 출구 이주·조립·기존 시험 | VP-07 1.0s · VP-05 1.5s · VP-06 1.4s · VP-01 1.9s · VP-03 약 7.2s | M3~M7 5 × 2.2s = 11.2s · M10 약 2.2s · M8 1.9s · M9 1.7s | 30.0s(약 90s) | 330s |
| T3 — 문서·인벤토리·등록 | VP-02 AT-02 0.7s | — | 0.7s(약 2s) | 60s |
| 전체 | | | **40.2s(약 121s)** | **600 s** (작업 합 540s) |

- 측정 방법: 원형 적용 상태의 게이트 실측(`--label protosim`, 기록은 지움) — pair·변이 시간은 그 결과. VP-03은 원형에서 흉내 미갱신으로 실패해 77.3s가 걸렸으므로, 기준 커밋에서 같은 20파일을 실제 실행한 3.5s + 3.7s를 쓴다. M10은 같은 oracle의 M3~M7 시간으로 추정(원형에서 red 확인). 사용자 PC는 이 PC의 3배로 잡는다.
- `gate.mjs 0344 --dry-run`: 원형 적용 상태에서 pair 7 · 핵심 자리 3 · 이번 라운드 변이 19(C1 항 9 + 등록 10 — C2 항 13·C3 항 33은 이번 줄에 없어 0). 깨끗한 기준 트리에서는 C1 파일이 아직 없어 항 변이 계산이 `ENOENT`로 멈춘다(신규 파일이라 예상된 동작 — 구현 뒤 사라진다).
- 예산을 넘던 안: 없음. VP-03을 채팅 단계 전체가 아니라 출구를 지나는 20파일로 좁혔다.

### gate.json

`docs/handoff/0344-session-publisher/gate.json`이 정본이다 — base `4294ef0af9e75fb53555152f14f7311a03099e26` · cwd `app` · 보호 시험 4 · pair 7(VP-01~VP-07, 위 표) · coreSites C1~C3(§10) · mutants M1~M10 · equivalents 없음 · tasks T1 150s · T2 330s · T3 60s.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`. 이번 pair에 DB를 여는 시험은 없다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` + `node scripts/check-doc-inventory.mjs --check` + `node scripts/check-test-budgets.mjs`. CI는 GitHub Actions.
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다 — 0343 D-002·D-006·D-008 상속, D-013 해소는 설계자 결정으로 표시.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다(§8 — census A·B, 앵커 1회씩, VP-03·VP-06 기준 커밋 통과).
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 사본 없음).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 측정 40s → 사용자 PC 약 121s)이고 `gate.mjs 0344 --dry-run`이 형식 오류 없이 읽는다(신규 파일 `ENOENT`는 §19).
- [x] 선언 경계는 측정한 것만 적었다. IT-01은 fail-closed로 센다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행을 확인했다(0344 후보 행을 이 handoff로 승격). 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (rN)

| 필드 | 내용 |
|---|---|
| 구현 보고 | |
| 게이트 결과 | |
| 설계 대비 차이 | |
| Product/UX 파생 검토 | |
| 발견 | |

- 테스트 파일 규칙:
- CI:
- 대상 커밋: `(rN 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|

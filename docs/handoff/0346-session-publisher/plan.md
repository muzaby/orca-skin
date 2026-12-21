# Plan — 0346-session-publisher

> 재설계 시리즈 H2. 에이전트 호스트의 세션 이벤트 출구를 세션 발행기 하나로 모으고(버스 단계 → 발행기 단계),
> 산출물 확인 대기 줄을 세션 단위로 넓혀 세션 순서를 지킨다. 창이 받는 이벤트·채널은 그대로다.
> 맥락: [ACP v2 재설계 기획안](../0345-acp-session-contracts/acp-v2-redesign.md) §4·§8 · [ADR-015](../../decisions/015-acp-v2-session-protocol.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0346-session-publisher` |
| 작성자 | Claude Code |
| 일자 | 2026-12-11 |
| 매핑 | 재설계 시리즈 H2 — 보드 `## 새 handoff 후보` H2 행 승격 · 0344(대체 종료)의 출구 조사를 재사용 |
| 상태 | READY — V1 + ΔV1([§19-A](#19-a-δv1--구현-r1-plan_gap-정정), 구현 r1 PLAN_GAP 정정 · 2026-12-11) |
| V mode | `Baseline V`(V1) + `Delta V`(ΔV1) |
| 기준 V | `none` — 버스 순서·창 출력·저장 송신 큐는 기존 시험이 잠근 계약이라 INHERITED 노드의 REGRESSION pair로 둔다 |
| 이번 V revision | `ΔV1` — 보호 사본 경로 3개 변경(0344 경로와 겹침) · C2·C3 oracle 에 UT·송신기 시험 · VP-07 게이트 pair · 동치 6 · 세션 줄 이동이 옛 줄도 푼다(목록 C) · AT-01 사례 3 추가 · 변이 M7 |
| 유효 V | `V1 + ΔV1` |
| gate | `gate.json` · 보호 시험 `tests/` 4파일 · 시간 예산 600초 — 이 PC 시제품 실측 기준 약 470초 예상(§19) |
| gate (ΔV1) | 모사 트리 T1 실측 214초/300초(이 PC) — 작업 예산 T1 300 · T2 150 · T3 150(§19-A) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 세션 이벤트가 창으로 나가는 길이 둘로 갈린다 — 버스(`turn.event`, 구독 3단계 `app/src/agent/app/agent-host/bootstrap.ts:503-507`)와 버스 밖 직접 전송 12자리(0344 §8 census A). 또 산출물 확인 대기 줄이 턴마다 있어(`persistence-sender.ts:159-174`) 다음 턴·버스 밖 이벤트가 앞 턴의 대기 중인 이벤트를 앞지를 수 있다.
- 완료 후 달라지는 것: 세션 발행기 하나가 단계(저장 송신 → 제목 → 세션 순서 중계)를 갖고 버스를 대체한다. 같은 세션의 창 이벤트는 받은 순서대로 나간다.
- 성공 한 문장: 화면은 지금과 같고, 산출물 확인이 걸린 드문 경우에도 같은 세션 안에서는 이벤트가 받은 순서대로 보인다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | H2 = 출구를 하나로 모으고 세션 순서를 지킨다(버스 단계를 발행기 단계로, 산출물 확인 대기 줄을 세션 범위로). 동작 보존 | 재설계 합의 2026-12-11 · 보드 H2 행 |
| 명시 요구 | "345 구현 진행했고 pass 했다 다음 핸드오프를 설계하라" · "이어서 작업하라" | 라이브 세션 2026-12-11 |
| 명시 요구 | 호스트 간 순서·수명 보장은 Orcinus orca 호스트 규약이 갖는다 · hook 은 발행기 마지막 단계에서 관찰만 한다 | ADR-015 결정 2·7 · ADR-014 |
| 추론 의도 | H5(창 어휘 전환)·H6(hook)이 붙을 단일 출구를 동작 보존으로 먼저 만든다 — 추론 | 기획안 §11 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 0346 범위는 세션 이벤트 출구 단일화와 세션 순서다. 창 계약(이벤트·채널)은 바꾸지 않는다 | H5가 창 어휘를 바꾼다 | 사용자 합의(보드 H2 행) | ACTIVE | — |
| D-002 | ACP v2 기준 재설계 · 호스트 간 순서는 호스트 규약 책임 · 표기 "Orcinus orca"/`oo` | — | 사용자 2026-12-11 · 0345 D-001~D-004 | ACTIVE | — |
| D-003 | hook 은 관찰만 하고 발행기 마지막 단계에 붙는다 — 관찰 단계는 H6이 만든다. 0346은 관찰 API를 두지 않는다 | 소비자 없는 계약 표면을 두지 않는다(`shared/ipc.ts` 주석 규칙 · 0204) | ADR-014 · 설계 | ACTIVE | — |
| D-004 | 백그라운드 갱신은 지금처럼 저장을 확인한 뒤 공개한다(재설계 문서 결정 6 = 유지) | 동작 보존(D-001) | 기획안 §10 권장안 · 설계 | ACTIVE | — |
| D-005 | 발행기는 `app/src/agent/features/sessions/session-publisher.ts`, 계약은 `app/src/agent/contracts/session-publisher.ts`다. 조립(`bootstrap.ts`)이 단계 함수를 주입해 하나를 만든다 | features 는 app(저장 송신기)을 import 하지 못한다 — 주입 | `app/src/AGENTS.md` 레이어 DAG · 0344 §11 | ACTIVE | — |
| D-006 | 경로마다 단계가 정해져 있다(§5 표 A). `turn` = 저장 송신 → 제목 → 세션 순서 중계, 버스와 같은 순서 | 단계 순서는 기존 불변식(`app/src/agent/AGENTS.md` 단일 턴 이벤트 파이프라인) | 설계 | ACTIVE | — |
| D-007 | 버스(`TypedBus` `app/src/agent/infra/bus/`)와 `contracts/bus-events.ts`, 턴 sink(`TurnEventSink`)를 지운다. `TurnEmit` 타입은 발행기 계약으로 옮긴다 | 소비자가 사라진 파일은 배치 규칙 (m) 미도달 위반이다 · 출구가 둘이면 순서를 한곳에서 못 지킨다 | 설계 | ACTIVE | — |
| D-008 | 세션 순서: 같은 세션의 어느 턴이든 산출물 확인을 기다리면 그 세션의 뒤 중계(다음 턴의 스트림 · `relay` 경로 이벤트)는 받은 순서대로 기다린다. 세션 키는 `turn.dbSessionId`, 아직 없으면 그 턴이다. 세션 id 가 정해지면 기다림과 줄 선 이벤트를 세션 줄로 옮긴다. 실패한 턴은 기다림에서 빠지고 자기 줄 선 이벤트는 버린다 | 재설계 합의(대기 줄을 세션 범위로) · 실패한 턴이 다음 턴을 막으면 화면이 멈춘다 | 설계 | ACTIVE | — |
| D-009 | 저장하지 않는 그 턴의 창 이벤트(합성 종료·재시도·중단 · 사용자 행 커밋 · 승인 요청·해소 · 사용자 중단)는 `relay` 경로로 세션 순서를 따른다. 세션 범위 갱신(`session.updated` 5자리)과 저장 실패 종료는 `direct`(바로), 백그라운드는 `background`(방송)다. hook 원천이 아닌 직접 전송 24자리는 그대로 둔다(H4·H5가 다시 쓴다) | 승인·종료가 앞 이벤트를 앞지르지 않는다 · 실패 종료는 그 턴의 줄을 버린 뒤라 바로 간다 | 0344 §10 표 재사용 + 설계 | ACTIVE | — |
| D-010 | 저장 송신 예외는 발행 호출자에게 그대로 간다(턴 실패 — 버스 critical 과 같다). 제목·중계·바로 보냄·방송 예외는 발행기가 보고(`session.publisher.stage-failed`, warn)하고 계속한다 | 순서 줄 뒤로 미뤄진 전송은 호출자에게 예외를 돌려줄 수 없다 — 창 전달을 한결같이 격리한다 | 설계 | ACTIVE | — |
| D-011 | 결정 근거는 새 ADR-016 에 둔다. 버스를 서술하는 현재 상태 문서 6곳을 고친다 | ADR 은 고쳐 쓰지 않는다 | `docs/AGENTS.md` | ACTIVE | — |
| D-012 | 보호 시험 사본 경로는 다른 handoff `gate.json` 의 대상과 겹치지 않는다 — ST `app/src/agent/features/sessions/session-publisher.stages.test.ts` · IT `app/scripts/policy/session-event-exits.test.ts` · AT-02 `app/scripts/policy/session-publisher-adr.test.ts`(AT-01 은 그대로) | 대체 종료된 0344 `gate.json` 이 앞의 세 경로를 보호 사본으로 갖고 있어 훅이 r1 사본 커밋을 막았다(`check-handoff.mjs` `checkProtected`) | ΔV1 · 구현 r1 보고 | ACTIVE | — |
| D-013 | 턴이 세션을 옮기면(`rebind`) 그 턴의 기다림·줄 선 이벤트를 새 줄로 옮긴 뒤 **옛 줄도 푼다**(`drain(from)`). `from === to` 방어 줄은 지운다 — 호출자가 id 가 바뀐 때만 부르므로 두 줄은 늘 다르다 | 현재 결함 — 옛 줄에 남은 다른 턴 이벤트가 기다릴 턴 없이 멈춘다(r1 코드에서 AT-01 새 사례 실패로 재현) | ΔV1 · 설계 대조 | ACTIVE | — |
| D-014 | 핵심 자리 C2·C3 의 oracle 은 AT-01 + 구현자 UT(`persistence-sender.session-line.test.ts`) + 기존 송신기 시험(`persistence-sender.test.ts`)이고, VP-07 을 게이트 pair 로 돈다. 공개 동작으로 관측할 수 없는 동치 6개는 `gate.json equivalents` 에 근거와 둔다 | V1 은 UT 를 oracle 에서 빼 생존 변이 16이 났다(`evidence/gate/r1.md`) | ΔV1 · 구현 r1 PLAN_GAP | ACTIVE | — |

### 갱신 메모

- 새로 추가: D-001~D-011(Baseline). 변경 0.
- 설계자 결정(보고에 올림): D-008(세션 키·실패 처리) · D-009(승인·종료를 세션 순서로) · D-010(창 전달 예외 격리).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-006·D-010 ↔ AC4 · D-008 ↔ AC1~AC3 · D-007·D-009 ↔ AC5 · D-001·D-004 ↔ AC6 · D-011 ↔ AC7 · D-005 ↔ AC5.
- ΔV1(2026-12-11, 구현 r1 PLAN_GAP 정정): D-012~D-014 추가 · 기존 ACTIVE 변경 0. 대조: 충돌 0 — D-013 ↔ AC3′ · D-012 ↔ AC4·AC5·AC7(사본 경로) · D-014 ↔ VP-07.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 출구가 둘이라 한 지점에서 순서를 지킬 수 없다 | `bootstrap.ts:503-507` 버스 구독 · 버스 밖 직접 전송 12(0344 §8) |
| 이미 충족하는가 | 아니오 — 대기 줄이 턴 단위다 | `persistence-sender.ts:62-68` `TurnState.queue` |
| 더 작은 해법 | 0344 안(버스 유지, 발행기를 중계 뒤에)은 기각 — 사용자가 합의한 H2 범위가 "버스 단계를 발행기 단계로"다 | 보드 H2 행 · 0344 머리 주석 |
| 선행 자료 대조 | 0344 census 를 다시 셌다 — 창 전송 운반 줄 번호가 그대로다(코드 불변) | §8 |
| 기존 결정 충돌 | 버스 순서 불변식은 단계 순서로 그대로 옮긴다. `host-assemblies-order.test.ts` 의 버스 문자열 단언은 발행기 조립 단언으로 바꾼다 | `scripts/policy/host-assemblies-order.test.ts:33-38` |

- 사용자에게 올릴 결정: 없음 — D-008~D-010을 보고에 적는다.
- 코드 조사로 닫은 사실: 시제품(발행기 + 세션 줄)에서 기존 파이프라인 시험 73파일·733건 통과(§19).

## 5. 동작 / 사용자 흐름

```text
어댑터 → TurnCoordinator.emit ─┐
정착 합성(settle · 종료 정착) ──┼→ publish{turn} → 저장 송신(critical) → 제목 → 세션 순서 중계 → 창
합성 종료·재시도·중단 · 사용자 행 커밋 · 승인 · 사용자 중단 → publish{relay} → 세션 순서 중계 → 창
세션 범위 갱신 · 저장 실패 종료 → publish{direct} → 창(바로)
백그라운드(저장 확인 뒤) → publish{background} → 모든 창
세션 순서 중계: 같은 세션에서 확인을 기다리는 턴이 있으면 받은 순서대로 줄 → 확인이 끝나면 차례대로
```

**표 A — 경로와 단계**

| 경로 | 단계(순서) | 예외 |
|---|---|---|
| `turn` | 저장 송신 → 제목 → 세션 순서 중계 | 저장 송신은 전파, 나머지 보고 |
| `relay` | 세션 순서 중계 | 보고 |
| `direct` | 창 하나로 바로 | 보고 |
| `background` | 모든 창 방송 | 보고 |

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 창에 보이는 결과 |
|---|---|---|
| 확인 대기 없음 | 모든 경로가 바로 나감 | 지금과 같다 |
| 턴 A가 산출물 확인 대기 | A의 뒤 이벤트·같은 세션 턴 B·`relay` 이벤트가 줄 | 확인 뒤 받은 순서대로(지금은 B·승인·종료가 앞지를 수 있다) |
| 다른 세션 | 줄과 무관 | 바로 |
| 세션 범위 갱신(`direct`) | 줄과 무관 | 바로(지금과 같다) |
| 턴 A 저장 실패 | A의 줄 선 이벤트 버림 · 실패 오류 바로 · 같은 세션 B 풀림 | 오류 → B |
| 저장 송신 예외 | 발행이 던짐 → 턴 실패 경로 | 그 이벤트는 창에 안 감(지금과 같다) |

### 파생 UX / 엣지케이스

- 지연: 확인 대기는 데이터 호스트 왕복 한 번이다. 줄은 그동안만 선다.
- restart: 줄은 메모리 상태다. 호스트가 재기동하면 사라지고, 데이터 호스트 상실은 지금처럼 그 턴들을 실패로 끝낸다.

## 6. 범위 / 비범위

- **범위**: 발행기 계약·구현 · 저장 송신기 세션 줄 · 출구 이주(버스 emit 3 · 버스 구독 3 · 턴 sink forward 3·relay 2 · 직접 전송 12) · 버스·sink 삭제 · 기존 시험 흉내 갱신 · ADR-016 · 현재 상태 문서 6곳 · 정책 시험 2 등록.
- **비범위**: 창 계약 · hook 원천이 아닌 직접 전송 24자리 · 관찰(hook) 단계(H6) · 데이터 호스트 · renderer · `LifecycleEmitter`.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 관찰(hook) 단계 | 아니오 | H6 |
| 직접 전송 24자리(턴 전 거절 · 취소 응답 · 대기열 표시 · 준비 진행 · 주인 없는 방송) | 아니오 | H4·H5 |
| 백그라운드의 세션 순서 | 아니오 | H5(세션 이벤트로 합칠 때) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 실제 저장 송신기 + 실제 발행기, 세션 s1 턴 A가 산출물 확인 대기 When A의 스트림·`relay` 이벤트, 같은 세션 턴 B, 다른 세션 C, `direct` 갱신을 발행 Then 확인 전 창 = [A 앞 이벤트, C, direct 갱신] · 저장 스트림은 받은 순서대로 이미 나감 · 확인 뒤 창에 [확인된 이벤트, A 뒤 이벤트, A relay, B] 순 | `tests/session-order.test.ts` → `app/src/agent/app/agent-host/session-order.test.ts` | `bootstrap.ts` 발행기 → 저장 송신기 `relay` → `sendChatEvent` |
| R-01 | AT-01 / AC2 | Given A 확인 대기 · A·B 줄 When `turn.persistFailed`(A) Then A 실패 1 · 창 = [오류, B] · 확인이 늦게 끝나도 더 나가지 않음 | 위와 같음 | 데이터 호스트 통지 → 송신기 `fail` |
| R-01 | AT-01 / AC3 | Given 세션 id 없는 턴 A가 확인 대기 When A가 `session.updated`(s9) 뒤 같은 세션 턴 B 발행 Then B는 줄 선다 · 확인 뒤 [A 확인 이벤트, A 갱신, B] | 위와 같음 | 송신기 `onTurnEvent` → 세션 줄 이동 |
| R-01 (ΔV1) | AT-01 / AC3′ | ① 세션 x 의 턴 A 가 확인 대기, 같은 세션 B 가 줄 선 뒤 A 가 `session.updated`(y)로 옮기면 B 가 바로 풀린다 ② 기다림이 없는 턴이 세션을 정해도 그 세션 다른 턴은 막히지 않는다 ③ 세션 id 없는 이벤트는 턴의 세션 키를 바꾸지 않고, 같은 id 의 `session.updated` 는 줄 선 이벤트를 잃지 않는다 | `tests/session-order.test.ts`(원본 변경 — 사례 3 추가) | 송신기 `onTurnEvent` → `rebind` |
| SD-01 | ST-01 / AC4 | Given 흉내 단계 When 네 경로로 발행 Then 표 A의 단계·순서 · 저장 송신 예외는 전파(뒤 단계 없음) · 나머지 예외는 `(stage, error, input)`로 보고하고 계속 | `tests/session-publisher.test.ts` → `app/src/agent/features/sessions/session-publisher.test.ts` | 발행기 |
| AR-01 | IT-01 / AC5 | Given 에이전트 호스트 소스(시험 제외) Then 버스·`TurnEventSink` 없음 · 창 전송 함수 값 사용 = bootstrap 7 · enqueue 3 · index 3 · send 15 · `.publish({route})` = §10 표 · 발행기 생성은 `bootstrap.ts` 1회, 단계가 `onTurnEvent`·`maybeStart`·`relay` 에 잇닿음 | `tests/session-publisher-exits.test.ts` → `app/scripts/policy/session-publisher-exits.test.ts` | 소스 정적 |
| R-03 | AT(기존) / AC6 | Given 기존 파이프라인 시험(조정기 4 · 송신기 4 · 정착 · 조립 순서 · chat-turn 디렉터리) Then 창 출력·순서·critical 단언이 그대로 통과(흉내만 갱신, 단언 불변 — `host-assemblies-order` 의 버스 문자열 단언만 발행기 조립 단언으로) | 기존(§19 VP-05) | 채팅 단계 → 발행기 → 창 |
| R-02 | AT-02 / AC7 | Given 문서 트리 Then ADR-016(결정·포기한 것·invariant · 세 경로 · ADR-015·이 plan 링크) · README 행 · `docs/INDEX.md` 링크 · 현재 상태 문서 8개에 `TypedBus`·`bus.emit`·`infra/bus`·`OoBusEvents`·`MainBus`·`bus-events.ts` 0 · 에이전트 호스트 가이드·`runtime-ipc.md`·GLOSSARY "세션 발행기" 행이 발행기를 가리킴 | `tests/session-publisher-docs.test.ts` → `app/scripts/policy/session-publisher-docs.test.ts` | 문서 |
| AR-02 | IT-02 / AC8 | Given 구현 트리 When VP-06 명령 Then 배치·시험 경계·문서 링크·이름 표기·eslint(`--max-warnings 0`, 새 파일·보호 사본) 통과 | 명령 pair | CI 가드 |

### AC 검증 주의사항

- 보호 시험 실패 확인: 사본 위치에 복사 → 실행 → 4파일 모두 실패(모듈 없음 2 · IT-01 4/4 · AT-02 4/4) → 사본 삭제.
- 통과 확인: §11 목록 A·B + 송신기 diff 시제품에서 ST-01·AT-01 11/11 · 등록 변이 6/6 red · 기존 파이프라인 73파일 733건 통과 · 새 파일·보호 사본 eslint 0 → 시제품 되돌림.
- IT-01의 TO-BE 개수는 현재 트리 실측(bootstrap 6 · approval 2 · background 1 · enqueue 3 · index 4 · permission-mode 1 · send 20)에서 §10 이주 표를 빼고 더해 만들었다 — bootstrap 의 `typeof broadcastChatEvent` 형식 참조 1을 센다.
- 사람 실기: 없음.

## 7-A. V / Trace Matrix

- V mode: Baseline V. INHERITED 노드 기준선은 `b4a8fafe` 와 기존 시험 파일이다.

### Node registry

| Node | 레벨 | 계약 | provenance | 기준선 |
|---|---|---|---|---|
| R-01 | R | AC1~AC3 세션 순서 | NEW | — |
| R-02 | R | AC7 결정·문서 | NEW | — |
| R-03 | R | AC6 창 출력·버스 단계 불변식 | INHERITED | `b4a8fafe` · 기존 시험 |
| SD-01 | SD | AC4 발행기 단계·예외 | NEW | — |
| AR-01 | AR | AC5 출구 단일화 | NEW | — |
| AR-02 | AR | AC8 저장소 가드 | INHERITED | `ui-thread-rules.mjs` 등 |
| MD-01 | MD | 송신기 세션 줄 규칙 칸(§10) | CHANGED | `persistence-sender.ts:62-174` |

### Pair registry

| Pair | left ↔ right | requiredness | path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 발행기 → 송신기 `onTurnEvent`·`relay` → 창 | `tests/session-order.test.ts` | C2 · C3 · M4~M6 | T1 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | `publish` → 단계 | `tests/session-publisher.test.ts` | C1 · M1~M3 | T1 |
| VP-03 | R-02 ↔ AT-02 | REQUIRED | 문서 | `tests/session-publisher-docs.test.ts` | — | T3 |
| VP-04 | AR-01 ↔ IT-01 | REQUIRED | 에이전트 호스트 출구 전부 | `tests/session-publisher-exits.test.ts` | — | T2 |
| (ΔV1) 사본 경로 | — | — | — | ST `app/src/agent/features/sessions/session-publisher.stages.test.ts` · IT `app/scripts/policy/session-event-exits.test.ts` · AT-02 `app/scripts/policy/session-publisher-adr.test.ts`(D-012) | — | — |
| VP-05 | R-03 ↔ AT(기존) | REGRESSION | 채팅 단계 → 발행기 → 창 | 기존 10파일 + `src/agent/app/chat-turn` | — | T2 |
| VP-06 | AR-02 ↔ IT-02 | REGRESSION | 저장소 가드 | 명령(`gate.json`) | — | T3 |
| VP-07 | MD-01 ↔ UT-01 | REQUIRED | 송신기 세션 줄 | 구현자 — `persistence-sender.test.ts` 에 §10 규칙 칸 입력 | C2 · C3(항 변이) | T1 |
| VP-07 (ΔV1) | MD-01 ↔ UT-01 | REQUIRED | 송신기 세션 줄 | 구현자 `src/agent/app/agent-host/persistence-sender.session-line.test.ts` — 게이트 pair 로 돈다 · §10 규칙 칸 ①~④·⑥~⑧ | C2 · C3(항 변이 · oracle 에 포함) | T1 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 버스는 `turn.event` 하나 — 동기·등록순, critical 은 전파, 나머지는 격리(`bus.listener.failed`) | `app/src/agent/infra/bus/index.ts:5-15` · `contracts/bus-events.ts:13-21` |
| 구독 3: 저장 송신(critical) → 제목(`session.updated`·`telemetry`) → 중계 | `bootstrap.ts:503-507` |
| emit 3: 조정기 · chat-turn 정착 · 종료 정착 | `features/chat/turn-coordinator.ts:145` · `app/chat-turn/index.ts:50` · `bootstrap.ts:839` |
| 턴 sink: `forward(owner, ev)`(3: `:379`·`:694`·`:717`) · `relay(turn, ev)`(2: `:238`·`:487`) | `features/chat/turn-sinks.ts:39-42` · `send.ts:539-542` |
| 대기 줄은 턴마다 — `pending`·`queue`, 확인 대상은 `output.captured`·산출물 영수증 도구 결과 | `persistence-sender.ts:62-68` · `:91-95` · `:159-174` |
| 턴 하나의 저장 실패: `onNotify('turn.persistFailed', {turnKey})` → `fail` | `persistence-sender.ts:361-366` |
| 실패한 턴의 중계: 자기 확인이 남았으면 버리고 아니면 바로 보낸다 — 기존 시험이 잠금 | `persistence-sender.ts:166-174` · `persistence-sender.test.ts:923-946` |
| 버스 결합 파일: 프로덕션 7 · 시험 11 | `rg -l "MainBus\|OoBusEvents\|TurnEmit\|TypedBus\|bus\.emit\|bus\.on(" app/src app/scripts` |
| 버스를 서술하는 현재 상태 문서: `overview.md:121·128·180` · `runtime-ipc.md:111·129·131` · `app/AGENTS.md:51` · `app/src/AGENTS.md:43·59` · `app/src/agent/AGENTS.md:44-46` | `rg` 이번 턴 |
| 새 정책 시험 2개는 `ALLOWED.n.policy` 등록이 필요하다 | `app/scripts/ui-thread-rules.mjs` (n) · 0345 실측 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 창 전송 함수 값 사용(AST, import 제외) | IT-01 census 를 현재 트리에서 실행 | 37 | bootstrap 6 · approval 2 · background 1 · enqueue 3 · index 4 · permission-mode 1 · send 20 |
| 이주(제거) | 0344 §10 표 | 12 | approval 2 · background 1 · index 1 · permission-mode 1 · send 5(갱신 4 + sink 1) · bootstrap failTurn 1 · (bootstrap 송신기 `send` 는 최종 전달로 남는다) |
| TO-BE | 37 − 12 + 발행기 전달 2 | 27 | bootstrap 7 · enqueue 3 · index 3 · send 15 |
| 발행 호출 TO-BE | §10 표 | 18 | turn 3 · relay 8 · direct 6 · background 1 |

## 9. Architecture — AS-IS → TO-BE

### AS-IS

```text
조정기 emit · 정착 ─ bus.emit('turn.event') ─┬ 저장 송신(critical) ─ 제목
                                              └ 중계 → 턴 줄 → sendChatEvent
조정기 forward(owner) ─────────────────────────→ sendChatEvent(바로)
조정기 relay · 승인 · 사용자 중단 · 갱신 · 실패 종료 · 백그라운드 → 각자 sendChatEvent / broadcast
```

### TO-BE

```text
조정기 emit · 정착 ─ publish{turn} ─ 저장 송신(critical) → 제목 → 세션 줄 → sendChatEvent
조정기 종료·재시도·중단·커밋 · 승인 · 사용자 중단 ─ publish{relay} ─ 세션 줄 → sendChatEvent
세션 갱신 · 저장 실패 종료 ─ publish{direct} → sendChatEvent
백그라운드 ─ publish{background} → broadcastBackgroundEvent
```

### AS-IS → TO-BE Delta

| 축 | AS-IS | TO-BE | 이유 | V |
|---|---|---|---|---|
| 책임 | 버스 + 출구 6파일 | 발행기 1 + 조립 주입 | D-005·D-007 | AR-01 / VP-04 |
| 흐름 | 버스 3단계 · 버스 밖 직행 | 경로별 단계(표 A) | D-006·D-009 | SD-01 / VP-02 |
| 상태 | 턴 줄 | 세션 줄 | D-008 | R-01·MD-01 / VP-01·VP-07 |
| 오류 | 직접 전송 예외는 호출자로 | 창 전달 예외 보고 | D-010 | SD-01 / VP-02 |
| 계약 | `MainBus` · `TurnEventSink` · `TurnEmit`(bus-events) | `SessionPublisher` · `PublishInput` · `TurnEmit`(session-publisher) | D-007 | AR-01 |

## 10. 계약 / 강제 지점

**이주 표(IT-01 이 잠근다)** — 자리마다 `publish` 호출 하나를 둔다(도우미 함수로 묶지 않는다).

| AS-IS 자리 | 이벤트 | TO-BE |
|---|---|---|
| `turn-coordinator.ts:145` `emit` | 스트림 · 정착 | `this.deps.publisher.publish({ route: 'turn', turn, event: ev })` |
| `chat-turn/index.ts:50` `emitTurn` | 정착 | `publisher.publish({ route: 'turn', turn, event: ev })` |
| `bootstrap.ts:839` 종료 정착 | 정착 | `publisher.publish({ route: 'turn', turn, event: ev })` |
| `turn-coordinator.ts:238·487` `forward.relay` | message.committed | `publish({ route: 'relay', turn, event })` |
| `turn-coordinator.ts:379·694·717` `forward.forward` | turn.aborted interrupted · error · turn.retrying | `publish({ route: 'relay', turn, event })` |
| `approval.ts:72·75` | permission.requested · resolved | `relay` · 그 턴 |
| `chat-turn/index.ts:78` | turn.aborted user_cancelled | `relay` · 그 턴 |
| `bootstrap.ts:239` `failTurn` | error | abort 뒤 `direct` · `owner: turn.owner` · `turn` |
| `send.ts:350·418·575·719` · `permission-mode-observer.ts:23` | session.updated | `direct` · `turn: null` |
| `background.ts:17` | BackgroundEvent | `publish: (event) => deps.publisher.publish({ route: 'background', event })` |
| `bootstrap.ts:503-507` 버스 구독 | — | 지움 — 발행기 deps `persist`·`title`·`relay` |
| `send.ts:539-542` sink 조립 | — | 지움 — 조정기에 `publisher` |

발행 호출 TO-BE: bootstrap turn 1·direct 1 · turn-coordinator turn 1·relay 5 · index turn 1·relay 1 · approval relay 2 · send direct 4 · permission-mode direct 1 · background background 1.

**핵심 자리와 등록 변이**

| ID | 자리(TO-BE) | 원문 인용 | oracle | 변이 |
|---|---|---|---|---|
| C1 | `features/sessions/session-publisher.ts:34-59` | SD-01 · D-006·D-010 | ST-01 | 항 0 · M1(단계 맞바꿈) · M2(저장 송신 격리) · M3(relay 를 바로 보냄) |
| C2 | `app/agent-host/persistence-sender.ts:156-214` | AC1·AC2 · D-008 | AT-01 | 항 26 · M4(세션 키 제거) · M5(실패 턴 기다림 유지) |
| C3 | `persistence-sender.ts:222-282` | AC3 · D-008 | AT-01 | 이번 라운드 변경 줄 항 약 5 · M6(세션 줄 이동 제거) |
| C2·C3 (ΔV1) | C2 `persistence-sender.ts:156-220` · C3 `227-288`(목록 C ΔV1 좌표) | 같음 + D-013 | AT-01 + UT + `persistence-sender.test.ts` | 항 변이(변경 줄) 28 · 동치 6(182 `if1`·`and2`·`and3`·`and4` · 192 `and2` · 214 `and4`) · M7(`drain(from)` 제거) |

**규칙 칸 → UT 입력 칸(MD-01, 구현자가 `persistence-sender.test.ts` 에 쓴다)**

| 규칙 칸 | 입력 | 기대 |
|---|---|---|
| ① 줄도 기다림도 없음 | 확인 대상 없는 이벤트 | 바로 보냄 |
| ② 같은 세션 다른 턴이 기다림 | 턴 A 확인 대기, 턴 B `relay` | B 줄 · A 확인 뒤 B |
| ③ 실패한 턴의 중계 | 실패 뒤 자기 확인 남음 / 없음 | 버림 / 바로 보냄(줄 안 섬) |
| ④ 세션 id 가 바뀜 | 턴 A(id X)에 줄 선 이벤트 있음, `session.updated` Y | A의 이벤트·기다림이 Y 줄 끝으로 · X 줄에서 빠짐 |
| ⑤ 빈 세션 줄 정리 | 확인 끝나고 줄 빔 | 그 세션 줄이 지워진다(다음 발행이 새 줄) |
| ⑥ 확인이 여러 개 | 같은 턴 확인 2개 | 둘 다 끝나야 풀린다 |
| ③′ (ΔV1) 실패한 턴의 오류 | 실패 뒤 자기 확인 없음 · 영수증 없는 오류 / 영수증(`failure`) 오류 | 바로 보냄 / 버림 — 214행 항 변이 `and2`·`and5` 를 잡는 입력 |
| ④′ (ΔV1) 옛 줄 풀림 | 세션 x 턴 A 확인 대기 · B(x) 줄 · A 가 y 로 | B 바로 · A 의 이벤트는 y 줄 끝 |
| ④″ (ΔV1) 기다림 없는 이동 | 확인 없는 턴 A(null) 가 s9 로 · B(s9) 중계 | B 바로 |
| ⑦ (ΔV1) id 없는 이벤트 | A(s1) 확인 대기 · A 의 `error`(sessionId 없음) · B(s1) 중계 | B 줄(키 그대로) |
| ⑧ (ΔV1) 같은 id 갱신 | A(s1) 줄 선 이벤트 · A 의 `session.updated`(s1) | 줄 선 이벤트 유지 · 확인 뒤 차례로 |
| ⑤ (ΔV1 정정) | — | 빈 세션 줄 정리는 메모리 성질이라 공개 동작으로 관측할 수 없다 — UT 칸에서 빼고 182행 항 변이를 동치로 둔다(D-014) |

- census: 창 전송 운반 줄은 IT-01 AST 가 전수로 센다(import·속성 이름 제외, 모르는 route 는 `?`로 실패 — fail-closed).
- **선언 경계**: 백그라운드·`direct`는 세션 줄을 거치지 않는다(D-004·D-009). 줄은 확인 대기 동안만 선다 — 확인 응답이 오지 않으면 데이터 호스트 상실 경로(`onClosed` → 모든 턴 실패)가 푼다.

## 11. 구현 설계

| 파일 | 변경 |
|---|---|
| `app/src/agent/contracts/session-publisher.ts` (신규) | 목록 A 그대로 |
| `app/src/agent/features/sessions/session-publisher.ts` (신규) | 목록 B 그대로 |
| `app/src/agent/app/agent-host/persistence-sender.ts` | 목록 C(diff) 그대로 — `send` 주석의 "그 턴의 순서" → "그 세션의 순서" 는 덧붙여도 된다 |
| `app/src/agent/app/agent-host/bootstrap.ts` | 버스 생성·구독 삭제 · `createSessionPublisher<ClientRef>({ persist: (turn, ev) => this.sender.onTurnEvent(turn, ev), title: (turn, ev) => { if (ev.type === 'session.updated' \|\| ev.type === 'telemetry') titles.maybeStart(turn) }, relay: (turn, ev) => this.sender.relay(turn, ev), sendChat: sendChatEvent, broadcastBackground: broadcastBackgroundEvent, reportStageError: … reportError({ event: 'session.publisher.stage-failed', scope: 'chat', title: 'eventDeliveryFailed', level: 'warn', error, data: { stage, route: input.route, type: input.event.type } }) })` · `failTurn` · 종료 정착 · 채팅 핸들러에 `publisher` |
| `app/src/agent/features/chat/turn-coordinator.ts` | deps `bus`·`forward` → `publisher: Pick<SessionPublisher<W>, 'publish'>` · §10 표 |
| `app/src/agent/features/chat/turn-sinks.ts` | `TurnEventSink` 삭제 |
| `app/src/agent/features/chat/settle.ts` | `TurnEmit` import 를 `contracts/session-publisher` 로 |
| `app/src/agent/app/chat-turn/{deps,index,approval,permission-mode-observer,background,send}.ts` | `ChatDeps.bus` → `publisher` · §10 표 |
| `app/src/agent/infra/bus/index.ts` · `index.test.ts` · `app/src/agent/contracts/bus-events.ts` | 삭제 |
| 기존 시험(버스 결합 11 · chat-turn 흉내) | 흉내만 갱신, 단언 불변 — `host-assemblies-order.test.ts:33-38` 의 버스 문자열 단언은 "발행기 deps 의 `persist`·`title`·`relay` 가 각각 `onTurnEvent`·`maybeStart`·`relay`" 단언으로 |
| `app/scripts/ui-thread-rules.mjs` | `ALLOWED.n.policy` 끝에 `session-publisher-exits.test.ts`('에이전트 호스트 소스의 세션 이벤트 출구 전수 스윕(0346 IT-01)') · `session-publisher-docs.test.ts`('ADR-016 ↔ 현재 상태 문서의 경로·버스 서술 대조(0346 AT-02)') |
| `app/scripts/ui-thread-rules.mjs` (ΔV1) | 등록할 두 파일 이름은 `scripts/policy/session-event-exits.test.ts`('에이전트 호스트 소스의 세션 이벤트 출구 전수 스윕(0346 IT-01)') · `scripts/policy/session-publisher-adr.test.ts`('ADR-016 ↔ 현재 상태 문서의 경로·버스 서술 대조(0346 AT-02)')다(D-012). ADR-016 이 적는 출구 시험 경로도 `app/scripts/policy/session-event-exits.test.ts` |
| 문서 | ADR-016(`docs/decisions/016-session-publisher.md` — 문제 · 결정 D-005~D-010 · 근거 · 포기한 것(0344 안 · 관찰 API 지금 두기 · 백그라운드 세션 줄) · invariant · 검증) · README 행 · `docs/INDEX.md` 링크 · 버스 서술 6곳을 발행기 서술로 · GLOSSARY `| **세션 발행기 (SessionPublisher)** |` 행 |
| `docs/generated/inventory.md` | `check-doc-inventory.mjs` 로 재생성(contracts·infra 모듈 수 변화) |

### 목록 A — `app/src/agent/contracts/session-publisher.ts`

```ts
// 세션 발행기 계약 (0346 · ADR-016) — 에이전트 호스트가 세션 이벤트를 저장·제목·창으로 내는 단일 출구.
//
// 경로마다 지나는 단계가 정해져 있고 단계 순서는 발행기 하나가 갖는다(저장 송신 → 제목 → 세션 순서 중계).
// 창으로 가는 이벤트·채널은 그대로다 — 창 계약은 새 어휘로 옮기는 handoff 가 바꾼다(ADR-015).

import type { BackgroundEvent } from '../../shared/background-task'
import type { NormalizedEvent } from '../../shared/ipc'
import type { TurnContext } from '../../node/contracts/turn'

export type PublishInput<W = unknown> =
  // 턴 스트림 이벤트(어댑터 · 정착 합성) — 저장 송신 → 제목 → 세션 순서 중계.
  | { route: 'turn'; turn: TurnContext<W>; event: NormalizedEvent }
  // 저장하지 않는 그 턴의 창 이벤트(합성 종료·재시도·중단 · 사용자 행 커밋 · 승인 · 사용자 중단) — 세션 순서 중계.
  | { route: 'relay'; turn: TurnContext<W>; event: NormalizedEvent }
  // 순서 줄을 거치지 않고 바로 보내는 창 이벤트 — 세션 범위 갱신은 turn null, 저장 실패 종료는 그 턴.
  | { route: 'direct'; owner: W; turn: TurnContext<W> | null; event: NormalizedEvent }
  // 저장이 확인된 백그라운드 작업 이벤트 — 모든 창에 방송한다.
  | { route: 'background'; event: BackgroundEvent }

export interface SessionPublisher<W = unknown> {
  // `turn` 경로의 저장 송신 예외는 호출자에게 그대로 간다(턴 실패). 다른 단계의 예외는 발행기가 보고한다.
  publish(input: PublishInput<W>): void
}

// 정착·종료 경로가 쓰는 턴 스트림 방출 콜백 — `turn` 경로로 발행한다.
export type TurnEmit<W = unknown> = (turn: TurnContext<W>, ev: NormalizedEvent) => void
```

### 목록 B — `app/src/agent/features/sessions/session-publisher.ts`

```ts
// 세션 발행기 (0346 · ADR-016) — 계약은 `contracts/session-publisher.ts`.
//
// 경로 → 단계:
// - turn: 저장 송신(critical — 던지면 그대로 전파) → 제목(격리) → 세션 순서 중계(격리)
// - relay: 세션 순서 중계(격리)
// - direct: 창 하나로 바로 보냄(격리)
// - background: 모든 창 방송(격리)
// 격리된 단계의 예외는 보고하고 다음 단계와 다음 발행을 계속한다.

import type { BackgroundEvent } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { TurnContext } from '../../../node/contracts/turn'
import type { PublishInput, SessionPublisher } from '../../contracts/session-publisher'

export type PublisherStage = 'title' | 'relay' | 'direct' | 'background'

export interface SessionPublisherDeps<W> {
  // 저장 송신 — 저장 스트림으로 보낸다. 던지면 그 턴의 실패다.
  persist(turn: TurnContext<W>, event: NormalizedEvent): void
  // 제목 생성 트리거.
  title(turn: TurnContext<W>, event: NormalizedEvent): void
  // 세션 순서 중계 — 같은 세션에서 확인을 기다리는 이벤트가 있으면 그 뒤로 줄을 선다.
  relay(turn: TurnContext<W>, event: NormalizedEvent): void
  // 창 하나로 바로 보낸다.
  sendChat(owner: W, event: NormalizedEvent): void
  // 모든 창에 방송한다.
  broadcastBackground(event: BackgroundEvent): void
  // 격리된 단계가 던진 예외.
  reportStageError(stage: PublisherStage, error: unknown, input: PublishInput<W>): void
}

export function createSessionPublisher<W>(deps: SessionPublisherDeps<W>): SessionPublisher<W> {
  const isolated = (stage: PublisherStage, input: PublishInput<W>, run: () => void): void => {
    try {
      run()
    } catch (error) {
      deps.reportStageError(stage, error, input)
    }
  }
  return {
    publish(input) {
      switch (input.route) {
        case 'turn':
          deps.persist(input.turn, input.event)
          isolated('title', input, () => deps.title(input.turn, input.event))
          isolated('relay', input, () => deps.relay(input.turn, input.event))
          return
        case 'relay':
          isolated('relay', input, () => deps.relay(input.turn, input.event))
          return
        case 'direct':
          isolated('direct', input, () => deps.sendChat(input.owner, input.event))
          return
        case 'background':
          isolated('background', input, () => deps.broadcastBackground(input.event))
      }
    }
  }
}
```

### 목록 C — `app/src/agent/app/agent-host/persistence-sender.ts` (기준 `b4a8fafe` 에 적용할 diff)

ΔV1([§19-A](#19-a-δv1--구현-r1-plan_gap-정정)): `drain` 도우미를 두고 `rebind` 가 옛 줄도 풀며 `from === to` 방어 줄을 지웠다(D-013) — 아래가 정정본이다. r1 코드에서 옮길 차이는 §19-A ②에 있다.

```diff
diff --git a/app/src/agent/app/agent-host/persistence-sender.ts b/app/src/agent/app/agent-host/persistence-sender.ts
index f45594dcd..c10e0e680 100644
--- a/app/src/agent/app/agent-host/persistence-sender.ts
+++ b/app/src/agent/app/agent-host/persistence-sender.ts
@@ -63,9 +63,8 @@ interface TurnState {
   key: string
   turn: TurnContext<ClientRef>
   live: Record<string, unknown>
-  // 확인을 기다리는 산출물 이벤트가 있으면 그 뒤 중계가 여기 줄을 선다.
+  // 확인을 기다리는 산출물 이벤트 수 — 0 보다 크면 같은 세션의 뒤 중계가 줄을 선다.
   pending: number
-  queue: NormalizedEvent[]
   failed: boolean
   messageKey?: string
   currentUserKey?: string
@@ -73,6 +72,13 @@ interface TurnState {
   boundaryKeys: Map<string, string>
 }
 
+// 세션 하나의 중계 줄(0346 D-008) — 같은 세션의 어느 턴이든 확인을 기다리면 뒤 중계가 받은 순서대로 선다.
+interface RelayLine {
+  // 확인을 기다리는 이벤트가 있는 이 세션의 턴.
+  waiting: Set<TurnState>
+  queue: Array<{ turn: TurnContext<ClientRef>; ev: NormalizedEvent }>
+}
+
 function pick(turn: object, keys: readonly string[]): Record<string, unknown> {
   const source = turn as Record<string, unknown>
   const out: Record<string, unknown> = {}
@@ -124,7 +130,6 @@ export function createPersistenceSender(deps: PersistenceSenderDeps): Persistenc
       turn,
       live: pick(turn, TURN_LIVE_FIELDS),
       pending: 0,
-      queue: [],
       failed: false,
       callKeys: new Map(),
       boundaryKeys: new Map()
@@ -148,29 +153,70 @@ export function createPersistenceSender(deps: PersistenceSenderDeps): Persistenc
     return { turnKey: state.key, fields: live }
   }
 
+  const sessionLines = new Map<string, RelayLine>()
+  const turnLines = new WeakMap<TurnContext<ClientRef>, RelayLine>()
+  // 세션 id 를 알면 그 세션의 줄, 아직 모르면 그 턴만의 줄이다.
+  const lineOf = (turn: TurnContext<ClientRef>): RelayLine => {
+    const id = turn.dbSessionId
+    let line = id ? sessionLines.get(id) : turnLines.get(turn)
+    if (!line) {
+      line = { waiting: new Set(), queue: [] }
+      if (id) sessionLines.set(id, line)
+      else turnLines.set(turn, line)
+    }
+    return line
+  }
+
+  // 기다리는 턴이 없으면 줄을 받은 순서대로 내보낸다.
+  const drain = (line: RelayLine): void => {
+    while (line.waiting.size === 0 && line.queue.length > 0) {
+      const item = line.queue.shift()!
+      deps.send(item.turn.owner, item.ev)
+    }
+  }
+
+  // 그 턴의 줄을 내보내고, 빈 세션 줄은 지운다.
+  const release = (turn: TurnContext<ClientRef>): void => {
+    const line = lineOf(turn)
+    drain(line)
+    if (line.waiting.size === 0 && line.queue.length === 0 && turn.dbSessionId) {
+      sessionLines.delete(turn.dbSessionId)
+    }
+  }
+
+  // 세션 id 가 정해지거나 바뀌면 그 턴의 기다림과 줄 선 이벤트를 새 줄 끝으로 옮긴다.
+  // 호출자가 id 가 바뀐 때만 부르므로 옛 줄과 새 줄은 다르다. 옛 줄에 남은 다른 턴의 이벤트도 푼다.
+  const rebind = (turn: TurnContext<ClientRef>, from: RelayLine): void => {
+    const to = lineOf(turn)
+    const state = states.get(turn)
+    if (state && from.waiting.delete(state)) to.waiting.add(state)
+    to.queue.push(...from.queue.filter((item) => item.turn === turn))
+    from.queue = from.queue.filter((item) => item.turn !== turn)
+    drain(from)
+    release(turn)
+  }
+
   const fail = (state: TurnState, message: string): void => {
     if (state.failed) return
     state.failed = true
-    state.queue = []
+    const line = lineOf(state.turn)
+    line.waiting.delete(state)
+    line.queue = line.queue.filter((item) => item.turn !== state.turn)
     byKey.delete(state.key)
     deps.failTurn(state.turn, message)
-  }
-
-  const flush = (state: TurnState): void => {
-    while (!state.pending && state.queue.length > 0) {
-      const ev = state.queue.shift()!
-      deps.send(state.turn.owner, ev)
-    }
+    release(state.turn)
   }
 
   const relay = (turn: TurnContext<ClientRef>, ev: NormalizedEvent): void => {
     const state = states.get(turn)
-    if (state?.failed && ev.type === 'error' && ev.failure) return
-    if (!state || (!state.pending && state.queue.length === 0)) {
-      deps.send(turn.owner, ev)
-    } else if (!state.failed) {
-      state.queue.push(ev)
+    if (state?.failed) {
+      // 실패한 턴은 줄을 서지 않는다 — 자기 확인이 남았으면 버리고, 아니면 바로 보낸다.
+      if (!(ev.type === 'error' && ev.failure) && state.pending === 0) deps.send(turn.owner, ev)
+      return
     }
+    const line = lineOf(turn)
+    if (line.waiting.size === 0 && line.queue.length === 0) deps.send(turn.owner, ev)
+    else line.queue.push({ turn, ev })
   }
 
   deps.link.onClosed(() => {
@@ -180,7 +226,11 @@ export function createPersistenceSender(deps: PersistenceSenderDeps): Persistenc
   return {
     onTurnEvent(turn, ev) {
       // 세션 id 는 하네스가 준다 — 제목 생성·중계보다 먼저 실행 쪽 사본에 둔다(MD-09).
-      if (ev.type === 'session.updated') turn.dbSessionId = ev.sessionId
+      if (ev.type === 'session.updated' && turn.dbSessionId !== ev.sessionId) {
+        const from = lineOf(turn)
+        turn.dbSessionId = ev.sessionId
+        rebind(turn, from)
+      }
       // 답을 이미 채운 질문 도구에 실제 결과가 늦게 오면 저장된 답으로 바꾼다 — 답을 아는 쪽은 실행 쪽
       // 턴 상태뿐이다(MD-09). 바꾸지 않으면 빈 결과가 저장된 답과 화면의 답을 덮는다.
       if (ev.type === 'tool.call.completed') {
@@ -218,6 +268,7 @@ export function createPersistenceSender(deps: PersistenceSenderDeps): Persistenc
       }
       // 어댑터 입력의 산출물 참조는 권위가 없다 — DB 가 확인한 참조로 바꾼 뒤 중계한다.
       state.pending += 1
+      lineOf(turn).waiting.add(state)
       void deps.link
         .request('turn.artifactEvent', { ...envelope(state), ev })
         .then(
@@ -231,7 +282,8 @@ export function createPersistenceSender(deps: PersistenceSenderDeps): Persistenc
         )
         .finally(() => {
           state.pending -= 1
-          flush(state)
+          if (state.pending === 0) lineOf(state.turn).waiting.delete(state)
+          release(state.turn)
         })
     },
     relay,
```

- 목록은 prettier 결과와 같다. 등록 변이 `old` 원문이 일치해야 SKIP 되지 않는다 — 바꿔야 하면 PLAN_GAP.

## 12. End-to-end 영향

| 기존 소비처 | 영향 | 회귀 AC |
|---|---|---|
| 창(renderer) | 이벤트·채널 같음 · 확인 대기 중 같은 세션 순서만 바뀜 | AC1·AC6 |
| 데이터 호스트 저장 스트림 | 같은 순서로 같은 시점에 나감 | AC1(저장 스트림 단언)·AC6 |
| 제목 생성 | 같은 조건·순서 | AC4·AC6 |

## 13. Lifecycle / 오류 / 정리

- 줄 상태는 메모리 — 턴 줄은 `WeakMap`, 세션 줄은 빌 때 지운다(UT ⑤).
- 데이터 호스트 상실: 모든 턴 실패 → 기다림 해제 → 남은 턴 줄 버림(지금과 같다).
- 다중 저장소 쓰기: 해당 없음.

## 14. 성능

- 확인 대기 중 같은 세션의 창 표시가 데이터 호스트 왕복만큼 늦어진다. 대기 없는 경로는 함수 호출 하나가 늘 뿐이다.

## 15. 외부 구현 포트

해당 없음.

## 16. 기존 결정·규칙과의 관계

| 규칙 | 출처 | 결과 |
|---|---|---|
| 버스 구독 순서 = 불변식 | `app/src/agent/AGENTS.md` 단일 턴 이벤트 파이프라인 | 유지 — 발행기 단계 순서로 옮김(문서 고침) |
| ADR-012 결정 5(순번 없음) | `012-execution-contexts.md:20` | 유지 — 순번을 두지 않는다 |
| ADR-014 관찰만 | — | 유지 — 관찰 단계는 H6 |
| ADR-015 호스트 간 순서는 호스트 규약 | 결정 2·7 | 이행 |

## 17. 리스크

| 리스크 | 완화 |
|---|---|
| 줄이 풀리지 않아 화면이 멈춤 | 실패 턴 해제(AC2) · 데이터 호스트 상실 해제 · UT ⑤⑥ |
| 세션 id 변경 시 순서 | 줄 이동(AC3 · UT ④) |
| 기존 시험 흉내 갱신 범위 | VP-05가 단언 불변을 잰다 |

## 18. 영향 받는 파일

§11 표의 파일 · 보호 사본 4 · 문서 ADR-016·README·INDEX·GLOSSARY·`overview.md`·`runtime-ipc.md`·`app/AGENTS.md`·`app/src/AGENTS.md`·`app/src/agent/AGENTS.md` · `docs/generated/inventory.md`.

## 19. 게이트와 시간 분배

| 작업 | 실측(이 PC, 시제품) | 예산 |
|---|---|---|
| T1 | ST-01·AT-01 5.7s · 등록 변이 6 × 4.8s · 항 변이 약 31 × 4.8s | 240s |
| T2 | IT-01 약 3s · VP-05 73파일 57s | 180s |
| T3 | AT-02 약 3s · VP-06 가드 4종 약 90s | 150s |
| 전체 | 약 470s | 600s |
| 전체 (ΔV1) | T1 모사 214s(변이 35 · 각 약 5.5s) · T2·T3 는 V1 실측과 같음 | T1 300 · T2 150 · T3 150 = 600s |

- `gate.json` 이 정본이다 — 보호 4 · pair 6(VP-07 은 구현자 UT 라 `gate.json` pair 에 없고 핵심 자리 항 변이가 잰다) · 핵심 자리 C1~C3 · 등록 변이 M1~M6 · `base` `b4a8fafe3dcae73ccd003be8869898b8f8f5f8a7`.
- 설계 시점 dry-run 은 새 파일이 없어 멈춘다(0345와 같음) — 구현 뒤 그대로 돈다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck`.

### 19-A. ΔV1 — 구현 r1 PLAN_GAP 정정

**판정: READY.** 구현 r1(부분, T1만)이 돌려보낸 PLAN_GAP 은 둘 다 설계가 받는다. 대조하다 찾은 세션 줄 결함 하나를 같이 고친다(D-013).

**① PLAN_GAP 1 — 핵심 생존 변이 16(C2 14 · C3 2).** V1 `gate.json` 이 C2·C3 oracle 을 AT-01 하나로 두어 구현자 UT 와 기존 송신기 시험이 집계되지 않았다. oracle 에 둘을 넣고 VP-07 을 게이트 pair 로 돈다(D-014). 생존 16을 다시 갈랐다.

| 생존 변이(r1 좌표) | 판정 | 근거 |
|---|---|---|
| 177 `if1`·`and2`·`and3`·`and4` → ΔV1 182 | 동치 | 빈 세션 줄 정리 — 메모리만 다르다 · 기다림이 있으면 줄이 비지 않는다 · drain 뒤 기다림 0 이면 줄도 0 · `delete(null)` 은 무동작(`gate.json equivalents`) |
| 185 `if1` | 자리 삭제 | `from === to` 방어 줄을 지웠다(D-013) — 223 `and3` 이 이제 잡힌다 |
| 187 `and2` → ΔV1 192 | 동치 | `Set.delete(undefined)` 는 false |
| 187 `and3` · 223 `and2`·`and3` | 잡힘 | AT-01 새 사례(AC3′) |
| 206 `if1` · 208 `if1`·`and3` | 잡힘 | 기존 `persistence-sender.test.ts:923` · 구현자 UT ③ |
| 208 `and2`·`and5` → ΔV1 214 | UT 몫 | 규칙 칸 ③′ 입력(영수증 오류 버림 · 일반 오류 보냄)이 잡는다 — 설계 턴 임시 UT 로 확인, 구현자가 UT 에 넣는다 |
| 208 `and4` → ΔV1 214 | 동치 | `failure` 는 error 에만 있다 |
| 212 `and4` → ΔV1 218 | 잡힘 | D-013 뒤 "기다림 0 ⇒ 줄 비어 있음"이 모든 경로에서 성립해 남지 않았다(모사 실측) |

**② 세션 줄 결함(D-013).** 턴 A 가 확인을 기다리는 동안 같은 세션 B 의 이벤트가 줄을 서고, A 가 `session.updated` 로 다른 세션으로 옮기면 V1 `rebind` 는 새 줄만 풀어 B 가 멈춘다. r1 코드에서 AT-01 새 사례 ① 이 실패한다(1 failed · 6 passed). r1 → ΔV1 차이:

```diff
diff --git a/app/src/agent/app/agent-host/persistence-sender.ts b/app/src/agent/app/agent-host/persistence-sender.ts
index ed7b2b29a..c10e0e680 100644
--- a/app/src/agent/app/agent-host/persistence-sender.ts
+++ b/app/src/agent/app/agent-host/persistence-sender.ts
@@ -167,26 +167,32 @@ export function createPersistenceSender(deps: PersistenceSenderDeps): Persistenc
     return line
   }
 
-  // 기다리는 턴이 없으면 줄을 받은 순서대로 내보내고, 빈 세션 줄은 지운다.
-  const release = (turn: TurnContext<ClientRef>): void => {
-    const line = lineOf(turn)
+  // 기다리는 턴이 없으면 줄을 받은 순서대로 내보낸다.
+  const drain = (line: RelayLine): void => {
     while (line.waiting.size === 0 && line.queue.length > 0) {
       const item = line.queue.shift()!
       deps.send(item.turn.owner, item.ev)
     }
+  }
+
+  // 그 턴의 줄을 내보내고, 빈 세션 줄은 지운다.
+  const release = (turn: TurnContext<ClientRef>): void => {
+    const line = lineOf(turn)
+    drain(line)
     if (line.waiting.size === 0 && line.queue.length === 0 && turn.dbSessionId) {
       sessionLines.delete(turn.dbSessionId)
     }
   }
 
   // 세션 id 가 정해지거나 바뀌면 그 턴의 기다림과 줄 선 이벤트를 새 줄 끝으로 옮긴다.
+  // 호출자가 id 가 바뀐 때만 부르므로 옛 줄과 새 줄은 다르다. 옛 줄에 남은 다른 턴의 이벤트도 푼다.
   const rebind = (turn: TurnContext<ClientRef>, from: RelayLine): void => {
     const to = lineOf(turn)
-    if (from === to) return
     const state = states.get(turn)
     if (state && from.waiting.delete(state)) to.waiting.add(state)
     to.queue.push(...from.queue.filter((item) => item.turn === turn))
     from.queue = from.queue.filter((item) => item.turn !== turn)
+    drain(from)
     release(turn)
   }
 
```

**③ PLAN_GAP 2 — 보호 사본 경로 충돌(D-012).** ST·IT·AT-02 의 V1 대상이 0344 `gate.json` 의 보호 사본 경로와 같아 훅이 사본 커밋을 막았다. 세 대상을 바꾸고(다른 `gate.json` 과 겹침 0 — 전수 확인), AT-02 가 ADR-016 에서 찾는 출구 시험 경로도 바꿨다. 시험 내용은 그대로다.

**④ 보호 시험 원본 변경.** AT-01 에 사례 3을 더했다(AC3′). 원본 4개는 prettier 형식이다. M7(`drain(from)` 제거)을 등록했다.

**⑤ 모사 실측(이 PC).** r1 코드 + 목록 C ΔV1 + 보호 사본 4(새 경로)에서 `gate.mjs 0346 --task T1` → 경과 214s/300s · 보호 4/4 · pair 3/3 · 변이 35(red 27 · 동치 6 · 생존 2 = 214 `and2`·`and5`, UT ③′ 몫). 같은 트리에 임시 UT(③′·④′·④″·⑦·⑧)를 더하면 동치 6 밖의 생존 0(변경 줄 항 변이 28). 모사 산출·임시 UT 는 지웠다.

**⑥ 구현 r1.1 이 할 일.** ② diff 적용 → 보호 사본 4개를 새 경로로 복사 → UT 에 규칙 칸 ①~④″·⑥~⑧ 입력(특히 ③′) → `gate.mjs 0346 --label r1.1 --task T1` PASS → T2·T3 진행.

**Delta V.** R-01 CHANGED(AC3′) · MD-01 CHANGED(규칙 칸 ③′·④′·④″·⑦·⑧, ⑤ 빠짐) · 나머지 INHERITED. Pair VP-01(원본 변경) · VP-07(게이트 pair 로) · VP-02·VP-03·VP-04·VP-06(사본 경로).

## READY self-review

- [x] Decision Ledger 보존 · 설계자 결정 표시.
- [x] Part I 만으로 완료 상태가 이해되고 AC 가 시험·경로를 가진다.
- [x] AS-IS·TO-BE·Delta 가 같은 축이다.
- [x] 수치를 이번 턴에 다시 셌다(census 37 → 27 · 발행 18).
- [x] NEW 노드마다 REQUIRED pair, INHERITED 에 REGRESSION pair.
- [x] 보호 시험 원본이 현재 코드에서 실패하고 시제품에서 통과함을 확인했다(사본 없음).
- [x] 핵심 자리 인용·oracle · 규칙 칸 → UT 입력.
- [x] 시간 분배 합 ≤ 600초.
- [x] 보드 후보 H2 행을 승격한다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (rN)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 버스·`TurnEventSink`·`bus-events.ts`·`infra/bus/` 삭제. 발행기 `features/sessions/session-publisher.ts` 와 계약 `contracts/session-publisher.ts` 추가, `bootstrap.ts` 가 단계를 주입. 출구 이주 전수 · 보호 사본 4개 바이트 동일 확인(gate 4/4). ADR-016 · 현재 상태 문서 8곳 · GLOSSARY · INDEX 갱신. 파일 목록은 `git status` 기준. |
| 게이트 결과 | T1 r1.1 PASS(33s/300s) · T2 r1.2 PASS(10s/150s) · T3 r1.3 PASS(50s/600s, 전체): 보호 4/4 · pair 7/7 · 변이 35 = red 29 · green(동치) 6 · 찾은 것 없음. 근거 `evidence/gate/r1.3.md`. |
| 설계 대비 차이 | D-013 옛 줄 해제(`drain(from)`) 반영(ΔV1). `release` 가 줄을 비우고 `from === to` 방어 줄은 지웠다. 실패 모드: 옛 줄 해제 전에 다른 턴 이벤트가 옮겨지면 중계 누수 — AT-01 AC3′ · UT ③′④′④″ 가 잠근다. 만료·재진입 축: 확인 대기 턴이 실패하면 기다림에서 빠지고 줄 선 이벤트를 버린다(D-008) — 시험 ST·AT 로 확인. |
| Product/UX 파생 검토 | 저장 실패 · 중계 예외는 `session.publisher.stage-failed`(warn)로만 남고 화면에는 나타나지 않는다. 턴 실패 종료는 기존 `error` 이벤트가 맡는다(동작 보존). 새 사용자 대면 문자열 없음. 범위 밖: 격리된 단계 실패의 사용자 표시는 없다. |
| 발견 | (1) 환경 실패: `src/agent/adapters/opencode/v1/native-cursor.test.ts`·`src/node/infra/db/file-database.test.ts`는 better-sqlite3 bindings 부재(egress 차단 환경), `claude-input.cli.integration.test.ts`는 root 실행으로 Claude CLI가 `--dangerously-skip-permissions` 를 거부 — 모두 DB·CLI 로드 실패이고 변경과 무관(app/AGENTS.md 환경 서명). (2) 주석 정리: turn-coordinator·node/infra/ipc/send.ts 의 옛 버스·forward 문구 갱신. 설계 공백 없음. |
- 테스트 파일 규칙: 새 시험 파일 없음(발행기 흉내 `chat-turn/publisher.testfixture.ts`·`features/chat/turn-publisher.testfixture.ts` 추가 — 시간 예산 · 호스트 격리 규칙 준수, 시험 소스 경계는 features/chat 이 features/sessions 를 import 하지 않도록 contracts만 사용).
- CI: 로컬 대응 — `check-ui-thread` OK · `check-doc-inventory --check` OK(인벤토리 재생성) · `check-product-naming` OK · eslint `--max-warnings 0` 변경 파일 0 · typecheck(node·web·test) 0 error. ci.yml 최종은 push 뒤 GitHub Actions.
- 대상 커밋: `(r1 구현 — 검증자 기입)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | 저장 실패한 턴의 중단·재시도·승인 `relay` 이벤트는 자기 확인이 남아 있으면 버려진다(전에는 `forward`로 바로 감) | verify 1 D1 | 불필요 — D-008·D-009·AC2 경계 안, 실패 오류는 `direct`로 먼저 감 | 닫음 |
| 2 | `session.publisher.stage-failed` data 필드가 §11과 다름(`type` 없음 · `isolated`·`message` 있음) | verify 1 D2 | 불필요 — AC·Decision 밖 진단 필드 | 닫음 |

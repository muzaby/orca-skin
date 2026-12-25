# Plan — 0350-acp-session-processor

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0350-acp-session-processor` |
| 작성자 | Claude Code |
| 일자 | 2026-12-12 |
| 매핑 | 재설계 시리즈 H4 — 보드 `## 새 handoff 후보` H4 행 승격. 삽입 확정은 H4b 로 나눈다(D-013) |
| 상태 | READY — V1 |
| 선행 | 0347(Claude 포트) · 0348(OpenCode 포트) · 0349(시험 풀 분류 캐시) — 모두 verify PASS |
| V mode | `Baseline V` — 처리기 상태 추적기·첫 입력 보류는 NEW, 런타임의 응답 중 판단·구간 끝은 CHANGED, 턴-후 루프·지금 보내기·포트는 INHERITED(REGRESSION pair) |
| 기준 V | `none`(0347 V1 의 포트 계약을 상속 — `0347:V1@ad03759a4`) |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | `gate.json` · 보호 시험 `tests/` 4파일 · 시간 예산 600초 — 이 PC 실측 187초(시제품 · §19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 처리기는 하네스가 응답 중인지를 이벤트 종류로 추측한다(`cliBusy` — `session-runtime.ts:242-246`·`:711-715`). 새 체인의 첫 입력이 프레임 밖 적체나 취소한 응답의 잔여와 겹치면 주인을 가를 수 없어 채널을 내리고 다시 띄운다(`session-runtime.ts:450-451`) — 진행 중인 자동 응답과 백그라운드 작업이 함께 끝난다.
- 완료 후 달라지는 것: 처리기는 채널에 상태 추적기를 ACP client 로 싣고, 응답 중 판단·구간의 끝을 포트의 `state_update` 로 정한다. 응답 중에 시작한 새 체인의 첫 입력도 대기로 두었다가 그 구간을 먼저 듣고 idle 뒤 같은 채널로 보낸다.
- 성공 한 문장: Stop 직후나 자동 응답 중에 보낸 메시지가 채널을 다시 띄우지 않고 대기 버블로 기다렸다가 그 응답이 끝나면 들어가며, 그 응답의 출력은 이 메시지의 답에 섞이지 않는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "핸드오프 348 349를 pass로 완료했다. 다음 핸드오프 작업을 이어서 하라" · "핸드오프 문서까지 작성 완료하고 ready 상태로 만들어라" | 라이브 세션 2026-12-12 |
| 명시 결정 | 다음 handoff = H4 · 실행 중 입력은 보류 유지 · 구간 id 는 처리기 안에만 — "마지막 답변만 처리기 안으로 수정 후 커밋"(앞 질문들은 제시한 권장안) | 라이브 세션 2026-12-12 |
| 명시 결정 | '지금 보내기'는 ADR-007 유지 — "ADR-007 유지 — 중단 후 보내기 (Recommended)"(D-003 이 ADR-007·0250 결정과 충돌해 다시 물었다) | 라이브 세션 2026-12-12 |
| 명시 요구 | H4 범위: 보류 정책·즉시 보내기·구간 키 — 턴 구간·구간 밖 적체·잔여 버림·수신 대기 해제 밸브를 대체(오귀속 제거, 동작 변경) | 재설계 합의 2026-12-11 · 보드 후보 H4 행 |
| 추론 의도 | 네 메커니즘의 판단 근거(이벤트 종류 · 채널 격리)를 포트 상태로 바꾸는 것이 "대체"다 — 구조(프레임·적체 버퍼·잔여 버림·밸브)는 남는다 — 추론 | D-001 · §4 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 다음 handoff 는 H4 세션 처리기다 — 처리기를 ACP v2 client 쪽으로 바꿔 포트 신호로 판단한다. 턴 구간 · 구간 밖 적체 · 잔여 버림 · 수신 대기 해제 밸브의 판단(타이밍 귀속과 그 가드)을 대체한다 | 0347·0348 이 두 하네스의 포트를 마쳤다. H3b(내용 갱신)는 H5 전에만 있으면 된다(0347 §6) | 사용자 2026-12-12 | ACTIVE | — |
| D-002 | 응답 중(running·requires_action) 받은 사용자 입력은 처리기가 보류한다 — idle 까지 붙잡고 그동안 항목별 취소를 받는다. idle 뒤 보류한 입력을 받은 순서대로 합쳐 한 prompt 로 보낸다(0067 D4 병합 1버블 유지) | 지금 보이는 대기 동작을 지킨다. ACP v2 는 실행 중 prompt 를 허용하고 보류는 client 의 선택이다(0347 표 S · D-010) | 사용자 2026-12-12(권장안) | ACTIVE | — |
| D-003 | 보류 버블의 '지금 보내기'는 응답을 중단하지 않고 현재 턴에 접는다 | ADR-007(0250 D-004 — 사용자 결정 "interrupt 후 메시지 주입")과 충돌 | 사용자 2026-12-12(권장안) | SUPERSEDED | D-006 |
| D-004 | 응답 구간(running→idle)의 식별은 처리기 안에만 둔다 — 창·데이터 호스트(세션 이벤트·저장)에 구간 id 를 싣지 않는다. 실을지는 H5 가 세션 이벤트 페이로드와 함께 정한다 | 판단은 포트 상태로 된다. H5 전에 와이어 형식을 한 번 더 바꾸지 않는다 | 사용자 2026-12-12 | ACTIVE | — |
| D-005 | 0345·0347·0348 의 ACTIVE 결정을 따른다 — ADR-015 결정 1(처리기는 포트만 부른다) · 0347 D-006(포트 수명 규칙) · D-011(cancel 경계) · D-012(승인 대기 = requires_action) · ADR-017 | 같은 계약 | 0345·0347·0348 | ACTIVE | — |
| D-006 | '지금 보내기'는 ADR-007 그대로다 — 응답 중일 때만 interrupt 하고, 그 구간이 idle(cancelled)로 끝난 뒤 대기 전부를 입력 순서대로 한 prompt 로 보낸다. 응답 중 판단만 포트 상태로 바뀐다(D-008) | 0250 에서 사용자가 직접 정한 동작("클로드코드와 완전히 똑같은 형태") · 처리기가 실행 중 prompt 를 넘기지 않아 출력의 주인이 늘 구간 단위로 갈린다 | 사용자 2026-12-12 | ACTIVE | — |
| D-007 | 처리기 상태 추적기(`features/sessions/acp-session-state.ts`)를 채널의 ACP client 로 싣는다 — `state_update` 마다 foreground 상태를 고치고, idle 이 아닌 상태에서 idle 로 바뀔 때만 끝난 구간을 센다. 모든 갱신을 그림자 기록기로 넘기고 던지지 않는다. 내려간 채널의 늦은 갱신은 상태를 바꾸지 않고 그림자로만 간다. 채널이 내려가면 상태를 idle 로 되돌린다 | 포트 상태는 하네스 대응(ADR-017)이 실측 신호로 만든다 — 하위 에이전트·백그라운드는 foreground 가 아니고 승인 대기는 requires_action 이다 | 설계 | ACTIVE | — |
| D-008 | 응답 중(`channelBusy`·`responding`)은 포트 상태가 idle 이 아닐 때다(running·requires_action·unknown). 취소한 응답의 잔여를 버리는 동안도 `channelBusy` 다. `responding` 은 그에 더해 listen 이 아닌 프레임이 열려 있을 때다 | `cliBusy` 는 구간 끝 뒤에 온 비-전경 이벤트(예: `turn.ended`) 하나로 응답 중이 되어 대기 입력을 묶는다(§8) · `unknown` 은 아직 아무 어댑터도 내지 않는다(H3b) | 설계 | ACTIVE | — |
| D-009 | 구간의 끝은 포트가 idle 로 바뀐 배치다 — 프레임 · 프레임 밖 적체의 구간 · 취소 잔여 버림이 그 배치에서 끝난다. 포트가 idle 인 동안 온 끝 이벤트(running 전 실패)는 그 자체로 끝이고, 포트가 running 인 동안 온 끝 이벤트는 끝이 아니다. 턴 스코프 소비(pushTurn 없는 어댑터 — 제품에 없음)는 끝 이벤트 그대로다 | 두 하네스는 끝 이벤트와 idle 을 같은 배치에서 낸다(`claude/map.ts:800` · `opencode/v1/map.ts:247-279`) — running 전 실패만 idle 이 없다(`acp-lifecycle.ts` `end` 는 idle 에서 아무것도 내지 않는다) | 설계 | ACTIVE | — |
| D-010 | 살아 있는 채널이 응답 중이거나 적체가 있을 때 시작한 새 체인의 첫 입력은 보류한다 — 예약을 되돌려 대기로 두고(`rollbackInitialSubmission`), 턴-후 루프가 listen 으로 그 구간을 먼저 들은 뒤 idle 에서 flush 로 보낸다. 보류한 첫 입력은 실패로 되돌아온 입력(`returnedInput`)이 아니다. 런타임의 채널 격리(`runAttempt`)는 보류 판정과 전송 사이에 자동 응답이 새로 시작되는 경합의 마지막 안전망으로 남는다 | D-002 를 새 체인에도 적용한다 — 채널을 내리면 자동 응답·백그라운드 작업이 끝난다(§1) | 설계 · D-002 | ACTIVE | — |
| D-011 | 응답 중을 이벤트 종류에 기대던 기존 시험 8개(§11 표 R)는 흉내 채널이 포트 상태(running·idle)를 배치 전에 내도록 고친다. 응답 중의 원천만 포트로 바뀌고, 밸브 유예·응답 진행 판정·전송 시점의 단언은 그대로다 — 응답 중을 이벤트 종류로 정의하던 한 칸(표 R 1행)만 포트 상태를 단언한다 | 제품 어댑터는 모두 포트 상태를 낸다(0347·0348). 흉내만 이벤트에서 상태를 추측하게 두면 이 결정을 시험하지 못한다 | 설계 | ACTIVE | — |
| D-012 | 결정 근거는 새 ADR-018. 현재 상태 문서는 `docs/arch/backend/provider-runtime.md` 의 pushTurn 유휴 보장 · ADR 목록 · docs 라우팅. 정책 시험은 `ALLOWED.n.policy` 에 등록한다 | ADR 은 고쳐 쓰지 않는다 · 규칙 (n) — 0347 D-014 와 같다 | 설계 | ACTIVE | — |
| D-013 | H4 를 나눈다 — 0350 = 포트 상태로 응답 중·구간 끝·첫 입력 보류. 후속 H4b = 삽입(`user_message` messageId)으로 사용자 메시지를 확정(echo 확정 대체)하고 첨부·요구 앵커를 포트 `prompt` 로 싣는 일(0347 D-010) | 확정 경로는 대기 큐 상태 기계(0151·0154)와 coordinator 를 바꾼다 — 위험과 게이트 시간이 따로 크다. 0350 만으로 오귀속의 주된 원인(이벤트 종류 추측 · 채널 격리)이 없어진다 | 설계 | ACTIVE | — |

### 갱신 메모

- 새 결정: D-006~D-013. 바꾼 결정: D-003 → D-006(사용자가 ADR-007 유지를 골랐다). 유지: D-001·D-002·D-004·D-005.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-002·D-010 ↔ AC1·AC2 · D-007 ↔ AC7·AC9 · D-008 ↔ AC3·AC4 · D-009 ↔ AC5 · D-006 ↔ AC6(REGRESSION) · D-004 ↔ §6 · D-012 ↔ AC8 · D-011 ↔ §11 표 R · D-013 ↔ §6.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 | 응답 중 추측(`cliBusy`)과 채널 격리가 오귀속 방어의 핵심이었다(§8) |
| 이미 되는가 | 아니다 — 포트 상태는 그림자 기록기로만 간다 | `session-runtime.ts:287` `createAcpShadow` |
| 더 작은 해법 | 채택 — 구조(프레임·적체·잔여 버림·밸브)는 두고 판단 근거만 바꾼다. 삽입 확정은 H4b(D-013) | §9 Delta |
| 선행 자료 대조 | 했다 — 두 어댑터가 배치 전에 상태를 보낸다(`claude/adapter.ts:1125-1126` · 0348 시험 "배치 전 신호") · 끝 이벤트는 idle 과 같은 배치 | §8 |
| ACTIVE 결정과 충돌 | D-003 이 ADR-007 과 충돌 → 사용자가 ADR-007 유지(D-006) | §2 |

- 사용자에게 올릴 결정: 없음(D-006 으로 닫았다).
- 코드 조사로 닫은 사실: §8.

## 5. 동작 / 사용자 흐름

```text
[새 체인의 첫 입력] → 채널이 살아 있고 응답 중(포트) 이거나 적체가 있나?
  아니오 → 지금처럼 보낸다
  예     → 대기 버블(취소 가능) → listen 으로 그 구간을 듣는다(적체 · 자동 응답 · 취소 잔여)
           → 포트 idle → 대기 전부를 한 prompt 로 같은 채널에 보낸다
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 자동 응답(예약·알림) 진행 중 새 메시지 | 첫 입력 보류 · 그 구간 listen | 대기 버블 → 자동 응답이 끝나면 들어간다. 자동 응답의 출력은 따로 보인다 |
| Stop 직후(취소 잔여 도착 중) 새 메시지 | 첫 입력 보류 · 잔여는 idle 까지 버림 | 대기 버블 → 곧 들어간다. 채널을 다시 띄우지 않는다 |
| 응답 중 새 메시지(같은 체인) | 지금처럼 보류(D-002) | 지금과 같다 |
| 대기 버블의 지금 보내기 | 응답 중(포트)이면 interrupt → idle 뒤 전송(D-006) | 지금과 같다 |
| 구간 끝 뒤 비-전경 이벤트 도착 | 응답 중으로 보지 않는다 | 대기 입력이 묶이지 않는다 |
| running 전 실패(끝 이벤트만) | 그 끝 이벤트로 구간이 끝난다 | 지금과 같다 |

### 파생 UX / 엣지케이스

- cancel: 보류한 첫 입력도 다른 대기 항목처럼 hover '취소'·'지금 보내기'를 받는다(0250 D-008).
- concurrency: 보류 판정과 전송 사이에 자동 응답이 새로 시작되면 `runAttempt` 의 채널 격리가 남은 안전망이다(D-010) — 선언 경계.
- 백그라운드 작업: 첫 입력 보류는 채널을 내리지 않으므로 백그라운드 서브에이전트가 산다.

## 6. 범위 / 비범위

- **범위**: `features/sessions/acp-session-state.ts`(신규) · `features/sessions/session-runtime.ts`(응답 중 판단 · 구간 끝 · 적체 · 잔여 버림 · 밸브 · 채널 client) · `features/chat/post-turn.ts`(`holdsInitialInput`) · `app/chat-turn/post-turn.ts`(첫 입력 보류) · 기존 시험 8개 이주(D-011) · ADR-018 과 문서(D-012).
- **비범위**: 삽입 확정·첨부/요구 앵커의 포트 prompt(H4b, D-013) · 내용 갱신의 ACP 값(H3b) · 창·피어 포트 세션 이벤트와 구간 id 의 와이어 표기(H5, D-004) · 턴 스코프 소비 경로(D-009) · ACP 실제 전송.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 삽입으로 사용자 메시지 확정 · 포트 prompt 의 첨부·요구 앵커 | 아니오 — 확정 경로만 바뀐다 | H4b 후보(D-013) |
| 구간 id 를 창·저장에 싣는가 | 아니오 — H5 가 페이로드와 함께 정한다 | D-004 |
| 하위 에이전트·AskUserQuestion 표현 | **예 — 세션 이벤트 페이로드(H5)가 기댄다** | H3b(권장안 0347 D-016) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 채널이 살아 있고 하네스가 스스로 연 구간(예약 입력)이 진행 중 When 새 체인의 첫 입력이 들어오면 Then 보내지 않고 대기에 두며(spawn 1회 그대로) · 그 구간의 출력은 listen 으로 먼저 배달되고 · 포트 idle 뒤 같은 채널로 그 입력을 보낸다 | `tests/post-turn.port-hold.test.ts` → `app/src/agent/app/chat-turn/post-turn.port-hold.test.ts` | `send.ts` → `runTurnWithContinuations` → `holdsInitialInput` → listen → flush |
| R-01 | AT-01 / AC2 | Given 응답을 interrupt 해 잔여를 버리는 중 When 새 체인의 첫 입력 Then 대기에 두고, 그 구간이 idle 로 끝난 뒤 잔여 없이 같은 채널로 보낸다(spawn 1회) | 같은 파일 | 같다 |
| SD-01 | ST-01 / AC3 | 포트가 running·requires_action 이면 이벤트가 없어도 `channelBusy`·`responding` 이고 idle 이면 아니다 | `tests/session-runtime.port-state.test.ts` → `app/src/agent/features/sessions/session-runtime.port-state.test.ts` | 채널 pump → `routeBatch` · 어댑터 → client → 추적기 |
| SD-01 | ST-01 / AC4 | 구간이 끝난 뒤 온 비-전경 이벤트(`turn.ended`)는 응답 중으로 만들지 않는다 | 같은 파일 | 같다 |
| SD-01 | ST-01 / AC5 | 포트 running 중 끝 이벤트는 프레임을 닫지 않고 포트 idle 배치에서 닫는다 · running 전 실패의 끝 이벤트는 구간을 끝낸다 · 프레임 밖 적체는 포트 idle 배치에서 구간을 끊어 listen 이 한 구간씩 가져간다 · 취소 잔여는 포트 idle 까지 버리고 그동안 `channelBusy` 다 | 같은 파일 | 같다 |
| SD-01 | ST-01 / AC6 | 수신 대기 해제 밸브(`endListenFrame`)는 포트가 running 이면 아무것도 하지 않고 idle 이면 listen 프레임을 닫는다 | 같은 파일 | 턴-후 루프 `syncTransport`·`listenRelease` → `endListenFrame` |
| AR-01 | IT-01 / AC7 | 어댑터에 실린 client 의 갱신은 처리기 상태를 바꾸고 주입한 client(그림자)에도 같은 순서로 간다 · 내려간 채널의 늦은 갱신은 상태를 바꾸지 않고 그림자로만 간다 | `tests/session-runtime.acp-state.test.ts` → `app/src/agent/features/sessions/session-runtime.acp-state.test.ts` | `wrapRequest` → 어댑터 `TurnRequest.acpClient` |
| R-02 | AT-02 / AC8 | ADR-018 이 결정·포기한 것·invariant 와 세 코드 경로·ADR-015·017·007·이 plan 을 잇고, ADR 목록·docs 라우팅·정규화 계층 문서가 가리킨다. 정규화 계층 문서에 "채널을 격리·재스폰" 옛 서술이 없다 | `tests/acp-session-processor-adr.test.ts` → `app/scripts/policy/acp-session-processor-adr.test.ts` | 에이전트 세션 진입 문서 → ADR-018 |
| MD-01 | UT-01 / AC9 | 추적기 규칙 칸(§10 표 U1) | 구현자 `features/sessions/acp-session-state.test.ts` | — |
| MD-02 | UT-02 / AC10 | `holdsInitialInput` 칸(§10 표 U2) | 구현자 `features/chat/post-turn.test.ts` | — |
| (INHERITED) | REGRESSION / AC6′ | 지금 보내기(ADR-007) · 같은 체인 대기 · listen · 예약 수신 · 백그라운드 판정 | 기존 `session-runtime.test.ts` · `session-runtime.acp-port.test.ts` · `post-turn.schedules.test.ts` · `send.busy.test.ts` · `chat-turn.runtime-tools.test.ts`(8개 이주 뒤) | 같다 |

### AC 검증 주의사항

- 보호 시험 실패 확인: 원본을 사본 위치에 복사 → HEAD(`70ed83586`) 코드로 실행 → AT-01 2/3 · ST-01 8/11 · IT-01 2/2 red · AT-02 는 ADR-018 이 없어 red → 사본 삭제. green 4칸(running 전 실패 · running 전 interrupt · listen interrupt 잔여 · 바로 보내는 첫 입력)은 지금도 맞는 동작을 지키는 칸이다.
- 시제품(목록 A~D 적용 트리)에서 보호 시험 4파일 19/19 green.
- 흉내 채널은 어댑터처럼 배치의 상태 신호를 그 배치를 내기 전에 client 로 보낸다(§8 근거). 순서 관측은 배치 단위다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 0347 포트 계약을 상속하고 처리기 쪽만 새로 쓴다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-01 | R | AC1·AC2 — 응답 중 시작한 첫 입력 보류 | NEW | — |
| R-02 | R | AC8 — 결정 기록·현재 상태 문서 | NEW | — |
| SD-01 | SD | AC3~AC6 — 응답 중 판단 · 구간 끝 · 적체 · 잔여 · 밸브 | CHANGED | `session-runtime.ts`(0067·0136·0143) |
| AR-01 | AR | AC7 — 채널 client = 추적기 | CHANGED | 0347 IT-03 |
| MD-01 | MD | AC9 — 추적기 | NEW | — |
| MD-02 | MD | AC10 — 첫 입력 보류 판정 | NEW | — |
| SD-0250 | SD | 지금 보내기 · 같은 체인 대기 · listen · 예약 수신 | INHERITED | ADR-007 · 0143 |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | `runTurnWithContinuations` → `holdsInitialInput` → listen → flush | `tests/post-turn.port-hold.test.ts` | C4 | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 문서 | `tests/acp-session-processor-adr.test.ts` | — | T2 |
| VP-03 | SD-01 ↔ ST-01 | REQUIRED | 채널 pump → `routeBatch`·`openFrame`·`markAborted`·`endListenFrame` | `tests/session-runtime.port-state.test.ts` | C2 | T1 |
| VP-04 | AR-01 ↔ IT-01 | REQUIRED | `wrapRequest` → 어댑터 client | `tests/session-runtime.acp-state.test.ts` | C2 | T1 |
| VP-05 | MD-01 ↔ UT-01 | REQUIRED | 추적기 | 구현자 `acp-session-state.test.ts` | C1 | T1 |
| VP-06 | MD-02 ↔ UT-02 | REQUIRED | 판정 | 구현자 `post-turn.test.ts` | C3 | T2 |
| VP-07 | SD-0250 ↔ IT | REGRESSION | 런타임 | `session-runtime.test.ts` · `session-runtime.acp-port.test.ts` | — | T1 |
| VP-08 | SD-0250 ↔ IT | REGRESSION | 턴-후 루프 · 지금 보내기 | `post-turn.schedules.test.ts` · `send.busy.test.ts` · `chat-turn.runtime-tools.test.ts` | — | T2 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 응답 중 추측: 끝 이벤트면 false, 백그라운드 스코프가 아닌 다른 이벤트면 true | `session-runtime.ts:711-715`(HEAD) |
| 적체·잔여가 있으면 새 시도가 채널을 내린다 | `session-runtime.ts:450-451` |
| 프레임·적체 구간·잔여 버림의 끝 = 끝 이벤트 종류 | `session-runtime.ts:609` · `:658` · `:728` · `:745` |
| 밸브 유예 = `cliBusy` | `session-runtime.ts:811` |
| 런타임은 채널에 그림자 client 를 싣는다 | `session-runtime.ts:287` · `wrapRequest` |
| 두 어댑터는 배치의 상태 신호를 그 배치를 내기 전에 보낸다 | `claude/adapter.ts:1125-1126` · `opencode/v1/channel.ts` 이벤트 처리(0348 IT "배치 전 신호") |
| 끝 이벤트와 idle 은 같은 배치 — Claude result · OpenCode `finish()` | `claude/map.ts:800` · `opencode/v1/map.ts:247-279` |
| running 전 실패는 idle 이 없다 | `acp-lifecycle.ts` `end`(idle 이면 아무것도 내지 않는다) |
| `LiveTurn`·`ManagedRuntime` 에 `acp` 이름이 있다 — 런타임 필드는 다른 이름을 쓴다 | `node/adapters/common/types.ts` · 시제품 타입 오류 |
| 첫 입력 예약은 되돌릴 수 있다 | `turn-request.ts` `rollbackInitialSubmission` |
| 턴-후 루프는 실패로 대기에 돌아온 첫 입력을 다시 보내지 않는다 | `app/chat-turn/post-turn.ts` `returnedInput`(0301 D-006) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| `cliBusy` | `git grep -n cliBusy HEAD -- 'app/src/*.ts' ':!*.test.ts'` | 11 | 전부 `session-runtime.ts` — 모두 지운다 |
| 응답 중·적체·밸브 소비처 | `git grep -n "channelBusy\|hasUnframedBacklog\|\.responding\b\|endListenFrame"` (시험 밖) | 27 | `admission.ts:37`(지금 보내기) · `chat-turn/index.ts:122` · `chat-turn/post-turn.ts`(10) · `project-resource-sync.ts:40` · `features/chat/post-turn.ts`(판정) · 런타임 — 모두 getter 를 읽어 뜻이 함께 바뀐다 |
| `isTerminal` | 같은 방법 | 6 | 런타임 정의 1 · 턴 스코프 소비 1(그대로) · 적체 1 · 라우팅 1 → 구간 끝 판정으로 |
| `new SessionRuntime(` 제품 | `rg` | 1 | `runtime-entry.ts:57` — 기본(그림자) client |
| 시제품에서 깨지는 기존 시험 | `vitest run src/agent` | 8 | §11 표 R(+ 기준선 `native-cursor.test.ts` 7 — better-sqlite3 ABI) |

### 수치 / 전칭 표현 검산

- 시제품 `vitest run src/agent`: 332파일 중 실패 4파일 · 15건 = ABI 기준선 7 + 표 R 8.
- "제품 런타임은 늘 지속 채널": `new SessionRuntime(deps.adapter)` 1곳 · 두 어댑터 모두 `pushTurn` — 턴 스코프 소비는 시험 흉내만 탄다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `SD-01`, `AR-01`
- 응답 중 = `cliBusy`(이벤트 종류) || 잔여 버림. 구간 끝 = 끝 이벤트 종류. 채널 client = 그림자 기록기.
- 새 체인: `runTurnWithContinuations` → `coordinator.run` → `runAttempt` — 적체·잔여가 있으면 `teardownChannel()` 뒤 spawn.

```text
adapter batch ─▶ routeBatch ─ isTerminal? ─▶ frame end · draining end · cliBusy=false
                             └ 그 밖 이벤트 ─▶ cliBusy=true
new chain send ─▶ runAttempt ─ unframed/draining? ─▶ teardownChannel ─▶ spawn(재기동)
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `SD-01`, `AR-01`, `MD-01`, `MD-02`, `R-01`
- 채널 client = 추적기(→ 그림자). 응답 중 = 포트 foreground ≠ idle || 잔여 버림. 구간 끝 = 포트 idle 전이 배치(running 전 끝 이벤트 포함).
- 새 체인: 응답 중·적체면 첫 입력 보류 → listen → idle → flush. `runAttempt` 격리는 경합 안전망.

```text
adapter ─ state_update ─▶ AcpSessionState(foreground · endedSegments) ─▶ shadow
adapter batch ─▶ routeBatch ─ segmentEnded(포트 idle 전이 | idle 중 끝 이벤트) ─▶ frame/backlog/draining end
new chain send ─▶ holdsInitialInput? ─ 예 ─▶ rollback → listen(구간) → idle → flush(같은 채널)
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 응답 중 판단 | `cliBusy`(이벤트 종류) | 포트 foreground | 추측 제거 | SD-01 / VP-03 · D-008 |
| 구간 끝 | 끝 이벤트 종류 | 포트 idle 전이(+running 전 끝 이벤트) | 포트 계약 | SD-01 / VP-03 · D-009 |
| 적체 | 배치 목록 | 배치 + 그 배치의 구간 끝 | 구간 단위 인수 | SD-01 / VP-03 |
| 채널 client | 그림자 | 추적기 → 그림자 · 늦은 갱신 차단 | 상태 원천 | AR-01 / VP-04 · D-007 |
| 새 체인 첫 입력 | 바로 전송(적체면 채널 격리) | 응답 중·적체면 보류 → listen → flush | 채널 유지 | R-01 / VP-01 · D-010 |
| 지금 보내기 | interrupt(응답 중 = `cliBusy`) | interrupt(응답 중 = 포트) | 판단 원천만 | REGRESSION VP-08 · D-006 |

### 핵심 책임 분리

| 모듈 | 책임 | 입력/출력 | 누가 부르나 |
|---|---|---|---|
| `acp-session-state.ts` | 포트 상태·끝난 구간 수 | `update` → `foreground`·`endedSegments` | 런타임 |
| `session-runtime.ts` | 프레임·적체·잔여·밸브·채널 client | 배치·포트 상태 | coordinator · 턴-후 루프 |
| `features/chat/post-turn.ts` | `holdsInitialInput`·`decidePostTurnStep`(순수) | 런타임 상태 → 판정 | 턴-후 루프 |
| `app/chat-turn/post-turn.ts` | 첫 입력 보류 실행 | 판정 → rollback·루프 | `send.ts` |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약 | SSOT | 언제 강제 — 자리 | 핵심 | 규칙 칸 → UT 입력 칸 |
|---|---|---|---|---|---|
| MD-01 / VP-05 | 추적기 | `acp-session-state.ts` | `update`·`reset` | C1 | 표 U1 |
| SD-01·AR-01 / VP-03·VP-04 | 응답 중 · 구간 끝 · 밸브 · 채널 client | `session-runtime.ts` | `channelBusy`·`responding`·`segmentEnded`·`routeBatch`·`openFrame`·`markAborted`·`endListenFrame`·`retireChannel`·`wrapRequest` | C2 · M1 · M2 | ST-01 · IT-01 |
| MD-02 / VP-06 | 첫 입력 보류 판정 | `features/chat/post-turn.ts` | `holdsInitialInput` | C3 | 표 U2 |
| R-01 / VP-01 | 보류 실행 | `app/chat-turn/post-turn.ts` | 첫 `coordinator.run` 앞 · `returnedInput` · flush | C4 | AT-01 |

**표 U1 — 추적기(구현자 UT)**

| 칸 | 입력 | 기대 |
|---|---|---|
| 1 | 새 추적기 | `idle` · 끝난 구간 0 |
| 2 | running → requires_action → idle | 상태를 따르고 끝난 구간 1 |
| 3 | idle → idle | 끝난 구간 그대로 |
| 4 | unknown → idle | `unknown` 이었다가 끝난 구간 +1 |
| 5 | running 뒤 `user_message` | 상태 그대로 |
| 6 | 갱신 3개 | 안쪽 client 가 같은 순서로 받는다 |
| 7 | 안쪽 client 가 던짐 | 던지지 않고 상태는 바뀐다 |
| 8 | running → idle → running → `reset()` | `idle` · 끝난 구간 1 |

**표 U2 — `holdsInitialInput`(구현자 UT)**

| 칸 | channelAlive · channelBusy · hasBacklog | 기대 |
|---|---|---|
| 1 | false · true · true | false |
| 2 | true · true · false | true |
| 3 | true · false · true | true |
| 4 | true · false · false | false |

- census: `site_census.mjs --search "rg -n 'channelBusy|\.responding\b|get responding|endListenFrame|hasUnframedBacklog|segmentEnded|isTerminal|draining|acpState|cliBusy|holdsInitialInput|heldInitial|createAcpSessionState|endedSegments' app/src/agent/features/sessions app/src/agent/features/chat/post-turn.ts app/src/agent/app/chat-turn app/src/agent/app/project-resource-sync.ts -g '!*.test.*' -g '!*.testfixture.*'" --sites <C1~C4 범위>` → 시제품 트리 검색 75줄 · 운반 후보 51 · 목록 71 · 제외 0 · **미분류 0**. 핵심 파일 밖 소비처 3줄(`admission.ts:37` · `chat-turn/index.ts:122` · `project-resource-sync.ts:40`)은 getter 를 읽기만 한다
- 선언 경계: ① 보류 판정과 전송 사이에 자동 응답이 새로 시작되는 경합은 `runAttempt` 의 채널 격리가 받는다(D-010). ② 턴 스코프 소비는 끝 이벤트 그대로다(D-009). ③ `unknown` 상태는 응답 중으로 본다 — 아직 어느 어댑터도 내지 않는다(D-008).

## 11. 구현 설계

목록 A~D 를 그대로 옮긴다(시제품 · prettier·eslint·typecheck 0 · 보호 시험 19/19 · 시제품 UT 31/31 · `check-ui-thread`·`check-doc-inventory`·`check-product-naming` 통과). 표 R 의 8개 시험은 D-011 대로 고친다.

| 변경 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/agent/features/sessions/acp-session-state.ts` | 추적기 | 목록 A(신규) | UT-01 |
| `app/src/agent/features/sessions/session-runtime.ts` | 런타임 | 목록 B | ST-01 · IT-01 |
| `app/src/agent/features/chat/post-turn.ts` · `app/src/agent/app/chat-turn/post-turn.ts` | 첫 입력 보류 | 목록 C | UT-02 · AT-01 |
| `docs/decisions/018-acp-session-processor.md` 외 문서 · `app/scripts/ui-thread-rules.mjs` | 결정·현재 상태 | 목록 D | AT-02 |
| 표 R 시험 · UT 두 파일 | 시험 | D-011 · 표 U1·U2 | — |

**표 R — 포트 상태를 내도록 고칠 기존 시험(D-011)**

| 파일 | 시험 | 지금 단언 | 고칠 것 |
|---|---|---|---|
| `app/src/agent/features/sessions/session-runtime.test.ts` | `SessionRuntime channelBusy + 밸브 유예(0143)` › 비-terminal 최상위 이벤트에 busy, terminal 에 유휴로 굴린다 | 이벤트 종류로 응답 중 | 흉내 채널이 running·idle 을 보내고, 응답 중이 그 상태를 따르는지 본다(D-008 — 이 칸만 단언의 원천이 바뀐다) |
| 같은 파일 | 같은 묶음 › mid auto-turn 밸브는 no-op — auto-turn terminal 이 listen 프레임을 자연 마감 | 자동 응답 중 밸브 무동작 | 자동 응답 시작에 running, 끝 배치에 idle 을 보낸다 — 단언 그대로 |
| 같은 파일 | 같은 묶음 › teardownChannel/채널 사망은 busy 를 해제한다 | 채널 내림 뒤 유휴 | running 을 보낸 뒤 내린다 — 단언 그대로 |
| 같은 파일 | `0250 UT-02 — 응답 진행 여부` › listen 프레임 + 메인 자동 응답의 응답 진행 여부를 판정한다 | 자동 응답 중 responding | 자동 응답 시작에 running 을 보낸다 — 단언 그대로 |
| `app/src/agent/app/chat-turn/post-turn.schedules.test.ts` | `0250 queued input and send now…` › ST-02/ST-04 — listen 응답에서 send-now는 백그라운드를 유지하고 Stop은 한 번 중지한다 | listen 응답 중 send-now 가 interrupt | 픽스처 흉내 채널이 응답 시작에 running, 끝 이벤트와 함께 idle 을 보낸다 — 단언 그대로 |
| 같은 파일 | `scheduled reception after Stop` › 유휴 예약 수신은 ready이고 자동 응답 시작과 종료에 맞춰 전환한다 | 자동 응답 시작에 listening | 같다 |
| 같은 파일 | 같은 묶음 › ready 입력의 자동 응답 레이스(true)는 이전 terminal 뒤 한 번만 전송한다 | 자동 응답이 끝난 뒤 한 번 전송 | 같다 |
| `app/src/agent/app/chat-turn.runtime-tools.test.ts` | `registerChatHandlers runtime-tool continuation wiring (0158)` › listens on the existing channel while its results await delivery across a tool revision | 응답 중이면 listen | 같다 |

### 목록 A — `app/src/agent/features/sessions/acp-session-state.ts`(신규)

```ts
// 세션 처리기의 ACP 상태(0350 · ADR-018) — 채널이 낸 `session/update` 로 하네스의 foreground 상태를
// 안다. 처리기는 응답 중 판단과 구간의 끝을 이벤트 종류가 아니라 이 상태로 정한다. 갱신은 그대로
// 안쪽 client(그림자 기록기)로도 간다. 구간 수는 처리기 안의 구간 키다 — 창·저장에 싣지 않는다.

import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { AcpClientPort } from '../../adapters/common/acp-port'

/** `unknown` 은 아직 어느 어댑터도 내지 않는다(H3b) — idle 이 아니므로 응답 중으로 본다. */
export type AcpForeground = 'idle' | 'running' | 'requires_action' | 'unknown'

export interface AcpSessionState extends AcpClientPort {
  /** 하네스가 마지막으로 알린 foreground 상태. 채널이 없으면 `idle`. */
  readonly foreground: AcpForeground
  /** running·requires_action 에서 idle 로 바뀐 횟수 — 끝난 구간 수. */
  readonly endedSegments: number
  /** 채널이 내려가면 상태를 `idle` 로 되돌린다. 끝난 구간 수는 바꾸지 않는다. */
  reset(): void
}

export function createAcpSessionState(inner: AcpClientPort): AcpSessionState {
  let foreground: AcpForeground = 'idle'
  let endedSegments = 0
  return {
    get foreground() {
      return foreground
    },
    get endedSegments() {
      return endedSegments
    },
    reset() {
      foreground = 'idle'
    },
    update(notification: AcpUpdateSessionNotification) {
      const update = notification.update
      if (update.sessionUpdate === 'state_update') {
        if (update.state === 'idle' && foreground !== 'idle') endedSegments += 1
        foreground = update.state
      }
      try {
        inner.update(notification)
      } catch {
        // client 는 던지지 않는다는 계약이다. 그림자 기록 실패가 처리기를 멈추지 않는다.
      }
    }
  }
}
```

### 목록 B — `session-runtime.ts`(기준 `70ed83586`)

```diff
diff --git a/app/src/agent/features/sessions/session-runtime.ts b/app/src/agent/features/sessions/session-runtime.ts
index 37fba7ac7..f839bd422 100644
--- a/app/src/agent/features/sessions/session-runtime.ts
+++ b/app/src/agent/features/sessions/session-runtime.ts
@@ -20,6 +20,7 @@ import { reportError } from '../../../node/infra/error-report'
 import { getLogger } from '../../../node/infra/log/registry'
 import type { AcpClientPort } from '../../adapters/common/acp-port'
 import { createAcpShadow } from './acp-shadow'
+import { createAcpSessionState, type AcpSessionState } from './acp-session-state'
 
 // 프레임 위임 키 — **채널보다 짧은 수명(체인·턴)을 캡처한 콜백의 정본 목록**이다. 채널은 체인보다
 // 오래 살므로 이 콜백들은 spawn 시점 값으로 굳으면 안 되고, 매 send/listen 마다 갈아끼워야 한다.
@@ -140,8 +141,7 @@ function isTerminal(ev: NormalizedEvent): boolean {
 
 // 0143 — 백그라운드 스코프 이벤트인가: 서브에이전트 child(parentToolRunId)와 task 진행 신호
 // (subagent.task)는 CLI 메인 루프의 턴 경계 **밖에서도**(백그라운드 태스크 동시 실행) 흐른다.
-// cliBusy(메인 루프 mid-turn) 판정에서 제외하지 않으면, 백그라운드 스트리밍만으로 busy 가
-// 고착돼 steer 릴리즈 밸브가 태스크 종료까지 영영 안 열린다.
+// 취소한 응답의 잔여를 버리는 동안에도 이 이벤트는 다음 수신 프레임으로 넘긴다.
 function isBackgroundScoped(ev: NormalizedEvent): boolean {
   if (ev.type === 'subagent.task') return true
   return (ev as { parentToolRunId?: string }).parentToolRunId !== undefined
@@ -231,7 +231,8 @@ export class SessionRuntime implements ManagedRuntime {
   // 프레임 조기 이탈(취소/스톨) 후 그 턴의 잔여 이벤트를 terminal 까지 드랍하는 상태. draining
   // 중 send 가 오면 이벤트 소속을 구분할 수 없으므로 채널을 teardown 하고 respawn 한다(안전 열화).
   private draining = false
-  private unframed: ProviderMessageBatch[] = []
+  // 프레임 밖 적체 — 배치마다 그 배치에서 구간이 끝났는지(포트 idle)를 함께 둔다(0350).
+  private unframed: { batch: ProviderMessageBatch; ended: boolean }[] = []
   private schedules: readonly SessionSchedule[] = []
   private pendingWakeup = false
   private scheduleSessionId: string | null = null
@@ -239,11 +240,11 @@ export class SessionRuntime implements ManagedRuntime {
   get hasSchedules(): boolean {
     return this.channelAlive && (this.schedules.length > 0 || this.pendingWakeup)
   }
-  // 0143 — CLI 가 지금 턴(사용자 턴이든 자동/알림 턴이든)을 진행 중인가. routeEvent 가 비-terminal
-  // 이벤트에서 true, terminal 에서 false 로 굴린다(draining 경로 포함). endListenFrame 밸브 유예와
-  // chat-turn 의 "pushTurn 은 유휴 채널에서만" 가드가 읽는다 — mid-turn push 로 auto-turn 의
-  // terminal/에러가 다음 프레임에 오귀속되는 것(steer 세션 사망)을 구조적으로 차단한다.
-  private cliBusy = false
+  // 0350 — 하네스의 foreground 상태(포트 `state_update`). 응답 중 판단과 구간의 끝을 이 값으로
+  // 정한다 — endListenFrame 밸브 · chat-turn 의 "pushTurn 은 유휴 채널에서만" · 잔여 버림이 읽는다.
+  private readonly acpState: AcpSessionState
+  // routeBatch 가 마지막으로 본 끝난 구간 수 — 이 배치에서 구간이 끝났는지를 가른다.
+  private routedSegments = 0
   private configurationFlight: Promise<unknown> | undefined
   private readonly channelActivityListeners = new Set<() => void>()
 
@@ -285,7 +286,9 @@ export class SessionRuntime implements ManagedRuntime {
     private readonly closePolicy: ClosePolicy = 'persistent',
     // 채널의 ACP client(0347). 기본은 그림자 기록기 — H4 가 세션 처리기로 바꾼다.
     private readonly acpClient: AcpClientPort = createAcpShadow(adapter.id)
-  ) {}
+  ) {
+    this.acpState = createAcpSessionState(acpClient)
+  }
   // Persistent 정책 핸들만 idle 보존·cross-turn 재사용 대상(Supervisor.releaseRuntime 판정).
   get reusable(): boolean {
     return this.closePolicy === 'persistent'
@@ -309,7 +312,7 @@ export class SessionRuntime implements ManagedRuntime {
   }
 
   get channelBusy(): boolean {
-    return this.cliBusy || this.draining
+    return this.acpState.foreground !== 'idle' || this.draining
   }
 
   // 0143 — 프레임 밖 적체(unframed) 존재 여부. 백로그가 있으면 pushTurn 전에 listen 드레인이
@@ -404,7 +407,10 @@ export class SessionRuntime implements ManagedRuntime {
   }
 
   get responding(): boolean {
-    return (this.frame !== null && this.frame !== this.listenFrame) || this.cliBusy
+    return (
+      (this.frame !== null && this.frame !== this.listenFrame) ||
+      this.acpState.foreground !== 'idle'
+    )
   }
 
   send(req: TurnRequest): AsyncIterable<NormalizedEvent> {
@@ -653,9 +659,9 @@ export class SessionRuntime implements ManagedRuntime {
     if (claimUnframed) {
       const backlog = this.unframed.splice(0)
       for (let index = 0; index < backlog.length; index += 1) {
-        const batch = backlog[index]
+        const { batch, ended } = backlog[index]
         for (const ev of batch.events) frame.push(ev)
-        if (batch.events.some(isTerminal)) {
+        if (ended) {
           // 이미 terminal까지 적체된 자동 턴은 여기서 닫는다. 뒤쪽 배치는 다음 listen의 소유라
           // 다시 unframed에 남기고, 닫힌 프레임을 routing slot에 걸어 새 이벤트를 유실시키지 않는다.
           this.unframed.push(...backlog.slice(index + 1))
@@ -672,6 +678,7 @@ export class SessionRuntime implements ManagedRuntime {
 
   private startPump(live: LiveTurn, channelToken: number): void {
     this.pumpRunning = true
+    this.routedSegments = this.acpState.endedSegments
     this.notifyChannelActivity()
     void (async () => {
       let pumpError: unknown = null
@@ -689,10 +696,19 @@ export class SessionRuntime implements ManagedRuntime {
     })()
   }
 
+  // 구간의 끝은 포트 idle 이다(0350). 포트가 running 을 알린 적 없이 온 끝 이벤트(running 전 실패)는
+  // 그 자체로 끝이고, 포트가 running 인 동안 온 끝 이벤트는 구간을 끝내지 않는다.
+  private segmentEnded(batch: ProviderMessageBatch): boolean {
+    const idleTransition = this.acpState.endedSegments !== this.routedSegments
+    this.routedSegments = this.acpState.endedSegments
+    return idleTransition || (this.acpState.foreground === 'idle' && batch.events.some(isTerminal))
+  }
+
   private routeBatch(channelToken: number, batch: ProviderMessageBatch): void {
     if (this.channelTokenValue !== channelToken) return
     this.routeProviderEvents(batch)
-    if (batch.events.length === 0) return
+    const ended = this.segmentEnded(batch)
+    if (batch.events.length === 0 && !ended) return
     for (const event of batch.events) {
       if (this.adapter.id === 'claude') {
         if (event.type === 'tool.call.started' && event.toolName.startsWith('mcp__'))
@@ -708,11 +724,6 @@ export class SessionRuntime implements ManagedRuntime {
         this.delegate.onSessionSchedules?.(event.sessionId, event.schedules, this.pendingWakeup)
       }
     }
-    const terminal = batch.events.some(isTerminal)
-    // CLI 메인 루프 mid-turn 추적(0143) — 어떤 경로(프레임/드레인/unframed)든 터미널 = 유휴 복귀,
-    // 비-terminal 은 백그라운드 스코프(child·subagent.task)를 제외하고 진행 중으로 굴린다.
-    if (terminal) this.cliBusy = false
-    else if (batch.events.some((ev) => !isBackgroundScoped(ev))) this.cliBusy = true
     if (this.draining) {
       // interrupt는 메인 응답만 버린다. 독립 작업의 자식 본문/생각/도구 결과는 다음
       // 수신 프레임으로 넘기며, provider lane은 위에서 이미 정확히 한 번 처리했다.
@@ -721,11 +732,14 @@ export class SessionRuntime implements ManagedRuntime {
         if (this.frame) {
           for (const event of background) this.frame.push(event)
         } else {
-          this.unframed.push({ sequence: batch.sequence, events: background })
+          this.unframed.push({
+            batch: { sequence: batch.sequence, events: background },
+            ended: false
+          })
         }
       }
-      // 조기 이탈한 턴의 잔여 — terminal 에서 드레인 종료, 채널 유휴 복귀.
-      if (terminal) {
+      // 조기 이탈한 턴의 잔여 — 구간이 끝나면(포트 idle) 드레인 종료, 채널 유휴 복귀.
+      if (ended) {
         this.draining = false
         this.status.markLive()
         // 응답 취소 뒤 열린 수신 프레임은 이 경계를 기다린다. 취소된 tail은 전달하지 않고
@@ -742,7 +756,7 @@ export class SessionRuntime implements ManagedRuntime {
     if (frame) {
       // terminal 전이는 배치 전체가 같은 프레임에 들어간 뒤 적용한다.
       for (const ev of batch.events) frame.push(ev)
-      if (terminal) {
+      if (ended) {
         this.frame = null
         frame.end()
         this.status.markLive()
@@ -750,7 +764,7 @@ export class SessionRuntime implements ManagedRuntime {
       return
     }
     // 프레임 밖 — CLI 가 자기 큐 잔존분을 자동 픽업해 시작한 턴(0067 W3 에서 자동 프레임 오픈).
-    this.unframed.push(batch)
+    this.unframed.push({ batch, ended })
   }
 
   private routeProviderEvents(batch: ProviderMessageBatch): void {
@@ -775,7 +789,6 @@ export class SessionRuntime implements ManagedRuntime {
     if (err != null && !this.cancelled) this.delegate.onChannelFailed?.()
     this.pumpRunning = false
     this.draining = false
-    this.cliBusy = false
     const frame = this.frame
     this.frame = null
     if (frame) {
@@ -802,13 +815,13 @@ export class SessionRuntime implements ManagedRuntime {
   // 남아 다음 openFrame 백로그 합류로 무손실 이월된다. listen 프레임이 아니면 no-op(일반 턴
   // 프레임 오폐쇄 방지).
   //
-  // 0143 유예: CLI 가 자동(알림) 턴을 진행 중(cliBusy)이면 **no-op** — 그 턴의 terminal 이 listen
+  // 0143 유예: 하네스가 자동(알림) 턴을 진행 중(포트가 idle 아님)이면 **no-op** — 그 턴의 끝이 listen
   // 프레임을 자연 마감하고 턴-후 루프가 held 를 flush 한다. mid-turn 에 프레임을 닫고 pushTurn
   // 하면 auto-turn 의 잔여/terminal 이 steer 프레임으로 오귀속돼(steer 세션 사망) 됐었다.
   endListenFrame(): void {
     const frame = this.frame
     if (frame == null || frame !== this.listenFrame) return
-    if (this.cliBusy || this.draining) return
+    if (this.acpState.foreground !== 'idle' || this.draining) return
     this.frame = null
     this.listenFrame = null
     frame.end()
@@ -835,7 +848,6 @@ export class SessionRuntime implements ManagedRuntime {
     this.consumingFrame = null
     this.listenFrame = null
     this.draining = false
-    this.cliBusy = false
     this.unframed = []
     this.pumpRunning = false
     this.retireChannel()
@@ -848,6 +860,7 @@ export class SessionRuntime implements ManagedRuntime {
     // retirement observer가 현재 턴 위임에 접근하기 전에 캡처된 신호부터 무효화한다.
     this.channelController.abort()
     this.channelController = new AbortController()
+    this.acpState.reset()
     this.runtimeToolContext?.close()
     this.runtimeToolContext = null
     try {
@@ -952,7 +965,13 @@ export class SessionRuntime implements ManagedRuntime {
         channelSignal.aborted ? channelSignal : this.mainApprovalSignal,
       ...wrapped,
       runtimeToolContext: this.runtimeToolContext ?? undefined,
-      acpClient: this.acpClient
+      // 현재 채널의 갱신만 처리기 상태를 바꾼다. 내려간 채널의 늦은 갱신은 그림자 기록기로만 간다.
+      acpClient: {
+        update: (notification) => {
+          if (!channelSignal.aborted) this.acpState.update(notification)
+          else this.acpClient.update(notification)
+        }
+      }
     }
   }
 
@@ -990,7 +1009,10 @@ export class SessionRuntime implements ManagedRuntime {
         if (this.frame === deliveryFrame) {
           this.frame = null
           // 유휴 수신에는 버릴 응답이 없다. 이때 drain을 세우면 다음 cron 턴을 지운다.
-          this.draining = deliveryFrame !== this.listenFrame || this.cliBusy || this.draining
+          this.draining =
+            deliveryFrame !== this.listenFrame ||
+            this.acpState.foreground !== 'idle' ||
+            this.draining
         }
         // provider 한 메시지에서 delta 뒤 error 가 함께 정규화돼 이미 프레임 큐에 들어왔더라도
         // 취소를 실패로 재표시하지 않는다 — **error 만** 걷어내고 부분 답변·telemetry 는 배달한다.
```

### 목록 C — 첫 입력 보류

```diff
diff --git a/app/src/agent/app/chat-turn/post-turn.ts b/app/src/agent/app/chat-turn/post-turn.ts
index 0dbc842dc..80956f647 100644
--- a/app/src/agent/app/chat-turn/post-turn.ts
+++ b/app/src/agent/app/chat-turn/post-turn.ts
@@ -15,6 +15,7 @@ import type { SessionActivityProjector } from '../../features/chat/session-activ
 import {
   abortResumePolicy,
   decidePostTurnStep,
+  holdsInitialInput,
   postTurnHoldsSession
 } from '../../features/chat/post-turn'
 import type { SessionRuntime } from '../../features/sessions/session-runtime'
@@ -87,10 +88,18 @@ export async function runTurnWithContinuations(
     activity.setTransport(sessionId, 'idle')
   }
 
+  // 0350 — 채널이 응답 중이거나 적체가 있으면 첫 입력도 보류한다(D-002). 아래 루프가 그 구간을 먼저
+  // 듣고 idle 뒤 flush 로 보낸다. 보류한 첫 입력은 실패로 되돌아온 입력(returnedInput)이 아니다.
+  let heldInitial = holdsInitialInput({
+    channelAlive: runtime.channelAlive,
+    channelBusy: runtime.channelBusy,
+    hasBacklog: runtime.hasUnframedBacklog
+  })
   try {
     // 준비 중 중단된 입력은 전송하지 않는다. 예약 유지 Stop이면 아래에서 새 수신 child를 연다.
     if (!turn.controller.signal.aborted) {
-      await coordinator.run(turn, request, { sharedPathProjectId })
+      if (heldInitial) request.rollbackInitialSubmission?.()
+      else await coordinator.run(turn, request, { sharedPathProjectId })
     }
     // 자동 연속 턴(0067 AC7) — 응답 중 예약된 held 잔여를 턴 종료 뒤 즉시 다음 턴으로 잇는다.
     // 사용자 개입 없음. 체인 중단(lease controller abort)
@@ -121,6 +130,7 @@ export async function runTurnWithContinuations(
       // 같은 실패가 backoff 없이 반복된다. 사용자 Stop(예약 유지)은 아래 기존 경로가 판정한다.
       const heldIds = new Set(pendingMessages.pending(sessionId).map((item) => item.id))
       const returnedInput =
+        !heldInitial &&
         !activeTurn.controller.signal.aborted &&
         (deps.getInitialBatches?.() ?? []).some((batch) => batch.ids.some((id) => heldIds.has(id)))
       let step = decidePostTurnStep({
@@ -263,6 +273,7 @@ export async function runTurnWithContinuations(
       }
       if (!batch) break
       deps.setInitialBatches([...contPreludes, batch])
+      heldInitial = false
       const contTurn = makeContinuationTurn(deps.getActiveTurn())
       supervisor.startResume(sessionId, contTurn)
       deps.setActiveTurn(contTurn)
diff --git a/app/src/agent/features/chat/post-turn.ts b/app/src/agent/features/chat/post-turn.ts
index 2f014c6f3..9c58db72e 100644
--- a/app/src/agent/features/chat/post-turn.ts
+++ b/app/src/agent/features/chat/post-turn.ts
@@ -45,6 +45,17 @@ export function postTurnHoldsSession(step: PostTurnStep): boolean {
   return step !== 'break'
 }
 
+// 0350 — 새 체인의 첫 입력을 보류하는가(D-002). 살아 있는 채널이 응답 중이거나(포트 running·
+// requires_action · 취소한 응답의 잔여) 프레임 밖 적체가 있으면, 그 구간을 먼저 들어야 첫 입력의 답에
+// 앞 구간의 출력이 섞이지 않는다. 보류하면 채널을 내리지 않고 idle 뒤 flush 로 보낸다.
+export function holdsInitialInput(s: {
+  channelAlive: boolean
+  channelBusy: boolean
+  hasBacklog: boolean
+}): boolean {
+  return s.channelAlive && (s.channelBusy || s.hasBacklog)
+}
+
 export function decidePostTurnStep(s: PostTurnState): PostTurnStep {
   // 채널 사망 — 들을 것이 없다. held 는 respawn 콜드 패스(flush 분기의 takeForRespawn)로 이월.
   if (!s.channelAlive) return s.havePending ? 'flush' : 'break'
```

### 목록 D — 결정 기록 · 현재 상태 문서 · 정책 시험 등록

`docs/decisions/018-acp-session-processor.md`(신규 — 날짜는 구현일로 쓴다):

````md
# ADR-018 — 세션 처리기는 응답 중과 구간의 끝을 에이전트 포트 상태로 정한다

- 상태: 채택
- 날짜: 2026-12-12
- 근거 handoff: [0350](../handoff/0350-acp-session-processor/plan.md)
- 코드: `app/src/agent/features/sessions/acp-session-state.ts`(처리기 상태 추적기) · `app/src/agent/features/sessions/session-runtime.ts`(프레임·적체·잔여 버림·수신 대기 해제 밸브) · `app/src/agent/features/chat/post-turn.ts`(첫 입력 보류 판정)

## 문제

- 세션 처리기는 하네스가 응답 중인지를 이벤트 종류로 추측했다 — 끝 이벤트(`telemetry`·`error`·`turn.aborted`)면 유휴, 그 밖의 비-백그라운드 이벤트면 응답 중. 구간이 끝난 뒤 도착한 이벤트 하나가 응답 중으로 굳어 대기 입력을 묶을 수 있었다.
- 새 체인의 첫 입력이 프레임 밖 적체나 취소한 응답의 잔여와 겹치면 출력의 주인을 가를 수 없어 채널을 내리고 다시 띄웠다 — 진행 중인 자동 응답과 백그라운드 작업이 함께 끝났다.
- 두 하네스의 에이전트 포트가 foreground 상태(`state_update`)를 보고한다([ADR-017](017-acp-agent-port.md)).

## 결정

1. 처리기는 채널에 상태 추적기(`createAcpSessionState`)를 ACP client 로 싣는다. 추적기는 갱신마다 foreground 상태와 끝난 구간 수를 고치고, 같은 갱신을 그림자 기록기로 넘긴다. 내려간 채널의 늦은 갱신은 상태를 바꾸지 않는다.
2. 응답 중(`channelBusy`·`responding`)은 포트 상태가 idle 이 아닐 때다. 취소한 응답의 잔여를 버리는 동안도 응답 중이다.
3. 구간의 끝은 포트가 idle 로 바뀐 배치다 — 프레임 · 프레임 밖 적체의 구간 · 취소 잔여 버림이 그 배치에서 끝난다. 포트가 running 을 알린 적 없이 온 끝 이벤트(running 전 실패)는 그 자체로 끝이고, 포트가 running 인 동안 온 끝 이벤트는 구간을 끝내지 않는다.
4. 수신 대기 해제 밸브는 포트가 idle 이고 잔여를 버리는 중이 아닐 때만 listen 프레임을 닫는다.
5. 살아 있는 채널이 응답 중이거나 적체가 있을 때 시작한 새 체인의 첫 입력은 보류한다([ADR-007](007-queued-input-next-turn.md) 의 대기와 같다). 턴-후 루프가 그 구간을 먼저 듣고 idle 뒤 같은 채널로 보낸다.
6. 끝난 구간 수는 처리기 안의 구간 키다. 창·저장(세션 이벤트)에 구간 id 를 싣지 않는다 — 실을지는 호스트 간 전환 handoff 가 정한다([ADR-015](015-acp-v2-session-protocol.md)).
7. '지금 보내기'는 [ADR-007](007-queued-input-next-turn.md) 그대로다 — 응답 중일 때만 interrupt 하고 idle 뒤 대기 전부를 보낸다. 응답 중 판단만 포트 상태로 바뀐다.

## 근거

- 포트 상태는 하네스 대응(ADR-017)이 하네스의 실측 신호로 만든다. 하위 에이전트·백그라운드 작업은 foreground 가 아니고, 승인 대기는 requires_action 이다. 처리기가 이벤트 종류 목록을 따로 알 필요가 없다.
- 두 하네스 모두 끝 이벤트와 idle 을 같은 배치에서 낸다. running 전 실패만 idle 이 없어 끝 이벤트가 받친다.
- 첫 입력을 보류하면 적체·잔여의 주인을 가르려고 채널을 내릴 일이 없다. 채널 격리는 보류 판정과 전송 사이에 자동 응답이 새로 시작되는 경합의 마지막 안전망으로만 남는다.

## 포기한 것

- 이벤트 종류로 응답 중을 추측하던 판단(`cliBusy`).
- 적체·잔여가 있을 때 채널을 내리고 다시 띄우는 기본 동작.
- 실행 중 입력을 현재 구간에 접는 조향 — 0350 에서 검토했으나 ADR-007 을 유지했다.
- 구간 id 를 지금 와이어에 싣는 안.

## invariant

- 처리기가 하네스에 입력을 넘기는 것은 포트 상태가 idle 이고 적체가 없을 때다. 지금 보내기도 interrupt 뒤 idle 을 기다린다.
- 프레임·적체 구간·잔여 버림의 끝은 포트 idle 의 배치이거나, 포트가 running 을 알리지 않은 끝 이벤트다.
- 추적기는 던지지 않고, 받은 갱신을 그림자 기록기로 그대로 넘긴다.
````

```diff
diff --git a/app/scripts/ui-thread-rules.mjs b/app/scripts/ui-thread-rules.mjs
index e458ca2f3..901b75499 100644
--- a/app/scripts/ui-thread-rules.mjs
+++ b/app/scripts/ui-thread-rules.mjs
@@ -951,6 +951,10 @@ export const ALLOWED = {
       {
         file: 'scripts/policy/opencode-acp-port-docs.test.ts',
         reason: '정규화 계층 문서 ↔ OpenCode 에이전트 포트 대응 경로 대조(0348 AT-02)'
+      },
+      {
+        file: 'scripts/policy/acp-session-processor-adr.test.ts',
+        reason: 'ADR-018 ↔ 목록·라우팅·정규화 계층 문서의 세션 처리기 대조(0350 AT-02)'
       }
     ],
     // 실제 CLI·SDK 통합 — 에이전트와 데이터가 한 프로세스 안에서 실제로 맞물려야 성립한다.
diff --git a/docs/INDEX.md b/docs/INDEX.md
index 7bb7ca9d7..cca0f485e 100644
--- a/docs/INDEX.md
+++ b/docs/INDEX.md
@@ -32,6 +32,7 @@
 | 턴 이벤트 정규화 계층 (NormalizedEvent · 권한 브리지) · 퇴역과 후속 계약 | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) · 결정 근거 [`decisions/015`](decisions/015-acp-v2-session-protocol.md) |
 | 세션 이벤트 출구 · 세션 순서 (세션 발행기) | [`arch/backend/runtime-ipc.md`](arch/backend/runtime-ipc.md) §2.4 · 결정 근거 [`decisions/016`](decisions/016-session-publisher.md) |
 | 에이전트 포트 (ACP v2 · 하네스 입력·상태 갱신) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/017`](decisions/017-acp-agent-port.md) |
+| 세션 처리기의 응답 중 판단 · 구간의 끝 (포트 상태) | [`arch/backend/provider-runtime.md`](arch/backend/provider-runtime.md) §21 · 결정 근거 [`decisions/018`](decisions/018-acp-session-processor.md) |
 | **인증 provider · 로그인 프리 Plugin** (로그인 게이트 · LLM 자격증명 · 사내 서비스 · 기본 제공 도구) | [`arch/backend/auth.md`](arch/backend/auth.md) |
 | Electron 보안 경계 · 자격증명 · 원격 전송 스택 | [`arch/backend/security.md`](arch/backend/security.md) |
 | DB · 영속성 · FTS5 | [`arch/backend/persistence.md`](arch/backend/persistence.md) |
diff --git a/docs/arch/backend/provider-runtime.md b/docs/arch/backend/provider-runtime.md
index 57ecc3526..99c7a0fa9 100644
--- a/docs/arch/backend/provider-runtime.md
+++ b/docs/arch/backend/provider-runtime.md
@@ -91,7 +91,7 @@ coordinator는 `telemetry`·`error`와 합성 terminal 전에 결과 없는 열
 - **기본 = 백그라운드, 주입 없음(0143)**: CLI 2.1.198 부터 서브에이전트는 `run_in_background` 미지정 시 **백그라운드가 기본**이며, Orcinus orca 는 이를 제품 기본으로 수용한다. `makeCanUseTool`(`adapters/claude/adapter.ts`)은 차단 deny(`isSubagentBlocked`)만 판정하고 입력을 passthrough 한다 — `run_in_background` 를 주입하지 않는다(모델 명시값, 동기 실행 opt-out `false` 포함, 그대로 존중). 구 `ORCINUS_ORCA_SUBAGENT_BACKGROUND` env·0135 `false` 주입·0138 기본 경로 게이트는 전부 소거.
 - **런치 영수증 구조화 매핑(0136)**: 백그라운드로 뜬 Task 의 부모 `tool_result` 는 즉시 반환되며, wire `content` 는 모델용 텍스트라 renderer 의 `async_launched` 판정이 성립하지 않는다. `claude-map` 은 SDK user 메시지의 **별도 필드 `tool_use_result`**(status=`async_launched`, tool_result 블록이 정확히 1개일 때) 를 `tool.call.completed.result` 로 싣는다 — renderer 가 '실행 중'을 유지한다. 완료/실패 결과는 현행 content 유지.
 - **listen 턴(0136, 0143 상시화)**: 백그라운드 태스크의 진짜 종료(`task_notification`)·진행·완료 알림 턴은 메인 턴 종료(터미널) 후 도착해 `SessionRuntime` 의 `unframed` 버퍼에 적체된다. chat-turn 의 턴-후 루프가 순수 판정 `decidePostTurnStep`(`features/chat/post-turn.ts`)으로 **listen 턴**(`TurnRequest.listen` — 입력 push 없이 프레임만 소비)을 열어 라이브 배달한다. 실행 시간 상한 없이 수신하며 턴 중단은 프레임 종료와 renderer terminal로 전달한다.
-- **pushTurn 유휴 보장(0143·0165)**: `SessionRuntime` 이 CLI 메인 루프 mid-turn 상태와 `hasUnframedBacklog` 를 추적한다. 소속이 확인된 backlog는 listen 프레임만 인수한다. 프레임 밖 provider 턴이 이미 시작된 상태에서 사용자 입력이 오면 과거 이벤트를 새 사용자 프레임에 합치지 않고 **채널을 격리·재스폰**한다. provider 원본 메시지는 `ProviderMessageBatch`로 원자 라우팅해 `[telemetry,error]` 같은 꼬리가 다음 턴으로 새지 않는다.
+- **pushTurn 유휴 보장(0143·0165·0350)**: `SessionRuntime` 은 채널에 실은 상태 추적기(`features/sessions/acp-session-state.ts`)로 하네스의 foreground 상태를 안다 — 응답 중(`channelBusy`·`responding`)은 포트 상태가 idle 이 아닐 때이고, 프레임·프레임 밖 적체의 구간·취소 잔여 버림은 포트가 idle 로 바뀐 배치에서 끝난다(running 전 실패의 끝 이벤트는 그 자체로 끝). 소속이 확인된 backlog는 listen 프레임만 인수한다. 살아 있는 채널이 응답 중이거나 적체가 있을 때 시작한 새 체인의 첫 입력은 보류했다가 그 구간을 먼저 듣고 idle 뒤 같은 채널로 보낸다. 결정 근거는 [ADR-018](../../decisions/018-acp-session-processor.md).
 - **활동 스냅샷**: 턴-후 루프는 채널 활동 변경을 구독하고 `channelBusy`·미소비 backlog가 없는 유휴 수신을 `ready`, 실제 응답·배출·held 입력 전송을 `listening`으로 projector에 전달한다. `SessionActivityProjector`는 lease·pending queue·background tracker와 `reportsWaitPhases` 어댑터의 세부 대기 단계(`waitPhase`)를 합쳐 revision을 가진 `chat.activity`를 broadcast하며, 활성 child가 있어도 ready의 foreground는 idle이고 `waitPhase`는 `foreground !== 'idle'`일 때만 포함된다. OpenCode 채널은 서버 기동·프로젝트 준비·MCP 대기·신규 세션 생성·요청 전송·모델 응답 대기·재시도 상태를 `waitPhase`로 보고하고 첫 모델 출력 이벤트(`shared/model-output.ts`) 또는 턴 종료에서 해제한다. Renderer는 ready에서도 세션 점유·입력 예약 순서를 유지하고, 별도 응답 selector로 Composer의 일반 전송과 Transcript의 대기 표시 제거를 적용한다. 실제 자동 응답이 시작하면 응답 중 표시가 돌아오며, 폴더 변경·handoff·전체 체인 완료 알림에는 기존 점유 가드를 유지한다.
 - **추적·정착**: `BackgroundTaskTracker`는 어댑터가 낸 정본 이벤트로만 백그라운드 상태를 만든다. main은 `subagent.task`나 도구 결과로 상태를 추적하지 않고, 프로세스 종료나 snapshot 제외로 terminal 증거를 합성하지 않는다. 포그라운드 작업은 턴 후 pending에서 제외하고 승격·live 포함 관측 후 다시 포함한다. 종료 증거 없는 작업의 패널 표시 파생과 어댑터 계약은 [백그라운드 작업 상태](background-tasks.md)를 따른다.
 - **완료 통지(0143)**: 정본이 백그라운드로 본 태스크의 settled 는 coordinator 가 `background:true` 로 enrich — history writer 가 `subagent_notice` 파트(status/durationMs/summary, toolRunId 멱등)로 영속하고 renderer 가 동형 커밋해 transcript 에 "백그라운드 작업 완료 · Agent "…" · 소요시간" 블록을 라이브·재로드 동일하게 렌더한다(사용자 직접 stop 은 통지 미표시). 세션 로드 시 settled 미도착 영수증은 aborted 로 강제(재시작 = in-process 태스크 소멸).
diff --git a/docs/decisions/README.md b/docs/decisions/README.md
index bb309a130..d027817e2 100644
--- a/docs/decisions/README.md
+++ b/docs/decisions/README.md
@@ -43,6 +43,7 @@ ADR 이 없으면 architecture 본문이 그 역할을 대신한다 — 실제
 | [015](015-acp-v2-session-protocol.md) | 세션 이벤트는 ACP v2 세션 모델을 따르고 호스트 간 규약은 Orcinus orca 가 갖는다 | `app/src/shared/acp/v2.ts` · `app/src/shared/session-events.ts` · `handoff/0345-acp-session-contracts/plan.md` |
 | [016](016-session-publisher.md) | 세션 이벤트는 세션 발행기 한 곳으로 나가고, 세션 순서는 세션 범위의 줄이 지킨다 | `app/src/agent/features/sessions/session-publisher.ts` · `app/src/agent/app/agent-host/bootstrap.ts` · `handoff/0346-session-publisher/plan.md` |
 | [017](017-acp-agent-port.md) | 어댑터 채널은 ACP v2 agent 포트로 입력·상태를 맡고, 세션 처리기는 그 갱신을 기록만 한다(그림자 단계) | `app/src/agent/adapters/common/acp-port.ts` · `acp-lifecycle.ts` · `handoff/0347-acp-agent-port/plan.md` |
+| [018](018-acp-session-processor.md) | 세션 처리기는 응답 중과 구간의 끝을 에이전트 포트 상태로 정하고, 응답 중에 시작한 첫 입력도 보류한다 | `app/src/agent/features/sessions/acp-session-state.ts` · `session-runtime.ts` · `handoff/0350-acp-session-processor/plan.md` |
 
 ## 새 ADR 을 쓸 때
 
```

## 12. End-to-end 영향

- producer: 어댑터 lifecycle(0347·0348) → 추적기 · consumer: 런타임 getter 를 읽는 자리 전부(§8 전수 — 27곳). 뜻만 바뀌고 호출 자리는 그대로다.
- 창·데이터 호스트 와이어: 그대로(D-004). 대기 버블·`message.queued`·`message.submitted` 는 지금 경로(보류 = rollback → `message.submitted` false)를 쓴다.

## 13. Lifecycle / 오류 / 정리

- 채널 spawn: `startPump` 가 끝난 구간 수 기준을 맞춘다. 채널 내림(`retireChannel`): 추적기를 idle 로 되돌린다 · 그 뒤 옛 채널의 갱신은 그림자로만 간다.
- 취소: interrupt → 잔여 버림 → 포트 idle 배치에서 끝(그 배치까지 버린다).
- 다중 저장소 쓰기: 해당 없음.

## 14. 성능 / 상한 / 최적화

- 추적기는 갱신마다 상수 시간. 적체 항목에 불리언 하나가 는다.

## 15. 외부 구현 포트 / 문서 계약

해당 없음 — 포트 계약(ADR-017)은 그대로다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 응답 중 입력은 다음 턴까지 대기 · 지금 보내기 = interrupt 후 전달 | ADR-007 · 0250 | D-002 · D-006 | 유지 |
| pushTurn 은 유휴 채널에서만 · 적체는 listen 만 인수 | 0143·0165 · provider-runtime.md | D-008~D-010 | 유지(유휴 판단 원천만 포트) |
| 적체가 있으면 채널 격리·재스폰 | 0143 · provider-runtime.md | D-010 | 변경 — 보류가 기본, 격리는 경합 안전망 |
| 세션 이벤트·와이어는 ACP 를 따르지 않는다 | ADR-015 | D-004 | 유지 |
| 포트 수명 규칙 · cancel 경계 | ADR-017 · 0347 D-006·D-011 | D-005 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 어댑터가 idle 을 빠뜨리면 프레임이 닫히지 않는다 | running 전 실패는 끝 이벤트가 받친다(D-009). 두 어댑터의 idle 은 0347·0348 이 시험했다 |
| 보류 판정 뒤 자동 응답이 시작되는 경합 | 채널 격리 안전망(D-010) |
| 기존 시험 이주(8개)가 단언을 바꿀 위험 | D-011 — 단언의 뜻은 그대로, 흉내 채널만 상태를 낸다. 검증자가 표 R 과 diff 를 대조한다 |

- 되돌리기 어려운 결정: 없음. 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/agent/features/sessions/acp-session-state.ts`(신규) · `session-runtime.ts` · `app/src/agent/features/chat/post-turn.ts` · `app/src/agent/app/chat-turn/post-turn.ts` · `app/scripts/ui-thread-rules.mjs`
- 시험: 보호 4 · UT 2(신규 1 · 기존 1) · 표 R 3파일
- 문서: `docs/decisions/018-acp-session-processor.md`(신규) · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md`

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC 실측 — 시제품 트리 전체 게이트)

| 작업 | pair 시험 | 핵심 자리 × 변이 × oracle | 합(실측) | 예산 |
|---|---|---|---|---|
| T1 — 추적기 · 런타임 | VP-05 2.4s · VP-04 2.8s · VP-07 4.2s · VP-03 4.5s | C1 4 × 2.5s · C2 25 × 4.1s · M1·M2 2 × 3.5s · oracle 기준 6.8s | **141s** | 400s |
| T2 — 첫 입력 보류 · 문서 | VP-06 2.4s · VP-08 7.1s · VP-01 4.1s · VP-02 3.4s | C3 4 × 2.2s · C4 3 × 3.2s · oracle 기준 7.3s | **43s** | 200s |
| 전체 | | 변이 38 | **187s** | **600s** |

- 측정: `gate.mjs 0350 --label design-probe`(시제품 트리 · 결과 파일은 지움) — 생존 변이 0. 찾은 것은 VP-07·VP-08 의 표 R 8개(이주 전)뿐이다. 첫 측정에서 생존 12개(C2 11 · C4 1)를 ST-01·AT-01 의 칸으로 닫았다(§7 보호 시험 수에 반영).
- 이 PC 의 시험 풀 분류 캐시(0349)가 켜진 상태다. VP-07·VP-08 은 이주 뒤에도 같은 크기다.

### gate.json 요지

| 핵심 자리 | 파일:줄 | oracle |
|---|---|---|
| C1 | `src/agent/features/sessions/acp-session-state.ts:1-44` | UT-01 |
| C2 | `src/agent/features/sessions/session-runtime.ts:130-1040`(바뀐 줄) | ST-01 · IT-01 사본(bail · testTimeout 3000) |
| C3 | `src/agent/features/chat/post-turn.ts:1-70`(바뀐 줄) | UT-02 |
| C4 | `src/agent/app/chat-turn/post-turn.ts:1-285`(바뀐 줄) | AT-01 사본(bail · testTimeout 5000) |

| 등록 변이 | 무엇을 맞바꾸나 |
|---|---|
| M1 | 응답 중을 running 하나로 좁힌다(requires_action 빠짐) |
| M2 | 현재 채널 갱신 ↔ 내려간 채널 갱신의 길 |

### 그 밖의 gate

- `app/AGENTS.md` — 비-DB 시험은 `node node_modules/vitest/vitest.mjs run`. 구현 마지막: 전체 게이트 + `npm run lint` · `npm run typecheck` · `node scripts/check-ui-thread.mjs` · `node scripts/check-test-budgets.mjs` · `node scripts/check-doc-inventory.mjs --check`.
- 사람 실기: 없음.

## READY self-review

- [x] 사용자 결정 D-001·D-002·D-004·D-006 을 잡고, ADR-007 과 충돌한 D-003 을 사용자 확인으로 SUPERSEDED 했다.
- [x] 각 AC 가 동작 기준·보호 시험·경로를 갖는다. NEW·CHANGED 노드마다 같은 레벨 REQUIRED pair, INHERITED 노드에 REGRESSION pair 가 있다.
- [x] 보호 시험 원본 4파일이 `tests/` 에 있고 HEAD 에서 실패한다(AT-01 2/3 · ST-01 8/11 · IT-01 2/2 · AT-02 red). 시제품에서 19/19.
- [x] census 미분류 0 · 핵심 자리마다 원문 인용과 좁은 oracle · 규칙 칸마다 UT 입력.
- [x] 시간 분배 187초 ≤ 600초. `gate.mjs 0350 --dry-run` 은 시제품 트리에서 정상(변이 38)이고, HEAD 에서는 C1 파일이 없어 항 계산에서 멈춘다(0348 V1 과 같다 — 구현 뒤 정상).
- [x] 보드 H4 후보 행을 승격했고, 삽입 확정을 H4b 후보로 남겼다(D-013).

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 게이트 PASS · 구현 완료. 바꾼 파일: `features/sessions/acp-session-state.ts`(신규, 목록 A) · `session-runtime.ts`(목록 B) · `features/chat/post-turn.ts`(`holdsInitialInput`) · `app/chat-turn/post-turn.ts`(목록 C) · `scripts/ui-thread-rules.mjs` · `docs/decisions/018-acp-session-processor.md`(신규) · `docs/INDEX.md` · `docs/decisions/README.md` · `docs/arch/backend/provider-runtime.md`.<br>UT 신규: `acp-session-state.test.ts`(표 U1 8칸) · `post-turn.test.ts`(표 U2 5칸). 보호 시험 원본 4개는 첫 커밋에서 사본 위치에 바이트 그대로 복사했고 게이트 ① 에서 4/4 동일. |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) · PASS · 50 s / 600 s · pair 8/8 · 변이 39 — red 39 · green 0 · 찾은 것 없음. 작업별(`--task`) 실행은 생략하고 전체 게이트를 두 번 돌렸다. 첫 실행은 C4 생존 변이 2개(세션 가드)로 FAIL 이었고 아래 차이 1로 닫았다. |
| 설계 대비 차이 | (1) `holdsInitialInput` 입력에 `sessionId` 를 더했다 — 세션 없는 턴(`dbSessionId` null)은 보류하지 않는다. 이유: 보류가 `coordinator.run` 을 건너뛰면 세션 id 설정(`persistence-sender.ts:231`)과 턴-후 루프 진입(`dbSessionId` 전제)이 함께 빠져 보류 입력이 정체한다. 가드를 C4 선에 두면 AT-01 이 보지 않아 생존 변이가 남아 C3 함수로 옮겼다(UT 칸 5).<br>축별 — 만료: 보류 입력은 pending 큐 수명을 따른다(AC 해당 없음) · 공유: rollback 뒤 flush 는 기존 `returnedInput` 경로와 분리됨(AC10 UT-02) · 재진입: 루프 재진입은 `heldInitial=false` 로 한 번만(AC1) · 다른 무효화: 세션 폐기는 기존 dispose 경로(AC 해당 없음).<br>(2) 표 R 이주: 흉내 채널이 상태를 배치 순서대로 보내도록 `channelLive.state` · 픽스처 `portState` 를 더했다. 단언의 뜻은 그대로다. (3) 표 R 8번(`chat-turn.runtime-tools`)은 수정하지 않았다 — 가드(1) 때문에 단언이 그대로 맞는다. |
| Product/UX 파생 검토 | 새 사용자 대면 문자열 없음(기존 대기 버블 재사용). Part I 상태표 여섯 행 모두 구현 경로가 있다. 실패 경로: 포트 idle 이 끝내 오지 않으면 보류 입력은 대기 버블에 남는다 — 취소·지금 보내기(ADR-007)가 탈출구다. 늦은 상태 갱신은 내려간 채널에서 그림자로만 가므로 화면을 되돌리지 않는다. 범위 밖 미구현 없음. |
| 발견 | 선조치(명백한 누락): 세션 없는 턴 보류 가드(위 차이 1).<br>범위 밖 기록(손대지 않음): 전체 `eslint --no-fix ./src ./scripts` 는 오류 0 · 경고 94 — 모두 HEAD 에 있던 prettier 경고다. `npm run lint` 의 `--fix` 는 무관 파일 42개를 바꾸므로 되돌렸다.<br>환경: `claude-input.cli.integration.test.ts` 8건 red — 루트 권한에서 Claude CLI 가 `--dangerously-skip-permissions` 를 거부한다(본 환경). 측정 전 `npm rebuild better-sqlite3`(Node ABI)로 DB 스위트를 켰다.<br>PLAN_GAP: 없음. |

- 테스트 파일 규칙: 신규·수정 4파일(`acp-session-state.test.ts` · `post-turn.test.ts` · `session-runtime.test.ts` · `post-turn.schedules.test.ts`) — `check-test-budgets.mjs` 통과(실-git 시험 아님 · 시간 상수 없음). 호스트 설정·git·SQLite 를 쓰지 않는다(unit 풀).
- CI: 로컬 대응 — `check-doc-inventory --check` · `check-product-naming` · `check-test-budgets` · `check-ui-thread` · `check-migrations-appendonly` 통과 · `typecheck` 통과 · `node --test scripts/check-ui-thread.test.mjs` 89/89 · `vitest run` 1311 파일 중 1 파일 8건 red(위 환경 항목) · `electron-vite build` · `smoke-hosts` · `smoke-preload` 통과. push 뒤 GitHub Actions 결과는 아직 확인하지 않았다.
- 대상 커밋: `(r1 구현 — 검증자 기입)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | `holdsInitialInput` 세션 없는 턴 가드(목록 C 와 다름) | verify 1 D1 | 불필요 — 루프가 `dbSessionId` 전제 · UT 칸 5 | 닫힘 |
| 2 | 표 R 8행 미수정 | verify 1 D2 | 불필요 — 단언 그대로 통과 | 닫힘 |
| 3 | 배치 없는 포트 idle 의 전이는 다음 배치에서 보인다 | verify 1 D3 | 불필요 — D-009·§17 선언 경계 · 재현 없음 | 닫힘 |

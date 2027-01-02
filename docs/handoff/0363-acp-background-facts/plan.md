# Plan — 0363-acp-background-facts

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 4단계를 다섯으로 나눈 둘째다(0362 D-022). 시리즈 결정 원장은 [0362 plan](../0362-acp-fact-slots/plan.md) §3(D-001~D-036)이고 D-037 부터는 이 plan §3 이 정본이다. 뒤 셋은 plan/DRAFT — [0364](../0364-processor-session-events/plan.md) · [0365](../0365-acp-only-adapter-output/plan.md) · [0366](../0366-acp-sdk-connect/plan.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0363-acp-background-facts` |
| 작성자 | Claude Code |
| 일자 | 2026-12-21 |
| 매핑 | H5 4단계 다섯 분할 중 2 — 백그라운드 사실 · 하네스 원본 기록이 ACP 확장 갱신으로 포트를 건너고, 기록 · 창 페이로드가 세션 이벤트가 된다. 동작 보존(DB 행 · 패널 상태) · Claude 구현(D-011) |
| 상태 | READY — V1 + ΔV1(구현 r1 PLAN_GAP 정정 · §20) |
| V mode | `Baseline V` — 확장 포트 · 처리기 관찰 · 페이로드는 NEW, 백그라운드 생산 쪽 시험과 UT 는 CHANGED, 앞 보호 사본 · 실행 경계는 INHERITED(REGRESSION) |
| 기준 V | `none`(앞 계약 상속 — 0356 · 0359 · 0360 · 0362, 모두 @`e266741`) |
| 이번 V revision | `ΔV1` — AT-01 원본 셋(정규화 · 골든 · 환경 독립 사례). 결정 · AC · 노드 · pair · `gate.json` 변경 없음 |
| 유효 V | `V1 + ΔV1` |
| 기준 커밋 | `e266741`(0362 verify 1 PASS) |
| gate | `gate.json` · 보호 시험 `tests/` 9 + 앞 원본 S-12 3(실행) · 예산 600초(사용자 PC) · 이 PC 시제품 193 s(§19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 어댑터가 해석한 백그라운드 사실(작업 · 실시간 목록 · 도구 호출 · 연결)과 하네스 원본 메시지 기록은 옛 묶음 칸 `ProviderMessageBatch.providerEvents` 로만 처리기에 닿는다(`types.ts:28` · `session-runtime.ts:1119-1132`). ACP 로는 건너지 않아 0365 가 묶음을 지울 수 없고, 기록 · 창 페이로드는 옛 이름(`BackgroundEvent` · `ProviderMessageEvent`) 그대로 세션 이벤트 계약(ADR-027)과 갈라져 있다.
- 완료 후 달라지는 것: 두 어댑터가 사실 · 원본 기록을 ACP 확장 갱신 둘로 처리기 client 에 내고, 처리기는 받은 차례로 관찰자(`onProviderEvent`)에 넘긴다. 기록 요청 `provider.event` 와 창 통지 `oo:chat:backgroundEvent` 의 페이로드는 사실 세션 이벤트(§3-1)이고, 옛 묶음 칸과 옛 이름 둘은 없다.
- 성공 한 문장: 같은 하네스 입력에서 DB 백그라운드 행과 패널 상태가 기준 트리 골든과 같고, 사실 · 원본 기록은 ACP 확장으로만 포트를 건넌다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 기본 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 라이브 세션 2026-12-16 |
| 요청 | `/handoff-plan 363` — 0363 을 READY 로 올린다 | 라이브 세션 2026-12-21 |
| 사용자 결정 | 다섯으로 나누고, 뒤 handoff 는 앞 handoff PASS 뒤 실제 트리에서 READY 로 올린다 | 0362 D-022 · D-023(2026-12-21) |
| 앞 결정 | 백그라운드 페이로드를 세션 이벤트로 · 사실은 `oo.backgroundFact` · 포트는 확장 갱신 | 0362 D-007 · D-019 |
| 추론 의도 | 진입점 하나(백그라운드 사실의 포트 · 페이로드)만 바꾸고, 턴 내용 소비자 전환은 0364 에 남긴다(추론) | 0362 D-022 · D-036 |

## 3. Decision Ledger

> 0362 §3 의 D-001~D-036 을 잇는다. 이어받는 결정은 첫 표에 이 handoff 의 몫만 적는다 — 원문 정본은 0362 §3 이고 0362 는 PASS 라 고치지 않는다. 이번 결정(D-037~D-045)은 둘째 표가 정본이다.

### 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-007 | 창 · 기록 페이로드를 세션 이벤트로(작업 · 호출 · 제어 → `session.task`, 목록 · 연결 → `session.state`). 원본 메시지는 `_com.orcinus-orca/provider_message` 로 처리기가 받아 저장 기록으로만 보낸다. DB 행은 같다 |
| D-019 | 사실은 세션 이벤트의 `oo.backgroundFact` 에 기록 행 모양 그대로 산다 — 타입 `BackgroundFact`, 포트는 `_com.orcinus-orca/background_fact` |
| D-009 | 백그라운드 둘(`BackgroundEvent` · `ProviderMessageEvent`)과 퇴역 대응표의 그 여섯 칸만 지운다 — 나머지 옛 이름은 0365 |
| D-015 | 처리기가 받던 백그라운드 사실 · 원본 기록도 ACP(확장)로 포트를 건넌다 |
| D-008 · D-011 · D-018 · D-020 · D-035 | 동작 보존 · Claude 구현 · 끝 상태 규범(차례 · 배선은 구현자) · S-12 기준 · 현재 상태 문서는 같은 구현에서 |
| D-022 · D-023 · D-024 | 분할 둘째 · 앞 PASS 트리에서 READY · 옛 0362 브랜치는 참조뿐 |

### 이번 결정

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-037 | 확장 갱신 이름 · 몸통 — 사실 `_com.orcinus-orca/background_fact`(몸통 `fact`) · 원본 기록 `_com.orcinus-orca/provider_message`(몸통 `record`). 알림 `sessionId` 는 값의 `sessionId` 다. 값 타입은 `BackgroundFact` · `ProviderMessageRecord`(기록 행 모양 그대로) | ADR-015 결정 6 이름 규칙 · ADR-019 확장 · 공개 계약 이름이라 지금 고정 | 설계 턴 | ACTIVE | D-019 보탬(몸통 · 원본 이름) |
| D-038 | 차례 — 하네스 메시지 하나의 값(원본 기록 → 그 메시지에서 해석한 사실)은 받은 차례로, 그 메시지의 묶음보다 먼저 낸다. 다음 제출 중 미룬 OpenCode 묶음의 사실은 그 묶음과 함께 미뤄져 입력 묶음 뒤에 나간다. ACP 갱신에 대한 상대 위치는 규범이 아니다 | 기준은 묶음의 이벤트보다 사실을 먼저 넘겼다(`session-runtime.ts:949` · `1058`) · D-008 · D-018 | 설계 턴 | ACTIVE | — |
| D-039 | 두 확장 알림은 수명 기계를 거치지 않는다 — 묶기 전 보류 · 닫은 뒤 버림이 없고, client 가 던져도 다음 값으로 이어진다 | 값이 제 세션을 갖는다 · 기준 묶음 칸도 수명 기계 밖이었다 | 설계 턴 | ACTIVE | — |
| D-040 | 처리기 관찰 — 현재 채널의 알림 값만 받은 차례로 관찰자에 넘긴다. 비재생 값이 원천(세대 · 차례)과 세션을 옮기고, 세션 id 가 빈 값은 세션을 옮기지 않는다. 내린 채널의 알림은 그림자 client 로만 간다. 처리기 자신의 연결 사실(재동기화 · 종료)은 관찰자에 바로 넘긴다 | 기준 원천 규칙(`session-runtime.ts:1121-1124`) · 채널 종료 사실의 세대 · 차례 | 설계 턴 | ACTIVE | — |
| D-041 | 관찰 실패 — 관찰자가 던지면 pump 가 돌 때는 원문 없는 `'Provider event observation failed'` 로 채널을 끝내고, 턴-스코프 소비는 다음 묶음에서 그 오류를 던지며 그 묶음을 내지 않는다 | 기준은 묶음 처리 중 같은 오류를 던졌다(`session-runtime.ts:1130`) · 확장 콜백은 pump 밖이다 | 설계 턴 | ACTIVE | — |
| D-042 | 복구 라우팅 — 네이티브 id ≠ 세션 id 면 알림 세션과 값의 세션을 함께 Orcinus orca 세션 id 로 바꾼다. Claude 는 루트 네이티브 id 의 값만, OpenCode 복구 감싸개는 값 세션 = 알림 세션일 때만 값도 바꾼다. 다른 세션은 그대로다 | 기준 `routeNativeSession` 이 묶음 사실의 세션을 바꿨다(`recovery.ts:15-18`) · 0348 목록 C | 설계 턴 | ACTIVE | — |
| D-043 | 페이로드 — 기록 요청 `provider.event` = 사실 세션 이벤트 \| 원본 기록 그대로. 수신기는 그 기록 값을 쓰고 값이 없으면 던진다(`'provider.event 에 기록할 값이 없다'`). 송신기 실패 처리는 그대로다. 창 통지 = 사실 세션 이벤트이고 사실 없는 통지는 창이 무시한다 | D-007 · ADR-027 결정 1 · 기준 송신기(`persistence-sender.ts:793-797`) | 설계 턴 | ACTIVE | — |
| D-044 | 이름 유지 — 채널 `oo:chat:backgroundEvent` · 요청 종류 `provider.event` · `broadcastBackgroundEvent` · `ingestBackgroundEvent` · `onBackgroundEvent` · `BackgroundEventSource` · `applyBackgroundEvent` · `backgroundEventKey` · DB 열 · 질의 | 채널 · 요청 종류 · DB 는 공개 계약이고 페이로드만 바뀐다(D-007) · D-009 가 지우는 이름은 타입 둘뿐 | 설계 턴 | ACTIVE | — |
| D-045 | 공유 표본 — `contract-persistence` 의 background 시나리오 페이로드만 사실 세션 이벤트로 바꾼다. `contract-background-events`(사실 값 표본)는 그대로다 — import 가 없고(`events: unknown[]`) 값은 사실 모양 그대로다 | 표본은 생산 · 소비 양쪽 계약이다(`app/src/AGENTS.md` 시험 경계) | 설계 턴 | ACTIVE | — |

### 3-1. 끝 상태 타입 — IT-04 가 컴파일러로 본다

| 칸 | 끝 상태 | 정본 파일 |
|---|---|---|
| 확장 갱신 | `OoAcpExtensionUpdate` 에 `Meta & { sessionUpdate: '_com.orcinus-orca/background_fact'; fact: BackgroundFact }` · `Meta & { sessionUpdate: '_com.orcinus-orca/provider_message'; record: ProviderMessageRecord }` — 이름 상수 `OO_BACKGROUND_FACT_UPDATE` · `OO_PROVIDER_MESSAGE_UPDATE` | `agent/adapters/common/acp-extensions.ts` |
| 사실 | `BackgroundFact = { sessionId; source: BackgroundEventSource } & (task \| snapshot \| call \| connection \| control)` — 다섯 종류의 필드는 기준 `BackgroundEvent` 와 같다(기록 행 모양) | `shared/background-task.ts` |
| 원본 기록 | `ProviderMessageRecord = { sessionId; source } & { type: 'provider.message'; raw: unknown; interpretationErrors?: string[] }` | `shared/background-task.ts` |
| 묶음 | `keyof ProviderMessageBatch = 'sequence' \| 'events'` | `node/adapters/common/types.ts` |
| 세션 이벤트 칸 | `session.task` 의 `backgroundFact?` 는 task · call · control, `session.state` 의 `backgroundFact?` 는 snapshot · connection 으로 좁힌다. 나머지 칸은 그대로다 | `shared/session-events.ts` |
| 옛 이름 | `BackgroundEvent` · `ProviderMessageEvent` 를 내보내지 않는다(TS2305 · TS2724) | `shared/background-task.ts` |

### 갱신 메모

- 이번 턴 새 결정: D-037~D-045(설계 턴). 변경 · 대체: 없음 — D-019 는 D-037 이 이름을 보탠다.
- 이번 턴에 언급되지 않았지만 유지: 0362 §3 의 ACTIVE 결정 전부(이 handoff 의 몫은 첫 표).
- ΔV1(r1 PLAN_GAP, §20): 결정 변경 없음 — AT-01 정규화가 문자열 안의 환경 값도 지운다 · 골든 다시 뜸(한 줄) · 환경 독립 사례 하나.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-008 · D-043 · D-045 ↔ AC1, D-009 · D-035 · D-044 ↔ AC2, D-039~D-041 ↔ AC3, D-037 ↔ AC4, D-038 ↔ AC5 · AC6, D-042 ↔ AC5 · AC7, D-043 ↔ AC8. 분할 운영(D-022~D-024)은 이 plan 의 AC 가 없다.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 원인을 겨냥하는가 | 타당 — ACP 로 못 건너는 마지막 어댑터 사실이 백그라운드 둘이다. 이것이 남으면 0365 가 묶음을 지울 수 없다 | `types.ts:28` · 0362 §10-A 선언 경계 |
| 이미 기존 코드가 충족하는가 | 일부 — 0356 이 같은 사실에서 목록 · 터미널 · 하위 세션 ACP 갱신을 이미 낸다. 기록 행 값(원천 · 원본 · 패치)은 싣지 않는다 | `claude/adapter.ts:1246` · `channel.ts:824` |
| 더 작은 해법이 있는가 | 없음 — 묶음 칸을 남기면 D-015 와 0365 의 선행이 깨진다. 창 · 기록 채널 이름은 그대로 두고 페이로드만 바꾼다(D-044) | 0362 D-007 · D-036 |
| 선행 자료를 코드와 대조했는가 | 정정 — DRAFT §3 은 어댑터가 낸 사실을 task · snapshot · call 로 적었다. Claude 는 연결 사실(connected · disconnected)도 내 포트를 건넌다. 제어 · 처리기 연결 사실만 건너지 않는다 | `claude/background.ts:128` · `138` · `background-controller.ts:123` |
| ACTIVE 결정과 충돌하는가 | 없음 | §3 갱신 메모 |

- 사용자에게 올릴 결정: 없음 — 이름 · 페이로드는 0362 D-007 · D-019 가 정했고, 나머지는 그 끝 상태를 지키는 설계 선택이다.
- 코드 조사로 닫은 사실: 원본 기록의 생산자는 Claude 뿐이다(`claude/background.ts:59`) — OpenCode 는 원본을 내지 않는다(IT-02 머리말).

## 5. 동작 / 사용자 흐름

비UI 작업이다. 관측자는 처리기 client(ACP 알림), 관찰자(`onProviderEvent` — 백그라운드 제어기), 그 뒤의 DB 백그라운드 행 · 창 패널이다.

```text
하네스 메시지
  → 어댑터: 원본 기록 · 사실 해석 → ACP 확장 알림(받은 차례, 그 메시지 묶음보다 먼저) → 묶음(sequence · events)
  → 처리기 client: 현재 채널이면 관찰자에, 내린 채널이면 그림자로만
  → 제어기: 기록 요청(provider.event = 사실 세션 이벤트 | 원본 기록) → 커밋 뒤 사실만 창 통지(사실 세션 이벤트)
  → DB 행 · 패널 상태: 기준 트리와 같다
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 관측 결과 |
|---|---|---|
| Claude 메시지(해석한 사실 있음) | 원본 기록 알림 → 사실 알림 → 그 메시지 묶음 | 관찰자가 원본 · 사실을 받은 차례로 받는다 |
| Claude 재생 · 지난 응답 result | 원본 기록 알림 → 빈 묶음 | 재생 표지 행이 그대로 쌓인다 |
| OpenCode 해석 결과(이벤트 없이 사실만인 갱신 포함) | 묶음을 넘기기 직전 그 사실 알림 | 실행 중 bash 출력 갱신도 진행 사실로 닿는다 |
| OpenCode 다음 제출의 응답 전에 받은 사실 | 그 묶음과 함께 미룬다 | 입력 묶음 뒤 · 그 묶음보다 먼저 닿는다 |
| 복구(네이티브 id ≠ 세션 id) | 알림 · 값의 세션을 Orcinus orca 세션으로 | 기록 행 세션 = Orcinus orca 세션 |
| 채널 내림 | 마지막 비재생 수신의 세대 · 차례 + 1 · 세션으로 종료 사실 | 연결 종료 행 · 창의 네이티브 자원 은퇴 |
| 내린 채널의 늦은 알림 | 그림자 client 로만 | 관찰 · 기록 없음 |
| 관찰자가 던짐 | 채널을 원문 없는 오류로 끝낸다 | `'Provider event observation failed'` |
| 기록 요청에 기록할 값이 없음 | 수신기가 던진다 | 행 없음 · 송신기는 무시(커밋 콜백 없음) |
| 사실 없는 창 통지 | 무시 | 패널 · 네이티브 자원 그대로 |

### 파생 UX / 엣지케이스

- loading / empty / error: 패널 화면은 그대로다 — 같은 사실을 같은 규칙(`applyBackgroundEvent`)으로 접는다.
- cancel / retry / close / restart: 채널을 내리면 종료 사실이 나간다(ST-01). 닫힌 OpenCode 채널이 낸 묶음은 사실과 함께 버린다(`publish` 첫 줄 — 기준과 같음).
- concurrency / multi-session: 하위 세션 사실은 그 세션 id 로 간다 — 복구 라우팅은 루트 네이티브 id 만 바꾼다(IT-01 · IT-03).
- keyboard / a11y / theme · 외부환경: 해당 없음.

## 6. 범위 / 비범위

- **범위**: 확장 이름 · 타입(§3-1) · 새 헬퍼 `acp-background-facts.ts` · 두 어댑터 배선(Claude · OpenCode 채널 · 복구 감싸개) · 복구 라우팅 · 처리기 관찰 · 변환 `shared/background-fact-event.ts` · 송신기 · 수신기 · 창 다섯 파일 · 퇴역 대응표 여섯 칸 · `ui-thread-rules.mjs` 시험 등록 · 현재 상태 문서 셋(D-035) · 비보호 시험 · 표본 · 앞 원본 S-12 넷.
- **비범위**: 턴 내용 · 실패 · 세션 확정의 소비자 전환 · 짝 장치(0364) · `eventBatches` · `NormalizedEvent` · 흉내 어댑터(0365) · SDK 연결 · ADR-030(0366) · 0356 ACP 백그라운드 갱신(그대로) · OpenCode 복구 감싸개의 권한 · 질문 요청(새 handoff 후보).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 확장 이름 둘 · 몸통 | **예 — 공개 계약 이름** | 지금 고정(D-037, IT-04 · IT-01) |
| OpenCode 복구 감싸개에 `requestPermission` · `createElicitation` 이 없다 | 아니오 — 이 handoff 계약과 독립인 기존 결함 | INDEX `## 새 handoff 후보` |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 0359 조립에 백그라운드 경로(셸 작업 하나가 뜨고 끝나는 턴 + 해석 못 한 메시지) When 턴을 돈다 Then 기록 요청 페이로드는 사실 세션 이벤트(ACP 값 없음) 또는 원본 기록이고, 창 통지는 사실 세션 이벤트뿐이며 기록된 사실 행과 같은 차례 · 값이다. DB 행 · 행 키 · 복원 읽기 · 패널 상태가 기준 트리 골든과 같다 | `tests/background-facts.test.ts` · `.testfixture.ts` · `.golden.json` → `app/scripts/e2e/` 같은 이름 | SDK 흉내 → Claude 어댑터 → 처리기 → 제어기 → 송신기 → 수신기 · 기록기 · 질의 / 발행기 → 패널 store |
| R-02 | AT-02 / AC2 | Given 구현 트리 When 프로덕션 소스(`app/src`, 시험 · 표본 제외)와 현재 상태 문서(`docs/arch/` · IPC 계약 · 용어집)를 단어 경계로 센다 Then `BackgroundEvent` · `ProviderMessageEvent` · `providerEvents` 가 0 이고, 백그라운드 문서는 두 확장 갱신을, IPC 계약 행은 `backgroundFact` 를 실은 세션 이벤트를 말한다 | `tests/background-facts-retired.test.ts` → `app/scripts/policy/background-facts-retired.test.ts` | 정적 — 소스 · 문서 |
| SD-01 | ST-01 / AC3 | Given 처리기(흉내 채널 · 흉내 client) When 현재 채널이 사실 · 원본 알림을 턴 중과 쉬는 동안 낸다 · 채널이 내려간다 · 내린 채널이 늦게 낸다 · 관찰자가 던진다 Then 값은 받은 차례로 관찰자에 가고, 종료 사실은 마지막 비재생 수신(원본 포함)의 세대 · 차례 + 1 · 세션(uuid `host:retire:<세대>`)이며, 늦은 알림은 그림자로만 가고, 던짐은 원문 없이 채널을 내린다 | `tests/session-runtime.background-facts.test.ts` → `app/src/agent/features/sessions/session-runtime.background-facts.test.ts` | `SessionRuntime` → 처리기 client `extension` → `onProviderEvent` |
| AR-01 | IT-04 / AC4 | Given 확장 · 묶음 · 세션 이벤트 · 사실 타입 네 파일 When 가상 표본과 함께 컴파일한다 Then §3-1 표와 깊은 타입 동등이고 네 파일의 진단이 0 이며, 옛 두 이름은 내보내지 않는다 | `tests/background-facts-types.test.ts` → `app/scripts/policy/background-facts-types.test.ts` | 타입 — §3-1 정본 파일 |
| AR-02 | IT-01 / AC5 | Given Claude SDK 흉내(셸 작업 · 해석 못 한 메시지 · 재생 · 지난 응답) When 메시지가 온다 Then 메시지마다 원본 기록 알림 하나가 먼저, 그 메시지의 사실 알림이 뒤에 받은 차례로, 그 메시지의 묶음보다 앞에 온다. 알림 세션 = 값의 세션이고 복구면 둘 다 Orcinus orca 세션이며, 묶음에 옛 칸이 없다 | `tests/claude-adapter.background-facts.test.ts` → `app/src/agent/adapters/claude/adapter.background-facts.test.ts` | `ClaudeAdapter.sendMessage` → `sendProviderValues` → `req.acpClient.extension` |
| AR-03 | IT-02 / AC6 | Given OpenCode 서버 흉내(하위 세션 작업 하나 + 같은 bash 의 출력 갱신 둘) When 채널이 해석한다 Then 사실 다섯(작업 시작 · 호출 반환 · bash 진행 둘 · 작업 끝 알림)이 받은 차례로 그 묶음보다 먼저 오고, 둘째 bash 갱신(사실만)도 온다. 다음 제출의 응답 전에 받은 사실은 입력 묶음 뒤 · 그 묶음보다 먼저 온다 | `tests/opencode-channel.background-facts.test.ts` → `app/src/agent/adapters/opencode/v1/channel.background-facts.test.ts` | `openCodeChannel` → `publish` 큐 → `batches()` → `sendProviderValues` |
| AR-04 | IT-03 / AC7 | Given 보존 뒤 복구(네이티브 id ≠ 세션 id) When 채널이 네이티브 id 로 사실 알림을 낸다 Then 알림 세션과 사실 세션이 함께 Orcinus orca 세션 id 로 바뀌고, 다른 세션의 알림은 그대로 넘어간다 | `tests/opencode-adapter.background-facts.test.ts` → `app/src/agent/adapters/opencode/v1/adapter.background-facts.test.ts` | `OpenCodeAdapter` 복구 감싸개 `extension` → 처리기 client |
| AR-05 | VP-09 / AC8 | Given 바뀐 페이로드 When 기존 백그라운드 생산 쪽 시험(기록 · 송신기 · 제어기 · 턴 조립의 백그라운드 경로)을 돈다 Then 모두 green 이다 | 기존 시험(비보호) — `gate.json` VP-09 | 제어기 → 송신기 · 발행기 |
| AR-06 | VP-13 / AC9 | 앞 handoff 보호 사본 89(0340~0362 — S-12 정정본 포함)가 green 이다 | 앞 원본(`gate.json` VP-13) | 포트 · 수명 기계 · 처리기 · 골든 |
| AR-07 | VP-14 / AC10 | 실행 경계 · 배치 · 시험 경계 검사기 시험(`node --test` 여섯)이 green 이다 — 새 모듈 · 새 시험 자리가 규칙 안이다 | 기존 시험(비보호) — `gate.json` VP-14 | `check-ui-thread` · `ui-thread-rules.mjs` |

### AC 검증 주의사항

- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 사본 위치에 복사 → 기준 생산 코드(@`e266741`)에서 실행 → AT-01 1/2(나머지 하나는 골든 파일 형태 사례) · AT-02 3/3 · ST-01 3/3 · IT-01 2/2 · IT-02 2/2(시간 초과) · IT-03 1/1 · IT-04 2/2 → 새 사본 삭제.
- S-12 사본 넷은 원본과 같은 내용으로 설계 커밋에 들어간다(§19-S). 0345 · 0360 사본은 구현 전까지 vitest red 이고(typecheck · `check-ui-thread` 는 기준 트리에서도 통과), 다음 차례는 같은 브랜치의 0363 구현이다.
- 사람 실기 항목: 없음. CLI 통합(0351 S-12)은 번들 CLI 와 로컬 가짜 모델 서버로 돈다 — 하위 에이전트 사례는 이 컨테이너에서 기준 트리도 시간 초과라 CI · 사용자 PC 가 판정한다(§8 검산).

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 handoff 의 V 는 처음이다. 앞 handoff 의 노드를 바꾸는 곳(백그라운드 생산 쪽 시험 · UT)은 CHANGED 로 적고 기준선을 단다.
- 기준 V 상속 근거: 0356 ACP 백그라운드 갱신 · 0359 · 0360 골든 · 0362 사실 자리, 모두 @`e266741`.
- `SUPERSEDED`로 분해한 pair: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | 기록 행 · 패널 보존 + 페이로드 세션 이벤트(D-008 · D-043) | NEW | — |
| R-02 | R | 옛 이름 퇴역 · 현재 상태 문서(D-009 · D-035) | NEW | — |
| SD-01 | SD | 처리기 관찰 수명(§10 C11 · C12) | NEW | — |
| AR-01 | AR | 끝 상태 타입(§3-1 · §10-A) | NEW | — |
| AR-02 | AR | Claude 확장 배선(§10 C1 · C2 · C4 · C5) | NEW | — |
| AR-03 | AR | OpenCode 채널 확장 배선(§10 C7~C10) | NEW | — |
| AR-04 | AR | 복구 라우팅(§10 C3 · C6) | NEW | — |
| AR-05 | AR | 기록 · 창 페이로드 생산 쪽(§10 C13~C16) | CHANGED | VP-09 시험 17 파일 @`e266741` |
| AR-06 | AR | 앞 handoff 보호 계약 전체(포트 · 수명 기계 · 처리기 · 골든) | INHERITED | 0340~0362 @`e266741` |
| AR-07 | AR | 실행 경계 · 배치 · 시험 경계 | INHERITED | `scripts/execution-*.test.mjs` · `test-boundary*.test.mjs` @`e266741` |
| MD-01 | MD | 헬퍼 · 어댑터 규칙(§10 C2 · C3 · C9) | CHANGED | VP-05 시험 @`e266741`(헬퍼 UT 는 새) |
| MD-02 | MD | 처리기 규칙(§10 C12) | CHANGED | `session-runtime.test.ts` · `.insertion.test.ts` @`e266741` |
| MD-03 | MD | 변환 · 수신기 규칙(§10 C13 · C16) | CHANGED | `background-task.test.ts` @`e266741`(변환 · 수신기 UT 는 새) |
| MD-04 | MD | 창 접기 · 네이티브 자원 규칙(§10 C17 · C18) | CHANGED | VP-10 시험 6 파일 @`e266741` |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | AR-01 ↔ IT-04 | REQUIRED | 타입 네 파일 → 컴파일 | `tests/background-facts-types.test.ts` | C1 · M11 | T1 |
| VP-02 | AR-02 ↔ IT-01 | REQUIRED | SDK 메시지 → 해석 → 확장 알림 → 묶음 | `tests/claude-adapter.background-facts.test.ts` | C1 · C2 · C4 · C5 · M1~M3 | T1 |
| VP-03 | AR-03 ↔ IT-02 | REQUIRED | SSE 이벤트 → `activity` → 큐 → 확장 알림 → 묶음 | `tests/opencode-channel.background-facts.test.ts` | C7~C10 · M4 · M5 | T1 |
| VP-04 | AR-04 ↔ IT-03 | REQUIRED | 채널 알림 → 복구 감싸개 → 처리기 client | `tests/opencode-adapter.background-facts.test.ts` | C3 · C6 · M6 | T1 |
| VP-05 | MD-01 ↔ UT | REQUIRED | 헬퍼 · 어댑터 규칙 칸 | 구현자 — `acp-background-facts.test.ts`(새) + 어댑터 · 대응 시험 10 | C2 · C3 · C9 | T1 |
| VP-06 | SD-01 ↔ ST-01 | REQUIRED | 확장 콜백 → 관찰 → 원천 → 종료 사실 | `tests/session-runtime.background-facts.test.ts` | C11 · C12 · M9 | T2 |
| VP-07 | MD-02 ↔ UT | REQUIRED | 처리기 규칙 칸 | 구현자 — `session-runtime.test.ts` · `.insertion.test.ts` | C12 · M10 | T2 |
| VP-08 | MD-03 ↔ UT | REQUIRED | 변환 · 수신기 규칙 칸 | 구현자 — `background-fact-event.test.ts`(새) · `persistence-receiver.provider-event.test.ts`(새) · `background-task.test.ts` | C13 · C16 | T2 |
| VP-09 | AR-05 ↔ IT | REQUIRED | 제어기 → 송신기 · 발행기 | 기존 시험(비보호) 17 | C14 · C15 · M7 · M8 | T2 |
| VP-10 | MD-04 ↔ UT | REQUIRED | 창 통지 → 패널 · 네이티브 자원 | 구현자 — 창 시험 6 | C17 · C18 | T2 |
| VP-11 | R-01 ↔ AT-01 | REQUIRED | 하네스 → 기록 행 · 패널 | `tests/background-facts.test.ts` · `.testfixture.ts` · `.golden.json` | C13~C16 | T2 |
| VP-12 | R-02 ↔ AT-02 | REQUIRED | 소스 · 문서 스윕 | `tests/background-facts-retired.test.ts` | — | T2 |
| VP-13 | AR-06 ↔ IT | REGRESSION | 앞 보호 경로 전체 | 0340~0362 원본 사본 89 | — | T2 |
| VP-14 | AR-07 ↔ IT | REGRESSION | 진입점 import 그래프 · 시험 자리 | `node --test` 여섯(`gate.json` VP-14) | — | T2 |

`NOT_REQUIRED` 없음. pair 의 시험 · 핵심 자리 · 작업은 `gate.json` 과 같다(§19).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거(@`e266741`) |
|---|---|
| 묶음의 옛 칸 `providerEvents?: (BackgroundEvent \| ProviderMessageEvent)[]` | `node/adapters/common/types.ts:28` |
| 처리기는 묶음마다 그 칸을 관찰자에 넘기고(비재생이면 원천 · 세션을 옮김), 관찰자가 던지면 원문 없는 오류를 던진다 | `session-runtime.ts:1119-1132` · 호출 `949`(턴-스코프) · `1058`(pump) |
| Claude 는 재생 · 지난 응답 result 를 빈 묶음 + 그 칸으로, 본 메시지를 그 묶음 + 그 칸으로 낸다 | `claude/adapter.ts:1140` · `1250` |
| Claude 생산자 — 원본 기록 · 연결 사실(connected · disconnected) | `claude/background.ts:59` · `128` · `138` |
| OpenCode 는 사실을 묶음 큐의 그 칸에 싣고, 제출 중 미룬 묶음도 그 칸과 함께 미룬다 | `opencode/v1/channel.ts:257` · `263` · `600` · `841` · `844-845` |
| OpenCode 생산자 — task · call | `opencode/v1/activity.ts:132` · `193` · `239` |
| 0356 ACP 백그라운드 갱신(목록 · 터미널 · 하위 세션)은 같은 사실에서 수명 기계로 따로 나간다 | `claude/adapter.ts:1246` · `channel.ts:824` |
| 복구 라우팅이 묶음 칸 사실의 세션을 바꾼다 | `node/adapters/common/recovery.ts:15-18` |
| OpenCode 복구 감싸개는 `update` 만 감싼다 — `extension` · `requestPermission` · `createElicitation` 없음 | `opencode/v1/adapter.ts:331-341` |
| 감싼 client 에 `requestPermission` 이 없으면 사용자 응답 요청기가 없고 OpenCode 승인은 거부로 끝난다 | `common/acp-requests.ts:369` · `opencode/v1/approval.ts:47` |
| 제어 사실은 제어기만 만든다 · 원본 기록은 커밋 뒤 창에 보내지 않는다 | `features/chat/background-controller.ts:123` · `80-81` |
| 창 통지는 사실 그대로 발행기 `route: 'background'` 로 간다 | `app/chat-turn/background.ts:16` |
| 기록 요청은 값 그대로 보내고 실패는 무시한다(커밋 콜백 없음) | `agent-host/persistence-sender.ts:793-797` |
| 수신기는 페이로드를 그대로 기록기에 넘긴다 | `data-host/persistence-receiver.ts:160-165` |
| 퇴역 대응표의 백그라운드 여섯 칸 | `shared/ipc.ts:870-875` |
| 현재 상태 문서의 옛 이름 | `docs/IPC_CONTRACT.md:63` · `docs/arch/backend/background-tasks.md:7` · `:9` · `docs/arch/backend/adapters.md:41` |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 프로덕션 옛 이름 | `git grep -nE "\b(BackgroundEvent\|ProviderMessageEvent\|providerEvents)\b" e266741 -- app/src ':!*.test.*' ':!*.testfixture.*' ':!*.testHarness.*'` | 77줄 · 24 파일 | 시제품 0(AT-02 첫 사례) |
| 옛 이름을 쓰는 시험 · 표본 · 스크립트 | 같은 술어 · `app/src` 시험 · 표본 · `app/scripts` | 43 파일 | 비보호 41(시제품이 바꾼 48 에 모두 듦) + S-12 사본 2(0345 · 0346) |
| §10 자리 검색 | §10 census 두 벌 | 89 | A 43(목록 24 · 제외 9) · B 46(목록 36 · 제외 3) · 미분류 0 |
| 앞 handoff 보호 사본 | 0340~0362 `gate.json protectedTests` 전수 | 122 | vitest 89(VP-13) · CLI 13 · `node --test` 10 · 표본 등 6 · 사본 없음 4(0344 — 0346 이 대체 종료하며 경로를 바꿈) |
| 그중 0363 이 깨는 것 | 시제품에서 앞 사본 실행 + 원본 읽기 | 4 | §19-S — 0345 · 0346 · 0360 · 0351 CLI |

### 수치 / 전칭 표현 검산

- 앞 사본 122 = 89 + 13 + 10 + 6 + 4. `node --test` 10 중 VP-14 밖 넷(markdown 워커 빌드 · 시험 풀 캐시 둘 · 0341 AT)은 0363 과 무관하다 — 0341 AT 는 기준 트리에서도 2/15 red 다(처분표 제목 · 등록 표).
- DRAFT §5 의 0344 두 행과 `session-protocol-docs.test.ts` 는 S-12 가 아니다 — 앞은 사본 없음(0346 대체), 뒤는 시제품 VP-13 에서 green 이다.
- 데이터 호스트 시험 전체(`vitest run src/data`, Node ABI 바이너리): 시제품 184 파일 · 1951 시험 실패 0 — DB 소비자 넷(`persistence-receiver.test.ts` · `writer.background-turn.test.ts` · `writer.background.test.ts` · `background-journal-key.test.ts`) 포함.
- 시제품 전체 `vitest run src scripts`(Node ABI · 413 s): 실패 11 · 통과 14622 — 실패 11 은 모두 기준 트리에서도 같은 사례로 실패한다(차집합 ∅). `claude-input.cli.integration` 8 은 root 실행이라 하네스가 `--dangerously-skip-permissions` 를 거부한다(0362 환경 8 과 같음).
- 나머지 3 은 CLI 통합의 시간 초과(180 s)다 — 0351 하위 에이전트 사례 · 0356 AT-01 · 0357 AT-01. 기준 트리(S-12 사본 포함)에서 셋만 따로 돌려도 같은 셋이 같은 시간에 실패한다(0351 의 나머지 두 사례는 둘 다 green).

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: SD-01 · AR-01~AR-05.
- 현재 책임 소유자: 사실 · 원본 기록은 묶음 칸에 실려 처리기가 묶음을 처리하며 관찰자에 넘긴다. 창 · 기록 페이로드는 그 값 그대로다.
- 현재 흐름: 하네스 → 해석(`claude/background.ts` · `opencode/v1/activity.ts`) → 묶음 `providerEvents` → `routeProviderEvents` → 제어기 → `provider.event`(값) · 커밋 뒤 창 통지(값).
- 현재 오류/취소/정리 경로: 관찰자 던짐은 묶음 처리 중 throw 로 채널을 끝낸다. 복구는 묶음 경로 바꾸기가 값의 세션을 바꾼다.
- 직접 원인: 묶음 칸이 ACP 밖 운반로라 어댑터 출력을 ACP 하나로 만들 수 없다.

```text
하네스 → 해석 ─┬→ 묶음 { events, providerEvents } → 처리기 routeProviderEvents → 제어기 ─┬→ provider.event(값)
              │                                                                      └→ 창 통지(값)
              └→ acpContent.background → 수명 기계 → acpClient   (0356 목록 · 터미널 · 하위 세션)
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: SD-01 · AR-01~AR-05 · MD-01~MD-04.
- 변경 후 책임 소유자: 헬퍼 `acp-background-facts.ts` 가 값 → 확장 알림과 복구 라우팅을, 처리기가 관찰을, `shared/background-fact-event.ts` 가 사실 ↔ 세션 이벤트 변환을 갖는다.
- 변경 후 흐름: 해석 값 → `sendProviderValues` → `acpClient.extension` → 처리기 `observeProviderValue` → 제어기 → `provider.event`(사실 세션 이벤트 \| 원본) · 창 통지(사실 세션 이벤트).
- 변경 후 오류/취소/정리 경로: §5 상태표. 관찰 실패는 `finishPump` 또는 턴-스코프의 다음 묶음 throw(D-041).
- 유지: 0356 ACP 백그라운드 갱신 · 기록 행 · 행 키 · 채널 · 요청 종류(D-044). 신설: 헬퍼 · 변환 모듈 · 확장 두 종류. 제거: 묶음 칸 · 옛 이름 둘 · 퇴역 대응표 여섯 칸.

```text
하네스 → 해석 ─┬→ sendProviderValues → acpClient.extension ─→ 처리기 observeProviderValue → 제어기 ─┬→ provider.event(사실 세션 이벤트 | 원본)
              │   (메시지마다 묶음보다 먼저)                (내린 채널 → 그림자만)                  └→ 창 통지(사실 세션 이벤트)
              ├→ 묶음 { sequence, events }
              └→ acpContent.background → 수명 기계 → acpClient   (그대로)
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 운반 = 묶음 칸 | 운반 = 확장 알림(헬퍼) | D-015 · D-037 | AR-02 · AR-03 / VP-02 · VP-03 |
| data/control flow | 처리기가 묶음 처리 중 관찰 | 처리기가 확장 콜백에서 관찰 | D-038 · D-040 | SD-01 / VP-06 |
| state/contract | `BackgroundEvent` · `ProviderMessageEvent` · 묶음 칸 | `BackgroundFact` · `ProviderMessageRecord` · 확장 두 종류 · `backgroundFact` 좁힘 | D-009 · D-037 | AR-01 / VP-01 |
| error/lifecycle | 관찰 실패 = 묶음 처리 throw | `finishPump` · 턴-스코프 다음 묶음 throw | D-041 | SD-01 / VP-06 · VP-07 |
| 복구 | 묶음 경로 바꾸기가 값 세션도 | 헬퍼 route · `routedExtension` 이 알림 · 값 세션 | D-042 | AR-04 / VP-04 · AR-02 / VP-02 |
| 페이로드 | 값 그대로 | 사실 세션 이벤트 \| 원본 · 수신기 값 없음 throw | D-043 | AR-05 · R-01 / VP-09 · VP-11 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `agent/adapters/common/acp-background-facts.ts`(새) | 값 → 확장 알림 · 복구 라우팅 | 값[] → `client.extension` / 알림 → 알림 | 두 어댑터 |
| `agent/adapters/common/acp-extensions.ts` | 확장 이름 · 갱신 타입 | — | 헬퍼 · 처리기 · 시험 |
| `agent/features/sessions/session-runtime.ts` | 관찰 · 원천 · 종료 사실 | 확장 알림 → `onProviderEvent` | 조립 |
| `shared/background-fact-event.ts`(새) | 사실 ↔ 세션 이벤트 · 기록 페이로드 | 사실 → 세션 이벤트 / 페이로드 → 값 | 송신기 · 수신기 · 턴 조립 · 창 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-01 / VP-01 | 확장 이름 · 몸통 | `acp-extensions.ts` | 헬퍼(쓰기) · 처리기(읽기) | `acp-extensions.ts:25-42` | census A | `C1` — AC4 · D-037 · oracle IT-01 + IT-04 · M11 | IT-04 가 컴파일 시간에 본다(UT 없음) | 처리기가 사실을 못 받거나 원본을 사실로 받는다 |
| AR-02 · AR-03 / VP-02 · VP-03 · MD-01 / VP-05 | 값마다 알림 하나 · 종류 → 이름 · 알림 세션 = 값 세션 | `acp-background-facts.ts` | 두 어댑터 | `acp-background-facts.ts:19-39` | 〃 | `C2` — AC5 · AC6 · D-037 · D-039 · oracle UT + IT-01 · M1 | 원본 → provider_message(몸통 record) / 사실 → background_fact(몸통 fact) / route 가 세션을 바꿈 → 알림 · 값 둘 다, 같음 → 같은 객체 / client 가 던짐 → 다음 값 계속 / client · `extension` 없음 → 던지지 않음 | 기록 행 세션이 갈라지거나 한 값의 실패가 뒤 값을 잃는다 |
| AR-04 / VP-04 · MD-01 / VP-05 | 복구 라우팅 | `acp-background-facts.ts` | OpenCode 복구 감싸개 | `acp-background-facts.ts:45-64` | 〃 | `C3` — AC7 · D-042 · oracle UT + IT-03 · M6 | 사실 · 원본 값 세션 = 알림 세션 → 둘 다 바꿈 + `_meta` 보존 / 값 세션 ≠ 알림 세션 → 알림만 / 다른 확장 → 알림만, 몸통 · `_meta` 그대로 | 복구 뒤 기록 행이 네이티브 id 로 쓰인다 |
| AR-02 / VP-02 | Claude 차례 · 재생 원본 | `claude/adapter.ts` | 어댑터 | `adapter.ts:1141-1142` · `1252-1253` | 〃 | `C4` · `C5` — AC5 · D-038 · D-042 · oracle IT-01 · M2 · M3 | IT-01 두 사례(재생 · 지난 응답 · 복구) | 사실이 묶음 뒤로 가거나 재생 원본이 빠진다 |
| AR-04 / VP-04 | OpenCode 복구 감싸개 | `opencode/v1/adapter.ts` | 어댑터 | `adapter.ts:344-350` | 〃 | `C6` — AC7 · D-042 · oracle IT-03 | IT-03 한 사례(네이티브 id 알림 · 다른 세션 알림) | 복구 뒤 사실 알림이 버려지거나 세션이 안 바뀐다 |
| AR-03 / VP-03 · MD-01 / VP-05 | 큐 · 미룸 · 낼 조건 · 넘기기 직전 | `opencode/v1/channel.ts` | 어댑터 | `channel.ts:258-271` · `599` · `840-843` · `911-913` | 〃 | `C7`~`C10` — AC6 · D-038 · oracle IT-02(C9 는 + `adapter.test.ts`) · M4 · M5 | C9: 이벤트 있음 · 사실만(IT-02 둘째 bash 갱신) · 둘 다 없음 / 제출 중 받은 사실 → 입력 묶음 뒤 | 이벤트 없는 사실이 사라지거나 미룬 사실이 입력 앞으로 간다 |
| SD-01 / VP-06 | 처리기 확장 콜백 | `session-runtime.ts` | 처리기 | `session-runtime.ts:1362-1373` | 〃 | `C11` — AC3 · D-040 · oracle ST-01 · M9 | 채널 신호 aborted → 그림자만 / 사실 → 관찰 / 원본 → 관찰 / 다른 확장 → 관찰 없음(상태만) | 내린 채널 사실이 기록되거나 현재 채널 사실이 빠진다 |
| SD-01 / VP-06 · MD-02 / VP-07 | 관찰 · 원천 · 실패 | `session-runtime.ts` | 처리기 | `session-runtime.ts:1133-1150` | census B | `C12` — AC3 · D-040 · D-041 · oracle ST-01 + UT · M10 | 비재생 → 원천 · 세션 옮김 / 재생 → 그대로 / 세션 id 빈 값 → 세션 그대로 / 스폰 세션 id null + 비재생 값 → 그 값의 세션이 종료 사실 세션 / pump 돎 → 채널 끝 / 안 돎 → 다음 묶음 throw | 종료 사실의 세대 · 차례 · 세션이 틀리거나 관찰 실패가 원문을 흘린다 |
| AR-05 / VP-09 · MD-03 / VP-08 | 사실 → 세션 이벤트 · 기록 페이로드 | `shared/background-fact-event.ts` | 송신기 · 수신기 · 턴 조립 · 창 | `background-fact-event.ts:11-42` | 〃 | `C13` — AC1 · AC8 · D-043 · oracle UT + AT-01 · M7 | 다섯 종류 → 두 세션 이벤트(사실 세션 · ACP 값 없음) / 원본 → 그대로 / 값 읽기: 사실 없음 → undefined | 기록 행 종류가 바뀌거나 창이 엉뚱한 칸을 읽는다 |
| AR-05 / VP-09 | 창 통지 · 기록 요청 페이로드 | `chat-turn/background.ts` · `persistence-sender.ts` | 턴 조립 · 송신기 | `background.ts:17-18` · `persistence-sender.ts:793-799` | 〃 | `C14` · `C15` — AC1 · AC8 · D-043 · oracle AT-01(C15 는 + 송신기 UT) · M8 | AT-01 · 송신기 UT 의 provider.event 사례 | 페이로드가 원시 사실로 나간다 |
| AR-05 / VP-08 | 수신기 | `persistence-receiver.ts` | 데이터 호스트 | `persistence-receiver.ts:164-172` | 〃 | `C16` — AC1 · D-043 · oracle 수신기 UT + AT-01 | 값 있음 → 그 값 기록 / 사실 없는 세션 이벤트 → throw · 기록 없음 | 빈 페이로드가 조용히 사라지거나 엉뚱한 행을 쓴다 |
| MD-04 / VP-10 | 패널 접기 | `backgroundStore.ts` | 창 | `backgroundStore.ts:118-135` | 〃 | `C17` — AC1 · D-043 · oracle 창 UT 둘 | 사실 없음 → 무시 / 잊은 세션 → 무시 / 새 세션 → 빈 상태에서 / 있던 보기 → 선택 · 로딩 보존 | 패널 상태가 기준과 갈라진다 |
| MD-04 / VP-10 | 네이티브 자원 은퇴 · 재연결 | `nativeResourceState.ts` | 창 | `nativeResourceState.ts:235-243` | 〃 | `C18` — AC1 · D-043 · oracle `useNativeResources.test.ts` | terminated → 은퇴(세대) / connected → 재연결 / 다른 연결 상태 · 다른 종류 → 무시 / 사실 없음 → 던지지 않음 / 다른 세션 → 무시 | 채널 종료 뒤 자원 목록이 낡는다 |
| AR-06 / VP-13 · AR-07 / VP-14 | 앞 계약 · 실행 경계 | 앞 원본 · 검사기 | — | 자리 없음(회귀) | — | — | — | 앞 계약 · 배치가 조용히 깨진다 |

**census 두 벌**(저장소 루트, 시제품 트리 — 둘 다 종료 0):

```bash
A=app/src/agent/adapters
S=app/src/agent/features/sessions
R=app/src/renderer/src
# A — 포트(확장 알림 · 옛 묶음 칸): 검색 43줄 · 운반 후보 31 · 목록 24(type 2 포함) · 제외 9 · 미분류 0 · 목록만 0
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n \"\\b(providerEvents|facts|OO_BACKGROUND_FACT_UPDATE|OO_PROVIDER_MESSAGE_UPDATE)\\b|\\bprovider\\.events\\b|extension\\?\\.\\(|\\bextension: \\(\" app/src/agent/adapters app/src/agent/features/sessions app/src/node/adapters -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites $S/session-runtime.ts:1362-1373,$A/claude/adapter.ts:1141-1142,$A/claude/adapter.ts:1252-1253,$A/opencode/v1/adapter.ts:344-350,$A/opencode/v1/channel.ts:258-271,$A/opencode/v1/channel.ts:599,$A/opencode/v1/channel.ts:840-843,$A/opencode/v1/channel.ts:911-913,$A/common/acp-extensions.ts:25-42,$A/common/acp-background-facts.ts:19-39,$A/common/acp-background-facts.ts:45-64 \
  --excluded $A/claude/adapter.ts:1248,$A/opencode/v1/channel.ts:823,$A/opencode/v1/activity.ts:114,$A/opencode/v1/activity.ts:131,$A/opencode/v1/activity.ts:192,$A/opencode/v1/activity.ts:238,$A/common/acp-lifecycle.ts:115,$S/session-runtime.ts:1578,$S/acp-session-state.ts:146
# B — 관찰 · 기록 · 창 페이로드: 검색 46줄 · 운반 후보 28 · 목록 36(type · 선언 · 주석 11 포함) · 제외 3 · 미분류 0 · 목록만 0
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n \"\\b(onProviderEvent|chatBackgroundEvent|broadcastBackground|broadcastBackgroundEvent|ingestBackgroundEvent)\\b|\\bbackgroundFact\\w*|\\bonBackgroundEvent\\w*|'provider\\.event'|route: 'background'\" app/src -g '!*.test.*' -g '!*.testfixture.*' -g '!*.testHarness.*'" \
  --sites app/src/node/infra/ipc/send.ts:45-46,app/src/shared/background-fact-event.ts:11-42,app/src/shared/session-events.ts:159-163,app/src/shared/session-events.ts:175-179,app/src/data/app/data-host/persistence-receiver.ts:164-172,$S/session-publisher.ts:27,$S/session-publisher.ts:55,$S/session-runtime.ts:61,$S/session-runtime.ts:543-552,$S/session-runtime.ts:1133-1150,$S/session-runtime.ts:1285-1296,app/src/agent/app/agent-host/persistence-sender.ts:793-799,$A/common/turn.ts:144,app/src/agent/app/agent-host/bootstrap.ts:524,app/src/agent/contracts/session-publisher.ts:18,app/src/agent/app/chat-turn/send.ts:680,app/src/agent/app/chat-turn/background.ts:17-18,$R/shared/api/bridge.ts:29-30,$R/shared/api/transport/oo.ts:215-216,$R/shared/api/ipc.ts:127-128,$R/features/chat/lib/nativeResourceState.ts:235-243,$R/features/chat/store/backgroundStore.ts:118-135,$R/features/chat/store/chatStore.ts:3297 \
  --excluded app/src/shared/channel-owner.ts:25,app/src/shared/ipc.ts:30,app/src/node/shared/peer-protocol.ts:54
```

| 제외 줄 | 사유 |
|---|---|
| `claude/adapter.ts:1248` · `opencode/v1/channel.ts:823` | 0356 ACP 백그라운드 갱신(`acpContent.background`) — 같은 사실에서 수명 기계로 나가는 목록 · 터미널 · 하위 세션 갱신이고 그대로다 |
| `opencode/v1/activity.ts:114` · `:131` · `:192` · `:238` | 생산자 — 하네스 이벤트로 사실을 만든다. 값이 바뀌면 기록 행과 확장 알림이 함께 바뀌어 운반 계약(IT-02)은 그대로다 |
| `common/acp-lifecycle.ts:115` | 수명 기계가 다른 확장(예약 · 산출물)을 보낸다 — 두 이름은 수명 기계를 거치지 않는다(D-039) |
| `session-runtime.ts:1578` | 확장 요청(`OO_BACKGROUND_TOOL_CALL`, client → agent) — 알림이 아니라 계약이 다르다 |
| `acp-session-state.ts:146` | 그림자 전달 — 받은 알림을 바꾸지 않고 넘긴다 |
| `shared/channel-owner.ts:25` · `shared/ipc.ts:30` · `node/shared/peer-protocol.ts:54` | 유지하는 이름(D-044) — 채널 소유 · 채널 상수 · 요청 종류 등록이고 값이 페이로드를 바꾸지 않는다 |

### §10-A. 끝 상태 타입 — IT-04 가 정본

- IT-04(`background-facts-types.test.ts`)는 §3-1 정본 파일 넷을 가상 표본과 함께 저장소 기본 검사 옵션으로 컴파일해, 깊은 타입 동등(`Same<Deep<A>, Deep<B>>`)과 네 파일의 진단 0 을 본다. 옛 이름은 들여오기 진단(TS2305 · TS2724)으로 본다.
- 표에 없는 칸이 생기면 동등이 깨지고, 다섯 사실 종류의 필드가 바뀌면 기록 행 모양이 바뀐 것이라 동등이 깨진다.

- **선언 경계**: (a) 제어기의 제어 사실과 처리기 자신의 연결 사실(재동기화 · 종료)은 포트를 건너지 않는다 — 에이전트 호스트 안에서 관찰자에 바로 간다(D-040). (b) 0356 ACP 백그라운드 갱신은 그대로다(위 제외 표). (c) DB 행 · 행 키 · 복원 읽기 형식은 바꾸지 않는다 — AT-01 이 기준 골든과 행 키 규칙으로 본다. (d) `session.info` 패치 타입이 `NormalizedEvent` 에서 파생된 것은 0365 몫이다.
- 열린 입력 집합 판정: 해당 없음 — 수신기는 모르는 페이로드(사실 없는 세션 이벤트)를 기록하지 않고 던진다(fail-closed, C16).
- 같은 규칙의 SSOT: 사실 → 세션 이벤트 종류는 `background-fact-event.ts` 하나다 — 송신기 · 턴 조립 · 수신기 · 창이 모두 그 함수를 쓴다(M7 이 맞바꿈을 잰다).
- 선택적 필드: `backgroundFact` 는 사실 세션 이벤트에만 있다. 없으면 창은 무시하고 수신기는 던진다 — 값 없는 기록 요청은 생산 경로에 없다.
- 시간·부하에 기대는 시험: 해당 없음 — IT-02 의 기다림은 `vi.waitFor`(setup 배율)이고 oracle 시간 상한 3 s 는 변이 판정용이다.
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `agent/adapters/common/acp-background-facts.ts`(새) | 값 → 확장 알림 · 복구 라우팅 | `sendProviderValues(client, values, route?)` · `routedExtension(notification, sessionId)` | 순수 단위(UT · IT-03) |
| `agent/adapters/common/acp-extensions.ts` | 확장 두 종류 | 이름 상수 둘 · `OoAcpExtensionUpdate` 두 갈래(§3-1) | 타입(IT-04) |
| `shared/background-task.ts` · `node/adapters/common/types.ts` · `shared/session-events.ts` · `shared/ipc.ts` | 끝 상태 타입 | 이름 둘 교체 · 묶음 칸 삭제 · `backgroundFact` 좁힘 · 퇴역 대응표 여섯 칸 삭제 | 타입(IT-04) |
| `agent/adapters/claude/{adapter,background}.ts` | Claude 배선 | 메시지 묶음 앞 · 재생 길에서 `sendProviderValues(…, routeSessionId)` · 묶음 칸 삭제 | SDK 흉내(IT-01) |
| `agent/adapters/opencode/v1/{activity,channel,adapter}.ts` | OpenCode 배선 | `facts` 로 이름 바꿈 · 큐 항목 `{ batch, facts }` · 넘기기 직전 알림 · 복구 감싸개 `extension` | 서버 흉내(IT-02 · IT-03) |
| `node/adapters/common/recovery.ts` | 복구 | 묶음 칸 경로 바꾸기 삭제 | IT-01 · IT-03 |
| `agent/features/sessions/session-runtime.ts` | 관찰 | `routeProviderEvents` → 확장 콜백 + `observeProviderValue` · 턴-스코프 `providerFailure` | 흉내 채널(ST-01 · UT) |
| `shared/background-fact-event.ts`(새) | 변환 | `backgroundFactEvent` · `backgroundFactOf` · `providerRecordPayload` · `providerRecordValue` | 순수 단위(UT) |
| `agent/app/agent-host/persistence-sender.ts` · `agent/app/chat-turn/background.ts` · `data/app/data-host/persistence-receiver.ts` | 페이로드 | 기록 요청 · 창 통지를 세션 이벤트로 · 수신기 값 꺼내기 · 값 없음 throw | AT-01 · UT |
| 이름만 따라가는 생산 파일 | 타입 이름 | `background-records.ts` · `deps.ts` · `contracts/session-publisher.ts` · `background-controller.ts` · `background-tasks.ts` · `session-publisher.ts` · `turn.ts` · `acp-content.ts` · `send.ts` · `writer.ts` · `background-task-queries.ts` | typecheck |
| 창 `transport/oo.ts` · `ipc.ts` · `bridge.ts` · `backgroundStore.ts` · `nativeResourceState.ts` | 창 페이로드 | 통지 타입 `BackgroundFactEvent` · `backgroundFactOf` 로 접기 | 창 UT |
| `app/scripts/ui-thread-rules.mjs` | 시험 자리 등록 | `scripts/policy` 둘 · `scripts/e2e` 둘(새 보호 사본) | `check-ui-thread` · VP-14 |
| `docs/IPC_CONTRACT.md` · `docs/arch/backend/background-tasks.md` · `adapters.md` | 현재 상태(D-035) | 채널 행 페이로드 · 두 확장 갱신 · 옛 이름 제거 | AT-02 · `check-doc-inventory --check` |
| 비보호 시험 · 표본 | 기대 정정 | 시험 43 · 표본 5(`contract-persistence` background · `persistence-scenarios` · `contract-opencode-activity` · `session-events-harness` · 헬퍼 표본) | VP-05 · VP-07~VP-10 |

- 참조 구현: [`prototype.patch`](prototype.patch)(시제품 — 85 파일, 보호 사본 · S-12 · `docs/handoff` 제외, 이 plan 의 좌표 기준). 옛 0362 `5ec17a1` 은 참고일 뿐이다(D-024).
- DB 소비자 시험 넷(§8 검산)은 게이트 밖이다 — 타입 이름 · 페이로드 표본만 바뀌고 CI(`npm test`)가 돈다.

### 테스트 가능성

- 별도 순수 파일: `acp-background-facts.ts`(포트 타입만) · `background-fact-event.ts`(공용 타입만) — SDK · Electron · DB import 없음.
- 기존 메커니즘 재사용: OpenCode 미룸은 기존 큐(`submitting`)가 항목째 미루므로 사실이 따라간다(M5 가 곧바른 길과 맞바꿔 잰다).
- 순서 관측: 처리기 client 의 `extension` · `update` 와 묶음 받은 차례를 한 줄로 기록한다(IT-01 · IT-02 의 `notes`).

## 12. End-to-end 영향

### producer → consumer

```text
어댑터 해석 → 확장 알림 → 처리기 → 제어기 ┬→ provider.event(사실 세션 이벤트 | 원본) → 수신기 → 기록기 · 질의 → DB 행(그대로)
                                          └→ 커밋 뒤 창 통지(사실 세션 이벤트) → 패널 store · 네이티브 자원
```

- producer 기준: 사실 종류 → 세션 이벤트 종류는 `background-fact-event.ts` 가 정한다.
- consumer 파생 규칙: 수신기 · 창은 `backgroundFactOf` · `providerRecordValue` 로만 값을 꺼낸다.
- 합성값이 정본을 우회하는가: 아니오 — 기록 행은 꺼낸 값 그대로이고 행 키 규칙은 그대로다(AT-01).

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| 처리기 그림자 client(`acp-session-state.ts`) | 확장 알림 두 종류가 더 지나간다 — 바꾸지 않고 넘긴다 | AC3 · AC9 |
| 처리기 확장 갈래(`acpState.extension`) | 두 종류는 상태를 바꾸지 않는다 | AC3 · AC9 |
| 송신기 짝 없는 갱신 표 | 확장 알림은 처리기 client 에서 끝난다 — 저장 스트림에 오지 않는다 | AC1 · AC9 |
| 0359 · 0360 골든 | 턴 저장 · 화면 대화 그대로 | AC9 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 처리기 원천은 스폰 때 세대(차례 -1)와 요청 세션으로 시작한다(기존).
- 취소/중단: 채널 신호가 끊기면 늦은 알림은 그림자로만 간다(D-040).
- 종료/quit/crash: 채널을 내리면 마지막 비재생 수신으로 종료 사실을 낸다(ST-01).
- retry/timeout/partial failure: 관찰 실패는 채널을 끝내고 원문을 싣지 않는다(D-041). 기록 요청 실패는 커밋 콜백 없이 무시한다(기존).
- cleanup/rollback: 해당 없음 — 새 상태는 턴-스코프 `providerFailure` 하나이고 스폰 때 비운다.
- **다중 저장소 쓰기**: 생산 코드는 기존과 같다 — 기록 행 하나를 커밋한 뒤 창 통지(원본은 통지 없음). 산출물 사본은 plan 과 INDEX 보드 둘이다(상태는 INDEX 가 정본).

## 14. 성능 / 상한 / 최적화

- 새 출력의 원천 상한 × 배치 상한: 값 하나당 확장 알림 1 — 기준 묶음 칸의 값 수와 같다.
- 새 요청 수: 0(기록 요청은 값마다 1 — 기존과 같음).
- 캐시/호출 축소: 해당 없음.

## 15. 외부 구현 포트 / 문서 계약

- 외부 구현자: 없음. 확장 이름은 ADR-015 결정 6(`_com.orcinus-orca/<이름>`)과 ACP v2 확장 규칙(밑줄 접두)을 따른다 — IT-04 가 리터럴을 본다.
- shape 검증: 확장 알림은 `OoAcpExtensionNotification` 으로 `tsc` 가 헬퍼 · 감싸개 호출에서 본다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 사용자 정의 갱신 종류 이름 규칙 | ADR-015 결정 6 · ADR-019 | D-037 | 유지 |
| 세션 이벤트는 처리기 사실을 Orcinus orca 칸에 싣는다 | ADR-027 결정 1 | D-043 · §3-1 | 유지 |
| 백그라운드 ACP 갱신(목록 · 터미널 · 하위 세션) | ADR-024 · 0356 | 선언 경계 (b) | 유지 |
| 백그라운드 경로 단계(직접 방송) | ADR-016 | 창 통지 페이로드만 바뀐다 | 유지 |
| 시험 소스는 자기 주체 + node + shared 만 | `app/src/AGENTS.md` | 새 시험 넷은 `scripts/` · 나머지는 자기 주체 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 0345 · 0360 S-12 사본이 구현 전 vitest red | 다음 차례가 같은 브랜치의 0363 구현이다 — 그 사이 0345 · 0360 게이트를 다시 돌리지 않는다(0362 선례) |
| 시제품 좌표와 구현 좌표가 다르다 | 핵심 자리 범위는 시제품 기준 — 검증자가 좌표를 고칠 수 있다(0359~0362 선례) |
| DB 소비자 시험은 게이트 밖 | 설계 턴 실험에서 green(§8 검산) · CI(`npm test`)가 돈다 |
| CLI S-12(0351) 하위 에이전트 사례는 이 컨테이너에서 판정하지 못한다 | 기준 트리도 같은 시간 초과다 · 나머지 두 사례는 시제품에서 green · 바뀐 줄은 두 확장 종류를 거르는 것뿐 · CI · 사용자 PC 가 돈다 |

- 되돌리기 어려운 결정: 확장 이름 둘 · 몸통(D-037) — 처리기 · 어댑터 공개 계약이다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 `app/src` 33(새 2 — `acp-background-facts.ts` · `background-fact-event.ts`) + `app/scripts/ui-thread-rules.mjs` — 목록은 §11 과 [`prototype.patch`](prototype.patch).
- 문서 3: `docs/IPC_CONTRACT.md` · `docs/arch/backend/background-tasks.md` · `docs/arch/backend/adapters.md`.
- 비보호 시험 · 표본 48(새 4 — 헬퍼 UT · 헬퍼 표본 · 변환 UT · 수신기 UT).
- 보호 사본: `gate.json protectedTests` 12(새 9 + S-12 3) + CLI S-12 1(`app/scripts/e2e/claude-acp-content.cli.integration.test.ts`).

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정 — 시제품 트리)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 포트(확장 이름 · 두 어댑터 배선 · 복구 라우팅) | VP-01 2.4 s · VP-02 1.4 s · VP-03 1.2 s · VP-04 1.0 s · VP-05 3.3 s = 9.3 s | C1 0 · C2 6 · C3 22 · C4 0 · C5 0 · C6 2 · C7 0 · C8 0 · C9 3 · C10 0 · 등록 M1~M6 · M11 7 = 40 × ≈ 1.54 s | ≈ 71 s | 300 s |
| T2 — 처리기 관찰 · 기록 · 창 페이로드 | VP-06 1.1 s · VP-07 1.3 s · VP-08 1.0 s · VP-09 4.7 s · VP-10 2.7 s · VP-11 2.1 s · VP-12 0.7 s · VP-13 23.0 s · VP-14 15.5 s = 52.1 s | C11 4 · C12 4 · C13 4 · C14 0 · C15 0 · C16 1 · C17 8 · C18 5 · 등록 M7~M10 4 = 30 × ≈ 1.41 s | ≈ 94 s | 300 s |
| 전체 | | | **≈ 165 s(실측 193 s)** | **600 s** |

- 측정 방법: 시제품 트리 전체 게이트 `gate.mjs 0363 --label proto2` — **PASS 193 s / 600 s** · 보호 12/12 동일 · pair 14/14 · 변이 70 red 70(green 0). 항 변이 수는 `--dry-run`(pair 14 · 핵심 자리 18 · 이번 라운드 변이 70), 변이 하나의 시간은 실측 평균이다.
- 실측과 합의 차이(≈ 28 s)는 보호 시험 대조 · 변이 심기 · 되돌리기 비용이다. 결과 파일은 설계 커밋에 넣지 않는다(0362 선례 — 구현 게이트가 정본).
- 예산을 넘던 안: 없음. C7 은 항 2 가 바뀐 줄 밖이라 이번 라운드 0 이다(차례는 M4 · M5 가 잰다).

### 19-S. 앞 handoff 보호 원본 S-12(D-020)

| 원본 | 사본 | 바뀐 것 | 기준 트리 |
|---|---|---|---|
| `0345…/tests/session-events-contract.test.ts` | `app/src/shared/session-events.contract.test.ts` | 표본 import 에서 옛 이름 둘 삭제 · `keyof RetiredEventSuccessors` = `NormalizedEvent['type']` · 퇴역표 여섯 칸 삭제 | red 1/2 |
| `0346…/tests/session-publisher.test.ts` | `app/src/agent/features/sessions/session-publisher.stages.test.ts` | 방송 표본을 사실 세션 이벤트(`session.state` + `oo.backgroundFact`)로 · 옛 이름 import 삭제 | green 7/7 |
| `0360…/tests/session-events.screen.contract.test.ts` | `app/src/shared/session-events.screen.contract.test.ts` | 표본에 `BackgroundFact` import · `session.task` · `session.state` 에 `backgroundFact` 칸 | red 1/1 |
| `0351…/tests/claude-acp-content.cli.integration.test.ts` | `app/scripts/e2e/claude-acp-content.cli.integration.test.ts` | 확장 수집에서 두 확장 종류를 거른다 | green 2/3 — 하위 에이전트 사례는 180 s 초과(시제품도 같음 · §8 검산) |

- 설계 커밋은 원본과 사본을 같은 내용으로 함께 바꾼다(훅). 메인 트리 S-12 적용 뒤 `npm run typecheck:test` 0 · `check-ui-thread` OK · 두 사본 eslint 0.

### gate.json

[`gate.json`](gate.json) 이 정본이다 — `base` `e266741498908677865cc5031536d99aae0887c5` · 보호 12 · pair 14 · 핵심 자리 18 · 등록 변이 11 · 동치 0 · 작업 2.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 게이트는 `node node_modules/vitest/vitest.mjs run` · `node --test` 만 쓴다(DB 소비자 시험은 CI).
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · `node scripts/check-doc-inventory.mjs --check` · `node scripts/check-ui-thread.mjs` · CI 는 GitHub Actions.
- 사람 실기: 없음.

## 20. ΔV1 — r1 PLAN_GAP 정정(설계 턴, 2026-12-22)

판정: r1([T1](evidence/gate/r1-t1.md) PASS · [T2](evidence/gate/r1-t2.md) FAIL — VP-11 하나)의 PLAN_GAP 은 설계 결함이다. AT-01 의 정규화가 패널 `seenEvents` 키(JSON 문자열) 안의 환경 값을 남겨 골든이 설계자 PC 에 묶였다. 생산 코드는 원인이 아니다 — 결정 · AC · 노드 · pair · `gate.json` 은 그대로이고 AT-01 원본 셋(시험 · fixture · 골든)만 바꾼다.

| r1 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| PLAN_GAP — 다른 체크아웃 경로에서 AT-01 실패 | 채택 | fixture `stableBackground` 가 직렬화된 문자열 안의 `sdkVersion` · `cliPath` 도 `<env>` 로 바꾼다. 골든은 기준 트리에서 다시 떴고 `bg-init` 키 한 줄만 바뀌었다 | 통과 수 — 옛 원본: 설계자 경로 2/2 · 다른 경로 1/2. 새 원본: 두 경로 모두 3/3 |
| 보고보다 넓다 — Windows 에서도, SDK 버전만 올려도 실패 | 채택 — 같은 정정이 덮는다 | 위와 같다 | r1 Windows CI(run `50932412120`)의 vitest 실패는 AT-01 하나, 다른 줄도 그 키 하나다. CI 가 받은 키를 새 정규화에 넣으면 새 골든의 키가 된다. SDK 버전만 바꾸면 통과 수는 옛 원본 1/2 · 새 원본 3/3 |
| 골든을 뜬 PC 에서는 새는 값이 골든과 같아 드러나지 않는다 | 채택 | AT-01 에 `정규화한 패널 상태는 설치 환경에 기대지 않는다` 사례를 더한다 — 버전 · 경로가 다른 연결 사실 둘을 창 접기에 넣어 정규화 결과를 견준다 | 설계자 경로에서 옛 정규화를 쓰면 이 사례만 red 이고 골든 대조는 통과한다 |
| C13~C16 · M7 · M8 미실행 | 설계자 예비 게이트로 확인 | 없음 | 새 원본의 전체 게이트 PASS — 176 s / 600 s · 보호 12/12 · pair 14/14 · 변이 70/70 red(결과 파일은 남기지 않는다) |

- AC1 의 이유로 깨지는지: 기준 생산 코드(@`e266741`)에서 새 AT-01 은 2/3 red 다 — 창 통지가 세션 이벤트가 아니어서다.
- 선언 경계: SDK 의 플랫폼 실행 파일 패키지가 설치돼 있어야 한다. 없으면 `cliPath` 칸이 빠져 AT-01 이 red 다(측정) — `npm ci` 가 설치한다.
- 같은 형태: 보호 시험 · 골든 · `app/scripts` 시험에서 설치 경로를 찾으면 이 골든 한 줄뿐이었다. 정정 뒤에는 새 사례가 일부러 넣은 경로만 남는다.
- Review Signals: 보호 시험의 판정이 실행 환경에 갈린 사건이 앞에 둘 있다(0351 ΔV2 임시 루트 별칭 · 0360 ΔV4 CLI 통합).
- 시간: 작업 예산은 그대로다(T1 300 · T2 300). VP-11 은 2.2 s 다.
- 다음: 구현자 r1.1 — 생산 코드는 바꾸지 않는다. 사본 셋은 이 커밋이 원본과 같게 바꿨다. 전체 게이트(`--label r1.1`) PASS · `npm run lint && npm run typecheck` 0 · 구현 보고(r1.1)로 `impl/IMPL_DONE`.
- head CI: r1 의 Windows CI 는 vitest 에서 멈춰 뒤의 `node --test` 묶음을 돌지 않았다(`npm test` 가 둘을 `&&` 로 잇는다). r1.1 head 의 CI 에서 처음 확인한다.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 새 사본 없음 — S-12 사본만 원본과 같게).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 측정 193 s)이고 `gate.mjs 0363 --dry-run`이 형식 오류 없이 읽는다(시제품 트리 — C2 · C3 · C13 은 새 파일이라 기준 트리에는 읽을 자리가 없다).
- [x] 선언 경계는 측정한 것만 적었다. 수신기는 모르는 페이로드를 기록하지 않는다(fail-closed).
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행(H5)을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.
- [x] ΔV1 — 결정 · AC 변경 없음(충돌 0). 원본 · 사본 셋 같음 · eslint 0 · `typecheck:test` 0 · 예비 게이트 PASS · 옛 정규화와 기준 생산 코드에서 red 확인.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 보호 시험 원본 9개를 사본 위치에 바이트 그대로 복사해 첫 커밋으로 배치했다(전체 12/12 원본과 해시 일치). [`prototype.patch`](prototype.patch)(85 파일 — 신규 6, 수정 79)를 적용해 확장 이름 · 타입(`acp-extensions.ts`), 헬퍼(`acp-background-facts.ts`), Claude · OpenCode 채널 · 복구 감싸개 배선, 처리기 관찰(`session-runtime.ts`), 변환(`background-fact-event.ts`), 송신기 · 수신기 · 창 store · `nativeResourceState.ts`, `ui-thread-rules.mjs`, 현재 상태 문서 셋, 비보호 시험 · 표본을 반영했다. **보호 시험 `AT-01`(VP-11)의 `background-facts.testfixture.ts` · `background-facts.golden.json` 결함(PLAN_GAP)으로 전체 게이트 대신 T1/T2 게이트에서 멈췄다.** |
| 게이트 결과 | T1 [`evidence/gate/r1-t1.md`](evidence/gate/r1-t1.md) **PASS** (125 s / 300 s · 보호 12/12 · pair 5/5 · 변이 40/40 red · 찾은 것 0)<br>T2 [`evidence/gate/r1-t2.md`](evidence/gate/r1-t2.md) **FAIL** (147 s / 300 s · 보호 12/12 · pair 8/9 · 변이 23/23 red · 실패 = VP-11 `AT-01` 1/2 및 그 oracle을 쓰는 C13 · C14 · C15 · C16 · M7 · M8 미실행)<br>정적 검사: `npm run lint` 0 error(기존 warning 20) · `npm run typecheck`(node/web/test) 0 error · `check-doc-inventory --check` OK · `check-ui-thread` OK · `check-test-budgets` OK(18 real-git suites) · `check-product-naming` OK(3245파일 · 허용 7항목). |
| 설계 대비 차이 | 해당 없음 — `prototype.patch` 그대로 적용해 T1·T2 의 모든 비-VP-11 pair 와 변이가 기대대로 green/red 일치했다. |
| Product/UX 파생 검토 | 비UI 작업이며 창 통지 페이로드(`BackgroundFactEvent`)는 `backgroundFactOf` 로만 접어 기존 패널 상태와 네이티브 자원 은퇴 · 재연결 동작을 유지한다. 사실 없는 창 통지는 조용히 무시(`backgroundStore.ts:121`, `nativeResourceState.ts:237`)하며, 수신기는 사실 없는 기록 요청에 던져 빈 페이로드를 막는다(`persistence-receiver.ts:167`). 새 사용자 대면 문자열은 없다. |
| 발견 | **PLAN_GAP (설계자 수정 필요 — 보호 시험 결함)**: `app/scripts/e2e/background-facts.testfixture.ts` 의 `stableBackground`(:252-276)가 객체 값의 `ENV_KEYS`(`sdkVersion`, `cliPath`)만 `'<env>'` 로 정규화하고, `panel.seenEvents` **맵 키**(JSON 문자열) 안에 든 `"cliPath"` · `"sdkVersion"` 은 UUID 만 치환한다. 그 결과 보호 골든 `docs/handoff/0363-acp-background-facts/tests/background-facts.golden.json` 에 설계자 PC 경로 `/home/user/orca-skin/app/node_modules/@anthropic-ai/claude-agent-sdk-linux-x64/claude` 가 고정돼 있어 다른 체크아웃 경로(`/home/antigravity/muzaby/orca-skin/...`)에서 `AT-01`(VP-11) `shell` 사례가 실패한다. **조치 요청**: 설계 커밋에서 `tests/background-facts.testfixture.ts` 의 `stableBackground` 가 `seenEvents` 키(또는 JSON 문자열 안의 `ENV_KEYS` 필드)도 `'<env>'` 로 정규화하고 `tests/background-facts.golden.json` 을 갱신해야 한다. C13~C16 · M7 · M8 은 이 oracle 이 복구된 뒤 전체 게이트로 확인한다. |

## [구현자 기입] 구현 보고 (r1.1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | ΔV1 설계 커밋(`ad5382f`) 위로 리베이스해 정정된 AT-01 보호 시험 원본 · 사본(12/12 해시 일치)을 확인했다. 생산 코드 변경은 없다. |
| 게이트 결과 | 전체 [`evidence/gate/r1.1.md`](evidence/gate/r1.1.md) **PASS** — `312s / 600s` · 보호 12/12 동일 · pair 14/14 통과(VP-11 `AT-01` 3/3 포함) · 변이 70/70 red(green 0 · SKIP 0) · 찾은 것 0.<br>정적 검사(r1 동일 트리 — ΔV1 은 AT-01 원본·사본 및 문서만 변경): `npm run lint` 0 error(기존 warning 20) · `npm run typecheck` 0 error · `check-doc-inventory --check` OK · `check-ui-thread` OK · `check-test-budgets` OK · `check-product-naming` OK. |
| 설계 대비 차이 | 해당 없음. |
| Product/UX 파생 검토 | 해당 없음 — r1 과 같다(생산 코드 변경 0). |
| 발견 | r1 의 PLAN_GAP(AT-01 정규화 · 골든 환경 경로)은 ΔV1(`ad5382f`)로 닫혔고 전체 게이트에서 미실행이었던 `C13`~`C16` · `M7` · `M8` 모두 red 확인했다. CI(`ci.yml`)는 push 뒤 GitHub Actions 가 돈다. |

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | D1 — 턴-스코프 소비에서만 관찰 실패 뒤 · 취소 뒤 값의 처리가 기준과 다르다 | [verify 1](verify.md) 체크리스트 5 | 불필요 — D-041 · §10 C11 규칙 그대로이고, 실제 두 어댑터는 pump 길이다 | 닫힘 |
| 2 | D2 — D-011 은 Claude 구현인데 구현자는 `gemini` | [verify 1](verify.md) 체크리스트 8 | 불필요 — 맡을 에이전트는 사용자가 정한다 | 닫힘 |

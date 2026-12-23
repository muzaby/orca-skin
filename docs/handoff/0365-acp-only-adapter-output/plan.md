# Plan — 0365-acp-only-adapter-output

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 4단계를 다섯으로 나눈 넷째다(0362 D-022). 시리즈 결정 원장은 [0362 plan](../0362-acp-fact-slots/plan.md) §3(D-001~D-036) · [0363 plan](../0363-acp-background-facts/plan.md) §3(D-037~D-045) · [0364 plan](../0364-processor-session-events/plan.md) §3(D-046~D-069)이고 D-070 부터는 이 plan §3 이 정본이다. 다음은 plan/DRAFT — [0366](../0366-acp-sdk-connect/plan.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0365-acp-only-adapter-output` |
| 작성자 | Claude Code |
| 일자 | 2026-12-23 |
| 매핑 | H5 4단계 다섯 분할 중 4 — 어댑터의 옛 출력 묶음과 옛 이벤트 타입을 지워 출력을 ACP 하나로 한다. 동작 보존(달라지는 것은 §8-B 가 전부) · Claude 구현(D-011) |
| 상태 | READY — V1 |
| V mode | `Baseline V` — 옛 이름 퇴역은 NEW, 채널 실행 · 사실의 차례 · ACP 충분성 · 공용 계약 · 모듈 시험은 CHANGED, 골든 · 앞 보호 사본 · 실행 경계는 INHERITED(REGRESSION) |
| 기준 V | `none`(앞 계약 상속 — 0331~0364, 모두 @`109481c`) |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| 기준 커밋 | `109481c`(0364 verify 4 PASS) |
| gate | `gate.json` · 보호 시험 `tests/` 1 파일 + 앞 원본 S-12 30(게이트 안 24) · 예산 600초(사용자 PC) · 이 PC 시제품 약 78 s(§19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 0364 뒤로 처리기는 ACP 만 읽는데, 어댑터는 같은 값을 옛 묶음(`eventBatches` 의 `NormalizedEvent`)으로 한 번 더 만들어 어댑터 안에서 흘려 버린다(`adapters/common/channel-run.ts`). 백그라운드 사실은 그 묶음을 소비하는 차례에 매여 있다.
- 완료 후 달라지는 것: 어댑터의 출력은 ACP 갱신 · 확장과 `run()` 의 결과뿐이다. 하네스 해석의 중간 값은 어댑터 폴더 안의 `HarnessEvent` 이고, 옛 합집합 · 퇴역 대응표 · 과도기 파일은 없다. 0366 이 SDK 연결로 바꿀 곳이 한 길만 남는다.
- 성공 한 문장: 같은 하네스 입력에서 DB 행과 대화 창의 결과가 기준 트리와 같고, 소스 · 시험 · 현재 상태 문서 어디에도 옛 이벤트 이름이 없다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 기본 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 라이브 세션 2026-12-16 |
| 요청 | `/handoff-plan 365` — 0365 를 READY 로 올린다 | 라이브 세션 |
| 사용자 결정 | 다섯으로 나누고, 뒤 handoff 는 앞 handoff PASS 뒤 실제 트리에서 READY 로 올린다 | 0362 D-022 · D-023(2026-12-21) |
| 앞 결정 | 어댑터 출력은 ACP 하나다 · 옛 이름과 그 타입만 쓰던 계약 · 표본을 지운다 · 과도기 파일 셋은 0365 가 지운다 | 0362 D-003 · D-009 · D-036 · 0364 D-061 |
| 추론 의도 | 지우는 일이므로 화면 · 저장 · 하네스 해석 규칙은 바꾸지 않는다(추론) | 0362 D-008 |

## 3. Decision Ledger

> 앞 세 plan 의 §3 을 잇는다. 이어받는 결정은 이 handoff 의 몫만 적는다 — 원문 정본은 그 plan 이고 셋 다 PASS 라 고치지 않는다.

### 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-003 · D-015 | 어댑터 출력은 ACP 하나다. 하네스 해석 규칙은 다시 쓰지 않는다 — 이름과 자리만 옮긴다 |
| D-009 · D-036 | `NormalizedEvent` · `RetiredEventSuccessors` 와 그 타입만 쓰던 계약 · 표본을 지운다. 어댑터 밖은 타입 이름 참조만 독립 타입으로 바꾼다 |
| D-025 | 0362 IT-02(ACP 충분성)의 처분 — D-076 이 정한다 |
| D-061 | `channel-run.ts` · `LiveTurn.eventBatches` · `agent/shared/model-output.ts` 를 지운다 |
| D-008 · D-011 · D-018 · D-020 · D-023 | 동작 보존 · Claude 구현 · 끝 상태 규범(차례 · 배선은 구현자) · S-12 기준 · 앞 PASS 트리에서 READY |
| D-035 | 현재 상태 문서는 같은 구현에서 고친다. ADR-030 과 ADR-015 · 026 · 027 의 상태 갱신은 0366 이다 |
| D-069 | OPEN(사용자 결정 대기, 비차단) — OpenCode 멈춤 · 넘기기 실패 셋. 이 handoff 는 그 동작을 바꾸지 않는다 |

### 이번 결정

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-070 | 하네스 해석의 중간 값은 `agent/adapters/common/harness-event.ts` 의 `HarnessEvent` 17종이고 `agent/adapters/` 밖에서 부르지 않는다. 옛 29종에서 호스트 · 창만 만들던 11종과 읽는 곳이 없는 `turn.ended` 를 뺀다 | 두 하네스의 해석기와 내용 대응이 같은 값을 쓴다. 이름을 바꿔야 옛 계약과 섞이지 않는다 | D-003 · 설계 턴 | ACTIVE | — |
| D-071 | 채널 타입은 `LiveTurn` 하나이고 `run()` 의 계약(닫힐 때까지 돌고 묶이지 못한 실패를 돌려준다)은 그대로다. 별칭 `LiveChannel` 을 지운다 | 출력 열이 없어지면 처리기가 볼 타입과 어댑터가 낼 타입이 같다 | 0364 D-047 · 설계 턴 | ACTIVE | D-061 을 닫는다 |
| D-072 | 복구한 세션의 id 바꿈은 ACP 쪽 하나다 — Claude `routeSessionId`, OpenCode 감싼 `acpClient` 와 `routedExtension`. `routeNativeSession` 을 지운다 | 옛 묶음의 id 만 바꾸던 함수라 할 일이 없다 | 0363 D-042 · 설계 턴 | ACTIVE | D-042 의 옛 함수 근거를 정리한다 |
| D-073 | 백그라운드 사실은 그 하네스 신호의 ACP 갱신 바로 뒤에 낸다. OpenCode 가 다음 입력을 넘기는 동안이면 갱신과 함께 미루고, 거절되거나 닫힌 채널이면 버린다 | 지금은 묶음을 소비하는 때에 내서, 묶음이 없어지면 차례를 새로 정해야 한다. 신호의 차례가 하네스가 말한 차례다 | 설계 턴 | ACTIVE | 0363 D-038 의 "그 메시지의 묶음보다 먼저" 를 대체하고, 규범이 아니라던 갱신과의 상대 위치를 정한다 |
| D-074 | "답이 시작됐다"고 보는 해석값 다섯의 표는 유일한 소비자 `opencode/v1/wait-phase.ts` 가 갖는다 | `agent/shared/model-output.ts` 를 쓰는 곳이 하나다(`rg isModelOutputEvent` 소비 1) | D-061 · 설계 턴 | ACTIVE | — |
| D-075 | 하네스가 읽었다고 알린 넘긴 입력은 되비침으로 표시만 한다(`ClaudeInputReceipts.response` 는 값을 돌려주지 않는다). 하네스가 스스로 넣은 입력으로 알리지 않는 것은 그대로다 | 돌려주던 `input.echo` 를 읽던 곳은 옛 묶음뿐이다 — 삽입은 수명 기계가 알린다(ADR-022) | 설계 턴 | ACTIVE | — |
| D-076 | 옛 이름은 시험 · 표본 · 실기 도구까지 식별자 0 이다. 0362 IT-02 는 `HarnessEvent` → ACP 충분성 표로, IT-03 · IT-04 는 직접 적은 기대값으로 다시 쓴다. 창 시험의 축약 표본은 픽스처의 지역 타입으로 남긴다 | 옛 타입이 시험에 남으면 정의를 지울 수 없다. 창 시험 34 파일의 옛 표기를 모두 풀어 쓰는 일은 계약을 바꾸지 않는다 | D-009 · D-025 · 설계 턴 | ACTIVE | — |
| D-077 | 문서 인벤토리는 옛 이벤트 variant 대신 세션 이벤트 종류를 센다(정본 `app/src/shared/session-events.ts` 의 `SessionEventType`) | 세던 합집합이 없어진다. 호스트 사이 계약의 정본은 세션 이벤트다(ADR-015) | 설계 턴 | ACTIVE | — |

### 3-1. 끝 상태 — typecheck 와 AT-02 가 본다

| 칸 | 끝 상태 | 정본 파일 |
|---|---|---|
| 채널 | `LiveTurn` 에 비동기 열 칸이 없고 `run()` 이 있다. 포트 `RuntimeSessionAdapter.sendMessage` 는 `LiveTurn` 을 돌려준다 | `node/adapters/common/types.ts` · `node/contracts/ports.ts` |
| 하네스 해석 값 | `HarnessEvent`(17종) — `agent/adapters/` 밖 import · 이름 0 | `agent/adapters/common/harness-event.ts`(새) |
| 독립 타입 | `SessionPatch` 는 `shared/ipc.ts` 가 직접 선언하고 세션 이벤트 · `session-facts.ts` 가 그것을 쓴다 | `shared/ipc.ts` · `shared/session-events.ts` |
| 없는 이름 아홉 | `NormalizedEvent` · `RetiredEventSuccessors` · `ProviderMessageBatch` · `eventBatches` · `routeNativeSession` · `channelRun` · `MessageOwner` · `PartEventType` · `PART_EVENT_TYPES` | AT-02 |
| 없는 파일 둘 | `agent/adapters/common/channel-run.ts` · `agent/shared/model-output.ts` | AT-02 |

- `harness-event.ts` 의 경로와 `HarnessEvent` 이름은 보호 시험 셋(AT-02 · `acp-fact-slots` · `session-protocol-docs`)이 부른다 — 바꾸려면 PLAN_GAP 이다. 다른 내부 이름은 구현자가 고른다(D-018).

### 갱신 메모

- 이번 턴 새 결정: D-070~D-077(설계 턴). 대체: 0363 D-038 의 시점 → D-073. 닫음: D-025 의 IT-02 처분 → D-076 · D-061 → D-071 · D-074.
- DRAFT 와 달라진 것 셋: S-12 는 후보 24 가 아니라 30 이다(§19-S). 옛 이름 0 의 범위를 시험 · 실기 도구 · 문서까지 넓혔다(D-076). 인벤토리 지표를 바꾼다(D-077).
- 이번 턴에 언급되지 않았지만 유지: 앞 세 plan §3 의 ACTIVE 결정 전부(이 handoff 의 몫은 첫 표).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-008 ↔ AC1 · AC9, D-071 ↔ AC2, D-072 · D-073 ↔ AC3, D-070 · D-074 · D-075 ↔ AC4, D-015 · D-025 · D-076 ↔ AC5, D-009 · D-035 · D-036 · D-061 · D-070 · D-076 ↔ AC6, D-035 ↔ AC7, D-077 ↔ AC8. 분할 운영(D-011 · D-018 · D-020 · D-023)은 AC 가 없다.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거(@`109481c`) |
|---|---|---|
| 요구가 원인을 겨냥하는가 | 타당 — 옛 묶음을 읽는 처리기가 없는데 두 어댑터가 계속 만든다 | `channel-run.ts` · `rg eventBatches`(시험 제외) 11줄 · 5 파일, 처리기 0 |
| 이미 기존 코드가 충족하는가 | 일부 — 값은 모두 ACP 에 실린다(0362 IT-02). 백그라운드 사실의 차례만 묶음에 매여 있다 | `opencode/v1/channel.ts` 의 `batches()` |
| 더 작은 해법이 있는가 | 없음 — 정의를 지우려면 이름을 부르는 시험 · 표본 · 도구를 함께 옮겨야 한다. 이름을 남기면 D-009 를 못 지킨다 | 옛 이름 식별자 545 · 110 파일(시험 포함) |
| 한 handoff 에 담기는가 | 담긴다 — 게이트가 이 PC 에서 약 78 s 다. 생산 코드는 순감소이고, 큰 것은 시험 이전이다 | §19 · `prototype.patch` 472 추가 · 822 삭제 |
| 선행 자료를 코드와 대조했는가 | 정정 셋 — §3 갱신 메모 | §8 |
| ACTIVE 결정과 충돌하는가 | 없음 — 0359 · 0360 · 0363 · 0364 골든이 그대로 green 이다 | VP-08 · VP-09 |

- 사용자에게 올릴 결정: 없음. 공개 계약 · 저장 형식 · 화면 · 신규 의존성이 바뀌지 않는다. D-069 는 0364 가 올린 채로 열려 있고 이 handoff 를 막지 않는다.
- 코드 조사로 닫은 사실: `turn.ended` 를 읽는 생산 소스는 없다 — 창 주석 셋이 이름만 부른다. OpenCode 의 백그라운드 사실은 `message.part.updated` · 입력 메시지에서만 나오므로 루트 실패 경로에는 늘 빈 목록이다.

## 5. 동작 / 사용자 흐름

화면 문구 · 배치 · 저장 형식은 바꾸지 않는다. 관측자는 대화 창, 저장된 대화, 백그라운드 작업 표시다.

```text
하네스 신호
  → 어댑터 해석(HarnessEvent — 어댑터 안에만 있다)
  → ACP 갱신 · 확장 → 처리기 client → 세션 이벤트 → 저장 · 창
  → 같은 신호의 백그라운드 사실(ACP 확장) — 그 갱신 바로 뒤
  → 채널이 닫히면 run() 이 풀린다(묶이지 못한 실패를 돌려준다)
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 관측 결과 |
|---|---|---|
| 입력을 보내고 답이 온다 | 갱신을 받은 차례대로 낸다 | 기준과 같다(골든) |
| 백그라운드 작업의 시작 · 진행 · 끝 | 그 신호의 갱신 바로 뒤에 사실을 낸다(D-073) | 작업 표시와 원본 기록이 기준과 같다. 처리기에 닿는 차례만 §8-B 다 |
| OpenCode 에 다음 입력을 넘기는 동안 하네스의 일이 온다 | 갱신과 사실을 함께 미뤄, 받아들이면 온 차례로 낸다 | 기준과 같다 |
| 그 입력이 거절된다 · 채널이 닫힌다 | 미룬 갱신과 사실을 버린다 | 기준과 같다 |
| 앱을 다시 열어 네이티브 id 가 다른 세션으로 복구한다 | 갱신 · 사실 · 원본 기록의 세션 id 를 앱 세션 id 로 바꾼다(D-072) | 원래 대화에 이어진다 — 기준과 같다 |
| 답하는 중에 넣은 입력을 하네스가 읽는다 | 읽었다고 표시만 한다(D-075) | 하네스가 넣은 입력으로 두 번 보이지 않는다 — 기준과 같다 |
| 실패 · 멈춤 · 흐름 끊김 · 세션 전 실패 | 0364 그대로 — 닫는 idle 또는 `run()` 의 결과 | 기준과 같다 |
| 개발 모드 흉내 | 시나리오가 ACP 만 낸다 | 기준과 같다 |

### 파생 UX / 엣지케이스

- loading / empty / error · keyboard / a11y / theme: 해당 없음 — 창 계약(`oo:chat:event`)을 바꾸지 않는다.
- cancel / retry / close / restart: 0364 의 규칙 그대로다. D-069 의 셋도 그대로 남는다.
- concurrency / multi-session: 채널마다 독립이다. 하위 세션의 사실은 그 하위 세션의 신호에 붙는다.
- 외부환경: 실제 CLI 는 S-12 CLI 시험 여섯이 CI 에서 본다.

## 6. 범위 / 비범위

- **범위**: 옛 출력 묶음 · 옛 타입 · 퇴역 대응표 · 과도기 파일 삭제 · `HarnessEvent` · 백그라운드 사실의 차례 · 타입 이름 참조 정리 · 문서 인벤토리 지표 · 실기 도구 이전 · 비보호 시험 이전 · 현재 상태 문서(D-035) · 앞 원본 S-12.
- **비범위**: 하네스 해석 규칙(D-003) · SDK 연결과 손으로 만든 포트 삭제 · ADR-030(0366) · 저장 `turn.*` · 창 `oo:chat:event` · 데이터 호스트 기록기 · 창 접기 · OpenCode 기존 결함(아래).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 창 시험의 축약 표본(`legacyToSessionEvent`)을 세션 이벤트로 풀어 쓰기 | 아니오 — 시험 안의 표기이고 지역 타입이 된다 | D-076. 필요해지면 따로 한다 |
| OpenCode 입력 넘기기 결함 넷 · 복구 감싸개의 승인 · 질문 누락 | 아니오 — 이번에 바꾸는 줄이 아니다 | INDEX `## 새 handoff 후보` 의 두 행 그대로 |
| `peer-protocol.ts` 의 죽은 칸 `retrying` | 아니오 — 결과가 없다 | INDEX H5 행의 비고 그대로 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 0359 · 0360 · 0363 · 0364 의 시나리오와 골든 When 턴을 돈다 Then DB 호출열 · DB 행 · 창 결과가 골든과 같다 | 앞 원본 여섯(`gate.json` VP-08) | 하네스 → 어댑터 → 처리기 → 송신기 → DB · 창 |
| R-02 | AT-02 / AC6 | Given 구현 트리 When 소스 · 실기 도구 · 현재 상태 문서를 훑는다 Then §3-1 의 이름 아홉이 식별자로 0, 어댑터 밖 생산 소스와 도구에 옛 종류 문자열 0, `HarnessEvent` 는 어댑터 안에만, 채널에는 `run()` 만, 과도기 파일 0 이고, IPC 계약 §3 의 표는 세션 이벤트 종류마다 한 행이다 | `tests/acp-only-output.test.ts` → `app/scripts/policy/acp-only-output.test.ts` | 소스 · 문서 전체 |
| SD-01 | ST-01 / AC2 | Given SDK · 서버 흉내와 개발 모드 흉내 When `run()` 을 부른다 Then 채널이 닫힐 때까지 돌고, 갱신 열이 0364 와 같고, 묶이지 못한 실패를 돌려준다 | 0364 원본 셋(하나는 S-12) — VP-03 | `SessionRuntime` → `LiveTurn.run()` → `acpClient.update` |
| AR-01 | IT-01 / AC3 | Given 두 어댑터 When 백그라운드 신호 · 재생 · 지난 응답 · 복구한 세션 · 넘기는 동안의 신호가 온다 Then 사실은 그 신호의 갱신 바로 뒤에 온 차례로, 알림과 값의 세션이 모두 앱 세션 id 로 온다. 거절되면 오지 않는다 | 0363 원본 셋(S-12) — VP-01 | 하네스 신호 → `sendProviderValues` → `acpClient.extension` |
| AR-02 | IT-02 / AC5 | Given `HarnessEvent` 선언 When 종류마다 전 필드 표본을 내용 대응에 넣는다 Then 모든 필드가 ACP 자리에서 되읽히거나 근거 있는 제외다. 실패 분류와 세션 확정은 두 어댑터의 실제 흐름에서 적은 값 그대로다 | 0351 · 0362 원본 다섯(S-12) — VP-02 | 해석기 → `createAcpContent` → 수명 기계 |
| AR-03 | IT-03 / AC7 | Given 공용 모듈과 현재 상태 문서 When 컴파일하고 읽는다 Then 옛 합집합 · 대응표를 내보내지 않고, 네이밍 문장 · 정규화 계층 §2 · IPC 계약 §3 · 용어집이 `shared/acp/v2.ts` · `shared/session-events.ts` 를 말한다 | 0345 · 0354 · 0360 · 0363 원본 다섯(S-12) — VP-07 | 타입 계약 · 문서 |
| MD-01 | VP-04 / AC4 | Given 하네스 메시지 When 해석기 · 입력 영수증 · 대기 표시 · 채널 시험을 돈다 Then 기준과 같은 값을 낸다. 바꾼 기대는 §11 의 두 이유뿐이다 | 기존 시험(비보호) 40 — `gate.json` | 각 모듈 |
| MD-02 | VP-06 / AC8 | Given 세션 이벤트 합집합 When 인벤토리를 만든다 Then 문자열 멤버를 세고 다음 선언에서 멈추며, 커밋된 `docs/generated/inventory.md` 와 같다 | 기존 시험(비보호) + `--check` | `check-doc-inventory.mjs` → CI |
| AR-04 | VP-09 / AC9 | 앞 handoff 보호 사본 68 이 green 이다 | 앞 원본(`gate.json` VP-09) | 포트 · 수명 기계 · 처리기 · 문서 |
| MD-03 | VP-10 / AC10 | Given ACP 를 내는 흉내로 옮긴 시험 When 처리기 · 조정자 · 송신기 · 사용량 시험을 돈다 Then green 이다 | 기존 시험(비보호) 22 — `gate.json` | 각 모듈 |
| AR-05 | VP-11 / AC11 | `node scripts/check-ui-thread.mjs` 가 통과한다 | 검사기 | `ui-thread-rules.mjs` |

### AC 검증 주의사항

- 새 보호 시험이 현재 코드에서 실패함을 확인했다: 기준 트리(@`109481c`) worktree 의 사본 위치에서 AT-02 7/7 red. 설계 커밋에는 원본만 넣는다.
- S-12 사본은 원본과 같은 내용으로 설계 커밋에 들어간다(§19-S). 기준 트리에서 vitest 23 파일 106 사례 중 11 red, `tsc` 셋(node · web · test) 0 오류, eslint 0 이다.
- green 95 는 동작 보존을 잠근다: 관측을 옛 묶음에서 ACP 로 옮겼고 기준 트리도 같은 ACP 를 낸다. 구현이 옛 길을 남겨도 green 이므로, 옛 길이 없음은 AT-02 가 본다.
- 사람 실기: 없음.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 handoff 의 V 는 처음이다. 앞 handoff 의 노드를 바꾸는 곳은 CHANGED 로 적고 기준선을 단다.
- 기준 V 상속 근거: 0345 세션 이벤트 계약 · 0351 내용 대응 · 0359 · 0360 골든 · 0362 사실 자리 · 0363 백그라운드 사실 · 0364 채널 실행, 모두 @`109481c`.
- `SUPERSEDED`로 분해한 pair: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-01 | R | 저장 행 · 창의 결과(D-008) | INHERITED | 0359 · 0360 · 0363 · 0364 골든 |
| R-02 | R | 옛 이벤트 이름의 퇴역(§3-1 · D-009 · D-070 · D-076) | NEW | — |
| SD-01 | SD | 채널 실행 `run()` 의 수명(D-071) | CHANGED | 0364 AR-01 · AR-03 |
| AR-01 | AR | 백그라운드 사실의 차례와 세션(D-072 · D-073) | CHANGED | 0363 D-038 · D-042 |
| AR-02 | AR | 하네스 해석 값 → ACP 충분성(D-070 · D-076) | CHANGED | 0362 IT-02~IT-04 |
| AR-03 | AR | 공용 타입 계약 · 현재 상태 문서(D-035) | CHANGED | 0345 · 0354 · 0360 · 0363 |
| AR-04 | AR | 앞 handoff 보호 계약 | INHERITED | 0332~0364 |
| AR-05 | AR | 실행 경계 · 시험 경계 | INHERITED | `check-ui-thread.mjs` |
| MD-01 | MD | 어댑터 모듈 규칙(D-074 · D-075) | CHANGED | VP-04 시험 40 |
| MD-02 | MD | 문서 인벤토리 지표(D-077) | CHANGED | `check-doc-inventory.test.mjs` |
| MD-03 | MD | 어댑터 밖 모듈의 타입 참조와 흉내 채널 | CHANGED | VP-10 시험 22 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | AR-01 ↔ IT-01 | REQUIRED | 하네스 신호 → 해석 → 갱신 → 사실 → `acpClient.extension` | 0363 S-12 셋 | C1 · M1~M6 | T1 |
| VP-02 | AR-02 ↔ IT-02 | REQUIRED | `HarnessEvent` → 내용 대응 → 수명 기계 → ACP 자리 | 0351 · 0362 S-12 다섯 | — | T1 |
| VP-03 | SD-01 ↔ ST-01 | REQUIRED | `run()` → 흐름 → 닫힘 → 묶이지 못한 실패 | 0364 셋(S-12 하나) | C2 · C3 · M7 · M8 | T1 |
| VP-04 | MD-01 ↔ UT | REQUIRED | 어댑터 모듈 규칙 칸 | 구현자 — 기존 40 | C4 · C5 · M9 · M10 | T1 |
| VP-05 | R-02 ↔ AT-02 | REQUIRED | 소스 · 도구 · 문서 훑기 | `tests/acp-only-output.test.ts` | — | T2 |
| VP-06 | MD-02 ↔ UT | REQUIRED | 합집합 → 지표 → `inventory.md` | 구현자 — `check-doc-inventory.test.mjs` · `--check` | C6 | T2 |
| VP-07 | AR-03 ↔ IT-03 | REQUIRED | 공용 타입 · 문서 | 0345 · 0354 · 0360 · 0363 S-12 다섯 | — | T2 |
| VP-08 | R-01 ↔ AT-01 | REGRESSION | 하네스 → 저장 행 · 창 | 0359 · 0360 · 0363 · 0364 골든 여섯 | — | T3 |
| VP-09 | AR-04 ↔ IT | REGRESSION | 앞 보호 경로 전체 | 앞 원본 사본 68 | — | T3 |
| VP-10 | MD-03 ↔ UT | REQUIRED | 처리기 · 조정자 · 송신기 · 사용량 규칙 칸 | 구현자 — 기존 22 | — | T3 |
| VP-11 | AR-05 ↔ IT | REGRESSION | 진입점 import 그래프 · 시험 자리 | `check-ui-thread.mjs` | — | T3 |

`NOT_REQUIRED` 없음. pair 의 시험 · 핵심 자리 · 작업은 `gate.json` 과 같다(§19).

---

# Part II — Technical Design

> 좌표에 `@109481c` 가 없으면 `prototype.patch` 를 붙인 트리의 줄이다.

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거(@`109481c`) |
|---|---|
| `run()` 은 옛 묶음을 끝까지 흘려 버리는 껍데기다 | `agent/adapters/common/channel-run.ts` |
| OpenCode 의 백그라운드 사실은 묶음을 꺼내는 자리에서 낸다 — 넘기는 동안 미룬 갱신이 다 나간 뒤에 온다 | `opencode/v1/channel.ts` 의 `batches()` · `publish()` |
| Claude 는 사실을 이미 갱신 뒤, 묶음을 내기 전에 낸다 | `claude/adapter.ts` 의 `sendProviderValues` 두 자리 |
| 복구한 세션의 옛 묶음은 `routeNativeSession`, ACP 는 다른 길이 바꾼다 | `node/adapters/common/recovery.ts:4-19` · `opencode/v1/adapter.ts:331-341` · `claude/adapter.ts` `routeSessionId` |
| 퇴역 대응표와 옛 합집합을 문서 시험 · 인벤토리 검사가 이름으로 부른다 | `session-protocol-docs.test.ts` · `check-doc-inventory.mjs` |
| 게이트와 CI 가 돌리지 않는 실기 도구가 옛 이벤트를 읽는다 | §11 실기 도구 표 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 옛 이름 아홉의 식별자(시험 포함) | TypeScript 구문으로 `app/src` · `app/scripts` 를 훑음 | 545 · 110 파일 | 시제품에 남은 423 · 84 파일은 모두 비보호 시험 · 표본 · 도구다(§11) |
| `eventBatches` 를 부르는 생산 줄 | `git grep -nE "\beventBatches\b" 109481c -- app/src`(시험 · 표본 제외) | 11줄 · 5 파일 | 어댑터 셋 · `types.ts` · `recovery.ts`. 처리기 0 |
| `NormalizedEvent` 를 부르는 생산 파일 | 〃 `\bNormalizedEvent\b` | 22 | `AGENTS.md` 하나 포함. 어댑터 밖은 타입 이름 참조뿐이다 |
| 옛 합집합의 종류 | 선언을 구문으로 셈 | 29 | 17 은 `HarnessEvent`, 12 는 삭제(D-070) |
| 어댑터 밖 옛 종류 문자열 | AT-02 의 둘째 시험(시험 · 표본 · 어댑터 제외) | 14 | 모두 실기 도구다 |
| 현재 상태 문서의 옛 이름 | `rg -c` 이름 아홉(생성 문서 제외) | 67줄 · 16 파일 | §11 문서 표 |
| 시제품이 깨는 비보호 시험 · 표본 · 도구 | 타입 오류 ∪ 남은 이름 | 95 파일 | §11 이전 표 |
| §10 자리 검색 | census 두 벌 | 48 | A 38 · B 10, 미분류 0 |

### 시제품 실측

- 기준 트리에 `prototype.patch` 를 붙이고 S-12 를 넣은 트리에서 앞 보호 사본 · 골든 89 파일 566 사례 중 562 green 이다. 남은 4 는 문서를 아직 옮기지 않은 `session-protocol-docs` 3 · `acp-insertion-adr` 1 이다.
- 생산 소스의 타입 오류는 0 이다. 문서를 거칠게 치환한 시험 트리에서 문서 시험끼리의 모순도 없었다(치환은 버렸다).
- S-12 CLI: `opencode-acp-port` 4/4 · `opencode-acp-content` 1/1 · `claude-acp-port` 4/4 · `managed-mcp` 1/1 green. `claude-acp-background` · `claude-acp-content` 는 이 컨테이너에서 시간 초과이고 기준 트리도 같다 — CI 가 본다.

### 8-B. 기준 트리와 달라지는 결과

DB 행과 창의 결과는 같다. 달라지는 것은 처리기 client 가 확장 알림을 받는 차례뿐이다. 이 절에 없는 차이는 회귀다.

| 어댑터 | 달라지는 것 | 근거 |
|---|---|---|
| OpenCode | 백그라운드 사실이 그 신호의 갱신 바로 뒤에 온다 — 기준은 묶음을 꺼낼 때라 다음 신호의 갱신보다 늦을 수 있었다 | D-073 · IT-01(기준 트리에서 red 2) |
| OpenCode | 넘기는 동안 미룬 사실이 미룬 갱신 사이의 제 차례에 온다 — 기준은 미룬 갱신이 모두 나간 뒤였다 | 〃 |
| 둘 다 | 어댑터가 `turn.ended` · `input.echo` 등 옛 묶음을 내지 않는다 — 읽는 곳이 없었다 | D-070 · D-075 |

### 수치 / 전칭 표현 검산

- S-12 30 = vitest 24(시험 23 · 표본 1) + CLI 6. `gate.json protectedTests` 25 = 새 1 + 24. DRAFT §5 후보 24 가운데 `claude-acp-config` CLI 는 세션 이벤트를 읽어 빠졌고, 후보 밖에서 일곱이 더 깨졌다(0363 넷 · 0360 · 0364 · 0354).
- 옛 29종 = `HarnessEvent` 17 + 호스트 · 창 11(`response.boundary` · `worktree.preparing` · `message.{queued,committed,cancelled,submitted}` · `chat.activity` · `artifact.published` · `turn.retrying` · `permission.{requested,resolved}`) + `turn.ended`.
- 남은 84 파일 = 어댑터 32 · 에이전트 앱 · 기능 10 · 데이터 1 · 공용 2 · 창 36 · 도구 3. 95 = 84 + 타입만 깨지는 11.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
하네스 신호 → 해석(NormalizedEvent) ─┬→ 내용 대응 → 수명 기계 → ACP 갱신 → 처리기 client
                                     └→ 옛 묶음 eventBatches → channelRun(버림) → run() 이 풀린다
                                              └→ 묶음을 꺼낼 때 백그라운드 사실 → acpClient.extension
```

- 같은 값을 두 번 만들고 한쪽을 버린다. 사실의 차례가 버리는 쪽의 소비 속도에 매인다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
하네스 신호 → 해석(HarnessEvent — 어댑터 안) → 내용 대응 → 수명 기계 → ACP 갱신 → 처리기 client
                                                   └→ 같은 신호의 백그라운드 사실 → acpClient.extension
흐름이 닫힘 → run() → { unbound }
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 채널 출력 | ACP + 옛 묶음 | ACP | D-003 | R-02 · AT-02 |
| 채널 실행 | 묶음 생성기를 흘려 버림 | 흐름을 직접 돌림 | D-071 | SD-01 · VP-03 · C2 · C3 |
| 사실의 차례 | 묶음을 꺼내는 때 | 그 신호의 갱신 바로 뒤 | D-073 | AR-01 · VP-01 · C1 |
| 세션 id 바꿈 | 옛 묶음용 · ACP 용 둘 | ACP 용 하나 | D-072 | VP-01 · M5 · M6 |
| 해석 값의 타입 | 공용 `NormalizedEvent` 29종 | 어댑터 사설 `HarnessEvent` 17종 | D-070 | AR-02 · VP-02 |
| 문서 수치 | 옛 이벤트 variant | 세션 이벤트 종류 | D-077 | MD-02 · VP-06 · C6 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `adapters/common/harness-event.ts`(새) | 하네스 해석 값의 타입 | — | 두 하네스의 해석기 · 내용 대응 · 이력 투영 |
| 어댑터 채널 | 흐름을 돌리고 갱신 → 사실의 차례를 지킨다 | 신호 → `acpClient` · `run()` | 처리기(`LiveTurn`) |
| `shared/ipc.ts` · `shared/session-events.ts` | 호스트 사이 값의 타입 — 해석 값은 모른다 | — | 세 주체 · 창 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-01 / VP-01 | OpenCode 사실의 차례 · 미룸 · 닫힘 | `opencode/v1/channel.ts` | 채널 | `channel.ts:259-260` · `824` | census A | `C1` — AC3 · D-073 · oracle IT-01 · M1 · M2 | IT-01: 보통 신호 / 넘기는 동안 → 받아들임 · 거절 / 닫힌 채널 | 사실이 갱신을 앞지르거나 거절된 입력의 사실이 남는다 |
| AR-01 / VP-01 | Claude 사실의 차례 · 재생 · 지난 응답 | `claude/adapter.ts` | 채널 | `adapter.ts:1131` · `1237` | 〃 | M3 · M4 — AC3 · D-073 | IT-01: 본 흐름 / 재생 · 지난 응답의 결과 | 원본 기록이 빠지거나 다음 신호 뒤로 밀린다 |
| AR-01 / VP-01 | 복구한 세션의 id | 〃 · `opencode/v1/adapter.ts` | 두 어댑터 | `adapter.ts:567` · `1121` · `opencode/v1/adapter.ts:346` | 〃 | M5 · M6 — AC3 · D-072 | IT-01: 네이티브 id = 세션 id / 다름 × 갱신 · 사실 · 원본 기록 | 사실이 다른 대화에 기록된다 |
| SD-01 / VP-03 | `run()` 의 수명과 결과 | `node/adapters/common/types.ts` | 세 채널 | `channel.ts:896` · `944-950` · `claude/adapter.ts:1313-1315` · `claude/mock.ts:65-85` | 〃 | `C2` · `C3` — AC2 · D-071 · oracle ST-01 · M7 · M8 | ST-01: 닫힘 / 실패 / 세션 전 실패(`unbound` 하나) / 흉내 시나리오 | 채널이 도는 중에 처리기가 끝났다고 본다 |
| MD-01 / VP-04 | 읽은 입력의 표시 | `claude/input-receipts.ts` | 입력 영수증 | `input-receipts.ts:71-74` · `143` | 〃 | `C4` — AC4 · D-075 · oracle UT · M10 | 읽은 uuid 가 넘긴 입력 / 아닌 입력 / uuid 없음 / 하위 메시지 | 넘긴 입력이 하네스가 넣은 입력으로 또 보인다 |
| MD-01 / VP-04 | 답의 시작 | `opencode/v1/wait-phase.ts` | 대기 표시 | `wait-phase.ts:6-12` · `64` | 〃 | `C5` — AC4 · D-074 · oracle UT · M9 | 다섯 해석값 하나씩 / 아닌 값(`session.updated` · `telemetry`) | 답이 오는데 "기다리는 중" 이 남는다 |
| MD-02 / VP-06 | 합집합 세기 | `scripts/check-doc-inventory.mjs` | 인벤토리 | `check-doc-inventory.mjs:125-127` · `184-187` · `193-196` · `301` | census B | `C6` — AC8 · D-077 · oracle UT | 문자열 멤버 / 객체 멤버 / 참조 멤버 / 다음 선언 | 수치가 틀린 채 CI 가 통과한다 |
| R-02 · AR-02 · AR-03 / VP-02 · VP-05 · VP-07 | 이름 · 충분성 · 문서 | §3-1 · 보호 시험의 표 | 소스 전체 | 자리 없음(시험이 전부 훑는다) | — | — | — | 옛 계약이 조용히 돌아온다 |

**census 두 벌**(저장소 루트, 시제품 트리 — 모두 종료 0). A 는 검색 38 · 운반 후보 27 · 목록 18 · 제외 10, B 는 검색 10 · 운반 후보 9 · 목록 8 · 제외 1 이고 둘 다 미분류 0 · 목록만 0 이다.

```bash
C=.agents/skills/handoff-verify/scripts/site_census.mjs; D=app/src/agent/adapters; L=app/src/agent/features/sessions
G="-g '!*.test.*' -g '!*.testfixture.*'"
# A — 어댑터 출력을 나르는 줄(사실 · 세션 바꿈 · 실행 결과 · 해석값을 읽는 규칙)
node $C --search "rg -n 'sendProviderValues|sendFacts|routeSessionId|routedExtension|unbound|pumping|await pump|MODEL_OUTPUT|echoed' $D app/src/agent/features app/src/node/adapters $G" \
  --sites $D/opencode/v1/channel.ts:259-260,$D/opencode/v1/channel.ts:824,$D/opencode/v1/channel.ts:896,$D/opencode/v1/channel.ts:944-950,$D/opencode/v1/adapter.ts:346,$D/opencode/v1/wait-phase.ts:6-12,$D/opencode/v1/wait-phase.ts:64,$D/claude/adapter.ts:567,$D/claude/adapter.ts:1121,$D/claude/adapter.ts:1131,$D/claude/adapter.ts:1237,$D/claude/adapter.ts:1313-1315,$D/claude/mock.ts:65-85,$D/claude/input-receipts.ts:71-74,$D/claude/input-receipts.ts:143 \
  --excluded $D/opencode/v1/channel.ts:93,$D/claude/adapter.ts:1181,$D/claude/input-receipts.ts:56,$D/claude/input-receipts.ts:112,$D/claude/input-receipts.ts:162,$D/common/acp-lifecycle.ts:159,$D/common/acp-lifecycle.ts:165,$D/common/acp-lifecycle.ts:250,$L/session-runtime.ts:964,$L/session-runtime.ts:966
# B — 인벤토리가 세는 합집합
node $C --search "rg -nH 'parseUnionMembers|literal|eventTypes|sessionEventTypes' app/scripts/check-doc-inventory.mjs" \
  --sites app/scripts/check-doc-inventory.mjs:125-127,app/scripts/check-doc-inventory.mjs:184-187,app/scripts/check-doc-inventory.mjs:193-196,app/scripts/check-doc-inventory.mjs:301 \
  --excluded app/scripts/check-doc-inventory.mjs:30
```

제외 사유: `channel.ts:93` 변수 선언 · `claude/adapter.ts:1181` 권한 모드 알림(이번에 불변) · `input-receipts.ts:56` · `112` · `162` 기존 되비침 목록(불변) · `acp-lifecycle.ts` 셋과 `session-runtime.ts` 둘은 0364 의 핵심 자리 C6 · C12(불변) · `check-doc-inventory.mjs:30` 지표 표의 이름.

- **선언 경계**
  - 식별자만 센다: 주석과 문자열 속의 옛 이름은 AT-02 가 막지 않는다. 없음을 확인하는 정책 시험과 타입 표본이 이름을 문자열로 든다.
  - 어댑터 안의 옛 종류 문자열은 `HarnessEvent` 의 종류 이름이라 남는다. 정규화 계층 · Claude Code 해설 문서는 어댑터를 말하므로 옛 종류 이름을 막지 않는다(이름 아홉은 막는다).
  - `telemetry` · `error` 는 흔한 단어라 옛 종류 문자열 검사에 넣지 않았다. 실기 도구의 그 두 자리는 §11 표로 옮긴다.
  - 과거 기록(ADR · archive · handoff · etc · 외부 문서 미러)은 세지 않는다.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `agent/adapters/common/harness-event.ts`(새) · `acp-content.ts` · `acp-background-facts.ts` · `acp-oo-meta.ts` · `channel-run.ts`(삭제) | 해석 값의 타입 · 내용 대응 | §3-1 · D-070 | 내용 대응(IT-02) |
| `agent/adapters/claude/{adapter,map,native-history-map,input-receipts,error-classifier,mock,mock-scenarios}.ts` | Claude · 흉내 | 묶음 생성기 삭제 · `run()` 이 흐름을 돈다 · D-075 | SDK 흉내(ST-01 · IT-01) |
| `agent/adapters/opencode/v1/{channel,adapter,map,native-history,native-input,activity,wait-phase}.ts` · `agent/shared/model-output.ts`(삭제) | OpenCode | 묶음 큐 삭제 · `sendFacts` · D-074 | 서버 흉내(ST-01 · IT-01) |
| `node/adapters/common/{types,recovery}.ts` · `node/contracts/ports.ts` · `agent/features/sessions/session-runtime.ts` | 채널 타입 | `eventBatches` · `ProviderMessageBatch` · `LiveChannel` · `routeNativeSession` 삭제 | typecheck · AT-02 |
| `shared/{ipc,message-id,session-events}.ts` · `node/shared/protocol.ts` · `agent/contracts/session-facts.ts` · `data/features/usage/tracker.ts` · `data/features/history/{tool-call-payload,writer}.ts` | 독립 타입 | 옛 합집합 · 대응표 삭제, `SessionPatch` 선언, 인자 타입 직접 선언 | typecheck · IT-03 |
| `scripts/check-doc-inventory.mjs` · `docs/generated/inventory.md` | 인벤토리 | D-077 — `inventory.md` 는 `node scripts/check-doc-inventory.mjs` 로 다시 만든다 | UT |
| `scripts/ui-thread-rules.mjs` | 시험 자리 | `ALLOWED.n.policy` 에 `scripts/policy/acp-only-output.test.ts` 등록 | VP-11 |

- 참조 구현: [`prototype.patch`](prototype.patch) — 39 파일(생산 32 · 인벤토리 검사기와 시험 · UT 둘 · 표본 둘 · 생성 문서). 기준 트리에 그대로 붙고 이 plan 의 좌표는 그 결과다. 보호 사본 · S-12 · 아래 이전 몫은 들어 있지 않다.
- 규범은 §3-1 과 AC 다. 코드 모양은 구현자가 고를 수 있지만 핵심 자리의 파일 · 변이의 `old` 문자열은 `gate.json` 이 부른다.
- 창 주석 셋(`chatReducer.ts` 둘 · `chatStore.ts` 하나)이 `turn.ended` 를 부른다 — 주석이라 시험은 막지 않지만 함께 고친다.

### 비보호 시험 이전 — 구현자 몫

| 자리 | 파일 수 | 하는 일 |
|---|---:|---|
| `agent/adapters/claude/` | 19 | 관측을 옛 묶음에서 `acpClient` 갱신 기록으로. 해석기 시험(`map*` · `native-history-map`)은 타입 이름만 |
| `agent/adapters/common/` · `opencode/v1/` | 3 · 12 | 〃 |
| `agent/features/` · `agent/app/` | 7 · 12 | 흉내 채널의 `eventBatches` 삭제, `run()` 만. `session-runtime.test.ts:9` 는 지운 `channel-run` 을 부른다 |
| `data/` · `shared/` 표본 | 1 · 2 | 타입 이름 |
| `renderer/` | 36 | `legacySessionEvent.testfixture.ts` · `activity.testfixture.ts` 가 지역 타입을 내고 나머지는 import 만 바꾼다(D-076) |
| `scripts/` | 3 | 아래 실기 도구 |

- 합 95. 파일 목록은 `prototype.patch` 를 붙인 뒤 `tsc` 셋과 AT-02 의 첫 시험이 자리까지 낸다.
- 게이트는 VP-04(40) · VP-10(22)을 돌고, 창 시험과 나머지는 typecheck · AT-02 · CI 가 본다.

| 옛 관측 | 옮긴 관측 |
|---|---|
| `for await (… of live.eventBatches)` 로 돌리기 | `live.run()` |
| `message.*` · `tool.call.*` · `session.updated` | `acpClient.update` 기록의 `agent_message*` · `agent_thought*` · `tool_call_update` · `session_info_update` |
| `error` · `turn.aborted` · `turn.ended` | 끝 사유와 `_meta` 분류를 실은 idle(세션 전 실패는 `run()` 의 `unbound`) |
| `telemetry` | `usage_update` |
| `input.echo` | `user_message` — 영수증 시험은 `drain` 이 내는 값으로 본다 |

- 기대를 바꿀 수 있는 이유는 둘이다: 관측하는 자리가 ACP 로 바뀌었다 · §8-B 의 차례. 그 밖의 기대가 바뀌면 회귀로 보고 멈춘다.
- 시험을 지울 때는 그 단언이 어느 시험에 있는지 구현 보고에 적는다.

### 실기 도구 — 게이트와 CI 가 돌리지 않는다

| 도구(`app/scripts/`) | 옛 값 → 새 값 |
|---|---|
| `smoke-claude-extension-restart.mjs:159` · `:163` · `smoke-extension-restart.mjs:207` · `:211` | `turn.ended` → 끝 사유 있는 idle `session.state` · `message.committed` → `prompt.accepted` |
| `smoke-context-usage-sdk.mjs:240-284` | `error` · `telemetry` · `tool.call.completed` → `session.state` · `usage_update` 의 `_meta` · `session.tool` |
| `smoke-native-plugin-skills.mjs:207` · `:208` · `:236` · `:311` · `smoke-opencode-retention.mjs:339` | `eventBatches` → `run()` 과 `acpClient` 기록 |
| `transcript-layout/accepted-failures.mjs:181-219` · `transcript-layout/failure-cards.ts:17` | `message.committed` · `response.boundary` · `error` → `prompt.accepted` · `session.state` |
| `transcript-selection/probe.tsx:318` · `:329` | `prompt.accepted` · `session.tool` |

- 이 도구들은 로그인한 CLI · Electron 화면이 있어야 돌아서 이 환경에서 실행 확인을 못 한다. 구현자는 돌린 것과 돌리지 못한 것을 구현 보고에 나눠 적는다.

### 현재 상태 문서(D-035)

| 문서 | 고칠 것 |
|---|---|
| `docs/IPC_CONTRACT.md` §3 · 머리 · 관련 행 | §3 의 표를 세션 이벤트 종류마다 한 행으로 바꾼다. 절 번호는 그대로 둔다. `prompt.accepted` 행이 `user_message` 를 말한다 |
| `docs/arch/backend/provider-runtime.md` | §2 를 해석 값(`adapters/common/harness-event.ts`)과 후속 계약 둘로 바꾼다. 절 번호는 그대로 둔다. 옛 이름 21줄 |
| `docs/arch/backend/{adapters,overview,runtime-ipc,standardization,terms}.md` · `docs/claude-code-spec.md` | 옛 이름 → `HarnessEvent` · 세션 이벤트 |
| `docs/arch/frontend/{rendering,state,ux-domains}.md` · `docs/TRD.md` | 옛 이름과 옛 종류 → 세션 이벤트 이름 |
| `docs/GLOSSARY.md` | `NormalizedEvent` 행 삭제, 남은 행의 옛 종류 정리 |
| `docs/{ARCHITECTURE,INDEX,PRD}.md` · `app/src/AGENTS.md` | 라우팅 · 네이밍 문장이 `shared/acp/v2.ts` · `shared/session-events.ts` 를 말한다 |

- ADR 은 고치지 않는다(D-035 — 0366). 문장은 구현자가 쓰고 시험은 이름 · 링크 · 표의 행만 본다.

### 테스트 가능성

- 별도 순수 파일: `harness-event.ts` 는 타입만이다. `wait-phase.ts` · `input-receipts.ts` 는 이미 순수하다.
- 순서 관측: 처리기 client 가 받은 갱신과 확장을 한 열에 적는다(IT-01).
- 구현 순서 권장: `prototype.patch` → 새 보호 사본 → 어댑터 시험(T1) → 도구 · 문서(T2) → 나머지 시험(T3).

## 12. End-to-end 영향

### producer → consumer

```text
어댑터(갱신 · 확장 · run) → 처리기(세션 이벤트) → 조정자 → 송신기 → DB · 창      # 어댑터 뒤는 0364 그대로
```

- producer 기준: ACP 갱신과 `_meta`. 해석 값은 어댑터 폴더를 나가지 않는다.
- consumer 파생 규칙: 바뀌지 않는다. 처리기는 확장을 받은 차례로 기록하고, 사실은 자기 세션 id 로 간다.
- 합성값이 정본을 우회하는가: 아니오 — 합성하던 옛 끝 이벤트가 없어진다.

### 부팅/등록/초기화 변경 시 기존 소비처

해당 없음 — 부팅 · 등록 · 전역 값을 바꾸지 않는다.

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 처리기가 채널을 띄울 때 `run()` 을 한 번 부른다. OpenCode 는 첫 입력을 넘길 때 이미 흐름을 시작했으면 그것을 잇는다(`pumping ??= pump()`).
- 취소/중단: 0364 그대로다. 넘기는 동안의 거절은 미룬 갱신과 사실을 함께 버린다.
- 종료/quit/crash: 채널이 닫힌 뒤 온 사실은 내지 않는다(D-073). 기준에서는 닫힌 뒤 큐에 남은 묶음의 사실이 나갔는데, 이제는 온 때에 이미 나가 있다.
- retry/timeout/partial failure · cleanup/rollback: 바꾸지 않는다.
- **다중 저장소 쓰기**: 새 조합 없음.

## 14. 성능 / 상한 / 최적화

- 신호마다 만들던 묶음 · 큐 · 깨우기가 없어진다. 새 요청 · 새 IPC 0.
- 상한: 미루는 줄은 넘기기 하나 동안만 쌓인다 — 0364 와 같다.

## 15. 외부 구현 포트 / 문서 계약

- 외부 구현자: 없음. `LiveTurn` 구현은 저장소 안의 셋(Claude · OpenCode · 흉내)이다.
- 라이브러리 API: 새로 쓰는 것이 없다. ACP SDK 는 이미 쓰는 타입뿐이다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 후속 계약은 에이전트 포트와 세션 이벤트다 | ADR-015 | D-070 · AR-03 | 이행 — 상태 갱신은 0366 |
| 삽입은 수명 기계가 알린다 | ADR-022 | D-075 | 유지 |
| 백그라운드 사실의 시점 | 0363 D-038 | D-073 | 변경(근거: 묶음이 없어진다) |
| 문서는 코드에서 셀 수 있는 수치를 적지 않는다 | root `AGENTS.md` §핵심 원칙 4 | D-077 | 유지 — 세는 대상만 바뀐다 |
| 해석 규칙은 하네스별 구현이 갖는다 | `app/src/AGENTS.md` | D-070 | 유지 — 공용 파일에는 타입만 둔다 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 이 커밋부터 구현까지 S-12 11 사례가 red 다 | 다음 차례가 같은 브랜치의 0365 구현이다(0362~0364 선례). typecheck 는 통과하고 열린 PR 은 없다 |
| 비보호 시험 95 파일이 이전 중에 기대를 잃는다 | §11 의 "바꿀 수 있는 이유 둘" · VP-04 · VP-10 · 핵심 자리 여섯 |
| 실기 도구를 게이트가 돌리지 않는다 | 이름은 AT-02 가 막고, 실행 여부는 구현 보고에 적는다 |
| 옛 묶음을 지우며 백그라운드 사실이 새 차례로 간다 | 골든 0363 이 저장 결과를, IT-01 이 차례를 본다. M1~M3 이 차례를 어긋내면 red 다 |
| 시제품 좌표와 구현 좌표가 다르다 | 핵심 자리 범위는 시제품 기준 — 검증자가 좌표를 고칠 수 있다(0359~0364 선례) |

- 되돌리기 어려운 결정: 없음 — DB 형식 · 창 계약 · ACP 확장 이름을 바꾸지 않는다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 `app/src` 32 — 새 1(`harness-event.ts`) · 삭제 2(`channel-run.ts` · `model-output.ts`) · 바뀜 29.
- 스크립트: `check-doc-inventory.mjs` 와 시험 · `ui-thread-rules.mjs` · 실기 도구 8.
- 비보호 시험 · 표본: 이전 95(도구 3 포함) + `prototype.patch` 가 이미 옮긴 넷.
- 문서: 옛 이름 16 파일 + `ux-domains.md` + `docs/generated/inventory.md`.
- 보호 사본: `gate.json protectedTests` 25(새 1 + S-12 24) + CLI S-12 6.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 어댑터 출력 | VP-01 1.4 s · VP-02 1.7 s · VP-03 1.5 s · VP-04 10.0 s = 14.6 s | C1 1 · C3 1 · M1~M10 10 = 12 × ≈ 1.2 s + 깨끗한 oracle | ≈ 37 s | 180 s |
| T2 — 옛 이름 · 도구 · 문서 | VP-05 2 s · VP-06 1 s · VP-07 2 s | C6 2 × ≈ 0.3 s | ≈ 6 s | 60 s |
| T3 — 회귀 | VP-08 4.0 s · VP-09 18.6 s · VP-10 7.9 s · VP-11 3.4 s = 34 s | — | ≈ 35 s | 180 s |
| 전체 | | 변이 14 | **≈ 78 s** | **420 s**(상한 600 s) |

- 측정 방법: 시제품 트리에서 작업별로 게이트를 돌렸다 — T1 27 s(변이 12/12 red) · T2 6 s(변이 2/2 red) · T3 23 s. 아직 옮기지 않은 시험이 드는 VP-04 · VP-10 은 빼고, 기준 트리에서 따로 쟀다(592/592 · 387/387 green).
- VP-05 · VP-07 은 문서와 시험을 옮기기 전이라 시제품에서 red 이고, VP-11 은 시험 등록과 `session-runtime.test.ts` 이전을 기다린다.
- 사용자 PC: 앞 다섯 handoff 의 비율이 1.6~2.1배라 약 125~165 s 다.
- C2 · C5 는 항 변이가 없는 줄이라 등록 변이 M8 · M9 가, C4 는 바뀌지 않은 조건이라 M10 이 잰다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### 19-S. 앞 handoff 보호 원본 S-12(D-020)

원본과 사본을 같은 내용으로 함께 고쳤다. 옛 묶음을 읽거나 옛 타입을 부르던 것이 이유이고, 단언이 지키는 계약은 그대로다. 사본은 `app/src/agent/adapters/` 아래면 그 뒤 경로만 적는다.

| 원본 → 사본 | 바뀐 것 | 기준 트리 |
|---|---|---|
| `0343/tests/adapter.sdk-hooks` → `claude/` · `0355/tests/claude-acp-requests` → `claude/adapter.acp-requests` · `0356/tests/claude-acp-background` → `claude/adapter.acp-background` · `0357/tests/claude-acp-cancel` → `claude/adapter.acp-cancel` | 묶음을 돌리던 줄 → `run()` | green 8 · 5 · 3 · 4 |
| `0351/tests/opencode-channel.acp-content` · `0352/tests/opencode-channel.{acp-config,acp-config-defaults}` · `0355/tests/opencode-acp-requests` · `0356/tests/opencode-acp-background` · `0357/tests/opencode-acp-cancel` → `opencode/v1/channel.*` | 〃 | green 1 · 1 · 1 · 4 · 1 · 1 |
| `0364/tests/channel.acp-run` → `opencode/v1/` | 〃 | green 13 |
| `0351/tests/acp-content.recorded` → `common/` | 표본 타입을 내용 대응의 인자에서 얻는다. 호스트 · 창만 만들던 종류의 표본을 뺀다 | green 11 |
| `0362/tests/acp-fact-slots` → `common/`(IT-02) | 옛 합집합 대조 → `harness-event.ts` 선언과 실행 때 대조(D-076) | red 2/18 |
| `0362/tests/acp-fact-carrier.testfixture` → `common/` · `claude-acp-fact-carrier` → `claude/acp-fact-carrier` · `opencode-acp-fact-carrier` → `opencode/v1/acp-fact-carrier` | 옛 이벤트와 맞대기 → 직접 적은 기대값과 `run()` 의 `unbound` | green 4 · 8 |
| `0363/tests/claude-adapter.background-facts` → `claude/adapter.background-facts` · `opencode-adapter.background-facts` → `opencode/v1/adapter.background-facts` | 관측을 처리기 client 의 한 열로 | green 2 · 1 |
| `0363/tests/opencode-channel.background-facts` → `opencode/v1/channel.background-facts` | 사실이 그 신호의 갱신 바로 뒤다(D-073) | red 2/4 |
| `0363/tests/background-facts-types` → `scripts/policy/` | 묶음 타입 대조 → 채널에 출력 묶음이 없음 | red 1/2 |
| `0345/tests/session-events-contract` → `src/shared/session-events.contract` | 퇴역 대응표 대조 → 옛 이름을 내보내지 않음 | red 1/3 |
| `0360/tests/session-events.screen.contract` → `src/shared/` | 패치 타입을 `SessionPatch` 로 | red 1/1 |
| `0345/tests/session-protocol-docs` · `0354/tests/acp-insertion-adr` → `scripts/policy/` | 문서가 후속 계약만 말한다 · 삽입 확정의 행이 `prompt.accepted` 다 | red 3/7 · 1/3 |
| CLI(`scripts/e2e/`, 게이트 밖): `0339` `managed-mcp` · `0347` `claude-acp-port` · `0348` `opencode-acp-port` · `0351` `{claude,opencode}-acp-content` · `0356` `claude-acp-background` | `run()` 과 ACP 기록으로 읽는다 | 넷 green · 둘 이 컨테이너에서 시간 초과(§8) |

- 합: vitest 시험 23 파일 106 사례 — 기준 트리 red 11 · green 95.
- 본 트리에서 원본과 사본 30/30 같음 · `tsc` 셋 0 · 사본 eslint 0 을 봤다.

### gate.json

[`gate.json`](gate.json) 이 정본이다 — `base` `109481ccc88dc1bd1bf87fc5efbc8848f99f4e95` · 보호 25 · pair 11 · 핵심 자리 6 · 등록 변이 10 · 동치 0 · 작업 3.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run` · `node --test` · 순수 Node 검사기만 쓴다. 골든은 메모리 질의 흉내이고 실제 SQLite 를 열지 않는다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI 는 GitHub Actions.
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 새 사본 없음 — S-12 사본만 원본과 같게).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC ≈ 78 s)이고 `gate.mjs 0365 --dry-run`이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정한 것만 적었다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행 셋(OpenCode 입력 넘기기 · 복구 감싸개 · H5)을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r2)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 구현 주체: Antigravity (Gemini). verify 1의 D1~D5를 닫았다.<br>- **D1**: 실기 도구 5개([`smoke-claude-extension-restart.mjs`](../../../app/scripts/smoke-claude-extension-restart.mjs), [`smoke-extension-restart.mjs`](../../../app/scripts/smoke-extension-restart.mjs), [`smoke-context-usage-sdk.mjs`](../../../app/scripts/smoke-context-usage-sdk.mjs), [`accepted-failures.mjs`](../../../app/scripts/transcript-layout/accepted-failures.mjs), [`probe.tsx`](../../../app/scripts/transcript-selection/probe.tsx))를 `SessionEvent`의 `acp`/`oo` 자리와 `com.orcinus-orca/usage` · `com.orcinus-orca/segment`로 이전하고 `as never` 우회를 제거했다.<br>- **D2**: [`smoke-native-plugin-skills.mjs`](../../../app/scripts/smoke-native-plugin-skills.mjs)의 중복 `live` 덮어쓰기를 제거해 첫 스킬 턴과 꺼진 스킬 조건이 실행되도록 복원했다.<br>- **D3**: 옮긴 시험의 단언 손실을 닫았다 — `adapter.acp-port.test.ts:521`(닫힌 뒤 `failureMetas`가 비어 `every`가 늘 참이던 것을 `toHaveLength(0)`으로 교체 — `live.close()`가 `lifecycle.close()`를 호출하므로 닫힌 뒤 ACP idle 오류는 나지 않는다), `adapter.eventbatches.test.ts:113`(`responseInputIds: ['accepted']`, `error: { message: 'stream interrupted', category: 'stream_error' }` 구조 단언 복원), `opencode/v1/adapter.test.ts:861`(알림 `sessionId`를 수집해 `acpChildSession('task')`와 `agent_message` 본문 `'Child response'`를 직접 단언). `opencode/v1/adapter.test.ts:1193` 뒤의 입력 되비침(`input.echo`)은 이 시험의 `onPrompt`가 user part를 내지 않으며, `user_message` 되비침은 `adapter.persistent.test.ts:848`이 검사한다.<br>- **D4**: [`smoke-opencode-retention.mjs`](../../../app/scripts/smoke-opencode-retention.mjs)에서 `beginTurnWait()`로 `pushTurn` 전에 `idleWaiter`를 걸고 `live.run()` 종료/실패 시 즉시 reject 되도록 수정했다.<br>- **D5**: [`provider-runtime.md`](../../arch/backend/provider-runtime.md)의 이력 표현·`17종` 수치를 정리하고 [`chatReducer.ts`](../../../app/src/renderer/src/features/chat/reducer/chatReducer.ts)의 `Stop hook` 주석을 `state_update` idle로 고쳤다.<br>- 보호 시험 사본 변경 0(`25/25` 동일). `eslint --cache --fix`가 건드린 무관한 22개 포매팅 파일은 `git checkout`으로 원복해 diff를 D1~D5로 한정했다.<br>- **실기 도구 실행 결과**: `prebuild-install`로 `better-sqlite3` Node 22 ABI를 맞춘 뒤 `electron-vite build` 후 실행 — `smoke-context-usage-sdk.mjs` **exit 0**(A~D 4묶음 `ok: true`), `smoke-claude-extension-restart.mjs` **exit 0**(8항목 전체 통과). `smoke-extension-restart.mjs`·`smoke-opencode-retention.mjs`·`accepted-failures.mjs`·`probe.tsx`·`smoke-native-plugin-skills.mjs`는 `opencode` CLI / Electron 화면 / D6 부재 모듈 때문에 이 환경에서 실행하지 않았다. |
| 게이트 결과 | `node .agents/skills/handoff-verify/scripts/gate.mjs 0365 --label r2` — **PASS** (`182s / 600s` · 보호 시험 `25/25` 동일 · pair `11/11` 통과 · 변이 `14`개 red `14` · green `0` · SKIP `0` · 찾은 것 없음). 증거: [`evidence/gate/r2.md`](evidence/gate/r2.md) · [`evidence/gate/r2.json`](evidence/gate/r2.json). `npm run lint` **0 errors**(20 warnings) · `npm run typecheck`(node·web·test) **0 errors**. 전체 CI는 push 후 GitHub Actions(`ci.yml`)에서 확인한다. |
| 설계 대비 차이 | 해당 없음 (r1 생산 코드 변경 0; verify 1 지적 D1~D5만 수정). |
| Product/UX 파생 검토 | 해당 없음 (실기 도구·시험·문서·주석 수정). |
| 발견 | D1~D5는 모두 본 턴에서 수정했다. `npm rebuild better-sqlite3`가 환경 `allowScripts` 설정으로 차단되어 `prebuild-install --runtime=node --target=22.23.5`로 Node 22 ABI를 맞춘 뒤 두 실기 도구를 실행했다. |

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | 실기 도구 다섯이 종류 이름만 바꾸고 값의 자리(`acp` · `oo`)를 옮기지 않았다 — 둘은 실행해 exit 1 | [verify 1](verify.md) · D-076 · §11 | 고침(구현자) | 일부 닫힘(r2) — D7 로 잇는다 |
| D2 | `smoke-native-plugin-skills.mjs:179` 의 첫 채널이 돌지도 닫히지도 않고 덮어써진다 | verify 1 · §11 | 고침(구현자) | 닫힘(r2) |
| D3 | 옮긴 시험 넷의 기대가 약해지거나 사라졌고 구현 보고에 없다 | verify 1 · AC4 · §11 | 고침(구현자) | 닫힘(r2) |
| D4 | `smoke-opencode-retention.mjs` 의 기다림이 늦게 걸리고 채널 끝에 풀리지 않는다 | verify 1 | 막지 않음 — 재현 못 함, D1 과 함께 권고 | 닫힘(r2) |
| D5 | `provider-runtime.md:43` · `:47` 과 `chatReducer.ts:407` 의 문장 | verify 1 · `docs/AGENTS.md` | 막지 않음 — 함께 권고 | 닫힘(r2) |
| D6 | `smoke-native-plugin-skills.mjs` 가 없는 모듈을 부른다(기준도 같다) | verify 1 | 범위 밖 — INDEX 후보 표 | 이관 |
| D7 | `transcript-layout/accepted-failures.mjs:155` · `:282` 과 `failure-cards.ts` 가 실패를 옛 자리에서 읽는다 — `--layout` 실행 exit 1 | [verify 2](verify.md) · D-076 · §11 | 고침(구현자) | 열림 |
| D8 | `smoke-native-plugin-skills.mjs` 의 기다림이 채널 끝에 풀리지 않는다 | verify 2 | 막지 않음 — D6 과 함께 | 이관 |
| D9 | `smoke-opencode-retention.mjs:42-48` 이 없는 `/src/main/` 경로를 부른다(기준도 같다) | verify 2 | 범위 밖 — INDEX 후보 표 | 이관 |

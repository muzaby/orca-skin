# Plan — 0364-processor-session-events

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 4단계를 다섯으로 나눈 셋째다(0362 D-022). 시리즈 결정 원장은 [0362 plan](../0362-acp-fact-slots/plan.md) §3(D-001~D-036) · [0363 plan](../0363-acp-background-facts/plan.md) §3(D-037~D-045)이고 D-046 부터는 이 plan §3 이 정본이다. 뒤 둘은 plan/DRAFT — [0365](../0365-acp-only-adapter-output/plan.md) · [0366](../0366-acp-sdk-connect/plan.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0364-processor-session-events` |
| 작성자 | Claude Code |
| 일자 | 2026-12-22 |
| 매핑 | H5 4단계 다섯 분할 중 3 — 처리기 · 조정자 · 저장 송신기가 받은 ACP 와 처리기 사실만으로 세션 이벤트를 만들고 짝 장치를 지운다. 동작 보존(달라지는 것은 §8-B 가 전부) · Claude 구현(D-011) |
| 상태 | READY — V1 + ΔV1(verify 1 RETURN_TO_PLAN 정정 · §20) + ΔV2(verify 2 RETURN_TO_PLAN 정정 · §21) |
| V mode | `Baseline V` — 판독 · 처리기 프레임 · 조정자 규칙 · 묶음 키 · 채널 실행은 NEW, 어댑터 · 처리기 · 조정자 · 송신기의 기존 시험은 CHANGED, 앞 보호 사본 · 실행 경계는 INHERITED(REGRESSION) |
| 기준 V | `none`(앞 계약 상속 — 0239 · 0346~0363, 모두 @`5871cdf`) |
| 이번 V revision | `ΔV2` — 결정 D-066 · AC8 · 보호 원본 하나(IT-03) · 등록 변이 M10 · C10 의 인용. 노드 · pair · 핵심 자리의 수는 그대로다<br>앞 revision `ΔV1` — 결정 D-063~D-065 · AC1 · AC6~AC8 · AC11 · 핵심 자리 C10 · C23 · §8 결함 표 · §8-B · 보호 원본 여섯 |
| 유효 V | `V1 + ΔV1 + ΔV2` |
| 기준 커밋 | `5871cdf`(0363 verify 1 PASS) |
| gate | `gate.json` · 보호 시험 `tests/` 11 파일 + 앞 원본 S-12 26(게이트 안 22) · 예산 600초(사용자 PC) · 이 PC 시제품 250 s(ΔV1 · §20) · ΔV2 트리 295 s(§21) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 처리기 · 조정자 · 저장 송신기는 아직 어댑터의 옛 출력 묶음(`eventBatches` 의 `NormalizedEvent`)으로 일한다(`session-runtime.ts:958` · `:1045`). 같은 값을 실은 ACP 갱신은 객체가 같은지로 짝을 찾아 뒤늦게 붙인다(`acp-received.ts`). 0365 가 어댑터 출력을 ACP 하나로 줄이고 0366 이 메시지를 복제하는 SDK 연결로 바꾸려면 이 소비자들이 먼저 ACP 만 읽어야 한다.
- 완료 후 달라지는 것: 처리기가 받은 ACP 갱신 하나마다 세션 이벤트 하나를 만든다. 조정자는 그 위에서 턴의 끝 · 정착 · 재시도를, 송신기는 메시지 묶음 키를 정한다. 어댑터 밖에는 옛 이벤트를 읽거나 만드는 코드가 없고, 개발 모드 흉내 어댑터도 ACP 를 낸다.
- 함께 닫는 기존 결함 넷(이 브랜치에만 있고 `origin/main` `4c5f9ba22` 에는 없다 — §8): prod 디버그 로그의 대화 본문 · 성공으로 남는 거둔 도구 · 저장되지 않는 Work 빈 실패 · 저장되지 않는 OpenCode 사용량(ΔV1 에서 확인).
- 성공 한 문장: 같은 하네스 입력에서 DB 행과 새 대화 창의 결과가 §8-B 에 적은 것 말고는 기준 트리와 같고, 어댑터 밖 코드는 옛 이벤트를 모른다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 기본 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 라이브 세션 2026-12-16 |
| 요청 | `/handoff-plan 364` — 0364 를 READY 로 올린다 | 라이브 세션 2026-12-22 |
| 사용자 결정 | 다섯으로 나누고, 뒤 handoff 는 앞 handoff PASS 뒤 실제 트리에서 READY 로 올린다 | 0362 D-022 · D-023(2026-12-21) |
| 사용자 결정 | 스트리밍 델타는 어느 로그에도 쓰지 않는다(2026-07-18) · prod 디버그 로그는 메시지 본문을 지운다(2026-07-22) | 0124 · 0144 plan §2 |
| 앞 결정 | 처리기 · 조정자 · 송신기는 세션 이벤트로 일한다 · 묶음 키는 ACP id 와 상태 전이로 정한다 · 0364 끝의 경계 | 0362 D-006 · D-012 · D-016 · D-036 |
| 추론 의도 | 진입점 하나(어댑터 출력의 소비자)만 바꾸고, 어댑터 안의 옛 출력은 0365 에 남긴다(추론) | 0362 D-022 · D-036 |

## 3. Decision Ledger

> 0362 · 0363 §3 을 잇는다. 이어받는 결정은 첫 표에 이 handoff 의 몫만 적는다 — 원문 정본은 두 plan 이고 둘 다 PASS 라 고치지 않는다. 이번 결정(D-046~D-066)은 둘째 표가 정본이다 — D-063~D-065 는 ΔV1, D-066 은 ΔV2 가 더했다.

### 이어받는 결정

| ID | 이 handoff 의 몫 |
|---|---|
| D-006 · D-016 | 처리기가 세션 이벤트를 만들고 조정자 · 송신기는 그것으로 일한다. 옛 이벤트는 처리기 밖으로 나가지 않는다. 짝 장치(`acpSourceOf` · `takeAcp` · `acp-received.ts`)를 지운다 |
| D-012 | 묶음 키 K1~K6 은 송신기가 세션 이벤트에 매긴다 — §3-4. K4 칸은 D-053 이 좁힌다 |
| D-005 · D-026 | 실패의 정본은 닫는 idle 의 `_meta` 분류다. 분류가 없으면 끝 사유 error 의 메시지로 `stream_error`(retryable false) |
| D-027 · D-028 | 끝 사유 없는 idle 은 실패를 하나씩 싣는다. 묶이지 못한 실패의 운반은 D-047 이 정한다 |
| D-033 | 과도기 중복 둘(세션 확정 이벤트 · 실행 안 됨의 오류 여부)을 D-057 로 닫는다 |
| D-036 | 끝에 어댑터 밖 코드는 옛 이벤트 값을 읽지도 만들지도 않는다. `eventBatches` 를 읽는 곳은 어댑터와 `node/adapters/common/recovery.ts` 뿐이다. 흉내 어댑터도 ACP 를 낸다 |
| D-008 · D-011 · D-015 · D-018 · D-020 · D-035 | 동작 보존 · Claude 구현 · ACP 로만 건넘 · 끝 상태 규범(차례 · 배선은 구현자) · S-12 기준 · 현재 상태 문서는 같은 구현에서 |
| D-022 · D-023 · D-024 | 분할 셋째 · 앞 PASS 트리에서 READY · 옛 0362 브랜치는 참조뿐 |
| D-037~D-045 | 백그라운드 사실 · 원본 기록의 길은 0363 그대로다 — 처리기 확장 콜백에서 바꾸지 않는다 |

### 이번 결정

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-046 | 처리기가 턴에 넘기는 값은 세션 이벤트와 삽입 표지 `processor.inserted` 둘뿐이다. ACP 갱신 하나 = 세션 이벤트 하나이고 값은 그대로다. 표지는 조정자가 흡수해 저장 · 창으로 가지 않는다 | 넘긴 입력의 요청 키 ↔ 하네스 메시지 id 짝은 처리기만 안다(0354). 세션 이벤트로 만들면 저장 · 창 계약이 넓어진다(D-006) | 설계 턴 | ACTIVE | D-016 보탬 |
| D-047 | 채널 실행 `LiveTurn.run()` 이 `{ unbound }` 로 묶이지 못한 실패를 돌려주고, 처리기가 세션 id 빈 `session.state` + `oo.error` 로 낸다 | ACP 갱신은 세션 id 가 있어야 한다. prompt 거부에 실으면 prompt 없는 실패를 잃고, `run` 을 거부하면 분류를 잃는다 | 설계 턴 | ACTIVE | D-028 을 닫는다 |
| D-048 | 턴의 끝은 이 턴이 `running` 을 본 구간의 끝 사유 있는 idle 이다. 끝 사유 없는 idle 의 오류는 이 턴의 실패다. 중단한 턴 · 다른 세션의 실패는 갱신만 낸다 | 앞 응답의 늦은 끝이 다음 턴 앞에 올 수 있다 · D-027 | 설계 턴 | ACTIVE | — |
| D-049 | 조용한 갱신(상태 · 설정 · 알림 · 백그라운드 표시 · 넘긴 입력의 되돌림)은 수신 턴을 열지 않고, 답이 왔다는 증거로 세지 않고, 확정된 입력을 저장시키지 않는다. 작업 단계를 싣는 갱신은 조용하지 않다 | 기준은 옛 묶음에 이것들이 없어 저절로 그랬다 — ACP 를 읽으면 정해야 보존된다(0067 · 0143 · 재시도 조건 "받은 것 0") | 설계 턴 | ACTIVE | — |
| D-050 | 버린 응답에서 남는 것은 하위 세션 · 작업의 일, 설정 · 알림 · 백그라운드 표시, 그 응답을 닫는 끝뿐이다 | 기준의 버리기 규칙(`session-runtime.ts:171-174` · `:1090-1102`)과 같다. 끝은 Work 구간을 닫으려고 남는다(0360 D-008) | 설계 턴 | ACTIVE | — |
| D-051 | 어댑터의 끝 — 닫는 idle 은 마지막 내용과 사용량 뒤다. 시작 없이 끝난 응답은 빈 구간으로 알리고, 시작 없는 실패는 그 실패를 싣는 idle 하나다. OpenCode 는 이 세션의 열린 응답이 답을 냈거나 멈춘 뒤의 idle 만 끝이고, 멈춘 응답은 `cancelled`, 루트 실패는 하네스 idle 을 기다리지 않고 닫는다 | 처리기가 ACP 만 읽으면 끝 뒤에 온 내용은 다음 턴의 것이 된다. 합성 `turn.aborted` · `telemetry` 가 필요 없어진다 | 설계 턴 | ACTIVE | OpenCode 문장은 D-064 가 구체화(ΔV1) |
| D-052 | OpenCode 에 다음 입력을 넘기는 동안 온 하네스의 일은 미룬다 — 서버가 받아들이면 온 차례로 내고, 거절하면 채널과 함께 버린다. 백그라운드 목록은 바로 낸다 | 기준은 옛 묶음만 미뤘다(`channel.ts:259-265`). 그대로 두면 앞 답이 새 입력의 답으로 샌다 · 0356 목록 | 설계 턴 | ACTIVE | D-066 이 보탠다(ΔV2) |
| D-053 | K1~K6 의 확정 규칙은 §3-4 다. K4 는 "채널 세션 idle" 대신 채널 세션의 사용량 · 실패 없는 응답의 끝 · 사용자 메시지 저장이 묶음을 닫는다 | 실패의 끝에서 닫으면 사용량 없이 끊긴 실패가 새 메시지로 간다. 기준은 `telemetry` 에서만 닫았다(`persistence-sender.ts:629`) | 설계 턴 | ACTIVE | D-012 의 K4 칸 대체 · K5 는 D-063 이 보탠다(ΔV1) |
| D-054 | 거둔 도구는 아직 열린 것만 실행 안 됨(`host` · `retracted`)으로 정착해 그 갱신에 싣는다. 이미 끝난 도구의 거둠은 내지 않는다 | 0239 D-006 · D-008 이 정한 동작이다. 0359 의 짝 장치가 정착을 버려 깨졌다(§8) | 0239 · 설계 턴 | ACTIVE | — |
| D-055 | 저장된 내용이 없는 Work 구간의 실패는 구간 id 를 싣지 않는다 | 데이터 호스트는 첫 내용과 함께 구간 기록을 쓴다 — 없는 구간을 가리키면 저장이 던진다(`queries.ts:655`) | 설계 턴 | ACTIVE | 0360 R6 보탬 |
| D-056 | 앱이 정한 사실(승인 · 권한 모드 · 작업 폴더 · 활동 · 재시도 · 턴 실패)은 만드는 자리에서 세션 이벤트로 만든다. 창 변환 `toScreenEvent` 와 활동 스냅샷의 `type` 칸을 지운다. 세션 id 를 모르는 이벤트는 송신기가 그 턴의 세션으로 부친다 | D-016 · D-036 | 설계 턴 | ACTIVE | — |
| D-057 | 세션 확정은 `oo.patch` 를 실은 `session.info` 하나다(하네스 `session_info_update` 와 같은 이벤트). 실행 안 됨의 오류 여부는 ACP `_meta` isError 를 옮긴 `oo.isError` 하나다. 제목은 확정 패치나 채널 세션 응답의 끝에서 건다 | 과도기에는 옛 이벤트와 ACP 갱신이 따로 이벤트를 냈다 | 설계 턴 | ACTIVE | D-033 을 닫는다 |
| D-058 | 저장 · 창의 실패는 분류(범주 · 메시지 · 재시도 · provider)만 싣는다 — `error.cause` 는 없다 | D-026 이 ACP 에 `cause` 를 싣지 않는다. 창은 실패의 `cause` 를 읽지 않는다(§8) | 설계 턴 | ACTIVE | — |
| D-059 | 셸 · 그 밖의 백그라운드 작업은 끝났을 때만, 이미 알린 작업만 `_meta` task 사실(`toolUseId` 포함)을 싣는다. 하네스가 넣은 입력의 `user_message` 는 하네스 기록의 메시지 id(`_meta["com.orcinus-orca/nativeMessageId"]`)를 싣는다 | 조정자가 옛 `subagent.task` · `input.received` 대신 읽는다 — 0362 까지 ACP 에 없던 칸이다 | 설계 턴 | ACTIVE | D-015 보탬 · D-065 가 보탠다(ΔV1) |
| D-060 | wire 로그는 세션 이벤트로 판정한다 — 글 · 생각 조각은 어느 출구에도 쓰지 않고, 본문 제거 출구는 메시지 갱신의 본문 · 첨부와 입력 원문을 지운다 | 2026-07-18 · 2026-07-22 사용자 결정. 0360 이 이벤트 모양을 바꾸면서 옛 이름 필터가 듣지 않게 됐다(§8) | 0124 · 0144 · 설계 턴 | ACTIVE | — |
| D-061 | `adapters/common/channel-run.ts`(새) · `LiveTurn.eventBatches` · `agent/shared/model-output.ts` 는 과도기 파일이다 — 0365 가 지운다 | 어댑터 안의 옛 출력은 0365 의 진입점이다(D-022) | 설계 턴 | ACTIVE | — |
| D-062 | 0364 를 더 나누지 않는다 — 크기 판정은 §4 | D-022 가 셋을 하나로 묶었고, 시제품 게이트가 예산 안이다 | 설계 턴 | ACTIVE | — |
| D-063 | (ΔV1) 구간 id 없는 `running` 은 백그라운드 목록만 바뀌었다는 되풀이다 — 송신기의 열린 구간을 바꾸지 않는다. 구간은 구간 id 를 실은 `running` 에서만 바뀐다 | 수명 기계는 목록이 바뀔 때마다 지금 상태를 다시 알린다(`acp-lifecycle.ts:214-218`). 구간을 지우면 이어진 실패가 다른 메시지에 붙고 영수증이 구간 id 를 잃는다. 기준도 건너뛰었다(`persistence-sender.ts:604-605` @`5871cdf`) | verify 1 D1 · D2 | ACTIVE | D-053 K5 보탬 |
| D-064 | (ΔV1) OpenCode 의 열린 응답에 답도 멈춤도 없이 온 idle 은 끝이 아니다 — 뒤따른 세션 오류가 그 구간을 실패로 닫거나 이 입력의 답이 이어진다. 이 채널이 연 응답이 없으면 하네스의 idle 이 그 실행을 닫는다 | OpenCode 1.19.0 은 답을 만들기 전에 실패하면 busy → idle → 세션 오류를 낸다(실물 CLI — §20). idle 에서 닫으면 턴이 정상으로 끝나고 실패가 사라진다 | verify 1 D3 · 실측 | ACTIVE | D-051 의 OpenCode 문장 구체화 · D-066 이 보탠다(ΔV2) |
| D-065 | (ΔV1) 하네스가 넣은 입력은 답 없이 흐름이 끝나도(닫힘 · 끊김) `user_message` 로 나가고, 끊김에서는 실패보다 먼저다. 훅으로만 알린 입력이라 기록 id 는 없다 | 기준은 흐름의 끝에서 남은 입력을 옛 묶음으로 내 저장했다(`claude/adapter.ts:1256` · `:1265` @`5871cdf`). ACP 로 알리지 않으면 저장되지도 보이지도 않는다 | ΔV1 조사(§20 N1) | ACTIVE | D-059 보탬 |
| D-066 | (ΔV2) 입력을 넘기는 동안 온 idle 이 응답의 끝인지는 받은 순간에 정한다 — 미룬 idle 을 낼 때 다시 정하지 않는다 | 새 입력의 답이 서버의 수락보다 먼저 끝나면, 내는 순간에는 그 응답이 이미 닫혀 있다. 그때 다시 정하면 앞 실행의 늦은 idle 이 새 입력의 답보다 먼저 턴을 끝낸다(§21) | verify 2 D5 | ACTIVE | D-052 · D-064 보탬 |

### 3-1. 끝 상태 타입 — typecheck(CI)와 AT-02 가 본다

| 칸 | 끝 상태 | 정본 파일 |
|---|---|---|
| 채널 실행 | `LiveTurn.run(): Promise<{ unbound: readonly ClassifiedError[] }>` — 처리기가 한 번 부른다. 흐름이 끝나면 풀리고, 흐름이 실패하면 거부된다 | `node/adapters/common/types.ts` |
| 처리기가 보는 채널 | `LiveChannel = Omit<LiveTurn, 'eventBatches'>` · `RuntimeSessionAdapter.sendMessage(req): LiveChannel` · `RuntimeLiveTurn` 에 `run` 과 `currentSegment` 가 없다 | 〃 · `node/contracts/ports.ts` |
| 처리기 → 조정자 | `ProcessorEvent = SessionEvent \| PromptInserted` · `PromptInserted = { type: 'processor.inserted'; sessionId; text; uuid?; nativeMessageId? }` | `agent/contracts/session-facts.ts`(새) |
| 발행기 | `PublishInput` 의 `turn` · `relay` · `direct` 와 `TurnEmit` 이 싣는 값은 `SessionEvent` 다 | `agent/contracts/session-publisher.ts` |
| 활동 | `session.activity` 의 `oo.activity: ChatActivitySnapshot` — 스냅샷에 `type` 칸이 없다 | `shared/session-events.ts` · `shared/ipc.ts` |
| 삽입 신호 | 수명 기계 신호 `inserted` 에 `nativeMessageId?` · 하네스가 넣은 입력의 `user_message._meta["com.orcinus-orca/nativeMessageId"]` | `agent/adapters/common/acp-port.ts` · `acp-oo-meta.ts` |

- `run` · `LiveChannel` · `processor.inserted` 는 보호 시험이 부르고, `session-facts.ts` · `session-facts.test.ts` 의 경로와 그 함수 이름은 `gate.json` 의 핵심 자리(C1~C4 · M1)와 VP-04 가 부른다 — 바꾸려면 PLAN_GAP 이다. 다른 내부 이름은 구현자가 고른다(D-018).

### 3-2. 처리기 규칙 — ST-01

| 받은 것 | 처리기가 하는 일 |
|---|---|
| 현재 채널의 갱신 | 상태를 먼저 옮기고 세션 이벤트 하나로 감싼다. 구간의 끝은 채널 세션이 non-idle → idle 로 바뀌었거나, 실패를 싣는 idle 이다 |
| 열린 프레임이 있다 | 그 프레임에 싣는다. 끝이면 프레임을 닫고 채널은 살아 있다 |
| 열린 프레임이 없다 | 기다리는 줄에 둔다. 답 · 실패 · 정착할 작업이 있으면 수신 턴을 열 거리가 된다. 조용한 갱신만 있으면 아니다(D-049) |
| 새 프레임 | 기다리던 것을 첫 구간의 끝까지 앞에 싣는다. 이미 끝까지 쌓였으면 그 자리에서 닫고, 나머지는 다음 수신 턴이 가져간다 |
| 버리는 중(중단 · 조기 이탈) | D-050 이 남기는 것만 다음 프레임(열려 있으면 그 수신 프레임)에 싣는다. 응답의 끝이 오면 버리기를 마친다 |
| 버리는 중이거나 자동 답이 쌓였는데 새 입력이 온다 | 채널을 내리고 새 채널에서 돈다. 내린 채널에서 남긴 것만 앞에 온다 |
| 넘긴 입력의 삽입 | 그 `user_message` 바로 앞에 표지를 세운다. 버리는 중이면 세우지 않고, 턴 밖에서 기다리던 표지는 채널을 내리면 사라진다 |
| `run()` 이 풀린다 | `unbound` 마다 세션 없는 실패 이벤트로 프레임을 끝내고 채널을 내린다(D-047) |
| `run()` 이 거부된다 | 열린 프레임은 먼저 온 갱신을 배달한 뒤 그 예외로 끝난다. 프레임이 없으면 채널만 내린다 |
| 내린 채널의 갱신 · 실행 결과 | 그림자 client 로만 간다. 새 채널의 턴은 그대로다 |
| 담은 출력 확장 갱신 | 받은 자리에 `artifact.published`(출판 id · 원래 도구)로 싣는다. 예약은 채널 상태로만 읽는다 |

### 3-3. 조정자 규칙 — ST-02

| 칸 | 규칙 |
|---|---|
| 끝의 차례 | 결과 없는 도구 정착 → 끝 갱신 → 확정된 입력 저장 → 실패 저장(영수증 뒤 창 알림). 끝의 판정은 D-048 이고, `cancelled` 의 끝은 정착을 정하지 않는다 |
| 확정된 입력의 저장 자리 | 이어지는 답의 내용 앞. 사용량과 조용한 갱신 앞에서는 저장하지 않고, 지나보내는 앞 응답의 끝 앞에서는 저장한다 |
| 첫 모델 출력 | 채널 세션의 글 · 생각 · 도구 시작이다. 삽입 확정이 없는 어댑터는 이때 턴을 연 입력을 확정한다 |
| 하네스가 넣은 입력 | 출처가 붙은 `user_message` 다. 이 세션의 것만 저장하고 `prompt.accepted` 를 낸 다음 그 갱신을 낸다 |
| 거둔 도구 | 아직 열린 것만 그 갱신에 정착을 실어 한 번 낸다(D-054). 이미 끝난 것은 아무것도 내지 않는다 |
| 작업의 정착 | 백그라운드로 띄운 작업이면 알림 → 갱신 → 부모 도구와 열린 하위 도구의 정착이다. 사용자가 멈춘 작업은 알리지 않는다 |
| 세션 확정 | 확정 이벤트를 낸 다음 대기열 키 · 등록 · 실행 도구의 세션을 옮긴다. 확정 전에 온 삽입은 그 뒤에 확정한다 |
| 재시도 | 답이 하나도 오지 않은 재시도 가능 예외만이다. 조용한 갱신은 답으로 세지 않는다 |
| 이 층이 만드는 이벤트 | 입력 저장 `prompt.accepted` · 재시도 `session.notice`(`oo.retry`) · 실패 `session.state`(`oo.error` · 영수증 `oo.failure`) · 정착 `session.tool`(`oo.settled`) · 백그라운드 알림 `session.task`(`oo.notice`). 합성 `turn.aborted` · `telemetry` 는 없다 |

### 3-4. 송신기 규칙 — K1~K6 확정(IT-01)

| 칸 | 규칙 |
|---|---|
| K1 지금 묶음 | `agent_message*` · `agent_thought*` · `compaction_update` · `subagent_update` · 백그라운드 알림은 지금 묶음의 키를 받는다(없으면 새로 만든다) |
| K2 소유 | 끝난 도구 호출(끝 상태 `tool_call_update` · `oo.settled`)은 그 호출을 처음 본 묶음의 키를 받고 창에는 출처 `owner` 를 싣는다. 처음 보는 호출이면 지금 묶음이다 |
| K3 시작 기록 | 끝이 아닌 `tool_call_update` 는 지금 묶음의 키를 그 호출의 자리로 처음 한 번 적는다 |
| K4 새 묶음 | 채널 세션의 `usage_update` · 실패 없는 응답의 끝 · 사용자 메시지 저장이 묶음을 닫는다. 끝 사유 없는 idle 과 실패의 끝은 닫지 않는다 |
| K5 구간 | 채널 세션에서 그 구간에 처음 저장되는 내용(조각과 K2 로 간 늦은 결과는 아니다)의 키가 그 구간의 메시지다. 구간의 실패는 그 메시지에 붙고, 저장된 내용이 없으면 구간 id 를 싣지 않는다(D-055). 구간 id 없는 `running` 은 열린 구간을 바꾸지 않는다(ΔV1 · D-063) |
| K6 하위 세션 | 하위 세션의 내용은 지금 묶음의 키를 받는다. 구간의 메시지가 되지는 않는다 |
| 키 없음 | 상태 · 사용량 · 설정 · 사용자 메시지 · 터미널 · 도구 내용 조각 · 합성 작업 호출(`task:<id>`) |

### 갱신 메모

- 이번 턴 새 결정: D-046~D-062(설계 턴). 대체: D-012 의 K4 칸 → D-053. 닫음: D-028 → D-047 · D-033 → D-057.
- DRAFT 와 달라진 것 셋: 실패는 `error` 이벤트가 아니라 창 계약 그대로 `session.state` 의 `oo.error` · `oo.failure` 다. K4 는 사용량에서 닫는다. 기준 트리와 달라지는 결과가 §8-B 만큼 있다.
- 이번 턴에 언급되지 않았지만 유지: 0362 · 0363 §3 의 ACTIVE 결정 전부(이 handoff 의 몫은 첫 표).
- ΔV1(verify 1 RETURN_TO_PLAN, §20): 새 결정 D-063~D-065, 대체 0. D-051 · D-053 · D-059 의 문장은 그대로다 — 구체화하거나 보탰다.
- ΔV2(verify 2 RETURN_TO_PLAN, §21): 새 결정 D-066, 대체 0. D-052 · D-064 의 문장은 그대로다 — 둘이 겹치는 입력을 보탰다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-008 · D-054 · D-058 ↔ AC1, D-035 · D-036 · D-056 ↔ AC2, D-060 ↔ AC3, D-046 · D-047 · D-049 · D-050 ↔ AC4, D-048 · D-049 · D-054 · D-057 ↔ AC5, D-012 · D-053 · D-055 ↔ AC6, D-047 · D-051 · D-059 ↔ AC7, D-051 · D-052 · D-059 ↔ AC8, D-036 ↔ AC9, D-005 · D-026 · D-027 ↔ AC10. 분할 운영(D-022~D-024 · D-061 · D-062)은 이 plan 의 AC 가 없다. ΔV1 도 충돌 0 — D-063 ↔ AC1 · AC6, D-064 ↔ AC8, D-065 ↔ AC1 · AC7. ΔV2 도 충돌 0 — D-066 ↔ AC8.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 원인을 겨냥하는가 | 타당 — 어댑터 밖에서 옛 출력을 읽는 곳이 처리기 · 조정자 · 송신기 셋이고, 이들이 남으면 0365 가 옛 출력을 지울 수 없다 | `session-runtime.ts:958` · `:1045` · 0362 D-036 |
| 이미 기존 코드가 충족하는가 | 일부 — 처리기 상태는 0350 부터 ACP 로 정하고, 0362 · 0363 이 나머지 사실을 ACP 에 실었다. 내용 · 실패 · 확정 · 정착은 아직 옛 묶음을 읽는다 | `acp-session-state.ts` · 0362 §10-A |
| 더 작은 해법이 있는가 | 없음 — 셋이 같은 이벤트 타입으로 이어져 있다. 하나만 바꾸면 세션 이벤트 → 옛 이벤트 변환을 새로 만들었다가 지워야 한다 | `contracts/session-publisher.ts` · `turn-sinks.ts` |
| 한 handoff 에 담기는가 | 담긴다 — 시제품 게이트가 이 PC 에서 256 s 이고, 앞 handoff 의 PC 비율(1.6~2.1배)로 사용자 PC 는 410~540 s 다 | §19 · D-062 |
| 선행 자료를 코드와 대조했는가 | 정정 셋 — §3 갱신 메모의 "DRAFT 와 달라진 것" | §8 |
| ACTIVE 결정과 충돌하는가 | 없음 — D-008 의 기준(0359 · 0360 골든)은 그대로 green 이다. 그 골든이 보지 않던 결과 중 달라지는 것은 §8-B 에 모두 적었다 | VP-15 · §8-B |

- 사용자에게 올릴 결정: 없음. §8-B 의 결과 변경은 앞 결정의 복구(0239 · 0360 D-008 · 0362 D-026)이고 새 제품 규칙이 아니다.
- 코드 조사로 닫은 사실: 창은 실패의 `cause` 를 읽지 않는다(`src/renderer/src` 에서 실패 객체의 `cause` 읽기 0 — 나머지는 창 자신의 예외 · 스크롤 원인). 흉내 어댑터는 개발 모드에만 등록된다.
- 결함 넷은 이 handoff 의 끝 상태가 닫는다. 로그 본문은 이 브랜치로 만든 빌드에서 `orcinus-orca.json` 의 `"debug": true` 를 켰을 때만 생긴다 — 구현 전에 따로 고칠지는 사용자가 정한다.

## 5. 동작 / 사용자 흐름

화면 문구나 배치는 바꾸지 않는다. 관측자는 대화 창, 저장된 대화(DB 행 · 다시 연 대화), 진단 로그다.

```text
하네스 메시지
  → 어댑터: 해석 → ACP 갱신(확장 포함) → 처리기 client          (옛 출력 묶음은 어댑터 안에서 흘려 버린다)
  → 처리기: 갱신 하나 → 세션 이벤트 하나 → 소속 프레임(끝이면 프레임을 닫는다)
  → 조정자: 이 턴의 끝 · 실패 · 정착 · 입력 확정 → 발행기
  → 송신기: 묶음 키 → 저장(turn.event · turn.failureEvent) → 같은 이벤트를 창으로
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 관측 결과 |
|---|---|---|
| 입력을 보내고 답이 온다 | 갱신을 받은 차례대로 저장하고 창에 낸다 | 글 · 생각 · 도구 · 사용량이 기준과 같은 메시지에 보이고 저장된다 |
| 턴 밖에서 자동 답이 온다 | 수신 턴이 그 답의 끝까지 가져간다 | 기준과 같다. Work 는 자동 답도 응답 구간으로 저장된다(§8-B) |
| 턴 밖에서 상태 · 설정 · 작업 목록만 온다 | 기다리게 두고 턴을 열지 않는다 | 세션이 "답하는 중" 으로 바뀌지 않는다 |
| 하네스가 폴백 재시도로 도구를 거둔다 | 아직 열린 도구만 실행 안 됨으로 정착한다 | 도구 카드가 "실행되지 않음" 이다 — 기준은 성공으로 남았다 |
| 사용자가 멈춘다 | 열린 도구를 중단으로 정착하고 그 응답의 나머지 본문을 버린다 | 기준과 같다 |
| 답이 실패로 끝난다 | 끝 → 확정된 입력 저장 → 실패 저장 → 창 알림 | 오류가 한 번, 그 입력에 붙는다. Work 의 빈 실패도 저장된다 — 기준은 저장 오류였다 |
| 세션을 만들기 전에 실패한다 | 채널 실행의 결과로 받아 창 오류로만 낸다 | 새 대화 초안에 오류가 보이고 DB 행은 없다 |
| 흐름이 예외로 끊긴다 | 답이 하나도 없었으면 다시 보내고, 있었으면 실패로 끝낸다 | 기준과 같다 |
| OpenCode 가 답을 만들기 전에 실패한다(ΔV1) | 먼저 온 idle 로 턴을 끝내지 않고, 뒤따른 세션 오류가 실패로 끝낸다(D-064) | 오류가 그 입력에 붙어 저장되고 보인다 — 기준과 같다 |
| 하네스가 스스로 넣은 입력(예약 등)이 답 없이 흐름과 함께 끝난다(ΔV1) | 흐름의 끝에서 그 입력을 알린다. 끊김이면 실패보다 먼저다(D-065) | 그 입력이 저장되고 보인다 — 기준과 같다 |
| 답하는 중에 입력을 끼워 넣는다 | 하네스가 넣은 자리에서 확정하고 다음 내용 앞에 저장한다 | 기준과 같다 |
| OpenCode 에 입력을 넘기는 동안 하네스의 일이 온다 | 넘긴 결과가 정해질 때까지 미룬다 | 앞 답이 새 입력의 답으로 보이지 않는다 |
| 그동안 앞 실행이 끝나고, 새 입력의 답까지 서버의 수락보다 먼저 온다(ΔV2) | 앞 실행의 끝은 새 입력의 응답을 닫지 않는다(D-066) | 새 입력의 답이 그 입력의 턴에 보인다 |
| 개발 모드 흉내 | 시나리오가 ACP 를 낸다 | 시나리오마다 기준과 같은 화면이다 |
| prod 에서 디버그 로그를 켠다 | 조각을 쓰지 않고 본문을 지운다 | 로그에 대화 본문이 없다 — 기준은 남았다 |

### 파생 UX / 엣지케이스

- loading / empty / error: 창의 접는 규칙은 그대로다 — 같은 창 계약(`oo:chat:event`)을 받는다.
- cancel / retry / close / restart: 버리는 응답에서 남는 것은 D-050, 재시도 조건은 §3-3 이다. 앱 재시작 · 저장 스트림 끊김의 길은 바꾸지 않는다.
- concurrency / multi-session: 다른 세션의 실패 · 하네스 입력은 이 턴의 것이 아니다(ST-02). 하위 세션의 일은 그 도구 호출 안의 일이다.
- keyboard / a11y / theme · 외부환경: 해당 없음.

## 6. 범위 / 비범위

- **범위**: 새 판독 `contracts/session-facts.ts` · 처리기 프레임 · 조정자 · 정착 · 송신기 · 발행 계약 · 턴 경로의 앱 사실 · 두 어댑터의 끝과 입력 넘기기 · 채널 실행 `run()` · 흉내 어댑터의 ACP · 셸 작업 사실 · 하네스 입력의 메시지 id · wire 로그 · 짝 장치 삭제 · 현재 상태 문서(D-035) · 비보호 시험 이전 · 앞 원본 S-12 26(ΔV1 에서 0362 하나를 더했다).
- **비범위**: 어댑터 옛 출력 · `NormalizedEvent` 타입 · 퇴역 대응표 · 옛 종류 목록 `agent/shared/model-output.ts` 삭제(0365) · SDK 연결 · 손으로 만든 포트 삭제 · ADR-030(0366) · 백그라운드 사실의 길(0363 그대로) · 저장 `turn.*` · 창 `oo:chat:event` 계약 · 데이터 호스트 기록기 · 창 접기.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 과도기 파일 셋(D-061) | 아니오 — 0365 의 진입점이다 | 0365 plan 이 지운다 |
| prod 디버그 로그의 도구 입출력 · 승인 내용 | 아니오 — 0144 가 정한 제거 대상은 메시지 본문뿐이다 | 선언 경계(§10) |
| `TURN_LIVE_FIELDS` 의 `retrying` — `TurnContext` 에 없는 이름이다(`peer-protocol.ts:140-146`) | 아니오 — 기존 죽은 칸이고 결과가 없다 | INDEX `## 새 handoff 후보` H5 행의 비고 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 0359 · 0360 과 같은 조립과 턴 시나리오 48(보통 · 도구 · 하위 작업 · 끼운 입력 · 거둠 · 중단 · 실패 · 자동 답 · Work — ΔV1 이 여섯을 더했다) When 턴을 돈다 Then DB 행(세션 · 메시지 · 파트 · 실패 · 사용량)과 새 대화 창의 결과(메시지 · 오류 · 진행 표시의 차례)가 골든과 같고, 저장 실패 · 발행 실패가 없다. 골든은 기준 트리의 값이고 §8-B 의 15 만 새 값이다 | `tests/processor-turns.test.ts` · `.testfixture.ts` · `.golden.json` → `app/scripts/e2e/` 같은 이름 | SDK 흉내 → Claude 어댑터 → 처리기 → 조정자 → 발행기 → 송신기 → 수신기 · 기록기 · 질의 / 창 store |
| R-02 | AT-02 / AC2 | Given 구현 트리 When 에이전트 호스트와 Node 공용의 어댑터 밖 프로덕션 소스를 구문으로 훑는다 Then 옛 이름 여섯과 옛 종류 문자열이 0 이고, 짝 장치 파일이 없고, `model-output.ts` 는 어댑터만 쓴다. 현재 상태 문서 · 폴더 지침은 `run()` · `processor.inserted` 를 말하고 짝 장치 · 옛 묶음을 말하지 않는다 | `tests/processor-events-retired.test.ts` → `app/scripts/policy/processor-events-retired.test.ts` | 정적 — 소스 · 문서 |
| R-03 | AT-03 / AC3 | Given 로그 출구 둘(본문 제거 · 그대로)과 창 전송 길 둘 When 메시지 · 조각 · 예약 입력 · 삽입 표지를 보낸다 Then 조각은 어느 출구에도 가지 않고, 본문 제거 출구는 본문 · 첨부만 빠진 값을 받고, 창은 모두 그대로 받는다 | `tests/wire-log.session-events.test.ts` → `app/src/node/infra/ipc/wire-log.session-events.test.ts` | `sendChatEvent` · `broadcastChatEvent` → `wireLog` → 로거 |
| SD-01 | ST-01 / AC4 | Given 처리기와 흉내 채널 When §3-2 표의 사건이 온다 Then 표의 오른쪽이다 — 프레임의 이벤트 열 · 채널 바쁨 · 상태 · 기다리는 줄 · 스폰 횟수로 본다 | `tests/session-runtime.frames.test.ts` → `app/src/agent/features/sessions/session-runtime.frames.test.ts` | `SessionRuntime.send` · `listen` → `run()` · 처리기 client → 프레임 |
| SD-02 | ST-02 / AC5 | Given 조정자와 흉내 처리기 When §3-3 표의 이벤트 열이 온다 Then 발행 · 저장 호출 · 턴 상태가 표의 차례와 값이다 | `tests/turn-coordinator.session-events.test.ts` → `app/src/agent/features/chat/turn-coordinator.session-events.test.ts` | 처리기 이벤트 → `TurnCoordinator.run` → 발행기 · 저장 싱크 |
| AR-02 | IT-01 / AC6 | Given 송신기와 흉내 저장 링크 When §3-4 표의 이벤트가 온다 Then 저장 입력과 창 이벤트의 `messageKey` · 출처 · 구간 id 가 K1~K6 이고, 그 밖의 값은 받은 그대로다. 산출물 · 답한 질문 · 계획 검토 · 저장에 실패한 턴의 규칙도 같다. 구간 id 없는 `running` 이 사이에 와도 결과가 같다(ΔV1 · D-063) | `tests/persistence-sender.message-key.test.ts` → `app/src/agent/app/agent-host/persistence-sender.message-key.test.ts` | 발행기 → `onTurnEvent` · `relay` · `commitFailure` → `turn.event` · 창 |
| AR-01 | IT-02 / AC7 | Given Claude SDK 흉내 When 답 · 빈 답 · 실패 · 시작 전 실패 · 흐름 끊김 · 세션 전 실패 · 셸 작업 · 하네스 입력이 온다 Then 처리기 client 가 받는 갱신 열이 D-051 · D-059 이고, `run()` 이 D-047 대로 풀린다. 답 없이 닫히거나 끊긴 흐름에 남은 하네스 입력은 D-065 다(ΔV1) | `tests/adapter.acp-run.test.ts` → `app/src/agent/adapters/claude/adapter.acp-run.test.ts` | `ClaudeAdapter.sendMessage` → `run()` → 수명 기계 → `req.acpClient.update` |
| AR-01 | IT-03 / AC8 | Given OpenCode 서버 흉내 When 답 · 실패 · 시작 전 멈춤 · 넘기는 동안 온 일(받아들임 · 거절) · 세션 전 실패 · 하네스 입력이 온다 Then 갱신 열이 D-051 · D-052 · D-059 이고, `run()` 이 D-047 대로 풀린다. 답 없이 온 idle 셋(뒤에 세션 오류 · 앞 채널에서 멈춘 입력의 늦은 끝 · 이 채널이 넘기지 않은 실행)은 D-064 다(ΔV1). 넘기는 동안 온 앞 실행의 늦은 idle 은 D-066 이다(ΔV2) | `tests/channel.acp-run.test.ts` → `app/src/agent/adapters/opencode/v1/channel.acp-run.test.ts` | `openCodeChannel` → 이벤트 루프 → 수명 기계 → `acpClient.update` |
| AR-03 | IT-04 / AC9 | Given 개발 모드 흉내 어댑터 When 시나리오마다 돈다 Then 세션 확정 → 시작 → 내용 → 끝이 한 번씩 나가고, 실패 · 승인 거부 · 중단 · 새 대화의 끝이 맞다 | `tests/mock.acp.test.ts` → `app/src/agent/adapters/claude/mock.acp.test.ts` | `MockAdapter.sendMessage` → `run()` → `acpClient.update` |
| MD-01~MD-04 · AR-04 | VP-04 · VP-05 · VP-09~VP-11 / AC10 | Given ACP 를 내는 흉내로 옮긴 기존 시험 When 판독 · 어댑터 · 처리기 · 조정자 · 송신기 · 턴 조립 시험을 돈다 Then 모두 green 이고, 기대를 바꾼 사례는 §8-B 나 §3-2~§3-4 의 규칙을 이유로 적는다 | 기존 시험(비보호) + 새 UT `session-facts.test.ts` — `gate.json` | 각 모듈 |
| AR-05 | VP-15 / AC11 | 앞 handoff 보호 사본 80(S-12 정정본 22 포함)이 green 이다 — 0359 · 0360 골든이 D-008 의 기준이다 | 앞 원본(`gate.json` VP-15) | 포트 · 수명 기계 · 처리기 · 골든 |
| AR-06 | VP-16 / AC12 | `node scripts/check-ui-thread.mjs` 가 통과한다 — 새 모듈 · 새 시험 자리가 실행 경계 안이다 | 검사기(`gate.json` VP-16) | `ui-thread-rules.mjs` |

### AC 검증 주의사항

- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 기준 트리(@`5871cdf`) worktree 의 사본 위치에 복사해 실행했다. 실패한 사례 / 전체: AT-01 11/43 · AT-02 6/6 · AT-03 5/6 · ST-01 19/19 · ST-02 30/30 · IT-01 32/32 · IT-02 10/10 · IT-03 8/8 · IT-04 19/19. 그 뒤 사본을 지웠다.
- AT-01 의 green 32 는 기준과 같아야 하는 시나리오와 골든 목록 대조다(동작 보존 기준). AT-03 의 green 1 은 삽입 표지의 기록이다 — 기준에서는 옛 칸 이름이 맞아 지워진다. 구현이 옛 길을 남겨도 green 이므로, 옛 길이 없음은 AT-02 가 본다.
- S-12 사본 25 는 원본과 같은 내용으로 설계 커밋에 들어간다(§19-S). 구현 전까지 vitest red 인 것이 있고 typecheck 는 통과한다. 다음 차례는 같은 브랜치의 0364 구현이다.
- ΔV1 의 실패 확인: r1 코드(@`ef923777`)에서 red — AT-01 3/49 · IT-01 2/35 · IT-02 2/12 · IT-03 2/11 · 0362 carrier 1/8. 새 사례 14 와 고친 사례 1 가운데 10 이 red 다.
- ΔV1 의 green 5 는 r1 이 이미 지키는 규칙을 잠근다: AT-01 `compactOnly` · `workErrorAfterCompact` · `workOrphans`, IT-01 K4 의 "백그라운드 목록만 알리는 running", IT-03 의 "이 채널이 넘기지 않은 실행".
- ΔV2 의 실패 확인: 생산 코드가 이미 D-066 대로라 새 사례는 지금 코드에서 green 이다. 그래서 고장을 심어 확인했다 — M10 을 심으면 IT-03 12 가운데 새 사례 하나만 red 이고, 앞 IT-03(@`d9c158fe`)은 같은 고장에서 11/11 green 이다.
- 사람 실기: 없음. 시나리오 화면은 AT-01 의 창 결과와 IT-04 의 ACP 가 본다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 handoff 의 V 는 처음이다. 앞 handoff 의 노드를 바꾸는 곳은 CHANGED 로 적고 기준선을 단다.
- 기준 V 상속 근거: 0239 비실행 정착 · 0346 발행기 · 0350 처리기 상태 · 0354 삽입 확정 · 0359 · 0360 골든 · 0362 사실 자리 · 0363 백그라운드 길, 모두 @`5871cdf`.
- `SUPERSEDED`로 분해한 pair: 해당 없음.
- ΔV1: 노드와 pair 는 그대로다. AR-01 · AR-02 의 계약이 늘어 VP-01 · VP-02 · VP-08 의 시험이 늘었고, VP-08 이 C23 을 갖고, VP-15 에 0362 carrier 의 정정본이 든다.
- ΔV2: 노드와 pair 는 그대로다. VP-02 의 시험이 사례 하나, 고장이 M10 하나 늘었다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | 저장 행 · 새 대화 창의 결과(D-008 · §8-B) | NEW | — |
| R-02 | R | 어댑터 밖의 옛 이벤트 퇴역 · 현재 상태 문서(D-036 · D-035) | NEW | — |
| R-03 | R | 진단 로그의 대화 본문(D-060) | NEW | — |
| SD-01 | SD | 처리기 프레임 수명(§3-2) | NEW | — |
| SD-02 | SD | 턴의 끝 · 정착 · 재시도(§3-3) | NEW | — |
| AR-01 | AR | 채널 실행 — 갱신 열의 끝과 `run()`(D-047 · D-051 · D-052 · D-059 · ΔV1 D-064 · D-065 · ΔV2 D-066) | NEW | — |
| AR-02 | AR | 묶음 키와 저장 · 창의 이벤트(§3-4 · D-056 · ΔV1 D-063) | NEW | — |
| AR-03 | AR | 흉내 어댑터의 ACP(D-036) | NEW | — |
| AR-04 | AR | 송신기 · 턴 조립의 기존 계약 | CHANGED | VP-11 시험 23 파일 @`5871cdf` |
| AR-05 | AR | 앞 handoff 보호 계약(포트 · 수명 기계 · 처리기 · 골든) | INHERITED | 0331~0363 @`5871cdf` |
| AR-06 | AR | 실행 경계 · 배치 · 시험 경계 | INHERITED | `check-ui-thread.mjs` @`5871cdf` |
| MD-01 | MD | 세션 이벤트 판독 규칙(§10 C1~C4) | NEW | — |
| MD-02 | MD | 어댑터 모듈 규칙(수명 기계 · 내용 대응 · 신호) | CHANGED | VP-05 시험 16 파일 @`5871cdf` |
| MD-03 | MD | 처리기 규칙 | CHANGED | VP-09 시험 9 파일 @`5871cdf` |
| MD-04 | MD | 조정자 · 정착 · 승인 규칙 | CHANGED | VP-10 시험 11 파일 @`5871cdf` |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | AR-01 ↔ IT-02 | REQUIRED | SDK 메시지 → 수명 기계 → 갱신 열 → `run()` 의 결과 | `tests/adapter.acp-run.test.ts` | C5 · C6 | T1 |
| VP-02 | AR-01 ↔ IT-03 | REQUIRED | SSE 이벤트 → 미룸 → 수명 기계 → 갱신 열 → `run()` 의 결과 | `tests/channel.acp-run.test.ts` | C7~C10 · M3 · M10(ΔV2) | T1 |
| VP-03 | AR-03 ↔ IT-04 | REQUIRED | 시나리오 → 내용 대응 → 수명 기계 → 갱신 열 | `tests/mock.acp.test.ts` | M2 | T1 |
| VP-04 | MD-01 ↔ UT | REQUIRED | 갱신 → 세션 이벤트 → 읽은 사실 | 구현자 — `session-facts.test.ts`(새) | C1~C4 · M1 | T1 |
| VP-05 | MD-02 ↔ UT | REQUIRED | 어댑터 모듈 규칙 칸 | 구현자 — 기존 16 | — | T1 |
| VP-06 | SD-01 ↔ ST-01 | REQUIRED | 갱신 · 실행 결과 → 프레임 → 턴 | `tests/session-runtime.frames.test.ts` | C11~C13 · M9 | T2 |
| VP-07 | SD-02 ↔ ST-02 | REQUIRED | 이벤트 → 끝 · 정착 · 저장 · 발행 | `tests/turn-coordinator.session-events.test.ts` | C14~C17 · M4~M6 | T2 |
| VP-08 | AR-02 ↔ IT-01 | REQUIRED | 이벤트 → 키 → `turn.event` · 창 | `tests/persistence-sender.message-key.test.ts` | C18~C21 · C23(ΔV1) · M7 | T2 |
| VP-09 | MD-03 ↔ UT | REQUIRED | 처리기 규칙 칸 | 구현자 — 기존 9 | — | T2 |
| VP-10 | MD-04 ↔ UT | REQUIRED | 조정자 · 정착 · 승인 규칙 칸 | 구현자 — 기존 11 | — | T2 |
| VP-11 | AR-04 ↔ IT | REQUIRED | 송신기 · 턴 조립의 기존 경로 | 기존 시험(비보호) 23 | — | T2 |
| VP-12 | R-01 ↔ AT-01 | REQUIRED | 하네스 → 저장 행 · 새 대화 창 | `tests/processor-turns.test.ts` · `.testfixture.ts` · `.golden.json` | — | T3 |
| VP-13 | R-02 ↔ AT-02 | REQUIRED | 소스 · 문서 훑기 | `tests/processor-events-retired.test.ts` | — | T3 |
| VP-14 | R-03 ↔ AT-03 | REQUIRED | 창 전송 → 로그 출구 | `tests/wire-log.session-events.test.ts` | C22 · M8 | T3 |
| VP-15 | AR-05 ↔ IT | REGRESSION | 앞 보호 경로 전체 | 0331~0363 원본 사본 80 | — | T3 |
| VP-16 | AR-06 ↔ IT | REGRESSION | 진입점 import 그래프 · 시험 자리 | `check-ui-thread.mjs` | — | T3 |

`NOT_REQUIRED` 없음. pair 의 시험 · 핵심 자리 · 작업은 `gate.json` 과 같다(§19).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거(@`5871cdf`) |
|---|---|
| 처리기는 채널의 옛 묶음을 끝까지 돌리며 프레임에 싣는다 | `session-runtime.ts:958` · `:1045` · 배달 `:1067-1129` |
| 같은 값의 ACP 갱신은 객체가 같은지로 짝을 찾는다 — 어댑터가 `WeakMap` 에 원천을 적고, 처리기가 받은 차례로 모으고, 송신기가 이벤트마다 꺼낸다 | `acp-content.ts:38-41` · `acp-received.ts` · `session-runtime.ts:965-967` · `persistence-sender.ts:596` |
| SDK 연결은 메시지를 직렬화해 옮기므로 객체 짝은 0366 에서 성립하지 않는다 | 0362 plan §3 D-015 · D-016 |
| 구간의 끝은 포트 idle 전이 또는 idle 상태의 끝 이벤트(`telemetry` · `error` · `turn.aborted`)다 | `session-runtime.ts:164-166` · `:1060-1064` |
| 버리는 응답에서는 하위 작업 스코프의 이벤트만 다음 프레임으로 간다 | `session-runtime.ts:171-174` · `:1090-1102` |
| 옛 묶음에는 상태 · 설정 갱신이 없어, 그것만 온 채널은 수신 턴을 열지 않고 재시도 조건(받은 것 0)도 깨지 않는다 | `turn-coordinator.ts:372` · `:419` · `:658` |
| 묶음 키 — 도구 끝은 소유 키, 나머지는 지금 키. `telemetry` 와 사용자 커밋이 묶음을 닫는다 | `persistence-sender.ts:421-439` · `:629` · `:781` |
| 실패 영수증의 구간 id 는 저장된 내용이 있는지 보지 않고 싣는다 | `turn-coordinator.ts:316-318` |
| 수명 기계의 `close()` 는 세션에 묶이지 못해 쌓인 신호를 버린다 — 그 실패는 옛 묶음으로만 나갔다 | `acp-lifecycle.ts:219-226` |
| OpenCode 는 다음 입력을 넘기는 동안 옛 묶음만 미루고 ACP 갱신은 바로 낸다 | `opencode/v1/channel.ts:259-265` · `:826` |
| 흉내 어댑터는 옛 묶음만 낸다 | `claude/mock.ts:58-62` |
| `session.state` 는 이 세션의 것만 기록하고, Work 구간의 시작은 첫 내용과 함께 쓴다 | `data/features/history/writer.ts:360-376` |

### 기존 결함 넷 — 이 브랜치에만 있다

| 결함 | 원인(@`5871cdf`) | 관측 |
|---|---|---|
| prod 디버그 로그에 대화 본문 | 로그 필터는 옛 이름 둘과 옛 칸 넷(`text` · `message` · `attachmentViews` · `delta`)을 본다 — `wire-log.ts:17` · `:41`. 창 이벤트는 0360 부터 세션 이벤트라 본문이 `acp.content` 에 있다 | AT-03 이 기준 트리에서 red — 본문 제거 출구에 조각 · 메시지 · 예약 입력이 남는다. 켜는 길은 `"debug": true` 하나다(`handlers/misc.ts:125-134`) |
| 거둔 도구가 성공(결과 없음)으로 남음 | 조정자가 낸 정착이 짝을 찾은 ACP `cancelled` 갱신에 가려 버려진다 — `persistence-sender.ts:611` · `:478`(0359) | AT-01 `retractReplaced` · `retractRefused` 가 기준 트리에서 red — DB 와 창에 `isError:false` · `result:null` |
| Work 빈 실패가 저장되지 않음 | 쓰이지 않은 구간 id 를 영수증에 싣는다(0360) → 데이터 호스트가 `Missing failure response boundary` 를 던진다 — `queries.ts:655` | AT-01 `workEmptyError` 의 기준 값에 없는 구간 id 가 있다. 실제 SQLite 에서 실패 행이 없다 |
| OpenCode 의 사용량이 저장되지 않음(ΔV1 에서 확인) | 데이터 호스트는 0359(`83444248`)부터 `usage_update` 의 `_meta` 만 기록한다 — `persistence-receiver.ts:108-112`. OpenCode 는 응답의 끝에서 만든 사용량을 옛 묶음으로만 냈다 — `opencode/v1/channel.ts:857-858` | 무작위 대본 800(§20)의 사용량 행: 기준 0 · 시제품 725. IT-03 이 닫는 idle 앞의 `usage_update` 를 본다 |

- `origin/main`(`4c5f9ba22`)에는 0359 · 0360 이 없어 넷 다 없다. 끝 상태는 D-060 · D-054 · D-055 · D-051 이 닫는다.

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 어댑터 밖에서 `eventBatches` 를 읽거나 두는 줄 | `git grep -n eventBatches 5871cdf -- app/src`(시험 · 표본 · `agent/adapters/` 제외) | 8 | 처리기 4 · 복구 2 · 타입 2. 시제품은 복구 2 · 타입 3 만 남는다(D-036) |
| 짝 장치 | `acpSourceOf\|takeAcp\|[Aa]cpReceived\|acp-received`(시험 제외 · `app/scripts` 포함) | 21줄 · 6 파일 | 시제품 0 |
| `NormalizedEvent` 를 부르는 프로덕션 파일 | `\bNormalizedEvent\b`(시험 · 표본 제외) | 34 | 시제품 21 — 어댑터와 0365 가 가진 타입 이름 참조만 |
| 어댑터 밖 옛 이벤트 생산 줄 | `type: '<옛 종류>'` · `agent/{app,features,contracts}` | 33줄 · 14 파일 | 시제품 0(AT-02) |
| §10 자리 검색 | census 네 벌(ΔV1) | 235 | A 113(제외 16) · B 51(제외 8) · C 65(제외 17) · D 6 · 미분류 0 |
| 앞 handoff 보호 사본(vitest) | 0331~0363 `gate.json protectedTests` | 96 | 0364 가 닿는 80(VP-15) · 닿지 않는 16 |
| 그중 0364 가 깨는 것 | 시제품에서 실행 + 원본 읽기 | 25 | §19-S — vitest 21 · CLI 4 |
| 시제품이 깨는 비보호 시험 | 시제품 전체 실행 | 39 파일 | §11 이전 목록 — 진입점 타입이 바뀌어서다 |

### 시제품 실측

- 실제 SQLite(`better-sqlite3`)로 시나리오 49 를 두 트리에서 돌려 DB 덤프를 견줬다: 39 는 같고 10 은 §8-B 의 차이뿐이다.
- 바뀐 줄 전체의 항 변이 470: 460 을 보호 시험 · 새 UT 가 잡았다. 남은 10 은 로그만 바꾸는 것 · 타입 좁히기 · 선택 칸 복사 · 과도기 복구 줄이다. `gate.json` 은 그중 자리 22 를 고정한다(§19).
- 앞 보호 사본 80(374 시험) · 골든 43 · S-12 CLI 넷(13 시험)이 시제품에서 green 이다. `claude-input.cli.integration` 은 root 컨테이너에서 하네스가 실행을 거부해 `IS_SANDBOX=1` 로 돌렸다.
- 기준 트리 전체 `vitest run`: 실패 11 · 통과 14624. 11 은 환경 실패다 — `claude-input` 8(root) · 0351 · 0356 · 0357 CLI 의 180 s 시간 초과 셋.

### 8-B. 기준 트리와 달라지는 결과 — AT-01 골든의 새 값

골든 48 가운데 33 은 기준 트리의 값이고 아래 15 만 새 값이다(ΔV1 의 여섯 — 기준 값 둘 · 새 값 넷). 이 절에 없는 차이는 회귀다.

| 시나리오 | 저장(DB 행) | 새 대화 창 | 근거 |
|---|---|---|---|
| `retractReplaced` · `retractRefused` | 거둔 도구의 결과: 성공 · `null` → 실행 안 됨(`host` · `retracted`) · 오류 | 같음 | D-054 |
| `autoReplyWork` | 자동 답이 응답 구간(시작 · 끝 `ended`) 안에 저장된다 | 내부 번호만 밀린다 | D-050 · 0360 D-008 |
| `failAfterText` · `failWithOpenTool` · `failAfterInit` · `workFailAfterInit` · `workEmptyFail` · `ownInputThenFail`(ΔV1) | 실패에서 `error.cause` 가 빠진다 | 같음 | D-058 |
| `failUnbound` | 행 없음(같음) | 오류에서 `cause` 가 빠진다 | D-058 |
| `workFail` | `cause` 가 빠지고 영수증에 구간 id 가 생긴다 | 같음 | D-058 · D-053 K5 |
| `workEmptyError` | 영수증에 구간 id 가 없다 — 저장된다 | 같음 | D-055 |
| `workErrorAfterCompact`(ΔV1) | 영수증에 구간 id 가 없다 — 기준은 저장된 적 없는 구간을 가리켰다(`workEmptyError` 와 같은 결함). 실패가 요약 표시와 다른 새 메시지에 붙는다 | 요약 표시와 오류가 두 메시지로 보인다 | D-055 · D-053 K4 |
| `workOrphans`(ΔV1) | 결과 없는 도구 둘의 정착이 모두 구간의 끝 앞이다 — 기준은 하나만 앞이었다 | 같음 | §3-3 끝의 차례 |
| `compactOnly`(ΔV1) | 요약 표시만 있는 답의 메시지가 `complete` 0 → 1 | 진행 표시가 켜졌다 꺼진다 | D-051 |

- 골든 밖에서 차례만 달라지는 것: 둘째 턴부터 `running` 과 넘긴 입력의 갱신이 `turn.commitUser` · `prompt.accepted` 보다 먼저 나간다 · 새 세션의 확정과 하네스 `session_info_update` 가 이벤트 하나다 · 하위 세션의 idle 이 백그라운드 알림보다 먼저다 · 결과 없는 도구의 정착이 `usage_update` 뒤, 끝 앞이다(Work 구간에 둘 이상 열려 있으면 행과 창의 차례가 바뀐다 — `workOrphans`) · 앞에서 돈 셸의 중간 정착(요약만)이 없다 · 합성 `turn.aborted` · `telemetry` 중계가 없다.

골든 밖에서 행이나 창의 결과가 달라지는 것(ΔV1 — 무작위 대본 2800 을 기준 트리와 견줘 나온 전부, §20):

| 어댑터 | 저장 · 창에서 달라지는 것 | 근거 |
|---|---|---|
| OpenCode | 응답의 사용량이 저장된다 — 기준은 저장하지 않았다 | §8 기존 결함 넷 · D-051 |
| OpenCode | 실패로 끝난 답의 메시지가 본문과 함께 마감되고(`complete` 1) 진행 표시가 닫힌다. Work 는 구간의 끝이 `failed` 이고 영수증이 구간 id 를 싣는다 | D-051 · D-053 K5 |
| OpenCode | 앞 실행(하네스가 스스로 돈 것 · 멈춘 입력 · 실패한 응답)의 늦은 idle 이 새 입력의 턴을 닫지 않는다 — 기준은 턴을 일찍 닫아 뒤의 답 · 도구 · 오류를 턴 밖에 두거나 잃었고, 같은 글을 창에 두 번 그리기도 했다 | D-064 · D-052 |
| Claude | 실패가 그 실패가 난 구간의 메시지에 붙는다 — 기준은 새 메시지나 다른 구간의 메시지에 붙였다 | D-053 K5 · D-055 |
| Claude | 도구를 거둔 뒤 하네스가 입력을 넣어도 그 도구의 결과가 도구가 있는 메시지에 남는다 — 기준은 키 없는 메시지를 새로 만들었다 | D-054 · D-053 K2 |
| Claude | 알림 · 요약만 있는 답도 마감되고(`complete` 1) 진행 표시가 켜졌다 꺼진다. 본문 없는 응답의 사용량이 그 메시지에 붙는다 | D-051 |
| 둘 다 | 답이 시작되기 전에 멈춘 입력도, 확정됐으면 다음 턴 앞에서 저장된다 — 기준은 저장하지 않았다 | §3-3 확정된 입력의 저장 자리 |
| 둘 다 | 끝난 응답의 남은 실시간 글과 앞 응답의 창 오류를 다음 응답의 시작 · 끝이 지운다 | D-051 |

- 버린 응답의 `running` 은 창에 가지 않아(D-050) 앞 오류를 지우지 않는다. 화면은 같다 — 보내기와 멈추기가 먼저 지운다(`chatReducer.ts:1063` · `:1092` · `:1937`).

### 수치 / 전칭 표현 검산

- 앞 사본 96 = 80 + 16. 닿지 않는 16: 0332 · 0334 셋씩 · 0361 넷 · 0358 둘 · 0343 · 0345 · 0352 · 0357 하나씩.
- S-12 25 = 21 + 4. `gate.json protectedTests` 32 = 이번 11 + 21. DRAFT §5 의 후보 32 = 고친 21 + 사본 없는 2(0344) + 원본 그대로 green 9 이고, 후보 밖에서 넷이 더 깨졌다(0346 `session-event-exits` · 0352 CLI · 0356 · 0363).
- ΔV1: S-12 26 = 22 + 4 · `protectedTests` 33 = 11 + 22(더한 하나는 0362 carrier). 골든 48 = 33 + 15 = V1 의 42 + 6. census 235 = 113 + 51 + 65 + 6.
- 옛 생산 줄 33 = 조정자 7 · `subagent-settlement` 7 · `send` 4 · `settle` 3 · `permission-bridge` 2 · 송신기 2 · 한 줄씩 8 파일.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
하네스 메시지 → 어댑터 해석 ─┬→ 옛 묶음 eventBatches → 처리기 pump → 프레임(옛 이벤트) → 조정자 → 발행기 → 송신기
                             └→ ACP 갱신 → 처리기 client → 채널 상태
                                             └→ acp-received: 원천 이벤트(객체)로 짝 ─ takeAcp ─────────┘
송신기: 옛 이벤트 + 짝지은 ACP 갱신 → 세션 이벤트 → DB · 창
```

- 같은 값이 두 길로 가고 끝에서 객체 동일성으로 만난다 — 메시지를 복제하는 연결에서는 만나지 못한다.
- 짝이 있으면 조정자가 만든 사실을 버린다 — 거둔 도구의 정착이 그렇게 사라졌다(§8 결함).

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
하네스 메시지 → 어댑터 해석 → ACP 갱신 · 확장 → 처리기 client
                    └→ run(): 흐름의 끝 · 묶이지 못한 실패 ─────┐
처리기   : 채널 상태 → 갱신 하나 = 세션 이벤트 하나 → 프레임 | 기다리는 줄 | 버림
조정자   : session-facts 로 읽음 → 정착 · 입력 확정 · 실패 저장 → 발행기
송신기   : 묶음 표 → 키 → turn.event · turn.failureEvent(DB) → 같은 이벤트 → 창
앱 사실  : 승인 · 권한 모드 · 작업 폴더 · 활동 → 만드는 자리에서 세션 이벤트 → 발행기
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 처리기 입력 | 옛 묶음 + ACP(짝) | ACP 갱신 · 확장 + `run()` 의 결과 | D-006 · D-036 | SD-01 · ST-01 · AT-02 |
| 턴에 넘기는 값 | `NormalizedEvent` | `ProcessorEvent`(§3-1) | D-046 | VP-04 · ST-01 |
| 구간의 끝 | 포트 idle 또는 끝 이벤트 | 포트 idle 전이 또는 실패를 싣는 idle | D-048 | C13 |
| 실패 | `error` 이벤트 | 닫는 idle 의 `_meta` 분류 · 묶이지 못하면 `run()` | D-047 · D-026 | C2 · C6 · IT-02 |
| 끝의 합성 이벤트 | `telemetry` · `turn.aborted` | 없음 — 사용량 갱신과 idle | D-051 · D-053 | IT-02 · IT-03 |
| 묶음 키를 정하는 것 | 이벤트 종류 | ACP 갱신 이름 · 도구 호출 id · 구간 id | D-012 · D-053 | AR-02 · IT-01 |
| 창 변환 | 송신기 `toScreenEvent` | 없음 — 저장에 보낸 이벤트가 창으로 간다 | D-056 | IT-01 · AT-02 |
| 로그 판정 | 옛 이벤트 이름 · 옛 칸 | ACP 갱신 이름 · 본문 칸 | D-060 | AT-03 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `contracts/session-facts.ts`(새) | 세션 이벤트가 싣는 ACP · `_meta` 를 뜻으로 읽는 순수 함수와 앱 사실의 생성 함수 | 갱신 · 이벤트 → 사실 | 처리기 · 조정자 · 송신기 · 승인 · 턴 조립 |
| 어댑터 · `channel-run.ts`(새, 과도기) | ACP 의 차례와 끝을 정하고 흐름을 끝까지 돌린다 | 하네스 메시지 → 갱신 · `run()` | 처리기(`LiveChannel`) |
| 처리기 `session-runtime.ts` | 어느 프레임의 일인가 · 구간의 끝 · 버리기 | 갱신 → 프레임의 `ProcessorEvent` | 조정자 · 수신 턴 |
| 조정자 · `settle.ts` · `subagent-settlement.ts` | 이 턴의 끝 · 정착 · 입력 확정 · 재시도 | 프레임 → 발행 · 실패 저장 | 턴 조립 |
| 송신기 `persistence-sender.ts` | 묶음 키 · 저장 확인 · 세션 부치기 | 발행 이벤트 → `turn.*` · 창 | 발행기 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-04 | 갱신 → 이벤트 종류 · 옮기는 `oo` 칸 | `session-facts.ts` | 처리기 | `session-facts.ts:74-91` | census A | `C1` — AC4 · D-046 · D-057 · oracle UT · M1 | 갱신 이름 15 → 종류 / 도구 갱신 · 조각 → `session.tool`, `task:` 면 `session.task` / 확정 패치 있음 · 없음 / 실행 안 됨 isError true · false · 없음 / 다른 갱신의 같은 이름 칸 → 안 옮김 | 저장 · 창이 다른 칸으로 접는다 |
| MD-01 / VP-04 | 채널 상태 · 실패 · 사용량 | 〃 | 조정자 · 송신기 | `96-131` · `145-166` · `169-174` | 〃 | `C2` — AC5 · D-048 · oracle UT | 분류 있음(끝 사유 있음 · 없음) / 분류 없음 + error 메시지 있음 · 없음 / `end_turn` / 하위 세션 · non-idle · 다른 종류의 오류 칸 / 묶이지 못한 실패 · 빈 상태 | 실패가 사라지거나 남의 실패가 턴을 끝낸다 |
| MD-01 / VP-04 | 도구 시작 · 끝 · 거둠 | 〃 | 처리기 · 조정자 · 송신기 | `177-212` | 〃 | `C3` — AC5 · D-054 · oracle UT | 끝 상태 셋 × 거둠 표지 있음 · 없음 / 진행 중 · 합성 호출 · 합성 정착 · 표지 / 시작: 이름 있음 · 없음 · 하위 세션 | 거둔 도구가 끝난 도구로 읽힌다 |
| MD-01 / VP-04 | 첫 모델 출력 · 조용함 · 버리는 동안 받는 일 | 〃 | 처리기 · 조정자 | `266-297` | 〃 | `C4` — AC4 · AC5 · D-049 · D-050 · oracle UT | 모델 출력 다섯 × 채널 · 하위, 아닌 것 셋 / 조용함 표 15 / 하위 세션 · 작업 · 조각 ↔ 본문 · 도구 · 정착 | 상태만 온 채널이 답하는 중이 되거나 재시도가 사라진다 |
| MD-01 / VP-04 | 작업 단계 · 하네스 입력 | 〃 | 조정자 | `227-256` | 〃 | — (UT) | 하위 작업 · 터미널 · 사실 없음 · 도구 갱신 / 원문 이어 붙임 · 본문 없음 · 출처 없음 · 다른 메시지 | 부모 도구가 정착하지 않는다 |
| AR-01 / VP-01 | 빈 구간 · 시작 없는 실패 | `acp-lifecycle.ts` | 두 어댑터 · 흉내 | `acp-lifecycle.ts:61-69` | census C | `C5` — AC7 · D-051 · oracle IT-02 | IT-02 1 · 2 · 4(내용 뒤 끝 · 본문 없는 끝 · 시작 없는 실패) | 빈 답의 끝이 없거나 실패 앞에 빈 답이 열린다 |
| AR-01 / VP-01 | 묶이지 못한 실패 | 〃 | 수명 기계 → `run()` | `acp-lifecycle.ts:144-165` · `198-206` · `245-251` · `channel-run.ts:8-16` · `types.ts:56-62` | 〃 | `C6` — AC7 · D-047 · oracle IT-02 | IT-02 6 · IT-03 7(세션 전 실패) | 세션 전 실패가 사라지고 턴이 조용히 끝난다 |
| AR-01 / VP-01 | Claude 의 끝 · 셸 작업 사실 · 하네스 입력의 기록 id | `claude/adapter.ts` · `acp-content.ts` · `acp-lifecycle.ts` | 어댑터 | `adapter.ts:1122-1135` · `1257-1310` · `1039` · `1363` · `acp-content.ts:494-505` · `acp-lifecycle.ts:178-187` | 〃 | — (IT-02 1~5 · 7~10 · IT-03 8 · ΔV1 IT-02 "…답 없이 흐름이 닫히면 · 끊기면" D-065) | IT-02 3 · 5(실패 result · 흐름 끊김) · 7(하네스 입력) · 8 · 9 · 10(셸 · 그 밖 · 알리지 않은 셸) · ΔV1 둘(닫힘 · 끊김) | 내용이 끝 뒤로 가거나 띄운 도구가 정착하지 않는다. 남은 하네스 입력이 사라진다 |
| AR-01 / VP-02 | OpenCode 미룸 | `opencode/v1/channel.ts` | 어댑터 | `channel.ts:270-273` | 〃 | `C7` — AC8 · D-052 · oracle IT-03 · M3 | IT-03 5 · 6(받아들임 · 거절) | 앞 답이 새 입력의 답이 된다 |
| AR-01 / VP-02 | OpenCode 의 끝 | 〃 | 어댑터 | `channel.ts:828-904` · `908-938` · `245-249` · `319` · `1025` · `acp-signals.ts:101-106` | 〃 | `C8`~`C10` — AC8 · D-051 · D-064(ΔV1) · D-066(ΔV2) · oracle IT-03 · M10 | IT-03 1(끝 한 번 · 쉬는 중 idle) · 2(루트 실패) · 3 · 4(시작 전 멈춤) · ΔV1 셋(답 없는 idle 뒤 세션 오류 · 앞 채널의 늦은 끝 · 넘기지 않은 실행) · ΔV2 하나(넘기는 동안 온 앞 실행의 늦은 idle) | 끝이 두 번 나거나, 멈춘 응답이 정상 끝이 되거나, 실패 뒤 턴이 멈춘다 |
| AR-03 / VP-03 | 흉내의 ACP | `claude/mock.ts` | 흉내 | `mock.ts:70-95` | 〃 | M2 — AC9 · D-036 · oracle IT-04 | IT-04 시나리오 14 + 5 | 개발 모드 화면이 비거나 끝나지 않는다 |
| SD-01 / VP-06 | 버리는 응답에서 남는 것 | `session-runtime.ts` | 처리기 | `session-runtime.ts:174-178` | census A · C | `C11` — AC4 · D-050 · oracle ST-01 | ST-01 9 · 10 · 11 | 버린 본문이 다음 답에 섞이거나 하위 작업이 사라진다 |
| SD-01 / VP-06 | 프레임 · 실행 끝 · 배달 · 버리기 | 〃 | 처리기 | `939-1007` · 표지 `236-248` · MCP `1010-1018` | 〃 | `C12` — AC4 · D-047 · D-048 · D-050 · oracle ST-01 · M9 | ST-01 1~14 · 19 | 자동 답이 새 입력의 답이 되거나 턴이 끝나지 않는다 |
| SD-01 / VP-06 | 현재 채널 · 구간의 끝 · 확장 | 〃 | 처리기 | `1240-1275` | 〃 | `C13` — AC4 · D-048 · oracle ST-01 | ST-01 3 · 5 · 15~18 | 내린 채널의 말이 새 턴을 끝낸다 |
| SD-02 / VP-07 | 이 턴의 끝 · 실패 · 받은 수 · 거둠 | `turn-coordinator.ts` | 조정자 | `turn-coordinator.ts:430-459` · `138` | census A · B | `C14` — AC5 · D-048 · D-049 · D-054 · oracle ST-02 | ST-02 1~4 · 22 · 23 · 25 · 27 | 앞 응답의 끝이 이 턴을 끝내거나 재시도가 사라진다 |
| SD-02 / VP-07 | 정착 · 입력 저장 자리 | 〃 | 조정자 | `463-499` · `512-519` | census A | `C15` — AC5 · D-049 · oracle ST-02 | ST-02 1 · 2 · 24 · 29 · 30 | 끼운 입력이 앞 답에 붙거나 결과가 다른 메시지로 간다 |
| SD-02 / VP-07 | 발행 · 실패 저장 · 세션 확정 | 〃 | 조정자 | `336-373` · `525-607` | census A · B | `C16` — AC5 · D-047 · D-057 · oracle ST-02 · M4 | ST-02 18~20 · 22~26 | 실패가 끝보다 먼저 저장되거나 새 대화가 확정되지 않는다 |
| SD-02 / VP-07 | 거둔 도구 · 결과 없는 도구 · 작업의 정착 | `settle.ts` | 조정자 | `settle.ts:64-95` · `122-172` | census A | `C17` — AC5 · D-054 · oracle ST-02 · M5 · M6 | ST-02 4(열린 것 · 끝난 것) · 1 · 3 · 5~15 | 거둔 도구가 성공이나 "결과 없음" 으로 남는다 |
| AR-02 / VP-08 | 묶음 표(어느 갱신이 키를 받나) | `persistence-sender.ts` | 송신기 | `persistence-sender.ts:117-166` | census A | `C18` — AC6 · D-053 · oracle IT-01 · M7 | IT-01 1 · 2 · 9 · 10 | 저장되는 갱신에 키가 없어 저장과 창의 메시지가 어긋난다 |
| AR-02 / VP-08 | K1~K3 · K5 · K6 | 〃 | 송신기 | `293-318` · `416-435` | census B | `C19` — AC6 · D-053 · oracle IT-01 | IT-01 1 · 2 · 9 · 12~18 | 결과가 다른 메시지로 간다 |
| AR-02 / VP-08 | K4 · 세션 확정 | 〃 | 송신기 | `335-362` · `497-498` | census A · B | `C20` — AC6 · D-053 · oracle IT-01 | IT-01 3~8 · 11 · 21~24 | 두 답이 한 메시지가 되거나 실패가 새 메시지로 간다 |
| AR-02 / VP-08 | 실패가 붙는 메시지 · 구간 id | 〃 | 송신기 | `448-460` · 영수증 대조 `479` | census B | `C21` — AC6 · D-055 · oracle IT-01 | IT-01 11~18 | 실패 저장이 던지거나 다른 입력에 붙는다 |
| AR-02 / VP-08 | K5 — 구간 id 없는 `running`(ΔV1) | 〃 | 송신기 | `342-346` | census A | `C23` — AC6 · D-063 · oracle IT-01 | IT-01 "K5 — 첫 내용보다 먼저 온 백그라운드 목록…" 둘: 구간 id 없음(그 구간에 남는다) · 있음(다음 구간으로 바뀐다) | 실패가 다른 메시지에 붙고 영수증이 구간 id 를 잃는다 |
| R-03 / VP-14 | 로그 출구의 조각 · 본문 | `wire-log.ts` | 창 전송 · 표지 기록 | `wire-log.ts:38-59` · `send.ts:53` · `:58` · `turn-coordinator.ts:434` | census D | `C22` — AC3 · D-060 · oracle AT-03 · M8 | AT-03 1~6 | 대화 본문이 prod 로그에 남는다 |
| R-01 · R-02 · MD-02~MD-04 · AR-04~AR-06 | 끝 결과 · 퇴역 · 기존 계약 | 골든 · 훑기 · 기존 시험 | — | 자리 없음(시험 전체) | — | — | — | 앞 계약 · 배치가 조용히 깨진다 |

**census 네 벌**(저장소 루트, ΔV1 시제품 트리 — 모두 종료 0). 순서대로 검색 113 · 51 · 65 · 6줄, 운반 후보 92 · 43 · 55 · 4, 목록 95 · 37 · 42 · 6, 제외 16 · 8 · 17 · 0, 미분류 0 · 목록만 0 이다. C 의 검색식은 ΔV1 이 `kind !==` 와 `receivedInputs` 를 더했다. ΔV2 는 생산 코드를 바꾸지 않으며, 이 트리에서 다시 돌린 결과도 같다.

```bash
C=.agents/skills/handoff-verify/scripts/site_census.mjs; F=app/src/agent; D=$F/adapters; L=$F/features/sessions
T=$F/features/chat/turn-coordinator.ts; P=$F/app/agent-host/persistence-sender.ts; X=$F/contracts/session-facts.ts; Z=$F/features/chat/settle.ts
G="-g '!*.test.*' -g '!*.testfixture.*'"
# A — 갱신의 뜻을 읽는 줄 · 정착
node $C --search "rg -n \"\\b(sessionUpdate|stopReason)\\b|\\b(sessionEventOfAcp|acpOf|channelStateOf|failureOf|usageOf|toolCallOf|toolStartOf|toolFinalOf|retractedToolOf|taskOf|receivedInputOf|isModelOutput|isQuiet|isBackgroundScoped|sessionPatchOf|toolSettlementEvent|settlementOf|settleRetractedToolRun)\\(|processor\\.inserted\" $F/app $F/features $F/contracts $G" \
  --sites $X:74-91,$X:96-131,$X:145-166,$X:169-198,$X:203-212,$X:227-256,$X:266-316,$Z:64-95,$Z:122-172,$L/session-runtime.ts:174-178,$L/session-runtime.ts:236-248,$L/session-runtime.ts:939-1018,$L/session-runtime.ts:1240-1275,$T:138,$T:430-459,$T:463-499,$T:512-558,$T:573-607,$P:117-166,$P:335-362,$F/app/agent-host/bootstrap.ts:511 \
  --excluded $L/acp-session-state.ts:64,$L/acp-session-state.ts:73,$L/acp-session-state.ts:87,$L/acp-session-state.ts:145,$L/acp-session-state.ts:149,$L/acp-session-state.ts:154,$L/acp-session-state.ts:159,$L/acp-shadow.ts:18,$L/acp-shadow.ts:25,$L/acp-shadow.ts:26,$L/acp-shadow.ts:28,$L/acp-shadow.ts:30,$L/acp-shadow.ts:35,$L/acp-shadow.ts:38,$L/acp-shadow.ts:40,$L/acp-shadow.ts:41
# B — 메시지 키 · 구간 id
node $C --search "rg -n \"\\b(messageKey|messageKeySource|assistantMessageKey|responseBoundaryId|segment)\\b\" $F/app $F/features $F/contracts $G" \
  --sites $X:116-131,$X:145-166,$P:293-318,$P:335-362,$P:416-435,$P:448-500,$T:336-373,$T:441-449 \
  --excluded $T:245,$T:247,$T:255,$T:263,$T:468,$T:474,$T:481,$T:488
# C — 채널의 끝 · 실패 · 하네스 입력의 출구
node $C --search "rg -n \"\\b(stopReason|unbound|receivedInputs)\\b|kind: '(ended|failed)'|kind [!=]== '(ended|failed)'|\\b(applyAcpSignals|channelRun)\\(|lifecycle\\.close\\(\" $D app/src/node/adapters $L $G" \
  --sites $D/common/acp-lifecycle.ts:61-69,$D/common/acp-lifecycle.ts:144-165,$D/common/acp-lifecycle.ts:198-206,$D/common/acp-lifecycle.ts:245-251,$D/common/channel-run.ts:8-16,app/src/node/adapters/common/types.ts:56-62,$D/opencode/v1/channel.ts:245-249,$D/opencode/v1/channel.ts:319,$D/opencode/v1/channel.ts:1025,$D/opencode/v1/acp-signals.ts:101-106,$D/claude/acp-signals.ts:112,$D/claude/adapter.ts:1039,$D/claude/adapter.ts:1363,$D/opencode/v1/channel.ts:828-904,$D/opencode/v1/channel.ts:908-938,$D/claude/adapter.ts:1122-1135,$D/claude/adapter.ts:1257-1310,$D/claude/mock.ts:70-95,$L/session-runtime.ts:174-178,$L/session-runtime.ts:962-968 \
  --excluded $L/acp-shadow.ts:28,$D/opencode/v1/acp-signals.ts:31,$D/opencode/v1/acp-signals.ts:33,$D/opencode/v1/acp-signals.ts:35,$D/opencode/v1/acp-signals.ts:39,$D/claude/acp-signals.ts:42,$D/claude/acp-signals.ts:43,$D/claude/acp-signals.ts:49,$D/claude/acp-signals.ts:51,$D/claude/acp-signals.ts:52,$D/claude/acp-signals.ts:53,$D/common/acp-content.ts:85,$D/common/acp-content.ts:86,$D/common/acp-content.ts:89,$D/common/acp-content.ts:551,$D/common/acp-port.ts:189,$D/common/acp-port.ts:190
# D — 로그 출구
node $C --search "rg -n \"\\b(wireLog|stripMessageContent)\\(\" app/src $G" \
  --sites app/src/node/infra/ipc/wire-log.ts:38-59,app/src/node/infra/ipc/send.ts:53,app/src/node/infra/ipc/send.ts:58,$T:434
```

| 제외 줄 | 사유 |
|---|---|
| A · `acp-session-state.ts` 7줄 | 채널 상태(foreground · 하위 세션 · 백그라운드 등록 · 옵션) — 바꾸지 않는다 |
| A · C · `acp-shadow.ts` 9줄 | 그림자 기록 — 로그만 쓴다 |
| B · `turn-coordinator.ts` 8줄 | 사용자 메시지의 키(요청 키에서 계산) — 답의 묶음 키가 아니다 |
| C · `claude/acp-signals.ts` 6줄 · `opencode/v1/acp-signals.ts` 4줄 | 하네스 결과 → 끝 사유 표 — 바꾸지 않는다 |
| C · `acp-content.ts:85` · `:86` · `:89` | 하위 세션의 끝 — 바꾸지 않는다 |
| C · `acp-content.ts:551` · `acp-port.ts:189` · `:190` | 실패 신호 만들기 · 신호 차례 잇기 — 바꾸지 않는다 |

- 핵심 자리의 줄 범위는 `gate.json coreSites` 가 정본이다. 표의 자리보다 좁은 것: C3 `203-212` · C8 `834-839` · C9 `859-863` · C10 `872-893` · C13 `1240-1252` · C14 `441-457` · C16 `550-558` · C17 `146-157` · C18 `142-166` · C19 `303-318` · C20 `361-362` · C21 `450-460`. C23 은 조건이 한 줄뿐이라 앞뒤 줄까지 잡아 줄이 밀려도 항을 잃지 않게 했다.
- **핵심 자리를 고른 기준**: UT 만 지키는 규칙(C1~C4)은 모두 넣고, 보호 시험이 지키는 규칙은 결정마다 대표 자리 하나를 넣었다. 뺀 자리(셸 작업 사실 · 흉내의 차례 · 세션 확정의 부치기 등)도 §8 의 470 변이에서 pair 시험이 잡았다.
- **선언 경계**
  - prod 디버그 로그에 남는 것: 도구 입출력(`content` · `rawInput` · `oo.settled`) · 승인 요청의 내용 · 알림의 요약. 0144 가 정한 제거 대상은 메시지 본문이다. 압축 갱신은 요약 본문을 싣지 않는다.
  - 첫 실패가 턴을 끝낸 뒤의 실패(끝 사유 없는 idle)는 저장 · 창에 내지 않는다 — 기준과 같다.
  - 세션을 정하지 못한 실패의 창 오류는 메시지 키가 없다 — 저장할 세션이 없다.
  - (ΔV1) OpenCode 에서 멈춘 입력의 중단이 서버에서 끝나기 전에(약 100 ms) 다음 입력을 넘기면, 그 늦은 끝이 새 응답을 닫거나 중단이 새 입력에 걸려 턴이 끝나지 않는다. 기준 · r1 · 시제품이 같고 원인은 `submit` 이 멈춘 입력을 정리하지 않는 것이라, INDEX `## 새 handoff 후보` 로 보낸다.
  - (ΔV1) OpenCode 가 답을 낸 idle 뒤에 알린 세션 오류는 저장 · 창에 내지 않는다 — 기준과 같다(실물 CLI 로 확인).
  - (ΔV2) 값을 읽는 때를 바꾼 고장(먼저 잡아 둔 값 ↔ 쓰는 순간의 값) 가운데 열셋은 시험이 잡지 않는다 — 관측 결과가 같거나 프로덕션에서 닿지 않는 자리다. 자리마다의 이유는 §21 표다.
  - (ΔV2) OpenCode 에 입력을 넘기는 동안(서버가 받기 전) 세션 오류가 오면 채널이 넘기던 요청을 끊는다(`channel.ts:886-895` → `:942`). 그 턴은 원래 오류 대신 `AbortError` 로 끝난다. 기준과 같아 INDEX `## 새 handoff 후보` 로 보낸다.
  - 갱신과 옛 묶음의 상대 차례는 규범이 아니다(0363 D-038). 규범은 §3-2~§3-4 의 차례와 AT-01 의 결과다.
- 열린 입력 집합: 갱신 이름 → 이벤트 종류는 `AcpSessionUpdate` 의 이름 전체를 키로 갖는 `Record` 라 새 이름이 빠지면 컴파일되지 않는다. 송신기의 묶음 표는 모르는 갱신에 키를 주지 않는다 — 데이터 호스트가 새 이름을 저장하기 시작하면 이 표에도 넣어야 한다.
- 같은 규칙의 SSOT: 갱신의 뜻은 `session-facts.ts`, `_meta` 이름과 쓰기는 `acp-oo-meta.ts`(0362), 끝과 차례는 수명 기계다. 처리기 · 조정자 · 송신기는 갱신 이름을 직접 비교하지 않고 이 함수로 읽는다(송신기의 묶음 표만 예외).
- 선택 칸: `oo.isError` 는 실행 안 됨에만 있다 — 없으면 데이터 호스트 · 창이 갱신의 상태로 정한다. `messageKeySource` 는 `owner` 하나이고 없으면 지금 묶음이다.
- 시간·부하에 기대는 시험: 없음 — 기다림은 `vi.waitFor`(setup 배율)이고, oracle 의 시험 시간 상한 1 s 는 가장 긴 사례(53 ms)의 약 20배다.
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `agent/contracts/session-facts.ts`(새) · `session-facts.test.ts`(새 UT) | 갱신의 뜻 | 갱신 → 세션 이벤트 · 읽는 함수 · 앱 사실 생성 함수 | 순수 단위(UT) |
| `agent/adapters/common/{acp-lifecycle,acp-content,acp-oo-meta,acp-port}.ts` · `channel-run.ts`(새, 과도기) | 끝 · 묶이지 못한 실패 · 작업 사실 | `applyAcpSignals` · `unbound` · 하네스 입력의 기록 id · 셸 · 그 밖의 작업 사실 · `channelRun` · `acpSourceOf` 삭제 | IT-02 · IT-03 · UT |
| `agent/adapters/claude/{adapter,acp-signals,mock}.ts` | Claude · 흉내 | 끝의 차례 · 흐름 실패의 끝 · `run` · 흉내의 ACP | SDK 흉내(IT-02) · 시나리오(IT-04) |
| `agent/adapters/opencode/v1/{channel,acp-signals}.ts` | OpenCode | 넘기는 동안 미룸 · 끝의 조건 · 루트 실패의 끝 · 시작 전 멈춤 · `run` | 서버 흉내(IT-03) |
| `node/adapters/common/types.ts` · `node/contracts/ports.ts` | 끝 상태 타입 | §3-1 | typecheck |
| `agent/features/sessions/{session-runtime,acp-session-state,session-publisher,supervisor}.ts` · `acp-received.ts` 삭제 | 처리기 | §3-2 | 흉내 채널(ST-01) |
| `agent/features/chat/{turn-coordinator,settle,subagent-settlement,stop-subagent,turn-sinks}.ts` | 조정자 · 정착 | §3-3 | 흉내 처리기(ST-02) |
| `agent/app/agent-host/{persistence-sender,bootstrap}.ts` · `agent/contracts/session-publisher.ts` | 송신기 · 발행 계약 | §3-4 · `toScreenEvent` 삭제 · 제목 조건(D-057) | 흉내 링크(IT-01) |
| `agent/app/chat-turn/{approval,deps,index,permission-mode-observer,send,turn-context}.ts` · `features/approvals/permission-bridge.ts` · `features/chat/{session-activity-projector,pending-message-queue}.ts` · `shared/{ipc,session-events}.ts` | 앱 사실 | 만드는 자리에서 세션 이벤트(D-056) · 활동 스냅샷 `type` 삭제 | VP-10 · VP-11 |
| `node/infra/ipc/wire-log.ts` | 로그 판정 | D-060 | AT-03 |
| `docs/arch/backend/{adapters,background-tasks,runtime-ipc,provider-runtime,observability}.md` · `docs/TRD.md` · `app/src/agent/AGENTS.md` · ADR-022 · ADR-027 | 현재 상태(D-035) | `run()` · `processor.inserted` · 짝 장치 삭제 · 턴의 끝 · 기록하지 않는 조각의 이름 | AT-02 · `check-doc-inventory --check` |
| `app/scripts/ui-thread-rules.mjs` · `app/scripts/e2e/session-events-harness.testfixture.ts` · `docs/generated/inventory.md` | 시험 자리 · 공용 하네스 | 새 보호 사본 셋 등록 · 하네스가 처리기 이벤트를 그대로 조립에 넘긴다 · 산출 목록 갱신 | `check-ui-thread` · AT-01 · 0359 · 0360 골든 |

- 참조 구현: [`prototype.patch`](prototype.patch) — 시제품 52 파일(보호 사본 · S-12 · `docs/handoff` 제외). 기준 트리에 그대로 붙고 이 plan 의 좌표는 그 결과 기준이다. 규범은 §3-1~§3-4 · AC 이고, 코드 모양은 구현자가 고른다(D-018).
- ΔV1 의 참조 구현: [`prototype-dv1.patch`](prototype-dv1.patch) — r1 위의 생산 3 파일(`persistence-sender.ts` · `opencode/v1/channel.ts` · `claude/adapter.ts`). `prototype.patch` 의 같은 자리에는 §20 의 결함 셋이 그대로 있으니 다시 적용하지 않는다.
- `session-facts.ts` 와 `session-facts.test.ts` 의 경로 · 내보내는 이름은 `gate.json` 의 C1~C4 · M1 이 부른다.
- UT 는 구현자가 더할 수 있다 — `session-facts.test.ts` 의 사례를 줄이면 C1~C4 의 변이가 살아난다.

### 비보호 시험 이전 — 구현자 몫

시제품에서 실패하는 비보호 시험 39 파일은 흉내가 옛 묶음을 내거나 옛 이벤트를 기대해서다. 이 plan 은 사본을 만들지 않았다 — 아래 표로 옮긴다.

| pair | 옮길 파일 | 그대로 green |
|---|---|---|
| VP-09 처리기 | `session-runtime{,.settings,.prompt,.prepare,.insertion}.test.ts` 5 | `acp-session-state{,.cancel}` · `acp-shadow` · `supervisor` 4 |
| VP-10 조정자 | `turn-coordinator{,.turn-failure,.response-boundary,.message-identity,.confirm}` · `settle` · `subagent-settlement` · `permission-bridge` 8 | `stop-subagent` · `turn-sinks` · `session-activity-projector` 3 |
| VP-11 송신기 · 턴 조립 | `agent-host/` 의 `persistence-sender*` 5 · `settlement.contract` · `chat-turn/` 17(`gate.json` VP-11) = 23 | — |
| 게이트 밖(CI) | `app/native-history.test.ts` 2 사례 · `node/infra/ipc/wire-log.test.ts` 2 사례 · `node/infra/test-environment.hostile.test.ts`(`opencode-runtime` 을 옮기면 green) | — |

- VP-16 도 이 이전을 기다린다: `agent-host/` 의 `persistence-sender{,.contract,.scenarios}` · `settlement.contract` 네 시험이 지운 `acp-received.ts` 를 import 한다.
- 표본: `persistence-scenarios` · `concurrency-identity` · `publisher`(chat-turn) · `turn-failure.scenario` · `turn-publisher` 의 `.testfixture.ts` 다섯은 생산 typecheck(`tsconfig.node.json`)에 든다.
- 타입만 고칠 것: `scripts/e2e/artifact-sdk-live` · `send.agent-profile` · `session-resources.claude-assembly` · `mcp-reconcile` · `data/app/handlers/session.load` · 창 `statusLine.waitPhase` 의 `.test.ts`.

| 옛 흉내 · 기대 | 옮긴 모양 |
|---|---|
| `eventBatches` 를 내는 채널 | `req.acpClient.update({ sessionId, update })` 를 부르고 `run()` 이 `{ unbound: [] }` 로 풀리는 채널 |
| `message.delta` · `message.reasoning.delta` · `message.completed` · `message.reasoning` | `agent_message_chunk` · `agent_thought_chunk` · `agent_message` · `agent_thought` |
| `tool.call.started` · `completed` · `retracted` | `tool_call_update` `in_progress` · `completed`/`failed`(실행 안 됨은 `cancelled` + `_meta` isError) · `cancelled` + `_meta` retracted |
| `telemetry` | `usage_update`(`_meta` usage) 다음 `state_update` idle + 끝 사유 |
| `error` · `turn.aborted` | idle `error` + `_meta` error(세션 전이면 `run()` 의 `unbound`) · idle `cancelled` |
| `session.updated` | `session_info_update` + `_meta` session |
| `subagent.task` | `subagent_update` + `_meta` task · 하위 세션 `subagent:<호출>` 의 갱신 |
| `input.echo` · `input.received` | `user_message`(prompt 응답의 `messageId`) → 처리기가 `processor.inserted` · `user_message` + `_meta` origin |
| 응답의 시작(옛 이벤트에는 없다) | 첫 내용 앞의 `state_update` running — 없으면 그 끝이 이 턴의 끝이 아니다(D-048) |

- 기대를 바꿀 수 있는 이유는 셋이다: 이벤트 모양이 세션 이벤트다(합성 끝 · 짝 장치 · 사용량 없는 `telemetry` 가 없다) · §8-B 의 결과 차이 · §3-2~§3-4 의 차례. 그 밖의 기대가 바뀌면 회귀로 보고 원인을 찾는다.
- 확인: 옛 시험의 이벤트를 자동으로 ACP 로 바꿔 시제품에서 돌렸다 — 처리기 83/98 · 조정자 77/92 · 송신기 27/50 · `opencode-continuation` 11/11. 남은 실패는 모두 위 셋이거나 흉내에만 있는 이벤트 이름 · 변환 도구의 빈틈이었다.

### 테스트 가능성

- 별도 순수 파일: `session-facts.ts` — 포트 · 공용 타입만 import 한다.
- 순서 관측: 처리기 client 의 갱신 열(IT-02 · IT-03) · 발행과 저장 호출을 한 줄로 적은 열(ST-02) · 저장 링크와 창의 열(IT-01).
- 기존 메커니즘 재사용: OpenCode 의 미룸은 기존 `submitting` 큐가 갱신까지 싣는다 — 백그라운드 목록만 바로 낸다(M3 이 맞바꿔 잰다).

## 12. End-to-end 영향

### producer → consumer

```text
어댑터(갱신) → 처리기(세션 이벤트) → 조정자(정착 · 실패) → 송신기(키) ┬→ turn.event · turn.failureEvent → 수신기 → 기록기 → DB
앱(승인 · 모드 · 활동) ──────────────→ 발행기 ──────────────────────────┴→ oo:chat:event → 창 store · wire 로그
```

- producer 기준: 갱신의 이름 · `_meta` 가 정한다. 앱 사실만 `oo` 에 산다.
- consumer 파생 규칙: 데이터 호스트 · 창은 0359 · 0360 그대로다. 저장과 창이 같은 이벤트를 받고, 창에만 `oo` 의 화면 칸(키 출처 · 산출물 참조)이 더해진다.
- 합성값이 정본을 우회하는가: 아니오 — 정착(`oo.settled`)은 결과 없는 도구에만 만들고, 거둔 도구는 받은 갱신에 싣는다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| 처리기 그림자 client · 채널 상태 | 같은 갱신을 받는다. `currentSegment` 만 없어진다 | AC4 · AC11 |
| 제목 생성(`bootstrap.ts:511`) | 조건이 확정 패치 · 채널 응답의 끝으로 바뀐다 — 거는 시점은 같다 | AC1 · AC5 |
| 재시도 · 수신 턴 조건 | 조용한 갱신을 세지 않아 기준과 같다 | AC4 · AC5 |
| 개발 모드 흉내의 화면 | 갱신으로 그린다 | AC9 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 채널을 띄울 때 `run()` 을 한 번 부른다. 턴-스코프 어댑터(`pushTurn` 없음)도 같은 길이고 구간의 끝에서 채널을 닫는다.
- 취소/중단: 창에는 중단 정착을 바로 내고, 그 응답의 끝은 다음 프레임이나 열린 수신 프레임이 싣는다(D-050).
- 종료/quit/crash: 수명 기계의 `close()` 가 열린 구간을 `cancelled` 로 닫은 뒤 `unbound` 를 모은다. 데이터 호스트 유실의 길은 바꾸지 않는다.
- retry/timeout/partial failure: 재시도는 답이 하나도 오지 않은 예외뿐이다. 실패 저장이 거부되면 그 턴은 더 저장하지 않고 창으로 바로 보낸다(IT-01 31).
- cleanup/rollback: 채널을 내리면 대조 중인 삽입 · 예약 · 부르는 중인 MCP 도구를 비운다.
- **다중 저장소 쓰기**: 이번에 새로 생기는 조합은 없다 — 턴 저장(DB)과 창 통지의 차례는 기존과 같다(저장 확인이 필요한 이벤트만 기다린다).

## 14. 성능 / 상한 / 최적화

- 새 출력: 갱신 하나당 세션 이벤트 하나 — 기준의 저장 · 창 이벤트 수와 같거나 적다(합성 끝 이벤트 0).
- 새 요청 수: 0. 조각의 IPC 횟수도 그대로다.
- 상한: 기다리는 줄(`unframed`)은 다음 턴이 비운다. 두 어댑터는 `terminal_output_chunk` 를 내지 않으므로(검색 0) 턴 밖에서 쌓이는 조용한 갱신은 설정 변경 · 알림 · 백그라운드 작업의 시작과 끝만큼이다. 기준도 같은 갱신을 `acp-received` 의 줄에 모아 두었다.

## 15. 외부 구현 포트 / 문서 계약

- 외부 구현자: 없음. `LiveTurn` 구현은 저장소 안의 셋(Claude · OpenCode · 흉내)이다.
- 새 `_meta` 자리는 하네스 입력 `user_message` 의 `com.orcinus-orca/nativeMessageId` 하나이고, 이름은 이미 `agent_message` 가 쓴다(0362).

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 거둔 도구는 열린 것만 실행 안 됨 | 0239 D-006 · D-008 | D-054 | 복구 |
| 저장 · 창 이벤트와 구간 규칙 | ADR-027 · ADR-028 | D-046 · D-055 | 유지 — ADR-027 에 짝 장치를 지웠다는 한 줄을 더한다 |
| 삽입 확정의 대조 | ADR-022 | D-046 | 대조 · 자리는 유지, 신호 모양만 바꾼다 — ADR-022 후속 절 |
| 발행기 단계 순서 | 0346 | 발행 값의 타입 | 유지 |
| 로그의 조각 · 본문 | 사용자 결정 2026-07-18 · 2026-07-22 | D-060 | 복구 |
| 의존 방향 · 교차 feature import 금지 | `app/src/AGENTS.md` | `session-facts.ts` 는 `contracts/` | 유지(VP-16 · lint) |

- **review 사실**(PASS 뒤 발견한 결함 — 원인은 §8 의 표): 거둔 도구와 OpenCode 사용량(ΔV1 에서 확인)은 0359, Work 빈 실패와 로그 본문은 0360 범위다. 두 handoff 의 `tests/` 에 그 시나리오가 없다(`retract` · `wire-log` · Work 의 빈 실패 · 0359 의 `opencode` 검색 0). 이 턴에서는 review 를 열지 않는다.

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| S-12 사본 25 가 구현 전 red | 다음 차례가 같은 브랜치의 0364 구현이다 — 그 사이 앞 handoff 게이트를 다시 돌리지 않는다(0362 · 0363 선례). typecheck 는 통과한다 |
| (ΔV1) 이 커밋부터 r2 까지 PR CI 가 보호 사례 10(새 9 · 고친 1)으로 red | 사본은 이미 트리에 있어 원본과 함께 바꿔야 훅을 지난다(0363 ΔV1 선례). 다음 차례가 같은 브랜치의 r2 다 |
| (ΔV1) 답 없는 OpenCode idle 뒤에 오류도 답도 오지 않으면 턴이 열려 있다 | 기준과 같다. 실물 1.19.0 에서 그런 idle 은 뒤에 세션 오류가 오거나 사용자가 멈춘 경우뿐이었다. 그 상태에서 멈추면 서버가 쉬는 세션의 중단에도 idle 을 다시 알려 턴이 끝난다(실물 서버 · 대본) |
| 바뀌는 생산 파일이 많다(38) | 셋이 한 타입으로 이어져 나눌 수 없다(§4). 참조 구현과 자리 22 · 변이 186(ΔV1 — 23 · 192 · ΔV2 — 23 · 193)으로 되돌아감을 막는다 |
| 비보호 시험 36 이 이전 중에 기대를 잃는다 | §11 의 "바꿀 수 있는 이유 셋" · VP-09~VP-11 이 게이트에 있다 |
| 시제품 좌표와 구현 좌표가 다르다 | 핵심 자리 범위는 시제품 기준 — 검증자가 좌표를 고칠 수 있다(0359~0363 선례) |
| 게이트 시간의 PC 비율 | 최대 2.1배에서도 540 s(§19) |
| `term_mutants.mjs` 는 출력이 64 KB 를 넘으면 파이프에서 잘린다(`:164-165`) | 자리 하나에 변이 약 200 부터다. 지금 가장 큰 자리는 21 이다 — 자리를 합치지 않는다 |

- 되돌리기 어려운 결정: 없음 — DB 형식 · 창 계약 · ACP 확장 이름을 바꾸지 않는다. `run()` 과 `processor.inserted` 는 앱 안의 계약이다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 `app/src` 38 — 새 2(`session-facts.ts` · `channel-run.ts`) · 삭제 1(`acp-received.ts`) · 바뀜 35(§11 표).
- 시험 · 스크립트: `session-facts.test.ts`(새) · `acp-received.test.ts`(삭제) · `ui-thread-rules.mjs` · `session-events-harness.testfixture.ts` · 비보호 시험 39 · 표본 5 · 타입만 6.
- 문서 10: `docs/arch/backend/` 다섯 · `docs/TRD.md` · `app/src/agent/AGENTS.md` · ADR-022 · ADR-027 · `docs/generated/inventory.md`.
- 보호 사본: `gate.json protectedTests` 33(새 11 + S-12 22) + CLI S-12 4.
- ΔV1(r2): 생산 3 파일(§11) · 보호 사본 여섯은 설계 커밋이 원본과 함께 바꿨다. 현재 상태 문서는 이미 맞다 — `docs/arch/backend/adapters.md:74` · `:178`.
- ΔV2(r3): 생산 0 파일. 보호 사본 하나(IT-03)는 설계 커밋이 원본과 함께 바꿨다. 현재 상태 문서도 그대로다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정 — 시제품 트리)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 포트 · 판독 | VP-01 1.3 s · VP-02 1.1 s · VP-03 1.0 s · VP-04 0.9 s · VP-05 4.0 s = 8.4 s | C1 17 · C2 21 · C3 9 · C4 16 · C5 3 · C6 1 · C7 2 · C8 9 · C9 4 · C10 3 · M1~M3 3 = 88 × ≈ 1.0 s | ≈ 99 s | 240 s |
| T2 — 처리기 · 조정자 · 정착 · 송신기 | VP-06 1.2 s · VP-07 1.0 s · VP-08 1.2 s · VP-09 2.3 s · VP-10 1.6 s · VP-11 7.3 s = 14.6 s | C11 3 · C12 19 · C13 3 · C14 19 · C15 7 · C16 6 · C17 3 · C18 5 · C19 12 · C20 5 · C21 5 · M4~M7 · M9 5 = 92 × ≈ 1.05 s | ≈ 111 s | 265 s |
| T3 — 창 · 저장 끝 상태 · 로그 · 회귀 | VP-12 2.8 s · VP-13 1.4 s · VP-14 0.7 s · VP-15 19.6 s · VP-16 3.3 s = 27.8 s | C22 5 · M8 1 = 6 × ≈ 0.7 s | ≈ 32 s | 95 s |
| 전체 | | 변이 186 | **≈ 242 s + 깨끗한 oracle 8 s + 대조 · 심기 6 s = 256 s** | **600 s** |

- 측정 방법: 시제품 트리 게이트 실측 245 s — 보호 32/32 동일 · 변이 186 red 186(green 0) · pair 12/13. 실패 하나는 VP-16 이고, 아직 옮기지 않은 시험이 지운 파일을 import 하는 4건과 측정용 임시 파일 2건이다. VP-09~VP-11 은 옮기기 전이라 기준 트리에서 쟀다(11 s).
- 사용자 PC: 앞 다섯 handoff 의 구현 게이트가 이 컨테이너 검증 게이트의 1.6~2.1배였다(0356 162/85 · 0357 170/81 · 0360 154/82 · 0362 240/126 · 0363 312/193, 평균 1.88) → 410~540 s. 작업 예산은 그 비율을 넣어 나눴다 — 저장한 패치로 다시 만든 트리의 실측은 T1 111 s(PASS · 변이 88/88 red) · T3 32 s(실패는 옮기지 않은 시험 4건의 VP-16 하나)다.
- 예산을 넘던 안: 자리 29 · 변이 216 은 338 s(PC 최대 710 s)였다. 보호 시험이 지키는 규칙의 자리 일곱을 빼고, oracle 의 시험 시간 상한을 3 s → 1 s 로 줄였다(가장 긴 사례 53 ms).
- ΔV1 실측(시제품 트리 — 변이 192 = V1 186 + C10 3 + C23 3): T1 101 s · T2 111 s · T3 33 s, 게이트 경과 **250 s / 600 s**. 결과는 PASS — 보호 33/33 동일 · pair 16/16 · 변이 192 red · SKIP 0. 구현 PC 는 r1 의 494 s 에 변이 여섯(약 2.0 s 씩)을 더해 약 506 s 로 본다. 작업 예산은 그대로다.
- ΔV2 실측(이 트리 — 변이 193 = 등록 10 + verify 2 회귀 183): 게이트 경과 **295 s / 600 s**, 결과는 PASS — 보호 33/33 동일 · pair 16/16 · 변이 193 red · SKIP 0. 구현 PC 의 r2 는 465 s 였고 더한 것은 M10 하나(약 2 s)다. 작업 예산은 그대로다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### 19-S. 앞 handoff 보호 원본 S-12(D-020)

원본과 사본을 같은 내용으로 함께 고쳤다. 고친 이유는 하나다 — 흉내 채널이 옛 묶음을 냈거나 처리기 · 조정자의 옛 이벤트를 읽었다. 단언이 지키는 계약은 그대로다. 시제품에서는 모두 green 이다.

| 원본 → 사본 | 바뀐 것 | 기준 트리 |
|---|---|---|
| `0346/tests/session-publisher.test.ts` → `features/sessions/session-publisher.stages.test.ts` | 표본 이벤트를 `session.message` 로 | green 7/7 |
| `0346/tests/session-publisher-exits.test.ts` → `scripts/policy/session-event-exits.test.ts` | 합성 중단의 중계 자리 둘을 표에서 뺀다 | red 1/4 |
| `0346/tests/session-order.test.ts` → `app/agent-host/session-order.test.ts` | 흉내 이벤트를 세션 이벤트로 · `takeAcp` 주입 삭제 · 이름표 셋 | red 7/7 |
| `0347/tests/session-runtime.acp-port.test.ts` | 채널은 `run()` · 받은 이벤트가 그 갱신임을 본다 | red 2/2 |
| `0350/tests/{session-runtime.acp-state,session-runtime.port-state,post-turn.port-hold}.test.ts` | 채널은 `run()` 과 갱신 · 끝 이벤트 대신 사용량과 idle | red 2/2 · 11/11 · 3/3 |
| `0351/tests/session-runtime.acp-scope.test.ts` | 채널은 `run()` | red 4/4 |
| `0352/tests/session-runtime.{acp-config,acp-config-defaults}.test.ts` | 채널은 `run()` · 응답은 running → idle | red 4/4 · 3/3 |
| `0353/tests/session-runtime.acp-prompt.test.ts` | 채널은 `run()` · 끝 · 실패를 idle 로 읽는다 | red 11/12 |
| `0353/tests/opencode-acp-prompt.test.ts` → `app/chat-turn/` | 확정은 표지, 거부는 실패를 실은 idle 로 읽는다 | red 2/4 |
| `0354/tests/session-runtime.acp-insertion.test.ts` | 확정 신호는 `processor.inserted` · 짝 없는 삽입은 갱신만 온다 | red 7/7 |
| `0354/tests/turn-coordinator.insertion.test.ts` → `features/chat/` | 흉내 이벤트를 세션 이벤트로 | red 4/4 |
| `0354/tests/{claude,opencode}-insertion-confirm.test.ts` → `app/chat-turn/` | 턴 이벤트를 실은 갱신의 이름으로 읽는다 | red 1/1 · 3/3 |
| `0355/tests/session-runtime.acp-requests.test.ts` | 채널은 `run()` | red 8/8 |
| `0355/tests/user-requests.test.ts` → `app/chat-turn/acp-user-requests.test.ts` | 승인 카드를 `session.permission` 으로 읽는다 | red 4/4 |
| `0356/tests/claude-acp-background.test.ts` → `adapters/claude/adapter.acp-background.test.ts` | 작업 사실만 실은 터미널 갱신(D-059)을 거른다 — IT-02 가 본다 | green 3/3 |
| `0357/tests/session-runtime.acp-cancel.test.ts` | 채널은 `run()` · 끝은 idle | red 4/4 |
| `0363/tests/session-runtime.background-facts.test.ts` | 채널은 `run()` | red 3/3 |
| `0362/tests/opencode-acp-fact-carrier.test.ts` → `adapters/opencode/v1/acp-fact-carrier.test.ts`(ΔV1) | "답 없는 idle 뒤 온 세션 오류" 한 사례: idle 둘(정상 끝 + 끝 사유 없는 실패) → 실패로 닫는 idle 하나. 옛 단언은 r1 의 D3 을 고정하고 있었다(D-064) | red 1/8 · r1 도 red 1/8 |
| CLI: `0333/tests/claude-input` → `src/agent/app/` · `0342/tests/{claude-context-window,claude-live-channel}` · `0352/tests/claude-acp-config` → `scripts/e2e/`(모두 `.cli.integration.test.ts`) | 세션 확정 · 실패 · 끝을 세션 이벤트로 읽는다 | red 13/13(게이트 밖 — CI) |

- 경로가 하나인 행의 사본은 `app/src/agent/features/sessions/` 의 같은 이름이다. 합: vitest 21 파일 100 사례 — 기준 트리 red 84 · green 16.
- ΔV1 이 더한 0362 행은 위 합에 넣지 않았다. 끝 사유 없는 idle 의 규칙(D-027)은 `acp-lifecycle.failure.test.ts` 와 Claude `acp-fact-carrier.test.ts`(둘 다 VP-15)가 계속 본다.
- 설계 커밋은 원본과 사본을 같은 내용으로 함께 바꾼다(훅). 되돌린 기준 트리에서 `tsc` 셋(node · test · web) 0 오류 · 사본 25 eslint 0 · `check-ui-thread` OK · 원본과 사본 25/25 같음을 봤다.

### gate.json

[`gate.json`](gate.json) 이 정본이다 — `base` `5871cdf664433e3e3846ed50f8b04d06dd5cc2ef` · 보호 33 · pair 16 · 핵심 자리 23 · 등록 변이 10 · 동치 0 · 작업 3(ΔV1 — 보호 +1 · 자리 +1 · C10 의 인용 · ΔV2 — 변이 +1 · C10 의 인용).

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 게이트는 `node node_modules/vitest/vitest.mjs run` · `node scripts/check-ui-thread.mjs` 만 쓴다. AT-01 의 저장은 메모리 질의 흉내이고 실제 SQLite 를 열지 않는다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · `node scripts/check-doc-inventory.mjs --check` · CI 는 GitHub Actions.
- 사람 실기: 없음.

## 20. ΔV1 — verify 1 RETURN_TO_PLAN 정정(설계 턴, 2026-12-22)

판정: verify 1 의 D1 · D2 · D3 을 모두 받아들이고, 같은 형태를 찾다가 나온 결함 하나(N1)를 더한다. D3 은 D-051 을 지키고 코드를 고친다 — 지금 동작을 계약에 적으면 실패가 사라지는 회귀가 굳는다. 생산 결함 셋(D1 · D3 · N1)은 r1 과 `prototype.patch` 에 똑같이 있고 r2 가 고친다.

| 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| D1 — Work 실패가 다른 메시지에 저장된다 | 채택(구현자) | D-063 · C23 | AT-01 `workErrorAfterRelist` 와 IT-01 K5 둘이 r1 에서 red, 시제품에서 green |
| D2 — IT-01 이 그 입력을 보지 않는다 | 채택(설계자) | IT-01 셋 · AT-01 `workErrorAfterRelist` · `workErrorAfterCompact` | C23 의 항 변이 셋이 모두 red |
| D3 — 답 없이 온 OpenCode idle 이 응답을 닫는다 | 결정 유지, 코드를 고친다(구현자) | D-064 · C10 · IT-03 셋 · 0362 원본 한 사례 | 실물 OpenCode 1.19.0 은 답을 만들기 전에 실패하면(인증 플러그인 예외) busy → idle → 세션 오류를 같은 ms 에 낸다. 저장된 실패: 기준 1 · r1 0 · 시제품 1 |
| N1 — 하네스가 넣은 입력이 답 없이 흐름과 함께 끝나면 사라진다(새로 찾음) | 채택(구현자) | D-065 · IT-02 둘 · AT-01 `ownInputThenClosed` · `ownInputThenFail` | 네 사례가 r1 에서 red, 시제품에서 green. 기준은 저장했다 |
| §8-B 에 빠진 차이 | 채택(설계자) | 골든 새 값 넷 · 골든 밖 표 · §8 결함 넷째 | 아래 대본 비교 |
| D4 — 구현자가 Gemini | 변경 없음 | — | 맡을 에이전트는 사용자가 정한다(verify 1 과 같다) |

### 같은 형태의 전수 조사

시드 고정 무작위 대본을 세 트리에 넣어 DB 행과 창 결과를 견줬다. OpenCode 대본의 뼈대는 실물 서버에서 잰 이벤트 차례다. 도구는 커밋하지 않는다 — 찾은 형태는 보호 시험의 새 사례 14 가 잠근다.

| 대본 | 기준과 다른 대본: r1 → 시제품 | 시제품에 남은 차이 |
|---|---|---|
| Claude 1200(시드 0~1199) | 215 → 201 | 17 묶음 — 모두 §8-B |
| Claude 800(시드 3000~3799) | 152 → 144 | 25 묶음 — 24 는 §8-B, 하나는 대본의 하위 결과에 부모 id 가 빠진 탓이다(실제 모양으로 넣으면 세 트리가 같다) |
| OpenCode 800 | 184 → 87 | 19 묶음 — 모두 §8-B |

- 시제품에 심은 고장 여섯이 모두 red 다: N1 의 두 줄을 하나씩 지움 · 실패 뒤로 옮김(IT-02 · AT-01), 구간 id 의 우선순위를 뒤집음(IT-01), 답 없는 idle 로 닫음(IT-03 · 0362 carrier), 넘기지 않은 실행의 idle 도 버림(IT-03).
- N1 이 바꾸는 줄에는 조건이 없어 항 변이가 0 이다. 핵심 자리를 두지 않고 위의 심은 고장으로 확인했다.
- 회귀: 전체 vitest 의 실패 415 가 r1 과 시제품에서 같다. r1 의 CI 는 green 이므로 이 컨테이너의 환경 실패다. 실물 OpenCode CLI 시험은 시제품에서 5/5 다.

### r2 로 넘기는 것

- 구현자 r2: 생산 3 파일만 고친다 — 참조는 [`prototype-dv1.patch`](prototype-dv1.patch), 규범은 D-063~D-065 와 AC 다. 보호 사본 여섯은 이 커밋이 원본과 같게 바꿨다.
- 끝내는 조건: 전체 게이트(`--label r2`) PASS · `npm run lint && npm run typecheck` 0 · 구현 보고(r2) → `impl/IMPL_DONE`.
- 이 커밋부터 r2 까지 PR CI 의 vitest 는 보호 사례 10(새 9 · 고친 1)으로 red 다(§7 주의사항). typecheck 는 통과한다.
- `prototype-dv1.patch` 를 그대로 붙이면 핵심 자리의 줄이 맞는다. 줄이 달라졌으면 구현 보고에 적는다 — 게이트는 자리의 항이 0 이 되어도 알리지 않으므로, 결과 표에서 C10 의 항 14 와 C23 의 항 3 을 확인한다.
- §10 의 좌표와 census 명령은 ΔV1 시제품의 것으로 바꿨다(V1 의 것은 `4393e566`). 표의 IT 사례 번호는 V1 의 순서이고, ΔV1 의 사례는 제목으로 부른다.

## 21. ΔV2 — verify 2 RETURN_TO_PLAN 정정(설계 턴, 2026-12-22)

판정: verify 2 의 막는 발견 D5 하나를 받아들인다. 생산 코드는 이미 맞아 바꾸지 않는다. 결정 하나(D-066) · IT-03 사례 하나 · 등록 변이 하나(M10)로 잠근다.

| 항목 | 판정 | 정정 | 근거(관측) |
|---|---|---|---|
| D5 — 판정 값을 내는 순간에 읽게 바꿔도 IT-03 이 통과한다 | 채택(설계자) | D-066 · AC8 · M10 · IT-03 "입력을 넘기는 동안 온 앞 실행의 늦은 idle 은 이 입력의 응답을 닫지 않는다" | M10 에서 앞 IT-03 은 11/11 green, 새 IT-03 은 12 가운데 새 사례만 red |

- 사용자에게 보이는 결과: 실물 어댑터 + `SessionRuntime` 하네스에 같은 입력을 넣었다. 지금 코드의 둘째 턴은 답과 사용량을 받고 끝나고, M10 의 둘째 턴은 `running` → `idle(end_turn)` 뿐이라 답 없이 정상으로 끝난다.
- 등록 변이로 잠그는 이유: 항 변이는 조건을 지우기만 해서 값을 읽는 때를 바꾸지 못한다. 이 줄의 항 변이 셋(`876-{if1,or2,or3}`)은 verify 2 에서 모두 red 였는데도 D5 가 남았다.

### 같은 형태의 조사 — 먼저 잡아 둔 값 ↔ 쓰는 순간의 값

0364 가 더한 생산 줄 1,398 에서 값을 잡는 때와 쓰는 때가 갈리는 자리를 찾아, 읽는 때를 바꾼 고장 17 을 하나씩 심었다. 시험이 잡은 것 3(`channel.ts:831` · `:270-273` · `session-runtime.ts:1245`), D5 1, 잡지 못한 것 13 이다. 13 에는 시험을 더하지 않는다.

| 잡지 못한 자리 | 시험을 더하지 않는 이유 |
|---|---|
| `channel.ts:859` — 멈춤이 정하는 끝 사유 | 넘기는 동안 멈추면 넘기던 요청이 끊기고 미룬 일은 버려진다(`:332-337` · `:574-577`). 끊기는 요청을 흉내 내 실행하니 갱신 0 · prompt 거부였다 |
| `channel.ts:868` — 백그라운드 목록을 뺀 나머지 | 미룬 일을 한 번에 차례대로 내므로 마지막 목록이 같다 |
| `channel.ts:892` · `:925` — 실패의 끝 신호 | 그 자리에서 이벤트 루프가 끝나 뒤에 읽는 신호가 없다 |
| `session-runtime.ts:1037` · `:1038` — 실행이 끝난 프레임 · 표지 | 세 어댑터가 `run()` 이 끝나기 전에 채널을 닫는다(`claude/adapter.ts:1311-1313` · `mock.ts:89-90` · `channel.ts:967-969`) |
| `session-runtime.ts:1088` · `:1090` — 강제로 내린 채널의 표지 · 프레임 | 그 사이 표지를 읽는 곳은 상태값을 `live` 로 되돌리는 줄(`:993`)뿐이고, `live` 인지는 런타임을 놓아줄 때만 본다(`supervisor.ts:271`). `frame.end()` 는 두 번 불러도 같다 |
| `session-runtime.ts:1195` — 내려간 채널의 판정 | 신호만 끊기고 채널이 남는 것은 턴마다 새로 띄우는 처리기(`oneshot` · 개발 모드 흉내)뿐이다. 프로덕션의 두 하네스는 장수명 채널이다(`runtime-entry.ts:57`) |
| `session-runtime.ts:911` · `turn-coordinator.ts:557` — 내릴 채널 · 멈춘 뒤의 실패 저장 | 0364 가 정한 규칙이 아니다. 기준도 같은 `live` 를 넘기고(@`5871cdf` `:984`), 멈춤을 보지 않고 저장한다(`:532`) |
| `turn-coordinator.ts:440` · `:632` — 실패 시각 | 밀리초만 달라진다. 메시지의 차례는 `idx` 가 정한다(`queries.ts:619-641`) |

- 13 은 각 모듈의 기존 시험에서도 green 이다(OpenCode 192 · 처리기 230 · 조정자 249 사례).
- 범위 밖 결함 하나를 찾았다 — §10 선언 경계의 마지막 (ΔV2) 항목이다. 같은 하네스에서 기준 트리와 지금 트리의 턴이 똑같이 `AbortError` 로 끝났다.

### r3 로 넘기는 것

- 구현자 r3: 생산 코드를 고치지 않는다. 보호 사본은 이 커밋이 원본과 같게 바꿨다.
- 끝내는 조건: 전체 게이트(`--label r3`) PASS · `npm run lint && npm run typecheck` 0 · 구현 보고(r3) → `impl/IMPL_DONE`.
- 이 커밋을 실은 PR 의 CI 는 green 이어야 한다 — 새 사례가 지금 코드에서 통과한다. red 이면 r3 가 원인을 먼저 가른다.
- §10 의 좌표와 census 명령은 그대로다.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 새 사본 없음 — S-12 사본만 원본과 같게).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 256 s · 사용자 PC 최대 540 s)이고 `gate.mjs 0364 --dry-run`이 형식 오류 없이 읽는다(시제품 트리 — 새 파일의 자리는 기준 트리에 없다).
- [x] 선언 경계는 측정한 것만 적었다. 갱신 이름 표는 컴파일러가 빠진 이름을 막는다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행(H5)을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.
- [x] ΔV1 — `ACTIVE 결정 ↔ AC` 충돌 0(D-063~D-065). 새 사례와 고친 사례가 r1 에서 red 10 · 시제품 게이트 PASS(250 s) · census 미분류 0 · 원본과 사본 33/33 같음. verify 1 의 `[검증자 기입]` 표는 고치지 않았다.
- [x] ΔV2 — `ACTIVE 결정 ↔ AC` 충돌 0(D-066). 새 사례는 M10 에서 red · 지금 코드에서 green · 게이트 PASS(295 s) · census 미분류 0 · 원본과 사본 33/33 같음. `[검증자 기입]` 표는 고치지 않았다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | - 보호 시험 원본 11개를 `gate.json` 사본 위치에 바이트 그대로 복사(기존 S-12 21개는 이미 일치 확인).<br>- `prototype.patch`(52 파일 — 생산 38 · `session-facts.test.ts` · `acp-received.test.ts` 삭제 · `ui-thread-rules.mjs` · `session-events-harness.testfixture.ts` · 문서 10)를 적용해 처리기 · 조정자 · 송신기 · 두 어댑터 · 흉내 어댑터 · wire 로그 · 현재 상태 문서를 끝 상태로 옮겼다.<br>- 비보호 시험 36파일(VP-09 5 · VP-10 8 · VP-11 23) + 표본 5파일(`turn-publisher`, `turn-failure.scenario`, `persistence-scenarios`, `publisher`, `concurrency-identity`) + 게이트 밖/타입 전용 파일(`native-history`, `wire-log`, `artifact-sdk-live`, `send.agent-profile`, `session-resources.claude-assembly`, `mcp-reconcile`, `session.load`, `statusLine.waitPhase`)을 `LiveChannel.run()` · `ProcessorEvent` · `SessionEvent` · K1~K6 계약으로 이전했다.<br>- `gate` · `lint` · `typecheck`(node/web/test) · `check-ui-thread` · `check-doc-inventory --check` 모두 통과. |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** (494s / 600s)<br>- 보호 시험 32/32 동일<br>- pair 16/16 통과(VP-01 10 · VP-02 8 · VP-03 19 · VP-04 50 · VP-05 225 · VP-06 19 · VP-07 30 · VP-08 32 · VP-09 179 · VP-10 159 · VP-11 272 · VP-12 43 · VP-13 6 · VP-14 6 · VP-15 374 · VP-16 `check-ui-thread: OK`)<br>- 변이 186개: red 186 · green 0 · SKIP 0 · 찾은 것 0<br>- 로컬 보충 확인: `npm run lint`(0 errors, 20 warnings — 무관 기존 파일) · `npm run typecheck`(node/web/test 0 errors) · `node scripts/check-doc-inventory.mjs --check`(9 items, 126 channels, prose/links ok) · `wire-log.test.ts`(10/10) · `native-history.test.ts`(20/20). `session.load.test.ts` 는 컨테이너 `--ignore-scripts` 로 `better-sqlite3` 네이티브 바인딩 미빌드 상태(타입 오류 0). |
| 설계 대비 차이 | 해당 없음(`prototype.patch` 를 그대로 적용했고 보호 시험·핵심 자리·`gate.json` 변경 0). |
| Product/UX 파생 검토 | - 기존 결함 셋(prod 디버그 로그 대화 본문 · 거둔 도구의 성공 정착 · Work 빈 실패 저장 누락)은 AT-01 · AT-03 과 §8-B 로 닫힘 확인.<br>- 새 실패 경로 및 상태 표 누락 없음. 조용한 갱신(D-049)과 버리는 응답(D-050)에서 대기 중인 `user_message` · `idle` 경계가 다음 프레임으로 이어짐을 VP-09 시험(`session-runtime.insertion.test.ts`, `session-runtime.test.ts`)에서 확인. |
| 발견 | - 비보호 시험 이전 중 기대값을 조정한 항목은 모두 plan §3-2~§3-4 · §8-B · D-048~D-058 의 결과다(응답 시작 `running` 선행 · 합성 `turn.aborted`/`telemetry` 미발행 · `oo.settled` 철회 정착 · `error.cause` 제거 · `prompt.accepted` `rowId` · `session.permission` · `session.info` `oo.patch` · `ChatActivitySnapshot.type` 제거).<br>- `session-runtime.insertion.test.ts` 의 프레임 밖 처리기 prompt 없는 삽입은 조용한 `user_message` 로 적체에 남아 다음 `listen()` 프레임 앞에 붙음(D-049).<br>- 컨테이너 환경 제약: `npm ci --ignore-scripts` 로 설치해 `better-sqlite3` 가 필요한 DB 시험(`session.load.test.ts`)과 전체 CI(`ci.yml`)는 push 후 GitHub Actions 에서 확인 필요. |

## [구현자 기입] 구현 보고 (r2)

| 필드 | 내용 |
|---|---|
| 구현 보고 | - ΔV1 참조 패치(`prototype-dv1.patch`)를 그대로 적용해 생산 3 파일을 수정했다.<br>- `app/src/agent/app/agent-host/persistence-sender.ts`: 구간 id 없는 `running` 재알림이 열린 `state.segment` 를 지우지 않도록 `channel.segment ?? state.segment` 로 보존(D-063 · D1). 파일 내 다른 `.segment =` 쓰기 없음 확인.<br>- `app/src/agent/adapters/opencode/v1/channel.ts`: `deliver` 전에 `const open = responseOpen` 을 잡아두고, `ending` 이 거짓일 때 열린 응답이 있는 상태의 `ended` 신호를 버린다(D-064 · D3).<br>- `app/src/agent/adapters/claude/adapter.ts`: `receivedInputs(events)` 를 뽑아 정상 닫힘(요약 앞)과 `catch`(실패 앞)에서 남은 하네스 입력을 `acpSignals.map(undefined, ...)` 로 `lifecycle.apply` 에 넘긴다(D-065 · N1).<br>- 보호 시험 사본 33/33 은 ΔV1 설계 커밋(`a0b8bef`)에서 이미 원본과 동일하게 반영되어 있어 수정하지 않았다. |
| 게이트 결과 | [`evidence/gate/r2.md`](evidence/gate/r2.md) — **PASS** (465s / 600s)<br>- 보호 시험 33/33 동일<br>- pair 16/16 통과(VP-01 12 · VP-02 11 · VP-03 19 · VP-04 50 · VP-05 225 · VP-06 19 · VP-07 30 · VP-08 35 · VP-09 179 · VP-10 159 · VP-11 272 · VP-12 49 · VP-13 6 · VP-14 6 · VP-15 374 · VP-16 `check-ui-thread: OK`)<br>- 변이 192개: red 192 · green 0 · SKIP 0 · 찾은 것 0<br>- C10 · C23 확인: `TM-channel.ts:876-{if1,or2,or3}`(term C10 3) + `870-{if1,if2}@verify1` · `888-if1@verify1`(회귀 3) 모두 red · `TM-persistence-sender.ts:344-{if1,nullish2,nullish3}`(term C23 3) 모두 red.<br>- 로컬 보충 확인: `npm run lint`(0 errors, 20 warnings — 무관 기존 파일) · `npm run typecheck`(node/web/test 0 errors) · `node scripts/check-doc-inventory.mjs --check`(9 items, 126 channels, prose/links ok).<br>- `git diff` 는 생산 3 파일뿐이고 테스트 파일 추가·수정 없음. 전체 CI(`ci.yml`)는 push 후 GitHub Actions 에서 확인 필요. |
| 설계 대비 차이 | 해당 없음(`prototype-dv1.patch` 를 그대로 적용했고 보호 시험·핵심 자리·`gate.json` 변경 0). |
| Product/UX 파생 검토 | - D-063: Work 응답 도중 백그라운드 목록이 바뀌어도 실패가 본문 메시지에 붙고 영수증에 구간 id 가 유지된다(AT-01 · IT-01 통과).<br>- D-064: OpenCode 가 답 없이 busy → idle → 세션 오류를 낼 때 idle 에서 닫히지 않고 오류가 그 입력에 붙어 저장·표시된다(IT-03 · 0362 carrier 통과).<br>- D-065: 답 없이 흐름이 닫히거나 끊겨도 남은 하네스 입력이 `user_message` 로 나가고 끊김에서는 실패보다 먼저 저장된다(IT-02 · AT-01 통과).<br>- 새 사용자 대면 문자열·상태표 누락 없음. |
| 발견 | - `plan.md §20` 은 결과 표에서 "C10 의 항 14 와 C23 의 항 3 을 확인"하라고 적었으나, 실제 `gate.json` 과 `r2.md` 의 총 변이 수는 `plan.md §19` 와 같은 192개(V1 186 + C10 신규 3 + C23 신규 3)다. C10 범위(`872-893`)에서 생성된 항 변이는 신규 3(`876-{if1,or2,or3}`) + 기존 회귀 3(`870-{if1,if2}@verify1` · `888-if1@verify1`) = 6개이며 모두 red 다(874 `if (ending)` 은 `870@verify1` 로 덮임).<br>- 컨테이너에 `app/node_modules` 가 없어 `npm ci --ignore-scripts` 로 설치 후 게이트·lint·typecheck 를 실행했다. |

## [구현자 기입] 구현 보고 (r3)

| 필드 | 내용 |
|---|---|
| 구현 보고 | - ΔV2 지시(plan §21)대로 **생산 코드 변경 없음**(0 파일).<br>- 보호 시험 사본 33/33(IT-03 `channel.acp-run.test.ts` ΔV2 추가 사례 포함)은 ΔV2 설계 커밋에서 이미 원본과 바이트 동일함을 확인했다.<br>- 테스트 파일 추가·수정 없음. |
| 게이트 결과 | [`evidence/gate/r3.md`](evidence/gate/r3.md) — **PASS** (487s / 600s)<br>- 보호 시험 33/33 동일<br>- pair 16/16 통과(VP-01 12 · VP-02 12 · VP-03 19 · VP-04 50 · VP-05 225 · VP-06 19 · VP-07 30 · VP-08 35 · VP-09 179 · VP-10 159 · VP-11 272 · VP-12 49 · VP-13 6 · VP-14 6 · VP-15 374 · VP-16 `check-ui-thread: OK`)<br>- 변이 193개: red 193 · green 0 · SKIP 0 · 찾은 것 0 (신규 등록 변이 `M10` red 확인, 2.2s)<br>- 로컬 보충 확인: `npm run lint`(0 errors, 20 warnings — 무관 기존 파일) · `npm run typecheck`(node/web/test 0 errors) · `node scripts/check-doc-inventory.mjs --check`(9 items, 126 channels, prose/links ok).<br>- 전체 CI(`ci.yml`)는 push 후 GitHub Actions 에서 확인 필요. |
| 설계 대비 차이 | 해당 없음(생산 코드·보호 시험·핵심 자리·`gate.json` 변경 0). |
| Product/UX 파생 검토 | - D-066(verify 2 D5): 입력을 넘기는 동안 온 앞 실행의 늦은 idle 은 받은 순간에 잡아 둔 `open` 값으로 판정하므로, 뒤따른 새 입력의 응답을 닫지 않음이 IT-03(12/12) 및 `M10` red 로 잠겼다.<br>- 새 사용자 대면 문자열·상태표 누락 없음. |
| 발견 | - 컨테이너에 `app/node_modules` 가 없어 `npm ci --ignore-scripts` 로 설치 후 게이트·lint·typecheck·doc-inventory 를 실행했다.<br>- `gate.mjs`·`eslint --fix` 실행 후에도 `app/` 트리는 변경 없이 깨끗하다(추가된 파일은 `evidence/gate/r3.{md,json}` 뿐). |

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | Work 응답 도중 백그라운드 목록이 바뀐 뒤 실패하면 오류가 본문 아닌 새 메시지에 저장된다(`persistence-sender.ts:343`) | verify 1 · AC6 · D-053 K5 | 고침(구현자) | 닫음 — verify 2 |
| D2 | IT-01 에 구간 id 없는 `running` 재알림 입력이 없다 | verify 1 · VP-08 | 고침(설계자) | 닫음 — verify 2 |
| D3 | 답 없이 온 OpenCode idle 을 코드는 턴의 끝으로 닫고 D-051 은 끝이 아니라고 한다 | verify 1 · AC8 · D-051 | 고침(설계자) | 닫음 — verify 2 |
| D4 | D-011 "Claude 구현"인데 구현자는 `gemini` | verify 1 · D-011 | 불필요 — 사용자가 정한다 | 닫음 |
| D5 | 답 없는 idle 의 판정 값을 내보내는 순간에 읽게 바꿔도 IT-03 이 통과한다 — 넘기는 동안 온 늦은 idle 사례가 없다(`channel.ts:872`) | verify 2 · AC8 · D-064 · D-052 | 고침(설계자) | 닫음 — verify 3 |
| D6 | 넘기는 동안 답을 낸 자동 실행이 끝나면 새 입력의 턴이 그 답으로 끝나고 새 답은 사라진다(`channel.ts:898-904`) — 기준과 같은 결함이나 §5 · §8-B 문장과 어긋난다 | verify 3 · §5 (ΔV2) · §8-B | 고침(설계자) | OPEN |

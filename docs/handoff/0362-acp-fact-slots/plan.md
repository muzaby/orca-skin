# Plan — 0362-acp-fact-slots

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 시리즈 결정·단계 표는 [시리즈 design](../0359-session-events-storage/design.md) §1이 갖고, 이 plan 은 그 4단계(옛 이름 제거)를 다섯으로 나눈 첫째다(D-022). 나머지 넷은 plan/DRAFT — [0363](../0363-acp-background-facts/plan.md) · [0364](../0364-processor-session-events/plan.md) · [0365](../0365-acp-only-adapter-output/plan.md) · [0366](../0366-acp-sdk-connect/plan.md). 분할 시리즈의 결정 원장 정본은 이 plan §3 이다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0362-acp-fact-slots` |
| 작성자 | Claude Code |
| 일자 | 2026-12-21 |
| 매핑 | H5 4단계 다섯 분할 중 1 — ACP 에 자리가 없던 어댑터 사실의 `_meta` 자리 + ACP 충분성 증명. 동작 보존(DB 행 · 화면 대화) · Claude 구현(D-011) |
| 상태 | READY |
| V mode | `Baseline V` — 사실 자리·실패 운반은 NEW, 0351 내용 대응·공유 표본·UT 는 CHANGED, 앞 ACP 경로·골든은 INHERITED(REGRESSION) |
| 기준 V | `none`(앞 계약 상속 — `0351:V1+ΔV1+ΔV2` · 0359·0360 골든, 모두 @`520ae9a`) |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| 기준 커밋 | `520ae9a`(0361 verify 1 PASS) — 옛 0362 브랜치가 갈라지기 전 |
| gate | `gate.json` · 보호 시험 `tests/` 6 + 앞 원본 S-12 2(실행) · 예산 600초(사용자 PC) · 이 PC 추정 ≈ 115 s(§19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 처리기·조정자·송신기가 쓰는 어댑터 사실 넷이 옛 이벤트(`NormalizedEvent`)에만 있다 — 분류된 실패(`error` — 분류 · 응답 입력 id · native id) · 세션 확정 패치(`session.updated`) · 거둔 도구 호출(`tool.call.retracted`) · 실행 안 됨의 오류 여부(`tool.call.completed.isError`). ACP 로는 거둠과 실행 안 됨이 같은 cancelled 이고, 실패는 `{ code, message }` 뿐이며, 세션 확정은 나가지 않는다(§8). 이 자리가 없으면 0364(처리기가 ACP 만으로 세션 이벤트를 만든다)와 0365(어댑터 출력 ACP 하나)를 할 수 없다.
- 완료 후 달라지는 것: 네 사실이 ACP `_meta`(`com.orcinus-orca/<이름>`, ADR-015 결정 6)에 실리고, 어댑터가 내는 옛 이벤트의 필드를 ACP 만으로 되읽을 수 있음을 IT-02 가 보인다. 소비자(처리기 · 조정자 · 송신기 · 창 · 데이터 호스트)는 그대로다(D-033).
- 성공 한 문장: 같은 하네스 입력에서 처리기 client 가 받은 ACP 만으로 옛 이벤트의 필드를 되읽을 수 있고, 저장 DB 호출열과 화면 대화는 기준 트리와 같다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 기본 요구 | "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 라이브 세션 2026-12-16 |
| 요청 | "362 핸드오프는 acp/sdk 완전 교체이다. 한 번에 구현하려는 바람에 7회에 걸쳐 plan gap이 계속해서 발생하고 있다. 520ae9a 커밋에서 다시 파생 브랜치를 생성하고, 해당 브랜치에서 362 핸드오프를 분할 생성하도록 하라." · "361까지 완려된 브랜치에서 파생하여 362를 다시 진행하자는 것이다" | 라이브 세션 2026-12-21 |
| 사용자 결정 | 다섯으로 나눈다 · 이번 턴은 첫 handoff 만 READY · 옛 0362 작업은 참조 구현으로만 | 라이브 세션 2026-12-21(AskUserQuestion 셋) |
| 추론 의도 | 옛 0362 정정 일곱의 원인은 한 handoff 가 여러 진입점을 함께 바꾼 데 있다(§4) — handoff 마다 진입점 하나만 바꾸고, 그 진입점이 깨는 앞 보호 시험은 그 설계 턴이 다시 쓴다(추론) | 옛 0362 plan §20~§27(브랜치 `claude/kind-ramanujan-03z3fq`) |
| 앞 결정 | SDK 앱·연결 API 는 H5 가 붙인다 | 0358 D-005 · ADR-026 결정 7 |

## 3. Decision Ledger

> 옛 0362(`5ec17a1`)의 D-001~D-021 을 번호 그대로 잇는다. `몫`은 그 결정을 실행하는 분할 handoff 다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 4단계를 한 handoff 로 한다 | 시리즈 규칙 | 사용자 2026-12-17 | SUPERSEDED | D-022 |
| D-002 | 두 번에 나눠 설계한다 — 앞 보호 시험 44 는 r1 구현 뒤 ΔV1 이 다시 쓴다 | 44 는 지금 없는 진입점 위에서만 쓸 수 있다 | 사용자 2026-12-17 | SUPERSEDED | D-022 · D-023 |
| D-003 | 어댑터 출력은 ACP 하나다 — `LiveTurn.eventBatches` · `ProviderMessageBatch` 를 지우고, 하네스 해석의 중간 표현은 어댑터 사설 타입 `HarnessEvent` 로 포트 밖에 나가지 않는다. ACP 는 어댑터 한 곳(`acp-content` · 하네스 `acp-signals` · 수명 기계)에서 만든다 | 재설계 §5 · 시리즈 T-01 · 하네스 해석(`claude/map.ts`)을 다시 쓰지 않는다 | 설계 턴 | ACTIVE — 0365 몫 | — |
| D-004 | 어댑터는 SDK `agent()` 앱, 처리기는 SDK `client()` 앱으로 채널마다 같은 프로세스 안에서 `connect` 한다 — `AcpAgentPort` · `AcpClientPort` 를 지운다. 연결은 받은 메시지를 받은 차례로 배달하고, 처리기는 세션의 `session/update` 를 받은 차례로 적용한다 | 0358 D-005 · ADR-026 결정 7 · SDK `bindings.d.ts` `onNotification` | 사용자 2026-12-15 · 설계 턴 | ACTIVE — 0366 몫 | — |
| D-005 | ACP 에 자리가 없던 처리기 입력을 `_meta` 에 싣는다(ADR-019 확장 규칙) — 세션 확정 패치는 `session_info_update` 의 `_meta["com.orcinus-orca/session"]`. 분류가 없거나 모양이 다르면 처리기는 끝 사유 error 의 메시지로 `stream_error`(retryable false)를 쓴다 | 이 사실들은 옛 이벤트에만 있다 · ACP 오류는 `{ code, message }` 뿐(`claude/acp-signals.ts:49` · `opencode/v1/acp-signals.ts:39`) | 설계 턴 | ACTIVE — 세션 자리 0362 · 처리기 기본값 0364 | 오류 자리 → D-026 · 경로 → D-021 |
| D-006 | 처리기·조정자·송신기는 세션 이벤트로 일한다 — 받은 ACP 와 처리기 사실로 저장·창 세션 이벤트를 바로 만든다. 짝 장치(`acpSourceOf` · `takeAcp` · `acp-received.ts`)를 지우고 묶음 키는 송신기가 세션 이벤트에 매긴다. 저장 `turn.*` · 창 `oo:chat:event` 계약은 그대로다 | 시리즈 T-03 이유절 · ADR-027 · ADR-028 | 시리즈 design | ACTIVE — 0364 몫 | — |
| D-007 | 백그라운드 — 창 `oo:chat:backgroundEvent` 와 기록 `provider.event` 의 페이로드를 세션 이벤트로 바꾼다(task · call · control → `session.task`, snapshot · connection → `session.state`). 하네스 원본 메시지는 확장 알림 `_com.orcinus-orca/provider_message` 로 처리기가 받아 저장 기록으로만 보낸다. DB 행은 같다 | ADR-015 표 · 시리즈 T-06 | 시리즈 design | ACTIVE — 0363 몫 | — |
| D-008 | 동작 보존 — 같은 하네스 입력에서 저장 DB 호출열(0359 골든)과 화면 대화(0360 골든)가 기준 트리와 같다 | 4단계 "보존" | 시리즈 design §1 | ACTIVE — 모든 분할 | — |
| D-009 | 옛 이름과 퇴역 대응표를 지운다 — `NormalizedEvent` · `BackgroundEvent` · `ProviderMessageEvent` · `RetiredEventSuccessors` 와 그 타입만 쓰던 계약·표본 | `ipc.ts` 퇴역 대응표 주석 | ADR-015 | ACTIVE — 0363(백그라운드 둘) · 0365(나머지) | — |
| D-010 | 문서 — ADR-030 새로 · ADR-015 · ADR-026 · ADR-027 상태와 링크 · `docs/arch/backend/provider-runtime.md` · `IPC_CONTRACT.md` 백그라운드 채널 행 · `app/src/AGENTS.md` 네이밍 문장 | 현재 상태 문서 | 설계 턴 | ACTIVE — 차례는 D-035 | — |
| D-011 | Claude 가 구현한다 | 동작 보존 리팩토링(비기능) | 루트 `AGENTS.md` 구현 주체 분담 | ACTIVE — 모든 분할 | — |
| D-012 | 송신기의 메시지 묶음 키는 짝 없이 ACP id·상태 전이로 정한다(K1~K6 — 0364 plan) | SDK 연결은 메시지를 복제해 객체 동일성 짝이 깨진다 | 옛 r1 PLAN_GAP · 설계 턴 | ACTIVE — 0364 몫 | — |
| D-013 | 하네스가 거둔 도구 호출은 cancelled `tool_call_update` 의 `_meta["com.orcinus-orca/retracted"] = true` 로 실행 안 됨과 가른다 — `true` 만 거둠이다 | 조정자가 열린 실행을 retracted 로 정착한다(`turn-coordinator.ts` retracted 처리) · 기준 대응은 그냥 cancelled(`acp-content.ts:474`) | 옛 r1 PLAN_GAP · 설계 턴 | ACTIVE — 0362 | — |
| D-014 | 하네스 자체 입력의 글은 ACP 표준 `user_message.content` 에 싣는다 | 조정자가 그 글로 사용자 메시지를 커밋한다 | 옛 r1 PLAN_GAP · 설계 턴 | ACTIVE — 기준 트리가 충족(`acp-lifecycle.ts:133-134`) | — |
| D-015 | 처리기·조정자가 받던 사실은 모두 ACP(표준 필드 · `_meta` · 확장)로 포트를 건넌다 | D-003 · 기본 요구 "acp 운영이 파편화되지 않는것" | 옛 r1 PLAN_GAP · 설계 턴 | ACTIVE — 0362~0365 | 배치 다리 부분 → D-024 |
| D-016 | 세션 이벤트는 처리기가 만든다 — 조정자는 그 위에서 정착·턴 규칙을, 송신기는 묶음 키를 매겨 저장·창으로. 옛 이벤트는 처리기 밖으로 나가지 않는다 | D-006 의 자리 | 옛 r1.1 PLAN_GAP · 설계 턴 | ACTIVE — 0364 몫 | — |
| D-017 | 라운드 1 차례(송신기 → 조정자 → 처리기) | 옛 r1.2 PLAN_GAP | 설계 턴 | SUPERSEDED | D-018 |
| D-018 | 규범은 끝 상태 계약과 턴마다 지킬 조건(골든 green · 생산 typecheck 0 · lint 0 · 보호 사본 같음)뿐이다. 턴 자르기 · 임시 포트 · 내부 배선은 구현자가 고르고 설계 대비 차이로 적는다. PLAN_GAP 은 끝 상태 계약·턴 조건을 지킬 수 없을 때만 | 옛 PLAN_GAP 네 번의 원인(차례·배선을 규범으로 적음) | 사용자 2026-12-17 | ACTIVE — 모든 분할 | D-017 대체 |
| D-019 | 백그라운드 사실은 세션 이벤트의 `oo.backgroundFact` 에 산다 — task · call · control 은 `session.task`, snapshot · connection 은 `session.state`. 사실 타입 `BackgroundFact` 는 기록 행 모양 그대로, 포트는 확장 갱신 `_com.orcinus-orca/background_fact` | ADR-027 결정 1 · D-007 의 자리 | 옛 r1.3.3 PLAN_GAP · 설계 턴 | ACTIVE — 0363 몫 | — |
| D-020 | S-12 목록의 기준은 그 handoff 끝 상태에서 옛 어휘(식별자 · 이벤트 종류 문자열 · 지운 진입점 모양)에 기대어 깨지는 보호 시험이다. 목록 밖에서 늦게 드러나면 구현자가 근거와 함께 적고 계속하며 설계자가 목록에 더한다 | 식별자만 센 목록이 7 을 놓침(옛 r1.6) | 옛 r1.6 PLAN_GAP · 설계 턴 | ACTIVE — 모든 분할 | — |
| D-021 | `acp-oo-meta.ts` 의 자리는 `app/src/agent/adapters/common/acp-oo-meta.ts` 다 | `check-ui-thread` (m) — 값으로 닿는 호스트는 에이전트 호스트뿐 | 옛 r1.7.1 설계 질문 · 설계 턴 | ACTIVE — 0362 | D-005 경로 부분 대체 |
| D-022 | 4단계를 다섯 handoff 로 나눈다 — 0362 `_meta` 사실 자리·ACP 충분성 → 0363 백그라운드 사실·원본 기록 → 0364 처리기·조정자·송신기 세션 이벤트화(짝 장치 삭제) → 0365 어댑터 출력 ACP 하나(`eventBatches` · `NormalizedEvent` 삭제) → 0366 SDK `agent()`/`client()` 연결·ADR-030 | 한 번에 하려다 PLAN_GAP 일곱 번 | 사용자 2026-12-21 | ACTIVE | D-001 · D-002 대체 |
| D-023 | 이번 턴은 0362 만 READY 다. 0363~0366 은 plan/DRAFT(범위 · 이어받는 결정 · 끝 상태 계약 · 진입점 · 영향 보호 시험 후보 · 선행)이고 앞 handoff verify PASS 뒤 실제 트리에서 READY 로 올린다. 그 handoff 가 깨는 앞 보호 시험은 그 설계 턴이 다시 쓴다 | 뒤 handoff 의 시험은 아직 없는 진입점을 가정하게 된다(옛 D-002 의 실패) | 사용자 2026-12-21 | ACTIVE | D-002 대체 |
| D-024 | 옛 0362 브랜치(`claude/kind-ramanujan-03z3fq` @ `5ec17a1`)는 참조 구현이다 — 규범이 아니다. 임시 다리(`acpOwners` · `OO_ACP_FLUSH`)는 가져오지 않는다 | 규범은 새 plan 의 계약이다 | 사용자 2026-12-21 | ACTIVE | D-015 다리 부분 대체 |
| D-025 | ACP 충분성 — 어댑터가 내는 옛 이벤트의 필드는 모두 ACP(표준 필드 · `_meta` · 확장 갱신)에서 되읽히거나, 수명 기계 갱신 · 퇴역 · 제외(근거) 중 한 곳에 있다. 읽기 규칙의 정본은 IT-02 표다(§10-A). 0365 의 선행 조건이다 | D-015 를 시험으로 잠근다 | 설계 턴 | ACTIVE — 0362 | — |
| D-026 | 분류된 실패(`ClassifiedError` — `cause` 빼고, `provider` 는 있을 때만)와 소유(`responseInputIds` · `nativeMessageId` — 있을 때만)는 그 구간을 닫는 idle `state_update` 의 `_meta` error · failure 에 실린다. 끝 사유는 그대로다(error · max_turn_requests · max_tokens …) | 최대 턴·출력 초과는 끝 사유가 error 가 아닌데 분류가 있다(IT-03 · IT-04 둘째 사례) · ACP notice 는 client 가 무시해도 된다(SDK v2) | 설계 턴 | ACTIVE — 0362 | D-005 오류 자리 대체 |
| D-027 | 실패가 구간보다 많으면(한 구간에 둘 이상 · idle 중 실패) 남은 실패마다 끝 사유 · error · 구간 id 없는 idle 을 받은 차례대로 다시 알린다 | 화면·저장은 끝 사유 있는 idle 만 턴 끝으로 세고(`chatStore.ts:628-631` · `writer.ts:365`), 처리기는 non-idle→idle 만 구간 끝으로 센다(`acp-session-state.ts:165`) | 설계 턴 | ACTIVE — 0362 | — |
| D-028 | 묶기 전 실패는 다른 갱신처럼 묶을 때까지 모아 그 세션 id 로 같은 차례에 보낸다. `close()` 의 끝(cancelled) idle 도 쌓인 실패를 싣는다. 끝내 묶지 못한 실패(세션 id 없는 오류)의 운반은 0364 가 처리기 사실로 정한다 | 수명 기계는 세션 없이 보낼 수 없다 · D-006 | 설계 턴 | ACTIVE — 0362 · 묶지 못한 실패 0364 | — |
| D-029 | 세션 확정 패치는 두 어댑터 모두 `session_info_update` 의 `_meta` session 에 싣는다 — OpenCode 세션 확정도 ACP 를 지난다 | 기준 트리는 OpenCode 세션 확정을 옛 묶음으로만 낸다(`channel.ts:423-429`) | 설계 턴 | ACTIVE — 0362 | — |
| D-030 | 실행 안 됨(cancelled) `tool_call_update` 는 하네스의 오류 여부를 `_meta` isError 에 싣는다 — failed · completed 는 상태가 이미 말한다 | 기준 대응은 실행 안 됨을 cancelled 로만 내 `isError` 를 잃는다(`acp-content.ts:446-464`) | 설계 턴 | ACTIVE — 0362 | — |
| D-031 | Claude 하네스가 던진 실패는 보낸 입력 id 를 먼저 단 뒤 실패 신호를 끝(ended)보다 먼저 준다 — 다른 갱신의 차례는 그대로다 | 기준 트리는 끝을 먼저 주고 입력 id 를 나중에 단다(`adapter.ts:1274-1284`) | 설계 턴 | ACTIVE — 0362 | — |
| D-032 | OpenCode 는 세션 오류의 소유 증명을 ACP 대응보다 먼저 채운다. 세션 확정과 스트림 실패도 ACP 를 지나고, 취소로 끝난 실행은 실패를 싣지 않는다 | 기준 트리는 대응 뒤에 증명을 채운다(`channel.ts:795-826`) | 설계 턴 | ACTIVE — 0362 | — |
| D-033 | 0362 는 소비자를 바꾸지 않는다. 과도기 중복을 받아들인다 — 송신기가 내는 세션 이벤트에 처리기가 아직 읽지 않는 `session.info`(ACP `session_info_update`) 하나가 더 생기고, 실행 안 됨의 오류 여부가 `oo.isError` 와 `_meta` isError 둘에 산다. 0364 가 소비자를 옮기며 닫는다 | 소비자 전환은 0364 의 진입점이다(D-022) · DB 호출열·화면 대화는 그대로(VP-07 · VP-10) | 설계 턴 | ACTIVE — 0362 · 닫기 0364 | — |
| D-034 | 공유 표본(`contract-turn-events` · `contract-persistence`)에는 생산자 시험이 요구하는 새 사실만 더한다. 소비자 시험·표본 파일(데이터 호스트 · 창 · 기록 파트)은 기준 트리 그대로다(VP-10 이 `git diff --quiet` 로 본다) | 표본은 생산·소비 양쪽 계약이다(`app/src/AGENTS.md` 시험 경계) | 설계 턴 | ACTIVE — 0362 | — |
| D-035 | 현재 상태 문서(`docs/arch/` · `IPC_CONTRACT.md` · `app/src/AGENTS.md`)는 그 상태를 바꾸는 handoff 가 같은 구현에서 고친다. ADR-030 과 ADR-015·026·027 상태 갱신은 0366 이다 | `docs/AGENTS.md` 작성 규칙 4(arch 는 현재 상태만) · 분할 사이에 문서가 낡지 않게 | 설계 턴 | ACTIVE — 모든 분할 | D-010 보탬 |
| D-036 | 분할 경계 — 0364 끝에 어댑터 밖 코드는 옛 이벤트 값을 읽지도 만들지도 않는다. 처리기는 ACP 만 읽고(`eventBatches` 를 읽는 곳은 어댑터와 그 공용 `node/adapters/common/recovery.ts` 뿐), 개발 모드 흉내 어댑터도 ACP 를 낸다. 남은 `NormalizedEvent` 타입 이름 참조와 어댑터 옛 출력은 0365 가 지운다 | 0365 가 어댑터 쪽만 바꾸게 한다(D-022) · 흉내 어댑터는 `eventBatches` 만 낸다(`mock.ts:59-62`) · `routeNativeSession` 은 어댑터만 부른다(`claude/adapter.ts:66` · `opencode/v1/adapter.ts:16`) | 설계 턴 | ACTIVE — 0364 · 0365 | — |

### 갱신 메모

- 이번 턴 새 결정: D-022~D-024(사용자) · D-025~D-036(설계 턴).
- 변경: D-001 · D-002 → D-022 · D-023(사용자 2026-12-21) · D-005 오류 자리 → D-026 · D-015 배치 다리 → D-024.
- 이번 턴에 언급되지 않았지만 유지: D-003 · D-004 · D-006~D-014 · D-016 · D-018~D-021 — `몫`을 적어 둔다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-008 ↔ AC8, D-033 · D-034 ↔ AC9(소비자 그대로), D-025 ↔ AC2, D-026~D-028 ↔ AC3, D-029~D-032 ↔ AC4 · AC5, D-013 · D-030 ↔ AC2 · AC6. 분할 운영(D-022~D-024 · D-036)과 뒤 handoff 몫은 이 plan 의 AC 가 없다.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 원인을 겨냥하는가 | 타당 — 옛 정정 일곱 중 둘은 ACP 에 자리가 없는 사실(ΔV1 · ΔV5), 셋은 한 턴에 여러 진입점을 바꾸는 차례(ΔV2~ΔV4), 하나는 `_meta` 모듈 자리(ΔV7), 하나는 S-12 목록 누락(ΔV6)이었다 | 옛 0362 plan §20~§27 판정 문장 |
| 이미 기존 코드가 충족하는가 | 일부 — 하네스 자체 입력의 글(D-014)은 기준 트리가 이미 싣는다 | `acp-lifecycle.ts:133-134`(@`520ae9a`) |
| 더 작은 해법이 있는가 | 생산 쪽 자리만 더하고 소비자는 0364 가 한 번에 옮긴다(D-033) — 소비자를 지금 옮기면 옛 0362 처럼 여러 진입점이 함께 움직인다 | D-022 |
| 선행 자료를 코드와 대조했는가 | 정정 — 옛 D-005 는 분류를 끝 사유 error 인 idle 에만 실었다. 최대 턴·출력 초과는 끝 사유가 error 가 아니어도 분류가 있어 D-026(끝 사유 그대로)으로 고친다 | IT-03 둘째 · IT-04 둘째 사례(시제품 green) |
| ACTIVE 결정과 충돌하는가 | 없음 — 옛 D-001 · D-002 는 사용자가 바꿨다(D-022 · D-023) | 라이브 세션 2026-12-21 |

- 사용자에게 올릴 결정: 없음 — 분할·범위·옛 코드 처리는 이번 턴 질의로 닫혔다.
- 코드 조사로 닫은 사실: 끝 사유 없는 idle 을 턴·구간 끝으로 세는 소비자 0(§8 전수 조사, idle 판정 8줄) — D-027 이 그 위에 선다.

## 5. 동작 / 사용자 흐름

비UI 작업이다. 관측자는 처리기 client(ACP 알림을 받는 쪽)와, 그 뒤의 저장 DB 호출열·화면 대화다.

```text
하네스 실패 / 세션 확정 / 도구 거둠 / 실행 안 됨
  → 어댑터: 옛 이벤트(그대로) + 내용 대응·수명 기계가 ACP 를 낸다
  → 처리기 client: ACP `_meta` 에 사실이 실린 갱신을 받는다(지금은 읽지 않음 — 0364)
  → 저장 DB 호출열 · 화면 대화: 기준 트리와 같다
  ↘ 취소로 끝난 실행: 끝 사유 cancelled, 어떤 idle 도 실패를 싣지 않는다
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작(ACP) | 처리기 client 에 보이는 결과 |
|---|---|---|
| running 중 분류된 실패 → 끝 | 실패를 줄에 넣고 닫는 idle 이 싣는다 | idle(끝 사유 그대로) `_meta` error(+failure) |
| running 중 실패 둘 → 끝 | 닫는 idle 이 첫째, 다시 알린 idle 이 둘째 | idle(끝 사유) + idle(끝 사유 · error · 구간 id 없음) |
| idle 중 분류된 실패 | 곧바로 idle 을 다시 알린다, 구간을 열지 않는다 | idle(끝 사유 없음) `_meta` error |
| 묶기 전 실패 | 다른 갱신처럼 모은다 | 묶을 때 그 세션 id 로 같은 차례에 |
| 실패 뒤 `close()` | 끝(cancelled) idle 이 싣는다 | idle(cancelled) `_meta` error |
| 세션 확정 | `session_info_update` | `_meta` session = 패치 |
| 도구 거둠 | cancelled `tool_call_update` | `_meta` retracted = true |
| 실행 안 됨 | cancelled `tool_call_update` | `_meta` isError = 하네스 값(true · false) |

### 파생 UX / 엣지케이스

- loading / empty / error: 화면 변화 없음 — 오류 표시는 지금처럼 옛 이벤트로 만든다(D-033).
- cancel / retry / close / restart: 취소로 끝난 실행은 실패를 싣지 않는다(IT-04 여덟째). 닫으면 쌓인 실패를 끝 idle 이 싣는다(ST-01 다섯째).
- concurrency / multi-session: 하위 세션 도구의 거둠은 그 하위 세션으로 간다(0351 recorded S-12 · IT-02).
- keyboard / a11y / theme · 외부환경: 해당 없음.

## 6. 범위 / 비범위

- **범위**: `acp-oo-meta.ts`(새) · 내용 대응(`acp-content.ts`) · 수명 기계(`acp-lifecycle.ts` · `acp-port.ts`) · 두 어댑터의 실패·세션 확정 배선 · 비보호 UT·공유 표본 갱신 · 0351 보호 원본 S-12 넷 · `provider-runtime.md` §21 한 항목(D-035).
- **비범위**: 소비자 전환 · 짝 장치 · 묶음 키(0364) · 백그라운드(0363) · `eventBatches` · `NormalizedEvent` · 흉내 어댑터(0365) · SDK 연결 · ADR-030(0366).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| `_meta` 키 이름 다섯 | **예 — 공개 계약 이름** | 지금 고정(D-005 · D-013 · D-026 · D-030, IT-01) |
| 묶지 못한 실패의 운반 | 아니오 — 처리기 사실이라 처리기 전환 때 정한다 | 0364(D-028) |
| `SessionPatch` 가 `NormalizedEvent` 에서 파생됨 | 아니오 — 타입만 옮긴다 | 0365(옛 이름 삭제 때 독립 타입으로) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| AR-01 | IT-01 / AC1 | Given 갱신 · 분류 · 소유 · 패치 When `_meta` 쓰기 → 읽기 Then 키 다섯은 `com.orcinus-orca/` error · failure · session · retracted · isError 이고, 분류는 `cause` 없이(provider 는 문자열일 때만) · 있던 `_meta` 보존 · 소유는 비지 않은 id 만 · 패치는 객체만 · 거둠은 `true` 만 · 오류 여부는 불리언만 읽힌다 | `tests/acp-oo-meta.contract.test.ts` → `app/src/agent/adapters/common/acp-oo-meta.contract.test.ts` | 수명 기계 · 내용 대응 → `acp-oo-meta.ts` |
| AR-02 | IT-02 / AC2 | Given 어댑터가 내는 옛 이벤트 종류 29 의 전 필드 표본 When 내용 대응에 넣는다 Then 그 필드를 ACP 갱신만으로 되읽거나, 수명 기계 · 퇴역 · 제외(근거) 중 한 곳에 놓여 있다. 어댑터 소스가 언급하는 종류는 모두 놓여 있다(≥ 18) | `tests/acp-fact-slots.test.ts` → `app/src/agent/adapters/common/acp-fact-slots.test.ts` | 옛 이벤트 → `createAcpContent().map` → ACP |
| SD-01 | ST-01 / AC3 | Given 수명 기계 When 실패 신호 · 끝 · 묶기 · 닫기 Then §5 상태표 여섯 행대로 실패가 idle 하나에 하나씩 받은 차례로 실리고, 실패 없는 끝 · 다음 구간은 싣지 않는다 | `tests/acp-lifecycle.failure.test.ts` → `app/src/agent/adapters/common/acp-lifecycle.failure.test.ts` | `lifecycle.apply` → `send` → client |
| AR-03 | IT-03 / AC4 | Given Claude SDK 흉내 When 실행 오류 결과 · 최대 턴 · 이어 하던 세션에서 던짐 · 턴 뒤 던짐 Then 분류와 소유가 §5 대로 idle 에 실리고(던짐은 보낸 입력 id 포함), 세션 확정은 `session_info_update` 로 간다. 옛 이벤트와 ACP 의 사실이 같다 | `tests/claude-acp-fact-carrier.test.ts` → `app/src/agent/adapters/claude/acp-fact-carrier.test.ts` + 공용 `tests/acp-fact-carrier.testfixture.ts` | `ClaudeAdapter.sendMessage` → 수명 기계 → `req.acpClient` |
| AR-03 | IT-04 / AC5 | Given OpenCode 서버 흉내 When 인증 오류 응답 · 출력 초과 · 세션 오류(새 세션 소유 증명 · 실패 응답 조회) · 구간 닫힌 뒤 오류 · 흐름 끊김 · 취소 Then 앞 일곱은 분류·소유가 idle 에 실리고 세션 확정은 `session_info_update` 로, 취소는 끝 사유 cancelled 이고 어떤 idle 도 분류를 싣지 않는다 | `tests/opencode-acp-fact-carrier.test.ts` → `app/src/agent/adapters/opencode/v1/acp-fact-carrier.test.ts` | `openCodeChannel` → 수명 기계 → `req.acpClient` |
| AR-04 | VP-05 / AC6 | Given 0351 기록 입력 When 내용 대응 Then 내용 갱신은 그대로이고 새로 생긴 것은 거둠 · 실행 안 됨 `_meta` 와 `session_info_update` 뿐이다 | 0351 원본 S-12(§19-S) | 같은 내용 대응 |
| AR-06 | VP-06 / AC7 | 앞 ACP 경로 보호 사본 32 가 그대로 green 이다 | 0347~0358 원본(`gate.json` VP-06) | 포트 · 수명 기계 · 처리기 |
| R-01 | VP-07 / AC8 | Given 0359 · 0360 골든 입력 When 조립 전체를 돈다 Then 저장 DB 호출열 · 화면 대화가 기준 트리와 같다 | 0359 · 0360 원본(`gate.json` VP-07) | 하네스 흉내 → 처리기 → 송신기 → 수신기 · 화면 store |
| AR-05 | VP-10 / AC9 | Given 소비자 시험·표본 파일이 기준 트리 그대로 When 생산자 시험(송신기 · 정착 계약 · 백그라운드 · 계획 모드)과 비-DB 소비자 시험을 돈다 Then 모두 green 이다 | 기존 시험(비보호) — `gate.json` VP-10 명령 | 송신기 → 공유 표본 ← 소비자 |

### AC 검증 주의사항

- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 사본 위치에 복사 → 기준 생산 코드(@`520ae9a`)에서 실행 → IT-01 모듈 없음 · IT-02 3/18 · ST-01 6/6 · IT-03 4/4 · IT-04 7/8(취소 사례는 기준 동작을 지키는 사례라 기준 트리도 green) · 0351 recorded S-12 3/11 → 새 사본 삭제.
- 0351 S-12 사본 넷은 원본과 같은 내용으로 설계 커밋에 들어간다(훅: 원본과 사본이 함께 바뀌면 같아야 한다). recorded 사본은 구현 전까지 red 이고(3/11) 다음 차례는 같은 브랜치의 0362 구현이다. channel.acp-content · CLI 둘은 없는 종류를 거르는 줄만 더해 기준 트리에서도 같게 돈다.
- 사람 실기 항목: 없음. CLI 통합 둘(0351 S-12)은 하네스 실행 파일이 있는 환경(CI · 사용자 PC)에서 돈다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 handoff 의 V 는 처음이다. 앞 handoff 의 노드를 바꾸는 곳(0351 내용 대응 · 공유 표본 · UT)은 CHANGED 로 적고 기준선을 단다.
- 기준 V 상속 근거: `0351:V1+ΔV1+ΔV2@520ae9a`(내용 대응) · 0359 · 0360 골든 @`520ae9a`.
- `SUPERSEDED`로 분해한 pair: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | 저장 DB 호출열 · 화면 대화 보존(D-008) | INHERITED | 0359 · 0360 R @`520ae9a` |
| SD-01 | SD | 실패 운반 수명(§5 · §10 C4) | NEW | — |
| AR-01 | AR | `_meta` 사실 자리 다섯(§10 C1) | NEW | — |
| AR-02 | AR | ACP 충분성(§10-A) | NEW | — |
| AR-03 | AR | 두 어댑터 실패·세션 확정 배선(§10 C5~C8) | NEW | — |
| AR-04 | AR | 0351 내용 대응 계약 + 새 `_meta` | CHANGED | `0351:V1+ΔV1+ΔV2@520ae9a` |
| AR-05 | AR | 공유 표본 생산·소비 계약(D-034) | CHANGED | `src/shared/contract-turn-events.testfixture.ts` · `src/node/shared/contract-persistence.testfixture.ts` @`520ae9a` |
| AR-06 | AR | 앞 ACP 경로(포트 · 수명 기계 · 처리기) | INHERITED | 0347~0358 @`520ae9a` |
| MD-01 | MD | 내용 대응 규칙(§10 C2 · C3) | CHANGED | `acp-content.test.ts` @`520ae9a` |
| MD-02 | MD | 수명 기계 · OpenCode 포트 규칙(§10 C4) | CHANGED | `acp-lifecycle.test.ts` · `channel.acp-port.test.ts` @`520ae9a` |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | AR-01 ↔ IT-01 | REQUIRED | 쓰기 → `_meta` → 읽기 | `tests/acp-oo-meta.contract.test.ts` | C1 · M1 · M2 | T1 |
| VP-02 | AR-02 ↔ IT-02 | REQUIRED | 옛 이벤트 → `map` → ACP → 읽기 규칙 | `tests/acp-fact-slots.test.ts` | C2 · C3 · M3 · M4 | T1 |
| VP-05 | AR-04 ↔ IT | REQUIRED | 0351 기록 → `map` → ACP | 0351 원본 S-12 둘 | C2 | T1 |
| VP-08 | MD-01 ↔ UT | REQUIRED | `map` 규칙 칸 | 구현자 — `acp-content.test.ts`(§10 입력 칸) | C2 · C3 | T1 |
| VP-10 | AR-05 ↔ IT | REQUIRED | 송신기 → 공유 표본 ← 소비자 | 기존 시험(비보호) — 소비자 파일 고정 | — | T1 |
| VP-03 | SD-01 ↔ ST-01 | REQUIRED | `apply(failed · ended · bind · close)` → `send` | `tests/acp-lifecycle.failure.test.ts` | C4 · M5~M7 | T2 |
| VP-04 | AR-03 ↔ IT-03 · IT-04 | REQUIRED | 하네스 흉내 → 어댑터 → 수명 기계 → client | `tests/claude-acp-fact-carrier.test.ts` · `tests/opencode-acp-fact-carrier.test.ts` · `tests/acp-fact-carrier.testfixture.ts` | C5~C8 · M8~M10 | T2 |
| VP-09 | MD-02 ↔ UT | REQUIRED | 수명 기계 · OpenCode 포트 규칙 칸 | 구현자 — `acp-lifecycle.test.ts` · `channel.acp-port.test.ts` | C4 · C6 · C8 | T2 |
| VP-06 | AR-06 ↔ IT | REGRESSION | 포트 · 수명 기계 · 처리기 | 0347~0358 원본 사본 32 | — | T2 |
| VP-07 | R-01 ↔ AT | REGRESSION | 하네스 → 처리기 → 송신기 → 수신기 · 화면 | 0359 · 0360 골든 5 | — | T2 |

`NOT_REQUIRED` 없음. pair 의 시험·핵심 자리·작업은 `gate.json` 과 같다(§19).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 기준 내용 대응은 `error` 를 ACP 로 내지 않는다 — 열린 도구 실행만 비운다 | `acp-content.ts:540-543`(@`520ae9a`) |
| 기준 내용 대응은 `session.updated` 를 버린다(default) | `acp-content.ts:575-576` |
| 기준 내용 대응은 거둠을 그냥 cancelled 로 낸다 — 실행 안 됨과 같다 | `acp-content.ts:471-474` |
| 실행 안 됨의 상태는 cancelled 이고 `isError` 를 싣지 않는다 | `acp-content.ts:446-464` |
| ACP 끝 오류는 `{ code, message }` 뿐이다 | `claude/acp-signals.ts:49` · `opencode/v1/acp-signals.ts:39` |
| 수명 기계의 끝은 idle 하나를 보내고 구간 id 를 닫는다 | `acp-lifecycle.ts:103-113` |
| Claude 던짐 경로는 끝을 먼저 주고 입력 id 를 나중에 단다 | `claude/adapter.ts:1274-1284` |
| OpenCode 세션 확정은 옛 묶음으로만 나간다 | `opencode/v1/channel.ts:423-429` |
| OpenCode 는 ACP 대응 뒤에 세션 오류 소유 증명을 채운다 | `opencode/v1/channel.ts:795-826` |
| ACP notice 는 실패 운반으로 못 쓴다 — 세션 이력이 아니고 client 가 무시해도 된다 | SDK v2 `dist/v2/schema/types.gen.d.ts:4276-4278` "Clients MAY ignore notices" |
| 송신기는 짝 없는 ACP 갱신을 종류표로 세션 이벤트로 바꾼다 — `session_info_update` → `session.info` | `agent-host/persistence-sender.ts:254` |
| 화면 골든은 이벤트 열이 아니라 턴 뒤 화면 대화를 비교한다 | `scripts/e2e/session-events-screen.test.ts:1-8` |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 끝 사유 없는 idle 을 턴·구간 끝으로 세는 소비자 | `rg -n "state === 'idle'\|state_update" app/src/renderer app/src/data app/src/agent/features app/src/agent/app -g '!*.test.*' -g '!*.testfixture.*'` → 27줄 중 idle 판정 8줄 읽기(주석 3 · 종류표 3 · dev 표본 4 · 무관 상태 2 · 하위 세션 1 · 앞 조건 6 제외) | 0 | 화면 `sessionEventState.ts:40·53` · `chatStore.ts:629·1161` · 저장 `writer.ts:365` · 그림자 `acp-shadow.ts:28` 은 끝 사유를 요구<br>처리기 `acp-session-state.ts:165` 는 non-idle→idle 만, 송신기 `persistence-sender.ts:599` 는 구간 id 만 지운다 |
| 어댑터 소스가 언급하는 옛 종류 | IT-02 둘째 사례(실행) | ≥ 18 | 모두 ROWS · LIFECYCLE · RETIRED 중 한 곳 |
| 옛 이벤트 종류 | `NormalizedEvent['type']`(IT-02 컴파일 시간 대조) | 29 | KINDS 가 합집합 전부 |
| §10 자리 검색 | §10 census 명령 | 76 | 목록 45 · 제외 21 · 미분류 0 |
| 앞 handoff 보호 원본 중 0362 가 깨는 것 | 0351 원본 읽기 + 시제품에서 앞 보호 사본 실행(전체 116 = vitest 84 · `node --test` 12 · CLI 13 · 데이터 2 · 표본 1 · 사본 없음 4) | 4 | §19-S(0351) — vitest 84 = 365 시험 실패 0(S-12 정정본 포함) · 경계·배치 `node --test` 7 파일 149 실패 0 |

### 수치 / 전칭 표현 검산

- 시제품에서 앞 보호 사본 vitest 84 파일 = 365 시험 · 실패 0(이 PC, 설계 턴 · 21.5 s).
- 시제품에서 `vitest run src`(이 PC · 201 s) 실패 22 = 환경 8(`claude-input.cli.integration` — root 실행이라 하네스가 `--dangerously-skip-permissions` 를 거부, 처리되지 않은 오류 1 포함) + 이번 변경이 깨는 비보호 14(§11 표 — `acp-content.test.ts` 3 · `persistence-sender.contract` 1 · `.scenarios` 1 · `persistence-sender.test.ts` 1 · `settlement.contract` 5 · `channel.acp-port.test.ts` 3).
- "끝 사유 없는 idle 을 끝으로 세는 소비자 0" — 위 전수 조사 27줄을 모두 분류했다(합 3+3+4+2+1+6+8 = 27).

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: SD-01 · AR-01~AR-03.
- 현재 책임 소유자: 사실 넷의 정본은 옛 이벤트다. 내용 대응은 그중 일부만 ACP 로 옮긴다.
- 현재 흐름: 하네스 → 하네스 대응(`map.ts`) → 옛 이벤트 → (a) `eventBatches` → 처리기 · 조정자 · 송신기, (b) `acpContent.map` + 수명 기계 → `req.acpClient`.
- 현재 오류/취소/정리 경로: 실패는 옛 `error` 로만 분류가 가고, ACP 는 끝 idle 의 `{ code, message }` 만 받는다.
- 직접 원인: ACP 에 사실 넷의 자리가 없어 (b) 만으로는 처리기가 판정할 수 없다.

```text
하네스 → map.ts → 옛 이벤트 ─┬→ eventBatches → 처리기 · 조정자 · 송신기   (사실 넷의 정본)
                            └→ acp-content.map + 수명 기계 → acpClient   (사실 넷 없음)
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: SD-01 · AR-01~AR-05.
- 변경 후 책임 소유자: `acp-oo-meta.ts` 가 키와 쓰기·읽기 규칙을, 내용 대응이 내용 사실(거둠 · 오류 여부 · 세션 확정)을, 수명 기계가 실패의 idle 운반을 갖는다.
- 변경 후 흐름: (a) 그대로, (b) 는 사실 넷을 `_meta` 에 싣는다 — 실패는 `failed` 신호로 수명 기계에 가고, 세션 확정은 `session_info_update` 로 간다.
- 변경 후 오류/취소/정리 경로: §5 상태표. 취소로 끝난 OpenCode 실행은 실패 신호를 만들지 않는다.
- 유지: 옛 이벤트 · `eventBatches` · 짝 장치 · 소비자 입력. 신설: `acp-oo-meta.ts` · `failed` 신호. 제거: 없음.

```text
하네스 → map.ts → 옛 이벤트 ─┬→ eventBatches → 처리기 · 조정자 · 송신기   (그대로 — 0364 까지)
                            └→ acp-content.map ─→ 갱신 `_meta`(거둠 · 오류 여부 · 세션)
                                              └→ failed 신호 → 수명 기계 → 닫는 idle `_meta`(error · failure)
                                                                         → acpClient
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 사실 넷의 정본 = 옛 이벤트 | ACP `_meta` 에도 실림 · 키 SSOT `acp-oo-meta.ts` | D-015 · D-025 | AR-01 / VP-01 · `acp-oo-meta.ts` |
| data/control flow | 실패 → 옛 `error` 만 | 실패 → `failed` 신호 → 닫는 idle | D-026 | SD-01 / VP-03 · `acp-lifecycle.ts` |
| state/contract | `AcpLifecycleSignal` 에 실패 없음 | `{ kind: 'failed', error, responseInputIds?, nativeMessageId? }` | D-026 | SD-01 / VP-03 · `acp-port.ts` |
| error/lifecycle | 남는 실패 개념 없음 | 남은 실패는 끝 사유 없는 idle 로 다시 알림 · 묶을 때까지 모음 · 닫으면 끝 idle | D-027 · D-028 | SD-01 / VP-03 · ST-01 |
| 배선 | Claude 끝 먼저 · OpenCode 증명 나중 · OpenCode 확정·스트림 실패 ACP 없음 | 실패 먼저 · 증명 먼저 · 확정·실패 ACP 지남 | D-029 · D-031 · D-032 | AR-03 / VP-04 · 두 어댑터 |
| test seam/관측점 | ACP 만으로 옛 필드를 되읽는 시험 없음 | IT-02 표 · carriedFacts 표본 | D-025 | AR-02 / VP-02 · AR-03 / VP-04 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `adapters/common/acp-oo-meta.ts` | 키 다섯 · 쓰기 · 읽기 | 갱신 · 사실 → `_meta` / `_meta` → 사실 | 수명 기계 · 내용 대응(쓰기) · 0364 처리기(읽기) |
| `adapters/common/acp-content.ts` | 옛 이벤트 → ACP 갱신 · 실패 신호 | `NormalizedEvent[]` → `AcpLifecycleSignal[]` | 두 어댑터 |
| `adapters/common/acp-lifecycle.ts` | 실패 줄 · idle 운반 | 신호 → `send` | 두 어댑터 |
| `claude/adapter.ts` · `opencode/v1/channel.ts` | 실패·확정 신호의 차례 | 하네스 출력 → `map` · `apply` | 처리기(`spawn`) |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-01 / VP-01 | 키 다섯 · 쓰기·읽기 규칙 | `acp-oo-meta.ts` | 수명 기계 · 내용 대응(쓰기) | `acp-oo-meta.ts:11-86` | 아래 census 한 벌 | `C1` — AC1 · oracle IT-01 · M1 · M2 | IT-01 이 분기마다 입력을 갖는다(UT 없음) | 처리기가 사실을 못 읽거나 형제 사실로 읽는다 |
| MD-01 / VP-08 · AR-02 / VP-02 | 실행 안 됨 오류 여부 · 거둠 | `acp-content.ts` | 내용 대응 | `acp-content.ts:445-482` | 〃 | `C2` — AC2 · D-013 · D-030 · oracle UT + IT-02 + 0351 recorded · M3 | cancelled(실행 안 됨) + isError true · false → 그 값 / failed · completed → isError 키 없음 / 거둔 id 둘 → 둘 다 cancelled + retracted true | 거둠을 실행 안 됨으로 · 실행 안 됨의 오류를 잃는다 |
| MD-01 / VP-08 | 오류 → `failed` · 세션 확정 → `session_info_update` | `acp-content.ts` | 내용 대응 | `acp-content.ts:545-561` | 〃 | `C3` — AC2 · D-026 · D-029 · oracle UT + IT-02 · M4 | 응답 입력 id 없음 · `[]` · `['u1']` → 키는 `['u1']` 때만 / native id 없음 · `'n1'` → 키는 `'n1'` 때만 / 패치 `{ model }` · `{}` → `_meta` session 그대로 | 소유 없는 실패를 소유 있게 · 세션 확정이 처리기에 닿지 않는다 |
| SD-01 / VP-03 · MD-02 / VP-09 | 실패 줄 · idle 운반 | `acp-lifecycle.ts` | 수명 기계 | `acp-lifecycle.ts:81-183` | 〃 | `C4` — AC3 · D-026~D-028 · oracle ST-01 + UT · M5~M7 | 소유 없음 → error 만(failure 키 없음) / native id 만 → failure `{ nativeMessageId }` / OpenCode 포트 idle 기대에 `_meta` error · failure | 실패가 엉뚱한 구간에 붙거나 화면·저장이 턴 끝을 두 번 센다 |
| AR-03 / VP-04 | Claude 던진 실패의 차례 | `claude/adapter.ts` | 어댑터 | `adapter.ts:1276-1286` | 〃 | `C5` — AC4 · D-031 · oracle IT-03 · M8 | IT-03 셋째·넷째 사례 | 끝 idle 이 실패를 못 싣고 입력 id 가 빠진다 |
| AR-03 / VP-04 · MD-02 / VP-09 | OpenCode 확정 · 증명 · 스트림 실패 | `opencode/v1/channel.ts` | 어댑터 | `channel.ts:423-431` · `797-816` · `875-893` | 〃 | `C6` · `C7` · `C8` — AC5 · D-029 · D-032 · oracle IT-04(+ 포트 UT) · M9 · M10 · 동치 2 | IT-04 여덟 사례 · 포트 UT idle 기대 | 세션 확정이 ACP 에 없음 · 소유 없는 실패 · 취소에 실패 분류 |
| AR-04 / VP-05 | 0351 계약 + 새 `_meta` | 0351 원본 | — | 자리 없음(시험 정정 — §19-S) | — | — | — | 0351 대응이 바뀐다 |
| AR-05 / VP-10 | 공유 표본 | 표본 두 파일 | 구현자 | 자리 없음(시험 표본 — 생산 자리는 위 행) | — | — | 새 사실은 생산자 시험이 요구하는 자리에만(`background` 시나리오는 없음) | 소비자 계약이 조용히 바뀐다 |

**census 한 벌**(저장소 루트, 시제품 트리 — 검색 76줄 · 운반 후보 58 · 목록 45 · 제외 21 · 미분류 0 · 목록만 0, 종료 0):

```bash
A=app/src/agent/adapters
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n \"type: 'error'|case 'error'|type === 'error'|'session\.updated'|'tool\.call\.retracted'|nonExecution|kind: 'failed'|case 'failed'|responseInputIds|OO_[A-Z_]+_META|with(Error|Failure|Session|Retracted|IsError)Meta\" app/src/agent/adapters -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites $A/common/acp-oo-meta.ts:11-86,$A/common/acp-content.ts:445-482,$A/common/acp-content.ts:545-561,$A/common/acp-lifecycle.ts:81-183,$A/claude/adapter.ts:1276-1286,$A/opencode/v1/channel.ts:423-431,$A/opencode/v1/channel.ts:797-816,$A/opencode/v1/channel.ts:875-893 \
  --excluded $A/opencode/v1/channel.ts:72,$A/opencode/v1/channel.ts:837,$A/opencode/v1/map.ts:124,$A/opencode/v1/map.ts:126,$A/opencode/v1/map.ts:159,$A/opencode/v1/native-history.ts:80,$A/claude/mock-scenarios.ts:652,$A/claude/mock-scenarios.ts:668,$A/claude/mock-scenarios.ts:702,$A/claude/mock-scenarios.ts:767,$A/claude/native-history-map.ts:125,$A/claude/error-classifier.ts:59,$A/claude/map.ts:141,$A/claude/map.ts:407,$A/claude/map.ts:663,$A/claude/map.ts:685,$A/claude/map.ts:837,$A/claude/adapter.ts:1154-1163
```

| 제외 줄 | 사유 |
|---|---|
| `opencode/v1/map.ts:124` · `:126` · `:159` · `claude/map.ts:141` · `:407` · `:663` · `:685` · `:837` · `claude/error-classifier.ts:59` | 생산자 — 하네스 출력으로 옛 이벤트 값을 만든다. 값이 바뀌면 옛 이벤트와 ACP 가 함께 바뀌어 운반 동등성(carriedFacts · IT-02)은 그대로다 |
| `opencode/v1/channel.ts:72` | 생산자 — 실패한 응답 조회가 소유 증명을 만들고, 797-816(C7)이 ACP 대응 전에 채운다 |
| `claude/adapter.ts:1154-1163`(4줄) | 생산자 — `events` 를 만드는 flatMap(1152) 안에서 응답 입력 id 를 채워 ACP 대응(1247)보다 언제나 앞이다. IT-03 첫째 사례가 idle 의 입력 id 를 본다 |
| `opencode/v1/channel.ts:837` | 수명 판정 — 실패 뒤 채널을 은퇴시킨다. 실패 신호는 817-827 대응에서 이미 나갔다 |
| `opencode/v1/native-history.ts:80` · `claude/native-history-map.ts:125` | native 이력 읽기(`NativeHistoryResult`) — 실행 중 턴의 ACP 경로 밖 |
| `claude/mock-scenarios.ts:652` · `:668` · `:702` · `:767` | 개발용 흉내 어댑터 — ACP 를 내지 않는다(`mock.ts` acp 참조 0). ACP 출력은 0364 · 옛 출력 삭제는 0365(D-036) |

### §10-A. 읽기 규칙 — IT-02 표가 정본

- IT-02(`acp-fact-slots.test.ts`)의 ENVELOPE · EXCLUDED · LIFECYCLE · RETIRED · ROWS 가 옛 이벤트 필드마다의 ACP 자리를 정한다. 표에 없는 필드는 표본 타입(`Required`)이 typecheck 에서, 새 종류는 종류 대조가 실행에서 깬다.
- 이 handoff 가 더한 행: `tool.call.retracted`(retracted) · `tool.call.completed` 실행 안 됨(isError) · `session.updated`(session) · LIFECYCLE `error`(IT-03 · IT-04).

- **선언 경계**: (a) 세션 id 없는 실패는 ACP 로 운반하지 않는다 — 공용 표본이 `unbound` 로 따로 센다(D-028, 0364). (b) 조정자가 만드는 합성 `error` · `turn.retrying` 은 어댑터 출력이 아니다 — 0364. (c) 흉내 어댑터 · native 이력은 위 제외 표.
- 열린 입력 집합 판정: IT-02 는 종류 목록을 `NormalizedEvent['type']` 와 컴파일 시간에 대조해 모르는 종류를 막는다(fail-closed).
- 같은 규칙의 SSOT: 이번 키 다섯은 `acp-oo-meta.ts` 상수만 쓴다. `acp-content.ts` 의 기존 `META` 접두 키(nativeMessageId 등)는 그대로다.
- 선택적 필드: `provider` · `responseInputIds`(빈 배열 포함) · `nativeMessageId`(빈 문자열 포함)는 없으면 키도 없다. isError 는 실행 안 됨에서 `false` 도 싣는다 — 키 없음은 "실행 안 됨이 아닌 갱신"이다.
- `withMeta` 병합(`acp-content.ts:80-85`)은 앞서 실린 `_meta` 를 지우지 않는다 — 비핵심 배선이고 IT-02 가 잡는다(확인 실행: prior 를 버리는 변이 red, 순서를 바꾸는 변이는 키가 겹치지 않아 동치).
- 시간·부하에 기대는 시험: 해당 없음 — IT-03 · IT-04 의 기다림은 `vi.waitFor`(setup 배율).
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/agent/adapters/common/acp-oo-meta.ts`(새) | 키 · 쓰기 · 읽기 | 키 다섯 · `with*Meta` · `*OfMeta`(D-005 · D-013 · D-026 · D-030) | 순수 단위(IT-01) |
| `app/src/agent/adapters/common/acp-port.ts` | 신호 계약 | `AcpLifecycleSignal` 에 `failed` | 타입 |
| `app/src/agent/adapters/common/acp-lifecycle.ts` | 실패 운반 | 실패 줄(받은 차례) · 닫는 idle 에 싣기 · 남은 실패 다시 알림 · 묶기 전 모음 · 닫기 | 순수 단위(ST-01 · UT) |
| `app/src/agent/adapters/common/acp-content.ts` | 내용 사실 | 실행 안 됨 isError · 거둠 retracted · `error` → `failed` · `session.updated` → `session_info_update` · `withMeta` 병합 | 순수 단위(UT · IT-02) |
| `app/src/agent/adapters/claude/adapter.ts` | 던짐 차례 | 입력 id → `failed` → `ended` → 나머지 갱신 | SDK 흉내(IT-03) |
| `app/src/agent/adapters/opencode/v1/channel.ts` | 확정 · 증명 · 스트림 실패 | 확정을 `map` 에 · 증명을 대응 앞으로 · 스트림 실패를 `map` 에(취소면 없음) | 서버 흉내(IT-04 · 포트 UT) |
| 비보호 UT | 옛 기대 정정 | `acp-content.test.ts` 3 · `channel.acp-port.test.ts` 3 + §10 입력 칸 · `acp-lifecycle.test.ts`(더함) | — |
| 공유 표본 | 새 사실 | `contract-turn-events` `SETTLEMENT_FLOWS` 실행 안 됨 cancelled 에 `_meta` isError · `contract-persistence` `PERSISTENCE_SAMPLE` · 시나리오에 생산자가 내는 `session.info`(`session_info_update` + `_meta` session) 프레임 | 생산자 시험 5 파일(아래) |
| `docs/arch/backend/provider-runtime.md` §21 | 현재 상태 | 0362 항목 한 줄 — `acp-oo-meta.ts` 와 네 사실의 자리(D-035) | `check-doc-inventory --check` |

- 표본 정정이 고치는 생산자 시험: `agent-host/settlement.contract.test.ts`(5) · `persistence-sender.contract.test.ts`(1) · `persistence-sender.scenarios.test.ts`(1) · `persistence-sender.test.ts`(1) — 시험 파일은 고치지 않는다(설계 턴 실험: 표본만 바꿔 생산·소비 시험 green, DB 소비자 포함).
- 참조 구현: [`prototype.patch`](prototype.patch)(시제품 — 6 파일 · 이 plan 의 좌표 기준). 옛 0362 `5ec17a1` 은 그 뒤 단계의 참고일 뿐이다(D-024).

### 테스트 가능성

- 별도 순수 파일: `acp-oo-meta.ts` — SDK · Electron · DB import 없음.
- 기존 메커니즘 재사용: 실패 줄은 수명 기계의 `held`(묶기 전 모음)와 같은 `send` 경로를 탄다 — 묶기 전 실패는 그 차례를 그대로 받는다(ST-01 넷째).
- 순서 관측: 처리기 client 의 `sessionUpdate` 기록(IT-03 · IT-04 · ST-01 의 `notes`).

## 12. End-to-end 영향

### producer → consumer

```text
하네스 → 어댑터(옛 이벤트 + ACP `_meta`) → 처리기 client ┬→ 그림자 기록 · 상태(지금 판정에 `_meta` 안 씀)
                                                         └→ 송신기 짝 없는 갱신 → session.info · session.state 프레임 → 수신기 · 화면(무시)
```

- producer 기준: 사실 넷의 자리는 `acp-oo-meta.ts` 와 IT-02 표다.
- consumer 파생 규칙: 이번에는 없다 — 0364 가 `*OfMeta` 로만 읽는다(IT-01 머리말).
- 합성값이 정본을 우회하는가: 아니오 — 소비자는 아직 옛 이벤트를 정본으로 쓴다(D-033).

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| 송신기 짝 없는 갱신(`persistence-sender.ts:254`) | `session.info` 프레임 하나 · 다시 알린 idle 의 `session.state` 프레임 | AC8 · AC9 |
| 송신기 구간 상태(`persistence-sender.ts:598-601`) | idle 은 구간 id 를 지운다 — 다시 알린 idle 은 이미 idle 일 때만 와서 그대로다 | AC8 |
| 처리기 응답 중 판단(`session-runtime.ts` `acpState.foreground` · 끝난 구간 수) | idle→idle 은 foreground · 구간 수를 바꾸지 않는다 | AC7 |
| 데이터 호스트 기록기(`writer.ts:365`) | 끝 사유 없는 idle · 패치 없는 `session.info` 를 쓰지 않는다 | AC8 · AC9 |
| 화면 store(`chatStore.ts:628-631`) | 끝 사유 없는 idle 을 턴 끝으로 세지 않는다 | AC8 |
| 처리기 상태(`acp-session-state.ts:165`) | idle→idle 은 구간 끝이 아니다 | AC7 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 실패 줄은 수명 기계마다 비어서 시작한다.
- 취소/중단: OpenCode 취소 실행은 실패 신호를 만들지 않는다(D-032). Claude 취소는 기준 경로 그대로(`abortController.signal.aborted` 면 분류하지 않음).
- 종료/quit/crash: `close()` 가 쌓인 실패를 끝(cancelled) idle 에 싣고, 닫힌 뒤의 신호는 버린다(`apply` 첫 줄).
- retry/timeout/partial failure: 같은 구간의 실패 둘은 닫는 idle 과 다시 알린 idle 로 나뉜다(D-027).
- cleanup/rollback: 해당 없음 — 상태는 수명 기계 안의 줄 하나다.
- **다중 저장소 쓰기**: 해당 없음 — 생산 코드는 쓰지 않는다. 산출물 사본은 plan 과 INDEX 보드 둘이다(§19 · INDEX 비고 — 상태는 INDEX 가 정본).

## 14. 성능 / 상한 / 최적화

- 새 출력의 원천 상한 × 배치 상한: 실패 하나당 ACP 갱신 최대 1(닫는 idle 에 싣거나 다시 알린 idle 하나) · 세션 확정 하나당 `session_info_update` 1 · 거둔 id 마다 1(기존과 같음).
- 새 요청 수: 0.
- 캐시/호출 축소: 해당 없음.

## 15. 외부 구현 포트 / 문서 계약

- 외부 구현자: 없음. `_meta` 키는 ADR-015 결정 6 의 이름 규칙(`com.orcinus-orca/<이름>`)을 따른다 — IT-01 첫째 사례가 접두를 본다.
- shape 검증: `with*Meta` 는 ACP 갱신 타입을 그대로 돌려준다(`Carried<T>`) — `tsc` 가 수명 기계·내용 대응 호출에서 본다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| `_meta` 이름 규칙 | ADR-015 결정 6 · ADR-019 | §10 키 다섯 | 유지 |
| 끝은 idle 이다 · 끝 사유로 턴 끝을 센다 | ADR-015 · ADR-028 | D-027 다시 알린 idle 은 끝 사유 없음 | 유지 |
| 백그라운드 목록은 모든 `state_update` 가 싣는다 | ADR-024 | 다시 알린 idle 도 `withBackground` | 유지 |
| Work 구간 id 는 running→idle | ADR-028 결정 5 | 다시 알린 idle 은 구간 id 없음 | 유지 |
| 짝은 ACP 값에 싣지 않는다 | 시리즈 T-03 | 이번 `_meta` 는 짝이 아니라 사실이다 | 유지 |
| 4단계 한 handoff · 두 번 설계 | 옛 0362 D-001 · D-002 | §3 D-022 · D-023 | 변경(사용자 2026-12-21) |
| 시험 소스는 자기 주체 + node + shared 만 | `app/src/AGENTS.md` | 새 시험은 모두 `src/agent` | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 과도기 중복(`session.info` 하나 · isError 둘)이 소비자에 새는가 | 소비자 파일 고정 + 골든(VP-07 · VP-10) · 0364 가 닫는다(D-033) |
| 0351 recorded S-12 사본이 구현 전 red | 다음 차례가 같은 브랜치의 0362 구현이다 — 0351~0360 게이트를 그 사이에 다시 돌리지 않는다 |
| 시제품 좌표와 구현 좌표가 다르다 | 핵심 자리 범위는 시제품 기준 — 검증자가 좌표를 고칠 수 있다(0359~0361 선례) |
| DB 소비자 시험은 게이트 밖 | VP-10 이 파일을 고정하고 CI(`npm test`)가 돈다 — 설계 턴 실험에서 green(Node ABI) |

- 되돌리기 어려운 결정: `_meta` 키 이름 다섯(지금 고정 — 이름 바꿈은 저장된 세션 이벤트 해석을 바꾼다).
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/agent/adapters/common/{acp-oo-meta,acp-port,acp-lifecycle,acp-content}.ts` · `app/src/agent/adapters/claude/adapter.ts` · `app/src/agent/adapters/opencode/v1/channel.ts`
- 비보호 시험 · 표본: `app/src/agent/adapters/common/{acp-content,acp-lifecycle}.test.ts` · `app/src/agent/adapters/opencode/v1/channel.acp-port.test.ts` · `app/src/shared/contract-turn-events.testfixture.ts` · `app/src/node/shared/contract-persistence.testfixture.ts`
- 보호 사본: §19 `protectedTests` 8 + CLI S-12 2(`app/scripts/e2e/{claude,opencode}-acp-content.cli.integration.test.ts`)
- `docs/arch/backend/provider-runtime.md` §21

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정 — 시제품 트리)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — `_meta` 사실 자리(키 모듈 · 내용 대응 · 공유 표본) | VP-01 0.6 s · VP-02 0.9 s · VP-05 1.1 s · VP-08 0.9 s · VP-10 4.4 s | C1 45 · C2 2 · C3 8 · 등록 M1~M4 4 = 59 × ≈ 1.05 s | ≈ 70 s | 300 s |
| T2 — 실패 운반(수명 기계 · 두 어댑터 배선) | VP-03 0.8 s · VP-04 1.4 s · VP-09 1.5 s · VP-06 6.4 s · VP-07 3.1 s | C4 10 · C5 1 · C6 0 · C7 0 · C8 13(동치 2 포함) · 등록 M5~M10 6 = 30 × ≈ 1.05 s | ≈ 45 s | 300 s |
| 전체 | | | **≈ 115 s** | **600 s** |

- 측정 방법: pair 시험은 실제 실행(VP-09 는 기준 트리 1.5 s — 시제품에서는 구현자 갱신 전 실패 대기로 46 s) · 항 변이 수는 시제품 트리의 `gate.mjs 0362 --dry-run` · 변이 하나 ≈ 1.0~1.1 s(이 PC 실측).
- 예산을 넘던 안: 없음. C7 은 옮긴 ACP 블록을 빼고 797-816 으로 좁혔다(차례는 M9 가 잰다).

### 19-S. 앞 handoff 보호 원본 S-12(D-020)

| 원본 | 사본 | 바뀐 것 | 기준 트리 |
|---|---|---|---|
| `0351…/tests/acp-content.recorded.test.ts` | `app/src/agent/adapters/common/acp-content.recorded.test.ts` | 거둠 retracted · 실행 안 됨 isError · `session.updated` → `session_info_update` · 오류 뒤 메시지 id 만 비교 | red 3/11 |
| `0351…/tests/opencode-channel.acp-content.test.ts` | `app/src/agent/adapters/opencode/v1/channel.acp-content.test.ts` | 비교에서 `session_info_update` 를 거른다 | green |
| `0351…/tests/claude-acp-content.cli.integration.test.ts` | `app/scripts/e2e/claude-acp-content.cli.integration.test.ts` | 수집에서 `session_info_update` 를 거른다 | 실행 파일 필요(CI · 사용자 PC) |
| `0351…/tests/opencode-acp-content.cli.integration.test.ts` | `app/scripts/e2e/opencode-acp-content.cli.integration.test.ts` | 〃 | 〃 |

- 뒤 넷(0363~0366)의 영향 보호 시험 후보 표는 [`split-census.mjs`](split-census.mjs) 가 낸다(각 DRAFT §5) — 후보이고, 그 handoff 의 READY 설계 턴이 다시 센다(D-020 · D-023).

### gate.json

[`gate.json`](gate.json) 이 정본이다 — `base` `520ae9a37793793975f1b7706479f1d761a9446d` · 보호 8 · pair 10 · 핵심 자리 8 · 등록 변이 10 · 동치 2 · 작업 2. 동치 근거:

- `TM-channel.ts:879-ternary2` — 세션 id 가 없을 때 옛 오류에 `sessionId: undefined` 키가 생길 뿐이다. 실패 신호는 `sessionId` 를 읽지 않고, 옛 오류를 읽는 자리는 없음과 같게 다룬다.
- `TM-channel.ts:882-and3` — 닫힌 뒤의 실패 신호는 수명 기계가 버린다(`channel.ts:307-308` 의 `closed = true` 바로 뒤 `lifecycle.close()` · `acp-lifecycle.ts:153`). 확인 실행: IT-04 8/8 green.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 게이트는 `node node_modules/vitest/vitest.mjs run` 만 쓴다(DB 소비자 시험은 VP-10 이 파일만 고정).
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · `node scripts/check-doc-inventory.mjs --check` · CI 는 GitHub Actions.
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
- [x] **시간 분배 합 ≤ 600초**(이 PC 측정)이고 `gate.mjs 0362 --dry-run`이 형식 오류 없이 읽는다(시제품 트리 — C1 은 새 파일이라 기준 트리에는 읽을 자리가 없다 · pair 10 · 핵심 자리 8 · 변이 89).
- [x] 선언 경계는 측정한 것만 적었다. 열린 입력 집합 판정(IT-02 종류 목록)은 fail-closed다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행(H5)을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | `prototype.patch` 그대로 적용(생산 6파일): `app/src/agent/adapters/common/acp-oo-meta.ts`(신규 — 키 5종 `com.orcinus-orca/{error,failure,session,retracted,isError}` · `with*Meta` · `*OfMeta`), `acp-port.ts`(`AcpLifecycleSignal` 에 `failed`), `acp-content.ts`(`withMeta` 병합 · 실행 안 됨 cancelled `isError` · 거둠 `retracted` · `error`→`failed` · `session.updated`→`session_info_update`), `acp-lifecycle.ts`(실패 줄 FIFO · 닫는 idle 에 첫 실패 · 남은 실패·idle 중 실패는 끝 사유 없는 idle 로 다시 알림), `claude/adapter.ts`(던진 실패에 `submittedPrompt` 입력 id 부착 후 `failed`→`ended`), `opencode/v1/channel.ts`(세션 확정 ACP 경유 · 세션 오류 소유 증명을 대응 앞으로 · 스트림 실패 ACP 경유, 취소 실행은 실패 없음).<br>보호 시험 원본 6개를 첫 커밋에 바이트 그대로 복사했고, 0351 S-12 사본 2개도 원본과 바이트 일치 확인(`gate.mjs` 보호 시험 8/8 동일).<br>비보호 UT·표본: `acp-content.test.ts`(기대 3건 정정 + §10 C2·C3 입력 칸 추가), `acp-lifecycle.test.ts`(§10 C4 소유 키 없음/빈 배열/native id 만 추가), `channel.acp-port.test.ts`(idle `_meta` 기대 3건 정정), `persistence-sender.test.ts`(세션 확정 `session_info_update` 몫 `undefined` 1개 추가), `contract-turn-events.testfixture.ts`(`SETTLEMENT_FLOWS` cancelled `nonExecution` 5곳에 `com.orcinus-orca/isError: true`), `contract-persistence.testfixture.ts`(`PERSISTENCE_SAMPLE`·`artifact` 시나리오에 `session_info_update` 프레임 각 1건, `background` 시나리오는 미변경).<br>문서: `docs/arch/backend/provider-runtime.md` §21 에 0362 `_meta` 사실 자리 한 줄 추가(D-035). |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** (`240s / 600s` · 보호 시험 `8/8` 동일 · pair `10/10` 통과 · 변이 `89개` 중 red `87` · green(동치) `2` · SKIP `0` · 찾은 것 `0`).<br>작업별: T1 PASS(pair 5/5 · 변이 59 red 59) · T2 PASS(`128s / 300s` · pair 5/5 · 변이 30 중 red 28 · 동치 2).<br>정적 가드: `check-doc-inventory --check` · `check-product-naming` · `check-test-budgets` · `check-ui-thread` 모두 OK. `npm run lint` 0 error(기존 warning 20, 무관 파일 변경 0). `npm run typecheck`(node · web · test) 0 error. |
| 설계 대비 차이 | 해당 없음 — `prototype.patch` 및 Part II 기술 설계와 동일. (임시 다리 `acpOwners`·`OO_ACP_FLUSH` 미도입, D-024.) |
| Product/UX 파생 검토 | UI·사용자 대면 문자열 변경 없음. 소비자(`writer.ts` · `chatStore.ts` · `acp-session-state.ts`)는 미변경(D-033)이고 VP-07 골든(DB 호출열·화면 대화)과 VP-10 소비자 파일 고정·생산/소비 시험이 모두 green. 실패 경로는 §5 상태표대로 닫는 idle / 끝 사유 없는 idle / 취소(실패 없음)로 수렴하며 이중 턴 종료 없음. 과도기 중복(`session.info` 추가 프레임 · `isError` 이중 위치)은 D-033 대로 0364 가 닫는다. |
| 발견 | 범위 밖/미실행: 0351 S-12 CLI 통합 2건(`claude-acp-content` · `opencode-acp-content`)과 DB 소비자 스위트는 이 환경(하네스 실행 파일·better-sqlite3 네이티브 미설치)에서 실행하지 않았다 — push 뒤 GitHub Actions(`ci.yml`)가 최종 확인한다. |

- 테스트 파일 규칙: 변경/추가된 모든 테스트·표본(`acp-oo-meta.contract.test.ts`, `acp-fact-slots.test.ts`, `acp-fact-carrier.testfixture.ts`, `acp-lifecycle.failure.test.ts`, `claude-acp-fact-carrier.test.ts`, `opencode-acp-fact-carrier.test.ts`, `acp-content.test.ts`, `acp-lifecycle.test.ts`, `channel.acp-port.test.ts`, `persistence-sender.test.ts`, `contract-turn-events.testfixture.ts`, `contract-persistence.testfixture.ts`)은 모두 순수 unit 풀(`src/agent`·`src/node/shared`·`src/shared`)이며 `check-test-budgets` 및 `check-ui-thread` OK.
- CI: push 전 — 로컬 대응 중 `check-doc-inventory --check`, `check-product-naming`, `check-test-budgets`, `check-ui-thread`, `npm run lint`, `npm run typecheck`, `gate.mjs 0362 --label r1` 실행 완료(모두 PASS). 전체 `ci.yml` 및 DB/CLI 스위트는 push 뒤 GitHub Actions 에서 확인 필요.
- 대상 커밋: `5fd8f72c`(r1) — 브랜치 해시, `main` 미병합(검증자 기입)

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | 비보호 `persistence-sender.test.ts` 기대 한 줄 추가를 `설계 대비 차이`에 적지 않음 · §11 "시험 파일은 고치지 않는다"가 부정확 | verify 1 D1 | 불필요 — D-033 이 받아들인 `session.info` 프레임 | 닫힘 |
| 2 | D-011(Claude 구현)과 달리 r1 구현자 `gemini` | verify 1 D2 | 불필요 — 맡을 에이전트는 사용자 결정 | 닫힘 |
| 3 | 0351 S-12 OpenCode CLI 통합 미실행(CI 실행 파일 없음) | verify 1 D3 | 불필요 — 환경 · 사본은 거르는 줄뿐 | 닫힘 |

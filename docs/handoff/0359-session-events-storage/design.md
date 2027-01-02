# H5 설계 — 호스트 간 규약을 세션 이벤트로 (설계 하나 · 구현 여러 개)

> 재설계 시리즈(ADR-015)의 H5 "호스트 간 규약 전환"을 **설계 하나 · 구현 여러 개**로 묶은 문서다(사용자 결정 2026-12-15). 결정과 대응 규칙은 여기 한 곳에 두고, 단계마다 plan 은 이 문서를 인용해 V·보호 시험·`gate.json` 만 더한다. 차례와 상태의 정본은 [보드](../INDEX.md)다. 앞 시리즈의 결정은 [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) · [0351 design](../0351-acp-content-updates/design.md) · [ADR-015](../../decisions/015-acp-v2-session-protocol.md)~[ADR-026](../../decisions/026-acp-sdk-adoption.md)이 갖는다.

## 1. 한눈에

| 단계 | 하는 일 | 동작 | 선행 |
|---|---|---|---|
| 1단계 저장 쪽 — [0359](plan.md) | 처리기가 받은 ACP 갱신(어댑터 한 곳에서 나온 흐름)으로 세션 이벤트를 만들고, 피어 포트 턴 저장 스트림(`turn.*`)의 페이로드를 세션 이벤트로 바꾼다. 데이터 호스트 기록기는 세션 이벤트를 직접 읽어 같은 DB 행을 쓴다 | 보존(DB 행) | 0358 PASS |
| 2단계 화면 쪽 — [0360](../0360-session-events-screen/plan.md) | 창 포트 채팅 이벤트를 세션 이벤트로 바꾸고 renderer 가 세션 이벤트로 그린다 — 진행 중 = running · 버블 자리 = `user_message` 삽입 · 끝 = idle · 보낸 메시지는 삽입까지 보류. Work 응답 구간의 기준을 상태 전이로 바꾸고 구간 id 를 ACP 확장으로 싣는다(T-05 · T-08) | **변경**(표시 규칙 · Work 구간) | 1단계 |
| 3단계 셸 이름 — [0361](../0361-shell-lifecycle-names/plan.md) | 셸 수명 이벤트 `turn.started`·`turn.ended`·`session.ended` → `session.busy`·`session.idle`·`session.deleted`(`approval.pending`·`harness.exited` 그대로, lease 의미 그대로) | 보존 | 2단계 |
| 4단계 옛 이름 제거 — 0362~0366(아래) | `NormalizedEvent`·`BackgroundEvent`·`ProviderMessageEvent` 와 짝 장치(T-03)를 지우고, 백그라운드 기록(`provider.event`)도 세션 이벤트로, 어댑터·처리기를 SDK 앱·연결 API(`agent()`·`client()`·`connect`)로 잇는다 | 보존 | 3단계 |

10분 게이트를 넘는 단계는 그때 나눈다(사용자 결정 2026-12-16).

4단계는 다섯 handoff 로 나눴다(사용자 결정 2026-12-21) — 진입점 하나씩, 그 진입점이 깨는 앞 보호 시험은 그 handoff 의 설계 턴이 다시 쓴다. 분할의 결정 원장 정본은 [0362 plan](../0362-acp-fact-slots/plan.md) §3 이다.

| 4단계 분할 | 하는 일 | 선행 |
|---|---|---|
| [0362](../0362-acp-fact-slots/plan.md) | ACP 에 자리가 없던 어댑터 사실(분류된 실패 · 세션 확정 · 거둠 · 실행 안 됨의 오류 여부)을 `_meta` 에 싣고 ACP 충분성을 시험으로 잠근다 — 소비자 그대로 | 0361 PASS |
| [0363](../0363-acp-background-facts/plan.md) | 백그라운드 사실 · 하네스 원본 기록을 ACP 확장으로 건너게 하고 백그라운드 경로 페이로드를 세션 이벤트로 | 0362 PASS |
| [0364](../0364-processor-session-events/plan.md) | 처리기 · 조정자 · 송신기가 ACP 와 처리기 사실로 세션 이벤트를 만든다 — 짝 장치 삭제 · 묶음 키는 ACP id · 상태 전이로 | 0363 PASS |
| [0365](../0365-acp-only-adapter-output/plan.md) | 어댑터 출력 ACP 하나 — `eventBatches` · `NormalizedEvent` · 퇴역 대응표 삭제 | 0364 PASS |
| [0366](../0366-acp-sdk-connect/plan.md) | SDK `agent()` · `client()` 앱 연결 — 손으로 만든 ACP 포트 삭제 · ADR-030 | 0365 PASS |

## 2. 사용자 결정

| 질문 | 답 | 날짜 |
|---|---|---|
| 진행 방식 | 설계 하나 · 구현 여러 개 | 2026-12-15 |
| 이미 저장된 옛 대화(`response_boundary` 조각) | 저장 형식 유지 — 상태 전이로 같은 조각을 쓴다(읽기 변환 · 마이그레이션 없음) | 2026-12-15 |
| 셸 수명 이벤트 이름 | 재설계 문서 안 — `session.busy`·`session.idle`·`session.deleted`, `approval.pending`·`harness.exited` 유지 | 2026-12-15 |
| SDK 앱·연결 API | H5 와 함께([0358 plan](../0358-acp-sdk-adoption/plan.md) D-005) | 2026-12-15 |
| 단계 목록 | 합의한 4단계 유지 — 세션 이벤트 생산은 1단계에, SDK 연결은 4단계에 합친다 | 2026-12-16 |
| 1단계 저장 이벤트의 원천 | 어댑터 ACP 흐름 + 짝 장치. 기본 요구: "acp sdk를 사용하는 것이며 acp 운영이 파편화되지 않는것" | 2026-12-16 |
| 표기 | 단계는 "1단계 … 4단계"로 적는다 — 번호·기호를 섞지 않는다 | 2026-12-16 |
| 2단계 분할 | 하나로 — 10분 게이트를 넘으면 그때 나눈다 | 2026-12-16 |
| 보낸 직후 화면 | 안 B(재설계대로) — 보낸 메시지는 대화에 바로 보이되 '보내는 중', 삽입되면 정식 버블 · 진행 표시는 running 에서 | 2026-12-16 |
| Work 구간 id | 지금 원리 유지(구간에 id, 실패가 id 를 가리킴) + ACP 확장으로 싣는다 | 2026-12-16 |
| 4단계 진행 | 다섯 handoff 로 나눈다(0362~0366) · 첫 handoff 만 READY, 나머지는 앞 handoff PASS 뒤 그 트리에서 READY · 옛 0362(`5ec17a1`)는 참조 구현으로만 | 2026-12-21 |

## 3. 시리즈 결정

| ID | 결정 | 이유 |
|---|---|---|
| T-01 | ACP 는 어댑터 한 곳에서만 만든다(`acp-content` · `acp-signals` · 수명 기계). 처리기 판정 · 저장 · 화면은 그 흐름을 쓰고, 다른 자리에서 옛 이벤트를 ACP 로 다시 바꾸지 않는다 | 사용자 기본 요구(ACP 운영 비파편화) · 0351 S-03(대응은 하나) |
| T-02 | 세션 이벤트 = `{ type, sessionId, acp?, oo? }`. `acp` 는 포트가 낸 ACP 값 그대로(0345 D-011 동봉 규칙), `oo` 는 ACP 값과 그 `_meta` 에 없는 Orcinus orca 필드(메시지 묶음 키 · 산출물 참조 · 실패 영수증 · 세션 패치 등)다. 타입은 `app/src/shared/session-events.ts`(타입만 — ADR-015 invariant) | ADR-015 결정 4 — 이벤트별 Orcinus orca 고유 필드는 H5 가 정한다(0345 D-014) |
| T-03 | 짝 장치(1~3단계만): `acp-content` 가 내용 갱신 값마다 원천 옛 이벤트(객체 참조)를 단다(`acpSourceOf`). 처리기는 client 로 받은 갱신을 받은 차례로 모으고 옛 이벤트에 라우팅 차례 번호를 붙인다. 송신기는 옛 이벤트를 낼 때 그 이벤트의 갱신을 꺼내(`takeAcp` — 짝 없는 것 · 이 이벤트의 짝은 가져가고, 앞 이벤트의 짝은 버리고, 뒤 이벤트의 짝에서 멈춘다) 세션 이벤트로 싣고, 갱신의 메시지 묶음 키는 그 원천의 키다. 짝은 ACP 값에 싣지 않는다(`_meta` 도 아님) | 화면(2단계까지 옛 이벤트)과 DB 의 메시지 묶음이 키 하나에서 나온다. 처리기는 같은 신호 묶음의 ACP 를 옛 이벤트보다 먼저 받으므로 옛 이벤트를 내는 자리에서 꺼낸다. 4단계에서 옛 이벤트가 사라지면 송신기가 세션 이벤트에 직접 키를 매긴다 |
| T-04 | 발행기 차례(ADR-016) 그대로 — 저장 송신 → 제목 → 세션 순서 중계. 1단계의 저장 송신은 세션 이벤트, 중계는 옛 이벤트다. 산출물 확인 대기 줄(세션 범위)도 그대로 — 확인된 참조를 세션 이벤트와 중계 옛 이벤트에 함께 싣는다 | 순서 계약 보존 |
| T-05 | 저장 형식 유지: 기록기는 세션 이벤트를 직접 읽어 지금과 같은 DB 행을 쓴다 — 세션 이벤트를 옛 입력으로 되만드는 해석기를 두지 않는다. Work 프로필의 응답 구간(`response_boundary` 시작·끝)은 처리기(조정자)가 정해 `session.state` 의 `oo.responseBoundary` 로 싣는다 — 1단계는 지금 기준 그대로, 2단계에서 기준을 채널 세션 상태 전이(running → idle, 끝 사유 → outcome)로 바꾸고 구간은 그 상태 갱신의 세션 이벤트에 탄다. 기록기는 두 단계 모두 같은 코드다 | 사용자 결정(저장 형식 유지 · 상태 전이 기준) · 턴 실패 영수증이 구간 id 를 참조한다 — 구간을 정하는 자리가 하나여야 저장·화면·영수증이 같은 id 를 쓴다 · "두 번 일하지 말것" |
| T-06 | 피어 포트 F1 메서드(`turn.begin`·`turn.event`·`turn.failureEvent`·`turn.artifactEvent`·`turn.askAnswers`·`turn.commitUser`·`turn.end`)와 봉투·응답 뜻은 그대로, 이벤트 페이로드만 바꾼다. 백그라운드 기록 `provider.event` 는 4단계 | 범위를 페이로드로 묶는다 · 백그라운드 기록은 `BackgroundEvent` 와 함께 바뀐다 |
| T-07 | SQLite 없는 오라클: 같은 하네스 입력을 옛 길(기준 트리)과 새 길로 흘려 기록기의 DB 호출열을 대조한다(설계 턴이 기준 트리에서 뜬 골든). 단일 원천은 저장 페이로드의 `acp` 값이 처리기 client 가 받은 ACP 갱신과 같은 값·차례인지로 본다 | 사용자 PC 게이트는 better-sqlite3 가 Electron ABI 라 DB 시험을 돌리지 못한다 |
| T-08 | Work 응답 구간 id(2단계부터): 수명 기계(ACP 단일 생산자)가 running 에 들어갈 때 id 를 정해 그 구간의 `state_update`(running · 끝 idle)에 `_meta["com.orcinus-orca/segment"]` 로 싣는다(ADR-019 확장 규칙). 저장·화면·실패 영수증이 그 값을 쓴다 | 사용자 결정(지금 원리 + ACP 확장) · ACP 에는 구간 이름표가 없다 |

## 4. 1단계 저장 대응

기록기가 처리하는 옛 이벤트마다 — 짝 ACP 갱신(원천) · 세션 이벤트 · `oo` 필드 · 기록기 동작. 갱신 종류·`_meta` 는 0351 design §5 의 대응 그대로다.

| 옛 이벤트 | 짝 ACP 갱신 | 세션 이벤트 | `oo` | 기록기 동작(지금과 같은 DB 행) |
|---|---|---|---|---|
| `session.updated` | 없음 | `session.info`(ACP 없음) | 세션 패치(백엔드·프로젝트·작업 폴더·worktree·도구 목록 등) | 세션 행 · preview · 제목 · lineage · 보류한 계획 호출 |
| `message.completed` | `agent_message`(`nativeMessageId`) — 채널 또는 하위 세션 | `session.message` | 메시지 묶음 키 | 글 파트 · preview(하위 세션이 아니면) |
| `message.reasoning` | `agent_thought`(`nativeMessageId` · `signature`) | `session.message` | 메시지 묶음 키 | 생각 파트 |
| `message.delta` · `message.reasoning.delta` | `agent_message_chunk` · `agent_thought_chunk` | `session.message` | 메시지 묶음 키 | 기록 안 함(지금과 같음) |
| `tool.call.started` | `tool_call_update` in_progress(`rawInput` · `providerTool` · `editPreview`) | `session.tool` | 메시지 묶음 키 | 도구 호출 파트(ExitPlanMode 계획 입력 교정 포함) |
| `tool.call.completed` | `tool_call_update` 끝 상태(`rawOutput` · `durationMs` · `subagentMeta` · `structuredOutput` · `nonExecution`) | `session.tool` | 메시지 묶음 키(시작 키) · 오류 여부(끝 상태 cancelled 만) · 질문 답 — 짝이 없으면(처리기 정착) ACP 없이 정착 결과 | 도구 결과 upsert · 산출물 연결(확인 참조는 저장 응답) |
| `permission.requested`(계획 검토) | 없음(처리기 요청) | `session.permission`(ACP 없음) | 계획 입력 | 계획 입력 |
| `output.captured` | 확장 `_com.orcinus-orca/output_captured`(`acp` 로 싣지 않음) | `artifact.published`(ACP 없음) | 메시지 묶음 키 · 도구 호출 · 출판 id(확인 전) | 출력 연결(확인 참조는 저장 응답) |
| `error`(턴 안, 영수증) | 없음(처리기가 분류 · 영수증) | `session.state`(ACP 없음, `turn.failureEvent`) | 메시지 묶음 키 · 분류된 오류 · 실패 영수증 | 실패 기록 |
| `telemetry` | `usage_update`(`usage`) · 짝 없는 `state_update` idle(끝 사유) | `session.state` | — | 사용량 집계 → idle 에서 턴 마감(진행 중 어시스턴트 메시지 닫기) |
| `session.compacted` | `compaction_update` completed(`trigger` · `preTokens` · `postTokens`) | `session.compaction` | 메시지 묶음 키 | 압축 경계 파트 |
| `subagent.task` | 부모 `subagent_update`(`task`) · 하위 `state_update` | `session.task` · `session.state`(하위) + 정착 알림이면 ACP 없는 `session.task` | 메시지 묶음 키 · 정착 알림(처리기가 정한 백그라운드 정착) | 정착한 백그라운드 알림 파트 |
| `response.boundary` | 없음(처리기가 정함) | `session.state`(ACP 없음) | 메시지 묶음 키 · 응답 구간 | 구간 조각(Work) — 2단계부터 running·idle 갱신의 세션 이벤트에 탄다 |
| 처리기·창 이벤트(`input.echo` · `message.queued` 등) | — | 보내지 않음 | — | 기록 안 함(지금과 같음) |

## 5. 차례와 수명

- 한 하네스 신호 묶음의 갱신 차례는 running·삽입 → 내용 → 끝이다(0351 S-04). 저장 송신은 이 차례대로 세션 이벤트를 보낸다.
- 짝이 있는 세션 이벤트의 메시지 묶음 키는 그 원천 옛 이벤트에 송신기가 매긴 키다. 원천이 중계되지 않는 이벤트(조정자가 흡수)면 지금 턴의 키다.
- 데이터 호스트를 잃거나 저장이 실패한 턴의 처리(`turn.persistFailed` · 피어 포트 닫힘)는 그대로다.

## 6. 단계 사이의 알려진 차이

| 차이 | 생기는 단계 | 닫는 단계 |
|---|---|---|
| 저장 페이로드의 `acp` 갱신 id 와 화면 중계의 옛 이벤트 id 가 다르다(id 가 다른 두 표현) | 1단계 | 2단계 |
| Work 응답 구간의 기준이 아직 지금 기준(요청마다)이다 — 화면·DB·실패 영수증은 서로 같다 | 1단계 | 2단계(상태 전이 기준, T-05) |
| 송신기가 내는 세션 이벤트에 처리기가 아직 읽지 않는 `session.info`(ACP `session_info_update`) 하나가 더 생기고, 실행 안 됨의 오류 여부가 `oo.isError` 와 `_meta` isError 둘에 산다 — DB 호출열 · 화면 대화는 같다 | 4단계 0362 | 4단계 0364(0362 D-033) |

## 7. 출처

- ACP v2: prompt-lifecycle · tool-calls · subagents(https://agentclientprotocol.com/protocol/v2/, 2026-12-15 읽음) · SDK `@agentclientprotocol/sdk` 2.15.0 v2 진입점.
- [ADR-015](../../decisions/015-acp-v2-session-protocol.md) 결정 4·5 · [ADR-016](../../decisions/016-session-publisher.md) · [ADR-026](../../decisions/026-acp-sdk-adoption.md) · [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) §6·§8·§10·§11 · [0351 design](../0351-acp-content-updates/design.md) §5 · [0358 plan](../0358-acp-sdk-adoption/plan.md) D-005.

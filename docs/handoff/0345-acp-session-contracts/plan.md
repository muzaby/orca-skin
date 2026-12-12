# Plan — 0345-acp-session-contracts

> 재설계 시리즈 H1. 프로토콜 계층 결정(ADR-015)과, 이후 handoff가 구현할 계약 타입 — 에이전트 포트의 ACP v2 값,
> 호스트 간 세션 이벤트 이름과 ACP 동봉 규칙, 옛 이벤트 종류의 퇴역 대응표 — 을 고정한다. 앱 동작은 바꾸지 않는다.
> 시리즈 전체의 배경·모델·결정 현황은 [ACP v2 재설계 기획안](acp-v2-redesign.md)이 설명한다(맥락 문서 — 이 plan이 정본).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0345-acp-session-contracts` |
| 작성자 | Claude Code |
| 일자 | 2026-12-11 |
| 매핑 | 재설계 시리즈 H1 — [보드](../INDEX.md) `## 새 handoff 후보`의 H1 행을 승격 |
| 상태 | READY — V1 + ΔV1([§19-A](#19-a-δv1--구현-r1-plan_gap-정정), 구현 r1 PLAN_GAP ×1 정정 · 2026-12-11) |
| V mode | `Baseline V`(V1) + `Delta V`(ΔV1) |
| 기준 V | `none` |
| 이번 V revision | `ΔV1` — 목록 B·C의 검사 보조 타입이 형식 매개변수를 본문에서 쓴다 · VP-04에 eslint(`--max-warnings 0`) · 보호 시험 3파일 prettier 형식(원본·사본) |
| 유효 V | `V1 + ΔV1` |
| gate | `gate.json` · 보호 시험 `tests/` · 시간 예산 600초(사용자 PC) — ΔV1 모사 실측 220초(§19-A) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: `NormalizedEvent` 하나가 어댑터 출력과 호스트 간 계약(창 `app/src/shared/ipc.ts:547` · 저장 `app/src/data/app/data-host/persistence-receiver.ts:96`)을 겸하고, 턴은 요청마다 연 구간의 타이밍으로 추정한다(오귀속 가드 `app/src/agent/features/chat/post-turn.ts:1-5`). 사용자는 이 구조를 ACP v2 세션 모델로 다시 설계해 H1~H8로 진행하기로 했다(2026-12-11).
- 완료 후 달라지는 것: ADR-015가 계층 결정을 갖고, 세 타입 자리(`app/src/shared/acp/v2.ts` · `app/src/shared/session-events.ts` · `app/src/shared/ipc.ts`의 `RetiredEventSuccessors`)가 컴파일로 강제되는 계약이 된다. 앱 동작·채널·저장은 그대로다.
- 성공 한 문장: H2~H5 구현자가 "어느 ACP 값이 에이전트 포트를 지나 어느 세션 이벤트로 가는가"를 ADR-015와 타입에서 읽고, 계약과 어긋나면 컴파일이 막는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | HAL3 기반 개선은 폐기하고 ACP v2 프로토콜을 기준으로 다시 설계한다 | 라이브 세션 2026-12-11 |
| 명시 요구 | 어댑터가 하네스 입출력을 양방향으로 맡는다. data host·renderer는 ACP client가 아니고, 하네스(에이전트 추상)의 출력이 ACP v2다 | 같음 |
| 명시 요구 | 호스트 간 통신 규약과 ACP v2를 구분한다 — 호스트 간 구조체에 ACP 값이 동봉될 수 있지만 주 이벤트가 되어서는 안 된다 | 같음 |
| 명시 요구 | 표기는 산문 "Orcinus orca", 코드 `oo` | 같음 |
| 명시 요구 | 작업을 먼저 합의하고 handoff로 전개한다 — H1~H8 합의, H1 = ADR·계약 타입(동작 변화 없음) | 같음 · 보드 커밋 `19af00f1` |
| 명시 요구 | H1 세 결정: ACP 타입은 쓰는 부분만 `src/shared/acp/`에 버전 고정·새 의존성 없음 / NormalizedEvent 퇴역(`app/src/AGENTS.md:85`·`provider-runtime.md` 함께) / 호스트 간 이벤트 이름은 재설계 문서 초안에서 출발해 이 plan에서 확정 | 같음("네, 권장안대로") |
| 추론 의도 | 이름·계약처럼 되돌리기 비싼 것을 동작 변경(H4·H5) 전에 고정해 재작업을 줄인다 — 추론 | 재설계 문서 §handoff 시리즈 안 1단계 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | HAL3 기반 설계(요청 번호 순번·완료 result 순서 규칙·'이어짐' 턴)를 폐기하고 ACP v2 세션 모델을 기준으로 삼는다 | 하네스 자체 입력·합친 입력·턴 뒤 백그라운드를 삽입 id와 세션 상태로 표현한다 | 사용자 2026-12-11 | ACTIVE | — |
| D-002 | 하네스 어댑터는 ACP v2 agent 포트로 하네스 입출력을 양방향으로 맡는다(입력 prompt·cancel·승인 응답·설정 / 출력 삽입 messageId·상태·메시지·도구 호출·승인 요청). 세션 처리기는 ACP v2 client 쪽이고 어댑터 포트만 부른다 | "어댑터가 입출력을 맡아야 한다" | 사용자 2026-12-11 | ACTIVE | — |
| D-003 | ACP v2는 에이전트 호스트 안 에이전트 포트에서만 주 규약이다. 창·피어·셸 포트는 Orcinus orca 규약이고 ACP 값은 필드로만 싣는다 | renderer·data host는 ACP client가 아니다. ACP 값이 주 이벤트가 되면 안 된다 | 사용자 2026-12-11 | ACTIVE | — |
| D-004 | 산문은 "Orcinus orca", 코드 식별자는 `oo`이고 "Orca"를 쓰지 않는다 | — | 사용자 2026-12-11 | ACTIVE | — |
| D-005 | 작업은 H1~H8과 보류 2건이다. H1 = ADR + 계약 타입, 동작 변화 없음 | 합의 후 handoff로 전개 | 사용자 2026-12-11 · 보드 `19af00f1` | ACTIVE | — |
| D-006 | ACP v2 타입은 쓰는 부분만 `src/shared/acp/`에 옮기고 원문 URL·읽은 날짜로 고정한다. 새 의존성은 없다 | ACP 값이 호스트 간 메시지의 필드로 renderer까지 간다 · v2는 preview | 사용자 "권장안대로" | ACTIVE | — |
| D-007 | NormalizedEvent는 퇴역한다 — 어댑터 출력은 에이전트 포트(ACP v2), 호스트 간은 세션 이벤트. `app/src/AGENTS.md:85` 이름 유지 규칙과 `provider-runtime.md`를 함께 고친다 | 정규화 역할이 사라진다 · 같은 사실을 두 어휘로 두 번 바꾸지 않는다 | 사용자 "권장안대로" | ACTIVE | — |
| D-008 | 호스트 간 이벤트 이름은 재설계 문서 초안에서 출발해 이 plan에서 확정한다 | — | 사용자 "권장안대로" | ACTIVE | — |
| D-009 | 이름은 초안의 열다섯을 그대로 확정한다(§5 표 A). 셸 수명 이름은 이 목록 밖이다 | D-003의 "개념별 Orcinus orca 이름 + ACP 값은 필드"를 그대로 따른다 | 설계(D-008 위임) | ACTIVE | — |
| D-010 | ACP 부분집합 규칙: 쓰는 메서드·갱신 종류만 옮기고(§5 표 C), 옮긴 객체는 스키마 필드를 이름·선택·null 허용까지 그대로 둔다. 열린 가지(`other`·`unknown`)는 옮기지 않되 ToolKind `'other'`는 스키마의 기본 종류라 둔다. 스키마의 1개 이상 배열은 비지 않은 튜플이고 런타임 코드는 없다 | Orcinus orca는 ACP 값을 만들기만 하고 밖에서 받아 해석하지 않는다(ACP 실제 전송은 보류 행) | 설계(D-006 구체화) | ACTIVE | — |
| D-011 | 동봉 규칙: 호스트 간 이벤트는 포트가 낸 ACP 값을 고치지 않고 필드로 싣는다. 이벤트별 ACP 값은 §5 표 B이고, 포트의 모든 갱신 종류는 어느 이벤트엔가 실리며, 이름은 ACP 갱신 종류·메서드와 겹치지 않는다. 도구 호출은 세션의 앞일이면 `session.tool`, 백그라운드 일이면 `session.task`다 | 모양을 바꾸지 않으면 포트와 호스트 사이 변환이 없다. 겹치지 않으면 ACP 값이 주 종류가 되지 않는다(D-003) | 설계 | ACTIVE | — |
| D-012 | 퇴역 대응표: 에이전트 호스트가 지금 창·데이터 호스트로 내는 이벤트 종류 전부(§5 표 D)의 후속 세션 이벤트를 `RetiredEventSuccessors`(`app/src/shared/ipc.ts`)로 둔다. 재설계 문서와 다른 칸은 `background.snapshot` → `session.state` 하나다(문서는 `session.task`) | ACP v2는 백그라운드 목록을 `state_update.background`에 싣고 D-011은 그 값을 고치지 않는다 | 설계 | ACTIVE | — |
| D-013 | 새 계약 파일은 대응표가 `session-events.ts`를, `session-events.ts`가 `acp/v2.ts`를 type-only로 참조해 배치 규칙 (m)에서 공용 자리를 얻는다. 검사기 규칙과 미도달 등록 종류는 바꾸지 않는다 | 참조 없는 공용 타입 파일은 (m) 위반이다(§8 실측). 대응표는 NormalizedEvent의 퇴역 기록이라 그 옆이 제자리다 | 설계 | ACTIVE | — |
| D-014 | H1은 이름·동봉 표·퇴역 대응·확장 이름 규칙까지 고정한다. 이벤트별 Orcinus orca 고유 필드와 채널 전환은 H5, 하네스 신호 ↔ ACP 값 대응·확장 이름 각각·포트 메서드 묶음(인터페이스)은 H3가 정한다 | 하위 에이전트를 ACP 하위 세션으로 낼지, AskUserQuestion이 권한 요청인지 `elicitation/create`인지, 모델·권한 모드를 설정 옵션으로 낼지가 H3 실측에 달렸다 | 설계 | ACTIVE | — |
| D-015 | ACP 확장 이름: `_meta` 키는 `com.orcinus-orca/<이름>`, 사용자 정의 메서드·알림·갱신 종류·열거 값은 `_com.orcinus-orca/<이름>`이다 | ACP 확장 규칙(사용자 정의 값은 `_`로 시작 · 키는 역 DNS 접두) · 앱 id `com.orcinus-orca.app`(`electron-builder.yml:1`) | 설계 | ACTIVE | — |
| D-016 | ADR-012 결정 5(턴 이벤트에 순번을 두지 않는다)는 유지한다. ADR-012 머리에 ADR-015와의 관계 한 줄을 둔다 | ACP v2에도 턴 id가 없고, 호스트 간 순서·수명 보장은 호스트 규약이 갖는다 | 재설계 문서(사용자 검토) | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001~D-016(Baseline).
- 변경된 결정: 없음.
- 기존 ACTIVE 중 이번 턴에 언급되지 않았지만 유지되는 결정: 해당 없음(첫 턴).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-006·D-010 ↔ AC2 · D-003·D-009·D-011 ↔ AC3 · D-007·D-012 ↔ AC1·AC4 · D-013 ↔ AC5 · D-005 ↔ AC6 · D-015·D-016 ↔ AC1 · D-014 ↔ §6 비범위.
- ΔV1(2026-12-11, 구현 r1 PLAN_GAP 정정): 결정 추가·변경 0. `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-013 ↔ AC5(ΔV1: lint 포함) · D-010·D-011·D-012 ↔ AC2~AC4(목록 B·C 정정 뒤 시험 그대로 통과, §19-A).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 — 계약을 먼저 고정하고 원인(타이밍 귀속)은 H4가 고친다 | 오귀속 가드 `app/src/agent/features/chat/post-turn.ts:1-5`(0143) |
| 이미 기존 코드가 충족하는가 | 아니오 — ACP 타입·세션 이벤트 이름이 코드에 없다 | `rg "AcpSessionUpdate\|SessionEventType\|RetiredEventSuccessors" app/src` → 0 |
| 더 작은 해법이 있는가 | ADR만 쓰는 안은 기각 — 이름·동봉 규칙을 컴파일이 막지 않으면 H3·H5가 ADR과 어긋나도 모른다. 미도달 등록 종류를 더하는 안도 기각 — 검사기 정책을 바꿔야 하고 대응표의 type-only 참조로 충분하다(D-013) | §8 실측 |
| 선행 자료의 주장을 코드와 대조했는가 | 재설계 문서의 "확인 필요" 셋을 1차 스키마로 닫았다 — 확장은 `_` 접두, 권한 모드는 설정 옵션 category `mode`, 도구 철회는 ToolCallStatus `cancelled`. 문서와 다른 칸은 하나다(D-012) | §8 외부 표 |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | `app/src/AGENTS.md:85` 이름 유지 규칙은 D-007로 바꾼다. ADR-012 결정 5는 유지한다(D-016). ADR-014(hook 관찰)와는 무관하다 | `app/src/AGENTS.md:85` · `docs/decisions/012-execution-contexts.md:20-21` |

- 사용자에게 올릴 결정: 없음 — D-009·D-012(문서와 다른 칸)·D-014(경계)는 설계 결정으로 적고 READY 보고에 올린다.
- 코드 조사로 닫은 사실: 옛 이벤트 종류 35(§8 전수) · 참조 없는 공용 타입 파일의 (m) 위반 · 공용 시험의 읽기 경계(§8).

## 5. 동작 / 사용자 흐름

비UI 작업이다. 관측자는 H2~H5의 구현자·검증자이고, 앱 사용자에게 보이는 변화는 없다.

```text
[H3·H5 구현자가 계약을 읽는다]
  → ADR-015: 계층 결정 · 옛 종류의 후속과 사유
  → app/src/shared/acp/v2.ts(포트 값) · session-events.ts(이름·동봉 표) · ipc.ts(RetiredEventSuccessors)
  → 값을 만들거나 옮긴다
  ↘ 스키마와 어긋난 값 · 없는 이름 · 표 밖의 ACP 값 · 칸이 빠진 옛 종류 → 컴파일 오류(npm run typecheck · 계약 시험)
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 앱 실행·채팅·저장 | 그대로 — 새 파일은 타입만 내고 런타임 경로가 부르지 않는다 | 화면·채널·DB 변화 없음 |
| 후속 handoff가 옛 이벤트 종류를 더하거나 지운다 | 대응표의 빠짐·남음 검사 | 그 종류의 후속 칸을 정할 때까지 컴파일 오류 |
| 후속 handoff가 포트에 ACP 갱신 종류를 더한다 | 동봉 표의 실림 검사 | 그 종류를 실을 세션 이벤트를 정할 때까지 컴파일 오류 |
| 세션 이벤트 이름을 ACP 갱신 종류·메서드와 같게 짓는다 | 겹침 검사 | 컴파일 오류 |

### 파생 UX / 엣지케이스

- loading / empty / error · cancel / retry / close / restart · concurrency: 해당 없음 — 런타임 경로가 바뀌지 않는다.
- 외부환경/폐쇄망: 새 의존성이 없다(D-006). ACP v2 원문은 이 plan과 `acp/v2.ts` 머리에 고정한다.

### 계약 표 — AC2~AC4가 잠그는 관측 결과

**표 A — 세션 이벤트 이름(`SessionEventType`)**

| 이름 | 맡는 사실 |
|---|---|
| `session.message` | 사용자·어시스턴트 메시지와 생각(조각·완성), 하네스가 스스로 넣은 입력 |
| `session.tool` | 세션 앞일의 도구 호출 생성·진행·결과·철회 |
| `session.state` | 세션 상태(running·requires_action·idle·unknown + stopReason·오류)·백그라운드 목록·사용량 |
| `session.permission` | 승인 요청과 응답 |
| `session.task` | 하위 에이전트·터미널 작업과 백그라운드 일의 도구 호출 |
| `session.info` | 세션 정보·설정 옵션과 Orcinus orca 세션 패치(프로젝트·worktree 등) |
| `session.compaction` | 압축 진행·요약 |
| `session.notice` | 재시도 안내 같은 알림 |
| `session.schedules` | 예약 깨우기 목록 |
| `session.activity` | 세션 활동(대기열 수·수신 대기) |
| `prompt.queued` | Orcinus orca 대기열에 보류된 prompt |
| `prompt.accepted` | 하네스가 prompt를 삽입했다(messageId) |
| `prompt.cancelled` | 삽입 전에 취소된 prompt |
| `artifact.published` | 산출물 게시 |
| `worktree.progress` | 새 세션의 worktree 준비 진행 |

**표 B — 이벤트별로 실을 수 있는 ACP 값(`SessionEventAcpValues`, 포트가 낸 모양 그대로)**

| 이벤트 | ACP 값 |
|---|---|
| `session.message` | `user_message` · `agent_message` · `agent_message_chunk` · `agent_thought` · `agent_thought_chunk` |
| `session.tool` | `tool_call_update` · `tool_call_content_chunk` |
| `session.state` | `state_update` · `usage_update` |
| `session.permission` | `session/request_permission` 요청 · 응답 |
| `session.task` | `subagent_update` · `terminal_update` · `terminal_output_chunk` · `tool_call_update` · `tool_call_content_chunk` |
| `session.info` | `session_info_update` · `config_option_update` |
| `session.compaction` | `compaction_update` · `compaction_summary_chunk` |
| `session.notice` | `notice` |
| `prompt.queued` | `session/prompt` 요청의 `prompt`(내용 블록 배열) — 새 세션은 sessionId가 아직 없어 요청 전체가 아니다 |
| `prompt.accepted` | `session/prompt` 응답(messageId) |
| `session.schedules` · `session.activity` · `prompt.cancelled` · `artifact.published` · `worktree.progress` | 없음 — Orcinus orca 고유 |

**표 C — ACP v2 부분집합(`app/src/shared/acp/v2.ts`)**

| 묶음 | 옮기는 것 |
|---|---|
| 메서드 | `session/prompt` · `session/cancel` · `session/request_permission` · `session/set_config_option` · `session/update` |
| 갱신 종류 | 표 B의 갱신 종류 17개 |
| 값 타입 | 내용 블록(text·image·resource_link·resource) · 도구 호출(종류·상태·내용 content·diff·terminal·session·위치·취소 능력) · 세션 상태(running·requires_action·unknown·idle + stopReason·error·background) · 설정 옵션(select·boolean) · 권한(선택지·대상·결과) · JSON-RPC 오류 · 요청 취소 코드 -32800 |
| 옮기지 않는 것 | 나머지 갱신 종류(`plan_update`·`plan_removed`·`available_commands_update`·`replay_complete`·`session_message(_chunk)`·`user_message_chunk`) · audio 내용 · 열린 가지 · 초기화·인증·elicitation·파일·터미널 메서드 |

**표 D — 퇴역 대응표(`RetiredEventSuccessors`)** — 후속이 없는 종류의 사유는 ADR-015 표에 같은 문장으로 둔다.

| 옛 종류(정의 자리) | 후속 세션 이벤트 | 후속이 없을 때 사유 |
|---|---|---|
| `response.boundary`(ipc) | 없음 | Work 표시 구간은 세션 상태 전이와 `user_message`의 자리로 나타낸다 |
| `session.updated`(ipc) | `session.info` | |
| `worktree.preparing`(ipc) | `worktree.progress` | |
| `message.delta` · `message.completed` · `message.reasoning` · `message.reasoning.delta`(ipc) | `session.message` | |
| `message.queued`(ipc) | `prompt.queued` | |
| `input.echo`(ipc) | 없음 | 어댑터 안의 삽입 판정 재료라 포트 밖으로 나가지 않는다 |
| `input.received`(ipc) | `session.message` | |
| `session.schedules`(ipc) | `session.schedules` | |
| `message.committed`(ipc) | `session.message` · `prompt.accepted` | |
| `message.cancelled`(ipc) | `prompt.cancelled` | |
| `message.submitted`(ipc) | 없음 | 삽입 전 prompt는 언제든 취소할 수 있어 "전달됨" 상태가 없다 |
| `chat.activity`(ipc) | `session.activity` | |
| `session.compacted`(ipc) | `session.compaction` | |
| `tool.call.started` · `tool.call.completed` · `tool.call.retracted`(ipc) | `session.tool` | |
| `artifact.published` · `output.captured`(ipc) | `artifact.published` | |
| `subagent.task`(ipc) | `session.task` | |
| `telemetry` · `error` · `turn.aborted`(ipc) | `session.state` | |
| `turn.retrying`(ipc) | `session.notice` | |
| `turn.ended`(ipc) | 없음 | Stop hook 신호는 idle 전이가 대신한다 |
| `permission.requested` · `permission.resolved`(ipc) | `session.permission` | |
| `background.task` · `background.call` · `background.control`(background-task) | `session.task` | |
| `background.snapshot` · `background.connection`(background-task) | `session.state` | |
| `provider.message`(background-task) | 없음 | 원본 보존은 저장 규약의 기록이고 창으로 가지 않는다 |

## 6. 범위 / 비범위

- **범위**: ADR-015 · `app/src/shared/acp/v2.ts` · `app/src/shared/session-events.ts` · `app/src/shared/ipc.ts`의 import 2줄과 퇴역 대응표 · 문서(decisions README · `docs/INDEX.md` · ADR-012 머리 · `app/src/AGENTS.md` 네이밍 · provider-runtime §2 · IPC_CONTRACT §3 · GLOSSARY) · 보호 시험 3개 · 정책 시험 등록 1건.
- **비범위**: 어댑터·세션 처리기·발행기·창·데이터 호스트 코드, 채널·저장 형식, 이벤트별 Orcinus orca 고유 필드(H5), 하네스 신호 ↔ ACP 값 대응(H3), 셸 수명 이벤트 이름, NormalizedEvent 소비 코드(42파일, H5).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 이벤트별 Orcinus orca 고유 필드·채널 전환 | **예 — 공개 계약** | H5가 정한다(D-014). 동봉 표가 ACP 쪽을 미리 묶는다 |
| 하네스 신호 ↔ ACP 값 대응 · 확장 이름 각각 · 포트 메서드 묶음 | **예 — 이름** | H3(D-014). 확장 이름은 D-015 규칙 안에서 짓는다 |
| 실행 중 prompt 정책(보류만/조향) · 즉시 보내기 | 아니오 | H4 전 사용자 결정(보드 H4 행) |
| 구간(running→idle) id를 어디까지 싣는가 | 아니오 | H4·H5 |
| 저장된 `response_boundary` 조각 처리 | **예 — 저장 형식** | H5 전 사용자 결정(보드 H5 행) |
| 백그라운드 저장 뒤 공개(D10 철회) | 아니오 | H2 |
| 셸 수명 이벤트 이름 | **예 — 이름** | H5 전 사용자 결정(보드 H5 행) |
| ACP 실제 전송 채택 · 경계 어댑터 코드 배치 | 아니오 | 보드 보류 행 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 구현 후 트리 When 문서를 읽는다 Then ① ADR-015(`docs/decisions/015-acp-v2-session-protocol.md`)가 `## 결정`·`## 포기한 것`·`## invariant`, 세 계약 파일 경로, ADR-012·이 plan 링크, 원문 주소·`2026-12-11`, 확장 접두 둘, 후속 없는 다섯 종류를 갖는다 ② README 표·`docs/INDEX.md`·ADR-012 머리·`app/src/AGENTS.md` 네이밍·provider-runtime §2·IPC_CONTRACT §3·GLOSSARY 세 행이 ADR-015와 새 계약을 가리킨다 ③ 옛 문장 "`SessionAdapter` · `NormalizedEvent` · `adapters/` 이름은 유지"가 없고 ADR-012 결정 5 본문은 그대로다 | `tests/session-protocol-docs.test.ts` → `app/scripts/policy/session-protocol-docs.test.ts` | 에이전트 세션의 진입 경로(`app/src/AGENTS.md` · `docs/INDEX.md` 라우팅) → ADR-015 → 계약 파일 |
| AR-01 | IT-01 / AC2 | Given `acp/v2.ts` When 스키마 모양의 값(메서드 11·갱신 23)과 어긋난 값(16)을 대입한다 Then 앞은 통과하고 뒤는 막힌다. 닫힌 목록 12개(메서드·갱신 종류·stopReason·상태·도구 상태·도구 종류·선택지 종류·내용 종류·도구 내용 종류·백그라운드 종류·설정 범주·취소 코드)가 표 C와 같다. 머리 주석이 원문 주소·`2026-12-11`·`protocolVersion 2`를 적고, 변환 출력이 `export {};`뿐이다 | `tests/acp-v2-contract.test.ts` → `app/src/shared/acp/v2.contract.test.ts` | H3 어댑터가 만드는 포트 값 · `session-events.ts`의 동봉 표가 참조 |
| AR-02 | IT-02 / AC3 | Given `session-events.ts` When 컴파일한다 Then `SessionEventType`이 표 A의 열다섯과 같고, `SessionEventAcpValues`의 칸 열다섯이 표 B와 같으며, 포트의 모든 갱신 종류가 어느 칸엔가 실리고, 이름이 ACP 갱신 종류·메서드와 겹치지 않는다. 표가 이를 어기면 선언 자리에서 컴파일 오류가 난다 | `tests/session-events-contract.test.ts` → `app/src/shared/session-events.contract.test.ts` | H5 호스트 간 이벤트 페이로드가 따를 표 |
| AR-02 | IT-02 / AC4 | Given `ipc.ts` When 컴파일한다 Then `RetiredEventSuccessors`의 키가 `NormalizedEvent`·`BackgroundEvent`·`ProviderMessageEvent`의 종류 전부(35)와 같고 칸이 표 D와 같다. 칸이 빠지거나 남으면 선언 자리에서 컴파일 오류가 난다 | 위와 같은 파일 | H5가 옛 종류를 지울 때의 대조표 |
| AR-03 | IT-03 / AC5 | Given 구현 후 트리 When `check-ui-thread` · `check-doc-inventory --check` · `check-product-naming`을 돈다 Then 모두 통과한다 — 새 공용 파일이 대응표의 type-only 참조로 공용 자리를 얻고(m), 문서 시험이 `ALLOWED.n.policy`에 등록되며(n), 새 문서 링크가 풀리고, 이름 표기가 규칙을 지킨다 | 명령 pair(§19 VP-04) | CI 게이트(`ci.yml`)와 같은 검사 |
| AR-01·AR-02 | IT-01·IT-02 / AC6 | Given 구현 후 트리 When 새 파일과 `ipc.ts`를 변환한다 Then 새 파일은 `export {};`뿐이고 `ipc.ts` 출력은 `session-events`·`background-task`·`RetiredEventSuccessors`를 부르지 않는다. 변경 파일은 §18 목록 밖에 없다 | IT-01·IT-02의 변환 사례 · 검증자 diff 점검 | 창(preload·renderer)·세 호스트가 import하는 `ipc.ts` |
| AR-03 (ΔV1) | IT-03 / AC5 정정(ΔV1) | Given 구현 후 트리 When VP-04 명령을 돈다 Then AC5의 세 검사에 더해 eslint(`--max-warnings 0`)가 새 파일 둘·`ipc.ts`·보호 사본 3개에서 오류·경고 0이다 — `ci.yml` lint 단계의 오류(r1: `no-unused-vars` 6)가 게이트에서 먼저 드러난다 | 명령 pair(§19 VP-04, ΔV1 명령) | CI 게이트(`ci.yml` lint) |

### AC 검증 주의사항

- 기존 테스트 재사용: 없음 — 새 계약이라 새 시험이다. 컴파일 시험 방식은 `app/scripts/policy/managed-mcp-document-contract.test.ts:34-58`(가상 파일 + `ts.createProgram`)을 따른다.
- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 세 원본을 사본 위치에 복사 → `node node_modules/vitest/vitest.mjs run …` → 12건 모두 실패(계약 파일·문서 없음) → 사본 삭제. 같은 시험이 §11 목록대로 만든 시제품에서는 12건 통과했고, 시제품은 지웠다.
- 사람 실기 항목: 없음.
- N회/총량 기준: 대응표 키 35 = `NormalizedEvent` 29 + `BackgroundEvent` 5 + `ProviderMessageEvent` 1(§8 전수) — IT-02의 keyof 단언이 같은 합을 컴파일러로 다시 센다.
- 총량/0건 기준: AC6의 "런타임 코드 0"은 새 파일 두 개에만 건다. `ipc.ts`는 기존 런타임 코드가 있어 "새 파일을 부르지 않는다"는 양성 단언(변환 출력 문자열)과 짝짓는다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 계약을 다룬 기존 V가 없다.
- 기준 V 상속 근거: 없음.
- `SUPERSEDED`로 분해한 pair의 AC·시험 이관: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 — 결정 기록·규칙·현재 상태 문서 | NEW | — |
| AR-01 | AR | §5 표 C · §10 — 에이전트 포트 값(ACP v2 부분집합) | NEW | — |
| AR-02 | AR | §5 표 A·B·D · §10 — 세션 이벤트 이름·동봉 표·퇴역 대응표 | NEW | — |
| AR-03 | AR | 실행 주체 배치·시험 경계·문서 인벤토리·이름 표기 가드 | INHERITED | `app/scripts/ui-thread-rules.mjs` (m)(n) · `check-doc-inventory.mjs` · `check-product-naming.mjs` @`19af00f1` |

SD·MD 노드는 없다 — 수명주기와 런타임 모듈이 바뀌지 않고, 타입 불변식은 AR 노드의 IT 컴파일 시험이 잠근다.

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | `app/src/AGENTS.md` 네이밍 · `docs/INDEX.md` → ADR-015 → `docs/decisions/README.md` · ADR-012 머리 · provider-runtime §2 · IPC_CONTRACT §3 · GLOSSARY | `tests/session-protocol-docs.test.ts` | — | T3 |
| VP-02 | AR-01 ↔ IT-01 | REQUIRED | ACP v2 스키마(2026-12-11) → `app/src/shared/acp/v2.ts` → `session-events.ts` 동봉 표(type-only) | `tests/acp-v2-contract.test.ts` | A1 | T1 |
| VP-03 | AR-02 ↔ IT-02 | REQUIRED | `ipc.ts` `NormalizedEvent` · `background-task.ts` 옛 종류 → `ipc.ts` `RetiredEventSuccessors` → `session-events.ts` `SessionEventType`·`SessionEventAcpValues` → `acp/v2.ts` | `tests/session-events-contract.test.ts` | A2 · A3 | T2 |
| VP-04 | AR-03 ↔ IT-03 | REGRESSION | `ipc.ts`(창·노드가 값으로 import) —type-only→ `session-events.ts` —type-only→ `acp/v2.ts`(규칙 (m) P5) · 시험 자리 (n) · 문서 링크 | 명령 `check-ui-thread && check-doc-inventory --check && check-product-naming` | — | T3 |
| VP-04 (ΔV1) | AR-03 ↔ IT-03 | REGRESSION | 위와 같음 + 새 파일 둘·`ipc.ts`·보호 사본 3 → eslint(`app/eslint.config.mjs:13` recommended) | 명령 `… && eslint --max-warnings 0 <파일 6>`(`gate.json`) | — | T3 |

pair의 시험·핵심 자리·작업은 `gate.json`과 같다(§19).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| `NormalizedEvent`는 인라인 28종과 `ChatActivitySnapshot` 1종의 union이다 | `app/src/shared/ipc.ts:547-829` · `:636` |
| 백그라운드 이벤트는 `BackgroundEvent` 5종과 `ProviderMessageEvent` 1종이다 | `app/src/shared/background-task.ts:63-98` · `:100-104` |
| `provider.message`는 창으로 가지 않고 읽기에서도 빠진다 — 저장 전용이다 | `app/src/agent/features/chat/background-controller.ts:81` · `app/src/data/infra/db/background-task-queries.ts:28` |
| 배치 규칙 (m)은 값 참조가 없는 파일을 참조하는 파일들의 주체로 놓고(P5), 공용·창 쪽이 섞이면 `shared`다 | `app/scripts/ui-thread-rules.mjs:97-98` · `:258-277` |
| 어디서도 참조하지 않는 파일은 `fork-extension`(→ data)·`tooling`(→ node) 등록으로만 자리를 얻는다 — 공용 자리 등록은 없다 | `app/scripts/ui-thread-rules.mjs:96` · `:279-302` |
| 실측: 참조 없는 `src/shared/acp/probe.ts` 하나로 `check-ui-thread` 1건 위반("(m) … 진입점에서 닿지 않고 ALLOWED.m.unreached 에 등록되지 않았다") | `node scripts/check-ui-thread.mjs`(2026-12-11, 시제품 삭제) |
| 실측: §11 시제품(대응표의 type-only 참조 사슬)에서 `check-ui-thread: OK` | 같음 |
| `import type`과 형식 지정자만 있는 import는 type-only 간선이다 | `app/scripts/check-ui-thread.mjs:126` |
| 공용 시험이 `src/AGENTS.md`를 읽거나 tsconfig `include`를 펼치면 실행 중 시험 경계 가드에 걸린다("`shared` 시험이 `src/AGENTS.md` 를 참조·읽는다" · "`src/agent` 를 참조·읽는다") | 시제품 실행 2026-12-11 · `docs/arch/execution-model.md` (n) |
| `scripts/policy/` 시험은 `ALLOWED.n.policy` 등록이 있어야 한다(등록 없으면 (n) 위반) | `app/scripts/ui-thread-rules.mjs:865-925` · 시제품 실행 |
| 문서 인벤토리는 `export type NormalizedEvent =` union만 센다 — 뒤에 둔 대응표는 수를 바꾸지 않는다 | `app/scripts/check-doc-inventory.mjs:168` · 시제품 `generated doc ok` |
| 저장소 타입 설정은 `noUnusedLocals`·`noUnusedParameters`가 켜져 있다 — 검사용 보조 타입은 쓰는 자리가 있어야 하고 `_` 접두 형식 매개변수는 걸리지 않는다 | `app/node_modules/@electron-toolkit/tsconfig/tsconfig.json` · 시제품 진단 0 |
| (ΔV1 정정) 위 행의 "`_` 접두 형식 매개변수는 걸리지 않는다"는 tsc에만 맞다. eslint `@typescript-eslint/no-unused-vars`(recommended, 무시 패턴 없음)는 쓰지 않는 형식 매개변수를 오류로 잡는다 — 검사 보조 타입은 매개변수를 본문에서 써야 한다 | `app/eslint.config.mjs:13` · r1 실측 오류 6(`session-events.ts:69-72` · `ipc.ts:880-881`) |
| `ipc.ts`는 sandbox preload도 import한다 — 추가는 type-only라 산출에 남지 않는다 | `app/src/shared/ipc.ts:1-2` · IT-02 변환 사례 |
| 앱 id는 `com.orcinus-orca.app`이다 | `electron-builder.yml:1` |
| 외부 SDK/API | 아래 표 — 1차 문서, 2026-12-11 읽음 |

| ACP v2 사실 | 출처 |
|---|---|
| `session/prompt` 응답은 `messageId`만 갖고 끝남은 `state_update`가 알린다 · `prompt`는 비지 않는다 · `idempotencyKey` 1~255자 | `https://agentclientprotocol.com/protocol/v2/schema.md#promptrequest` · `#promptresponse` |
| 권한 요청은 `title`·`options`(1개 이상)·`description?`·`subject?`(`tool_call`·`command`)이고 응답 결과는 `cancelled`·`selected` | `schema.md#requestpermissionrequest` · `#requestpermissionoutcome` |
| `session/set_config_option`의 `type`·`value`는 요청 객체에 펼친다 | `schema/v2/schema.json` `SetSessionConfigOptionRequest`(anyOf) |
| idle의 `stopReason`·`error`는 같은 객체에 펼치고 `error`는 `stopReason: 'error'`일 때만 싣는다 | `schema.json` `IdleStateUpdate` · `ErrorStopReason` |
| `ToolCallStatus`에 `paused`·`cancelled`가 있고, `tool_call` 갱신은 없다(생성도 `tool_call_update`) | `schema.md#toolcallstatus` · `#sessionupdate` |
| diff 내용은 `changes`(1개 이상)·`patch?`이다(v1의 path·oldText·newText가 아니다) | `schema.md#toolcallcontent` · `#diffchange` |
| 열린 가지 `other`는 catch-all이다. ToolKind만 `other`가 기본 종류이고 `unknown`이 catch-all이다 | `schema.json` `ToolKind` · `ToolCallStatus` · `StopReason` |
| 확장: `_meta` 키는 역 DNS 접두, 사용자 정의 메서드·알림·열거 값은 `_`로 시작한다 | `https://agentclientprotocol.com/protocol/v2/extensibility.md` |
| `elicitation/create`가 있다(능력 협상, 권한 요청과 별개) | `…/protocol/v2/elicitation.md` |
| 처음 보는 id의 갱신·조각도 엔티티를 만든다 — 메시지는 미리 알릴 필요가 없다 | `…/protocol/v2/prompt-lifecycle.md` Entity IDs |
| 스키마 페이지에 버전·날짜 표기가 없다 — protocolVersion 2와 읽은 날짜로 고정한다 | `…/protocol/v2/initialization.md` |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| `NormalizedEvent` 종류 | union 멤버(`ipc.ts:547-829`) | 29 | 대응표 칸 |
| `BackgroundEvent` 종류 | `background-task.ts:63-98` | 5 | 대응표 칸 |
| `ProviderMessageEvent` 종류 | `background-task.ts:100-104` | 1 | 대응표 칸(저장 전용) |
| 합 | 29 + 5 + 1 | 35 | `RetiredEventSuccessors` 키 = IT-02 keyof 단언 |
| `NormalizedEvent`를 import하는 production 파일 | `rg -l "\bNormalizedEvent\b" app/src -g '!*.test.*' -g '!*.testfixture.*'` | 42 | H5 범위 — H1은 건드리지 않는다 |
| 새 계약 이름의 기존 사용 | `rg "AcpSessionUpdate\|SessionEventType\|RetiredEventSuccessors" app/src` | 0 | 이름 충돌 없음 |
| `ALLOWED.n.policy` 등록 | `grep -c "file: 'scripts/policy/" app/scripts/ui-thread-rules.mjs` | 14 | 문서 시험 1건을 끝에 더한다 |

### 수치 / 전칭 표현 검산

- 재측정 수치: 35 · 42 · 14는 이번 턴에 다시 셌다(위 표 명령).
- 내역 합 = 총계: 29 + 5 + 1 = 35. 표 B의 갱신 종류는 5 + 2 + 2 + 5 + 2 + 2 + 1 = 19칸이고 `tool_call_update`·`tool_call_content_chunk`가 두 칸에 있어 서로 다른 종류는 17이다 = 표 C의 갱신 종류.
- "유일한 자리"(에이전트 포트만 ACP가 주 규약) 반례 검색: 현재 ACP 사용 0 — 이 계약이 첫 자리다.
- 문서 앵커 확인: `app/src/AGENTS.md:85` · `docs/decisions/012-execution-contexts.md:20-21` · `docs/arch/backend/provider-runtime.md:35` · `docs/IPC_CONTRACT.md:582` · `docs/GLOSSARY.md:15` · `docs/INDEX.md:32` · `docs/decisions/README.md:42` — 모두 있다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `AR-01`·`AR-02`·`AR-03`
- 현재 책임 소유자: `NormalizedEvent`(`app/src/shared/ipc.ts`)가 어댑터 출력과 창·저장 계약을 함께 맡는다.
- 현재 entry → flow → consumer: 하네스 SDK → `adapters/{claude,opencode}` 정규화 → `NormalizedEvent` → 턴 조정기·버스 → 창(`oo:chat:event`) · 데이터 호스트(`persistence-receiver.ts:96`).
- 현재 오류/취소/정리 경로: 턴은 요청 단위 구간의 타이밍으로 귀속하고 가드가 오귀속을 막는다(`post-turn.ts:1-5`).
- 문제의 구조적 제약: 정규화 어휘 하나가 두 경계를 겸해 ACP v2 모델로 옮길 목표 계약이 코드에 없다.

```text
harness SDK
  → adapters/{claude,opencode} map
  → NormalizedEvent (shared/ipc.ts)
  → TurnCoordinator · bus
  → 창 oo:chat:event · 데이터 호스트 persistence-receiver
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `AR-01`·`AR-02`·`AR-03`
- 변경 후 책임 소유자: 런타임은 AS-IS와 같다. 계약은 `acp/v2.ts`(포트 값)·`session-events.ts`(호스트 간 이름·동봉 표)·`ipc.ts` `RetiredEventSuccessors`(옛 종류의 후속)가 갖는다.
- 변경 후 entry → flow → consumer: 런타임 경로 그대로. 타입 경로는 `ipc.ts` → `session-events.ts` → `acp/v2.ts`(type-only)이다.
- 변경 후 오류/취소/정리 경로: 그대로.
- 유지하는 기존 메커니즘과 제거/대체하는 메커니즘: 전부 유지한다. 대체는 H2~H5가 이 계약으로 한다.

```text
(런타임) AS-IS 그대로
(계약)   ipc.ts RetiredEventSuccessors —type-only→ session-events.ts SessionEventType · SessionEventAcpValues
                                                     —type-only→ acp/v2.ts Acp*
         ADR-015 → H2 발행기 · H3 포트 · H4 처리기 · H5 호스트 간 전환이 이 계약으로 옮긴다
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | `NormalizedEvent`가 두 경계를 겸한다 | 포트 값·호스트 간 이름·퇴역 대응이 각자 파일을 갖는다(런타임 소유는 그대로) | D-003·D-007 | AR-01·AR-02 / VP-02·VP-03 · §11 파일 |
| data/control flow | 정규화 → 창·저장 | 같음 | 동작 변화 없음(D-005) | AR-03 / VP-04 · AC6 |
| state/contract | 정규화 union만 있다 | ACP 부분집합 · 이름 15 · 동봉 표 · 대응표 35 | D-009~D-012 | AR-01·AR-02 / VP-02·VP-03 |
| error/lifecycle | 그대로 | 그대로 | — | 해당 없음 |
| test seam/관측점 | 없음 | 컴파일 시험(가상 파일) · 선언 자리의 자기 검사(빠짐·남음·실림·겹침) | 타입 계약은 컴파일이 관측한다 | VP-02·VP-03 · 등록 변이 M1~M16 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `app/src/shared/acp/v2.ts` | ACP v2 부분집합 타입(포트 값) | 타입만 | `session-events.ts`(지금) · H3 어댑터·H4 처리기(후속) |
| `app/src/shared/session-events.ts` | 호스트 간 이름 · 이벤트별 ACP 값 표 · 자기 검사 | 타입만 | `ipc.ts`(지금) · H5 창·데이터 호스트(후속) |
| `app/src/shared/ipc.ts` 퇴역 대응표 | 옛 종류 → 후속 이름 · 빠짐·남음 검사 | 타입만 | 컴파일러(지금) · H5가 옛 종류와 함께 지운다 |
| ADR-015 | 계층 결정·사유·후속 | 문서 | 규칙·현재 상태 문서가 링크 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → 시험 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-01 / VP-02 | ACP v2 부분집합(표 C) | `app/src/shared/acp/v2.ts` | 구현자가 §11 목록을 옮긴다 | 컴파일(선언·대입) — `acp/v2.ts:1-300` | 아래 census 명령 → 값 운반 0 · 목록 16 · 미분류 0 | `A1` — cite "AC2 · D-010" · oracle `src/shared/acp/v2.contract.test.ts` | idle: `stopReason` 오류 아님 → `error` 막힘 · `'error'` → `error` 통과 · 생략 → 통과 / running+`stopReason` → 막힘 / prompt 빈 배열 → 막힘 / 설정 값 펼침 → 통과 · 중첩 → 막힘 / 권한 title 없음 → 막힘 | 포트 값이 ACP v2와 어긋난다 |
| AR-02 / VP-03 | 이름(표 A) · 동봉 표(표 B) | `app/src/shared/session-events.ts` | 같음 | 컴파일 — `session-events.ts:16-92`(선언 자리의 빠짐·남음·실림·겹침 검사) | 같음 | `A2` — cite "AC3 · D-009·D-011" · oracle `src/shared/session-events.contract.test.ts` | 이름 빠짐 → 오류 · 남는 칸 → 오류 · 실리지 않는 갱신 종류 → 오류 · ACP 이름과 겹침 → 오류 · 모두 지킴 → 진단 0 | 호스트 간 이벤트가 ACP 값을 주 종류로 쓰거나 놓친다 |
| AR-02 / VP-03 | 퇴역 대응표(표 D) | `app/src/shared/ipc.ts` `RetiredEventSuccessors` | 같음 | 컴파일 — `ipc.ts:833-887` | 같음 | `A3` — cite "AC4 · D-007·D-012" · oracle 같음 | 옛 종류 칸 빠짐 → 오류 · 없는 종류 칸 → 오류 · 없는 이름 → 오류 · 표 D와 같음 → 진단 0 | 옛 종류가 후속 없이 사라진다 |
| AR-03 / VP-04 | 배치 (m) · 시험 경계 (n) · 링크 · 이름 표기 | `ui-thread-rules.mjs` · `check-doc-inventory.mjs` · `check-product-naming.mjs` | 검사기 | CI·게이트 명령 | 해당 없음(검사기 자체) | 비핵심 | 해당 없음 | 새 파일이 자리를 잃거나 문서 링크가 끊긴다 |

- census 명령(저장소 루트, §11 시제품에서 실행): `node .agents/skills/handoff-verify/scripts/site_census.mjs --search "rg -n 'RetiredEventSuccessors|SessionEventType|SessionEventAcpValues|AcpSessionUpdate|AcpStateUpdate' app/src -g '!*.test.*' -g '!*.testfixture.*'" --sites app/src/shared/ipc.ts:833-887,app/src/shared/session-events.ts:16-92,app/src/shared/acp/v2.ts:1-300` → "검색 19줄 · 운반 후보 0 · 목록 16 · 제외 0 · 미분류 0 · 목록만 0 · 상태: 정상".
- 핵심 자리는 모두 타입 선언이라 항 변이(`term_mutants`)가 0이다. 충분성은 등록 변이 M1~M16(형제 칸 맞바꿈·칸 빠짐·검사 깨기·런타임 값 추가)이 잰다 — 설계 턴에 16개 모두 red(§19).
- (ΔV1) AR-03 / VP-04 명령에 eslint를 더했다 — 저장소 가드 중 이 handoff의 파일에 걸리는 lint를 게이트가 직접 잰다(§19-A ③).
- **선언 경계**: 페이로드의 Orcinus orca 고유 필드(H5) · 하네스별 ACP 값 생성(H3) · 외부에서 받은 ACP 값의 해석(열린 가지 미포함 — ACP 실제 전송 보류) · 셸 수명 이벤트.
- 열린 입력 집합 판정: 해당 없음 — 산출물이 검사기가 아니다.
- 같은 규칙이 여러 레이어에 있으면: 동봉 표와 대응표가 SSOT이고 ADR-015는 같은 표를 사유와 함께 인용한다. 문서와 타입이 어긋나면 타입이 진실이다.
- 선택 필드의 `true/false/undefined` 의미: ACP 스키마의 "생략 = null = 없음"을 그대로 옮긴다(`?: T | null`). `background` 생략은 "보고 안 함"이고 `[]`는 "도는 것 없음"이다(스키마).
- 외부 SDK 경계의 실제 요구 타입/의미: §8 외부 표.
- 시간·부하 의존 시험: 해당 없음.
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/shared/acp/v2.ts` | ACP v2 부분집합 | 신규 — 아래 목록 A를 그대로 | IT-01(컴파일) |
| `app/src/shared/session-events.ts` | 이름·동봉 표 | 신규 — 목록 B를 그대로 | IT-02 |
| `app/src/shared/ipc.ts` | 퇴역 대응표 | import 2줄 + `NormalizedEvent` union 바로 뒤(`AskUserQuestion` 주석 앞)에 목록 C를 그대로 | IT-02 |
| `docs/decisions/015-acp-v2-session-protocol.md` | 결정 기록 | 신규 — 아래 "ADR-015 내용" | AT-01 |
| `docs/decisions/README.md` · `docs/INDEX.md` · `docs/decisions/012-execution-contexts.md` · `app/src/AGENTS.md` · `docs/arch/backend/provider-runtime.md` · `docs/IPC_CONTRACT.md` · `docs/GLOSSARY.md` | 목록·라우팅·규칙·현재 상태 | 아래 "문서 고침"의 문장 | AT-01 |
| `app/scripts/ui-thread-rules.mjs` | 시험 경계 등록 | `ALLOWED.n.policy` 끝(`legacy-hook-contract` 뒤)에 문서 시험 1건 | IT-03 |
| 보호 시험 사본 3개 | — | `gate.json protectedTests` 대로 복사 | — |

- 목록 A~C는 prettier 결과와 같다 — `old` 원문이 일치해야 등록 변이가 SKIP되지 않는다. 바꿔야 하면 PLAN_GAP이다.
- `docs/generated/inventory.md`는 재생성해도 바뀌지 않는다(시제품 `--check` 통과). 바뀌면 그 이유를 구현 보고에 적는다.

### 목록 A — `app/src/shared/acp/v2.ts`

```ts
// ACP v2(Agent Client Protocol) 중 Orcinus orca 에이전트 포트가 쓰는 부분만 옮긴 타입이다(ADR-015).
//
// 원문: https://agentclientprotocol.com/protocol/v2/schema.md — 2026-12-11 읽음, protocolVersion 2.
// 생성 원본: https://github.com/agentclientprotocol/agent-client-protocol 의 schema/v2/schema.json.
// 쓰는 메서드·갱신 종류만 옮기고, 옮긴 객체는 스키마의 필드를 이름·선택 여부·null 허용까지 그대로 둔다.
// 스키마의 열린 값(모르는 값을 받는 `other`·`unknown` 가지)은 옮기지 않는다 — Orcinus orca 는 이 값을 만들기만 한다.
// 런타임 코드를 두지 않는다.

/** 스키마의 `_meta`. Orcinus orca 확장 키는 `com.orcinus-orca/<이름>` 이다(ADR-015). */
export type AcpMeta = { [key: string]: unknown }
type Meta = { _meta?: AcpMeta | null }
/** 스키마의 `minItems: 1` 배열. */
type NonEmpty<T> = [T, ...T[]]

export type AcpSessionId = string
export type AcpMessageId = string
export type AcpToolCallId = string
export type AcpTerminalId = string
export type AcpCompactionId = string
export type AcpPermissionOptionId = string
export type AcpSessionConfigId = string
export type AcpSessionConfigValueId = string
export type AcpSessionConfigGroupId = string
/** 절대 경로. */
export type AcpAbsolutePath = string
/** MIME 형식. */
export type AcpMediaType = string

// ── 내용 ─────────────────────────────────────────────────────────────────────

export type AcpRole = 'assistant' | 'user'
export type AcpAnnotations = Meta & {
  audience?: AcpRole[] | null
  lastModified?: string | null
  priority?: number | null
}
export type AcpIcon = Meta & {
  src: string
  mimeType?: AcpMediaType | null
  sizes?: string[] | null
  theme?: 'light' | 'dark' | null
}
export type AcpTextResourceContents = Meta & {
  text: string
  uri: string
  mimeType?: AcpMediaType | null
}
export type AcpBlobResourceContents = Meta & {
  blob: string
  uri: string
  mimeType?: AcpMediaType | null
}
export type AcpContentBlock =
  | (Meta & { type: 'text'; text: string; annotations?: AcpAnnotations | null })
  | (Meta & {
      type: 'image'
      data: string
      mimeType: AcpMediaType
      uri?: string | null
      annotations?: AcpAnnotations | null
    })
  | (Meta & {
      type: 'resource_link'
      uri: string
      name: string
      title?: string | null
      description?: string | null
      mimeType?: AcpMediaType | null
      size?: number | null
      icons?: AcpIcon[] | null
      annotations?: AcpAnnotations | null
    })
  | (Meta & {
      type: 'resource'
      resource: AcpTextResourceContents | AcpBlobResourceContents
      annotations?: AcpAnnotations | null
    })

// ── 도구 호출 ─────────────────────────────────────────────────────────────────

export type AcpToolKind =
  | 'read'
  | 'edit'
  | 'delete'
  | 'move'
  | 'search'
  | 'execute'
  | 'think'
  | 'fetch'
  | 'switch_mode'
  | 'other'
export type AcpToolCallStatus =
  'pending' | 'in_progress' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type AcpToolCallLocation = Meta & { path: AcpAbsolutePath; line?: number | null }
export type AcpDiffFileType = 'text' | 'binary' | 'directory' | 'symlink'
export type AcpDiffChange = Meta & {
  fileType?: AcpDiffFileType | null
  mimeType?: AcpMediaType | null
} & (
    | { operation: 'add'; path: AcpAbsolutePath }
    | { operation: 'delete'; path: AcpAbsolutePath }
    | { operation: 'modify'; path: AcpAbsolutePath }
    | { operation: 'move'; oldPath: AcpAbsolutePath; path: AcpAbsolutePath }
    | { operation: 'copy'; oldPath: AcpAbsolutePath; path: AcpAbsolutePath }
  )
export type AcpDiffPatch = Meta & { format: 'git_patch'; text: string }
export type AcpToolCallContent =
  | (Meta & { type: 'content'; content: AcpContentBlock })
  | (Meta & { type: 'diff'; changes: NonEmpty<AcpDiffChange>; patch?: AcpDiffPatch | null })
  | (Meta & { type: 'terminal'; terminalId: AcpTerminalId })
  | (Meta & { type: 'session'; sessionId: AcpSessionId })
/** 도구 호출·터미널·하위 에이전트의 `capabilities` — `cancel` 이 있으면 그 단위를 취소할 수 있다. */
export type AcpCancelCapabilities = Meta & { cancel?: Meta | null }
export type AcpToolCallUpdate = Meta & {
  toolCallId: AcpToolCallId
  title?: string | null
  name?: string | null
  kind?: AcpToolKind | null
  status?: AcpToolCallStatus | null
  content?: AcpToolCallContent[] | null
  locations?: AcpToolCallLocation[] | null
  rawInput?: unknown
  rawOutput?: unknown
  capabilities?: AcpCancelCapabilities | null
}

// ── 세션 상태 ─────────────────────────────────────────────────────────────────

export type AcpBackgroundWork =
  | (Meta & { type: 'terminal'; terminalId: AcpTerminalId })
  | (Meta & { type: 'tool_call'; toolCallId: AcpToolCallId })
  | (Meta & { type: 'subagent'; sessionId: AcpSessionId })
export type AcpStopReason =
  'end_turn' | 'max_tokens' | 'max_turn_requests' | 'refusal' | 'cancelled' | 'error'
/** JSON-RPC 오류 객체. */
export type AcpError = { code: number; message: string; data?: unknown }
/** 요청 취소 — 삽입 전에 취소된 prompt 는 이 코드로 답한다. */
export type AcpRequestCancelledCode = -32800
type Background = Meta & { background?: AcpBackgroundWork[] | null }
/** `idle` 의 `error` 는 `stopReason: 'error'` 일 때만 싣는다. */
export type AcpStateUpdate =
  | (Background & { state: 'running' })
  | (Background & { state: 'requires_action' })
  | (Background & { state: 'unknown' })
  | (Background & { state: 'idle'; stopReason?: Exclude<AcpStopReason, 'error'> | null })
  | (Background & { state: 'idle'; stopReason: 'error'; error?: AcpError | null })

// ── 설정 ─────────────────────────────────────────────────────────────────────

export type AcpSessionConfigOptionCategory =
  'mode' | 'model' | 'model_config' | 'speed' | 'thought_level'
export type AcpSessionConfigSelectOption = Meta & {
  value: AcpSessionConfigValueId
  name: string
  description?: string | null
}
export type AcpSessionConfigSelectGroup = Meta & {
  groupId: AcpSessionConfigGroupId
  name: string
  options: NonEmpty<AcpSessionConfigSelectOption>
}
export type AcpSessionConfigOption = Meta & {
  configId: AcpSessionConfigId
  name: string
  description?: string | null
  category?: AcpSessionConfigOptionCategory | null
} & (
    | {
        type: 'select'
        currentValue: AcpSessionConfigValueId
        options: NonEmpty<AcpSessionConfigSelectOption> | NonEmpty<AcpSessionConfigSelectGroup>
      }
    | { type: 'boolean'; currentValue: boolean }
  )

// ── 세션 갱신(session/update) ────────────────────────────────────────────────

type MessageUpsert = Meta & { messageId: AcpMessageId; content?: AcpContentBlock[] | null }
type MessageChunk = Meta & { messageId: AcpMessageId; content: AcpContentBlock }
export type AcpSessionUpdate =
  | (MessageUpsert & { sessionUpdate: 'user_message' })
  | (MessageUpsert & { sessionUpdate: 'agent_message' })
  | (MessageChunk & { sessionUpdate: 'agent_message_chunk' })
  | (MessageUpsert & { sessionUpdate: 'agent_thought' })
  | (MessageChunk & { sessionUpdate: 'agent_thought_chunk' })
  | (AcpToolCallUpdate & { sessionUpdate: 'tool_call_update' })
  | (Meta & {
      sessionUpdate: 'tool_call_content_chunk'
      toolCallId: AcpToolCallId
      content: AcpToolCallContent
    })
  | (AcpStateUpdate & { sessionUpdate: 'state_update' })
  | (Meta & {
      sessionUpdate: 'usage_update'
      used?: number | null
      size?: number | null
      cost?: (Meta & { amount: number; currency: string }) | null
    })
  | (Meta & {
      sessionUpdate: 'subagent_update'
      sessionId: AcpSessionId
      title?: string | null
      description?: string | null
      cwd?: AcpAbsolutePath | null
      additionalDirectories?: AcpAbsolutePath[] | null
      capabilities?: AcpCancelCapabilities | null
      state?: AcpStateUpdate | null
    })
  | (Meta & {
      sessionUpdate: 'terminal_update'
      terminalId: AcpTerminalId
      command?: string | null
      cwd?: AcpAbsolutePath | null
      exitStatus?: (Meta & { exitCode?: number | null; signal?: string | null }) | null
      output?: (Meta & { data: string }) | null
      size?: (Meta & { cols: number; rows: number }) | null
      capabilities?: AcpCancelCapabilities | null
    })
  | (Meta & { sessionUpdate: 'terminal_output_chunk'; terminalId: AcpTerminalId; data: string })
  | (Meta & {
      sessionUpdate: 'session_info_update'
      title?: string | null
      updatedAt?: string | null
    })
  | (Meta & { sessionUpdate: 'config_option_update'; configOptions: AcpSessionConfigOption[] })
  | (Meta & {
      sessionUpdate: 'compaction_update'
      compactionId: AcpCompactionId
      status?: 'in_progress' | 'completed' | 'failed' | 'cancelled' | null
      error?: string | null
      summary?: AcpContentBlock[] | null
    })
  | (Meta & {
      sessionUpdate: 'compaction_summary_chunk'
      compactionId: AcpCompactionId
      content: AcpContentBlock
    })
  | (Meta & {
      sessionUpdate: 'notice'
      severity: 'info' | 'warning' | 'error'
      title: string
      description?: string | null
    })
export type AcpSessionUpdateKind = AcpSessionUpdate['sessionUpdate']

// ── 메서드 ────────────────────────────────────────────────────────────────────

/** 에이전트 포트가 쓰는 ACP 메서드. 보내는 쪽은 ADR-015 의 포트 표가 정한다. */
export type AcpMethod =
  | 'session/prompt'
  | 'session/cancel'
  | 'session/request_permission'
  | 'session/set_config_option'
  | 'session/update'
/** `session/prompt` 요청. `idempotencyKey` 는 1~255자, 같은 세션에서 같은 키면 같은 messageId 를 받는다. */
export type AcpPromptRequest = Meta & {
  sessionId: AcpSessionId
  prompt: NonEmpty<AcpContentBlock>
  idempotencyKey?: string | null
}
/** 삽입한 뒤에만 오는 응답. 끝남은 `state_update` 가 알린다. */
export type AcpPromptResponse = Meta & { messageId: AcpMessageId }
export type AcpCancelSessionNotification = Meta & { sessionId: AcpSessionId }
export type AcpPermissionOptionKind =
  'allow_once' | 'allow_always' | 'reject_once' | 'reject_always'
export type AcpPermissionOption = Meta & {
  optionId: AcpPermissionOptionId
  name: string
  kind: AcpPermissionOptionKind
}
export type AcpRequestPermissionSubject =
  | (Meta & { type: 'tool_call'; toolCall: AcpToolCallUpdate })
  | (Meta & {
      type: 'command'
      command: string
      cwd: AcpAbsolutePath
      terminalId?: AcpTerminalId | null
      toolCallId?: AcpToolCallId | null
    })
export type AcpRequestPermissionRequest = Meta & {
  sessionId: AcpSessionId
  title: string
  options: NonEmpty<AcpPermissionOption>
  description?: string | null
  subject?: AcpRequestPermissionSubject | null
}
export type AcpRequestPermissionOutcome =
  | (Meta & { outcome: 'cancelled' })
  | (Meta & { outcome: 'selected'; optionId: AcpPermissionOptionId })
export type AcpRequestPermissionResponse = Meta & { outcome: AcpRequestPermissionOutcome }
/** `type`·`value` 는 요청 객체에 펼쳐 싣는다(스키마의 anyOf 가지). */
export type AcpSetSessionConfigOptionRequest = Meta & {
  sessionId: AcpSessionId
  configId: AcpSessionConfigId
} & ({ type: 'id'; value: AcpSessionConfigValueId } | { type: 'boolean'; value: boolean })
export type AcpSetSessionConfigOptionResponse = Meta & { configOptions: AcpSessionConfigOption[] }
export type AcpUpdateSessionNotification = Meta & {
  sessionId: AcpSessionId
  update: AcpSessionUpdate
}
```

### 목록 B — `app/src/shared/session-events.ts`

ΔV1([§19-A](#19-a-δv1--구현-r1-plan_gap-정정)): `Checked`의 본문 줄(73행)을 정정했다 — 아래가 정정본이다.

```ts
// 호스트 간 세션 이벤트의 이름과 ACP 동봉 규칙이다(ADR-015).
//
// 창 포트·피어 포트로 가는 세션 이벤트는 Orcinus orca 규약이다. 주 종류는 아래 이름이고, ACP v2 값은
// 에이전트 포트가 낸 모양 그대로 필드로만 싣는다. 이벤트마다의 Orcinus orca 고유 필드와 채널 전환은
// 새 어휘로 옮기는 handoff 가 정한다. 런타임 코드를 두지 않는다.
import type {
  AcpMethod,
  AcpPromptRequest,
  AcpPromptResponse,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpSessionUpdate,
  AcpSessionUpdateKind
} from './acp/v2'

export type SessionEventType =
  | 'session.message'
  | 'session.tool'
  | 'session.state'
  | 'session.permission'
  | 'session.task'
  | 'session.info'
  | 'session.compaction'
  | 'session.notice'
  | 'session.schedules'
  | 'session.activity'
  | 'prompt.queued'
  | 'prompt.accepted'
  | 'prompt.cancelled'
  | 'artifact.published'
  | 'worktree.progress'

type Update<K extends AcpSessionUpdateKind> = Extract<AcpSessionUpdate, { sessionUpdate: K }>

type AcpValueTable = {
  'session.message': Update<
    | 'user_message'
    | 'agent_message'
    | 'agent_message_chunk'
    | 'agent_thought'
    | 'agent_thought_chunk'
  >
  'session.tool': Update<'tool_call_update' | 'tool_call_content_chunk'>
  'session.state': Update<'state_update' | 'usage_update'>
  'session.permission': AcpRequestPermissionRequest | AcpRequestPermissionResponse
  'session.task': Update<
    | 'subagent_update'
    | 'terminal_update'
    | 'terminal_output_chunk'
    | 'tool_call_update'
    | 'tool_call_content_chunk'
  >
  'session.info': Update<'session_info_update' | 'config_option_update'>
  'session.compaction': Update<'compaction_update' | 'compaction_summary_chunk'>
  'session.notice': Update<'notice'>
  'session.schedules': never
  'session.activity': never
  'prompt.queued': AcpPromptRequest['prompt']
  'prompt.accepted': AcpPromptResponse
  'prompt.cancelled': never
  'artifact.published': never
  'worktree.progress': never
}

/** 인자가 `never` 가 아니면 쓰는 자리에서 컴파일 오류가 난다. */
type Empty<T extends never> = T
type Checked<
  T,
  _Missing extends never,
  _Extra extends never,
  _Unenclosed extends never,
  _Clash extends never
> = [_Missing, _Extra, _Unenclosed, _Clash] extends [never, never, never, never] ? T : never

/**
 * 이벤트마다 필드로 실을 수 있는 ACP 값이다. `never` 는 ACP 값을 싣지 않는 Orcinus orca 고유 이벤트다.
 * 같은 갱신 종류가 두 이벤트에 있으면 Orcinus orca 가 가른다 — 도구 호출은 세션의 앞일이면 `session.tool`,
 * 백그라운드 일이면 `session.task` 다. 선언이 컴파일되려면 이름마다 한 칸이 있고(빠짐·남음 없음), 포트의 모든
 * 갱신 종류가 어느 칸엔가 실리며, 이름이 ACP 갱신 종류·메서드와 겹치지 않아야 한다.
 */
export type SessionEventAcpValues = Checked<
  AcpValueTable,
  Empty<Exclude<SessionEventType, keyof AcpValueTable>>,
  Empty<Exclude<keyof AcpValueTable, SessionEventType>>,
  Empty<
    Exclude<
      AcpSessionUpdateKind,
      Extract<AcpValueTable[SessionEventType], { sessionUpdate: string }>['sessionUpdate']
    >
  >,
  Empty<Extract<SessionEventType, AcpSessionUpdateKind | AcpMethod>>
>
```

### 목록 C — `app/src/shared/ipc.ts`

ΔV1([§19-A](#19-a-δv1--구현-r1-plan_gap-정정)): `SuccessorTable`의 본문 줄(882행)을 정정했다 — 아래가 정정본이다.

import 두 줄을 넣는다 — `./artifacts` 줄 뒤에 `import type { BackgroundEvent, ProviderMessageEvent } from './background-task'`, `./response-boundary` 줄 뒤에 `import type { SessionEventType } from './session-events'`. 그 뒤 `NormalizedEvent` union의 마지막 멤버(`permission.resolved`)와 빈 줄 다음, `// AskUserQuestion (백엔드 중립)` 주석 앞에 아래 블록과 빈 줄 하나를 둔다(블록 첫 줄이 833번 줄이 된다).

```ts
// ── 퇴역 대응표 (ADR-015) ─────────────────────────────────────────────────────
// 에이전트 호스트가 지금 창·데이터 호스트로 내는 이벤트 종류마다, 같은 사실을 맡을 호스트 간 세션 이벤트다.
// 빈 튜플은 세션 이벤트가 맡지 않는다는 뜻이고 사유는 ADR-015 표에 있다. 선언이 컴파일되려면 지금 종류마다
// 한 칸이 있고 없는 종류의 칸이 없어야 한다. 새 어휘로 옮기는 handoff 가 옛 종류와 함께 지운다.
type RetiredEventType =
  NormalizedEvent['type'] | BackgroundEvent['type'] | ProviderMessageEvent['type']
type RetirementTable = {
  'response.boundary': []
  'session.updated': ['session.info']
  'worktree.preparing': ['worktree.progress']
  'message.delta': ['session.message']
  'message.queued': ['prompt.queued']
  'input.echo': []
  'input.received': ['session.message']
  'session.schedules': ['session.schedules']
  'message.committed': ['session.message', 'prompt.accepted']
  'message.cancelled': ['prompt.cancelled']
  'message.submitted': []
  'chat.activity': ['session.activity']
  'session.compacted': ['session.compaction']
  'message.completed': ['session.message']
  'message.reasoning': ['session.message']
  'message.reasoning.delta': ['session.message']
  'tool.call.started': ['session.tool']
  'tool.call.completed': ['session.tool']
  'tool.call.retracted': ['session.tool']
  'artifact.published': ['artifact.published']
  'output.captured': ['artifact.published']
  'subagent.task': ['session.task']
  telemetry: ['session.state']
  error: ['session.state']
  'turn.retrying': ['session.notice']
  'turn.aborted': ['session.state']
  'turn.ended': []
  'permission.requested': ['session.permission']
  'permission.resolved': ['session.permission']
  'background.task': ['session.task']
  'background.snapshot': ['session.state']
  'background.call': ['session.task']
  'background.connection': ['session.state']
  'background.control': ['session.task']
  'provider.message': []
}
/** 인자가 `never` 가 아니면 쓰는 자리에서 컴파일 오류가 난다. */
type Empty<T extends never> = T
type SuccessorTable<
  T extends { [K in keyof T]: SessionEventType[] },
  _Missing extends never,
  _Extra extends never
> = [_Missing, _Extra] extends [never, never] ? T : never
export type RetiredEventSuccessors = SuccessorTable<
  RetirementTable,
  Empty<Exclude<RetiredEventType, keyof RetirementTable>>,
  Empty<Exclude<keyof RetirementTable, RetiredEventType>>
>
```

### ADR-015 내용

`docs/decisions/015-acp-v2-session-protocol.md`는 ADR-014의 형식(머리 목록 · `## 문제` · `## 결정` · `## 근거` · `## 포기한 것` · `## invariant` · `## 후속`)을 따르고 아래를 담는다. 문장은 구현자가 다듬되 결정의 뜻을 바꾸지 않는다.

- 머리: 상태 채택 · 날짜 2026-12-11 · 근거 handoff `[0345](../handoff/0345-acp-session-contracts/plan.md)` · 계약 `app/src/shared/acp/v2.ts` · `app/src/shared/session-events.ts` · `app/src/shared/ipc.ts`(`RetiredEventSuccessors`).
- `## 결정`: D-002 · D-003(호스트 간 메시지의 종류·채널·순서는 ACP를 따르지 않는다) · D-006·D-010(원문 `https://agentclientprotocol.com/protocol/v2/schema.md`, 2026-12-11, protocolVersion 2) · D-009·D-011(`SessionEventType`·`SessionEventAcpValues`) · D-007·D-012(`RetiredEventSuccessors`, 새 어휘로 옮기는 handoff가 옛 종류와 함께 지운다) · D-015(`com.orcinus-orca/` · `_com.orcinus-orca/`) · D-016(`[ADR-012](012-execution-contexts.md)` 결정 5 유지).
- `## 결정` 아래 "옛 종류의 후속" 표: §5 표 D의 행과 에이전트 포트 쪽 대응(재설계 문서 §이벤트 어휘 재정의의 ACP 열 — 하네스별 확정은 H3). 후속이 없는 `response.boundary`·`input.echo`·`message.submitted`·`turn.ended`·`provider.message`는 표 D의 사유를 그대로 적는다.
- `## 근거`: ACP v2가 하네스 자체 입력·합친 입력·턴 뒤 백그라운드를 삽입 id와 세션 상태로 표현한다 · 호스트 간 규약을 나누면 ACP v2(preview) 변경이 포트와 그 값을 그리는 자리에서 멈춘다 · 값은 Orcinus orca가 만들기만 해 타입을 옮기면 된다.
- `## 포기한 것`: HAL3 방식 · ACP를 호스트 간 주 규약으로 쓰는 안 · `NormalizedEvent` 유지 · ACP SDK 의존성 · 페이로드 필드까지 지금 고정하는 안(D-014).
- `## invariant`: 에이전트 포트 밖에서 ACP 값은 필드로만 나타난다 · 동봉 표는 포트의 모든 갱신 종류를 싣는다 · 대응표는 옛 종류 전부를 칸으로 갖는다 · `acp/v2.ts`는 타입만 낸다.
- `## 후속`: H2~H8 — `[보드](../handoff/INDEX.md)`. 문서 본문에 코드에서 셀 수 있는 개수를 적지 않는다(`check-doc-inventory`).

### 문서 고침

| 파일 | 고침(이 문장 그대로) |
|---|---|
| `docs/decisions/README.md` | 014 행 뒤: `\| [015](015-acp-v2-session-protocol.md) \| 세션 이벤트는 ACP v2 세션 모델을 따르고 호스트 간 규약은 Orcinus orca 가 갖는다 \| \`app/src/shared/acp/v2.ts\` · \`app/src/shared/session-events.ts\` · \`handoff/0345-acp-session-contracts/plan.md\` \|` |
| `docs/INDEX.md:32` | `\| 턴 이벤트 정규화 계층 (NormalizedEvent · 권한 브리지) · 퇴역과 후속 계약 \| [\`arch/backend/provider-runtime.md\`](arch/backend/provider-runtime.md) · 결정 근거 [\`decisions/015\`](decisions/015-acp-v2-session-protocol.md) \|` |
| `docs/decisions/012-execution-contexts.md` | 머리 목록(`- 현재 구조: …`) 뒤 빈 줄 다음: `> 결정 5 는 [ADR-015](015-acp-v2-session-protocol.md) 에서도 그대로다 — ACP v2 세션 모델에도 턴 id 가 없고, 호스트 간 순서·수명 보장은 Orcinus orca 호스트 규약이 갖는다.` |
| `app/src/AGENTS.md:85` | "`SessionAdapter` · `NormalizedEvent` · `adapters/` 이름은 유지." → "`SessionAdapter` · `adapters/` 이름은 유지. `NormalizedEvent` 는 퇴역한다 — 후속 계약은 에이전트 포트(`shared/acp/v2.ts`)와 세션 이벤트(`shared/session-events.ts`)다([ADR-015](../../docs/decisions/015-acp-v2-session-protocol.md))." |
| `docs/arch/backend/provider-runtime.md` §2 | 제목 뒤 빈 줄 다음: `> **퇴역 대상([ADR-015](../../decisions/015-acp-v2-session-protocol.md)).** 어댑터 출력 역할은 에이전트 포트의 ACP v2 값(\`app/src/shared/acp/v2.ts\`)이, 호스트 간 역할은 세션 이벤트(\`app/src/shared/session-events.ts\`)가 맡는다. 옛 종류마다의 후속은 \`app/src/shared/ipc.ts\` 의 \`RetiredEventSuccessors\` 다. 와이어는 새 어휘로 옮기는 handoff 전까지 아래 정의 그대로다.` |
| `docs/IPC_CONTRACT.md` §3 | 제목 뒤 빈 줄 다음: `> **퇴역 대상([ADR-015](decisions/015-acp-v2-session-protocol.md)).** 후속 계약은 에이전트 포트(\`app/src/shared/acp/v2.ts\`)와 세션 이벤트(\`app/src/shared/session-events.ts\`)이고, 종류마다의 후속은 \`app/src/shared/ipc.ts\` 의 \`RetiredEventSuccessors\` 다.` |
| `docs/GLOSSARY.md` | `NormalizedEvent` 행 정의 끝 "(구 `ChatEvent` 는 제거됨.)" 뒤에 "[ADR-015](decisions/015-acp-v2-session-protocol.md) 에 따라 퇴역한다 — 후속은 에이전트 포트·세션 이벤트." · `SessionAdapter` 행 앞에 두 행 — `\| **에이전트 포트** \| 에이전트 호스트 안에서 하네스 어댑터와 세션 처리기가 주고받는 경계. ACP v2 를 주 규약으로 쓰는 유일한 자리다 — 처리기가 prompt·취소·승인 응답·설정을 보내고 어댑터가 삽입(messageId)·세션 상태·메시지·도구 호출·승인 요청을 낸다. \| \`Acp*\` 타입 \| \`app/src/shared/acp/v2.ts\` · [ADR-015](decisions/015-acp-v2-session-protocol.md) \|` · `\| **세션 이벤트** \| 호스트 사이(창 포트·피어 포트)로 가는 Orcinus orca 의 세션 단위 이벤트. 주 종류는 Orcinus orca 이름이고 ACP 값은 필드로만 싣는다. \| \`SessionEventType\` · \`SessionEventAcpValues\` \| \`app/src/shared/session-events.ts\` · [ADR-015](decisions/015-acp-v2-session-protocol.md) \|` |
| `app/scripts/ui-thread-rules.mjs` | `n.policy` 끝: `{ file: 'scripts/policy/session-protocol-docs.test.ts', reason: 'ADR-015 ↔ Node 쪽 규칙(app/src/AGENTS.md)·현재 상태 문서의 경로·링크 대조' }` |

### 테스트 가능성

- electron/DB/native 의존부와 분리할 별도 순수 파일: 새 파일 셋 모두 타입만 내 의존이 없다.
- 기존 메커니즘 재사용 시 형상/시점 적합성: 컴파일 시험은 선례(`managed-mcp-document-contract.test.ts`)와 같은 가상 파일 방식이되, tsconfig를 펼치지 않고 저장소 기본 옵션을 직접 적는다 — 펼치면 `include`가 다른 주체 디렉터리를 읽어 공용 시험 경계에 걸린다(§8 실측).
- 순서를 관측할 훅/로그/주입 경계: 해당 없음.

## 12. End-to-end 영향

### producer → consumer

```text
(H1) 타입 계약만 — producer·consumer 런타임 없음
(H3 이후) 어댑터 → Acp* 값 → 세션 처리기 · 발행기 → 세션 이벤트(ACP 값은 필드) → 창 · 데이터 호스트
```

- producer 기준: H3 어댑터가 `acp/v2.ts` 타입의 값을 만든다.
- consumer 파생 규칙: H5가 표 B 안에서 ACP 값을 필드로 받는다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: 동봉 표가 ACP 값을 고치지 않고 싣는다(D-011).

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `ipc.ts`를 import하는 창(preload·renderer)·세 호스트 | type-only 추가라 산출·실행이 같다 | AC6 · AC5 |
| `ALLOWED.n.policy` 등록 표(실제 파일 집합과 같아야 한다) | 문서 시험 1건이 늘고 실제 파일도 1건 는다 | AC5 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작 · 취소/중단 · 종료/crash · retry/timeout · cleanup: 해당 없음 — 런타임 경로가 바뀌지 않는다.
- **다중 저장소 쓰기**: 산출물이 문서다. 판정·상태 사본은 이 plan · `docs/handoff/INDEX.md` 보드 행 · ADR-015(구현 후)다. 보드와 plan 상태는 같은 설계 커밋에서 함께 바꾸고, ADR-015의 표는 §5 표 D와 같은 문장이라 AT-01이 다섯 사유 종류의 자리를 대조한다.

## 14. 성능 / 상한 / 최적화

- 새 출력·요청 수: 없음(런타임 코드 0).
- 타입 검사 비용: 계약 시험 두 개가 각 3~4초(vitest 시작 제외) — §19.
- 캐시·호출 축소: 해당 없음.

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

- 외부/배포가 구현할 port/schema/config: 없음 — 후속 handoff(H3·H5) 구현자가 이 계약을 따른다.
- **shape 검증**: IT-01이 스키마 모양 값(메서드 11·갱신 23)을 대입하고 어긋난 값 16을 막는다.
- **semantics 검증**: ACP의 성공·실패 의미(삽입 뒤에만 응답 · 취소 -32800 · error는 stopReason error일 때만)는 타입 주석과 ADR-015가 갖고, 행동 검증은 H3·H4다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| "`SessionAdapter` · `NormalizedEvent` · `adapters/` 이름은 유지" | `app/src/AGENTS.md:85` | §11 문서 고침 | 변경 — D-007(사용자) |
| ADR-012 결정 5 "턴 이벤트에 순번을 두지 않는다" | `docs/decisions/012-execution-contexts.md:20-21` | §11 ADR-012 머리 | 유지 — 관계 한 줄만(D-016) |
| ADR-013 실행 주체 배치 · 배치 규칙 (m)·시험 경계 (n) | `app/scripts/ui-thread-rules.mjs` | D-013 · §11 등록 | 유지 — 규칙 변경 없이 등록 1건 |
| ADR-014 hook은 관찰만 | `docs/decisions/014-hooks-observe-only.md` | 없음 | 유지 |
| `docs/arch/`는 현재 상태만 서술 | `AGENTS.md` 원칙 5 | provider-runtime §2 · IPC_CONTRACT §3 고침 | 유지 — "퇴역 대상"은 현재 결정 상태이고 와이어는 그대로라 적는다 |
| 문서에 셀 수 있는 수치를 쓰지 않는다 | `AGENTS.md` 원칙 4 | ADR-015 · 문서 고침 | 유지 — 개수는 이 plan(handoff)에만 둔다 |
| 새 의존성은 사용자 승인 | `app/AGENTS.md` 의존성 정책 | D-006 | 유지 — 의존성 없음 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| ACP v2(preview)가 바뀐다 | 원문·날짜를 고정했다. 바뀌면 `acp/v2.ts`와 그 소비처만 새 plan(ΔV)에서 다시 맞춘다 |
| H3가 표 C 밖의 ACP 값(예: elicitation)을 쓴다 | D-010 규칙 안에서 ΔV로 더하고, 동봉 표의 실림 검사가 세션 이벤트 자리를 강제한다 |
| 대응표가 새 파일의 배치를 맡는 간접 구조다 | H5가 옛 종류를 지울 때는 창·데이터 호스트가 세션 이벤트를 직접 import해 자리가 유지된다 — H5 plan의 확인 항목으로 남긴다 |
| 페이로드를 미뤄 H5에서 이름이 부족하다고 드러난다 | 이름 추가는 H5의 ΔV로 하고 대응표·동봉 표 검사가 빠짐을 막는다 |

- 되돌리기 어려운 결정: 이름 열다섯(D-009) · 확장 접두(D-015). 둘 다 아직 저장·전송되지 않아 H5 전까지는 ΔV로 바꿀 수 있다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/shared/acp/v2.ts`(신규) · `app/src/shared/session-events.ts`(신규) · `app/src/shared/ipc.ts`
- `app/scripts/ui-thread-rules.mjs`
- 보호 시험 사본: `app/src/shared/acp/v2.contract.test.ts` · `app/src/shared/session-events.contract.test.ts` · `app/scripts/policy/session-protocol-docs.test.ts`
- `docs/decisions/015-acp-v2-session-protocol.md`(신규) · `docs/decisions/README.md` · `docs/decisions/012-execution-contexts.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` · `docs/IPC_CONTRACT.md` · `docs/GLOSSARY.md` · `app/src/AGENTS.md`

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — ACP v2 부분집합 | VP-02 약 6s · oracle 기준 실행 약 6s | A1 항 0 · 등록 변이 M8~M15 8 × 8.9s | 약 83s | 120s |
| T2 — 이름·동봉 표·대응표 | VP-03 약 8s · oracle 기준 실행 약 8s | A2·A3 항 0 · 등록 변이 M1~M7·M16 8 × 8.9s | 약 87s | 180s |
| T3 — ADR·문서·등록 | VP-01 약 4s · VP-04 약 30s | — | 약 34s | 120s |
| 전체 | | | **약 204s** | **600s** |

- 측정 방법: §11 시제품에서 IT-01·IT-02 함께 7.3초, 등록 변이 16개를 `mutate.mjs`로 142초(16개 모두 red · 원복 확인), `check-ui-thread` 19~30초, `check-doc-inventory --check` 1.2초, `check-product-naming` 6.4초.
- `gate.mjs 0345 --dry-run`: 시제품을 적용한 트리에서 "pair 4 · 핵심 자리 3 · 이번 라운드 변이 16"(항 0)으로 읽었다. 새 파일이 없는 설계 커밋 트리에서는 `term_mutants`가 새 파일을 읽지 못해 멈춘다 — 구현이 파일을 만든 뒤에는 그대로 돈다.
- 예산을 넘던 안과 줄인 방법: 해당 없음 — 처음 안이 예산 안이다.

### gate.json

`gate.json`이 정본이다 — pair 4(VP-01 AT · VP-02 IT · VP-03 IT · VP-04 IT 명령) · 핵심 자리 A1~A3 · 등록 변이 M1~M16 · 작업 T1~T3(120·180·120초) · `base` `19af00f13507a2a49b48806482e922c5c2ce8500`. ΔV1은 VP-04 명령에 eslint를 더했다(§19-A).

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 이 handoff의 시험은 모두 비-DB다(`node node_modules/vitest/vitest.mjs run <suite>`).
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI는 GitHub Actions.
- 사람 실기: 없음.

### 19-A. ΔV1 — 구현 r1 PLAN_GAP 정정

**판정: READY.** 구현 r1의 PLAN_GAP 1건(목록 B·C 그대로면 `npm run lint` 오류 6)은 설계가 받는다. 구현자가 확인한 후보를 채택해 목록 B·C의 두 줄을 고치고, 같은 실수가 게이트를 지나지 못하게 VP-04에 eslint를 더한다. r1의 나머지 산출(목록 A · 문서 · 등록)은 그대로 둔다.

**① 원인.** §8이 "`_` 접두 형식 매개변수는 걸리지 않는다"를 tsc(`noUnusedParameters`)로만 확인하고 eslint를 돌리지 않았다. `@typescript-eslint/no-unused-vars`(recommended, `app/eslint.config.mjs:13`)는 쓰지 않는 형식 매개변수를 오류로 잡는다 — `session-events.ts:69-72` · `ipc.ts:880-881`, 이 PC에서 오류 6을 재현했다.

**② 정정 — 목록 B·C.**

| 자리 | V1 | ΔV1 |
|---|---|---|
| 목록 B `session-events.ts:73` | `> = T` | `> = [_Missing, _Extra, _Unenclosed, _Clash] extends [never, never, never, never] ? T : never` |
| 목록 C `ipc.ts:882` | `> = T` | `> = [_Missing, _Extra] extends [never, never] ? T : never` |

- 의미 불변: 형식 매개변수는 모두 `never`로 제한돼 조건은 늘 참이고 결과는 `T`다. 빠짐·남음·실림·겹침 검사는 그대로 형식 인자의 제한에서 걸린다.
- 줄 수 불변: 핵심 자리 A2 `16-92` · A3 `833-887`과 등록 변이 `old` 원문이 그대로다.
- 기각한 안: 줄마다 `eslint-disable` 주석(줄 수가 바뀌어 자리·변이 원문이 어긋난다) · lint 설정에 `_` 무시 패턴(저장소 전체 정책 변경이고 §18 밖) · 검사 타입 삭제(D-011·D-012의 선언 자리 검사를 잃는다).

**③ 게이트 — VP-04에 eslint.** 명령 끝에 `node node_modules/eslint/bin/eslint.js --max-warnings 0`과 파일 6개(새 파일 둘 · `ipc.ts` · 보호 사본 3)를 더한다. r1 트리에서는 오류 6으로 실패하고, ②를 적용한 모사 트리에서는 오류·경고 0이다. `scripts/ui-thread-rules.mjs`는 이 handoff 전부터 prettier 경고 5건(180·221·243·260·309행)이 있어 넣지 않는다 — 오류는 CI lint가 잰다.

**④ 보호 시험 3파일 prettier 형식.** 원본이 prettier 형식이 아니어서 `npm run lint`(`--fix`)가 사본을 바꿨다(r1 보고의 '범위 밖'). 원본을 prettier 형식으로 맞추고 사본을 이 설계 커밋에서 함께 고친다 — 훅은 원본이 바뀐 커밋에서 사본이 원본과 같기를 요구한다(`check-handoff.mjs` `checkProtected`). 공백을 뺀 내용은 세 파일 모두 V1과 같다(문자 비교).

**⑤ 시간 분배(ΔV1, 이 PC).** ②를 적용한 모사 트리에서 전체 게이트를 라벨 `design-sim`으로 돌렸다(결과 파일은 지움) → **PASS 220 s / 600 s** · 보호 3/3 · pair 4/4 · 변이 16 red.

| 작업 | 실측 | 예산 |
|---|---|---|
| T1 | VP-02 7.6 s · 변이 M8~M15 각 약 7~8 s | 120 s |
| T2 | VP-03 8.0 s · 변이 M1~M7·M16 각 약 7~8 s | 180 s |
| T3 | VP-01 3.9 s · VP-04 59.7 s(eslint 포함) | 120 s |

**⑥ 구현 r1.1이 할 일.** 목록 B·C의 두 줄을 ②대로 고친다 → `gate.mjs 0345 --label r1.1` PASS → `npm run lint` 오류 0 · `npm run typecheck` → IMPL_DONE. 보호 사본은 이 설계 커밋이 원본과 맞췄으니 다시 복사하지 않는다.

**Delta V.** 노드는 모두 그대로다(R-01·AR-01·AR-02 NEW, AR-03 INHERITED). Pair VP-04는 명령만 바뀌고 REGRESSION이다 — VP-01~VP-03 · 핵심 자리 A1~A3 · 등록 변이 M1~M16은 그대로다. 보호 시험 원본은 형식만 바뀌어 단언이 같다.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 사본 없음).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 시험 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 측정)이고 `gate.mjs <NNNN> --dry-run`이 형식 오류 없이 읽는다(시제품 트리).
- [x] 선언 경계는 측정한 것만 적었다. 열린 입력 집합 판정이 아니다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행(H1)을 확인하고 승격했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **PLAN_GAP 1건 — IMPL_DONE 아님.** §11 목록 A~C를 plan에서 추출해 그대로 옮겼다(`acp/v2.ts` 300줄 · `session-events.ts` 92줄 · `ipc.ts` import 2줄 + 대응표 833~887행). ADR-015 · 문서 고침 7곳 · `ALLOWED.n.policy` 1건을 더했다. 보호 사본 3개는 원본과 `cmp` 동일(첫 커밋 `test(claude): 0345 보호 시험 사본 …`). |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) **PASS** — 42s/600s · 보호 3/3 · pair 4/4 · 변이 16(red 16 · SKIP 0). 작업별: T1 16s/120s(M8~M15 red) · T2 19s/180s(M1~M7·M16 red) · T3 5s/120s(VP-01 7/7 · VP-04 통과). |
| 설계 대비 차이 | 해당 없음 — 목록 A~C는 plan 원문과 `diff` 0. ADR-015에는 "ADR-015 내용" 항목 외에 ADR-014처럼 `## 검증` 절(보호 시험 경로 3)을 더했다. 대체 메커니즘이 없어 축별 실패 모드도 해당 없음. |
| Product/UX 파생 검토 | 해당 없음 — 런타임 코드 0, 사용자 대면 문자열·상태·실패 경로 변화 0(§5). |
| 발견 | PLAN_GAP 1(차단) · 범위 밖 1. 아래. |

- 발견:
  - **PLAN_GAP 1 (차단 — CI lint)**: 목록 B·C 그대로면 `npm run lint`가 오류 6건으로 실패한다. `@typescript-eslint/no-unused-vars`가 검사용 타입 매개변수를 "defined but never used"로 잡는다 — `session-events.ts:69-72`(`_Missing`·`_Extra`·`_Unenclosed`·`_Clash`) · `ipc.ts:880-881`(`_Missing`·`_Extra`). `ci.yml:81`이 `npm run lint`를 돌리므로 CI red다.
    - 원인: §8 "`_` 접두 형식 매개변수는 걸리지 않는다"는 tsc(`noUnusedParameters`)에만 맞다. eslint는 `@electron-toolkit/eslint-config-ts` recommended 기본값이라 ignore 패턴이 없다(`app/eslint.config.mjs:13`).
    - 구현자가 못 고치는 이유: §11 "목록을 바꿔야 하면 PLAN_GAP" · AC6(§18 밖 파일 변경 없음 — `eslint.config.mjs` 예외 불가).
    - 확인한 후보(시험 적용 뒤 되돌림): `> = T`를 매개변수를 쓰는 조건형으로 바꾼다 — `session-events.ts` `> = [_Missing, _Extra, _Unenclosed, _Clash] extends [never, never, never, never] ? T : never`, `ipc.ts` `> = [_Missing, _Extra] extends [never, never] ? T : never`. 줄 수 불변이라 핵심 자리 A2 `16-92`·A3 `833-887`과 변이 `old` 원문이 그대로고 `gate.json`은 바꿀 필요가 없다. 결과: prettier 통과 · 두 파일 `eslint` 0 · `npm run typecheck` 0 · `gate.mjs 0345 --task T2` PASS 20s/180s, 변이 8/8 red.
    - 설계자 정정 대상: §11 목록 B·C의 `> = T` 두 줄 · §8 `noUnusedLocals` 행에 eslint 사실. 줄별 `eslint-disable` 주석은 줄 수가 바뀌고, lint 설정 예외는 §18 밖이라 후보에서 뺐다.
  - 범위 밖(기존 상태): `npm run lint`(`--fix`)가 HEAD에도 있는 prettier 경고 파일 다수(보호 사본 2개 포함)를 재포맷한다. 되돌리고 `npx eslint ./src ./scripts`(`--fix` 없음)로 쟀다 — 120 problems(오류 6 · 경고 114), 오류는 위 6건뿐. 0343 r1 기록과 같은 상태다.
- 테스트 파일 규칙: 추가 시험은 보호 사본 3개뿐이고 UT는 없다(plan에 MD 노드 없음). 두 계약 시험은 최상위 `vi.setConfig(scaledBudget(…))` · 자식 프로세스·git·SQLite 없음(unit 풀), 문서 시험은 파일 읽기만이고 `ALLOWED.n.policy`에 등록했다. `check-test-budgets` 0.
- 게이트 밖 확인: `vitest run src/shared scripts/policy` 129파일·3631건 통과 · `node --test scripts/*.test.mjs` 1548건 통과 · §10 census(plan 명령 그대로) "검색 19줄 · 운반 후보 0 · 목록 16 · 제외 0 · 미분류 0 · 목록만 0".
- CI: push 뒤 GitHub Actions의 lint 단계는 위 PLAN_GAP으로 red가 예상된다. 로컬 대응: `npm run typecheck` 0 · `check-migrations-appendonly`·`check-test-budgets`·`check-product-naming`·`check-doc-inventory --check`·`check-ui-thread`·`check-compositor-rules` 모두 0 · `docs/generated/inventory.md` 변화 없음. 전체 vitest와 빌드 스모크는 돌리지 않았다.
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

---

## [구현자 기입] 구현 보고 (r1.1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | ΔV1 ②대로 두 줄만 고침 — `session-events.ts:73` `Checked` 결과 `T` → `[_Missing, _Extra, _Unenclosed, _Clash] extends [never, never, never, never] ? T : never` · `ipc.ts:882` `SuccessorTable` 결과 → `[_Missing, _Extra] extends [never, never] ? T : never`. 보호 사본 3개는 다시 복사하지 않음(게이트 `보호 시험 3/3 동일`). |
| 게이트 결과 | [`evidence/gate/r1.1.md`](evidence/gate/r1.1.md) **PASS** — 51s/600s · 보호 3/3 · pair 4/4(VP-01 7/7 · VP-02 3/3 · VP-03 2/2 · VP-04 통과) · 변이 16/16 red · `--task T2` 단독 PASS 19s/180s(M1~M7·M16 red). T1 단독 재실행은 안 함 — 이 변경은 목록 A(`acp/v2.ts`)를 건드리지 않고 전체 게이트에서 M8~M15 red 확인. |
| 설계 대비 차이 | 해당 없음 — ΔV1 ②의 두 줄 원문 그대로. 줄 수 불변(A2 `16-92`·A3 `833-887`). |
| Product/UX 파생 검토 | 해당 없음 — 타입 전용, 사용자 대면 문자열·상태 변화 0. |
| 발견 | ① `npm run lint`(`--fix`)가 HEAD 밖 파일 32개를 재포맷 → `git checkout`으로 되돌림, 커밋 제외(이 턴 실행분). lint 결과 오류 0 · 경고 20(편집 두 파일은 `eslint --max-warnings 0` · `prettier --check` 통과). ② 작업 트리에 `app/node_modules`가 없어 첫 게이트가 전 pair 실패(환경) → `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts`로 설치, DB 스위트 아님이라 `better-sqlite3` 빌드 생략. ③ typecheck 3분할 exit 0. |

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| — | 없음(verify 1회째 PASS) | [`verify.md`](verify.md) | — | 종료 |

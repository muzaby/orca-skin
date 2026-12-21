# ACP v2 기반 세션 구조 재설계 — 기획안

> **상태: 합의(사용자 2026-12-11).** 에이전트 호스트의 메시지 처리를 ACP v2 세션 모델로 다시 세우는 시리즈(H1~H8)의
> 맥락 문서다. 다른 에이전트가 구현을 맡을 때 "왜 이렇게 하는가"를 설명하려고 둔다.
> **정본이 아니다** — 계약은 [0345 plan](plan.md)(구현 뒤에는 ADR-015)이, 진행 순서와 차례는 [보드](../INDEX.md)가 갖는다.
> 이 문서와 plan이 어긋나면 plan을 따른다. 코드 근거의 경로는 저장소 루트 기준이고, 줄 번호는 2026-12-11 코드 기준이다.

## 1. 한눈에

에이전트 호스트는 지금 턴을 `oo:chat:send` 요청 단위로 추정한다. 이것을 ACP v2 세션 모델로 바꿔, 하네스가 사용자 메시지를
**삽입한 사실(`messageId`)**과 **세션 상태(running·requires_action·idle + stopReason)**로 일을 표현한다.

| 축 | 지금 | ACP v2 기준 |
|---|---|---|
| 턴 경계 | 요청마다 연 턴 구간(frame)의 타이밍으로 추정 | 세션 상태 running → idle 전이 |
| 입력 귀속 | 이벤트가 도착했을 때 열려 있던 턴 구간 | 하네스가 알려 준 삽입 메시지 id |
| 대기 메시지 | Orcinus orca 대기열 + submitted·미확정·고아 | 보류 prompt(받은 순서대로 삽입) → 삽입 뒤에는 철회 불가 |
| 하네스가 스스로 한 일 | 수신 대기 구간, 구간 밖 적체 | 상태를 바꾸지 않는 갱신, 또는 running |
| 끝 | `telemetry`·`error`·`turn.aborted` 셋, 경로 둘 | idle + stopReason 한 번 |
| 창으로 가는 출구 | 버스 3단계 + 직접 전송 + 백그라운드 공개 | 세션 발행기 하나, 세션마다 순서 유지 |
| 번호 | 없음 | 없음 — 메시지·도구 호출·작업은 id로, 순서는 세션 스트림의 도착 순서 |

- **계층 원칙**: ACP v2는 에이전트 호스트 안 **에이전트 포트**(하네스 어댑터 ↔ 세션 처리기)에서만 주 규약이다. 호스트 사이(창·데이터 호스트·셸)는 Orcinus orca 규약이고, ACP 값은 그 메시지의 **필드로만** 싣는다.
- **얻는 것**: 오귀속과 그 가드(0143·0153·0154)가 사라지고, renderer의 추측 규칙 넷이 상태 기반으로 바뀌며, hook의 `turn.end`가 idle 전이 하나로 정해진다.
- **비용**: 턴 처리 구조(세션 런타임 구간·턴 조정기·수신 대기 루프)를 세션 단위로 다시 짜고, renderer·데이터 호스트가 받는 이벤트 이름을 바꾼다. ACP v2는 preview라 바뀔 수 있다.

## 2. 왜 바꾸는가

hook 시스템(관찰 hook · 우측 패널 UI hook)을 지금 구조에 그대로 얹을 수 없었다. 원인은 hook이 아니라 턴을 다루는 방식이다.
옛 hook 계약 제거(0343)는 PASS로 끝났고, 버스를 유지하던 세션 발행기 설계(0344)는 이 재설계로 대체 종료했다.

| 지금 구조의 문제 | 지금의 보완 | 근거 |
|---|---|---|
| 하네스 출력이 어느 입력의 것인지를 그때 열린 턴 구간으로 추정한다 | CLI 유휴·적체 없음일 때만 보냄(0143) · 소속을 모르면 채널을 다시 띄움 · echo 영수증 유예(0154) | `app/src/agent/features/chat/post-turn.ts:2-5` · `:56-63` · `app/src/agent/features/sessions/session-runtime.ts:446-447` · `:647-648` |
| 하네스가 응답을 시작했지만 첫 출력 전에는 바쁨 표시가 서지 않아 Orcinus orca 입력이 끼어들 수 있다 | 없음(코드상 열린 창, 실측 필요) | `session-runtime.ts:711` |
| 턴의 끝이 `telemetry`·`error`·`turn.aborted` 셋이고 버스와 forward 두 경로로 나간다 | 받는 쪽이 종류로 판정 | `app/src/agent/features/chat/turn-coordinator.ts:379` · `:557-559` · `:694` · `:717` |
| 창으로 가는 출구가 흩어져 있다 | 0344 발행기 설계(대체 종료) | [0344 plan](../0344-session-publisher/plan.md) §8 |
| renderer가 턴 시작·끝·버블 위치를 추측한다 | 낙관 커밋 · 예약 경로 판정 · 자동 턴 감지 · 종류로 끝 판정 | `app/src/renderer/src/features/chat/store/chatStore.ts:1417-1429` · `:613-637` · `:608-611` · `app/src/renderer/src/features/chat/lib/sendAdmission.ts:4-23` |
| 화면 순서와 저장 순서가 갈릴 수 있다 | 턴-후 루프가 세션을 붙잡음(0153) | `post-turn.ts:37-41` |

- 하네스는 이미 "이 응답이 어느 입력의 것인가"를 id로 알려 준다(Claude `user_message_uuid`, OpenCode `parentID`). 지금은 이 정보를 오류 귀속(`responseInputIds`)에만 쓴다.
- **HAL3 기반 설계를 폐기한 이유**: HAL3는 클라이언트가 여러 요청을 동시에 내고 장치가 스스로 요청을 만들지 않는 파이프라인을 위한 것이다. 하네스는 세션마다 한 번에 하나를 처리하고, 스스로 입력을 넣고(작업 알림·예약 깨우기), 입력 여러 개를 한 응답으로 합친다.
- **ACP v2를 고른 이유**: 비교한 규약(AG-UI run, A2A task, MCP tasks, OpenAI Assistants run, ACP v1 prompt turn)은 모두 "요청 하나 = 실행 하나" 모델이다. ACP v2만 턴 객체를 없애고 삽입 id와 세션 상태로 대기 메시지·에이전트 주도 일·턴 뒤 백그라운드를 표현한다.

## 3. ACP v2 요지

원문: <https://agentclientprotocol.com/protocol/v2/schema.md>(2026-12-11 읽음, protocolVersion 2). v2는 preview라 바뀔 수 있다.

| 요소 | 규칙 |
|---|---|
| prompt 제출 | `session/prompt { sessionId, prompt, idempotencyKey? }`. 응답 `{ messageId }`는 에이전트가 사용자 메시지를 삽입한 뒤에만 온다. 같은 키로 다시 보내면 같은 messageId를 받고 새로 삽입하지 않는다 |
| 보류 | 어떤 상태에서도 prompt를 보낼 수 있다. 에이전트는 바로 삽입하거나 보류하고, 보류된 prompt는 받은 순서대로 삽입한다. 일이 진행 중이라는 이유만으로 거절하지 않는다 |
| 삽입 | `user_message`(같은 messageId)는 삽입보다 먼저 오지 않는다. prompt 응답과 `user_message`의 도착 순서는 정해지지 않는다. 삽입된 prompt는 철회할 수 없다 |
| 세션 상태 | `state_update`: running(foreground 일 진행) · requires_action(사용자 행동을 기다리며 막힘) · idle(foreground 일 없음) · unknown(에이전트가 foreground를 볼 수 없음) |
| 끝 | idle에 stopReason: end_turn · max_tokens · max_turn_requests · refusal · cancelled · error. 취소로 끝나면 cancelled가 필수이고, error일 때만 JSON-RPC 오류 객체를 싣는다 |
| 백그라운드 | idle에서도 상태를 바꾸지 않고 갱신을 낼 수 있다. `state_update.background`가 진행 중인 백그라운드 목록(terminal·tool_call·subagent)을 알린다 |
| 취소 | `session/cancel`은 foreground 일과 삽입 전 prompt(-32800으로 응답)를 멈춘다. 백그라운드는 계속된다. 남은 갱신을 보낸 뒤 idle(cancelled)을 보낸다 |
| 권한 | `session/request_permission { title, options, description?, subject? }`. 그 요청이 foreground를 막을 때만 requires_action이다 |
| 엔티티 | 메시지·도구 호출·터미널·압축은 "타입 + id"로 식별한다. 처음 보는 id의 갱신·조각도 엔티티를 만든다 |
| 턴 id | 없다. 일의 구간은 상태 전이로, 상관은 messageId로 한다 |
| 확장 | `_meta` 키는 역 DNS 접두, 사용자 정의 메서드·알림·열거 값은 `_`로 시작한다 |

갱신 종류 중 Orcinus orca가 쓰는 것은 `user_message` · `agent_message(_chunk)` · `agent_thought(_chunk)` · `tool_call_update` · `tool_call_content_chunk` · `state_update` · `usage_update` · `subagent_update` · `terminal_update` · `terminal_output_chunk` · `session_info_update` · `config_option_update` · `compaction_update` · `compaction_summary_chunk` · `notice`다. v2에는 `tool_call` 갱신이 없다 — 도구 호출 생성도 `tool_call_update`로 한다.

## 4. Orcinus orca 대응 모델

어댑터가 하네스를 ACP v2 agent로 감싸 입출력을 양방향으로 맡고, 세션 처리기는 그 포트만 부르는 client 쪽 정책을 맡는다.
발행기가 세션 이벤트를 세션 순서대로 저장·제목·창·hook 단계로 낸다. 턴은 따로 만들지 않고 running→idle 구간으로 둔다.

| 구성 요소 | 따르는 규약 | 맡는 것 |
|---|---|---|
| 하네스 어댑터(하네스마다) | ACP v2 agent | 하네스 입출력 양방향. 입력은 prompt·cancel·승인 응답·설정, 출력은 삽입 확인(messageId)·상태 보고·메시지·도구 호출·승인 요청. 하네스 전용 정책(SDK hook·`canUseTool`·MCP 제외)도 여기 둔다 |
| 세션 처리기(공통) | ACP v2 client 쪽 | Orcinus orca 대기열(보류 정책), 즉시 보내기(cancel 뒤 prompt), 구간 키, 발행기로 넘기기. 어댑터 포트만 부른다 |
| 세션 발행기(공통) | Orcinus orca 호스트 규약의 출구 | 세션마다 순서를 지켜 저장 → 제목 → 창 → hook 단계로 낸다 |
| renderer | Orcinus orca 창 규약 | 요청(보내기·취소·승인 응답·설정)을 보내고 세션 이벤트를 그린다. **ACP client가 아니다** |
| 데이터 호스트 | Orcinus orca 저장 규약 | 세션 이벤트를 저장한다. **ACP client가 아니다** |
| hook | 에이전트 호스트 안 관찰 | 발행기 마지막 단계에서 관찰만 한다(ADR-014) |

```mermaid
flowchart LR
  subgraph AH[에이전트 호스트]
    H[하네스 SDK/CLI] <-->|하네스 입출력| A[하네스 어댑터<br/>ACP v2 agent]
    A <-->|에이전트 포트 = ACP v2| P[세션 처리기<br/>ACP v2 client 쪽]
    P --> PUB[세션 발행기]
    PUB --> HK[hook 관찰]
  end
  R[renderer] -->|창 요청: 보내기·취소·승인·설정| P
  PUB -->|세션 이벤트 · ACP 값은 필드| R
  PUB -->|세션 이벤트 · 저장 명령| D[데이터 호스트]
```

메시지 수명:

1. **접수** — renderer가 prompt를 보낸다. `idempotencyKey`는 지금의 clientRequestId를 쓴다. 처리기는 바로 어댑터에 넘기거나 보류한다.
2. **보류** — Orcinus orca 대기열에서 받은 순서대로 기다린다. 이 동안 취소할 수 있고, 취소되면 -32800으로 답한다.
3. **삽입** — 어댑터가 하네스 신호로 삽입을 확인하면 messageId로 답하고 `user_message`를 낸다. 그 뒤로는 철회할 수 없고, 멈추려면 취소한다.
4. **하네스 자체 입력** — 하네스가 스스로 넣은 입력도 어댑터가 같은 `user_message`로 내고 출처를 `_meta`에 싣는다.

한 구간은 running으로 열려 idle로 한 번 닫힌다. 승인 대기는 foreground를 막을 때만 requires_action이고, 에이전트 호스트가 하네스를 볼 수 없으면(호스트 재기동·연결 끊김) unknown이다.

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> running: prompt 삽입 · 하네스 자체 입력
  running --> requires_action: foreground를 막는 승인 요청
  requires_action --> running: 승인 응답
  running --> idle: 끝(stopReason)
  requires_action --> idle: 취소(cancelled)
  idle --> unknown: 하네스를 볼 수 없음
  running --> unknown: 하네스를 볼 수 없음
  unknown --> idle: 다시 보임
```

## 5. 프로토콜 계층

| 경계 | 주 규약 | 주 메시지 | ACP 값의 자리 | 정본 |
|---|---|---|---|---|
| 하네스 어댑터 ↔ 세션 처리기(에이전트 호스트 안) | ACP v2 | prompt·cancel·승인 응답·설정 / `session/update`·승인 요청 | 규약 자체 | `app/src/shared/acp/v2.ts`(0345) |
| renderer → 에이전트 호스트(창 포트 요청) | Orcinus orca 창 규약 | `oo:chat:*` 요청 | prompt 내용 | `app/src/shared/ipc.ts`(CHANNELS) · `app/src/node/shared/protocol.ts` |
| 에이전트 호스트 → renderer(창 포트 통지) | Orcinus orca 창 규약 | 세션 이벤트 | 메시지 내용·도구 호출 상세·stopReason 같은 값 | `app/src/shared/session-events.ts`(0345) |
| 에이전트 호스트 ↔ 데이터 호스트(피어 포트) | Orcinus orca 저장 규약 | 저장 명령·통지(구간 시작·이벤트·끝, 사용자 메시지 커밋, 실패 기록) | 기록할 내용 | `app/src/node/shared/peer-protocol.ts` |
| 셸 ↔ 두 호스트 | Orcinus orca 셸 규약 | 준비·포트 전달·수명(바쁨·유휴·세션 삭제) | 없음 | `app/src/shared/host-protocol.ts` |

- **나누는 이유**: 호스트 규약은 ACP에 없는 일을 맡는다 — 창·세션 라우팅, 채널 소유, zod 검증, 저장 응답과 실패 통지, 호스트 재기동 정리, Orcinus orca 고유 데이터(대기열·프로젝트·worktree·산출물·예약·제목·활동). ACP 값이 필드로만 들어오면 ACP v2가 바뀌어도 변경이 포트와 그 값을 그리는 자리에서 멈춘다.
- **순서와 수명 보장**은 호스트 규약의 책임이다. [ADR-012](../../decisions/012-execution-contexts.md) 결정 5(턴 이벤트에 순번을 두지 않는다)는 그대로다.
- **NormalizedEvent 퇴역**: 지금 `NormalizedEvent`(`app/src/shared/ipc.ts:547`)는 어댑터 출력과 호스트 간 계약(창·저장)을 겸한다. 어댑터 출력은 ACP v2가, 호스트 간은 세션 이벤트가 맡고 이름은 퇴역한다. 실제 제거는 H5다.

## 6. 이벤트 어휘

이름과 동봉 규칙은 [0345 plan](plan.md) §5(표 A·B·D)가 정본이다. 요지만 옮긴다.

**세션 이벤트 이름(확정 — 0345 D-009)**: `session.message` · `session.tool` · `session.state` · `session.permission` · `session.task` · `session.info` · `session.compaction` · `session.notice` · `session.schedules` · `session.activity` · `prompt.queued` · `prompt.accepted` · `prompt.cancelled` · `artifact.published` · `worktree.progress`.

**동봉 규칙(0345 D-011)**: 세션 이벤트는 에이전트 포트가 낸 ACP 값을 **고치지 않고** 필드로 싣는다. 이벤트마다 실을 수 있는 ACP 값이 정해져 있고, 포트의 모든 갱신 종류는 어느 이벤트엔가 실리며, 이름은 ACP 갱신 종류·메서드와 겹치지 않는다. 도구 호출은 세션의 앞일이면 `session.tool`, 백그라운드 일이면 `session.task`다.

| 지금 이름 | 하는 일 | 에이전트 포트(ACP v2) | 세션 이벤트 |
|---|---|---|---|
| `session.updated` | 세션 확정과 패치(프로젝트·worktree·권한 모드) | `session_info_update` · `config_option_update`(모델·권한 모드는 설정 옵션 category `model`·`mode`) | `session.info` |
| `message.delta` · `message.completed` | 어시스턴트 텍스트 조각·완성 | `agent_message_chunk` · `agent_message` | `session.message` |
| `message.reasoning.delta` · `message.reasoning` | 생각 조각·완성 | `agent_thought_chunk` · `agent_thought` | `session.message` |
| `input.received` | 하네스가 스스로 넣은 입력 | `user_message` + 출처 `_meta` | `session.message` |
| `input.echo` | Orcinus orca 입력의 소비 신호 | 어댑터 안 삽입 판정 재료 — 포트에 나가지 않음 | 없음 |
| `message.committed` | 소비된 사용자 입력 기록·버블 승격 | `user_message`(삽입) + `session/prompt` 응답 | `session.message` · `prompt.accepted` |
| `message.queued` · `message.cancelled` | 대기열 표시·취소 | client 쪽 보류 · 취소 -32800 | `prompt.queued` · `prompt.cancelled` |
| `message.submitted` | 전달됨(취소 불가) 표시 | 없음 | 없음 — 삽입 전 prompt는 취소할 수 있다 |
| `tool.call.started` · `tool.call.completed` · `tool.call.retracted` | 도구 호출 시작·결과·철회 | `tool_call_update`(철회는 status `cancelled`) · `tool_call_content_chunk` | `session.tool` |
| `telemetry` · `turn.aborted` · `error`(턴 안) | 끝·중단·실패, 사용량 | `state_update` idle(end_turn·cancelled·error) + `usage_update` | `session.state` |
| `error`(턴 전 거절) | prompt 거절 | 없음 | 창 요청의 오류 응답 |
| `turn.retrying` | 재시도 안내 | `notice`(상태는 running 그대로) | `session.notice` |
| `turn.ended` · `response.boundary` | Stop hook 신호 · Work 표시 구간 | 없음 | 없음 — idle 전이와 `user_message`의 자리로 나타낸다 |
| `permission.requested` · `permission.resolved` | 승인 요청·해소 | `session/request_permission` 요청·응답 | `session.permission` |
| `subagent.task` · `background.task` · `background.call` · `background.control` | 서브에이전트·셸 작업, 호출, 중단 제어 | `subagent_update` · `terminal_update` · `terminal_output_chunk` · `tool_call_update` | `session.task` |
| `background.snapshot` · `background.connection` | 백그라운드 목록 · 하네스 연결 상태 | `state_update`의 `background` · `unknown` + `notice` | `session.state` |
| `session.compacted` | 압축 | `compaction_update` · `compaction_summary_chunk` | `session.compaction` |
| `session.schedules` | 예약 깨우기 목록 | ACP 확장(하네스 고유) | `session.schedules` |
| `output.captured` · `artifact.published` | 산출물 캡처·게시 | `output.captured`는 ACP 확장(SDK hook 캡처) | `artifact.published` |
| `worktree.preparing` · `chat.activity` | worktree 준비 · 세션 활동 | 없음 | `worktree.progress` · `session.activity` |
| `provider.message` | 하네스 원본 보존 | ACP 확장 | 없음 — 저장 규약의 기록 |

- `background.snapshot`은 처음 안의 `session.task`가 아니라 `session.state`로 정했다(0345 D-012) — ACP v2가 백그라운드 목록을 `state_update`에 싣고, 동봉 규칙이 그 값을 고치지 않기 때문이다.
- **ACP 확장 이름(0345 D-015)**: `_meta` 키는 `com.orcinus-orca/<이름>`, 사용자 정의 메서드·알림·갱신 종류·열거 값은 `_com.orcinus-orca/<이름>`이다(앱 id `com.orcinus-orca.app`). 확장 각각의 이름은 H3가 짓는다.
- 저장 규약(피어 포트)도 같은 원칙을 따른다 — 구간 시작·끝과 저장 명령은 Orcinus orca 메시지이고, 기록할 내용만 ACP 값으로 싣는다.

## 7. 하네스 대응

두 하네스 모두 ACP v2가 필요로 하는 신호를 이미 준다. 어댑터는 이 신호로 삽입과 상태를 스스로 판정해 ACP v2 agent처럼 보고한다. 도착 시점은 아직 실측하지 않았다(§12, H3).

| ACP v2 신호 | Claude | OpenCode |
|---|---|---|
| Orcinus orca prompt 삽입(`user_message`, messageId) | 응답 메시지의 `user_message_uuid`(응답을 연 입력)·`user_message_uuids`(함께 소비한 입력) — 값은 Orcinus orca가 붙인 uuid(`app/src/agent/adapters/claude/input-receipts.ts:24-33` · `:61-86`, `app/src/agent/adapters/claude/adapter.ts:1180`). UserPromptSubmit hook은 본문으로만 대조한다(`adapter.ts:753-759`) | 사용자 메시지 id = Orcinus orca가 정한 `messageID`(`app/src/agent/adapters/opencode/v1/channel.ts:386`) · 어시스턴트 메시지의 `parentID`(`app/src/agent/adapters/opencode/v1/map.ts:110` · `:126`). 지금의 `input.echo`는 서버 수락 시점이라 삽입과 다르다(`channel.ts:382-433`) |
| 하네스 입력 삽입(`user_message` + 출처) | wire 합성 메시지의 `origin`(`app/src/agent/adapters/claude/map.ts:721-732`) · UserPromptSubmit hook의 `source`(`input-receipts.ts:88-116`) | 합성 텍스트 조각, 출처는 늘 automatic(`app/src/agent/adapters/opencode/v1/native-input.ts:47-70`) |
| running 시작 | 첫 응답 메시지 또는 hook의 응답 열림 표시(`adapter.ts:753-756` · `:983-990`) | `session.status` busy(`channel.ts:541`) |
| idle + stopReason | `result` 메시지 → 사용량·끝(`adapter.ts:1048-1072`), 중단은 abort 경로 | `session.idle`·status idle(`channel.ts:554-556`), 메시지 오류(`map.ts:120-131`) |
| requires_action·권한 요청 | `canUseTool` 승인 콜백(`adapter.ts:186`) | `permission.asked`·`question.asked`(`channel.ts:478-510`) |
| 보류 | Orcinus orca 대기열. CLI 내부 대기열은 보이지 않는다(`app/src/agent/adapters/common/turn.ts:57-59`) | Orcinus orca 대기열. 서버의 실행 중 prompt 보류 방식은 확인 필요 |
| 백그라운드 | `task_*` → `background.task`(`app/src/agent/adapters/claude/background.ts:168-229`) | 백그라운드 자식만 낸다(0343 D-015) |

- 입력 방향도 지금 어댑터가 맡는다. Claude는 `pushTurn`이 모델·권한 모드·effort를 바꾼 뒤 입력을 넣고(`adapter.ts:1162-1186`), OpenCode는 `promptAsync`·`command`로 보내며(`channel.ts:348-404`) 승인 응답도 돌려준다. 세션 런타임은 하네스를 직접 보지 않고 어댑터의 `pushTurn`만 부른다(`session-runtime.ts:451-452`).
- 삽입 신호를 주지 못하는 SDK가 생기면 기본 규칙을 쓴다: "앞 구간이 idle로 끝난 뒤 첫 모델 출력 = 지금 전달된 Orcinus orca prompt의 삽입"(0069). 보류 정책이 한 번에 하나만 전달하면 성립한다.
- 어댑터가 어떤 신호를 주는지는 선언하게 하고, 엔진 동등성 계약 시험으로 같은 시나리오에서 같은 갱신 열이 나오는지 잠근다.

## 8. 지금 문제의 해소

| 문제 | 지금의 보완 | ACP v2 기준에서 |
|---|---|---|
| 출력을 열린 턴 구간으로 귀속 | 유휴·적체 없음일 때만 보냄, 채널 재기동, 영수증 유예 | 어댑터가 확인한 삽입 messageId로 귀속한다. 턴 구간·구간 밖 적체·잔여 버림·수신 대기 해제 밸브는 상태 보고와 보류 정책이 대체한다 |
| 하네스 응답 시작 직후 Orcinus orca 입력이 끼어듦 | 없음 | 어느 쪽이 먼저 처리돼도 삽입 id로 나뉘어 오귀속이 없다 |
| 끝 이벤트 셋·경로 둘 | 받는 쪽이 종류로 판정 | idle + stopReason 하나가 발행기 한 경로로 나간다 |
| 출구가 흩어짐 | 0344 발행기(버스 유지) | 세션 발행기 하나가 저장·제목·창·hook 단계를 갖고 세션마다 순서를 지킨다 |
| renderer 추측 넷 | 각각 따로 | inflight = running, 버블 위치 = `user_message` 삽입, 끝 = idle. 내가 보낸 prompt는 응답(messageId)이 올 때까지 보류로 표시한다 |
| 대기 메시지 상태(submitted·미확정·고아) | 상태 셋 + 강등 규칙 | 보류(취소 가능) → 삽입(철회 불가) 두 상태. 취소되면 -32800 |
| 입력 여러 개를 한 응답으로 소비, 턴 도중 하네스 입력 | 응답 경계(Work)와 사용자 행 기록 | 한 running 구간 안에 `user_message`가 여러 개 온다. 빈 '이어짐' 턴도 "사용량은 마지막 턴에만"도 필요 없다 |
| 화면 순서와 저장 순서의 갈림 | 턴-후 루프가 세션을 붙잡음 | 같은 발행기가 같은 순서로 둘에 보낸다 |
| 백그라운드 작업 | 별도 채널, 저장 뒤 공개 | 같은 세션 스트림의 갱신 + `state_update.background` 목록 |

- 남는 것: renderer가 partial을 메시지 키로 붙이는 규칙(`app/src/renderer/src/features/chat/reducer/chatReducer.ts:843-877`)은 ACP v2의 messageId·toolCallId 규칙과 같아 그대로다. 로드 중 실시간 우선(`chatStore.ts:1276-1279`)은 ADR-012 결정 5의 계약이다.
- 새로 지켜야 하는 것: 발행기는 세션마다 순서를 지킨다. 지금 산출물 확인 대기 줄은 턴마다 있어(`app/src/agent/app/agent-host/persistence-sender.ts:159-176`) 다음 구간 갱신이 앞 구간 idle보다 먼저 나갈 수 있다 — 이 줄을 세션 범위로 넓힌다(H2).

## 9. hook 설계에 주는 영향

hook 어휘는 세션 이벤트(그 안에 동봉된 ACP v2 값)에 대응하고, hook 설계가 요구한 보장(1회·짝·순서)이 상태 전이에서 바로 나온다. 투영기는 발행기 마지막 단계에서 세션 스트림을 읽는다.

| hook 설계의 hook | ACP v2 원천 | 보장이 나오는 곳 |
|---|---|---|
| `session.start` | 세션 확정 | 세션당 첫 확정 한 번 |
| `turn.start` | `state_update` running | idle에서 running으로 바뀔 때 |
| `turn.end` | `state_update` idle(stopReason, 사용량) | 구간마다 정확히 한 번. 서빙 오류는 error, 사용자 중단은 cancelled |
| `prompt.submit` | `user_message` 삽입(출처 포함) | 메시지마다 한 번, 삽입 순서대로 |
| `tool.before` · `tool.after` | `tool_call_update` 생성 · 완료 | toolCallId마다 짝. 결과 없이 끝난 호출은 idle 전에 완료(취소)로 닫는다 |
| `subagent.start` · `subagent.end` | `subagent_update` + `state_update.background` | 목록에 나타나기 전에 알리고, 빠지기 전에 최종 상태를 보낸다 |
| `approval.request` · `approval.resolve` | `session/request_permission` 요청·응답 | 요청마다 짝. foreground를 막을 때만 requires_action |
| `stream.delta` | `agent_message_chunk` · `agent_thought_chunk` | messageId마다 받은 순서 |

- 순서 보장은 "messageId·toolCallId마다 받은 순서 + 상태 전이 순서"다. ACP v2는 엔티티 종류를 넘는 전역 순서를 정하지 않는다.
- 우측 패널 UI hook(H7)은 `turn.end` = idle 전이로만 바뀐다.
- hook은 관찰만 한다([ADR-014](../../decisions/014-hooks-observe-only.md)).

## 10. 결정 현황

**정해진 것**

| 결정 | 내용 | 기록 |
|---|---|---|
| 기준 규약 | HAL3 기반 안 폐기, ACP v2 세션 모델 | 사용자 2026-12-11 · 0345 D-001 |
| 어댑터·처리기 역할 | 어댑터 = ACP v2 agent(입출력 양방향), 처리기 = client 쪽 | 0345 D-002 |
| 프로토콜 계층 | ACP v2는 에이전트 포트에서만, 호스트 간은 Orcinus orca 규약(ACP 값은 필드) | 0345 D-003 |
| 표기 | 산문 "Orcinus orca", 코드 `oo` | 0345 D-004 |
| ACP 타입 | 쓰는 부분만 `app/src/shared/acp/v2.ts`, 원문·날짜로 고정, 의존성 없음 | 0345 D-006·D-010 |
| NormalizedEvent | 퇴역(실제 제거는 H5) | 0345 D-007·D-012 |
| 세션 이벤트 이름·동봉 규칙 | §6 | 0345 D-009·D-011 |
| ACP 확장 이름 | `com.orcinus-orca/` · `_com.orcinus-orca/` | 0345 D-015 |
| ADR-012 결정 5 | 유지 | 0345 D-016 |
| 0344 | 대체 종료 — 출구 단일화는 H2가 잇는다 | 보드 · 이력 표 |

**남은 결정** — 각 handoff 설계 전에 사용자가 정한다.

| 결정 | 권장안 | 언제 |
|---|---|---|
| 실행 중에 들어온 prompt: 보류만인가, 실행 중 삽입(조향)도 허용하는가 | 보류만으로 시작하고 한 번에 하나만 하네스에 전달한다. 조향은 나중에 따로 연다 | H4 전 |
| 즉시 보내기의 동작 | `session/cancel` → 남은 갱신 → idle(cancelled) → 새 prompt 삽입(지금도 중단 뒤 보낸다, `app/src/agent/app/chat-turn/index.ts:73-83`) | H4 전 |
| 구간(running→idle) id를 어디까지 싣는가 | renderer 경계에는 싣지 않는다. 에이전트 호스트 안·데이터 호스트 저장 키·hook 맥락에만 둔다 | H4·H5 |
| 백그라운드 갱신을 저장 뒤 공개할지 | 저장 뒤 공개를 유지한다(`app/src/agent/features/chat/background-controller.ts:80-84`) | H2 |
| 기존 저장 데이터(`response_boundary` 조각 등) | 결정 필요 — 읽기에서만 해석할지, 마이그레이션할지(`app/src/data/infra/db/queries.ts:644-655`) | H5 전 |
| 셸 수명 이벤트 이름 | `session.busy` · `session.idle` · `session.deleted`, lease 의미 유지(`app/src/agent/app/agent-host/lifecycle-emitter.ts:3-5`) | H5 전 |
| hook 이벤트 이름 | 세션 이벤트 개념에 맞춘다 | H6 전 |
| ACP를 실제 하네스 전송으로 쓸지 | 지금은 모양만 맞추고 SDK 직접 사용을 유지한다. 별도 조사 뒤 정한다 | 보류 |
| 경계 어댑터의 코드 배치(ports & adapters 확장) | 별도 조사 | 보류 |

## 11. handoff 시리즈

동작을 바꾸는 단계는 H4·H5뿐이다. 각 handoff는 사용자 PC 10분 게이트 안에 둔다. 차례와 상태는 [보드](../INDEX.md)가 정본이다.

| 단계 | 내용 | 동작 | 선행 · 상태 |
|---|---|---|---|
| H1 — [0345](plan.md) | ADR-015 · ACP v2 부분집합 · 세션 이벤트 이름·동봉 표 · 퇴역 대응표 | 변화 없음 | plan/READY |
| H2 세션 발행기 | 출구를 하나로 모으고 버스 단계(저장·제목·중계)를 발행기 단계로 옮긴다. 산출물 확인 대기 줄을 세션 범위로 넓힌다 | 보존 | H1 뒤 |
| H3 어댑터 → ACP v2 agent 포트 | 어댑터가 하네스 입출력 양방향을 포트로 맡는다. 하네스 신호 ↔ ACP 값 대응·확장 이름·포트 메서드 묶음을 정하고 §12 실측을 한다. 아직 판정에는 쓰지 않는다. 셋으로 나눈다 — [0347](../0347-acp-agent-port/plan.md)(공통 계약·수명 기계·Claude) · 0348(OpenCode) · H3b(내용 갱신) | 보존 | 0347 plan/READY |
| H4 세션 처리기 | 어댑터 포트만 부르는 client 쪽으로 바꾼다. 귀속은 삽입·상태 보고를 따르고 대기열을 보류 prompt로 다시 짠다. 가장 크다 | **변경**(오귀속 제거) | H3 실측 뒤 · 사용자 결정 |
| H5 호스트 간 규약 전환 | 창·피어 포트를 세션 이벤트로 바꾸고 renderer·데이터 호스트를 함께 옮긴다. 옛 이름을 지운다 | **변경**(표시 규칙) | H4 뒤 · 사용자 결정 |
| H6 에이전트 hook | 발행기 마지막 단계의 투영기, 관찰 `on`·상태 `reduce` | 추가 | H5 뒤 |
| H7 우측 패널 UI hook | `turn.end` = idle 전이 | 추가 | H6 뒤 |
| H8 카탈로그 store 통일 | 시리즈와 독립 | — | 언제든 |

## 12. 확인 필요·실측 (H3에서)

> 2026-12-11 0347 설계 턴이 실측했다 — 결과는 [0347 plan §8 표 M](../0347-acp-agent-port/plan.md). Claude: uuid 는 init·status 부터 실리고(첫 본문 전), 실행 중 입력은 도구 라운드 사이에 접혀 다음 status 에 더해지며, replay 플래그 없이도 삽입을 안다. OpenCode: 사용자 메시지 저장이 busy 보다 먼저이고 실행 중 prompt 도 바로 저장돼 접힌다. 하위 에이전트·AskUserQuestion 표현은 H3b 로 넘겼다.

| 대상 | 확인할 것 | 왜 필요한가 |
|---|---|---|
| Claude | `user_message_uuid`가 첫 스트림 이벤트에 실리는지 | 삽입을 첫 partial보다 먼저 알아야 `user_message`를 제자리에 둔다 |
| Claude | UserPromptSubmit hook이 Orcinus orca 입력에서 언제 오고 id를 싣는지 | 지금은 본문으로만 대조한다(`input-receipts.ts:95-103`) |
| Claude | `user_message_uuids`의 순서가 입력 순서와 같은지 | 함께 소비된 메시지의 `user_message` 순서 |
| Claude | `--replay-user-messages` 없이도 작업 알림의 wire 메시지가 오는지 | 조향을 열지 않으면 이 플래그를 뺄 수 있다(`adapter.ts:678-685`) |
| Claude | 하네스가 자기 입력으로 응답을 시작한 직후 Orcinus orca 전달이 겹치는 경우 | §2의 열린 창이 실제로 생기는지 |
| Claude·OpenCode | 하위 에이전트를 ACP 하위 세션(`subagent_update` · 도구 내용 `session`)으로 낼지 | 세션 이벤트 페이로드(H5)가 이 표현에 달렸다 |
| Claude·OpenCode | AskUserQuestion·계획 검토를 `session/request_permission`으로 낼지 `elicitation/create`로 낼지 | ACP v2에 elicitation이 따로 있다 — elicitation이면 ACP 부분집합과 동봉 표를 넓힌다 |
| OpenCode | 실행 중 prompt를 서버가 어떻게 보류하는지, 여러 사용자 메시지를 한 응답으로 처리할 때 `parentID`가 무엇을 가리키는지 | 보류 정책과 삽입 신호 |
| OpenCode | `permission.asked`가 foreground를 막는지 | requires_action 판정 |
| OpenCode | ACP 지원 여부 | ACP 실제 전송 채택(보류) |
| Orcinus orca | 산출물 확인 대기 줄을 세션 범위로 넓혔을 때의 지연 | 다음 구간 표시가 DB 확인만큼 늦어진다(H2) |
| Orcinus orca | 데이터 호스트의 저장 단위(구간 키·실패 주인) | `response_boundary`가 맡던 실패 위치(`turn-coordinator.ts:298-329`)를 대신할 자리 |

## 13. 구현 에이전트를 위한 안내 — H1(0345)

1. 읽는 순서: 이 문서 → [0345 plan](plan.md) → `.agents/skills/handoff-impl/SKILL.md` → 루트·`app/`·`app/src/` `AGENTS.md`.
2. H1은 **타입과 문서만** 바꾼다. 런타임 코드·채널·저장을 건드리지 않는다. 새 의존성도 없다.
3. 타입 파일 셋은 plan §11 목록 A~C를 **그대로** 옮긴다(prettier 결과와 같다). 게이트의 등록 변이가 그 원문과 일치해야 한다 — 바꿔야 하면 PLAN_GAP으로 돌려보낸다.
4. 보호 시험 3개는 `gate.json protectedTests`대로 복사만 한다. 고치지 않는다(훅·CI가 막는다).
5. 문서 고침은 plan §11 "문서 고침" 표의 문장을 쓰고, ADR-015는 "ADR-015 내용"의 항목을 담는다. 문서에 코드에서 셀 수 있는 개수를 적지 않는다.
6. 게이트: 저장소 루트에서 `node .agents/skills/handoff-verify/scripts/gate.mjs 0345 --label r1`(예상 약 204초). 마지막에 `app/`에서 `npm run lint`와 `npm run typecheck`.
7. 표기: 산문 "Orcinus orca", 코드 `oo`. "Orca"라고 쓰지 않는다.

## 14. 출처

- ACP v2: [schema](https://agentclientprotocol.com/protocol/v2/schema.md) · [prompt lifecycle](https://agentclientprotocol.com/protocol/v2/prompt-lifecycle.md) · [extensibility](https://agentclientprotocol.com/protocol/v2/extensibility.md) · [elicitation](https://agentclientprotocol.com/protocol/v2/elicitation.md) · [initialization](https://agentclientprotocol.com/protocol/v2/initialization.md) · 생성 스키마 `schema/v2/schema.json`(GitHub `agentclientprotocol/agent-client-protocol`) — 2026-12-11 읽음.
- 비교: ACP v1 prompt turn · AG-UI runs · A2A task · MCP tasks(2025-11-25) · OpenAI Assistants 이전 안내.
- 저장소: [0345 plan](plan.md) · [0344 plan(대체 종료)](../0344-session-publisher/plan.md) · [0343 plan](../0343-hook-legacy-removal/plan.md) · [ADR-012](../../decisions/012-execution-contexts.md) · [ADR-013](../../decisions/013-execution-subject-layout.md) · [ADR-014](../../decisions/014-hooks-observe-only.md) · [실행 모델](../../arch/execution-model.md).
- 저장소 밖: hook 시스템 설계 문서(`orca-hook-system-design.md`, 2026-12-09) · 재설계 문서(Claude Docs, 2026-12-11).

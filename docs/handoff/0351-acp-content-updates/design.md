# H3b·H4b 설계 — 에이전트 포트의 내용·설정·사용자 응답 요청과 삽입 확정

> 재설계 시리즈(ADR-015)의 H3b(내용 갱신 → ACP 값)와 H4b(삽입으로 사용자 메시지 확정 · 포트 prompt 제출)를 **설계 하나 · 구현 여러 개**로 묶은 문서다(사용자 결정 2026-12-13). 결정과 대응 규칙은 여기 한 곳에 두고, 구현 handoff 마다 plan 은 이 문서를 인용해 V·보호 시험·`gate.json` 만 더한다. 차례와 상태의 정본은 [보드](../INDEX.md)다.

## 1. 한눈에

| 구현 handoff | 하는 일 | 동작 | 선행 |
|---|---|---|---|
| [0351](plan.md) 내용 갱신 | 어댑터 출력 → ACP 내용 갱신(메시지·생각·도구 호출·하위 세션·사용량·압축·재시도 알림·확장 종류)을 두 채널이 같은 대응으로 낸다. 처리기 상태는 채널 세션의 것만 센다 | 보존(그림자) | 0350 PASS |
| [0352](../0352-acp-config-options/plan.md) 설정 | `session/set_config_option` · `config_option_update` — 하네스별 설정 옵션, 처리기가 턴별·대화 중 설정을 포트로 바꾼다. 같은 공급자 안 모델 변경은 재시작 없이(0128 대체) | **변경**(같은 공급자 모델 변경 재시작 없음) | 0351 |
| H4b 삽입 확정·포트 prompt 제출 | 처리기가 포트 `prompt`(첨부·요구 앵커 포함)로 보내고, `user_message` 삽입으로 사용자 메시지를 확정한다. echo·첫 모델 출력 확정과 처리기의 `pushTurn` 경로를 지운다(설정은 0352 가 이미 포트로 보낸다) | **변경**(확정 시점) | 0352 |
| 사용자 응답 요청 | 도구 승인·계획 검토 = `session/request_permission`, AskUserQuestion·OpenCode 질문 = `elicitation/create`(form). 처리기 client 가 기존 승인 broker 로 잇는다 | 보존(경로 변경) | 0351 |
| 백그라운드 갱신 | 백그라운드 셸·하위 에이전트를 `terminal_update`·`terminal_output_chunk`·`state_update.background` 로 낸다 | 보존(그림자) | 0351 |

뒤 넷의 번호는 만들 때 `max+1` 로 받는다(보드 후보 행). 0351 뒤 차례는 설정 → H4b → 사용자 응답 요청 → 백그라운드 갱신이다 — 모두 두 어댑터 채널 파일을 고쳐 나란히 하지 않는다.

## 2. 사용자 결정 (2026-12-13)

| 질문 | 답 |
|---|---|
| H3b·H4b 묶음 | "H3b, h4b 를 한 번에 하는 방향으로 plan 작성" |
| 하위 에이전트 · AskUserQuestion·질문 · 계획 검토의 표현 | "Orcinus orca의 현재 구현보다 Acp v2 를 충실히 구현하는 형태로 결정하라" |
| 묶는 방식 | "설계 하나 · 구현 여러 개" |

## 3. 시리즈 결정

| ID | 결정 | 이유 |
|---|---|---|
| S-01 | 하위 에이전트는 ACP 하위 세션이다 — 부모 도구 호출 X 안의 일은 세션 `subagent:X` 의 갱신이고, 그 세션의 첫 갱신 전에 부모 세션에 `subagent_update` 와 X 의 내용 조각 `{type:'session'}` 을 낸다. 작업 단계는 하위 세션의 `state_update` 와 부모 쪽 `subagent_update.state` 거울이다 | ACP v2 subagents: 소개가 하위 세션 id 를 실은 모든 알림보다 먼저, 하위 갱신은 자동으로 흐르고, 하위 상태는 자기 sessionId 로 낸다 |
| S-02 | AskUserQuestion·OpenCode 질문은 `elicitation/create` form 이다. 계획 검토는 `session/request_permission`(subject 도구 호출, kind `switch_mode`)이다. ACP 필드가 없는 응답 값(수정 메모·구조화 코멘트·자유 회신)은 응답의 `_meta["com.orcinus-orca/resolution"]` 에 싣는다 | ACP v2 원값을 고치지 않고(0345 D-006), 원값에 없는 사실은 `_meta` 로 싣는다(extensibility — "custom data goes in `_meta`") |
| S-03 | 내용 대응은 하나다(`adapters/common/acp-content.ts`) — 두 채널이 어댑터 출력(NormalizedEvent)에서 같은 규칙으로 갱신을 만든다. 하네스 고유 신호(재시도)만 각 하네스 신호 대응(`acp-signals.ts`)이 낸다 | 두 하네스의 출력 어휘가 이미 같다. NormalizedEvent 가 경계에서 물러나도(H5) 이 대응이 어댑터 출력의 정본으로 남는다 — 한 번만 만든다 |
| S-04 | 하네스 신호 하나의 차례는 running·삽입 → 내용 → 끝이다. 내용 갱신도 세션을 정하기 전에는 수명 기계가 모았다가 차례대로 보낸다 | 삽입이 그 입력의 첫 출력보다 먼저(0347 D-006), 끝이 그 구간의 마지막 |
| S-05 | ACP 원값에 없는 하네스 고유 사실은 Orcinus orca 확장 갱신 종류다 — 예약 목록 `_com.orcinus-orca/schedules`, 산출물 캡처 `_com.orcinus-orca/output_captured`. client 는 확장을 따로 받는다(`AcpClientPort.extension`). 타입은 에이전트 호스트 안(`agent/adapters/common/acp-extensions.ts`)에 두고, 창·데이터 호스트가 쓰게 되는 handoff(H5)가 `shared` 로 옮긴다(실행 주체 배치 규칙 (m) — 0351 ΔV1) | ADR-015 결정 6 · ACP extensibility(밑줄 값 = 구현 고유 확장, 모르는 알림은 무시). ACP `update` 의 타입은 ACP 원값 그대로 둔다 |
| S-06 | ACP 필드가 없는 표시 값은 같은 이름의 `_meta["com.orcinus-orca/<필드>"]` 에 원형으로 싣는다 — H5 가 지금 표시를 지키는 데 쓴다 | 표시를 바꾸지 않고 ACP 원값만으로 옮길 수 없는 값(편집 미리보기·구조화 결과·비실행 사유·작업 메타·서명)이 있다 |
| S-07 | 처리기 상태(응답 중·끝난 구간)는 채널 세션의 것이다 — `subagent_update` 로 소개된 세션의 `state_update` 는 세지 않는다 | S-01 로 하위 세션이 자기 `state_update` 를 낸다. 0350 추적기는 세션을 가리지 않았다 |
| S-08 | **정정 — 0352 D-002·D-003·D-007(사용자 2026-12-14)**: 설정 id 는 하네스의 실제 개념(Claude `model`·`permission_mode`·`effort` / OpenCode `model`·`agent`·`variant`), 모델 선택지는 그 채널 공급자의 목록, 같은 공급자 모델 변경은 재시작 없이 `set_config_option(model)`. 아래는 처음 판이다. 설정 옵션은 `model`(category model) · `mode`(category mode, Orcinus orca 정규 권한 모드) · `effort`(category thought_level)다. 값 id 는 Orcinus orca 정규 id 다. 에이전트는 바인드할 때와 바뀔 때마다 `config_option_update`(전체 목록)를 내고, 요청한 client 몫은 응답보다 먼저 낸다 | ACP session-config-options. 하네스마다 적용 시점이 다르다(Claude 즉시 · OpenCode 다음 prompt) — ACP 는 "이후 작업에 적용"을 허용한다 |
| S-09 | 처리기는 포트 `prompt` 로 보낸다 — 본문 text · 이미지 `image` · 파일 `resource`(글)·`resource_link`(그 밖) 블록, 요구 앵커는 요청 `_meta["com.orcinus-orca/requirements"]`, `idempotencyKey` = 대기 배치 uuid. 턴마다 바뀐 설정은 prompt 전에 `set_config_option` 으로 보낸다 — 이 설정 몫은 0352 가 먼저 한다(push 전) | ACP prompt 는 ContentBlock 배열이다. 0347 D-010 이 첨부·앵커를 H4 로 미뤘다 |
| S-10 | 사용자 메시지 확정은 삽입이다 — 처리기 client 가 채널 세션의 `user_message` 를 받으면 그 자리를 프레임에 표지로 넣고, 턴 조정자는 표지에서 나가 있는 prompt 응답(messageId)으로 배치를 찾아 확정한다. 출처 `_meta` 가 있는 삽입은 하네스 입력으로 기록한다. echo 확정·첫 모델 출력 확정은 지운다 | ACP: messageId 는 응답으로만 안다. 표지는 같은 하네스 신호의 출력보다 먼저 프레임에 서서 확정이 그 응답의 첫 출력보다 앞선다 |
| S-11 | 승인·질문은 처리기 client 의 요청 메서드다(`requestPermission` · `createElicitation`). 처리기는 지금 프레임의 승인 위임(`requestApproval` → `ApprovalBroker`)으로 잇고 창·broker 는 그대로다. 하위 세션의 요청은 그 sessionId 를 싣고 채널 세션의 requires_action 을 만들지 않는다 | ADR-015 결정 1(처리기는 포트만 부른다) · 0347 D-012 |
| S-12 | 앞 handoff 보호 시험이 이 시리즈의 계약 확장과 겹치면, 설계 커밋이 그 원본·사본을 함께 고친다 — 현재 코드에서도 통과하는 쪽으로만(겹치는 핀을 빼거나 걸러 본다), 새 핀은 이 시리즈의 보호 시험이 갖는다 | 0343 ΔV1 선례. 사본을 먼저 넓히면 공유 브랜치가 미구현 시험으로 깨진다 |

## 4. 포트 계약의 최종 모양

| 쪽 | 메서드 | 더하는 handoff |
|---|---|---|
| agent(`AcpAgentPort`) | `prompt` · `cancel`(0347) · `setConfigOption` | 설정 · H4b(prompt 블록) |
| client(`AcpClientPort`) | `update`(0347) · `extension` · `requestPermission` · `createElicitation` | 0351 · 사용자 응답 요청 |

`shared/acp/v2.ts` 는 elicitation form(요청·응답·스키마)과 메서드 `elicitation/create` 를 더한다(사용자 응답 요청). `shared/session-events.ts` 의 `session.permission` 은 elicitation 요청·응답도 싣는다(같은 handoff). 0345 보호 시험의 두 핀(`AcpMethod`·`session.permission`)은 S-12 로 옮긴다. 확장 종류는 `agent/adapters/common/acp-extensions.ts`(0351 ΔV1)가 갖는다.

## 5. 내용 갱신 대응 — 0351

어댑터 출력 하나 → ACP 갱신. `세션` 열의 "부모"는 그 도구 호출이 난 세션(채널 세션 또는 하위 세션)이다.

| 어댑터 출력 | ACP 갱신 | 세션 | `_meta` |
|---|---|---|---|
| `message.delta` | `agent_message_chunk`(열린 메시지 id) | `parentToolRunId` 의 하위 세션 · 없으면 채널 | — |
| `message.completed` | `agent_message`(열린 id 또는 새 id) — 그 id 를 닫는다 | 같음 | `nativeMessageId` |
| `message.reasoning.delta` · `message.reasoning` | `agent_thought_chunk` · `agent_thought` | 같음 | `nativeMessageId` · `signature` |
| `tool.call.started` | `tool_call_update` — `toolCallId`=toolRunId · `title`·`name`=도구 이름 · `kind`(표) · `in_progress` · `rawInput` | 같음 | `nativeMessageId` · `providerTool` · `editPreview` |
| `tool.call.completed` | `tool_call_update` — 실행 안 됨(`nonExecution`) `cancelled` · 오류 `failed` · 그 밖 `completed` · `rawOutput` | 하위 세션이 있으면 그것, 없으면 시작한 세션 | `nativeMessageId` · `durationMs` · `subagentMeta` · `structuredOutput` · `nonExecution` |
| `tool.call.retracted` | id 마다 `tool_call_update` `cancelled` | 시작한 세션 | — |
| `subagent.task` | started: 하위 `state_update` running · 부모 `subagent_update`(state 거울) / settled: 하위 idle(완료 `end_turn` · 실패 `error` · 멈춤 `cancelled`) · 부모 거울 / progress·updated: 부모 `subagent_update` | 하위 · 부모 | `task`(단계와 그 필드) |
| `telemetry`(usage 있음) | `usage_update` — `used`=contextTokens · `size`=contextWindow · `cost`=costUsd USD | 채널 | `usage` |
| `session.compacted` | `compaction_update` completed | 채널 | `nativeMessageId` · `trigger` · `preTokens` · `postTokens` |
| `session.schedules` | `_com.orcinus-orca/schedules` | 채널 | — |
| `output.captured` | `_com.orcinus-orca/output_captured` | 채널 | — |
| Claude `system/api_retry`(main) · OpenCode root `session.status` retry | `notice` warning "재시도 n/m"·"재시도 n" — running 그대로 | 채널 | — |
| 하네스 입력·끝·오류 | 수명 기계(0347·0348) | — | — |
| 처리기·창이 만드는 이벤트(대기·확정·활동·worktree·승인·산출물 게시) · `input.echo` · `response.boundary` · `turn.ended` · `session.updated` | 없음 — `session.updated` 의 모델·권한 모드는 설정 handoff 의 `config_option_update` | — | — |

도구 종류 표(대소문자 무시): read·notebookread → read · edit·multiedit·write·notebookedit·patch → edit · grep·glob·ls·list → search · bash·bashoutput → execute · webfetch·websearch → fetch · exitplanmode·enterplanmode → switch_mode · 그 밖 other. 메시지 id 는 대응이 만든다 — 열린 id 는 같은 세션·종류의 완성이 닫고, 응답의 끝(사용량·오류·중단)이 모두 버린다.

## 6. 사용자 응답 요청

| 지금(`PermissionAction`) | ACP | 응답 → `ApprovalResolution` |
|---|---|---|
| `tool_approval` | `session/request_permission` — `title`=도구 이름, subject 도구 호출(`toolCallId`=toolUseId · `name` · `kind` · `rawInput` · `pending`), 선택지 `allow_once` 허용 · `allow_always` 세션 동안 허용 · `reject_once` 거부 | selected allow_once → allow · allow_always → allow + `updatedPermissions`(session) · reject_once·cancelled → deny. 메시지·interrupt·수정 입력은 `_meta` resolution |
| `plan_review` | `session/request_permission` — subject 도구 호출 kind `switch_mode`, 내용에 계획 글, 선택지 `allow_once` 승인 · `reject_once` 거부 | allow → 승인(모드 전환 동봉은 어댑터가 지금처럼) · reject → 거부 · 수정 메모·구조화 코멘트는 `_meta` resolution 의 `message`·`planFeedback` |
| `ask_question` | `elicitation/create` form — 질문 i 마다 속성 `q<i>`(단일: string+oneOf `{const,title,description}` · 복수: array+items.anyOf), 직접 입력 `q<i>_other`(string), 자유 회신 `response`(string). `title`=header · `description`=질문 | accept → allow(answers = 질문 → 선택 라벨 · 직접 입력 · 복수는 배열, response) · decline·cancel → deny(건너뜀) |

공급자 좌표(`providerRequest`)는 요청 `_meta["com.orcinus-orca/providerRequest"]` 다. 하위 세션의 요청은 그 sessionId 를 싣는다. requires_action 은 채널 세션의 요청이 나가 있는 동안이다(지금의 `onUserWait` 를 대신한다).

## 7. 설정

> **정정 — [0352 plan](../0352-acp-config-options/plan.md) D-002·D-005·D-006 이 정본이다.** 아래 표의 OpenCode 칸(mode → agent, effort → variant)은 대체됐다 — OpenCode 는 `agent`·`variant` 를 따로 알린다.

| configId | category | 값 | Claude 적용 | OpenCode 적용 |
|---|---|---|---|---|
| `model` | model | 정규 모델 id | `setModel` | 다음 prompt 의 모델 |
| `mode` | mode | 정규 권한 모드 | `setPermissionMode` | 다음 prompt 의 agent |
| `effort` | thought_level | 정규 effort | `applyFlagSettings({effortLevel})` | 다음 prompt 의 variant |

하네스가 스스로 바꾼 값(Claude status 의 권한 모드)도 `config_option_update` 로 낸다.

## 8. 삽입 확정·포트 prompt 제출 — H4b

> **정정 — [0353 plan](../0353-acp-prompt-submission/plan.md) D-001~D-004(사용자 2026-12-14)**: H4b 는 0353 포트 prompt 제출(스폰 첫 입력도 세션 열기 → prompt) → 0354 삽입 확정으로 나눈다. 대조는 ACP 표준(prompt 응답 messageId)이고 `_meta` 키 되돌리기는 쓰지 않는다. '전달됨'은 prompt 를 보내는 순간이다. 하네스 입력 기록 이전은 H5 다.

| 지금 | 바뀐 뒤 |
|---|---|
| 처리기 → `pushTurn(text, attachments, 설정)` | 바뀐 설정 → `setConfigOption` → `prompt(blocks, idempotencyKey)` |
| 확정 = `input.echo`(uuid·본문) 또는 첫 모델 출력 | 확정 = 채널 세션의 `user_message` — 표지 → 나가 있는 prompt 응답의 messageId 로 배치 |
| 하네스 입력 기록 = `input.received` | 출처 `_meta` 가 있는 `user_message`(0347 D-005) |
| 취소 = 대기 배치 취소 · 전달됨 표시 | 보류 중 취소는 그대로 · 삽입 전 prompt 는 -32800(채널 닫힘) |

## 9. 남은 결정·경계

| 항목 | 처리 |
|---|---|
| 하위 세션 id 의 영속 | 채널 범위의 id 다. 저장·재로드에서의 id 는 H5 가 세션 이벤트와 함께 정한다 |
| 메시지 id 의 영속 | 대응이 만든 채널 범위 id. 하네스 id 는 `_meta` nativeMessageId — H5 |
| 수동 압축 요약 | 지금 `message.completed` 로 나와 `agent_message` 가 된다. `compaction_update.summary` 로 옮기는 일은 표시를 바꾸므로 H5 |
| `state_update.background` · `unknown` | 백그라운드 목록과 터미널 갱신은 §1 의 백그라운드 갱신 handoff 다(0347 D-001 의 H3b 범위를 그 handoff 로 나눈다). `unknown` 을 낼 하네스 신호는 없다 — 두 하네스 모두 foreground 를 늘 안다(0347 표 M) |
| 원본 보존(`provider.message`) | 저장 규약의 기록 — H5 |
| ACP 실제 전송 · elicitation url 모드 | 쓰지 않는다 |

## 10. 출처

- ACP v2: extensibility · elicitation · subagents · tool-calls · session-config-options · prompt-lifecycle(https://agentclientprotocol.com/protocol/v2/, 2026-12-13 읽음)
- [ADR-015](../../decisions/015-acp-v2-session-protocol.md) · [ADR-017](../../decisions/017-acp-agent-port.md) · [ADR-018](../../decisions/018-acp-session-processor.md) · [0345 재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) §6·§12 · [0347 plan](../0347-acp-agent-port/plan.md) D-001·D-003·D-010·D-016 · [0350 plan](../0350-acp-session-processor/plan.md) D-013

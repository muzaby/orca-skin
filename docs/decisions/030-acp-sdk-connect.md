# ADR-030 — 어댑터 채널은 ACP SDK `agent()` 앱이고, 세션 처리기는 채널마다 `client()` 앱으로 연결한다

- 상태: 수락
- 날짜: 2026-12-23
- 관련 문서: [구현 계획](../handoff/0366-acp-sdk-connect/plan.md) · [H5 시리즈 설계](../handoff/0359-session-events-storage/design.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-026](026-acp-sdk-adoption.md)(결정 7 을 이 결정이 끝낸다) · [ADR-017](017-acp-agent-port.md)(포트 묶음 · 그림자 단계를 대체한다) · [ADR-023](023-acp-user-requests.md)(결정 2 · 4 의 포트 메서드와 승인 콜백 예외를 대체한다)

## 문제

- [ADR-017](017-acp-agent-port.md)의 에이전트 포트는 SDK 타입을 따르는 직접 호출이었다. ACP 가 정한 초기화 · 능력 협상 · 요청 취소 · 오류 모양 · 메시지 순서를 저장소가 손으로 흉내 냈다.
- 같은 채널의 일이 두 길로 나뉘었다. 중단의 결과는 채널 함수(`interrupt`)가, 개발용 흉내의 승인은 턴 요청의 콜백이 따로 날랐다.
- 사용자 결정(2026-12-15 · 12-16): ACP 는 공식 SDK 로 다루고, ACP 를 다루는 자리가 나뉘지 않는다.

## 결정

1. **채널마다 연결 하나.** 어댑터가 돌려주는 채널(`LiveTurn`, `app/src/node/adapters/common/types.ts`)은 SDK `agent()` 앱을 `agent` 로 갖고, 앱은 `app/src/agent/adapters/common/acp-agent-app.ts` 한 곳이 만든다. 세션 처리기는 채널을 띄우는 자리에서 `app/src/agent/features/sessions/acp-channel.ts` 의 `client()` 앱으로 같은 프로세스 안에서 연결한다. 개발용 흉내(`MockAdapter`)도 같다.
2. **연결 하나로 오가는 것.** 처리기 → 채널: `initialize` · `session/prompt` · `session/cancel` · `session/set_config_option` · `terminal/cancel` · `tool_call/cancel` · `session/close` 와 확장 요청 셋. 채널 → 처리기: `session/update`(확장 갱신 포함) · `session/request_permission` · `elicitation/create`. 낸 차례가 받는 차례다.
3. **여는 차례.** 처리기는 연결과 함께 `initialize` 를 보내고 답을 기다리지 않은 채 입력을 보낸다. ACP 는 초기화 전에 다른 메시지를 받지 않으므로 채널은 그 전에 낸 것을 모았다가 초기화 뒤 낸 차례로 보낸다. 채널을 여는 값(세션 · 작업 폴더 · 설정)은 지금처럼 `sendMessage` 요청이 준다 — `session/new` · `session/list` · `session/resume` 은 등록하지 않는다.
4. **내리는 차례.** 처리기는 `LiveTurn.close()` 로 하네스를 바로 닫고 `session/close` 를 보낸다. 답은 채널이 닫으며 낸 갱신 뒤에 오므로, 그 답 뒤에 프레임을 끝내고 연결 종료 사실을 기록하고 연결을 닫는다. 다음 채널은 앞 채널이 다 내려간 뒤에 띄우고, 앱 종료는 모든 채널이 다 내려갈 때까지 기다린다.
5. **중단.** ACP 의 `session/cancel` 은 답이 없는 알림이다. 남은 입력과 실패는 확장 요청 `_com.orcinus-orca/session/cancel_result` 가 돌려준다. 멈춘 턴은 확장 요청 `_com.orcinus-orca/delivered` 의 답이 오면 끝난다 — 중단 전에 낸 것과 중단을 받으며 낸 것까지 그 턴에 닿고, 하네스가 멈추기를 기다리지는 않는다.
6. **오류는 코드 · 메시지 · 데이터다.** 원 오류(`cause`)와 오류 클래스는 연결을 건너지 않는다. 넘기지 못한 입력은 어댑터가 원 오류를 분류해 `com.orcinus-orca/error` 로 싣고 원 오류는 어댑터 쪽 로그(`acp.prompt.unsent`)에만 남긴다. 턴의 실패는 하나다 — 채널이 먼저 알린 실패가 그 턴의 실패이고, 뒤따른 입력 거부는 버린다.
7. **사용자 응답 요청은 모두 이 연결로 묻는다.** 처리기는 어떤 어댑터에도 승인 콜백을 넘기지 않는다. 답하지 못한 요청(모르는 메서드 · 닫힌 연결)과 취소된 뒤의 답은 허락이 아니며, 이미 취소된 요청은 묻지 않는다. 보존 뒤 복구로 하네스 세션 id 가 다르면 채널이 갱신과 요청의 세션을 Orcinus orca 세션 id 로 바꿔 낸다.
8. **그림자 기록기를 지운다.** [ADR-017](017-acp-agent-port.md) 결정 8 의 기록기와 `acp.update` 로그는 그림자 단계의 관찰 장치였다.

## 포기한 것

- **`session/new` 등으로 채널 열기**: 여는 값의 대부분(확장 · 자격 증명 · 복구 이력 · 도구 문맥)은 ACP 에 자리가 없다. 표준 메서드로 옮기면 같은 값을 `_meta` 로 다시 날라야 한다.
- **중단 결과를 갱신으로 알리기 · 채널 함수로 직접 읽기**: 갱신은 어느 중단의 결과인지 말하지 않고, 직접 호출은 연결 밖의 길을 남긴다.
- **멈춘 턴을 중단 결과까지 붙잡기**: 멈추지 않는 하네스가 화면을 붙잡는다. 시간 제한을 두는 안은 값을 정할 근거가 없다.
- **별도 프로세스 · stdio 전송**: 어댑터와 처리기는 한 호스트 안에 있다. 값은 JSON 이라 나중에 스트림만 바꾸면 된다.
- **남긴 직접 경로**: 옛 입력 길(`acpPrompt` 를 알리지 않는 채널의 `pushTurn` · `submitInitial`, 개발용 흉내만 쓴다)과 턴 요청의 콜백 셋 — 권한 모드 보고(`onPermissionModeChanged`) · 대기 단계(`onWaitPhase`) · 보존 뒤 복구의 입력 확인(`recovery.onPrompt`). 연결로 옮기는 일은 보드의 후보가 갖는다.

## invariant

- 어댑터 채널과 세션 처리기 사이의 ACP 메시지는 채널마다 하나인 SDK 연결로만 오간다. SDK 앱을 만드는 자리는 `acp-agent-app.ts`(agent) 와 `acp-channel.ts`(client) 뿐이다 — `app/scripts/policy/acp-sdk-connect.test.ts` 가 강제한다.
- 채널이 낸 차례가 처리기가 받는 차례다. 받는 쪽이 던져도 채널은 이어진다.
- 연결로 내는 값은 JSON 이고 SDK 스키마에 맞는다. SDK 는 모르는 칸을 지우고 형식이 틀린 갱신을 버리므로 어댑터 시험의 공용 client(`app/src/agent/adapters/common/acp-connection.testfixture.ts`)가 낸 원문과 받은 값을 대조한다.
- `session/close` 의 답 뒤에는 그 채널의 갱신이 없다. 다음 채널은 그 뒤에 뜬다.
- 연결을 건넌 오류에 공급자의 원문을 싣지 않는다.

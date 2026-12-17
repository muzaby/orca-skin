# ADR-026 — ACP 타입·메서드 상수·오류는 `@agentclientprotocol/sdk` 에서 가져오고, SDK 는 프록시 한 곳으로만 들인다

- 상태: 수락 (타입·메서드 상수·오류 교체 완료, SDK 앱·연결 API 는 H5)
- 날짜: 2026-12-15
- 관련 문서: [구현 계획](../handoff/0358-acp-sdk-adoption/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md)(결정 3 의 "SDK 의존성 없음"을 대체한다) · [ADR-017](017-acp-agent-port.md) · [ADR-030](030-acp-sdk-complete.md)(SDK 앱·연결 API 를 얹는다)

## 문제

- ADR-015 는 ACP v2 스키마에서 쓰는 부분만 손으로 옮기고 SDK 의존성을 두지 않았다. 그 뒤 ACP v2 를 구현한 공식 TypeScript SDK(`@agentclientprotocol/sdk`)가 v2 진입점을 냈다 — 스키마에서 생성한 타입, 메서드 상수, JSON-RPC 오류(`RequestError`), 앱·연결 API 를 갖는다.
- 손으로 옮긴 타입은 스키마가 바뀔 때 따라가지 못한다. 저장소가 직접 만든 ACP 계층 중 SDK 에 같은 것이 있는 부분을 남기지 않는다(사용자 결정 2026-12-15).

## 결정

1. **의존성**: `@agentclientprotocol/sdk` 를 정확한 버전으로 고정한다(`app/package.json`). v2 는 SDK 의 어느 릴리스에서든 호환이 깨질 수 있어 범위 버전을 쓰지 않는다. ESM 전용이라 main 번들에 포함한다(`app/electron.vite.config.ts` 의 externalizeDeps 제외 목록).
2. **진입점**: ACP v2 experimental 진입점 `@agentclientprotocol/sdk/experimental/v2`(v2 초안의 stable 기능 집합)를 쓴다. 쓰는 메서드 — `session/prompt` · `session/cancel` · `session/set_config_option` · `session/request_permission` · `session/update` · `elicitation/create` · `terminal/cancel` · `tool_call/cancel` — 와 갱신·내용 종류가 모두 이 진입점에 있어 `/unstable` 은 쓰지 않는다.
3. **프록시 층 한 곳(두 파일)**: SDK 를 import 하는 자리는 프록시 층뿐이다 — 타입 프록시 `app/src/shared/acp/sdk.ts`(`export type *`, 창·두 호스트 공용)와 값 프록시 `app/src/agent/adapters/common/acp-sdk.ts`(`export *`, 에이전트 호스트). 값(메서드 상수 · `RequestError` · H5 의 앱·연결 API)은 에이전트 호스트만 쓰므로 실행 주체 배치 규칙 (m)(`app/scripts/check-ui-thread.mjs`)이 그 파일을 `src/agent/` 에 두게 하고, `shared` 의 타입 층(`v2.ts`)은 `shared` 밖을 import 하지 못해 타입 프록시가 따로 있다. 소비 코드는 타입을 타입 프록시에서 `import type` 으로, 값을 값 프록시에서 import 한다. 진입점 경로 문자열은 두 프록시에만 있다. `app/scripts/policy/acp-sdk-proxy.test.ts` 가 자리(import · export from · `import()` · `require` · `vi.mock` · 타입의 `import()`)와 상관없이 그 이름으로 시작하는 문자열을 세어 강제하고, 타입 프록시가 타입만 내는지도 본다.
4. **타입은 SDK 타입을 좁힌 층이다(`app/src/shared/acp/v2.ts`)**: SDK 와 같은 타입은 별칭으로 둔다. 다른 것은 SDK 타입에서 좁힌 필드만 바꾼다 — 쓰는 메서드·갱신·내용 종류만, 닫힌 값 목록(SDK 는 `ToolKind`·`ToolCallStatus` 처럼 `| string` 으로 열려 있다), 스키마의 `minItems: 1` 배열은 비지 않은 튜플(SDK 는 `Array`)이다. 좁힌 타입은 SDK 타입에 대입된다. 파일은 타입만 낸다.
5. **메서드 상수**: ACP 메서드 이름은 SDK `methods` 상수에서 쓰고(`app/src/agent/adapters/common/acp-requests.ts` · `app/src/agent/features/sessions/session-runtime.ts`), `AcpMethod` 타입도 그 상수의 값으로 만든다. 확장 메서드 이름은 SDK `ExtensionMethod` 에 맞춘다.
6. **오류**: `AcpPortError`(`app/src/agent/adapters/common/acp-port.ts`)는 SDK `RequestError` 를 상속한다 — 코드·메시지·데이터는 SDK 의 것이고, 앞 handoff 의 처리기·시험이 읽는 `error` 보기와 원 오류(`cause`)를 함께 갖는다. 오류 코드 상수는 SDK 가 숫자 상수를 내지 않으므로 `RequestError` 팩토리(`requestCancelled` · `invalidParams` · `internalError` · `methodNotFound`)의 코드를 읽는다.
7. **앱·연결 API 는 H5**: 어댑터를 SDK `agent()` 앱, 처리기를 `client()` 앱으로 `connect` 로 잇는 일은 H5 가 한다. SDK 연결은 메시지를 다음 이벤트 루프 작업에 배달하는데, 지금 처리기는 같은 하네스 신호 묶음의 ACP 갱신을 그 묶음보다 먼저 받는다는 순서에 기댄다(구간 끝 판정 · 삽입 표지 · 중지 대상). H5 에서 어댑터 출력 묶음이 사라지면 그 순서 의존도 사라진다(사용자 결정 2026-12-15). 그때까지 포트(`AcpAgentPort` · `AcpClientPort`)는 SDK 타입을 따르는 직접 호출이다.

## stable 전환

ACP v2 가 SDK 의 stable 진입점으로 옮겨 가면 소비 코드는 고치지 않고 아래 네 줄만 바꾼다.

| 파일:줄 | 바꾸는 것 |
|---|---|
| `app/src/shared/acp/sdk.ts:7` | `export type * from` 의 경로를 새 stable 진입점으로 |
| `app/src/agent/adapters/common/acp-sdk.ts:4` | `export * from` 의 경로를 같은 진입점으로 |
| `app/scripts/policy/acp-sdk-proxy.test.ts:19` | 정책 시험의 기대 진입점 `ENTRY` 를 같은 경로로 |
| `app/package.json:35` | SDK 버전을 그 진입점이 있는 정확한 버전으로 |

바꾼 뒤 `app/src/shared/acp/*.contract.test.ts`(SDK 타입과의 대입) · 정책 시험 · 처리기·어댑터 시험을 돌린다. 새 진입점이 v2 를 기본으로 삼으면 `v2.ts` 의 좁히기는 그대로 SDK 타입에 대입되는지만 확인한다.

## 포기한 것

- **손으로 옮긴 타입 유지**: 스키마가 바뀔 때 따라가지 못한다. SDK 와 같은 부분은 남기지 않는다.
- **SDK 타입을 좁히지 않고 그대로 쓰기**: SDK 타입은 열린 값(`| string`)·빈 배열·쓰지 않는 갱신(`plan_update` 등)·내용(`audio`)을 받는다. Orcinus orca 는 이 값을 만들기만 하므로 컴파일러가 쓰는 부분 밖의 값을 막게 한다(앞 handoff 의 보호 시험이 잠근 판정).
- **프록시 한 파일**: 값까지 `shared` 한 파일에서 내면 그 파일이 에이전트 호스트만 값으로 닿는 파일이 되어 배치 규칙 (m) 을 어긴다. 타입과 값을 실행 주체 경계로 나눈 두 파일이 최소다.
- **지금 SDK 앱·연결 API 로 잇기**: 배달 시점이 바뀌어 동작이 달라진다 — H5.
- **`/unstable` 진입점**: 쓰는 기능이 모두 stable 기능 집합에 있다.

## invariant

- `@agentclientprotocol/sdk` 로 시작하는 모듈 지정자는 프록시 두 파일(`app/src/shared/acp/sdk.ts` · `app/src/agent/adapters/common/acp-sdk.ts`)에만 있고, 둘 다 같은 진입점 하나만 읽는다(번들 설정의 패키지 이름은 진입점이 아니다). 타입 프록시는 타입만 낸다.
- `app/src/shared/acp/v2.ts` 는 `./sdk` 만 읽고 타입만 낸다. SDK 와 같은 타입은 별칭이고, 좁힌 타입은 SDK 타입에 대입된다.
- `AcpPortError` 는 `RequestError` 이고 오류 코드 상수는 SDK 오류 팩토리의 코드다. 처리기·어댑터가 쓰는 ACP 메서드 이름은 SDK `methods` 상수다.
- SDK 버전은 정확히 고정한다.

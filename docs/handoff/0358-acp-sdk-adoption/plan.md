# Plan — 0358-acp-sdk-adoption

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). ACP 계층의 앞 결정은 [ADR-015](../../decisions/015-acp-v2-session-protocol.md)~[ADR-025](../../decisions/025-acp-background-control.md)와 [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) · [0351 design](../0351-acp-content-updates/design.md)이 갖는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0358-acp-sdk-adoption` |
| 작성자 | Claude Code |
| 일자 | 2026-12-15 |
| 매핑 | 사용자 요구 정정(2026-12-15) — H5 앞에 ACP 자체 구현을 `@agentclientprotocol/sdk` 로 대체한다. 비기능(리팩토링·동작 불변)이라 Claude 가 구현까지 한다 |
| 상태 | **READY** — 시제품(설계 턴 트리)·보호 시험 4·`gate.json` |
| 기준 커밋 | `cfc865a41`(0357 verify 1 PASS) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 0345~0357 은 ACP v2 스키마의 쓰는 부분을 손으로 옮겨(`app/src/shared/acp/v2.ts`) 타입·메서드 문자열·오류를 직접 만들었다(ADR-015 결정 3 — SDK 의존성 없음). 그 뒤 공식 SDK(`@agentclientprotocol/sdk` 2.15.0)가 ACP v2 진입점을 낸다 — 생성 타입 · 메서드 상수 · `RequestError` · 앱·연결 API.
- 완료 후 달라지는 것: SDK 에 같은 것이 있는 ACP 타입·메서드 상수·오류는 SDK 에서 오고, SDK 는 프록시 층 한 곳으로만 들어온다. v2 가 stable 진입점으로 옮겨 가도 프록시의 경로만 바꾼다. 동작은 그대로다.
- 성공 한 문장: 앞 handoff 의 보호 시험 판정이 그대로 통과하는 채로, 프록시 층 밖의 SDK 지정자는 0 이고 자체 ACP 계층은 SDK 에 없는 것(좁히기 · Orcinus orca 확장 · 하네스 대응 · H5 로 미룬 연결)만 남는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "Acp 스펙을 구현한 sdk를 찾았다. 그동안 구현한 acp 타입 및 배선을 sdk로 모두 대체하겠다. 이후 h5 작업을 진행하겠다." — 목표: 타입 · 그 타입의 함수 · 메서드 상수 · 오류 · 앱·연결 API 까지 SDK 로 | 라이브 세션 2026-12-15 |
| 협상 불가 요구 | ① SDK 의 ACP v2 experimental 진입점 ② SDK import 는 프록시(재수출) 계층 한 곳 · 진입점 경로는 그 계층에만 · 깨지면 실패하는 자동 검사 ③ 동작 불변 — 기존 보호 시험 판정 그대로 | 라이브 세션 2026-12-15 |
| 사용자 결정 | 앱·연결 API 는 "H5 와 함께" — 이번엔 타입·메서드 상수·오류·가드, 포트는 SDK 타입을 따르는 직접 호출 | 라이브 세션 2026-12-15(AskUserQuestion) |
| 완료 기준 | 프록시 층 밖 SDK import 0(검사 강제) · SDK 대응물이 있는 자체 계층 0(남긴 것은 전수표 근거) · 0347~0357 보호 시험과 저장소 gate 통과 · stable 전환 절차(파일·줄)가 ADR 에 | 라이브 세션 2026-12-15 |
| 금지 | main 직접 push · 강제 push · 시험 건너뛰기·삭제 · 확인하지 않은 SDK API | 라이브 세션 2026-12-15 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | ACP 타입·메서드 상수·오류를 `@agentclientprotocol/sdk` 로 대체한다. 저장소가 직접 만든 ACP 계층 중 SDK 에 같은 것이 있는 부분은 남기지 않는다 | 손으로 옮긴 타입은 스키마 변화를 따라가지 못한다 | 사용자 2026-12-15 | ACTIVE | ADR-015 결정 3 의 "SDK 의존성 없음"을 대체 |
| D-002 | 진입점은 `@agentclientprotocol/sdk/experimental/v2`(v2 stable 기능 집합). `/unstable` 은 쓰지 않는다 | 쓰는 메서드 8 · 갱신 17 · 내용 4 가 모두 stable 기능 집합에 있다(§8). v2 idle 의 usage 같은 unstable 필드를 쓰지 않는다 | 사용자 2026-12-15 · SDK `MIGRATION_STABLE_UNSTABLE.md` | ACTIVE | — |
| D-003 | 프록시 층 한 곳 = 두 파일: 타입 `app/src/shared/acp/sdk.ts`(`export type *`, 모든 실행 주체) · 값 `app/src/agent/adapters/common/acp-sdk.ts`(`export *`, 에이전트 호스트). 진입점 경로 문자열은 두 파일에만 있다. `app/scripts/policy/acp-sdk-proxy.test.ts` 가 강제한다 | 값을 `shared` 한 파일에서 내면 배치 규칙 (m) 위반(시제품 실측 — `check-ui-thread` "판정된 자리 src/agent"), `shared` 타입 층은 `shared` 밖을 import 못 한다(레이어 DAG) | 사용자 2026-12-15(위치·개수는 조사로) · 설계 턴 실측 | ACTIVE | — |
| D-004 | 동작 불변 — 0345~0357 보호 시험 원본·사본을 고치지 않고 판정이 그대로 통과한다 | 협상 불가 요구 ③ | 사용자 2026-12-15 | ACTIVE | — |
| D-005 | SDK 앱·연결 API(`agent()`·`client()`·`connect`)는 H5 가 붙인다. 이번엔 포트(`AcpAgentPort`·`AcpClientPort`)를 SDK 타입을 따르는 직접 호출로 둔다 | SDK 연결은 메시지를 다음 이벤트 루프 작업에 배달한다(`core/jsonrpc.js` `nextTask`) — 처리기가 같은 신호 묶음의 ACP 갱신을 묶음보다 먼저 받는다는 순서(`session-runtime.ts` 구간 끝 판정 · 0354 삽입 표지 · 0357 중지 대상)가 바뀐다. H5 에서 어댑터 출력 묶음이 사라지면 그 의존도 사라진다 | 사용자 2026-12-15(AskUserQuestion) | ACTIVE | — |
| D-006 | `shared/acp/v2.ts` 는 SDK 타입을 좁힌 층이다 — 같은 타입은 별칭, 다른 것은 SDK 타입에서 좁힌 필드만 바꾼다. 좁히기는 셋: 쓰는 메서드·갱신·내용 종류만 · 닫힌 값 목록 · `minItems: 1` 배열은 비지 않은 튜플. 좁힌 타입은 SDK 타입에 대입된다. 타입만 낸다 | 보호 시험 0345 IT-01 · 0355 IT-03 · 0357 IT-03 이 닫힌 목록·비지 않은 배열·쓰는 부분을 잠근다(D-004). SDK 는 `ToolKind = … \| string`(`types.gen.d.ts:232`) · `Array` · 전체 합집합 | 설계 턴 실측 | ACTIVE | ADR-015 결정 3 의 "손으로 옮긴다"를 대체 |
| D-007 | `AcpPortError` 는 SDK `RequestError` 를 상속하고 `error` 보기(코드·메시지·데이터)·원 오류 `cause`·생성자 모양을 잇는다. 오류 코드 상수는 SDK `RequestError` 팩토리의 코드를 읽는다 | 보호 시험 0347·0352·0353·0357 이 `new AcpPortError({code, message})` · `.error.code` 를 잠근다(D-004). SDK 는 숫자 코드 상수를 내지 않고 팩토리만 낸다(`core/jsonrpc.d.ts` `RequestError`) | 설계 턴 실측 | ACTIVE | — |
| D-008 | ACP 메서드 이름은 SDK `methods` 상수에서 쓰고 `AcpMethod` 타입도 그 상수의 값으로 만든다. 확장 메서드 이름은 SDK `ExtensionMethod` 에 맞춘다 | SDK 메서드 상수(`v2/stable/methods.d.ts`) | 설계 턴 | ACTIVE | — |
| D-009 | SDK 버전은 정확히 고정(`2.15.0`)하고 ESM 전용이라 main 번들에 넣는다(`electron.vite.config.ts` externalizeDeps 제외 — `@opencode-ai/sdk` 선례) | v2 는 "어느 릴리스에서든 호환이 깨질 수 있다"(SDK `acp.d.ts`) · exports 에 `import`·`default` 조건만 있다 | SDK package.json · 0342 선례 | ACTIVE | — |
| D-010 | stable 전환 절차는 ADR-026 §stable 전환이 바꿀 파일·줄(두 프록시 · 정책 시험 `ENTRY` · `package.json`)을 적는다 | 완료 기준 | 사용자 2026-12-15 | ACTIVE | — |

### 갱신 메모

- 첫 판(READY): D-001~D-010.
- 결과(사용자에게 보이는 차이): 없음 — 타입·상수·오류의 출처만 바뀐다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 ↔ AC1·AC3·AC4 · D-002·D-003 ↔ AC1 · D-004 ↔ AC5·AC6·AC7 · D-005 ↔ §13 경계 · D-006 ↔ AC3 · D-007·D-008 ↔ AC4 · D-009 ↔ AC1 · D-010 ↔ AC2.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 손으로 옮긴 ACP 계층의 정본을 SDK 로 옮긴다 | `shared/acp/v2.ts` 기준 390줄 |
| 이미 되는가 | 아니다 — SDK 의존성이 없다(ADR-015 결정 3) | `app/package.json` 기준 |
| 더 작은 해법 | 타입만 바꾸기 — 사용자가 메서드 상수·오류까지 정했다(D-001). 연결 API 는 동작 불변과 충돌해 사용자가 H5 로 미뤘다(D-005) | AskUserQuestion |
| 기존 결정과 충돌 | ADR-015 결정 3(SDK 없음 · 손으로 옮김)을 대체한다(D-001·D-006) — ADR-026 · ADR-015 대체 표기. 0345·0355·0357 보호 시험의 닫힌 목록·비지 않은 배열 핀은 좁히기 층이 지킨다(D-006) | §19-C |
| 협상 불가 요구끼리 충돌 | "모두(연결 API 포함)" × "동작 불변" — 사용자가 연결 API 를 H5 로(D-005) | §8 |
| "한 곳" × 배치 규칙 | 한 파일이면 (m) 위반 — 프록시 층 두 파일(타입·값)이 최소(D-003) | 시제품 `check-ui-thread` 실측 |

## 5. 동작 / 사용자 흐름

비UI 리팩토링이다. 관측자는 구현자·검증자·H5 설계자다 — 화면·저장·하네스 입출력은 같다. 개발자 흐름:

1. ACP 타입이 필요하면 `shared/acp/v2.ts`(좁힌 타입) 또는 `shared/acp/sdk.ts`(SDK 원 타입)에서 `import type` 한다.
2. 에이전트 호스트가 SDK 값(메서드 상수·`RequestError`)을 쓰면 `agent/adapters/common/acp-sdk.ts` 에서 import 한다.
3. 그 밖의 자리에서 `@agentclientprotocol/sdk` 를 쓰면 정책 시험이 실패한다.

## 6. 범위 / 비범위

- 범위: SDK 의존성 · 프록시 층 두 파일 · `v2.ts` 좁히기 층 · `AcpPortError`·오류 코드 · 메서드 상수 · 확장 이름 타입 · 번들 설정 · 정책 시험 · ADR-026 · 현재 상태 문서(ADR-015 표기 · 목록 · 라우팅 · provider-runtime · TRD · app/AGENTS).
- 비범위: SDK 앱·연결 API(D-005, H5) · 포트 인터페이스 교체(H5) · 하네스 대응 모듈의 로직 · 세션 이벤트(H5) · `/unstable` 기능.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| SDK 앱·연결 API · 포트 교체 | 아니오 — 포트 타입이 이미 SDK 타입이라 H5 가 `ClientContext.request`·`notify` 로 바꾼다 | H5 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given `app/src`·`app/scripts`·app 최상위 설정의 모든 소스 When `@agentclientprotocol/sdk` 로 시작하는 문자열(자리 불문)을 센다 Then 타입 프록시·값 프록시에 진입점 하나씩, 번들 설정에 패키지 이름 하나뿐 · 타입 프록시는 `export {};` 로 번역(타입만) · 검출기가 import·export from·`import()`·`require`·`vi.mock`·타입 `import()`·템플릿을 잡고 주석은 세지 않음 · SDK 버전 정확 고정 | `tests/acp-sdk-proxy.test.ts` → `app/scripts/policy/acp-sdk-proxy.test.ts` | 저장소 소스 |
| R-02 | AT-02 / AC2 | ADR-026 이 결정·포기·invariant, 경로 여섯, 이름 넷, ADR-015·017·이 plan 링크, §stable 전환의 파일:줄 넷 · ADR-015 가 ADR-026 을 가리킴 · ADR 목록 · docs 라우팅 · `provider-runtime.md`(ADR-026 · `shared/acp/sdk.ts`) | `tests/acp-sdk-adr.test.ts` → `app/scripts/policy/acp-sdk-adr.test.ts` | 문서 |
| AR-01 | IT-01 / AC3 | `v2.ts` 컴파일: 같은 타입 열다섯은 SDK 별칭(Same) · 좁힌 타입 열셋은 SDK 타입에 대입 · `AcpMethod` = SDK 메서드 상수 여덟의 값 · `v2.ts` 의 지정자는 `./sdk` 하나 | `tests/acp-sdk.contract.test.ts` → `app/src/shared/acp/sdk.contract.test.ts` | 컴파일러 |
| AR-02 | IT-02 / AC4 | `AcpPortError` 는 `RequestError`·`Error` · 코드·메시지·데이터 = 생성 값 · `error` 보기 · `cause`(준 때만) · `toErrorResponse()` · 오류 코드 상수 = SDK 팩토리 코드(-32800·-32602·-32603·-32601) · 넘기지 않은 prompt 거부도 `RequestError` · 사용자 응답 요청 메서드 = SDK 상수 | `tests/acp-port.sdk.test.ts` → `app/src/agent/adapters/common/acp-port.sdk.test.ts` | `acp-port.ts` · `acp-requests.ts` |
| (0345~0357 AR·SD) | IT·ST / AC5 | REGRESSION — 앞 handoff 보호 시험(값 계약 넷 · 포트·채널 IT · 처리기 ST)이 판정 그대로 | 앞 handoff 사본 | 0347~0357 경로 |
| (0347~0357 R) | AT / AC6 | REGRESSION — 실제 CLI 보호 시험 일곱이 그대로 | 앞 handoff 사본 | 실제 CLI |
| (0343~0357 문서 R) | AT / AC7 | REGRESSION — ADR·문서 보호 시험이 그대로(§19-E) | 앞 handoff 사본 · 정책 | 문서 |

### AC 검증 주의사항

- AC1 의 검출은 fail-closed 다 — 지정자 자리를 가리지 않는다. 계산으로 만든 지정자(`'@agent' + '…'`)는 경계(§13).
- AC3 의 대입은 SDK 타입 방향이다(H5 가 좁힌 값을 SDK 연결로 그대로 보낸다).

## 7-A. V / Trace Matrix

Delta V — 기준 0357(`cfc865a41`) + 증분.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 · D-002·D-003·D-009 | NEW | — |
| R-02 | R | §7 AC2 · D-010 · ADR-026 | NEW | — |
| AR-01 | AR | §10 · D-006·D-008 | CHANGED | 0345 ACP 값(손으로 옮긴 타입) |
| AR-02 | AR | §10 · D-007·D-008 | CHANGED | 0347 포트 오류 · 0355 사용자 응답 요청 |
| SD-01 | SD | D-004·D-008 | INHERITED(회귀 잠금) | 0350~0357 처리기 |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 저장소 소스 | `tests/acp-sdk-proxy.test.ts` | — | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 문서 | `tests/acp-sdk-adr.test.ts` | — | T2 |
| VP-03 | (0347~0357 R) ↔ AT | REGRESSION | 실제 CLI | CLI 사본 일곱 | — | T2 |
| VP-07 | (0343~0357 문서 R) ↔ AT | REGRESSION | 문서 | §19-E | — | T2 |
| VP-05 | AR-01 ↔ IT-01 · (0345·0355·0357 값) | REQUIRED · REGRESSION | 컴파일러 | IT-01 · `v2.contract` · `elicitation.contract` · `cancel.contract` · `session-events.contract` | — | T1 |
| VP-06 | AR-02 ↔ IT-02 · (0347~0357 AR) | REQUIRED · REGRESSION | 포트 · 두 채널 | IT-02 · 0347 `acp-lifecycle.stages`·`acp-signals.recorded` · 0348 · 0351 · 0352 · 0353 · 0355 · 0356 · 0357 IT | C1~C3 · M1·M2 | T1 |
| VP-04 | SD-01 ↔ (0346~0357 ST) | REGRESSION | 처리기 · 턴 | 앞 handoff ST 스물둘 | C4 · M3 | T1 |
| VP-08 | (대응 MD) ↔ UT | REGRESSION | 대응 · 처리기 상태 | ACP UT 열셋 | C1~C3 | T1 |

# Part II — Technical Design

## 8. Research — SDK 와 저장소 ACP 계층

| 발견 / 제약 | 근거 |
|---|---|
| SDK `@agentclientprotocol/sdk` 2.15.0(latest, 2026-12-11, Apache-2.0) — 의존성 0, peer `zod`(^3.25.76 \|\| ^4 — 앱 4.4.3) · optional `@modelcontextprotocol/server` | `npm view` · 설치 패키지 `package.json` |
| 진입점: `.`=v1 stable · `./unstable`=v1 전체 · `./experimental/v2`=v2 초안의 stable 기능 · `./experimental/v2/unstable`=v2 전체. v2 둘 다 실험적 — "wire protocol 과 API 가 어느 릴리스에서든 호환 없이 바뀔 수 있다" | `package.json` exports · `MIGRATION_STABLE_UNSTABLE.md` · `dist/v2/stable/acp.d.ts` 머리 |
| v2 stable 에 쓰는 메서드 여덟이 모두 있다 — `methods.agent.session.{prompt,cancel,setConfigOption}` · `agent.terminal.cancel` · `agent.toolCall.cancel` · `client.session.{requestPermission,update}` · `client.elicitation.create` | `dist/v2/stable/methods.d.ts` |
| SDK 타입은 열린 값이다 — `ToolKind = … \| string`(`types.gen.d.ts:232`) · `ToolCallStatus … \| string`(`:240`) · `Role`·`IconTheme`·`DiffFileType`·`StringFormat`·`NoticeSeverity`·`CompactionStatus` 도 `\| string`, `ErrorCode … \| number`, `ElicitationContentValue … \| unknown`, 배열은 `Array`(빈 배열 허용), `SessionUpdate`·`ContentBlock` 은 쓰지 않는 갈래(`plan_update`·`audio` 등)와 `UnknownVariant` 를 갖는다 | `dist/v2/schema/types.gen.d.ts` |
| 옛 `v2.ts` 68 타입 ↔ SDK 대조(설계 턴 탐침): 같은 것 15(Same) · 나머지는 SDK 타입의 부분집합 — 단 `AcpStateUpdate` 는 선택 필드의 합집합(`stopReason?: …`) 모양 때문에 SDK 갈래에 대입되지 않았다 → 끝 사유마다 갈래를 나눴다(값은 같다) | 탐침(scratchpad, 커밋 안 함) |
| 새 `v2.ts`(SDK 기반) ↔ 옛 `v2.ts` 68 타입 모두 양방향 대입(구조 동등) · 합성 타입은 SDK 타입에 대입 | 탐침 · IT-01 |
| `RequestError(code, message, data?)` + 팩토리(`parseError`·`invalidRequest`·`methodNotFound`·`invalidParams`·`internalError`·`requestCancelled`·`authRequired`·`resourceNotFound`·`sessionNotFound`·`unsupportedProtocolVersion`) · `toErrorResponse()`. 숫자 코드 상수는 내지 않는다 | `dist/core/jsonrpc.d.ts` |
| 가드: `SessionUpdate.isUserMessage(…)` 같은 타입별 가드 객체. 저장소의 자체 가드 함수 중 ACP 값 판별은 0(`isOoAcpExtension` 은 Orcinus orca 확장) — 갈래 판별은 언어의 좁히기(`=== '…'`)다 | `dist/v2/schema/guards.gen.d.ts` · 전수 §8 |
| 확장: `ExtensionMethod = \`_${string}\`` · `ExtRequest`·`ExtResponse`·`ExtNotification` 은 `unknown` — Orcinus orca 확장 타입을 대신할 SDK 타입이 없다 | `bindings.d.ts:14` · `types.gen.d.ts` |
| 앱·연결 API: `agent()`·`client()` 앱 · `connect(stream \| app)` · `connectWith` · 핸들러 맵 타입. 연결은 받은 메시지를 다음 이벤트 루프 작업마다 하나씩 배달한다(MessageChannel) · v2 agent 는 `initialize` 처리기가 있어야 한다 · 처리기 인자는 생성 스키마로 검사한다 | `bindings.d.ts:1083-1261` · `core/jsonrpc.js:101-152` |
| 지금 처리기는 같은 하네스 신호 묶음의 ACP 갱신을 그 묶음보다 먼저 받는다 — 구간 끝 판정(`session-runtime.ts:1022-1027`) · 삽입 표지(0354) · 중지 대상 색인(0357). 연결 API 로 바꾸면 이 순서가 바뀐다(D-005) | 코드 |
| 배치 규칙 (m): 값으로 닿는 호스트의 결합이 자리다 — 직접 창 쪽 importer 가 없으면 에이전트 호스트만 닿는 파일은 `src/agent/`. 시제품 한 파일 프록시(`shared`, `export *`)가 "판정된 자리 `src/agent/`" 로 막혔다 | `app/scripts/ui-thread-rules.mjs` place · 시제품 실측 |
| 빌드: SDK exports 는 `import`·`default` 조건만 — CommonJS main 에서 require 하지 않도록 번들에 넣는다(`@opencode-ai/sdk` 선례 `307ca661a`). SDK `.d.ts` 의 `Symbol.dispose` 는 앱 설정(target esnext · skipLibCheck)에서 문제없다 | `electron.vite.config.ts:31-32` · typecheck 실측 |

### 전수 조사 — 0345~0357 ACP 계층 ↔ SDK

| 대상 | 수 | 처리 | 근거(SDK `.d.ts`) |
|---|---|---|---|
| `shared/acp/v2.ts` 타입 — SDK 와 같음 | 28 | **교체** — SDK 별칭(`AcpSessionId = Sdk.SessionId` 등) | `types.gen.d.ts` 같은 이름 · IT-01 Same 열다섯 |
| `shared/acp/v2.ts` 타입 — SDK 의 부분집합 | 30 | **축소** — SDK 타입 + 좁힌 필드(`Narrow`)·쓰는 갈래(`Extract`) | SDK 열린 값·빈 배열·전체 합집합(위 표) · IT-01 대입 열셋 |
| `shared/acp/v2.ts` 타입 — 닫힌 값 목록 | 10 | **유지(SDK 에 없음)** — `Closed<…, Sdk.X>` 로 SDK 합집합 안의 값만 | SDK 는 `\| string`·`\| number`·`\| unknown` 이라 닫힌 목록을 낼 수 없다 |
| ACP 메서드 문자열(생산 코드) | 7 자리 | **교체** — SDK `methods` 상수(`acp-requests.ts` 5 · `session-runtime.ts` 2) | `methods.d.ts` |
| `AcpMethod` 타입 | 1 | **축소** — SDK 메서드 상수 여덟의 값 | `methods.d.ts` |
| 오류 코드 상수 `ACP_REQUEST_CANCELLED`·`ACP_INVALID_PARAMS`·`ACP_INTERNAL_ERROR`·`ACP_METHOD_NOT_FOUND` | 4 | **교체** — SDK 팩토리 코드 | `jsonrpc.d.ts` `RequestError` |
| `AcpPortError` | 1 | **축소** — `RequestError` 상속 + `error` 보기·`cause`(D-007) | 보호 시험 0347·0352·0353·0357 이 `.error` 를 잠근다 |
| 확장 메서드 이름 `OO_BACKGROUND_TOOL_CALL` | 1 | **축소** — `satisfies ExtensionMethod` | `bindings.d.ts:14` |
| 확장 갱신 이름·확장 타입·`isOoAcpExtension`(`acp-extensions.ts`) | 7 | **유지(SDK 에 없음)** | `ExtRequest`·`ExtResponse`·`ExtNotification` = `unknown` |
| `_meta` 키 `ACP_ORIGIN_META`·`ACP_PROMPT_UNSENT` · `AcpPromptUnsent` · `acpPromptUnsentError` · `acpPromptUnsent` | 5 | **유지(SDK 에 없음)** — Orcinus orca 확장 키와 그 읽기 | ADR-015 결정 6 |
| 포트 `AcpAgentPort`·`AcpClientPort` | 2 | **보류(H5)** — 직접 호출, 인자·응답은 SDK 기반 타입 | D-005 · `bindings.d.ts` 연결 API |
| 수명 신호 `AcpLifecycleSignal`·`withAcpContent` | 2 | **유지(SDK 에 없음)** — 어댑터 → 수명 기계 내부 신호 | SDK 에 하네스 대응 개념이 없다 |
| 대응·처리기 모듈(`acp-content`·`acp-lifecycle`·`acp-config`·`acp-prompt`·`acp-requests`·`acp-signals` 둘·`acp-session-state`·`acp-shadow`) | 9 | **유지(SDK 에 없음)** — 하네스 신호 ↔ ACP 값 로직. ACP 타입은 SDK 기반으로 바뀐다 | 같음 |
| 세션 이벤트 `shared/session-events.ts` | 1 | **유지(SDK 에 없음)** — 호스트 간 Orcinus orca 규약(ADR-015 결정 2·4) | — |
| 자체 ACP 가드 함수 | 0 | 해당 없음 | §8 |
| `@agentclientprotocol/sdk` 지정자(시제품) | 2 + 1 | 프록시 두 파일 · 번들 설정 패키지 이름 | AT-01 |

## 9. Architecture — AS-IS → TO-BE

```text
AS-IS  shared/acp/v2.ts(손으로 옮긴 ACP 타입) ← 대응·처리기·세션 이벤트
       메서드 문자열 리터럴 · AcpPortError extends Error · 코드 숫자 리터럴
TO-BE  @agentclientprotocol/sdk/experimental/v2
         ├─ shared/acp/sdk.ts(export type *) ← shared/acp/v2.ts(SDK 좁히기 층) ← 대응·처리기·세션 이벤트
         └─ agent/adapters/common/acp-sdk.ts(export *) ← acp-port(RequestError) · acp-requests·session-runtime(methods)
       정책 시험: 두 프록시 밖 SDK 지정자 0
```

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약 | SSOT | 자리(시제품 좌표) | 핵심 | 규칙 칸 ↔ 입력 칸 |
|---|---|---|---|---|---|
| AR-02 / VP-06 | `AcpPortError` = `RequestError` + `error` 보기 + `cause` | `acp-port.ts` | `:112-118` | C1 | IT-02 ① (cause 준/안 준) |
| AR-02 / VP-06·08 | 오류 코드 = SDK 팩토리 코드 | `acp-port.ts` | `:43-47·83` | M1 | IT-02 ② |
| AR-02 / VP-06·08 | 요청 메서드 상수 · 메서드 갈래 | `acp-requests.ts` | `:93-107`(만들기) · `:190-378`(갈래) | C2·C3 · M2 | IT-02 ④ · `acp-requests.test.ts` |
| SD-01 / VP-04 | 처리기 client 의 요청 메서드 | `session-runtime.ts` | `:1325-1329` | C4 · M3 | 0355 ST |
| AR-01 / VP-05 | 좁히기 층 · 프록시 | `shared/acp/v2.ts` · `shared/acp/sdk.ts` · `agent/adapters/common/acp-sdk.ts` | 타입 · 재수출 | 비핵심 — 컴파일러(IT-01 · 0345·0355·0357)와 AT-01 이 잰다 | — |
| R-01 / VP-01 | 번들 포함 | `electron.vite.config.ts:31-32` | 설정 | 비핵심 — AT-01 이 이름을 보고 빌드(§19-G)가 잰다 | — |

### UT 표 (구현자가 쓴다 — 핵심 자리 oracle)

**표 U1 — `adapters/common/acp-requests.test.ts`(더함)**: 요청기(`acpUserRequester`) — 두 요청 메서드를 다 가진 client 에서 질문 동작은 `createElicitation` 만, 도구 승인은 `requestPermission` 만 부른다(C3 `:378` 갈래). 그 밖의 입력 칸은 0355 표 U1 그대로다.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 |
|---|---|---|
| `app/package.json` · `package-lock.json` | 변경 | `@agentclientprotocol/sdk` `2.15.0`(정확) — `npm install --ignore-scripts --save-exact`(ABI 를 뒤집지 않는다) |
| `app/src/shared/acp/sdk.ts` | 신규 | 타입 프록시 `export type * from` 진입점 |
| `app/src/agent/adapters/common/acp-sdk.ts` | 신규 | 값 프록시 `export * from` 진입점 |
| `app/src/shared/acp/v2.ts` | 변경 | SDK 좁히기 층(부록 A) — 머리말의 원문 주소·날짜·protocolVersion 은 그대로(0345 IT-01) |
| `app/src/agent/adapters/common/acp-port.ts` | 변경 | `AcpPortError extends RequestError` · 코드 상수 = SDK 팩토리 코드 |
| `app/src/agent/adapters/common/acp-requests.ts` · `app/src/agent/features/sessions/session-runtime.ts` | 변경 | 메서드 문자열 → `methods` 상수 |
| `app/src/agent/adapters/common/acp-extensions.ts` | 변경 | `OO_BACKGROUND_TOOL_CALL … satisfies ExtensionMethod` |
| `app/electron.vite.config.ts` | 변경 | externalizeDeps 제외 목록에 SDK |
| `app/scripts/ui-thread-rules.mjs` | 변경 | `ALLOWED.n.policy` 에 정책 시험 둘 |
| ADR-026(신규) · ADR-015 대체 표기 · `docs/decisions/README.md` · `docs/INDEX.md` · `docs/arch/backend/provider-runtime.md` · `docs/TRD.md` §2 · `app/AGENTS.md` 의존성 목록 | 신규·변경 | AT-02 · 의존성 정책(TRD 표 밖 패키지는 사용자 승인 — 2026-12-15) |

### 표 R — 이 handoff 가 바꾸는 기존 시험

없음 — 기존 시험 원본·사본을 고치지 않는다(D-004). 시제품 트리 실행 결과는 §19-G.

## 12~17. 영향 · 수명 · 성능 · 관계 · 리스크

| 항목 | 내용 |
|---|---|
| producer → consumer | SDK → 두 프록시 → 좁히기 층·포트·처리기 |
| 런타임 | 에이전트 호스트 번들이 `RequestError`·`methods` 와 그 의존 모듈을 싣는다(SDK 를 번들에 포함). 창·데이터 호스트는 타입만 — 런타임 증가 없음 |
| 기존 결정 | ADR-015 결정 3 대체(ADR-026). 결정 1·2·4~7 그대로 |
| 리스크 | v2 SDK 의 호환 깨짐 — 정확한 버전 고정 · 계약 시험(IT-01 · 0345·0355·0357)이 SDK 업데이트 때 타입 변화를 잡는다 |

## 13. 선언 경계

| 형태 | 처리 | 근거 |
|---|---|---|
| 계산으로 만든 모듈 지정자(`'@agent' + …`) | 세지 않는다 | 문자열 리터럴만 센다 — 트리에 같은 형태 0(AT-01 실측) |
| SDK 앱·연결 API · 포트 교체 | 하지 않는다 | D-005 — H5 |
| `/unstable` 기능 | 쓰지 않는다 | D-002 |
| SDK 런타임 검사(zod 파서) | 쓰지 않는다 | 연결 API 와 함께 H5 |
| `.md` 문서 속 패키지 이름 | 세지 않는다 | 소스 지정자만 강제한다 — 문서는 이름을 설명한다 |

## 18. 영향 받는 파일 / 문서

§11 표와 같다.

## 19. 게이트와 시간 분배

> 판정 값은 `gate.mjs`가 낸다. 게이트는 사용자 PC에서 600초 안에 끝나야 한다. 전체 CI(`ci.yml`)는 이 예산 밖이다.

### 시간 분배

측정: 시제품 트리 `gate.mjs 0358 --label probe`(2026-12-15) — **160초 / 600초**, 보호 시험 4/4 동일, pair 8/8 통과, 변이 11 중 red 9.

| 작업 | pair 시험(실측) | 핵심 자리 × 항 변이 × oracle(실측) | 합 | 예산 |
|---|---|---|---|---|
| T1 — SDK 의존성 · 프록시 · 좁히기 타입 · 오류 · 메서드 상수 | VP-08 9.1 · VP-05 11.3 · VP-06 13.1 · VP-04 16.4 | C1 3·9.0s · C3 5·13.8s(C2·C4 항 0 — 등록 변이가 잰다) · M1~M3 8.5s | 약 81s | 400s |
| T2 — 프록시 정책 · 문서 · 실제 CLI 회귀 | VP-01 12.8 · VP-02 2.1 · VP-03 40.0 · VP-07 7.1 | — | 약 62s | 200s |
| 전체 | 112s | 8 항 + 등록 3 · 약 31s | **160s(실측)** | **600s** |

- oracle 은 `--bail 1 --testTimeout 3000` — 변이 하나 약 2.6~3s.
- probe 생존 2 → 입력 칸으로 닫았다(직접 심어 red 확인): C1 `acp-port.ts:118` `'cause' in options` 를 지운 변이 — IT-02 에 빈 옵션(`{}`) 입력(Error 생성자처럼 cause 키가 있을 때만 싣는다) · C3 `acp-requests.ts:378` 질문 갈래를 권한 요청으로 바꾼 변이 — 표 U1 입력(요청기가 질문은 `createElicitation`, 도구 승인은 `requestPermission` 으로 묻는다).

### gate.json

`base` = `cfc865a41`. 보호 시험 4 · pair 8 · 핵심 자리 4 · 등록 변이 3(M1 오류 팩토리 맞바꿈 · M2 질문↔권한 메서드 · M3 처리기 권한↔질문 메서드) · 작업 2(T1 400s · T2 200s). `gate.mjs 0358 --dry-run` 형식 오류 없음(시제품 트리 이번 라운드 변이 11).

### 19-B. §10 자리 census

| 검색 | 결과 |
|---|---|
| `rg -n 'RequestError\|methods\.client\|methods\.agent\|acp-sdk.\|acp/sdk.\|ExtensionMethod' app/src -g '!*.test.*' -g '!*.testfixture.*'` | 28줄 · 운반 후보 12 · 목록 18 · 제외 0 · 미분류 0 · 목록만 0(정상) |

- 목록(시제품 좌표): `acp-port.ts:29·43-47·83·112-118` · `acp-requests.ts:25·93-107·190-378` · `session-runtime.ts:37·1325-1329` · `acp-extensions.ts:15·50`.

### 19-C. 보호 시험 실패 확인

- 기준 트리(`cfc865a41` 생산 파일·문서 + 새 시험 사본, 구현 파일만 stash)에서: AT-01 3/4(검출기 자체 점검 사례는 코드와 무관해 통과) · AT-02 4/4 · IT-01 2/2 red · IT-02 파일 실패(값 프록시 없음 — 모든 사례 red).
- 시제품에서: 넷 모두 통과(AT-01 4 · AT-02 4 · IT-01 2 · IT-02 4).
- 앞 handoff 보호 시험(0345~0357 사본 61)은 고치지 않았고 시제품에서 모두 통과한다(§19-G).

### 19-E. 문서 회귀(VP-07)

| 고치는 문서(§11) | 그 문서를 읽는 보호 시험(사본) |
|---|---|
| `docs/decisions/README.md` · `docs/INDEX.md` | 0343 `legacy-hook-contract` · 0345 `session-protocol-docs` · 0346 `session-publisher-adr`·`session-event-exits` · 0347 `acp-agent-port-adr` · 0350 `acp-session-processor-adr` · 0351 `acp-content-adr` · 0352 `acp-config-adr` · 0353 `acp-prompt-adr` · 0354 `acp-insertion-adr` · 0355 `acp-user-requests-adr` · 0356 `acp-background-adr` · 0357 `acp-control-adr` |
| `docs/decisions/015-acp-v2-session-protocol.md` · `docs/arch/backend/provider-runtime.md` | 0345 · 0347 · 0348 `opencode-acp-port-docs` · 0350~0357 |
| (제품 이름) | 정책 `product-identity` |

### 19-G. 그 밖의 gate

- 시제품 트리 실측: `npm run typecheck`(node·web·test) 0 오류 · `check-ui-thread` OK(정책 시험 등록 둘 뒤 — 한 파일 프록시는 (m) 위반이었다) · `check-test-budgets` OK · `check-product-naming` OK · `vitest run src/agent src/shared src/node scripts/policy` 613 파일 중 실패 2 = 이 PC 의 SQLite 기준선(`native-cursor.test.ts` · `file-database.test.ts`, 0357 기준 트리와 같다) · 실제 CLI 보호 시험 7 파일 15 통과.
- 하위 가이드: `app/AGENTS.md` §better-sqlite3 ABI — 의존성 설치는 `npm install --ignore-scripts`(ABI 를 뒤집지 않는다), 비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · `npx electron-vite build`(SDK 번들 포함 확인) · CI 는 GitHub Actions.
- 사람 실기: 없음.

## READY self-review

- Decision Ledger ↔ AC 충돌 0(§3 갱신 메모) · NEW·CHANGED 노드마다 REQUIRED pair · 앞 노드 REGRESSION pair(VP-03·VP-04·VP-05·VP-06·VP-07·VP-08).
- 보호 시험 4 원본 · 기준 트리 실패 확인(§19-C) · 시제품 통과 · 앞 handoff 보호 시험은 고치지 않았다(D-004).
- `gate.json` dry-run 형식 오류 0 · 시간 분배 ≤ 600초(§19 시간 분배) · §10 census 미분류 0(§19-B).
- 설계 커밋은 구현 산출(생산 코드 · 새 사본 · 의존성 · 문서)을 담지 않는다 — 구현 커밋이 따로 온다(비기능이라 Claude 가 구현한다).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 의존성 `@agentclientprotocol/sdk` `2.15.0`(정확, `npm install --ignore-scripts --save-exact`) · 프록시 `src/shared/acp/sdk.ts`(타입) · `src/agent/adapters/common/acp-sdk.ts`(값) · `src/shared/acp/v2.ts` SDK 좁히기 층(부록 없이 시제품 그대로 — 옛 68 타입과 양방향 대입) · `acp-port.ts`(`AcpPortError extends RequestError`, 코드 상수 = SDK 팩토리 코드) · `acp-requests.ts`·`session-runtime.ts`(`methods` 상수) · `acp-extensions.ts`(`satisfies ExtensionMethod`) · `electron.vite.config.ts`(SDK 번들 포함) · `ui-thread-rules.mjs`(정책 시험 등록 둘) · 문서(ADR-026 신규 · ADR-015 대체 표기 · 목록 · 라우팅 · provider-runtime · TRD §2 · app/AGENTS). 보호 시험 4 사본은 원본과 같다(게이트 결과) |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** · 159s / 600s · 보호 시험 4/4 동일 · pair 8/8(T1: VP-08 161 · VP-05 9 · VP-06 80 · VP-04 98 / T2: VP-01 4 · VP-02 4 · VP-03 15 · VP-07 91) · 변이 11/11 red(등록 3 + 항 8, 생존 0) · `Criteria-Met` 7/7 |
| 설계 대비 차이 | 없음 — 설계 턴 시제품이 곧 구현이다(비기능 · 같은 주체). §11 이 가리킨 "부록 A" 는 따로 두지 않았다 — 이 구현 커밋의 diff 가 그 자리다. UT 는 표 U1 한 사례를 더했다 |
| Product/UX 파생 검토 | 사용자에게 보이는 변화 없음 — 문구·상태·저장 형식 그대로. 오류 객체는 `RequestError` 가 됐지만 `name`·`message`·`error` 보기·`cause` 가 같아 처리기의 거부 판정(0353 `acpPromptUnsent` 등)과 화면 문구가 같다 |
| 발견 | 보고만 — 이 PC 의 `smoke-hosts` 는 better-sqlite3 가 Electron ABI 라 Node 워커의 데이터 호스트가 DB 를 열지 못해 실패한다(`node -e "require('better-sqlite3')"` 가 같은 오류) — `file-database`·`native-cursor` 시험 실패와 같은 환경 기준선이고 CI 는 Node ABI 로 다시 빌드한다 |

- 테스트 파일 규칙: 바꾼 시험 파일 = 보호 시험 사본 4(원본 그대로) · `acp-requests.test.ts`(한 사례 더함, unit 풀 · 타이머/I/O 없음) — `check-test-budgets` OK.
- CI: push 뒤 GitHub Actions. 로컬 대응 — `typecheck` 0 · 변경 파일 `eslint` 0 · `check-ui-thread`·`check-doc-inventory --check`·`check-product-naming`·`check-test-budgets`·`check-migrations-appendonly`·`check-compositor-rules` OK · `vitest run src/agent src/shared src/node scripts/policy` 실패 2 = SQLite 기준선 · CLI 보호 시험 7 통과 · `electron-vite build` OK(에이전트 호스트 번들에 SDK 포함, 외부 require 0) · `smoke-preload` OK · `smoke-hosts` 는 위 발견.
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

## [검증자 기입] 파생 이슈

없음 — [verify 1](verify.md) = PASS (D1 환경, 불필요).

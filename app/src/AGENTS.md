# `app/src/` — Node 쪽 실행 주체 공용 가이드 (코딩 에이전트용)

Node 쪽 코드(Electron 셸 + 두 utilityProcess 호스트 + 공용)는 **실행 주체별로 네 디렉토리**(`src/main/` · `src/agent/` · `src/data/` · `src/node/`)에 나누어 둔다(근거: [`../../docs/decisions/013-execution-subject-layout.md`](../../docs/decisions/013-execution-subject-layout.md)). 네 디렉토리 모두 같은 **하향 레이어 DAG + feature 수직 슬라이스 격리** 규칙을 따르며 `eslint-plugin-boundaries` + `import/no-cycle`로 강제한다(`app/eslint.config.mjs`). 위반은 `npm run lint` error다.

> 정본 우선: 실행 주체·프로세스 경계·배치 규칙은 [`../../docs/arch/execution-model.md`](../../docs/arch/execution-model.md), 채널 계약은 [`../../docs/IPC_CONTRACT.md`](../../docs/IPC_CONTRACT.md), 범용 정규화 계층은 [`../../docs/arch/backend/provider-runtime.md`](../../docs/arch/backend/provider-runtime.md), **인증·게이트·Harness 실행 구성·Plugin 은 [`../../docs/arch/backend/auth.md`](../../docs/arch/backend/auth.md)**.
>
> ⚠️ **`provider-runtime.md` 와 `auth.md` 는 다른 문서다** — 전자는 *턴 이벤트 계층*(하네스 해석값 `HarnessEvent`·ACP v2·세션 이벤트·PermissionBridge), 후자는 *인증과 그 소비 경계*(`AuthDefinition`·`AuthMethod`·`Grant`·`BoundAuth`). 이름이 닮았으니 인용 전에 확인한다.

## 실행 주체 배치 요약

| 디렉토리 | 실행 주체 | 진입점 | 주체 가이드 |
|---|---|---|---|
| `src/main/` | Electron 셸 (UI 스레드·창·호스트 감독·셸 서비스) | `src/main/index.ts` | [`main/AGENTS.md`](main/AGENTS.md) |
| `src/agent/` | 에이전트 호스트 (어댑터·하네스·Git·턴 오케스트레이션) | `src/agent/app/agent-host/entry.ts` | [`agent/AGENTS.md`](agent/AGENTS.md) |
| `src/data/` | 데이터 호스트 (SQLite·설정·비밀·인증·플러그인·이력·스케줄러) | `src/data/app/data-host/entry.ts` | [`data/AGENTS.md`](data/AGENTS.md) |
| `src/node/` | Node 공용 (위 셋 중 둘 이상이 쓰는 코드 + `tooling`) | — | [`node/AGENTS.md`](node/AGENTS.md) |
| `src/shared/` | 창·노드 공용 (순수 타입·상수·zod, 런타임 의존 0) | — | 본 문서 §레이어 매핑 |
| `src/preload/` | Preload 브리지 (sandbox, `electron` + 순수 상수만) | `src/preload/index.ts` | [`../../docs/arch/execution-model.md`](../../docs/arch/execution-model.md) |
| `src/renderer/` | 렌더러 (React UI, 4-layer) | `src/renderer/src/main.tsx` | [`renderer/AGENTS.md`](renderer/AGENTS.md) |

- **구역 경계 `(e)` 와 배치 일치 `(m)`** 는 `app/scripts/check-ui-thread.mjs`(규칙 표 `app/scripts/ui-thread-rules.mjs`)가 강제한다. 새 파일의 실행 주체 판정과 미도달 등록 규칙은 [`../../docs/arch/execution-model.md`](../../docs/arch/execution-model.md)를 본다.

## 레이어 DAG (하향 의존만)

네 주체 루트(`src/{main,agent,data,node}/`)는 동일한 레이어 하향 방향을 따른다:

```text
app           → 전부                                                 (컴포지션 루트 — 부팅 배선·핸들러 등록·턴 셋업)
features/<X>/ → 같은 feature · contracts · adapters · infra · shared (수직 슬라이스 — 주체가 달라도 교차 feature 금지)
contracts     → contracts · adapters · infra · shared                (내부 타입 계약 — 구현 최소)
adapters      → adapters · adapter-impl · infra · shared             (SessionAdapter 포트 & 구현)
infra         → infra · shared                                       (얇은 인프라 — DB·bus·config·ipc·net·log·git·shell)
shared        → shared                                               (순수 타입/상수/zod — src/*/shared · src/shared, 런타임 의존 0)
```

**누구도 `app` 을 의존하지 않는다.** feature 는 다른 feature 를 **직접 import 하지 않는다**(실행 주체가 달라도 금지) — 필요하면 (a) 공유 타입을 `contracts/` 로 올리거나 (b) 구조적 포트 타입으로 결합을 끊거나 (c) 컴포지션 루트(`app/`)가 주입한다.

## 레이어 ↔ 디렉토리 매핑

| 레이어 | 디렉토리 (`<주체>` = `main\|agent\|data\|node`) | 책임 | 의존 허용 |
|---|---|---|---|
| **shared** | `src/shared/` · `src/<주체>/shared/` | 순수 타입·상수·zod 스키마 + 순수 유틸(예: `src/shared/ipc.ts` · `src/main/shared/update-restart.ts` · `src/node/shared/protocol.ts`). 런타임 의존 0. | shared |
| **infra** | `src/<주체>/infra/` | DB 싱글턴·마이그레이션(`src/data/infra/db/`) · 범용 파일 DB(`src/node/infra/db/file-database.ts`) · 설정/비밀(`src/data/infra/settings-store.ts` · `src/data/infra/config/secret-store.ts` · `src/data/infra/vault.ts`) · IPC 프리미티브(`src/node/infra/ipc/`) · 중앙 로깅(`src/node/infra/log/`) · **원격 전송 스택**(`src/node/infra/net/`) · 브라우저 세션(`src/main/infra/browser-session.ts`) · Git(`src/agent/infra/git/`) · 셸 실행(`src/node/infra/shell/`). feature/어댑터 비의존. | infra · shared |
| **adapters** | `src/<주체>/adapters/` | `SessionAdapter` 공통 포트(`src/agent/adapters/common/` · `src/node/adapters/common/`)와 하네스 구현(`src/agent/adapters/claude/` · `src/agent/adapters/opencode/v1/`). 하네스 사이 직접 의존 금지. | adapters · adapter-impl · infra · shared |
| **contracts** | `src/<주체>/contracts/` | 여러 feature 가 공유하는 턴·발행·런타임·인증 타입 계약(`turn` · `session-publisher` · `ports` · `session-state` · `auth`). 구현 최소. | contracts · adapters · infra · shared |
| **features** | `src/<주체>/features/<slice>/` (개수는 [생성물](../../docs/generated/inventory.md)) | 수직 슬라이스 — 에이전트 쪽(`chat` · `sessions` · `approvals` · `worktrees` · `orchestration`), 데이터 쪽(`auth` · `gate` · `plugins` · `history` · `usage` · `scheduler` · `scheduled-tasks`), 공유·양쪽(`harnesses` · `extensions`). | **같은 slice** · contracts · adapters · infra · shared |
| **app (컴포지션 루트)** | `src/<주체>/app/` + `src/main/index.ts` | 프로세스별 조립(`src/main/app/shell/` · `src/agent/app/agent-host/` · `src/data/app/data-host/` · `src/node/app/host-process.ts`), 턴 셋업(`src/agent/app/chat-turn/`), 배포별 concrete(`src/<주체>/app/deployment/`), 도메인 IPC 핸들러(`src/<주체>/app/handlers/`), 부팅 진단(`src/node/app/boot-report.ts`), 자동 업데이트(`src/main/app/updater.ts`). 구체 엔진명 리터럴 허용(1회성 배선). | 전부 |

> `boundaries/elements` 분류 순서는 specific→catch-all(`adapter-common` → `adapter-impl` → `adapters`)이다. 각 주체 디렉토리 최상위는 `{app, contracts, adapters, features, infra, shared}`(+ `src/main/index.ts` · `src/node/env.d.ts`)만 둔다 — 어디에도 안 맞는 새 디렉토리는 boundaries error가 난다.
>
> 하네스 관련 feature도 자기 안의 `common/`과 하네스별 구현을 구분한다. `app/harnesses`가 생성·정책·native reader/parser를 조립해 주입하고 공통 서비스는 구체 하네스나 선택 registry를 import하지 않는다. `harness/ownership`(`app/scripts/harness-boundary.mjs`)은 주체와 무관하게 이 경계와 형제 하네스·OpenCode 버전 경계를 검사한다.
>
> `src/agent/features/orchestration/` = Conversation Continuity 순수 로직만 소유한다. 실행 배선은 컴포지션 루트(`src/agent/app/chat-turn/` · `src/data/app/handlers/session.ts`)와 `src/data/features/history/`가 소유한다.

## feature 수직 슬라이스 (핵심 규칙)

- **slice 끼리 직접 import 금지.** `features/chat` 가 `features/sessions` 를 import 하면 실행 주체가 같든 다르든 lint error.
- **교차가 필요할 때 3가지 해소책**:
  1. 공유 *타입* → `contracts/` 로 승격(예: `TurnContext` · `SessionPublisher` 계약).
  2. 구조적 *포트* 로 결합 절단 — 소비 측이 필요한 메서드만 인라인 인터페이스로 받는다(예: `TurnCoordinator` 의 `registry: { promote(...) }`, approvals 의 `SessionLookup`).
  3. 컴포지션 루트(`app/`)가 concrete 를 **주입**한다.
- 같은 slice 내부는 상대경로(`./x`)로, contracts/adapters/infra/shared 는 상대경로로 참조한다.

## 원격 요청은 Chromium 스택으로만

> 근거·모듈 인벤토리 정본은 [`../../docs/arch/backend/security.md`](../../docs/arch/backend/security.md) §1.8·§1.9, 결정 근거는 [`../../docs/decisions/003-electron-network-stack.md`](../../docs/decisions/003-electron-network-stack.md).

Node 쪽 프로세스는 **Node 전역 `fetch` 를 쓰지 않는다.** Node(undici) 스택은 OS 프록시·PAC 와 OS 인증서 저장소를 보지 않아 사내 프록시 뒤의 사설 CA 서버로 나가지 못한다.

- **전역 `fetch(` 를 부를 수 있는 파일은 `src/node/infra/net/net-fetch.ts` 하나뿐이다.** 위반은 `scripts/policy/no-node-fetch.test.ts` 가 네 주체 루트 전체에서 잡는다(메서드 호출 `ses.fetch(` · `ctx.fetch(` · `this.deps.fetchImpl(` 은 제외).
- **Chromium 스택을 직접 무는 파일은 셋이다** — `src/node/infra/net/net-fetch.ts`(`net.fetch`) · `src/node/infra/net/net-request.ts`(`net.request`) · `src/main/infra/browser-session.ts`(`Session` · `BrowserWindow`). 판정·변환은 순수 모듈(`src/node/infra/net/net-response.ts`)로 떼고 여기서는 배선만 한다.
- 소비자는 `typeof fetch` 포트로 **주입받는다** — 기본값 금지.
- 브라우저 세션(cookie jar)이 필요한 요청은 `BrowserSessionStore.send` 를 쓰며, feature 는 `BrowserSessionPort` 로 주입받는다.
- **`redirect:'manual'` 은 Electron 에서 의미가 다르다.** 3xx 를 직접 받아야 하면 `net.fetch` 가 아니라 `src/node/infra/net/net-request.ts` 의 `sendOnce` 를 쓴다(`netFetch` 가 manual 요청을 그리로 우회).

## 두 가지 강제 규칙

1. **`boundaries/dependencies`** — 위 DAG 하향 방향 + feature 같은-slice 만 허용(상위/교차 참조 error). v6 object 문법(`from:{type}` · `allow:{to:{type, captured}}`).
2. **`import/no-cycle`** — 같은 레이어 내부 순환까지 빌드 에러로 차단.

## 작업 규칙

- **상위/교차를 참조하고 싶으면 의존을 뒤집어라.** 콜백·구조적 포트·주입으로 방향을 하향·슬라이스-내부로 유지한다.
- **구체 Harness/ModelProvider 정책**은 하네스별 구현 디렉터리와 앱 조립부(`app/harnesses` · `app/deployment` · 두 호스트의 `bootstrap` · `index`)가 소유한다.
- **네이밍**: 컴포지션 루트=`DataBootstrap` · `AgentBootstrap`, 영속=`HistoryWriter`, 사용량=`UsageTracker`, 승인 broker=`ApprovalBroker`, 턴 상태=`TurnContext`. `SessionAdapter` · `adapters/` 이름은 유지. 어댑터와 세션 처리기 사이는 에이전트 포트 — 채널마다 하나인 ACP SDK 연결(`LiveTurn.agent` · 값 `shared/acp/v2.ts`) — 이고, 호스트 사이는 세션 이벤트(`shared/session-events.ts`)다([ADR-015](../../docs/decisions/015-acp-v2-session-protocol.md) · [ADR-030](../../docs/decisions/030-acp-sdk-connect.md)).
- 모듈이 4책임 이상으로 비대해지면 slice 내부에서 응집 단위로 분해한다.
- **시험 소스는 자기 주체 + `src/node` + `src/shared` 만 참조한다**(창 시험은 renderer·shared). 주체 사이 계약은 생산·소비 양쪽 시험이 같은 import 없는 표본(`src/shared/contract-*.testfixture.ts` · `src/node/shared/contract-*.testfixture.ts`)을 쓰고, 저장소 규칙 스윕·실제 CLI 통합은 `scripts/policy/` · `scripts/e2e/` 에 둔다. 판정은 [실행 모델](../../docs/arch/execution-model.md)의 시험 경계 규칙 (n) 이 한다.

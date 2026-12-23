# Backend Architecture — Extension Standardization (개발환경 표준화·배포 계층)

> 이 문서의 독자: AI agent (1순위), 팀 동료 (2순위)
> 관련 문서: [../../ARCHITECTURE.md](../../ARCHITECTURE.md) (인덱스), [provider-runtime.md](./provider-runtime.md) (런타임 정규화 — *짝 문서*), [adapters.md](./adapters.md) (자산 변환 매트릭스), [security.md](./security.md) (비밀·MCP credential), [terms.md](./terms.md) (사람용 용어)
> 진실의 기준: **코드와 어긋날 경우 코드 우선** — 발견 시 사용자에게 보고.

> **상태**: 🛠 *§5.1 배포 계층 구현 완료 (스테이지 A, PR #47) · 잔여 표준(agents/commands 변환) 설계 대기* · hook 자산은 배포 대상이 아니다(ADR-014). 코드에 반영된 것은 **`sources/dist` 분리와 배포기**뿐이다 — 배포기의 실체는 [`features/extensions/claude/deployer.ts`](../../../app/src/agent/features/extensions/claude/deployer.ts) 의 `deploy()`/`DeployResult` 이고 `ExtensionDeployer` 는 그 모듈을 가리키는 **설계 이름**(코드에는 헤더 주석으로만 있다). `StandardConformance` 와 `migrate-sources` 는 **아직 구현체가 없다**(§5.3 · `:146` 주석과 같은 판정). 신규 배포 타입(`ExtensionDeployer`·`StandardConformance`)은 본 문서가 **정본(SSOT)** 이고, 런타임 타입(`PermissionBridge`·`RevertManager`·`HarnessEvent`·`SessionEvent`)은 [provider-runtime.md](./provider-runtime.md) 가 정본 — 본 문서는 *참조만* 한다(중복 정의 금지).
>
> **출처 신뢰 원칙**: 각 사실 옆에 `[검증]`(SDK 1차 출처/현재 코드 확인) / `[미확인]`(구현 전 실제 SDK 타입 확정 필요)을 표기한다. 두 SDK 는 설치돼 있다(`app/package.json` — claude 어댑터 활성, opencode 는 조사·계약 검증용) — `[미확인]` 은 OpenCode 런타임 배선 전 항목에 남는다.
>
> **핵심 명제**: 이 앱은 "엔진 통합" 앱이 아니라, **엔진이 아니라 업계 표준(AGENTS.md·MCP·SKILL.md)을 1차 추상화 단위로 삼는** 앱이다. 새 엔진 편입은 "그 표준을 구현하는가?"라는 단일 질문으로 환원된다.

## 1. 설계 원칙

엔진은 자주 바뀌고 새로 생기지만, 거버넌스 기구가 관리하는 표준은 상대적으로 안정적이다. 앱이 표준에 정렬하면 새 엔진은 "그 표준을 구현하는가"라는 단일 질문으로 편입된다.

세 가지 규칙을 따른다.

1. **표준 정렬과 보안 경계(권한·되돌리기)에만 선제 투자한다.** 그 외는 사용처가 강제할 때 만든다.
2. **사용처 없는 추상을 만들지 않는다.** 읽는 코드가 없는 자료구조, 트리거할 사례가 없는 정책, 끼울 엔진이 없는 인터페이스는 만들지 않는다.
3. **공통 인터페이스는 미리 설계하지 않고 세 번째 사례가 강제할 때 추출한다 (rule of three).**

따라서 1차 구현은 범용 어댑터가 아니라 **두 개의 구체 엔진 클래스**로 시작하며, 공통화는 사용하면서 추출한다.

> **짝 문서와의 방법론 정합**: 이 deferral/standards-first 입장은 [provider-runtime.md](./provider-runtime.md) 의 upfront-normalization 카탈로그와 **양립**한다. provider-runtime.md 의 정본 인터페이스는 *목표 카탈로그*이고, 구현은 rule of three 로 점진 추출하되 **v1 은 `permission.requested` 를 우선 정규화**한다(§6). 두 문서는 "목표 스펙(provider-runtime) + 구현 방법론·배포 계층(본 문서)"으로 한 쌍을 이룬다.

## 2. 표준의 분류

에이전트 개발환경의 확장 리소스는 네 축으로 나뉘고, 거버넌스 성숙도가 다르므로 동일하게 다루지 않는다.

| 축 | 표준 | 거버넌스 | 앱의 처리 |
|---|---|---|---|
| instructions | AGENTS.md | AAIF (Linux Foundation) | SSOT 로 공통화 (§5 AGENTS.md 채택) |
| custom tool | MCP | AAIF (Linux Foundation) | 서버 정의 공통, 설정만 렌더 (현행 `common/mcp/resolve.ts` 선례) |
| skill | Agent Skills / SKILL.md | 개방 표준 + 벤더 확장 | 표준 본체 공통화, 확장은 게이팅 |
| hook / lifecycle | (표준 부재) | 없음 | **정규화하지 않고 엔진별 분리 — 배포하지 않는다** (adapters.md §3.2, ADR-014) |

AGENTS.md 와 MCP 는 같은 재단(AAIF) 거버넌스로 수렴했으므로 공통화의 1차 후보다. Agent Skills 는 개방 표준이되 Claude 가 주도·확장하고 OpenCode 가 네이티브 지원하는 형태라, 표준 본체는 공통화하고 벤더 확장만 게이트한다. hook 은 cross-tool 표준이 없고 엔진별 실행 모델(shell exit code, in-process throw, config matcher 등)이 근본적으로 달라 통합하지 않는다 — 이 입장의 근거는 [ADR-014](../../decisions/014-hooks-observe-only.md) 다.

`commands` 는 독립 축이 아니다. Claude 가 custom commands 를 skills 로 병합했으므로, commands 는 skill 의 invocation surface 로 본다(adapters.md §3.1 Command 행).

**호환성 기준 소유 모델**: 위 표의 처리는 "엔진 밖에서도 표준인가"(=cross-engine 호환)로 갈린다. Orcinus orca SSOT 가 관리·배포하는 **호환 자산은 AGENTS.md·MCP·SKILL.md** 셋이다. 반면 **agents·commands·hooks·full-plugin 번들**은 엔진 고유(엔진 *안에서만* 표준)라 **engine-specific 으로 분류**하고 Orcinus orca SSOT 에서 제외한다 — 각 엔진이 SSOT 이며 Orcinus orca 는 배포하지 않는다. Claude 네이티브 플러그인은 설치 registry와 활성 설정을 읽어 기존 설치 경로에서 SDK로 로드한다. Orcinus orca 자산으로 재배포하지 않으며 로딩·스킬 목록 계약은 [adapters.md](./adapters.md)를 따른다. 단 **런타임 hook**(`options.hooks` in-process 콜백)은 배포 자산이 아니라 어댑터 구현 디테일로 유지된다(adapters.md §3.2, ADR-014).

## 3. 시스템 구조

```text
┌─────────────────────────────────────────────────────────┐
│ UI Layer (chat, tool cards, approval prompts)            │
├─────────────────────────────────────────────────────────┤
│ 표준 계층 (배포 시점 — 세션 시작 전)                       │
│   ExtensionDeployer  ·  StandardConformance              │  ← 본 문서 §5 (정본)
├─────────────────────────────────────────────────────────┤
│ 런타임 계층 (실행 시점 — 세션 중)                          │
│   PermissionBridge · RevertManager · EventStream         │  ← provider-runtime.md (정본) §6 참조
├─────────────────────────────────────────────────────────┤
│ Engine (구체 클래스)                                       │
│   ClaudeEngine            OpenCodeEngine                  │  ← §4
└─────────────────────────────────────────────────────────┘
```

표준 계층은 사람이 편집한 단일 원천(sources)을 각 엔진 규약으로 배포한다. 런타임 계층은 배포된 환경에서 세션이 실행될 때 이벤트·권한·되돌리기를 다룬다. **두 계층은 ExtensionDeployer 의 산출물이 런타임 설정 입력이 되는 단방향으로 연결된다**(§9).

## 4. Engine 추상화 (구체 클래스로 시작)

범용 `BackendAdapter` 인터페이스를 미리 만들지 않는다. 두 엔진을 구체 클래스로 구현하고, 세 번째 엔진이 추가될 때 겹치는 부분만 인터페이스로 추출한다(rule of three).

```ts
class ClaudeEngine {
  // Agent SDK: query() / ClaudeSDKClient
  // 권한: canUseTool 콜백
  // 되돌리기: 대화는 resume/fork, 파일은 file checkpointing
  // 인증: API key | 로컬 바이너리 세션 | Bedrock/Vertex
}
class OpenCodeEngine {
  // SDK: createOpencode() / createOpencodeClient()
  // 이벤트: event.subscribe() SSE 스트림
  // 권한: 선택한 API 표면의 permission request → 응답 객체 (boolean body 아님)
  // 되돌리기: session.revert / session.unrevert
  // 인증: auth.set / 서버 config
}
```

엔진별로 표현력이 다른 기능(Claude 의 권한 갱신, OpenCode 의 직접 파일·검색 API)은 정규화로 뭉개지 않고, 해당 엔진 클래스 안에 그대로 둔다. UI 는 capability 를 보고 없는 기능의 버튼을 숨긴다(provider-runtime.md §4 SessionCapability / §15 CapabilityProbe).

위 `OpenCodeEngine`은 미구현 설계 예시다. 설치 SDK의 import별 호출·SSE 전송·권한 reply 차이는 [SDK 해설](../../opencode-sdk-spec.md)에 있으며, SDK 설치만으로 Engine 배선이나 배포 정책을 채택하지 않는다.

> **현행 코드와의 관계**: `app/src/node/adapters/common/types.ts` 의 `SessionAdapter`(`isInstalled`·`install`·`describe`·`complete`·`sendMessage`·`classifyError`·`agentSpawnEnv`)는 **이미 존재하는 인터페이스**지만 현재 **claude 단일 구체** 구현뿐이다([adapters.md §1.1](./adapters.md)). 본 설계는 이를 부정하지 않는다 — `SessionAdapter` 는 세션 실행의 얇은 계약으로 두고, *엔진 전체*(인증·되돌리기·직접 API 등)를 묶는 범용 `BackendAdapter` 추출은 **3번째 엔진까지 미룬다**([adapters.md §1.9](./adapters.md) 새 백엔드 체크리스트와 연계).

## 5. 표준 계층

### 5.1 sources / dist 분리

```text
~/.config/orcinus-orca/
├── orcinus-orca.json                # 앱 전역 env (부팅 1회 로드 — agents 필드 제거, TRD §6.8)
├── sources/                 # 사람이 편집하는 단일 원천 (SSOT — 호환 자산만)
│   ├── instructions/        # AGENTS.md (SSOT, cross-engine 표준)
│   ├── skills/              # SKILL.md (폴더 규약, cross-engine 표준)
│   ├── mcp/                 # 벤더 중립 MCP 서버 정의 (${VAR} placeholder)
│   └── settings/            # provider 별 settings (어댑터-네이티브 스키마, TRD §6.8)
│       └── <adapter>/       #   디렉토리 이름 = provider (열거 SSOT)
│           └── <provider>/settings.json  # 모델은 settings.json 파싱(claude/model-parser.ts, 파생 캐시 없음)
└── dist/<engine>/           # ExtensionDeployer 산출 = 런타임 plugin 패키지 (편집 금지)
    └── plugins/orcinus-orca/
        ├── .claude-plugin/plugin.json  # name=orcinus-orca, description/version 고정
        ├── skills/                     # sources/skills projection (SDK plugin skill)
        ├── agents/                     # 후속 자산용 빈 스캐폴드
        └── .mcp.json                   # query 전 확장된 활성 MCP (Claude plugin loader 입력)
    # settings.json 은 dist 에 두지 않음 — query flag(options.settings)로 주입(아래)
```

> **소유 모델 (plugin 패키지 기준)**: Orcinus orca 가 관리하는 skill·mcp 는 `plugins/orcinus-orca` 라는 단일 Claude Code plugin 패키지로 projection 한다. agents 는 구조만 스캐폴드하고 실제 자산 변환은 후속으로 남긴다. hooks 는 스캐폴드도 두지 않는다(ADR-014). commands 는 레거시라 배포하지 않는다.
>
> **외부 사용량 리포트는 배포 계층에 없다**: 사용량 전용 확장점은 **제거됐다** — 구 `static/modules/` 레지스트리도, 그것을 선언으로 옮긴 필드도 없다(0183 r2). 앱이 집계하는 사용량은 **로컬 턴 집계**(`UsageTracker`)뿐이고, `sources/settings/<adapter>/<provider>/settings.json` 은 bedrock/vertex/custom 을 선생성하지 않는다. 사내 사용량 endpoint 가 필요한 배포는 **확장점이 아니라 코드**로 붙인다 — 그 기능을 쓰는 feature 가 `BoundAuth.request` 로 부르고, 주기 실행이 필요하면 컴포지션 루트가 `Scheduler` 에 action 을 등록한다(절차: [`../../guides/closed-network-extensions.md`](../../guides/closed-network-extensions.md) §5-b).

> **dist = 런타임 plugin 패키지**: `dist/<engine>/plugins/orcinus-orca` 는 SDK `options.plugins: [{type:'local', path}]` 가 직접 읽는 경로다. 더 이상 세션 cwd 로 `.claude/skills`·`.mcp.json` 을 복사하지 않는다. MCP 도 `options.mcpServers` 가 아니라 plugin `.mcp.json` 로 로드되도록 query 전 렌더한다. `options.mcpServers` 는 인프로세스 runtime tool(`claude/runtime-tools.ts` `adaptRuntimeTools`)에만 쓴다. plugin `.mcp.json` 은 `${VAR}` 를 확장한 활성 MCP 설정을 담을 수 있으므로 dist/.bak 에 평문 비밀이 잔존할 수 있다. 원천은 여전히 `sources/mcp/mcp.json` + safeStorage 이며 dist 는 파생 산출물이다. **settings.json 은 plugin 패키지의 예외** — 파일로 설치하지 않고 query flag(`options.settings` 인라인 JSON 문자열)로 주입한다(settingSources 와 직교·최우선 레이어 — `settingSources: ['project','local']` 이라 사용자 전역 `~/.claude/settings.json` 은 읽지 않는다, TRD §6.8). provider settings.json 은 `~/.claude/settings.json` 과 동일 취급이라 **env 를 포함한 채** verbatim 주입된다(handoff 0028 — argv 노출은 수용된 트레이드오프, security.md §1.4). `options.env` 에는 시스템(턴) env 만.
>
> **설정 범위**: `query()` 는 `settingSources: ['project','local']` 로 호출한다(`claude/adapt.ts`의 `adaptSettingSources`). 사용자 전역 settings는 상속하지 않고 native 루트의 사용자 skills만 wrapper plugin으로 전달한다. 루트 해석과 실행 오버라이드는 [adapters.md §1.3](./adapters.md)를 따른다. Orcinus orca sources/dist는 앱이 제공하는 확장의 원본·배포 계층이며 하네스 native 세션·리소스 저장소를 대체하지 않는다. `disallowedTools`의 `WebSearch`는 대화 실행의 웹 검색을 차단한다.
>
> **구현 상태 (0058 구현됨)**: 코드가 Claude plugin 레이아웃으로 정렬됐다. `features/extensions/claude/deployer.ts` 는 `plugins/orcinus-orca` 패키지를 렌더하고, `claude/adapt.ts` 는 `options.plugins` 와 `orcinus-orca:<skill>` 필터를 주입한다. `options.mcpServers` 경로는 레거시로 남아 있으나 기본 query 경로에서는 호출하지 않는다.

### 5.2 ExtensionDeployer

배포는 렌더 후 검증과 백업을 거친다. 다단계 파이프라인이나 다중 drift 정책은 두지 않고, 안전한 기본 동작 하나로 시작한다.

```ts
type DeployOptions = { dryRun?: boolean }
function deploy(engine: EngineId, opts: DeployOptions): DeployResult {
  // 1. render : sources → 엔진 규약 산출물
  // 2. validate: 산출물이 엔진 스키마에 맞는가 (특히 MCP 키 이름)
  // 3. dryRun ? 계획 출력 : backup-then-write
}
```

축별 동작:

| 축 | 렌더 동작 | 비고 |
|---|---|---|
| instructions | AGENTS.md 를 SSOT 로 두고 각 엔진 instruction 파일로 렌더 | 엔진이 AGENTS.md 를 직접 읽거나 `@import` 로 끌어쓰면 그대로 사용 |
| skills | `dist/<engine>/plugins/orcinus-orca/skills/` 로 **복사** (plugin skill projection) | 심링크는 샌드박스 이슈를 피해 복사 우선 |
| mcp | 활성 서버를 resolver 로 해석해 `dist/<engine>/plugins/orcinus-orca/.mcp.json` 로 **배포** + **키 이름 검증** | 해석된 값이 dist 에 렌더된다 — raw secret 반출의 문서화된 예외 1(security.md §1.4-b) |

> **dist 에 두지 않는 것**: ① **settings.json** — provider settings 는 파일 설치가 아니라 query flag(`options.settings`)로 주입(TRD §6.8). ② **agents·commands·hooks 의 실제 자산** — engine-specific 이라 Orcinus orca 가 변환·배포하지 않는다(`agents/` 는 빈 스캐폴드, §5.1; §2, adapters.md §3.1 — `hooks/` 는 두지 않는다, ADR-014). 런타임 hook 기능은 `options.hooks` in-process 경로로 별도 유지(adapters.md §3.2).

`dist/<engine>` 산출물은 편집 대상이 아니다. 기존 파일이 마지막 배포와 다르면(사용자가 손댄 경우) 무단 덮어쓰기를 막기 위해 **항상 백업 후 기록**한다.

> **구현 상태 (0058 레이아웃)**: [`features/extensions/claude/deployer.ts`](../../../app/src/agent/features/extensions/claude/deployer.ts) 는 §5.1 의 plugin 패키지 레이아웃을 렌더하고 `deployer.test.ts` 가 같은 레이아웃을 검증한다. (⚠️ `conformance.ts` 는 **코드에 존재하지 않는다** — `StandardConformance` 는 설계 단계이고 구현체가 없다. 아래 §5.3 을 구현 완료로 읽지 말 것.) 최초 부팅 스캐폴드 [`features/extensions/claude/scaffold.ts`](../../../app/src/node/features/extensions/claude/scaffold.ts) 는 provider settings 만 시드하고, 번들 first-party 콘텐츠는 skill 시딩(`skills/seed.ts`, 0078)이 따로 맡는다 — agents·commands·hooks 번들은 없다. **claude-only — `engine` 파라미터가 OpenCode seam.**

> **현행 선례 재사용**: MCP 소스의 `${VAR}` 확장과 서버별 미해결 제외는 공통 `mcp/resolve.ts`가 소유한다. 문자열 치환은 `infra/vars.ts`, 토큰·비밀·허용된 환경변수 해석은 `mcp/resolver.ts`가 맡는다. Claude wrapper와 managed source가 같은 해석을 사용한다([security.md §1.4](./security.md)).

### 5.2-a 하네스 공통 MCP 실행

`features/extensions/common/mcp/managed-source.ts`는 활성 사용자 MCP와 인증된 application Plugin을 하나의 revision으로 제공한다. `resolve.ts`의 `resolveMcpConfig`가 변수 해석을 소유하며 Claude 배포와 managed source가 같은 결과를 사용한다. source 변경은 저장·인증 성공 뒤 발행하고 같은 실행 값은 같은 revision을 유지한다.

`bridge.ts`는 공식 MCP SDK로 application 도구의 schema·annotations·handler 결과를 노출한다. 세대별 lease가 listener를 공유하며 인증 철회·요청 취소·종료 신호를 호출에 결합한다. session 도구는 기본적으로 제외한다.

OpenCode `managed-mcp.ts`는 source identity를 안정적인 runtime alias로 투영한다. 실제 연결 관측을 safe metadata로 되돌리고 Composer의 메뉴·멘션·강조가 같은 집합을 사용한다. 첫 입력 전 준비는 관측 owner가 연결을 유지할 때만 사용 가능 목록으로 제공한다. credential과 native 파일의 경계는 [security.md](security.md)를 따른다.

### 5.3 StandardConformance

엔진을 "표준을 얼마나 구현하는가"로 기술한다. 실재하는 값과 런타임이 실제로 읽는 필드만 둔다.

```ts
type StandardConformance = {
  instructions: {
    agentsMd: 'native' | 'manual_import'   // 현재 두 엔진에 실재하는 값만
    mergePolicy: 'nearest_wins' | 'layered_memory'
  }
  tool: {
    mcp: 'native' | 'none'
    transports: ('stdio' | 'streamable_http')[]
    mcpSpecVersion: string                 // 스펙이 날짜 버전을 가지고 깨지는 변경이 있음
    configFormat: string                   // 렌더 타깃
  }
  skill: {
    skillMd: 'native' | 'none'
    compatibilityPaths?: string[]          // 예: .claude/skills
  }
  hook: {
    standardized: false                    // 항상 false (§2)
    executionModel: 'shell_exitcode' | 'inprocess_throw' | 'config_matcher'
  }
}
```

capability 플래그는 그것을 읽고 분기하는 코드가 생길 때 추가한다(규칙 2). 새 엔진 편입은 이 구조를 채우는 일이다.

### 5.4 AGENTS.md 채택 (instructions SSOT)

instructions 는 **AGENTS.md**(AAIF/Linux Foundation 거버넌스)를 SSOT 로 채택한다. `[검증: AAIF 표준]` / 엔진 네이티브 지원 여부는 `[미확인]`(StandardConformance.instructions.agentsMd 로 기술).

> **현행 instructions 모델과의 통합 경로 (코드 변경 0)**: 현재 instructions 는 **구조화 시스템 프롬프트 헤더** 하나로 합성된다 — 프로젝트 지침(DB)이 `# Project` 섹션에 포맷화되어 `systemPromptAppend` 로 실린다([adapters.md §1.4](./adapters.md) ExtensionBuilder, 정본 [system-prompt.md](./system-prompt.md) §2A). 별도의 정적 정책 append 체인은 두지 않는다(같은 문서 §2). AGENTS.md 채택 시:
> - `sources/instructions/AGENTS.md` 가 사람이 편집하는 SSOT 가 되고, ExtensionDeployer 가 엔진 instruction 파일로 렌더(또는 엔진이 AGENTS.md 직접 읽기).
> - 프로젝트 지침(DB)과 AGENTS.md 의 병합 정책(`mergePolicy`)은 구현 PR 에서 확정 `[미확인]`.

## 6. 런타임 계층 (cross-ref only)

런타임 계층의 타입은 [provider-runtime.md](./provider-runtime.md) 가 **정본**이다. 본 문서는 재정의하지 않고 연결만 한다.

| 런타임 관심사 | 정본 |
|---|---|
| 권한 승인(agent-originated) | [provider-runtime.md §3](./provider-runtime.md) PermissionBridge · ApprovalResolution 2분기 |
| 되돌리기(대화 ≠ 파일) | [provider-runtime.md §5](./provider-runtime.md) RevertManager |
| 이벤트 스트림 정규화 | [provider-runtime.md §2](./provider-runtime.md) `HarnessEvent` → ACP v2 · `SessionEvent` |

**EventStream 시퀀싱**: 이벤트 union 을 미리 완성하지 않는다. UI 가 실제로 소비하는 것만 정규화하고 나머지는 통과시킨다. 1차에서 정성껏 정규화하는 것은 `permission.requested` 하나다(UI 가 반드시 소비하고 엔진 차이가 크므로). 메시지 델타·도구 호출은 표시에 필요한 만큼만, 그 외 엔진 고유 이벤트는 소비자가 생길 때 케이스를 추가한다. → 이 시퀀싱 주석은 provider-runtime.md 헤더의 양립 노트와 정합한다.

## 7. 1차 구현 스코프

**포함한다**: 두 엔진 구체 클래스, PermissionBridge 와 승인 상태 머신, conversation/file 되돌리기 분리, AGENTS.md SSOT 렌더, MCP 서버 정의 렌더와 키 검증, sources/dist 분리와 백업 후 기록, `skillMd: native|none`, `mcpSpecVersion`.

**연기한다 (필요해질 때 추가)**: 범용 Engine 인터페이스(세 번째 엔진에서), EventStream union 완성, 자동 verify, `vendorExtensions` 같은 미사용 플래그.

**만들지 않는다**: 아직 어떤 대상 엔진에도 없는 미래 enum 값, 미사용 maturity 자료구조, 양방향 probe→redeploy 루프, 다중 drift 정책.

## 8. 표준 변화 대응

capability 는 정적이지 않다. 표준 버전(MCP 스펙 날짜 등)에 종속되며, 거버넌스(AAIF)에서 skill 표준이 수렴하거나 hook 표준이 생기면 **게이팅에서 정규화로 승격**한다. 따라서 SSOT 는 앱 독자 포맷이 아니라 **표준 파일(AGENTS.md, SKILL.md, MCP 정의) 자체**로 둔다. 앱이 자체 포맷을 SSOT 로 삼으면 표준 생태계와 단절된다.

## 9. 런타임 정규화 문서와의 관계

이 문서는 **개발환경 표준화(무엇을 배포·주입하는가)** 를 다룬다. 세션 실행 중의 이벤트·권한·세션 흐름 정규화는 [provider-runtime.md](./provider-runtime.md) 가 다루며, 둘이 한 쌍으로 앱을 닫는다. **ExtensionDeployer 산출물이 런타임 계층의 설정 입력이 되는 단방향 연결**이다(표준 계층 → 런타임 계층, 역방향 없음).

# 폐쇄망(사내) 배포 — 로그인 게이트·확장 추가 가이드

회사 폐쇄망에 Orcinus orca 를 배포할 때, 코어를 고치지 않고 **로그인 게이트·LLM 자격증명·사내 서비스
도구·로그인 프리 기본 도구**를 붙이는 방법의 정본. 대상 독자는 **Orcinus orca 내부 구조를 모르는 외부 에이전트/사내 개발자**다 —
각 절은 순서대로 실행 가능한 단계로 쓴다.

> **구조·설계 근거는 [`arch/backend/auth.md`](../arch/backend/auth.md) 가 정본이다.**
> 이 문서는 *무엇을 어떤 순서로 하는가* 만 다룬다(구조 서술 = `arch/`, 실행 절차 = `guides/`).
> 계약의 형상은 `app/src/data/contracts/auth.ts` 가 진실 — 예제와 어긋나면 코드가 이긴다.
>
> **0180/0181 요약**: 0157 이 세운 4축 구조(`AuthMethod` × `Connector` × `Binding` × `PluginHost`)는
> 0180 에서 전면 제거됐고, 0181 이 **축 하나**로 다시 세웠다. 구 문서의
> `contracts/auth-method.ts`·`contracts/connector.ts`·`acceptedMethods`·`bindingId` 는
> **더 이상 존재하지 않는다** — 어디서 보더라도 인용하지 마라.

---

## 0. 무엇을 추가하려는가 — 라우팅

### "플러그인" 이라는 말부터 푼다

0157~0178 에는 *provider·connector 를 묶는 빌드타임 패키지* 라는 뜻의 **플러그인**이 있었다.
**0180 이 그것을 지웠고, 0188 이 같은 이름을 다른 뜻으로 되살렸다** — 지금 **Plugin 은 제품 기능
단위**(`features/plugins/<name>/`)이고 등록은 `app/deployment/plugins.ts` 가 한다(Confluence 가
그 예다). 그 밖의 두 용례는 UI 우산어(`nav.plugins` 카탈로그 탭)와 Claude Code 플랫폼 배포
산출물(`OO_PLUGIN_NAME`)이다([`GLOSSARY.md`](../GLOSSARY.md) `Plugin` 표제어).

세 뜻이 한 단어를 쓰므로 **문맥 없이 서로 대체하지 않는다.**

따라서 **"플러그인을 추가한다" 는 요청은 아래 라우팅 표의 작업으로 번역한다.** 번역하지 않고
착수하면 없는 개념을 찾아 헤매게 된다.

### 라우팅 표

| 하려는 일 | 레시피 | 축 | 재빌드 | 요청 주체 |
|---|---|---|---|---|
| 앱을 열 때 사내 로그인을 **강제**한다 (ADFS/WIA) | **[A — §2](#2-레시피-a--로그인-게이트-추가-구-kindgate)** | `AuthDefinition` + `gate-auth.ts` membership | 필요 | — |
| 사내 **모델 게이트웨이**에 자격증명을 붙인다 | **[B — §3](#3-레시피-b--harness-실행-구성-추가-구-kindllm)** | `AuthDefinition` + `harness-runtime.ts` augmenter | 필요 | Orcinus orca(발급) → Harness(사용) |
| 사내 **프록시·사설 CA** 를 Claude subprocess 에 먹인다 | **[B-2 — §3-d](#3-d-spawn-env-주입점--프록시사설-ca-같은-환경-적응값)** | `spawn-env.ts` injector (모든 key) | 필요 | — |
| 인증이 필요한 **내장 도구**를 모델에 노출한다 (Confluence 등) | **[C — §4](#4-레시피-c--plugin--내장-도구-구-kindservice)** | `AuthDefinition` + `plugins.ts` binding | 필요 | **Orcinus orca** (`BoundAuth.request`) |
| 앱 로그인·인증 없이 항상 제공하는 **내장 도구**를 추가한다 (공개 API·로컬 키·호스트 exe) | **[C 로그인 프리 — §4](#로그인-프리-plugin-레시피)** | `LoginFreeDefinition` + `LOGIN_FREE_DEFINITIONS` + `plugins.ts` binding | 필요 | Plugin (`LoginFreePluginAuth.request` 또는 직접 실행) |
| 호스트 PC 에 설치된 **OpenCode 설정을 그대로** 읽기 전용 엔진&모델 카드로 띄운다 (연결 버튼) | **[C 연결 — §4](#로그인-프리-연결-레시피--호스트-opencode-모델)** | `LoginFreeDefinition.connect` + contribution + augmenter + `harnessRows` | 필요 | 호스트 OpenCode CLI (`HostHarnessPort`) |
| 그 외 모든 서비스 연동 | **[D — §5](#5-레시피-d--mcp-서버-추가-재빌드-없음)** | MCP 서버 | **불필요** | claude CLI |

**"재빌드 없이 서비스를 추가하고 싶다" → 레시피 D(MCP) 를 쓴다.** 인증이 필요한 MCP 서버는
`mcp.json` 에서 `${BINDING:<providerId>}` 로 provider 의 토큰을 참조할 수 있다(값 소유는 Orcinus orca
vault 가 유지, §5).

> **런타임 임의 코드 로딩은 금지한다** — Electron main 에서 임의 코드 실행은 filesystem·cookie·vault
> 전권을 주는 것과 같고 타입 검증도 성립하지 않는다. 이 정책은 0188 에서도 유지된다.
> A·B·C 는 전부 **빌드타임 선언**이고, UI 에 "추가" 버튼이 없는 이유가 이것이다.

---

## 1. 공통 사전 지식 (레시피 A·B·C 공통)

### 1.1 고치는 파일은 `app/deployment/` 묶음뿐이다

```
app/src/data/app/deployment/
├── auth-definitions.ts  ← AUTH_DEFINITIONS / LOGIN_FREE_DEFINITIONS (기본값: []) → 레시피 A·B·C
├── gate-auth.ts         ← 그중 앱 로그인 게이트 membership   → 레시피 A
├── harness-runtime.ts   ← Harness 실행 구성 augmenter        → 레시피 B
├── plugins.ts           ← Plugin 도구 조립·가시성            → 레시피 C
├── connections.ts       ← 카탈로그 row 조립(gate·harness·plugin·usage)
└── usage-fetcher.ts     ← 원격 사용량 concrete               → 레시피 E

app/src/agent/app/deployment/
└── spawn-env.ts         ← spawn env 주입점 (기본값: undefined) → 레시피 B-2 (§3-d)
```

기본 배포는 전부 비어 있다. 그래서 OSS/prod 기본 빌드는 **로그인 화면 없이 열리고** 도구·자격증명
주입도 일어나지 않는다. (**dev 빌드는 다르다 — §6 을 반드시 읽는다.**)

> **미도달 파일 등록 (`fork-extension`)**: 폐쇄망 포크가 기본 앱 진입점에서 닿지 않는 새 모듈을 `src/data/` 아래에 추가하면 `app/scripts/ui-thread-rules.mjs` 의 `ALLOWED.m.unreached` 에 `{ file, kind: 'fork-extension', reason }` 으로 등록해야 프로세스 경계 가드 `(m)` 를 통과한다([`../arch/execution-model.md`](../arch/execution-model.md)).
>
> **레시피 정본은 이 문서다** (0190). `app/deployment/*.ts` 주석은 *틀리면 조용히 실패하는*
> 불변식만 남기고 여기를 가리킨다 — 같은 예제를 두 곳에 두었더니 실제로 세 군데가 갈렸다.

**factory 는 Bootstrap 이 넘긴 인자만으로 조립한다.** 시그니처는 이렇다:

| 파일 | factory | 받는 것 |
|---|---|---|
| `plugins.ts` | `createPluginBindings(deps: PluginDeploymentDeps)` | `auth` (`bindForPlugin`·`bindLoginFreePlugin`) · `registry: RuntimeToolSink` · `logger?` |
| `harness-runtime.ts` | `createConfigApiAugmenters(deps)` | `auth: AuthBinder` + `connectionValue` (raw secret 없음) |
| `harness-runtime.ts` | `createDirectCredentialAugmenters(deps)` | `secrets: Record<AuthId, () => string \| null>` **만** (선언한 id 만) |
| `connections.ts` | `createConnectionSources(deps)` | `auth: AuthBinder` · `gateMembers` · `plugins` (표시 입력은 함수 본문의 row 조각 인자로 넣는다) |
| `usage-fetcher.ts` | `createUsageFetcher(deps)` | `auth: AuthBinder` |

`AuthBinder` 는 `Pick<AuthRuntime,'bind'|'bindLoginFreePlugin'>` 다 (0190·0297) — 배포는 자기 AuthId 를
골라 `request` 를 쓸 뿐이고 `login`·`revoke`·`resume`·`subscribe`·`bindForPlugin`(raw credential)
에는 **도달하지 못한다** (컴파일 강제). 인증 lifecycle 은 IPC 핸들러와 부팅 복원이 소유한다.
자격증명 대상은 `bind(id)`, 로그인 프리 대상은 `bindLoginFreePlugin(id)` 로 고른다 — 로그인 프리
id 를 `bind`·게이트·MCP `${BINDING:<id>}`에 넣지 않는다(`bind(로그인 프리 id).request` 는
`unknown_auth` 로 거부된다). Plugin은 표에 적힌 별도 binder만 사용한다. 선언·바인딩·GUI의 소유
경계는 [인증 구조 정본](../arch/backend/auth.md#7-plugin)을 따른다. `AuthBinder` 를 직접 구현한
테스트 stub 이 있으면 `bindLoginFreePlugin` 도 채워야 컴파일된다.

**`bootstrap.ts` 는 열지 않는다.** 필요한 능력이 인자에 없으면 그것부터 이 표에 추가한다 —
부팅 파일을 배포마다 고치기 시작하면 이 디렉토리를 둔 이유가 없어진다.

**Harness 인증과 Usage 인증도 카탈로그에 행이 있어야 로그인할 수 있다.** `connections.ts` 가
`gateRows()`·`pluginRows()` 를 조각으로 노출하므로, 배포는 그 사이에 `{category:'harness', …}`·
`{category:'usage', …}` 를 직접 끼워 넣는다(§3·§5-b 예제).

동작 확인의 살아 있는 예제는 `app/src/data/app/deployment/deployment-wiring.test.ts` 다 — 비어 있지 않은 가상
배포 4종으로 Bootstrap→Plugin/Harness/Usage/카탈로그를 끝까지 태운다. 새 배포를 짜기 전에 이
파일을 먼저 읽으면 각 factory 가 실제로 무엇을 받아 무엇을 돌려주는지 한눈에 보인다.

### 1.2 인증 선언과 "무엇에 쓰는가" 는 다른 파일이다 (0188)

`AuthDefinition` 에는 **`kind`·`tools`·`llm`·`usage`·`envKey` 가 없다.** 인증 대상을 한 번 선언하고,
그것을 무엇에 쓸지는 옆 파일이 정한다.

| 무엇을 정하나 | 어디에 | 어떻게 |
|---|---|---|
| 인증 대상 자체 (id·origin·방식·probe) | `auth-definitions.ts` | `AuthDefinition` 상수 + `AUTH_DEFINITIONS` 배열 |
| 로그인 프리 대상 (id·label·선택적 origin) | `auth-definitions.ts` | `LoginFreeDefinition` 상수 + 별도 `LOGIN_FREE_DEFINITIONS` 배열 |
| 앱 로그인 강제 | `gate-auth.ts` | 위 상수를 **객체 참조**로 `GATE_AUTH_DEFINITIONS` 에 담는다 |
| Harness 실행 구성 | `harness-runtime.ts` | 선택된 key 에 `RuntimeConfigAugmenter` 를 붙인다 |
| 모델에 노출할 도구 | `plugins.ts` | Plugin 모듈로 tool server 를 만들고 binding 을 돌려준다 |
| 원격 사용량 | `usage-fetcher.ts` | `UsageFetcher` 구현을 돌려준다 |

**AuthId 문자열을 각 파일에 다시 적지 않는다** — `auth-definitions.ts` 가 export 한 상수의 `.id` 를
재사용한다. 어긋나면 도구는 모델에 보이는데 인증 대상을 못 찾는다.

⚠️ **`features/harnesses/` 와 혼동하지 않는다.** 그쪽은 `sources/settings/<harness>/<modelProvider>/`
트리를 열거·해석하는 슬라이스이고 **인증 선언이 아니다**. 이 가이드에서 "인증 대상을 추가한다" 는
`app/deployment/auth-definitions.ts` 를 뜻한다.

### 1.3 등록 시 검사는 셋뿐이다

| 검사 | 규칙 | 어기면 |
|---|---|---|
| **중복 `id`** | AuthId 는 유일해야 한다 | 뒤에 온 선언만 거부(앞의 것은 살아 있다) |
| **`id` 형태** | 케밥 소문자(`a-z0-9-`) | 그 선언만 거부 |
| **`origin` 형태** | scheme+host(+port). **경로·쿼리·후행 슬래시 금지** | 그 선언만 거부 |

거부는 **그 선언 하나만** 떨어뜨린다(구 구조의 패키지 단위 all-or-nothing 아님). 사유는
`auth.declaration.rejected` 로그로 남는다 — 선언했는데 화면에 안 보이면 여기부터 본다.

**게이트의 `probe` 검사는 등록이 아니라 소비 측에 있다** (0188) — Auth 코어는 자신이 gate 에
쓰이는지 모른다. `GATE_AUTH_DEFINITIONS` 의 원소 타입이 compile time 에 `probe` 를 강제하고,
부팅 composition 이 runtime 에서도 확인해 **확인할 수 없는 gate 가 있으면 게이트를 닫아 둔다**
(`auth.gate.blocked` 로그).

### 1.4 `AuthId` 는 한 번 정하면 바꾸지 않는다

vault 네임스페이스(`provider:<id>:<authKind>@<세대>` — **prefix 는 호환성 때문에 유지된다**. 세대는 로그인마다 새로 뽑히고 `Grant` 가 포인터를 갖는다)이자
`${BINDING:<id>}` 참조 대상이고, 내장 도구 서버 이름(`<id>-tools` → 모델이 보는
`mcp__<id>-tools__<tool>`)의 뿌리다. 바꾸면 저장된
자격증명을 읽지 못하고 사용자가 적은 MCP 설정과 도구 이름이 함께 깨진다.

케밥 소문자는 **권고가 아니라 검사다**(§1.3). 범위 밖 문자를 쓰면 등록·로그인·vault 저장은 전부
통과하는데 도구 노출과 `${BINDING:}` 치환만 조용히 깨지기 때문이다.

> 지금 어떤 id 로 등록돼 있고 그 도구가 모델에게 어떤 이름으로 보이는지는 **GUI 연결 탭의 상세
> 패널**이 그대로 보여 준다(식별자 · 노출 도구). 선언과 화면이 어긋나면 거기서 잡힌다.

### 1.4-b `probe` — 인증됐는지 한 번 물어보는 곳

```ts
probe: { path: '/rest/api/user/current' }   // origin 기준 상대 경로. 2xx = 인증됨
```

**선언하면 통과해야만 연결이 성립한다** — 로그인 직후에도, 부팅 복원에서도, 방식과 무관하게.
미선언이면 값이 입력된 것만으로 "연결됨" 이 되고, 서버가 그 PAT 를 이미 회수했는지는 실제 도구
호출이 401 을 받을 때에야 드러난다. gate 로 쓸 Auth 는 필수다(§1.3).

| 항목 | 규칙 |
|---|---|
| 판정 | **2xx** 이고 리다이렉트 체인의 **최종 URL 이 `Provider.origin` 으로 복귀**할 것 |
| 왜 최종 origin 까지 보나 | 미인증 SSO 는 IdP 로그인 폼을 **200** 으로 준다. status 만 보면 인증됨으로 오독한다(0174 실기) |
| 언제 도나 | ① grant 커밋 직후 ② 부팅 복원(gate 순차) ③ 게이트 통과 직후(나머지 Auth 1회 병렬) |
| 실패하면 | 로그인 중이면 되돌리고(입력형은 같은 폼에 사유 표시), 부팅이면 `expired` 로 강등 — grant 는 남겨 재인증 지점을 보여 준다 |
| 진단 | `auth.probe.result{ok,status,returnedToOrigin}` · `auth.probe.failed{reason}` |

> ⚠️ **한계 하나.** 인증 실패를 `200` + 로그인 HTML 로 주면서 리다이렉트도 하지 않는 배포는
> 통과한다(상태코드와 최종 origin 만 본다).
>
> ✅ **0188 에서 닫힌 것**: 재인증이 probe 에서 떨어지면 **이전 자격증명이 복구된다**. vault 값·
> grant·`verified`·`credentialRevision` 을 쓰기 전에 떠 두고 실패 시 되돌린다 — 실패한 재인증
> 한 번이 멀쩡히 살아 있던 연결을 끊지 않는다.

### 1.5 `present` — 자격증명을 요청에 싣는 방법

세 레시피가 공유하는 선언이다. **방식(`kind`)에서 추론하지 않는다** — 같은 PAT 를 서비스별로
Bearer 로도, Basic password 로도, `PRIVATE-TOKEN` 헤더로도 붙이기 때문이다.

```ts
present: { location: 'header', name: 'Authorization', scheme: 'bearer' }
```

| 필드 | 값 |
|---|---|
| `location` | `header` · `query` · `cookie` |
| `name` | 헤더/쿼리/쿠키 이름 |
| `scheme` | `bearer` · `basic`(값이 이미 `user:pass` 형태) · `token` · `raw`(값 그대로). 생략 가능 |

### 1.6 `sessionGroup` — 폐쇄망 도메인의 공통 설정

여러 사내 도메인이 **같은 SSO 세션**을 쓰는 것이 폐쇄망의 기본 형태다. 그 축은 `sessionGroup`
하나다 — 같은 문자열을 선언한 provider 들은 Electron 파티션 `persist:auth.<group>` 을 공유하며,
이것은 복사가 아니라 **같은 cookie jar 그 자체**다.

```ts
gate    : { sessionGroup: 'corp', allowedOrigins: ['https://adfs…', 'https://portal…'] }
service : { sessionGroup: 'corp', allowedOrigins: ['https://wiki…'] }
//          ↑ 같은 값 = 같은 jar. SSO 쿠키가 wiki 리다이렉트에서 재사용된다.
```

| 대상 | 공유되나 |
|---|---|
| cookie jar | **공유** — 같은 파티션 그 자체 |
| `allowedOrigins` | **합집합**으로 넓어진다 (각자 자기 호스트만 적어도 된다) |
| **grant** | **공유되지 않는다** — provider 단위다 |

마지막 행이 중요하다. jar 가 살아 있어도 각 provider 는 한 번은 로그인 흐름을 거쳐야
`valid` 가 된다. 다만 쿠키가 이미 있으면 창이 곧바로 `doneUrlPrefix` 로 떨어지는 **무마찰 왕복**이다.

> **부팅 시 등록된다** (0182). 선언된 group 은 `bootstrap.createProviderPlatform` 이
> `registerDeclaredSessions` 로 **로그인 전에** 등록한다. 0181 은 로그인 실행부에서만 등록해서,
> 재시작 후 쿠키·grant 가 살아 있어도 group 이 미등록이라 요청이 `등록되지 않은 session group`
> 으로 죽었다 — 401 강등 경로도 타지 않아 재인증 지점조차 뜨지 않았다.
> **등록 검사에서 거부된 선언의 jar 는 만들어지지 않는다**(입력이 `registry.list()` 다).

### 1.7 SP 를 부르는 네 순간, 그리고 다른 레이어에서 쓰는 법

앱이 사내 SP 를 부르는 순간은 넷이고, **전송은 이미 한 벌**이다 — `AuthenticatedRequester.transport()`
가 세션 grant 를 만나면 `BrowserSessionStore.send()` 로 위임한다.

| SP 호출 | 시점 | 통로 | 경로 표기 | 게이트 |
|---|---|---|---|---|
| whoami — 누구인가 | 로그인 중 | `sessions.send()` | origin 상대 | `allowedOrigins` |
| exchange — 인가 코드를 토큰으로 | 로그인 중 (창이 닫힌 직후) | `sessions.send()` | origin 상대 | `allowedOrigins` |
| **probe — 인증됐나** | **grant 커밋 직후 · 부팅 복원** | 인증된 요청 | origin 상대 | `checkOutboundRequest` 전부 |
| 그 외 API (도구·사용량…) | 로그인 후 | `BoundAuth.request()` | origin 상대 | `checkOutboundRequest` 전부 |

> **probe 는 grant 를 커밋한 *뒤* 돈다.** `checkOutboundRequest` 가 `grantStatus !== 'valid'` 를
> 거부하므로 커밋 전에는 요청 자체가 나가지 않는다. 순서를 뒤집으면(커밋 → 확인 → 실패 시
> 되돌림) 검증 경로와 사용 경로가 **글자까지 같아지고**, 후보 자격증명을 위한 전송 경로를 한 벌
> 더 만들 필요가 없다. 확인이 끝나기 전에는 renderer 로 아무것도 쏘지 않는다 — 떨어질
> 자격증명에도 게이트가 한 순간 열렸다 닫히기 때문이다.
>
> whoami·exchange 는 여전히 커밋 **전**이라 `sessions.send()` 를 쓴다.

**API 마다 선언하지 않는다.** `request` 는 origin 상대 경로면 무엇이든 받는다 — operation
레지스트리가 없다(배포가 선언 두 곳을 맞추지 않게 하려는 결정). 그래서 "SP 의 여러 기능" 은
선언 문제가 아니라 **그 경로들을 누가 소유하느냐**의 문제다. Confluence 가 정본 패턴이다:

| 층 | 파일 | 성격 |
|---|---|---|
| 요청 빌더 | `features/plugins/<sp>/rest.ts` | **순수** — 경로·컨텍스트 prefix·인코딩·특수 헤더. 네트워크 0 |
| 오케스트레이션 | `features/plugins/<sp>/connector.ts`(Jira 는 `service.ts`) | 좁힌 포트만 받는다 |
| 노출 표면 | `features/plugins/<sp>/tools.ts` | 정책 SSOT |

**소비자가 포트를 받는 방법은 위치에 따라 셋이다.**

| 소비자 위치 | 방법 | 선례 |
|---|---|---|
| `features/plugins/*` 안 | 직접 받는다 | `ConfluenceContext { request, signal?, logger }` |
| **다른 feature 슬라이스** | 소비 측이 **필요한 메서드만 담은 구조적 포트**를 선언하고 컴포지션 루트가 어댑터를 주입 (`src/AGENTS.md` §해소책 1+3) — 절차·예제는 **§5-b** | `features/usage/fetcher.ts` 의 `UsageFetcher` (0186) — 타입만 있는 파일이고, 주입은 `app/bootstrap.ts` 가 한다 |
| **renderer** | 전용 도메인 IPC 채널을 만든다 — 범용 프록시 채널은 **없고, 없는 것이 맞다** | `app/handlers/*` |

포트는 항상 좁혀 받는다. `providerId` 까지 클로저로 굳히면 `materialize`·`token` 같은 **값 표면**이
딸려오지 않는다:

```ts
request: (req, signal) => api.request('confluence', req, signal)
```

**요청 하나에 걸리는 규칙** — 어기면 요청 자체가 나가지 않는다(`BoundAuth.request`): 절대 URL·프로토콜 상대 금지 ·
예약 헤더(`authorization`·`cookie`·`proxy-authorization`) 금지 · grant 가 `valid` 가 아니면 차단 ·
컨텍스트 경로는 호출자가 prefix(`normalizeBasePath()` 재사용) · `query` 는 `path` 와 분리 ·
바이트가 필요하면 `responseType:'binary'` + `maxBytes` · redirect 는 홉마다 재검사 ·
요청별 인증 실패 status는 자동 `expired` 강등(미지정 기본값은 401/403, 세션 grant 는 **체인이
origin 밖에서 끝나도** 같다 — §2-c) ·
`signal` 전파.

---

## 2. 레시피 A — 로그인 게이트 추가 (구 `kind:'gate'`)

사내 IdP 에 로그인해야 앱이 열리게 한다. 인증 방식은 `browser-session` — Electron 창으로 IdP 에
로그인하고 그 partition(cookie jar)을 이후 요청에 재사용한다.

게이트 통과는 매일 로컬 00:00에 풀려 다시 로그인한다 — [현재 규칙](../arch/backend/auth.md#53-실행-중-날짜-경계와-일일-재로그인)·[근거 ADR-008](../decisions/008-daily-login-gate.md)을 확인한다.

### 단계

| # | 하는 일 | 고치는 파일 / 확인 지점 |
|---|---|---|
| 1 | `AuthDefinition` 상수를 선언하고 `AUTH_DEFINITIONS` 에 넣는다 | `app/src/data/app/deployment/auth-definitions.ts` |
| 2 | **`origin` 을 정한다** — `exchange.path` 가 붙는 기준이고 등록 검사의 대상이다. 로그인 시작 IdP 가 아니라 **probe·토큰 교환이 사는 호스트**로 잡는다(아래 주의) | 같은 파일 |
| 3 | `probe.path` 를 정하고 `config` 4필드를 채운다 (`sessionGroup`·`loginUrl`·`doneUrlPrefix`·`allowedOrigins`) | 같은 파일. **파일 헤더 주석에 같은 레시피가 들어 있다** — 거기서 시작하는 편이 빠르다 |
| 4 | **그 상수를 `GATE_AUTH_DEFINITIONS` 에 객체 참조로 담는다** — 이 단계를 빼면 인증 대상일 뿐 게이트가 아니다 | `app/src/data/app/deployment/gate-auth.ts`. 타입이 `GateAuthDefinition` 이라 `probe` 를 빠뜨리면 **컴파일이 안 된다** |
| 5 | 토큰까지 필요하면 `config.exchange` 를 더한다 — `code`·`present` 가 **필수**다. SP 가 인가 코드를 돌려주지 않으면 이 단계를 건너뛴다(세션 grant 로 끝난다) | §2-b |
| 6 | `npm run typecheck` → `./node_modules/.bin/vitest run src/data/features/auth src/data/features/gate` | 형상·회귀 |
| 7 | 필요하면 gate row에 공용 `ProviderCatalogPresentationInput`을 넣는다 | `connections.ts`의 `gateRows(members, catalog)` — 입력이 없으면 power/Auth fallback |
| 8 | `npm run dev` 로 로그인 왕복을 실기한다 | **§6** (dev 게이트 동작이 prod 와 다르다) |

### 선언 예제

```ts
// app/deployment/auth-definitions.ts
export const CORP_SSO_AUTH = {
  id: 'corp-sso',
  label: '사내 로그인',
  origin: 'https://portal.example.corp',      // ← 2단계. 경로·후행 슬래시 금지
  probe: { path: '/api/me' },                 // ← gate 는 필수. 로그인 직후와 부팅이 같이 쓴다
  methods: [
    {
      kind: 'browser-session',
      label: '통합 인증(WIA)',
      config: {
        sessionGroup: 'corp',
        loginUrl: 'https://adfs.example.corp/adfs/ls/?wa=wsignin1.0',
        doneUrlPrefix: 'https://portal.example.corp/home',
        allowedOrigins: ['https://adfs.example.corp', 'https://portal.example.corp']
      }
    }
  ]
} satisfies GateAuthDefinition

export const AUTH_DEFINITIONS: readonly AuthDefinition[] = [CORP_SSO_AUTH]
```

```ts
// app/deployment/gate-auth.ts — 4단계. **문자열이 아니라 객체 참조**다.
import { CORP_SSO_AUTH } from './auth-definitions'

export const GATE_AUTH_DEFINITIONS: readonly GateAuthDefinition[] = [CORP_SSO_AUTH]
```

```ts
// app/deployment/connections.ts — 선택적 gate 표시 입력
const CORP_GATE_PRESENTATION = {
  icon: 'power_settings_new',
  title: { ko: '사내 로그인', en: 'Corporate sign-in' },
  body: { ko: '앱 접근을 위한 인증입니다.', en: 'Authentication required to access the app.' }
} as const

export function createConnectionSources(deps: ConnectionDeploymentDeps) {
  return [...gateRows(deps.gateMembers, CORP_GATE_PRESENTATION), ...pluginRows(deps.plugins)]
}
```

> ⚠️ **`origin` 은 로그인 시작 주소(IdP)가 아니다.** `loginUrl` 은 절대 URL 이라 어디를 가리켜도
> 되지만, **`probe.path`·`exchange.path`·`whoami.path` 는 `AuthDefinition.origin` 기준 상대 경로로
> 해석된다.** 토큰 교환이 portal 에 있는데 `origin` 을 ADFS 로 두면 그 요청들이 엉뚱한 호스트로
> 나간다. probe 판정도 "체인이 `origin` 으로 복귀했는가" 이므로 `origin` 이 어긋나면 인증이
> 영영 성립하지 않는다.

### 필드별 의미 · 흔한 실수

| 필드 | 의미 | 흔한 실수 |
|---|---|---|
| `sessionGroup` | cookie jar 이름. **같은 값을 쓰는 Auth 들이 jar 를 공유**한다 | 서비스마다 다르게 주면 SSO 재사용이 안 된다 |
| `loginUrl` | 창이 처음 여는 주소 | — |
| `doneUrlPrefix` | 이 접두사에 도달하면 로그인 완료로 **간주**한다 | 이것만으로 성공을 선언하지 않는다 — 확정은 `AuthDefinition.probe` 다 |
| `probe.path`(선언 최상위) | 완료를 **실제 요청으로** 재확인하는 endpoint. **origin 상대** | 로그인 폼이 200 으로 뜨는 배포에서 오판을 막는 지점. gate membership 에 담으려면 필수(컴파일 강제) |
| `allowedOrigins` | 창이 오갈 수 있는 origin **전수**. 서브도메인 자동 허용 없음 | 하나 빠지면 로그인 중간에 차단된다 — 로그가 막힌 origin 을 지목한다 |
| `whoami` (0182) | `{ path, valuePath }` — 로그인한 계정을 읽어 **사이드바 하단에 표시**한다. 생략하면 조회 요청이 아예 나가지 않고 폴백 라벨(`developer`)이 뜬다 | **`path` 는 origin 기준 상대 경로다** — 위 세 URL 이 절대 URL 이라 여기도 절대 URL 로 적기 쉽다(아래 주의) |

**`whoami` 를 왜 probe 로 대신하지 않는가.** `probe.path` 가 흔히 `/api/me` 라 같은 응답에 계정이
들어 있지만, probe 는 **판정만** 본다(상태코드 + 최종 origin) — 리다이렉트 체인을 따라간 끝의
본문이라 신원 문서라는 보장이 없다. 그래서 같은 cookie jar 로 한 번 더 부른다(`whoami.path` 에
probe 와 **같은 endpoint** 를 적어도 된다 — 요청은 두 번 나가지만 "판정" 과 "신원" 의 의미가
선언에서 갈린다).

> ⚠️ **경로 표기는 `loginUrl`·`doneUrlPrefix` 만 절대 URL 이고 나머지(`probe.path`·`whoami.path`·
> `exchange.path`)는 전부 origin 상대다.** 앞의 둘은 창이 여는 주소라 IdP 를 가리켜야 하고,
> 나머지는 `BoundAuth.request` 가 그대로 쓰는데 그쪽은 절대 경로를 `absolute_path` 로 거부한다.

**신원 조회 실패는 로그인 실패가 아니다.** principal 은 표시용이라, 못 읽었다고 인증을 되돌리면
"이름을 못 읽어서 로그인이 안 되는" 상태가 된다. 실패하면 grant 는 그대로 커밋되고 화면만 폴백
라벨을 쓴다. 사유는 `providers.session.whoami.failed` 로그가 `valuePath` 와 함께 남긴다
(**값은 로그에 싣지 않는다** — 계정 식별자는 개인정보다).

**게이트가 여럿이면 전부 통과해야 앱이 열린다** — 로그인이 체인이라 멤버 하나만 풀려도 인증이
아니다. 게이트 화면은 선언 순서대로 순차 진행하고 "n/N" 진행 표시를 낸다.

### 2-b. 인가 코드로 토큰까지 받기 ("둘 다 필요")

쿠키 세션만으로는 부족하고 **토큰이 필요한 대상**이 있으면 `config.exchange` 를 더한다. 로그인
창이 `doneUrlPrefix` 에 도달했을 때의 **final URL 이 돌려준 인가 코드**를 같은 세션으로 토큰과
교환해 grant 를 승격한다.

**SP 가 코드를 돌려주지 않으면 `exchange` 를 선언하지 않는다** — 그러면 grant 가 세션에서 끝나고
쿠키가 곧 자격증명이다(§2 의 기본형). 쿠키만으로 토큰을 받는 경로는 없다.

```ts
config: {
  …,
  exchange: {
    path: '/api/token',         // provider.origin 기준 상대 경로 (2단계 주의 참고)
    // ── 필수 ①: 코드를 어디서 꺼내 무슨 이름으로 실을 것인가 ──
    code: {
      urlParam: 'ticket',       // final URL 에서 찾을 이름. 생략하면 'code'
      bodyField: 'authorization_code', // 본문에 실을 때의 이름. 생략하면 urlParam(또는 'code')
      extraFields: { grant_type: 'authorization_code', client_id: 'orcinus-orca' } // 함께 실을 고정값
    },
    // ── 필수 ②: 받은 토큰을 요청에 싣는 방법 ──
    present: { location: 'header', name: 'Authorization', scheme: 'bearer' },
    accessTokenPath: 'data.token', // 응답 JSON 에서 access token 을 꺼낼 점 경로
    refreshTokenPath: 'data.refresh', // 선택. **저장만** 한다 (아래 주의)
    expiresAtPath: 'data.exp',  // 선택. 초·밀리초·ISO 를 모두 흡수한다
    principalPath: 'data.mail'  // 선택(0182). 같은 응답에 계정이 실려 오면 여기서 꺼낸다
  }
}
```

**교환 요청은 항상 `POST` + `application/json` 이다** — 전송 형상을 고르는 선언은 없다. 위
예제가 실제로 내보내는 요청은 `POST /api/token` 에 본문
`{"grant_type":"authorization_code","client_id":"orcinus-orca","authorization_code":"<코드>"}` 하나다.
`code.extraFields` 에 코드와 **같은 이름**을 적어도 실제 인가 코드가 이긴다. 코드는 본문에만 실리므로
프록시·서버 액세스 로그에 인가 코드가 남지 않는다.

| 필드 | 의미 | 흔한 실수 |
|---|---|---|
| `code.urlParam` | **final URL** 에서 코드를 찾을 이름. 쿼리와 프래그먼트를 모두 본다 | 생략 시 기본은 `'code'` 다 — SP 가 다른 이름을 쓰면 반드시 적는다 |
| `code.bodyField` | 교환 요청 **본문**에서 코드를 부를 필드 이름 | 생략하면 `urlParam` 과 같다. 받는 이름과 보내는 이름이 다를 때만 적는다 |
| `code.extraFields` | 코드와 함께 본문에 실을 고정 필드 | **비밀을 적지 않는다** — 이 파일은 배포 소스이지 vault 가 아니다 |
| `present` | 받은 토큰을 이후 요청에 싣는 방법 | 빠지면 컴파일이 깨진다. `kind` 에서 추론하지 않는 것이 이 선언의 규칙이다(§1.5) |
| `refreshTokenPath` | refresh token 을 vault 에 봉인한다 | **갱신에 쓰이지 않는다** — 만료되면 재로그인이다. 안 쓸 값이면 선언하지 않는다 |

**로그는 값이 아니라 이름만 남긴다.** 코드를 못 찾으면 `providers.session.exchange.no-code` 가
찾던 `urlParam` 을, 토큰을 못 찾으면 `providers.session.exchange.no-token` 이 `accessTokenPath` 를 찍는다 —
인가 코드·토큰 자체는 로그 파일에 남지 않는다.

**`principalPath` 가 있으면 `whoami` 를 부르지 않는다** (추가 왕복 0). 교환 응답이 이미 신원을
말했는데 한 번 더 묻지 않는다. 둘 다 선언해 두면 교환이 신원을 안 주는 배포에서만 `whoami` 로
넘어간다.

> ⚠️ **표준 인가 서버를 상대한다면 `kind:'oauth'` 를 쓴다** (§3-b). 이 경로에는 PKCE 도 `state` 도
> 없다 — 창·allowlist·같은 파티션 안에서 완결되고 코드가 즉시 소비되는 사내 흐름을 위한 것이다.

### 2-c. 세션이 끊기면 무엇이 일어나는가

토큰을 받지 않는 세션 grant 는 **쿠키가 곧 자격증명**이라 서버가 세션을 끊어도 앱은 그것을
바로 알 수 없다 — SSO 는 미인증에 401 이 아니라 **IdP 로그인 폼을 200 으로** 준다. 그래서 세션
grant 의 요청은 두 가지로 만료를 판정한다:

1. 응답이 **401/403** 이다.
2. 리다이렉트 체인이 **`origin` 밖에서 끝났다** — 로그인 폼에 머물렀다는 뜻이다.

둘 중 하나면 grant 가 `expired` 로 강등되고 연결 탭에 재인증 지점이 뜬다. 부팅 복원은 그 상태를
보고 같은 방식으로 다시 로그인한다(SSO 쿠키가 살아 있으면 창이 곧바로 닫히는 무마찰 왕복이다).

> ⚠️ **`allowedOrigins` 에 API 종점 origin 을 넣지 않는다.** 그 목록은 **로그인 창이 오가는**
> origin 이다. 여기에 API 나 CDN 호스트를 넣으면 그 host 에서 정상적으로 끝난 응답까지 "로그인
> 폼에 머물렀다" 로 읽혀 살아 있는 연결이 만료된다.

---

## 3. 레시피 B — Harness 실행 구성 추가 (구 `kind:'llm'`)

사내 모델 게이트웨이의 URL·모델 식별자·실행 token 을 subprocess 환경변수로 주입한다.

**0188 에서 달라진 것**: 구 `llm: { adapter, provider, envKey }` 는 credential **한 값**만 표현했다.
이제 배포가 붙이는 것은 선택된 key 의 **`RuntimeConfigAugmenter`** 이고, 그 결과는 환경변수
**overlay 전체**와 선택적 `availableModels: string[]`이다. 모델 배열은 정확한 camelCase로 쓰며
subprocess env가 아니라 runtime catalog에 전달된다.

### 단계

| # | 하는 일 | 고치는 파일 / 확인 지점 |
|---|---|---|
| 1 | 사용자 편집 provider면 settings 디렉토리를 만들고, 인증 파생 Orcinus orca Harness면 runtime contribution을 선언한다 | 전자는 settings SSOT, 후자는 read-only catalog다 |
| 2 | 인증 대상을 선언한다 (`AuthDefinition` — `envKey` 는 적지 않는다) | `app/deployment/auth-definitions.ts` |
| 3 | 인증 방식을 고른다 — 입력 수집형(§3-a) · OAuth(§3-b) · 또는 **둘 다 `methods` 배열에** | 같은 파일 |
| 4 | 1단계 key 에 augmenter 를 붙인다. **config API 방식과 direct credential 방식은 서로 다른 factory 다**(§3-c) | `app/deployment/harness-runtime.ts` |
| 5 | 그 Auth 가 바뀌면 무효화할 key 를 `AUTH_INVALIDATED_HARNESS_KEYS` 에 적는다 | 같은 파일. 안 적으면 재인증 뒤에도 옛 token 이 warm cache 로 남는다 |
| 6 | **카탈로그 row 를 추가한다** — `{category:'harness', auth, harnessModelProviderKey}`. 필요하면 `catalog` presentation input도 함께 넣는다 | `app/deployment/connections.ts`의 `harnessRows()`. **안 하면 연결 탭에 행이 없어 인증 자체가 불가능하다** |
| 6-a | 모델 API 응답을 `availableModels`(필요하면 모델별 `modelDetails` 이름·variant)에 넣고 `{authId,key,harnessId,modelProviderId}` contribution을 선언한다. `harnessId`가 `opencode`면 `provider/model` 형식만 카드에 오른다. 로그인 프리 연결 결과로 채우는 경우는 [§4 연결 레시피](#로그인-프리-연결-레시피--호스트-opencode-모델) | Auth 확인·연결 1회당 1회 fetch·프로세스 cache. 새 세션/턴 fetch 금지; 설정 배포로 cache가 무효화되면 자동 항목도 미노출 |
| 7 | `npm run typecheck` → `./node_modules/.bin/vitest run src/data/features/harnesses src/agent/features/harnesses src/node/features/harnesses src/data/features/auth src/data/app/deployment src/agent/adapters/common/harness-config` | 형상·cache·fence·배선 회귀 |
| 8 | 실기: 연결 탭에서 인증 → 새 채팅 전송 → 게이트웨이 로그에 요청이 도달하는지 | 사람 실기 |

```ts
// app/deployment/connections.ts — Harness 행의 선택적 표시 입력 (createConnectionSources 본문)
return [
  ...gateRows(deps.gateMembers),
  ...harnessRows([{
    auth: deps.auth.bind(CORP_LLM_AUTH.id),
    harnessModelProviderKey: CLAUDE_CORP_KEY,
    catalog: {
      icon: 'memory',
      title: { ko: '사내 Claude', en: 'Corporate Claude' },
      body: { ko: '사내 모델 게이트웨이', en: 'Corporate model gateway' }
    }
  }]),
  ...pluginRows(deps.plugins)
]
```

**주입 규칙 4가지** (어기면 진단이 어려워진다):

- secret 은 **`options.env` 에만** 실린다. `settings.json` 은 여전히 verbatim 이고 Orcinus orca 가 그
  파일에 토큰을 쓰지 않는다(0028 결정 유지,
  [`arch/backend/security.md`](../arch/backend/security.md)).
- **미인증이면 실패시킨다** — 빈 문자열로 치환하지 않는다. 인증된 것처럼 보이는 요청이 나가면
  서버가 401 대신 이상한 오류를 준다.
- legacy 우선순위는 `spawn env injector > augmenter env > settings env > app env > process env` 다.
  **settings env 가 app env 를 이긴다** — `orcinus-orca.json` 의 app env 는 전역 폴백이고 ModelProvider
  settings 는 그 ModelProvider 전용 설정이다. 폴백이 전용을 이기면 게이트웨이를 바꿔도 URL·모델
  변수가 따라오지 않는다. injector 는 §3-d 다 — **그것이 여기 augmenter 값을 덮는다.** 활성
  adapter가 `AgentKind`별로 예약한 강제 patch는 이 legacy 순서보다 나중에 적용되므로, custom env로
  그 예약값을 되돌릴 수 없다. 문자열은 최종 설정, null은 process를 포함한 하위 키 제거다.
- `options.env` 를 만드는 턴에는 settings 의 **`env` 블록이 통째로** in-memory 사본에서 빠지고 그
  값이 `options.env` 로 hoist 된다 — 같은 키가 두 채널에 동시에 남지 않으므로 SDK 가 어느 채널을
  우선하든 결과가 하나다. 디스크 `settings.json` 은 그대로다.
- 필수 값이 하나라도 없거나 빈 문자열이면 **부분 env 를 cache 하지 말고 resolve 를 실패시킨다**.
  반쯤 채워진 환경으로 spawn 하면 증상이 원인에서 멀어진다.

### 3-a. API key · ID/비밀번호 · PAT — 코어 구현

배포가 채우는 것은 **라벨과 `present` 뿐**이다. 입력 폼·vault 봉인·재인증은 코어가 한다.

```ts
import { apiKeySpec, passwordSpec, patSpec } from '../../features/auth/specs/credential'

apiKeySpec({
  label: 'API 키',
  fieldLabel: 'API 키',
  present: { location: 'header', name: 'Authorization', scheme: 'bearer' }
})
```

| 팩토리 | 필드 | 언제 |
|---|---|---|
| `apiKeySpec({label, fieldLabel, present})` | 단일 값 | 서비스가 발급한 opaque 값(애플리케이션에 묶임) |
| `patSpec({label, fieldLabel, present})` | 단일 값 | 값의 모양은 같아도 **발급 주체·회수 절차·만료 정책이 다르다** — 표시·감사가 이 구분을 쓴다 |
| `passwordSpec({label, present})` | 아이디 + 비밀번호(고정) | 서버가 `base64(user:pass)` 를 받는 경우. 필드 라벨은 코어가 정한다 |

### 3-b. OAuth code→token

표준 OAuth 를 쓰는 대상이 있으면 `authorize(ctx)` 를 채운다. **PKCE 와 `state` 는 코어가
발급·보관·대조한다** — 배포는 코어가 준 값을 authorize URL 에 싣기만 한다.

`refresh(refreshToken)` 은 **선택이지만, 없으면 토큰이 만료될 때마다 로그인 창이 뜬다.** 채우면
부팅 복원이 창 없이 갱신한다(0194). 갱신을 쓰려면 `OAuthStart.exchange` 가 `refreshToken` 도 함께
돌려줘야 한다 — access token 만 돌려주면 갱신할 재료가 없다.

> ⚠️ **여기의 `exchange` 는 §2-b 의 `config.exchange` 와 다른 것이다.** 이쪽은 배포가 구현하는
> code→token 함수이고, 저쪽은 browser-session 의 선언이다. **자동 갱신은 이 방식(`kind:'oauth'`)
> 에서만 돈다** — browser-session 의 `refreshTokenPath` 는 값을 보관할 뿐이고, 만료되면 재로그인
> 창이 뜬다.

```ts
{
  kind: 'oauth',
  label: '사내 계정으로 로그인',
  present: { location: 'header', name: 'Authorization', scheme: 'bearer' },
  async authorize(ctx) {
    const pkce = ctx.pkce()
    const redirectUri = ctx.loopbackRedirectUri(9321)
    const url = new URL('https://llm.example.corp/oauth/authorize')
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('client_id', 'orcinus-orca-desktop')
    url.searchParams.set('redirect_uri', redirectUri)
    url.searchParams.set('state', ctx.state())
    url.searchParams.set('code_challenge', pkce.challenge)
    url.searchParams.set('code_challenge_method', pkce.method)
    return {
      url: url.toString(),
      redirect: { kind: 'loopback', port: 9321 },
      exchange: async (code, verifier) => {
        // 코어가 보관하던 verifier 를 넘겨준다 — 따로 저장하지 마라.
        const res = await fetch('https://llm.example.corp/oauth/token', { … })
        const body = await res.json()
        return {
          token: body.access_token,
          expiresAt: Date.now() + body.expires_in * 1000,
          // 이 값을 담아야 아래 `refresh` 가 쓸 재료가 생긴다.
          refreshToken: body.refresh_token
        }
      }
    }
  },
  // RFC 6749 §6. 만료 시 창 없이 먼저 시도된다 — 실패하면 코어가 재로그인으로 넘어간다.
  async refresh(refreshToken) {
    const res = await fetch('https://llm.example.corp/oauth/token', { … })
    const body = await res.json()
    // **새 refresh token 을 돌려주지 않아도 된다.** 회전하지 않는 서버면 access token 만 담는다 —
    // 앱이 보내던 refresh token 을 그대로 유지한다.
    return {
      token: body.access_token,
      expiresAt: Date.now() + body.expires_in * 1000,
      ...(body.refresh_token ? { refreshToken: body.refresh_token } : {})
    }
  }
}
```

**`refreshExpiresAt` 은 아는 경우에만 담는다.** 없으면 "만료 없음" 이 아니라 **"모른다"** 로 읽혀,
만료 시 일단 갱신을 시도하고 실패하면 재로그인으로 넘어간다. 값을 담으면 그 시각이 지난 뒤에는
왕복 없이 바로 재로그인한다.

**SP 명세에 `state` 가 없으면 `ctx.state()` 를 부르지 않는다.** 부르지 않으면 인가 요청에 state 가
실리지 않고, 코어는 콜백에서 state 를 **요구하지 않는다**(대신 진행 중인 인가 1건으로 대조한다 —
manual 분기와 같은 규칙). 반대로 한 번이라도 부르면 콜백이 **같은 값을 돌려줘야** 하고, 없거나
다르면 거부된다. 즉 `ctx.state()` 호출 자체가 "이 SP 는 state 를 echo 한다" 는 선언이다.

**redirect 3분기 — 무엇을 고를 것인가:**

| 분기 | 언제 | 주의 |
|---|---|---|
| `loopback` (권장) | IdP 가 `http://127.0.0.1:<port>/callback` 을 등록해 준다 | 사용자의 **기본 브라우저**가 흐름을 처리한다(주소창·인증서를 직접 본다). RFC 8252 |
| `window` | 루프백 redirect 를 등록해주지 않는 폐쇄망 IdP | 앱 내부 창. `isDone(url)` 이 참인 URL 에서 code 를 뽑는다 |
| `manual` | 리다이렉트를 아예 못 쓰는 환경 | 사용자가 브라우저에서 받은 code 를 붙여 넣는다(`oo:provider:continue`) |

**코어가 보장하는 것** — 배포가 다시 구현하지 마라:

- `code_challenge` = S256(`verifier`), `plain` 은 지원하지 않는다.
- `state` 를 **실었을 때** 불일치·누락 콜백은 **거부**하고 pending 을 소비한다(재사용 불가).
- pending 은 **파일에 보관**돼 앱이 재시작돼도 콜백 대조가 성립한다(TTL 10분).
- Auth 당 진행 중 인가는 1건이다.

### 3-c. augmenter 두 방식 — 한 factory 가 둘 다 받지 않는다

```text
config API 방식      BoundAuth.request → OAuth/session 으로 API 접근 → 응답의 실제 LLM token·URL·Model
direct credential    닫힌 readSecret() → 사용자가 입력한 API key/token 을 runtimeEnv 에 직접 배치
```

**이 경계는 타입이 강제한다.** OAuth access token(=API 접근 권한)과 응답의 실제 LLM token 은 다른
값이고, 한 factory 가 둘 다 손에 쥐면 그 경계가 흐려진다. 그래서 deps 가 둘로 갈라져 있다 —
`HarnessConfigApiDeps` 는 `auth` 만, `HarnessDirectCredentialDeps` 는 `secrets` 만 갖는다.
config API factory 에서 `deps.secrets` 를 부르면 **컴파일이 실패한다**.

direct credential 방식을 쓰려면 `DIRECT_CREDENTIAL_AUTH_IDS` 에 그 AuthId 를 **먼저 선언한다** —
Bootstrap 은 그 목록만큼만 닫힌 closure 를 만들고, 선언하지 않은 Auth 는 `deps.secrets` 에 키
자체가 없다. 고르는 함수(selector)를 넘기지 않는 이유가 이것이다.

두 방식이 **같은 Harness key 를 보강하면 부팅에서 throw** 한다 — 조용히 하나가 이기면 실행
중에는 어느 쪽이 적용됐는지 알 수 없다.

```ts
// app/deployment/harness-runtime.ts — config API 방식
export const CLAUDE_CORP_KEY = providerKeyOf('claude', 'corp')

export function createConfigApiAugmenters(deps: HarnessConfigApiDeps): RuntimeConfigAugmenters {
  const corpAuth = deps.auth.bind(CORP_LLM_AUTH.id)
  return {
    [CLAUDE_CORP_KEY]: {
      async resolve(_input, signal) {
        if (corpAuth.snapshot().status !== 'valid') {
          throw new Error('corp model provider authentication required')
        }
        const response = await corpAuth.request({ path: '/api/llm/config' }, signal)
        if (!response.ok) throw new Error(`llm config request failed: ${response.status}`)
        const config = parseCorpLlmConfig(response.body)   // 매핑은 이 배포 모듈이 소유한다
        return {
          runtimeEnv: {
            ANTHROPIC_AUTH_TOKEN: config.llmToken,
            ANTHROPIC_BASE_URL: config.url,
            ANTHROPIC_DEFAULT_OPUS_MODEL: config.models.opus,
            ANTHROPIC_DEFAULT_SONNET_MODEL: config.models.sonnet,
            ANTHROPIC_DEFAULT_HAIKU_MODEL: config.models.haiku,
            ANTHROPIC_DEFAULT_FABLE_MODEL: config.models.fable
          },
          validUntil: config.expiresAt
        }
      }
    }
  }
}
```

`validUntil`은 실행 token의 만료 시각이다. runtime catalog contribution으로 선언한 key는 Gate
로그인에서 채운 snapshot만 턴에 사용하므로, 턴 진입이 만료를 이유로 config API를 다시 호출하지
않는다. 인증·설정 변경이 cache를 무효화하면 해당 자동 모델은 두 UI에서 사라지고 다음 Gate 인증
성공의 1회 fetch로 다시 나타난다. contribution이 아닌 settings key는 기존처럼 `validUntil`을
검사해 필요할 때 resolve하며, 만료 token을 stale-while-revalidate로 실행하지 않는다.

direct credential 방식은 Bootstrap 이 넘긴 **AuthId 를 닫은 closure** 하나만 받는다:

```ts
export function createDirectCredentialAugmenter(readSecret: () => string | null) {
  return {
    async resolve() {
      const token = readSecret()
      if (token === null) throw new Error('model provider credential is not available')
      return { runtimeEnv: { ANTHROPIC_AUTH_TOKEN: token } }
    }
  }
}
```

**성능 계약** — augmenter 를 붙였다고 매 턴 원격을 부르지 않는다. `HarnessRuntimeConfigService` 가
key 별 현재 세대 하나를 cache 하고, 같은 key·generation·sourceRevision 의 동시 요청은 single-flight
로 합친다. 무효화는 **`credentialChanged:true` Auth change · 명시 refresh · settings 변경 · 응답
만료** 에서만 일어난다. 자세한 규칙은 [`arch/backend/auth.md`](../arch/backend/auth.md) §6.3.

### 3-d. spawn env 주입점 — 프록시·사설 CA 같은 환경 적응값

augmenter 는 **key 별 등록**이라 운영자가 `sources/settings/` 에 나중에 만든 ModelProvider 에는
붙지 않는다. 사내 프록시·사설 CA 는 그런 값이 아니다 — **어느 Harness 로 나가든 필요하다.** 그
자리가 `spawn-env.ts` 의 injector 하나이고, 값은 하네스에 전달되기 직전 **마지막에** 얹힌다.

| # | 하는 일 | 고치는 파일 / 확인 지점 |
|---|---|---|
| 1 | `SPAWN_ENV_INJECTOR` 에 함수를 채운다 | `app/deployment/spawn-env.ts` — 이 파일 하나뿐이다 |
| 2 | 전역값과 좁힌 값을 함수 안에서 가른다 | `target.resolved`·`target.harnessId`·`target.modelProviderId`·`target.key` |
| 3 | `npm run typecheck` → `./node_modules/.bin/vitest run src/agent/adapters/common/harness-config.test.ts src/data/app/deployment src/agent/adapters/common/harness-config.deployment.test.ts` | 순서·배선·형상 회귀 |
| 4 | 실기: 새 채팅 전송 → 사내 프록시 로그에 subprocess 요청이 도달하는지 | 사람 실기 |

```ts
import type { SpawnEnvInjector } from '../../adapters/harness-config'

export const SPAWN_ENV_INJECTOR: SpawnEnvInjector | undefined = ({ target, hostEnv }) => {
  // 프록시·사설 CA 는 모든 key 에 건다.
  const env: Record<string, string> = {
    HTTPS_PROXY: 'http://proxy.corp.example:8080',
    NO_PROXY: 'localhost,127.0.0.1,.corp.example',
    NODE_EXTRA_CA_CERTS: 'C:\\ProgramData\\corp\\ca-bundle.pem'
  }
  // 장비별로 운영자가 덮을 여지를 남긴다 — host 값이 있으면 그것을 쓴다.
  const override = hostEnv['CORP_PROXY_OVERRIDE']
  if (override) env.HTTPS_PROXY = override
  // 특정 게이트웨이에만 거는 값은 **함수 안에서** 좁힌다. 등록 자체는 모든 key 에 걸린다.
  if (target.resolved && target.harnessId === 'claude' && target.modelProviderId === 'corp') {
    env.ANTHROPIC_BASE_URL = 'https://llm.corp.example'
  }
  return env
}
```

**주입 규칙 4가지** (어기면 진단이 어려워진다):

- **동적 credential 을 여기 넣지 마라.** injector 는 augmenter 를 덮으므로, config API 가 방금
  받아온 token·URL 을 하드코딩이 이긴다. 원격에서 오는 값은 §3-c 의 augmenter 가 소유한다.
- **값이 없으면 그 키를 빼고 빈 객체를 돌려준다 — 던지지 마라.** 던지면 그 턴이 실패한다.
  빈 객체는 미등록과 **같은 결과**이고, 그 턴은 `options.env` 자체를 만들지 않는다.
- **`target.resolved` 가 `false` 인 턴에도 불린다.** 이번 턴이 Harness+ModelProvider 를 못 골랐다는
  뜻이고, 그때도 프록시는 필요하다. 그 갈래에는 `key` 가 **없다** — 빈 문자열조차 넘기지 않는다.
- **동기·순수다.** `AbortSignal`·`Promise`·`AuthBinder`·`AuthSecretReader` 를 받지 않는다. 원격
  왕복이 필요하면 그것은 augmenter 의 일이다.

위 예제는 `app/src/data/app/deployment/deployment-wiring.test.ts` 가 실제 타입에 그대로 대입해
컴파일한다 — 여기서 예제를 고치면 그 테스트도 함께 고친다.

---

### 3-e. 게이트웨이 모델·컨텍스트 운영

모델 해석과 파일 입력의 정본은 [adapters — 컨텍스트 모델과 파일 입력](../arch/backend/adapters.md#컨텍스트-모델과-파일-입력)이다.

| 상황 | 운영자가 확인하는 것 |
|---|---|
| 이름을 바꾼 Claude 모델 | `gw-opus-4.7`처럼 계열·버전 토큰을 남긴다. 별칭을 쓰면 `ANTHROPIC_DEFAULT_OPUS_MODEL` 등 실제 모델 매핑도 확인한다. |
| 게이트웨이에서 1M 사용 | 자동으로 붙는 `[1m]`의 beta 헤더를 게이트웨이가 받는지 설치본에서 확인한다. 거절하면 `CLAUDE_CODE_DISABLE_1M_CONTEXT=1`로 자동 부착을 끈다. |
| 미확인 1M 모델 | 선택 이름에 `[1m]`을 명시하고 실제 서버 창과 CLI 사용량을 확인한다. |
| 창·요약 env 설정 | `CLAUDE_CODE_MAX_CONTEXT_TOKENS`·`CLAUDE_CODE_AUTO_COMPACT_WINDOW` 등은 CLI 설정으로 관리한다. Orcinus orca가 기본값을 주입하지 않으므로 기존 운영 설정을 확인한다. |
| 프록시 모델의 컨텍스트 창 | 미확인 모델은 `CLAUDE_CODE_MAX_CONTEXT_TOKENS`를 실제 창으로 설정하고 도넛 분모와 CLI 압축 기준이 같은 창을 쓰는지 확인한다. 미설정 시 기본 정책을 따른다 — [컨텍스트 분모](../arch/frontend/rendering.md#19-컨텍스트-사용량-도넛패널-구현-완료). |
| 프록시 컨텍스트 도넛이 갱신되지 않음 | 메인 assistant usage 또는 `message_delta.usage`의 입력·캐시 토큰을 요청 로그에서 확인한다. 둘 다 usage를 반환하지 않는 프록시는 도넛 미지원이다 — [사용량 수집](../arch/backend/provider-runtime.md#8-telemetryservice). |
| 큰 텍스트 첨부 | 작은 파일·큰 파일·이미지와 함께 첨부한 파일을 설치본에서 확인한다. 읽기·상한 안내는 CLI가 처리한다. |
| 도구 결과 이미지가 글자로 변환됨 | 게이트웨이의 `/v1/messages` 변환 경로와 요청 로그를 확인한다. Orcinus orca에서 우회하지 않는다 — [study 8.8](../etc/study/claude/08-컨텍스트-한도와-파일-정책.md#88-게이트웨이litellm-뒤에서-달라지는-것). |

## 4. 레시피 C — Plugin + 내장 도구 (구 `kind:'service'`)

자격증명 Plugin과 로그인 프리 Plugin을 같은 `createPluginBinding`으로 조립한다. 자격증명
Plugin은 인증이 `valid`일 때 도구를 노출하고 로그인 프리는 항상 노출한다. 상태·요청·등록의
계약은 [인증 구조 정본](../arch/backend/auth.md#7-plugin)을 따른다.

Confluence·Jira·Mail factory는 application 범위를 선언하므로 같은 binding을 Claude의 메모리 도구와 OpenCode의 MCP bridge가 함께 사용한다. 배포는 별도 OpenCode 도구 서버를 만들지 않는다. 직접 만드는 서버는 `descriptor.executionScope: 'application'`을 명시하고 handler의 application context에는 signal만 있다고 가정한다. sessionId·cwd가 필요한 도구는 기본 session 범위를 유지한다.

인증 뒤 OpenCode Composer의 `+`·`@` 목록에 실제 연결한 항목이 표시되는지 확인한다. 실패 항목은 설정과 인증을 고친 뒤 메뉴를 다시 열어 재시도한다. 변경은 새 준비와 다음 사용자/연속 턴에 적용하며 다른 세션의 진행 호출을 종료하지 않는다. 전달 경계는 [보안 정본](../arch/backend/security.md)을 따른다.

### 자격증명 Plugin 단계

| # | 하는 일 | 고치는 파일 / 확인 지점 |
|---|---|---|
| 1 | 인증 대상을 선언한다 | `app/deployment/auth-definitions.ts` |
| 2 | `origin` 에 **컨텍스트 경로를 넣지 않는다**(등록 검사에 걸린다). 컨텍스트 경로는 Plugin 옵션 `apiBasePath` 로 넘긴다 | 같은 파일 |
| 3 | 인증 방식을 선언한다(대개 `patSpec` 1종 — 길이 1이면 GUI 선택 단계가 생략된다) | 같은 파일 |
| 4 | **`probe` 를 선언한다** (§1.4-b). 없으면 값 입력만으로 "연결됨" 이 되고 회수된 PAT 를 못 걸러낸다 | 같은 파일 |
| 5 | `createPluginBindings()` 에서 tool server 를 **한 번** 만들고 binding 을 돌려준다 | `app/deployment/plugins.ts` |
| 6 | `npm run typecheck` → `./node_modules/.bin/vitest run src/data/features/plugins src/data/app/deployment src/agent/adapters/common/harness-config` | |
| 7 | 실기: 연결 탭에서 인증 → 상세 패널의 **식별자·노출 도구**가 선언과 같은지 → **새 채팅**에서 도구가 보이는지(등록은 다음 spawn 부터 반영된다). Composer에서 `@<provider id>`를 입력하면 해당 내장 Plugin이 Plugin 그룹에 나타나는지도 확인한다 | 사람 실기 |

```ts
// app/deployment/auth-definitions.ts
export const CONFLUENCE_AUTH = {
  id: 'confluence',
  label: 'Confluence',
  origin: 'https://wiki.example.corp',   // 컨텍스트 경로는 여기 넣지 않는다
  probe: { path: '/confluence/rest/api/user/current' },
  methods: [
    patSpec({
      label: '개인 액세스 토큰(PAT)',
      fieldLabel: '개인 액세스 토큰',
      present: { location: 'header', name: 'Authorization', scheme: 'bearer' }
    })
  ]
} satisfies AuthDefinition
```

```ts
// app/deployment/plugins.ts — 서버는 **부팅에서 1회** 만들고 sync 는 add/remove 만 한다.
export function createPluginBindings(deps: PluginDeploymentDeps): PluginBinding[] {
  const confluenceAuth = deps.auth.bindForPlugin(CONFLUENCE_AUTH.id)
  return [createPluginBinding({
    auth: confluenceAuth,
    server: confluenceTools(confluenceAuth, { apiBasePath: '/confluence' }),
    registry: deps.registry,
    logger: deps.logger
  })]
}
```

> ⚠️ **tool server 를 sync 마다 다시 만들지 마라.** `RuntimeToolRegistry` 의 동등성 검사는 handler
> identity 까지 본다 — 매번 새로 만들면 형상이 같아도 revision 이 올라 다음 턴이 런타임을
> 재spawn 한다. 조립 결과에 요청 시점 상태를 굽지도 마라(자격증명은 `request` 가 호출 시점에 붙인다).
>
> ⚠️ **AuthId 를 손으로 다시 적지 마라.** 구 레시피는 같은 문자열을 네 곳에 쓰게 했고, 하나라도
> 어긋나면 **도구는 모델에 보이는데 호출할 때마다 죽었다.** 컴파일러도 등록 검사도 잡지 못한다 —
> 그래서 `CONFLUENCE_AUTH.id` 를 재사용한다.
>
> ⚠️ **GUI 도구 목록은 Auth 가 invalid 여도 비지 않는다.** cached descriptor 에서 이름을 만들고
> `status` 로 비활성을 안내한다 — active registry 로 목록을 만들면 미인증에서 도구가 사라진다.

**Composer 참조와 인증 UI**: main이 Plugin source에만 싣는 cached `tools`가 있는 Plugin은
Claude에서는 `status`가 `valid`인 binding이 Composer `@` 후보가 되고, OpenCode에서는 실제 MCP 연결 관측을 사용한다. 후보의
토큰은 표시 label이 아니라 고정 `provider id`이며, root plain 입력에서는 경로 그룹을 Plugin 그룹
보다 먼저 표시한다. 입력 전체 삭제 뒤 같은 Composer에서 `@`를 다시 입력하면 token occurrence를
새로 시작해 팝업이 다시 열린다. 자격증명 상세 패널의 미인증 액션은 `인증`, 인증 이력이 있으면
`재인증` dropdown과 위험 색상의 `연결 해제`를 사용한다. 이 표면은 기존 provider IPC의
`login`·`reauth`·`revoke`를 그대로 호출하므로 폐쇄망 배포가 별도 채널을 추가할 필요는 없다.

### 로그인 프리 Plugin 레시피

앱이 인증을 수행·관리하지 않는 도구는 이 레시피를 사용한다. 구조·요청 정책은
[auth.md §7](../arch/backend/auth.md#7-plugin), 로컬 키와 exe 실행 규칙은
[security.md](../arch/backend/security.md#110-git-실행과-plugin-호스트-프로그램-경계)를 따른다.
아래는 배포자가 채우는 예제이며, 기본 배포의 `LOGIN_FREE_DEFINITIONS`와 Plugin binding은
빈 배열을 유지한다.

| 순서 | 하는 일 | 확인 지점 |
|---|---|---|
| 선언 | `LoginFreeDefinition`을 만들고 별도 `LOGIN_FREE_DEFINITIONS`에 담는다. `AUTH_DEFINITIONS`·`GATE_AUTH_DEFINITIONS`에는 넣지 않는다 | id를 자격증명 대상·다른 로그인 프리 대상과 겹치지 않는 케밥 소문자로 정한다 |
| 도구 | `LoginFreePluginAuth`를 받는 서버를 만든다. HTTP를 사용하면 bare origin을 선언하고 `request()`에 상대 path와 응답 상한을 넘긴다 | 앱이 로컬 키를 관리하게 만들거나 `withCredential`을 요구하지 않는다 |
| 조립 | `bindLoginFreePlugin(선언.id)`와 같은 `createPluginBinding`을 사용한다. 서버는 부팅에서 만들고 재사용한다 | `PluginDeploymentDeps`의 기존 auth·registry·logger만 사용하고 Bootstrap을 수정하지 않는다 |
| 검증 | `npm run typecheck`와 `./node_modules/.bin/vitest run src/data/features/auth src/data/app/deployment src/agent/adapters/common/harness-config.login-free.test.ts`를 실행한다 | 같은 예제를 컴파일하는 `app/src/data/app/deployment/login-free-deployment.test.ts`를 함께 갱신한다 |
| 실기 | 앱 인증 전후에 새 채팅에서 도구를 확인하고 연결 탭 목록·상세와 Composer `@public-api`를 확인한다 | `기본 제공`·`연결됨`, 인증 액션 부재, 항상 활성인 도구를 확인한다. origin 생략 배포도 만들어 주소 행이 없는지 본다 |

```ts
// app/deployment/auth-definitions.ts
import type { LoginFreeDefinition } from '../../contracts/auth'

export const PUBLIC_API_PLUGIN = {
  id: 'public-api',
  label: '공개 API',
  origin: 'https://api.example.corp'
} satisfies LoginFreeDefinition

export const LOGIN_FREE_DEFINITIONS: readonly LoginFreeDefinition[] = [PUBLIC_API_PLUGIN]
```

```ts
// features/plugins/public-api/tools.ts — 예제 구현. 실제 도구는 별도 배포에서 추가한다.
import type { RuntimeToolServer } from '../../../adapters/runtime-tools'
import { authToolServerId } from '../../../adapters/runtime-tool-policy'
import type { LoginFreePluginAuth } from '../../../contracts/auth'

export function publicApiTools(auth: LoginFreePluginAuth): RuntimeToolServer {
  return {
    descriptor: {
      id: authToolServerId(auth.authId),
      connectorId: auth.authId,
      tools: [{ name: 'public_api_health', description: 'API 상태 확인', annotations: { readOnlyHint: true } }]
    },
    implementations: [{
      name: 'public_api_health',
      inputSchema: {},
      async handler(_input, context) {
        const response = await auth.request({ path: '/health', maxBytes: 64 * 1024 }, context?.getSignal())
        return { content: [{ type: 'text', text: response.body }], isError: !response.ok }
      }
    }]
  }
}
```

```ts
// app/deployment/plugins.ts — 기존 createPluginBinding·PluginBinding·PluginDeploymentDeps를 사용한다.
import { publicApiTools } from '../../features/plugins/public-api/tools'
import { PUBLIC_API_PLUGIN } from './auth-definitions'

export function createPluginBindings(deps: PluginDeploymentDeps): PluginBinding[] {
  const auth = deps.auth.bindLoginFreePlugin(PUBLIC_API_PLUGIN.id)
  return [createPluginBinding({
    auth,
    server: publicApiTools(auth),
    registry: deps.registry,
    logger: deps.logger
  })]
}
```

exe만 사용하는 도구는 선언에서 `origin`을 생략하고 Plugin에서 직접 실행한다. 그 포트의
`request()`는 전송 전에 거부되므로 exe 전용 서버가 HTTP 호출에 의존하지 않는지 확인한다.
로컬 키가 필요한 API는 플러그인이 직접 읽은 헤더를 `request()`에 전달한다. 앱의 키 저장·
주입·검증·만료·vault·UI를 추가하지 않는다. 401/403·네트워크 실패가 도구 결과에 나타나더라도
로그인 프리 연결 상태와 도구 노출은 유지되는지 확인한다. 프로그램 실행의 절대 경로·셸 금지·
timeout·취소·출력 상한은 [보안 정본](../arch/backend/security.md#110-git-실행과-plugin-호스트-프로그램-경계)에 맞춘다.

### 로그인 프리 원격 사용량·config API 레시피

공개 API·로컬 키 API처럼 앱이 인증하지 않는 대상으로 원격 사용량(레시피 E)이나 사내 설정
API(§3-c config API 방식)를 붙일 때 쓴다. 두 factory 의 `deps.auth`(`AuthBinder`)가
`bindLoginFreePlugin` 을 갖고 있으므로 **Bootstrap 은 고치지 않는다**. 결정 근거는
[ADR-011](../decisions/011-login-free-deployment-binders.md).

| 순서 | 하는 일 | 확인 지점 |
|---|---|---|
| 선언 | `LoginFreeDefinition`에 bare `origin`을 넣고 `LOGIN_FREE_DEFINITIONS`에 담는다 | origin이 없으면 `request()`가 `origin_not_declared`로 전송 전에 거부된다 |
| 조립 | `createUsageFetcher`·`createConfigApiAugmenters` 안에서 `deps.auth.bindLoginFreePlugin(선언.id)`로 포트를 받는다 | `deps.auth.bind(로그인 프리 id)`는 요청이 `unknown_auth`로 거부된다 |
| 실패 | 401/403·네트워크 실패는 **상태를 바꾸지 않는다** — 재인증 회복 경로가 없다. 배포 매퍼가 `throw`로 낸다 | 카탈로그 행은 `연결됨`으로 남는다. 부분 snapshot·부분 env를 만들지 않는다 |
| 행 | 카탈로그에 띄우려면 `usageRows([{auth: deps.auth.bindLoginFreePlugin(id)}])`·`harnessRows([...])`를 더한다 | `기본 제공`·`연결됨`, 인증 액션 없음 |
| 검증 | `npm run typecheck`와 `./node_modules/.bin/vitest run src/data/app/deployment src/agent/adapters/common/harness-config.login-free.test.ts` | 같은 예제를 `app/src/data/app/deployment/login-free-deployment.test.ts`가 컴파일·실행한다 |

```ts
// app/deployment/auth-definitions.ts
export const USAGE_API = {
  id: 'usage-api',
  label: '사용량 API',
  origin: 'https://usage.example.corp'
} satisfies LoginFreeDefinition
export const CONFIG_API = {
  id: 'llm-config-api',
  label: 'LLM 설정 API',
  origin: 'https://llm-config.example.corp'
} satisfies LoginFreeDefinition
export const LOGIN_FREE_DEFINITIONS: readonly LoginFreeDefinition[] = [USAGE_API, CONFIG_API]
```

```ts
// app/deployment/usage-fetcher.ts
export function createUsageFetcher(deps: UsageDeploymentDeps): UsageFetcher {
  const usageApi = deps.auth.bindLoginFreePlugin(USAGE_API.id)
  return {
    supports: (providerKey) => providerKey === CORP_LLM_KEY,
    async fetchUsage(providerKey, signal) {
      const response = await usageApi.request({ path: '/api/usage', maxBytes: 64 * 1024 }, signal)
      // 401/403 은 상태를 바꾸지 않는다 — 재인증 경로가 없으므로 오류로 낸다.
      if (!response.ok) throw new Error(`usage request failed: ${response.status}`)
      return {
        providerKey,
        asOf: null,
        fetchedAt: Date.now(),
        limitUsd: null,
        usedUsd: null,
        remainingUsd: null,
        raw: response.body
      }
    }
  }
}
```

```ts
// app/deployment/harness-runtime.ts
export function createConfigApiAugmenters(deps: HarnessConfigApiDeps): RuntimeConfigAugmenters {
  const configApi = deps.auth.bindLoginFreePlugin(CONFIG_API.id)
  return {
    [CORP_LLM_KEY]: {
      async resolve(_input, signal) {
        const response = await configApi.request({ path: '/v1/config', maxBytes: 64 * 1024 }, signal)
        // 필수 값이 없거나 실패면 부분 env 를 만들지 않고 resolve 를 실패시킨다.
        if (!response.ok) throw new Error(`llm config request failed: ${response.status}`)
        return { runtimeEnv: { CORP_LLM_CONFIG: response.body } }
      }
    }
  }
}
```

- 로그인 프리 포트는 Auth change를 내지 않는다. `AUTH_INVALIDATED_HARNESS_KEYS`에 로그인 프리 id를
  적어도 요청 실패로는 invalidate되지 않는다 — config API 결과 갱신은 서비스 cache 정책을 따른다.
- 연결 선언(`connect`)이 있는 대상을 쓰더라도 `request()`는 연결 상태를 보지 않고 나간다.
- 로컬 키가 필요하면 배포 코드가 직접 읽은 헤더를 `request({headers})`로 넘긴다. 앱은 키를
  저장·주입하지 않는다.

### 로그인 프리 연결 레시피 — 호스트 OpenCode 모델

호스트 PC의 OpenCode 연결 설정을 그대로 가져와 엔진&모델에 읽기 전용 카드로 띄울 때 쓴다. 인증이
아니라 **호스트 확인**이므로 IdP/SP·vault·게이트를 쓰지 않는다. 상태 전이·결과 보관 규칙은
[auth.md §4.7](../arch/backend/auth.md#47-로그인-프리-호스트-연결), 실행 경계는
[security.md §1.10](../arch/backend/security.md#110-git-실행과-plugin-호스트-프로그램-경계)이 정본이다.

| 순서 | 하는 일 | 확인 지점 |
|---|---|---|
| 선언 | `LoginFreeDefinition`에 `connect.run({host, signal})`을 넣고 `LOGIN_FREE_DEFINITIONS`에 담는다 | `run`은 설치 확인 → 모델 목록 → 결과 반환. 실패는 `throw`(화면은 `연결 실패`만 보이고, 메시지는 로그 `auth.login-free.connect-failed` 에 남는다) |
| 카탈로그 | `RUNTIME_MODEL_CONTRIBUTIONS`에 `{authId: 선언.id, key, harnessId:'opencode', modelProviderId}`를 더한다 | key는 settings 디렉터리와 겹치지 않는 새 key |
| 보강 | `createConfigApiAugmenters`가 그 key에 `deps.auth.connectionValue(id)` → `listedModelsOf` → `runtimeModelsFromListing`을 돌려준다 | 결과가 없으면 throw — 부분 카드를 만들지 않는다 |
| 행 | `createConnectionSources`에 `harnessRows([{auth: deps.auth.bindLoginFreePlugin(id), harnessModelProviderKey: key, catalog}])`를 더한다 | 안 하면 연결 버튼이 보이지 않는다 |
| 검증 | `npm run typecheck`와 `./node_modules/.bin/vitest run src/data/app/deployment src/agent/app/opencode-connection-deployment.test.ts src/data/features/auth` | 같은 예제를 `app/src/agent/app/opencode-connection-deployment.test.ts`가 컴파일·실행한다 |
| 실기 | 플러그인 탭 `연결` → 초록 `연결됨` → 엔진&모델 카드 → 새 채팅 턴. 미설치·잘못된 provider → 빨강 `연결 실패`(사유는 로그). 재시작 → `확인 중…` → 결과 | 연결 해제 버튼은 없다. 결과는 디스크에 남지 않는다 |

```ts
// app/deployment/auth-definitions.ts
export const OPENCODE_LLM = {
  id: 'opencode-llm',
  label: '사내 OpenCode LLM',
  connect: {
    async run({ host, signal }) {
      if (!(await host.installed('opencode')).installed) throw new Error('OpenCode가 설치되어 있지 않습니다.')
      const models = await host.listModels('opencode', 'corp', { signal })
      if (models.length === 0) throw new Error('corp provider에 사용할 수 있는 모델이 없습니다.')
      return models
    }
  }
} satisfies LoginFreeDefinition
export const LOGIN_FREE_DEFINITIONS: readonly LoginFreeDefinition[] = [OPENCODE_LLM]
```

```ts
// app/deployment/harness-runtime.ts
import { listedModelsOf, runtimeModelsFromListing } from '../../features/harnesses/common/runtime-listing'
export const OPENCODE_CORP_KEY = 'opencode-corp'
export const RUNTIME_MODEL_CONTRIBUTIONS: readonly RuntimeModelContribution[] = [
  { authId: OPENCODE_LLM.id, key: OPENCODE_CORP_KEY, harnessId: 'opencode', modelProviderId: 'corp' }
]
export function createConfigApiAugmenters(deps: HarnessConfigApiDeps): RuntimeConfigAugmenters {
  return {
    [OPENCODE_CORP_KEY]: {
      async resolve() {
        const listing = listedModelsOf(deps.auth.connectionValue(OPENCODE_LLM.id))
        if (!listing?.length) throw new Error('사내 OpenCode LLM이 연결되지 않았습니다.')
        return { runtimeEnv: {}, ...runtimeModelsFromListing(listing) }
      }
    }
  }
}
```

```ts
// app/deployment/connections.ts — createConnectionSources 본문
return [
  ...gateRows(deps.gateMembers),
  ...harnessRows([{
    auth: deps.auth.bindLoginFreePlugin(OPENCODE_LLM.id),
    harnessModelProviderKey: OPENCODE_CORP_KEY,
    catalog: { icon: 'memory', title: { ko: '사내 OpenCode LLM', en: 'Corporate OpenCode LLM' } }
  }]),
  ...pluginRows(deps.plugins)
]
```

- `run`의 반환값은 JSON 직렬화 가능해야 하고 비밀을 담지 않는다. 이전 결과와 같으면 교체하지 않아
  실행 cache·세션이 재생성되지 않는다.
- 연결 로직은 부팅마다 다시 실행된다. 폐쇄망 환경값(프록시·`OPENCODE_DISABLE_MODELS_FETCH` 등)은
  `listModels`의 `env`로 넘긴다.
- 설치 판정은 OpenCode 서버 시작 조건과 같다 — 1.x가 아니거나 실행 파일이 없으면 모델 목록도 실패한다.

### POP3 Mail Plugin 레시피

메일 인증 선언과 도구가 같은 서버 옵션을 사용하도록 배포 파일에서 조립한다. Bootstrap과
`PluginDeploymentDeps`는 수정하지 않는다. DB 경로와 소켓은 플러그인이 infra를 통해 구성한다.

```ts
// app/deployment/auth-definitions.ts
import { createMailAuth } from '../../features/plugins/mail/auth'

export const MAIL_OPTIONS = { accountId: 'corp-mail', host: 'pop.example.corp', port: 995, tls: true }
export const MAIL_AUTH = createMailAuth('corp-mail', '사내 메일', MAIL_OPTIONS)
// AUTH_DEFINITIONS에 MAIL_AUTH를 포함한다. GATE_AUTH_DEFINITIONS에는 넣지 않는다.
```

```ts
// app/deployment/plugins.ts
import { mailTools } from '../../features/plugins/mail/tools'
import { MAIL_AUTH, MAIL_OPTIONS } from './auth-definitions'

export function createPluginBindings(deps: PluginDeploymentDeps): PluginBinding[] {
  const mailAuth = deps.auth.bindForPlugin(MAIL_AUTH.id)
  return [createPluginBinding({
    auth: mailAuth,
    server: mailTools(mailAuth, MAIL_OPTIONS),
    registry: deps.registry,
    logger: deps.logger
  })]
}
```

연결 버튼은 선언된 POP3 probe로 USER/PASS를 검증한 후 저장한다. 기본 TLS에서 사설 CA가
필요하면 `MAIL_OPTIONS.tlsOptions.ca`에 신뢰할 인증서를 지정한다. 인증서 검증을 끄거나 검증
함수를 바꾸는 옵션은 허용하지 않는다. `tls: false`는 명시적인 평문 배포만을 위한 설정이다.
계정 id는 안전한 단일 디렉터리 이름으로 정하고 유지한다.

현재 실행 지원은 POP3 ID/비밀번호다. `MailConnection`과 `MailCredential`은 IMAP·앱 비밀번호·
XOAUTH2 확장 형상을 정의하며 해당 방식의 실행·로그인 UI는 제공하지 않는다. 새 방식의 probe와
연결 구현은 플러그인에서 제공한다. 기본 OSS 배포는 계속 빈 배열을 반환한다.

`mail_sync`는 기본 `incremental` 모드에서 freshness 확인 뒤 새 UIDL만 받는다. `mode: 'full'`은
freshness를 건너뛰고 보존 기간 안의 서버 메일을 다시 받아 덮어쓴다. 서버에 없는 캐시 메일은 삭제하지
않는다. 전체 재갱신은 사용자가 요청하거나 캐시 본문이 비정상일 때만 호출한다. 인증 거부만 Auth를
만료시키고 네 도구를 함께 회수한다. 연결·TLS·타임아웃·DB 장애는 캐시와 Auth를 유지한 채
`stale` 결과를 돌려준다. 첨부는 `mail_search`의 `attachmentId`를 사용해 `mail_getAttachment`를 건별로
호출하며, 내부 `mail.db` 경로는 출력하지 않는다.

본문은 `text/plain` 파트를 먼저 쓰고, 비었으면 HTML 파트를, 둘 다 없으면 첫 번째 `text/html` 첨부를
텍스트로 변환해 쓴다. 첨부를 본문으로 쓴 메일도 그 첨부는 목록에 남는다. HTML은 스타일·스크립트와 링크
주소를 버리고 보이는 텍스트만 남기며 앞부분만 변환한다(상한은 `html-body.ts`가 갖는다). 첨부 HTML은
`<meta charset>` → UTF-8 → EUC-KR 순으로 읽는다. `mail_search` 결과의 `bodySource`(`plain`·`html`·
`attachment`·`none`)가 본문 출처를 알리고, `none`은 저장된 본문이 없다는 뜻이다.

`mail_sync` 성공 결과의 `noBodyMails`는 본문 없이 저장한 메일 수, `skippedMails`는 MIME 해석에 실패해
저장하지 않은 메일 수다. 해석 실패는 그 메일만 건너뛰고 동기화를 계속한다. 새 메일은 다음 증분
동기화가 다시 받는다. full에서 기존 메일의 해석이 실패하면 기존 캐시가 남으므로 full로 재시도한다.
연결·TLS·타임아웃·DB 장애는 지금처럼 동기화 전체를 실패로 돌려준다. 이 규칙은 새로 수집하는 메일에만
적용되며 기존 캐시의 본문을 고치려면 `mail_sync({ mode: 'full' })`을 호출한다. 성공 결과의 `mode`는
실제 실행 모드, `newMails`는 새로 저장한 수, `updatedMails`는 기존 메일을 덮어쓴 수다.

`mail_search`는 로컬 DB만 읽는다. 검색 발췌 뒤 본문이 더 필요하면 승인 없이 `mail_get({ mailId })`을
호출한다. `offset`과 `maxChars`는 UTF-16 문자 단위이고 기본·최대 길이는 `mail/body-window.ts`가
정한다. 응답 `returnedChars`는 실제 길이, `totalChars`는 본문 전체 길이이며, `nextOffset`을 다음
호출의 `offset`으로 넘겨 `null`이 될 때까지 이어 읽는다. 이모지의 surrogate pair는 경계에서
자르지 않는다. 조회는 서버에 접속하지 않는다. 메타데이터와 첨부 manifest는 매 창에 포함한다.
full 뒤에도 `mailId`는 유지되지만 첨부를 다시 저장하므로 `attachmentId`는 바뀐다. 이전 첨부 id가
실패하면 다시 검색하거나 조회해 새 id를 사용한다.

새로 수집한 메일의 첨부 목록에서 본문 임베드 이미지는 제외된다. MIME의 `image/*` part 중
`related`, `inline`, HTML `cid:` 참조에 해당하는 이미지는 파일로 저장하거나 모델에 첨부로
노출하지 않는다. 파일명 유무로 분류하지 않으므로 일반 이미지 파일 첨부와 파일명 없는 일반
첨부는 유지한다. 기존 캐시는 다시 받거나 추측 삭제하지 않으며 기존 보존 기간을 따른다.
POP3는 메시지 전체를 받으므로 이 정책이 원문 다운로드량까지 줄이지는 않는다.

### Jira Data Center 내장 도구

Jira도 같은 lifecycle로 조립한다. `origin`은 scheme+host(+port)만 두고, Jira가 context path 아래에
배포됐다면 그 경로를 `apiBasePath`에 합친다. 기본값은 `/rest`다. 아래 코드는 폐쇄망 배포가 채우는
typed recipe이며 기본 OSS 배포의 Auth/Plugin 배열은 계속 비어 있다.

```ts
// app/deployment/auth-definitions.ts
import {
  JIRA_AUTH_FAILURE_STATUSES,
  JIRA_REQUEST_HEADERS,
  normalizeJiraApiBasePath
} from '../../features/plugins/jira/rest'

export const JIRA_API_BASE_PATH = normalizeJiraApiBasePath('/rest')

export const JIRA_AUTH = {
  id: 'jira-dc',
  label: 'Jira Data Center',
  origin: 'https://jira.example.corp', // /jira 같은 context path를 넣지 않는다
  probe: {
    path: `${JIRA_API_BASE_PATH}/api/2/myself`,
    headers: JIRA_REQUEST_HEADERS,
    authFailureStatuses: JIRA_AUTH_FAILURE_STATUSES
  },
  methods: [
    patSpec({
      label: '개인 액세스 토큰(PAT)',
      fieldLabel: '개인 액세스 토큰',
      present: { location: 'header', name: 'Authorization', scheme: 'bearer' }
    })
  ]
} satisfies AuthDefinition
```

```ts
// app/deployment/plugins.ts
const jiraAuth = deps.auth.bindForPlugin(JIRA_AUTH.id)
const server = jiraTools(
  jiraAuth,
  { apiBasePath: JIRA_API_BASE_PATH } // context path가 있으면 상수 입력을 '/jira/rest'로 바꾼다
)

return createPluginBinding({
  auth: jiraAuth,
  server,
  registry: deps.registry,
  catalog: JIRA_CATALOG_PRESENTATION_INPUT
})
```

- 도구 inventory 정본은 `features/plugins/jira/tools.ts`의 `JIRA_TOOL_NAMES`다. 변경 도구는 기존
  approval 정책을 따르고 조회 도구만 자동 실행된다.
- `jira_downloadAttachment`의 `save:true` 결과는 공통 Temp root의
  `jira/<auth>/<selector>/<batch>/`에 저장된다. Windows 기본 경로는
  `%LOCALAPPDATA%\Temp\orcinus-orca\jira\...`이며, 전 파일과 최종 tool output 검증이 끝나야 batch가
  한 번에 보인다. 실패한 호출은 부분 결과를 공개하지 않는다.
- upload 도구는 의도적으로 제공하지 않는다. 현재 `BoundAuth.request`의 문자열 body 계약에는
  multipart streaming과 input-root 정책이 없으므로, 이를 우회해 별도 전송 스택을 만들지 않는다.
- 도구와 Auth probe를 포함한 모든 Jira 요청은 `User-Agent: Orcinus-Orca-Jira/0.34.0`과
  `X-Atlassian-Token: no-check`를 보낸다. UA는 제품 통합과 이식 기준 버전을 식별하는 고정 product
  token이며, Chromium 기본 UA나 다른 요청의 UA를 전역 변경하지 않는다.
- Jira의 403은 권한 부족으로 보고 tool 결과를 `forbidden`으로 유지한다. Jira 요청만 인증 실패
  status를 `[401]`로 좁히므로 403으로 grant나 plugin registry가 만료되지 않는다. 복원 probe의
  403은 인증 성공으로 확인하지도 않아서 `verified:false`로 남는다. 다른 소비자가 값을 생략하면
  기존 기본값 `[401, 403]`이 유지된다.
- catalog attribution은 community package `@atlassian-dc-mcp/jira` 0.34.0(MIT)을 분석한 출처와
  [고정 GitHub revision](https://github.com/b1ff/atlassian-dc-mcp/tree/ab2b534bafefa4666feca463e79824dadb797ff3/packages/jira)을 표시한다. Atlassian 공식 제품이나 공식
  통합으로 오인하지 않는다. 제품 코드는 이 package를 dependency로 설치하거나 import하지 않고
  현재 Runtime Tool·BoundAuth 계약으로 이식한 구현만 사용한다.

### `BoundAuth.request` 가 강제하는 것 (어기면 요청 자체가 나가지 않는다)

- **절대 URL·프로토콜 상대 경로 금지** — `path` 는 origin 기준 상대 경로다.
- **예약 헤더 금지** — `authorization` · `cookie` · `proxy-authorization` 을 덮어쓸 수 없다.
- **미인증 차단** — grant 가 `valid` 가 아니면 전송하지 않는다.
- **redirect 는 홉마다 재검사** — allowlist 밖 `Location` 은 따라가지 않는다.
- **요청별 인증 실패 status → grant 를 `expired` 로 강등** — 미지정 기본값은 401/403이다. Jira처럼
  403이 권한 부족인 소비자는 요청 계약을 `[401]`로 좁힌다. 세션 grant 는
  **리다이렉트 체인이 `origin` 밖에서 끝난 경우**도 같다(미인증 SSO 는 로그인 폼을 200 으로
  준다 — §2-c).

---

## 5. 레시피 D — MCP 서버 추가 (재빌드 없음)

재빌드가 필요 없는 유일한 경로다. 앱 UI(카탈로그 MCP 탭)에서 런타임에 추가하고, 인증이 필요하면
`${BINDING:<providerId>}` 로 provider 토큰을 참조한다.

| # | 하는 일 |
|---|---|
| 1 | 토큰을 줄 Auth 를 먼저 준비한다(레시피 B 또는 C — `${BINDING:}` 은 **선언된 AuthId** 를 참조한다) |
| 2 | 그 Auth 를 연결 탭에서 인증한다 |
| 3 | `mcp.json` 에 서버를 추가하고 헤더/env 에 `${BINDING:<id>}` 를 쓴다 |
| 4 | 새 채팅에서 서버가 붙었는지 확인한다 |

```json
{ "mcpServers": { "wiki": { "url": "https://wiki.example.corp/mcp",
  "headers": { "Authorization": "Bearer ${BINDING:confluence}" } } } }
```

- 해당 Auth 가 **미인증이면 참조가 미해결로 남고 그 서버는 배포에서 통째로 빠진다**
  (fail-closed). 빈 문자열로 채우지 않는다.
- **세션 grant(쿠키)는 값이 아니므로 `null` 이다** — SSO 는 MCP 로 반출되지 않는다(0178 결정).
  MCP 에는 PAT·ID/비밀번호·토큰을 쓴다.
- 해석된 값은 `dist/<engine>/plugins/orcinus-orca/.mcp.json` 에 평문으로 렌더된다(문서화된 예외 1,
  [`arch/backend/security.md §1.4-b`](../arch/backend/security.md)) — claude CLI 가 그 파일을 읽어
  서버를 spawn 하기 때문이다.

> **PAT 인증 MCP 를 붙이는 길은 셋이고, 성격이 다르다.** ⓐ **내장 도구**(레시피 C) — `present`
> 선언이 적용되고 값이 디스크에 안 나가며 401 강등·재인증 UI 가 붙는다 ⓑ **이 레시피(`${BINDING:}`)**
> — Auth 와 PAT 를 공유하지만 `AuthSecretReader.read()` 가 raw 값만 주므로 헤더 형식은 손으로 적는다
> ⓒ **MCP 자체 인증**(카탈로그 모달에 값 입력) — 재빌드가 없지만 Auth 와 무관하다.
> 같은 PAT 를 도구와 MCP 가 함께 쓸 것이면 ⓐ 를 먼저 검토한다.

---

## 5-b. 레시피 E — SP API 를 주기적으로 부르기 (cron)

사내 SP 를 **앱이 알아서 주기적으로** 부르게 한다(사용량 조회·목록 동기화·헬스체크 등).

> **선언에 슬롯이 없다 (0183 r2 · 0188 유지).** 예전에는 사용량 전용 슬롯이 있었으나(정적 모듈
> 폴더 → 잠시 선언 필드) 둘 다 제거됐다. **SP API 는 어느 feature 에서든 `BoundAuth.request`
> 로 부를 수 있으므로 전용 슬롯이 필요 없다.** 주기 호출은 *선언*이 아니라 **코드**로 쓴다 —
> 아래 단계가 그 절차다. `auth-definitions.ts` 는 **무엇을 부를 수 있는가**(대상·origin·인증)만
> 말하고, **언제·무엇을 부르는가**는 소비 feature 와 컴포지션 루트가 갖는다.

### 단계

| # | 하는 일 | 고치는 파일 |
|---|---|---|
| 1 | 부를 대상 Auth 를 선언한다(레시피 B 또는 C) | `app/deployment/auth-definitions.ts` |
| 2 | 할 일을 함수로 쓴다 — 그 기능을 **쓰는 feature 안에** 둔다 | `features/<슬라이스>/…` |
| 3 | 그 함수가 SP 를 부를 통로를 **좁힌 포트로 받는다**(`BoundAuth` 하나 — AuthId 를 다시 적을 자리가 없다) | 같은 파일 |
| 4 | **컴포지션 루트가** 잡을 등록하고 concrete 를 주입한다 | `app/src/main/app/bootstrap.ts` |
| 5 | 주기를 정한다 — 코어 고정형(`schedule`) 또는 설정 노출형(`Settings.scheduler`) | `bootstrap.ts` / `src/node/shared/protocol.ts` |

### 예제 — 컴포지션 루트에서 등록한다

```ts
// app/src/main/app/bootstrap.ts — Scheduler 생성 직후(다른 잡 등록과 같은 자리)
const gateway = auth.bind('corp-gateway')   // AuthId — auth-definitions.ts 에 선언한 값
scheduler.register('corp-quota-sync', async () => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5_000) // 상한은 호출자가 건다
  try {
    const res = await gateway.request(
      { path: '/api/quota', method: 'GET', headers: { accept: 'application/json' } },
      controller.signal
    )
    if (!res.ok) return                     // 미인증·사내망 밖은 **정상 상태**다. 다음 틱을 기다린다
                                            // ↑ 삼키면 `schedule_runs` 에 success 가 남는다(아래 주의)
    // …res.body 를 해석해 쓰는 쪽에 넘긴다
  } finally {
    clearTimeout(timer)
  }
})
scheduler.schedule('corp-quota-sync', { enabled: true, cron: '*/5 * * * *' })
```

### cron 을 어디에 적나 — 두 층

| 층 | 어디에 적나 | 언제 쓰나 | 선례 |
|---|---|---|---|
| **코어 고정형** | `bootstrap.ts` 의 `scheduler.schedule(key, { cron })` | 배포가 바꿀 일이 없는 주기 | 위 예제 · `update-check`(intervalMs 6시간 고정, 0336) |
| **설정 노출형** | `src/node/shared/protocol.ts` 의 `SchedulerSettingsSchema` 에 그룹을 더하고, `Scheduler.applySettings()` 에 한 줄 | 사용자가 켜고 끄거나 주기를 바꿔야 할 때 | `usageRecompute`(cron) |

설정 노출형은 `settings:set` 이 들어올 때마다 `applySettings` 가 다시 돌아 **즉시 반영**된다
(`app/handlers/settings.ts`). 스펙이 그대로면 재생성하지 않으므로 interval 잡의 카운트다운이
설정 쓰기마다 0으로 돌아가지 않는다.

### 필드별 의미 · 흔한 실수

| 항목 | 의미 | 흔한 실수 |
|---|---|---|
| `register(key, action)` | 잡 이름 ↔ 할 일. **`schedule` 보다 먼저** 불러야 한다 | 미등록 key 로 `schedule` 하면 **throw** 한다(`Scheduler job is not registered`) |
| `schedule(key, spec)` | `spec` = `{ cron: '분 시 일 월 요일' }` 또는 `{ intervalMs }` (+ `enabled?`) | 둘을 같이 주지 않는다. cron 은 **벽시계 정렬**, interval 은 **`schedule()` 호출 시각 anchor**("앱 시작 후 N시간") |
| cron 표현식 | 표준 5필드 | 잘못된 식은 **등록 시점에 던진다**(`assertValidCron`) — 조용히 안 뜨는 잡을 만들지 않으려는 결정이다. `enabled:false` 라도 검증은 먼저 돈다 |
| `path` | **origin 기준 상대 경로** | 절대 URL 은 정책이 `absolute_path` 로 거부한다. 컨텍스트 경로(`/confluence`)는 호출자가 prefix |
| 인증 실패 | grant 가 `valid` 가 아니면 요청이 **차단**된다 | 오류로 올리지 마라 — 부팅 직후·사내망 밖·로그아웃 후의 **정상 상태**다. 401/403(세션 grant 는 origin 미복귀도, §2-c)은 자동 `expired` 강등 → 카탈로그에 재인증 지점이 뜬다 |
| `signal` | 타임아웃·취소는 **호출자 몫** | 엔진이 대신 걸어주지 않는다. `AbortController` 를 만들어 넘긴다 |

- **주기는 선언에 두지 않는다.** 배포마다 주기가 갈리면 원격 부하를 예측할 수 없다.
- **앱이 떠 있을 때만 발화한다** — croner 는 in-app 스케줄러다(0091). 종료 시
  `Scheduler.stopAll()` 이 `closeDb` 보다 먼저 돈다.
- 겹치면 뒤 발화는 **`skipped`** 로 기록되고, 성공/실패는 `schedule_runs` 테이블에 남는다
  (`DbRunRecorder`).
- **삼킨 실패는 `success` 로 남는다.** action 이 던지지 않으면 `Scheduler.invoke` 가
  `schedule_runs` 에 `success` 를 적는다 — 위 예제처럼 `return` 으로 넘어가면 **상시 실패를
  나중에 확인할 경로가 없다**. 원장에 남기려면 ⓐ 대상별로 격리해 나머지를 계속 돌리고
  ⓑ **틱 끝에서 한 번 던진다**. 코어의 `usage-fetch`(`features/usage/jobs.ts`)가 그 형태다.

### 다른 feature 슬라이스에서 부를 때

`features/*` 는 `features/auth` 를 **직접 import 할 수 없다**(수직 슬라이스 교차 금지).
그래서 소비 측은 **필요한 메서드만 담은 구조적 포트**를 선언하고, 컴포지션 루트가 concrete 를
주입한다(`app/src/AGENTS.md` §해소책 1+3).

```ts
// features/<슬라이스>/quota.ts — AuthId 를 클로저로 굳혀 인증 표면 전체가 딸려오지 않게
export interface QuotaPort {
  fetch(signal?: AbortSignal): Promise<{ ok: boolean; body: string }>
}

// app/bootstrap.ts
const gateway = auth.bind('corp-gateway')
const quota: QuotaPort = {
  fetch: (signal) => gateway.request({ path: '/api/quota' }, signal)
}
```

renderer 에서 SP 를 부르려면 **전용 도메인 IPC 채널**을 만든다 — 범용 프록시 채널은 없고,
없는 것이 맞다(`app/handlers/*` 참조).

### 살아 있는 선례 — 사용량 fetcher (0186)

코어에 **주입 지점만 있고 구현은 배포가 채우는** 형태의 실제 사례다. 세 파일만 보면 된다:

| 파일 | 무엇 |
|---|---|
| `features/usage/fetcher.ts` | `UsageFetcher` 포트 + `UsageSnapshot` — **타입뿐**. 응답 JSON→스냅샷 매핑은 코어에 두지 않는다(배포가 소유) |
| `features/usage/jobs.ts` | `registerUsageJobs()` — 잡 등록. **fetcher 가 없으면 원격 잡을 등록조차 하지 않는다** |
| `app/deployment/usage-fetcher.ts` | `createUsageFetcher(deps)` — 기본값 `undefined`. 배포가 이 자리를 채운다 (0188 이전에는 `bootstrap.ts` 의 상수였다) |

아래는 서버가 포트와 같은 내역 필드 형식을 제공하는 **가상 배포 예제**다. 실제 배포에서는
서버 응답을 검증하고 필드명·단위·날짜 달력을 이 형식으로 매핑한다. 내역 정규화의 정본은
`features/usage/breakdown.ts`, 저장·합성 계약은 [IPC 계약 §2.12](../IPC_CONTRACT.md#212-cost-phase-3)다.
기존 `UsageDeploymentDeps` 선언은 유지하고 레시피 B의 배포 키 `CLAUDE_CORP_KEY`를 함께 사용한다.
로그인 프리 대상(공개·로컬 키 API)의 사용량은 `bind` 대신 `bindLoginFreePlugin`으로 받는다 —
[로그인 프리 원격 사용량·config API 레시피](#로그인-프리-원격-사용량config-api-레시피).

```ts
// app/deployment/usage-fetcher.ts — 배포가 이 자리를 채운다
import { z } from 'zod'
import type { UsageFetcher, UsageSnapshot } from '../../features/usage/fetcher'
import { CLAUDE_CORP_KEY } from './harness-runtime'

const remoteMetricsSchema = z.object({
  inputTokens: z.number().nullish(),
  outputTokens: z.number().nullish(),
  cacheCreationInputTokens: z.number().nullish(),
  cacheReadInputTokens: z.number().nullish(),
  costUsd: z.number().nullish()
})
const remoteModelsSchema = z.array(remoteMetricsSchema.extend({ model: z.string() }))
const usageReportSchema = z.object({
  asOf: z.number().nullish(),
  limitUsd: z.number().nullish(),
  usedUsd: z.number().nullish(),
  remainingUsd: z.number().nullish(),
  daily: z.array(z.object({
    day: z.string(),
    total: remoteMetricsSchema.nullish(),
    models: remoteModelsSchema.nullish()
  })).nullish(),
  monthly: z.array(z.object({
    month: z.string(),
    total: remoteMetricsSchema.nullish(),
    models: remoteModelsSchema.nullish()
  })).nullish()
})

function toSnapshot(providerKey: string, body: unknown): UsageSnapshot {
  const report = usageReportSchema.parse(typeof body === 'string' ? JSON.parse(body) : body)
  return {
    providerKey,
    asOf: report.asOf ?? null,
    fetchedAt: Date.now(),
    limitUsd: report.limitUsd ?? null,
    usedUsd: report.usedUsd ?? null,
    remainingUsd: report.remainingUsd ?? null,
    daily: report.daily,
    monthly: report.monthly,
    raw: body
  }
}

export function createUsageFetcher(deps: UsageDeploymentDeps): UsageFetcher | undefined {
  const corpUsage = deps.auth.bind('corp-usage')     // AuthId 를 여기서 한 번 닫는다
  return {
    // 이 배포가 그 key 의 원격 사용량을 지원하는가. 조회·갱신 양쪽의 단일 게이트다.
    // **Auth 상태가 아니다** — 미인증이어도 true 로 두고 아래에서 오류를 전파한다.
    supports: (providerKey) => providerKey === CLAUDE_CORP_KEY,
    fetchUsage: async (providerKey, signal) => {
      const res = await corpUsage.request({ path: '/api/usage' }, signal)
      if (!res.ok) throw new Error(`usage request failed: ${res.status}`)   // 이번 틱 실패
      return toSnapshot(providerKey, res.body)   // 매핑은 배포 소유
    }
  }
}
```

인증받을 수 있으려면 이 Auth 도 **카탈로그에 행이 있어야 한다** — `app/deployment/connections.ts`
에 `{category:'usage', auth: deps.auth.bind('corp-usage')}` 를 더한다. 목록/상세에 표시 입력이 필요하면
`usageRows([{ auth: deps.auth.bind('corp-usage'), catalog: USAGE_PRESENTATION_INPUT }])` 를 사용한다.
이 입력은 `UsageFetcher`의 `supports`·`fetchUsage` 포트나 `UsageSnapshot`에 들어가지 않는다.

**두 멤버는 서로 다른 것을 표현한다 — 섞으면 조용히 틀린다.** `supports` 는 *능력*, 반환값은
*이번 호출의 결과*다. 계약의 정본은 `features/usage/fetcher.ts` 와 `features/usage/tracker.ts` 다:

| 이 배포가 주는 것 | 코어가 하는 일 |
|---|---|
| `supports === false` | 원격 미지원 — **과거에 받아둔 캐시 행이 있어도 무시**하고 로컬 집계 + 사용자 설정 한도로 접는다 |
| `supports === true` + 스냅샷 | 검증 후 캐시·기간 합계·모델 집합을 같은 DB 트랜잭션으로 저장하고, 커밋된 값으로 만든 provider 뷰만 push 한다 |
| `supports === true` + `null` 또는 throw | **이번 갱신 실패** — 주기 잡은 그 provider 만 건너뛰고 나머지를 계속 갱신하지만(격리), 실패가 하나라도 있으면 **틱 끝에서 잡 자체가 실패**해 `schedule_runs` 에 `error` 로 남는다. 설정 탭의 수동 동기화는 그대로 실패로 되돌려준다 |

내역 매퍼를 작성하고 아래 의미를 확인한다. 예제의 `daily`에는
`{ day: '2026-10-01', total: { costUsd: 12, inputTokens: 100 }, models: [{ model: 'm', costUsd: 12, inputTokens: 100 }] }`,
`monthly`에는 `{ month: '2026-10', total: { costUsd: 35 } }`를 실어 검증한다.

| 확인할 입력·동작 | 배포 구현자가 지킬 의미 |
|---|---|
| 미제공 | `daily`·`monthly` 생략/`null`/`[]`, `total`의 수치 전무, 모델의 수치 전무, 걸러낸 뒤 빈 모델 집합은 해당 쓰기 0이다. 기존 행을 삭제하거나 0으로 덮지 않는다. 제공한 행의 개별 수치 생략·`null`은 SQL NULL로 보존하고 명시적 `0`은 저장한다. |
| 누적·교체 | 다른 기간은 이력으로 남긴다. 같은 기간의 제공한 `total`은 통째 갱신한다. `models`를 실은 기간의 모델 집합은 통째 교체하여 빠진 모델을 지우고, 미제공이면 기존 집합을 유지한다. |
| 날짜 키 | `day`는 실재하는 `YYYY-MM-DD`, `month`는 `YYYY-MM`이다. 서버 날짜를 Orcinus orca OS 로컬 달력으로 변환한다. 코어는 타임존을 변환하지 않는다. |
| 검증·상한 | 키 오류·중복 기간/모델·빈 모델명·음수/비유한 수치·비정수 토큰·상한 초과는 갱신 전체 실패다. 상한값은 `features/usage/breakdown.ts`의 `USAGE_BREAKDOWN_LIMITS`를 따른다. 요청 창은 최근 2개월을 권장한다. |
| 실패 | 형식 오류는 쓰기 0·push 0, DB 쓰기 실패는 트랜잭션 전체 롤백이다. 마지막 반영 값은 유지한다. |
| 원격 칸 | 지원 provider의 저장된 원격 합계·모델 집합 칸은 원격 값만 사용한다. 표시할 때 미제공 수치는 0이고 SDK 수치로 채우거나 더하지 않는다. 칸 없는 날만 SDK 값을 쓴다. |
| 월 바 3단 | 이번 달 `monthly` 항목이 있거나 이번 달 `usedUsd`가 있으면 `monthly` 비용 → `usedUsd` → 0 순으로 원격 값만 쓴다. 아니면 이번 달 원격 날짜 칸과 칸 없는 날 SDK를 합하고, 원격 날짜 칸도 없으면 SDK 월 합을 쓴다. |
| 월 판정·주 바 | `usedUsd`의 이번 달 판정은 `asOf`, 없으면 받은 시각 `fetchedAt`으로 한다. 주 창은 월 시작과 주 시작 중 늦은 날부터 오늘까지이며, 원격 날짜 칸 비용(NULL→0)과 칸 없는 날 SDK를 합한다. `monthly`·`usedUsd`는 주 바에 쓰지 않는다. |
| 비용 동반 | 토큰만 주는 원격 칸의 비용은 0으로 표시된다. 비용 바도 제공하려면 `costUsd`를 함께 매핑한다. 오늘 이후 날짜·이번 달 이외 월은 provider 바에 쓰지 않는다. 월별 모델 내역은 저장만 한다. |
| 원장·전역 | SDK 턴 사용량은 계속 원장에 기록한다. 세션 비용·컨텍스트 도넛·전역 지출 한도는 로컬 원장을 사용한다. |

- **`null` 을 "정상" 의 뜻으로 쓰지 않는다.** 미인증·사내망 밖은 *상태로는* 정상이지만 **이번
  갱신은 실패한 것**이라, 지원 provider 가 `null` 을 주면 코어가 실패로 올린다. "이 배포는 원래
  이 provider 를 안 부른다" 는 뜻이라면 `null` 이 아니라 **`supports` 를 `false`** 로 답한다.
- **`baselineUsable`은 월 계산에 쓰이지 않는 호환 필드다.** 기존 배포의 필드와 캐시 봉투 저장은
  유지하지만 `true`·`false`·미지정에 따른 월 사용량 차이는 없다.
- **`providerKey` 와 `Provider.id` 는 다른 축이다.** 사용량은 `${adapter}-${provider}` 합성 키를
  쓰고 Auth 는 `AuthId` 를 쓴다. 두 좌표를 잇는 곳은 `app/deployment/harness-runtime.ts` 의
  augmenter 배선 하나뿐이다 — AuthId → key 조인 registry 를 새로 만들지 않는다.

---

## 6. 개발 중 확인하는 법 — DEV 게이트 · 우회 토글

**여기를 건너뛰면 "로그인 화면이 안 뜬다"·"우회 토글이 안 먹는다" 로 시간을 버린다.**
0181 의 마지막 두 수정(5단계-c·d)이 이 동작을 0180 이전으로 되돌려 놓았다.

### 6.1 dev 는 prod 와 다르게 판정한다

| 빌드 | gate membership 0개 | membership N개 |
|---|---|---|
| **prod** | **통과** — OSS/기본 배포가 로그인 화면에 갇히지 않게 하는 안전장치 | 전부 `valid`·`verified`·일일 재로그인 미요구여야 통과 |
| **DEV** (`npm run dev`) | **차단** — 로그인 화면을 항상 볼 수 있어야 한다 | 전부 `valid`·`verified`·일일 재로그인 미요구여야 통과 |

전체 진리표는 [`arch/backend/auth.md §5`](../arch/backend/auth.md#5-게이트) 가 정본이다(일일 재로그인은 §5.3). 절차상
알아야 할 것은 하나 — **`npm run dev` 는 선언이 비어 있어도 로그인 화면에서 시작한다.** 그 빌드의
**탈출구는 우회 토글 하나뿐**이다(로그인할 상대가 없으므로 화면이 그 사실을 안내한다).

주입 지점: `app/src/main/app/bootstrap.ts` 가 `alwaysRequired: import.meta.env.DEV` 를 넣는다.
판정 모듈(`features/gate/index.ts`)은 빌드 모드를 직접 읽지 않는다 — 순수하게 남겨
테스트가 빌드 모드에 묶이지 않게 하기 위함이다.

### 6.2 우회 토글

| 항목 | 값 |
|---|---|
| 위치 | 디버그 패널 → **"로그인" 그룹** (`renderer/src/features/providers/components/ProviderDebugSection.tsx`) |
| 마운트 | **게이트 화면(`GateFrame`)과 메인 셸(`OverlayLayer`) 양쪽** |
| 저장 | `Settings.authBypass` (main 이 SSOT, renderer 는 `store/bypassStore.ts` 미러) |
| 반영 | **즉시** — `settings:set` 핸들러가 이 키의 변경을 보면 provider 상태를 push 한다 |
| prod | 없음 — `import.meta.env.DEV` 가 false 로 접혀 디버그 패널도 분기도 사라진다 |

> **게이트 화면에도 떠야 하는 이유**: 메인 셸에만 두면 정작 게이트에 막혔을 때 스위치에 손이
> 닿지 않는다 — *우회가 필요한 상황이 곧 우회 스위치에 도달할 수 없는 상황*이 된다.
> 토글 옆의 상태 표시("게이트: 없음/통과/차단")로 *선언이 0개라 안 뜨는 것* 과 *로그인이 안 된 것*
> 을 구분한다.

### 6.3 로그인한 계정이 사이드바에 뜨는지 확인 (0182)

게이트를 통과하면 **사이드바 하단 사용자 버튼**에 계정이 뜬다. 확인 순서:

| # | 하는 일 | 기대 |
|---|---|---|
| 1 | 디버그 패널에서 우회 토글을 **끄고** 게이트 로그인 | 로그인 성공 |
| 2 | 사이드바 하단 버튼과 그 팝오버 헤더를 본다 | `whoami.valuePath` 가 가리킨 값(대개 email) |
| 3 | 우회 토글을 **켜고** 재기동 | 폴백 라벨 `developer` |

**principal 이 없는 것이 정상인 경우가 셋이다** — 게이트 선언 0개(DEV) · 우회 토글 ON ·
신원을 주지 않는 인증 방식(`api-key`·`pat`). 셋 다 폴백 라벨이 뜬다.

**게이트가 여럿이면** 선언 순서상 principal 을 가진 **첫 게이트**를 보여 준다
(`features/providers/lib/principal.ts` — 순수 함수라 규칙이 테스트로 고정돼 있다).

### 6.4 게이트 화면을 고칠 때 건드리는 파일

| 대상 | 파일 |
|---|---|
| 판정 규칙 (순수) | `app/src/data/features/gate/index.ts` |
| 판정 입력 주입 (`bypass`·`alwaysRequired`) | `app/src/main/app/bootstrap.ts` |
| **세션 group 부팅 등록** (0182) | `app/src/data/features/auth/session-policies.ts` |
| **신원 조회** (probe 뒤 whoami) | `app/src/data/features/auth/browser-session/runner.ts` |
| 상태 push 배선 | `app/src/data/app/handlers/settings.ts` |
| 게이트 셸 (타이틀바·디버그 패널 마운트) | `app/src/renderer/src/app/GateFrame.tsx` |
| 로그인 랜딩 (Orcinus orca 제목·이미지·입력 카드·버튼) | `app/src/renderer/src/features/providers/components/GateLogin.tsx` |
| 상태·액션 훅 | `app/src/renderer/src/features/providers/hooks/useProviderGate.ts` |
| **신원 선택 규칙 (순수)** | `app/src/renderer/src/features/providers/lib/principal.ts` |
| **사이드바 표시** | `app/src/renderer/src/app/SidebarUserButton.tsx` |
| 우회 토글 상태 | `app/src/renderer/src/features/providers/store/bypassStore.ts` |
| 방식 선택 규칙 (게이트 ↔ 카탈로그 공용) | `app/src/renderer/src/shared/config/providerAuth.ts` |

**필드가 없어도 로그인 버튼은 항상 있다** — ADFS/WIA 같은 브라우저 플로우는 입력 없이 `login()`
하나로 끝나므로 **필드 유무가 곧 플로우 종류**다. 랜딩을 고칠 때 이 불변식을 깨지 마라.

---

## 7. GUI 에서 보이는 모습

| 표면 | 어디 | 비고 |
|---|---|---|
| **로그인 게이트 화면** | 앱 진입 시 (`GateFrame`) | 창 컨트롤(닫기)은 항상 살아 있다 — 재시도 루프에 갇히지 않게 |
| **연결 탭** | 설정 카탈로그의 세 번째 탭 | 앱 로그인·모델·사내 서비스가 `kind` 별 그룹으로 한 화면에 |
| **방식 선택** | 연결 탭 · 게이트 화면 | `auth` 배열의 **선언 순서**가 선택지 순서. 길이 1이면 단계를 건너뛴다 |
| **재인증** | 연결 탭 | 기존 자격증명을 **유지한 채** 새 인증을 시도하고 **성공해야 교체**된다 |
| **해제** | 연결 탭 | grant + vault 값·metadata·index 를 함께 지운다 |
| **추가 버튼** | **없음** | provider 는 빌드타임 선언이라 UI 로 추가할 수 없다(§0) |
| **우회 토글** | 디버그 패널 "로그인" 그룹 (**DEV 전용**) | §6.2 |

---

## 8. 검증 · 배포 체크리스트

### 8.1 선언을 고친 뒤 (기계 게이트)

`app/` 에서 실행한다. **`npm test` 는 쓰지 않는다** — better-sqlite3 ABI 를 Node 로 뒤집어 이후
`npm run dev`/`build` 를 깨뜨린다([`app/AGENTS.md`](../../app/AGENTS.md) ABI 가이드).

| # | 명령 | 통과 기준 |
|---|---|---|
| 1 | `npm run typecheck` | exit 0 — 선언이 `AuthDefinition`(게이트면 `GateAuthDefinition`) 형상을 만족 |
| 2 | `npm run lint` | error 0 (boundaries 위반 0). ⚠️ **작업 트리를 고친다** — 이 스크립트는 `eslint --cache --fix` 라 자동 수정 가능한 위반을 조용히 파일에 쓴다. 실행 후 `git status` 로 자기 변경분과 도구 변경분을 가른다 |
| 3 | `./node_modules/.bin/vitest run src/data/features/auth src/data/features/gate src/data/features/harnesses src/agent/features/harnesses src/node/features/harnesses src/data/features/plugins src/data/app src/node/app` | green — 단 아래 예외 |

> **1번이 배포자가 가장 많이 걸리는 곳이다.** `probe` 없는 정의를 `GATE_AUTH_DEFINITIONS` 에 담으면
> 여기서 막힌다(§1.3·§2). 런타임까지 가지 않는다.
>
> **3번의 예외 — 환경 기인 실패를 자기 실수로 오인하지 마라.** `src/data/features/orchestration/fork.continuity.test.ts`
> 는 DB(better-sqlite3 네이티브 바인딩)와 electron 을 실제로 로드한다. egress 가 막혀 electron 바이너리·
> 네이티브 rebuild 가 안 된 환경에서는 이 **한 파일만** 빨갛고 나머지는 전부 통과한다
> (실측 2026-08-18: 41파일 중 40 통과 · 506 케이스 전부 통과, 실패 1건은 `Electron failed to install
> correctly`). 판정 서명과 대응은 [`app/AGENTS.md` §제약 환경 게이트 가이드](../../app/AGENTS.md).
> **그 밖의 빨간 파일은 당신의 선언 문제다.**

3번 명령이 도는 범위는 **디렉토리 전체**라 아래 목록을 따로 실행할 필요는 없다. 무엇이 왜
빨간지 읽을 때 쓰는 지도다 (`app/src/main/` 기준, renderer 만 별도 표기):

| 무엇을 고쳤나 | 함께 읽는 테스트 |
|---|---|
| 선언 자체 (`auth-definitions.ts`) | `features/auth/registry.test.ts`(중복 id·bare origin) · `data/app/deployment/deployment-wiring.test.ts`(부팅→소비까지 끝까지) |
| 게이트 (`gate-auth.ts`) | `features/gate/gate.test.ts`(진리표·fail-closed) · `app/handlers/providers.test.ts` |
| 로그인 방식·probe | `features/auth/login.test.ts` · `oauth.test.ts` · `policy.test.ts` · `runtime.test.ts` · `browser-session/runner.test.ts` |
| grant 저장·만료·vault 키 | `features/auth/store.test.ts` · `store-parse.test.ts` · `store-vault-keys.test.ts` |
| 인증된 요청 (`BoundAuth.request`) | `features/auth/authenticated-request.test.ts` · `session-policies.test.ts` |
| Harness 실행 구성 (`harness-runtime.ts`) | `features/harnesses/common/settings.test.ts` · `runtime-config.test.ts` · `runtime-boundary.test.ts` |
| Plugin (`plugins.ts`) | `app/deployment/plugins.test.ts` · `features/plugins/confluence/*.test.ts` |
| 게이트 화면·우회 토글 | renderer `features/providers/store/bypassStore.test.ts` · `features/providers/lib/principal.test.ts` |

> renderer 테스트는 3번 명령의 경로에 없다. 함께 보려면
> `./node_modules/.bin/vitest run src/renderer/src/features/providers` 를 따로 돈다.

### 8.2 배포 (사람 실기)

1. `app/deployment/auth-definitions.ts` 에 인증 대상을 채웠고 `id` 는 **한 번 정하고 유지**한다(§1.4).
2. 그 Auth 를 **무엇에 쓸지**를 옆 파일에 배선했다 — 게이트면 `gate-auth.ts`, Harness 실행 구성이면
   `harness-runtime.ts`, Plugin 도구면 `plugins.ts`, 원격 사용량이면 `usage-fetcher.ts`.
   **`auth-definitions.ts` 만 채우면 아무 일도 일어나지 않는다**(선언에 소비 슬롯이 없다, §1.2).
3. Harness·Usage 인증이라면 `connections.ts` 에 카탈로그 행을 끼웠는지 확인한다 — 행이 없으면
   로그인 자체가 불가능하다(§1.1).
4. `origin` 에 경로·후행 슬래시가 없는지 확인한다(있으면 그 선언이 거부된다).
5. `allowedOrigins` 에 로그인 왕복이 지나는 origin 을 **전부** 넣는다.
6. `npm run build:win` 으로 배포본을 만든다(릴리스 절차는 [`release-operations.md`](./release-operations.md)).
7. 실기: 로그인 화면 → 사내 로그인 → 메인 UI 진입 → 연결 탭에서 상태·재인증·해제 확인.
8. 로그(`~/.config/orcinus-orca/logs/`)에서 `providers.*` 이벤트로 거부·실패 사유를 확인한다.

---

## 9. 자주 막히는 곳

| 증상 | 원인 | 확인 지점 |
|---|---|---|
| dev 에서 로그인 화면이 **안 뜬다** | 우회 토글이 켜져 있다 | 디버그 패널 "로그인" 그룹 (§6.2) |
| 우회 토글을 켰는데 **화면이 그대로** | 상태 push 경로가 끊겼다 | `app/handlers/settings.ts` — `authBypass` 변경 시 provider 상태 broadcast |
| 우회 토글이 **보이지 않는다** | prod 빌드다 | prod 에는 디버그 패널 자체가 없다 (§6.2) |
| 선언했는데 provider 가 **목록에 없다** | 등록 거부(중복 `id` 또는 `origin` 형태) | 로그 `auth.declaration.rejected` 의 `reason` |
| 로그인 창이 **중간에 멈춘다** | `allowedOrigins` 누락 | 로그가 막힌 origin 을 지목한다 |
| `doneUrlPrefix` 에 닿았는데 **실패**로 끝난다 | probe 가 미인증을 봤다(로그인 폼이 200 으로 뜨는 배포) | 로그 `auth.probe.result` 의 `ok`·`returnedToOrigin` — `returnedToOrigin:false` 면 체인이 origin 으로 못 돌아왔다 |
| 토큰 교환이 **인가 코드를 못 찾는다** | `code.urlParam` 이 SP 가 쓰는 이름과 다르다(생략 시 기본은 `code`) | 로그 `providers.session.exchange.no-code` 가 찾던 `urlParam` 을 찍는다 (§2-b) |
| 토큰 교환이 **값을 못 찾는다** | `accessTokenPath` 오타 또는 응답 구조 상이 | 로그 `providers.session.exchange.no-token` 이 `accessTokenPath` 를 찍는다 |
| 토큰 교환이 **415/405** 로 거절된다 | SP 가 JSON 본문을 받지 않는다(폼 전용 token endpoint) | 교환은 `POST` + `application/json` 고정이다 (§2-b) — 선언으로 바꿀 수 없으니 코어 확장이 필요하다 |
| 토큰을 받았는데 API 가 **`grant_not_valid`** 로 죽는다 | `exchange.present` 가 SP 가 받는 형태와 다르다 | §1.5 — 같은 값이라도 Bearer·Basic·PRIVATE-TOKEN 으로 갈린다 |
| 세션 연결이 **자꾸 만료**된다 | `allowedOrigins` 에 API·CDN 종점이 들어 있다 | §2-c — 그 목록은 로그인 창이 오가는 origin 이다 |
| 토큰 교환이 **엉뚱한 호스트로** 나간다 | `origin` 을 IdP 로 잡았다 | §2 2단계 주의 |
| 사이드바 이름이 **`developer` 로 남는다** | ⓐ `whoami` 미선언 ⓑ `valuePath` 오타·응답 구조 상이 ⓒ 우회 토글 ON ⓓ 신원을 안 주는 방식(`api-key`·`pat`) | ⓑ는 로그 `providers.session.whoami.failed` 가 `valuePath` 를 찍는다. ⓒⓓ는 **정상**이다 (§6.3) |
| 사이드바에 **엉뚱한 계정**이 뜬다 | 게이트가 여럿이고 앞선 선언이 principal 을 갖고 있다 | 선언 순서 = 표시 우선순위 (§6.3) |
| **재시작하면** 세션 provider 호출이 죽는다 (`등록되지 않은 session group`) | 부팅 등록이 빠졌다 — 0182 이전 동작 | `bootstrap.createProviderPlatform` 의 `registerDeclaredSessions` (§1.6) |
| 도구가 **모델에 안 보인다** | grant 가 `valid` 가 아니거나 아직 재spawn 전이다 | 연결 탭 상태 → **새 채팅**에서 재확인 |
| MCP 서버가 **통째로 빠진다** | `${BINDING:}` 미해결(fail-closed) | 해당 provider 인증 상태 · 세션 grant 는 `null` 이다 |
| LLM 요청이 **인증 없이** 나간다 | `sources/settings/<adapter>/<provider>/settings.json` 의 env 키 오타 또는 `llm.{adapter,provider}` 조인 실패 | `sources/settings/<adapter>/<provider>/` 디렉토리 존재 여부 |
| 업데이트 후 **저장된 로그인이 사라졌다** | `AuthId` 를 바꿨다 | vault 네임스페이스가 `AuthId` 로 갈린다 (§1.4) |
| 주기 잡이 **영영 발화하지 않는다** | ⓐ cron 식 오타 ⓑ `enabled:false` ⓒ `register` 보다 `schedule` 을 먼저 불렀다 | ⓐⓒ는 **등록 시점에 throw** 한다(`assertValidCron` · `Scheduler job is not registered`) — 부팅 로그를 본다 (§5-b) |
| 주기 잡이 **겹쳐서 도는 것 같다** | 앞 발화가 아직 안 끝났다 | 겹친 발화는 실행되지 않고 `schedule_runs` 에 **`skipped`** 로 남는다 (§5-b) |
| 앱을 껐더니 **잡이 안 돈다** | croner 는 **in-app 스케줄러**다 | 설계상 그렇다 — OS 스케줄러가 아니다 (§5-b) |

---

## 10. 폐쇄망 빌드 · 자동 업데이트 피드

provider 선언과 별개로, **배포본 자체를 폐쇄망에서 만들고 갱신하는** 절차다.
(0130/0133 에 세운 내용 — 0181 문서 재작성 때 유실됐던 것을 복원했다.)

- **빌드는 회사가 수행한다**(선언이 컴파일 타임 코드이므로): 사내 npm 미러/오프라인 캐시로
  `npm ci` → `npm run build:win`(electron-builder, publish 없음).
- 외부 네트워크 의존은 그 외에 없다 — LLM 백엔드는 provider `settings.json` 의
  `ANTHROPIC_BASE_URL` 등으로 사내 게이트웨이를 가리킨다(TRD §6.8 레시피 표).

**자동 업데이트**: 피드가 설정되지 않으면 updater 는 이미 noop 으로 저하된다
(`feed-not-configured`, `app/src/main/app/updater.ts`) — 외부 GitHub Releases 피드는 폐쇄망에서
자연히 불능이다. 사내 피드는 `orcinus-orca.json` 의 `update` 로 **코드 수정 없이** 지정한다
(스키마·조립 정본: `infra/config/oo-file.ts` · `app/updater-feed.ts`).

| provider | `orcinus-orca.json` 예 | 언제 |
|---|---|---|
| `s3` (권장 — MinIO/S3-호환) | `{ "update": { "provider": "s3", "bucket": "orcinus-orca-updates", "endpoint": "http://minio.internal:9000", "path": "win" } }` | `endpoint` 를 주면 electron-updater 가 `${endpoint}/${bucket}[/${path}]` 를 base URL 로 삼는다(사내 MinIO). 생략하면 AWS S3(`region` 사용) |
| `generic` | `{ "update": { "provider": "generic", "url": "https://updates.internal/orcinus-orca/" } }` | 임의 HTTPS 정적 호스트 |
| `github` | `{ "update": { "provider": "github", "owner": "infra", "repo": "orcinus-orca", "host": "github.company.com" } }` | 사내 GitHub Enterprise. base URL 이 다르면 `host`(필요 시 `protocol`)로 지정 |
| 비활성 | `{ "update": { "enabled": false } }` | 업데이터 전체를 끈다 |

- 어느 쪽이든 `latest.yml` · installer(`*-setup.exe`) · `.blockmap` 셋을 올린다.
- ⚠️ electron-updater 런타임은 s3 버킷을 **익명 GET(공개 읽기) 정적 HTTP** 로 취급한다(AWS 서명을
  하지 않는다) — 버킷/prefix 를 사내에서 anonymous read 로 노출하거나 리버스 프록시로 서빙해야
  한다. **비밀·토큰은 저장하지 않는다.**
- 산출물 업로드는 회사 배포 절차의 몫이다(electron-builder `publish` 를 사내 타깃으로 바꾸거나,
  `--publish never` 빌드 후 수동 업로드). 릴리스 실행·롤백 절차는
  [`release-operations.md`](./release-operations.md).

---

## 11. 외부 포크 이관 — 폐기된 호환 별칭 전환

사내 포크가 과거 카탈로그 표시·우측 패널 타일 호환 별칭을 직접 import하고 있다면 업스트림 동기화 시 아래 정본 모듈과 식별자로 교체한다. 런타임 동작·정규화 규칙·아이콘 집합은 정본 모듈과 동일하다.

| 폐기 경로 | 폐기 심볼 | 정본 경로 | 정본 심볼 |
|---|---|---|---|
| `app/src/shared/plugin-catalog.ts` | `PluginCatalogIconName` · `PLUGIN_CATALOG_ICON_NAMES` · `DEFAULT_PLUGIN_CATALOG_ICON` | `app/src/shared/provider-catalog.ts` | `ProviderCatalogIconName` · `PROVIDER_CATALOG_ICON_NAMES` · `DEFAULT_PROVIDER_CATALOG_ICON` |
| `app/src/shared/plugin-catalog.ts` | `PluginCatalogAttribution` · `PluginCatalogPresentationInput` · `PluginCatalogPresentation` · `normalizePluginCatalogPresentation` | `app/src/shared/provider-catalog.ts` | `ProviderCatalogAttribution` · `ProviderCatalogPresentationInput` · `ProviderCatalogPresentation` · `normalizeProviderCatalogPresentation` |
| `app/src/renderer/src/features/skills/lib/pluginPresentation.ts` | `PluginCardPresentation` · `pluginPresentation` · `resolveLocalizedPluginText` | `app/src/renderer/src/features/skills/lib/providerPresentation.ts` | `ProviderCardPresentation` · `providerPresentation` · `resolveLocalizedProviderText` |
| `app/src/renderer/src/features/chat/components/rightpanel/tileRegistry.ts` | `tileById(id, backend)` · `allTileSpecs(backend)` | `app/src/renderer/src/features/chat/harnesses/registries/rightpanel.ts` | `harnessRightPanel(backend).configuration.tileById(id)` · `harnessRightPanel(backend).tiles` |

1. 포크의 `app/src/` 아래에서 `plugin-catalog`·`pluginPresentation`·`components/rightpanel/tileRegistry` import를 검색해 표의 정본 경로와 심볼로 치환한다(Claude 전용 `adapters/claude/plugin-catalog.ts`는 별개 모듈이므로 건드리지 않는다).
2. `cd app && npm run typecheck`를 실행해 누락된 별칭 참조가 없는지 확인한다.


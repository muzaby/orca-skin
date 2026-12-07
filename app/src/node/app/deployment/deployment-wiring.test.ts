// 비어 있지 않은 **가상 배포**로 배포 경계를 끝까지 태운다 (0188 r3 신설).
//
// ── 왜 이 파일이 필요한가 ────────────────────────────────────────────────────
// 기본 배포는 선언이 전부 비어 있다. 그래서 CI 가 green 이어도 **배포 경로는 한 번도 실행되지
// 않는다** — r2 가 그 상태로 두 결함을 통과시켰다:
//
//   ① 배포 factory 3종이 인자를 받지 않아, 가이드대로 구현하면 배포가 범용 `bootstrap.ts` 를
//      고쳐야 했다("배포가 고치는 파일은 `app/deployment/` 묶음뿐" 위반).
//   ② `ConnectionViewSource` 가 harness·usage 를 지원하는데 그 row 를 만들 자리가 없어,
//      Harness/Usage 인증을 선언한 배포는 **카탈로그에 행이 뜨지 않아 로그인이 불가능**했다.
//
// 여기서는 실제 배포가 쓸 형태 그대로 4종 Auth 를 세우고, Bootstrap 이 주입하는 것과 같은
// 능력만으로 Plugin·Harness·Usage·카탈로그가 끝까지 이어지는지 확인한다.
//
// `bootstrap.ts` 자체는 electron 을 물어 vitest 대상이 아니다. 그래서 **Bootstrap 이 넘기는
// 의존성 형태**(`AuthRuntime`·`RuntimeToolSink`·AuthId 를 닫은 secret closure)를 그대로 재현한다.

import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { normalizeUsageBreakdown } from '../../../data/features/usage/breakdown'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  AuthDefinition,
  AuthId,
  AuthRuntime,
  BoundAuth,
  GateAuthDefinition
} from '../../../data/contracts/auth'
import { createVault } from '../../../data/infra/vault'
import type { SecretStorePort } from '../../../data/infra/config/secret-store-port'
import { createAuthRuntime } from '../../../data/features/auth/runtime'
import { createMemoryGrantPersistence } from '../../../data/features/auth/store'
import { patSpec } from '../../../data/features/auth/specs/credential'
import { createGate, selectGateMembers } from '../../../data/features/gate'
import { RuntimeToolRegistry } from '../../../data/features/extensions/common/runtime-tool-registry'
import type { RuntimeToolServer } from '../../../data/adapters/common/runtime-tools'
import { authToolServerId } from '../../adapters/common/runtime-tool-policy'
import { createHarnessRuntimeConfigService } from '../../../data/features/harnesses/common/runtime-config'
import { prepareHarnessConfig, type SpawnEnvInjector } from '../../../agent/adapters/common/harness-config'
import { stripCommentsAndStrings } from '../../infra/source-scan'
import type { UsageFetcher, UsageSnapshot } from '../../../data/features/usage/fetcher'
import { connectionState } from '../../../data/app/connection-views'
import type { ConnectionViewSource } from '../../../data/app/connection-views'
import { createPluginBinding, type PluginBinding, type PluginDeploymentDeps } from '../../../data/app/deployment/plugins'
import { gateRows, pluginRows, type ConnectionDeploymentDeps } from '../../../data/app/deployment/connections'
import {
  mergeAugmenters as productionMergeAugmenters,
  type HarnessConfigApiDeps,
  type HarnessDirectCredentialDeps
} from '../../../data/app/deployment/harness-runtime'
import type { UsageDeploymentDeps } from '../../../data/app/deployment/usage-fetcher'
import type { RuntimeConfigAugmenters } from '../../../data/features/harnesses/common/runtime-config'
import { jiraTools } from '../../../data/features/plugins/jira/tools'
import { JIRA_CATALOG_PRESENTATION_INPUT } from '../../../data/features/plugins/jira/source'
import {
  JIRA_AUTH_FAILURE_STATUSES,
  JIRA_REQUEST_HEADERS,
  normalizeJiraApiBasePath
} from '../../../data/features/plugins/jira/rest'

const BEARER = { location: 'header', name: 'Authorization', scheme: 'bearer' } as const
const CLAUDE_CORP_KEY = 'claude-corp'

// ── 가상 배포 선언 (auth-definitions.ts 를 채운 모습) ─────────────────────────
const CORP_SSO_AUTH = {
  id: 'corp-sso',
  label: '사내 로그인',
  origin: 'https://portal.example.corp',
  probe: { path: '/api/me' },
  methods: [patSpec({ label: 'PAT', fieldLabel: 'PAT', present: BEARER })]
} satisfies GateAuthDefinition

const CORP_LLM_AUTH = {
  id: 'corp-llm',
  label: '사내 모델 게이트웨이',
  origin: 'https://llm.example.corp',
  probe: { path: '/api/me' },
  methods: [patSpec({ label: 'API 키', fieldLabel: 'API 키', present: BEARER })]
} satisfies AuthDefinition

const CONFLUENCE_AUTH = {
  id: 'confluence',
  label: 'Confluence',
  origin: 'https://wiki.example.corp',
  probe: { path: '/confluence/rest/api/user/current' },
  methods: [patSpec({ label: 'PAT', fieldLabel: 'PAT', present: BEARER })]
} satisfies AuthDefinition

// 가이드 §4-b Jira recipe. 실제 배포는 origin/context path만 자기 환경 값으로 바꾼다.
const JIRA_API_BASE_PATH = normalizeJiraApiBasePath('/rest')
const jiraAuthDefinition = (apiBasePath: string): AuthDefinition => ({
  id: 'jira-dc',
  label: 'Jira Data Center',
  origin: 'https://jira.example.corp',
  probe: {
    path: `${normalizeJiraApiBasePath(apiBasePath)}/api/2/myself`,
    headers: JIRA_REQUEST_HEADERS,
    authFailureStatuses: JIRA_AUTH_FAILURE_STATUSES
  },
  methods: [patSpec({ label: 'PAT', fieldLabel: 'PAT', present: BEARER })]
})
const JIRA_AUTH = jiraAuthDefinition(JIRA_API_BASE_PATH)

const CORP_USAGE_AUTH = {
  id: 'corp-usage',
  label: '사내 사용량',
  origin: 'https://usage.example.corp',
  probe: { path: '/api/me' },
  methods: [patSpec({ label: 'PAT', fieldLabel: 'PAT', present: BEARER })]
} satisfies AuthDefinition

const AUTH_DEFINITIONS: readonly AuthDefinition[] = [
  CORP_SSO_AUTH,
  CORP_LLM_AUTH,
  CONFLUENCE_AUTH,
  JIRA_AUTH,
  CORP_USAGE_AUTH
]
const GATE_AUTH_DEFINITIONS: readonly GateAuthDefinition[] = [CORP_SSO_AUTH]

function fakeSecretStore(): SecretStorePort {
  const map = new Map<string, string>()
  return {
    get: (key) => map.get(key),
    set: (key, value) => void map.set(key, value),
    delete: (key) => void map.delete(key)
  }
}

// Bootstrap 이 만드는 것과 같은 스택. 선언한 Auth를 모두 인증된 상태로 seed 한다.
function deployment(
  options: { jiraProbeStatus?: number; jiraApiBasePath?: string; usageBody?: unknown } = {}
): {
  auth: AuthRuntime
  secretFor: (authId: AuthId) => () => string | null
  registry: RuntimeToolRegistry
  requests: string[]
  requestHeaders: Headers[]
} {
  const requests: string[] = []
  const requestHeaders: Headers[] = []
  const vault = createVault(fakeSecretStore())
  const grants: Record<string, never> = {} as Record<string, never>
  const jiraAuth = jiraAuthDefinition(options.jiraApiBasePath ?? JIRA_API_BASE_PATH)
  const definitions = AUTH_DEFINITIONS.map((definition) =>
    definition.id === JIRA_AUTH.id ? jiraAuth : definition
  )
  for (const definition of definitions) {
    vault.set(`${definition.id}:pat`, `secret-${definition.id}`, {
      kind: 'pat',
      createdAt: 0
    })
    Object.assign(grants, {
      [definition.id]: {
        kind: 'secret',
        vaultKey: `${definition.id}:pat`,
        authKind: 'pat',
        createdAt: 0
      }
    })
  }
  const created = createAuthRuntime({
    definitions,
    persistence: createMemoryGrantPersistence(grants),
    vault,
    fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      requests.push(url)
      requestHeaders.push(new Headers(init?.headers))
      const status = url.endsWith(
        jiraAuth.probe && 'path' in jiraAuth.probe ? jiraAuth.probe.path : ''
      )
        ? (options.jiraProbeStatus ?? 200)
        : 200
      return new Response(
        JSON.stringify(
          url.includes('/api/usage') && options.usageBody !== undefined
            ? options.usageBody
            : { token: 'llm-token' }
        ),
        { status }
      )
    }) as unknown as typeof fetch
  })
  return {
    auth: created.runtime,
    secretFor: (authId) => () => created.secretReader.read(authId),
    registry: new RuntimeToolRegistry(),
    requests,
    requestHeaders
  }
}

function confluenceServer(authId: string): RuntimeToolServer {
  return {
    descriptor: {
      id: authToolServerId(authId),
      connectorId: authId,
      tools: [{ name: 'confluence_search', annotations: { readOnlyHint: true } }]
    },
    implementations: [{ name: 'confluence_search', inputSchema: {}, handler: async () => ({}) }]
  } as unknown as RuntimeToolServer
}

// 가이드 §4 의 `createPluginBindings` 예제를 주입 인자만으로 구현할 수 있는가.
//
// **인자 타입은 실제 `PluginDeploymentDeps` 로 못 박는다** (r4). 인라인 타입으로 두면 이 테스트가
// 검증하는 것이 "이 fixture 가 스스로 정한 인자로 조립된다" 로 좁아져, 정작 잠그려던 사실
// — **Bootstrap 이 주입하는 능력만으로 배포가 조립된다** — 을 놓친다. 배포 factory 의 능력이
// 줄면 여기서 컴파일이 깨져야 한다.
const createPluginBindings = (deps: PluginDeploymentDeps): PluginBinding[] => {
  const confluenceAuth = deps.auth.bindForPlugin(CONFLUENCE_AUTH.id)
  return [
    createPluginBinding({
      auth: confluenceAuth,
      server: confluenceServer(confluenceAuth.authId),
      registry: deps.registry
    })
  ]
}

const createJiraPluginBinding = (
  deps: PluginDeploymentDeps,
  apiBasePath = JIRA_API_BASE_PATH
): PluginBinding => {
  const jiraAuth = deps.auth.bindForPlugin(JIRA_AUTH.id)
  const server = jiraTools(
    {
      authId: jiraAuth.authId,
      label: JIRA_AUTH.label,
      origin: JIRA_AUTH.origin,
      request: (request, signal) => jiraAuth.request(request, signal)
    },
    { apiBasePath }
  )
  return createPluginBinding({
    auth: jiraAuth,
    server,
    registry: deps.registry,
    catalog: JIRA_CATALOG_PRESENTATION_INPUT
  })
}

describe('가상 배포 — Plugin 경계', () => {
  it('주입 인자만으로 조립되고 도구가 registry 에 등록된다', () => {
    const { auth, registry } = deployment()

    const plugins = createPluginBindings({ auth, registry })
    for (const plugin of plugins) plugin.sync()

    expect(registry.snapshot().servers.size).toBe(1)
    expect(plugins[0]?.toolNames()).toEqual(['mcp__confluence-tools__confluence_search'])
  })

  it('Jira PAT recipe는 probe, catalog, 14 tools와 BoundAuth request를 끝까지 잇는다', async () => {
    const { auth, registry, requests } = deployment()
    const binding = createJiraPluginBinding({ auth, registry })
    binding.sync()

    expect(JIRA_AUTH.probe).toMatchObject({ path: '/rest/api/2/myself' })
    expect(binding.catalog).toMatchObject({
      icon: 'electrical_services',
      attribution: { source: '@atlassian-dc-mcp/jira', version: '0.34.0' }
    })
    expect(binding.server.descriptor.tools).toHaveLength(14)
    expect(registry.snapshot().servers.get('jira-dc-tools')?.implementations[0]?.handler).toBe(
      binding.server.implementations[0]?.handler
    )

    const search = binding.server.implementations.find((tool) => tool.name === 'jira_searchIssues')!
    const result = await search.handler({ jql: 'project = QA' })
    expect(result.structuredContent).toMatchObject({ ok: true, tool: 'jira_searchIssues' })
    expect(requests.some((url) => url.includes('/rest/api/2/search'))).toBe(true)
  })

  it('Jira probe 403은 공통 headers로 전송하고 grant와 tool registry를 유지한다', async () => {
    const { auth, registry, requests, requestHeaders } = deployment({ jiraProbeStatus: 403 })
    const binding = createJiraPluginBinding({ auth, registry })
    binding.sync()
    const unsubscribe = auth.subscribe((change) => {
      if (change.kind === 'snapshot' && change.authId === JIRA_AUTH.id) binding.sync()
    })

    await auth.resume(JIRA_AUTH.id)
    unsubscribe()

    const probeIndex = requests.findIndex((url) => url.endsWith('/rest/api/2/myself'))
    expect(probeIndex).toBeGreaterThanOrEqual(0)
    expect(requestHeaders[probeIndex]?.get('User-Agent')).toBe('Orcinus-Orca-Jira/0.34.0')
    expect(requestHeaders[probeIndex]?.get('X-Atlassian-Token')).toBe('no-check')
    expect(auth.bind(JIRA_AUTH.id).snapshot()).toMatchObject({ status: 'valid', verified: false })
    expect(registry.snapshot().servers.has('jira-dc-tools')).toBe(true)
  })

  it('Jira probe 401은 grant를 만료시키고 tool registry에서 회수한다', async () => {
    const { auth, registry } = deployment({ jiraProbeStatus: 401 })
    const binding = createJiraPluginBinding({ auth, registry })
    binding.sync()
    const unsubscribe = auth.subscribe((change) => {
      if (change.kind === 'snapshot' && change.authId === JIRA_AUTH.id) binding.sync()
    })

    await auth.resume(JIRA_AUTH.id)
    unsubscribe()

    expect(auth.bind(JIRA_AUTH.id).snapshot()).toMatchObject({ status: 'expired', verified: false })
    expect(registry.snapshot().servers.has('jira-dc-tools')).toBe(false)
  })

  it('Jira context path는 같은 API base에서 probe와 tools request path를 파생한다', async () => {
    const apiBasePath = normalizeJiraApiBasePath('/company/jira/rest/')
    const { auth, registry, requests } = deployment({ jiraApiBasePath: apiBasePath })
    const binding = createJiraPluginBinding({ auth, registry }, apiBasePath)
    binding.sync()

    await auth.resume(JIRA_AUTH.id)
    const search = binding.server.implementations.find((tool) => tool.name === 'jira_searchIssues')!
    await search.handler({ jql: 'project = QA' })

    expect(requests).toContain('https://jira.example.corp/company/jira/rest/api/2/myself')
    expect(requests).toContain('https://jira.example.corp/company/jira/rest/api/2/search')
  })

  it('해제하면 도구가 회수되고 카탈로그 이름은 남는다', () => {
    const { auth, registry } = deployment()
    const plugins = createPluginBindings({ auth, registry })
    for (const plugin of plugins) plugin.sync()

    auth.revoke(CONFLUENCE_AUTH.id)
    for (const plugin of plugins) plugin.sync()

    expect(registry.snapshot().servers.size).toBe(0)
    expect(plugins[0]?.toolNames()).toHaveLength(1)
  })
})

// 가이드 §4 의 두 augmenter 방식. **인자 타입은 실제 `HarnessRuntimeDeploymentDeps`** 다 (r4) —
// config API 방식은 `auth` 만, direct credential 방식은 `secretFor` 만 쓴다는 경계까지 여기서
// 함께 잠근다.
const createConfigApiAugmenters = (deps: HarnessConfigApiDeps): RuntimeConfigAugmenters => {
  const corpAuth = deps.auth.bind(CORP_LLM_AUTH.id)
  return {
    [CLAUDE_CORP_KEY]: {
      async resolve(_input, signal) {
        const response = await corpAuth.request({ path: '/api/llm/config' }, signal)
        if (!response.ok) throw new Error(`llm config request failed: ${response.status}`)
        return {
          runtimeEnv: {
            ANTHROPIC_AUTH_TOKEN: 'llm-token',
            ANTHROPIC_BASE_URL: 'https://llm.example.corp',
            ANTHROPIC_DEFAULT_OPUS_MODEL: 'corp-opus'
          }
        }
      }
    }
  }
}

const createDirectCredentialAugmenters = (
  deps: HarnessDirectCredentialDeps
): RuntimeConfigAugmenters => {
  // Bootstrap 이 **선언된 id 에 대해서만** 만들어 준 닫힌 closure. 선언 안 한 Auth 는 키가 없다.
  const readSecret = deps.secrets[CORP_LLM_AUTH.id] ?? (() => null)
  return {
    [CLAUDE_CORP_KEY]: {
      async resolve() {
        const token = readSecret()
        if (token === null) throw new Error('credential unavailable')
        return { runtimeEnv: { ANTHROPIC_AUTH_TOKEN: token } }
      }
    }
  }
}

describe('가상 배포 — Harness 실행 구성', () => {
  it('config API augmenter 가 BoundAuth 만으로 전체 env overlay 를 만든다', async () => {
    const { auth, requests } = deployment()
    const service = createHarnessRuntimeConfigService({
      settings: { resolve: async () => undefined },
      // config API 방식은 `auth` 만 받는다 — `secretFor` 는 이 deps 타입에 없다(r5 D-048).
      augmenters: createConfigApiAugmenters({ auth })
    })

    const config = await service.resolve({
      key: CLAUDE_CORP_KEY,
      harnessId: 'claude',
      modelProviderId: 'corp'
    })
    const prepared = prepareHarnessConfig({ config, baseEnv: () => ({ PATH: '/usr/bin' }) })

    // credential 한 값이 아니라 URL·모델 변수까지 실린다 — 구 `envKey` 로는 표현 불가였다.
    expect(prepared.env).toMatchObject({
      ANTHROPIC_AUTH_TOKEN: 'llm-token',
      ANTHROPIC_BASE_URL: 'https://llm.example.corp',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'corp-opus'
    })
    expect(requests.some((url) => url.includes('/api/llm/config'))).toBe(true)
  })

  it('direct-credential augmenter 는 AuthId 가 닫힌 closure 만 받는다', async () => {
    const { secretFor } = deployment()
    // Bootstrap 이 넘기는 것과 같은 형태 — 전체 reader 가 아니다.
    const service = createHarnessRuntimeConfigService({
      settings: { resolve: async () => undefined },
      augmenters: createDirectCredentialAugmenters({
        secrets: { [CORP_LLM_AUTH.id]: secretFor(CORP_LLM_AUTH.id) }
      })
    })

    const config = await service.resolve({
      key: CLAUDE_CORP_KEY,
      harnessId: 'claude',
      modelProviderId: 'corp'
    })

    expect(config.runtimeEnv).toEqual({ ANTHROPIC_AUTH_TOKEN: 'secret-corp-llm' })
  })
})

// 가이드 §4 의 usage 예제. 인자 타입은 실제 `UsageDeploymentDeps` 다 (r4).
const createUsageFetcher = (deps: UsageDeploymentDeps): UsageFetcher => {
  const usageAuth = deps.auth.bind(CORP_USAGE_AUTH.id)
  return {
    supports: (key) => key === CLAUDE_CORP_KEY,
    async fetchUsage(key, signal) {
      const response = await usageAuth.request({ path: '/api/usage' }, signal)
      if (!response.ok) throw new Error(`usage request failed: ${response.status}`)
      return {
        providerKey: key,
        asOf: null,
        fetchedAt: 0,
        limitUsd: null,
        usedUsd: null,
        remainingUsd: null,
        raw: response.body
      }
    }
  }
}

describe('가상 배포 — Usage', () => {
  it('BoundAuth 만으로 fetcher 를 만들 수 있고 supports 가 게이트다', async () => {
    const { auth } = deployment()
    const fetcher = createUsageFetcher({ auth })

    expect(fetcher.supports(CLAUDE_CORP_KEY)).toBe(true)
    expect(fetcher.supports('claude-anthropic')).toBe(false)
    const snapshot = await fetcher.fetchUsage(CLAUDE_CORP_KEY)
    expect(snapshot).toMatchObject({ providerKey: CLAUDE_CORP_KEY })
    // 기존 내역 없는 배포도 호환 필드를 생략할 수 있다.
    expect(snapshot?.baselineUsable).toBeUndefined()
  })
})

// 배포가 `app/deployment/connections.ts` 에서 조립하는 모습. 인자 타입은 실제
// `ConnectionDeploymentDeps` 다 (r4) — Bootstrap 이 넘기는 gate 멤버·plugin binding·`auth` 만으로
// 네 category 가 전부 만들어져야 한다.
const createConnectionSources = (
  deps: ConnectionDeploymentDeps
): readonly ConnectionViewSource[] => [
  ...gateRows(deps.gateMembers),
  {
    category: 'harness',
    auth: deps.auth.bind(CORP_LLM_AUTH.id),
    harnessModelProviderKey: CLAUDE_CORP_KEY
  },
  ...pluginRows(deps.plugins),
  { category: 'usage', auth: deps.auth.bind(CORP_USAGE_AUTH.id) }
]

describe('가상 배포 — 카탈로그 row', () => {
  it('gate·harness·plugin·usage 네 category 가 모두 행으로 나온다', () => {
    const { auth, registry } = deployment()
    const gateSelection = selectGateMembers(GATE_AUTH_DEFINITIONS, (id) => auth.tryBind(id))
    const plugins = createPluginBindings({ auth, registry })
    const gate = createGate({ members: gateSelection.members, bypass: () => false })

    const connections = createConnectionSources({
      auth,
      gateMembers: gateSelection.members,
      plugins
    })

    const state = connectionState(auth, gate, connections, false)

    // r2 는 harness·usage row 를 만들 자리가 없어 이 둘이 통째로 빠졌다 — 카탈로그에 없으면
    // 사용자가 로그인할 방법이 없다.
    expect(state.providers.map((row) => row.id)).toEqual([
      'corp-sso',
      'corp-llm',
      'confluence',
      'corp-usage'
    ])
    // wire compat 매핑이 유지된다.
    expect(state.providers.map((row) => row.kind)).toEqual(['gate', 'llm', 'service', 'service'])
    // Plugin row 만 도구 이름을 싣는다.
    expect(state.providers.map((row) => row.tools.length)).toEqual([0, 0, 1, 0])
  })
})

// ── production factory 자체를 부른다 (r5) ─────────────────────────────────────
//
// 위 describe 들은 배포가 **채웠을 때**의 조립을 태운다. 그 fixture 는 production factory 와
// 같은 이름·같은 형상이지만 **다른 함수**라, production 구현이 깨져도 통과할 수 있었다
// (r4 리뷰 P2). 여기서는 `app/deployment/*` 의 실제 export 를 그대로 부른다.
//
// 기본 배포 내용("비어 있다")은 여기서 고정하지 않는다(0294 D-007) — 폐쇄망 포크가
// `app/deployment/*.ts` 를 채우면 그 단언이 포크 CI 를 깨뜨린다. 배포 내용과 무관한 합류 규칙만 남긴다.
describe('production 배포 factory — 합류 규칙', () => {
  it('두 augmenter 방식이 같은 key 를 보강하면 던진다 — production 규칙을 직접 부른다', () => {
    // r6 은 이 규칙을 **테스트 안에 다시 구현**해서, production 가드를 지워도 통과했다.
    // 이제 합류 규칙(`mergeAugmenters`)을 직접 부른다.
    const augmenter = { resolve: async () => ({ runtimeEnv: {} }) }

    expect(() =>
      productionMergeAugmenters({ [CLAUDE_CORP_KEY]: augmenter }, { [CLAUDE_CORP_KEY]: augmenter })
    ).toThrow(/collision/)
    expect(productionMergeAugmenters({ [CLAUDE_CORP_KEY]: augmenter }, {})).toHaveProperty(
      CLAUDE_CORP_KEY
    )
    expect(productionMergeAugmenters({}, { [CLAUDE_CORP_KEY]: augmenter })).toHaveProperty(
      CLAUDE_CORP_KEY
    )
  })
})

// ── 배포는 인증 lifecycle 에 도달할 수 없다 (0190 AC11) ───────────────────────
//
// 타입이 좁아졌다는 **구조적 사실**만으로는 능력이 닫혔다고 말할 수 없다 — 좁힌 타입을 아무도
// 쓰지 않으면 그만이다. 그래서 "이 호출은 컴파일되지 않는다" 를 단언한다. `@ts-expect-error` 는
// 오류가 사라지면 그 자체로 실패하므로, 누군가 deps 를 `AuthRuntime` 으로 되돌리면 여기가 깨진다.
describe('배포 factory 의 능력 경계 (0190)', () => {
  const stub: BoundAuth = {
    authId: 'corp',
    snapshot: () => ({ authId: 'corp', status: 'valid', verified: true, credentialRevision: 1 }),
    request: () => Promise.reject(new Error('not used'))
  }
  const loginFreeStub = { ...stub, authId: 'public-api', label: '공개 API' }

  it('config API deps 로는 login/revoke/resume/subscribe 에 도달할 수 없다', () => {
    const deps: HarnessConfigApiDeps = {
      auth: {
        bind: () => stub,
        bindLoginFreePlugin: () => loginFreeStub,
        connectionValue: (id) => (id === 'corp' ? ['m'] : undefined)
      }
    }

    // 허용된 능력 — 자격증명 bind, 로그인 프리 bind(0297), 로그인 프리 연결 결과 읽기(0291).
    expect(deps.auth.bind('corp').authId).toBe('corp')
    expect(deps.auth.bindLoginFreePlugin('public-api').authId).toBe('public-api')
    expect(deps.auth.connectionValue('corp')).toEqual(['m'])
    // @ts-expect-error 배포 augmenter 는 연결 로직을 실행하지 않는다.
    expect(deps.auth.connect).toBeUndefined()
    // @ts-expect-error config API 방식은 raw credential 을 열지 않는다(D-048).
    expect(deps.auth.bindForPlugin).toBeUndefined()
    // @ts-expect-error 배포는 gate 멤버 선택을 소유하지 않는다.
    expect(deps.auth.tryBind).toBeUndefined()

    // @ts-expect-error 배포는 인증을 시작하지 않는다.
    expect(deps.auth.login).toBeUndefined()
    // @ts-expect-error 배포는 인증을 해제하지 않는다.
    expect(deps.auth.revoke).toBeUndefined()
    // @ts-expect-error 배포는 부팅 복원 순서를 소유하지 않는다.
    expect(deps.auth.resume).toBeUndefined()
    // @ts-expect-error 배포는 변경 구독을 소유하지 않는다.
    expect(deps.auth.subscribe).toBeUndefined()
  })

  it('Usage deps 로는 raw credential·gate 선택·lifecycle·연결 실행에 도달할 수 없다 (0297)', () => {
    const deps: UsageDeploymentDeps = {
      auth: { bind: () => stub, bindLoginFreePlugin: () => loginFreeStub }
    }

    // 허용된 능력 — 자격증명 bind 와 로그인 프리 bind(0297).
    expect(deps.auth.bind('corp').authId).toBe('corp')
    expect(deps.auth.bindLoginFreePlugin('public-api').authId).toBe('public-api')

    // @ts-expect-error Usage 는 raw credential 을 열지 않는다.
    expect(deps.auth.bindForPlugin).toBeUndefined()
    // @ts-expect-error 배포는 gate 멤버 선택을 소유하지 않는다.
    expect(deps.auth.tryBind).toBeUndefined()
    // @ts-expect-error 배포는 인증을 시작하지 않는다.
    expect(deps.auth.login).toBeUndefined()
    // @ts-expect-error 배포는 인증을 해제하지 않는다.
    expect(deps.auth.revoke).toBeUndefined()
    // @ts-expect-error 배포는 부팅 복원 순서를 소유하지 않는다.
    expect(deps.auth.resume).toBeUndefined()
    // @ts-expect-error 배포는 변경 구독을 소유하지 않는다.
    expect(deps.auth.subscribe).toBeUndefined()
    // @ts-expect-error 배포는 연결 로직을 실행하지 않는다.
    expect(deps.auth.connect).toBeUndefined()
    // @ts-expect-error 연결 결과 읽기는 config API deps 에만 있다(0297 D-006).
    expect(deps.auth.connectionValue).toBeUndefined()
  })

  it('direct credential deps 에는 request 능력이 없다 — 닫힌 closure 만 받는다', () => {
    const deps: HarnessDirectCredentialDeps = { secrets: { corp: () => 'k' } }

    expect(deps.secrets['corp']?.()).toBe('k')
    // @ts-expect-error 이 방식은 API 요청을 낼 수 없다(D-048 의 두 능력 분리).
    expect(deps.auth).toBeUndefined()
  })
})

// ── 폐쇄망 spawn env 주입점 (0207) ───────────────────────────────────────────
//
// 세 가지를 서로 다른 축에서 잠근다: **가이드 예제가 실제 타입에 대입되는가**(컴파일러),
// **기본 배포가 비어 있는가**(값), **컴포지션 루트가 실제로 넘기는가**(배선).

// `docs/guides/closed-network-extensions.md` §3-d 의 예제를 **그대로** 옮긴 것이다. 여기서
// 컴파일되지 않으면 배포자가 따라 쓸 수 없는 예제를 문서가 들고 있다는 뜻이다(0190 A1).
const CORP_SPAWN_ENV: SpawnEnvInjector = ({ target, hostEnv }) => {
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

describe('폐쇄망 spawn env 주입점 (0207)', () => {
  it('가이드 예제가 실제 타입으로 동작한다 — 전역값·host 파생·대상 좁히기', () => {
    const everywhere = CORP_SPAWN_ENV({ target: { resolved: false }, hostEnv: {} })
    expect(everywhere).toMatchObject({ HTTPS_PROXY: 'http://proxy.corp.example:8080' })
    expect(everywhere).not.toHaveProperty('ANTHROPIC_BASE_URL')

    const overridden = CORP_SPAWN_ENV({
      target: { resolved: false },
      hostEnv: { CORP_PROXY_OVERRIDE: 'http://alt.corp.example:3128' }
    })
    expect(overridden.HTTPS_PROXY).toBe('http://alt.corp.example:3128')

    const narrowed = CORP_SPAWN_ENV({
      target: {
        resolved: true,
        key: CLAUDE_CORP_KEY,
        harnessId: 'claude',
        modelProviderId: 'corp'
      },
      hostEnv: {}
    })
    expect(narrowed.ANTHROPIC_BASE_URL).toBe('https://llm.corp.example')
  })

  // injector 는 **세 번째 배포 능력**이고, 앞의 둘과 달리 credential·network 를 받지 않는다
  // (D-006). 좁힌 타입을 아무도 쓰지 않으면 그만이므로 "이 접근은 컴파일되지 않는다" 를 단언한다.
  it('injector 입력에는 signal·auth·secrets 능력이 없다', () => {
    const input: Parameters<SpawnEnvInjector>[0] = { target: { resolved: false }, hostEnv: {} }

    expect(input.target.resolved).toBe(false)
    // @ts-expect-error 동기 함수다 — 취소 지점이 없다.
    expect(input.signal).toBeUndefined()
    // @ts-expect-error 원격 호출은 RuntimeConfigAugmenter 의 책임이다.
    expect(input.auth).toBeUndefined()
    // @ts-expect-error raw secret 은 이 능력이 읽지 않는다.
    expect(input.secrets).toBeUndefined()
  })
})

// ── 배선 잠금 (0207 VP-21) ───────────────────────────────────────────────────
//
// provider 해석은 `resolve-turn.ts`가 소유한다. 실제 조립 경로의 배선을 보지 않으면
// **두 호출부에서 인자를 지워도 위 테스트가 전부 통과한다** — 조립부는 injector 없이도 정상
// 동작하기 때문이다. 그래서 소스를 문자열로 읽어 잠근다(`no-node-fetch.test.ts` 와 같은 방식).
//
// 개수를 `2` 로 박지 않는다. **모든 조립 호출부가 injector 를 넘긴다**가 불변식이므로, 호출부가
// 늘면 분모도 함께 늘어야 한다 — 상수로 박으면 세 번째 호출부가 조용히 배선 없이 추가된다.
const TURN_RESOLUTION = join(__dirname, '..', '..', '..', 'agent', 'app', 'chat-turn', 'resolve-turn.ts')
const PREPARE_CALL = /prepare(?:Unresolved)?HarnessConfig\s*\(/g
const INJECTOR_ARG = /customEnv:\s*SPAWN_ENV_INJECTOR\b/g

const countOf = (source: string, pattern: RegExp): number => source.match(pattern)?.length ?? 0

describe('resolve-turn 이 배포 injector 를 두 조립 경로에 넘긴다 (0207)', () => {
  it('조립 호출부 수와 injector 인자 수가 같다', () => {
    const source = stripCommentsAndStrings(readFileSync(TURN_RESOLUTION, 'utf8'))
    const calls = countOf(source, PREPARE_CALL)

    expect(calls).toBeGreaterThan(0)
    expect(countOf(source, INJECTOR_ARG)).toBe(calls)
  })

  // 가드 자신이 맞게 도는지 — 인자를 지운 호출부를 실제로 잡는지 본다. 이게 없으면 정규식이
  // 아무것도 못 잡는 상태로 "통과" 할 수 있다.
  it('인자가 빠진 호출부를 잡는다', () => {
    const wired = 'prepareHarnessConfig({ config, customEnv: SPAWN_ENV_INJECTOR })'
    const bare = 'prepareUnresolvedHarnessConfig({ baseEnv: processEnvRecord })'

    expect(countOf(wired, PREPARE_CALL)).toBe(1)
    expect(countOf(wired, INJECTOR_ARG)).toBe(1)
    expect(countOf(bare, PREPARE_CALL)).toBe(1)
    expect(countOf(bare, INJECTOR_ARG)).toBe(0)
    // import 줄의 이름만으로는 배선으로 세지 않는다.
    expect(
      countOf("import { SPAWN_ENV_INJECTOR } from '../deployment/spawn-env'", INJECTOR_ARG)
    ).toBe(0)
  })
})

// 가이드 §5-b의 내역 decoder와 mapper를 그대로 실행한다.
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
  daily: z
    .array(
      z.object({
        day: z.string(),
        total: remoteMetricsSchema.nullish(),
        models: remoteModelsSchema.nullish()
      })
    )
    .nullish(),
  monthly: z
    .array(
      z.object({
        month: z.string(),
        total: remoteMetricsSchema.nullish(),
        models: remoteModelsSchema.nullish()
      })
    )
    .nullish()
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

const createBreakdownUsageFetcher = (deps: UsageDeploymentDeps): UsageFetcher => {
  const corpUsage = deps.auth.bind('corp-usage')
  return {
    supports: (providerKey) => providerKey === CLAUDE_CORP_KEY,
    fetchUsage: async (providerKey, signal) => {
      const res = await corpUsage.request({ path: '/api/usage' }, signal)
      if (!res.ok) throw new Error(`usage request failed: ${res.status}`)
      return toSnapshot(providerKey, res.body)
    }
  }
}

describe('가이드 §5-b 기간 내역 예제', () => {
  it('기존 호환 필드 리터럴이 UsageFetcher에 대입되고 미제공 내역은 쓰기 0이다', async () => {
    const fetcher: UsageFetcher = {
      supports: () => true,
      fetchUsage: async (providerKey) => ({
        providerKey,
        asOf: null,
        fetchedAt: 0,
        limitUsd: null,
        usedUsd: null,
        remainingUsd: null,
        baselineUsable: true,
        raw: null
      })
    }
    const value = await fetcher.fetchUsage(CLAUDE_CORP_KEY)
    expect(normalizeUsageBreakdown(value!)).toEqual({ totals: [], modelSets: [] })
  })
  it('내역 예제는 실제 BoundAuth 요청 뒤 정규화를 통과한다', async () => {
    const body = {
      daily: [
        {
          day: '2026-10-01',
          total: { costUsd: 12, inputTokens: 100 },
          models: [{ model: 'm', costUsd: 12, inputTokens: 100 }]
        }
      ],
      monthly: [{ month: '2026-10', total: { costUsd: 35 } }]
    }
    const { auth } = deployment({ usageBody: body })
    const fetcher = createBreakdownUsageFetcher({ auth })
    const value = await fetcher.fetchUsage(CLAUDE_CORP_KEY)
    const normalized = normalizeUsageBreakdown(value!)
    expect(normalized.totals).toEqual([
      {
        kind: 'day',
        period: '2026-10-01',
        inputTokens: 100,
        outputTokens: null,
        cacheCreationInputTokens: null,
        cacheReadInputTokens: null,
        costUsd: 12
      },
      {
        kind: 'month',
        period: '2026-10',
        inputTokens: null,
        outputTokens: null,
        cacheCreationInputTokens: null,
        cacheReadInputTokens: null,
        costUsd: 35
      }
    ])
    expect(normalized.modelSets[0].models[0]).toMatchObject({
      model: 'm',
      costUsd: 12,
      inputTokens: 100
    })
  })
})

// 0291 — 가이드 §4 레시피(로그인 프리 OpenCode 연결)를 그대로 옮긴 가상 배포의 데이터 쪽 종단 검증 (0341).
//
// production 조립이 주입하는 것(`loginFreeHost`·augmenter·`parseHarnessRuntimeModels`·실제 settings
// loader)을 빼지 않는다. 호스트 OpenCode 만 fake `HostHarnessPort` 로 바꾼다. 연결 결과가 초록 행과
// 읽기 전용 런타임 카탈로그 행이 되는 데까지가 데이터 호스트의 몫이고, 그 행을 받아 카드와 턴 모델로
// 만드는 쪽은 `src/agent/app/opencode-connection-deployment.test.ts` 가 가짜 데이터 포트로 본다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type {
  HostHarnessPort,
  HarnessListedModel
} from '../../agent/adapters/common/harness-config'
import type { LoginFreeDefinition } from '../contracts/auth'
import type { RuntimeConfigAugmenters } from '../features/harnesses/common/runtime-config'
import type { RuntimeModelContribution } from '../features/harnesses/common/runtime-catalog'

const reported = vi.hoisted(() => vi.fn())

vi.mock('../../node/infra/error-report', () => ({ reportError: reported }))
vi.mock('../../node/infra/config/oo-config', () => ({
  getOoConfig: () => ({}),
  appEnv: () => ({})
}))

const { createAuthRuntime } = await import('../features/auth/runtime')
const { createMemoryGrantPersistence } = await import('../features/auth/store')
const { createVault } = await import('../infra/vault')
const { createHarnessRuntimeConfigService } =
  await import('../features/harnesses/common/runtime-config')
const { createRuntimeModelCatalog, createRuntimeModelCatalogBridge } =
  await import('../features/harnesses/common/runtime-catalog')
const { HarnessSettingsService } = await import('../../node/features/harnesses/common/settings')
const { listedModelsOf, runtimeModelsFromListing } =
  await import('../features/harnesses/common/runtime-listing')
const { loadOpenCodeProviderSettings } = await import('../../node/adapters/opencode/config')
const { parseHarnessRuntimeModels, parseHarnessSettingsModels } =
  await import('../../node/app/harnesses/config-registry')
const startup = await import('./runtime-model-startup')
const { connectionList } = await import('./connection-views')
const { harnessRows } = await import('./deployment/connections')
type HarnessConfigApiDeps = import('./deployment/harness-runtime').HarnessConfigApiDeps
type ConnectionDeploymentDeps = import('./deployment/connections').ConnectionDeploymentDeps
type ConnectionViewSource = import('./connection-views').ConnectionViewSource

// ── 가이드 §4 레시피 (문서 예제와 같은 코드) ─────────────────────────────────────
const OPENCODE_LLM = {
  id: 'opencode-llm',
  label: '사내 OpenCode LLM',
  connect: {
    async run({ host, signal }) {
      if (!(await host.installed('opencode')).installed)
        throw new Error('OpenCode가 설치되어 있지 않습니다.')
      const models = await host.listModels('opencode', 'corp', { signal })
      if (models.length === 0) throw new Error('corp provider에 사용할 수 있는 모델이 없습니다.')
      return models
    }
  }
} satisfies LoginFreeDefinition
const OPENCODE_CORP_KEY = 'opencode-corp'
const CONTRIBUTIONS: readonly RuntimeModelContribution[] = [
  {
    authId: OPENCODE_LLM.id,
    key: OPENCODE_CORP_KEY,
    harnessId: 'opencode',
    modelProviderId: 'corp'
  }
]
function createConfigApiAugmenters(deps: HarnessConfigApiDeps): RuntimeConfigAugmenters {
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
function connectionRows(deps: ConnectionDeploymentDeps): ConnectionViewSource[] {
  return harnessRows([
    {
      auth: deps.auth.bindLoginFreePlugin(OPENCODE_LLM.id),
      harnessModelProviderKey: OPENCODE_CORP_KEY,
      catalog: { icon: 'memory', title: { ko: '사내 OpenCode LLM', en: 'Corporate OpenCode LLM' } }
    }
  ])
}
// ────────────────────────────────────────────────────────────────────────────

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})
beforeEach(() => reported.mockClear())

interface RuntimeRow {
  key: string
  source?: string
  readOnly?: boolean
  models: Array<{ model: string | null; alias: string; variants?: string[] }>
}

interface BootedApp {
  auth: import('../contracts/auth').AuthRuntime
  catalog: import('../features/harnesses/common/runtime-catalog').RuntimeModelCatalog
  augment: ReturnType<typeof vi.fn>
  start: () => Promise<void>
  runtimeRow: () => RuntimeRow | undefined
  row: () => import('../../shared/ipc').ProviderInfo
}

function boot(host: HostHarnessPort): BootedApp {
  const root = mkdtempSync(join(tmpdir(), 'orcinus-orca-0291-'))
  roots.push(root)
  const raw = new Map<string, string>()
  const { runtime: auth } = createAuthRuntime({
    definitions: [],
    loginFreeDefinitions: [OPENCODE_LLM],
    persistence: createMemoryGrantPersistence(),
    vault: createVault({
      get: (key) => raw.get(key),
      set: (key, value) => void raw.set(key, value),
      delete: (key) => void raw.delete(key)
    }),
    fetchImpl: vi.fn<typeof fetch>(),
    loginFreeHost: host
  })
  const augmenters = createConfigApiAugmenters({ auth })
  const augment = vi.spyOn(augmenters[OPENCODE_CORP_KEY]!, 'resolve')
  const settings = new HarnessSettingsService(
    { opencode: loadOpenCodeProviderSettings },
    root,
    parseHarnessSettingsModels
  )
  const harnessRuntime = createHarnessRuntimeConfigService({ settings, augmenters })
  const snapshotOf = startup.createRuntimeModelSnapshotReader(auth)
  const bridge = createRuntimeModelCatalogBridge({ contributions: CONTRIBUTIONS, snapshotOf })
  const reconcile = startup.createRuntimeModelReconcileSnapshot(bridge)
  const catalog = createRuntimeModelCatalog({
    parseModels: parseHarnessRuntimeModels,
    contributions: CONTRIBUTIONS,
    runtime: harnessRuntime,
    snapshotOf
  })
  const invalidateForAuth = startup.createRuntimeModelAuthInvalidator({
    invalidatedKeys: {},
    contributions: CONTRIBUTIONS,
    invalidate: (key) => harnessRuntime.invalidate(key, 'auth-change'),
    snapshotOf,
    reconcile
  })
  const connections = connectionRows({ auth, gateMembers: [], plugins: [] })
  const start = (): Promise<void> =>
    startup.startRuntimeModelCatalogAfterDeploy({
      invalidateSettings: () => settings.invalidateAll(),
      invalidateRuntime: () => harnessRuntime.invalidate(undefined, 'settings-deploy'),
      catalog,
      bridge,
      resumeAuth: startup.createRuntimeModelAuthResume({
        auth,
        onChange: startup.createRuntimeModelAuthChangeHandler({
          recordGateLogin: () => undefined,
          pushConnectionState: () => undefined,
          syncPlugins: () => undefined,
          invalidateForAuth,
          reconcileSnapshot: reconcile
        }),
        onGateChange: () => undefined,
        run: () => void auth.connectAll()
      })
    })
  // 에이전트가 `agent:list` 로 받는 런타임 행 — 설정 행 없이 런타임 카탈로그가 합친 결과.
  const runtimeRow = (): RuntimeRow | undefined =>
    (catalog.merge([], 'opencode') as RuntimeRow[]).find((entry) => entry.key === OPENCODE_CORP_KEY)
  const row = (): import('../../shared/ipc').ProviderInfo => connectionList(auth, connections)[0]!
  return {
    auth,
    catalog,
    augment: augment as unknown as BootedApp['augment'],
    start,
    runtimeRow,
    row
  }
}

function fakeHost(models: () => HarnessListedModel[], installed = true): HostHarnessPort {
  return {
    installed: vi.fn(async () => ({ installed })),
    listModels: vi.fn(async () => models())
  }
}

const MODELS: HarnessListedModel[] = [
  { id: 'corp/gpt-x', name: 'GPT X', variants: ['high'] },
  { id: 'corp/mini' }
]

describe('OpenCode 로그인 프리 연결 배포 — 데이터 호스트 (0291 AT-02)', () => {
  it('연결 성공은 초록 행과 읽기 전용 런타임 모델 행을 낸다', async () => {
    const host = fakeHost(() => MODELS)
    const app = boot(host)
    await app.start()
    await vi.waitFor(() => expect(app.row().connection?.state).toBe('connected'))
    expect(app.row()).toMatchObject({ status: 'valid', kind: 'llm', authScheme: 'login-free' })
    expect(host.listModels).toHaveBeenCalledWith('opencode', 'corp', expect.anything())
    await vi.waitFor(() => expect(app.catalog.list()).toHaveLength(1))
    const runtime = app.runtimeRow()!
    expect(runtime).toMatchObject({ source: 'runtime', readOnly: true })
    expect(runtime.models.map((model) => [model.model, model.alias, model.variants])).toEqual([
      ['corp/gpt-x', 'GPT X', ['high']],
      ['corp/mini', 'mini', []]
    ])
    // settings.json 없는 runtime 키는 설정 오류 보고를 내지 않는다(EP-07).
    expect(reported).not.toHaveBeenCalled()
  })

  it('설치되지 않은 호스트는 빨간 행이고 런타임 모델 행이 없다', async () => {
    const host = fakeHost(() => MODELS, false)
    const app = boot(host)
    await app.start()
    await vi.waitFor(() => expect(app.row().connection?.state).toBe('failed'))
    expect(app.row()).toMatchObject({
      status: 'none',
      connection: { state: 'failed', message: 'OpenCode가 설치되어 있지 않습니다.' }
    })
    expect(host.listModels).not.toHaveBeenCalled()
    expect(app.catalog.list()).toEqual([])
    expect(app.runtimeRow()).toBeUndefined()
  })

  it('부팅 직후 확인 전에는 런타임 모델 행이 없고 확인이 끝나면 생긴다', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    const host: HostHarnessPort = {
      installed: async () => ({ installed: true }),
      listModels: async () => {
        await gate
        return MODELS
      }
    }
    const app = boot(host)
    expect(app.row().connection).toEqual({ state: 'idle', message: null })
    await app.start()
    await vi.waitFor(() => expect(app.row().connection?.state).toBe('checking'))
    expect(app.catalog.list()).toEqual([])
    release()
    await vi.waitFor(() => expect(app.catalog.list()).toHaveLength(1))
    expect(app.runtimeRow()).toBeDefined()
  })

  it('같은 결과의 재연결은 augmenter 를 다시 부르지 않는다', async () => {
    const app = boot(fakeHost(() => MODELS.map((model) => ({ ...model }))))
    await app.start()
    await vi.waitFor(() => expect(app.catalog.list()).toHaveLength(1))
    expect(app.augment).toHaveBeenCalledTimes(1)
    const pending = app.auth.connect(OPENCODE_LLM.id)
    // 재연결 확인 중에도 행은 유지된다.
    expect(app.catalog.list()).toHaveLength(1)
    await pending
    await vi.waitFor(() => expect(app.row().connection?.state).toBe('connected'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(app.catalog.list()).toHaveLength(1)
    expect(app.augment).toHaveBeenCalledTimes(1)
  })

  it('다른 결과는 모델을 교체하고 실패는 런타임 모델 행을 지운다', async () => {
    let models: HarnessListedModel[] = MODELS
    let fail = false
    const host: HostHarnessPort = {
      installed: async () => ({ installed: true }),
      listModels: async () => {
        if (fail) throw new Error('Provider not found: corp')
        return models
      }
    }
    const app = boot(host)
    await app.start()
    await vi.waitFor(() => expect(app.catalog.list()).toHaveLength(1))
    models = [{ id: 'corp/new', name: '새 모델' }]
    await app.auth.connect(OPENCODE_LLM.id)
    await vi.waitFor(() =>
      expect(app.catalog.list()[0]?.models.map((model) => model.model)).toEqual(['corp/new'])
    )
    expect(app.augment).toHaveBeenCalledTimes(2)
    fail = true
    await app.auth.connect(OPENCODE_LLM.id)
    await vi.waitFor(() => expect(app.catalog.list()).toEqual([]))
    expect(app.runtimeRow()).toBeUndefined()
    expect(app.row()).toMatchObject({
      status: 'none',
      connection: { state: 'failed', message: 'Provider not found: corp' }
    })
  })
})

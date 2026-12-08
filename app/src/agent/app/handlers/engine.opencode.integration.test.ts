import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { CHANNELS, type AgentEnvironment } from '../../../shared/ipc'
import { OpenCodeAdapter } from '../../adapters/opencode/v1/adapter'
import type { HarnessSettingsService } from '../../../node/features/harnesses/common/settings'
import { resolveTurnProvider } from '../chat-turn/resolve-turn'
import { createHarnessSettingsService } from '../harnesses/registry'
import { passthroughRuntimeConfig } from '../../../node/app/runtime-config.testfixture'
import { CUSTOM_PROVIDER_SAMPLE as SAMPLE } from '../../../node/shared/contract-custom-provider.testfixture'
import { registerEngineHandlers } from './engine'
import { registerMiscHandlers } from './misc'
import { fakeEngineContext, withFakeData } from '../context.testfixture'

const fixture = vi.hoisted(() => ({
  root: '',
  callbacks: new Map<string, (req?: unknown) => unknown>()
}))
vi.mock('../../../node/infra/ipc/handle', () => ({
  handle: (
    name: string,
    _schema: unknown,
    _policy: unknown,
    callback: (req?: unknown) => unknown
  ) => fixture.callbacks.set(name, callback),
  handlePlain: (name: string, callback: () => unknown) => fixture.callbacks.set(name, callback)
}))
vi.mock('../../../node/infra/ipc/send', () => ({
  sendChatEvent: vi.fn(),
  sendInstallStatus: vi.fn(),
  setWireLog: vi.fn()
}))
vi.mock('../../../node/infra/ipc/wire-log', () => ({ setWireSink: vi.fn() }))
vi.mock('../../../node/infra/log', () => ({
  getLogger: () => ({ child: () => ({ warn: vi.fn(), debug: vi.fn() }) }),
  setConsoleMirror: vi.fn()
}))
vi.mock('../../../node/infra/log/registry', () => ({
  getLogger: () => ({ child: () => ({ warn: vi.fn() }) })
}))
vi.mock('../../../node/infra/config/oo-config', () => ({
  getOoConfig: () => ({}),
  appEnv: () => ({})
}))
vi.mock('../../../node/infra/config/paths', async (original) => ({
  ...(await original<typeof import('../../../node/infra/config/paths')>()),
  ooConfigDir: () => fixture.root
}))

afterEach(() => {
  vi.unstubAllEnvs()
  if (fixture.root) rmSync(fixture.root, { recursive: true, force: true })
  fixture.callbacks.clear()
})

it('imports fields, saves an independent document and lists/resolves only its model without a server', async () => {
  fixture.root = mkdtempSync(join(tmpdir(), 'orcinus-orca-engine-scope-'))
  const globalRoot = join(fixture.root, 'global')
  vi.stubEnv('XDG_CONFIG_HOME', globalRoot)
  mkdirSync(join(globalRoot, 'opencode'), { recursive: true })
  const source = JSON.stringify(SAMPLE.globalSettings)
  const globalFile = join(globalRoot, 'opencode', 'opencode.json')
  writeFileSync(globalFile, source)
  const acquire = vi.fn(),
    fetchImpl = vi.fn(),
    deployExtensions = vi.fn(async () => {})
  const adapter = new OpenCodeAdapter(
    {
      retireAll: () => {},
      listModels: async () => [],
      acquire,
      installed: vi.fn(),
      close: vi.fn()
    },
    fetchImpl
  )
  // The production factory registers every harness module's loader and parser, as bootstrap does.
  const makeSettings = (): HarnessSettingsService => createHarnessSettingsService(fixture.root)
  let settings = makeSettings()
  const register = (): ReturnType<typeof passthroughRuntimeConfig> => {
    // 기본 배포는 런타임 모델 기여를 선언하지 않는다 — 데이터 호스트의 카탈로그·실행 구성은 settings 를 그대로
    // 통과시킨다(실제 서비스가 같은 문서에서 같은 결과를 내는지는 custom-provider.contract 가 본다).
    const { harnessRuntime: runtime, runtimeModelCatalog } = passthroughRuntimeConfig(settings)
    registerEngineHandlers(
      fakeEngineContext({
        deployExtensions,
        harnessSettings: settings,
        harnessRuntime: runtime,
        runtimeModelCatalog
      })
    )
    registerMiscHandlers(
      withFakeData({
        registry: {
          list: () => [{ id: 'opencode', installed: true, usable: true }],
          get: () => adapter
        },
        harnessSettings: settings,
        harnessRuntime: runtime,
        runtimeModelCatalog,
        debugMock: { log: false },
        mcp: { resolver: () => () => undefined }
      }) as never
    )
    return { harnessRuntime: runtime, runtimeModelCatalog }
  }
  let { harnessRuntime: runtime, runtimeModelCatalog } = register()
  const call = async (channel: string, req?: unknown): Promise<unknown> =>
    fixture.callbacks.get(channel)!(req)
  const imported = (await call(CHANNELS.engineImportUserSettings, { engine: 'opencode' })) as {
    settingsJson: string
  }
  // 가져오기는 사용자 전역 설정을 그대로 돌려준다 — 창이 그중 모델을 골라 독립 문서로 저장한다.
  expect(JSON.parse(imported.settingsJson)).toEqual(SAMPLE.globalSettings)
  const serialized = JSON.stringify(SAMPLE.documents.local, null, 2)
  await call(CHANNELS.engineAdd, {
    engine: 'opencode',
    provider: 'local',
    settingsJson: serialized
  })
  const engineDocument = (provider: string): unknown =>
    JSON.parse(
      readFileSync(
        join(fixture.root, `sources/settings/opencode/${provider}/settings.json`),
        'utf8'
      )
    )
  const stored = engineDocument('local') as {
    provider: Record<string, { models: unknown; options: unknown }>
    instructions?: unknown
  }
  expect(stored).toEqual(JSON.parse(serialized))
  expect(Object.keys(stored.provider)).toEqual(['local'])
  expect(stored.provider.local.models).toEqual({ first: { name: 'First' } })
  expect(stored.provider.local.options).toEqual({ baseURL: 'https://example.test/v1' })
  expect(stored.instructions).toBeUndefined()
  await call(CHANNELS.engineAdd, {
    engine: 'opencode',
    provider: 'other',
    settingsJson: JSON.stringify(SAMPLE.documents.other, null, 2)
  })
  expect(engineDocument('other')).not.toEqual(engineDocument('local'))
  for (let pass = 0; pass < 2; pass++) {
    const list = (await call(CHANNELS.agentList)) as AgentEnvironment[]
    expect(
      list.find((row) => row.key === 'opencode-local')?.models.map((model) => model.model)
    ).toEqual(['local/first'])
    expect(
      list.find((row) => row.key === 'opencode-other')?.models.map((model) => model.model)
    ).toEqual(['other/extra'])
    // The catalog's failure fallback keeps the same model names; only native catalog output has
    // agents and no catalog error.
    expect(
      list
        .map((row) => [row.key, row.catalogError, row.agents?.map((agent) => agent.name)])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    ).toEqual([
      ['opencode-local', undefined, ['build', 'plan']],
      ['opencode-other', undefined, ['build', 'plan']]
    ])
    // The selected engine's identity and document must reach the turn's execution config
    // unchanged. The sibling engine has a different document, so a dropped or swapped harness,
    // provider or key changes what the turn would run with.
    for (const [request, provider, model] of [
      [{ providerKey: 'opencode-local', modelFamily: 'local/first' }, 'local', 'local/first'],
      [{ providerKey: 'opencode-other' }, 'other', 'other/extra'],
      [{ providerKey: null, sessionId: 'saved-with-other' }, 'other', 'other/extra']
    ] as const) {
      const selected = await resolveTurnProvider(
        withFakeData({
          harnessSettings: settings,
          harnessRuntime: runtime,
          runtimeModelCatalog,
          ...withFakeData({
            db: {
              getSessionById: (id: string) =>
                id === 'saved-with-other'
                  ? { backend: 'opencode', provider_key: 'opencode-other' }
                  : undefined
            }
          }),
          mcp: { resolver: () => () => undefined }
        }) as never,
        {
          adapter,
          agentKind: 'code',
          sessionId: 'sessionId' in request ? request.sessionId : null,
          providerKey: request.providerKey,
          modelFamily: 'modelFamily' in request ? request.modelFamily : null
        }
      )
      expect(selected.providerKey).toBe(`opencode-${provider}`)
      expect(selected.model).toBe(model)
      expect(selected.prepared.providerSettings).toMatchObject({
        providerKey: `opencode-${provider}`,
        provider
      })
      expect(selected.prepared.providerSettings?.settings).toEqual(engineDocument(provider))
    }
    settings = makeSettings()
    ;({ harnessRuntime: runtime, runtimeModelCatalog } = register())
  }
  expect(readFileSync(globalFile, 'utf8')).toBe(source)
  expect(acquire).not.toHaveBeenCalled()
  expect(fetchImpl).not.toHaveBeenCalled()
  expect(deployExtensions).not.toHaveBeenCalled()
})

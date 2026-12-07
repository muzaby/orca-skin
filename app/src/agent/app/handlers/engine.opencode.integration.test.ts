import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import {
  importedProviders,
  serializeProviderDraft
} from '../../../renderer/src/features/engine/harnesses/opencode/v1/customProvider'
import { CHANNELS, type AgentEnvironment } from '../../../shared/ipc'
import { OpenCodeAdapter } from '../../adapters/opencode/v1/adapter'
import { createRuntimeModelCatalog } from '../../../data/features/harnesses/common/runtime-catalog'
import { createHarnessRuntimeConfigService } from '../../../data/features/harnesses/common/runtime-config'
import type { HarnessSettingsService } from '../../../node/features/harnesses/common/settings'
import { resolveTurnProvider } from '../chat-turn/resolve-turn'
import { RUNTIME_MODEL_CONTRIBUTIONS } from '../../../data/app/deployment/harness-runtime'
import { createHarnessSettingsService, parseHarnessRuntimeModels } from '../harnesses/registry'
import { registerEngineHandlers } from './engine'
import { registerMiscHandlers } from './misc'
import { engineContext, withDataPort } from '../../../data/app/data-host/data-port.testfixture'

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
vi.mock('../../../node/infra/config/oo-config', () => ({ getOoConfig: () => ({}), appEnv: () => ({}) }))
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
  const source = JSON.stringify({
    model: 'other/extra',
    instructions: ['global.md'],
    provider: {
      local: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Local',
        options: { baseURL: 'https://example.test/v1', timeout: 8000 },
        models: { first: { name: 'First', limit: { context: 1234 } }, removed: { name: 'Removed' } }
      },
      other: {
        npm: '@ai-sdk/openai-compatible',
        options: { baseURL: 'https://other.test/v1' },
        models: { extra: { name: 'Extra' } }
      }
    }
  })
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
  const register = (): {
    runtime: ReturnType<typeof createHarnessRuntimeConfigService>
    runtimeModelCatalog: ReturnType<typeof createRuntimeModelCatalog>
  } => {
    const runtime = createHarnessRuntimeConfigService({ settings, augmenters: {} })
    // Bootstrap injects the runtime catalog into every consumer; without it agent:list and turn
    // selection skip their merge branch.
    const runtimeModelCatalog = createRuntimeModelCatalog({
      parseModels: parseHarnessRuntimeModels,
      contributions: RUNTIME_MODEL_CONTRIBUTIONS,
      runtime,
      snapshotOf: () => {
        throw new Error('the default deployment declares no runtime model contributions')
      }
    })
    registerEngineHandlers(
      engineContext({
        deployExtensions,
        harnessSettings: settings,
        harnessRuntime: runtime,
        runtimeModelCatalog
      })
    )
    registerMiscHandlers(
      withDataPort({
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
    return { runtime, runtimeModelCatalog }
  }
  let { runtime, runtimeModelCatalog } = register()
  const call = async (channel: string, req?: unknown): Promise<unknown> =>
    fixture.callbacks.get(channel)!(req)
  const imported = (await call(CHANNELS.engineImportUserSettings, { engine: 'opencode' })) as {
    settingsJson: string
  }
  const drafts = importedProviders(imported.settingsJson)
  const draft = drafts[0]
  draft.models = [draft.models[0]]
  const serialized = serializeProviderDraft(draft)
  await call(CHANNELS.engineAdd, {
    engine: 'opencode',
    provider: draft.id,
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
    provider: drafts[1].id,
    settingsJson: serializeProviderDraft(drafts[1])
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
        withDataPort({
          harnessSettings: settings,
          harnessRuntime: runtime,
          runtimeModelCatalog,
          ...withDataPort({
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
    ;({ runtime, runtimeModelCatalog } = register())
  }
  expect(readFileSync(globalFile, 'utf8')).toBe(source)
  expect(acquire).not.toHaveBeenCalled()
  expect(fetchImpl).not.toHaveBeenCalled()
  expect(deployExtensions).not.toHaveBeenCalled()
})

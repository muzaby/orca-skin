import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANNELS } from '../../../node/shared/protocol'
import { RUNTIME_CATALOG_SAMPLE } from '../../../node/shared/contract-runtime-catalog.testfixture'
import { passthroughRuntimeConfig } from '../../../node/app/runtime-config.testfixture'

const callbacks = vi.hoisted(() => new Map<string, () => unknown>())

vi.mock('../../../node/infra/ipc/handle', () => ({
  handle: vi.fn(),
  handlePlain: vi.fn((channel: string, callback: () => unknown) => callbacks.set(channel, callback))
}))
vi.mock('../../../node/infra/ipc/send', () => ({ sendInstallStatus: vi.fn(), setWireLog: vi.fn() }))
vi.mock('../../../node/infra/ipc/wire-log', () => ({ setWireSink: vi.fn() }))
vi.mock('../../../node/infra/log', () => ({
  getLogger: () => ({ child: () => ({ debug: vi.fn() }) }),
  setConsoleMirror: vi.fn()
}))
vi.mock('../../../node/infra/config/oo-config', () => ({
  getOoConfig: () => ({}),
  appEnv: () => ({ XDG_DATA_HOME: 'C:/native/data' })
}))

const { registerMiscHandlers } = await import('./misc')
const { withFakeData } = await import('../context.testfixture')

describe('agent:list runtime catalog wiring', () => {
  beforeEach(() => callbacks.clear())

  it('uses the runtime catalog to hide a colliding settings row', async () => {
    registerMiscHandlers(
      withFakeData({
        ...passthroughRuntimeConfig(),
        registry: {
          list: () => [{ id: 'claude', installed: true, usable: true }],
          get: () => null,
          describeAll: () => ({}),
          getActiveId: () => null
        },
        harnessSettings: {
          adapters: () => ['claude'],
          list: () => [
            { key: ' Shared ', harness: 'claude', name: 'Settings', models: [] },
            { key: 'local', harness: 'claude', name: 'Local', models: [] }
          ]
        },
        // 데이터 호스트의 카탈로그는 배포가 선언한 key(`shared`)의 settings 행을 대소문자·공백과 무관하게 숨긴다
        // (runtime-catalog.test.ts). 에이전트는 그 답을 받아 목록으로 낸다.
        runtimeModelCatalog: {
          merge: (rows: Array<{ key: string }>) =>
            rows.filter((row) => row.key.trim().toLowerCase() !== 'shared'),
          isReadOnly: (key: string) => key.trim().toLowerCase() === 'shared',
          invalidate: async () => {}
        },
        debugMock: { log: false }
      }) as never
    )

    expect(await callbacks.get(CHANNELS.agentList)?.()).toEqual([
      {
        adapter: undefined,
        key: 'local',
        models: [],
        provider: undefined,
        readOnly: false,
        source: 'settings',
        supported: false
      }
    ])
  })

  it('loads native OpenCode models and preserves other harness rows when its catalog fails', async () => {
    const catalog = vi.fn(async (entry) => ({
      ...entry,
      models: [{ alias: 'Native model', model: 'native/model' }]
    }))
    const resolve = vi.fn(async () => ({ settings: { model: 'native/model' } }))
    registerMiscHandlers(
      withFakeData({
        ...passthroughRuntimeConfig({ resolve }),
        registry: {
          list: () => [
            { id: 'claude', installed: true, usable: true },
            { id: 'opencode', installed: true, usable: true }
          ],
          get: (id: string) => (id === 'opencode' ? { catalog, agentSpawnEnv: () => ({}) } : null)
        },
        harnessSettings: {
          adapters: () => ['claude', 'opencode'],
          list: (adapter: string) => [
            { key: `${adapter}-local`, harnessId: adapter, modelProviderId: 'local', models: [] }
          ],
          resolve
        },
        debugMock: { log: false },
        mcp: { resolver: () => () => undefined }
      }) as never
    )
    const first = (await callbacks.get(CHANNELS.agentList)?.()) as Array<{
      adapter: string
      models: unknown[]
      catalogError?: string
    }>
    expect(first.find((entry) => entry.adapter === 'opencode')?.models).toEqual([
      { alias: 'Native model', model: 'native/model' }
    ])
    expect(catalog).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'opencode-local' }),
      { model: 'native/model' },
      true,
      expect.objectContaining({ XDG_DATA_HOME: 'C:/native/data' })
    )
    expect(resolve).toHaveBeenCalledWith({
      key: 'opencode-local',
      harnessId: 'opencode',
      modelProviderId: 'local'
    })
    catalog.mockRejectedValueOnce(new Error('catalog unavailable'))
    const failed = (await callbacks.get(CHANNELS.agentList)?.()) as typeof first
    expect(failed.find((entry) => entry.adapter === 'opencode')?.catalogError).toBe(
      'catalog unavailable'
    )
    expect(failed.find((entry) => entry.adapter === 'claude')?.catalogError).toBeUndefined()
  })
})

import { openCodeCatalog } from '../../adapters/opencode/v1/catalog'

// 0291 EP-06 ③ — OpenCode runtime 행은 runtime 모델과 primary agents 를 함께 유지한다.
describe('agent:list OpenCode runtime rows (0291)', () => {
  beforeEach(() => callbacks.clear())

  it('agent:list keeps OpenCode runtime models and primary agents', async () => {
    // 데이터 호스트가 표본대로 내는 합친 런타임 행과 캐시된 실행 구성.
    const sample = RUNTIME_CATALOG_SAMPLE.opencode
    const runtime = {
      resolve: vi.fn(async () => structuredClone(sample.config)),
      cached: vi.fn(() => structuredClone(sample.config)),
      invalidate: vi.fn()
    }
    const catalog = {
      merge: () => [structuredClone(sample.environment)],
      isReadOnly: (key: string) => key === sample.contribution.key,
      invalidate: async () => {}
    }
    registerMiscHandlers(
      withFakeData({
        ...passthroughRuntimeConfig(),
        registry: {
          list: () => [
            { id: 'claude', installed: true, usable: true },
            { id: 'opencode', installed: true, usable: true }
          ],
          get: (id: string) =>
            id === 'opencode'
              ? {
                  catalog: async (entry: never, settings: Record<string, unknown>) =>
                    openCodeCatalog(entry, settings),
                  agentSpawnEnv: () => ({})
                }
              : null
        },
        harnessSettings: { adapters: () => [], list: () => [] },
        runtimeModelCatalog: catalog,
        harnessRuntime: runtime,
        debugMock: { log: false },
        mcp: { resolver: () => () => undefined }
      }) as never
    )
    const rows = (await callbacks.get(CHANNELS.agentList)?.()) as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      key: 'opencode-corp',
      adapter: 'opencode',
      source: 'runtime',
      readOnly: true,
      agents: [{ name: 'build' }, { name: 'plan' }]
    })
    expect(rows[0]!.models).toEqual([
      expect.objectContaining({ model: 'corp/a', alias: 'a' }),
      expect.objectContaining({ model: 'corp/b', alias: 'B 모델', variants: ['high'] })
    ])
    expect(rows[0]).not.toHaveProperty('catalogError')
    // 런타임 관리 key 는 Gate 인증 때 받은 캐시만 읽는다.
    expect(runtime.cached).toHaveBeenCalledWith(sample.contribution.key)
    expect(runtime.resolve).not.toHaveBeenCalled()
  })
})

it.each(['missing', 'unsupported', 'failed'] as const)(
  'gates settings and runtime OpenCode rows with their %s reason and preserves Claude',
  async (reason) => {
    const catalog = vi.fn(),
      state = { usable: false }
    registerMiscHandlers(
      withFakeData({
        ...passthroughRuntimeConfig(),
        registry: {
          list: () => [
            { id: 'claude', installed: true, usable: true },
            { id: 'opencode', installed: false, usable: state.usable, unavailableReason: reason }
          ],
          get: () => ({ catalog, agentSpawnEnv: () => ({}) })
        },
        harnessSettings: {
          adapters: () => ['claude', 'opencode'],
          list: (adapter: string) => [
            { key: adapter + '-local', harnessId: adapter, modelProviderId: 'local', models: [] }
          ],
          resolve: async () => ({ settings: {} })
        },
        runtimeModelCatalog: {
          merge: (rows: unknown[]) => [
            ...rows,
            {
              key: 'oc-runtime',
              adapter: 'opencode',
              supported: true,
              source: 'runtime',
              models: []
            }
          ],
          isReadOnly: () => false
        },
        debugMock: { log: false },
        mcp: { resolver: () => () => undefined }
      }) as never
    )
    catalog.mockImplementation(async (entry) => entry)
    const result = (await callbacks.get(CHANNELS.agentList)!()) as Array<{
      adapter: string
      supported: boolean
      unavailable?: string
    }>
    expect(result.filter((row) => row.adapter === 'opencode')).toHaveLength(2)
    expect(
      result
        .filter((row) => row.adapter === 'opencode')
        .every((row) => !row.supported && row.unavailable === reason)
    ).toBe(true)
    expect(result.find((row) => row.adapter === 'claude')?.supported).toBe(true)
    expect(catalog).toHaveBeenCalledOnce()
  }
)

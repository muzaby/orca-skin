import { describe, expect, it, vi } from 'vitest'
import { resolveTurnProvider } from './resolve-turn'
import type { AgentKind } from '../../../shared/agent-kind'
import type { AdapterSpawnEnvPatch } from '../../adapters/common/harness-config'
import { passthroughRuntimeConfig } from '../../../node/app/runtime-config.testfixture'
import { RUNTIME_CATALOG_SAMPLE as SAMPLE } from '../../../node/shared/contract-runtime-catalog.testfixture'
import { openCodeCatalog } from '../../adapters/opencode/v1/catalog'
import { withFakeData } from '../context.testfixture'

vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))
vi.mock('../../../node/infra/log', () => ({
  getLogger: () => ({ child: () => ({ warn: vi.fn() }) })
}))
vi.mock('../../../node/infra/config/oo-config', () => ({ appEnv: () => ({}) }))

const contribution = SAMPLE.claude.contribution

// 데이터 호스트가 표본대로 답하는 하네스 서비스 — 합치기·캐시·세대는 데이터 시험이 본다(runtime-catalog.contract).
// `rows` 로 그 호스트가 이번 병합에서 내놓는 런타임 행을 정한다(무효화 직후엔 비어 있다).
function dataHost(
  sample: (typeof SAMPLE)['claude' | 'opencode'],
  rows: unknown[] = [sample.environment]
): {
  runtimeModelCatalog: {
    merge: () => unknown[]
    isReadOnly: (key: string) => boolean
    invalidate: () => Promise<void>
  }
  harnessRuntime: {
    resolve: ReturnType<typeof vi.fn>
    cached: ReturnType<typeof vi.fn>
    invalidate: () => void
  }
} {
  return {
    runtimeModelCatalog: {
      merge: () => structuredClone(rows),
      isReadOnly: (key) => key === sample.contribution.key,
      invalidate: async () => {}
    },
    harnessRuntime: {
      resolve: vi.fn(async () => structuredClone(sample.config)),
      cached: vi.fn(() => structuredClone(sample.config)),
      invalidate: () => {}
    }
  }
}

function adapter(
  agentSpawnEnv: (agentKind: AgentKind) => AdapterSpawnEnvPatch = vi.fn(() => ({}))
): { id: 'claude'; agentSpawnEnv: (agentKind: AgentKind) => AdapterSpawnEnvPatch } {
  return { id: 'claude' as const, agentSpawnEnv }
}

describe('turn setup with the runtime model catalog', () => {
  it('passes the prepared native environment to catalog and execution unchanged', async () => {
    const catalog = vi.fn(async (entry) => ({ ...entry, models: [] }))
    const resolved = await resolveTurnProvider(
      withFakeData({
        ...passthroughRuntimeConfig(),
        harnessSettings: {
          list: () => [
            { key: 'opencode-local', harnessId: 'opencode', modelProviderId: 'local', models: [] }
          ]
        },
        harnessRuntime: {
          resolve: async () => ({
            key: 'opencode-local',
            harnessId: 'opencode',
            modelProviderId: 'local',
            settings: { settings: { model: 'native/model' } },
            runtimeEnv: { XDG_DATA_HOME: 'C:/native/custom' }
          })
        },
        db: { getSessionById: () => undefined },
        mcp: { resolver: () => () => undefined }
      }) as never,
      {
        adapter: { id: 'opencode', catalog, agentSpawnEnv: () => ({}) } as never,
        agentKind: 'code',
        sessionId: null,
        providerKey: 'opencode-local',
        modelFamily: null
      }
    )
    expect(catalog).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'opencode-local' }),
      { model: 'native/model' },
      false,
      resolved.prepared.env
    )
    expect(resolved.prepared.env?.XDG_DATA_HOME).toBe('C:/native/custom')
  })

  it('uses the Gate-warmed cache without another augmenter fetch', async () => {
    const host = dataHost(SAMPLE.claude)
    const target = {
      adapter: adapter(),
      agentKind: 'code' as const,
      sessionId: null,
      providerKey: contribution.key,
      modelFamily: 'haiku'
    }
    const ctx = (): never =>
      withFakeData({
        ...passthroughRuntimeConfig(),
        harnessSettings: { list: () => [] },
        ...host,
        db: { getSessionById: () => undefined },
        mcp: { resolver: () => () => undefined }
      }) as never

    expect(await resolveTurnProvider(ctx(), target)).toMatchObject({
      providerKey: contribution.key,
      model: 'haiku',
      permissionModel: 'claude-haiku-5-5'
    })
    // 런타임 관리 key 는 Gate 인증 때 받은 캐시만 읽는다 — 에이전트는 그 key 로 묻고 따로 가져오지 않는다.
    expect(host.harnessRuntime.cached).toHaveBeenCalledTimes(1)
    expect(host.harnessRuntime.cached).toHaveBeenCalledWith(contribution.key)
    expect(host.harnessRuntime.resolve).not.toHaveBeenCalled()
    expect(await resolveTurnProvider(ctx(), target)).toMatchObject({ model: 'haiku' })
    expect(host.harnessRuntime.resolve).not.toHaveBeenCalled()
  })

  it('uses the runtime row for execution when a settings key collides', async () => {
    // 같은 key 의 settings 행이 있어도 데이터 호스트는 런타임 행만 내놓는다.
    const resolved = await resolveTurnProvider(
      withFakeData({
        ...passthroughRuntimeConfig(),
        harnessSettings: {
          list: () => [
            {
              key: contribution.key,
              harnessId: 'claude',
              modelProviderId: 'corp',
              models: [
                {
                  alias: 'custom',
                  model: 'settings-model',
                  isCustom: true,
                  oneMillionContext: false,
                  isDefault: true
                }
              ]
            }
          ]
        },
        ...dataHost(SAMPLE.claude),
        db: { getSessionById: () => undefined },
        mcp: { resolver: () => () => undefined }
      }) as never,
      {
        adapter: adapter(),
        agentKind: 'code',
        sessionId: null,
        providerKey: contribution.key,
        modelFamily: 'haiku'
      }
    )

    expect(resolved.model).toBe('haiku')
  })

  it('does not execute a colliding settings row after runtime invalidation', async () => {
    // 무효화 직후 데이터 호스트는 소유한 key 의 행을 내놓지 않는다(fail-closed).
    const resolved = await resolveTurnProvider(
      withFakeData({
        ...passthroughRuntimeConfig(),
        harnessSettings: {
          list: () => [
            {
              key: ' CLAUDE-CORP ',
              harnessId: 'claude',
              modelProviderId: 'corp',
              models: []
            }
          ]
        },
        ...dataHost(SAMPLE.claude, []),
        db: { getSessionById: () => undefined },
        mcp: { resolver: () => () => undefined }
      }) as never,
      {
        adapter: adapter(),
        agentKind: 'code',
        sessionId: null,
        providerKey: contribution.key,
        modelFamily: null
      }
    )

    expect(resolved.providerKey).toBeNull()
  })

  it('rejects a runtime-managed key whose Gate cache is missing instead of resolving it', async () => {
    const resolve = vi.fn()
    const cached = vi.fn(() => undefined)
    await expect(
      resolveTurnProvider(
        withFakeData({
          ...passthroughRuntimeConfig(),
          harnessSettings: { list: () => [] },
          runtimeModelCatalog: {
            merge: () => [
              {
                key: contribution.key,
                adapter: 'claude',
                provider: 'corp',
                models: [],
                source: 'runtime',
                readOnly: true
              }
            ],
            isReadOnly: (key: string) => key === contribution.key
          },
          harnessRuntime: { cached, resolve },
          db: { getSessionById: () => undefined },
          mcp: { resolver: () => () => undefined }
        }) as never,
        {
          adapter: adapter(),
          agentKind: 'code',
          sessionId: null,
          providerKey: contribution.key,
          modelFamily: null
        }
      )
    ).rejects.toThrow(`Runtime model cache is unavailable for "${contribution.key}"`)
    expect(cached).toHaveBeenCalledWith(contribution.key)
    expect(resolve).not.toHaveBeenCalled()
  })

  it.each([
    ['resolved', true],
    ['unresolved', false]
  ] as const)('applies one adapter policy snapshot to the %s branch', async (_branch, resolved) => {
    const agentSpawnEnv = vi.fn((agentKind: 'code' | 'work') => ({ SESSION_KIND: agentKind }))
    const result = await resolveTurnProvider(
      withFakeData({
        ...passthroughRuntimeConfig(),
        harnessSettings: {
          list: () =>
            resolved
              ? [
                  {
                    key: 'claude-local',
                    harnessId: 'claude',
                    modelProviderId: 'local',
                    models: []
                  }
                ]
              : []
        },
        db: { getSessionById: () => undefined },
        mcp: { resolver: () => () => undefined }
      }) as never,
      {
        adapter: adapter(agentSpawnEnv),
        agentKind: 'work',
        sessionId: null,
        providerKey: null,
        modelFamily: null
      }
    )

    expect(agentSpawnEnv).toHaveBeenCalledOnce()
    expect(agentSpawnEnv).toHaveBeenCalledWith('work')
    expect(result.prepared.env?.SESSION_KIND).toBe('work')
    expect(result.prepared.runtimeEnvFingerprint === undefined).toBe(!resolved)
  })
})

// 0291 — OpenCode runtime 키(호스트 설정 그대로)의 턴은 merged runtime 행을 catalog 에 넘겨
// 선택 runtime 모델로 실행한다. settings.json 이 없으므로 settings 는 `{}` 이다.
describe('OpenCode runtime catalog turns (0291 EP-06)', () => {
  it('OpenCode runtime key runs the selected runtime model with host settings', async () => {
    const opencode = SAMPLE.opencode.contribution
    const adapterCatalog = vi.fn(async (entry, config) => openCodeCatalog(entry, config))
    const resolved = await resolveTurnProvider(
      withFakeData({
        ...passthroughRuntimeConfig(),
        harnessSettings: { list: () => [] },
        ...dataHost(SAMPLE.opencode),
        db: { getSessionById: () => undefined },
        mcp: { resolver: () => () => undefined }
      }) as never,
      {
        adapter: { id: 'opencode', catalog: adapterCatalog, agentSpawnEnv: () => ({}) } as never,
        agentKind: 'code',
        sessionId: null,
        providerKey: opencode.key,
        modelFamily: 'corp/b'
      }
    )
    expect(adapterCatalog).toHaveBeenCalledOnce()
    expect(adapterCatalog.mock.calls[0]![0]).toMatchObject({ source: 'runtime', readOnly: true })
    expect(adapterCatalog.mock.calls[0]![1]).toEqual({})
    expect(resolved).toMatchObject({ providerKey: opencode.key, model: 'corp/b' })
  })
})

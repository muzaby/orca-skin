import { describe, expect, it, vi } from 'vitest'
import { parseRuntimeModels } from '../../../../node/features/harnesses/claude/model-parser'
import { createRuntimeModelCatalog, createRuntimeModelCatalogBridge } from './runtime-catalog'
import { createHarnessRuntimeConfigService } from './runtime-config'
import type { AuthSnapshot } from '../../../contracts/auth'
import type { HarnessRuntimeConfig } from '../../../../agent/adapters/common/harness-config'

const contribution = {
  authId: 'gate',
  key: 'orcinus-orca-corp',
  harnessId: 'orcinus-orca',
  modelProviderId: 'corp'
}
const config = (models: string[]): HarnessRuntimeConfig => ({
  key: contribution.key,
  harnessId: contribution.harnessId,
  modelProviderId: contribution.modelProviderId,
  runtimeEnv: {},
  availableModels: models
})

const valid = (revision = 1): AuthSnapshot => ({
  authId: 'gate',
  status: 'valid' as const,
  verified: true,
  credentialRevision: revision
})

describe('runtime model catalog', () => {
  it('불변 contribution key는 한 번만 읽고 목록 병합마다 다시 순회하지 않는다', () => {
    let keyReads = 0
    const declared = Object.freeze({
      ...contribution,
      get key(): string {
        keyReads += 1
        return ' ORCINUS-ORCA-CORP '
      }
    })
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: Object.freeze([declared]),
      snapshotOf: () => valid(),
      runtime: { resolve: vi.fn(), cached: vi.fn(), invalidate: vi.fn() }
    })
    expect(catalog.isReadOnly('orcinus-orca-corp')).toBe(true)
    expect(catalog.isReadOnly(' ORCINUS-ORCA-CORP ')).toBe(true)
    expect(catalog.isReadOnly('orcinus-orca-other')).toBe(false)
    expect(
      catalog.merge([
        { key: 'orcinus-orca-corp', adapter: 'orcinus-orca', models: [], supported: true },
        { key: 'orcinus-orca-local', adapter: 'orcinus-orca', models: [], supported: true }
      ])
    ).toEqual([{ key: 'orcinus-orca-local', adapter: 'orcinus-orca', models: [], supported: true }])
    expect(keyReads).toBe(1)
  })

  it('filters both settings and runtime rows to the requested adapter', () => {
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [],
      snapshotOf: () => valid(),
      runtime: { resolve: vi.fn(), cached: vi.fn(), invalidate: vi.fn() }
    })

    expect(
      catalog.merge(
        [
          { key: 'orcinus-orca-local', adapter: 'orcinus-orca', models: [], supported: false },
          { key: 'other-local', adapter: 'other', models: [], supported: false }
        ],
        'orcinus-orca'
      )
    ).toEqual([
      { key: 'orcinus-orca-local', adapter: 'orcinus-orca', models: [], supported: false }
    ])
  })

  it('replays an auth-resume snapshot that arrived before bootstrap attached the catalog', async () => {
    const reconcile = vi.fn(async () => undefined)
    const snapshotOf = vi.fn(() => valid(0))
    const bridge = createRuntimeModelCatalogBridge({ contributions: [contribution], snapshotOf })

    await bridge.onSnapshot('gate', valid(3))
    await bridge.attach({
      list: () => [],
      isReadOnly: () => true,
      merge: (settings) => settings,
      invalidate: vi.fn(),
      reconcile
    })

    expect(reconcile).toHaveBeenCalledOnce()
    expect(reconcile).toHaveBeenCalledWith('gate', valid(3))
    expect(snapshotOf).not.toHaveBeenCalled()
  })

  it('catches up from the current auth snapshot when no earlier event arrived', async () => {
    const reconcile = vi.fn(async () => undefined)
    const snapshotOf = vi.fn(() => valid(4))
    const bridge = createRuntimeModelCatalogBridge({ contributions: [contribution], snapshotOf })

    await bridge.attach({
      list: () => [],
      isReadOnly: () => true,
      merge: (settings) => settings,
      invalidate: vi.fn(),
      reconcile
    })

    expect(reconcile).toHaveBeenCalledWith('gate', valid(4))
  })

  it('fetches once per verified revision and serves subsequent reads from memory', async () => {
    const resolve = vi.fn(async () => config(['corp-model']))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    await catalog.reconcile('gate', valid())
    await catalog.reconcile('gate', valid())
    expect(resolve).toHaveBeenCalledTimes(1)
    expect(catalog.list()).toEqual([
      expect.objectContaining({ key: 'orcinus-orca-corp', readOnly: true, source: 'runtime' })
    ])
    expect(catalog.list()[0].models[0]).toMatchObject({
      alias: 'custom',
      model: 'corp-model'
    })
  })

  it('coalesces concurrent verified events into one fetch', async () => {
    let release!: (value: HarnessRuntimeConfig) => void
    const resolve = vi.fn(() => new Promise<HarnessRuntimeConfig>((done) => (release = done)))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    const first = catalog.reconcile('gate', valid())
    const second = catalog.reconcile('gate', valid())
    release(config(['sonnet-corp']))
    await Promise.all([first, second])
    expect(resolve).toHaveBeenCalledTimes(1)
  })

  it('removes on unusable auth and rejects a late success', async () => {
    let release!: (value: HarnessRuntimeConfig) => void
    const resolve = vi.fn(() => new Promise<HarnessRuntimeConfig>((done) => (release = done)))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    const pending = catalog.reconcile('gate', valid())
    await catalog.reconcile('gate', { ...valid(), status: 'none', verified: false })
    release(config(['late']))
    await pending
    expect(catalog.list()).toEqual([])
  })

  it.each(['expired', 'unknown'] as const)(
    'removes a verified entry when auth status becomes %s',
    async (status) => {
      const catalog = createRuntimeModelCatalog({
        parseModels: parseRuntimeModels,
        contributions: [contribution],
        snapshotOf: () => valid(),
        runtime: {
          resolve: vi.fn(async () => config(['sonnet-corp'])),
          cached: vi.fn(),
          invalidate: vi.fn()
        }
      })
      await catalog.reconcile('gate', valid())
      await catalog.reconcile('gate', { ...valid(), status })
      expect(catalog.list()).toEqual([])
    }
  )

  it('refetches once for a new credential revision', async () => {
    const resolve = vi.fn(async () => config(['custom']))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    await catalog.reconcile('gate', valid(1))
    await catalog.reconcile('gate', valid(2))
    expect(resolve).toHaveBeenCalledTimes(2)
  })

  it('warms the shared runtime cache so later session and turn resolves do not fetch', async () => {
    const fetchContribution = vi.fn(async () => config(['orcinus-orca-private-v1']))
    const runtime = createHarnessRuntimeConfigService({
      settings: { resolve: async () => undefined },
      augmenters: { [contribution.key]: { resolve: fetchContribution } }
    })
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime
    })

    await catalog.reconcile('gate', valid())
    await runtime.resolve(contribution)
    await runtime.resolve(contribution)

    expect(fetchContribution).toHaveBeenCalledTimes(1)
  })

  it('rejects non-array availableModels at the runtime boundary', async () => {
    const resolve = vi.fn(async () => ({ ...config([]), availableModels: 'abc' as never }))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })

    await catalog.reconcile('gate', valid())

    expect(catalog.list()).toEqual([])
  })

  it('removes only the failing contribution when a fetch rejects', async () => {
    const other = { ...contribution, key: 'orcinus-orca-other', modelProviderId: 'other' }
    const resolve = vi.fn(async (item: typeof contribution) => {
      if (item.key === contribution.key) throw new Error('offline')
      return { ...config(['sonnet-other']), key: other.key, modelProviderId: other.modelProviderId }
    })
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution, other],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })

    await catalog.reconcile('gate', valid())

    expect(catalog.list().map((entry) => entry.key)).toEqual(['orcinus-orca-other'])
  })

  it('treats declared runtime keys as read-only across casing and whitespace variants', () => {
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve: vi.fn(), cached: vi.fn(), invalidate: vi.fn() }
    })

    expect(catalog.isReadOnly(' orcinus-orca-CORP ')).toBe(true)
  })

  it('replays a valid snapshot inside the same invalidation', async () => {
    const resolve = vi.fn(async () => config(['corp-model']))
    const onChange = vi.fn()
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() },
      onChange
    })
    await catalog.reconcile('gate', valid())

    await catalog.invalidate(' ORCINUS-ORCA-corp ')
    expect(resolve).toHaveBeenCalledTimes(2)
    expect(catalog.list()).toHaveLength(1)
    expect(onChange).toHaveBeenCalledTimes(3)
  })

  it('invalidates only the requested canonical contribution key', async () => {
    const other = { ...contribution, key: 'orcinus-orca-other', modelProviderId: 'other' }
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution, other],
      snapshotOf: () => valid(),
      runtime: {
        resolve: vi.fn(async (item: typeof contribution) => ({
          ...config([`${item.modelProviderId}-model`]),
          key: item.key,
          modelProviderId: item.modelProviderId
        })),
        cached: vi.fn(),
        invalidate: vi.fn()
      }
    })
    await catalog.reconcile('gate', valid())

    await catalog.invalidate(' ORCINUS-ORCA-CORP ')

    expect(catalog.list().map((entry) => entry.key)).toEqual([
      'orcinus-orca-corp',
      'orcinus-orca-other'
    ])
  })

  it('replays every contribution during a full invalidation', async () => {
    const other = { ...contribution, authId: 'other-auth', key: 'orcinus-orca-other' }
    const snapshots: Record<string, AuthSnapshot> = {
      gate: valid(),
      'other-auth': { ...valid(), authId: 'other-auth' }
    }
    const resolve = vi.fn(async (item: typeof contribution) => ({
      ...config([`${item.key}-model`]),
      key: item.key,
      modelProviderId: item.modelProviderId
    }))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution, other],
      snapshotOf: (authId) => snapshots[authId],
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    await Promise.all([
      catalog.reconcile('gate', valid()),
      catalog.reconcile('other-auth', snapshots['other-auth'])
    ])

    await catalog.invalidate()

    expect(resolve).toHaveBeenCalledTimes(4)
    expect(catalog.list().map((entry) => entry.key)).toEqual([
      'orcinus-orca-corp',
      'orcinus-orca-other'
    ])
  })

  it('starts a latest-generation replay instead of joining stale in-flight work', async () => {
    let releaseFirst!: (value: HarnessRuntimeConfig) => void
    const resolve = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise<HarnessRuntimeConfig>((done) => (releaseFirst = done))
      )
      .mockResolvedValueOnce(config(['latest-model']))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    const pending = catalog.reconcile('gate', valid())

    const invalidated = catalog.invalidate()
    releaseFirst(config(['late-model']))
    await Promise.all([pending, invalidated])

    expect(resolve).toHaveBeenCalledTimes(2)
    expect(catalog.list()[0]?.models[0]).toMatchObject({ model: 'latest-model' })
  })

  it('joins the replay an invalidation started instead of opening a second fetch', async () => {
    let releaseStale!: (value: HarnessRuntimeConfig) => void
    let releaseReplay!: (value: HarnessRuntimeConfig) => void
    const resolve = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise<HarnessRuntimeConfig>((done) => (releaseStale = done))
      )
      .mockImplementationOnce(
        () => new Promise<HarnessRuntimeConfig>((done) => (releaseReplay = done))
      )
      .mockResolvedValue(config(['third-model']))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    const stale = catalog.reconcile('gate', valid())
    const invalidated = catalog.invalidate()
    // 옛 세대 작업이 **먼저** 끝나도 그것이 남긴 정리는 최신 replay 의 자리를 건드리면 안 된다.
    releaseStale(config(['stale-model']))
    await stale

    const joined = catalog.reconcile('gate', valid())
    releaseReplay(config(['replayed-model']))
    await Promise.all([invalidated, joined])

    expect(resolve).toHaveBeenCalledTimes(2)
    expect(catalog.list()[0]?.models[0]).toMatchObject({ model: 'replayed-model' })
  })

  it('keeps invalidated entries absent when the current snapshot is unusable', async () => {
    const resolve = vi.fn(async () => config(['corp-model']))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => ({ ...valid(), status: 'expired' }),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    await catalog.reconcile('gate', valid())

    await catalog.invalidate()

    expect(resolve).toHaveBeenCalledTimes(1)
    expect(catalog.list()).toEqual([])
  })

  it('contains replay fetch failures and leaves the invalidated entry absent', async () => {
    const resolve = vi
      .fn()
      .mockResolvedValueOnce(config(['corp-model']))
      .mockRejectedValueOnce(new Error('offline'))
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() }
    })
    await catalog.reconcile('gate', valid())

    await expect(catalog.invalidate()).resolves.toBeUndefined()
    expect(catalog.list()).toEqual([])
  })
})

// 0215 VP-06 (R-02 ↔ AT-07) — runtime 경로도 settings 경로와 **같은 규칙**으로 편입한다.
describe('runtime catalog — ANTHROPIC_MODEL 편입 (AT-07 · D-006)', () => {
  const withEnv = (models: string[], env: Record<string, string>): HarnessRuntimeConfig => ({
    ...config(models),
    runtimeEnv: env
  })

  it('runtimeEnv.ANTHROPIC_MODEL 이 목록에 항목으로 나타난다', async () => {
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: {
        resolve: vi.fn(async () => withEnv(['corp-model'], { ANTHROPIC_MODEL: 'corp-fast' })),
        cached: vi.fn(),
        invalidate: vi.fn()
      }
    })
    await catalog.reconcile('gate', valid())
    const models = catalog.list()[0].models
    expect(models.map((m) => m.model)).toEqual(['corp-model', 'corp-fast'])
    // 명시 모델이 default 다 — 배포가 지정한 실행 모델이 곧 기본 선택이다.
    expect(models.filter((m) => m.isDefault).map((m) => m.model)).toEqual(['corp-fast'])
  })

  it('AT-06 — 이미 있는 항목이면 추가하지 않는다 (중복 1개 유지)', async () => {
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: {
        resolve: vi.fn(async () => withEnv(['corp-model'], { ANTHROPIC_MODEL: 'corp-model' })),
        cached: vi.fn(),
        invalidate: vi.fn()
      }
    })
    await catalog.reconcile('gate', valid())
    expect(catalog.list()[0].models.map((m) => m.model)).toEqual(['corp-model'])
  })

  it('ANTHROPIC_MODEL 이 없으면 목록이 그대로다 — 음성 짝', async () => {
    const catalog = createRuntimeModelCatalog({
      parseModels: parseRuntimeModels,
      contributions: [contribution],
      snapshotOf: () => valid(),
      runtime: {
        resolve: vi.fn(async () => withEnv(['corp-model'], {})),
        cached: vi.fn(),
        invalidate: vi.fn()
      }
    })
    await catalog.reconcile('gate', valid())
    expect(catalog.list()[0].models.map((m) => m.model)).toEqual(['corp-model'])
  })
})

it('updates cached runtime row availability in both directions without refetching models', async () => {
  let usable = false
  const resolve = vi.fn(async () => config(['claude-sonnet-4-6']))
  const catalog = createRuntimeModelCatalog({
    parseModels: parseRuntimeModels,
    contributions: [contribution],
    snapshotOf: () => valid(),
    runtime: { resolve, cached: vi.fn(), invalidate: vi.fn() },
    availability: () => ({ usable, ...(!usable ? { unavailableReason: 'missing' as const } : {}) })
  })
  await catalog.reconcile('gate', valid())
  expect(catalog.list()[0]).toMatchObject({ supported: false, unavailable: 'missing' })
  usable = true
  expect(catalog.merge([])[0]).toMatchObject({ supported: true })
  expect(catalog.list()[0]).not.toHaveProperty('unavailable')
  usable = false
  expect(catalog.list()[0]).toMatchObject({ supported: false, unavailable: 'missing' })
  expect(resolve).toHaveBeenCalledOnce()
})

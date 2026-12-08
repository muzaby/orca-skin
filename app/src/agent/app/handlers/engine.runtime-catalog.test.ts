import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANNELS } from '../../../node/shared/protocol'

const callbacks = vi.hoisted(() => new Map<string, (...args: never[]) => unknown>())

vi.mock('../../../node/infra/ipc/handle', () => ({
  handle: vi.fn((channel: string, _schema: unknown, _mode: unknown, callback: never) => {
    callbacks.set(channel, callback)
  }),
  handlePlain: vi.fn()
}))
vi.mock('../../features/harnesses/common/settings-write', () => ({
  addHarnessSettings: vi.fn(() => ({})),
  deleteHarnessSettings: vi.fn(),
  readHarnessSettings: vi.fn(() => ({})),
  updateHarnessSettings: vi.fn(() => ({}))
}))
vi.mock('../../../node/adapters/claude/settings', async (original) => ({
  ...(await original<typeof import('../../../node/adapters/claude/settings')>()),
  readUserClaudeSettings: vi.fn()
}))
vi.mock('../../../node/infra/log', () => ({
  getLogger: () => ({ child: () => ({ warn: vi.fn() }) })
}))

const { registerEngineHandlers } = await import('./engine')
const { fakeEngineContext } = await import('../context.testfixture')

describe('engine runtime catalog invalidation wiring', () => {
  beforeEach(() => callbacks.clear())

  it.each([
    [CHANNELS.engineAdd, { engine: 'claude', provider: ' Corp ', settingsJson: '{}' }],
    [CHANNELS.engineUpdate, { key: ' CLAUDE-Corp ', settingsJson: '{}' }],
    [CHANNELS.engineDelete, { key: ' CLAUDE-Corp ' }]
  ])('invalidates only the canonical edited key after %s', async (channel, request) => {
    const invalidateSettings = vi.fn()
    const invalidateRuntime = vi.fn()
    const invalidateCatalog = vi.fn()
    registerEngineHandlers(
      fakeEngineContext({
        deployExtensions: vi.fn(async () => {}),
        harnessSettings: { invalidateAll: invalidateSettings },
        harnessRuntime: { invalidate: invalidateRuntime },
        runtimeModelCatalog: { isReadOnly: () => false, invalidate: invalidateCatalog }
      })
    )

    await callbacks.get(channel)?.(request as never)

    expect(invalidateSettings).toHaveBeenCalledOnce()
    expect(invalidateRuntime).toHaveBeenCalledWith('claude-corp', 'harness-settings-crud')
    expect(invalidateCatalog).toHaveBeenCalledWith('claude-corp')
  })

  it.each([
    [CHANNELS.engineAdd, { engine: 'claude', provider: 'local', settingsJson: '{}' }],
    [CHANNELS.engineUpdate, { key: 'claude-local', settingsJson: '{}' }],
    [CHANNELS.engineDelete, { key: 'claude-local' }]
  ])('preserves a different runtime contribution after %s', async (channel, request) => {
    // 선언된 런타임 key(`claude-corp`)는 건드리지 않고 편집한 key 만 무효화한다 — 남는 행의 보존·두 소비처의
    // 같은 key 집합은 데이터 쪽 시험(runtime-catalog.contract)이 본다.
    const invalidateRuntime = vi.fn()
    const invalidateCatalog = vi.fn()
    registerEngineHandlers(
      fakeEngineContext({
        deployExtensions: vi.fn(async () => {}),
        harnessSettings: { invalidateAll: vi.fn() },
        harnessRuntime: { invalidate: invalidateRuntime },
        runtimeModelCatalog: { isReadOnly: () => false, invalidate: invalidateCatalog }
      })
    )

    await callbacks.get(channel)?.(request as never)

    expect(invalidateCatalog).toHaveBeenCalledOnce()
    expect(invalidateCatalog).toHaveBeenCalledWith('claude-local')
    expect(invalidateRuntime).toHaveBeenCalledOnce()
    expect(invalidateRuntime).toHaveBeenCalledWith('claude-local', 'harness-settings-crud')
  })

  it.each([
    [CHANNELS.engineUpdate, { key: 'claude-  CORP', settingsJson: '{}' }],
    [CHANNELS.engineDelete, { key: 'claude-  CORP' }],
    [CHANNELS.engineRead, { key: 'claude-  CORP' }]
  ])('rejects non-canonical runtime-managed keys on %s', async (channel, request) => {
    const isReadOnly = vi.fn((key: string) => key === 'claude-corp')
    registerEngineHandlers(
      fakeEngineContext({
        deployExtensions: vi.fn(async () => {}),
        harnessSettings: { invalidateAll: vi.fn() },
        harnessRuntime: { invalidate: vi.fn() },
        runtimeModelCatalog: { isReadOnly, invalidate: vi.fn() }
      })
    )

    await expect(async () => callbacks.get(channel)?.(request as never)).rejects.toThrow(
      'runtime-managed engine is read-only: claude-corp'
    )
    expect(isReadOnly).toHaveBeenCalledWith('claude-corp')
  })
})

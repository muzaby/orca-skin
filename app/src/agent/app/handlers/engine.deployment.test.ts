import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANNELS } from '../../../node/shared/protocol'
import { ExtensionDeploymentService } from '../../features/extensions/common/extension-deployment-service'
import type { DeployResult } from '../../features/extensions/claude/deployer'

const { callbacks, directDeploy } = vi.hoisted(() => ({
  callbacks: new Map<string, (request: unknown) => unknown>(),
  directDeploy: vi.fn(async () => ({ validation: { ok: true, errors: [] } }))
}))
vi.mock('../../../node/infra/ipc/handle', () => ({
  handle: (
    channel: string,
    _schema: unknown,
    _mode: unknown,
    callback: (req: unknown) => unknown
  ) => callbacks.set(channel, callback),
  handlePlain: (channel: string, callback: (req: unknown) => unknown) =>
    callbacks.set(channel, callback)
}))
vi.mock('../../features/extensions/claude/deployer', () => ({ deploy: directDeploy }))
vi.mock('../../features/harnesses/common/settings-write', () => ({
  addHarnessSettings: vi.fn(() => ({})),
  updateHarnessSettings: vi.fn(() => ({})),
  deleteHarnessSettings: vi.fn(),
  readHarnessSettings: vi.fn(() => ({}))
}))
vi.mock('../../../node/adapters/claude/settings', async (original) => ({
  ...(await original<typeof import('../../../node/adapters/claude/settings')>()),
  readUserClaudeSettings: vi.fn()
}))
vi.mock('../../../node/infra/log', () => ({
  getLogger: () => ({ child: () => ({ warn: vi.fn() }) })
}))
vi.mock('../../../node/infra/log/registry', () => ({
  getLogger: () => ({ child: () => ({ warn: vi.fn() }) })
}))

import { registerEngineHandlers } from './engine'
import { fakeEngineContext } from '../context.testfixture'

const edits = [
  [CHANNELS.engineAdd, { engine: 'claude', provider: 'corp', settingsJson: '{}' }],
  [CHANNELS.engineUpdate, { key: 'claude-corp', settingsJson: '{}' }],
  [CHANNELS.engineDelete, { key: 'claude-corp' }]
] as const

function result(): DeployResult {
  return {
    engine: 'claude',
    dryRun: false,
    actions: [],
    backedUp: false,
    validation: { ok: true, errors: [] }
  }
}

function registerEngine(
  deployExtensions: (options?: { throwOnFailure?: boolean }) => Promise<void>,
  order: string[]
): void {
  registerEngineHandlers(
    fakeEngineContext({
      deployExtensions,
      harnessSettings: {
        invalidateAll: () => {
          order.push('settings')
        }
      },
      harnessRuntime: {
        invalidate: (key, reason) => {
          order.push(`runtime:${key}:${reason}`)
        }
      },
      runtimeModelCatalog: {
        isReadOnly: () => false,
        invalidate: async (key) => {
          order.push(`catalog:${key}`)
        }
      }
    })
  )
}

function invoke(channel: string, request: unknown): Promise<unknown> {
  const callback = callbacks.get(channel)
  if (!callback) throw new Error(`Missing callback: ${channel}`)
  return Promise.resolve(callback(request))
}

describe('engine CRUD uses the shared extension deployment queue', () => {
  beforeEach(() => {
    callbacks.clear()
    directDeploy.mockClear()
  })

  it('invalidates settings, runtime config and the model catalog for the changed key', async () => {
    const deployExtensions = vi.fn(async () => {})
    const invalidateAll = vi.fn()
    const invalidateRuntime = vi.fn()
    const invalidateCatalog = vi.fn(async () => {})
    registerEngineHandlers(
      fakeEngineContext({
        deployExtensions,
        harnessSettings: { invalidateAll },
        harnessRuntime: { invalidate: invalidateRuntime },
        runtimeModelCatalog: { isReadOnly: () => false, invalidate: invalidateCatalog }
      })
    )
    await invoke(CHANNELS.engineDelete, { key: 'claude-corp' })
    expect(deployExtensions).toHaveBeenCalledOnce()
    expect(invalidateAll).toHaveBeenCalledOnce()
    expect(invalidateRuntime).toHaveBeenCalledWith('claude-corp', 'harness-settings-crud')
    expect(invalidateCatalog).toHaveBeenCalledWith('claude-corp')
  })

  it.each([
    [CHANNELS.engineAdd, { engine: 'opencode', provider: 'local', settingsJson: '{}' }],
    [CHANNELS.engineUpdate, { key: 'opencode-local', settingsJson: '{}' }],
    [CHANNELS.engineDelete, { key: 'opencode-local' }]
  ])(
    '%s invalidates the OpenCode document without extension deployment',
    async (channel, request) => {
      const deploy = vi.fn(async () => {}),
        order: string[] = []
      registerEngine(deploy, order)
      await invoke(channel, request)
      expect(deploy).not.toHaveBeenCalled()
      expect(order).toEqual([
        'settings',
        'runtime:opencode-local:harness-settings-crud',
        'catalog:opencode-local'
      ])
    }
  )

  it.each(edits)(
    '%s waits for MCP deployment and the coalesced latest deployment',
    async (channel, request) => {
      const order: string[] = []
      let release!: () => void
      const held = new Promise<void>((resolve) => {
        release = resolve
      })
      let runs = 0
      let active = 0
      let maxActive = 0
      const service = new ExtensionDeploymentService({
        deploy: async () => {
          const run = ++runs
          maxActive = Math.max(maxActive, ++active)
          order.push(`deploy:${run}`)
          if (run === 1) await held
          active -= 1
          return result()
        }
      })
      const deployExtensions = async (options?: { throwOnFailure?: boolean }): Promise<void> => {
        await service.deployNow(options)
      }
      registerEngine(deployExtensions, order)
      // 데이터 호스트의 MCP 삭제 핸들러 자리 — 삭제를 저장한 뒤 같은 배포 큐에 배포를 요청한다. 그 핸들러가
      // 삭제 뒤 배포하는지는 데이터 쪽 시험(`managed-mcp.test.ts` 의 삭제 갱신)이 본다.
      callbacks.set(CHANNELS.mcpDelete, async () => {
        await deployExtensions()
      })
      const mcp = invoke(CHANNELS.mcpDelete, { id: 'server' })
      const engine = invoke(channel, request)
      release()
      await Promise.all([mcp, engine])
      expect(order).toEqual([
        'deploy:1',
        'deploy:2',
        'settings',
        'runtime:claude-corp:harness-settings-crud',
        'catalog:claude-corp'
      ])
      expect(maxActive).toBe(1)
      expect(directDeploy).not.toHaveBeenCalled()
    }
  )

  it.each(edits)(
    '%s propagates the original service failure after invalidating all caches',
    async (channel, request) => {
      const order: string[] = []
      const failure = new Error('fixture deployment failure')
      const service = new ExtensionDeploymentService({
        deploy: async () => {
          order.push('deploy:failed')
          throw failure
        }
      })
      registerEngine(async (options) => {
        await service.deployNow(options)
      }, order)
      await expect(invoke(channel, request)).rejects.toBe(failure)
      expect(order).toEqual([
        'deploy:failed',
        'settings',
        'runtime:claude-corp:harness-settings-crud',
        'catalog:claude-corp'
      ])
      expect(directDeploy).not.toHaveBeenCalled()
    }
  )

  it('keeps finally invalidation when the injected deployment rejects', async () => {
    const order: string[] = []
    const failure = new Error('deployment rejected')
    registerEngine(async () => {
      throw failure
    }, order)
    await expect(invoke(CHANNELS.engineDelete, { key: 'claude-corp' })).rejects.toBe(failure)
    expect(order).toEqual([
      'settings',
      'runtime:claude-corp:harness-settings-crud',
      'catalog:claude-corp'
    ])
  })
})

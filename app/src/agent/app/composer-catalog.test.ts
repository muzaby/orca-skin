import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ComposerCatalogLease, ComposerCatalogScope } from '../../shared/composer-catalog'
import { CHANNELS } from '../../shared/ipc'
import { OpenCodeAdapter } from '../adapters/opencode/v1/adapter'
import { resolveComposerPreparation } from './composer-catalog'
import { createComposerPreparation } from './composer-preparation'
import type { AgentContext } from './context'
import { withDataPort } from '../../data/app/data-host/data-port.testfixture'
import { fakeClient } from '../../node/infra/ipc/client.testfixture'
import { createTestTransport, type TestTransport } from '../../node/infra/ipc/test-transport.testfixture'
import { setIpcTransport } from '../../node/infra/ipc/transport'
// 이 채널은 에이전트 호스트가 창 포트로 받는다 — 셸 전송이 아니라 전송 계약(`ClientRef`) 위에서 부른다.
let transport: TestTransport
beforeEach(() => {
  transport = createTestTransport()
  setIpcTransport(transport)
})
vi.mock('../../node/infra/config/oo-config', () => ({ appEnv: () => ({ PREVIEW_APP_ENV: 'app-value' }) }))

const cleanups: Array<() => void | Promise<void>> = []
afterEach(async () => {
  for (const close of cleanups.splice(0).reverse()) await close()
})

it('shares preparation identity for reordered settings and changes it for different values', async () => {
  const f = fixture()
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-catalog-identity-'))
  cleanups.push(() => rm(root, { recursive: true, force: true }))
  const config = await f.resolve({ key: 'opencode-one', modelProviderId: 'one' })
  const key = async (settings: Record<string, unknown>): Promise<string> => {
    f.resolve.mockResolvedValue({ ...config, settings: { ...config.settings!, settings } })
    return (
      await resolveComposerPreparation(
        f.ctx,
        { ...f.scope, cwd: root },
        new AbortController().signal
      )
    ).key
  }
  const first = await key({ a: { b: 2, a: 1 }, z: ['ordered', 'array'] })
  expect(await key({ z: ['ordered', 'array'], a: { a: 1, b: 2 } })).toBe(first)
  expect(await key({ z: ['array', 'ordered'], a: { a: 1, b: 2 } })).not.toBe(first)
})
function fixture(): {
  preparation: ReturnType<typeof createComposerPreparation>
  prepare(scope: ComposerCatalogScope, signal: AbortSignal): Promise<ComposerCatalogLease>
  adapter: OpenCodeAdapter
  fetchImpl: ReturnType<typeof vi.fn<typeof fetch>>
  acquire: ReturnType<typeof vi.fn>
  ctx: AgentContext
  scope: ComposerCatalogScope
  capture: import('vitest').MockInstance<OpenCodeAdapter['prepareComposer']>
  resolve: import('vitest').Mock<
    (entry: {
      key: string
      modelProviderId: string
    }) => Promise<import('../adapters/common/harness-config').HarnessRuntimeConfig>
  >
  getSessionById: import('vitest').Mock<
    () => {
      id: string
      backend: string
      agent_kind: string
      provider_key: string
      project_id: string
      cwd: string
      last_model: null
    }
  >
  saved: {
    id: string
    backend: string
    agent_kind: string
    provider_key: string
    project_id: string
    cwd: string
    last_model: null
  }
} {
  const fetchImpl = vi.fn<typeof fetch>()
  const acquire = vi.fn(async () => ({ url: 'http://owned.test', headers: {}, release: vi.fn() }))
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
  const capture = vi.spyOn(adapter, 'prepareComposer').mockResolvedValue({
    generation: 'native-generation',
    signal: new AbortController().signal,
    read: vi.fn(),
    release: vi.fn()
  })
  const entries = ['one', 'two'].map((id) => ({
    key: `opencode-${id}`,
    harnessId: 'opencode',
    modelProviderId: id,
    models: []
  }))
  const saved = {
    id: 'saved',
    backend: 'opencode',
    agent_kind: 'code',
    provider_key: 'opencode-two',
    project_id: 'saved-project',
    cwd: join(tmpdir(), 'composer-saved'),
    last_model: null
  }
  const getSessionById = vi.fn(() => saved)
  const resolve = vi.fn(
    async (entry: {
      key: string
      modelProviderId: string
    }): Promise<import('../adapters/common/harness-config').HarnessRuntimeConfig> => ({
      ...entry,
      harnessId: 'opencode',
      runtimeEnv: { PREVIEW_RUNTIME_ENV: `runtime-${entry.modelProviderId}` },
      settings: {
        providerKey: entry.key,
        provider: entry.modelProviderId,
        sourceRevision: 'v1',
        settings: { instructions: [`${entry.modelProviderId}.md`] }
      }
    })
  )
  const ctx = withDataPort({
    registry: {
      availability: () => ({ id: 'opencode', installed: true, usable: true }),
      get: () => adapter
    },
    harnessSettings: { list: () => entries },
    harnessRuntime: { resolve },
    runtimeModelCatalog: { merge: (value: unknown) => value, isReadOnly: () => false },
    db: { getSessionById },
    getCwd: (id: string | null) =>
      id === 'draft-project'
        ? join(tmpdir(), 'composer-draft-project')
        : join(tmpdir(), 'composer-default'),
    mcp: { resolver: () => () => undefined }
  }) as unknown as AgentContext
  const scope: ComposerCatalogScope = {
    backend: 'opencode',
    sessionId: null,
    cwd: null,
    projectId: 'draft-project',
    providerKey: 'opencode-one',
    agentKind: 'code'
  }
  const preparation = createComposerPreparation(ctx)
  cleanups.push(preparation.close)
  const prepare = async (
    scope: ComposerCatalogScope,
    signal: AbortSignal
  ): Promise<ComposerCatalogLease> => {
    const lease = await preparation.service.acquire(scope, signal)
    cleanups.push(() => lease.release())
    return lease
  }
  return {
    ctx,
    scope,
    capture,
    resolve,
    getSessionById,
    saved,
    adapter,
    fetchImpl,
    acquire,
    preparation,
    prepare
  }
}

it.each(['configuration', 'acquire'] as const)(
  'preserves the %s failure stage through the registered catalog handler',
  async (stage) => {
    const f = fixture()
    const error = Object.assign(new Error('PRIVATE_PATH PRIVATE_TOKEN'), { status: 503 })
    if (stage === 'configuration') f.resolve.mockRejectedValueOnce(error)
    else f.capture.mockRejectedValueOnce(error)
    const close = f.preparation.close
    const sender = fakeClient(83)
    try {
      const result = await transport.invoke(
        CHANNELS.composerCatalog,
        { owner: randomUUID(), scope: f.scope, part: 'plugins' },
        sender
      )
      expect(result).toEqual({
        part: 'plugins',
        status: 'error',
        failure: { stage, reason: 'http', httpStatus: 503 }
      })
      expect(JSON.stringify(result)).not.toMatch(/PRIVATE_PATH|PRIVATE_TOKEN/)
      if (stage === 'configuration') expect(f.capture).not.toHaveBeenCalled()
    } finally {
      close()
      f.adapter.close()
    }
  }
)

it('reads installed plugin metadata using the resolved provider cache environment', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-prepared-plugin-env-'))
  const f = fixture()
  f.capture.mockRestore()
  const cache = join(root, 'provider-cache')
  const directory = join(
    cache,
    'opencode',
    'packages',
    '@oracle/plugin@1',
    'node_modules',
    '@oracle/plugin'
  )
  await mkdir(directory, { recursive: true })
  await writeFile(
    join(directory, 'package.json'),
    JSON.stringify({ description: 'Provider-only metadata' })
  )
  f.resolve.mockResolvedValue({
    key: 'opencode-one',
    harnessId: 'opencode',
    modelProviderId: 'one',
    runtimeEnv: { XDG_CACHE_HOME: cache },
    settings: { providerKey: 'opencode-one', provider: 'one', sourceRevision: 'env', settings: {} }
  })
  f.fetchImpl.mockImplementation(async (input, init) => {
    const path = new URL(new Request(input, init).url).pathname
    return new Response(
      JSON.stringify(path === '/config' ? { plugin: ['@oracle/plugin@1'] } : true),
      {
        headers: { 'Content-Type': 'application/json' }
      }
    )
  })
  try {
    expect(process.env.XDG_CACHE_HOME).not.toBe(cache)
    const lease = await f.prepare({ ...f.scope, cwd: root }, new AbortController().signal)
    try {
      expect(await lease.read('plugins', new AbortController().signal)).toEqual([
        expect.objectContaining({ name: '@oracle/plugin@1', description: 'Provider-only metadata' })
      ])
    } finally {
      await lease.release()
    }
  } finally {
    f.adapter.close()
    await rm(root, { recursive: true, force: true })
  }
})

it('prepares draft and saved directory with the same production settings and env resolution as turns', async () => {
  const f = fixture(),
    signal = new AbortController().signal
  await f.prepare({ ...f.scope, providerKey: 'opencode-two' }, signal)
  expect(f.resolve).toHaveBeenLastCalledWith({
    key: 'opencode-two',
    harnessId: 'opencode',
    modelProviderId: 'two'
  })
  expect(f.capture).toHaveBeenLastCalledWith(
    expect.objectContaining({
      cwd: join(tmpdir(), 'composer-draft-project'),
      env: expect.objectContaining({
        PREVIEW_APP_ENV: 'app-value',
        PREVIEW_RUNTIME_ENV: 'runtime-two'
      }),
      providerSettings: expect.objectContaining({
        provider: 'two',
        settings: { instructions: ['two.md'] }
      })
    })
  )
  await f.prepare(
    {
      ...f.scope,
      sessionId: 'saved',
      cwd: join(tmpdir(), 'composer-untrusted'),
      providerKey: null
    },
    signal
  )
  expect(f.capture).toHaveBeenLastCalledWith(
    expect.objectContaining({
      cwd: join(tmpdir(), 'composer-saved'),
      env: expect.objectContaining({ PREVIEW_RUNTIME_ENV: 'runtime-two' }),
      providerSettings: expect.objectContaining({ provider: 'two' })
    })
  )
})

it('returns prepared plugin and agent parts through IPC before blocked MCP/models without a session', async () => {
  const f = fixture()
  f.capture.mockRestore()
  const gates = {
    mcp: Promise.withResolvers<Response>(),
    provider: Promise.withResolvers<Response>()
  }
  const requests: Request[] = []
  f.fetchImpl.mockImplementation(async (input, init) => {
    const request = new Request(input, init)
    requests.push(request)
    const path = new URL(request.url).pathname
    const json = (value: unknown): Response =>
      new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } })
    if (path === '/config') return json({ plugin: ['@dynamic/plugin@1'] })
    if (path === '/agent') return json([{ name: 'Atlas', mode: 'primary' }])
    if (path === '/mcp') return gates.mcp.promise
    if (path === '/provider') return gates.provider.promise
    throw new Error('unexpected endpoint')
  })
  const close = f.preparation.close
  const sender = fakeClient(77)
  const owner = randomUUID()
  const read = (part: string, refresh = false): Promise<unknown> =>
    transport.invoke(CHANNELS.composerCatalog, { owner, scope: f.scope, part, refresh }, sender)
  try {
    const mcp = read('mcp')
    const models = read('models')
    expect(await read('plugins')).toMatchObject({
      part: 'plugins',
      value: [{ name: '@dynamic/plugin@1', kind: 'plugin', status: 'configured' }]
    })
    expect(await read('agents')).toMatchObject({ value: [{ name: 'Atlas' }] })
    expect(f.acquire).toHaveBeenCalledOnce()
    expect(
      requests.every(
        (r) =>
          new URL(r.url).searchParams.get('directory') === join(tmpdir(), 'composer-draft-project')
      )
    ).toBe(true)
    expect(requests.map((r) => new URL(r.url).pathname).sort()).toEqual([
      '/agent',
      '/config',
      '/mcp',
      '/provider'
    ])
    gates.mcp.resolve(
      new Response(JSON.stringify({ dynamic: { status: 'connected' } }), {
        headers: { 'Content-Type': 'application/json' }
      })
    )
    gates.provider.resolve(
      new Response(JSON.stringify({ all: [], connected: [], default: {} }), {
        headers: { 'Content-Type': 'application/json' }
      })
    )
    expect(await mcp).toMatchObject({
      value: [{ id: 'dynamic', kind: 'mcp', status: 'connected', canToggle: false }]
    })
    await models
    await read('mcp')
    await read('plugins')
    expect(requests).toHaveLength(4)
  } finally {
    gates.mcp.resolve(new Response('{}'))
    gates.provider.resolve(new Response('{}'))
    f.adapter.close()
    close()
  }
})

it('does not start a native server after caller cancellation or session scope change during preparation', async () => {
  const f = fixture(),
    control = new AbortController()
  f.resolve.mockImplementationOnce(async () => {
    control.abort()
    return {
      key: 'opencode-one',
      modelProviderId: 'one',
      harnessId: 'opencode',
      runtimeEnv: {},
      settings: { providerKey: 'opencode-one', provider: 'one', sourceRevision: 'x', settings: {} }
    }
  })
  await expect(f.prepare(f.scope, control.signal)).rejects.toThrow()
  expect(f.capture).not.toHaveBeenCalled()
  for (const changed of [
    { ...f.saved, backend: 'claude' },
    { ...f.saved, cwd: join(tmpdir(), 'composer-changed') },
    { ...f.saved, project_id: 'changed-project' }
  ]) {
    f.getSessionById
      .mockReturnValueOnce(f.saved)
      .mockReturnValueOnce(f.saved)
      .mockReturnValueOnce(changed)
    await expect(
      f.prepare({ ...f.scope, sessionId: 'saved' }, new AbortController().signal)
    ).rejects.toThrow('session changed')
    expect(f.capture).not.toHaveBeenCalled()
  }
})

it('wires the public handler through the production resolver and returns its shutdown cleanup', async () => {
  const f = fixture()
  const release = vi.fn(async () => undefined)
  f.capture.mockResolvedValue({
    generation: 'boot-owner',
    signal: new AbortController().signal,
    read: vi.fn(async () => []),
    release
  })
  const close = f.preparation.close
  const sender = fakeClient(10)
  try {
    await expect(
      transport.invoke(
        CHANNELS.composerCatalog,
        {
          owner: randomUUID(),
          scope: f.scope,
          part: 'agents'
        },
        sender
      )
    ).resolves.toEqual({ part: 'agents', value: [], generation: 'boot-owner' })
    expect(f.capture).toHaveBeenCalledWith(
      expect.objectContaining({ cwd: join(tmpdir(), 'composer-draft-project') })
    )
  } finally {
    close()
  }
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce())
  // 정리 뒤에는 그 창의 닫힘 구독을 쥐고 있지 않다.
  expect(sender.watchers()).toBe(0)
})

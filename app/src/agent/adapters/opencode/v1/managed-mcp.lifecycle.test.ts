// OpenCode 어댑터가 관리 MCP 를 받는 쪽 — 스냅샷·임대는 데이터 호스트가 만든다. 같은 표본을 데이터 쪽
// `src/data/app/managed-mcp.lifecycle.test.ts` 가 실제 `createManagedMcp` 로 생산한다. 여기서는 그 모양을 주는
// 가짜 런타임(`managed-mcp.testfixture` — 세대별 임대 수를 센다)으로 어댑터가 프로필을 만들고 자기 임대만 푸는지 본다.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import type { OpenCodeServer } from '../implementation'
import { OpenCodeAdapter } from './adapter'
import { openCodeDiscovery } from '../../../../node/adapters/opencode/v1/discovery-cache'
import { managedMcpAlias } from './managed-mcp'
import { fakeManagedMcp } from './managed-mcp.testfixture'
import { MANAGED_MCP_SAMPLE as SAMPLE } from '../../../../node/shared/contract-managed-mcp.testfixture'

it('shares generations and releases only owned resources', async () => {
  const managed = fakeManagedMcp({ definitions: SAMPLE.resolved })
  const profiles = new Map<string, { port: number; mcp: Record<string, unknown>; owners: number }>()
  const inputs: { config: Record<string, unknown>; env?: Record<string, string> }[] = []
  let fail = false
  const streams = new Map<string, ReadableStreamDefaultController<Uint8Array>>()
  const server: OpenCodeServer = {
    retireAll: () => {},
    listModels: async () => [],
    acquire: async (config = {}, env) => {
      inputs.push({ config, env })
      if (fail) throw new Error('fixture acquisition failed')
      const key = JSON.stringify([config, env])
      let profile = profiles.get(key)
      if (!profile) {
        profile = {
          port: 24000 + profiles.size,
          mcp: config.mcp as Record<string, unknown>,
          owners: 0
        }
        profiles.set(key, profile)
      }
      profile.owners++
      const owned = profile
      let released = false
      return {
        url: `http://127.0.0.1:${profile.port}`,
        headers: {},
        release: () => {
          if (!released) {
            released = true
            owned.owners--
          }
        }
      }
    },
    installed: async () => ({ installed: true }),
    close: vi.fn()
  }
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (url.pathname === '/global/event')
      return new Response(
        new ReadableStream({
          start(controller) {
            streams.set(url.port, controller)
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ directory: 'global', payload: { type: 'server.connected', properties: {} } })}\n\n`
              )
            )
            request.signal.addEventListener(
              'abort',
              () => {
                try {
                  controller.close()
                } catch {
                  /* already closed */
                }
              },
              { once: true }
            )
          }
        }),
        { headers: { 'content-type': 'text/event-stream' } }
      )
    if (url.pathname === '/instance/dispose')
      streams
        .get(url.port)
        ?.enqueue(
          new TextEncoder().encode(
            `data: ${JSON.stringify({ directory: url.searchParams.get('directory'), payload: { type: 'server.instance.disposed', properties: {} } })}\n\n`
          )
        )
    const profile = [...profiles.values()].find((entry) => String(entry.port) === url.port)!
    const data =
      url.pathname === '/mcp'
        ? {
            native: { status: 'connected' },
            ...Object.fromEntries(
              Object.keys(profile.mcp).map((id) => [id, { status: 'connected' }])
            )
          }
        : {}
    return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })
  }
  const adapter = new OpenCodeAdapter(
    server,
    fetchImpl,
    undefined,
    undefined,
    undefined,
    managed.runtime
  )
  const env = { XDG_CONFIG_HOME: 'C:/orcinus-orca-managed-mcp-lifecycle-empty' }
  let a: Awaited<ReturnType<typeof adapter.client>> | undefined, b: typeof a, c: typeof a
  try {
    a = await adapter.client({}, env, 'C:/orcinus-orca-managed-mcp-A')
    b = await adapter.client({}, env, 'C:/orcinus-orca-managed-mcp-B')
    expect(profiles.size).toBe(1)
    expect([...profiles.values()][0].owners).toBe(1)
    expect(inputs[0].config).toHaveProperty('mcp')
    expect(Object.keys(inputs[0].config.mcp as object)).toHaveLength(2)
    expect(Object.values(inputs[0].env!)).toContain(SAMPLE.secret)
    expect(Object.values(inputs[0].env!)).toContain(SAMPLE.lease.url)
    expect(Object.values(inputs[0].env!)).toContain(`Bearer ${SAMPLE.lease.token}`)
    expect(JSON.stringify(inputs[0].config)).not.toContain(SAMPLE.secret)
    expect(JSON.stringify(inputs[0].config)).not.toContain(SAMPLE.lease.token)
    const firstGeneration = managed.generation()
    await a.release()
    await a.release()
    expect([...profiles.values()][0].owners).toBe(1)
    // 임대는 세대마다 하나씩 센다 — 같은 클라이언트의 이중 해제가 남의 임대를 풀지 못한다.
    expect(managed.alive(firstGeneration)).toBe(true)
    b.activate?.()
    const connected = await b.mcp(new AbortController().signal)
    expect(
      connected
        .filter((item) => item.origin === 'orcinus-orca')
        .map((item) => item.managedSource?.kind)
        .sort()
    ).toEqual(['builtin', 'user'])
    expect(JSON.stringify(connected)).not.toContain(SAMPLE.secret)
    managed.define({})
    managed.source.refresh()
    const observed = await b.mcp(new AbortController().signal)
    expect(observed.find((item) => item.managedSource?.kind === 'user')).toMatchObject({
      enabled: false,
      status: 'connected'
    })
    expect(observed.find((item) => item.managedSource?.kind === 'builtin')).toMatchObject({
      enabled: true,
      status: 'connected'
    })
    c = await adapter.client({}, env, 'C:/orcinus-orca-managed-mcp-C')
    expect(profiles.size).toBe(2)
    expect([...profiles.values()][0].owners).toBe(1)
    await c.release()
    c = undefined
    await b.release()
    b = undefined
    adapter.extensionsChanged()
    await vi.waitFor(() => {
      expect(managed.alive(firstGeneration)).toBe(false)
    })
    const inputsBefore = inputs.length
    const turn = adapter.sendMessage({
      sessionId: 'existing',
      cwd: 'C:/orcinus-orca-managed-mcp-turn',
      text: 'turn',
      env,
      extensions: {
        skills: [],
        managedMcp: {
          revision: 99,
          users: { 'turn-only': { command: 'turn-only-command' } },
          plugins: new Map()
        }
      }
    })
    const run = turn.run()
    try {
      await vi.waitFor(() => expect(inputs.length).toBeGreaterThan(inputsBefore))
      expect(Object.keys(inputs.at(-1)!.config.mcp as object)).toEqual([
        managedMcpAlias('user', 'turn-only')
      ])
      expect(Object.values(inputs.at(-1)!.env!)).toContain('turn-only-command')
    } finally {
      turn.close()
      await run
    }
    fail = true
    const before = managed.acquired()
    await expect(adapter.client({}, env, 'C:/orcinus-orca-managed-mcp-failure')).rejects.toThrow(
      'fixture acquisition'
    )
    // 서버 확보가 실패해도 이미 받은 임대는 돌려준다.
    expect(managed.acquired()).toBe(before + 1)
    expect(managed.alive(managed.generation())).toBe(false)
  } finally {
    await a?.release()
    await b?.release()
    await c?.release()
    adapter.close()
  }
})

it('checks native identity collisions in each actual adapter environment before projection', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-collision-cache-'))
  const cwd = join(root, 'project'),
    first = join(root, 'one'),
    second = join(root, 'two')
  const alias = managedMcpAlias('user', 'stored')
  const managed = fakeManagedMcp({ definitions: { stored: { command: 'managed' } }, plugin: false })
  const acquire = vi.fn<OpenCodeServer['acquire']>(async () => ({
    url: 'http://fixture.test',
    headers: {},
    release: vi.fn()
  }))
  const adapter = new OpenCodeAdapter(
    {
      retireAll: () => {},
      listModels: async () => [],
      acquire,
      installed: vi.fn(),
      close: vi.fn()
    },
    vi.fn(),
    undefined,
    undefined,
    undefined,
    managed.runtime
  )
  try {
    await mkdir(join(cwd, '.git'), { recursive: true })
    await mkdir(join(first, 'opencode'), { recursive: true })
    await mkdir(join(second, 'opencode'), { recursive: true })
    const config = join(first, 'opencode', 'opencode.json')
    await writeFile(
      config,
      JSON.stringify({ mcp: { [alias]: { type: 'local', command: ['native'] } } })
    )
    const a = await adapter.client({}, { XDG_CONFIG_HOME: first }, cwd)
    const b = await adapter.client({}, { XDG_CONFIG_HOME: second }, cwd)
    expect(acquire.mock.calls[0][0]?.mcp).toHaveProperty(alias, { enabled: false })
    expect(acquire.mock.calls[1][0]?.mcp).toHaveProperty(alias)
    await writeFile(config, '{}')
    openCodeDiscovery.invalidate()
    const c = await adapter.client({}, { XDG_CONFIG_HOME: first }, cwd)
    expect(acquire.mock.calls[2][0]?.mcp).toHaveProperty(alias)
    await Promise.all([a.release(), b.release(), c.release()])
  } finally {
    adapter.close()
    openCodeDiscovery.invalidate()
    await rm(root, { recursive: true, force: true })
  }
})

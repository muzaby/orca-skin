import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import { openCodeEvent as event, jsonResponse } from './adapter.testfixture'
import { nativePathKey } from './native-storage'
import { OpenCodeSessionContexts } from './session-context'
vi.mock('./native-storage', async (original) => {
  const actual = await original<typeof import('./native-storage')>()
  return { ...actual, nativePathKey: vi.fn(actual.nativePathKey) }
})

interface ContextFixture {
  pool: OpenCodeSessionContexts
  requests: Request[]
  streams: {
    controller: ReadableStreamDefaultController<Uint8Array>
    auth: string
    cancelled: boolean
  }[]
  setRead(value?: (request: Request) => Promise<Response | undefined>): void
  failEvents(value: boolean): void
  setInitialEvent(value: Event): void
  emit(directory: string, value: Event, auth?: string): void
}

function fixture(
  limit = 4096,
  controls?: import('../../../../node/adapters/common/extension-control').ExtensionControl
): ContextFixture {
  const requests: Request[] = []
  const streams: {
    controller: ReadableStreamDefaultController<Uint8Array>
    auth: string
    cancelled: boolean
  }[] = []
  let read: ((request: Request) => Promise<Response | undefined>) | undefined
  let eventFailure = false
  let initialEvent: Event = event('server.connected', {})
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    requests.push(request)
    const path = new URL(request.url).pathname
    if (path === '/global/event') {
      if (eventFailure) return jsonResponse({ secret: 'private response' }, 503)
      let owned: (typeof streams)[number]
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            owned = {
              controller,
              auth: request.headers.get('Authorization') ?? '',
              cancelled: false
            }
            streams.push(owned)
            controller.enqueue(
              new TextEncoder().encode(`data: ${JSON.stringify({ payload: initialEvent })}\n\n`)
            )
          },
          cancel() {
            owned.cancelled = true
          }
        }),
        { headers: { 'content-type': 'text/event-stream' } }
      )
    }
    const response = await read?.(request)
    if (response) return response
    if (path === '/instance/dispose') {
      const directory = new URL(request.url).searchParams.get('directory')!
      for (const stream of streams)
        if (!stream.cancelled && stream.auth === request.headers.get('Authorization'))
          stream.controller.enqueue(
            new TextEncoder().encode(
              `data: ${JSON.stringify({
                directory,
                payload: event('server.instance.disposed', { directory })
              })}\n\n`
            )
          )
      return jsonResponse(true)
    }
    if (path === '/config') return jsonResponse({})
    if (path === '/command') return jsonResponse([{ name: 'native:review', hints: [] }])
    if (path === '/agent') return jsonResponse([{ name: 'build', mode: 'primary' }])
    if (path === '/provider') return jsonResponse({ all: [], connected: [], default: {} })
    throw new Error(`Unexpected ${path}`)
  }
  return {
    pool: new OpenCodeSessionContexts(fetchImpl, limit, controls, 0),
    requests,
    streams,
    setRead: (value?: typeof read) => {
      read = value
    },
    failEvents: (value: boolean) => {
      eventFailure = value
    },
    setInitialEvent: (value: Event) => {
      initialEvent = value
    },
    emit: (directory: string, value: Event, auth = 'Basic one') => {
      for (const stream of streams)
        if (!stream.cancelled && stream.auth === auth)
          stream.controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify({ directory, payload: value })}\n\n`)
          )
    }
  }
}

const server = { url: 'http://owned.test', headers: { Authorization: 'Basic one' } }
const freshSignal = (): AbortSignal => new AbortController().signal

describe('OpenCode server context with the installed SDK', () => {
  it('normalizes each subscription once and each directory event once across peers', async () => {
    const f = fixture()
    const a = await f.pool.acquire(server, 'C:/A')
    const b = await f.pool.acquire(server, 'C:/A')
    vi.mocked(nativePathKey).mockClear()
    const first = a.events(freshSignal())
    const second = b.events(freshSignal())
    try {
      await Promise.all([first.next(), second.next()])
      const next = Promise.all([first.next(), second.next()])
      f.emit('C:/A', event('session.idle', { sessionID: 's1' }))
      expect((await next).map((entry) => entry.value?.type)).toEqual([
        'session.idle',
        'session.idle'
      ])
      expect(nativePathKey).toHaveBeenCalledTimes(3)
    } finally {
      await first.return(undefined)
      await second.return(undefined)
      f.pool.close()
      await a.release()
      await b.release()
    }
  })
  it('reconciles current global choices for idle directory peers and rejects unsafe project writes', async () => {
    let enabled = false
    const f = fixture(4096, {
      global: () => ({ 'mcp:docs': enabled })
    })
    const states = new Map<string, boolean>()
    f.setRead(async (request) => {
      const url = new URL(request.url)
      const directory = url.searchParams.get('directory')!
      if (url.pathname === '/instance/dispose') states.delete(directory)
      if (url.pathname === '/mcp/docs/connect' || url.pathname === '/mcp/docs/disconnect') {
        states.set(directory, url.pathname.endsWith('/connect'))
        return jsonResponse(true)
      }
      if (url.pathname === '/mcp')
        return jsonResponse({
          docs: { status: (states.get(directory) ?? true) ? 'connected' : 'disabled' }
        })
      return undefined
    })
    const settings = { defaults: { docs: true }, choices: () => ({}) }
    const a = await f.pool.acquire(server, 'C:/A', undefined, settings)
    const peer = await f.pool.acquire(server, 'C:/A')
    await Promise.all([a.prepare(freshSignal()), peer.prepare(freshSignal())])
    await f.pool.reconcileConnections()
    expect((await a.mcp(freshSignal()))[0]).toMatchObject({ enabled: false, canToggle: false })
    expect(
      f.requests.filter((request) => new URL(request.url).pathname.endsWith('/disconnect'))
    ).toHaveLength(1)
    enabled = true
    await f.pool.reconcileConnections()
    const b = await f.pool.acquire(server, 'C:/B', undefined, settings)
    await b.prepare(freshSignal())
    expect((await b.mcp(freshSignal()))[0].enabled).toBe(true)
    expect((await peer.mcp(freshSignal(), true))[0].enabled).toBe(true)
    expect((await peer.mcp(freshSignal(), true))[0].enabled).toBe(true)
    await a.release()
    expect((await peer.mcp(freshSignal(), true))[0].enabled).toBe(true)
    await peer.release()
    const fresh = await f.pool.acquire(server, 'C:/A', undefined, settings)
    await fresh.prepare(freshSignal())
    expect((await fresh.mcp(freshSignal()))[0].enabled).toBe(true)
    expect(
      f.requests.some(
        (request) =>
          request.method === 'PATCH' || new URL(request.url).pathname === '/global/config'
      )
    ).toBe(false)
    await Promise.all([fresh.release(), b.release()])
    f.pool.close()
  })
  it('holds the second A input behind its response while B finishes and admits independently', async () => {
    let enabled = true
    const f = fixture(4096, { global: () => ({ 'mcp:docs': enabled }) })
    const states: Record<string, boolean> = { A: true, B: true }
    const log: string[] = []
    f.setRead(async (request) => {
      const url = new URL(request.url)
      const directory = url.searchParams.get('directory')!.replaceAll('\\', '/').split('/').at(-1)!
      if (url.pathname === '/mcp')
        return jsonResponse({ docs: { status: states[directory] ? 'connected' : 'disabled' } })
      if (url.pathname === '/mcp/docs/disconnect') {
        log.push(directory + '/off')
        states[directory] = false
        return jsonResponse(true)
      }
      return undefined
    })
    const settings = { defaults: { docs: true }, choices: () => ({}) }
    const s1 = await f.pool.acquire(server, 'C:/A', undefined, settings)
    const s2 = await f.pool.acquire(server, 'C:/A', undefined, settings)
    const s3 = await f.pool.acquire(server, 'C:/B', undefined, settings)
    try {
      await Promise.all([
        s1.prepare(freshSignal()),
        s2.prepare(freshSignal()),
        s3.prepare(freshSignal())
      ])
      await f.pool.reconcileConnections()
      let activeA = true
      let activeB = true
      s1.mcpControl!.observeActivity(() => activeA)
      s3.mcpControl!.observeActivity(() => activeB)
      enabled = false
      await f.pool.reconcileConnections()
      const a = s2.mcpControl!.submit(freshSignal(), async () => {
        log.push('S2/input')
      })
      const b = s3.mcpControl!.submit(freshSignal(), async () => {
        log.push('S3/input')
      })
      expect(log).toEqual([])
      expect(states.B).toBe(true)
      log.push('S3/result')
      activeB = false
      f.pool.resourceActivityChanged()
      await b
      expect(log).toEqual(['S3/result', 'B/off', 'S3/input'])
      expect(states.A).toBe(true)
      log.push('S1/result')
      activeA = false
      f.pool.resourceActivityChanged()
      await a
      await s1.mcpControl!.submit(freshSignal(), async () => {
        log.push('S1/input')
      })
      expect(log.slice(3)).toEqual(['S1/result', 'A/off', 'S2/input', 'S1/input'])
      expect(
        f.requests.some((request) => new URL(request.url).pathname === '/instance/dispose')
      ).toBe(false)
    } finally {
      await Promise.all([s1.release(), s2.release(), s3.release()])
      f.pool.close()
    }
  })
  it('shares resource flights per directory, isolates folders and retries failed MCP without refetching plugins', async () => {
    const f = fixture()
    const one = await f.pool.acquire(server, 'C:/A')
    const peer = await f.pool.acquire(server, 'C:/A')
    const two = await f.pool.acquire(server, 'C:/B')
    one.activate?.()
    two.activate?.()
    const gate = Promise.withResolvers<void>()
    let failing = true
    f.setRead(async (request) => {
      const url = new URL(request.url)
      if (url.pathname === '/mcp') {
        await gate.promise
        if (failing) return jsonResponse({ message: 'SECRET native config' }, 503)
        return jsonResponse({ [url.searchParams.get('directory')!]: { status: 'connected' } })
      }
      if (url.pathname === '/config') return jsonResponse({ plugin: ['test-plugin@1'] })
      return undefined
    })
    try {
      const first = one.mcp(freshSignal()).catch((e: unknown) => e)
      const shared = peer.mcp(freshSignal()).catch((e: unknown) => e)
      expect(await one.plugins(freshSignal())).toMatchObject([
        { name: 'test-plugin@1', kind: 'plugin' }
      ])
      gate.resolve()
      expect(await first).toMatchObject({ cause: { status: 503 } })
      expect(await shared).toMatchObject({ cause: { status: 503 } })
      failing = false
      const a = await one.mcp(freshSignal())
      const b = await two.mcp(freshSignal())
      expect(a[0].name).not.toBe(b[0].name)
      expect(await peer.mcp(freshSignal())).toEqual(a)
      await peer.plugins(freshSignal())
      expect(f.requests.filter((r) => new URL(r.url).pathname === '/mcp')).toHaveLength(3)
      expect(f.requests.filter((r) => new URL(r.url).pathname === '/config')).toHaveLength(1)
      expect(f.requests.every((r) => r.method === 'GET')).toBe(true)
    } finally {
      gate.resolve()
      await one.release()
      await peer.release()
      await two.release()
      f.pool.close()
    }
  })
  it('returns agents without config, providers, commands or events and coalesces cold/refresh reads', async () => {
    const f = fixture()
    const one = await f.pool.acquire(server, 'C:/one')
    const two = await f.pool.acquire(server, 'C:/one')
    const gate = Promise.withResolvers<void>()
    let requestSignal: AbortSignal | undefined
    f.setRead(async (request) => {
      if (new URL(request.url).pathname !== '/agent') throw new Error('unexpected prerequisite')
      requestSignal = request.signal
      await gate.promise
      return jsonResponse([{ name: 'Sisyphus', mode: 'primary' }])
    })
    const leaving = new AbortController()
    const first = one.agents(leaving.signal).catch((error: unknown) => error)
    const second = two.agents(freshSignal())
    try {
      await vi.waitFor(() => expect(requestSignal).toBeDefined())
      leaving.abort(new Error('left'))
      await first
      await one.release()
      expect(requestSignal!.aborted).toBe(false)
      gate.resolve()
      expect(await second).toEqual([{ name: 'Sisyphus' }])
      expect(await two.agents(freshSignal())).toEqual([{ name: 'Sisyphus' }])
      expect(f.requests.map((r) => new URL(r.url).pathname)).toEqual(['/agent'])
      f.setRead(async (request) =>
        new URL(request.url).pathname === '/agent'
          ? jsonResponse([{ name: 'Atlas', mode: 'all' }])
          : undefined
      )
      await Promise.all([two.agents(freshSignal(), true), two.agents(freshSignal(), true)])
      expect(await two.agents(freshSignal())).toEqual([{ name: 'Atlas' }])
      expect(f.requests.filter((r) => new URL(r.url).pathname === '/agent')).toHaveLength(2)
    } finally {
      gate.resolve()
      f.setRead()
      await one.release()
      await two.release()
      f.pool.close()
    }
  })

  it('isolates provider failure and retries only the failed part without erasing successful agents', async () => {
    const f = fixture()
    const lease = await f.pool.acquire(server, 'C:/one')
    f.setRead(async (request) =>
      new URL(request.url).pathname === '/provider' ? jsonResponse({}, 503) : undefined
    )
    try {
      const [agents, models] = await Promise.allSettled([
        lease.agents(freshSignal()),
        lease.models(freshSignal())
      ])
      expect(agents).toMatchObject({ status: 'fulfilled', value: [{ name: 'build' }] })
      expect(models.status).toBe('rejected')
      f.setRead()
      expect(await lease.models(freshSignal())).toEqual([])
      expect(await lease.agents(freshSignal())).toEqual([{ name: 'build' }])
      expect(f.requests.map((r) => new URL(r.url).pathname)).toEqual([
        '/agent',
        '/provider',
        '/provider'
      ])
    } finally {
      await lease.release()
      f.pool.close()
    }
  })
  it('rejects acquisition after context shutdown before issuing a native request', async () => {
    const f = fixture()
    f.pool.close()
    await expect(f.pool.acquire(server, 'C:/one')).rejects.toThrow('종료')
    expect(f.requests).toEqual([])
  })
  it('does not start directory work for an already cancelled caller', async () => {
    const f = fixture()
    const lease = await f.pool.acquire(server, 'C:/one')
    const control = new AbortController()
    control.abort(new Error('caller cancelled'))
    try {
      await expect(async () => lease.prepare(control.signal)).rejects.toThrow('caller cancelled')
      await expect(async () => lease.commands(control.signal)).rejects.toThrow('caller cancelled')
      await expect(async () =>
        Promise.all([lease.agents(control.signal), lease.models(control.signal)]).then(
          ([agents, models]) => ({ agents, models })
        )
      ).rejects.toThrow('caller cancelled')
      expect(f.requests).toEqual([])
    } finally {
      await lease.release()
      f.pool.close()
    }
  })
  it('rejects a late SDK result after the final owner closes even when the transport ignores abort', async () => {
    const f = fixture()
    const lease = await f.pool.acquire(server, 'C:/one')
    const gate = Promise.withResolvers<void>()
    let requestSignal: AbortSignal | undefined
    f.setRead(async (request) => {
      if (new URL(request.url).pathname !== '/command') return
      requestSignal = request.signal
      await gate.promise
      return jsonResponse([{ name: 'late', hints: [] }])
    })
    const pending = lease.commands(freshSignal())
    try {
      await vi.waitFor(() => expect(requestSignal).toBeDefined())
      await lease.release()
      expect(requestSignal!.aborted).toBe(true)
      await expect(pending).rejects.toThrow('연결이 종료')
    } finally {
      gate.resolve()
      await lease.release()
      f.pool.close()
    }
  })
  it('requires the server handshake instead of treating an arbitrary first event as ready', async () => {
    const f = fixture()
    f.setInitialEvent(event('session.idle', { sessionID: 'not-a-handshake' }))
    const lease = await f.pool.acquire(server, 'C:/one')
    const iterator = lease.events(freshSignal())
    try {
      await expect(iterator.next()).rejects.toThrow('이벤트 스트림 연결에 실패')
      expect(f.requests.some((request) => new URL(request.url).pathname === '/config')).toBe(false)
    } finally {
      await iterator.return(undefined)
      await lease.release()
      f.pool.close()
    }
  })
  it('shares directory preparation while a caller leaves without cancelling another owner', async () => {
    const f = fixture()
    const one = await f.pool.acquire(server, 'C:/one')
    const two = await f.pool.acquire(server, 'C:/one')
    const gate = Promise.withResolvers<void>()
    let requestSignal: AbortSignal | undefined
    f.setRead(async (request) => {
      if (new URL(request.url).pathname !== '/command') return
      requestSignal = request.signal
      await gate.promise
      return jsonResponse([{ name: 'native:one', hints: [] }])
    })
    const leaving = new AbortController()
    const first = one.commands(leaving.signal).catch((error: unknown) => error)
    const second = two.commands(freshSignal())
    try {
      await vi.waitFor(() => expect(requestSignal).toBeDefined())
      leaving.abort(new Error('caller left'))
      expect(await first).toBeInstanceOf(Error)
      await one.release()
      expect(requestSignal!.aborted).toBe(false)
      gate.resolve()
      expect((await second)[0].name).toBe('native:one')
      expect((await two.commands(freshSignal()))[0].name).toBe('native:one')
      const catalogs = await Promise.all([
        Promise.all([two.agents(freshSignal()), two.models(freshSignal())]).then(
          ([agents, models]) => ({ agents, models })
        ),
        Promise.all([two.agents(freshSignal()), two.models(freshSignal())]).then(
          ([agents, models]) => ({ agents, models })
        )
      ])
      expect(catalogs.map((catalog) => catalog.agents.map((agent) => agent.name))).toEqual([
        ['build'],
        ['build']
      ])
      expect(
        (
          await Promise.all([two.agents(freshSignal()), two.models(freshSignal())]).then(
            ([agents, models]) => ({ agents, models })
          )
        ).agents.map((agent) => agent.name)
      ).toEqual(['build'])
      const paths = f.requests.map((request) => new URL(request.url).pathname)
      for (const path of ['/config', '/command', '/agent', '/provider'])
        expect(paths.filter((value) => value === path)).toHaveLength(1)
      f.setRead(async (request) =>
        new URL(request.url).pathname === '/agent'
          ? jsonResponse([{ name: 'fresh', mode: 'primary' }])
          : undefined
      )
      expect(
        (
          await Promise.all([
            two.agents(freshSignal(), true),
            two.models(freshSignal(), true)
          ]).then(([agents, models]) => ({ agents, models }))
        ).agents.map((agent) => agent.name)
      ).toEqual(['fresh'])
      for (const path of ['/agent', '/provider'])
        expect(f.requests.filter((request) => new URL(request.url).pathname === path)).toHaveLength(
          2
        )
    } finally {
      gate.resolve()
      await one.release()
      await two.release()
      f.pool.close()
    }
  })

  it('shares one global subscription and routes directory and authenticated server generations separately', async () => {
    const f = fixture()
    const one = await f.pool.acquire(server, 'C:/one')
    const two = await f.pool.acquire(server, 'C:/two')
    const other = await f.pool.acquire(
      { ...server, headers: { Authorization: 'Basic other' } },
      'C:/one'
    )
    const otherServer = await f.pool.acquire(
      { ...server, url: 'http://other-owned.test' },
      'C:/one'
    )
    const controls = Array.from({ length: 4 }, () => new AbortController())
    const iterators = [one, two, other, otherServer].map((lease, index) =>
      lease.events(controls[index].signal)
    )
    try {
      for (const iterator of iterators)
        expect((await iterator.next()).value?.type).toBe('server.connected')
      expect(f.streams).toHaveLength(3)
      expect(
        f.requests.filter((request) => new URL(request.url).hostname === 'other-owned.test')
      ).toHaveLength(1)
      f.emit('C:/two', event('session.idle', { sessionID: 'two' }))
      f.emit('C:/one', event('session.idle', { sessionID: 'one' }))
      f.emit('C:/one', event('session.idle', { sessionID: 'private' }), 'Basic other')
      expect((await iterators[0].next()).value?.properties).toEqual({ sessionID: 'one' })
      expect((await iterators[1].next()).value?.properties).toEqual({ sessionID: 'two' })
      expect((await iterators[2].next()).value?.properties).toEqual({ sessionID: 'private' })
      controls[0].abort()
      await iterators[0].return(undefined)
      await one.release()
      expect(f.streams[0].cancelled).toBe(false)
      f.emit('C:/two', event('session.idle', { sessionID: 'still alive' }))
      expect((await iterators[1].next()).value?.properties).toEqual({ sessionID: 'still alive' })
    } finally {
      controls.forEach((control) => control.abort())
      await Promise.all(iterators.map((iterator) => iterator.return(undefined)))
      await one.release()
      await two.release()
      await other.release()
      await otherServer.release()
      f.pool.close()
    }
    await vi.waitFor(() => expect(f.streams.every((stream) => stream.cancelled)).toBe(true))
  })

  it('retires a failed stream without letting the old lease delete a replacement context', async () => {
    const f = fixture()
    f.failEvents(true)
    const old = await f.pool.acquire(server, 'C:/one')
    const first = old.events(freshSignal())
    await expect(first.next()).rejects.toThrow('HTTP 503')
    f.failEvents(false)
    const next = await f.pool.acquire(server, 'C:/one')
    const control = new AbortController()
    const stream = next.events(control.signal)
    try {
      expect((await stream.next()).value?.type).toBe('server.connected')
      await old.release()
      f.emit('C:/one', event('session.idle', { sessionID: 'replacement' }))
      expect((await stream.next()).value?.properties).toEqual({ sessionID: 'replacement' })
      expect(
        f.requests.filter((request) => new URL(request.url).pathname === '/global/event')
      ).toHaveLength(2)
    } finally {
      control.abort()
      await stream.return(undefined)
      await next.release()
      f.pool.close()
    }
  })

  it('disposes one directory and rejects its late inventory while another directory continues', async () => {
    const f = fixture()
    const old = await f.pool.acquire(server, 'C:/one')
    const other = await f.pool.acquire(server, 'C:/two')
    const controls = [new AbortController(), new AbortController(), new AbortController()]
    const stream = old.events(controls[0].signal)
    const second = other.events(controls[1].signal)
    let replacement: Awaited<ReturnType<typeof f.pool.acquire>> | undefined
    let renewed: AsyncGenerator<Event> | undefined
    try {
      await stream.next()
      await second.next()
      await old.commands(freshSignal())
      f.emit('C:/one', event('server.instance.disposed', { directory: 'C:/one' }))
      await expect(stream.next()).rejects.toThrow('프로젝트 연결이 종료')
      replacement = await f.pool.acquire(server, 'C:/one')
      renewed = replacement.events(controls[2].signal)
      await renewed.next()
      await replacement.commands(freshSignal())
      old.rememberCommands([
        { name: 'stale', description: '', argumentHint: '', source: 'harness' }
      ])
      expect((await replacement.commands(freshSignal()))[0].name).toBe('native:review')
      f.emit('C:/two', event('session.idle', { sessionID: 'unaffected' }))
      expect((await second.next()).value?.properties).toEqual({ sessionID: 'unaffected' })
      expect(
        f.requests.filter((request) => new URL(request.url).pathname === '/config')
      ).toHaveLength(2)
      expect(f.streams).toHaveLength(1)
    } finally {
      controls.forEach((control) => control.abort())
      await stream.return(undefined)
      await second.return(undefined)
      await renewed?.return(undefined)
      await old.release()
      await other.release()
      await replacement?.release()
      f.pool.close()
    }
  })

  it('cancels shared SDK work on the last release and ignores a late command result after inventory refresh', async () => {
    const f = fixture()
    const lease = await f.pool.acquire(server, 'C:/one')
    const gate = Promise.withResolvers<void>()
    let requestSignal: AbortSignal | undefined
    f.setRead(async (request) => {
      if (new URL(request.url).pathname !== '/command') return
      requestSignal = request.signal
      await gate.promise
      return jsonResponse([{ name: 'old', hints: [] }])
    })
    const commands = lease.commands(freshSignal())
    try {
      await vi.waitFor(() => expect(requestSignal).toBeDefined())
      lease.rememberCommands([
        { name: 'new', description: '', argumentHint: '', source: 'harness' }
      ])
      gate.resolve()
      expect((await commands)[0].name).toBe('new')
      await lease.release()
      expect(requestSignal!.aborted).toBe(true)
      const next = await f.pool.acquire(server, 'C:/one')
      try {
        f.setRead()
        expect((await next.commands(freshSignal()))[0].name).toBe('native:review')
      } finally {
        await next.release()
      }
    } finally {
      gate.resolve()
      await lease.release()
      f.pool.close()
    }
  })

  it('fails an overflowing subscriber explicitly instead of silently dropping events', async () => {
    const f = fixture(2)
    const lease = await f.pool.acquire(server, 'C:/one')
    const control = new AbortController()
    const iterator = lease.events(control.signal)
    try {
      await iterator.next()
      for (let index = 0; index < 3; index++)
        f.emit('C:/one', event('session.idle', { sessionID: `s${index}` }))
      await new Promise((resolve) => setTimeout(resolve, 25))
      await expect(iterator.next()).rejects.toThrow('이벤트 수신이 지연')
    } finally {
      control.abort()
      await iterator.return(undefined)
      await lease.release()
      f.pool.close()
    }
  })
})

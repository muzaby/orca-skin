import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate, AcpUpdateSessionNotification } from '../../../../shared/acp/v2'
import type { ChatWaitPhase, ClassifiedError } from '../../../../shared/ipc'
import type { LiveTurn } from '../../../../node/adapters/common/types'
import { OO_ERROR_META } from '../../common/acp-oo-meta'
import { OpenCodeAdapter } from './adapter'
import {
  assistantMessage,
  openCodeEvent as event,
  jsonResponse,
  textPart
} from './adapter.testfixture'
import { connectAcp, type AcpTestClient } from '../../common/acp-connection.testfixture'

interface AcpRecorder {
  client: AcpTestClient
  notifications: AcpUpdateSessionNotification[]
  extensions: { sessionId: string; update: unknown }[]
  mark(): number
  updates(from?: number): AcpSessionUpdate[]
  waitForIdle(
    from?: number,
    running?: Promise<{ unbound: readonly ClassifiedError[] }>
  ): Promise<AcpSessionUpdate[]>
  waitForUpdate(
    predicate: (update: AcpSessionUpdate) => boolean,
    from?: number
  ): Promise<AcpSessionUpdate>
}

function createRecorder(): AcpRecorder {
  const notifications: AcpUpdateSessionNotification[] = []
  const extensions: { sessionId: string; update: unknown }[] = []
  const client: AcpTestClient = {
    update: (notification) => {
      notifications.push(notification)
    },
    extension: (notification) => {
      extensions.push(notification)
    }
  }
  const updates = (from = 0): AcpSessionUpdate[] =>
    notifications.slice(from).map((notification) => notification.update)
  const isTurnClosing = (update: AcpSessionUpdate): boolean =>
    update.sessionUpdate === 'state_update' &&
    update.state === 'idle' &&
    update.stopReason !== undefined
  return {
    client,
    notifications,
    extensions,
    mark: () => notifications.length,
    updates,
    waitForIdle: async (from = 0, running) => {
      let settled = false
      const done = running?.then(
        () => {
          settled = true
        },
        () => {
          settled = true
        }
      )
      await vi.waitFor(() => {
        if (!settled && !updates(from).some(isTurnClosing)) {
          throw new Error('Waiting for ACP state_update idle')
        }
      })
      if (settled) await done
      const slice = updates(from)
      const end = slice.findIndex(isTurnClosing)
      return end >= 0 ? slice.slice(0, end + 1) : slice
    },
    waitForUpdate: async (predicate, from = 0) => {
      let found: AcpSessionUpdate | undefined
      await vi.waitFor(() => {
        found = updates(from).find(predicate)
        if (!found) throw new Error('Waiting for matching ACP update')
      })
      return found!
    }
  }
}

const isEnded = (update: AcpSessionUpdate): boolean =>
  update.sessionUpdate === 'state_update' &&
  update.state === 'idle' &&
  update.stopReason === 'end_turn'

const isAborted = (update: AcpSessionUpdate): boolean =>
  update.sessionUpdate === 'state_update' &&
  update.state === 'idle' &&
  update.stopReason === 'cancelled'

const isErrorUpdate = (update: AcpSessionUpdate): boolean =>
  update.sessionUpdate === 'state_update' &&
  update.state === 'idle' &&
  (update.stopReason === 'error' ||
    Boolean((update._meta as Record<string, unknown> | undefined)?.[OO_ERROR_META]))

const errorMessages = (
  updates: AcpSessionUpdate[],
  unbound: readonly ClassifiedError[] = []
): string[] => [
  ...updates
    .filter((u) => u.sessionUpdate === 'state_update')
    .flatMap((u) => {
      const meta = (u._meta as Record<string, unknown> | undefined)?.[OO_ERROR_META] as
        { message?: string } | undefined
      return meta?.message ? [meta.message] : []
    }),
  ...unbound.map((e) => e.message)
]

const messageText = (update: AcpSessionUpdate): string =>
  update.sessionUpdate === 'agent_message'
    ? (update.content ?? []).map((block) => (block.type === 'text' ? block.text : '')).join('')
    : ''

interface StartupFixture {
  adapter: OpenCodeAdapter
  requests: Request[]
  releases: ReturnType<typeof vi.fn>
  streams: { controller: ReadableStreamDefaultController<Uint8Array>; closed: boolean }[]
  setConfig(read?: (request: Request) => Promise<Response>): void
  setCommands(read?: (request: Request) => Promise<Response>): void
  setProviders(read?: (request: Request) => Promise<Response>): void
  send(text: string, cwd?: string): { live: LiveTurn; rec: AcpRecorder }
}

function fixture(): StartupFixture {
  const requests: Request[] = []
  const releases = vi.fn()
  const streams: { controller: ReadableStreamDefaultController<Uint8Array>; closed: boolean }[] = []
  let nextID = 0
  let configRead: ((request: Request) => Promise<Response>) | undefined
  let commandRead: ((request: Request) => Promise<Response>) | undefined
  let providerRead: ((request: Request) => Promise<Response>) | undefined
  const emit = (directory: string, payload: Event): void => {
    for (const stream of streams)
      if (!stream.closed)
        stream.controller.enqueue(
          new TextEncoder().encode(`data: ${JSON.stringify({ directory, payload })}\n\n`)
        )
  }
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    requests.push(request.clone())
    const url = new URL(request.url)
    const directory = url.searchParams.get('directory') ?? 'C:/work'
    if (url.pathname === '/global/event') {
      let owned: (typeof streams)[number]
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            owned = { controller, closed: false }
            streams.push(owned)
            controller.enqueue(
              new TextEncoder().encode(
                `data: ${JSON.stringify({ payload: event('server.connected', {}) })}\n\n`
              )
            )
          },
          cancel() {
            owned.closed = true
          }
        }),
        { headers: { 'content-type': 'text/event-stream' } }
      )
    }
    if (url.pathname === '/config') return configRead ? configRead(request) : jsonResponse({})
    if (url.pathname === '/instance/dispose') {
      emit(directory, event('server.instance.disposed', { directory }))
      return jsonResponse(true)
    }
    if (url.pathname === '/mcp') return jsonResponse({})
    if (url.pathname === '/agent') return jsonResponse([{ name: 'build', mode: 'primary' }])
    if (url.pathname === '/provider')
      return providerRead
        ? providerRead(request)
        : jsonResponse({ all: [], connected: [], default: {} })
    if (url.pathname === '/command')
      return commandRead
        ? commandRead(request)
        : jsonResponse([{ name: 'native:review', hints: [] }])
    if (url.pathname === '/session' && request.method === 'POST')
      return jsonResponse({ id: `s${++nextID}` })
    if (/\/(prompt_async|command)$/.test(url.pathname)) {
      const body = await request.json()
      const sessionID = url.pathname.split('/')[2]
      const answer = assistantMessage(sessionID, body.messageID, `a-${body.messageID}`)
      // A matching session/message from another directory must never reach this transcript.
      emit('C:/foreign', event('message.updated', { sessionID, info: answer }))
      emit(
        'C:/foreign',
        event('message.part.updated', {
          sessionID,
          time: 1,
          part: textPart('Foreign secret', {
            id: `foreign-${body.messageID}`,
            sessionID,
            messageID: answer.id
          })
        })
      )
      emit(directory, event('message.updated', { sessionID, info: answer }))
      emit(
        directory,
        event('message.part.updated', {
          sessionID,
          time: 2,
          part: textPart(`Reply ${sessionID}`, {
            id: `text-${body.messageID}`,
            sessionID,
            messageID: answer.id,
            time: { start: 1, end: 2 }
          })
        })
      )
      emit(directory, event('session.idle', { sessionID }))
      return new Response(null, { status: 204 })
    }
    if (url.pathname.endsWith('/abort')) return jsonResponse(true)
    throw new Error(`Unexpected request ${url.pathname}`)
  }
  const adapter = new OpenCodeAdapter(
    {
      retireAll: () => {},
      listModels: async () => [],
      acquire: async () => ({
        url: 'http://owned-startup.test',
        headers: { Authorization: 'Basic startup' },
        release: releases
      }),
      installed: async () => ({ installed: true, version: '1.17.19' }),
      close: vi.fn()
    },
    fetchImpl
  )
  return {
    adapter,
    requests,
    releases,
    streams,
    setConfig: (read?: typeof configRead) => {
      configRead = read
    },
    setCommands: (read?: typeof commandRead) => {
      commandRead = read
    },
    setProviders: (read) => {
      providerRead = read
    },
    send: (text: string, cwd = 'C:/work') => {
      const rec = createRecorder()
      const live = connectAcp(
        adapter.sendMessage({
          sessionId: null,
          text,
          cwd,
          extensions: { skills: [] }
        }),
        rec.client
      )
      return { live, rec }
    }
  }
}

async function close(
  live: LiveTurn,
  running: Promise<{ unbound: readonly ClassifiedError[] }>
): Promise<void> {
  live.close()
  await running.catch(() => undefined)
}

describe('Desktop-style OpenCode startup through the real SDK', () => {
  it('reuses draft preparation for a selected-agent first prompt while provider metadata is stalled', async () => {
    const f = fixture()
    const gate = Promise.withResolvers<void>()
    f.setProviders(async () => {
      await gate.promise
      return jsonResponse({ all: [] })
    })
    const preview = await f.adapter.prepareComposer({ cwd: 'C:/work' })
    const models = expect(preview.read('models', new AbortController().signal)).rejects.toThrow(
      '종료'
    )
    expect(await preview.read('agents', new AbortController().signal)).toEqual([{ name: 'build' }])
    expect(f.requests.map((r) => new URL(r.url).pathname)).toEqual(['/provider', '/agent'])
    const rec = createRecorder()
    const live = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        cwd: 'C:/work',
        text: 'use selected agent',
        harnessAgent: 'build',
        extensions: { skills: [] }
      }),
      rec.client
    )
    const running = live.run()
    try {
      expect((await rec.waitForIdle(0, running)).some(isEnded)).toBe(true)
      const request = f.requests.find((r) => new URL(r.url).pathname.endsWith('/prompt_async'))!
      expect(await request.json()).toMatchObject({ agent: 'build' })
      await preview.release()
      expect(f.requests.some((r) => new URL(r.url).pathname === '/instance/dispose')).toBe(false)
      expect(f.requests.filter((r) => new URL(r.url).pathname === '/agent')).toHaveLength(1)
      expect(f.requests.filter((r) => new URL(r.url).pathname === '/provider')).toHaveLength(1)
    } finally {
      gate.resolve()
      await models
      await preview.release()
      await close(live, running)
      f.adapter.close()
    }
  })
  it('connects global events before project readiness and submits a normal first prompt while commands are still loading', async () => {
    const f = fixture()
    const project = Promise.withResolvers<void>()
    const commands = Promise.withResolvers<void>()
    let commandSignal: AbortSignal | undefined
    f.setConfig(async () => {
      await project.promise
      return jsonResponse({})
    })
    f.setCommands(async (request) => {
      commandSignal = request.signal
      await commands.promise
      return jsonResponse([])
    })
    const { live, rec } = f.send('First ordinary input')
    const running = live.run()
    const pending = rec.waitForIdle(0, running)
    try {
      await vi.waitFor(() =>
        expect(f.requests.some((request) => new URL(request.url).pathname === '/config')).toBe(true)
      )
      expect(f.requests.map((request) => new URL(request.url).pathname)).toEqual([
        '/global/event',
        '/agent',
        '/provider',
        '/config'
      ])
      project.resolve()
      const updates = await pending
      expect(commandSignal).toBeDefined()
      expect(commandSignal!.aborted).toBe(false)
      expect(updates.some(isEnded)).toBe(true)
      expect(updates.some(isErrorUpdate)).toBe(false)
      expect(JSON.stringify(updates)).not.toContain('Foreign secret')
      const paths = f.requests.map((request) => new URL(request.url).pathname)
      expect(paths.indexOf('/config')).toBeLessThan(paths.indexOf('/session'))
      expect(paths.indexOf('/session')).toBeLessThan(paths.indexOf('/session/s1/prompt_async'))
    } finally {
      project.resolve()
      commands.resolve()
      await close(live, running)
      f.adapter.close()
    }
  })

  it('shares one subscription and bootstrap for many first sessions and preserves the remaining owner after close', async () => {
    const f = fixture()
    const entries = Array.from({ length: 8 }, (_, index) => f.send(`Input ${index}`))
    const runs = entries.map(({ live }) => live.run())
    try {
      const frames = await Promise.all(
        entries.map(({ rec }, index) => rec.waitForIdle(0, runs[index]))
      )
      for (let index = 0; index < frames.length; index++) {
        expect(frames[index].some(isEnded)).toBe(true)
        expect(JSON.stringify(frames[index])).not.toContain('Foreign secret')
        const text = frames[index].map(messageText).join('')
        expect(text).toBe(`Reply s${index + 1}`)
      }
      const paths = f.requests.map((request) => new URL(request.url).pathname)
      for (const path of ['/global/event', '/config', '/command', '/agent', '/provider'])
        expect(paths.filter((value) => value === path)).toHaveLength(1)
      expect(paths.filter((value) => value === '/session')).toHaveLength(8)
      await close(entries[0].live, runs[0])
      expect(f.streams[0].closed).toBe(false)
      const from = entries[1].rec.mark()
      await entries[1].live.pushTurn!({ text: '/native:review exact args' })
      const next = await entries[1].rec.waitForIdle(from, runs[1])
      expect(next.some(isEnded)).toBe(true)
      const sent = f.requests.filter(
        (request) => new URL(request.url).pathname.endsWith('/command') && request.method === 'POST'
      )
      expect(sent).toHaveLength(1)
      expect(await sent[0].json()).toMatchObject({
        command: 'native:review',
        arguments: 'exact args'
      })
      expect(
        f.requests.filter((request) => new URL(request.url).pathname === '/command')
      ).toHaveLength(1)
    } finally {
      await Promise.all(entries.map(({ live }, index) => close(live, runs[index])))
      try {
        expect(f.streams.every((stream) => stream.closed)).toBe(false)
      } finally {
        f.adapter.close()
      }
    }
    await vi.waitFor(() => expect(f.streams.every((stream) => stream.closed)).toBe(true))
    expect(f.releases).toHaveBeenCalledTimes(8)
  })

  it('closes the shared event transport on adapter shutdown while channel owners still exist', async () => {
    const f = fixture()
    const entries = [f.send('One'), f.send('Two')]
    const runs = entries.map(({ live }) => live.run())
    try {
      await Promise.all(entries.map(({ rec }, index) => rec.waitForIdle(0, runs[index])))
      expect(f.streams[0].closed).toBe(false)
      const marks = entries.map(({ rec }) => rec.mark())
      f.adapter.close()
      const results = await Promise.all(runs)
      for (let index = 0; index < entries.length; index++) {
        const ended = entries[index].rec.updates(marks[index])
        expect(ended.some(isErrorUpdate) || results[index].unbound.length > 0).toBe(true)
      }
      expect(f.streams[0].closed).toBe(true)
      expect(f.requests.filter((request) => request.url.includes('/prompt_async'))).toHaveLength(2)
    } finally {
      await Promise.all(entries.map(({ live }, index) => close(live, runs[index])))
      f.adapter.close()
    }
  })

  it('waits for directory command readiness on the first slash input without creating a second query', async () => {
    const f = fixture()
    const gate = Promise.withResolvers<void>()
    f.setCommands(async () => {
      await gate.promise
      return jsonResponse([{ name: 'native:review', hints: [] }])
    })
    const { live, rec } = f.send('/native:review first argument')
    const running = live.run()
    const pending = rec.waitForIdle(0, running)
    try {
      await vi.waitFor(() =>
        expect(f.requests.some((request) => new URL(request.url).pathname === '/command')).toBe(
          true
        )
      )
      expect(
        f.requests.some(
          (request) =>
            request.url.includes('/prompt_async') || /\/session\/[^/]+\/command/.test(request.url)
        )
      ).toBe(false)
      gate.resolve()
      expect((await pending).some(isEnded)).toBe(true)
      const sent = f.requests.filter(
        (request) => request.method === 'POST' && new URL(request.url).pathname.endsWith('/command')
      )
      expect(sent).toHaveLength(1)
      expect(await sent[0].json()).toMatchObject({
        command: 'native:review',
        arguments: 'first argument'
      })
      expect(
        f.requests.filter((request) => new URL(request.url).pathname === '/command')
      ).toHaveLength(1)
    } finally {
      gate.resolve()
      await close(live, running)
      f.adapter.close()
    }
  })

  it('uses refreshed native inventory for the next slash input without another command query', async () => {
    const f = fixture()
    const { live, rec } = f.send('/native:review first')
    const running = live.run()
    try {
      await rec.waitForIdle(0, running)
      f.setCommands(async () => jsonResponse([{ name: 'native:fresh', hints: [] }]))
      const inventory = await live.nativeResources!()
      expect(inventory.commands?.map((command) => command.name)).toEqual(['native:fresh'])
      const from = rec.mark()
      expect(await live.pushTurn!({ text: '/native:fresh next args' })).toEqual({
        kind: 'accepted'
      })
      expect((await rec.waitForIdle(from, running)).some(isEnded)).toBe(true)
      const commands = f.requests.filter(
        (request) => request.method === 'POST' && new URL(request.url).pathname.endsWith('/command')
      )
      expect(commands).toHaveLength(2)
      expect(await commands[1].json()).toMatchObject({
        command: 'native:fresh',
        arguments: 'next args'
      })
      expect(
        f.requests.filter((request) => new URL(request.url).pathname === '/command')
      ).toHaveLength(2)
      expect(f.requests.some((request) => request.url.includes('/prompt_async'))).toBe(false)
    } finally {
      await close(live, running)
      f.adapter.close()
    }
  })

  it('reports project preparation failure distinctly and allows an explicit new attempt', async () => {
    const f = fixture()
    f.setConfig(async () => jsonResponse({ private: 'private body' }, 503))
    const { live, rec } = f.send('/native:review')
    const running = live.run()
    try {
      const result = await running
      const messages = errorMessages(rec.updates(), result.unbound)
      expect(messages.some((message) => message.includes('프로젝트 준비'))).toBe(true)
      expect(JSON.stringify(messages)).not.toContain('private body')
      expect(f.requests.some((request) => request.method === 'POST')).toBe(false)
    } finally {
      await close(live, running)
    }
    f.setConfig()
    const retry = f.send('Explicit retry')
    const nextRun = retry.live.run()
    try {
      expect((await retry.rec.waitForIdle(0, nextRun)).some(isEnded)).toBe(true)
      expect(f.requests.filter((request) => request.url.includes('/prompt_async'))).toHaveLength(1)
      expect(f.streams).toHaveLength(1)
      expect(
        f.requests.filter((request) => new URL(request.url).pathname === '/config')
      ).toHaveLength(2)
    } finally {
      await close(retry.live, nextRun)
      f.adapter.close()
    }
  })
})

describe('wait phases', () => {
  function waitPhaseFixture(
    options: {
      onPrompt?: (ctx: {
        directory: string
        sessionID: string
        messageID: string
        emit: (directory: string, payload: Event) => void
      }) => void
    } = {}
  ): {
    adapter: OpenCodeAdapter
    requests: Request[]
    emit: (directory: string, payload: Event) => void
  } {
    let cold = true
    let nextID = 0
    const requests: Request[] = []
    const streams: { controller: ReadableStreamDefaultController<Uint8Array>; closed: boolean }[] =
      []
    const emit = (directory: string, payload: Event): void => {
      for (const stream of streams)
        if (!stream.closed)
          stream.controller.enqueue(
            new TextEncoder().encode(`data: ${JSON.stringify({ directory, payload })}\n\n`)
          )
    }
    const fetchImpl: typeof fetch = async (input, init) => {
      const request = new Request(input, init)
      requests.push(request.clone())
      const url = new URL(request.url)
      const directory = url.searchParams.get('directory') ?? 'C:/work'
      if (url.pathname === '/global/event') {
        let owned: (typeof streams)[number]
        return new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              owned = { controller, closed: false }
              streams.push(owned)
              controller.enqueue(
                new TextEncoder().encode(
                  `data: ${JSON.stringify({ payload: event('server.connected', {}) })}\n\n`
                )
              )
            },
            cancel() {
              owned.closed = true
            }
          }),
          { headers: { 'content-type': 'text/event-stream' } }
        )
      }
      if (url.pathname === '/config') return jsonResponse({})
      if (url.pathname === '/instance/dispose') {
        emit(directory, event('server.instance.disposed', { directory }))
        return jsonResponse(true)
      }
      if (url.pathname === '/mcp') return jsonResponse({})
      if (url.pathname === '/agent') return jsonResponse([{ name: 'build', mode: 'primary' }])
      if (url.pathname === '/provider') return jsonResponse({ all: [], connected: [], default: {} })
      if (url.pathname === '/command') return jsonResponse([{ name: 'native:review', hints: [] }])
      if (url.pathname === '/session' && request.method === 'POST')
        return jsonResponse({ id: `s${++nextID}` })
      if (/\/(prompt_async|command)$/.test(url.pathname)) {
        const body = await request.json()
        const sessionID = url.pathname.split('/')[2]
        const messageID = body.messageID ?? 'cmd-1'
        if (options.onPrompt) {
          options.onPrompt({ directory, sessionID, messageID, emit })
        } else {
          const answer = assistantMessage(sessionID, messageID, `a-${messageID}`)
          emit(directory, event('message.updated', { sessionID, info: answer }))
          emit(
            directory,
            event('message.part.updated', {
              sessionID,
              time: 2,
              part: textPart(`Reply ${sessionID}`, {
                id: `text-${messageID}`,
                sessionID,
                messageID: answer.id,
                time: { start: 1, end: 2 }
              })
            })
          )
          emit(directory, event('session.idle', { sessionID }))
        }
        return new Response(null, { status: 204 })
      }
      if (url.pathname.endsWith('/abort')) return jsonResponse(true)
      throw new Error(`Unexpected request ${url.pathname}`)
    }
    const adapter = new OpenCodeAdapter(
      {
        retireAll: () => {},
        listModels: async () => [],
        acquire: async (_config, _env, _cwd, observer) => {
          if (cold) {
            cold = false
            observer?.serverStarting?.()
          }
          return {
            url: 'http://owned-waitphase.test',
            headers: { Authorization: 'Basic waitphase' },
            release: vi.fn()
          }
        },
        installed: async () => ({ installed: true, version: '1.17.19' }),
        close: vi.fn()
      },
      fetchImpl
    )
    return { adapter, requests, emit }
  }

  it('I1/I2/I3: cold turn emits 7 items, warm turn omits server, and pushTurn emits [mcp, send, model, null]', async () => {
    const f = waitPhaseFixture()
    const coldPhases: Array<ChatWaitPhase | null> = []
    const warmPhases: Array<ChatWaitPhase | null> = []
    const rec1 = createRecorder()
    const live1 = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: 'Cold turn',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => coldPhases.push(phase)
      }),
      rec1.client
    )
    const run1 = live1.run()
    try {
      await rec1.waitForIdle(0, run1)
      expect(coldPhases).toEqual([
        { kind: 'server' },
        { kind: 'project' },
        { kind: 'mcp' },
        { kind: 'session' },
        { kind: 'send' },
        { kind: 'model' },
        null
      ])
    } finally {
      await close(live1, run1)
    }

    // I2: warm server, new session -> [project, mcp, session, send, model, null]
    const rec2 = createRecorder()
    const live2 = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: 'Warm turn',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => warmPhases.push(phase)
      }),
      rec2.client
    )
    const run2 = live2.run()
    try {
      await rec2.waitForIdle(0, run2)
      expect(warmPhases).toEqual([
        { kind: 'project' },
        { kind: 'mcp' },
        { kind: 'session' },
        { kind: 'send' },
        { kind: 'model' },
        null
      ])

      // I3: pushTurn on same channel -> second segment is [mcp, send, model, null]
      warmPhases.length = 0
      const from = rec2.mark()
      await live2.pushTurn!({ text: 'Continuation turn' })
      await rec2.waitForIdle(from, run2)
      expect(warmPhases).toEqual([{ kind: 'mcp' }, { kind: 'send' }, { kind: 'model' }, null])
    } finally {
      await close(live2, run2)
      f.adapter.close()
    }
  })

  it('I11: clears the wait phase before publishing model output while the response stays open', async () => {
    const f = waitPhaseFixture({
      onPrompt: ({ directory, sessionID, messageID, emit }) => {
        const answer = assistantMessage(sessionID, messageID, `a-${messageID}`)
        emit(directory, event('message.updated', { sessionID, info: answer }))
        emit(
          directory,
          event('message.part.updated', {
            sessionID,
            time: 2,
            part: textPart('Still streaming', {
              id: `text-${messageID}`,
              sessionID,
              messageID: answer.id
            })
          })
        )
      }
    })
    const phases: Array<ChatWaitPhase | null> = []
    const rec = createRecorder()
    const live = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: 'Stream without finishing',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => phases.push(phase)
      }),
      rec.client
    )
    const running = live.run()
    try {
      await rec.waitForUpdate((update) => update.sessionUpdate === 'agent_message_chunk')
      expect(rec.updates().some(isEnded)).toBe(false)
      expect(phases).toContainEqual({ kind: 'model' })
      expect(phases.at(-1)).toBeNull()
    } finally {
      await close(live, running)
      f.adapter.close()
    }
  })

  it('I4: surfaces [..., model, {retry,1}, model, null] when prompt emits retry(1) then busy before text', async () => {
    const f = waitPhaseFixture({
      onPrompt: ({ directory, sessionID, messageID, emit }) => {
        emit(
          directory,
          event('session.status', {
            sessionID,
            status: { type: 'retry', attempt: 1, message: 'rate limit', next: 1000 }
          })
        )
        emit(
          directory,
          event('session.status', {
            sessionID,
            status: { type: 'busy' }
          })
        )
        const answer = assistantMessage(sessionID, messageID, `a-${messageID}`)
        emit(directory, event('message.updated', { sessionID, info: answer }))
        emit(
          directory,
          event('message.part.updated', {
            sessionID,
            time: 1,
            part: textPart('First chunk', {
              id: `text-${messageID}`,
              sessionID,
              messageID: answer.id,
              time: { start: 1, end: 2 }
            })
          })
        )
        emit(directory, event('session.idle', { sessionID }))
      }
    })
    const phases: Array<ChatWaitPhase | null> = []
    const rec = createRecorder()
    const live = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: 'Retry then output',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => phases.push(phase)
      }),
      rec.client
    )
    const running = live.run()
    try {
      await rec.waitForIdle(0, running)
      expect(phases).toEqual([
        { kind: 'server' },
        { kind: 'project' },
        { kind: 'mcp' },
        { kind: 'session' },
        { kind: 'send' },
        { kind: 'model' },
        { kind: 'retry', attempt: 1 },
        { kind: 'model' },
        null
      ])
    } finally {
      await close(live, running)
      f.adapter.close()
    }
  })

  it('I5/I6: clears waitPhase with null on /config 500 error (I5) and on live.close() during /config gate (I6)', async () => {
    // I5: /config returns 500 -> error event + trailing null
    const fErr = fixture()
    fErr.setConfig(async () => jsonResponse({ message: 'fail' }, 500))
    const errPhases: Array<ChatWaitPhase | null> = []
    const recErr = createRecorder()
    const liveErr = connectAcp(
      fErr.adapter.sendMessage({
        sessionId: null,
        text: 'Config error',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => errPhases.push(phase)
      }),
      recErr.client
    )
    const runErr = liveErr.run()
    try {
      const result = await runErr
      expect(recErr.updates().some(isErrorUpdate) || result.unbound.length > 0).toBe(true)
      expect(errPhases.at(-1)).toBeNull()
    } finally {
      await close(liveErr, runErr)
      fErr.adapter.close()
    }

    // I6: live.close() while gated on /config -> trailing null
    const fClose = fixture()
    const configGate = Promise.withResolvers<void>()
    fClose.setConfig(async () => {
      await configGate.promise
      return jsonResponse({})
    })
    const closePhases: Array<ChatWaitPhase | null> = []
    const recClose = createRecorder()
    const liveClose = connectAcp(
      fClose.adapter.sendMessage({
        sessionId: null,
        text: 'Close during config',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => closePhases.push(phase)
      }),
      recClose.client
    )
    const runClose = liveClose.run()
    try {
      await vi.waitFor(() => expect(closePhases).toContainEqual({ kind: 'project' }))
      liveClose.close()
      configGate.resolve()
      await runClose
      await vi.waitFor(() => expect(closePhases.at(-1)).toBeNull())
    } finally {
      configGate.resolve()
      await close(liveClose, runClose)
      fClose.adapter.close()
    }
  })

  it('I7: clears waitPhase with null via finally when root session.error returns early from event loop', async () => {
    const f = waitPhaseFixture({
      onPrompt: ({ directory, sessionID, emit }) => {
        emit(
          directory,
          event('session.error', {
            sessionID,
            error: {
              name: 'ProviderAuthError',
              data: { providerID: 'provider-1', message: 'invalid key' }
            }
          })
        )
      }
    })
    const phases: Array<ChatWaitPhase | null> = []
    const rec = createRecorder()
    const live = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: 'Terminal error',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => phases.push(phase)
      }),
      rec.client
    )
    const running = live.run()
    try {
      const updates = await rec.waitForIdle(0, running)
      expect(updates.some(isErrorUpdate)).toBe(true)
      await vi.waitFor(() => expect(phases.at(-1)).toBeNull())
    } finally {
      await close(live, running)
      f.adapter.close()
    }
  })

  it('I8: clears waitPhase with null on finish branch when interrupted before output while channel stays open', async () => {
    const f = waitPhaseFixture({
      onPrompt: () => {}
    })
    const phases: Array<ChatWaitPhase | null> = []
    const rec = createRecorder()
    const live = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: 'Interrupt before output',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => phases.push(phase)
      }),
      rec.client
    )
    const running = live.run()
    try {
      await vi.waitFor(() => expect(phases).toContainEqual({ kind: 'model' }))
      await live.interrupt()
      f.emit('C:/work', event('session.idle', { sessionID: 's1' }))
      const updates = await rec.waitForIdle(0, running)
      expect(updates.some(isAborted)).toBe(true)
      expect(phases.at(-1)).toBeNull()
    } finally {
      await close(live, running)
      f.adapter.close()
    }
  })

  it('I9: slash command turn emits [server, project, mcp, session, send, model, null] with 1 /command POST and 0 /prompt_async', async () => {
    const f = waitPhaseFixture()
    const phases: Array<ChatWaitPhase | null> = []
    const rec = createRecorder()
    const live = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: '/native:review now',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => phases.push(phase)
      }),
      rec.client
    )
    const running = live.run()
    try {
      await rec.waitForIdle(0, running)
      expect(phases).toEqual([
        { kind: 'server' },
        { kind: 'project' },
        { kind: 'mcp' },
        { kind: 'session' },
        { kind: 'send' },
        { kind: 'model' },
        null
      ])
      expect(
        f.requests.filter(
          (req) => req.method === 'POST' && new URL(req.url).pathname === '/session/s1/command'
        )
      ).toHaveLength(1)
      expect(
        f.requests.filter((req) => new URL(req.url).pathname.endsWith('/prompt_async'))
      ).toHaveLength(0)
    } finally {
      await close(live, running)
      f.adapter.close()
    }
  })

  it('I10: ignores child session retry status and emits the same 7-item sequence as I1', async () => {
    const f = waitPhaseFixture({
      onPrompt: ({ directory, sessionID, messageID, emit }) => {
        emit(
          directory,
          event('session.status', {
            sessionID: 'child-1',
            status: { type: 'retry', attempt: 1, message: 'subagent retry', next: 500 }
          })
        )
        const answer = assistantMessage(sessionID, messageID, `a-${messageID}`)
        emit(directory, event('message.updated', { sessionID, info: answer }))
        emit(
          directory,
          event('message.part.updated', {
            sessionID,
            time: 1,
            part: textPart('Root output', {
              id: `text-${messageID}`,
              sessionID,
              messageID: answer.id,
              time: { start: 1, end: 2 }
            })
          })
        )
        emit(directory, event('session.idle', { sessionID }))
      }
    })
    const phases: Array<ChatWaitPhase | null> = []
    const rec = createRecorder()
    const live = connectAcp(
      f.adapter.sendMessage({
        sessionId: null,
        text: 'Child retry ignored',
        cwd: 'C:/work',
        extensions: { skills: [] },
        onWaitPhase: (phase) => phases.push(phase)
      }),
      rec.client
    )
    const running = live.run()
    try {
      await rec.waitForIdle(0, running)
      expect(phases.some((p) => p?.kind === 'retry')).toBe(false)
      expect(phases).toEqual([
        { kind: 'server' },
        { kind: 'project' },
        { kind: 'mcp' },
        { kind: 'session' },
        { kind: 'send' },
        { kind: 'model' },
        null
      ])
    } finally {
      await close(live, running)
      f.adapter.close()
    }
  })
})

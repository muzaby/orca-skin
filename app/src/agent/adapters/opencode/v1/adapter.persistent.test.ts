import type { Event } from '@opencode-ai/sdk/v2'
import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { reportError } from '../../../../node/infra/error-report'
import { setRootLogger } from '../../../../node/infra/log/registry'
import type { AcpSessionUpdate, AcpUpdateSessionNotification } from '../../../../shared/acp/v2'
import type { ClassifiedError } from '../../../../shared/ipc'
import type { TurnRequest } from '../../common/turn'
import type { LiveTurn } from '../../../../node/adapters/common/types'
import { OO_ERROR_META } from '../../common/acp-oo-meta'
import { OpenCodeAdapter } from './adapter'
import {
  assistantMessage,
  editTool,
  openCodeEvent as event,
  jsonResponse,
  textPart
} from './adapter.testfixture'
import { openCodePluginId } from '../../../../node/adapters/opencode/v1/plugin-installation'
import { OpenCodeSessionContexts } from './session-context'
import { scaleMs } from '../../../../../scripts/test-time.mjs'
import { acpApprovalClient } from '../../common/acp-requests.testfixture'
import {
  connectAcp,
  type AcpTestClient,
  type ConnectedTurn
} from '../../common/acp-connection.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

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
    }
  }
}

const isEnded = (update: AcpSessionUpdate): boolean =>
  update.sessionUpdate === 'state_update' &&
  update.state === 'idle' &&
  update.stopReason === 'end_turn'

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

const userMessageText = (update: AcpSessionUpdate): string | undefined =>
  update.sessionUpdate === 'user_message' && update.content?.[0]?.type === 'text'
    ? update.content[0].text
    : undefined

function fixture(overrides: Partial<TurnRequest> = {}): {
  adapter: OpenCodeAdapter
  live: ConnectedTurn
  rec: AcpRecorder
  requests: Request[]
  emit: (value: Event) => void
  reply: (id: string) => void
  setPrompt: (callback: (body: Record<string, unknown>) => Promise<void | Response>) => void
  failAbort: () => void
  setComposer: (agents: unknown[], models: Record<string, unknown>) => void
  holdComposer: (gate: Promise<void>) => void
  setCommandRead: (read: (request: Request) => Promise<Response>) => void
  setEventRead: (read?: () => Response | Promise<Response>) => void
  failEvent: (error: Error) => void
  setCommands: (
    commands: {
      name: string
      description?: string
      source?: 'command' | 'mcp' | 'skill'
      hints: string[]
    }[]
  ) => void
} {
  const requests: Request[] = []
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined
  let closed = false
  let rejectAbort = false
  let composer: { agents: unknown[]; models: Record<string, unknown> } | undefined
  let composerGate: Promise<void> | undefined
  let commandRead: ((request: Request) => Promise<Response>) | undefined
  let eventRead: (() => Response | Promise<Response>) | undefined
  let commands: {
    name: string
    description?: string
    source?: 'command' | 'mcp' | 'skill'
    hints: string[]
  }[] = []
  const emit = (value: Event): void => {
    if (!closed)
      stream?.enqueue(
        new TextEncoder().encode(
          `data: ${JSON.stringify({ directory: overrides.cwd ?? 'C:/work', payload: value })}\n\n`
        )
      )
  }
  const reply = (id: string): void => {
    emit(event('message.updated', { sessionID: 's1', info: assistantMessage('s1', id, `a-${id}`) }))
    emit(
      event('message.part.updated', {
        sessionID: 's1',
        time: 2,
        part: textPart('Done', { id: `p-${id}`, messageID: `a-${id}`, time: { start: 1, end: 2 } })
      })
    )
    emit(event('session.idle', { sessionID: 's1' }))
  }
  let prompt = async (body: Record<string, unknown>): Promise<void | Response> => {
    reply(body.messageID as string)
  }
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    requests.push(request.clone())
    const path = new URL(request.url).pathname
    if (path === '/instance/dispose') {
      emit(event('server.instance.disposed', { directory: overrides.cwd ?? 'C:/work' }))
      return jsonResponse(true)
    }
    if (path === '/session' && request.method === 'POST') return jsonResponse({ id: 'replacement' })
    if (path === '/mcp') return jsonResponse({ native: { status: 'connected' } })
    if (path === '/config') return jsonResponse({ plugin: ['@native/plugin@1'] })
    if (path === '/command') return commandRead ? commandRead(request) : jsonResponse(commands)
    if ((path === '/agent' || path === '/provider') && composer) {
      await composerGate
      return jsonResponse(
        path === '/agent'
          ? composer.agents
          : { all: [{ id: 'plugin', models: composer.models }], connected: ['plugin'], default: {} }
      )
    }
    if (path === '/skill')
      return jsonResponse(
        commands
          .filter((c) => c.source === 'skill')
          .map((c) => ({
            name: c.name,
            description: c.description,
            location: join(overrides.cwd ?? 'C:/B', '.opencode', 'skills', c.name, 'SKILL.md'),
            content: ''
          }))
      )
    if (path.endsWith('/message') && request.method === 'POST')
      return jsonResponse({ info: {}, parts: [] })
    if (path === '/global/event') {
      if (eventRead) return eventRead()
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            closed = false
            stream = controller
            emit(event('server.connected', {}))
          },
          cancel() {
            closed = true
          }
        }),
        { headers: { 'content-type': 'text/event-stream' } }
      )
    }
    if (path.endsWith('/prompt_async') || path.endsWith('/command')) {
      const response = await prompt(await request.json())
      return response ?? new Response(null, { status: 204 })
    }
    if (path.endsWith('/abort')) {
      if (rejectAbort) return jsonResponse({ error: 'private provider failure' }, 500)
      emit(event('session.idle', { sessionID: 's1' }))
      return jsonResponse(true)
    }
    if (/\/(reply|reject)$/.test(path)) return jsonResponse(true)
    throw new Error(`Unexpected request: ${path}`)
  }
  const adapter = new OpenCodeAdapter(
    {
      retireAll: () => {},
      listModels: async () => [],
      acquire: async () => ({ url: 'http://fixture.test', headers: {} }),
      installed: async () => ({ installed: true, version: '1.19.0' }),
      close: () => {}
    },
    fetchImpl
  )
  const rec = createRecorder()
  const { requestApproval, ...restOverrides } = overrides
  return {
    adapter,
    rec,
    live: connectAcp(
      adapter.sendMessage({
        sessionId: 's1',
        cwd: 'C:/work',
        text: 'First',
        promptUuid: 'first',
        extensions: { skills: [] },
        ...restOverrides
      }),
      requestApproval ? acpApprovalClient(requestApproval, rec.client) : rec.client
    ),
    requests,
    emit,
    reply,
    setPrompt: (callback) => {
      prompt = callback
    },
    failAbort: () => {
      rejectAbort = true
    },
    setComposer: (agents, models) => {
      composer = { agents, models }
    },
    holdComposer: (gate) => {
      composerGate = gate
    },
    setCommandRead: (read) => {
      commandRead = read
    },
    setEventRead: (read) => {
      eventRead = read
    },
    failEvent: (error) => stream?.error(error),
    setCommands: (value) => {
      commands = value
    }
  }
}

async function dispose(
  live: LiveTurn,
  running?: Promise<{ unbound: readonly ClassifiedError[] }>
): Promise<void> {
  live.close()
  await running?.catch(() => undefined)
}

async function abortableGate(gate: Promise<void>, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  let onAbort: () => void = () => undefined
  try {
    await Promise.race([
      gate,
      new Promise<never>((_, reject) => {
        onAbort = () => reject(signal.reason)
        signal.addEventListener('abort', onAbort, { once: true })
      })
    ])
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
}

describe('OpenCode persistent SDK channel', () => {
  it.each(['prompt', 'command'] as const)(
    'traces prompt acceptance assistant start and first part in order for %s',
    async (kind) => {
      const debug = vi.fn()
      const logger = { debug, info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: () => logger }
      setRootLogger(logger)
      const f = fixture(kind === 'command' ? { text: '/native:trace' } : {})
      f.setCommands([{ name: 'native:trace', hints: [] }])
      const running = f.live.run()
      try {
        let prompt: Record<string, unknown> | undefined
        f.setPrompt(async (body) => {
          prompt = body
        })
        const completed = f.rec.waitForIdle(0, running)
        await vi.waitFor(() =>
          expect(
            debug.mock.calls.filter(([name]) => name.includes('.turn.')).map(([name]) => name)
          ).toEqual(['opencode.retention.turn.prompt-accepted'])
        )
        expect(
          f.requests.filter(
            (request) =>
              new URL(request.url).pathname.endsWith(
                kind === 'command' ? '/command' : '/prompt_async'
              ) && request.method === 'POST'
          )
        ).toHaveLength(1)
        f.emit(
          event('message.updated', {
            sessionID: 'elsewhere',
            info: assistantMessage('elsewhere', prompt!.messageID as string, 'foreign')
          })
        )
        f.reply(prompt!.messageID as string)
        f.reply(prompt!.messageID as string)
        await completed
        const rows = debug.mock.calls.filter(([name]) => name.includes('.turn.'))
        expect(rows.map(([name]) => name)).toEqual([
          'opencode.retention.turn.prompt-accepted',
          'opencode.retention.turn.assistant-created',
          'opencode.retention.turn.first-part'
        ])
        expect(new Set(rows.map(([, data]) => data.turn)).size).toBe(1)
        expect(rows.every(([, data]) => data.ms >= 0)).toBe(true)
        expect(JSON.stringify(rows)).not.toMatch(/foreign|s1|First/)
      } finally {
        await dispose(f.live, running)
        f.adapter.close()
        setRootLogger(null)
      }
    }
  )
  it(
    'waits beyond the menu deadline for native command dispatch without submitting twice',
    async () => {
      const f = fixture({ text: '/native:slow exact argument' })
      const gate = Promise.withResolvers<void>()
      const reads: AbortSignal[] = []
      f.setCommandRead(async (request) => {
        reads.push(request.signal)
        await abortableGate(gate.promise, request.signal)
        return jsonResponse([{ name: 'native:slow', hints: ['query'], source: 'command' }])
      })
      const running = f.live.run()
      const receiving = f.rec.waitForIdle(0, running)
      try {
        await vi.waitFor(() => expect(reads).toHaveLength(1))
        const menu = f.live.nativeResources!()
        await vi.waitFor(() => expect(reads).toHaveLength(2))
        // Use the real AbortSignal.timeout clock used by the installed SDK transport.
        await new Promise((resolve) => setTimeout(resolve, 2700))
        expect(reads[0]!.aborted).toBe(false)
        expect(reads[1]!.aborted).toBe(true)
        gate.resolve()
        const updates = await receiving
        expect(updates.some(isErrorUpdate)).toBe(false)
        expect((await menu).commands).toBeUndefined()
        const sent = f.requests.filter(
          (request) =>
            request.method === 'POST' && new URL(request.url).pathname.endsWith('/command')
        )
        expect(sent).toHaveLength(1)
        expect(await sent[0]!.json()).toMatchObject({
          command: 'native:slow',
          arguments: 'exact argument'
        })
        expect(f.requests.some((request) => request.url.includes('/prompt_async'))).toBe(false)
      } finally {
        gate.resolve()
        await dispose(f.live, running)
      }
    },
    scaleMs(10_000)
  )

  it('fails command preparation safely before acceptance without aborting or submitting a prompt', async () => {
    const f = fixture({ text: '/native:slow' })
    f.setCommandRead(async () => {
      throw new DOMException('secret preparation body', 'TimeoutError')
    })
    const running = f.live.run()
    try {
      const result = await running
      const updates = f.rec.updates()
      const messages = errorMessages(updates, result.unbound)
      expect(messages.some((message) => message.includes('명령 목록 준비 시간이 초과'))).toBe(true)
      expect(JSON.stringify(messages)).not.toContain('secret preparation')
      expect(updates.some((value) => value.sessionUpdate === 'user_message')).toBe(false)
      expect(f.requests.some((request) => request.method === 'POST')).toBe(false)
    } finally {
      await dispose(f.live, running)
    }
  })

  it('detaches canceled command preparation without accepting input or aborting retained shared work', async () => {
    const f = fixture({ text: '/native:slow' })
    const gate = Promise.withResolvers<void>()
    let readSignal: AbortSignal | undefined
    f.setCommandRead(async (request) => {
      readSignal = request.signal
      await abortableGate(gate.promise, request.signal)
      return jsonResponse([{ name: 'native:slow', hints: [] }])
    })
    const running = f.live.run()
    try {
      await vi.waitFor(() => expect(readSignal).toBeDefined())
      f.live.close()
      gate.resolve()
      await running
      expect(readSignal!.aborted).toBe(false)
      expect(
        f.requests
          .filter((request) => request.method === 'POST')
          .map((request) => new URL(request.url).pathname)
      ).toEqual([])
    } finally {
      gate.resolve()
      await dispose(f.live, running)
    }
  })

  it('retries explicitly after an SDK SSE HTTP failure without replaying the failed input', async () => {
    const f = fixture()
    f.setEventRead(() => jsonResponse({ private: 'secret response body' }, 503))
    const failedRun = f.live.run()
    try {
      const result = await failedRun
      const messages = errorMessages(f.rec.updates(), result.unbound)
      expect(messages.some((message) => message.includes('HTTP 503'))).toBe(true)
      expect(JSON.stringify(messages)).not.toContain('secret response')
      expect(f.requests.some((request) => request.url.includes('/prompt_async'))).toBe(false)
    } finally {
      await dispose(f.live, failedRun)
    }
    f.setEventRead()
    const retryRec = createRecorder()
    const retry = connectAcp(
      f.adapter.sendMessage({
        sessionId: 's1',
        cwd: 'C:/work',
        text: 'Explicit retry',
        extensions: { skills: [] }
      }),
      retryRec.client
    )
    const retryRun = retry.run()
    try {
      const updates = await retryRec.waitForIdle(0, retryRun)
      expect(updates.some(isEnded)).toBe(true)
      expect(updates.some(isErrorUpdate)).toBe(false)
      const prompts = f.requests.filter((request) => request.url.includes('/prompt_async'))
      expect(prompts).toHaveLength(1)
      expect(await prompts[0]!.json()).toMatchObject({
        parts: [{ type: 'text', text: 'Explicit retry' }]
      })
      expect(
        f.requests.filter((request) => new URL(request.url).pathname === '/global/event')
      ).toHaveLength(2)
    } finally {
      await dispose(retry, retryRun)
    }
  })

  it.each(['timeout', 'empty'] as const)(
    'reports an initial %s SSE failure before submission',
    async (kind) => {
      const f = fixture()
      f.setEventRead(() => {
        if (kind === 'timeout') throw new DOMException('secret transport details', 'TimeoutError')
        return new Response('', { headers: { 'content-type': 'text/event-stream' } })
      })
      const running = f.live.run()
      try {
        const result = await running
        const messages = errorMessages(f.rec.updates(), result.unbound)
        expect(
          messages.some((message) =>
            message.includes(kind === 'timeout' ? '시간이 초과' : '스트림이 종료')
          )
        ).toBe(true)
        expect(JSON.stringify(messages)).not.toContain('secret transport')
        expect(f.requests.some((request) => request.method === 'POST')).toBe(false)
      } finally {
        await dispose(f.live, running)
      }
    }
  )

  it('preserves a safe stream failure after the initial connection without resubmitting', async () => {
    const f = fixture()
    f.setPrompt(async () => {})
    const running = f.live.run()
    try {
      await vi.waitFor(() =>
        expect(f.requests.some((request) => request.url.includes('/prompt_async'))).toBe(true)
      )
      f.failEvent(new TypeError('secret transport URL'))
      const result = await running
      const messages = errorMessages(f.rec.updates(), result.unbound)
      expect(messages.some((message) => message.includes('이벤트 스트림 연결에 실패'))).toBe(true)
      expect(JSON.stringify(messages)).not.toContain('secret transport')
      expect(f.requests.filter((request) => request.url.includes('/prompt_async'))).toHaveLength(1)
    } finally {
      await dispose(f.live, running)
    }
  })

  it('discards menu metadata that finishes after the channel closes', async () => {
    const f = fixture()
    const gate = Promise.withResolvers<void>()
    f.setComposer([{ name: 'late-agent', mode: 'primary' }], {})
    f.holdComposer(gate.promise)
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      const pending = f.live.nativeResources!()
      f.live.close()
      gate.resolve()
      expect(await pending).toEqual({ state: 'disconnected', items: [] })
      expect(await f.live.nativeResources!()).toEqual({ state: 'disconnected', items: [] })
    } finally {
      gate.resolve()
      await dispose(f.live, running)
    }
  })

  it('passes a live plugin agent and drops its removed variant on the next prompt', async () => {
    const f = fixture({
      model: 'plugin/model',
      harnessAgent: 'plugin-review',
      modelVariant: 'deep'
    })
    f.setComposer(
      [
        { name: 'plugin-review', mode: 'primary' },
        { name: 'private', mode: 'subagent' }
      ],
      { model: { id: 'model', variants: { deep: {} } } }
    )
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      let prompts = f.requests.filter((r) => new URL(r.url).pathname.endsWith('/prompt_async'))
      expect(await prompts[0].json()).toMatchObject({ agent: 'plugin-review', variant: 'deep' })
      f.setComposer([{ name: 'plugin-revised', mode: 'all' }], {
        model: { id: 'model', variants: {} }
      })
      const preparation = await f.adapter.prepareComposer({ cwd: 'C:/work' })
      await Promise.all([
        preparation.read('agents', new AbortController().signal, true),
        preparation.read('models', new AbortController().signal, true)
      ])
      await preparation.release()
      expect((await f.live.nativeResources!()).composer).toEqual({
        agents: [{ name: 'plugin-revised' }],
        models: [{ id: 'plugin/model', variants: [] }]
      })
      const second = f.rec.mark()
      await f.live.pushTurn!({ text: 'next' })
      await f.rec.waitForIdle(second, running)
      prompts = f.requests.filter((r) => new URL(r.url).pathname.endsWith('/prompt_async'))
      const body = await prompts[1].json()
      expect(body).not.toHaveProperty('agent')
      expect(body).not.toHaveProperty('variant')
      await f.live.acp.setConfigOption({
        sessionId: 's',
        configId: 'agent',
        type: 'id',
        value: 'plugin-revised'
      })
      const third = f.rec.mark()
      await f.live.pushTurn!({ text: 'updated agent' })
      await f.rec.waitForIdle(third, running)
      prompts = f.requests.filter((r) => new URL(r.url).pathname.endsWith('/prompt_async'))
      expect(await prompts[2].json()).toMatchObject({ agent: 'plugin-revised' })
    } finally {
      await dispose(f.live, running)
    }
  })

  it('does not wait for menu metadata before sending a default prompt', async () => {
    const f = fixture()
    f.setComposer([], {})
    let release!: () => void
    f.holdComposer(
      new Promise<void>((resolve) => {
        release = resolve
      })
    )
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      expect(f.requests.some((r) => new URL(r.url).pathname.endsWith('/prompt_async'))).toBe(true)
    } finally {
      release()
      await dispose(f.live, running)
    }
  })

  it('dispatches a real native slash command while its HTTP response is pending and retains context and files', async () => {
    const approve = vi.fn(async () => ({ behavior: 'deny' as const }))
    const f = fixture({
      text: '/docs:search find auth',
      model: 'plugin/model-B',
      harnessAgent: 'reviewer',
      modelVariant: 'deep',
      requestApproval: approve,
      extensions: { skills: [], systemPromptAppend: 'session policy B' },
      attachmentTexts: [
        {
          id: 'file-B',
          sourceKind: 'dialog',
          path: 'C:/work/a.txt',
          name: 'a.txt',
          mimeType: 'text/plain'
        }
      ]
    })
    f.setCommands([
      { name: 'docs:search', source: 'mcp', description: 'Search docs', hints: ['query'] }
    ])
    f.setComposer([{ name: 'reviewer', mode: 'primary' }], {
      'model-B': { id: 'model-B', variants: { deep: {} } }
    })
    let finish!: () => void
    f.setPrompt(async (body) => {
      f.emit(
        event('permission.asked', {
          id: 'command-approval',
          sessionID: 's1',
          permission: 'read',
          patterns: [],
          always: [],
          metadata: {}
        })
      )
      f.reply(body.messageID as string)
      await new Promise<void>((resolve) => {
        finish = resolve
      })
    })
    const running = f.live.run()
    try {
      const updates = await f.rec.waitForIdle(0, running)
      expect(updates.some(isEnded)).toBe(true)
      const request = f.requests.find(
        (item) => new URL(item.url).pathname.endsWith('/command') && item.method === 'POST'
      )!
      expect(await request.json()).toMatchObject({
        command: 'docs:search',
        arguments: 'find auth',
        model: 'plugin/model-B',
        agent: 'reviewer',
        variant: 'deep',
        parts: [{ filename: 'a.txt', type: 'file' }]
      })
      const context = f.requests.find((item) => new URL(item.url).pathname.endsWith('/message'))!
      expect(await context.json()).toMatchObject({
        noReply: true,
        parts: [{ text: 'session policy B', synthetic: true }]
      })
      await vi.waitFor(() =>
        expect(f.requests.some((item) => item.url.includes('/command-approval/reply'))).toBe(true)
      )
      expect(approve).toHaveBeenCalledOnce()
      expect((await f.live.nativeResources!()).commands).toEqual([
        {
          name: 'docs:search',
          source: 'mcp',
          description: 'Search docs',
          argumentHint: 'query',
          skill: false
        }
      ])
      expect(f.requests.some((item) => item.url.includes('prompt_async'))).toBe(false)
    } finally {
      finish?.()
      await dispose(f.live, running)
    }
  })

  it('surfaces a rejected command and ignores a previous command error after a later submission', async () => {
    const f = fixture({ text: '/native:review' })
    f.setCommands([{ name: 'native:review', hints: [] }])
    let fail!: () => void
    f.setPrompt(async (body) => {
      f.reply(body.messageID as string)
      return new Promise<Response>((resolve) => {
        fail = () => resolve(jsonResponse({ error: 'failed' }, 500))
      })
    })
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      f.setPrompt(async (body) => {
        f.reply(body.messageID as string)
      })
      const second = f.rec.mark()
      await f.live.pushTurn!({ text: 'Next regular input' })
      fail()
      expect((await f.rec.waitForIdle(second, running)).at(-1)).toMatchObject({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'end_turn'
      })
      expect((await f.live.nativeResources!()).state).toBe('connected')
    } finally {
      await dispose(f.live, running)
    }

    const rejected = fixture({ text: '/native:review' })
    rejected.setCommands([{ name: 'native:review', hints: [] }])
    rejected.setPrompt(async () => jsonResponse({ error: 'failed' }, 500))
    const rejectedRun = rejected.live.run()
    try {
      await vi.waitFor(() =>
        expect(
          rejected.requests.some((item) => item.method === 'POST' && item.url.includes('/command'))
        ).toBe(true)
      )
      rejected.emit(event('server.connected', {}))
      const updates = await rejected.rec.waitForIdle(0, rejectedRun)
      const result = await rejectedRun.catch(() => ({ unbound: [] as readonly ClassifiedError[] }))
      expect(updates.some(isErrorUpdate) || result.unbound.length > 0).toBe(true)
    } finally {
      await dispose(rejected.live, rejectedRun)
    }
  })

  it('sends an unknown slash through the ordinary prompt path', async () => {
    const f = fixture({ text: '/unknown keep me' })
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      const prompt = f.requests.find((item) => item.url.includes('prompt_async'))!
      expect(await prompt.json()).toMatchObject({ parts: [{ text: '/unknown keep me' }] })
    } finally {
      await dispose(f.live, running)
    }
  })
  it('carries the selected engine model limit through the channel into telemetry', async () => {
    const f = fixture({
      providerSettings: {
        providerKey: 'engine',
        provider: 'provider-1',
        sourceRevision: 'r',
        settings: {
          provider: { 'provider-1': { models: { 'model-1': { limit: { context: 54321 } } } } }
        }
      }
    })
    const running = f.live.run()
    try {
      const updates = await f.rec.waitForIdle(0, running)
      expect(updates.find((update) => update.sessionUpdate === 'usage_update')).toMatchObject({
        sessionUpdate: 'usage_update',
        size: 54321,
        used: 19
      })
    } finally {
      await dispose(f.live, running)
    }
  })
  it('creates a replacement native session without trying to reuse an expired server identity', async () => {
    const f = fixture()
    try {
      expect(await f.adapter.recoverSession({ sessionId: 'expired', cwd: 'C:/work' })).toEqual({
        sessionId: 'replacement',
        freshStart: false
      })
      const request = f.requests.find((request) => new URL(request.url).pathname === '/session')!
      expect(new URL(request.url).searchParams.get('directory')).toBe('C:/work')
      expect(await request.json()).toEqual({
        permission: [{ permission: '*', pattern: '*', action: 'ask' }]
      })
    } finally {
      f.live.close()
    }
  })
  it('sends archived context only to the model and routes the replacement native session to the existing Orcinus orca transcript', async () => {
    const onPrompt = vi.fn()
    const f = fixture({
      sessionId: 'orcinus-orca-archive',
      nativeSessionId: 's1',
      recovery: { history: 'archived conversation', freshStart: false, onPrompt }
    })
    f.setPrompt(async (body) => {
      const id = body.messageID as string
      f.emit(
        event('message.updated', {
          sessionID: 's1',
          info: {
            id,
            sessionID: 's1',
            role: 'user',
            time: { created: 1 },
            agent: 'build',
            model: { providerID: 'p', modelID: 'm' }
          }
        })
      )
      f.reply(id)
    })
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      const request = f.requests.find((req) => req.url.includes('/prompt_async'))!
      const body = await request.json()
      expect(new URL(request.url).pathname).toBe('/session/s1/prompt_async')
      expect(body.parts[0].text).toContain('archived conversation')
      expect(body.parts[0].text).toMatch(/First$/)
      expect(onPrompt).toHaveBeenCalledWith(body.messageID)
      const echoed = f.rec.notifications.find(
        (notification) => notification.update.sessionUpdate === 'user_message'
      )!
      expect(echoed.sessionId).toBe('orcinus-orca-archive')
      expect(echoed.update).toMatchObject({
        sessionUpdate: 'user_message',
        messageId: body.messageID
      })
      expect(userMessageText(echoed.update)).toBe('First')
      expect(
        f.rec.notifications.every(
          (notification) => notification.sessionId === 'orcinus-orca-archive'
        )
      ).toBe(true)
      f.setPrompt(async (next) => f.reply(next.messageID as string))
      const second = f.rec.mark()
      await f.live.pushTurn!({ text: 'Later', promptUuid: 'later' })
      await f.rec.waitForIdle(second, running)
      expect(
        (await f.requests.filter((req) => req.url.includes('/prompt_async'))[1].json()).parts[0]
          .text
      ).toBe('Later')
      expect(onPrompt).toHaveBeenCalledTimes(1)
    } finally {
      await dispose(f.live, running)
    }
  })
  it('subscribes once before initial and subsequent prompts', async () => {
    const f = fixture()
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      const second = f.rec.mark()
      let secondId = ''
      f.setPrompt(async (body) => {
        secondId = body.messageID as string
        f.emit(
          event('message.updated', {
            sessionID: 's1',
            info: {
              id: secondId,
              sessionID: 's1',
              role: 'user',
              time: { created: 1 },
              agent: 'build',
              model: { providerID: 'p', modelID: 'm' }
            }
          })
        )
        f.reply(secondId)
      })
      expect(await f.live.pushTurn!({ text: 'Second', promptUuid: 'second' })).toEqual({
        kind: 'accepted'
      })
      await f.rec.waitForIdle(second, running)
      const next = f.rec.notifications.slice(second)
      const echoed = next.find(
        (notification) => notification.update.sessionUpdate === 'user_message'
      )!
      expect(echoed.sessionId).toBe('s1')
      expect(echoed.update).toMatchObject({
        sessionUpdate: 'user_message',
        messageId: secondId
      })
      expect(userMessageText(echoed.update)).toBe('Second')
      expect(f.requests.map((request) => new URL(request.url).pathname)).toEqual([
        '/global/event',
        '/agent',
        '/provider',
        '/config',
        '/command',
        '/session/s1/prompt_async',
        '/session/s1/prompt_async'
      ])
    } finally {
      await dispose(f.live, running)
    }
  })

  it('publishes the accepted echo before an early SSE reply while the HTTP response is pending', async () => {
    const f = fixture()
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      let release: (() => void) | undefined
      let secondId = ''
      f.setPrompt(async (body) => {
        secondId = body.messageID as string
        f.emit(
          event('message.updated', {
            sessionID: 's1',
            info: {
              id: secondId,
              sessionID: 's1',
              role: 'user',
              time: { created: 1 },
              agent: 'build',
              model: { providerID: 'p', modelID: 'm' }
            }
          })
        )
        f.reply(secondId)
        await new Promise<void>((resolve) => {
          release = resolve
        })
      })
      const second = f.rec.mark()
      const submission = f.live.pushTurn!({ text: 'Second', promptUuid: 'second' })
      await vi.waitFor(() => expect(release).toBeDefined())
      release!()
      await submission
      const updates = await f.rec.waitForIdle(second, running)
      const firstNotification = f.rec.notifications[second]!
      expect(firstNotification.sessionId).toBe('s1')
      expect(firstNotification.update).toMatchObject({
        sessionUpdate: 'user_message',
        messageId: secondId
      })
      expect(userMessageText(firstNotification.update)).toBe('Second')
      expect(updates.at(-1)).toMatchObject({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'end_turn'
      })
      expect(updates.filter((value) => value.sessionUpdate === 'agent_message')).toHaveLength(1)
    } finally {
      await dispose(f.live, running)
    }
  })

  it('retires a rejected warm submission before another adapter input can be accepted', async () => {
    const f = fixture()
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      const second = f.rec.mark()
      f.setPrompt(async (body) => {
        f.reply(body.messageID as string)
        return jsonResponse({ error: 'Provider rejected this prompt.' }, 503)
      })
      await expect(
        f.live.pushTurn!({ text: 'Rejected', promptUuid: 'rejected' })
      ).rejects.toBeDefined()
      expect(await f.live.pushTurn!({ text: 'Later', promptUuid: 'later' })).toEqual({
        kind: 'rejectedBeforeAccept',
        reason: 'stream_closed'
      })
      await running
      expect(f.rec.updates(second)).toEqual([])
      expect(
        f.requests.filter((request) => new URL(request.url).pathname.endsWith('/prompt_async'))
      ).toHaveLength(2)
    } finally {
      await dispose(f.live, running)
    }
  })

  it('preserves owned reception on interrupt and retires stale channel callbacks', async () => {
    const f = fixture()
    const running = f.live.run()
    f.setPrompt(async () => {})
    const first = f.rec.waitForIdle(0, running)
    await vi.waitFor(() =>
      expect(f.requests.some((request) => request.url.includes('prompt_async'))).toBe(true)
    )
    await f.live.interrupt()
    expect((await first).at(-1)).toMatchObject({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'cancelled'
    })
    f.setPrompt(async (body) => {
      f.reply(body.messageID as string)
    })
    const second = f.rec.mark()
    await f.live.pushTurn!({ text: 'Next' })
    expect((await f.rec.waitForIdle(second, running)).at(-1)).toMatchObject({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'end_turn'
    })
    await dispose(f.live, running)
    expect(await f.live.pushTurn!({ text: 'Stale' })).toEqual({
      kind: 'rejectedBeforeAccept',
      reason: 'stream_closed'
    })
    expect(f.requests.filter((request) => request.url.includes('prompt_async'))).toHaveLength(2)
  })

  it('keeps child approvals independent from interrupted root frames', async () => {
    const seen: { signal: AbortSignal; resolve: (value: { behavior: 'deny' }) => void }[] = []
    const f = fixture({
      requestApproval: async (_action, signal) =>
        new Promise((resolve) => {
          seen.push({ signal: signal!, resolve })
        })
    })
    const running = f.live.run()
    f.setPrompt(async (body) => {
      f.emit(
        event('message.updated', {
          sessionID: 's1',
          info: assistantMessage('s1', body.messageID as string)
        })
      )
      f.emit(
        event('message.part.updated', {
          sessionID: 's1',
          time: 1,
          part: editTool({
            tool: 'task',
            state: {
              status: 'running',
              input: {},
              metadata: { sessionId: 'child', background: true },
              time: { start: 1 }
            }
          })
        })
      )
      for (const id of ['s1', 'child'])
        f.emit(
          event('permission.asked', {
            id: `approval-${id}`,
            sessionID: id,
            permission: 'read',
            patterns: [],
            always: [],
            metadata: {}
          })
        )
    })
    const first = f.rec.waitForIdle(0, running)
    await vi.waitFor(() => expect(seen).toHaveLength(2))
    await f.live.interrupt()
    await first
    expect(seen[0].signal.aborted).toBe(true)
    expect(seen[1].signal.aborted).toBe(false)
    seen[0].resolve({ behavior: 'deny' })
    seen[1].resolve({ behavior: 'deny' })
    await vi.waitFor(() =>
      expect(f.requests.some((request) => request.url.includes('/approval-child/reply'))).toBe(true)
    )
    expect(f.requests.some((request) => request.url.includes('/approval-s1/reply'))).toBe(false)
    await dispose(f.live, running)
  })

  it('reads the current root approval scope on a subsequent frame', async () => {
    let current = new AbortController()
    const seen: AbortSignal[] = []
    const f = fixture({
      getMainApprovalSignal: () => current.signal,
      requestApproval: async (_action, signal) => {
        seen.push(signal!)
        return { behavior: 'deny' }
      }
    })
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      current.abort()
      current = new AbortController()
      f.setPrompt(async (body) => {
        f.emit(
          event('permission.asked', {
            id: 'next-frame',
            sessionID: 's1',
            permission: 'read',
            patterns: [],
            always: [],
            metadata: {}
          })
        )
        f.reply(body.messageID as string)
      })
      const second = f.rec.mark()
      await f.live.pushTurn!({ text: 'Next' })
      await f.rec.waitForIdle(second, running)
      await vi.waitFor(() =>
        expect(f.requests.some((request) => request.url.includes('/next-frame/reply'))).toBe(true)
      )
      expect(seen).toHaveLength(1)
      expect(seen[0].aborted).toBe(false)
    } finally {
      await dispose(f.live, running)
    }
  })

  it('reports a rejected client lease release once without exposing its error', async () => {
    vi.mocked(reportError).mockClear()
    const original = OpenCodeSessionContexts.prototype.acquire
    const acquire = vi
      .spyOn(OpenCodeSessionContexts.prototype, 'acquire')
      .mockImplementation(async function (this: OpenCodeSessionContexts, ...args) {
        const lease = await original.apply(this, args)
        return {
          ...lease,
          release: async () => {
            await lease.release()
            throw new Error('PRIVATE_RELEASE_DETAIL')
          }
        }
      })
    const f = fixture()
    const running = f.live.run()
    try {
      await f.rec.waitForIdle(0, running)
      await dispose(f.live, running)
      f.live.close()
      await vi.waitFor(() => expect(reportError).toHaveBeenCalledOnce())
      expect(reportError).toHaveBeenCalledWith({
        event: 'opencode.instance.dispose.failed',
        scope: 'engine',
        title: 'engineInternal',
        level: 'warn',
        detail: 'OpenCode 프로젝트 정리를 완료하지 못했습니다. 새 연결로 다시 시작해 주세요.'
      })
      expect(JSON.stringify(vi.mocked(reportError).mock.calls)).not.toContain(
        'PRIVATE_RELEASE_DETAIL'
      )
    } finally {
      await dispose(f.live, running)
      f.adapter.close()
      acquire.mockRestore()
    }
  })

  it('closes owned subscriptions once and reports uncertain abort failures', async () => {
    vi.mocked(reportError).mockClear()
    const f = fixture()
    f.setPrompt(async () => {})
    const running = f.live.run()
    await vi.waitFor(() =>
      expect(f.requests.some((request) => request.url.includes('prompt_async'))).toBe(true)
    )
    f.failAbort()
    f.live.close()
    f.live.close()
    await running
    expect(f.requests.filter((request) => request.url.includes('/abort'))).toHaveLength(1)
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'opencode.channel.abort.failed',
        error: undefined,
        detail: null,
        data: { provider: 'opencode', failedCount: 1 }
      })
    )
  })
})

it('exposes native resources from the live channel client and its directory without mutations', async () => {
  const cwd = resolve('C:/native-B')
  const f = fixture({ cwd })
  const running = f.live.run()
  try {
    expect(await f.live.nativeResources?.()).toEqual({ state: 'disconnected', items: [] })
    await f.rec.waitForIdle(0, running)
    const beforeResources = f.requests.length
    expect(await f.live.nativeResources?.()).toEqual({
      state: 'connected',
      generation: f.live.providerGeneration,
      commands: [],
      partial: true,
      items: [
        {
          id: 'native',
          name: 'native',
          kind: 'mcp',
          status: 'connected',
          enabled: true,
          canToggle: false
        },
        {
          id: openCodePluginId('@native/plugin@1'),
          name: '@native/plugin@1',
          kind: 'plugin',
          status: 'configured',
          controlReason: 'OpenCode SDK에서 플러그인 실행 상태를 확인하거나 전환할 수 없습니다.',
          enabled: true,
          canToggle: false
        }
      ]
    })
    const requests = f.requests
      .slice(beforeResources)
      .filter((request) => ['/mcp', '/config'].includes(new URL(request.url).pathname))
    expect(requests).toHaveLength(2)
    for (const request of requests) {
      expect(new URL(request.url).searchParams.get('directory')).toBe(cwd)
      expect(request.method).toBe('GET')
    }
  } finally {
    await dispose(f.live, running)
  }
  expect(await f.live.nativeResources?.()).toEqual({ state: 'disconnected', items: [] })
})

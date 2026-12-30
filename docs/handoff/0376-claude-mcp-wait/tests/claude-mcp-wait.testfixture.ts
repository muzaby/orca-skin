// 0376 — 실제 번들 Claude CLI에 가짜 모델과 가짜 MCP를 붙인다. 가짜 MCP는 실제로 뜨는 stdio 프로세스이고, 시험이 정한
// 때에 연결되거나 죽는다. 대화는 앱과 같은 SessionRuntime으로 한다. 보호 시험의 토대라 구현자가 고치지 않는다.
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
import type { NativeResource } from '../../src/shared/native-resources'
import { scaleMs } from '../test-time.mjs'

/** `ready` 바로 연결된다 · `held` 뜨지만 대답하지 않는다(나중에 `ready`로 바꾸면 그때 연결된다) · `dead` 죽는다 */
export type McpMode = 'ready' | 'held' | 'dead'

export interface ModelRequest {
  at: number
  /** 마지막 사용자 입력 */
  prompt: string
  /** 모델에 보인 MCP의 이름 */
  servers: string[]
  /** 대화 전체 */
  history: string
}
export interface Reply {
  text?: string
  tool?: { name: string; input?: Record<string, unknown> }
}
export type Model = (request: ModelRequest, turn: number) => Reply | Promise<Reply>

const FAKE_MCP = `
const { appendFileSync, readFileSync } = require('node:fs')
const { createInterface } = require('node:readline')
const [name, folder] = process.argv.slice(2)
const mode = () => { try { return readFileSync(folder + '/' + name + '.mode', 'utf8') } catch { return 'held' } }
appendFileSync(folder + '/' + name + '.log', 'start\\n')
if (mode() === 'dead') process.exit(1)
const send = (value) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...value }) + '\\n')
const answer = ({ id, method, params }) => {
  if (id === undefined) return
  if (method === 'initialize')
    return send({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name, version: '1' } } })
  if (method === 'tools/list')
    return send({ id, result: { tools: [{ name: 'look', description: 'Look with ' + name, inputSchema: { type: 'object', properties: {} } }] } })
  if (method === 'tools/call') return send({ id, result: { content: [{ type: 'text', text: name + ' answered' }] } })
  send({ id, result: {} })
}
const waiting = []
let ready = mode() === 'ready'
createInterface({ input: process.stdin }).on('line', (line) => (ready ? answer(JSON.parse(line)) : waiting.push(JSON.parse(line)))).on('close', () => process.exit(0))
setInterval(() => {
  const now = mode()
  if (now === 'dead') process.exit(1)
  if (ready || now !== 'ready') return
  ready = true
  for (const message of waiting.splice(0)) answer(message)
}, 20)
`

/** 그 MCP의 도구를 부르는 응답 */
export const look = (name: string): Reply => ({
  tool: { name: `mcp__plugin_orcinus-orca_${name}__look` }
})

export const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

export async function until<T>(
  read: () => T | Promise<T>,
  what: string
): Promise<NonNullable<Awaited<T>>> {
  const end = Date.now() + scaleMs(40_000)
  for (;;) {
    const value = await read()
    if (value) return value as NonNullable<Awaited<T>>
    if (Date.now() > end) throw new Error(`기다리다 끝났다: ${what}`)
    await pause(20)
  }
}

function send(response: ServerResponse, id: string, model: string, reply: Reply): void {
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const emit = (type: string, data: object): boolean =>
    response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
  const usage = { input_tokens: 5, output_tokens: 0 }
  emit('message_start', {
    message: {
      id,
      type: 'message',
      role: 'assistant',
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage
    }
  })
  const block = reply.tool
    ? { type: 'tool_use', id: `toolu_${id}`, name: reply.tool.name, input: {} }
    : { type: 'text', text: '' }
  emit('content_block_start', { index: 0, content_block: block })
  emit('content_block_delta', {
    index: 0,
    delta: reply.tool
      ? { type: 'input_json_delta', partial_json: JSON.stringify(reply.tool.input ?? {}) }
      : { type: 'text_delta', text: reply.text ?? 'ok' }
  })
  emit('content_block_stop', { index: 0 })
  const stop_reason = reply.tool ? 'tool_use' : 'end_turn'
  emit('message_delta', {
    delta: { stop_reason, stop_sequence: null },
    usage: { output_tokens: 3 }
  })
  emit('message_stop', {})
  response.end()
}

interface Message {
  role: string
  content: string | { type: string; text?: string }[]
}
const textOf = (message: Message | undefined): string =>
  typeof message?.content === 'string'
    ? message.content
    : (message?.content ?? []).map((block) => block.text ?? '').join('\n')

/** 앱이 만든 MCP 이름의 앞부분 */
const MANAGED = 'plugin:orcinus-orca:'
const nameOf = (tool: string): string => tool.split('__')[1].replace(/^plugin_orcinus-orca_/, '')

export interface Answer {
  /** 질문을 보내고 첫 모델 요청이 올 때까지(ms) */
  waited: number
  requests: ModelRequest[]
}

export interface Chat {
  ask(text: string, model?: Model): Promise<Answer>
  /** 멈춤 단추 */
  stop(): void
  /** MCP의 지금 상태 */
  status(name: string): Promise<NativeResource['status'] | undefined>
  /** CLI를 띄운 횟수 */
  readonly spawns: number
  readonly sessionId: string | null
  readonly runtime: SessionRuntime
  close(): void
}

export interface Computer {
  cwd: string
  env: Record<string, string>
  adapter: ClaudeAdapter
  /** 앱에서 켜고 끈다 */
  choose(names: readonly string[], enabled: boolean): void
  set(name: string, mode: McpMode): void
  /** 그 MCP의 프로세스가 뜬 횟수 */
  starts(name: string): number
  chat(): Chat
  dispose(): Promise<void>
}

/**
 * `servers`는 사용자가 앱에 더한 MCP, `own`은 사용자의 `~/.claude.json`에 있는 MCP, `project`는 작업 폴더의 `.mcp.json`에
 * 있는 MCP다. 앞의 둘은 앱에서 켠 채로 시작한다. 차례가 곧 CLI가 띄우는 차례다.
 */
export async function computer(setup: {
  servers?: Record<string, McpMode>
  own?: Record<string, McpMode>
  project?: Record<string, McpMode>
  env?: Record<string, string>
}): Promise<Computer> {
  const root = realpathSync.native(await mkdtemp(join(tmpdir(), 'oo-0376-')))
  const home = join(root, 'home', '.claude')
  const cwd = join(root, 'project')
  const folder = join(root, 'mcp')
  const bundle = join(root, 'bundle')
  for (const path of [home, cwd, folder, join(bundle, '.claude-plugin')])
    await mkdir(path, { recursive: true })
  const script = join(folder, 'fake-mcp.cjs')
  await writeFile(script, FAKE_MCP)
  const set = (name: string, mode: McpMode): void =>
    writeFileSync(join(folder, `${name}.mode`), mode)
  const configs = (
    servers: Record<string, McpMode> = {}
  ): Record<string, { command: string; args: string[] }> =>
    Object.fromEntries(
      Object.entries(servers).map(([name, mode]) => {
        set(name, mode)
        return [name, { command: process.execPath, args: [script, name, folder] }]
      })
    )
  const users = configs(setup.servers)
  const own = configs(setup.own)
  const json = (path: string, value: unknown): Promise<void> =>
    writeFile(path, JSON.stringify(value))
  await json(join(bundle, '.claude-plugin', 'plugin.json'), {
    name: 'orcinus-orca',
    version: '1.0.0',
    description: 'app'
  })
  await json(join(bundle, '.mcp.json'), { mcpServers: users })
  await json(join(home, '.claude.json'), { mcpServers: own })
  if (setup.project) await json(join(cwd, '.mcp.json'), { mcpServers: configs(setup.project) })
  // 기본 권한 모드는 모델이 판정해 가짜 모델로는 셸이 막힌다. 모드를 요청으로 주면 root에서 CLI가 뜨지 않는다.
  await mkdir(join(cwd, '.claude'))
  await json(join(cwd, '.claude', 'settings.json'), { permissions: { defaultMode: 'default' } })

  const models = new Map<string, { model: Model; requests: ModelRequest[] }>()
  let count = 0
  const server = createServer((request, response) => {
    void (async () => {
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(Buffer.from(chunk as Uint8Array))
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as {
        model?: string
        stream?: boolean
        messages?: Message[]
        tools?: { name: string }[]
      }
      const id = `msg_${++count}`
      if (!request.url?.split('?')[0].endsWith('/v1/messages') || !body.stream) {
        const content = [{ type: 'text', text: 'ok' }]
        const usage = { input_tokens: 1, output_tokens: 1 }
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(
          JSON.stringify({
            id,
            type: 'message',
            role: 'assistant',
            model: body.model,
            content,
            stop_reason: 'end_turn',
            stop_sequence: null,
            usage,
            input_tokens: 1
          })
        )
        return
      }
      const messages = body.messages ?? []
      const history = JSON.stringify(messages)
      const prompts = messages.filter(({ role }) => role === 'user').map(textOf)
      // 이 요청이 속한 질문 — 대화에 가장 나중에 나온 것
      const [prompt, turn] =
        [...models].filter(([text]) => prompts.some((given) => given.includes(text))).at(-1) ?? []
      const seen: ModelRequest = {
        at: Date.now(),
        prompt: prompt ?? '',
        servers: [
          ...new Set(
            (body.tools ?? [])
              .map(({ name }) => name)
              .filter((name) => name.startsWith('mcp__'))
              .map(nameOf)
          )
        ],
        history
      }
      turn?.requests.push(seen)
      const reply = turn ? await turn.model(seen, turn.requests.length) : {}
      send(response, id, String(body.model), reply)
    })().catch(() => response.destroy())
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('fixture endpoint unavailable')

  const env: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === 'string' &&
          /^(path|systemroot|windir|comspec|pathext|tmp|temp)$/i.test(entry[0])
      )
    ),
    HOME: join(root, 'home'),
    USERPROFILE: join(root, 'home'),
    CLAUDE_CONFIG_DIR: home,
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${address.port}`,
    ANTHROPIC_API_KEY: 'local-test',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    DISABLE_AUTOUPDATER: '1',
    // MCP 도구를 모델의 도구 목록에 바로 싣는다. 켜져 있으면 이름만 알리고 찾아 쓰게 한다.
    ENABLE_TOOL_SEARCH: 'false',
    ...setup.env
  }

  const keyOf = (name: string): string => (name in own ? `mcp:${name}` : `managed:user:${name}`)
  const choices: Record<string, boolean> = {}
  let revision = 1
  const choose = (names: readonly string[], enabled: boolean): void => {
    for (const name of names) choices[keyOf(name)] = enabled
    revision++
  }
  choose([...Object.keys(users), ...Object.keys(own)], true)
  const adapter = new ClaudeAdapter({
    global: () => ({ ...choices }),
    choiceRevision: () => revision
  })
  const extensions: TurnRequest['extensions'] = {
    skills: [],
    pluginRoots: [bundle],
    managedMcp: { revision: 1, users, plugins: new Map() }
  }
  const sendMessage = adapter.sendMessage.bind(adapter)
  let spawned = 0
  adapter.sendMessage = (request) => {
    spawned++
    return sendMessage(request)
  }

  const chats: Chat[] = []
  const chat = (): Chat => {
    const runtime = new SessionRuntime(adapter)
    let sessionId: string | null = null
    let spawns = 0
    let controller = new AbortController()
    const one: Chat = {
      runtime,
      get spawns() {
        return spawns
      },
      get sessionId() {
        return sessionId
      },
      stop() {
        runtime.markAborted('user_cancelled')
        controller.abort()
      },
      close: () => runtime.close(),
      async status(name) {
        const resources = await runtime.nativeResources()
        const id = name in users ? MANAGED + name : name
        return resources?.items.find((item) => item.kind === 'mcp' && item.id === id)?.status
      },
      async ask(text, model = () => ({ text: 'ok' })) {
        const turn = { model, requests: [] as ModelRequest[] }
        models.set(text, turn)
        controller = new AbortController()
        const before = spawned
        const asked = Date.now()
        let failure: unknown
        const request: TurnRequest = {
          sessionId,
          promptUuid: randomUUID(),
          text,
          cwd,
          env,
          model: 'claude-sonnet-5',
          extensions,
          signal: controller.signal,
          requestApproval: async () => ({ behavior: 'allow' })
        }
        // 도는 작업이 끝나면 CLI가 스스로 답변을 연다. 앱처럼 그 답변을 끝까지 받고 나서 보낸다.
        while (runtime.channelAlive && (runtime.channelBusy || runtime.hasUnframedBacklog))
          for await (const item of runtime.listen(request)) void item
        try {
          for await (const item of runtime.send(request)) {
            const event = item as unknown as {
              sessionId: string
              acp?: { _meta?: Record<string, unknown> | null }
              oo?: { patch?: unknown; error?: unknown }
            }
            failure ??= event.acp?._meta?.['com.orcinus-orca/error'] ?? event.oo?.error
            if (event.oo?.patch) sessionId = event.sessionId
          }
        } catch (error) {
          // 넘기기 전에 멈춘 질문은 취소로 끝난다.
          if (!controller.signal.aborted) throw error
        }
        spawns += spawned - before
        if (failure) throw new Error(JSON.stringify(failure))
        return { waited: (turn.requests[0]?.at ?? Infinity) - asked, requests: turn.requests }
      }
    }
    chats.push(one)
    return one
  }

  return {
    cwd,
    env,
    adapter,
    choose,
    set,
    chat,
    starts: (name) => {
      const log = join(folder, `${name}.log`)
      return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').length : 0
    },
    async dispose() {
      for (const one of chats) one.close()
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
      await rm(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    }
  }
}

// 0371 — OpenCode 2.x 채널을 실제 CLI로 보는 시험들의 바탕(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 모델은 가짜 OpenAI 호환 끝점이고 홈 폴더는 세계마다 새로 만든다.
import { execFile, spawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import { connect, createServer as createRelay, type AddressInfo, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach } from 'vitest'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import { OpenCodeAdapter } from '../../src/agent/adapters/opencode/v2/adapter'
import {
  converse,
  type Conversation,
  type Decide
} from '../../src/agent/adapters/opencode/v2/conversation.testfixture'
import {
  OpenCodeServers,
  type OpenCodeServerLease
} from '../../src/agent/adapters/opencode/v2/server'

export { pause, until } from '../../src/agent/adapters/opencode/v2/conversation.testfixture'

export const CLIS = JSON.parse(process.env.ORCINUS_ORCA_OPENCODE_CLIS ?? '{}') as Record<
  string,
  string
>
export const versions = Object.keys(CLIS)

export interface Chat {
  model: string
  messages: { role: string; content: unknown }[]
  tools: { function: { name: string } }[]
  reasoning_effort?: string
}
export interface Reply {
  text?: string
  /** 글을 보낸 뒤 이 약속이 풀릴 때까지 끝내지 않는다. */
  hold?: Promise<unknown>
  tools?: { name: string; args: object }[]
  status?: number
  body?: object
}
export type Script = (chat: Chat, turn: number) => Reply | string

export const lastRole = (chat: Chat): string | undefined => chat.messages.at(-1)?.role
/** 모델이 받은 마지막 사용자 글 */
export const lastText = (chat: Chat): string => JSON.stringify(chat.messages.at(-1)?.content)
/** 도구를 부르고, 결과를 받으면 글로 끝내는 모델 */
export const using =
  (tools: Reply['tools'], after: Reply | string = 'done'): Script =>
  (chat) =>
    lastRole(chat) === 'tool' ? after : { tools }
/** 하위 작업에 간 요청 */
export const isChild = (chat: Chat): boolean =>
  JSON.stringify(chat.messages).includes('You are a subagent')
/** 백그라운드로 돈 작업의 결과를 받은 요청 */
export const isResult = (chat: Chat): boolean =>
  lastRole(chat) !== 'tool' && lastText(chat).includes('<background-result')
export const delegate = {
  name: 'subagent',
  args: { agent: 'general', description: '맡긴 일', prompt: '해줘' }
}
const script = (code: string): string => `node -e "${code}"`
const literal = (path: string): string => `'${path.replaceAll('\\', '/')}'`
export const touch = (file: string): string =>
  script(`require('fs').writeFileSync(${literal(file)},'')`)
export const erase = (file: string): string => script(`require('fs').rmSync(${literal(file)})`)
/** `mark`로 찾을 수 있는, 1분 동안 도는 명령 */
export const linger = (mark: string): string => script(`/* ${mark} */ setTimeout(() => {}, 60000)`)
/** 도는 프로세스 */
export async function processes(): Promise<{ pid: number; command: string }[]> {
  const options = { maxBuffer: 2 ** 26 }
  const { stdout } = await (process.platform === 'win32'
    ? promisify(execFile)(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }'
        ],
        options
      )
    : promisify(execFile)('ps', ['-eo', 'pid=,args='], options))
  return [...stdout.matchAll(/^\s*(\d+)\s+(.*)$/gm)].map(([, pid, command]) => ({
    pid: Number(pid),
    command
  }))
}
/** `mark`가 명령줄에 있는 프로세스 */
export const running = async (mark: string): Promise<number[]> =>
  (await processes()).filter(({ command }) => command.includes(mark)).map(({ pid }) => pid)
export const alive = async (mark: string): Promise<boolean> => (await running(mark)).length > 0
export const shell = (command: string, extra: object = {}): { name: string; args: object } => ({
  name: 'shell',
  args: { command, description: 'test', ...extra }
})

async function answer(response: ServerResponse, reply: Reply): Promise<void> {
  if (reply.status) {
    response.writeHead(reply.status, { 'content-type': 'application/json' })
    return void response.end(JSON.stringify(reply.body ?? { error: { message: 'secret-body' } }))
  }
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const send = (delta: object, finish: string | null = null): boolean =>
    response.write(
      `data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm1', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`
    )
  send({ role: 'assistant', content: '' })
  for (const word of reply.text?.split(/(?<= )/) ?? []) send({ content: word })
  await reply.hold
  if (response.destroyed) return
  if (reply.tools)
    send({
      tool_calls: reply.tools.map(({ name, args }, index) => ({
        index,
        id: `call_${index}_${Math.random().toString(36).slice(2)}`,
        type: 'function',
        function: { name, arguments: JSON.stringify(args) }
      }))
    })
  send({}, reply.tools ? 'tool_calls' : 'stop')
  response.write(
    `data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm1', choices: [], usage: { prompt_tokens: 120, completion_tokens: 7, total_tokens: 127 } })}\n\n`
  )
  response.end('data: [DONE]\n\n')
}

export interface World {
  root: string
  home: string
  chats: Chat[]
  script: Script
  /** 모델 끝점의 주소 */
  url: string
  servers: OpenCodeServers
  adapter: OpenCodeAdapter
  pids: number[]
  autoApprove: boolean
  /** 앱이 요청을 보낼 주소를 바꾼다. */
  redirect(url: string): string
  /** 대화가 쓰는 서버에 시험이 직접 붙는다. */
  server(cwd: string, extra?: Partial<TurnRequest>): Promise<OpenCodeServerLease>
  /** 새 작업 폴더 */
  folder(name: string, files?: Record<string, string | object>): Promise<string>
  request(cwd: string, extra?: Partial<TurnRequest>): TurnRequest
  open(cwd: string, extra?: Partial<TurnRequest>, decide?: Decide): Conversation
  dispose(): Promise<void>
}

export async function world(
  version: string,
  { config = {}, env = {}, home: given }: { config?: object; env?: object; home?: string } = {}
): Promise<World> {
  const temporary = process.platform === 'win32' ? realpathSync.native(tmpdir()) : tmpdir()
  const root = await mkdtemp(join(temporary, 'oo-0371 채널-'))
  const home = given ?? join(root, 'home')
  await mkdir(home, { recursive: true })
  const at: World = {
    root,
    home,
    chats: [],
    script: () => 'ok',
    pids: [],
    autoApprove: false,
    redirect: (url: string) => url
  } as unknown as World
  const model = createServer((request, response) => {
    void (async () => {
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk as Buffer)
      const chat = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Chat
      at.chats.push(chat)
      const reply = at.script(chat, at.chats.length)
      await answer(response, typeof reply === 'string' ? { text: reply } : reply)
    })().catch(() => response.destroy())
  })
  await new Promise<void>((done) => model.listen(0, '127.0.0.1', done))
  const { port } = model.address() as AddressInfo
  at.url = `http://127.0.0.1:${port}/v1`
  at.servers = new OpenCodeServers({
    dataDirectory: join(root, '앱 데이터', 'opencode'),
    executablePath: () => CLIS[version],
    fetchImpl: (input, init) => fetch(at.redirect(new Request(input, init).url), init),
    spawnProcess: ((...args: Parameters<typeof spawn>) => {
      const child = spawn(...args)
      at.pids.push(child.pid!)
      return child
    }) as typeof spawn
  })
  at.adapter = new OpenCodeAdapter(at.servers, () => ({
    instructions: '',
    autoApprovePermissions: at.autoApprove
  }))
  at.folder = async (name, files = {}) => {
    const cwd = join(root, name)
    await mkdir(cwd, { recursive: true })
    for (const [file, content] of Object.entries(files)) {
      await mkdir(dirname(join(cwd, file)), { recursive: true })
      const text = typeof content === 'string' ? content : JSON.stringify(content)
      await writeFile(join(cwd, file), text)
    }
    return cwd
  }
  at.request = (cwd, extra = {}) => ({
    sessionId: null,
    text: '',
    cwd,
    env: {
      HOME: home,
      USERPROFILE: home,
      XDG_CONFIG_HOME: join(home, 'config'),
      XDG_DATA_HOME: join(home, 'data'),
      XDG_CACHE_HOME: join(home, 'cache'),
      XDG_STATE_HOME: join(home, 'state'),
      OPENCODE_DISABLE_MODELS_FETCH: '1',
      ...env
    },
    providerSettings: {
      providerKey: 'mock',
      provider: 'mock',
      sourceRevision: '1',
      settings: {
        model: 'mock/m1',
        provider: {
          mock: {
            npm: '@ai-sdk/openai-compatible',
            name: 'Mock',
            options: { baseURL: at.url, apiKey: 'x' },
            models: {
              m1: {
                name: 'M1',
                limit: { context: 50_000, output: 2_048 },
                modalities: { input: ['text', 'image'], output: ['text'] }
              },
              m2: { name: 'M2', variants: { deep: { reasoningEffort: 'high' } } }
            }
          }
        },
        ...config
      }
    },
    extensions: { skills: [] },
    openOnly: true,
    ...extra
  })
  at.server = async (cwd, extra) => {
    const { env, providerSettings, extensions } = at.request(cwd, extra)
    const server = await at.servers.acquire({
      engine: 'mock',
      config: providerSettings!.settings,
      env,
      cwd,
      instructions: extensions.systemPromptParts?.shared
    })
    server.release()
    return server
  }
  at.open = (cwd, extra, decide = () => 'allow_once') =>
    converse(at.adapter.sendMessage(at.request(cwd, extra)), decide)
  at.dispose = async () => {
    await at.adapter.close()
    model.closeAllConnections()
    model.close()
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  }
  return at
}

/** 시험이 만든 세계를 그 시험이 끝나면 모두 치운다. */
export function worlds(version: string): (options?: Parameters<typeof world>[1]) => Promise<World> {
  const made: World[] = []
  afterEach(async () => {
    for (const at of made.splice(0).reverse()) await at.dispose()
  })
  return async (options) => {
    const at = await world(version, options)
    made.push(at)
    return at
  }
}

export interface Relay {
  redirect(url: string): string
  /** 지금 연결을 끊고, `mend`까지 새 연결을 받지 않는다. */
  cut(): void
  mend(): void
  close(): void
}
/** 이벤트 연결만 지나가는 중계 */
export async function relay(): Promise<Relay> {
  const sockets = new Set<Socket>()
  let target = 0
  let refused = false
  const server = createRelay((socket) => {
    if (refused) return void socket.destroy()
    const upstream = connect(target, '127.0.0.1')
    sockets.add(socket)
    socket.pipe(upstream).pipe(socket)
    for (const side of [socket, upstream])
      side
        .on('error', () => undefined)
        .on('close', () => {
          socket.destroy()
          upstream.destroy()
          sockets.delete(socket)
        })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return {
    redirect(url) {
      const parsed = new URL(url)
      if (!/\/event$/.test(parsed.pathname)) return url
      target = Number(parsed.port)
      parsed.port = String((server.address() as AddressInfo).port)
      return parsed.href
    },
    cut() {
      refused = true
      for (const socket of sockets) socket.destroy()
    },
    mend: () => void (refused = false),
    close: () => void server.close()
  }
}

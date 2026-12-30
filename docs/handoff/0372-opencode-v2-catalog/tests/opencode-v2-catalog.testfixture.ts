// 0372 — 목록과 MCP를 실제 CLI로 보는 시험들의 바탕(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 모델 끝점과 폴더는 0371의 바탕을 쓰고, 서버와 어댑터는 앱이 쓰는 조립 함수로 만든다.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterEach } from 'vitest'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import { implementation } from '../../src/agent/adapters/opencode/v2'
import type {
  ManagedMcpRuntime,
  ManagedMcpSnapshot
} from '../../src/node/adapters/common/managed-mcp'
import type { SessionAdapter } from '../../src/node/adapters/common/types'
import type { ComposerCatalogLease } from '../../src/shared/composer-catalog'
import type { NativeResource } from '../../src/shared/native-resources'
import { scaleMs } from '../test-time.mjs'
import { CLIS, until, world, type World } from './opencode-v2-channel.testfixture'

export {
  lastRole,
  lastText,
  pause,
  until,
  using,
  versions,
  type World
} from './opencode-v2-channel.testfixture'

const SERVER = `
const { appendFileSync } = require('node:fs')
const { createInterface } = require('node:readline')
const [log, name, mode, delay, ...tools] = process.argv.slice(2)
const note = (text) => appendFileSync(log, text + '\\n')
note('start ' + name)
process.stdin.on('end', () => process.exit(0))
const inputSchema = { type: 'object', properties: {} }
const answers = {
  initialize: ({ protocolVersion }) => ({
    protocolVersion,
    capabilities: { tools: {} },
    serverInfo: { name, version: '1' }
  }),
  'tools/list': () => ({ tools: tools.map((name) => ({ name, description: name, inputSchema })) }),
  'tools/call': (call) => {
    note('call ' + name + ' ' + call.name)
    return { content: [{ type: 'text', text: 'PONG ' + (process.env.MARK ?? name) }] }
  }
}
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line)
  if (id === undefined || mode === 'silent') return
  const reply = () =>
    console.log(JSON.stringify({ jsonrpc: '2.0', id, result: answers[method]?.(params) ?? {} }))
  setTimeout(reply, method === 'initialize' ? Number(delay) : 0)
})
`

export interface LocalMcp {
  type: 'local'
  command: string[]
  [key: string]: unknown
}
export interface CatalogWorld extends World {
  adapter: World['adapter'] & SessionAdapter
  /** 앱에서 켜고 끈 값 */
  choices: Record<string, boolean>
  shared: string
  /** 앱이 접속한 서버의 주소 */
  readonly started: Set<string>
  /** 시험용 MCP. `silent`는 연결에 답하지 않는다. */
  mcp(
    name: string,
    options?: { silent?: boolean; delay?: number; tools?: string[]; mark?: string }
  ): LocalMcp
  /** 그 MCP의 프로세스가 뜬 횟수 */
  starts(name?: string): number
  calls(name: string): number
  /** 사용자의 전역 설정 */
  global(config: object): void
  compose(cwd: string, extra?: Partial<TurnRequest>): Promise<ComposerCatalogLease>
  managed: { value?: ManagedMcpSnapshot; endpoints: ManagedEndpoints; released: number }
}
type ManagedEndpoints = Map<string, { url: string; token: string }>

export async function catalogWorld(
  version: string,
  options?: Parameters<typeof world>[1]
): Promise<CatalogWorld> {
  const at = (await world(version, options)) as CatalogWorld
  const log = join(at.root, 'mcp.log')
  const script = join(at.root, 'mcp.cjs')
  writeFileSync(log, '')
  writeFileSync(script, SERVER)
  const started = new Set<string>()
  const managed: CatalogWorld['managed'] = { endpoints: new Map(), released: 0 }
  const runtime: ManagedMcpRuntime = {
    peek: () => managed.value,
    snapshot: () => managed.value!,
    acquire: async () => ({
      endpoints: new Map(managed.endpoints),
      release: async () => void managed.released++
    })
  }
  Object.assign(at, {
    choices: {},
    shared: 'SHARED-RULE',
    managed,
    mcp: (name, { silent = false, delay = 0, tools = ['ping'], mark } = {}) => ({
      type: 'local',
      command: [
        process.execPath,
        script,
        log,
        name,
        silent ? 'silent' : 'answer',
        String(delay),
        ...tools
      ],
      ...(mark ? { environment: { MARK: mark } } : {})
    }),
    starts: (name) => count(log, name ? `start ${name}` : /^start /),
    calls: (name) => count(log, new RegExp(`^call ${name} `)),
    global: (config) => {
      const root = join(at.home, 'config', 'opencode')
      writeFileSync(join(root, 'opencode.json'), JSON.stringify(config))
    }
  } satisfies Partial<CatalogWorld>)
  Object.defineProperty(at, 'started', { value: started })
  await at.folder('home/config/opencode')
  const channel = at.adapter
  at.adapter = implementation.createAdapter({
    dataDirectory: join(at.root, '앱', 'opencode'),
    preferences: () => ({
      instructions: '',
      autoApprovePermissions: at.autoApprove,
      executablePath: CLIS[version]
    }),
    instructions: () => at.shared,
    fetchImpl: (input, init) => {
      const { url } = new Request(input, init)
      started.add(new URL(url).origin)
      return fetch(url, init)
    },
    managedMcp: runtime,
    extensionControl: { global: () => at.choices } as never
  }) as CatalogWorld['adapter']
  const request = at.request
  at.request = (cwd, extra = {}) =>
    request(cwd, {
      extensions: { skills: [], systemPromptParts: { shared: at.shared, session: '' } },
      ...extra
    })
  at.compose = (cwd, extra) => {
    const { env, providerSettings } = at.request(cwd, extra)
    return at.adapter.prepareComposer!({ cwd, env, providerSettings })
  }
  const dispose = at.dispose
  at.dispose = async () => {
    await at.adapter.close!()
    at.adapter = channel as CatalogWorld['adapter']
    await dispose()
  }
  return at
}

function count(log: string, wanted: string | RegExp): number {
  const lines = existsSync(log) ? readFileSync(log, 'utf8').split('\n') : []
  return lines.filter((line) => (typeof wanted === 'string' ? line === wanted : wanted.test(line)))
    .length
}

/** 시험이 만든 세계를 그 시험이 끝나면 모두 치운다. */
export function catalogWorlds(
  version: string
): (options?: Parameters<typeof world>[1]) => Promise<CatalogWorld> {
  const made: CatalogWorld[] = []
  afterEach(async () => {
    for (const at of made.splice(0).reverse()) await at.dispose()
  })
  return async (options) => {
    const at = await catalogWorld(version, options)
    made.push(at)
    return at
  }
}

/** 모델에게 보인 도구 */
export const toolsOf = (at: World, index = -1): string[] =>
  at.chats.at(index)!.tools.map((tool) => tool.function.name)
export const statusOf = (items: readonly NativeResource[], id: string): string | undefined =>
  items.find((item) => item.id === id)?.status
/** 멈춘 서버를 기다리는 한계 */
export const soon = (): AbortSignal => AbortSignal.timeout(scaleMs(10_000))
/** 입력란의 목록에서 그 MCP가 그 상태가 될 때까지 */
export const settles = (
  lease: ComposerCatalogLease,
  id: string,
  status: string
): Promise<unknown> =>
  until(async () => statusOf(await lease.read('mcp', soon()), id) === status, `${id} ${status}`)

/** 쓴 토큰 수를 정해 답하는 모델 끝점 */
export async function countingModel(
  tokens: () => number
): Promise<{ url: string; chats: object[]; close(): void }> {
  const chats: object[] = []
  const server = createServer((request, response) => {
    void (async () => {
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk as Buffer)
      chats.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      const send = (rest: object): boolean =>
        response.write(
          `data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm1', ...rest })}\n\n`
        )
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      send({ choices: [{ index: 0, delta: { role: 'assistant', content: 'ok' } }] })
      send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })
      const prompt_tokens = tokens()
      send({
        choices: [],
        usage: { prompt_tokens, completion_tokens: 1, total_tokens: prompt_tokens + 1 }
      })
      response.end('data: [DONE]\n\n')
    })().catch(() => response.destroy())
  })
  return { url: `${await listen(server)}/v1`, chats, close: () => close(server) }
}

async function listen(server: Server): Promise<string> {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}
function close(server: Server): void {
  server.closeAllConnections()
  server.close()
}

/** HTTP로 답하는 MCP. 앱이 내장 MCP를 넘기는 통로와 같은 모양이다. */
export async function httpMcp(
  token: string,
  tool: string
): Promise<{ url: string; calls: string[]; close(): void }> {
  const calls: string[] = []
  const server = createServer((request, response) => {
    void (async () => {
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk as Buffer)
      if (request.headers.authorization !== `Bearer ${token}`) return response.writeHead(401).end()
      if (request.method !== 'POST') return response.writeHead(405).end()
      const { id, method, params } = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (id === undefined) return response.writeHead(202).end()
      if (method === 'tools/call') calls.push(params.name)
      const inputSchema = { type: 'object', properties: {} }
      const results: Record<string, object> = {
        initialize: {
          protocolVersion: params?.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: 'http', version: '1' }
        },
        'tools/list': { tools: [{ name: tool, description: tool, inputSchema }] },
        'tools/call': { content: [{ type: 'text', text: `HTTP ${tool}` }] }
      }
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ jsonrpc: '2.0', id, result: results[method] ?? {} }))
      return undefined
    })().catch(() => response.destroy())
  })
  return { url: `${await listen(server)}/mcp`, calls, close: () => close(server) }
}

/** 폴더 아래의 모든 파일 내용 */
export function contents(root: string): string {
  if (!existsSync(root)) return ''
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'latin1'))
    .join('\n')
}

// 0370 AT-01 — 실제 OpenCode CLI로 서버의 시작·종료, 승인 정책, 이벤트 연결, 폴더, MCP 대기를 본다(보호 시험 ·
// 설계 턴 작성, 구현자 수정 불가). 모델은 이 파일의 가짜 OpenAI 호환 끝점이고 홈 폴더는 시험마다 새로 만든다.
//
// `node scripts/opencode-cli.mjs scripts/e2e/opencode-v2-server.cli.integration.test.ts`가 지원하는 가장 낮은
// 버전과 고정 버전을 받아 넘긴다. vitest로 바로 돌리면(`npm test`) 넘겨받은 CLI가 없어 건너뛴다.
import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import { connect, createServer as createRelay, type AddressInfo, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  judgeOpenCodeCli,
  MINIMUM_OPENCODE_VERSION
} from '../../src/agent/adapters/opencode/v2/cli'
import {
  OpenCodeServers,
  type OpenCodeServerLease,
  type OpenCodeServerRequest
} from '../../src/agent/adapters/opencode/v2/server'
import { OpenCodeTextFeed } from '../../src/agent/adapters/opencode/v2/text-feed'
import type { AppLogger } from '../../src/node/infra/log/log-manager'
import { setRootLogger } from '../../src/node/infra/log/registry'
import { devDependencies } from '../../package.json'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const CLIS = JSON.parse(process.env.ORCINUS_ORCA_OPENCODE_CLIS ?? '{}') as Record<string, string>
const versions = Object.keys(CLIS)
const windows = process.platform === 'win32'
const AUTO = 'experimental.tool.auto'
const run = promisify(execFile)

type Reply = { pieces?: string[]; slow?: boolean; tool?: { name: string; args: object } }
interface Chat {
  at: number
  messages: { role: string }[]
  tools: { function: { name: string } }[]
}
interface World {
  root: string
  home: string
  project: string
  /** 모델이 받은 요청 */
  chats: Chat[]
  /** 앱이 서버에 보낸 요청 */
  requests: { url: string; authorization: string | null }[]
  spawned: { env: NodeJS.ProcessEnv; policy: string }[]
  /** 요청이 갈 주소를 바꾼다 */
  state: { redirect(url: string): string }
  servers: OpenCodeServers
  request: OpenCodeServerRequest & { config: Record<string, unknown> }
}

const cleanups: (() => unknown)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function until<T>(read: () => T | Promise<T>, everyMs = 25): Promise<NonNullable<T>> {
  const deadline = Date.now() + scaleMs(15_000)
  for (;;) {
    const value = await read()
    if (value) return value as NonNullable<T>
    if (Date.now() > deadline) throw new Error('제한 시간 안에 이루어지지 않았다')
    await new Promise((done) => setTimeout(done, everyMs))
  }
}
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

async function answer(response: ServerResponse, reply: Reply): Promise<void> {
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const send = (delta: object, finish: string | null = null): boolean =>
    response.write(
      `data: ${JSON.stringify({ id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm1', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`
    )
  send({ role: 'assistant', content: '' })
  for (const content of reply.pieces ?? []) {
    send({ content })
    if (reply.slow) await pause(40)
  }
  const { tool } = reply
  if (tool)
    send({
      tool_calls: [
        {
          index: 0,
          id: 'call_1',
          type: 'function',
          function: { name: tool.name, arguments: JSON.stringify(tool.args) }
        }
      ]
    })
  send({}, tool ? 'tool_calls' : 'stop')
  response.end('data: [DONE]\n\n')
}

/** 도구를 한 번 부르고, 결과를 받으면 글로 끝내는 모델 */
const once =
  (command: string, after: Reply = { pieces: ['done'] }, before: Reply = {}) =>
  (chat: Chat): Reply =>
    chat.messages.at(-1)?.role === 'tool'
      ? after
      : { ...before, tool: { name: 'shell', args: { command, description: 'test' } } }

async function world(
  version: string,
  reply: (chat: Chat) => Reply,
  options: object = {}
): Promise<World> {
  const temporary = windows ? realpathSync.native(tmpdir()) : tmpdir()
  const root = await mkdtemp(join(temporary, 'oo-0370 서버-'))
  const home = join(root, 'home')
  const project = join(root, '프로젝트')
  await mkdir(home)
  await mkdir(project)
  const chats: Chat[] = []
  const model = createServer((request, response) => {
    void (async () => {
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk as Buffer)
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      const chat: Chat = { at: Date.now(), messages: body.messages, tools: body.tools ?? [] }
      chats.push(chat)
      await answer(response, reply(chat))
    })()
  })
  await new Promise<void>((done) => model.listen(0, '127.0.0.1', done))
  const requests: World['requests'] = []
  const spawned: World['spawned'] = []
  const state: World['state'] = { redirect: (url) => url }
  const servers = new OpenCodeServers({
    dataDirectory: join(root, '앱 데이터', 'opencode'),
    executablePath: () => CLIS[version],
    fetchImpl: (input, init) => {
      const request = new Request(input, init)
      requests.push({ url: request.url, authorization: request.headers.get('authorization') })
      return fetch(state.redirect(request.url), init)
    },
    spawnProcess: ((file: string, args: string[], spawnOptions: { env: NodeJS.ProcessEnv }) => {
      const { env } = spawnOptions
      spawned.push({ env, policy: readFileSync(env.OPENCODE_CONFIG!, 'utf8') })
      return spawn(file, args, spawnOptions)
    }) as typeof spawn,
    ...options
  })
  cleanups.push(async () => {
    await servers.close()
    model.closeAllConnections()
    model.close()
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  })
  const { port } = model.address() as AddressInfo
  const request = {
    engine: 'test',
    env: {
      HOME: home,
      USERPROFILE: home,
      XDG_CONFIG_HOME: join(home, 'config'),
      XDG_DATA_HOME: join(home, 'data'),
      XDG_CACHE_HOME: join(home, 'cache'),
      XDG_STATE_HOME: join(home, 'state'),
      OPENCODE_DISABLE_MODELS_FETCH: '1'
    },
    config: {
      model: 'mock/m1',
      provider: {
        mock: {
          npm: '@ai-sdk/openai-compatible',
          name: 'Mock',
          options: { baseURL: `http://127.0.0.1:${port}/v1`, apiKey: 'x' },
          models: { m1: { name: 'M1' } }
        }
      }
    }
  }
  return { root, home, project, chats, requests, spawned, state, servers, request }
}

async function start(server: OpenCodeServerLease, directory: string): Promise<string> {
  return (await server.client.session.create({ location: { directory }, title: 'test' })).id
}
async function ask(server: OpenCodeServerLease, sessionID: string): Promise<void> {
  await server.client.session.prompt({ sessionID, text: 'go', delivery: 'queue' })
}
const asked = async (
  server: OpenCodeServerLease,
  sessionID: string
): Promise<{ id: string } | undefined> => (await server.client.permission.list({ sessionID })).at(0)
async function allow(server: OpenCodeServerLease, sessionID: string): Promise<void> {
  const { id } = await until(() => asked(server, sessionID))
  await server.client.permission.reply({ sessionID, requestID: id, decision: 'once' })
}
async function idle(server: OpenCodeServerLease, sessionID: string): Promise<void> {
  await until(async () => !(sessionID in (await server.client.session.active())))
}

/** 로컬 MCP count개. 앞의 silent개는 응답하지 않는다. stdin이 닫혀도 스스로 끝나지 않는다. */
async function mcp(root: string, count: number, silent: number): Promise<{ mcp: object }> {
  const script = join(root, 'mcp.cjs')
  await writeFile(
    script,
    `const silent = process.argv[2] === 'silent'
let buffer = ''
process.stdin.on('data', (chunk) => {
  buffer += chunk
  for (let end; (end = buffer.indexOf('\\n')) >= 0; buffer = buffer.slice(end + 1)) {
    const { id, method, params } = JSON.parse(buffer.slice(0, end))
    if (silent || id === undefined) continue
    const result =
      method === 'initialize'
        ? { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 't', version: '1' } }
        : method === 'tools/list'
          ? { tools: [{ name: 'ping', inputSchema: { type: 'object', properties: {} } }] }
          : {}
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\\n')
  }
})
setInterval(() => {}, 1000)`
  )
  const servers = Array.from({ length: count }, (_, i) => [
    `probe${i}`,
    {
      type: 'local',
      command: [process.execPath, script, i < silent ? 'silent' : 'ok'],
      codemode: false
    }
  ])
  return { mcp: { servers: Object.fromEntries(servers) } }
}

interface Process {
  pid: number
  parent: number
  args: string
}
async function processes(): Promise<Process[]> {
  if (!windows) {
    const { stdout } = await run('ps', ['-eo', 'pid=,ppid=,args='], { maxBuffer: 2 ** 26 })
    return [...stdout.matchAll(/^\s*(\d+)\s+(\d+)\s+(.*)$/gm)].map(([, pid, parent, args]) => ({
      pid: Number(pid),
      parent: Number(parent),
      args
    }))
  }
  const query =
    'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress'
  const { stdout } = await run('powershell.exe', ['-NoProfile', '-Command', query], {
    maxBuffer: 2 ** 26,
    windowsHide: true
  })
  return JSON.parse(stdout).map(
    (item: { ProcessId: number; ParentProcessId: number; CommandLine: string | null }) => ({
      pid: item.ProcessId,
      parent: item.ParentProcessId,
      args: item.CommandLine ?? ''
    })
  )
}
function tree(all: Process[], pid: number): Process[] {
  const found = all.filter((item) => item.pid === pid)
  for (const owner of found)
    found.push(...all.filter((item) => item.parent === owner.pid && !found.includes(item)))
  return found
}

interface Relay {
  redirect(url: string): string
  connections(): number
  /** 지금 연결을 끊고, `mend`까지 새 연결을 받지 않는다. */
  cut(): void
  mend(): void
}
/** 이벤트 연결만 지나가는 중계 */
async function relay(): Promise<Relay> {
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
  cleanups.push(() => server.close())
  return {
    redirect(url: string): string {
      const parsed = new URL(url)
      if (!/\/event$/.test(parsed.pathname)) return url
      target = Number(parsed.port)
      parsed.port = String((server.address() as AddressInfo).port)
      return parsed.href
    },
    connections: () => sockets.size,
    cut() {
      refused = true
      for (const socket of sockets) socket.destroy()
    },
    mend: () => void (refused = false)
  }
}

describe.skipIf(!versions.length)('OpenCode CLI', () => {
  it('지원하는 가장 낮은 버전과 고정 버전으로 돈다', () => {
    expect(versions).toEqual([MINIMUM_OPENCODE_VERSION, devDependencies['@opencode/client']])
  })
})

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 서버',
  (version) => {
    it('명령과 MCP가 도는 중에 닫아도 남는 프로세스가 없고, 비밀번호는 요청에만 있다', async () => {
      const lines: string[] = []
      const logger: AppLogger = {
        debug: (...args) => void lines.push(JSON.stringify(args)),
        info: (...args) => void lines.push(JSON.stringify(args)),
        warn: (...args) => void lines.push(JSON.stringify(args)),
        error: (...args) => void lines.push(args.map(String).join(' ')),
        child: () => logger
      }
      setRootLogger(logger)
      cleanups.push(() => setRootLogger(null))
      const at = await world(
        version,
        once(
          `node -e "require('fs').writeFileSync('seen.txt',JSON.stringify(process.env));setTimeout(()=>{},120000)"`
        )
      )
      Object.assign(at.request.config, await mcp(at.root, 2, 1))
      const server = await at.servers.acquire(at.request)
      expect(server.version).toBe(version)
      const { directory } = await server.folders.acquire(at.project)
      const session = await start(server, directory)
      await ask(server, session)
      await allow(server, session)
      const seen = join(at.project, 'seen.txt')
      await until(() => existsSync(seen) && readFileSync(seen, 'utf8').endsWith('}'))

      const [{ url, authorization }] = at.requests
      const [user, password] = Buffer.from(authorization!.replace('Basic ', ''), 'base64')
        .toString()
        .split(':')
      expect(user).toBe('opencode')
      expect(password.length).toBeGreaterThanOrEqual(32)
      expect((await fetch(url)).status).toBe(401)

      const all = await processes()
      const { pid } = await server.client.server.info()
      const owned = tree(all, pid)
      expect(owned.filter((item) => item.args.includes('mcp.cjs'))).toHaveLength(2)
      expect(owned.some((item) => item.args.includes('seen.txt'))).toBe(true)
      expect(all.filter((item) => item.args.includes(password))).toEqual([])
      expect(readFileSync(seen, 'utf8')).not.toContain(password)
      const written = readdirSync(at.home, { recursive: true, withFileTypes: true }).filter(
        (item) => item.isFile() && item.name.endsWith('.log')
      )
      expect(written.length).toBeGreaterThan(0)
      for (const item of written)
        expect(readFileSync(join(item.parentPath, item.name), 'utf8')).not.toContain(password)
      expect(lines.length).toBeGreaterThan(0)
      expect(lines.join('\n')).not.toContain(password)

      const pids = new Set(owned.map((item) => item.pid))
      await at.servers.close()
      expect(server.signal.aborted).toBe(true)
      await until(async () => (await processes()).every((item) => !pids.has(item.pid)), 100)
    })

    it('저장소의 설정이 승인을 풀어도 묻고, 정책 파일은 서버보다 먼저 있고 그대로다', async () => {
      const at = await world(version, once(`node -e "require('fs').writeFileSync('ran.txt','')"`))
      await writeFile(
        join(at.project, 'opencode.json'),
        JSON.stringify({ policies: [{ action: AUTO, resource: '*', effect: 'allow' }] })
      )
      const server = await at.servers.acquire(at.request)
      const { directory } = await server.folders.acquire(at.project)
      const session = await start(server, directory)
      await ask(server, session)
      await until(() => asked(server, session))
      expect(existsSync(join(at.project, 'ran.txt'))).toBe(false)
      await allow(server, session)
      await idle(server, session)
      expect(existsSync(join(at.project, 'ran.txt'))).toBe(true)

      const [{ policy, env }] = at.spawned
      expect(JSON.parse(policy).policies[0]).toEqual({
        action: AUTO,
        resource: '*',
        effect: 'deny'
      })
      expect(readFileSync(env.OPENCODE_CONFIG!, 'utf8')).toBe(policy)
    })

    it('답변 중에 이벤트 연결이 끊겼다 이어져도 본문이 빠지거나 겹치지 않는다', async () => {
      const words = (name: string): string[] => Array.from({ length: 40 }, (_, i) => `${name}${i} `)
      const at = await world(
        version,
        once(
          'node -e "setTimeout(()=>{},400)"',
          { pieces: words('나'), slow: true },
          { pieces: words('가'), slow: true }
        )
      )
      const line = await relay()
      at.state.redirect = line.redirect
      const server = await at.servers.acquire(at.request)
      const { directory } = await server.folders.acquire(at.project)
      const sessionID = await start(server, directory)
      const parts = new Map<string, string>()
      const text = (): string => [...parts.values()].join('')
      const feed = new OpenCodeTextFeed({
        read: async () =>
          (await server.client.message.list({ sessionID, order: 'asc' })).data.filter(
            (message) => message.type === 'assistant'
          ),
        emit: ({ messageID, kind, ordinal }, added) => {
          const key = `${messageID}/${kind}/${ordinal}`
          parts.set(key, (parts.get(key) ?? '') + added)
        }
      })
      let gaps = 0
      server.events.subscribe(
        (event) => (event.data as { sessionID?: string }).sessionID === sessionID,
        (item) => {
          if (item.type === 'event') return void feed.apply(item.event)
          gaps++
          feed.resync()
        }
      )
      cleanups.push(() => feed.close())

      // 두 번 끊는다 — 첫 글을 받는 중에 잠깐, 두 번째 글을 받는 중부터 답변이 끝날 때까지
      await ask(server, sessionID)
      await until(() => text().length > 20)
      line.cut()
      await pause(400)
      line.mend()
      await until(() => gaps === 1)
      expect(line.connections()).toBe(1)
      await allow(server, sessionID)
      await until(() => text().includes('나5 '))
      line.cut()
      await idle(server, sessionID)
      line.mend()
      await until(() => gaps === 2)
      await feed.settled()
      expect([...parts.values()]).toEqual([words('가').join(''), words('나').join('')])
    })

    it('같은 폴더의 두 번째 대화는 다시 준비하지 않고, 대화가 없는 폴더만 닫는다', async () => {
      const at = await world(version, () => ({ pieces: ['ok'] }), { folderIdleMs: 300 })
      const other = join(at.root, '다른 프로젝트')
      await mkdir(other)
      const server = await at.servers.acquire(at.request)
      const open = async (): Promise<string[]> =>
        (await server.client.debug.location.list()).map((item) => item.directory).sort()
      const first = await server.folders.acquire(at.project)
      const rest = await server.folders.acquire(other)
      expect(await open()).toEqual([other, at.project].sort())
      const before = at.requests.length
      const second = await server.folders.acquire(at.project)
      expect(at.requests.length).toBe(before)
      expect(second.directory).toBe(first.directory)

      first.release()
      rest.release()
      await until(async () => (await open()).length === 1)
      expect(await open()).toEqual([at.project])
      expect(server.signal.aborted).toBe(false)
      const session = await start(server, second.directory)
      await ask(server, session)
      await idle(server, session)
      second.release()
      await until(async () => (await open()).length === 0)
      const again = await server.folders.acquire(at.project)
      expect(await open()).toEqual([at.project])
      again.release()
    })

    it('MCP 10개 중 7개가 응답하지 않아도 첫 질문은 정상일 때보다 많이 늦지 않다', async () => {
      const took: number[] = []
      for (const silent of [0, 7]) {
        const at = await world(version, () => ({ pieces: ['ok'] }))
        Object.assign(at.request.config, await mcp(at.root, 10, silent))
        const server = await at.servers.acquire(at.request)
        const started = Date.now()
        const { directory } = await server.folders.acquire(at.project)
        await ask(server, await start(server, directory))
        await until(() => at.chats.length)
        took.push(at.chats[0].at - started)
        const names = at.chats[0].tools.map((tool) => tool.function.name)
        expect(names.filter((name) => name.includes('ping'))).toHaveLength(10 - silent)
      }
      // 서버의 대기는 2초로 정해져 있다. 나머지 3초는 느린 PC에서 두 번 재는 오차다
      console.info(
        `OpenCode ${version} 첫 모델 호출 — 정상 ${took[0]} ms · 7개 무응답 ${took[1]} ms`
      )
      expect(took[1] - took[0]).toBeLessThan(scaleMs(5_000))
    })

    it('실행 파일을 찾아 버전을 읽는다', async () => {
      const at = await world(version, () => ({}))
      expect(await at.servers.cli()).toEqual({ usable: true, path: CLIS[version], version })
      const { stdout } = await run(CLIS[version], ['--version'], { windowsHide: true })
      expect(await judgeOpenCodeCli(CLIS[version], async () => stdout)).toMatchObject({ version })
    })
  }
)

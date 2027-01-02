import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import type { HarnessUnavailableReason } from '../../../../shared/ipc'
import { getLogger } from '../../../../node/infra/log/registry'
import {
  findOpenCodeCli,
  judgeOpenCodeCli,
  openCodeExecutableIdentity,
  type OpenCodeCli
} from './cli'
import { createOpenCodeClient, type OpenCodeClient } from './client'
import { openCodeEngine } from './engine'
import { OpenCodeEventHub } from './event-hub'
import { OpenCodeFolders, OpenCodeIdleFolders } from './folders'
import { OpenCodeFolderMcp, type OpenCodeMcpSettings } from './mcp'
import {
  openCodeServerProfile,
  writeOpenCodeFile,
  type OpenCodeServerProfile
} from './server-profile'
import type { OpenCodePolicySource } from './policy'

const ARGUMENTS = ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0']
const START_MS = 15_000
/** 부른 쪽이 멈출 수 없을 때 모델 목록을 기다리는 시간 */
const CHECK_MS = 10_000
/** 셸은 에이전트 호스트를 3초 뒤에 강제로 끝낸다. 대화를 끝내는 시간(`END_MS`)까지 합해 그보다 짧아야 한다. */
const CLOSE_MS = 800
const KILL_MS = 1_000
const ANNOUNCE_MS = 100
/** 화면의 목록을 바꾸는 이벤트 */
const CHANGES = new Set<string>(['mcp.status.changed', 'config.updated', 'plugin.updated'])

export class OpenCodeUnavailableError extends Error {
  constructor(
    message: string,
    readonly reason: HarnessUnavailableReason
  ) {
    super(message)
  }
}

export interface OpenCodeServerRequest {
  /** 엔진의 식별 값. 엔진마다 마지막에 쓴 서버 하나만 쉬는 채로 남긴다. */
  engine: string
  config?: Record<string, unknown>
  env?: Readonly<Record<string, string>>
  cwd?: string
  /** 모든 대화에 똑같이 넣는 지시문 */
  instructions?: string
  /** 서버를 새로 띄우거나 뜨는 중인 서버를 기다릴 때 */
  onStarting?: () => void
}

export interface OpenCodeServer {
  readonly version: string
  /** 띄우기 시작한 때 */
  readonly started: number
  readonly client: OpenCodeClient
  readonly events: OpenCodeEventHub
  readonly folders: OpenCodeFolders
  readonly policy: OpenCodePolicySource
  /** 서버가 끝나면 abort된다. */
  readonly signal: AbortSignal
}

export interface OpenCodeServerLease extends OpenCodeServer {
  release(): void
}

interface Entry {
  key: string
  owners: number
  running: boolean
  /** 끝났거나 닫히는 중이면 abort된다. */
  ended: AbortController
  child?: ChildProcess
  ready?: Promise<OpenCodeServer>
  /** 앱이 값을 채운 모델 가운데 채우면 안 되는 것이 있었는지. 확인한 것만 적는다. */
  mistaken?: boolean
  stopping?: Promise<void>
}

interface Dependencies {
  dataDirectory: string
  executablePath: () => string | undefined
  fetchImpl: typeof fetch
  folderIdleMs?: number
  /** 있으면 MCP를 앱이 등록하고 연결한다. */
  mcp?: OpenCodeMcpSettings
}
const defaults = { spawnProcess: spawn, readVersion, killTree }

/** 이 앱이 띄운 서버만 다룬다. 이미 떠 있는 서버나 터미널의 OpenCode에는 접속하지 않는다. */
export class OpenCodeServers {
  private readonly entries = new Map<string, Entry>()
  /** 아직 끝나지 않은 서버 전부 — 새 대화에 쓰지 않기로 한 것도 들어 있다. */
  private readonly alive = new Set<Entry>()
  private readonly latest = new Map<string, Entry>()
  private readonly idle = new OpenCodeIdleFolders()
  /** 카탈로그에 있어 값을 채우지 않을 모델. 실행 파일마다 다르다. */
  private readonly known = new Map<string, Set<string>>()
  private readonly reported = new Set<string>()
  /** 화면의 목록을 다시 읽어야 한다. */
  changed?: () => void
  private changing?: ReturnType<typeof setTimeout>
  /**
   * 하나라도 떴는지. 처음 뜨는 서버가 OpenCode의 저장소를 만들고, 둘이 함께 만들면 하나가 끝난다.
   * 그래서 하나가 뜰 때까지는 차례로 띄운다.
   */
  private stored: Promise<boolean> = Promise.resolve(false)
  private judged?: { identity: string; cli: Promise<OpenCodeCli> }
  private closed?: Promise<void>
  private readonly deps: Dependencies & typeof defaults

  constructor(deps: Dependencies & Partial<typeof defaults>) {
    this.deps = { ...defaults, ...deps }
  }

  /** 앱의 폴더. 어느 프로젝트에도 들지 않는 일을 여기서 한다. */
  get directory(): string {
    return this.deps.dataDirectory
  }

  executableIdentity(): string | undefined {
    const path = findOpenCodeCli(this.deps.executablePath())
    return path && openCodeExecutableIdentity(path)
  }

  /** 서버를 띄울 수 있는지. 실행 파일이 바뀌었을 때만 다시 확인한다. */
  async cli(): Promise<OpenCodeCli> {
    const identity = this.executableIdentity() ?? ''
    if (this.judged?.identity !== identity)
      this.judged = {
        identity,
        cli: judgeOpenCodeCli(this.deps.executablePath(), this.deps.readVersion)
      }
    const cli = await this.judged!.cli
    // 확인하지 못한 것은 기억하지 않는다
    if (cli.reason === 'failed') this.judged = undefined
    return cli
  }

  /** 채우면 안 되는 모델을 알게 되면 채우지 않은 서버로 한 번 바꾼다. */
  async acquire(
    request: OpenCodeServerRequest,
    signal?: AbortSignal
  ): Promise<OpenCodeServerLease> {
    const { lease, mistaken } = await this.lease(request, signal)
    try {
      if (!(await mistaken())) return lease
    } catch (error) {
      lease.release()
      throw error
    }
    lease.release()
    return (await this.lease(request, signal)).lease
  }

  private async lease(
    request: OpenCodeServerRequest,
    signal?: AbortSignal
  ): Promise<{ lease: OpenCodeServerLease; mistaken(): Promise<boolean> }> {
    const cli = await this.cli()
    if (this.closed) throw new Error('OpenCode 서버 관리자가 종료되었습니다.')
    if (!cli.usable) throw new OpenCodeUnavailableError(cli.message, cli.reason)
    const executable = openCodeExecutableIdentity(cli.path)
    let known = this.known.get(executable)
    if (!known) this.known.set(executable, (known = new Set()))
    const engine = openCodeEngine(request.config, known)
    const profile = openCodeServerProfile({
      executable,
      dataDirectory: this.deps.dataDirectory,
      config: engine.content,
      providers: engine.providers,
      env: request.env,
      cwd: request.cwd,
      instructions: request.instructions,
      ownMcp: !!this.deps.mcp
    })
    const entry = this.entries.get(profile.key) ?? this.start(cli.path, profile)
    entry.owners++
    const previous = this.latest.get(request.engine)
    this.latest.set(request.engine, entry)
    if (previous) this.settle(previous)
    if (!entry.running) request.onStarting?.()
    const server = await entry.ready!
    let released = false
    const release = (): void => {
      if (released) return
      released = true
      entry.owners--
      this.settle(entry)
    }
    // 저마다 제 폴더에서 확인한다. 함께 기다리면 없어진 폴더 하나나 답 없는 요청 하나가 모두를 막는다
    const { cwd } = request
    const mistaken = async (): Promise<boolean> =>
      !!cwd && (entry.mistaken ??= await recognize(server, engine.filled, cwd, known, signal))
    return { lease: { ...server, release }, mistaken }
  }

  /** MCP를 켜고 끈 값이나 앱이 관리하는 MCP가 바뀌었다. */
  async reconcile(): Promise<void> {
    const servers = [...this.alive].map(({ ready }) => ready?.catch(() => undefined))
    await Promise.all(servers.map(async (server) => (await server)?.folders.reconcile()))
  }

  /** 새 대화는 새 서버에서 시작한다. 쓰던 대화가 있는 서버는 그 대화들이 끝나면 닫는다. */
  retireAll(): void {
    const entries = [...this.entries.values()]
    this.entries.clear()
    this.latest.clear()
    for (const entry of entries) this.settle(entry)
  }

  close(): Promise<void> {
    this.closed ??= Promise.all([...this.alive].map((entry) => this.stop(entry))).then(
      () => undefined
    )
    return this.closed
  }

  /** 쓰는 대화가 없고 어느 엔진의 마지막 서버도 아니면 끝낸다. */
  private settle(entry: Entry): void {
    if (entry.owners === 0 && ![...this.latest.values()].includes(entry)) void this.stop(entry)
  }

  private start(executable: string, profile: OpenCodeServerProfile): Entry {
    const entry: Entry = {
      key: profile.key,
      owners: 0,
      running: false,
      ended: new AbortController()
    }
    this.entries.set(profile.key, entry)
    this.alive.add(entry)
    const { signal } = entry.ended
    const ended = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => {
        // 끝났거나 닫히는 서버는 새 대화에 쓰지 않는다
        if (this.entries.get(entry.key) === entry) this.entries.delete(entry.key)
        reject(signal.reason)
      })
    })
    const before = this.stored
    const own = Promise.withResolvers<boolean>()
    this.stored = own.promise
    const launched = before.then((stored) => {
      if (stored) own.resolve(true)
      return this.launch(entry, executable, profile)
    })
    entry.ready = Promise.race([launched, ended]).then(
      (server) => {
        entry.running = true
        own.resolve(true)
        return server
      },
      (error) => {
        own.resolve(before)
        void this.stop(entry)
        throw error
      }
    )
    return entry
  }

  private async launch(
    entry: Entry,
    executable: string,
    profile: OpenCodeServerProfile
  ): Promise<OpenCodeServer> {
    const started = Date.now()
    const { signal } = entry.ended
    const end = (message: string): void => entry.ended.abort(new Error(message))
    const timer = setTimeout(
      () => end('OpenCode 서버가 제한 시간 안에 준비되지 않았습니다.'),
      START_MS
    )
    for (const file of [profile.policy, profile.instructions])
      if (file) await writeOpenCodeFile(file)
    signal.throwIfAborted()
    const password = randomBytes(32).toString('base64url')
    const child = this.deps.spawnProcess(executable, ARGUMENTS, {
      cwd: profile.cwd,
      env: { ...profile.environment, OPENCODE_PASSWORD: password },
      // 오류 출력은 받지 않는다 — 제공자의 오류에 비밀값이 섞일 수 있다
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true
    })
    entry.child = child
    child.once('error', (error) => end(`OpenCode 서버를 실행하지 못했습니다. ${error.message}`))
    child.once('exit', () => {
      this.alive.delete(entry)
      end('OpenCode 서버가 종료되었습니다. 실행 파일과 설정을 확인해 주세요.')
    })
    child.stdin!.on('error', () => undefined)
    const url = await listeningAddress(child.stdout!)
    const client = createOpenCodeClient({ url, password, fetchImpl: this.deps.fetchImpl })
    const { version } = await client.server.info()
    const events = new OpenCodeEventHub({
      open: (options) => client.event.subscribe(options),
      signal,
      lost: (error) => {
        entry.ended.abort(error)
        void this.stop(entry)
      }
    })
    await events.ready()
    clearTimeout(timer)
    events.subscribe(
      ({ type }) => CHANGES.has(type),
      () => this.announce()
    )
    const policy = { path: profile.environment.OPENCODE_CONFIG!, content: profile.policy?.content }
    const { mcp } = this.deps
    const { reported } = this
    const own = (directory: string): OpenCodeFolderMcp =>
      new OpenCodeFolderMcp({ ...mcp, client, events, directory, policy, signal, reported })
    const folders = new OpenCodeFolders(
      { client, events, idle: this.idle, signal, mcp: mcp && own },
      this.deps.folderIdleMs
    )
    getLogger()
      .child('opencode')
      .info('opencode.server.started', { version, ms: Date.now() - started })
    return { version, started, client, events, folders, policy, signal }
  }

  /** 여러 MCP가 함께 이어지면 이벤트도 함께 온다. 모아서 한 번 알린다. */
  private announce(): void {
    this.changing ??= setTimeout(() => {
      this.changing = undefined
      this.changed?.()
    }, ANNOUNCE_MS).unref()
  }

  private stop(entry: Entry): Promise<void> {
    return (entry.stopping ??= this.finish(entry))
  }

  /** stdin을 닫으면 서버가 MCP까지 정리하고 끝난다. 늦으면 프로세스 트리를 끝낸다. */
  private async finish(entry: Entry): Promise<void> {
    entry.ended.abort(new Error('OpenCode 서버를 닫았습니다.'))
    const { child } = entry
    // 뜨지 못했거나 이미 끝났다. 끝난 프로세스의 번호는 다른 프로그램의 것일 수 있다
    if (!child?.pid || !this.alive.has(entry)) return void this.alive.delete(entry)
    const done = Promise.withResolvers<void>()
    child.once('exit', () => done.resolve())
    const timer = setTimeout(() => void this.deps.killTree(child).then(done.resolve), CLOSE_MS)
    child.stdin!.end()
    await done.promise
    clearTimeout(timer)
  }
}

/** 앱이 값을 채운 모델 가운데 카탈로그에 있는 것을 `known`에 더한다. 그런 모델에만 나온 날이 있다. */
async function recognize(
  { client, folders }: OpenCodeServer,
  filled: readonly string[],
  directory: string,
  known: Set<string>,
  signal?: AbortSignal
): Promise<boolean> {
  if (!filled.length) return false
  const folder = await folders.acquire(directory, signal)
  try {
    const location = { directory: folder.directory }
    const limit = signal ?? AbortSignal.timeout(CHECK_MS)
    const { data } = await client.model.list({ location }, { signal: limit })
    const released = data.filter(({ time }) => time.released > 0)
    const names = released.map(({ providerID, id }) => `${providerID}/${id}`)
    const found = names.filter((name) => filled.includes(name))
    for (const name of found) known.add(name)
    return found.length > 0
  } finally {
    folder.release()
  }
}

/** 서버는 첫 줄에 주소를 JSON으로 적는다. */
async function listeningAddress(output: Readable): Promise<string> {
  const line = await new Promise<string>((resolve) =>
    createInterface({ input: output }).once('line', resolve)
  )
  try {
    const { url } = JSON.parse(line) as { url: string }
    if (/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) return url
  } catch {
    /* 주소가 아니다 */
  }
  throw new Error('OpenCode 서버의 주소를 읽지 못했습니다.')
}

function readVersion(executable: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      executable,
      ['--version'],
      { encoding: 'utf8', timeout: START_MS, windowsHide: true },
      (error, stdout) => (error ? reject(error) : resolve(stdout))
    )
  })
}

/** Windows는 부모만 끝내면 자식이 남는다. 다른 OS에서는 서버가 신호를 받고 자식을 정리한다. */
function killTree(child: ChildProcess): Promise<void> {
  if (process.platform !== 'win32') {
    child.kill()
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    execFile(
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'),
      ['/PID', String(child.pid), '/T', '/F'],
      { windowsHide: true, timeout: KILL_MS },
      (error) => {
        if (error && child.exitCode === null) child.kill()
        resolve()
      }
    )
  })
}

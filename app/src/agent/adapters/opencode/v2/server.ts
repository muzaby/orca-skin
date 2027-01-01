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
import { OpenCodeEventHub } from './event-hub'
import { OpenCodeFolders, OpenCodeIdleFolders } from './folders'
import {
  openCodeServerProfile,
  writeOpenCodeFile,
  type OpenCodeServerProfile
} from './server-profile'
import type { OpenCodePolicySource } from './policy'

const ARGUMENTS = ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0']
const START_MS = 15_000
/** 셸은 에이전트 호스트를 3초 뒤에 강제로 끝낸다. 대화를 끝내는 시간(`END_MS`)까지 합해 그보다 짧아야 한다. */
const CLOSE_MS = 800
const KILL_MS = 1_000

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
  stopping?: Promise<void>
}

interface Dependencies {
  dataDirectory: string
  executablePath: () => string | undefined
  fetchImpl: typeof fetch
  folderIdleMs?: number
}
const defaults = { spawnProcess: spawn, readVersion, killTree }

/** 이 앱이 띄운 서버만 다룬다. 이미 떠 있는 서버나 터미널의 OpenCode에는 접속하지 않는다. */
export class OpenCodeServers {
  private readonly entries = new Map<string, Entry>()
  /** 아직 끝나지 않은 서버 전부 — 새 대화에 쓰지 않기로 한 것도 들어 있다. */
  private readonly alive = new Set<Entry>()
  private readonly latest = new Map<string, Entry>()
  private readonly idle = new OpenCodeIdleFolders()
  private judged?: { identity: string; cli: Promise<OpenCodeCli> }
  private closed?: Promise<void>
  private readonly deps: Dependencies & typeof defaults

  constructor(deps: Dependencies & Partial<typeof defaults>) {
    this.deps = { ...defaults, ...deps }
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

  async acquire(request: OpenCodeServerRequest): Promise<OpenCodeServerLease> {
    const cli = await this.cli()
    if (this.closed) throw new Error('OpenCode 서버 관리자가 종료되었습니다.')
    if (!cli.usable) throw new OpenCodeUnavailableError(cli.message, cli.reason)
    const profile = openCodeServerProfile({
      executable: openCodeExecutableIdentity(cli.path),
      dataDirectory: this.deps.dataDirectory,
      config: request.config,
      env: request.env,
      cwd: request.cwd,
      instructions: request.instructions
    })
    const entry = this.entries.get(profile.key) ?? this.start(cli.path, profile)
    entry.owners++
    const previous = this.latest.get(request.engine)
    this.latest.set(request.engine, entry)
    if (previous) this.settle(previous)
    if (!entry.running) request.onStarting?.()
    const server = await entry.ready!
    let released = false
    return {
      ...server,
      release: () => {
        if (released) return
        released = true
        entry.owners--
        this.settle(entry)
      }
    }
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
    entry.ready = Promise.race([this.launch(entry, executable, profile), ended]).then(
      (server) => {
        entry.running = true
        return server
      },
      (error) => {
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
    const folders = new OpenCodeFolders(
      { client, events, idle: this.idle, signal },
      this.deps.folderIdleMs
    )
    getLogger()
      .child('opencode')
      .info('opencode.server.started', { version, ms: Date.now() - started })
    const policy = { path: profile.environment.OPENCODE_CONFIG!, content: profile.policy?.content }
    return { version, started, client, events, folders, policy, signal }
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

// 0376 — Claude CLI 프로세스를 흉내 낸다. 실제 CLI(2.1.358)로 잰 것만 옮겼다(plan §8).
//   · 켜는 요청은 연결이 끝날 때까지 그 뒤의 요청과 질문을 모두 막는다. 끄는 요청은 연결 중이어도 바로 끝난다.
//   · 켜고 끈 것은 프로젝트에 저장된다. 줄 선 켜기는 저장되지 않는다. 답보다 저장이 늦어 프로세스가 끝나야 모두 적힌다.
//   · 첫 질문은 CLI가 정한 시간까지 연결을 기다린다. stdio MCP는 한 묶음씩 띄운다. 30초가 지나면 실패다.
//   · 프로세스가 끝나면 답하지 않은 요청이 모두 실패한다.
// 보호 시험의 토대라 구현자가 고치지 않는다.
import type { McpServerStatus, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import { vi } from 'vitest'

type Status = McpServerStatus['status']

/** 가짜 시계가 `node:timers/promises`에도 닿게 한다. `vi.mock`의 공장에서 부른다. */
export const timersPromises = (): object => ({
  setTimeout: (ms: number, value?: unknown, options?: { signal?: AbortSignal }) =>
    new Promise((resolve, reject) => {
      const signal = options?.signal
      const abort = (): void => {
        clearTimeout(timer)
        reject(signal?.reason)
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', abort)
        resolve(value)
      }, ms)
      if (signal?.aborted) abort()
      else signal?.addEventListener('abort', abort, { once: true })
    })
})

/** 끝나지 않는다 */
export const NEVER = Infinity
const step = (): Promise<void> => new Promise((done) => setTimeout(done, 10))
async function pause(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 10) await step()
}
/** CLI가 연결을 포기하는 때 */
const GIVES_UP_MS = 30_000
/** 입력이 끝난 뒤 저장을 마치고 나가는 데 걸리는 시간 */
const LEAVES_MS = 50

export interface FakeMcp {
  source?: string
  /** 연결하는 데 걸리는 시간(ms) */
  takes?: number
  /** 연결이 거절된다 */
  refuses?: boolean
  /** 꺼짐이 저장돼 있다 */
  off?: boolean
  /** 처음에는 목록에 없다. 이 시간(ms) 뒤에 나타난다. */
  listedAfter?: number
}

/** 한 프로세스의 MCP */
export class FakeClaudeMcp {
  /** `on 이름` · `off 이름` */
  readonly calls: string[] = []
  reads = 0
  private readonly states = new Map<string, Status>()
  private readonly unlisted = new Set<string>()
  private turn: Promise<unknown>
  /** 시작할 때의 연결이 모두 끝났다 */
  readonly settled: Promise<unknown>

  constructor(
    readonly servers: Record<string, FakeMcp>,
    options: { boots?: number; batch?: number } = {},
    private readonly save: (name: string, enabled: boolean) => void = () => undefined
  ) {
    this.turn = options.boots ? pause(options.boots) : Promise.resolve()
    const names = Object.keys(servers)
    for (const name of names) {
      const { off, listedAfter } = servers[name]
      this.states.set(name, off ? 'disabled' : 'pending')
      if (listedAfter === undefined) continue
      this.unlisted.add(name)
      void pause(listedAfter).then(() => this.unlisted.delete(name))
    }
    const waiting = names.filter((name) => !servers[name].off)
    const connect = async (): Promise<void> => {
      for (let name = waiting.shift(); name; name = waiting.shift()) await this.connect(name)
    }
    this.settled = Promise.all(Array.from({ length: options.batch ?? names.length }, connect))
  }

  state(name: string): Status | undefined {
    return this.states.get(name)
  }

  /** 연결된 뒤에 끊긴다 */
  drop(name: string): void {
    this.states.set(name, 'failed')
  }

  /** 끊긴 원격 MCP가 스스로 다시 연결된다 */
  recover(name: string): void {
    this.states.set(name, 'connected')
  }

  mcpServerStatus = vi.fn((): Promise<McpServerStatus[]> =>
    this.inOrder(() => {
      this.reads++
      return [...this.states]
        .filter(([name]) => !this.unlisted.has(name))
        .map(([name, status]) => ({ name, status, source: this.servers[name].source ?? 'user' }))
    })
  )

  toggleMcpServer = vi.fn((name: string, enabled: boolean): Promise<void> => {
    this.calls.push(`${enabled ? 'on' : 'off'} ${name}`)
    return this.inOrder(async () => {
      this.save(name, enabled)
      this.states.set(name, enabled ? 'pending' : 'disabled')
      if (enabled && !(await this.connect(name))) throw new Error('ECONNREFUSED')
    })
  })

  /** CLI는 요청을 하나씩 처리한다. */
  inOrder<T>(work: () => T | Promise<T>): Promise<T> {
    const result = this.turn.then(work)
    this.turn = result.catch(() => undefined)
    return result
  }

  private async connect(name: string): Promise<boolean> {
    const { takes = 0, refuses } = this.servers[name]
    const givesUp = takes > GIVES_UP_MS
    if (takes) await pause(givesUp ? GIVES_UP_MS : takes)
    if (this.states.get(name) !== 'pending') return true
    const connected = !refuses && !givesUp
    this.states.set(name, connected ? 'connected' : 'failed')
    return connected
  }
}

/** 끝날 때까지 가짜 시계를 돌리고 걸린 시간을 센다. */
export async function timed<T>(work: Promise<T>): Promise<{ value: T; took: number }> {
  const from = Date.now()
  let done = false
  void work.then(
    () => (done = true),
    () => (done = true)
  )
  await vi.advanceTimersByTimeAsync(0)
  while (!done) await vi.advanceTimersByTimeAsync(10)
  const took = Date.now() - from
  return { value: await work, took }
}

export interface FakeCliOptions {
  cwd?: string
  env?: Record<string, string | undefined>
  settings?: string
  settingSources?: string[]
  strictMcpConfig?: boolean
  persistSession?: boolean
  resume?: string
  mcpServers?: Record<string, { type?: string }>
  abortController?: AbortController
  hooks?: { PreToolUse?: { hooks: ((...args: never[]) => Promise<unknown>)[] }[] }
}

/** 모델에 닿은 질문 */
interface Received {
  text: string
  at: number
  /** 그때의 MCP 상태 */
  mcp: Record<string, Status | undefined>
}

/** SDK의 `query()`가 띄운 프로세스 하나 */
export class FakeCli {
  readonly startedAt = Date.now()
  closedAt: number | undefined
  readonly received: Received[] = []
  readonly mcp: FakeClaudeMcp
  private readonly out: SDKMessage[] = []
  private wake: () => void = () => undefined
  private readonly closed = Promise.withResolvers<never>()

  constructor(
    readonly options: FakeCliOptions,
    /** 뜨는 데 걸리는 시간(ms) */
    private readonly boots: number,
    servers: Record<string, FakeMcp>,
    save: (name: string, enabled: boolean) => void
  ) {
    const batch = Number(this.env('MCP_SERVER_CONNECTION_BATCH_SIZE') ?? 3)
    this.mcp = new FakeClaudeMcp(servers, { boots, batch }, save)
    this.closed.promise.catch(() => undefined)
    options.abortController?.signal.addEventListener('abort', () => this.end())
  }

  /** 첫 대답을 할 수 있게 된 때 */
  get readyAt(): number {
    return this.startedAt + this.boots
  }

  /** CLI가 보는 환경변수. 설정의 것이 이긴다. */
  env(name: string): string | undefined {
    const settings = JSON.parse(this.options.settings ?? '{}') as { env?: Record<string, string> }
    return settings.env?.[name] ?? this.options.env?.[name]
  }

  emit(message: object): void {
    this.out.push({ session_id: 's1', uuid: crypto.randomUUID(), ...message } as SDKMessage)
    this.wake()
  }

  async read(prompt: string | AsyncIterable<SDKUserMessage>): Promise<void> {
    const outside = Object.values(this.options.mcpServers ?? {}).some(({ type }) => type !== 'sdk')
    const wait = Number(this.env('CLAUDE_CODE_MCP_STARTUP_WAIT_MS') ?? (outside ? GIVES_UP_MS : 0))
    const messages = typeof prompt === 'string' ? [{ message: { content: prompt } }] : prompt
    for await (const { message } of messages) {
      const text = JSON.stringify(message.content)
      await this.mcp.inOrder(async () => {
        const left = this.startedAt + wait - Date.now()
        if (left > 0) await Promise.race([this.mcp.settled, pause(left)])
        if (this.closedAt) return
        const mcp = Object.fromEntries(
          Object.keys(this.mcp.servers).map((name) => [name, this.mcp.state(name)])
        )
        this.received.push({ text, at: Date.now(), mcp })
        this.emit({ type: 'system', subtype: 'init', model: 'm' })
        this.emit({
          type: 'assistant',
          parent_tool_use_id: null,
          message: { id: 'm1', role: 'assistant', content: [{ type: 'text', text: '답' }] }
        })
        const usage = { input_tokens: 1, output_tokens: 1 }
        const cost = { duration_ms: 1, num_turns: 1, total_cost_usd: 0, usage }
        this.emit({ type: 'result', subtype: 'success', is_error: false, result: '답', ...cost })
      })
    }
    await this.mcp.inOrder(() => pause(LEAVES_MS))
    this.end()
  }

  end(): void {
    this.closedAt ??= Date.now()
    this.closed.reject(new Error('Query closed before response received'))
    this.wake()
  }

  private answer<T>(request: Promise<T>): Promise<T> {
    return Promise.race([request, this.closed.promise])
  }

  close = (): void => this.end()
  mcpServerStatus = (): Promise<McpServerStatus[]> => this.answer(this.mcp.mcpServerStatus())
  toggleMcpServer = (name: string, enabled: boolean): Promise<void> =>
    this.answer(this.mcp.toggleMcpServer(name, enabled))
  setModel = async (): Promise<void> => undefined
  setPermissionMode = async (): Promise<void> => undefined
  applyFlagSettings = async (): Promise<void> => undefined
  interrupt = async (): Promise<void> => undefined

  async *[Symbol.asyncIterator](): AsyncIterator<SDKMessage> {
    for (;;) {
      for (let next = this.out.shift(); next; next = this.out.shift()) yield next
      if (this.closedAt) return
      await new Promise<void>((done) => (this.wake = done))
    }
  }
}

/** 한 컴퓨터에서 도는 CLI들. 저장된 꺼짐을 함께 본다. */
export class FakeClaude {
  /** CLI가 뜨는 데 걸리는 시간(ms) */
  boots = 400
  servers: Record<string, FakeMcp> = {}
  readonly off = new Set<string>()
  /** 대화의 프로세스. 띄운 차례다. */
  readonly chats: FakeCli[] = []
  /** MCP를 넘겨받지 않은 채 잠깐 띄운 프로세스 */
  readonly helpers: FakeCli[] = []

  /** `vi.mock('@anthropic-ai/claude-agent-sdk')`에 끼운다. */
  readonly sdk = {
    createSdkMcpServer: ({ name }: { name: string }) => ({ type: 'sdk', name }),
    query: ({
      prompt,
      options
    }: {
      prompt: string | AsyncIterable<SDKUserMessage>
      options: FakeCliOptions
    }): FakeCli => {
      const alone = !!options.strictMcpConfig
      const known: Record<string, FakeMcp> = alone
        ? Object.fromEntries(Object.keys(options.mcpServers ?? {}).map((name) => [name, {}]))
        : this.servers
      const servers = Object.fromEntries(
        Object.entries(known).map(([name, server]) => [
          name,
          { ...server, off: this.off.has(name) }
        ])
      )
      const unsaved = new Map<string, boolean>()
      const cli = new FakeCli(options, this.boots, servers, (name, enabled) => {
        if (alone) unsaved.set(name, enabled)
        else this.save(name, enabled)
      })
      ;(alone ? this.helpers : this.chats).push(cli)
      const close = cli.end.bind(cli)
      cli.end = () => {
        for (const [name, enabled] of unsaved) this.save(name, enabled)
        close()
      }
      void cli.read(prompt)
      return cli
    }
  }

  private save(name: string, enabled: boolean): void {
    if (enabled) this.off.delete(name)
    else this.off.add(name)
  }
}

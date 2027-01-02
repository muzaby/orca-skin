// 0372 — 실측한 OpenCode 2.x 서버의 MCP 등록 · 연결 규칙을 흉내 낸다(규칙과 실측은 0372 plan §8).
// 실제 CLI로는 만들 수 없는 순서를 만드는 데 쓴다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import type { ExtensionControl } from '../../../../node/adapters/common/extension-control'
import type { ManagedMcpRuntime } from '../../../../node/adapters/common/managed-mcp'
import type { OpenCodeClient, OpenCodeEvent } from './client'
import type { OpenCodeHubItem } from './event-hub'
import { OpenCodeFolderMcp, type OpenCodeMcpConfig } from './mcp'

export type FakeStatus = 'connected' | 'pending' | 'disabled' | 'failed' | 'needs_auth'
interface Server {
  config: OpenCodeMcpConfig
  status: FakeStatus
}
type Document = {
  type: 'document'
  path?: string
  info: { mcp?: { timeout?: object; servers?: Record<string, object> } }
}

export const DIRECTORY = '/work'
export const POLICY = '/data/policy.json'
export const local = (name: string, extra: object = {}): OpenCodeMcpConfig =>
  ({ type: 'local', command: [name], ...extra }) as OpenCodeMcpConfig

/** 앱에 내장한 MCP 하나. 언급하는 이름과 서버에 등록하는 이름이 다르다. */
export function builtin(sourceId: string): ManagedMcpRuntime {
  const plugin = {
    identity: { kind: 'builtin', sourceId, name: sourceId, mentionId: sourceId },
    server: { descriptor: { id: sourceId, version: '1' } },
    authorized: () => true,
    credentialRevision: () => 1
  } as never
  const snapshot = { revision: 1, users: {}, plugins: new Map([[sourceId, plugin]]) }
  const endpoints = new Map([[sourceId, { url: 'http://bridge', token: 'token' }]])
  return {
    peek: () => snapshot,
    snapshot: () => snapshot,
    acquire: async () => ({ endpoints, release: async () => undefined })
  }
}

export class FakeMcpServer {
  /** 받은 요청 — `add docs` · `connect docs` · `disconnect docs` · `remove docs` · `config` · `list` */
  readonly calls: string[] = []
  readonly servers = new Map<string, Server>()
  /** 전역 설정 · 프로젝트 설정 · 엔진 설정 */
  global: Record<string, object> = {}
  project: Record<string, object> = {}
  engine: Record<string, object> = {}
  /** 연결의 결과. 약속을 돌려주면 그때까지 연결 중이다. */
  outcome: (name: string) => Promise<FakeStatus> | FakeStatus = () => 'connected'
  /** 요청을 처리하기 앞. 기다리게 하거나 던진다. */
  before?: (call: string) => Promise<void> | void
  /** 앱에서 켜고 끈 값 */
  choices: Record<string, boolean> = {}
  /** 앱이 켜고 끈 값을 준다. */
  controlled = true
  managed?: ManagedMcpRuntime
  /** 서버가 끝나는 신호 */
  readonly end = new AbortController()
  readonly reported = new Set<string>()
  private readonly busy = new Map<string, Promise<unknown>>()
  private readonly listeners = new Set<{
    select(event: OpenCodeEvent): boolean
    receive(item: OpenCodeHubItem): void
  }>()

  open(): OpenCodeFolderMcp {
    const control = { global: () => this.choices } as ExtensionControl
    return new OpenCodeFolderMcp({
      client: this.client,
      events: {
        subscribe: (select: (event: OpenCodeEvent) => boolean, receive: never) => {
          const listener = { select, receive }
          this.listeners.add(listener)
          return () => void this.listeners.delete(listener)
        }
      } as never,
      directory: DIRECTORY,
      policy: { path: POLICY },
      signal: this.end.signal,
      reported: this.reported,
      control: this.controlled ? control : undefined,
      managed: this.managed
    })
  }

  /** 목록 요청을 뺀 것 */
  get changes(): string[] {
    return this.calls.filter((call) => call.includes(' '))
  }

  get subscriptions(): number {
    return this.listeners.size
  }

  status(): Record<string, FakeStatus> {
    return Object.fromEntries([...this.servers].map(([name, { status }]) => [name, status]))
  }

  /** 설정 파일을 고쳤다. */
  updated(directory?: string): void {
    const event = { type: 'config.updated', ...(directory ? { location: { directory } } : {}) }
    for (const { select, receive } of [...this.listeners])
      if (select(event as unknown as OpenCodeEvent))
        receive({ type: 'event', event: event as unknown as OpenCodeEvent })
  }

  /** 서버가 폴더를 닫았다 열었다. 앱이 등록한 것이 없어진다. */
  reopen(): void {
    this.servers.clear()
  }

  private documents(): Document[] {
    const document = (servers: Record<string, object>, path?: string): Document => ({
      type: 'document',
      ...(path ? { path } : {}),
      info: { mcp: { servers } }
    })
    return [
      document(this.global, '/home/opencode.json'),
      document({}, POLICY),
      document(this.project, `${DIRECTORY}/opencode.json`),
      document(this.engine)
    ]
  }

  private async call(call: string): Promise<void> {
    this.calls.push(call)
    await this.before?.(call)
    this.end.signal.throwIfAborted()
  }

  /** 같은 이름의 요청은 앞의 것이 끝나야 처리한다. */
  private inTurn<T>(name: string, work: () => Promise<T>): Promise<T> {
    const next = (this.busy.get(name) ?? Promise.resolve()).then(work)
    this.busy.set(
      name,
      next.catch(() => undefined)
    )
    return next
  }

  private find(name: string): Server {
    const server = this.servers.get(name)
    if (!server) throw Object.assign(new Error('secret-name'), { name: 'McpServerNotFoundError' })
    return server
  }

  private readonly client = {
    config: {
      get: async () => {
        await this.call('config')
        return structuredClone(this.documents())
      }
    },
    mcp: {
      list: async () => {
        await this.call('list')
        return {
          data: [...this.servers].map(([name, { status }]) => ({ name, status: { status } }))
        }
      }
    },
    experimental: {
      mcp: {
        add: ({ server: name, config }: { server: string; config: OpenCodeMcpConfig }) =>
          this.inTurn(name, async () => {
            await this.call(`add ${name}`)
            if (!config.disabled) throw new Error('켜진 채로 등록했다')
            this.servers.set(name, { config, status: 'disabled' })
          }),
        remove: ({ server: name }: { server: string }) =>
          this.inTurn(name, async () => {
            await this.call(`remove ${name}`)
            this.find(name)
            this.servers.delete(name)
          }),
        connect: ({ server: name }: { server: string }) =>
          this.inTurn(name, async () => {
            await this.call(`connect ${name}`)
            const server = this.find(name)
            server.status = 'pending'
            server.status = await this.outcome(name)
          }),
        disconnect: ({ server: name }: { server: string }) =>
          this.inTurn(name, async () => {
            await this.call(`disconnect ${name}`)
            this.find(name).status = 'disabled'
          })
      }
    }
  } as unknown as OpenCodeClient
}

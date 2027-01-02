import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import type { ComposerCatalogData } from '../../../../shared/composer-catalog'
import type { OpenCodePreferences } from '../../../../shared/harness'
import type { ClassifiedError } from '../../../../shared/ipc'
import type {
  CompleteRequest,
  LiveTurn,
  SessionAdapter
} from '../../../../node/adapters/common/types'
import type { HarnessListedModel } from '../../common/harness-config'
import type { TurnRequest } from '../../common/turn'
import { openCodeCatalog, OpenCodeLists } from './catalog'
import { openCodeChannel, type OpenCodeChannel, type OpenCodeConnection } from './channel'
import { openCodeChanges } from './choice'
import { OPENCODE_DESCRIPTOR } from './descriptor'
import { classifyOpenCodeError } from './errors'
import type { OpenCodeFolderMcp } from './mcp'
import type { OpenCodeServers } from './server'

/** 셸은 에이전트 호스트를 3초 뒤에 강제로 끝낸다. 서버를 닫는 시간(`CLOSE_MS` · `KILL_MS`)까지 합해 그보다 짧아야 한다. */
const END_MS = 1_000

type Request = Pick<TurnRequest, 'cwd' | 'env' | 'providerSettings'> & {
  instructions?: string
}
type Connection = OpenCodeConnection & { mcp?: OpenCodeFolderMcp }

export class OpenCodeAdapter implements SessionAdapter {
  readonly id = 'opencode' as const
  readonly acpPrompt = true as const
  readonly reportsWaitPhases = true as const
  private readonly channels = new Set<OpenCodeChannel>()

  constructor(
    private readonly servers: OpenCodeServers,
    private readonly preferences: () => OpenCodePreferences | undefined,
    /** 모든 대화에 같은 지시문. 대화가 아닌 일도 이것을 넘겨야 대화와 같은 서버를 쓴다. */
    private readonly instructions: () => string | undefined = () => undefined
  ) {}

  agentSpawnEnv(): Record<string, never> {
    return {}
  }

  describe(): typeof OPENCODE_DESCRIPTOR {
    return OPENCODE_DESCRIPTOR
  }

  executableIdentity(): string | undefined {
    return this.servers.executableIdentity()
  }

  async isInstalled(): ReturnType<SessionAdapter['isInstalled']> {
    const { path, ...cli } = await this.servers.cli()
    return { ...cli, installed: cli.reason !== 'missing', binPath: path }
  }

  async *install(): ReturnType<SessionAdapter['install']> {
    const cli = await this.servers.cli()
    yield { step: 'failed', error: cli.usable ? undefined : cli.message, done: true }
  }

  /** 설정이 바뀌었다. 새 대화는 새 서버에서 시작한다. */
  extensionsChanged(): void {
    this.servers.retireAll()
  }

  /** 앱에서 MCP를 켜고 껐거나 앱이 관리하는 MCP를 고쳤다. */
  reconcileConnections(): Promise<void> {
    return this.servers.reconcile()
  }

  onResourcesChanged(listener: () => void): void {
    this.servers.changed = listener
  }

  catalog: NonNullable<SessionAdapter['catalog']> = async (entry, config) =>
    openCodeCatalog(entry, config)

  /** 입력란의 목록을 읽는 동안 서버와 폴더를 잡고 있는다. MCP는 `activate`를 불러야 연결한다. */
  prepareComposer: NonNullable<SessionAdapter['prepareComposer']> = async (req) => {
    const connection = await this.connect({ ...req, instructions: this.instructions() })
    const { client, directory, signal, mcp } = connection
    const lists = new OpenCodeLists(client, directory, req.providerSettings?.settings, req.env)
    const readers: {
      [K in keyof ComposerCatalogData]: (
        signal: AbortSignal,
        refresh?: boolean
      ) => Promise<ComposerCatalogData[K]>
    } = {
      agents: (signal) => lists.agents(signal),
      models: (signal) => lists.models(signal),
      plugins: (signal) => lists.plugins(signal),
      mcp: async (signal, refresh) => (await mcp?.read(signal, refresh)) ?? []
    }
    return {
      generation: randomUUID(),
      signal,
      activate: () => mcp?.activate(),
      read: async (part, signal, refresh) => {
        await connection.ready(signal)
        return readers[part](signal, refresh)
      },
      release: async () => connection.release()
    }
  }

  /** 엔진 없이 사용자의 OpenCode 설정만으로 제공자의 모델을 읽는다. */
  async listProviderModels(
    provider: string,
    { signal, env }: { signal: AbortSignal; env?: Readonly<Record<string, string>> }
  ): Promise<HarnessListedModel[]> {
    const connection = await this.connect(
      { cwd: this.servers.directory, env, instructions: this.instructions() },
      signal
    )
    try {
      const lists = new OpenCodeLists(connection.client, connection.directory)
      const models = await lists.models(signal)
      const found = models.filter(({ id }) => id.startsWith(`${provider}/`))
      if (!found.length) throw new Error(`OpenCode에 '${provider}' 제공자의 모델이 없습니다.`)
      return found
    } finally {
      connection.release()
    }
  }

  sendMessage(req: TurnRequest): LiveTurn {
    // 보존 뒤 복구한 대화는 서버의 ID가 앱의 ID와 다르다
    const nativeId = req.nativeSessionId ?? req.sessionId
    const route = new Map([[nativeId, req.sessionId]])
    const { shared, session } = req.extensions.systemPromptParts ?? {
      session: req.extensions.systemPromptAppend
    }
    const channel = openCodeChannel(
      { ...req, sessionId: nativeId },
      {
        connect: (onStarting, signal) =>
          this.connect({ ...req, instructions: shared }, signal, onStarting),
        instructions: session,
        autoApprove: () => this.preferences()?.autoApprovePermissions === true,
        route: (id) => route.get(id) ?? id
      }
    )
    this.channels.add(channel)
    void channel.closed.then(() => this.channels.delete(channel))
    return channel
  }

  /** 대화를 남기지 않고 한 번 답을 받는다. 제목을 만드는 데 쓴다. */
  async complete({ prompt, model, signal, ...req }: CompleteRequest): Promise<string> {
    const connection = await this.connect(
      { ...req, cwd: req.cwd ?? homedir(), instructions: this.instructions() },
      signal
    )
    const { client, directory } = connection
    try {
      await connection.ready(signal)
      const chosen = await openCodeChanges(connection, {}, { model }, signal)
      const { id: sessionID } = await client.session.create(
        { location: { directory }, title: 'Orcinus orca', ...chosen },
        { signal }
      )
      try {
        return (await client.session.generate({ sessionID, prompt }, { signal })).text
      } finally {
        await client.session.remove({ sessionID }).catch(() => undefined)
      }
    } catch (error) {
      throw new Error(classifyOpenCodeError(error).message, { cause: error })
    } finally {
      connection.release()
    }
  }

  classifyError(error: unknown): ClassifiedError {
    return classifyOpenCodeError(error)
  }

  /** 하위 작업이 도는 채로 서버를 닫으면 다음에 켠 터미널이 그 작업을 이어서 실행한다. 대화를 먼저 끝낸다. */
  async close(): Promise<void> {
    const ended = Promise.all([...this.channels].map((channel) => channel.close()))
    await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, END_MS))])
    await this.servers.close()
  }

  private async connect(
    { cwd, env, providerSettings, instructions }: Request,
    signal?: AbortSignal,
    onStarting?: () => void
  ): Promise<Connection> {
    const server = await this.servers.acquire(
      {
        engine: providerSettings?.providerKey ?? '',
        config: providerSettings?.settings,
        env,
        cwd,
        instructions,
        onStarting
      },
      signal
    )
    try {
      const folder = await server.folders.acquire(cwd, signal)
      return {
        ...server,
        directory: folder.directory,
        mcp: folder.mcp,
        ready: (signal) => folder.ready(signal),
        release: () => {
          folder.release()
          server.release()
        }
      }
    } catch (error) {
      server.release()
      throw error
    }
  }
}

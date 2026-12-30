import { homedir } from 'node:os'
import type { OpenCodePreferences } from '../../../../shared/harness'
import type { ClassifiedError } from '../../../../shared/ipc'
import type {
  CompleteRequest,
  LiveTurn,
  SessionAdapter
} from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { openCodeChannel, type OpenCodeChannel, type OpenCodeConnection } from './channel'
import { openCodeChanges } from './choice'
import { OPENCODE_DESCRIPTOR } from './descriptor'
import { classifyOpenCodeError } from './errors'
import type { OpenCodeServers } from './server'

/** 셸은 에이전트 호스트를 3초 뒤에 강제로 끝낸다. 서버를 닫는 시간(`CLOSE_MS` · `KILL_MS`)까지 합해 그보다 짧아야 한다. */
const END_MS = 1_000

type Request = Pick<TurnRequest, 'cwd' | 'env' | 'providerSettings'> & {
  instructions?: string
}

export class OpenCodeAdapter implements SessionAdapter {
  readonly id = 'opencode' as const
  readonly acpPrompt = true as const
  readonly reportsWaitPhases = true as const
  private readonly channels = new Set<OpenCodeChannel>()

  constructor(
    private readonly servers: OpenCodeServers,
    private readonly preferences: () => OpenCodePreferences | undefined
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
    const connection = await this.connect({ ...req, cwd: req.cwd ?? homedir() }, signal)
    const { client, directory } = connection
    try {
      await connection.ready(signal)
      const chosen = await openCodeChanges(client, directory, {}, { model }, signal)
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
  ): Promise<OpenCodeConnection> {
    const server = await this.servers.acquire({
      engine: providerSettings?.providerKey ?? '',
      config: providerSettings?.settings,
      env,
      cwd,
      instructions,
      onStarting
    })
    try {
      const folder = await server.folders.acquire(cwd, signal)
      return {
        ...server,
        directory: folder.directory,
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

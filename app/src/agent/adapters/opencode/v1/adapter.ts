// /v2/client is the flat-parameter client export used by OpenCode 1.x.
import type { ComposerCatalogData } from '../../../../shared/composer-catalog'
import type { AgentEnvironment, ClassifiedError } from '../../../../shared/ipc'
import { isRecord } from '../../../../shared/obj'
import type { openFileDatabase } from '../../../../node/infra/db/file-database'
import { reportError } from '../../../../node/infra/error-report'
import type { HarnessListedModel } from '../../common/harness-config'
import type {
  ManagedMcpRuntime,
  ManagedMcpSnapshot
} from '../../../../node/adapters/common/managed-mcp'
import type {
  NativeHistoryRequest,
  NativeHistoryResult
} from '../../../../node/adapters/common/native-history'
import { routeNativeSession } from '../../../../node/adapters/common/recovery'
import type { TurnRequest } from '../../common/turn'
import { routedExtension } from '../../common/acp-background-facts'
import type { OoAcpExtensionNotification } from '../../common/acp-extensions'
import type {
  CompleteRequest,
  LiveTurn,
  SessionAdapter
} from '../../../../node/adapters/common/types'
import type { OpenCodeServer } from '../implementation'
import { openCodeCatalog } from './catalog'
import { openCodeChannel } from './channel'
import { openCodeMcpScope } from '../../../../node/adapters/opencode/v1/configured-resources'
import { OPENCODE_DESCRIPTOR } from './descriptor'
import { openCodeDiscovery } from '../../../../node/adapters/opencode/v1/discovery-cache'
import { classifyOpenCodeError } from './errors'
import { OpenCodeManagedConnections } from './managed-connections'
import { projectManagedMcp } from './managed-mcp'
import { modelRef } from './model-ref'
import { probeNativeCursor } from './native-cursor'
import { nativeRevision, readOpenCodeHistory } from './native-history'
import {
  nativeOpenCodeData,
  nativeOpenCodeEnvironment,
  nativeWorkingDirectory
} from './native-storage'
import { OpenCodeSessionContexts, type OpenCodeClientLease } from './session-context'

export class OpenCodeAdapter implements SessionAdapter {
  readonly id = 'opencode' as const
  // 모든 입력을 포트 prompt 로 받는다 — 처리기는 채널을 열기만 하고 prompt 를 보낸다(0353 · ADR-021).
  readonly acpPrompt = true as const
  readonly reportsWaitPhases = true as const
  private readonly contexts: OpenCodeSessionContexts
  private readonly reportedMcpFailures = new Set<string>()
  private reportMcpFailure(key: string, sourceId: string): void {
    if (this.reportedMcpFailures.has(key)) return
    if (this.reportedMcpFailures.size >= 128)
      this.reportedMcpFailures.delete(this.reportedMcpFailures.values().next().value!)
    this.reportedMcpFailures.add(key)
    reportError({
      event: 'managed-mcp.connection.failed',
      scope: 'engine',
      title: 'engineInternal',
      level: 'warn',
      detail: '일부 MCP 연결을 완료하지 못했습니다. 플러그인 설정을 확인해 주세요.',
      data: { sourceId }
    })
  }
  constructor(
    private readonly servers: OpenCodeServer,
    fetchImpl: typeof fetch,
    private readonly openDatabase?: typeof openFileDatabase,
    private readonly extensionControl?: import('../../../../node/adapters/common/extension-control').ExtensionControl,
    private readonly preferences?: () =>
      import('../../../../shared/harness').OpenCodePreferences | undefined,
    private readonly managedMcp?: ManagedMcpRuntime
  ) {
    this.contexts = new OpenCodeSessionContexts(
      fetchImpl,
      4096,
      extensionControl,
      undefined,
      reportDisposeFailure
    )
  }
  agentSpawnEnv(): Record<string, never> {
    return {}
  }
  describe(): typeof OPENCODE_DESCRIPTOR {
    return OPENCODE_DESCRIPTOR
  }
  executableIdentity(): string | undefined {
    return this.servers.executableIdentity?.()
  }

  isInstalled(): ReturnType<OpenCodeServer['installed']> {
    return this.servers.installed()
  }
  // 로그인 프리 연결(0291)이 호스트 설정 그대로 provider 모델 목록을 읽는다.
  listProviderModels(
    provider: string,
    options: { signal: AbortSignal; env?: Readonly<Record<string, string>> }
  ): Promise<HarnessListedModel[]> {
    return this.servers.listModels(provider, options)
  }
  async *install(): AsyncIterable<{ step: string; error?: string; done?: boolean }> {
    yield {
      step: 'failed',
      error: 'OpenCode CLI를 설치한 뒤 하네스 설정에서 실행 파일을 지정해 주세요.',
      done: true
    }
  }
  extensionsChanged(): void {
    this.contexts.retireAll()
    this.servers.retireAll()
  }

  restartRevision(): undefined {
    // MCP definitions and selections are reconciled inside the existing SDK directory.
    return undefined
  }
  resourceActivityChanged(): void {
    this.contexts.resourceActivityChanged()
  }
  configureResourceActivity(idle: (cwd: string, beforeSubmit: boolean) => boolean): void {
    this.contexts.configureResourceActivity(idle)
  }
  reconcileConnections(): Promise<void> {
    return this.contexts.reconcileConnections()
  }

  close(): void {
    this.contexts.close()
    this.servers.close()
  }

  async client(
    config: Record<string, unknown> = {},
    env?: Record<string, string>,
    cwd?: string,
    snapshot: ManagedMcpSnapshot | undefined = this.managedMcp?.snapshot(),
    observer?: { serverStarting?: () => void }
  ): Promise<OpenCodeClientLease> {
    const directory = cwd || nativeWorkingDirectory()
    const environment = { ...process.env, ...env }
    const bridge = snapshot && this.managedMcp ? await this.managedMcp.acquire(snapshot) : undefined
    let projection: ReturnType<typeof projectManagedMcp> | undefined
    let scope: Awaited<ReturnType<typeof openCodeMcpScope>>
    let server: Awaited<ReturnType<OpenCodeServer['acquire']>>
    try {
      scope = await openCodeMcpScope(directory, environment, config)
      const disabled = Object.fromEntries(
        Object.keys(scope.defaults).map((id) => [id, { enabled: false }])
      )
      const startup = Object.keys(disabled).length
        ? { ...config, mcp: { ...(isRecord(config.mcp) ? config.mcp : {}), ...disabled } }
        : config
      if (snapshot && bridge) {
        projection = projectManagedMcp(snapshot, bridge, startup, scope.nativeIds)
        for (const failure of projection.failures)
          this.reportMcpFailure(
            `${snapshot.revision}:${failure.sourceId}:collision`,
            failure.sourceId
          )
      }
      server = await this.servers.acquire(
        projection?.config ?? startup,
        projection ? { ...env, ...projection.env } : env,
        cwd,
        ...(observer ? [observer] : [])
      )
    } catch (error) {
      await bridge?.release()
      throw error
    }
    try {
      const scoped = new OpenCodeManagedConnections(
        scope,
        config,
        this.managedMcp,
        this.extensionControl,
        snapshot,
        projection
      )
      const lease = await this.contexts.acquire(
        server,
        directory,
        () => {
          server.release?.()
          void bridge?.release().catch(() => undefined)
        },
        scoped,
        openCodeDiscovery.key('configured', directory, environment, 'false')
      )
      const settings = lease.managedConnections ?? scoped
      const identities = settings.identities
      const mapMcpResources = (
        items: import('../../../../shared/native-resources').NativeResource[]
      ): import('../../../../shared/native-resources').NativeResource[] => {
        const mapped = settings.map(items)
        for (const item of mapped) {
          if (item.managedSource && (item.status === 'failed' || item.status === 'needs-auth')) {
            this.reportMcpFailure(
              `${snapshot?.revision}:${item.id}:${item.status}`,
              item.managedSource.sourceId
            )
          }
        }
        return mapped
      }
      let releasing: Promise<void> | undefined
      return {
        ...lease,
        get managedMcpReferences() {
          return Object.fromEntries([...identities].map(([id, source]) => [source.mentionId, id]))
        },
        get managedMcpMentions() {
          const enabled = settings.choices()
          return Object.fromEntries(
            [...identities]
              .filter(([id]) => enabled[id] && lease.mcpControl?.connected(id))
              .map(([id, source]) => [source.mentionId, id])
          )
        },
        mapMcpResources,
        mcp: async (signal, refresh) => {
          const items = await lease.mcp(signal, refresh)
          return lease.mcpControl?.started ? mapMcpResources(items) : items
        },
        release: () => {
          releasing ??= lease.release().catch(reportDisposeFailure)
          return releasing
        }
      }
    } catch (error) {
      server.release?.()
      await bridge?.release()
      throw error
    }
  }

  catalog: NonNullable<SessionAdapter['catalog']> = async (
    entry,
    config
  ): Promise<AgentEnvironment> => openCodeCatalog(entry, config)

  prepareComposer: NonNullable<SessionAdapter['prepareComposer']> = async (req) => {
    const lease = await this.client(req.providerSettings?.settings, req.env, req.cwd)
    const readers: {
      [K in keyof ComposerCatalogData]: (
        signal: AbortSignal,
        refresh?: boolean
      ) => Promise<ComposerCatalogData[K]>
    } = {
      agents: lease.agents,
      models: lease.models,
      mcp: lease.mcp,
      plugins: (signal, refresh) => lease.plugins(signal, refresh, { ...process.env, ...req.env })
    }
    return {
      generation: lease.generation,
      activate: lease.activate,
      signal: lease.signal,
      read: (part, signal, refresh) => readers[part](signal, refresh),
      release: lease.release
    }
  }

  async complete(req: CompleteRequest): Promise<string> {
    const { client, release } = await this.client(req.providerSettings?.settings, req.env, req.cwd)
    try {
      const session = (
        await client.session.create(
          { directory: req.cwd, permission: [{ permission: '*', pattern: '*', action: 'deny' }] },
          { signal: req.signal, throwOnError: true }
        )
      ).data
      if (!session) throw new Error('OpenCode 보조 세션 생성 실패')
      try {
        const answer = await client.session.prompt(
          {
            sessionID: session.id,
            directory: req.cwd,
            ...(req.model ? { model: modelRef(req.model) } : {}),
            tools: {},
            parts: [{ type: 'text', text: req.prompt }]
          },
          { signal: req.signal, throwOnError: true }
        )
        if (answer.data?.info.error) {
          throw new Error(classifyOpenCodeError(answer.data.info.error).message, {
            cause: answer.data.info.error
          })
        }
        return (
          answer.data?.parts
            .filter((part) => part.type === 'text')
            .map((part) => part.text)
            .join('') ?? ''
        )
      } finally {
        await client.session
          .delete(
            { sessionID: session.id, directory: req.cwd },
            { signal: AbortSignal.timeout(5000) }
          )
          .catch(() => undefined)
      }
    } finally {
      await release()
    }
  }

  async recoverSession(
    req: NativeHistoryRequest
  ): Promise<{ sessionId: string; freshStart: boolean }> {
    const { client, release } = await this.client(req.providerSettings?.settings, req.env, req.cwd)
    try {
      const created = await client.session.create(
        {
          directory: req.cwd,
          permission: [{ permission: '*', pattern: '*', action: 'ask' }]
        },
        { throwOnError: true }
      )
      if (!created.data?.id) throw new Error('OpenCode 복구 세션 생성 실패')
      return { sessionId: created.data.id, freshStart: false }
    } finally {
      await release()
    }
  }

  sendMessage(req: TurnRequest): LiveTurn {
    const nativeId = req.nativeSessionId ?? req.sessionId
    let release: () => void | Promise<void> = () => undefined
    // ACP 갱신의 sessionId 는 Orcinus orca 세션 id 다 — 보존 뒤 복구로 네이티브 id 가 다르면 바꿔 넘긴다(0348).
    const client = req.acpClient
    // 백그라운드 사실 · 원본 기록 알림은 값의 세션도 함께 바꾼다 — 기록 행의 세션이다(0363).
    const acpClient =
      client && req.sessionId && nativeId !== req.sessionId
        ? {
            update: (notification: Parameters<typeof client.update>[0]) =>
              client.update(
                notification.sessionId === nativeId
                  ? { ...notification, sessionId: req.sessionId! }
                  : notification
              ),
            extension: (notification: OoAcpExtensionNotification) =>
              client.extension?.(
                notification.sessionId === nativeId
                  ? routedExtension(notification, req.sessionId!)
                  : notification
              )
          }
        : client
    const live = openCodeChannel(
      { ...req, sessionId: nativeId, acpClient },
      async (observer) => {
        const connection = await this.client(
          req.providerSettings?.settings,
          req.env,
          req.cwd,
          req.extensions.managedMcp,
          observer
        )
        release = connection.release
        return connection
      },
      () => release(),
      this.preferences
    )
    return nativeId && req.sessionId ? routeNativeSession(live, nativeId, req.sessionId) : live
  }

  async readHistory(req: NativeHistoryRequest): Promise<NativeHistoryResult> {
    const config = req.providerSettings?.settings ?? {}
    let resolvedPath: Promise<string> | undefined
    const databasePath = (): Promise<string> => {
      if (resolvedPath) return resolvedPath
      if (!this.servers.databasePath)
        return Promise.resolve(
          nativeOpenCodeData(nativeOpenCodeEnvironment(config, req.env), req.cwd)
        )
      return (resolvedPath = this.servers.databasePath(config, req.env, req.cwd))
    }
    let connection: Awaited<ReturnType<OpenCodeAdapter['client']>> | undefined
    try {
      return await readOpenCodeHistory(req, {
        client: async () => {
          connection ??= await this.client(config, req.env, req.cwd)
          return connection.client
        },
        probe:
          this.openDatabase && this.servers.databasePath
            ? async () => probeNativeCursor(this.openDatabase!, await databasePath(), req.sessionId)
            : undefined,
        sourceKey: async () => nativeRevision([await databasePath(), req.cwd])
      })
    } finally {
      await connection?.release()
    }
  }

  classifyError(error: unknown): ClassifiedError {
    return classifyOpenCodeError(error, 'provider_connection_error')
  }
}

function reportDisposeFailure(): void {
  reportError({
    event: 'opencode.instance.dispose.failed',
    scope: 'engine',
    title: 'engineInternal',
    level: 'warn',
    detail: 'OpenCode 프로젝트 정리를 완료하지 못했습니다. 새 연결로 다시 시작해 주세요.'
  })
}

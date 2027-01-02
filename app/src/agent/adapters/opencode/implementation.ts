import type { OpenCodePreferences } from '../../../shared/harness'
import type { EngineUserSettingsResult } from '../../../shared/ipc'
import type { NativeResource } from '../../../shared/native-resources'
import type { openFileDatabase } from '../../../node/infra/db/file-database'
import type { HarnessListedModel } from '../common/harness-config'
import type { SessionAdapter } from '../../../node/adapters/common/types'

// 앱이 소유하는 수명/전송 포트. SDK client와 버전별 설정 형상은 구현에서만 해석한다.
export interface OpenCodeServer {
  acquire(
    config?: Record<string, unknown>,
    env?: Record<string, string>,
    cwd?: string,
    observer?: { serverStarting?: () => void }
  ): Promise<{
    url: string
    headers: Record<string, string>
    /** One acquisition's ownership; idempotent. Absent only on external/test server ports. */
    release?: () => void
    /** Stop new acquisitions from joining this generation; existing owners remain alive. */
    retire?: () => void
  }>
  executableIdentity?(): string | undefined
  installed(): Promise<{
    installed: boolean
    binPath?: string
    version?: string
    usable?: boolean
    reason?: import('../../../shared/ipc').HarnessUnavailableReason
  }>
  databasePath?(
    config: Record<string, unknown>,
    env?: Record<string, string>,
    cwd?: string
  ): Promise<string>
  retireAll(): void
  // 호스트 설정 그대로 provider 모델 목록을 읽는다(0291). 서버와 같은 실행 파일·1.x 판정.
  listModels(
    provider: string,
    options: { signal: AbortSignal; env?: Readonly<Record<string, string>> }
  ): Promise<HarnessListedModel[]>
  close(): void
}

export interface OpenCodeRuntimeOptions {
  managedMcp?: import('../../../node/adapters/common/managed-mcp').ManagedMcpRuntime
  dataDirectory: string
  preferences: () => OpenCodePreferences | undefined
  /** 모든 대화에 같은 지시문. 2.x에서는 서버의 설정이라, 대화를 보낼 때와 달라지면 서버가 하나 더 뜬다. */
  instructions?: () => string | undefined
  fetchImpl: typeof fetch
  server?: OpenCodeServer
  openDatabase?: typeof openFileDatabase
  extensionControl?: import('../../../node/adapters/common/extension-control').ExtensionControl
}

export interface OpenCodeImplementation {
  invalidateDiscovery(): void
  globalPluginFiles(): string[]
  globalPluginFingerprint(): Promise<string>
  projectResources: import('../../../node/adapters/common/project-resources').ProjectResourcePolicy
  createAdapter: (options: OpenCodeRuntimeOptions) => SessionAdapter
  readUserSettings: (configRoot?: string) => EngineUserSettingsResult
  configuredResources: (cwd: string) => Promise<NativeResource[]>
  globalResources: () => Promise<NativeResource[]>
  globalResourcePath: (id: string) => Promise<string | undefined>
  contextWindow: (config: Record<string, unknown>, model?: string) => number
}

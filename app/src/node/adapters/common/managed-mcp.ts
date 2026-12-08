import type { OoMcpConfig } from './mcp-config'
import type { RuntimeToolServer } from '../../../data/adapters/common/runtime-tools'

export interface ManagedMcpIdentity {
  kind: 'builtin' | 'user'
  sourceId: string
  name: string
  mentionId: string
}
export interface ManagedMcpPlugin {
  identity: ManagedMcpIdentity
  server: RuntimeToolServer
  authorized(): boolean
  credentialRevision(): number
}
/** Main-only execution input. Never serialize into IPC or a file. */
export interface ManagedMcpSnapshot {
  revision: number
  definitionRevision?: number
  connectionRevision?: number
  definitions?: OoMcpConfig
  desired?: Record<string, boolean>
  users: OoMcpConfig
  plugins: ReadonlyMap<string, ManagedMcpPlugin>
}
export interface ManagedMcpSource {
  peek(): Readonly<ManagedMcpSnapshot>
  snapshot(): ManagedMcpSnapshot
  refresh(): void
  subscribe(listener: (revision: number, kind?: 'definitions' | 'connections') => void): () => void
}
export interface ManagedMcpBridgeLease {
  endpoints: ReadonlyMap<string, { url: string; token: string }>
  release(): Promise<void>
}
export interface ManagedMcpRuntime {
  peek(): Readonly<ManagedMcpSnapshot> | undefined
  snapshot(): ManagedMcpSnapshot | undefined
  acquire(snapshot: ManagedMcpSnapshot): Promise<ManagedMcpBridgeLease>
}

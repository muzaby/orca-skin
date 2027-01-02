import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import {
  managedChoiceKey,
  type ExtensionControl
} from '../../../../node/adapters/common/extension-control'
import type {
  ManagedMcpBridgeLease,
  ManagedMcpIdentity,
  ManagedMcpRuntime,
  ManagedMcpSnapshot
} from '../../../../node/adapters/common/managed-mcp'
import type { OpenCodeMcpConfig, OpenCodeWantedMcp } from './mcp'

/** 서버에 등록하는 이름. 승인 기록과 언급이 이 이름을 쓴다. */
export function managedMcpAlias(kind: ManagedMcpIdentity['kind'], sourceId: string): string {
  const digest = createHash('sha256').update(`${kind}:${sourceId}`).digest('hex').slice(0, 12)
  return `orcinus_orca_${kind === 'builtin' ? 'b' : 'u'}_${digest}`
}

interface Definition {
  identity: ManagedMcpIdentity
  config: OpenCodeMcpConfig
  /** 바뀌었는지 가르는 값 */
  source: unknown
  /** 내장 MCP가 쓰는 연결 통로. 이 정의를 쓰는 동안 잡고 있는다. */
  bridge?: ManagedMcpBridgeLease
}

const versionOf = (snapshot?: Readonly<ManagedMcpSnapshot>): number | undefined =>
  snapshot?.definitionRevision ?? snapshot?.revision

/** 앱이 관리하는 MCP(사용자가 앱에 더한 것과 내장). 폴더마다 하나씩 둔다. */
export class OpenCodeManagedMcp {
  /** 지금 쓰는 정의의 판 */
  version?: number
  private definitions = new Map<string, Definition>()
  private released = false
  /** 읽기 시작한 차례와, 지금 쓰는 것을 읽은 차례 */
  private turn = 0
  private applied = 0

  constructor(
    private readonly runtime: ManagedMcpRuntime,
    private readonly control?: ExtensionControl
  ) {}

  /** 앱의 정의가 바뀌었는데 아직 읽지 않았다. */
  get stale(): boolean {
    return this.version !== versionOf(this.runtime.peek())
  }

  async refresh(): Promise<void> {
    const snapshot = this.stale ? this.runtime.snapshot() : undefined
    if (!snapshot) return
    const turn = ++this.turn
    const bridge = await this.runtime.acquire(snapshot)
    if (turn < this.applied) return bridge.release()
    this.applied = turn
    const next = new Map<string, Definition>()
    const add = (identity: ManagedMcpIdentity, value: Omit<Definition, 'identity'>): void => {
      const alias = managedMcpAlias(identity.kind, identity.sourceId)
      const current = this.definitions.get(alias)
      // 바뀌지 않은 것은 앞의 통로를 그대로 쓴다. 다시 연결하지 않는다.
      const kept = current && isDeepStrictEqual(current.source, value.source) ? current : value
      next.set(alias, { ...kept, identity })
    }
    for (const [name, server] of Object.entries(snapshot.definitions ?? snapshot.users))
      add(
        { kind: 'user', sourceId: name, name, mentionId: '' },
        {
          source: server,
          config:
            'url' in server
              ? { type: 'remote', url: server.url, headers: { ...server.headers }, oauth: false }
              : {
                  type: 'local',
                  command: [server.command, ...(server.args ?? [])],
                  environment: { ...server.env }
                }
        }
      )
    for (const [id, plugin] of snapshot.plugins) {
      const endpoint = bridge.endpoints.get(id)
      if (!endpoint) continue
      const headers = { Authorization: `Bearer ${endpoint.token}` }
      add(plugin.identity, {
        source: [plugin.server.descriptor, plugin.credentialRevision()],
        config: { type: 'remote', url: endpoint.url, headers, oauth: false },
        bridge
      })
    }
    const before = this.bridges()
    this.definitions = this.released ? new Map() : next
    this.version = versionOf(snapshot)
    const used = this.bridges()
    for (const lease of new Set([...before, bridge])) if (!used.has(lease)) await lease.release()
  }

  /** 등록할 것. `names`는 사용자의 설정에 있는 MCP 이름이다. 언급이 겹치면 앱의 것은 등록한 이름으로 부른다. */
  wanted(names: Iterable<string>): Map<string, OpenCodeWantedMcp> {
    const choices = this.control?.global('opencode') ?? {}
    const taken = new Set(names)
    const current = this.runtime.peek()
    if (!current) return new Map()
    const defined = current.definitions ?? current.users
    const plugins = [...current.plugins.values()]
    // 로그아웃하거나 앱에서 지우면 다시 읽기 전에도 끈다
    const on = ({ kind, sourceId }: ManagedMcpIdentity, choice?: boolean): boolean =>
      kind === 'user'
        ? Object.hasOwn(defined, sourceId) && (choice ?? Object.hasOwn(current.users, sourceId))
        : choice !== false &&
          plugins.find(({ identity }) => identity.sourceId === sourceId)?.authorized() === true
    return new Map(
      [...this.definitions].map(([alias, { identity, config }]) => {
        const { kind, sourceId, mentionId } = identity
        const choice = choices[managedChoiceKey(kind, sourceId)]
        const own = kind === 'user' || taken.has(mentionId)
        const managed = { ...identity, mentionId: own ? alias : mentionId }
        return [
          alias,
          { config, enabled: on(identity, choice), required: choice === true, managed }
        ]
      })
    )
  }

  async release(): Promise<void> {
    this.released = true
    const bridges = this.bridges()
    this.definitions = new Map()
    await Promise.all([...bridges].map((lease) => lease.release()))
  }

  private bridges(): Set<ManagedMcpBridgeLease> {
    return new Set([...this.definitions.values()].flatMap(({ bridge }) => bridge ?? []))
  }
}

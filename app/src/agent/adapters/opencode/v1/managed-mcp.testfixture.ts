// 데이터 호스트의 관리 MCP 자리에 두는 가짜(0341) — 같은 세대 규칙(정의 세대·연결 세대·브리지 임대 참조 수)을
// 표본(`contract-managed-mcp.testfixture`)에서 따른다. 실제 `createManagedMcp` 가 같은 규칙을 지키는지는 데이터 쪽
// `managed-mcp.lifecycle.test.ts` 가 본다.
import type { OoMcpConfig } from '../../../../node/adapters/common/mcp-config'
import type {
  ManagedMcpPlugin,
  ManagedMcpRuntime,
  ManagedMcpSnapshot,
  ManagedMcpSource
} from '../../../../node/adapters/common/managed-mcp'
import { getLogger } from '../../../../node/infra/log/registry'
import { MANAGED_MCP_SAMPLE as SAMPLE } from '../../../../node/shared/contract-managed-mcp.testfixture'

export interface FakeManagedMcp {
  source: ManagedMcpSource
  runtime: ManagedMcpRuntime
  /** 저장소 쪽 변경 — `source.refresh()` 를 부르기 전에는 스냅샷에 보이지 않는다(실제와 같다). */
  define(definitions: OoMcpConfig, desired?: Record<string, boolean>): void
  select(id: string, enabled: boolean): void
  /** 지금 정의 세대. */
  generation(): number
  /** 그 세대의 임대가 하나라도 남아 있는가(브리지 리스너가 열려 있는가). */
  alive(generation: number): boolean
  acquired(): number
}

export function fakeManagedMcp(
  initial: { definitions?: OoMcpConfig; desired?: Record<string, boolean>; plugin?: boolean } = {}
): FakeManagedMcp {
  let definitions: OoMcpConfig = structuredClone(initial.definitions ?? {})
  let desired: Record<string, boolean> = { ...initial.desired }
  const plugin: ManagedMcpPlugin = {
    identity: { ...SAMPLE.plugin.identity },
    server: { descriptor: { ...SAMPLE.plugin.descriptor, tools: [] }, implementations: [] },
    authorized: () => true,
    credentialRevision: () => 1
  }
  const withPlugin = initial.plugin ?? true
  let revision = 0
  let definitionRevision = 0
  let connectionRevision = 0
  let definitionFingerprint: string | undefined
  let fingerprint: string | undefined
  let current: ManagedMcpSnapshot = { revision, users: {}, plugins: new Map() }
  const listeners = new Set<(revision: number, kind?: 'definitions' | 'connections') => void>()
  const selected = (): Record<string, boolean> =>
    Object.fromEntries(Object.keys(definitions).map((id) => [id, desired[id] ?? true]))
  const refresh = (): void => {
    const definition = JSON.stringify([definitions, withPlugin ? plugin.identity : null])
    const next = JSON.stringify([definition, selected()])
    if (next === fingerprint) return
    const kind =
      definition !== definitionFingerprint
        ? SAMPLE.generations.definitionChange
        : SAMPLE.generations.selectionChange
    if (kind === SAMPLE.generations.definitionChange) definitionRevision++
    connectionRevision++
    definitionFingerprint = definition
    fingerprint = next
    const chosen = selected()
    current = {
      revision: ++revision,
      definitionRevision,
      connectionRevision,
      definitions: structuredClone(definitions),
      desired: chosen,
      users: Object.fromEntries(
        Object.entries(structuredClone(definitions)).filter(([id]) => chosen[id])
      ),
      plugins: new Map(withPlugin ? [[SAMPLE.plugin.descriptor.id, plugin]] : [])
    }
    for (const listener of listeners) listener(revision, kind)
  }
  const source: ManagedMcpSource = {
    refresh,
    peek: () => current,
    snapshot: () => ({
      ...current,
      users: structuredClone(current.users),
      definitions: structuredClone(current.definitions),
      desired: structuredClone(current.desired),
      plugins: new Map(current.plugins)
    }),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
  // 브리지 임대 — 정의 세대마다 참조 수를 세고, 처음 열릴 때와 마지막 임대가 풀릴 때 실제 브리지와 같은 흔적을 남긴다.
  const references = new Map<number, number>()
  let acquired = 0
  const runtime: ManagedMcpRuntime = {
    snapshot: source.snapshot,
    peek: source.peek,
    acquire: async (snapshot) => {
      const generation = snapshot.definitionRevision ?? snapshot.revision
      acquired++
      if (!references.get(generation))
        getLogger().child('mcp').debug('managed-mcp.bridge.open', { id: generation })
      references.set(generation, (references.get(generation) ?? 0) + 1)
      let released = false
      return {
        endpoints: new Map(
          snapshot.plugins.size
            ? [[SAMPLE.plugin.descriptor.id, { url: SAMPLE.lease.url, token: SAMPLE.lease.token }]]
            : []
        ),
        release: async () => {
          if (released) return
          released = true
          const left = (references.get(generation) ?? 1) - 1
          references.set(generation, left)
          if (!left) getLogger().child('mcp').debug('managed-mcp.bridge.close', { id: generation })
        }
      }
    }
  }
  refresh()
  return {
    source,
    runtime,
    define: (next, nextDesired) => {
      definitions = structuredClone(next)
      if (nextDesired) desired = { ...nextDesired }
    },
    select: (id, enabled) => {
      desired = { ...desired, [id]: enabled }
    },
    generation: () => definitionRevision,
    alive: (generation) => (references.get(generation) ?? 0) > 0,
    acquired: () => acquired
  }
}

// 관리 MCP 계약 — 생산 측(데이터 호스트). 같은 표본을 에이전트 호스트의 OpenCode 어댑터 시험
// (`managed-mcp.lifecycle.test.ts`)이 가짜 런타임으로 소비한다. 여기서는 실제 `createManagedMcp` 가 저장 입력에서
// 표본의 스냅샷·임대를 만드는지 본다.
import { expect, it } from 'vitest'
import type { OoMcpConfig } from '../../node/adapters/common/mcp-config'
import { MANAGED_MCP_SAMPLE as SAMPLE } from '../../node/shared/contract-managed-mcp.testfixture'
import type { PluginAuth } from '../contracts/auth'
import { createPluginBinding } from './deployment/plugins'
import { createManagedMcp } from './managed-mcp'

function managed(
  users: () => OoMcpConfig,
  executionDefinitions?: () => { definitions: OoMcpConfig; desired: Record<string, boolean> }
): ReturnType<typeof createManagedMcp> {
  const plugin = createPluginBinding({
    auth: {
      authId: SAMPLE.plugin.authId,
      snapshot: () => ({ status: 'valid', credentialRevision: 1 })
    } as PluginAuth,
    server: { descriptor: { ...SAMPLE.plugin.descriptor, tools: [] }, implementations: [] },
    registry: { add: () => {}, remove: () => {} }
  })
  return createManagedMcp(
    {
      enabledConfig: users,
      resolver: () => () => SAMPLE.secret,
      ...(executionDefinitions ? { executionDefinitions } : {})
    },
    [plugin]
  )
}

it('publishes the resolved user definitions and the application plugin as one source generation', () => {
  let users: OoMcpConfig = structuredClone(SAMPLE.stored)
  const { source } = managed(() => users)
  const first = source.snapshot()
  expect(first.users).toEqual(SAMPLE.resolved)
  expect([...first.plugins.keys()]).toEqual([SAMPLE.plugin.descriptor.id])
  expect(first.plugins.get(SAMPLE.plugin.descriptor.id)?.identity).toEqual(SAMPLE.plugin.identity)
  expect(JSON.stringify(first.users)).not.toContain('${TOKEN}')

  users = {}
  source.refresh()
  const second = source.snapshot()
  expect(second.users).toEqual({})
  expect([...second.plugins.keys()]).toEqual([SAMPLE.plugin.descriptor.id])
  // 정의가 바뀌면 새 세대가 되고, 같은 입력의 refresh 는 세대를 올리지 않는다.
  expect(second.revision).toBeGreaterThan(first.revision)
  expect(second.definitionRevision).toBeGreaterThan(first.definitionRevision!)
  source.refresh()
  expect(source.snapshot().revision).toBe(second.revision)
})

it('leases loopback plugin endpoints behind one bearer token per generation until the last lease is released', async () => {
  const { source, mcpBridge } = managed(() => structuredClone(SAMPLE.stored))
  try {
    const snapshot = source.snapshot()
    const one = await mcpBridge.acquire(snapshot)
    const two = await mcpBridge.acquire(snapshot)
    const endpoint = one.endpoints.get(SAMPLE.plugin.descriptor.id)!
    expect([...one.endpoints.keys()]).toEqual([SAMPLE.plugin.descriptor.id])
    expect(two.endpoints.get(SAMPLE.plugin.descriptor.id)).toEqual(endpoint)
    const url = new URL(endpoint.url)
    expect(url.hostname).toBe(SAMPLE.lease.host)
    expect(url.pathname).toBe(SAMPLE.lease.path)
    expect(endpoint.token).toMatch(new RegExp(`^[0-9a-f]{${SAMPLE.lease.tokenHexLength}}$`))

    // 토큰 없이는 열리지 않는다.
    expect((await fetch(endpoint.url)).status).toBe(401)
    await one.release()
    await one.release()
    expect((await fetch(endpoint.url)).status).toBe(401)
    await two.release()
    await expect(fetch(endpoint.url)).rejects.toThrow()
  } finally {
    await mcpBridge.close()
  }
})

it('keeps the definition generation when only the selection changes', () => {
  const stored: OoMcpConfig = structuredClone(SAMPLE.stored)
  let desired: Record<string, boolean> = { user: true }
  const { source } = managed(
    () => stored,
    () => ({ definitions: stored, desired })
  )
  const kinds: (string | undefined)[] = []
  source.subscribe((_revision, kind) => kinds.push(kind))
  const first = source.snapshot()
  expect(first.users).toEqual(SAMPLE.resolved)

  desired = { user: false }
  source.refresh()
  const toggled = source.snapshot()
  expect(kinds).toEqual([SAMPLE.generations.selectionChange])
  expect(toggled.definitionRevision).toBe(first.definitionRevision)
  expect(toggled.connectionRevision).toBeGreaterThan(first.connectionRevision!)
  expect(toggled.users).toEqual({})
  expect(toggled.definitions).toEqual(SAMPLE.resolved)

  stored.other = { command: 'other' }
  source.refresh()
  expect(kinds.at(-1)).toBe(SAMPLE.generations.definitionChange)
  expect(source.snapshot().definitionRevision).toBeGreaterThan(first.definitionRevision!)
})

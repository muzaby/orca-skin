// 확장 선택 저장 — 데이터 호스트 쪽. 에이전트 호스트의 `extension-control.test.ts` 는 같은 `data.write` 요청에
// 가짜 데이터 호스트가 답한다고 두고, 여기서는 실제 설정 저장소가 요청을 합쳐 쓰고 내구 개정을 답보다 먼저 알리는지 본다.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { createPeerLink } from '../../../node/infra/ipc/peer-link'
import { createPeerLoopback } from '../../../node/infra/ipc/peer-loopback.testfixture'
import { SettingsStore } from '../../infra/settings-store'
import type { DbQueries } from '../../infra/db'
import { createAgentLink } from './agent-link'
import { createDataWriteOps } from './data-ops'

vi.mock('electron-store', () => ({ default: class {} }))

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

it('merges concurrent per-harness choice writes on the data host and publishes each durable revision before replying', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'oo-choice-store-'))
  dirs.push(dir)
  const file = join(dir, 'settings.json')
  writeFileSync(file, JSON.stringify({ settingsVersion: 2, language: 'before' }))
  let fail = false
  const backend = {
    get store(): Record<string, unknown> {
      return JSON.parse(readFileSync(file, 'utf8'))
    },
    set store(next: Record<string, unknown>) {
      if (fail) throw new Error('disk full')
      writeFileSync(file, JSON.stringify(next))
    }
  }
  const settings = new SettingsStore('test', backend)
  const host = createAgentLink({
    settings,
    queryOps: {},
    writeOps: createDataWriteOps({ settings, db: {} as DbQueries, defaultCwd: () => '' }),
    ensureAgent: vi.fn()
  })
  // 에이전트 호스트 자리 — 받은 설정 패치의 개정만 모은다.
  const published: number[] = []
  const agent = createPeerLink({
    side: 'agent',
    onRequest: vi.fn(),
    onNotify(method, value) {
      if (method === 'settings.patch')
        published.push(
          (value as { settings: { nativeExtensionRevision: number } }).settings
            .nativeExtensionRevision
        )
    }
  })
  const ports = createPeerLoopback()
  host.attach(ports.data)
  agent.attach(ports.agent)
  const choose = async (harness: string, key: string, enabled: boolean): Promise<number> => {
    const revision = (await agent.request('data.write', {
      op: 'setNativeExtensionChoice',
      args: [harness, key, enabled]
    })) as number
    // 답이 오기 전에 그 개정의 패치가 이미 나갔다.
    expect(published).toContain(revision)
    return revision
  }
  await vi.waitFor(() => expect(agent.connected()).toBe(true))
  backend.store = { ...backend.store, language: 'external edit' }
  const revisions = await Promise.all([
    choose('claude', 'mcp:same', true),
    choose('opencode', 'mcp:same', false),
    choose('claude', 'managed:user:same', false)
  ])
  expect([...revisions].sort()).toEqual([1, 2, 3])
  fail = true
  await expect(choose('claude', 'mcp:same', false)).rejects.toThrow('disk full')
  expect(backend.store.nativeExtensionRevision).toBe(3)
  fail = false
  expect(new SettingsStore('test', backend).getAll()).toMatchObject({
    language: 'external edit',
    nativeExtensionRevision: 3,
    nativeExtensionChoices: {
      claude: { 'mcp:same': true, 'managed:user:same': false },
      opencode: { 'mcp:same': false }
    }
  })
})

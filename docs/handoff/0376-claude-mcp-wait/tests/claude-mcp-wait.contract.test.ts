// 0376 ST-01 — 한 질문이 MCP를 기다리는 시간은 CLI를 다시 띄워도 이어서 센다. 실제 처리기(SessionRuntime) · Claude 어댑터에
// 가짜 CLI와 가짜 시계를 붙인다. 설계 턴이 썼다. 구현자가 고치지 않는다.
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  FakeClaude,
  NEVER,
  timed,
  type FakeCli,
  type FakeMcp
} from '../../adapters/claude/mcp-cli.testfixture'

vi.mock('node:timers/promises', async () =>
  (await import('../../adapters/claude/mcp-cli.testfixture')).timersPromises()
)
// 기다리는 동안 실제 파일을 읽으면 가짜 시계가 그만큼 앞서간다.
vi.mock('../../../node/adapters/common/git-root', async (original) => ({
  ...(await original<object>()),
  gitRootLineage: async (cwd: string) => ({ root: cwd, directories: [cwd] })
}))
const fake = vi.hoisted(() => ({ claude: undefined as unknown }))
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (request: never) => (fake.claude as FakeClaude).sdk.query(request),
  createSdkMcpServer: (options: never) =>
    (fake.claude as FakeClaude).sdk.createSdkMcpServer(options)
}))

import { ClaudeAdapter } from '../../adapters/claude/adapter'
import { loadClaudeSdk } from '../../adapters/claude/sdk'
import { SessionRuntime } from '../../features/sessions/session-runtime'

let claude: FakeClaude
let folder: string
beforeEach(async () => {
  await loadClaudeSdk()
  vi.useFakeTimers()
  fake.claude = claude = new FakeClaude()
  folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'oo-0376-st-')))
  mkdirSync(join(folder, 'project', '.git'), { recursive: true })
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(folder, { recursive: true, force: true })
})

interface Asked {
  /** 이 질문이 MCP를 기다린 시간(ms). CLI가 뜨는 시간은 뺀다. */
  waited: number
  cli: FakeCli
  mcp: Record<string, string | undefined>
}

interface Chat {
  clis: FakeCli[]
  runtime: SessionRuntime
  send(text: string): Promise<Asked>
  /** 가짜 시계를 돌리며 답을 기다린다. */
  ask(text: string): Promise<Asked>
}

/** `servers`는 모두 사용자의 `~/.claude.json`에 있고, 앱에서 켜져 있다. */
function app(
  servers: Record<string, FakeMcp>,
  off: string[] = []
): { choose(names: string[], enabled: boolean): void; chat(): Chat } {
  for (const [name, server] of Object.entries(servers))
    claude.servers[name] = { source: 'dynamic', ...server }
  writeFileSync(
    join(folder, '.claude.json'),
    JSON.stringify({
      mcpServers: Object.fromEntries(Object.keys(servers).map((name) => [name, { command: name }]))
    })
  )
  const choices = Object.fromEntries(
    Object.keys(servers).map((name) => [`mcp:${name}`, !off.includes(name)])
  )
  let revision = 1
  const adapter = new ClaudeAdapter({
    global: () => ({ ...choices }),
    choiceRevision: () => revision
  })
  return {
    choose(names: string[], enabled: boolean) {
      for (const name of names) choices[`mcp:${name}`] = enabled
      revision++
    },
    chat() {
      const clis: FakeCli[] = []
      const own = Object.create(adapter) as ClaudeAdapter
      own.sendMessage = (request) => {
        const before = claude.chats.length
        const live = adapter.sendMessage(request)
        clis.push(...claude.chats.slice(before))
        return live
      }
      const runtime = new SessionRuntime(own)
      const send = async (text: string): Promise<Asked> => {
        const asked = Date.now()
        for await (const event of runtime.send({
          sessionId: clis.length ? 's1' : null,
          promptUuid: randomUUID(),
          text,
          cwd: join(folder, 'project'),
          env: { CLAUDE_CONFIG_DIR: folder },
          extensions: { skills: [] }
        }))
          void event
        const cli = clis.at(-1)!
        const received = cli.received.find((question) => question.text.includes(text))
        if (!received) throw new Error('질문이 모델에 닿지 않았다')
        const waited = clis
          .map((one) => (one.closedAt ?? received.at) - Math.max(one.readyAt, asked))
          .filter((ms) => ms > 0)
          .reduce((sum, ms) => sum + ms, 0)
        return { waited, cli, mcp: received.mcp }
      }
      return {
        clis,
        runtime,
        send,
        ask: async (text: string) => (await timed(send(text))).value
      }
    }
  }
}

/** 상태를 50ms마다 보므로 그만큼은 넘을 수 있다. */
const LIMIT = 2_050

it('CLI가 뜨는 시간은 빼고 모두 합쳐 2초를 기다린다', async () => {
  claude.boots = 1_500
  const chat = app({ a: { takes: NEVER }, b: { takes: NEVER }, docs: { takes: 1_700 } }).chat()
  const first = await chat.ask('첫 질문')
  expect(first.waited).toBeGreaterThanOrEqual(2_000)
  expect(first.waited).toBeLessThanOrEqual(LIMIT)
  expect(first.mcp).toEqual({ a: 'pending', b: 'pending', docs: 'connected' })
  expect((await chat.ask('둘째 질문')).waited).toBeLessThan(100)
  expect(chat.clis).toHaveLength(1)
})

it('답이 없는 것을 켜 CLI를 다시 띄워도 이어서 센다. 다시 띄우기는 한 번뿐이다', async () => {
  const one = app({ a: { takes: NEVER }, b: { takes: NEVER }, slow: { takes: 1_500 }, docs: {} }, [
    'a',
    'b'
  ])
  const chat = one.chat()
  await chat.ask('첫 질문')
  one.choose(['a', 'b'], true)
  const second = await chat.ask('켠 뒤의 질문')
  expect(second.waited).toBeGreaterThanOrEqual(2_000)
  expect(second.waited).toBeLessThanOrEqual(LIMIT)
  expect(chat.clis).toHaveLength(2)
  // 새 CLI에서는 둘 다 켜져 있다.
  expect(second.mcp).toEqual({ a: 'pending', b: 'pending', slow: 'pending', docs: 'connected' })
  expect(second.cli.mcp.calls).toEqual([])
  // 그다음 질문은 처음부터 센다 — 끊긴 것을 다시 연결할 시간이 있다.
  second.cli.mcp.drop('docs')
  const third = await chat.ask('그다음 질문')
  expect(third.waited).toBeLessThan(100)
  expect(third.mcp.docs).toBe('connected')
  expect(chat.clis).toHaveLength(2)
})

it('한 대화에서 늦은 것은 다른 대화도 기다리지 않는다', async () => {
  const one = app({ a: { takes: NEVER }, docs: { takes: 900 } })
  await one.chat().ask('첫 질문')
  const other = await one.chat().ask('다른 대화의 질문')
  // `docs`만 기다린다.
  expect(other.waited).toBeLessThan(700)
  expect(other.mcp).toEqual({ a: 'pending', docs: 'connected' })
})

it('두 대화가 함께 물어도 저마다 2초를 넘지 않는다', async () => {
  const one = app({ a: { takes: NEVER }, b: { takes: NEVER }, docs: {} }, ['a', 'b'])
  const chats = [one.chat(), one.chat()]
  for (const chat of chats) await chat.ask('첫 질문')
  one.choose(['a', 'b'], true)
  const { value } = await timed(Promise.all(chats.map((chat) => chat.send('켠 뒤의 질문'))))
  for (const { waited, mcp } of value) {
    expect(waited).toBeLessThanOrEqual(LIMIT)
    expect(mcp).toEqual({ a: 'pending', b: 'pending', docs: 'connected' })
  }
})

it('`@`를 기다리다 멈추면 보내지 않는다. 다음 질문은 막힌 CLI를 바로 다시 띄워 보낸다', async () => {
  const one = app({ a: { refuses: true }, docs: {} })
  const chat = one.chat()
  await chat.ask('첫 질문')
  claude.servers.a = { source: 'dynamic', takes: NEVER }
  chat.clis[0].mcp.servers.a = claude.servers.a
  const asked = chat.send('@a 로 찾아 줘')
  const stopped = expect(asked).rejects.toMatchObject({ code: -32800 })
  await vi.advanceTimersByTimeAsync(3_000)
  chat.runtime.markAborted('user_cancelled')
  await timed(stopped)
  const next = await chat.ask('다음 질문')
  expect(next.waited).toBeLessThan(100)
  expect(chat.clis.map(({ received }) => received.length)).toEqual([1, 1])
})

it('도는 작업이 있으면 끊긴 것을 다시 연결하지 않는다', async () => {
  const one = app({ a: { refuses: true }, docs: {} })
  const chat = one.chat()
  await chat.ask('첫 질문')
  const [cli] = chat.clis
  expect(cli.mcp.calls).toEqual(['on a'])
  claude.servers.a = { source: 'dynamic', takes: NEVER }
  cli.mcp.servers.a = claude.servers.a
  const tasks = [{ task_id: 't1', task_type: 'local_bash', description: 'watch' }]
  cli.emit({ type: 'system', subtype: 'background_tasks_changed', tasks })
  await vi.advanceTimersByTimeAsync(100)
  const during = await chat.ask('도는 동안의 질문')
  expect(during.waited).toBeLessThan(100)
  expect(chat.clis).toHaveLength(1)
  expect(cli.mcp.calls).toEqual(['on a'])
  // CLI가 스스로 하는 일은 도는 작업이 아니다.
  const housekeeping = tasks.map((task) => ({ ...task, ambient: true }))
  cli.emit({ type: 'system', subtype: 'background_tasks_changed', tasks: housekeeping })
  await vi.advanceTimersByTimeAsync(100)
  const after = await chat.ask('끝난 뒤의 질문')
  expect(after.waited).toBeLessThanOrEqual(LIMIT)
  expect(chat.clis).toHaveLength(2)
})

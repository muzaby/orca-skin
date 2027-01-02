// 0376 IT-01 — 앱이 CLI에 넘기는 옵션과 환경변수, 저장된 꺼짐을 지우는 돕는 프로세스, 막는 도구. 실제 Claude 어댑터에 가짜
// CLI와 가짜 시계를 붙인다. 설계 턴이 썼다. 구현자가 고치지 않는다.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AdapterSubmissionOutcome, LiveTurn } from '../../../node/adapters/common/types'
import type { TurnRequest } from '../common/turn'
import { FakeClaude, NEVER, timed, type FakeCli, type FakeMcp } from './mcp-cli.testfixture'

vi.mock('node:timers/promises', async () =>
  (await import('./mcp-cli.testfixture')).timersPromises()
)
// 기다리는 동안 실제 파일을 읽으면 가짜 시계가 그만큼 앞서간다.
vi.mock('../../../node/adapters/common/git-root', async (original) => ({
  ...(await original<object>()),
  gitRootLineage: async (cwd: string) => ({ root: cwd, directories: [cwd] })
}))
vi.mock('./executable', () => ({ resolveClaudeExecutable: () => '/bundled/claude' }))
const fake = vi.hoisted(() => ({ claude: undefined as unknown }))
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (request: never) => (fake.claude as FakeClaude).sdk.query(request),
  createSdkMcpServer: (options: never) =>
    (fake.claude as FakeClaude).sdk.createSdkMcpServer(options)
}))

import { ClaudeAdapter } from './adapter'
import { loadClaudeSdk } from './sdk'

let claude: FakeClaude
let folder: string
beforeEach(async () => {
  await loadClaudeSdk()
  vi.useFakeTimers()
  fake.claude = claude = new FakeClaude()
  folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'oo-0376-it-')))
  mkdirSync(join(folder, 'project'))
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(folder, { recursive: true, force: true })
})

/** 사용자의 `~/.claude.json`에 있는 MCP. 앱의 선택은 `choices`가 정한다. */
function own(servers: Record<string, FakeMcp>): void {
  for (const [name, server] of Object.entries(servers))
    claude.servers[name] = { source: 'dynamic', ...server }
  const mcpServers = Object.fromEntries(
    Object.keys(servers).map((name) => [name, { command: name }])
  )
  writeFileSync(join(folder, '.claude.json'), JSON.stringify({ mcpServers }))
}

interface Opened {
  live: LiveTurn
  cli: FakeCli
  first: AdapterSubmissionOutcome
}

/** 채널을 열고 첫 질문을 보낸다. */
async function open(
  choices: Record<string, boolean>,
  request: Partial<TurnRequest> = {},
  adapter = new ClaudeAdapter({ global: () => ({ ...choices }) })
): Promise<Opened> {
  const turn: TurnRequest = {
    sessionId: null,
    promptUuid: 'q1',
    text: '첫 질문',
    cwd: join(folder, 'project'),
    env: { CLAUDE_CONFIG_DIR: folder },
    extensions: { skills: [] },
    ...request
  }
  const prepared = await adapter.prepareTurn(turn, new AbortController().signal)
  const live = adapter.sendMessage({ ...turn, prepared })
  const cli = claude.chats.at(-1)!
  return { live, cli, first: (await timed(live.submitInitial!())).value }
}

/** 엔진 설정의 환경변수 */
const provided = (env: Record<string, string>): Partial<TurnRequest> => ({
  providerSettings: { providerKey: 'p', provider: 'p', sourceRevision: 'r', settings: { env } }
})

const WAIT = 'CLAUDE_CODE_MCP_STARTUP_WAIT_MS'
const BATCH = 'MCP_SERVER_CONNECTION_BATCH_SIZE'

it.each([
  ['앱에서 켠 MCP가 있으면 앱이 센다', { 'mcp:docs': true }, {}, {}, ['0', '20']],
  ['켠 것이 없으면 CLI에 맡긴다', {}, {}, {}, [undefined, undefined]],
  ['끄기만 했으면 CLI에 맡긴다', { 'mcp:docs': false }, {}, {}, [undefined, undefined]],
  ['요청의 값이 이긴다', { 'mcp:docs': true }, { [WAIT]: '900' }, {}, ['900', '20']],
  [
    '대소문자가 달라도 사용자 값이다',
    { 'mcp:docs': true },
    { [BATCH.toLowerCase()]: '5' },
    {},
    ['0', undefined]
  ],
  ['설정의 값이 이긴다', { 'mcp:docs': true }, {}, { [WAIT]: '900', [BATCH]: '5' }, ['900', '5']]
])('%s', async (_name, choices: Record<string, boolean>, env, settingsEnv, expected) => {
  own({ docs: {} })
  const { cli } = await open(choices, {
    env: { CLAUDE_CONFIG_DIR: folder, ...env },
    ...provided(settingsEnv)
  })
  expect([cli.env(WAIT), cli.env(BATCH)]).toEqual(expected)
})

it('내장 MCP만 켰으면 CLI에 맡긴다', async () => {
  claude.servers.jira = { source: 'sdk' }
  const identity = { kind: 'builtin', sourceId: 'jira', name: 'Jira', mentionId: 'jira' } as const
  const { cli, first } = await open(
    { 'managed:builtin:jira': true },
    {
      extensions: {
        skills: [],
        managedMcp: { revision: 1, users: {}, plugins: new Map([['jira', { identity }]]) } as never
      }
    }
  )
  expect(first.kind).toBe('accepted')
  expect([cli.env(WAIT), cli.env(BATCH)]).toEqual([undefined, undefined])
})

it('답이 없는 셋이 앞에 있어도 나머지가 첫 질문에 붙는다', async () => {
  own({ a: { takes: NEVER }, b: { takes: NEVER }, c: { takes: NEVER }, docs: { takes: 300 } })
  const { cli } = await open({ 'mcp:a': true, 'mcp:b': true, 'mcp:c': true, 'mcp:docs': true })
  expect(cli.received[0].mcp.docs).toBe('connected')
})

it('저장된 꺼짐은 MCP를 띄우지 않는 프로세스가 지우고 끝난 뒤에 CLI를 다시 띄운다', async () => {
  own({ a: { takes: NEVER }, b: {}, docs: {} })
  for (const name of ['a', 'b']) claude.off.add(name)
  const { live, cli, first } = await open(
    { 'mcp:a': true, 'mcp:b': true, 'mcp:docs': true },
    provided({ PROXY: 'on' })
  )
  expect(first).toEqual({ kind: 'restartBeforeAccept' })
  expect(cli.received).toEqual([])
  const [helper] = claude.helpers
  expect(claude.helpers).toHaveLength(1)
  expect(helper.options).toMatchObject({
    cwd: join(folder, 'project'),
    env: { CLAUDE_CONFIG_DIR: folder },
    pathToClaudeCodeExecutable: '/bundled/claude',
    settingSources: [],
    strictMcpConfig: true,
    persistSession: false,
    mcpServers: { b: { type: 'sdk' } }
  })
  expect(helper.env('PROXY')).toBe('on')
  expect(helper.mcp.calls).toEqual(['on b'])
  expect(helper.closedAt).toBeDefined()
  expect([...claude.off]).toEqual([])
  live.close()
})

it('돕는 프로세스가 끝나지 않아도 질문은 나간다', async () => {
  own({ a: { takes: NEVER }, b: {}, docs: {} })
  for (const name of ['a', 'b']) claude.off.add(name)
  const { query } = claude.sdk
  vi.spyOn(claude.sdk, 'query').mockImplementation((request) => {
    if (request.options.strictMcpConfig) claude.boots = NEVER
    return query(request)
  })
  const { first } = await open({ 'mcp:a': true, 'mcp:b': true, 'mcp:docs': true })
  expect(first).toEqual({ kind: 'restartBeforeAccept' })
  expect(claude.helpers[0].closedAt! - claude.helpers[0].startedAt).toBe(5_000)
})

it('대화 중에 켠 것이 이 CLI에 없을 때만 다시 띄운다. 다시 띄워도 없으면 빼고 보낸다', async () => {
  own({ docs: {}, jira: {} })
  claude.off.add('jira')
  const choices: Record<string, boolean> = { 'mcp:docs': true, 'mcp:jira': false }
  const { live, cli } = await open(choices)
  const ask = async (promptUuid: string): Promise<AdapterSubmissionOutcome> =>
    (await timed(live.pushTurn!({ text: '다음 질문', promptUuid } as never))).value
  choices['mcp:jira'] = true
  expect(await ask('q2')).toEqual({ kind: 'accepted' })
  expect(cli.received[1].mcp).toEqual({ docs: 'connected', jira: 'connected' })
  choices['mcp:ghost'] = true
  expect(await ask('q3')).toEqual({ kind: 'restartBeforeAccept' })
  const again = await open(choices)
  expect(again.first).toEqual({ kind: 'accepted' })
  expect(await allows(again.cli, 'mcp__ghost__look')).toBe(false)
})

/** 이번 질문에서 그 도구를 쓸 수 있는가 */
async function allows({ options }: FakeCli, tool: string): Promise<boolean> {
  for (const { hooks } of options.hooks?.PreToolUse ?? [])
    for (const hook of hooks) {
      const input = { hook_event_name: 'PreToolUse', tool_name: tool, tool_input: {} }
      const answer = (await hook(
        ...([input, undefined, { signal: new AbortController().signal }] as never[])
      )) as { hookSpecificOutput?: { permissionDecision?: string } }
      if (answer.hookSpecificOutput?.permissionDecision === 'deny') return false
    }
  return true
}

it('실패한 MCP의 도구만 막는다. 연결 중인 것은 막지 않고, 다시 연결되면 푼다', async () => {
  own({ slow: { takes: NEVER }, dead: { refuses: true }, docs: {} })
  const { live, cli } = await open({ 'mcp:slow': true, 'mcp:dead': true, 'mcp:docs': true })
  const usable = async (): Promise<boolean[]> =>
    Promise.all(['slow', 'dead', 'docs'].map((name) => allows(cli, `mcp__${name}__look`)))
  expect(await usable()).toEqual([true, false, true])
  cli.mcp.servers.dead = {}
  const next = live.pushTurn!({ text: '둘째 질문', promptUuid: 'q2' } as never)
  expect((await timed(next)).value).toEqual({ kind: 'accepted' })
  expect(await usable()).toEqual([true, true, true])
  live.close()
})

it('MCP의 상태를 읽지 못하면 앱에서 고른 것을 모두 막고 보낸다', async () => {
  own({ docs: {} })
  const { query } = claude.sdk
  vi.spyOn(claude.sdk, 'query').mockImplementation((request) => {
    const cli = query(request)
    cli.mcp.mcpServerStatus.mockRejectedValue(new Error('closed'))
    return cli
  })
  const { cli, first } = await open({ 'mcp:docs': true })
  expect(first).toEqual({ kind: 'accepted' })
  expect(await allows(cli, 'mcp__docs__look')).toBe(false)
  expect(await allows(cli, 'Read')).toBe(true)
})

it('단발 요청은 MCP를 띄우지 않는다', async () => {
  const query = vi.spyOn(claude.sdk, 'query')
  const done = new ClaudeAdapter().complete({
    prompt: '제목을 지어 줘',
    cwd: folder,
    env: { CLAUDE_CONFIG_DIR: folder }
  } as never)
  await timed(done.catch(() => undefined))
  const { options } = query.mock.calls[0][0]
  expect(options).toMatchObject({ strictMcpConfig: true, persistSession: false })
  expect(options.mcpServers).toBeUndefined()
})

import { applyClaudeInputResources } from './input-resources'
import { loadClaudeSdk } from './sdk'
import type {
  McpServerStatus,
  Options,
  SDKMessage,
  SDKUserMessage
} from '@anthropic-ai/claude-agent-sdk'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { SkillInfo } from '../../../shared/ipc'
import type { LiveTurn } from '../../../node/adapters/common/types'
import { ClaudeAdapter } from './adapter'
import { nativePluginId } from './configured-resources'
import { sendPrepared } from './prepared.testfixture'

const fixture = vi.hoisted(() => ({
  messages: [] as SDKMessage[],
  query: vi.fn((request: unknown) => {
    void request
    return {
      async *[Symbol.asyncIterator]() {
        for (const message of fixture.messages) yield message
      },
      applyFlagSettings: vi.fn(async () => {}),
      reloadPlugins: vi.fn(async () => ({
        plugins: [] as Array<{ name: string; path: string }>,
        commands: [] as Array<{ name: string; builtin: boolean }>,
        agents: [],
        mcpServers: [],
        error_count: 0
      })),
      mcpServerStatus: vi.fn<() => Promise<McpServerStatus[]>>(async () => []),
      toggleMcpServer: vi.fn<(name: string, enabled: boolean) => Promise<void>>(async () => {}),
      close: vi.fn()
    }
  })
}))
// 0337 EP-1 ⑦: the mutation scope lookup can fail before any MCP target is examined.
const gitRoot = vi.hoisted(() => ({ fail: false }))
vi.mock('../../../node/adapters/common/git-root', async (original) => {
  const actual = await original<typeof import('../../../node/adapters/common/git-root')>()
  return {
    ...actual,
    gitRootLineage: (...args: Parameters<typeof actual.gitRootLineage>) =>
      gitRoot.fail ? Promise.reject(new Error('git missing')) : actual.gitRootLineage(...args)
  }
})
vi.mock('@anthropic-ai/claude-agent-sdk', async (original) => ({
  ...(await original<typeof import('@anthropic-ai/claude-agent-sdk')>()),
  query: fixture.query
}))

let temp: string
let cwd: string
let root: string
let plugin: string
const write = (path: string, value: unknown): void => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value))
}
beforeEach(() => {
  gitRoot.fail = false
  vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
  fixture.query.mockClear()
  fixture.messages.length = 0
  temp = mkdtempSync(join(tmpdir(), 'orcinus-orca-native-spawn-'))
  cwd = join(temp, 'project')
  root = join(temp, 'claude')
  plugin = join(temp, 'frontend-design')
  mkdirSync(join(cwd, '.git'), { recursive: true })
  write(join(plugin, '.claude-plugin/plugin.json'), { name: 'frontend-design' })
  write(
    join(plugin, 'skills/frontend-design/SKILL.md'),
    '---\nname: frontend-design\ndescription: Native design\n---\nDesign a page.'
  )
  write(join(root, 'settings.json'), {
    enabledPlugins: { 'frontend@market': true },
    model: 'unwanted-model',
    env: { PRIVATE: 'unwanted-secret' }
  })
  write(join(root, 'plugins/installed_plugins.json'), {
    plugins: { 'frontend@market': [{ scope: 'user', installPath: plugin }] }
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(temp, { recursive: true, force: true })
})

// Calls the PreToolUse hooks the adapter handed to the latest SDK query, in order.
async function preToolUse(tool: string): Promise<'allow' | 'deny'> {
  const options = (fixture.query.mock.calls.at(-1)![0] as { options: Options }).options
  for (const matcher of options.hooks?.PreToolUse ?? []) {
    for (const hook of matcher.hooks) {
      const output = (await hook(
        { hook_event_name: 'PreToolUse', tool_name: tool, tool_input: {} } as never,
        undefined,
        { signal: new AbortController().signal }
      )) as { hookSpecificOutput?: { permissionDecision?: string } }
      if (output.hookSpecificOutput?.permissionDecision === 'deny') return 'deny'
    }
  }
  return 'allow'
}

it('applies current global plugin choices to every new query while live queries keep theirs', async () => {
  write(join(root, 'settings.json'), { enabledPlugins: { 'frontend@market': false } })
  const original = readFileSync(join(root, 'settings.json'), 'utf8')
  let enabled = true
  const adapter = new ClaudeAdapter({
    global: () => ({ 'plugin:frontend@market': enabled })
  })
  const request = {
    sessionId: null,
    cwd,
    text: 'hello',
    providerSettings: {
      providerKey: 'provider',
      provider: 'provider',
      sourceRevision: 'r',
      settings: { enabledPlugins: { 'frontend@market': true } }
    },
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: {
      skills: [
        {
          ...skill('native', true),
          canToggle: false,
          sourceId: 'adapter:claude',
          sourceKind: 'adapter' as const
        }
      ],
      hooks: { normalized: {} }
    }
  }
  const flag = (): boolean =>
    JSON.parse(
      String((fixture.query.mock.calls.at(-1)![0] as { options: Options }).options.settings)
    ).enabledPlugins['frontend-design@inline']
  const first = await sendPrepared(adapter, request)
  expect(flag()).toBe(true)
  expect((fixture.query.mock.calls.at(-1)![0] as { options: Options }).options.skills).toContain(
    'claude:native'
  )
  enabled = false
  const peer = await sendPrepared(adapter, request)
  expect(flag()).toBe(false)
  const off = (fixture.query.mock.calls.at(-1)![0] as { options: Options }).options
  expect(off.plugins?.some((entry) => entry.path === plugin) ?? false).toBe(false)
  expect(off.skills).not.toContain('frontend-design:frontend-design')
  const other = await sendPrepared(adapter, { ...request, cwd: join(temp, 'other') })
  expect(flag()).toBe(false)
  first.close()
  first.close()
  enabled = true
  const remaining = await sendPrepared(adapter, request)
  expect(flag()).toBe(true)
  expect(
    JSON.parse(String((fixture.query.mock.calls[0][0] as { options: Options }).options.settings))
      .enabledPlugins['frontend-design@inline']
  ).toBe(true)
  enabled = false
  peer.close()
  remaining.close()
  const fresh = await sendPrepared(adapter, request)
  expect(flag()).toBe(false)
  other.close()
  fresh.close()
  expect(readFileSync(join(root, 'settings.json'), 'utf8')).toBe(original)
})

async function selectPlugin(live: LiveTurn, enabled: boolean): Promise<void> {
  const file = join(cwd, '.claude/settings.local.json')
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    /* A new project has no settings yet. */
  }
  write(file, {
    ...settings,
    enabledPlugins: {
      ...(settings.enabledPlugins as Record<string, unknown>),
      'frontend@market': enabled
    }
  })
  const revision = (await live.projectResourcePolicy!()!.read(cwd)).revision
  expect(await live.reconcileNativeResources!(revision, () => true)).toBe('applied')
}
const skill = (name: string, enabled: boolean): SkillInfo => ({
  name,
  enabled,
  sourceKind: 'orcinus-orca',
  sourceId: 'orcinus-orca',
  sourceLabel: 'Orcinus orca',
  description: '',
  canToggle: true,
  canRemove: true,
  skillPath: '/unused/SKILL.md',
  skillDir: '/unused'
})

it.each([null, 'resume-native-B'])(
  'loads enabled native skills for session %s alongside Orcinus orca skills',
  async (sessionId) => {
    const injected = join(temp, 'orcinus-orca')
    write(join(injected, '.claude-plugin/plugin.json'), { name: 'orcinus-orca' })
    fixture.messages.push({
      type: 'system',
      subtype: 'init',
      session_id: 'native-B',
      uuid: 'init-B',
      tools: [],
      mcp_servers: [],
      slash_commands: ['frontend-design:frontend-design', 'orcinus-orca:enabled'],
      plugins: [
        { name: 'frontend-design', path: plugin },
        { name: 'orcinus-orca', path: injected }
      ]
    } as unknown as SDKMessage)
    const request = {
      sessionId,
      cwd,
      text: '/frontend-design:frontend-design existing draft',
      env: { CLAUDE_CONFIG_DIR: root },
      model: 'chosen-model',
      extensions: {
        pluginRoots: [injected],
        skills: [skill('enabled', true), skill('disabled', false)],
        hooks: { normalized: {} }
      }
    }
    const adapter = new ClaudeAdapter()
    const live = await sendPrepared(adapter, request)
    const options = (fixture.query.mock.calls[0][0] as { options: Options }).options
    expect(options.plugins).toEqual([
      { type: 'local', path: injected },
      { type: 'local', path: plugin }
    ])
    expect(options.skills).toEqual(['orcinus-orca:enabled', 'frontend-design:frontend-design'])
    expect(options.settingSources).toEqual(['project', 'local'])
    expect(JSON.stringify(options)).not.toMatch(/unwanted-model|unwanted-secret/)
    expect(options.model).toBe('chosen-model')
    if (sessionId) expect(options.resume).toBe(sessionId)
    const prompt = (
      fixture.query.mock.calls[0][0] as { prompt: AsyncIterable<{ message: { content: string } }> }
    ).prompt
    expect((await prompt[Symbol.asyncIterator]().next()).value.message.content).toContain(
      '/frontend-design:frontend-design existing draft'
    )
    const events = live.eventBatches[Symbol.asyncIterator]()
    await events.next()
    const result = await live.nativeResources?.()
    expect(result?.commands?.map((command) => command.name)).toEqual([
      'frontend-design:frontend-design'
    ])
    expect(result?.items.map((item) => item.name)).toEqual(['frontend@market'])
    live.close()
    write(join(root, 'settings.json'), { enabledPlugins: { 'frontend@market': false } })
    const resumed = await sendPrepared(adapter, { ...request, sessionId: 'next-resume' })
    const next = (fixture.query.mock.calls[1][0] as { options: Options }).options
    expect(next.plugins).toEqual([
      { type: 'local', path: injected },
      { type: 'local', path: plugin }
    ])
    expect(JSON.parse(String(next.settings)).enabledPlugins['frontend-design@inline']).toBe(false)
    expect(next.skills).toEqual(['orcinus-orca:enabled', 'frontend-design:frontend-design'])
    resumed.close()
  }
)

it('reconciles plugin choices through the actual adapter while preserving provider flags', async () => {
  const live = await sendPrepared(new ClaudeAdapter(), {
    sessionId: null,
    cwd,
    text: 'Hello',
    env: { CLAUDE_CONFIG_DIR: root },
    providerSettings: {
      providerKey: 'p',
      provider: 'p',
      sourceRevision: 'r',
      settings: { enabledPlugins: { 'provider-only@inline': true } }
    },
    extensions: { skills: [], hooks: { normalized: {} } }
  })
  const options = (fixture.query.mock.calls[0][0] as { options: Options }).options
  expect(JSON.parse(String(options.settings)).enabledPlugins).toEqual({
    'provider-only@inline': true,
    'frontend@market': false,
    'frontend-design@inline': true
  })
  const sdk = fixture.query.mock.results[0].value
  await selectPlugin(live, false)
  expect(sdk.applyFlagSettings).toHaveBeenCalledExactlyOnceWith({
    enabledPlugins: {
      'provider-only@inline': true,
      'frontend@market': false,
      'frontend-design@inline': false
    }
  })
  expect(sdk.reloadPlugins).toHaveBeenCalledOnce()
  expect((await live.nativeResources!()).items).toMatchObject([
    { id: nativePluginId(plugin), enabled: false, canToggle: true }
  ])
  live.close()
})

it('exposes runtime-native watch files and applies external project choices only after idle reconciliation', async () => {
  const live = await sendPrepared(new ClaudeAdapter(), {
    sessionId: null,
    cwd,
    text: 'Hello',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [], hooks: { normalized: {} } }
  })
  try {
    const policy = live.projectResourcePolicy!()!
    expect(policy.files(cwd)).toContain(join(root, '.claude.json'))
    const file = join(cwd, '.claude/settings.local.json')
    write(file, { enabledPlugins: { 'frontend@market': false }, permissions: { allow: ['Read'] } })
    const bytes = readFileSync(file, 'utf8')
    expect((await live.nativeResources!()).items[0]).toMatchObject({
      enabled: false,
      status: 'configured'
    })
    const { revision } = await policy.read(cwd)
    expect(await live.reconcileNativeResources!(revision, () => false)).toBe('pending')
    const sdk = fixture.query.mock.results[0].value
    expect(sdk.reloadPlugins).not.toHaveBeenCalled()
    expect(await live.reconcileNativeResources!(revision, () => true)).toBe('applied')
    expect((await live.nativeResources!()).items[0]).toMatchObject({
      enabled: false,
      status: 'disabled'
    })
    expect(readFileSync(file, 'utf8')).toBe(bytes)
  } finally {
    live.close()
  }
})

it('preserves externally selected plugin states across follow-up turns, new adapters and cold resumes over provider defaults', async () => {
  const file = join(cwd, '.claude/settings.local.json')
  write(file, { permissions: { allow: ['Read'] }, enabledPlugins: { 'sibling@market': true } })
  const request = {
    sessionId: null,
    cwd,
    text: 'Hello',
    env: { CLAUDE_CONFIG_DIR: root },
    providerSettings: {
      providerKey: 'p',
      provider: 'p',
      sourceRevision: 'r',
      settings: { enabledPlugins: { 'frontend@market': false } }
    },
    extensions: { skills: [], hooks: { normalized: {} } }
  }
  const first = await sendPrepared(new ClaudeAdapter(), request)
  const sdk = fixture.query.mock.results[0].value
  sdk.reloadPlugins.mockResolvedValue({
    plugins: [{ name: 'frontend-design', path: plugin }],
    commands: [{ name: 'frontend-design:frontend-design', builtin: false }],
    agents: [],
    mcpServers: [],
    error_count: 0
  })
  expect((await first.nativeResources!()).items[0].enabled).toBe(false)
  await selectPlugin(first, true)
  await first.pushTurn!({ text: 'continue' })
  expect((await first.nativeResources!()).items[0].enabled).toBe(true)
  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
    permissions: { allow: ['Read'] },
    enabledPlugins: { 'sibling@market': true, 'frontend@market': true }
  })
  first.close()
  const resumed = await sendPrepared(new ClaudeAdapter(), { ...request, sessionId: 'cold-resume' })
  const options = (fixture.query.mock.calls[1][0] as { options: Options }).options
  expect(JSON.parse(String(options.settings)).enabledPlugins['frontend-design@inline']).toBe(true)
  expect((await resumed.nativeResources!()).items[0].enabled).toBe(true)
  await selectPlugin(resumed, false)
  resumed.close()
  const restarted = await sendPrepared(new ClaudeAdapter(), {
    ...request,
    providerSettings: {
      ...request.providerSettings,
      settings: { enabledPlugins: { 'frontend@market': true } }
    }
  })
  expect((await restarted.nativeResources!()).items[0].enabled).toBe(false)
  expect(JSON.parse(readFileSync(file, 'utf8')).enabledPlugins['sibling@market']).toBe(true)
  expect(
    JSON.parse(readFileSync(join(root, 'settings.json'), 'utf8')).enabledPlugins['frontend@market']
  ).toBe(true)
  restarted.close()
})

it('reads the published dist and the current harness installation for every new Query', async () => {
  const dist = join(temp, 'dist')
  write(join(dist, '.claude-plugin/plugin.json'), { name: 'orcinus-orca' })
  const registry = join(root, 'plugins/installed_plugins.json')
  const v1 = readFileSync(registry, 'utf8')
  const request = {
    sessionId: null,
    cwd,
    text: 'hello',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { pluginRoots: [dist], skills: [skill('active', true)], hooks: { normalized: {} } }
  }
  let revision = 1
  const adapter = new ClaudeAdapter({ global: () => ({}), deploymentRevision: () => revision })
  const first = await sendPrepared(adapter, request)
  const paths = (): string[] =>
    ((fixture.query.mock.calls.at(-1)![0] as { options: Options }).options.plugins ?? []).map(
      (entry) => entry.path
    )
  const options = (): Options =>
    (fixture.query.mock.calls.at(-1)![0] as { options: Options }).options
  expect(paths()).toEqual([dist, plugin])
  expect(options().skills).toContain('frontend-design:frontend-design')
  expect((await first.pushTurn!({ text: 'same deployment' })).kind).toBe('accepted')
  revision++
  expect(first.inputResourcesChanged?.()).toBe(true)
  expect((await first.pushTurn!({ text: 'updated deployment' })).kind).toBe('restartBeforeAccept')
  expect(readFileSync(registry, 'utf8')).toBe(v1)
  const v2 = join(temp, 'market-updated')
  write(join(v2, '.claude-plugin/plugin.json'), { name: 'frontend-design' })
  write(join(v2, 'commands/v2-only.md'), 'v2-only-body')
  write(registry, { plugins: { 'frontend@market': [{ scope: 'user', installPath: v2 }] } })
  const updated = readFileSync(registry, 'utf8')
  const second = await sendPrepared(adapter, { ...request, sessionId: 'resume-id' })
  expect(paths()).toEqual([dist, v2])
  expect(options().skills).toContain('frontend-design:v2-only')
  expect(options().skills).not.toContain('frontend-design:frontend-design')
  expect(readFileSync(join(v2, 'commands/v2-only.md'), 'utf8')).toBe('v2-only-body')
  first.close()
  second.close()
  expect(readFileSync(registry, 'utf8')).toBe(updated)
})

it('reports a reconciled plugin revision as applied but not a later external edit', async () => {
  const live = await sendPrepared(new ClaudeAdapter(), {
    sessionId: null,
    cwd,
    text: 'Hello',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [], hooks: { normalized: {} } }
  })
  try {
    const policy = live.projectResourcePolicy!()!
    const file = join(cwd, '.claude/settings.local.json')
    const before = (await policy.read(cwd)).revision
    await selectPlugin(live, false)
    expect(JSON.parse(readFileSync(file, 'utf8')).enabledPlugins).toEqual({
      'frontend@market': false
    })
    const own = (await policy.read(cwd)).revision
    expect(own).not.toBe(before)
    expect(live.nativeResourcesApplied!(own)).toBe(true)
    write(file, {
      enabledPlugins: { 'frontend@market': false },
      disabledMcpjsonServers: ['external']
    })
    expect(live.nativeResourcesApplied!((await policy.read(cwd)).revision)).toBe(false)
  } finally {
    live.close()
  }
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()

// 0324 EP-7′ — 스폰 경계는 준비 결과만 쓴다.
it('refuses to spawn a turn that was not prepared', () => {
  expect(() =>
    new ClaudeAdapter().sendMessage({
      sessionId: null,
      cwd,
      text: 'unprepared',
      env: { CLAUDE_CONFIG_DIR: root },
      extensions: { skills: [], hooks: { normalized: {} } }
    })
  ).toThrow('Claude turn was not prepared')
  expect(fixture.query).not.toHaveBeenCalled()
})

it('does not read the plugin catalog for a turn cancelled before preparation', async () => {
  const controller = new AbortController()
  controller.abort()
  await expect(
    new ClaudeAdapter().prepareTurn(
      {
        sessionId: null,
        cwd,
        text: 'cancelled',
        env: { CLAUDE_CONFIG_DIR: root },
        extensions: { skills: [], hooks: { normalized: {} } }
      },
      controller.signal
    )
  ).rejects.toMatchObject({ name: 'AbortError' })
})

it('carries the prepared global plugin defaults into the spawned query settings', async () => {
  // 설치되지 않은 키는 설치 항목의 플래그로 덮이지 않는다 — 기본값이 그대로 실려야 보인다.
  write(join(root, 'settings.json'), {
    enabledPlugins: { 'frontend@market': true, 'absent@market': true }
  })
  const live = await sendPrepared(new ClaudeAdapter(), {
    sessionId: null,
    cwd,
    text: 'hello',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [], hooks: { normalized: {} } }
  })
  const settings = JSON.parse(
    String((fixture.query.mock.calls.at(-1)![0] as { options: Options }).options.settings)
  ) as { enabledPlugins: Record<string, boolean> }
  expect(settings.enabledPlugins['absent@market']).toBe(true)
  expect(settings.enabledPlugins['frontend-design@inline']).toBe(true)
  live.close()
})

// 0337 D-001: an unconfirmed MCP no longer withholds the input. `fail` (OFF disconnect fails)
// sends the input once and denies that server's tools.
it.each(['off', 'cancel', 'fail'] as const)(
  'holds initial input until the selected MCP is confirmed and handles %s while waiting',
  async (outcome) => {
    let enabled = true
    const adapter = new ClaudeAdapter({ global: () => ({ 'mcp:docs': enabled }) })
    const controller = new AbortController()
    const request = {
      cwd,
      sessionId: null,
      text: 'ordinary message',
      promptUuid: '2129a9eb-d199-49b8-8c1b-84fa41fc7db1',
      env: { CLAUDE_CONFIG_DIR: root },
      extensions: { skills: [], hooks: { normalized: {} } }
    }
    const prepared = await adapter.prepareTurn(request, controller.signal)
    const live = adapter.sendMessage({ ...request, prepared })
    const sdk = fixture.query.mock.results.at(-1)!.value
    let release!: (rows: McpServerStatus[]) => void
    const lookup = new Promise<McpServerStatus[]>((resolve) => {
      release = resolve
    })
    let status: McpServerStatus['status'] = 'connected'
    const row = (): McpServerStatus[] => [{ name: 'docs', source: 'user', status }]
    sdk.mcpServerStatus.mockImplementationOnce(() => lookup).mockImplementation(async () => row())
    sdk.toggleMcpServer.mockImplementation(async (_id: string, active: boolean) => {
      if (outcome === 'fail') throw new Error('SDK failed to change connection')
      status = active ? 'connected' : 'disabled'
    })
    const stream = (
      fixture.query.mock.calls.at(-1)![0] as { prompt: AsyncIterable<SDKUserMessage> }
    ).prompt[Symbol.asyncIterator]()
    let delivered = false
    const first = stream.next().then((item) => {
      delivered = !item.done
      return item
    })
    try {
      const admission = live.submitInitial!(controller.signal)
      await vi.waitFor(() => expect(sdk.mcpServerStatus).toHaveBeenCalledOnce())
      expect(delivered).toBe(false)
      if (outcome === 'cancel') controller.abort()
      else enabled = false
      release(row())
      if (outcome === 'off' || outcome === 'fail') {
        expect(await admission).toEqual({ kind: 'accepted' })
        expect((await first).value).toMatchObject({
          uuid: request.promptUuid,
          message: { content: request.text }
        })
        expect(sdk.toggleMcpServer).toHaveBeenCalledExactlyOnceWith('docs', false)
        expect(await preToolUse('mcp__docs__search')).toBe(outcome === 'fail' ? 'deny' : 'allow')
        live.close()
        expect((await stream.next()).done).toBe(true)
      } else {
        await expect(admission).rejects.toThrow()
        live.close()
        expect((await first).done).toBe(true)
        expect(delivered).toBe(false)
      }
    } finally {
      live.close()
    }
  }
)

it('sends the input when a selected MCP refuses the connection and denies only its tools until it connects (0337 AC1·AC4)', async () => {
  const adapter = new ClaudeAdapter({ global: () => ({ 'mcp:docs': true }) })
  const controller = new AbortController()
  const request = {
    cwd,
    sessionId: null,
    text: 'ordinary message',
    promptUuid: '7f2b4f46-3f6a-4a1e-9d2b-6d1c0c7e8a11',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [], hooks: { normalized: {} } }
  }
  const prepared = await adapter.prepareTurn(request, controller.signal)
  const live = adapter.sendMessage({ ...request, prepared })
  const sdk = fixture.query.mock.results.at(-1)!.value
  let status: McpServerStatus['status'] = 'failed'
  sdk.mcpServerStatus.mockImplementation(async () => [{ name: 'docs', source: 'user', status }])
  sdk.toggleMcpServer.mockImplementation(async () => {
    throw new Error('ECONNREFUSED: Unable to connect. Is the computer able to access the url?')
  })
  const stream = (
    fixture.query.mock.calls.at(-1)![0] as { prompt: AsyncIterable<SDKUserMessage> }
  ).prompt[Symbol.asyncIterator]()
  try {
    expect(await live.submitInitial!(controller.signal)).toEqual({ kind: 'accepted' })
    expect((await stream.next()).value).toMatchObject({ uuid: request.promptUuid })
    expect(sdk.toggleMcpServer).toHaveBeenCalledExactlyOnceWith('docs', true)
    expect(await preToolUse('mcp__docs__search')).toBe('deny')
    expect(await preToolUse('mcp__other__search')).toBe('allow')
    expect(await preToolUse('Read')).toBe('allow')
    sdk.toggleMcpServer.mockImplementation(async () => {
      status = 'connected'
    })
    const next = live.pushTurn!({
      text: 'next message',
      promptUuid: '0d6b9a5e-55a4-4a43-9a36-2c8a3f9e1b22',
      signal: controller.signal
    } as never)
    expect(await next).toEqual({ kind: 'accepted' })
    expect(await preToolUse('mcp__docs__search')).toBe('allow')
  } finally {
    live.close()
  }
})

it('sends the input and denies every target MCP when the mutation scope cannot be resolved (0337 EP-1 ⑦)', async () => {
  const adapter = new ClaudeAdapter({ global: () => ({ 'mcp:docs': true }) })
  const controller = new AbortController()
  const request = {
    cwd,
    sessionId: null,
    text: 'ordinary message',
    promptUuid: '5a0c8e1d-2b7f-4c33-8e0a-9d4b6f2e1c77',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [], hooks: { normalized: {} } }
  }
  const prepared = await adapter.prepareTurn(request, controller.signal)
  const live = adapter.sendMessage({ ...request, prepared })
  const sdk = fixture.query.mock.results.at(-1)!.value
  sdk.mcpServerStatus.mockImplementation(async () => [
    { name: 'docs', source: 'user', status: 'disabled' }
  ])
  // Only the admission's scope lookup fails — preparation already resolved the git root.
  gitRoot.fail = true
  try {
    expect(await live.submitInitial!(controller.signal)).toEqual({ kind: 'accepted' })
    expect(sdk.toggleMcpServer).not.toHaveBeenCalled()
    expect(await preToolUse('mcp__docs__search')).toBe('deny')
    expect(await preToolUse('mcp__other__search')).toBe('allow')
  } finally {
    live.close()
  }
})

it.each([
  ['restarts when the MCP choice changed since spawn', false, 'restartBeforeAccept'],
  ['excludes the server when the choice is unchanged', true, 'accepted']
] as const)('an unregistered ON MCP %s (0337 AC5)', async (_name, selectedAtSpawn, kind) => {
  let selected: boolean = selectedAtSpawn
  const adapter = new ClaudeAdapter({
    global: (): Record<string, boolean> => (selected ? { 'mcp:docs': true } : {})
  })
  const controller = new AbortController()
  const request = {
    cwd,
    sessionId: null,
    text: 'ordinary message',
    promptUuid: '3c1f3a1d-8a5e-4f0e-9a52-1f7c5b9d2e33',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [], hooks: { normalized: {} } }
  }
  const prepared = await adapter.prepareTurn(request, controller.signal)
  const live = adapter.sendMessage({ ...request, prepared })
  const sdk = fixture.query.mock.results.at(-1)!.value
  sdk.mcpServerStatus.mockImplementation(async () => [
    { name: 'docs', source: 'plugin', status: 'connected' }
  ])
  selected = true
  try {
    expect((await live.submitInitial!(controller.signal)).kind).toBe(kind)
    expect(sdk.toggleMcpServer).not.toHaveBeenCalled()
    if (kind === 'accepted') expect(await preToolUse('mcp__docs__search')).toBe('deny')
  } finally {
    live.close()
  }
})

it('waits for the startup connection to finish before disconnecting a native server on the first OFF input', async () => {
  const observedPending = Promise.withResolvers<void>()
  const finishStartup = Promise.withResolvers<void>()
  let reads = 0
  let state: McpServerStatus['status'] = 'pending'
  const query = {
    mcpServerStatus: vi.fn(async (): Promise<McpServerStatus[]> => {
      reads++
      if (reads === 3) {
        observedPending.resolve()
        await finishStartup.promise
        state = 'connected'
      }
      return [{ name: 'docs', source: 'user', status: state }]
    }),
    toggleMcpServer: vi.fn(async (_id: string, enabled: boolean) => {
      state = enabled ? 'connected' : 'disabled'
    })
  }
  const admission = applyClaudeInputResources(
    query,
    'root',
    [{ name: 'docs', enabled: false, sources: ['user'], expectRegistration: true }],
    () => true,
    new AbortController().signal
  )
  await observedPending.promise
  const writesWhileStarting = query.toggleMcpServer.mock.calls.length
  finishStartup.resolve()
  expect(await admission).toEqual({ excluded: [], unregistered: [] })
  expect(writesWhileStarting).toBe(0)
  expect(query.toggleMcpServer).toHaveBeenCalledExactlyOnceWith('docs', false)
  expect(state).toBe('disabled')
})

it('treats omitted extensionControl as empty choices across inputResourcesChanged and pushTurn (0333 E7 A7)', async () => {
  const adapter = new ClaudeAdapter()
  const controller = new AbortController()
  const request = {
    cwd,
    sessionId: null,
    text: 'first message',
    promptUuid: '11111111-1111-4111-8111-111111111111',
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [], hooks: { normalized: {} } }
  }
  const live = await sendPrepared(adapter, request)
  try {
    expect(live.inputResourcesChanged!()).toBe(false)
    await expect(
      live.pushTurn!({
        text: 'second message',
        promptUuid: '22222222-2222-4222-8222-222222222222',
        signal: controller.signal
      } as never)
    ).resolves.toEqual({ kind: 'accepted' })
  } finally {
    live.close()
  }
})

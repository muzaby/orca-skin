// Real bundled CLI + production adapter; the model endpoint is a local fixture.
import { createServer } from 'node:http'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const evidenceDir = resolve(appDir, '../work')
await mkdir(evidenceDir, { recursive: true })
const root = await mkdtemp(join(evidenceDir, 'native-skill-smoke-'))
const config = join(root, 'claude')
const cwd = join(root, 'workspace')
const plugin = process.argv[2] ? resolve(process.argv[2]) : join(root, 'plugin')
const write = async (path, value) => {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, value)
}
await mkdir(join(cwd, '.git'), { recursive: true })
if (!process.argv[2]) {
  await write(
    join(plugin, '.claude-plugin/plugin.json'),
    JSON.stringify({ name: 'frontend-design' })
  )
  await write(
    join(plugin, 'skills/frontend-design/SKILL.md'),
    '---\nname: frontend-design\ndescription: Design fixture interface\n---\nNATIVE_SKILL_EXPANDED_0267. Answer with the supplied design brief: $ARGUMENTS\n'
  )

  await write(
    join(plugin, 'skills/folder-name/SKILL.md'),
    '---\nname: metadata-name\ndescription: Alternate name\n---\nAlias body'
  )
  await write(
    join(plugin, 'skills/internal/SKILL.md'),
    '---\nname: internal\nuser-invocable: false\n---\nInternal body'
  )
}
const sourceBefore = await readFile(join(plugin, 'skills/frontend-design/SKILL.md'), 'utf8')
const bodyMarker = sourceBefore
  .replace(/^---[\s\S]*?\n---\s*/, '')
  .trim()
  .split('\n')[0]
  .slice(0, 35)
await write(
  join(config, 'settings.json'),
  JSON.stringify({ enabledPlugins: { 'frontend-design@fixture': true } })
)
await write(
  join(config, 'plugins/installed_plugins.json'),
  JSON.stringify({
    version: 2,
    plugins: { 'frontend-design@fixture': [{ scope: 'user', installPath: plugin }] }
  })
)
let expanded = false
let brief = false
let requests = 0
const server = createServer(async (req, res) => {
  let raw = ''
  for await (const chunk of req) raw += chunk
  if (!req.url.includes('/messages') || req.url.includes('count_tokens')) {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ input_tokens: 1 }))
    return
  }
  const body = JSON.parse(raw)
  const messages = JSON.stringify(body.messages)
  expanded ||= messages.includes(bodyMarker)
  brief ||= messages.includes('design-brief-0267')
  requests++
  const message = {
    id: `msg_fixture_${requests}`,
    type: 'message',
    role: 'assistant',
    model: body.model,
    content: [{ type: 'text', text: 'Local skill fixture completed.' }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 }
  }
  if (!body.stream) {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(message))
    return
  }
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  const emit = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  emit('message_start', {
    type: 'message_start',
    message: { ...message, content: [], stop_reason: null }
  })
  emit('content_block_start', {
    type: 'content_block_start',
    index: 0,
    content_block: { type: 'text', text: '' }
  })
  emit('content_block_delta', {
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text: message.content[0].text }
  })
  emit('content_block_stop', { type: 'content_block_stop', index: 0 })
  emit('message_delta', {
    type: 'message_delta',
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: 1 }
  })
  emit('message_stop', { type: 'message_stop' })
  res.end()
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) =>
    /^(PATH|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|PROGRAMFILES|PROGRAMFILES\(X86\))$/i.test(key)
  )
)
Object.assign(env, {
  HOME: join(root, 'home'),
  USERPROFILE: join(root, 'home'),
  APPDATA: join(root, 'home/AppData/Roaming'),
  LOCALAPPDATA: join(root, 'home/AppData/Local'),
  TEMP: join(root, 'tmp'),
  TMP: join(root, 'tmp'),
  CLAUDE_CONFIG_DIR: config,
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`,
  ANTHROPIC_API_KEY: 'local-fixture',
  ANTHROPIC_AUTH_TOKEN: 'local-fixture',
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  CLAUDE_CODE_USE_POWERSHELL_TOOL: '1'
})
await mkdir(env.TEMP, { recursive: true })
const { query } = await import('@anthropic-ai/claude-agent-sdk')
const idle = query({
  prompt: {
    async *[Symbol.asyncIterator]() {
      await new Promise(() => {})
      yield { type: 'user', message: { role: 'user', content: 'unused' } }
    }
  },
  options: {
    cwd,
    env,
    settingSources: ['project', 'local'],
    plugins: [{ type: 'local', path: plugin }],
    skills: ['frontend-design:frontend-design'],
    settings: { enabledPlugins: { 'frontend-design@inline': false } }
  }
})
const idleDeadline = setTimeout(() => idle.close(), 15000)
try {
  const commands = await idle.supportedCommands()
  assert(
    !commands.some((command) => command.name === 'frontend-design:frontend-design'),
    'initial inline false must hide the plugin even with an SDK skills allowlist'
  )
} finally {
  clearTimeout(idleDeadline)
  idle.close()
}
const { createServer: createViteServer } = await import('vite')
const loader = await createViteServer({
  root: appDir,
  configFile: false,
  logLevel: 'silent',
  optimizeDeps: { noDiscovery: true, entries: [] },
  server: { middlewareMode: true }
})
let live
let peer
let peerIterator
let projectShared = false
const deadline = setTimeout(() => live?.close(), 90000)
try {
  const { ClaudeAdapter } = await loader.ssrLoadModule('/src/agent/adapters/claude/adapter.ts')
  const { shareNativeResource } = await loader.ssrLoadModule(
    '/src/main/app/native-resource-sharing.ts'
  )
  live = new ClaudeAdapter().sendMessage({
    sessionId: null,
    text: '/frontend-design:frontend-design design-brief-0267',
    cwd,
    env,
    model: 'claude-sonnet-4-6',
    extensions: {
      skills: [
        {
          name: 'unrelated-disabled',
          sourceKind: 'orcinus-orca',
          enabled: false,
          description: '',
          sourceId: 'orcinus-orca',
          sourceLabel: 'Orcinus orca',
          canToggle: true,
          canRemove: true,
          skillPath: join(root, 'unused/SKILL.md'),
          skillDir: join(root, 'unused')
        }
      ]
    }
  })
  let native
  let warmTurn = false
  let followupStarted = false
  let nativeSessionId
  const onIdle = (fn) => ({
    update: (note) => {
      if (note.update.sessionUpdate === 'state_update' && note.update.state === 'idle') {
        fn(note.sessionId)
      }
    },
    extension: () => undefined
  })
  const firstIdle = Promise.withResolvers()
  const secondIdle = Promise.withResolvers()
  live = new ClaudeAdapter().sendMessage({
    sessionId: null,
    text: 'Verify the enabled native plugin.',
    cwd,
    env,
    model: 'claude-sonnet-4-6',
    extensions: { skills: [] },
    acpClient: onIdle((sid) => {
      nativeSessionId = sid
      if (followupStarted) secondIdle.resolve(sid)
      else firstIdle.resolve(sid)
    })
  })
  const liveRun = live.run().catch(() => undefined)
  {
    await firstIdle.promise
    native = await live.nativeResources()
    const installed = native.items.find(
      (item) => item.kind === 'plugin' && item.name === 'frontend-design@fixture'
    )
    assert(installed?.canToggle, 'native installation must support session controls')
    const peerIdle = Promise.withResolvers()
    peer = new ClaudeAdapter().sendMessage({
      sessionId: null,
      text: 'Verify another session in the same project.',
      cwd,
      env,
      model: 'claude-sonnet-4-6',
      extensions: { skills: [] },
      acpClient: onIdle((sid) => peerIdle.resolve(sid))
    })
    peerIterator = peer.run().catch(() => undefined)
    const peerId = await peerIdle.promise
    const runtimes = new Map([
        [nativeSessionId, live],
        [peerId, peer]
      ])
      const observed = new Map()
      const sharing = {
        scope: () => cwd,
        peers: () => [...runtimes].map(([sessionId, runtime]) => ({ sessionId, runtime })),
        changed: (id, value) => observed.set(id, value)
      }
      const setPlugin = async (enabled) => {
        await shareNativeResource(
          {
            sessionId: nativeSessionId,
            generation: native.generation,
            kind: 'plugin',
            id: installed.id,
            enabled
          },
          live,
          cwd,
          sharing,
          (id) => runtimes.get(id),
          (_id, runtime) => runtime.nativeResources()
        )
        for (const runtime of runtimes.values())
          assert.equal(
            (await runtime.nativeResources()).items.find((item) => item.id === installed.id)
              .enabled,
            enabled
          )
        assert.equal(observed.size, 2, 'both real session snapshots must be published')
        projectShared = true
      }
      await setPlugin(false)
      const disabled = await live.nativeResources()
      assert(!disabled.items.find((item) => item.id === installed.id).enabled)
      assert(
        !disabled.commands.some((command) => command.name === 'frontend-design:frontend-design')
      )
      // A false source flag must not override the user's newly persisted workspace choice.
      await write(
        join(config, 'settings.json'),
        JSON.stringify({ enabledPlugins: { 'frontend-design@fixture': false } })
      )
      await setPlugin(true)
      const enabled = await live.nativeResources()
      assert(enabled.items.find((item) => item.id === installed.id).enabled)
      assert(enabled.commands.some((command) => command.name === 'frontend-design:frontend-design'))
      assert.equal(
        JSON.parse(await readFile(join(cwd, '.claude/settings.local.json'), 'utf8')).enabledPlugins[
          'frontend-design@fixture'
        ],
        true
      )
      followupStarted = true
      await live.pushTurn({ text: 'Continue the same session.', effort: 'low' })
  }
  await secondIdle.promise
  native = await live.nativeResources()
  assert(
    native.items.find((item) => item.kind === 'plugin').enabled,
    'plugin must remain enabled after a follow-up turn'
  )
  warmTurn = true
  live.close()
  await liveRun
  assert(warmTurn, 'CLI must complete the follow-up turn')
  const restartIdle = Promise.withResolvers()
  live = new ClaudeAdapter().sendMessage({
    sessionId: nativeSessionId,
    text: 'Verify the saved plugin selection after process restart.',
    cwd,
    env,
    model: 'claude-sonnet-4-6',
    extensions: { skills: [] },
    acpClient: onIdle(() => restartIdle.resolve())
  })
  const restartRun = live.run().catch(() => undefined)
  await restartIdle.promise
  const restored = await live.nativeResources()
  assert(
    restored.items.find((item) => item.kind === 'plugin').enabled,
    'a fresh CLI process must restore the enabled plugin'
  )
  assert(
    restored.commands.some((command) => command.name === 'frontend-design:frontend-design')
  )
  const restartEnabled = true
  live.close()
  await restartRun
  assert(restartEnabled, 'fresh CLI process must complete a turn')
  assert(native, 'CLI must complete a turn')
  assert(native.commands.some((command) => command.name === 'frontend-design:frontend-design'))
  assert(
    native.items.some((item) => item.kind === 'plugin' && item.name === 'frontend-design@fixture')
  )
  if (!process.argv[2]) {
    assert(
      native.commands.some((command) => command.name === 'frontend-design:metadata-name'),
      'metadata name must match native CLI'
    )
    assert(
      !native.commands.some((command) => command.name === 'frontend-design:internal'),
      'hidden skill must not be offered'
    )
  }
  assert.equal(
    await readFile(join(plugin, 'skills/frontend-design/SKILL.md'), 'utf8'),
    sourceBefore
  )
  assert(expanded, 'CLI must expand the plugin skill into the model request')
  assert(brief, 'CLI must preserve the supplied skill arguments')
  const settings = JSON.parse(await readFile(join(config, 'settings.json'), 'utf8'))
  assert.equal(settings.enabledPlugins['frontend-design@fixture'], false)
  console.log(
    JSON.stringify({
      commands: native.commands.map((command) => command.name),
      expanded,
      brief,
      requests,
      runtimeToggle: true,
      warmTurn,
      restartEnabled,
      projectShared
    })
  )
} finally {
  clearTimeout(deadline)
  live?.close()
  peer?.close()
  await peerIterator?.return?.()
  await loader.close()
  server.closeAllConnections()
  await new Promise((done) => server.close(done))
}

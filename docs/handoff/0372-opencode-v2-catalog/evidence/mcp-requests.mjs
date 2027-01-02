// 0372 plan §8 표 D의 재현 도구 — 실제 OpenCode CLI에 MCP 요청을 보내고 답까지의 시간과 상태를 잰다.
// 빈 홈과 임시 폴더를 쓰고 모델을 부르지 않는다. PC의 OpenCode는 건드리지 않는다. 판정하지 않고 값만 낸다.
//
//   (app 폴더에서) node scripts/opencode-cli.mjs
//   node ../docs/handoff/0372-opencode-v2-catalog/evidence/mcp-requests.mjs [times again stubborn events]
//   npx electron ../docs/handoff/0372-opencode-v2-catalog/evidence/mcp-requests.mjs [connections times limit]
//
// Electron으로 부르면 앱처럼 보조 프로세스의 net.fetch로 묻는다(Linux는 앞에 xvfb-run -a, 뒤에 --no-sandbox).
// connections와 limit은 Electron에서만 뜻이 있다 — Node의 fetch에는 연결의 한도가 없다.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SELF = fileURLToPath(import.meta.url)
const electron = process.versions.electron && (await import('electron')).default
const picked = process.argv.slice(2).filter((arg) => !arg.startsWith('--') && !arg.endsWith('.mjs'))
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const from = (file) => import(pathToFileURL(join(process.cwd(), file)))

/** 이름 · 답하는 법 · 처음 답하기까지의 ms를 인자로 받는 MCP */
const MCP = `
const [name, mode, delay] = process.argv.slice(2)
if (mode === 'stubborn') {
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => {})
  setInterval(() => {}, 1000)
  setTimeout(() => process.exit(0), 60000)
} else process.stdin.on('end', () => process.exit(0))
process.stdout.on('error', () => {})
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line)
  if (id === undefined || mode === 'silent') return
  const result = {
    initialize: { protocolVersion: params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name, version: '1' } },
    'tools/list': { tools: [] }
  }[method]
  const send = () => console.log(JSON.stringify({ jsonrpc: '2.0', id, result: result ?? {} }))
  setTimeout(send, method === 'initialize' ? Number(delay) : 0)
})`

async function start(version, fetchImpl) {
  const { ensure } = await from('scripts/opencode-cli.mjs')
  const { OpenCode } = await from('node_modules/@opencode/client/dist/promise/index.js')
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'oo-mcp-requests-')))
  const [home, directory, script] = ['home', 'work', 'mcp.cjs'].map((name) => join(root, name))
  for (const folder of [home, directory]) mkdirSync(folder)
  writeFileSync(script, MCP)
  const password = randomBytes(16).toString('hex')
  const clean = Object.entries(process.env).filter(
    ([key]) => !/^(OPENCODE|XDG_|ELECTRON)/i.test(key)
  )
  const env = {
    ...Object.fromEntries(clean),
    ...{ HOME: home, USERPROFILE: home, OPENCODE_DISABLE_MODELS_FETCH: '1' },
    OPENCODE_PASSWORD: password,
    OPENCODE_CONFIG_CONTENT: JSON.stringify({ plugins: ['-opencode.config.mcp'] })
  }
  const child = spawn(
    ensure(version),
    ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'],
    { cwd: directory, env, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }
  )
  const line = await new Promise((done) =>
    createInterface({ input: child.stdout }).once('line', done)
  )
  const client = OpenCode.make({
    baseUrl: JSON.parse(line).url,
    headers: { authorization: `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}` },
    fetch: fetchImpl
  })
  const location = { location: { directory } }
  while (!(await client.plugin.list(location)).data.length) await sleep(50)
  const end = new AbortController()
  const changes = []
  void (async () => {
    for await (const event of client.event.subscribe({ signal: end.signal }))
      if (event.type === 'mcp.status.changed') changes.push({ at: performance.now(), event })
  })().catch(() => undefined)
  await sleep(200)
  const call = (name) => (server, signal, config) =>
    client.experimental.mcp[name]({ ...location, server, ...(config && { config }) }, { signal })
  return {
    changes,
    client,
    location,
    add: (name, config) => call('add')(name, undefined, config),
    connect: call('connect'),
    disconnect: call('disconnect'),
    remove: call('remove'),
    config: (name, mode = 'answer', delay = 0, environment = {}) => ({
      type: 'local',
      command: [process.execPath, script, name, mode, String(delay)],
      environment: { ELECTRON_RUN_AS_NODE: '1', ...environment },
      disabled: true
    }),
    list: (signal) => client.mcp.list(location, { signal }),
    status: async () =>
      Object.fromEntries(
        (await client.mcp.list(location)).data.map(({ name, status }) => [name, status.status])
      ),
    async close() {
      end.abort()
      child.stdin.end()
      const gone = new Promise((done) => child.once('exit', done))
      await Promise.race([gone, sleep(8000).then(() => child.kill('SIGKILL'))])
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  }
}

const since = (at) => `${Math.round(performance.now() - at)} ms`
const timed = async (work) => {
  const at = performance.now()
  const how = await work.then(
    () => '',
    () => '답 없음 '
  )
  return how + since(at)
}
/** 보내고, 서버가 받은 것을 목록에서 보고, 끊는다 — 참조 구현의 `connect`와 같다. */
async function begin(at, name) {
  const request = new AbortController()
  let answered = false
  at.connect(name, request.signal).then(
    () => (answered = true),
    () => undefined
  )
  for (
    let wait = 2;
    !answered && !['pending', 'connected'].includes((await at.status())[name]);
    wait *= 2
  )
    await sleep(wait)
  request.abort()
}
const cut = async (at, name, ms) => {
  const request = new AbortController()
  at.connect(name, request.signal).catch(() => undefined)
  if (ms) await sleep(ms)
  request.abort()
}

const cases = {
  /** 답하지 않는 MCP를 연결하는 동안 다른 요청이 나가는가 */
  async connections(at, print) {
    const delays = [0, 1, 3, 5, 10, 50]
    for (const ms of delays) await at.add(`cut${ms}`, at.config(`cut${ms}`, 'answer', 300))
    for (const ms of delays) await cut(at, `cut${ms}`, ms)
    await sleep(2000)
    let status = await at.status()
    print('보내고 끊은 connect', delays.map((ms) => `${ms} ms ${status[`cut${ms}`]}`).join(' · '))
    const names = Array.from({ length: 6 }, (_, i) => `silent${i}`)
    for (const name of names) await at.add(name, at.config(name, 'silent'))
    const held = new AbortController()
    const list = () => timed(at.list(AbortSignal.timeout(4000)))
    for (const [i, name] of names.entries()) {
      at.connect(name, held.signal).catch(() => undefined)
      await sleep(100)
      if (i >= 3) print(`답하지 않는 ${i + 1}개를 연결하는 동안 목록`, await list())
    }
    held.abort()
    await sleep(50)
    print('그 요청들을 끊은 뒤 목록', await list())
    status = await at.status()
    print('그 MCP들', names.map((name) => status[name]).join(' '))
  },

  /** 보통의 시간 */
  async times(at, print) {
    const names = (kind) => Array.from({ length: 10 }, (_, i) => `${kind}${i}`)
    const add = (name) => at.add(name, at.config(name, 'answer', 300))
    print('꺼진 채로 등록 하나', await timed(add('one')))
    let from = performance.now()
    for (const name of names('a')) await add(name)
    print('등록 10개를 하나씩', since(from))
    print('등록 10개를 함께', await timed(Promise.all(names('b').map(add))))
    from = performance.now()
    for (const name of names('a')) await begin(at, name)
    print('연결 10개를 하나씩 시작', since(from))
  },

  /** 이미 연결했거나 연결 중인 것에 다시 보냄 · 연결 중인 것을 끔 */
  async again(at, print) {
    for (const [name, delay] of Object.entries({ done: 300, slow: 1500, off: 1500 }))
      await at.add(name, at.config(name, 'answer', delay))
    await at.connect('done')
    print('연결된 것에 connect', await timed(at.connect('done')))
    await cut(at, 'slow', 100)
    print('연결 중(1.5초)인 것에 connect', await timed(at.connect('slow')))
    await cut(at, 'off', 100)
    print('연결 중(1.5초)인 것을 해제', await timed(at.disconnect('off')), (await at.status()).off)
  },

  /** 끄라는 신호를 듣지 않는 MCP */
  async stubborn(at, print) {
    const busy = ['a', 'b', 'c']
    for (const name of busy) {
      await at.add(name, at.config(name, 'stubborn'))
      await at.connect(name)
    }
    for (const label of busy) {
      for (const kind of ['connect', 'disconnect']) await at.add(kind + label, at.config(kind))
      await at.connect(`disconnect${label}`)
    }
    const during = async (title, name, work) => {
      const from = performance.now()
      const whole = work.then(() => since(from))
      await sleep(200)
      const list = await timed(at.list())
      const shown = (await at.status())[name]
      const others = await Promise.all([
        timed(at.add(`new${name}`, at.config('new'))).then((ms) => `등록 ${ms}`),
        timed(at.connect(`connect${name}`)).then((ms) => `연결 ${ms}`),
        timed(at.disconnect(`disconnect${name}`)).then((ms) => `해제 ${ms}`),
        timed(at.client.config.get(at.location)).then((ms) => `설정 ${ms}`)
      ])
      print(`${title} ${await whole} · 목록 ${list}(${shown}) · 다른 MCP ${others.join(' · ')}`)
    }
    await during('해제', 'a', at.disconnect('a'))
    await during('제거', 'b', at.remove('b'))
    await during('새 정의로 등록', 'c', at.add('c', at.config('c', 'stubborn', 0, { X: '1' })))
    await at.connect('a')
    const off = new AbortController()
    at.disconnect('a', off.signal).catch(() => undefined)
    await sleep(300)
    off.abort()
    print('해제를 0.3초에 끊고 connect', await timed(at.connect('a')), (await at.status()).a)
  },

  /** 알림의 내용과 차례 */
  async events(at, print) {
    await at.add('docs', at.config('docs'))
    await at.connect('docs')
    await sleep(150)
    print('알림', JSON.stringify(at.changes.at(-1).event.data))
    let seen = at.changes.length
    await at.add('docs', at.config('docs'))
    await sleep(150)
    print('같은 정의를 다시 등록한 알림', at.changes.length - seen)
    let late = 0
    for (let i = 1; i <= 20; i++) {
      seen = at.changes.length
      await at.add('docs', at.config('docs', 'answer', i))
      if (at.changes.length === seen) late++
      await at.connect('docs')
      await sleep(20)
    }
    print('새 정의로 등록하고 바로 connect — 등록의 알림이 connect를 보낸 뒤에 온 것', `${late}/20`)
  }
}

async function measure(fetchImpl, label) {
  const { versions } = await from('scripts/opencode-cli.mjs')
  const names = picked.filter((name) => name in cases)
  for (const version of versions())
    for (const name of names.length ? names : Object.keys(cases)) {
      const at = await start(version, fetchImpl)
      try {
        await cases[name](at, (...parts) =>
          console.log([version, label, name, parts.join(' ')].join(' | '))
        )
      } finally {
        await at.close()
      }
    }
}

/** 연결의 한도를 푸는 스위치가 보조 프로세스에도 듣는가. OpenCode 없이 답하지 않는 서버로 본다. */
async function limit() {
  const { app, net, utilityProcess } = electron
  let open = new Set()
  const server = createServer((request) => void open.add(request.socket))
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${server.address().port}/`
  const held = new AbortController()
  for (let i = 0; i < 12; i++) net.fetch(url + i, { signal: held.signal }).catch(() => undefined)
  await sleep(500)
  console.log(`limit | 셸에서 답 없는 요청 12개 가운데 서버에 닿은 것 ${open.size}`)
  held.abort()
  await sleep(300)
  open = new Set()
  const child = utilityProcess.fork(SELF, [url], { stdio: 'inherit' })
  await sleep(1500)
  console.log(`limit | 보조 프로세스에서 ${open.size}`)
  child.kill()
  server.closeAllConnections()
  app.exit(0)
}

if (!electron) await measure(fetch, 'fetch')
else if (process.type === 'utility') {
  const { net } = electron
  const url = process.argv.find((arg) => arg.startsWith('http://'))
  if (url) for (let i = 0; i < 12; i++) net.fetch(url + i).catch(() => undefined)
  else
    void measure((input, init) => net.fetch(input.url ?? input.href ?? input, init), 'net.fetch')
      .catch((error) => console.error(error))
      .finally(() => process.exit(0))
} else {
  const { app, utilityProcess } = electron
  app.disableHardwareAcceleration()
  if (picked.includes('limit'))
    app.commandLine.appendSwitch('ignore-connections-limit', '127.0.0.1')
  void app.whenReady().then(() => {
    if (picked.includes('limit')) return limit()
    const child = utilityProcess.fork(SELF, picked, { stdio: 'inherit' })
    child.once('exit', () => app.exit(0))
  })
}

// 0370 plan §8의 재현 도구 — 실제 OpenCode CLI로 서버의 시작·종료·폴더 수명을 잰다. 모의 모델과 빈 홈 폴더로
// 돌아 사용자의 OpenCode 설정·DB를 건드리지 않는다. 판정하지 않고 측정한 값만 한 줄씩 낸다.
//
//   npm i --prefix <폴더> @opencode/client@2.6.7 @opencode/cli@2.6.7
//   node server-probe.mjs <폴더> [경우 …]   (생략하면 update·install·bun을 뺀 전부 — 하나씩 돈다)
//   경우: start stop paths folder mcp reconnect update install bun
//
// 다른 CLI 버전은 OPENCODE_BIN=<실행 파일>로 넘긴다. update·install·bun은 임시 폴더에 CLI를 설치한다.
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { createServer } from 'node:http'
import { connect, createServer as createRelay } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, delimiter, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const [root, ...picked] = process.argv.slice(2)
if (!root)
  throw new Error('사용: node server-probe.mjs <@opencode/client·cli를 설치한 폴더> [경우 …]')
const packages = resolve(root, 'node_modules/@opencode')
const BIN = process.env.OPENCODE_BIN ?? join(packages, 'cli/bin/opencode.exe')
const { OpenCode } = await import(
  pathToFileURL(join(packages, 'client/dist/promise/index.js')).href
)
const windows = process.platform === 'win32'
const run = promisify(execFile)
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(read, ms = 15_000, every = 25) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(every)) {
    const value = await read()
    if (value) return value
  }
  return null
}
const print = (name, ...parts) => console.log([name, ...parts].join(' | '))

// OpenAI 호환 모의 모델. reply(body, n) → { text } | { pieces, gap } | { tool }
async function mockModel(reply) {
  const requests = []
  const server = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
    const n = requests.push({ at: Date.now(), body }) - 1
    const { text, pieces = [text ?? ''], gap = 0, tool } = await reply(body, n)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const send = (delta, finish = null, extra = {}) =>
      res.write(
        `data: ${JSON.stringify({ id: `c${n}`, object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }], ...extra })}\n\n`
      )
    send({ role: 'assistant', content: '' })
    for (const content of pieces) {
      send({ content })
      if (gap) await sleep(gap)
    }
    if (tool)
      send({
        tool_calls: [
          {
            index: 0,
            id: `call_${n}`,
            type: 'function',
            function: { name: tool.name, arguments: JSON.stringify(tool.args) }
          }
        ]
      })
    send({}, tool ? 'tool_calls' : 'stop', {
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
    })
    res.end('data: [DONE]\n\n')
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return {
    requests,
    url: `http://127.0.0.1:${server.address().port}/v1`,
    close: () => (server.closeAllConnections(), server.close())
  }
}

// Windows 러너의 임시 폴더는 8.3 짧은 이름이라 긴 이름을 기준으로 삼는다
const TEMP = windows ? realpathSync.native(tmpdir()) : tmpdir()
const homes = []
function world({ name = 'opencode-server-', project = 'project' } = {}) {
  const home = mkdtempSync(join(TEMP, name))
  homes.push(home)
  const directory = join(home, project)
  mkdirSync(directory)
  const env = { ...process.env, HOME: home, USERPROFILE: home, OPENCODE_DISABLE_MODELS_FETCH: '1' }
  for (const key of Object.keys(env))
    if (/^(XDG_|OPENCODE_(?!DISABLE_MODELS))/i.test(key)) delete env[key]
  return { home, directory, env }
}

const config = (url, extra = {}) => ({
  share: 'disabled',
  snapshots: false,
  automations: false,
  experimental: { location_idle_timeout: false },
  model: 'mock/m1',
  provider: {
    mock: {
      npm: '@ai-sdk/openai-compatible',
      name: 'Mock',
      options: { baseURL: url, apiKey: 'x' },
      models: { m1: { name: 'M1' } }
    }
  },
  ...extra
})

const ARGS = ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0']
// owner: true면 중간 Node 프로세스가 서버를 띄운다(앱의 에이전트 호스트 자리)
async function serve(at, content, { bin = BIN, owner = false } = {}) {
  const password = randomBytes(24).toString('base64url')
  const started = performance.now()
  const options = {
    cwd: at.home,
    env: {
      ...at.env,
      OPENCODE_PASSWORD: password,
      OPENCODE_CONFIG_CONTENT: JSON.stringify(content)
    },
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true
  }
  const script = `const c=require('child_process').spawn(${JSON.stringify(bin)},${JSON.stringify(ARGS)},{stdio:['pipe','inherit','ignore'],windowsHide:true});process.stderr.write(String(c.pid));setInterval(()=>{},1000)`
  const child = owner
    ? spawn(process.execPath, ['-e', script], { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(bin, ARGS, options)
  let pid = child.pid
  if (owner)
    pid = await new Promise((done) => child.stderr.once('data', (value) => done(Number(value))))
  const lines = []
  const line = await new Promise((ready, fail) => {
    const reader = createInterface({ input: child.stdout })
    reader.on('line', (value) => lines.push(value))
    reader.once('line', ready)
    child.once('error', fail)
    child.once('exit', (code) => fail(new Error(`서버가 준비 전에 끝남(${code})`)))
  })
  const readyMs = Math.round(performance.now() - started)
  const url = JSON.parse(line).url
  const authorization = `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`
  const exited = new Promise((done) => child.once('exit', (code) => done(code)))
  return {
    child,
    pid,
    url,
    lines,
    password,
    readyMs,
    exited,
    client: OpenCode.make({ baseUrl: url, headers: { authorization } }),
    close: async () => {
      if (child.stdin) child.stdin.end()
      else child.kill('SIGKILL')
      if (!(await Promise.race([exited.then(() => true), sleep(8000)]))) child.kill('SIGKILL')
    }
  }
}

// 로컬 MCP count개. 앞의 broken개는 응답하지 않는다
function mcpServers(at, count, broken) {
  const script = join(at.home, 'mcp.cjs')
  writeFileSync(
    script,
    `const mode=process.argv[2];let buffer='';const send=(m)=>process.stdout.write(JSON.stringify(m)+'\\n');
process.stdin.on('data',(chunk)=>{buffer+=chunk;let i;while((i=buffer.indexOf('\\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);if(!line.trim()||mode==='silent')continue;const m=JSON.parse(line);if(m.method==='initialize')send({jsonrpc:'2.0',id:m.id,result:{protocolVersion:m.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'probe',version:'1'}}});else if(m.method==='tools/list')send({jsonrpc:'2.0',id:m.id,result:{tools:[{name:'ping',inputSchema:{type:'object',properties:{}}}]}});else if(m.id!==undefined)send({jsonrpc:'2.0',id:m.id,result:{}})}});setInterval(()=>{},1000)`
  )
  const servers = Object.fromEntries(
    Array.from({ length: count }, (_, i) => [
      `probe${i}`,
      {
        type: 'local',
        command: [process.execPath, script, i < broken ? 'silent' : 'ok'],
        codemode: false
      }
    ])
  )
  return { mcp: { servers } }
}

const items = (value) => value?.data ?? value ?? []
const ready = (client, directory) =>
  until(async () => items(await client.plugin.list({ location: { directory } })).length)
async function open(client, directory) {
  const started = performance.now()
  await ready(client, directory)
  return Math.round(performance.now() - started)
}
function listen(client) {
  const controller = new AbortController()
  const events = []
  const state = { events, ended: undefined, stop: () => controller.abort() }
  void (async () => {
    try {
      for await (const event of client.event.subscribe({ signal: controller.signal }))
        events.push(event)
      state.ended = '끝남'
    } catch (error) {
      state.ended = String(error).slice(0, 60)
    }
  })()
  return state
}

// 이 PC의 프로세스 [{ pid, parent, args }]
async function processes() {
  if (!windows) {
    const { stdout } = await run('ps', ['-eo', 'pid=,ppid=,args='])
    return stdout
      .trim()
      .split('\n')
      .map((line) => line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/))
      .filter(Boolean)
      .map(([, pid, parent, args]) => ({ pid: Number(pid), parent: Number(parent), args }))
  }
  const { stdout } = await run(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress'
    ],
    { maxBuffer: 64 * 1024 * 1024, windowsHide: true }
  )
  return JSON.parse(stdout).map((item) => ({
    pid: item.ProcessId,
    parent: item.ParentProcessId,
    args: item.CommandLine ?? ''
  }))
}
function tree(all, pid) {
  const found = all.filter((item) => item.pid === pid)
  for (let i = 0; i < found.length; i++)
    found.push(...all.filter((item) => item.parent === found[i].pid && !found.includes(item)))
  return found
}
const short = (item) =>
  basename((item.args.match(/^"([^"]+)"|^\S+/)?.[0] ?? '?').replaceAll('"', ''))

// 서버 안에서 60초 동안 도는 명령을 하나 켠다
async function running(at, server, model, file) {
  const id = (
    await server.client.session.create({ location: { directory: at.directory }, title: 'probe' })
  ).id
  await server.client.session.prompt({ sessionID: id, text: 'go', delivery: 'queue' })
  await until(async () => {
    const [request] = await server.client.permission.list({ sessionID: id })
    if (request)
      await server.client.permission.reply({
        sessionID: id,
        requestID: request.id,
        decision: 'once'
      })
    return existsSync(file)
  })
  return model
}

const cases = {
  // 준비 시간 · 첫 줄 · 인증 · 종료 시간 · CLI가 만든 파일
  async start() {
    const at = world()
    const model = await mockModel(() => ({ text: 'ok' }))
    const before = performance.now()
    const { stdout: version } = await run(BIN, ['--version'], { env: at.env, windowsHide: true })
    const versionMs = Math.round(performance.now() - before)
    const times = []
    for (let i = 0; i < 3; i++) {
      const server = await serve(at, config(model.url))
      const bare = (await fetch(`${server.url}/api/info`)).status
      const info = await server.client.server.info()
      const stopped = performance.now()
      server.child.stdin.end()
      const code = await Promise.race([server.exited, sleep(8000).then(() => '8초 넘김')])
      times.push(
        `준비 ${server.readyMs} ms · 종료 ${Math.round(performance.now() - stopped)} ms(코드 ${code})`
      )
      if (i === 0)
        print(
          'start',
          `--version ${version.trim()} ${versionMs} ms`,
          `첫 줄 키 ${Object.keys(JSON.parse(server.lines[0]))}`,
          `인증 없이 ${bare}`,
          `info ${JSON.stringify(info).slice(0, 120)}`
        )
    }
    print('start', ...times)
    const files = readdirSync(at.home, { recursive: true, withFileTypes: true })
      .filter((item) => item.isFile())
      .map((item) => join(item.parentPath, item.name).slice(at.home.length + 1))
    print('start', `CLI가 만든 파일 ${files.join(' , ')}`)
    model.close()
  },

  // 명령 하나가 돌고 로컬 MCP 두 개(하나는 무응답)가 붙은 서버를 끝내면 무엇이 남는가
  async stop() {
    const ways = [
      ['stdin을 닫음', false, (server) => server.child.stdin.end()],
      ['서버를 강제 종료', false, (server) => server.child.kill('SIGKILL')],
      ['서버를 띄운 프로세스가 죽음', true, (server) => server.child.kill('SIGKILL')],
      ...(windows
        ? [
            [
              'taskkill /T /F',
              false,
              (server) => run('taskkill.exe', ['/PID', String(server.pid), '/T', '/F'])
            ]
          ]
        : []),
      // 앱이 닫는 순서 — 서버가 정리하는 도중에 끝내면 자식이 떨어져 남는지를 때를 바꿔 가며 본다
      ...[100, 400, 1000, 2000].map((ms) => [
        `stdin을 닫고 ${ms} ms 뒤 트리 종료`,
        false,
        async (server) => {
          server.child.stdin.end()
          const exited = server.exited.then(() => true)
          if (await Promise.race([exited, sleep(ms).then(() => false)])) return
          if (!windows) return void server.child.kill()
          await run('taskkill.exe', ['/PID', String(server.pid), '/T', '/F']).catch(() => undefined)
        }
      ])
    ]
    for (const [way, owner, end] of ways) {
      const at = world()
      const file = join(at.directory, 'seen.txt')
      const command = `node -e "require('fs').writeFileSync('seen.txt',String(process.env.OPENCODE_PASSWORD));setTimeout(()=>{},60000)"`
      const model = await mockModel((body) =>
        body.messages.at(-1).role === 'tool'
          ? { text: 'done' }
          : { tool: { name: 'shell', args: { command, description: 'probe' } } }
      )
      const server = await serve(
        at,
        config(model.url, { permission: 'ask', ...mcpServers(at, 2, 1) }),
        { owner }
      )
      await running(at, server, model, file)
      const before = tree(await processes(), server.pid)
      const mcp = before.filter((item) => item.args.includes('mcp.cjs')).length
      // 다른 프로세스 아래로 옮겨 가는 도우미도 찾도록 pid로 센다
      const pids = new Set(before.map((item) => item.pid))
      const at0 = performance.now()
      await end(server)
      const left = async () => (await processes()).filter((item) => pids.has(item.pid))
      const gone = await until(async () => !(await left()).length, 10_000, windows ? 100 : 25)
      const rest = gone ? [] : await left()
      print(
        `stop | ${way}`,
        `끝내기 전 ${before.map(short).join('+')}(MCP ${mcp}개)`,
        gone
          ? `${Math.round(performance.now() - at0)} ms 안에 0개`
          : `10초 뒤 남음 ${rest.map(short).join('+')}`,
        `도구가 본 비밀번호 ${readFileSync(file, 'utf8')}`
      )
      for (const item of rest) {
        try {
          process.kill(item.pid, 'SIGKILL')
        } catch {
          /* 이미 끝남 */
        }
      }
      server.child.kill('SIGKILL')
      model.close()
    }
  },

  // 한글·공백이 든 경로, 같은 폴더를 다르게 적은 경로를 하나로 보는가
  async paths() {
    const at = world({ name: '오르카 시험-', project: '새 폴더 (1)' })
    const model = await mockModel(() => ({ text: 'ok' }))
    const server = await serve(at, config(model.url))
    const stream = listen(server.client)
    await until(() => stream.events.length)
    const variants = [['그대로', at.directory]]
    if (windows)
      variants.push(
        [
          '드라이브 글자의 대소문자를 바꿈',
          at.directory.replace(/^[a-z]/i, (c) =>
            c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()
          )
        ],
        ['모두 소문자', at.directory.toLowerCase()],
        ['슬래시(/)', at.directory.replaceAll('\\', '/')],
        ['끝에 구분자', `${at.directory}\\`],
        ...(tmpdir() === TEMP ? [] : [['8.3 짧은 이름', at.directory.replace(TEMP, tmpdir())]])
      )
    else variants.push(['끝에 구분자', `${at.directory}/`])
    for (const [label, directory] of variants) {
      const openMs = await open(server.client, directory)
      const session = await server.client.session.create({
        location: { directory },
        title: 'probe'
      })
      await server.client.session.prompt({ sessionID: session.id, text: 'go', delivery: 'queue' })
      const ended = await until(() =>
        stream.events.find(
          (event) =>
            /^session\.execution\.(succeeded|failed)$/.test(event.type) &&
            event.data.sessionID === session.id
        )
      )
      const folders = items(await server.client.debug.location.list())
      print(
        `paths | ${label}`,
        `여는 시간 ${openMs} ms`,
        `세션의 폴더 ${session.location.directory === at.directory ? '원래와 같음' : session.location.directory}`,
        `이벤트의 폴더 ${ended?.location?.directory === at.directory ? '원래와 같음' : (ended?.location?.directory ?? '없음')}`,
        `답변 ${ended?.type.split('.').at(-1) ?? '없음'}`,
        `열린 폴더 ${folders.length}개`
      )
    }
    stream.stop()
    await server.close()
    model.close()
  },

  // 폴더를 여는 시간 · 다시 쓰는 시간 · 닫았다 여는 시간
  async folder() {
    const at = world()
    const model = await mockModel(() => ({ text: 'ok' }))
    const server = await serve(at, config(model.url))
    const location = { directory: at.directory }
    const first = await open(server.client, at.directory)
    const again = await open(server.client, at.directory)
    const evicted = await server.client.debug.location.evict({ location }).then(
      (value) => JSON.stringify(value ?? null),
      (error) => String(error).slice(0, 80)
    )
    const folders = items(await server.client.debug.location.list()).length
    const reopened = await open(server.client, at.directory)
    print(
      'folder',
      `처음 ${first} ms`,
      `이미 열림 ${again} ms`,
      `닫기 응답 ${evicted} · 남은 폴더 ${folders}개`,
      `다시 엶 ${reopened} ms`
    )
    await server.close()
    model.close()
  },

  // MCP 10개 중 7개가 응답하지 않을 때 첫 모델 호출까지
  async mcp() {
    const at = world()
    for (const broken of [0, 7]) {
      const model = await mockModel(() => ({ text: 'ok' }))
      const server = await serve(at, config(model.url, mcpServers(at, 10, broken)))
      const started = performance.now()
      const wall = Date.now()
      await ready(server.client, at.directory)
      const openMs = Math.round(performance.now() - started)
      const session = await server.client.session.create({
        location: { directory: at.directory },
        title: 'probe'
      })
      await server.client.session.prompt({ sessionID: session.id, text: 'go', delivery: 'queue' })
      await until(() => model.requests.length, 30_000)
      const tools = (model.requests[0]?.body.tools ?? []).filter((tool) =>
        /ping/.test(tool.function.name)
      ).length
      print(
        `mcp | 10개 중 ${broken}개 무응답`,
        `폴더 준비 ${openMs} ms`,
        `첫 모델 호출 ${model.requests[0] ? model.requests[0].at - wall : '없음'} ms`,
        `그때 보인 MCP 도구 ${tools}개`
      )
      await server.close()
      model.close()
    }
  },

  // 답변 중에 이벤트 연결(TCP)이 끊겼다 이어지면 빠진 본문을 어디서 얻는가
  async reconnect() {
    for (const [label, gap] of [
      ['답변 중에 다시 이어짐', 600],
      ['답변이 끝난 뒤에 이어짐', 3000]
    ]) {
      const at = world()
      const pieces = Array.from({ length: 40 }, (_, i) => `w${i} `)
      const model = await mockModel(() => ({ pieces, gap: 40 }))
      const server = await serve(at, config(model.url))
      await ready(server.client, at.directory)
      // 클라이언트와 서버 사이의 중계 — 이 연결만 끊는다
      const port = Number(new URL(server.url).port)
      const sockets = new Set()
      let refuse = false
      const relay = createRelay((socket) => {
        if (refuse) return socket.destroy()
        const upstream = connect(port, '127.0.0.1')
        sockets.add(socket)
        socket.pipe(upstream)
        upstream.pipe(socket)
        for (const side of [socket, upstream]) {
          side.on('error', () => undefined)
          side.on('close', () => (socket.destroy(), upstream.destroy(), sockets.delete(socket)))
        }
      })
      await new Promise((done) => relay.listen(0, '127.0.0.1', done))
      const authorization = `Basic ${Buffer.from(`opencode:${server.password}`).toString('base64')}`
      const relayed = OpenCode.make({
        baseUrl: `http://127.0.0.1:${relay.address().port}`,
        headers: { authorization }
      })
      const session = await server.client.session.create({
        location: { directory: at.directory },
        title: 'probe'
      })
      const deltas = (stream) =>
        stream.events
          .filter((event) => event.type === 'session.text.delta')
          .map((event) => event.data.delta)
          .join('')
      const first = listen(relayed)
      await until(() => first.events.length)
      await server.client.session.prompt({ sessionID: session.id, text: 'go', delivery: 'queue' })
      await until(() => deltas(first).length > 20)
      refuse = true
      for (const socket of sockets) socket.destroy()
      await until(() => first.ended)
      await sleep(gap)
      refuse = false
      const second = listen(relayed)
      await until(() => second.events.length)
      const messages = items(await server.client.message.list({ sessionID: session.id }))
      const snapshot = (messages.find((message) => message.type === 'assistant')?.content ?? [])
        .filter((part) => part.type === 'text')
        .map((part) => part.text)
        .join('')
      const active = Boolean(items(await server.client.session.active())[session.id])
      await until(async () => !items(await server.client.session.active())[session.id])
      await sleep(200)
      const text = pieces.join('')
      const ended = second.events.find((event) => event.type === 'session.text.ended')
      print(
        `reconnect | ${label}`,
        `끊긴 것을 앎 ${first.ended}`,
        `다시 읽었을 때 ${active ? '답변 중' : '끝남'}`,
        `받은 본문 ${deltas(first).length}자 → 읽어 온 본문 ${snapshot.length}자(앞부분 ${snapshot.startsWith(deltas(first)) ? '같음' : '다름'}) → 전체 ${text.length}자`,
        `끝 이벤트의 본문 ${ended ? (ended.data.text === text ? '전체와 같음' : '다름') : '오지 않음'}`
      )
      second.stop()
      relay.close()
      await server.close()
      model.close()
    }
  },

  // 서버가 떠 있는 동안 npm으로 CLI를 업데이트할 수 있는가
  async update() {
    for (const [label, retained] of [
      ['그대로 실행', false],
      ['하드 링크를 하나 더 둠', true]
    ]) {
      const prefix = mkdtempSync(join(TEMP, 'opencode-npm-'))
      homes.push(prefix)
      const first = await npm(prefix, '@opencode/cli@2.4.6')
      const bin = installedCli(prefix)
      if (!bin) {
        print(`update | ${label}`, `설치 실패 ${first}`)
        continue
      }
      const at = world()
      const model = await mockModel(() => ({ text: 'ok' }))
      const server = await serve(at, config(model.url), { bin })
      const link = join(at.home, 'opencode-retained.exe')
      if (retained) linkSync(bin, link)
      const second = await npm(prefix, '@opencode/cli@2.6.7')
      const alive = await server.client.server.info().then(
        (info) => `살아 있음(${info.version ?? JSON.stringify(info).slice(0, 60)})`,
        () => '응답 없음'
      )
      const next = installedCli(prefix)
      const version = next ? await versionOf(next) : '없음'
      print(`update | ${label}`, `npm ${second}`, `떠 있던 서버 ${alive}`, `설치된 버전 ${version}`)
      await server.close()
      if (retained)
        print(`update | ${label}`, `서버가 끝난 뒤 링크 지우기 ${remove(link) ? '됨' : '안 됨'}`)
      model.close()
    }
  },

  // bun으로 설치한 CLI — PATH에 놓이는 실행 파일로 띄우기, 서버가 떠 있는 동안의 업데이트
  async bun() {
    const tools = mkdtempSync(join(TEMP, 'opencode-npm-'))
    homes.push(tools)
    for (const [version, retained] of [
      ['1.5.0', false],
      ['1.4.5', false],
      ['1.4.5', true]
    ]) {
      const label = `bun ${version}${retained ? ' · 하드 링크를 하나 더 둠' : ''}`
      const prefix = join(tools, `bun-${version}`)
      const installed = await npm(prefix, `bun@${version}`)
      const bun = join(prefix, ...(windows ? [] : ['lib']), 'node_modules/bun/bin/bun.exe')
      const at = world()
      const root = join(at.home, '.bun')
      const add = async (spec) => {
        const started = performance.now()
        const child = spawn(bun, ['install', '-g', '--trust', spec], {
          env: { ...at.env, BUN_INSTALL: root },
          stdio: ['ignore', 'ignore', 'pipe'],
          windowsHide: true
        })
        let output = ''
        child.stderr.on('data', (chunk) => (output += chunk))
        const code = await Promise.race([
          new Promise((done) => child.once('exit', done)),
          sleep(60_000).then(() => 'timeout')
        ])
        if (code === 'timeout') child.kill('SIGKILL')
        const seconds = ((performance.now() - started) / 1000).toFixed(1)
        if (code === 0) return `성공 ${seconds}초`
        return `실패(${code === 'timeout' ? '60초 넘김' : output.trim().split('\n').at(-1).slice(0, 120)}) ${seconds}초`
      }
      const first = await add('@opencode/cli@2.4.6')
      const bin = join(root, 'install/global/node_modules/@opencode/cli/bin/opencode.exe')
      const shim = join(root, 'bin', windows ? 'opencode.exe' : 'opencode')
      if (!existsSync(bin) || !existsSync(shim)) {
        print(label, `bun 설치 ${installed}`, `CLI 설치 ${first}`, '실행 파일 없음')
        continue
      }
      const model = await mockModel(() => ({ text: 'ok' }))
      const server = await serve(at, config(model.url), { bin: shim })
      const info = await server.client.server.info()
      const pids = new Set(tree(await processes(), server.pid).map((item) => item.pid))
      const link = join(at.home, 'opencode-retained.exe')
      if (retained) linkSync(bin, link)
      const second = await add('@opencode/cli@2.6.7')
      const alive = await server.client.server.info().then(
        (value) => `살아 있음(${value.version})`,
        () => '응답 없음'
      )
      const started = performance.now()
      server.child.stdin.end()
      const gone = await until(
        async () => !(await processes()).some((item) => pids.has(item.pid)),
        10_000,
        100
      )
      print(
        label,
        `PATH의 실행 파일 ${statSync(shim).size} B`,
        `띄운 pid와 서버 pid ${info.pid === server.pid ? '같음' : '다름'}`,
        `서버가 떠 있는 동안 업데이트 ${second}`,
        `떠 있던 서버 ${alive}`,
        `설치된 버전 ${existsSync(bin) ? await versionOf(bin) : '없음'}`,
        `stdin을 닫은 뒤 ${gone ? `${Math.round(performance.now() - started)} ms 안에 0개` : '10초 뒤에도 남음'}`
      )
      await server.close()
      model.close()
    }
  },

  // npm 설치가 만드는 파일 · 1.x가 있을 때의 충돌 · 설치 스크립트를 막았을 때
  async install() {
    for (const [label, steps] of [
      ['2.6.7만', [['@opencode/cli@2.6.7']]],
      ['설치 스크립트를 막음', [['@opencode/cli@2.6.7', '--ignore-scripts']]],
      ['1.18.27 위에 2.6.7', [['opencode-ai@1.18.27'], ['@opencode/cli@2.6.7']]],
      [
        '1.18.27을 지우고 2.6.7',
        [['opencode-ai@1.18.27'], ['uninstall', 'opencode-ai'], ['@opencode/cli@2.6.7']]
      ]
    ]) {
      const prefix = mkdtempSync(join(TEMP, 'opencode-npm-'))
      homes.push(prefix)
      const results = []
      for (const step of steps) results.push(await npm(prefix, ...step))
      const bin = installedCli(prefix)
      const shims = readdirSync(windows ? prefix : join(prefix, 'bin')).filter((name) =>
        name.startsWith('opencode')
      )
      const started = bin ? await versionOf(bin) : '실행 파일 없음'
      print(
        `install | ${label}`,
        `npm ${results.join(' → ')}`,
        `명령 파일 ${shims.join(' ')}`,
        `opencode.exe ${bin ? `${statSync(bin).size} B` : '없음'}`,
        `--version ${started}`
      )
    }
  }
}

// Windows는 실행 파일이 아닌 .exe를 띄우면 콜백이 아니라 예외로 실패한다
async function versionOf(bin) {
  try {
    const { stdout } = await run(bin, ['--version'], { windowsHide: true, timeout: 20_000 })
    return stdout.trim().slice(0, 60)
  } catch (error) {
    return `실행 실패 ${String(error.code)}`
  }
}
function remove(file) {
  try {
    rmSync(file)
    return true
  } catch {
    return false
  }
}
function installedCli(prefix) {
  const file = join(
    prefix,
    ...(windows ? [] : ['lib']),
    'node_modules/@opencode/cli/bin/opencode.exe'
  )
  return existsSync(file) ? file : undefined
}
// npm 결과를 '성공 12.3초' 또는 '실패(EEXIST) …'로 줄인다
async function npm(prefix, first, ...rest) {
  const args = [...(first === 'uninstall' ? ['uninstall'] : ['install', first]), '-g', ...rest]
  const cli = process.env.PATH.split(delimiter)
    .flatMap((dir) => [
      join(dir, 'node_modules/npm/bin/npm-cli.js'),
      join(dir, '../lib/node_modules/npm/bin/npm-cli.js')
    ])
    .find((file) => existsSync(file))
  const started = performance.now()
  const child = spawn(
    process.execPath,
    [cli, ...args, '--prefix', prefix, '--no-audit', '--no-fund', '--loglevel=error'],
    { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }
  )
  let output = ''
  child.stderr.on('data', (chunk) => (output += chunk))
  const code = await Promise.race([
    new Promise((done) => child.once('exit', done)),
    sleep(120_000).then(() => 'timeout')
  ])
  if (code === 'timeout') child.kill('SIGKILL')
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  if (code === 0) return `성공 ${seconds}초`
  const reason = output.match(/npm error code (\S+)/)?.[1] ?? output.trim().slice(0, 160)
  return `실패(${code === 'timeout' ? '120초 넘김' : reason}) ${seconds}초`
}

const chosen = picked.length
  ? picked
  : Object.keys(cases).filter((name) => !['update', 'install', 'bun'].includes(name))
for (const name of chosen)
  await cases[name]().catch((error) => print(name, `오류 ${String(error?.stack ?? error)}`))
await sleep(500) // Windows는 서버가 끝난 직후 폴더가 잠겨 있을 수 있다
for (const home of homes)
  try {
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  } catch (error) {
    print('정리', `지우지 못한 폴더 ${error.code}`)
  }
process.exit(0)

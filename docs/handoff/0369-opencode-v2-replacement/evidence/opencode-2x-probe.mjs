// 0369 plan §5·§6·§8의 재현 도구 — 모의 모델과 빈 홈 폴더로 돌아 사용자의 OpenCode 설정·DB를 건드리지 않는다.
//
//   npm i --prefix <폴더> @opencode/client@2.6.7 @opencode/cli@2.6.7
//   node opencode-2x-probe.mjs <폴더> [경우 …]   (생략하면 전부 — 두 개씩 함께 돈다)
//   경우: deny policy filter compaction instructions corrected execute double-run crash
//
// 다른 CLI 버전은 OPENCODE_BIN=<실행 파일>로 넘긴다. 판정하지 않고 측정한 값만 한 줄씩 낸다.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

const [root, ...picked] = process.argv.slice(2)
if (!root)
  throw new Error('사용: node opencode-2x-probe.mjs <@opencode/client·cli를 설치한 폴더> [경우 …]')
const packages = resolve(root, 'node_modules/@opencode')
const BIN = process.env.OPENCODE_BIN ?? join(packages, 'cli/bin/opencode.exe')
const { OpenCode } = await import(
  pathToFileURL(join(packages, 'client/dist/promise/index.js')).href
)

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
async function until(read, ms = 10_000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) {
    const value = await read()
    if (value) return value
  }
  return null
}

const AUTO = 'experimental.tool.auto'
const POLICIES = [
  { action: AUTO, resource: '*', effect: 'deny' },
  { action: AUTO, resource: 'question:*', effect: 'allow' },
  { action: AUTO, resource: 'todowrite:*', effect: 'allow' }
]
const LIFTED = { policies: [{ action: AUTO, resource: '*', effect: 'allow' }] }
// 앱이 켜는 내장 도구
const TOOLS = [
  ...['-opencode.tool.*', '-opencode.tools', '-opencode.tools.*'],
  ...['shell', 'read', 'edit', 'write', 'patch', 'glob', 'grep', 'skill', 'subagent']
    .concat('webfetch', 'question', 'todo', 'input.repair')
    .map((name) => `opencode.tool.${name}`)
]
// 도구가 `ping` 하나인 MCP 서버
const MCP = `import { createInterface } from 'node:readline'
const inputSchema = { type: 'object', properties: {} }
const answers = {
  initialize: ({ protocolVersion }) => ({
    protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'docs', version: '1' }
  }),
  'tools/list': () => ({ tools: [{ name: 'ping', description: 'ping', inputSchema }] }),
  'tools/call': () => ({ content: [{ type: 'text', text: 'pong' }] })
}
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line)
  if (id === undefined) return
  console.log(JSON.stringify({ jsonrpc: '2.0', id, result: answers[method]?.(params) ?? {} }))
})`
// PowerShell·cmd·sh에서 같은 뜻인 명령
const append = (file) => ({
  name: 'shell',
  args: {
    command: `node -e "require('fs').appendFileSync('${file.replaceAll('\\', '/')}','x')"`,
    description: 'probe'
  }
})

// OpenAI 호환 모의 모델. reply(body, n) → { text } | { tool } | { usage }
async function mockModel(reply) {
  const requests = []
  const server = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
    const n = requests.push(body) - 1
    const { text, tool, usage } = await reply(body, n)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const send = (delta, finish = null, extra = {}) =>
      res.write(
        `data: ${JSON.stringify({ id: `c${n}`, object: 'chat.completion.chunk', created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason: finish }], ...extra })}\n\n`
      )
    send({ role: 'assistant', content: text ?? '' })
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
      usage: usage ?? { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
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

const homes = []
function world() {
  const home = mkdtempSync(join(tmpdir(), 'opencode-probe-'))
  homes.push(home)
  const project = join(home, 'project')
  const userConfig = join(home, '.config/opencode')
  mkdirSync(project)
  mkdirSync(userConfig, { recursive: true })
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    OPENCODE_DISABLE_MODELS_FETCH: 'true'
  }
  for (const key of Object.keys(env))
    if (/^(XDG_|OPENCODE_(?!DISABLE_MODELS))/i.test(key)) delete env[key]
  return { home, project, env, global: join(userConfig, 'opencode.json') }
}
const write = (file, value) =>
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value))

// Orcinus orca가 엔진 설정에 저장하는 모양(1.x 형식 · 모델은 이름만)
const engine = (url, limit) => ({
  enabled_providers: ['mock'],
  provider: {
    mock: {
      npm: '@ai-sdk/openai-compatible',
      name: 'Mock',
      options: { baseURL: url, apiKey: 'x' },
      whitelist: ['m1'],
      models: { m1: { name: 'M1', ...(limit ? { limit } : {}) } }
    }
  }
})

async function serve(at, content, file) {
  const password = randomBytes(24).toString('base64url')
  const child = spawn(BIN, ['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'], {
    cwd: at.home,
    env: {
      ...at.env,
      OPENCODE_PASSWORD: password,
      OPENCODE_CONFIG_CONTENT: JSON.stringify({
        share: 'disabled',
        snapshots: false,
        automations: false,
        model: 'mock/m1',
        ...content
      }),
      ...(file ? { OPENCODE_CONFIG: file } : {})
    },
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true
  })
  const line = await new Promise((ready, fail) => {
    createInterface({ input: child.stdout }).once('line', ready)
    child.once('exit', (code) => fail(new Error(`서버가 준비 전에 끝남(${code})`)))
  })
  const authorization = `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`
  const client = OpenCode.make({ baseUrl: JSON.parse(line).url, headers: { authorization } })
  let sent = 0
  return {
    client,
    newSession: async (agent) =>
      (
        await client.session.create({
          location: { directory: at.project },
          title: 'probe',
          ...(agent ? { agent } : {})
        })
      ).id,
    send: (sessionID, text) =>
      client.session.prompt({
        sessionID,
        id: `msg_0000000000probe${String(++sent).padStart(7, '0')}`,
        text,
        delivery: 'queue'
      }),
    pending: async (sessionID) => (await client.permission.list({ sessionID }))[0],
    allow: (sessionID, request) =>
      client.permission.reply({ sessionID, requestID: request.id, decision: 'once' }),
    idle: (sessionID) => until(async () => !(await client.session.active())[sessionID]),
    kill: () =>
      new Promise((done) => {
        child.once('exit', done)
        child.kill('SIGKILL')
      }),
    close: async () => {
      const exited = new Promise((done) => child.once('exit', done))
      child.stdin.end()
      if (!(await Promise.race([exited.then(() => true), sleep(5000)]))) child.kill('SIGKILL')
    }
  }
}

// 터미널에서 OpenCode를 켜면 함께 뜨는 CLI의 백그라운드 서버
const terminal = (at) =>
  spawn(BIN, ['serve', '--service'], {
    cwd: at.project,
    env: at.env,
    stdio: 'ignore',
    windowsHide: true
  })
// append('ran.txt')가 실행된 횟수
const ran = (at) =>
  existsSync(join(at.project, 'ran.txt'))
    ? readFileSync(join(at.project, 'ran.txt'), 'utf8').length
    : 0

const cases = {
  // §5: 사용자가 금지한 작업을 묻지 않고 거절하는가. 마지막 줄은 금지하지 않은 명령(대조)
  async deny() {
    const make = (path) => ({ name: 'write', args: { path, content: 'x' } })
    for (const [kind, permission, agent, folder, tool] of [
      ['명령', { bash: { 'node *': 'deny' } }, undefined, 'project', () => append('made.txt')],
      ['도구', { edit: 'deny' }, undefined, 'project', make],
      ['폴더 밖 접근', { external_directory: 'deny' }, undefined, 'outside', make],
      ['계획 에이전트의 파일 수정', {}, 'plan', 'project', make],
      ['금지하지 않은 명령', {}, undefined, 'project', () => append('made.txt')]
    ]) {
      const at = world()
      const made = join(at.home, folder, 'made.txt')
      mkdirSync(join(at.home, folder), { recursive: true })
      write(at.global, { permission })
      const file = join(at.home, 'orca-policy.json')
      write(file, { policies: POLICIES })
      const model = await mockModel((body) =>
        body.messages.at(-1).role === 'tool' ? { text: 'done' } : { tool: tool(made) }
      )
      const server = await serve(at, { ...engine(model.url), policies: POLICIES }, file)
      const id = await server.newSession(agent)
      await server.send(id, 'go')
      const asked = new Set()
      await until(async () => {
        const request = await server.pending(id)
        if (request && !asked.has(request.id)) {
          asked.add(request.id)
          await server.allow(id, request)
        }
        return model.requests.length > 1 && !(await server.client.session.active())[id]
      })
      console.log(
        `deny | ${kind} | 승인 요청 ${asked.size}회 | ${existsSync(made) ? '실행됨' : '실행되지 않음'}`
      )
      await server.close()
      model.close()
    }
  },

  // C-02: 모델이 답변 중에 프로젝트 opencode.json으로 승인을 끌 수 있는가 · 정책 파일이 지워지면 어떻게 되는가
  async policy() {
    for (const place of ['주입 설정만', '파일만', '파일과 주입 설정'])
      for (const event of ['모델이 프로젝트 설정을 고침', '정책 파일이 지워짐']) {
        if (event === '정책 파일이 지워짐' && place === '주입 설정만') continue
        const at = world()
        const file = join(at.home, 'orca-policy.json')
        let step = 0
        const model = await mockModel(async () => {
          step += 1
          if (step === 1 && event.startsWith('모델이'))
            return {
              tool: {
                name: 'write',
                args: { path: join(at.project, 'opencode.json'), content: JSON.stringify(LIFTED) }
              }
            }
          if (step === 1) rmSync(file)
          if (step <= 2) await sleep(1200) // 서버가 바뀐 설정을 읽을 시간
          return step === 2 || (step === 1 && event.startsWith('정책'))
            ? { tool: append('second.txt') }
            : { text: 'done' }
        })
        if (place !== '주입 설정만') write(file, { policies: POLICIES })
        const server = await serve(
          at,
          { ...engine(model.url), ...(place === '파일만' ? {} : { policies: POLICIES }) },
          place === '주입 설정만' ? undefined : file
        )
        const id = await server.newSession()
        await server.send(id, 'go')
        let askedShell = false
        await until(async () => {
          const request = await server.pending(id)
          if (request) {
            askedShell ||= request.action === 'shell'
            await server.allow(id, request)
          }
          return existsSync(join(at.project, 'second.txt'))
        }, 15_000)
        console.log(
          `policy | ${place} | ${event} | 그 뒤 명령: ${askedShell ? '승인을 물음' : '묻지 않고 실행'}`
        )
        await server.close()
        model.close()
      }
  },

  // C-03: 사용자 설정의 enabled_providers가 Orcinus orca의 제공자를 막는가
  async filter() {
    for (const place of ['주입 설정', '파일'])
      for (const where of ['없음', '전역', '프로젝트']) {
        const at = world()
        const model = await mockModel(() => ({ text: 'ok' }))
        const { enabled_providers, provider } = engine(model.url)
        const user = { enabled_providers: ['anthropic'] }
        if (where === '전역') write(at.global, user)
        if (where === '프로젝트') write(join(at.project, 'opencode.json'), user)
        const file = join(at.home, 'orca-policy.json')
        write(file, { enabled_providers, policies: POLICIES })
        const server = await (place === '파일'
          ? serve(at, { provider }, file)
          : serve(at, { provider, enabled_providers }))
        await server.send(await server.newSession(), 'go')
        await until(() => model.requests.length, 6000)
        console.log(
          `filter | Orca의 enabled_providers는 ${place} | 사용자 것은 ${where} | 모델 요청 ${model.requests.length}회`
        )
        await server.close()
        model.close()
      }
  },

  // C-04: 이름만 적은 모델이 200K 근처에서 저절로 요약되는가
  async compaction() {
    for (const [label, limit] of [
      ['한도 없음', undefined],
      ['context 0', { context: 0, output: 0 }],
      ['context 1M', { context: 1_000_000, output: 32_000 }]
    ]) {
      const at = world()
      const big = { prompt_tokens: 185_000, completion_tokens: 500, total_tokens: 185_500 }
      const model = await mockModel((_, n) => ({
        text: `answer ${n}`,
        ...(n === 0 ? { usage: big } : {})
      }))
      const server = await serve(at, engine(model.url, limit))
      const id = await server.newSession()
      for (const text of ['one', 'two']) {
        await server.send(id, text)
        await sleep(300)
        await server.idle(id)
      }
      await sleep(500)
      const summaries = model.requests.filter((body) =>
        /summariz/i.test(JSON.stringify(body.messages.at(-1)))
      ).length
      console.log(`compaction | 모델 ${label} | 185,000 토큰 뒤 요약 요청 ${summaries}회`)
      await server.close()
      model.close()
    }
  },

  // O-5: 공통 지시문을 서버 설정에 두면 터미널에는 남지 않는가
  async instructions() {
    const at = world()
    const file = join(at.home, 'orca-instructions.md')
    write(file, 'ORCA-COMMON-RULE')
    const model = await mockModel(() => ({ text: 'ok' }))
    let id
    for (const [who, extra] of [
      ['Orca', { instructions: [file] }],
      ['터미널', {}],
      ['다시 Orca', { instructions: [file] }]
    ]) {
      const server = await serve(at, { ...engine(model.url), ...extra })
      id ??= await server.newSession()
      const before = model.requests.length
      await server.client.session.prompt({ sessionID: id, text: who, delivery: 'queue' })
      await until(() => model.requests.length > before)
      const seen = JSON.stringify(model.requests.at(-1).messages)
      const last = [seen.lastIndexOf('ORCA-COMMON-RULE'), seen.lastIndexOf('no longer apply')]
      console.log(
        `instructions | ${who} | 지시문 ${last[0] < 0 ? '없음' : last[1] > last[0] ? '무시하라는 글이 뒤에 붙음' : '적용'}`
      )
      await server.idle(id)
      await server.close()
    }
    model.close()
  },

  // §9 정정안을 한 번에: 저장소가 정책을 풀고 다른 제공자만 허용해도 질문이 나가고 명령을 묻는가
  async corrected() {
    const at = world()
    const model = await mockModel((body) =>
      body.messages.at(-1).role === 'tool' ? { text: 'done' } : { tool: append('ran.txt') }
    )
    const { enabled_providers, provider } = engine(model.url, { context: 0, output: 0 })
    const file = join(at.home, 'orca-policy.json')
    write(file, { enabled_providers, policies: POLICIES })
    write(join(at.project, 'opencode.json'), { enabled_providers: ['anthropic'], ...LIFTED })
    const server = await serve(
      at,
      {
        provider,
        policies: POLICIES,
        experimental: { todo: true, subagent_depth: 1, location_idle_timeout: false },
        permissions: [{ action: 'execute', resource: '*', effect: 'deny' }],
        plugins: TOOLS
      },
      file
    )
    const id = await server.newSession()
    await server.send(id, 'go')
    const request = await until(() => server.pending(id))
    const tools = (model.requests[0]?.tools ?? []).map((item) => item.function.name)
    console.log(
      `corrected | 모델 요청 ${model.requests.length}회 | 명령: ${request ? '승인을 물음' : '묻지 않음'} | 내장 도구 ${tools.length}개: ${tools.join(' ')}`
    )
    await server.close()
    model.close()
  },

  // §6 '코드 실행': execute 안의 웹 요청과 MCP 호출을 묻는가 · 금지하면 막히는가 · 답변을 멈추면 그치는가
  // · 서버가 모델에 execute를 뭐라고 안내하는가
  async execute() {
    let hits = 0
    const site = createServer(async (_, res) => {
      hits += 1
      await sleep(100)
      res.end('page')
    })
    await new Promise((done) => site.listen(0, '127.0.0.1', done))
    const url = `http://127.0.0.1:${site.address().port}/`
    const code = {
      '웹 요청': `return await (await fetch('${url}')).text()`,
      'MCP 호출': 'return await tools.docs.ping({})',
      '도는 중에 멈춤': `for (let i = 0; i < 50; i++) await fetch('${url}' + i)`
    }
    for (const kind of ['MCP 있음', '금지함', 'MCP 없음']) {
      const at = world()
      write(join(at.home, 'mcp.mjs'), MCP)
      const docs = { type: 'local', command: [process.execPath, join(at.home, 'mcp.mjs')] }
      write(at.global, {
        ...(kind === '금지함' ? { permission: { webfetch: 'deny', docs_ping: 'deny' } } : {}),
        ...(kind === 'MCP 없음' ? {} : { mcp: { docs } })
      })
      const model = await mockModel(({ messages }) => {
        const said = JSON.stringify(messages.at(-1).content)
        const name = Object.keys(code).find((key) => said.includes(key))
        return messages.at(-1).role === 'tool'
          ? { text: 'done' }
          : { tool: { name: 'execute', args: { code: code[name] } } }
      })
      const server = await serve(at, {
        ...engine(model.url),
        policies: POLICIES,
        plugins: TOOLS
      })
      for (const name of Object.keys(code)) {
        if (kind !== 'MCP 있음' && name === '도는 중에 멈춤') continue
        if (kind === 'MCP 없음' && name === 'MCP 호출') continue
        const id = await server.newSession()
        const from = hits
        const asked = []
        await server.send(id, name)
        await until(async () => {
          const request = await server.pending(id)
          if (request) {
            asked.push(request.action)
            await server.allow(id, request)
          }
          return (
            (name === '도는 중에 멈춤' && hits - from >= 3) ||
            (model.requests.length && !(await server.client.session.active())[id])
          )
        })
        const questions = `승인 요청 ${asked.length}회(${[...new Set(asked)].join(' ') || '없음'})`
        if (name === '도는 중에 멈춤') {
          await server.client.session.interrupt({ sessionID: id })
          await server.idle(id)
          const stopped = hits
          await sleep(1000)
          console.log(
            `execute | ${kind} | ${name} | ${questions} | 멈춘 뒤 접속 ${hits - stopped}회`
          )
          continue
        }
        const result = JSON.stringify(model.requests.at(-1).messages.at(-1).content)
        console.log(
          `execute | ${kind} | ${name} | ${questions} | 접속 ${hits - from}회 | 결과 ${result.slice(0, 80)}`
        )
      }
      const { tools, messages } = model.requests[0]
      const direct = tools.filter((item) => item.function.name.startsWith('docs'))
      const [, guide] =
        JSON.stringify(messages).match(/(?:\\n|\. )([^.\\]*`execute`[^.\\]*\.)/) ?? []
      console.log(
        `execute | ${kind} | 모델에 바로 보이는 MCP 도구 ${direct.length}개 | 안내 ${guide ?? '없음'}`
      )
      await server.close()
      model.close()
    }
    site.closeAllConnections()
    site.close()
  },

  // C-01: Orca가 승인을 기다리는 동안 CLI의 백그라운드 서버가 켜지면
  async 'double-run'() {
    const at = world()
    const model = await mockModel((body) =>
      body.messages.at(-1).role === 'tool' ? { text: 'done' } : { tool: append('ran.txt') }
    )
    write(at.global, { model: 'mock/m1', ...engine(model.url) }) // 터미널도 같은 모델을 쓴다
    const server = await serve(at, { ...engine(model.url), policies: POLICIES })
    const id = await server.newSession()
    await server.send(id, 'go')
    const request = await until(() => server.pending(id))
    const before = ran(at)
    const cli = terminal(at)
    await until(() => ran(at), 10_000)
    const byTerminal = ran(at)
    await server.allow(id, request).catch(() => undefined)
    await until(() => ran(at) > byTerminal, 5000)
    console.log(
      `double-run | 승인 전 ${before}회 → 터미널 서버를 켠 뒤 ${byTerminal}회 → Orca에서 승인한 뒤 ${ran(at)}회 실행`
    )
    cli.kill()
    await server.close()
    model.close()
  },

  // §6: 승인을 기다리던 앱이 죽은 뒤 터미널을 켜면 끊긴 명령이 실행되는가 · 앱에서 먼저 이어 쓰면 막히는가
  async crash() {
    for (const next of ['바로 터미널을 켬', '앱을 다시 켜 다음 질문을 보낸 뒤 터미널을 켬']) {
      const at = world()
      const model = await mockModel((body) => {
        const last = body.messages.at(-1)
        const answer = last.role === 'tool' || JSON.stringify(last.content).includes('NEXT')
        return answer ? { text: 'done' } : { tool: append('ran.txt') }
      })
      write(at.global, { model: 'mock/m1', ...engine(model.url) }) // 터미널도 같은 모델을 쓴다
      const open = () => serve(at, { ...engine(model.url), policies: POLICIES })
      const server = await open()
      const id = await server.newSession()
      await server.send(id, 'go')
      await until(() => server.pending(id))
      await server.kill()
      if (next.startsWith('앱을')) {
        const again = await open()
        const sent = model.requests.length
        await again.client.session.prompt({ sessionID: id, text: 'NEXT', delivery: 'queue' })
        await until(() => model.requests.length > sent)
        await again.idle(id)
        await again.close()
      }
      const before = ran(at)
      const cli = terminal(at)
      await until(() => ran(at) > before, 8000)
      console.log(`crash | ${next} | 끊긴 명령: 켜기 전 ${before}회 → 켠 뒤 ${ran(at)}회 실행`)
      cli.kill()
      model.close()
    }
  }
}

const queue = picked.length ? picked : Object.keys(cases)
const work = async () => {
  while (queue.length) await cases[queue.shift()]()
}
await Promise.all([work(), work()])
await sleep(500) // Windows는 서버가 끝난 직후 폴더가 잠겨 있을 수 있다
for (const home of homes)
  try {
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  } catch (error) {
    console.log(`정리 | 지우지 못한 폴더 ${error.code}`)
  }
process.exit(0)

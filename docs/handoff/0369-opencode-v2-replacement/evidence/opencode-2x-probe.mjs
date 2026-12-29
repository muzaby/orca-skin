// 0369 plan §8 정정의 재현 도구 — 모의 모델과 빈 홈 폴더로 돌아 사용자의 OpenCode 설정·DB를 건드리지 않는다.
//
//   npm i --prefix <폴더> @opencode/client@2.6.7 @opencode/cli@2.6.7
//   node opencode-2x-probe.mjs <폴더> [policy|filter|compaction|instructions|corrected|double-run …]   (생략하면 전부)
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
// PowerShell·cmd·sh에서 같은 뜻인 명령
const append = (file) => ({
  name: 'shell',
  args: { command: `node -e "require('fs').appendFileSync('${file}','x')"`, description: 'probe' }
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
    newSession: async () =>
      (await client.session.create({ location: { directory: at.project }, title: 'probe' })).id,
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
    close: async () => {
      const exited = new Promise((done) => child.once('exit', done))
      child.stdin.end()
      if (!(await Promise.race([exited.then(() => true), sleep(5000)]))) child.kill('SIGKILL')
    }
  }
}

const cases = {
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
    const tool = (name) => `opencode.tool.${name}`
    const server = await serve(
      at,
      {
        provider,
        policies: POLICIES,
        experimental: { todo: true, subagent_depth: 1, location_idle_timeout: false },
        permissions: [{ action: 'execute', resource: '*', effect: 'deny' }],
        plugins: [
          ...['-opencode.tool.*', '-opencode.tools', '-opencode.tools.*'],
          ...['shell', 'read', 'edit', 'write', 'patch', 'glob', 'grep', 'skill'].map(tool),
          ...['subagent', 'webfetch', 'question', 'todo', 'input.repair'].map(tool)
        ]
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
    const ran = () =>
      existsSync(join(at.project, 'ran.txt'))
        ? readFileSync(join(at.project, 'ran.txt'), 'utf8').length
        : 0
    const before = ran()
    const terminal = spawn(BIN, ['serve', '--service'], {
      cwd: at.project,
      env: at.env,
      stdio: 'ignore',
      windowsHide: true
    })
    await until(ran, 10_000)
    const byTerminal = ran()
    await server.allow(id, request).catch(() => undefined)
    await until(() => ran() > byTerminal, 5000)
    console.log(
      `double-run | 승인 전 ${before}회 → 터미널 서버를 켠 뒤 ${byTerminal}회 → Orca에서 승인한 뒤 ${ran()}회 실행`
    )
    terminal.kill()
    await server.close()
    model.close()
  }
}

for (const name of picked.length ? picked : Object.keys(cases)) await cases[name]()
await sleep(500) // Windows는 서버가 끝난 직후 폴더가 잠겨 있을 수 있다
for (const home of homes)
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
process.exit(0)

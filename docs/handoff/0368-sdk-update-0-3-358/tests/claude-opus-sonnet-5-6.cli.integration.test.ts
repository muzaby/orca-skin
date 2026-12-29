// 0368 AT-01 (R-01 · D-001 ~ D-003) — Opus 5.6 · Sonnet 5.6 이 Orcinus orca 실행 경로(SessionRuntime → ClaudeAdapter
// → 번들 CLI)에서 CLI 가 아는 모델로 동작하는지 본다: 기본 effort · 컨텍스트 창 · 별칭 opus·sonnet 의 해석.
// 보호 시험이다: 원본은 docs/handoff/0368-sdk-update-0-3-358/tests/ 에 있고 사본은 원본과 같아야 한다.
// 모델 요청은 루프백 흉내 API 로만 보낸다. 표 전체와 CLI 의 대조는 0342 AT-02(claude-model-defaults)가 맡는다.
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
import {
  CLAUDE_ALIAS_VERSION,
  defaultEffortForModel
} from '../../src/renderer/src/shared/harnesses/claude/model-effort'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 120_000, hookTimeout: 30_000 }))

const SDK = '@anthropic-ai/claude-agent-sdk'
const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const PROMPT = 'Opus Sonnet fixture turn 0368.'

interface ModelRequest {
  model: string
  effort?: string
  text: string
}

const requests: ModelRequest[] = []
let root = ''
let env: Record<string, string> = {}
let close: () => Promise<void> = async () => {}

function versionParts(version: string): number[] {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim())
  if (!match) throw new Error(`버전 형식이 아니다: ${version}`)
  return match.slice(1, 4).map(Number)
}

function atLeast(version: string, floor: string): boolean {
  const actual = versionParts(version)
  const minimum = versionParts(floor)
  for (let i = 0; i < 3; i++) if (actual[i] !== minimum[i]) return actual[i] > minimum[i]
  return true
}

// SDK 는 package.json 을 exports 에 두지 않는다 — 해석된 진입점에서 패키지 루트를 거슬러 찾는다.
async function installedSdk(): Promise<{ version: string; claudeCodeVersion: string }> {
  let dir = dirname(createRequire(import.meta.url).resolve(SDK))
  for (;;) {
    const manifest = join(dir, 'package.json')
    if (existsSync(manifest)) {
      const parsed = JSON.parse(await readFile(manifest, 'utf8')) as {
        name?: string
        version: string
        claudeCodeVersion: string
      }
      if (parsed.name === SDK) return parsed
    }
    const parent = dirname(dir)
    if (parent === dir) throw new Error(`${SDK} 패키지 루트를 찾지 못했다`)
    dir = parent
  }
}

async function bodyOf(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(Buffer.from(chunk))
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
}

function reply(response: ServerResponse, model: string, stream: boolean): void {
  const message = {
    id: `msg_${requests.length}`,
    type: 'message',
    role: 'assistant',
    model,
    content: [{ type: 'text', text: 'ok' }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 24, output_tokens: 1 }
  }
  if (!stream) {
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(message))
    return
  }
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const emit = (event: string, data: object): boolean =>
    response.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`)
  emit('message_start', { message: { ...message, content: [], stop_reason: null } })
  emit('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  emit('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'ok' } })
  emit('content_block_stop', { index: 0 })
  emit('message_delta', {
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: 1 }
  })
  emit('message_stop', {})
  response.end()
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'oo-0368-models-'))
  const home = join(root, 'home')
  await mkdir(join(home, '.claude'), { recursive: true })
  await mkdir(join(root, 'project'), { recursive: true })
  const server = createServer(async (request, response) => {
    const body = await bodyOf(request).catch(() => ({}) as Record<string, unknown>)
    if (!request.url?.split('?')[0].endsWith('/v1/messages')) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ input_tokens: 24 }))
      return
    }
    const output = body.output_config as { effort?: string } | undefined
    requests.push({
      model: String(body.model),
      effort: output?.effort,
      text: JSON.stringify(body.messages ?? [])
    })
    reply(response, String(body.model), body.stream === true)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('fixture endpoint unavailable')
  close = async () => {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
  env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' &&
        /^(path|systemroot|windir|comspec|pathext|tmp|temp)$/i.test(entry[0])
    )
  )
  Object.assign(env, {
    HOME: home,
    USERPROFILE: home,
    CLAUDE_CONFIG_DIR: join(home, '.claude'),
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${address.port}`,
    ANTHROPIC_API_KEY: 'local-fixture',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1'
  })
})

afterAll(async () => {
  await close()
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

interface TurnEvent {
  acp?: {
    sessionUpdate?: string
    state?: string
    stopReason?: string
    size?: number
    _meta?: Record<string, unknown> | null
  }
  oo?: { error?: unknown }
}

// 새 대화의 첫 턴 하나 — effort 를 넘기지 않아 CLI 의 기본값이 요청에 실린다. 창은 사용량 갱신(도넛 분모)의 값이다.
async function firstTurn(
  model: string
): Promise<{ window: number | undefined; request: ModelRequest }> {
  const start = requests.length
  const runtime = new SessionRuntime(new ClaudeAdapter())
  const stop = setTimeout(() => runtime.close(), scaleMs(45_000))
  let window: number | undefined
  let finished = false
  try {
    for await (const item of runtime.send({
      sessionId: null,
      text: PROMPT,
      cwd: join(root, 'project'),
      model,
      env,
      extensions: { skills: [] }
    })) {
      const event = item as unknown as TurnEvent
      if (event.oo?.error || event.acp?._meta?.['com.orcinus-orca/error'])
        throw new Error(JSON.stringify(event))
      if (event.acp?.sessionUpdate === 'usage_update') window = event.acp.size
      if (event.acp?.state === 'idle' && event.acp.stopReason !== undefined) finished = true
    }
  } finally {
    clearTimeout(stop)
    runtime.close()
  }
  expect(finished, `${model} 턴이 끝난다`).toBe(true)
  const main = requests.slice(start).filter((request) => request.text.includes(PROMPT))
  expect(main, `${model} 본 요청 수`).toHaveLength(1)
  return { window, request: main[0] }
}

it('0368 AC1 — 고정한 SDK 는 0.3.358 이상, 번들 CLI 는 2.1.358 이상이다', async () => {
  const manifest = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>
  }
  const installed = await installedSdk()
  expect(manifest.dependencies[SDK]).toBe(installed.version)
  expect(atLeast(installed.version, '0.3.358'), `SDK ${installed.version}`).toBe(true)
  expect(
    atLeast(installed.claudeCodeVersion, '2.1.358'),
    `CLI ${installed.claudeCodeVersion}`
  ).toBe(true)
})

it.each(['claude-opus-5-6', 'claude-sonnet-5-6'])(
  '0368 AC2 — %s 의 기본 effort 는 medium 이고 컨텍스트 창은 1M 이다',
  async (model) => {
    const { window, request } = await firstTurn(model)
    expect(request.model).toBe(model)
    expect(request.effort).toBe('medium')
    expect(defaultEffortForModel(model)).toBe('medium')
    expect(window).toBe(1_000_000)
  }
)

it.each(['opus', 'sonnet'] as const)(
  '0368 AC3 — 별칭 %s 은 5.6 으로 가고 표도 5.6 을 가리킨다',
  async (alias) => {
    const { request } = await firstTurn(alias)
    expect(request.model).toBe(`claude-${alias}-5-6`)
    expect(CLAUDE_ALIAS_VERSION[alias]).toEqual({ major: 5, minor: 6 })
    expect(request.effort).toBe(defaultEffortForModel(alias))
  }
)

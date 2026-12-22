// 0342 AT-03 (R-03 · D-004) — Orcinus orca 의 Claude 실행 경로(SessionRuntime → ClaudeAdapter → 번들 CLI)가
// 보고하는 컨텍스트 창(도넛 분모)을 본다. CLI 2.1.323 부터 CLI 는 모르는 모델 ID 를 1M 으로 가정하지만
// Orcinus orca 는 사용자가 값을 정하지 않았으면 200K 를 유지한다(사용자 결정 2026-12-09).
// 보호 시험이다: 원본은 docs/handoff/0342-sdk-update-0-3-337/tests/ 에 있고 사본은 원본과 같아야 한다.
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 120_000, hookTimeout: 30_000 }))

const SDK = '@anthropic-ai/claude-agent-sdk'
const PROMPT = 'Context window fixture turn 0342.'
const EXTENSIONS: TurnRequest['extensions'] = {
  skills: []
}

interface ModelRequest {
  model: string
  beta: string[]
  text: string
}

const requests: ModelRequest[] = []
let root = ''
let cwd = ''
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

async function bundledCliVersion(): Promise<string> {
  let dir = dirname(createRequire(import.meta.url).resolve(SDK))
  for (;;) {
    const manifest = join(dir, 'package.json')
    if (existsSync(manifest)) {
      const parsed = JSON.parse(await readFile(manifest, 'utf8')) as {
        name?: string
        claudeCodeVersion: string
      }
      if (parsed.name === SDK) return parsed.claudeCodeVersion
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

function streamReply(response: ServerResponse, model: string): void {
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const emit = (event: string, data: object): boolean =>
    response.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`)
  emit('message_start', {
    message: {
      id: `msg_${requests.length}`,
      type: 'message',
      role: 'assistant',
      model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 24, output_tokens: 0 }
    }
  })
  emit('content_block_start', {
    index: 0,
    content_block: { type: 'text', text: '' }
  })
  emit('content_block_delta', {
    index: 0,
    delta: { type: 'text_delta', text: 'ok' }
  })
  emit('content_block_stop', { index: 0 })
  emit('message_delta', {
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: 1 }
  })
  emit('message_stop', {})
  response.end()
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'oo-0342-window-'))
  const nativeRoot = join(root, 'home', '.claude')
  cwd = join(root, 'project')
  await mkdir(nativeRoot, { recursive: true })
  await mkdir(cwd, { recursive: true })
  const server = createServer(async (request, response) => {
    const body = await bodyOf(request).catch(() => ({}) as Record<string, unknown>)
    if (!request.url?.split('?')[0].endsWith('/v1/messages')) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ input_tokens: 24 }))
      return
    }
    const beta = request.headers['anthropic-beta']
    requests.push({
      model: String(body.model),
      beta: (Array.isArray(beta) ? beta.join(',') : (beta ?? '')).split(',').filter(Boolean),
      text: JSON.stringify(body.messages ?? [])
    })
    if (body.stream === true) {
      streamReply(response, String(body.model))
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(
      JSON.stringify({
        id: `msg_${requests.length}`,
        type: 'message',
        role: 'assistant',
        model: String(body.model),
        content: [{ type: 'text', text: 'ok' }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 24, output_tokens: 1 }
      })
    )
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
    HOME: dirname(nativeRoot),
    USERPROFILE: dirname(nativeRoot),
    CLAUDE_CONFIG_DIR: nativeRoot,
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${address.port}`,
    ANTHROPIC_API_KEY: 'local-test',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1'
  })
})

afterAll(async () => {
  await close()
  await rm(root, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 100
  })
})

// 처리기 이벤트(0364 S-12 — 옛 이벤트가 아니라 세션 이벤트다): 세션 id 는 세션 설정을 실은 이벤트, 실패는 응답을 닫는 idle 의
// `_meta`(어느 세션에도 묶이지 못한 실패는 `oo.error`), 끝은 끝 사유가 있는 idle 이다.
interface TurnEvent {
  type: string
  sessionId: string
  acp?: {
    sessionUpdate?: string
    state?: string
    stopReason?: string
    size?: number
    _meta?: Record<string, unknown> | null
  }
  oo?: { patch?: unknown; error?: unknown }
}
const failed = (event: TurnEvent): boolean =>
  event.acp?._meta?.['com.orcinus-orca/error'] !== undefined || event.oo?.error !== undefined
const ended = (event: TurnEvent): boolean =>
  event.acp?.state === 'idle' && event.acp.stopReason !== undefined

// 새 대화의 첫 턴 하나를 Orcinus orca 실행 경로로 돌리고 사용량 갱신의 컨텍스트 창을 돌려준다.
async function windowOf(
  model: string,
  userEnv: Record<string, string> = {},
  projectDir: string = cwd
): Promise<{ window: number | undefined; sent: ModelRequest[] }> {
  const start = requests.length
  const runtime = new SessionRuntime(new ClaudeAdapter())
  const stop = setTimeout(() => runtime.close(), scaleMs(45_000))
  let window: number | undefined
  let finished = false
  try {
    for await (const item of runtime.send({
      sessionId: null,
      text: PROMPT,
      cwd: projectDir,
      model,
      env: { ...env, ...userEnv },
      extensions: EXTENSIONS
    })) {
      const event = item as unknown as TurnEvent
      if (failed(event)) throw new Error(JSON.stringify(event))
      if (event.acp?.sessionUpdate === 'usage_update') window = event.acp.size
      if (ended(event)) finished = true
    }
  } finally {
    clearTimeout(stop)
    runtime.close()
  }
  expect(finished, `${model} 턴이 끝난다`).toBe(true)
  return {
    window,
    sent: requests.slice(start).filter((request) => request.text.includes(PROMPT))
  }
}

it('0342 AC3 — 사용자가 정하지 않았으면 모르는 모델 ID 의 창은 200K 이고, 정했으면 그 값이다', async () => {
  const cli = await bundledCliVersion()
  expect(atLeast(cli, '2.1.337'), `CLI ${cli}`).toBe(true)
  expect((await windowOf('qwen3.8-27b')).window).toBe(200_000)
  expect(
    (
      await windowOf('qwen3.8-27b', {
        CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000'
      })
    ).window
  ).toBe(500_000)
})

it('0342 AC3 — [1m] 접미사 모델과 인식되는 1M Claude 모델은 1M 그대로다', async () => {
  const suffixed = await windowOf('qwen3.8-27b[1m]')
  expect(suffixed.window).toBe(1_000_000)
  expect(suffixed.sent.map((request) => request.model)).toEqual(['qwen3.8-27b'])
  expect(suffixed.sent[0].beta).toContain('context-1m-2025-08-07')
  expect((await windowOf('claude-opus-5-5')).window).toBe(1_000_000)
})

it('0342 AC3 — 프로젝트 설정 파일(.claude/settings.json)의 env 값이 Orcinus orca 기본값보다 우선한다', async () => {
  const project = join(root, 'project-settings')
  await mkdir(join(project, '.claude'), { recursive: true })
  await writeFile(
    join(project, '.claude', 'settings.json'),
    JSON.stringify({ env: { CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000' } })
  )
  expect((await windowOf('qwen3.8-27b', {}, project)).window).toBe(500_000)
})

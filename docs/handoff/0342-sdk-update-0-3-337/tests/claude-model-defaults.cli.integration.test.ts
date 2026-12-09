// 0342 AT-02 (R-02 · D-002 · D-003) — effort 칩 기본값 표와 별칭 버전이 번들 CLI 의 내장값과 같은지 본다.
// 보호 시험이다: 원본은 docs/handoff/0342-sdk-update-0-3-337/tests/ 에 있고 사본은 원본과 같아야 한다.
// 모델 요청은 루프백 흉내 API 로만 보낸다. 표 전체를 CLI 와 대조하므로 다음 SDK 갱신에서 CLI 기본값이
// 바뀌면 표를 함께 고치기 전까지 이 시험이 red 다(옛 smoke-effort-sdk.mjs A·B·D 를 대신한다).
import { query, type Options } from '@anthropic-ai/claude-agent-sdk'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { parseClaudeModelName } from '../../src/shared/harnesses/claude/model-policy'
import {
  CLAUDE_ALIAS_VERSION,
  CLAUDE_MODEL_DEFAULT_EFFORT,
  defaultEffortForModel
} from '../../src/renderer/src/shared/harnesses/claude/model-effort'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 120_000, hookTimeout: 30_000 }))

const PROMPT = 'Return the local fixture response 0342.'

interface ModelRequest {
  model: string
  effort?: string
  maxTokens?: number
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
    usage: { input_tokens: 1, output_tokens: 1 }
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
  root = await mkdtemp(join(tmpdir(), 'oo-0342-defaults-'))
  const home = join(root, 'home')
  await mkdir(join(home, '.claude'), { recursive: true })
  const server = createServer(async (request, response) => {
    const body = await bodyOf(request).catch(() => ({}) as Record<string, unknown>)
    if (!request.url?.split('?')[0].endsWith('/v1/messages')) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ input_tokens: 1 }))
      return
    }
    const output = body.output_config as { effort?: string } | undefined
    requests.push({
      model: String(body.model),
      effort: output?.effort,
      maxTokens: typeof body.max_tokens === 'number' ? body.max_tokens : undefined,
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

// 한 번의 CLI 턴 — 프롬프트를 담은 본 요청 하나를 돌려준다(모델 확인 같은 곁 요청은 뺀다).
async function oneTurn(
  model: string,
  effort?: Options['effort']
): Promise<{ version: string; request: ModelRequest }> {
  const start = requests.length
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), scaleMs(45_000))
  const live = query({
    prompt: PROMPT,
    options: {
      cwd: root,
      model,
      env,
      settingSources: [],
      persistSession: false,
      maxTurns: 1,
      abortController: controller,
      ...(effort ? { effort } : {})
    }
  })
  let version = ''
  let success = false
  try {
    for await (const message of live) {
      if (message.type === 'system' && message.subtype === 'init')
        version = message.claude_code_version
      if (message.type === 'result') success = message.subtype === 'success'
    }
  } finally {
    clearTimeout(timer)
    live.close()
  }
  expect(success, `${model} 턴이 성공으로 끝난다`).toBe(true)
  const main = requests.slice(start).filter((request) => request.text.includes(PROMPT))
  expect(main, `${model} 본 요청 수`).toHaveLength(1)
  return { version, request: main[0] }
}

const rowModel = (row: (typeof CLAUDE_MODEL_DEFAULT_EFFORT)[number]): string =>
  `claude-${row.family}-${row.major}${row.minor ? `-${row.minor}` : ''}`

it('0342 AC2 — Fable 5.2 기본 effort 는 medium 이고 표의 모든 행이 번들 CLI 기본값과 같다', async () => {
  const fable = await oneTurn('claude-fable-5-2')
  expect(atLeast(fable.version, '2.1.337'), `CLI ${fable.version}`).toBe(true)
  expect(fable.request.effort).toBe('medium')
  expect(defaultEffortForModel('claude-fable-5-2')).toBe('medium')
  expect(CLAUDE_MODEL_DEFAULT_EFFORT.map(rowModel)).toContain('claude-fable-5-2')
  for (const row of CLAUDE_MODEL_DEFAULT_EFFORT) {
    const model = rowModel(row)
    const { request } = await oneTurn(model)
    expect(request.effort, model).toBe(row.effort)
    expect(defaultEffortForModel(model), model).toBe(row.effort)
  }
})

it('0342 AC2 — 별칭은 번들 CLI 가 해석한 버전과 그 기본 effort 를 따른다', async () => {
  expect(CLAUDE_ALIAS_VERSION.fable).toEqual({ major: 5, minor: 2 })
  expect(defaultEffortForModel('fable')).toBe('medium')
  for (const [alias, version] of Object.entries(CLAUDE_ALIAS_VERSION)) {
    const { request } = await oneTurn(alias)
    const name = parseClaudeModelName(request.model)
    expect(name?.family, `${alias} → ${request.model}`).toBe(alias)
    expect(name?.version, `${alias} → ${request.model}`).toEqual(version)
    expect(request.effort, alias).toBe(defaultEffortForModel(alias))
  }
})

it('0342 AC2 — Haiku 4.5 는 명시 effort 를 보내지 않고 Haiku 5.5 는 명시값을 보낸다', async () => {
  expect((await oneTurn('claude-haiku-4-5', 'high')).request.effort).toBeUndefined()
  expect((await oneTurn('claude-haiku-5-5', 'low')).request.effort).toBe('low')
})

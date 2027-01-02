// 0352 AT-01 · R-01 — 같은 공급자 안에서 모델·effort·권한 모드를 바꾸면 채널을 다시 띄우지 않고 포트 설정 옵션으로
// 적용된다(보호 시험 · 설계 턴 작성, 구현자 수정 불가). 실제 번들 CLI 와 이 파일의 가짜 Anthropic 끝점(0342 SD-01 의 끝점)으로
// 처리기(SessionRuntime)가 턴마다 설정을 포트로 보내는 길을 끝까지 본다. 끝점은 요청마다 모델·effort 를 적는다.
// 권한 플래그(spawn 의 permissionMode)는 넘기지 않는다 — root 컨테이너의 CLI 가 그 플래그를 거부한다(0347 D-015).
// 0366 S-12(설계 턴): 처리기가 받는 갱신을 어댑터와 처리기 사이의 연결에서 적는다(ADR-030) — 판정은 그대로다.
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import type { EffortLevel } from '../../src/shared/ipc'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import { tapAcp } from '../../src/agent/adapters/common/acp-connection.testfixture'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 120_000, hookTimeout: 30_000 }))

const SDK = '@anthropic-ai/claude-agent-sdk'
const EXTENSIONS: TurnRequest['extensions'] = { skills: [] }

interface ModelRequest {
  model: string
  effort?: string
  // 마지막 user 메시지 — CLI 2.1.337 은 그 뒤에 system 메시지(모드 안내 등)를 덧붙인다.
  lastUser: string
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
  root = await mkdtemp(join(tmpdir(), 'oo-0352-config-'))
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
    const messages: unknown[] = Array.isArray(body.messages) ? body.messages : []
    const lastUser = messages.findLast(
      (message) => (message as { role?: unknown } | null)?.role === 'user'
    )
    const output = body.output_config as { effort?: string } | undefined
    requests.push({
      model: String(body.model),
      effort: output?.effort,
      lastUser: JSON.stringify(lastUser ?? null)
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
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

type Snapshot = Record<string, string>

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

it('0352 AT-01 — 같은 공급자 안 모델·effort 변경은 같은 CLI 채널에서 다음 요청에 적용되고, 권한 모드 변경과 함께 설정 갱신으로 알린다', async () => {
  const cli = await bundledCliVersion()
  expect(atLeast(cli, '2.1.337'), `CLI ${cli}`).toBe(true)
  const adapter = new ClaudeAdapter()
  const sendMessage = adapter.sendMessage.bind(adapter)
  let spawns = 0
  const snapshots: Snapshot[] = []
  const choices: string[][] = []
  adapter.sendMessage = (request) => {
    spawns++
    return tapAcp(sendMessage(request), {
      update: (notification) => {
        const update = notification.update
        if (update.sessionUpdate !== 'config_option_update') return
        snapshots.push(
          Object.fromEntries(
            update.configOptions.map((option) => [option.configId, String(option.currentValue)])
          )
        )
        const model = update.configOptions.find((option) => option.configId === 'model')
        if (model?.type === 'select')
          choices.push(model.options.flatMap((option) => ('value' in option ? [option.value] : [])))
      }
    })
  }
  const runtime = new SessionRuntime(adapter)
  const modelOptions = [
    { value: 'claude-sonnet-5-5', name: 'sonnet' },
    { value: 'claude-haiku-5-5', name: 'haiku' }
  ]
  let nativeId: string | null = null
  const turn = async (marker: string, model: string, effort: EffortLevel): Promise<void> => {
    const stop = setTimeout(() => runtime.close(), scaleMs(45_000))
    let finished = false
    try {
      for await (const item of runtime.send({
        sessionId: nativeId,
        text: `Config fixture ${marker}.`,
        cwd,
        model,
        modelOptions,
        effort,
        env,
        extensions: EXTENSIONS
      })) {
        const event = item as unknown as TurnEvent
        if (failed(event)) throw new Error(JSON.stringify(event))
        if (event.oo?.patch) nativeId = event.sessionId
        if (ended(event)) finished = true
      }
    } finally {
      clearTimeout(stop)
    }
    expect(finished, `${marker} 이 끝난다`).toBe(true)
  }
  const sent = (marker: string): ModelRequest[] =>
    requests.filter((request) => request.lastUser.includes(marker))
  try {
    await turn('turn-0352-1', 'claude-sonnet-5-5', 'high')
    await turn('turn-0352-2', 'claude-haiku-5-5', 'low')
    await expect(runtime.setPermissionMode('plan')).resolves.toBeUndefined()
    expect(spawns, '모델·effort·권한 모드 변경이 같은 CLI 채널을 쓴다').toBe(1)
    expect(sent('turn-0352-1').map((request) => [request.model, request.effort])).toEqual([
      ['claude-sonnet-5-5', 'high']
    ])
    expect(sent('turn-0352-2').map((request) => [request.model, request.effort])).toEqual([
      ['claude-haiku-5-5', 'low']
    ])
    expect(snapshots[0]).toMatchObject({ model: 'claude-sonnet-5-5', effort: 'high' })
    expect(choices[0]).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5'])
    expect(snapshots).toContainEqual(
      expect.objectContaining({ model: 'claude-haiku-5-5', effort: 'high' })
    )
    expect(snapshots.at(-1)).toMatchObject({
      model: 'claude-haiku-5-5',
      effort: 'low',
      permission_mode: 'plan'
    })
    expect(runtime.spawnedModel, '채널의 지금 모델').toBe('claude-haiku-5-5')
  } finally {
    runtime.close()
  }
})

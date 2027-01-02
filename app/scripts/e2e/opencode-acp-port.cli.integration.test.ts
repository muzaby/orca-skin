// 0348 AT-01 · R-01·R-02·R-03 — OpenCode 에이전트 포트를 실제 OpenCode CLI(serve)로 본다(보호 시험 ·
// 설계 턴 작성, 구현자 수정 불가). 모델은 이 파일의 가짜 OpenAI 호환 끝점이다. CLI 가 없는 환경(CI)은
// 건너뛰고, 사용자 PC 의 게이트·검증에서 돈다(plan §19).
//
// 채널마다 client 가 받는 `session/update` 와 어댑터 배치의 본문 조각을 한 시간줄에 적는다: 삽입은 사용자
// 메시지 저장(busy 보다 먼저), prompt 응답은 삽입 뒤, 실행 중 넘긴 prompt 는 같은 구간에 접히고, 사용자
// 승인 대기는 requires_action, cancel 은 idle(cancelled)이다.
// 0366 S-12(설계 턴): 어댑터 채널을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../src/shared/acp/v2'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import {
  connectAcp,
  type ConnectedTurn
} from '../../src/agent/adapters/common/acp-connection.testfixture'
import { OpenCodeAdapter } from '../../src/agent/adapters/opencode/v1/adapter'
import {
  OpenCodeServerPool,
  resolveOpenCodeExecutable
} from '../../src/agent/adapters/opencode/v1/server'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 180_000, hookTimeout: 60_000 }))

let executable: string | undefined
try {
  executable = resolveOpenCodeExecutable()
} catch {
  /* OpenCode CLI is an optional integration environment */
}

interface Reply {
  pieces: string[]
  gapMs?: number
  tool?: { name: string; input: Record<string, unknown> }
  // ΔV1: 도구 호출 조각을 이 약속이 풀릴 때까지 내지 않는다 — 실행 중 prompt 가 도구 단계 앞에 닿게 한다.
  holdTool?: Promise<void>
}

let replies: Reply[] = []
const requests: string[] = []
let root = ''
let cwd = ''
let env: Record<string, string> = {}
let providerSettings: TurnRequest['providerSettings']
let pool: OpenCodeServerPool | undefined
let close: () => Promise<void> = async () => {}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function bodyOf(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(Buffer.from(chunk))
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
}

async function streamReply(response: ServerResponse, reply: Reply, n: number): Promise<void> {
  const base = { id: `cmpl-${n}`, created: 1, model: 'fixture-model' }
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const chunk = (delta: object, finish: string | null = null): boolean =>
    response.write(
      `data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`
    )
  chunk({ role: 'assistant' })
  for (const content of reply.pieces) {
    if (reply.gapMs) await pause(scaleMs(reply.gapMs))
    if (response.destroyed) return
    chunk({ content })
  }
  if (reply.holdTool) await reply.holdTool
  if (response.destroyed) return
  if (reply.tool)
    chunk({
      tool_calls: [
        {
          index: 0,
          id: `call-${n}`,
          type: 'function',
          function: { name: reply.tool.name, arguments: JSON.stringify(reply.tool.input) }
        }
      ]
    })
  chunk({}, reply.tool ? 'tool_calls' : 'stop')
  response.write(
    `data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [], usage: { prompt_tokens: 20, completion_tokens: 5, total_tokens: 25 } })}\n\n`
  )
  response.write('data: [DONE]\n\n')
  response.end()
}

beforeAll(async () => {
  if (!executable) return
  root = await mkdtemp(join(tmpdir(), 'oo-0347-acp-oc-'))
  const home = join(root, 'home')
  cwd = join(root, 'project')
  await mkdir(home, { recursive: true })
  await mkdir(cwd, { recursive: true })
  const server = createServer((request, response) => {
    void (async () => {
      const body = await bodyOf(request).catch(() => ({}) as Record<string, unknown>)
      const tools = Array.isArray(body.tools) ? body.tools : []
      if (!tools.length) {
        await streamReply(response, { pieces: ['title'] }, 0)
        return
      }
      requests.push(JSON.stringify(body.messages ?? []))
      await streamReply(response, replies.shift() ?? { pieces: ['ok'] }, requests.length)
    })()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('fixture endpoint unavailable')
  close = async () => {
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
  env = {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: join(root, 'config'),
    XDG_DATA_HOME: join(root, 'data'),
    XDG_CACHE_HOME: join(root, 'cache'),
    XDG_STATE_HOME: join(root, 'state'),
    OPENCODE_DISABLE_AUTOUPDATE: 'true',
    OPENCODE_DISABLE_MODELS_FETCH: 'true'
  }
  providerSettings = {
    settings: {
      model: 'fixture/fixture-model',
      provider: {
        fixture: {
          npm: '@ai-sdk/openai-compatible',
          name: 'Local fixture',
          options: { baseURL: `http://127.0.0.1:${address.port}/v1`, apiKey: 'local-fixture' },
          models: {
            'fixture-model': {
              name: 'Fixture model',
              tool_call: true,
              limit: { context: 32000, output: 2048 }
            }
          }
        }
      }
    }
  } as unknown as TurnRequest['providerSettings']
  pool = new OpenCodeServerPool({
    timeoutMs: scaleMs(40_000),
    dataDirectory: root,
    preferences: () => ({ executablePath: executable, instructions: '' }),
    fetchImpl: fetch
  })
})

afterAll(async () => {
  if (!executable) return
  pool?.close?.()
  await close()
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
})

function line(n: AcpUpdateSessionNotification): string {
  const u = n.update
  if (u.sessionUpdate === 'user_message') return `user_message ${u.messageId}`
  if (u.sessionUpdate === 'state_update')
    return u.state === 'idle' ? `idle ${u.stopReason ?? ''}` : u.state
  return u.sessionUpdate
}

// 0355(S-12): 포트 어댑터는 사용자 응답 요청을 처리기 client 로 낸다(ADR-023 — `requestPermission`·`createElicitation`).
// 이 시험이 주는 승인 결정을 그 길로도 답한다 — 도구 승인은 같은 종류의 선택지, 질문은 form 속성 `q<i>` 다.
function userAnswers(approve: TurnRequest['requestApproval']): Record<string, unknown> {
  if (!approve) return {}
  const decide = (signal?: AbortSignal): ReturnType<NonNullable<TurnRequest['requestApproval']>> =>
    approve({ kind: 'tool_approval', toolName: '', input: undefined }, signal)
  return {
    requestPermission: async (request: unknown, signal?: AbortSignal) => {
      const resolution = await decide(signal)
      const kind = resolution.behavior === 'allow' ? 'allow_once' : 'reject_once'
      const options = (request as { options: { optionId: string; kind: string }[] }).options
      const optionId = options.find((item) => item.kind === kind)?.optionId ?? kind
      return { outcome: { outcome: 'selected' as const, optionId } }
    },
    createElicitation: async (_request: unknown, signal?: AbortSignal) => {
      const resolution = await decide(signal)
      if (resolution.behavior !== 'allow') return { action: 'decline' as const }
      const input = resolution.updatedInput as { answers?: Record<string, unknown> } | undefined
      const answers = Object.values(input?.answers ?? {})
      return {
        action: 'accept' as const,
        content: Object.fromEntries(answers.map((value, index) => [`q${index}`, value]))
      }
    }
  }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function open(text: string, extra: Partial<TurnRequest> = {}) {
  const approve: NonNullable<TurnRequest['requestApproval']> =
    extra.requestApproval ?? (async () => ({ behavior: 'allow' }))
  const adapter = new OpenCodeAdapter(pool!, fetch)
  const timeline: string[] = []
  const updates: AcpUpdateSessionNotification[] = []
  const turn = adapter.sendMessage({
    sessionId: null,
    text,
    cwd,
    env,
    model: 'fixture/fixture-model',
    providerSettings,
    extensions: { skills: [] },
    requestApproval: approve,
    ...extra
  })
  const live: ConnectedTurn = connectAcp(turn, {
    update: (notification) => {
      // 0351 ΔV: 이 시험은 수명 갱신(삽입·상태)의 차례만 본다 — 내용 갱신은 0351 시험이 본다(ADR-019). 본문 조각은
      // 그 차례를 재는 눈금이라 시간줄에만 적는다(0365 S-12 — 어댑터 배치 대신 갱신에서 읽는다).
      const { update } = notification
      if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text')
        timeline.push(`delta ${update.content.text}`)
      if (update.sessionUpdate !== 'user_message' && update.sessionUpdate !== 'state_update') return
      updates.push(notification)
      timeline.push(line(notification))
    },
    ...userAnswers(approve)
  })
  const pump = live.run()
  const idles = (): number => timeline.filter((entry) => entry.startsWith('idle')).length
  const until = async (count: number): Promise<void> => {
    await vi.waitFor(
      () => {
        if (idles() < count) throw new Error(`idle ${idles()}/${count}: ${timeline.join(' | ')}`)
      },
      { timeout: 60_000, interval: 50 }
    )
  }
  const seen = async (entry: string): Promise<void> => {
    await vi.waitFor(
      () => {
        if (!timeline.some((value) => value.startsWith(entry)))
          throw new Error(timeline.join(' | '))
      },
      { timeout: 60_000, interval: 20 }
    )
  }
  const done = async (): Promise<void> => {
    live.close()
    await pump.catch(() => undefined)
  }
  return { live, timeline, updates, until, seen, done }
}

const lifecycleOnly = (timeline: string[]): string[] =>
  timeline.filter((entry) => !entry.startsWith('delta'))

describe.skipIf(!executable)('0348 AT-01 OpenCode 에이전트 포트(실제 CLI)', () => {
  it('첫 prompt — 삽입이 running 보다 먼저 오고 idle(end_turn)로 끝나며, 포트 prompt 는 삽입 뒤에 풀린다', async () => {
    replies = [{ pieces: ['first reply'] }, { pieces: ['second reply'] }]
    const c = open('acp port first')
    try {
      await c.until(1)
      const first = lifecycleOnly(c.timeline)
      expect(first).toHaveLength(3)
      expect(first[0]).toMatch(/^user_message msg_/)
      expect(first.slice(1)).toEqual(['running', 'idle end_turn'])
      const sessionId = c.updates[0]!.sessionId
      expect(sessionId).toMatch(/^ses_/)

      let atResolve: string[] = []
      const response = await c.live.acp
        .prompt({
          sessionId,
          prompt: [{ type: 'text', text: 'acp port second' }],
          idempotencyKey: 'k-second'
        })
        .then((value) => {
          atResolve = [...c.timeline]
          return value
        })
      expect(atResolve).toContain(`user_message ${response.messageId}`)
      const again = await c.live.acp.prompt({
        sessionId,
        prompt: [{ type: 'text', text: 'acp port second' }],
        idempotencyKey: 'k-second'
      })
      expect(again.messageId).toBe(response.messageId)
      await c.until(2)
      expect(lifecycleOnly(c.timeline).slice(3)).toEqual([
        `user_message ${response.messageId}`,
        'running',
        'idle end_turn'
      ])
      expect(c.timeline).toContain('delta second reply')
      expect(requests.filter((body) => body.includes('acp port second'))).toHaveLength(1)
    } finally {
      await c.done()
    }
  })

  // ΔV1(0347 r1 PLAN_GAP 과 같은 원인): 도구 호출을 첫 본문 바로 뒤에 내면 빠른 PC 에서 도구 단계가 prompt 보다
  // 먼저 끝나 새 구간이 된다. 도구 호출 조각을 prompt 를 넘긴 뒤까지 붙잡아 접힘 자리를 고정한다.
  it('실행 중 넘긴 prompt — 바로 삽입되고 같은 구간에 접혀 다음 본문보다 먼저 온다', async () => {
    let releaseTool: () => void = () => undefined
    const holdTool = new Promise<void>((resolve) => (releaseTool = resolve))
    replies = [
      {
        pieces: ['looking'],
        holdTool,
        tool: { name: 'glob', input: { pattern: '*.none' } }
      },
      { pieces: ['after tool'] }
    ]
    const c = open('fold first')
    try {
      await c.seen('delta looking')
      const folded = c.live.acp.prompt({
        sessionId: c.updates[0]!.sessionId,
        prompt: [{ type: 'text', text: 'fold second' }]
      })
      // prompt 가 서버에 닿을 틈을 준 뒤 도구 호출을 낸다.
      await pause(scaleMs(200))
      releaseTool()
      const { messageId } = await folded
      await c.until(1)
      expect(c.timeline.filter((entry) => entry.startsWith('idle'))).toEqual(['idle end_turn'])
      const inserted = c.timeline.indexOf(`user_message ${messageId}`)
      expect(inserted).toBeGreaterThan(c.timeline.indexOf('delta looking'))
      expect(inserted).toBeLessThan(c.timeline.indexOf('delta after tool'))
      expect(requests.at(-1)).toContain('fold second')
    } finally {
      releaseTool()
      await c.done()
    }
  })

  it('사용자 승인을 기다리는 동안 requires_action, 응답 뒤 running 으로 돌아와 끝난다', async () => {
    replies = [
      { pieces: ['writing'], tool: { name: 'write', input: { filePath: 'x.txt', content: 'x' } } },
      { pieces: ['written'] }
    ]
    let asked = 0
    const c = open('write please', {
      requestApproval: async () => {
        asked += 1
        await pause(scaleMs(150))
        return { behavior: 'allow' }
      }
    })
    try {
      await c.until(1)
      expect(asked).toBe(1)
      const states = lifecycleOnly(c.timeline).slice(1)
      expect(states).toEqual(['running', 'requires_action', 'running', 'idle end_turn'])
    } finally {
      await c.done()
    }
  })

  it('cancel — 진행 중 구간은 idle(cancelled)로 끝나고, 채널은 다음 prompt 를 받는다', async () => {
    replies = [{ pieces: ['a', 'b', 'c', 'd', 'e', 'f'], gapMs: 300 }, { pieces: ['after cancel'] }]
    const c = open('cancel me')
    try {
      await c.seen('delta a')
      const sessionId = c.updates[0]!.sessionId
      await c.live.acp.cancel({ sessionId })
      await c.until(1)
      expect(c.timeline.filter((entry) => entry.startsWith('idle'))).toEqual(['idle cancelled'])
      const { messageId } = await c.live.acp.prompt({
        sessionId,
        prompt: [{ type: 'text', text: 'after cancel' }]
      })
      await c.until(2)
      expect(lifecycleOnly(c.timeline).slice(-3)).toEqual([
        `user_message ${messageId}`,
        'running',
        'idle end_turn'
      ])
    } finally {
      await c.done()
    }
  })
})

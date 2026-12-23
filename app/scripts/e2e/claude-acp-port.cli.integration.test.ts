// 0347 AT-01 · R-01·R-02·R-03 — Claude 에이전트 포트를 실제 번들 CLI 로 본다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가). 모델은 이 파일의 가짜 Anthropic 끝점이다 — 하네스 신호의 도착 순서를 그대로 겪는다.
//
// 채널마다 client 가 받는 `session/update` 와 어댑터 배치의 본문 조각을 한 시간줄에 적어 순서를 본다:
// 삽입(user_message)은 그 입력에 대한 첫 본문보다 먼저 오고, prompt 응답은 삽입 뒤에 풀리며, 실행 중
// 넘긴 입력은 같은 구간에 접히고, 승인 대기는 requires_action, cancel 은 idle(cancelled)로 끝난다.

import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../src/shared/acp/v2'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import type { LiveTurn } from '../../src/node/adapters/common/types'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import { AcpPortError } from '../../src/agent/adapters/common/acp-port'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 120_000, hookTimeout: 30_000 }))

interface Reply {
  deltas: string[]
  gapMs?: number
  tool?: { name: string; input: Record<string, unknown> }
  // ΔV1: 도구 호출 블록을 이 약속이 풀릴 때까지 내지 않는다 — 실행 중 입력이 도구 라운드 앞에 닿게 한다.
  holdTool?: Promise<void>
}

let replies: Reply[] = []
const requests: string[] = []
let root = ''
let cwd = ''
let env: Record<string, string> = {}
let close: () => Promise<void> = async () => {}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function bodyOf(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(Buffer.from(chunk))
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
}

async function streamReply(response: ServerResponse, model: string, reply: Reply): Promise<void> {
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const emit = (event: string, data: object): boolean =>
    response.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`)
  const id = `msg_${requests.length}`
  emit('message_start', {
    message: {
      id,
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
  for (const text of reply.deltas) {
    if (reply.gapMs) await pause(scaleMs(reply.gapMs))
    if (response.destroyed) return
    emit('content_block_delta', {
      index: 0,
      delta: { type: 'text_delta', text }
    })
  }
  emit('content_block_stop', { index: 0 })
  if (reply.holdTool) await reply.holdTool
  if (response.destroyed) return
  if (reply.tool) {
    emit('content_block_start', {
      index: 1,
      content_block: {
        type: 'tool_use',
        id: `toolu_${requests.length}`,
        name: reply.tool.name,
        input: {}
      }
    })
    emit('content_block_delta', {
      index: 1,
      delta: {
        type: 'input_json_delta',
        partial_json: JSON.stringify(reply.tool.input)
      }
    })
    emit('content_block_stop', { index: 1 })
  }
  emit('message_delta', {
    delta: {
      stop_reason: reply.tool ? 'tool_use' : 'end_turn',
      stop_sequence: null
    },
    usage: { output_tokens: 3 }
  })
  emit('message_stop', {})
  response.end()
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'oo-0347-acp-'))
  const nativeRoot = join(root, 'home', '.claude')
  cwd = join(root, 'project')
  await mkdir(nativeRoot, { recursive: true })
  await mkdir(cwd, { recursive: true })
  const server = createServer((request, response) => {
    void (async () => {
      const body = await bodyOf(request).catch(() => ({}) as Record<string, unknown>)
      if (!request.url?.split('?')[0].endsWith('/v1/messages') || body.stream !== true) {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(
          JSON.stringify({
            id: 'msg_title',
            type: 'message',
            role: 'assistant',
            model: String(body.model),
            content: [{ type: 'text', text: 'title' }],
            stop_reason: 'end_turn',
            stop_sequence: null,
            usage: { input_tokens: 24, output_tokens: 1 }
          })
        )
        return
      }
      requests.push(JSON.stringify(body.messages ?? []))
      await streamReply(response, String(body.model), replies.shift() ?? { deltas: ['ok'] })
    })()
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
async function open(text: string, promptUuid: string, extra: Partial<TurnRequest> = {}) {
  const adapter = new ClaudeAdapter()
  const timeline: string[] = []
  const updates: AcpUpdateSessionNotification[] = []
  const request: TurnRequest = {
    sessionId: null,
    text,
    promptUuid,
    cwd,
    env,
    model: 'claude-opus-5-5',
    extensions: { skills: [] },
    acpClient: {
      update: (notification) => {
        // 0351 ΔV: 이 시험은 수명 갱신(삽입·상태)의 차례만 본다 — 내용 갱신은 0351 시험이 본다(ADR-019). 본문 조각은
        // 그 차례를 재는 눈금이라 시간줄에만 적는다(0365 S-12 — 어댑터 배치 대신 갱신에서 읽는다).
        const { update } = notification
        if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text')
          timeline.push(`delta ${update.content.text}`)
        if (update.sessionUpdate !== 'user_message' && update.sessionUpdate !== 'state_update')
          return
        updates.push(notification)
        timeline.push(line(notification))
      },
      ...userAnswers(extra.requestApproval)
    } as TurnRequest['acpClient'],
    ...extra
  }
  const prepared = await adapter.prepareTurn(request, AbortSignal.timeout(scaleMs(30_000)))
  const live: LiveTurn = adapter.sendMessage({ ...request, prepared })
  const pump = live.run()
  const idles = (): number => timeline.filter((entry) => entry.startsWith('idle')).length
  const until = async (count: number): Promise<void> => {
    await vi.waitFor(
      () => {
        if (idles() < count) throw new Error(`idle ${idles()}/${count}: ${timeline.join(' | ')}`)
      },
      { timeout: 45_000, interval: 50 }
    )
  }
  const done = async (): Promise<void> => {
    live.close()
    await pump.catch(() => undefined)
  }
  return { live, timeline, updates, until, done }
}

describe('0347 AT-01 Claude 에이전트 포트(번들 CLI)', () => {
  it('첫 입력 — running · 삽입 · 본문 · idle(end_turn) 차례이고, 포트 prompt 는 삽입 뒤에 풀린다', async () => {
    replies = [{ deltas: ['first reply'] }, { deltas: ['second reply'] }]
    const first = '00000000-0000-4000-8000-000000000a01'
    const c = await open('acp port first', first)
    try {
      await c.until(1)
      expect(c.timeline).toEqual([
        'running',
        `user_message ${first}`,
        'delta first reply',
        'idle end_turn'
      ])
      const sessionId = c.updates[0]!.sessionId
      expect(sessionId).not.toBe('')
      expect(new Set(c.updates.map((n) => n.sessionId))).toEqual(new Set([sessionId]))

      let atResolve: string[] = []
      const response = await c.live
        .acp!.prompt({
          sessionId,
          prompt: [{ type: 'text', text: 'acp port second' }],
          idempotencyKey: 'k-second'
        })
        .then((value) => {
          atResolve = [...c.timeline]
          return value
        })
      expect(atResolve).toContain(`user_message ${response.messageId}`)
      expect(response.messageId).not.toBe(first)
      const again = await c.live.acp!.prompt({
        sessionId,
        prompt: [{ type: 'text', text: 'acp port second' }],
        idempotencyKey: 'k-second'
      })
      expect(again.messageId).toBe(response.messageId)
      await c.until(2)
      expect(c.timeline.slice(4)).toEqual([
        'running',
        `user_message ${response.messageId}`,
        'delta second reply',
        'idle end_turn'
      ])
      expect(requests.filter((body) => body.includes('acp port second'))).toHaveLength(1)

      // 받지 않는 내용은 -32602 다(0353 부터 이미지·resource_link 는 첨부로 받는다 — 내장 resource 는 받지 않는다).
      const rejected = await c.live
        .acp!.prompt({
          sessionId,
          prompt: [{ type: 'resource', resource: { uri: 'file:///repo/a.ts', text: 'x' } }]
        })
        .catch((error: unknown) => error)
      expect(rejected).toBeInstanceOf(AcpPortError)
      expect((rejected as AcpPortError).error.code).toBe(-32602)
    } finally {
      await c.done()
    }
  })

  // ΔV1(r1 PLAN_GAP): 가짜 모델이 도구 호출을 첫 본문 바로 뒤에 내면 빠른 PC 에서는 입력이 닿기 전에 도구
  // 라운드가 끝나 다음 턴이 된다. 도구 호출 블록을 입력을 넘긴 뒤까지 붙잡아 접힘 자리(도구 라운드 사이)를 고정한다.
  it('실행 중 넘긴 입력 — 도구 라운드 사이에 접혀 다음 본문보다 먼저 삽입되고, 구간은 하나다', async () => {
    let releaseTool: () => void = () => undefined
    const holdTool = new Promise<void>((resolve) => (releaseTool = resolve))
    replies = [
      {
        deltas: ['looking'],
        holdTool,
        tool: { name: 'Glob', input: { pattern: '*.none' } }
      },
      { deltas: ['after tool'] }
    ]
    const c = await open('fold first', '00000000-0000-4000-8000-000000000b01')
    try {
      await vi.waitFor(
        () => {
          if (!c.timeline.includes('delta looking')) throw new Error(c.timeline.join(' | '))
        },
        { timeout: 45_000, interval: 20 }
      )
      const folded = c.live.acp!.prompt({
        sessionId: c.updates[0]!.sessionId,
        prompt: [{ type: 'text', text: 'fold second' }]
      })
      // 입력이 CLI 의 대기열에 닿을 틈을 준 뒤 도구 호출을 낸다.
      await pause(scaleMs(200))
      releaseTool()
      const { messageId } = await folded
      await c.until(1)
      expect(c.timeline.filter((entry) => entry === 'running')).toHaveLength(1)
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

  // 권한 모드를 넘기지 않는다 — 넘기면 어댑터가 bypass 가용성 플래그를 붙이고 root 컨테이너의 CLI 가 거부한다.
  // AskUserQuestion 은 어느 모드에서나 사용자 응답을 기다린다.
  it('main 승인이 사용자 응답을 기다리는 동안 requires_action, 응답 뒤 running 으로 돌아와 끝난다', async () => {
    const question = 'Pick one?'
    replies = [
      {
        deltas: ['asking'],
        tool: {
          name: 'AskUserQuestion',
          input: {
            questions: [
              {
                question,
                header: 'Pick',
                multiSelect: false,
                options: [
                  { label: 'A', description: 'first' },
                  { label: 'B', description: 'second' }
                ]
              }
            ]
          }
        }
      },
      { deltas: ['answered'] }
    ]
    let asked = 0
    const c = await open('ask me', '00000000-0000-4000-8000-000000000c01', {
      requestApproval: async () => {
        asked += 1
        await pause(scaleMs(150))
        return { behavior: 'allow', updatedInput: { answers: { [question]: 'A' } } }
      }
    })
    try {
      await c.until(1)
      expect(asked).toBe(1)
      expect(c.timeline).toEqual([
        'running',
        'user_message 00000000-0000-4000-8000-000000000c01',
        'delta asking',
        'requires_action',
        'running',
        'delta answered',
        'idle end_turn'
      ])
      expect(requests.at(-1)).toContain('Your questions have been answered')
    } finally {
      await c.done()
    }
  })

  it('cancel — 진행 중 구간은 오류가 아니라 idle(cancelled)로 끝나고, 채널은 다음 prompt 를 받는다', async () => {
    replies = [{ deltas: ['a', 'b', 'c', 'd', 'e', 'f'], gapMs: 150 }, { deltas: ['after cancel'] }]
    const c = await open('cancel me', '00000000-0000-4000-8000-000000000d01')
    try {
      await vi.waitFor(
        () => {
          if (!c.timeline.includes('delta a')) throw new Error(c.timeline.join(' | '))
        },
        { timeout: 45_000, interval: 20 }
      )
      const sessionId = c.updates[0]!.sessionId
      await c.live.acp!.cancel({ sessionId })
      await c.until(1)
      expect(c.timeline.filter((entry) => entry.startsWith('idle'))).toEqual(['idle cancelled'])
      const { messageId } = await c.live.acp!.prompt({
        sessionId,
        prompt: [{ type: 'text', text: 'after cancel' }]
      })
      await c.until(2)
      expect(c.timeline.slice(-4)).toEqual([
        'running',
        `user_message ${messageId}`,
        'delta after cancel',
        'idle end_turn'
      ])
    } finally {
      await c.done()
    }
  })
})

// 0356 AT-01 · R-01 — Claude 백그라운드 셸이 ACP 터미널과 백그라운드 목록으로 나온다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가). 실제 번들 CLI 와 이 파일의 가짜 Anthropic 끝점(0351 AT-01 의 끝점)으로 `run_in_background` Bash 한 바퀴를 겪는다.
//
// 본 것(ADR-024 · ACP v2): 셸 작업은 터미널이고 하위 세션이 아니다 · 목록에 넣기 전에 터미널을 알린다 · 터미널 명령은 띄운
// Bash 의 명령이고 그 도구 호출이 터미널을 가리킨다 · 끝(exitStatus)을 한 번 알린 뒤 목록에서 뺀다 · 쉬는 동안 목록이 바뀌면
// 끝 사유 없는 idle 로 다시 알린다 · 처음 알린 뒤로는 채널 세션의 모든 상태 갱신이 목록을 싣는다. 출력은 싣지 않는다(D-002).
// 0366 S-12(설계 턴): 어댑터 채널을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import { realpathSync } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../src/shared/acp/v2'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import {
  connectAcp,
  type ConnectedTurn
} from '../../src/agent/adapters/common/acp-connection.testfixture'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 120_000, hookTimeout: 30_000 }))

interface Reply {
  // 이 요청에 이 HTTP 상태로 실패한다(재시도 장면) — 본문은 Anthropic 오류 모양이다.
  status?: number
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
  root = realpathSync.native(await mkdtemp(join(tmpdir(), 'oo-0356-acp-')))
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
      const reply = replies.shift() ?? { deltas: ['ok'] }
      if (reply.status) {
        response.writeHead(reply.status, { 'content-type': 'application/json' })
        response.end(
          JSON.stringify({
            type: 'error',
            error: { type: 'overloaded_error', message: 'Overloaded' }
          })
        )
        return
      }
      await streamReply(response, String(body.model), reply)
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

type Note = AcpUpdateSessionNotification

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
async function open(text: string, promptUuid: string) {
  const adapter = new ClaudeAdapter()
  const notes: Note[] = []
  const request: TurnRequest = {
    sessionId: null,
    text,
    promptUuid,
    cwd,
    env,
    model: 'claude-opus-5-5',
    extensions: { skills: [] },
    // 이 CLI 의 기본 권한 모드는 자동 판정이라 가짜 모델로는 Bash 가 막힌다 — 기본 모드에서 처리기 client 가 허락한다.
    permissionMode: 'default'
  }
  const prepared = await adapter.prepareTurn(request, AbortSignal.timeout(scaleMs(30_000)))
  const live: ConnectedTurn = connectAcp(adapter.sendMessage({ ...request, prepared }), {
    update: (notification) => {
      if (notification.update.sessionUpdate !== 'config_option_update') notes.push(notification)
    },
    requestPermission: async (permission) => ({
      outcome: {
        outcome: 'selected' as const,
        optionId: permission.options.find((option) => option.kind === 'allow_once')!.optionId
      }
    })
  })
  const pump = live.run()
  const done = async (): Promise<void> => {
    live.close()
    await pump.catch(() => undefined)
  }
  return { notes, live, done }
}

describe('0356 AT-01 Claude 백그라운드 셸의 ACP 갱신(번들 CLI)', () => {
  it('셸 작업은 알린 터미널로 목록에 들고, 끝을 알린 뒤 빠지며, 하위 세션이 아니다', async () => {
    const command = 'node -e "setTimeout(()=>console.log(42),1500)"'
    replies = [
      {
        deltas: ['starting'],
        tool: {
          name: 'Bash',
          input: { command, description: 'wait and print', run_in_background: true }
        }
      },
      { deltas: ['started'] },
      { deltas: ['noticed'] }
    ]
    const c = await open('run in background', '00000000-0000-4000-8000-0000000000b1')
    try {
      const channel = (): Note[] =>
        c.notes.filter((note) => !note.sessionId.startsWith('subagent:'))
      const states = (): Extract<Note['update'], { sessionUpdate: 'state_update' }>[] =>
        channel().flatMap((note) =>
          note.update.sessionUpdate === 'state_update' ? [note.update] : []
        )
      await vi.waitFor(
        () => {
          const emptied = states().findIndex((state) => state.background?.length === 0)
          if (emptied < 0)
            throw new Error(c.notes.map((note) => note.update.sessionUpdate).join(' | '))
        },
        { timeout: 60_000, interval: 50 }
      )
      const notes = c.notes
      const bash = notes.find(
        (note) => note.update.sessionUpdate === 'tool_call_update' && note.update.name === 'Bash'
      )!.update as { toolCallId: string }
      const index = (test: (note: Note) => boolean): number => notes.findIndex(test)
      const listed = index(
        (note) =>
          note.update.sessionUpdate === 'state_update' && (note.update.background?.length ?? 0) > 0
      )
      const listing = (
        notes[listed]!.update as { background: { type: string; terminalId?: string }[] }
      ).background
      expect(listing).toHaveLength(1)
      expect(listing[0]!.type).toBe('terminal')
      const terminalId = listing[0]!.terminalId!
      const announced = index(
        (note) =>
          note.update.sessionUpdate === 'terminal_update' && note.update.terminalId === terminalId
      )
      expect(announced).toBeGreaterThanOrEqual(0)
      expect(announced).toBeLessThan(listed)
      expect(notes).toContainEqual(
        expect.objectContaining({
          update: { sessionUpdate: 'terminal_update', terminalId, command }
        })
      )
      expect(notes).toContainEqual(
        expect.objectContaining({
          update: {
            sessionUpdate: 'tool_call_content_chunk',
            toolCallId: bash.toolCallId,
            content: { type: 'terminal', terminalId }
          }
        })
      )
      expect(notes.some((note) => note.sessionId === `subagent:${bash.toolCallId}`)).toBe(false)
      const exits = notes.flatMap((note, at) =>
        note.update.sessionUpdate === 'terminal_update' && note.update.exitStatus !== undefined
          ? [at]
          : []
      )
      const emptied = index(
        (note) =>
          note.update.sessionUpdate === 'state_update' && note.update.background?.length === 0
      )
      expect(exits).toHaveLength(1)
      expect(exits[0]).toBeLessThan(emptied)
      const removal = notes[emptied]!.update as { state: string; stopReason?: unknown }
      if (removal.state === 'idle') expect(removal.stopReason).toBeUndefined()
      const afterFirst = states().slice(
        states().findIndex((state) => state.background !== undefined)
      )
      expect(afterFirst.every((state) => Array.isArray(state.background))).toBe(true)
    } finally {
      await c.done()
    }
  })
})

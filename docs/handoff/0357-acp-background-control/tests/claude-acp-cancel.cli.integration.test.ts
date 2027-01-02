// 0357 AT-01 · R-01 — 처리기의 작업 중지가 ACP 요청으로 실제 백그라운드 셸을 멈춘다(보호 시험 · 설계 턴 작성, 구현자
// 수정 불가). 실제 번들 CLI 와 이 파일의 가짜 Anthropic 끝점(0351 AT-01 의 끝점)으로 처리기(`SessionRuntime`)를 돌린다.
//
// 본 것(ADR-025): 백그라운드 셸 터미널은 cancel 능력을 알린다 · 처리기의 `stopTask(작업 id)`(패널 중지 · 하위 에이전트 중지 ·
// 턴 중단 정리가 모두 부른다)는 `terminal/cancel` 로 가서 그 셸을 실제로 멈춘다 — 멈춤은 그 터미널의 `exitStatus` 와 목록
// 비움으로 온다 · 끝난 터미널은 다시 멈출 수 없다(거부).
// 0366 S-12(설계 턴): 처리기가 받는 갱신을 어댑터와 처리기 사이의 연결에서 적는다(ADR-030) — 판정은 그대로다.

import { realpathSync } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../src/shared/acp/v2'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import { tapAcp } from '../../src/agent/adapters/common/acp-connection.testfixture'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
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
  root = realpathSync.native(await mkdtemp(join(tmpdir(), 'oo-0357-acp-')))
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

describe('0357 AT-01 처리기의 작업 중지(번들 CLI)', () => {
  it('백그라운드 셸을 terminal/cancel 로 멈추고, 멈춤은 exitStatus 와 빈 목록으로 온다', async () => {
    replies = [
      {
        deltas: ['starting'],
        tool: {
          name: 'Bash',
          input: {
            command: 'node -e "setTimeout(()=>{},30000)"',
            description: 'long wait',
            run_in_background: true
          }
        }
      },
      { deltas: ['started'] },
      { deltas: ['noticed'] }
    ]
    const notes: Note[] = []
    const adapter = new ClaudeAdapter()
    const sendMessage = adapter.sendMessage.bind(adapter)
    adapter.sendMessage = (request) =>
      tapAcp(sendMessage(request), {
        update: (notification) => {
          if (notification.update.sessionUpdate !== 'config_option_update') notes.push(notification)
        }
      })
    const runtime = new SessionRuntime(adapter)
    const request: TurnRequest = {
      sessionId: null,
      text: 'run and stop',
      promptUuid: '00000000-0000-4000-8000-0000000000c7',
      cwd,
      env,
      model: 'claude-opus-5-5',
      extensions: { skills: [] },
      // 이 CLI 의 기본 권한 모드는 자동 판정이라 가짜 모델로는 Bash 가 막힌다 — 기본 모드에서 승인 위임이 허락한다.
      permissionMode: 'default',
      requestApproval: async () => ({ behavior: 'allow' })
    }
    const pump = (async () => {
      for await (const _ of runtime.send(request)) void _
    })().catch(() => undefined)
    try {
      const terminal = (): string | undefined => {
        const note = notes.find(
          (n) =>
            n.update.sessionUpdate === 'terminal_update' &&
            n.update.capabilities?.cancel !== undefined &&
            n.update.capabilities?.cancel !== null
        )
        return note?.update.sessionUpdate === 'terminal_update' ? note.update.terminalId : undefined
      }
      await vi.waitFor(
        () => {
          if (!terminal()) throw new Error(notes.map((n) => n.update.sessionUpdate).join(' | '))
        },
        { timeout: 60_000, interval: 50 }
      )
      const terminalId = terminal()!
      await runtime.stopTask(terminalId)
      await vi.waitFor(
        () => {
          const exited = notes.findIndex(
            (n) =>
              n.update.sessionUpdate === 'terminal_update' &&
              n.update.terminalId === terminalId &&
              n.update.exitStatus !== undefined
          )
          const emptied = notes.findIndex(
            (n, at) =>
              at > exited &&
              n.update.sessionUpdate === 'state_update' &&
              n.update.background?.length === 0
          )
          if (exited < 0 || emptied < 0) throw new Error('not stopped yet')
        },
        { timeout: 20_000, interval: 50 }
      )
      await expect(runtime.stopTask(terminalId)).rejects.toThrow()
    } finally {
      runtime.close()
      await pump
    }
  })
})

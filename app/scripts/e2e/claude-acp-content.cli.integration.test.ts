// 0351 AT-01 · R-01 — Claude 에이전트 포트가 대화 내용을 ACP v2 갱신으로 낸다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가). 실제 번들 CLI 와 이 파일의 가짜 Anthropic 끝점으로 하네스 프레임을 그대로 겪는다(0347 AT-01 의 끝점).
//
// 본 것: 본문 조각과 완성 메시지가 같은 messageId 로 이어지고, 도구 호출이 시작 → 완료로 갱신되며, 사용량이 끝 앞에
// 오고, API 재시도는 running 을 끊지 않는 notice 다. 모든 갱신은 채널 세션의 것이다(하위 에이전트 없음).
// ΔV1(D-016): 도구는 작업 폴더의 파일을 읽는 Read 다 — Linux 번들 CLI 는 Glob·Grep 을 내지 않는다.
// ΔV2(D-019): 임시 루트는 실경로다 — Windows 러너의 tmpdir() 는 8.3 별칭(RUNNER~1)이라 CLI 가 작업 폴더 밖 읽기로 거부한다.
// 0366 S-12(설계 턴): 어댑터 채널을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import { realpathSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../src/shared/acp/v2'
import {
  connectAcp,
  type AcpTestClient,
  type ConnectedTurn
} from '../../src/agent/adapters/common/acp-connection.testfixture'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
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
  root = realpathSync.native(await mkdtemp(join(tmpdir(), 'oo-0351-acp-')))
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

type Note = AcpUpdateSessionNotification | Parameters<NonNullable<AcpTestClient['extension']>>[0]

// 0360 S-12 정정(설계 턴): 수명 기계가 running 구간마다 구간 id 를 상태 갱신의 `_meta["com.orcinus-orca/segment"]` 로 싣는다
// (0360 D-006). 그 키의 뜻은 0360 ST-02(`acp-lifecycle.segment.test.ts`)가 보고, 이 시험은 적을 때 그 키만 떼고 그대로 판정한다.
function withoutSegment<T extends { update: object }>(note: T): T {
  const meta = (note.update as { _meta?: Record<string, unknown> })._meta
  if (!meta || !('com.orcinus-orca/segment' in meta)) return note
  const rest = { ...meta }
  delete rest['com.orcinus-orca/segment']
  const update: Record<string, unknown> = { ...note.update }
  if (Object.keys(rest).length > 0) update._meta = rest
  else delete update._meta
  return { ...note, update } as T
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
async function open(text: string, promptUuid: string, extra: Partial<TurnRequest> = {}) {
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
    ...extra
  }
  const prepared = await adapter.prepareTurn(request, AbortSignal.timeout(scaleMs(30_000)))
  const live: ConnectedTurn = connectAcp(adapter.sendMessage({ ...request, prepared }), {
    // 0352 ΔV: 설정 옵션 갱신(ADR-020)은 0352 시험이 본다 — 여기서는 내용·수명 갱신만 적는다.
    // 0362 S-12: 세션 확정(session_info_update)은 0362 IT-03 · IT-04 가 본다.
    update: (notification) => {
      const kind = notification.update.sessionUpdate
      if (kind !== 'config_option_update' && kind !== 'session_info_update')
        notes.push(withoutSegment(notification))
    },
    // 0363 S-12: 백그라운드 사실 · 원본 기록 확장 알림은 0363 IT-01 · AT-01 이 본다.
    extension: (notification) => {
      const kind: string = notification.update.sessionUpdate
      if (
        kind !== '_com.orcinus-orca/background_fact' &&
        kind !== '_com.orcinus-orca/provider_message'
      )
        notes.push(withoutSegment(notification))
    }
  })
  const pump = live.run()
  const until = async (): Promise<void> => {
    await vi.waitFor(
      () => {
        // 0368: 하위 세션의 idle 이 채널 세션의 idle 보다 먼저 온다 — 채널 세션(첫 갱신의 세션)의 idle 만 끝으로 본다.
        const last = notes.at(-1)
        if (
          last?.sessionId !== notes[0]?.sessionId ||
          last?.update.sessionUpdate !== 'state_update' ||
          last.update.state !== 'idle'
        )
          throw new Error(notes.map((note) => note.update.sessionUpdate).join(' | '))
      },
      { timeout: 60_000, interval: 50 }
    )
  }
  const done = async (): Promise<void> => {
    live.close()
    await pump.catch(() => undefined)
  }
  return { notes, until, done }
}

const kinds = (notes: Note[]): string[] => notes.map((note) => note.update.sessionUpdate)
const index = (notes: Note[], test: (note: Note) => boolean): number => notes.findIndex(test)

describe('0351 AT-01 Claude 에이전트 포트의 내용 갱신(번들 CLI)', () => {
  it('본문 조각·완성은 같은 messageId, 도구 호출은 시작 → 완료, 사용량은 끝 앞 — 모두 채널 세션의 갱신이다', async () => {
    const file = join(cwd, 'content.txt')
    await writeFile(file, 'content')
    replies = [
      { deltas: ['look', 'ing'], tool: { name: 'Read', input: { file_path: file } } },
      { deltas: ['do', 'ne'] }
    ]
    const prompt = '00000000-0000-4000-8000-000000000c01'
    const c = await open('content first', prompt)
    try {
      await c.until()
      const notes = c.notes
      const sessionId = notes[0]!.sessionId
      expect(new Set(notes.map((note) => note.sessionId))).toEqual(new Set([sessionId]))
      expect(notes[0]!.update).toEqual({ sessionUpdate: 'state_update', state: 'running' })
      expect(notes.at(-1)!.update).toEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'end_turn'
      })
      expect(kinds(notes).filter((kind) => kind === 'state_update')).toHaveLength(2)

      const messages = notes.flatMap((note) =>
        note.update.sessionUpdate === 'agent_message' ? [note.update] : []
      )
      expect(messages.map((message) => message.content)).toEqual([
        [{ type: 'text', text: 'looking' }],
        [{ type: 'text', text: 'done' }]
      ])
      expect(messages[0]!.messageId).not.toBe(messages[1]!.messageId)
      for (const message of messages) {
        const at = index(notes, (note) => note.update === message)
        const chunks = notes.flatMap((note, i) =>
          note.update.sessionUpdate === 'agent_message_chunk' &&
          note.update.messageId === message.messageId
            ? [i]
            : []
        )
        expect(chunks.length).toBeGreaterThan(0)
        expect(Math.max(...chunks)).toBeLessThan(at)
      }
      const inserted = index(
        notes,
        (note) => note.update.sessionUpdate === 'user_message' && note.update.messageId === prompt
      )
      expect(inserted).toBeGreaterThan(0)
      expect(inserted).toBeLessThan(
        index(notes, (note) => note.update.sessionUpdate === 'agent_message_chunk')
      )

      const tool = notes.flatMap((note) =>
        note.update.sessionUpdate === 'tool_call_update' ? [note.update] : []
      )
      expect(tool).toHaveLength(2)
      expect(tool[1]!.toolCallId).toBe(tool[0]!.toolCallId)
      expect(tool[0]).toMatchObject({
        name: 'Read',
        kind: 'read',
        status: 'in_progress',
        rawInput: { file_path: file }
      })
      expect(tool[1]!.status).toBe('completed')
      const toolStart = index(notes, (note) => note.update === tool[0])
      expect(toolStart).toBeGreaterThan(index(notes, (note) => note.update === messages[0]))
      expect(index(notes, (note) => note.update === tool[1])).toBeLessThan(
        index(notes, (note) => note.update === messages[1])
      )

      const usage = index(notes, (note) => note.update.sessionUpdate === 'usage_update')
      expect(usage).toBeGreaterThan(index(notes, (note) => note.update === messages[1]))
      expect(usage).toBe(notes.length - 2)
    } finally {
      await c.done()
    }
  })

  it('하위 에이전트 — 부모 도구 호출에 하위 세션을 소개한 뒤 하위 세션의 갱신이 오고, 채널 세션의 구간은 하나다', async () => {
    replies = [
      {
        deltas: ['delegating'],
        tool: {
          name: 'Agent',
          input: {
            description: 'Explore code',
            prompt: 'find it',
            subagent_type: 'general-purpose',
            run_in_background: false
          }
        }
      },
      { deltas: ['child ', 'text'] },
      { deltas: ['main done'] }
    ]
    // 이 CLI 의 기본 권한 모드는 자동 판정이라 가짜 모델로는 Agent 도구가 막힌다 — 기본 모드를 넘긴다(우회 아님).
    const c = await open('content subagent', '00000000-0000-4000-8000-000000000c03', {
      permissionMode: 'default'
    })
    try {
      await c.until()
      const notes = c.notes
      const main = notes[0]!.sessionId
      const agent = notes.find(
        (note) => note.update.sessionUpdate === 'tool_call_update' && note.update.name === 'Agent'
      )!.update as { toolCallId: string }
      const child = `subagent:${agent.toolCallId}`
      const announced = index(
        notes,
        (note) =>
          note.sessionId === main &&
          note.update.sessionUpdate === 'subagent_update' &&
          note.update.sessionId === child
      )
      expect(announced).toBeGreaterThan(0)
      expect(index(notes, (note) => note.sessionId === child)).toBeGreaterThan(announced)
      expect(notes).toContainEqual({
        sessionId: main,
        update: {
          sessionUpdate: 'tool_call_content_chunk',
          toolCallId: agent.toolCallId,
          content: { type: 'session', sessionId: child }
        }
      })
      const childText = notes.flatMap((note) =>
        note.sessionId === child && note.update.sessionUpdate === 'agent_message'
          ? (note.update.content ?? [])
          : []
      )
      expect(childText).toEqual([{ type: 'text', text: 'child text' }])
      const mainStates = notes.filter(
        (note) => note.sessionId === main && note.update.sessionUpdate === 'state_update'
      )
      expect(mainStates.map((note) => note.update)).toEqual([
        { sessionUpdate: 'state_update', state: 'running' },
        { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
      ])
      expect(notes).toContainEqual(
        expect.objectContaining({
          sessionId: main,
          update: expect.objectContaining({ toolCallId: agent.toolCallId, status: 'completed' })
        })
      )
    } finally {
      await c.done()
    }
  })

  it('API 재시도는 running 을 끊지 않는 notice 이고 그 응답의 본문보다 먼저 온다', async () => {
    replies = [{ status: 529, deltas: [] }, { deltas: ['after retry'] }]
    const c = await open('content retry', '00000000-0000-4000-8000-000000000c02')
    try {
      await c.until()
      const notes = c.notes
      const notice = index(notes, (note) => note.update.sessionUpdate === 'notice')
      expect(notice).toBeGreaterThan(0)
      expect(notes[notice]!.update).toMatchObject({
        severity: 'warning',
        title: expect.stringMatching(/^재시도 1\//)
      })
      expect(notice).toBeLessThan(
        index(notes, (note) => note.update.sessionUpdate === 'agent_message_chunk')
      )
      expect(kinds(notes).filter((kind) => kind === 'state_update')).toHaveLength(2)
    } finally {
      await c.done()
    }
  })
})

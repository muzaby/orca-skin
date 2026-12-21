// 0351 AT-02 · R-01 — OpenCode 에이전트 포트가 대화 내용을 ACP v2 갱신으로 낸다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가). 실제 OpenCode CLI(serve)와 이 파일의 가짜 OpenAI 호환 끝점(0348 AT-01 의 끝점)으로 본다.
// CLI 가 없는 환경(CI)은 건너뛰고 사용자 PC 의 게이트·검증에서 돈다.

import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../src/shared/acp/v2'
import type { AcpClientPort } from '../../src/agent/adapters/common/acp-port'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import type { LiveTurn } from '../../src/node/adapters/common/types'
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
type Note = AcpUpdateSessionNotification | Parameters<NonNullable<AcpClientPort['extension']>>[0]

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
function open(text: string) {
  const approve: NonNullable<TurnRequest['requestApproval']> = async () => ({ behavior: 'allow' })
  const adapter = new OpenCodeAdapter(pool!, fetch)
  const notes: Note[] = []
  const live: LiveTurn = adapter.sendMessage({
    sessionId: null,
    text,
    cwd,
    env,
    model: 'fixture/fixture-model',
    providerSettings,
    extensions: { skills: [] },
    requestApproval: approve,
    acpClient: {
      // 0352 ΔV: 설정 옵션 갱신(ADR-020)은 0352 시험이 본다 — 여기서는 내용·수명 갱신만 적는다.
      // 0362 S-12: 세션 확정(session_info_update)은 0362 IT-03 · IT-04 가 본다.
      update: (notification) => {
        const kind = notification.update.sessionUpdate
        if (kind !== 'config_option_update' && kind !== 'session_info_update')
          notes.push(withoutSegment(notification))
      },
      extension: (notification) => notes.push(withoutSegment(notification)),
      ...userAnswers(approve)
    } as TurnRequest['acpClient']
  } satisfies TurnRequest)
  const pump = (async () => {
    for await (const batch of live.eventBatches) void batch
  })()
  const until = async (): Promise<void> => {
    await vi.waitFor(
      () => {
        const last = notes.at(-1)?.update
        if (last?.sessionUpdate !== 'state_update' || last.state !== 'idle')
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

const index = (notes: Note[], test: (note: Note) => boolean): number => notes.findIndex(test)

describe.skipIf(!executable)('0351 AT-02 OpenCode 에이전트 포트의 내용 갱신(실제 CLI)', () => {
  it('본문 조각·완성은 같은 messageId, 도구 호출은 시작 → 완료 — 모두 채널 세션의 갱신이다', async () => {
    replies = [
      { pieces: ['look', 'ing'], tool: { name: 'glob', input: { pattern: '*.none' } } },
      { pieces: ['do', 'ne'] }
    ]
    const c = open('content first')
    try {
      await c.until()
      const notes = c.notes
      const sessionId = notes[0]!.sessionId
      expect(new Set(notes.map((note) => note.sessionId))).toEqual(new Set([sessionId]))
      expect(notes.at(-1)!.update).toEqual({
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'end_turn'
      })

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
      const inserted = index(notes, (note) => note.update.sessionUpdate === 'user_message')
      expect(inserted).toBeLessThan(
        index(notes, (note) => note.update.sessionUpdate === 'agent_message_chunk')
      )

      const tool = notes.flatMap((note) =>
        note.update.sessionUpdate === 'tool_call_update' ? [note.update] : []
      )
      expect(tool.length).toBeGreaterThanOrEqual(2)
      expect(new Set(tool.map((update) => update.toolCallId)).size).toBe(1)
      // 어댑터가 정한 도구 이름(Glob)이 name 이고, 하네스 원래 이름은 _meta 의 providerTool 이다.
      expect(tool[0]).toMatchObject({
        name: 'Glob',
        kind: 'search',
        status: 'in_progress',
        _meta: { 'com.orcinus-orca/providerTool': { name: 'glob' } }
      })
      expect(tool.at(-1)!.status).toBe('completed')
      expect(index(notes, (note) => note.update === tool.at(-1))).toBeLessThan(
        index(notes, (note) => note.update === messages[1])
      )
    } finally {
      await c.done()
    }
  })
})

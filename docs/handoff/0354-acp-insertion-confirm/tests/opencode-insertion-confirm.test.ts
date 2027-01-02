// 0354 AT-02 · R-01·R-02 — OpenCode: 사용자 메시지는 하네스가 그 메시지를 저장한(삽입) 자리에서 확정된다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// 실제 대기열 · 요청 조립 · 턴 조정자 · 처리기 · OpenCode 어댑터(흉내 HTTP 서버 — 받은 사용자 메시지를 실제처럼
// `message.updated` role user 로 알린다)로 새 세션의 첫 턴과, 채널을 내린 뒤 이월 배치 둘 + 새 입력을 보낸다. 배치마다
// 자기 사용자 메시지로 커밋되고(nativeMessageId = OpenCode 메시지 id), 커밋은 세션 확정 뒤 · 첫 모델 출력 앞이다. 서버가 저장을
// 알리지 않은 입력은 답이 와도 커밋하지 않는다 — 제출 직후가 아니라 삽입이 확정이다.
// 0364(S-12): 턴 이벤트는 옛 이벤트가 아니라 세션 이벤트다 — 실은 ACP 갱신의 이름으로 차례를 본다.

import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import type { ChildProcess, spawn } from 'node:child_process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SteerFlushBatch } from '../../adapters/common/turn'
import { createOpenCodeAdapter } from '../../adapters/opencode'
import { OpenCodeServerPool } from '../../adapters/opencode/v1/server'
import {
  assistantMessage,
  jsonResponse,
  openCodeEvent,
  textPart
} from '../../adapters/opencode/v1/adapter.testfixture'
import type { SessionPublisher } from '../../contracts/session-publisher'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { TurnCoordinator } from '../../features/chat/turn-coordinator'
import type { TurnPersistSink } from '../../features/chat/turn-sinks'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { buildTurnRequest } from './turn-request'

vi.mock('../../../node/infra/log', async () => import('../../../node/infra/log/registry'))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

const adapters: ReturnType<typeof createOpenCodeAdapter>[] = []
afterEach(() => {
  for (const adapter of adapters.splice(0)) adapter.close?.()
})

type Body = { messageID: string; noReply?: boolean; parts: unknown[] }

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness() {
  const messageIds: string[] = []
  // 이 본문의 메시지는 저장을 알리지 않는다(삽입 없음).
  const silent = (body: Body): boolean => JSON.stringify(body.parts).includes('삽입 없음')
  const encoder = new TextEncoder()
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined
  let streamClosed = false
  const emit = (event: ReturnType<typeof openCodeEvent>): void => {
    if (streamClosed || !stream) return
    stream.enqueue(
      encoder.encode(`data: ${JSON.stringify({ directory: 'C:/work', payload: event })}\n\n`)
    )
  }
  // 실제 서버처럼 받은 사용자 메시지를 저장하고 알린다 — 이것이 삽입이다(0347 표 M).
  const stored = (id: string): void =>
    emit(
      openCodeEvent('message.updated', {
        sessionID: 's1',
        info: { id, sessionID: 's1', role: 'user', time: { created: 100 } } as never
      })
    )
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === '/global/health') return jsonResponse({ healthy: true })
    if (path === '/config') return jsonResponse({})
    if (path === '/instance/dispose') return jsonResponse(true)
    if (path === '/command') return jsonResponse([])
    if (path === '/agent') return jsonResponse([{ name: 'build', mode: 'primary' }])
    if (path === '/provider')
      return jsonResponse({
        all: [{ id: 'fixture', models: { model: { id: 'model', variants: {} } } }],
        connected: ['fixture'],
        default: {}
      })
    if (path === '/session') return jsonResponse({ id: 's1' })
    if (path === '/global/event')
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            stream = controller
            streamClosed = false
            request.signal.addEventListener(
              'abort',
              () => {
                if (streamClosed) return
                streamClosed = true
                try {
                  controller.close()
                } catch {
                  // already closed
                }
              },
              { once: true }
            )
            emit(openCodeEvent('server.connected', {}))
          },
          cancel() {
            streamClosed = true
          }
        }),
        { headers: { 'content-type': 'text/event-stream' } }
      )
    if (path === '/session/s1/message' && request.method === 'POST') {
      const body = (await request.json()) as Body
      messageIds.push(body.messageID)
      stored(body.messageID)
      return jsonResponse({ info: { id: body.messageID }, parts: [] })
    }
    if (path === '/session/s1/prompt_async') {
      const body = (await request.json()) as Body
      messageIds.push(body.messageID)
      if (!silent(body)) stored(body.messageID)
      emit(
        openCodeEvent('message.updated', {
          sessionID: 's1',
          info: assistantMessage('s1', body.messageID, `assistant-${body.messageID}`)
        })
      )
      emit(
        openCodeEvent('message.part.updated', {
          sessionID: 's1',
          part: textPart('답', {
            id: `part-${body.messageID}`,
            messageID: `assistant-${body.messageID}`,
            time: { start: 1, end: 2 }
          }),
          time: 2
        })
      )
      emit(openCodeEvent('session.idle', { sessionID: 's1' }))
      return new Response(null, { status: 204 })
    }
    if (path.endsWith('/abort')) return jsonResponse(true)
    throw new Error(`Unexpected request: ${request.method} ${path}`)
  }
  const server = new OpenCodeServerPool({
    dataDirectory: 'unused',
    preferences: () => undefined,
    fetchImpl,
    executable: () => 'fixture',
    readVersion: async () => '1.19.0',
    allocatePort: async () => 49123,
    spawnProcess: (() => {
      const child = Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: vi.fn(() => true)
      })
      queueMicrotask(() =>
        child.stdout.emit(
          'data',
          Buffer.from('opencode server listening on http://127.0.0.1:49123\n')
        )
      )
      return child as unknown as ChildProcess
    }) as typeof spawn
  })
  const adapter = createOpenCodeAdapter({
    dataDirectory: 'unused',
    preferences: () => undefined,
    fetchImpl,
    server
  })
  adapters.push(adapter)
  const runtime = new SessionRuntime(adapter)
  const queue = new PendingMessageQueue()
  const timeline: string[] = []
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      if (input.route === 'turn') timeline.push(`event ${labelOf(input.event)}`)
    }
  }
  const persist: TurnPersistSink<ClientRef> = {
    persist: vi.fn(),
    commitUserMessage: (_turn, commit) => {
      timeline.push(`commit ${commit.text} ${String(commit.nativeMessageId)}`)
      return timeline.length
    },
    flushAskAnswers: vi.fn()
  }
  const coordinator = new TurnCoordinator({
    runtime,
    publisher,
    persist,
    activeTurns: { begin: vi.fn(), end: vi.fn(), confirm: vi.fn() },
    registry: {
      promote: (target: TurnContext<ClientRef>, sessionId: string) => {
        target.dbSessionId = sessionId
      }
    },
    classifyError: () => ({ category: 'stream_error', message: 'x', retryable: false }),
    backgroundTasks: new BackgroundTaskTracker(),
    pendingMessages: queue,
    persistResponseBoundaries: () => false
  })
  const turn = {
    owner: { id: 1 },
    controller: new AbortController(),
    queueKey: 'draft',
    titleAdapter: { id: 'opencode' },
    agentKind: 'code',
    openToolRuns: new Map(),
    askResolved: new Map(),
    askPendingIds: [],
    stoppedSubagents: new Set(),
    subagentTaskIds: new Map(),
    blockedSubagents: new Set()
  } as unknown as TurnContext<ClientRef>
  const reserve = (id: string, text: string): SteerFlushBatch => {
    const key = turn.dbSessionId ?? 'draft'
    queue.enqueue(key, { text }, Date.now(), id)
    return queue.reserveItem(key, id, 'chain')!
  }
  const send = async (main: SteerFlushBatch, preludes: SteerFlushBatch[] = []): Promise<void> => {
    const request = buildTurnRequest(
      {
        wc: {} as ClientRef,
        pendingMessages: queue,
        activity: { setWaitPhase: vi.fn() } as unknown as SessionActivityProjector,
        queueKey: 'draft',
        getActiveTurn: () => turn,
        getInitialBatches: () => [...preludes, main]
      },
      {
        sessionId: turn.dbSessionId ?? null,
        cwd: 'C:/work',
        model: 'fixture/model',
        extensions: { skills: [] },
        text: main.text,
        promptUuid: main.uuid,
        ...(preludes.length ? { preludes } : {})
      }
    )
    await coordinator.run(turn, request, { sharedPathProjectId: null })
  }
  return { runtime, queue, timeline, messageIds, reserve, send }
}

const MODEL_OUTPUT = new Set(['agent_message_chunk', 'agent_message', 'agent_thought'])
// 턴 이벤트가 실은 ACP 갱신의 이름(없으면 이벤트 종류).
const labelOf = (event: unknown): string => {
  const { type, acp } = event as { type: string; acp?: { sessionUpdate?: string } }
  return acp?.sessionUpdate ?? type
}
const firstOutput = (timeline: string[]): number =>
  timeline.findIndex((entry) => MODEL_OUTPUT.has(entry.replace('event ', '')))

describe('0354 AT-02 OpenCode 삽입 확정', () => {
  it('서버가 저장을 알리지 않은 입력은 답이 와도 커밋하지 않고 예약이 남는다', async () => {
    const h = harness()
    try {
      await h.send(h.reserve('b1', '첫 질문'))
      h.timeline.length = 0
      await h.send(h.reserve('b2', '삽입 없음'))
      expect(firstOutput(h.timeline)).toBeGreaterThanOrEqual(0)
      expect(h.timeline.filter((entry) => entry.startsWith('commit '))).toEqual([])
      expect(h.queue.counts('s1').deliveryPendingCount).toBe(1)
    } finally {
      h.runtime.close()
    }
  })

  it('새 세션의 첫 턴 — 사용자 메시지는 세션 확정 뒤 · 첫 모델 출력 앞에서 OpenCode 메시지 id 로 커밋된다', async () => {
    const h = harness()
    try {
      await h.send(h.reserve('b1', '첫 질문'))
      const commits = h.timeline.filter((entry) => entry.startsWith('commit '))
      expect(commits).toEqual([`commit 첫 질문 ${h.messageIds[0]}`])
      const commit = h.timeline.indexOf(commits[0])
      expect(commit).toBeGreaterThan(h.timeline.indexOf('event session_info_update'))
      expect(commit).toBeLessThan(firstOutput(h.timeline))
      expect(h.queue.counts('s1').deliveryPendingCount).toBe(0)
    } finally {
      h.runtime.close()
    }
  })

  it('이월 배치 둘 + 새 입력 — 배치마다 자기 메시지 id 로 차례대로 커밋되고, 모두 첫 모델 출력 앞이다', async () => {
    const h = harness()
    try {
      await h.send(h.reserve('b1', '첫 질문'))
      h.runtime.teardownChannel()
      h.timeline.length = 0
      h.messageIds.length = 0
      const carried = h.reserve('c1', '이월 하나')
      const held = h.reserve('c2', '이월 둘')
      const main = h.reserve('c3', '본 입력')
      await h.send(main, [carried, held])
      const commits = h.timeline.filter((entry) => entry.startsWith('commit '))
      expect(commits).toEqual([
        `commit 이월 하나 ${h.messageIds[0]}`,
        `commit 이월 둘 ${h.messageIds[1]}`,
        `commit 본 입력 ${h.messageIds[2]}`
      ])
      expect(h.timeline.indexOf(commits[2])).toBeLessThan(firstOutput(h.timeline))
      expect(h.queue.counts('s1').deliveryPendingCount).toBe(0)
    } finally {
      h.runtime.close()
    }
  })
})

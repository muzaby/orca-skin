// 0353 AT-02 · R-01·R-02·R-03 — OpenCode: 모든 입력이 포트 prompt 로 가도 하네스 입력은 지금과 같다(보호 시험 · 설계
// 턴 작성, 구현자 수정 불가).
//
// 실제 대기열 · 요청 조립 · 처리기 · OpenCode 어댑터(흉내 HTTP 서버)로 같은 차례의 턴을 두 번 보낸다 — 포트 길과 지금 길
// (포트 prompt 를 알리지 않는 같은 어댑터). 첫 턴(첨부)과 이어지는 턴의 `prompt_async` 본문이 같다. 이월 프렐류드는
// 포트 길에서 배치마다 자기 사용자 메시지다(D-006) — 본 프롬프트보다 앞 id 로 응답 없이(`noReply`) 저장되고, 응답은
// 하나이며, 확정 신호는 배치마다 자기 메시지 id 로 온다. 첫 prompt 의 HTTP 거부는 지금처럼 실패를 실은 응답의 끝으로 끝나고,
// 이어지는 턴의 HTTP 거부는 지금처럼 그 턴의 오류다(같은 오류 · 다음 입력은 새 채널).
// 0364(S-12): 처리기 출력은 옛 이벤트가 아니라 세션 이벤트와 처리기 사실(확정 신호 `processor.inserted`)이다.
// 0366 S-12(설계 턴): 거부는 SDK 연결을 건너 코드 · 메시지 · 데이터로 온다(ADR-030) — 오류 클래스 대신 메시지와 사용자가 볼
// 분류를 옛 길과 견준다. 그 밖의 판정은 그대로다.

import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import type { ChildProcess, spawn } from 'node:child_process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { ClassifiedError } from '../../../shared/ipc'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import type { SteerFlushBatch, TurnRequest } from '../../adapters/common/turn'
import { createOpenCodeAdapter } from '../../adapters/opencode'
import { OpenCodeServerPool } from '../../adapters/opencode/v1/server'
import {
  assistantMessage,
  jsonResponse,
  openCodeEvent,
  textPart
} from '../../adapters/opencode/v1/adapter.testfixture'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { buildTurnRequest } from './turn-request'

vi.mock('../../../node/infra/log', async () => import('../../../node/infra/log/registry'))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

const adapters: ReturnType<typeof createOpenCodeAdapter>[] = []
afterEach(() => {
  for (const adapter of adapters.splice(0)) adapter.close?.()
})

type RuntimeEvent = {
  type: string
  acp?: AcpSessionUpdate
  uuid?: string
  nativeMessageId?: string
}
type Body = { messageID: string; noReply?: boolean; parts: unknown[]; [key: string]: unknown }

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function lane(port: boolean) {
  const queue = new PendingMessageQueue()
  const asyncBodies: Body[] = []
  const quietBodies: Body[] = []
  const submittedAtPrompt: boolean[] = []
  let rejectFrom = Infinity
  const encoder = new TextEncoder()
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined
  let streamClosed = false
  const emit = (event: ReturnType<typeof openCodeEvent>): void => {
    if (streamClosed || !stream) return
    stream.enqueue(
      encoder.encode(`data: ${JSON.stringify({ directory: 'C:/work', payload: event })}\n\n`)
    )
  }
  // 실제 서버처럼 받은 사용자 메시지를 저장하고 알린다 — 삽입(0347 표 M). 0354 부터 확정 신호가 이 삽입에서 나온다.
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
      quietBodies.push((await request.json()) as Body)
      stored(quietBodies.at(-1)!.messageID)
      return jsonResponse({ info: { id: quietBodies.at(-1)!.messageID }, parts: [] })
    }
    if (path === '/session/s1/prompt_async') {
      submittedAtPrompt.push(queue.hasSubmitted('s1'))
      const body = (await request.json()) as Body
      asyncBodies.push(body)
      if (asyncBodies.length >= rejectFrom)
        return jsonResponse({ message: 'Rejected fixture prompt' }, 400)
      stored(body.messageID)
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
  // 옛 입력 길 — `acpPrompt` 를 알리지 않는 같은 어댑터(처리기가 아직 지키는 길 · 0366 비범위).
  if (!port) (adapter as { acpPrompt?: true }).acpPrompt = undefined
  const opens: TurnRequest[] = []
  const sendMessage = adapter.sendMessage.bind(adapter)
  adapter.sendMessage = (request) => {
    opens.push(request)
    return sendMessage(request)
  }
  const runtime = new SessionRuntime(adapter)
  const reserve = (
    id: string,
    payload: Parameters<PendingMessageQueue['enqueue']>[1]
  ): SteerFlushBatch => {
    queue.enqueue('s1', payload, Date.now(), id)
    return queue.reserveItem('s1', id, 'chain')!
  }
  const request = (main: SteerFlushBatch, preludes: SteerFlushBatch[] = []): TurnRequest => {
    const turn = { dbSessionId: 's1' } as TurnContext<ClientRef>
    return buildTurnRequest(
      {
        wc: {} as ClientRef,
        pendingMessages: queue,
        activity: {} as SessionActivityProjector,
        queueKey: 's1',
        getActiveTurn: () => turn,
        getInitialBatches: () => [...preludes, main]
      },
      {
        sessionId: 's1',
        cwd: 'C:/work',
        model: 'fixture/model',
        extensions: { skills: [] },
        text: main.text,
        promptUuid: main.uuid,
        ...(main.attachmentTexts ? { attachmentTexts: main.attachmentTexts } : {}),
        ...(main.attachmentImages ? { attachmentImages: main.attachmentImages } : {}),
        ...(preludes.length ? { preludes } : {})
      }
    )
  }
  const send = async (req: TurnRequest): Promise<RuntimeEvent[]> => {
    const events: RuntimeEvent[] = []
    for await (const event of runtime.send(req) as AsyncIterable<unknown>)
      events.push(event as RuntimeEvent)
    return events
  }
  return {
    adapter,
    runtime,
    queue,
    opens,
    asyncBodies,
    quietBodies,
    submittedAtPrompt,
    reserve,
    request,
    send,
    rejectFrom: (count: number) => {
      rejectFrom = count
    }
  }
}

const image = {
  id: 'img-1',
  name: 'shot.png',
  mimeType: 'image/png',
  data: 'AAAA',
  sourceKind: 'clipboard' as const
}
const textFile = {
  id: 'att-1',
  name: 'build.log',
  mimeType: 'text/plain',
  sizeBytes: 10,
  sourceKind: 'dialog' as const,
  path: join(tmpdir(), 'oo-0353', 'build.log')
}
const withoutId = (body: Body): Omit<Body, 'messageID'> => {
  const rest: Partial<Body> = { ...body }
  delete rest.messageID
  return rest as Omit<Body, 'messageID'>
}

describe('0353 AT-02 OpenCode 포트 prompt', () => {
  it('첫 턴(첨부)과 이어지는 턴의 prompt_async 본문은 지금 길과 같고, 보낸 순간 전달됨이다', async () => {
    const run = async (port: boolean): Promise<ReturnType<typeof lane>> => {
      const l = lane(port)
      try {
        const first = l.reserve('b1', {
          text: '빌드 로그',
          attachmentTexts: [textFile],
          attachmentImages: [image]
        })
        await l.send(l.request(first))
        const second = l.reserve('b2', { text: '이어서', attachmentImages: [image] })
        await l.send(l.request(second))
      } finally {
        l.runtime.close()
      }
      return l
    }
    const port = await run(true)
    const legacy = await run(false)
    expect(port.opens.map((open) => open.openOnly)).toEqual([true])
    expect(legacy.opens.map((open) => open.openOnly)).toEqual([undefined])
    expect(port.asyncBodies).toHaveLength(2)
    expect(port.asyncBodies.map(withoutId)).toEqual(legacy.asyncBodies.map(withoutId))
    expect(port.quietBodies).toEqual([])
    expect(port.submittedAtPrompt).toEqual([true, true])
  })

  it('이월 프렐류드는 배치마다 자기 메시지(본 프롬프트보다 앞 id · 응답 없이)이고, 응답은 하나이며 확정 신호는 배치마다 온다', async () => {
    const l = lane(true)
    try {
      const carried = l.reserve('c1', { text: '이월 하나', attachmentImages: [image] })
      const held = l.reserve('c2', { text: '이월 둘' })
      const main = l.reserve('c3', { text: '본 입력' })
      const events = await l.send(l.request(main, [carried, held]))
      expect(l.quietBodies.map((body) => [body.noReply, body.parts])).toEqual([
        [
          true,
          [
            { type: 'text', text: '이월 하나' },
            {
              type: 'file',
              mime: 'image/png',
              filename: 'shot.png',
              url: 'data:image/png;base64,AAAA'
            }
          ]
        ],
        [true, [{ type: 'text', text: '이월 둘' }]]
      ])
      expect(l.asyncBodies).toHaveLength(1)
      expect(l.asyncBodies[0].parts).toEqual([{ type: 'text', text: '본 입력' }])
      const ids = [...l.quietBodies.map((body) => body.messageID), l.asyncBodies[0].messageID]
      expect([...ids].sort()).toEqual(ids)
      expect(new Set(ids).size).toBe(3)
      const confirmed = events.flatMap((event) =>
        event.type === 'processor.inserted' ? [[event.uuid, event.nativeMessageId]] : []
      )
      expect(confirmed).toEqual([
        ['c1', ids[0]],
        ['c2', ids[1]],
        ['c3', ids[2]]
      ])
      expect(
        events.filter(({ acp }) => acp?.sessionUpdate === 'state_update' && acp.state === 'idle')
      ).toHaveLength(1)
    } finally {
      l.runtime.close()
    }
  })

  it('첫 prompt 의 HTTP 거부는 지금처럼 그 실패를 실은 응답의 끝으로 끝나고 전달됨은 한 번이다', async () => {
    const l = lane(true)
    l.rejectFrom(1)
    const commit = vi.spyOn(l.queue, 'commitMany')
    try {
      const events = await l.send(l.request(l.reserve('d1', { text: 'Hello' })))
      expect(commit).toHaveBeenCalledOnce()
      expect(events.map(({ acp }) => acp?.sessionUpdate)).toEqual([
        'config_option_update',
        'session_info_update',
        'state_update'
      ])
      expect(events[2].acp).toMatchObject({
        state: 'idle',
        _meta: { 'com.orcinus-orca/error': { message: expect.any(String), provider: 'opencode' } }
      })
    } finally {
      l.runtime.close()
    }
  })

  it('이어지는 턴의 HTTP 거부는 지금처럼 그 턴의 오류이고, 다음 입력은 새 채널로 간다', async () => {
    const run = async (
      port: boolean
    ): Promise<{ failure: unknown; classified: ClassifiedError; opens: number }> => {
      const l = lane(port)
      l.rejectFrom(2)
      try {
        await l.send(l.request(l.reserve('e1', { text: '첫' })))
        const failure = await l
          .send(l.request(l.reserve('e2', { text: '둘째' })))
          .then(() => undefined)
          .catch((error: unknown) => error)
        l.rejectFrom(Infinity)
        await l.send(l.request(l.reserve('e3', { text: '셋째' })))
        return {
          failure,
          classified: l.adapter.classifyError(failure, 'sendMessage'),
          opens: l.opens.length
        }
      } finally {
        l.runtime.close()
      }
    }
    const port = await run(true)
    const legacy = await run(false)
    // 지금 길과 같은 오류다(HTTP 거부 뒤 채널을 은퇴시키며 그 턴의 제출이 끊긴다).
    expect(port.failure).toBeInstanceOf(Error)
    expect(legacy.failure).toBeInstanceOf(Error)
    expect((port.failure as Error).message).toBe((legacy.failure as Error).message)
    // 사용자가 볼 분류 — 어댑터가 원 오류로 만들어 거부 데이터에 싣는다.
    expect((port.failure as { data?: Record<string, unknown> }).data).toMatchObject({
      'com.orcinus-orca/error': {
        category: legacy.classified.category,
        message: legacy.classified.message,
        retryable: legacy.classified.retryable
      }
    })
    expect(port.opens).toBe(2)
    expect(legacy.opens).toBe(2)
  })
})

// 0363 IT-03 · AR-04 — 보존 뒤 복구로 네이티브 id 가 Orcinus orca 세션 id 와 다르면, OpenCode 어댑터가 내는 백그라운드 사실
// 알림은 알림 세션과 사실의 세션이 함께 Orcinus orca 세션 id 다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 채널이 네이티브 id 로 낸 사실은 처리기에 Orcinus orca 세션의 사실로 닿는다(0363 D-042). 다른 세션의 알림은 그대로 온다
// (0348 목록 C 와 같은 규칙). 서버는 흉내이고 어댑터와 채널은 실제 것이다.
// 0366(S-12): 채널을 SDK 로 연결한다 — 채널에 넘긴 client 를 들여다보지 않고 연결로 온 알림을 본다.
import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import { connectAcp } from '../../common/acp-connection.testfixture'
import { OpenCodeAdapter } from './adapter'
import { assistantMessage, jsonResponse, openCodeEvent as event } from './adapter.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

const FACT = '_com.orcinus-orca/background_fact'
const NATIVE = 'ses_native'
type Json = Record<string, unknown>
type Note = { sessionId: string; update: Json & { sessionUpdate: string } }

/** 이벤트 줄과 `prompt_async` 만 흉내 낸 OpenCode 서버. */
function server(): { fetchImpl: typeof fetch; emit(value: Event): void; prompts: string[] } {
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined
  const prompts: string[] = []
  const emit = (value: Event): void =>
    stream?.enqueue(
      new TextEncoder().encode(
        `data: ${JSON.stringify({ directory: 'C:/work', payload: value })}\n\n`
      )
    )
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (path === '/global/event')
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            stream = controller
            emit(event('server.connected', {}))
          },
          cancel() {
            stream = undefined
          }
        }),
        { headers: { 'content-type': 'text/event-stream' } }
      )
    if (path === `/session/${NATIVE}/prompt_async`) {
      prompts.push(((await request.json()) as { messageID: string }).messageID)
      return new Response(null, { status: 204 })
    }
    if (path.endsWith('/abort')) return jsonResponse(true)
    if (path === '/provider') return jsonResponse({ all: [], connected: [], default: {} })
    if (path === '/agent' || path === '/command' || path === '/skill') return jsonResponse([])
    return jsonResponse({})
  }
  return { fetchImpl, emit, prompts }
}

describe('0363 IT-03 OpenCode 복구 세션의 백그라운드 사실', () => {
  it('네이티브 id 의 사실 알림은 알림 세션과 사실 세션이 함께 Orcinus orca 세션 id 이고, 하위 세션의 알림은 그대로다', async () => {
    const { fetchImpl, emit, prompts } = server()
    const notes: Note[] = []
    const live = connectAcp(
      new OpenCodeAdapter(
        {
          retireAll: () => undefined,
          listModels: async () => [],
          acquire: async () => ({ url: 'http://fixture.test', headers: {} }),
          installed: async () => ({ installed: true, version: '1.19.0' }),
          close: () => undefined
        },
        fetchImpl
      ).sendMessage({
        sessionId: 'orcinus-orca-s1',
        nativeSessionId: NATIVE,
        cwd: 'C:/work',
        text: 'x',
        extensions: { skills: [] }
      }),
      {
        update: (note) => notes.push(structuredClone(note) as never),
        extension: (note) => notes.push(structuredClone(note) as never)
      }
    )
    const running = live.run()
    try {
      await vi.waitFor(() => expect(prompts).toHaveLength(1))
      const native = (info: Json): Event =>
        event('message.updated', { sessionID: info.sessionID, info } as never)
      emit(native({ id: prompts[0], sessionID: NATIVE, role: 'user', time: { created: 1 } }))
      emit(event('session.status', { sessionID: NATIVE, status: { type: 'busy' } } as never))
      emit(native(assistantMessage(NATIVE, prompts[0], 'a1') as never))
      emit(
        event('message.part.updated', {
          sessionID: NATIVE,
          part: {
            id: 'task-1',
            sessionID: NATIVE,
            messageID: 'a1',
            type: 'tool',
            callID: 'call-task',
            tool: 'task',
            state: {
              status: 'completed',
              input: { description: 'Inspect files', subagent_type: 'explore' },
              output: 'Launched',
              title: 'Task',
              metadata: { sessionId: 'ses_bg', jobId: 'job', background: true },
              time: { start: 1, end: 2 }
            }
          }
        } as never)
      )
      // 하위 세션이 낸 글 — 그 하위 세션의 알림이다.
      emit(native(assistantMessage('ses_bg', 'u-bg', 'a-bg') as never))
      emit(
        event('message.part.updated', {
          sessionID: 'ses_bg',
          part: {
            id: 'p-bg',
            sessionID: 'ses_bg',
            messageID: 'a-bg',
            type: 'text',
            text: '하위 글',
            time: { start: 1, end: 2 }
          }
        } as never)
      )
      const from = (sessionId: string): Note[] => notes.filter((n) => n.sessionId === sessionId)
      await vi.waitFor(() => expect(from('subagent:call-task').length).toBeGreaterThan(0))
      const facts = notes.filter((note) => note.update.sessionUpdate === FACT)
      expect(
        facts.map((note) => [
          note.sessionId,
          (note.update.fact as Json).sessionId,
          (note.update.fact as Json).type
        ])
      ).toEqual([
        ['orcinus-orca-s1', 'orcinus-orca-s1', 'background.task'],
        ['orcinus-orca-s1', 'orcinus-orca-s1', 'background.call']
      ])
      expect(from(NATIVE)).toEqual([])
    } finally {
      live.close()
      await running
    }
  })
})

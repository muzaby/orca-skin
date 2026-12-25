// 0366 IT-03 · AR-03 — OpenCode 채널은 SDK 연결의 요청에 하네스의 결과로 답한다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 앞 보호 시험(0353 · 0355 · 0357 · 0364)이 덮는 모양 · 능력 · 실행은 다시 재지 않는다.
// - 닫기: `session/close` 의 답은 채널이 닫으며 낸 갱신 뒤에 온다.
// - 넘기지 못한 입력: 서버가 거부한 이어지는 입력은 채널을 닫은 다음 거부한다 — 하던 응답의 끝이 거부보다 먼저 닿는다. 거부는
//   어댑터의 분류를 싣고, 공급자가 준 원문은 싣지 않는다.
// - 승인: 중단한 뒤 닿은 권한 요청은 사용자에게 묻지 않는다.
// - 복구: 보존 뒤 복구로 네이티브 id 가 Orcinus orca 세션 id 와 다르면, 권한 · 질문 요청의 세션도 Orcinus orca 세션 id 다.

import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type {
  AcpCreateElicitationRequest,
  AcpRequestPermissionRequest,
  AcpSessionUpdate
} from '../../../../shared/acp/v2'
import { connectAcp, type AcpTestClient } from '../../common/acp-connection.testfixture'
import { acpPromptRequest } from '../../common/acp-prompt'
import type { TurnRequest } from '../../common/turn'
import { OpenCodeAdapter } from './adapter'
import { jsonResponse, openCodeEvent as event } from './adapter.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

const NATIVE = 'ses_native'
type Json = Record<string, unknown>

const label = (update: AcpSessionUpdate): string =>
  update.sessionUpdate === 'state_update'
    ? `${update.state}${update.state === 'idle' ? `(${update.stopReason ?? '-'})` : ''}`
    : update.sessionUpdate

/** 이벤트 줄 · prompt · 권한 · 질문 답만 흉내 낸 OpenCode 서버에 이은 실제 어댑터. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function open(options: { client?: Partial<AcpTestClient>; request?: Partial<TurnRequest> } = {}) {
  let stream: ReadableStreamDefaultController<Uint8Array> | undefined
  let reject = false
  const prompts: string[] = []
  const answers: { path: string; body: Json }[] = []
  const log: string[] = []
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
    if (path.endsWith('/prompt_async')) {
      if (reject) return jsonResponse({ message: '공급자 원문 sk-live-secret' }, 400)
      const { messageID } = (await request.json()) as { messageID: string }
      prompts.push(messageID)
      const sessionID = path.split('/')[2]
      emit(
        event('message.updated', {
          sessionID,
          info: { id: messageID, sessionID, role: 'user', time: { created: 1 } }
        } as never)
      )
      emit(event('session.status', { sessionID, status: { type: 'busy' } } as never))
      return new Response(null, { status: 204 })
    }
    if (/^\/(permission|question)\//.test(path)) {
      answers.push({ path, body: (await request.json().catch(() => ({}))) as Json })
      return jsonResponse(true)
    }
    if (path.endsWith('/abort')) return jsonResponse(true)
    if (path === '/provider') return jsonResponse({ all: [], connected: [], default: {} })
    if (path === '/agent' || path === '/command' || path === '/skill') return jsonResponse([])
    return jsonResponse({})
  }
  const adapter = new OpenCodeAdapter(
    {
      retireAll: () => undefined,
      listModels: async () => [],
      acquire: async () => ({ url: 'http://fixture.test', headers: {} }),
      installed: async () => ({ installed: true, version: '1.19.0' }),
      close: () => undefined
    },
    fetchImpl
  )
  const live = connectAcp(
    adapter.sendMessage({
      sessionId: 's1',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] },
      openOnly: true,
      ...options.request
    }),
    { update: ({ update }) => void log.push(label(update)), ...options.client }
  )
  void live.run().catch(() => undefined)
  const started = async (sessionId = 's1'): Promise<void> => {
    void live.acp
      .prompt(acpPromptRequest(sessionId, { text: '첫 입력' }, 'k-1'))
      .catch(() => undefined)
    await vi.waitFor(() => expect(log).toContain('running'))
  }
  return {
    live,
    log,
    emit,
    answers,
    started,
    rejectNext: () => {
      reject = true
    }
  }
}

const asked = (id: string, sessionID: string): Event =>
  event('permission.asked', {
    id,
    sessionID,
    permission: 'bash',
    patterns: ['ls'],
    metadata: { command: 'ls' },
    always: []
  } as never)
const question = (id: string, sessionID: string): Event =>
  event('question.asked', {
    id,
    sessionID,
    questions: [
      { question: '고를까요?', header: '선택', options: [{ label: '예', description: '진행' }] }
    ]
  } as never)

describe('0366 IT-03 OpenCode 채널의 답', () => {
  it('session/close 의 답은 닫으며 낸 하던 응답의 끝 뒤에 온다', async () => {
    const h = open()
    await h.started()
    h.log.length = 0
    await h.live.acp.close()
    expect(h.log).toEqual(['idle(cancelled)'])
  })

  it('서버가 거부한 이어지는 입력 — 하던 응답의 끝이 먼저 닿고, 거부는 분류를 싣되 공급자의 원문은 싣지 않는다', async () => {
    const h = open()
    await h.started()
    h.log.length = 0
    h.rejectNext()
    const rejected = await h.live.acp
      .prompt(acpPromptRequest('s1', { text: '둘째 입력' }, 'k-2'))
      .catch((error: unknown) => {
        h.log.push('거부')
        return error
      })
    expect(h.log).toEqual(['idle(cancelled)', '거부'])
    expect(rejected).toMatchObject({
      data: {
        'com.orcinus-orca/unsent': 'failed',
        'com.orcinus-orca/error': { message: expect.any(String), provider: 'opencode' }
      }
    })
    const { code, message, data } = rejected as { code: number; message: string; data: unknown }
    expect(JSON.stringify({ code, message, data })).not.toContain('sk-live-secret')
  })
})

describe('0366 IT-03 OpenCode 의 사용자 응답 요청', () => {
  it('중단한 뒤 닿은 권한 요청은 묻지 않는다', async () => {
    let asks = 0
    const h = open({
      client: {
        requestPermission: async () => {
          asks++
          return { outcome: { outcome: 'selected', optionId: 'allow_once' } }
        }
      }
    })
    await h.started()
    h.emit(asked('per_1', 's1'))
    await vi.waitFor(() => expect(h.answers).toHaveLength(1))
    await h.live.acp.cancel({ sessionId: 's1' })
    h.emit(asked('per_2', 's1'))
    h.emit(event('session.idle', { sessionID: 's1' }))
    await vi.waitFor(() => expect(h.log).toContain('idle(cancelled)'))
    await h.live.acp.settled()
    expect(asks).toBe(1)
    h.live.close()
  })

  it('네이티브 세션의 권한 · 질문은 Orcinus orca 세션 id 로 묻고, 답은 하네스의 그 요청에 간다', async () => {
    const sessions: string[] = []
    const h = open({
      request: { sessionId: 'orcinus-orca-s1', nativeSessionId: NATIVE },
      client: {
        requestPermission: async (request: AcpRequestPermissionRequest) => {
          sessions.push(`권한 ${request.sessionId}`)
          return { outcome: { outcome: 'selected', optionId: 'allow_once' } }
        },
        createElicitation: async (request: AcpCreateElicitationRequest) => {
          sessions.push(`질문 ${(request as { sessionId?: string }).sessionId}`)
          return { action: 'decline' }
        }
      }
    })
    await h.started('orcinus-orca-s1')
    h.emit(asked('per_1', NATIVE))
    h.emit(question('que_1', NATIVE))
    await vi.waitFor(() => expect(h.answers).toHaveLength(2))
    expect(sessions).toEqual(['권한 orcinus-orca-s1', '질문 orcinus-orca-s1'])
    expect(h.answers.map(({ path }) => path).sort()).toEqual([
      '/permission/per_1/reply',
      '/question/que_1/reject'
    ])
    expect(h.answers.find(({ path }) => path.startsWith('/permission'))!.body).toMatchObject({
      reply: 'once'
    })
    h.live.close()
  })
})

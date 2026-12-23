// 0355 IT-02 · AR-02 — OpenCode 채널은 권한·질문 요청을 ACP 요청으로 처리기 client 에 내고, 응답을 OpenCode 답으로
// 돌려준다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `permission.asked` 는 `session/request_permission`(제목 = 도구 이름 · subject = 그 도구 호출, 내용 갱신과 같은 id),
// `question.asked` 는 `elicitation/create`(form)다(design §6 · ADR-023). 고른 선택지 → `permission.reply`(once · always ·
// reject), 받은 답 → `question.reply`, 거절 → `question.reject`. root 요청이 나가 있는 동안만 채널 세션이 requires_action 이고,
// 하위 세션의 요청은 그 작업을 띄운 task 도구의 하위 세션 `subagent:<도구 id>` 로 간다. 자동 수락 · 묻는 메서드가 없는
// client 에는 묻지 않는다.
// 0366 S-12(설계 턴): 채널의 갱신을 SDK 연결의 client 로 받는다(ADR-030) — 판정은 그대로다.

import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type {
  AcpCreateElicitationRequest,
  AcpRequestPermissionRequest,
  AcpSessionUpdate
} from '../../../../shared/acp/v2'
import type { LiveTurn } from '../../../../node/adapters/common/types'
import type { TurnRequest } from '../../common/turn'
import { assistantMessage, openCodeEvent as event } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'
import { connectAcp } from '../../common/acp-connection.testfixture'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

const waitState = (fn: () => void): Promise<void> => vi.waitFor(fn, { interval: 2 })

function eventQueue(): { push(value: Event): void; iterator: AsyncIterableIterator<Event> } {
  const items: Event[] = []
  let wake: (() => void) | undefined
  return {
    push(value) {
      items.push(value)
      const w = wake
      wake = undefined
      w?.()
    },
    iterator: {
      async next(): Promise<IteratorResult<Event>> {
        while (items.length === 0) await new Promise<void>((resolve) => (wake = resolve))
        return { done: false, value: items.shift()! }
      },
      async return(): Promise<IteratorResult<Event>> {
        return { done: true, value: undefined }
      },
      [Symbol.asyncIterator]() {
        return this
      }
    }
  }
}

type Sent =
  | { method: 'session/request_permission'; params: AcpRequestPermissionRequest }
  | { method: 'elicitation/create'; params: AcpCreateElicitationRequest }

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function harness(
  options: {
    permission?: boolean
    elicitation?: boolean
    preferences?: () => { autoApprovePermissions?: boolean } | undefined
  } = {}
) {
  const queue = eventQueue()
  const updates: { sessionId: string; update: AcpSessionUpdate }[] = []
  const sent: Sent[] = []
  const replies: ((value: unknown) => void)[] = []
  const pending = (): Promise<never> => new Promise((resolve) => replies.push(resolve as never))
  const promptAsync = vi.fn(async () => ({}))
  const permissionReply = vi.fn(async () => ({}))
  const questionReply = vi.fn(async () => ({}))
  const questionReject = vi.fn(async () => ({}))
  const connection = {
    client: {
      session: {
        promptAsync,
        abort: vi.fn(async () => ({})),
        create: vi.fn(async () => ({ data: { id: 's1' } }))
      },
      permission: { reply: permissionReply },
      question: { reply: questionReply, reject: questionReject }
    },
    prepare: async () => undefined,
    commands: async () => [],
    agents: async () => [],
    models: async () => [],
    mcp: async () => [],
    events: () => queue.iterator,
    mcpControl: {
      submit: async (_signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) =>
        dispatch([]),
      observeActivity: () => () => undefined,
      resourceActivityChanged: () => undefined,
      knownServers: () => []
    }
  } as unknown as OpenCodeClientLease
  const req = {
    sessionId: 's1',
    cwd: 'C:/work',
    text: 'initial',
    extensions: { skills: [] }
  } as unknown as TurnRequest
  queue.push(event('server.connected', {}))
  const live: LiveTurn = connectAcp(
    openCodeChannel(req, async () => connection, undefined, options.preferences as never),
    {
      update: (note: { sessionId: string; update: AcpSessionUpdate }) => updates.push(note),
      ...(options.permission === false
        ? {}
        : {
            requestPermission: (params: AcpRequestPermissionRequest) => {
              sent.push({ method: 'session/request_permission', params })
              return pending()
            }
          }),
      ...(options.elicitation === false
        ? {}
        : {
            createElicitation: (params: AcpCreateElicitationRequest) => {
              sent.push({ method: 'elicitation/create', params })
              return pending()
            }
          })
    }
  )
  void live.run().catch(() => undefined)
  const prompt = { id: '' }
  return {
    queue,
    sent,
    prompt,
    permissionReply,
    questionReply,
    questionReject,
    states: (): string[] =>
      updates.flatMap((note) =>
        note.sessionId === 's1' && note.update.sessionUpdate === 'state_update'
          ? [note.update.state]
          : []
      ),
    async started(): Promise<void> {
      await waitState(() => expect(promptAsync).toHaveBeenCalled())
      const { messageID } = (promptAsync.mock.calls[0] as unknown as [{ messageID: string }])[0]
      prompt.id = messageID
      queue.push(
        event('message.updated', {
          sessionID: 's1',
          info: { id: messageID, sessionID: 's1', role: 'user', time: { created: 1 } }
        } as never)
      )
      queue.push(event('session.status', { sessionID: 's1', status: { type: 'busy' } } as never))
      await waitState(() => expect(this.states()).toContain('running'))
    },
    choose(kind: string): void {
      const last = sent.at(-1)!.params as AcpRequestPermissionRequest
      const optionId = last.options.find((option) => option.kind === kind)!.optionId
      replies.shift()!({ outcome: { outcome: 'selected', optionId } })
    },
    reply(value: unknown): void {
      replies.shift()!(value)
    }
  }
}

const permission = (id: string, sessionID = 's1', callID?: string): Event =>
  event('permission.asked', {
    id,
    sessionID,
    permission: 'write',
    patterns: ['a.ts'],
    metadata: { filepath: 'a.ts' },
    always: [],
    ...(callID ? { tool: { messageID: 'a1', callID } } : {})
  } as never)
const question = (id: string, tool = true): Event =>
  event('question.asked', {
    id,
    sessionID: 's1',
    ...(tool ? { tool: { messageID: 'a1', callID: 'call-q' } } : {}),
    questions: [
      {
        question: '고를까요?',
        header: '선택',
        options: [
          { label: '예', description: '진행' },
          { label: '아니오', description: '멈춤' }
        ],
        multiple: false
      }
    ]
  } as never)

describe('0355 IT-02 OpenCode 채널의 사용자 응답 요청', () => {
  it('권한 — request_permission 의 모양, 고른 선택지 → permission.reply, 나가 있는 동안만 requires_action', async () => {
    const h = harness()
    await h.started()
    h.queue.push(permission('p1', 's1', 'call-w'))
    await waitState(() => expect(h.sent).toHaveLength(1))
    expect(h.sent[0]).toEqual({
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        title: 'Write',
        options: [
          { optionId: 'allow_once', name: '허용', kind: 'allow_once' },
          { optionId: 'allow_always', name: '세션 동안 허용', kind: 'allow_always' },
          { optionId: 'reject_once', name: '거부', kind: 'reject_once' }
        ],
        subject: {
          type: 'tool_call',
          toolCall: {
            toolCallId: 'call-w',
            title: 'Write',
            name: 'Write',
            kind: 'edit',
            status: 'pending',
            rawInput: { patterns: ['a.ts'], filepath: 'a.ts' }
          }
        }
      }
    })
    await waitState(() => expect(h.states().at(-1)).toBe('requires_action'))
    h.choose('allow_always')
    await waitState(() =>
      expect(h.permissionReply).toHaveBeenCalledWith(
        { requestID: 'p1', directory: 'C:/work', reply: 'always' },
        expect.anything()
      )
    )
    await waitState(() => expect(h.states().at(-1)).toBe('running'))
    h.queue.push(permission('p2', 's1', 'call-x'))
    await waitState(() => expect(h.sent).toHaveLength(2))
    h.choose('reject_once')
    await waitState(() =>
      expect(h.permissionReply).toHaveBeenCalledWith(
        { requestID: 'p2', directory: 'C:/work', reply: 'reject' },
        expect.anything()
      )
    )
    h.queue.push(permission('p3'))
    await waitState(() => expect(h.sent).toHaveLength(3))
    expect((h.sent[2]!.params as AcpRequestPermissionRequest).subject).toEqual({
      type: 'tool_call',
      toolCall: expect.objectContaining({ toolCallId: 'p3' })
    })
    h.choose('allow_once')
    await waitState(() =>
      expect(h.permissionReply).toHaveBeenCalledWith(
        { requestID: 'p3', directory: 'C:/work', reply: 'once' },
        expect.anything()
      )
    )
  })

  it('질문 — elicitation/create(form), 받은 답 → question.reply · 거절 → question.reject', async () => {
    const h = harness()
    await h.started()
    h.queue.push(question('q1'))
    await waitState(() => expect(h.sent).toHaveLength(1))
    expect(h.sent[0]).toEqual({
      method: 'elicitation/create',
      params: {
        sessionId: 's1',
        mode: 'form',
        message: '고를까요?',
        toolCallId: 'call-q',
        requestedSchema: {
          type: 'object',
          properties: {
            q0: {
              type: 'string',
              title: '선택',
              description: '고를까요?',
              oneOf: [
                { const: '예', title: '예', description: '진행' },
                { const: '아니오', title: '아니오', description: '멈춤' }
              ]
            },
            q0_other: { type: 'string' },
            response: { type: 'string' }
          }
        }
      }
    })
    await waitState(() => expect(h.states().at(-1)).toBe('requires_action'))
    h.reply({ action: 'accept', content: { q0: '아니오' } })
    await waitState(() =>
      expect(h.questionReply).toHaveBeenCalledWith(
        { requestID: 'q1', directory: 'C:/work', answers: [['아니오']] },
        expect.anything()
      )
    )
    h.queue.push(question('q2', false))
    await waitState(() => expect(h.sent).toHaveLength(2))
    expect(h.sent[1]!.params).not.toHaveProperty('toolCallId')
    h.reply({ action: 'decline' })
    await waitState(() =>
      expect(h.questionReject).toHaveBeenCalledWith(
        { requestID: 'q2', directory: 'C:/work' },
        expect.anything()
      )
    )
  })

  it('하위 세션의 권한은 그 작업을 띄운 task 도구의 하위 세션으로 내고 채널 상태를 바꾸지 않는다', async () => {
    const h = harness()
    await h.started()
    h.queue.push(
      event('message.updated', {
        sessionID: 's1',
        info: assistantMessage('s1', h.prompt.id, 'a1')
      } as never)
    )
    h.queue.push(
      event('message.part.updated', {
        sessionID: 's1',
        part: {
          id: 'task-1',
          sessionID: 's1',
          messageID: 'a1',
          type: 'tool',
          callID: 'call-task',
          tool: 'task',
          state: {
            status: 'running',
            input: {},
            metadata: { sessionId: 'ses_child' },
            time: { start: 1 }
          }
        }
      } as never)
    )
    h.queue.push(permission('pc', 'ses_child', 'call-c'))
    await waitState(() => expect(h.sent).toHaveLength(1))
    const params = h.sent[0]!.params as AcpRequestPermissionRequest
    expect(params.sessionId).toBe('subagent:call-task')
    expect(params.subject).toEqual({
      type: 'tool_call',
      toolCall: expect.objectContaining({ toolCallId: 'ses_child:call-c', name: 'Write' })
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(h.states()).not.toContain('requires_action')
    h.choose('allow_once')
    await waitState(() =>
      expect(h.permissionReply).toHaveBeenCalledWith(
        { requestID: 'pc', directory: 'C:/work', reply: 'once' },
        expect.anything()
      )
    )
  })

  it('자동 수락 · 묻는 메서드가 없는 client 에는 묻지 않는다 — 권한은 once · reject, 질문은 reject', async () => {
    const auto = harness({ preferences: () => ({ autoApprovePermissions: true }) })
    await auto.started()
    auto.queue.push(permission('pa', 's1', 'call-a'))
    await waitState(() =>
      expect(auto.permissionReply).toHaveBeenCalledWith(
        { requestID: 'pa', directory: 'C:/work', reply: 'once' },
        expect.anything()
      )
    )
    expect(auto.sent).toEqual([])
    const none = harness({ permission: false, elicitation: false })
    await none.started()
    none.queue.push(permission('pn', 's1', 'call-n'))
    await waitState(() =>
      expect(none.permissionReply).toHaveBeenCalledWith(
        { requestID: 'pn', directory: 'C:/work', reply: 'reject' },
        expect.anything()
      )
    )
    const noForm = harness({ elicitation: false })
    await noForm.started()
    noForm.queue.push(question('qn'))
    await waitState(() =>
      expect(noForm.questionReject).toHaveBeenCalledWith(
        { requestID: 'qn', directory: 'C:/work' },
        expect.anything()
      )
    )
    expect(noForm.sent).toEqual([])
  })
})

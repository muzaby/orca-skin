import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApprovalResolution, PermissionAction } from '../../../../shared/ipc'
import { OpenCodeApprovals, type OpenCodeForm, type OpenCodePermission } from './approval'

const api = (tag: string): Error => Object.assign(new Error(tag), { name: tag, _tag: tag })
const allow: ApprovalResolution = { behavior: 'allow' }
const deny: ApprovalResolution = { behavior: 'deny', message: '사용자의 이유' }
const permission = (extra: object = {}): OpenCodePermission =>
  ({
    id: 'p1',
    sessionID: 's1',
    action: 'shell',
    resources: ['ls'],
    metadata: { command: 'ls' },
    source: { type: 'tool', messageID: 'm1', id: 'c1' },
    ...extra
  }) as OpenCodePermission
const question = (extra: object = {}): OpenCodeForm =>
  ({
    id: 'f1',
    sessionID: 's1',
    title: '질문',
    metadata: { kind: 'question', tool: { id: 'c2' } },
    fields: [
      {
        key: 'color',
        type: 'string',
        title: '색',
        description: '어느 색?',
        options: [{ value: 'r', label: '빨강', description: '따뜻하다' }]
      },
      { key: 'sizes', type: 'multiselect', options: [{ value: 's', label: '작게' }] },
      { key: 'note', type: 'string', description: '메모' }
    ],
    ...extra
  }) as unknown as OpenCodeForm

const reply = vi.fn()
const answer = vi.fn()
const cancel = vi.fn()
const failed = vi.fn()
const ask =
  vi.fn<
    (
      action: PermissionAction,
      from: { sessionID: string; callID?: string },
      signal: AbortSignal
    ) => Promise<ApprovalResolution>
  >()
let autoApprove = false
let excluded = false
let stop: AbortController
let approvals: OpenCodeApprovals
beforeEach(() => {
  vi.resetAllMocks()
  autoApprove = excluded = false
  stop = new AbortController()
  approvals = new OpenCodeApprovals({
    client: { permission: { reply }, session: { form: { reply: answer, cancel } } },
    ask,
    signals: () => [stop.signal],
    autoApprove: () => autoApprove,
    excluded: () => excluded,
    failed
  })
})
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
/** 답을 넘기는 요청마다 끊을 신호를 함께 넘긴다. */
const cuttable = { signal: expect.any(AbortSignal) }
/** 답을 미뤄 카드를 띄워 둔다. */
const hold = (): PromiseWithResolvers<ApprovalResolution> => {
  const held = Promise.withResolvers<ApprovalResolution>()
  ask.mockReturnValue(held.promise)
  return held
}

describe('권한', () => {
  it.each([
    ['허용', allow, 'once'],
    ['거부', deny, 'reject']
  ])(
    '%s — 이번 한 번만 답하고, 거부의 이유는 넘기지 않는다',
    async (_name, resolution, decision) => {
      ask.mockResolvedValue(resolution)
      approvals.permission(permission())
      await settle()
      expect(ask).toHaveBeenCalledExactlyOnceWith(
        {
          kind: 'tool_approval',
          toolName: 'Bash',
          input: { patterns: ['ls'], command: 'ls' }
        },
        { sessionID: 's1', callID: 'c1' },
        expect.any(AbortSignal)
      )
      expect(reply).toHaveBeenCalledExactlyOnceWith(
        { sessionID: 's1', requestID: 'p1', decision, message: undefined },
        cuttable
      )
    }
  )

  it('자동 수락이면 묻지 않는다', async () => {
    autoApprove = true
    approvals.permission(permission())
    await settle()
    expect(ask).not.toHaveBeenCalled()
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ decision: 'once' }), cuttable)
  })

  it('뺀 MCP의 도구는 자동 수락이어도 이유를 붙여 거절한다', async () => {
    autoApprove = excluded = true
    approvals.permission(permission({ action: 'docs_search' }))
    await settle()
    expect(ask).not.toHaveBeenCalled()
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({ decision: 'reject', message: expect.stringContaining('MCP') }),
      cuttable
    )
  })

  it('도구 호출을 모르면 요청의 ID로 묻고, 같은 요청은 한 번만 묻는다', async () => {
    ask.mockResolvedValue(allow)
    approvals.permission(permission({ source: undefined }))
    approvals.permission(permission({ source: undefined }))
    await settle()
    approvals.permission(permission({ source: undefined }))
    await settle()
    expect(ask).toHaveBeenCalledOnce()
    expect(ask.mock.calls[0][1]).toEqual({ sessionID: 's1', callID: 'p1' })
  })

  it.each([
    ['답변을 멈췄다', () => stop.abort()],
    ['서버가 먼저 끝냈다', () => approvals.settled('p1')]
  ])('%s — 카드를 닫고, 늦게 온 답은 넘기지 않는다', async (_name, end) => {
    const held = hold()
    approvals.permission(permission())
    const signal = ask.mock.calls[0][2]
    expect(signal.aborted).toBe(false)
    end()
    expect(signal.aborted).toBe(true)
    held.resolve(allow)
    await settle()
    expect(reply).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
  })

  it('앞 답변이 끝나 닫은 요청도 서버가 아직 기다리면 다시 묻는다', async () => {
    const first = hold()
    approvals.permission(permission())
    approvals.sync('s1', [], [])
    hold()
    approvals.sync('s1', [permission()], [])
    expect(ask).toHaveBeenCalledTimes(2)
    // 앞 카드의 답이 늦게 와도 새 카드는 떠 있다
    first.resolve(deny)
    await settle()
    const [, , signal] = ask.mock.calls[1]
    expect(signal.aborted).toBe(false)
    approvals.settled('p1')
    expect(signal.aborted).toBe(true)
    expect(reply).not.toHaveBeenCalled()
  })

  it('이미 답한 요청은 그 답변이 끝난 뒤 늦게 읽은 목록에 있어도 다시 묻지 않는다', async () => {
    ask.mockResolvedValue(allow)
    approvals.permission(permission())
    await settle()
    approvals.sync('s1', [], [])
    approvals.sync('s1', [permission()], [])
    await settle()
    expect(ask).toHaveBeenCalledOnce()
    expect(reply).toHaveBeenCalledOnce()
  })

  it('서버가 끝냈다고 알린 요청은 늦게 읽은 목록에 있어도 다시 묻지 않는다', async () => {
    hold()
    approvals.permission(permission())
    approvals.settled('p1')
    approvals.sync('s1', [permission()], [])
    await settle()
    expect(ask).toHaveBeenCalledOnce()
  })

  it('멈춘 뒤에 온 요청은 자동 수락이어도 답하지 않는다', async () => {
    autoApprove = true
    stop.abort()
    approvals.permission(permission())
    await settle()
    expect(ask).not.toHaveBeenCalled()
    expect(reply).not.toHaveBeenCalled()
  })

  it.each([
    ['서버가 그 요청을 끝냈다고 알리면', () => approvals.settled('p1')],
    ['멈추면', () => stop.abort()]
  ])('넘긴 답의 응답이 오지 않아도 %s 더 기다리지 않는다', async (_name, act) => {
    ask.mockResolvedValue(allow)
    reply.mockReturnValue(new Promise(() => undefined))
    approvals.permission(permission())
    await settle()
    const { signal } = reply.mock.calls[0][1] as { signal: AbortSignal }
    expect(signal.aborted).toBe(false)
    act()
    expect(signal.aborted).toBe(true)
  })

  it.each([
    ['PermissionNotFoundError', 0],
    ['SessionNotFoundError', 0],
    ['InvalidRequestError', 1]
  ])('답을 넘기다 %s', async (tag, count) => {
    ask.mockResolvedValue(allow)
    reply.mockRejectedValue(api(tag))
    approvals.permission(permission())
    await settle()
    expect(failed).toHaveBeenCalledTimes(count)
  })
})

describe('질문', () => {
  it('질문마다 고를 것을 보이고, 답한 것만 넘긴다', async () => {
    ask.mockResolvedValue({
      behavior: 'allow',
      updatedInput: { answers: { '어느 색?': '빨강', '': ['작게'] } }
    })
    approvals.form(question())
    await settle()
    expect(ask).toHaveBeenCalledExactlyOnceWith(
      {
        kind: 'ask_question',
        request: {
          requestId: 'f1',
          questions: [
            {
              header: '색',
              question: '어느 색?',
              multiSelect: false,
              options: [{ label: '빨강', description: '따뜻하다' }]
            },
            {
              header: '',
              question: '',
              multiSelect: true,
              options: [{ label: '작게', description: '' }]
            },
            { header: '', question: '메모', multiSelect: false, options: [] }
          ]
        }
      },
      { sessionID: 's1', callID: 'c2' },
      expect.any(AbortSignal)
    )
    expect(answer).toHaveBeenCalledExactlyOnceWith(
      { sessionID: 's1', formID: 'f1', answer: { color: '빨강', sizes: ['작게'] } },
      cuttable
    )
  })

  it('답하지 않으면 이유 없이 닫아 답변을 멈춘다', async () => {
    ask.mockResolvedValue(deny)
    approvals.form(question({ metadata: { kind: 'question' } }))
    await settle()
    expect(ask.mock.calls[0][1].callID).toBeUndefined()
    expect(cancel).toHaveBeenCalledExactlyOnceWith({ sessionID: 's1', formID: 'f1' }, cuttable)
    expect(answer).not.toHaveBeenCalled()
  })

  it('보일 수 없는 양식은 이유를 붙여 닫아 답변을 잇는다', async () => {
    approvals.form(question({ metadata: undefined }))
    await settle()
    expect(ask).not.toHaveBeenCalled()
    expect(cancel).toHaveBeenCalledExactlyOnceWith(
      { sessionID: 's1', formID: 'f1', message: expect.any(String) },
      cuttable
    )
  })

  it.each(['FormNotFoundError', 'FormAlreadySettledError'])(
    '서버가 먼저 끝낸 양식(%s)은 탈 없이 지나간다',
    async (tag) => {
      ask.mockResolvedValue(allow)
      answer.mockRejectedValue(api(tag))
      approvals.form(question())
      await settle()
      expect(failed).not.toHaveBeenCalled()
    }
  )
})

it('끊겼던 사이에 끝난 요청은 닫고, 놓친 요청은 묻고, 다른 세션의 것은 그대로 둔다', async () => {
  hold()
  approvals.permission(permission())
  approvals.permission(permission({ id: 'p2' }))
  approvals.permission(permission({ id: 'p3', sessionID: 's2' }))
  approvals.form(question())
  approvals.form(question({ id: 'f2' }))
  approvals.sync(
    's1',
    [permission({ id: 'p2' }), permission({ id: 'p4' })],
    [question(), question({ id: 'f3' })]
  )
  const signals = ask.mock.calls.map(([, , signal]) => signal.aborted)
  // p1 · p2 · p3 · f1 · f2 · p4 · f3
  expect(signals).toEqual([true, false, false, false, true, false, false])
})

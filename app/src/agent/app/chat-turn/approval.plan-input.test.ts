import { beforeEach, describe, expect, it, vi } from 'vitest'
const sendChatEvent = vi.hoisted(() => vi.fn())
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent }))
import type { PermissionAction } from '../../../shared/ipc'
import { createApprovalRequester } from './approval'

describe('approval plan input persistence', () => {
  beforeEach(() => {
    sendChatEvent.mockReset()
  })
  const input = { plan: '# Disk', planFilePath: 'disk.md', allowedPrompts: [] }
  const action: PermissionAction = {
    kind: 'plan_review',
    request: { requestId: '', plan: '# Disk' },
    input,
    providerRequest: { requestId: 'sdk', toolUseId: 'exit' }
  }
  it.each([
    { behavior: 'allow' },
    { behavior: 'deny' },
    { behavior: 'deny', message: 'revise' }
  ] as const)('persists the reviewed input before the card is sent for %j', async (resolution) => {
    const order: string[] = []
    const turn = { dbSessionId: 's', agentKind: 'code', controller: new AbortController() }
    const persist = vi.fn((_turn, event) => {
      order.push('persist')
      expect(_turn).toBe(turn)
      expect(event.oo.action.input).toBe(input)
    })
    sendChatEvent.mockImplementation((_wc, event) => {
      if (event.type === 'session.permission' && event.oo?.action) order.push('send')
    })
    const setMode = vi.fn()
    const request = createApprovalRequester({
      publisher: {
        publish: (input: { route: string; event: unknown }) => {
          if (input.route !== 'background') void sendChatEvent({} as never, input.event as never)
        }
      },
      wc: {},
      approvals: { register: vi.fn().mockResolvedValue(resolution) },
      persistence: { persist },
      permissionModes: { setMode },
      getActiveTurn: () => turn
    } as never)
    await expect(request(action)).resolves.toEqual(resolution)
    expect(order).toEqual(['persist', 'send'])
    expect(persist).toHaveBeenCalledTimes(1)
    expect(persist.mock.calls[0][1]).toBe(sendChatEvent.mock.calls[0][1])
    expect(setMode).toHaveBeenCalledTimes(resolution.behavior === 'allow' ? 1 : 0)
  })
  it('keeps a child approval out of main history and main permission mode', async () => {
    const persist = vi.fn()
    const setMode = vi.fn()
    const request = createApprovalRequester({
      publisher: {
        publish: (input: { route: string; event: unknown }) => {
          if (input.route !== 'background') void sendChatEvent({} as never, input.event as never)
        }
      },
      wc: {},
      approvals: { register: vi.fn().mockResolvedValue({ behavior: 'allow' }) },
      persistence: { persist },
      permissionModes: { setMode },
      getActiveTurn: () => ({
        dbSessionId: 's',
        agentKind: 'code',
        controller: new AbortController()
      })
    } as never)
    await request({ ...action, providerRequest: { ...action.providerRequest!, agentId: 'child' } })
    expect(persist).not.toHaveBeenCalled()
    expect(setMode).not.toHaveBeenCalled()
  })
  it('persists the reviewed input when the SDK request is cancelled', async () => {
    const signal = new AbortController()
    const persist = vi.fn()
    const register = vi.fn(
      (_id, _turn, registeredSignal: AbortSignal) =>
        new Promise((resolve) => {
          registeredSignal.addEventListener('abort', () => resolve({ behavior: 'deny' }), {
            once: true
          })
        })
    )
    const setMode = vi.fn()
    const request = createApprovalRequester({
      publisher: {
        publish: (input: { route: string; event: unknown }) => {
          if (input.route !== 'background') void sendChatEvent({} as never, input.event as never)
        }
      },
      wc: {},
      approvals: { register },
      persistence: { persist },
      permissionModes: { setMode },
      getActiveTurn: () => ({ dbSessionId: 's', controller: new AbortController() })
    } as never)
    const pending = request(action, signal.signal)
    signal.abort()
    await expect(pending).resolves.toEqual({ behavior: 'deny' })
    expect(persist).toHaveBeenCalledTimes(1)
    expect(setMode).not.toHaveBeenCalled()
  })
})

// 0324 EP-15 — 질문 답은 승인 직후 저장 스트림의 질문 답 입력으로 간다(`flushAskAnswers`).
describe('approval ask answers persistence', () => {
  const ask: PermissionAction = {
    kind: 'ask_question',
    request: { requestId: '', questions: [] },
    providerRequest: { requestId: 'sdk', toolUseId: 'ask-1' }
  } as unknown as PermissionAction
  it.each([
    [{ behavior: 'allow', updatedInput: { answers: { q: 'A' }, response: 'free' } }, 1],
    [{ behavior: 'deny' }, 0]
  ] as const)('queues the answer and flushes it once for %j', async (resolution, flushes) => {
    const turn = {
      dbSessionId: 's',
      agentKind: 'code',
      controller: new AbortController(),
      pendingAskAnswers: [] as unknown[]
    }
    const wc = { id: 3 }
    const flushAskAnswers = vi.fn()
    const request = createApprovalRequester({
      publisher: {
        publish: (input: { route: string; event: unknown }) => {
          if (input.route !== 'background') void sendChatEvent({} as never, input.event as never)
        }
      },
      wc,
      approvals: { register: vi.fn().mockResolvedValue(resolution) },
      persistence: { persist: vi.fn(), flushAskAnswers },
      permissionModes: { setMode: vi.fn() },
      getActiveTurn: () => turn
    } as never)
    await request(ask)
    expect(flushAskAnswers).toHaveBeenCalledTimes(flushes)
    if (flushes) {
      expect(flushAskAnswers).toHaveBeenCalledWith(turn, wc)
      expect(turn.pendingAskAnswers).toEqual([
        { toolUseId: 'ask-1', answers: { q: 'A' }, response: 'free' }
      ])
    }
  })
})

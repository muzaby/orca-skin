// 0341 approval-events 계약 — 에이전트(생산): 실제 승인 요청기·canUseTool·중재자가 권한 요청에서 내는 이벤트·결과·거부 메시지는
// 계약 표본과 같다. 소비(창)는 src/renderer/.../chatStore.planOwner.test · chatStore.planModeIsolation.test 가 같은 표본을 받는다.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { ApprovalResolution, PermissionAction } from '../../../shared/ipc'
import { APPROVAL_SAMPLE } from '../../../shared/contract-approval-events.testfixture'
import { makeCanUseTool } from '../../adapters/claude/adapter'
import { ApprovalBroker } from '../../features/approvals/broker'
import type { ApprovalCoordinator } from '../../features/approvals/coordinator'
import { PermissionModeController } from '../../features/approvals/permission-mode-controller'
import type { TurnPersistSink } from '../../features/chat/turn-sinks'
import { createApprovalRequester } from './approval'
import { sendChatEvent } from '../../../node/infra/ipc/send'

const sent = vi.hoisted(() => ({ events: [] as unknown[] }))
vi.mock('../../../node/infra/ipc/send', () => ({
  sendChatEvent: (_owner: unknown, event: unknown) => sent.events.push(event)
}))
vi.mock('node:crypto', async (original) => ({
  ...(await original<typeof import('node:crypto')>()),
  randomUUID: () => 'approval-1'
}))

afterEach(() => {
  sent.events.length = 0
})

function setup(dbSessionId: string | null): {
  broker: ApprovalBroker<ApprovalResolution>
  persist: ReturnType<typeof vi.fn>
  turn: { dbSessionId: string | null; agentKind: string; controller: AbortController }
  permissionModes: PermissionModeController
  request: ReturnType<typeof createApprovalRequester>
} {
  const broker = new ApprovalBroker<ApprovalResolution>()
  const persist = vi.fn()
  const turn = { dbSessionId, agentKind: 'code', controller: new AbortController() }
  const permissionModes = new PermissionModeController()
  const request = createApprovalRequester({
    wc: {} as ClientRef,
    // 발행기 흉내 — 중계 경로는 창 직접 전송(옛 sendChatEvent 스파이)으로 간다.
    publisher: {
      publish: (input) => {
        if (input.route !== 'background') void sendChatEvent({} as ClientRef, input.event as never)
      }
    },
    approvals: {
      isSessionAllowed: () => false,
      register: (id: string, _turn: unknown, signal: AbortSignal) =>
        broker.register(id, signal, { behavior: 'deny' })
    } as unknown as ApprovalCoordinator,
    permissionModes,
    persistence: { persist } as unknown as TurnPersistSink<ClientRef>,
    getActiveTurn: () => turn as unknown as TurnContext<ClientRef>
  })
  return { broker, persist, turn, permissionModes, request }
}

const { approvalId } = APPROVAL_SAMPLE

function sessionPermissionOf(event: unknown): Record<string, unknown> {
  const legacy = event as {
    type: string
    sessionId?: string
    approvalId: string
    origin?: string
    action?: unknown
    resolution?: unknown
  }
  return {
    type: 'session.permission',
    sessionId: legacy.sessionId ?? '',
    oo:
      legacy.type === 'permission.requested'
        ? { approvalId: legacy.approvalId, origin: legacy.origin, action: legacy.action }
        : { approvalId: legacy.approvalId, resolution: legacy.resolution }
  }
}

describe('승인 요청기 — 세션 확정 전 요청', () => {
  it.each(['askQuestion', 'planReview', 'toolApproval'] as const)(
    '%s 요청은 표본의 permission.requested 를 내고 계획 요청만 저장 입력으로도 간다',
    async (kind) => {
      const sample = APPROVAL_SAMPLE.draft[kind]
      const expected = sessionPermissionOf(sample.requested)
      const { broker, persist, request } = setup(null)
      const pending = request(sample.action as PermissionAction)
      expect(sent.events).toEqual([expected])
      expect(persist.mock.calls.map((call) => call[1])).toEqual(
        kind === 'planReview' ? [expected] : []
      )
      broker.resolve(approvalId, { behavior: 'deny' })
      expect(await pending).toEqual({ behavior: 'deny' })
      expect(sent.events[1]).toEqual(sessionPermissionOf(APPROVAL_SAMPLE.resolved.deny))
    }
  )

  it.each(['askQuestion', 'planReview', 'toolApproval'] as const)(
    '%s 요청은 SDK 취소로도 같은 해소 이벤트를 낸다',
    async (kind) => {
      const { request } = setup(null)
      const sdk = new AbortController()
      const pending = request(APPROVAL_SAMPLE.draft[kind].action as PermissionAction, sdk.signal)
      sdk.abort()
      expect(await pending).toEqual({ behavior: 'deny' })
      expect(sent.events[1]).toEqual(sessionPermissionOf(APPROVAL_SAMPLE.resolved.deny))
    }
  )

  it('세션이 확정된 뒤의 해소 이벤트는 확정된 sessionId 를 싣는다', async () => {
    const { broker, turn, request } = setup(null)
    const pending = request(APPROVAL_SAMPLE.draft.planReview.action as PermissionAction)
    turn.dbSessionId = 'promoted'
    broker.resolve(approvalId, { behavior: 'allow' })
    await pending
    expect(sent.events[1]).toEqual(sessionPermissionOf(APPROVAL_SAMPLE.resolved.allowPromoted))
  })
})

describe('ExitPlanMode 권한 요청', () => {
  async function ask(scope: 'main' | 'child'): Promise<{
    run: ReturnType<typeof setup>
    pending: ReturnType<ReturnType<typeof makeCanUseTool>>
  }> {
    const run = setup(APPROVAL_SAMPLE.plan.sessionId)
    await run.permissionModes.setMode(APPROVAL_SAMPLE.plan.sessionId, 'plan')
    const canUse = makeCanUseTool(run.request, {
      providerGeneration: APPROVAL_SAMPLE.plan.sdk.generation
    })
    const pending = canUse('ExitPlanMode', { ...APPROVAL_SAMPLE.plan.input }, {
      signal: new AbortController().signal,
      requestId: APPROVAL_SAMPLE.plan.sdk.requestId,
      toolUseID: APPROVAL_SAMPLE.plan.sdk.toolUseID,
      ...(scope === 'child' ? { agentID: APPROVAL_SAMPLE.plan.child.agentId } : {})
    } as Parameters<typeof canUse>[2])
    await vi.waitFor(() => expect(sent.events).toHaveLength(1))
    return { run, pending }
  }

  it.each(['main', 'child'] as const)(
    '%s 요청은 표본의 이벤트를 내고 승인 응답 뒤 표본의 결과와 주 모드가 된다',
    async (scope) => {
      const sample = APPROVAL_SAMPLE.plan[scope]
      const { run, pending } = await ask(scope)
      expect(sent.events[0]).toEqual(sessionPermissionOf(sample.requested))
      run.broker.resolve(approvalId, APPROVAL_SAMPLE.responses.approve as ApprovalResolution)
      expect(await pending).toEqual(sample.accepted.result)
      if (scope === 'main') {
        expect(sent.events[1]).toEqual(sessionPermissionOf(APPROVAL_SAMPLE.resolved.owned))
      }
      expect(run.permissionModes.getCurrentMode(APPROVAL_SAMPLE.plan.sessionId)).toBe(
        sample.accepted.mode
      )
    }
  )

  it.each(['revise', 'comments', 'reject'] as const)(
    '%s 응답은 SDK 에 표본의 거부 메시지로 돌아가고 주 모드는 plan 이다',
    async (handler) => {
      const { run, pending } = await ask('main')
      run.broker.resolve(approvalId, APPROVAL_SAMPLE.responses[handler] as ApprovalResolution)
      const result = await pending
      expect(result?.behavior).toBe('deny')
      if (result?.behavior !== 'deny') throw new Error('missing SDK deny result')
      if (handler === 'comments') {
        for (const part of APPROVAL_SAMPLE.sdkMessages.commentsContain)
          expect(result.message).toContain(part)
        expect(result.message).not.toContain('사용자 수정 요청:')
      } else expect(result.message).toBe(APPROVAL_SAMPLE.sdkMessages[handler])
      expect(run.permissionModes.getCurrentMode(APPROVAL_SAMPLE.plan.sessionId)).toBe('plan')
    }
  )
})

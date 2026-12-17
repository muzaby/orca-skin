import type { TestWireEvent } from '../../../../../shared/test-wire-event.testfixture'
import { describe, expect, it } from 'vitest'
import { APPROVAL_SAMPLE } from '../../../../../shared/contract-approval-events.testfixture'
import type { ApprovalResolution, PermissionAction } from '../../../../../shared/ipc'
import { chatActions, ingestChatEvent, useChatStore } from './chatStore'
import { installChatStoreHarness } from './chatStore.testHarness'
import { legacyToSessionEvent } from '../legacySessionEvent.testfixture'

// 에이전트의 ExitPlanMode 요청 이벤트·응답·메시지는 계약 표본이다(생산은 src/agent/app/chat-turn/approval.contract.test 가 본다).
const { approvalId } = APPROVAL_SAMPLE

describe('0249 independent X2 — plan acceptance ownership and child mode isolation', () => {
  it.each([
    { scope: 'main', expected: 'accept_edits' },
    { scope: 'child', expected: 'plan' }
  ] as const)(
    '$scope acceptance preserves the intended main mode through the next send',
    ({ scope, expected }) => {
      const harness = installChatStoreHarness({ agentKind: 'code', permissionMode: 'plan' })
      const start = useChatStore.getState()
      const neighbor = {
        ...start.sessions.s,
        session: { ...start.sessions.s.session, sessionId: 'neighbor' }
      }
      useChatStore.setState({ sessions: { ...start.sessions, neighbor } })
      const sample = APPROVAL_SAMPLE.plan[scope]
      ingestChatEvent(legacyToSessionEvent(sample.requested as TestWireEvent))
      expect(
        useChatStore.getState().sessions.s.session.pendingPlanReview?.providerRequest?.agentId
      ).toBe(scope === 'child' ? APPROVAL_SAMPLE.plan.child.agentId : undefined)
      chatActions.approvePlan(approvalId)
      expect(harness.permissionRespond).toHaveBeenCalledExactlyOnceWith({
        approvalId,
        resolution: APPROVAL_SAMPLE.responses.approve
      })
      // 에이전트가 승인 뒤 정하는 주 모드(표본 accepted.mode)와 창의 낙관적 모드·다음 전송이 같다.
      expect(sample.accepted.mode).toBe(expected)
      expect(chatActions.send('next main turn')).toBe(true)
      expect(useChatStore.getState().sessions.neighbor).toBe(neighbor)
      expect({
        renderer: useChatStore.getState().sessions.s.session.permissionMode,
        nextPayload: harness.chatSend.mock.calls[0][0].permissionMode
      }).toEqual({ renderer: expected, nextPayload: expected })
    }
  )

  const responses = [
    { handler: 'approve', respond: (id: string) => chatActions.approvePlan(id) },
    { handler: 'revise', respond: (id: string) => chatActions.revisePlan(id, 'Revise this plan') },
    {
      handler: 'comments',
      respond: (id: string) =>
        chatActions.revisePlanWithComments(
          id,
          [{ id: 'c', quote: 'plan', start: 0, end: 4, body: 'Revise', createdAt: 1 }],
          ''
        )
    },
    { handler: 'reject', respond: (id: string) => chatActions.rejectPlan(id) }
  ]
  it.each(
    responses.flatMap((response) =>
      (['different-id', 'already-resolved'] as const).map((state) => ({ ...response, state }))
    )
  )(
    '$handler $state cannot change the active request, mode or response owner',
    ({ state, respond }) => {
      const harness = installChatStoreHarness({ agentKind: 'code', permissionMode: 'plan' })
      const start = useChatStore.getState()
      const neighbor = {
        ...start.sessions.s,
        session: { ...start.sessions.s.session, sessionId: 'neighbor' }
      }
      useChatStore.setState({ sessions: { ...start.sessions, neighbor } })
      const approvalId = state === 'different-id' ? 'current' : 'stale'
      const action: PermissionAction = {
        kind: 'plan_review',
        request: { requestId: approvalId, plan: '# Current plan' },
        providerRequest: { requestId: `control-${approvalId}`, toolUseId: `exit-${approvalId}` }
      }
      ingestChatEvent(
        legacyToSessionEvent({
          type: 'permission.requested',
          sessionId: 's',
          approvalId,
          origin: 'agent',
          action
        })
      )
      if (state === 'already-resolved') {
        ingestChatEvent(
          legacyToSessionEvent({
            type: 'permission.resolved',
            sessionId: 's',
            approvalId,
            resolution: { behavior: 'deny' }
          })
        )
        expect(useChatStore.getState().sessions.s.session.pendingPlanReview).toBeNull()
      }
      const before = useChatStore.getState().sessions.s.session
      respond('stale')
      const after = useChatStore.getState().sessions.s.session
      expect(useChatStore.getState().sessions.neighbor).toBe(neighbor)
      expect({
        sessionSame: after === before,
        requestSame: after.pendingPlanReview === before.pendingPlanReview,
        request: after.pendingPlanReview,
        mode: after.permissionMode,
        sent: harness.permissionRespond.mock.calls.length
      }).toEqual({
        sessionSame: true,
        requestSame: true,
        request: before.pendingPlanReview,
        mode: before.permissionMode,
        sent: 0
      })
    }
  )

  const validResponses = [
    {
      handler: 'revise',
      respond: (id: string) => chatActions.revisePlan(id, '  Revise this plan  '),
      resolution: APPROVAL_SAMPLE.responses.revise as ApprovalResolution
    },
    {
      handler: 'comments',
      respond: (id: string) =>
        chatActions.revisePlanWithComments(
          id,
          [{ id: 'c', quote: 'plan', start: 0, end: 4, body: '  Revise  ', createdAt: 1 }],
          '  Include tests  '
        ),
      resolution: APPROVAL_SAMPLE.responses.comments as ApprovalResolution
    },
    {
      handler: 'reject',
      respond: (id: string) => chatActions.rejectPlan(id),
      resolution: APPROVAL_SAMPLE.responses.reject as ApprovalResolution
    }
  ]
  it.each(validResponses)(
    '$handler valid request preserves feedback, main plan mode and the neighboring entry',
    ({ handler, respond, resolution }) => {
      const harness = installChatStoreHarness({ agentKind: 'code', permissionMode: 'plan' })
      const start = useChatStore.getState()
      const neighbor = {
        ...start.sessions.s,
        session: { ...start.sessions.s.session, sessionId: 'neighbor' }
      }
      useChatStore.setState({ sessions: { ...start.sessions, neighbor } })
      ingestChatEvent(legacyToSessionEvent(APPROVAL_SAMPLE.plan.main.requested as TestWireEvent))
      const review = useChatStore.getState().sessions.s.session.pendingPlanReview!
      expect(review.requestId).toBe(approvalId)
      const before = useChatStore.getState().sessions.s.session
      if (handler === 'revise') chatActions.revisePlan(review.requestId, '   ')
      if (handler === 'comments') chatActions.revisePlanWithComments(review.requestId, [], '   ')
      expect(useChatStore.getState().sessions.s.session).toBe(before)
      expect(harness.permissionRespond).not.toHaveBeenCalled()
      respond(review.requestId)
      // 창이 돌려보내는 응답은 표본의 응답이고, 에이전트는 이 응답을 SDK 거부 메시지로 바꾼다(생산 시험).
      expect(harness.permissionRespond).toHaveBeenCalledExactlyOnceWith({
        approvalId: review.requestId,
        resolution
      })
      ingestChatEvent(
        legacyToSessionEvent({ ...APPROVAL_SAMPLE.resolved.owned, resolution } as TestWireEvent)
      )
      const resolved = useChatStore.getState().sessions.s.session
      expect(resolved.pendingPlanReview).toBeNull()
      expect(resolved.planContent).toBe(APPROVAL_SAMPLE.plan.input.plan)
      expect(resolved.permissionMode).toBe('plan')
      expect(harness.permissionSetMode).not.toHaveBeenCalled()
      expect(useChatStore.getState().sessions.neighbor).toBe(neighbor)
      respond(review.requestId)
      expect(useChatStore.getState().sessions.s.session).toBe(resolved)
      expect(harness.permissionRespond).toHaveBeenCalledTimes(1)
    }
  )
})

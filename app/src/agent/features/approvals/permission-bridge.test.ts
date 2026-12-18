import { describe, it, expect } from 'vitest'
import { agentPermissionRequest, classifyAppCommand } from './permission-bridge'
import type { AskQuestionRequest, PlanReviewRequest } from '../../../shared/ipc'

describe('agentPermissionRequest', () => {
  // 0362: SessionEvent 의 sessionId 는 필수 문자열이라 키를 생략할 수 없다.
  // 확정 전 소유 세션은 '' 로 싣고, renderer 는 `ev.sessionId &&` 로 폴백 라우팅한다.
  it('ask_question 액션을 session.permission(origin:agent)로 합성', () => {
    const request: AskQuestionRequest = { requestId: 'a1', questions: [] }
    const ev = agentPermissionRequest('a1', { kind: 'ask_question', request })
    expect(ev).toEqual({
      type: 'session.permission',
      sessionId: '',
      oo: {
        approvalId: 'a1',
        origin: 'agent',
        action: { kind: 'ask_question', request }
      }
    })
  })

  it('plan_review 액션을 합성하며 approvalId 를 보존', () => {
    const request: PlanReviewRequest = { requestId: 'p1', plan: '# 계획' }
    const ev = agentPermissionRequest('p1', { kind: 'plan_review', request })
    expect(ev.oo?.approvalId).toBe('p1')
    expect(ev.oo?.origin).toBe('agent')
    expect(ev.oo?.action).toEqual({ kind: 'plan_review', request })
  })

  // sessionId 계약 — renderer 가 활성 폴백 없이 소유 세션으로 라우팅하는 키.
  it('sessionId 를 넘기면 이벤트에 싣는다', () => {
    const request: AskQuestionRequest = { requestId: 'a1', questions: [] }
    const ev = agentPermissionRequest('a1', { kind: 'ask_question', request }, 's-42')
    expect(ev).toEqual({
      type: 'session.permission',
      sessionId: 's-42',
      oo: {
        approvalId: 'a1',
        origin: 'agent',
        action: { kind: 'ask_question', request }
      }
    })
  })

  it('sessionId 미전달 시 빈 문자열로 싣는다(폴백 라우팅 유지 — renderer 는 빈 값을 건너뛴다)', () => {
    const request: AskQuestionRequest = { requestId: 'a1', questions: [] }
    expect(agentPermissionRequest('a1', { kind: 'ask_question', request }).sessionId).toBe('')
    expect(agentPermissionRequest('a1', { kind: 'ask_question', request }, '').sessionId).toBe('')
  })
})

describe('classifyAppCommand (AppCommandPolicy)', () => {
  it('미등록 명령은 보수적으로 require_approval', () => {
    expect(classifyAppCommand('unknown')).toBe('require_approval')
  })
})

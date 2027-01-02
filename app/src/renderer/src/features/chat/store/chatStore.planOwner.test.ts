import type { LegacySessionEvent } from '../legacySessionEvent.testfixture'
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { chatActions, ingestChatEvent, useChatStore } from './chatStore'
import { installChatStoreHarness } from './chatStore.testHarness'
import { initialChatState, type ChatState } from '../reducer/chatReducer'
import { partsToolCalls } from '../lib/parts'
import { agentUiPolicy } from '../lib/agentPresentation'
import { ToolCard } from '../harnesses/claude/transcript/ToolCard'
import { WorkToolBody } from '../harnesses/claude/transcript/WorkToolBody'
import { APPROVAL_SAMPLE } from '../../../../../shared/contract-approval-events.testfixture'
import { channelStateEvent, legacyToSessionEvent } from '../legacySessionEvent.testfixture'

// 에이전트 승인 요청기가 낸 이벤트는 계약 표본이다(생산은 src/agent/app/chat-turn/approval.contract.test 가 본다).
const { approvalId } = APPROVAL_SAMPLE
const draftKinds = ['askQuestion', 'planReview', 'toolApproval'] as const
const requestedOf = (kind: (typeof draftKinds)[number]): LegacySessionEvent =>
  APPROVAL_SAMPLE.draft[kind].requested as LegacySessionEvent
const resolvedDeny = APPROVAL_SAMPLE.resolved.deny as LegacySessionEvent

it('0249 independent X1: callback-before-init belongs to the pending draft after navigation', () => {
  installChatStoreHarness()
  const current = useChatStore.getState()
  const draft = {
    session: { ...initialChatState, sessionId: null, inflight: true },
    live: { text: '', reasoning: '', reasoningVisible: false },
    subagentMeta: {}
  }
  useChatStore.setState({
    sessions: { ...current.sessions, draft },
    pendingNewChatKey: 'draft',
    activeKey: 's'
  })
  ingestChatEvent(legacyToSessionEvent(requestedOf('planReview')))
  const state = useChatStore.getState()
  expect({
    other: state.sessions.s.session.pendingPlanReview?.plan ?? null,
    owner: state.sessions.draft.session.pendingPlanReview?.plan ?? null
  }).toEqual({ other: null, owner: APPROVAL_SAMPLE.draft.planReview.requested.action.input.plan })
})

const correctedInput = APPROVAL_SAMPLE.draft.planReview.requested.action.input
const actions = draftKinds.map((name) => ({ name, kind: APPROVAL_SAMPLE.draft[name].action.kind }))

function installPendingDraft(): void {
  installChatStoreHarness()
  const state = useChatStore.getState()
  useChatStore.setState({
    sessions: {
      ...state.sessions,
      draft: {
        session: { ...initialChatState, inflight: true },
        live: { text: '', reasoning: '', reasoningVisible: false },
        subagentMeta: {}
      }
    },
    pendingNewChatKey: 'draft',
    activeKey: 's'
  })
}

function approvalIds(session: ChatState): string[] {
  return [
    ...session.pendingAsks.map((request) => request.requestId),
    ...(session.pendingPlanReview ? [session.pendingPlanReview.requestId] : []),
    ...session.pendingToolApprovals.map((request) => request.approvalId)
  ]
}

// 승인 요청 이벤트를 받고, 해소 이벤트는 호출자가 고른 때에 받는다.
function relayRequest(kind: (typeof draftKinds)[number]): {
  events: LegacySessionEvent[]
  id: string
  resolve: (event: LegacySessionEvent) => void
} {
  const events: LegacySessionEvent[] = []
  const deliver = (event: LegacySessionEvent): void => {
    events.push(event)
    ingestChatEvent(legacyToSessionEvent(event))
  }
  deliver(requestedOf(kind))
  return { events, id: approvalId, resolve: deliver }
}

describe('0249 ΔV3.1 — 실제 requester와 draft 승인 수명', () => {
  it.each(actions.flatMap((action) => ['deny', 'sdk-cancel'].map((end) => ({ action, end }))))(
    '$action.kind/$end: init 전 해결은 탐색 이후에도 요청 draft만 정리한다',
    ({ action }) => {
      installPendingDraft()
      const other = useChatStore.getState().sessions.s
      const relay = relayRequest(action.name)
      expect(approvalIds(useChatStore.getState().sessions.draft.session)).toEqual([relay.id])
      expect(useChatStore.getState().sessions.s).toBe(other)
      chatActions.newChat()
      const unsent = useChatStore.getState().sessions[useChatStore.getState().activeKey]
      // 사용자 거부와 SDK 취소는 같은 해소 이벤트다(표본 resolved.deny).
      relay.resolve(resolvedDeny)
      expect(approvalIds(useChatStore.getState().sessions.draft.session)).toEqual([])
      expect(useChatStore.getState().sessions.s).toBe(other)
      expect(useChatStore.getState().sessions[useChatStore.getState().activeKey]).toBe(unsent)
      expect(useChatStore.getState().pendingNewChatKey).toBe('draft')
      expect(relay.events.map((event) => event.type)).toEqual([
        'permission.requested',
        'permission.resolved'
      ])
    }
  )

  it('승격 후 실제 SID 해결·Work/Code 계획 카드·이웃 입력이 같은 소유자를 유지한다', () => {
    installPendingDraft()
    useChatStore.setState({ activeKey: 'draft' })
    for (const call of [
      { toolRunId: 'neighbor', toolName: 'Read', args: { file_path: 'neighbor.md' } },
      { toolRunId: 'exit', toolName: 'ExitPlanMode', args: { allowedPrompts: [] } }
    ])
      ingestChatEvent(legacyToSessionEvent({ type: 'tool.call.started', sessionId: '', ...call }))
    const neighbor = useChatStore.getState().sessions.draft.session.messages[0].parts[0]
    useChatStore.setState({ activeKey: 's' })
    const other = useChatStore.getState().sessions.s
    const relay = relayRequest('planReview')
    const before = useChatStore.getState().sessions.draft.session
    expect(before.pendingPlanReview?.requestId).toBe(relay.id)
    ingestChatEvent(
      legacyToSessionEvent({ type: 'session.updated', sessionId: 'promoted', patch: {} })
    )
    const promoted = useChatStore.getState().sessions.promoted.session
    expect(useChatStore.getState().sessions.draft).toBeUndefined()
    expect(promoted.messages).toBe(before.messages)
    expect(promoted.pendingPlanReview).toBe(before.pendingPlanReview)
    expect(promoted.messages[0].parts[0]).toBe(neighbor)
    expect(useChatStore.getState().sessions.s).toBe(other)
    const call = partsToolCalls(promoted.messages[0].parts).find(
      (item) => item.toolUseId === 'exit'
    )!
    expect(call.input).toBe(correctedInput)
    const code = load(
      renderToStaticMarkup(
        createElement(ToolCard, {
          call,
          presentation: 'detail-body',
          transcriptPolicy: agentUiPolicy('code').transcript
        })
      )
    )
    expect(code.text()).toContain(correctedInput.plan)
    expect(code.text()).toContain(correctedInput.planFilePath)
    expect(code.text()).toContain('allowedPrompts:')
    const work = load(renderToStaticMarkup(createElement(WorkToolBody, { call })))
    expect(JSON.parse(work('section').first().find('pre').text())).toEqual(correctedInput)
    relay.resolve(APPROVAL_SAMPLE.resolved.allowPromoted as LegacySessionEvent)
    expect(approvalIds(useChatStore.getState().sessions.promoted.session)).toEqual([])
    expect(relay.events.at(-1)).toMatchObject({
      type: 'permission.resolved',
      sessionId: 'promoted'
    })
    expect(useChatStore.getState().sessions.s).toBe(other)
  })

  it('다음 queued draft를 열어도 승인은 dispatch된 draft에 붙고 늦은 해결은 다음 retry를 보존한다', () => {
    const { chatSend } = installChatStoreHarness()
    chatActions.newChat()
    expect(chatActions.send('A')).toBe(true)
    const owner = useChatStore.getState().pendingNewChatKey!
    chatActions.newChat()
    expect(chatActions.send('B')).toBe(true)
    const queued = useChatStore.getState().activeKey
    const next = useChatStore.getState().sessions[queued]
    const relay = relayRequest('planReview')
    expect(approvalIds(useChatStore.getState().sessions[owner].session)).toEqual([relay.id])
    expect(useChatStore.getState().sessions[queued]).toBe(next)
    expect(chatSend).toHaveBeenCalledTimes(1)
    // 초안의 채널 세션 idle 끝 사유(cancelled)가 턴을 닫는다(D-003) — sessionless 중단은 채널이 없다.
    ingestChatEvent(channelStateEvent('sid-owner', 'running'))
    ingestChatEvent(channelStateEvent('sid-owner', 'idle', 'cancelled'))
    expect(useChatStore.getState().pendingNewChatKey).toBe(queued)
    expect(chatSend).toHaveBeenCalledTimes(2)
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'turn.retrying',
        sessionId: '',
        attempt: 1,
        maxRetries: 3,
        error: { category: 'stream_error', message: 'retry', retryable: true }
      })
    )
    const before = useChatStore.getState()
    // 에이전트의 늦은 SDK 취소 해소 — 소유 draft 가 이미 정리돼 상태를 바꾸지 않는다.
    relay.resolve(resolvedDeny)
    expect(useChatStore.getState()).toBe(before)
    expect(useChatStore.getState().sessions[queued].session.retry?.attempt).toBe(1)
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'permission.resolved',
        approvalId: 'unknown',
        resolution: { behavior: 'deny' }
      })
    )
    expect(useChatStore.getState()).toBe(before)
  })

  it('noid 해결은 gate가 이동한 뒤에도 남은 승인 ID 소유자를 찾아 정리한다', () => {
    installPendingDraft()
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'permission.requested',
        approvalId: 'old',
        origin: 'agent',
        action: { kind: 'ask_question', request: { requestId: 'old', questions: [] } }
      })
    )
    const state = useChatStore.getState()
    useChatStore.setState({ pendingNewChatKey: null, activeKey: 's' })
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'permission.resolved',
        approvalId: 'old',
        resolution: { behavior: 'deny' }
      })
    )
    expect(approvalIds(useChatStore.getState().sessions.draft.session)).toEqual([])
    expect(useChatStore.getState().sessions.s).toBe(state.sessions.s)
  })
})

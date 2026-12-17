import type { TestWireEvent } from '../../../../../../shared/test-wire-event.testfixture'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { describe, expect, it } from 'vitest'
import type { AppMessagePart, LoadedSession } from '../../../../../../shared/ipc'
import { PLAN_REVIEW_PARTS } from '../../../../../../shared/contract-history-parts.testfixture'
import { PLAN_REVIEW_FLOWS } from '../../../../../../shared/contract-turn-events.testfixture'
import { chatReducer, initialChatState, type ChatState } from '../../reducer/chatReducer'
import { partsToolCalls } from '../../lib/parts'
import { createSegmentCache } from '../../lib/segmentCache'
import { agentUiPolicy } from '../../lib/agentPresentation'
import { ToolCard } from '../../harnesses/claude/transcript/ToolCard'
import { WorkToolBody } from '../../harnesses/claude/transcript/WorkToolBody'
import { legacyToSessionEvent } from '../../legacySessionEvent.testfixture'

const recv = (state: ChatState, event: TestWireEvent): ChatState =>
  chatReducer(state, { type: 'RECV_EVENT', event: legacyToSessionEvent(event) })
const started = (id: string, input: unknown, toolName = 'ExitPlanMode'): TestWireEvent => ({
  type: 'tool.call.started',
  sessionId: 'plan-session',
  toolRunId: id,
  toolName,
  args: input
})
const review = (
  input: Record<string, unknown>,
  source: Record<string, unknown> = {}
): Extract<TestWireEvent, { type: 'permission.requested' }> => ({
  type: 'permission.requested',
  sessionId: 'plan-session',
  approvalId: 'approval',
  origin: 'agent',
  action: {
    kind: 'plan_review',
    request: { requestId: 'approval', plan: String(input.plan ?? '') },
    input,
    providerRequest: { requestId: 'control', toolUseId: 'exit', ...source }
  }
})
const initial = (): ChatState => ({ ...initialChatState, sessionId: 'plan-session' })

function expectCards(parts: AppMessagePart[], expected: Record<string, unknown>): void {
  const calls = partsToolCalls(parts)
  const call = calls.find((item) => item.toolUseId === 'exit')!
  expect(call.input).toEqual(expected)
  const segment = createSegmentCache()
    .segmentsFor({ id: 'plan-msg', role: 'assistant', createdAt: 0, parts })
    .find((item) => item.kind === 'tools')
  expect(segment?.kind).toBe('tools')
  if (segment?.kind !== 'tools') throw new Error('missing tool segment')
  expect(segment.calls.find((item) => item.toolUseId === 'exit')?.input).toEqual(expected)
  const code = load(
    renderToStaticMarkup(
      createElement(ToolCard, {
        call,
        presentation: 'detail-body',
        transcriptPolicy: agentUiPolicy('code').transcript
      })
    )
  )
  expect(code.text()).toContain(String(expected.plan))
  expect(code.text()).toContain(String(expected.planFilePath))
  expect(code.text()).toContain('allowedPrompts:')
  const work = load(renderToStaticMarkup(createElement(WorkToolBody, { call })))
  expect(JSON.parse(work('section').first().find('pre').text())).toEqual(expected)
}

describe('0249 ΔV3 VP-35 — 계획 입력의 라이브/재로드 도구 카드', () => {
  // 에이전트가 낸 단계(`PLAN_REVIEW_FLOWS`)와 데이터가 복원한 parts(`PLAN_REVIEW_PARTS`)는 계약 표본이다(0341) — 이 시험은 두 표본을 reducer 와
  // 카드에 넣어 실시간 화면과 재로드 화면이 같은 승인 본문·경로를 보이는지만 본다. 표본이 실제 어댑터·저장 출력과 같다는 것은
  // 에이전트(`agent/app/chat-turn/planMode.contract.test.ts`)·데이터(`data/features/history/planMode.contract.test.ts`) 시험이 묶는다.
  it.each(['started-first', 'approval-first'] as const)(
    '%s: 실제 adapter·history payload·decode·reducer에서 같은 승인 본문/경로를 표시한다',
    (order) => {
      const { approved, original, orders } = PLAN_REVIEW_FLOWS
      let state = initial()
      for (const { event } of orders[order].steps) state = recv(state, event as TestWireEvent)
      expect(state.permissionMode).toBe('plan')
      const live = state.messages.flatMap((message) => message.parts)
      if (order === 'started-first') expectCards(live, approved)
      // 승인 요청이 먼저 오면 창은 늦게 온 호출을 고치지 않는다 — 예전에는 데이터 호스트 저장기가 같은 이벤트 객체를 제자리에서
      // 고쳐 화면에도 닿았지만(`writer.ts` tool.call.started), 호스트가 나뉜 뒤로는 저장기가 사본만 고친다. 재로드는 아래에서 승인 시점
      // 입력으로 같아진다. 이 간극은 0341 발견으로 보고했다 — 창이 고치게 되면 이 줄을 `expectCards(live, approved)` 로 바꾼다.
      else
        expect(partsToolCalls(live).find((call) => call.toolUseId === 'exit')?.input).toEqual(
          original
        )
      const parts = PLAN_REVIEW_PARTS as AppMessagePart[]
      const reloaded = chatReducer(initialChatState, {
        type: 'LOAD_SESSION',
        session: {
          id: 'plan-session',
          messages: [{ role: 'assistant', createdAt: 1, parts }]
        } as LoadedSession
      })
      expectCards(
        reloaded.messages.flatMap((message) => message.parts),
        approved
      )
      expect(partsToolCalls(parts).find((call) => call.toolUseId === 'neighbor')?.input).toEqual({
        file_path: 'other.md'
      })
    }
  )

  it('기존 호출 교정은 이름·id·main·세션·현재 턴 경계를 지키고 이웃/결과를 보존한다', () => {
    const original = { allowedPrompts: [] }
    const input = { ...original, plan: '# 검토한 계획', planFilePath: 'C:\\plans\\a.md' }
    let state = initial()
    state = recv(state, started('exit', original))
    state = recv(state, started('other', original))
    state = recv(state, started('exit', { child: true }, 'Read'))
    state = recv(state, {
      ...started('exit', original),
      parentToolRunId: 'parent'
    } as TestWireEvent)
    state = recv(state, {
      type: 'tool.call.completed',
      sessionId: 'plan-session',
      toolRunId: 'other',
      result: 'preserved result',
      isError: false
    })
    const before = state.messages[0].parts
    const after = recv(state, review(input)).messages[0].parts
    expect(after[0]).toMatchObject({ args: input })
    for (let index = 1; index < before.length; index++) expect(after[index]).toBe(before[index])
    for (const event of [
      review(input, { agentId: 'child' }),
      review(input, { toolUseId: 'missing' }),
      { ...review(input), sessionId: 'other-session' }
    ])
      expect(recv(state, event).messages).toBe(state.messages)
    const priorTurn = {
      ...state,
      messages: [...state.messages, { id: 'm-285', role: 'user' as const, createdAt: 2, parts: [] }]
    }
    expect(recv(priorTurn, review(input)).messages).toBe(priorTurn.messages)
  })

  it('permissionMode patch는 계획 카드·본문·입력을 보존하면서 실제 모드를 반영한다', () => {
    const input = { allowedPrompts: [], plan: '# 계획', planFilePath: 'C:\\plans\\a.md' }
    const state = recv(recv(initial(), started('exit', input)), review(input))
    const updated = recv(state, {
      type: 'session.updated',
      sessionId: 'plan-session',
      patch: { permissionMode: 'plan' }
    })
    expect(updated.permissionMode).toBe('plan')
    expect(updated.messages).toBe(state.messages)
    expect(updated.pendingPlanReview).toBe(state.pendingPlanReview)
    expect(updated.planContent).toBe(state.planContent)
    expectCards(
      updated.messages.flatMap((message) => message.parts),
      input
    )
  })
})

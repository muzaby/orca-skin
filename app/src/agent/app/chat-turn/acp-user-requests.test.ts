// 0355 AT-01 · R-01 — 사용자 응답 요청은 ACP 요청으로 처리기를 지나도 지금과 같은 카드와 결정을 낸다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// 실제 처리기 · Claude 어댑터(SDK 흉내) · 승인 요청기(`createApprovalRequester`) · 승인 중재(`ApprovalCoordinator` — 창의 응답은
// 권한 응답 채널)로 CLI 의 승인 콜백(canUseTool)을 부른다. 카드(`session.permission` 의 승인 동작)와 창의 응답에 따른 SDK
// 결정이 지금과 같다 — 세션 동안 허용은 다음 같은 도구를 카드 없이 통과시키고, 질문 답은 SDK 입력과 답 기록으로 가고, 계획
// 수정 요청은 수정 지시가 되고, 턴을 멈추면 기다리던 요청은 거부로 풀린다. 질문 카드는 도구 입력(`input`)을 싣지 않는다 —
// 소비처가 없다(D-005).
// 0364(S-12): 승인 이벤트는 만드는 자리에서 세션 이벤트다 — 요청은 `oo.action`, 해소는 `oo.resolution`.

import { tmpdir } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import { CHANNELS, type PermissionAction } from '../../../shared/ipc'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import { invokeChannel } from '../../../node/infra/ipc/test-transport.testfixture'
import type { SessionPublisher } from '../../contracts/session-publisher'
import { ApprovalCoordinator } from '../../features/approvals/coordinator'
import type { PermissionModeController } from '../../features/approvals/permission-mode-controller'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { createApprovalRequester } from './approval'

const { queryMock } = vi.hoisted(() => ({
  queryMock: vi.fn(() => ({
    async *[Symbol.asyncIterator]() {
      yield { type: 'system', subtype: 'init', session_id: 's1', model: 'm', uuid: 'init-1' }
      await new Promise(() => undefined)
    },
    setPermissionMode: vi.fn(),
    setModel: vi.fn(),
    applyFlagSettings: vi.fn(),
    interrupt: vi.fn(async () => undefined)
  }))
}))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

import { ClaudeAdapter } from '../../adapters/claude/adapter'

type CanUseTool = (
  name: string,
  input: Record<string, unknown>,
  options: object
) => Promise<unknown>
type PermissionEvent = {
  type: string
  sessionId: string
  oo?: { approvalId: string; action?: PermissionAction; resolution?: unknown }
}
const flush = (): Promise<void> => new Promise<void>((resolve) => setImmediate(resolve))

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
async function world() {
  const client = fakeClient()
  const published: PermissionEvent[] = []
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      if ('event' in input && input.event) published.push(input.event as unknown as PermissionEvent)
    }
  }
  const turn = {
    owner: client,
    controller: new AbortController(),
    dbSessionId: 's1',
    agentKind: 'code',
    pendingAskAnswers: [],
    askResolved: new Map(),
    openToolRuns: new Map(),
    stoppedSubagents: new Set(),
    subagentTaskIds: new Map()
  } as unknown as TurnContext<ClientRef>
  const permissionModes = {
    setMode: vi.fn(async () => undefined)
  } as unknown as PermissionModeController
  const approvals = new ApprovalCoordinator()
  approvals.registerHandlers({ getBySession: () => turn as never }, permissionModes, () => 'code')
  const persistence = { persist: vi.fn(), commitUserMessage: vi.fn(), flushAskAnswers: vi.fn() }
  const requestApproval = createApprovalRequester({
    wc: client,
    publisher,
    approvals,
    permissionModes,
    persistence,
    getActiveTurn: () => turn
  })
  const runtime = new SessionRuntime(new ClaudeAdapter())
  // 흉내 호출 기록은 사례 사이에 쌓인다 — 이 사례의 채널이 연 query 를 기다린다.
  const before = queryMock.mock.calls.length
  void (async () => {
    for await (const _ of runtime.send({
      sessionId: 's1',
      text: 'hello',
      promptUuid: 'u1',
      cwd: tmpdir(),
      extensions: { skills: [] },
      requestApproval
    }))
      void _
  })().catch(() => undefined)
  await vi.waitFor(() => expect(queryMock.mock.calls.length).toBeGreaterThan(before))
  for (let i = 0; i < 10; i++) await flush()
  const call = queryMock.mock.calls.at(-1) as unknown as [{ options: { canUseTool: CanUseTool } }]
  const cards = (): { approvalId: string; action: PermissionAction }[] =>
    published.flatMap(({ type, oo }) =>
      type === 'session.permission' && oo?.action
        ? [{ approvalId: oo.approvalId, action: oo.action }]
        : []
    )
  return {
    turn,
    runtime,
    persistence,
    published,
    canUseTool: call[0].options.canUseTool,
    cards,
    async card(count: number) {
      await vi.waitFor(() => expect(cards()).toHaveLength(count))
      return cards()[count - 1]
    },
    respond: (approvalId: string, resolution: unknown) =>
      invokeChannel(CHANNELS.permissionRespond, { approvalId, resolution }, client)
  }
}

const call = (toolUseID: string, requestId: string): object => ({
  toolUseID,
  requestId,
  signal: new AbortController().signal
})
const provider = (requestId: string, toolUseId: string): object => ({
  requestId,
  toolUseId,
  generation: expect.any(String)
})

describe('0355 AT-01 사용자 응답 요청의 카드와 결정', () => {
  it('위험 도구 — 카드는 도구 이름·입력·공급자 좌표이고, 세션 동안 허용하면 다음 같은 도구는 카드 없이 통과한다', async () => {
    const w = await world()
    const asked = w.canUseTool('Bash', { command: 'ls' }, call('toolu_1', 'r1'))
    const card = await w.card(1)
    expect(card.action).toEqual({
      kind: 'tool_approval',
      toolName: 'Bash',
      input: { command: 'ls' },
      providerRequest: provider('r1', 'toolu_1')
    })
    await w.respond(card.approvalId, {
      behavior: 'allow',
      updatedPermissions: [{ toolName: 'Bash', scope: 'session' }]
    })
    expect(await asked).toEqual({ behavior: 'allow', updatedInput: { command: 'ls' } })
    expect(w.published).toContainEqual(
      expect.objectContaining({
        type: 'session.permission',
        oo: {
          approvalId: card.approvalId,
          resolution: expect.objectContaining({ behavior: 'allow' })
        }
      })
    )
    expect(await w.canUseTool('Bash', { command: 'pwd' }, call('toolu_2', 'r2'))).toEqual({
      behavior: 'allow',
      updatedInput: { command: 'pwd' }
    })
    expect(w.cards()).toHaveLength(1)
    w.runtime.close()
  })

  it('질문 — 카드는 질문 목록이고(입력 없음), 답은 SDK 입력과 답 기록으로 간다', async () => {
    const w = await world()
    const questions = [
      {
        question: 'Pick one?',
        header: 'Pick',
        multiSelect: false,
        options: [
          { label: 'A', description: 'first' },
          { label: 'B', description: 'second' }
        ]
      }
    ]
    const asked = w.canUseTool('AskUserQuestion', { questions }, call('toolu_q', 'rq'))
    const card = await w.card(1)
    expect(card.action).toEqual({
      kind: 'ask_question',
      request: { requestId: card.approvalId, questions },
      providerRequest: provider('rq', 'toolu_q')
    })
    await w.respond(card.approvalId, {
      behavior: 'allow',
      updatedInput: { answers: { 'Pick one?': 'B' }, response: '메모' }
    })
    expect(await asked).toEqual({
      behavior: 'allow',
      updatedInput: { questions, answers: { 'Pick one?': 'B' }, response: '메모' }
    })
    expect(w.turn.pendingAskAnswers).toEqual([
      { toolUseId: 'toolu_q', answers: { 'Pick one?': 'B' }, response: '메모' }
    ])
    w.runtime.close()
  })

  it('계획 검토 — 카드는 계획 글이고, 수정 요청은 수정 지시로 SDK 에 간다', async () => {
    const w = await world()
    const asked = w.canUseTool('ExitPlanMode', { plan: '# 계획' }, call('toolu_p', 'rp'))
    const card = await w.card(1)
    expect(card.action).toEqual({
      kind: 'plan_review',
      request: { requestId: card.approvalId, plan: '# 계획' },
      input: expect.objectContaining({ plan: '# 계획' }),
      providerRequest: provider('rp', 'toolu_p')
    })
    await w.respond(card.approvalId, { behavior: 'deny', message: '더 짧게' })
    expect(await asked).toEqual({ behavior: 'deny', message: '사용자 수정 요청: 더 짧게' })
    w.runtime.close()
  })

  it('턴을 멈추면 기다리던 요청은 거부로 풀린다', async () => {
    const w = await world()
    const asked = w.canUseTool('Bash', { command: 'rm -rf out' }, call('toolu_3', 'r3'))
    const card = await w.card(1)
    w.turn.controller.abort()
    expect(await asked).toEqual({ behavior: 'deny', message: '사용자가 도구 실행을 거부했습니다.' })
    await vi.waitFor(() =>
      expect(w.published).toContainEqual({
        type: 'session.permission',
        sessionId: 's1',
        oo: { approvalId: card.approvalId, resolution: { behavior: 'deny' } }
      })
    )
    w.runtime.close()
  })
})

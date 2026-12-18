/**
 * VP-02 · ST-01 · AC1 (agent side, coordinator) — 입력·steer 커밋과 이벤트의 라이브 순서.
 * 번호(메시지 키) 배정과 저장 스트림 프레임은 `persistence-sender.scenarios.test.ts` 가, 저장·재로드는
 * 데이터 쪽 `persistence-receiver.message-identity.test.ts` 가 같은 계약 표본으로 본다.
 */
import { describe, expect, it } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { sessionEventTypeOf, type SessionEvent } from '../../../shared/session-events'
import { publisherOver } from './turn-publisher.testfixture'
import { BackgroundTaskTracker } from './background-tasks'
import { PendingMessageQueue } from './pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from './turn-coordinator'
import type { TurnPersistSink } from './turn-sinks'

// 세션 이벤트 빌더 — 처리기가 만드는 모양(ACP 갱신 + 처리기 사실 `oo`)을 그대로 쓴다.
const acpOf = (sessionId: string, update: Record<string, unknown>): SessionEvent =>
  ({ type: sessionEventTypeOf(update as never), sessionId, acp: update }) as unknown as SessionEvent
const agentMessage = (sessionId: string, text: string): SessionEvent =>
  acpOf(sessionId, { sessionUpdate: 'agent_message', content: { type: 'text', text } })
const toolStart = (sessionId: string, toolCallId: string, command: string): SessionEvent =>
  acpOf(sessionId, {
    sessionUpdate: 'tool_call_update',
    toolCallId,
    status: 'in_progress',
    name: 'Bash',
    title: 'Bash',
    rawInput: { command }
  })
const toolDone = (sessionId: string, toolCallId: string, rawOutput: unknown): SessionEvent =>
  acpOf(sessionId, { sessionUpdate: 'tool_call_update', toolCallId, status: 'completed', rawOutput })
const idle = (sessionId: string): SessionEvent =>
  acpOf(sessionId, { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' })
// 삽입 확정 — 처리기가 보낸 prompt 가 하네스에 삽입됐다는 사실(`prompt.accepted`, 행 번호 없음).
const steerEcho = (sessionId: string, text: string, uuid: string): SessionEvent =>
  ({ type: 'prompt.accepted', sessionId, oo: { text, uuid } }) as unknown as SessionEvent
// 줄 이름 — ACP 갱신이면 `갱신종류:상태`, 아니면 세션 이벤트 종류.
const labelOf = (ev: SessionEvent): string => {
  const acp = (ev as { acp?: { sessionUpdate?: string; status?: string; state?: string } }).acp
  if (!acp) return ev.type
  return `${acp.sessionUpdate}:${acp.status ?? acp.state ?? ''}`.replace(/:$/, '')
}

describe('VP-02 ST-01 message-identity integration (coordinator)', () => {
  it('steer 입력 커밋은 늦게 온 도구 결과보다 먼저 저장 쪽과 창에 도착한다', async () => {
    const sessionId = 's1'
    const turn = {
      owner: { id: 1 },
      controller: new AbortController(),
      agentKind: 'code',
      dbSessionId: sessionId,
      currentAssistantMessageId: null,
      assistantText: '',
      providerKey: null,
      askResolved: new Map(),
      openToolRuns: new Map(),
      stoppedSubagents: new Set(),
      askPendingIds: [],
      pendingAskAnswers: [],
      subagentTaskIds: new Map(),
      subagentTypes: new Map(),
      blockedSubagents: new Set()
    } as unknown as TurnContext<ClientRef>
    const queue = new PendingMessageQueue()
    queue.enqueue(sessionId, { text: 'initial prompt' }, 1, 'req-1')
    const first = queue.reserveHeld(sessionId)!
    queue.commitMany(sessionId, [first])
    queue.enqueue(sessionId, { text: 'mid steer prompt' }, 2, 'steer-1')
    const steer = queue.reserveHeld(sessionId)!
    queue.commitMany(sessionId, [steer])
    const runtime = {
      send: async function* () {
        yield agentMessage(sessionId, 'assistant A text')
        yield toolStart(sessionId, 'tool-x', 'echo x')
        yield steerEcho(sessionId, steer.text, steer.uuid)
        yield agentMessage(sessionId, 'assistant B text')
        yield toolDone(sessionId, 'tool-x', 'late X result')
        yield idle(sessionId)
      }
    } as unknown as CoordinatorRuntime
    // 저장 쪽(sink)과 창이 본 것을 각각 순서대로 적는다.
    const stored: string[] = []
    const window: string[] = []
    let rows = 0
    const persist: TurnPersistSink<ClientRef> = {
      persist: (_turn, ev) => void stored.push(labelOf(ev)),
      flushAskAnswers: () => {},
      commitUserMessage: (_turn, batch) => {
        stored.push('commit:' + batch.text)
        return ++rows
      }
    }
    const committedTexts: string[] = []
    // 사용자 행 커밋은 `prompt.accepted` 가 행 번호(`oo.rowId`)와 함께 나간 것이다.
    const record = (ev: SessionEvent): void => {
      const oo = ev.oo as { rowId?: number; text?: string } | undefined
      if (ev.type === 'prompt.accepted' && oo?.rowId !== undefined) {
        committedTexts.push(oo.text ?? '')
        window.push('prompt.accepted')
      }
    }
    const publisher = publisherOver<ClientRef>(
      { relay: (_turn, ev) => record(ev), forward: (_owner, ev) => record(ev) },
      [(turn, ev) => persist.persist(turn, ev), (_turn, ev) => void window.push(labelOf(ev))],
      { forwardTurn: false }
    )
    const coordinator = new TurnCoordinator({
      runtime,
      publisher,
      persist,
      registry: { promote: () => {} },
      classifyError: () => ({ category: 'stream_error', message: 'failed', retryable: false }),
      activeTurns: { begin: () => {}, confirm: () => {}, end: () => {} },
      backgroundTasks: new BackgroundTaskTracker(),
      pendingMessages: queue,
      persistResponseBoundaries: () => false
    })
    await coordinator.run(
      turn,
      { sessionId, text: first.text, promptUuid: first.uuid } as TurnRequest,
      { sharedPathProjectId: null }
    )
    expect(committedTexts).toEqual(['initial prompt', 'mid steer prompt'])
    // 저장 쪽: 첫 입력 → A 와 도구 → steer 커밋 → B → 늦은 도구 결과(steer 뒤) → 사용량.
    expect(stored).toEqual([
      'commit:initial prompt',
      'agent_message',
      'tool_call_update:in_progress',
      'commit:mid steer prompt',
      'agent_message',
      'tool_call_update:completed',
      'state_update:idle'
    ])
    // 창: 같은 이벤트 열에 두 입력 커밋 알림이 각 커밋 자리에 끼어 있다.
    expect(window).toEqual([
      'prompt.accepted',
      'agent_message',
      'tool_call_update:in_progress',
      'prompt.accepted',
      'agent_message',
      'tool_call_update:completed',
      'state_update:idle'
    ])
  })
})

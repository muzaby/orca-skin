/**
 * VP-02 · ST-01 · AC1 (agent side, coordinator) — 입력·steer 커밋과 이벤트의 라이브 순서.
 * 번호(메시지 키) 배정과 저장 스트림 프레임은 `persistence-sender.scenarios.test.ts` 가, 저장·재로드는
 * 데이터 쪽 `persistence-receiver.message-identity.test.ts` 가 같은 계약 표본으로 본다.
 */
import { describe, expect, it } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionEvent } from '../../../shared/session-events'
import { sessionEventOfAcp } from '../../contracts/session-facts'
import { publisherOver } from './turn-publisher.testfixture'
import { BackgroundTaskTracker } from './background-tasks'
import { PendingMessageQueue } from './pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from './turn-coordinator'
import type { TurnPersistSink } from './turn-sinks'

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
        yield sessionEventOfAcp(sessionId, {
          sessionUpdate: 'agent_message',
          messageId: 'a1',
          content: [{ type: 'text', text: 'assistant A text' }]
        })
        yield sessionEventOfAcp(sessionId, {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tool-x',
          status: 'in_progress',
          name: 'Bash',
          rawInput: { command: 'echo x' }
        })
        yield {
          type: 'processor.inserted',
          sessionId,
          text: steer.text,
          uuid: steer.uuid
        } as const
        yield sessionEventOfAcp(sessionId, {
          sessionUpdate: 'agent_message',
          messageId: 'a2',
          content: [{ type: 'text', text: 'assistant B text' }]
        })
        yield sessionEventOfAcp(sessionId, {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tool-x',
          status: 'completed',
          rawOutput: 'late X result'
        })
        yield sessionEventOfAcp(sessionId, {
          sessionUpdate: 'usage_update',
          used: 0,
          size: 1,
          _meta: { 'com.orcinus-orca/usage': {} }
        })
      }
    } as unknown as CoordinatorRuntime
    // 저장 쪽(sink)과 창이 본 것을 각각 순서대로 적는다.
    const stored: string[] = []
    const window: string[] = []
    let rows = 0
    const persist: TurnPersistSink<ClientRef> = {
      persist: (_turn, ev) => void stored.push(ev.type),
      flushAskAnswers: () => {},
      commitUserMessage: (_turn, batch) => {
        stored.push('commit:' + batch.text)
        return ++rows
      }
    }
    const committedTexts: string[] = []
    const record = (ev: SessionEvent): void => {
      if (ev.type === 'prompt.accepted') {
        committedTexts.push(String(ev.oo?.text))
        window.push('prompt.accepted')
      }
    }
    const publisher = publisherOver<ClientRef>(
      { relay: (_turn, ev) => record(ev), forward: (_owner, ev) => record(ev) },
      [(turn, ev) => persist.persist(turn, ev as never), (_turn, ev) => void window.push(ev.type)],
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
      'session.message',
      'session.tool',
      'commit:mid steer prompt',
      'session.message',
      'session.tool',
      'session.state'
    ])
    // 창: 같은 이벤트 열에 두 입력 커밋 알림이 각 커밋 자리에 끼어 있다.
    expect(window).toEqual([
      'prompt.accepted',
      'session.message',
      'session.tool',
      'prompt.accepted',
      'session.message',
      'session.tool',
      'session.state'
    ])
  })
})

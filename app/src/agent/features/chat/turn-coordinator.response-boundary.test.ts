import { describe, it, expect } from 'vitest'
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

const turnFor = (): TurnContext<ClientRef> =>
  ({
    owner: { id: 1 },
    controller: new AbortController(),
    agentKind: 'work',
    dbSessionId: 's1',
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
  }) as unknown as TurnContext<ClientRef>
const text: SessionEvent = sessionEventOfAcp('s1', {
  sessionUpdate: 'agent_message',
  messageId: 'a1',
  content: [{ type: 'text', text: 'searchable answer' }]
})

describe('Work response boundary composition', () => {
  it('persists the coordinator stream around initial and steer commits in live order, without response boundaries (D-006)', async () => {
    const turn = turnFor()
    const queue = new PendingMessageQueue()
    queue.enqueue('s1', { text: 'initial' }, 1, 'first')
    const first = queue.reserveHeld('s1')!
    queue.commitMany('s1', [first])
    queue.enqueue('s1', { text: 'steer' }, 2, 'second')
    const second = queue.reserveHeld('s1')!
    queue.commitMany('s1', [second])
    const runtime = {
      send: async function* () {
        yield text
        yield {
          type: 'processor.inserted',
          sessionId: 's1',
          text: second.text,
          uuid: second.uuid
        } as const
        yield text
        yield sessionEventOfAcp('s1', {
          sessionUpdate: 'usage_update',
          used: 0,
          size: 1,
          _meta: { 'com.orcinus-orca/usage': {} }
        })
      }
    } as unknown as CoordinatorRuntime
    // 저장 쪽에 간 것과 창에 간 것을 한 열로 기록한다 — 둘의 순서가 곧 라이브 순서다.
    const order: string[] = []
    const live: SessionEvent[] = []
    const persist: TurnPersistSink<ClientRef> = {
      persist: (_turn, ev) => void order.push('persist:' + ev.type),
      flushAskAnswers: () => {},
      commitUserMessage: (_turn, batch) => {
        order.push('commit:' + batch.text)
        return order.filter((entry) => entry.startsWith('commit:')).length
      }
    }
    const publisher = publisherOver<ClientRef>(
      {
        relay: (_turn, event) => {
          live.push(event)
        },
        forward: (_owner, event) => {
          live.push(event)
        }
      },
      [(turn, ev) => persist.persist(turn, ev as never), (_turn, ev) => void live.push(ev)],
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
      persistResponseBoundaries: () => true
    })
    await coordinator.run(
      turn,
      { sessionId: 's1', text: first.text, promptUuid: first.uuid } as TurnRequest,
      { sharedPathProjectId: null }
    )
    // D-006: 조정자는 응답 경계(`response.boundary`)를 내지 않는다 — 구간 가장자리는 수명 기계의 상태 갱신이 정한다.
    expect(
      live.filter((event) => (event as { type: string }).type === 'response.boundary')
    ).toEqual([])
    expect(live[0]).toMatchObject({ type: 'prompt.accepted', oo: { text: 'initial' } })
    // 저장 쪽도 같은 순서로 받는다 — 첫 입력 커밋은 첫 응답 앞, steer 커밋은 첫 응답 뒤 둘째 응답 앞.
    expect(order.filter((entry) => entry.startsWith('commit:'))).toEqual([
      'commit:initial',
      'commit:steer'
    ])
    const firstResponse = order.indexOf('persist:session.message')
    const secondResponse = order.lastIndexOf('persist:session.message')
    expect(order.indexOf('commit:initial')).toBeLessThan(firstResponse)
    expect(order.indexOf('commit:steer')).toBeGreaterThan(firstResponse)
    expect(order.indexOf('commit:steer')).toBeLessThan(secondResponse)
  })
})

import { describe, it, expect } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { OoBusEvents } from '../../contracts/bus-events'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { NormalizedEvent } from '../../../shared/ipc'
import { TypedBus } from '../../infra/bus'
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
const text: NormalizedEvent = {
  type: 'message.completed',
  sessionId: 's1',
  message: { text: 'searchable answer' }
}

describe('Work response boundary composition', () => {
  it('persists the actual coordinator stream around initial and steer user commits in live order', async () => {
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
          type: 'input.echo',
          sessionId: 's1',
          text: second.text,
          uuid: second.uuid
        } as const
        yield text
        yield { type: 'telemetry', sessionId: 's1' } as const
      }
    } as unknown as CoordinatorRuntime
    // 저장 쪽에 간 것과 창에 간 것을 한 열로 기록한다 — 둘의 순서가 곧 라이브 순서다.
    const order: string[] = []
    const live: NormalizedEvent[] = []
    const persist: TurnPersistSink<ClientRef> = {
      persist: (_turn, ev) => void order.push('persist:' + ev.type),
      flushAskAnswers: () => {},
      commitUserMessage: (_turn, batch) => {
        order.push('commit:' + batch.text)
        return order.filter((entry) => entry.startsWith('commit:')).length
      }
    }
    const bus = new TypedBus<OoBusEvents<ClientRef>>()
    bus.on('turn.event', ({ turn, ev }) => persist.persist(turn, ev), { critical: true })
    bus.on('turn.event', ({ ev }) => live.push(ev))
    const coordinator = new TurnCoordinator({
      runtime,
      bus,
      persist,
      forward: {
        relay: (_turn, event) => {
          live.push(event)
        },
        forward: (_owner, event) => {
          live.push(event)
        }
      },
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
    const boundaries = live
      .filter((event) => event.type === 'response.boundary')
      .map((event) => event.boundary)
    expect(boundaries.map((boundary) => boundary.phase)).toEqual(['begin', 'end', 'begin', 'end'])
    expect(boundaries[1]).toMatchObject({ outcome: 'unknown' })
    expect(boundaries[3]).toMatchObject({ outcome: 'ended' })
    expect(live[0]).toMatchObject({ type: 'message.committed', text: 'initial' })
    // 저장 쪽도 같은 경계를 같은 순서로 받는다 — 첫 입력과 steer 커밋이 각 응답을 가른다.
    expect(order.filter((entry) => entry.startsWith('commit:'))).toEqual([
      'commit:initial',
      'commit:steer'
    ])
    const persistedBoundaries = order.filter((entry) => entry === 'persist:response.boundary')
    expect(persistedBoundaries).toHaveLength(boundaries.length)
    expect(order.indexOf('commit:initial')).toBeLessThan(order.indexOf('persist:response.boundary'))
    expect(order.indexOf('commit:steer')).toBeGreaterThan(
      order.indexOf('persist:response.boundary')
    )
  })
})

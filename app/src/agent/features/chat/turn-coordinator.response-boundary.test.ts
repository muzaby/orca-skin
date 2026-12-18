import { describe, it, expect } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { sessionEventTypeOf, type SessionEvent } from '../../../shared/session-events'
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

// 세션 이벤트 빌더 — 처리기가 만드는 모양(ACP 갱신 + 처리기 사실 `oo`)을 그대로 쓴다.
const acpOf = (sessionId: string, update: Record<string, unknown>): SessionEvent =>
  ({ type: sessionEventTypeOf(update as never), sessionId, acp: update }) as unknown as SessionEvent
const answer = (sessionId: string, text: string): SessionEvent =>
  acpOf(sessionId, { sessionUpdate: 'agent_message', content: { type: 'text', text } })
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
        yield answer('s1', 'searchable answer')
        yield steerEcho('s1', second.text, second.uuid)
        yield answer('s1', 'searchable answer')
        yield idle('s1')
      }
    } as unknown as CoordinatorRuntime
    // 저장 쪽에 간 것과 창에 간 것을 한 열로 기록한다 — 둘의 순서가 곧 라이브 순서다.
    const order: string[] = []
    const live: SessionEvent[] = []
    const persist: TurnPersistSink<ClientRef> = {
      persist: (_turn, ev) => void order.push('persist:' + labelOf(ev)),
      flushAskAnswers: () => {},
      commitUserMessage: (_turn, batch) => {
        order.push('commit:' + batch.text)
        return order.filter((entry) => entry.startsWith('commit:')).length
      }
    }
    const publisher = publisherOver<ClientRef>(
      {
        relay: (_turn, event) => {
          live.push(event as SessionEvent)
        },
        forward: (_owner, event) => {
          live.push(event as SessionEvent)
        }
      },
      [(turn, ev) => persist.persist(turn, ev), (_turn, ev) => void live.push(ev)],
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
    // D-006: 응답 경계(`response.boundary`)는 어휘에서 퇴역했다 — 라이브 열 전체가 입력 커밋·응답·끝 상태만 담는다.
    // 구간 가장자리는 수명 기계의 상태 갱신이 정한다.
    expect(live.map(labelOf)).toEqual([
      'prompt.accepted',
      'agent_message',
      'prompt.accepted',
      'agent_message',
      'state_update:idle'
    ])
    expect(live[0]).toMatchObject({ type: 'prompt.accepted', oo: { text: 'initial', rowId: 1 } })
    // 저장 쪽도 같은 순서로 받는다 — 첫 입력 커밋은 첫 응답 앞, steer 커밋은 첫 응답 뒤 둘째 응답 앞.
    expect(order.filter((entry) => entry.startsWith('commit:'))).toEqual([
      'commit:initial',
      'commit:steer'
    ])
    const firstResponse = order.indexOf('persist:agent_message')
    const secondResponse = order.lastIndexOf('persist:agent_message')
    expect(order.indexOf('commit:initial')).toBeLessThan(firstResponse)
    expect(order.indexOf('commit:steer')).toBeGreaterThan(firstResponse)
    expect(order.indexOf('commit:steer')).toBeLessThan(secondResponse)
  })
})

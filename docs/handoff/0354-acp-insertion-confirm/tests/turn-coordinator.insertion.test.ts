// 0354 ST-02 · SD-02 — 턴 조정자는 삽입 확정 런타임에서 확정 신호로만 사용자 메시지를 확정한다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 삽입 확정 런타임(`confirmsByInsertion`)은 첫 모델 출력으로 확정하지 않는다 — 확정 신호(`processor.inserted`, 처리기의 삽입
// 표지)가 온 뒤 다음 내용을 저장하기 전에 사용자 메시지를 커밋한다. 새 세션에서 세션 확정(세션 설정을 실은
// `session.info`)보다 먼저 온 확정 신호는 세션 확정 뒤에 적용해 다음 내용 앞에서 커밋한다. 지금 길 런타임은 지금처럼 첫
// 모델 출력이 확정한다.
// 0364(S-12): 처리기 이벤트는 옛 이벤트가 아니라 세션 이벤트와 처리기 사실이다. 상태 갱신은 내용이 아니라서 커밋하지 않는다.

import { describe, expect, it, vi } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionPublisher } from '../../contracts/session-publisher'
import { BackgroundTaskTracker } from './background-tasks'
import { PendingMessageQueue } from './pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from './turn-coordinator'
import type { TurnPersistSink } from './turn-sinks'

// 턴 이벤트가 실은 ACP 갱신의 이름(없으면 이벤트 종류).
const labelOf = (event: unknown): string => {
  const { type, acp } = event as { type: string; acp?: { sessionUpdate?: string } }
  return acp?.sessionUpdate ?? type
}

const throwable = { category: 'stream_error', message: 'Failure', retryable: false } as const

async function run(
  events: (batchUuid: string) => object[],
  options: { byInsertion?: boolean; newSession?: boolean } = {}
): Promise<{ timeline: string[]; open: number }> {
  const queue = new PendingMessageQueue()
  const key = options.newSession ? 'draft' : 's1'
  queue.enqueue(key, { text: 'Question' }, 100, 'item-1')
  const batch = queue.reserveItem(key, 'item-1', 'chain')!
  queue.commitMany(key, [batch])
  const timeline: string[] = []
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      if (input.route === 'turn') timeline.push(`event ${labelOf(input.event)}`)
    }
  }
  const persist: TurnPersistSink<ClientRef> = {
    persist: vi.fn(),
    commitUserMessage: (_turn, commit) => {
      timeline.push(`commit ${commit.text} ${String(commit.nativeMessageId)}`)
      return 1
    },
    flushAskAnswers: vi.fn()
  }
  const turn = {
    owner: { id: 1 },
    controller: new AbortController(),
    ...(options.newSession ? { queueKey: 'draft' } : { dbSessionId: 's1' }),
    titleAdapter: { id: 'claude' },
    agentKind: 'code',
    openToolRuns: new Map(),
    askResolved: new Map(),
    stoppedSubagents: new Set(),
    subagentTaskIds: new Map()
  } as unknown as TurnContext<ClientRef>
  async function* stream(): AsyncIterable<object> {
    yield* events(batch.uuid)
  }
  const runtime = {
    ...(options.byInsertion ? { confirmsByInsertion: true } : {}),
    send: stream,
    listen: stream
  } as unknown as CoordinatorRuntime
  const coordinator = new TurnCoordinator({
    runtime,
    publisher,
    persist,
    activeTurns: { begin: vi.fn(), end: vi.fn(), confirm: vi.fn() },
    registry: {
      promote: (target: TurnContext<ClientRef>, sessionId: string) => {
        target.dbSessionId = sessionId
      }
    },
    classifyError: () => throwable,
    backgroundTasks: new BackgroundTaskTracker(),
    pendingMessages: queue,
    persistResponseBoundaries: () => false,
    clock: () => 1234,
    newId: () => 'id'
  })
  await coordinator.run(
    turn,
    {
      sessionId: options.newSession ? null : 's1',
      text: batch.text,
      promptUuid: batch.uuid
    } as TurnRequest,
    { sharedPathProjectId: null }
  )
  return { timeline, open: queue.counts('s1').deliveryPendingCount }
}

const running = {
  type: 'session.state',
  sessionId: 's1',
  acp: { sessionUpdate: 'state_update', state: 'running' }
}
const delta = {
  type: 'session.message',
  sessionId: 's1',
  acp: {
    sessionUpdate: 'agent_message_chunk',
    messageId: 'a1',
    content: { type: 'text', text: 'answer' }
  }
}
const idle = {
  type: 'session.state',
  sessionId: 's1',
  acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
}
const confirmed = {
  type: 'session.info',
  sessionId: 's1',
  acp: { sessionUpdate: 'session_info_update' },
  oo: { patch: {} }
}
const inserted = (uuid: string): object => ({
  type: 'processor.inserted',
  sessionId: 's1',
  text: 'Question',
  uuid,
  nativeMessageId: 'msg-1'
})

describe('0354 ST-02 조정자의 삽입 확정', () => {
  it('삽입 확정 런타임은 첫 모델 출력으로 확정하지 않는다 — 확정 신호가 없으면 사용자 메시지는 커밋되지 않고 예약이 남는다', async () => {
    const result = await run(() => [running, delta, idle], { byInsertion: true })
    expect(result.timeline).toEqual([
      'event state_update',
      'event agent_message_chunk',
      'event state_update'
    ])
    expect(result.open).toBe(1)
  })

  it('확정 신호 뒤 다음 내용을 저장하기 전에 사용자 메시지를 커밋한다(nativeMessageId = 삽입 messageId)', async () => {
    const result = await run((uuid) => [running, inserted(uuid), delta, idle], {
      byInsertion: true
    })
    expect(result.timeline).toEqual([
      'event state_update',
      'commit Question msg-1',
      'event agent_message_chunk',
      'event state_update'
    ])
    expect(result.open).toBe(0)
  })

  it('새 세션 — 세션 확정보다 먼저 온 확정 신호는 세션 확정 뒤 다음 내용 앞에서 커밋한다', async () => {
    const result = await run((uuid) => [inserted(uuid), confirmed, running, delta, idle], {
      byInsertion: true,
      newSession: true
    })
    expect(result.timeline).toEqual([
      'event session_info_update',
      'event state_update',
      'commit Question msg-1',
      'event agent_message_chunk',
      'event state_update'
    ])
    expect(result.open).toBe(0)
  })

  it('지금 길 런타임은 지금처럼 첫 모델 출력이 확정한다', async () => {
    const result = await run(() => [running, delta, idle])
    expect(result.timeline).toEqual([
      'event state_update',
      'commit Question undefined',
      'event agent_message_chunk',
      'event state_update'
    ])
    expect(result.open).toBe(0)
  })
})

// 0354 표 C3 · MD-03 · VP-08 — 턴 조정자 삽입 확정 단위 시험(ST-02 밖 분기).
//
// listen 턴 확정, 세션 확정 전 복수 신호 차례 커밋, 세션 id 불일치 무시,
// 지금 길 런타임의 세션 확정 전 echo 버림, 삽입 확정 런타임이 응답 경계를 내지 않음(D-006)을 잠근다.

import { describe, expect, it, vi } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import {
  sessionEventOfAcp,
  sessionPatchEvent,
  type ProcessorEvent
} from '../../contracts/session-facts'
import type { SessionPublisher } from '../../contracts/session-publisher'
import { BackgroundTaskTracker } from './background-tasks'
import { PendingMessageQueue } from './pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from './turn-coordinator'
import type { TurnKind } from './turn-policy'
import type { TurnPersistSink } from './turn-sinks'

const throwable = { category: 'stream_error', message: 'Failure', retryable: false } as const

async function runScenario(
  events: (uuids: string[]) => ProcessorEvent[],
  options: {
    byInsertion?: boolean
    newSession?: boolean
    kind?: TurnKind
    itemCount?: number
    persistResponseBoundaries?: boolean
  } = {}
): Promise<{ timeline: string[]; open: number; boundaries: string[] }> {
  const queue = new PendingMessageQueue()
  const key = options.newSession ? 'draft' : 's1'
  const count = options.itemCount ?? 1
  const batches: NonNullable<ReturnType<PendingMessageQueue['reserveItem']>>[] = []
  for (let i = 1; i <= count; i += 1) {
    queue.enqueue(key, { text: `Question ${i}` }, 100 + i, `item-${i}`)
    const batch = queue.reserveItem(key, `item-${i}`, 'chain')!
    batches.push(batch)
  }
  queue.commitMany(key, batches)

  const timeline: string[] = []
  const boundaries: string[] = []
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      if (input.route === 'turn') {
        timeline.push(`event ${input.event.type}`)
        if ((input.event as { type: string }).type === 'response.boundary')
          boundaries.push('boundary')
      }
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

  async function* stream(): AsyncIterable<ProcessorEvent> {
    yield* events(batches.map((b) => b.uuid))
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
    persistResponseBoundaries: () => options.persistResponseBoundaries === true,
    clock: () => 1234,
    newId: () => 'id'
  })

  await coordinator.run(
    turn,
    {
      sessionId: options.newSession ? null : 's1',
      text: batches.at(-1)!.text,
      promptUuid: batches.at(-1)!.uuid,
      ...(batches.length > 1 ? { preludes: batches.slice(0, -1) } : {})
    } as TurnRequest,
    { sharedPathProjectId: null, ...(options.kind ? { kind: options.kind } : {}) }
  )

  return { timeline, open: queue.counts('s1').deliveryPendingCount, boundaries }
}

const delta: ProcessorEvent = sessionEventOfAcp('s1', {
  sessionUpdate: 'agent_message_chunk',
  messageId: 'm1',
  content: { type: 'text', text: 'answer' }
})
const telemetry: ProcessorEvent = sessionEventOfAcp('s1', {
  sessionUpdate: 'usage_update',
  used: 0,
  size: 1,
  _meta: { 'com.orcinus-orca/usage': {} }
})
const confirmedSession: ProcessorEvent = sessionPatchEvent('s1', {})

describe('TurnCoordinator 삽입 확정 — 0354 표 C3 (VP-08)', () => {
  it('삽입 확정 런타임의 listen 턴에서도 확정 신호가 사용자 메시지를 확정·커밋한다', async () => {
    const result = await runScenario(
      ([uuid]) => [
        {
          type: 'processor.inserted',
          sessionId: 's1',
          text: 'Question 1',
          uuid,
          nativeMessageId: 'msg-listen'
        },
        delta,
        telemetry
      ],
      { byInsertion: true, kind: 'listen' }
    )
    expect(result.timeline).toEqual([
      'commit Question 1 msg-listen',
      'event session.message',
      'event session.state'
    ])
    expect(result.open).toBe(0)
  })

  it('세션 확정 전 확정 신호 여럿은 세션 확정 뒤 차례대로 커밋된다', async () => {
    const result = await runScenario(
      ([u1, u2]) => [
        {
          type: 'processor.inserted',
          sessionId: 's1',
          text: 'Question 1',
          uuid: u1,
          nativeMessageId: 'm1'
        },
        {
          type: 'processor.inserted',
          sessionId: 's1',
          text: 'Question 2',
          uuid: u2,
          nativeMessageId: 'm2'
        },
        confirmedSession,
        delta,
        telemetry
      ],
      { byInsertion: true, newSession: true, itemCount: 2 }
    )
    expect(result.timeline).toEqual([
      'event session.info',
      'commit Question 1 m1',
      'commit Question 2 m2',
      'event session.message',
      'event session.state'
    ])
    expect(result.open).toBe(0)
  })

  it('세션 id 가 다른 확정 신호는 적용하지 않는다(세션 확정 전·후 모두)', async () => {
    const result = await runScenario(
      ([uuid]) => [
        {
          type: 'processor.inserted',
          sessionId: 'other-session',
          text: 'Question 1',
          uuid,
          nativeMessageId: 'm-other'
        },
        confirmedSession,
        {
          type: 'processor.inserted',
          sessionId: 'other-session',
          text: 'Question 1',
          uuid,
          nativeMessageId: 'm-other-2'
        },
        delta,
        telemetry
      ],
      { byInsertion: true, newSession: true }
    )
    expect(result.timeline).toEqual([
      'event session.info',
      'event session.message',
      'event session.state'
    ])
    expect(result.open).toBe(1)
  })

  it('지금 길 런타임의 세션 확정 전 echo 는 버린다(세션 확정 뒤 커밋되지 않는다)', async () => {
    const result = await runScenario(
      ([uuid]) => [
        {
          type: 'processor.inserted',
          sessionId: 's1',
          text: 'Question 1',
          uuid,
          nativeMessageId: 'm-early'
        },
        confirmedSession,
        telemetry
      ],
      { byInsertion: false, newSession: true }
    )
    expect(result.timeline).toEqual([
      'event session.info',
      'event session.state',
      'commit Question 1 m-early'
    ])
    expect(result.open).toBe(0)
  })

  it('삽입 확정 런타임은 응답 경계를 조정자가 내지 않는다 — 구간 가장자리는 수명 기계의 구간 id 가 정한다(0360 D-006)', async () => {
    const result = await runScenario(
      ([uuid]) => [
        {
          type: 'processor.inserted',
          sessionId: 's1',
          text: 'Question 1',
          uuid,
          nativeMessageId: 'm-bound'
        },
        delta,
        telemetry
      ],
      { byInsertion: true }
    )
    // D-006: `response.boundary` 생산을 지웠다 — 구간은 상태 갱신의 `_meta` 구간 id 로 열리고 닫힌다.
    expect(result.boundaries).toEqual([])
    expect(result.open).toBe(0)
  })
})

// 대화 실패 시나리오 — 같은 입력 열을 코디네이터 단독 시험(가짜 sink)과 송신기 시험(가짜 링크)이 쓴다.
// 일곱 가지 출처가 두 번씩(시도 1·2) 턴을 돈다. 데이터 호스트는 모른다 — 세션 행·DB 는 데이터 쪽 시험 몫이다.

import { vi } from 'vitest'
import type { ClassifiedError } from '../../../shared/ipc'
import type { SessionEvent } from '../../../shared/session-events'
import { ACP_ORIGIN_META } from '../../adapters/common/acp-port'
import type { TurnRequest } from '../../adapters/common/turn'
import { sessionEventOfAcp, type ProcessorEvent } from '../../contracts/session-facts'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionPublisher } from '../../contracts/session-publisher'
import { BackgroundTaskTracker } from './background-tasks'
import { PendingMessageQueue } from './pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from './turn-coordinator'
import type { TurnPersistSink } from './turn-sinks'

export type FailureSource =
  'work' | 'claude' | 'opencode' | 'throw' | 'unaccepted' | 'stale' | 'listen'

export const FAILURE_SOURCES: readonly FailureSource[] = [
  'work',
  'claude',
  'opencode',
  'throw',
  'unaccepted',
  'stale',
  'listen'
]

export const FAILURE_SESSION_ID = 's1'

export interface FailureScenarioIo {
  persist: TurnPersistSink<ClientRef>
  // 버스의 저장 구독(critical) — 프로덕션에서는 송신기의 `onTurnEvent` 다.
  onTurnEvent(turn: TurnContext<ClientRef>, ev: SessionEvent): void
  relay: (turn: TurnContext<ClientRef>, ev: SessionEvent) => void
  // 창으로 가는 모든 이벤트(중계 · 직접 전달)를 받는다.
  window(ev: SessionEvent): void
  // 턴이 끝난 뒤 비동기로 남은 일을 기다린다.
  settle(): Promise<void>
}

const META = 'com.orcinus-orca/'
const runningState = (sessionId: string, segment: string): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'state_update',
    state: 'running',
    _meta: { [`${META}segment`]: segment }
  })
const failedIdle = (
  sessionId: string,
  segment: string,
  error: ClassifiedError,
  failure?: { responseInputIds?: string[]; nativeMessageId?: string }
): SessionEvent =>
  sessionEventOfAcp(sessionId, {
    sessionUpdate: 'state_update',
    state: 'idle',
    stopReason: 'error',
    _meta: {
      [`${META}segment`]: segment,
      [`${META}error`]: error,
      ...(failure ? { [`${META}failure`]: failure } : {})
    }
  })

export async function runFailureScenario(
  source: FailureSource,
  io: FailureScenarioIo
): Promise<void> {
  const sessionId = FAILURE_SESSION_ID
  const queue = new PendingMessageQueue()
  const backend = source === 'opencode' ? 'opencode' : 'claude'
  // 발행기 단계의 흉내 — 저장 송신 → 중계 순서, 직접 전송은 창으로(격리 없음).
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      if (input.route === 'turn') io.onTurnEvent(input.turn, input.event)
      if (input.route === 'turn' || input.route === 'relay') io.relay(input.turn, input.event)
      if (input.route === 'direct') io.window(input.event)
    }
  }
  for (const attempt of [1, 2]) {
    const queueBatch = (requestId: string, ids: string[]): ReturnType<typeof queue.reserveHeld> => {
      for (const id of ids) queue.enqueue(sessionId, { text: 'Question' }, 100, id)
      const batch = queue.reserveHeld(sessionId, requestId)!
      if (source !== 'unaccepted') queue.commitMany(sessionId, [batch])
      return batch
    }
    const prelude = queueBatch('pre-' + attempt, ['p' + attempt])!
    const prompt = queueBatch('submit-' + attempt, ['a' + attempt, 'b' + attempt])!
    const turn = {
      owner: { id: attempt },
      controller: new AbortController(),
      dbSessionId: sessionId,
      titleAdapter: { id: backend },
      agentKind: source === 'work' ? 'work' : 'code',
      openToolRuns: new Map(),
      askResolved: new Map(),
      stoppedSubagents: new Set(),
      subagentTaskIds: new Map()
    } as unknown as TurnContext<ClientRef>
    const segment = 'segment-' + attempt
    const native = 'provider-input-' + attempt
    const throwable: ClassifiedError = {
      category: 'stream_error',
      message: 'Failure',
      retryable: false
    }
    async function* stream(): AsyncIterable<ProcessorEvent> {
      if (source === 'unaccepted') {
        yield runningState(sessionId, segment)
        yield failedIdle(sessionId, segment, throwable, { responseInputIds: [prompt.uuid] })
        return
      }
      if (source === 'listen') {
        yield runningState(sessionId, segment)
        yield sessionEventOfAcp(sessionId, {
          sessionUpdate: 'user_message',
          messageId: '',
          content: [{ type: 'text', text: 'Question' }],
          _meta: {
            [ACP_ORIGIN_META]: { kind: 'automatic' },
            [`${META}nativeMessageId`]: native
          }
        })
        yield failedIdle(sessionId, segment, throwable, { responseInputIds: [native] })
        return
      }
      if (source === 'claude' || source === 'work') {
        yield runningState(sessionId, segment)
        for (const batch of [prelude, prompt]) {
          yield {
            type: 'processor.inserted',
            sessionId,
            text: batch.text,
            uuid: batch.uuid
          }
        }
        if (source === 'work')
          yield sessionEventOfAcp(sessionId, {
            sessionUpdate: 'agent_message',
            messageId: 'partial-' + attempt,
            content: [{ type: 'text', text: 'partial answer' }]
          })
        yield sessionEventOfAcp(sessionId, {
          sessionUpdate: 'usage_update',
          used: 0,
          size: 1,
          _meta: { [`${META}usage`]: {} }
        })
        yield failedIdle(sessionId, segment, throwable, {
          responseInputIds: [prelude.uuid, prompt.uuid]
        })
        return
      }
      yield runningState(sessionId, segment)
      for (const batch of [prelude, prompt]) {
        yield {
          type: 'processor.inserted',
          sessionId,
          text: batch.text,
          uuid: batch.uuid,
          nativeMessageId: native
        }
      }
      if (source === 'throw') throw Error('Failure')
      if (source === 'stale') {
        yield failedIdle(sessionId, segment, throwable, { responseInputIds: ['previous-run'] })
        return
      }
      yield failedIdle(
        sessionId,
        segment,
        {
          category: 'stream_error',
          message: 'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.',
          retryable: false
        },
        { responseInputIds: [prompt.uuid], nativeMessageId: native }
      )
    }
    const coordinator = new TurnCoordinator({
      runtime: {
        send: stream,
        listen: stream
      } as unknown as CoordinatorRuntime,
      publisher,
      persist: io.persist,
      activeTurns: { begin: vi.fn(), end: vi.fn(), confirm: vi.fn() },
      registry: { promote: vi.fn() },
      classifyError: () => throwable,
      backgroundTasks: new BackgroundTaskTracker(),
      pendingMessages: queue,
      persistResponseBoundaries: () => source === 'work',
      clock: () => 1234,
      newId: () => 'failure-' + attempt
    })
    await coordinator.run(
      turn,
      {
        sessionId,
        text: prompt.text,
        promptUuid: prompt.uuid,
        preludes: [prelude]
      } as TurnRequest,
      { sharedPathProjectId: null, kind: source === 'listen' ? 'listen' : 'user' }
    )
    io.persist.finalizeTurn?.(turn)
    await io.settle()
  }
}

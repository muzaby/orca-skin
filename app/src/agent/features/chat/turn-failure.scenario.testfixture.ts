// 대화 실패 시나리오 — 같은 입력 열을 코디네이터 단독 시험(가짜 sink)과 송신기 시험(가짜 링크)이 쓴다.
// 일곱 가지 출처가 두 번씩(시도 1·2) 턴을 돈다. 데이터 호스트는 모른다 — 세션 행·DB 는 데이터 쪽 시험 몫이다.

import type { HarnessEvent } from '../../adapters/common/harness-event'
import { vi } from 'vitest'
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'

import { claudeToNormalized } from '../../adapters/claude/map'
import { ClaudeInputReceipts } from '../../adapters/claude/input-receipts'
import { assistantMessage, openCodeEvent } from '../../adapters/opencode/v1/adapter.testfixture'
import { OpenCodeEventMapper } from '../../adapters/opencode/v1/map'
import type { TurnRequest } from '../../adapters/common/turn'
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
  onTurnEvent(turn: TurnContext<ClientRef>, ev: HarnessEvent): void
  relay: (turn: TurnContext<ClientRef>, ev: HarnessEvent) => void
  // 창으로 가는 모든 이벤트(중계 · 직접 전달)를 받는다.
  window(ev: HarnessEvent): void
  // 턴이 끝난 뒤 비동기로 남은 일을 기다린다.
  settle(): Promise<void>
}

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
    const native = 'provider-input-' + attempt
    const throwable = { category: 'stream_error', message: 'Failure', retryable: false } as const
    async function* stream(): AsyncIterable<HarnessEvent> {
      if (source === 'unaccepted') {
        yield { type: 'error', error: throwable, sessionId, responseInputIds: [prompt.uuid] }
        return
      }
      if (source === 'listen') {
        yield {
          type: 'input.received',
          sessionId,
          text: 'Question',
          origin: { kind: 'automatic' },
          nativeMessageId: native
        }
        yield { type: 'error', error: throwable, sessionId, responseInputIds: [native] }
        return
      }
      if (source === 'claude' || source === 'work') {
        const receipt = new ClaudeInputReceipts()
        for (const batch of [prelude, prompt]) receipt.submitted(batch.text, batch.uuid)
        const result = {
          type: 'result',
          is_error: true,
          result: 'Failure',
          uuid: 'result-' + attempt,
          user_message_uuids: [prelude.uuid, prompt.uuid]
        }
        yield* receipt.response(result, sessionId)
        if (source === 'work')
          yield { type: 'message.completed', sessionId, message: { text: 'partial answer' } }
        const mapped = claudeToNormalized(result as SDKMessage, { sessionId, cwd: '/repo' })
        yield* mapped // telemetry closes the old assistant before the error.
        yield* mapped.filter((event) => event.type === 'error')
        return
      }
      for (const batch of [prelude, prompt]) {
        yield {
          type: 'input.echo',
          sessionId,
          text: batch.text,
          uuid: batch.uuid,
          nativeMessageId: native
        }
      }
      if (source === 'throw') throw Error('Failure')
      if (source === 'stale') {
        yield { type: 'error', error: throwable, sessionId, responseInputIds: ['previous-run'] }
        return
      }
      const mapper = new OpenCodeEventMapper(sessionId, native)
      yield* mapper.map(
        openCodeEvent('message.updated', {
          sessionID: sessionId,
          info: {
            ...assistantMessage(sessionId, native, 'provider-assistant-' + attempt),
            error: { name: 'ContextOverflowError', data: { message: 'overflow' } }
          }
        })
      )
      yield* mapper.map(
        openCodeEvent('session.error', {
          sessionID: sessionId,
          error: { name: 'ContextOverflowError', data: { message: 'overflow' } }
        })
      )
    }
    const coordinator = new TurnCoordinator({
      // 처리기 ACP 상태의 지금 구간 id(0360 R6) — Work 실패 영수증의 responseBoundaryId 가 이 값이다.
      runtime: {
        send: stream,
        listen: stream,
        currentSegment: 'segment-' + attempt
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

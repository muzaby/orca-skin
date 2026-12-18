// 대화 실패 시나리오 — 같은 입력 열을 코디네이터 단독 시험(가짜 sink)과 송신기 시험(가짜 링크)이 쓴다.
// 일곱 가지 출처가 두 번씩(시도 1·2) 턴을 돈다. 데이터 호스트는 모른다 — 세션 행·DB 는 데이터 쪽 시험 몫이다.
//
// 입력은 **세션 이벤트**다(0362 D-003). 어댑터 사상기(HarnessEvent)를 거치지 않는다 — 처리기가 만드는
// 모양(ACP 갱신 + 처리기 사실 `oo`)을 여기서 직접 만든다. ACP 로의 사상은 어댑터 시험이 잠근다.

import { vi } from 'vitest'
import type { ClassifiedError } from '../../../shared/ipc'
import { sessionEventTypeOf, type SessionEvent } from '../../../shared/session-events'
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

// 오픈코드 한도 초과의 사용자 문구 — 분류는 어댑터가 하고, 여기서는 그 결과를 그대로 싣는다.
const OPENCODE_OVERFLOW =
  'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.'
// 클로드 실패는 재시도 가능으로 분류되고 하네스 이름을 싣는다(어댑터 분류 결과).
const CLAUDE_FAILURE = {
  category: 'stream_error',
  message: 'Failure',
  retryable: true,
  provider: 'claude'
} as const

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

// 세션 이벤트 빌더 — ACP 갱신 한 건과 처리기 사실(`oo`)을 묶는다.
const acp = (
  sessionId: string,
  update: Record<string, unknown>,
  oo?: Record<string, unknown>
): SessionEvent =>
  ({
    type: sessionEventTypeOf(update as never),
    sessionId,
    acp: update,
    ...(oo ? { oo } : {})
  }) as unknown as SessionEvent
// 삽입 확정 — 처리기가 보낸 prompt 가 하네스에 삽입됐다는 사실(`prompt.accepted`, 행 번호 없음).
const echo = (sessionId: string, text: string, uuid: string, nativeMessageId?: string): SessionEvent =>
  ({
    type: 'prompt.accepted',
    sessionId,
    oo: { text, uuid, ...(nativeMessageId ? { nativeMessageId } : {}) }
  }) as unknown as SessionEvent
// 하네스가 받은 사용자 입력(D-014) — 출처가 있는 `user_message`.
const received = (
  sessionId: string,
  messageId: string,
  text: string,
  origin: Record<string, unknown>
): SessionEvent =>
  acp(sessionId, {
    sessionUpdate: 'user_message',
    messageId,
    content: [{ type: 'text', text }],
    _meta: { 'com.orcinus-orca/origin': origin }
  })
// 턴 실패 — 끝 사유 error 인 idle 의 오류 칸과 실패 소유 사실(`_meta` 의 값을 처리기가 옮긴 모양).
const failure = (
  sessionId: string,
  error: ClassifiedError,
  owned: { responseInputIds?: string[]; nativeMessageId?: string } = {}
): SessionEvent =>
  acp(
    sessionId,
    { sessionUpdate: 'state_update', state: 'idle', stopReason: 'error' },
    {
      error,
      ...(owned.responseInputIds ? { responseInputIds: owned.responseInputIds } : {}),
      ...(owned.nativeMessageId ? { nativeMessageId: owned.nativeMessageId } : {})
    }
  )

export async function runFailureScenario(
  source: FailureSource,
  io: FailureScenarioIo
): Promise<void> {
  const sessionId = FAILURE_SESSION_ID
  const queue = new PendingMessageQueue()
  // 발행기 단계의 흉내 — 저장 송신 → 중계 순서, 직접 전송은 창으로(격리 없음).
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      if (input.route === 'turn') io.onTurnEvent(input.turn, input.event as SessionEvent)
      if (input.route === 'turn' || input.route === 'relay')
        io.relay(input.turn, input.event as SessionEvent)
      if (input.route === 'direct') io.window(input.event as SessionEvent)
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
      titleAdapter: { id: source === 'opencode' ? 'opencode' : 'claude' },
      agentKind: source === 'work' ? 'work' : 'code',
      openToolRuns: new Map(),
      askResolved: new Map(),
      stoppedSubagents: new Set(),
      subagentTaskIds: new Map()
    } as unknown as TurnContext<ClientRef>
    const native = 'provider-input-' + attempt
    const throwable = { category: 'stream_error', message: 'Failure', retryable: false } as const
    async function* stream(): AsyncIterable<SessionEvent> {
      if (source === 'unaccepted') {
        yield failure(sessionId, throwable, { responseInputIds: [prompt.uuid] })
        return
      }
      if (source === 'listen') {
        yield received(sessionId, native, 'Question', { kind: 'automatic' })
        yield failure(sessionId, throwable, { responseInputIds: [native] })
        return
      }
      if (source === 'claude') {
        // 결과 메시지의 끝 사유(end_turn)가 오류 앞에 온다 — 옛 사상기의 telemetry 가 오류보다 먼저 가던 자리.
        yield acp(sessionId, { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' })
      }
      // 클로드 입력의 응답 id 는 제출 요청 id 다(계약 표본 `nativeMessageId` 와 같다). 나머지는 응답 id 하나다.
      const requestIds = new Map([
        [prelude.uuid, 'pre-' + attempt],
        [prompt.uuid, 'submit-' + attempt]
      ])
      for (const batch of [prelude, prompt])
        yield echo(
          sessionId,
          batch.text,
          batch.uuid,
          source === 'claude' || source === 'work' ? requestIds.get(batch.uuid) : native
        )
      if (source === 'claude' || source === 'work') {
        if (source === 'work')
          yield acp(sessionId, { sessionUpdate: 'agent_message', content: [{ type: 'text', text: 'partial answer' }] })
        yield failure(sessionId, CLAUDE_FAILURE, { responseInputIds: [prelude.uuid, prompt.uuid] })
        return
      }
      if (source === 'throw') throw Error('Failure')
      if (source === 'stale') {
        yield failure(sessionId, throwable, { responseInputIds: ['previous-run'] })
        return
      }
      yield failure(
        sessionId,
        { category: 'stream_error', message: OPENCODE_OVERFLOW, retryable: false, provider: 'opencode' },
        { responseInputIds: [prelude.uuid, prompt.uuid], nativeMessageId: 'provider-assistant-' + attempt }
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

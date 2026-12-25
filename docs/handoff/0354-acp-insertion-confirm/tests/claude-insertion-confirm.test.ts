// 0354 AT-01 · R-01 — Claude: 사용자 메시지는 하네스가 입력을 삽입한 자리에서 확정된다(보호 시험 · 설계 턴 작성, 구현자
// 수정 불가).
//
// 실제 대기열 · 요청 조립 · 턴 조정자 · 처리기 · Claude 어댑터(SDK 흉내)로 새 세션의 첫 턴과 이어지는 턴을 보낸다. SDK 흉내는
// 넘긴 입력의 uuid 를 첫 턴은 system/init 에, 이어지는 턴은 첫 assistant 메시지에 싣는다(0347 실측 — 처음 소비한 main 프레임의
// `user_message_uuids`). 사용자 메시지 커밋은 세션 확정 뒤 · 그 입력의 첫 모델 출력 앞이고, nativeMessageId 는 삽입 messageId
// (SDK 메시지 uuid = 배치 키)다. 처리기는 첫 모델 출력이 아니라 삽입으로 확정한다 — 셋째 턴은 SDK 흉내가 uuid 를 싣지 않는다
// (삽입을 알리지 않음): 답이 와도 사용자 메시지는 커밋되지 않고 예약이 남는다.
// 0364(S-12): 턴 이벤트는 옛 이벤트가 아니라 세션 이벤트다 — 실은 ACP 갱신의 이름으로 차례를 본다.

import { tmpdir } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionPublisher } from '../../contracts/session-publisher'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { TurnCoordinator } from '../../features/chat/turn-coordinator'
import type { TurnPersistSink } from '../../features/chat/turn-sinks'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { buildTurnRequest } from './turn-request'

const sdk = vi.hoisted(() => ({ turns: 0 }))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: { prompt: AsyncIterable<SDKUserMessage> }) => ({
    async *[Symbol.asyncIterator]() {
      for await (const message of args.prompt) {
        sdk.turns += 1
        const uuid = String(message.uuid)
        const silent = JSON.stringify(message.message.content).includes('삽입 없음')
        if (sdk.turns === 1)
          yield {
            type: 'system',
            subtype: 'init',
            session_id: 's1',
            model: 'm',
            uuid: crypto.randomUUID(),
            user_message_uuids: [uuid]
          }
        yield {
          type: 'assistant',
          session_id: 's1',
          parent_tool_use_id: null,
          uuid: crypto.randomUUID(),
          ...(sdk.turns === 1 || silent ? {} : { user_message_uuids: [uuid] }),
          message: {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: [{ type: 'text', text: `답 ${sdk.turns}` }]
          }
        }
        yield {
          type: 'result',
          subtype: 'success',
          session_id: 's1',
          is_error: false,
          result: `답 ${sdk.turns}`,
          uuid: crypto.randomUUID(),
          duration_ms: 1,
          num_turns: 1,
          total_cost_usd: 0,
          usage: { input_tokens: 1, output_tokens: 1 }
        }
      }
    },
    setPermissionMode: async () => {},
    setModel: async () => {},
    applyFlagSettings: async () => {},
    interrupt: async () => undefined
  })
}))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

import { ClaudeAdapter } from '../../adapters/claude/adapter'

const MODEL_OUTPUT = new Set(['agent_message_chunk', 'agent_message', 'agent_thought'])
// 턴 이벤트가 실은 ACP 갱신의 이름(없으면 이벤트 종류).
const labelOf = (event: unknown): string => {
  const { type, acp } = event as { type: string; acp?: { sessionUpdate?: string } }
  return acp?.sessionUpdate ?? type
}

describe('0354 AT-01 Claude 삽입 확정', () => {
  it('새 세션의 첫 턴과 이어지는 턴 — 사용자 메시지는 세션 확정 뒤 · 그 입력의 첫 모델 출력 앞에서 삽입 messageId 로 커밋된다', async () => {
    const queue = new PendingMessageQueue()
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
        return timeline.length
      },
      flushAskAnswers: vi.fn()
    }
    const runtime = new SessionRuntime(new ClaudeAdapter())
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
      classifyError: () => ({ category: 'stream_error', message: 'x', retryable: false }),
      backgroundTasks: new BackgroundTaskTracker(),
      pendingMessages: queue,
      persistResponseBoundaries: () => false
    })
    const turn = {
      owner: { id: 1 },
      controller: new AbortController(),
      queueKey: 'draft',
      titleAdapter: { id: 'claude' },
      agentKind: 'code',
      openToolRuns: new Map(),
      askResolved: new Map(),
      askPendingIds: [],
      stoppedSubagents: new Set(),
      subagentTaskIds: new Map(),
      blockedSubagents: new Set()
    } as unknown as TurnContext<ClientRef>
    const send = async (id: string, text: string): Promise<void> => {
      const key = turn.dbSessionId ?? 'draft'
      queue.enqueue(key, { text }, Date.now(), id)
      const batch = queue.reserveItem(key, id, 'chain')!
      const request = buildTurnRequest(
        {
          wc: {} as ClientRef,
          pendingMessages: queue,
          activity: {
            setResidualAttempts: vi.fn(),
            setSchedules: vi.fn(),
            setWaitPhase: vi.fn()
          } as unknown as SessionActivityProjector,
          queueKey: 'draft',
          getActiveTurn: () => turn,
          getInitialBatches: () => [batch]
        },
        {
          sessionId: turn.dbSessionId ?? null,
          cwd: tmpdir(),
          extensions: { skills: [] },
          text: batch.text,
          promptUuid: batch.uuid
        }
      )
      await coordinator.run(turn, request, { sharedPathProjectId: null })
    }
    try {
      await send('a0000000-0000-4000-8000-000000000001', '첫 질문')
      const first = [...timeline]
      timeline.length = 0
      await send('a0000000-0000-4000-8000-000000000002', '이어서')
      const second = [...timeline]

      const order = (events: string[]): { session: number; commit: number; output: number } => ({
        session: events.indexOf('event session_info_update'),
        commit: events.findIndex((entry) => entry.startsWith('commit ')),
        output: events.findIndex((entry) => MODEL_OUTPUT.has(entry.replace('event ', '')))
      })
      expect(first.filter((entry) => entry.startsWith('commit '))).toEqual([
        'commit 첫 질문 a0000000-0000-4000-8000-000000000001'
      ])
      const one = order(first)
      expect(one.session).toBeGreaterThanOrEqual(0)
      expect(one.output).toBeGreaterThan(0)
      expect(one.commit).toBeGreaterThan(one.session)
      expect(one.commit).toBeLessThan(one.output)

      expect(second.filter((entry) => entry.startsWith('commit '))).toEqual([
        'commit 이어서 a0000000-0000-4000-8000-000000000002'
      ])
      const two = order(second)
      expect(two.output).toBeGreaterThan(0)
      expect(two.commit).toBeLessThan(two.output)
      expect(queue.counts('s1').deliveryPendingCount).toBe(0)

      timeline.length = 0
      await send('a0000000-0000-4000-8000-000000000003', '삽입 없음')
      expect(timeline.some((entry) => MODEL_OUTPUT.has(entry.replace('event ', '')))).toBe(true)
      expect(timeline.filter((entry) => entry.startsWith('commit '))).toEqual([])
      expect(queue.counts('s1').deliveryPendingCount).toBe(1)
    } finally {
      runtime.close()
    }
  })
})

// 0366 ST-04 · SD-04 — 넘기지 못한 입력의 실패는 어댑터가 정한 분류로 사용자에게 간다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 실제 대기열 · 요청 조립 · 처리기 · 턴 조정자를 쓰고 채널만 흉내다. 원 오류는 ACP 연결을 건너지 않는다 — 어댑터가 분류를 거부
// 데이터(`com.orcinus-orca/error`)에 싣고, 조정자는 그 분류로 창 오류와 재시도를 정한다. 어댑터가 그 분류를 싣는 것은 어댑터
// 시험(IT-02 · IT-03)이 본다.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { makeClassifiedError } from '../../../node/infra/errors'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import { acpPromptUnsentError } from '../../adapters/common/acp-port'
import { RequestError } from '../../adapters/common/acp-sdk'
import type { SessionPublisher } from '../../contracts/session-publisher'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import { TurnCoordinator } from '../../features/chat/turn-coordinator'
import type { TurnPersistSink } from '../../features/chat/turn-sinks'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { buildTurnRequest } from './turn-request'

vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))
afterEach(() => vi.useRealTimers())

const RAW = '공급자 원문 sk-live-secret'

/** 채널이 첫 입력을 `classified` 로 거부한다 — 다음 채널은 바로 답한다. */
async function run(classified: ClassifiedError): Promise<{ timeline: string[]; opens: number }> {
  const timeline: string[] = []
  let opens = 0
  const runtime = new SessionRuntime({
    id: 'opencode',
    acpPrompt: true,
    complete: async () => '',
    classifyError: (error) => makeClassifiedError('stream_error', (error as Error).message),
    sendMessage: () => {
      const first = opens++ === 0
      const ended = Promise.withResolvers<{ unbound: readonly [] }>()
      const fake = fakeAcpAgent({
        prompt: async () => {
          if (first) {
            const rejected = acpPromptUnsentError('failed', -32603, RAW)
            throw new RequestError(rejected.code, rejected.message, {
              ...(rejected.data as object),
              'com.orcinus-orca/error': classified
            })
          }
          for (const state of [{ state: 'running' }, { state: 'idle', stopReason: 'end_turn' }])
            fake.client.update({
              sessionId: 's1',
              update: { sessionUpdate: 'state_update', ...state } as AcpSessionUpdate
            })
          return new Promise<never>(() => undefined)
        }
      })
      return {
        agent: fake.agent,
        run: () => ended.promise,
        close: () => ended.resolve({ unbound: [] }),
        setPermissionMode: async () => {},
        setModel: async () => {},
        stopTask: async () => {},
        backgroundTask: async () => false
      }
    }
  })
  const queue = new PendingMessageQueue()
  queue.enqueue('s1', { text: '질문' }, 1, 'item-1')
  const prompt = queue.reserveItem('s1', 'item-1', 'chain')!
  const turn = {
    owner: { id: 1 },
    controller: new AbortController(),
    dbSessionId: 's1',
    titleAdapter: { id: 'opencode' },
    agentKind: 'code',
    openToolRuns: new Map(),
    askPendingIds: [],
    askResolved: new Map(),
    stoppedSubagents: new Set(),
    subagentTaskIds: new Map(),
    subagentTypes: new Map()
  } as unknown as TurnContext<ClientRef>
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      const { type, oo } = (input as { event: { type: string; oo?: Record<string, unknown> } })
        .event
      const retry = oo?.retry as { attempt: number; error: ClassifiedError } | undefined
      if (retry) timeline.push(`재시도 ${retry.attempt} ${JSON.stringify(retry.error)}`)
      else if (oo?.error) timeline.push(`${input.route} ${type} ${JSON.stringify(oo.error)}`)
    }
  }
  const persist = {
    commitUserMessage: () => 1,
    commitFailure: async (_: unknown, event: { oo?: { error?: ClassifiedError } }) => {
      timeline.push(`저장 ${JSON.stringify(event.oo?.error)}`)
      return {
        failureId: 'f1',
        ownerUserMessageKey: 'u:1',
        assistantMessageKey: 'a:1',
        occurredAt: 1
      }
    },
    finalizeTurn: () => undefined,
    flushAskAnswers: () => undefined
  } as unknown as TurnPersistSink<ClientRef>
  const coordinator = new TurnCoordinator({
    runtime,
    publisher,
    persist,
    activeTurns: { begin: vi.fn(), end: vi.fn(), confirm: vi.fn() },
    registry: { promote: vi.fn() },
    classifyError: (error) => makeClassifiedError('stream_error', (error as Error).message),
    backgroundTasks: { getState: () => undefined, isAsyncLaunched: () => false } as never,
    pendingMessages: queue,
    persistResponseBoundaries: () => false,
    clock: () => 1,
    newId: () => 'id'
  })
  await coordinator.run(
    turn,
    buildTurnRequest(
      {
        wc: {} as ClientRef,
        pendingMessages: queue,
        activity: {} as SessionActivityProjector,
        queueKey: 's1',
        getActiveTurn: () => turn,
        getInitialBatches: () => [prompt]
      },
      {
        sessionId: 's1',
        cwd: '/w',
        extensions: { skills: [] },
        text: prompt.text,
        promptUuid: prompt.uuid
      }
    ),
    { sharedPathProjectId: null }
  )
  runtime.close()
  await runtime.retired()
  return { timeline, opens }
}

describe('0366 ST-04 넘기지 못한 입력의 실패', () => {
  it('창 오류는 어댑터의 분류 그대로다 — 연결을 건넌 원문은 내지 않고, 넘기지 않은 입력의 실패는 저장하지 않는다', async () => {
    const classified = makeClassifiedError('auth_error', '모델 인증에 실패했습니다.', {
      provider: 'opencode',
      retryable: false
    })
    const { timeline, opens } = await run(classified)
    expect(timeline).toEqual([`relay session.state ${JSON.stringify(classified)}`])
    expect(opens).toBe(1)
  })

  it('다시 보낼 수 있다는 분류면 새 채널로 다시 보내고, 재시도 알림도 그 분류다', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    const classified = makeClassifiedError('provider_connection_error', '연결이 끊겼습니다.', {
      provider: 'opencode',
      retryable: true
    })
    const running = run(classified)
    await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0))
    await vi.advanceTimersByTimeAsync(60_000)
    const { timeline, opens } = await running
    expect(timeline).toEqual([`재시도 1 ${JSON.stringify(classified)}`])
    expect(opens).toBe(2)
  })
})

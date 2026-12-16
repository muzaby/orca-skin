// 턴 이벤트 계약 — 생산 측(에이전트 호스트). 같은 표본을 데이터 호스트의 `settlement.contract.test.ts`(저장·복원)와
// 창의 `settlement.integration.test.ts`(reducer·표시)가 쓴다. 에이전트는 SDK 원문 → 매퍼 → 코디네이터 → 버스 → 저장 송신기를
// 실제로 거치고, 데이터 호스트는 가짜 링크가 대신한다.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { makeClassifiedError } from '../../../node/infra/errors'
import type { NormalizedEvent } from '../../../shared/ipc'
import {
  SETTLEMENT_FLOWS,
  SETTLEMENT_SCENARIOS
} from '../../../shared/contract-turn-events.testfixture'
import { claudeToNormalized, type MapContext } from '../../adapters/claude/map'
import type { TurnRequest } from '../../adapters/common/turn'
import { createSessionPublisher } from '../../features/sessions/session-publisher'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { TurnCoordinator, type CoordinatorRuntime } from '../../features/chat/turn-coordinator'
import type { SessionEvent } from '../../../shared/session-events'
import { createAcpContent } from '../../adapters/common/acp-content'
import type { AcpTaken } from '../../features/sessions/acp-received'
import { replayLink } from './persistence-link.testfixture'
import { createPersistenceSender } from './persistence-sender'

afterEach(() => vi.restoreAllMocks())

/**
 * 화면에 간 열의 기대값 — 저장 쪽 세션 이벤트 표본에 화면 칸만 더한다. 소유자 출처의 도구 묶음 키는 `messageKeySource: 'owner'`
 * 를 갖는다(session-events 화면 칸 · 0360 §10-A). 표본의 도구 이벤트 순서는 legacy `events` 의 도구 호출 순서와 같다.
 */
function screenExpectation(
  flow: (typeof SETTLEMENT_FLOWS)[keyof typeof SETTLEMENT_FLOWS]
): unknown[] {
  const legacy = flow.events as Array<{ type: string; messageKeySource?: string }>
  const owned = legacy
    .filter((ev) => ev.type === 'tool.call.started' || ev.type === 'tool.call.completed')
    .map((ev) => ev.messageKeySource === 'owner')
  let index = 0
  return (flow.sessionEvents as Array<{ type: string; oo?: Record<string, unknown> }>).map((ev) => {
    if (ev.type !== 'session.tool') return ev
    const owner = owned[index++]
    return owner ? { ...ev, oo: { ...ev.oo, messageKeySource: 'owner' } } : ev
  })
}

describe('턴 이벤트 계약 — 생산(에이전트)', () => {
  it.each(SETTLEMENT_SCENARIOS)(
    '%s 턴의 SDK 원문이 화면에 간 이벤트와 저장 쪽에 간 이벤트로 표본과 같게 나온다',
    async (scenario) => {
      vi.spyOn(Date, 'now').mockReturnValue(1000)
      const flow = SETTLEMENT_FLOWS[scenario]
      const context: MapContext = { sessionId: 's1', cwd: '/w' }
      const mapped = flow.sdk.flatMap((raw) => claudeToNormalized(raw as SDKMessage, context))
      const owner = {} as ClientRef
      const turn = {
        agentKind: 'code',
        controller: new AbortController(),
        owner,
        live: null,
        dbSessionId: 's1',
        currentAssistantMessageId: null,
        assistantText: '',
        providerKey: null,
        openToolRuns: new Map(),
        askPendingIds: [],
        pendingAskAnswers: [],
        askResolved: new Map(),
        subagentTaskIds: new Map(),
        subagentTypes: new Map(),
        blockedSubagents: new Set(),
        stoppedSubagents: new Set()
      } as unknown as TurnContext<ClientRef>
      const runtime = {
        send: async function* () {
          yield* mapped
        },
        cancelled: false
      } as unknown as CoordinatorRuntime
      const delivered: NormalizedEvent[] = []
      const forward = (_owner: ClientRef, event: NormalizedEvent): void =>
        void delivered.push(event)
      const failures: string[] = []
      let issued = 0
      const link = replayLink([])
      const content = createAcpContent(() => 'acp-id')
      const sender = createPersistenceSender({
        newId: () => String(++issued),
        link: link.link,
        sendEvent: (_owner, ev) => forward(_owner, ev as never),
        takeAcp: (_turn, ev): AcpTaken[] => {
          const sessionId = 'sessionId' in ev ? (ev.sessionId ?? '') : ''
          const out: AcpTaken[] = content
            .map([ev])
            .filter(
              (signal): signal is Extract<typeof signal, { kind: 'update' }> =>
                signal.kind === 'update' &&
                !signal.update.sessionUpdate.startsWith('_com.orcinus-orca/')
            )
            .map((signal) => ({
              notification: {
                sessionId: signal.session ?? sessionId,
                update: signal.update as AcpTaken['notification']['update']
              },
              source: ev
            }))
          if (ev.type === 'telemetry') {
            out.push({
              notification: {
                sessionId,
                update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
              }
            })
          }
          return out
        },
        failTurn: (_turn, message) => void failures.push(message)
      })
      const publisher = createSessionPublisher<ClientRef>({
        persist: (turn, ev) => sender.onTurnEvent(turn, ev),
        title: () => {},
        relay: (turn, ev) => sender.relay(turn, ev),
        sendChat: forward,
        broadcastBackground: () => {},
        reportStageError: () => {}
      })
      await new TurnCoordinator<ClientRef>({
        runtime,
        publisher,
        persist: sender,
        registry: { promote: () => {} },
        activeTurns: { begin: () => {}, confirm: () => {}, end: () => {} },
        backgroundTasks: new BackgroundTaskTracker(),
        persistResponseBoundaries: () => false,
        classifyError: (error) => makeClassifiedError('stream_error', String(error))
      }).run(turn, { sessionId: 's1', text: 'test' } as TurnRequest, {
        sharedPathProjectId: null
      })
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(failures).toEqual([])
      expect(delivered).toEqual(screenExpectation(flow))
      // 저장 쪽으로 건너간 세션 이벤트 열이 계약 표본과 같다.
      const persisted = link.frames
        .filter((frame) => frame.kind === 'notify' && frame.method === 'turn.event')
        .map((frame) => (frame.payload as { event: SessionEvent }).event)
      expect(persisted).toEqual(flow.sessionEvents)
    }
  )
})

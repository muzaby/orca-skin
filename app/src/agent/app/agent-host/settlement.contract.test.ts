// 턴 이벤트 계약 — 생산 측(에이전트 호스트). 같은 표본을 데이터 호스트의 `settlement.contract.test.ts`(저장·복원)와
// 창의 `settlement.integration.test.ts`(reducer·표시)가 쓴다. 에이전트는 SDK 원문 → 매퍼 → 코디네이터 → 버스 → 저장 송신기를
// 실제로 거치고, 데이터 호스트는 가짜 링크가 대신한다.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { makeClassifiedError } from '../../../node/infra/errors'
import type { LegacySessionEvent } from '../../../shared/message-identity.testfixture'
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
import { sessionEventOfAcp } from '../../contracts/session-facts'
import { replayLink } from './persistence-link.testfixture'
import { createPersistenceSender } from './persistence-sender'

afterEach(() => vi.restoreAllMocks())

interface FixtureEvent {
  type: string
  sessionId?: string
  acp?: Record<string, unknown>
  oo?: Record<string, unknown>
}

function adaptExpected(
  flow: (typeof SETTLEMENT_FLOWS)[keyof typeof SETTLEMENT_FLOWS],
  screen: boolean
): unknown[] {
  const legacy = flow.events as Array<{ type: string; messageKeySource?: string }>
  const owned = legacy
    .filter((ev) => ev.type === 'tool.call.started' || ev.type === 'tool.call.completed')
    .map((ev) => ev.messageKeySource === 'owner')
  let index = 0
  let deferredOrphan: unknown | undefined
  const out: unknown[] = []
  for (const raw of flow.sessionEvents as FixtureEvent[]) {
    if (raw.type !== 'session.tool') {
      out.push(raw)
      continue
    }
    const owner = owned[index++]
    const meta = raw.acp?._meta as Record<string, unknown> | undefined
    const nonExecution = meta?.['com.orcinus-orca/nonExecution'] as
      { source?: string; kind?: string } | undefined
    const oo = {
      messageKey: raw.oo?.messageKey,
      ...(screen && owner ? { messageKeySource: 'owner' } : {})
    }
    if (nonExecution?.source === 'host') {
      const settled = {
        toolCallId: raw.acp?.toolCallId,
        result: raw.acp?.rawOutput,
        isError: true,
        parentToolRunId: undefined,
        nonExecution
      }
      if (nonExecution.kind === 'no_result') {
        deferredOrphan = {
          type: 'session.tool',
          sessionId: raw.sessionId,
          oo: { ...oo, settled }
        }
        continue
      }
      out.push({
        type: 'session.tool',
        sessionId: raw.sessionId,
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: raw.acp?.toolCallId,
          status: 'cancelled',
          _meta: { 'com.orcinus-orca/retracted': true }
        },
        oo: { ...oo, settled }
      })
      continue
    }
    out.push({ ...raw, oo: { ...raw.oo, ...oo } })
  }
  if (deferredOrphan) out.push(deferredOrphan)
  return out
}

function toSessionEvents(events: readonly LegacySessionEvent[]): SessionEvent[] {
  const content = createAcpContent(() => 'acp-id')
  const out: SessionEvent[] = []
  for (const ev of events) {
    const sessionId = 'sessionId' in ev ? (ev.sessionId ?? '') : ''
    for (const signal of content.map([ev as never])) {
      if (
        signal.kind === 'update' &&
        !signal.update.sessionUpdate.startsWith('_com.orcinus-orca/')
      ) {
        out.push(
          sessionEventOfAcp(
            signal.session ?? sessionId,
            signal.update as Parameters<typeof sessionEventOfAcp>[1]
          )
        )
      }
    }
    if (ev.type === 'telemetry') {
      out.push(
        sessionEventOfAcp(sessionId, {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn'
        })
      )
    }
  }
  return out
}

describe('턴 이벤트 계약 — 생산(에이전트)', () => {
  it.each(SETTLEMENT_SCENARIOS)(
    '%s 턴의 SDK 원문이 화면에 간 이벤트와 저장 쪽에 간 이벤트로 표본과 같게 나온다',
    async (scenario) => {
      vi.spyOn(Date, 'now').mockReturnValue(1000)
      const flow = SETTLEMENT_FLOWS[scenario]
      const context: MapContext = { sessionId: 's1', cwd: '/w' }
      const mapped = toSessionEvents(
        flow.sdk.flatMap((raw) => claudeToNormalized(raw as SDKMessage, context))
      )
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
      const delivered: SessionEvent[] = []
      const forward = (_owner: ClientRef, event: SessionEvent): void => void delivered.push(event)
      const failures: string[] = []
      let issued = 0
      const link = replayLink([])
      const sender = createPersistenceSender({
        newId: () => String(++issued),
        link: link.link,
        sendEvent: forward,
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
      expect(delivered).toEqual(adaptExpected(flow, true))
      // 저장 쪽으로 건너간 세션 이벤트 열이 계약 표본과 같다.
      const persisted = link.frames
        .filter((frame) => frame.kind === 'notify' && frame.method === 'turn.event')
        .map((frame) => (frame.payload as { event: SessionEvent }).event)
      expect(persisted).toEqual(adaptExpected(flow, false))
    }
  )
})

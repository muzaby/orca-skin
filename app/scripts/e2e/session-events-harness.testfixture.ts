// 0359 저장 대조 하네스 — 처리기·송신기 조립(구현자가 고친다 · 보호 아님).
//
// 실제 대기열 · 요청 조립 · 턴 조정자 · 처리기 · Claude 어댑터(SDK 흉내는 시험 파일의 `vi.mock`) · 세션 발행기 · 저장
// 송신기를 `bootstrap.ts` 와 같은 모양으로 잇는다. 저장 링크와 처리기가 받은 ACP 갱신의 기록 자리는 보호 시험이
// 넘긴다 — 기록은 어댑터와 처리기 사이의 연결에서 한다(`tapAcp`). 이 파일은 기준 트리(지금 길)의 조립이다 — 새 길에서 송신기·발행기·조정자 배선이 바뀌면 bootstrap 과 같은
// 모양으로 고친다(plan §8 T1). 시나리오 · 가짜 DB · 판정은 보호 픽스처와 시험 파일이 갖는다.

import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import type { ClientRef } from '../../src/node/contracts/client'
import type { TurnContext } from '../../src/node/contracts/turn'
import type { AgentKind } from '../../src/shared/agent-kind'
import type { SessionEvent } from '../../src/shared/session-events'
import {
  tapAcp,
  type AcpTestClient
} from '../../src/agent/adapters/common/acp-connection.testfixture'
import type { PreparedHarnessConfig } from '../../src/agent/adapters/common/harness-config'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import { abortTurn } from '../../src/agent/features/chat/abort'
import { settleOpenToolRuns } from '../../src/agent/features/chat/settle'
import { buildListenRequest } from '../../src/agent/app/chat-turn/continuation'
import { makeContinuationTurn } from '../../src/agent/app/chat-turn/turn-context'
import type { SessionActivityProjector } from '../../src/agent/features/chat/session-activity-projector'
import { ClaudeAdapter } from '../../src/agent/adapters/claude/adapter'
import { BackgroundController } from '../../src/agent/features/chat/background-controller'
import { backgroundFactEvent } from '../../src/shared/background-fact-event'
import { BackgroundTaskTracker } from '../../src/agent/features/chat/background-tasks'
import { PendingMessageQueue } from '../../src/agent/features/chat/pending-message-queue'
import { TurnCoordinator } from '../../src/agent/features/chat/turn-coordinator'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
import { createSessionPublisher } from '../../src/agent/features/sessions/session-publisher'
import { buildTurnRequest } from '../../src/agent/app/chat-turn/turn-request'
import { createPersistenceSender } from '../../src/agent/app/agent-host/persistence-sender'
import { resolveAgentProfile } from '../../src/node/features/agents/profiles'

export interface HarnessLink {
  notify(method: string, payload?: unknown): boolean
  request(method: string, payload?: unknown): Promise<unknown>
  onClosed(listener: () => void): () => void
}

export interface HarnessInput {
  link: HarnessLink
  /** 처리기가 받은 갱신이 그대로 온다. */
  acpClient: Pick<AcpTestClient, 'update' | 'extension'>
  agentKind: AgentKind
  /** 세션 행의 작업 폴더(골든에 남는 값). */
  cwd: string
  prompts: ReadonlyArray<{ id: string; text: string }>
  /**
   * 백그라운드 경로(0363) — 주면 `bootstrap.ts` · `chat-turn/background.ts` · `send.ts` 와 같은 모양으로 백그라운드
   * 제어기를 잇는다(기록은 같은 저장 링크로, 창 방송은 여기로).
   */
  background?: { publish(event: unknown): void }
  /** 도는 턴의 사용자 중단 — `chat-turn/index.ts` 의 `interruptResponse` 와 같은 차례다(0364). */
  onTurn?(control: { interrupt(): void }): void
  /** 턴 뒤 채널에 남은 일이 있으면 `post-turn.ts` 처럼 입력 없는 듣기 턴으로 받는다(0364). */
  listen?: boolean
  /** 턴 사이에 채널이 쉴 때까지 기다린다 — 사용자가 중단하고 잠시 뒤 다음 입력을 보낼 때다(0364). */
  settle?: boolean
}

export interface HarnessRun {
  /** 화면 중계(세션 순서)로 나간 세션 이벤트. */
  screen: SessionEvent[]
  /** 송신기가 끝낸 턴(저장 실패 · 데이터 호스트 잃음)의 메시지. */
  failures: string[]
}

const activity = {
  setResidualAttempts: () => undefined,
  setSchedules: () => undefined,
  setWaitPhase: () => undefined
} as unknown as SessionActivityProjector

export async function runClaudeTurns(input: HarnessInput): Promise<HarnessRun> {
  const screen: SessionEvent[] = []
  const failures: string[] = []
  const queue = new PendingMessageQueue()
  const adapter = new ClaudeAdapter()
  const sendMessage = adapter.sendMessage.bind(adapter)
  adapter.sendMessage = (request) => tapAcp(sendMessage(request), input.acpClient)
  const runtime = new SessionRuntime(adapter)
  const sender = createPersistenceSender({
    newId: randomUUID,
    link: input.link,
    sendEvent: (_owner, ev) => screen.push(structuredClone(ev)),
    failTurn: (_turn, message) => failures.push(message)
  })
  const backgroundTasks = new BackgroundTaskTracker()
  const publisher = createSessionPublisher<ClientRef>({
    persist: (turn, ev) => sender.onTurnEvent(turn, ev),
    title: () => undefined,
    relay: (turn, ev) => sender.relay(turn, ev),
    sendChat: (_owner, ev) => screen.push(structuredClone(ev)),
    broadcastBackground: (event) => input.background?.publish(structuredClone(event)),
    reportStageError: (stage, error) => {
      failures.push(`${stage}: ${String(error)}`)
    }
  })
  const coordinator = new TurnCoordinator<ClientRef>({
    runtime,
    publisher,
    persist: sender,
    activeTurns: { begin: () => undefined, end: () => undefined, confirm: () => undefined },
    registry: {
      promote: (turn, sessionId) => {
        turn.dbSessionId = sessionId
      }
    },
    classifyError: () => ({ category: 'stream_error', message: 'x', retryable: false }),
    backgroundTasks,
    pendingMessages: queue,
    persistResponseBoundaries: (kind) => resolveAgentProfile(kind).persistResponseBoundaries
  })
  const background = input.background
    ? new BackgroundController({
        tracker: backgroundTasks,
        persist: (event, committed) => sender.persistProviderEvent(event, committed),
        load: () => [],
        publish: (fact) =>
          publisher.publish({ route: 'background', event: backgroundFactEvent(fact) }),
        runtime: () => undefined
      })
    : undefined
  let sessionId: string | undefined
  const settle = (turn: TurnContext<ClientRef>, event: SessionEvent): void =>
    publisher.publish({ route: 'turn', turn, event })
  const control = (turn: TurnContext<ClientRef>): { interrupt(): void } => ({
    interrupt: () => {
      const id = turn.dbSessionId ?? ''
      abortTurn(turn, 'user_cancelled')
      settleOpenToolRuns(turn, settle, 'aborted', backgroundTasks.getState(id))
      sender.finalizeTurn?.(turn)
      turn.abortAcknowledged = true
    }
  })
  try {
    for (const [index, prompt] of input.prompts.entries()) {
      const key = sessionId ?? 'draft'
      const turn = {
        owner: { id: 1 },
        controller: new AbortController(),
        queueKey: key,
        titleAdapter: { id: 'claude' },
        agentKind: input.agentKind,
        providerKey: 'claude',
        isNewSession: index === 0,
        pendingUserText: index === 0 ? prompt.text : null,
        pendingProjectId: null,
        cwd: input.cwd,
        ...(sessionId ? { dbSessionId: sessionId } : {}),
        openToolRuns: new Map(),
        askResolved: new Map(),
        askPendingIds: [],
        pendingAskAnswers: [],
        stoppedSubagents: new Set(),
        subagentTaskIds: new Map(),
        subagentTypes: new Map(),
        blockedSubagents: new Set()
      } as unknown as TurnContext<ClientRef>
      queue.enqueue(key, { text: prompt.text }, Date.now(), prompt.id)
      const batch = queue.reserveItem(key, prompt.id, 'chain')!
      const built = buildTurnRequest(
        {
          wc: {} as ClientRef,
          pendingMessages: queue,
          activity,
          queueKey: key,
          getActiveTurn: () => active,
          getInitialBatches: () => [batch]
        },
        {
          sessionId: sessionId ?? null,
          cwd: tmpdir(),
          extensions: { skills: [] },
          text: batch.text,
          promptUuid: batch.uuid
        }
      )
      const request = {
        ...(background
          ? { ...built, onProviderEvent: (event) => background.observe(event) }
          : built),
        signal: turn.controller.signal
      } as TurnRequest
      let active = turn
      input.onTurn?.(control(turn))
      await coordinator.run(turn, request, { sharedPathProjectId: null })
      sessionId = turn.dbSessionId ?? sessionId
      while (input.settle && runtime.channelAlive && runtime.channelBusy)
        await new Promise((resolve) => setImmediate(resolve))
      while (input.listen && sessionId) {
        // 채널이 이미 받은 것을 모두 돌린 뒤 판정한다.
        await new Promise((resolve) => setImmediate(resolve))
        if (!runtime.channelAlive || !(runtime.channelBusy || runtime.hasUnframedBacklog)) break
        active = makeContinuationTurn(active)
        input.onTurn?.(control(active))
        await coordinator.run(
          active,
          buildListenRequest({
            base: request,
            sessionId,
            signal: active.controller.signal,
            continuation: { extensions: request.extensions, prepared: {} as PreparedHarnessConfig }
          }),
          { sharedPathProjectId: null, kind: 'listen' }
        )
      }
    }
  } finally {
    runtime.close()
  }
  return { screen, failures }
}

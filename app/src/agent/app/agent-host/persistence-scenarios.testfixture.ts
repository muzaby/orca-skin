// 저장 스트림 시나리오 입력 — 송신기(와 코디네이터)를 고정 입력으로 돌린다. 시험은 이 함수를 가짜 링크
// (`persistence-sender.scenarios.test.ts`)로, 표본 녹화는 실제 수신기로 잇는다. 데이터 호스트는 모른다.
// 시간·무작위 값은 호출하는 쪽이 고정한다(Date · node:crypto randomUUID).

import { expect } from 'vitest'
import type { BackgroundFact } from '../../../shared/background-task'
import type { LegacySessionEvent } from '../../../shared/message-identity.testfixture'
import type { SessionEvent } from '../../../shared/session-events'

// 창은 두 모양이 섞인다 — 저장 송신의 세션 이벤트와 직접 경로(`sendChat`)의 옛 정규화 이벤트(0360 §10-A).
export type WindowEvent = LegacySessionEvent | SessionEvent
import {
  ST01_ARTIFACT_RECEIPT,
  ST01_CONFIRMED_FAILURE,
  ST01_SESSION_ID,
  ST01_USER_INITIAL_ID,
  ST01_USER_STEER_ID
} from '../../../shared/message-identity.testfixture'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { TurnRequest } from '../../adapters/common/turn'
import { ClaudeBackgroundMapper } from '../../adapters/claude/background'
import { BackgroundController } from '../../features/chat/background-controller'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from '../../features/chat/turn-coordinator'
import { createSessionPublisher } from '../../features/sessions/session-publisher'
import { createAcpContent } from '../../adapters/common/acp-content'
import {
  sessionEventOfAcp,
  sessionPatchEvent,
  type ProcessorEvent
} from '../../contracts/session-facts'
import { SEGMENT_META } from '../../../shared/session-segment'
import type { PersistenceSender } from './persistence-sender'

function toScenarioEvents(
  content: ReturnType<typeof createAcpContent>,
  ev: LegacySessionEvent,
  options?: { segment?: string; stop?: 'end_turn' | 'error'; openSegment?: boolean }
): SessionEvent[] {
  const sessionId = 'sessionId' in ev ? (ev.sessionId ?? '') : ''
  const out: SessionEvent[] = []
  if (ev.type === 'session.updated') {
    out.push(sessionPatchEvent(sessionId, ev.patch))
  }
  if (options?.openSegment && options.segment !== undefined) {
    out.push(
      sessionEventOfAcp(sessionId, {
        sessionUpdate: 'state_update',
        state: 'running',
        _meta: { [SEGMENT_META]: options.segment }
      })
    )
  }
  for (const signal of content.map([ev as never])) {
    if (signal.kind === 'update' && !signal.update.sessionUpdate.startsWith('_com.orcinus-orca/')) {
      const event: SessionEvent =
        signal.update.sessionUpdate === 'session_info_update'
          ? ({
              type: 'session.info',
              sessionId: signal.session ?? sessionId,
              acp: signal.update
            } as SessionEvent)
          : sessionEventOfAcp(
              signal.session ?? sessionId,
              signal.update as Parameters<typeof sessionEventOfAcp>[1]
            )
      out.push(event)
    }
  }
  if (ev.type === 'telemetry') {
    out.push(
      sessionEventOfAcp(sessionId, {
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: options?.stop ?? 'end_turn',
        ...(options?.segment !== undefined ? { _meta: { [SEGMENT_META]: options.segment } } : {})
      })
    )
  }
  return out
}

// VP-02 ST-01 — 메시지 식별: 첫 입력 · 도구 · 질문 답 · steer · 늦은 도구 결과 · 실패 영수증.
export async function runIdentityScenario(
  sender: PersistenceSender,
  window: WindowEvent[],
  settle: () => Promise<void>
): Promise<void> {
  const owner = { id: 1, send: () => undefined } as unknown as ClientRef
  const turn = {
    sessionKey: ST01_SESSION_ID,
    dbSessionId: ST01_SESSION_ID,
    owner,
    agentKind: 'code',
    titleAdapter: { id: 'claude' },
    currentAssistantMessageId: null,
    currentAssistantText: '',
    askResolved: new Map(),
    askPendingIds: [],
    pendingAskAnswers: [],
    openToolRuns: new Map()
  } as unknown as TurnContext<ClientRef>
  const publisher = createSessionPublisher<ClientRef>({
    persist: (t, ev) => sender.onTurnEvent(t, ev),
    title: () => {},
    relay: (t, ev) => sender.relay(t, ev),
    sendChat: () => {},
    broadcastBackground: () => {},
    reportStageError: () => {}
  })
  const content = createAcpContent(() => 'acp-id')
  const emit = (ev: LegacySessionEvent): void => {
    if (ev.type === 'error') {
      const errorEv = {
        type: 'session.state',
        sessionId: ev.sessionId,
        oo: {
          error: ev.error,
          ...(ev.messageKey ? { messageKey: ev.messageKey } : {}),
          ...(ev.failure ? { failure: ev.failure } : {})
        }
      } as SessionEvent
      sender.relay(turn, errorEv)
      return
    }
    if (ev.type === 'subagent.task' && ev.phase === 'settled' && ev.background) {
      publisher.publish({
        route: 'turn',
        turn,
        event: {
          type: 'session.task',
          sessionId: ev.sessionId,
          oo: {
            notice: {
              toolCallId: ev.toolUseId,
              status: ev.status,
              ...(ev.summary !== undefined ? { summary: ev.summary } : {})
            }
          }
        } as SessionEvent
      })
    }
    for (const se of toScenarioEvents(content, ev)) {
      publisher.publish({ route: 'turn', turn, event: se })
    }
  }
  const committed = (ids: string[], text: string, id: number, key: string, at: number): void =>
    sender.relay(turn, {
      type: 'prompt.accepted',
      sessionId: ST01_SESSION_ID,
      oo: { ids, text, rowId: id, createdAt: at, messageKey: key }
    })

  const initialRowId = await sender.commitUserMessage!(turn, {
    text: 'initial prompt',
    createdAt: 1,
    messageKey: ST01_USER_INITIAL_ID
  })
  expect(initialRowId).toBe(1)
  committed(['req-1'], 'initial prompt', initialRowId!, ST01_USER_INITIAL_ID, 1)

  emit({ type: 'message.reasoning', sessionId: ST01_SESSION_ID, text: 'thinking A' })
  emit({
    type: 'message.completed',
    sessionId: ST01_SESSION_ID,
    message: { text: 'assistant A text' }
  })
  emit({
    type: 'tool.call.started',
    sessionId: ST01_SESSION_ID,
    toolRunId: 'tool-x',
    toolName: 'Bash',
    args: { command: 'echo x' }
  })
  emit({
    type: 'tool.call.started',
    sessionId: ST01_SESSION_ID,
    toolRunId: 'tool-y',
    toolName: 'Write',
    args: { file_path: 'out.txt' }
  })
  emit({
    type: 'tool.call.completed',
    sessionId: ST01_SESSION_ID,
    toolRunId: 'tool-y',
    result: ST01_ARTIFACT_RECEIPT,
    isError: false
  })
  emit({
    type: 'tool.call.started',
    sessionId: ST01_SESSION_ID,
    toolRunId: 'tool-q',
    toolName: 'AskUserQuestion',
    args: { questions: [] }
  })
  turn.askPendingIds.push('tool-q')
  turn.pendingAskAnswers.push({ toolUseId: 'tool-q', answers: { q1: 'yes' } })
  sender.flushAskAnswers!(turn, turn.owner)
  // 세션 이벤트는 도구 id 를 `acp.toolCallId` 에, 상태를 `acp.status` 에 싣는다.
  const acpOf = (e: object): Record<string, unknown> =>
    ((e as { acp?: object }).acp ?? {}) as Record<string, unknown>
  const isToolStart = (e: WindowEvent): boolean =>
    e.type === 'session.tool' &&
    acpOf(e).toolCallId === 'tool-q' &&
    acpOf(e).status === 'in_progress'
  const isToolDone = (e: WindowEvent): boolean =>
    e.type === 'session.tool' && acpOf(e).toolCallId === 'tool-q' && acpOf(e).status === 'completed'

  const steerRowId = await sender.commitUserMessage!(turn, {
    text: 'mid steer prompt',
    createdAt: 2,
    messageKey: ST01_USER_STEER_ID
  })
  expect(steerRowId).toBe(3)
  committed(['steer-1'], 'mid steer prompt', steerRowId!, ST01_USER_STEER_ID, 2)

  emit({
    type: 'message.completed',
    sessionId: ST01_SESSION_ID,
    message: { text: 'assistant B text' }
  })
  emit({
    type: 'tool.call.completed',
    sessionId: ST01_SESSION_ID,
    toolRunId: 'tool-x',
    result: 'late X result',
    isError: false
  })
  emit({
    type: 'telemetry',
    sessionId: ST01_SESSION_ID,
    usage: { inputTokens: 10, outputTokens: 5 }
  } as LegacySessionEvent)
  emit({
    type: 'message.completed',
    sessionId: ST01_SESSION_ID,
    message: { text: 'continuation C text' }
  })
  emit({
    type: 'subagent.task',
    sessionId: ST01_SESSION_ID,
    toolUseId: 'sub-1',
    phase: 'settled',
    background: true,
    status: 'completed',
    summary: 'done'
  } as LegacySessionEvent)
  const recommitRowId = await sender.commitUserMessage!(turn, {
    text: 'mid steer prompt',
    createdAt: 2,
    messageKey: ST01_USER_STEER_ID
  })
  expect(recommitRowId).toBe(3)
  committed(['steer-1'], 'mid steer prompt', recommitRowId!, ST01_USER_STEER_ID, 2)
  emit({
    type: 'error',
    sessionId: ST01_SESSION_ID,
    error: { category: 'stream_error', message: 'turn error after recommit', retryable: false }
  })
  await settle()

  const acceptedError = {
    type: 'error',
    sessionId: ST01_SESSION_ID,
    error: { category: 'stream_error', message: 'confirmed continuation failure', retryable: true }
  } as const
  const acceptedSessionError: SessionEvent<'session.state'> = {
    type: 'session.state',
    sessionId: ST01_SESSION_ID,
    oo: { error: acceptedError.error }
  }
  const receipt = await sender.commitFailure!(turn, acceptedSessionError, {
    failureId: 'st01-accepted-fault',
    ownerUserMessageKey: ST01_USER_STEER_ID,
    occurredAt: 7
  })
  expect(receipt).toEqual(ST01_CONFIRMED_FAILURE)
  if (!receipt) throw new Error('Missing committed failure receipt')
  emit({ ...acceptedError, messageKey: receipt.assistantMessageKey, failure: receipt })
  sender.finalizeTurn!(turn)
  await settle()
  // 질문 도구 — 시작 프레임이 창에 있어야(양성 짝) 답 뒤 도구 완료 없음 검사가 공허하지 않다. 답은 `oo.settled` 로 간다.
  // 두 검사는 시나리오가 끝난 창에서 본다.
  expect(window.some(isToolStart)).toBe(true)
  expect(window.some(isToolDone)).toBe(false)
}

// Work 응답 경계 — 첫 입력과 steer 커밋 둘레의 실제 코디네이터 스트림.
export async function runBoundaryScenario(
  sender: PersistenceSender,
  window: WindowEvent[],
  settle: () => Promise<void>
): Promise<void> {
  const turn = {
    owner: { id: 1 },
    controller: new AbortController(),
    agentKind: 'work',
    dbSessionId: 's1',
    titleAdapter: { id: 'claude' },
    currentAssistantMessageId: null,
    assistantText: '',
    providerKey: null,
    askResolved: new Map(),
    openToolRuns: new Map(),
    stoppedSubagents: new Set(),
    askPendingIds: [],
    pendingAskAnswers: [],
    subagentTaskIds: new Map(),
    subagentTypes: new Map(),
    blockedSubagents: new Set()
  } as unknown as TurnContext<ClientRef>
  const queue = new PendingMessageQueue()
  queue.enqueue('s1', { text: 'initial' }, 1, 'first')
  const first = queue.reserveHeld('s1')!
  queue.commitMany('s1', [first])
  queue.enqueue('s1', { text: 'steer' }, 2, 'second')
  const second = queue.reserveHeld('s1')!
  queue.commitMany('s1', [second])
  const content = createAcpContent(() => 'acp-id')
  const runtime = {
    send: async function* (): AsyncIterable<ProcessorEvent> {
      yield* toScenarioEvents(
        content,
        {
          type: 'message.completed',
          sessionId: 's1',
          message: { text: 'searchable answer' }
        },
        { segment: 'seg-1', openSegment: true }
      )
      yield { type: 'processor.inserted', sessionId: 's1', text: second.text, uuid: second.uuid }
      yield* toScenarioEvents(content, {
        type: 'message.completed',
        sessionId: 's1',
        message: { text: 'searchable answer' }
      })
      yield* toScenarioEvents(content, { type: 'telemetry', sessionId: 's1' } as LegacySessionEvent, {
        segment: 'seg-1'
      })
    }
  } as unknown as CoordinatorRuntime
  const publisher = createSessionPublisher<ClientRef>({
    persist: (t, ev) => sender.onTurnEvent(t, ev),
    title: () => {},
    relay: (t, ev) => sender.relay(t, ev),
    sendChat: (_owner, ev) => void window.push(ev),
    broadcastBackground: () => {},
    reportStageError: () => {}
  })
  const coordinator = new TurnCoordinator({
    runtime,
    publisher,
    persist: sender,
    registry: { promote: () => {} },
    classifyError: () => ({ category: 'stream_error', message: 'failed', retryable: false }),
    activeTurns: { begin: () => {}, confirm: () => {}, end: () => {} },
    backgroundTasks: new BackgroundTaskTracker(),
    pendingMessages: queue,
    persistResponseBoundaries: () => true
  })
  await coordinator.run(
    turn,
    { sessionId: 's1', text: first.text, promptUuid: first.uuid } as TurnRequest,
    { sharedPathProjectId: null }
  )
  sender.finalizeTurn!(turn)
  await settle()
}

export const BACKGROUND_OUTPUT_FILE = '/work/background/out.txt'

// 백그라운드 작업 기록 — 세션이 생기기 전의 첫 기록은 보류되고, 세션 뒤에 저장이 확인돼야 공개된다.
// `journaled(event)` 는 그 이벤트의 저장 요청이 이미 나갔는지 알려 준다(공개 전 저장 순서).
export async function runBackgroundScenario(
  sender: PersistenceSender,
  published: BackgroundFact[],
  settle: () => Promise<void>,
  journaled: (event: BackgroundFact) => boolean
): Promise<{ controller: BackgroundController; mapper: ClaudeBackgroundMapper }> {
  const controller = new BackgroundController({
    tracker: new BackgroundTaskTracker(),
    persist: sender.persistProviderEvent.bind(sender),
    load: () => [],
    publish: (event) => {
      expect(journaled(event)).toBe(true)
      published.push(event)
    },
    runtime: () => undefined
  })
  const mapper = new ClaudeBackgroundMapper({ sdkVersion: '0.3.267' })
  const receive = (raw: unknown): void => {
    for (const event of mapper.map(raw, 's')?.events ?? []) controller.observe(event)
  }
  receive({
    type: 'system',
    subtype: 'init',
    session_id: 's',
    uuid: 'init',
    private_field: 'RAW_ONLY'
  })
  expect(published).toHaveLength(0)
  const turn = {
    owner: { id: 1 },
    titleAdapter: { id: 'claude' },
    agentKind: 'code',
    providerKey: 'p',
    isNewSession: false,
    askResolved: new Map()
  } as unknown as TurnContext<ClientRef>
  sender.onTurnEvent(turn, sessionPatchEvent('s', {}))
  await settle()
  expect(controller.state('s').generation).toBe(mapper.generation)
  receive({
    type: 'system',
    subtype: 'background_tasks_changed',
    session_id: 's',
    uuid: 'snap',
    tasks: [{ task_id: 't', task_type: 'local_bash', description: 'test' }]
  })
  receive({
    type: 'system',
    subtype: 'task_notification',
    session_id: 's',
    uuid: 'done',
    task_id: 't',
    status: 'completed',
    output_file: BACKGROUND_OUTPUT_FILE
  })
  await settle()
  sender.finalizeTurn!(turn)
  await settle()
  return { controller, mapper }
}

export const ARTIFACT_SESSION_ID = 'session-1'
export const ARTIFACT_PUBLICATION_ID = 'pub-1'
export const ARTIFACT_TOOL_NAME = 'mcp__orcinus_orca_artifacts__publish_artifact'

// 산출물 확인 — 게시 영수증이 실린 도구 완료는 DB 가 확인한 참조를 기다려 창에 가고, 뒤 이벤트는 그 뒤에 선다.
// `publish()` 는 세션이 생긴 뒤 데이터 쪽에 게시 기록이 생기는 자리다(에이전트 시험은 비워 둔다).
export async function runArtifactScenario(
  sender: PersistenceSender,
  window: WindowEvent[],
  settle: () => Promise<void>,
  publish: () => void
): Promise<{ ownerKey: string | undefined }> {
  const S = ARTIFACT_SESSION_ID
  const turn = {
    owner: { id: 1 },
    titleAdapter: { id: 'opencode' },
    agentKind: 'code',
    providerKey: 'provider-x',
    isNewSession: true,
    pendingUserText: 'first words',
    askResolved: new Map(),
    openToolRuns: new Map(),
    askPendingIds: [],
    pendingAskAnswers: []
  } as unknown as TurnContext<ClientRef>
  const content = createAcpContent(() => 'acp-id')
  const event = (ev: LegacySessionEvent): void => {
    for (const se of toScenarioEvents(content, ev)) {
      sender.onTurnEvent(turn, se)
      sender.relay(turn, se)
    }
  }
  event({ type: 'session.updated', sessionId: S, patch: {} } as LegacySessionEvent)
  await settle()
  publish()
  event({
    type: 'tool.call.started',
    sessionId: S,
    toolRunId: 'publisher',
    toolName: ARTIFACT_TOOL_NAME,
    args: { for: 'publisher' }
  } as LegacySessionEvent)
  // 창은 세션 이벤트다(0360) — 도구 시작 갱신의 묶음 키는 `oo.messageKey` 에 실린다.
  const original = window.at(-1) as { type: string; oo?: { messageKey?: string } } | undefined
  const ownerKey = original?.type === 'session.tool' ? original.oo?.messageKey : undefined
  await sender.commitUserMessage!(turn, { text: 'steer', createdAt: Date.now() })
  event({ type: 'message.completed', sessionId: S, message: { text: 'next' } } as LegacySessionEvent)
  event({
    type: 'tool.call.completed',
    sessionId: S,
    toolRunId: 'publisher',
    result: JSON.stringify({
      type: 'orcinus-orca.artifact.published',
      version: 1,
      publicationId: ARTIFACT_PUBLICATION_ID
    }),
    isError: false
  } as LegacySessionEvent)
  event({
    type: 'message.completed',
    sessionId: S,
    message: { text: 'after receipt' }
  } as LegacySessionEvent)
  await settle()
  return { ownerKey }
}

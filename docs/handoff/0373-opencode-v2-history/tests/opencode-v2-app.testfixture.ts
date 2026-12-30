// 0373 — 앱에서 대화를 보내고 다시 여는 흐름(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 처리기 · 턴 조정자 · 저장 스트림 · 기록기 · 원본 갱신 · 복구는 앱의 코드 그대로고, 하네스는 실제 CLI다. 화면만 없다.
import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { DataPort } from '../../src/agent/app/context'
import { createPersistenceSender } from '../../src/agent/app/agent-host/persistence-sender'
import type { NormalizedAttachments } from '../../src/agent/app/chat-turn/deps'
import { enqueueTurnPrompt } from '../../src/agent/app/chat-turn/enqueue'
import { prepareNativeSession } from '../../src/agent/app/chat-turn/native-session'
import { runTurnWithContinuations } from '../../src/agent/app/chat-turn/post-turn'
import { buildTurnRequest } from '../../src/agent/app/chat-turn/turn-request'
import { abortTurn } from '../../src/agent/features/chat/abort'
import { BackgroundController } from '../../src/agent/features/chat/background-controller'
import { BackgroundTaskTracker } from '../../src/agent/features/chat/background-tasks'
import { PendingMessageQueue } from '../../src/agent/features/chat/pending-message-queue'
import {
  SessionActivityProjector,
  sessionForeground
} from '../../src/agent/features/chat/session-activity-projector'
import { settleOpenToolRuns } from '../../src/agent/features/chat/settle'
import { TurnCoordinator } from '../../src/agent/features/chat/turn-coordinator'
import { createSessionPublisher } from '../../src/agent/features/sessions/session-publisher'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
import { RuntimeSupervisor } from '../../src/agent/features/sessions/supervisor'
import { sessionLeaseKey } from '../../src/agent/shared/lease-key'
import { createDataQueryOps, createDataWriteOps } from '../../src/data/app/data-host/data-ops'
import { createPersistenceReceiver } from '../../src/data/app/data-host/persistence-receiver'
import { refreshNativeHistory } from '../../src/data/features/history/native-sync'
import { loadSession } from '../../src/data/features/history/reader'
import { applyMigrations } from '../../src/data/infra/db/migrate'
import { DbQueries } from '../../src/data/infra/db/queries'
import type { ClientRef } from '../../src/node/contracts/client'
import type { TurnContext } from '../../src/node/contracts/turn'
import { restoreRecoveryResult } from '../../src/node/features/history/native-recovery'
import { resolveAgentProfile } from '../../src/node/features/agents/profiles'
import { StopBackgroundTaskSchema } from '../../src/node/shared/protocol'
import {
  backgroundFactEvent,
  type BackgroundFactEvent
} from '../../src/shared/background-fact-event'
import type {
  BackgroundSessionState,
  BackgroundTaskRequest
} from '../../src/shared/background-task'
import type {
  ApprovalResolution,
  AttachmentView,
  LoadedMessage,
  PermissionAction
} from '../../src/shared/ipc'
import type { SessionEvent } from '../../src/shared/session-events'
import { openNodeSqlite } from './node-sqlite.testfixture'
import type { World } from './opencode-v2-channel.testfixture'
import { createPeerLink } from './session-events-storage.testfixture'

type Attachments = NormalizedAttachments & { attachmentViews: AttachmentView[] }

export interface App {
  /** 앱의 저장소. 다시 켠 앱에 넘긴다. */
  database: Database.Database
  /** 열어 둔 대화 */
  sessionId?: string
  /** 화면에 알린 실패 */
  failures: string[]
  /** 질문을 보내고, 스스로 이어지는 답변까지 모두 끝나면 풀린다. */
  ask(text: string, attachments?: Partial<Attachments>): Promise<void>
  /** 보내지 못하면 화면에 보이는 까닭 */
  blocked?: string
  /** 도는 답변을 멈춘다. */
  stop(): void
  /** 백그라운드 작업 하나를 멈춘다. */
  stopTask(request: BackgroundTaskRequest): Promise<void>
  /** 화면이 대화를 열 때 읽는 백그라운드 기록 */
  tasks(): BackgroundSessionState
  /** 지금 화면에 보이는 대화 */
  shown(): LoadedMessage[]
  /** 대화를 다시 연다. 원본을 읽은 결과가 온다. */
  reopen(): Promise<string>
  /** 대화를 닫는다. */
  leave(): void
}

const port = <T extends object>(operations: T): never =>
  new Proxy(operations, {
    get:
      (target, name) =>
      async (...args: unknown[]) => {
        const run = target[name as keyof T] as (...args: unknown[]) => unknown
        return structuredClone(await run(...structuredClone(args)))
      }
  }) as never

export function app(
  at: World,
  cwd: string,
  {
    database = openNodeSqlite(),
    sessionId,
    kind = 'code',
    decide = () => ({ behavior: 'allow' }),
    window = { event: () => undefined, background: () => undefined }
  }: {
    database?: Database.Database
    sessionId?: string
    kind?: 'code' | 'work'
    decide?: (action: PermissionAction) => ApprovalResolution
    /** 화면에 온 것을 받는다. */
    window?: { event(event: SessionEvent): void; background(event: BackgroundFactEvent): void }
  } = {}
): App {
  applyMigrations(database)
  const db = new DbQueries(database)
  const operations = { db, defaultCwd: () => cwd }
  const data: DataPort = {
    query: port(createDataQueryOps(operations)),
    write: port(createDataWriteOps(operations))
  }
  const receiver = createPersistenceReceiver({
    db,
    usage: () => undefined,
    notifyAgent: (_, payload) => failures.push(JSON.stringify(payload))
  } as Parameters<typeof createPersistenceReceiver>[0])
  const failures: string[] = []
  const owner = { id: 1 } as ClientRef
  const runtime = new SessionRuntime(at.adapter)
  const supervisor = new RuntimeSupervisor<ClientRef>()
  const pendingMessages = new PendingMessageQueue()
  const backgroundTasks = new BackgroundTaskTracker()
  const sender = createPersistenceSender({
    newId: randomUUID,
    link: createPeerLink(receiver).link,
    sendEvent: (_, event) => {
      const { oo } = event
      if (oo && 'error' in oo && oo.error) failures.push(oo.error.message)
      window.event(event)
    },
    failTurn: (_, message) => failures.push(message)
  })
  const publisher = createSessionPublisher<ClientRef>({
    persist: (turn, event) => sender.onTurnEvent(turn, event),
    title: () => undefined,
    relay: (turn, event) => sender.relay(turn, event),
    sendChat: () => undefined,
    broadcastBackground: (event) => window.background(event),
    reportStageError: (stage, error) => failures.push(`${stage}: ${String(error)}`)
  })
  const background = new BackgroundController({
    tracker: backgroundTasks,
    persist: (event, committed) => sender.persistProviderEvent(event, committed),
    load: (id) => db.background.list(id),
    publish: (fact) => publisher.publish({ route: 'background', event: backgroundFactEvent(fact) }),
    runtime: () => ({
      identity: runtime,
      generation: runtime.providerGeneration,
      stopTask: (id) => runtime.stopTask(id)
    })
  })
  const coordinator = new TurnCoordinator<ClientRef>({
    runtime,
    publisher,
    persist: sender,
    activeTurns: supervisor.activeTurns,
    registry: supervisor,
    classifyError: (error) => at.adapter.classifyError(error),
    backgroundTasks,
    pendingMessages,
    persistResponseBoundaries: (kind) => resolveAgentProfile(kind).persistResponseBoundaries
  })
  const activity = new SessionActivityProjector({
    queue: pendingMessages,
    backgroundTasks,
    leases: {
      foreground: (id, transport) => sessionForeground(supervisor.getChainBySession(id), transport),
      subscribe: (listener) => supervisor.subscribeLeases(listener)
    },
    emit: () => undefined
  })
  const { env, providerSettings } = at.request(cwd)
  let active: TurnContext<ClientRef>

  const opened: App = {
    database,
    sessionId,
    failures,
    ask: async (text, attachments) => {
      opened.blocked = undefined
      const { sessionId } = opened
      const source = { sessionId: sessionId ?? '', cwd, env, providerSettings }
      const native: Awaited<ReturnType<typeof prepareNativeSession>> =
        sessionId && !runtime.channelAlive
          ? await prepareNativeSession(at.adapter, source, data, { text, contextWindow: 200_000 })
          : { ok: true, value: {} }
      if (!native.ok) return void (opened.blocked = native.error.message)
      const { nativeSessionId, recoveryHistory, recoveryFreshStart = false } = native.value
      const queueKey = sessionId ?? 'draft'
      const { lease } = supervisor.acquireChain({
        agentKind: kind,
        logicalKey: sessionLeaseKey(queueKey),
        sessionId: sessionId ?? null,
        owner,
        requestedProviderKey: null
      })
      const turn = {
        owner,
        queueKey,
        agentKind: kind,
        titleAdapter: { id: 'opencode' },
        controller: new AbortController(),
        providerKey: 'mock',
        live: null,
        dbSessionId: sessionId ?? null,
        isNewSession: !sessionId,
        pendingUserText: sessionId ? null : text,
        pendingProjectId: null,
        cwd,
        extraDirs: [],
        openToolRuns: new Map(),
        askResolved: new Map(),
        askPendingIds: [],
        pendingAskAnswers: [],
        stoppedSubagents: new Set(),
        subagentTaskIds: new Map(),
        subagentTypes: new Map(),
        blockedSubagents: new Set()
      } as unknown as TurnContext<ClientRef>
      if (sessionId) supervisor.startResume(sessionId, turn)
      else supervisor.startNew(owner, turn)
      supervisor.activateChain(lease.leaseId, runtime, null, turn)
      const { mainBatch, preludes, ...queued } = enqueueTurnPrompt({
        wc: owner,
        pendingMessages,
        queueKey,
        chainId: lease.chainId,
        channelAlive: runtime.channelAlive,
        sessionId: sessionId ?? null,
        text,
        requirements: [],
        attachments: { attachmentTexts: [], attachmentImages: [], ...attachments },
        attachmentViews: attachments?.attachmentViews ?? [],
        admittedAt: Date.now()
      })
      let { initialBatches } = queued
      active = turn
      const request = buildTurnRequest(
        {
          wc: owner,
          pendingMessages,
          activity,
          queueKey,
          getActiveTurn: () => active,
          getInitialBatches: () => initialBatches
        },
        {
          sessionId: sessionId ?? null,
          ...(nativeSessionId ? { nativeSessionId } : {}),
          ...(recoveryHistory === undefined
            ? {}
            : {
                recovery: {
                  history: recoveryHistory,
                  freshStart: recoveryFreshStart,
                  onPrompt: (id) => void data.write.nativeRecoveryPrompt(sessionId!, id, text)
                }
              }),
          text: mainBatch.text,
          promptUuid: mainBatch.uuid,
          ...(preludes.length ? { preludes } : {}),
          cwd,
          signal: turn.controller.signal,
          env,
          providerSettings,
          extensions: { skills: [] },
          requestApproval: async (action) => decide(action),
          onProviderEvent: (event) => background.observe(event),
          attachmentTexts: mainBatch.attachmentTexts ?? [],
          attachmentImages: mainBatch.attachmentImages ?? []
        }
      )
      await runTurnWithContinuations(
        {
          coordinator,
          runtime,
          lease,
          supervisor,
          activity,
          pendingMessages,
          backgroundTasks,
          listenRelease: new Map(),
          prepareContinuation: async () =>
            ({ extensions: request.extensions, prepared: {}, shouldRespawn: false }) as never,
          getActiveTurn: () => active,
          setActiveTurn: (next) => void (active = next),
          getInitialBatches: () => initialBatches,
          setInitialBatches: (next) => void (initialBatches = next)
        },
        turn,
        request,
        null
      )
      supervisor.release(turn)
      supervisor.releaseChain(lease.leaseId)
      opened.sessionId = active.dbSessionId ?? sessionId
    },
    stop: () => {
      abortTurn(active, 'user_cancelled')
      const background = backgroundTasks.getState(opened.sessionId!)
      const emit = (turn: TurnContext<ClientRef>, event: SessionEvent): void =>
        publisher.publish({ route: 'turn', turn, event })
      settleOpenToolRuns(active, emit, 'aborted', background)
      sender.finalizeTurn!(active)
      active.abortAcknowledged = true
    },
    stopTask: (request) => background.stop(StopBackgroundTaskSchema.parse(request)),
    tasks: () => background.state(opened.sessionId!),
    shown: () => loadSession(db, opened.sessionId!, () => cwd)!.messages,
    reopen: async () => {
      const id = opened.sessionId!
      const { status } = await refreshNativeHistory(id, {
        db,
        isBusy: () => false,
        read: async () => {
          const recovery = await data.query.nativeRecovery(id)
          const previous = await data.query.nativeHistoryPrevious(id)
          const native = recovery?.native_id ?? id
          const result = await at.adapter.readHistory!({
            sessionId: native,
            cwd,
            env,
            providerSettings,
            previous: previous && {
              ...previous,
              snapshot: { ...previous.snapshot, sessionId: native }
            }
          })
          return restoreRecoveryResult(result, id, recovery)
        }
      })
      return status
    },
    leave: () => runtime.close()
  }
  return opened
}

/**
 * 화면에 보이는 대화. 화면은 도구의 결과를 그 호출에, 하위 작업의 글을 그 작업에 붙여 그리고, 첨부의 원본 경로는 그리지 않는다.
 * 저장된 자리와 차례가 달라도 이 값이 같으면 같게 보인다.
 */
export function visible(messages: LoadedMessage[]): unknown[] {
  type Part = LoadedMessage['parts'][number]
  const all = messages.flatMap(({ parts }) => parts)
  const parentOf = (part: Part): string | undefined =>
    'parentToolRunId' in part ? part.parentToolRunId : undefined
  const draw = (parts: Part[], parent?: string): unknown[] =>
    parts
      .filter((part) => part.type !== 'file' && part.type !== 'tool_result')
      .filter((part) => parentOf(part) === parent)
      .map((part) => {
        if (part.type !== 'tool_call') return part
        const { toolRunId } = part
        const result = all.find((one) => one.type === 'tool_result' && one.toolRunId === toolRunId)
        return { part, result, inside: draw(all, toolRunId) }
      })
  return messages
    .map(({ id, role, parts }) => ({ id, role, parts: draw(parts) }))
    .filter(({ parts }) => parts.length)
}

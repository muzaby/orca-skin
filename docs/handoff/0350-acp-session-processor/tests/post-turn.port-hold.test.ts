// 0350 AT-01 · R-01 — 하네스가 응답 중일 때 시작한 새 체인의 첫 입력은 보류된다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 실제 런타임·감독자·coordinator·대기 큐·턴-후 루프를 잇고 SDK 스트림만 흉내 낸다. 흉내 채널은 어댑터처럼
// 배치의 상태 신호를 그 배치를 내기 전에 client 로 보낸다. 첫 입력은 send.ts 와 같은 길(적재·예약 →
// 요청 조립 → `runTurnWithContinuations`)로 들어간다.

import { describe, expect, it, vi } from 'vitest'
import type { ClientRef } from '../../../node/contracts/client'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import { sessionLeaseKey } from '../../shared/lease-key'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SteerFlushBatch, TurnRequest } from '../../adapters/common/turn'
import type { AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { RuntimeSupervisor } from '../../features/sessions/supervisor'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import {
  SessionActivityProjector,
  sessionForeground
} from '../../features/chat/session-activity-projector'
import { TurnCoordinator } from '../../features/chat/turn-coordinator'
import type { SessionPublisher } from '../../contracts/session-publisher'
import { makeClassifiedError } from '../../../node/infra/errors'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'

vi.mock('../../../node/infra/ipc/send', () => ({
  sendChatEvent: vi.fn(),
  broadcastBackgroundEvent: vi.fn()
}))
import { runTurnWithContinuations } from './post-turn'
import { buildTurnRequest } from './turn-request'
import { enqueueTurnPrompt } from './enqueue'

type State = 'idle' | 'running'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const settle = async (): Promise<void> => {
  for (let index = 0; index < 6; index += 1) await tick()
}
const stateUpdate = (state: State): AcpUpdateSessionNotification => ({
  sessionId: 's1',
  update:
    state === 'idle'
      ? { sessionUpdate: 'state_update', state: 'idle' }
      : { sessionUpdate: 'state_update', state: 'running' }
})
const delta = (text: string): NormalizedEvent => ({
  type: 'message.delta',
  sessionId: 's1',
  delta: { text }
})
const completed = (text: string): NormalizedEvent => ({
  type: 'message.completed',
  sessionId: 's1',
  message: { text }
})
const telemetry = (): NormalizedEvent => ({ type: 'telemetry', sessionId: 's1' }) as NormalizedEvent

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture() {
  const queue: { states: State[]; batch: ProviderMessageBatch }[] = []
  let wake: (() => void) | undefined
  let closed = false
  let sequence = 0
  let client: AcpClientPort | undefined
  const pushed: string[] = []
  const events: NormalizedEvent[] = []
  const eventsAtPush: NormalizedEvent[][] = []
  const live: LiveTurn = {
    eventBatches: (async function* () {
      while (!closed) {
        while (queue.length) {
          const item = queue.shift()!
          for (const state of item.states) client?.update(stateUpdate(state))
          yield item.batch
        }
        if (!closed)
          await new Promise<void>((resolve) => {
            wake = resolve
          })
      }
    })(),
    close: () => {
      closed = true
      wake?.()
    },
    pushTurn: async (input) => {
      eventsAtPush.push([...events])
      pushed.push(input.text)
      return { kind: 'accepted' }
    },
    interrupt: vi.fn(async () => undefined),
    setPermissionMode: async () => {},
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
  const sendMessage = vi.fn((req: TurnRequest) => {
    client = req.acpClient
    return live
  })
  const runtime = new SessionRuntime({
    id: 'claude',
    sendMessage,
    complete: async () => '',
    classifyError: (error) => makeClassifiedError('stream_error', String(error))
  })
  const owner: ClientRef = fakeClient(1)
  const supervisor = new RuntimeSupervisor<ClientRef>()
  const pendingMessages = new PendingMessageQueue()
  const backgroundTasks = new BackgroundTaskTracker()
  const activity = new SessionActivityProjector({
    queue: pendingMessages,
    backgroundTasks,
    leases: {
      foreground: (sessionId, transport) =>
        sessionForeground(supervisor.getChainBySession(sessionId), transport),
      subscribe: (listener) => supervisor.subscribeLeases(listener)
    },
    emit: () => {}
  })
  const publisher: SessionPublisher<ClientRef> = {
    publish(input) {
      if (input.route === 'turn' || input.route === 'relay') events.push(input.event)
    }
  }
  const persistence = {
    persist: () => {},
    flushAskAnswers: () => {},
    finalizeTurn: vi.fn(),
    commitUserMessage: () => 42
  }
  const coordinator = new TurnCoordinator({
    runtime,
    publisher,
    persist: persistence,
    registry: supervisor,
    pendingMessages,
    backgroundTasks,
    activeTurns: supervisor.activeTurns,
    persistResponseBoundaries: () => true,
    classifyError: (error) => makeClassifiedError('stream_error', String(error))
  })
  const baseRequest = (text: string): TurnRequest => ({
    sessionId: 's1',
    text,
    cwd: '/w',
    extensions: { skills: [] }
  })
  const makeTurn = (): TurnContext<ClientRef> =>
    ({
      agentKind: 'work',
      controller: new AbortController(),
      owner,
      live: null,
      dbSessionId: 's1',
      queueKey: 's1',
      cwd: '/w',
      extraDirs: [],
      openToolRuns: new Map(),
      askPendingIds: [],
      pendingAskAnswers: [],
      askResolved: new Map(),
      subagentTaskIds: new Map(),
      subagentTypes: new Map(),
      blockedSubagents: new Set(),
      stoppedSubagents: new Set()
    }) as unknown as TurnContext<ClientRef>

  // send.ts 와 같은 길 — 체인 lease · 적재와 예약 · 요청 조립 · 턴과 턴-후 루프.
  const startChain = (text: string, id: string): Promise<void> => {
    const acquired = supervisor.acquireChain({
      agentKind: 'work',
      logicalKey: sessionLeaseKey('s1'),
      sessionId: 's1',
      owner,
      requestedProviderKey: null
    })
    expect(acquired.acquired).toBe(true)
    const lease = acquired.lease
    const turn = makeTurn()
    supervisor.startResume('s1', turn)
    supervisor.activateChain(lease.leaseId, runtime, null, turn)
    const enqueued = enqueueTurnPrompt({
      wc: owner,
      pendingMessages,
      queueKey: 's1',
      chainId: lease.chainId,
      channelAlive: runtime.channelAlive,
      sessionId: 's1',
      text,
      requirements: [],
      attachments: { attachmentTexts: [], attachmentImages: [] },
      attachmentViews: [],
      admittedAt: lease.admittedAt,
      clientRequestId: id
    })
    let initialBatches: SteerFlushBatch[] = enqueued.initialBatches
    let activeTurn = turn
    const request = buildTurnRequest(
      {
        wc: owner,
        pendingMessages,
        activity,
        queueKey: 's1',
        getActiveTurn: () => activeTurn,
        getInitialBatches: () => initialBatches
      },
      {
        ...baseRequest(enqueued.mainBatch.text),
        promptUuid: enqueued.mainBatch.uuid
      }
    )
    return runTurnWithContinuations(
      {
        coordinator,
        runtime,
        lease,
        supervisor,
        activity,
        pendingMessages,
        backgroundTasks,
        listenRelease: new Map(),
        prepareContinuation: async () => ({
          extensions: request.extensions,
          prepared: { runtimeEnvFingerprint: 'runtime-test', envFingerprint: 'env-test' },
          shouldRespawn: false
        }),
        getActiveTurn: () => activeTurn,
        setActiveTurn: (next) => {
          activeTurn = next
        },
        setInitialBatches: (batches) => {
          initialBatches = batches
        },
        getInitialBatches: () => initialBatches
      },
      turn,
      request,
      null
    )
  }

  return {
    runtime,
    sendMessage,
    pushed,
    events,
    eventsAtPush,
    pendingMessages,
    startChain,
    /** 채널을 띄우고 첫 구간(running → idle)을 끝낸다 — 체인 밖에서 런타임을 직접 쓴다. */
    warm: async (): Promise<void> => {
      const first = (async () => {
        for await (const event of runtime.send(baseRequest('warm'))) void event
      })()
      await tick()
      return first
    },
    send: (text: string) => runtime.send(baseRequest(text)),
    emit: (states: State[], ...batch: NormalizedEvent[]): void => {
      queue.push({ states, batch: { sequence: sequence++, events: batch } })
      wake?.()
    },
    cleanup: () => {
      runtime.close()
      activity.dispose()
    }
  }
}

describe('0350 AT-01 응답 중에 시작한 새 체인의 첫 입력은 보류된다', () => {
  it('하네스가 응답 중이 아니고 적체도 없으면 첫 입력은 지금처럼 바로 보낸다', async () => {
    const f = fixture()
    const warm = f.warm()
    f.emit(['running'], delta('warm'))
    f.emit(['idle'], telemetry())
    await warm
    const chain = f.startChain('normal', 'normal-id')
    try {
      await settle()
      expect(f.pushed).toEqual(['normal'])
      expect(f.pendingMessages.pending('s1')).toEqual([])
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      f.emit(['running'], delta('reply'))
      f.emit(['idle'], telemetry())
    } finally {
      await chain
      f.cleanup()
    }
  })

  it('하네스가 스스로 연 구간이 진행 중이면 첫 입력은 대기로 남고, 그 구간의 출력을 먼저 배달한 뒤 같은 채널로 보낸다', async () => {
    const f = fixture()
    const warm = f.warm()
    f.emit(['running'], delta('warm'))
    f.emit(['idle'], telemetry())
    await warm
    f.emit(
      ['running'],
      { type: 'input.received', sessionId: 's1', text: 'wake', origin: { kind: 'scheduled' } },
      delta('auto')
    )
    await settle()
    const chain = f.startChain('second', 'second-id')
    try {
      await settle()
      expect(f.pushed).toEqual([])
      expect(f.pendingMessages.pending('s1').map((item) => item.id)).toEqual(['second-id'])
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      f.emit(['idle'], completed('auto done'), telemetry())
      await settle()
      expect(f.pushed).toEqual(['second'])
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      expect(f.eventsAtPush[0]).toContainEqual(
        expect.objectContaining({ type: 'message.completed', message: { text: 'auto done' } })
      )
      f.emit(['running'], delta('reply'))
      f.emit(['idle'], telemetry())
    } finally {
      await chain
      f.cleanup()
    }
  })

  it('취소한 응답의 잔여가 오는 중이면 첫 입력은 대기로 남고, 그 구간이 끝난 뒤 잔여 없이 같은 채널로 보낸다', async () => {
    const f = fixture()
    const answering = (async () => {
      for await (const event of f.send('warm')) void event
    })()
    f.emit(['running'], delta('answer'))
    await settle()
    await f.runtime.interrupt()
    await answering
    const chain = f.startChain('after stop', 'after-id')
    try {
      await settle()
      expect(f.pushed).toEqual([])
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      f.emit([], delta('cancelled tail'))
      await settle()
      expect(f.pushed).toEqual([])
      f.emit(['idle'], telemetry())
      await settle()
      expect(f.pushed).toEqual(['after stop'])
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      expect(f.events).not.toContainEqual(
        expect.objectContaining({ type: 'message.delta', delta: { text: 'cancelled tail' } })
      )
      f.emit(['running'], delta('reply'))
      f.emit(['idle'], telemetry())
    } finally {
      await chain
      f.cleanup()
    }
  })
})

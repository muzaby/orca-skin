// 0344 AT-01 · R-01 — hook 원천 이벤트는 발행기를 지나 창과 같은 순서·같은 객체로 관찰된다
// (보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 실제 저장 송신기 · 턴 조정기 · 승인 요청기 · 권한 모드 관찰기 · 채팅 핸들러(중단 · 백그라운드)를 실제 발행기에
// 잇고, 창은 실제 전송 함수(`sendChatEvent` · `broadcastBackgroundEvent`)가 쓰는 시험 창이다. 배선은
// 에이전트 호스트 조립(`bootstrap.ts`)·`send.ts` 와 같은 모양이고, 조립 자리 자체는 IT-01 이 본다.

import { describe, expect, it } from 'vitest'
import type { BackgroundEvent } from '../../../shared/background-task'
import { CHANNELS, type NormalizedEvent, type PermissionAction } from '../../../shared/ipc'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { fakeClient, type FakeClient } from '../../../node/infra/ipc/client.testfixture'
import { broadcastBackgroundEvent, sendChatEvent } from '../../../node/infra/ipc/send'
import {
  invokeChannel,
  resetTestTransport
} from '../../../node/infra/ipc/test-transport.testfixture'
import type { TurnRequest } from '../../adapters/common/turn'
import type { OoBusEvents } from '../../contracts/bus-events'
import type { PublishedEvent, SessionPublisher } from '../../contracts/session-publisher'
import type { ApprovalCoordinator } from '../../features/approvals/coordinator'
import type { PermissionModeController } from '../../features/approvals/permission-mode-controller'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from '../../features/chat/turn-coordinator'
import { createSessionPublisher } from '../../features/sessions/session-publisher'
import { TypedBus } from '../../infra/bus'
import { registerChatHandlers } from '../chat-turn'
import { createApprovalRequester } from '../chat-turn/approval'
import { createPermissionModeObserver } from '../chat-turn/permission-mode-observer'
import { createPersistenceSender, type PersistenceSender } from './persistence-sender'

const SESSION = 's-1'
const ARTIFACT_TOOL = 'mcp__orcinus_orca_artifacts__publish_artifact'
const RECEIPT = JSON.stringify({
  type: 'orcinus-orca.artifact.published',
  version: 1,
  publicationId: 'pub-1'
})

interface World {
  client: FakeClient
  publisher: SessionPublisher<ClientRef>
  observed: PublishedEvent<ClientRef>[]
  reported: unknown[]
  window(): NormalizedEvent[]
  broadcasts(): unknown[]
}

// 에이전트 호스트 조립과 같은 발행기 — 전달은 실제 전송 함수다.
function world(): World {
  const client = fakeClient(7)
  resetTestTransport([client])
  const observed: PublishedEvent<ClientRef>[] = []
  const reported: unknown[] = []
  const publisher = createSessionPublisher<ClientRef>({
    sendChat: sendChatEvent,
    broadcastBackground: broadcastBackgroundEvent,
    reportObserverError: (error) => void reported.push(error)
  })
  publisher.observe((published) => void observed.push(published))
  return {
    client,
    publisher,
    observed,
    reported,
    window: () =>
      client.sent
        .filter((entry) => entry.channel === CHANNELS.chatEvent)
        .map((entry) => entry.payload as NormalizedEvent),
    broadcasts: () =>
      client.sent
        .filter((entry) => entry.channel === CHANNELS.chatBackgroundEvent)
        .map((entry) => entry.payload)
  }
}

function turnOf(owner: ClientRef, dbSessionId: string | null = null): TurnContext<ClientRef> {
  return {
    owner,
    controller: new AbortController(),
    agentKind: 'code',
    dbSessionId,
    titleAdapter: { id: 'claude' },
    currentAssistantMessageId: null,
    currentAssistantText: '',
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
}

// 저장 피어 링크 — 산출물 확인 요청만 시험이 풀 때까지 기다린다.
function deferredLink(): {
  link: Parameters<typeof createPersistenceSender>[0]['link']
  confirm(artifact: unknown): void
} {
  let confirm: (artifact: unknown) => void = () => {
    throw new Error('산출물 확인 요청이 나가지 않았다')
  }
  return {
    link: {
      notify: () => true,
      request: (method: string) =>
        method === 'turn.artifactEvent'
          ? new Promise((resolve) => {
              confirm = resolve
            })
          : Promise.resolve(null),
      onClosed: () => () => undefined
    } as Parameters<typeof createPersistenceSender>[0]['link'],
    confirm: (artifact) => confirm(artifact)
  }
}

// 에이전트 호스트 조립과 같은 송신기 — 중계는 발행기의 턴 경로로 간다.
function senderOf(
  w: World,
  link: Parameters<typeof createPersistenceSender>[0]['link']
): PersistenceSender {
  return createPersistenceSender({
    newId: (() => {
      let n = 0
      return () => `id-${++n}`
    })(),
    link,
    send: (turn, event) => w.publisher.publish({ route: 'turn', turn, event }),
    failTurn: () => undefined
  })
}

// 버스 구독은 에이전트 호스트 조립 순서와 같다: 저장 송신(critical) → 중계.
function busOf(sender: PersistenceSender): TypedBus<OoBusEvents<ClientRef>> {
  const bus = new TypedBus<OoBusEvents<ClientRef>>()
  bus.on('turn.event', ({ turn, ev }) => sender.onTurnEvent(turn, ev), {
    critical: true
  })
  bus.on('turn.event', ({ turn, ev }) => sender.relay(turn, ev))
  return bus
}

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

function coordinatorOf(
  w: World,
  sender: PersistenceSender,
  runtime: CoordinatorRuntime,
  retryable: boolean
): TurnCoordinator<ClientRef> {
  return new TurnCoordinator<ClientRef>({
    runtime,
    bus: busOf(sender),
    persist: sender,
    // `send.ts` 의 forward sink 와 같은 모양 — 그 턴을 싣고 direct 경로로 간다.
    forward: {
      relay: (turn, event) => sender.relay(turn, event),
      forward: (turn, event) =>
        w.publisher.publish({
          route: 'direct',
          owner: turn.owner,
          turn,
          event
        })
    },
    registry: { promote: () => undefined },
    classifyError: () => ({
      category: 'stream_error',
      message: 'boom',
      retryable
    }),
    activeTurns: {
      begin: () => undefined,
      confirm: () => undefined,
      end: () => undefined
    },
    backgroundTasks: new BackgroundTaskTracker(),
    pendingMessages: new PendingMessageQueue(),
    persistResponseBoundaries: () => true
  } as ConstructorParameters<typeof TurnCoordinator<ClientRef>>[0])
}

describe('0344 AT-01 hook 원천 이벤트는 발행기를 지난다', () => {
  it('AC2 — 산출물 확인을 기다리는 중계와 직접 전송이 섞여도 관찰 순서·객체가 창과 같고, 확인된 참조가 관찰된다', async () => {
    const w = world()
    const { link, confirm } = deferredLink()
    const sender = senderOf(w, link)
    const bus = busOf(sender)
    const turn = turnOf(w.client)
    const emit = (ev: NormalizedEvent): void => bus.emit('turn.event', { turn, ev })

    emit({ type: 'session.updated', sessionId: SESSION, patch: {} })
    emit({
      type: 'tool.call.started',
      sessionId: SESSION,
      toolRunId: 'pub',
      toolName: ARTIFACT_TOOL,
      args: {}
    })
    emit({
      type: 'tool.call.completed',
      sessionId: SESSION,
      toolRunId: 'pub',
      result: RECEIPT,
      isError: false
    })
    emit({
      type: 'message.completed',
      sessionId: SESSION,
      message: { text: 'after receipt' }
    })
    w.publisher.publish({
      route: 'direct',
      owner: w.client,
      turn: null,
      event: {
        type: 'session.updated',
        sessionId: SESSION,
        patch: { permissionMode: 'plan' }
      }
    })

    // 확인 전: 앞 두 중계와 직접 전송만 창에 갔고 관찰도 같다.
    expect(w.window().map((e) => e.type)).toEqual([
      'session.updated',
      'tool.call.started',
      'session.updated'
    ])
    expect(w.observed.map((p) => p.event)).toEqual(w.window())

    const artifact = { id: 'artifact-1', publicationId: 'pub-1' }
    confirm(artifact)
    await settle()

    const window = w.window()
    expect(window.map((e) => e.type)).toEqual([
      'session.updated',
      'tool.call.started',
      'session.updated',
      'tool.call.completed',
      'message.completed'
    ])
    expect(w.observed).toHaveLength(window.length)
    w.observed.forEach((published, index) => {
      expect(published.seq).toBe(index + 1)
      expect(published.event).toBe(window[index])
    })
    expect(w.observed.map((p) => p.route)).toEqual(['turn', 'turn', 'direct', 'turn', 'turn'])
    for (const published of w.observed) {
      if (published.route === 'turn') expect(published.turn).toBe(turn)
      else expect(published).toMatchObject({ route: 'direct', turn: null })
    }
    const completed = w.observed[3]!.event as { artifact?: unknown }
    expect(completed.artifact).toBe(artifact)
    expect(w.reported).toEqual([])
  })

  it('AC3 — 턴 조정기가 합성한 오류는 그 턴을 싣고 direct 경로로 한 번 관찰된다', async () => {
    const w = world()
    const sender = senderOf(w, deferredLink().link)
    const turn = turnOf(w.client, SESSION)
    const runtime = {
      // eslint-disable-next-line require-yield
      send: async function* () {
        throw new Error('boom')
      }
    } as unknown as CoordinatorRuntime
    await coordinatorOf(w, sender, runtime, false).run(
      turn,
      { sessionId: SESSION, text: 'hi' } as TurnRequest,
      { sharedPathProjectId: null }
    )

    const errors = w.observed.filter((p) => p.event.type === 'error')
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatchObject({ route: 'direct', owner: w.client })
    expect(errors[0]!.route === 'direct' && errors[0]!.turn).toBe(turn)
    expect(w.observed.map((p) => p.event)).toEqual(w.window())
  })

  it('AC3 — 재시도 알림과 중단 종료도 그 턴을 싣고 창과 같은 순서로 관찰된다', async () => {
    const w = world()
    const sender = senderOf(w, deferredLink().link)
    const turn = turnOf(w.client, SESSION)
    // 재시도 알림을 본 순간 사용자가 멈춘다 — 재시도 대기는 이미 중단된 신호로 바로 끝난다.
    w.publisher.observe((published) => {
      if (published.event.type === 'turn.retrying') turn.controller.abort()
    })
    const runtime = {
      // eslint-disable-next-line require-yield
      send: async function* () {
        throw new Error('overloaded')
      }
    } as unknown as CoordinatorRuntime
    await coordinatorOf(w, sender, runtime, true).run(
      turn,
      { sessionId: SESSION, text: 'hi' } as TurnRequest,
      { sharedPathProjectId: null }
    )

    const types = w.observed.map((p) => p.event.type)
    expect(types).toContain('turn.retrying')
    expect(types).toContain('turn.aborted')
    expect(types.indexOf('turn.retrying')).toBeLessThan(types.indexOf('turn.aborted'))
    for (const published of w.observed.filter((p) =>
      ['turn.retrying', 'turn.aborted'].includes(p.event.type)
    )) {
      expect(published).toMatchObject({ route: 'direct', owner: w.client })
      expect(published.route === 'direct' && published.turn).toBe(turn)
    }
    const aborted = w.observed.find((p) => p.event.type === 'turn.aborted')!.event
    expect(aborted).toMatchObject({ reason: 'interrupted' })
    expect(w.observed.map((p) => p.event)).toEqual(w.window())
  })

  it('AC4 — 승인 요청·해소는 요청 창으로 가고 그 턴을 싣고 순서대로 관찰된다', async () => {
    const w = world()
    const turn = turnOf(w.client, SESSION)
    const approvals = {
      isSessionAllowed: () => false,
      register: async () => ({ behavior: 'deny' as const })
    } as unknown as ApprovalCoordinator
    const requestApproval = createApprovalRequester({
      wc: w.client,
      approvals,
      permissionModes: {} as PermissionModeController,
      persistence: {
        persist: () => undefined,
        flushAskAnswers: () => undefined
      },
      getActiveTurn: () => turn,
      publisher: w.publisher
    })
    const action: PermissionAction = {
      kind: 'ask_question',
      request: { requestId: '', questions: [] }
    } as unknown as PermissionAction

    await requestApproval(action)

    expect(w.observed.map((p) => p.event.type)).toEqual([
      'permission.requested',
      'permission.resolved'
    ])
    for (const published of w.observed) {
      expect(published).toMatchObject({ route: 'direct', owner: w.client })
      expect(published.route === 'direct' && published.turn).toBe(turn)
    }
    expect(w.observed.map((p) => p.event)).toEqual(w.window())
  })

  it('AC4 — 권한 모드 보고는 세션 범위 갱신이라 턴 없이(null) 관찰된다', () => {
    const w = world()
    const turn = turnOf(w.client, SESSION)
    const observer = createPermissionModeObserver({
      wc: w.client,
      permissionModes: {
        setMode: async () => undefined
      } as unknown as PermissionModeController,
      getActiveTurn: () => turn,
      publisher: w.publisher
    })

    observer.report(SESSION, 'plan')

    expect(w.observed).toHaveLength(1)
    expect(w.observed[0]).toMatchObject({
      route: 'direct',
      owner: w.client,
      turn: null,
      event: {
        type: 'session.updated',
        sessionId: SESSION,
        patch: { permissionMode: 'plan' }
      }
    })
    expect(w.observed.map((p) => p.event)).toEqual(w.window())
  })

  it('AC4 — 사용자 중단(Stop)의 turn.aborted 와 백그라운드 공개도 발행기를 지난다', async () => {
    const w = world()
    const turn = turnOf(w.client, SESSION)
    const tracker = new BackgroundTaskTracker()
    const finalized: unknown[] = []
    const background = registerChatHandlers({
      ctx: {},
      supervisor: {
        getBySession: () => turn,
        getChainBySession: () => undefined,
        cancelChain: () => undefined,
        peekRuntime: () => undefined
      },
      bus: new TypedBus<OoBusEvents<ClientRef>>(),
      publisher: w.publisher,
      persistence: {
        finalizeTurn: (t: unknown) => void finalized.push(t),
        persistProviderEvent: (_event: unknown, committed: () => void) => committed()
      },
      loadBackgroundEvents: () => [],
      pendingMessages: { cancelAllHeld: () => [] },
      backgroundTasks: tracker,
      activity: { current: () => ({}) },
      approvals: {},
      permissionModes: {},
      isUpdateInstallPending: () => false
    } as never)

    await invokeChannel(CHANNELS.chatCancel, { sessionId: SESSION }, w.client)

    expect(finalized).toEqual([turn])
    expect(w.observed).toHaveLength(1)
    expect(w.observed[0]).toMatchObject({
      route: 'direct',
      owner: w.client,
      event: {
        type: 'turn.aborted',
        sessionId: SESSION,
        reason: 'user_cancelled'
      }
    })
    expect(w.observed[0]!.route === 'direct' && w.observed[0]!.turn).toBe(turn)
    expect(w.observed.map((p) => p.event)).toEqual(w.window())

    const event: BackgroundEvent = {
      type: 'background.task',
      sessionId: SESSION,
      taskId: 'task-1',
      phase: 'started',
      patch: { description: 'bg' },
      source: {
        generation: 'gen-1',
        sequence: 1,
        receivedAt: 1,
        replay: false
      }
    }
    background.observe(event)

    expect(w.observed).toHaveLength(2)
    expect(w.observed[1]).toEqual({ route: 'background', event, seq: 2 })
    expect(w.observed[1]!.event).toBe(event)
    expect(w.broadcasts()).toEqual([event])
    expect(w.reported).toEqual([])
  })
})

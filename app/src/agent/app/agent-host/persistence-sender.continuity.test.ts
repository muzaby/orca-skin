// Conversation Continuity 계약 — 생산 측(에이전트 호스트). 새 세션(핸드오프·분기)의 첫 턴을 실제 코디네이터와
// 저장 송신기로 돌려 나온 프레임·화면 이벤트가 표본과 같은지 본다. 같은 표본을 데이터 호스트의
// `persistence-receiver.continuity.test.ts` 가 소비한다.
import { describe, expect, it, vi } from 'vitest'
import type { SessionEvent } from '../../../shared/session-events'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { CONTINUITY_SAMPLE as SAMPLE } from '../../../node/shared/contract-continuity.testfixture'
import { createSessionPublisher } from '../../features/sessions/session-publisher'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { TurnCoordinator, type CoordinatorRuntime } from '../../features/chat/turn-coordinator'
import { replayLink } from './persistence-link.testfixture'
import { createPersistenceSender } from './persistence-sender'

type AgentTurn = TurnContext<ClientRef>
type Arrival = typeof SAMPLE.handoff | typeof SAMPLE.fork

// 새 세션의 첫 턴 — 표본이 정한 계보·첫 입력·(핸드오프면) 마커 제목을 가진다.
function arrivalTurn(arrival: Arrival): AgentTurn {
  return {
    ...('initialTitle' in arrival ? { initialTitle: arrival.initialTitle } : {}),
    controller: new AbortController(),
    owner: { id: 1 },
    live: null,
    titleAdapter: { id: 'claude' },
    agentKind: 'code',
    providerKey: null,
    pendingUserText: arrival.message,
    firstUserText: arrival.message,
    pendingAttachmentViews: [],
    dbSessionId: null,
    pendingProjectId: null,
    isNewSession: true,
    cwd: '/w',
    titleGenerationStarted: true,
    currentAssistantMessageId: null,
    assistantText: '',
    pendingAskAnswers: [],
    askPendingIds: [],
    askResolved: new Map(),
    subagentTaskIds: new Map(),
    openToolRuns: new Map(),
    subagentTypes: new Map(),
    blockedSubagents: new Set(),
    stoppedSubagents: new Set(),
    lineage: structuredClone(arrival.lineage),
    // 0067 AC9 — 새 세션 큐 키(clientKey). session.updated 에서 실 id 로 rekey 된다.
    queueKey: 'draft-key'
  } as unknown as AgentTurn
}

// 어댑터 대역 — init(새 id) → 프롬프트 echo(0067 커밋 신호)를 흘리고 스트림을 끝내는 최소 런타임.
// 끝은 조정자가 스트림 끝에서 합성한다(옛 telemetry 의 자리 — 화면에 가지 않는 합성 끝).
function fakeRuntime(sessionId: string, text: string): CoordinatorRuntime {
  return {
    send: () =>
      (async function* (): AsyncIterable<SessionEvent> {
        yield { type: 'session.info', sessionId, oo: { patch: { cwd: '/w' } } } as SessionEvent
        // 삽입 확정 — 처리기가 보낸 입력이 하네스에 들어갔다(`prompt.accepted`).
        // 받은 확정 입력의 최소 모양 — 저장·중계 경로가 읽는 칸만 싣는다.
        yield {
          type: 'prompt.accepted',
          sessionId,
          oo: { text, uuid: 'prompt-item' }
        } as unknown as SessionEvent
      })(),
    close: () => undefined
  } as unknown as CoordinatorRuntime
}

async function runArrival(arrival: Arrival): Promise<{
  frames: unknown[]
  forwarded: string[]
}> {
  const replay = replayLink(arrival.frames)
  const forwarded: string[] = []
  const sender = createPersistenceSender({
    newId: () => 'm-1',
    link: replay.link as never,
    sendEvent: (_owner, ev) => void forwarded.push(ev.type),
    failTurn: vi.fn()
  })
  // bootstrap 배선과 동형 — 실제 발행기: 저장 송신 → 제목 → 세션 순서 중계.
  const publisher = createSessionPublisher<unknown>({
    persist: (turn, ev) => sender.onTurnEvent(turn as AgentTurn, ev),
    title: () => {},
    relay: (turn, ev) => sender.relay(turn as AgentTurn, ev),
    sendChat: (_owner, ev) => void forwarded.push(ev.type),
    broadcastBackground: () => {},
    reportStageError: () => {}
  })
  // 0067: 프롬프트도 큐 경유 — enqueue→예약 후 첫 모델 출력(uuid=item id) 관측으로 커밋된다.
  const pendingMessages = new PendingMessageQueue()
  pendingMessages.enqueue('draft-key', { text: arrival.message }, 1, 'prompt-item')
  const initialBatch = pendingMessages.reserveItem('draft-key', 'prompt-item')!
  // 이 helper는 SessionRuntime을 우회하는 Coordinator 대역이다. 실제 Runtime이 동기
  // sendMessage 반환 직후 수행하는 accepted commit을 같은 경계에서 모사한다.
  pendingMessages.commitMany('draft-key', [initialBatch])
  const coordinator = new TurnCoordinator({
    runtime: fakeRuntime(arrival.sessionId, arrival.message),
    publisher,
    persist: sender as never,
    registry: { promote: vi.fn() },
    classifyError: (err) => {
      throw err
    },
    activeTurns: { begin: vi.fn(), confirm: vi.fn(), end: vi.fn() },
    pendingMessages,
    backgroundTasks: new BackgroundTaskTracker(),
    persistResponseBoundaries: () => false
  } as never)
  await coordinator.run(arrivalTurn(arrival), { sessionId: null, text: '', cwd: '/w' } as never, {
    sharedPathProjectId: null
  })
  return { frames: replay.frames, forwarded }
}

describe('continuity 계약 — 도착 턴 송신 (0064 r2)', () => {
  it('핸드오프 첫 턴은 계보·마커 제목·자동 메시지를 표본대로 보내고 echo 는 coordinator 가 내지 않는다', async () => {
    const { frames, forwarded } = await runArrival(SAMPLE.handoff)

    expect(frames).toEqual(SAMPLE.handoff.frames)
    // user 커밋은 echo 관측 단일 경로(0067 AC6): 저장 뒤 확정 입력(prompt.accepted)이 창으로 간다.
    expect(forwarded).toEqual(SAMPLE.handoff.forwarded)
  })

  it('분기 첫 턴은 계보와 새 발화를 표본대로 보내고 echo 는 coordinator 가 내지 않는다', async () => {
    const { frames, forwarded } = await runArrival(SAMPLE.fork)

    expect(frames).toEqual(SAMPLE.fork.frames)
    expect(forwarded).toEqual(SAMPLE.fork.forwarded)
  })
})

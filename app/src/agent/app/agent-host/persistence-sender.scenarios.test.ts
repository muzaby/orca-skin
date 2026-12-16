// 저장 스트림 시나리오 — 생산 측(에이전트 호스트). 실제 코디네이터·버스·송신기를 돌려 나온 프레임이
// 계약 표본(`PERSISTENCE_SCENARIOS`)과 같은지, 창으로 간 이벤트가 기대와 같은지 본다. 데이터 호스트(수신기·
// DB)는 띄우지 않는다 — 요청 응답은 표본이 준다. 같은 표본을 `persistence-receiver.*.test.ts` 가 소비한다.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { ST01_WINDOW_EVENTS } from '../../../shared/message-identity.testfixture'
import { PERSISTENCE_SCENARIOS } from '../../../node/shared/contract-persistence.testfixture'
import {
  FAILURE_SESSION_ID,
  FAILURE_SOURCES,
  runFailureScenario,
  type FailureSource
} from '../../features/chat/turn-failure.scenario.testfixture'
import { replayLink } from './persistence-link.testfixture'
import {
  ARTIFACT_PUBLICATION_ID,
  runArtifactScenario,
  runBoundaryScenario,
  runIdentityScenario,
  type WindowEvent
} from './persistence-scenarios.testfixture'
import { createAcpContent } from '../../adapters/common/acp-content'
import type { AcpTaken } from '../../features/sessions/acp-received'
import { createPersistenceSender } from './persistence-sender'
import { SEGMENT_META } from '../../../shared/session-segment'

// 표본 프레임은 고정된 시각·식별자로 만들어졌다 — 같은 값으로 돌려야 같은 프레임이 나온다.
const ids = vi.hoisted(() => ({ next: 0 }))
vi.mock('node:crypto', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:crypto')>()),
  randomUUID: () => `uuid-${++ids.next}`
}))

beforeEach(() => {
  ids.next = 0
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

// 번호 열 — 옛 이벤트 하나가 여러 세션 이벤트로 나뉘어도 같은 묶음 키가 연속이면 한 번만 센다.
// 창 이벤트는 세션 이벤트(`oo.messageKey`)이고 옛 표본(`ST01_WINDOW_EVENTS`)은 최상위 `messageKey` 다 — 둘 다 읽는다.
function messageKeyOf(ev: unknown): unknown {
  if (typeof ev !== 'object' || ev === null) return undefined
  const rec = ev as { messageKey?: unknown; oo?: { messageKey?: unknown } }
  return rec.oo?.messageKey ?? rec.messageKey
}

function keySequence(events: readonly unknown[]): string[] {
  const keys: string[] = []
  for (const ev of events) {
    const key = messageKeyOf(ev)
    if (typeof key !== 'string' || keys.at(-1) === key) continue
    keys.push(key)
  }
  return keys
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
const settle = async (): Promise<void> => {
  await tick()
  await tick()
}

interface SenderOptions {
  // Work 구간 — 처리기 수명 기계가 running 을 턴의 첫 표시 내용 앞에, 끝 상태를 같은 구간 id 로 낸다(0360 D-006).
  segment?: (turn: TurnContext<ClientRef>) => string
  // 끝 상태 사유 — 실패 턴은 error 다(구간 결과 `failed`).
  stop?: 'end_turn' | 'error'
}

function senderFor(
  scenario: keyof typeof PERSISTENCE_SCENARIOS | string,
  options: SenderOptions = {}
): {
  sender: ReturnType<typeof createPersistenceSender>
  frames: ReturnType<typeof replayLink>['frames']
  window: WindowEvent[]
  failures: string[]
} {
  const replay = replayLink(PERSISTENCE_SCENARIOS[scenario]!)
  const window: WindowEvent[] = []
  const failures: string[] = []
  const content = createAcpContent(() => 'acp-id')
  const segmentMeta = (id: string): Record<string, unknown> => ({ [SEGMENT_META]: id })
  const opened = new WeakSet<object>()
  let issued = 0
  const sender = createPersistenceSender({
    newId: () => String(++issued),
    link: replay.link as never,
    sendEvent: (_owner, ev) => void window.push(structuredClone(ev) as never),
    takeAcp: (turn, ev): AcpTaken[] => {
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
      const segment = options.segment?.(turn)
      if (segment !== undefined && ev.type === 'message.completed' && !opened.has(turn)) {
        opened.add(turn)
        out.unshift({
          notification: {
            sessionId,
            update: {
              sessionUpdate: 'state_update',
              state: 'running',
              _meta: segmentMeta(segment)
            } as AcpTaken['notification']['update']
          }
        })
      }
      if (ev.type === 'telemetry') {
        out.push({
          notification: {
            sessionId,
            update: {
              sessionUpdate: 'state_update',
              state: 'idle',
              stopReason: options.stop ?? 'end_turn',
              ...(segment !== undefined ? { _meta: segmentMeta(segment) } : {})
            } as AcpTaken['notification']['update']
          }
        })
      }
      return out
    },
    failTurn: (_turn, message) => void failures.push(message)
  })
  return { sender, frames: replay.frames, window, failures }
}

describe('저장 스트림 시나리오 — 송신', () => {
  it('메시지 식별 시나리오는 라이브 번호 열과 프레임이 계약 표본과 같다', async () => {
    const { sender, frames, window, failures } = senderFor('identity')
    await runIdentityScenario(sender, window, settle)
    expect(failures).toEqual([])
    // 창은 세션 이벤트다(0360 §10-A) — 번호 열(연속으로 같은 묶음 키는 한 번)이 옛 표본의 번호 열과 같다.
    expect(keySequence(window)).toEqual(keySequence(ST01_WINDOW_EVENTS))
    expect(frames).toEqual(PERSISTENCE_SCENARIOS.identity)
  })

  it('Work 응답 경계 시나리오는 첫 입력과 steer 커밋 둘레의 프레임이 계약 표본과 같다', async () => {
    const { sender, frames, window } = senderFor('boundary', { segment: () => 'seg-1' })
    await runBoundaryScenario(sender, window, settle)
    expect(frames).toEqual(PERSISTENCE_SCENARIOS.boundary)
  })

  it('산출물 확인 응답이 원래 메시지 번호로 창에 도착하고 다음 이벤트가 그 뒤에 온다', async () => {
    const { sender, frames, window, failures } = senderFor('artifact')
    const { ownerKey } = await runArtifactScenario(sender, window, settle, () => {})
    expect(failures).toEqual([])
    expect(ownerKey).toEqual(expect.any(String))
    // 확인을 기다리는 동안 뒤 이벤트(다음 메시지·영수증 뒤 메시지)는 줄을 서고, 확인 뒤 순서대로 간다.
    expect(window.slice(-2)).toEqual([
      expect.objectContaining({
        type: 'session.tool',
        acp: expect.objectContaining({
          sessionUpdate: 'tool_call_update',
          toolCallId: 'publisher'
        }),
        oo: expect.objectContaining({
          messageKey: ownerKey,
          messageKeySource: 'owner',
          artifact: expect.objectContaining({
            publicationId: ARTIFACT_PUBLICATION_ID,
            filename: 'report.md'
          })
        })
      }),
      expect.objectContaining({
        type: 'session.message',
        acp: expect.objectContaining({
          sessionUpdate: 'agent_message',
          content: [{ type: 'text', text: 'after receipt' }]
        })
      })
    ])
    expect(frames).toEqual(PERSISTENCE_SCENARIOS.artifact)
  })

  it.each<FailureSource>(FAILURE_SOURCES)(
    '%s 실패 시나리오는 확정된 입력에 붙은 실패 영수증과 프레임이 계약 표본과 같다',
    async (source) => {
      // Work 실패는 구간 안에서 난다 — 처리기 running 이 구간을 열고 실패 끝 상태(error)가 같은 구간 id 로 닫는다.
      const { sender, frames, window, failures } = senderFor(
        'failure-' + source,
        source === 'work'
          ? {
              segment: (turn) => 'segment-' + String((turn.owner as { id: unknown }).id),
              stop: 'error'
            }
          : {}
      )
      await runFailureScenario(source, {
        persist: sender,
        onTurnEvent: (turn, ev) => sender.onTurnEvent(turn, ev),
        relay: (turn, ev) => sender.relay(turn, ev),
        window: (ev) => void window.push(ev),
        settle
      })
      expect(failures).toEqual([])
      expect(frames).toEqual(PERSISTENCE_SCENARIOS['failure-' + source])
      // 창의 오류 자리는 세션 상태 갱신이다(`oo.error`, 0360 §10-A) — 실패 영수증은 `oo.failure` 로 붙는다.
      const screen = window as unknown as Array<{ type: string; oo?: Record<string, unknown> }>
      const errors = screen.filter(
        (ev) => ev.type === 'session.state' && ev.oo?.error !== undefined
      )
      expect(errors).toHaveLength(2)
      if (source === 'unaccepted' || source === 'stale') {
        expect(errors.map((ev) => ev.oo?.failure)).toEqual([undefined, undefined])
        return
      }
      // 구간 열림·닫힘은 처리기 상태 갱신이 싣는다 — 조정자의 response.boundary 는 창으로 가지 않는다(D-006·D-007).
      expect(screen.filter((ev) => ev.type === 'response.boundary')).toEqual([])
      for (const [index, ev] of errors.entries()) {
        const i = index + 1
        const expectedOwner = source === 'listen' ? 'i:n:provider-input-' + i : 'u:a' + i + ',b' + i
        // 실패는 같은 메시지 번호를 쓴다 — Work 는 실패 영수증 구간 id 가 가리키는 구간(H12)을 연 부분 답의 메시지에 붙는다.
        const message = i
        const expected = {
          failureId: 'failure-' + i,
          ownerUserMessageKey: expectedOwner,
          assistantMessageKey: 'a:' + message,
          occurredAt: 1234,
          ...(source === 'work' ? { responseBoundaryId: 'segment-' + i } : {})
        }
        expect(ev).toMatchObject({
          sessionId: FAILURE_SESSION_ID,
          oo: { messageKey: expected.assistantMessageKey, failure: expected }
        })
      }
    }
  )
})

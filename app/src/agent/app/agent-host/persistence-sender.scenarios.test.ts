// 저장 스트림 시나리오 — 생산 측(에이전트 호스트). 실제 코디네이터·버스·송신기를 돌려 나온 프레임이
// 계약 표본(`PERSISTENCE_SCENARIOS`)과 같은지, 창으로 간 이벤트가 기대와 같은지 본다. 데이터 호스트(수신기·
// DB)는 띄우지 않는다 — 요청 응답은 표본이 준다. 같은 표본을 `persistence-receiver.*.test.ts` 가 소비한다.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import type { NormalizedEvent } from '../../../shared/ipc'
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
  runIdentityScenario
} from './persistence-scenarios.testfixture'
import { createAcpContent } from '../../adapters/common/acp-content'
import type { AcpTaken } from '../../features/sessions/acp-received'
import { createPersistenceSender } from './persistence-sender'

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

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
const settle = async (): Promise<void> => {
  await tick()
  await tick()
}

function senderFor(scenario: keyof typeof PERSISTENCE_SCENARIOS | string): {
  sender: ReturnType<typeof createPersistenceSender>
  frames: ReturnType<typeof replayLink>['frames']
  window: NormalizedEvent[]
  failures: string[]
} {
  const replay = replayLink(PERSISTENCE_SCENARIOS[scenario]!)
  const window: NormalizedEvent[] = []
  const failures: string[] = []
  const content = createAcpContent(() => 'acp-id')
  let issued = 0
  const sender = createPersistenceSender({
    newId: () => String(++issued),
    link: replay.link as never,
    sendEvent: (_owner, ev) => void window.push(structuredClone(ev) as never),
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
  return { sender, frames: replay.frames, window, failures }
}

describe('저장 스트림 시나리오 — 송신', () => {
  it('메시지 식별 시나리오는 라이브 번호 열과 프레임이 계약 표본과 같다', async () => {
    const { sender, frames, window, failures } = senderFor('identity')
    await runIdentityScenario(sender, window, settle)
    expect(failures).toEqual([])
    expect(window).toEqual(ST01_WINDOW_EVENTS)
    expect(frames).toEqual(PERSISTENCE_SCENARIOS.identity)
  })

  it('Work 응답 경계 시나리오는 첫 입력과 steer 커밋 둘레의 프레임이 계약 표본과 같다', async () => {
    const { sender, frames, window } = senderFor('boundary')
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
        type: 'tool.call.completed',
        messageKey: ownerKey,
        messageKeySource: 'owner',
        artifact: expect.objectContaining({
          publicationId: ARTIFACT_PUBLICATION_ID,
          filename: 'report.md'
        })
      }),
      expect.objectContaining({ type: 'message.completed', message: { text: 'after receipt' } })
    ])
    expect(frames).toEqual(PERSISTENCE_SCENARIOS.artifact)
  })

  it.each<FailureSource>(FAILURE_SOURCES)(
    '%s 실패 시나리오는 확정된 입력에 붙은 실패 영수증과 프레임이 계약 표본과 같다',
    async (source) => {
      const { sender, frames, window, failures } = senderFor('failure-' + source)
      await runFailureScenario(source, {
        persist: sender,
        onTurnEvent: (turn, ev) => sender.onTurnEvent(turn, ev),
        relay: (turn, ev) => sender.relay(turn, ev),
        window: (ev) => void window.push(ev),
        settle
      })
      expect(failures).toEqual([])
      expect(frames).toEqual(PERSISTENCE_SCENARIOS['failure-' + source])
      const errors = window.filter((event) => event.type === 'error')
      expect(errors).toHaveLength(2)
      if (source === 'unaccepted' || source === 'stale') {
        expect(errors.map((ev) => ev.failure)).toEqual([undefined, undefined])
        return
      }
      const begins = window.filter(
        (ev) => ev.type === 'response.boundary' && ev.boundary.phase === 'begin'
      )
      for (const [index, ev] of errors.entries()) {
        const i = index + 1
        const expectedOwner = source === 'listen' ? 'i:n:provider-input-' + i : 'u:a' + i + ',b' + i
        const boundary = begins.at(index)
        const expected = {
          failureId: 'failure-' + i,
          ownerUserMessageKey: expectedOwner,
          assistantMessageKey: 'a:' + i,
          occurredAt: 1234,
          ...(boundary?.type === 'response.boundary'
            ? { responseBoundaryId: boundary.boundary.id }
            : {})
        }
        if (source === 'work') {
          expect(boundary).toMatchObject({ messageKey: expected.assistantMessageKey })
          expect(window).toContainEqual(
            expect.objectContaining({
              type: 'response.boundary',
              messageKey: expected.assistantMessageKey,
              boundary: { phase: 'end', id: expected.responseBoundaryId, outcome: 'failed' }
            })
          )
        }
        expect(ev).toMatchObject({
          sessionId: FAILURE_SESSION_ID,
          messageKey: expected.assistantMessageKey,
          failure: expected
        })
      }
    }
  )
})

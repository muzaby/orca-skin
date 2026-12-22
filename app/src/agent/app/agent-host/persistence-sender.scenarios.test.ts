// 저장 스트림 시나리오 — 생산 측(에이전트 호스트). 실제 코디네이터·버스·송신기를 돌려 나온 프레임이
// 계약 표본(`PERSISTENCE_SCENARIOS`)과 같은지, 창으로 간 이벤트가 기대와 같은지 본다. 데이터 호스트(수신기·
// DB)는 띄우지 않는다 — 요청 응답은 표본이 준다. 같은 표본을 `persistence-receiver.*.test.ts` 가 소비한다.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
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

function requestReplayLink(
  expected: readonly ReturnType<typeof replayLink>['frames'][number][]
): ReturnType<typeof replayLink> {
  const requests = expected.filter((frame) => frame.kind === 'request')
  const seen = new Map<string, number>()
  const frames: ReturnType<typeof replayLink>['frames'] = []
  const closed = new Set<() => void>()
  return {
    frames,
    link: {
      notify(method, payload) {
        frames.push({ kind: 'notify', method, payload: structuredClone(payload) })
        return true
      },
      request(method, payload) {
        const index = seen.get(method) ?? 0
        seen.set(method, index + 1)
        const sample = requests.filter((frame) => frame.method === method)[index]
        const answer = sample?.answer ?? null
        frames.push({
          kind: 'request',
          method,
          payload: structuredClone(payload),
          answer
        })
        return Promise.resolve(structuredClone(answer))
      },
      onClosed(listener) {
        closed.add(listener)
        return () => void closed.delete(listener)
      }
    },
    close() {
      for (const listener of [...closed]) listener()
    }
  }
}

function senderFor(
  scenario: keyof typeof PERSISTENCE_SCENARIOS | string,
  useRequestReplay = false
): {
  sender: ReturnType<typeof createPersistenceSender>
  frames: ReturnType<typeof replayLink>['frames']
  window: WindowEvent[]
  failures: string[]
} {
  const replay = useRequestReplay
    ? requestReplayLink(PERSISTENCE_SCENARIOS[scenario]!)
    : replayLink(PERSISTENCE_SCENARIOS[scenario]!)
  const window: WindowEvent[] = []
  const failures: string[] = []
  let issued = 0
  const sender = createPersistenceSender({
    newId: () => String(++issued),
    link: replay.link as never,
    sendEvent: (_owner, ev) => void window.push(structuredClone(ev) as never),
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
    // 0364 K1-K6: tool_call_content_chunk 는 메시지 묶음 키를 받지 않는다.
    const expected = PERSISTENCE_SCENARIOS.identity.map((frame) => {
      const event = (
        frame.payload as { event?: { acp?: { sessionUpdate?: string }; oo?: unknown } }
      ).event
      if (event?.acp?.sessionUpdate !== 'tool_call_content_chunk') return frame
      const payload = structuredClone(frame.payload) as { event: { oo?: unknown } }
      delete payload.event.oo
      return { ...frame, payload }
    })
    expect(frames).toEqual(expected)
  })

  it('Work 응답 경계 시나리오는 첫 입력과 steer 커밋 둘레의 프레임이 계약 표본과 같다', async () => {
    const { sender, frames, window } = senderFor('boundary', true)
    await runBoundaryScenario(sender, window, settle)
    // 0364: state_update running 은 스트림 원천이므로 agent_message 가 trigger 하는 turn.commitUser 보다 앞에 온다.
    const expected = [...PERSISTENCE_SCENARIOS.boundary]
    const [running] = expected.splice(2, 1)
    expected.splice(1, 0, running!)
    expect(frames).toEqual(expected)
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
      const { sender, frames, window, failures } = senderFor('failure-' + source, true)
      await runFailureScenario(source, {
        persist: sender,
        onTurnEvent: (turn, ev) => sender.onTurnEvent(turn, ev),
        relay: (turn, ev) => sender.relay(turn, ev),
        window: (ev) => void window.push(ev),
        settle
      })
      expect(failures).toEqual([])
      const expected = PERSISTENCE_SCENARIOS['failure-' + source]!
      const relevant = (list: typeof frames): typeof frames =>
        list.filter(
          (frame) =>
            !(
              frame.method === 'turn.event' &&
              (frame.payload as { event?: { type?: string; acp?: { sessionUpdate?: string } } })
                .event?.acp?.sessionUpdate !== 'agent_message'
            )
        )
      // 0364: turn-failure.scenario.testfixture.ts 는 running · idle(error) · usage_update · user_message 를 스트림에서
      // 직접 내고, work/claude 는 provider/batch.nativeMessageId 없이 retryable: false 로, opencode 는 provider 없이
      // nativeMessageId=provider-input-* 로 낸다.
      const normalizeLegacyExpected = (frame: (typeof frames)[number]): (typeof frames)[number] => {
        if (source === 'claude' || source === 'work') {
          if (frame.method === 'turn.commitUser') {
            const payload = structuredClone(frame.payload) as { batch: Record<string, unknown> }
            delete payload.batch.nativeMessageId
            return { ...frame, payload }
          }
          if (frame.method === 'turn.failureEvent') {
            const payload = structuredClone(frame.payload) as {
              event: { oo: { error: Record<string, unknown> } }
            }
            delete payload.event.oo.error.provider
            payload.event.oo.error.retryable = false
            return { ...frame, payload }
          }
        }
        if (source === 'opencode' && frame.method === 'turn.failureEvent') {
          const payload = structuredClone(frame.payload) as {
            event: { oo: { error: Record<string, unknown>; nativeMessageId?: string } }
          }
          delete payload.event.oo.error.provider
          if (payload.event.oo.nativeMessageId?.startsWith('provider-assistant-')) {
            payload.event.oo.nativeMessageId = payload.event.oo.nativeMessageId.replace(
              'provider-assistant-',
              'provider-input-'
            )
          }
          return { ...frame, payload }
        }
        if (source === 'work' && frame.method === 'turn.event') {
          const payload = structuredClone(frame.payload) as {
            event: { acp?: { messageId?: string }; oo?: { messageKey?: string } }
          }
          if (payload.event.acp?.messageId === 'acp-id') {
            payload.event.acp.messageId =
              payload.event.oo?.messageKey === 'a:1' ? 'partial-1' : 'partial-2'
          }
          return { ...frame, payload }
        }
        return frame
      }
      expect(relevant(frames)).toEqual(relevant(expected).map(normalizeLegacyExpected))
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

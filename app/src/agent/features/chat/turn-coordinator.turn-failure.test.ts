import { expect, it, vi } from 'vitest'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { ClientRef } from '../../../node/contracts/client'
import {
  FAILURE_SESSION_ID,
  FAILURE_SOURCES,
  runFailureScenario,
  type FailureSource
} from './turn-failure.scenario.testfixture'
import type { TurnPersistSink } from './turn-sinks'

it.each<FailureSource>(FAILURE_SOURCES)(
  'joins the %s failure to the committed response input across the host protocol',
  async (source) => {
    const events: NormalizedEvent[] = []
    let committed = 0
    let receipts = 0
    // 저장 쪽은 영수증을 돌려주는 가짜다 — 확정은 데이터 호스트가 하고 코디네이터는 그 영수증을 이벤트에 붙인다.
    const commitFailure = vi.fn(
      async (
        _turn: unknown,
        _event: unknown,
        occurrence: Record<string, unknown>
      ): Promise<Record<string, unknown>> => ({
        ...occurrence,
        assistantMessageKey: 'a:' + ++receipts
      })
    )
    const persist = {
      persist: vi.fn(),
      finalizeTurn: vi.fn(),
      flushAskAnswers: vi.fn(),
      commitUserMessage: async () => ++committed,
      commitFailure
    } as unknown as TurnPersistSink<ClientRef>
    await runFailureScenario(source, {
      persist,
      onTurnEvent: () => {},
      relay: (_turn, ev) => void events.push(ev),
      window: (ev) => void events.push(ev),
      settle: async () => {}
    })
    const errors = events.filter((event) => event.type === 'error')
    expect(errors).toHaveLength(2)
    if (source === 'unaccepted' || source === 'stale') {
      expect(commitFailure).not.toHaveBeenCalled()
      expect(errors.map((ev) => ev.failure)).toEqual([undefined, undefined])
      return
    }
    expect(commitFailure).toHaveBeenCalledTimes(2)
    const begins = events.filter(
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
        expect(events).toContainEqual(
          expect.objectContaining({
            type: 'response.boundary',
            boundary: { phase: 'end', id: expected.responseBoundaryId, outcome: 'failed' }
          })
        )
      }
      expect(ev).toMatchObject({ sessionId: FAILURE_SESSION_ID, failure: expected })
      expect(ev.error.message).toBe(
        source === 'opencode'
          ? 'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.'
          : 'Failure'
      )
      expect(ev.error.category).toBe('stream_error')
    }
  }
)

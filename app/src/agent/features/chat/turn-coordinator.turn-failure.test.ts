import { expect, it, vi } from 'vitest'
import type { SessionEvent } from '../../../shared/session-events'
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
    const events: SessionEvent[] = []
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
    // 실패 오류 칸은 끝 사유 error 인 상태 갱신이 싣는다(`oo.error`) — 조정자의 정리된 오류 한 건씩.
    const errors = events.filter(
      (event): event is Extract<typeof event, { type: 'session.state' }> =>
        event.type === 'session.state' && event.oo?.error !== undefined
    )
    expect(errors).toHaveLength(2)
    if (source === 'unaccepted' || source === 'stale') {
      expect(commitFailure).not.toHaveBeenCalled()
      expect(errors.map((ev) => ev.oo?.failure)).toEqual([undefined, undefined])
      return
    }
    expect(commitFailure).toHaveBeenCalledTimes(2)
    // 0360 D-006 · R6: 구간 id 는 영수증에만 실린다 — 조정자는 응답 경계 사건을 따로 내지 않는다(어휘에서 퇴역).
    for (const [index, ev] of errors.entries()) {
      const i = index + 1
      // 입력 수신은 하네스 메시지 id 로 식별한다(D-014) — 출처 있는 수신 입력의 키는 `i:<messageId>`.
      const expectedOwner = source === 'listen' ? 'i:provider-input-' + i : 'u:a' + i + ',b' + i
      const expected = {
        failureId: 'failure-' + i,
        ownerUserMessageKey: expectedOwner,
        assistantMessageKey: 'a:' + i,
        occurredAt: 1234,
        ...(source === 'work' ? { responseBoundaryId: 'segment-' + i } : {})
      }
      expect(ev).toMatchObject({ sessionId: FAILURE_SESSION_ID, oo: { failure: expected } })
      expect(ev.oo?.error).toMatchObject({
        category: 'stream_error',
        message:
          source === 'opencode'
            ? 'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.'
            : 'Failure'
      })
    }
  }
)

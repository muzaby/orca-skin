// 저장 스트림 계약 — 생산 측(에이전트 호스트). 같은 표본을 데이터 호스트의
// `persistence-receiver.contract.test.ts` 가 소비한다.
import { describe, expect, it, vi } from 'vitest'
import type { SessionEvent } from '../../../shared/session-events'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { PERSISTENCE_SAMPLE as SAMPLE } from '../../../node/shared/contract-persistence.testfixture'
import { createPersistenceSender } from './persistence-sender'

type AgentTurn = TurnContext<ClientRef>

function sampleTurn(): AgentTurn {
  return {
    owner: { id: 1 },
    controller: new AbortController(),
    titleAdapter: { id: SAMPLE.backend },
    askPendingIds: [],
    pendingAskAnswers: [],
    askResolved: new Map(),
    openToolRuns: new Map(),
    ...structuredClone(SAMPLE.turn)
  } as unknown as AgentTurn
}

describe('저장 스트림 계약 — 송신', () => {
  it('표본 턴의 시작·이벤트·끝 프레임이 계약 표본과 같다', () => {
    const frames: Array<{ method: string; payload: unknown }> = []
    const link = {
      notify: (method: string, payload: unknown) => void frames.push({ method, payload }),
      request: vi.fn(),
      onClosed: vi.fn()
    }
    let issued = 0
    const sender = createPersistenceSender({
      newId: () => `m-${++issued}`,
      link: link as never,
      sendEvent: vi.fn(),
      failTurn: vi.fn()
    })
    const turn = sampleTurn()
    for (const ev of SAMPLE.input) sender.onTurnEvent(turn, structuredClone(ev) as SessionEvent)
    sender.finalizeTurn!(turn)
    expect(frames).toEqual(SAMPLE.frames)
  })
})

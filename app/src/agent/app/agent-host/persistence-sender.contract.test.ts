// 저장 스트림 계약 — 생산 측(에이전트 호스트). 같은 표본을 데이터 호스트의
// `persistence-receiver.contract.test.ts` 가 소비한다.
import { describe, expect, it, vi } from 'vitest'
import type { LegacySessionEvent } from '../../../shared/message-identity.testfixture'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { PERSISTENCE_SAMPLE as SAMPLE } from '../../../node/shared/contract-persistence.testfixture'
import { createAcpContent } from '../../adapters/common/acp-content'
import { sessionEventOfAcp, sessionPatchEvent } from '../../contracts/session-facts'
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
    const content = createAcpContent(() => 'acp-id')
    let issued = 0
    const sender = createPersistenceSender({
      newId: () => `m-${++issued}`,
      link: link as never,
      sendEvent: vi.fn(),
      failTurn: vi.fn()
    })
    const turn = sampleTurn()
    for (const raw of SAMPLE.input) {
      const ev = structuredClone(raw) as LegacySessionEvent
      const sessionId = 'sessionId' in ev ? (ev.sessionId ?? '') : ''
      if (ev.type === 'session.updated') {
        sender.onTurnEvent(turn, sessionPatchEvent(sessionId, ev.patch))
      }
      for (const signal of content.map([ev as never])) {
        if (
          signal.kind === 'update' &&
          !signal.update.sessionUpdate.startsWith('_com.orcinus-orca/')
        ) {
          const event =
            signal.update.sessionUpdate === 'session_info_update'
              ? ({
                  type: 'session.info',
                  sessionId: signal.session ?? sessionId,
                  acp: signal.update
                } as const)
              : sessionEventOfAcp(
                  signal.session ?? sessionId,
                  signal.update as Parameters<typeof sessionEventOfAcp>[1]
                )
          sender.onTurnEvent(turn, event)
        }
      }
    }
    sender.finalizeTurn!(turn)
    expect(frames).toEqual(SAMPLE.frames)
  })
})

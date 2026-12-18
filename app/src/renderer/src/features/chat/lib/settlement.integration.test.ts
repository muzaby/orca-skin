import type { TestWireEvent } from '../../../../../shared/test-wire-event.testfixture'
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { LoadedSession } from '../../../../../shared/ipc'
import { SETTLEMENT_LOADED } from '../../../../../shared/contract-history-parts.testfixture'
import {
  SETTLEMENT_FLOWS,
  SETTLEMENT_SCENARIOS
} from '../../../../../shared/contract-turn-events.testfixture'
import { chatReducer, initialChatState } from '../reducer/chatReducer'
import { AssistantMessage } from '../components/transcript/AssistantMessage'
import { agentUiPolicy } from './agentPresentation'
import { partsToolCalls, toolRunOutcome } from './parts'
import { legacyToSessionEvent } from '../legacySessionEvent.testfixture'

// 에이전트가 화면에 내보낸 이벤트 열과 데이터 호스트가 저장해 복원한 세션은 계약 표본이다(0341) — 이 시험은 두 표본을 reducer 와
// 표시에 넣어 실시간과 복원이 같은 결과·같은 표시가 되는지만 본다. 표본이 실제 생산 코드의 출력과 같다는 것은 에이전트
// (`agent-host/settlement.contract.test.ts`)·데이터(`data-host/settlement.contract.test.ts`) 시험이 묶는다.
describe('0239 SDK to persisted and rendered settlement', () => {
  it.each(SETTLEMENT_SCENARIOS)(
    'keeps live and loaded %s outcomes equal through the full result path',
    (scenario) => {
      const delivered = SETTLEMENT_FLOWS[scenario].events as TestWireEvent[]
      let live = chatReducer(initialChatState, { type: 'BEGIN_TURN' })
      for (const event of delivered)
        live = chatReducer(live, { type: 'RECV_EVENT', event: legacyToSessionEvent(event) })
      const loaded = chatReducer(initialChatState, {
        type: 'LOAD_SESSION',
        session: SETTLEMENT_LOADED[scenario] as LoadedSession
      })
      const liveCall = partsToolCalls(live.messages.flatMap((message) => message.parts))[0]
      const loadedCall = partsToolCalls(loaded.messages.flatMap((message) => message.parts))[0]
      const expected =
        scenario === 'late-result'
          ? 'completed'
          : scenario === 'user-rejected'
            ? 'rejected'
            : scenario === 'cancelled'
              ? 'cancelled'
              : 'not_executed'
      expect(toolRunOutcome(liveCall.result)).toBe(expected)
      expect(loadedCall.result).toEqual(liveCall.result)
      expect(delivered.some((event) => event.type === 'tool.call.retracted')).toBe(false)
      expect(delivered.at(-1)?.type).toBe('telemetry')
      expect(delivered.findIndex((event) => event.type === 'tool.call.completed')).toBeLessThan(
        delivered.length - 1
      )
      for (const state of [live, loaded]) {
        const message = state.messages.find((message) => message.role === 'assistant')!
        const html = renderToStaticMarkup(
          createElement(AssistantMessage, {
            message,
            transcriptPolicy: agentUiPolicy('code').transcript
          })
        )
        const label =
          expected === 'rejected'
            ? '거부됨'
            : expected === 'cancelled'
              ? '취소됨'
              : expected === 'not_executed'
                ? '실행되지 않음'
                : '읽음'
        expect(html).toContain(label)
        expect(html).not.toContain('sr-only')
        expect(html).not.toContain('text-bad')
      }
      if (scenario === 'late-result') expect(liveCall.result?.nonExecution).toBeUndefined()
    }
  )
})

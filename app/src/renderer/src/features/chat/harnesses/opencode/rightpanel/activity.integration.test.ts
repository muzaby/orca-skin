import type { TestWireEvent } from '../../../../../../../shared/test-wire-event.testfixture'
import {
  childMessageForParentToolRunId,
  sessionPanelModel
} from '../../../lib/transcriptIndex.legacy.testfixture'
import { describe, expect, it } from 'vitest'
import {
  applyBackgroundEvent,
  emptyBackgroundState,
  type BackgroundFact
} from '../../../../../../../shared/background-task'

import { OPENCODE_ACTIVITY_SAMPLE } from '../../../../../../../shared/contract-opencode-activity.testfixture'
import { chatReducer, initialChatState } from '../../../reducer/chatReducer'
import { partsText } from '../../../lib/parts'
import { legacyToSessionEvent } from '../../../legacySessionEvent.testfixture'

describe('OpenCode activity to panel projection', () => {
  it('consumes normalized child parts and journal progress through the production reducers', () => {
    let state = { ...initialChatState, sessionId: OPENCODE_ACTIVITY_SAMPLE.sessionId }
    let background = emptyBackgroundState()
    // 이벤트는 에이전트 활동 매퍼가 낸 표본이다(생산은 activity.contract.test 가 본다).
    for (const step of OPENCODE_ACTIVITY_SAMPLE.steps) {
      for (const item of step.events)
        state = chatReducer(state, {
          type: 'RECV_EVENT',
          event: legacyToSessionEvent(item as TestWireEvent)
        }) as typeof state
      for (const item of step.facts)
        background = applyBackgroundEvent(background, item as BackgroundFact)
    }
    expect(partsText(state.messages.flatMap((message) => message.parts))).not.toContain(
      'Found source'
    )
    const child = childMessageForParentToolRunId(state.messages, 'task')
    expect(child && partsText(child.parts)).toBe('Found source')
    const model = sessionPanelModel(state.messages, background)
    expect(model.agents[0].description).toBe('Inspect source')
    expect(model.processes[0]).toMatchObject({
      id: 'child:shell',
      output: 'tests running',
      status: 'running'
    })
  })
})

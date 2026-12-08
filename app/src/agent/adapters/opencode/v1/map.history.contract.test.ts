// OpenCode 도구 호출 이력 계약 — 생산 측(에이전트 어댑터). 같은 표본을 데이터 호스트의
// `src/data/features/history/tool-call-payload.opencode.test.ts` 가 소비한다.
import { describe, expect, it } from 'vitest'
import { NATIVE_HISTORY_SAMPLE } from '../../../../node/shared/contract-native-history.testfixture'
import { assistantMessage, editTool, openCodeEvent } from './adapter.testfixture'
import { OpenCodeEventMapper } from './map'

describe('OpenCode 도구 호출 이력 계약 — 정규화 이벤트', () => {
  it('edit 도구 파트는 정규화 인자와 제공자 원본 이름·입력을 함께 실은 시작 이벤트가 된다', () => {
    const mapper = new OpenCodeEventMapper('s1', 'prompt-1')
    mapper.map(openCodeEvent('message.updated', { sessionID: 's1', info: assistantMessage() }))
    const events = mapper.map(
      openCodeEvent('message.part.updated', { sessionID: 's1', part: editTool(), time: 1 })
    )

    expect(events.find((event) => event.type === 'tool.call.started')).toEqual(
      NATIVE_HISTORY_SAMPLE.toolCall.started
    )
  })
})

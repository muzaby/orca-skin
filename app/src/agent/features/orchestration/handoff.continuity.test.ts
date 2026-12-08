// Conversation Continuity 계약 — 생산 측(에이전트 호스트)의 핸드오프 입력. 같은 표본을 데이터 호스트의
// `fork.continuity.test.ts` · `persistence-receiver.continuity.test.ts` 가 소비한다. 코디네이터·송신기를
// 지나 프레임이 되는 쪽은 `app/agent-host/persistence-sender.continuity.test.ts` 가 본다.
import { describe, expect, it } from 'vitest'
import { CONTINUITY_SAMPLE as SAMPLE } from '../../../node/shared/contract-continuity.testfixture'
import { buildHandoffMessage } from './handoff'

describe('continuity 계약 — 핸드오프 입력 (0064 r2)', () => {
  it('출발 세션 제목으로 만든 자동 메시지가 표본이 데이터 호스트에 약속한 첫 user 입력이다', () => {
    expect(buildHandoffMessage(SAMPLE.source.title, SAMPLE.source.id)).toBe(SAMPLE.handoff.message)
  })

  it('자동 메시지는 출발 세션 제목을 담고 제목이 없으면 세션 id 앞 8자로 대신한다', () => {
    expect(buildHandoffMessage(SAMPLE.source.title, SAMPLE.source.id)).toContain(
      `"${SAMPLE.source.title}"`
    )
    expect(buildHandoffMessage('  ', SAMPLE.source.id)).toContain(
      `"${SAMPLE.source.id.slice(0, 8)}"`
    )
  })
})

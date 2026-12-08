// 사용량 계약 — 생산 측(에이전트 호스트의 Claude 어댑터). 같은 표본을 데이터 호스트의 `tracker.contract.test.ts` 가
// 원장에 쓰고 복원한다. 여기서는 프록시가 usage 를 0 으로 주는 턴에서 마지막 양수 `message_delta` 가 컨텍스트로 채택되는지 본다.
import { expect, it } from 'vitest'
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { USAGE_SAMPLE } from '../../../node/shared/contract-usage.testfixture'
import { claudeToNormalized, type MapContext } from './map'

it('adopts the last positive message_delta as the context when the proxy reports zero assistant usage', () => {
  const ctx: MapContext = { sessionId: 'sess-1', cwd: '/w' }
  const events = USAGE_SAMPLE.claude.wire.flatMap((message) =>
    claudeToNormalized(message as unknown as SDKMessage, ctx)
  )
  const telemetry = events.find((event) => event.type === 'telemetry')
  expect(telemetry).toMatchObject({ type: 'telemetry', sessionId: 'sess-1' })
  expect(telemetry?.type === 'telemetry' ? telemetry.usage : undefined).toEqual(
    USAGE_SAMPLE.claude.turnUsage
  )
})

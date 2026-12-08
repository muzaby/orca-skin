import { describe, expect, it } from 'vitest'
import { OpenCodeEventMapper } from '../../adapters/opencode/v1/map'
import { openCodeContextWindow } from '../../adapters/opencode/v1/context-usage'
import { assistantMessage, openCodeEvent } from '../../adapters/opencode/v1/adapter.testfixture'
import { USAGE_SAMPLE } from '../../../node/shared/contract-usage.testfixture'

// OpenCode 어댑터가 턴 끝에 내는 사용량 — 같은 표본을 데이터 쪽 `src/data/features/usage/tracker.context-usage.test.ts`
// 가 원장에 쓰고 다시 열어 복원한다. 여기서는 마지막 단계 컨텍스트와 청구 합계를 어댑터가 올바르게 만드는지 본다.
describe('OpenCode last-step context through persistence', () => {
  it('keeps the latest step despite late prior updates, preserves billing totals and restores the donut after reopening', () => {
    const mapper = new OpenCodeEventMapper('s1', 'user', {
      provider: { 'provider-1': { models: { 'model-1': { limit: { context: 123456 } } } } }
    })
    const first = { ...assistantMessage('s1', 'user', 'a1'), time: { created: 1 } }
    const last = {
      ...assistantMessage('s1', 'user', 'a2'),
      time: { created: 2 },
      tokens: { input: 70, output: 100, reasoning: 0, cache: { read: 20, write: 10 } }
    }
    for (const info of [first, last, first])
      mapper.map(openCodeEvent('message.updated', { sessionID: 's1', info }))
    const telemetry = mapper.finish().find((event) => event.type === 'telemetry')!
    // 늦게 온 이전 단계 갱신이 마지막 단계의 컨텍스트(100)를 덮지 못하고, 청구 합계는 두 단계를 더한다.
    expect(telemetry.usage).toEqual(USAGE_SAMPLE.opencode.turnUsage)
  })
  it('uses 200k for an absent/invalid selected model limit, without borrowing another provider', () => {
    expect(openCodeContextWindow({}, 'a/b')).toBe(200000)
    for (const context of [0, -1, '128000', Infinity])
      expect(
        openCodeContextWindow({ provider: { a: { models: { b: { limit: { context } } } } } }, 'a/b')
      ).toBe(200000)
    expect(
      openCodeContextWindow(
        { provider: { other: { models: { b: { limit: { context: 1000 } } } } } },
        'a/b'
      )
    ).toBe(200000)
  })
  it('persists an explicitly empty latest step instead of resurrecting the previous nonzero context', () => {
    // 마지막 단계가 명시적으로 0 이면 어댑터는 컨텍스트 0 을 낸다 — 이전 양수 컨텍스트를 되살리는 일은 저장 쪽 몫이 아니다.
    const mapper = new OpenCodeEventMapper('s1', 'user', {})
    mapper.map(
      openCodeEvent('message.updated', {
        sessionID: 's1',
        info: {
          ...assistantMessage('s1', 'user', 'last'),
          tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }
        }
      })
    )
    const telemetry = mapper.finish().find((event) => event.type === 'telemetry')!
    expect(telemetry.usage).toEqual(USAGE_SAMPLE.opencode.emptyLatestTurnUsage)
  })
})

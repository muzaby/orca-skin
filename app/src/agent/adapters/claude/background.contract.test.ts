// 0341 background-events 계약 — 에이전트(생산): 실제 매퍼가 SDK 메시지에서 내는 백그라운드 이벤트는 계약 표본과 같다.
// 추적기(src/agent/features/chat/background-tasks.contract.test)와 창(backgroundStore.contract.test ·
// CanonicalBackgroundContent.spark.test)이 같은 표본을 받는다.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type BackgroundEvent } from '../../../shared/background-task'
import {
  BACKGROUND_FLOWS,
  backgroundGeneration,
  type BackgroundFlowName
} from '../../../shared/contract-background-events.testfixture'
import { ClaudeBackgroundMapper } from './background'

const ids = vi.hoisted(() => ({ next: 0 }))
vi.mock('node:crypto', async (original) => ({
  ...(await original<typeof import('node:crypto')>()),
  randomUUID: () => `gen-${ids.next++}`
}))

afterEach(() => vi.restoreAllMocks())

const names = Object.keys(BACKGROUND_FLOWS) as BackgroundFlowName[]

describe('Claude 백그라운드 매퍼가 내는 이벤트', () => {
  it.each(names)('흐름 %s 의 이벤트는 계약 표본과 같다', (name) => {
    ids.next = 0
    const mappers: ClaudeBackgroundMapper[] = []
    for (const step of BACKGROUND_FLOWS[name].steps) {
      while (mappers.length <= step.mapper) mappers.push(new ClaudeBackgroundMapper())
      expect(mappers[step.mapper].generation).toBe(backgroundGeneration(step.mapper))
      vi.spyOn(Date, 'now').mockReturnValue(step.now)
      const batch = mappers[step.mapper].map(step.raw, 's')
      expect(batch).toBeDefined()
      const events: BackgroundEvent[] = []
      for (const event of batch!.events) {
        if (event.type === 'provider.message') {
          expect(event.interpretationErrors).toBeUndefined()
        } else {
          events.push(event)
        }
      }
      expect(events).toEqual(step.events)
    }
  })

  it('시작 단계에서 상태를 주지 않은 작업은 running 으로 시작한다', () => {
    ids.next = 0
    vi.spyOn(Date, 'now').mockReturnValue(1000)
    const mapper = new ClaudeBackgroundMapper()
    const events = mapper.map(
      { type: 'system', subtype: 'task_started', task_id: 't', tool_use_id: 'c' },
      's'
    )!.events
    expect(events.find((event) => event.type === 'background.task')).toMatchObject({
      phase: 'started',
      patch: { status: 'running' }
    })
  })
})

// 0341 opencode-activity 계약 — 에이전트(생산): 실제 활동 매퍼가 OpenCode 이벤트에서 내는 턴 이벤트·백그라운드 이벤트는 표본과 같다.
// 소비(창 오른쪽 패널)는 src/renderer/.../opencode/rightpanel/activity.integration.test 가 같은 표본을 받는다.
import { afterEach, expect, it, vi } from 'vitest'
import { OPENCODE_ACTIVITY_SAMPLE } from '../../../../shared/contract-opencode-activity.testfixture'
import { OpenCodeActivityMapper } from './activity'

afterEach(() => vi.restoreAllMocks())

it('OpenCode 이벤트 흐름의 매퍼 출력은 계약 표본과 같다', () => {
  vi.spyOn(Date, 'now').mockReturnValue(OPENCODE_ACTIVITY_SAMPLE.now)
  const mapper = new OpenCodeActivityMapper(
    OPENCODE_ACTIVITY_SAMPLE.sessionId,
    OPENCODE_ACTIVITY_SAMPLE.promptId
  )
  for (const step of OPENCODE_ACTIVITY_SAMPLE.steps) {
    // 매퍼가 받는 이벤트 모양은 표본의 raw 그대로다.
    const batch = mapper.map(step.raw as Parameters<OpenCodeActivityMapper['map']>[0])
    expect(batch.events).toEqual(step.events)
    expect(batch.providerEvents).toEqual(step.providerEvents)
  }
})

it('자식 세션의 도구 진행은 부모 task 호출에 이어지는 백그라운드 이벤트다', () => {
  const [, task, , , shell] = OPENCODE_ACTIVITY_SAMPLE.steps
  expect(task.providerEvents).toHaveLength(1)
  expect(task.providerEvents[0]).toMatchObject({ type: 'background.call', toolUseId: 'task' })
  expect(shell.providerEvents).toHaveLength(1)
})

// 세션 삭제 계약 — 생산 측(에이전트). 데이터 호스트가 삭제 때 `discardSession` 으로 런타임 폐기를 요청하면
// 백그라운드 컨트롤러는 그 세션의 이후 이벤트만 막고 보관된 저널은 건드리지 않는다. 같은 표본을 데이터
// 호스트의 `session.delete.native-history.test.ts` 가 보관 쪽에서 본다.
import { describe, expect, it, vi } from 'vitest'
import type { BackgroundEvent } from '../../../shared/background-task'
import { SESSION_OPS_SAMPLE as SAMPLE } from '../../../node/shared/contract-session-ops.testfixture'
import { BackgroundController } from './background-controller'
import { BackgroundTaskTracker } from './background-tasks'

describe('세션 삭제 계약 — 백그라운드 폐기', () => {
  it('폐기는 보관된 저널을 지우지 않고 그 세션의 이후 이벤트를 저장·적용하지 않는다', () => {
    const journal = [structuredClone(SAMPLE.discard.journalEvent)] as BackgroundEvent[]
    const persist = vi.fn()
    const controller = new BackgroundController({
      tracker: new BackgroundTaskTracker(),
      persist,
      load: () => journal,
      publish: vi.fn(),
      runtime: () => undefined
    })
    const sessionId = SAMPLE.discard.sessionId
    const stored = structuredClone(journal)
    const before = controller.state(sessionId)

    controller.dispose(sessionId)
    controller.observe({
      ...journal[0],
      source: { ...journal[0].source, sequence: journal[0].source.sequence + 2 }
    } as BackgroundEvent)

    expect(persist).not.toHaveBeenCalled()
    expect(journal).toEqual(stored)
    expect(controller.state(sessionId)).toEqual(before)
  })
})

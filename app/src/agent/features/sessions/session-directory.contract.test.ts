// 세션 디렉터리 계약 — 생산 측(에이전트). 데이터 호스트가 `sessionBusy` 로 묻는 바쁨 판정의 대화 락 절반이
// 표본이 약속한 답을 낸다. 같은 표본을 데이터 호스트의 `session-directory.test.ts`(소비 측)와
// `src/agent/app/chat-turn/turn-context.extra-dirs.contract.test.ts`(추가 폴더 해석)가 본다.
import { describe, expect, it } from 'vitest'
import { SESSION_OPS_SAMPLE as SAMPLE } from '../../../node/shared/contract-session-ops.testfixture'
import { sessionLeaseKey } from './session-chain-lease'
import { RuntimeSupervisor } from './supervisor'

describe('세션 디렉터리 계약 — 바쁨 판정', () => {
  it('대화 락이 없으면 쉬고 준비 중인 락만 있어도 활성 자식이 없는 동안 바쁘다', () => {
    const supervisor = new RuntimeSupervisor()
    expect(supervisor.hasSession(SAMPLE.busy.sessionId)).toBe(SAMPLE.busy.idle)

    supervisor.acquireChain({
      logicalKey: sessionLeaseKey(SAMPLE.busy.sessionId),
      owner: {},
      sessionId: SAMPLE.busy.sessionId,
      requestedProviderKey: null,
      agentKind: 'work'
    })

    expect(supervisor.hasSession(SAMPLE.busy.sessionId)).toBe(SAMPLE.busy.whilePreparing)
  })
})

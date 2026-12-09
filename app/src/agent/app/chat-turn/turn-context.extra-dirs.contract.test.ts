// 추가 폴더 열 계약 — 소비 측(에이전트). 데이터 호스트가 `sessions.extra_dirs` 에 저장한 열을 resume 이
// 요청에 실린 값보다 우선해 해석한다. 같은 표본을 데이터 호스트의 `session-directory.test.ts` 가 저장 쪽에서 본다.
import { describe, expect, it } from 'vitest'
import { SESSION_OPS_SAMPLE as SAMPLE } from '../../../node/shared/contract-session-ops.testfixture'
import { resolveTurnExtraDirs } from './turn-context'

describe('추가 폴더 열 계약 — resume 해석', () => {
  it('저장된 열의 폴더를 쓰고 요청에 실린 폴더는 따르지 않는다', () => {
    expect(
      resolveTurnExtraDirs(
        { sessionId: SAMPLE.extraDirs.sessionId, extraDirs: SAMPLE.extraDirs.forged },
        { extra_dirs: SAMPLE.extraDirs.stored }
      )
    ).toEqual(SAMPLE.extraDirs.resolved)
  })

  it('새 세션은 요청에 실린 폴더를 쓴다', () => {
    expect(
      resolveTurnExtraDirs({ sessionId: null, extraDirs: SAMPLE.extraDirs.forged }, undefined)
    ).toEqual(SAMPLE.extraDirs.forged)
  })
})

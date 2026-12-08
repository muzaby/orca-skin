// 로그인 프리 배포 구성 계약 — 소비 측(에이전트 호스트 harness-config). 같은 표본을 데이터 호스트의
// `src/data/app/deployment/login-free-deployment.test.ts` 가 생산 쪽에서 본다.
import { describe, expect, it } from 'vitest'
import { DEPLOYMENT_SAMPLE as SAMPLE } from '../../../node/shared/contract-deployment.testfixture'
import { prepareHarnessConfig } from './harness-config'

describe('로그인 프리 배포 구성 계약 — spawn env 소비', () => {
  it('로그인 프리 config API 의 응답 본문은 spawn env 한 값으로 실린다', () => {
    const prepared = prepareHarnessConfig({
      config: structuredClone(SAMPLE.loginFreeConfigApi.config) as never,
      baseEnv: () => ({ ...SAMPLE.baseEnv })
    })

    expect(prepared.env).toEqual(SAMPLE.loginFreeConfigApi.env)
  })
})

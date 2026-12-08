// 0291 AC16 — 데이터 호스트 조립이 로그인 프리 연결을 시작하는 배선 (생산 측).
//
// 에이전트 호스트가 같은 능력 두 개를 서버 시작과 같은 `createHostHarnessPort` 로 답하는지는
// `src/agent/app/opencode-connection-deployment.test.ts` 가 자기 소스에서 본다.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CONNECT_ALL,
  HOST_ARG,
  callBodies,
  runCallbackBody,
  withoutComments
} from '../../../node/infra/wiring-scan.testfixture'

const bootstrapSource = (): string => readFileSync(join(__dirname, 'bootstrap.ts'), 'utf8')

describe('데이터 호스트 조립 — 로그인 프리 연결 배선 (0291 AC16)', () => {
  it('인증 재개의 run 콜백이 리스너 설치 뒤 connectAll 을 부른다', () => {
    const body = runCallbackBody(bootstrapSource())
    expect(body).not.toBeNull()
    expect(body).toMatch(CONNECT_ALL)
    expect(body).toMatch(/\bauthResume\.run\s*\(\s*\)/)
  })

  it('createAuthRuntime 호출은 에이전트 링크로 호스트 능력을 묻는 포트를 넘긴다', () => {
    const calls = callBodies(bootstrapSource(), 'createAuthRuntime')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatch(/\bloginFreeHost\s*:/)
    expect(withoutComments(bootstrapSource())).toMatch(HOST_ARG)
  })
})

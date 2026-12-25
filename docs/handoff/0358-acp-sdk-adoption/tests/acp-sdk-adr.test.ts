// 0358 AT-02 · R-02 — ACP SDK 채택 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-026 이 결정(ACP 타입·메서드 상수·오류는 SDK 에서 · SDK 는 프록시 한 곳으로 · 진입점은 v2 experimental · 연결 API 는
// H5)과 stable 전환 절차(바꿀 파일과 줄)를 갖고, ADR-015 가 결정 3(SDK 의존성 없음)의 대체를 가리키며, 목록·라우팅·정규화
// 계층 문서가 ADR-026 을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/026-acp-sdk-adoption.md'
const ADR_LINK = '026-acp-sdk-adoption.md'

describe('0358 AT-02 ACP SDK 채택 문서', () => {
  it('ADR-026 이 결정·포기·invariant 와 경로·이름, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-026 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/shared/acp/sdk.ts',
      'app/src/agent/adapters/common/acp-sdk.ts',
      'app/src/shared/acp/v2.ts',
      'app/src/agent/adapters/common/acp-port.ts',
      'app/scripts/policy/acp-sdk-proxy.test.ts',
      'app/package.json'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`@agentclientprotocol/sdk/experimental/v2`',
      '`RequestError`',
      '`methods`',
      '`AcpPortError`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](../handoff/0358-acp-sdk-adoption/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('stable 전환 절차가 바꿀 파일과 줄을 적는다', () => {
    const adr = read(ADR)
    const section = adr.split(/^## stable 전환$/m)[1]?.split(/^## /m)[0] ?? ''
    expect(section).not.toBe('')
    for (const where of [
      /`app\/src\/shared\/acp\/sdk\.ts:\d+`/,
      /`app\/src\/agent\/adapters\/common\/acp-sdk\.ts:\d+`/,
      /`app\/scripts\/policy\/acp-sdk-proxy\.test\.ts:\d+`/,
      /`app\/package\.json:\d+`/
    ])
      expect(section).toMatch(where)
  })

  it('ADR-015 가 결정 3 의 대체를 ADR-026 으로 가리킨다', () => {
    expect(read('docs/decisions/015-acp-v2-session-protocol.md')).toContain(`](${ADR_LINK})`)
  })

  it('ADR 목록 · docs 라우팅 · 정규화 계층 문서가 ADR-026 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[026\]\(026-acp-sdk-adoption\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain(ADR_LINK)
    expect(runtime).toContain('shared/acp/sdk.ts')
  })
})

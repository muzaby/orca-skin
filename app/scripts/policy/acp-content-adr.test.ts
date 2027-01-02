// 0351 AT-03 · R-02 — 내용 갱신 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-019 가 결정(대응 하나 · 하위 세션 · 확장 종류 · 처리기 상태의 세션 범위)과 근거 자리를 갖고, 목록·라우팅·
// 정규화 계층 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/019-acp-content-updates.md'
const ADR_LINK = '019-acp-content-updates.md'

describe('0351 AT-03 내용 갱신 문서', () => {
  it('ADR-019 가 대응·확장·처리기 경로와 ADR-015·ADR-017·ADR-018·설계 문서·이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-019 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/adapters/common/acp-content.ts',
      'app/src/agent/adapters/common/acp-extensions.ts',
      'app/src/agent/features/sessions/acp-session-state.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '_com.orcinus-orca/schedules',
      '_com.orcinus-orca/output_captured',
      'subagent:'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](018-acp-session-processor.md)',
      '](../handoff/0351-acp-content-updates/design.md)',
      '](../handoff/0351-acp-content-updates/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-019 를 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[019\]\(019-acp-content-updates\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층 문서가 내용 대응과 ADR-019 를 가리킨다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain('acp-content.ts')
    expect(runtime).toContain(ADR_LINK)
  })
})

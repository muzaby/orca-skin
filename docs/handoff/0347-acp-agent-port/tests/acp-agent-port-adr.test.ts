// 0347 AT-03 · R-04 — 에이전트 포트 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-017 이 결정(포트 메서드 묶음 · 하네스 신호 대응 · 확장 이름 · 경계 · 그림자)과 근거 자리를 갖고,
// 목록·라우팅·용어집·정규화 계층 문서가 포트를 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/017-acp-agent-port.md'
const ADR_LINK = '017-acp-agent-port.md'

describe('0347 AT-03 에이전트 포트 문서', () => {
  it('ADR-017 이 포트·수명 기계·하네스 대응·그림자 기록기 경로와 확장 이름, ADR-015·이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-017 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/adapters/common/acp-port.ts',
      'app/src/agent/adapters/common/acp-lifecycle.ts',
      'app/src/agent/adapters/claude/acp-signals.ts',
      'app/src/agent/adapters/opencode/v1/acp-signals.ts',
      'app/src/agent/features/sessions/acp-shadow.ts'
    ])
      expect(adr).toContain(path)
    expect(adr).toContain('com.orcinus-orca/origin')
    expect(adr).toContain('](015-acp-v2-session-protocol.md)')
    expect(adr).toContain('](../handoff/0347-acp-agent-port/plan.md)')
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-017 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[017\]\(017-acp-agent-port\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('용어집의 에이전트 포트 행과 정규화 계층 문서가 포트 계약과 ADR-017 을 가리킨다', () => {
    const row = read('docs/GLOSSARY.md')
      .split('\n')
      .find((line) => line.startsWith('| **에이전트 포트'))
    expect(row).toBeDefined()
    expect(row).toContain('acp-port.ts')
    expect(row).toContain(ADR_LINK)
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain('acp-port.ts')
    expect(runtime).toContain('acp-lifecycle.ts')
    expect(runtime).toContain(ADR_LINK)
  })
})

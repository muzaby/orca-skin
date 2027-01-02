// 0357 AT-02 · R-02 — 작업 제어 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-025 가 결정(작업 중지 = ACP `terminal/cancel` · `tool_call/cancel` · 하위 세션 `session/cancel` · cancel 능력을 알린 대상만 ·
// ACP v2 에 없는 기능은 Orcinus orca 확장 규칙으로 — 백그라운드로 보내기 = 확장 요청)과 근거 자리를 갖고, 목록·라우팅·정규화
// 계층 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/025-acp-background-control.md'
const ADR_LINK = '025-acp-background-control.md'

describe('0357 AT-02 작업 제어 문서', () => {
  it('ADR-025 가 처리기·처리기 상태·확장 경로, 이름, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-025 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/features/sessions/acp-session-state.ts',
      'app/src/agent/adapters/common/acp-extensions.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`terminal/cancel`',
      '`tool_call/cancel`',
      '`session/cancel`',
      '`capabilities.cancel`',
      '`_com.orcinus-orca/tool_call/background`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](024-acp-background-updates.md)',
      '](../handoff/0351-acp-content-updates/design.md)',
      '](../handoff/0357-acp-background-control/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-025 를 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[025\]\(025-acp-background-control\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층 문서가 작업 중지 요청과 확장 요청을 서술한다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain(ADR_LINK)
    expect(runtime).toContain('terminal/cancel')
    expect(runtime).toContain('_com.orcinus-orca/tool_call/background')
  })
})

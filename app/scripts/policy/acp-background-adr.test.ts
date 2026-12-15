// 0356 AT-02 · R-02 — 백그라운드 갱신 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-024 가 결정(셸 작업 = 터미널 · 에이전트 = 하위 세션 · 그 밖 = 합성 도구 호출 · 채널 세션의 전체 목록을 처음 알린 뒤 모든
// `state_update` 에 싣는다 · 알린 뒤 목록에 · 끝을 알린 뒤 뺀다 · 출력은 싣지 않는다)과 근거 자리를 갖고, 목록·라우팅·정규화
// 계층 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/024-acp-background-updates.md'
const ADR_LINK = '024-acp-background-updates.md'

describe('0356 AT-02 백그라운드 갱신 문서', () => {
  it('ADR-024 가 대응 모듈·수명 기계 경로, 이름, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-024 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/adapters/common/acp-content.ts',
      'app/src/agent/adapters/common/acp-lifecycle.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`terminal_update`',
      '`state_update`',
      '`background`',
      '`exitStatus`',
      '`local_bash`',
      '`local_agent`',
      '`ambient`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](019-acp-content-updates.md)',
      '](../handoff/0351-acp-content-updates/design.md)',
      '](../handoff/0356-acp-background-updates/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-024 를 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[024\]\(024-acp-background-updates\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층 문서가 백그라운드 목록과 터미널 갱신을 서술한다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain(ADR_LINK)
    expect(runtime).toContain('state_update.background')
    expect(runtime).toContain('terminal_update')
  })
})

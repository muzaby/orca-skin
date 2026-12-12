// 0350 AT-02 · R-02 — 세션 처리기 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-018 이 결정(응답 중 판단과 구간의 끝은 포트 상태 · 응답 중 첫 입력 보류 · 구간 키는 처리기 안)과
// 근거 자리를 갖고, 목록·라우팅·정규화 계층 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/018-acp-session-processor.md'
const ADR_LINK = '018-acp-session-processor.md'

describe('0350 AT-02 세션 처리기 문서', () => {
  it('ADR-018 이 상태 추적기·런타임·턴-후 판정 경로와 ADR-015·ADR-017·ADR-007·이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-018 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/features/sessions/acp-session-state.ts',
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/features/chat/post-turn.ts'
    ])
      expect(adr).toContain(path)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](007-queued-input-next-turn.md)',
      '](../handoff/0350-acp-session-processor/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-018 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[018\]\(018-acp-session-processor\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층 문서가 포트 상태 추적기와 ADR-018 을 가리키고, 적체 때 채널을 격리·재스폰한다는 옛 서술이 없다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain('acp-session-state.ts')
    expect(runtime).toContain(ADR_LINK)
    expect(runtime).not.toContain('채널을 격리·재스폰')
  })
})

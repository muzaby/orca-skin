// 0361 AT-01 · R-01 — 셸 수명 이벤트 이름의 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-029 가 결정(셸 수명 이벤트 다섯 이름 · lease 의미 그대로 · 옛 이름 호환 없음)과 포기한 것 · invariant 를 갖고, 실행 모델의
// 수명 이벤트 행이 다섯 이름을 말하며, ADR-015 · 목록 · 라우팅이 ADR-029 를 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/029-shell-lifecycle-names.md'
const ADR_LINK = '029-shell-lifecycle-names.md'
const NAMES = [
  '`session.busy`',
  '`session.idle`',
  '`approval.pending`',
  '`session.deleted`',
  '`harness.exited`'
]
const RETIRED = ['`turn.started`', '`session.ended`']

describe('0361 AT-01 셸 수명 이벤트 문서', () => {
  it('ADR-029 가 결정·포기·invariant 와 경로·이름, 앞 결정과 이 plan · 시리즈 설계를 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-029 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/shared/host-protocol.ts',
      'app/src/agent/app/agent-host/lifecycle-emitter.ts',
      'app/src/main/app/shell/lifecycle-state.ts'
    ])
      expect(adr).toContain(path)
    for (const name of NAMES) expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](../handoff/0361-shell-lifecycle-names/plan.md)',
      '](../handoff/0359-session-events-storage/design.md)'
    ])
      expect(adr).toContain(link)
  })

  it('실행 모델의 수명 이벤트 행은 다섯 이름을 말하고 옛 이름을 쓰지 않는다', () => {
    const row = read('docs/arch/execution-model.md')
      .split('\n')
      .find((line) => line.startsWith('| 수명 이벤트 |'))
    expect(row).toBeDefined()
    for (const name of NAMES) expect(row).toContain(name)
    for (const name of RETIRED) expect(row).not.toContain(name)
  })

  it('ADR-015 · ADR 목록 · docs 라우팅이 ADR-029 를 가리킨다', () => {
    expect(read('docs/decisions/015-acp-v2-session-protocol.md')).toContain(`](${ADR_LINK})`)
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[029\]\(029-shell-lifecycle-names\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })
})

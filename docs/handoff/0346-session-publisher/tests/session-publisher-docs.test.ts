// 0346 AT-02 · R-02 — 세션 발행기 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-016 이 결정(발행기 단계 · 세션 순서 · 버스 삭제)과 근거 자리를 갖고, 목록·라우팅·용어·규칙·현재 상태 문서가
// 발행기를 가리키며, 지운 버스(TypedBus · turn.event 맵)를 서술하는 문장이 남지 않았는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/016-session-publisher.md'
const ADR_LINK = '016-session-publisher.md'
const PUBLISHER = 'features/sessions/session-publisher.ts'
const CURRENT_STATE = [
  'AGENTS.md',
  'app/AGENTS.md',
  'app/src/AGENTS.md',
  'app/src/agent/AGENTS.md',
  'docs/GLOSSARY.md',
  'docs/arch/execution-model.md',
  'docs/arch/backend/overview.md',
  'docs/arch/backend/runtime-ipc.md'
]
const BUS_WORDS = ['TypedBus', 'bus.emit', 'infra/bus', 'OoBusEvents', 'MainBus', 'bus-events.ts']

describe('0346 AT-02 세션 발행기 문서', () => {
  it('ADR-016 이 발행기·계약·출구 시험 경로와 ADR-015·이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-016 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/features/sessions/session-publisher.ts',
      'app/src/agent/contracts/session-publisher.ts',
      'app/scripts/policy/session-publisher-exits.test.ts'
    ])
      expect(adr).toContain(path)
    expect(adr).toContain('](015-acp-v2-session-protocol.md)')
    expect(adr).toContain('](../handoff/0346-session-publisher/plan.md)')
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-016 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[016\]\(016-session-publisher\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('현재 상태 문서와 작업 규칙은 지운 버스를 서술하지 않는다', () => {
    const left = CURRENT_STATE.flatMap((rel) =>
      BUS_WORDS.filter((word) => read(rel).includes(word)).map((word) => `${rel}: ${word}`)
    )
    expect(left).toEqual([])
  })

  it('에이전트 호스트 가이드·런타임 문서·용어집이 발행기를 가리킨다', () => {
    const guide = read('app/src/agent/AGENTS.md')
    expect(guide).toContain(PUBLISHER)
    expect(guide).toContain(ADR_LINK)
    expect(read('docs/arch/backend/runtime-ipc.md')).toContain(PUBLISHER)
    const row = read('docs/GLOSSARY.md')
      .split('\n')
      .find((line) => line.startsWith('| **세션 발행기'))
    expect(row).toBeDefined()
    expect(row).toContain('session-publisher.ts')
  })
})

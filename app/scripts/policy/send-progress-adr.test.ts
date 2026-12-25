// 0367 AT-04 · R-04 — 보내기 진행 표시의 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-031 이 결정(진행 표시는 보낸 순간 켜지고 무엇이 끄는지는 보낸 입력의 단계가 정한다)과 포기한 것 · invariant 를 갖고,
// ADR-028 은 대체된 부분을 ADR-031 로 넘기며, 목록 · 라우팅 · 화면 상태 문서가 ADR-031 을 가리키는지 본다. 컴포넌트 문서는
// 화면에서 지운 글(제한 사유 · 저장 실패 재시도 · 연결 실패 사유)을 더 약속하지 않는다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/031-send-progress.md'
const ADR_LINK = '031-send-progress.md'
const CHAT = 'app/src/renderer/src/features/chat'

describe('0367 AT-04 보내기 진행 표시 문서', () => {
  it('ADR-031 이 결정·포기·invariant 와 경로, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-031 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [`${CHAT}/lib/sessionEventState.ts`, `${CHAT}/reducer/chatReducer.ts`])
      expect(adr).toContain(path)
    for (const name of ['`running`', '`idle`', '`prompt.accepted`']) expect(adr).toContain(name)
    for (const link of [
      '](028-session-events-screen.md)',
      '](../handoff/0367-screen-regression-restore/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR-031 의 결정과 화면 상태 문서가 세션 id 전의 멈춤이 어디서 이어지는지 말한다(ΔV1)', () => {
    const adr = read(ADR)
    const decision = adr.slice(adr.search(/^## 결정$/m), adr.search(/^## 포기한 것$/m))
    expect(decision).toContain('`session.info`')
    const progress = read('docs/arch/frontend/state.md')
      .split('\n')
      .filter((line) => line.startsWith('- **진행 표시(`inflight`)**'))
    expect(progress).toHaveLength(1)
    expect(progress[0]).toContain('`session.info`')
  })

  it('ADR-028 의 상태 줄이 대체된 부분을 ADR-031 로 넘긴다', () => {
    expect(read('docs/decisions/028-session-events-screen.md')).toMatch(
      /^- 상태: .*superseded by \[ADR-031\]\(031-send-progress\.md\)/m
    )
  })

  it('ADR 목록 · docs 라우팅 · 화면 상태 문서가 ADR-031 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[031\]\(031-send-progress\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
    expect(read('docs/arch/frontend/state.md')).toContain(ADR_LINK)
  })

  it('컴포넌트 문서는 우측 상세가 다시 말하던 상태 글을 약속하지 않는다', () => {
    const rows = read('docs/arch/frontend/design-components.md').split('\n')
    const row = (component: string): string => {
      const found = rows.filter((line) => line.includes(`— \`${component}\` |`))
      expect(found, component).toHaveLength(1)
      return found[0]!
    }
    expect(row('ExtensionChoice')).not.toContain('재시도')
    expect(row('ProviderDetail')).not.toContain('사유')
    expect(row('RetryStatus')).toContain('common/transcript/RetryStatus.tsx')
  })
})

// 0362 AT-01 · R-01 — ACP SDK 완전 교체의 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-030 이 결정(옛 이름 퇴역 · 어댑터는 SDK agent() 앱 · 처리기는 client() 앱 · `_meta` 두 자리 · 백그라운드 세션 이벤트)과
// 포기한 것 · invariant 를 갖고, ADR-015 · ADR-026 · ADR-027 · 목록 · 라우팅 · 정규화 계층 문서 · `app/src/AGENTS.md` 가 ADR-030 을
// 가리키며, IPC 계약의 백그라운드 채널 행이 세션 이벤트를 말하는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/030-acp-sdk-complete.md'
const ADR_LINK = '030-acp-sdk-complete.md'

describe('0362 AT-01 ACP SDK 완전 교체 문서', () => {
  it('ADR-030 이 결정·포기·invariant 와 경로·이름, 앞 결정과 이 plan · 시리즈 설계를 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-030 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/adapters/common/acp-sdk.ts',
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/adapters/common/acp-oo-meta.ts',
      'app/src/shared/session-events.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`agent()`',
      '`client()`',
      '`connect`',
      '`com.orcinus-orca/error`',
      '`com.orcinus-orca/session`',
      '`NormalizedEvent`',
      '`oo:chat:backgroundEvent`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](026-acp-sdk-adoption.md)',
      '](027-session-events-storage.md)',
      '](../handoff/0362-acp-sdk-complete/plan.md)',
      '](../handoff/0359-session-events-storage/design.md)'
    ])
      expect(adr).toContain(link)
  })

  it('앞 ADR · 목록 · 라우팅 · 정규화 계층 문서 · 코드 가이드가 ADR-030 을 가리킨다', () => {
    for (const doc of [
      'docs/decisions/015-acp-v2-session-protocol.md',
      'docs/decisions/026-acp-sdk-adoption.md',
      'docs/decisions/027-session-events-storage.md',
      'docs/arch/backend/provider-runtime.md',
      'app/src/AGENTS.md'
    ])
      expect(read(doc), doc).toContain(ADR_LINK)
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[030\]\(030-acp-sdk-complete\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('IPC 계약의 백그라운드 채널 행은 세션 이벤트를 싣는다고 말한다', () => {
    const row = read('docs/IPC_CONTRACT.md')
      .split('\n')
      .find((line) => line.startsWith('| `oo:chat:backgroundEvent`'))
    expect(row).toBeDefined()
    expect(row).toContain('SessionEvent')
    expect(row).not.toContain('`BackgroundEvent`')
  })
})

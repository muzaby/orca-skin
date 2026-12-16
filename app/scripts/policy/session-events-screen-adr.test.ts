// 0360 AT-02 · R-02 — 창 세션 이벤트의 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-028 이 결정(창 채팅 통지 = 세션 이벤트 · 화면은 ACP 값을 직접 읽음 · 진행 = running · 끝 = idle · 보낸 메시지는 삽입까지
// 보류 · Work 구간 id 는 ACP 확장)과 포기한 것 · invariant 를 갖고, IPC 계약 문서의 `oo:chat:event` 행이 세션 이벤트를 말하며,
// ADR-015 · 목록 · 라우팅 · 화면 상태 문서가 ADR-028 을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/028-session-events-screen.md'
const ADR_LINK = '028-session-events-screen.md'

describe('0360 AT-02 창 세션 이벤트 문서', () => {
  it('ADR-028 이 결정·포기·invariant 와 경로·이름, 앞 결정과 이 plan · 시리즈 설계를 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-028 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/shared/session-events.ts',
      'app/src/agent/adapters/common/acp-lifecycle.ts',
      'app/src/agent/app/agent-host/persistence-sender.ts',
      'app/src/renderer/src/features/chat/store/chatStore.ts',
      'app/src/renderer/src/features/chat/reducer/chatReducer.ts',
      'app/scripts/e2e/session-events-screen.test.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`com.orcinus-orca/segment`',
      '`prompt.accepted`',
      '`SessionEventOoValues`',
      '`oo:chat:event`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](019-acp-content-updates.md)',
      '](027-session-events-storage.md)',
      '](../handoff/0360-session-events-screen/plan.md)',
      '](../handoff/0359-session-events-storage/design.md)'
    ])
      expect(adr).toContain(link)
  })

  it('IPC 계약의 oo:chat:event 행은 세션 이벤트를 싣는다고 말한다', () => {
    const row = read('docs/IPC_CONTRACT.md')
      .split('\n')
      .find((line) => line.startsWith('| `oo:chat:event`'))
    expect(row).toBeDefined()
    expect(row).toContain('SessionEvent')
    expect(row).not.toContain('`NormalizedEvent`')
  })

  it('ADR-015 · ADR-027 이 ADR-028 을 가리킨다', () => {
    expect(read('docs/decisions/015-acp-v2-session-protocol.md')).toContain(`](${ADR_LINK})`)
    expect(read('docs/decisions/027-session-events-storage.md')).toContain(`](${ADR_LINK})`)
  })

  it('ADR 목록 · docs 라우팅 · 화면 상태 문서가 ADR-028 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[028\]\(028-session-events-screen\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
    expect(read('docs/arch/frontend/state.md')).toContain(ADR_LINK)
  })
})

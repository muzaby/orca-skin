// 0359 AT-02 · R-02 — 세션 이벤트 저장 스트림의 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-027 이 결정(턴 저장 스트림의 페이로드는 세션 이벤트 · ACP 값은 처리기가 받은 그대로 · Orcinus orca 필드 표 · 기록기는
// 세션 이벤트를 직접 읽음 · DB 형식 그대로)과 짝 장치(1~3단계, 4단계에서 지움)를 갖고, ADR-015 가 결정 4 의 저장 쪽 실현을
// 가리키며, 목록·라우팅·런타임 IPC 문서가 ADR-027 을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/027-session-events-storage.md'
const ADR_LINK = '027-session-events-storage.md'

describe('0359 AT-02 세션 이벤트 저장 스트림 문서', () => {
  it('ADR-027 이 결정·포기·invariant 와 경로·이름, 앞 결정과 이 plan · 시리즈 설계를 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-027 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m, /^## 짝 장치$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/shared/session-events.ts',
      'app/src/node/shared/peer-protocol.ts',
      'app/src/agent/adapters/common/acp-content.ts',
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/app/agent-host/persistence-sender.ts',
      'app/src/data/app/data-host/persistence-receiver.ts',
      'app/src/data/features/history/writer.ts',
      'app/scripts/e2e/session-events-storage.test.ts'
    ])
      expect(adr).toContain(path)
    for (const name of ['`SessionEvent`', '`SessionEventOoValues`', '`takeAcp`', '`turn.event`'])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](016-session-publisher.md)',
      '](026-acp-sdk-adoption.md)',
      '](../handoff/0359-session-events-storage/plan.md)',
      '](../handoff/0359-session-events-storage/design.md)'
    ])
      expect(adr).toContain(link)
  })

  it('짝 장치 절이 지우는 단계(4단계)를 적는다', () => {
    const section =
      read(ADR)
        .split(/^## 짝 장치$/m)[1]
        ?.split(/^## /m)[0] ?? ''
    expect(section).not.toBe('')
    expect(section).toContain('4단계')
  })

  it('ADR-015 가 결정 4 의 저장 쪽 실현을 ADR-027 로 가리킨다', () => {
    expect(read('docs/decisions/015-acp-v2-session-protocol.md')).toContain(`](${ADR_LINK})`)
  })

  it('ADR 목록 · docs 라우팅 · 런타임 IPC 문서가 ADR-027 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[027\]\(027-session-events-storage\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
    const ipc = read('docs/arch/backend/runtime-ipc.md')
    expect(ipc).toContain(ADR_LINK)
    expect(ipc).toContain('shared/session-events.ts')
  })
})

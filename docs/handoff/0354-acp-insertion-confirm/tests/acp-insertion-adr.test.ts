// 0354 AT-03 · R-03 — 삽입 확정 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-022 가 결정(확정 = 하네스 삽입 · ACP 표준 대조(prompt 응답 messageId) · 삽입 자리 표지 · 첫 모델 출력 확정 퇴역 · 지금 길
// 어댑터는 그대로)과 근거 자리를 갖고, 목록·라우팅·정규화 계층·런타임·IPC 계약 문서가 그것을 가리키는지 본다. 문장은
// 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/022-acp-insertion-confirm.md'
const ADR_LINK = '022-acp-insertion-confirm.md'

describe('0354 AT-03 삽입 확정 문서', () => {
  it('ADR-022 가 처리기·상태 추적기·턴 조정자 경로, 이름, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-022 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/features/sessions/acp-session-state.ts',
      'app/src/agent/features/chat/turn-coordinator.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`user_message`',
      '`messageId`',
      '`input.echo`',
      '`confirmsByInsertion`',
      '`session.updated`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](018-acp-session-processor.md)',
      '](021-acp-prompt-submission.md)',
      '](../handoff/0351-acp-content-updates/design.md)',
      '](../handoff/0354-acp-insertion-confirm/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-022 를 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[022\]\(022-acp-insertion-confirm\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층·런타임·IPC 계약 문서가 삽입 확정을 서술하고, 턴 시작 배치를 첫 모델 출력으로 확정한다는 서술이 없다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain(ADR_LINK)
    expect(runtime).toContain('confirmsByInsertion')
    const ipc = read('docs/arch/backend/runtime-ipc.md')
    expect(ipc).toContain(ADR_LINK)
    expect(ipc).not.toContain('턴 시작 배치의 소비 증거는 프레임의 첫 모델 출력이다')
    // 0365 S-12: 창에 가는 확정은 `prompt.accepted` 다(옛 `input.echo` 행은 옛 이벤트 표와 함께 없어졌다).
    const acceptedRow = read('docs/IPC_CONTRACT.md')
      .split('\n')
      .find((line) => line.startsWith('| `prompt.accepted`'))
    expect(acceptedRow).toBeDefined()
    expect(acceptedRow).toContain('user_message')
  })
})

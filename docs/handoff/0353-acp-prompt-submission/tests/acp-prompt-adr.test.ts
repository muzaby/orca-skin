// 0353 AT-03 · R-04 — 포트 prompt 제출 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-021 이 결정(모든 Orcinus orca 입력을 session/prompt 로 · 열기만 한 채널 · 첨부 블록과 요구 앵커 _meta · 보내는
// 순간 전달됨 · 넘기기 전 거부의 다음 길 · 함께 온 prompt 묶음)과 근거 자리를 갖고, 목록·라우팅·정규화 계층·런타임
// 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/021-acp-prompt-submission.md'
const ADR_LINK = '021-acp-prompt-submission.md'

describe('0353 AT-03 포트 prompt 제출 문서', () => {
  it('ADR-021 이 prompt 모듈·포트·처리기·두 어댑터 경로, 표지와 이름, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-021 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/adapters/common/acp-prompt.ts',
      'app/src/agent/adapters/common/acp-port.ts',
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/adapters/claude/adapter.ts',
      'app/src/agent/adapters/opencode/v1/channel.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`openOnly`',
      '`acpPrompt`',
      '`com.orcinus-orca/unsent`',
      '`restart`',
      '`retry`',
      '`failed`',
      '`com.orcinus-orca/attachment`',
      '`com.orcinus-orca/requirements`',
      '`noReply`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](018-acp-session-processor.md)',
      '](020-acp-config-options.md)',
      '](../handoff/0351-acp-content-updates/design.md)',
      '](../handoff/0353-acp-prompt-submission/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-021 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[021\]\(021-acp-prompt-submission\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층·런타임 문서가 prompt 모듈과 ADR-021 을 가리키고, 처리기가 후속 턴을 pushTurn 으로 잇는다는 서술이 없다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain('acp-prompt.ts')
    expect(runtime).toContain(ADR_LINK)
    const ipc = read('docs/arch/backend/runtime-ipc.md')
    expect(ipc).toContain(ADR_LINK)
    expect(ipc).not.toMatch(/후속 턴은 `pushTurn`으로 잇는다/)
    expect(ipc).not.toMatch(/최초 프롬프트 또는 `pushTurn`/)
  })
})

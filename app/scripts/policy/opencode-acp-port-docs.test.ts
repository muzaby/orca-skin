// 0348 AT-02 · R-04 — OpenCode 에이전트 포트의 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 결정(대응 규칙 · 확장 이름 · 경계)은 0347 의 ADR-017 이 갖는다. 이 시험은 정규화 계층 문서가 OpenCode
// 대응 자리를 현재 상태로 가리키는지만 본다. 문장은 구현자가 쓴다.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

it('0348 AT-02 정규화 계층 문서가 두 하네스의 신호 대응 자리와 ADR-017 을 가리킨다', () => {
  const runtime = read('docs/arch/backend/provider-runtime.md')
  for (const path of [
    'claude/acp-signals.ts',
    'opencode/v1/acp-signals.ts',
    'acp-lifecycle.ts',
    '017-acp-agent-port.md'
  ])
    expect(runtime).toContain(path)
  expect(read('docs/decisions/017-acp-agent-port.md')).toContain(
    'app/src/agent/adapters/opencode/v1/acp-signals.ts'
  )
})

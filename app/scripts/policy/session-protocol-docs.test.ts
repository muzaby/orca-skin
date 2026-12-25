// 0345 AT-01 · R-01 — 프로토콜 계층 결정과 규칙·현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-015 가 결정(에이전트 포트만 ACP v2 · 호스트 간은 Orcinus orca 규약 · NormalizedEvent 퇴역)과 그 근거 자리를
// 갖고, 목록·라우팅·용어·규칙 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다 — 여기서는 경로·링크·이름 앵커만
// 잠근다. 0365 S-12: 옛 이벤트가 없어져 네이밍 문장 · 정규화 계층 2절 · IPC 계약 3절 · 용어집은 후속 계약만 말한다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/015-acp-v2-session-protocol.md'
const ADR_LINK = '015-acp-v2-session-protocol.md'

// 제목 줄부터 `#` 수가 같거나 적은 다음 제목 앞까지.
function section(text: string, heading: RegExp): string {
  const lines = text.split('\n')
  const start = lines.findIndex((line) => heading.test(line))
  if (start < 0) throw new Error(`제목이 없다: ${heading}`)
  const level = /^(#+)\s/.exec(lines[start]!)![1]!.length
  let end = lines.length
  for (let index = start + 1; index < lines.length; index += 1) {
    const match = /^(#+)\s/.exec(lines[index]!)
    if (match && match[1]!.length <= level) {
      end = index
      break
    }
  }
  return lines.slice(start, end).join('\n')
}

// 표에서 첫 칸이 `| **<용어>**` 로 시작하는 행.
function row(text: string, term: string): string {
  const line = text.split('\n').find((candidate) => candidate.startsWith(`| **${term}**`))
  if (!line) throw new Error(`행이 없다: ${term}`)
  return line
}

describe('0345 AT-01 프로토콜 계층 결정과 문서', () => {
  it('ADR-015 가 계약 파일·근거 ADR·설계 기록과 ACP 원문 고정 정보를 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-015 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/shared/acp/v2.ts',
      'app/src/shared/session-events.ts',
      'app/src/shared/ipc.ts'
    ])
      expect(adr).toContain(path)
    expect(adr).toContain('](012-execution-contexts.md)')
    expect(adr).toContain('](../handoff/0345-acp-session-contracts/plan.md)')
    expect(adr).toContain('https://agentclientprotocol.com/protocol/v2/schema.md')
    expect(adr).toContain('2026-12-11')
  })

  it('ADR-015 가 ACP 확장 이름 규칙과, 후속이 없는 옛 종류마다 사유 자리를 갖는다', () => {
    const adr = read(ADR)
    expect(adr).toContain('`com.orcinus-orca/')
    expect(adr).toContain('`_com.orcinus-orca/')
    for (const retired of [
      'response.boundary',
      'input.echo',
      'message.submitted',
      'turn.ended',
      'provider.message'
    ])
      expect(adr).toContain(`\`${retired}\``)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-015 를 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[015\]\(015-acp-v2-session-protocol\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('ADR-012 머리에 결정 5 와 ADR-015 의 관계를 잇는 줄이 있고, 결정 5 본문은 그대로다', () => {
    const adr012 = read('docs/decisions/012-execution-contexts.md')
    const head = adr012.slice(0, adr012.indexOf('\n## '))
    expect(head).toMatch(new RegExp(`^> .*\\]\\(${ADR_LINK.replaceAll('.', '\\.')}\\)`, 'm'))
    expect(adr012).toContain('5. 턴 이벤트에 순번을 두지 않는다.')
  })

  it('Node 쪽 작업 규칙의 네이밍 문장이 옛 이벤트 이름 없이 후속 계약과 ADR-015 를 가리킨다', () => {
    const naming = read('app/src/AGENTS.md')
      .split('\n')
      .find((line) => line.startsWith('- **네이밍**'))
    expect(naming).toBeDefined()
    expect(naming).not.toContain('NormalizedEvent')
    expect(naming).toContain('`SessionAdapter` · `adapters/` 이름은 유지')
    expect(naming).toContain('shared/acp/v2.ts')
    expect(naming).toContain('shared/session-events.ts')
    expect(naming).toContain(ADR_LINK)
  })

  it('정규화 계층 문서의 2절과 채널 계약의 3절이 후속 계약을 서술하고 옛 이벤트를 말하지 않는다', () => {
    const runtime = section(read('docs/arch/backend/provider-runtime.md'), /^## 2\. /)
    const contract = section(read('docs/IPC_CONTRACT.md'), /^## 3\. /)
    for (const text of [runtime, contract]) {
      expect(text).toContain(ADR_LINK)
      expect(text).toContain('shared/acp/v2.ts')
      expect(text).toContain('shared/session-events.ts')
      expect(text).not.toMatch(/NormalizedEvent|RetiredEventSuccessors/)
    }
    expect(runtime).toContain('adapters/common/harness-event.ts')
  })

  it('용어집이 에이전트 포트·세션 이벤트를 정의하고 옛 이벤트 행이 없다', () => {
    const glossary = read('docs/GLOSSARY.md')
    expect(row(glossary, '에이전트 포트')).toContain('app/src/shared/acp/v2.ts')
    expect(row(glossary, '세션 이벤트')).toContain('app/src/shared/session-events.ts')
    expect(() => row(glossary, 'NormalizedEvent')).toThrow()
  })
})

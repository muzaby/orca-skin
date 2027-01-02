// 0344 AT-02 · R-02 — 세션 발행기의 결정 근거와 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-015 가 결정(창으로 가는 출구 하나 · 에이전트 호스트 안 순번 · 창 계약 불변)을 갖고, 현재 상태 문서가 그 출구를
// 서술하며, 옛 서술(중계가 `sendChatEvent` 를 직접 부른다)이 남지 않았는지 본다. 문장은 구현자가 쓴다 — 여기서는
// 경로·링크·용어 앵커만 잠근다.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8')

const ADR = 'docs/decisions/015-session-publisher.md'
const PUBLISHER = 'app/src/agent/features/sessions/session-publisher.ts'
const CONTRACT = 'app/src/agent/contracts/session-publisher.ts'
const EXITS = 'app/scripts/policy/session-publisher-exits.test.ts'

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

// `- **<머리>` 로 시작하는 목록 항목 하나(다음 `- ` 항목 앞까지).
function bullet(text: string, head: string): string {
  const lines = text.split('\n')
  const start = lines.findIndex((line) => line.startsWith(`- **${head}`))
  if (start < 0) throw new Error(`항목이 없다: ${head}`)
  let end = start + 1
  while (end < lines.length && lines[end]!.startsWith('  ')) end += 1
  return lines.slice(start, end).join('\n')
}

describe('0344 AT-02 세션 발행기 문서', () => {
  it('ADR-015 가 발행기·계약·출구 가드 경로와 ADR-012·0344 설계를 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-015 — /m)
    for (const path of [PUBLISHER, CONTRACT, EXITS]) expect(adr).toContain(path)
    expect(adr).toContain('](012-execution-contexts.md)')
    expect(adr).toContain('](../handoff/0344-session-publisher/plan.md)')
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-015 를 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[015\]\(015-session-publisher\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain('](decisions/015-session-publisher.md)')
  })

  it('ADR-012 머리에 결정 5 의 범위를 ADR-015 로 잇는 줄이 있고, 결정 5 본문은 그대로다', () => {
    const adr012 = read('docs/decisions/012-execution-contexts.md')
    const head = adr012.slice(0, adr012.indexOf('\n## '))
    expect(head).toMatch(/^> .*\]\(015-session-publisher\.md\)/m)
    expect(adr012).toContain('5. 턴 이벤트에 순번을 두지 않는다.')
  })

  it('에이전트 호스트 가이드의 파이프라인 절이 발행기를 출구로 적는다', () => {
    const guide = section(read('app/src/agent/AGENTS.md'), /^## 단일 턴 이벤트 파이프라인/)
    expect(guide).toContain('features/sessions/session-publisher.ts')
    expect(guide).toContain('015-session-publisher.md')
  })

  it('runtime-ipc 는 §2.4 에 발행기를 두고 §2.1 개념 코드에서 직접 전송 중계 서술을 지운다', () => {
    const doc = read('docs/arch/backend/runtime-ipc.md')
    expect(section(doc, /^### 2\.1 /)).not.toContain('sendChatEvent')
    const pipeline = section(doc, /^### 2\.4 /)
    expect(pipeline).toContain('features/sessions/session-publisher.ts')
    expect(pipeline).toContain('015-session-publisher.md')
  })

  it('overview 의 에이전트 호스트 부팅 단계와 실행 모델의 순번 항목이 발행기를 반영한다', () => {
    const overview = read('docs/arch/backend/overview.md')
    const boot = overview.slice(overview.indexOf('에이전트 호스트 (app/agent-host/bootstrap.ts'))
    expect(boot.slice(0, boot.indexOf('```'))).toContain('세션 발행기')

    const model = bullet(read('docs/arch/execution-model.md'), '진행 중 턴의 델타는 빠지지 않는다.')
    expect(model).toContain('순번')
    expect(model).toContain('015-session-publisher.md')
  })

  it('GLOSSARY 아키텍처 용어에 세션 발행기가 정본 경로와 함께 있다', () => {
    const terms = section(read('docs/GLOSSARY.md'), /^## 2\. 아키텍처 용어/)
    expect(terms).toMatch(
      /^\| \*\*세션 발행기 \(SessionPublisher\)\*\* \| .*agent\/features\/sessions\/session-publisher\.ts.* \|$/m
    )
  })
})

// 0355 AT-02 · R-02 — 사용자 응답 요청 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-023 이 결정(도구 승인·계획 검토 = `session/request_permission` · 질문 = `elicitation/create` form · 처리기 client 가
// 지금 승인 위임으로 잇는다 · ACP 필드가 없는 값은 `_meta` · requires_action 은 채널 세션의 요청 동안)과 근거 자리를 갖고,
// 목록·라우팅·정규화 계층 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/023-acp-user-requests.md'
const ADR_LINK = '023-acp-user-requests.md'

describe('0355 AT-02 사용자 응답 요청 문서', () => {
  it('ADR-023 이 대응 모듈·처리기·수명 기계 경로, 이름, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-023 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/adapters/common/acp-requests.ts',
      'app/src/agent/adapters/common/acp-lifecycle.ts',
      'app/src/agent/features/sessions/session-runtime.ts'
    ])
      expect(adr).toContain(path)
    for (const name of [
      '`session/request_permission`',
      '`elicitation/create`',
      '`requestPermission`',
      '`createElicitation`',
      '`com.orcinus-orca/providerRequest`',
      '`com.orcinus-orca/resolution`',
      '`requires_action`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](018-acp-session-processor.md)',
      '](../handoff/0351-acp-content-updates/design.md)',
      '](../handoff/0355-acp-user-requests/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-023 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[023\]\(023-acp-user-requests\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층 문서가 client 요청 메서드를 서술하고, 어댑터가 승인 콜백을 바로 부른다는 서술이 없다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain(ADR_LINK)
    expect(runtime).toContain('requestPermission')
    expect(runtime).toContain('createElicitation')
    expect(runtime).not.toContain('단일 `requestApproval(action)` 콜백 소비')
  })
})

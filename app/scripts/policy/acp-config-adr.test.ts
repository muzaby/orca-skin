// 0352 AT-02 · R-02 — 설정 옵션 결정 기록과 현재 상태 문서(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ADR-020 이 결정(하네스별 설정 id · 공급자 모델 선택지 · 처리기가 포트로 바꿈 · 같은 공급자 모델 변경은 재시작 없음)과
// 근거 자리를 갖고, 목록·라우팅·정규화 계층 문서가 그것을 가리키는지 본다. 문장은 구현자가 쓴다.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const ADR = 'docs/decisions/020-acp-config-options.md'
const ADR_LINK = '020-acp-config-options.md'

describe('0352 AT-02 설정 옵션 문서', () => {
  it('ADR-020 이 설정 모듈·처리기·재시작 판정 경로, 설정 id, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-020 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const path of [
      'app/src/agent/adapters/common/acp-config.ts',
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/features/sessions/respawn-policy.ts'
    ])
      expect(adr).toContain(path)
    for (const id of ['`permission_mode`', '`effort`', '`agent`', '`variant`', '`model`'])
      expect(adr).toContain(id)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](019-acp-content-updates.md)',
      '](../handoff/0128-same-provider-model-respawn/plan.md)',
      '](../handoff/0351-acp-content-updates/design.md)',
      '](../handoff/0352-acp-config-options/plan.md)'
    ])
      expect(adr).toContain(link)
  })

  it('ADR 목록과 docs 라우팅 표가 ADR-020 을 가리킨다', () => {
    expect(read('docs/decisions/README.md')).toMatch(
      /^\| \[020\]\(020-acp-config-options\.md\) \| .+ \|$/m
    )
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
  })

  it('정규화 계층 문서가 설정 모듈과 ADR-020 을 가리키고, 같은 공급자 모델 변경으로 채널을 다시 띄운다는 서술이 없다', () => {
    const runtime = read('docs/arch/backend/provider-runtime.md')
    expect(runtime).toContain('acp-config.ts')
    expect(runtime).toContain(ADR_LINK)
    expect(runtime).not.toMatch(/같은 (provider|공급자)[^\n]*모델[^\n]*(respawn|다시 띄)/)
  })
})

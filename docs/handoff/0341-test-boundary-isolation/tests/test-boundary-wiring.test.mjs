// 0341 IT-02 — 규칙 (n) 이 프로세스 경계 가드(check-ui-thread)에 실제로 걸려 있는가
// (보호 시험 · 사본 app/scripts/test-boundary-wiring.test.mjs).
//
// 같은 가드 실행(`node scripts/check-ui-thread.mjs` = check())이 규칙 (n) 을 판정하고, 경로 표 문서
// (docs/arch/execution-model.md)가 (n) 을 적고, 등록 표(ALLOWED.n)가 실제 트리의 정책·통합 시험과
// 대조된다. 실제 트리에서 한 번만 돈다 — 등록 표를 바꿔 넣는 check({ allowed }) 자리를 쓴다.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { check, documentedRuleIds } from './check-ui-thread.mjs'
import { ALLOWED, DOC, RULES, RULE_IDS } from './ui-thread-rules.mjs'

const APP = fileURLToPath(new URL('..', import.meta.url))
const MISSING = 'scripts/e2e/__0341_missing_registration__.test.ts'

describe('규칙 (n) 배선', () => {
  it('규칙 표에 (n) 이 있고 제목이 있다', () => {
    assert.ok(RULE_IDS.includes('n'))
    assert.equal(typeof RULES.n.title, 'string')
    assert.ok(RULES.n.title.trim().length > 0)
  })

  it('경로 표 문서가 규칙 (n) 을 적는다', () => {
    const documented = documentedRuleIds(resolve(APP, '..', DOC))
    assert.ok(documented, '경로 표를 찾지 못했다')
    assert.ok(documented.has('n'))
  })

  it('check() 가 등록 표를 실제 트리와 대조한다 — 없는 파일 등록과 빠진 등록이 (n) 위반이다', () => {
    assert.ok(ALLOWED.n.policy.length > 0, '정책 시험 등록이 하나 이상이다')
    const [dropped, ...kept] = ALLOWED.n.policy
    const allowed = {
      ...ALLOWED,
      n: { policy: kept, e2e: [...ALLOWED.n.e2e, { file: MISSING, reason: '0341 IT-02 probe' }] }
    }
    const { violations, findings } = check({ allowed })
    assert.ok(Array.isArray(findings.n), 'findings 에 규칙 (n) 칸이 있다')
    const n = violations.filter((v) => v.rule === 'n')
    assert.ok(
      n.some((v) => v.file === MISSING),
      `없는 파일 등록: ${JSON.stringify(n)}`
    )
    assert.ok(
      n.some((v) => v.file === dropped.file),
      `빠진 등록(${dropped.file}): ${JSON.stringify(n)}`
    )
  })
})

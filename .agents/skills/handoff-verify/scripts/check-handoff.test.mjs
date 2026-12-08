// node --test .agents/skills/handoff-verify/scripts/check-handoff.test.mjs (저장소 루트에서)
// 훅·CI가 막는 규칙이 문장 대신 여기서 산다 — 허용값·역할·보호 시험·보드 판정을 고정한다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkBoard, checkProtected, checkTrailers, normalizeSince, parseTrailers, splitRow } from './check-handoff.mjs'

const msg = (trailers) => `feat(x): 요약\n\n본문\n\n${trailers}\n`
const check = (trailers, opts) => checkTrailers(msg(trailers), parseTrailers(trailers), opts)

test('handoff 커밋이 아니면 검사하지 않는다', () => {
  assert.deepEqual(checkTrailers('fix: typo\n', {}), [])
})

test('역할별 trailer 조합을 막는다', () => {
  assert.deepEqual(check('Agent: claude\nHandoff: none\nStatus: designed'), [])
  assert.deepEqual(check('Agent: codex\nHandoff: docs/handoff/0339-x/\nStatus: implemented\nCriteria-Met: 3/5\nVerified-By: pending'), [])
  assert.deepEqual(check('Agent: gemini\nHandoff: docs/handoff/0339-x/\nStatus: verified\nVerified-By: gemini:pass\nNext-Action: none'), [])
  assert.match(check('Agent: claude\nHandoff: none\nStatus: verified\nVerified-By: pending\nNext-Action: none').join(), /검증 커밋은 Verified-By/)
  assert.match(check('Agent: codex\nHandoff: none\nStatus: implemented\nVerified-By: pending\nNext-Action: claude').join(), /Next-Action을 넣지 않는다/)
  assert.match(check('Agent: claude\nHandoff: none\nStatus: designed\nCriteria-Met: 1/2').join(), /설계 커밋/)
  assert.match(check('Agent: bot\nHandoff: none\nStatus: done').join(), /Agent는.*Status는/)
  assert.match(check('Agent: claude\nHandoff: docs/handoff/x/\nStatus: designed').join(), /Handoff는/)
  assert.match(check('Agent: claude\nHandoff: docs/handoff/0339-x/\nStatus: designed', { handoffExists: () => false }).join(), /디렉토리가 없다/)
})

test('원문의 trailer 줄 수와 파싱된 줄 수가 다르면 막는다(빈 줄로 끊긴 블록)', () => {
  const raw = msg('Agent: claude\nHandoff: none\n\nStatus: designed')
  assert.match(checkTrailers(raw, parseTrailers('Status: designed')).join(), /파싱된다/)
})

test('보호 시험: 원본은 설계 커밋만, 사본은 원본과 같아야, gate.json은 설계·검증 커밋만', () => {
  const gates = [{ dir: 'docs/handoff/0339-x', gate: { protectedTests: [{ source: 'docs/handoff/0339-x/tests/a.test.ts', target: 'app/src/a.test.ts' }] } }]
  const files = { 'docs/handoff/0339-x/tests/a.test.ts': 'A\r\n', 'app/src/a.test.ts': 'A\n' }
  const read = (p) => files[p] ?? null
  assert.deepEqual(checkProtected({ gates, changed: ['app/src/a.test.ts'], read, status: 'implemented' }), [])
  assert.match(checkProtected({ gates, changed: ['docs/handoff/0339-x/tests/a.test.ts'], read, status: 'implemented' }).join(), /원본/)
  assert.match(checkProtected({ gates, changed: ['app/src/a.test.ts'], read: (p) => (p.startsWith('app') ? 'B\n' : read(p)), status: 'implemented' }).join(), /다르다/)
  assert.match(checkProtected({ gates, changed: ['docs/handoff/0339-x/gate.json'], read, status: 'implemented' }).join(), /gate\.json/)
  assert.deepEqual(checkProtected({ gates, changed: ['docs/handoff/0339-x/gate.json'], read, status: 'verified' }), [])
})

test('보드: 바뀐 행의 다음 주체는 굵은 이름 하나, 비고는 5줄 이내', () => {
  const row = (actor, note) => `| [\`0339-x\`](0339-x/plan.md) | impl | **IMPL_DONE** | ${actor} | (r1 — 검증자 기입) | 1 | ${note} |`
  assert.deepEqual(checkBoard([row('**Claude** (verify 1)', 'a<br>b')]), [])
  assert.match(checkBoard([row('**설계자·사용자**', 'a')]).join(), /굵은 이름 하나/)
  assert.match(checkBoard([row('**Claude** · **Codex**', 'a')]).join(), /굵은 이름 하나/)
  assert.match(checkBoard([row('**Claude**', 'a<br>b<br>c<br>d<br>e<br>f')]).join(), /5줄/)
  assert.deepEqual(splitRow('| a | b \\| c | d |'), ['a', 'b \\| c', 'd'])
})

test('시각 없는 --since 날짜는 UTC 자정으로 정규화해 당일 앞 커밋 누락을 막는다', () => {
  assert.equal(normalizeSince('2026-12-04'), '2026-12-04T00:00:00Z')
  assert.equal(normalizeSince('2026-12-04T09:00:00+09:00'), '2026-12-04T09:00:00+09:00')
  assert.equal(normalizeSince(null), null)
  assert.equal(normalizeSince(''), null)
})

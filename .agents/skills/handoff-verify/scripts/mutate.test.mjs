// node --test .agents/skills/handoff-verify/scripts/mutate.test.mjs (저장소 루트에서)
// 하네스가 고장을 하나만 심고, 판정(exit 0 = green)과 원복을 지키는지 고정한다 — gate.mjs의 판정이 여기에 기댄다.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyMutation, runCommand, runMutants, summarize } from './mutate.mjs'

test('applyMutation은 occ번째 출현 하나만 바꾸고, 모호하거나 없으면 이유를 낸다', () => {
  assert.deepEqual(applyMutation('a+a+a', { old: 'a', new: 'b', occ: 1 }), { text: 'a+b+a' })
  assert.match(applyMutation('a+a', { old: 'a', new: 'b' }).problem, /occ 지정 필요/)
  assert.match(applyMutation('x', { old: 'a', new: 'b' }).problem, /원문 없음/)
  assert.deepEqual(applyMutation('a+a', { old: 'a', new: 'b', mode: 'replace_last' }), { text: 'a+b' })
  assert.match(applyMutation('a', { old: 'a', new: 'b', occ: 3 }).problem, /출현 없음/)
})

test('summarize는 vitest·node --test 요약을 고른다', () => {
  assert.equal(summarize(' Tests  1 failed | 8 passed (9)\n'), 'vitest 1 failed | 8 passed (9)')
  assert.match(summarize('# fail 2\nnot ok 1 - a\n'), /^node --test fail 2 · a/)
  assert.equal(summarize(''), '(출력 없음)')
})

test('runMutants는 고장마다 oracle을 돌려 red·green을 가르고 원문을 되돌린다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mutate-'))
  const source = 'export const ok = true\r\nexport const n = 1\r\n' // CRLF 보존도 함께 본다
  writeFileSync(join(dir, 'm.mjs'), source)
  writeFileSync(join(dir, 'check.mjs'), "import { ok } from './m.mjs'\nprocess.exit(ok ? 0 : 1)\n")
  const oracle = 'node check.mjs'
  const { results, restored } = await runMutants(
    [
      { id: 'flip', file: 'm.mjs', old: 'ok = true', new: 'ok = false', oracle },
      { id: 'other', file: 'm.mjs', old: 'n = 1', new: 'n = 2', oracle },
      { id: 'stale', file: 'm.mjs', old: 'nope', new: 'x', oracle }
    ],
    { cwd: dir }
  )
  assert.deepEqual(
    results.map((r) => [r.id, r.result]),
    [
      ['flip', 'red'],
      ['other', 'green'],
      ['stale', 'SKIP']
    ]
  )
  assert.equal(restored, true)
  assert.equal(readFileSync(join(dir, 'm.mjs'), 'utf8'), source)
})

test('runCommand는 시간 초과를 timeout으로 내고 프로세스를 끊는다', async () => {
  const run = await runCommand('node -e "setInterval(() => {}, 1000)"', { timeoutMs: 500 })
  assert.equal(run.code, 'timeout')
  assert.equal(run.timedOut, true)
})

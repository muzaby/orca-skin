// node --test .agents/skills/handoff-verify/scripts/gate.test.mjs (저장소 루트에서)
// 게이트가 판정 값을 내므로, 변경 줄 선택·출처 우선순위·찾은 것 분류·gate.json 검사를 고정한다.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  InputError,
  baseId,
  classifyMutants,
  lineOfSpec,
  loadGate,
  mergeSpecs,
  parseChangedLines,
  parseRange,
  previousVerify
} from './gate.mjs'

test('parseChangedLines는 새 쪽 줄 번호만 모은다(추가·변경·단일 줄·삭제만 있는 hunk)', () => {
  const diff = ['@@ -10,2 +10,3 @@', '@@ -30 +31 @@', '@@ -50,4 +52,0 @@'].join('\n')
  assert.deepEqual([...parseChangedLines(diff)].sort((a, b) => a - b), [10, 11, 12, 31])
})

test('lineOfSpec은 line 키를 먼저, 없으면 항 변이 ID에서 줄을 읽는다', () => {
  assert.equal(lineOfSpec({ id: 'TM-a.ts:88-and2', line: 88 }), 88)
  assert.equal(lineOfSpec({ id: 'TM-a.ts:38-if1' }), 38)
  assert.equal(lineOfSpec({ id: 'V4' }), null)
})

test('parseRange는 a 또는 a-b만 받는다', () => {
  assert.deepEqual(parseRange('36-47'), { from: 36, to: 47 })
  assert.deepEqual(parseRange('9'), { from: 9, to: 9 })
  assert.throws(() => parseRange('36:47'), InputError)
})

test('mergeSpecs는 같은 고장을 하나만 남기고 등록 > 직전 생존 > 회귀 > 항 순으로 출처를 정한다', () => {
  const same = { file: 'src/a.ts', old: 'x', new: 'y' }
  const merged = mergeSpecs({
    term: [{ ...same, id: 'TM-a.ts:1-and1' }, { file: 'src/a.ts', old: 'p', new: 'q', id: 'TM-a.ts:2-or1' }],
    regression: [{ ...same, id: 'TM-a.ts:1-and1@verify1' }],
    registered: [{ ...same, id: 'V4' }]
  })
  assert.deepEqual(
    merged.map((m) => [m.id, m.origin]),
    [
      ['V4', 'registered'],
      ['TM-a.ts:2-or1', 'term']
    ]
  )
})

test('classifyMutants: green은 출처별 찾은 것, SKIP은 항·등록만, 동치는 원 ID로 뺀다', () => {
  const findings = classifyMutants(
    [
      { id: 'TM-a.ts:1-and1', origin: 'term', result: 'green', summary: 's', site: 'A1' },
      { id: 'TM-a.ts:2-or1', origin: 'term', result: 'red', summary: 's' },
      { id: 'V4', origin: 'registered', result: 'green', summary: 's' },
      { id: 'TM-a.ts:3-if1@verify1', origin: 'regression', result: 'green', summary: 's' },
      { id: 'TM-a.ts:4-if1@verify1', origin: 'previous-survivor', result: 'green', summary: 's' },
      { id: 'TM-a.ts:5-if1@verify1', origin: 'previous-survivor', result: 'SKIP', summary: '원문 없음' },
      { id: 'TM-a.ts:6-if1', origin: 'term', result: 'SKIP', summary: '원문 없음' },
      { id: 'TM-a.ts:7-and1@verify1', origin: 'previous-survivor', result: 'green', summary: 's' }
    ],
    [{ mutant: 'TM-a.ts:7-and1', reason: '두 항이 같은 값을 운반' }]
  )
  assert.deepEqual(
    findings.map((f) => [f.type, f.id]),
    [
      ['핵심 생존 변이', 'TM-a.ts:1-and1'],
      ['등록 변이 생존', 'V4'],
      ['회귀 — 잡히던 변이가 살아남음', 'TM-a.ts:3-if1@verify1'],
      ['직전 생존 변이 미해결', 'TM-a.ts:4-if1@verify1'],
      ['변이 적용 불가', 'TM-a.ts:6-if1']
    ]
  )
  assert.equal(baseId('X@verify2'), 'X')
})

test('loadGate는 형식 오류를 모아 InputError로 내고, 인용 없는 핵심 자리를 거부한다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate-'))
  const write = (gate) => writeFileSync(join(dir, 'gate.json'), JSON.stringify(gate))
  write({ version: 1, budgetSeconds: 600, base: 'abc', pairs: [{ id: 'R1-AT1', level: 'AT', tests: ['a.test.ts'] }] })
  assert.equal(loadGate(dir).cwd, 'app')
  write({ version: 1, budgetSeconds: 600, base: 'abc', coreSites: [{ id: 'A1', file: 'a.ts', lines: '1-2', oracle: ['a.test.ts'] }] })
  assert.throws(() => loadGate(dir), /cite/)
  write({ version: 1, budgetSeconds: 0, base: '', pairs: [{ id: 'P', level: 'XT' }] })
  assert.throws(() => loadGate(dir), (e) => e instanceof InputError && /budgetSeconds/.test(e.message) && /level/.test(e.message))
})

test('previousVerify는 verify 결과 중 가장 늦은 것을 고르고 구현자 실행과 같은 라벨은 뺀다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate-prev-'))
  const out = join(dir, 'evidence', 'gate')
  mkdirSync(out, { recursive: true })
  const put = (label, kind, finishedAt) => writeFileSync(join(out, `${label}.json`), JSON.stringify({ label, kind, finishedAt }))
  put('verify1', 'verify', '2026-12-01T00:00:00Z')
  put('r2', 'impl', '2026-12-02T00:00:00Z')
  put('verify2', 'verify', '2026-12-03T00:00:00Z')
  assert.equal(previousVerify(dir, 'verify3').label, 'verify2')
  assert.equal(previousVerify(dir, 'verify2').label, 'verify1')
})

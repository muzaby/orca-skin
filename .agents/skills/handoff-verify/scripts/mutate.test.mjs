// mutate.py의 시간 상한과 프로세스 정리(2026-12-03 사용자 결정 · 0331 verify 4).
// 상한이 빠지면 sweep이 몇 시간씩 돌고, 그룹 정리가 빠지면 timeout 뒤 테스트 러너 워커가 남아 다음 행을 느리게 한다.
// 실행: node --test .agents/skills/handoff-verify/scripts/mutate.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const harness = new URL('./mutate.py', import.meta.url).pathname
const dir = mkdtempSync(join(tmpdir(), 'mutate-test-'))
writeFileSync(join(dir, 'f.txt'), 'ok\n')
const check = "grep -q ok f.txt"

function run(rows, ...flags) {
  const spec = join(dir, `spec-${Math.random().toString(36).slice(2)}.jsonl`)
  writeFileSync(spec, rows.map((row) => JSON.stringify({ file: 'f.txt', old: 'ok', new: 'no', ...row })).join('\n'))
  const result = spawnSync('python3', [harness, spec, '--cwd', dir, ...flags], { encoding: 'utf8' })
  const rowsOut = result.stdout.split('\n').slice(1).filter(Boolean).map((line) => line.split('\t'))
  return { code: result.status, rows: rowsOut, err: result.stderr }
}

test('기준이 green이고 상한 안이면 변이를 심고 초를 적는다', () => {
  const { code, rows } = run([{ id: 'a', oracle: check, expect: 'red' }])
  assert.equal(code, 0)
  assert.equal(rows[0][1], 'red (기대 일치)')
  assert.match(rows[0][4], /^\d+\.\d$/)
  assert.equal(readFileSync(join(dir, 'f.txt'), 'utf8'), 'ok\n')
})

test('기준이 red인 oracle의 행은 SKIP하고 exit 3', () => {
  const { code, rows } = run([{ id: 'b', oracle: 'false' }])
  assert.equal(code, 3)
  assert.equal(rows[0][1], 'SKIP')
  assert.match(rows[0][3], /기준 1/)
})

test('기준이 한 행 상한을 넘는 oracle의 행은 SKIP한다', () => {
  const { code, rows } = run([{ id: 'c', oracle: `sleep 0.6; ${check}` }], '--row-cap', '0.3')
  assert.equal(code, 3)
  assert.match(rows[0][3], /상한 0.3초/)
})

test('예상 직렬 시간이 예산을 넘으면 변이를 하나도 심지 않는다', () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({ id: `d${i}`, oracle: `sleep 0.2; ${check}` }))
  const { code, rows: out, err } = run(rows, '--budget', '0.5')
  assert.equal(code, 3)
  assert.equal(out.length, 0)
  assert.match(err, /예산 초과 — 변이를 심지 않았다/)
})

test('--estimate는 기준 실행만 하고 예상 시간을 낸다', () => {
  const { code, rows, err } = run([{ id: 'e', oracle: check }], '--estimate')
  assert.equal(code, 0)
  assert.equal(rows.length, 0)
  assert.match(err, /예상 직렬 \d+초/)
})

test('timeout이면 oracle 프로세스 그룹을 통째로 끝낸다', () => {
  const marker = `${Math.floor(Math.random() * 1e6) + 100}`
  // 기준(변이 없음)은 바로 끝나고, 변이 뒤에는 자식이 멈춘다.
  const oracle = `if grep -q ok f.txt; then exit 0; fi; (sleep ${marker} &); sleep ${marker}`
  const { code, rows } = run([{ id: 'f', oracle }], '--timeout', '1')
  assert.equal(code, 0)
  assert.equal(rows[0][1], 'timeout')
  const left = spawnSync('pgrep', ['-f', `sleep ${marker}`], { encoding: 'utf8' })
  assert.equal(left.stdout.trim(), '', `남은 프로세스: ${left.stdout}`)
  assert.equal(readFileSync(join(dir, 'f.txt'), 'utf8'), 'ok\n')
})

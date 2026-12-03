// node --test .agents/skills/handoff-verify/scripts/term_mutants.test.mjs (저장소 루트에서)
// 항 종류가 빠지면 ⑦의 항 단위 변이가 조용히 줄어든다 — 종류마다 한 사례와, 낸 spec이 mutate.py에 그대로 맞는지를 고정한다.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const ts = createRequire(resolve('app/package.json'))('typescript')
const script = '.agents/skills/handoff-verify/scripts/term_mutants.mjs'
const harness = '.agents/skills/handoff-verify/scripts/mutate.py'
const dir = mkdtempSync(join(tmpdir(), 'term-mutants-'))
const file = join(dir, 'fixture.tsx')
const source = [
  'const hidden = !active && !exit', // 1 and 2
  'if (activeViewer && expanded) back()', // 2 and 2 + if 1
  'const v = a ?? b ?? c', // 3 nullish 3
  'const o = { ...base, ...extra, k: 1 }', // 4 spread 2 + candidate 1
  'const t = cond ? x : y', // 5 ternary 2
  'function f() { if (!ready) return; go() }', // 6 if 1
  'const w = a || (b && c)', // 7 or 2 + and 2
  'const z = call(x)', // 8 none
  'if (p && q) r()', // 9 and 2 + if 1
  'if (p && q) r()', // 10 같은 줄 — occ 1
  'const e = ok ? 1 : 2; if (m) n(); else o()', // 11 ternary 2 + if 2
  'const j = <X {...rest} a={1} />' // 12 spread 1
].join('\n')
writeFileSync(file, source)

const run = (sites, extra = []) => {
  const out = spawnSync('node', [script, '--sites', sites, '--oracle', 'true', ...extra], { encoding: 'utf8' })
  return { code: out.status, specs: out.stdout.split('\n').filter(Boolean).map((row) => JSON.parse(row)), err: out.stderr }
}
const lineOf = (spec) => Number(spec.id.match(/:(\d+)-/)[1])
const apply = (spec) => {
  let idx = -1
  for (let i = 0; i <= spec.occ; i++) idx = source.indexOf(spec.old, idx + 1)
  return source.slice(0, idx) + spec.new + source.slice(idx + spec.old.length)
}

test('항 종류마다 그 항 하나만 지운 변이를 낸다', () => {
  const { code, specs } = run(`${file}:1-12`)
  assert.equal(code, 0)
  const by = (line) => specs.filter((s) => lineOf(s) === line).map((s) => s.new)
  assert.deepEqual(by(1), ['const hidden = !exit', 'const hidden = !active'])
  assert.deepEqual(by(2), ['if (false) back()', 'if (expanded) back()', 'if (activeViewer) back()'])
  assert.deepEqual(by(3), ['const v = b ?? c', 'const v = a ?? c', 'const v = a ?? b'])
  assert.deepEqual(by(4), ['const o = { ...extra, k: 1 }', 'const o = { ...base, k: 1 }', 'const o = { ...base, ...extra }'])
  assert.deepEqual(by(5), ['const t = x', 'const t = y'])
  assert.deepEqual(by(6), ['function f() { if (false) return; go() }'])
  assert.deepEqual(by(7), ['const w = (b && c)', 'const w = a', 'const w = a || (c)', 'const w = a || (b)'])
  assert.deepEqual(by(8), [])
  assert.equal(by(11).length, 4)
  assert.deepEqual(by(12), ['const j = <X  a={1} />'])
  assert.ok(specs.every((s) => s.oracle === 'true' && s.expect === 'red'))
})

test('낸 변이는 원문 한 곳만 바꾸고 파싱된다', () => {
  const { specs } = run(`${file}:1-12`)
  for (const spec of specs) {
    const mutated = apply(spec)
    const sf = ts.createSourceFile('m.tsx', mutated, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    assert.equal(sf.parseDiagnostics.length, 0, `${spec.id}: ${mutated}`)
    assert.notEqual(mutated, source, spec.id)
  }
})

test('같은 줄이 여러 번 나오면 occ로 그 자리를 가리킨다', () => {
  const { specs } = run(`${file}:10`)
  assert.equal(specs.length, 3)
  for (const spec of specs) {
    assert.equal(spec.occ, 1)
    assert.equal(apply(spec).split('\n')[8], 'if (p && q) r()')
  }
})

test('mutate.py가 spec을 그대로 적용한다(--cwd 접두 제거 포함)', () => {
  const { specs } = run(`${file}:1-12`, ['--cwd', dir])
  assert.ok(specs.every((s) => s.file === 'fixture.tsx'))
  const spec = join(dir, 'terms.jsonl')
  writeFileSync(spec, specs.map((s) => JSON.stringify(s)).join('\n'))
  const out = execFileSync('python3', [harness, spec, '--cwd', dir, '--dry-run'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  assert.equal(out.split('\n').filter((row) => row.includes('OK(dry-run)')).length, specs.length)
  assert.equal(readFileSync(file, 'utf8'), source)
})

test('항이 없는 범위는 알리고, 모두 없으면 1 · 범위 오류는 2', () => {
  const none = run(`${file}:8`)
  assert.equal(none.code, 1)
  assert.match(none.err, /항 없음\t.*fixture\.tsx:8/)
  const mixed = run(`${file}:8,${file}:1`)
  assert.equal(mixed.code, 0)
  assert.match(mixed.err, /항 없음/)
  assert.equal(run(`${file}:99`).code, 2)
  assert.equal(run(`${join(dir, 'missing.ts')}:1`).code, 2)
  assert.equal(spawnSync('node', [script, '--sites', `${file}:1`], { encoding: 'utf8' }).status, 2)
})

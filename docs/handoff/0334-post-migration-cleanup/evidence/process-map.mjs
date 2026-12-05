// 0334 ΔV2 — per-process placement and test census. Run from any directory:
//   node docs/handoff/0334-post-migration-cleanup/evidence/process-map.mjs [--areas] [--unreached] [--tests]
// Imports are parsed and resolved by app/scripts/check-ui-thread.mjs, the resolver of the process guard.
// value = runtime imports only; any = value + type-only imports. Roots are the five bundle entries,
// so fork-wired code (app/deployment/plugins.ts is empty in the default build) shows as unreached.
// Test roles are heuristic: the process of the same-stem production file, else the directory majority.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, posix, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const APP = fileURLToPath(new URL('../../../../app', import.meta.url))
const ts = createRequire(join(APP, 'package.json'))('typescript')
const { collectImports, resolveSpecifier } = await import(
  pathToFileURL(join(APP, 'scripts/check-ui-thread.mjs')).href
)
const flag = (name) => process.argv.includes(name)

const ENTRIES = {
  shell: 'src/main/index.ts',
  data: 'src/main/app/data-host/entry.ts',
  agent: 'src/main/app/agent-host/entry.ts',
  preload: 'src/preload/index.ts',
  renderer: 'src/renderer/src/main.tsx'
}
const NAMES = Object.keys(ENTRIES)
const NODE = new Set(['shell', 'data', 'agent'])
const SOURCE = /\.[cm]?tsx?$/
const TEST = /\.(test|testfixture|testlib|testHarness)\.[cm]?[jt]sx?$/
const SUPPORT = /\.(testfixture|testlib|testHarness)\.[cm]?[jt]sx?$/
// Tests that read production source as text instead of running it: a source-scan helper or a ?raw
// import (helper), readFileSync plus a .ts/.tsx/.css path literal (literal), or readFileSync plus a
// directory walk (walk — also catches temp-directory tests, so read that class by hand).
const SCAN_HELPER = /['"][^'"]*(source-scan|sourceScan\.testlib|error-report-scan\.testlib)['"]/
const RAW_SOURCE = /['"][^'"]+\.(tsx?|css)\?raw['"]/
const SOURCE_LITERAL = /['"`][^'"`\n]*(?<!\.d)\.tsx?['"`]|['"`][^'"`\n]*\.css['"`]/
function sourceText(text) {
  if (SCAN_HELPER.test(text) || RAW_SOURCE.test(text)) return 'helper'
  if (!/readFileSync\(/.test(text)) return null
  if (SOURCE_LITERAL.test(text)) return 'literal'
  return /readdirSync\(/.test(text) ? 'walk' : null
}
// Test names that carry a review round or handoff number instead of the behavior.
const ROUND_NAME = /(^|\.)r\d+\.test\.|\d{4}(dv\d+)?\.(render\.)?test\./

const toPosix = (p) => p.split(sep).join('/')
function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (SOURCE.test(name) && !name.endsWith('.d.ts')) out.push(toPosix(relative(APP, full)))
  }
  return out
}

const parsed = new Map()
function load(file) {
  const hit = parsed.get(file)
  if (hit) return hit
  const text = readFileSync(join(APP, file), 'utf8')
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
  const edges = []
  for (const imp of collectImports(sf)) {
    if (imp.specifier === null) continue
    const r = resolveSpecifier(APP, file, imp.specifier)
    if (r.file) edges.push({ to: r.file, typeOnly: imp.typeOnly })
  }
  // Worker entries: new URL('./x', import.meta.url)
  const visit = (n) => {
    if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'URL') {
      const arg = n.arguments?.[0]
      if (arg && ts.isStringLiteralLike(arg) && arg.text.startsWith('.')) {
        const r = resolveSpecifier(APP, file, arg.text)
        if (r.file) edges.push({ to: r.file, typeOnly: false })
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  const entry = { text, edges }
  parsed.set(file, entry)
  return entry
}

function reach(entry, withTypes) {
  const seen = new Set()
  const stack = [entry]
  while (stack.length) {
    const f = stack.pop()
    if (seen.has(f) || TEST.test(f)) continue
    seen.add(f)
    for (const e of load(f).edges) if (withTypes || !e.typeOnly) stack.push(e.to)
  }
  return seen
}

const all = walk(join(APP, 'src'))
const prod = all.filter((f) => !TEST.test(f))
const tests = all.filter((f) => TEST.test(f))
const value = Object.fromEntries(NAMES.map((k) => [k, reach(ENTRIES[k], false)]))
const any = Object.fromEntries(NAMES.map((k) => [k, reach(ENTRIES[k], true)]))
const procs = (f, sets) => NAMES.filter((k) => sets[k].has(f))
function classify(list) {
  if (list.length === 1) return list[0]
  if (list.every((p) => NODE.has(p))) return 'node-common'
  if (list.some((p) => NODE.has(p))) return 'node+renderer'
  return list.join('+')
}
function role(f) {
  const v = procs(f, value)
  if (v.length) return classify(v)
  return procs(f, any).length ? 'type-only' : 'unreached'
}
// For attributing tests: a type-only subject counts for the processes that see its types.
function testSubjectRole(f) {
  const v = procs(f, value)
  const list = v.length ? v : procs(f, any)
  return list.length ? classify(list) : 'unreached'
}
const roleOf = new Map(prod.map((f) => [f, role(f)]))

function tally(keys) {
  const m = new Map()
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
}
const print = (rows) => rows.forEach(([k, v]) => console.log(String(v).padStart(6), k))

console.log(`production ${prod.length} · tests ${tests.length}`)
console.log('\n== production files by role (value imports)')
print(tally(prod.map((f) => roleOf.get(f))))
console.log('\n== process combinations (value imports)')
print(tally(prod.map((f) => procs(f, value).join('+') || '(none)')))

function area(f) {
  let m = f.match(/^src\/main\/app\/(agent-host|data-host|shell|chat-turn|handlers|harnesses|deployment)\//)
  if (m) return `main/app/${m[1]}`
  m = f.match(/^src\/main\/(features|adapters)\/([^/]+)/)
  if (m) return `main/${m[1]}/${m[2].replace(/\.tsx?$/, '')}`
  m = f.match(/^src\/main\/([^/]+)\//)
  if (m) return `main/${m[1]}`
  if (/^src\/main\/[^/]+$/.test(f)) return 'main/(root)'
  m = f.match(/^src\/renderer\/src\/(features|shared)\/([^/]+)/)
  if (m) return `renderer/${m[1]}/${m[2].replace(/\.tsx?$/, '')}`
  m = f.match(/^src\/renderer\/src\/([^/]+)\//)
  if (m) return `renderer/${m[1]}`
  return f.split('/').slice(0, 2).join('/')
}
if (flag('--areas')) {
  const byArea = new Map()
  for (const f of prod) {
    const a = area(f)
    if (!byArea.has(a)) byArea.set(a, new Map())
    const m = byArea.get(a)
    m.set(roleOf.get(f), (m.get(roleOf.get(f)) ?? 0) + 1)
  }
  console.log('\n== role counts per area')
  for (const [a, m] of [...byArea].sort()) {
    console.log(a.padEnd(36), [...m].map(([k, v]) => `${k} ${v}`).join(' · '))
  }
  const mixed = [...byArea].filter(([, m]) => [...m.keys()].filter((k) => NODE.has(k)).length >= 2)
  console.log(`\nareas holding files of two or more single node processes: ${mixed.length}`)
  for (const [a, m] of mixed) console.log('  ', a, [...m].filter(([k]) => NODE.has(k)).map(([k, v]) => `${k} ${v}`).join(' · '))
}

if (flag('--unreached')) {
  for (const f of all) load(f)
  const importers = new Map()
  for (const [f, { edges }] of parsed)
    for (const e of edges) {
      if (!importers.has(e.to)) importers.set(e.to, [])
      importers.get(e.to).push(f + (e.typeOnly ? ' (type)' : ''))
    }
  for (const kind of ['unreached', 'type-only']) {
    console.log(`\n== ${kind} production files with their importers (tests included)`)
    for (const f of prod.filter((p) => roleOf.get(p) === kind)) {
      console.log(f)
      for (const i of importers.get(f) ?? []) console.log('   <-', i)
    }
  }
}

if (flag('--tests')) {
  const dirRoles = new Map()
  for (const f of prod) {
    const d = posix.dirname(f)
    if (!dirRoles.has(d)) dirRoles.set(d, [])
    dirRoles.get(d).push(testSubjectRole(f))
  }
  function subjectOf(t) {
    const dir = posix.dirname(t)
    const parts = posix.basename(t).replace(TEST, '').split('.')
    for (let n = parts.length; n >= 1; n--)
      for (const ext of ['.ts', '.tsx']) {
        const f = `${dir}/${parts.slice(0, n).join('.')}${ext}`
        if (roleOf.has(f)) return f
      }
    return null
  }
  const stats = new Map()
  const cross = []
  const rounds = []
  const sourceTests = []
  let mocks = 0
  let mockFiles = 0
  for (const t of tests) {
    const { text, edges } = load(t)
    const subject = subjectOf(t)
    const r = subject
      ? testSubjectRole(subject)
      : tally(dirRoles.get(posix.dirname(t)) ?? [])[0]?.[0] ?? '(no production file in dir)'
    if (!stats.has(r)) stats.set(r, { files: 0, support: 0, helper: 0, literal: 0, walk: 0, round: 0, mock3: 0, cross: 0, cases: 0 })
    const s = stats.get(r)
    const m = (text.match(/vi\.mock\(/g) ?? []).length
    mocks += m
    if (m) mockFiles++
    s.files++
    const kind = SUPPORT.test(t) ? 'support' : sourceText(text)
    if (kind) s[kind]++
    if (kind && kind !== 'support') sourceTests.push([kind, t])
    if (ROUND_NAME.test(posix.basename(t))) {
      s.round++
      rounds.push(t)
    }
    if (m >= 3) s.mock3++
    s.cases += (text.match(/\b(it|test)(\.each\([^)]*\))?\(\s*['"`]/g) ?? []).length
    const touched = new Set()
    for (const e of edges) {
      if (e.typeOnly || TEST.test(e.to)) continue
      const v = procs(e.to, value)
      if (v.length === 1) touched.add(v[0])
    }
    if (touched.size >= 2) {
      s.cross++
      cross.push([[...touched].sort().join('+'), t])
    }
  }
  console.log('\n== tests by role (support = fixture/lib/harness; source-text columns exclude support)')
  const head = ['files', 'support', 'helper', 'literal', 'walk', 'round', 'mock>=3', 'cross', 'cases~']
  console.log('role'.padEnd(28), head.map((h) => h.padStart(8)).join(''))
  for (const [r, s] of [...stats].sort((a, b) => b[1].files - a[1].files))
    console.log(
      r.padEnd(28),
      [s.files, s.support, s.helper, s.literal, s.walk, s.round, s.mock3, s.cross, s.cases].map((n) => String(n).padStart(8)).join('')
    )
  console.log(`\nvi.mock calls ${mocks} in ${mockFiles} test files`)
  console.log('\n== tests importing production files owned by two or more single processes')
  print(tally(cross.map(([k]) => k)))
  for (const [k, t] of cross.sort()) console.log('  ', k.padEnd(22), t)
  console.log('\n== source-text tests (helper / literal / walk)')
  for (const [k, t] of sourceTests.sort()) console.log('  ', k.padEnd(8), t)
  console.log('\n== round- or handoff-named tests')
  for (const t of rounds) console.log('  ', t)
}

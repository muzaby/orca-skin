#!/usr/bin/env node
// 0340 AT-02 — 이동 전용 증명 (plan §7 AC4 · D-003 "단계 2 = 이동 전용").
//
// 판정 단위: `--base` 이후 trailer `Handoff: docs/handoff/0340-execution-subject-layout/` 이고
// `Status: implemented|partial|blocked` 인 커밋 하나하나(부모 → 커밋) + 작업 트리(HEAD → 작업 트리).
// 단위마다 `app/src` 아래 변경이 다음을 지키는지 본다.
//   ① 지운 경로와 더한 경로가 같은 "가족 나머지 경로"로 1:1 짝을 이룬다
//      (`src/{main,agent,data,node}/<r>` 끼리 · 옛 `src/shared/<r>` 가족 = `src/shared/<r>` ∪
//      `src/{main,agent,data,node}/shared/<r>` ∪ `src/renderer/src/shared/<r>`).
//      짝 없는 추가는 이 handoff `gate.json` 의 보호 시험 사본과 `*.md` 만, 짝 없는 삭제는 `*.md` 만.
//   ② 소스가 아닌 파일은 바이트가 같다(줄바꿈 정규화).
//   ③ 프로덕션 소스는 주석·공백을 뺀 토큰열이 같고, 다른 토큰은 모듈 지정자 자리뿐이며, 모든 상대
//      지정자는 "옛 트리에서 푼 대상을 이 단위의 짝으로 옮긴 것 = 새 트리에서 푼 대상" 이다.
//   ④ 시험 소스는 describe/it/test 제목 목록(순서 포함)이 같다. 구조 토큰 변화는 검토 목록으로만 낸다.
//   ⑤ 단위 전체에서 `src/main/<r>` → `src/{agent,data,node}/<r>` 이동이 1건 이상 있다(빈 판정 금지).
// 사용: node move-only.mjs --base <commit>   (종료 0 = 통과 · 1 = 위반 · 2 = 입력 오류)
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, posix } from 'node:path'

const HANDOFF = 'docs/handoff/0340-execution-subject-layout/'
const IMPL_STATUS = new Set(['implemented', 'partial', 'blocked'])
const TEST = /\.(test|testfixture|testlib|testHarness)\.[cm]?[jt]sx?$/
const SOURCE = /\.(ts|tsx|mts|cts|js|mjs|cjs)$/
const CANDIDATES = ['', '.ts', '.tsx', '.mts', '.d.ts', '/index.ts', '/index.tsx']
const MOCKS = new Set(['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'])
const TITLE_CALLS = new Set(['describe', 'it', 'test', 'suite'])

const args = process.argv.slice(2)
const baseAt = args.indexOf('--base')
const base = baseAt >= 0 ? args[baseAt + 1] : null
if (!base) {
  console.error('move-only: --base <commit> 가 필요하다')
  process.exit(2)
}
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
const git = (...a) =>
  execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
const ts = createRequire(join(ROOT, 'app', 'package.json'))('typescript')
const gate = JSON.parse(readFileSync(join(ROOT, HANDOFF, 'gate.json'), 'utf8'))
const protectedTargets = new Set((gate.protectedTests ?? []).map((p) => p.target))

// ── 트리 읽기 ────────────────────────────────────────────────────────────────────────
const WORKTREE = Symbol('worktree')
function treeFiles(tree) {
  if (tree === WORKTREE) {
    const listed = git('ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', 'app')
    return new Set(listed.split('\0').filter((f) => f && existsSync(join(ROOT, f))))
  }
  return new Set(
    git('ls-tree', '-r', '--name-only', '-z', tree, '--', 'app').split('\0').filter(Boolean)
  )
}
function readBlobs(tree, paths) {
  const out = new Map()
  if (tree === WORKTREE) {
    for (const p of paths) out.set(p, readFileSync(join(ROOT, p)))
    return out
  }
  if (paths.length === 0) return out
  const run = spawnSync('git', ['cat-file', '--batch'], {
    cwd: ROOT,
    input: paths.map((p) => `${tree}:${p}`).join('\n') + '\n',
    maxBuffer: 1024 * 1024 * 1024
  })
  const buf = run.stdout
  let at = 0
  for (const p of paths) {
    const nl = buf.indexOf(10, at)
    const header = buf.subarray(at, nl).toString()
    const size = Number(header.split(' ')[2])
    if (header.endsWith('missing') || Number.isNaN(size)) throw new Error(`blob 없음: ${tree}:${p}`)
    out.set(p, buf.subarray(nl + 1, nl + 1 + size))
    at = nl + 1 + size + 1
  }
  return out
}

// ── 변경 단위 ────────────────────────────────────────────────────────────────────────
function nameStatus(from, to) {
  const rows = []
  const diffArgs = ['diff', '--name-status', '--no-renames', '-z', from]
  if (to !== WORKTREE) diffArgs.push(to)
  const parts = git(...diffArgs, '--', 'app/src')
    .split('\0')
    .filter(Boolean)
  for (let i = 0; i < parts.length; i += 2) rows.push({ status: parts[i][0], path: parts[i + 1] })
  if (to === WORKTREE) {
    const untracked = git('ls-files', '--others', '--exclude-standard', '-z', '--', 'app/src')
    for (const path of untracked.split('\0').filter(Boolean)) rows.push({ status: 'A', path })
  }
  return rows
}

function units() {
  const log = git(
    'log',
    '--reverse',
    '--format=%H%x1f%P%x1f%(trailers:key=Handoff,valueonly,separator=%x2c)%x1f%(trailers:key=Status,valueonly,separator=%x2c)%x1e',
    `${base}..HEAD`
  )
  const list = []
  for (const record of log
    .split('\x1e')
    .map((r) => r.trim())
    .filter(Boolean)) {
    const [sha, parents, handoff, status] = record.split('\x1f')
    if (handoff.trim() !== HANDOFF || !IMPL_STATUS.has(status.trim())) continue
    list.push({ label: sha.slice(0, 10), from: parents.split(' ')[0], to: sha })
  }
  list.push({ label: '작업 트리', from: 'HEAD', to: WORKTREE })
  return list
}

// ── 경로 가족 ────────────────────────────────────────────────────────────────────────
function familyKey(path) {
  let m = /^app\/src\/(main|agent|data|node)\/shared\/(.+)$/.exec(path)
  if (m) return `shared:${m[2]}`
  m = /^app\/src\/shared\/(.+)$/.exec(path)
  if (m) return `shared:${m[1]}`
  m = /^app\/src\/renderer\/src\/shared\/(.+)$/.exec(path)
  if (m) return `shared:${m[1]}`
  m = /^app\/src\/(main|agent|data|node)\/(.+)$/.exec(path)
  if (m) return `main:${m[2]}`
  return `fixed:${path}`
}

// ── 소스 분석 ────────────────────────────────────────────────────────────────────────
function parse(path, text) {
  const kind = /\.[cm]?tsx$/.test(path)
    ? ts.ScriptKind.TSX
    : /\.[cm]?js$/.test(path)
      ? ts.ScriptKind.JS
      : ts.ScriptKind.TS
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind)
}

function specifierStarts(sf) {
  const starts = new Map()
  const add = (node) => starts.set(node.getStart(sf), node.text)
  const visit = (node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      add(node.moduleSpecifier)
    else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    )
      add(node.moduleReference.expression)
    else if (ts.isCallExpression(node)) {
      const [first] = node.arguments
      const literal = first && ts.isStringLiteralLike(first)
      const callee = node.expression
      if (literal && callee.kind === ts.SyntaxKind.ImportKeyword) add(first)
      else if (literal && ts.isIdentifier(callee) && callee.text === 'require') add(first)
      else if (
        literal &&
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === 'vi' &&
        MOCKS.has(callee.name.text)
      )
        add(first)
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    )
      add(node.argument.literal)
    else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
      const [first, second] = node.arguments ?? []
      if (
        node.expression.text === 'URL' &&
        first &&
        ts.isStringLiteralLike(first) &&
        second?.getText(sf) === 'import.meta.url'
      )
        add(first)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return starts
}

const isJsDoc = (node) =>
  node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode

function tokens(sf) {
  const specs = specifierStarts(sf)
  const out = []
  const visit = (node) => {
    if (isJsDoc(node)) return
    const children = node.getChildren(sf)
    if (children.length === 0) {
      if (node.kind === ts.SyntaxKind.EndOfFileToken) return
      const start = node.getStart(sf)
      out.push({ kind: node.kind, text: node.getText(sf), spec: specs.get(start) ?? null })
      return
    }
    for (const child of children) visit(child)
  }
  visit(sf)
  return out
}

function titles(sf) {
  const out = []
  const rootName = (expr) => {
    let at = expr
    while (ts.isPropertyAccessExpression(at) || ts.isCallExpression(at))
      at = ts.isCallExpression(at) ? at.expression : at.expression
    return ts.isIdentifier(at) ? at.text : null
  }
  const visit = (node) => {
    if (ts.isCallExpression(node) && TITLE_CALLS.has(rootName(node.expression) ?? '')) {
      const [first] = node.arguments
      if (first && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)))
        out.push(first.text)
      else if (first && ts.isTemplateExpression(first)) out.push(first.getText(sf))
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

function resolveIn(files, from, spec) {
  if (!spec.startsWith('.')) return { package: spec }
  const q = spec.indexOf('?')
  const bare = q >= 0 ? spec.slice(0, q) : spec
  const query = q >= 0 ? spec.slice(q) : ''
  const base = posix.normalize(posix.join(posix.dirname(from), bare))
  if (q >= 0) return files.has(base) ? { file: base, query } : { missing: spec }
  for (const suffix of CANDIDATES)
    if (files.has(base + suffix)) return { file: base + suffix, query }
  return { missing: spec }
}

// ── 판정 ────────────────────────────────────────────────────────────────────────────
const failures = []
const reviews = []
let mainMoves = 0
let pairCount = 0
let checkedSources = 0

for (const unit of units()) {
  const rows = nameStatus(unit.from, unit.to)
  if (rows.length === 0) continue
  const fail = (msg) => failures.push(`[${unit.label}] ${msg}`)
  const added = rows.filter((r) => r.status === 'A').map((r) => r.path)
  const deleted = rows.filter((r) => r.status === 'D').map((r) => r.path)
  const modified = rows.filter((r) => r.status === 'M' || r.status === 'T').map((r) => r.path)
  for (const r of rows)
    if (!'ADMT'.includes(r.status)) fail(`모르는 변경 상태 ${r.status}: ${r.path}`)

  const byKey = new Map()
  for (const path of added)
    byKey.set(familyKey(path), [...(byKey.get(familyKey(path)) ?? []), path])
  const pairs = new Map()
  for (const path of deleted) {
    const candidates = byKey.get(familyKey(path)) ?? []
    if (candidates.length === 1) {
      pairs.set(path, candidates[0])
      byKey.delete(familyKey(path))
    } else if (candidates.length > 1) fail(`짝이 둘 이상이다: ${path} → ${candidates.join(', ')}`)
    else if (!path.endsWith('.md')) fail(`짝 없는 삭제: ${path}`)
  }
  for (const list of byKey.values())
    for (const path of list)
      if (!path.endsWith('.md') && !protectedTargets.has(path)) fail(`짝 없는 추가: ${path}`)

  const before = treeFiles(unit.from)
  const after = treeFiles(unit.to)
  const compare = [...pairs].concat(modified.map((p) => [p, p])).filter(([p]) => !p.endsWith('.md'))
  pairCount += pairs.size
  for (const [from, to] of pairs)
    if (/^app\/src\/main\//.test(from) && /^app\/src\/(agent|data|node)\//.test(to)) mainMoves++
  const oldBlobs = readBlobs(
    unit.from,
    compare.map(([p]) => p)
  )
  const newBlobs = readBlobs(
    unit.to,
    compare.map(([, p]) => p)
  )
  for (const [from, to] of compare) {
    const a = oldBlobs.get(from)
    const b = newBlobs.get(to)
    if (!SOURCE.test(from)) {
      const norm = (buf) => buf.toString('latin1').replace(/\r\n/g, '\n')
      if (norm(a) !== norm(b)) fail(`소스 아닌 파일 내용이 다르다: ${from} → ${to}`)
      continue
    }
    checkedSources++
    const sa = parse(from, a.toString('utf8'))
    const sb = parse(to, b.toString('utf8'))
    if (TEST.test(from)) {
      const ta = titles(sa)
      const tb = titles(sb)
      if (JSON.stringify(ta) !== JSON.stringify(tb))
        fail(`시험 제목 목록이 다르다: ${from} → ${to}`)
      const ka = tokens(sa)
        .filter((t) => t.spec === null)
        .map((t) => t.text)
      const kb = tokens(sb)
        .filter((t) => t.spec === null)
        .map((t) => t.text)
      if (ka.join('\u0000') !== kb.join('\u0000')) reviews.push(`${to}: 지정자 밖 토큰 변화`)
      continue
    }
    const ka = tokens(sa)
    const kb = tokens(sb)
    if (ka.length !== kb.length) {
      fail(`토큰 수가 다르다: ${from} (${ka.length}) → ${to} (${kb.length})`)
      continue
    }
    for (let i = 0; i < ka.length; i++) {
      const x = ka[i]
      const y = kb[i]
      if (x.kind !== y.kind || (x.spec === null) !== (y.spec === null)) {
        fail(`토큰이 다르다: ${from} → ${to} · \`${x.text}\` → \`${y.text}\``)
        break
      }
      if (x.spec === null) {
        if (x.text !== y.text) {
          fail(`지정자 밖 토큰이 다르다: ${from} → ${to} · \`${x.text}\` → \`${y.text}\``)
          break
        }
        continue
      }
      const ra = resolveIn(before, from, x.spec)
      const rb = resolveIn(after, to, y.spec)
      if (ra.package !== undefined || rb.package !== undefined) {
        if (x.spec !== y.spec) fail(`패키지 지정자가 바뀌었다: ${to} · ${x.spec} → ${y.spec}`)
        continue
      }
      if (ra.missing) {
        fail(`옛 트리에서 풀리지 않는 지정자: ${from} · ${x.spec}`)
        continue
      }
      if (rb.missing) {
        fail(`새 트리에서 풀리지 않는 지정자: ${to} · ${y.spec}`)
        continue
      }
      const moved = pairs.get(ra.file) ?? ra.file
      if (moved !== rb.file || ra.query !== rb.query)
        fail(`지정자가 다른 대상을 가리킨다: ${to} · ${y.spec} (${rb.file}) ≠ ${moved}`)
    }
  }
}

if (mainMoves === 0) failures.push('`src/main` → `src/{agent,data,node}` 이동이 없다')
for (const r of reviews) console.log(`검토: ${r}`)
console.log(
  `move-only: 짝 ${pairCount} · main 이동 ${mainMoves} · 소스 대조 ${checkedSources} · 위반 ${failures.length}`
)
for (const f of failures.slice(0, 200)) console.log(`  위반: ${f}`)
process.exit(failures.length === 0 ? 0 : 1)

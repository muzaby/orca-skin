// 0340 AT-01 — 실행 주체 배치 (plan §7 AC1·AC2·AC3 · §10 배치 규칙 P1~P5 · 시험 배치 Q1~Q3).
//
// 가드 `check-ui-thread.mjs` (m) 과 같은 규칙을 다른 코드로 다시 센다 — 가드가 놓친 import 형태나
// 잘못된 결합이 "위반 0건" 으로 숨지 않게 한다. 판정 대상은 실제 트리(`app/src`)다.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, posix, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { before, describe, it } from 'node:test'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const ts = createRequire(import.meta.url)('typescript')

/** 실행 주체의 진입점 (D-004 A안). */
const ENTRIES = {
  main: 'src/main/index.ts',
  agent: 'src/agent/app/agent-host/entry.ts',
  data: 'src/data/app/data-host/entry.ts',
  preload: 'src/preload/index.ts',
  renderer: 'src/renderer/src/main.tsx'
}
const SUBJECT_ROOTS = ['main', 'agent', 'data', 'node']
const NODE_SIDE = new Set(SUBJECT_ROOTS)
const WEB = new Set(['renderer', 'preload'])
const TEST = /\.(test|testfixture|testlib|testHarness)\.[cm]?[jt]sx?$/
const SOURCE = /\.(ts|tsx|mts)$/
const MOCKS = new Set(['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'])
/** 미도달 등록의 종류 → 위치 (P4). */
const KIND_SUBJECT = { 'fork-extension': 'data', staged: 'agent', tooling: 'node' }

const toPosix = (path) => path.split(sep).join('/')

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(toPosix(relative(APP, full)))
  }
  return out
}

/** 위치가 말하는 실행 주체 — `src/<주체>/…` · renderer · preload. 그 밖은 null. */
function rootOf(file) {
  const m = /^src\/(main|agent|data|node|shared)\//.exec(file)
  if (m) return m[1]
  if (file.startsWith('src/renderer/')) return 'renderer'
  if (file.startsWith('src/preload/')) return 'preload'
  return null
}

/** 결합 (P2) — 같으면 그대로 · 서로 다른 node 쪽 둘은 node · 창 쪽이 섞이면 shared. */
function join2(a, b) {
  if (!a) return b
  if (!b) return a
  if (a === b) return a
  return NODE_SIDE.has(a) && NODE_SIDE.has(b) ? 'node' : 'shared'
}

/**
 * 모듈 참조 — 정적 import · export-from · import-equals · 동적 `import()` · `require()` · `vi.mock` 류 ·
 * 타입 위치 `import('…')` · `new URL(상대, import.meta.url)`. 지정자가 리터럴이 아니면 `spec: null`.
 */
function referencesOf(file, text) {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
  const out = []
  const add = (node, type) =>
    out.push({ spec: node && ts.isStringLiteralLike(node) ? node.text : null, type })
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause
      const named = clause?.namedBindings
      const type =
        !!clause &&
        (clause.isTypeOnly ||
          (!clause.name &&
            !!named &&
            ts.isNamedImports(named) &&
            named.elements.length > 0 &&
            named.elements.every((el) => el.isTypeOnly)))
      add(node.moduleSpecifier, type)
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const named = node.exportClause
      const type =
        node.isTypeOnly ||
        (!!named && ts.isNamedExports(named) && named.elements.every((el) => el.isTypeOnly))
      add(node.moduleSpecifier, type)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      add(node.moduleReference.expression, node.isTypeOnly)
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression
      const isImport = callee.kind === ts.SyntaxKind.ImportKeyword
      const isRequire = ts.isIdentifier(callee) && callee.text === 'require'
      const isViMock =
        ts.isPropertyAccessExpression(callee) &&
        ts.isIdentifier(callee.expression) &&
        callee.expression.text === 'vi' &&
        MOCKS.has(callee.name.text) &&
        callee.arguments === undefined &&
        node.arguments[0] &&
        ts.isStringLiteralLike(node.arguments[0])
      if (isImport || isRequire || isViMock) add(node.arguments[0], false)
    } else if (ts.isImportTypeNode(node)) {
      const arg = node.argument
      if (ts.isLiteralTypeNode(arg)) add(arg.literal, true)
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression)) {
      const [first, second] = node.arguments ?? []
      if (
        node.expression.text === 'URL' &&
        first &&
        ts.isStringLiteralLike(first) &&
        first.text.startsWith('.') &&
        second?.getText(sf) === 'import.meta.url'
      )
        add(first, false)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

const isFile = (path) => existsSync(join(APP, path)) && statSync(join(APP, path)).isFile()

/** 상대 지정자를 `app` 기준 경로로 푼다. 소스면 `file`, 그 밖의 파일이면 `asset`, 없으면 `missing`. */
function resolve(from, spec) {
  if (!spec.startsWith('.')) return { package: spec }
  const query = spec.indexOf('?')
  const bare = query >= 0 ? spec.slice(0, query) : spec
  const base = posix.normalize(posix.join(posix.dirname(from), bare))
  if (query >= 0) return isFile(base) ? { asset: base } : { missing: base }
  if (isFile(base))
    return SOURCE.test(base) && !base.endsWith('.d.ts') ? { file: base } : { asset: base }
  for (const ext of ['.ts', '.tsx', '.mts', '.js', '.mjs'])
    if (isFile(base + ext)) return { file: base + ext }
  for (const index of ['/index.ts', '/index.tsx', '/index.js'])
    if (isFile(base + index)) return { file: base + index }
  if (isFile(`${base}.d.ts`)) return { asset: `${base}.d.ts` }
  return { missing: base }
}

/** 시험 파일의 가족 — `main` 가족(`src/<주체>/<나머지>`) · `shared` 가족(옛 `src/shared/<나머지>`). */
function familyOf(file) {
  const m = /^src\/(main|agent|data|node)\/(.*)$/.exec(file)
  if (m) return m[2].startsWith('shared/') ? ['shared', m[2].slice(7)] : ['main', m[2]]
  if (file.startsWith('src/shared/')) return ['shared', file.slice('src/shared/'.length)]
  return null
}

function familyCandidates(family, rest) {
  if (family === 'main') return SUBJECT_ROOTS.map((root) => [root, `src/${root}/${rest}`])
  return [
    ...SUBJECT_ROOTS.map((root) => [root, `src/${root}/shared/${rest}`]),
    ['shared', `src/shared/${rest}`],
    ['renderer', `src/renderer/src/shared/${rest}`]
  ]
}

/** 배치 판정 (plan §10 P1~P5 · Q1~Q3). `registry` 는 `ALLOWED.m.unreached`. */
function census(registry) {
  const sources = walk(join(APP, 'src')).filter((f) => SOURCE.test(f) && !f.endsWith('.d.ts'))
  const prod = sources.filter((f) => !TEST.test(f) && rootOf(f))
  const prodSet = new Set(prod)
  const texts = new Map(sources.map((f) => [f, readFileSync(join(APP, f), 'utf8')]))
  const edges = new Map()
  const unresolved = []
  for (const f of prod) {
    const list = []
    const checked = !WEB.has(rootOf(f))
    for (const ref of referencesOf(f, texts.get(f))) {
      if (ref.spec === null) {
        if (checked) unresolved.push(`${f}: 리터럴이 아닌 지정자`)
        continue
      }
      const res = resolve(f, ref.spec)
      if (res.missing) {
        if (checked) unresolved.push(`${f}: ${ref.spec}`)
        continue
      }
      if (res.file && prodSet.has(res.file)) list.push({ to: res.file, type: ref.type })
    }
    edges.set(f, list)
  }
  // P1 — 진입점에서 값 참조로 닿는 실행 주체.
  const reach = {}
  for (const [host, entry] of Object.entries(ENTRIES)) {
    const seen = new Set()
    const stack = prodSet.has(entry) ? [entry] : []
    while (stack.length > 0) {
      const f = stack.pop()
      if (seen.has(f)) continue
      seen.add(f)
      for (const e of edges.get(f)) if (!e.type) stack.push(e.to)
    }
    reach[host] = seen
  }
  const importers = new Map(prod.map((f) => [f, []]))
  for (const f of prod)
    for (const e of edges.get(f)) importers.get(e.to).push({ from: f, type: e.type })

  const place = (assigned) => {
    const subject = new Map()
    for (const f of prod) {
      const root = rootOf(f)
      if (WEB.has(root)) {
        subject.set(f, root)
        continue
      }
      let base = null
      for (const host of Object.keys(ENTRIES)) if (reach[host].has(f)) base = join2(base, host)
      if (base && importers.get(f).some((i) => i.type && WEB.has(rootOf(i.from))))
        base = join2(base, 'shared')
      if (!base && assigned.has(f)) base = assigned.get(f)
      if (base) subject.set(f, base)
    }
    // P3 — 값 참조를 따라 결합을 내린다.
    for (let changed = true; changed;) {
      changed = false
      for (const f of prod) {
        const from = subject.get(f)
        if (!from) continue
        for (const e of edges.get(f)) {
          if (e.type || WEB.has(rootOf(e.to))) continue
          const before = subject.get(e.to)
          const next = join2(from, before)
          if (next !== before) {
            subject.set(e.to, next)
            changed = true
          }
        }
      }
    }
    // P5 — 값으로 닿지 않는 파일은 참조하는 파일들의 결합.
    const typed = new Map()
    for (let changed = true; changed;) {
      changed = false
      for (const f of prod) {
        if (subject.has(f)) continue
        let next = typed.get(f) ?? null
        for (const i of importers.get(f)) {
          const v = subject.get(i.from) ?? typed.get(i.from)
          if (v) next = join2(next, v)
        }
        if (next && next !== typed.get(f)) {
          typed.set(f, next)
          changed = true
        }
      }
    }
    for (const [f, v] of typed) subject.set(f, v)
    return subject
  }

  // P4 — 미도달 파일은 등록한 종류로만 자리를 얻는다.
  const free = place(new Map())
  const unreached = prod.filter((f) => !free.has(f))
  const assigned = new Map()
  const badRegistry = []
  for (const entry of registry) {
    if (!unreached.includes(entry.file)) badRegistry.push(`${entry.file}: 미도달 파일이 아니다`)
    if (typeof entry.reason !== 'string' || entry.reason.trim() === '')
      badRegistry.push(`${entry.file}: reason 이 비었다`)
    const kindSubject = KIND_SUBJECT[entry.kind]
    if (!kindSubject) badRegistry.push(`${entry.file}: 모르는 kind ${entry.kind}`)
    else assigned.set(entry.file, kindSubject)
  }
  const unregistered = unreached.filter((f) => !assigned.has(f))
  const subject = place(assigned)
  const misplaced = prod
    .filter((f) => !WEB.has(rootOf(f)) && subject.has(f) && subject.get(f) !== rootOf(f))
    .map((f) => `${f} → ${subject.get(f)}`)

  // Q1~Q3 — 시험 지원 파일의 자리와 상대·vi.mock 참조 해석.
  const testsMisplaced = []
  const unresolvedTests = []
  for (const t of sources.filter((f) => TEST.test(f))) {
    const refs = referencesOf(t, texts.get(t))
    const webTest = WEB.has(rootOf(t))
    for (const ref of refs) {
      if (!ref.spec || !ref.spec.startsWith('.')) continue
      const query = ref.spec.indexOf('?')
      const bare = query >= 0 ? ref.spec.slice(0, query) : ref.spec
      const base = posix.normalize(posix.join(posix.dirname(t), bare))
      if (webTest && base.startsWith('src/renderer/')) continue
      const res = resolve(t, ref.spec)
      if (res.missing && !existsSync(join(APP, base))) unresolvedTests.push(`${t}: ${ref.spec}`)
    }
    if (!familyOf(t)) continue
    const [family, rest] = familyOf(t)
    const restDir = posix.dirname(rest)
    const parts = posix.basename(t).replace(TEST, '').split('.')
    let expected = null
    stem: for (let n = parts.length; n >= 1; n--) {
      for (const ext of ['.ts', '.tsx']) {
        const name = `${parts.slice(0, n).join('.')}${ext}`
        const restFile = restDir === '.' ? name : `${restDir}/${name}`
        for (const [root, path] of familyCandidates(family, restFile)) {
          if (prodSet.has(path)) {
            expected = root
            break stem
          }
        }
      }
    }
    if (expected === null) {
      const dir = posix.dirname(t)
      if (prod.some((f) => posix.dirname(f) === dir)) continue
      const roots = refs
        .map((ref) => (ref.spec === null ? null : resolve(t, ref.spec)))
        .filter((res) => res?.file && prodSet.has(res.file))
        .map((res) => rootOf(res.file))
      const specific = roots.filter((r) => NODE_SIDE.has(r) && r !== 'node')
      if (specific.length > 0) expected = specific.reduce(join2, null)
      else if (family === 'main') expected = 'node'
      else expected = roots.reduce(join2, null) ?? 'shared'
    }
    if (rootOf(t) !== expected) testsMisplaced.push(`${t} → ${expected}`)
  }
  return {
    prod,
    subject,
    misplaced,
    unregistered,
    badRegistry,
    unresolved,
    testsMisplaced,
    unresolvedTests
  }
}

let result
let registry
before(async () => {
  const rules = await import(pathToFileURL(join(APP, 'scripts/ui-thread-rules.mjs')).href)
  registry = rules.ALLOWED?.m?.unreached
  assert.ok(Array.isArray(registry), '`ALLOWED.m.unreached` 등록 표가 있다')
  result = census(registry)
})

describe('AT-01 실행 주체 배치', () => {
  it('다섯 진입점이 정해진 자리에 있다', () => {
    for (const entry of Object.values(ENTRIES)) assert.ok(isFile(entry), entry)
  })

  it('네 실행 주체 디렉토리마다 그 주체로 판정된 프로덕션 파일이 있다', () => {
    for (const root of SUBJECT_ROOTS) {
      const count = result.prod.filter((f) => rootOf(f) === root && result.subject.get(f) === root)
      assert.ok(count.length > 0, `src/${root}`)
    }
  })

  it('프로덕션 파일은 판정된 실행 주체의 디렉토리에 있다', () => {
    assert.deepEqual(result.misplaced, [])
  })

  it('진입점에서 닿지 않는 파일은 모두 종류와 사유를 등록했고, 등록은 미도달 파일만 가리킨다', () => {
    assert.deepEqual(result.unregistered, [])
    assert.deepEqual(result.badRegistry, [])
    assert.ok(registry.length > 0, '포크 확장 · 도구 파일이 등록돼 있다')
  })

  it('node 쪽 프로덕션 파일의 상대 참조는 모두 실제 파일로 풀린다', () => {
    assert.deepEqual(result.unresolved, [])
  })

  it('시험 지원 파일은 대상 프로덕션 파일 · 이웃 · 참조 대상의 실행 주체 자리에 있고 상대·mock 참조가 풀린다', () => {
    assert.deepEqual(result.testsMisplaced, [])
    assert.deepEqual(result.unresolvedTests, [])
  })

  it('실행 주체마다 작업 가이드가 있고 CLAUDE.md 는 AGENTS.md 를 가져오는 한 줄이다', () => {
    for (const root of SUBJECT_ROOTS) {
      assert.ok(isFile(`src/${root}/AGENTS.md`), `src/${root}/AGENTS.md`)
      assert.equal(readFileSync(join(APP, `src/${root}/CLAUDE.md`), 'utf8'), '@AGENTS.md\n')
    }
  })
})

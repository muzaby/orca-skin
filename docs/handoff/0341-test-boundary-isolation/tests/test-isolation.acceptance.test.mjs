// 0341 AT-01 — 실행 주체별 시험 독립 (보호 시험 · 사본 = 원본, docs 경로에서 `node --test` 로 실행).
//
// 사용자가 관측하는 결과: app/src 의 시험은 자기 실행 주체 경계 안에서만 돌고(정적 규칙 (n) 통과),
// 처분표(evidence/disposition.tsv)의 109 파일이 정해진 자리로 갔고, 원래 시험 제목이 하나도 사라지지
// 않았고, 주체 사이 계약은 공용 영역의 계약 표본(evidence/contracts.tsv)을 양쪽 시험이 함께 쓴다.
// src 밖으로 옮긴 정책·통합 시험도 vitest·타입 검사·시간 예산 가드에서 빠지지 않고, 옮긴 경로를
// 가리키는 낡은 표기(문서·등록 표·다른 handoff 의 보호 시험 대상)가 남지 않는다.
// ΔV1: 처분 대상 시험은 시험 한정 예외 없이 ESLint 레이어 규칙(boundaries/dependencies)을 지킨다.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, extname, join, posix, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, it } from 'node:test'

const HANDOFF = dirname(dirname(fileURLToPath(import.meta.url)))
const REPO = join(HANDOFF, '..', '..', '..')
const APP = join(REPO, 'app')
const ts = createRequire(join(APP, 'package.json'))('typescript')
const { ALLOWED, RULE_IDS, TEST_FILE } = await import(pathToFileURL(join(APP, 'scripts', 'ui-thread-rules.mjs')).href)

const toPosix = (p) => p.split(sep).join('/')
const readTsv = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => line.split('\t'))
const BASE = JSON.parse(readFileSync(join(HANDOFF, 'gate.json'), 'utf8')).base
const KINDS = ['move', 'split', 'fake', 'keep', 'delete', 'policy', 'policy-split', 'e2e']
const SUBJECTS = ['main', 'agent', 'data', 'node', 'preload', 'renderer', 'shared']
const rows = readTsv(join(HANDOFF, 'evidence', 'disposition.tsv')).map(([source, kind, targets]) => ({
  source,
  kind,
  targets: targets === '-' ? [] : targets.split(' ')
}))
const contracts = readTsv(join(HANDOFF, 'evidence', 'contracts.tsv')).map(([surface, fixture, subjects]) => ({
  surface,
  fixture,
  subjects: subjects.split(',')
}))
const exists = (rel) => existsSync(join(APP, rel))
const removed = rows.filter((r) => !r.targets.includes(r.source)).map((r) => r.source)
const allTargets = [...new Set(rows.flatMap((r) => r.targets))]
// ΔV1(verify 1 D1) — r1 이 ESLint 레이어 규칙을 어기는 자리로 옮겼다가 처분표 재지정으로 app 계층에 다시 옮긴 대상.
// 이 경로는 남지 않고, 현재 문서·코드·등록 표·워크플로·handoff gate.json 어디도 적지 않는다.
const RETIRED = [
  'src/agent/adapters/claude/adapter.attachments.test.ts',
  'src/agent/infra/git/git-execution.test.ts',
  'src/data/features/extensions/common/skills/scan.native-paths.test.ts',
  'src/data/features/history/paged-recovery.integration.test.ts'
]

function parse(file, text) {
  const kind = /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
}

// ── 시험 제목(it·test 의 첫 인자) ─────────────────────────────────────────────────────
const TEST_FNS = new Set(['it', 'test'])
const MODIFIERS = new Set(['skip', 'only', 'concurrent', 'sequential', 'todo', 'fails', 'shuffle'])
const FACTORIES = new Set(['each', 'for', 'skipIf', 'runIf'])
function isTestCallee(expr) {
  if (ts.isIdentifier(expr)) return TEST_FNS.has(expr.text)
  if (ts.isPropertyAccessExpression(expr)) return MODIFIERS.has(expr.name.text) && isTestCallee(expr.expression)
  if (ts.isCallExpression(expr))
    return (
      ts.isPropertyAccessExpression(expr.expression) &&
      FACTORIES.has(expr.expression.name.text) &&
      isTestCallee(expr.expression.expression)
    )
  return false
}
function leafTitles(file, text) {
  const sf = parse(file, text)
  const titles = new Set()
  const visit = (node) => {
    if (ts.isCallExpression(node) && isTestCallee(node.expression) && node.arguments.length > 0) {
      const arg = node.arguments[0]
      titles.add(ts.isStringLiteralLike(arg) ? arg.text : arg.getText(sf))
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return titles
}

function walk(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'out' || name === 'dist' || name === '.git') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

// 옛 경로 대조의 범위 — app 텍스트 · .github · 현재 문서(이력인 handoff·archive·decisions·etc·spec 제외) · AGENTS.md
function currentTextFiles() {
  const scan = [
    ...walk(join(APP)).filter((f) => /\.(ts|tsx|mts|mjs|cjs|js|json|md|ya?ml)$/.test(f)),
    ...walk(join(REPO, '.github')),
    ...walk(join(REPO, 'docs')).filter((f) => {
      const rel = toPosix(relative(join(REPO, 'docs'), f))
      return /\.md$/.test(rel) && !/^(handoff|archive|decisions|etc|spec)\//.test(rel)
    }),
    ...walk(REPO).filter((f) => /(^|[\\/])AGENTS\.md$/.test(f) && !/[\\/]docs[\\/](handoff|archive)[\\/]/.test(f))
  ]
  return [...new Set(scan)]
}

describe('처분표 — 109 파일이 정해진 자리로 갔다', () => {
  it('처분표는 109행이고 처분 종류는 정해진 여덟 가지다', () => {
    assert.equal(rows.length, 109)
    for (const r of rows) assert.ok(KINDS.includes(r.kind), `${r.source}: ${r.kind}`)
  })

  it('행마다 대상이 있고 옮긴·지운 원본은 없다', () => {
    const problems = []
    for (const r of rows) {
      for (const target of r.targets) if (!exists(target)) problems.push(`대상 없음: ${target} (${r.source})`)
      if (!r.targets.includes(r.source) && exists(r.source)) problems.push(`원본이 남음: ${r.source} (${r.kind})`)
      if (r.kind === 'delete' && r.targets.length) problems.push(`delete 에 대상: ${r.source}`)
      if (r.kind !== 'delete' && !r.targets.length) problems.push(`대상 칸이 빔: ${r.source}`)
      if (r.kind === 'keep' && (r.targets.length !== 1 || r.targets[0] !== r.source)) problems.push(`keep 는 제자리다: ${r.source}`)
      // fake = 교차 협력자를 가짜 포트로 바꾼 한 파일 — 자리는 시험 대상 모듈의 주체를 따른다(0340 배치 Q 규칙)
      if (r.kind === 'fake' && r.targets.length !== 1) problems.push(`fake 는 대상 하나다: ${r.source}`)
      if (r.kind === 'policy' && !r.targets.every((t) => t.startsWith('scripts/policy/'))) problems.push(`policy 자리: ${r.source}`)
      if (r.kind === 'e2e' && !r.targets.every((t) => t.startsWith('scripts/e2e/'))) problems.push(`e2e 자리: ${r.source}`)
      if (r.kind === 'policy-split' && !r.targets.some((t) => t.startsWith('scripts/policy/'))) problems.push(`policy-split 자리: ${r.source}`)
      for (const target of r.targets)
        if (!target.startsWith('scripts/') && !SUBJECTS.some((s) => target.startsWith(`src/${s}/`)))
          problems.push(`실행 주체 밖 대상: ${target}`)
    }
    assert.deepEqual(problems, [])
  })

  it('원래 시험 제목은 대상 파일들 어딘가에 모두 남아 있다', () => {
    const problems = []
    for (const r of rows) {
      if (r.kind === 'delete') continue
      const before = leafTitles(r.source, execFileSync('git', ['-C', REPO, 'show', `${BASE}:app/${r.source}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
      const now = new Set()
      for (const target of r.targets) {
        if (!exists(target)) continue
        for (const title of leafTitles(target, readFileSync(join(APP, target), 'utf8'))) now.add(title)
      }
      for (const title of before) if (!now.has(title)) problems.push(`${r.source} → 사라진 제목: ${title}`)
    }
    assert.deepEqual(problems, [])
  })
})

describe('등록 표 — src 밖 정책·통합 시험은 처분표가 정한 것뿐이다', () => {
  it('ALLOWED.n.policy · ALLOWED.n.e2e = 처분표의 scripts/policy · scripts/e2e 대상', () => {
    const policy = allTargets.filter((t) => t.startsWith('scripts/policy/')).sort()
    const e2e = allTargets.filter((t) => t.startsWith('scripts/e2e/')).sort()
    assert.deepEqual(ALLOWED.n.policy.map((e) => e.file).sort(), policy)
    assert.deepEqual(ALLOWED.n.e2e.map((e) => e.file).sort(), e2e)
  })
})

describe('계약 표본 — 주체 사이 계약은 양쪽 시험이 같은 표본을 쓴다', () => {
  const testFiles = walk(join(APP, 'src'))
    .map((full) => toPosix(relative(APP, full)))
    .filter((file) => TEST_FILE.test(file))

  it('계약 표본은 20개이고 공용 영역의 import 없는 시험 지원 파일이다', () => {
    assert.equal(contracts.length, 20)
    const problems = []
    for (const c of contracts) {
      const hostOnly = c.subjects.every((s) => ['main', 'agent', 'data', 'node'].includes(s))
      // 가장 낮은 공용 경계: 노드 쪽끼리는 src/node/shared, 창이 끼면 src/shared — 제품 파일 옆(0340 배치 Q 규칙)
      const expected = `${hostOnly ? 'src/node/shared/' : 'src/shared/'}contract-${c.surface}.testfixture.ts`
      if (c.fixture !== expected) problems.push(`${c.surface}: 자리는 ${expected}`)
      if (!exists(c.fixture)) {
        problems.push(`${c.surface}: 표본 없음 ${c.fixture}`)
        continue
      }
      const sf = parse(c.fixture, readFileSync(join(APP, c.fixture), 'utf8'))
      const visit = (node) => {
        const isImportCall =
          ts.isCallExpression(node) &&
          (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
            (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
        if (
          ts.isImportDeclaration(node) ||
          ts.isImportEqualsDeclaration(node) ||
          (ts.isExportDeclaration(node) && node.moduleSpecifier) ||
          isImportCall
        )
          problems.push(`${c.surface}: 표본이 다른 모듈을 참조한다 — ${node.getText(sf).slice(0, 80)}`)
        ts.forEachChild(node, visit)
      }
      visit(sf)
    }
    assert.deepEqual(problems, [])
  })

  it('표본마다 계약 양쪽 주체의 시험이 그 표본을 import 한다', () => {
    const problems = []
    for (const c of contracts) {
      const stem = c.fixture.replace(/\.ts$/, '')
      const base = posix.basename(stem)
      for (const subject of c.subjects) {
        const users = testFiles.filter((file) => {
          if (!file.startsWith(`src/${subject}/`) || file === c.fixture) return false
          const text = readFileSync(join(APP, file), 'utf8')
          if (!text.includes(base)) return false
          return parse(file, text).statements.some(
            (st) =>
              (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) &&
              st.moduleSpecifier &&
              ts.isStringLiteralLike(st.moduleSpecifier) &&
              st.moduleSpecifier.text.startsWith('.') &&
              posix.normalize(posix.join(posix.dirname(file), st.moduleSpecifier.text)).replace(/\.(ts|js|mjs)$/, '') === stem
          )
        })
        if (!users.length) problems.push(`${c.surface}: ${subject} 쪽 시험이 ${c.fixture} 를 쓰지 않는다`)
      }
    }
    assert.deepEqual(problems, [])
  })
})

describe('가드 — 정적 규칙 (n) 과 기존 시험 위생 가드가 옮긴 시험을 덮는다', () => {
  it('node scripts/check-ui-thread.mjs 가 실제 트리에서 통과한다(규칙 (n) 포함)', () => {
    assert.ok(RULE_IDS.includes('n'), '규칙 표에 (n) 이 있다')
    const run = spawnSync(process.execPath, ['scripts/check-ui-thread.mjs'], { cwd: APP, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`)
  })

  it('vitest 가 처분표의 모든 시험 파일을 수집하고 e2e 시험은 io 풀에서 돈다', () => {
    const run = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'list', '--filesOnly', '--json'], {
      cwd: APP,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024
    })
    assert.equal(run.status, 0, run.stderr)
    const listed = new Map(JSON.parse(run.stdout).map((e) => [toPosix(relative(APP, e.file)), e.projectName]))
    const problems = []
    for (const target of allTargets.filter((t) => /\.test\.tsx?$/.test(t))) {
      if (!listed.has(target)) problems.push(`수집되지 않음: ${target}`)
      else if (target.startsWith('scripts/e2e/') && listed.get(target) !== 'io') problems.push(`io 풀 아님: ${target}`)
    }
    assert.deepEqual(problems, [])
  })

  it('타입 검사(tsconfig.test.json)가 src 밖으로 옮긴 시험을 포함한다', () => {
    const out = execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json', '--listFilesOnly'], {
      cwd: APP,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024
    })
    const listed = new Set(out.split('\n').map((line) => toPosix(line.trim())))
    const missing = allTargets
      .filter((t) => t.startsWith('scripts/'))
      .filter((t) => ![...listed].some((full) => full.endsWith(`/app/${t}`)))
    assert.deepEqual(missing, [])
  })

  it('시험 시간 예산 가드가 scripts/policy 의 시험도 검사한다', () => {
    const name = `__0341_budget_probe_${randomBytes(4).toString('hex')}__.test.ts`
    const probe = join(APP, 'scripts', 'policy', name)
    writeFileSync(
      probe,
      "import { it } from 'vitest'\nit('waits', async () => {\n  await new Promise((resolve) => setTimeout(resolve, 5_000))\n})\n"
    )
    try {
      const run = spawnSync(process.execPath, ['scripts/check-test-budgets.mjs'], { cwd: APP, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      assert.notEqual(run.status, 0, '예산 위반 probe 가 통과했다')
      assert.ok(`${run.stdout}\n${run.stderr}`.includes(name), `${run.stdout}\n${run.stderr}`)
    } finally {
      rmSync(probe, { force: true })
    }
  })
})

describe('레이어 규칙 — 처분 대상 시험은 ESLint 레이어 규칙을 예외 없이 지킨다 (ΔV1 · AC11)', () => {
  const { ESLint } = createRequire(join(APP, 'package.json'))('eslint')
  const RULE = 'boundaries/dependencies'
  const srcTargets = allTargets.filter((t) => t.startsWith('src/'))
  const ruleOf = (config) => config?.rules?.[RULE]
  const severityOf = (entry) => (Array.isArray(entry) ? entry[0] : entry)

  it('src 안 처분 대상마다 boundaries/dependencies 가 error 이고 같은 폴더 제품 파일과 같은 설정이다 — 시험 한정 override 가 없다', async () => {
    assert.ok(srcTargets.length > 0, '처분표에 src 안 대상이 없다')
    const eslint = new ESLint({ cwd: APP })
    const problems = []
    for (const target of srcTargets) {
      const actual = ruleOf(await eslint.calculateConfigForFile(join(APP, target)))
      // 같은 폴더의 제품 파일 자리(시험 이름이 아닌 경로) — 그 폴더의 제품 코드가 받는 레이어 설정
      const sibling = join(APP, posix.dirname(target), `__0341_layer_probe__${extname(target)}`)
      const expected = ruleOf(await eslint.calculateConfigForFile(sibling))
      if (severityOf(actual) !== 2 && severityOf(actual) !== 'error') problems.push(`${target}: 심각도 ${JSON.stringify(severityOf(actual))}`)
      else if (JSON.stringify(actual) !== JSON.stringify(expected)) problems.push(`${target}: 같은 폴더 제품 파일과 설정이 다르다`)
    }
    assert.deepEqual(problems, [])
  })

  it('인라인 주석을 무시한 검사에서 src 안 처분 대상의 boundaries/dependencies 위반이 0이다', async () => {
    const present = srcTargets.filter(exists)
    const eslint = new ESLint({ cwd: APP, allowInlineConfig: false, ruleFilter: ({ ruleId }) => ruleId === RULE })
    const results = await eslint.lintFiles(present.map((t) => join(APP, t)))
    const linted = new Set(results.map((r) => toPosix(relative(APP, r.filePath))))
    const problems = present.filter((t) => !linted.has(t)).map((t) => `검사되지 않음: ${t}`)
    for (const r of results)
      for (const m of r.messages)
        problems.push(`${toPosix(relative(APP, r.filePath))}:${m.line ?? 0} ${m.ruleId ?? '설정·구문'} — ${m.message}`)
    assert.deepEqual(problems, [])
  })
})

describe('낡은 표기 — 옮긴·지운 경로를 가리키는 곳이 없다', () => {
  it('문서·코드·등록 표·워크플로가 옛 경로를 적지 않는다', () => {
    const files = currentTextFiles()
    // 옛 경로의 두 표기: src 기준(`node/app/x.test.ts` — `src/node/app/…`·src 기준 등록 표)과
    // 주체 기준(`app/x.test.ts` — 하위 가이드의 단독 표기). 다른 경로의 일부인 일치는 세지 않는다.
    const forms = removed.map((source) => {
      const subject = source.split('/')[1]
      const rest = source.slice(`src/${subject}/`.length)
      const row = rows.find((r) => r.source === source)
      const newRests = row.targets.filter((t) => t.startsWith('src/')).map((t) => t.split('/').slice(2).join('/'))
      return { fromSrc: `${subject}/${rest}`, rest, bare: rest.includes('/') && !newRests.includes(rest) }
    })
    const PATH_CHAR = /[\w.-]$/
    const indexes = (text, needle) => {
      const out = []
      for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + 1)) out.push(at)
      return out
    }
    const problems = []
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      const where = toPosix(relative(REPO, file))
      for (const f of forms) {
        for (const at of indexes(text, f.fromSrc)) {
          const before = text.slice(Math.max(0, at - 64), at)
          // `src/` 바로 뒤의 일치만 옛 경로다 — `renderer/src/shared/…` 는 다른 파일이다
          const segments = before.slice(0, -1).split(/[^\w.-]/)
          const [last, prev] = [segments.at(-1), segments.at(-2)]
          const standalone = before.endsWith('/') ? last === 'src' && prev !== 'renderer' : !PATH_CHAR.test(before)
          if (standalone) problems.push(`${where}: ${f.fromSrc}`)
        }
        if (!f.bare) continue
        for (const at of indexes(text, f.rest)) {
          const before = text.slice(Math.max(0, at - 64), at)
          if (!before.endsWith('/') && !PATH_CHAR.test(before)) problems.push(`${where}: ${f.rest}`)
        }
      }
    }
    assert.deepEqual([...new Set(problems)], [])
  })

  it('handoff 의 보호 시험 대상·pair 시험이 옛 경로를 가리키지 않고, 옮긴 사본은 원본과 같다', () => {
    const problems = []
    const handoffRoot = join(REPO, 'docs', 'handoff')
    for (const name of readdirSync(handoffRoot)) {
      const gateFile = join(handoffRoot, name, 'gate.json')
      if (!existsSync(gateFile)) continue
      const gate = JSON.parse(readFileSync(gateFile, 'utf8'))
      const cwd = gate.cwd ?? 'app'
      for (const p of gate.protectedTests ?? []) {
        const rel = toPosix(p.target).replace(/^app\//, '')
        if (removed.includes(rel)) problems.push(`${name}: 보호 시험 대상이 옛 경로 ${p.target}`)
        if (allTargets.includes(rel)) {
          const norm = (f) => readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n')
          if (!existsSync(join(REPO, p.target))) problems.push(`${name}: 사본 없음 ${p.target}`)
          else if (norm(p.source) !== norm(p.target)) problems.push(`${name}: 사본이 원본과 다르다 ${p.target}`)
        }
      }
      for (const pair of gate.pairs ?? [])
        for (const test of pair.tests ?? []) {
          const rel = toPosix(posix.join(cwd, test)).replace(/^app\//, '')
          if (removed.includes(rel)) problems.push(`${name}: pair ${pair.id} 시험이 옛 경로 ${test}`)
        }
    }
    assert.deepEqual(problems, [])
  })

  it('다시 옮긴 r1 대상(RETIRED)은 없고, 현재 문서·코드·등록 표·워크플로·handoff gate.json 이 그 경로를 적지 않는다 (ΔV1)', () => {
    const problems = RETIRED.filter(exists).map((path) => `남은 파일: ${path}`)
    const handoffRoot = join(REPO, 'docs', 'handoff')
    const gates = readdirSync(handoffRoot)
      .map((name) => join(handoffRoot, name, 'gate.json'))
      .filter((file) => existsSync(file))
    for (const file of [...currentTextFiles(), ...gates]) {
      const text = readFileSync(file, 'utf8')
      // 주체 기준 표기(`agent/…`) — `src/…`·cwd 기준 pair 시험·명령·설정 파일 목록을 함께 잡는다
      for (const path of RETIRED)
        if (text.includes(path.slice('src/'.length))) problems.push(`${toPosix(relative(REPO, file))}: ${path}`)
    }
    assert.deepEqual(problems, [])
  })
})

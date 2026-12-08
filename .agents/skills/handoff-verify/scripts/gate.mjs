#!/usr/bin/env node
// gate.mjs — handoff 고유 게이트. verify의 판정 값은 이 출력에서만 나온다(review round 63, 2026-12-04 사용자 결정).
//
// 입력: docs/handoff/<NNNN-slug>/gate.json — 설계 턴이 쓴다(형식은 아래 GATE_SCHEMA 주석과 plan.template.md §19).
// 출력: <handoff>/evidence/gate/<label>.json · <label>.md, 종료 코드 0 PASS · 1 FAIL · 2 입력 오류.
// 단계:
//   ① 보호 시험 — gate.json protectedTests의 원본(handoff 디렉토리)과 사본(app 위치)이 같은지, 사본이 pair에서 실행되는지
//   ② pair 시험 — V pair마다 시험을 돌린다(UT → IT → ST → AT 순서로 보고)
//   ③ 변이 — 각 oracle을 변이 없이 먼저 돌려 통과를 확인한 뒤(깨진 oracle은 찾은 것), 핵심 자리 ∩ 이번 라운드 변경 줄의 항 변이(term_mutants.mjs) · 등록·인용 변이 ·
//            직전 verify가 red로 본 변이(회귀 확인) · 직전 verify의 핵심 생존 변이(해결 확인)
//   ④ 시간 예산 — 전체(또는 --task) 경과가 budgetSeconds 안인지. 기준 환경은 사용자 PC다.
// 고장은 한 번에 하나만 심는다(mutate.mjs) — 병렬은 oracle 안의 테스트 병렬로만 얻는다.
// 이번 라운드의 기준 커밋 = 직전 verify 결과의 head(없으면 gate.json base). 구현자 실행(--verify 없음)은 기준을 옮기지 않는다.
//
// 사용(저장소 루트):
//   node .agents/skills/handoff-verify/scripts/gate.mjs <NNNN> --label <r3|verify3> [--verify] [--task T1] [--dry-run]
//   --dry-run  시험·변이를 돌리지 않고 실행 계획(시험 명령·변이 수)만 낸다 — 설계 턴의 시간 분배에 쓴다
//
// GATE_SCHEMA (version 1):
//   budgetSeconds  number   이 PC에서 게이트 전체가 끝나야 하는 시간(사용자 결정: 600)
//   base           string   설계 커밋 직전의 HEAD — 첫 라운드 변경 줄의 기준
//   cwd            string   시험을 돌릴 디렉토리(기본 "app")
//   protectedTests [{source, target}]  source = docs/handoff/<slug>/tests/… · target = 저장소 기준 사본 경로
//   pairs          [{id, level: AT|ST|IT|UT, tests: [cwd 기준 경로] | command: "셸 명령", task?}]
//   coreSites      [{id, file(cwd 기준), lines "a-b", cite "AC·Decision 원문", oracle: [cwd 기준 시험] | oracleCommand, task?}]
//   mutants        [{id, file, old, new, occ?, oracle | oracleCommand, reason}]  등록·인용 변이
//   equivalents    [{mutant, reason}]  동치로 입증한 핵심 생존 변이 — verify 체크리스트가 근거를 본다
//   tasks          [{id, title, budgetSeconds}]
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { runCommand, runMutants, summarize } from './mutate.mjs'

const HERE = '.agents/skills/handoff-verify/scripts'
const LEVELS = ['UT', 'IT', 'ST', 'AT']

export class InputError extends Error {}

const slash = (p) => p.replace(/\\/g, '/')
const normalize = (text) => text.replace(/\r\n/g, '\n')

function git(args, { allowFail = false } = {}) {
  const run = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (run.status !== 0 && !allowFail) throw new InputError(`git ${args.slice(0, 3).join(' ')} 실패: ${run.stderr.trim()}`)
  return run.status === 0 ? run.stdout : null
}

// `git diff -U0` 출력에서 새 쪽 줄 번호 집합을 낸다.
export function parseChangedLines(diffText) {
  const lines = new Set()
  for (const m of diffText.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1])
    const count = m[2] === undefined ? 1 : Number(m[2])
    for (let i = 0; i < count; i++) lines.add(start + i)
  }
  return lines
}

export function lineOfSpec(spec) {
  if (Number.isInteger(spec.line)) return spec.line
  const m = String(spec.id).match(/:(\d+)-/)
  return m ? Number(m[1]) : null
}

export function parseRange(lines) {
  const m = String(lines).match(/^(\d+)(?:-(\d+))?$/)
  if (!m) throw new InputError(`lines 형식이 아니다: ${lines} — "a" 또는 "a-b"`)
  return { from: Number(m[1]), to: Number(m[2] ?? m[1]) }
}

// 직전 회차에서 이어 온 변이는 `원 ID@회차` 꼴이다 — 동치 등록·표시는 원 ID로 본다.
export const baseId = (id) => String(id).replace(/@.*$/, '')

const keyOf = (s) => JSON.stringify([slash(s.file), s.old, s.new, s.occ ?? null, s.mode ?? 'replace'])

// 같은 고장을 여러 출처가 내면 하나만 돌린다 — 앞 출처가 이긴다(등록 > 직전 생존 > 회귀 > 항).
export function mergeSpecs(groups) {
  const order = ['registered', 'previous-survivor', 'regression', 'term']
  const seen = new Map()
  for (const origin of order) {
    for (const spec of groups[origin] ?? []) {
      const key = keyOf(spec)
      if (!seen.has(key)) seen.set(key, { ...spec, origin })
    }
  }
  return [...seen.values()]
}

// 변이 결과를 찾은 것으로 바꾼다. SKIP은 항·등록 변이에서만 막는다 — 직전 회차 변이의 원문이 사라졌으면
// 그 줄이 바뀐 것이고, 바뀐 줄은 이번 라운드 항 변이가 다시 덮는다.
export function classifyMutants(results, equivalents = []) {
  const eq = new Set(equivalents.map((e) => e.mutant))
  const findings = []
  const isEq = (id) => eq.has(baseId(id))
  for (const r of results) {
    if (r.result === 'red' || r.result === 'OK(dry-run)') continue
    if (r.result === 'SKIP') {
      if (r.origin === 'term' || r.origin === 'registered')
        findings.push({ type: '변이 적용 불가', id: r.id, detail: `${r.summary} — 원문이 바뀌었으면 gate.json을 다시 앵커한다` })
      continue
    }
    if (isEq(r.id)) continue
    const type = {
      term: '핵심 생존 변이',
      registered: '등록 변이 생존',
      'previous-survivor': '직전 생존 변이 미해결',
      regression: '회귀 — 잡히던 변이가 살아남음'
    }[r.origin]
    findings.push({ type, id: r.id, detail: `${r.site ? `${r.site} · ` : ''}${r.summary}` })
  }
  return findings
}

export function loadGate(dir) {
  const path = join(dir, 'gate.json')
  if (!existsSync(path)) throw new InputError(`${path} 이 없다 — 설계 턴이 gate.json을 쓴다(plan.template.md §19)`)
  let gate
  try {
    gate = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new InputError(`${path} JSON 오류: ${error.message}`)
  }
  const problems = []
  if (gate.version !== 1) problems.push('version은 1')
  if (!Number.isFinite(gate.budgetSeconds) || gate.budgetSeconds <= 0) problems.push('budgetSeconds는 양수')
  if (typeof gate.base !== 'string' || !gate.base) problems.push('base(설계 커밋 직전 HEAD)가 필요')
  for (const key of ['protectedTests', 'pairs', 'coreSites', 'mutants', 'equivalents', 'tasks'])
    if (gate[key] !== undefined && !Array.isArray(gate[key])) problems.push(`${key}는 배열`)
  for (const p of gate.pairs ?? []) {
    if (!p.id || !LEVELS.includes(p.level)) problems.push(`pair ${p.id ?? '?'}: id와 level(AT|ST|IT|UT)이 필요`)
    if (!p.command && !(Array.isArray(p.tests) && p.tests.length)) problems.push(`pair ${p.id}: tests 또는 command가 필요`)
  }
  for (const s of gate.coreSites ?? []) {
    if (!s.id || !s.file || !s.lines) problems.push(`coreSite ${s.id ?? '?'}: id·file·lines가 필요`)
    if (!s.cite) problems.push(`coreSite ${s.id}: cite(AC·Decision 원문)가 필요 — 인용 없는 핵심 표시는 무효`)
    if (!s.oracleCommand && !(Array.isArray(s.oracle) && s.oracle.length)) problems.push(`coreSite ${s.id}: oracle 또는 oracleCommand가 필요`)
    if (s.lines) parseRange(s.lines)
  }
  for (const m of gate.mutants ?? [])
    if (!m.id || !m.file || typeof m.old !== 'string' || typeof m.new !== 'string' || !m.reason || (!m.oracle && !m.oracleCommand))
      problems.push(`mutant ${m.id ?? '?'}: id·file·old·new·oracle·reason이 필요`)
  for (const p of gate.protectedTests ?? [])
    if (!p.source || !p.target) problems.push('protectedTests 항목에 source·target이 필요')
  if (problems.length) throw new InputError(`gate.json 형식 오류:\n- ${problems.join('\n- ')}`)
  return { cwd: 'app', protectedTests: [], pairs: [], coreSites: [], mutants: [], equivalents: [], tasks: [], ...gate }
}

export function findHandoffDir(id, root = 'docs/handoff') {
  const dirs = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith(`${id}-`))
    .map((d) => slash(join(root, d.name)))
  if (dirs.length !== 1) throw new InputError(`docs/handoff/${id}-* 가 ${dirs.length}개다 — 정확히 하나여야 한다`)
  return dirs[0]
}

export function previousVerify(dir, label) {
  const root = join(dir, 'evidence', 'gate')
  if (!existsSync(root)) return null
  const results = readdirSync(root)
    .filter((f) => f.endsWith('.json') && f !== `${label}.json`)
    .map((f) => JSON.parse(readFileSync(join(root, f), 'utf8')))
    .filter((r) => r.kind === 'verify')
    .sort((a, b) => String(a.finishedAt).localeCompare(String(b.finishedAt)))
  return results.at(-1) ?? null
}

const vitest = (tests) => `node node_modules/vitest/vitest.mjs run ${tests.join(' ')}`
const inTask = (task) => (item) => !task || item.task === task

function checkProtected(gate) {
  const findings = []
  const rows = []
  const runTargets = new Set(
    gate.pairs.flatMap((p) => (p.tests ?? []).map((t) => slash(join(gate.cwd, t))))
  )
  for (const p of gate.protectedTests) {
    const source = existsSync(p.source) ? normalize(readFileSync(p.source, 'utf8')) : null
    const target = existsSync(p.target) ? normalize(readFileSync(p.target, 'utf8')) : null
    let state = 'same'
    if (source === null) state = 'no-source'
    else if (target === null) state = 'no-target'
    else if (source !== target) state = 'differs'
    rows.push({ ...p, state })
    if (state === 'no-source') findings.push({ type: '보호 시험 원본 없음', id: p.source, detail: '설계 턴이 원본을 handoff 디렉토리에 둔다' })
    if (state === 'no-target') findings.push({ type: '보호 시험 사본 없음', id: p.target, detail: '구현자가 원본을 그대로 복사한다' })
    if (state === 'differs') findings.push({ type: '보호 시험 불일치', id: p.target, detail: '사본이 원본과 다르다 — 바꿔야 하면 PLAN_GAP으로 설계자가 원본을 고친다' })
    if (!runTargets.has(slash(p.target))) findings.push({ type: '실행되지 않는 보호 시험', id: p.target, detail: '어느 pair의 tests에도 없다' })
  }
  return { rows, findings }
}

async function runPairs(gate, task, dryRun, timeoutMs) {
  const rows = []
  const findings = []
  const pairs = gate.pairs.filter(inTask(task)).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
  for (const p of pairs) {
    const command = p.command ?? vitest(p.tests)
    if (dryRun) {
      rows.push({ id: p.id, level: p.level, command, result: 'planned' })
      continue
    }
    const run = await runCommand(command, { cwd: gate.cwd, timeoutMs })
    const result = run.code === 0 ? 'pass' : 'fail'
    rows.push({ id: p.id, level: p.level, command, result, code: run.code, ms: run.ms, summary: summarize(run.out) })
    if (result === 'fail') findings.push({ type: 'pair 실패', id: p.id, detail: `${p.level} · ${summarize(run.out)}` })
  }
  return { rows, findings }
}

function changedLines(gate, file, roundBase) {
  const repoPath = slash(join(gate.cwd, file))
  const tracked = git(['ls-files', '--error-unmatch', repoPath], { allowFail: true }) !== null
  if (!tracked) return { all: true, lines: new Set() }
  const inBase = git(['cat-file', '-e', `${roundBase}:${repoPath}`], { allowFail: true }) !== null
  if (!inBase) return { all: true, lines: new Set() }
  return { all: false, lines: parseChangedLines(git(['diff', '-U0', roundBase, '--', repoPath])) }
}

function termSpecs(gate, site, roundBase) {
  const { from, to } = parseRange(site.lines)
  const oracle = site.oracleCommand ?? vitest(site.oracle)
  const run = spawnSync(
    process.execPath,
    [join(HERE, 'term_mutants.mjs'), '--sites', `${slash(join(gate.cwd, site.file))}:${from}-${to}`, '--oracle', oracle, '--cwd', gate.cwd],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  )
  if (run.status === 2) throw new InputError(`coreSite ${site.id}: term_mutants 오류 — ${run.stderr.trim().split('\n').at(-1)}`)
  const all = run.stdout.split('\n').filter(Boolean).map((row) => JSON.parse(row))
  const changed = changedLines(gate, site.file, roundBase)
  const picked = all.filter((s) => changed.all || changed.lines.has(lineOfSpec(s)))
  return { total: all.length, specs: picked.map((s) => ({ ...s, site: site.id })) }
}

function previousSpecs(prev) {
  if (!prev) return { regression: [], survivors: [] }
  const regression = []
  const survivors = []
  for (const m of prev.mutants ?? []) {
    if (!m.spec) continue
    const spec = { ...m.spec, id: `${baseId(m.id)}@${prev.label}` }
    if (m.result === 'red' && m.origin !== 'dry-run') regression.push(spec)
    if (m.result === 'green' && (m.origin === 'term' || m.origin === 'previous-survivor') && !m.equivalent) survivors.push(spec)
  }
  return { regression, survivors }
}

function markdown(result) {
  const lines = [
    `# gate ${result.handoff} · ${result.label} — **${result.verdict}**`,
    '',
    `| 항목 | 값 |`,
    `|---|---|`,
    `| 종류 | ${result.kind}${result.task ? ` · ${result.task}` : ''} |`,
    `| head · 이번 라운드 기준 | \`${result.head.slice(0, 8)}\`${result.dirty ? ' (작업 트리 변경 있음)' : ''} · \`${result.roundBase.slice(0, 8)}\` |`,
    `| 경과 / 예산 | ${result.elapsedSeconds}s / ${result.budgetSeconds}s${result.overBudget ? ' — **초과**' : ''} |`,
    `| 보호 시험 | ${result.protected.filter((p) => p.state === 'same').length}/${result.protected.length} 동일 |`,
    `| pair | ${result.pairs.filter((p) => p.result === 'pass').length}/${result.pairs.length} 통과 |`,
    `| 변이 | ${result.mutants.length}개 — red ${result.mutants.filter((m) => m.result === 'red').length} · green ${result.mutants.filter((m) => m.result === 'green').length} · SKIP ${result.mutants.filter((m) => m.result === 'SKIP').length} |`,
    `| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |`,
    '',
    '## 찾은 것',
    '',
    ...(result.findings.length
      ? ['| 종류 | ID | 내용 |', '|---|---|---|', ...result.findings.map((f) => `| ${f.type} | ${f.id} | ${String(f.detail).replace(/\|/g, '\\|')} |`)]
      : ['없음']),
    '',
    '## pair',
    '',
    '| pair | level | 결과 | 시간 | 요약 |',
    '|---|---|---|---|---|',
    ...result.pairs.map((p) => `| ${p.id} | ${p.level} | ${p.result} | ${p.ms ? `${(p.ms / 1000).toFixed(1)}s` : '-'} | ${p.summary ?? p.command} |`),
    '',
    '## 변이',
    '',
    '| ID | 출처 | 자리 | 결과 | 시간 | 요약 |',
    '|---|---|---|---|---|---|',
    ...result.mutants.map((m) => `| ${m.id} | ${m.origin} | ${m.site ?? '-'} | ${m.result}${m.equivalent ? ' (동치)' : ''} | ${m.ms ? `${(m.ms / 1000).toFixed(1)}s` : '-'} | ${String(m.summary).replace(/\|/g, '\\|')} |`)
  ]
  return `${lines.join('\n')}\n`
}

export async function runGate({ id, label, verify = false, task = null, dryRun = false, mutantTimeoutSeconds = 300 }) {
  const started = Date.now()
  const dir = findHandoffDir(id)
  const gate = loadGate(dir)
  if (task && !gate.tasks.some((t) => t.id === task)) throw new InputError(`task ${task}가 gate.json tasks에 없다`)
  const prev = previousVerify(dir, label)
  const roundBase = prev?.head ?? gate.base
  if (git(['cat-file', '-e', `${roundBase}^{commit}`], { allowFail: true }) === null)
    throw new InputError(`기준 커밋 ${roundBase}이 이 저장소에 없다`)
  const head = git(['rev-parse', 'HEAD']).trim()
  const dirty = (git(['status', '--porcelain', '--untracked-files=no']) ?? '').trim().length > 0
  const budgetSeconds = task ? gate.tasks.find((t) => t.id === task).budgetSeconds : gate.budgetSeconds

  const findings = []
  if (verify && dirty) findings.push({ type: '작업 트리 변경 있음', id: 'git status', detail: 'verify는 검증할 커밋의 깨끗한 트리에서 돌린다' })
  const prot = checkProtected(gate)
  findings.push(...prot.findings)
  const pairs = await runPairs(gate, task, dryRun, budgetSeconds * 1000)
  findings.push(...pairs.findings)

  const sites = gate.coreSites.filter(inTask(task))
  const term = []
  const siteRows = []
  for (const site of sites) {
    const { total, specs } = termSpecs(gate, site, roundBase)
    siteRows.push({ id: site.id, file: site.file, lines: site.lines, cite: site.cite, terms: total, inRound: specs.length })
    term.push(...specs)
  }
  const registered = gate.mutants
    .filter((m) => !task || !m.task || m.task === task)
    .map((m) => ({ id: m.id, file: m.file, old: m.old, new: m.new, occ: m.occ, mode: m.mode, oracle: m.oracleCommand ?? vitest(m.oracle), reason: m.reason }))
  const { regression, survivors } = task ? { regression: [], survivors: [] } : previousSpecs(prev)
  const specs = mergeSpecs({ registered, 'previous-survivor': survivors, regression, term })

  const mutants = []
  const oracleRows = []
  let restored = true
  if (dryRun) {
    for (const s of specs) mutants.push({ id: s.id, origin: s.origin, site: s.site, result: 'OK(dry-run)', summary: s.oracle, spec: s })
  } else {
    // oracle을 변이 없이 먼저 돌린다 — 깨진·간헐 oracle은 변이와 무관하게 red가 되어 생존 변이를 가린다(0333 verify 1).
    const broken = new Set()
    for (const oracle of [...new Set(specs.map((s) => s.oracle))]) {
      const run = await runCommand(oracle, { cwd: gate.cwd, timeoutMs: mutantTimeoutSeconds * 1000 })
      oracleRows.push({ oracle, result: run.code === 0 ? 'pass' : 'fail', ms: run.ms, summary: summarize(run.out) })
      if (run.code !== 0) {
        broken.add(oracle)
        findings.push({ type: 'oracle 기준 실패', id: oracle, detail: `변이 없이도 실패한다 — 이 oracle의 변이는 돌리지 않았다 · ${summarize(run.out)}` })
      }
    }
    const runnable = specs.filter((s) => !broken.has(s.oracle))
    const eq = new Set(gate.equivalents.map((e) => e.mutant))
    const out = await runMutants(runnable, {
      cwd: gate.cwd,
      timeoutMs: mutantTimeoutSeconds * 1000,
      onResult: (r, s) => {
        const { origin, site, ...spec } = s
        mutants.push({ id: r.id, origin, site, result: r.result, code: r.code, ms: r.ms, summary: r.summary, equivalent: eq.has(baseId(r.id)), spec })
        process.stderr.write(`${r.id}\t${origin}\t${r.result}\t${(r.ms / 1000).toFixed(1)}s\n`)
      }
    })
    restored = out.restored
    findings.push(...classifyMutants(mutants, gate.equivalents))
    if (!restored) findings.push({ type: '원복 실패', id: 'mutate', detail: '원문과 다른 파일이 남았다 — git status로 되돌린다' })
  }

  const elapsedSeconds = Math.round((Date.now() - started) / 1000)
  const overBudget = !dryRun && elapsedSeconds > budgetSeconds
  if (overBudget)
    findings.push({ type: '예산 초과', id: task ?? 'gate', detail: `${elapsedSeconds}s > ${budgetSeconds}s — 시험 범위·시간 분배는 설계 결함(RETURN_TO_PLAN)` })

  const result = {
    version: 1,
    handoff: id,
    label,
    kind: verify ? 'verify' : 'impl',
    task,
    dryRun,
    head,
    dirty,
    roundBase,
    previous: prev?.label ?? null,
    startedAt: new Date(started).toISOString(),
    finishedAt: new Date().toISOString(),
    elapsedSeconds,
    budgetSeconds,
    overBudget,
    protected: prot.rows,
    pairs: pairs.rows,
    coreSites: siteRows,
    oracles: oracleRows,
    mutants,
    findings,
    verdict: dryRun ? 'PLAN' : findings.length ? 'FAIL' : 'PASS'
  }
  if (!dryRun) {
    const out = join(dir, 'evidence', 'gate')
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, `${label}.json`), `${JSON.stringify(result, null, 2)}\n`)
    writeFileSync(join(out, `${label}.md`), markdown(result))
  }
  return { result, restored }
}

async function main() {
  const argv = process.argv.slice(2)
  const value = (name) => {
    const i = argv.indexOf(name)
    return i >= 0 ? argv[i + 1] : null
  }
  const id = argv[0]
  const label = value('--label')
  if (!id || !/^\d{4}$/.test(id) || (!label && !argv.includes('--dry-run'))) {
    console.error('사용: gate.mjs <NNNN> --label <r3|verify3> [--verify] [--task T1] [--dry-run]')
    process.exit(2)
  }
  try {
    const { result, restored } = await runGate({
      id,
      label: label ?? 'dry-run',
      verify: argv.includes('--verify'),
      task: value('--task'),
      dryRun: argv.includes('--dry-run'),
      mutantTimeoutSeconds: Number(value('--mutant-timeout') ?? 300)
    })
    if (result.dryRun) {
      console.log(`pair ${result.pairs.length} · 핵심 자리 ${result.coreSites.length} · 이번 라운드 변이 ${result.mutants.length}`)
      for (const s of result.coreSites) console.log(`  ${s.id}\t${s.file}:${s.lines}\t항 ${s.terms} · 이번 라운드 ${s.inRound}`)
      for (const p of result.pairs) console.log(`  ${p.id}\t${p.level}\t${p.command}`)
      process.exit(0)
    }
    console.log(markdown(result))
    process.exit(restored ? (result.verdict === 'PASS' ? 0 : 1) : 1)
  } catch (error) {
    console.error(error instanceof InputError ? error.message : error.stack)
    process.exit(2)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()

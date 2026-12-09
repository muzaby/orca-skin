#!/usr/bin/env node
// check-handoff.mjs — handoff 운영 규칙 중 기계로 판정되는 것을 커밋 시점(.githooks/commit-msg)과 CI(handoff.yml)에서 막는다.
// 문장으로 적어 두고 지키길 기대하던 규칙을 여기로 옮겼다(review round 63, 2026-12-04 사용자 결정).
//
//   trailer   Handoff 커밋의 키·값이 허용값이고 파싱된다(빈 줄로 끊긴 trailer 블록은 git이 버린다 — 줄 수로 대조)
//   보호 시험  gate.json protectedTests의 원본은 설계 커밋(Status: designed)만 바꾼다 · 사본은 원본과 같다 ·
//             gate.json은 설계·검증 커밋만 바꾼다
//   보드      이번에 바뀐 INDEX 행의 다음 주체는 한 주체(굵은 이름 하나) · 비고는 5줄(<br> 구분) 이내
//   우회      `Hook-Override: <사유>` trailer가 있으면 보호 시험·보드 검사를 건너뛰고 알린다 — --overrides가 센다
//
// 사용(저장소 루트):
//   node .agents/skills/handoff-verify/scripts/check-handoff.mjs --commit-msg <메시지 파일>   (commit-msg 훅)
//   node .agents/skills/handoff-verify/scripts/check-handoff.mjs --range <a>..<b> [--since <날짜>]  (CI — 범위의 커밋 전부)
//   node .agents/skills/handoff-verify/scripts/check-handoff.mjs --overrides [--range <a>..<b>]
// 종료 코드: 0 통과 · 1 위반 · 2 입력 오류
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const AGENTS = ['codex', 'gemini', 'claude']
const STATUS = ['designed', 'implemented', 'partial', 'blocked', 'verified']

function git(args, input) {
  const run = spawnSync('git', args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 })
  return run.status === 0 ? run.stdout : null
}

export function parseTrailers(text) {
  const map = {}
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/)
    if (m) (map[m[1]] ??= []).push(m[2].trim())
  }
  return map
}

// 메시지 원문과 git이 파싱한 trailer를 받아 위반 목록을 낸다. Handoff 키가 원문 어디에도 없으면 handoff 커밋이 아니다.
export function checkTrailers(raw, parsed, { handoffExists = () => true } = {}) {
  const problems = []
  const rawKeyLines = raw.split(/\r?\n/).filter((l) => /^(Agent|Handoff|Status|Verified-By|Next-Action|Criteria-Met):/.test(l))
  if (!rawKeyLines.length && !parsed.Handoff) return problems
  const parsedCount = ['Agent', 'Handoff', 'Status', 'Verified-By', 'Next-Action', 'Criteria-Met'].reduce((n, k) => n + (parsed[k]?.length ?? 0), 0)
  if (parsedCount !== rawKeyLines.length)
    problems.push(`trailer ${rawKeyLines.length}줄 중 ${parsedCount}줄만 파싱된다 — trailer 블록 안의 빈 줄이나 리터럴 \\n을 없앤다`)
  const one = (k) => parsed[k]?.[0]
  if (!AGENTS.includes(one('Agent'))) problems.push(`Agent는 ${AGENTS.join('|')} — "${one('Agent') ?? ''}"`)
  const handoff = one('Handoff')
  if (!(handoff === 'none' || /^docs\/handoff\/\d{4}-[\w.-]+\/$/.test(handoff ?? ''))) problems.push(`Handoff는 none 또는 docs/handoff/<NNNN-slug>/ — "${handoff ?? ''}"`)
  else if (handoff !== 'none' && !handoffExists(handoff)) problems.push(`Handoff 디렉토리가 없다: ${handoff}`)
  const status = one('Status')
  if (!STATUS.includes(status)) problems.push(`Status는 ${STATUS.join('|')} — "${status ?? ''}"`)
  const verifiedBy = one('Verified-By')
  if (verifiedBy && !(verifiedBy === 'pending' || new RegExp(`^(${AGENTS.join('|')}):(pass|fail)$`).test(verifiedBy)))
    problems.push(`Verified-By는 pending 또는 <에이전트>:pass|fail — "${verifiedBy}"`)
  const next = one('Next-Action')
  if (next && ![...AGENTS, 'none'].includes(next)) problems.push(`Next-Action은 ${AGENTS.join('|')}|none — "${next}"`)
  const met = one('Criteria-Met')
  if (met && !/^\d+\/\d+$/.test(met)) problems.push(`Criteria-Met은 N/M — "${met}"`)
  if (['implemented', 'partial', 'blocked'].includes(status)) {
    if (verifiedBy !== 'pending') problems.push('구현 커밋은 Verified-By: pending')
    if (next) problems.push('구현 커밋에는 Next-Action을 넣지 않는다')
  }
  if (status === 'verified') {
    if (!verifiedBy || verifiedBy === 'pending') problems.push('검증 커밋은 Verified-By: <에이전트>:pass|fail')
    if (!next) problems.push('검증 커밋은 Next-Action이 필요하다')
    if (met) problems.push('Criteria-Met은 구현 커밋에만 넣는다')
  }
  if (status === 'designed' && (met || next)) problems.push('설계 커밋에는 Criteria-*·Next-Action을 넣지 않는다')
  return problems
}

const normalize = (text) => text?.replace(/\r\n/g, '\n') ?? null

// gates: [{dir, gate}] · changed: 바뀐 경로 · read(path): 그 상태의 파일 내용(null = 없음) · status: 커밋 Status
export function checkProtected({ gates, changed, read, status }) {
  const problems = []
  const changedSet = new Set(changed)
  for (const { dir, gate } of gates) {
    if (changedSet.has(`${dir}/gate.json`) && !['designed', 'verified'].includes(status))
      problems.push(`${dir}/gate.json은 설계·검증 커밋만 바꾼다(이번 Status: ${status ?? '없음'})`)
    for (const p of gate.protectedTests ?? []) {
      if (changedSet.has(p.source) && status !== 'designed') problems.push(`보호 시험 원본 ${p.source}은 설계 커밋만 바꾼다`)
      if (changedSet.has(p.target) || changedSet.has(p.source)) {
        const target = normalize(read(p.target))
        if (target !== null && target !== normalize(read(p.source))) problems.push(`보호 시험 사본 ${p.target}이 원본 ${p.source}과 다르다`)
      }
    }
  }
  return problems
}

export function splitRow(line) {
  const cells = []
  let cur = ''
  for (let i = 1; i < line.length; i++) {
    const c = line[i]
    if (c === '\\' && line[i + 1] === '|') {
      cur += '\\|'
      i++
    } else if (c === '|') {
      cells.push(cur.trim())
      cur = ''
    } else cur += c
  }
  return cells
}

// INDEX 미완료 작업 표에서 이번에 추가·변경된 행(addedLines)만 본다 — 옛 행의 형식은 소급하지 않는다.
export function checkBoard(addedLines) {
  const problems = []
  for (const line of addedLines) {
    if (!/^\| \[`\d{4}-/.test(line)) continue
    const cells = splitRow(line)
    if (cells.length < 7) continue
    const [slug, , , actor, , , note] = cells
    const id = slug.match(/`(\d{4}-[^`]+)`/)?.[1] ?? slug
    const bold = [...actor.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1])
    if (bold.length !== 1 || /[·,/→]|\s및\s/.test(bold[0])) problems.push(`INDEX ${id}: 다음 주체는 굵은 이름 하나 — "${actor}"`)
    if (note.split(/<br\s*\/?>/i).length > 5) problems.push(`INDEX ${id}: 비고는 5줄 이내 — 상세는 plan·verify에 둔다`)
  }
  return problems
}

function gatesAt(read, list) {
  return list
    .map((path) => {
      try {
        return { dir: path.replace(/\/gate\.json$/, ''), gate: JSON.parse(read(path) ?? '{}') }
      } catch {
        return null
      }
    })
    .filter(Boolean)
}

function checkCommit(sha) {
  const raw = git(['log', '-1', '--format=%B', sha]) ?? ''
  const parsed = parseTrailers(git(['log', '-1', '--format=%(trailers:only=true,unfold=true)', sha]) ?? '')
  const problems = checkTrailers(raw, parsed, { handoffExists: (h) => git(['cat-file', '-e', `${sha}:${h.replace(/\/$/, '')}`]) !== null })
  if (parsed['Hook-Override']) return { problems, override: parsed['Hook-Override'][0] }
  const changed = (git(['diff-tree', '--no-commit-id', '--name-only', '-r', '-m', '--first-parent', sha]) ?? '').split('\n').filter(Boolean)
  const read = (path) => git(['show', `${sha}:${path}`])
  const gateFiles = (git(['ls-tree', '-r', '--name-only', sha, 'docs/handoff']) ?? '').split('\n').filter((p) => /^docs\/handoff\/\d{4}-[^/]+\/gate\.json$/.test(p))
  problems.push(...checkProtected({ gates: gatesAt(read, gateFiles), changed, read, status: parsed.Status?.[0] }))
  if (changed.includes('docs/handoff/INDEX.md')) {
    const diff = git(['diff', '-U0', `${sha}^`, sha, '--', 'docs/handoff/INDEX.md']) ?? ''
    problems.push(...checkBoard(diff.split('\n').filter((l) => l.startsWith('+| ')).map((l) => l.slice(1))))
  }
  return { problems, override: null }
}

function checkMessageFile(file) {
  const raw = readFileSync(file, 'utf8').replace(/^#.*$/gm, '')
  const parsed = parseTrailers(git(['interpret-trailers', '--parse', '--unfold', file]) ?? '')
  const problems = checkTrailers(raw, parsed, { handoffExists: (h) => existsSync(h) })
  if (parsed['Hook-Override']) return { problems, override: parsed['Hook-Override'][0] }
  const changed = (git(['diff', '--cached', '--name-only']) ?? '').split('\n').filter(Boolean)
  const read = (path) => git(['show', `:${path}`])
  const gateFiles = (git(['ls-files', 'docs/handoff']) ?? '').split('\n').filter((p) => /^docs\/handoff\/\d{4}-[^/]+\/gate\.json$/.test(p))
  problems.push(...checkProtected({ gates: gatesAt(read, gateFiles), changed, read, status: parsed.Status?.[0] }))
  if (changed.includes('docs/handoff/INDEX.md')) {
    const diff = git(['diff', '--cached', '-U0', '--', 'docs/handoff/INDEX.md']) ?? ''
    problems.push(...checkBoard(diff.split('\n').filter((l) => l.startsWith('+| ')).map((l) => l.slice(1))))
  }
  return { problems, override: null }
}

// git rev-list는 시각 없는 YYYY-MM-DD를 현재 시각으로 해석해 당일 앞 커밋을 건너뛴다 — UTC 자정으로 정규화한다.
export function normalizeSince(since) {
  if (!since) return null
  return /^\d{4}-\d{2}-\d{2}$/.test(since) ? `${since}T00:00:00Z` : since
}

// --since <날짜>는 전환 시점이다 — 이 규칙(round 63) 전의 커밋은 옛 형식(진행 턴 커밋 등)이라 소급하지 않는다.
function rangeCommits(range, since) {
  const [a, b] = range.split('..')
  const normalized = normalizeSince(since)
  const sinceArgs = normalized ? [`--since=${normalized}`] : []
  if (!a || /^0+$/.test(a) || git(['cat-file', '-e', `${a}^{commit}`]) === null)
    return (git(['rev-list', '--no-merges', '-1', ...sinceArgs, b || 'HEAD']) ?? '').split('\n').filter(Boolean)
  return (git(['rev-list', '--reverse', '--no-merges', ...sinceArgs, range]) ?? '').split('\n').filter(Boolean)
}

function main() {
  const argv = process.argv.slice(2)
  const value = (name) => {
    const i = argv.indexOf(name)
    return i >= 0 ? argv[i + 1] : null
  }
  if (argv.includes('--overrides')) {
    const range = value('--range')
    const log = git(['log', '--format=%h%x09%(trailers:key=Hook-Override,valueonly,separator=; )', ...(range ? [range] : [])]) ?? ''
    const rows = log.split('\n').filter((l) => l.split('\t')[1])
    console.log(`Hook-Override ${rows.length}건${range ? ` (${range})` : ''}`)
    for (const row of rows) console.log(`  ${row}`)
    process.exit(0)
  }
  const report = (label, { problems, override }) => {
    if (override) console.error(`${label}: Hook-Override — ${override} (보호 시험·보드 검사 건너뜀)`)
    for (const p of problems) console.error(`${label}: ${p}`)
    return problems.length
  }
  const msg = value('--commit-msg')
  if (msg) {
    const n = report('commit-msg', checkMessageFile(msg))
    if (n) console.error('— handoff 규칙 위반으로 커밋을 막았다. 규칙: root AGENTS.md §커밋 프로토콜 · docs/handoff/AGENTS.md')
    process.exit(n ? 1 : 0)
  }
  const range = value('--range')
  if (!range) {
    console.error('사용: check-handoff.mjs --commit-msg <file> | --range <a>..<b> | --overrides [--range <a>..<b>]')
    process.exit(2)
  }
  let total = 0
  const commits = rangeCommits(range, value('--since'))
  for (const sha of commits) total += report(sha.slice(0, 8), checkCommit(sha))
  console.log(`커밋 ${commits.length}개 검사 · 위반 ${total}`)
  process.exit(total ? 1 : 0)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()

#!/usr/bin/env node
// term_mutants.mjs — 자리(diff 줄 범위) 안의 항마다 그 항 하나만 지우는 변이를 mutate.mjs spec(JSONL)으로 낸다.
//
// ⑦은 규칙 칸 분기와 §10 자리 문장의 항을 그것을 구현한 diff 자리의 항마다 제거 변이를 심어 찾는다. 그 항을 눈으로
// 고르면 자리를 지우는 변이 하나나 분기 입력 둘로 접힌다 — 0335 r7(P6 `budget`의 같은 모드 항)과 0332 r5
// (`activeViewer && expanded`의 `activeViewer` 항)가 같은 접힘이었다. 이 스크립트는 그 항을 TypeScript AST로 전부 뽑는다.
// 판정은 하지 않는다 — red·green은 mutate.mjs가, `못 잡음`의 분류(이행·동치·확장)는 사람이 자리 문장과 대조해 정한다.
//
// 사용(저장소 루트):
//   node .agents/skills/handoff-verify/scripts/term_mutants.mjs \
//     --sites app/src/a.tsx:163-170,app/src/b.ts:44 --oracle "<oracle 명령>" [--cwd app] > terms.jsonl
//   python3 .agents/skills/handoff-verify/scripts/mutate.mjs terms.jsonl --cwd app
//
// 항 — 항이 시작하는 줄이 범위 안이면 낸다:
//   and · or · nullish  `&&`·`||`·`??` 사슬의 피연산자 하나 — 사슬에서 그 피연산자만 뺀다
//   ternary             `c ? a : b`의 조건 — `a`와 `b` 두 변이(한 갈래로 고정)
//   if                  `if (c)`의 조건 — `if (false)`(else가 있으면 `if (true)`도). 조기 반환·가드가 여기다
//   spread              객체·배열 리터럴의 스프레드 · JSX 스프레드 속성 하나를 뺀다
//   candidate           스프레드가 있는 객체 리터럴의 일반 속성 하나를 뺀다(후보를 합치는 항)
// 출력: stdout = spec JSONL(`expect: "red"`) · stderr = 표(ID · 자리 · 종류 · 바꾼 것)와 요약, 항이 없는 범위는 `항 없음`.
// 소거 변이가 남기는 타입 잔여물(unused local 등)은 이 스크립트가 지우지 않는다 — red가 잔여물 때문인지 읽는다(§고장 내 보기).
// 종료 코드: 0 변이 ≥ 1 · 1 모든 범위에서 항 0(줄 번호가 낡았을 수 있다) · 2 인자·파일 오류 · 파일 끝을 넘는 범위 · 파싱 오류
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, resolve } from 'node:path'

const require = createRequire(resolve('app/package.json'))
const ts = require('typescript')

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i >= 0 ? process.argv[i + 1] : fallback
}
function fail(message) {
  console.error(message)
  process.exit(2)
}
const oracle = arg('--oracle')
const siteArg = arg('--sites')
if (!oracle || !siteArg) fail('--sites <파일:줄[-줄],…> 와 --oracle "<명령>" 이 필요하다')
// 경로는 슬래시로 맞춘다 — Windows에서 --cwd와 범위 경로의 구분자가 달라 접두 제거가 빠지지 않게.
const slash = (p) => p.replace(/\\/g, '/')
const cwdPrefix = slash(arg('--cwd', '') || '').replace(/\/?$/, '/')
const ranges = siteArg
  .split(',')
  .filter(Boolean)
  .map((entry) => {
    const m = entry.match(/^(.+?):(\d+)(?:-(\d+))?$/)
    if (!m) fail(`범위 형식이 아니다: ${entry} — 파일:줄 또는 파일:줄-줄`)
    return { file: slash(m[1]), from: Number(m[2]), to: Number(m[3] ?? m[2]) }
  })

const LOGICAL = {
  [ts.SyntaxKind.AmpersandAmpersandToken]: ['and', '&&'],
  [ts.SyntaxKind.BarBarToken]: ['or', '||'],
  [ts.SyntaxKind.QuestionQuestionToken]: ['nullish', '??']
}
const isLogical = (node, op) => ts.isBinaryExpression(node) && node.operatorToken.kind === op
const operands = (node, op) => (isLogical(node, op) ? [...operands(node.left, op), ...operands(node.right, op)] : [node])

// 항 하나 = 원문에서 [start, end)를 replacement로 바꾸는 변이와 그 항이 시작하는 위치.
function termsOf(sf) {
  const terms = []
  const text = sf.text
  const add = (kind, at, start, end, replacement) => terms.push({ kind, at, start, end, replacement })
  const visit = (node) => {
    if (ts.isBinaryExpression(node) && LOGICAL[node.operatorToken.kind]) {
      const op = node.operatorToken.kind
      const parent = node.parent
      if (!isLogical(parent, op)) {
        const [kind, symbol] = LOGICAL[op]
        const list = operands(node, op)
        list.forEach((term, i) => {
          const rest = list.filter((_, j) => j !== i).map((t) => t.getText(sf))
          add(kind, term.getStart(sf), node.getStart(sf), node.getEnd(), rest.join(` ${symbol} `))
        })
      }
    } else if (ts.isConditionalExpression(node)) {
      const at = node.condition.getStart(sf)
      add('ternary', at, node.getStart(sf), node.getEnd(), node.whenTrue.getText(sf))
      add('ternary', at, node.getStart(sf), node.getEnd(), node.whenFalse.getText(sf))
    } else if (ts.isIfStatement(node)) {
      const at = node.expression.getStart(sf)
      add('if', at, at, node.expression.getEnd(), 'false')
      if (node.elseStatement) add('if', at, at, node.expression.getEnd(), 'true')
    } else if (ts.isObjectLiteralExpression(node) || ts.isArrayLiteralExpression(node) || ts.isJsxAttributes(node)) {
      const items = ts.isJsxAttributes(node) ? node.properties : ts.isArrayLiteralExpression(node) ? node.elements : node.properties
      const hasSpread = items.some((item) => ts.isSpreadAssignment(item) || ts.isSpreadElement(item))
      items.forEach((item, i) => {
        const spread = ts.isSpreadAssignment(item) || ts.isSpreadElement(item) || ts.isJsxSpreadAttribute(item)
        const candidate = !spread && hasSpread && ts.isObjectLiteralExpression(node)
        if (!spread && !candidate) return
        // 항과 그 뒤 구분자(쉼표·공백)까지 지워 남은 리터럴이 그대로 파싱되게 한다
        let end = item.getEnd()
        if (!ts.isJsxAttributes(node)) {
          const next = items[i + 1]
          end = next ? next.getStart(sf) : items.hasTrailingComma ? text.indexOf(',', end) + 1 : end
        }
        let start = item.getStart(sf)
        if (!ts.isJsxAttributes(node) && i === items.length - 1 && i > 0 && !items.hasTrailingComma)
          start = items[i - 1].getEnd() // 마지막 항은 앞 쉼표부터 지운다
        add(spread ? 'spread' : 'candidate', item.getStart(sf), start, end, '')
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return terms
}

const files = new Map()
function load(file) {
  if (!files.has(file)) {
    let text
    try {
      text = readFileSync(file, 'utf8')
    } catch (error) {
      fail(`파일을 읽지 못했다: ${file} (${error.code}) — 저장소 루트에서 돌렸는지 확인한다`)
    }
    if (!/\.(tsx|jsx|ts|mts|cts|js|mjs|cjs)$/.test(file)) fail(`TS/JS 파일이 아니다: ${file}`)
    const kind = /\.(tsx|jsx)$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
    if (sf.parseDiagnostics?.length) fail(`파싱 오류: ${file} — ${ts.flattenDiagnosticMessageText(sf.parseDiagnostics[0].messageText, ' ')}`)
    files.set(file, { text, sf, terms: termsOf(sf), lines: sf.getLineStarts().length })
  }
  return files.get(file)
}

const specs = []
const table = []
const empty = []
const seen = new Set()
for (const range of ranges) {
  const { text, sf, terms, lines } = load(range.file)
  if (range.to > lines) fail(`범위가 파일 끝(${lines}줄)을 넘는다: ${range.file}:${range.from}-${range.to}`)
  const line = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1
  const inside = terms.filter((t) => line(t.at) >= range.from && line(t.at) <= range.to)
  if (!inside.length) empty.push(`${range.file}:${range.from}${range.to !== range.from ? `-${range.to}` : ''}`)
  for (const term of inside) {
    const key = `${range.file}:${term.start}:${term.end}:${term.replacement}`
    if (seen.has(key)) continue // 범위가 겹쳐 같은 항이 두 번 잡힌 경우
    seen.add(key)
    const lineStart = sf.getPositionOfLineAndCharacter(line(term.start) - 1, 0)
    const lineEndAt = text.indexOf('\n', term.end)
    const lineEnd = lineEndAt < 0 ? text.length : lineEndAt
    const old = text.slice(lineStart, lineEnd)
    const changed = text.slice(lineStart, term.start) + term.replacement + text.slice(term.end, lineEnd)
    // mutate.mjs는 occ번째 출현을 index(old, idx + 1)로 찾는다 — 같은 방식(겹침 포함)으로 센다
    let occ = 0
    for (let at = text.indexOf(old); at >= 0 && at < lineStart; at = text.indexOf(old, at + 1)) occ++
    const termLine = line(term.at)
    const n = specs.filter((s) => s.id.startsWith(`TM-${basename(range.file)}:${termLine}-`)).length + 1
    const id = `TM-${basename(range.file)}:${termLine}-${term.kind}${n}`
    const file = range.file.startsWith(cwdPrefix) ? range.file.slice(cwdPrefix.length) : range.file
    specs.push({ id, file, line: termLine, old, new: changed, occ, oracle, expect: 'red' })
    table.push(`${id}\t${range.file}:${termLine}\t${term.kind}\t${text.slice(term.start, term.end).replace(/\s+/g, ' ').slice(0, 60)} → ${term.replacement.replace(/\s+/g, ' ').slice(0, 60) || '(제거)'}`)
  }
}

console.error('ID\t자리\t종류\t바꾼 것')
for (const row of table) console.error(row)
for (const r of empty) console.error(`항 없음\t${r}\t자리 문장의 항이 이 범위에 있는지 대조한다`)
console.error(`\n범위 ${ranges.length} · 변이 ${specs.length} · 항 없는 범위 ${empty.length}`)
for (const s of specs) console.log(JSON.stringify(s))
process.exit(specs.length ? 0 : 1)

#!/usr/bin/env node
// 0340 AT-03 — 문서 · 도구 스크립트 · 빌드 설정이 새 배치를 가리킨다 (plan §7 AC3 · AC11 · D-003 · D-013 · D-016).
//
// 대상 문서: 모든 `AGENTS.md`(지난 기록 디렉토리 제외) · `docs/` 최상위 `*.md` · `docs/arch/**` · `docs/guides/**`.
// 대상 코드: `app/scripts/**` 의 시험이 아닌 스크립트 · `app/*.config.{ts,mjs}` · `app/tsconfig*.json`
//   (시험 파일은 합성 트리의 가짜 경로를 쓰므로 뺀다 — 그 경로는 시험 자신이 통과로 보인다).
// 경로 표기 `src/<루트>/…`(앞에 `app/` 가 붙어도 같다 — 루트는 main·agent·data·node·shared·preload)를 모아
//   ① 작업 트리에서 풀리지 않는데 `--base` 트리에서는 풀리는 표기 = 이동이 지운 자리를 아직 가리킨다 → 위반.
//      `--base` 에서도 풀리지 않던 표기(외부 코드 경로 · 원래 낡은 표기)는 정보로만 낸다. 코드에서는 따옴표
//      바로 뒤의 표기만 세고(앞의 `/` · `app/` · `../` 는 app 기준으로 접는다), `movedFrom:` 줄은 이동 판정이
//      일부러 적는 옛 자리라 정보로만 낸다.
//   ② 새 세 주체 자리(`src/agent/` · `src/data/` · `src/node/`)마다 작업 트리에서 풀리는 문서 표기가 1건 이상,
//      코드 표기는 세 자리 합쳐 1건 이상 있다(빈 통과 금지).
//   ③ `--base` 에 없던 ADR 하나가 ADR-002 를 링크하고, ADR-002 가 그 ADR 을 링크하며, ADR 목록(README)에 그 행이 있다.
//   ④ 실행 모델 문서의 경로 표에 배치 규칙 `(m)` 행이 있다.
//   ⑤ 생성 인벤토리(`docs/generated/inventory.md`) 표의 수 칸이 `--base` 와 같은 순서로 같다 — 이동은
//      아무것도 더하거나 빼지 않는다. 인벤토리 스크립트가 옮긴 자리를 덜 세면 수가 줄어 걸린다.
// "풀린다" =그 경로의 파일 · 확장자를 붙인 파일 · 그 아래 파일이 있는 디렉토리 중 하나가 있다. 마지막 마디에
// `NNNN` 자리표시가 있으면 부모 디렉토리로 본다. 마크다운 상대 링크는 `check-doc-inventory.mjs` 가 본다.
// 사용: node layout-references.mjs --base <commit>   (종료 0 = 통과 · 1 = 위반 · 2 = 입력 오류)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const baseAt = args.indexOf('--base')
const base = baseAt >= 0 ? args[baseAt + 1] : null
if (!base) {
  console.error('layout-references: --base <commit> 가 필요하다')
  process.exit(2)
}
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  encoding: 'utf8'
}).trim()
const git = (...a) =>
  execFileSync('git', a, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024
  })
const listNow = (...pathspecs) =>
  git('ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...pathspecs)
    .split('\0')
    .filter((f) => f && existsSync(join(ROOT, f)))
const read = (path) => readFileSync(join(ROOT, path), 'utf8')

const HISTORY = /^(docs\/(archive|etc|spec|handoff\/\d{4}-)|chats\/|project\/)/
const docs = listNow(
  ':(glob)**/AGENTS.md',
  ':(glob)docs/*.md',
  ':(glob)docs/arch/**/*.md',
  ':(glob)docs/guides/**/*.md'
).filter((f) => !HISTORY.test(f))

function appFiles(tree) {
  const listed =
    tree === null
      ? listNow('app')
      : git('ls-tree', '-r', '--name-only', '-z', tree, '--', 'app').split('\0').filter(Boolean)
  const files = new Set()
  const dirs = new Set()
  for (const f of listed) {
    files.add(f)
    for (let at = f.lastIndexOf('/'); at > 0; at = f.lastIndexOf('/', at - 1))
      dirs.add(f.slice(0, at))
  }
  return { files, dirs }
}
const EXTENSIONS = ['', '.ts', '.tsx', '.mts', '.mjs', '.js', '.json', '.sql', '.md']
function resolves(tree, token) {
  let path = `app/${token.replace(/^app\//, '')}`
  const last = path.slice(path.lastIndexOf('/') + 1)
  if (last.includes('NNNN')) path = path.slice(0, path.lastIndexOf('/'))
  return EXTENSIONS.some((ext) => tree.files.has(path + ext)) || tree.dirs.has(path)
}

const failures = []
const notes = []

// ①② 경로 표기
const TOKEN = /(?<![\w./-])(?:app\/)?src\/(?:main|agent|data|node|shared|preload)\/[\w./-]*[\w-]/g
const now = appFiles(null)
const then = appFiles(base)
const reached = { agent: 0, data: 0, node: 0 }
let tokens = 0
for (const doc of docs) {
  read(doc)
    .split('\n')
    .forEach((line, i) => {
      for (const token of line.match(TOKEN) ?? []) {
        tokens++
        if (resolves(now, token)) {
          const root = /src\/(agent|data|node)\//.exec(token)?.[1]
          if (root) reached[root]++
        } else if (resolves(then, token))
          failures.push(`${doc}:${i + 1} 이동이 지운 자리를 가리킨다 — ${token}`)
        else notes.push(`${doc}:${i + 1} 기준 트리에서도 풀리지 않는 표기 — ${token}`)
      }
    })
}
for (const [root, count] of Object.entries(reached))
  if (count === 0) failures.push(`새 주체 자리 src/${root}/ 를 가리키는 문서 표기가 없다`)

// ①② 도구 스크립트 · 빌드 설정의 경로 표기
const code = listNow(
  ':(glob)app/scripts/**/*.mjs',
  ':(glob)app/scripts/**/*.js',
  ':(glob)app/scripts/**/*.ts',
  ':(glob)app/scripts/**/*.tsx',
  ':(glob)app/scripts/**/*.mts',
  ':(glob)app/*.config.ts',
  ':(glob)app/*.config.mjs',
  ':(glob)app/tsconfig*.json'
).filter((f) => !/\.(test|testfixture)\.[cm]?[jt]sx?$|\.d\.[cm]?ts$/.test(f))
const CODE_TOKEN =
  /(?<=['"`])(?:\/|app\/|(?:\.\.\/)+)?src\/(?:main|agent|data|node|shared|preload)\/[\w./-]*[\w-]/g
let codeTokens = 0
let codeReached = 0
for (const file of code) {
  read(file)
    .split('\n')
    .forEach((line, i) => {
      for (const raw of line.match(CODE_TOKEN) ?? []) {
        codeTokens++
        const token = raw.replace(/^(?:\/|(?:\.\.\/)+)/, '')
        if (resolves(now, token)) {
          if (/src\/(agent|data|node)\//.test(token)) codeReached++
        } else if (/\bmovedFrom\s*:/.test(line))
          notes.push(`${file}:${i + 1} 이동 판정이 적는 옛 자리 — ${raw}`)
        else if (resolves(then, token))
          failures.push(`${file}:${i + 1} 이동이 지운 자리를 가리킨다 — ${raw}`)
        else notes.push(`${file}:${i + 1} 기준 트리에서도 풀리지 않는 표기 — ${raw}`)
      }
    })
}
if (codeReached === 0)
  failures.push('새 주체 자리(src/agent · src/data · src/node)를 가리키는 코드 표기가 없다')

// ③ ADR-002 를 대체하는 새 ADR
const ADR_DIR = 'docs/decisions/'
const ADR_002 = '002-feature-slice-boundaries.md'
const baseAdrs = new Set(
  git('ls-tree', '--name-only', '-z', base, '--', ADR_DIR).split('\0').filter(Boolean)
)
const newAdrs = listNow(`${ADR_DIR}*.md`).filter(
  (f) => /^\d{3}-.+\.md$/.test(f.slice(ADR_DIR.length)) && !baseAdrs.has(f)
)
const adr002 = existsSync(join(ROOT, ADR_DIR, ADR_002)) ? read(ADR_DIR + ADR_002) : ''
const readme = existsSync(join(ROOT, ADR_DIR, 'README.md')) ? read(`${ADR_DIR}README.md`) : ''
const superseding = newAdrs.filter((f) => {
  const name = f.slice(ADR_DIR.length)
  return read(f).includes(ADR_002) && adr002.includes(name) && readme.includes(`(${name})`)
})
if (superseding.length !== 1)
  failures.push(
    `ADR-002 를 대체하는 새 ADR 이 하나여야 한다(새 ADR → ADR-002 링크 · ADR-002 → 새 ADR 링크 · README 행) — ${superseding.length}건 (새 ADR ${newAdrs.join(', ') || '없음'})`
  )

// ④ 실행 모델 경로 표의 (m) 행
const MODEL = 'docs/arch/execution-model.md'
const modelRows = existsSync(join(ROOT, MODEL))
  ? read(MODEL)
      .split('\n')
      .filter((line) => line.startsWith('|'))
  : []
if (!modelRows.some((line) => /\(m\)/.test(line)))
  failures.push(`${MODEL} 의 경로 표에 배치 규칙 (m) 행이 없다`)

// ⑤ 생성 인벤토리의 수는 이동 전후 같다
const INVENTORY = 'docs/generated/inventory.md'
const countsOf = (text) =>
  [...text.matchAll(/^\|[^|\n]+\|\s*\*\*(\d+)\*\*\s*\|/gm)].map((m) => Number(m[1]))
const countsThen = countsOf(git('show', `${base}:${INVENTORY}`))
const countsNow = existsSync(join(ROOT, INVENTORY)) ? countsOf(read(INVENTORY)) : []
if (countsThen.length === 0) failures.push(`--base 의 ${INVENTORY} 표에서 수를 읽지 못했다`)
else if (countsThen.join('·') !== countsNow.join('·'))
  failures.push(
    `${INVENTORY} 의 수가 이동 전후 다르다 — ${countsThen.join('·')} → ${countsNow.join('·') || '없음'}`
  )

console.log(
  `layout-references: 문서 ${docs.length} · 경로 표기 ${tokens} · 새 자리 agent ${reached.agent} · data ${reached.data} · node ${reached.node} · 코드 ${code.length}파일 · 코드 표기 ${codeTokens} · 새 자리 코드 표기 ${codeReached} · 대체 ADR ${superseding.join(', ') || '없음'} · 인벤토리 수 ${countsNow.join('·') || '없음'} · 위반 ${failures.length} · 정보 ${notes.length}`
)
for (const note of notes) console.log(`  정보 ${note}`)
for (const failure of failures) console.error(`  위반 ${failure}`)
process.exit(failures.length > 0 ? 1 : 0)

// 0377 IT-01 — 앱은 OpenCode 2.x만 싣는다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { collectImports, resolveSpecifier } from './check-ui-thread.mjs'
import { ALLOWED } from './ui-thread-rules.mjs'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const text = (file) => readFileSync(join(APP, file), 'utf8')

/** 실행할 때 닿는 파일과 패키지. 형만 쓰는 import는 번들에 남지 않는다. */
function reach(entry) {
  const files = new Set([entry])
  const packages = new Set()
  for (const file of files) {
    if (!/\.tsx?$/.test(file)) continue
    const source = ts.createSourceFile(file, text(file), ts.ScriptTarget.Latest, true)
    for (const { specifier, typeOnly, names } of collectImports(source)) {
      if (typeOnly || names?.length === 0 || !specifier) continue
      const found = resolveSpecifier(APP, file, specifier)
      if (found.file) files.add(found.file)
      else if (found.package) packages.add(found.package)
    }
  }
  return { files: [...files], packages: [...packages] }
}

it('에이전트 호스트는 2.x 어댑터와 패키지에 닿고, 1.x와 SQLite에는 닿지 않는다', () => {
  const { files, packages } = reach('src/agent/app/agent-host/entry.ts')
  for (const name of ['adapter', 'channel', 'history', 'mcp', 'server'])
    assert.ok(files.includes(`src/agent/adapters/opencode/v2/${name}.ts`), name)
  assert.ok(packages.includes('@opencode/client'))
  assert.ok(!packages.includes('@opencode-ai/sdk'))
  assert.ok(!packages.includes('better-sqlite3'))
  // 같은 방법으로 데이터 호스트의 것은 찾힌다
  assert.ok(reach('src/data/app/data-host/entry.ts').packages.includes('better-sqlite3'))
})

it('1.x의 코드와 패키지와 준비 중이라는 등록이 남지 않는다', () => {
  const left = readdirSync(join(APP, 'src'), { recursive: true, encoding: 'utf8' })
    .map((file) => `src/${file.replaceAll('\\', '/')}`)
    .filter((file) => /\.(?:ts|tsx|mts|css)$/.test(file))
    .filter((file) => /@opencode-ai\/|opencode\/v1\//.test(`${file}\n${text(file)}`))
  assert.deepEqual(left, [])
  for (const file of ['package.json', 'package-lock.json', 'electron.vite.config.ts'])
    assert.doesNotMatch(text(file), /@opencode-ai\//, file)
  assert.deepEqual(
    ALLOWED.m.unreached.filter(({ kind }) => kind === 'staged'),
    []
  )
})

it('릴리스 노트에 사용자가 할 일과 하지 말 것이 있다', () => {
  const guide = text('../docs/guides/release-operations.md')
  const notes = guide.slice(guide.indexOf('### 릴리스 노트'), guide.indexOf('## 롤백 절차'))
  for (const work of [
    'npm uninstall -g opencode-ai',
    'npm i -g @opencode/cli',
    'EEXIST',
    'orcinus-orca.db',
    '터미널의 OpenCode도 2.x로',
    '같은 PC에서 OpenCode CLI를 켜지 않는다',
    '터미널보다 앱을 먼저'
  ])
    assert.ok(notes.includes(work), work)
})

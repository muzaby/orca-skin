// 0373 IT-01 — OpenCode 2.x의 대화는 서버의 API로만 읽는다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { collectImports, resolveSpecifier } from './check-ui-thread.mjs'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const ENTRY = 'src/agent/adapters/opencode/v2/index.ts'
const SQLITE = /sqlite/

/** 실행할 때 닿는 파일과 패키지. 형만 쓰는 import는 번들에 남지 않는다. */
function reach(entry) {
  const files = new Set([entry])
  const packages = new Map()
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      readFileSync(join(APP, file), 'utf8'),
      ts.ScriptTarget.Latest,
      true
    )
    for (const { specifier, typeOnly, names } of collectImports(source)) {
      if (typeOnly || names?.length === 0) continue
      assert.ok(specifier, `${file}: 이름을 알 수 없는 import`)
      const found = resolveSpecifier(APP, file, specifier)
      if (found.file) files.add(found.file)
      else if (found.package) packages.set(found.package, file)
    }
  }
  return { files, packages }
}

it('SQLite 모듈과 앱의 DB 코드에 닿지 않는다', () => {
  const { files, packages } = reach(ENTRY)
  // 이력과 서버까지 실제로 따라갔을 때만 뜻이 있다
  for (const name of ['adapter', 'history', 'server'])
    assert.ok(files.has(`src/agent/adapters/opencode/v2/${name}.ts`), name)
  assert.ok(packages.has('@opencode/client'))
  assert.deepEqual(
    [...packages].filter(([name]) => SQLITE.test(name)),
    []
  )
  assert.deepEqual(
    [...files].filter((file) => /\/infra\/db\/|sqlite/.test(file)),
    []
  )
})

it('앱의 저장소는 같은 방법으로 찾힌다', () => {
  assert.ok(reach('src/data/infra/db/index.ts').packages.has('better-sqlite3'))
})

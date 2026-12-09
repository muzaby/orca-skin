// 0340 UT-02 — collectImports · resolveSpecifier 단위 시험 (MD-02 · C1b oracle).
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, describe, it } from 'node:test'
import ts from 'typescript'
import { collectImports, resolveSpecifier } from './check-ui-thread.mjs'

const parse = (code) =>
  ts.createSourceFile('probe.ts', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)

const roots = []
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true })
})

describe('UT-02 collectImports', () => {
  it('정적 import — 기본 · 이름 · 네임스페이스 · 부작용 · 타입 전용 · 모두 type 이름', () => {
    const code = [
      "import d from './def'",
      "import { a, type b, c as c2 } from './named'",
      "import * as ns from './ns'",
      "import './side'",
      "import type { T } from './t1'",
      "import { type X, type Y } from './t2'"
    ].join('\n')
    const imps = collectImports(parse(code))
    assert.deepEqual(
      imps.map(({ specifier, typeOnly, names }) => ({ specifier, typeOnly, names })),
      [
        { specifier: './def', typeOnly: false, names: null },
        { specifier: './named', typeOnly: false, names: ['a', 'c'] },
        { specifier: './ns', typeOnly: false, names: null },
        { specifier: './side', typeOnly: false, names: null },
        { specifier: './t1', typeOnly: true, names: ['T'] },
        { specifier: './t2', typeOnly: true, names: [] }
      ]
    )
  })

  it('export-from · import-equals · require · 동적 import 및 비리터럴', () => {
    const code = [
      "export { a as a2, type T } from './exp'",
      "export type { U } from './exp-t'",
      "export { type V } from './exp-t2'",
      "export * from './exp-all'",
      "import eq = require('./eq')",
      "import type eqT = require('./eq-t')",
      "const r = require('./req')",
      "const dyn = import('./dyn')",
      'const bad = import(name)',
      'const badReq = require(mod)'
    ].join('\n')
    const imps = collectImports(parse(code))
    assert.deepEqual(
      imps.map(({ specifier, typeOnly, names, dynamic }) => ({
        specifier,
        typeOnly,
        names,
        dynamic
      })),
      [
        { specifier: './exp', typeOnly: false, names: ['a'], dynamic: false },
        { specifier: './exp-t', typeOnly: true, names: ['U'], dynamic: false },
        { specifier: './exp-t2', typeOnly: true, names: [], dynamic: false },
        { specifier: './exp-all', typeOnly: false, names: null, dynamic: false },
        { specifier: './eq', typeOnly: false, names: null, dynamic: false },
        { specifier: './eq-t', typeOnly: true, names: null, dynamic: false },
        { specifier: './req', typeOnly: false, names: null, dynamic: true },
        { specifier: './dyn', typeOnly: false, names: null, dynamic: true },
        { specifier: null, typeOnly: false, names: null, dynamic: true },
        { specifier: null, typeOnly: false, names: null, dynamic: true }
      ]
    )
  })

  it("타입 위치 import('…') 는 typeOnly: true 로 수집하고 비리터럴 타입 인자는 무시한다", () => {
    const code = [
      "export type A = import('./a').A",
      'export type B = import(typeof x).B'
    ].join('\n')
    const imps = collectImports(parse(code))
    assert.deepEqual(
      imps.map(({ specifier, typeOnly }) => ({ specifier, typeOnly })),
      [{ specifier: './a', typeOnly: true }]
    )
  })

  it("new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다", () => {
    const code = [
      "const ok = new URL('./worker.ts', import.meta.url)",
      "const notNew = URL('./a.ts', import.meta.url)",
      "const notIdent = new 'URL'('./a.ts', import.meta.url)",
      "const otherCtor = new Foo('./a.ts', import.meta.url)",
      "const oneArg = new URL('./a.ts')",
      "const threeArgs = new URL('./a.ts', import.meta.url, extra)",
      'const nonLitFirst = new URL(getPath(), import.meta.url)',
      "const bareFirst = new URL('a.txt', import.meta.url)",
      "const httpFirst = new URL('https://example.com/a', import.meta.url)",
      "const wrongSecond = new URL('./a.ts', location.href)"
    ].join('\n')
    const imps = collectImports(parse(code))
    assert.deepEqual(
      imps.map(({ specifier, typeOnly, dynamic }) => ({ specifier, typeOnly, dynamic })),
      [{ specifier: './worker.ts', typeOnly: false, dynamic: false }]
    )
  })
})

describe('UT-02 resolveSpecifier', () => {
  it('패키지 · 자산 · 파일 확장자 · index · .d.ts · 미해석을 구분한다', () => {
    const root = mkdtempSync(join(tmpdir(), 'exec-imports-'))
    roots.push(root)
    const write = (rel) => {
      const full = join(root, rel)
      mkdirSync(dirname(full), { recursive: true })
      writeFileSync(full, 'export const x = 1\n')
    }
    write('src/agent/a.ts')
    write('src/agent/b.tsx')
    write('src/agent/c.mts')
    write('src/agent/sub/index.ts')
    write('src/agent/types.d.ts')
    mkdirSync(join(root, 'src/agent/dir-only'), { recursive: true })

    const from = 'src/agent/entry.ts'
    assert.deepEqual(resolveSpecifier(root, from, 'electron'), { package: 'electron' })
    assert.deepEqual(resolveSpecifier(root, from, './x.sql?raw'), { asset: './x.sql?raw' })
    assert.deepEqual(resolveSpecifier(root, from, './icon.png'), { asset: './icon.png' })
    assert.deepEqual(resolveSpecifier(root, from, './a'), { file: 'src/agent/a.ts' })
    assert.deepEqual(resolveSpecifier(root, from, './a.ts'), { file: 'src/agent/a.ts' })
    assert.deepEqual(resolveSpecifier(root, from, './b'), { file: 'src/agent/b.tsx' })
    assert.deepEqual(resolveSpecifier(root, from, './c'), { file: 'src/agent/c.mts' })
    assert.deepEqual(resolveSpecifier(root, from, './sub'), { file: 'src/agent/sub/index.ts' })
    assert.deepEqual(resolveSpecifier(root, from, './types'), { asset: './types' })
    assert.deepEqual(resolveSpecifier(root, from, './dir-only'), {
      unresolved: 'src/agent/dir-only'
    })
    assert.deepEqual(resolveSpecifier(root, from, './missing'), { unresolved: 'src/agent/missing' })
  })
})

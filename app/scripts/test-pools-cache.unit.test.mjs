// test-pools 분류 캐시 단위 테스트 (0349, 구현자 UT) — plan §10 규칙 칸 1~4 를 분기마다 잰다.
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  POOL_CACHE_FILE,
  partitionTestFiles,
  poolRulesFingerprint,
  readPoolCache,
  reusablePoolEntry
} from './test-pools.mjs'

const tempApp = () => mkdtempSync(join(tmpdir(), 'pools-cache-ut-'))
const cacheAt = (appDir) => join(appDir, POOL_CACHE_FILE)

describe('0349 칸 1 — 규칙 지문', () => {
  test('같은 소스는 같은 지문', () => {
    assert.equal(poolRulesFingerprint(['a', 'b']), poolRulesFingerprint(['a', 'b']))
  })
  test('첫 소스만 바뀌면 다른 지문', () => {
    assert.notEqual(poolRulesFingerprint(['a', 'b']), poolRulesFingerprint(['x', 'b']))
  })
  test('둘째 소스만 바뀌면 다른 지문', () => {
    assert.notEqual(poolRulesFingerprint(['a', 'b']), poolRulesFingerprint(['a', 'x']))
  })
  test("구분자로 경계를 구별한다 — ['ab','c'] ≠ ['a','bc']", () => {
    assert.notEqual(poolRulesFingerprint(['ab', 'c']), poolRulesFingerprint(['a', 'bc']))
  })
})

describe('0349 칸 2 — 빈 캐시 조건', () => {
  const rules = 'R'
  const dirs = []
  const withFile = (text) => {
    const dir = tempApp()
    dirs.push(dir)
    const path = join(dir, 'cache.json')
    if (text !== undefined) writeFileSync(path, text)
    return path
  }
  test('파일 없음 → {}', () => {
    assert.deepEqual(readPoolCache(join(tempApp(), 'missing.json'), rules), {})
  })
  test('JSON 아님 → {}', () => {
    assert.deepEqual(readPoolCache(withFile('{not json'), rules), {})
  })
  test('version 2 → {}', () => {
    assert.deepEqual(
      readPoolCache(
        withFile(
          JSON.stringify({ version: 2, rules, files: { a: { size: 1, mtimeMs: 1, reasons: [] } } })
        ),
        rules
      ),
      {}
    )
  })
  test('rules 다름 → {}', () => {
    assert.deepEqual(
      readPoolCache(withFile(JSON.stringify({ version: 1, rules: 'X', files: { a: {} } })), rules),
      {}
    )
  })
  for (const [label, files] of [
    ['null', null],
    ['배열', []],
    ['문자열', 'x']
  ]) {
    test(`files 가 ${label} → {}`, () => {
      assert.deepEqual(
        readPoolCache(withFile(JSON.stringify({ version: 1, rules, files })), rules),
        {}
      )
    })
  }
  test('맞으면 그 표를 돌려준다', () => {
    const files = { 'src/a.test.ts': { size: 1, mtimeMs: 2, reasons: [] } }
    assert.deepEqual(
      readPoolCache(withFile(JSON.stringify({ version: 1, rules, files })), rules),
      files
    )
  })
})

describe('0349 칸 3 — 항목 재사용', () => {
  const stat = { size: 10, mtimeMs: 20 }
  test('크기·시각 같고 사유 배열 → true', () => {
    assert.equal(reusablePoolEntry({ size: 10, mtimeMs: 20, reasons: ['sqlite'] }, stat), true)
  })
  test('크기만 다름 → false', () => {
    assert.equal(reusablePoolEntry({ size: 11, mtimeMs: 20, reasons: [] }, stat), false)
  })
  test('시각만 다름 → false', () => {
    assert.equal(reusablePoolEntry({ size: 10, mtimeMs: 21, reasons: [] }, stat), false)
  })
  test('사유가 배열이 아님 → false', () => {
    assert.equal(reusablePoolEntry({ size: 10, mtimeMs: 20, reasons: 'x' }, stat), false)
  })
  test('항목 undefined → false', () => {
    assert.equal(reusablePoolEntry(undefined, stat), false)
  })
  test('항목 null → false', () => {
    assert.equal(reusablePoolEntry(null, stat), false)
  })
  test('항목 문자열 → false', () => {
    assert.equal(reusablePoolEntry('x', stat), false)
  })
})

describe('0349 칸 4 — 쓰기 조건', () => {
  test('바뀐 것 없는 두 번째 실행은 캐시 파일을 다시 쓰지 않는다', () => {
    const app = tempApp()
    mkdirSync(join(app, 'src'), { recursive: true })
    writeFileSync(join(app, 'src', 'a.test.ts'), 'export {}\n')
    const first = partitionTestFiles(app)
    const path = cacheAt(app)
    const before = statSync(path).mtimeMs
    const text = readFileSync(path, 'utf8')
    const second = partitionTestFiles(app)
    assert.deepEqual(second, first)
    assert.equal(statSync(path).mtimeMs, before)
    assert.equal(readFileSync(path, 'utf8'), text)
    rmSync(app, { recursive: true, force: true })
  })
})

// 0349 AT-01 — 시험 풀 분류 캐시. 크기·수정 시각이 그대로인 시험 파일은 다시 읽지 않고, 바뀐 것만 다시 가른다.
// 보호 시험 원본(docs/handoff/0349-test-pool-cache/tests/) — 사본 `app/scripts/test-pools-cache.test.mjs` 는 고치지 않는다.
//
// "다시 읽지 않는다"는 내용만 바꾸고 크기·수정 시각을 그대로 둔 파일로 본다 — 읽었다면 새 내용대로 갈렸을 것이다.

import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, test } from 'node:test'
import { partitionTestFiles } from './test-pools.mjs'

/** 고정 수정 시각(초). 같은 크기·같은 시각이면 캐시의 분류를 다시 쓴다. */
const T = 1_700_000_000
/** unit 소스와, 같은 길이(18바이트)의 sqlite 신호 소스 — 다시 읽으면 io 다. */
const UNIT = 'expect(1).toBe(1)\n'
const SQLITE_SAME_SIZE = 'openDb(x)//xxxxxx\n'
const SQLITE = 'openDb(path)\n'

const cacheFile = (dir) => join(dir, 'node_modules', '.cache', 'orcinus-orca', 'test-pools.json')
const readCache = (dir) => JSON.parse(readFileSync(cacheFile(dir), 'utf8'))

function put(dir, rel, text, seconds = T) {
  const path = join(dir, rel)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
  utimesSync(path, seconds, seconds)
}

function withTree(files, body) {
  const dir = mkdtempSync(join(tmpdir(), 'orcinus-orca-pool-cache-'))
  try {
    for (const [rel, text] of Object.entries(files)) put(dir, rel, text)
    body(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe('시험 풀 분류 캐시 (0349 AT-01)', () => {
  test('크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다', () => {
    withTree({ 'src/a.test.ts': UNIT, 'src/db.test.ts': SQLITE }, (dir) => {
      const first = partitionTestFiles(dir)
      assert.deepEqual(first, {
        io: ['src/db.test.ts'],
        unit: ['src/a.test.ts'],
        ioSqlite: ['src/db.test.ts']
      })
      put(dir, 'src/a.test.ts', SQLITE_SAME_SIZE)
      assert.deepEqual(partitionTestFiles(dir), first)
    })
  })

  test('수정 시각만 또는 크기만 바뀐 파일은 다시 가른다', () => {
    withTree({ 'src/a.test.ts': UNIT, 'src/b.test.ts': UNIT, 'src/c.test.ts': UNIT }, (dir) => {
      partitionTestFiles(dir)
      put(dir, 'src/a.test.ts', SQLITE_SAME_SIZE, T + 60)
      put(dir, 'src/b.test.ts', SQLITE)
      assert.deepEqual(partitionTestFiles(dir), {
        io: ['src/a.test.ts', 'src/b.test.ts'],
        unit: ['src/c.test.ts'],
        ioSqlite: ['src/a.test.ts', 'src/b.test.ts']
      })
    })
  })

  test('분류 규칙의 지문이 다르면 모든 파일을 다시 가른다', () => {
    withTree({ 'src/a.test.ts': UNIT }, (dir) => {
      partitionTestFiles(dir)
      put(dir, 'src/a.test.ts', SQLITE_SAME_SIZE)
      writeFileSync(cacheFile(dir), JSON.stringify({ ...readCache(dir), rules: 'other-rules' }))
      assert.deepEqual(partitionTestFiles(dir).io, ['src/a.test.ts'])
    })
  })

  test('읽을 수 없는 캐시는 없는 것으로 본다 — 소스로 가르고 캐시를 다시 쓴다', () => {
    withTree({ 'src/a.test.ts': UNIT }, (dir) => {
      partitionTestFiles(dir)
      put(dir, 'src/a.test.ts', SQLITE_SAME_SIZE)
      writeFileSync(cacheFile(dir), '{ not json')
      assert.deepEqual(partitionTestFiles(dir).io, ['src/a.test.ts'])
      assert.deepEqual(Object.keys(readCache(dir).files), ['src/a.test.ts'])
    })
  })

  test('캐시를 쓸 수 없어도 분류는 그대로 돌려준다', () => {
    withTree({ 'src/a.test.ts': UNIT, 'src/db.test.ts': SQLITE }, (dir) => {
      mkdirSync(cacheFile(dir), { recursive: true })
      const expected = {
        io: ['src/db.test.ts'],
        unit: ['src/a.test.ts'],
        ioSqlite: ['src/db.test.ts']
      }
      assert.deepEqual(partitionTestFiles(dir), expected)
      assert.deepEqual(partitionTestFiles(dir), expected)
    })
  })

  test('지운 시험 파일은 결과와 캐시에서 빠지고, 더한 파일은 들어간다', () => {
    withTree({ 'src/a.test.ts': UNIT, 'src/b.test.ts': UNIT }, (dir) => {
      partitionTestFiles(dir)
      unlinkSync(join(dir, 'src/b.test.ts'))
      assert.deepEqual(partitionTestFiles(dir), { io: [], unit: ['src/a.test.ts'], ioSqlite: [] })
      assert.deepEqual(Object.keys(readCache(dir).files), ['src/a.test.ts'])
      put(dir, 'scripts/e2e/c.test.ts', UNIT)
      assert.deepEqual(partitionTestFiles(dir), {
        io: ['scripts/e2e/c.test.ts'],
        unit: ['src/a.test.ts'],
        ioSqlite: []
      })
      assert.deepEqual(Object.keys(readCache(dir).files).sort(), [
        'scripts/e2e/c.test.ts',
        'src/a.test.ts'
      ])
    })
  })
})

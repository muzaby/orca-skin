// 0349 IT-01 — vitest 설정 로드(실제 경로)가 앱의 분류 캐시를 쓰고, 그 분류는 소스로 가른 것과 같다.
// 보호 시험 원본(docs/handoff/0349-test-pool-cache/tests/) — 사본 `app/scripts/test-pools-cache.integration.test.mjs` 는 고치지 않는다.
//
// vitest 는 설정(`vitest.config.ts`)과 그 import 를 묶어서 읽는다. 묶인 설정과 plain node 가 같은 규칙 지문을 내야
// 둘이 번갈아 돌아도 캐시를 서로 버리지 않는다 — 마지막 단언이 그것을 본다(바뀐 것이 없으면 다시 쓰지 않는다).

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { classifyTestSource, partitionTestFiles, TEST_ROOTS } from './test-pools.mjs'

const APP = fileURLToPath(new URL('..', import.meta.url))
const CACHE = join(APP, 'node_modules', '.cache', 'orcinus-orca', 'test-pools.json')

function listedTestFiles() {
  return TEST_ROOTS.filter((root) => existsSync(join(APP, root)))
    .flatMap((root) =>
      readdirSync(join(APP, root), { recursive: true, encoding: 'utf8' })
        .filter((entry) => entry.endsWith('.test.ts'))
        .map((entry) => `${root}/${entry.split(sep).join('/')}`)
    )
    .sort()
}

test('vitest 설정 로드가 앱의 분류 캐시를 쓰고, 캐시의 분류는 소스로 가른 것과 같다 (0349 IT-01)', () => {
  rmSync(CACHE, { force: true })
  const run = spawnSync(
    process.execPath,
    ['node_modules/vitest/vitest.mjs', 'run', '--passWithNoTests', 'oo-0349-no-such-test-file'],
    { cwd: APP, encoding: 'utf8' }
  )
  assert.equal(run.status, 0, run.stdout + run.stderr)
  assert.ok(existsSync(CACHE), '설정을 읽은 vitest 가 캐시를 남긴다')

  const cache = JSON.parse(readFileSync(CACHE, 'utf8'))
  const files = listedTestFiles()
  assert.deepEqual(Object.keys(cache.files).sort(), files)
  for (const rel of files) {
    const { reasons } = classifyTestSource(readFileSync(join(APP, rel), 'utf8'), rel)
    assert.deepEqual(cache.files[rel].reasons, reasons, rel)
  }

  const written = statSync(CACHE).mtimeMs
  partitionTestFiles(APP)
  assert.equal(statSync(CACHE).mtimeMs, written, '묶인 설정과 plain node 가 같은 규칙 지문을 쓴다')
})

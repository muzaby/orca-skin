// 0341 ST-01 — 실행 중 소스 읽기 가드의 수명주기 (보호 시험 · 사본 app/scripts/test-boundary-runtime.test.mjs).
//
// 실제 vitest 설정(app/vitest.config.ts — setupFiles · 프로젝트 · include)으로 자식 vitest 를 띄워
// 시험이 다른 실행 주체의 소스를 fs 로 읽으면 그 시험이 red 가 되는지 본다. 읽기는 수집(최상위) ·
// beforeAll · 시험 본문(동기·비동기) · afterAll 어디서 일어나도 잡히고, 시험 코드가 오류를 삼켜도
// red 다. 허용 주체(자기 · node · shared)와 src 밖, 그리고 정책 스윕 자리(scripts/policy/)는 통과한다.
// 가드는 unit(threads)·io(forks) 두 풀 모두에 걸린다 — io 신호가 있는 탐침이 forks 에서 돌며 red 다.
// red 의 원인이 가드임을 가르려고 실패 문구에 읽은 경로(app 기준 posix)가 있어야 한다.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, describe, it } from 'node:test'

const APP = fileURLToPath(new URL('..', import.meta.url))
const TAG = `__0341_guard_probe_${randomBytes(4).toString('hex')}__`
const DATA_DIR = join(APP, 'src', 'data', TAG)
const POLICY_DIR = join(APP, 'scripts', 'policy')
const POLICY_FILE = join(POLICY_DIR, `${TAG}.test.ts`)
const AGENT_FILE = 'src/agent/app/agent-host/entry.ts'
const AGENT_DIR = 'src/agent/app/agent-host'
const abs = (rel) => JSON.stringify(join(APP, ...rel.split('/')))
const posix = (p) => p.split(sep).join('/')

const CROSS_CASES = [
  ['named readFileSync', AGENT_FILE],
  ['swallowed readFileSync', AGENT_FILE],
  ['default fs.readFileSync', AGENT_FILE],
  ['fs/promises readFile', AGENT_FILE],
  ['readdirSync directory', AGENT_DIR]
]

const probes = {
  [join(DATA_DIR, 'cross.test.ts')]: `
import fs, { readFileSync, readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { it } from 'vitest'
const AGENT = ${abs(AGENT_FILE)}
const AGENT_DIR = ${abs(AGENT_DIR)}
it('named readFileSync', () => {
  readFileSync(AGENT, 'utf8')
})
it('swallowed readFileSync', () => {
  try {
    readFileSync(AGENT, 'utf8')
  } catch {
    // 시험 코드가 오류를 삼켜도 가드가 시험을 red 로 만든다
  }
})
it('default fs.readFileSync', () => {
  try {
    fs.readFileSync(AGENT, 'utf8')
  } catch {
    // 삼킴
  }
})
it('fs/promises readFile', async () => {
  await readFile(AGENT, 'utf8').catch(() => undefined)
})
it('readdirSync directory', () => {
  try {
    readdirSync(AGENT_DIR)
  } catch {
    // 삼킴
  }
})
it('allowed reads', () => {
  readFileSync(${abs('src/data/app/data-host/entry.ts')}, 'utf8')
  readFileSync(${abs('src/node/app/host-process.ts')}, 'utf8')
  readFileSync(${abs('src/shared/ipc.ts')}, 'utf8')
  readFileSync(${abs('scripts/test-time.mjs')}, 'utf8')
  readdirSync(${abs('src')})
})
`,
  [join(DATA_DIR, 'top-level.test.ts')]: `
import { readFileSync } from 'node:fs'
import { it } from 'vitest'
try {
  readFileSync(${abs(AGENT_FILE)}, 'utf8')
} catch {
  // 수집 중 읽기 — 삼켜도 이 파일이 red 다
}
it('trivial after top-level read', () => {})
`,
  [join(DATA_DIR, 'hook.test.ts')]: `
import { readFileSync } from 'node:fs'
import { beforeAll, it } from 'vitest'
beforeAll(() => {
  try {
    readFileSync(${abs(AGENT_FILE)}, 'utf8')
  } catch {
    // 훅 안의 읽기 — 삼켜도 이 파일이 red 다
  }
})
it('trivial after hook read', () => {})
`,
  [join(DATA_DIR, 'after-all.test.ts')]: `
import { readFileSync } from 'node:fs'
import { afterAll, it } from 'vitest'
afterAll(() => {
  try {
    readFileSync(${abs(AGENT_FILE)}, 'utf8')
  } catch {
    // 마지막 시험 뒤 읽기 — 삼켜도 이 파일이 red 다
  }
})
it('passes before afterAll read', () => {})
`,
  [join(DATA_DIR, 'io-pool.test.ts')]: `
import { readFileSync } from 'node:fs'
import { isMainThread } from 'node:worker_threads'
import { it } from 'vitest'
it('forks pool', () => {
  // io 신호(process.env.TZ — test-pools.mjs TIMEZONE)가 이 파일을 io(forks) 풀로 보낸다
  if (process.env.TZ === '__0341_never__') return
  if (!isMainThread) throw new Error('io 풀(forks)이 아니다 — 워커 스레드에서 돌았다')
})
it('io pool cross read', () => {
  try {
    readFileSync(${abs(AGENT_FILE)}, 'utf8')
  } catch {
    // 삼킴
  }
})
`,
  [join(DATA_DIR, 'clean.test.ts')]: `
import { readFileSync } from 'node:fs'
import { it } from 'vitest'
it('reads only its own subject', () => {
  readFileSync(${abs('src/data/app/data-host/entry.ts')}, 'utf8')
})
`,
  [POLICY_FILE]: `
import { readFileSync } from 'node:fs'
import { it } from 'vitest'
it('policy sweep reads every subject', () => {
  for (const file of [${abs(AGENT_FILE)}, ${abs('src/data/app/data-host/entry.ts')}, ${abs('src/renderer/src/main.tsx')}])
    readFileSync(file, 'utf8')
})
`
}

let report
let reportDir
let createdPolicyDir = false

const rel = (file) => posix(relative(APP, file))
const resultOf = (file) =>
  report.testResults.find((r) => posix(relative(APP, r.name)) === rel(file))
const messagesOf = (result) =>
  [result.message ?? '', ...result.assertionResults.flatMap((a) => a.failureMessages ?? [])].join(
    '\n'
  )

describe('실행 중 소스 읽기 가드 — 실제 vitest 설정', () => {
  before(() => {
    createdPolicyDir = !existsSync(POLICY_DIR)
    for (const [file, source] of Object.entries(probes)) {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, source)
    }
    reportDir = mkdtempSync(join(tmpdir(), 'oo-0341-guard-report-'))
    const out = join(reportDir, 'report.json')
    const run = spawnSync(
      process.execPath,
      [
        join(APP, 'node_modules', 'vitest', 'vitest.mjs'),
        'run',
        TAG,
        '--reporter=json',
        '--outputFile',
        out
      ],
      { cwd: APP, encoding: 'utf8', timeout: 180_000, maxBuffer: 64 * 1024 * 1024 }
    )
    assert.ok(
      existsSync(out),
      `vitest 보고서가 없다 (code ${run.status}):\n${run.stdout}\n${run.stderr}`
    )
    report = JSON.parse(readFileSync(out, 'utf8'))
  })

  after(() => {
    rmSync(DATA_DIR, { recursive: true, force: true })
    rmSync(POLICY_FILE, { force: true })
    if (createdPolicyDir) rmSync(POLICY_DIR, { recursive: true, force: true })
    if (reportDir) rmSync(reportDir, { recursive: true, force: true })
  })

  it('probe 파일 일곱이 모두 수집된다 — 정책 스윕 자리(scripts/policy/)도 vitest 가 돈다', () => {
    for (const file of Object.keys(probes)) assert.ok(resultOf(file), `수집되지 않음: ${rel(file)}`)
  })

  for (const [title, target] of CROSS_CASES) {
    it(`시험 본문의 교차 읽기(${title})는 red 이고 실패 문구에 ${target} 가 있다`, () => {
      const result = resultOf(join(DATA_DIR, 'cross.test.ts'))
      const assertion = result.assertionResults.find((a) => a.title === title)
      assert.ok(assertion, `시험 없음: ${title}`)
      assert.equal(assertion.status, 'failed', `${title} 가 통과했다`)
      assert.ok(
        assertion.failureMessages.join('\n').includes(target),
        assertion.failureMessages.join('\n')
      )
    })
  }

  it('허용 주체·src 밖·src 목록 읽기는 통과한다', () => {
    const result = resultOf(join(DATA_DIR, 'cross.test.ts'))
    const assertion = result.assertionResults.find((a) => a.title === 'allowed reads')
    assert.equal(assertion?.status, 'passed', assertion?.failureMessages.join('\n'))
    assert.equal(resultOf(join(DATA_DIR, 'clean.test.ts')).status, 'passed')
  })

  for (const name of ['top-level.test.ts', 'hook.test.ts', 'after-all.test.ts']) {
    it(`${name} — 시험 본문 밖의 교차 읽기도 그 파일을 red 로 만든다`, () => {
      const result = resultOf(join(DATA_DIR, name))
      assert.equal(result.status, 'failed', `${name} 가 통과했다`)
      assert.ok(messagesOf(result).includes(AGENT_FILE), messagesOf(result))
    })
  }

  it('io(forks) 풀의 시험도 교차 읽기가 red 다 — 가드는 두 풀의 setup 에 다 걸린다', () => {
    const result = resultOf(join(DATA_DIR, 'io-pool.test.ts'))
    const forks = result.assertionResults.find((a) => a.title === 'forks pool')
    assert.equal(
      forks?.status,
      'passed',
      `io 풀에서 돌지 않았다: ${forks?.failureMessages.join('\n')}`
    )
    const read = result.assertionResults.find((a) => a.title === 'io pool cross read')
    assert.equal(read?.status, 'failed', 'io 풀의 교차 읽기가 통과했다')
    assert.ok(read.failureMessages.join('\n').includes(AGENT_FILE), read.failureMessages.join('\n'))
  })

  it('정책 스윕 자리(scripts/policy/)의 시험은 모든 주체의 소스를 읽어도 통과한다', () => {
    const result = resultOf(POLICY_FILE)
    assert.equal(result.status, 'passed', messagesOf(result))
    assert.ok(result.assertionResults.every((a) => a.status === 'passed'))
  })
})

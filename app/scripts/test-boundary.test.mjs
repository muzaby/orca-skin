// 0341 IT-01 — 시험 경계 규칙 (n) 의 판정 계약 (보호 시험 · 사본 app/scripts/test-boundary.test.mjs).
//
// 시험 소스(`TEST_FILE` — *.test·*.testfixture·*.testlib·*.testHarness)는 자기 실행 주체와 그 아래
// 공용 영역만 참조한다. 판정은 production 규칙 (e) 와 같은 방향표(TEST_ALLOWED)를 쓰고,
// 형식 전용 import 는 면제, 판정할 수 없는 참조(리터럴이 아닌 지정자 · 풀리지 않는 경로)는 위반이다.
// `scripts/policy/`(저장소 규칙 스윕)·`scripts/e2e/`(실제 CLI 통합)는 등록 표(ALLOWED.n)로만 둔다.
//
// 진입점(plan §10): ui-thread-rules.mjs — TEST_ALLOWED · judgeSourceRead · RULES · RULE_IDS · ALLOWED.n
//                    check-ui-thread.mjs — checkTestBoundary({ root, registry }) → { violations, findings }
// 위반 하나 = { rule: 'n', file(root 기준 posix), line(참조 줄, 파일 단위 위반은 0), detail }.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { checkTestBoundary } from './check-ui-thread.mjs'
import { ALLOWED, TEST_ALLOWED, TEST_FILE, judgeSourceRead } from './ui-thread-rules.mjs'

describe('TEST_ALLOWED — 시험이 참조할 수 있는 실행 주체', () => {
  it('production 방향과 같다: 주체 자신 + 그 아래 공용 영역만', () => {
    assert.deepEqual(TEST_ALLOWED, {
      main: ['main', 'node', 'shared'],
      agent: ['agent', 'node', 'shared'],
      data: ['data', 'node', 'shared'],
      node: ['node', 'shared'],
      preload: ['preload', 'shared'],
      renderer: ['renderer', 'shared'],
      shared: ['shared']
    })
  })
})

describe('judgeSourceRead — 실행 중 소스 읽기 판정(런타임 가드의 순수부)', () => {
  // [시험 파일, 읽은 경로(app 기준 posix), 위반인가]
  const cases = [
    ['src/data/x.test.ts', 'src/agent/app/context.ts', true],
    ['src/data/x.test.ts', 'src/agent', true],
    ['src/data/x.test.ts', 'src/agentic/y.ts', true],
    ['src/data/x.test.ts', 'src/data/y.ts', false],
    ['src/data/x.test.ts', 'src/node/y.ts', false],
    ['src/data/x.test.ts', 'src/shared/y.ts', false],
    ['src/data/x.test.ts', 'src', false],
    ['src/data/x.test.ts', 'scripts/test-time.mjs', false],
    ['src/data/x.test.ts', '../docs/handoff/INDEX.md', false],
    ['src/agent/x.test.ts', 'src/data/infra/db/migrate.ts', true],
    ['src/agent/x.test.ts', 'src/main/index.ts', true],
    ['src/renderer/src/a.test.ts', 'src/node/infra/x.ts', true],
    ['src/renderer/src/a.test.ts', 'src/shared/ipc.ts', false],
    ['src/renderer/src/a.test.ts', 'src/renderer/index.html', false],
    ['src/node/a.test.ts', 'src/main/index.ts', true],
    ['src/node/a.test.ts', 'src/agent/x.ts', true],
    ['src/shared/a.test.ts', 'src/node/x.ts', true],
    ['src/main/a.test.ts', 'src/node/x.ts', false],
    ['src/main/a.test.ts', 'src/data/x.ts', true],
    ['src/preload/a.test.ts', 'src/shared/x.ts', false],
    ['src/preload/a.test.ts', 'src/renderer/src/x.ts', true],
    ['scripts/policy/p.test.ts', 'src/agent/app/context.ts', false],
    ['scripts/e2e/e.test.ts', 'src/data/x.ts', false]
  ]
  for (const [testFile, target, violation] of cases) {
    it(`${testFile} 가 ${target} 를 읽음 → ${violation ? '위반' : '허용'}`, () => {
      const verdict = judgeSourceRead(testFile, target)
      if (violation) {
        assert.equal(typeof verdict, 'string')
        assert.ok(verdict.includes(target), `판정 문구에 읽은 경로가 있어야 한다: ${verdict}`)
      } else {
        assert.equal(verdict, null)
      }
    })
  }
})

describe('checkTestBoundary — 임시 트리의 정적 참조 판정', () => {
  let root
  const files = {
    // 참조 대상(제품 파일)
    'src/agent/own.ts': ['export const own = 1'],
    'src/agent/a.ts': ['export const a = 1'],
    'src/agent/prod.ts': ["import { d } from '../data/d'", 'export const prod = d'],
    'src/agentic/y.ts': ['export const y = 1'],
    'src/data/d.ts': ['export const d = 1', 'export type D = number'],
    'src/data/dir/inner.ts': ['export const inner = 1'],
    'src/node/n.ts': ['export const n = 1'],
    'src/shared/s.ts': ['export const s = 1'],
    'src/main/m.ts': ['export const m = 1'],
    'src/preload/p.ts': ['export const p = 1'],
    'src/renderer/src/r.ts': ['export const r = 1'],
    'scripts/test-time.mjs': ['export const t = 1'],
    // 에이전트 시험 — 줄마다 참조 하나
    'src/agent/refs.test.ts': [
      "import { describe, it, vi } from 'vitest'", //                 1 패키지
      "import { join } from 'node:path'", //                          2 패키지
      "import { own } from './own'", //                               3 자기 주체
      "import { n } from '../node/n'", //                             4 공용
      "import { s } from '../shared/s'", //                           5 공용
      "import { t } from '../../scripts/test-time.mjs'", //           6 src 밖
      "import type { D } from '../data/d'", //                        7 형식 전용
      "export type { D as D2 } from '../data/d'", //                  8 형식 전용
      "import { d } from '../data/d'", //                             9 위반
      "vi.mock('../data/d', () => ({ d: 2 }))", //                    10 위반
      "const lazy = () => import('../data/d')", //                    11 위반
      "const req = () => require('../main/m')", //                    12 위반
      "const name = './own'", //                                      13
      'const dyn = () => import(name)', //                            14 위반(리터럴 아님)
      'vi.mock(name)', //                                             15 위반(리터럴 아님)
      "import missing from './missing'", //                           16 위반(풀리지 않음)
      "import raw from '../data/d.ts?raw'", //                        17 위반
      "const file = new URL('../data/d.ts', import.meta.url)", //     18 위반
      "const dir = new URL('../data/dir', import.meta.url)", //       19 위반(디렉터리)
      "const root = new URL('..', import.meta.url)", //               20 상위 디렉터리 — 런타임 가드 몫
      "const actual = () => vi.importActual('../renderer/src/r')", // 21 위반
      "vi.mock('electron', () => ({}))", //                           22 패키지
      "import { y } from '../agentic/y'", //                          23 위반(주체 아닌 src 영역)
      "describe('refs', () => { it('x', () => { void [join, own, n, s, t, d, lazy, req, dyn, missing, raw, file, dir, root, actual, y] }) })"
    ],
    'src/agent/helper.testfixture.ts': ["export { d } from '../data/d'", 'export const ok = 1'],
    'src/data/support.testlib.ts': ["import { a } from '../agent/a'", 'export const support = a'],
    'src/data/d.test.ts': [
      "import { d } from './d'",
      "import { n } from '../node/n'",
      "import { a } from '../agent/a'"
    ],
    'src/renderer/src/r.test.ts': [
      "import { s } from '../../shared/s'",
      "import { n } from '../../node/n'",
      "import { r } from './r'"
    ],
    'src/renderer/src/view.test.tsx': ["import { a } from '../../agent/a'"],
    'src/node/n.test.ts': [
      "import { s } from '../shared/s'",
      "import { m } from '../main/m'",
      "import { a } from '../agent/a'"
    ],
    'src/node/legacy.test.mjs': ["import { a } from '../agent/a.ts'"],
    'src/shared/s.test.ts': ["import { s } from './s'", "import { n } from '../node/n'"],
    'src/main/m.test.ts': [
      "import { n } from '../node/n'",
      "import { s } from '../shared/s'",
      "import { d } from '../data/d'"
    ],
    'src/preload/p.test.ts': [
      "import { s } from '../shared/s'",
      "import { r } from '../renderer/src/r'",
      "import { n } from '../node/n'"
    ],
    // 실행 주체 밖에 놓인 시험
    'src/stray.test.ts': ["import { it } from 'vitest'"],
    // src 밖 — 등록 표로만 두는 자리와 판정하지 않는 자리
    'scripts/policy/registered.test.ts': ["import { d } from '../../src/data/d'"],
    'scripts/policy/unregistered.test.ts': ["import { d } from '../../src/data/d'"],
    'scripts/e2e/registered.test.ts': ["import { a } from '../../src/agent/a'"],
    'scripts/plain.test.mjs': ["import { d } from '../src/data/d.ts'"]
  }
  const registry = {
    policy: [
      { file: 'scripts/policy/registered.test.ts', reason: 'probe — 저장소 규칙 스윕' },
      { file: 'scripts/policy/gone.test.ts', reason: 'probe — 파일이 없는 등록' }
    ],
    e2e: [{ file: 'scripts/e2e/registered.test.ts', reason: '' }]
  }
  const expected = [
    ...[9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 21, 23].map(
      (line) => `src/agent/refs.test.ts:${line}`
    ),
    'src/agent/helper.testfixture.ts:1',
    'src/data/support.testlib.ts:1',
    'src/data/d.test.ts:3',
    'src/renderer/src/r.test.ts:2',
    'src/renderer/src/view.test.tsx:1',
    'src/node/n.test.ts:2',
    'src/node/n.test.ts:3',
    'src/node/legacy.test.mjs:1',
    'src/shared/s.test.ts:2',
    'src/main/m.test.ts:3',
    'src/preload/p.test.ts:2',
    'src/preload/p.test.ts:3',
    'src/stray.test.ts:0',
    'scripts/policy/unregistered.test.ts:0',
    'scripts/policy/gone.test.ts:0',
    'scripts/e2e/registered.test.ts:0'
  ].sort()

  before(() => {
    root = mkdtempSync(join(tmpdir(), 'oo-0341-test-boundary-'))
    for (const [file, lines] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), `${lines.join('\n')}\n`)
    }
  })
  after(() => rmSync(root, { recursive: true, force: true }))

  it('위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다', () => {
    const { violations } = checkTestBoundary({ root, registry })
    for (const v of violations) assert.equal(v.rule, 'n', `규칙 칸: ${JSON.stringify(v)}`)
    const actual = [...new Set(violations.map((v) => `${v.file}:${v.line}`))].sort()
    assert.deepEqual(actual, expected)
  })

  it('위반마다 사유 문구가 있다', () => {
    const { violations } = checkTestBoundary({ root, registry })
    for (const v of violations)
      assert.ok(typeof v.detail === 'string' && v.detail.length > 0, JSON.stringify(v))
  })

  it('production 파일의 교차 import 는 규칙 (n) 의 대상이 아니다 — 규칙 (e) 몫', () => {
    const { violations } = checkTestBoundary({ root, registry })
    assert.ok(!violations.some((v) => v.file === 'src/agent/prod.ts'))
  })

  it('등록 표가 비면 정책·통합 자리의 모든 시험 파일이 위반이다', () => {
    const { violations } = checkTestBoundary({ root, registry: { policy: [], e2e: [] } })
    const files = new Set(violations.map((v) => v.file))
    for (const file of [
      'scripts/policy/registered.test.ts',
      'scripts/policy/unregistered.test.ts',
      'scripts/e2e/registered.test.ts'
    ])
      assert.ok(files.has(file), `${file} 가 위반이어야 한다`)
    assert.ok(
      !files.has('scripts/plain.test.mjs'),
      'policy·e2e 밖의 scripts 시험은 판정하지 않는다'
    )
  })
})

describe('ALLOWED.n — 등록 표 형상', () => {
  it('policy·e2e 두 칸이고 항목마다 file·reason 을 갖는다', () => {
    assert.deepEqual(Object.keys(ALLOWED.n).sort(), ['e2e', 'policy'])
    for (const [kind, dir] of [
      ['policy', 'scripts/policy/'],
      ['e2e', 'scripts/e2e/']
    ]) {
      assert.ok(Array.isArray(ALLOWED.n[kind]), kind)
      for (const entry of ALLOWED.n[kind]) {
        assert.ok(entry.file.startsWith(dir), `${kind} 등록은 ${dir} 아래다: ${entry.file}`)
        assert.ok(TEST_FILE.test(entry.file), `시험 파일 이름이다: ${entry.file}`)
        assert.ok(
          typeof entry.reason === 'string' && entry.reason.trim().length > 0,
          `사유: ${entry.file}`
        )
      }
    }
  })
})

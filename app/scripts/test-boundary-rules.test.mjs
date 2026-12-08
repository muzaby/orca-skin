// 0341 UT-01 — 시험 경계 규칙 (n) 의 판정 단위 시험 (MD-01 · C1·C2 oracle).
//
// plan §10 "규칙 칸 → UT 입력 칸" 표의 분기마다 그 분기로 가는 입력을 하나씩 둔다. 보호 시험(IT-01)은 한 트리의
// 정확한 위반 집합을 보고, 여기서는 분기마다 따로 본다 — 한 분기를 지우면 정확히 그 분기의 시험이 red 다.
import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { after, describe, it } from 'node:test'
import { checkTestBoundary, ifPresent, walk, walkTests } from './check-ui-thread.mjs'
import {
  TEST_ALLOWED,
  judgeSourceRead,
  normalizeTestPath,
  testSubjectOf
} from './ui-thread-rules.mjs'

const roots = []
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

// 시험이 가리킬 수 있는 제품 파일 — 주체마다 하나, 디렉터리 대상은 `dir/inner.ts`.
const PRODUCT = {
  'src/main/p.ts': 'export const p = 1',
  'src/agent/p.ts': 'export const p = 1',
  'src/agent/dir/inner.ts': 'export const p = 1',
  'src/data/p.ts': 'export const p = 1',
  'src/data/dir/inner.ts': 'export const p = 1',
  'src/node/p.ts': 'export const p = 1',
  'src/shared/p.ts': 'export const p = 1',
  'src/shared/dir/inner.ts': 'export const p = 1',
  'src/preload/p.ts': 'export const p = 1',
  'src/renderer/src/p.ts': 'export const p = 1',
  'src/agentic/y.ts': 'export const y = 1',
  'scripts/helper.mjs': 'export const h = 1',
  'package.json': '{}'
}
const NO_REGISTRY = { policy: [], e2e: [] }

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'oo-0341-ut-'))
  roots.push(root)
  for (const [file, text] of Object.entries({ ...PRODUCT, ...files })) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), `${text}\n`)
  }
  return root
}

/** 시험 파일 하나(`file`)에 `lines` 를 쓰고 판정한다 — 위반을 `줄` 목록으로 돌려준다. */
function lines(file, body, registry = NO_REGISTRY, extra = {}) {
  const root = tree({ [file]: body.join('\n'), ...extra })
  const { violations, findings } = checkTestBoundary({ root, registry })
  return { violations, findings, at: violations.filter((v) => v.file === file).map((v) => v.line) }
}

const AGENT = 'src/agent/a.test.ts'
// 시험 주체별 위치 — renderer 는 `src/renderer/src/` 아래다.
const TEST_AT = (subject) =>
  subject === 'renderer' ? 'src/renderer/src/a.test.ts' : `src/${subject}/a.test.ts`
const SPEC = (subject, target) => {
  const from = TEST_AT(subject).split('/').slice(0, -1)
  const to = (target === 'renderer' ? 'src/renderer/src/p' : `src/${target}/p`).split('/')
  let i = 0
  while (i < from.length && i < to.length && from[i] === to[i]) i += 1
  return [...Array(from.length - i).fill('..'), ...to.slice(i)].join('/')
}

describe('규칙 칸 — 대상 주체가 허용 방향표 안이면 허용, 밖이면 위반(주체 7 × 대상 7)', () => {
  // 방향표를 이 시험이 독립으로 적는다 — TEST_ALLOWED 를 읽어 기대를 만들면 표를 지워도 통과한다.
  const MATRIX = {
    main: ['main', 'node', 'shared'],
    agent: ['agent', 'node', 'shared'],
    data: ['data', 'node', 'shared'],
    node: ['node', 'shared'],
    preload: ['preload', 'shared'],
    renderer: ['renderer', 'shared'],
    shared: ['shared']
  }
  const SUBJECTS = Object.keys(MATRIX)

  it('방향표 TEST_ALLOWED 는 이 행렬과 같다', () => assert.deepEqual(TEST_ALLOWED, MATRIX))

  for (const subject of SUBJECTS)
    for (const target of SUBJECTS) {
      const allowed = MATRIX[subject].includes(target)
      it(`${subject} 시험이 ${target} 를 import → ${allowed ? '허용' : '위반'}`, () => {
        const { at, violations } = lines(TEST_AT(subject), [
          `import { p } from '${SPEC(subject, target)}'`,
          'void p'
        ])
        assert.deepEqual(at, allowed ? [] : [1])
        if (!allowed)
          assert.ok(violations[0].detail.includes(`src/${target}`), violations[0].detail)
      })
    }

  it('주체가 아닌 src 영역(src/agentic)은 위반이다', () => {
    const { at, violations } = lines(AGENT, ["import { y } from '../agentic/y'", 'void y'])
    assert.deepEqual(at, [1])
    assert.ok(violations[0].detail.includes('src/agentic'), violations[0].detail)
  })
})

describe('규칙 칸 — src 자체·그 조상·src 밖은 허용', () => {
  it('src 자체와 앱 루트를 가리키는 new URL 은 판정하지 않는다', () => {
    assert.deepEqual(
      lines(AGENT, [
        "const a = new URL('..', import.meta.url)",
        "const b = new URL('../..', import.meta.url)"
      ]).at,
      []
    )
  })

  it('src 밖(scripts · 앱 루트 파일 · 패키지 · node:)은 허용이다', () => {
    const body = [
      "import { h } from '../../scripts/helper.mjs'",
      "const pkg = new URL('../../package.json', import.meta.url)",
      "import { join } from 'node:path'",
      "import { it } from 'vitest'",
      'void [h, pkg, join, it]'
    ]
    assert.deepEqual(lines(AGENT, body).at, [])
  })
})

describe('규칙 칸 — 참조 형태', () => {
  it('형식 전용 import·export-from 은 면제이고 값이 섞이면 위반이다', () => {
    const { at, findings } = lines(AGENT, [
      "import type { D } from '../data/p'", //                1 면제
      "export type { D as D2 } from '../data/p'", //          2 면제
      "import { type D3 } from '../data/p'", //               3 면제(이름이 전부 type)
      "import { type D4, p } from '../data/p'", //            4 위반(값이 섞임)
      "export * from '../data/p'", //                         5 위반
      "export { p as q } from '../data/p'", //                6 위반
      "import x = require('../data/p')", //                   7 위반
      "import D5 from '../data/p'", //                        8 위반(default)
      "import '../data/p'" //                                  9 위반(부작용)
    ])
    assert.deepEqual(at, [4, 5, 6, 7, 8, 9])
    const exempt = findings.filter(
      (f) => f.ok && f.file === AGENT && f.detail.startsWith('형식 전용')
    )
    assert.deepEqual(exempt.map((f) => f.line).sort(), [1, 2, 3])
  })

  it('동적 import·require 는 값 참조다', () => {
    assert.deepEqual(
      lines(AGENT, ["const a = () => import('../data/p')", "const b = () => require('../data/p')"])
        .at,
      [1, 2]
    )
  })

  it('vi.mock 류 여섯 호출의 리터럴 지정자를 모두 판정한다', () => {
    const body = ['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'].map(
      (name) => `vi.${name}('../data/p')`
    )
    assert.deepEqual(lines(AGENT, body).at, [1, 2, 3, 4, 5, 6])
  })

  it('vi.mock 의 자기 주체·공용·패키지 대상은 허용이다', () => {
    const body = ["vi.mock('./own')", "vi.mock('../shared/p')", "vi.mock('electron', () => ({}))"]
    assert.deepEqual(
      lines(AGENT, body, NO_REGISTRY, { 'src/agent/own.ts': 'export const o = 1' }).at,
      []
    )
  })

  it('vi 가 아닌 호출·다른 vi 메서드는 참조로 세지 않는다', () => {
    assert.deepEqual(
      lines(AGENT, ["vi.fn('../data/p')", "other.mock('../data/p')", "vi.hoisted('../data/p')"]).at,
      []
    )
  })

  it('받는 쪽이 식별자 vi 가 아니면 글자가 vi 여도 참조로 세지 않는다', () => {
    assert.deepEqual(lines(AGENT, ["'vi'.mock('../data/p')", '`vi`.doMock(`../data/p`)']).at, [])
  })

  it('vi.mock(import(…)) 는 동적 import 하나로 센다', () => {
    const { violations } = lines(AGENT, ["vi.mock(import('../data/p'))"])
    assert.equal(violations.filter((v) => v.file === AGENT).length, 1)
  })

  it('.ts 의 타입 단언(<T>x)과 .tsx 의 JSX 를 각자 문법으로 읽어 뒤의 참조를 놓치지 않는다', () => {
    assert.deepEqual(lines(AGENT, ['const a = <any>1', "vi.mock('../data/p')"]).at, [2])
    const tsx = lines('src/agent/a.test.tsx', [
      "const el = <div>{vi.mock('../data/p')}</div>",
      "vi.mock('../data/p')"
    ])
    assert.deepEqual(tsx.at, [1, 2])
  })

  it('?query 는 떼고 판정한다', () => {
    assert.deepEqual(
      lines(AGENT, ["import a from '../data/p.ts?raw'", "import b from '../shared/p.ts?raw'"]).at,
      [1]
    )
  })

  it('디렉터리 대상은 디렉터리의 주체로 판정한다', () => {
    const body = [
      "const a = new URL('../data/dir', import.meta.url)",
      "const b = new URL('../shared/dir', import.meta.url)"
    ]
    assert.deepEqual(lines(AGENT, body).at, [1])
  })

  it('TS 의 .js 지정자는 같은 이름의 .ts 로 푼다', () => {
    assert.deepEqual(lines(AGENT, ["import { p } from '../data/p.js'", 'void p']).at, [1])
  })
})

describe('규칙 칸 — 판정 못 하는 참조는 위반(fail-closed)', () => {
  it('리터럴이 아닌 지정자는 import()·require()·vi.* 마다 위반이다', () => {
    const { at, violations } = lines(AGENT, [
      "const name = './own'",
      'const a = () => import(name)',
      'const b = () => require(name)',
      'vi.mock(name)',
      'vi.doMock(name)',
      'vi.importActual(name)',
      'vi.mock()',
      "vi.mock(pick('./own'))"
    ])
    assert.deepEqual(at, [2, 3, 4, 5, 6, 7, 8])
    assert.ok(
      violations.every((v) => v.detail.includes('리터럴')),
      JSON.stringify(violations)
    )
  })

  it('풀리지 않는 경로는 import·vi.mock 모두 위반이고 사유에 지정자가 있다', () => {
    const { at, violations } = lines(AGENT, [
      "import missing from './missing'",
      "vi.mock('../data/missing')"
    ])
    assert.deepEqual(at, [1, 2])
    assert.ok(violations[0].detail.includes('./missing'), violations[0].detail)
  })
})

describe('규칙 칸 — 시험 파일 자리', () => {
  it('실행 주체 자리 밖의 시험 파일은 파일 위반(줄 0)이다', () => {
    for (const file of ['src/stray.test.ts', 'src/agentic/y.test.ts', 'src/shared.test.ts']) {
      const { at } = lines(file, ["import { it } from 'vitest'"])
      assert.deepEqual(at, [0], file)
    }
  })

  it('node_modules 아래는 훑지 않는다', () => {
    assert.deepEqual(
      lines('src/agent/node_modules/pkg/dep.test.ts', ["import { p } from '../../../data/p'"])
        .violations,
      []
    )
  })

  it('시험 지원 파일 이름 넷과 확장자 여섯을 모두 판정하고 production 파일은 판정하지 않는다', () => {
    const body = "import { p } from '../data/p'"
    for (const name of [
      'a.test.ts',
      'a.testfixture.ts',
      'a.testlib.ts',
      'a.testHarness.ts',
      'a.test.tsx',
      'a.test.mjs',
      'a.test.js',
      'a.test.cts'
    ])
      assert.deepEqual(lines(`src/agent/${name}`, [body]).at, [1], name)
    assert.deepEqual(lines('src/agent/plain.ts', [body]).at, [])
    assert.deepEqual(lines('src/agent/a.tests.ts', [body]).at, [])
  })
})

describe('규칙 칸 — scripts/policy · scripts/e2e 등록 표', () => {
  const body = ["import { p } from '../../src/data/p'", 'void p']
  const file = 'scripts/policy/p.test.ts'
  const entry = (f, reason = '저장소 규칙 스윕') => ({ file: f, reason })

  it('등록된 시험은 주체를 가로질러 참조해도 통과한다', () => {
    const { violations, findings } = lines(file, body, { policy: [entry(file)], e2e: [] })
    assert.deepEqual(violations, [])
    assert.ok(findings.some((f) => f.ok && f.file === file && f.detail.startsWith('등록(policy)')))
  })

  it('등록되지 않은 시험은 파일 위반(줄 0)이다 — policy·e2e 각각', () => {
    assert.deepEqual(lines(file, body).at, [0])
    assert.deepEqual(lines('scripts/e2e/e.test.ts', body).at, [0])
  })

  it('없는 파일의 등록은 위반(줄 0)이다', () => {
    const { violations } = lines(file, body, {
      policy: [entry(file), entry('scripts/policy/gone.test.ts')],
      e2e: []
    })
    assert.deepEqual(
      violations.map((v) => `${v.file}:${v.line}`),
      ['scripts/policy/gone.test.ts:0']
    )
  })

  it('사유가 비었거나 공백뿐인 등록은 위반이다', () => {
    for (const reason of ['', '   ']) {
      const { at } = lines(file, body, { policy: [entry(file, reason)], e2e: [] })
      assert.deepEqual(at, [0], JSON.stringify(reason))
    }
  })

  it('reason 이 문자열이 아니거나 없으면 오류 없이 위반이다', () => {
    for (const bad of [{ file }, { file, reason: 5 }, { file, reason: null }])
      assert.deepEqual(lines(file, body, { policy: [bad], e2e: [] }).at, [0], JSON.stringify(bad))
  })

  it('같은 파일의 이중 등록·엉뚱한 칸의 등록은 위반이다', () => {
    assert.deepEqual(lines(file, body, { policy: [entry(file), entry(file)], e2e: [] }).at, [0])
    const wrongKind = lines(file, body, { policy: [], e2e: [entry(file)] })
    assert.deepEqual(wrongKind.at, [0, 0], '칸이 틀린 등록 + 등록되지 않은 시험')
  })

  it('시험 파일 이름이 아닌 등록은 위반이다', () => {
    const plain = 'scripts/policy/helper.ts'
    const { violations } = lines(
      file,
      body,
      { policy: [entry(file), entry(plain)], e2e: [] },
      { [plain]: 'export const x = 1' }
    )
    assert.ok(violations.some((v) => v.file === plain && v.line === 0))
  })

  it('등록 표가 없으면(undefined) 두 자리의 모든 시험이 위반이다', () => {
    const root = tree({ [file]: body.join('\n'), 'scripts/e2e/e.test.ts': body.join('\n') })
    const { violations } = checkTestBoundary({ root })
    assert.deepEqual(violations.map((v) => v.file).sort(), ['scripts/e2e/e.test.ts', file].sort())
  })

  it('scripts 의 그 밖 시험은 판정하지 않는다', () => {
    assert.deepEqual(lines('scripts/other.test.mjs', body).violations, [])
    assert.deepEqual(lines('scripts/policy-notes/x.test.ts', body).violations, [])
  })
})

describe('위반 레코드 형상', () => {
  it('규칙 칸 n · root 기준 posix 경로 · 비지 않은 사유', () => {
    const { violations } = lines('src/data/d.test.ts', ["import { p } from '../agent/p'"])
    assert.equal(violations.length, 1)
    assert.deepEqual(Object.keys(violations[0]).sort(), ['detail', 'file', 'line', 'rule'])
    assert.equal(violations[0].rule, 'n')
    assert.equal(violations[0].file, 'src/data/d.test.ts')
    assert.ok(violations[0].detail.includes('src/agent/p.ts'), violations[0].detail)
  })

  it('위반은 findings 에도 ok:false 로 남는다', () => {
    const { findings } = lines('src/data/d.test.ts', ["import { p } from '../agent/p'"])
    assert.ok(
      findings.some((f) => f.file === 'src/data/d.test.ts' && f.line === 1 && f.ok === false)
    )
  })
})

describe('judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부', () => {
  it('Windows 구분자와 ./ ../ 를 정리한다', () => {
    assert.equal(normalizeTestPath('src\\agent\\.\\x\\..\\y.ts'), 'src/agent/y.ts')
    assert.equal(normalizeTestPath('./src//agent/'), 'src/agent')
    assert.equal(normalizeTestPath('src/..'), '')
    assert.equal(normalizeTestPath('../docs/x.md'), '../docs/x.md')
    assert.equal(normalizeTestPath('src/../../x'), '../x')
    assert.equal(normalizeTestPath('../../x'), '../../x')
    assert.equal(normalizeTestPath('a/../../../b'), '../../b')
  })

  it('시험 파일의 주체는 src/<주체>/ 일 때만 있다', () => {
    assert.equal(testSubjectOf('src/renderer/src/a.test.ts'), 'renderer')
    assert.equal(testSubjectOf('src\\data\\a.test.ts'), 'data')
    for (const file of [
      'src/x.test.ts',
      'src/agentic/a.test.ts',
      'scripts/policy/p.test.ts',
      'src/constructor/a.test.ts'
    ])
      assert.equal(testSubjectOf(file), null, file)
  })

  it('읽은 경로는 Windows 구분자·../ 로 와도 같은 판정이다', () => {
    assert.equal(
      typeof judgeSourceRead('src/data/x.test.ts', 'src\\agent\\app\\context.ts'),
      'string'
    )
    assert.equal(
      typeof judgeSourceRead('src/data/x.test.ts', 'src/data/../agent/context.ts'),
      'string'
    )
    assert.equal(judgeSourceRead('src/data/x.test.ts', 'src/agent/../data/y.ts'), null)
  })

  it('주체가 없는 시험 파일(정책·통합·scripts)은 무엇을 읽어도 판정하지 않는다', () => {
    for (const file of [
      'scripts/policy/p.test.ts',
      'scripts/e2e/e.test.ts',
      'src/stray.test.ts',
      'scripts/x.test.mjs'
    ])
      assert.equal(judgeSourceRead(file, 'src/agent/app/context.ts'), null, file)
  })

  it('src 자체·조상·밖은 허용이고 하위 영역은 주체로 판정한다', () => {
    for (const target of ['src', '..', '', '.', 'scripts/x.mjs', '../docs/x.md', 'package.json'])
      assert.equal(judgeSourceRead('src/data/x.test.ts', target), null, target)
    assert.equal(typeof judgeSourceRead('src/data/x.test.ts', 'src/agent'), 'string')
    assert.equal(typeof judgeSourceRead('src/data/x.test.ts', 'src/agentic'), 'string')
  })

  it('대상이 주체면 `실행 주체`, 주체가 아닌 src 영역이면 `주체가 아닌` 으로 말한다', () => {
    const subject = judgeSourceRead('src/agent/a.test.ts', 'src/data/y.ts')
    assert.ok(subject.includes('실행 주체 `data`') && !subject.includes('주체가 아닌'), subject)
    const stray = judgeSourceRead('src/agent/a.test.ts', 'src/agentic/y.ts')
    assert.ok(stray.includes('주체가 아닌 `src/agentic`') && !stray.includes('실행 주체'), stray)
  })

  it('위반 문구는 시험 주체·읽은 경로·허용 목록을 담는다', () => {
    const verdict = judgeSourceRead('src/renderer/src/a.test.ts', 'src/node/infra/x.ts')
    assert.ok(verdict.includes('renderer'), verdict)
    assert.ok(verdict.includes('src/node/infra/x.ts'), verdict)
    assert.ok(verdict.includes('renderer·shared'), verdict)
  })
})

// ── 나열한 뒤 사라진 항목 ──────────────────────────────────────────────────────────────
// `node --test scripts/*.test.mjs` 는 시험 파일을 병렬로 돌고, ST-01 은 `src/` 아래에 탐침 시험을 만들었다 지운다. 같은 때 트리를
// 훑는 가드(IT-02)가 나열한 파일을 읽으려는 순간 그 파일이 사라질 수 있다 — 사라진 항목은 없는 것으로 보고, 그 밖의 오류는 던진다.
const posixOf = (path) => path.split(sep).join('/')
const errno = (code, path) => Object.assign(new Error(`${code}: ${path}`), { code })

/** 실제 파일 시스템을 감싸 `faults`(op · 경로 꼬리 · 오류 코드)가 가리키는 호출만 실패시킨다 — 나열 뒤 지워진 항목을 흉내 낸다. */
function flaky(...faults) {
  const real = { readdirSync, statSync, readFileSync }
  const wrap =
    (op) =>
    (path, ...rest) => {
      const fault = faults.find((f) => f.op === op && posixOf(path).endsWith(f.tail))
      if (fault) throw errno(fault.code, path)
      return real[op](path, ...rest)
    }
  return {
    readdirSync: wrap('readdirSync'),
    statSync: wrap('statSync'),
    readFileSync: wrap('readFileSync')
  }
}

describe('ifPresent — 사라진 항목만 없는 것으로 본다', () => {
  it('값은 그대로 돌려준다', () => {
    assert.equal(
      ifPresent(() => 7),
      7
    )
  })

  it('ENOENT 는 null 이다', () => {
    assert.equal(
      ifPresent(() => {
        throw errno('ENOENT', 'x')
      }),
      null
    )
  })

  it('ENOTDIR 은 null 이다 — 경로의 한 마디가 그 사이 파일로 바뀐 경우', () => {
    assert.equal(
      ifPresent(() => {
        throw errno('ENOTDIR', 'x')
      }),
      null
    )
  })

  it('그 밖의 오류는 삼키지 않는다 — 권한 오류 · code 가 없는 오류', () => {
    assert.throws(
      () =>
        ifPresent(() => {
          throw errno('EACCES', 'x')
        }),
      { code: 'EACCES' }
    )
    assert.throws(
      () =>
        ifPresent(() => {
          throw new TypeError('boom')
        }),
      TypeError
    )
  })
})

describe('walkTests · walk — 나열한 뒤 사라진 항목', () => {
  const FILES = {
    'src/agent/a.test.ts': '',
    'src/agent/b.test.ts': '',
    'src/agent/sub/c.test.ts': '',
    'src/agent/gone-dir/d.test.ts': ''
  }

  it('stat 하는 순간 사라진 시험 파일은 목록에서 빠지고 형제는 남는다', () => {
    const root = tree(FILES)
    const fs = flaky({ op: 'statSync', tail: '/b.test.ts', code: 'ENOENT' })
    assert.deepEqual(walkTests(root, 'src/agent', [], fs), [
      'src/agent/a.test.ts',
      'src/agent/gone-dir/d.test.ts',
      'src/agent/sub/c.test.ts'
    ])
  })

  it('읽는 순간 사라진 디렉터리는 통째로 빠지고 나머지는 남는다', () => {
    const root = tree(FILES)
    const fs = flaky({ op: 'readdirSync', tail: '/gone-dir', code: 'ENOENT' })
    assert.deepEqual(walkTests(root, 'src/agent', [], fs), [
      'src/agent/a.test.ts',
      'src/agent/b.test.ts',
      'src/agent/sub/c.test.ts'
    ])
  })

  it('없는 디렉터리는 빈 목록이다', () => {
    assert.deepEqual(walkTests(tree(FILES), 'src/nowhere'), [])
  })

  it('시험 파일의 stat 권한 오류는 삼키지 않는다', () => {
    const fs = flaky({ op: 'statSync', tail: '/b.test.ts', code: 'EACCES' })
    assert.throws(() => walkTests(tree(FILES), 'src/agent', [], fs), { code: 'EACCES' })
  })

  const SOURCES = {
    'src/agent/x.ts': '',
    'src/agent/y.d.ts': '',
    'src/agent/z.js': '',
    'src/agent/v.ts': ''
  }
  const relOf = (root, files) => files.map((file) => posixOf(relative(root, file)))

  it('walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다', () => {
    const root = tree(SOURCES)
    const fs = flaky({ op: 'statSync', tail: '/v.ts', code: 'ENOENT' })
    assert.deepEqual(relOf(root, walk(join(root, 'src/agent'), [], fs)), [
      'src/agent/dir/inner.ts',
      'src/agent/p.ts',
      'src/agent/x.ts'
    ])
  })

  it('walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다', () => {
    const root = tree(SOURCES)
    const fs = flaky({ op: 'readdirSync', tail: '/dir', code: 'ENOTDIR' })
    assert.deepEqual(relOf(root, walk(join(root, 'src/agent'), [], fs)), [
      'src/agent/p.ts',
      'src/agent/v.ts',
      'src/agent/x.ts'
    ])
  })

  it('walk — 없는 디렉터리는 빈 목록이고 권한 오류는 삼키지 않는다', () => {
    const root = tree(SOURCES)
    assert.deepEqual(walk(join(root, 'src/nowhere')), [])
    const fs = flaky({ op: 'readdirSync', tail: '/agent', code: 'EACCES' })
    assert.throws(() => walk(join(root, 'src/agent'), [], fs), { code: 'EACCES' })
  })
})

describe('checkTestBoundary — 읽는 순간 사라진 시험 파일', () => {
  const BODY = "import '../data/p'"
  const FILES = { 'src/agent/gone.test.ts': BODY, 'src/agent/bad.test.ts': BODY }

  it('사라진 파일은 위반도 참조도 없고 나머지는 그대로 판정된다', () => {
    const fs = flaky({ op: 'readFileSync', tail: '/gone.test.ts', code: 'ENOENT' })
    const { violations, findings } = checkTestBoundary({
      root: tree(FILES),
      registry: NO_REGISTRY,
      fs
    })
    assert.deepEqual(
      violations.map((v) => v.file),
      ['src/agent/bad.test.ts']
    )
    assert.ok(!findings.some((f) => f.file === 'src/agent/gone.test.ts'))
  })

  it('읽기 권한 오류는 삼키지 않는다', () => {
    const fs = flaky({ op: 'readFileSync', tail: '/gone.test.ts', code: 'EACCES' })
    assert.throws(() => checkTestBoundary({ root: tree(FILES), registry: NO_REGISTRY, fs }), {
      code: 'EACCES'
    })
  })

  it('등록 칸(scripts/policy) 순회에도 같은 파일 시스템이 쓰인다 — 그 칸에서 사라진 시험은 등록 누락이 아니다', () => {
    const root = tree({ 'scripts/policy/p.test.ts': '', 'scripts/policy/q.test.ts': '' })
    const fs = flaky({ op: 'statSync', tail: '/q.test.ts', code: 'ENOENT' })
    const { violations } = checkTestBoundary({ root, registry: NO_REGISTRY, fs })
    assert.deepEqual(
      violations.filter((v) => v.file.startsWith('scripts/policy/')).map((v) => v.file),
      ['scripts/policy/p.test.ts']
    )
  })
})

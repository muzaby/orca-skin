// 0340 IT-01 — 실행 주체 경계 가드 (plan §7 AC5~AC9 · §10 구역 규칙 Z1~Z8·T1 · 배치 규칙 (m) ·
// 마이그레이션 이동 판정).
//
// 판정 대상은 `check-ui-thread.mjs` 의 (e)·(m) 과 `check-migrations-appendonly.mjs` 다. 케이스는
// 옛 (e)(e2)(e3) 시험의 분기를 새 배치로 옮긴 것(K) · 구역·배치 규칙 고유 분기(N·M) · 시드 고정
// 생성 트리에서 옛 판정(진입 규율 제외)과 새 판정의 대조다. (e)·(m) 밖 규칙의 결과는 보지 않는다.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, describe, it } from 'node:test'
import { run } from './check-ui-thread.mjs'
import { ALLOWED, RULE_IDS } from './ui-thread-rules.mjs'
import { checkAppendOnly, MIGRATION_PAIRS, runCli } from './check-migrations-appendonly.mjs'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const roots = []
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

const ROUTE_TABLE = (ids) =>
  [
    '# 실행 모델',
    '',
    '| 하려는 일 | 요청하는 곳 | 경로 | 직접 하면 걸리는 규칙 |',
    '|---|---|---|---|',
    ...ids.map((id) => `| 일 ${id} | 곳 | 경로 | (${id}) |`),
    ''
  ].join('\n')

const MAIN = 'src/main/index.ts'
const AGENT = 'src/agent/app/agent-host/entry.ts'
const DATA = 'src/data/app/data-host/entry.ts'
const ENTRIES = {
  main: MAIN,
  agent: AGENT,
  data: DATA,
  preload: 'src/preload/index.ts',
  renderer: 'src/renderer/src/main.tsx'
}

// 규칙을 지키는 최소 트리 — net-fetch 는 두 호스트가 함께 쓰므로 node 에 있다.
const BASE = {
  [MAIN]: "import './app/shell/boot'\n",
  'src/main/app/shell/boot.ts': 'export const boot = 1\n',
  [AGENT]: "import '../../../node/infra/net/net-fetch'\n",
  [DATA]: "import '../../../node/infra/net/net-fetch'\nexport const dataHost = 1\n",
  'src/node/infra/net/net-fetch.ts': "import { net } from 'electron'\nexport const f = net\n",
  [ENTRIES.preload]: 'export const preload = 1\n',
  [ENTRIES.renderer]: 'export const renderer = 1\n'
}

const spec = (from, to) => {
  const rel = posix.relative(posix.dirname(from), to.replace(/\.tsx?$/, ''))
  return rel.startsWith('.') ? rel : `./${rel}`
}
/** `from` 이 `to` 를 값으로 import 하는 한 줄. */
const imp = (from, to) => `import '${spec(from, to)}'\n`
const typeImp = (from, to, name = 'T') => `import type { ${name} } from '${spec(from, to)}'\n`

function tree(files, { base = BASE, drop = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'exec-boundary-'))
  roots.push(dir)
  const root = join(dir, 'app')
  for (const [file, text] of Object.entries({ ...base, ...files })) {
    if (drop.includes(file)) continue
    const full = join(root, file)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, text)
  }
  const docPath = join(dir, 'execution-model.md')
  writeFileSync(docPath, ROUTE_TABLE(RULE_IDS))
  return { root, docPath }
}

function judge(files, { unreached = [], base, drop } = {}) {
  const { root, docPath } = tree(files, { base, drop })
  const allowed = { ...ALLOWED, m: { ...ALLOWED.m, unreached } }
  const out = run([], { root, docPath, registry: [], allowed })
  const violations = out.result.violations.filter((v) => v.rule === 'e' || v.rule === 'm')
  return { violations, rules: [...new Set(violations.map((v) => v.rule))].sort(), out }
}

function passes(files, options) {
  const { violations } = judge(files, options)
  assert.deepEqual(violations, [], JSON.stringify(violations, null, 1))
}

/** (e)·(m) 중 `rules` 가 정확히 걸리고, `at` 이 주어지면 그 파일에서 (e) 가 걸린다. */
function fails(rules, files, { at, notAt, ...options } = {}) {
  const result = judge(files, options)
  assert.deepEqual(result.rules, rules, JSON.stringify(result.violations, null, 1))
  for (const file of at ?? [])
    assert.ok(
      result.violations.some((v) => v.rule === 'e' && v.file === file),
      `${file} 에서 (e) 가 걸린다: ${JSON.stringify(result.violations)}`
    )
  for (const file of notAt ?? [])
    assert.ok(
      !result.violations.some((v) => v.rule === 'e' && v.file === file),
      `${file} 에서는 (e) 가 걸리지 않는다: ${JSON.stringify(result.violations)}`
    )
  return result
}

const both = (file, body = 'export const x = 1\n') => ({
  [AGENT]: BASE[AGENT] + imp(AGENT, file),
  [DATA]: BASE[DATA] + imp(DATA, file),
  [file]: body
})

describe('IT-01 기준 트리', () => {
  it('규칙을 지키는 새 배치의 최소 트리는 (e)·(m) 위반이 없다', () => passes({}))
})

describe('IT-01 셸 구역 (Z1 · 옛 e1)', () => {
  const BOOT = 'src/main/app/shell/boot.ts'
  for (const target of [
    'src/main/features/chat/x.ts',
    'src/main/adapters/claude/x.ts',
    'src/main/infra/db/x.ts'
  ]) {
    it(`셸 파일이 \`${target}\` 를 값으로 import 하면 그 import 줄에서 (e)`, () => {
      fails(
        ['e'],
        { [BOOT]: imp(BOOT, target) + 'export const boot = 1\n', [target]: 'export const x = 1\n' },
        { at: [BOOT] }
      )
    })
  }

  it('셸과 두 호스트가 함께 쓰는 node `features` 파일도 셸 쪽 import 에서만 (e)', () => {
    const target = 'src/node/features/chat/x.ts'
    fails(
      ['e'],
      { ...both(target), [BOOT]: imp(BOOT, target) + 'export const boot = 1\n' },
      { at: [BOOT], notAt: [AGENT, DATA] }
    )
  })

  it('셸 파일이 `better-sqlite3` 를 import 하면 (e)', () => {
    const { rules } = judge({
      [BOOT]: "import Database from 'better-sqlite3'\nexport const d = Database\n"
    })
    assert.ok(rules.includes('e'), JSON.stringify(rules))
  })

  it('같은 대상을 `import type` 으로만 참조하면 위반이 없다', () => {
    const target = 'src/main/features/chat/x.ts'
    passes({
      [BOOT]: typeImp(BOOT, target, 'X') + 'export const boot = 1\n',
      [target]: 'export type X = number\n'
    })
  })

  it('동적 `import()` 도 값 참조다', () => {
    const target = 'src/main/features/chat/x.ts'
    fails(['e'], {
      [BOOT]: `export const lazy = (): unknown => import('${spec(BOOT, target)}')\n`,
      [target]: 'export const x = 1\n'
    })
  })

  it('데이터 호스트만 쓰는 `features` 파일은 위반이 없다', () => {
    const target = 'src/data/features/chat/x.ts'
    passes({ [DATA]: BASE[DATA] + imp(DATA, target), [target]: 'export const x = 1\n' })
  })

  it('파일로 풀 수 없는 상대 import 는 (e) — 판정할 수 없는 참조는 막는다', () => {
    fails(
      ['e'],
      { [BOOT]: "import '../../nowhere/missing'\nexport const boot = 1\n" },
      { at: [BOOT] }
    )
  })

  it('리터럴이 아닌 동적 import 는 (e)', () => {
    fails(
      ['e'],
      {
        [BOOT]: 'export const load = (name: string): Promise<unknown> => import(name)\n'
      },
      { at: [BOOT] }
    )
  })

  for (const [host, entry] of Object.entries(ENTRIES)) {
    it(`${host} 진입점 파일이 없으면 (e)`, () => {
      const { rules } = judge({}, { drop: [entry] })
      assert.ok(rules.includes('e'), JSON.stringify(rules))
    })
  }
})

describe('IT-01 에이전트 구역 (Z3~Z5 · 옛 e2)', () => {
  for (const target of [
    'src/node/infra/db/x.ts',
    'src/node/infra/settings-store.ts',
    'src/node/infra/config/secret-store.ts',
    'src/node/infra/config/secret-file.ts',
    'src/node/app/data-host/receiver.ts'
  ]) {
    it(`두 호스트가 함께 쓰는 \`${target}\` 는 에이전트 호스트 쪽 import 에서만 (e)`, () => {
      fails(['e'], both(target), { at: [AGENT], notAt: [DATA] })
    })
  }

  it('에이전트 호스트만 쓰는 `infra/db` 파일은 그 자리에서도 (e)', () => {
    const target = 'src/agent/infra/db/x.ts'
    fails(
      ['e'],
      { [AGENT]: BASE[AGENT] + imp(AGENT, target), [target]: 'export const x = 1\n' },
      { at: [AGENT] }
    )
  })

  for (const pkg of ['better-sqlite3', 'electron-store']) {
    it(`에이전트 호스트 파일이 \`${pkg}\` 를 import 하면 (e)`, () => {
      const { rules } = judge({
        [AGENT]: BASE[AGENT] + `import X from '${pkg}'\nexport const x = X\n`
      })
      assert.ok(rules.includes('e'), JSON.stringify(rules))
    })
  }

  it('범용 SQLite 열기(`infra/db/file-database.ts`)는 두 호스트가 함께 써도 위반이 없다', () => {
    passes(
      both(
        'src/node/infra/db/file-database.ts',
        "import Database from 'better-sqlite3'\nexport const d = Database\n"
      )
    )
  })

  it('같은 패키지를 다른 파일이 열면 (e)', () => {
    const target = 'src/agent/infra/other-db.ts'
    const { rules } = judge({
      [AGENT]: BASE[AGENT] + imp(AGENT, target),
      [target]: "import Database from 'better-sqlite3'\nexport const d = Database\n"
    })
    assert.ok(rules.includes('e'), JSON.stringify(rules))
  })

  it('같은 대상을 `import type` 으로만 참조하면 위반이 없다', () => {
    const target = 'src/agent/infra/db/x.ts'
    passes({
      [AGENT]: BASE[AGENT] + typeImp(AGENT, target, 'X'),
      [target]: 'export type X = number\n'
    })
  })
})

describe('IT-01 데이터 구역 (Z6~Z8 · 옛 e3 — 진입 규율은 승계하지 않는다)', () => {
  for (const target of [
    'src/node/adapters/claude/adapter.ts',
    'src/node/adapters/claude/mock.ts',
    'src/node/adapters/opencode/index.ts',
    'src/node/adapters/opencode/v1/index.ts',
    'src/node/adapters/opencode/v1/adapter.ts',
    'src/node/adapters/opencode/v1/server.ts',
    'src/node/app/agent-host/agent-ops.ts'
  ]) {
    it(`두 호스트가 함께 쓰는 \`${target}\` 는 데이터 호스트 쪽 import 에서만 (e)`, () => {
      fails(['e'], both(target), { at: [DATA], notAt: [AGENT] })
    })
  }

  it('셸과 에이전트 호스트가 쓰는 `infra/shell/shell-runner.ts` 를 데이터 호스트가 import 하면 (e)', () => {
    const target = 'src/node/infra/shell/shell-runner.ts'
    const BOOT = 'src/main/app/shell/boot.ts'
    const body = "import { spawn } from 'node:child_process'\nexport const s = spawn\n"
    const { violations } = judge({
      ...both(target, body),
      [BOOT]: imp(BOOT, target) + 'export const boot = 1\n'
    })
    assert.ok(
      violations.some((v) => v.rule === 'e' && v.file === DATA),
      JSON.stringify(violations)
    )
    assert.ok(
      !violations.some((v) => v.file === AGENT || v.file === BOOT),
      JSON.stringify(violations)
    )
  })

  it('데이터 호스트만 쓰는 `adapters/common` 파일은 위반이 없다', () => {
    const target = 'src/data/adapters/common/mcp-config.ts'
    passes({ [DATA]: BASE[DATA] + imp(DATA, target), [target]: 'export const c = 1\n' })
  })

  for (const pkg of [
    'node:child_process',
    'child_process',
    '@anthropic-ai/claude-agent-sdk',
    '@opencode-ai/sdk'
  ]) {
    it(`데이터 호스트 쪽 파일이 \`${pkg}\` 를 import 하면 (e)`, () => {
      const target = 'src/data/adapters/common/spawn.ts'
      const { violations } = judge({
        [DATA]: BASE[DATA] + imp(DATA, target),
        [target]: `import X from '${pkg}'\nexport const x = X\n`
      })
      assert.ok(
        violations.some((v) => v.rule === 'e' && v.file === target),
        JSON.stringify(violations)
      )
    })
  }

  it('두 호스트가 함께 쓰는 하네스 구성 읽기 파일은 등록 없이도 위반이 없다 (진입 규율 미승계)', () => {
    const settings = 'src/node/adapters/claude/settings.ts'
    const inner = 'src/node/adapters/claude/native-settings-file.ts'
    passes({
      ...both(settings, imp(settings, inner) + 'export const s = 1\n'),
      [DATA]: BASE[DATA] + imp(DATA, settings) + imp(DATA, inner),
      [inner]: 'export const f = 1\n'
    })
  })

  it('구성 읽기 파일을 지나 어댑터 구현에 닿으면 그 import 줄에서 (e)', () => {
    const settings = 'src/node/adapters/claude/settings.ts'
    const adapter = 'src/node/adapters/claude/adapter.ts'
    fails(
      ['e'],
      {
        ...both(settings, imp(settings, adapter) + 'export const s = 1\n'),
        [adapter]: 'export const a = 1\n'
      },
      { at: [settings] }
    )
  })

  for (const pkg of ['@anthropic-ai/claude-agent-sdk', 'node:child_process']) {
    it(`구성 읽기 파일을 지나 닿은 node 파일이 \`${pkg}\` 를 import 하면 (e)`, () => {
      const settings = 'src/node/adapters/claude/settings.ts'
      const inner = 'src/node/adapters/claude/inner.ts'
      const { violations } = judge({
        ...both(settings, imp(settings, inner) + 'export const s = 1\n'),
        [inner]: `import X from '${pkg}'\nexport const x = X\n`
      })
      assert.ok(
        violations.some((v) => v.rule === 'e' && v.file === inner),
        JSON.stringify(violations)
      )
    })
  }

  it('서로의 조립 폴더를 타입으로만 참조하고 공용 호스트 인프라를 함께 쓰면 위반이 없다', () => {
    const dataOps = 'src/data/app/data-host/data-ops.ts'
    const agentOps = 'src/agent/app/agent-host/agent-ops.ts'
    const runtime = 'src/node/app/host-runtime.ts'
    passes({
      [AGENT]:
        BASE[AGENT] + imp(AGENT, agentOps) + imp(AGENT, runtime) + typeImp(AGENT, dataOps, 'Ops'),
      [DATA]: BASE[DATA] + imp(DATA, dataOps) + imp(DATA, runtime) + typeImp(DATA, agentOps, 'Ops'),
      [dataOps]: 'export type Ops = number\nexport const data = 1\n',
      [agentOps]: 'export type Ops = number\nexport const agent = 1\n',
      [runtime]: 'export const runtime = 1\n'
    })
  })
})

describe('IT-01 위치 구역 고유 분기 (T1 · node 위치 = 그 위치가 허락하는 모든 호스트)', () => {
  const BOOT = 'src/main/app/shell/boot.ts'
  it('셸이 셸 사용 등록 밖의 node `app/` 파일을 import 하면 (e) — T1', () => {
    const target = 'src/node/app/settings-reactions.ts'
    fails(
      ['e'],
      { ...both(target), [BOOT]: imp(BOOT, target) + 'export const boot = 1\n' },
      { at: [BOOT], notAt: [AGENT, DATA] }
    )
  })

  it('셸 사용 등록의 node `app/` 파일은 셸 · 두 호스트가 함께 써도 위반이 없다', () => {
    for (const target of ALLOWED.e.shellUsable) {
      passes({ ...both(target), [BOOT]: imp(BOOT, target) + 'export const boot = 1\n' })
    }
  })

  it('node `infra` 파일은 셸이 닿지 않아도 node `features` 를 값으로 import 할 수 없다', () => {
    const infra = 'src/node/infra/x.ts'
    const feature = 'src/node/features/y/z.ts'
    fails(
      ['e'],
      {
        ...both(infra, imp(infra, feature) + 'export const x = 1\n'),
        [feature]: 'export const z = 1\n'
      },
      { at: [infra] }
    )
  })

  it('셸 · 데이터 호스트가 쓰는 node 파일은 에이전트 금지 등록 밖이면 `electron-store` 를 열 수 없다', () => {
    const target = 'src/node/infra/store.ts'
    const { violations } = judge({
      [BOOT]: imp(BOOT, target) + 'export const boot = 1\n',
      [DATA]: BASE[DATA] + imp(DATA, target),
      [target]: "import Store from 'electron-store'\nexport const s = Store\n"
    })
    assert.ok(
      violations.some((v) => v.rule === 'e' && v.file === target),
      JSON.stringify(violations)
    )
  })

  it('shared 파일은 창 쪽 · node 쪽이 함께 쓰고, shared 가 node 파일을 값으로 import 하면 (e)', () => {
    const shared = 'src/shared/x.ts'
    const renderer = ENTRIES.renderer
    passes({
      [BOOT]: imp(BOOT, shared) + 'export const boot = 1\n',
      [renderer]: imp(renderer, shared) + 'export const renderer = 1\n',
      [shared]: 'export const x = 1\n'
    })
    const node = 'src/node/infra/y.ts'
    const { violations } = judge({
      [BOOT]: imp(BOOT, shared) + 'export const boot = 1\n',
      [renderer]: imp(renderer, shared) + 'export const renderer = 1\n',
      [shared]: imp(shared, node) + 'export const x = 1\n',
      [node]: 'export const y = 1\n'
    })
    assert.ok(
      violations.some((v) => v.rule === 'e' && v.file === shared),
      JSON.stringify(violations)
    )
  })
})

describe('IT-01 다른 규칙의 검사 대상 — node 쪽 네 자리 전부', () => {
  // (a)(c)(d)(g)(j)(k)(l) 은 node 쪽 파일 목록 하나를 함께 쓴다. 목록이 `src/main` 에 머물면 옮긴 파일이
  // 검사 밖으로 빠져 실제 트리 검사가 조용히 통과한다.
  for (const root of ['main', 'agent', 'data', 'node']) {
    it(`\`src/${root}/\` 파일의 \`ipcMain\` · \`child_process\` 도 (d) · (j) 가 본다`, () => {
      const file = `src/${root}/infra/probe.ts`
      const { root: dir, docPath } = tree({
        [file]:
          "import { ipcMain } from 'electron'\nimport { spawn } from 'node:child_process'\nexport const x = [ipcMain, spawn]\n"
      })
      const { violations } = run([], { root: dir, docPath, registry: [] }).result
      for (const rule of ['d', 'j'])
        assert.ok(
          violations.some((v) => v.rule === rule && v.file === file),
          `${rule}: ${JSON.stringify(violations)}`
        )
    })
  }
})

describe('IT-01 배치 규칙 (m)', () => {
  it('에이전트 호스트만 쓰는 파일이 node 에 있으면 (m) 만 걸린다', () => {
    const target = 'src/node/infra/a.ts'
    fails(['m'], { [AGENT]: BASE[AGENT] + imp(AGENT, target), [target]: 'export const a = 1\n' })
  })

  it('두 호스트가 쓰는 파일이 에이전트 자리에 있으면 (m)', () => {
    const target = 'src/agent/infra/a.ts'
    const { rules } = judge(both(target))
    assert.ok(rules.includes('m'), JSON.stringify(rules))
  })

  it('진입점에서 닿지 않고 등록도 없는 파일은 (m)', () => {
    fails(['m'], { 'src/data/features/plugins/x/tool.ts': 'export const t = 1\n' })
  })

  it('같은 파일을 포크 확장으로 등록하면 위반이 없다 · 도구 등록은 node 자리다', () => {
    passes(
      { 'src/data/features/plugins/x/tool.ts': 'export const t = 1\n' },
      {
        unreached: [
          {
            file: 'src/data/features/plugins/x/tool.ts',
            kind: 'fork-extension',
            reason: '포크 확장'
          }
        ]
      }
    )
    passes(
      { 'src/node/infra/scan.ts': 'export const s = 1\n' },
      { unreached: [{ file: 'src/node/infra/scan.ts', kind: 'tooling', reason: '도구' }] }
    )
  })

  it('등록 종류와 자리가 어긋나면 (m)', () => {
    fails(
      ['m'],
      { 'src/node/features/plugins/x/tool.ts': 'export const t = 1\n' },
      {
        unreached: [
          {
            file: 'src/node/features/plugins/x/tool.ts',
            kind: 'fork-extension',
            reason: '포크 확장'
          }
        ]
      }
    )
    fails(
      ['m'],
      { 'src/data/infra/scan.ts': 'export const s = 1\n' },
      {
        unreached: [{ file: 'src/data/infra/scan.ts', kind: 'tooling', reason: '도구' }]
      }
    )
  })

  it('진입점에서 닿는 파일 · 없는 파일 · 모르는 종류 · 빈 사유를 등록하면 (m)', () => {
    fails(
      ['m'],
      {},
      {
        unreached: [
          { file: 'src/main/app/shell/boot.ts', kind: 'fork-extension', reason: '틀린 등록' }
        ]
      }
    )
    fails(
      ['m'],
      {},
      {
        unreached: [
          { file: 'src/data/features/gone.ts', kind: 'fork-extension', reason: '지운 파일' }
        ]
      }
    )
    const file = 'src/data/features/plugins/x/tool.ts'
    fails(
      ['m'],
      { [file]: 'export const t = 1\n' },
      { unreached: [{ file, kind: 'plugin', reason: '모르는 종류' }] }
    )
    fails(
      ['m'],
      { [file]: 'export const t = 1\n' },
      { unreached: [{ file, kind: 'fork-extension', reason: '' }] }
    )
  })

  it('포크 확장이 에이전트 호스트 파일을 값으로 쓰면 그 파일은 node 자리여야 한다 (값 참조를 따라 결합)', () => {
    const fork = 'src/data/features/plugins/x/tool.ts'
    const unreached = [{ file: fork, kind: 'fork-extension', reason: '포크 확장' }]
    const shared = (root) => `src/${root}/infra/q.ts`
    const files = (root) => ({
      [AGENT]: BASE[AGENT] + imp(AGENT, shared(root)),
      [fork]: imp(fork, shared(root)) + 'export const t = 1\n',
      [shared(root)]: 'export const q = 1\n'
    })
    const { rules } = judge(files('agent'), { unreached })
    assert.ok(rules.includes('m'), JSON.stringify(rules))
    passes(files('node'), { unreached })
  })

  it('타입으로만 참조되는 파일은 참조하는 파일들의 결합 자리다', () => {
    const contract = (root) => `src/${root}/contracts/t.ts`
    const files = (root) => ({
      [AGENT]: BASE[AGENT] + typeImp(AGENT, contract(root)),
      [DATA]: BASE[DATA] + typeImp(DATA, contract(root)),
      [contract(root)]: 'export type T = number\n'
    })
    passes(files('node'))
    fails(['m'], files('agent'))
  })

  it("타입 위치의 `import('…')` 도 배치에 드는 참조이고, `new URL('./…', import.meta.url)` 은 값 참조다", () => {
    const contract = 'src/agent/contracts/t.ts'
    passes({
      [AGENT]: BASE[AGENT] + `export type A = import('${spec(AGENT, contract)}').T\n`,
      [contract]: 'export type T = number\n'
    })
    const worker = 'src/data/app/data-host/worker.ts'
    passes({
      [DATA]: BASE[DATA] + "export const w = new URL('./worker.ts', import.meta.url)\n",
      [worker]: 'export const worker = 1\n'
    })
    const BOOT = 'src/main/app/shell/boot.ts'
    fails(
      ['e'],
      {
        [BOOT]: "export const u = new URL('../../features/chat/x.ts', import.meta.url)\n",
        'src/main/features/chat/x.ts': 'export const x = 1\n'
      },
      { at: [BOOT] }
    )
  })

  it('창 쪽 파일이 타입으로 참조하는 node 쪽 파일은 shared 자리다', () => {
    const renderer = ENTRIES.renderer
    const target = (root) => (root === 'shared' ? 'src/shared/p.ts' : `src/${root}/shared/p.ts`)
    const files = (root) => ({
      [AGENT]: BASE[AGENT] + imp(AGENT, target(root)),
      [renderer]: typeImp(renderer, target(root), 'P') + 'export const renderer = 1\n',
      [target(root)]: 'export type P = number\nexport const p = 1\n'
    })
    passes(files('shared'))
    fails(['m'], files('agent'))
  })
})

// ── 시드 고정 생성 트리 — 옛 판정(진입 규율 제외) ⇔ 새 판정 ─────────────────────────────
// 옛 배치(`src/main/<나머지>`)의 그래프를 만들고, 배치 규칙으로 새 자리에 옮겨 쓴 뒤 두 판정을 견준다.
const Z7 = [
  'adapters/claude/adapter.ts',
  'adapters/claude/mock.ts',
  'adapters/opencode/index.ts',
  'adapters/opencode/v1/index.ts',
  'adapters/opencode/v1/adapter.ts',
  'adapters/opencode/v1/server.ts'
]
const AGENT_BANNED_FILES = [
  'infra/settings-store.ts',
  'infra/config/secret-store.ts',
  'infra/config/secret-file.ts'
]
const FDB = 'infra/db/file-database.ts'
const RUNNER = 'infra/shell/shell-runner.ts'
const PACKAGES = [
  'better-sqlite3',
  'electron-store',
  'node:child_process',
  '@anthropic-ai/claude-agent-sdk'
]
const OLD_ENTRY = {
  main: 'index.ts',
  agent: 'app/agent-host/entry.ts',
  data: 'app/data-host/entry.ts'
}
// 생성 분포 — 옛 규칙을 지키며 자라는 트리 비율 · 같은 파일을 다른 부모가 함께 import 할 확률.
const CAREFUL = 0.5
const CROSS = 0.15

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SHAPES = [
  (n) => `features/f${n}/x${n}.ts`,
  (n) => `adapters/claude/a${n}.ts`,
  (n) => `adapters/common/c${n}.ts`,
  (n) => `infra/db/d${n}.ts`,
  (n) => `infra/i${n}.ts`,
  (n) => `infra/net/i${n}.ts`,
  (n) => `contracts/k${n}.ts`,
  (n) => `app/data-host/h${n}.ts`,
  (n) => `app/agent-host/g${n}.ts`,
  () => FDB,
  () => RUNNER,
  () => AGENT_BANNED_FILES[0],
  () => AGENT_BANNED_FILES[1],
  () => Z7[0],
  () => Z7[5]
]

/** 옛 배치 그래프 하나. 모든 파일은 진입점에서 값으로 닿는다. 절반은 옛 규칙을 지키며 자란다. */
function generate(rand) {
  const files = new Map() // rest → { value: Set, type: Set, packages: Set, typeLeaf }
  const hosts = new Map() // rest → 값으로 닿는 호스트(생성 중 누적)
  for (const [host, rest] of Object.entries(OLD_ENTRY)) {
    files.set(rest, { value: new Set(), type: new Set(), packages: new Set(), typeLeaf: false })
    hosts.set(rest, new Set([host]))
  }
  const careful = rand() < CAREFUL
  const order = [...Object.values(OLD_ENTRY)]
  const count = 4 + Math.floor(rand() * 7)
  for (let n = 0; n < count; n++) {
    const rest = SHAPES[Math.floor(rand() * SHAPES.length)](n)
    if (files.has(rest)) continue
    const node = { value: new Set(), type: new Set(), packages: new Set(), typeLeaf: false }
    if (rest === FDB) node.packages.add('better-sqlite3')
    if (rest === RUNNER) node.packages.add('node:child_process')
    if (rand() < 0.12) node.packages.add(PACKAGES[Math.floor(rand() * PACKAGES.length)])
    const fits = (from) =>
      !careful || [...hosts.get(from)].every((host) => !oldBanned(host, rest, node.packages))
    const parents = order.filter(fits)
    if (parents.length === 0) continue
    files.set(rest, node)
    hosts.set(rest, new Set())
    const link = (from) => {
      files.get(from).value.add(rest)
      for (const host of hosts.get(from)) hosts.get(rest).add(host)
    }
    link(parents[Math.floor(rand() * parents.length)])
    for (const other of parents)
      if (!files.get(other).value.has(rest) && rand() < CROSS) link(other)
    order.push(rest)
  }
  const leaves = Math.floor(rand() * 3)
  for (let n = 0; n < leaves; n++) {
    const rest = `contracts/t${n}.ts`
    files.set(rest, { value: new Set(), type: new Set(), packages: new Set(), typeLeaf: true })
    const importers = order.filter(() => rand() < 0.3)
    if (importers.length === 0) importers.push(order[Math.floor(rand() * order.length)])
    for (const from of importers) files.get(from).type.add(rest)
  }
  return files
}

function reachOf(files) {
  const reach = new Map([...files.keys()].map((rest) => [rest, new Set()]))
  for (const [host, entry] of Object.entries(OLD_ENTRY)) {
    const stack = [entry]
    const seen = new Set()
    while (stack.length > 0) {
      const rest = stack.pop()
      if (seen.has(rest)) continue
      seen.add(rest)
      reach.get(rest).add(host)
      for (const next of files.get(rest).value) stack.push(next)
    }
  }
  return reach
}

/** 옛 (e)(e2)(e3) — 진입 규율을 뺀 기준. `host` 가 `rest`(패키지 `packages` 를 씀)에 닿으면 위반인가. */
function oldBanned(host, rest, packages) {
  const dirBan =
    host === 'main'
      ? /^(features|adapters|infra\/db)\//.test(rest)
      : host === 'agent'
        ? (rest.startsWith('infra/db/') && rest !== FDB) ||
          rest.startsWith('app/data-host/') ||
          AGENT_BANNED_FILES.includes(rest)
        : rest.startsWith('app/agent-host/') || Z7.includes(rest)
  if (dirBan) return true
  for (const pkg of packages) {
    if (pkg === 'better-sqlite3' && (host === 'main' || (host === 'agent' && rest !== FDB)))
      return true
    if (pkg === 'electron-store' && host === 'agent') return true
    if (
      (pkg === 'node:child_process' || pkg === '@anthropic-ai/claude-agent-sdk') &&
      host === 'data'
    )
      return true
  }
  return false
}

function oldVerdict(files, reach) {
  for (const [rest, node] of files)
    for (const host of reach.get(rest)) if (oldBanned(host, rest, node.packages)) return true
  return false
}

const join2 = (a, b) =>
  !a
    ? b
    : !b
      ? a
      : a === b
        ? a
        : ['main', 'agent', 'data', 'node'].includes(a) &&
            ['main', 'agent', 'data', 'node'].includes(b)
          ? 'node'
          : 'shared'

/** 배치 규칙으로 새 자리를 정한다 — 값으로 닿는 호스트의 결합, 타입 잎은 참조하는 파일들의 결합. */
function placeOf(files, reach) {
  const subject = new Map()
  for (const [rest] of files) {
    const hosts = [...reach.get(rest)]
    if (hosts.length > 0) subject.set(rest, hosts.reduce(join2, null))
  }
  for (const [rest, node] of files) {
    if (!node.typeLeaf) continue
    let s = null
    for (const [from, other] of files) if (other.type.has(rest)) s = join2(s, subject.get(from))
    subject.set(rest, s)
  }
  return subject
}

/** 새 판정의 기준 구현 — 구역 Z1~Z8 · T1 · 패키지 규칙. 위반마다 설명(옛 규칙 · T1 · 위치)을 붙인다. */
function referenceViolations(files, reach, subject) {
  const zone = (rest) => {
    const root = subject.get(rest)
    const z = new Set(root === 'node' ? ['main', 'agent', 'data'] : [root])
    if (/^(features|adapters|infra\/db)\//.test(rest)) z.delete('main')
    if (
      root === 'node' &&
      rest.startsWith('app/') &&
      !ALLOWED.e.shellUsable.includes(`src/node/${rest}`)
    )
      z.delete('main')
    if (
      (rest.startsWith('infra/db/') && rest !== FDB) ||
      rest.startsWith('app/data-host/') ||
      AGENT_BANNED_FILES.includes(rest)
    )
      z.delete('agent')
    if (rest.startsWith('app/agent-host/') || Z7.includes(rest) || rest === RUNNER) z.delete('data')
    return z
  }
  const pkgHosts = (pkg, rest) => {
    if (pkg === 'better-sqlite3') return rest === FDB ? ['main'] : ['main', 'agent']
    if (pkg === 'electron-store') return ['agent']
    return ['data']
  }
  const oldBan = (host, rest) =>
    host === 'main'
      ? /^(features|adapters|infra\/db)\//.test(rest)
      : host === 'agent'
        ? (rest.startsWith('infra/db/') && rest !== FDB) ||
          rest.startsWith('app/data-host/') ||
          AGENT_BANNED_FILES.includes(rest)
        : rest.startsWith('app/agent-host/') || Z7.includes(rest) || rest === RUNNER
  const out = []
  for (const [rest, node] of files) {
    if (node.typeLeaf) continue
    const zf = zone(rest)
    for (const to of node.value) {
      const zt = zone(to)
      for (const host of zf) {
        if (zt.has(host)) continue
        let why = 'unexplained'
        if (!reach.get(rest).has(host)) why = 'location'
        else if (host === 'main' && subject.get(to) === 'node' && to.startsWith('app/')) why = 'T1'
        else if (oldBan(host, to)) why = 'old'
        out.push({ rest, to, host, why })
      }
    }
    for (const pkg of node.packages)
      for (const host of pkgHosts(pkg, rest))
        if (zf.has(host))
          out.push({ rest, pkg, host, why: reach.get(rest).has(host) ? 'old' : 'location' })
  }
  return out
}

function writePlaced(files, subject) {
  const out = {
    [ENTRIES.preload]: BASE[ENTRIES.preload],
    [ENTRIES.renderer]: BASE[ENTRIES.renderer]
  }
  const where = (rest) => `src/${subject.get(rest)}/${rest}`
  for (const [rest, node] of files) {
    const path = where(rest)
    if (node.typeLeaf) {
      out[path] = 'export type T = number\n'
      continue
    }
    let text = ''
    for (const to of node.value) text += imp(path, where(to))
    for (const to of node.type) text += typeImp(path, where(to), `T${text.length}`)
    for (const pkg of node.packages)
      text += `import P${text.length} from '${pkg}'\nexport const p${text.length} = P${text.length}\n`
    out[path] = `${text}export const v = 1\n`
  }
  return out
}

describe('IT-01 시드 고정 생성 트리 — 옛 판정 ⇔ 새 판정', () => {
  it('구현 판정이 기준 구현과 같고, 옛 위반은 모두 새 위반이며, 새 쪽이 더 엄격한 경우는 선언한 강화(T1 · 위치)뿐이다', () => {
    const rand = mulberry32(0x0340)
    let same = 0
    let sameFail = 0
    let samePass = 0
    let tightened = 0
    const kinds = new Set()
    for (let i = 0; i < 120; i++) {
      const files = generate(rand)
      const reach = reachOf(files)
      const subject = placeOf(files, reach)
      const reference = referenceViolations(files, reach, subject)
      const unexplained = reference.filter((v) => v.why === 'unexplained')
      assert.deepEqual(unexplained, [], `기준 구현 자체 점검 #${i}`)
      const old = oldVerdict(files, reach)
      const expected = reference.length > 0
      if (old)
        assert.ok(
          expected,
          `옛 위반이 새 기준에서 빠졌다 #${i}: ${JSON.stringify([...files.keys()])}`
        )
      const placed = writePlaced(files, subject)
      const { violations } = judge(placed, { base: {} })
      assert.equal(
        violations.length > 0,
        expected,
        `구현 판정 ≠ 기준 #${i}: ${JSON.stringify({ placed: Object.keys(placed), reference, violations }, null, 1)}`
      )
      if (old === expected) {
        same++
        if (old) sameFail++
        else samePass++
      } else {
        tightened++
        assert.ok(
          reference.every((v) => v.why !== 'old'),
          `옛 위반 없이 옛 설명이 붙었다 #${i}`
        )
        for (const v of reference) kinds.add(v.why)
      }
    }
    assert.ok(same >= 84, `옛 판정과 같은 트리 ${same}/120`)
    assert.ok(sameFail >= 24 && samePass >= 24, `통과 ${samePass} · 위반 ${sameFail}`)
    assert.ok(tightened >= 1, '선언한 강화가 한 번 이상 나타난다')
    assert.deepEqual([...kinds].sort(), ['T1', 'location'], '두 강화가 모두 나타난다')
  })
})

describe('IT-01 실제 트리', () => {
  it('가드가 실제 트리에서 통과한다', () => {
    const out = run([])
    assert.deepEqual(out.lines, ['check-ui-thread: OK'])
    assert.equal(out.exitCode, 0)
  })

  it('진입점 · 셸 사용 등록이 실제 파일을 가리킨다', () => {
    assert.deepEqual(ALLOWED.e.entries, ENTRIES)
    assert.ok(ALLOWED.e.shellUsable.length > 0)
    for (const file of ALLOWED.e.shellUsable) {
      assert.match(file, /^src\/node\/app\//)
      assert.ok(existsSync(join(APP, file)), file)
    }
  })
})

// ── 마이그레이션 가드 — 이동은 정확 일치(R100)만 통과 ────────────────────────────────────
describe('IT-01 마이그레이션 이동 판정', () => {
  const slash = (p) => p.replace(/\\/g, '/')

  it('두 마이그레이션 쌍은 데이터 호스트 자리를 가리키고 옛 자리를 함께 적는다', () => {
    assert.deepEqual(
      MIGRATION_PAIRS.map((p) => ({
        dir: slash(p.dir),
        source: slash(p.source),
        movedFrom: slash(p.movedFrom)
      })),
      [
        {
          dir: 'src/data/infra/db/migrations',
          source: 'src/data/infra/db/migrate.ts',
          movedFrom: 'src/main/infra/db/migrations'
        },
        {
          dir: 'src/data/features/plugins/mail/migrations',
          source: 'src/data/features/plugins/mail/store/migrate.ts',
          movedFrom: 'src/main/features/plugins/mail/migrations'
        }
      ]
    )
  })

  const core = (name) => [
    `src/main/infra/db/migrations/${name}`,
    `src/data/infra/db/migrations/${name}`
  ]
  const mail = (name) => [
    `src/main/features/plugins/mail/migrations/${name}`,
    `src/data/features/plugins/mail/migrations/${name}`
  ]
  for (const [label, line, ok] of [
    ['같은 이름의 정확 이동(core)', `R100\t${core('0001_initial.sql').join('\t')}`, true],
    ['같은 이름의 정확 이동(mail)', `R100\t${mail('0001_mail.sql').join('\t')}`, true],
    ['새 자리의 추가', 'A\tsrc/data/infra/db/migrations/0042_new.sql', true],
    ['내용이 바뀐 이동', `R097\t${core('0001_initial.sql').join('\t')}`, false],
    [
      '이름이 바뀐 이동',
      `R100\tsrc/main/infra/db/migrations/0001_initial.sql\tsrc/data/infra/db/migrations/0002_other.sql`,
      false
    ],
    [
      '다른 쌍으로의 이동',
      `R100\tsrc/main/infra/db/migrations/0001_initial.sql\tsrc/data/features/plugins/mail/migrations/0001_initial.sql`,
      false
    ],
    ['옛 자리 삭제', 'D\tsrc/main/infra/db/migrations/0001_initial.sql', false],
    ['새 자리 수정', 'M\tsrc/data/infra/db/migrations/0001_initial.sql', false]
  ]) {
    it(`${label} → ${ok ? '통과' : '위반'}`, () => {
      assert.equal(checkAppendOnly([line]).ok, ok)
    })
  }

  it('태그 뒤 옛 자리에서 새 자리로 옮긴 저장소는 통과하고, 옮기며 한 파일을 고치면 실패한다', () => {
    const dir = mkdtempSync(join(tmpdir(), 'exec-migrations-'))
    roots.push(dir)
    const git = (...a) =>
      execFileSync(
        'git',
        [
          '-c',
          'user.name=t',
          '-c',
          'user.email=t@t',
          '-c',
          'commit.gpgsign=false',
          '-c',
          'tag.gpgsign=false',
          ...a
        ],
        {
          cwd: dir,
          stdio: 'pipe'
        }
      )
    const write = (rel, text) => {
      mkdirSync(dirname(join(dir, rel)), { recursive: true })
      writeFileSync(join(dir, rel), text)
    }
    const layout = (root) => {
      write(`app/src/${root}/infra/db/migrations/0001_a.sql`, 'create table a(x);\n')
      write(
        `app/src/${root}/infra/db/migrate.ts`,
        "import a from './migrations/0001_a.sql?raw'\nexport const all = [a]\n"
      )
      write(`app/src/${root}/features/plugins/mail/migrations/0001_m.sql`, 'create table m(x);\n')
      write(
        `app/src/${root}/features/plugins/mail/store/migrate.ts`,
        "import m from '../migrations/0001_m.sql?raw'\nexport const all = [m]\n"
      )
    }
    git('init', '-q')
    layout('main')
    git('add', '-A')
    git('commit', '-q', '-m', 'old')
    git('tag', 'v0.0.1')
    rmSync(join(dir, 'app/src/main'), { recursive: true, force: true })
    layout('data')
    git('add', '-A')
    git('commit', '-q', '-m', 'move')
    const app = join(dir, 'app')
    const quiet = (fn) => {
      const log = console.log
      const error = console.error
      console.log = () => {}
      console.error = () => {}
      try {
        return fn()
      } finally {
        console.log = log
        console.error = error
      }
    }
    assert.equal(
      quiet(() => runCli([''], app)),
      0
    )
    write('app/src/data/infra/db/migrations/0001_a.sql', 'create table a(x, y);\n')
    git('commit', '-q', '-am', 'edit')
    assert.equal(
      quiet(() => runCli([''], app)),
      1
    )
  })
})

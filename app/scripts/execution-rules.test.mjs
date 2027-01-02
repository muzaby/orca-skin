// 0340 UT-01 — 구역·결합·배치 판정 순수부 단위 시험 (MD-01 · C1 oracle, TS·fs 없음).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ALLOWED, NODE_SIDE, joinSubject, judgeExecution, zoneOf } from './ui-thread-rules.mjs'

const sorted = (set) => [...set].sort()

const ENTRIES = ALLOWED.e.entries

function runTree(files, { unreached = [], drop = [] } = {}) {
  const present = new Set(Object.keys(files).filter((f) => !drop.includes(f)))
  const allowed = {
    ...ALLOWED,
    m: { unreached }
  }
  return judgeExecution({
    files: [...present],
    importsOf: (f) => files[f] ?? [],
    resolve: (_from, spec) => {
      if (spec.startsWith('pkg:')) return { package: spec.slice(4) }
      if (spec.startsWith('asset:')) return { asset: spec }
      if (present.has(spec)) return { file: spec }
      return { unresolved: spec }
    },
    exists: (f) => present.has(f),
    allowed
  })
}

const baseFiles = () => ({
  [ENTRIES.main]: [],
  [ENTRIES.agent]: [],
  [ENTRIES.data]: [],
  [ENTRIES.preload]: [],
  [ENTRIES.renderer]: []
})

const val = (specifier, line = 1) => ({ specifier, typeOnly: false, line })
const typ = (specifier, line = 1) => ({ specifier, typeOnly: true, line })

describe('UT-01 zoneOf', () => {
  it('위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로', () => {
    assert.deepEqual(sorted(zoneOf('src/shared/ipc.ts')), [
      'agent',
      'data',
      'main',
      'preload',
      'renderer'
    ])
    assert.deepEqual(sorted(zoneOf('src/node/infra/x.ts')), ['agent', 'data', 'main'])
    assert.deepEqual(sorted(zoneOf('src/node/shared/x.ts')), ['agent', 'data', 'main'])
    assert.deepEqual(sorted(zoneOf('src/main/app/shell/boot.ts')), ['main'])
    assert.deepEqual(sorted(zoneOf('src/agent/infra/x.ts')), ['agent'])
    assert.deepEqual(sorted(zoneOf('src/data/infra/x.ts')), ['data'])
    assert.deepEqual(sorted(zoneOf('src/renderer/src/main.tsx')), ['renderer'])
    assert.deepEqual(sorted(zoneOf('src/preload/index.ts')), ['preload'])
    assert.deepEqual(sorted(zoneOf('scripts/other.mjs')), [])
  })

  it('금지 칸 Z1·Z3~Z8 및 except 예외', () => {
    assert.deepEqual(sorted(zoneOf('src/node/features/chat/a.ts')), ['agent', 'data'])
    assert.deepEqual(sorted(zoneOf('src/node/infra/db/x.ts')), ['data'])
    assert.deepEqual(sorted(zoneOf('src/node/infra/db/file-database.ts')), ['agent', 'data'])
    assert.deepEqual(sorted(zoneOf('src/node/app/data-host/x.ts')), ['data'])
    assert.deepEqual(sorted(zoneOf('src/node/infra/settings-store.ts')), ['data', 'main'])
    assert.deepEqual(sorted(zoneOf('src/node/adapters/claude/adapter.ts')), ['agent'])
    assert.deepEqual(sorted(zoneOf('src/node/adapters/claude/settings.ts')), ['agent', 'data'])
    assert.deepEqual(sorted(zoneOf('src/node/infra/shell/shell-runner.ts')), ['agent', 'main'])
  })

  it('T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지', () => {
    assert.deepEqual(sorted(zoneOf('src/node/app/x.ts')), ['agent', 'data'])
    assert.deepEqual(sorted(zoneOf('src/node/app/host-runtime.ts')), ['agent', 'data', 'main'])
    assert.deepEqual(sorted(zoneOf('src/node/infra/x.ts')), ['agent', 'data', 'main'])
  })
})

describe('UT-01 joinSubject & NODE_SIDE', () => {
  it('빈 값 · 동일 · node 둘 → node · 창 섞임 → shared', () => {
    assert.deepEqual(NODE_SIDE, ['main', 'agent', 'data', 'node'])
    assert.equal(joinSubject(null, 'agent'), 'agent')
    assert.equal(joinSubject('agent', null), 'agent')
    assert.equal(joinSubject('data', 'data'), 'data')
    assert.equal(joinSubject('agent', 'data'), 'node')
    assert.equal(joinSubject('main', 'node'), 'node')
    assert.equal(joinSubject('agent', 'renderer'), 'shared')
    assert.equal(joinSubject('node', 'preload'), 'shared')
    assert.equal(joinSubject('renderer', 'agent'), 'shared')
  })
})

describe('UT-01 judgeExecution (e) 구역 규칙', () => {
  it('정상 최소 트리는 위반이 없다', () => {
    const out = runTree(baseFiles())
    assert.deepEqual(out.violations, [])
    assert.deepEqual(out.findings, [])
  })

  it('값 import 구역 불일치 · 타입 전용 허용 · 자산 무시', () => {
    const fail = runTree({
      ...baseFiles(),
      [ENTRIES.main]: [val('src/main/features/a/x.ts')],
      'src/main/features/a/x.ts': []
    })
    assert.deepEqual(
      fail.violations.map((v) => [v.rule, v.file]),
      [['e', ENTRIES.main]]
    )

    const ok = runTree({
      ...baseFiles(),
      [ENTRIES.main]: [typ('src/main/features/a/x.ts'), val('asset:./a.sql')],
      'src/main/features/a/x.ts': []
    })
    assert.deepEqual(ok.violations, [])
  })

  it('fail-closed — 비리터럴 · 미해석 상대 · 진입점 부재', () => {
    const nonLit = runTree({
      ...baseFiles(),
      [ENTRIES.main]: [{ specifier: null, typeOnly: false, line: 3 }]
    })
    assert.equal(nonLit.violations[0].rule, 'e')
    assert.equal(nonLit.violations[0].line, 3)

    const missing = runTree({
      ...baseFiles(),
      [ENTRIES.main]: [val('src/main/missing.ts', 5)]
    })
    assert.equal(missing.violations[0].rule, 'e')
    assert.equal(missing.violations[0].line, 5)

    const noEntry = runTree(baseFiles(), { drop: [ENTRIES.agent] })
    assert.ok(noEntry.violations.some((v) => v.rule === 'e' && v.file === ENTRIES.agent))
  })

  it('web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다', () => {
    const ok = runTree({
      ...baseFiles(),
      [ENTRIES.renderer]: [
        { specifier: null, typeOnly: false, line: 1 },
        val('src/renderer/src/missing.ts'),
        val('pkg:better-sqlite3')
      ]
    })
    assert.deepEqual(ok.violations, [])
  })

  it('패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭', () => {
    const ban = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [val('pkg:electron-store', 2)]
    })
    assert.deepEqual(
      ban.violations.map((v) => [v.rule, v.file, v.line]),
      [['e', ENTRIES.agent, 2]]
    )

    const subPath = runTree({
      ...baseFiles(),
      [ENTRIES.data]: [val('pkg:@opencode-ai/sdk/v2/client', 4)]
    })
    assert.deepEqual(
      subPath.violations.map((v) => [v.rule, v.file]),
      [['e', ENTRIES.data]]
    )

    const allowedFile = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [val('src/node/infra/db/file-database.ts')],
      [ENTRIES.data]: [val('src/node/infra/db/file-database.ts')],
      'src/node/infra/db/file-database.ts': [val('pkg:better-sqlite3')]
    })
    assert.deepEqual(allowedFile.violations, [])

    const typePkg = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [typ('pkg:electron-store')]
    })
    assert.deepEqual(typePkg.violations, [])
  })
})

describe('UT-01 judgeExecution (m) 배치 규칙', () => {
  it('결합 자리 ≠ 위치 → (m)', () => {
    const out = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [val('src/node/infra/only-agent.ts')],
      'src/node/infra/only-agent.ts': []
    })
    assert.deepEqual(
      out.violations.map((v) => [v.rule, v.file]),
      [['m', 'src/node/infra/only-agent.ts']]
    )
  })

  it('미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반', () => {
    const forkOk = runTree(
      { ...baseFiles(), 'src/data/features/plugins/x.ts': [] },
      {
        unreached: [
          { file: 'src/data/features/plugins/x.ts', kind: 'fork-extension', reason: '확장' }
        ]
      }
    )
    assert.deepEqual(forkOk.violations, [])

    const toolOk = runTree(
      { ...baseFiles(), 'src/node/infra/tool.ts': [] },
      { unreached: [{ file: 'src/node/infra/tool.ts', kind: 'tooling', reason: '도구' }] }
    )
    assert.deepEqual(toolOk.violations, [])

    const unreg = runTree({ ...baseFiles(), 'src/data/features/plugins/x.ts': [] })
    assert.deepEqual(
      unreg.violations.map((v) => v.rule),
      ['m']
    )

    const wrongKindPlace = runTree(
      { ...baseFiles(), 'src/node/features/plugins/x.ts': [] },
      {
        unreached: [
          { file: 'src/node/features/plugins/x.ts', kind: 'fork-extension', reason: '확장' }
        ]
      }
    )
    assert.deepEqual(
      wrongKindPlace.violations.map((v) => v.rule),
      ['m']
    )

    const badGone = runTree(baseFiles(), {
      unreached: [{ file: 'src/data/gone.ts', kind: 'fork-extension', reason: '없음' }]
    })
    assert.deepEqual(
      badGone.violations.map((v) => [v.rule, v.file]),
      [['m', 'src/data/gone.ts']]
    )

    const badReached = runTree(baseFiles(), {
      unreached: [{ file: ENTRIES.data, kind: 'fork-extension', reason: '도달함' }]
    })
    assert.deepEqual(
      badReached.violations.map((v) => [v.rule, v.file]),
      [['m', ENTRIES.data]]
    )

    const badKind = runTree(
      { ...baseFiles(), 'src/data/a.ts': [] },
      { unreached: [{ file: 'src/data/a.ts', kind: 'unknown', reason: '모르는 종류' }] }
    )
    assert.equal(badKind.violations.length, 2)
    assert.ok(badKind.violations.some((v) => v.detail.includes('종류')))

    const badBlankReason = runTree(
      { ...baseFiles(), 'src/data/b.ts': [] },
      { unreached: [{ file: 'src/data/b.ts', kind: 'fork-extension', reason: '   ' }] }
    )
    assert.equal(badBlankReason.violations.length, 2)
    assert.ok(badBlankReason.violations.some((v) => v.detail.includes('reason')))

    const badNonStringReason = runTree(
      { ...baseFiles(), 'src/data/c.ts': [] },
      { unreached: [{ file: 'src/data/c.ts', kind: 'fork-extension', reason: 123 }] }
    )
    assert.equal(badNonStringReason.violations.length, 2)
    assert.ok(badNonStringReason.violations.some((v) => v.detail.includes('reason')))
  })

  it('P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계', () => {
    // 순환 값 참조에서도 reach 가 무한 루프에 빠지지 않는다.
    const cycle = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [val('src/agent/a.ts')],
      'src/agent/a.ts': [val('src/agent/b.ts')],
      'src/agent/b.ts': [val('src/agent/a.ts')]
    })
    assert.deepEqual(cycle.violations, [])

    const p3 = runTree(
      {
        ...baseFiles(),
        [ENTRIES.agent]: [val('src/node/infra/shared-by-fork.ts')],
        'src/data/features/plugins/x.ts': [val('src/node/infra/shared-by-fork.ts')],
        'src/node/infra/shared-by-fork.ts': []
      },
      {
        unreached: [
          { file: 'src/data/features/plugins/x.ts', kind: 'fork-extension', reason: '확장' }
        ]
      }
    )
    assert.deepEqual(p3.violations, [])

    // data 가 값으로 도달한 파일을 agent 가 타입 전용으로만 참조해도 data 자리를 유지한다(P3·P5 비침범).
    const typeOnlyAcrossHosts = runTree({
      ...baseFiles(),
      [ENTRIES.data]: [val('src/data/only-data.ts')],
      [ENTRIES.agent]: [typ('src/data/only-data.ts')],
      'src/data/only-data.ts': []
    })
    assert.deepEqual(typeOnlyAcrossHosts.violations, [])

    const p5Chain = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [typ('src/node/contracts/a.ts')],
      [ENTRIES.data]: [typ('src/node/contracts/a.ts')],
      'src/node/contracts/a.ts': [typ('src/node/contracts/b.ts')],
      'src/node/contracts/b.ts': []
    })
    assert.deepEqual(p5Chain.violations, [])

    // 진입점에서 상대 경로로 닿지 않은 renderer 파일(별칭 import 대상)도 renderer 주체로 인정돼 shared 를 성립시킨다.
    const aliasRenderer = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [val('src/shared/u.ts')],
      'src/renderer/src/page.tsx': [val('src/shared/u.ts')],
      'src/shared/u.ts': []
    })
    assert.deepEqual(aliasRenderer.violations, [])

    // node 도달 없이 renderer 만 타입 참조하는 파일은 shared 가 아니라 renderer 자리다.
    const rendererOnlyShared = runTree({
      ...baseFiles(),
      [ENTRIES.renderer]: [typ('src/shared/only-r.ts')],
      'src/shared/only-r.ts': []
    })
    assert.deepEqual(
      rendererOnlyShared.violations.map((v) => [v.rule, v.file]),
      [['m', 'src/shared/only-r.ts']]
    )

    const webRendererType = runTree({
      ...baseFiles(),
      [ENTRIES.agent]: [val('src/shared/r.ts')],
      [ENTRIES.renderer]: [typ('src/shared/r.ts')],
      'src/shared/r.ts': []
    })
    assert.deepEqual(webRendererType.violations, [])

    const webPreloadType = runTree({
      ...baseFiles(),
      [ENTRIES.main]: [val('src/shared/p.ts')],
      [ENTRIES.preload]: [typ('src/shared/p.ts')],
      'src/shared/p.ts': []
    })
    assert.deepEqual(webPreloadType.violations, [])

    const webValueToShared = runTree({
      ...baseFiles(),
      [ENTRIES.main]: [val('src/shared/v.ts')],
      [ENTRIES.preload]: [val('src/shared/v.ts')],
      'src/shared/v.ts': []
    })
    assert.deepEqual(webValueToShared.violations, [])

    const webMisplaced = runTree({
      ...baseFiles(),
      [ENTRIES.main]: [val('src/main/p.ts')],
      [ENTRIES.preload]: [typ('src/main/p.ts')],
      'src/main/p.ts': []
    })
    assert.deepEqual(
      webMisplaced.violations.map((v) => [v.rule, v.file]),
      [['m', 'src/main/p.ts']]
    )

    // preload 가 renderer 파일을 값 참조해도 P3 가 web 파일 subject 를 shared 로 바꾸지 않는다.
    const preloadToRenderer = runTree({
      ...baseFiles(),
      [ENTRIES.preload]: [val('src/renderer/src/child.tsx')],
      'src/renderer/src/child.tsx': []
    })
    assert.deepEqual(preloadToRenderer.violations, [])
  })
})

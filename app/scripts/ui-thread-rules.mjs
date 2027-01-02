// 실행 위치·경로 규칙의 정본 (handoff 0324 D-008·D-028 · 0340 D-006·D-007).
//
// 판정(`check-ui-thread.mjs`)과 실패 메시지가 이 표 하나를 본다. 같은 표가
// `docs/arch/execution-model.md` 의 경로 표에 있고, 가드가 두 표의 규칙 id 를 대조한다 —
// 규칙을 더하거나 빼면 문서도 같이 고쳐야 통과한다.
//
// 경로는 모두 `app/` 기준이다.

export const DOC = 'docs/arch/execution-model.md'

/** 규칙 표 — `ask` 는 요청하는 곳, `route` 는 써야 할 경로다. 실패 메시지가 그대로 출력한다. */
export const RULES = {
  a: {
    title: 'Node 동기 API',
    ask: '비동기 API',
    route: '`fs/promises` · 비동기 `child_process`'
  },
  b: {
    title: '계산 라이브러리 값 import',
    ask: '계산 워커',
    route: '`src/renderer/src/shared/compute/client.ts`'
  },
  c: {
    title: '세션 본문 조회(`loadSession`)',
    ask: '데이터 호스트',
    route:
      '`sessionApi.load`·`refresh` → 전송층 조립(`src/renderer/src/shared/api/transport/session-load.ts`) → `app/data-host/session-load.ts`'
  },
  d: {
    title: '`ipcMain` 직접 등록',
    ask: '`src/node/infra/ipc/handle.ts`',
    route:
      '`handle` · `handlePlain` · `on` (`ipcMain` 은 `infra/ipc/electron-transport.ts` 와 셸의 호스트 포트 채널 `app/shell/electron-hosts.ts` 만)'
  },
  e: {
    title: '실행 주체 import 경계 (구역 규칙)',
    ask: '그 일을 소유한 실행 주체',
    route:
      '셸: 수명 이벤트 → `LifecycleState` · 에이전트: 피어 링크(`data.query`·`data.write`) · 데이터: 피어 링크(`agent.call`)'
  },
  f: {
    title: '호스트의 Electron 값 import · `worker_threads`',
    ask: 'main(셸)',
    route: '셸 서비스 클라이언트(`src/node/app/host-shell-client.ts` — 두 호스트가 같이 쓴다)'
  },
  g: {
    title: '창 통지 API',
    ask: 'renderer',
    route: '`src/node/infra/ipc/send.ts` 의 통지 함수'
  },
  h: {
    title: '`window.oo` · `window.ooBridge` 접근',
    ask: '채널을 소유한 프로세스(에이전트 호스트 · 데이터 호스트 · 셸)',
    route:
      '`src/renderer/src/shared/api/*` → `window.oo`(전송층이 preload 다리 위에 만든다) → 채널 소유 표 → 호스트 포트 또는 다리'
  },
  i: {
    title: '`Worker` 생성',
    ask: '계산 워커',
    route: '`src/renderer/src/shared/compute/client.ts`'
  },
  j: {
    title: '프로세스 기동',
    ask: '등록된 기동 모듈',
    route:
      '`infra/git/runner` · `infra/shell/shell-runner` · 하네스 어댑터 · 셸의 `host-supervisor`·`electron-hosts`'
  },
  k: {
    title: 'DB 연결',
    ask: '데이터 호스트의 `DbQueries`',
    route:
      '데이터 호스트 안에서는 `ctx.db` 주입 · 에이전트 호스트에서는 데이터 링크(`data.query`·`data.write`)'
  },
  l: {
    title: '영속 파일(`electron-store`)',
    ask: '데이터 호스트의 세 스토어(창 상태는 셸의 `ShellState`)',
    route: '주입받은 `userData` 를 `cwd` 로 — `new Store({ …, cwd })`'
  },
  m: {
    title: '실행 주체 배치',
    ask: '배치 규칙(값으로 닿는 호스트의 결합)',
    route: '`src/<주체>/` — 닿지 않는 파일은 `ALLOWED.m.unreached` 에 등록'
  },
  n: {
    title: '시험의 실행 주체 경계',
    ask: '시험이 사는 실행 주체 안의 협력자(주체 사이 계약은 공용 영역의 계약 표본)',
    route:
      '자기 주체 · `src/node` · `src/shared` 만 참조·읽기 — 교차 스윕·실제 CLI 통합은 `scripts/policy/`·`scripts/e2e/` 에 `ALLOWED.n` 등록'
  }
}

export const RULE_IDS = Object.keys(RULES)

// ── 실행 주체 구역·결합·배치 순수 판정 (TS·fs 없음, handoff 0340 D-014) ────────────────
export const NODE_SIDE = ['main', 'agent', 'data', 'node']
const KIND_SUBJECT = { 'fork-extension': 'data', staged: 'agent', tooling: 'node' }
const mixedSubject = (a, b) => (NODE_SIDE.includes(a) && NODE_SIDE.includes(b) ? 'node' : 'shared')
export const joinSubject = (a, b) => (!a ? b : !b ? a : a === b ? a : mixedSubject(a, b))

const WEB_SIDE = ['renderer', 'preload']
const packageMatches = (spec, name) => spec === name || spec.startsWith(`${name}/`)

function rootOf(file) {
  const m = /^src\/(main|agent|data|node|shared)\//.exec(file)
  if (m) return m[1]
  if (file.startsWith('src/renderer/')) return 'renderer'
  if (file.startsWith('src/preload/')) return 'preload'
  return null
}

function restOf(file) {
  const m = /^src\/(?:main|agent|data|node)\/(.*)$/.exec(file)
  return m ? m[1] : null
}

export function zoneOf(file, e = ALLOWED.e) {
  const root = rootOf(file)
  const zone = new Set(
    root === 'shared'
      ? ['main', 'agent', 'data', 'renderer', 'preload']
      : root === 'node'
        ? ['main', 'agent', 'data']
        : root
          ? [root]
          : []
  )
  const rest = restOf(file)
  if (rest === null) return zone
  for (const rule of e.zones) {
    const dirHit = rule.dirs?.some((dir) => rest.startsWith(dir)) && !rule.except?.includes(rest)
    const fileHit = rule.files?.includes(rest)
    if (dirHit || fileHit) for (const host of rule.hosts) zone.delete(host)
  }
  if (root === 'node' && rest.startsWith('app/') && !e.shellUsable.includes(file)) {
    zone.delete('main')
  }
  return zone
}

export function judgeExecution({ files, importsOf, resolve, exists, allowed = ALLOWED }) {
  const e = allowed.e
  const unreachedReg = allowed.m.unreached
  const violations = []
  const findings = []
  const fail = (rule, file, line, detail) => {
    violations.push({ rule, file, line, detail })
    findings.push({ rule, file, line, detail, ok: false })
  }

  for (const [host, entry] of Object.entries(e.entries)) {
    if (!exists(entry)) fail('e', entry, 0, `${host} 진입점 파일이 없다`)
  }

  const prod = files.filter((f) => rootOf(f) !== null)
  const prodSet = new Set(prod)
  const edges = new Map()

  for (const file of prod) {
    const web = WEB_SIDE.includes(rootOf(file))
    const zFrom = zoneOf(file, e)
    const rest = restOf(file)
    const list = []
    for (const imp of importsOf(file)) {
      if (imp.specifier === null) {
        if (!web) fail('e', file, imp.line, '지정자가 문자열 리터럴이 아닌 import — 판정할 수 없다')
        continue
      }
      const target = resolve(file, imp.specifier)
      if (target.unresolved) {
        if (!web) fail('e', file, imp.line, `\`${imp.specifier}\` 를 파일로 풀 수 없다`)
        continue
      }
      if (target.package) {
        if (!imp.typeOnly) {
          for (const rule of e.packages) {
            if (!rule.names.some((name) => packageMatches(target.package, name))) continue
            for (const host of rule.hosts) {
              if (!zFrom.has(host)) continue
              if (rule.allow?.[host]?.includes(rest)) continue
              fail(
                'e',
                file,
                imp.line,
                `구역(${host})에서 금지 패키지 \`${target.package}\` import`
              )
            }
          }
        }
        continue
      }
      if (prodSet.has(target.file)) {
        list.push({ to: target.file, typeOnly: imp.typeOnly })
        if (!web && !imp.typeOnly) {
          const zTo = zoneOf(target.file, e)
          const outside = [...zFrom].filter((host) => !zTo.has(host))
          if (outside.length > 0) {
            fail(
              'e',
              file,
              imp.line,
              `구역(${outside.join('·')})이 대상 \`${target.file}\` 구역 밖이다`
            )
          }
        }
      }
    }
    edges.set(file, list)
  }

  // (m) P1 — 진입점에서 값 참조로 닿는 실행 주체.
  const reach = {}
  for (const [host, entry] of Object.entries(e.entries)) {
    const seen = new Set()
    const stack = prodSet.has(entry) ? [entry] : []
    while (stack.length > 0) {
      const f = stack.pop()
      if (seen.has(f)) continue
      seen.add(f)
      for (const edge of edges.get(f)) if (!edge.typeOnly) stack.push(edge.to)
    }
    reach[host] = seen
  }

  const importers = new Map(prod.map((f) => [f, []]))
  for (const f of prod) {
    for (const edge of edges.get(f))
      importers.get(edge.to).push({ from: f, typeOnly: edge.typeOnly })
  }

  const place = (assigned) => {
    const subject = new Map()
    for (const f of prod) {
      const root = rootOf(f)
      if (WEB_SIDE.includes(root)) {
        subject.set(f, root)
        continue
      }
      let base = null
      for (const host of Object.keys(e.entries)) {
        if (reach[host].has(f)) base = joinSubject(base, host)
      }
      if (base && importers.get(f).some((i) => WEB_SIDE.includes(rootOf(i.from)))) {
        base = joinSubject(base, 'shared')
      }
      if (assigned.has(f)) base = assigned.get(f)
      if (base) subject.set(f, base)
    }
    // P3 — 값 참조를 따라 결합을 내린다.
    for (let changed = true; changed;) {
      changed = false
      for (const f of prod) {
        const from = subject.get(f)
        for (const edge of edges.get(f)) {
          if (edge.typeOnly || WEB_SIDE.includes(rootOf(edge.to))) continue
          const before = subject.get(edge.to)
          const next = joinSubject(from, before)
          if (next !== before) {
            subject.set(edge.to, next)
            changed = true
          }
        }
      }
    }
    // P5 — 값으로 닿지 않는 파일은 참조하는 파일들의 결합.
    const typed = new Map()
    for (let changed = true; changed;) {
      changed = false
      for (const f of prod) {
        if (subject.has(f)) continue
        let next = typed.get(f)
        for (const i of importers.get(f)) {
          const v = subject.get(i.from) ?? typed.get(i.from)
          if (v) next = joinSubject(next, v)
        }
        if (next !== typed.get(f)) {
          typed.set(f, next)
          changed = true
        }
      }
    }
    for (const [f, v] of typed) subject.set(f, v)
    return subject
  }

  // P4 — 미도달 파일은 등록한 종류로만 자리를 얻는다.
  const free = place(new Map())
  const unreachedSet = new Set(prod.filter((f) => !free.has(f)))
  const assigned = new Map()
  for (const entry of unreachedReg) {
    if (!unreachedSet.has(entry.file)) {
      fail('m', entry.file, 0, '미도달 표의 항목이 미도달 파일이 아니다(닿거나 없는 파일)')
      continue
    }
    const kindSubject = KIND_SUBJECT[entry.kind]
    if (!kindSubject) {
      fail('m', entry.file, 0, `알 수 없는 미도달 등록 종류: ${entry.kind}`)
      continue
    }
    if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
      fail('m', entry.file, 0, '미도달 등록에 reason 이 비어 있다')
      continue
    }
    assigned.set(entry.file, kindSubject)
  }
  for (const f of unreachedSet) {
    if (!assigned.has(f)) {
      fail('m', f, 0, '진입점에서 닿지 않고 ALLOWED.m.unreached 에 등록되지 않았다')
    }
  }

  const subject = place(assigned)
  for (const f of prod) {
    const expected = subject.get(f)
    if (expected && expected !== rootOf(f)) {
      fail(
        'm',
        f,
        0,
        `판정된 실행 주체 자리 \`src/${expected}/\` 와 위치 \`src/${rootOf(f)}/\` 가 다르다`
      )
    }
  }

  return { violations, findings }
}

/** 테스트 지원 파일 — 프로덕션 경로가 아니라 모든 규칙에서 뺀다. */
export const TEST_FILE = /\.(test|testfixture|testlib|testHarness)\.[cm]?[jt]sx?$/

// ── (n) 시험의 실행 주체 경계 — 방향표와 순수 판정 (handoff 0341 D-009·D-013) ─────────────
/** 시험 소스가 참조·읽을 수 있는 실행 주체 — production 방향(규칙 (e))과 같다: 자기 주체 + 그 아래 공용. */
export const TEST_ALLOWED = {
  main: ['main', 'node', 'shared'],
  agent: ['agent', 'node', 'shared'],
  data: ['data', 'node', 'shared'],
  node: ['node', 'shared'],
  preload: ['preload', 'shared'],
  renderer: ['renderer', 'shared'],
  shared: ['shared']
}

/** 경로를 `/` 구분·`.`·`..` 정리한 posix 형태로 맞춘다(Windows 구분자 포함). */
export function normalizeTestPath(path) {
  const out = []
  for (const part of path.replaceAll('\\', '/').split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..' && out.length > 0 && out.at(-1) !== '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

/** 시험 파일(app 기준 posix)이 사는 실행 주체. `src/<주체>/…` 밖이면 `null`. */
export function testSubjectOf(testFile) {
  const m = /^src\/([^/]+)\//.exec(normalizeTestPath(testFile))
  return m && Object.hasOwn(TEST_ALLOWED, m[1]) ? m[1] : null
}

/**
 * 시험 `testFile` 이 `target`(app 기준 경로)을 참조·읽는 것을 판정한다 — 위반이면 사유 문구(대상 경로 포함),
 * 허용이면 `null`. 정적 규칙과 실행 중 읽기 가드가 같은 방향표 `TEST_ALLOWED` 를 쓴다.
 * `src` 자체·그 조상·`src` 밖(`scripts/`·`../docs`)은 허용이고, 주체가 없는 시험 파일은 판정하지 않는다
 * (`scripts/policy`·`scripts/e2e` 는 등록 표 몫).
 */
export function judgeSourceRead(testFile, target) {
  const subject = testSubjectOf(testFile)
  if (subject === null) return null
  const area = /^src\/([^/]+)/.exec(normalizeTestPath(target))?.[1]
  if (area === undefined || TEST_ALLOWED[subject].includes(area)) return null
  const what = Object.hasOwn(TEST_ALLOWED, area)
    ? `실행 주체 \`${area}\``
    : `주체가 아닌 \`src/${area}\``
  return `\`${subject}\` 시험이 \`${target}\` 를 참조·읽는다 — ${what} 는 허용 밖(허용: ${TEST_ALLOWED[subject].join('·')})`
}

const MAIN = 'src/main/'
const AGENT = 'src/agent/'
const DATA = 'src/data/'
const NODE = 'src/node/'
const RENDERER = 'src/renderer/src/'

/**
 * (a) 동기 API 등록 표. `count` 는 그 파일의 동기 API 이름 개수와 정확히 같아야 한다 —
 * 늘어도 줄어도 실패한다. `class` 는 남겨도 되는 이유의 종류다:
 * `boot`(부팅·마이그레이션 전용) · `single-file`(파일 하나의 읽기·쓰기·존재 확인) ·
 * `capped`(상한 상수 있음) · `tooling`(프로덕션 경로 아님).
 */
export const SYNC_CLASSES = ['boot', 'single-file', 'capped', 'tooling']

export const SYNC_REGISTRY = [
  {
    file: `${AGENT}adapters/claude/adapt.ts`,
    count: 2,
    class: 'single-file',
    reason: '경로 하나의 존재 확인'
  },
  {
    file: `${AGENT}adapters/claude/adapter.ts`,
    count: 2,
    class: 'single-file',
    reason: '설정 파일 하나를 읽는다'
  },
  {
    file: `${AGENT}adapters/claude/edit-preview.ts`,
    count: 4,
    class: 'capped',
    reason: '편집 미리보기 — 1MiB 상한(0229 E-006)'
  },
  {
    file: `${NODE}adapters/claude/native-settings-file.ts`,
    count: 4,
    class: 'single-file',
    reason: 'native 설정 파일 하나 — `readSync` 는 같은 이름의 로컬 함수'
  },
  {
    file: `${AGENT}adapters/claude/project-reconciliation.ts`,
    count: 4,
    class: 'single-file',
    reason: '프로젝트 설정 파일 하나의 존재 확인·읽기'
  },
  {
    file: `${AGENT}adapters/claude/project-settings.ts`,
    count: 2,
    class: 'single-file',
    reason: '경로 하나의 stat'
  },
  {
    file: `${NODE}adapters/claude/settings.ts`,
    count: 5,
    class: 'single-file',
    reason: '설정 파일 하나의 존재 확인·읽기'
  },
  {
    file: `${NODE}adapters/common/git-root.ts`,
    count: 2,
    class: 'single-file',
    reason: '경로 하나의 stat'
  },
  {
    file: `${AGENT}adapters/opencode/v1/server-profile.ts`,
    count: 4,
    class: 'single-file',
    reason: '실행 파일 경로 하나의 존재 확인·stat'
  },
  {
    file: `${AGENT}adapters/opencode/v1/server.ts`,
    count: 5,
    class: 'single-file',
    reason: '실행 파일·설정 경로의 존재 확인'
  },
  {
    file: `${AGENT}adapters/opencode/v2/cli.ts`,
    count: 5,
    class: 'single-file',
    reason: '실행 파일 경로 하나의 존재 확인·stat'
  },
  {
    file: `${NODE}adapters/opencode/v1/settings.ts`,
    count: 3,
    class: 'single-file',
    reason: '설정 파일 하나를 읽는다'
  },
  {
    file: `${MAIN}app/shell/shell-state-file.ts`,
    count: 2,
    class: 'boot',
    reason: '셸 상태 파일이 없는 첫 실행에서 기존 설정 파일 하나를 읽는다(창 생성 전)'
  },
  {
    file: `${AGENT}features/extensions/claude/deployer.ts`,
    count: 7,
    class: 'single-file',
    reason: '배포 대상 경로의 존재 확인'
  },
  {
    file: `${NODE}features/extensions/claude/scaffold.ts`,
    count: 6,
    class: 'single-file',
    reason: '스킬 뼈대 — 디렉토리 하나의 생성·열거(사용자 동작 1회)'
  },
  {
    file: `${DATA}features/extensions/common/mcp/file.ts`,
    count: 2,
    class: 'single-file',
    reason: 'MCP 설정 파일 하나를 읽는다'
  },
  {
    file: `${DATA}features/extensions/common/skills/seed.ts`,
    count: 2,
    class: 'boot',
    reason: '부팅 때 스킬 시드의 존재 확인'
  },
  {
    file: `${AGENT}features/harnesses/common/settings-write.ts`,
    count: 10,
    class: 'single-file',
    reason: '설정 파일 하나의 쓰기·삭제'
  },
  {
    file: `${NODE}features/harnesses/common/settings.ts`,
    count: 5,
    class: 'single-file',
    reason: 'settings 디렉토리 하나의 열거와 파일 읽기'
  },
  {
    file: `${MAIN}index.ts`,
    count: 2,
    class: 'single-file',
    reason: '`app://` 자산 경로 하나의 존재 확인'
  },
  {
    file: `${NODE}infra/config/json-file.ts`,
    count: 9,
    class: 'single-file',
    reason: 'JSON 설정 파일 하나의 원자적 읽기·쓰기'
  },
  {
    file: `${NODE}infra/config/oo-file.ts`,
    count: 4,
    class: 'single-file',
    reason: '`orcinus-orca.json` 하나의 존재 확인·읽기'
  },
  {
    file: `${DATA}infra/db/migrate.ts`,
    count: 9,
    class: 'boot',
    reason: '부팅 마이그레이션의 백업 판정'
  },
  {
    file: `${NODE}infra/log/file-transport.ts`,
    count: 16,
    class: 'single-file',
    reason: '로그 파일 하나의 추가·회전 — 종료 직전 flush 가 동기여야 한다'
  },
  {
    file: `${NODE}infra/source-scan.ts`,
    count: 6,
    class: 'tooling',
    reason: '소스 가드 테스트의 트리 스캔 — 프로덕션 경로 아님'
  }
]

const STAGED_REASON =
  'OpenCode 2.x 교체를 나누어 넣는 중 — 전환 handoff(0369)가 진입점에 잇고 이 등록을 지운다'
const OPENCODE_V2 = [
  'adapter',
  'approval',
  'background',
  'catalog',
  'channel',
  'choice',
  'cli',
  'client',
  'configured-resources',
  'descriptor',
  'engine',
  'errors',
  'event-hub',
  'events',
  'folders',
  'index',
  'instructions',
  'managed-mcp',
  'mcp',
  'mcp-exclusion',
  'policy',
  'server',
  'server-profile',
  'session',
  'text-feed',
  'tools',
  'wait-phase'
]
const FORK_EXTENSION_REASON =
  '포크 배포가 app/deployment/plugins.ts 의 createPluginBindings 로 배선하는 데이터 호스트 확장 — 기본 배포 진입점에서 닿지 않는다'
const TOOLING_REASON = '시험 전용 헬퍼(파일 머리 주석) — 런타임 경로에서 부르지 않는다'

export const ALLOWED = {
  // (b) 계산 라이브러리 — 워커 구역은 전부, `inline.ts` 는 `diff` 만.
  b: {
    modules: ['shiki', 'diff', 'unified', 'remark-parse', 'remark-rehype'],
    anyModule: [`${RENDERER}shared/compute/worker/`],
    byModule: { diff: [`${RENDERER}shared/compute/inline.ts`] }
  },
  // (c) `loadSession` 을 import 해도 되는 자리.
  c: {
    module: `${DATA}features/history/reader`,
    name: 'loadSession',
    files: [`${DATA}app/data-host/session-load.ts`, `${AGENT}app/chat-turn/native-session.ts`]
  },
  // (d) `ipcMain` 을 직접 부르는 유일한 파일 — 등록 API 는 `handle.ts` 의 세 함수다.
  // 셸 ↔ preload 다리의 호스트 포트 채널(`CHANNELS` 밖)은 `app/shell/electron-hosts.ts` 가 듣는다.
  d: { files: [`${MAIN}infra/ipc/electron-transport.ts`, `${MAIN}app/shell/electron-hosts.ts`] },
  // (e) 실행 주체 구역 규칙 (0340 D-006) — 파일별 구역 = 위치가 허락하는 호스트 − 금지 칸 − T1.
  e: {
    entries: {
      main: 'src/main/index.ts',
      agent: 'src/agent/app/agent-host/entry.ts',
      data: 'src/data/app/data-host/entry.ts',
      preload: 'src/preload/index.ts',
      renderer: 'src/renderer/src/main.tsx'
    },
    shellUsable: [
      'src/node/app/host-runtime.ts',
      'src/node/app/host-shell-client.ts',
      'src/node/app/native-settings-lifecycle.ts'
    ],
    zones: [
      { id: 'Z1', hosts: ['main'], dirs: ['features/', 'adapters/', 'infra/db/'] },
      { id: 'Z3', hosts: ['agent'], dirs: ['infra/db/'], except: ['infra/db/file-database.ts'] },
      { id: 'Z4', hosts: ['agent'], dirs: ['app/data-host/'] },
      {
        id: 'Z5',
        hosts: ['agent'],
        files: [
          'infra/settings-store.ts',
          'infra/config/secret-store.ts',
          'infra/config/secret-file.ts'
        ]
      },
      { id: 'Z6', hosts: ['data'], dirs: ['app/agent-host/'] },
      {
        id: 'Z7',
        hosts: ['data'],
        files: [
          'adapters/claude/adapter.ts',
          'adapters/claude/mock.ts',
          'adapters/opencode/index.ts',
          'adapters/opencode/v1/index.ts',
          'adapters/opencode/v1/adapter.ts',
          'adapters/opencode/v1/server.ts'
        ]
      },
      { id: 'Z8', hosts: ['data'], files: ['infra/shell/shell-runner.ts'] }
    ],
    packages: [
      {
        names: ['better-sqlite3'],
        hosts: ['main', 'agent'],
        allow: { agent: ['infra/db/file-database.ts'] }
      },
      { names: ['electron-store'], hosts: ['agent'] },
      {
        names: [
          'child_process',
          'node:child_process',
          '@anthropic-ai/claude-agent-sdk',
          '@opencode-ai/sdk',
          '@opencode/client'
        ],
        hosts: ['data']
      }
    ]
  },
  // (f) 호스트 진입점에서 닿는 모듈 중 `electron` 값을 import 해도 되는 파일.
  f: {
    entries: [`${AGENT}app/agent-host/entry.ts`, `${DATA}app/data-host/entry.ts`],
    // `net` 은 Main·Utility 둘 다에서 쓴다. `net-fetch` 는 수동 리다이렉트 요청을 `net-request` 로 보낸다(0174).
    electronFiles: [`${NODE}infra/net/net-fetch.ts`, `${NODE}infra/net/net-request.ts`],
    threads: ['worker_threads', 'node:worker_threads']
  },
  // (g) 창·포트로 직접 보내도 되는 전송 모듈.
  g: {
    files: [
      `${NODE}infra/ipc/send.ts`,
      `${NODE}infra/ipc/transport.ts`,
      `${MAIN}infra/ipc/electron-transport.ts`,
      `${MAIN}app/shell/host-supervisor.ts`,
      `${MAIN}app/shell/electron-hosts.ts`,
      `${NODE}app/host-runtime.ts`
    ]
  },
  // (h)′ `window.oo` · `window.ooBridge` 를 읽는 자리 — 전송층(`transport/`)이 다리 위에 `window.oo` 를 만든다.
  h: { dirs: [`${RENDERER}shared/api/`] },
  i: { files: [`${RENDERER}shared/compute/client.ts`] },
  j: {
    childProcess: [
      `${AGENT}infra/git/runner.ts`,
      `${NODE}infra/shell/shell-runner.ts`,
      `${AGENT}adapters/opencode/v1/server.ts`,
      `${AGENT}adapters/opencode/v2/server.ts`
    ],
    utilityProcess: [`${MAIN}app/shell/host-supervisor.ts`, `${MAIN}app/shell/electron-hosts.ts`]
  },
  k: {
    files: [`${NODE}infra/db/file-database.ts`, `${NODE}infra/db/warm-file-sqlite.ts`]
  },
  // (l) `electron-store` 를 열어도 되는 파일 — 모두 `cwd` 를 주입받아 연다.
  l: {
    module: 'electron-store',
    files: [
      `${DATA}infra/settings-store.ts`,
      `${DATA}infra/config/secret-file.ts`,
      `${DATA}features/auth/store-file.ts`,
      `${MAIN}app/shell/shell-state-file.ts`
    ]
  },
  // (m) 진입점에서 닿지 않는 프로덕션 파일의 등록 표 (0340 D-007).
  m: {
    unreached: [
      ...OPENCODE_V2.map((name) => ({
        file: `src/agent/adapters/opencode/v2/${name}.ts`,
        kind: 'staged',
        reason: STAGED_REASON
      })),
      {
        file: 'src/data/features/auth/specs/credential.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/harnesses/common/runtime-listing.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/attachment-fs.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/base-path.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/connector.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/download-store.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/limit.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/rest.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/search-render.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/storage-to-markdown.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/confluence/tools.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/jira/attachment-store.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/jira/rest.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/jira/result.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/jira/service.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/jira/source.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/jira/tools.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/attachment-export.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/auth.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/body-window.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/freshness.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/html-body.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/mime.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/normalize.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/pop3/errors.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/pop3/session.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/protection.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/query-builder.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/reconcile.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/retention-window.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/store/index.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/store/migrate.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/sync-manager.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/sync-mode.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/tools.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/features/plugins/mail/types.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/infra/config/user-data-path.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/infra/net/pop3-errors.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/infra/net/pop3-session.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/data/infra/net/pop3-socket.ts',
        kind: 'fork-extension',
        reason: FORK_EXTENSION_REASON
      },
      {
        file: 'src/node/infra/db/warm-file-sqlite.ts',
        kind: 'tooling',
        reason: TOOLING_REASON
      },
      {
        file: 'src/node/infra/source-scan.ts',
        kind: 'tooling',
        reason: TOOLING_REASON
      }
    ]
  },
  // (n) 시험의 실행 주체 경계 (0341 D-010) — 교차가 본질인 시험은 `src` 밖 두 자리에 파일·사유로만 둔다.
  // 등록 표 = 실제 파일 집합이어야 하고, 등록된 시험은 실행 중 읽기 가드에서 빠진다.
  n: {
    // 저장소 규칙 스윕 — 여러 실행 주체의 소스를 읽어 규칙 하나를 대조한다.
    policy: [
      {
        file: 'scripts/policy/browser-window-devtools.test.ts',
        reason: '모든 창 생성자 소스의 webPreferences 보안 베이스라인 스윕'
      },
      {
        file: 'scripts/policy/channel-registration.test.ts',
        reason: '채널 소유 표 ↔ 네 실행 주체의 실제 핸들러 등록 대조'
      },
      {
        file: 'scripts/policy/error-report-registry.test.ts',
        reason: '오류 보고 등록 표 ↔ 셸 소스의 보고 자리 대조'
      },
      {
        file: 'scripts/policy/host-assemblies-order.test.ts',
        reason: '두 호스트 조립 소스의 순서 불변식'
      },
      {
        file: 'scripts/policy/jira-native-boundary.test.ts',
        reason: '전 주체 제품 소스의 Jira 네이티브 패키지 import 경계 스윕'
      },
      {
        file: 'scripts/policy/mail-extension-cost.test.ts',
        reason: '메일 확장 비용 게이트 — 배포 소스·문서 전수 스윕'
      },
      {
        file: 'scripts/policy/managed-mcp-document-contract.test.ts',
        reason: '폐쇄망 확장 문서의 배포 recipe ↔ 두 호스트 소스 대조'
      },
      {
        file: 'scripts/policy/no-node-fetch.test.ts',
        reason: '네 실행 주체 소스의 Node 전역 fetch 사용 스윕'
      },
      {
        file: 'scripts/policy/no-stray-auth-subscribe.test.ts',
        reason: '네 실행 주체 소스의 auth.subscribe 호출 스윕'
      },
      {
        file: 'scripts/policy/pop3-native-boundary.test.ts',
        reason: '네 실행 주체 소스의 네이티브 소켓 모듈 import 스윕'
      },
      {
        file: 'scripts/policy/product-identity.test.ts',
        reason: '제품 식별자 SSOT ↔ 빌드 설정·전 주체 소스의 사본 대조'
      },
      {
        file: 'scripts/policy/worktree-ipc-sweep.test.ts',
        reason: 'worktree IPC 경로의 renderer·셸·에이전트 소스 스윕'
      },
      {
        file: 'scripts/policy/worktree-root-wiring.test.ts',
        reason: 'worktree 루트를 파생하는 모든 호출 자리의 컴포지션 소스 스윕'
      },
      {
        file: 'scripts/policy/legacy-hook-contract.test.ts',
        reason: '결정형 hook 계약 잔재 스윕(ADR-014) — 소스·현재 상태 문서를 문자열로 읽는다'
      },
      {
        file: 'scripts/policy/session-protocol-docs.test.ts',
        reason: 'ADR-015 ↔ Node 쪽 규칙(app/src/AGENTS.md)·현재 상태 문서의 경로·링크 대조'
      },
      {
        file: 'scripts/policy/session-event-exits.test.ts',
        reason: '에이전트 호스트 소스의 세션 이벤트 출구 전수 스윕(0346 IT-01)'
      },
      {
        file: 'scripts/policy/session-publisher-adr.test.ts',
        reason: 'ADR-016 ↔ 현재 상태 문서의 경로·버스 서술 대조(0346 AT-02)'
      },
      {
        file: 'scripts/policy/acp-agent-port-adr.test.ts',
        reason: 'ADR-017 ↔ 목록·라우팅·용어집·정규화 계층 문서의 에이전트 포트 대조(0347 AT-03)'
      },
      {
        file: 'scripts/policy/opencode-acp-port-docs.test.ts',
        reason: '정규화 계층 문서 ↔ OpenCode 에이전트 포트 대응 경로 대조(0348 AT-02)'
      },
      {
        file: 'scripts/policy/acp-session-processor-adr.test.ts',
        reason: 'ADR-018 ↔ 목록·라우팅·정규화 계층 문서의 세션 처리기 대조(0350 AT-02)'
      },
      {
        file: 'scripts/policy/acp-content-adr.test.ts',
        reason: 'ADR-019 ↔ 목록·라우팅·정규화 계층 문서의 내용 갱신·확장·하위 세션 대조(0351 AT-03)'
      },
      {
        file: 'scripts/policy/acp-config-adr.test.ts',
        reason:
          'ADR-020 ↔ 목록·라우팅·정규화 계층 문서의 설정 옵션·같은 공급자 모델 변경 대조(0352 AT-02)'
      },
      {
        file: 'scripts/policy/acp-prompt-adr.test.ts',
        reason: 'ADR-021 ↔ 목록·라우팅·정규화 계층 문서의 포트 prompt 제출 대조(0353 AT-03)'
      },
      {
        file: 'scripts/policy/acp-insertion-adr.test.ts',
        reason:
          'ADR-022 ↔ 목록·라우팅·정규화 계층·런타임·IPC 계약 문서의 삽입 확정 대조(0354 AT-03)'
      },
      {
        file: 'scripts/policy/acp-user-requests-adr.test.ts',
        reason: 'ADR-023 ↔ 목록·라우팅·정규화 계층 문서의 사용자 응답 요청 대조(0355 AT-02)'
      },
      {
        file: 'scripts/policy/acp-background-adr.test.ts',
        reason: 'ADR-024 ↔ 목록·라우팅·정규화 계층 문서의 백그라운드 갱신 대조(0356 AT-02)'
      },
      {
        file: 'scripts/policy/acp-control-adr.test.ts',
        reason: 'ADR-025 ↔ 목록·라우팅·정규화 계층 문서의 백그라운드 제어 대조(0357 AT-02)'
      },
      {
        file: 'scripts/policy/acp-sdk-proxy.test.ts',
        reason:
          'ACP SDK 지정자가 프록시 층 두 파일에만 있는지 저장소 전체를 스윕(0358 AT-01 · ADR-026)'
      },
      {
        file: 'scripts/policy/acp-sdk-adr.test.ts',
        reason: 'ADR-026 ↔ ADR-015·목록·라우팅·정규화 계층 문서의 ACP SDK 채택 대조(0358 AT-02)'
      },
      {
        file: 'scripts/policy/session-events-storage-adr.test.ts',
        reason: 'ADR-027 ↔ ADR-015·목록·라우팅·런타임 문서의 저장 세션 이벤트 계약 대조(0359 AT-02)'
      },
      {
        file: 'scripts/policy/session-events-screen-adr.test.ts',
        reason:
          'ADR-028 ↔ ADR-015·ADR-027·목록·라우팅·IPC·화면 상태 문서의 창 세션 이벤트 계약 대조(0360 AT-02)'
      },
      {
        file: 'scripts/policy/shell-lifecycle-adr.test.ts',
        reason:
          'ADR-029 ↔ 실행 모델 수명 이벤트 행·ADR-015·ADR 목록·라우팅 문서의 셸 수명 이벤트 이름 대조(0361 AT-01)'
      },
      {
        file: 'scripts/policy/background-facts-retired.test.ts',
        reason:
          '0363 AT-02 — app/src 프로덕션 소스·현재 상태 문서의 옛 백그라운드 이름 스윕과 백그라운드 문서·IPC 계약 대조'
      },
      {
        file: 'scripts/policy/background-facts-types.test.ts',
        reason:
          '0363 IT-04 — 에이전트 확장 갱신·노드 묶음·공용 세션 이벤트 타입을 함께 컴파일해 끝 상태 타입 대조'
      },
      {
        file: 'scripts/policy/processor-events-retired.test.ts',
        reason:
          '0364 AT-02 — 어댑터 밖 에이전트·노드 공용 소스의 옛 출력 이름 스윕과 로그 문서의 델타 이름 대조'
      },
      {
        file: 'scripts/policy/acp-only-output.test.ts',
        reason:
          '0365 AT-02 — 코드·실기 도구·현재 상태 문서의 옛 이벤트 이름·종류 스윕과 IPC 계약 3절 행 대조'
      },
      {
        file: 'scripts/policy/acp-sdk-connect.test.ts',
        reason:
          '0366 AT-02 — 코드·실기 도구의 옛 포트 이름 스윕, SDK 앱을 만드는 두 자리와 결정 기록·현재 상태 문서 대조'
      },
      {
        file: 'scripts/policy/send-progress-adr.test.ts',
        reason: '0367 AT-04 — 보내기 진행 표시의 결정 기록과 현재 상태 문서 대조'
      }
    ],
    // 실제 CLI·SDK 통합 — 에이전트와 데이터가 한 프로세스 안에서 실제로 맞물려야 성립한다.
    e2e: [
      {
        file: 'scripts/e2e/artifact-sdk-live.test.ts',
        reason: '실제 SDK·CLI 평가(opt-in) — 에이전트 발행기·어댑터와 데이터 기록기를 함께 조립'
      },
      {
        file: 'scripts/e2e/claude-acp-port.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — 에이전트 포트의 삽입·상태 갱신과 prompt·cancel 실측(0347 AT-01)'
      },
      {
        file: 'scripts/e2e/claude-acp-content.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — ACP v2 내용 갱신·하위 세션 소개·확장 전달 실측(0351 AT-01)'
      },
      {
        file: 'scripts/e2e/claude-acp-config.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — ACP v2 설정 옵션(model·effort·permission_mode) 전환과 채널 유지 실측(0352 AT-01)'
      },
      {
        file: 'scripts/e2e/claude-acp-background.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — ACP v2 백그라운드 셸 터미널·명령 패치·목록·종료 실측(0356 AT-01)'
      },
      {
        file: 'scripts/e2e/claude-acp-cancel.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — ACP v2 백그라운드 셸 terminal/cancel 중지·종료·재중지 거부 실측(0357 AT-01)'
      },
      {
        file: 'scripts/e2e/opencode-acp-port.cli.integration.test.ts',
        reason:
          '실제 OpenCode CLI 통합 — 에이전트 포트의 삽입·상태 갱신과 prompt·cancel 실측(0348 AT-01)'
      },
      {
        file: 'scripts/e2e/opencode-acp-content.cli.integration.test.ts',
        reason: '실제 OpenCode CLI 통합 — ACP v2 내용 갱신·완료·유휴 상태 실측(0351 AT-02)'
      },
      {
        file: 'scripts/e2e/opencode-v2-server.cli.integration.test.ts',
        reason:
          '실제 OpenCode 2.x CLI 통합 — 서버 시작·종료·정책·이벤트 연결·폴더·MCP 대기 실측(0370 AT-01)'
      },
      {
        file: 'scripts/e2e/opencode-v2-port.cli.integration.test.ts',
        reason:
          '실제 OpenCode 2.x CLI 통합 — 질문·답변 내용·멈추기·지시문·설정 옵션 실측(0371 AT-01)'
      },
      {
        file: 'scripts/e2e/opencode-v2-permission.cli.integration.test.ts',
        reason: '실제 OpenCode 2.x CLI 통합 — 금지·승인·정책 되돌리기 실측(0371 AT-02)'
      },
      {
        file: 'scripts/e2e/opencode-v2-lifecycle.cli.integration.test.ts',
        reason: '실제 OpenCode 2.x CLI 통합 — 멈추기·비정상 종료·연결 끊김 실측(0371 AT-03)'
      },
      {
        file: 'scripts/e2e/opencode-v2-subtask.cli.integration.test.ts',
        reason:
          '실제 OpenCode 2.x CLI 통합 — 하위 작업 멈추기·끝내기·백그라운드 결과 실측(0371 AT-03)'
      },
      {
        file: 'scripts/e2e/opencode-v2-instructions.cli.integration.test.ts',
        reason:
          '실제 OpenCode 2.x CLI 통합 — 답변마다 앱의 지시문이 있음·비정상 종료한 대화 잇기 실측(0378 AT-01)'
      },
      {
        file: 'scripts/e2e/opencode-v2-waiting.cli.integration.test.ts',
        reason:
          '실제 OpenCode 2.x CLI 통합 — 답이 없거나 늦은 요청 뒤의 질문·멈추기·닫기 실측(0378 AT-02)'
      },
      {
        file: 'scripts/e2e/opencode-v2-channel.testfixture.ts',
        reason: '위 여섯 시험이 함께 쓰는 실제 CLI 채널과 가짜 게이트웨이(0371)'
      },
      {
        file: 'scripts/e2e/opencode-v2-mcp.cli.integration.test.ts',
        reason: '실제 OpenCode 2.x CLI 통합 — MCP 연결·해제·언급·금지 실측(0372 AT-01)'
      },
      {
        file: 'scripts/e2e/opencode-v2-mcp-late.cli.integration.test.ts',
        reason: '실제 OpenCode 2.x CLI 통합 — 답하지 않는 MCP와 늦은 실패 실측(0372 AT-01)'
      },
      {
        file: 'scripts/e2e/opencode-v2-stuck.cli.integration.test.ts',
        reason: '실제 OpenCode 2.x CLI 통합 — 답하지 않는 MCP·요청과 지운 폴더 실측(0372 AT-03)'
      },
      {
        file: 'scripts/e2e/opencode-v2-catalog.cli.integration.test.ts',
        reason:
          '실제 OpenCode 2.x CLI 통합 — 입력란의 목록·엔진 설정·모델 한도·이미지·제목 실측(0372 AT-02)'
      },
      {
        file: 'scripts/e2e/opencode-v2-config.cli.integration.test.ts',
        reason:
          '실제 OpenCode 2.x CLI 통합 — 앱이 읽은 설정 파일과 서버가 읽은 설정의 대조(0372 IT-02)'
      },
      {
        file: 'scripts/e2e/opencode-v2-catalog.testfixture.ts',
        reason: '위 다섯 시험이 함께 쓰는 실제 어댑터와 가짜 MCP(0372)'
      },
      {
        file: 'scripts/e2e/claude-context-window.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — 모르는 모델 ID 의 창 200K 기본값 주입과 사용자 값 우선(0342 AT-03)'
      },
      {
        file: 'scripts/e2e/claude-live-channel.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — 턴 사이 권한 모드·effort 전환이 같은 채널에서 끝남(0342 ST-01)'
      },
      {
        file: 'scripts/e2e/claude-model-defaults.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — 기본 effort 표·별칭 대 CLI 요청 effort 대조(0342 AT-02)'
      },
      {
        file: 'scripts/e2e/claude-sdk-version.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — SDK·잠금 파일·플랫폼 바이너리 판과 CLI --version 대조(0342 AT-01)'
      },
      {
        file: 'scripts/e2e/claude-opus-sonnet-5-6.cli.integration.test.ts',
        reason:
          '실제 번들 Claude CLI 통합 — Opus 5.6·Sonnet 5.6 기본 effort·1M 창·별칭 해석 대조(0368 AT-01)'
      },
      {
        file: 'scripts/e2e/managed-mcp.cli.integration.test.ts',
        reason: '실제 OpenCode CLI 가 데이터 쪽 관리 MCP 문서를 읽는 통합'
      },
      {
        file: 'scripts/e2e/session-events-storage.test.ts',
        reason:
          '0359 AT-01 — 에이전트 어댑터·처리기·송신기와 데이터 수신기·기록기를 함께 조립해 저장 골든 대조'
      },
      {
        file: 'scripts/e2e/session-events-source.test.ts',
        reason:
          '0359 IT-01 — 에이전트 처리기 client 수신 ACP 열과 저장 프레임·데이터 기록을 함께 조립해 단일 원천 대조'
      },
      {
        file: 'scripts/e2e/session-events-screen.test.ts',
        reason:
          '0360 AT-01 — 에이전트 어댑터·처리기·송신기·데이터 기록기와 화면 store 를 함께 조립해 화면 골든 대조'
      },
      {
        file: 'scripts/e2e/session-events-screen-source.test.ts',
        reason:
          '0360 IT-01 — 에이전트 처리기 client 수신 ACP 열과 창 프레임·저장 프레임을 함께 조립해 단일 원천 대조'
      },
      {
        file: 'scripts/e2e/session-events-harness.testfixture.ts',
        reason: '0359 AT-01·IT-01 공용 조립 하네스 — 에이전트 송신기와 데이터 기록기 연결'
      },
      {
        file: 'scripts/e2e/session-events-storage.testfixture.ts',
        reason: '0359 AT-01·IT-01 공용 입력 표본 — 에이전트 어댑터·송신기와 데이터 기록기 대조 입력'
      },
      {
        file: 'scripts/e2e/background-facts.test.ts',
        reason:
          '0363 AT-01 — 에이전트 어댑터·처리기·제어기와 데이터 수신기·기록 질의, 창 패널 store 를 함께 조립해 백그라운드 골든 대조'
      },
      {
        file: 'scripts/e2e/background-facts.testfixture.ts',
        reason: '0363 AT-01 입력 표본·가짜 기록 DB — 데이터 기록 질의 대조 입력'
      },
      {
        file: 'scripts/e2e/processor-turns.test.ts',
        reason:
          '0364 AT-01 — 에이전트 어댑터·처리기·조정자·송신기와 데이터 수신기·기록기, 창 store 를 함께 조립해 대화 골든 대조'
      },
      {
        file: 'scripts/e2e/processor-turns.testfixture.ts',
        reason: '0364 AT-01 입력 표본 — 하네스 메시지와 데이터 기록기 대조 입력'
      },
      {
        file: 'scripts/e2e/send-progress.test.ts',
        reason:
          '0367 IT-01 — 에이전트 보내기·중단 핸들러·점유·조정자·발행기와 화면 store 를 함께 조립해 진행 표시가 켜지고 꺼지는 자리 대조'
      },
      {
        file: 'scripts/e2e/send-progress.testfixture.ts',
        reason: '0367 IT-01 조립 하네스 — 에이전트 보내기 경로와 화면 store 연결'
      }
    ]
  }
}

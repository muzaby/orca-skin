// 0366 AT-02 · R-02 — 어댑터와 세션 처리기 사이의 ACP 는 SDK 연결 하나이고, 손으로 만든 포트는 남지 않는다(보호 시험 · 설계
// 턴 작성, 구현자 수정 불가).
//
// - `app/src` · `app/scripts` 의 모든 소스(시험 · 실기 도구 포함)에 손으로 만든 포트 · 그림자 기록기 이름이 식별자로 없다.
//   골든 하네스(`app/scripts/e2e`)의 입력 이름 `acpClient` 는 포트가 아니라 시험 기록 자리라 뺀다.
// - 채널(`LiveTurn`)은 SDK `agent()` 앱(`agent`)을 늘 갖고, 연결 밖의 입력 · 중단 함수(`acp` · `interrupt`)가 없다.
// - 생산 소스에서 SDK 앱을 만드는 자리는 둘이다 — agent 앱은 어댑터 공통, client 앱은 세션 처리기. 값 프록시를 이름 없이
//   통째로 읽는 import 는 그 자리를 숨기므로 막는다.
// - ADR-030 이 결정 · 포기 · invariant 와 경로를 갖고, 이 결정이 바꾼 앞 결정과 현재 상태 문서가 그것을 가리킨다. 현재 상태
//   문서는 옛 포트를 말하지 않는다. 문장은 구현자가 쓴다.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const PORT_NAMES = ['AcpAgentPort', 'AcpClientPort', 'createAcpShadow']
const LIVE_TURN = 'app/src/node/adapters/common/types.ts'
const ADR = 'docs/decisions/030-acp-sdk-connect.md'
const ADR_LINK = '030-acp-sdk-connect.md'

function files(dir: string, keep: (rel: string) => boolean): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`
    if (entry.isDirectory()) return files(rel, keep)
    return keep(rel) ? [rel] : []
  })
}

const isSource = (rel: string): boolean => /\.(?:tsx?|mts|cts|mjs|cjs|js)$/.test(rel)
const isDoc = (rel: string): boolean => rel.endsWith('.md')
const sources = [...files('app/src', isSource), ...files('app/scripts', isSource)]
const production = sources.filter(
  (path) => path.startsWith('app/src/') && !/\.(?:test|testfixture)\.[a-z]+$/.test(path)
)

const parse = (path: string): ts.SourceFile =>
  ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true)

/** 소스에서 `names` 가 식별자로 나온 자리. */
function identifiers(path: string, names: readonly string[]): string[] {
  const text = read(path)
  if (!names.some((name) => text.includes(name))) return []
  const source = parse(path)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && names.includes(node.text))
      found.push(
        `${path}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${node.text}`
      )
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

/** 생산 소스가 SDK 값 프록시(`acp-sdk`)에서 읽는 이름 — 이름을 고르지 않는 읽기는 `*` 다. */
function sdkValues(path: string): string[] {
  if (!read(path).includes('/acp-sdk')) return []
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    const from =
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier
        ? node.moduleSpecifier
        : ts.isCallExpression(node) &&
            (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
              node.expression.getText() === 'require')
          ? node.arguments[0]
          : undefined
    if (from && ts.isStringLiteralLike(from) && /\/acp-sdk$/.test(from.text)) {
      const named = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : undefined
      if (named && ts.isNamedImports(named))
        found.push(...named.elements.map((item) => (item.propertyName ?? item.name).text))
      else found.push('*')
    }
    ts.forEachChild(node, visit)
  }
  visit(parse(path))
  return found
}

/** 문서 줄에서 `pattern` 이 나온 자리. */
const lines = (paths: string[], pattern: RegExp): string[] =>
  paths.flatMap((path) =>
    read(path)
      .split('\n')
      .flatMap((line, index) =>
        [...line.matchAll(pattern)].map((match) => `${path}:${index + 1} ${match[0]}`)
      )
  )

describe('0366 AT-02 ACP 는 SDK 연결 하나 — 코드', () => {
  it('손으로 만든 포트와 그림자 기록기가 소스 어디에도 없다', () => {
    for (const path of [
      LIVE_TURN,
      'app/src/agent/adapters/common/acp-port.ts',
      'app/src/agent/adapters/common/turn.ts',
      'app/src/agent/adapters/claude/mock.ts',
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/features/sessions/session-runtime.acp-port.test.ts',
      'app/scripts/smoke-opencode-retention.mjs'
    ])
      expect(sources).toContain(path)
    expect(sources.flatMap((path) => identifiers(path, PORT_NAMES))).toEqual([])
    const outside = sources.filter((path) => !path.startsWith('app/scripts/e2e/'))
    expect(outside.flatMap((path) => identifiers(path, ['acpClient']))).toEqual([])
    expect(existsSync(join(ROOT, 'app/src/agent/features/sessions/acp-shadow.ts'))).toBe(false)
  })

  it('채널은 SDK agent 앱을 늘 갖고, 연결 밖의 입력 · 중단 함수가 없다', () => {
    const live = parse(LIVE_TURN).statements.find(
      (node): node is ts.InterfaceDeclaration =>
        ts.isInterfaceDeclaration(node) && node.name.text === 'LiveTurn'
    )
    expect(live).toBeDefined()
    const members = new Map(
      live!.members.map((member) => [member.name?.getText(), member] as const)
    )
    const agent = members.get('agent')
    expect(agent && ts.isPropertySignature(agent) ? agent.type?.getText() : undefined).toBe(
      'AgentApp'
    )
    expect(agent!.questionToken).toBeUndefined()
    expect([...members.keys()]).toEqual(expect.arrayContaining(['run', 'close']))
    for (const name of ['acp', 'interrupt']) expect(members.has(name)).toBe(false)
  })

  it('SDK 앱을 만드는 자리는 어댑터 공통의 agent 하나와 세션 처리기의 client 하나다', () => {
    const makers = (names: string[]): string[] =>
      production.filter((path) => sdkValues(path).some((name) => names.includes(name)))
    const agents = makers(['agent', 'AgentApp'])
    const clients = makers(['client', 'ClientApp'])
    expect(agents.map(dirname)).toEqual(['app/src/agent/adapters/common'])
    expect(clients.map(dirname)).toEqual(['app/src/agent/features/sessions'])
    expect(makers(['*'])).toEqual([])
  })
})

describe('0366 AT-02 ACP 는 SDK 연결 하나 — 문서', () => {
  it('ADR-030 이 결정 · 포기 · invariant 와 경로 · 이름, 앞 결정과 이 plan 을 잇는다', () => {
    expect(existsSync(join(ROOT, ADR))).toBe(true)
    const adr = read(ADR)
    expect(adr).toMatch(/^# ADR-030 — /m)
    for (const heading of [/^## 결정$/m, /^## 포기한 것$/m, /^## invariant$/m])
      expect(adr).toMatch(heading)
    for (const name of [
      LIVE_TURN,
      'app/scripts/policy/acp-sdk-connect.test.ts',
      '`agent()`',
      '`client()`',
      '`initialize`',
      '`session/close`',
      '`session/cancel`',
      '`com.orcinus-orca/error`'
    ])
      expect(adr).toContain(name)
    for (const link of [
      '](015-acp-v2-session-protocol.md)',
      '](017-acp-agent-port.md)',
      '](023-acp-user-requests.md)',
      '](026-acp-sdk-adoption.md)',
      '](../handoff/0366-acp-sdk-connect/plan.md)',
      '](../handoff/0359-session-events-storage/design.md)'
    ])
      expect(adr).toContain(link)
  })

  it('이 결정이 바꾼 앞 결정과 목록 · 라우팅 · 현재 상태 문서가 ADR-030 을 가리킨다', () => {
    const decisions = readdirSync(join(ROOT, 'docs/decisions'))
    for (const number of ['015', '017', '018', '019', '023', '026', '027', '028']) {
      const name = decisions.find((file) => file.startsWith(`${number}-`))!
      expect([number, read(`docs/decisions/${name}`).includes(`](${ADR_LINK})`)]).toEqual([
        number,
        true
      ])
    }
    const index = read('docs/decisions/README.md')
    expect(index).toMatch(/^\| \[030\]\(030-acp-sdk-connect\.md\) \| .+ \|$/m)
    expect(read('docs/INDEX.md')).toContain(`](decisions/${ADR_LINK})`)
    expect(read('docs/arch/backend/provider-runtime.md')).toContain(ADR_LINK)
    const term = read('docs/GLOSSARY.md')
      .split('\n')
      .find((line) => line.startsWith('| **에이전트 포트'))
    expect(term).toContain(ADR_LINK)
  })

  it('현재 상태 문서는 옛 포트를 말하지 않고, SDK 앱의 두 자리를 말한다', () => {
    const current = [
      ...files('docs/arch', isDoc),
      ...files('docs/guides', isDoc),
      ...files('docs/generated', isDoc),
      ...readdirSync(join(ROOT, 'docs'))
        .filter(isDoc)
        .map((name) => `docs/${name}`),
      ...files('app/src', (rel) => rel.endsWith('/AGENTS.md')),
      'app/AGENTS.md',
      'AGENTS.md',
      'docs/decisions/README.md'
    ]
    for (const path of ['docs/arch/backend/provider-runtime.md', 'docs/arch/backend/adapters.md'])
      expect(current).toContain(path)
    const old =
      /\b(?:AcpAgentPort|AcpClientPort|acpClient|createAcpShadow|acp-shadow|LiveTurn\.acp)\b|연결 API 는 H5/g
    expect(lines(current, old)).toEqual([])
    // 코드에서 센 두 자리를 문서도 말한다.
    const runtime = read('docs/arch/backend/provider-runtime.md')
    for (const name of [
      ['agent', 'AgentApp'],
      ['client', 'ClientApp']
    ]) {
      const maker = production.find((path) => sdkValues(path).some((value) => name.includes(value)))
      expect(runtime).toContain(maker)
      expect(read(ADR)).toContain(maker)
    }
  })
})

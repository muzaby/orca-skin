// 0362 IT-01 · AR-01 — ACP SDK 완전 교체(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 생산 소스(시험·표본 제외)를 TypeScript AST 로 읽는다(주석·문자열은 세지 않는다):
// - 옛 이름이 식별자로 남지 않는다 — 어댑터 출력 묶음(`eventBatches` · `ProviderMessageBatch`) · 옛 이벤트(`NormalizedEvent` ·
//   `BackgroundEvent` · `ProviderMessageEvent`) · 짝 장치(`acpSourceOf` · `takeAcp` · `createAcpReceived` · `AcpReceived` ·
//   `AcpTaken`) · 퇴역 대응표(`RetiredEventSuccessors`) · 포트 직접 호출 인터페이스(`AcpAgentPort` · `AcpClientPort`)
//   (D-003 · D-004 · D-006 · D-009).
// - 어댑터는 ACP 값 프록시(`acp-sdk`)에서 가져온 SDK `agent()` 로 앱을 만들고, 처리기는 같은 프록시의 `client()` 로 앱을 만들어
//   `connect`(또는 `connectWith`)로 잇는다(D-004). 동작은 0359 · 0360 골든과 단일 원천 시험이 본다.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SRC = join(APP, 'src')
const RETIRED = new Set([
  'NormalizedEvent',
  'BackgroundEvent',
  'ProviderMessageEvent',
  'ProviderMessageBatch',
  'eventBatches',
  'acpSourceOf',
  'takeAcp',
  'createAcpReceived',
  'AcpReceived',
  'AcpTaken',
  'RetiredEventSuccessors',
  'AcpAgentPort',
  'AcpClientPort'
])

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sources(path)
    if (!/\.tsx?$/.test(entry.name) || /\.d\.ts$/.test(entry.name)) return []
    if (/\.(test|testfixture)\.tsx?$/.test(entry.name)) return []
    return [path]
  })
}

const parse = (path: string): ts.SourceFile =>
  ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true)

function retiredIn(path: string): string[] {
  const source = parse(path)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && RETIRED.has(node.text)) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
      found.push(`${relative(APP, path).replaceAll('\\', '/')}:${line} ${node.text}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

// 값 프록시에서 `name` 을 가져와(별칭 포함) 부르는 파일인가.
function callsFromProxy(path: string, name: string): boolean {
  const source = parse(path)
  const locals = new Set<string>()
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue
    if (!/(^|\/)acp-sdk$/.test(statement.moduleSpecifier.text)) continue
    if (statement.importClause?.isTypeOnly) continue
    const bindings = statement.importClause?.namedBindings
    if (!bindings || !ts.isNamedImports(bindings)) continue
    for (const element of bindings.elements)
      if (!element.isTypeOnly && (element.propertyName ?? element.name).text === name)
        locals.add(element.name.text)
  }
  if (locals.size === 0) return false
  let called = false
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      locals.has(node.expression.text)
    )
      called = true
    ts.forEachChild(node, visit)
  }
  visit(source)
  return called
}

function callsMember(path: string, names: readonly string[]): boolean {
  const source = parse(path)
  let called = false
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      names.includes(node.expression.name.text)
    )
      called = true
    ts.forEachChild(node, visit)
  }
  visit(source)
  return called
}

describe('0362 IT-01 ACP SDK 완전 교체', () => {
  it('생산 소스에 옛 이름이 식별자로 남지 않는다', () => {
    expect(sources(SRC).flatMap(retiredIn)).toEqual([])
  })

  it('어댑터는 SDK agent() 앱을, 처리기는 SDK client() 앱을 값 프록시에서 만들어 connect 로 잇는다', () => {
    const adapters = sources(join(SRC, 'agent', 'adapters'))
    const processor = sources(join(SRC, 'agent', 'features', 'sessions'))
    expect(adapters.some((path) => callsFromProxy(path, 'agent'))).toBe(true)
    expect(processor.some((path) => callsFromProxy(path, 'client'))).toBe(true)
    expect(processor.some((path) => callsMember(path, ['connect', 'connectWith']))).toBe(true)
  })
})

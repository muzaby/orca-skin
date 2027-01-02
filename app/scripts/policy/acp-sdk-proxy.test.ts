// 0358 AT-01 · R-01 — ACP SDK 는 프록시 한 곳으로만 들어온다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `@agentclientprotocol/sdk` 의 모듈 지정자는 프록시 층 두 파일 — 타입 `app/src/shared/acp/sdk.ts`(모든 실행 주체) · 값
// `app/src/agent/adapters/common/acp-sdk.ts`(에이전트 호스트, 배치 규칙 (m)) — 에만 있고, 둘 다 SDK 의 ACP v2 experimental
// 진입점 하나만 읽는다(ADR-026). 타입 프록시는 타입만 낸다. 소비 코드는 프록시를 거치므로 v2 가 stable 진입점으로 옮겨 가도
// 고치지 않는다.
// 판정은 fail-closed 다 — 자리(import · export from · import() · require · vi.mock · 타입의 import())와 상관없이 그 이름으로
// 시작하는 문자열이면 센다. 번들 설정(`electron.vite.config.ts` 의 externalizeDeps)은 진입점이 아닌 패키지 이름만 허용한다.
// stable 전환 때는 아래 `ENTRY` 한 줄과 두 프록시의 한 줄씩을 함께 바꾼다(ADR-026 §stable 전환).

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const PACKAGE = '@agentclientprotocol/sdk'
const ENTRY = '@agentclientprotocol/sdk/experimental/v2'
const TYPES = 'src/shared/acp/sdk.ts'
const VALUES = 'src/agent/adapters/common/acp-sdk.ts'
const SELF = 'scripts/policy/acp-sdk-proxy.test.ts'
// 진입점이 아닌 패키지 이름만 쓰는 설정 자리 — ESM 전용 SDK 를 main 번들에 넣는 설정이다.
const CONFIG: Record<string, string[]> = { 'electron.vite.config.ts': [PACKAGE] }
const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/
const SKIP = new Set(['node_modules', 'out', 'dist', 'coverage', '.vite'])

const rel = (path: string): string => relative(APP, path).split(sep).join('/')

function sources(dir: string): string[] {
  const found: string[] = []
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) found.push(...sources(path))
    else if (SOURCE.test(name)) found.push(path)
  }
  return found
}

/** 그 이름으로 시작하는 모든 문자열 리터럴(템플릿 포함) — 자리를 가리지 않는다. */
function sdkSpecifiers(text: string, fileName = 'x.ts'): string[] {
  const file = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      node.text.startsWith(PACKAGE)
    )
      found.push(node.text)
    if (ts.isTemplateExpression(node) && node.head.text.startsWith(PACKAGE))
      found.push(node.head.text)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

describe('0358 AT-01 ACP SDK 프록시', () => {
  it('검출기는 자리와 상관없이 SDK 지정자를 찾고 주석은 세지 않는다', () => {
    const cases = [
      `import { methods } from '${ENTRY}'`,
      `import type { SessionUpdate } from '${PACKAGE}'`,
      `export * from '${PACKAGE}/unstable'`,
      `const m = await import('${ENTRY}/unstable')`,
      `const r = require('${PACKAGE}')`,
      `vi.mock('${ENTRY}', () => ({}))`,
      `type T = import('${ENTRY}').SessionUpdate`,
      'const s = `' + PACKAGE + '`',
      'const t = `' + ENTRY + '/${"x"}`'
    ]
    for (const text of cases) expect(sdkSpecifiers(text), text).toHaveLength(1)
    expect(sdkSpecifiers(`// ${ENTRY} 를 프록시로 읽는다\nconst x = 1`)).toEqual([])
  })

  it('SDK 지정자는 프록시 두 파일(진입점 하나)과 번들 설정에만 있다', () => {
    const files = [...sources(join(APP, 'src')), ...sources(join(APP, 'scripts'))]
    for (const name of readdirSync(APP))
      if (SOURCE.test(name) && statSync(join(APP, name)).isFile()) files.push(join(APP, name))
    const seen: Record<string, string[]> = {}
    for (const path of files) {
      const key = rel(path)
      if (key === SELF) continue
      const found = sdkSpecifiers(readFileSync(path, 'utf8'), path)
      if (found.length > 0) seen[key] = found
    }
    expect(seen).toEqual({ [TYPES]: [ENTRY], [VALUES]: [ENTRY], ...CONFIG })
  })

  it('타입 프록시는 타입만 낸다 — 값은 에이전트 호스트의 값 프록시로만 들어온다', () => {
    const out = ts.transpileModule(readFileSync(join(APP, TYPES), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
    }).outputText
    expect(out.replace(/\/\/.*$/gm, '').trim()).toBe('export {};')
  })

  it('SDK 버전은 정확히 고정한다(v2 는 어느 릴리스에서든 바뀔 수 있다)', () => {
    const pkg = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
    }
    expect(pkg.dependencies?.[PACKAGE]).toMatch(/^\d+\.\d+\.\d+$/)
  })
})

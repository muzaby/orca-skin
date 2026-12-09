// 0343 AT-01 (R-01 ↔ AT-01 · AC1·AC5) — 결정형 hook 계약의 잔재가 없다.
//
// hook 은 관찰만 한다(ADR-014). 핸들러가 허가·거부·입력 변경을 돌려주던 정규화 hook 계약과 그 Claude
// 변환기는 늘 비어 있었고 다른 하네스는 읽지 않았다 — 지운 뒤 코드·시험·스크립트·현재 상태 문서에
// 이름이 남으면 다음 사람이 그 계약이 살아 있다고 읽는다. 이 시험은 소스를 문자열로만 읽는다.
//
// 짝 단언(양성): 지운 자리의 근거(ADR-014)가 있고 현재 상태 문서가 그것을 링크한다. SDK hook 조립이
// 그대로인지는 IT-01(`adapter.sdk-hooks.test.ts`)이 동작으로 잠근다.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

const APP = join(__dirname, '..', '..')
const REPO = join(APP, '..')
const SELF = join(__dirname, 'legacy-hook-contract.test.ts')

// 지운 계약의 이름들. 접두사 하나(`NormalizedHook`)가 타입 다섯 개를 덮는다.
const REMOVED: { name: string; pattern: RegExp }[] = [
  { name: 'NormalizedHook*', pattern: /\bNormalizedHook\w*/ },
  { name: 'resolveHookDecisions', pattern: /\bresolveHookDecisions\b/ },
  { name: 'adaptHooks', pattern: /\badaptHooks\b/ },
  { name: 'NORMALIZED_TO_CLAUDE_EVENT', pattern: /\bNORMALIZED_TO_CLAUDE_EVENT\b/ },
  { name: 'toClaudeHookOutput', pattern: /\btoClaudeHookOutput\b/ },
  { name: 'makeClaudeHookCallback', pattern: /\bmakeClaudeHookCallback\b/ },
  { name: 'hooks: { normalized', pattern: /\bhooks\s*:\s*\{\s*normalized\b/ },
  { name: 'adapters/common/hooks', pattern: /adapters\/common\/hooks\b/ }
]

const CODE_EXT = /\.(?:ts|tsx|mts|cts|js|mjs|cjs|md)$/
const SKIP_DIRS = new Set(['node_modules', 'out', 'dist', 'release', '.vite'])

function walk(dir: string, accept: (file: string) => boolean): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) return SKIP_DIRS.has(entry) ? [] : walk(full, accept)
    return accept(full) ? [full] : []
  })
}

function offenders(files: string[]): string[] {
  return files.flatMap((file) => {
    if (file === SELF) return []
    const source = readFileSync(file, 'utf8')
    return REMOVED.filter(({ pattern }) => pattern.test(source)).map(
      ({ name }) => `${relative(REPO, file).split(sep).join('/')} — ${name}`
    )
  })
}

// 현재 상태 문서: 최상위 docs/*.md · arch · guides. 결정 기록(decisions)·handoff·archive·etc·spec 은
// 그때의 기록이라 지운 이름을 그대로 적는 것이 맞다.
function currentStateDocs(): string[] {
  const docs = join(REPO, 'docs')
  const top = readdirSync(docs)
    .filter((entry) => entry.endsWith('.md'))
    .map((entry) => join(docs, entry))
  return [
    ...top,
    ...walk(join(docs, 'arch'), (file) => file.endsWith('.md')),
    ...walk(join(docs, 'guides'), (file) => file.endsWith('.md'))
  ]
}

describe('결정형 hook 계약 잔재 0 (0343 AC1)', () => {
  it('app/src·app/scripts 의 코드·시험·스크립트·가이드에 지운 계약의 이름이 없다', () => {
    const files = [
      ...walk(join(APP, 'src'), (file) => CODE_EXT.test(file)),
      ...walk(join(APP, 'scripts'), (file) => CODE_EXT.test(file))
    ]
    expect(files.length).toBeGreaterThan(500)
    expect(offenders(files)).toEqual([])
  })

  it('정규화 hook 모듈 파일이 없다', () => {
    expect(existsSync(join(APP, 'src', 'agent', 'adapters', 'common', 'hooks.ts'))).toBe(false)
    expect(existsSync(join(APP, 'src', 'agent', 'adapters', 'common', 'hooks.test.ts'))).toBe(false)
  })

  it('가드가 지운 이름을 실제로 잡는다(측정력)', () => {
    const caught = (text: string): string[] =>
      REMOVED.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name)
    expect(caught("import type { NormalizedHookSet } from './hooks'")).toEqual(['NormalizedHook*'])
    expect(caught('extensions: { skills: [], hooks: { normalized: {} } }')).toEqual([
      'hooks: { normalized'
    ])
    expect(caught('...withPostCompactHook(mergeHooks(adaptHooks(x)))')).toEqual(['adaptHooks'])
    expect(caught("import { x } from '../common/hooks'")).toEqual([])
    expect(caught("from '../../agent/adapters/common/hooks'")).toEqual(['adapters/common/hooks'])
    expect(caught('features/engine/common/hooks/useEngines.ts · mergeHooks · makeTurnEndHook')).toEqual([])
  })
})

describe('현재 상태 문서와 결정 기록 (0343 AC5)', () => {
  it('현재 상태 문서(최상위 docs·arch·guides)에 지운 계약의 이름이 없다', () => {
    const docs = currentStateDocs()
    expect(docs.length).toBeGreaterThan(20)
    expect(offenders(docs)).toEqual([])
  })

  it('ADR-014 가 채택 상태로 있고 ADR 목록과 어댑터 문서가 그것을 링크한다', () => {
    const decisions = join(REPO, 'docs', 'decisions')
    const adr = readdirSync(decisions).filter((entry) => /^014-.+\.md$/.test(entry))
    expect(adr).toHaveLength(1)
    const body = readFileSync(join(decisions, adr[0]), 'utf8')
    expect(body).toMatch(/^# ADR-014 — /m)
    expect(body).toMatch(/^- 상태: 채택/m)
    expect(readFileSync(join(decisions, 'README.md'), 'utf8')).toContain(`[014](${adr[0]})`)
    const adapters = readFileSync(join(REPO, 'docs', 'arch', 'backend', 'adapters.md'), 'utf8')
    expect(adapters).toContain(`decisions/${adr[0]}`)
  })
})

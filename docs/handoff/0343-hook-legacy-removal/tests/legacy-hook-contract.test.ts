// 0343 AT-01 (R-01 ↔ AT-01 · AC1·AC5) — 결정형 hook 계약의 잔재가 없다.
//
// hook 은 관찰만 한다(ADR-014). 핸들러가 허가·거부·입력 변경을 돌려주던 정규화 hook 계약과 그 Claude
// 변환기는 늘 비어 있었고 다른 하네스는 읽지 않았다 — 지운 뒤 코드·시험·스크립트·현재 상태 문서에
// 이름이 남으면 다음 사람이 그 계약이 살아 있다고 읽는다. 이 시험은 소스를 문자열로만 읽는다.
//
// 짝 단언(양성): 지운 자리의 근거(ADR-014)가 있고 현재 상태 문서가 그것을 링크한다. SDK hook 조립이
// 그대로인지는 IT-01(`adapter.sdk-hooks.test.ts`)이 동작으로 잠근다.
//
// ΔV1: 이름 말고도 지운 모델을 서술하는 문장이 문서에 남는다 — 옛 모델 이름(`hook 정규화`)과 결정형
// 계약과 함께 사라진 어댑터 문서 하위 절(§3.2.1~) 참조. 양성 짝은 어댑터 문서의 hook 절이 §3.2 하나라는 것.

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

// 지운 모델을 서술하는 현재 문서 문장(ΔV1). 어댑터 문서의 hook 절은 §3.2 하나다 — 하위 번호 절(§3.2.1~)은
// 결정형 계약과 함께 사라져 그 번호를 가리키는 참조는 끊긴 참조다. `only`는 그 파일에만 거는 형태다.
const ADAPTERS_DOC = join(REPO, 'docs', 'arch', 'backend', 'adapters.md')
const STALE_DOC: { name: string; pattern: RegExp; only?: string }[] = [
  { name: 'hook 정규화', pattern: /hook\s*정규화/i },
  {
    name: 'adapters.md §3.2.N',
    pattern: /adapters\.md[^\n§]{0,40}§\s?3\.2\.\d|§\s?3\.2\.\d[^\n\]]{0,20}\]\([^)\n]*adapters\.md/
  },
  { name: '§3.2.N(어댑터 문서 자기 참조)', pattern: /§\s?3\.2\.\d/, only: ADAPTERS_DOC }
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

function staleDocs(files: string[]): string[] {
  return files.flatMap((file) => {
    const source = readFileSync(file, 'utf8')
    return STALE_DOC.filter(
      ({ pattern, only }) => (!only || only === file) && pattern.test(source)
    ).map(({ name }) => `${relative(REPO, file).split(sep).join('/')} — ${name}`)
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
    expect(
      caught('features/engine/common/hooks/useEngines.ts · mergeHooks · makeTurnEndHook')
    ).toEqual([])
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

  it('현재 상태 문서에 옛 hook 모델 서술과 지운 하위 절 참조가 없다(ΔV1)', () => {
    expect(staleDocs(currentStateDocs())).toEqual([])
  })

  it('어댑터 문서의 hook 절은 §3.2 하나다 — 하위 번호 절이 없다(ΔV1)', () => {
    const adapters = readFileSync(ADAPTERS_DOC, 'utf8')
    expect(adapters).toMatch(/^### 3\.2 Hook/m)
    expect(adapters).not.toMatch(/^#{3,6} 3\.2\.\d/m)
  })

  it('옛 모델 서술·지운 하위 절 참조 가드가 실제로 잡는다(측정력, ΔV1)', () => {
    const other = join(REPO, 'docs', 'arch', 'backend', 'standardization.md')
    const caught = (text: string, file = other): string[] =>
      STALE_DOC.filter(({ pattern, only }) => (!only || only === file) && pattern.test(text)).map(
        ({ name }) => name
      )
    expect(
      caught('# Backend Architecture — Adapters (어댑터·ExtensionBuilder·파일/리소스·Hook 정규화)')
    ).toEqual(['hook 정규화'])
    expect(
      caught('이 입장은 [adapters.md §3.2](./adapters.md) 의 hook 정규화 분석을 근거로 채택됐다')
    ).toEqual(['hook 정규화'])
    expect(caught('[adapters.md §3.2.5](./arch/backend/adapters.md)')).toEqual([
      'adapters.md §3.2.N'
    ])
    expect(caught('in-process 경로로 별도 유지(adapters.md §3.2.5).')).toEqual([
      'adapters.md §3.2.N'
    ])
    expect(caught('자세한 것은 [§3.2.5](./adapters.md#325) 를 본다')).toEqual([
      'adapters.md §3.2.N'
    ])
    expect(
      caught('런타임 hook 은 `options.hooks` in-process 경로다(§3.2.5).', ADAPTERS_DOC)
    ).toEqual(['§3.2.N(어댑터 문서 자기 참조)'])
    expect(caught('허가·거부·입력 변경을 돌려주는 **정규화 hook 계약은 두지 않는다**.')).toEqual([])
    expect(
      caught('| hook / lifecycle | (표준 부재) | 없음 | **정규화하지 않고 엔진별 분리** |')
    ).toEqual([])
    expect(caught('런타임 hook 은 `options.hooks` in-process 경로다(§3.2).', ADAPTERS_DOC)).toEqual(
      []
    )
    expect(caught('TRD §3.2.1 · persistence.md §3.2.1 · (adapters.md §3.2, ADR-014)')).toEqual([])
  })
})

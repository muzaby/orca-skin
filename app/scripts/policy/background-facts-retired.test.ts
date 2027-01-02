// 0363 AT-02 · R-02 — 옛 백그라운드 이름이 프로덕션 코드와 현재 상태 문서에서 사라지고, 문서가 새 길을 말한다(보호 시험 ·
// 설계 턴 작성, 구현자 수정 불가).
//
// - `app/src` 의 프로덕션 소스(시험 · 시험 표본 제외)에 `BackgroundEvent` · `ProviderMessageEvent` · `providerEvents` 가
//   없다(0362 D-009 · D-015). 단어 경계로 센다 — `BackgroundEventSource` · `chatBackgroundEvent` 같은 다른 이름은 세지 않는다.
// - 현재 상태 문서(`docs/arch/` · IPC 계약 · 용어집)에도 없다(0362 D-035).
// - 백그라운드 문서는 두 확장 갱신을 말하고, IPC 계약의 `oo:chat:backgroundEvent` 행은 `backgroundFact` 를 실은 세션
//   이벤트를 말한다. 문장은 구현자가 쓴다.

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')
const OLD = /\b(?:BackgroundEvent|ProviderMessageEvent|providerEvents)\b/g

function files(dir: string, keep: (name: string) => boolean): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`
    if (entry.isDirectory()) return files(rel, keep)
    return keep(entry.name) ? [rel] : []
  })
}

function hits(paths: string[]): string[] {
  return paths.flatMap((path) =>
    read(path)
      .split('\n')
      .flatMap((line, index) =>
        [...line.matchAll(OLD)].map((match) => `${path}:${index + 1} ${match[0]}`)
      )
  )
}

const production = (name: string): boolean =>
  /\.(?:ts|tsx|mts|cts)$/.test(name) && !/\.test\.tsx?$|\.testfixture\.tsx?$/.test(name)

describe('0363 AT-02 옛 백그라운드 이름과 현재 상태 문서', () => {
  it('app/src 프로덕션 소스에 옛 이름이 없다', () => {
    const sources = files('app/src', production)
    expect(sources.length).toBeGreaterThan(100)
    expect(sources).toContain('app/src/shared/background-task.ts')
    expect(hits(sources)).toEqual([])
  })

  it('현재 상태 문서에 옛 이름이 없다', () => {
    const docs = [
      ...files('docs/arch', (name) => name.endsWith('.md')),
      'docs/IPC_CONTRACT.md',
      'docs/GLOSSARY.md'
    ]
    expect(docs).toContain('docs/arch/backend/background-tasks.md')
    expect(hits(docs)).toEqual([])
  })

  it('백그라운드 문서는 두 확장 갱신을 말하고 IPC 계약 행은 backgroundFact 를 실은 세션 이벤트를 말한다', () => {
    const background = read('docs/arch/backend/background-tasks.md')
    expect(background).toContain('_com.orcinus-orca/background_fact')
    expect(background).toContain('_com.orcinus-orca/provider_message')
    const row = read('docs/IPC_CONTRACT.md')
      .split('\n')
      .find((line) => line.startsWith('| `oo:chat:backgroundEvent`'))
    expect(row).toBeDefined()
    expect(row).toContain('backgroundFact')
    expect(row).toMatch(/SessionEvent|세션 이벤트/)
  })
})

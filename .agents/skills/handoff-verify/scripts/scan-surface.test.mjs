// node --test .agents/skills/handoff-verify/scripts/scan-surface.test.mjs (저장소 루트에서)
// 후보 세 종류(미사용 export · 테스트 전용 · 형제 비대칭)를 한 사례씩 고정한다. Windows의 rg는 경로를 `app/src\…`로
// 내므로 같은 출력을 내는 rg shim으로도 돌린다 — 경로 구분자가 다르면 정의 파일 제외가 빗나가 후보가 조용히 0이 된다.
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const script = resolve('.agents/skills/handoff-verify/scripts/scan-surface.sh').replace(/\\/g, '/')
const repo = mkdtempSync(join(tmpdir(), 'scan-surface-'))
const put = (path, lines) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true })
  writeFileSync(join(repo, path), `${lines.join('\n')}\n`)
}
const git = (...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: repo, encoding: 'utf8' })

git('init', '-q')
git('commit', '-q', '--allow-empty', '-m', 'base')
put('app/src/net/a.ts', [
  'export function usedThing(): void {}',
  'export function unusedThing(): void {}',
  'export function testOnlyThing(): void {}',
  'export interface UnusedShape { x: number }',
  "const optionsA = { redirect: 'manual' }"
])
put('app/src/net/b.ts', ["import { usedThing } from './a'", 'usedThing()', "const optionsB = { redirect: 'follow' }"])
put('app/src/net/a.test.ts', ["import { testOnlyThing } from './a'", 'testOnlyThing()'])
git('add', '-A')
git('commit', '-q', '-m', 'change')

// 이 PC·CI의 실제 rg — shim이 감싼다. 없으면 site_census 시험과 같이 실패한다(handoff.yml이 설치한다).
const realRg = spawnSync('bash', ['-c', 'command -v rg'], { encoding: 'utf8' }).stdout.trim()

// Windows rg처럼 `경로:` 앞부분의 `/`를 `\`로 바꾼다. 표준 입력 필터(경로 없는 줄)는 그대로 둔다.
const shim = mkdtempSync(join(tmpdir(), 'scan-surface-rg-'))
writeFileSync(
  join(shim, 'rg'),
  [
    '#!/usr/bin/env bash',
    `"$REAL_RG" "$@" | sed -E -e '/:/{' -e ':a' -e 's#^([^:/]*)/#\\1\\\\#' -e 'ta' -e '}'`,
    'exit "${PIPESTATUS[0]}"'
  ].join('\n') + '\n'
)
chmodSync(join(shim, 'rg'), 0o755)

const scan = (extraPath) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^path$/i.test(key)))
  env.PATH = extraPath ? `${extraPath}${delimiter}${process.env.PATH}` : process.env.PATH
  env.REAL_RG = realRg
  return execFileSync('bash', [script, 'HEAD~1..HEAD'], { cwd: repo, encoding: 'utf8', env })
}
const between = (out, from, to) => out.slice(out.indexOf(from), out.indexOf(to))
const expectCandidates = (out) => {
  assert.match(between(out, '### 1a)', '### 1b)'), /app\/src\/net\/a\.ts :: unusedThing\b/)
  assert.match(between(out, '### 1b)', '## 2)'), /app\/src\/net\/a\.ts :: UnusedShape\b/)
  assert.match(between(out, '## 2)', '## 3)'), /app\/src\/net\/a\.ts :: testOnlyThing\b/)
  assert.doesNotMatch(out, /:: usedThing\b/)
  const asym = between(out, '## 3)', '---')
  assert.match(asym, /\[app\/src\/net\] redirect/)
  assert.match(asym, /'manual'\s+← a\.ts/)
  assert.match(asym, /'follow'\s+← b\.ts/)
}

test('reports unused, test-only and asymmetric candidates with this platform rg', () => {
  assert.ok(realRg, 'rg(ripgrep)가 PATH에 있어야 한다')
  expectCandidates(scan())
})

test('keeps the same candidates when rg prints Windows backslash paths', () => {
  assert.ok(realRg, 'rg(ripgrep)가 PATH에 있어야 한다')
  expectCandidates(scan(shim))
})

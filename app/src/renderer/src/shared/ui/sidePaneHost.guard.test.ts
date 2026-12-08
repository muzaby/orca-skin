// 0332 AC18 · EP-13 ④: every routing-page right pane goes through the shared host. The
// `data-side-pane-host` marker may only appear in the registered files (fail-closed).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = resolve(__dirname, '..', '..')
const MARKER = 'data-side-pane-host='
export const ALLOWED: Record<string, { count: number; reason: string }> = {
  'shared/ui/SidePaneHost.tsx': { count: 1, reason: '라우팅 페이지 공통 호스트' },
  'features/chat/components/ChatTile.tsx': {
    count: 1,
    reason: '세션 프레임(공통 열림 전환 훅 사용)'
  }
}

export function markerSites(files: Record<string, string>): Record<string, number> {
  const found: Record<string, number> = {}
  for (const [file, text] of Object.entries(files)) {
    const count = text.split(MARKER).length - 1
    if (count) found[file] = count
  }
  return found
}

export function violations(found: Record<string, number>): string[] {
  const keys = new Set([...Object.keys(found), ...Object.keys(ALLOWED)])
  return [...keys]
    .filter((file) => (found[file] ?? 0) !== (ALLOWED[file]?.count ?? 0))
    .map((file) => `${file}: ${found[file] ?? 0} (허용 ${ALLOWED[file]?.count ?? 0})`)
}

function sources(dir: string, out: Record<string, string> = {}): Record<string, string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) sources(path, out)
    else if (/\.tsx?$/.test(name) && !/\.(test|testfixture)\.tsx?$/.test(name))
      out[relative(ROOT, path).split('\\').join('/')] = readFileSync(path, 'utf8')
  }
  return out
}

it('allows the side-pane host marker only in the shared host and the session frame', () => {
  expect(violations(markerSites(sources(ROOT)))).toEqual([])
})

it('rejects a page that renders its own host', () => {
  const tree = {
    'shared/ui/SidePaneHost.tsx': `<section data-side-pane-host="" />`,
    'features/chat/components/ChatTile.tsx': `<div data-side-pane-host="" />`,
    'features/new/Page.tsx': `<section data-side-pane-host="" />`
  }
  expect(violations(markerSites(tree))).toEqual(['features/new/Page.tsx: 1 (허용 0)'])
})

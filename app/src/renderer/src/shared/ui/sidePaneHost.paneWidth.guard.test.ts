// 0332 AC16′ · IT (ΔV11 EP-29 ⑩~⑬) — 보호 시험(설계 턴 작성, 구현자 수정 불가).
// 라우팅 페이지는 공통 호스트에 자기 패널 폭을 넘긴다 — 내용이 붙기 전 슬롯이 펼쳐질 폭이다.
// 호스트를 쓰는 파일은 아래 표에 등록하고(fail-closed), 등록한 폭 식이 그 페이지가 패널 상자에
// 주는 `width={…}` 식과 같아야 한다. 폭이 어떻게 쓰이는지(붙기 전 폭·자르기)는 SidePaneHost.attach가 잰다.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = resolve(__dirname, '..', '..')
export const PANE_WIDTH: Record<string, { expression: string; reason: string }> = {
  'features/artifacts/components/ArtifactsView.tsx': {
    expression: 'viewerWidth',
    reason: '산출물 뷰어 폭(prop · 기본 640) — §30-D ⑪'
  },
  'features/schedules/components/SchedulesScreen.tsx': {
    expression: 'panelWidth',
    reason: '예약 작업 상세 폭(state 560) — §30-D ⑫'
  },
  'features/skills/components/customize/ExtensionsCatalogView.tsx': {
    expression: 'panelWidth',
    reason: '플러그인 카탈로그 상세 폭(state 640) — §30-D ⑬'
  }
}

const HOST_OPEN = /<SidePaneHost\b/g
const PANE_WIDTH_PROP = /\bpaneWidth=\{([^{}]+)\}/g
const BOX_WIDTH_PROP = /(?<![\w-])width=\{([^{}]+)\}/g

export function hostSites(files: Record<string, string>): Record<string, string[]> {
  const found: Record<string, string[]> = {}
  for (const [file, text] of Object.entries(files)) {
    if (file === 'shared/ui/SidePaneHost.tsx') continue
    const hosts = text.match(HOST_OPEN)?.length ?? 0
    if (!hosts) continue
    found[file] = [...text.matchAll(PANE_WIDTH_PROP)].map((m) => m[1].trim())
    if (found[file].length !== hosts)
      found[file].push(`<SidePaneHost ${hosts} · paneWidth ${found[file].length}>`)
  }
  return found
}

export function violations(files: Record<string, string>): string[] {
  const found = hostSites(files)
  const problems: string[] = []
  for (const file of new Set([...Object.keys(found), ...Object.keys(PANE_WIDTH)])) {
    const expected = PANE_WIDTH[file]
    const actual = found[file] ?? []
    if (!expected) {
      problems.push(`${file}: 등록되지 않은 공통 호스트 사용 — PANE_WIDTH에 폭 식을 등록한다`)
      continue
    }
    if (actual.length !== 1 || actual[0] !== expected.expression) {
      problems.push(
        `${file}: paneWidth ${JSON.stringify(actual)} (기대 ["${expected.expression}"])`
      )
      continue
    }
    const boxes = [...(files[file] ?? '').matchAll(BOX_WIDTH_PROP)].map((m) => m[1].trim())
    if (!boxes.includes(expected.expression))
      problems.push(`${file}: 패널 상자 width={${expected.expression}} 없음 — 폭 식이 둘로 갈렸다`)
  }
  return problems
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

it('AC16′ every routing page passes its own pane width to the shared host', () => {
  expect(violations(sources(ROOT))).toEqual([])
})

it('rejects a missing, a different and an unregistered pane width', () => {
  const page = (width: string, pane: string): string =>
    `<SidePaneHost pane={x} paneKey="k" ${pane}><DetailSidePane width={${width}} /></SidePaneHost>`
  const tree = {
    'features/artifacts/components/ArtifactsView.tsx': page('viewerWidth', ''),
    'features/schedules/components/SchedulesScreen.tsx': page('panelWidth', 'paneWidth={640}'),
    'features/skills/components/customize/ExtensionsCatalogView.tsx': page(
      'otherWidth',
      'paneWidth={panelWidth}'
    ),
    'features/new/Page.tsx': page('w', 'paneWidth={w}')
  }
  expect(violations(tree)).toEqual([
    'features/artifacts/components/ArtifactsView.tsx: paneWidth ["<SidePaneHost 1 · paneWidth 0>"] (기대 ["viewerWidth"])',
    'features/schedules/components/SchedulesScreen.tsx: paneWidth ["640"] (기대 ["panelWidth"])',
    'features/skills/components/customize/ExtensionsCatalogView.tsx: 패널 상자 width={panelWidth} 없음 — 폭 식이 둘로 갈렸다',
    'features/new/Page.tsx: 등록되지 않은 공통 호스트 사용 — PANE_WIDTH에 폭 식을 등록한다'
  ])
})

it('accepts the registered wiring', () => {
  const page = (width: string): string =>
    `<SidePaneHost pane={x} paneWidth={${width}}><ResizableSidePane width={${width}} /></SidePaneHost>`
  const tree = Object.fromEntries(
    Object.entries(PANE_WIDTH).map(([file, { expression }]) => [file, page(expression)])
  )
  expect(violations(tree)).toEqual([])
})

#!/usr/bin/env node
// 0335 AC16 — 0335 가 스크롤 상자에 깐 불투명 배경(`scroll-surface`)이 예전(투명 — 뒤 표면이
// 비쳐 보이던) 모습과 같은지 Electron 화소로 확인한다. light·dark 두 테마에서 상자마다
// 그대로 · 배경 강제 투명 두 장을 찍어 1단계 넘게 다른 화소를 센다(0 이어야 같다).
// 표면은 `scroll-surfaces/probe.tsx` 를 쓴다(실제 채팅 타일 + 오른쪽 패널 타일 6종 포함).
// Linux: `xvfb-run -a node scripts/check-scroll-surface-colors.mjs [--surfaces a,b] [--json out]`.
// 종료 코드: 0 통과 · 1 차이/실행 실패 · 3 Electron 바이너리 없음.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { resolveElectron, serveProbe } from './check-transcript-selection.mjs'
import { SURFACES } from './check-scroll-surfaces.mjs'

/**
 * Indicator surfaces and the control have no scroll box. `SURFACES` already carries the chat tile
 * contexts — each surface is measured once (0335 ΔV10 AC18′).
 */
export const COLOR_SURFACES = SURFACES.filter(
  (s) => !['control', 'shimmer', 'spark', 'arc', 'beacon'].includes(s)
)

/**
 * AC18′ ② — opaque-background scroll boxes (`scroll-surface` · `scroll-surface-tint` · the `pre` of
 * `[&_pre]:scroll-surface`) each surface mounts, per theme. Decided values measured at 0335 ΔV10
 * (2026-12-01); a surface that mounts fewer has lost a scroll box. `installLog` scrolls a `bg-bg`
 * box that is not counted here — its scroll box is judged by `check-scroll-surfaces` coverage.
 */
export const MIN_BOXES = Object.freeze({
  'claude-code': 3,
  'claude-work': 2,
  'opencode-code': 2,
  nav: 1,
  allSessions: 1,
  projects: 1,
  artifacts: 1,
  installLog: 0,
  gitInline: 2,
  gitSplit: 2,
  artifactCode: 1,
  artifactMarkdown: 1,
  plan: 1,
  composer: 1,
  settings: 1,
  settingsRail: 1,
  chatTile: 1,
  'chatTile-plan': 2,
  'chatTile-subagent': 1,
  'chatTile-task': 2,
  'chatTile-diff': 2,
  'chatTile-process': 1,
  'chatTile-source': 1
})
export const THEMES = ['light', 'dark']

/**
 * Same look = the background is the colour that used to show through. A wrong surface colour
 * changes the whole visible background (tens of percent of the box). What may differ is edge
 * antialiasing where a rounded clip cuts an opaque box (measured: ≤55 px, ≤6 levels), so a box
 * passes with at most 0.1% of its pixels differing and none by more than 8 levels.
 */
export const EDGE_SHARE = 0.001
export const EDGE_LEVELS = 8
/** `floor`: surface → minimum boxes per theme (only the surfaces this run measured). */
export function judgeColors(records, floor = {}) {
  const failures = records.filter(
    (r) => r.differ / r.total > EDGE_SHARE || (r.maxDiff ?? 0) > EDGE_LEVELS
  )
  const short = []
  for (const [surface, min] of Object.entries(floor))
    for (const theme of THEMES) {
      const boxes = records.filter((r) => r.surface === surface && r.theme === theme).length
      if (boxes < min) short.push({ surface, theme, boxes, min })
    }
  return {
    boxes: records.length,
    failures,
    short,
    pass: records.length > 0 && failures.length === 0 && short.length === 0
  }
}

async function main(argv) {
  const pick = argv.indexOf('--surfaces')
  const wanted = pick >= 0 ? argv[pick + 1].split(',') : COLOR_SURFACES
  const jsonAt = argv.indexOf('--json')
  let binary
  try {
    binary = resolveElectron()
  } catch (error) {
    console.error('[surface-colors] 환경 없음 — ' + error)
    return 3
  }
  const served = await serveProbe('scroll-surfaces')
  const work = mkdtempSync(join(os.tmpdir(), 'oo-colors-'))
  try {
    const out = join(work, 'records.json')
    const main = fileURLToPath(new URL('./scroll-surfaces/colors-main.mjs', import.meta.url))
    const args = [main, out, served.origin, wanted.join(',')]
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox')
    const line = await new Promise((resolve, reject) => {
      const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] })
      let text = ''
      child.stdout.setEncoding('utf8').on('data', (d) => (text += d))
      child.stderr.setEncoding('utf8').on('data', (d) => {
        for (const l of d.split('\n')) if (l.startsWith('[colors-driver]')) writeSync(2, l + '\n')
      })
      child.on('error', reject)
      child.on('close', () =>
        resolve(text.split('\n').find((l) => l.startsWith('OO_RESULT ')) ?? '')
      )
    })
    if (line !== 'OO_RESULT ok') throw new Error('driver failed: ' + line)
    const records = JSON.parse(readFileSync(out, 'utf8'))
    if (jsonAt >= 0) writeFileSync(argv[jsonAt + 1], JSON.stringify(records, null, 1))
    const floor = Object.fromEntries(
      wanted.filter((s) => s in MIN_BOXES).map((s) => [s, MIN_BOXES[s]])
    )
    const verdict = judgeColors(records, floor)
    const covered = new Set(records.map((r) => r.surface))
    const edges = records.filter((r) => r.differ > 0 && !verdict.failures.includes(r))
    console.log(
      `[surface-colors] 상자 ${verdict.boxes}개 · 표면 ${covered.size}/${wanted.length} · 동일 ${verdict.boxes - edges.length - verdict.failures.length} · 가장자리 안티에일리어싱만 ${edges.length} · 차이 ${verdict.failures.length}`
    )
    for (const f of verdict.failures)
      console.log(
        `  ✗ ${f.surface} ${f.theme} ${f.selector} — ${f.differ}/${f.total} px · now ${f.sample?.now} · before ${f.sample?.before}`
      )
    for (const f of verdict.short)
      console.log(`  ✗ ${f.surface} ${f.theme} — 상자 ${f.boxes}개 < 하한 ${f.min}(AC18′)`)
    for (const s of wanted) if (!covered.has(s)) console.log(`  · ${s} — scroll-surface 상자 없음`)
    return verdict.pass ? 0 : 1
  } catch (error) {
    console.error('[surface-colors] 실행 실패 — ' + (error.stack ?? error))
    return 1
  } finally {
    await served.close()
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main(process.argv.slice(2)).then((code) => (process.exitCode = code))

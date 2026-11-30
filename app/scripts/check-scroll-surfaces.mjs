#!/usr/bin/env node
// 0335 ΔV6 EP-12′ — Electron 표면 판정 도구.
//
// production 스크롤 표면을 하나씩 띄워 실제 휠로 재고, 모든 발견을 `compositor` ·
// `expected-main`(본질적으로 메인 스레드가 필요해 사유와 함께 등록·자동 귀속된 것) ·
// `violation` 으로 나눈다(plan §25 D-023 · K1~K5). 등록부는 `scroll-surfaces/expected.mjs`.
// Linux: `xvfb-run -a node scripts/check-scroll-surfaces.mjs [--surfaces a,b] [--json out]`.
// 종료 코드: 0 통과 · 1 위반/실행 실패 · 3 Electron 바이너리 없음.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolveElectron, serveProbe } from './check-transcript-selection.mjs'
import { EXPECTED_MAIN, NOT_COVERED } from './scroll-surfaces/expected.mjs'
import { judgeSurfaces } from './scroll-surfaces/judge.mjs'

/** S-numbers follow the plan's EP-12 table; `indicators` is idle-only (no scroller). */
export const SURFACES = [
  'control',
  'claude-code',
  'claude-work',
  'opencode-code',
  'nav',
  'allSessions',
  'projects',
  'artifacts',
  'installLog',
  'gitInline',
  'gitSplit',
  'artifactCode',
  'artifactMarkdown',
  'plan',
  'composer',
  'settings',
  'settingsRail',
  'chatTile',
  'chatTile-plan',
  'chatTile-subagent',
  'chatTile-task',
  'chatTile-diff',
  'chatTile-process',
  'chatTile-source',
  'shimmer',
  'spark',
  'arc',
  'beacon'
]
const IDLE_ONLY = new Set(['shimmer', 'spark', 'arc', 'beacon'])

/** Missing surfaces or scrollers are run failures (plan §25 R-12). */
export function coverageErrors(records, wanted) {
  const errors = []
  for (const name of wanted) {
    const r = records.find((x) => x.surface === name)
    if (!r) errors.push(`${name}: no record`)
    else if (r.error) errors.push(`${name}: mount failed — ${r.error}`)
    else if (!IDLE_ONLY.has(name) && !r.scroller) errors.push(`${name}: no scroller found`)
    else if (!IDLE_ONLY.has(name) && !(r.wheel?.scrolled > 0))
      errors.push(`${name}: wheel did not scroll`)
  }
  return errors
}

function runDriver(binary, origin, surfaces) {
  return new Promise((resolve, reject) => {
    const main = fileURLToPath(new URL('./scroll-surfaces/electron-main.mjs', import.meta.url))
    const args = [main, origin, surfaces.join(','), '24']
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox')
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d))
    child.stderr.setEncoding('utf8').on('data', (d) => (err += d))
    child.on('error', reject)
    child.on('close', (code) => {
      const line = out.split('\n').find((l) => l.startsWith('OO_RESULT '))
      if (!line) reject(new Error(`electron exited ${code} without result: ${err.slice(-1500)}`))
      else resolve(JSON.parse(line.slice('OO_RESULT '.length)))
    })
  })
}

async function main(argv) {
  const pick = argv.indexOf('--surfaces')
  const wanted = pick >= 0 ? argv[pick + 1].split(',') : SURFACES
  if (!wanted.includes('control')) wanted.unshift('control')
  const jsonAt = argv.indexOf('--json')
  let binary
  try {
    binary = resolveElectron()
  } catch (error) {
    console.error('[scroll-surfaces] 환경 없음 — ' + error)
    return 3
  }
  const served = await serveProbe('scroll-surfaces')
  try {
    const output = await runDriver(binary, served.origin, wanted)
    if (output.error) throw new Error(output.error)
    const verdict = judgeSurfaces(output.records, EXPECTED_MAIN)
    const coverage = coverageErrors(output.records, wanted)
    const result = {
      electron: output.electron,
      ...verdict,
      coverage,
      notCovered: NOT_COVERED,
      records: output.records
    }
    if (jsonAt >= 0) writeFileSync(argv[jsonAt + 1], JSON.stringify(result, null, 1))
    for (const s of verdict.surfaces)
      console.log(
        `${s.verdict.padEnd(13)} ${s.surface.padEnd(14)} violation ${s.counts.violation} · scrolled ${s.scrolled}px${s.expected.length ? ' · expected-main: ' + [...new Set(s.expected)].join(', ') : ''}${s.hoverPaintFrames != null ? ' · (hover on: paint frames ' + s.hoverPaintFrames + ')' : ''}`
      )
    for (const f of verdict.violations)
      console.log(`  ✗ ${f.surface} ${f.kind} ${f.owner ?? f.match ?? ''} — ${f.detail}`)
    for (const e of coverage) console.log('  ✗ ' + e)
    for (const n of NOT_COVERED) console.log(`  · 미측정 ${n.surface} — ${n.reason}`)
    return verdict.pass && coverage.length === 0 ? 0 : 1
  } catch (error) {
    console.error('[scroll-surfaces] 실행 실패 — ' + (error.stack ?? error))
    return 1
  } finally {
    await served.close()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main(process.argv.slice(2)).then((code) => (process.exitCode = code))

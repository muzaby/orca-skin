#!/usr/bin/env node
// 0335 AC17 — D-014 목록 6곳(Nav 고정 · 프로젝트 · 예약 작업 · 산출물 · 스킬 · 모든 대화)을 300행 ·
// 상한 행 · 상한+1행으로 띄워 ① 첫 프레임에 행이 있고 ② 상한 이하는 유휴 시간에 전 행이 붙되
// 50ms 넘는 장기 작업이 없으며 ③ 붙은 뒤 휠 24회 동안 행 마운트가 0 인지 Electron 에서 잰다.
// 상한+1 은 가상화라 첫 프레임과 장기 작업만 본다. 테마 전환 장기 작업은 판정하지 않고 정보로 출력한다
// (D-024 — 상한 2,000 유지, 전환 1회 멈춤은 알려진 비용).
// Linux: `xvfb-run -a node scripts/check-list-attach.mjs [--surfaces …]`. 종료 코드 0 · 1 · 3.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { resolveElectron, serveProbe } from './check-transcript-selection.mjs'

const LIMITS = readFileSync(
  fileURLToPath(new URL('../src/renderer/src/shared/ui/virtual/limits.ts', import.meta.url)),
  'utf8'
)
/** The progressive-render limit, read from its SSOT (`limits.ts`). */
export const LIMIT = Number(
  /PROGRESSIVE_ROWS_LIMIT\s*=\s*([\d_]+)/.exec(LIMITS)[1].replace(/_/g, '')
)
export const LONG_TASK_MS = 50
const KINDS = ['pinned', 'projects', 'schedules', 'artifacts', 'skills', 'allSessions']
export const LIST_SURFACES = KINDS.flatMap((k) =>
  [300, LIMIT, LIMIT + 1].map((n) => `list-${k}-${n}`)
)

export function judgeList(r, limit = LIMIT) {
  const checks = {
    mounted: !r.error,
    firstFrameRows: r.attached.firstRows > 0,
    noLongTask: r.attached.longTasks.every((d) => d <= LONG_TASK_MS),
    ...(r.rows <= limit
      ? {
          allAttached: r.attached.progressive === r.rows,
          noRowMountOnWheel: r.rowMutations === 0
        }
      : { virtualized: r.attached.progressive === null })
  }
  return { surface: r.surface, checks, ok: Object.values(checks).every(Boolean) }
}

async function main(argv) {
  const pick = argv.indexOf('--surfaces')
  const wanted = pick >= 0 ? argv[pick + 1].split(',') : LIST_SURFACES
  let binary
  try {
    binary = resolveElectron()
  } catch (error) {
    console.error('[list-attach] 환경 없음 — ' + error)
    return 3
  }
  const served = await serveProbe('scroll-surfaces')
  const work = mkdtempSync(join(os.tmpdir(), 'oo-lists-'))
  try {
    const out = join(work, 'lists.json')
    const main = fileURLToPath(new URL('./scroll-surfaces/list-main.mjs', import.meta.url))
    const args = [main, out, served.origin, wanted.join(',')]
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox')
    const line = await new Promise((resolve, reject) => {
      const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'ignore'] })
      let text = ''
      child.stdout.setEncoding('utf8').on('data', (d) => (text += d))
      child.on('error', reject)
      child.on('close', () =>
        resolve(text.split('\n').find((l) => l.startsWith('OO_RESULT ')) ?? '')
      )
    })
    if (line !== 'OO_RESULT ok') throw new Error('driver failed: ' + line)
    const records = JSON.parse(readFileSync(out, 'utf8'))
    let pass = records.length === wanted.length
    for (const r of records) {
      const v = judgeList(r)
      pass &&= v.ok
      const failed = Object.entries(v.checks)
        .filter(([, ok]) => !ok)
        .map(([k]) => k)
      console.log(
        `${v.ok ? 'ok  ' : 'FAIL'} ${r.surface.padEnd(22)} first ${r.attached.firstRows} · attached ${r.attached.progressive ?? 'virtual'} in ${(r.attachMs / 1000).toFixed(1)}s · max long task ${Math.max(0, ...r.attached.longTasks)}ms · wheel mounts ${r.rowMutations} · (theme switch ${Math.max(0, ...r.themeLongTasks)}ms, info)${failed.length ? ' · ✗ ' + failed.join(',') : ''}${r.error ? ' · ' + r.error : ''}`
      )
      if (!v.checks.noLongTask) console.log('       long tasks ' + r.attached.longTaskAt.join(' '))
    }
    return pass ? 0 : 1
  } catch (error) {
    console.error('[list-attach] 실행 실패 — ' + (error.stack ?? error))
    return 1
  } finally {
    await served.close()
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main(process.argv.slice(2)).then((code) => (process.exitCode = code))

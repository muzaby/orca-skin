#!/usr/bin/env node
// 0335 AC17′ — 목록 6곳(Nav 고정 · 프로젝트 · 예약 작업 · 산출물 · 스킬 · 모든 대화)을 300행(한 페이지) ·
// 1,200행(세 페이지) · 상한+1행으로 띄워 ① 첫 커밋에 행이 있고 ② 첫 페이지(500행)가 유휴 시간에 붙고
// ③ 붙은 범위 안 휠 24회 동안 행 변화가 0 이며 ④ 끝에 닿을 때마다 끝 행이 loading 을 거쳐 다음 페이지가
// 붙고 ⑤ 끝까지 가면 전 행 + end 인지, 그동안 50ms 넘는 장기 작업이 0 인지 Electron 에서 잰다(D-031).
// 상한+1 은 가상 창(⑥). 테마 전환 장기 작업은 판정하지 않고 정보로 출력한다(⑦ · D-028).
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
const PAGING = readFileSync(
  fileURLToPath(new URL('../src/renderer/src/shared/ui/paging/usePagedList.ts', import.meta.url)),
  'utf8'
)
/** Rows per page, read from its SSOT (`usePagedList.ts`). */
export const PAGE = Number(/LIST_PAGE_ROWS\s*=\s*([\d_]+)/.exec(PAGING)[1].replace(/_/g, ''))
const KINDS = ['pinned', 'projects', 'schedules', 'artifacts', 'skills', 'allSessions']
export const LIST_SURFACES = KINDS.flatMap((k) =>
  [300, 1200, LIMIT + 1].map((n) => `list-${k}-${n}`)
)

/** AC17′ ①~⑥ for one record (⑦ theme switch is information only — D-028). */
export function judgeList(r, limit = LIMIT, page = PAGE) {
  const longTasks = [...r.attached.longTasks, ...(r.final?.longTasks ?? [])]
  const checks = {
    mounted: !r.error,
    firstFrameRows: r.attached.firstRows > 0,
    noLongTask: longTasks.every((d) => d <= LONG_TASK_MS)
  }
  if (r.rows > limit) checks.virtualized = r.attached.progressive === null
  else {
    checks.firstPage = r.attached.progressive === Math.min(r.rows, page)
    checks.noRowMountOnWheel = r.rowMutations === 0
    checks.edgeLoadsPerPage = r.edgeLoads === Math.ceil(r.rows / page) - 1
    checks.allAttached = r.final.progressive === r.rows && r.final.edge === 'end'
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
        `${v.ok ? 'ok  ' : 'FAIL'} ${r.surface.padEnd(22)} first ${r.attached.firstRows} · page ${r.attached.progressive ?? 'virtual'} in ${(r.attachMs / 1000).toFixed(1)}s · wheel mounts ${r.rowMutations} · pages ${JSON.stringify(r.pages)} (edge loads ${r.edgeLoads}) · final ${r.final.progressive ?? 'virtual'}/${r.final.edge} · max long task ${Math.max(0, ...r.attached.longTasks, ...r.final.longTasks)}ms · (theme switch ${Math.max(0, ...r.themeLongTasks)}ms, info)${failed.length ? ' · ✗ ' + failed.join(',') : ''}${r.error ? ' · ' + r.error : ''}`
      )
      if (!v.checks.noLongTask) console.log('       long tasks ' + r.final.longTaskAt.join(' '))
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

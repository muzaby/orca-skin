/**
 * 0335 EP-14 · AC13 — long-task attribution. Run from the repository root:
 *   node docs/handoff/0335-compositor-scroll/evidence/budget/attribute.mjs <perf.log> <panel.log> [out.md]
 *
 * <perf.log>  stdout of `cd app && xvfb-run -a node scripts/check-transcript-history.mjs --perf`
 * <panel.log> stdout of `cd app && xvfb-run -a node scripts/check-right-panel.mjs`
 *
 * Every long task (>50ms) becomes one row: its owner (file · function of the longest script in the
 * overlapping long animation frame), rendering (no script, style/layout dominates), or
 * `미분해` with a reason. The attribution rate is rows with an owner or a reason / long tasks —
 * anything below 100% (a task without a row) is red.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const base = (url) => (url ? url.replace(/^.*\/(?=[^/]+$)/, '').replace(/\?.*$/, '') : '')
const overlaps = (task, frame) =>
  frame.start <= task.start + task.duration && frame.start + frame.duration >= task.start

/** Owner of one long task from the long animation frames that overlap it. */
export function ownerOf(task, frames) {
  const hit = frames.filter((f) => overlaps(task, f))
  if (!hit.length) return { owner: null, reason: '미분해 — 겹치는 long animation frame 없음(프레임 밖 작업)' }
  const scripts = hit.flatMap((f) => f.scripts ?? [])
  const top = scripts.sort((a, b) => b.duration - a.duration)[0]
  if (top && top.duration >= 10) {
    const where = base(top.sourceURL) || top.invoker
    return { owner: `${where} · ${top.sourceFunctionName || top.invoker}`, reason: null }
  }
  const frame = hit.sort((a, b) => b.duration - a.duration)[0]
  const render = frame.start + frame.duration - (frame.styleAndLayoutStart || frame.start)
  if (render >= frame.duration / 2) return { owner: '렌더링 · 스타일·레이아웃', reason: null }
  return { owner: null, reason: '미분해 — 스크립트 10ms 미만 · 렌더링 절반 미만(GC·래스터 추정)' }
}

/** Rows for every long task; `rate` is the attributed share (owner or reason). */
export function attribute(tasks) {
  const rows = tasks.map((t) => ({ ...t, ...ownerOf(t, t.frames ?? []) }))
  return { rows, rate: attributionRate(tasks, rows) }
}

/** VP-13: share of long tasks that have a row with an owner or a reason. */
export function attributionRate(tasks, rows) {
  if (!tasks.length) return 1
  const done = tasks.filter((t) =>
    rows.some((r) => r.source === t.source && r.start === t.start && (r.owner || r.reason))
  )
  return done.length / tasks.length
}

export function tasksFromLogs(perfText, panelText) {
  const tasks = []
  for (const line of perfText.split('\n')) {
    if (!line.startsWith('{')) continue
    const row = JSON.parse(line)
    if (!row.input || !row.screen || !Array.isArray(row.longtask)) continue
    for (const t of row.longtask)
      tasks.push({
        source: `0331 ${row.screen} ${row.input} #${row.run}`,
        start: t.start,
        duration: t.duration,
        frames: row.longAnimationFrame ?? []
      })
  }
  const line = panelText.split('\n').find((l) => l.startsWith('{"records"'))
  const records = line ? JSON.parse(line).records : []
  for (const r of records.filter((x) => x.name === 'long-task-observation'))
    (r.durations ?? []).forEach((duration, i) =>
      tasks.push({
        source: `0332 ${r.reduced ? 'reduced' : 'motion'} ${r.operations?.[i] ?? ''}`,
        start: r.starts?.[i] ?? i,
        duration,
        frames: r.longAnimationFrame ?? []
      })
    )
  return tasks
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\//, ''))) {
  const [perf, panel, out] = process.argv.slice(2)
  const { rows, rate } = attribute(tasksFromLogs(readFileSync(perf, 'utf8'), readFileSync(panel, 'utf8')))
  const table = [
    '| 출처 | 길이(ms) | 소유자 / 미분해 사유 |',
    '|---|---|---|',
    ...rows.map((r) => `| ${r.source} | ${Math.round(r.duration)} | ${r.owner ?? r.reason} |`)
  ].join('\n')
  if (out) writeFileSync(out, table + '\n')
  console.log(JSON.stringify({ ok: rate === 1, tasks: rows.length, rate }))
  process.exitCode = rate === 1 ? 0 : 1
}

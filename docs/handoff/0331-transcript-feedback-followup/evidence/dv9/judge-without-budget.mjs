/**
 * ΔV9 AC14″ judgment (D-036). Run from the repository root:
 *   node docs/handoff/0331-transcript-feedback-followup/evidence/dv9/judge-without-budget.mjs <perf.log>
 *
 * <perf.log> is the stdout of `cd app && xvfb-run -a node scripts/check-transcript-history.mjs --perf`.
 * The rows are judged by the unchanged `judgeBodyMatrix` with one condition removed: the
 * renderer long-task count. Long-task entries must still be well-formed and are reported as
 * observations. Any unreadable JSON line fails the judgment.
 */
import { readFileSync } from 'node:fs'

const { judgeBodyMatrix } = await import(
  new URL('../../../../../app/scripts/transcript-body/perf.mjs', import.meta.url).href
)

const file = process.argv[2]
if (!file) throw new Error('Expected the --perf stdout log path')

const errors = []
const rows = []
for (const [index, line] of readFileSync(file, 'utf8').split('\n').entries()) {
  if (!line.startsWith('{')) continue
  try {
    rows.push(JSON.parse(line))
  } catch {
    errors.push('unreadable JSON line ' + (index + 1))
  }
}

const calibrations = rows.filter((row) => Object.hasOwn(row, 'calibration') && !row.input)
if (calibrations.length !== 1) errors.push('expected one calibration line')
const records = rows.filter((row) => !Object.hasOwn(row, 'verdict') && row.input && row.screen)

const wellFormed = (entries) =>
  Array.isArray(entries) &&
  entries.every(
    (e) =>
      Number.isFinite(e?.start) && e.start >= 0 && Number.isFinite(e.duration) && e.duration > 0
  )
const observed = {}
for (const row of records) {
  const key = JSON.stringify([row.screen, row.input, row.run])
  if (!row.error && !wellFormed(row.longtask)) errors.push(key + ' long-task record malformed')
  const tasks = Array.isArray(row.longtask) ? row.longtask : []
  observed[key] = {
    longTasks: tasks.length,
    longestMs: tasks.reduce((max, e) => Math.max(max, e?.duration ?? 0), 0)
  }
}

const verdict = judgeBodyMatrix(
  records.map((row) => (row.error ? row : { ...row, longtask: [] })),
  calibrations[0]?.calibration
)
errors.push(...verdict.errors)

const ok = errors.length === 0
console.log(JSON.stringify({ ok, errors, records: records.length, observed }))
process.exitCode = ok ? 0 : 1

/**
 * ΔV5 AC13′ judgment (D-017). Run from the repository root:
 *   node docs/handoff/0332-right-panel-global-depth/evidence/dv5/judge-without-budget.mjs <panel.log>
 *
 * <panel.log> is the stdout of `cd app && xvfb-run -a node scripts/check-right-panel.mjs`.
 * The result is judged by the unchanged `passesRightPanel` after accepting only the two
 * `long-task-observation` rows. Those rows must still exist once per mode with a well-formed
 * `durations` array, and their durations are reported as observations.
 */
import { readFileSync } from 'node:fs'

const { passesRightPanel } = await import(
  new URL('../../../../../app/scripts/check-right-panel.mjs', import.meta.url).href
)

const file = process.argv[2]
if (!file) throw new Error('Expected the check-right-panel stdout log path')

const lines = readFileSync(file, 'utf8')
  .split('\n')
  .filter((line) => line.startsWith('{"records"'))
const errors = []
if (lines.length !== 1) errors.push('expected one result line')
let result
try {
  result = JSON.parse(lines[0] ?? '')
} catch {
  errors.push('unreadable result line')
}

const budget = Array.isArray(result?.records)
  ? result.records.filter((row) => row?.name === 'long-task-observation')
  : []
for (const reduced of [false, true]) {
  const rows = budget.filter((row) => row.reduced === reduced)
  if (rows.length !== 1) errors.push('long-task-observation count (reduced=' + reduced + ')')
  else if (
    !Array.isArray(rows[0].durations) ||
    !rows[0].durations.every((ms) => Number.isFinite(ms) && ms > 0)
  )
    errors.push('long-task-observation durations malformed (reduced=' + reduced + ')')
}

const accepted = result && {
  ...result,
  records: Array.isArray(result.records)
    ? result.records.map((row) =>
        row?.name === 'long-task-observation' ? { ...row, ok: true } : row
      )
    : result.records
}
if (!passesRightPanel(accepted)) errors.push('passesRightPanel without the budget row')

const ok = errors.length === 0
console.log(
  JSON.stringify({
    ok,
    errors,
    records: Array.isArray(result?.records) ? result.records.length : 0,
    observed: budget.map((row) => ({
      reduced: row.reduced,
      durations: row.durations
    }))
  })
)
process.exitCode = ok ? 0 : 1

import { SCREENS, resolveElectron, runElectron, serveProbe } from './check-transcript-selection.mjs'

import { scenarios } from './transcript-history/scenarios.mjs'
import { passes } from './transcript-history/judge.mjs'
if (process.argv.includes('--perf')) {
  const { measureBodies } = await import('./transcript-body/perf.mjs')
  process.exit(await measureBodies())
}
const repetitions = process.argv.includes('--search') ? 0 : 5
let server
try {
  let binary
  try {
    binary = resolveElectron()
  } catch {
    process.exitCode = 3
    throw Error('Electron binary unavailable')
  }
  if (process.argv.includes('--layout')) {
    const { acceptedFailures } = await import('./transcript-layout/accepted-failures.mjs')
    server = await serveProbe('transcript-layout', {
      'import.meta.env.VITE_LAYOUT_FAILURES': JSON.stringify(await acceptedFailures())
    })
    const result = await runElectron(binary, server.origin, 'transcript-layout', SCREENS, 1)
    console.log(JSON.stringify(result))
    process.exitCode =
      result.records?.length === 30 &&
      new Set(result.records.map((row) => row.screen + '/' + row.scenario)).size === 30 &&
      result.records.every((row) => row.ok)
        ? 0
        : 1
  } else {
    server = await serveProbe('transcript-history', {
      'import.meta.env.VITE_OO_DIAGNOSTIC': JSON.stringify('1')
    })
    const result = await runElectron(
      binary,
      server.origin,
      'transcript-history',
      SCREENS,
      repetitions
    )
    const failures = []
    for (const screen of SCREENS) {
      for (const keyboard of [false, true]) {
        const resultForHit = result.searches?.find(
          (sample) => sample.screen === screen && sample.keyboard === keyboard
        )
        if (
          !resultForHit?.visible ||
          resultForHit.selected !== 'u:63' ||
          resultForHit.owner !== 'u:63:user' ||
          resultForHit.focused !== keyboard ||
          resultForHit.requests?.join(',') !== 'target'
        )
          failures.push({ screen, keyboard, scenario: 'search' })
      }
    }
    const maximumShift = {}
    for (const screen of SCREENS) {
      maximumShift[screen] = {}
      for (const scenario of scenarios) {
        const shifts = []
        for (let run = 0; run < repetitions; run++) {
          const rows =
            result.records?.filter(
              (r) => r.run === run && r.screen === screen && r.scenario === scenario
            ) ?? []
          if (rows.length !== 1 || !passes(rows[0])) failures.push({ run, screen, scenario })
          const row = rows[0]
          if (row?.states) shifts.push(...row.states.map((s) => Math.abs(s.top - row.start.top)))
          else if (Number.isFinite(row?.lineShiftPx)) {
            shifts.push(Math.abs(row.lineShiftPx))
            if (!['reverse', 'expired'].includes(scenario))
              shifts.push(...row.layouts.map((sample) => Math.abs(sample.top - row.before.top)))
          }
        }
        maximumShift[screen][scenario] = shifts.length ? Math.max(...shifts) : null
      }
    }
    console.log(JSON.stringify({ scope: 'Q4b-anchor', ...result, failures, maximumShift }))
    process.exitCode = result.error || failures.length ? 1 : 0
  }
} catch (error) {
  console.error(error)
  process.exitCode ??= 1
} finally {
  await server?.close()
}

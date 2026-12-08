import { resolveElectron, runElectron, serveProbe } from './check-transcript-selection.mjs'
import { canaryAttributed } from './right-panel/observations.mts'

import { pathToFileURL } from 'node:url'

export const requiredMeasurements = [
  'pairedWidth-open',
  'open-content-after-motion',
  'pairedWidth-bottom',
  'pairedWidth-reading',
  'pairedWidth-close',
  'close-content-after-motion',
  'pairedWidth-reverse',
  'pairedWidth-reopen',
  'depth-interrupt',
  'depth-forward',
  'depth-back',
  'resize-persistence',
  'lifecycle-restart',
  'mode-width-work',
  'mode-width-code',
  'kindWidth-host-clamp',
  'kindWidth-equal',
  'switch-claude-code-to-claude-code',
  'switch-claude-code-to-claude-work',
  'switch-claude-to-opencode',
  'switch-opencode-to-opencode',
  'switch-opencode-to-claude',
  'native-drag-mode-persistence',
  'native-drag-no-transition',
  'long-task-observation',
  'artifact-A1-pending',
  'artifact-A2-open',
  'artifact-A3-push-pop-to-same',
  'artifact-A4-reveal',
  'artifact-A5-missing',
  'artifact-A6-session-change',
  'artifact-A7-latest',
  'artifact-A8-back-escape-focus',
  'artifact-A9-close',
  'surface-route-/new',
  'surface-route-/chat/:sessionId',
  'surface-route-/projects',
  'surface-route-/scheduled',
  'surface-route-/artifacts',
  'surface-route-/plugins',
  'surface-route-/projects/:projectId',
  'surface-route-/agent',
  'surface-route-/captures',
  'surface-auth-open',
  'surface-installer-open',
  'surface-boot-open',
  'surface-gate-open',
  'surface-login-open',
  'surface-detail-open',
  'surface-search-open',
  'surface-toast-open',
  'surface-modal-open',
  'surface-popover-open',
  'surface-toggle',
  'surface-modal-close',
  'surface-auth-close',
  'surface-installer-close',
  'surface-popover-close',
  'surface-projects-tab',
  'surface-settings-open',
  'surface-settings-tab',
  'surface-extensions-tab',
  'surface-schedules-tab',
  'surface-artifacts-tab',
  'surface-floating-close',
  'surface-sidebar-collapse',
  'surface-disclosure-close',
  'frame-canary'
]

/**
 * 0335 EP-14: the long-task row carries the long-animation-frame attribution — every frame lists
 * its scripts (`sourceURL` · `sourceFunctionName` · `invoker`). A long task (>50ms) makes its
 * frame long too, so observed long tasks need frames, and at least one of them names a script.
 * No long task: frames may be `[]`.
 */
export function hasFrameAttribution(row) {
  const frames = row.longAnimationFrame
  const longTasks = Array.isArray(row.durations) && row.durations.length > 0
  if (longTasks && !(Array.isArray(frames) && frames.some((frame) => frame?.scripts?.length > 0)))
    return false
  return (
    Array.isArray(row.longAnimationFrame) &&
    row.longAnimationFrame.every(
      (frame) =>
        Array.isArray(frame?.scripts) &&
        frame.scripts.every((script) =>
          ['sourceURL', 'sourceFunctionName', 'invoker'].every(
            (key) => typeof script?.[key] === 'string'
          )
        )
    )
  )
}

export function passesRightPanel(result) {
  if (
    result?.error ||
    !Array.isArray(result?.records) ||
    result.records.some((row) => row.ok !== true) ||
    result.records.some(
      (row) => row.name === 'long-task-observation' && !hasFrameAttribution(row)
    ) ||
    // 0335 EP-14′: the canary row is judged by its frames, not by the probe's `ok`.
    result.records.some(
      (row) =>
        row.name === 'frame-canary' &&
        !(Array.isArray(row.longAnimationFrame) && canaryAttributed(row.longAnimationFrame))
    )
  )
    return false
  return [false, true].every((reduced) => {
    const names = new Set(
      result.records.filter((row) => row.reduced === reduced).map((row) => row.name)
    )
    return requiredMeasurements.every((name) => names.has(name))
  })
}

/**
 * 0335 EP-14′ (ΔV11): the forced canary tasks are attributed in both motion modes — recomputed here,
 * not read from the probe's `ok` — and they ran after the budget row, which carries its frames.
 * Independent of the AC13 budget, so the exit is deterministic.
 */
export function passesFrameCanary(result) {
  if (!Array.isArray(result?.records)) return false
  return [false, true].every((reduced) => {
    const rows = result.records.filter((row) => row.reduced === reduced)
    const canary = rows.find((row) => row.name === 'frame-canary')
    const budget = rows.find((row) => row.name === 'long-task-observation')
    return (
      Array.isArray(canary?.longAnimationFrame) &&
      canaryAttributed(canary.longAnimationFrame) &&
      Array.isArray(budget?.longAnimationFrame) &&
      canary.startedAt >= budget.capturedAt
    )
  })
}

/** `--frame-canary` judges the attribution canary only; otherwise the full right-panel verdict. */
export function judgeFor(argv) {
  return argv.includes('--frame-canary') ? passesFrameCanary : passesRightPanel
}

const NO_BINARY = Symbol('Electron binary unavailable')

async function runProbe() {
  let binary
  try {
    binary = resolveElectron()
  } catch {
    throw NO_BINARY
  }
  const server = await serveProbe('right-panel')
  try {
    return await runElectron(binary, server.origin, 'right-panel', [], 1)
  } finally {
    await server.close()
  }
}

/** Exit code: 0 pass · 1 judged failure or run failure · 3 no Electron binary. */
export async function main(argv = process.argv.slice(2), run = runProbe) {
  try {
    const result = await run()
    console.log(JSON.stringify(result))
    return judgeFor(argv)(result) ? 0 : 1
  } catch (error) {
    if (error === NO_BINARY) {
      console.error('Electron binary unavailable')
      return 3
    }
    console.error(error)
    return 1
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  process.exitCode = await main()

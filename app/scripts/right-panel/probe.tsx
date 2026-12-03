import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import { ChatTile } from '@renderer/features/chat/components/ChatTile'
import { useChatStore, chatActions } from '@renderer/features/chat/store/chatStore'
import { layerKey } from '@renderer/features/chat/lib/rightPanelStack'
import { panelActions, useRightPanelStore } from '@renderer/features/chat/store/rightPanelStore'
import { TweakProvider } from '@renderer/shared/theme/TweakProvider'
import { installNativeFixture, nativeCalls } from '../fixtures/opencode-ui/native'
import { resetScenario, swapSession } from '../fixtures/opencode-ui/scenarios'
import { measureArtifacts } from './artifact'
import {
  pairedBounds,
  layerOffset,
  firstVisibleParagraph,
  readingDelta,
  observeLongFrames,
  budgetFrames,
  canaryAttributed,
  type PairedBounds
} from './observations.mjs'
import { measureSurfaces } from './surfaces'
import css from '@renderer/styles/app.css?inline'

installNativeFixture()
resetScenario('long-history-selection', 'claude')
const style = document.createElement('style')
style.textContent = css + '\nbody{margin:0}#root{height:100vh;display:flex;flex-direction:column}'
document.head.append(style)
const root = createRoot(document.querySelector('#root')!)
function renderApp(tile = true): void {
  // The provider keeps its place in the tree, so `renderApp(false)` unmounts only the chat tile —
  // as leaving the chat route does — while the loaded settings stay.
  flushSync(() =>
    root.render(
      <MemoryRouter>
        <TweakProvider>{tile ? <ChatTile backendLabel="Claude" canAbort /> : null}</TweakProvider>
      </MemoryRouter>
    )
  )
}
renderApp()
type Measurement = { name: string; ok: boolean; [field: string]: unknown }
type Reversal<T> = { when: (sample: T) => boolean; action: () => void }
type Step = (name: string) => void

const frame = (): Promise<number> =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve))
const find = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!
const frameNode = (): HTMLElement => find('[data-right-panel-frame]')
const active = (): HTMLElement | null => find('[data-right-panel-layer]:not([inert])')
const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1
const waitFrames = async (n: number): Promise<void> => {
  for (let i = 0; i < n; i++) await frame()
}
const busy = (ms: number): void => {
  const end = performance.now() + ms
  while (performance.now() < end) {
    /* a forced long task */
  }
}
// 0335 EP-14′: forced long tasks the long-animation-frame record must attribute (invoker · URL).
// Runs after the budget row, so AC13's long-task observation never sees it.
async function measureFrameCanary(): Promise<Measurement> {
  const longFrames = observeLongFrames()
  const startedAt = performance.now()
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      busy(120)
      resolve()
    })
  )
  await new Promise<void>((resolve) =>
    setTimeout(() => {
      busy(120)
      resolve()
    }, 0)
  )
  // 0335 EP-14″ P4′: the setTimeout frame can land a frame late under load — wait until both are
  // attributed, at most 2000ms after the tasks.
  const tasksDone = performance.now()
  while (performance.now() - tasksDone < 2000) {
    await frame()
    if (canaryAttributed(longFrames.take())) break
  }
  const frames = longFrames.take()
  longFrames.disconnect()
  return {
    name: 'frame-canary',
    startedAt,
    longAnimationFrame: frames,
    ok: canaryAttributed(frames)
  }
}
function setKind(agentKind: 'code' | 'work'): void {
  useChatStore.setState((state) => {
    const key = state.activeKey,
      entry = state.sessions[key]
    return {
      sessions: { ...state.sessions, [key]: { ...entry, session: { ...entry.session, agentKind } } }
    }
  })
}
async function observeFrames<T = never>(
  action: () => void,
  read?: () => T,
  reverse?: Reversal<T>
): Promise<{ samples: T[]; reversedAt?: T; count: number }> {
  const samples: T[] = []
  let count = 0
  const sample = (): void => {
    count++
    if (read) samples.push(read())
  }
  sample()
  flushSync(action)
  let start = performance.now()
  let reversedAt: T | undefined
  do {
    sample()
    const current = samples.at(-1)
    if (reverse && reversedAt === undefined && current !== undefined && reverse.when(current)) {
      reversedAt = current
      flushSync(reverse.action)
      start = performance.now()
    }
    await frame()
  } while (count < 20 || performance.now() - start < 380)
  sample()
  return { samples, reversedAt, count }
}
function scroller(): HTMLElement {
  let node = find('[data-transcript-viewport]').parentElement
  while (node && !['auto', 'scroll'].includes(getComputedStyle(node).overflowY))
    node = node.parentElement
  if (!node) throw Error('No transcript scroll owner')
  return node
}

async function measureReading(step: Step): Promise<Measurement> {
  step('reading-position')
  const element = scroller()
  element.dispatchEvent(new WheelEvent('wheel', { deltaY: -500, bubbles: true }))
  element.scrollTop = Math.round((element.scrollHeight - element.clientHeight) * 0.6)
  await waitFrames(5)
  step('reading-select')
  const anchor = firstVisibleParagraph(element)
  if (!anchor) return { name: 'pairedWidth-reading', ok: false, error: 'No visible paragraph' }
  step('reading-panel-close')
  const motion = await observeFrames(() => panelActions.close())
  step('reading-verify')
  const delta = readingDelta(element, anchor)
  return {
    name: 'pairedWidth-reading',
    ok: delta !== null && Math.abs(delta) <= 2,
    delta,
    key: anchor.key,
    frames: motion.count
  }
}

async function measureSessionSwitches(step: Step): Promise<Measurement[]> {
  const root = frameNode()
  const records: Measurement[] = []
  const targets = [
    ['claude-code-to-claude-code', 'claude', 'code'],
    ['claude-code-to-claude-work', 'claude', 'work'],
    ['claude-to-opencode', 'opencode', 'code'],
    ['opencode-to-opencode', 'opencode', 'code'],
    ['opencode-to-claude', 'claude', 'code']
  ] as const
  for (const [name, backend, agentKind] of targets) {
    step('switch-' + name + '-setup')
    const oldLayer = active()
    const measurement = await observeFrames(
      () => {
        useChatStore.setState((state) => {
          const key = Object.keys(state.sessions).find((k) => k !== state.activeKey)!
          const entry = state.sessions[key]
          return {
            sessions: {
              ...state.sessions,
              [key]: {
                ...entry,
                session: { ...entry.session, backend, agentKind, providerKey: backend + ':fixture' }
              }
            }
          }
        })
        step('switch-' + name)
        swapSession()
      },
      () => root.getBoundingClientRect().width
    )
    const minWidth = Math.min(...measurement.samples)
    records.push({
      name: 'switch-' + name,
      ok:
        root === frameNode() &&
        minWidth > 0 &&
        !!active() &&
        oldLayer !== active() &&
        useRightPanelStore.getState().stack.length === 1,
      minWidth
    })
  }
  return records
}

async function measureLifecycle(): Promise<Measurement> {
  const stack = (): string[] => useRightPanelStore.getState().stack.map(layerKey)
  async function restartRenderer(): Promise<void> {
    // The settings host survives the window. Recreate both the renderer's settings
    // provider and its in-memory panel store, as on a new renderer boot.
    flushSync(() => root.render(null))
    useRightPanelStore.setState(useRightPanelStore.getInitialState(), true)
    renderApp()
    // 0332 EP-31 ⓡ4 (D-040): a restart is an ordinary opening — the saved open state arrives
    // asynchronously, so the box moves from zero behind the spinner before the layer mounts.
    const rows = [restartSample()]
    await observeFrames(
      () => {},
      () => rows.push(restartSample())
    )
    restarts.push(rows)
  }
  type RestartSample = { width: number; spinner: boolean; layers: number }
  const restartSample = (): RestartSample => ({
    width: frameNode().getBoundingClientRect().width,
    spinner: !!document.querySelector('[data-side-pane-loading]'),
    layers: document.querySelectorAll('[data-right-panel-layer]').length
  })
  const restarts: RestartSample[][] = []

  await observeFrames(() => resetScenario('session-switch-anchor', 'claude'))
  await observeFrames(() => panelActions.close())
  const originalFrame = frameNode()
  await observeFrames(() => chatActions.toggleRightPanelTile('plan'))
  await observeFrames(() => chatActions.toggleRightPanelTile('diff'))
  await observeFrames(() => chatActions.toggleRightPanelTile('subagent'))
  const pushed = stack()
  await observeFrames(() => find('[data-panel-back]').click())
  const popped = stack()
  const originalWidth = frameNode().getBoundingClientRect().width
  await observeFrames(() =>
    find('[role=separator]').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })
    )
  )
  const savedWidth = frameNode().getBoundingClientRect().width
  await observeFrames(() => {
    swapSession()
    setKind('work')
  })
  const switched = stack()
  const retainedFrame = frameNode() === originalFrame
  await observeFrames(() => panelActions.close())
  await restartRenderer()
  const restoredClosed = stack().length === 0 && frameNode().getBoundingClientRect().width === 0
  await observeFrames(swapSession)
  await observeFrames(() => chatActions.toggleRightPanelTile('diff'))
  const beforeOpenRestart = stack()
  const oldFrame = frameNode()
  await restartRenderer()
  const restoredOpen = stack()
  const restoredWidth = frameNode().getBoundingClientRect().width
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [closedRows, openRows] = restarts
  const closedRestart = {
    spinner: closedRows.filter((row) => row.spinner).length,
    maxWidth: Math.max(...closedRows.map((row) => row.width))
  }
  const openRestart = {
    pending: openRows.filter((row) => row.spinner && row.layers === 0).length,
    intermediates: openRows.filter((row) => row.width > 1 && row.width < restoredWidth - 1).length,
    settledLayers: openRows.at(-1)!.layers,
    settledSpinner: openRows.at(-1)!.spinner
  }
  return {
    name: 'lifecycle-restart',
    ok:
      pushed.join() === 'plan,diff,subagent' &&
      popped.join() === 'plan,diff' &&
      switched.join() === 'task' &&
      retainedFrame &&
      restoredClosed &&
      beforeOpenRestart.join() === 'diff' &&
      frameNode() !== oldFrame &&
      restoredOpen.join() === 'plan' &&
      savedWidth > originalWidth &&
      restoredWidth === savedWidth &&
      closedRestart.spinner === 0 &&
      closedRestart.maxWidth === 0 &&
      openRestart.pending >= 1 &&
      openRestart.settledLayers >= 1 &&
      !openRestart.settledSpinner &&
      (reduced ? openRestart.intermediates === 0 : openRestart.intermediates >= 1),
    pushed,
    popped,
    switched,
    retainedFrame,
    restoredClosed,
    beforeOpenRestart,
    restoredOpen,
    originalWidth,
    savedWidth,
    restoredWidth,
    closedRestart,
    openRestart
  }
}

// 0332 EP-31 ⓡ3 (D-040 · D-041): re-entering the chat screen with the panel open is not an opening —
// the frame is drawn anew (no DOM kept), with its layer and full width on the first commit.
async function measureReentry(): Promise<Measurement> {
  await observeFrames(() => {})
  const before = frameNode()
  const width = before.getBoundingClientRect().width
  const layersBefore = document.querySelectorAll('[data-right-panel-layer]').length
  renderApp(false)
  await observeFrames(() => {})
  type Row = { width: number; spinner: boolean; layers: number }
  const sample = (): Row => ({
    width: frameNode().getBoundingClientRect().width,
    spinner: !!document.querySelector('[data-side-pane-loading]'),
    layers: document.querySelectorAll('[data-right-panel-layer]').length
  })
  renderApp()
  const rows = [sample()]
  const rebuilt = frameNode() !== before
  await observeFrames(
    () => {},
    () => rows.push(sample())
  )
  return {
    name: 'reenter-open',
    ok:
      layersBefore >= 1 &&
      width > 0 &&
      rebuilt &&
      rows[0].layers >= 1 &&
      rows.every((row) => !row.spinner && Math.abs(row.width - width) <= 0.5),
    width,
    rebuilt,
    firstLayers: rows[0].layers,
    spinner: rows.filter((row) => row.spinner).length,
    widths: [...new Set(rows.map((row) => row.width))]
  }
}

let dragStart = 0
let dragTrust = false
Object.assign(window, {
  measureArtifacts,
  measureSurfaces,
  measureLifecycle,
  measureReentry,
  async checkClampedWidth() {
    await observeFrames(() => {})
    const width = frameNode().getBoundingClientRect().width
    const available = find('[data-side-pane-host]').clientWidth
    const target = Math.min(available - 240, 960)
    return { name: 'kindWidth-host-clamp', width, available, target, ok: width === target }
  },
  async preparePanelDrag() {
    flushSync(() => {
      setKind('code')
      panelActions.tile('plan')
    })
    await observeFrames(() => {})
    const separator = find('[role=separator]')
    const rect = separator.getBoundingClientRect()
    dragStart = nativeCalls.length
    dragTrust = false
    separator.addEventListener(
      'pointerdown',
      (e) => {
        dragTrust = e.isTrusted
      },
      { once: true }
    )
    return {
      x: Math.round(rect.x + rect.width / 2),
      y: Math.round(rect.y + rect.height / 2),
      before: frameNode().getBoundingClientRect().width
    }
  },
  async checkPanelDrag(before: number, delta: number) {
    await waitFrames(4)
    const measured = frameNode().getBoundingClientRect().width
    const writes = nativeCalls.slice(dragStart).filter((c) => c.operation === 'settings.set')
    const stored = writes
      .map((call) => (call.args[0] as { rightPanelWidth?: number })?.rightPanelWidth)
      .filter(Boolean)
      .at(-1)
    flushSync(() => setKind('work'))
    await observeFrames(() => {})
    const work = frameNode().getBoundingClientRect().width
    flushSync(() => setKind('code'))
    await observeFrames(() => {})
    const restored = frameNode().getBoundingClientRect().width
    return {
      name: 'native-drag-mode-persistence',
      ok:
        dragTrust &&
        Math.abs(measured - before - delta) <= 2 &&
        stored === measured &&
        work === measured &&
        restored === measured,
      before,
      delta,
      measured,
      restored,
      work,
      stored,
      trusted: dragTrust
    }
  }
})
Object.assign(window, {
  async measureRightPanel() {
    await document.fonts.ready
    await waitFrames(12)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const frameElement = frameNode()
    const records: Measurement[] = []
    const steps = [{ name: 'position-bottom', start: performance.now() }]
    const step = (name: string): number => steps.push({ name, start: performance.now() })
    const longTasks: PerformanceEntry[] = []
    const observer = new PerformanceObserver((list) => {
      longTasks.push(...list.getEntries())
    })
    observer.observe({ type: 'longtask', buffered: false })
    // 0335 EP-14′: long animation frames name the scripts (invoker · URL) behind a long task.
    const longFrames = observeLongFrames()
    const widthCheck = async (
      name: string,
      action: () => void,
      target: number,
      reverse?: Reversal<PairedBounds>
    ): Promise<void> => {
      step(name)
      const panel = frameNode()
      const pane = find('[data-chat-pane-content]')
      const host = find('[data-side-pane-host]')
      const m = await observeFrames(action, () => pairedBounds(pane, panel, host), reverse)
      const first = m.samples[0].width
      const last = m.samples.at(-1)!.width
      const seam = Math.max(...m.samples.map((row) => Math.abs(row.seam)))
      const hostError = Math.max(...m.samples.map((row) => row.hostError))
      const intermediates = m.samples.filter(
        ({ width }) => Math.min(first, target) + 1 < width && width < Math.max(first, target) - 1
      ).length
      const motion = reverse ? !!m.reversedAt : reduced ? intermediates === 0 : intermediates > 0
      records.push({
        name,
        ok:
          frameElement === frameNode() &&
          near(last, target) &&
          seam <= 1 &&
          hostError <= 1 &&
          motion,
        frames: m.samples.length,
        first,
        last,
        intermediates,
        reversedWidth: m.reversedAt?.width,
        hostError,
        seam
      })
    }
    const bottom = scroller()
    bottom.scrollTop = bottom.scrollHeight
    await waitFrames(3)
    const distanceToEnd = (): number => bottom.scrollHeight - bottom.clientHeight - bottom.scrollTop
    const bottomBefore = distanceToEnd()
    await widthCheck('pairedWidth-open', () => chatActions.toggleRightPanelTile('plan'), 520)
    const bottomAfter = distanceToEnd()
    records.push({
      name: 'pairedWidth-bottom',
      ok: bottomBefore <= 2 && bottomAfter <= 2,
      bottomBefore,
      bottomAfter
    })
    step('depth-forward')
    const depth = (): number => layerOffset(active())
    const forward = await observeFrames(() => panelActions.tile('diff'), depth)
    const goBack = find('[data-panel-back]')
    records.push({
      name: 'depth-forward',
      ok:
        active()?.dataset.rightPanelLayer === 'diff' &&
        !!goBack &&
        (reduced ? forward.samples.every((x) => near(x, 0)) : forward.samples.some((x) => x > 1)),
      forward: forward.samples
    })
    step('depth-back')
    const back = await observeFrames(() => goBack?.click(), depth)
    records.push({
      name: 'depth-back',
      ok:
        active()?.dataset.rightPanelLayer === 'plan' &&
        (reduced ? back.samples.every((x) => near(x, 0)) : back.samples.some((x) => x < -1)),
      back: back.samples
    })
    step('depth-interrupt')
    const interrupted = await observeFrames(() => panelActions.tile('diff'), depth, {
      when: (x) => reduced || (x > 1 && x < (active()?.clientWidth ?? 0) - 1),
      action: () => panelActions.back()
    })
    const activeLayers = document.querySelectorAll('[data-right-panel-layer]:not([inert])')
    records.push({
      name: 'depth-interrupt',
      ok:
        interrupted.reversedAt !== undefined &&
        activeLayers.length === 1 &&
        active()?.dataset.rightPanelLayer === 'plan' &&
        useRightPanelStore.getState().stack.at(-1)?.kind === 'tile',
      reversedX: interrupted.reversedAt,
      frames: interrupted.samples.length
    })
    await widthCheck('pairedWidth-close', () => panelActions.close(), 0)
    await widthCheck('pairedWidth-reverse', () => panelActions.tile('plan'), 0, {
      // Start the return on an observed outward frame. Under load the first
      // rendered frame can come after a fixed 65ms timer would have fired.
      when: ({ width }) => (reduced ? near(width, 520) : width > 1 && width < 519),
      action: () => panelActions.close()
    })
    // 0332 EP-29 ⑧ (D-038): the box moves before the content layer mounts. While the layer is
    // pending the shared spinner sits at the centre of the content area; the layer replaces it.
    step('open-content-order')
    type ContentSample = { width: number; spinner: boolean; layers: number; centre?: number }
    const contentSample = (): ContentSample => {
      const loading = document.querySelector<HTMLElement>('[data-side-pane-loading]')
      const body = loading?.parentElement
      const spinner = loading?.firstElementChild
      let centre: number | undefined
      if (body && spinner) {
        const b = body.getBoundingClientRect()
        const r = spinner.getBoundingClientRect()
        if (b.width >= 12)
          centre = Math.max(
            Math.abs(r.left + r.width / 2 - (b.left + b.width / 2)),
            Math.abs(r.top + r.height / 2 - (b.top + b.height / 2))
          )
      }
      return {
        width: frameNode().getBoundingClientRect().width,
        spinner: !!loading,
        layers: document.querySelectorAll('[data-right-panel-layer]').length,
        centre
      }
    }
    const opening = performance.now()
    let firstMotionMs: number | undefined
    const order = await observeFrames(
      () => chatActions.toggleRightPanelTile('plan'),
      () => {
        const row = contentSample()
        if (firstMotionMs === undefined && row.width > 1)
          firstMotionMs = performance.now() - opening
        return row
      }
    )
    const pending = order.samples.filter((row) => row.width > 1 && row.spinner && row.layers === 0)
    const settled = order.samples.at(-1)!
    const centreError = Math.max(0, ...order.samples.map((row) => row.centre ?? 0))
    records.push({
      name: 'open-content-order',
      ok: pending.length >= 1 && settled.layers >= 1 && !settled.spinner && centreError <= 1,
      pending: pending.length,
      settledLayers: settled.layers,
      settledSpinner: settled.spinner,
      centreError,
      firstMotionMs
    })
    await observeFrames(() => panelActions.close())
    await widthCheck('pairedWidth-reopen', () => panelActions.tile('plan'), 520)
    step('resize-persistence')
    const separator = find('[role=separator]')
    const writesBefore = nativeCalls.length
    separator?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await observeFrames(() => {})
    const codeWidth = frameNode().getBoundingClientRect().width
    records.push({
      name: 'resize-persistence',
      ok:
        codeWidth > 520 &&
        nativeCalls.slice(writesBefore).some((c) => c.operation === 'settings.set'),
      codeWidth
    })
    // 0332 AC4″ (ii) · EP-30 ⑭ (D-039): a session of the other kind keeps the one width.
    for (const kind of ['work', 'code'] as const) {
      step('kind-switch-keeps-width-' + kind)
      const panel = frameNode()
      const { samples } = await observeFrames(
        () => setKind(kind),
        () => ({
          width: panel.getBoundingClientRect().width,
          layers: document.querySelectorAll('[data-right-panel-layer]').length
        })
      )
      records.push({
        name: 'kind-switch-keeps-width-' + kind,
        ok:
          panel === frameNode() &&
          samples.every((row) => Math.abs(row.width - codeWidth) <= 0.5) &&
          samples.at(-1)!.layers >= 1,
        codeWidth,
        widths: [...new Set(samples.map((row) => row.width))]
      })
    }
    records.push(await measureReading(step))
    step('reading-reopen-diff')
    await observeFrames(() => panelActions.tile('diff'))
    records.push(...(await measureSessionSwitches(step)))
    longTasks.push(...observer.takeRecords())
    records.push({
      name: 'long-task-observation',
      ...budgetFrames(longFrames, () => performance.now()),
      starts: longTasks.map((e) => e.startTime),
      ok: longTasks.length === 0,
      durations: longTasks.map((e) => e.duration),
      operations: longTasks.map(
        (e) => steps.findLast((s) => s.start <= e.startTime)?.name ?? 'initial'
      ),
      // One task can straddle fixture setup, a user action and the next observation.
      phases: longTasks.map((e) =>
        steps
          .filter(
            (s, i) =>
              s.start < e.startTime + e.duration && (steps[i + 1]?.start ?? Infinity) > e.startTime
          )
          .map((s) => s.name)
      )
    })
    observer.disconnect()
    longFrames.disconnect()
    for (const [group, measure] of [
      ['artifacts', measureArtifacts],
      ['surfaces', measureSurfaces]
    ] as const) {
      try {
        records.push(...(await measure()))
      } catch (error) {
        records.push({ name: group, ok: false, error: String(error) })
      }
    }
    records.push(await measureFrameCanary())
    return records
  }
})

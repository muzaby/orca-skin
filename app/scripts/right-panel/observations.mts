export interface PairedBounds {
  width: number
  seam: number
  hostError: number
}

export function pairedBounds(pane: Element, panel: Element, host: Element): PairedBounds {
  const a = pane.getBoundingClientRect()
  const b = panel.getBoundingClientRect()
  const outer = host.getBoundingClientRect()
  return {
    width: b.width,
    seam: b.left - a.right,
    hostError: Math.max(
      Math.abs(outer.left - a.left),
      Math.abs(outer.right - b.right),
      Math.abs(outer.width - a.width - b.width)
    )
  }
}

export function layerOffset(layer: Element | null): number {
  return layer
    ? layer.getBoundingClientRect().x - (layer.parentElement?.getBoundingClientRect().x ?? 0)
    : 0
}

interface Reading {
  key: string | null | undefined
  text: string | null
  top: number
}

export function firstVisibleParagraph(scroller: HTMLElement): Reading | null {
  const viewportTop = scroller.getBoundingClientRect().top
  const lastTop = scroller.clientHeight - 20
  for (const p of scroller.querySelectorAll('p')) {
    const top = p.getBoundingClientRect().top
    const y = top - viewportTop
    if (y >= 0 && y < lastTop && p.textContent?.trim()) {
      return {
        key: p.closest('[data-block-key]')?.getAttribute('data-block-key'),
        text: p.textContent,
        top
      }
    }
  }
  return null
}

export function readingDelta(scroller: HTMLElement, reading: Reading): number | null {
  for (const p of scroller.querySelectorAll('p')) {
    if (
      p.closest('[data-block-key]')?.getAttribute('data-block-key') === reading.key &&
      p.textContent === reading.text
    )
      return p.getBoundingClientRect().top - reading.top
  }
  return null
}

// 0335 EP-14′ (ΔV11): long animation frames name the scripts (invoker · URL) behind a long task.
export interface FrameScript {
  invoker: string
  duration: number
  forcedLayout: number
  sourceURL: string
  sourceFunctionName: string
}
export interface FrameRecord {
  start: number
  duration: number
  styleAndLayoutStart: number
  scripts: FrameScript[]
}
interface LongFrameEntry {
  startTime: number
  duration: number
  styleAndLayoutStart: number
  scripts: readonly {
    invoker: string
    duration: number
    forcedStyleAndLayoutDuration: number
    sourceURL: string
    sourceFunctionName: string
  }[]
}

export function frameRecords(entries: readonly unknown[]): FrameRecord[] {
  return (entries as readonly LongFrameEntry[]).map((f) => ({
    start: f.startTime,
    duration: f.duration,
    styleAndLayoutStart: f.styleAndLayoutStart,
    scripts: f.scripts.map((x) => ({
      invoker: x.invoker,
      duration: x.duration,
      forcedLayout: x.forcedStyleAndLayoutDuration,
      sourceURL: x.sourceURL,
      sourceFunctionName: x.sourceFunctionName
    }))
  }))
}

interface ObserverLike {
  observe(options: { type: string; buffered: boolean }): void
  takeRecords(): unknown[]
  disconnect(): void
}
export interface ObserverCtor {
  new (callback: (list: { getEntries(): unknown[] }) => void): ObserverLike
  readonly supportedEntryTypes: readonly string[]
}

/** Registers one long-animation-frame observer when the runtime has the entry type. */
export function observeLongFrames(
  Ctor: ObserverCtor = PerformanceObserver as unknown as ObserverCtor
): {
  take(): FrameRecord[]
  disconnect(): void
} {
  const seen: unknown[] = []
  const observer = Ctor.supportedEntryTypes.includes('long-animation-frame')
    ? new Ctor((list) => seen.push(...list.getEntries()))
    : undefined
  observer?.observe({ type: 'long-animation-frame', buffered: false })
  return {
    // 0335 EP-14″ P1′: keep what takeRecords() drains, so a later take() still returns it.
    take: () => {
      seen.push(...(observer?.takeRecords() ?? []))
      return frameRecords(seen)
    },
    disconnect: () => observer?.disconnect()
  }
}

/** The budget row's frame fields: the budget observer's frames and the moment the row was made. */
export function budgetFrames(
  frames: { take(): FrameRecord[] },
  now: () => number
): { longAnimationFrame: FrameRecord[]; capturedAt: number } {
  return { longAnimationFrame: frames.take(), capturedAt: now() }
}

/** The forced canary tasks (a rAF callback and a setTimeout callback, ≥100ms each) are attributed to probe.js. */
export function canaryAttributed(frames: readonly FrameRecord[]): boolean {
  const scripts = frames.flatMap((f) => f.scripts)
  const named = (invoker: string): boolean =>
    scripts.some(
      (s) => s.invoker === invoker && s.sourceURL.endsWith('/probe.js') && s.duration >= 100
    )
  return named('TimerHandler:setTimeout') && named('FrameRequestCallback')
}

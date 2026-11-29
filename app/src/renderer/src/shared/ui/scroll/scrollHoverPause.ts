// 0335 D-007 · EP-8: while a box scrolls, its content stops updating hover, so rows passing
// under a still pointer are not repainted every frame. The box keeps pointer events (wheel and
// scrollbar). Hover returns SCROLL_HOVER_RESTORE_MS after scrollend. No pause while a pointer
// button is held (drag-selection autoscroll, scrollbar drag) — V1~V7 in the 0335 plan.
export const SCROLL_HOVER_RESTORE_MS = 200
export const SCROLL_ACTIVE_ATTRIBUTE = 'data-scroll-active'

export interface ScrollHoverPauseTarget {
  hasAttribute(name: string): boolean
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

export interface ScrollHoverPause {
  scroll(target: ScrollHoverPauseTarget): void
  scrollEnd(target: ScrollHoverPauseTarget): void
  buttons(pressed: number): void
  dispose(): void
}

export function createScrollHoverPause(
  setTimer: (done: () => void, ms: number) => unknown = (done, ms) => setTimeout(done, ms),
  clearTimer: (handle: unknown) => void = (handle) =>
    clearTimeout(handle as ReturnType<typeof setTimeout>)
): ScrollHoverPause {
  const timers = new Map<ScrollHoverPauseTarget, unknown>()
  const paused = new Set<ScrollHoverPauseTarget>()
  let pressed = 0
  const cancel = (target: ScrollHoverPauseTarget): void => {
    const handle = timers.get(target)
    if (handle === undefined) return
    clearTimer(handle)
    timers.delete(target)
  }
  return {
    scroll(target) {
      cancel(target)
      if (pressed || target.hasAttribute(SCROLL_ACTIVE_ATTRIBUTE)) return
      target.setAttribute(SCROLL_ACTIVE_ATTRIBUTE, '')
      paused.add(target)
    },
    scrollEnd(target) {
      if (!target.hasAttribute(SCROLL_ACTIVE_ATTRIBUTE)) return
      cancel(target)
      timers.set(
        target,
        setTimer(() => {
          timers.delete(target)
          paused.delete(target)
          target.removeAttribute(SCROLL_ACTIVE_ATTRIBUTE)
        }, SCROLL_HOVER_RESTORE_MS)
      )
    },
    buttons(value) {
      pressed = value
    },
    dispose() {
      for (const handle of timers.values()) clearTimer(handle)
      for (const target of paused) target.removeAttribute(SCROLL_ACTIVE_ATTRIBUTE)
      timers.clear()
      paused.clear()
    }
  }
}

/** Installs the pause on a document (capture, passive). Returns the uninstall function. */
export function installScrollHoverPause(doc: Document): () => void {
  const pause = createScrollHoverPause()
  const options = { capture: true, passive: true } as const
  const isElement = (target: EventTarget | null): target is Element =>
    !!target && typeof (target as Element).setAttribute === 'function'
  const onScroll = (event: Event): void => {
    if (isElement(event.target)) pause.scroll(event.target)
  }
  const onScrollEnd = (event: Event): void => {
    if (isElement(event.target)) pause.scrollEnd(event.target)
  }
  const onPointer = (event: Event): void => pause.buttons((event as PointerEvent).buttons ?? 0)
  doc.addEventListener('scroll', onScroll, options)
  doc.addEventListener('scrollend', onScrollEnd, options)
  doc.addEventListener('pointerdown', onPointer, options)
  doc.addEventListener('pointerup', onPointer, options)
  doc.addEventListener('pointercancel', onPointer, options)
  return () => {
    doc.removeEventListener('scroll', onScroll, options)
    doc.removeEventListener('scrollend', onScrollEnd, options)
    doc.removeEventListener('pointerdown', onPointer, options)
    doc.removeEventListener('pointerup', onPointer, options)
    doc.removeEventListener('pointercancel', onPointer, options)
    pause.dispose()
  }
}

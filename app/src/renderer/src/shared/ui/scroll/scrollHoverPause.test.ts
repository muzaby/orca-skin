import { describe, expect, it } from 'vitest'
import {
  createScrollHoverPause,
  installScrollHoverPause,
  SCROLL_ACTIVE_ATTRIBUTE,
  SCROLL_HOVER_RESTORE_MS
} from './scrollHoverPause'

class Box {
  attrs = new Map<string, string>()
  hasAttribute(n: string): boolean {
    return this.attrs.has(n)
  }
  setAttribute(n: string, v: string): void {
    this.attrs.set(n, v)
  }
  removeAttribute(n: string): void {
    this.attrs.delete(n)
  }
}

function harness(): {
  pause: ReturnType<typeof createScrollHoverPause>
  timers: { done: () => void; ms: number; live: boolean }[]
  fire: () => void
} {
  const timers: { done: () => void; ms: number; live: boolean }[] = []
  const pause = createScrollHoverPause(
    (done, ms) => {
      const t = { done, ms, live: true }
      timers.push(t)
      return t
    },
    (handle) => {
      ;(handle as { live: boolean }).live = false
    }
  )
  const fire = (): void => {
    for (const t of timers.splice(0)) if (t.live) t.done()
  }
  return { pause, timers, fire }
}

const active = (b: Box): boolean => b.hasAttribute(SCROLL_ACTIVE_ATTRIBUTE)

describe('scrollHoverPause (0335 D-007 · EP-8 V1~V7)', () => {
  it('V1 pauses the scrolling box on its first scroll', () => {
    const { pause } = harness()
    const box = new Box()
    pause.scroll(box)
    expect(active(box)).toBe(true)
  })
  it('V2·V3·V4 keeps the pause while scrolling and restores it SCROLL_HOVER_RESTORE_MS after scrollend', () => {
    const { pause, timers, fire } = harness()
    const box = new Box()
    pause.scroll(box)
    pause.scroll(box)
    pause.scrollEnd(box)
    expect(timers.at(-1)?.ms).toBe(SCROLL_HOVER_RESTORE_MS)
    expect(active(box)).toBe(true)
    fire()
    expect(active(box)).toBe(false)
  })
  it('V2 a scroll after scrollend cancels the pending restore', () => {
    const { pause, fire } = harness()
    const box = new Box()
    pause.scroll(box)
    pause.scrollEnd(box)
    pause.scroll(box)
    fire()
    expect(active(box)).toBe(true)
  })
  it('V5 does not pause while a pointer button is held', () => {
    const { pause } = harness()
    const box = new Box()
    pause.buttons(1)
    pause.scroll(box)
    expect(active(box)).toBe(false)
    pause.buttons(0)
    pause.scroll(box)
    expect(active(box)).toBe(true)
  })
  it('V7 pauses only the box that scrolls', () => {
    const { pause } = harness()
    const outer = new Box()
    const inner = new Box()
    pause.scroll(inner)
    expect(active(inner)).toBe(true)
    expect(active(outer)).toBe(false)
  })
  it('uninstall detaches the document listeners and clears pauses', () => {
    const listeners = new Map<string, (e: Event) => void>()
    const doc = {
      addEventListener: (type: string, fn: (e: Event) => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type)
    } as unknown as Document
    const uninstall = installScrollHoverPause(doc)
    expect([...listeners.keys()].sort()).toEqual(
      ['pointercancel', 'pointerdown', 'pointerup', 'scroll', 'scrollend'].sort()
    )
    const box = new Box()
    listeners.get('scroll')!({ target: box } as unknown as Event)
    expect(active(box)).toBe(true)
    uninstall()
    expect(listeners.size).toBe(0)
    expect(active(box)).toBe(false)
  })
})

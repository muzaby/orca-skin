import { describe, expect, it } from 'vitest'
import { createWheelGate } from './historyWheelGate'
import { HISTORY_GESTURE_GAP_MS } from './historyGesture'

function harness(): {
  gate: ReturnType<typeof createWheelGate>
  advance: (to: number) => void
  timers: { at: number; done: () => void }[]
  set: (t: number) => number
} {
  let now = 0
  const timers: { at: number; done: () => void }[] = []
  const gate = createWheelGate(
    () => now,
    (ms, done) => timers.push({ at: now + ms, done })
  )
  const advance = (to: number): void => {
    now = to
    const due = timers.filter((t) => t.at <= to)
    for (const timer of due) timers.splice(timers.indexOf(timer), 1)
    for (const timer of due) timer.done()
  }
  return { gate, advance, timers, set: (t: number) => (now = t) }
}

describe('historyWheelGate (0335 D-009 · EP-7)', () => {
  it('H6 applies immediately when no wheel was seen', () => {
    const { gate } = harness()
    const applied: number[] = []
    expect(gate.busy()).toBe(false)
    gate.whenIdle(() => applied.push(1))
    expect(applied).toEqual([1])
  })

  it('H3 holds a page that arrives inside the gesture and H5 applies it once after the gap', () => {
    const h = harness()
    h.gate.note(0)
    h.set(50)
    expect(h.gate.busy()).toBe(true)
    const applied: number[] = []
    h.gate.whenIdle(() => applied.push(h.timers.length))
    expect(applied).toEqual([])
    h.advance(HISTORY_GESTURE_GAP_MS - 1)
    expect(applied).toEqual([])
    h.advance(HISTORY_GESTURE_GAP_MS)
    expect(applied).toHaveLength(1)
  })

  it('H4 keeps holding while momentum continues', () => {
    const h = harness()
    h.gate.note(0)
    const applied: number[] = []
    h.gate.whenIdle(() => applied.push(1))
    h.set(150)
    h.gate.note(150)
    h.advance(HISTORY_GESTURE_GAP_MS)
    expect(applied).toEqual([])
    h.advance(150 + HISTORY_GESTURE_GAP_MS)
    expect(applied).toEqual([1])
  })
})

import { HISTORY_GESTURE_GAP_MS } from './historyGesture'

// 0335 D-009: a passive wheel listener cannot cancel momentum. A successful history page that
// arrives while the wheel gesture is still running is held until the gesture ends, so the
// prepend and its glyph correction happen once, after the last momentum event.
// Only wheel input counts (H6) — keys, pointers and the scrollbar keep the immediate commit.
export interface WheelGate {
  note(now: number): void
  /** true while the last wheel event is younger than the gesture gap. */
  busy(): boolean
  /** Runs `apply` now when idle, otherwise once the gesture has ended. */
  whenIdle(apply: () => void): void
}

export function createWheelGate(
  clock: () => number = () => performance.now(),
  wait: (ms: number, done: () => void) => void = (ms, done) => {
    setTimeout(done, ms)
  }
): WheelGate {
  let last = -Infinity
  return {
    note(now) {
      last = now
    },
    busy() {
      return clock() - last < HISTORY_GESTURE_GAP_MS
    },
    whenIdle(apply) {
      const check = (): void => {
        const remaining = last + HISTORY_GESTURE_GAP_MS - clock()
        if (remaining <= 0) apply()
        else wait(remaining, check)
      }
      check()
    }
  }
}

export const historyWheelGate = createWheelGate()

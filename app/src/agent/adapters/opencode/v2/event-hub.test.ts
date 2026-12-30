import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OpenCodeEvent } from './client'
import { OpenCodeEventHub } from './event-hub'

function hangUntilAbort(signal: AbortSignal): AsyncIterable<OpenCodeEvent> {
  return {
    [Symbol.asyncIterator]() {
      return {
        next: () =>
          new Promise<IteratorResult<OpenCodeEvent>>((_, reject) => {
            if (signal.aborted) reject(signal.reason ?? new Error('aborted'))
            signal.addEventListener('abort', () => reject(signal.reason ?? new Error('aborted')), {
              once: true
            })
          })
      }
    }
  }
}

describe('OpenCodeEventHub reconnect deadline (0370 D1)', () => {
  afterEach(() => vi.useRealTimers())

  it('calls lost at 30s when the first connection never answers', async () => {
    vi.useFakeTimers()
    const server = new AbortController()
    const lost = vi.fn()
    new OpenCodeEventHub({
      signal: server.signal,
      lost,
      open: ({ signal }) => hangUntilAbort(signal)
    })

    await vi.advanceTimersByTimeAsync(29_999)
    expect(lost).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(lost).toHaveBeenCalledTimes(1)
    server.abort()
  })

  it.each([10_000, 28_000])(
    'calls lost at 30s when reconnect rejects after %ims and then never answers',
    async (rejectAfterMs) => {
      vi.useFakeTimers()
      const server = new AbortController()
      const lost = vi.fn()
      let attempts = 0
      new OpenCodeEventHub({
        signal: server.signal,
        lost,
        open: ({ signal }) => {
          const attempt = ++attempts
          if (attempt === 1) {
            return {
              [Symbol.asyncIterator]() {
                return {
                  next: () =>
                    new Promise<IteratorResult<OpenCodeEvent>>((_, reject) => {
                      const timer = setTimeout(() => reject(new Error('rejected')), rejectAfterMs)
                      signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
                    })
                }
              }
            }
          }
          return hangUntilAbort(signal)
        }
      })

      await vi.advanceTimersByTimeAsync(29_999)
      expect(lost).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(lost).toHaveBeenCalledTimes(1)
      server.abort()
    }
  )

  it('clears the reconnect deadline once server.connected arrives', async () => {
    vi.useFakeTimers()
    const server = new AbortController()
    const lost = vi.fn()
    let attempts = 0
    const hub = new OpenCodeEventHub({
      signal: server.signal,
      lost,
      open: ({ signal }) => {
        const attempt = ++attempts
        return {
          async *[Symbol.asyncIterator]() {
            if (attempt === 1) {
              yield { type: 'server.connected', id: 'evt-1', data: {} } as OpenCodeEvent
            }
            await new Promise<never>((_, reject) => {
              signal.addEventListener(
                'abort',
                () => reject(signal.reason ?? new Error('aborted')),
                {
                  once: true
                }
              )
            })
          }
        }
      }
    })

    await hub.ready()
    await vi.advanceTimersByTimeAsync(35_000)
    expect(attempts).toBe(1)
    expect(lost).not.toHaveBeenCalled()

    // 45s silence triggers reconnect (not immediate lost)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(lost).not.toHaveBeenCalled()

    // Next attempt hangs -> lost after another 30s (at 75s total)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(lost).toHaveBeenCalledTimes(1)
    server.abort()
  })
})

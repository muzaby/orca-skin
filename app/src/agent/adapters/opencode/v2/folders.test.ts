import { afterEach, describe, expect, it, vi } from 'vitest'
import { OpenCodeFolders, OpenCodeIdleFolders } from './folders'

describe('OpenCodeFolders closing wait timeout (0370 D2)', () => {
  afterEach(() => vi.useRealTimers())

  it('rejects re-acquire after 30s when evict never finishes', async () => {
    vi.useFakeTimers()
    const server = new AbortController()
    const dir = '/workspace/project-a'
    const folders = new OpenCodeFolders({
      client: {
        plugin: { list: vi.fn(async () => ({ data: [{ id: 'p1' }] }) as never) },
        debug: {
          location: {
            list: vi.fn(async () => [{ directory: dir }] as never),
            evict: vi.fn(() => new Promise<never>(() => undefined)) as never
          }
        }
      },
      events: { subscribe: () => () => undefined },
      idle: new OpenCodeIdleFolders(),
      signal: server.signal
    })

    const lease = await folders.acquire(dir)
    lease.release()
    await vi.advanceTimersByTimeAsync(60_000)

    const next = folders.acquire(dir)
    const caught = next.catch((error: unknown) => error)

    await vi.advanceTimersByTimeAsync(29_999)
    expect(await Promise.race([caught, Promise.resolve('pending')])).toBe('pending')

    await vi.advanceTimersByTimeAsync(1)
    const error = await caught
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('제한 시간')
    server.abort()
  })

  it('rejects re-acquire immediately if server aborts while evict hangs', async () => {
    vi.useFakeTimers()
    const server = new AbortController()
    const dir = '/workspace/project-b'
    const folders = new OpenCodeFolders({
      client: {
        plugin: { list: vi.fn(async () => ({ data: [{ id: 'p1' }] }) as never) },
        debug: {
          location: {
            list: vi.fn(async () => [{ directory: dir }] as never),
            evict: vi.fn(() => new Promise<never>(() => undefined)) as never
          }
        }
      },
      events: { subscribe: () => () => undefined },
      idle: new OpenCodeIdleFolders(),
      signal: server.signal
    })

    const lease = await folders.acquire(dir)
    lease.release()
    await vi.advanceTimersByTimeAsync(60_000)

    const next = folders.acquire(dir)
    const reason = new Error('server closed')
    server.abort(reason)
    await expect(next).rejects.toBe(reason)
  })
})

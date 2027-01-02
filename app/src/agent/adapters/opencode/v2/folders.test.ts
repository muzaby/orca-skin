import { basename, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { until } from './fake-server.testfixture'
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

  it.each([0, 5_000, 20_000, 29_000])(
    'rejects re-acquire at 30s total when evict finishes after %ims and prepare hangs (D3)',
    async (evictMs) => {
      vi.useFakeTimers()
      const server = new AbortController()
      const dir = `/workspace/project-d3-${evictMs}`
      let pluginListCalls = 0
      const folders = new OpenCodeFolders({
        client: {
          plugin: {
            list: vi.fn(() => {
              pluginListCalls++
              if (pluginListCalls === 1) return Promise.resolve({ data: [{ id: 'p1' }] } as never)
              return new Promise<never>(() => undefined)
            })
          },
          debug: {
            location: {
              list: vi.fn(async () => [{ directory: dir }] as never),
              evict: vi.fn(
                () => new Promise<void>((resolve) => setTimeout(resolve, evictMs))
              ) as never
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
    }
  )

  it('does not abort a shared prepare when the earlier caller times out after closing (D3)', async () => {
    vi.useFakeTimers()
    const server = new AbortController()
    const dir = '/workspace/project-shared-d3'
    let resolveEvict: (() => void) | undefined
    let resolvePrepare: ((value: unknown) => void) | undefined
    let pluginListCalls = 0
    const folders = new OpenCodeFolders({
      client: {
        plugin: {
          list: vi.fn(() => {
            pluginListCalls++
            if (pluginListCalls === 1) return Promise.resolve({ data: [{ id: 'p1' }] } as never)
            return new Promise((resolve) => {
              resolvePrepare = resolve
            }) as never
          })
        },
        debug: {
          location: {
            list: vi.fn(async () => [{ directory: dir }] as never),
            evict: vi.fn(
              () =>
                new Promise<void>((resolve) => {
                  resolveEvict = resolve
                })
            ) as never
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

    const first = folders.acquire(dir).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(25_000)
    resolveEvict?.()
    await Promise.resolve()

    const second = folders.acquire(dir)
    await vi.advanceTimersByTimeAsync(5_000)

    const firstError = await first
    expect(firstError).toBeInstanceOf(Error)
    expect((firstError as Error).message).toContain('제한 시간')

    resolvePrepare?.({ data: [{ id: 'p1' }] })
    const secondLease = await second
    expect(secondLease.directory).toContain('project-shared-d3')
    secondLease.release()
    server.abort()
  })

  it('rejects re-acquire immediately when caller aborts while waiting for close (N2)', async () => {
    vi.useFakeTimers()
    const server = new AbortController()
    const caller = new AbortController()
    const dir = '/workspace/project-n2'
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

    const next = folders.acquire(dir, caller.signal)
    const reason = new Error('caller cancelled')
    caller.abort(reason)
    await expect(next).rejects.toBe(reason)
    server.abort()
  })
})

// 폴더의 수명은 `folders.lifecycle.test.ts`(0370)가 본다. 여기서는 그 폴더의 MCP만 본다.
it('열린 폴더마다 MCP를 하나 두고, 폴더를 닫기 전에 놓는다', async () => {
  const calls: string[] = []
  const folders = new OpenCodeFolders(
    {
      client: {
        plugin: { list: async () => ({ data: [{}] }) },
        debug: {
          location: {
            list: async () => [{ directory: resolve('/work/b') }],
            evict: async () => void calls.push('evict b')
          }
        }
      } as never,
      events: { subscribe: () => () => undefined },
      idle: new OpenCodeIdleFolders(),
      signal: new AbortController().signal,
      mcp: (directory) =>
        ({
          reconcile: async () => void calls.push(`reconcile ${basename(directory)}`),
          close: () => void calls.push(`close ${basename(directory)}`)
        }) as never
    },
    0
  )
  const a = await folders.acquire('/work/a')
  const again = await folders.acquire('/work/a')
  const b = await folders.acquire('/work/b')
  expect(again.mcp).toBe(a.mcp)
  expect(b.mcp).not.toBe(a.mcp)
  await folders.reconcile()
  expect(calls.splice(0)).toEqual(['reconcile a', 'reconcile b'])
  b.release()
  await until(() => calls.length === 2, '폴더를 닫음')
  expect(calls.splice(0)).toEqual(['close b', 'evict b'])
  await folders.reconcile()
  expect(calls).toEqual(['reconcile a'])
})

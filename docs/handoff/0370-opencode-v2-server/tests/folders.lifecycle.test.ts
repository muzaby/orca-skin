// 0370 ST-02 — 서버에 열린 폴더의 수명(보호 시험 · 설계 턴 작성, 구현자 수정 불가). plan §5의 폴더 상태표를
// 한 줄씩 본다. 서버는 이 파일의 가짜다 — 처음 `plugin.list`를 부르면 폴더를 열기 시작하고, `finish`를 부르면
// 준비가 끝난다.
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { OpenCodeEvent } from './client'
import type { OpenCodeHubItem } from './event-hub'
import { OpenCodeFolders, OpenCodeIdleFolders } from './folders'

const A = resolve('/work/a')
const folder = (name: string): string => resolve('/work', name)
const later = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)
const MINUTE = 60_000

type Item = Extract<OpenCodeHubItem, { type: 'event' }>
type Location = { location?: { directory?: string } }
interface Server {
  folders: OpenCodeFolders
  list: Mock<(input?: Location, options?: { signal?: AbortSignal }) => Promise<never>>
  evict: Mock<(input?: Location) => Promise<void>>
  /** abort하면 서버가 끝난 것이다. */
  ended: AbortController
  /** 서버에 열린 폴더 */
  open(): string[]
  /** 앱이 모르게 연다. */
  openAs(directory: string): void
  /** 준비를 끝내고 알린다. */
  finish(directory: string): void
  emit(type: string, directory?: string): void
  /** 이벤트 연결이 끊겼다 이어졌다. */
  reconnect(): void
}

/** `instant`가 아니면 `finish`를 부를 때까지 폴더의 준비가 끝나지 않는다. */
function server(idle = new OpenCodeIdleFolders(), instant = true): Server {
  const opened = new Map<string, boolean>()
  const listeners = new Set<{
    select: (event: OpenCodeEvent) => boolean
    receive: (item: OpenCodeHubItem) => void
  }>()
  const emit = (type: string, directory?: string): void => {
    const location = directory && { directory }
    const event = { type, ...(location ? { location } : {}), data: {} } as OpenCodeEvent
    for (const { select, receive } of [...listeners])
      if (select(event)) receive({ type: 'event', event } satisfies Item)
  }
  const list = vi.fn(async (input?: Location, options?: { signal?: AbortSignal }) => {
    if (options?.signal?.aborted) throw new Error('Transport')
    const directory = input!.location!.directory!
    if (!opened.has(directory)) opened.set(directory, instant)
    return {
      location: { directory },
      data: opened.get(directory) ? [{ id: 'opencode.tool.shell' }] : []
    } as never
  })
  const evict = vi.fn(async (input?: Location) => {
    const directory = input!.location!.directory!
    if (opened.delete(directory)) emit('location.shutdown', directory)
  })
  const ended = new AbortController()
  const folders = new OpenCodeFolders({
    client: {
      plugin: { list },
      debug: {
        location: {
          list: async () => [...opened.keys()].map((directory) => ({ directory })),
          evict
        }
      }
    },
    events: {
      subscribe(select, receive) {
        const listener = { select, receive }
        listeners.add(listener)
        return () => void listeners.delete(listener)
      }
    },
    idle,
    signal: ended.signal
  })
  return {
    folders,
    list,
    evict,
    ended,
    open: () => [...opened.keys()],
    openAs: (directory: string) => void opened.set(directory, true),
    finish(directory: string) {
      opened.set(directory, true)
      emit('plugin.updated', directory)
    },
    emit,
    reconnect: () => [...listeners].forEach(({ receive }) => receive({ type: 'resync' }))
  }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('준비', () => {
  it('같은 폴더를 동시에 열면 한 번만 준비하고, 준비가 끝나야 넘겨준다', async () => {
    const at = server(undefined, false)
    const done = vi.fn()
    const both = Promise.all([at.folders.acquire(A), at.folders.acquire(A)]).then(done)
    await later(0)
    expect(at.list).toHaveBeenCalledTimes(1)
    at.emit('mcp.status.changed', A)
    at.emit('plugin.updated')
    at.finish(folder('b'))
    await later(0)
    expect(done).not.toHaveBeenCalled()
    at.finish(A)
    await both
    expect(at.list.mock.calls.length).toBeLessThanOrEqual(2)
  })

  it('이벤트를 놓쳐도 준비가 끝난 것을 안다', async () => {
    const at = server(undefined, false)
    const waiting = at.folders.acquire(A)
    await later(100)
    at.openAs(A)
    await later(1_000)
    await expect(waiting).resolves.toMatchObject({ directory: A })
  })

  it('이미 준비된 폴더의 다음 대화는 서버에 아무것도 묻지 않는다', async () => {
    const at = server()
    await at.folders.acquire(A)
    at.list.mockClear()
    await at.folders.acquire(A)
    expect(at.list).not.toHaveBeenCalled()
  })

  it('같은 폴더를 다르게 적어도 처음 연 경로를 쓴다', async () => {
    const at = server()
    await at.folders.acquire(A)
    const same = [`${A}${process.platform === 'win32' ? '\\' : '/'}`, join(A, 'x', '..')]
    if (process.platform === 'win32') same.push(A.toUpperCase(), A.toLowerCase())
    for (const spelling of same) expect((await at.folders.acquire(spelling)).directory).toBe(A)
    expect(at.open()).toEqual([A])
  })

  it('준비에 실패하면 알리고, 다음 대화가 다시 준비한다', async () => {
    const at = server()
    at.list.mockRejectedValueOnce(new Error('끊김'))
    await expect(at.folders.acquire(A)).rejects.toMatchObject({ message: '끊김' })
    await expect(at.folders.acquire(A)).resolves.toMatchObject({ directory: A })
  })

  it('30초 안에 준비되지 않거나 그 전에 서버가 끝나면 까닭을 알린다', async () => {
    const late = server(undefined, false)
    const failed = vi.fn()
    late.folders.acquire(A).catch(failed)
    await later(29_000)
    expect(failed).not.toHaveBeenCalled()
    await later(2_000)
    expect(String(failed.mock.calls[0])).toMatch(/제한 시간/)

    const gone = server(undefined, false)
    const waiting = gone.folders.acquire(A)
    waiting.catch(() => undefined)
    await later(1_000)
    gone.ended.abort(new Error('서버가 끝남'))
    await later(1_000)
    await expect(waiting).rejects.toThrow('서버가 끝남')
  })

  it('이미 그만둔 대화는 기다리지 않는다', async () => {
    const at = server(undefined, false)
    at.list.mockRejectedValueOnce(new Error('끊김'))
    const stopped = AbortSignal.abort(new Error('취소'))
    await expect(at.folders.acquire(A, stopped)).rejects.toThrow('취소')
    await later(1_000)
  })

  it('한 대화가 기다리기를 그만두어도 함께 기다리던 대화는 이어진다', async () => {
    const at = server(undefined, false)
    const leaving = new AbortController()
    const left = at.folders.acquire(A, leaving.signal)
    const stays = at.folders.acquire(A)
    left.catch(() => undefined)
    await later(0)
    leaving.abort(new Error('취소'))
    await expect(left).rejects.toThrow('취소')
    at.finish(A)
    await expect(stays).resolves.toMatchObject({ directory: A })
  })

  it('서버가 폴더를 닫았으면 다음에 쓸 때 다시 준비한다. 다른 폴더는 그대로다', async () => {
    const at = server()
    const lease = await at.folders.acquire(A)
    const other = await at.folders.acquire(folder('b'))
    await at.evict({ location: { directory: A } })
    at.list.mockClear()
    await other.ready()
    expect(at.list).not.toHaveBeenCalled()
    await lease.ready()
    expect(at.list).toHaveBeenCalled()
    expect(at.open()).toContain(A)
  })

  it('이벤트를 놓쳤으면 폴더가 아직 열려 있는지 다시 확인한다', async () => {
    const at = server()
    const lease = await at.folders.acquire(A)
    at.list.mockClear()
    at.reconnect()
    await lease.ready()
    await lease.ready()
    expect(at.list).toHaveBeenCalledTimes(1)
  })
})

describe('닫기', () => {
  it('마지막 대화가 끝나고 60초 뒤에 닫는다. 대화가 하나라도 있으면 닫지 않는다', async () => {
    const at = server()
    const one = await at.folders.acquire(A)
    const two = await at.folders.acquire(A)
    one.release()
    one.release()
    await later(10 * MINUTE)
    expect(at.open()).toEqual([A])
    two.release()
    await later(MINUTE - 1_000)
    expect(at.open()).toEqual([A])
    await later(1_000)
    expect(at.open()).toEqual([])
  })

  it('60초 안에 다시 쓰면 닫지 않는다', async () => {
    const at = server()
    ;(await at.folders.acquire(A)).release()
    await later(MINUTE - 1_000)
    const again = await at.folders.acquire(A)
    await later(10 * MINUTE)
    expect(at.open()).toEqual([A])
    expect(at.list).toHaveBeenCalledTimes(1)
    again.release()
    await later(MINUTE)
    expect(at.open()).toEqual([])
  })

  it('쉬는 폴더는 모든 서버를 합쳐 4개다. 넘으면 가장 오래 쉰 것부터 닫는다', async () => {
    const idle = new OpenCodeIdleFolders()
    const [first, second] = [server(idle), server(idle)]
    const busy = await first.folders.acquire(folder('busy'))
    for (const name of ['1', '2', '3']) (await first.folders.acquire(folder(name))).release()
    ;(await second.folders.acquire(folder('4'))).release()
    await later(0)
    expect(first.open()).toHaveLength(4)
    ;(await second.folders.acquire(folder('5'))).release()
    await later(0)
    expect(first.open()).toEqual([folder('busy'), folder('2'), folder('3')])
    expect(second.open()).toEqual([folder('4'), folder('5')])
    busy.release()
  })

  it('다시 쓰는 폴더와 이미 닫힌 폴더는 쉬는 폴더로 세지 않는다', async () => {
    const at = server()
    const rest = async (...names: string[]): Promise<void> => {
      for (const name of names) (await at.folders.acquire(folder(name))).release()
      await later(0)
    }
    await rest('닫힘')
    await later(MINUTE)
    expect(at.open()).toEqual([])
    await rest('a', '1', '2', '3')
    await at.folders.acquire(A)
    await rest('4')
    expect(at.open()).toEqual([A, folder('1'), folder('2'), folder('3'), folder('4')])
    await rest('5')
    expect(at.open()).toEqual([A, folder('2'), folder('3'), folder('4'), folder('5')])
  })

  it('준비에 실패한 폴더도 닫는다', async () => {
    const at = server(undefined, false)
    at.folders.acquire(A).catch(() => undefined)
    await later(31_000)
    expect(at.open()).toEqual([A])
    await later(MINUTE)
    expect(at.open()).toEqual([])
  })

  it('닫는 중에 다시 열면 다 닫힌 뒤에 새로 준비한다', async () => {
    const at = server()
    ;(await at.folders.acquire(A)).release()
    const closing = Promise.withResolvers<void>()
    const { promise } = closing
    const evict = at.evict.getMockImplementation()!
    at.evict.mockImplementationOnce(async (input) => {
      await promise
      return evict(input)
    })
    await later(MINUTE)
    at.list.mockClear()
    const again = at.folders.acquire(A)
    await later(0)
    expect(at.list).not.toHaveBeenCalled()
    closing.resolve()
    await expect(again).resolves.toMatchObject({ directory: A })
    expect(at.list).toHaveBeenCalled()
    expect(at.open()).toEqual([A])
  })

  it.runIf(process.platform === 'win32')('다른 표기로 열린 같은 폴더도 함께 닫는다', async () => {
    const at = server()
    const lease = await at.folders.acquire(A)
    at.openAs(A.toLowerCase())
    lease.release()
    await later(MINUTE)
    expect(at.open()).toEqual([])
  })

  it('닫지 못해도 다음 대화는 폴더를 쓸 수 있다', async () => {
    const at = server()
    ;(await at.folders.acquire(A)).release()
    at.evict.mockRejectedValueOnce(new Error('실패'))
    await later(MINUTE)
    await expect(at.folders.acquire(A)).resolves.toMatchObject({ directory: A })
  })

  it('서버가 끝난 뒤에는 닫으라고 하지 않고, 새로 열지도 않는다', async () => {
    const at = server()
    ;(await at.folders.acquire(A)).release()
    const lease = await at.folders.acquire(folder('b'))
    at.ended.abort(new Error('서버가 끝남'))
    lease.release()
    await later(10 * MINUTE)
    expect(at.evict).not.toHaveBeenCalled()
    await expect(at.folders.acquire(A)).rejects.toThrow('서버가 끝남')
  })
})

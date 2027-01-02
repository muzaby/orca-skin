import { resolve } from 'node:path'
import type { OpenCodeClient, OpenCodeEvent } from './client'
import type { OpenCodeEventHub } from './event-hub'
import type { OpenCodeFolderMcp } from './mcp'
import { openCodePathKey } from './server-profile'
import { getLogger } from '../../../../node/infra/log/registry'

/** 0369 D-004 — 대화가 없는 폴더를 닫기까지. */
const IDLE_MS = 60_000
const MAX_IDLE = 4
const READY_MS = 30_000
const POLL_MS = 250

/** 쉬는 폴더. 어댑터의 모든 서버가 함께 세고, 넘으면 가장 오래 쉰 것부터 닫는다. */
export class OpenCodeIdleFolders {
  private readonly closers = new Map<object, () => void>()
  remove(folder: object): void {
    this.closers.delete(folder)
  }
  /** `close`는 닫기 전에 `remove`를 부른다. */
  add(folder: object, close: () => void): void {
    this.closers.set(folder, close)
    if (this.closers.size > MAX_IDLE) this.closers.values().next().value!()
  }
}

interface Folder {
  key: string
  directory: string
  owners: number
  mcp?: OpenCodeFolderMcp
  ready?: Promise<void>
  /** 준비가 끝났는지 지금 다시 본다. */
  check?: () => void
  closing?: Promise<void>
  timer?: ReturnType<typeof setTimeout>
}

const isAbout = (event: OpenCodeEvent, folder: Folder): boolean =>
  !!event.location && openCodePathKey(event.location.directory) === folder.key

export interface OpenCodeFolderLease {
  /** 서버에 넘길 경로. 같은 폴더를 다르게 적으면 서버는 다른 폴더로 연다. */
  readonly directory: string
  readonly mcp?: OpenCodeFolderMcp
  /** 서버가 폴더를 닫았으면 다시 준비한다. */
  ready(signal?: AbortSignal): Promise<void>
  release(): void
}

/** 서버 하나에 열린 폴더들. 대화가 하나라도 있으면 닫지 않는다. */
export class OpenCodeFolders {
  private readonly folders = new Map<string, Folder>()

  constructor(
    private readonly deps: {
      client: {
        plugin: Pick<OpenCodeClient['plugin'], 'list'>
        debug: { location: Pick<OpenCodeClient['debug']['location'], 'list' | 'evict'> }
      }
      events: Pick<OpenCodeEventHub, 'subscribe'>
      idle: OpenCodeIdleFolders
      /** 서버가 끝나면 abort된다. */
      signal: AbortSignal
      mcp?: (directory: string) => OpenCodeFolderMcp
    },
    private readonly idleMs = IDLE_MS
  ) {
    deps.events.subscribe(
      (event) => event.type === 'plugin.updated' || event.type === 'location.shutdown',
      (item) => {
        for (const folder of this.folders.values()) {
          if (item.type === 'event' && !isAbout(item.event, folder)) continue
          // 이벤트를 놓쳤으면 어느 폴더가 닫혔는지 모르므로 모두 다시 확인한다
          if (item.type === 'resync' || item.event.type === 'location.shutdown')
            folder.ready = undefined
          folder.check?.()
        }
      }
    )
    deps.signal.addEventListener('abort', () => {
      for (const folder of this.folders.values()) this.wake(folder)
    })
  }

  async acquire(directory: string, signal?: AbortSignal): Promise<OpenCodeFolderLease> {
    const key = openCodePathKey(directory)
    let folder = this.folders.get(key)
    const deadline = Date.now() + READY_MS
    let waitSignal = signal
    const limit = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let lease: OpenCodeFolderLease | undefined
    try {
      while (folder?.closing) {
        clearTimeout(timer)
        timer = setTimeout(
          () => limit.abort(new Error('OpenCode가 폴더를 제한 시간 안에 열지 못했습니다.')),
          Math.max(0, deadline - Date.now())
        )
        waitSignal = AbortSignal.any(
          [this.deps.signal, limit.signal, signal].filter((item): item is AbortSignal => !!item)
        )
        await waitFor(folder.closing, waitSignal)
        folder = this.folders.get(key)
      }
      this.deps.signal.throwIfAborted()
      if (!folder) {
        const path = resolve(directory)
        folder = { key, directory: path, owners: 0, mcp: this.deps.mcp?.(path) }
        this.folders.set(key, folder)
      }
      const owned = folder
      this.wake(owned)
      owned.owners++
      let released = false
      lease = {
        directory: owned.directory,
        mcp: owned.mcp,
        ready: (signal) => waitFor((owned.ready ??= this.prepare(owned)), signal),
        release: () => {
          if (released) return
          released = true
          if (--owned.owners === 0) this.rest(owned)
        }
      }
      await lease.ready(waitSignal)
      return lease
    } catch (error) {
      lease?.release()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  /** MCP를 켜고 끈 값이나 앱이 관리하는 MCP가 바뀌었다. */
  async reconcile(): Promise<void> {
    await Promise.all([...this.folders.values()].map(({ mcp }) => mcp?.reconcile()))
  }

  private async prepare(folder: Folder): Promise<void> {
    const limit = new AbortController()
    const timer = setTimeout(
      () => limit.abort(new Error('OpenCode가 폴더를 제한 시간 안에 열지 못했습니다.')),
      READY_MS
    )
    const signal = AbortSignal.any([this.deps.signal, limit.signal])
    const location = { directory: folder.directory }
    try {
      // 목록은 폴더를 여는 작업이 모두 끝나야 채워진다
      while (!(await this.deps.client.plugin.list({ location }, { signal })).data.length)
        await new Promise<void>((resolve) => {
          folder.check = resolve
          setTimeout(resolve, POLL_MS)
        })
    } catch (error) {
      folder.ready = undefined
      throw signal.aborted ? signal.reason : error
    } finally {
      clearTimeout(timer)
    }
  }

  private rest(folder: Folder): void {
    if (this.deps.signal.aborted) return
    const close = (): void => void (folder.closing = this.close(folder))
    folder.timer = setTimeout(close, this.idleMs)
    this.deps.idle.add(folder, close)
  }

  private wake(folder: Folder): void {
    clearTimeout(folder.timer)
    this.deps.idle.remove(folder)
  }

  private async close(folder: Folder): Promise<void> {
    this.wake(folder)
    folder.mcp?.close()
    try {
      const { location } = this.deps.client.debug
      for (const { directory } of await location.list())
        if (openCodePathKey(directory) === folder.key)
          await location.evict({ location: { directory } })
    } catch (error) {
      getLogger()
        .child('opencode')
        .warn('opencode.folder.close', { error: String(error) })
    }
    this.folders.delete(folder.key)
  }
}

/** 기다리기를 그만두어도 함께 기다리는 다른 대화의 작업은 멈추지 않는다. */
function waitFor(task: Promise<void>, signal?: AbortSignal): Promise<void> {
  if (!signal) return task
  const cancelled = new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  return Promise.race([task, cancelled])
}

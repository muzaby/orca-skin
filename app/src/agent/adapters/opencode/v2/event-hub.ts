import type { OpenCodeEvent } from './client'
import { getLogger } from '../../../../node/infra/log/registry'

/** `resync` — 이 앞에서 이벤트를 놓쳤을 수 있다. 받은 쪽이 서버에서 다시 읽는다. */
export type OpenCodeHubItem = { type: 'event'; event: OpenCodeEvent } | { type: 'resync' }

interface Listener {
  select: (event: OpenCodeEvent) => boolean
  receive: (item: OpenCodeHubItem) => void
}

/** 서버는 15초마다 연결 확인을 보낸다. */
const SILENCE_MS = 45_000
const GIVE_UP_MS = 30_000

/**
 * 서버 하나의 이벤트 연결. 끊기면 다시 잇고, 그 사이의 이벤트를 놓쳤을 수 있음을 알린다.
 * 연결은 하나만 둔다 — Chromium은 한 서버에 동시에 6개까지만 접속하므로 대화마다 연결하면 다른 요청이 막힌다.
 */
export class OpenCodeEventHub {
  private readonly listeners = new Set<Listener>()
  private readonly first = Promise.withResolvers<void>()

  constructor(
    private readonly deps: {
      /** `onActivity`는 연결 확인을 포함해 무엇이든 올 때마다 불린다. */
      open(options: { signal: AbortSignal; onActivity: () => void }): AsyncIterable<OpenCodeEvent>
      /** 서버가 끝나면 abort된다. */
      signal: AbortSignal
      /** 다시 잇지 못함 — 서버를 더 쓸 수 없다. */
      lost(error: Error): void
    }
  ) {
    void this.run()
  }

  /** 처음 이어지면 풀린다. */
  ready(): Promise<void> {
    return this.first.promise
  }

  /** 호출은 이벤트가 온 순서대로 동기로 일어난다. */
  subscribe(select: Listener['select'], receive: Listener['receive']): () => void {
    const listener = { select, receive }
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private async run(): Promise<void> {
    const { signal, lost } = this.deps
    let since = Date.now()
    let failures = 0
    while (!signal.aborted) {
      if (await this.connect(since + GIVE_UP_MS)) {
        since = Date.now()
        failures = 0
      }
      if (Date.now() - since >= GIVE_UP_MS)
        return lost(new Error('OpenCode 서버의 이벤트 연결이 끊겼습니다.'))
      const wait = Math.min(100 * 2 ** failures++, 2_000)
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }

  /** 끊길 때까지 돈다. 한 번이라도 이어졌으면 true. */
  private async connect(deadline: number): Promise<boolean> {
    const silent = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const alive = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => silent.abort(), SILENCE_MS)
    }
    const giveUp = setTimeout(() => silent.abort(), Math.max(0, deadline - Date.now()))
    let opened = false
    alive()
    try {
      const signal = AbortSignal.any([this.deps.signal, silent.signal])
      for await (const event of this.deps.open({ signal, onActivity: alive })) {
        if (event.type !== 'server.connected') this.deliver({ type: 'event', event })
        else {
          opened = true
          clearTimeout(giveUp)
          // 처음 이어질 때는 아직 듣는 쪽이 없다
          this.deliver({ type: 'resync' })
          this.first.resolve()
        }
      }
    } catch {
      /* 끊김 — run이 다시 잇는다 */
    } finally {
      clearTimeout(timer)
      clearTimeout(giveUp)
    }
    return opened
  }

  private deliver(item: OpenCodeHubItem): void {
    for (const listener of [...this.listeners]) {
      try {
        if (item.type === 'resync' || listener.select(item.event)) listener.receive(item)
      } catch (error) {
        getLogger().child('opencode').error('opencode.event.listener', error)
      }
    }
  }
}

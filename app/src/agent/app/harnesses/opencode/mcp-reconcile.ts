import { normalize } from 'node:path'
import type { SessionAdapter } from '../../../../node/adapters/common/types'
import type { ChatActivitySnapshot } from '../../../../shared/ipc'
import { projectResourcesIdle } from '../../project-resource-sync'
import type { GovernedLiveTurn } from '../../../../node/contracts/ports'

/** The adapter observes executing channels; the app supplies queue/background activity. */
export class OpenCodeMcpReconcile {
  private timer?: ReturnType<typeof setTimeout>
  private flight?: Promise<void>
  private dirty = false
  private closed = false
  private revision = 0
  constructor(
    private readonly deps: {
      adapter: SessionAdapter
      peers(): { cwd: string; runtime: GovernedLiveTurn; activity: ChatActivitySnapshot }[]
      changed(): Promise<void>
    }
  ) {
    const key = (cwd: string): string =>
      process.platform === 'win32' ? normalize(cwd).toLowerCase() : normalize(cwd)
    deps.adapter.configureResourceActivity?.((cwd, beforeSubmit) =>
      deps
        .peers()
        .filter((peer) => key(peer.cwd) === key(cwd))
        .every(({ runtime, activity }) =>
          beforeSubmit
            ? activity.backgroundTaskCount === 0 && activity.residualCount === 0
            : projectResourcesIdle(activity, runtime)
        )
    )
    // 하네스가 스스로 바꾼 것은 맞출 것이 없다. 목록만 다시 보낸다.
    deps.adapter.onResourcesChanged?.(() => {
      if (!this.closed) void deps.changed()
    })
  }
  changed(): void {
    this.revision++
    this.dirty = true
    void this.apply()
  }
  private apply(): Promise<void> {
    if (this.closed) return Promise.resolve()
    if (this.flight) return this.flight
    if (this.timer) clearTimeout(this.timer)
    this.timer = undefined
    const revision = this.revision
    const task = (async () => {
      try {
        await this.deps.adapter.reconcileConnections?.()
        if (!this.closed) await this.deps.changed()
        // Busy peers are retried after their activity settles.
        this.dirty =
          revision !== this.revision ||
          this.deps
            .peers()
            .some(({ runtime, activity }) => !projectResourcesIdle(activity, runtime))
      } catch {
        this.dirty = revision !== this.revision // explicit save/read/submit retries; no failing connection loop
        if (!this.closed) await this.deps.changed()
      }
    })().finally(() => {
      if (this.flight === task) this.flight = undefined
      if (this.dirty && !this.closed) {
        this.timer = setTimeout(() => {
          this.timer = undefined
          void this.apply()
        }, 500)
        this.timer.unref?.()
      }
    })
    this.flight = task
    return task
  }
  close(): void {
    this.closed = true
    if (this.timer) clearTimeout(this.timer)
  }
}

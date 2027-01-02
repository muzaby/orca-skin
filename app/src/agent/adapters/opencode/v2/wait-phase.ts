import type { ChatWaitPhase } from '../../../../shared/ipc'
import type { HarnessEvent } from '../../common/harness-event'

/** 모델이 답을 내기 시작했다고 보는 해석값. */
const MODEL_OUTPUT: ReadonlySet<HarnessEvent['type']> = new Set([
  'message.delta',
  'message.reasoning.delta',
  'message.reasoning',
  'message.completed',
  'tool.call.started'
])

const same = (a: ChatWaitPhase | null, b: ChatWaitPhase | null): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

export class OpenCodeWaitPhase {
  private current: ChatWaitPhase | null = null

  constructor(private readonly sink?: (phase: ChatWaitPhase | null) => void) {}

  serverStarting(): void {
    this.emit({ kind: 'server' })
  }

  connected(): void {
    this.emit({ kind: 'project' })
  }

  creatingSession(): void {
    this.emit({ kind: 'session' })
  }

  admitting(): void {
    this.emit({ kind: 'mcp' })
  }

  sending(): void {
    this.emit({ kind: 'send' })
  }

  accepted(): void {
    if (this.current?.kind === 'send') this.emit({ kind: 'model' })
  }

  retrying(attempt: number): void {
    this.emit({ kind: 'retry', attempt })
  }

  observe(events: readonly HarnessEvent[]): void {
    if (events.some((event) => MODEL_OUTPUT.has(event.type))) this.emit(null)
  }

  end(): void {
    this.emit(null)
  }

  private emit(next: ChatWaitPhase | null): void {
    if (same(this.current, next)) return
    this.current = next
    this.sink?.(next)
  }
}

import type { OpenCodeClient, OpenCodeEvent } from './client'
import { getLogger } from '../../../../node/infra/log/registry'

export type OpenCodeMessage = Awaited<ReturnType<OpenCodeClient['message']['list']>>['data'][number]
export type OpenCodeAssistantMessage = Extract<OpenCodeMessage, { type: 'assistant' }>
export type OpenCodeToolPart = Extract<
  OpenCodeAssistantMessage['content'][number],
  { type: 'tool' }
>

export interface OpenCodeTextPart {
  messageID: string
  kind: 'text' | 'reasoning'
  /** 메시지 안에서 같은 종류끼리 센 순서 */
  ordinal: number
}

interface Part extends OpenCodeTextPart {
  sent: string
  /** 이벤트를 놓쳤다. 조각에는 위치가 없어 이어 붙이지 못하므로 서버에서 읽은 본문만 쓴다. */
  behind: boolean
}

const REREAD_MS = 500
const ATTEMPTS = 4

/**
 * 답변 하나의 본문. 연결이 끊겼다 이어져도 빠지거나 겹치는 글자 없이 `emit`한다.
 * 놓친 뒤에는 서버에서 읽은 본문과 끝 이벤트의 본문을 이미 보낸 것과 비교해 나머지만 보낸다.
 */
export class OpenCodeTextFeed {
  private readonly parts = new Map<string, Part>()
  private readonly held: OpenCodeEvent[] = []
  private reading?: Promise<void>
  private again = false
  private timer?: ReturnType<typeof setTimeout>
  private closed = false

  constructor(
    private readonly deps: {
      /** 지금 답변의 메시지를 오래된 것부터 */
      read(): Promise<readonly OpenCodeMessage[]>
      emit(part: OpenCodeTextPart, text: string): void
      /** 본문 하나가 끝났다. 다시 읽을 때마다 같은 것이 또 온다. */
      ended?(part: OpenCodeTextPart, text: string): void
      /** 다시 읽은 것 중 본문이 아닌 것. 본문과 함께 적힌 차례로 온다. */
      other?(message: OpenCodeMessage, tool?: OpenCodeToolPart): void
    }
  ) {}

  /** 다시 읽는 중. 이때 온 다른 이벤트는 `settled()` 뒤에 다뤄야 차례가 맞는다. */
  get busy(): boolean {
    return this.reading !== undefined
  }

  /** 본문 이벤트가 아니면 false. 다시 읽는 동안 온 것은 모아 두었다가 순서대로 처리한다. */
  apply(event: OpenCodeEvent): boolean {
    if (!/^session\.(?:text|reasoning)\.(?:started|delta|ended)$/.test(event.type)) return false
    if (this.reading) this.held.push(event)
    else this.handle(event)
    return true
  }

  /** 이벤트를 놓쳤다. 끝나지 않은 본문은 서버에서 읽은 것으로만 잇는다. */
  resync(): void {
    for (const part of this.parts.values()) part.behind = true
    this.read()
  }

  /** 다시 읽기가 끝나면 풀린다. 끝내 읽지 못하면 거부한다. */
  async settled(): Promise<void> {
    while (this.reading) await this.reading
  }

  /** 더는 내보내지 않는다. */
  close(): void {
    this.closed = true
    clearTimeout(this.timer)
  }

  private read(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    if (this.reading) {
      this.again = true
      return
    }
    // 끝내 읽지 못하면 남겨 둔다 — 뒤에 온 본문을 앞이 빠진 채로 내보내지 않는다
    this.reading = this.refresh().then(() => {
      this.reading = undefined
    })
    this.reading.catch(() => undefined)
  }

  private async refresh(): Promise<void> {
    for (let failures = 0; ;) {
      this.again = false
      try {
        const messages = await this.deps.read()
        if (this.again) continue
        for (const message of messages) this.snapshot(message)
        break
      } catch (error) {
        if (++failures === ATTEMPTS) throw error
        await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** failures))
      }
    }
    for (const event of this.held.splice(0)) this.handle(event)
  }

  private snapshot(message: OpenCodeMessage): void {
    if (this.closed) return
    if (message.type !== 'assistant') return this.deps.other?.(message)
    const counts = { text: 0, reasoning: 0 }
    const done = message.finish ?? message.error
    message.content.forEach((item, index) => {
      if (item.type === 'tool') return this.deps.other?.(message, item)
      const ordinal = counts[item.type]++
      const part = this.part({ messageID: message.id, kind: item.type, ordinal }, true)
      if (part.behind) this.complete(part, item.text)
      if (done || index < message.content.length - 1) this.end(part, item.text)
    })
    this.deps.other?.(message)
  }

  private handle(event: OpenCodeEvent): void {
    const { type, data } = event as Extract<
      OpenCodeEvent,
      { type: 'session.text.delta' | 'session.text.ended' | 'session.text.started' }
    >
    const [, kind, step] = type.split('.') as [string, OpenCodeTextPart['kind'], string]
    const part = this.part(
      { messageID: data.assistantMessageID, kind, ordinal: data.ordinal },
      step === 'delta'
    )
    if (step === 'ended') {
      const { text } = data as { text: string }
      this.complete(part, text)
      this.end(part, text)
    } else if (step === 'delta') {
      if (part.behind) this.timer ??= setTimeout(() => this.read(), REREAD_MS)
      else this.send(part, (data as { delta: string }).delta)
    }
  }

  private part(id: OpenCodeTextPart, behind: boolean): Part {
    const key = `${id.messageID}/${id.kind}/${id.ordinal}`
    let part = this.parts.get(key)
    if (!part) this.parts.set(key, (part = { ...id, sent: '', behind }))
    return part
  }

  private complete(part: Part, text: string): void {
    if (text.startsWith(part.sent)) this.send(part, text.slice(part.sent.length))
    else if (!part.sent.startsWith(text))
      getLogger().child('opencode').warn('opencode.text.mismatch', { kind: part.kind })
  }

  private send(part: Part, text: string): void {
    if (!text || this.closed) return
    part.sent += text
    this.deps.emit({ messageID: part.messageID, kind: part.kind, ordinal: part.ordinal }, text)
  }

  private end({ messageID, kind, ordinal }: Part, text: string): void {
    if (!this.closed) this.deps.ended?.({ messageID, kind, ordinal }, text)
  }
}

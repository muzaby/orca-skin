import type { OpenCodeClient } from './client'

/** 대화에 앱의 지시문을 넣는 이름. 더 필요하면 뒤에 번호를 붙인다. */
const NAME = 'orcinus-orca'

interface Entry {
  readonly key: string
  /** 서버에 있을 수 있는 글. 빠진 것이 분명하면 없다. */
  text?: string
  /** 답이 오지 않은 넣기와 빼기. 끊은 것도 서버가 뒤늦게 처리할 수 있어 센다. */
  puts: number
  removes: number
}

/** 서버의 대화마다 쓴 이름. 닫은 채널이 보낸 요청도 뒤늦게 처리될 수 있어 다음 채널이 이어받는다. */
const used = new WeakMap<OpenCodeClient, Map<string, Entry[]>>()

/**
 * 대화에 넣는 앱의 지시문. 답이 오지 않은 요청은 서버가 언제 처리할지 알 수 없다.
 * 그런 이름은 두고 다른 이름에 넣는다. 그래야 앞의 요청을 기다리지 않아도 지금 지시문이 바뀌거나 빠지지 않는다.
 */
export class OpenCodeInstructions {
  /** 나중에 쓴 것부터. 이름이 바뀔 때마다 서버가 모델에 다시 알리므로 쓰던 이름을 먼저 쓴다. */
  private readonly entries: Entry[]
  private current?: Entry
  /** 답이 오지 않은 넣기. 지금 것과 바로 앞 것뿐이다. */
  private readonly putting = new Map<AbortController, Promise<void>>()

  constructor(
    private readonly deps: { client: OpenCodeClient; sessionID: string; signal: AbortSignal }
  ) {
    const { client, sessionID } = deps
    const sessions = used.get(client) ?? new Map<string, Entry[]>()
    used.set(client, sessions)
    this.entries = sessions.get(sessionID) ?? []
    sessions.set(sessionID, this.entries)
  }

  /** 서버에 남아 있을 수 있다. */
  get left(): boolean {
    return this.entries.some(({ text }) => text !== undefined)
  }

  /** 앞서 비정상 종료하며 남긴 것을 찾는다. */
  async find(signal: AbortSignal): Promise<void> {
    const { sessionID } = this.deps
    for (const { key, value } of await this.api.list({ sessionID }, { signal }))
      if (key === NAME || key.startsWith(`${NAME}.`)) this.entry(key).text ??= String(value)
  }

  /**
   * 이 글만 남긴다. 여기서 보낸 요청의 답만 기다린다.
   * 빼는 중인 이름의 글이 같으면 둘 다 있어도 뜻이 같으므로 그 답은 기다리지 않는다.
   * `signal`이 끊기면 빼기는 끊고 넣기는 둔다. 들어가면 바로 빼려면 그 답이 있어야 한다.
   */
  async keep(text: string, signal: AbortSignal): Promise<void> {
    const current = text ? this.free(text) : undefined
    this.current = current
    const old = this.entries.filter(
      (entry) => entry !== current && entry.text !== undefined && entry.text !== text
    )
    const leave = async (): Promise<void> => {
      // 답 없는 요청을 쌓아 두면 한 서버에 여섯 개뿐인 연결이 모자라 다음 질문이 묶인다.
      // 하나씩 빼고, 답이 없던 이름은 나중에 뺀다
      for (const entry of old.sort((a, b) => a.removes - b.removes))
        if (this.current === current) await this.remove(entry, signal)
    }
    await Promise.all([leave(), current && this.put(current, text)])
  }

  /** 모두 뺀다. 답이 오지 않은 넣기가 있으면 그것이 들어간 뒤에 다시 뺄 때까지 기다린다. */
  async clear(signal: AbortSignal): Promise<void> {
    await this.keep('', signal)
    await Promise.allSettled(this.putting.values())
  }

  private get api(): OpenCodeClient['experimental']['session']['instructions']['entry'] {
    return this.deps.client.experimental.session.instructions.entry
  }

  private entry(key: string): Entry {
    const known = this.entries.find((entry) => entry.key === key)
    if (known) return known
    const entry: Entry = { key, puts: 0, removes: 0 }
    this.entries.push(entry)
    return entry
  }

  /** 앞서 보낸 요청이 뒤늦게 처리돼도 이 글이 남는 이름 */
  private free(text: string): Entry {
    const free = this.entries.filter(
      (entry) => !entry.removes && (!entry.puts || entry.text === text)
    )
    const found = free.find((entry) => entry.text === text) ?? free[0]
    if (found) return found
    let key = NAME
    for (let count = 2; this.entries.some((entry) => entry.key === key); count += 1)
      key = `${NAME}.${count}`
    return this.entry(key)
  }

  private put(entry: Entry, text: string): Promise<void> {
    const { sessionID, signal } = this.deps
    this.entries.splice(this.entries.indexOf(entry), 1)
    this.entries.unshift(entry)
    entry.text = text
    for (const old of [...this.putting.keys()].slice(0, -1)) old.abort()
    const request = new AbortController()
    const input = { sessionID, key: entry.key, value: text }
    const work = this.send(
      entry,
      'puts',
      (options) => this.api.put(input, options),
      AbortSignal.any([signal, request.signal])
    )
      .then(async () => {
        // 기다리던 질문이 떠난 뒤에 들어갔다
        if (this.current !== entry) await this.remove(entry, signal)
      })
      .finally(() => this.putting.delete(request))
    this.putting.set(request, work)
    return work
  }

  private remove(entry: Entry, signal: AbortSignal): Promise<void> {
    const { sessionID } = this.deps
    // 답이 오지 않은 넣기는 이 빼기보다 늦게 처리될 수 있다
    const last = !entry.puts
    return this.send(
      entry,
      'removes',
      async (options) => {
        await this.api.remove({ sessionID, key: entry.key }, options)
        if (last) entry.text = undefined
      },
      AbortSignal.any([signal, this.deps.signal])
    )
  }

  /** 답이 오면 그만 센다. 끊은 것은 계속 센다. */
  private async send(
    entry: Entry,
    kind: 'puts' | 'removes',
    request: (options: { signal: AbortSignal }) => Promise<unknown>,
    signal: AbortSignal
  ): Promise<void> {
    entry[kind] += 1
    let cut = false
    try {
      await request({ signal })
    } catch (error) {
      cut = signal.aborted
      throw error
    } finally {
      if (!cut) entry[kind] -= 1
    }
  }
}

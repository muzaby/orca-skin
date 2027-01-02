import { isDeepStrictEqual } from 'node:util'
import type { ExtensionControl } from '../../../../node/adapters/common/extension-control'
import type {
  ManagedMcpIdentity,
  ManagedMcpRuntime
} from '../../../../node/adapters/common/managed-mcp'
import { reportError } from '../../../../node/infra/error-report'
import type { NativeResource } from '../../../../shared/native-resources'
import type { OpenCodeMcp } from './channel'
import { untilAborted, type OpenCodeClient } from './client'
import type { OpenCodeEventHub } from './event-hub'
import { OpenCodeManagedMcp } from './managed-mcp'
import type { OpenCodePolicySource } from './policy'
import { openCodePathKey } from './server-profile'

type Entries = Awaited<ReturnType<OpenCodeClient['config']['get']>>
type Definitions = Map<string, OpenCodeMcpConfig>
type Status = Awaited<ReturnType<OpenCodeClient['mcp']['list']>>['data'][number]['status']['status']
export type OpenCodeMcpConfig = Parameters<
  OpenCodeClient['experimental']['mcp']['add']
>[0]['config']

/** 서버에 있어야 할 MCP 하나 */
export interface OpenCodeWantedMcp {
  config: OpenCodeMcpConfig
  enabled: boolean
  /** 사용자가 앱에서 켰다. 질문이 연결을 끝까지 기다린다. */
  required: boolean
  /** 프로젝트 설정이 전역의 것을 다시 정의했다. 앱에서 켜고 끈 값을 따르지 않는다. */
  restricted?: boolean
  managed?: ManagedMcpIdentity
}

/** 앱이 켜고 끈 값과 앱이 관리하는 MCP */
export interface OpenCodeMcpSettings {
  control?: ExtensionControl
  managed?: ManagedMcpRuntime
}

/** 연결 한 번 */
interface Attempt {
  readonly started: number
  /** 서버가 받았다. 그 전에 본 상태는 앞의 것이다. */
  taken: boolean
  ended: boolean
  /** 끝나면 풀린다. */
  readonly done: PromiseWithResolvers<void>
  /** 서버가 질문을 잡아 두는 시간(2초)을 넘겼다. */
  slow?: boolean
  /** 연결하는 동안 다시 맞추려 했다. 서버는 그 시도가 끝나야 같은 이름의 다른 요청을 받는다. */
  again?: boolean
}
const attemptNow = (taken: boolean): Attempt => ({
  started: performance.now(),
  taken,
  ended: false,
  done: Promise.withResolvers()
})
/** 끝난 연결을 다시 할지 */
type Retry = (name: string, attempt: Attempt) => boolean

/** 등록 · 연결 시작 · 해제를 한 번 맞추는 일. 끊기면 나중 것이 나머지까지 하고, 그것과 함께 끝난다. */
interface Change {
  readonly cut: AbortController
  /** 기다리는 이가 없어지면 풀린다. 이어서 하다가 다음 것이 오면 바로 끊긴다. */
  readonly left: PromiseWithResolvers<void>
  /** 켠 것을 모두 등록하고 연결을 시작했다. */
  readonly started: Promise<void>
  /** 끄고 지우는 것까지 했다. */
  readonly done: Promise<void>
}

/** 앱이 등록하는 MCP 하나 */
interface Registration {
  readonly name: string
  /** 등록한 정의. 답을 받지 못했으면 무엇이 등록됐는지 모른다. */
  config?: OpenCodeMcpConfig
  /** 없으면 서버에 없다. */
  status?: Status
  /** `status`를 안 차례 */
  at: number
  attempt?: Attempt
}

/**
 * 서버가 읽은 설정에서 MCP를 모은다. 규칙은 서버와 같다. 같은 이름은 뒤 문서가 이기고, 시간 제한은 문서들의 기본값 위에 얹는다.
 * `shared`는 프로젝트의 문서를 뺀 것이다.
 */
export function openCodeMcpDefinitions(
  entries: Entries,
  source: Pick<OpenCodePolicySource, 'path'>
): { all: Definitions; shared: Definitions } {
  const documents = entries.filter((entry) => entry.type === 'document')
  const key = openCodePathKey(source.path)
  // 프로젝트의 문서는 앱이 넘긴 파일과 앱이 넘긴 설정(경로가 없다) 사이에 있다
  const from = documents.findIndex(({ path }) => path && openCodePathKey(path) === key)
  const to = documents.findIndex(({ path }, index) => index > from && !path)
  const project = from < 0 ? [] : documents.slice(from + 1, to < 0 ? undefined : to)
  const collect = (chosen: typeof documents): Definitions => {
    const timeout = Object.assign({}, ...chosen.map(({ info }) => info.mcp?.timeout))
    const servers = Object.assign({}, ...chosen.map(({ info }) => info.mcp?.servers))
    return new Map(
      Object.entries<OpenCodeMcpConfig>(servers).map(([name, config]) => [
        name,
        { ...config, timeout: { ...timeout, ...config.timeout } }
      ])
    )
  }
  return {
    all: collect(documents),
    shared: collect(documents.filter((document) => !project.includes(document)))
  }
}

/** 서버가 연결 중인 MCP를 두고 질문을 잡아 두는 시간. 연결을 시작한 때부터 잰다. */
const HELD_MS = 2_000
/** 질문이 아닌 일이 답을 기다리는 시간 */
const LIMIT_MS = 10_000
/** 서버는 보통 이 안에 답한다. 지나면 앞의 고치기를 끊고, 연결을 받았는지 그만 보고, 연결이 끝났는지 다시 본다. */
const LOOK_MS = 1_000
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const off = (config: OpenCodeMcpConfig): OpenCodeMcpConfig => ({ ...config, disabled: true })

/**
 * 폴더 하나의 MCP. 설정에 적힌 것과 앱이 관리하는 것을 모두 꺼진 채로 등록하고, 켠 것만 연결한다.
 * 서버가 스스로 등록하게 두면 폴더를 열기만 해도 모두 연결한다.
 */
export class OpenCodeFolderMcp implements OpenCodeMcp {
  private active = false
  private wanted = new Map<string, OpenCodeWantedMcp>()
  /** 있어야 할 것과 등록한 것. 앱이 등록하지 않은 것은 건드리지 않는다. */
  private readonly servers = new Map<string, Registration>()
  private readonly answering = new Set<() => boolean>()
  private readonly managed?: OpenCodeManagedMcp
  private readonly location: { location: { directory: string } }
  private readonly unsubscribe: () => void
  private readonly closed = new AbortController()
  /** 폴더를 닫았거나 서버가 끝났다. */
  private readonly end: AbortSignal
  /** 묻거나 바꾼 차례. 먼저 물은 답이 나중에 안 것을 덮지 않게 한다. */
  private turn = 0
  /** `wanted`를 물은 차례 */
  private defined = 0
  /** 마지막 고치기와, 그것까지의 줄 */
  private last?: Change
  private line: Promise<unknown> = Promise.resolve()
  private updating?: AbortController
  private updated: Promise<void> = Promise.resolve()
  private watching = false
  /** 상태가 바뀌면 풀린다. */
  private news = Promise.withResolvers<void>()

  constructor(
    private readonly deps: OpenCodeMcpSettings & {
      client: OpenCodeClient
      events: Pick<OpenCodeEventHub, 'subscribe'>
      directory: string
      policy: Pick<OpenCodePolicySource, 'path'>
      signal: AbortSignal
      /** 연결 실패를 이미 알린 MCP. 앱 전체가 함께 쓴다. */
      reported: Set<string>
    }
  ) {
    const { directory, events, managed, control, signal } = deps
    this.location = { location: { directory } }
    this.managed = managed && new OpenCodeManagedMcp(managed, control)
    this.end = AbortSignal.any([signal, this.closed.signal])
    const folder = openCodePathKey(directory)
    this.unsubscribe = events.subscribe(
      ({ type, location }) =>
        (type === 'config.updated' || type === 'mcp.status.changed') &&
        (!location || openCodePathKey(location.directory) === folder),
      (item) => {
        if (item.type === 'event' && item.event.type === 'mcp.status.changed') this.news.resolve()
        else void this.reconcile()
      }
    )
    signal.addEventListener('abort', () => this.close(), { once: true })
  }

  close(): void {
    this.unsubscribe()
    this.closed.abort()
    void this.managed?.release().catch(() => undefined)
  }

  /** 이 폴더를 쓰는 대화. 답변하는 동안에는 끈 것을 해제하지 않는다. */
  observe(answering: () => boolean): () => void {
    this.answering.add(answering)
    return () => void this.answering.delete(answering)
  }

  /** 등록과 연결을 시작한다. 열어 보기만 한 폴더에서는 부르지 않는다. */
  activate(): void {
    if (this.active) return
    this.active = true
    void this.reconcile()
  }

  /** 켜고 끈 값이나 설정이 바뀌었다. 늘 나중 것 하나만 기다린다. */
  async reconcile(): Promise<void> {
    if (!this.active) return
    this.updating?.abort()
    const own = (this.updating = new AbortController())
    const stop = AbortSignal.any([this.end, own.signal, AbortSignal.timeout(LIMIT_MS)])
    const done = this.apply(() => false, stop).catch(() => undefined)
    this.updated = done.then(() => (own.signal.aborted ? this.updated : undefined))
    await this.updated
  }

  async submit<T>(
    signal: AbortSignal,
    dispatch: (excluded: readonly string[]) => Promise<T>,
    mentioned: readonly string[]
  ): Promise<T> {
    this.active = true
    const stop = AbortSignal.any([signal, this.end])
    const needed = (name: string): boolean => {
      const references = this.references()
      const names = mentioned.map((id) => references[id] ?? id)
      return names.includes(name) || this.wanted.get(name)?.required === true
    }
    let excluded: string[]
    try {
      if (!(await this.attempt(needed, stop))) await this.attempt(needed, stop)
      excluded = [...this.servers.values()]
        .filter(({ name, status, attempt }) =>
          this.isOn(name)
            ? needed(name) && status !== 'connected'
            : status !== 'disabled' || attempt?.ended === false
        )
        .map(({ name }) => name)
    } catch {
      stop.throwIfAborted()
      // 상태를 모른다. MCP 없이 답한다.
      excluded = this.knownServers()
    }
    return dispatch(excluded)
  }

  /**
   * 등록하고 연결을 시작한다. `needed`인 것은 연결되거나 실패할 때까지 기다린다.
   * 그 가운데 서버가 해 보지 않았거나 고치기 전의 정의로 한 것이 있으면 거짓이다.
   */
  private async attempt(needed: (name: string) => boolean, stop: AbortSignal): Promise<boolean> {
    // 늦게 실패한 것을 다시 연결하면 서버가 질문마다 2초를 기다린다
    await this.apply((name, { slow }) => !slow || needed(name), stop, LOOK_MS)
    const waited = [...this.servers.values()].filter(({ name }) => this.isOn(name) && needed(name))
    await untilAborted(Promise.all(waited.map(({ attempt }) => attempt?.done.promise)), stop)
    return waited.every(({ name, status, attempt, config }) => {
      const want = this.wanted.get(name)
      if (want && !isDeepStrictEqual(config, off(want.config))) return false
      return status === 'connected' || attempt
    })
  }

  references(): Record<string, string> {
    return Object.fromEntries(
      [...this.wanted].flatMap(([alias, { enabled, managed }]) =>
        enabled && managed ? [[managed.mentionId, alias]] : []
      )
    )
  }

  knownServers(): string[] {
    return [...this.servers.keys()]
  }

  async read(signal: AbortSignal, refresh = false): Promise<NativeResource[]> {
    if (!this.active) return []
    const stop = AbortSignal.any([signal, this.end, AbortSignal.timeout(LIMIT_MS)])
    await (refresh ? this.apply(() => true, stop) : untilAborted(this.updated, stop))
    await this.list(stop)
    return [...this.wanted].map(([name, { enabled, restricted, managed }]): NativeResource => {
      const { status, attempt } = this.servers.get(name) ?? {}
      const connecting = enabled && attempt?.ended === false
      const reason = restricted ? RESTRICTED : !status ? UNREGISTERED : undefined
      return {
        id: name,
        name: managed?.name ?? name,
        kind: 'mcp',
        status: connecting ? 'pending' : STATUSES[status ?? 'disabled'],
        enabled,
        selected: enabled,
        canToggle: false,
        ...(reason ? { controlReason: reason } : {}),
        ...(managed
          ? {
              origin: 'orcinus-orca' as const,
              managedSource: { kind: managed.kind, sourceId: managed.sourceId },
              mentionId: managed.mentionId,
              canOpen: false
            }
          : {})
      }
    })
  }

  /** 끄거나 고친 것 가운데 답변이 끝나기를 기다리는 것이 있는지 */
  async pending(signal = this.end): Promise<boolean> {
    if (!this.active) return false
    await this.list(AbortSignal.any([signal, this.end]))
    return (
      this.managed?.stale === true ||
      [...this.wanted].some(([name, { enabled, required }]) => {
        const status = this.servers.get(name)?.status ?? 'disabled'
        return enabled ? required && status !== 'connected' : status !== 'disabled'
      })
    )
  }

  private get idle(): boolean {
    return ![...this.answering].some((answering) => answering())
  }

  private isOn(name: string): boolean {
    return this.wanted.get(name)?.enabled === true
  }

  /**
   * 설정과 상태를 새로 물어 다른 것만 고친다. 끄고 지우는 것은 `patience`까지만 기다린다.
   * 다 끄기 전에 보낸 질문에서는 그것을 막는다.
   */
  private async apply(retry: Retry, stop: AbortSignal, patience = LIMIT_MS): Promise<void> {
    if (this.idle && this.managed) await untilAborted(this.managed.refresh(), stop)
    await this.define(stop)
    await this.list(stop)
    for (const server of this.servers.values())
      if (server.attempt?.ended && retry(server.name, server.attempt)) server.attempt = undefined
    const change = this.change()
    try {
      await untilAborted(change.started, stop)
      await untilAborted(Promise.race([change.done, pause(patience)]), stop)
    } finally {
      change.left.resolve()
    }
  }

  private async define(stop: AbortSignal): Promise<void> {
    const { client, control, policy } = this.deps
    const asked = ++this.turn
    const entries = await client.config.get(this.location, { signal: stop })
    if (asked < this.defined) return
    this.defined = asked
    const { all, shared } = openCodeMcpDefinitions(entries, policy)
    const choices = control?.global('opencode') ?? {}
    const wanted = new Map<string, OpenCodeWantedMcp>()
    for (const [name, config] of all) {
      const common = shared.get(name)
      // 전역에 없으면 `undefined`
      const same = common && isDeepStrictEqual(off(common), off(config))
      const choice = same ? choices[`mcp:${name}`] : undefined
      wanted.set(name, {
        config,
        enabled: choice ?? !config.disabled,
        required: choice === true,
        restricted: same === false
      })
    }
    for (const [alias, value] of this.managed?.wanted(all.keys()) ?? []) wanted.set(alias, value)
    this.wanted = wanted
    for (const name of wanted.keys())
      if (!this.servers.has(name)) this.servers.set(name, { name, at: 0 })
  }

  private async list(stop: AbortSignal): Promise<void> {
    const asked = ++this.turn
    const { data } = await this.deps.client.mcp.list(this.location, { signal: stop })
    const statuses = new Map(data.map(({ name, status }) => [name, status.status]))
    for (const server of this.servers.values())
      if (server.at < asked) this.learn(server, statuses.get(server.name), asked)
  }

  /**
   * 앞의 고치기가 끝난 뒤에 한다. 앞의 것이 답을 받지 못하고 있으면 끊고 나머지까지 한다.
   * 끊어도 서버는 받은 것을 처리하고, 같은 것을 다시 보내도 결과가 같다.
   */
  private change(): Change {
    const ahead = this.last
    const takeOver = (): void => ahead?.cut.abort()
    const timer = setTimeout(takeOver, LOOK_MS)
    void ahead?.left.promise.then(takeOver)
    const cut = new AbortController()
    const signal = AbortSignal.any([this.end, cut.signal])
    // 하나가 실패해도 다른 것은 계속한다. 상태 목록에 그대로 보이고, 끄지 못한 것은 이번 질문에서 뺀다
    const fitAll = async (on: boolean): Promise<void> => {
      for (const server of [...this.servers.values()])
        if (this.isOn(server.name) === on && !signal.aborted)
          await this.fit(server, signal).catch(() => undefined)
    }
    const started = this.line.then(() => {
      clearTimeout(timer)
      return fitAll(true)
    })
    // 켜는 것은 끄는 것을 기다리지 않는다. 끄라는 신호를 듣지 않는 MCP는 몇 초가 걸린다
    const done = (this.line = Promise.all([started, this.line.then(() => fitAll(false))]))
    return (this.last = {
      cut,
      left: Promise.withResolvers(),
      started: started.then(() => (cut.signal.aborted ? this.last!.started : undefined)),
      done: done.then(() => (cut.signal.aborted ? this.last!.done : undefined))
    })
  }

  /** MCP 하나를 원하는 상태에 맞춘다. */
  private async fit(server: Registration, signal: AbortSignal): Promise<void> {
    const { mcp } = this.deps.client.experimental
    const { name, attempt } = server
    if (attempt?.ended === false) return void (attempt.again = true)
    const target = { ...this.location, server: name }
    const want = this.wanted.get(name)
    if (!want) {
      if (server.status) await mcp.remove(target, { signal })
      this.servers.delete(name)
      // 지우는 사이에 다시 적었으면 그것을 본 고치기가 뒤에서 등록한다
      if (this.wanted.has(name)) this.servers.set(name, { name, at: 0 })
      return
    }
    const config = off(want.config)
    // 서버가 폴더를 닫았다 열면 등록한 것이 없어진다
    if (!server.status || !isDeepStrictEqual(server.config, config)) {
      server.config = undefined
      await mcp.add({ ...target, config }, { signal })
      server.config = config
      this.stopped(server)
    }
    if (want.enabled) {
      if (server.status !== 'connected' && !server.attempt) await this.connect(server, signal)
    } else if (server.status !== 'disabled' && this.idle) {
      await mcp.disconnect(target, { signal })
      this.stopped(server)
    }
  }

  /** 등록하거나 해제한 뒤에는 늘 꺼져 있다. 앞의 연결은 없던 것이 된다. */
  private stopped(server: Registration): void {
    this.learn(server, 'disabled', ++this.turn)
    server.attempt = undefined
  }

  /**
   * 연결을 시작한다. 답은 연결이 끝나야 온다. 앱은 한 서버에 연결을 여섯 개까지만 이으므로, 서버가 받은 것을 확인하면 요청을 끊는다.
   * 끊어도 서버는 하던 연결을 계속한다.
   */
  private async connect(server: Registration, signal: AbortSignal): Promise<void> {
    const attempt = (server.attempt = attemptNow(false))
    server.at = ++this.turn
    const request = new AbortController()
    const limit = AbortSignal.any([signal, AbortSignal.timeout(LOOK_MS)])
    let answered = false
    void this.deps.client.experimental.mcp
      .connect(
        { ...this.location, server: server.name },
        { signal: AbortSignal.any([this.end, request.signal]) }
      )
      .then(() => this.news.resolve())
      .catch(() => undefined)
      .then(() => void (answered = true))
    for (let wait = 5; !limit.aborted; wait *= 2) {
      await this.list(limit).catch(() => undefined)
      if (answered || attempt.taken) break
      await untilAborted(pause(wait), limit).catch(() => undefined)
    }
    request.abort()
    if (!attempt.taken) {
      attempt.taken = true
      server.at = ++this.turn
      // 벌써 끝났다. 다른 연결을 보던 `watch`는 그 답을 이미 지나쳤을 수 있다
      if (answered) this.news.resolve()
    }
    void this.watch()
  }

  /** 연결이 끝날 때까지 상태를 읽는다. 바뀌었다는 알림이 오면 바로 읽는다. */
  private async watch(): Promise<void> {
    if (this.watching) return
    this.watching = true
    const connecting = ({ attempt }: Registration): boolean => attempt?.ended === false
    while (!this.end.aborted && [...this.servers.values()].some(connecting)) {
      await Promise.race([this.news.promise, pause(LOOK_MS)])
      this.news = Promise.withResolvers()
      const limit = AbortSignal.any([this.end, AbortSignal.timeout(LIMIT_MS)])
      await this.list(limit).catch(() => undefined)
    }
    this.watching = false
  }

  /** `at`번째 차례에 안 상태 */
  private learn(server: Registration, status: Status | undefined, at: number): void {
    Object.assign(server, { status, at })
    const { attempt } = server
    const live = attempt?.ended === false
    if (live && (status === 'pending' || status === 'connected')) attempt.taken = true
    if (status === 'pending') {
      // 앱이 시작한 줄 모르는 연결이거나, 답을 기다리지 않은 해제다
      if (!live) server.attempt = attemptNow(true)
      void this.watch()
    } else if (live && attempt.taken) {
      attempt.ended = true
      attempt.slow = performance.now() - attempt.started > HELD_MS
      // 서버가 해 보지 않았으면 없던 것이 된다
      if (!status || status === 'disabled') server.attempt = undefined
      attempt.done.resolve()
      this.report(server)
      if (attempt.again) void this.reconcile()
    }
  }

  /** 앱이 관리하는 MCP가 연결되지 않으면 한 번 알린다. */
  private report({ name, status }: Registration): void {
    const managed = this.wanted.get(name)?.managed
    const key = `${this.managed?.version}:${name}:${status}`
    const { reported } = this.deps
    if (!managed || (status !== 'failed' && status !== 'needs_auth') || reported.has(key)) return
    reported.add(key)
    reportError({
      event: 'managed-mcp.connection.failed',
      scope: 'engine',
      title: 'engineInternal',
      level: 'warn',
      detail: '일부 MCP 연결을 완료하지 못했습니다. 플러그인 설정을 확인해 주세요.',
      data: { sourceId: managed.sourceId }
    })
  }
}

const RESTRICTED = '이 세션에서 전역 MCP와 같은 서버인지 확인할 수 없습니다.'
const UNREGISTERED = '이 세션에 등록되지 않은 MCP입니다.'
const STATUSES: Record<Status, NativeResource['status']> = {
  connected: 'connected',
  pending: 'pending',
  disabled: 'disabled',
  failed: 'failed',
  needs_auth: 'needs-auth'
}

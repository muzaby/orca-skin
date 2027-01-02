import { isDeepStrictEqual } from 'node:util'
import type { ExtensionControl } from '../../../../node/adapters/common/extension-control'
import type {
  ManagedMcpIdentity,
  ManagedMcpRuntime
} from '../../../../node/adapters/common/managed-mcp'
import { reportError } from '../../../../node/infra/error-report'
import type { NativeResource } from '../../../../shared/native-resources'
import type { OpenCodeMcp } from './channel'
import type { OpenCodeClient } from './client'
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

interface Attempt {
  pending: boolean
  task: Promise<void>
  /** 서버가 질문을 잡아 두는 시간(2초)을 넘겼다. */
  slow?: boolean
  /** 연결하는 동안 바뀐 것이 있다. 서버는 그 시도가 끝나야 같은 이름의 다른 요청을 받는다. */
  again?: boolean
}
/** 실패한 연결을 다시 시도할지 */
type Retry = (name: string, attempt: Attempt) => boolean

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

const off = (config: OpenCodeMcpConfig): OpenCodeMcpConfig => ({ ...config, disabled: true })

/**
 * 폴더 하나의 MCP. 설정에 적힌 것과 앱이 관리하는 것을 모두 꺼진 채로 등록하고, 켠 것만 연결한다.
 * 서버가 스스로 등록하게 두면 폴더를 열기만 해도 모두 연결한다.
 */
export class OpenCodeFolderMcp implements OpenCodeMcp {
  private active = false
  private wanted = new Map<string, OpenCodeWantedMcp>()
  /** 서버에 등록한 정의 */
  private readonly registered = new Map<string, OpenCodeMcpConfig>()
  private readonly attempts = new Map<string, Attempt>()
  private readonly answering = new Set<() => boolean>()
  private readonly managed?: OpenCodeManagedMcp
  private readonly location: { location: { directory: string } }
  private readonly unsubscribe: () => void
  private last: Promise<unknown> = Promise.resolve()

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
    const { directory, events, managed, control } = deps
    this.location = { location: { directory } }
    this.managed = managed && new OpenCodeManagedMcp(managed, control)
    const folder = openCodePathKey(directory)
    this.unsubscribe = events.subscribe(
      ({ type, location }) =>
        type === 'config.updated' && (!location || openCodePathKey(location.directory) === folder),
      () => void this.reconcile()
    )
    deps.signal.addEventListener('abort', () => this.close(), { once: true })
  }

  close(): void {
    this.unsubscribe()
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

  /** 켜고 끈 값이나 설정이 바뀌었다. */
  async reconcile(): Promise<void> {
    if (this.active) await this.apply(() => false).catch(() => undefined)
  }

  async submit<T>(
    signal: AbortSignal,
    dispatch: (excluded: readonly string[]) => Promise<T>,
    mentioned: readonly string[]
  ): Promise<T> {
    this.active = true
    const stop = AbortSignal.any([signal, this.deps.signal])
    const needed = (name: string): boolean => {
      const references = this.references()
      const names = mentioned.map((id) => references[id] ?? id)
      return names.includes(name) || this.wanted.get(name)?.required === true
    }
    let excluded: string[]
    try {
      // 늦게 실패한 것을 다시 연결하면 서버가 질문마다 2초를 기다린다
      const retry: Retry = (name, { slow }) => !slow || needed(name)
      await waitFor(this.apply(retry), stop)
      const attempts = [...this.attempts].filter(([name]) => needed(name))
      await waitFor(Promise.all(attempts.map(([, { task }]) => task)), stop)
      const statuses = await this.statuses()
      excluded = this.knownServers().filter((name) => {
        const status = statuses.get(name)
        return this.wanted.get(name)?.enabled
          ? needed(name) && status !== 'connected'
          : status !== 'disabled'
      })
    } catch {
      stop.throwIfAborted()
      // 상태를 모른다. MCP 없이 답한다.
      excluded = this.knownServers()
    }
    return dispatch(excluded)
  }

  references(): Record<string, string> {
    return Object.fromEntries(
      [...this.wanted].flatMap(([alias, { enabled, managed }]) =>
        enabled && managed ? [[managed.mentionId, alias]] : []
      )
    )
  }

  knownServers(): string[] {
    return [...new Set([...this.wanted.keys(), ...this.registered.keys()])]
  }

  async read(signal: AbortSignal, refresh = false): Promise<NativeResource[]> {
    if (!this.active) return []
    const stop = AbortSignal.any([signal, this.deps.signal])
    await waitFor(refresh ? this.apply(() => true) : this.last, stop)
    const statuses = await this.statuses()
    return [...this.wanted].map(([name, { enabled, restricted, managed }]): NativeResource => {
      const status = statuses.get(name)
      const connecting = enabled && this.attempts.get(name)?.pending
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
  async pending(): Promise<boolean> {
    if (!this.active) return false
    const statuses = await this.statuses()
    return (
      this.managed?.stale === true ||
      [...this.wanted].some(([name, { enabled, required }]) => {
        const status = statuses.get(name) ?? 'disabled'
        return enabled ? required && status !== 'connected' : status !== 'disabled'
      })
    )
  }

  /** 등록·해제는 폴더마다 하나씩 한다. 연결은 기다리지 않는다. */
  private apply(retry: Retry): Promise<void> {
    const next = this.last.then(() => this.converge(retry))
    this.last = next.catch(() => undefined)
    return next
  }

  private async converge(retry: Retry): Promise<void> {
    const idle = ![...this.answering].some((answering) => answering())
    if (idle) await this.managed?.refresh()
    this.wanted = await this.desired()
    const statuses = await this.statuses()
    const names = new Set([...this.registered.keys(), ...this.wanted.keys()])
    await Promise.all(
      [...names].map(async (name) => {
        const attempt = this.attempts.get(name)
        if (attempt?.pending) attempt.again = true
        else await this.fit(name, statuses.get(name), { idle, retry })
      })
    )
  }

  private async desired(): Promise<Map<string, OpenCodeWantedMcp>> {
    const { client, control, policy, signal } = this.deps
    const entries = await client.config.get(this.location, { signal })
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
    return wanted
  }

  /** MCP 하나를 원하는 상태에 맞춘다. 하나가 실패해도 다른 것은 계속한다. */
  private async fit(
    name: string,
    status: Status | undefined,
    { idle, retry }: { idle: boolean; retry: Retry }
  ): Promise<void> {
    const { mcp } = this.deps.client.experimental
    const server = { ...this.location, server: name }
    const options = { signal: this.deps.signal }
    const want = this.wanted.get(name)
    try {
      if (!want) {
        if (status) await mcp.remove(server, options)
        this.registered.delete(name)
        this.attempts.delete(name)
        return
      }
      const config = off(want.config)
      // 서버가 폴더를 닫았다 열면 등록한 것이 없어진다
      if (!status || !isDeepStrictEqual(this.registered.get(name), config)) {
        await mcp.add({ ...server, config }, options)
        this.registered.set(name, config)
        this.attempts.delete(name)
        status = 'disabled'
      }
      if (want.enabled) {
        const failed = this.attempts.get(name)
        if (status !== 'connected' && (!failed || retry(name, failed))) this.connect(name)
      } else if (status !== 'disabled' && idle) {
        await mcp.disconnect(server, options)
        this.attempts.delete(name)
      }
    } catch {
      // 상태 목록에 그대로 보이고, 끄지 못한 것은 이번 질문에서 뺀다
    }
  }

  private connect(name: string): void {
    const { client, signal } = this.deps
    const attempt: Attempt = { pending: true, task: Promise.resolve() }
    const started = performance.now()
    this.attempts.set(name, attempt)
    const connected = client.experimental.mcp.connect(
      { ...this.location, server: name },
      { signal }
    )
    // 결과는 상태 목록에 있다
    attempt.task = connected
      .catch(() => undefined)
      .then(() => {
        attempt.pending = false
        attempt.slow = performance.now() - started > HELD_MS
        if (attempt.again) void this.reconcile()
        return this.report(name)
      })
  }

  /** 앱이 관리하는 MCP가 연결되지 않으면 한 번 알린다. */
  private async report(name: string): Promise<void> {
    const managed = this.wanted.get(name)?.managed
    if (!managed || this.deps.signal.aborted) return
    const status = (await this.statuses().catch(() => undefined))?.get(name)
    const key = `${this.managed?.version}:${name}:${status}`
    const { reported } = this.deps
    if ((status !== 'failed' && status !== 'needs_auth') || reported.has(key)) return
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

  private async statuses(): Promise<Map<string, Status>> {
    const { client, signal } = this.deps
    const { data } = await client.mcp.list(this.location, { signal })
    return new Map(data.map(({ name, status }) => [name, status.status]))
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

/** 기다리기를 그만두어도 하던 작업은 멈추지 않는다. */
function waitFor<T>(task: Promise<T>, signal: AbortSignal): Promise<T> {
  task.catch(() => undefined)
  const cancelled = new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  return Promise.race([task, cancelled])
}

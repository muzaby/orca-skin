// 0371 — 실측한 OpenCode 2.x 서버의 입력 · 답변 · 알림 규칙을 흉내 낸다(규칙과 실측은 0371 plan §8 표 B).
// 실제 CLI로는 만들 수 없는 순서를 만드는 데 쓴다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { scaleMs } from '../../../../../scripts/test-time.mjs'
import type { OpenCodeClient, OpenCodeEvent } from './client'
import type { OpenCodeHubItem } from './event-hub'
import type { OpenCodeServers } from './server'

export const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
export async function until<T>(read: () => T | Promise<T>, what = ''): Promise<NonNullable<T>> {
  const deadline = Date.now() + scaleMs(15_000)
  for (;;) {
    const value = await read()
    if (value) return value as NonNullable<T>
    if (Date.now() > deadline) throw new Error(`제한 시간 안에 이루어지지 않았다: ${what}`)
    await pause(15)
  }
}

type Data = Record<string, unknown>
interface Input {
  id: string
  type: 'user' | 'synthetic'
  payload: { text: string; [key: string]: unknown }
  delivery: 'steer' | 'queue'
}
interface Session {
  id: string
  title?: string
  agent?: string
  model?: { id: string; providerID: string; variant?: string }
  inbox: Input[]
  messages: (Data & { id: string; type: string; time: { created: number } })[]
  running?: AbortController
  entries: Map<string, unknown>
}
export interface FakeJob {
  id: string
  kind: 'shell' | 'subagent'
  sessionID: string
  status: string
  [key: string]: unknown
}

/** 서버가 던지는 API 오류 */
export const refusal = (tag: string, fields: object = {}): Error =>
  Object.assign(new Error('secret-refusal'), { name: tag, _tag: tag, ...fields })
/** 연결을 잃은 오류 */
export const transport = (): Error =>
  Object.assign(new Error('Transport: secret-address'), {
    name: 'ClientError',
    reason: 'Transport'
  })

/** 답변 하나. 모델이 하는 일을 시험이 적는다. */
export interface FakeRun {
  readonly sessionID: string
  /** 이번에 들어간 입력의 글 */
  readonly texts: string[]
  readonly signal: AbortSignal
  text(text: string): void
  /** 도구를 부른다. 끝나면 `end`로 결과를 적는다. */
  tool(name: string, input: Data): { id: string; end(result: string, metadata?: Data): void }
  /** 승인을 묻고 답을 기다린다. */
  ask(action: string, callID?: string): Promise<string>
  /** 멈추면 거부하는 기다림 */
  until(work: Promise<unknown>): Promise<void>
}

export class FakeOpenCode {
  /** 받은 요청. `이름` 또는 `이름 입력의 핵심` */
  readonly calls: string[] = []
  readonly sessions = new Map<string, Session>()
  readonly jobs: FakeJob[] = []
  readonly permissions: (Data & { id: string; sessionID: string })[] = []
  readonly inputs: Data[] = []
  agents = [
    { id: 'build', mode: 'primary', hidden: false },
    { id: 'plan', mode: 'primary', hidden: false },
    { id: 'general', mode: 'subagent', hidden: false }
  ]
  models = [
    { providerID: 'mock', id: 'm1', variants: [] as { id: string }[] },
    { providerID: 'mock', id: 'm2', variants: [{ id: 'deep' }] }
  ]
  commands = [{ name: 'hey' }]
  skills = [{ id: 'skill-1', name: 'notes' }]
  /** `config.get`의 답. 앞선 문서가 이긴다. */
  documents: { path?: string; policies: { action: string; resource: string; effect: string }[] }[]
  /** 요청을 처리하기 앞. 기다리게 하거나 던진다. */
  before?: (name: string, input: Data) => Promise<void> | void
  /** 모델 */
  reply: (run: FakeRun) => Promise<void> | void = (run) => run.text('ok')
  /** 이벤트를 채널에 보내지 않는다. 풀면 놓쳤다는 알림(`resync`)이 간다. */
  private cut = false
  /** 서버가 끝나는 신호 */
  readonly end = new AbortController()
  released = 0
  acquired: Data[] = []
  private readonly listeners = new Set<{
    select(event: OpenCodeEvent): boolean
    receive(item: OpenCodeHubItem): void
  }>()
  private readonly answers = new Map<string, (decision: string) => void>()
  private clock = 0
  private count = 0

  constructor(
    readonly directory = '/work',
    /** 앱이 만든 정책 파일 */
    readonly policy = { path: '/data/policy.json', content: '{}' }
  ) {
    this.documents = this.deny()
  }

  /** 앱의 정책이 유효한 설정 */
  deny(): FakeOpenCode['documents'] {
    return [
      { path: this.policy.path, policies: [DENY] },
      { path: undefined, policies: [DENY] }
    ]
  }

  id(prefix: string): string {
    return `${prefix}_${++this.count}`
  }

  now(): number {
    return (this.clock = Math.max(Date.now(), this.clock) + 1)
  }

  emit(type: string, data: Data, created = this.now()): void {
    if (this.cut) return
    const event = {
      id: this.id('evt'),
      type,
      created,
      location: { directory: this.directory },
      data
    }
    for (const { select, receive } of [...this.listeners])
      if (select(event as unknown as OpenCodeEvent))
        receive({ type: 'event', event: event as unknown as OpenCodeEvent })
  }

  disconnect(): void {
    this.cut = true
  }

  reconnect(): void {
    this.cut = false
    for (const { receive } of [...this.listeners]) receive({ type: 'resync' })
  }

  /** 서버가 스스로 넣는 입력(하위 작업의 결과 따위) */
  synthetic(sessionID: string, text: string, metadata: Data = {}): void {
    this.accept(sessionID, { id: this.id('msg'), text, metadata, delivery: 'steer' }, 'synthetic')
  }

  job(job: FakeJob): void {
    const at = this.jobs.findIndex(({ id }) => id === job.id)
    if (at >= 0) this.jobs.splice(at, 1)
    if (job.status === 'running') this.jobs.push(job)
    this.emit('experimental.job.updated', { info: job })
  }

  /** 명령을 묻지 않고 실행하게 푼다. 앞선 문서가 이기므로 앱의 파일도 없앤다. */
  release(path = '/work/opencode.json'): void {
    this.documents = [{ path, policies: [{ ...DENY, effect: 'allow' }] }, this.documents.at(-1)!]
    this.emit('config.updated', {})
  }

  session(id = [...this.sessions.keys()][0]): Session {
    let session = this.sessions.get(id)
    if (!session)
      this.sessions.set(id, (session = { id, inbox: [], messages: [], entries: new Map() }))
    return session
  }

  private accept(sessionID: string, input: Data, type: Input['type'] = 'user'): void {
    const { id, delivery = 'queue', resume = true, ...payload } = input
    const session = this.session(sessionID)
    const item = { id, type, payload, delivery } as Input
    if (session.inbox.some((it) => it.id === id) || session.messages.some((it) => it.id === id))
      return
    session.inbox.push(item)
    this.emit('session.inbox.enqueued', {
      sessionID,
      inboxID: id,
      item: { type, payload, delivery }
    })
    if (resume && !session.running) void this.run(session)
  }

  private async run(session: Session): Promise<void> {
    const { id: sessionID } = session
    const abort = (session.running = new AbortController())
    const { signal } = abort
    this.emit('session.execution.started', { sessionID })
    let end: { type: string; data: Data; outcome: string; error?: unknown }
    try {
      if (session.agent && !this.agents.some(({ id }) => id === session.agent))
        throw { type: 'agent.not-found', message: 'secret-agent' }
      while (session.inbox.length) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        await Promise.race([
          this.before?.('deliver', {}),
          new Promise((resolve) => signal.addEventListener('abort', resolve))
        ])
        signal.throwIfAborted()
        const steered = session.inbox.filter(({ delivery }) => delivery === 'steer')
        const next = steered.length ? steered : session.inbox.slice(0, 1)
        for (const item of next) {
          session.inbox.splice(session.inbox.indexOf(item), 1)
          const created = this.now()
          session.messages.push({
            id: item.id,
            type: item.type,
            ...item.payload,
            time: { created }
          })
          this.emit('session.inbox.delivered', { sessionID, inboxID: item.id }, created)
        }
        if (next.length) await this.step(session, next, signal)
        signal.throwIfAborted()
      }
      end = { type: 'succeeded', data: {}, outcome: 'succeeded' }
    } catch (error) {
      end = signal.aborted
        ? { type: 'interrupted', data: { reason: 'user' }, outcome: 'interrupted' }
        : { type: 'failed', data: { error }, outcome: 'failed', error }
    }
    session.running = undefined
    const created = this.now()
    const { outcome, error } = end
    session.messages.push({ id: this.id('msg'), type: 'idle', outcome, error, time: { created } })
    this.emit(`session.execution.${end.type}`, { sessionID, ...end.data }, created)
  }

  private async step(session: Session, next: Input[], signal: AbortSignal): Promise<void> {
    const { id: sessionID } = session
    const messageID = this.id('msg')
    const content: Data[] = []
    const message = {
      id: messageID,
      type: 'assistant',
      agent: 'build',
      model: session.model ?? { providerID: 'mock', id: 'm1' },
      content,
      time: { created: this.now() }
    }
    session.messages.push(message)
    const about = { sessionID, assistantMessageID: messageID }
    this.emit('session.step.started', { ...about, model: message.model, agent: 'build' })
    const texts = (): number => content.filter(({ type }) => type === 'text').length
    await this.reply({
      sessionID,
      texts: next.map(({ payload }) => payload.text),
      signal,
      text: (text) => {
        const ordinal = texts()
        content.push({ type: 'text', text })
        this.emit('session.text.started', { ...about, ordinal })
        this.emit('session.text.delta', { ...about, ordinal, delta: text })
        this.emit('session.text.ended', { ...about, ordinal, text })
      },
      tool: (name, input) => {
        const id = this.id('call')
        const state: Data = { status: 'running', input }
        content.push({
          type: 'tool',
          id,
          name,
          state,
          time: { created: this.now(), ran: this.now() }
        })
        this.emit('session.tool.input.started', { ...about, id, name })
        this.emit('session.tool.called', { ...about, id, input })
        return {
          id,
          end: (result, metadata) => {
            const output = [{ type: 'text', text: result }]
            Object.assign(state, { status: 'completed', content: output, metadata })
            if (metadata) this.emit('session.tool.progress', { ...about, id, metadata })
            this.emit('session.tool.success', { ...about, id, content: output, metadata })
          }
        }
      },
      ask: (action, callID) => {
        const id = this.id('per')
        const request = {
          id,
          sessionID,
          action,
          resources: ['*'],
          source: { type: 'tool', messageID, id: callID }
        }
        this.permissions.push(request)
        const answered = new Promise<string>((resolve, reject) => {
          this.answers.set(id, resolve)
          signal.addEventListener('abort', () => {
            this.settle(id, 'reject')
            reject(signal.reason)
          })
        })
        this.emit('permission.asked', request)
        return answered
      },
      until: (work) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
          work.then(() => resolve(), reject)
        })
    })
    Object.assign(message, { finish: 'stop', cost: 0, tokens: TOKENS })
    this.emit('session.step.ended', { ...about, finish: 'stop', cost: 0, tokens: TOKENS })
  }

  private settle(id: string, reply: string): void {
    const at = this.permissions.findIndex((request) => request.id === id)
    if (at < 0) return
    const [{ sessionID }] = this.permissions.splice(at, 1)
    this.emit('permission.replied', { sessionID, requestID: id, reply })
    this.answers.get(id)?.(reply)
  }

  private interrupt(sessionID: string): { interrupted: boolean } {
    const { running } = this.session(sessionID)
    running?.abort(new Error('interrupted'))
    return { interrupted: running !== undefined }
  }

  readonly client: OpenCodeClient = ((): OpenCodeClient => {
    const api =
      <T>(name: string, run: (input: Data) => T, key?: string) =>
      async (input: Data = {}, options?: { signal?: AbortSignal }): Promise<T> => {
        this.calls.push(key ? `${name} ${String(input[key])}` : name)
        this.inputs.push({ name, ...input })
        const before = Promise.resolve(this.before?.(name, input))
        await before
        await new Promise((resolve) => setTimeout(resolve, 0))
        options?.signal?.throwIfAborted()
        if (this.end.signal.aborted) throw transport()
        return structuredClone(run(input)) as T
      }
    const listed = (data: unknown): Data => ({ location: { directory: this.directory }, data })
    const cancel = (input: Data): void => {
      const { inbox } = this.session(input.sessionID as string)
      const at = inbox.findIndex(({ id }) => id === input.inboxID)
      if (at < 0) return
      inbox.splice(at, 1)
      this.emit('session.inbox.cancelled', { sessionID: input.sessionID, inboxID: input.inboxID })
    }
    const page = (input: Data): Data => {
      const { messages } = this.session(input.sessionID as string)
      return { data: [...messages].reverse(), cursor: { next: null } }
    }
    return {
      agent: { list: api('agent.list', () => listed(this.agents)) },
      model: {
        list: api('model.list', () => listed(this.models)),
        default: api('model.default', () => listed(this.models[0]))
      },
      command: { list: api('command.list', () => listed(this.commands)) },
      skill: { list: api('skill.list', () => listed(this.skills)) },
      config: {
        get: api('config.get', () =>
          this.documents.map(({ path, policies }) => ({
            type: 'document',
            path,
            info: { policies }
          }))
        )
      },
      message: { list: api('message.list', page) },
      permission: {
        list: api('permission.list', ({ sessionID }) =>
          this.permissions.filter((request) => request.sessionID === sessionID)
        ),
        reply: api(
          'permission.reply',
          ({ requestID, decision, message }) => {
            if (!this.permissions.some(({ id }) => id === requestID))
              throw refusal('PermissionNotFoundError')
            const { sessionID } = this.permissions.find(({ id }) => id === requestID)!
            this.settle(requestID as string, decision as string)
            // 이유 없이 거부하면 답변이 멈춘다
            if (decision === 'reject' && !message) this.interrupt(sessionID)
          },
          'decision'
        )
      },
      shell: { output: api('shell.output', () => ({ data: { output: '', cursor: 0, size: 0 } })) },
      session: {
        create: api('session.create', ({ title, agent, model }) => {
          const session = this.session(this.id('ses'))
          return Object.assign(session, { title, agent, model }) && { id: session.id }
        }),
        get: api('session.get', ({ sessionID }) => {
          const { id, title, agent, model } = this.session(sessionID as string)
          return { id, title, agent, model }
        }),
        remove: api(
          'session.remove',
          ({ sessionID }) => void this.sessions.delete(String(sessionID))
        ),
        generate: api('session.generate', () => ({ text: 'generated' })),
        switchAgent: api(
          'session.switchAgent',
          ({ sessionID, agent }) =>
            void (this.session(sessionID as string).agent = agent as string),
          'agent'
        ),
        switchModel: api('session.switchModel', ({ sessionID, model }) => {
          this.session(sessionID as string).model = model as Session['model']
        }),
        prompt: api(
          'session.prompt',
          (input) => this.accept(input.sessionID as string, input),
          'text'
        ),
        synthetic: api(
          'session.synthetic',
          (input) => this.accept(input.sessionID as string, input, 'synthetic'),
          'text'
        ),
        command: api(
          'session.command',
          (input) => {
            const text = `COMMAND ${String(input.name)} ${String(input.text)}`
            this.accept(input.sessionID as string, { ...input, id: this.id('msg'), text })
          },
          'name'
        ),
        active: api('session.active', () =>
          Object.fromEntries(
            [...this.sessions.values()]
              .filter(({ running }) => running)
              .map(({ id }) => [id, { type: 'running' }])
          )
        ),
        interrupt: api(
          'session.interrupt',
          ({ sessionID }) => this.interrupt(String(sessionID)),
          'sessionID'
        ),
        inbox: {
          list: api('session.inbox.list', ({ sessionID }) =>
            this.session(sessionID as string).inbox.map(({ id, type, payload, delivery }) => ({
              id,
              type,
              payload,
              delivery
            }))
          ),
          cancel: api('session.inbox.cancel', cancel, 'inboxID')
        },
        form: {
          list: api('session.form.list', () => []),
          reply: api('session.form.reply', () => undefined),
          cancel: api('session.form.cancel', () => undefined)
        }
      },
      experimental: {
        job: {
          list: api('job.list', () => this.jobs),
          cancel: api(
            'job.cancel',
            ({ id }) => {
              const job = this.jobs.find((it) => it.id === id)
              if (!job) return
              if (job.kind === 'subagent') this.interrupt(job.childSessionID as string)
              this.job({ ...job, status: 'cancelled' })
              if (job.kind === 'subagent')
                this.synthetic(
                  job.sessionID,
                  '<background-result state="cancelled">x</background-result>',
                  {
                    childID: job.id,
                    state: 'cancelled'
                  }
                )
            },
            'id'
          )
        },
        session: {
          instructions: {
            entry: {
              put: api('instructions.put', ({ sessionID, key, value }) => {
                this.session(sessionID as string).entries.set(key as string, value)
              }),
              remove: api('instructions.remove', ({ sessionID, key }) => {
                this.session(sessionID as string).entries.delete(key as string)
              })
            }
          }
        }
      }
    } as unknown as OpenCodeClient
  })()

  /** `OpenCodeAdapter`에 넘기는 서버 관리자 */
  readonly servers = {
    cli: async () => ({ usable: true, path: '/bin/opencode', version: '2.6.7' }),
    executableIdentity: () => 'identity',
    acquire: async (input: Data & { onStarting?: () => void }) => {
      this.acquired.push(input)
      input.onStarting?.()
      await this.before?.('acquire', input)
      return {
        version: '2.6.7',
        client: this.client,
        events: {
          subscribe: (
            select: (event: OpenCodeEvent) => boolean,
            receive: (item: OpenCodeHubItem) => void
          ) => {
            const listener = { select, receive }
            this.listeners.add(listener)
            return () => void this.listeners.delete(listener)
          }
        },
        folders: {
          acquire: async () => ({
            directory: this.directory,
            ready: (signal?: AbortSignal) =>
              Promise.race([
                Promise.resolve(this.before?.('ready', {})),
                new Promise<void>((_, reject) =>
                  signal?.addEventListener('abort', () => reject(signal.reason))
                )
              ]),
            release: () => this.calls.push('folder.release')
          })
        },
        policy: this.policy,
        signal: this.end.signal,
        release: () => {
          this.released++
          this.calls.push('server.release')
        }
      }
    },
    retireAll: () => void this.calls.push('retireAll'),
    close: async () => {
      this.calls.push('servers.close')
      await this.before?.('servers.close', {})
    }
  } as unknown as OpenCodeServers

  /** 서버가 갑자기 끝난다. */
  crash(): void {
    this.cut = true
    for (const session of this.sessions.values()) session.running = undefined
    this.end.abort(new Error('OpenCode 서버가 끝났습니다.'))
  }
}

const DENY = { action: 'experimental.tool.auto', resource: '*', effect: 'deny' }
const TOKENS = { input: 10, output: 5, reasoning: 0, cache: { read: 2, write: 1 } }

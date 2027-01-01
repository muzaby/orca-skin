import type { AcpContentBlock, AcpStopReason } from '../../../../shared/acp/v2'
import type { BackgroundFact } from '../../../../shared/background-task'
import type { ApprovalResolution, ClassifiedError, PermissionAction } from '../../../../shared/ipc'
import { withReceivedInputFormat } from '../../../shared/received-input'
import {
  ACP_INTERNAL_ERROR,
  ACP_REQUEST_CANCELLED,
  acpPromptUnsentError,
  type AcpLifecycleSignal
} from '../../common/acp-port'
import type { HarnessEvent } from '../../common/harness-event'
import { OpenCodeApprovals, type OpenCodeForm, type OpenCodePermission } from './approval'
import { OpenCodeBackground, type OpenCodeJob } from './background'
import type { OpenCodeClient, OpenCodeEvent } from './client'
import { classifyOpenCodeError, OpenCodeChannelError, openCodeErrorTag } from './errors'
import type { OpenCodeEventHub, OpenCodeHubItem } from './event-hub'
import { OpenCodeAnswer, type OpenCodeEventOf, type OpenCodeToolCall } from './events'
import type { OpenCodePolicyGuard } from './policy'
import { openCodePathKey } from './server-profile'
import type { OpenCodeMessage } from './text-feed'

type Failure = OpenCodeEventOf<'session.execution.failed'>['data']['error']
type InboxItem = OpenCodeEventOf<'session.inbox.enqueued'>['data']['item']
type Synthetic = Extract<InboxItem, { type: 'synthetic' }>['payload']

/** 답변 하나의 끝. `at`은 서버의 시각이고, 다시 읽은 `idle` 메시지와 이벤트가 같은 값을 갖는다. */
interface End {
  at: number
  outcome: 'succeeded' | 'failed' | 'interrupted'
  error?: Failure
  /** 이벤트에만 있다. */
  reason?: string
}

/** 세션 하나에서 지금 도는 답변 */
interface Track {
  readonly sessionID: string
  /** 마지막으로 다룬 답변이 끝난 때. 지금 답변은 그 뒤의 메시지다. */
  since: number
  running: boolean
  answer: OpenCodeAnswer
  /** 하위 작업이면 그것을 띄운 도구 호출 */
  runId?: string
  /** 다시 읽어 보니 답변이 이미 끝났다. */
  ended?: End
}

/** 서버에 넘기는 입력 */
export interface OpenCodeInput {
  /** 슬래시 명령에는 없다. 서버가 만든다. */
  id?: string
  /** 화면에 보일 내용. 없으면 답변에 들어가도 알리지 않는다. */
  content?: AcpContentBlock[]
  send(signal: AbortSignal, resume?: boolean): Promise<unknown>
}

interface Handed extends OpenCodeInput {
  readonly result: PromiseWithResolvers<string>
  /** 서버가 받으면 풀린다. */
  sent?: Promise<unknown>
  /** 서버의 대기 목록에 있다. */
  waiting?: boolean
  moving?: string /** 뺐다가 다시 넣는 중인 번호. 그 번호의 취소 알림을 한 번 넘긴다. */
  reason?: unknown /** 돌려주는 이유. 없으면 사용자가 멈춘 것이다. */
  /** 번호를 서버가 붙였다. 다시 넣기 전에 비운다. */
  generated?: boolean
}

export interface OpenCodeSessionDeps {
  client: OpenCodeClient
  events: Pick<OpenCodeEventHub, 'subscribe'>
  directory: string
  sessionID: string
  generation: string
  /** 서버를 띄운 때. 그보다 먼저 시작한 작업은 앞 서버가 비정상 종료하며 남긴 기록이라 멈출 수도 지울 수도 없다. */
  started: number
  /** 서버가 끝나면 풀린다. */
  signal: AbortSignal
  /** 앱에 알린다. 백그라운드 사실은 함께 온 내용의 것이다. */
  send(output: {
    facts?: BackgroundFact[]
    events?: HarnessEvent[]
    signals?: AcpLifecycleSignal[]
  }): void
  ask(
    action: PermissionAction,
    target: { child?: string; toolCallId?: string },
    signal: AbortSignal
  ): Promise<ApprovalResolution>
  autoApprove(): boolean
  excluded(action: string): boolean
  /** 답변이 도는 동안 승인 요청을 닫는 바깥 신호 */
  approvalSignal(): AbortSignal | undefined
  policy: OpenCodePolicyGuard
  contextWindow(model: string): number
  retrying(attempt: number): void
  /** 답변이 끝났다. */
  ended(): void
  /** 세션을 더 쓸 수 없다. 답변 중이었으면 그 실패는 이미 알렸다. */
  failed(): void
}

const INSTRUCTIONS = 'orcinus-orca'
const PAGE = 200
const SETTLE_MS = 5_000
/** 대화가 쉬는지 다시 물을 때까지 처음 기다리는 시간 */
const TIDY_MS = 50

const STOP_REASONS: Record<string, AcpStopReason> = {
  length: 'max_tokens',
  'output-limit': 'max_tokens',
  'content-filter': 'refusal',
  'provider.content-filter': 'refusal'
}

/**
 * 서버의 세션 하나. 이벤트를 온 순서대로 다루고, 넘긴 입력이 어떻게 됐는지 끝까지 본다.
 * 연결이 끊겼다 이어지면 서버에서 다시 읽어 빠진 것을 채운다.
 */
export class OpenCodeSession {
  private readonly root: Track
  private readonly children = new Map<string, Track>()
  /** 이 대화와 그 하위 작업의 세션. 모두 멈출 때 이것을 멈춘다. */
  private readonly own = new Set<string>()
  private readonly queue: OpenCodeHubItem[] = []
  private busy = false
  /** 더는 앱에 알리지 않는다. */
  private readonly ending = new AbortController()
  private readonly handed = new Set<Handed>()
  /** 빼기가 끝나 앞 입력 차례를 기다리는 입력 */
  private readonly ready = new Set<Handed>()
  private resending?: Promise<void>
  /** 서버가 스스로 넣었고 아직 답변에 들어가지 않은 입력 */
  private readonly received = new Map<string, Synthetic>()
  /** 멈춤 전에 도착해 다음 질문 전까지 서버가 답하지 않는 결과 */
  private readonly paused = new Set<string>()
  /** 지금 답변에 들어간 입력과 요약(시작한 때). 다시 읽으면 또 나온다. */
  private readonly delivered = new Set<string | number>()
  /** 하는 중인 요약을 시작한 때. 끝났다는 이벤트에는 메시지 번호가 없다. */
  private compacting = 0
  /** 지금 답변에 마지막으로 들어간 앱의 입력 */
  private prompted?: string
  private answering = false
  private overflow = false
  private stopping?: Promise<void>
  /** 답변을 앱이 멈춘 이유. 사용자가 멈춘 것이 아니다. */
  private halted?: Error
  private checking?: Promise<void>
  private approving = new AbortController()
  private readonly preparing = new Set<AbortController>()
  /** 넘기는 중인 묶음의 수. 준비를 시작할 때부터 서버가 모두 받을 때까지다. */
  private handovers = 0
  /** 대화가 쉬는지 물은 횟수. 물은 뒤에 다시 물었으면 앞의 답은 쓰지 않는다. */
  private asked = 0
  private placed = false
  /** `policy.restore()`가 성공한 횟수. `recheck`가 묻는 사이에 되돌렸으면 멈추지 않는다. */
  private restored = 0
  private clearing?: Promise<unknown>
  private readonly approvals: OpenCodeApprovals
  private readonly background: OpenCodeBackground
  private readonly unsubscribe: () => void

  constructor(private readonly deps: OpenCodeSessionDeps) {
    const { client, events, directory, sessionID, generation, signal } = deps
    this.root = this.track(sessionID, Date.now())
    this.background = new OpenCodeBackground({
      sessionId: sessionID,
      generation,
      output: async (input) => (await client.shell.output(input, { signal })).data,
      emit: (facts) => deps.send({ facts })
    })
    this.approvals = new OpenCodeApprovals({
      client,
      ask: (action, { sessionID, callID }, signal) => {
        const child = this.children.get(sessionID)
        const target = child
          ? { child: child.runId, toolCallId: callID && `${sessionID}:${callID}` }
          : { toolCallId: callID }
        return deps.ask(action, target, signal)
      },
      signals: (id) => {
        const outer = deps.approvalSignal()
        const answer = [this.approving.signal, ...(outer ? [outer] : [])]
        return [signal, this.ending.signal, ...(id === sessionID ? answer : [])]
      },
      autoApprove: () => deps.autoApprove(),
      excluded: (action) => deps.excluded(action),
      failed: (error) => this.fail(error)
    })
    const folder = openCodePathKey(directory)
    this.unsubscribe = events.subscribe(
      ({ type, location }) =>
        type !== 'config.updated' || !location || openCodePathKey(location.directory) === folder,
      (item) => {
        this.queue.push(item)
        this.pump()
      }
    )
  }

  /** 쓰던 대화를 연다. 앞서 비정상 종료하며 남긴 입력은 버린다. 두면 다음 질문보다 먼저 답한다. */
  resume(): Promise<void> {
    // 그때의 지시문도 남아 있을 수 있다
    this.placed = true
    return this.settle(true).catch((error) => this.reject(error))
  }

  /**
   * 입력을 차례로 넘긴다. 서버가 모두 받으면 풀리고, `delivered`는 답변에 모두 들어가면 풀린다.
   * 들어가기 전에 멈추거나 서버가 거절하면 `retry`로 거부한다. 앱은 그 입력을 입력란에 돌려준다.
   * 넘긴 뒤 연결을 잃으면 답했는지 알 수 없어 `failed`로 거부한다. 앱은 다시 보내지 않는다.
   * `handing`은 넘기기 바로 앞에서 부른다. 거짓이면 이미 취소된 입력이다.
   */
  async hand(
    inputs: OpenCodeInput[],
    instructions: string,
    options: { signal: AbortSignal; handing(): boolean }
  ): Promise<{ delivered: Promise<string[]> }> {
    this.handovers += 1
    try {
      return await this.handOver(inputs, instructions, options)
    } finally {
      this.handovers -= 1
      this.tidy()
    }
  }

  private async handOver(
    inputs: OpenCodeInput[],
    instructions: string,
    { signal, handing }: { signal: AbortSignal; handing(): boolean }
  ): Promise<{ delivered: Promise<string[]> }> {
    try {
      await this.stopping
      await this.checking
      await this.prepare(instructions, signal)
      // 멈춤이 늦게 도착해도 넘기기 전에 한 번 더 본다.
      if (!handing()) throw stopped()
    } catch (error) {
      throw this.unsent(error)
    }
    const results: Promise<string>[] = []
    for (const input of inputs) {
      const handed: Handed = {
        ...input,
        generated: !input.id,
        result: Promise.withResolvers<string>()
      }
      const { promise } = handed.result
      promise.catch(() => undefined)
      results.push(promise)
      this.handed.add(handed)
      if (this.stopping || this.halted || this.closed) {
        this.giveBack(handed)
        break
      }
      handed.sent = this.transmit(input)
      try {
        await handed.sent
      } catch (error) {
        // 서버가 거절했으면 받지 않은 것이 분명하다. 그 밖에는 받았는지 알 수 없다.
        if (openCodeErrorTag(error)) this.withdraw(error)
        else this.fail(error)
        this.giveBack(handed)
        break
      }
    }
    // 하나가 거절돼도 나머지를 서버에서 뺀 뒤에 알린다. 남겨 두면 다음 질문과 함께 답한다.
    return { delivered: settled(Promise.allSettled(results).then(() => Promise.all(results))) }
  }

  /** 답변을 멈춘다. 하위 작업은 계속 돈다. */
  stop(): Promise<void> {
    for (const prep of this.preparing) prep.abort(stopped())
    if (!this.root.running && !this.handed.size) return Promise.resolve()
    this.approving.abort()
    this.stopping ??= this.settle(false)
      .catch((error) => this.fail(error))
      .finally(() => {
        this.stopping = undefined
        this.approving = new AbortController()
      })
    this.giveBackReady()
    return this.stopping
  }

  /** 멈추는 중이면 다 멈출 때까지 기다린다. */
  async stopped(): Promise<void> {
    await this.stopping
  }

  /** 하위 작업 하나를 그것이 시작한 명령까지 멈춘다.
   * 답변과 다른 하위 작업은 그대로 둔다. */
  async stopChild(runId: string): Promise<void> {
    const child = [...this.children.values()].find((track) => track.runId === runId)
    if (!child) return
    const { sessionID } = child
    const { client } = this.deps
    await this.repeat(async (signal) => {
      const [active, jobs] = await Promise.all([
        client.session.active({ signal }),
        this.jobs(signal)
      ])
      const commands = jobs.filter((job) => job.sessionID === sessionID)
      const running = sessionID in active
      const stops = commands.map(({ id }) =>
        client.experimental.job.cancel({ id, quiet: true }, { signal })
      )
      // 명령이 나중에 끝나면 그 결과로 하위 작업이 다시 시작한다
      await Promise.allSettled(stops)
      if (running) await client.session.interrupt({ sessionID }, { signal })
      return running || commands.length > 0
    })
  }

  /** 하위 작업까지 멈추고 서버에 남은 것이 없는지 확인한 뒤 끝낸다. */
  async end(): Promise<void> {
    this.close(stopped())
    try {
      await this.settle(true)
      await Promise.all([this.clearing, this.clear()])
    } finally {
      this.unsubscribe()
    }
  }

  /** 채널을 더 쓸 수 없다. 답변 중이었으면 그 답변의 실패로 알린다. */
  fail(error: unknown): void {
    if (this.closed) return
    if (this.answering) this.failed(this.root.answer, classifyOpenCodeError(error))
    this.close(error)
    this.deps.failed()
  }

  private get closed(): boolean {
    return this.ending.signal.aborted
  }

  private close(error: unknown): void {
    this.ending.abort(error)
    this.background.close()
    for (const track of this.tracks()) track.answer.close()
    for (const { result } of this.handed) result.reject(unsent('failed', error))
  }

  /** 넘기지 않은 입력. 서버가 끝났으면 새 채널에서 다시 넘기고, 그 밖에는 사용자에게 돌려준다. */
  private unsent(error: unknown): unknown {
    return unsent(this.deps.signal.aborted ? 'restart' : 'retry', error)
  }

  private tracks(): Track[] {
    return [this.root, ...this.children.values()]
  }

  private track(sessionID: string, since: number, runId?: string): Track {
    this.own.add(sessionID)
    const track = { sessionID, since, runId, running: false } as Track
    track.answer = this.answer(track)
    return track
  }

  private answer(track: Track): OpenCodeAnswer {
    const { runId } = track
    const { deps } = this
    return new OpenCodeAnswer({
      sessionId: deps.sessionID,
      child: runId ? { sessionID: track.sessionID, runId } : undefined,
      read: () => this.read(track),
      emit: (event, call) => {
        deps.send({ facts: call ? this.background.tool(call, runId) : [], events: [event] })
      },
      progress: (call) => {
        this.adopt(call)
        deps.send({ facts: this.background.tool(call, runId) })
      },
      message: (message) => {
        if (track !== this.root) return
        if (message.type === 'user') {
          this.claim(message.id)
          this.enter(message.id)
        } else if (message.type === 'synthetic') this.enter(message.id, message)
        else if (message.type === 'compaction') {
          this.compacting = message.time.created
          if (message.status === 'completed') this.compacted(message.reason)
        }
      }
    })
  }

  /** 하위 작업을 띄운 도구 호출. 도는 하위 작업에 이어서 지시한 것이면 그 답변은 앞 호출의 것이다. */
  private adopt({ name, runId, startedAt, metadata }: OpenCodeToolCall): void {
    const { sessionID } = metadata
    if (name !== 'subagent' || typeof sessionID !== 'string') return
    const known = this.children.get(sessionID)
    if (!known) this.children.set(sessionID, this.track(sessionID, startedAt, runId))
    else if (!known.running) {
      known.runId = runId
      known.answer = this.answer(known)
    }
  }

  // ── 이벤트

  private pump(): void {
    while (!this.busy && !this.closed && this.queue.length) {
      // 다시 읽는 동안 온 이벤트는 그 뒤에 다뤄야 차례가 맞는다
      const reading = this.tracks().find((track) => track.answer.reading)?.answer.reading
      if (reading) return this.wait(reading)
      const item = this.queue.shift()!
      if (item.type === 'resync') return this.wait(this.recover())
      try {
        this.handle(item.event)
      } catch (error) {
        this.fail(error)
      }
    }
    if (this.closed) this.observe()
  }

  private wait(work: Promise<void>): void {
    this.busy = true
    work.then(
      () => {
        this.busy = false
        this.pump()
      },
      (error) => this.fail(error)
    )
  }

  /** 끝내는 중에는 넘긴 입력이 빠졌는지만 본다. */
  private observe(): void {
    for (const item of this.queue.splice(0)) {
      if (item.type === 'resync') continue
      const { type, data } = item.event
      if (type === 'session.inbox.cancelled' || type === 'session.inbox.delivered')
        for (const input of this.handed) if (input.id === data.inboxID) this.handed.delete(input)
    }
  }

  private handle(event: OpenCodeEvent): void {
    if (event.type === 'config.updated') return this.recheck()
    const id = sessionOf(event)
    const track = id === this.root.sessionID ? this.root : this.children.get(id!)
    // 다른 대화의 것이다
    if (!track) return
    if ('created' in event && event.created <= track.since && this.stale(event)) return
    switch (event.type) {
      case 'permission.asked':
        return this.approvals.permission(event.data)
      case 'permission.replied':
        return this.approvals.settled(event.data.requestID)
      case 'form.created':
        return this.approvals.form(event.data.form)
      case 'form.replied':
      case 'form.cancelled':
        return this.approvals.settled(event.data.id)
      case 'experimental.job.updated':
        this.deps.send({ facts: this.background.job(event.data.info) })
        return this.tidy()
      case 'session.execution.started':
        track.running = true
        return
      case 'session.execution.succeeded':
        return this.finish(track, { at: event.created, outcome: 'succeeded' })
      case 'session.execution.failed':
        return this.finish(track, {
          at: event.created,
          outcome: 'failed',
          error: event.data.error
        })
      case 'session.execution.interrupted':
        return this.finish(track, {
          at: event.created,
          outcome: 'interrupted',
          reason: event.data.reason
        })
    }
    if (track === this.root) this.input(event)
    track.answer.apply(event)
  }

  private input(event: OpenCodeEvent): void {
    switch (event.type) {
      case 'session.inbox.enqueued':
        return this.enqueued(event.data.inboxID, event.data.item, event.created)
      case 'session.inbox.delivered':
        return this.enter(event.data.inboxID)
      case 'session.inbox.cancelled':
        return this.cancelled(event.data.inboxID)
      case 'session.step.started':
        return this.begin()
      case 'session.compaction.started':
        this.compacting = event.created
        return
      case 'session.compaction.failed':
        this.overflow ||= event.data.reason === 'auto'
        return
      case 'session.compaction.ended':
        return this.compacted(event.data.reason)
      case 'session.retry.scheduled': {
        this.deps.retrying(event.data.attempt)
        const { message } = classifyOpenCodeError(event.data.error)
        const update = {
          sessionUpdate: 'notice' as const,
          severity: 'warning' as const,
          title: `재시도 ${event.data.attempt}`,
          description: message
        }
        this.deps.send({ signals: [{ kind: 'update', update }] })
      }
    }
  }

  private enqueued(id: string, item: InboxItem, created?: number): void {
    if (item.type === 'synthetic' && !this.delivered.has(id)) this.received.set(id, item.payload)
    else if (item.type === 'user') this.claim(id)
    const input = this.find(id)
    if (input) this.markWaiting(input, created)
    else if (item.type === 'synthetic') this.pauseStale(id, created)
  }

  /** 앱이 만든 ID가 아니면 방금 넘긴 슬래시 명령이다. */
  private claim(id: string): void {
    if (this.find(id) || this.delivered.has(id)) return
    const command = [...this.handed].find((input) => !input.id)
    if (command) command.id = id
  }

  /** 입력이 답변에 들어갔다. */
  private enter(id: string, payload = this.received.get(id)): void {
    if (this.delivered.has(id)) return
    this.delivered.add(id)
    this.received.delete(id)
    this.paused.delete(id)
    const input = this.find(id)
    if (input) {
      this.handed.delete(input)
      this.ready.delete(input)
      if (input.content) {
        this.prompted = id
        this.inserted({ messageId: id, content: input.content })
      }
      input.result.resolve(id)
      if (this.ready.size) void this.flushReady()
    } else if (payload) {
      const { text, metadata } = payload
      const shown = metadata?.state === 'error' ? failedResult(text) : text
      const facts = this.background.end(
        String(metadata?.shellID ?? metadata?.childID),
        metadata?.state
      )
      if (facts.length) this.deps.send({ facts })
      this.inserted({
        messageId: id,
        nativeMessageId: id,
        content: [{ type: 'text', text: shown }],
        origin: withReceivedInputFormat(shown, { kind: 'automatic' })
      })
    }
  }

  private inserted(signal: Omit<Extract<AcpLifecycleSignal, { kind: 'inserted' }>, 'kind'>): void {
    this.deps.send({ signals: [{ kind: 'inserted', ...signal }] })
    this.begin()
  }

  /** 답변이 실제로 시작됐다. 입력이 들어가기 전에 끝난 실행은 답변으로 알리지 않는다. */
  private begin(): void {
    this.answering = true
    this.deps.send({ signals: [{ kind: 'running' }] })
  }

  private cancelled(id: string): void {
    this.cancelInput(id)
  }

  private compacted(reason: 'auto' | 'manual'): void {
    if (this.delivered.has(this.compacting)) return
    this.delivered.add(this.compacting)
    const { sessionID: sessionId } = this.deps
    this.deps.send({ events: [{ type: 'session.compacted', sessionId, trigger: reason }] })
  }

  // ── 답변의 끝

  private finish(track: Track, end: End): void {
    if (end.at <= track.since) return
    const { answer } = track
    answer.close()
    track.since = end.at
    track.running = false
    track.answer = this.answer(track)
    // 멈춘 답변이 기다리던 승인 요청은 서버가 알리지 않고 버린다
    this.approvals.sync(track.sessionID, [], [])
    if (track === this.root) {
      if (end.outcome === 'interrupted') for (const id of this.received.keys()) this.paused.add(id)
      this.leftover(end)
      if (this.answering) this.conclude(answer, end)
      this.lastOutcome = end.outcome
      this.prompted = undefined
      this.answering = false
      this.overflow = false
      this.deps.ended()
    }
    this.tidy()
  }

  /** 답변이 끝날 때 기다리던 입력. 성공했거나 답하다 실패했으면 서버가 이어서 답한다. */
  private leftover(end: End): void {
    if (this.stopping || this.halted) return
    // 시작하지도 못했다(없는 에이전트). 서버는 남은 입력을 다시 읽지 않는다.
    if (end.outcome === 'failed' && !this.answering) this.withdraw(end.error)
    else if (end.outcome === 'interrupted')
      for (const input of this.handed) if (input.waiting) this.resend(input)
  }

  private conclude(answer: OpenCodeAnswer, { outcome, error, reason = 'user' }: End): void {
    const { sessionID: sessionId, send } = this.deps
    const wrong = outcome === 'failed' || reason !== 'user'
    if (this.halted || (wrong && !this.stopping)) {
      const cause = this.halted ?? error ?? new OpenCodeChannelError(CUT)
      this.failed(
        answer,
        classifyOpenCodeError(cause, this.overflow),
        STOP_REASONS[String(error?.type)]
      )
    } else if (this.stopping) {
      send({
        events: [{ type: 'turn.aborted', sessionId, reason: 'user_cancelled' }],
        signals: [{ kind: 'ended', stopReason: 'cancelled' }]
      })
    } else {
      const usage = answer.usage(this.deps.contextWindow)
      const stopReason = STOP_REASONS[String(answer.last?.finish)] ?? 'end_turn'
      send({
        events: usage ? [{ type: 'telemetry', sessionId, usage }] : [],
        signals: [{ kind: 'ended', stopReason }]
      })
    }
  }

  private failed(
    { last }: OpenCodeAnswer,
    error: ClassifiedError,
    stopReason: AcpStopReason = 'error'
  ): void {
    const { message } = error
    this.deps.send({
      events: [
        {
          type: 'error',
          error,
          ...(this.prompted ? { responseInputIds: [this.prompted] } : {}),
          ...(last ? { nativeMessageId: last.messageID } : {})
        }
      ],
      signals: [
        {
          kind: 'ended',
          stopReason,
          ...(stopReason === 'error' ? { error: { code: ACP_INTERNAL_ERROR, message } } : {})
        }
      ]
    })
  }

  // ── 넘긴 입력

  private find(id: string): Handed | undefined {
    return [...this.handed].find((input) => input.id === id)
  }

  private giveBack(input: Handed): void {
    this.handed.delete(input)
    this.ready.delete(input)
    input.result.reject(this.unsent(input.reason ?? this.halted ?? stopped()))
    this.tidy()
  }

  /** 남은 입력을 서버에서 뺀다. 서버는 없는 입력에도 성공이라 답하므로 뺐다는 알림이 와야 돌려준다. */
  private withdraw(reason: unknown): void {
    for (const input of this.handed) {
      input.reason = reason
      this.remove(input.id).catch((error) => this.fail(error))
    }
  }

  /** 사용자가 승인을 거부해 답변이 멈추면 서버는 기다리던 입력을 그대로 둔다. 빼고 다시 넣어야 답한다. */
  private resend(input: Handed): void {
    input.moving = input.id
    input.sent = this.remove(input.id)
    input.sent.catch((error) => this.fail(error))
  }

  private async remove(inboxID?: string, signal = this.deps.signal): Promise<void> {
    const { client, sessionID } = this.deps
    if (inboxID) await client.session.inbox.cancel({ sessionID, inboxID }, { signal })
  }

  // ── 멈추기

  /**
   * 답변과 넘긴 입력이, `everything`이면 하위 작업과 서버의 대기 목록까지 모두 없어질 때까지 멈춘다.
   * 한 번으로는 부족하다. 넘기는 중인 입력은 아직 서버에 없고, 취소된 하위 작업은 결과를 남겨 답변을 다시 시작한다.
   */
  private async settle(everything: boolean): Promise<void> {
    const { client, sessionID } = this.deps
    await this.repeat(async (signal) => {
      const [active, jobs, inbox] = await Promise.all([
        client.session.active({ signal }),
        everything ? this.jobs(signal) : [],
        everything ? client.session.inbox.list({ sessionID }, { signal }) : []
      ])
      const running = Object.keys(active).filter((id) =>
        everything ? this.own.has(id) : id === sessionID
      )
      const inputs = [...new Set([...this.handed, ...inbox].map(({ id }) => id))]
      await Promise.allSettled([
        ...inputs.map((id) => this.remove(id, signal)),
        ...jobs.map(({ id }) => client.experimental.job.cancel({ id, quiet: true }, { signal })),
        ...running.map((sessionID) => client.session.interrupt({ sessionID }, { signal }))
      ])
      const left = running.length + jobs.length + inputs.length > 0
      return left || (this.root.running && !this.closed)
    })
  }

  /** `stop`이 남은 것이 없다고 세 번 이어서 답할 때까지 되풀이한다. */
  private async repeat(stop: (signal: AbortSignal) => Promise<boolean>): Promise<void> {
    const end = Date.now() + SETTLE_MS
    for (let quiet = 0; quiet < 3 && !this.deps.signal.aborted;) {
      const left = await settleStep(stop, end, this.deps.signal)
      quiet = left ? 0 : quiet + 1
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }

  /** 이 서버가 맡은 작업. 끝났어도 결과를 대화에 넣기 전이면 들어 있다. */
  private async jobs(signal = this.deps.signal): Promise<OpenCodeJob[]> {
    const { client, sessionID, started } = this.deps
    const input = { sessionID, descendants: true }
    const jobs = await client.experimental.job.list(input, { signal })
    for (const job of jobs) if (job.kind === 'subagent') this.own.add(job.childSessionID)
    return jobs.filter(({ time }) => time.started >= started)
  }

  /** 설정이 바뀌었다. 명령을 묻지 않고 실행하게 됐으면 하위 작업까지 모두 멈춘다. */
  private recheck(): void {
    const { client, policy, signal } = this.deps
    this.checking = (this.checking ?? Promise.resolve()).then(async () => {
      try {
        await policy.check()
      } catch (error) {
        const restored = this.restored
        if (this.quiet && !(await this.pending().catch(() => true))) return
        if (this.restored !== restored) return
        this.halted = error as Error
        this.giveBackReady()
        // 남은 것을 세기 전에 먼저 멈춘다. 그 사이에 부른 명령은 묻지 않고 실행된다.
        for (const sessionID of this.own)
          client.session.interrupt({ sessionID }, { signal }).catch(() => undefined)
        await this.settle(true).catch((error) => this.fail(error))
        this.halted = undefined
      }
    })
  }

  // ── 지시문

  /** 답변이 도는 동안에만 대화에 앱의 지시문을 둔다. 남겨 두면 터미널에서 이어 쓴 대화에도 적용된다. */
  private async place(instructions: string, signal: AbortSignal): Promise<void> {
    await this.clearing
    if (!instructions) return this.clear(signal)
    const { client, sessionID } = this.deps
    this.placed = true
    await client.experimental.session.instructions.entry.put(
      { sessionID, key: INSTRUCTIONS, value: instructions },
      { signal }
    )
  }

  /** 도는 답변도 이어질 답변도 없다. */
  private get quiet(): boolean {
    const received = [...this.received.keys()].some((id) => !this.paused.has(id))
    const waiting = this.handed.size || received || this.background.active
    return !waiting && !this.tracks().some((track) => track.running)
  }

  /** 대화가 쉬면 지시문을 뺀다. 서버에 이어 갈 일이 남았으면 조금씩 늦춰 가며 다시 묻는다. */
  private tidy(): void {
    const turn = (this.asked += 1)
    const resting = (): boolean =>
      turn === this.asked && this.placed && !this.handovers && !this.closed && this.quiet
    void (async () => {
      for (let wait = TIDY_MS; resting(); wait *= 2) {
        const pending = await this.pending().catch(() => true)
        if (!pending && resting()) this.clearing = this.clear().catch(() => undefined)
        else await new Promise((resolve) => setTimeout(resolve, wait))
      }
    })()
  }

  /**
   * 서버가 이 대화에서 스스로 이어 갈 일이 남았는지. 작업이 끝났다는 알림은 그 결과보다 먼저 올 수 있다.
   * 작업은 결과가 답변을 깨운 뒤에, 하위 작업의 답변은 띄운 대화를 깨운 뒤에 목록에서 없어진다.
   * 그래서 작업부터 묻는다.
   */
  private async pending(): Promise<boolean> {
    if ((await this.jobs()).length) return true
    const { client, signal } = this.deps
    return Object.keys(await client.session.active({ signal })).some((id) => this.own.has(id))
  }

  private async clear(caller?: AbortSignal): Promise<void> {
    const { client, sessionID } = this.deps
    const signal = caller ? AbortSignal.any([this.deps.signal, caller]) : this.deps.signal
    if (!this.placed || this.deps.signal.aborted) return
    caller?.throwIfAborted()
    this.placed = false
    try {
      await client.experimental.session.instructions.entry.remove(
        { sessionID, key: INSTRUCTIONS },
        { signal }
      )
    } catch (error) {
      if (caller?.aborted && !this.deps.signal.aborted) this.placed = true
      throw error
    }
  }

  // ── 끊긴 뒤 다시 읽기

  /** 이벤트를 놓쳤다. 넘긴 입력, 답변, 승인 요청, 하위 작업을 서버에서 읽어 맞춘다. */
  private async recover(): Promise<void> {
    const { client, sessionID, signal } = this.deps
    const handed = await this.beforeRecover()
    // 입력은 대기 목록에서 답변으로 옮겨 간다. 이 순서로 읽어야 옮겨 간 것을 없어진 것으로 보지 않는다.
    const inbox = await client.session.inbox.list({ sessionID }, { signal })
    for (const input of handed) input.waiting = false
    this.received.clear()
    for (const item of inbox) this.enqueued(item.id, item as InboxItem)
    for (const track of this.recovering()) await this.reread(track)
    for (const track of this.tracks()) {
      const input = { sessionID: track.sessionID }
      const [permissions, forms] = await Promise.all([
        client.permission.list(input, { signal }),
        client.session.form.list(input, { signal })
      ])
      this.approvals.sync(
        track.sessionID,
        permissions as OpenCodePermission[],
        forms as OpenCodeForm[]
      )
    }
    this.deps.send({ facts: this.background.sync(await this.jobs()) })
    const active = await client.session.active({ signal })
    for (const track of this.tracks()) track.running ||= track.sessionID in active
    await this.reconcile(handed, inbox)
    this.tidy()
  }

  /** 읽다가 새로 안 하위 작업도 이어서 읽는다. */
  private *recovering(): Iterable<Track> {
    yield this.root
    yield* this.children.values()
  }

  private async reread(track: Track): Promise<void> {
    do {
      track.ended = undefined
      track.answer.resync()
      await track.answer.reading
      if (track.ended) this.finish(track, track.ended)
    } while (track.ended)
  }

  /** 지금 답변의 메시지를 오래된 것부터 읽는다. 답변이 끝날 때마다 `idle`이 하나 적힌다. */
  private async read(track: Track): Promise<OpenCodeMessage[]> {
    const { client, signal } = this.deps
    const { sessionID, since } = track
    const found: OpenCodeMessage[] = []
    for (let cursor: string | undefined, more = true; more;) {
      const page = await client.message.list(
        { sessionID, limit: PAGE, ...(cursor ? { cursor } : { order: 'desc' }) },
        { signal }
      )
      for (const message of page.data) {
        const { created } = message.time
        more = created > since || (created === since && message.type !== 'idle')
        if (!more) break
        found.unshift(message)
      }
      cursor = page.cursor.next ?? undefined
      more &&= cursor !== undefined
    }
    const at = found.findIndex((message) => message.type === 'idle')
    if (at < 0) return found
    const idle = found[at] as Extract<OpenCodeMessage, { type: 'idle' }>
    track.ended = { at: idle.time.created, outcome: idle.outcome, error: idle.error }
    return found.slice(0, at)
  }

  private async prepare(instructions: string, signal: AbortSignal): Promise<void> {
    const prep = new AbortController()
    const combined = AbortSignal.any([signal, this.ending.signal, prep.signal])
    this.preparing.add(prep)
    try {
      await this.place(instructions, combined)
      await this.deps.policy.restore(combined)
      this.restored += 1
    } finally {
      this.preparing.delete(prep)
    }
  }

  private cancelInput(id: string): void {
    const had = this.received.delete(id)
    this.paused.delete(id)
    // 재전송 중 빼기 알림은 번호가 바뀐 뒤 늦게 와도 한 번 넘긴다
    if (this.unmarkMoving(id)) return
    const input = this.find(id)
    // 이미 돌려주거나 들어간 번호면 무시한다
    if (input) this.giveBack(input)
    else if (had) this.tidy()
  }

  private unmarkMoving(id: string): boolean {
    const moving = [...this.handed].find((input) => input.moving === id)
    if (!moving) return false
    moving.moving = undefined
    moving.waiting = false
    this.ready.add(moving)
    void this.flushReady()
    return true
  }

  private requeue(input: Handed, resume: boolean): void {
    if (this.closed) return
    if (this.stopping || this.halted) return void this.giveBack(input)
    // 서버가 붙인 번호는 다시 넣으면 새 번호로 온다
    if (input.generated) {
      if (input.id) this.delivered.add(input.id)
      input.id = undefined
    }
    input.sent = this.transmit(input, resume)
    input.sent.catch((error) => this.fail(error))
  }

  private transmit(input: OpenCodeInput, resume?: boolean): Promise<unknown> {
    const signal = AbortSignal.any([this.deps.signal, this.ending.signal])
    const sent = input.send(signal, resume)
    sent.catch(() => undefined)
    return untilAborted(sent, this.ending.signal)
  }

  private reject(error: unknown): never {
    this.fail(error)
    throw error
  }

  private syncing = false
  private lastOutcome?: End['outcome']

  private markWaiting(input: Handed, created?: number): void {
    input.waiting = true
    if (
      created !== undefined &&
      created <= this.root.since &&
      this.lastOutcome === 'interrupted' &&
      !this.stopping &&
      !this.halted &&
      !input.moving &&
      !this.ready.has(input)
    )
      this.resend(input)
  }

  private pauseStale(id: string, created?: number): void {
    if (
      this.received.has(id) &&
      created !== undefined &&
      created <= this.root.since &&
      this.lastOutcome === 'interrupted'
    ) {
      this.paused.add(id)
      this.tidy()
    }
  }

  private async beforeRecover(): Promise<Handed[]> {
    await this.resending
    this.syncing = true
    const handed = [...this.handed].filter((input) => !this.ready.has(input))
    await Promise.allSettled(handed.map(({ sent }) => sent))
    return handed
  }

  private async reconcile(handed: Handed[], inbox: { id: string }[]): Promise<void> {
    for (const input of handed) {
      if (this.closed) return
      if (!this.handed.has(input) || inbox.some(({ id }) => id === input.id)) continue
      this.missing(input)
    }
    this.syncing = false
    await this.flushReady()
  }

  private missing(input: Handed): void {
    if (!input.moving) return this.giveBack(input)
    this.dropCancel(input.moving)
    input.moving = undefined
    input.waiting = false
    this.ready.add(input)
  }

  private stale(event: OpenCodeEvent): boolean {
    if (event.type === 'session.inbox.delivered') {
      this.received.delete(event.data.inboxID)
      this.paused.delete(event.data.inboxID)
      return true
    }
    if (event.type === 'session.inbox.enqueued' || event.type === 'session.inbox.cancelled')
      return false
    return (
      event.type === 'session.execution.started' ||
      (event.type.startsWith('session.') && !event.type.startsWith('session.execution.'))
    )
  }

  private dropCancel(id: string): void {
    for (let index = this.queue.length - 1; index >= 0; index -= 1) {
      const item = this.queue[index]
      if (
        item.type === 'event' &&
        item.event.type === 'session.inbox.cancelled' &&
        item.event.data.inboxID === id &&
        sessionOf(item.event) === this.root.sessionID
      )
        this.queue.splice(index, 1)
    }
  }

  private flushReady(): Promise<void> {
    if (this.syncing) return Promise.resolve()
    if (this.resending) return this.resending
    let active = true
    const work = (async () => {
      try {
        while (!this.closed && !this.syncing) {
          if (this.stopping || this.halted) {
            this.giveBackReady()
            return
          }
          const next = this.nextReady()
          if (!next) return
          this.ready.delete(next)
          this.requeue(next, this.ready.size === 0)
          await next.sent?.catch(() => undefined)
        }
      } finally {
        active = false
        this.resending = undefined
      }
    })()
    if (active) this.resending = work
    return work
  }

  private nextReady(): Handed | undefined {
    for (const input of this.handed) if (input.moving) return undefined
    for (const input of this.handed) if (this.ready.has(input)) return input
    return undefined
  }

  private giveBackReady(): void {
    for (const input of [...this.ready]) {
      this.ready.delete(input)
      if (this.handed.has(input)) this.giveBack(input)
    }
  }
}

function settled<T>(promise: Promise<T>): Promise<T> {
  promise.catch(() => undefined)
  return promise
}

async function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) throw signal.reason
  let onAbort: (() => void) | undefined
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
  })
  try {
    return await Promise.race([work, aborted])
  } finally {
    if (onAbort) signal.removeEventListener('abort', onAbort)
  }
}

/** 이벤트가 어느 세션의 것인지. 폴더의 것이면 없다. */
const sessionOf = ({ data }: OpenCodeEvent): string | undefined => {
  type Of = { sessionID?: string }
  const { sessionID, form, info } = data as Of & { form?: Of; info?: Of }
  return sessionID ?? form?.sessionID ?? info?.sessionID
}
const unsent = (outcome: 'restart' | 'retry' | 'failed', error: unknown): unknown =>
  acpPromptUnsentError(outcome, ACP_REQUEST_CANCELLED, classifyOpenCodeError(error).message, error)
const CUT = 'OpenCode가 답변을 끝내지 못했습니다. 다시 보내 주세요.'
const UNSTOPPED = 'OpenCode가 답변을 멈추지 않았습니다.'
const stopped = (): Error => new DOMException('답변이 시작되기 전에 멈췄습니다.', 'AbortError')

async function settleStep(
  stop: (signal: AbortSignal) => Promise<boolean>,
  end: number,
  parent: AbortSignal
): Promise<boolean> {
  const left = end - Date.now()
  if (left <= 0) throw new OpenCodeChannelError(UNSTOPPED)
  const local = new AbortController()
  const signal = AbortSignal.any([parent, local.signal])
  const work = stop(signal)
  work.catch(() => undefined)
  let timer: ReturnType<typeof setTimeout> | undefined
  let onAbort: (() => void) | undefined
  const guard = new Promise<true>((resolve, reject) => {
    timer = setTimeout(() => {
      local.abort()
      reject(new OpenCodeChannelError(UNSTOPPED))
    }, left)
    onAbort = () => resolve(true)
    parent.addEventListener('abort', onAbort, { once: true })
  })
  try {
    return await Promise.race([work, guard])
  } finally {
    clearTimeout(timer)
    if (onAbort) parent.removeEventListener('abort', onAbort)
  }
}

/** 실패한 하위 작업의 결과에는 제공자의 원문이 그대로 들어 있다. */
const failedResult = (text: string): string =>
  text.replace(/>\n[\s\S]*\n</, '>\n하위 작업이 실패했습니다.\n<')

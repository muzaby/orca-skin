import { describe, expect, it, vi, type Mock } from 'vitest'
import type { BackgroundFact, ProviderMessageRecord } from '../../../shared/background-task'
import type { DiffRequirementAnchor } from '../../../shared/ipc'
import type { LegacySessionEvent } from '../../../shared/message-identity.testfixture'
import type { NormalizedPermissionMode } from '../../../shared/permission-mode'
import type { TurnContinuation, TurnRequest } from '../../adapters/common/turn'
import type { AcpClientPort, AcpLifecycleSignal } from '../../adapters/common/acp-port'
import { createAcpContent } from '../../adapters/common/acp-content'
import { applyAcpSignals, createAcpLifecycle } from '../../adapters/common/acp-lifecycle'
type TestBatch = { sequence: number; events: readonly LegacySessionEvent[] }
const runBatches = (batches: AsyncIterable<TestBatch>, lifecycle: { readonly unbound: readonly import('../../../shared/ipc').ClassifiedError[] }) => async () => {
  for await (const batch of batches) void batch
  return { unbound: lifecycle.unbound }
}
import {
  OO_BACKGROUND_FACT_UPDATE,
  OO_PROVIDER_MESSAGE_UPDATE
} from '../../adapters/common/acp-extensions'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { GovernedLiveTurn, RuntimeSessionAdapter } from '../../../node/contracts/ports'
import type { ProcessorEvent } from '../../contracts/session-facts'
import type { AbortCause } from '../../contracts/session-state'
import { makeClassifiedError } from '../../../node/infra/errors'
import { getLogger } from '../../../node/infra/log/registry'
import { decideRespawn } from './respawn-policy'
import { SessionRuntime, pickFrameDelegates } from './session-runtime'

it.each([0, 37])(
  'records managed MCP revision %s at spawn and clears it at teardown',
  async (revision) => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const input = req()
    input.extensions.managedMcp = { revision, users: {}, plugins: new Map() }
    const first = collect(runtime.send(input))
    await tick()
    expect(runtime.spawnedManagedMcpRevision).toBe(revision)
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await first
    runtime.teardownChannel()
    expect(runtime.spawnedManagedMcpRevision).toBeUndefined()
  }
)

function req(): TurnRequest {
  return {
    sessionId: 's1',
    text: 'hi',
    cwd: '/w',
    extensions: { skills: [] }
  }
}

const requirement = (overrides: Partial<DiffRequirementAnchor> = {}): DiffRequirementAnchor => ({
  sessionId: 'session-1',
  baselineCommit: '3486398aecbc2b97e42d3dba1aae8d13b18d186c',
  filePath: 'app/src/agent/adapters/claude/adapter.ts',
  oldLine: 10,
  newLine: 12,
  hunkHeader: '@@ -10,2 +12,3 @@',
  contextBefore: ['before'],
  contextAfter: ['after'],
  comment: '요구사항',
  createdAt: 1_725_000_000_000,
  ...overrides
})

const clientBinders = new WeakMap<object, (client?: AcpClientPort) => void>()

function bindClient(turn: LiveTurn, req: TurnRequest): LiveTurn {
  clientBinders.get(turn)?.(req.acpClient)
  return turn
}

function signalsFor(
  content: ReturnType<typeof createAcpContent>,
  events: readonly LegacySessionEvent[]
): AcpLifecycleSignal[] {
  const out: AcpLifecycleSignal[] = []
  let running = false
  let ended = false
  let failed = false
  let errorMessage = 'Provider failed'
  for (const event of events) {
    if (event.type === 'input.received') {
      out.push({
        kind: 'inserted',
        messageId: event.nativeMessageId ?? 'in-1',
        content: [{ type: 'text', text: event.text }],
        origin: event.origin,
        ...(event.nativeMessageId ? { nativeMessageId: event.nativeMessageId } : {})
      })
      continue
    }
    if (
      (event.type === 'message.delta' ||
        event.type === 'message.reasoning.delta' ||
        event.type === 'message.completed' ||
        event.type === 'message.reasoning' ||
        event.type === 'tool.call.started' ||
        event.type === 'tool.call.completed') &&
      !event.parentToolRunId
    ) {
      running = true
    }
    if (event.type === 'telemetry') {
      ended = true
    } else if (event.type === 'error') {
      ended = true
      failed = true
      errorMessage = event.error.message
    } else if (event.type === 'turn.aborted') {
      ended = true
    }
  }
  if (running) out.push({ kind: 'running' })
  out.push(...content.map(events as never))
  if (ended) {
    out.push(
      failed
        ? { kind: 'ended', stopReason: 'error', error: { code: -32603, message: errorMessage } }
        : { kind: 'ended', stopReason: 'end_turn' }
    )
  }
  return out
}

function live(events: LegacySessionEvent[], close = vi.fn()): LiveTurn {
  let lifecycle = createAcpLifecycle(undefined, 's1')
  const content = createAcpContent()
  const batches: AsyncIterable<TestBatch> = (async function* () {
    let sequence = 0
    for (const event of events) {
      applyAcpSignals(lifecycle, signalsFor(content, [event]))
      yield { sequence: sequence++, events: [event] }
    }
  })()
  const turn: LiveTurn = {
    run: () => runBatches(batches, lifecycle)(),
    close,
    setPermissionMode: async () => {},
    interrupt: async () => undefined,
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
  clientBinders.set(turn, (client) => {
    lifecycle = createAcpLifecycle(client, 's1')
  })
  return turn
}

// terminal 없이 오류로 끊기는 스트림.
async function* dyingBatches(): AsyncGenerator<TestBatch> {
  yield { sequence: 0, events: [] }
  throw new Error('하네스가 죽었다')
}

function adapter(turn: LiveTurn): RuntimeSessionAdapter {
  return {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req) => bindClient(turn, req),
    classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
  }
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = []
  for await (const item of iterable) out.push(item)
  return out
}

function eventLabel(event: ProcessorEvent): string {
  const acp = 'acp' in event && event.acp && 'sessionUpdate' in event.acp ? event.acp : undefined
  const scope = event.sessionId.startsWith('subagent:') ? 'child:' : ''
  if (acp?.sessionUpdate === 'state_update')
    return `${scope}${acp.state}${acp.state === 'idle' ? `(${acp.stopReason ?? '-'})` : ''}`
  if (acp) return `${scope}${acp.sessionUpdate}`
  return event.type
}

function chunkText(event: ProcessorEvent): string | undefined {
  const acp = 'acp' in event && event.acp && 'sessionUpdate' in event.acp ? event.acp : undefined
  if (acp?.sessionUpdate === 'agent_message_chunk' && acp.content.type === 'text')
    return acp.content.text
  return undefined
}

describe('SessionRuntime', () => {
  it('closes the live turn when a terminal event is observed', async () => {
    const close = vi.fn()
    const runtime = new SessionRuntime(
      adapter(live([{ type: 'telemetry', sessionId: 's1' }], close))
    )
    await collect(runtime.send(req()))
    expect(close).toHaveBeenCalled()
    expect(runtime.state).toBe('live')
  })

  // 0324 EP-11 — `harness.exited` 의 원천.
  it('채널 스트림이 오류로 끝나면 실패 관측자를 한 번 부른다', async () => {
    const failed = vi.fn()
    const lifecycle = createAcpLifecycle(undefined, 's1')
    const dying: LiveTurn = {
      ...live([]),
      run: runBatches(dyingBatches(), lifecycle)
    }
    const runtime = new SessionRuntime(adapter(dying))

    await expect(collect(runtime.send({ ...req(), onChannelFailed: failed }))).rejects.toThrow(
      '하네스가 죽었다'
    )

    expect(failed).toHaveBeenCalledTimes(1)
    // 형제 위임(채널 종료 통지)과 섞이지 않는다 — 인자 없이 불린다.
    expect(failed).toHaveBeenCalledWith()
  })

  it('채널 스트림이 정상으로 끝나면 실패 관측자를 부르지 않는다', async () => {
    const failed = vi.fn()
    const runtime = new SessionRuntime(adapter(live([{ type: 'telemetry', sessionId: 's1' }])))

    await collect(runtime.send({ ...req(), onChannelFailed: failed }))

    expect(failed).not.toHaveBeenCalled()
  })

  it('keeps retry ownership outside by allowing another send after an empty failed attempt', async () => {
    let calls = 0
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => {
        calls += 1
        if (calls === 1) throw new Error('retryable')
        return bindClient(live([{ type: 'telemetry', sessionId: 's1' }]), r)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })

    await expect(collect(runtime.send(req()))).rejects.toThrow('retryable')
    await collect(runtime.send(req()))
    expect(calls).toBe(2)
    expect(runtime.state).toBe('live')
  })
})

describe('SessionRuntime close 정책(0054 → 0067)', () => {
  it('기본 정책은 persistent — reusable=true (0067 long-lived 직행)', () => {
    const runtime = new SessionRuntime(adapter(live([])))
    expect(runtime.reusable).toBe(true)
  })

  it('oneshot 정책은 reusable=false', () => {
    const oneshot = new SessionRuntime(adapter(live([])), 'oneshot')
    expect(oneshot.reusable).toBe(false)
  })

  it("persistent + pushTurn 미지원(mock)은 턴-스코프 폴백 — terminal 후 state='live'", async () => {
    const runtime = new SessionRuntime(adapter(live([{ type: 'telemetry', sessionId: 's1' }])))
    await collect(runtime.send(req()))
    expect(runtime.state).toBe('live')
    expect(runtime.channelAlive).toBe(false)
  })

  it('close() 는 정책과 무관하게 상태를 closed 로 만든다', () => {
    const runtime = new SessionRuntime(adapter(live([])))
    runtime.close()
    expect(runtime.state).toBe('closed')
  })
})

// 0067 장수명 채널 — pushTurn 지원 어댑터(claude)의 프레임 demux. 채널을 외부에서 구동할 수
// 있는 fake live 로 spawn 1회·프레임 절단·interrupt 취소·unframed 버퍼를 본다.
type PortState = 'idle' | 'running' | 'requires_action'

// 0350 표 R — 어댑터처럼 포트 상태(state_update)를 그 상태가 바뀐 배치보다 먼저 ACP client 로 보낸다.
function stateUpdate(state: PortState): AcpUpdateSessionNotification {
  return {
    sessionId: 's1',
    update: { sessionUpdate: 'state_update', state }
  } as AcpUpdateSessionNotification
}

function channelLive(): {
  liveTurn: LiveTurn
  adapter: RuntimeSessionAdapter
  state: (foreground: PortState) => void
  emit: (ev: LegacySessionEvent) => void
  emitBatch: (events: LegacySessionEvent[]) => void
  emitProvider: (events: (BackgroundFact | ProviderMessageRecord)[]) => void
  close: ReturnType<typeof vi.fn>
  pushed: TurnContinuation[]
  interrupted: ReturnType<typeof vi.fn>
} {
  // 상태와 배치는 낸 순서대로 한 줄에 둔다 — 상태가 배치 전에 client 에 닿아야 응답 중이 맞는다.
  const queue: (
    | { batch: TestBatch }
    | { foreground: PortState }
    | { provider: (BackgroundFact | ProviderMessageRecord)[] }
  )[] = []
  let client: AcpClientPort | undefined
  let lifecycle = createAcpLifecycle(undefined, 's1')
  const content = createAcpContent()
  let nextSequence = 0
  let wake: (() => void) | null = null
  let closed = false
  const close = vi.fn(() => {
    closed = true
    wake?.()
    wake = null
  })
  const pushed: TurnContinuation[] = []
  const interrupted = vi.fn()
  const batches: AsyncIterable<TestBatch> = (async function* () {
    while (true) {
      while (queue.length > 0) {
        const item = queue.shift()!
        if ('batch' in item) {
          applyAcpSignals(lifecycle, signalsFor(content, item.batch.events))
          yield item.batch
        } else if ('provider' in item) {
          // 어댑터처럼 묶음보다 먼저 ACP 확장으로 낸다(0363).
          for (const value of item.provider)
            client?.extension?.({
              sessionId: value.sessionId,
              update:
                value.type === 'provider.message'
                  ? { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: value }
                  : { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: value }
            })
          yield { sequence: nextSequence++, events: [] }
        } else {
          client?.update(stateUpdate(item.foreground))
        }
      }
      if (closed) return
      await new Promise<void>((resolve) => {
        if (closed || queue.length > 0) resolve()
        else wake = resolve
      })
    }
  })()
  const liveTurn: LiveTurn = {
    run: () => runBatches(batches, lifecycle)(),
    close,
    pushTurn: async (next) => {
      pushed.push({
        text: next.text,
        ...(next.promptUuid ? { promptUuid: next.promptUuid } : {}),
        ...(next.requirements ? { requirements: next.requirements } : {})
      })
      return { kind: 'accepted' }
    },
    setPermissionMode: async () => {},
    interrupt: async () => {
      interrupted()
      return undefined
    },
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
  clientBinders.set(liveTurn, (nextClient) => {
    client = nextClient
    lifecycle = createAcpLifecycle(nextClient, 's1')
  })
  const adapter: RuntimeSessionAdapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req) => bindClient(liveTurn, req),
    classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
  }
  return {
    liveTurn,
    adapter,
    state: (foreground) => {
      queue.push({ foreground })
      wake?.()
      wake = null
    },
    emit: (ev) => {
      queue.push({ batch: { sequence: nextSequence++, events: [ev] } })
      wake?.()
      wake = null
    },
    emitBatch: (events) => {
      queue.push({ batch: { sequence: nextSequence++, events } })
      wake?.()
      wake = null
    },
    emitProvider: (provider) => {
      queue.push({ provider })
      wake?.()
      wake = null
    },
    close,
    pushed,
    interrupted
  }
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

describe('0250 UT-02 — 응답 진행 여부', () => {
  it('cold 런타임에는 중단할 응답이 없다', () => {
    const runtime = new SessionRuntime(adapter(channelLive().liveTurn))
    expect(runtime.responding).toBe(false)
  })

  it('send 프레임은 첫 이벤트 전부터 응답 중이고 terminal 뒤에는 응답이 없다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const response = collect(runtime.send(req()))
    await tick()
    expect(runtime.responding).toBe(true)

    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await response
    expect(runtime.responding).toBe(false)
    runtime.close()
  })

  it.each([
    ['수신 유휴', [] as LegacySessionEvent[], false],
    [
      '메인 자동 응답',
      [
        { type: 'message.delta', sessionId: 's1', delta: { text: '자동 응답' } }
      ] as LegacySessionEvent[],
      true
    ],
    [
      '백그라운드 스코프 이벤트만',
      [
        {
          type: 'message.delta',
          sessionId: 's1',
          delta: { text: '백그라운드 응답' },
          parentToolRunId: 'background-task'
        }
      ] as LegacySessionEvent[],
      false
    ]
  ])('listen 프레임 + %s의 응답 진행 여부를 판정한다', async (_label, events, responding) => {
    const ch = channelLive()
    const runtime = new SessionRuntime(ch.adapter)
    const initial = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await initial
    const reception = collect(runtime.listen(req()))
    await tick()
    // 자동 응답이 시작하면 하네스가 running 을 알린다. 백그라운드 스코프 이벤트는 foreground 가 아니다.
    if (responding) ch.state('running')
    if (events.length > 0) {
      ch.emitBatch(events)
      await tick()
    }
    expect(runtime.responding).toBe(responding)
    ch.state('idle')
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await reception
    expect(runtime.responding).toBe(false)
    runtime.close()
  })
})

it('tracks session schedules across response frames and clears them with the channel', async () => {
  const ch = channelLive()
  const runtime = new SessionRuntime(adapter(ch.liveTurn))
  const first = collect(runtime.send(req()))
  await tick()
  ch.emitBatch([
    {
      type: 'session.schedules',
      sessionId: 's1',
      schedules: [{ id: 'cron1', schedule: '*/5 * * * *', recurring: true, prompt: 'check' }]
    },
    { type: 'telemetry', sessionId: 's1' }
  ])
  await first
  expect(runtime.hasSchedules).toBe(true)
  const next = collect(runtime.listen(req()))
  await tick()
  ch.emit({ type: 'input.received', sessionId: 's1', text: 'check', origin: { kind: 'scheduled' } })
  ch.emit({ type: 'message.completed', sessionId: 's1', message: { text: 'done' } })
  ch.emit({ type: 'telemetry', sessionId: 's1' })
  expect((await next).map(eventLabel)).toEqual([
    'user_message',
    'running',
    'agent_message',
    'idle(end_turn)'
  ])
  expect(ch.pushed).toEqual([])
  expect(runtime.hasSchedules).toBe(true)
  runtime.teardownChannel()
  expect(runtime.hasSchedules).toBe(false)
})

it('orders schedule replacement and retirement before a delayed frame consumer can revive them', async () => {
  const ch = channelLive()
  const snapshots: string[][] = []
  const runtime = new SessionRuntime(adapter(ch.liveTurn))
  const first = collect(
    runtime.send({
      ...req(),
      onSessionSchedules: (_sessionId, schedules) =>
        snapshots.push(schedules.map((item) => item.id))
    })
  )
  await tick()
  ch.emitBatch([
    {
      type: 'session.schedules',
      sessionId: 's1',
      schedules: [{ id: 'c', schedule: '* * * * *', recurring: true, prompt: 'check' }]
    },
    { type: 'telemetry', sessionId: 's1' }
  ])
  ch.liveTurn.close()
  await first
  await tick()
  expect(snapshots).toEqual([['c'], []])
  expect(runtime.hasSchedules).toBe(false)
  runtime.close()
})

it('keeps a confirmed wakeup alive before the first full schedule snapshot', async () => {
  const ch = channelLive()
  const runtime = new SessionRuntime(adapter(ch.liveTurn))
  const changes = vi.fn()
  try {
    const first = collect(runtime.send({ ...req(), onSessionSchedules: changes }))
    await tick()
    ch.emitBatch([
      { type: 'session.schedules', sessionId: 's1', schedules: [], pendingWakeup: true },
      { type: 'telemetry', sessionId: 's1' }
    ])
    await first
    expect(runtime.hasSchedules).toBe(true)
    expect(changes).toHaveBeenLastCalledWith('s1', [], true)
    const next = collect(runtime.listen({ ...req(), onSessionSchedules: changes }))
    await tick()
    ch.emitBatch([
      { type: 'session.schedules', sessionId: 's1', schedules: [], pendingWakeup: false },
      { type: 'telemetry', sessionId: 's1' }
    ])
    await next
    expect(runtime.hasSchedules).toBe(false)
    expect(changes).toHaveBeenLastCalledWith('s1', [], false)
  } finally {
    runtime.close()
  }
})

describe('runtime tool channel context', () => {
  it('isolates concurrent channels and retains the confirmed context through listen', async () => {
    const channels = [channelLive(), channelLive()]
    const requests: TurnRequest[] = []
    const runtimes = channels.map(
      (channel) =>
        new SessionRuntime({
          ...adapter(channel.liveTurn),
          sendMessage: (request) => {
            requests.push(request)
            return bindClient(channel.liveTurn, request)
          }
        })
    )
    const running = runtimes.map((runtime) => collect(runtime.send({ ...req(), sessionId: null })))
    await tick()
    try {
      const contexts = requests.map((request) => request.runtimeToolContext!)
      const results = contexts.map((context) => context.waitForSession(context.getSignal()))
      runtimes[0].confirmRuntimeToolSession('a')
      runtimes[1].confirmRuntimeToolSession('b')
      await expect(Promise.all(results)).resolves.toEqual(['a', 'b'])
      channels.forEach((channel, i) =>
        channel.emit({ type: 'telemetry', sessionId: i ? 'b' : 'a' })
      )
      await Promise.all(running)
      const listening = collect(runtimes[0].listen({ ...req(), sessionId: 'a' }))
      await tick()
      await expect(contexts[0].waitForSession(contexts[0].getSignal())).resolves.toBe('a')
      channels[0].emit({ type: 'telemetry', sessionId: 'a' })
      await listening
      runtimes[0].teardownChannel()
      expect(contexts[0].getSignal().aborted).toBe(true)
      expect(contexts[1].getSignal().aborted).toBe(false)
    } finally {
      runtimes.forEach((runtime) => runtime.close())
      await Promise.all(running)
    }
  })

  it('장수명 채널의 스트림이 오류로 끊기면 실패 관측자를 한 번 부른다 (0324 EP-11)', async () => {
    const failed = vi.fn()
    const lifecycle = createAcpLifecycle(undefined, 's1')
    const dying: LiveTurn = {
      ...channelLive().liveTurn,
      run: runBatches(dyingBatches(), lifecycle)
    }
    const runtime = new SessionRuntime(adapter(dying))

    await expect(collect(runtime.send({ ...req(), onChannelFailed: failed }))).rejects.toThrow(
      '하네스가 죽었다'
    )

    expect(failed).toHaveBeenCalledTimes(1)
  })

  it('사용자가 취소한 뒤 끊긴 턴 스코프 스트림은 실패로 알리지 않는다 (0324 EP-11)', async () => {
    const failed = vi.fn()
    let die!: () => void
    const gate = new Promise<void>((resolve) => (die = resolve))
    const lifecycle = createAcpLifecycle(undefined, 's1')
    const dying: LiveTurn = {
      ...live([]),
      run: runBatches(
        (async function* (): AsyncGenerator<TestBatch> {
          yield { sequence: 0, events: [] }
          await gate
          throw new Error('취소 뒤 끊김')
        })(),
        lifecycle
      )
    }
    const runtime = new SessionRuntime(adapter(dying))
    const running = collect(runtime.send({ ...req(), onChannelFailed: failed })).catch(() => {})
    await tick()

    runtime.markAborted('user_cancelled')
    die()
    await running

    expect(failed).not.toHaveBeenCalled()
  })

  it('장수명 채널이 정상으로 닫히면 실패 관측자를 부르지 않는다 (0324 EP-11)', async () => {
    const failed = vi.fn()
    const channel = channelLive()
    const runtime = new SessionRuntime(adapter(channel.liveTurn))
    const running = collect(runtime.send({ ...req(), onChannelFailed: failed }))
    await tick()

    channel.liveTurn.close()
    await running

    expect(failed).not.toHaveBeenCalled()
  })

  it('사용자가 취소한 뒤 끊긴 장수명 채널은 실패로 알리지 않는다 (0324 EP-11)', async () => {
    const failed = vi.fn()
    let die!: () => void
    const gate = new Promise<void>((resolve) => (die = resolve))
    const lifecycle = createAcpLifecycle(undefined, 's1')
    const dying: LiveTurn = {
      ...channelLive().liveTurn,
      run: runBatches(
        (async function* (): AsyncGenerator<TestBatch> {
          yield { sequence: 0, events: [] }
          await gate
          throw new Error('취소 뒤 끊김')
        })(),
        lifecycle
      )
    }
    const runtime = new SessionRuntime(adapter(dying))
    const running = collect(runtime.send({ ...req(), onChannelFailed: failed })).catch(() => {})
    await tick()

    runtime.markAborted('user_cancelled')
    die()
    await running
    await tick()

    expect(failed).not.toHaveBeenCalled()
  })

  it('rejects pending session waiters when the provider stream dies', async () => {
    const channel = channelLive()
    let captured: TurnRequest | undefined
    const runtime = new SessionRuntime({
      ...adapter(channel.liveTurn),
      sendMessage: (request) => {
        captured = request
        return bindClient(channel.liveTurn, request)
      }
    })
    const running = collect(runtime.send(req()))
    await tick()
    const context = captured!.runtimeToolContext!
    const outcome = context.waitForSession(context.getSignal()).then(
      () => 'ready',
      () => 'closed'
    )
    channel.liveTurn.close()
    await running
    await expect(outcome).resolves.toBe('closed')
    expect(context.getSignal().aborted).toBe(true)
    runtime.close()
  })

  it('rejects waiting publishers when the consumer leaves before confirming the session', async () => {
    const channel = channelLive()
    let captured: TurnRequest | undefined
    const runtime = new SessionRuntime({
      ...adapter(channel.liveTurn),
      sendMessage: (request) => {
        captured = request
        return bindClient(channel.liveTurn, request)
      }
    })
    const iterator = runtime.send({ ...req(), sessionId: null })[Symbol.asyncIterator]()
    const next = iterator.next()
    await tick()
    const context = captured!.runtimeToolContext!
    const signal = context.getSignal()
    const ready = context.waitForSession(signal)
    const outcome = ready.then(
      () => 'confirmed',
      () => 'cancelled'
    )
    channel.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await next
    await iterator.return?.()
    try {
      expect(signal.aborted).toBe(true)
      await expect(outcome).resolves.toBe('cancelled')
    } finally {
      runtime.close()
      await outcome
    }
  })

  it('waits for persisted session confirmation, keeps warm scope, and rotates cancellation on interrupt', async () => {
    const channel = channelLive()
    let captured: TurnRequest | undefined
    const runtime = new SessionRuntime({
      ...adapter(channel.liveTurn),
      sendMessage: (request) => {
        captured = request
        return bindClient(channel.liveTurn, request)
      }
    })
    const first = collect(runtime.send({ ...req(), sessionId: null, extraDirs: ['/shared'] }))
    await tick()
    try {
      expect(captured?.runtimeToolContext).toBeDefined()
      const context = captured!.runtimeToolContext!
      const signal = context.getSignal()
      let confirmed = false
      const lifetimeSignal = (
        context as typeof context & { getLifetimeSignal?: () => AbortSignal }
      ).getLifetimeSignal?.()
      expect(lifetimeSignal?.aborted).toBe(false)
      const ready = context.waitForSession(signal).then((id) => {
        confirmed = true
        return id
      })
      await tick()
      expect(confirmed).toBe(false)
      runtime.confirmRuntimeToolSession('s1')
      await expect(ready).resolves.toBe('s1')
      expect(context.cwd).toBe('/w')
      expect(context.extraDirs).toEqual(['/shared'])
      channel.emit({ type: 'telemetry', sessionId: 's1' })
      await first
      const warm = collect(runtime.send(req()))
      await tick()
      expect(context.getSignal()).toBe(signal)
      runtime.markAborted('user_cancelled')
      await warm
      expect(signal.aborted).toBe(true)
      expect(lifetimeSignal?.aborted).toBe(false)
      const nextSignal = context.getSignal()
      expect(nextSignal).not.toBe(signal)
      expect(nextSignal.aborted).toBe(false)
      await expect(context.waitForSession(nextSignal)).resolves.toBe('s1')
      runtime.close()
      expect(nextSignal.aborted).toBe(true)
      expect(lifetimeSignal?.aborted).toBe(true)
      await expect(context.waitForSession(context.getSignal())).rejects.toThrow()
    } finally {
      runtime.close()
      await first
    }
  })

  it('cancels an unconfirmed context when spawn throws without leaking it into the next channel', async () => {
    let captured: TurnRequest | undefined
    const runtime = new SessionRuntime({
      ...adapter(live([])),
      sendMessage: (request) => {
        captured = request
        throw new Error('spawn failed')
      }
    })
    await expect(collect(runtime.send(req()))).rejects.toThrow('spawn failed')
    expect(captured?.runtimeToolContext).toBeDefined()
    const context = captured!.runtimeToolContext!
    expect(context.getSignal().aborted).toBe(true)
    await expect(context.waitForSession(context.getSignal())).rejects.toThrow()
  })
})

describe('SessionRuntime 장수명 채널(0067)', () => {
  it('0246 AC9 — forwards changed effort via port config option without spawning', async () => {
    const ch = channelLive()
    const setConfigOption = vi.fn(async () => ({ configOptions: [] }))
    ch.liveTurn.acp = {
      prompt: async () => ({ messageId: 'm' }),
      cancel: async () => {},
      setConfigOption
    }
    const engine: RuntimeSessionAdapter = {
      ...adapter(ch.liveTurn),
      sendMessage: (r) => {
        r.acpClient?.update({
          sessionId: 's1',
          update: {
            sessionUpdate: 'config_option_update',
            configOptions: [
              {
                configId: 'effort',
                name: 'effort',
                type: 'select',
                currentValue: r.effort ?? 'default',
                options: [
                  { value: 'high', name: 'high' },
                  { value: 'low', name: 'low' }
                ]
              }
            ]
          }
        })
        return bindClient(ch.liveTurn, r)
      }
    }
    const spawn = vi.spyOn(engine, 'sendMessage')
    const runtime = new SessionRuntime(engine)
    try {
      const first = collect(runtime.send({ ...req(), effort: 'high' }))
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await first
      const second = collect(runtime.send({ ...req(), text: 'second', effort: 'low' }))
      await tick()
      expect(setConfigOption).toHaveBeenCalledWith({
        sessionId: 's1',
        configId: 'effort',
        type: 'id',
        value: 'low'
      })
      expect(ch.pushed).toEqual([{ text: 'second' }])
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await second
      expect(spawn).toHaveBeenCalledTimes(1)
      const third = collect(runtime.send({ ...req(), text: 'unspecified' }))
      await tick()
      expect(ch.pushed[1]).toEqual({ text: 'unspecified' })
      expect(setConfigOption).toHaveBeenCalledTimes(1)
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await third
    } finally {
      runtime.close()
    }
  })
  it('terminal 에서 프레임만 닫고 채널(live)은 유지한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const frame = collect(runtime.send(req()))
    ch.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    const events = await frame
    expect(events.map(eventLabel)).toEqual(['session_info_update', 'running', 'idle(end_turn)'])
    expect(ch.close).not.toHaveBeenCalled()
    expect(runtime.channelAlive).toBe(true)
    expect(runtime.state).toBe('live')
  })

  it('후속 send 는 pushTurn 으로 이어붙인다 — 새 spawn 없이 두 번째 프레임 소비', async () => {
    const ch = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => {
        spawns += 1
        return bindClient(ch.liveTurn, r)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    const f2 = collect(runtime.send({ ...req(), text: 'second', promptUuid: 'u2' }))
    await tick()
    expect(ch.pushed).toEqual([{ text: 'second', promptUuid: 'u2' }])
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    const events2 = await f2
    expect(events2.map(eventLabel)).toEqual(['running', 'idle(end_turn)'])
    expect(spawns).toBe(1)
  })

  it('후속 턴이 이번 턴에 해석된 엔진 모델을 포트 설정으로 바꾼다 (0262 EP56 P37)', async () => {
    const ch = channelLive()
    const setConfigOption = vi.fn(async () => ({ configOptions: [] }))
    ch.liveTurn.acp = {
      prompt: async () => ({ messageId: 'm' }),
      cancel: async () => {},
      setConfigOption
    }
    const engine: RuntimeSessionAdapter = {
      ...adapter(ch.liveTurn),
      sendMessage: (r) => {
        r.acpClient?.update({
          sessionId: 's1',
          update: {
            sessionUpdate: 'config_option_update',
            configOptions: [
              {
                configId: 'model',
                name: 'model',
                type: 'select',
                currentValue: r.model ?? 'default',
                options: [
                  { value: 'third/only', name: 'third/only' },
                  { value: 'other/extra', name: 'other/extra' }
                ]
              }
            ]
          }
        })
        return bindClient(ch.liveTurn, r)
      }
    }
    const runtime = new SessionRuntime(engine)

    const first = collect(runtime.send({ ...req(), model: 'third/only' }))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await first

    // 연속 턴이 저장 엔진으로 다시 해석되면 살아있는 채널에도 그 모델이 포트 설정으로 가야 한다.
    const second = collect(
      runtime.send({ ...req(), text: 'next', promptUuid: 'batch-1', model: 'other/extra' })
    )
    await tick()
    expect(setConfigOption).toHaveBeenCalledWith({
      sessionId: 's1',
      configId: 'model',
      type: 'id',
      value: 'other/extra'
    })
    expect(ch.pushed).toEqual([{ text: 'next', promptUuid: 'batch-1' }])
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await second
  })

  it('후속 pushTurn 이 requirements 를 누락하지 않는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const requirements = [requirement()]

    const first = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await first

    const second = collect(
      runtime.send({ ...req(), text: 'next', promptUuid: 'batch-1', requirements })
    )
    await tick()
    expect(ch.pushed).toEqual([{ text: 'next', promptUuid: 'batch-1', requirements }])
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await second
  })

  it('후속 제출은 queue fence를 먼저 통과하고 accepted 뒤에만 commit한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const first = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await first

    const commit = vi.fn(() => true)
    const second = collect(
      runtime.send({
        ...req(),
        text: 'next',
        canSubmitInitial: () => true,
        commitInitialSubmission: commit
      })
    )
    await tick()
    expect(ch.pushed.map((item) => item.text)).toEqual(['next'])
    expect(commit).toHaveBeenCalledTimes(1)
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await second

    await expect(
      collect(
        runtime.send({
          ...req(),
          text: 'stale',
          canSubmitInitial: () => false
        })
      )
    ).rejects.toThrow('submission_stale:before-continuation')
    expect(ch.pushed.map((item) => item.text)).toEqual(['next'])
  })

  it('후속 push가 수용 전에 거절되면 채널을 격리하고 같은 제출을 fresh spawn으로 재시도할 수 있다', async () => {
    const first = channelLive()
    const fresh = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      ...adapter(first.liveTurn),
      sendMessage: (r) => bindClient(spawns++ === 0 ? first.liveTurn : fresh.liveTurn, r)
    })
    const initial = collect(runtime.send(req()))
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await initial

    first.liveTurn.pushTurn = async () => ({
      kind: 'rejectedBeforeAccept',
      reason: 'stream_closed'
    })
    const commit = vi.fn(() => true)
    const retryableRequest = {
      ...req(),
      text: 'retry-me',
      canSubmitInitial: () => true,
      commitInitialSubmission: commit
    }
    await expect(collect(runtime.send(retryableRequest))).rejects.toThrow(
      'submission_rejected:stream_closed'
    )
    expect(commit).not.toHaveBeenCalled()
    expect(first.close).toHaveBeenCalled()

    const retried = collect(runtime.send(retryableRequest))
    fresh.emit({ type: 'telemetry', sessionId: 's1' })
    await retried
    expect(spawns).toBe(2)
    expect(commit).toHaveBeenCalledTimes(1)
  })

  it('markAborted(취소)=interrupt — 턴만 멈추고 채널 생존, 잔여는 terminal 까지 드랍', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await tick()
    runtime.markAborted('user_cancelled')
    const events = await f1
    expect(events.map(eventLabel)).toEqual(['session_info_update'])
    expect(ch.interrupted).toHaveBeenCalled()
    expect(ch.close).not.toHaveBeenCalled()
    expect(runtime.cancelled).toBe(true)
    // 중단된 턴의 잔여 이벤트는 드랍되고, terminal 에서 채널이 유휴 복귀한다.
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await tick()
    expect(runtime.state).toBe('live')
    expect(runtime.channelAlive).toBe(true)
  })

  it('provider 실패 result의 terminal 복수 이벤트를 같은 프레임에 모두 배달한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const frame = collect(runtime.send(req()))
    ch.emitBatch([
      { type: 'telemetry', sessionId: 's1' },
      {
        type: 'error',
        sessionId: 's1',
        error: makeClassifiedError('stream_error', 'provider failed', { retryable: false })
      }
    ])
    expect((await frame).map(eventLabel)).toEqual(['idle(-)'])
    expect(runtime.channelAlive).toBe(true)
  })

  it('취소는 같은 provider 배치에 이미 큐잉된 후속 이벤트를 배달한 뒤 프레임을 닫는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const stream = runtime.send(req())[Symbol.asyncIterator]()
    const first = stream.next()
    ch.emitBatch([
      { type: 'message.delta', sessionId: 's1', delta: { text: 'partial' } },
      {
        type: 'error',
        sessionId: 's1',
        error: makeClassifiedError('stream_error', 'cancelled transport', { retryable: false })
      }
    ])
    expect(eventLabel((await first).value!)).toBe('running')
    expect(eventLabel((await stream.next()).value!)).toBe('agent_message_chunk')

    runtime.markAborted('user_cancelled')
    // 0364: 취소를 실패로 재표시하지 않는 것은 coordinator 몫 — 프레임에 이미 들어온 끝은 배달한다.
    const ended = await stream.next()
    expect(eventLabel(ended.value!)).toBe('idle(error)')
    expect(await stream.next()).toEqual({ done: true, value: undefined })
  })

  // 0165 D10 — 취소가 이미 큐잉된 부분 답변 꼬리와 끝을 버리지 않는지. (취소를 실패로
  // 재표시하지 않는 것은 coordinator 몫이다, 0364 session-runtime.ts:1320.)
  it('취소는 아직 소비되지 않은 delta·telemetry 를 버리지 않는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const stream = runtime.send(req())[Symbol.asyncIterator]()

    ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'A' } })
    expect(eventLabel((await stream.next()).value!)).toBe('running')
    const first = await stream.next()
    expect(chunkText(first.value!)).toBe('A')

    // 소비자가 next() 를 부르기 전에 provider 가 더 보냈다 — 프레임 큐에 적체된다.
    ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'B' } })
    ch.emitBatch([
      { type: 'telemetry', sessionId: 's1' },
      {
        type: 'error',
        sessionId: 's1',
        error: makeClassifiedError('stream_error', 'cancelled transport', { retryable: false })
      }
    ])
    await tick()

    runtime.markAborted('user_cancelled')

    const rest: ProcessorEvent[] = []
    for (;;) {
      const next = await stream.next()
      if (next.done) break
      rest.push(next.value)
    }
    // 부분 답변 꼬리(B) 보존 + 끝(idle error) 보존.
    expect(rest.map(eventLabel)).toEqual(['agent_message_chunk', 'idle(error)'])
    expect(chunkText(rest[0]!)).toBe('B')
  })

  it('pickFrameDelegates 는 프레임 위임을 **전부** 옮긴다 — 재조립 경로의 절반 누락 차단', () => {
    const noop = (): undefined => undefined
    const full = {
      ...req(),
      requestApproval: noop,
      captureInterruptReceipt: noop,
      onChannelRetired: noop,
      onSessionSchedules: noop,
      onPermissionModeChanged: noop,
      onProviderEvent: noop
    } as unknown as TurnRequest
    // listen 요청의 재조립도 현재 체인의 콜백 전량을 유지해야 한다.
    expect(Object.keys(pickFrameDelegates(full)).sort()).toEqual([
      'captureInterruptReceipt',
      'onChannelRetired',
      'onPermissionModeChanged',
      'onProviderEvent',
      'onSessionSchedules',
      'requestApproval'
    ])
    // 요청이 안 준 것은 싣지 않는다(어댑터가 "있다" 로 오인하지 않게).
    expect(pickFrameDelegates(req())).toEqual({})
  })

  // 0165 AC14 / 0364 D-050 — 취소된 응답의 꼬리는 버리되 그 끝(idle error)만 다음 프레임 앞에 온다.
  it('취소 → 재전송 을 반복해도 다음 턴 프레임에 본문 꼬리가 섞이지 않는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))

    for (let round = 0; round < 3; round += 1) {
      // ① 사용자 턴 시작 → 부분 응답 → 중단
      const cancelled = collect(runtime.send(req()))
      await tick()
      ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: `부분 ${round}` } })
      await tick()
      runtime.markAborted('user_cancelled')
      const partial = await cancelled
      expect(partial.map(eventLabel)).toEqual(['running', 'agent_message_chunk'])

      // ② interrupt 로 CLI 가 낸 실패 result — [telemetry, error] 한 배치. 취소된 턴의 잔여다.
      ch.emitBatch([
        { type: 'telemetry', sessionId: 's1' },
        {
          type: 'error',
          sessionId: 's1',
          error: makeClassifiedError('stream_error', 'interrupted', { retryable: false })
        }
      ])
      await tick()
      expect(runtime.hasUnframedBacklog).toBe(false) // 수신 턴을 깨우는 백로그는 없다

      // ③ 같은 채널에 재전송 — D-050: 버린 응답의 끝(idle error)만 앞에 오고 새 답이 이어진다.
      const next = collect(runtime.send(req()))
      await tick()
      ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: `정상 ${round}` } })
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      const events = await next
      expect(events.map(eventLabel)).toEqual([
        'idle(error)',
        'running',
        'agent_message_chunk',
        'idle(end_turn)'
      ])
      expect(chunkText(events[2]!)).toBe(`정상 ${round}`)
    }
  })

  // 0165 AC3·AC4 — channel incarnation token. 라우팅 세대 검사의 근거이므로 토큰 자체를 고정한다.
  it('channelToken 은 채널 화신 단위다 — 후속 턴에서 그대로, respawn 에서만 새로 발급', async () => {
    const first = channelLive()
    const second = channelLive()
    let spawned = 0
    const runtime = new SessionRuntime({
      ...adapter(first.liveTurn),
      sendMessage: (r) => bindClient(spawned++ === 0 ? first.liveTurn : second.liveTurn, r)
    })

    const turn1 = collect(runtime.send(req()))
    await tick()
    const token1 = runtime.channelToken
    expect(token1).not.toBeNull()
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await turn1

    // 같은 채널에 이어붙인 후속 턴은 토큰을 바꾸지 않는다.
    const turn2 = collect(runtime.send(req()))
    await tick()
    expect(runtime.channelToken).toBe(token1)
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await turn2

    // respawn(채널 교체)에서만 새 토큰.
    runtime.teardownChannel()
    const turn3 = collect(runtime.send(req()))
    await tick()
    expect(runtime.channelToken).not.toBe(token1)
    second.emit({ type: 'telemetry', sessionId: 's1' })
    await turn3
    expect(spawned).toBe(2)
  })

  it('이전 세대(구 채널)의 배치는 통째로 폐기된다 — 새 프레임에 섞이지 않는다', async () => {
    const first = channelLive()
    const second = channelLive()
    let spawned = 0
    const runtime = new SessionRuntime({
      ...adapter(first.liveTurn),
      sendMessage: (r) => bindClient(spawned++ === 0 ? first.liveTurn : second.liveTurn, r)
    })

    const turn1 = collect(runtime.send(req()))
    await tick()
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await turn1
    runtime.teardownChannel()

    const turn2 = collect(runtime.send(req()))
    await tick()
    // 구 채널이 뒤늦게 토해낸 잔여 — 세대 불일치라 새 프레임에 들어가면 안 된다.
    first.emit({ type: 'message.delta', sessionId: 's1', delta: { text: '구 채널 잔여' } })
    await tick()
    second.emit({ type: 'message.delta', sessionId: 's1', delta: { text: '새 채널' } })
    second.emit({ type: 'telemetry', sessionId: 's1' })

    const events = await turn2
    expect(events.map(eventLabel)).toEqual(['running', 'agent_message_chunk', 'idle(end_turn)'])
    expect(chunkText(events[1]!)).toBe('새 채널')
    expect(runtime.hasUnframedBacklog).toBe(false)
  })

  it('채널 교체 뒤 지각 도착한 interrupt 영수증은 발행 시점 수신자에게도 전달하지 않는다', async () => {
    const ch = channelLive()
    let resolveReceipt!: (value: { stillQueued: string[] }) => void
    ch.liveTurn.interrupt = () =>
      new Promise((resolve) => {
        resolveReceipt = resolve
      })
    const received = vi.fn()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const frame = collect(
      runtime.send({
        ...req(),
        captureInterruptReceipt: () => received
      })
    )
    ch.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await tick()
    runtime.markAborted('user_cancelled')
    await frame
    runtime.teardownChannel()
    resolveReceipt({ stillQueued: ['old-attempt'] })
    await tick()
    expect(received).not.toHaveBeenCalled()
  })

  it('채널 화신 종료 통지는 token당 한 번만 올라간다', async () => {
    const ch = channelLive()
    const retired = vi.fn()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const frame = collect(runtime.send({ ...req(), onChannelRetired: retired }))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await frame
    runtime.teardownChannel()
    runtime.close()
    expect(retired).toHaveBeenCalledTimes(1)
    expect(retired).toHaveBeenCalledWith(expect.any(Number))
  })

  it('프레임 밖의 소속 불명 이벤트는 다음 사용자 프레임과 섞지 않고 채널을 격리한다', async () => {
    const first = channelLive()
    const second = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      ...adapter(first.liveTurn),
      sendMessage: (r) => bindClient(spawns++ === 0 ? first.liveTurn : second.liveTurn, r)
    })
    const f1 = collect(runtime.send(req()))
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    // CLI 자동 픽업 턴 개시 시뮬레이트 — 프레임 없는 상태의 이벤트.
    first.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await tick()

    const f2 = collect(runtime.send({ ...req(), text: 'next' }))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    const events2 = await f2
    expect(events2.map(eventLabel)).toEqual(['running', 'idle(end_turn)'])
    expect(first.close).toHaveBeenCalled()
    expect(spawns).toBe(2)
  })

  it('close() 는 채널을 내리고 closed — 이후 send 어댑터 spawn 은 호출자 몫', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1
    runtime.close()
    expect(ch.close).toHaveBeenCalled()
    expect(runtime.state).toBe('closed')
    expect(runtime.channelAlive).toBe(false)
  })

  it('채널 스트림이 에러로 죽으면 활성 프레임에 전파되고 다음 send 는 respawn 한다', async () => {
    const ch = channelLive()
    let spawns = 0
    const second = channelLive()
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => {
        spawns += 1
        return bindClient(spawns === 1 ? ch.liveTurn : second.liveTurn, r)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const f1 = collect(runtime.send(req()))
    // 스트림 자체를 죽인다 — pump 가 프레임에 fail 을 전파한다.
    ch.liveTurn.close()
    await expect(f1).resolves.toEqual([]) // close→iterator 종료(에러 아님): 프레임 end
    expect(runtime.channelAlive).toBe(false)
    // 다음 send 는 respawn(콜드 패스).
    const f2 = collect(runtime.send(req()))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    await f2
    expect(spawns).toBe(2)
  })
})

describe('0249 VP-37 — 권한 관측 callback의 채널/프레임 위임', () => {
  it('하나의 adapter wrapper가 후속 send와 listen의 최신 callback을 호출한다', async () => {
    const ch = channelLive()
    let wrapped: TurnRequest | undefined
    const runtime = new SessionRuntime({
      ...adapter(ch.liveTurn),
      sendMessage: (request) => {
        wrapped = request
        return bindClient(ch.liveTurn, request)
      }
    })
    const first = vi.fn()
    const sent = collect(runtime.send({ ...req(), onPermissionModeChanged: first }))
    await tick()
    wrapped!.onPermissionModeChanged!('s1', 'plan')
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await sent
    expect(first).toHaveBeenCalledExactlyOnceWith('s1', 'plan')

    const second = vi.fn()
    const next = collect(runtime.send({ ...req(), onPermissionModeChanged: second }))
    await tick()
    wrapped!.onPermissionModeChanged!('s1', 'accept_edits')
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await next
    expect(second).toHaveBeenCalledExactlyOnceWith('s1', 'accept_edits')
    expect(first).toHaveBeenCalledTimes(1)

    const listener = vi.fn()
    const listening = collect(runtime.listen({ ...req(), onPermissionModeChanged: listener }))
    await tick()
    wrapped!.onPermissionModeChanged!('s1', 'bypass')
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await listening
    expect(listener).toHaveBeenCalledExactlyOnceWith('s1', 'bypass')
    expect(second).toHaveBeenCalledTimes(1)
    runtime.close()
    wrapped!.onPermissionModeChanged!('s1', 'plan')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('폐기된 adapter wrapper는 교체 채널의 callback에 늦은 보고를 전달하지 않는다', async () => {
    const channels = [channelLive(), channelLive()]
    const wrappers: TurnRequest[] = []
    const runtime = new SessionRuntime({
      ...adapter(channels[0].liveTurn),
      sendMessage: (request) => {
        wrappers.push(request)
        return bindClient(channels[wrappers.length - 1].liveTurn, request)
      }
    })
    const old = vi.fn()
    const first = collect(runtime.send({ ...req(), onPermissionModeChanged: old }))
    channels[0].emit({ type: 'telemetry', sessionId: 's1' })
    await first
    runtime.teardownChannel()
    const current = vi.fn()
    const second = collect(runtime.send({ ...req(), onPermissionModeChanged: current }))
    await tick()
    wrappers[0].onPermissionModeChanged!('s1', 'bypass')
    wrappers[1].onPermissionModeChanged!('s1', 'plan')
    channels[1].emit({ type: 'telemetry', sessionId: 's1' })
    await second
    expect(old).not.toHaveBeenCalled()
    expect(current).toHaveBeenCalledExactlyOnceWith('s1', 'plan')
    runtime.close()
  })
})

// 0118 — provider 경계 respawn: spawn-바운드 옵션(env·providerSettings) 변경 시 호출자
// (chat-turn)가 teardownChannel() 로 채널을 내리고, 다음 send 가 새 옵션으로 respawn 한다.
describe('SessionRuntime provider 경계 respawn(0118)', () => {
  it('teardownChannel() 은 유휴 채널을 내리고(상태 불변) 다음 send 가 새 env 로 respawn 한다', async () => {
    const ch = channelLive()
    const second = channelLive()
    let spawns = 0
    const requests: TurnRequest[] = []
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => {
        requests.push(r)
        spawns += 1
        return bindClient(spawns === 1 ? ch.liveTurn : second.liveTurn, r)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const f1 = collect(runtime.send({ ...req(), env: { ANTHROPIC_BASE_URL: 'old' } }))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1
    expect(runtime.channelAlive).toBe(true)

    runtime.teardownChannel()
    expect(ch.close).toHaveBeenCalled()
    expect(runtime.channelAlive).toBe(false)
    // close() 와 달리 상태머신은 건드리지 않는다 — 다음 send 가 정상 진행.
    expect(runtime.state).toBe('live')

    const requirements = [requirement()]
    const f2 = collect(runtime.send({ ...req(), env: { ANTHROPIC_BASE_URL: 'new' }, requirements }))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    await f2
    expect(spawns).toBe(2)
    expect(requests[1]?.env).toEqual({ ANTHROPIC_BASE_URL: 'new' })
    expect(requests[1]?.requirements).toBe(requirements)
  })

  it('teardownChannel() 은 unframed 백로그를 비운다 — respawn 후 프레임에 유출 금지', async () => {
    const ch = channelLive()
    const second = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => {
        spawns += 1
        return bindClient(spawns === 1 ? ch.liveTurn : second.liveTurn, r)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    // 프레임 밖 이벤트(구 채널 잔여)를 쌓은 뒤 teardown — 새 채널 프레임에 새면 안 된다.
    ch.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await tick()
    runtime.teardownChannel()

    const f2 = collect(runtime.send(req()))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    const events2 = await f2
    expect(events2.map(eventLabel)).toEqual(['running', 'idle(end_turn)'])
    expect(spawns).toBe(2)
  })
})

// 0136 — listen 턴: 입력 push 없이 살아있는 채널 프레임만 소비. 백그라운드 서브에이전트의
// CLI 자동 턴(진행·task_notification·완료 알림 턴)을 라이브 배달한다.
describe('SessionRuntime listen 턴(0136)', () => {
  const listenReq = (): TurnRequest => ({ ...req(), text: '' })

  it('idle listen 취소는 다음 예약 응답을 drain하지 않고 같은 채널에서 수신한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    try {
      const first = collect(runtime.send(req()))
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await first
      const waiting = collect(runtime.listen(listenReq()))
      await tick()
      runtime.markAborted('user_cancelled')
      await waiting
      ch.emit({
        type: 'input.received',
        sessionId: 's1',
        text: 'next cron',
        origin: { kind: 'scheduled' }
      })
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await tick()
      expect(runtime.hasUnframedBacklog).toBe(true)
      expect((await collect(runtime.listen(listenReq()))).map(eventLabel)).toEqual([
        'user_message',
        'running',
        'idle(end_turn)'
      ])
      expect(ch.close).not.toHaveBeenCalled()
    } finally {
      runtime.close()
    }
  })

  it('응답 취소 tail의 terminal은 새 수신 프레임을 해제하고 다음 예약은 보존한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    try {
      const first = collect(runtime.send(req()))
      ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'before stop' } })
      await tick()
      runtime.markAborted('user_cancelled')
      await first
      let drainEnded = false
      const resumed = collect(runtime.listen(listenReq())).then((events) => {
        drainEnded = true
        return events
      })
      await tick()
      ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'cancelled tail' } })
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await tick()
      expect(drainEnded).toBe(true)
      expect((await resumed).map(eventLabel)).toEqual(['idle(end_turn)'])
      const next = collect(runtime.listen(listenReq()))
      ch.emit({
        type: 'input.received',
        sessionId: 's1',
        text: 'next cron',
        origin: { kind: 'scheduled' }
      })
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      expect((await next).map(eventLabel)).toEqual(['user_message', 'running', 'idle(end_turn)'])
      expect(ch.close).not.toHaveBeenCalled()
    } finally {
      runtime.close()
    }
  })

  it('채널 생존 중 listen 은 push 없이 프레임을 열어 이벤트를 소비한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    const fl = collect(runtime.listen(listenReq()))
    await tick()
    expect(ch.pushed).toEqual([]) // 입력 주입 없음
    ch.emit({
      type: 'tool.call.completed',
      sessionId: 's1',
      toolRunId: 't1',
      result: {},
      isError: false
    })
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    const events = await fl
    expect(events.map(eventLabel)).toEqual(['running', 'tool_call_update', 'idle(end_turn)'])
    expect(runtime.channelAlive).toBe(true)
  })

  it('유휴 중 쌓인 백로그(unframed)를 listen 프레임이 선합류한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    // 프레임 없는 상태에서 CLI 자동 턴 이벤트가 먼저 도착(백로그).
    ch.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await tick()

    const fl = collect(runtime.listen(listenReq()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    const events = await fl
    expect(events.map(eventLabel)).toEqual(['session_info_update', 'running', 'idle(end_turn)'])
  })

  it('terminal까지 이미 쌓인 unframed 자동 턴은 listen 즉시 종료한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const first = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await first

    ch.emitBatch([
      { type: 'session.updated', sessionId: 's1', patch: {} },
      { type: 'telemetry', sessionId: 's1' }
    ])
    await tick()

    const events = await collect(runtime.listen(listenReq()))
    expect(events.map(eventLabel)).toEqual(['running', 'session_info_update', 'idle(end_turn)'])
    expect(runtime.hasUnframedBacklog).toBe(false)
  })

  it('채널이 없으면 listen 은 즉시 빈 스트림으로 종료한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    // 아직 채널 미개설(첫 send 전) — pushTurn 지원 어댑터라도 pump 미가동.
    const events = await collect(runtime.listen(listenReq()))
    expect(events).toEqual([])
    expect(ch.pushed).toEqual([])
  })

  it('endListenFrame() 직후 소속 불명 이벤트가 오면 다음 사용자 프레임 대신 새 채널을 쓴다', async () => {
    const first = channelLive()
    const second = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      ...adapter(first.liveTurn),
      sendMessage: (r) => bindClient(spawns++ === 0 ? first.liveTurn : second.liveTurn, r)
    })
    const f1 = collect(runtime.send(req()))
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    const fl = collect(runtime.listen(listenReq()))
    await tick()
    // 릴리즈 밸브 — busy send 예약이 listen 프레임을 닫는다(terminal 없이).
    runtime.endListenFrame()
    const listenEvents = await fl
    expect(listenEvents).toEqual([]) // terminal 없이 종료
    expect(runtime.channelAlive).toBe(true)

    // 밸브 직후의 held flush 턴 — 이후 도착 이벤트는 unframed 로 살아 다음 프레임에 합류한다.
    first.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await tick()
    const f2 = collect(runtime.send({ ...req(), text: 'held' }))
    await tick()
    second.emit({ type: 'telemetry', sessionId: 's1' })
    const events2 = await f2
    expect(events2.map(eventLabel)).toEqual(['running', 'idle(end_turn)'])
    expect(first.close).toHaveBeenCalled()
    expect(spawns).toBe(2)
  })

  it('endListenFrame() 은 일반(비-listen) 프레임을 닫지 않는다 (no-op)', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send(req()))
    await tick()
    // 일반 턴 프레임 진행 중 — 릴리즈 밸브는 무효여야 한다.
    runtime.endListenFrame()
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    const events = await f1
    expect(events.map(eventLabel)).toEqual(['running', 'idle(end_turn)'])
  })
})

// 0143 — CLI 메인 루프 mid-turn 추적(channelBusy) + 밸브 유예: steer 세션 사망(버그 a)의
// 런타임측 차단. mid auto-turn 에 listen 프레임을 닫고 pushTurn 하면 auto-turn 의 잔여/terminal
// 이 steer 프레임으로 오귀속되던 경로를 "busy 면 밸브 no-op → terminal 자연 마감" 으로 막는다.
describe('SessionRuntime channelBusy + 밸브 유예(0143)', () => {
  const listenReq = (): TurnRequest => ({ ...req(), text: '' })

  it('채널 관측은 자동 backlog·소비·폐기에서 갱신되고 구독 해제 후 호출하지 않는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const observed: Array<{ alive: boolean; busy: boolean; backlog: boolean }> = []
    const unsubscribe = runtime.subscribeChannelActivity(() =>
      observed.push({
        alive: runtime.channelAlive,
        busy: runtime.channelBusy,
        backlog: runtime.hasUnframedBacklog
      })
    )
    const first = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await first
    ch.emitBatch([
      { type: 'message.completed', sessionId: 's1', message: { text: 'automatic' } },
      { type: 'telemetry', sessionId: 's1' }
    ])
    await tick()
    expect(observed.at(-1)).toEqual({ alive: true, busy: false, backlog: true })
    expect((await collect(runtime.listen(listenReq()))).map(eventLabel)).toEqual([
      'running',
      'agent_message',
      'idle(end_turn)'
    ])
    expect(observed.at(-1)).toEqual({ alive: true, busy: false, backlog: false })
    runtime.close()
    expect(observed.at(-1)).toEqual({ alive: false, busy: false, backlog: false })
    unsubscribe()
    const count = observed.length
    runtime.close()
    expect(observed).toHaveLength(count)
  })

  it('비-terminal 최상위 이벤트에 busy, terminal 에 유휴로 굴린다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(ch.adapter)
    const f1 = collect(runtime.send(req()))
    await tick()
    expect(runtime.channelBusy).toBe(false) // 아직 상태·이벤트 없음
    ch.state('running')
    ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'x' } })
    await tick()
    expect(runtime.channelBusy).toBe(true)
    ch.state('idle')
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1
    expect(runtime.channelBusy).toBe(false)
  })

  it('백그라운드 스코프 이벤트(child·subagent.task)는 busy 를 켜지 않는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    const fl = collect(runtime.listen(listenReq()))
    await tick()
    // 백그라운드 태스크의 child 스트림·진행 신호만 흐르는 구간 — CLI 메인 루프는 유휴.
    ch.emit({ type: 'subagent.task', sessionId: 's1', toolUseId: 'p1', phase: 'progress' })
    ch.emit({
      type: 'tool.call.started',
      sessionId: 's1',
      toolRunId: 'c1',
      toolName: 'Bash',
      args: {},
      parentToolRunId: 'p1'
    })
    await tick()
    expect(runtime.channelBusy).toBe(false)
    // 유휴이므로 밸브는 즉시 프레임을 닫는다.
    runtime.endListenFrame()
    const events = await fl
    expect(events.map(eventLabel)).toEqual([
      'subagent_update',
      'tool_call_content_chunk',
      'subagent_update',
      'child:tool_call_update'
    ])
  })

  it('mid auto-turn 밸브는 no-op — auto-turn terminal 이 listen 프레임을 자연 마감(무손실)', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(ch.adapter)
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    const fl = collect(runtime.listen(listenReq()))
    await tick()
    // CLI 자동(알림) 턴 진행 중 — 하네스가 running 을 알리고 최상위 스트림 이벤트가 흐른다.
    ch.state('running')
    ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: '알림 턴' } })
    await tick()
    expect(runtime.channelBusy).toBe(true)
    // steer 예약(held) 릴리즈 밸브 발화 — busy 라 no-op 이어야 한다.
    runtime.endListenFrame()
    ch.emit({ type: 'message.completed', sessionId: 's1', message: { text: '알림 턴' } })
    await tick()
    ch.state('idle')
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    // auto-turn 의 전체 이벤트(terminal 포함)가 listen 프레임에 귀속된다 — steer 프레임 오귀속 없음.
    const events = await fl
    expect(events.map(eventLabel)).toEqual([
      'running',
      'running',
      'agent_message_chunk',
      'agent_message',
      'idle(-)'
    ])
    expect(runtime.channelBusy).toBe(false)

    // 이후 held flush 턴은 깨끗한 유휴 채널에서 시작한다.
    const f2 = collect(runtime.send({ ...req(), text: 'held' }))
    await tick()
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    const events2 = await f2
    expect(events2.map(eventLabel)).toEqual(['idle(end_turn)', 'running', 'idle(end_turn)'])
  })

  it('hasUnframedBacklog — 프레임 밖 적체를 노출하고 openFrame 합류로 소진된다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send(req()))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1
    expect(runtime.hasUnframedBacklog).toBe(false)

    ch.emit({ type: 'session.updated', sessionId: 's1', patch: {} })
    await tick()
    expect(runtime.hasUnframedBacklog).toBe(true)

    const fl = collect(runtime.listen(listenReq()))
    await tick()
    expect(runtime.hasUnframedBacklog).toBe(false) // 백로그 선합류
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    const events = await fl
    expect(events.map(eventLabel)).toEqual(['session_info_update', 'running', 'idle(end_turn)'])
  })

  it('teardownChannel/채널 사망은 busy 를 해제한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(ch.adapter)
    const f1 = collect(runtime.send(req()))
    await tick()
    ch.state('running')
    ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'x' } })
    await tick()
    expect(runtime.channelBusy).toBe(true)
    runtime.teardownChannel()
    expect(runtime.channelBusy).toBe(false)
    await f1.catch(() => undefined)
  })
})

// 0125 — spawn 시점 providerSettings 기록 수명: 콜드 스폰에서 기록, pushTurn 재사용은 불변,
// teardown/채널 사망에서 해제. 내용 비교 판정 자체는 features/harnesses(순수 함수) 소관.
describe('SessionRuntime spawn settings 기록(0125)', () => {
  const settingsOf = (token: string): NonNullable<TurnRequest['providerSettings']> => ({
    providerKey: 'claude-gateway',
    provider: 'gateway',
    sourceRevision: 'rev',
    settings: { env: { ANTHROPIC_AUTH_TOKEN: token } }
  })

  it('콜드 스폰이 주입본을 기록하고, pushTurn 후속 턴은 기록을 바꾸지 않는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const spawned = settingsOf('old')
    const f1 = collect(runtime.send({ ...req(), providerSettings: spawned }))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1
    expect(runtime.spawnedProviderSettings).toBe(spawned)

    // 후속 턴이 새 해석본을 실어도 pushTurn 경로는 spawn-바운드 기록을 갱신하지 않는다.
    const f2 = collect(
      runtime.send({ ...req(), text: 'next', providerSettings: settingsOf('rotated') })
    )
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f2
    expect(runtime.spawnedProviderSettings).toBe(spawned)
  })

  it('콜드 스폰은 이번 턴의 엔진 settings 를 어댑터 요청에 그대로 싣는다', async () => {
    const ch = channelLive()
    const sent: TurnRequest[] = []
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (request) => {
        sent.push(request)
        return bindClient(ch.liveTurn, request)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const settings = settingsOf('turn')
    const done = collect(runtime.send({ ...req(), providerSettings: settings }))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await done
    expect(sent).toHaveLength(1)
    expect(sent[0]?.providerSettings).toBe(settings)
  })

  it('teardownChannel() 은 기록을 해제하고, respawn 이 새 주입본을 기록한다', async () => {
    const ch = channelLive()
    const second = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => {
        spawns += 1
        return bindClient(spawns === 1 ? ch.liveTurn : second.liveTurn, r)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const f1 = collect(runtime.send({ ...req(), providerSettings: settingsOf('old') }))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    runtime.teardownChannel()
    expect(runtime.spawnedProviderSettings).toBeUndefined()

    const rotated = settingsOf('rotated')
    const f2 = collect(runtime.send({ ...req(), providerSettings: rotated }))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    await f2
    expect(spawns).toBe(2)
    expect(runtime.spawnedProviderSettings).toBe(rotated)
  })

  it('채널 스트림 사망(finishPump)도 기록을 해제한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(runtime.send({ ...req(), providerSettings: settingsOf('old') }))
    ch.liveTurn.close()
    await f1
    expect(runtime.channelAlive).toBe(false)
    expect(runtime.spawnedProviderSettings).toBeUndefined()
  })
})

// 0128 — spawn 시점 model 기록 수명: 콜드 스폰에서 기록, pushTurn 재사용은 불변, teardown/
// 채널 사망에서 해제. 모델 변경 respawn 판정(chat-turn)은 이 기록과 이번 턴 해석 model 비교.
describe('SessionRuntime spawn model 기록(0128)', () => {
  it('콜드 스폰이 model 을 기록하고, pushTurn 후속 턴은 기록을 바꾸지 않는다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(
      runtime.send({ ...req(), model: 'sonnet', permissionModel: 'claude-sonnet-5-5' })
    )
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1
    expect(runtime.spawnedModel).toBe('sonnet')
    expect(runtime.spawnedPermissionModel).toBe('claude-sonnet-5-5')

    // 후속 턴이 다른 model 을 실어도 pushTurn 경로는 spawn-바운드 기록을 갱신하지 않는다
    // (라이브 setModel 은 실제 생성 모델을 못 바꾸므로 respawn 판정은 chat-turn 이 소유).
    const f2 = collect(runtime.send({ ...req(), text: 'next', model: 'haiku' }))
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f2
    expect(runtime.spawnedModel).toBe('sonnet')
    expect(runtime.spawnedPermissionModel).toBe('claude-sonnet-5-5')
  })

  it('teardownChannel() 은 기록을 해제하고, respawn 이 새 model 을 기록한다', async () => {
    const ch = channelLive()
    const second = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => {
        spawns += 1
        return bindClient(spawns === 1 ? ch.liveTurn : second.liveTurn, r)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const f1 = collect(
      runtime.send({ ...req(), model: 'sonnet', permissionModel: 'claude-sonnet-5-5' })
    )
    ch.emit({ type: 'telemetry', sessionId: 's1' })
    await f1

    runtime.teardownChannel()
    expect(runtime.spawnedModel).toBeUndefined()
    expect(runtime.spawnedPermissionModel).toBeUndefined()

    const f2 = collect(runtime.send({ ...req(), model: 'haiku' }))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    await f2
    expect(spawns).toBe(2)
    expect(runtime.spawnedModel).toBe('haiku')
    expect(runtime.spawnedPermissionModel).toBe('haiku')
  })

  it('채널 스트림 사망(finishPump)도 기록을 해제한다', async () => {
    const ch = channelLive()
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    const f1 = collect(
      runtime.send({ ...req(), model: 'sonnet', permissionModel: 'claude-sonnet-5-5' })
    )
    ch.liveTurn.close()
    await f1
    expect(runtime.channelAlive).toBe(false)
    expect(runtime.spawnedModel).toBeUndefined()
    expect(runtime.spawnedPermissionModel).toBeUndefined()
  })
})

// 인수 2·6(c) — 모드-불변 소비자 계약. Persistent 구현(P1) 없이 검증하기 위해,
// 동일 send() 표면에 close 정책만 주입 가능한 FakeSessionRuntime 으로 "소비자가 close 정책에
// 무지함"을 본다 (보강 4). OneShot=terminal 관측 시 self-close, fake-persistent=수명 유지.
function isTerminal(ev: LegacySessionEvent): boolean {
  return ev.type === 'telemetry' || ev.type === 'error' || ev.type === 'turn.aborted'
}

type ClosePolicy = 'oneshot' | 'persistent'

class FakeSessionRuntime implements GovernedLiveTurn {
  readonly closeLog: number[] = []
  private aborted: AbortCause = null
  private emitted = 0

  constructor(
    private readonly script: LegacySessionEvent[],
    private readonly policy: ClosePolicy
  ) {}

  // 소비자 표면 — SessionRuntime.send() 와 동일 시그니처.
  async *send(): AsyncIterable<LegacySessionEvent> {
    try {
      for (const ev of this.script) {
        this.emitted += 1
        yield ev
        if (this.policy === 'oneshot' && isTerminal(ev)) this.close()
      }
    } finally {
      // OneShot 은 종료 시 멱등 close(백스톱), persistent 는 수명을 유지한다.
      if (this.policy === 'oneshot') this.close()
    }
  }

  close(): void {
    this.closeLog.push(this.emitted)
  }
  setPermissionMode = async (): Promise<void> => {}
  async interrupt(): Promise<void> {
    this.markAborted('user_cancelled')
  }
  setModel = async (): Promise<void> => {}
  stopTask = async (): Promise<void> => {}
  async backgroundTask(): Promise<boolean> {
    return false
  }
  markAborted(cause: Exclude<AbortCause, null>): void {
    this.aborted = cause
  }
  get cancelled(): boolean {
    return this.aborted === 'user_cancelled'
  }
}

// send.ts 소비 루프의 순수 모델 — close 정책을 분기하지 않고 send() 스트림만 본다.
// 실제 consumer(persist·sendChatEvent·promote)가 의존하는 것은 이벤트 순서뿐임을 고정한다.
async function consume(runtime: { send: () => AsyncIterable<LegacySessionEvent> }): Promise<{
  seen: string[]
  persisted: LegacySessionEvent[]
}> {
  const seen: string[] = []
  const persisted: LegacySessionEvent[] = []
  for await (const ev of runtime.send()) {
    seen.push(ev.type)
    persisted.push(ev)
  }
  return { seen, persisted }
}

describe('SessionRuntime mode-invariance (인수 2·6c)', () => {
  const script: LegacySessionEvent[] = [
    { type: 'session.updated', sessionId: 's1' } as LegacySessionEvent,
    { type: 'telemetry', sessionId: 's1' }
  ]

  it('consumer output is identical across close policies', async () => {
    const oneshot = await consume(new FakeSessionRuntime([...script], 'oneshot'))
    const persistent = await consume(new FakeSessionRuntime([...script], 'persistent'))
    expect(oneshot.seen).toEqual(['session.updated', 'telemetry'])
    expect(oneshot.seen).toEqual(persistent.seen)
    expect(oneshot.persisted).toEqual(persistent.persisted)
  })

  it('close policy difference is internal only (OneShot self-closes, persistent stays open)', async () => {
    const oneshot = new FakeSessionRuntime([...script], 'oneshot')
    const persistent = new FakeSessionRuntime([...script], 'persistent')
    await consume(oneshot)
    await consume(persistent)
    // OneShot 은 terminal 관측 시 close(소비자 무관), persistent 는 close 하지 않는다.
    expect(oneshot.closeLog.length).toBeGreaterThan(0)
    expect(persistent.closeLog).toEqual([])
  })
})

describe('SessionRuntime runtime tool revision (0158)', () => {
  it('clears the spawn metadata after a one-shot turn completes', async () => {
    const runtime = new SessionRuntime(
      adapter(live([{ type: 'telemetry', sessionId: 's1' }])),
      'oneshot'
    )
    const request: TurnRequest = {
      ...req(),
      model: 'sonnet',
      extensions: { ...req().extensions, runtimeTools: { revision: 7, servers: new Map() } }
    }

    await collect(runtime.send(request))

    expect(runtime.channelAlive).toBe(false)
    expect(runtime.spawnedProviderSettings).toBeUndefined()
    expect(runtime.spawnedModel).toBeUndefined()
    expect(runtime.spawnedRuntimeToolsRevision).toBeUndefined()
  })

  it('records the spawn revision and clears it for forced and stream-end teardown', async () => {
    const first = channelLive()
    const second = channelLive()
    let spawns = 0
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (r) => bindClient(spawns++ === 0 ? first.liveTurn : second.liveTurn, r),
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const withRevision = (revision: number): TurnRequest => ({
      ...req(),
      extensions: {
        ...req().extensions,
        agentProfileKey: `work:${revision}`,
        runtimeTools: { revision, servers: new Map() }
      }
    })
    const recorded = runtime as unknown as { spawnedRuntimeToolsRevision?: number }

    const firstAttempt = collect(runtime.send(withRevision(3)))
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await firstAttempt
    expect(recorded.spawnedRuntimeToolsRevision).toBe(3)
    expect(runtime.spawnedAgentProfileKey).toBe('work:3')

    runtime.teardownChannel()
    expect(recorded.spawnedRuntimeToolsRevision).toBeUndefined()
    expect(runtime.spawnedAgentProfileKey).toBeUndefined()

    const secondAttempt = collect(runtime.send(withRevision(4)))
    second.liveTurn.close()
    await secondAttempt
    expect(recorded.spawnedRuntimeToolsRevision).toBeUndefined()
    expect(runtime.spawnedAgentProfileKey).toBeUndefined()
  })

  it('uses the fresh automatic-continuation snapshot for both stale detection and respawn request', async () => {
    const first = channelLive()
    const second = channelLive()
    const sent: TurnRequest[] = []
    let spawns = 0
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (request) => {
        sent.push(request)
        return bindClient(spawns++ === 0 ? first.liveTurn : second.liveTurn, request)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const firstRequest: TurnRequest = {
      ...req(),
      extensions: { ...req().extensions, runtimeTools: { revision: 3, servers: new Map() } }
    }
    const continuationRequest: TurnRequest = {
      ...req(),
      text: 'automatic continuation',
      extensions: { ...req().extensions, runtimeTools: { revision: 4, servers: new Map() } }
    }

    const firstAttempt = collect(runtime.send(firstRequest))
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await firstAttempt

    expect(
      decideRespawn({
        channelAlive: runtime.channelAlive,
        providerBoundaryChanged: false,
        providerSettingsChanged: false,
        runtimeEnvChanged: false,
        // 이 케이스는 도구 revision 축만 본다 — worktree 폴백은 일어나지 않았다.
        executionCwdRecovered: false,
        spawnedRuntimeToolsRevision: runtime.spawnedRuntimeToolsRevision,
        runtimeToolsRevision: continuationRequest.extensions.runtimeTools?.revision
      })
    ).toBe(true)

    runtime.teardownChannel()
    const continuationAttempt = collect(runtime.send(continuationRequest))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    await continuationAttempt

    expect(sent[1]?.extensions.runtimeTools).toBe(continuationRequest.extensions.runtimeTools)
    expect(sent[1]?.extensions.runtimeTools?.revision).toBe(4)
  })
})

// 0212 r3 — **`turn.live` 전달 홉의 인자 충실도**(§10 EP-14 지점 2 · verify r2 D11).
//
// IPC 핸들러가 `turn.live.backgroundTask(req.toolUseId)` 를 부르는 것은 이미 잠겼다
// (`app/chat-turn.background-subagent.test.ts`). 그러나 그 테스트는 포트를 mock 하므로
// **production 에서 그 포트인 여기**를 지나지 않는다 — r2 검증에서 이 네 줄은 인자를
// 오염시켜도(`toolUseId + '-x'`) 본문을 통째로 폐기해도(`return false`) 278파일 2790케이스가
// 전건 초록이었다. 네 forwarder 는 같은 형상의 형제라 함께 잠근다.
//
// **인자를 두 번 서로 다른 값으로 넘긴다** — 한 번이면 상수로 굳힌 전달도 통과한다.
describe('SessionRuntime — live 전달 홉 (0212 §10 EP-14)', () => {
  type ForwardSpy = {
    setPermissionMode: Mock<(mode: NormalizedPermissionMode) => Promise<void>>
    setModel: Mock<(model?: string) => Promise<void>>
    stopTask: Mock<(taskId: string) => Promise<void>>
    backgroundTask: Mock<(toolUseId?: string) => Promise<boolean>>
  }

  function spiedLive(moved: boolean): { turn: LiveTurn; spy: ForwardSpy } {
    const spy: ForwardSpy = {
      setPermissionMode: vi.fn(async () => {}),
      setModel: vi.fn(async () => {}),
      stopTask: vi.fn(async () => {}),
      backgroundTask: vi.fn(async () => moved)
    }
    let client: AcpClientPort | undefined
    const turn: LiveTurn = {
      // 소비를 멈춘 채로 두려면 스트림이 끝나면 안 된다 — terminal 을 내면 `consumeTurnScoped`
      // 의 finally 가 `this.live = null` 로 홉을 끊는다.
      run: async () => {
        client?.update({
          sessionId: 's1',
          update: {
            sessionUpdate: 'agent_message_chunk',
            messageId: 'm1',
            content: { type: 'text', text: 'a' }
          }
        })
        await new Promise(() => {})
        return { unbound: [] }
      },
      close: vi.fn(),
      interrupt: async () => undefined,
      ...spy
    }
    clientBinders.set(turn, (nextClient) => {
      client = nextClient
    })
    return { turn, spy }
  }

  // 턴을 첫 이벤트에서 멈춘 상태로 만든다 — 그 지점에서 `this.live` 가 채워져 있다(`:351`).
  async function runtimeWithLive(
    moved = true
  ): Promise<{ runtime: SessionRuntime; spy: ForwardSpy; done: () => Promise<void> }> {
    const { turn, spy } = spiedLive(moved)
    const runtime = new SessionRuntime(adapter(turn))
    const stream = runtime.send(req())[Symbol.asyncIterator]()
    await stream.next()
    return { runtime, spy, done: async () => void (await stream.return?.(undefined)) }
  }

  it('backgroundTask 는 받은 toolUseId 를 그대로 넘기고 반환을 그대로 돌려준다', async () => {
    const { runtime, spy, done } = await runtimeWithLive(true)

    expect(await runtime.backgroundTask('use1')).toBe(true)
    expect(await runtime.backgroundTask('use2')).toBe(true)

    expect(spy.backgroundTask.mock.calls).toEqual([['use1'], ['use2']])
    await done()
  })

  it('backgroundTask 는 live 의 false 를 삼키지 않는다 — 핸들러가 그것으로 reject 한다', async () => {
    const { runtime, spy, done } = await runtimeWithLive(false)

    expect(await runtime.backgroundTask('use1')).toBe(false)
    expect(spy.backgroundTask.mock.calls).toEqual([['use1']])
    await done()
  })

  it('live 가 없으면 포트에 닿지 않고 false 다 — 도달 후 거절과 구분된다', async () => {
    const { turn, spy } = spiedLive(true)
    const runtime = new SessionRuntime(adapter(turn))

    expect(await runtime.backgroundTask('use1')).toBe(false)
    expect(spy.backgroundTask).not.toHaveBeenCalled()
  })

  it('stopTask 는 받은 taskId 를 그대로 넘긴다 (0204 중단 경로)', async () => {
    const { runtime, spy, done } = await runtimeWithLive()

    await runtime.stopTask('task-1')
    await runtime.stopTask('task-2')

    expect(spy.stopTask.mock.calls).toEqual([['task-1'], ['task-2']])
    await done()
  })

  it('stopTask rejects after channel retirement instead of acknowledging no request', async () => {
    const { runtime, done } = await runtimeWithLive()
    runtime.close()
    await expect(runtime.stopTask('task-1')).rejects.toThrow('No live channel')
    await done()
  })

  it('r4 permission update fails when no channel exists', async () => {
    const { turn, spy } = spiedLive(true)
    const runtime = new SessionRuntime(adapter(turn))
    await expect(runtime.setPermissionMode('default')).rejects.toThrow('No live channel')
    expect(spy.setPermissionMode).not.toHaveBeenCalled()
  })

  it('r4 an old raw channel reply does not succeed after retirement', async () => {
    const { runtime, spy, done } = await runtimeWithLive()
    let finish!: () => void
    spy.setPermissionMode.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve
      })
    )
    const update = runtime.setPermissionMode('default')
    runtime.teardownChannel()
    finish()
    await expect(update).rejects.toThrow('Live channel changed')
    await done()
  })

  it('setModel·setPermissionMode 도 받은 값을 그대로 넘긴다 — 같은 형상의 형제 홉이다', async () => {
    const { runtime, spy, done } = await runtimeWithLive()

    await runtime.setModel('opus')
    await runtime.setModel('sonnet')
    await runtime.setPermissionMode('plan')
    await runtime.setPermissionMode('accept_edits')

    expect(spy.setModel.mock.calls).toEqual([['opus'], ['sonnet']])
    expect(spy.setPermissionMode.mock.calls).toEqual([['plan'], ['accept_edits']])
    await done()
  })
})

describe('SessionRuntime extra directory scope snapshot', () => {
  it('uses the same new scope for the adapter request and host tool context after respawn', async () => {
    const first = channelLive()
    const second = channelLive()
    const sent: TurnRequest[] = []
    const runtime = new SessionRuntime({
      id: 'claude',
      complete: async () => '',
      sendMessage: (request) => {
        sent.push(request)
        return bindClient(sent.length === 1 ? first.liveTurn : second.liveTurn, request)
      },
      classifyError: (err) => makeClassifiedError('stream_error', String(err), { retryable: true })
    })
    const firstAttempt = collect(runtime.send({ ...req(), extraDirs: ['C:/old'] }))
    first.emit({ type: 'telemetry', sessionId: 's1' })
    await firstAttempt
    expect(runtime.spawnedExtraDirs).toEqual(['C:/old'])
    expect(sent[0].runtimeToolContext?.extraDirs).toEqual(sent[0].extraDirs)
    runtime.teardownChannel()
    expect(runtime.spawnedExtraDirs).toBeUndefined()
    const next = ['C:/old', 'C:/new']
    const secondAttempt = collect(runtime.send({ ...req(), extraDirs: next }))
    second.emit({ type: 'telemetry', sessionId: 's1' })
    await secondAttempt
    expect(sent[1].extraDirs).toEqual(next)
    expect(sent[1].runtimeToolContext?.extraDirs).toEqual(next)
    expect(runtime.spawnedExtraDirs).toEqual(next)
    next.push('C:/uncommitted')
    expect(runtime.spawnedExtraDirs).toEqual(['C:/old', 'C:/new'])
    runtime.close()
  })
})

it('0231 provider lane survives draining and is never forwarded as transcript', async () => {
  const ch = channelLive()
  const runtime = new SessionRuntime(ch.adapter)
  const seen: (BackgroundFact | ProviderMessageRecord)[] = []
  const iter = runtime
    .send({ ...req(), onProviderEvent: (event) => seen.push(event) })
    [Symbol.asyncIterator]()
  const first = iter.next()
  ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'before' } })
  await first
  await iter.return?.()
  const raw: ProviderMessageRecord = {
    type: 'provider.message',
    sessionId: 's1',
    source: { generation: 'g1', sequence: 1, receivedAt: 1, replay: false },
    raw: { secret: 'not transcript' }
  }
  ch.emitProvider([raw])
  await tick()
  expect(seen).toEqual([raw])
  runtime.close()
  expect(seen).toContainEqual(
    expect.objectContaining({
      type: 'background.connection',
      source: expect.objectContaining({ generation: 'g1' }),
      state: 'terminated'
    })
  )
})

it('0363 스폰 세션 id 가 없으면 비재생 값의 세션 id 가 채널 종료 사실의 세션이 되고, 세션 id 가 빈 값은 그것을 바꾸지 않는다', async () => {
  const ch = channelLive()
  const runtime = new SessionRuntime(ch.adapter)
  const seen: (BackgroundFact | ProviderMessageRecord)[] = []
  const iter = runtime
    .send({ ...req(), sessionId: null, onProviderEvent: (event) => seen.push(event) })
    [Symbol.asyncIterator]()
  const first = iter.next()
  ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'before' } })
  await first
  await iter.return?.()
  const record = (sessionId: string, sequence: number): ProviderMessageRecord => ({
    type: 'provider.message',
    sessionId,
    source: { generation: 'g1', sequence, receivedAt: sequence, replay: false },
    raw: {}
  })
  ch.emitProvider([record('s1', 1), record('', 2)])
  await tick()
  expect(seen).toEqual([record('s1', 1), record('', 2)])
  runtime.close()
  expect(seen.at(-1)).toEqual(
    expect.objectContaining({ type: 'background.connection', sessionId: 's1', state: 'terminated' })
  )
})

it('0231 failed retirement observation cannot strand the live channel', async () => {
  const log = vi.spyOn(getLogger().child('engine'), 'error')
  const ch = channelLive()
  const runtime = new SessionRuntime(ch.adapter)
  const retired = vi.fn()
  const running = collect(
    runtime.send({
      ...req(),
      onChannelRetired: retired,
      onProviderEvent: (event) => {
        if (event.type === 'background.connection' && event.state === 'terminated')
          throw new Error('raw secret disk failure')
      }
    })
  )
  ch.emitProvider([
    {
      type: 'background.snapshot',
      sessionId: 's1',
      source: { generation: 'g1', sequence: 0, receivedAt: 1, replay: false },
      tasks: []
    }
  ])
  ch.emit({ type: 'telemetry', sessionId: 's1' })
  await running
  expect(() => runtime.close()).not.toThrow()
  expect(ch.close).toHaveBeenCalledTimes(1)
  expect(runtime.channelToken).toBeNull()
  expect(runtime.providerGeneration).toBeUndefined()
  expect(retired).toHaveBeenCalledTimes(1)
  expect(log).toHaveBeenCalledWith('engine.channel.retirement-observer.failed', undefined, {
    provider: 'claude'
  })
  expect(JSON.stringify(log.mock.calls)).not.toContain('raw secret')
  log.mockRestore()
})

it('0363 턴-스코프 소비는 관찰 실패를 다음 묶음에서 원문 없이 던지고 그 묶음을 내지 않는다', async () => {
  let client: AcpClientPort | undefined
  let lifecycle = createAcpLifecycle(undefined, 's1')
  const content = createAcpContent()
  const turn: LiveTurn = {
    ...live([]),
    run: runBatches(
      (async function* () {
        client?.extension?.({
          sessionId: 's1',
          update: {
            sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE,
            record: {
              type: 'provider.message',
              sessionId: 's1',
              source: { generation: 'g1', sequence: 0, receivedAt: 1, replay: false },
              raw: { private: true }
            }
          }
        })
        const events: LegacySessionEvent[] = [{ type: 'telemetry', sessionId: 's1' }]
        applyAcpSignals(lifecycle, signalsFor(content, events))
        yield { sequence: 0, events }
      })(),
      lifecycle
    )
  }
  const runtime = new SessionRuntime({
    ...adapter(turn),
    sendMessage: (request) => {
      client = request.acpClient
      lifecycle = createAcpLifecycle(client, 's1')
      return turn
    }
  })
  const seen: ProcessorEvent[] = []
  const consume = async (): Promise<void> => {
    for await (const event of runtime.send({
      ...req(),
      onProviderEvent: () => {
        throw new Error('raw private payload')
      }
    }))
      seen.push(event)
  }
  const error = await consume().then(
    () => undefined,
    (reason: unknown) => reason
  )
  expect(String(error)).toBe('Error: Provider event observation failed')
  expect(seen).toEqual([])
})

it('0231 idle provider observation failure retires the query without logging raw error details', async () => {
  const warning = vi.spyOn(getLogger().child('engine'), 'warn')
  const ch = channelLive()
  const runtime = new SessionRuntime(ch.adapter)
  const running = collect(
    runtime.send({
      ...req(),
      onProviderEvent: () => {
        throw new Error('raw private payload')
      }
    })
  )
  ch.emit({ type: 'telemetry', sessionId: 's1' })
  await running
  ch.emitProvider([
    {
      type: 'provider.message',
      sessionId: 's1',
      source: { generation: 'g1', sequence: 0, receivedAt: 1, replay: false },
      raw: { private: true }
    }
  ])
  await tick()
  expect(ch.close).toHaveBeenCalledTimes(1)
  expect(runtime.channelToken).toBeNull()
  expect(JSON.stringify(warning.mock.calls)).not.toContain('raw private payload')
  expect(warning).toHaveBeenCalledWith(
    'engine.channel.error',
    expect.objectContaining({ message: 'Error: Provider event observation failed' })
  )
  warning.mockRestore()
})

it('0231 provider-only idle batches do not start a main response or enter the next frame', async () => {
  const ch = channelLive()
  const runtime = new SessionRuntime(ch.adapter)
  const seen: (BackgroundFact | ProviderMessageRecord)[] = []
  const running = collect(runtime.send({ ...req(), onProviderEvent: (event) => seen.push(event) }))
  ch.emit({ type: 'telemetry', sessionId: 's1' })
  await running
  ch.emitProvider([
    {
      type: 'background.snapshot',
      sessionId: 's1',
      source: { generation: 'g1', sequence: 1, receivedAt: 1, replay: false },
      tasks: []
    }
  ])
  await tick()
  expect(seen).toHaveLength(1)
  const next = collect(runtime.send({ ...req(), onProviderEvent: (event) => seen.push(event) }))
  ch.emit({ type: 'telemetry', sessionId: 's1' })
  expect((await next).map(eventLabel)).toEqual(['running', 'idle(end_turn)'])
  expect(ch.pushed).toHaveLength(1)
  runtime.close()
})

it('0231 main cancel preserves child frames received before the interrupt terminal', async () => {
  const ch = channelLive()
  const runtime = new SessionRuntime(adapter(ch.liveTurn))
  const running = collect(runtime.send(req()))
  ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'main' } })
  await tick()
  runtime.markAborted('user_cancelled')
  await running
  const child: LegacySessionEvent = {
    type: 'message.reasoning',
    sessionId: 's1',
    parentToolRunId: 'agent',
    text: 'still thinking'
  }
  ch.emit(child)
  ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'cancelled tail' } })
  ch.emit({ type: 'telemetry', sessionId: 's1' })
  await tick()
  const next = collect(runtime.listen(req()))
  ch.emit({ type: 'telemetry', sessionId: 's1' })
  expect((await next).map(eventLabel)).toEqual([
    'subagent_update',
    'tool_call_content_chunk',
    'child:agent_thought',
    'idle(end_turn)',
    'running',
    'idle(end_turn)'
  ])
  runtime.close()
})

describe('SessionRuntime native resource generation', () => {
  it('forwards applied native revision only for the live channel', async () => {
    const ch = channelLive()
    ch.liveTurn.nativeResourcesApplied = (revision) => revision === 'own'
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    try {
      expect(runtime.nativeResourcesApplied('own')).toBe(false)
      const first = collect(runtime.send(req()))
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await first
      expect(runtime.nativeResourcesApplied('own')).toBe(true)
      expect(runtime.nativeResourcesApplied('external')).toBe(false)
      runtime.teardownChannel()
      expect(runtime.nativeResourcesApplied('own')).toBe(false)
    } finally {
      runtime.close()
    }
  })
  it('serializes the next submission behind an idle configuration operation and fences a retired channel', async () => {
    const ch = channelLive()
    let finish!: (result: 'applied') => void
    let guard!: () => boolean
    const reconcile = vi.fn((_revision: string, valid: () => boolean) => {
      guard = valid
      return new Promise<'applied'>((resolve) => {
        finish = resolve
      })
    })
    ch.liveTurn.reconcileNativeResources = reconcile
    const policy = { files: () => ['native-root/settings'], read: async () => ({ revision: 'r' }) }
    ch.liveTurn.projectResourcePolicy = () => policy
    const runtime = new SessionRuntime(adapter(ch.liveTurn))
    try {
      const first = collect(runtime.send(req()))
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await first
      expect(runtime.projectResourcePolicy()).toBe(policy)
      expect(await runtime.reconcileNativeResources('r', () => false)).toBe('pending')
      expect(reconcile).not.toHaveBeenCalled()
      const applying = runtime.reconcileNativeResources('r', () => true)
      expect(guard()).toBe(true)
      const sends = ch.pushed.length
      const next = collect(runtime.send(req()))
      await tick()
      expect(ch.pushed).toHaveLength(sends)
      finish('applied')
      await applying
      await tick()
      expect(ch.pushed).toHaveLength(sends + 1)
      ch.emit({ type: 'telemetry', sessionId: 's1' })
      await next
      const final = runtime.reconcileNativeResources('r2', () => true)
      runtime.teardownChannel()
      expect(guard()).toBe(false)
      finish('applied')
      await final
    } finally {
      runtime.close()
    }
  })
  async function setup(): Promise<{
    runtime: SessionRuntime
    nativeResources: Mock<() => Promise<{ state: 'connected'; generation: string; items: never[] }>>
    done(): Promise<void>
  }> {
    const ch = channelLive()
    const nativeResources = vi.fn(async () => ({
      state: 'connected' as const,
      generation: 'gen-B',
      items: []
    }))
    Object.assign(ch.liveTurn, { providerGeneration: 'gen-B', nativeResources })
    const runtime = new SessionRuntime(ch.adapter)
    const stream = runtime.send(req())[Symbol.asyncIterator]()
    ch.emit({ type: 'message.delta', sessionId: 's1', delta: { text: 'a' } })
    await stream.next()
    return {
      runtime,
      nativeResources,
      done: async () => {
        await stream.return?.(undefined)
      }
    }
  }
  it('reads the same live generation and disconnects on retirement', async () => {
    const { runtime, done } = await setup()
    expect(await runtime.nativeResources()).toEqual({
      state: 'connected',
      generation: 'gen-B',
      items: []
    })
    runtime.close()
    expect(await runtime.nativeResources()).toEqual({ state: 'disconnected', items: [] })
    await done()
  })
  it('rejects a late read result after channel retirement', async () => {
    const { runtime, nativeResources, done } = await setup()
    let finish!: () => void
    nativeResources.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ state: 'connected', generation: 'gen-B', items: [] })
        })
    )
    const pending = runtime.nativeResources()
    runtime.teardownChannel()
    finish()
    await expect(pending).rejects.toThrow('바뀌었습니다')
    await done()
  })
})

it('rejects a stale spawn admission before recording a spawn, building tool context or sending', async () => {
  const sendMessage = vi.fn(() => live([]))
  const runtime = new SessionRuntime({ ...adapter(live([])), sendMessage })
  const info = vi.spyOn(getLogger().child('engine'), 'info')
  const rollback = vi.fn()
  try {
    await expect(
      collect(
        runtime.send({
          ...req(),
          canSubmitInitial: () => false,
          rollbackInitialSubmission: rollback
        })
      )
    ).rejects.toThrow('submission_stale:before-spawn')
    expect(sendMessage).not.toHaveBeenCalled()
    expect(info.mock.calls.map(([event]) => event)).not.toContain('engine.spawn.started')
    expect(rollback).toHaveBeenCalledOnce()
    expect((runtime as unknown as { runtimeToolContext: unknown }).runtimeToolContext).toBeNull()
  } finally {
    info.mockRestore()
  }
})

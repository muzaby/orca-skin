// 0352 표 C6 — OpenCode 채널 설정 명세(MD-04 · VP-06·09).
import type { Event } from '@opencode-ai/sdk/v2/client'
import { describe, expect, it, vi } from 'vitest'
import type {
  AcpSessionConfigOption,
  AcpUpdateSessionNotification
} from '../../../../shared/acp/v2'
import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
import { ACP_INTERNAL_ERROR, ACP_INVALID_PARAMS, AcpPortError } from '../../common/acp-port'
import type { TurnRequest } from '../../common/turn'
import { openCodeEvent as event } from './adapter.testfixture'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

function eventQueue(): { push(value: Event): void; iterator: AsyncIterableIterator<Event> } {
  const items: Event[] = []
  let wake: (() => void) | undefined
  const iterator = {
    async next(): Promise<IteratorResult<Event>> {
      while (items.length === 0) await new Promise<void>((resolve) => (wake = resolve))
      return { done: false, value: items.shift()! }
    },
    async return(): Promise<IteratorResult<Event>> {
      return { done: true, value: undefined }
    },
    [Symbol.asyncIterator]() {
      return this
    }
  }
  return {
    push(value) {
      items.push(value)
      const w = wake
      wake = undefined
      w?.()
    },
    iterator
  }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(
  opts: {
    reqOverrides?: Partial<TurnRequest>
    agents?: () => Promise<{ name: string }[]>
    models?: () => Promise<{ id: string; variants: string[] }[]>
    commands?: () => Promise<{ name: string }[]>
    deferConnect?: boolean
  } = {}
) {
  const queue = eventQueue()
  const updates: AcpSessionConfigOption[][] = []
  const promptAsync = vi.fn<
    (body: Record<string, unknown>, opts?: unknown) => Promise<Record<string, never>>
  >(async () => ({}))
  const commandFn = vi.fn(async () => ({}))
  const connection = {
    client: {
      session: {
        promptAsync,
        command: commandFn,
        abort: vi.fn(async () => ({})),
        create: vi.fn(async () => ({ data: { id: 'ses_new' } }))
      },
      permission: { reply: vi.fn(async () => ({})) }
    },
    prepare: async () => undefined,
    commands: opts.commands ?? (async () => []),
    agents: opts.agents ?? (async () => [{ name: 'build' }, { name: 'plan' }]),
    models:
      opts.models ??
      (async () => [
        { id: 'anthropic/sonnet', variants: ['high', 'max'] },
        { id: 'anthropic/haiku', variants: [] }
      ]),
    mcp: async () => [],
    events: () => queue.iterator,
    mcpControl: {
      submit: async (_signal: AbortSignal, dispatch: (ids: string[]) => Promise<void>) =>
        dispatch([]),
      observeActivity: () => () => undefined,
      resourceActivityChanged: () => undefined,
      knownServers: () => []
    }
  } as unknown as OpenCodeClientLease
  let releaseConnect: ((lease: OpenCodeClientLease) => void) | undefined
  const connect = opts.deferConnect
    ? () => new Promise<OpenCodeClientLease>((resolve) => (releaseConnect = resolve))
    : async () => connection

  const req = {
    sessionId: 's1',
    cwd: 'C:/work',
    text: 'initial',
    extensions: { skills: [] },
    acpClient: {
      update: (note: AcpUpdateSessionNotification) => {
        if (note.update.sessionUpdate === 'config_option_update') {
          updates.push(note.update.configOptions)
        }
      }
    },
    ...opts.reqOverrides
  } as unknown as TurnRequest

  queue.push(event('server.connected', {}))
  const live: LiveTurn = openCodeChannel(req, connect)
  void (async () => {
    try {
      for await (const batch of live.eventBatches as AsyncIterable<ProviderMessageBatch>) void batch
    } catch {
      // ignore close
    }
  })()
  return {
    live,
    updates,
    promptAsync,
    commandFn,
    queue,
    release: () => releaseConnect?.(connection),
    close: () => {
      live.close()
    }
  }
}

const code = async (p: Promise<unknown>): Promise<number | undefined> =>
  p.then(
    () => undefined,
    (e: unknown) => (e instanceof AcpPortError ? e.error.code : NaN)
  )

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 10))

describe('openCodeChannel — 설정 옵션 (표 C6 · VP-06·09)', () => {
  it('연결 전에는 에이전트·변형 변경이 -32602 이다', async () => {
    const r = rig({ deferConnect: true })
    expect(
      await code(
        r.live.acp!.setConfigOption!({
          sessionId: 's1',
          configId: 'agent',
          type: 'id',
          value: 'plan'
        })
      )
    ).toBe(ACP_INVALID_PARAMS)
    expect(
      await code(
        r.live.acp!.setConfigOption!({
          sessionId: 's1',
          configId: 'variant',
          type: 'id',
          value: 'high'
        })
      )
    ).toBe(ACP_INVALID_PARAMS)
    r.release()
    await tick()
    await r.close()
  })

  it('에이전트·변형의 default 받음과 목록 읽기 실패 시 -32603 을 낸다', async () => {
    const r = rig({
      reqOverrides: { harnessAgent: 'plan', modelVariant: 'high', model: 'anthropic/sonnet' },
      agents: async () => {
        throw new Error('agents unavailable')
      },
      models: async () => {
        throw new Error('models unavailable')
      }
    })
    await tick()

    expect(
      await code(
        r.live.acp!.setConfigOption!({
          sessionId: 's1',
          configId: 'agent',
          type: 'id',
          value: 'build'
        })
      )
    ).toBe(ACP_INTERNAL_ERROR)
    expect(
      await code(
        r.live.acp!.setConfigOption!({
          sessionId: 's1',
          configId: 'variant',
          type: 'id',
          value: 'max'
        })
      )
    ).toBe(ACP_INTERNAL_ERROR)

    // default 는 목록 조회 없이 받는다
    const aRes = await r.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'agent',
      type: 'id',
      value: 'default'
    })
    const vRes = await r.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'variant',
      type: 'id',
      value: 'default'
    })
    expect(aRes.configOptions.find((o) => o.configId === 'agent')?.currentValue).toBe('default')
    expect(vRes.configOptions.find((o) => o.configId === 'variant')?.currentValue).toBe('default')
    await r.close()
  })

  it('변형 선택지가 지금 모델의 변형이고, 모델 선택지 없으면 아무 모델이나 받는다', async () => {
    const r = rig({ reqOverrides: { model: 'anthropic/sonnet' } })
    await tick()

    const vRes = await r.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'variant',
      type: 'id',
      value: 'max'
    })
    const variantOpt = vRes.configOptions.find((o) => o.configId === 'variant')
    expect(variantOpt?.type === 'select' ? variantOpt.options : undefined).toEqual([
      { value: 'default', name: '기본' },
      { value: 'high', name: 'high' },
      { value: 'max', name: 'max' }
    ])

    // modelOptions 가 없으면 아무 모델이나 받는다
    await r.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'model',
      type: 'id',
      value: 'anthropic/haiku'
    })
    // haiku 에는 high 변형이 없다 → -32602
    expect(
      await code(
        r.live.acp!.setConfigOption!({
          sessionId: 's1',
          configId: 'variant',
          type: 'id',
          value: 'high'
        })
      )
    ).toBe(ACP_INVALID_PARAMS)
    await r.close()
  })

  it('초기값·에이전트 선택지·미등록 모델 변형 -32602·기본값 미전송을 지킨다', async () => {
    const empty = rig({
      commands: async () => [{ name: 'cmd' }]
    })
    await tick()
    expect(empty.updates[0]?.map((o) => [o.configId, o.currentValue])).toEqual([
      ['model', 'default'],
      ['agent', 'default'],
      ['variant', 'default']
    ])
    await empty.live.pushTurn!({ text: 'plain' })
    await tick()
    const emptyArg = empty.promptAsync.mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(emptyArg.model).toBeUndefined()
    expect(emptyArg.agent).toBeUndefined()
    expect(emptyArg.variant).toBeUndefined()

    // 빈 문자열 모델은 configured() 에서 undefined 로 걸러진다 (command payload 확인)
    await empty.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'model',
      type: 'id',
      value: ''
    })
    await empty.live.pushTurn!({ text: '/cmd hi' })
    await tick()
    expect(empty.commandFn).toHaveBeenLastCalledWith(
      expect.objectContaining({ command: 'cmd', model: undefined }),
      expect.anything()
    )
    await empty.close()

    const defaults = rig({
      reqOverrides: { model: 'anthropic/sonnet', harnessAgent: 'plan', modelVariant: 'high' }
    })
    await tick()
    expect(defaults.updates[0]?.map((o) => [o.configId, o.currentValue])).toEqual([
      ['model', 'anthropic/sonnet'],
      ['agent', 'plan'],
      ['variant', 'high']
    ])

    // agentChoices 가 채워지면 options 에 포함된다
    const aRes = await defaults.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'agent',
      type: 'id',
      value: 'build'
    })
    const agentOpt = aRes.configOptions.find((o) => o.configId === 'agent')
    expect(agentOpt?.type === 'select' ? agentOpt.options : undefined).toEqual([
      { value: 'default', name: '기본' },
      { value: 'build', name: 'build' },
      { value: 'plan', name: 'plan' }
    ])

    // default 로 되돌리고 push 하면 agent/variant 를 싣지 않는다
    await defaults.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'agent',
      type: 'id',
      value: 'default'
    })
    await defaults.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'variant',
      type: 'id',
      value: 'default'
    })
    await defaults.live.pushTurn!({ text: 'plain' })
    await tick()
    const plainArg = defaults.promptAsync.mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(plainArg.agent).toBeUndefined()
    expect(plainArg.variant).toBeUndefined()

    // models() 에 없는 모델일 때 variant 요청은 -32603 이 아니라 -32602 다
    await defaults.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'model',
      type: 'id',
      value: 'unknown/model'
    })
    expect(
      await code(
        defaults.live.acp!.setConfigOption!({
          sessionId: 's1',
          configId: 'variant',
          type: 'id',
          value: 'high'
        })
      )
    ).toBe(ACP_INVALID_PARAMS)
    await defaults.close()
  })

  it('setModel 은 다음 prompt 모델로 싣고, 보내는 때 없어진 에이전트를 뺀다', async () => {
    let availableAgents = [{ name: 'build' }, { name: 'plan' }]
    const r = rig({
      reqOverrides: { model: 'anthropic/sonnet' },
      agents: async () => availableAgents
    })
    await tick()
    await r.live.acp!.setConfigOption!({
      sessionId: 's1',
      configId: 'agent',
      type: 'id',
      value: 'plan'
    })
    await r.live.setModel('anthropic/haiku')
    // 에이전트 목록에서 plan 이 사라짐
    availableAgents = [{ name: 'build' }]
    await r.live.pushTurn!({ text: 'next' })
    await tick()

    expect(r.promptAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({
        model: { providerID: 'anthropic', modelID: 'haiku' }
      }),
      expect.anything()
    )
    const lastCallArg = r.promptAsync.mock.calls.at(-1)?.[0] as Record<string, unknown>
    expect(lastCallArg.agent).toBeUndefined()
    await r.close()
  })
})

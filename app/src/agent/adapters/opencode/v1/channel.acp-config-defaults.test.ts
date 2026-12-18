// 0352 IT-04 · AR-02 — OpenCode 채널의 기본값 설정(보호 시험 · 설계 턴 작성(ΔV1), 구현자 수정 불가). 에이전트·변형을
// `default` 로 되돌리면 다음 prompt 에 그 필드가 실리지 않는다(0352 전과 같은 기본값 — verify 1 D1). 흉내 연결 모양은 IT-02 와 같다.
import type { Event } from '@opencode-ai/sdk/v2/client'
import { expect, it, vi } from 'vitest'
import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
import type { AcpClientPort } from '../../common/acp-port'
import type { TurnRequest } from '../../common/turn'
import { openCodeEvent as event } from './adapter.testfixture'
import { AcpPortError } from '../../common/acp-port'
import { openCodeChannel } from './channel'
import type { OpenCodeClientLease } from './session-context'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))

type Note =
  Parameters<AcpClientPort['update']>[0] | Parameters<NonNullable<AcpClientPort['extension']>>[0]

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
function harness() {
  const queue = eventQueue()
  const notes: Note[] = []
  const promptAsync = vi.fn(async () => ({}))
  const connection = {
    client: {
      session: {
        promptAsync,
        abort: vi.fn(async () => ({})),
        create: vi.fn(async () => ({ data: { id: 'ses_new' } }))
      },
      permission: { reply: vi.fn(async () => ({})) }
    },
    prepare: async () => undefined,
    commands: async () => [],
    agents: async () => [{ name: 'build' }, { name: 'plan' }],
    models: async () => [
      { id: 'anthropic/sonnet', variants: ['high'] },
      { id: 'anthropic/haiku', variants: [] }
    ],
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
  const req = {
    sessionId: 's1',
    cwd: 'C:/work',
    text: 'initial',
    model: 'anthropic/sonnet',
    modelOptions: [
      { value: 'anthropic/sonnet', name: 'sonnet' },
      { value: 'anthropic/haiku', name: 'haiku' }
    ],
    extensions: { skills: [] },
    acpClient: {
      update: (note: Note) => notes.push(note),
      extension: (note: Note) => notes.push(note)
    }
  } as unknown as TurnRequest
  queue.push(event('server.connected', {}))
  const live: LiveTurn = openCodeChannel(req, async () => connection)
  void (async () => {
    try {
      for await (const batch of live.eventBatches as AsyncIterable<ProviderMessageBatch>) void batch
    } catch {
      // 닫힘은 시험의 대상이 아니다.
    }
  })()
  return { queue, notes, promptAsync, live }
}

const waitState = (fn: () => void): Promise<void> => vi.waitFor(fn, { interval: 2 })
type Prompt = { model?: { providerID: string; modelID: string }; agent?: string; variant?: string }
const configOf = (note: Note): Record<string, string> | undefined =>
  note.update.sessionUpdate === 'config_option_update'
    ? Object.fromEntries(
        note.update.configOptions.map((option) => [option.configId, String(option.currentValue)])
      )
    : undefined
const code = async (promise: Promise<unknown>): Promise<number | undefined> =>
  promise.then(
    () => undefined,
    (error: unknown) => (error instanceof AcpPortError ? error.error.code : NaN)
  )

it('0352 IT-04 OpenCode 채널 — 변형·에이전트를 default 로 되돌리면 다음 prompt 에 싣지 않는다', async () => {
  const h = harness()
  await waitState(() => expect(h.promptAsync.mock.calls.length).toBe(1))
  const port = h.live.acp!
  const set = (configId: string, value: string): Promise<unknown> =>
    port.setConfigOption!({ sessionId: 's1', configId, type: 'id', value })
  const prompt = (n: number): Prompt => (h.promptAsync.mock.calls[n] as unknown as [Prompt])[0]

  await set('variant', 'high')
  await set('agent', 'plan')
  await h.live.pushTurn!({ text: 'second' })
  await waitState(() => expect(h.promptAsync.mock.calls.length).toBe(2))
  expect([prompt(1).variant, prompt(1).agent]).toEqual(['high', 'plan'])

  await set('variant', 'default')
  await set('agent', 'default')
  const configs = h.notes
    .map(configOf)
    .filter((config): config is Record<string, string> => config !== undefined)
  expect(configs.at(-1)).toEqual({
    model: 'anthropic/sonnet',
    agent: 'default',
    variant: 'default'
  })
  await h.live.pushTurn!({ text: 'third' })
  await waitState(() => expect(h.promptAsync.mock.calls.length).toBe(3))
  expect(prompt(2).variant).toBeUndefined()
  expect(prompt(2).agent).toBeUndefined()
  expect(await code(set('variant', 'nope'))).toBe(-32602)
  h.live.close()
})

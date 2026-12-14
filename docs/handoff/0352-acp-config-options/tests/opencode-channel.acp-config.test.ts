// 0352 IT-02 · AR-02 — OpenCode 채널의 설정 옵션(보호 시험 · 설계 턴 작성, 구현자 수정 불가). 모델·에이전트·변형을
// 포트 설정 옵션으로 알리고 바꾸며, 바꾼 값은 다음 prompt 에 실린다. 에이전트·변형은 OpenCode 목록으로 확인하고 모델은
// 이 채널 공급자의 선택지로 확인한다. 흉내 연결 모양은 0351 IT-02 와 같다(CLI 없음).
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

it('0352 IT-02 OpenCode 채널 — 설정 옵션으로 바꾼 모델·에이전트는 다음 prompt 에 실리고, 받지 않는 값은 -32602 다', async () => {
  const h = harness()
  await waitState(() => expect(h.promptAsync.mock.calls.length).toBe(1))
  const first = (h.promptAsync.mock.calls[0] as unknown as [Prompt])[0]
  expect(first.model).toEqual({ providerID: 'anthropic', modelID: 'sonnet' })
  expect(first.agent).toBeUndefined()
  expect(first.variant).toBeUndefined()
  const announced = h.notes
    .map(configOf)
    .filter((config): config is Record<string, string> => config !== undefined)
  expect(announced[0]).toEqual({ model: 'anthropic/sonnet', agent: 'default', variant: 'default' })

  const port = h.live.acp!
  const set = (configId: string, value: string): Promise<unknown> =>
    port.setConfigOption!({ sessionId: 's1', configId, type: 'id', value })
  await set('agent', 'plan')
  await set('variant', 'high')
  expect(await code(set('variant', 'nope'))).toBe(-32602)
  expect(await code(set('agent', 'ghost'))).toBe(-32602)
  expect(await code(set('model', 'other/model'))).toBe(-32602)
  expect(await code(set('permission_mode', 'plan'))).toBe(-32602)
  await set('model', 'anthropic/haiku')
  const configs = h.notes
    .map(configOf)
    .filter((config): config is Record<string, string> => config !== undefined)
  expect(configs.at(-1)).toEqual({ model: 'anthropic/haiku', agent: 'plan', variant: 'high' })

  await h.live.pushTurn!({ text: 'next' })
  await waitState(() => expect(h.promptAsync.mock.calls.length).toBe(2))
  const second = (h.promptAsync.mock.calls[1] as unknown as [Prompt])[0]
  expect(second.model).toEqual({ providerID: 'anthropic', modelID: 'haiku' })
  expect(second.agent).toBe('plan')
  // 변형은 모델마다 다르다 — haiku 에 없는 high 는 실리지 않는다(보내는 때의 목록 확인, 지금과 같다).
  expect(second.variant).toBeUndefined()
  h.live.close()
})

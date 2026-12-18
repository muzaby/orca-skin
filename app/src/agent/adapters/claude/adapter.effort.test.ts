import { loadClaudeSdk } from './sdk'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'

const { queryMock, applyFlagSettings, calls } = vi.hoisted(() => {
  const calls: string[] = []
  const applyFlagSettings = vi.fn(async (_settings: { effortLevel: string }) => {
    void _settings
    calls.push('apply')
  })
  return {
    calls,
    applyFlagSettings,
    queryMock: vi.fn((_req: unknown) => {
      void _req
      // 출력 스트림은 턴이 닫힐 때까지 열려 있다 — 바로 끝나면 구동기가 입력 스트림을 닫아 밀어넣기가 거부된다(SDK 와 같다).
      let end!: () => void
      const ended = new Promise<void>((resolve) => (end = resolve))
      return {
        async *[Symbol.asyncIterator]() {
          await ended
        },
        setPermissionMode: vi.fn(),
        interrupt: vi.fn(() => end()),
        setModel: vi.fn(),
        close: vi.fn(() => end()),
        applyFlagSettings
      }
    })
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))
vi.mock('./streaming-input', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./streaming-input')>()
  return {
    ...actual,
    createSessionInputStream: (...args: Parameters<typeof actual.createSessionInputStream>) => {
      const input = actual.createSessionInputStream(...args)
      return {
        ...input,
        push: (...next: Parameters<typeof input.push>) => {
          calls.push('push')
          return input.push(...next)
        }
      }
    }
  }
})

import { ClaudeAdapter } from './adapter'
import type { TurnRequest } from '../common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'
import { sendPrepared } from './prepared.testfixture'
import { acpCall } from '../common/acp-records.testfixture'
import { methods } from '../common/acp-sdk'

const baseReq = (): TurnRequest => ({
  sessionId: null,
  text: 'hello',
  cwd: '/tmp',
  extensions: {
    skills: []
  }
})

const channels: LiveTurn[] = []
const spawn = async (effort: TurnRequest['effort'] = 'high'): Promise<LiveTurn> => {
  const channel = await sendPrepared(new ClaudeAdapter(), {
    ...baseReq(),
    ...(effort ? { effort } : {})
  })
  channels.push(channel)
  return channel
}

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  applyFlagSettings.mockImplementation(async () => {
    calls.push('apply')
  })
})
afterEach(() => {
  for (const channel of channels.splice(0)) channel.close()
})

describe('ClaudeAdapter — effort', () => {
  it('TurnRequest.effort 를 SDK query options 로 전달한다', async () => {
    await spawn('xhigh')
    expect(queryMock).toHaveBeenCalledTimes(1)
    expect(queryMock.mock.calls[0]?.[0]).toHaveProperty('options.effort', 'xhigh')
  })

  it('0246 AC10 — same spawn effort and undefined do not apply settings', async () => {
    const channel = await spawn('medium')
    await acpCall(channel, methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'effort',
      type: 'id',
      value: 'medium'
    })
    await channel.pushTurn!({ text: 'same' })
    await channel.pushTurn!({ text: 'unspecified' })
    expect(applyFlagSettings).not.toHaveBeenCalled()
    expect(calls).toEqual(['push', 'push'])
  })

  it('0246 AC10 — applies a changed effort exactly once via setConfigOption before pushing input', async () => {
    const channel = await spawn()
    await acpCall(channel, methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'effort',
      type: 'id',
      value: 'low'
    })
    expect(await channel.pushTurn!({ text: 'next' })).toEqual({ kind: 'accepted' })
    expect(applyFlagSettings).toHaveBeenCalledExactlyOnceWith({ effortLevel: 'low' })
    expect(calls).toEqual(['apply', 'push'])
    await acpCall(channel, methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'effort',
      type: 'id',
      value: 'low'
    })
    await channel.pushTurn!({ text: 'same' })
    expect(applyFlagSettings).toHaveBeenCalledTimes(1)
    expect(calls).toEqual(['apply', 'push', 'push'])
  })

  it('0246 AC10 — rejected setter fails setConfigOption and retries the same value', async () => {
    const channel = await spawn()
    applyFlagSettings.mockRejectedValueOnce(new Error('fixture setter failure'))
    await expect(
      acpCall(channel, methods.agent.session.setConfigOption, {
        sessionId: 's',
        configId: 'effort',
        type: 'id',
        value: 'low'
      })
    ).rejects.toThrow('fixture setter failure')
    expect(calls).toEqual([])
    await acpCall(channel, methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'effort',
      type: 'id',
      value: 'low'
    })
    expect(await channel.pushTurn!({ text: 'retry' })).toEqual({ kind: 'accepted' })
    expect(applyFlagSettings).toHaveBeenCalledTimes(2)
    expect(calls).toEqual(['apply', 'push'])
  })

  it('keeps applied effort local to each channel and waits for setter acknowledgement', async () => {
    const first = await spawn()
    const second = await spawn()
    let acknowledge: (() => void) | undefined
    applyFlagSettings.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          acknowledge = resolve
        })
    )
    const pending = acpCall(first, methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'effort',
      type: 'id',
      value: 'low'
    })
    expect(calls).toEqual([])
    await vi.waitFor(() => expect(acknowledge).toBeDefined())
    acknowledge!()
    await pending
    await first.pushTurn!({ text: 'next' })
    expect(calls).toEqual(['push'])
    await acpCall(second, methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'effort',
      type: 'id',
      value: 'low'
    })
    await second.pushTurn!({ text: 'next' })
    expect(applyFlagSettings).toHaveBeenCalledTimes(2)
    expect(calls).toEqual(['push', 'apply', 'push'])
  })
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import type { LiveTurn } from '../../../node/adapters/common/types'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import { concurrencyFixture } from './concurrency-identity.testfixture'

// Real buildTurnRequest + SessionRuntime + TurnCoordinator + PendingMessageQueue with a reserved
// initial prompt. Only the SDK stream is replaced.
const runningState: AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'running' }
const idleState: AcpSessionUpdate = {
  sessionUpdate: 'state_update',
  state: 'idle',
  stopReason: 'end_turn'
}

afterEach(() => vi.useRealTimers())

function failingLive(message: string): LiveTurn {
  return {
    agent: fakeAcpAgent().agent,
    run: async () => {
      throw new Error(message)
    },
    close: () => {},
    setPermissionMode: async () => {},
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
}

function endingLive(...updates: AcpSessionUpdate[]): LiveTurn {
  const fake = fakeAcpAgent()
  return {
    agent: fake.agent,
    run: async () => {
      for (const update of updates) fake.client.update({ sessionId: 's1', update })
      return { unbound: [] }
    },
    close: () => {},
    setPermissionMode: async () => {},
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
}

const promptText = (call: unknown): string => (call as [{ text: string }])[0].text

function setup(): ReturnType<typeof concurrencyFixture> & {
  samples: string[]
  errors: () => string[]
  retries: () => number
} {
  vi.useFakeTimers()
  const f = concurrencyFixture({ initial: 'question' })
  const samples: string[] = []
  f.pendingMessages.subscribe(() => {
    samples.push(
      f.pendingMessages.hasSubmitted('s1')
        ? 'submitted'
        : f.pendingMessages.canCommitMany('s1', f.initialBatches())
          ? 'submitting'
          : 'other'
    )
  })
  return Object.assign(f, {
    samples,
    errors: () =>
      f.events
        .filter((ev) => ev.type === 'session.state' && ev.oo?.error !== undefined)
        .map((ev) => (ev as { oo: { error: { message: string } } }).oo.error.message),
    retries: () =>
      f.events.filter((ev) => ev.type === 'session.notice' && ev.oo?.retry !== undefined).length
  })
}

const noStale = (f: ReturnType<typeof setup>): void => {
  expect(f.errors().filter((message) => message.includes('submission_stale:'))).toEqual([])
}

describe('turn retry resends the same reserved input (0301 R-02)', () => {
  it('A retries a zero-event stream failure on a new spawn and completes', async () => {
    const f = setup()
    f.sendMessage.mockImplementationOnce(() => failingLive('stream broke'))
    const running = f.run()
    try {
      await vi.advanceTimersByTimeAsync(0)
      // 실패한 채널을 다 내린 뒤에 재시도를 정한다.
      await f.runtime.retired()
      await vi.advanceTimersByTimeAsync(0)
      expect(f.retries()).toBe(1)
      const atRetry = f.samples.length
      await vi.advanceTimersByTimeAsync(999)
      expect(f.samples.length).toBe(atRetry)
      await vi.advanceTimersByTimeAsync(1)
      expect(f.sendMessage).toHaveBeenCalledTimes(2)
      f.emit(
        runningState,
        {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'm1',
          content: { type: 'text', text: 'answer' }
        },
        idleState
      )
      await vi.advanceTimersByTimeAsync(0)
      await running
      expect(f.samples.slice(0, 3)).toEqual(['submitted', 'submitting', 'submitted'])
      expect(
        f.events.some(
          (ev) =>
            ev.type === 'session.state' &&
            ev.acp?.sessionUpdate === 'state_update' &&
            ev.acp.state === 'idle' &&
            ev.acp.stopReason === 'end_turn'
        )
      ).toBe(true)
      expect(f.errors()).toEqual([])
      const prompts = f.sendMessage.mock.calls.map(
        (call) => (call as unknown as [{ promptUuid?: string }])[0].promptUuid
      )
      expect(prompts).toEqual([f.initialBatches()[0].uuid, f.initialBatches()[0].uuid])
      noStale(f)
    } finally {
      f.cleanup()
      await running
    }
  })

  it('B ends with the original error after every retry failed', async () => {
    const f = setup()
    f.sendMessage.mockImplementation(() => failingLive('stream broke'))
    const running = f.run()
    try {
      await vi.runAllTimersAsync()
      await running
      expect(f.retries()).toBe(2)
      expect(f.sendMessage).toHaveBeenCalledTimes(3)
      expect(f.errors()).toEqual([String(new Error('stream broke'))])
      noStale(f)
    } finally {
      f.cleanup()
      await running
    }
  })

  it('C a synchronous spawn failure returns the input to held and shows the original error without a retry', async () => {
    const f = setup()
    f.sendMessage.mockImplementation(() => {
      throw new Error('Claude 네이티브 확장 설정을 읽을 수 없습니다.')
    })
    const running = f.run()
    try {
      await vi.runAllTimersAsync()
      await running
      expect(f.retries()).toBe(0)
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      expect(f.errors()).toEqual([
        String(new Error('Claude 네이티브 확장 설정을 읽을 수 없습니다.'))
      ])
      expect(f.pendingMessages.pending('s1')).toHaveLength(1)
      noStale(f)
    } finally {
      f.cleanup()
      await running
    }
  })

  it('D a reservation taken by another path during backoff ends with the original error', async () => {
    const f = setup()
    f.sendMessage.mockImplementationOnce(() => failingLive('stream broke'))
    const running = f.run()
    try {
      await vi.advanceTimersByTimeAsync(0)
      expect(f.retries()).toBe(1)
      f.pendingMessages.orphanUnconfirmed('s1')
      await vi.runAllTimersAsync()
      await running
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      expect(f.errors()).toEqual([String(new Error('stream broke'))])
      noStale(f)
    } finally {
      f.cleanup()
      await running
    }
  })

  it('E a Stop during backoff keeps the reservation submitted without a new spawn', async () => {
    const f = setup()
    f.sendMessage.mockImplementationOnce(() => failingLive('stream broke'))
    const running = f.run()
    try {
      await vi.advanceTimersByTimeAsync(0)
      expect(f.retries()).toBe(1)
      await f.stop()
      await vi.runAllTimersAsync()
      await running
      expect(f.sendMessage).toHaveBeenCalledTimes(1)
      expect(f.pendingMessages.hasSubmitted('s1')).toBe(true)
      expect(f.errors()).toEqual([])
    } finally {
      f.cleanup()
      await running
    }
  })
  // post-turn 가드 I1(0301 ΔV1 VP-18) — 실패 입력의 자동 재전송 차단은 중단되지 않은 턴에만 걸린다.
  it('F a send-now interrupt during a synchronous spawn failure still flushes the returned input', async () => {
    const f = setup()
    f.sendMessage.mockImplementationOnce(() => {
      f.active().abortContinuation = 'send-now'
      f.active().controller.abort()
      throw new Error('spawn failed')
    })
    const running = f.run()
    try {
      await vi.advanceTimersByTimeAsync(0)
      expect(f.sendMessage).toHaveBeenCalledTimes(2)
      expect(promptText(f.sendMessage.mock.calls[1])).toContain('question')
      expect(f.sendMessage.mock.calls).toMatchObject([
        [{ signal: { aborted: true } }],
        [{ signal: { aborted: false } }]
      ])
      f.emit(
        runningState,
        {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'm1',
          content: { type: 'text', text: 'answer' }
        },
        idleState
      )
      await vi.runAllTimersAsync()
      await running
      expect(f.retries()).toBe(0)
    } finally {
      f.cleanup()
      await running
    }
  })

  it('H a flush turn that fails synchronously keeps its own input held and stops the chain', async () => {
    const f = setup()
    f.sendMessage.mockImplementationOnce(() => {
      f.queueHeld('later', 'held-1')
      return endingLive(
        runningState,
        {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'm1',
          content: { type: 'text', text: 'a' }
        },
        idleState
      )
    })
    f.sendMessage.mockImplementationOnce(() => {
      throw new Error('flush spawn failed')
    })
    const running = f.run()
    try {
      await vi.runAllTimersAsync()
      await running
      expect(f.sendMessage).toHaveBeenCalledTimes(2)
      expect(promptText(f.sendMessage.mock.calls[1])).toContain('later')
      expect(f.pendingMessages.pending('s1').map((item) => item.id)).toEqual(['held-1'])
      expect(f.errors()).toEqual([String(new Error('flush spawn failed'))])
      expect(f.retries()).toBe(0)
    } finally {
      f.cleanup()
      await running
    }
  })
})

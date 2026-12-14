import { describe, expect, it } from 'vitest'
import type { AcpPromptRequest, AcpPromptResponse } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { acpPromptUnsentError, type AcpAgentPort } from '../../adapters/common/acp-port'
import type { TurnRequest } from '../../adapters/common/turn'
import { SessionRuntime } from './session-runtime'

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
const never = (): Promise<AcpPromptResponse> => new Promise(() => undefined)

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function createFixture(
  behaviour: (request: AcpPromptRequest, respond: () => void) => Promise<AcpPromptResponse> = (
    _req,
    respond
  ) => {
    respond()
    return never()
  }
) {
  const prompts: AcpPromptRequest[] = []
  let closes = 0
  const open = (): LiveTurn => {
    let wake: (() => void) | null = null
    const queue: ProviderMessageBatch[] = []
    const respond = (): void => {
      queue.push({ sequence: queue.length, events: [{ type: 'telemetry', sessionId: 's1' }] })
      wake?.()
    }
    const acp: AcpAgentPort = {
      prompt: (request) => {
        prompts.push(request)
        return behaviour(request, respond)
      },
      cancel: async () => {}
    }
    return {
      eventBatches: (async function* () {
        for (;;) {
          while (queue.length > 0) yield queue.shift()!
          await new Promise<void>((resolve) => {
            wake = resolve
          })
        }
      })(),
      close: () => {
        closes += 1
      },
      setPermissionMode: async () => {},
      interrupt: async () => undefined,
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false,
      acp
    }
  }
  const adapter = {
    id: 'claude',
    acpPrompt: true as const,
    complete: async () => '',
    sendMessage: open,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const send = async (patch: Partial<TurnRequest> = {}): Promise<NormalizedEvent[]> => {
    const events: NormalizedEvent[] = []
    for await (const ev of runtime.send({
      sessionId: 's1',
      text: 'hello',
      cwd: '/w',
      extensions: { skills: [] },
      ...patch
    }))
      events.push(ev)
    return events
  }
  return { prompts, getCloses: () => closes, send }
}

describe('SessionRuntime.runPromptAttempt — 표 C4 (VP-04·08)', () => {
  it('콜백 없는 요청(canSubmitInitial·commitInitialSubmission·reopen·rollback 없음)도 던지지 않고 보낸다', async () => {
    const f = createFixture()
    const events = await f.send()
    expect(events.map((e) => e.type)).toEqual(['telemetry'])
    expect(f.prompts).toHaveLength(1)
  })

  it('sessionId 가 null 이면 빈 문자열로, s1 이면 s1 로 prompt 를 보낸다', async () => {
    const f = createFixture()
    await f.send({ sessionId: null })
    await tick()
    await f.send({ sessionId: 's1' })
    expect(f.prompts.map((p) => p.sessionId)).toEqual(['', 's1'])
  })

  it('이어지는 턴에서 보내기 직전 예약이 낡았으면 submission_stale:before-continuation 으로 던지고 채널을 내린다', async () => {
    const f = createFixture()
    await f.send()
    await tick()
    let checks = 0
    await expect(f.send({ canSubmitInitial: () => ++checks < 2 })).rejects.toThrow(
      'submission_stale:before-continuation'
    )
    expect(checks).toBe(2)
    expect(f.getCloses()).toBe(1)
  })

  it('스폰에서 보내기 직전 둘째 검사가 낡았으면 submission_stale:before-spawn 으로 던지고 채널을 내린다', async () => {
    const f = createFixture()
    let checks = 0
    await expect(f.send({ canSubmitInitial: () => ++checks < 2 })).rejects.toThrow(
      'submission_stale:before-spawn'
    )
    expect(checks).toBe(2)
    expect(f.getCloses()).toBe(1)
  })

  it('cause 없는 failed 거부는 포트 오류 자체를 던지고 채널을 내린다', async () => {
    const portErr = acpPromptUnsentError('failed', -32603, 'failed without cause')
    const f = createFixture(() => Promise.reject(portErr))
    await expect(f.send()).rejects.toBe(portErr)
    expect(f.getCloses()).toBe(1)
  })

  it('cause 없는 retry 거부는 포트 오류 자체를 던지고 채널은 유지한다', async () => {
    const portErr = acpPromptUnsentError('retry', -32800, 'retry without cause')
    let count = 0
    const f = createFixture((_req, respond) => {
      count += 1
      if (count === 1) return Promise.reject(portErr)
      respond()
      return never()
    })
    await expect(f.send()).rejects.toBe(portErr)
    expect(f.getCloses()).toBe(0)
  })
})

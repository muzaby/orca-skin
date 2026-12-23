import { describe, expect, it } from 'vitest'
import type { DebugMockState } from '../../../shared/ipc'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { MockAdapter } from './mock'
import type { TurnRequest } from '../common/turn'
import { connectAcp } from '../common/acp-connection.testfixture'

const extensions = { skills: [] }

async function collect(
  adapter: MockAdapter,
  req: TurnRequest
): Promise<AcpUpdateSessionNotification[]> {
  const out: AcpUpdateSessionNotification[] = []
  const live = connectAcp(adapter.sendMessage(req), {
    update: (note) => out.push(note),
    extension: () => undefined
  })
  await live.run()
  return out
}

describe('MockAdapter', () => {
  it('새 채팅은 sessionId 를 발급하고 resume 은 기존 sessionId 를 보존한다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'text_streaming',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)

    const fresh = await collect(adapter, { sessionId: null, text: 'hi', cwd: '/w', extensions })
    expect(fresh[0]?.sessionId).toMatch(/[0-9a-f-]{36}/)

    const resumed = await collect(adapter, {
      sessionId: 'existing',
      text: 'hi',
      cwd: '/w',
      extensions
    })
    expect(resumed[0]?.sessionId).toBe('existing')
  })

  it('매 턴 getState 를 읽어 scenario/context 를 반영한다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'error',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)
    const first = await collect(adapter, { sessionId: 's1', text: 'hi', cwd: '/w', extensions })
    expect(first.at(-1)?.update).toMatchObject({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'error'
    })

    state.scenarioId = 'text_streaming'
    state.contextUsageRatio = 0.95
    const second = await collect(adapter, { sessionId: 's1', text: 'hi', cwd: '/w', extensions })
    expect(second.some((n) => n.update.sessionUpdate === 'usage_update')).toBe(true)
  })

  it('interrupt 호출 시 스트림을 종료한다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'text_streaming',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)
    const out: AcpUpdateSessionNotification[] = []
    const live = connectAcp(
      adapter.sendMessage({
        sessionId: 's1',
        text: 'hi',
        cwd: '/w',
        extensions
      }),
      { update: (note) => out.push(note), extension: () => undefined }
    )
    await live.interrupt()
    await live.run()
    expect(out).toEqual([])
  })

  it('승인에 답하지 않는 client 면 approval 스텝은 거부다 — 도구를 실행하지 않는다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'tool_approval',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)
    const out = await collect(adapter, { sessionId: 's1', text: 'hi', cwd: '/w', extensions })
    expect(out.some((n) => n.update.sessionUpdate === 'tool_call_update')).toBe(false)
    expect(out.at(-1)?.update).toMatchObject({ state: 'idle', stopReason: 'end_turn' })
  })
})

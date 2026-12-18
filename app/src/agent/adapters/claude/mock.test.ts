import { describe, expect, it } from 'vitest'
import type { DebugMockState } from '../../../shared/ipc'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { MockAdapter } from './mock'
import { collectAcpTurn, type AcpUpdateBody } from '../common/acp-records.testfixture'

const extensions = { skills: [] }

// 내용 갱신(도구 · 응답 · 입력) — 상태 · 세션 정보 · 사용량 갱신은 뺀다.
const contentOf = (updates: readonly AcpUpdateBody[]): AcpUpdateBody[] =>
  updates.filter((u) => /^(tool_call|agent_|user_message)/.test(u.update.sessionUpdate))
const updatesOf = (updates: readonly AcpUpdateBody[]): AcpSessionUpdate[] =>
  updates.map((u) => u.update as AcpSessionUpdate)

describe('MockAdapter', () => {
  it('새 채팅은 sessionId 를 발급하고 resume 은 기존 sessionId 를 보존한다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'text_streaming',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)

    const fresh = await collectAcpTurn(
      adapter.sendMessage({ sessionId: null, text: 'hi', cwd: '/w', extensions })
    )
    const freshId = fresh.updates.map((u) => u.sessionId).find((id) => id !== '')
    expect(freshId).toMatch(/[0-9a-f-]{36}/)

    const resumed = await collectAcpTurn(
      adapter.sendMessage({ sessionId: 'existing', text: 'hi', cwd: '/w', extensions })
    )
    expect(resumed.updates.map((u) => u.sessionId)).toContain('existing')
  })

  it('매 턴 getState 를 읽어 scenario/context 를 반영한다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'error',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)
    const first = await collectAcpTurn(
      adapter.sendMessage({ sessionId: 's1', text: 'hi', cwd: '/w', extensions })
    )
    expect(updatesOf(first.updates).at(-1)).toMatchObject({
      sessionUpdate: 'state_update',
      stopReason: 'error'
    })

    state.scenarioId = 'text_streaming'
    state.contextUsageRatio = 0.95
    const second = await collectAcpTurn(
      adapter.sendMessage({ sessionId: 's1', text: 'hi', cwd: '/w', extensions })
    )
    expect(updatesOf(second.updates).some((u) => u.sessionUpdate === 'usage_update')).toBe(true)
  })

  it('interrupt 호출 시 스트림을 종료한다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'text_streaming',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)
    const live = adapter.sendMessage({ sessionId: 's1', text: 'hi', cwd: '/w', extensions })
    await live.interrupt()
    const collected = await collectAcpTurn(live)
    expect(contentOf(collected.updates)).toEqual([])
  })

  it('requestApproval 부재 시 approval 스텝은 자동 allow 된다', async () => {
    const state: DebugMockState = {
      enabled: true,
      scenarioId: 'tool_approval',
      contextUsageRatio: 0.3,
      log: false
    }
    const adapter = new MockAdapter(() => state)
    const collected = await collectAcpTurn(
      adapter.sendMessage({ sessionId: 's1', text: 'hi', cwd: '/w', extensions })
    )
    expect(
      updatesOf(collected.updates).some(
        (u) => u.sessionUpdate === 'tool_call_update' && u.status === 'in_progress'
      )
    ).toBe(true)
  })
})

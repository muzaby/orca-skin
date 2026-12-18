// 0357 MD-01 UT — 처리기 상태의 멈출 대상 색인(cancelTarget · toolCallSession · reset, ADR-025).
import { describe, expect, it } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { createAcpSessionState } from './acp-session-state'

const TASK = 'com.orcinus-orca/task'

describe('acp-session-state cancelTarget / toolCallSession', () => {
  it('터미널: cancel 능력 알림만 대상이고, capabilities: null · exitStatus · 능력 없음은 대상이 아니다', () => {
    const s = createAcpSessionState({ update: () => undefined })
    const u = (update: AcpSessionUpdate, sessionId = 's1'): void => s.update({ sessionId, update })

    u({ sessionUpdate: 'terminal_update', terminalId: 'b1', capabilities: { cancel: {} } })
    expect(s.cancelTarget('b1')).toEqual({ kind: 'terminal', sessionId: 's1', terminalId: 'b1' })

    u({ sessionUpdate: 'terminal_update', terminalId: 'b1', capabilities: null })
    expect(s.cancelTarget('b1')).toBeUndefined()

    u({ sessionUpdate: 'terminal_update', terminalId: 'b2', capabilities: { cancel: {} } })
    expect(s.cancelTarget('b2')).toEqual({ kind: 'terminal', sessionId: 's1', terminalId: 'b2' })
    u({ sessionUpdate: 'terminal_update', terminalId: 'b2', exitStatus: {} })
    expect(s.cancelTarget('b2')).toBeUndefined()

    u({ sessionUpdate: 'terminal_update', terminalId: 'b3', command: 'echo hi' })
    expect(s.cancelTarget('b3')).toBeUndefined()
  })

  it('합성 도구 호출: cancel 능력 + in_progress 만 대상이고, completed · failed · cancelled · 능력 없음은 대상이 아니다', () => {
    const s = createAcpSessionState({ update: () => undefined })
    const u = (update: AcpSessionUpdate, sessionId = 's1'): void => s.update({ sessionId, update })

    u({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task:w1',
      status: 'in_progress',
      capabilities: { cancel: {} }
    })
    expect(s.cancelTarget('w1')).toEqual({
      kind: 'tool_call',
      sessionId: 's1',
      toolCallId: 'task:w1'
    })

    for (const status of ['completed', 'failed', 'cancelled'] as const) {
      u({
        sessionUpdate: 'tool_call_update',
        toolCallId: `task:${status}`,
        status: 'in_progress',
        capabilities: { cancel: {} }
      })
      expect(s.cancelTarget(status)).toEqual({
        kind: 'tool_call',
        sessionId: 's1',
        toolCallId: `task:${status}`
      })
      u({ sessionUpdate: 'tool_call_update', toolCallId: `task:${status}`, status })
      expect(s.cancelTarget(status)).toBeUndefined()
    }

    u({ sessionUpdate: 'tool_call_update', toolCallId: 'task:nocap', status: 'in_progress' })
    expect(s.cancelTarget('nocap')).toBeUndefined()
  })

  it('하위 세션: cancel 능력 + taskId 만 대상이고, running 유지 · idle 제외 · 다른 작업·능력 없음 제외', () => {
    const s = createAcpSessionState({ update: () => undefined })
    const u = (update: AcpSessionUpdate, sessionId = 's1'): void => s.update({ sessionId, update })

    u({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:t1',
      capabilities: { cancel: {} },
      _meta: { [TASK]: { taskId: 'a1' } }
    })
    expect(s.cancelTarget('a1')).toEqual({ kind: 'session', sessionId: 'subagent:t1' })

    u({ sessionUpdate: 'subagent_update', sessionId: 'subagent:t1', state: { state: 'running' } })
    expect(s.cancelTarget('a1')).toEqual({ kind: 'session', sessionId: 'subagent:t1' })

    u({ sessionUpdate: 'subagent_update', sessionId: 'subagent:t1', state: { state: 'idle' } })
    expect(s.cancelTarget('a1')).toBeUndefined()

    u({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:other',
      capabilities: { cancel: {} },
      _meta: { [TASK]: { taskId: 'other' } }
    })
    u({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:nocap',
      _meta: { [TASK]: { taskId: 'q' } }
    })
    expect(s.cancelTarget('missing')).toBeUndefined()
    expect(s.cancelTarget('q')).toBeUndefined()
    expect(s.cancelTarget('other')).toEqual({ kind: 'session', sessionId: 'subagent:other' })
  })

  it('세션 추적과 reset: 하위 세션 안 터미널·도구 호출은 하위 세션 id · toolCallSession 폴백 · reset 이 모두 비운다', () => {
    const s = createAcpSessionState({ update: () => undefined })
    expect(s.toolCallSession('tc1')).toBeUndefined()

    s.update({
      sessionId: 'root-s',
      update: { sessionUpdate: 'subagent_update', sessionId: 'subagent:child' }
    })
    expect(s.toolCallSession('unknown-tc')).toBe('root-s')

    s.update({
      sessionId: 'subagent:child',
      update: {
        sessionUpdate: 'terminal_update',
        terminalId: 'b-child',
        capabilities: { cancel: {} }
      }
    })
    expect(s.cancelTarget('b-child')).toEqual({
      kind: 'terminal',
      sessionId: 'subagent:child',
      terminalId: 'b-child'
    })

    s.update({
      sessionId: 'subagent:child',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'task:w-child',
        status: 'in_progress',
        capabilities: { cancel: {} }
      }
    })
    expect(s.cancelTarget('w-child')).toEqual({
      kind: 'tool_call',
      sessionId: 'subagent:child',
      toolCallId: 'task:w-child'
    })
    expect(s.toolCallSession('task:w-child')).toBe('subagent:child')
    expect(s.toolCallSession('other-tc')).toBe('root-s')

    s.reset()
    expect(s.cancelTarget('b-child')).toBeUndefined()
    expect(s.cancelTarget('w-child')).toBeUndefined()
    expect(s.toolCallSession('task:w-child')).toBeUndefined()
    expect(s.toolCallSession('other-tc')).toBeUndefined()
  })
})

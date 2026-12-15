// 0357 MD-02 UT — 대응의 cancel 능력 알림·거둠과 멈출 대상(cancellable, ADR-025).
import { describe, expect, it } from 'vitest'
import type { BackgroundEvent } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import { createAcpContent } from './acp-content'

const source = { generation: 'g', sequence: 0, receivedAt: 0, replay: false }
const snap = (
  tasks: { taskId: string; taskType?: string; description?: string }[]
): BackgroundEvent => ({ type: 'background.snapshot', sessionId: 's', source, tasks })
const bgTask = (
  taskId: string,
  phase: 'started' | 'notification',
  patch: Record<string, unknown>,
  toolUseId?: string
): BackgroundEvent => ({
  type: 'background.task',
  sessionId: 's',
  source,
  taskId,
  phase,
  patch,
  ...(toolUseId ? { toolUseId } : {})
})
const subTask = (
  toolUseId: string,
  taskId: string,
  phase: 'started' | 'progress' | 'settled',
  status?: string
): NormalizedEvent =>
  ({
    type: 'subagent.task',
    sessionId: 's',
    toolUseId,
    taskId,
    phase,
    ...(status ? { status } : {})
  }) as NormalizedEvent

describe('acp-content cancel', () => {
  it('cancel 없는 대응: 알림·끝(터미널 · 합성 도구 호출 · 하위 세션) 어디에도 capabilities 키가 없고 cancellable 도 없다', () => {
    const c = createAcpContent(() => 'id')

    const startBg = c.background([
      snap([
        { taskId: 'b', taskType: 'local_bash' },
        { taskId: 'w', taskType: 'local_workflow' }
      ])
    ])
    expect(JSON.stringify(startBg)).not.toContain('capabilities')
    expect(c.cancellable({ terminalId: 'b' })).toBeUndefined()
    expect(c.cancellable({ toolCallId: 'task:w' })).toBeUndefined()

    const endBg = c.background([
      bgTask('b', 'notification', { status: 'killed' }),
      bgTask('w', 'notification', { status: 'completed' })
    ])
    expect(JSON.stringify(endBg)).toContain('exitStatus')
    expect(JSON.stringify(endBg)).not.toContain('capabilities')

    const startChild = c.map([subTask('ta', 'a', 'started')])
    expect(JSON.stringify(startChild)).not.toContain('capabilities')
    expect(c.cancellable({ sessionId: 'subagent:ta' })).toBeUndefined()

    const endChild = c.map([subTask('ta', 'a', 'settled', 'completed')])
    expect(JSON.stringify(endChild)).not.toContain('capabilities')
  })

  it('cancel 대응: 터미널 · 합성 도구 호출 · 하위 세션의 능력 알림과 끝에서 null 거둠(진행 갱신은 키 없음)', () => {
    const c = createAcpContent(() => 'id', { cancel: true })

    const startBg = c.background([
      snap([
        { taskId: 'b', taskType: 'local_bash' },
        { taskId: 'w', taskType: 'local_workflow' }
      ])
    ])
    const termStart = startBg.find(
      (s) => s.kind === 'update' && s.update.sessionUpdate === 'terminal_update'
    )
    expect(termStart?.kind === 'update' && termStart.update).toMatchObject({
      terminalId: 'b',
      capabilities: { cancel: {} }
    })
    const toolStart = startBg.find(
      (s) => s.kind === 'update' && s.update.sessionUpdate === 'tool_call_update'
    )
    expect(toolStart?.kind === 'update' && toolStart.update).toMatchObject({
      toolCallId: 'task:w',
      capabilities: { cancel: {} }
    })

    const endBg = c.background([
      bgTask('b', 'notification', { status: 'killed' }),
      bgTask('w', 'notification', { status: 'failed' })
    ])
    const termEnd = endBg.find(
      (s) => s.kind === 'update' && s.update.sessionUpdate === 'terminal_update'
    )
    expect(termEnd?.kind === 'update' && termEnd.update).toMatchObject({
      terminalId: 'b',
      exitStatus: {},
      capabilities: null
    })
    const toolEnd = endBg.find(
      (s) => s.kind === 'update' && s.update.sessionUpdate === 'tool_call_update'
    )
    expect(toolEnd?.kind === 'update' && toolEnd.update).toMatchObject({
      toolCallId: 'task:w',
      status: 'failed',
      capabilities: null
    })

    const childStart = c.map([subTask('ta', 'a', 'started')])
    const subUpdatesStart = childStart.filter(
      (s) => s.kind === 'update' && s.update.sessionUpdate === 'subagent_update'
    )
    expect(subUpdatesStart[0]?.kind === 'update' && subUpdatesStart[0].update).toMatchObject({
      sessionId: 'subagent:ta',
      capabilities: { cancel: {} }
    })
    expect(
      subUpdatesStart[1]?.kind === 'update' && 'capabilities' in subUpdatesStart[1].update
    ).toBe(false)

    const childProgress = c.map([subTask('ta', 'a', 'progress')])
    const subProgress = childProgress.find(
      (s) => s.kind === 'update' && s.update.sessionUpdate === 'subagent_update'
    )
    expect(subProgress?.kind === 'update' && 'capabilities' in subProgress.update).toBe(false)

    const childEnd = c.map([subTask('ta', 'a', 'settled', 'completed')])
    const subEnd = childEnd.find(
      (s) => s.kind === 'update' && s.update.sessionUpdate === 'subagent_update'
    )
    expect(subEnd?.kind === 'update' && subEnd.update).toMatchObject({
      sessionId: 'subagent:ta',
      capabilities: null
    })
  })

  it('cancellable: 터미널 · 합성 도구 호출 · 하위 세션(전경 · 스냅숏 백그라운드 · 패치 백그라운드)과 모름·끝남 제외', () => {
    const c = createAcpContent(() => 'id', { cancel: true })

    expect(c.cancellable({ terminalId: 'missing' })).toBeUndefined()
    expect(c.cancellable({ toolCallId: 'task:missing' })).toBeUndefined()
    expect(c.cancellable({ sessionId: 'subagent:nobody' })).toBeUndefined()

    c.background([
      snap([
        { taskId: 'b', taskType: 'local_bash' },
        { taskId: 'w', taskType: 'local_workflow' },
        { taskId: 'l', taskType: 'local_agent' }
      ])
    ])
    expect(c.cancellable({ terminalId: 'b' })).toEqual({ taskId: 'b' })
    expect(c.cancellable({ toolCallId: 'task:w' })).toEqual({ taskId: 'w' })
    expect(c.cancellable({ toolCallId: 'harness-tool-id' })).toBeUndefined()

    c.background([
      bgTask('b', 'notification', { status: 'killed' }),
      bgTask('w', 'notification', { status: 'failed' })
    ])
    expect(c.cancellable({ terminalId: 'b' })).toBeUndefined()
    expect(c.cancellable({ toolCallId: 'task:w' })).toBeUndefined()

    c.map([subTask('tl', 'l', 'started'), subTask('tp', 'p', 'started')])
    expect(c.cancellable({ sessionId: 'subagent:tl' })).toEqual({ taskId: 'l' })
    expect(c.cancellable({ sessionId: 'subagent:tp' })).toEqual({ taskId: 'p', foreground: 'tp' })

    c.background([bgTask('p', 'started', { isBackgrounded: true }, 'tp')])
    expect(c.cancellable({ sessionId: 'subagent:tp' })).toEqual({ taskId: 'p' })

    c.map([subTask('tp', 'p', 'settled', 'completed')])
    expect(c.cancellable({ sessionId: 'subagent:tp' })).toBeUndefined()
  })
})

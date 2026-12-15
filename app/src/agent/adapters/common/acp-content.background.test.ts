// 0356 MD-01 UT(표 U1) — 백그라운드 이벤트 → 터미널 · 합성 도구 호출 · 하위 세션 · 채널 백그라운드 목록.
import { describe, expect, it } from 'vitest'
import type { BackgroundEvent } from '../../../shared/background-task'
import type { NormalizedEvent } from '../../../shared/ipc'
import { acpTaskToolCall, createAcpContent } from './acp-content'
import type { AcpLifecycleSignal } from './acp-port'

const source = { generation: 'g', sequence: 0, receivedAt: 0, replay: false }
const snap = (
  tasks: { taskId: string; taskType?: string; description?: string; ambient?: boolean }[]
): BackgroundEvent => ({ type: 'background.snapshot', sessionId: 's', source, tasks })
const bgTask = (
  taskId: string,
  phase: 'started' | 'progress' | 'updated' | 'notification',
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
const toolStarted = (toolRunId: string, toolName: string, args: unknown): NormalizedEvent =>
  ({ type: 'tool.call.started', sessionId: 's', toolRunId, toolName, args }) as NormalizedEvent
const subagentTask = (
  toolUseId: string,
  taskId?: string,
  phase: 'started' | 'settled' = 'started'
): NormalizedEvent =>
  ({
    type: 'subagent.task',
    sessionId: 's',
    toolUseId,
    ...(taskId ? { taskId } : {}),
    phase
  }) as NormalizedEvent
const lists = (signals: AcpLifecycleSignal[]): unknown[] =>
  signals.flatMap((s) => (s.kind === 'background' ? [s.work] : []))
const updates = (signals: AcpLifecycleSignal[]): unknown[] =>
  signals.flatMap((s) => (s.kind === 'update' ? [s.update] : []))

describe('acp-content background (표 U1)', () => {
  it('① 작업 종류: local_bash · local_agent · local_workflow · monitor · agentId · 종류/agentId 둘 다 없음', () => {
    const c = createAcpContent(() => 'id')
    // 종류 없음 + agentId 없음 → 목록에 들어가지 않는다 (C1 :107)
    const unknown = c.background([
      bgTask('u1', 'started', { status: 'running', isBackgrounded: true }, 'tu1')
    ])
    expect(updates(unknown)).toEqual([])
    expect(lists(unknown)).toEqual([])

    // 종류 없음 + agentId 있음 → 하위 세션(OpenCode 경로)
    const openCode = c.background([
      bgTask(
        'o1',
        'started',
        { status: 'running', isBackgrounded: true, agentId: 'child-1' },
        'to1'
      )
    ])
    expect(updates(openCode)[0]).toMatchObject({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:to1'
    })
    expect(lists(openCode)).toEqual([[{ type: 'subagent', sessionId: 'subagent:to1' }]])

    // 스냅숏: local_bash(터미널) · local_agent(하위 세션) · local_workflow(합성 도구) · monitor(합성 도구)
    const c2 = createAcpContent(() => 'id')
    c2.background([bgTask('a1', 'started', { taskType: 'local_agent' }, 'ta1')])
    const mixed = c2.background([
      snap([
        { taskId: 'b1', taskType: 'local_bash' },
        { taskId: 'a1', taskType: 'local_agent', description: 'agent work' },
        { taskId: 'w1', taskType: 'local_workflow', description: 'wf' },
        { taskId: 'm1', taskType: 'monitor' }
      ])
    ])
    expect(lists(mixed)).toEqual([
      [
        { type: 'terminal', terminalId: 'b1' },
        { type: 'subagent', sessionId: 'subagent:ta1' },
        { type: 'tool_call', toolCallId: acpTaskToolCall('w1') },
        { type: 'tool_call', toolCallId: acpTaskToolCall('m1') }
      ]
    ])
  })

  it('② 끝 상태 다섯(completed·failed·error·killed·stopped) · running(끝 아님) · notification phase(끝)', () => {
    for (const [status, expectedToolStatus] of [
      ['completed', 'completed'],
      ['failed', 'failed'],
      ['error', 'failed'],
      ['killed', 'cancelled'],
      ['stopped', 'cancelled']
    ] as const) {
      // 터미널 끝 상태 확인 (C2)
      const ct = createAcpContent(() => 'id')
      ct.background([snap([{ taskId: 'b1', taskType: 'local_bash' }])])
      const runningOut = ct.background([bgTask('b1', 'updated', { status: 'running' })])
      expect(updates(runningOut)).toEqual([])
      const endOut = ct.background([bgTask('b1', 'updated', { status })])
      expect(updates(endOut)).toEqual([
        { sessionUpdate: 'terminal_update', terminalId: 'b1', exitStatus: {} }
      ])

      // 합성 도구 호출 끝 상태 매핑 확인 (⑤)
      const cw = createAcpContent(() => 'id')
      cw.background([snap([{ taskId: 'w1', taskType: 'local_workflow', description: 'wf' }])])
      expect(updates(cw.background([bgTask('w1', 'updated', { status: 'running' })]))).toEqual([])
      const toolEnd = cw.background([bgTask('w1', 'updated', { status })])
      expect(updates(toolEnd)).toEqual([
        { sessionUpdate: 'tool_call_update', toolCallId: 'task:w1', status: expectedToolStatus }
      ])
      // 끝은 한 번만
      expect(updates(cw.background([bgTask('w1', 'notification', { status })]))).toEqual([])
    }

    // status 없이 notification phase 만 와도 끝이다
    const cn = createAcpContent(() => 'id')
    cn.background([snap([{ taskId: 'b2', taskType: 'local_bash' }])])
    expect(updates(cn.background([bgTask('b2', 'notification', {})]))).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b2', exitStatus: {} }
    ])
  })

  it('③ 스냅숏: 바꿔 끼움 · ambient 제외 · 스냅숏 뒤 작업 단계는 목록을 바꾸지 않는다', () => {
    const c = createAcpContent(() => 'id')
    expect(c.background([snap([])])).toEqual([])

    const first = c.background([
      snap([
        { taskId: 'b1', taskType: 'local_bash' },
        { taskId: 'amb', taskType: 'monitor', ambient: true }
      ])
    ])
    expect(lists(first)).toEqual([[{ type: 'terminal', terminalId: 'b1' }]])

    // 스냅숏을 한 번 받은 뒤에는 background.task 시작/끝이 목록을 바꾸지 않는다
    const afterStart = c.background([
      bgTask('b2', 'started', { taskType: 'local_bash', isBackgrounded: true })
    ])
    expect(lists(afterStart)).toEqual([])
    const afterEnd = c.background([bgTask('b1', 'notification', { status: 'completed' })])
    expect(lists(afterEnd)).toEqual([])

    // 새 스냅숏이 목록을 통째로 바꿔 끼운다
    const replaced = c.background([snap([{ taskId: 'b2', taskType: 'local_bash' }])])
    expect(lists(replaced)).toEqual([[{ type: 'terminal', terminalId: 'b2' }]])
  })

  it('③ 스냅숏 없는 하네스: isBackgrounded · ambient · 설명 이어받기 · 끝 뺌', () => {
    const c = createAcpContent(() => 'id')
    // isBackgrounded !== true → 목록에 넣지 않는다 (C4)
    expect(
      lists(
        c.background([
          bgTask('fg', 'started', {
            taskType: 'local_workflow',
            isBackgrounded: false,
            description: 'fg'
          })
        ])
      )
    ).toEqual([])

    // ambient === true → 목록에 넣지 않는다 (C4)
    expect(
      lists(
        c.background([
          bgTask('amb', 'started', {
            taskType: 'local_workflow',
            isBackgrounded: true,
            ambient: true
          })
        ])
      )
    ).toEqual([])

    // isBackgrounded: true 시작 → 넣음, 뒤 progress 에 description 이 없으면 기존 설명을 이어받는다 (C4)
    const start = c.background([
      bgTask('o1', 'started', {
        status: 'running',
        isBackgrounded: true,
        agentId: 'child',
        description: 'initial title'
      })
    ])
    // toolUseId 가 아직 없어 목록엔 못 들어가지만 members 에 description 이 저장됨
    expect(lists(start)).toEqual([])
    // progress 에 description 없이 toolUseId 가 들어옴 → 기존 'initial title' 을 이어받아 소개한다
    const progress = c.background([
      bgTask(
        'o1',
        'progress',
        { status: 'running', isBackgrounded: true, agentId: 'child' },
        'call-1'
      )
    ])
    expect(updates(progress)[0]).toEqual({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:call-1',
      title: 'initial title'
    })
    expect(lists(progress)).toEqual([[{ type: 'subagent', sessionId: 'subagent:call-1' }]])

    // 끝(notification) → 목록에서 뺌
    expect(
      lists(c.background([bgTask('o1', 'notification', { status: 'completed' }, 'call-1')]))
    ).toEqual([[]])
  })

  it('④ 터미널: 명령 처음 포함 · 나중 패치 한 번 · 중복 패치 없음 · 도구 참조 한 번 · exitStatus 한 번 · 목록 밖 단계 무시 · 알린 터미널의 끝', () => {
    // 명령을 처음부터 알 때: 첫 terminal_update 에 command 포함 + 도구 참조 한 번
    const c1 = createAcpContent(() => 'id')
    c1.map([toolStarted('t1', 'Bash', { command: 'echo hi' })])
    c1.background([bgTask('b1', 'started', { taskType: 'local_bash' }, 't1')])
    // 아직 스냅숏 밖(목록 밖)이고 알린 적도 없으므로 터미널을 만들지 않는다 (C5)
    const beforeList = c1.background([bgTask('b1', 'progress', { taskType: 'local_bash' }, 't1')])
    expect(updates(beforeList)).toEqual([])

    const listed = c1.background([snap([{ taskId: 'b1', taskType: 'local_bash' }])])
    expect(updates(listed)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b1', command: 'echo hi' },
      {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 't1',
        content: { type: 'terminal', terminalId: 'b1' }
      }
    ])
    // 같은 명령 · 같은 도구로 다시 단계가 와도 중복 패치/도구 참조 없음
    expect(
      updates(c1.background([bgTask('b1', 'progress', { taskType: 'local_bash' }, 't1')]))
    ).toEqual([])

    // 스냅숏이 먼저 오고 명령/도구를 나중에 알 때: 패치 한 번 + 참조 한 번 + exitStatus 한 번
    const c2 = createAcpContent(() => 'id')
    c2.map([toolStarted('t2', 'Bash', { command: 'sleep 2' })])
    const s2 = c2.background([snap([{ taskId: 'b2', taskType: 'local_bash' }])])
    expect(updates(s2)).toEqual([{ sessionUpdate: 'terminal_update', terminalId: 'b2' }])
    const patch2 = c2.background([bgTask('b2', 'started', { taskType: 'local_bash' }, 't2')])
    expect(updates(patch2)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b2', command: 'sleep 2' },
      {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 't2',
        content: { type: 'terminal', terminalId: 'b2' }
      }
    ])
    // 스냅숏 없이 이미 알린 터미널이 목록 밖에서 끝 이벤트를 받아도(members 에 없어도 terminals 에 있으면)
    // 명령 패치·도구 참조와 exitStatus 를 낸다 (C5 :245-or5)
    const c3 = createAcpContent(() => 'id')
    c3.map([toolStarted('t3', 'Bash', { command: 'echo late' })])
    c3.background([bgTask('b3', 'started', { taskType: 'local_bash', isBackgrounded: true })])
    const end3 = c3.background([bgTask('b3', 'updated', { status: 'completed' }, 't3')])
    expect(updates(end3)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b3', command: 'echo late' },
      {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 't3',
        content: { type: 'terminal', terminalId: 'b3' }
      },
      { sessionUpdate: 'terminal_update', terminalId: 'b3', exitStatus: {} }
    ])
    expect(lists(end3)).toEqual([[]])
    // 중복 끝 알림은 무시
    expect(updates(c3.background([bgTask('b3', 'notification', { status: 'completed' })]))).toEqual(
      []
    )

    // 같은 배치에서 스냅숏과 끝이 함께 올 때(members 에는 있고 아직 terminals 에는 없음)도 exitStatus 를 낸다 (C5 :245-or4)
    const c4 = createAcpContent(() => 'id')
    const sameBatch = c4.background([
      snap([{ taskId: 'b4', taskType: 'local_bash' }]),
      bgTask('b4', 'updated', { status: 'completed' })
    ])
    expect(updates(sameBatch)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b4' },
      { sessionUpdate: 'terminal_update', terminalId: 'b4', exitStatus: {} }
    ])
  })

  it('⑤ 합성 도구 호출: 세움 한 번(title=설명, 없으면 taskId) · 끝 아닌 단계 무시 · 끝 한 번', () => {
    const c = createAcpContent(() => 'id')
    const first = c.background([
      snap([
        { taskId: 'w-titled', taskType: 'local_workflow', description: 'build flow' },
        { taskId: 'w-bare', taskType: 'monitor' }
      ])
    ])
    expect(updates(first)).toEqual([
      {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'task:w-titled',
        title: 'build flow',
        kind: 'other',
        status: 'in_progress'
      },
      {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'task:w-bare',
        title: 'w-bare',
        kind: 'other',
        status: 'in_progress'
      }
    ])
    // 같은 스냅숏 반복 → 도구 호출을 다시 세우지 않고 목록도 다시 내지 않는다
    const repeat = c.background([
      snap([
        { taskId: 'w-titled', taskType: 'local_workflow', description: 'build flow' },
        { taskId: 'w-bare', taskType: 'monitor' }
      ])
    ])
    expect(repeat).toEqual([])
    // 끝 아닌 단계는 settle 을 부르지 않는다 (C5 :249)
    expect(updates(c.background([bgTask('w-titled', 'progress', { status: 'running' })]))).toEqual(
      []
    )

    // 같은 taskId 가 스냅숏에서 터미널로 바뀌면 tool settle(completed) 경로로 가지 않고 목록 제거 시 cancelled 로 닫힌다 (C5 :249-and2)
    const cKind = createAcpContent(() => 'id')
    cKind.background([snap([{ taskId: 'x1', taskType: 'local_workflow', description: 'wf' }])])
    const switched = cKind.background([
      snap([{ taskId: 'x1', taskType: 'local_bash' }]),
      bgTask('x1', 'updated', { status: 'completed' })
    ])
    expect(updates(switched)).toContainEqual({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task:x1',
      status: 'cancelled'
    })
  })

  it('⑥ 목록: 에이전트는 띄운 도구를 알 때만 · 빠지는 항목만 끝(다른 항목이 남아도)', () => {
    const c = createAcpContent(() => 'id')
    c.background([
      snap([
        { taskId: 'b1', taskType: 'local_bash' },
        { taskId: 'b2', taskType: 'local_bash' },
        { taskId: 'w1', taskType: 'local_workflow', description: 'flow 1' },
        { taskId: 'w2', taskType: 'local_workflow', description: 'flow 2' },
        { taskId: 'a1', taskType: 'local_agent', description: 'agent 1' }
      ])
    ])
    // b2·w2 를 남기고 b1·w1 만 뺀다 + a1 은 toolUseId 를 받아 목록에 합류 (C7 :269-275)
    c.background([bgTask('a1', 'started', { taskType: 'local_agent' }, 'ta1')])
    const partial = c.background([
      snap([
        { taskId: 'b2', taskType: 'local_bash' },
        { taskId: 'w2', taskType: 'local_workflow', description: 'flow 2' },
        { taskId: 'a1', taskType: 'local_agent', description: 'agent 1' }
      ])
    ])
    // 빠진 b1(exitStatus) 과 w1(cancelled) 만 끝을 알리고, 남은 b2·w2 는 끝내지 않는다
    expect(updates(partial)).toEqual([
      { sessionUpdate: 'terminal_update', terminalId: 'b1', exitStatus: {} },
      { sessionUpdate: 'tool_call_update', toolCallId: 'task:w1', status: 'cancelled' }
    ])
    expect(lists(partial)).toEqual([
      [
        { type: 'terminal', terminalId: 'b2' },
        { type: 'tool_call', toolCallId: 'task:w2' },
        { type: 'subagent', sessionId: 'subagent:ta1' }
      ]
    ])
  })

  it('⑦ subagent.task: 셸·그 밖 작업은 건너뛰고, 에이전트·종류 모름은 하위 세션을 만든다', () => {
    const c = createAcpContent(() => 'id')
    c.background([
      snap([
        { taskId: 'b1', taskType: 'local_bash' },
        { taskId: 'w1', taskType: 'local_workflow' },
        { taskId: 'a1', taskType: 'local_agent' }
      ])
    ])
    // 셸·워크플로 → 건너뜀
    expect(c.map([subagentTask('tb1', 'b1')])).toEqual([])
    expect(c.map([subagentTask('tw1', 'w1')])).toEqual([])

    // 에이전트 → 하위 세션 생성 (C9)
    const agentOut = updates(c.map([subagentTask('ta1', 'a1')]))
    expect(
      agentOut.some((u) => (u as { sessionUpdate: string }).sessionUpdate === 'subagent_update')
    ).toBe(true)

    // 종류를 모르는 taskId → 하위 세션 생성 (C9)
    const unknownOut = updates(c.map([subagentTask('tu1', 'unknown-task')]))
    expect(
      unknownOut.some((u) => (u as { sessionUpdate: string }).sessionUpdate === 'subagent_update')
    ).toBe(true)

    // taskId 자체가 없는 subagent.task → 하위 세션 생성
    const noTaskIdOut = updates(c.map([subagentTask('tu2')]))
    expect(
      noTaskIdOut.some((u) => (u as { sessionUpdate: string }).sessionUpdate === 'subagent_update')
    ).toBe(true)
  })
})

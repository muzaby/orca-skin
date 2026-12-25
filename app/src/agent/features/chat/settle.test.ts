import { describe, it, expect, vi } from 'vitest'
import type { SessionEvent } from '../../../shared/session-events'
import type { TaskFacts } from '../../contracts/session-facts'
import type { TurnContext } from '../../../node/contracts/turn'
import {
  orphanToolRunIds,
  settleOpenToolRuns,
  settleOrphanToolRuns,
  settleRetractedToolRun,
  settleSubagentTask,
  stopLiveSubagent
} from './settle'
import { applyBackgroundEvent, emptyBackgroundState } from '../../../shared/background-task'

type W = string

function turnWith(openToolRuns: Map<string, { parentToolRunId?: string }>): TurnContext<W> {
  return {
    owner: 'owner-1',
    dbSessionId: 'sess-1',
    openToolRuns
  } as unknown as TurnContext<W>
}

describe('settleOpenToolRuns', () => {
  it('settles cancelled foreground tools while preserving only explicit background descendants', () => {
    const emit = vi.fn()
    const turn = turnWith(
      new Map([
        ['main', {}],
        ['bg', {}],
        ['child', { parentToolRunId: 'bg' }],
        ['grandchild', { parentToolRunId: 'child' }]
      ])
    )
    const state = applyBackgroundEvent(emptyBackgroundState(), {
      type: 'background.call',
      sessionId: 'sess-1',
      source: { generation: 'g', sequence: 1, receivedAt: 1, replay: false },
      toolUseId: 'bg',
      phase: 'returned',
      patch: { mode: 'background', status: 'async_launched' }
    })
    settleOpenToolRuns(turn, emit, 'aborted', state)
    expect(emit.mock.calls.map((call) => call[1].oo.settled.toolCallId)).toEqual(['main'])
    expect([...turn.openToolRuns.keys()]).toEqual(['bg', 'child', 'grandchild'])
  })
  it('열린 도구를 aborted 정착 세션 이벤트로 방출 후 비운다', () => {
    const emit = vi.fn()
    const turn = turnWith(
      new Map([
        ['t1', {}],
        ['t2', { parentToolRunId: 'p' }]
      ])
    )

    settleOpenToolRuns(turn, emit, 'aborted')

    expect(emit).toHaveBeenCalledTimes(2)
    // emit(turn, ev) — 두 번째 인자가 이벤트.
    const ev = emit.mock.calls[0][1] as SessionEvent<'session.tool'>
    expect(ev.type).toBe('session.tool')
    expect(ev.oo?.settled?.isError).toBe(true)
    expect((ev.oo?.settled?.result as { reason: string }).reason).toBe('aborted')
    // parentToolRunId 보존
    const ev2 = emit.mock.calls[1][1] as SessionEvent<'session.tool'>
    expect(ev2.oo?.settled?.parentToolRunId).toBe('p')
    expect(turn.openToolRuns.size).toBe(0)
  })

  it('열린 도구가 없으면 no-op', () => {
    const emit = vi.fn()
    settleOpenToolRuns(turnWith(new Map()), emit, 'failed')
    expect(emit).not.toHaveBeenCalled()
  })
})

describe('settleSubagentTask', () => {
  it('stopped 부모와 그 아래 열린 child 를 정착하고 openToolRuns 에서 제거한다', () => {
    const emit = vi.fn()
    const turn = turnWith(
      new Map([
        ['parent', {}],
        ['child', { parentToolRunId: 'parent' }],
        ['other', {}]
      ])
    )
    const task: TaskFacts = {
      toolUseId: 'parent',
      phase: 'settled',
      status: 'stopped'
    }

    settleSubagentTask(turn, emit, task)

    // 부모 + child 정착(둘 다 turn.event 방출), other 는 부모가 아니므로 유지.
    expect(emit).toHaveBeenCalledTimes(2)
    expect(turn.openToolRuns.has('parent')).toBe(false)
    expect(turn.openToolRuns.has('child')).toBe(false)
    expect(turn.openToolRuns.has('other')).toBe(true)
  })
})

describe('stopLiveSubagent', () => {
  function fakeLive(): {
    live: Parameters<typeof stopLiveSubagent>[0]
    backgroundTask: ReturnType<typeof vi.fn>
    stopTask: ReturnType<typeof vi.fn>
  } {
    const backgroundTask = vi.fn().mockResolvedValue(true)
    const stopTask = vi.fn().mockResolvedValue(undefined)
    return {
      live: { backgroundTask, stopTask } as unknown as Parameters<typeof stopLiveSubagent>[0],
      backgroundTask,
      stopTask
    }
  }

  it('foreground 면 backgroundTask 로 분리 후 stopTask 한다', async () => {
    const { live, backgroundTask, stopTask } = fakeLive()
    await stopLiveSubagent(live, 'tool-1', 'task-1', false)
    expect(backgroundTask).toHaveBeenCalledWith('tool-1')
    expect(stopTask).toHaveBeenCalledWith('task-1')
  })

  it('background 면 backgroundTask 를 건너뛴다', async () => {
    const { live, backgroundTask, stopTask } = fakeLive()
    await stopLiveSubagent(live, 'tool-1', 'task-1', true)
    expect(backgroundTask).not.toHaveBeenCalled()
    expect(stopTask).toHaveBeenCalledWith('task-1')
  })

  it('live 가 없으면 no-op', async () => {
    await expect(stopLiveSubagent(null, 'tool-1', 'task-1', false)).resolves.toBeUndefined()
  })
})

// 0239 AC3(ΔV1 rev.2) · UT-02 — 결과 없이 끝난 실행의 host 정착 선별.
describe('settleOrphanToolRuns', () => {
  const source = { generation: 'g', sequence: 1, receivedAt: 1, replay: false }
  // bg = 백그라운드로 런치된 Agent(런치 영수증으로 이미 닫힘), 그 child 는 계속 실행된다.
  const canonical = applyBackgroundEvent(emptyBackgroundState(), {
    type: 'background.call',
    sessionId: 'sess-1',
    source,
    toolUseId: 'bg',
    phase: 'returned',
    patch: { mode: 'background', status: 'async_launched' }
  })
  const fixture = (): Map<string, { parentToolRunId?: string }> =>
    new Map([
      ['main', {}],
      ['bg-child', { parentToolRunId: 'bg' }],
      ['open-parent', {}],
      ['open-parent-child', { parentToolRunId: 'open-parent' }],
      ['closed-parent-child', { parentToolRunId: 'closed-parent' }]
    ])

  it('정본이 있으면 보존 집합 밖의 열린 실행을 부모 상태와 관계없이 정착한다', () => {
    const emit = vi.fn()
    const turn = turnWith(fixture())
    settleOrphanToolRuns(turn, emit, canonical)
    expect(emit.mock.calls.map((call) => call[1].oo.settled.toolCallId)).toEqual([
      'main',
      'open-parent',
      'open-parent-child',
      'closed-parent-child'
    ])
    expect([...turn.openToolRuns.keys()]).toEqual(['bg-child'])
  })

  it('정본이 없으면 부모 있는 실행은 둔다 — 백그라운드 여부를 알 수 없다', () => {
    const emit = vi.fn()
    const turn = turnWith(fixture())
    settleOrphanToolRuns(turn, emit, undefined)
    expect(emit.mock.calls.map((call) => call[1].oo.settled.toolCallId)).toEqual([
      'main',
      'open-parent'
    ])
    expect([...turn.openToolRuns.keys()]).toEqual([
      'bg-child',
      'open-parent-child',
      'closed-parent-child'
    ])
  })

  it('정착 결과는 실행되지 않음 본문과 host 사유를 싣고 부모 id 를 보존한다', () => {
    const emit = vi.fn()
    const turn = turnWith(new Map([['child', { parentToolRunId: 'gone' }]]))
    settleOrphanToolRuns(turn, emit, canonical)
    expect(emit.mock.calls[0][1]).toEqual({
      type: 'session.tool',
      sessionId: 'sess-1',
      oo: {
        settled: {
          toolCallId: 'child',
          result: { reason: 'not_executed', message: '실행되지 않았습니다' },
          isError: true,
          parentToolRunId: 'gone',
          nonExecution: { source: 'host', kind: 'no_result' }
        }
      }
    })
  })

  it('settleRetractedToolRun 은 지목된 id 가 열려 있을 때만 정착하고 보존 판정을 거치지 않는다', () => {
    const emit = vi.fn()
    const turn = turnWith(
      new Map([
        ['a', {}],
        ['b', {}]
      ])
    )
    const retractEv = (toolCallId: string): SessionEvent<'session.tool'> => ({
      type: 'session.tool',
      sessionId: 'sess-1',
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId,
        status: 'cancelled',
        _meta: { 'com.orcinus-orca/retracted': true }
      }
    })
    settleRetractedToolRun(turn, emit, retractEv('a'), 'a')
    settleRetractedToolRun(turn, emit, retractEv('done'), 'done')
    expect(
      emit.mock.calls.map((call) => [
        call[1].oo.settled.toolCallId,
        call[1].oo.settled.nonExecution
      ])
    ).toEqual([['a', { source: 'host', kind: 'retracted' }]])
    expect([...turn.openToolRuns.keys()]).toEqual(['b'])
  })

  it('열린 실행이 없으면 no-op 이고, 선별은 순수하다', () => {
    const emit = vi.fn()
    settleOrphanToolRuns(turnWith(new Map()), emit, canonical)
    expect(emit).not.toHaveBeenCalled()
    const turn = turnWith(fixture())
    expect(orphanToolRunIds(turn, canonical)).toHaveLength(4)
    expect(turn.openToolRuns.size).toBe(5)
  })
})

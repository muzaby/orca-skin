import { describe, it, expect, vi } from 'vitest'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionEvent } from '../../../shared/session-events'
import { toolSettledOf } from '../../contracts/session-facts'
import {
  orphanToolRunIds,
  settleOpenToolRuns,
  settleOrphanToolRuns,
  settleSubagentTask,
  stopLiveSubagent
} from './settle'
import { applyBackgroundEvent, emptyBackgroundState } from '../../../shared/background-task'

type W = string

// 정착 사건(`toolSettlementEvent`)의 처리기 값 칸 — 시험은 발행 인자에서 정착 본문을 읽는다.
const settledOf = (call: unknown[]) => toolSettledOf(call[1] as SessionEvent)!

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
    expect(emit.mock.calls.map((call) => settledOf(call).toolCallId)).toEqual(['main'])
    expect([...turn.openToolRuns.keys()]).toEqual(['bg', 'child', 'grandchild'])
  })
  it('열린 도구를 aborted tool_result 로 turn.event 방출 후 비운다', () => {
    const emit = vi.fn()
    const turn = turnWith(
      new Map([
        ['t1', {}],
        ['t2', { parentToolRunId: 'p' }]
      ])
    )

    settleOpenToolRuns(turn, emit, 'aborted')

    expect(emit).toHaveBeenCalledTimes(2)
    // emit(turn, ev) — 두 번째 인자가 세션 이벤트(도구 정착 칸).
    expect((emit.mock.calls[0][1] as SessionEvent).type).toBe('session.tool')
    const ev = settledOf(emit.mock.calls[0])
    expect(ev.isError).toBe(true)
    expect((ev.result as { reason: string }).reason).toBe('aborted')
    // parentToolRunId 보존
    expect(settledOf(emit.mock.calls[1]).parentToolRunId).toBe('p')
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
    const ev = {
      sessionId: 'sess-1',
      toolUseId: 'parent',
      phase: 'settled',
      status: 'stopped'
    } as unknown as Parameters<typeof settleSubagentTask>[2]

    settleSubagentTask(turn, emit, ev)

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
    settleOrphanToolRuns(turn, emit, 'no_result', canonical)
    expect(emit.mock.calls.map((call) => settledOf(call).toolCallId)).toEqual([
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
    settleOrphanToolRuns(turn, emit, 'no_result', undefined)
    expect(emit.mock.calls.map((call) => settledOf(call).toolCallId)).toEqual(['main', 'open-parent'])
    expect([...turn.openToolRuns.keys()]).toEqual([
      'bg-child',
      'open-parent-child',
      'closed-parent-child'
    ])
  })

  it('정착 결과는 실행되지 않음 본문과 host 사유를 싣고 부모 id 를 보존한다', () => {
    const emit = vi.fn()
    const turn = turnWith(new Map([['child', { parentToolRunId: 'gone' }]]))
    settleOrphanToolRuns(turn, emit, 'no_result', canonical)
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

  it('retracted 는 지목된 id 중 열린 것만 정착하고 보존 판정을 거치지 않는다', () => {
    const emit = vi.fn()
    const turn = turnWith(
      new Map([
        ['a', {}],
        ['b', {}]
      ])
    )
    settleOrphanToolRuns(turn, emit, 'retracted', undefined, ['a', 'done'])
    expect(emit.mock.calls.map((call) => [settledOf(call).toolCallId, settledOf(call).nonExecution])).toEqual([
      ['a', { source: 'host', kind: 'retracted' }]
    ])
    expect([...turn.openToolRuns.keys()]).toEqual(['b'])
  })

  it('열린 실행이 없으면 no-op 이고, 선별은 순수하다', () => {
    const emit = vi.fn()
    settleOrphanToolRuns(turnWith(new Map()), emit, 'no_result', canonical)
    expect(emit).not.toHaveBeenCalled()
    const turn = turnWith(fixture())
    expect(orphanToolRunIds(turn, 'no_result', canonical)).toHaveLength(4)
    expect(turn.openToolRuns.size).toBe(5)
  })
})

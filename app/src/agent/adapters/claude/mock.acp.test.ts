// 0364 IT-04 · AR-03 — 개발 모드 흉내 어댑터도 실제 하네스처럼 ACP 갱신을 낸다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 처리기는 ACP 갱신만 읽으므로, 갱신이 비면 개발 모드의 화면이 빈다. 시나리오마다 세션 확정 → 시작 → 내용 → 끝이 이 순서로
// 한 번씩 나가고, 채널 실행(`run()`)은 갱신을 다 낸 뒤 풀리는지 본다. 어댑터 출력 묶음은 읽지 않는다.
// 0366(S-12): 갱신 · 승인 · 중단은 채널의 ACP 연결로 오간다(ADR-030) — 승인을 기다리는 동안은 실제 하네스처럼 requires_action 이다.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { MOCK_SCENARIO_IDS, type MockScenarioId } from '../../../shared/ipc'
import type { TurnRequest } from '../common/turn'
import { MockAdapter } from './mock'
import { connectAcp, type ConnectedTurn } from '../common/acp-connection.testfixture'

interface Note {
  sessionId: string
  update: AcpSessionUpdate
}

/** 갱신의 이름 — 상태는 끝 사유까지, 도구는 상태까지, 하위 세션은 `child:` 를 붙인다. */
function label({ sessionId, update }: Note): string {
  const scope = sessionId.startsWith('subagent:') ? 'child:' : ''
  if (update.sessionUpdate === 'state_update')
    return `${scope}${update.state}${update.state === 'idle' ? `(${update.stopReason ?? '-'})` : ''}`
  if (update.sessionUpdate === 'tool_call_update')
    return `${scope}${update.name ?? ''} ${update.status}`
  return `${scope}${update.sessionUpdate}`
}

async function play(
  scenarioId: MockScenarioId,
  options: {
    sessionId?: string | null
    allow?: boolean
    during?: (live: ConnectedTurn) => void
  } = {}
): Promise<{ notes: Note[]; labels: string[]; result: unknown }> {
  const notes: Note[] = []
  const live = connectAcp(
    new MockAdapter(() => ({
      enabled: true,
      scenarioId,
      contextUsageRatio: 0.3,
      log: false
    })).sendMessage({
      sessionId: options.sessionId === undefined ? 's1' : options.sessionId,
      text: '질문',
      cwd: '/w',
      extensions: { skills: [] }
    } as TurnRequest),
    {
      update: (note) => void notes.push(note),
      requestPermission: async (request) => ({
        outcome: {
          outcome: 'selected',
          optionId: request.options.find(
            ({ kind }) => kind === (options.allow === false ? 'reject_once' : 'allow_once')
          )!.optionId
        }
      }),
      createElicitation: async () =>
        options.allow === false ? { action: 'cancel' } : { action: 'accept', content: {} }
    }
  )
  let finished = false
  const done = live.run().finally(() => (finished = true))
  if (options.during) {
    await vi.advanceTimersByTimeAsync(1)
    options.during(live)
  }
  // 시나리오의 지연은 가짜 시계가, 승인 왕복은 연결의 실제 배달이 넘긴다.
  while (!finished) {
    await vi.runAllTimersAsync()
    await live.acp.settled()
  }
  return { result: await done, notes, labels: notes.map(label) }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('0364 IT-04 개발 모드 흉내 어댑터의 ACP 갱신', () => {
  it.each(MOCK_SCENARIO_IDS)(
    '%s — 세션 확정 → 시작 → 내용 → 끝이 한 번씩 나간다',
    async (scenarioId) => {
      const { labels, notes, result } = await play(scenarioId)
      expect(result).toEqual({ unbound: [] })
      expect(labels.slice(0, 2)).toEqual(['session_info_update', 'running'])
      expect(notes[0]!.update).toMatchObject({
        _meta: { 'com.orcinus-orca/session': expect.any(Object) }
      })
      const failing = scenarioId === 'error' || scenarioId === 'full'
      const ends = labels.filter((name) => name.startsWith('idle('))
      expect(ends).toEqual([failing ? 'idle(error)' : 'idle(end_turn)'])
      expect(labels.at(-1)).toBe(ends[0])
      const started = labels.filter(
        (name, index) => name === 'running' && labels[index - 1] !== 'requires_action'
      )
      expect(started).toHaveLength(1)
      expect(labels.length).toBeGreaterThan(3)
    }
  )

  it('답과 사용량은 끝 앞에 온다', async () => {
    const { labels, notes } = await play('text_streaming')
    expect(labels).toEqual([
      'session_info_update',
      'running',
      'agent_message_chunk',
      'agent_message_chunk',
      'agent_message',
      'usage_update',
      'idle(end_turn)'
    ])
    expect(new Set(notes.map(({ sessionId }) => sessionId))).toEqual(new Set(['s1']))
  })

  it('실패는 끝에 분류된 오류로 실린다', async () => {
    const { notes } = await play('error')
    expect(notes.at(-1)!.update).toMatchObject({
      state: 'idle',
      stopReason: 'error',
      _meta: {
        'com.orcinus-orca/error': { category: expect.any(String), message: expect.any(String) }
      }
    })
  })

  it('승인을 받으면 그 도구의 시작과 결과가 나가고, 거부하면 도구 없이 끝난다', async () => {
    const tools = (labels: string[]): string[] =>
      labels.filter((name) => / (in_progress|completed|failed|cancelled)$/.test(name))
    const allowed = await play('tool_approval')
    expect(tools(allowed.labels)).toEqual(['Bash in_progress', ' completed'])
    const waited = allowed.labels.indexOf('requires_action')
    expect(allowed.labels.slice(waited, waited + 2)).toEqual(['requires_action', 'running'])
    const denied = await play('tool_approval', { allow: false })
    expect(tools(denied.labels)).toEqual([])
    expect(denied.labels.at(-1)).toBe('idle(end_turn)')
  })

  it('중단하면 하던 응답을 취소로 끝내고 실행이 풀린다', async () => {
    const { labels, result } = await play('text_streaming', {
      during: (live) => void live.interrupt()
    })
    expect(labels.at(-1)).toBe('idle(cancelled)')
    expect(result).toEqual({ unbound: [] })
  })

  it('새 채팅은 새 세션 id 로 모든 갱신을 낸다', async () => {
    const { notes } = await play('text_streaming', { sessionId: null })
    const ids = new Set(notes.map(({ sessionId }) => sessionId))
    expect(ids.size).toBe(1)
    expect([...ids][0]).toMatch(/^[0-9a-f-]{36}$/)
  })
})

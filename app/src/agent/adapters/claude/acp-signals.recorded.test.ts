// 0347 IT-01 · AR-01 — Claude 하네스 신호 ↔ ACP 값 대응(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 프레임 열은 설계 턴이 번들 CLI 2.1.337 + 가짜 모델 끝점으로 기록한 실측(plan §8 표 M)에서 대응이 읽는
// 필드만 남긴 것이다. 어댑터처럼 main system/init 의 session_id 로 세션을 정하고, 넘긴 입력을 `deliver`
// 한 뒤 프레임마다 `map` 신호를 수명 기계에 넣어 client 가 받는 갱신 열을 본다.
// 0366 S-12(설계 턴): 수명 기계 출력의 타입은 그 인자에서 얻는다 — 포트 타입 이름에 기대지 않는다. 판정은 그대로다.

import { describe, expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { createAcpLifecycle } from '../common/acp-lifecycle'
import { ClaudeAcpSignals, claudeEnded, type ClaudeReceivedInput } from './acp-signals'

// 0360 S-12 정정(설계 턴): 수명 기계가 running 구간마다 구간 id 를 상태 갱신의 `_meta["com.orcinus-orca/segment"]` 로 싣는다
// (0360 D-006). 그 키의 뜻은 0360 ST-02(`acp-lifecycle.segment.test.ts`)가 보고, 이 시험은 기록할 때 그 키만 떼고 그대로 판정한다.
function withoutSegment<T extends { update: object }>(note: T): T {
  const meta = (note.update as { _meta?: Record<string, unknown> })._meta
  if (!meta || !('com.orcinus-orca/segment' in meta)) return note
  const rest = { ...meta }
  delete rest['com.orcinus-orca/segment']
  const update: Record<string, unknown> = { ...note.update }
  if (Object.keys(rest).length > 0) update._meta = rest
  else delete update._meta
  return { ...note, update } as T
}

type AcpOutput = Parameters<typeof createAcpLifecycle>[0]

type Step =
  | { hook: true }
  | { deliver: string; text: string }
  | { frame: Record<string, unknown>; received?: ClaudeReceivedInput[] }
  | { mark: string }

const SESSION = 'sess-1'
const init = (uuids: string[]): Step => ({
  frame: {
    type: 'system',
    subtype: 'init',
    session_id: SESSION,
    user_message_uuids: uuids
  }
})
const status = (uuids: string[]): Step => ({
  frame: {
    type: 'system',
    subtype: 'status',
    status: 'requesting',
    user_message_uuids: uuids
  }
})
const replay = (uuid: string): Step => ({
  frame: { type: 'user', isReplay: true, uuid }
})
const start = (uuid?: string): Step => ({
  frame: {
    type: 'stream_event',
    event: { type: 'message_start' },
    ...(uuid ? { user_message_uuid: uuid, user_message_uuids: [uuid] } : {})
  }
})
const delta: Step = {
  frame: { type: 'stream_event', event: { type: 'content_block_delta' } }
}
const assistant = (uuid?: string): Step => ({
  frame: {
    type: 'assistant',
    ...(uuid ? { user_message_uuid: uuid, user_message_uuids: [uuid] } : {})
  }
})
const toolResult: Step = { frame: { type: 'user', uuid: 'tool-result-uuid' } }
const result = (uuids: string[], extra: Record<string, unknown> = {}): Step => ({
  frame: {
    type: 'result',
    subtype: 'success',
    is_error: false,
    stop_reason: 'end_turn',
    terminal_reason: 'completed',
    user_message_uuid: uuids[0],
    user_message_uuids: uuids,
    ...extra
  }
})

function run(steps: Step[]): string[] {
  const timeline: string[] = []
  const client: AcpOutput = {
    update: (note) => {
      const n = note as AcpUpdateSessionNotification
      const u = n.update
      timeline.push(
        `${n.sessionId} ${u.sessionUpdate}` +
          (u.sessionUpdate === 'user_message' ? ` ${u.messageId}` : '') +
          (u.sessionUpdate === 'state_update'
            ? ` ${u.state}${u.state === 'idle' ? ` ${u.stopReason}` : ''}`
            : '')
      )
    }
  }
  const life = createAcpLifecycle(client)
  const signals = new ClaudeAcpSignals()
  for (const step of steps) {
    if ('mark' in step) timeline.push(`mark ${step.mark}`)
    else if ('hook' in step) for (const s of signals.hook()) life.apply(s)
    else if ('deliver' in step) signals.deliver(step.deliver, [{ type: 'text', text: step.text }])
    else {
      const frame = step.frame
      if (
        frame.type === 'system' &&
        frame.subtype === 'init' &&
        typeof frame.session_id === 'string'
      )
        life.bind(frame.session_id)
      for (const s of signals.map(frame, step.received)) life.apply(s)
    }
  }
  return timeline
}

describe('0347 IT-01 Claude 신호 ↔ ACP 값(실측 열)', () => {
  it('S1 한 입력 — hook 이 running, init 의 uuid 목록이 삽입, result 가 idle(end_turn)', () => {
    expect(
      run([
        { deliver: 'a1', text: 'probe one' },
        { hook: true },
        init(['a1']),
        status(['a1']),
        replay('a1'),
        start('a1'),
        { mark: 'first delta' },
        delta,
        assistant('a1'),
        result(['a1'])
      ])
    ).toEqual([
      `${SESSION} state_update running`,
      `${SESSION} user_message a1`,
      'mark first delta',
      `${SESSION} state_update idle end_turn`
    ])
  })

  it('S6 replay 없이도 같다 — init·status·첫 스트림의 uuid 로 삽입을 안다', () => {
    expect(
      run([
        { deliver: 'a6', text: 'probe six' },
        { hook: true },
        init(['a6']),
        status(['a6']),
        start('a6'),
        delta,
        assistant('a6'),
        result(['a6'])
      ])
    ).toEqual([
      `${SESSION} state_update running`,
      `${SESSION} user_message a6`,
      `${SESSION} state_update idle end_turn`
    ])
  })

  it('S2 연달아 넘긴 두 입력 — 하네스가 차례로 한 구간씩 돈다', () => {
    expect(
      run([
        { deliver: 'b1', text: 'batch one' },
        { deliver: 'b2', text: 'batch two' },
        { hook: true },
        init(['b1']),
        status(['b1']),
        replay('b1'),
        start('b1'),
        delta,
        assistant('b1'),
        result(['b1']),
        { hook: true },
        init(['b2']),
        status(['b2']),
        replay('b2'),
        start('b2'),
        delta,
        assistant('b2'),
        result(['b2'])
      ])
    ).toEqual([
      `${SESSION} state_update running`,
      `${SESSION} user_message b1`,
      `${SESSION} state_update idle end_turn`,
      `${SESSION} state_update running`,
      `${SESSION} user_message b2`,
      `${SESSION} state_update idle end_turn`
    ])
  })

  it('S3 실행 중 넘긴 입력 — 도구 라운드 사이에 접히면 다음 status 목록이 삽입이고, 구간은 하나다', () => {
    expect(
      run([
        { deliver: 'c1', text: 'fold first' },
        { hook: true },
        init(['c1']),
        status(['c1']),
        replay('c1'),
        start('c1'),
        delta,
        { deliver: 'c2', text: 'fold second' },
        assistant('c1'),
        assistant(),
        toolResult,
        { hook: true },
        status(['c1', 'c2']),
        { mark: 'post-fold output' },
        start(),
        delta,
        assistant(),
        result(['c1', 'c2'], { num_turns: 2 })
      ])
    ).toEqual([
      `${SESSION} state_update running`,
      `${SESSION} user_message c1`,
      `${SESSION} user_message c2`,
      'mark post-fold output',
      `${SESSION} state_update idle end_turn`
    ])
  })

  it('S5 중단 — result 가 aborted 로 끝나면 cancel 요청을 몰라도 idle(cancelled)이다', () => {
    expect(
      run([
        { deliver: 'e1', text: 'interrupt me' },
        { hook: true },
        init(['e1']),
        status(['e1']),
        replay('e1'),
        start('e1'),
        delta,
        { deliver: 'e2', text: 'queued while running' },
        assistant('e1'),
        { frame: { type: 'user', uuid: 'interrupted-marker' } },
        result(['e1'], {
          subtype: 'error_during_execution',
          is_error: true,
          stop_reason: undefined,
          terminal_reason: 'aborted_streaming',
          errors: ['[ede_diagnostic] result_type=user']
        })
      ])
    ).toEqual([
      `${SESSION} state_update running`,
      `${SESSION} user_message e1`,
      `${SESSION} state_update idle cancelled`
    ])
  })

  it('하네스 입력은 출처와 함께 삽입되고, 하위 에이전트 프레임은 삽입·끝을 내지 않는다', () => {
    const updates: AcpUpdateSessionNotification[] = []
    const life = createAcpLifecycle(
      { update: (n) => void updates.push(withoutSegment(n as AcpUpdateSessionNotification)) },
      SESSION
    )
    const signals = new ClaudeAcpSignals()
    signals.deliver('x1')
    for (const frame of [
      {
        type: 'assistant',
        parent_tool_use_id: 'toolu_9',
        user_message_uuids: ['x1']
      },
      {
        type: 'result',
        subtype: 'success',
        parent_tool_use_id: 'toolu_9',
        user_message_uuids: ['x1']
      }
    ])
      for (const s of signals.map(frame)) life.apply(s)
    expect(updates).toEqual([])
    for (const s of signals.map({ type: 'stream_event', event: { type: 'message_start' } }, [
      {
        uuid: 'r1',
        text: '<task-notification>done</task-notification>',
        origin: { kind: 'automatic', format: 'tagged' }
      }
    ]))
      life.apply(s)
    expect(updates).toEqual([
      {
        sessionId: SESSION,
        update: { sessionUpdate: 'state_update', state: 'running' }
      },
      {
        sessionId: SESSION,
        update: {
          sessionUpdate: 'user_message',
          messageId: 'r1',
          content: [
            {
              type: 'text',
              text: '<task-notification>done</task-notification>'
            }
          ],
          _meta: {
            'com.orcinus-orca/origin': { kind: 'automatic', format: 'tagged' }
          }
        }
      }
    ])
  })

  it('넘기지 않은 uuid(하네스 내부 입력)는 프레임 목록에 있어도 삽입으로 내지 않는다', () => {
    expect(
      run([
        { hook: true },
        init(['internal-cron']),
        status(['internal-cron']),
        result(['internal-cron'])
      ])
    ).toEqual([`${SESSION} state_update running`, `${SESSION} state_update idle end_turn`])
  })

  it('result → 끝 이유 표', () => {
    const base = { type: 'result', subtype: 'success', is_error: false }
    expect(claudeEnded({ ...base, stop_reason: 'end_turn' })).toEqual({
      stopReason: 'end_turn'
    })
    expect(claudeEnded({ ...base, stop_reason: null })).toEqual({
      stopReason: 'end_turn'
    })
    expect(claudeEnded({ ...base, stop_reason: 'max_tokens' })).toEqual({
      stopReason: 'max_tokens'
    })
    expect(claudeEnded({ ...base, stop_reason: 'refusal' })).toEqual({
      stopReason: 'refusal'
    })
    expect(
      claudeEnded({
        ...base,
        subtype: 'error_max_turns',
        is_error: true,
        stop_reason: 'tool_use'
      })
    ).toEqual({ stopReason: 'max_turn_requests' })
    expect(
      claudeEnded({
        ...base,
        subtype: 'error_during_execution',
        is_error: true,
        terminal_reason: 'aborted_tools'
      })
    ).toEqual({ stopReason: 'cancelled' })
    expect(
      claudeEnded({
        ...base,
        is_error: true,
        result: 'API Error: 500 overloaded',
        stop_reason: null
      })
    ).toEqual({
      stopReason: 'error',
      error: { code: -32603, message: 'API Error: 500 overloaded' }
    })
    expect(
      claudeEnded({
        ...base,
        subtype: 'error_during_execution',
        is_error: true,
        errors: ['boom', 'again']
      })
    ).toEqual({
      stopReason: 'error',
      error: { code: -32603, message: 'boom\nagain' }
    })
    expect(claudeEnded({ ...base, subtype: 'error_max_budget_usd', is_error: true })).toEqual({
      stopReason: 'error',
      error: {
        code: -32603,
        message: 'Claude result failed (error_max_budget_usd)'
      }
    })
    expect(claudeEnded({ type: 'assistant' })).toBeUndefined()
    expect(claudeEnded({ ...base, parent_tool_use_id: 'toolu_1' })).toBeUndefined()
  })
})

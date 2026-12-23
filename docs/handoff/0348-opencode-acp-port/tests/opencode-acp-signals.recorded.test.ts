// 0348 IT-01 · AR-01 — OpenCode 하네스 신호 ↔ ACP 값 대응(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 이벤트 열은 0347 설계 턴이 OpenCode 1.19.0 serve + 가짜 OpenAI 호환 끝점으로 기록한 실측(0347 plan §8 표 M
// O1·O2·O4)에서 대응이 읽는 필드만 남긴 것이다. root 세션 id 는 채널이 알고 있으므로 처음부터 정해 둔다.
// 0366 S-12(설계 턴): 수명 기계 출력의 타입은 그 인자에서 얻는다 — 포트 타입 이름에 기대지 않는다. 판정은 그대로다.

import type { Event } from '@opencode-ai/sdk/v2'
import { describe, expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../../shared/acp/v2'
import { createAcpLifecycle } from '../../common/acp-lifecycle'
import { OpenCodeAcpSignals, openCodeEnded, type OpenCodeReceivedInput } from './acp-signals'

const ROOT = 'ses_root'
const CHILD = 'ses_child'

type AcpOutput = Parameters<typeof createAcpLifecycle>[0]

type Step =
  | { deliver: string; text: string }
  | { event: Event; received?: OpenCodeReceivedInput[] }
  | { mark: string }

const ev = (type: string, properties: Record<string, unknown>): Step => ({
  event: { id: `evt_${type}`, type, properties } as unknown as Event
})
const user = (id: string, sessionID = ROOT): Step =>
  ev('message.updated', {
    sessionID,
    info: { id, sessionID, role: 'user', time: { created: 1 } }
  })
const assistantMsg = (
  id: string,
  parentID: string,
  extra: Record<string, unknown> = {},
  sessionID = ROOT
): Step =>
  ev('message.updated', {
    sessionID,
    info: {
      id,
      sessionID,
      role: 'assistant',
      parentID,
      time: { created: 2 },
      ...extra
    }
  })
const busy = (sessionID = ROOT): Step =>
  ev('session.status', { sessionID, status: { type: 'busy' } })
const statusIdle = (sessionID = ROOT): Step =>
  ev('session.status', { sessionID, status: { type: 'idle' } })
const sessionIdle = (sessionID = ROOT): Step => ev('session.idle', { sessionID })
const part = (messageID: string): Step =>
  ev('message.part.updated', {
    sessionID: ROOT,
    part: { messageID, type: 'text', text: 'x' }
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
  const life = createAcpLifecycle(client, ROOT)
  const signals = new OpenCodeAcpSignals(ROOT)
  for (const step of steps) {
    if ('mark' in step) timeline.push(`mark ${step.mark}`)
    else if ('deliver' in step) signals.deliver(step.deliver, [{ type: 'text', text: step.text }])
    else for (const s of signals.map(step.event, step.received)) life.apply(s)
  }
  return timeline
}

describe('0348 IT-01 OpenCode 신호 ↔ ACP 값(실측 열)', () => {
  it('O1 한 prompt — 사용자 메시지 저장이 삽입(busy 보다 먼저), busy 가 running, idle 이 끝', () => {
    expect(
      run([
        { deliver: 'msg_1', text: 'probe one' },
        user('msg_1'),
        part('msg_1'),
        busy(),
        assistantMsg('msg_a', 'msg_1'),
        user('msg_1'),
        busy(),
        part('msg_a'),
        assistantMsg('msg_a', 'msg_1', {
          finish: 'stop',
          time: { created: 2, completed: 3 }
        }),
        busy(),
        statusIdle(),
        sessionIdle(),
        user('msg_1')
      ])
    ).toEqual([
      `${ROOT} user_message msg_1`,
      `${ROOT} state_update running`,
      `${ROOT} state_update idle end_turn`
    ])
  })

  it('O2 실행 중 넘긴 prompt — 바로 저장돼 삽입되고 같은 구간에 접힌다', () => {
    expect(
      run([
        { deliver: 'msg_2', text: 'first' },
        user('msg_2'),
        busy(),
        assistantMsg('msg_a1', 'msg_2'),
        busy(),
        part('msg_a1'),
        { deliver: 'msg_3', text: 'second while busy' },
        user('msg_3'),
        { mark: 'before next step' },
        assistantMsg('msg_a1', 'msg_2', { finish: 'tool-calls' }),
        busy(),
        assistantMsg('msg_a2', 'msg_3'),
        user('msg_2'),
        busy(),
        assistantMsg('msg_a2', 'msg_3', { finish: 'stop' }),
        busy(),
        statusIdle(),
        sessionIdle(),
        user('msg_3')
      ])
    ).toEqual([
      `${ROOT} user_message msg_2`,
      `${ROOT} state_update running`,
      `${ROOT} user_message msg_3`,
      'mark before next step',
      `${ROOT} state_update idle end_turn`
    ])
  })

  it('O4 중단 — 세션 오류 MessageAbortedError 뒤 idle 은 cancelled 이고, 늦은 어시스턴트 오류·두 번째 idle 은 새 끝이 아니다', () => {
    expect(
      run([
        { deliver: 'msg_5', text: 'abort me' },
        user('msg_5'),
        busy(),
        assistantMsg('msg_a', 'msg_5'),
        busy(),
        part('msg_a'),
        ev('session.error', {
          sessionID: ROOT,
          error: { name: 'MessageAbortedError', data: {} }
        }),
        statusIdle(),
        sessionIdle(),
        assistantMsg('msg_a', 'msg_5', {
          error: { name: 'MessageAbortedError', data: {} }
        }),
        statusIdle(),
        sessionIdle()
      ])
    ).toEqual([
      `${ROOT} user_message msg_5`,
      `${ROOT} state_update running`,
      `${ROOT} state_update idle cancelled`
    ])
  })

  it('하위 세션 이벤트는 root 의 상태를 바꾸지 않고, 넘기지 않은 사용자 메시지는 삽입이 아니다', () => {
    expect(
      run([
        user('msg_other'),
        busy(CHILD),
        user('msg_child', CHILD),
        assistantMsg('msg_c', 'msg_child', { finish: 'stop' }, CHILD),
        statusIdle(CHILD),
        sessionIdle(CHILD)
      ])
    ).toEqual([])
  })

  it('하네스 입력(합성 조각)은 출처와 함께 삽입된다', () => {
    const updates: AcpUpdateSessionNotification[] = []
    const life = createAcpLifecycle(
      { update: (n) => updates.push(n as AcpUpdateSessionNotification) },
      ROOT
    )
    const signals = new OpenCodeAcpSignals(ROOT)
    const event = {
      id: 'evt_part',
      type: 'message.part.updated',
      properties: {
        sessionID: ROOT,
        part: { messageID: 'msg_1', type: 'text', synthetic: true }
      }
    } as unknown as Event
    for (const s of signals.map(event, [
      {
        uuid: 'prt_1',
        text: '<task id="t1" state="completed"></task>',
        origin: { kind: 'automatic', format: 'tagged' }
      }
    ]))
      life.apply(s)
    expect(updates).toEqual([
      {
        sessionId: ROOT,
        update: {
          sessionUpdate: 'user_message',
          messageId: 'prt_1',
          content: [{ type: 'text', text: '<task id="t1" state="completed"></task>' }],
          _meta: {
            'com.orcinus-orca/origin': { kind: 'automatic', format: 'tagged' }
          }
        }
      }
    ])
  })

  it('구간 끝 이유 표 — 마지막 어시스턴트 메시지의 오류·finish, 없으면 세션 오류', () => {
    expect(openCodeEnded({ finish: 'stop' })).toEqual({
      stopReason: 'end_turn'
    })
    expect(openCodeEnded(undefined)).toEqual({ stopReason: 'end_turn' })
    expect(openCodeEnded({ finish: 'tool-calls' })).toEqual({
      stopReason: 'end_turn'
    })
    expect(openCodeEnded({ finish: 'length' })).toEqual({
      stopReason: 'max_tokens'
    })
    expect(openCodeEnded({ finish: 'content-filter' })).toEqual({
      stopReason: 'refusal'
    })
    expect(openCodeEnded({ error: { name: 'MessageOutputLengthError', data: {} } })).toEqual({
      stopReason: 'max_tokens'
    })
    expect(openCodeEnded({ error: { name: 'ContentFilterError', data: {} } })).toEqual({
      stopReason: 'refusal'
    })
    expect(openCodeEnded({ error: { name: 'MessageAbortedError', data: {} } })).toEqual({
      stopReason: 'cancelled'
    })
    expect(
      openCodeEnded({ finish: 'stop' }, { name: 'MessageAbortedError', data: { message: 'x' } })
    ).toEqual({ stopReason: 'cancelled' })
    expect(
      openCodeEnded({
        error: { name: 'ProviderAuthError', data: { message: 'bad key' } }
      })
    ).toEqual({
      stopReason: 'error',
      error: { code: -32603, message: 'bad key' }
    })
    expect(openCodeEnded(undefined, { name: 'UnknownError', data: {} })).toEqual({
      stopReason: 'error',
      error: { code: -32603, message: 'UnknownError' }
    })
  })
})

// 0348 VP-05 UT — OpenCode 신호 대응의 규칙 칸(§10 MD-01)을 칸마다 잠근다. 보호 시험 IT-01 은 실측 열만 본다.
import type { Event } from '@opencode-ai/sdk/v2'
import { describe, expect, it } from 'vitest'
import { ACP_INTERNAL_ERROR } from '../../common/acp-port'
import { OpenCodeAcpSignals, openCodeEnded, type OpenCodeReceivedInput } from './acp-signals'

const ROOT = 'ses_root'
const CHILD = 'ses_child'

const ev = (type: string, properties: Record<string, unknown>): Event =>
  ({ id: `evt_${type}`, type, properties }) as unknown as Event
const user = (id: string, sessionID = ROOT): Event =>
  ev('message.updated', { sessionID, info: { id, sessionID, role: 'user' } })
const assistant = (id: string, extra: Record<string, unknown> = {}, sessionID = ROOT): Event =>
  ev('message.updated', { sessionID, info: { id, sessionID, role: 'assistant', ...extra } })
const status = (type: 'busy' | 'retry' | 'idle', sessionID = ROOT): Event =>
  ev('session.status', { sessionID, status: { type } })
const idle = (sessionID = ROOT): Event => ev('session.idle', { sessionID })
const sessionError = (error: unknown, sessionID = ROOT): Event =>
  ev('session.error', { sessionID, error })

/** 신호를 모은다 — 순서까지 본다. */
function run(
  steps: Array<Event | { deliver: string } | { received: OpenCodeReceivedInput[]; event: Event }>
): unknown[] {
  const signals = new OpenCodeAcpSignals(ROOT)
  const out: unknown[] = []
  for (const step of steps) {
    if ('deliver' in step) {
      signals.deliver(step.deliver)
      continue
    }
    if ('received' in step) {
      out.push(...signals.map(step.event, step.received))
      continue
    }
    out.push(...signals.map(step))
  }
  return out
}

describe('openCodeEnded — 끝 이유 칸 (0348 MD-01)', () => {
  it('세션 중단 오류는 마지막 어시스턴트 오류보다 먼저 cancelled 다', () => {
    expect(
      openCodeEnded({ error: { name: 'UnknownError' } }, { name: 'MessageAbortedError' })
    ).toEqual({ stopReason: 'cancelled' })
  })

  it('마지막 어시스턴트 오류가 MessageAbortedError 면 cancelled 다', () => {
    expect(openCodeEnded({ error: { name: 'MessageAbortedError' } })).toEqual({
      stopReason: 'cancelled'
    })
  })

  it('MessageOutputLengthError 는 max_tokens, ContentFilterError 는 refusal 이다', () => {
    expect(openCodeEnded({ error: { name: 'MessageOutputLengthError' } })).toEqual({
      stopReason: 'max_tokens'
    })
    expect(openCodeEnded({ error: { name: 'ContentFilterError' } })).toEqual({
      stopReason: 'refusal'
    })
  })

  it('그 밖의 오류는 error 이고 data.message 를 쓴다', () => {
    expect(openCodeEnded({ error: { name: 'UnknownError', data: { message: '고장' } } })).toEqual({
      stopReason: 'error',
      error: { code: ACP_INTERNAL_ERROR, message: '고장' }
    })
  })

  it('data.message 가 없으면 오류 이름을, 이름도 없으면 OpenCode error 를 쓴다', () => {
    expect(openCodeEnded({ error: { name: 'ProviderAuthError' } })).toEqual({
      stopReason: 'error',
      error: { code: ACP_INTERNAL_ERROR, message: 'ProviderAuthError' }
    })
    expect(openCodeEnded({ error: {} })).toEqual({
      stopReason: 'error',
      error: { code: ACP_INTERNAL_ERROR, message: 'OpenCode error' }
    })
  })

  it('finish length 는 max_tokens, content-filter 는 refusal, 그 밖은 end_turn 이다', () => {
    expect(openCodeEnded({ finish: 'length' })).toEqual({ stopReason: 'max_tokens' })
    expect(openCodeEnded({ finish: 'content-filter' })).toEqual({ stopReason: 'refusal' })
    expect(openCodeEnded({ finish: 'stop' })).toEqual({ stopReason: 'end_turn' })
    expect(openCodeEnded(undefined)).toEqual({ stopReason: 'end_turn' })
  })

  it('마지막 어시스턴트 오류가 없으면 세션 오류를 쓴다', () => {
    expect(openCodeEnded({ finish: 'stop' }, { name: 'ContentFilterError' })).toEqual({
      stopReason: 'refusal'
    })
    expect(
      openCodeEnded({ error: { name: 'ContentFilterError' } }, { name: 'UnknownError' })
    ).toEqual({
      stopReason: 'refusal'
    })
  })
})

describe('OpenCodeAcpSignals.map — 이벤트 대응 (0348 MD-01)', () => {
  it('넘긴 messageID 의 사용자 메시지 저장이 삽입이고, 그 뒤 busy 가 running 이다', () => {
    const out = run([{ deliver: 'msg_1' }, user('msg_1'), status('busy')])
    expect(out).toEqual([
      { kind: 'inserted', messageId: 'msg_1', content: undefined },
      { kind: 'running' }
    ])
  })

  it('넘기지 않은 사용자 메시지는 삽입 신호가 없다', () => {
    expect(run([user('msg_other')])).toEqual([])
  })

  it('retry 는 running 과 재시도 notice 를 내고, busy 는 running 만 내며, 다른 세션의 retry 는 무시한다', () => {
    expect(
      run([
        ev('session.status', {
          sessionID: ROOT,
          status: { type: 'retry', attempt: 3, message: '일시 과부하', next: 1000 }
        })
      ])
    ).toStrictEqual([
      { kind: 'running' },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'notice',
          severity: 'warning',
          title: '재시도 3',
          description: '일시 과부하'
        }
      }
    ])
    expect(run([status('busy')])).toStrictEqual([{ kind: 'running' }])
    expect(
      run([
        ev('session.status', {
          sessionID: CHILD,
          status: { type: 'retry', attempt: 3, message: '자식 재시도', next: 1000 }
        })
      ])
    ).toStrictEqual([])
    expect(
      run([
        ev('session.idle', {
          sessionID: ROOT,
          status: { type: 'retry', attempt: 1, message: '무시', next: 1000 }
        })
      ])
    ).toStrictEqual([{ kind: 'ended', stopReason: 'end_turn' }])
  })

  it('idle 상태와 session.idle 은 끝이고, 끝 이유는 구간의 마지막 어시스턴트 메시지로 정한다', () => {
    expect(run([assistant('a1', { finish: 'length' }), status('idle')])).toEqual([
      { kind: 'ended', stopReason: 'max_tokens' }
    ])
    expect(run([assistant('a2', { finish: 'content-filter' }), idle()])).toEqual([
      { kind: 'ended', stopReason: 'refusal' }
    ])
  })

  it('끝마다 구간 기록을 비운다 — 다음 구간의 idle 은 앞 구간 오류를 물려받지 않는다', () => {
    expect(
      run([sessionError({ name: 'UnknownError', data: { message: '앞' } }), idle(), idle()])
    ).toEqual([
      { kind: 'ended', stopReason: 'error', error: { code: ACP_INTERNAL_ERROR, message: '앞' } },
      { kind: 'ended', stopReason: 'end_turn' }
    ])
  })

  it('하위 세션 이벤트는 신호를 내지 않는다', () => {
    expect(
      run([
        user('msg_child', CHILD),
        ev('session.status', { sessionID: CHILD, status: { type: 'busy' } }),
        idle(CHILD)
      ])
    ).toEqual([])
  })

  it('하네스 입력은 넘긴 사용자 메시지 뒤, running 앞에 삽입으로 나온다', () => {
    const origin = { kind: 'automatic' } as const
    const out = run([
      {
        event: status('busy'),
        received: [{ uuid: 'in_1', text: '자동 입력', origin }]
      }
    ])
    expect(out).toEqual([
      {
        kind: 'inserted',
        messageId: 'in_1',
        content: [{ type: 'text', text: '자동 입력' }],
        origin
      },
      { kind: 'running' }
    ])
  })

  it('세션 중단 오류는 idle 이 오기 전 끝 신호에서 cancelled 다', () => {
    expect(run([sessionError({ name: 'MessageAbortedError' }), idle()])).toEqual([
      { kind: 'ended', stopReason: 'cancelled' }
    ])
  })
})

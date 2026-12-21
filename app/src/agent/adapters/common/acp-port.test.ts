import { describe, expect, it } from 'vitest'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_ORIGIN_META,
  ACP_PROMPT_UNSENT,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsent,
  acpPromptUnsentError,
  withAcpContent
} from './acp-port'

describe('ACP 포트 상수', () => {
  it('오류 코드 셋 값과 확장 키 값이 ACP·JSON-RPC 원값과 같다', () => {
    expect(ACP_REQUEST_CANCELLED).toBe(-32800)
    expect(ACP_INVALID_PARAMS).toBe(-32602)
    expect(ACP_INTERNAL_ERROR).toBe(-32603)
    expect(ACP_ORIGIN_META).toBe('com.orcinus-orca/origin')
  })
})

describe('acpPromptUnsent — 표 C3 (VP-05·08)', () => {
  it.each([
    ['null', null],
    ['문자열', 'unsent'],
    ['다른 표지 값', { [ACP_PROMPT_UNSENT]: 'other' }]
  ])('data 가 %s 이면 undefined 다', (_label, data) => {
    expect(
      acpPromptUnsent(new AcpPortError({ code: ACP_INTERNAL_ERROR, message: 'x', data }))
    ).toBeUndefined()
  })

  it('AcpPortError 가 아닌 값은 undefined 다', () => {
    expect(acpPromptUnsent(new Error('plain'))).toBeUndefined()
  })

  it('cause 없이 만든 거부는 cause 속성이 없고 표지를 읽는다', () => {
    const err = acpPromptUnsentError('retry', ACP_REQUEST_CANCELLED, 'cancelled')
    expect('cause' in err).toBe(false)
    expect(acpPromptUnsent(err)).toBe('retry')
  })

  it('cause 가 있으면 그대로 싣는다', () => {
    const root = new Error('root')
    const err = acpPromptUnsentError('failed', ACP_INTERNAL_ERROR, 'boom', root)
    expect(err.cause).toBe(root)
    expect(acpPromptUnsent(err)).toBe('failed')
  })
})

describe('withAcpContent — 표 C4 (VP-02)', () => {
  it('끝(ended) 신호가 있으면 내용 신호를 ended 바로 앞에 둔다', () => {
    const out = withAcpContent(
      [
        { kind: 'inserted', messageId: 'm1' },
        { kind: 'running' },
        { kind: 'ended', stopReason: 'end_turn' }
      ],
      [
        {
          kind: 'update',
          update: {
            sessionUpdate: 'agent_message',
            messageId: 'a1',
            content: [{ type: 'text', text: 'hi' }]
          }
        },
        {
          kind: 'update',
          update: { sessionUpdate: 'usage_update', used: 10 }
        }
      ]
    )
    expect(out.map((s) => s.kind)).toStrictEqual([
      'inserted',
      'running',
      'update',
      'update',
      'ended'
    ])
  })

  it('ended 가 맨 앞이어도 내용 신호를 맨 앞에 끼워 ended 가 마지막이 되게 한다', () => {
    const out = withAcpContent(
      [{ kind: 'ended', stopReason: 'end_turn' }],
      [{ kind: 'update', update: { sessionUpdate: 'usage_update', used: 5 } }]
    )
    expect(out.map((s) => s.kind)).toStrictEqual(['update', 'ended'])
  })

  it('ended 신호가 없으면 수명 신호 뒤에 내용을 잇는다', () => {
    const out = withAcpContent(
      [{ kind: 'running' }],
      [
        {
          kind: 'update',
          update: {
            sessionUpdate: 'agent_message_chunk',
            messageId: 'a1',
            content: { type: 'text', text: 'x' }
          }
        }
      ]
    )
    expect(out.map((s) => s.kind)).toStrictEqual(['running', 'update'])
  })

  it('내용 신호가 비면 원래 배열 내용을 유지한 새 배열(또는 동일 순서)을 돌려준다', () => {
    const lifecycle = [
      { kind: 'running' as const },
      { kind: 'ended' as const, stopReason: 'end_turn' as const }
    ]
    expect(withAcpContent(lifecycle, [])).toStrictEqual(lifecycle)
  })
})

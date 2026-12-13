import { describe, expect, it } from 'vitest'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_ORIGIN_META,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptText,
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

describe('acpPromptText', () => {
  it('text 블록 여럿은 빈 줄로 잇는다', () => {
    expect(
      acpPromptText([
        { type: 'text', text: '첫째' },
        { type: 'text', text: '둘째' }
      ])
    ).toBe('첫째\n\n둘째')
  })

  it('빈 배열은 빈 글이다', () => {
    expect(acpPromptText([])).toBe('')
  })

  it.each([
    ['image', { type: 'image', data: 'AAAA', mimeType: 'image/png' }],
    ['audio', { type: 'audio', data: 'AAAA', mimeType: 'audio/wav' }],
    ['resource_link', { type: 'resource_link', name: 'a', uri: 'file:///a' }],
    ['resource', { type: 'resource', resource: { uri: 'file:///a', text: 'x' } }]
  ])('%s 블록은 -32602 로 거부한다', (_kind, block) => {
    let caught: unknown
    try {
      acpPromptText([block as never])
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(AcpPortError)
    expect((caught as AcpPortError).error.code).toBe(ACP_INVALID_PARAMS)
  })

  it('text 가 섞인 배열도 밖의 블록이 있으면 거부한다', () => {
    expect(() =>
      acpPromptText([
        { type: 'text', text: 'a' },
        { type: 'audio', data: 'AAAA', mimeType: 'audio/wav' }
      ] as never)
    ).toThrow(AcpPortError)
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

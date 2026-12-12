import { describe, expect, it } from 'vitest'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_ORIGIN_META,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptText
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
    [
      'resource',
      { type: 'resource', resource: { uri: 'file:///a', text: 'x' } }
    ]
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

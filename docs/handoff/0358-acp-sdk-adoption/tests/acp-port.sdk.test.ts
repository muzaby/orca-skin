// 0358 IT-02 · AR-02 — 포트의 오류·오류 코드·요청 메서드는 SDK 의 것이다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `AcpPortError` 는 SDK `RequestError` 다 — 코드·메시지·데이터는 SDK 가 JSON-RPC 오류로 내는 값 그대로이고(H5 의 SDK 연결이
// 그대로 보낸다), 앞 handoff 의 처리기·시험이 읽는 `error` 보기와 원 오류(`cause`)를 함께 갖는다. 오류 코드 상수는 SDK 오류
// 팩토리의 코드이고, 사용자 응답 요청의 메서드는 SDK 메서드 상수다(ADR-026).

import { describe, expect, it } from 'vitest'
import { RequestError, methods } from './acp-sdk'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_METHOD_NOT_FOUND,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsent,
  acpPromptUnsentError
} from './acp-port'
import { acpUserRequest } from './acp-requests'

describe('0358 IT-02 포트의 오류와 메서드', () => {
  it('AcpPortError 는 SDK RequestError 이고 error 보기와 cause 를 갖는다', () => {
    const cause = new Error('원 오류')
    const error = new AcpPortError(
      { code: -32602, message: '받지 않는 내용', data: { field: 'prompt' } },
      { cause }
    )
    expect(error).toBeInstanceOf(RequestError)
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('AcpPortError')
    expect([error.code, error.message, error.data]).toEqual([
      -32602,
      '받지 않는 내용',
      { field: 'prompt' }
    ])
    expect(error.error).toEqual({
      code: -32602,
      message: '받지 않는 내용',
      data: { field: 'prompt' }
    })
    expect(error.cause).toBe(cause)
    expect(error.toErrorResponse()).toEqual({
      code: -32602,
      message: '받지 않는 내용',
      data: { field: 'prompt' }
    })
    const bare = new AcpPortError({ code: -32800, message: '닫힘' })
    expect('cause' in bare).toBe(false)
    expect(bare.data).toBeUndefined()
    // Error 생성자와 같이 cause 키가 있을 때만 싣는다 — 빈 옵션은 cause 가 없다.
    expect('cause' in new AcpPortError({ code: -32800, message: '닫힘' }, {})).toBe(false)
  })

  it('오류 코드 상수는 SDK 오류 팩토리의 코드다', () => {
    expect([
      ACP_REQUEST_CANCELLED,
      ACP_INVALID_PARAMS,
      ACP_INTERNAL_ERROR,
      ACP_METHOD_NOT_FOUND
    ]).toEqual([
      RequestError.requestCancelled().code,
      RequestError.invalidParams().code,
      RequestError.internalError().code,
      RequestError.methodNotFound('x').code
    ])
    expect([
      ACP_REQUEST_CANCELLED,
      ACP_INVALID_PARAMS,
      ACP_INTERNAL_ERROR,
      ACP_METHOD_NOT_FOUND
    ]).toEqual([-32800, -32602, -32603, -32601])
  })

  it('넘기지 않은 prompt 의 거부도 RequestError 이고 data 에 다음 길을 싣는다', () => {
    const error = acpPromptUnsentError('restart', ACP_INVALID_PARAMS, '다시 열어야 한다')
    expect(error).toBeInstanceOf(RequestError)
    expect(error.data).toEqual({ 'com.orcinus-orca/unsent': 'restart' })
    expect(acpPromptUnsent(error)).toBe('restart')
  })

  it('사용자 응답 요청의 메서드는 SDK 메서드 상수다', () => {
    const where = { sessionId: 's1', toolCallId: 'c1' }
    const tool = acpUserRequest(
      { kind: 'tool_approval', toolName: 'Bash', input: { command: 'ls' } } as never,
      where
    )
    expect(tool.method).toBe(methods.client.session.requestPermission)
    const question = acpUserRequest(
      {
        kind: 'ask_question',
        request: {
          requestId: 'q1',
          questions: [{ question: '어느 쪽?', header: '고르기', options: [], multiSelect: false }]
        }
      } as never,
      where
    )
    expect(question.method).toBe(methods.client.elicitation.create)
  })
})

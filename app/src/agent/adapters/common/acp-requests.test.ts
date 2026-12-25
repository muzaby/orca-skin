// 0355 MD-01 UT — 사용자 응답 요청 ↔ ACP v2 대응 네 함수와 요청기(표 U1).
import { describe, expect, it, vi } from 'vitest'
import type {
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpRequestPermissionResponse
} from '../../../shared/acp/v2'
import type { ApprovalResolution, PermissionAction } from '../../../shared/ipc'
import type { AcpAgentOutput } from './acp-agent-app'
import { createAcpLifecycle } from './acp-lifecycle'
import { ACP_METHOD_NOT_FOUND, AcpPortError } from './acp-port'
import {
  ACP_PROVIDER_REQUEST_META,
  ACP_RESOLUTION_META,
  PLAN_REVIEW_TOOL,
  acpUserAction,
  acpUserRequest,
  acpUserRequester,
  acpUserResolution,
  acpUserResponse,
  type AcpUserRequest
} from './acp-requests'

const providerRequest = {
  requestId: 'req-1',
  toolUseId: 'tu-1',
  agentId: 'agent-1',
  generation: 'gen-1'
}

const toolWithCoords: PermissionAction = {
  kind: 'tool_approval',
  toolName: 'Bash',
  input: { command: 'ls -la' },
  providerRequest
}
const toolWithoutCoords: PermissionAction = {
  kind: 'tool_approval',
  toolName: 'Write',
  input: { file_path: 'a.ts', content: 'x' }
}
const planAction: PermissionAction = {
  kind: 'plan_review',
  request: { requestId: '', plan: '# Plan\n1. step' },
  input: { allowedPrompts: [] },
  providerRequest
}
const questionAction: PermissionAction = {
  kind: 'ask_question',
  request: {
    requestId: '',
    questions: [
      {
        header: 'Single',
        question: 'Q1',
        multiSelect: false,
        options: [
          { label: 'A', description: 'opt A' },
          { label: 'B', description: 'opt B' }
        ]
      },
      {
        header: 'Multi',
        question: 'Q2',
        multiSelect: true,
        options: [
          { label: 'X', description: 'opt X' },
          { label: 'Y', description: 'opt Y' }
        ]
      },
      {
        header: 'Free',
        question: 'Q3',
        multiSelect: false,
        options: []
      }
    ]
  },
  providerRequest
}

describe('acpUserRequest / acpUserAction — 동작 ↔ 요청 모양과 왕복', () => {
  it('① 동작 넷(도구 · 좌표 없는 도구 · 계획 · 질문)은 요청 → 동작 왕복이 일치한다', () => {
    for (const action of [toolWithCoords, toolWithoutCoords, planAction, questionAction]) {
      const request = acpUserRequest(action, { sessionId: 's1', toolCallId: 'tc-1' })
      expect(acpUserAction(request)).toStrictEqual(action)
    }
  })

  it('권한 요청은 도구 이름·선택지 수·subject 도구 호출의 제목·이름·종류를 정확히 싣는다', () => {
    const toolReq = acpUserRequest(toolWithCoords, { sessionId: 's1', toolCallId: 'tc-bash' })
    expect(toolReq.method).toBe('session/request_permission')
    if (toolReq.method !== 'session/request_permission') return
    expect(toolReq.params.title).toBe('Bash')
    expect(toolReq.params.options.map((o) => o.kind)).toStrictEqual([
      'allow_once',
      'allow_always',
      'reject_once'
    ])
    expect(toolReq.params.subject).toStrictEqual({
      type: 'tool_call',
      toolCall: {
        toolCallId: 'tc-bash',
        title: 'Bash',
        name: 'Bash',
        kind: 'execute',
        status: 'pending',
        rawInput: { command: 'ls -la' }
      }
    })

    const planReq = acpUserRequest(planAction, { sessionId: 's1', toolCallId: 'tc-plan' })
    expect(planReq.method).toBe('session/request_permission')
    if (planReq.method !== 'session/request_permission') return
    expect(planReq.params.title).toBe(PLAN_REVIEW_TOOL)
    expect(planReq.params.options.map((o) => o.kind)).toStrictEqual(['allow_once', 'reject_once'])
    expect(planReq.params.subject).toStrictEqual({
      type: 'tool_call',
      toolCall: {
        toolCallId: 'tc-plan',
        title: PLAN_REVIEW_TOOL,
        name: PLAN_REVIEW_TOOL,
        kind: 'switch_mode',
        status: 'pending',
        content: [{ type: 'content', content: { type: 'text', text: '# Plan\n1. step' } }],
        rawInput: { allowedPrompts: [] }
      }
    })
  })

  it('질문 요청은 q<i> · 선택지 있을 때만 q<i>_other · response 속성을 구성한다', () => {
    const req = acpUserRequest(questionAction, { sessionId: 's1' })
    expect(req.method).toBe('elicitation/create')
    if (req.method !== 'elicitation/create') return
    expect(req.params.toolCallId).toBeUndefined()
    expect(Object.keys(req.params.requestedSchema.properties)).toStrictEqual([
      'q0',
      'q0_other',
      'q1',
      'q1_other',
      'q2',
      'response'
    ])
    expect(req.params.requestedSchema.properties.q0?.type).toBe('string')
    expect(req.params.requestedSchema.properties.q1?.type).toBe('array')
    expect(req.params.requestedSchema.properties.q2?.type).toBe('string')
    expect(req.params.requestedSchema.properties.q2_other).toBeUndefined()
  })

  it('⑨ toolCallId 없는 권한 요청은 빈 문자열을 싣는다', () => {
    const req = acpUserRequest(toolWithoutCoords, { sessionId: 's1' })
    expect(req.method).toBe('session/request_permission')
    if (req.method !== 'session/request_permission') return
    expect(
      req.params.subject?.type === 'tool_call' ? req.params.subject.toolCall.toolCallId : null
    ).toBe('')
  })
})

describe('acpUserResponse / acpUserResolution — 권한 해소 ↔ 응답', () => {
  const toolReq = acpUserRequest(toolWithCoords, { sessionId: 's1', toolCallId: 'tc-1' })

  it('② 권한 해소 여섯은 응답 → 해소 왕복이 toStrictEqual 로 일치한다', () => {
    const resolutions: ApprovalResolution[] = [
      { behavior: 'allow' },
      { behavior: 'allow', updatedPermissions: [{ toolName: 'Bash', scope: 'session' }] },
      { behavior: 'allow', updatedInput: { command: 'pwd' } },
      { behavior: 'deny' },
      { behavior: 'deny', message: '차단됨', interrupt: true },
      { behavior: 'deny', planFeedback: { comments: [], note: '수정 요청' } }
    ]
    for (const resolution of resolutions) {
      const response = acpUserResponse(toolReq, resolution, false)
      expect(acpUserResolution(toolReq, response)).toStrictEqual(resolution)
    }
    // allow_once 와 allow_always 선택지 구분 확인
    expect(acpUserResponse(toolReq, { behavior: 'allow' }, false)).toStrictEqual({
      outcome: { outcome: 'selected', optionId: 'allow_once' }
    })
    expect(
      acpUserResponse(
        toolReq,
        { behavior: 'allow', updatedPermissions: [{ toolName: 'Bash', scope: 'session' }] },
        false
      )
    ).toStrictEqual({
      outcome: { outcome: 'selected', optionId: 'allow_always' }
    })
  })

  it('③ 응답 없음 · cancelled · optionId 붙은 cancelled · 모르는 optionId · reject_always 는 모두 deny 다', () => {
    const reqWithRejectAlways: AcpUserRequest = {
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        title: 'Bash',
        options: [
          { optionId: 'a1', name: '허용', kind: 'allow_once' },
          { optionId: 'r2', name: '항상 거부', kind: 'reject_always' }
        ]
      }
    }
    expect(acpUserResolution(toolReq, undefined)).toStrictEqual({ behavior: 'deny' })
    expect(acpUserResolution(toolReq, { outcome: { outcome: 'cancelled' } })).toStrictEqual({
      behavior: 'deny'
    })
    // cancelled 에 optionId 가 섞여 와도 선택된 것이 아니다
    expect(
      acpUserResolution(toolReq, {
        outcome: {
          outcome: 'cancelled',
          optionId: 'allow_once'
        } as unknown as AcpRequestPermissionResponse['outcome']
      })
    ).toStrictEqual({ behavior: 'deny' })
    expect(
      acpUserResolution(toolReq, { outcome: { outcome: 'selected', optionId: 'unknown-opt' } })
    ).toStrictEqual({ behavior: 'deny' })
    expect(
      acpUserResolution(reqWithRejectAlways, { outcome: { outcome: 'selected', optionId: 'r2' } })
    ).toStrictEqual({ behavior: 'deny' })
    // 취소 또는 해소 없음 → cancelled
    expect(acpUserResponse(toolReq, { behavior: 'allow' }, true)).toStrictEqual({
      outcome: { outcome: 'cancelled' }
    })
    expect(acpUserResponse(toolReq, undefined, false)).toStrictEqual({
      outcome: { outcome: 'cancelled' }
    })
  })

  it('④ subject name 없는 요청의 allow_always 는 title 을 도구 이름으로 쓴다', () => {
    const noSubjectName: AcpUserRequest = {
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        title: 'CustomTool',
        options: [{ optionId: 'always', name: '항상', kind: 'allow_always' }],
        subject: { type: 'tool_call', toolCall: { toolCallId: 'tc-x' } }
      }
    }
    expect(
      acpUserResolution(noSubjectName, { outcome: { outcome: 'selected', optionId: 'always' } })
    ).toStrictEqual({
      behavior: 'allow',
      updatedPermissions: [{ toolName: 'CustomTool', scope: 'session' }]
    })
    expect(acpUserAction(noSubjectName)).toStrictEqual({
      kind: 'tool_approval',
      toolName: 'CustomTool',
      input: undefined
    })
  })

  it('⑤ 계획 요청 + updatedPermissions 는 allow_once, 거부 선택지 없는 요청 + deny 는 cancelled 다', () => {
    const planReq = acpUserRequest(planAction, { sessionId: 's1', toolCallId: 'tc-plan' })
    expect(
      acpUserResponse(
        planReq,
        {
          behavior: 'allow',
          updatedPermissions: [{ toolName: PLAN_REVIEW_TOOL, scope: 'session' }]
        },
        false
      )
    ).toStrictEqual({
      outcome: { outcome: 'selected', optionId: 'allow_once' }
    })

    const allowOnlyReq: AcpUserRequest = {
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        title: 'Bash',
        options: [{ optionId: 'once', name: '허용', kind: 'allow_once' }]
      }
    }
    expect(acpUserResponse(allowOnlyReq, { behavior: 'deny' }, false)).toStrictEqual({
      outcome: { outcome: 'cancelled' }
    })
  })
})

describe('acpUserResponse / acpUserResolution — 질문(elicitation) 응답과 경계', () => {
  const qReq = acpUserRequest(questionAction, { sessionId: 's1' })

  it('⑥ 질문 답 왕복 · 직접 입력 우선 · 공백/비문자 무시 · content null · 여러 개 비문자 필터 · 선택지 없음', () => {
    const full: ApprovalResolution = {
      behavior: 'allow',
      updatedInput: {
        answers: { Q1: 'B', Q2: ['X', 'custom-y'], Q3: 'free text' },
        response: 'extra note'
      }
    }
    const encoded = acpUserResponse(qReq, full, false)
    expect(encoded).toStrictEqual({
      action: 'accept',
      content: {
        q0: 'B',
        q1: ['X'],
        q1_other: 'custom-y',
        q2: 'free text',
        response: 'extra note'
      }
    })
    expect(acpUserResolution(qReq, encoded)).toStrictEqual(full)

    // 하나 고르기: 직접 입력(공백 아님)이 고른 값보다 앞
    expect(
      acpUserResolution(qReq, {
        action: 'accept',
        content: { q0: 'A', q0_other: '직접 입력' }
      })
    ).toStrictEqual({
      behavior: 'allow',
      updatedInput: { answers: { Q1: '직접 입력' } }
    })

    // 하나 고르기: q0_other 가 공백뿐이거나 문자열이 아니면(수) 고른 값을 쓴다
    expect(
      acpUserResolution(qReq, {
        action: 'accept',
        content: { q0: 'A', q0_other: '   ' }
      })
    ).toStrictEqual({
      behavior: 'allow',
      updatedInput: { answers: { Q1: 'A' } }
    })
    expect(
      acpUserResolution(qReq, {
        action: 'accept',
        content: { q0: 'B', q0_other: 42 }
      })
    ).toStrictEqual({
      behavior: 'allow',
      updatedInput: { answers: { Q1: 'B' } }
    })

    // 여러 개 고르기: 배열에 문자열 아닌 값이 섞이면 문자열만 취하고 직접 입력을 붙인다
    expect(
      acpUserResolution(qReq, {
        action: 'accept',
        content: {
          q1: ['X', 123 as unknown as string, 'Y'],
          q1_other: 'other-z'
        }
      })
    ).toStrictEqual({
      behavior: 'allow',
      updatedInput: { answers: { Q2: ['X', 'Y', 'other-z'] } }
    })

    // content null → 빈 answers
    expect(acpUserResolution(qReq, { action: 'accept', content: null })).toStrictEqual({
      behavior: 'allow',
      updatedInput: { answers: {} }
    })

    // 선택지 없는 질문의 직접 답 왕복
    const freeOnly: ApprovalResolution = {
      behavior: 'allow',
      updatedInput: { answers: { Q3: 'hello' } }
    }
    expect(acpUserResolution(qReq, acpUserResponse(qReq, freeOnly, false))).toStrictEqual(freeOnly)

    // decline (+ resolution _meta) · cancel · 해소 없음
    const declineResp = acpUserResponse(qReq, { behavior: 'deny', message: '취소함' }, false)
    expect(declineResp).toStrictEqual({
      action: 'decline',
      _meta: { [ACP_RESOLUTION_META]: { message: '취소함' } }
    })
    expect(acpUserResolution(qReq, declineResp)).toStrictEqual({
      behavior: 'deny',
      message: '취소함'
    })
    expect(acpUserResponse(qReq, { behavior: 'deny' }, true)).toStrictEqual({ action: 'cancel' })
    expect(acpUserResponse(qReq, undefined, false)).toStrictEqual({ action: 'cancel' })
    expect(acpUserResolution(qReq, { action: 'cancel' })).toStrictEqual({ behavior: 'deny' })
    expect(acpUserResolution(qReq, undefined)).toStrictEqual({ behavior: 'deny' })
  })
})

describe('acpUserAction — 처리기 해석 경계(⑦ · ⑨)', () => {
  it('switch_mode 인데 글 없음 · 글 있는데 kind execute → 둘 다 도구 승인이다', () => {
    const switchNoText: AcpUserRequest = {
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        title: PLAN_REVIEW_TOOL,
        options: [{ optionId: 'a', name: '승인', kind: 'allow_once' }],
        subject: {
          type: 'tool_call',
          toolCall: { toolCallId: 'tc-1', name: PLAN_REVIEW_TOOL, kind: 'switch_mode', content: [] }
        }
      }
    }
    expect(acpUserAction(switchNoText)).toStrictEqual({
      kind: 'tool_approval',
      toolName: PLAN_REVIEW_TOOL,
      input: undefined
    })

    const executeWithText: AcpUserRequest = {
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        title: 'Bash',
        options: [{ optionId: 'a', name: '허용', kind: 'allow_once' }],
        subject: {
          type: 'tool_call',
          toolCall: {
            toolCallId: 'tc-2',
            name: 'Bash',
            kind: 'execute',
            content: [{ type: 'content', content: { type: 'text', text: 'not a plan' } }]
          }
        }
      }
    }
    expect(acpUserAction(executeWithText)).toStrictEqual({
      kind: 'tool_approval',
      toolName: 'Bash',
      input: undefined
    })
  })

  it('계획 검토에 글 아닌 내용 블록이 섞이면 글만 계획으로 모으고 rawInput 없으면 input 키가 없다', () => {
    const mixedPlan: AcpUserRequest = {
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        title: PLAN_REVIEW_TOOL,
        options: [{ optionId: 'a', name: '승인', kind: 'allow_once' }],
        subject: {
          type: 'tool_call',
          toolCall: {
            toolCallId: 'tc-3',
            name: PLAN_REVIEW_TOOL,
            kind: 'switch_mode',
            content: [
              { type: 'terminal', terminalId: 'term-1' },
              { type: 'content', content: { type: 'text', text: 'line 1' } },
              { type: 'content', content: { type: 'image', data: 'abc', mimeType: 'image/png' } },
              { type: 'content', content: { type: 'text', text: 'line 2' } }
            ]
          }
        }
      }
    }
    const action = acpUserAction(mixedPlan)
    expect(action).toStrictEqual({
      kind: 'plan_review',
      request: { requestId: '', plan: 'line 1\nline 2' }
    })
    expect('input' in action).toBe(false)
  })

  it('title/description 없는 속성 → 빈 문자열 · enum 고르기 · 잘못된 providerRequest → 좌표 없음', () => {
    const enumReq: AcpCreateElicitationRequest = {
      sessionId: 's1',
      mode: 'form',
      message: 'msg',
      requestedSchema: {
        type: 'object',
        properties: {
          q0: { type: 'string', enum: ['one', 'two'] },
          q1: { type: 'array', items: { type: 'string', enum: ['m1', 'm2'] } }
        }
      },
      _meta: {
        [ACP_PROVIDER_REQUEST_META]: { requestId: 123, toolUseId: 'tu-1' }
      }
    }
    const action = acpUserAction({ method: 'elicitation/create', params: enumReq })
    expect(action).toStrictEqual({
      kind: 'ask_question',
      request: {
        requestId: '',
        questions: [
          {
            header: '',
            question: '',
            multiSelect: false,
            options: [
              { label: 'one', description: '' },
              { label: 'two', description: '' }
            ]
          },
          {
            header: '',
            question: '',
            multiSelect: true,
            options: [
              { label: 'm1', description: '' },
              { label: 'm2', description: '' }
            ]
          }
        ]
      }
    })
    expect('providerRequest' in action).toBe(false)
  })
})

describe('acpUserRequester — 요청기 분기(⑧)', () => {
  const refused = async (): Promise<never> => {
    throw new AcpPortError({ code: ACP_METHOD_NOT_FOUND, message: '모르는 메서드' })
  }

  it('요청의 대상이 없으면 묻지 않고 deny 다(상태 그대로)', async () => {
    const states: string[] = []
    const requestPermission = vi.fn(refused)
    const output: AcpAgentOutput = {
      update: ({ update }) => {
        if (update.sessionUpdate === 'state_update') states.push(update.state)
      },
      requestPermission,
      createElicitation: refused
    }
    const lc = createAcpLifecycle(output, 's1')
    lc.apply({ kind: 'running' })
    const requester = acpUserRequester(output, lc, () => undefined)
    expect(await requester(toolWithCoords)).toStrictEqual({ behavior: 'deny' })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(states).toStrictEqual(['running'])
  })

  it('client 가 모르는 메서드로 거부한 질문은 deny 이고, 도구 승인은 묻는다', async () => {
    const states: string[] = []
    const requestPermission = vi.fn(async (): Promise<AcpRequestPermissionResponse> => ({
      outcome: { outcome: 'selected', optionId: 'allow_once' }
    }))
    const output: AcpAgentOutput = {
      update: ({ update }) => {
        if (update.sessionUpdate === 'state_update') states.push(update.state)
      },
      requestPermission,
      createElicitation: refused
    }
    const lc = createAcpLifecycle(output, 's1')
    lc.apply({ kind: 'running' })
    const requester = acpUserRequester(output, lc, () => ({ toolCallId: 'tc-1' }))
    expect(await requester(questionAction)).toStrictEqual({ behavior: 'deny' })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(await requester(toolWithCoords)).toStrictEqual({ behavior: 'allow' })
    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(states.at(-1)).toBe('running')
  })

  it('답을 기다리는 동안 신호가 끊기면 늦게 온 허락도 deny 다', async () => {
    const answer = Promise.withResolvers<AcpRequestPermissionResponse>()
    const output: AcpAgentOutput = {
      update: () => {},
      requestPermission: () => answer.promise,
      createElicitation: refused
    }
    const requester = acpUserRequester(output, createAcpLifecycle(output, 's1'), () => ({
      toolCallId: 'tc-1'
    }))
    const controller = new AbortController()
    const asked = requester(toolWithCoords, controller.signal)
    controller.abort()
    answer.resolve({ outcome: { outcome: 'selected', optionId: 'allow_once' } })
    expect(await asked).toStrictEqual({ behavior: 'deny' })
  })

  it('질문은 createElicitation 으로, 도구 승인은 requestPermission 으로 묻는다(0358 — SDK 메서드 상수 갈래)', async () => {
    const requestPermission = vi.fn(async (): Promise<AcpRequestPermissionResponse> => ({
      outcome: { outcome: 'selected', optionId: 'allow_once' }
    }))
    const createElicitation = vi.fn(async (): Promise<AcpCreateElicitationResponse> => ({
      action: 'decline'
    }))
    const client: AcpAgentOutput = { update: () => {}, requestPermission, createElicitation }
    const lc = createAcpLifecycle(client, 's1')
    const requester = acpUserRequester(client, lc, () => ({ toolCallId: 'tc-1' }))

    await requester(questionAction)
    expect(createElicitation).toHaveBeenCalledTimes(1)
    expect(requestPermission).not.toHaveBeenCalled()
    await requester(toolWithCoords)
    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(createElicitation).toHaveBeenCalledTimes(1)
  })

  it('client 가 거부하거나 닫힌 수명 기계면 deny 를 돌려준다', async () => {
    const client: AcpAgentOutput = {
      update: () => {},
      requestPermission: async () => {
        throw new Error('transport failed')
      },
      createElicitation: async (): Promise<AcpCreateElicitationResponse> => {
        throw new Error('elicit failed')
      }
    }
    const lc = createAcpLifecycle(client, 's1')
    const requester = acpUserRequester(client, lc, () => ({ toolCallId: 'tc-1' }))

    expect(await requester(toolWithCoords)).toStrictEqual({ behavior: 'deny' })
    expect(await requester(questionAction)).toStrictEqual({ behavior: 'deny' })

    lc.close()
    expect(await requester(toolWithCoords)).toStrictEqual({ behavior: 'deny' })
  })
})

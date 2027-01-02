// 0355 시험 보조 — 승인 콜백을 ACP client 의 요청 처리기로 감싸고, 어댑터 쪽에는 연결로 묻는 승인 요청기를 준다.
import type {
  AcpCreateElicitationResponse,
  AcpRequestPermissionResponse
} from '../../../shared/acp/v2'
import type { ApprovalResolution, PermissionAction } from '../../../shared/ipc'
import { makeClassifiedError } from '../../../node/infra/errors'
import { acpAgentApp, createAcpAgentOutput, type AcpAgentChannelOutput } from './acp-agent-app'
import type { AcpTestClient } from './acp-connection.testfixture'
import type { AcpLifecycle } from './acp-lifecycle'
import type { AgentApp } from './acp-sdk'
import {
  acpUserAction,
  acpUserRequester,
  acpUserResponse,
  type AcpUserRequest,
  type AcpUserResponse
} from './acp-requests'

export function acpApprovalClient(
  requestApproval: (action: PermissionAction, signal?: AbortSignal) => Promise<ApprovalResolution>,
  base?: Partial<AcpTestClient>
): AcpTestClient {
  const answer = async (
    request: AcpUserRequest,
    signal?: AbortSignal
  ): Promise<AcpUserResponse> => {
    if (signal?.aborted) return acpUserResponse(request, undefined, true)
    const resolution = await requestApproval(acpUserAction(request), signal)
    return acpUserResponse(request, resolution, signal?.aborted === true)
  }
  return {
    update: base?.update ?? (() => undefined),
    ...(base?.extension ? { extension: base.extension } : {}),
    requestPermission: async (params, signal) =>
      (await answer(
        { method: 'session/request_permission', params },
        signal
      )) as AcpRequestPermissionResponse,
    createElicitation: async (params, signal) =>
      (await answer(
        { method: 'elicitation/create', params },
        signal
      )) as AcpCreateElicitationResponse
  }
}

/**
 * 연결로 묻는 어댑터 흉내 — 출력과 승인 요청기는 프로덕션 것이고, 승인 대기를 수명 기계에 알리지는 않는다(처리기 시험이 상태를
 * 직접 정한다).
 */
export function askingAgent(cancel: () => Promise<undefined> = async () => undefined): {
  agent: AgentApp
  update: AcpAgentChannelOutput['update']
  ask: ReturnType<typeof acpUserRequester>
} {
  const output = createAcpAgentOutput()
  const lifecycle = {
    request: (session, send) => send(session ?? 's1')
  } as Pick<AcpLifecycle, 'request'> as AcpLifecycle
  return {
    agent: acpAgentApp(output, {
      classifyError: (error) => makeClassifiedError('stream_error', String(error)),
      cancel,
      close: () => undefined
    }),
    update: output.update,
    ask: acpUserRequester(output, lifecycle, () => ({}))
  }
}

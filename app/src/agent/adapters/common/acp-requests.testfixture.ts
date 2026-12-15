// 0355 시험 보조 — 기존 requestApproval 콜백을 ACP client(requestPermission · createElicitation) 로 감싼다.
import type {
  AcpCreateElicitationResponse,
  AcpRequestPermissionResponse
} from '../../../shared/acp/v2'
import type { ApprovalResolution, PermissionAction } from '../../../shared/ipc'
import type { AcpClientPort } from './acp-port'
import {
  acpUserAction,
  acpUserResponse,
  type AcpUserRequest,
  type AcpUserResponse
} from './acp-requests'

export function acpApprovalClient(
  requestApproval: (action: PermissionAction, signal?: AbortSignal) => Promise<ApprovalResolution>,
  base?: Partial<AcpClientPort>
): AcpClientPort {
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

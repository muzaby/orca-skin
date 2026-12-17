// 처리기 쪽 ACP client 앱(0362 D-004) — 채널의 agent 앱과 같은 프로세스에서 `connect` 한다.
//
// 어댑터가 보내는 `session/update` 는 순서대로 한 줄로 받는다(SDK 가 메시지마다 이벤트 루프 작업 하나로 배달한다).
// 확장 갱신(`_com.orcinus-orca/…`)은 같은 알림이고 `sessionUpdate` 값으로 가른다(ADR-019).

import { client, methods, type ClientApp } from '../../adapters/common/acp-sdk'
import type {
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpUpdateSessionNotification
} from '../../../shared/acp/v2'
import {
  isOoAcpExtension,
  type OoAcpExtensionNotification
} from '../../adapters/common/acp-extensions'

/** 처리기가 채널의 client 쪽에서 받는 것 — 채널 상태와 사용자 응답 위임이 이 묶음을 준다. */
export interface AcpClientHandlers {
  update(notification: AcpUpdateSessionNotification): void
  extension(notification: OoAcpExtensionNotification): void
  requestPermission(
    request: AcpRequestPermissionRequest,
    signal?: AbortSignal
  ): Promise<AcpRequestPermissionResponse>
  createElicitation(
    request: AcpCreateElicitationRequest,
    signal?: AbortSignal
  ): Promise<AcpCreateElicitationResponse>
}

export function acpClientApp(handlers: AcpClientHandlers): ClientApp {
  return client()
    .onNotification(methods.client.session.update, ({ params }) => {
      const notification = params as AcpUpdateSessionNotification | OoAcpExtensionNotification
      if (isOoAcpExtension(notification.update))
        handlers.extension(notification as OoAcpExtensionNotification)
      else handlers.update(notification as AcpUpdateSessionNotification)
    })
    .onRequest(methods.client.session.requestPermission, ({ params, signal }) =>
      handlers.requestPermission(params as AcpRequestPermissionRequest, signal)
    )
    .onRequest(methods.client.elicitation.create, ({ params, signal }) =>
      handlers.createElicitation(params as AcpCreateElicitationRequest, signal)
    )
}

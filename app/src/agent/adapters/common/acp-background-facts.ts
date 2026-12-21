// 하네스 백그라운드 사실 · 원본 기록을 처리기 client 에 ACP 확장 갱신으로 낸다(0363 · ADR-019).
//
// 어댑터는 하네스 메시지 하나를 해석한 차례대로(원본 기록 → 그 사실들) 그 메시지의 ACP 갱신 뒤, 그 메시지의 묶음을
// 내기 전에 부른다 — 처리기가 사실을 그 묶음의 이벤트보다 먼저 넘기던 차례와 같다. 수명 기계를 거치지 않는다(묶기 전
// 보류 · 닫은 뒤 버림이 없다). 알림 세션은 값의 세션이다. client 는 던지지 않는다는 계약이고, 던져도 흐름은 이어진다.
import type { BackgroundFact, ProviderMessageRecord } from '../../../shared/background-task'
import {
  OO_BACKGROUND_FACT_UPDATE,
  OO_PROVIDER_MESSAGE_UPDATE,
  type OoAcpExtensionNotification
} from './acp-extensions'
import type { AcpClientPort } from './acp-port'

/**
 * 하네스가 만든 백그라운드 사실 · 원본 기록을 받은 차례로 ACP 확장 알림 하나씩 낸다 — 사실은 `background_fact`(몸통
 * `fact`), 원본 기록은 `provider_message`(몸통 `record`). 알림 세션은 값의 세션이고, `route` 가 세션을 바꾸면 값의 세션도
 * 함께 바꾼다.
 */
export function sendProviderValues(
  client: AcpClientPort | undefined,
  values: readonly (BackgroundFact | ProviderMessageRecord)[],
  route: (sessionId: string) => string = (sessionId) => sessionId
): void {
  for (const value of values) {
    const sessionId = route(value.sessionId)
    const routed = sessionId === value.sessionId ? value : { ...value, sessionId }
    try {
      client?.extension?.({
        sessionId,
        update:
          routed.type === 'provider.message'
            ? { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: routed }
            : { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: routed }
      })
    } catch {
      // client 는 던지지 않는다는 계약이다.
    }
  }
}

/**
 * 확장 알림을 다른 세션으로 옮긴다 — 백그라운드 사실 · 원본 기록이면 알림 세션과 같은 값의 세션도 함께 옮긴다(기록 행의
 * 세션이다). 보존 뒤 복구로 네이티브 id 가 Orcinus orca 세션 id 와 다를 때 쓴다.
 */
export function routedExtension(
  notification: OoAcpExtensionNotification,
  sessionId: string
): OoAcpExtensionNotification {
  const { update } = notification
  const from = notification.sessionId
  if (update.sessionUpdate === OO_BACKGROUND_FACT_UPDATE && update.fact.sessionId === from)
    return {
      ...notification,
      sessionId,
      update: { ...update, fact: { ...update.fact, sessionId } }
    }
  if (update.sessionUpdate === OO_PROVIDER_MESSAGE_UPDATE && update.record.sessionId === from)
    return {
      ...notification,
      sessionId,
      update: { ...update, record: { ...update.record, sessionId } }
    }
  return { ...notification, sessionId }
}

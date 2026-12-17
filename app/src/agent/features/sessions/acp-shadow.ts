// ACP 그림자 client(0347 · ADR-017) — 채널이 낸 `session/update` 를 판정에 쓰지 않고 기록만 한다.
// H4 가 세션 처리기를 ACP client 로 바꾸면 이 자리를 대신한다. 본문(입력 글)은 기록하지 않는다.

import { ACP_ORIGIN_META, type AcpClientSink } from '../../adapters/common/acp-port'
import { getLogger } from '../../../node/infra/log/registry'

export interface AcpShadowLog {
  info(event: string, data?: Record<string, unknown>): void
}

export function createAcpShadow(
  provider: string,
  log: AcpShadowLog = getLogger().child('acp')
): AcpClientSink {
  return {
    extension({ sessionId, update }) {
      try {
        log.info('acp.update', { provider, sessionId, update: update.sessionUpdate })
      } catch {
        // 기록 실패는 채널을 멈추지 않는다.
      }
    },
    update({ sessionId, update }) {
      try {
        const data: Record<string, unknown> = { provider, sessionId, update: update.sessionUpdate }
        if (update.sessionUpdate === 'state_update') {
          data.state = update.state
          if (update.state === 'idle' && update.stopReason) data.stopReason = update.stopReason
        }
        if (update.sessionUpdate === 'user_message') {
          data.messageId = update.messageId
          const origin = update._meta?.[ACP_ORIGIN_META]
          if (origin && typeof origin === 'object' && 'kind' in origin) data.origin = origin.kind
        }
        if ('messageId' in update && update.sessionUpdate !== 'user_message')
          data.messageId = update.messageId
        if ('toolCallId' in update && update.toolCallId) data.toolCallId = update.toolCallId
        if (update.sessionUpdate === 'tool_call_update' && update.status)
          data.status = update.status
        if (update.sessionUpdate === 'subagent_update') data.child = update.sessionId
        if (update.sessionUpdate === 'config_option_update')
          data.config = Object.fromEntries(
            update.configOptions.map((option) => [option.configId, option.currentValue])
          )
        log.info('acp.update', data)
      } catch {
        // 기록 실패는 채널을 멈추지 않는다.
      }
    }
  }
}

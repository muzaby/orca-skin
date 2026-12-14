// 세션 처리기의 ACP 상태(0350 · ADR-018) — 채널이 낸 `session/update` 로 하네스의 foreground 상태를
// 안다. 처리기는 응답 중 판단과 구간의 끝을 이벤트 종류가 아니라 이 상태로 정한다. 갱신은 그대로
// 안쪽 client(그림자 기록기)로도 간다. 구간 수는 처리기 안의 구간 키다 — 창·저장에 싣지 않는다.
// 하위 세션(`subagent_update` 로 소개된 세션)의 `state_update` 는 그 하위 세션의 상태라 세지 않는다(ADR-019).

import type { OoAcpExtensionNotification } from '../../adapters/common/acp-extensions'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { ACP_ORIGIN_META, type AcpClientPort } from '../../adapters/common/acp-port'

/** `unknown` 은 아직 어느 어댑터도 내지 않는다(H3b) — idle 이 아니므로 응답 중으로 본다. */
export type AcpForeground = 'idle' | 'running' | 'requires_action' | 'unknown'

export interface AcpSessionState extends AcpClientPort {
  /** 하네스가 마지막으로 알린 foreground 상태. 채널이 없으면 `idle`. */
  readonly foreground: AcpForeground
  /** running·requires_action 에서 idle 로 바뀐 횟수 — 끝난 구간 수. */
  readonly endedSegments: number
  /** 채널 세션이 마지막으로 알린 설정 옵션의 지금 값(configId → 값, ADR-020). 채널이 없으면 비어 있다. */
  readonly config: ReadonlyMap<string, string>
  /** 설정 옵션을 알린 채널 세션의 id — 처리기가 `set_config_option` 에 싣는다. */
  readonly configSession: string | undefined
  /** 확장 갱신은 상태를 바꾸지 않고 안쪽 client 로만 넘긴다. */
  extension(notification: OoAcpExtensionNotification): void
  /** 채널이 내려가면 상태를 `idle` 로 되돌리고 설정 옵션을 비운다. 끝난 구간 수는 바꾸지 않는다. */
  reset(): void
}

/**
 * 채널 세션의 삽입 관찰(0354 · ADR-022) — 출처 `_meta` 가 없는 `user_message`(처리기가 보낸 prompt 의 삽입)를 받은
 * 그 자리에서 부른다. 하위 세션과 하네스 입력(출처 `_meta`, D-004 — 지금 길)은 부르지 않는다.
 */
export interface AcpSessionObservers {
  onInserted?(sessionId: string, messageId: string): void
}

export function createAcpSessionState(
  inner: AcpClientPort,
  observers: AcpSessionObservers = {}
): AcpSessionState {
  let foreground: AcpForeground = 'idle'
  let endedSegments = 0
  const children = new Set<string>()
  let config: ReadonlyMap<string, string> = new Map()
  let configSession: string | undefined
  return {
    get config() {
      return config
    },
    get configSession() {
      return configSession
    },
    get foreground() {
      return foreground
    },
    get endedSegments() {
      return endedSegments
    },
    reset() {
      foreground = 'idle'
      config = new Map()
      configSession = undefined
    },
    extension(notification) {
      try {
        inner.extension?.(notification)
      } catch {
        // 확장 갱신은 처리기 상태를 바꾸지 않는다. 그림자 기록 실패도 처리기를 멈추지 않는다.
      }
    },
    update(notification: AcpUpdateSessionNotification) {
      const update = notification.update
      if (update.sessionUpdate === 'subagent_update') children.add(update.sessionId)
      if (
        update.sessionUpdate === 'user_message' &&
        !children.has(notification.sessionId) &&
        update._meta?.[ACP_ORIGIN_META] === undefined
      )
        observers.onInserted?.(notification.sessionId, update.messageId)
      if (update.sessionUpdate === 'state_update' && !children.has(notification.sessionId)) {
        if (update.state === 'idle' && foreground !== 'idle') endedSegments += 1
        foreground = update.state
      }
      if (
        update.sessionUpdate === 'config_option_update' &&
        !children.has(notification.sessionId)
      ) {
        config = new Map(
          update.configOptions.map((option) => [option.configId, String(option.currentValue)])
        )
        configSession = notification.sessionId
      }
      try {
        inner.update(notification)
      } catch {
        // client 는 던지지 않는다는 계약이다. 그림자 기록 실패가 처리기를 멈추지 않는다.
      }
    }
  }
}
